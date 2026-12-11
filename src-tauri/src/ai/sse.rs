/// Minimal incremental Server-Sent Events parser: feed raw bytes, get back
/// the `data:` payload of every completed event.
#[derive(Default)]
pub struct Parser {
    buffer: String,
    data: Vec<String>,
}

impl Parser {
    pub fn feed(&mut self, bytes: &[u8]) -> Vec<String> {
        self.buffer.push_str(&String::from_utf8_lossy(bytes));
        let mut out = Vec::new();
        while let Some(pos) = self.buffer.find('\n') {
            let line: String = self.buffer.drain(..=pos).collect();
            let line = line.trim_end_matches(['\r', '\n']);
            if line.is_empty() {
                if !self.data.is_empty() {
                    out.push(self.data.join("\n"));
                    self.data.clear();
                }
            } else if let Some(rest) = line.strip_prefix("data:") {
                self.data.push(rest.strip_prefix(' ').unwrap_or(rest).to_string());
            }
            // `event:`, `id:`, `retry:` and comments are not needed: every
            // provider repeats the event type inside the JSON payload.
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::Parser;

    #[test]
    fn splits_events_across_chunks() {
        let mut p = Parser::default();
        assert!(p.feed(b"data: {\"a\":").is_empty());
        assert_eq!(p.feed(b"1}\n\ndata: [DONE]\r\n\r\n"), vec!["{\"a\":1}".to_string(), "[DONE]".to_string()]);
    }
}
