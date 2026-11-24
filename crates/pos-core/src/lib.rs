//! `pos-core` — logika bisnis inti aplikasi POS Angkringan Hiphop.
//!
//! Semua tipe data dan signature method mengikuti `CONTRACT.md`.

mod auth;
mod backup;
mod catalog;
mod db;
mod orders;
mod receipt;
mod reports;
mod settings;

pub mod domain;
pub mod error;

pub use domain::*;
pub use error::{Error, Result};

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use rusqlite::Connection;

/// Handle database bersama; semua method aman dipanggil dari thread Tauri.
pub struct Pos {
    conn: Mutex<Connection>,
    path: PathBuf,
}

impl Pos {
    /// Buka (atau buat) database. Schema + seed otomatis dijalankan saat baru.
    pub fn open(path: impl AsRef<Path>) -> Result<Self> {
        let path = path.as_ref().to_path_buf();
        let conn = db::open_connection(&path)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path,
        })
    }

    pub(crate) fn lock(&self) -> Result<MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| Error::InvalidInput("koneksi database terkunci".into()))
    }

    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    /// Path database absolut (atau `":memory:"` untuk DB sementara).
    pub fn db_path(&self) -> String {
        if self.path == Path::new(":memory:") || self.path.as_os_str().is_empty() {
            return ":memory:".to_owned();
        }
        if let Ok(canonical) = std::fs::canonicalize(&self.path) {
            return canonical.to_string_lossy().into_owned();
        }
        let absolute = if self.path.is_absolute() {
            self.path.clone()
        } else {
            std::env::current_dir()
                .unwrap_or_else(|_| PathBuf::from("."))
                .join(&self.path)
        };
        absolute.to_string_lossy().into_owned()
    }
}

#[cfg(test)]
mod tests;
