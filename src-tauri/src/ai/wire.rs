//! Request builders and stream parsers for the three wire formats.
//! - `openai`: OpenAI, DeepSeek, OpenRouter, Kimi (Moonshot), xAI, Mistral,
//!   Groq, Qwen (DashScope), Perplexity, Ollama — all OpenAI-compatible.
//! - `anthropic`: Anthropic Messages API.
//! - `gemini`: Google Generative Language API.

use super::ChatRequest;
use crate::error::{AppError, AppResult};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Wire {
    Openai,
    Anthropic,
    Gemini,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Parsed {
    pub text: Option<String>,
    pub finish: Option<String>,
    pub error: Option<String>,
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
            let mut rb = client.post(format!("{base}/chat/completions")).json(&body);
            if req.provider == "openrouter" || base.contains("openrouter.ai") {
                rb = rb
                    .header("X-Title", "onegrana")
                    .header("HTTP-Referer", "https://github.com/emireln/onegrana");
            }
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
            let model = req.model.trim().strip_prefix("models/").unwrap_or(req.model.trim());
            if model.is_empty() || model.contains('/') || model.contains('?') || model.contains('#') || model.contains("..") {
                return Err(AppError::msg("invalid model id"));
            }
            client
                .post(format!("{base}/models/{model}:streamGenerateContent?alt=sse"))
                .header("x-goog-api-key", key.unwrap_or_default())
                .json(&body)
        }
    })
}

pub fn parse_event(wire: Wire, v: &Value) -> Parsed {
    if let Some(message) = v
        .pointer("/error/message")
        .or_else(|| v.pointer("/error"))
        .and_then(Value::as_str)
    {
        return Parsed { error: Some(message.to_string()), ..Default::default() };
    }
    let mut parsed = Parsed::default();
    match wire {
        Wire::Openai => {
            let choice = &v["choices"][0];
            if let Some(text) = choice.pointer("/delta/content").and_then(Value::as_str) {
                if !text.is_empty() {
                    parsed.text = Some(text.to_string());
                }
            }
            if let Some(reason) = choice["finish_reason"].as_str() {
                parsed.finish = Some(reason.to_string());
            }
        }
        Wire::Anthropic => match v["type"].as_str() {
            Some("content_block_delta") => {
                if let Some(text) = v.pointer("/delta/text").and_then(Value::as_str) {
                    if !text.is_empty() {
                        parsed.text = Some(text.to_string());
                    }
                }
            }
            Some("message_delta") => {
                if let Some(reason) = v.pointer("/delta/stop_reason").and_then(Value::as_str) {
                    parsed.finish = Some(reason.to_string());
                }
            }
            _ => {}
        },
        Wire::Gemini => {
            let candidate = &v["candidates"][0];
            let text: String = candidate
                .pointer("/content/parts")
                .and_then(Value::as_array)
                .map(|parts| {
                    parts
                        .iter()
                        .filter(|p| p["thought"].as_bool() != Some(true))
                        .filter_map(|p| p["text"].as_str())
                        .collect()
                })
                .unwrap_or_default();
            if !text.is_empty() {
                parsed.text = Some(text);
            }
            if let Some(reason) = candidate["finishReason"].as_str() {
                parsed.finish = Some(reason.to_lowercase());
            }
        }
    }
    parsed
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gemini_skips_thought_parts_and_keeps_finish_reason() {
        let event = json!({
            "candidates": [{
                "content": {
                    "parts": [
                        { "text": "internal reasoning", "thought": true },
                        { "text": "final answer" }
                    ]
                },
                "finishReason": "STOP"
            }]
        });
        assert_eq!(
            parse_event(Wire::Gemini, &event),
            Parsed { text: Some("final answer".into()), finish: Some("stop".into()), error: None }
        );
    }

    #[test]
    fn openai_keeps_finish_reason_with_empty_delta_and_parses_string_error() {
        let done = json!({ "choices": [{ "delta": { "content": "" }, "finish_reason": "stop" }] });
        assert_eq!(
            parse_event(Wire::Openai, &done),
            Parsed { text: None, finish: Some("stop".into()), error: None }
        );
        let err = json!({ "error": "model not found" });
        assert_eq!(
            parse_event(Wire::Openai, &err),
            Parsed { text: None, finish: None, error: Some("model not found".into()) }
        );
    }
}
