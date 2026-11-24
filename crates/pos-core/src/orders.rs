//! Cart/order flow and checkout (`pay`).

use chrono::Local;
use rusqlite::{params, Connection, OptionalExtension};

use crate::catalog::{menu_by_id, user_by_id};
use crate::domain::{OrderDetail, OrderItem, PaymentMethod, Transaction, User};
use crate::error::{Error, Result};

pub(crate) fn transaction_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Transaction> {
    let method: String = row.get("method")?;
    Ok(Transaction {
        id: row.get("id")?,
        code: row.get("code")?,
        kasir_id: row.get("kasir_id")?,
        kasir_name: row.get("kasir_name")?,
        method: method.parse().unwrap_or(PaymentMethod::Tunai),
        total: row.get("total")?,
        photo_path: row.get("photo_path")?,
        paid_amount: row.get("paid_amount")?,
        change_amount: row.get("change_amount")?,
        created_at: row.get("created_at")?,
        item_count: row.get("item_count")?,
    })
}

pub(crate) const TRANSACTION_SELECT: &str =
    "SELECT id, code, kasir_id, kasir_name, method, total, photo_path, \
     paid_amount, change_amount, created_at, item_count FROM transactions";

fn order_items(conn: &Connection, order_id: i64) -> Result<Vec<OrderItem>> {
    let mut stmt = conn.prepare(
        "SELECT menu_id, name, category_name, unit_price, qty, subtotal, serving \
         FROM order_items WHERE order_id = ?1 ORDER BY id",
    )?;
    let rows = stmt.query_map(params![order_id], |row| {
        Ok(OrderItem {
            menu_id: row.get(0)?,
            name: row.get(1)?,
            category_name: row.get(2)?,
            unit_price: row.get(3)?,
            qty: row.get(4)?,
            subtotal: row.get(5)?,
            serving: row.get(6)?,
        })
    })?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(Error::from)
}

fn order_detail(conn: &Connection, order_id: i64) -> Result<OrderDetail> {
    let items = order_items(conn, order_id)?;
    let total = items
        .iter()
        .try_fold(0_i64, |acc, i| acc.checked_add(i.subtotal))
        .ok_or_else(|| Error::InvalidInput("total order terlalu besar".into()))?;
    let item_count = items
        .iter()
        .try_fold(0_i64, |acc, i| acc.checked_add(i.qty))
        .ok_or_else(|| Error::InvalidInput("jumlah item terlalu besar".into()))?;
    Ok(OrderDetail {
        id: order_id,
        items,
        total,
        item_count,
    })
}

fn order_status(conn: &Connection, order_id: i64) -> Result<Option<String>> {
    conn.query_row(
        "SELECT status FROM orders WHERE id = ?1",
        params![order_id],
        |row| row.get(0),
    )
    .optional()
    .map_err(Error::from)
}

fn require_open_order(conn: &Connection, order_id: i64) -> Result<()> {
    match order_status(conn, order_id)? {
        None => Err(Error::NotFound(format!(
            "order dengan id {order_id} tidak ditemukan"
        ))),
        Some(status) if status != "open" => {
            Err(Error::Conflict(format!("order {order_id} sudah lunas")))
        }
        Some(_) => Ok(()),
    }
}

fn money_mul(unit_price: i64, qty: i64) -> Result<i64> {
    unit_price
        .checked_mul(qty)
        .ok_or_else(|| Error::InvalidInput("subtotal terlalu besar".into()))
}

fn next_transaction_code(conn: &Connection) -> Result<String> {
    let date = Local::now().format("%Y%m%d").to_string();
    let prefix = format!("TR-{date}-");
    let last: i64 = conn.query_row(
        "SELECT COALESCE(MAX(CAST(substr(code, -4) AS INTEGER)), 0) \
         FROM transactions WHERE code LIKE ?1",
        params![format!("{prefix}%")],
        |row| row.get(0),
    )?;
    Ok(format!("{prefix}{:04}", (last + 1) % 10_000))
}

impl super::Pos {
    // ---------------------------------------------------------------- order
    pub fn create_order(&self, kasir_id: i64) -> Result<OrderDetail> {
        let conn = self.lock()?;
        let user: User = user_by_id(&conn, kasir_id)?.ok_or_else(|| {
            Error::NotFound(format!("kasir dengan id {kasir_id} tidak ditemukan"))
        })?;
        if !user.active {
            return Err(Error::InvalidInput("akun kasir tidak aktif".into()));
        }
        let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        conn.execute(
            "INSERT INTO orders (kasir_id, status, created_at) VALUES (?1, 'open', ?2)",
            params![kasir_id, now],
        )?;
        Ok(OrderDetail {
            id: conn.last_insert_rowid(),
            items: vec![],
            total: 0,
            item_count: 0,
        })
    }

    pub fn add_item(&self, order_id: i64, menu_id: i64, qty: i64) -> Result<OrderDetail> {
        self.add_item_with_serving(order_id, menu_id, qty, None)
    }

    /// Tambah item dengan pilihan penyajian minuman (Panas/Dingin).
    pub fn add_item_with_serving(
        &self,
        order_id: i64,
        menu_id: i64,
        qty: i64,
        serving: Option<&str>,
    ) -> Result<OrderDetail> {
        let conn = self.lock()?;
        let tx = conn.unchecked_transaction()?;
        require_open_order(&tx, order_id)?;
        if qty <= 0 {
            return Err(Error::InvalidInput("qty harus lebih dari 0".into()));
        }
        let menu = menu_by_id(&tx, menu_id)?
            .ok_or_else(|| Error::NotFound(format!("menu dengan id {menu_id} tidak ditemukan")))?;
        if !menu.available {
            return Err(Error::InvalidInput(format!(
                "menu '{}' sedang habis",
                menu.name
            )));
        }
        let serving = match serving {
            Some(value) => {
                let value = value.trim();
                if !value.eq_ignore_ascii_case("panas") && !value.eq_ignore_ascii_case("dingin") {
                    return Err(Error::InvalidInput(
                        "pilihan penyajian harus Panas atau Dingin".into(),
                    ));
                }
                if !menu
                    .serving_options
                    .iter()
                    .any(|option| option.eq_ignore_ascii_case(value))
                {
                    return Err(Error::InvalidInput(format!(
                        "menu '{}' tidak mengaktifkan penyajian '{value}'",
                        menu.name
                    )));
                }
                Some(if value.eq_ignore_ascii_case("panas") {
                    "Panas"
                } else {
                    "Dingin"
                })
            }
            None => None,
        };
        let existing: Option<(i64, i64)> = tx
            .query_row(
                "SELECT id, qty FROM order_items WHERE order_id = ?1 AND menu_id = ?2 \
                 AND serving IS ?3",
                params![order_id, menu_id, serving],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        match existing {
            Some((row_id, old_qty)) => {
                let new_qty = old_qty
                    .checked_add(qty)
                    .ok_or_else(|| Error::InvalidInput("qty terlalu besar".into()))?;
                tx.execute(
                    "UPDATE order_items SET qty = ?1, subtotal = ?2, \
                     serving = COALESCE(?4, serving) WHERE id = ?3",
                    params![new_qty, money_mul(menu.price, new_qty)?, row_id, serving],
                )?;
            }
            None => {
                tx.execute(
                    "INSERT INTO order_items (order_id, menu_id, name, category_name, \
                     unit_price, qty, subtotal, serving) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                    params![
                        order_id,
                        menu.id,
                        menu.name,
                        menu.category_name,
                        menu.price,
                        qty,
                        money_mul(menu.price, qty)?,
                        serving,
                    ],
                )?;
            }
        }
        let detail = order_detail(&tx, order_id)?;
        tx.commit()?;
        Ok(detail)
    }

    pub fn set_item_qty(&self, order_id: i64, menu_id: i64, qty: i64) -> Result<OrderDetail> {
        self.set_item_qty_with_serving(order_id, menu_id, None, qty)
    }

    pub fn set_item_qty_with_serving(
        &self,
        order_id: i64,
        menu_id: i64,
        serving: Option<&str>,
        qty: i64,
    ) -> Result<OrderDetail> {
        let conn = self.lock()?;
        let tx = conn.unchecked_transaction()?;
        require_open_order(&tx, order_id)?;
        if qty <= 0 {
            tx.execute(
                "DELETE FROM order_items WHERE order_id = ?1 AND menu_id = ?2 \
                 AND serving IS ?3",
                params![order_id, menu_id, serving],
            )?;
        } else {
            let unit_price: i64 = tx
                .query_row(
                    "SELECT unit_price FROM order_items WHERE order_id = ?1 AND menu_id = ?2 \
                     AND serving IS ?3",
                    params![order_id, menu_id, serving],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| {
                    Error::NotFound(format!("item menu {menu_id} tidak ada di order {order_id}"))
                })?;
            tx.execute(
                "UPDATE order_items SET qty = ?1, subtotal = ?2 \
                 WHERE order_id = ?3 AND menu_id = ?4 AND serving IS ?5",
                params![qty, money_mul(unit_price, qty)?, order_id, menu_id, serving],
            )?;
        }
        let detail = order_detail(&tx, order_id)?;
        tx.commit()?;
        Ok(detail)
    }

    pub fn remove_item(&self, order_id: i64, menu_id: i64) -> Result<OrderDetail> {
        self.remove_item_with_serving(order_id, menu_id, None)
    }

    pub fn remove_item_with_serving(
        &self,
        order_id: i64,
        menu_id: i64,
        serving: Option<&str>,
    ) -> Result<OrderDetail> {
        let conn = self.lock()?;
        let tx = conn.unchecked_transaction()?;
        require_open_order(&tx, order_id)?;
        // Idempotent: removing an item that is no longer there is harmless.
        tx.execute(
            "DELETE FROM order_items WHERE order_id = ?1 AND menu_id = ?2 AND serving IS ?3",
            params![order_id, menu_id, serving],
        )?;
        let detail = order_detail(&tx, order_id)?;
        tx.commit()?;
        Ok(detail)
    }

    pub fn get_order(&self, id: i64) -> Result<OrderDetail> {
        let conn = self.lock()?;
        if order_status(&conn, id)?.is_none() {
            return Err(Error::NotFound(format!(
                "order dengan id {id} tidak ditemukan"
            )));
        }
        order_detail(&conn, id)
    }

    // ------------------------------------------------------------------ pay
    pub fn pay(
        &self,
        order_id: i64,
        method: &str,
        photo_path: Option<String>,
        paid_amount: Option<i64>,
    ) -> Result<Transaction> {
        let conn = self.lock()?;
        let tx = conn.unchecked_transaction()?;
        require_open_order(&tx, order_id)?;

        let items = order_items(&tx, order_id)?;
        if items.is_empty() {
            return Err(Error::InvalidInput("keranjang masih kosong".into()));
        }
        let total = items
            .iter()
            .try_fold(0_i64, |acc, i| acc.checked_add(i.subtotal))
            .ok_or_else(|| Error::InvalidInput("total order terlalu besar".into()))?;
        if total <= 0 {
            return Err(Error::InvalidInput("total order harus lebih dari 0".into()));
        }
        let item_count = items
            .iter()
            .try_fold(0_i64, |acc, i| acc.checked_add(i.qty))
            .ok_or_else(|| Error::InvalidInput("jumlah item terlalu besar".into()))?;

        let method = method.trim().parse::<PaymentMethod>()?;
        let (paid_amount, change_amount) = match method {
            PaymentMethod::Tunai => {
                let paid = paid_amount.ok_or_else(|| {
                    Error::InvalidInput("pembayaran tunai wajib menyertakan paid_amount".into())
                })?;
                if paid < total {
                    return Err(Error::InvalidInput(format!(
                        "uang diterima ({paid}) kurang dari total ({total})"
                    )));
                }
                let change = paid
                    .checked_sub(total)
                    .ok_or_else(|| Error::InvalidInput("kembalian terlalu besar".into()))?;
                (Some(paid), change)
            }
            PaymentMethod::Qris => (None, 0_i64),
        };

        let (kasir_id, kasir_name): (i64, String) = tx.query_row(
            "SELECT o.kasir_id, u.name FROM orders o \
             JOIN users u ON u.id = o.kasir_id WHERE o.id = ?1",
            params![order_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;

        let code = next_transaction_code(&tx)?;
        let created_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        tx.execute(
            "INSERT INTO transactions (code, order_id, kasir_id, kasir_name, method, total, \
             photo_path, paid_amount, change_amount, created_at, item_count) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                code,
                order_id,
                kasir_id,
                kasir_name,
                method.as_str(),
                total,
                photo_path,
                paid_amount,
                change_amount,
                created_at,
                item_count,
            ],
        )?;
        let id = tx.last_insert_rowid();
        tx.execute(
            "UPDATE orders SET status = 'paid' WHERE id = ?1",
            params![order_id],
        )?;
        let transaction = tx.query_row(
            &format!("{TRANSACTION_SELECT} WHERE id = ?1"),
            params![id],
            transaction_from_row,
        )?;
        tx.commit()?;
        Ok(transaction)
    }

    pub fn list_transactions(&self, actor: &str, limit: i64) -> Result<Vec<Transaction>> {
        let conn = self.lock()?;
        let limit = if limit <= 0 { 100 } else { limit };
        // `actor` is a role string from Tauri; for kasir we fall back to the
        // seeded username "kasir" when no separate identity is supplied.
        let actor_name = actor.trim();
        let filter: Option<String> = if actor_name.eq_ignore_ascii_case("kasir") {
            Some("kasir".to_owned())
        } else {
            let exists: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM users WHERE username = ?1 AND role = 'kasir')",
                params![actor_name],
                |row| row.get(0),
            )?;
            if exists {
                Some(actor_name.to_owned())
            } else {
                None
            }
        };
        let sql = match &filter {
            Some(_) => {
                format!("{TRANSACTION_SELECT} WHERE kasir_name LIKE ?1 ORDER BY id DESC LIMIT ?2")
            }
            None => format!("{TRANSACTION_SELECT} ORDER BY id DESC LIMIT ?1"),
        };
        let mut stmt = conn.prepare(&sql)?;
        let rows = if let Some(name) = &filter {
            // Match the seeded kasir's display name too ("Kasir").
            stmt.query_map(params![format!("%{name}%"), limit], transaction_from_row)?
        } else {
            stmt.query_map(params![limit], transaction_from_row)?
        };
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Error::from)
    }

    /// Kasir history keyed by user id — unambiguous, unlike the legacy
    /// role/name-based `list_transactions`.
    pub fn list_transactions_for_user(
        &self,
        kasir_id: i64,
        limit: i64,
    ) -> Result<Vec<Transaction>> {
        let conn = self.lock()?;
        let limit = if limit <= 0 { 100 } else { limit };
        let mut stmt = conn.prepare(&format!(
            "{TRANSACTION_SELECT} WHERE kasir_id = ?1 ORDER BY id DESC LIMIT ?2"
        ))?;
        let rows = stmt.query_map(params![kasir_id, limit], transaction_from_row)?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Error::from)
    }

    pub fn get_transaction(&self, id: i64) -> Result<super::domain::TransactionDetail> {
        let conn = self.lock()?;
        let transaction = conn
            .query_row(
                &format!("{TRANSACTION_SELECT} WHERE id = ?1"),
                params![id],
                transaction_from_row,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound(format!("transaksi dengan id {id} tidak ditemukan")))?;
        let order_id: i64 = conn.query_row(
            "SELECT order_id FROM transactions WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )?;
        Ok(super::domain::TransactionDetail {
            transaction,
            items: order_items(&conn, order_id)?,
        })
    }
}
