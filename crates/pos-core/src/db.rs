//! SQLite schema, connection setup and automatic seed data.

use std::path::Path;

use rusqlite::Connection;

use crate::auth::hash_password;
use crate::domain::Settings;
use crate::error::Result;

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL,
    active        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS menu (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    name        TEXT NOT NULL,
    code        TEXT NOT NULL,
    price       INTEGER NOT NULL,
    available   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    kasir_id   INTEGER NOT NULL,
    status     TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id      INTEGER NOT NULL,
    menu_id       INTEGER NOT NULL,
    name          TEXT NOT NULL,
    category_name TEXT NOT NULL,
    unit_price    INTEGER NOT NULL,
    qty           INTEGER NOT NULL,
    subtotal      INTEGER NOT NULL,
    serving       TEXT,
    UNIQUE (order_id, menu_id)
);

CREATE TABLE IF NOT EXISTS transactions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT NOT NULL UNIQUE,
    order_id   INTEGER NOT NULL,
    kasir_id   INTEGER NOT NULL,
    kasir_name TEXT NOT NULL,
    method     TEXT NOT NULL,
    total        INTEGER NOT NULL,
    photo_path   TEXT,
    paid_amount  INTEGER,
    change_amount INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    item_count   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    id   INTEGER PRIMARY KEY CHECK (id = 1),
    json TEXT NOT NULL
);
"#;

/// (name, category_id, code, price, available)
const SEED_MENU: &[(&str, i64, &str, i64, bool)] = &[
    ("Nasi Bakar Ayam", 1, "NB-001", 8000, true),
    ("Nasi Bakar Tongkol", 1, "NB-002", 8000, true),
    ("Sate Usus Bakar", 2, "ST-001", 2500, true),
    ("Sate Telur Puyuh", 2, "ST-002", 3500, true),
    ("Tempe Mendoan", 3, "GR-001", 1500, true),
    ("Tahu Bakso", 3, "GR-002", 2000, true),
    ("Wedang Jahe Susu", 4, "MN-001", 5000, true),
    ("Es Teh Manis", 4, "MN-002", 3000, true),
    // "Sate Ati Ampela (habis)" from the mockup: seeded as unavailable.
    ("Sate Ati Ampela", 2, "ST-003", 2500, false),
    ("Kopi Susu", 4, "MN-003", 8000, true),
];

pub(crate) fn open_connection(path: &Path) -> Result<Connection> {
    let conn = if path.as_os_str().is_empty() || path.to_string_lossy() == ":memory:" {
        Connection::open_in_memory()?
    } else {
        Connection::open(path)?
    };
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    conn.execute_batch(SCHEMA)?;
    // Migrasi untuk database yang dibuat sebelum kolom `serving` ada.
    let columns = conn
        .prepare("PRAGMA table_info(order_items)")?
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    if !columns.iter().any(|c| c == "serving") {
        conn.execute_batch("ALTER TABLE order_items ADD COLUMN serving TEXT;")?;
    }
    seed(&conn)?;
    Ok(conn)
}

fn count(conn: &Connection, table: &str) -> Result<i64> {
    // `table` is a fixed internal literal, never caller-supplied.
    let sql = format!("SELECT COUNT(*) FROM {table}");
    Ok(conn.query_row(&sql, [], |row| row.get(0))?)
}

pub(crate) fn seed(conn: &Connection) -> Result<()> {
    let tx = conn.unchecked_transaction()?;

    if count(conn, "users")? == 0 {
        let owner_hash = hash_password("owner123")?;
        let kasir_hash = hash_password("kasir123")?;
        tx.execute(
            "INSERT INTO users (name, username, password_hash, role, active) \
             VALUES (?1, ?2, ?3, ?4, 1)",
            rusqlite::params!["Owner", "owner", owner_hash, "owner"],
        )?;
        tx.execute(
            "INSERT INTO users (name, username, password_hash, role, active) \
             VALUES (?1, ?2, ?3, ?4, 1)",
            rusqlite::params!["Kasir", "kasir", kasir_hash, "kasir"],
        )?;
    }

    if count(conn, "categories")? == 0 {
        for (i, name) in ["Nasi bakar", "Sate", "Gorengan", "Minuman"]
            .iter()
            .enumerate()
        {
            tx.execute(
                "INSERT INTO categories (name, sort_order) VALUES (?1, ?2)",
                rusqlite::params![name, i as i64 + 1],
            )?;
        }
    }

    if count(conn, "menu")? == 0 {
        for (name, category_id, code, price, available) in SEED_MENU {
            tx.execute(
                "INSERT INTO menu (category_id, name, code, price, available) \
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![category_id, name, code, price, *available as i64],
            )?;
        }
    }

    if count(conn, "settings")? == 0 {
        let json = serde_json::to_string(&Settings::default())?;
        tx.execute(
            "INSERT INTO settings (id, json) VALUES (1, ?1)",
            rusqlite::params![json],
        )?;
    }

    tx.commit()?;
    Ok(())
}
