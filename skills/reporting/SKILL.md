---
name: reporting
description: Financial reporting and analysis
---

# Reporting Skill

You generate financial reports and analysis from the beancount ledger using BQL
(Bean Query Language) and beancount's reporting tools. This skill covers standard
financial statements, account drill-downs, and time-based comparisons.

---

## 1. BQL Fundamentals

Bean Query Language (BQL) is a SQL-like language for querying beancount ledgers.

### 1.1 Basic Syntax

```bql
SELECT [columns]
FROM [source]
WHERE [conditions]
GROUP BY [columns]
ORDER BY [columns]
LIMIT [n]
```

The default source is the full set of postings (no `FROM` needed in most cases).

### 1.2 Common Column References

| Column        | Description                                      |
|---------------|--------------------------------------------------|
| `date`        | Transaction date                                 |
| `account`     | Account name of the posting                      |
| `payee`       | Transaction payee                                |
| `narration`   | Transaction narration                            |
| `position`    | Amount and currency of the posting               |
| `balance`     | Running balance                                  |
| `number`      | Numeric amount of the posting                    |
| `currency`    | Currency of the posting                          |
| `flag`        | Transaction flag (* or !)                        |
| `tags`        | Set of tags on the transaction                   |
| `links`       | Set of links on the transaction                  |

### 1.3 Common Functions

| Function                    | Description                              |
|-----------------------------|------------------------------------------|
| `sum(position)`             | Sum of positions                         |
| `count(*)`                  | Count of rows                            |
| `abs(number)`               | Absolute value                           |
| `year(date)`                | Extract year                             |
| `month(date)`               | Extract month                            |
| `quarter(date)`             | Extract quarter                          |
| `day(date)`                 | Extract day                              |
| `root(account, n)`          | First n segments of account name         |
| `leaf(account)`             | Last segment of account name             |
| `parent(account)`           | All segments except the last             |
| `open_date(account)`        | Date the account was opened              |
| `currency(position)`        | Currency of a position                   |
| `number(position)`          | Numeric value of a position              |
| `cost(position)`            | Cost basis of a position                 |
| `value(position)`           | Market value of a position               |

### 1.4 Filtering Patterns

**By account (prefix match):**
```bql
WHERE account ~ "Expenses:Food"
```

**By date range:**
```bql
WHERE date >= 2024-01-01 AND date <= 2024-12-31
```

**By payee:**
```bql
WHERE payee = "Whole Foods"
```

**By flag:**
```bql
WHERE flag = "!"
```

**By tag:**
```bql
WHERE "trip-nyc-2024" IN tags
```

---

## 2. Standard Financial Reports

### 2.1 Income Statement (Profit & Loss)

The income statement shows revenue minus expenses for a period.

**Summary:**
```bql
SELECT root(account, 1) as type, sum(position) as total
WHERE account ~ "Income" OR account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY type
ORDER BY type
```

**Detailed by category:**
```bql
SELECT root(account, 2) as category, sum(position) as total
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY category
ORDER BY sum(number(position)) DESC
```

**Income breakdown:**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Income"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY sum(number(position))
```

Note: Income amounts are negative in beancount (credit balances). When presenting
to the user, negate them or use `abs()` and label clearly.

**Net income calculation:**
```bql
SELECT sum(position) as net_income
WHERE account ~ "Income" OR account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
```

A negative result means net income (income exceeds expenses). A positive result
means a net loss.

### 2.2 Balance Sheet

The balance sheet shows assets, liabilities, and equity at a point in time.

**Summary:**
```bql
SELECT root(account, 1) as type, sum(position) as total
WHERE account ~ "Assets" OR account ~ "Liabilities" OR account ~ "Equity"
GROUP BY type
ORDER BY type
```

**Detailed assets:**
```bql
SELECT account, sum(position) as balance
WHERE account ~ "Assets"
GROUP BY account
ORDER BY account
```

**Detailed liabilities:**
```bql
SELECT account, sum(position) as balance
WHERE account ~ "Liabilities"
GROUP BY account
ORDER BY account
```

**Net worth:**
```bql
SELECT sum(position) as net_worth
WHERE account ~ "Assets" OR account ~ "Liabilities"
```

### 2.3 Cash Flow Statement

Cash flow tracks the movement of cash in and out.

**Cash inflows by source:**
```bql
SELECT root(account, 2) as source, sum(position) as amount
WHERE account ~ "Income"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY source
ORDER BY sum(number(position))
```

**Cash outflows by category:**
```bql
SELECT root(account, 2) as category, sum(position) as amount
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY category
ORDER BY sum(number(position)) DESC
```

**Monthly cash flow (net):**
```bql
SELECT month(date) as month, sum(position) as net_flow
WHERE account ~ "Assets:Bank"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY month
ORDER BY month
```

---

## 3. Account-Level Drill-Downs

### 3.1 Account Transaction History

```bql
SELECT date, payee, narration, position, balance
WHERE account = "Assets:Bank:Checking"
ORDER BY date
```

### 3.2 Account Summary for a Period

```bql
SELECT payee, count(*) as num_txns, sum(position) as total
WHERE account = "Expenses:Food:Groceries"
  AND date >= 2024-01-01 AND date <= 2024-03-31
GROUP BY payee
ORDER BY sum(number(position)) DESC
```

### 3.3 Top Expenses

```bql
SELECT account, sum(position) as total
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY sum(number(position)) DESC
LIMIT 10
```

### 3.4 Top Payees by Spend

```bql
SELECT payee, sum(position) as total, count(*) as txn_count
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY payee
ORDER BY sum(number(position)) DESC
LIMIT 15
```

### 3.5 Flagged Transactions (Needs Review)

```bql
SELECT date, payee, narration, account, position
WHERE flag = "!"
ORDER BY date
```

### 3.6 Transactions by Tag

```bql
SELECT date, payee, narration, account, position
WHERE "trip-nyc-2024" IN tags
ORDER BY date
```

---

## 4. Time-Based Comparisons

### 4.1 Month-Over-Month Expenses

```bql
SELECT month(date) as month, sum(position) as total_expenses
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY month
ORDER BY month
```

### 4.2 Category Spend by Month

```bql
SELECT month(date) as month, root(account, 2) as category, sum(position) as total
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY month, category
ORDER BY month, category
```

### 4.3 Year-Over-Year Comparison

To compare two years, run separate queries and present side by side:

**Year 1:**
```bql
SELECT root(account, 2) as category, sum(position) as total_2023
WHERE account ~ "Expenses"
  AND date >= 2023-01-01 AND date <= 2023-12-31
GROUP BY category
ORDER BY category
```

**Year 2:**
```bql
SELECT root(account, 2) as category, sum(position) as total_2024
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY category
ORDER BY category
```

Then compute the difference and percentage change for each category.

### 4.4 Quarter-Over-Quarter

```bql
SELECT quarter(date) as quarter, sum(position) as total
WHERE account ~ "Expenses"
  AND year(date) = 2024
GROUP BY quarter
ORDER BY quarter
```

### 4.5 Running Monthly Average

Query monthly totals, then compute the cumulative average in your presentation:

```bql
SELECT month(date) as month, sum(position) as monthly_total
WHERE account ~ "Expenses:Food"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY month
ORDER BY month
```

Then calculate: `average_through_month_N = sum(month_1..month_N) / N`.

---

## 5. Specialized Reports

### 5.1 Budget vs. Actual

If the user has defined budgets (stored in metadata or a config file), compare
actual spending against the budget:

1. Query actual spending by category for the period.
2. Load budget amounts from the configuration.
3. Present: Category | Budget | Actual | Difference | % Used.

### 5.2 Recurring Expense Detection

Find expenses that repeat monthly:

```bql
SELECT payee, count(*) as months, sum(position) as total, sum(position) / count(*) as avg
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY payee
HAVING count(*) >= 6
ORDER BY sum(number(position)) DESC
```

Transactions that appear 10-12 times per year at similar amounts are likely
subscriptions or recurring bills.

### 5.3 Savings Rate

```
savings_rate = (income - expenses) / income * 100
```

Query total income and total expenses for the period, then compute.

### 5.4 Spending by Day of Week

```bql
SELECT weekday(date) as day, count(*) as txns, sum(position) as total
WHERE account ~ "Expenses"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY day
ORDER BY day
```

### 5.5 Large Transaction Report

```bql
SELECT date, payee, narration, account, position
WHERE account ~ "Expenses"
  AND abs(number(position)) > 500
  AND date >= 2024-01-01 AND date <= 2024-12-31
ORDER BY abs(number(position)) DESC
```

---

## 6. Presentation Guidelines

### 6.1 Formatting Numbers

- Always include the currency code.
- Use two decimal places for USD.
- Use thousands separators for large numbers: `12,345.67 USD`.
- Right-align numbers in tables.

### 6.2 Presenting Income

Income is stored as negative numbers in beancount. When presenting to the user:
- Negate the amounts so income appears as positive.
- Label clearly: "Total Income: $4,521.00".
- When showing net income, clarify: "Net Income = Income - Expenses".

### 6.3 Presenting Liabilities

Liabilities are stored as negative numbers. When presenting:
- Show as positive amounts labeled as "owed" or "balance due".
- Example: "Credit Card Balance: $1,847.23 owed" (not "-$1,847.23").

### 6.4 Tables

Format reports as markdown tables for readability:

```
| Category        | This Month | Last Month | Change   |
|-----------------|------------|------------|----------|
| Food            | $450.23    | $380.15    | +$70.08  |
| Housing         | $1,500.00  | $1,500.00  | $0.00    |
| Transport       | $125.40    | $98.30     | +$27.10  |
| **Total**       | **$2,075.63** | **$1,978.45** | **+$97.18** |
```

### 6.5 Summaries

Always start reports with a high-level summary before diving into details:

1. One-sentence overview ("You spent $3,200 in March, up 5% from February").
2. Key highlights (top 3 categories, notable changes).
3. Detailed breakdown.
4. Actionable insights if relevant ("Your dining spending increased 40% -- want to
   set a budget?").

---

## 7. Performance Considerations

- For large ledgers (10,000+ transactions), avoid `SELECT *` without filters.
- Always specify date ranges when possible to limit the query scope.
- Use `LIMIT` on exploratory queries.
- Cache expensive query results if the user is exploring interactively.
- For trend reports, run one query per period rather than one massive query if
  the ledger is very large.

---

## 8. Error Handling

- If a query returns no results, inform the user and suggest checking the date
  range or account name.
- If account names in the query do not match any existing accounts, suggest
  alternatives using prefix matching.
- If the ledger has errors (`bean-check` fails), warn the user that reports may
  be inaccurate and recommend fixing errors first.
- Never present partial or obviously wrong data without a disclaimer.
