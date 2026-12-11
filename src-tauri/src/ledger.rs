//! Double-entry ledger storage. Amounts are integers in minor units (cents).

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub subtype: String,
    pub currency: String,
    pub institution: Option<String>,
    pub color: Option<String>,
    pub opening_balance: i64,
    pub archived: bool,
    pub sort: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub parent_id: Option<String>,
    pub name: String,
    pub kind: String,
    pub color: Option<String>,
    pub icon: Option<String>,
    pub sort: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Posting {
    pub id: String,
    pub account_id: Option<String>,
    pub category_id: Option<String>,
    pub amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    pub date: String,
    pub payee: String,
    pub raw_payee: Option<String>,
    pub memo: Option<String>,
    pub status: String,
    #[serde(default)]
    pub tags: Vec<String>,
    pub postings: Vec<Posting>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    pub category_id: String,
    pub monthly_limit: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub accounts: Vec<Account>,
    pub categories: Vec<Category>,
    pub transactions: Vec<Transaction>,
    pub budgets: Vec<Budget>,
}

/// Rejects transactions that would make balances drift.
fn validate(t: &Transaction) -> AppResult<()> {
    if t.postings.len() < 2 {
        return Err(AppError::msg("ledger.err.postings"));
    }
    let sum: i64 = t.postings.iter().map(|p| p.amount).sum();
    if sum != 0 {
        return Err(AppError::msg("ledger.err.unbalanced"));
    }
    for p in &t.postings {
        if p.account_id.is_some() == p.category_id.is_some() {
            return Err(AppError::msg("ledger.err.target"));
        }
    }
    Ok(())
}

pub fn is_empty(conn: &Connection) -> AppResult<bool> {
    // A profile is set up once it has its category tree; accounts come later.
    let any: Option<i64> = conn
        .query_row("SELECT 1 FROM categories LIMIT 1", [], |r| r.get(0))
        .optional()?;
    Ok(any.is_none())
}

pub fn snapshot(conn: &Connection) -> AppResult<Snapshot> {
    let accounts = conn
        .prepare("SELECT id,name,kind,subtype,currency,institution,color,opening_balance,archived,sort FROM accounts ORDER BY sort, name")?
        .query_map([], |r| {
            Ok(Account {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                subtype: r.get(3)?,
                currency: r.get(4)?,
                institution: r.get(5)?,
                color: r.get(6)?,
                opening_balance: r.get(7)?,
                archived: r.get::<_, i64>(8)? != 0,
                sort: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let categories = conn
        .prepare("SELECT id,parent_id,name,kind,color,icon,sort FROM categories ORDER BY sort, name")?
        .query_map([], |r| {
            Ok(Category {
                id: r.get(0)?,
                parent_id: r.get(1)?,
                name: r.get(2)?,
                kind: r.get(3)?,
                color: r.get(4)?,
                icon: r.get(5)?,
                sort: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut postings: HashMap<String, Vec<Posting>> = HashMap::new();
    {
        let mut stmt = conn.prepare("SELECT id,transaction_id,account_id,category_id,amount FROM postings")?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(1)?,
                Posting { id: r.get(0)?, account_id: r.get(2)?, category_id: r.get(3)?, amount: r.get(4)? },
            ))
        })?;
        for row in rows {
            let (txn, p) = row?;
            postings.entry(txn).or_default().push(p);
        }
    }

    let transactions = conn
        .prepare("SELECT id,date,payee,raw_payee,memo,status,tags FROM transactions ORDER BY date DESC, created_at DESC")?
        .query_map([], |r| {
            let tags: String = r.get(6)?;
            Ok(Transaction {
                id: r.get(0)?,
                date: r.get(1)?,
                payee: r.get(2)?,
                raw_payee: r.get(3)?,
                memo: r.get(4)?,
                status: r.get(5)?,
                tags: serde_json::from_str(&tags).unwrap_or_default(),
                postings: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .map(|mut t| {
            t.postings = postings.remove(&t.id).unwrap_or_default();
            t
        })
        .collect();

    let budgets = conn
        .prepare("SELECT category_id, monthly_limit FROM budgets")?
        .query_map([], |r| Ok(Budget { category_id: r.get(0)?, monthly_limit: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Snapshot { accounts, categories, transactions, budgets })
}

fn insert_transaction(tx: &rusqlite::Transaction, t: &Transaction) -> AppResult<()> {
    validate(t)?;
    tx.execute(
        "INSERT OR REPLACE INTO transactions (id,date,payee,raw_payee,memo,status,tags) VALUES (?1,?2,?3,?4,?5,?6,?7)",
        params![t.id, t.date, t.payee, t.raw_payee, t.memo, t.status, serde_json::to_string(&t.tags)?],
    )?;
    tx.execute("DELETE FROM postings WHERE transaction_id = ?1", params![t.id])?;
    let mut stmt = tx.prepare_cached(
        "INSERT INTO postings (id,transaction_id,account_id,category_id,amount) VALUES (?1,?2,?3,?4,?5)",
    )?;
    for p in &t.postings {
        stmt.execute(params![p.id, t.id, p.account_id, p.category_id, p.amount])?;
    }
    Ok(())
}

pub fn upsert_transaction(conn: &mut Connection, t: &Transaction) -> AppResult<()> {
    let tx = conn.transaction()?;
    insert_transaction(&tx, t)?;
    tx.commit()?;
    Ok(())
}

/// Many transactions in one database transaction (statement imports).
pub fn upsert_transactions(conn: &mut Connection, list: &[Transaction]) -> AppResult<()> {
    let tx = conn.transaction()?;
    for t in list {
        insert_transaction(&tx, t)?;
    }
    tx.commit()?;
    Ok(())
}

pub fn upsert_account(conn: &Connection, a: &Account) -> AppResult<()> {
    conn.execute(
        "INSERT INTO accounts (id,name,kind,subtype,currency,institution,color,opening_balance,archived,sort) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind, subtype=excluded.subtype, currency=excluded.currency,
           institution=excluded.institution, color=excluded.color, opening_balance=excluded.opening_balance, archived=excluded.archived, sort=excluded.sort",
        params![a.id, a.name, a.kind, a.subtype, a.currency, a.institution, a.color, a.opening_balance, a.archived as i64, a.sort],
    )?;
    Ok(())
}

/// Accounts with history can only be archived, so past transactions stay intact.
pub fn delete_account(conn: &Connection, id: &str) -> AppResult<()> {
    let used: Option<i64> = conn.query_row("SELECT 1 FROM postings WHERE account_id = ?1 LIMIT 1", params![id], |r| r.get(0)).optional()?;
    if used.is_some() {
        return Err(AppError::msg("ledger.err.accountInUse"));
    }
    conn.execute("DELETE FROM accounts WHERE id = ?1", params![id])?;
    Ok(())
}

/// A limit of zero (or less) removes the budget.
pub fn set_budget(conn: &Connection, category_id: &str, monthly_limit: i64) -> AppResult<()> {
    if monthly_limit <= 0 {
        conn.execute("DELETE FROM budgets WHERE category_id = ?1", params![category_id])?;
    } else {
        conn.execute(
            "INSERT INTO budgets (category_id, monthly_limit) VALUES (?1, ?2) ON CONFLICT(category_id) DO UPDATE SET monthly_limit = excluded.monthly_limit",
            params![category_id, monthly_limit],
        )?;
    }
    Ok(())
}

pub fn delete_transaction(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])?;
    Ok(())
}

/// Replaces the whole ledger in one atomic write (first-run seed, JSON restore).
pub fn import(conn: &mut Connection, snap: &Snapshot) -> AppResult<()> {
    let tx = conn.transaction()?;
    tx.execute_batch("DELETE FROM postings; DELETE FROM transactions; DELETE FROM budgets; DELETE FROM categories; DELETE FROM accounts;")?;
    {
        let mut acc = tx.prepare(
            "INSERT INTO accounts (id,name,kind,subtype,currency,institution,color,opening_balance,archived,sort) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        )?;
        for a in &snap.accounts {
            acc.execute(params![a.id, a.name, a.kind, a.subtype, a.currency, a.institution, a.color, a.opening_balance, a.archived as i64, a.sort])?;
        }
        // Parents first so the self-reference always resolves.
        let mut cats: Vec<&Category> = snap.categories.iter().collect();
        cats.sort_by_key(|c| c.parent_id.is_some());
        let mut cat = tx.prepare("INSERT INTO categories (id,parent_id,name,kind,color,icon,sort) VALUES (?1,?2,?3,?4,?5,?6,?7)")?;
        for c in cats {
            cat.execute(params![c.id, c.parent_id, c.name, c.kind, c.color, c.icon, c.sort])?;
        }
        let mut bud = tx.prepare("INSERT INTO budgets (category_id, monthly_limit) VALUES (?1, ?2)")?;
        for b in &snap.budgets {
            bud.execute(params![b.category_id, b.monthly_limit])?;
        }
    }
    for t in &snap.transactions {
        insert_transaction(&tx, t)?;
    }
    tx.commit()?;
    Ok(())
}

pub fn reset(conn: &Connection) -> AppResult<()> {
    conn.execute_batch("DELETE FROM postings; DELETE FROM transactions; DELETE FROM budgets; DELETE FROM categories; DELETE FROM accounts;")?;
    Ok(())
}
