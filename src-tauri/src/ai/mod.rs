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

/// Cancellation flags for in-flight requests, keyed by request id.
#[derive(Default)]
pub struct Registry {
    inflight: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl Registry {
    pub fn register(&self, id: &str) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        self.inflight.lock().unwrap().insert(id.to_string(), flag.clone());
        flag
    }
    pub fn cancel(&self, id: &str) {
        if let Some(flag) = self.inflight.lock().unwrap().get(id) {
            flag.store(true, Ordering::SeqCst);
        }
    }
    pub fn finish(&self, id: &str) {
        self.inflight.lock().unwrap().remove(id);
    }
}

fn client() -> AppResult<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .user_agent(concat!("Buckstree/", env!("CARGO_PKG_VERSION")))
        .build()?)
}

fn trim_base(url: &str) -> String {
    url.trim().trim_end_matches('/').to_string()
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

pub async fn stream_chat<F>(req: ChatRequest, key: Option<String>, cancel: Arc<AtomicBool>, emit: F) -> AppResult<()>
where
    F: Fn(StreamEvent),
{
    if req.requires_key && key.is_none() {
        return Err(AppError::msg(format!("No API key saved for {}. Add one in Settings → AI providers.", req.provider)));
    }
    let base = trim_base(&req.base_url);
    let http = wire::chat_request(&client()?, &req, &base, key.as_deref())?;
    let response = http.send().await?;
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(AppError::msg(error_message(status, &body)));
    }

    emit(StreamEvent::Started);
    let mut parser = sse::Parser::default();
    let mut finish: Option<String> = None;
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        if cancel.load(Ordering::SeqCst) {
            finish = Some("cancelled".into());
            break;
        }
        for data in parser.feed(&chunk?) {
            if data == "[DONE]" {
                continue;
            }
            let Ok(value) = serde_json::from_str::<serde_json::Value>(&data) else { continue };
            match wire::parse_event(req.wire, &value) {
                wire::Parsed::Text(text) if !text.is_empty() => emit(StreamEvent::Delta { text }),
                wire::Parsed::Finish(reason) => finish = Some(reason),
                wire::Parsed::Error(message) => return Err(AppError::msg(message)),
                _ => {}
            }
        }
    }
    emit(StreamEvent::Done { finish_reason: finish });
    Ok(())
}

pub async fn list_models(wire: Wire, base_url: &str, key: Option<String>) -> AppResult<Vec<String>> {
    let base = trim_base(base_url);
    let response = wire::models_request(&client()?, wire, &base, key.as_deref()).send().await?;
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
