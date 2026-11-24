//! Password hashing and the shared role check for owner-only operations.

use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::Argon2;

use crate::error::{Error, Result};

/// Hash a plaintext password into an Argon2id PHC string (never plaintext).
pub(crate) fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|e| Error::Crypto(format!("gagal meng-hash kata sandi: {e}")))
}

/// Constant-time-ish verification against a stored PHC string.
pub(crate) fn verify_password(password: &str, stored_hash: &str) -> bool {
    match PasswordHash::new(stored_hash) {
        Ok(parsed) => Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

/// Owner-only gate. The contract requires every owner-only operation to
/// reject a caller whose role string is `kasir` with `Error::Forbidden`.
pub(crate) fn require_owner(actor: &str) -> Result<()> {
    if actor.trim().eq_ignore_ascii_case("kasir") {
        return Err(Error::Forbidden);
    }
    Ok(())
}
