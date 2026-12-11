//! Secrets live in the OS credential store (Windows Credential Manager,
//! macOS Keychain, Linux keyutils), namespaced per local profile.
//! The webview can write or delete an API key but never read one back.

use crate::error::AppResult;
use keyring::Entry;

// Kept from the Buckstree days so saved keys survive the rename
const SERVICE: &str = "app.buckstree.desktop";

fn entry(account: &str) -> AppResult<Entry> {
    Ok(Entry::new(SERVICE, account)?)
}

fn get_raw(account: &str) -> AppResult<Option<String>> {
    match entry(account)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

fn delete_raw(account: &str) -> AppResult<()> {
    match entry(account)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    }
}

fn key_account(user: &str, provider: &str) -> String {
    format!("ai:{user}:{provider}")
}

pub fn set(user: &str, provider: &str, key: &str) -> AppResult<()> {
    entry(&key_account(user, provider))?.set_password(key.trim())?;
    Ok(())
}

pub fn get(user: &str, provider: &str) -> AppResult<Option<String>> {
    get_raw(&key_account(user, provider))
}

pub fn delete(user: &str, provider: &str) -> AppResult<()> {
    delete_raw(&key_account(user, provider))
}

// ── "Keep me signed in" ────────────────────────────────────────────────

const SESSION: &str = "session";

pub fn remember_session(user_id: &str) -> AppResult<()> {
    entry(SESSION)?.set_password(user_id)?;
    Ok(())
}

pub fn remembered_session() -> Option<String> {
    get_raw(SESSION).ok().flatten()
}

pub fn forget_session() -> AppResult<()> {
    delete_raw(SESSION)
}
