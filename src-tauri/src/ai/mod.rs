//! Bring-your-own-key AI. The frontend owns the provider catalogue (names,
//! logos, base URLs); this module only speaks the three wire formats that
//! cover every supported provider and streams tokens back over a Channel.

mod sse;
mod wire;

use crate::error::{AppError, AppResult};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::Notify;

pub use wire::Wire;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatRequest {
    pub request_id: String,
    pub provider: String,
    pub wire: Wire,
    pub base_url: String,
    pub model: String,
    pub system: Option<String>,
    pub messages: Vec<ChatMessage>,
    pub temperature: Option<f32>,
    pub max_tokens: Option<u32>,
    #[serde(default = "default_true")]
    pub requires_key: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum StreamEvent {
    Started,
    Delta { text: String },
    #[serde(rename_all = "camelCase")]
    Done { finish_reason: Option<String> },
    Error { message: String },
}

/// Cooperative cancellation token that wakes pending network awaits immediately.
#[derive(Default)]
pub struct CancelHandle {
    flag: AtomicBool,
    notify: Notify,
}

impl CancelHandle {
    pub fn cancel(&self) {
        self.flag.store(true, Ordering::SeqCst);
        self.notify.notify_waiters();
    }
    pub fn is_cancelled(&self) -> bool {
        self.flag.load(Ordering::SeqCst)
    }
    pub async fn cancelled(&self) {
        if self.is_cancelled() {
            return;
        }
        self.notify.notified().await;
    }
}

/// Cancellation handles for in-flight requests, keyed by request id.
#[derive(Default)]
pub struct Registry {
    inflight: Mutex<HashMap<String, Arc<CancelHandle>>>,
}

impl Registry {
    pub fn register(&self, id: &str) -> Arc<CancelHandle> {
        let handle = Arc::new(CancelHandle::default());
        self.inflight.lock().unwrap().insert(id.to_string(), handle.clone());
        handle
    }
    pub fn cancel(&self, id: &str) {
        if let Some(handle) = self.inflight.lock().unwrap().get(id) {
            handle.cancel();
        }
    }
    pub fn cancel_all(&self) {
        for handle in self.inflight.lock().unwrap().values() {
            handle.cancel();
        }
    }
    pub fn finish(&self, id: &str) {
        self.inflight.lock().unwrap().remove(id);
    }
}

fn stream_client() -> AppResult<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(90))
        .user_agent(concat!("onegrana/", env!("CARGO_PKG_VERSION")))
        .build()?)
}

fn models_client() -> AppResult<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(15))
        .user_agent(concat!("onegrana/", env!("CARGO_PKG_VERSION")))
        .build()?)
}

fn validate_base(url: &str, requires_key: bool) -> AppResult<String> {
    let trimmed = url.trim().trim_end_matches('/');
    let parsed = reqwest::Url::parse(trimmed).map_err(|_| AppError::msg("invalid base URL"))?;
    let host = parsed.host_str().unwrap_or("");
    let is_loopback = matches!(host, "localhost" | "127.0.0.1" | "::1" | "[::1]");
    match parsed.scheme() {
        "https" => Ok(trimmed.to_string()),
        "http" if !requires_key || is_loopback => Ok(trimmed.to_string()),
        _ => Err(AppError::msg("HTTPS required for keyed providers")),
    }
}

/// Pulls a readable message out of a provider's JSON error body.
fn error_message(status: reqwest::StatusCode, body: &str) -> String {
    let detail = serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|v| {
            v.pointer("/error/message")
                .or_else(|| v.pointer("/message"))
                .or_else(|| v.pointer("/error"))
                .and_then(|m| m.as_str().map(str::to_string))
        })
        .unwrap_or_else(|| body.chars().take(300).collect());
    format!("{} — {}", status.as_u16(), detail.trim())
}

fn dispatch_events<F>(wire: Wire, events: Vec<String>, finish: &mut Option<String>, emit: &F) -> AppResult<()>
where
    F: Fn(StreamEvent),
{
    for data in events {
        if data == "[DONE]" {
            continue;
        }
        let Ok(value) = serde_json::from_str::<serde_json::Value>(&data) else { continue };
        let parsed = wire::parse_event(wire, &value);
        if let Some(message) = parsed.error {
            return Err(AppError::msg(message));
        }
        if let Some(text) = parsed.text {
            if !text.is_empty() {
                emit(StreamEvent::Delta { text });
            }
        }
        if let Some(reason) = parsed.finish {
            *finish = Some(reason);
        }
    }
    Ok(())
}

pub async fn stream_chat<F>(req: ChatRequest, key: Option<String>, cancel: Arc<CancelHandle>, emit: F) -> AppResult<()>
where
    F: Fn(StreamEvent),
{
    if req.requires_key && key.is_none() {
        return Err(AppError::msg(format!("ai.err.noKey|{}", req.provider)));
    }
    let base = validate_base(&req.base_url, req.requires_key)?;
    let http = wire::chat_request(&stream_client()?, &req, &base, key.as_deref())?;
    let response = tokio::select! {
        biased;
        _ = cancel.cancelled() => {
            emit(StreamEvent::Done { finish_reason: Some("cancelled".into()) });
            return Ok(());
        }
        res = http.send() => res?,
    };
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(AppError::msg(error_message(status, &body)));
    }

    emit(StreamEvent::Started);
    let mut parser = sse::Parser::default();
    let mut finish: Option<String> = None;
    let mut stream = response.bytes_stream();
    let mut was_cancelled = false;

    loop {
        let next = tokio::select! {
            biased;
            _ = cancel.cancelled() => {
                finish = Some("cancelled".into());
                was_cancelled = true;
                break;
            }
            item = stream.next() => item,
        };
        let Some(chunk) = next else { break };
        let events = parser.feed(&chunk?);
        dispatch_events(req.wire, events, &mut finish, &emit)?;
    }
    if !was_cancelled {
        dispatch_events(req.wire, parser.finish(), &mut finish, &emit)?;
    }
    emit(StreamEvent::Done { finish_reason: finish });
    Ok(())
}

pub async fn list_models(wire: Wire, base_url: &str, requires_key: bool, key: Option<String>) -> AppResult<Vec<String>> {
    let base = validate_base(base_url, requires_key)?;
    let response = wire::models_request(&models_client()?, wire, &base, key.as_deref()).send().await?;
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(AppError::msg(error_message(status, &body)));
    }
    let value: serde_json::Value = response.json().await?;
    let mut models = wire::parse_models(wire, &value);
    models.sort();
    models.dedup();
    Ok(models)
}
