//! Store settings and QRIS photo storage.

use base64::Engine;
use rusqlite::params;

use crate::auth::require_owner;
use crate::domain::Settings;
use crate::error::{Error, Result};

impl super::Pos {
    pub fn settings(&self) -> Result<Settings> {
        let conn = self.lock()?;
        let json: String = conn.query_row("SELECT json FROM settings WHERE id = 1", [], |row| {
            row.get(0)
        })?;
        Ok(serde_json::from_str(&json)?)
    }

    pub fn update_settings(&self, actor: &str, input: Settings) -> Result<Settings> {
        require_owner(actor)?;
        match input.printer_mode.as_str() {
            "none" | "network" | "serial" => {}
            other => {
                return Err(Error::InvalidInput(format!(
                    "printer_mode tidak dikenal: {other}"
                )))
            }
        }
        if input.store_name.trim().is_empty() {
            return Err(Error::InvalidInput("nama toko tidak boleh kosong".into()));
        }
        let json = serde_json::to_string(&input)?;
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO settings (id, json) VALUES (1, ?1) \
             ON CONFLICT(id) DO UPDATE SET json = excluded.json",
            params![json],
        )?;
        Ok(input)
    }

    /// Decode a base64 image (optionally a `data:` URL) and save it as
    /// `<app_data>/photos/<name>.jpg`. Returns an absolute path.
    pub fn save_photo(&self, base64_data: &str, name: &str) -> Result<String> {
        let data = base64_data.trim();
        let payload = match data.find(',') {
            Some(idx) if data[..idx].starts_with("data:") && data[..idx].contains("base64") => {
                &data[idx + 1..]
            }
            _ => data,
        };
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(payload)
            .or_else(|_| base64::engine::general_purpose::STANDARD_NO_PAD.decode(payload))?;
        if bytes.is_empty() {
            return Err(Error::InvalidInput("data foto kosong".into()));
        }

        let safe: String = name
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let safe = safe.trim_matches('_');
        let safe = if safe.is_empty() {
            "bukti".to_owned()
        } else {
            safe.to_owned()
        };
        let filename = if safe.to_ascii_lowercase().ends_with(".jpg")
            || safe.to_ascii_lowercase().ends_with(".jpeg")
        {
            safe
        } else {
            format!("{safe}.jpg")
        };

        let mut dir = self.app_data_dir();
        dir.push("photos");
        std::fs::create_dir_all(&dir)?;
        let path = dir.join(filename);
        std::fs::write(&path, &bytes)?;
        Ok(path.to_string_lossy().into_owned())
    }
}

impl super::Pos {
    /// Directory used for photos and DB-adjacent files.
    pub(crate) fn app_data_dir(&self) -> std::path::PathBuf {
        let p = self.path();
        if p == std::path::Path::new(":memory:") || p.as_os_str().is_empty() {
            return std::env::temp_dir().join("angkringan-pos");
        }
        p.parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .unwrap_or_else(|| std::path::Path::new("."))
            .to_path_buf()
    }
}
