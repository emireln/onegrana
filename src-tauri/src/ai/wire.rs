//! Request builders and stream parsers for the three wire formats.
//! - `openai`:    OpenAI, DeepSeek, OpenRouter, Kimi (Moonshot), xAI, Mistral,
//!                Groq, Qwen (DashScope), Perplexity, Ollama — all OpenAI-compatible.
//! - `anthropic`: Anthropic Messages API.
//! - `gemini`:    Google Generative Language API.

use super::ChatRequest;
use crate::error::AppResult;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Wire {
    Openai,
    Anthropic,
    Gemini,
}

pub enum Parsed {
    Text(String),
    Finish(String),
    Error(String),
    Ignore,
}

pub fn chat_request(
    client: &reqwest::Client,
    req: &ChatRequest,
    base: &str,
    key: Option<&str>,
) -> AppResult<reqwest::RequestBuilder> {
    Ok(match req.wire {
        Wire::Openai => {
            let mut messages = Vec::new();
            if let Some(system) = &req.system {
                messages.push(json!({ "role": "system", "content": system }));
            }
            for m in &req.messages {
                messages.push(json!({ "role": m.role, "content": m.content }));
            }
            let mut body = json!({ "model": req.model, "messages": messages, "stream": true });
            if let Some(t) = req.temperature {
                body["temperature"] = json!(t);
            }
            if let Some(n) = req.max_tokens {
                body["max_tokens"] = json!(n);
            }
            let mut rb = client
                .post(format!("{base}/chat/completions"))
                .header("X-Title", "onegrana")
                .header("HTTP-Referer", "https://github.com/emireln/buckstree")
                .json(&body);
            if let Some(key) = key {
                rb = rb.bearer_auth(key);
            }
            rb
        }
        Wire::Anthropic => {
            let messages: Vec<Value> = req
                .messages
                .iter()
                .map(|m| json!({ "role": if m.role == "assistant" { "assistant" } else { "user" }, "content": m.content }))
                .collect();
            let mut body = json!({
                "model": req.model,
                "max_tokens": req.max_tokens.unwrap_or(4096),
                "messages": messages,
                "stream": true,
            });
            if let Some(system) = &req.system {
                body["system"] = json!(system);
            }
            if let Some(t) = req.temperature {
                body["temperature"] = json!(t);
            }
            client
                .post(format!("{base}/messages"))
                .header("x-api-key", key.unwrap_or_default())
                .header("anthropic-version", "2023-06-01")
                .json(&body)
        }
        Wire::Gemini => {
            let contents: Vec<Value> = req
                .messages
                .iter()
                .map(|m| {
                    json!({
                        "role": if m.role == "assistant" { "model" } else { "user" },
                        "parts": [{ "text": m.content }],
                    })
                })
                .collect();
            let mut body = json!({ "contents": contents });
            if let Some(system) = &req.system {
                body["systemInstruction"] = json!({ "parts": [{ "text": system }] });
            }
            let mut config = json!({});
            if let Some(t) = req.temperature {
                config["temperature"] = json!(t);
            }
            if let Some(n) = req.max_tokens {
                config["maxOutputTokens"] = json!(n);
            }
            body["generationConfig"] = config;
            client
                .post(format!("{base}/models/{}:streamGenerateContent?alt=sse", req.model))
                .header("x-goog-api-key", key.unwrap_or_default())
                .json(&body)
        }
    })
}

pub fn parse_event(wire: Wire, v: &Value) -> Parsed {
    if let Some(message) = v.pointer("/error/message").and_then(Value::as_str) {
        return Parsed::Error(message.to_string());
    }
    match wire {
        Wire::Openai => {
            let choice = &v["choices"][0];
            if let Some(text) = choice.pointer("/delta/content").and_then(Value::as_str) {
                return Parsed::Text(text.to_string());
            }
            if let Some(reason) = choice["finish_reason"].as_str() {
                return Parsed::Finish(reason.to_string());
            }
            Parsed::Ignore
        }
        Wire::Anthropic => match v["type"].as_str() {
            Some("content_block_delta") => match v.pointer("/delta/text").and_then(Value::as_str) {
                Some(text) => Parsed::Text(text.to_string()),
                None => Parsed::Ignore,
            },
            Some("message_delta") => match v.pointer("/delta/stop_reason").and_then(Value::as_str) {
                Some(reason) => Parsed::Finish(reason.to_string()),
                None => Parsed::Ignore,
            },
            _ => Parsed::Ignore,
        },
        Wire::Gemini => {
            let candidate = &v["candidates"][0];
            let text: String = candidate
                .pointer("/content/parts")
                .and_then(Value::as_array)
                .map(|parts| parts.iter().filter_map(|p| p["text"].as_str()).collect())
                .unwrap_or_default();
            if !text.is_empty() {
                return Parsed::Text(text);
            }
            match candidate["finishReason"].as_str() {
                Some(reason) => Parsed::Finish(reason.to_lowercase()),
                None => Parsed::Ignore,
            }
        }
    }
}

pub fn models_request(client: &reqwest::Client, wire: Wire, base: &str, key: Option<&str>) -> reqwest::RequestBuilder {
    match wire {
        Wire::Openai => {
            let rb = client.get(format!("{base}/models"));
            match key {
                Some(key) => rb.bearer_auth(key),
                None => rb,
            }
        }
        Wire::Anthropic => client
            .get(format!("{base}/models?limit=100"))
            .header("x-api-key", key.unwrap_or_default())
            .header("anthropic-version", "2023-06-01"),
        Wire::Gemini => client
            .get(format!("{base}/models?pageSize=200"))
            .header("x-goog-api-key", key.unwrap_or_default()),
    }
}

pub fn parse_models(wire: Wire, v: &Value) -> Vec<String> {
    match wire {
        Wire::Openai | Wire::Anthropic => v["data"]
            .as_array()
            .map(|items| items.iter().filter_map(|m| m["id"].as_str().map(str::to_string)).collect())
            .unwrap_or_default(),
        Wire::Gemini => v["models"]
            .as_array()
            .map(|items| {
                items
                    .iter()
                    .filter(|m| {
                        m["supportedGenerationMethods"]
                            .as_array()
                            .is_some_and(|methods| methods.iter().any(|x| x == "generateContent"))
                    })
                    .filter_map(|m| m["name"].as_str().map(|n| n.trim_start_matches("models/").to_string()))
                    .collect()
            })
            .unwrap_or_default(),
    }
}
