use crate::ai::{self, ChatRequest, StreamEvent, Wire};
use crate::error::{AppError, AppResult};
use crate::ledger::{self, Snapshot, Transaction};
use crate::{secrets, AppState};
use std::collections::HashMap;
use tauri::ipc::Channel;
use tauri::State;

// ── Ledger ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn ledger_is_empty(state: State<'_, AppState>) -> AppResult<bool> {
    ledger::is_empty(&state.db.lock().unwrap())
}

#[tauri::command]
pub fn ledger_snapshot(state: State<'_, AppState>) -> AppResult<Snapshot> {
    ledger::snapshot(&state.db.lock().unwrap())
}

#[tauri::command]
pub fn ledger_import(state: State<'_, AppState>, snapshot: Snapshot) -> AppResult<()> {
    ledger::import(&mut state.db.lock().unwrap(), &snapshot)
}

#[tauri::command]
pub fn ledger_upsert_transaction(state: State<'_, AppState>, transaction: Transaction) -> AppResult<Transaction> {
    ledger::upsert_transaction(&mut state.db.lock().unwrap(), &transaction)?;
    Ok(transaction)
}

#[tauri::command]
pub fn ledger_delete_transaction(state: State<'_, AppState>, id: String) -> AppResult<()> {
    ledger::delete_transaction(&state.db.lock().unwrap(), &id)
}

#[tauri::command]
pub fn ledger_reset(state: State<'_, AppState>) -> AppResult<()> {
    ledger::reset(&state.db.lock().unwrap())
}

// ── API keys (write-only from the webview) ──────────────────────────────

#[tauri::command]
pub fn secret_set(provider: String, key: String) -> AppResult<()> {
    if key.trim().is_empty() {
        return Err(AppError::msg("API key is empty"));
    }
    secrets::set(&provider, &key)
}

#[tauri::command]
pub fn secret_delete(provider: String) -> AppResult<()> {
    secrets::delete(&provider)
}

#[tauri::command]
pub fn secret_status(providers: Vec<String>) -> HashMap<String, bool> {
    providers
        .into_iter()
        .map(|p| {
            let present = matches!(secrets::get(&p), Ok(Some(_)));
            (p, present)
        })
        .collect()
}

// ── AI ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn ai_list_models(provider: String, wire: Wire, base_url: String, requires_key: bool) -> AppResult<Vec<String>> {
    let key = secrets::get(&provider)?;
    if requires_key && key.is_none() {
        return Err(AppError::msg("Save an API key first"));
    }
    ai::list_models(wire, &base_url, key).await
}

#[tauri::command]
pub async fn ai_chat(state: State<'_, AppState>, request: ChatRequest, on_event: Channel<StreamEvent>) -> AppResult<()> {
    let id = request.request_id.clone();
    let cancel = state.ai.register(&id);
    let key = secrets::get(&request.provider)?;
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
