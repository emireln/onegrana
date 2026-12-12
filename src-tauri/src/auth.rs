//! Offline accounts. Profiles live in a local `users.db`; passwords and
//! recovery codes are stored only as Argon2id hashes. Each profile gets its
//! own ledger database, so nothing is shared between people on one computer.

use crate::error::{AppError, AppResult};
use argon2::password_hash::SaltString;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::path::Path;
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub created_at: String,
    /// UI language for this profile: "en" or "pt-BR"
    pub locale: String,
}

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id             TEXT PRIMARY KEY,
            username       TEXT NOT NULL UNIQUE,
            display_name   TEXT NOT NULL,
            password_hash  TEXT NOT NULL,
            recovery_hash  TEXT NOT NULL,
            created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_login     TEXT
        );
        "#,
    )?;
    // Profiles created before languages existed default to English.
    let has_locale = conn.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'locale'")?.exists([])?;
    if !has_locale {
        conn.execute_batch("ALTER TABLE users ADD COLUMN locale TEXT NOT NULL DEFAULT 'en';")?;
    }
    Ok(conn)
}

fn hash(secret: &str) -> AppResult<String> {
    let mut raw = [0u8; 16];
    getrandom::fill(&mut raw).map_err(|e| AppError::msg(e.to_string()))?;
    let salt = SaltString::encode_b64(&raw).map_err(|e| AppError::msg(e.to_string()))?;
    Argon2::default()
        .hash_password(secret.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::msg(e.to_string()))
}

fn verify(secret: &str, stored: &str) -> bool {
    PasswordHash::new(stored)
        .map(|h| Argon2::default().verify_password(secret.as_bytes(), &h).is_ok())
        .unwrap_or(false)
}

/// Only the languages the app ships; anything else falls back to English.
pub fn normalize_locale(locale: &str) -> &'static str {
    if locale.eq_ignore_ascii_case("pt-BR") || locale.to_ascii_lowercase().starts_with("pt") {
        "pt-BR"
    } else {
        "en"
    }
}

/// Usernames are case-insensitive: 3–32 of a–z, 0–9, dot, dash, underscore.
pub fn normalize(username: &str) -> AppResult<String> {
    let u = username.trim().to_lowercase();
    let ok_chars = u.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-'));
    if !(3..=32).contains(&u.len()) || !ok_chars {
        return Err(AppError::msg("auth.err.username"));
    }
    Ok(u)
}

fn check_password(password: &str) -> AppResult<()> {
    if password.chars().count() < 8 {
        return Err(AppError::msg("auth.err.passwordShort"));
    }
    Ok(())
}

/// XXXX-XXXX-XXXX from an unambiguous alphabet (no 0/O, 1/I/L).
fn recovery_code() -> AppResult<String> {
    const ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // 31 symbols
    const LIMIT: u8 = 248; // 31 * 8 — largest multiple of 31 <= 256 (unbiased rejection sampling)
    let mut chars = String::with_capacity(12);
    let mut buf = [0u8; 32];
    while chars.len() < 12 {
        getrandom::fill(&mut buf).map_err(|e| AppError::msg(e.to_string()))?;
        for &b in &buf {
            if b < LIMIT {
                chars.push(ALPHABET[(b as usize) % ALPHABET.len()] as char);
                if chars.len() == 12 {
                    break;
                }
            }
        }
    }
    Ok(format!("{}-{}-{}", &chars[0..4], &chars[4..8], &chars[8..12]))
}

fn normalize_code(code: &str) -> String {
    code.chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>().to_uppercase()
}

fn row_to_user(r: &rusqlite::Row) -> rusqlite::Result<User> {
    Ok(User { id: r.get(0)?, username: r.get(1)?, display_name: r.get(2)?, created_at: r.get(3)?, locale: r.get(4)? })
}

pub fn exists(conn: &Connection, username: &str) -> AppResult<bool> {
    let u = normalize(username)?;
    Ok(conn.query_row("SELECT 1 FROM users WHERE username = ?1", params![u], |_| Ok(())).optional()?.is_some())
}

pub fn by_id(conn: &Connection, id: &str) -> AppResult<Option<User>> {
    Ok(conn
        .query_row("SELECT id, username, display_name, created_at, locale FROM users WHERE id = ?1", params![id], row_to_user)
        .optional()?)
}

pub fn register(conn: &Connection, username: &str, display_name: &str, password: &str, locale: &str) -> AppResult<(User, String)> {
    let u = normalize(username)?;
    check_password(password)?;
    if exists(conn, &u)? {
        return Err(AppError::msg("auth.err.taken"));
    }
    let code = recovery_code()?;
    let id = uuid::Uuid::new_v4().to_string();
    let name = if display_name.trim().is_empty() { u.clone() } else { display_name.trim().to_string() };
    conn.execute(
        "INSERT INTO users (id, username, display_name, password_hash, recovery_hash, locale) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, u, name, hash(password)?, hash(&normalize_code(&code))?, normalize_locale(locale)],
    )?;
    Ok((by_id(conn, &id)?.expect("just inserted"), code))
}

pub fn login(conn: &Connection, username: &str, password: &str) -> AppResult<User> {
    let u = normalize(username)?;
    let row: Option<(String, String)> = conn
        .query_row("SELECT id, password_hash FROM users WHERE username = ?1", params![u], |r| Ok((r.get(0)?, r.get(1)?)))
        .optional()?;
    match row {
        Some((id, stored)) if verify(password, &stored) => {
            conn.execute("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?1", params![id])?;
            Ok(by_id(conn, &id)?.expect("exists"))
        }
        _ => Err(AppError::msg("auth.err.wrongPassword")),
    }
}

pub fn reset_password(conn: &Connection, username: &str, code: &str, new_password: &str) -> AppResult<User> {
    let u = normalize(username)?;
    check_password(new_password)?;
    let row: Option<(String, String)> = conn
        .query_row("SELECT id, recovery_hash FROM users WHERE username = ?1", params![u], |r| Ok((r.get(0)?, r.get(1)?)))
        .optional()?;
    match row {
        Some((id, stored)) if verify(&normalize_code(code), &stored) => {
            conn.execute("UPDATE users SET password_hash = ?1, last_login = CURRENT_TIMESTAMP WHERE id = ?2", params![hash(new_password)?, id])?;
            Ok(by_id(conn, &id)?.expect("exists"))
        }
        _ => Err(AppError::msg("auth.err.wrongCode")),
    }
}

pub fn set_locale(conn: &Connection, id: &str, locale: &str) -> AppResult<User> {
    conn.execute("UPDATE users SET locale = ?1 WHERE id = ?2", params![normalize_locale(locale), id])?;
    by_id(conn, id)?.ok_or_else(|| AppError::msg("auth.err.signInFirst"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn register_login_reset() {
        let conn = open(Path::new(":memory:")).unwrap();
        let (user, code) = register(&conn, "Ana.Lima", "Ana", "correct horse", "pt-BR").unwrap();
        assert_eq!(user.username, "ana.lima");
        assert_eq!(user.locale, "pt-BR");
        assert_eq!(set_locale(&conn, &user.id, "en").unwrap().locale, "en");
        assert!(exists(&conn, "ANA.LIMA").unwrap());
        assert!(login(&conn, "ana.lima", "wrong pass").is_err());
        assert!(login(&conn, "ana.lima", "correct horse").is_ok());
        assert!(reset_password(&conn, "ana.lima", "AAAA-BBBB-CCCC", "new password").is_err());
        assert!(reset_password(&conn, "ana.lima", &code.to_lowercase(), "new password").is_ok());
        assert!(login(&conn, "ana.lima", "new password").is_ok());
    }
}
