/// Error type used by every `pos_core::Pos` operation.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The caller has the `kasir` role and tried an owner-only operation.
    #[error("akses ditolak: operasi ini hanya untuk owner")]
    Forbidden,

    /// Login failed (unknown user, wrong password, or inactive account).
    #[error("autentikasi gagal: username atau kata sandi salah")]
    Unauthorized,

    /// Requested row does not exist.
    #[error("data tidak ditemukan: {0}")]
    NotFound(String),

    /// Invalid caller-supplied value.
    #[error("input tidak valid: {0}")]
    InvalidInput(String),

    /// Operation conflicts with the current state (e.g. paying twice).
    #[error("konflik: {0}")]
    Conflict(String),

    #[error("kesalahan database: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("kesalahan IO: {0}")]
    Io(#[from] std::io::Error),

    #[error("base64 tidak valid: {0}")]
    Base64(#[from] base64::DecodeError),

    #[error("JSON tidak valid: {0}")]
    Json(#[from] serde_json::Error),

    #[error("kesalahan kripto: {0}")]
    Crypto(String),
}

/// Convenience alias matching the contract: `Result<T>` is always
/// `std::result::Result<T, pos_core::Error>`.
pub type Result<T> = std::result::Result<T, Error>;
