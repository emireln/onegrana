//! Provider API keys are kept in the OS credential store
//! (Windows Credential Manager, macOS Keychain, Linux keyutils).
//! The webview can write or delete a key but never read one back.

use crate::error::AppResult;
use keyring::Entry;

const SERVICE: &str = "app.buckstree.desktop";

fn entry(provider: &str) -> AppResult<Entry> {
    Ok(Entry::new(SERVICE, &format!("ai:{provider}"))?)
}

pub fn set(provider: &str, key: &str) -> AppResult<()> {
    entry(provider)?.set_password(key.trim())?;
    Ok(())
}

pub fn get(provider: &str) -> AppResult<Option<String>> {
    match entry(provider)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

pub fn delete(provider: &str) -> AppResult<()> {
    match entry(provider)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    }
}
