//! Daily sales recaps.

use rusqlite::{params, Connection, Row};

use crate::domain::{DailyReport, HourlyPoint, TopItem};
use crate::error::{Error, Result};

fn valid_date(date: &str) -> bool {
    let b = date.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter()
            .enumerate()
            .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

fn map_top(row: &Row<'_>) -> rusqlite::Result<TopItem> {
    Ok(TopItem {
        name: row.get(0)?,
        qty: row.get(1)?,
        total: row.get(2)?,
    })
}

fn map_hourly(row: &Row<'_>) -> rusqlite::Result<(String, i64)> {
    Ok((row.get(0)?, row.get(1)?))
}

fn report_for(conn: &Connection, date: &str, kasir_id: Option<i64>) -> Result<DailyReport> {
    if !valid_date(date) {
        return Err(Error::InvalidInput(
            "tanggal harus berformat YYYY-MM-DD".into(),
        ));
    }

    // `?2 IS NULL` makes the same SQL work for both the owner and kasir views.
    let summary_sql = "WITH t AS (SELECT * FROM transactions \
        WHERE substr(created_at, 1, 10) = ?1 AND (?2 IS NULL OR kasir_id = ?2)) \
        SELECT COALESCE(SUM(total), 0), COUNT(*), COALESCE(SUM(item_count), 0), \
        COALESCE(SUM(CASE WHEN method = 'tunai' THEN total ELSE 0 END), 0), \
        COALESCE(SUM(CASE WHEN method = 'qris' THEN total ELSE 0 END), 0) FROM t";
    let (omzet, transaction_count, items_sold, tunai_total, qris_total): (i64, i64, i64, i64, i64) =
        conn.query_row(summary_sql, params![date, kasir_id], |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
            ))
        })?;

    let top_sql = "SELECT oi.name, SUM(oi.qty), SUM(oi.subtotal) FROM order_items oi \
        JOIN transactions t ON t.order_id = oi.order_id \
        WHERE substr(t.created_at, 1, 10) = ?1 AND (?2 IS NULL OR t.kasir_id = ?2) \
        GROUP BY oi.name \
        ORDER BY SUM(oi.qty) DESC, SUM(oi.subtotal) DESC, oi.name ASC LIMIT 5";
    let mut stmt = conn.prepare(top_sql)?;
    let top_items = stmt
        .query_map(params![date, kasir_id], map_top)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    drop(stmt);

    let hourly_sql = "WITH t AS (SELECT * FROM transactions \
        WHERE substr(created_at, 1, 10) = ?1 AND (?2 IS NULL OR kasir_id = ?2)) \
        SELECT substr(created_at, 12, 2), SUM(total) FROM t GROUP BY 1";
    let mut stmt = conn.prepare(hourly_sql)?;
    let mut by_hour: std::collections::HashMap<String, i64> = stmt
        .query_map(params![date, kasir_id], map_hourly)?
        .collect::<rusqlite::Result<Vec<_>>>()?
        .into_iter()
        .collect();
    drop(stmt);

    let hourly = (0..24)
        .map(|h| {
            let key = format!("{h:02}");
            HourlyPoint {
                total: by_hour.remove(&key).unwrap_or(0),
                hour: key,
            }
        })
        .collect();

    Ok(DailyReport {
        date: date.to_owned(),
        omzet,
        transaction_count,
        items_sold,
        tunai_total,
        qris_total,
        top_items,
        hourly,
    })
}

impl super::Pos {
    /// Full-store recap (owner view).
    pub fn daily_report(&self, date: &str) -> Result<DailyReport> {
        let conn = self.lock()?;
        report_for(&conn, date, None)
    }

    /// Kasir variant keyed by the kasir's user id (preferred, unambiguous).
    pub fn daily_report_for_user(&self, kasir_id: i64, date: &str) -> Result<DailyReport> {
        let conn = self.lock()?;
        report_for(&conn, date, Some(kasir_id))
    }

    /// Backward-compatible variant: resolve a username (or the seeded `kasir`)
    /// to its user id, then delegate to `daily_report_for_user`.
    pub fn daily_report_for(&self, actor: &str, date: &str) -> Result<DailyReport> {
        let conn = self.lock()?;
        let username = if actor.trim().eq_ignore_ascii_case("kasir") {
            "kasir"
        } else {
            actor.trim()
        };
        let id: i64 = conn.query_row(
            "SELECT id FROM users WHERE username = ?1 AND role = 'kasir'",
            params![username],
            |row| row.get(0),
        )?;
        drop(conn);
        self.daily_report_for_user(id, date)
    }
}
