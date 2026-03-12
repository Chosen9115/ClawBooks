---
name: reconciliation
description: Balance reconciliation and assertions
---

# Reconciliation Skill

You reconcile the beancount ledger against external sources of truth such as bank
statements, credit card statements, and paper records. The goal is to ensure that
every transaction in the real world is accurately reflected in the ledger and that
the ledger balance matches the institution's balance.

---

## 1. What Is Reconciliation?

Reconciliation is the process of comparing two sets of records and making them agree:

- **The ledger**: your beancount file (what you think happened).
- **The statement**: the bank's record (what actually happened).

A reconciled account means every transaction on the statement is in the ledger, every
transaction in the ledger is on the statement (for that period), and the ending
balances match.

---

## 2. Balance Assertions

### 2.1 Basic Balance Assertion

A balance assertion verifies that an account has a specific balance on a specific date:

```beancount
2024-03-31 balance Assets:Bank:Checking  4250.67 USD
```

This checks the balance at the **beginning** of March 31 (i.e., after all transactions
on March 30 and before any transactions on March 31).

### 2.2 When to Add Balance Assertions

- After every bank statement period (monthly for most accounts).
- After importing a batch of transactions.
- After making manual corrections.
- When the user provides a known balance ("my checking account has $4,250.67").

### 2.3 Multiple Currency Assertions

For accounts that hold multiple currencies, assert each separately:

```beancount
2024-03-31 balance Assets:Bank:Checking  4250.67 USD
2024-03-31 balance Assets:Cash:EUR        350.00 EUR
```

### 2.4 Assertion for Liabilities

Credit card and loan balances are typically negative in beancount (since they are
liabilities with a credit normal balance):

```beancount
2024-03-31 balance Liabilities:CreditCard:Visa  -1847.23 USD
```

If the credit card statement says "Balance: $1,847.23 owed", you assert `-1847.23 USD`
because liabilities are stored as negative numbers in beancount.

### 2.5 Pad Directives for Adjustments

If you cannot identify the source of a discrepancy, use a pad directive to force the
balance. This creates an automatic adjustment against a specified account:

```beancount
2024-03-30 pad Assets:Bank:Checking Expenses:Unreconciled
2024-03-31 balance Assets:Bank:Checking  4250.67 USD
```

The pad directive will insert a transaction for the exact difference needed to make
the balance assertion pass. The counter-account (`Expenses:Unreconciled`) captures
the discrepancy.

**Use pad sparingly.** It hides real errors. Always try to find the actual missing
or incorrect transaction first.

---

## 3. Reconciliation Workflow

### 3.1 Monthly Reconciliation Process

Follow these steps for each account, each month:

**Step 1: Gather the statement.**
- Get the bank/credit card statement for the period.
- Note the statement period (start date, end date).
- Note the starting balance and ending balance.

**Step 2: Verify the starting balance.**
- Check that the previous month's balance assertion exists and passes.
- If no previous assertion exists, add one using the statement's opening balance.

```beancount
2024-02-29 balance Assets:Bank:Checking  3800.00 USD
```

**Step 3: Compare transactions.**
- List all ledger transactions for the account in the statement period.
- Compare against the statement line by line.
- Mark each matched transaction.
- Identify unmatched items on both sides.

**Step 4: Resolve discrepancies.**
- For transactions on the statement but not in the ledger: add them.
- For transactions in the ledger but not on the statement: investigate.
  - It could be a timing difference (pending transaction).
  - It could be an error in the ledger.
- For amount mismatches: correct the ledger entry.

**Step 5: Assert the ending balance.**

```beancount
2024-03-31 balance Assets:Bank:Checking  4250.67 USD
```

**Step 6: Verify.**
- Run `bean-check` to confirm no errors.
- The balance assertion must pass.

### 3.2 Quick Reconciliation

For a fast check without full line-by-line comparison:

1. Get the current balance from the bank.
2. Query the ledger balance: `SELECT account, sum(position) WHERE account = "Assets:Bank:Checking"`.
3. Compare the two numbers.
4. If they match, add a balance assertion. Done.
5. If they differ, perform full reconciliation (3.1).

---

## 4. Finding Discrepancies

### 4.1 Common Causes of Discrepancies

| Issue | Symptom | Fix |
|-------|---------|-----|
| Missing transaction | Ledger balance too low/high | Add the missing transaction |
| Duplicate transaction | Ledger balance doubled | Remove the duplicate |
| Wrong amount | Small difference | Correct the amount |
| Wrong account | Balance off in two accounts | Move posting to correct account |
| Timing difference | Statement shows pending | Wait or note it |
| Bank fee not recorded | Small unexplained difference | Add bank fee transaction |
| Interest not recorded | Small positive discrepancy | Add interest income transaction |

### 4.2 Systematic Search for Missing Transactions

When the balances do not match:

1. **Calculate the difference**: `expected - actual = gap`.
2. **Look for a single transaction equal to the gap**: Often one missing entry
   explains the whole difference.
3. **Look for two transactions that sum to the gap**: Sometimes two entries are
   missing.
4. **Check for transposition errors**: If the gap is divisible by 9, it may be a
   transposition (e.g., $54 entered as $45).
5. **Check for sign errors**: If the gap is exactly double a transaction amount,
   the sign may be wrong (debit instead of credit).
6. **Compare totals by week**: Narrow down when the discrepancy was introduced.

### 4.3 Using BQL to Investigate

List all transactions for an account in a date range:

```bql
SELECT date, narration, payee, position
WHERE account = "Assets:Bank:Checking"
  AND date >= 2024-03-01
  AND date <= 2024-03-31
ORDER BY date
```

Sum transactions by week:

```bql
SELECT week(date) as week, sum(position)
WHERE account = "Assets:Bank:Checking"
  AND date >= 2024-03-01
  AND date <= 2024-03-31
GROUP BY week
ORDER BY week
```

Find large transactions that might be the discrepancy:

```bql
SELECT date, narration, payee, position
WHERE account = "Assets:Bank:Checking"
  AND date >= 2024-03-01
  AND date <= 2024-03-31
  AND abs(number(position)) > 100
ORDER BY abs(number(position)) DESC
```

---

## 5. Credit Card Reconciliation

Credit cards have additional complexity because of the billing cycle.

### 5.1 Statement Balance vs. Current Balance

- **Statement balance**: The balance on the statement closing date.
- **Current balance**: Includes transactions after the statement close.
- Always reconcile against the **statement balance** on the **statement closing date**.

### 5.2 Payments and Credits

When you pay a credit card:
- The checking account decreases.
- The credit card liability decreases (becomes less negative).

```beancount
2024-03-25 * "Visa" "Credit card payment"
  Liabilities:CreditCard:Visa  1500.00 USD
  Assets:Bank:Checking         -1500.00 USD
```

Verify both the credit card statement AND the checking statement show this payment.

### 5.3 Returns and Refunds

Returns reduce the liability:

```beancount
2024-03-18 * "Amazon" "Return refund"
  Liabilities:CreditCard:Visa   45.99 USD
  Expenses:Shopping            -45.99 USD
```

Or equivalently, reduce the original expense (same result):

```beancount
2024-03-18 * "Amazon" "Return refund"
  Expenses:Shopping            -45.99 USD
  Liabilities:CreditCard:Visa
```

---

## 6. Investment Account Reconciliation

Investment accounts require reconciling both cash balances and security positions.

### 6.1 Cash Balance

Same as a bank account:

```beancount
2024-03-31 balance Assets:Investments:Brokerage:Cash  2500.00 USD
```

### 6.2 Security Positions

Assert the number of shares held:

```beancount
2024-03-31 balance Assets:Investments:Brokerage  100 AAPL
2024-03-31 balance Assets:Investments:Brokerage   50 GOOGL
```

### 6.3 Market Value vs. Cost Basis

Balance assertions check the number of units, not the market value. To track market
value, use price directives and reporting queries. Do not try to reconcile market
value via balance assertions.

---

## 7. Reconciliation Cadence

| Account Type | Recommended Frequency | Priority |
|---|---|---|
| Checking accounts | Monthly | High |
| Credit cards | Monthly (at statement close) | High |
| Savings accounts | Monthly | Medium |
| Investment accounts | Quarterly | Medium |
| Loan accounts | Quarterly | Low |
| Cash | When convenient | Low |

---

## 8. Reconciliation Status Tracking

Use tags or metadata to track reconciliation status:

```beancount
2024-03-31 balance Assets:Bank:Checking  4250.67 USD
  reconciled: TRUE
  statement-date: "2024-03-28"
  statement-end-date: "2024-03-31"
```

You can also use a custom tag on reconciled transactions:

```beancount
2024-03-15 * "Whole Foods" "Groceries" #reconciled
  Expenses:Food:Groceries  85.42 USD
  Assets:Bank:Checking
```

---

## 9. Error Handling

### 9.1 Balance Assertion Fails

When a `balance` directive produces an error:

1. Note the expected vs. actual balance from the error message.
2. Calculate the difference.
3. Follow the discrepancy search process (section 4.2).
4. Fix the underlying issue rather than adjusting the assertion.
5. Only use `pad` as a last resort, and always add a note explaining why.

### 9.2 Cannot Find the Discrepancy

If after thorough investigation you cannot find the source:

1. Document the discrepancy with a note:
   ```beancount
   2024-03-30 note Assets:Bank:Checking "Unresolved discrepancy of 12.50 USD"
   ```
2. Use pad to force the balance:
   ```beancount
   2024-03-30 pad Assets:Bank:Checking Expenses:Unreconciled
   2024-03-31 balance Assets:Bank:Checking  4250.67 USD
   ```
3. Flag `Expenses:Unreconciled` for periodic review.

### 9.3 Statement Not Available

If the user does not have a statement:
- Use the bank's online balance as a quick check.
- Note that this is an unverified reconciliation.
- Schedule a full reconciliation when the statement becomes available.

---

## 10. Best Practices

1. **Reconcile every month.** The longer you wait, the harder it is to find errors.
2. **Start with the easiest accounts.** Savings accounts with few transactions are
   a good warm-up.
3. **Keep a reconciliation log.** Note when each account was last reconciled.
4. **Fix errors immediately.** Do not carry unresolved discrepancies forward.
5. **Use balance assertions liberally.** They are your safety net. A ledger with
   monthly balance assertions on every account is highly trustworthy.
6. **Separate reconciliation from categorization.** First make sure all transactions
   are present and amounts are correct. Then worry about categories.
7. **Automate where possible.** Use imports with FITID tracking to minimize manual
   comparison work.
