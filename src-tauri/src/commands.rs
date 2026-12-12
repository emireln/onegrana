use crate::ai::{self, ChatRequest, StreamEvent, Wire};
use crate::auth::{self, User};
use crate::error::{AppError, AppResult};
use crate::ledger::{self, Account, Snapshot, Transaction};
use crate::{db, secrets, AppState, Session};
use rusqlite::Connection;
use serde::Serialize;
use std::collections::HashMap;
use tauri::ipc::Channel;
use tauri::State;

// ── Helpers ─────────────────────────────────────────────────────────────

fn with_ledger<T>(state: &AppState, f: impl FnOnce(&mut Connection) -> AppResult<T>) -> AppResult<T> {
    let mut guard = state.session.lock().unwrap();
    let session = guard.as_mut().ok_or_else(|| AppError::msg("auth.err.signInFirst"))?;
    f(&mut session.db)
}

fn current_user(state: &AppState) -> AppResult<String> {
    state.session.lock().unwrap().as_ref().map(|s| s.user.id.clone()).ok_or_else(|| AppError::msg("auth.err.signInFirst"))
}

fn open_session(state: &AppState, user: User) -> AppResult<User> {
    let dir = state.data_dir.join("profiles").join(&user.id);
    std::fs::create_dir_all(&dir).map_err(|e| AppError::msg(e.to_string()))?;
    let conn = db::open(&dir.join("ledger.db"))?;
    *state.session.lock().unwrap() = Some(Session { user: user.clone(), db: conn });
    Ok(user)
}

fn start_session(state: &AppState, user: User, remember: bool) -> AppResult<User> {
    let user = open_session(state, user)?;
    if remember {
        let _ = secrets::remember_session(&user.id);
    } else {
        let _ = secrets::forget_session();
    }
    Ok(user)
}

// ── Auth (works fully offline) ──────────────────────────────────────────

#[tauri::command]
pub fn auth_restore(state: State<'_, AppState>) -> AppResult<Option<User>> {
    if let Some(s) = state.session.lock().unwrap().as_ref() {
        return Ok(Some(s.user.clone()));
    }
    let Some(id) = secrets::remembered_session() else { return Ok(None) };
    let user = auth::by_id(&state.users.lock().unwrap(), &id)?;
    match user {
        Some(user) => Ok(Some(open_session(&state, user)?)),
        None => {
            let _ = secrets::forget_session();
            Ok(None)
        }
    }
}

#[tauri::command]
pub fn auth_exists(state: State<'_, AppState>, username: String) -> AppResult<bool> {
    auth::exists(&state.users.lock().unwrap(), &username)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Registered {
    user: User,
    recovery_code: String,
}

#[tauri::command]
pub fn auth_register(state: State<'_, AppState>, username: String, display_name: String, password: String, locale: String, remember: bool) -> AppResult<Registered> {
    let (user, recovery_code) = auth::register(&state.users.lock().unwrap(), &username, &display_name, &password, &locale)?;
    let user = start_session(&state, user, remember)?;
    Ok(Registered { user, recovery_code })
}

#[tauri::command]
pub fn auth_login(state: State<'_, AppState>, username: String, password: String, remember: bool) -> AppResult<User> {
    let user = auth::login(&state.users.lock().unwrap(), &username, &password)?;
    start_session(&state, user, remember)
}

#[tauri::command]
pub fn auth_reset(state: State<'_, AppState>, username: String, recovery_code: String, new_password: String, remember: bool) -> AppResult<User> {
    let user = auth::reset_password(&state.users.lock().unwrap(), &username, &recovery_code, &new_password)?;
    start_session(&state, user, remember)
}

#[tauri::command]
pub fn auth_set_locale(state: State<'_, AppState>, locale: String) -> AppResult<User> {
    let user_id = current_user(&state)?;
    let user = auth::set_locale(&state.users.lock().unwrap(), &user_id, &locale)?;
    if let Some(session) = state.session.lock().unwrap().as_mut() {
        if session.user.id == user.id {
            session.user = user.clone();
        }
    }
    Ok(user)
}

#[tauri::command]
pub fn auth_logout(state: State<'_, AppState>) -> AppResult<()> {
    state.ai.cancel_all();
    *state.session.lock().unwrap() = None;
    secrets::forget_session()
}

// ── Ledger (the signed-in profile's database) ───────────────────────────

#[tauri::command]
pub fn ledger_is_empty(state: State<'_, AppState>) -> AppResult<bool> {
    with_ledger(&state, |c| ledger::is_empty(c))
}

#[tauri::command]
pub fn ledger_snapshot(state: State<'_, AppState>) -> AppResult<Snapshot> {
    with_ledger(&state, |c| ledger::snapshot(c))
}

#[tauri::command]
pub fn ledger_import(state: State<'_, AppState>, snapshot: Snapshot) -> AppResult<()> {
    with_ledger(&state, |c| ledger::import(c, &snapshot))
}

#[tauri::command]
pub fn ledger_upsert_transaction(state: State<'_, AppState>, transaction: Transaction) -> AppResult<Transaction> {
    with_ledger(&state, |c| ledger::upsert_transaction(c, &transaction))?;
    Ok(transaction)
}

#[tauri::command]
pub fn ledger_upsert_transactions(state: State<'_, AppState>, transactions: Vec<Transaction>) -> AppResult<usize> {
    with_ledger(&state, |c| ledger::upsert_transactions(c, &transactions))?;
    Ok(transactions.len())
}

#[tauri::command]
pub fn ledger_delete_transaction(state: State<'_, AppState>, id: String) -> AppResult<()> {
    with_ledger(&state, |c| ledger::delete_transaction(c, &id))
}

#[tauri::command]
pub fn ledger_upsert_account(state: State<'_, AppState>, account: Account) -> AppResult<Account> {
    with_ledger(&state, |c| ledger::upsert_account(c, &account))?;
    Ok(account)
}

#[tauri::command]
pub fn ledger_delete_account(state: State<'_, AppState>, id: String) -> AppResult<()> {
    with_ledger(&state, |c| ledger::delete_account(c, &id))
}

#[tauri::command]
pub fn ledger_set_budget(state: State<'_, AppState>, category_id: String, monthly_limit: i64) -> AppResult<()> {
    with_ledger(&state, |c| ledger::set_budget(c, &category_id, monthly_limit))
}

#[tauri::command]
pub fn ledger_reset(state: State<'_, AppState>) -> AppResult<()> {
    with_ledger(&state, ledger::reset)
}

// ── API keys (write-only from the webview, per profile) ─────────────────

#[tauri::command]
pub fn secret_set(state: State<'_, AppState>, provider: String, key: String) -> AppResult<()> {
    if key.trim().is_empty() {
        return Err(AppError::msg("ai.err.emptyKey"));
    }
    secrets::set(&current_user(&state)?, &provider, &key)
}

#[tauri::command]
pub fn secret_delete(state: State<'_, AppState>, provider: String) -> AppResult<()> {
    secrets::delete(&current_user(&state)?, &provider)
}

#[tauri::command]
pub fn secret_status(state: State<'_, AppState>, providers: Vec<String>) -> AppResult<HashMap<String, bool>> {
    let user = current_user(&state)?;
    Ok(providers
        .into_iter()
        .map(|p| {
            let present = matches!(secrets::get(&user, &p), Ok(Some(_)));
            (p, present)
        })
        .collect())
}

// ── AI ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn ai_list_models(state: State<'_, AppState>, provider: String, wire: Wire, base_url: String, requires_key: bool) -> AppResult<Vec<String>> {
    let user = current_user(&state)?;
    let key = if requires_key { secrets::get(&user, &provider)? } else { None };
    if requires_key && key.is_none() {
        return Err(AppError::msg("ai.err.saveKeyFirst"));
    }
    ai::list_models(wire, &base_url, requires_key, key).await
}

#[tauri::command]
pub async fn ai_chat(state: State<'_, AppState>, request: ChatRequest, on_event: Channel<StreamEvent>) -> AppResult<()> {
    let id = request.request_id.clone();
    let user = current_user(&state)?;
    let key = if request.requires_key { secrets::get(&user, &request.provider)? } else { None };
    let cancel = state.ai.register(&id);
    let result = ai::stream_chat(request, key, cancel, |event| {
        let _ = on_event.send(event);
    })
    .await;
    state.ai.finish(&id);
    if let Err(error) = result {
        let _ = on_event.send(StreamEvent::Error { message: error.to_string() });
    }
    Ok(())
}

#[tauri::command]
pub fn ai_cancel(state: State<'_, AppState>, request_id: String) {
    state.ai.cancel(&request_id);
}
