/// Minimal incremental Server-Sent Events parser: feed raw bytes, get back
/// the `data:` payload of every completed event.
#[derive(Default)]
pub struct Parser {
    buffer: Vec<u8>,
    data: Vec<String>,
}

impl Parser {
    fn handle_line(&mut self, raw: &[u8], out: &mut Vec<String>) {
        let trimmed = raw.strip_suffix(b"\r").unwrap_or(raw);
        let line = String::from_utf8_lossy(trimmed);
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

    pub fn feed(&mut self, bytes: &[u8]) -> Vec<String> {
        self.buffer.extend_from_slice(bytes);
        let mut out = Vec::new();
        while let Some(pos) = self.buffer.iter().position(|&b| b == b'\n') {
            let line: Vec<u8> = self.buffer.drain(..=pos).collect();
            self.handle_line(&line[..line.len() - 1], &mut out);
        }
        out
    }

    /// Flushes any final event if the stream closed without a trailing blank line.
    pub fn finish(&mut self) -> Vec<String> {
        let mut out = Vec::new();
        if !self.buffer.is_empty() {
            let rest = std::mem::take(&mut self.buffer);
            self.handle_line(&rest, &mut out);
        }
        if !self.data.is_empty() {
            out.push(self.data.join("\n"));
            self.data.clear();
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

    #[test]
    fn preserves_utf8_split_across_chunks_and_flushes_eof() {
        let mut p = Parser::default();
        let payload = "data: café — ação\n".as_bytes();
        // Split right in the middle of the multi-byte 'é' (0xC3 0xA9)
        let split = payload.iter().position(|&b| b == 0xC3).unwrap() + 1;
        assert!(p.feed(&payload[..split]).is_empty());
        assert!(p.feed(&payload[split..]).is_empty());
        assert_eq!(p.finish(), vec!["café — ação".to_string()]);
    }
}
