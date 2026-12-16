//! User and catalog (category / menu) operations.

use rusqlite::{params, Connection, OptionalExtension};

use crate::auth::{hash_password, require_owner};
use crate::domain::{Category, MenuItem, NewMenu, NewUser, Role, User};
use crate::error::{Error, Result};

pub(crate) fn user_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
    let role: String = row.get("role")?;
    Ok(User {
        id: row.get("id")?,
        name: row.get("name")?,
        username: row.get("username")?,
        role: role.parse().unwrap_or(Role::Kasir),
        active: row.get::<_, i64>("active")? != 0,
    })
}

pub(crate) fn user_by_id(conn: &Connection, id: i64) -> Result<Option<User>> {
    conn.query_row(
        "SELECT id, name, username, role, active FROM users WHERE id = ?1",
        params![id],
        user_from_row,
    )
    .optional()
    .map_err(Error::from)
}

/// (id, name, username, password_hash, role)
type UserAuthRow = (i64, String, String, String, String);

fn user_by_username(conn: &Connection, username: &str) -> Result<Option<UserAuthRow>> {
    conn.query_row(
        "SELECT id, name, username, password_hash, role FROM users WHERE username = ?1",
        params![username],
        |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
            ))
        },
    )
    .optional()
    .map_err(Error::from)
}

pub(crate) fn menu_item_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<MenuItem> {
    Ok(MenuItem {
        id: row.get("id")?,
        category_id: row.get("category_id")?,
        category_name: row.get("category_name")?,
        name: row.get("name")?,
        code: row.get("code")?,
        price: row.get("price")?,
        available: row.get::<_, i64>("available")? != 0,
        serving_options: serde_json::from_str(
            &row.get::<_, String>("serving_options").unwrap_or_else(|_| "[]".into()),
        )
        .unwrap_or_default(),
        photo_path: row.get("photo_path")?,
    })
}

const MENU_SELECT: &str =
    "SELECT m.id, m.category_id, c.name AS category_name, m.name, m.code, m.price, m.available, \
     m.serving_options, m.photo_path FROM menu m JOIN categories c ON c.id = m.category_id";

pub(crate) fn menu_by_id(conn: &Connection, id: i64) -> Result<Option<MenuItem>> {
    let sql = format!("{MENU_SELECT} WHERE m.id = ?1");
    conn.query_row(&sql, params![id], menu_item_from_row)
        .optional()
        .map_err(Error::from)
}

fn validate_user_input(input: &NewUser, require_password: bool) -> Result<()> {
    if input.name.trim().is_empty() {
        return Err(Error::InvalidInput("nama tidak boleh kosong".into()));
    }
    if input.username.trim().is_empty() {
        return Err(Error::InvalidInput("username tidak boleh kosong".into()));
    }
    if require_password && input.password.is_empty() {
        return Err(Error::InvalidInput("kata sandi tidak boleh kosong".into()));
    }
    Ok(())
}

fn clean_photo_path(path: Option<&str>) -> Option<String> {
    path.map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
}

fn validate_new_menu(conn: &Connection, input: &NewMenu) -> Result<String> {
    let category_name: String = conn
        .query_row(
            "SELECT name FROM categories WHERE id = ?1",
            params![input.category_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| {
            Error::NotFound(format!("kategori {} tidak ditemukan", input.category_id))
        })?;
    if input.name.trim().is_empty() {
        return Err(Error::InvalidInput("nama menu tidak boleh kosong".into()));
    }
    if input.price < 0 {
        return Err(Error::InvalidInput("harga tidak boleh negatif".into()));
    }
    Ok(category_name)
}

// Small helper for consistent "not found" messages.
fn not_found(item: &str, id: i64) -> String {
    format!("{item} dengan id {id} tidak ditemukan")
}

fn next_menu_code(conn: &Connection, category_name: &str) -> Result<String> {
    // Known categories keep the same prefixes as the seed data.
    let prefix: String = match category_name.to_ascii_lowercase().as_str() {
        "nasi bakar" => "NB".into(),
        "sate" => "ST".into(),
        "gorengan" => "GR".into(),
        "minuman" => "MN".into(),
        _ => {
            let derived: String = category_name
                .split_whitespace()
                .take(2)
                .filter_map(|word| word.chars().next())
                .collect::<String>()
                .to_ascii_uppercase();
            if derived.is_empty() {
                "MN".into()
            } else {
                derived
            }
        }
    };
    let mut n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM menu WHERE code LIKE ?1",
        params![format!("{prefix}-%")],
        |row| row.get::<_, i64>(0),
    )? + 1;
    loop {
        let code = std::format!("{prefix}-{n:03}");
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM menu WHERE code = ?1)",
            params![code],
            |row| row.get(0),
        )?;
        if !exists {
            return Ok(code);
        }
        n += 1;
    }
}

impl super::Pos {
    // ---------------------------------------------------------------- login
    pub fn login(&self, username: &str, password: &str) -> Result<super::domain::AuthUser> {
        let conn = self.lock()?;
        let (id, name, found_username, hash, role) =
            user_by_username(&conn, username)?.ok_or(Error::Unauthorized)?;
        if !crate::auth::verify_password(password, &hash) {
            return Err(Error::Unauthorized);
        }
        let active: bool = conn.query_row(
            "SELECT active FROM users WHERE id = ?1",
            params![id],
            |row| row.get::<_, i64>(0),
        )? != 0;
        if !active {
            return Err(Error::Unauthorized);
        }
        Ok(super::domain::AuthUser {
            id,
            name,
            username: found_username,
            role: role.parse()?,
        })
    }

    // ----------------------------------------------------------------- user
    pub fn list_users(&self, actor: &str) -> Result<Vec<User>> {
        require_owner(actor)?;
        let conn = self.lock()?;
        let mut stmt =
            conn.prepare("SELECT id, name, username, role, active FROM users ORDER BY id")?;
        let rows = stmt.query_map([], user_from_row)?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Error::from)
    }

    pub fn create_user(&self, actor: &str, input: NewUser) -> Result<User> {
        require_owner(actor)?;
        validate_user_input(&input, true)?;
        let conn = self.lock()?;
        let username = input.username.trim().to_owned();
        let taken: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM users WHERE username = ?1)",
            params![username],
            |row| row.get(0),
        )?;
        if taken {
            return Err(Error::Conflict(format!(
                "username '{username}' sudah digunakan"
            )));
        }
        let hash = hash_password(&input.password)?;
        conn.execute(
            "INSERT INTO users (name, username, password_hash, role, active) \
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                input.name.trim(),
                username,
                hash,
                input.role.as_str(),
                input.active as i64,
            ],
        )?;
        let id = conn.last_insert_rowid();
        user_by_id(&conn, id)?.ok_or_else(|| Error::NotFound("user baru".into()))
    }

    pub fn update_user(&self, actor: &str, id: i64, input: NewUser) -> Result<User> {
        require_owner(actor)?;
        validate_user_input(&input, false)?;
        let conn = self.lock()?;
        let existing =
            user_by_id(&conn, id)?.ok_or_else(|| Error::NotFound(not_found("user", id)))?;
        if existing.role == Role::Owner && (input.role != Role::Owner || !input.active) {
            let other_active_owners: i64 = conn.query_row(
                "SELECT COUNT(*) FROM users WHERE role = 'owner' AND active = 1 AND id <> ?1",
                params![id],
                |row| row.get(0),
            )?;
            if other_active_owners == 0 {
                return Err(Error::InvalidInput(
                    "harus ada minimal satu akun owner aktif".into(),
                ));
            }
        }
        let username = input.username.trim().to_owned();
        let taken: i64 = conn.query_row(
            "SELECT COUNT(*) FROM users WHERE username = ?1 AND id <> ?2",
            params![username, id],
            |row| row.get(0),
        )?;
        if taken > 0 {
            return Err(Error::Conflict(format!(
                "username '{username}' sudah digunakan"
            )));
        }
        if input.password.is_empty() {
            conn.execute(
                "UPDATE users SET name = ?1, username = ?2, role = ?3, active = ?4 WHERE id = ?5",
                params![
                    input.name.trim(),
                    username,
                    input.role.as_str(),
                    input.active as i64,
                    id,
                ],
            )?;
        } else {
            let hash = hash_password(&input.password)?;
            conn.execute(
                "UPDATE users SET name = ?1, username = ?2, password_hash = ?3, role = ?4, \
                 active = ?5 WHERE id = ?6",
                params![
                    input.name.trim(),
                    username,
                    hash,
                    input.role.as_str(),
                    input.active as i64,
                    id,
                ],
            )?;
        }
        user_by_id(&conn, id)?.ok_or_else(|| Error::NotFound("user".into()))
    }

    pub fn delete_user(&self, actor: &str, id: i64) -> Result<()> {
        require_owner(actor)?;
        let conn = self.lock()?;
        let existing =
            user_by_id(&conn, id)?.ok_or_else(|| Error::NotFound(not_found("user", id)))?;
        if existing.role == Role::Owner {
            let owner_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM users WHERE role = 'owner'",
                [],
                |row| row.get(0),
            )?;
            if owner_count <= 1 {
                return Err(Error::InvalidInput(
                    "akun owner terakhir tidak bisa dihapus".into(),
                ));
            }
        }
        conn.execute("DELETE FROM users WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn change_password(&self, id: i64, old: &str, new: &str) -> Result<()> {
        if new.is_empty() {
            return Err(Error::InvalidInput(
                "kata sandi baru tidak boleh kosong".into(),
            ));
        }
        let conn = self.lock()?;
        let hash: String = conn
            .query_row(
                "SELECT password_hash FROM users WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or_else(|| Error::NotFound(not_found("user", id)))?;
        if !crate::auth::verify_password(old, &hash) {
            return Err(Error::Unauthorized);
        }
        let new_hash = hash_password(new)?;
        conn.execute(
            "UPDATE users SET password_hash = ?1 WHERE id = ?2",
            params![new_hash, id],
        )?;
        Ok(())
    }

    // ----------------------------------------------------------------- menu
    pub fn list_categories(&self) -> Result<Vec<Category>> {
        let conn = self.lock()?;
        let mut stmt =
            conn.prepare("SELECT id, name, sort_order FROM categories ORDER BY sort_order, id")?;
        let rows = stmt.query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                sort_order: row.get(2)?,
            })
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Error::from)
    }

    pub fn list_menu(&self) -> Result<Vec<MenuItem>> {
        let conn = self.lock()?;
        let sql = format!("{MENU_SELECT} ORDER BY m.id");
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map([], menu_item_from_row)?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Error::from)
    }

fn serving_options_json(options: &[String]) -> Result<String> {
    let mut clean: Vec<String> = Vec::new();
    for value in options {
        let value = value.trim();
        if value.is_empty() {
            continue;
        }
        if !value.eq_ignore_ascii_case("panas") && !value.eq_ignore_ascii_case("dingin") {
            return Err(Error::InvalidInput(
                "opsi penyajian hanya boleh Panas atau Dingin".into(),
            ));
        }
        let canonical = if value.eq_ignore_ascii_case("panas") {
            "Panas"
        } else {
            "Dingin"
        };
        if !clean.iter().any(|item| item == canonical) {
            clean.push(canonical.to_owned());
        }
    }
    Ok(serde_json::to_string(&clean)?)
}

    pub fn create_menu(&self, actor: &str, input: NewMenu) -> Result<MenuItem> {
        require_owner(actor)?;
        let conn = self.lock()?;
        let category_name = validate_new_menu(&conn, &input)?;
        let code = next_menu_code(&conn, &category_name)?;
        let serving_options = Self::serving_options_json(&input.serving_options)?;
        let photo_path = clean_photo_path(input.photo_path.as_deref());
        conn.execute(
            "INSERT INTO menu (category_id, name, code, price, available, serving_options, photo_path) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                input.category_id,
                input.name.trim(),
                code,
                input.price,
                input.available as i64,
                serving_options,
                photo_path,
            ],
        )?;
        let id = conn.last_insert_rowid();
        menu_by_id(&conn, id)?.ok_or_else(|| Error::NotFound("menu baru".into()))
    }

    pub fn update_menu(&self, actor: &str, id: i64, input: NewMenu) -> Result<MenuItem> {
        require_owner(actor)?;
        let conn = self.lock()?;
        validate_new_menu(&conn, &input)?;
        if menu_by_id(&conn, id)?.is_none() {
            return Err(Error::NotFound(not_found("menu", id)));
        }
        let serving_options = Self::serving_options_json(&input.serving_options)?;
        let photo_path = clean_photo_path(input.photo_path.as_deref());
        conn.execute(
            "UPDATE menu SET category_id = ?1, name = ?2, price = ?3, available = ?4, \
             serving_options = ?5, photo_path = ?6 WHERE id = ?7",
            params![
                input.category_id,
                input.name.trim(),
                input.price,
                input.available as i64,
                serving_options,
                photo_path,
                id,
            ],
        )?;
        menu_by_id(&conn, id)?.ok_or_else(|| Error::NotFound("menu".into()))
    }

    pub fn delete_menu(&self, actor: &str, id: i64) -> Result<()> {
        require_owner(actor)?;
        let conn = self.lock()?;
        let changed = conn.execute("DELETE FROM menu WHERE id = ?1", params![id])?;
        if changed == 0 {
            return Err(Error::NotFound(not_found("menu", id)));
        }
        Ok(())
    }
}
