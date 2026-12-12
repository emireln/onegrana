use rusqlite::Connection;
use std::path::Path;
use std::time::Duration;

/// Ordered schema migrations. Append new entries; never edit shipped ones.
const MIGRATIONS: &[&str] = &[
    // v1 — double-entry ledger.
    // Every transaction owns >= 2 postings whose amounts sum to zero.
    // A posting hits either a real account (balance sheet) or a category
    // (the income/expense side), never both.
    r#"
    CREATE TABLE accounts (
        id              TEXT PRIMARY KEY,
        name            TEXT NOT NULL,
        kind            TEXT NOT NULL CHECK (kind IN ('asset','liability')),
        subtype         TEXT NOT NULL,
        currency        TEXT NOT NULL,
        institution     TEXT,
        color           TEXT,
        opening_balance INTEGER NOT NULL DEFAULT 0,
        archived        INTEGER NOT NULL DEFAULT 0,
        sort            INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE categories (
        id        TEXT PRIMARY KEY,
        parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
        name      TEXT NOT NULL,
        kind      TEXT NOT NULL CHECK (kind IN ('income','expense','adjustment')),
        color     TEXT,
        icon      TEXT,
        sort      INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE transactions (
        id         TEXT PRIMARY KEY,
        date       TEXT NOT NULL,
        payee      TEXT NOT NULL,
        raw_payee  TEXT,
        memo       TEXT,
        status     TEXT NOT NULL DEFAULT 'cleared' CHECK (status IN ('pending','cleared','reconciled')),
        tags       TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE postings (
        id             TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        account_id     TEXT REFERENCES accounts(id),
        category_id    TEXT REFERENCES categories(id),
        amount         INTEGER NOT NULL,
        CHECK ((account_id IS NULL) <> (category_id IS NULL))
    );

    CREATE INDEX idx_transactions_date ON transactions(date);
    CREATE INDEX idx_postings_txn ON postings(transaction_id);
    CREATE INDEX idx_postings_account ON postings(account_id);
    CREATE INDEX idx_postings_category ON postings(category_id);

    CREATE TABLE budgets (
        category_id   TEXT PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE,
        monthly_limit INTEGER NOT NULL
    );
    "#,
];

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let mut conn = Connection::open(path)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    migrate(&mut conn)?;
    Ok(conn)
}

fn migrate(conn: &mut Connection) -> rusqlite::Result<()> {
    let raw: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let current = usize::try_from(raw.max(0)).unwrap_or(0);
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(current) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", (index + 1) as i64)?;
        tx.commit()?;
    }
    Ok(())
}
