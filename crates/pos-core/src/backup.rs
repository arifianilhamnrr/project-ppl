//! Database backup / restore using SQLite's online backup API.

use std::path::Path;

use rusqlite::DatabaseName;

use crate::error::{Error, Result};

fn check_sqlite_file(path: &Path) -> Result<()> {
    use std::io::Read;
    if !path.exists() {
        return Err(Error::NotFound(format!(
            "file database {} tidak ditemukan",
            path.display()
        )));
    }
    let mut file = std::fs::File::open(path)?;
    let mut header = [0_u8; 16];
    file.read_exact(&mut header)?;
    if &header != b"SQLite format 3\0" {
        return Err(Error::InvalidInput("file bukan database SQLite".into()));
    }
    Ok(())
}

impl super::Pos {
    /// Create a consistent copy of the open database at `dest`.
    pub fn backup_db(&self, dest: &str) -> Result<()> {
        let path = Path::new(dest);
        if path.as_os_str().is_empty() {
            return Err(Error::InvalidInput("path tujuan backup kosong".into()));
        }
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            std::fs::create_dir_all(parent)?;
        }
        let conn = self.lock()?;
        conn.backup(DatabaseName::Main, path, None)?;
        Ok(())
    }

    /// Replace the contents of the open database with a previous backup.
    pub fn restore_db(&self, src: &str) -> Result<()> {
        let path = Path::new(src);
        check_sqlite_file(path)?;
        let mut conn = self.lock()?;
        conn.restore(
            DatabaseName::Main,
            path,
            None::<fn(rusqlite::backup::Progress)>,
        )?;
        Ok(())
    }
}
