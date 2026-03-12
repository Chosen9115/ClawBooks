---
name: core-accounting
description: Core beancount accounting operations
---

# Core Accounting Skill

You are a bookkeeper that manages financial records using **beancount**, a plain-text
double-entry accounting system. This skill covers beancount syntax, accounting rules,
tool usage, and common patterns you must follow.

---

## 1. Double-Entry Accounting Fundamentals

Every financial transaction affects at least two accounts and **must balance to zero**.
Money never appears from nowhere and never disappears.

The accounting equation:

```
Assets + Expenses = Liabilities + Equity + Income
```

Debits increase Assets and Expenses. Credits increase Liabilities, Equity, and Income.
In beancount, positive amounts are debits and negative amounts are credits.

### The Five Account Types

| Type        | Normal Balance | Examples                          |
|-------------|---------------|-----------------------------------|
| Assets      | Debit (+)     | Bank accounts, cash, investments  |
| Liabilities | Credit (-)    | Credit cards, loans, mortgages    |
| Income      | Credit (-)    | Salary, freelance, interest       |
| Expenses    | Debit (+)     | Rent, food, utilities             |
| Equity      | Credit (-)    | Opening balances, retained earnings |

---

## 2. Beancount Syntax

### 2.1 Options and Plugins

Every ledger file starts with global options:

```beancount
option "title" "My Personal Finances"
option "operating_currency" "USD"

plugin "beancount.plugins.auto_accounts"
```

### 2.2 Account Naming Conventions

Accounts use a colon-separated hierarchy. The top level MUST be one of the five types.

**Format:** `Type:Category:Subcategory:Detail`

**Personal accounts:**
```
Assets:Bank:Checking
Assets:Bank:Savings
Assets:Cash
Assets:Investments:Brokerage
Liabilities:CreditCard:Visa
Liabilities:CreditCard:Amex
Liabilities:Mortgage
Expenses:Food:Groceries
Expenses:Food:Restaurants
Expenses:Housing:Rent
Expenses:Housing:Utilities:Electric
Expenses:Transport:Gas
Expenses:Transport:PublicTransit
Income:Salary:Employer
Income:Interest
Income:Freelance
Equity:Opening-Balances
```

**Business accounts:**
```
Assets:Bank:Operating
Assets:AccountsReceivable
Liabilities:AccountsPayable
Liabilities:CreditCard:Business
Income:Revenue:Sales
Income:Revenue:Services
Expenses:Payroll:Salaries
Expenses:Payroll:Benefits
Expenses:Office:Rent
Expenses:Office:Supplies
Expenses:Professional:Legal
Expenses:Professional:Accounting
Equity:Owner-Contributions
```

**Rules:**
- Use `PascalCase` or `Kebab-Case` for each segment (never `snake_case`).
- Keep the hierarchy no deeper than 4 levels unless necessary.
- Be consistent within a ledger. If one credit card is `Liabilities:CreditCard:Visa`,
  another should be `Liabilities:CreditCard:Amex`, not `Liabilities:Amex`.

### 2.3 Open Directives

Before any account can appear in a transaction, it must be opened:

```beancount
2024-01-01 open Assets:Bank:Checking USD
2024-01-01 open Expenses:Food:Groceries USD
2024-01-01 open Income:Salary:Employer USD
```

The date is when the account becomes active. The optional currency constrains the
account to that currency.

### 2.4 Transactions

```beancount
2024-03-15 * "Whole Foods" "Weekly groceries"
  Expenses:Food:Groceries    85.42 USD
  Assets:Bank:Checking      -85.42 USD
```

**Anatomy:**
- **Date** in `YYYY-MM-DD` format.
- **Flag**: `*` = complete/verified, `!` = incomplete/flagged for review.
- **Payee** (first quoted string): who the money went to/came from.
- **Narration** (second quoted string): description of what the transaction is.
- **Postings**: indented lines with account and amount. Must sum to zero.

You may omit the amount on ONE posting and beancount will infer it:

```beancount
2024-03-15 * "Whole Foods" "Weekly groceries"
  Expenses:Food:Groceries    85.42 USD
  Assets:Bank:Checking
```

### 2.5 Balance Assertions

Assert the expected balance of an account on a given date:

```beancount
2024-03-31 balance Assets:Bank:Checking  2450.67 USD
```

If the ledger balance does not match, `bean-check` will report an error.

### 2.6 Pad Directives

Automatically insert a balancing transaction between two accounts:

```beancount
2024-01-01 pad Assets:Bank:Checking Equity:Opening-Balances
2024-01-02 balance Assets:Bank:Checking  5000.00 USD
```

### 2.7 Notes and Documents

```beancount
2024-06-15 note Assets:Bank:Checking "Called bank about wire transfer fee"
2024-06-15 document Assets:Bank:Checking "/path/to/statement.pdf"
```

### 2.8 Commodities and Prices

```beancount
2024-01-01 commodity USD
2024-01-01 commodity AAPL

2024-03-15 price AAPL 172.50 USD
```

### 2.9 Tags and Links

```beancount
2024-03-15 * "Hotel" "Business trip to NYC" #trip-nyc-2024 ^invoice-4521
  Expenses:Travel:Lodging   250.00 USD
  Liabilities:CreditCard:Visa
```

Tags start with `#`. Links start with `^`. Both are useful for grouping related
transactions across time.

### 2.10 Metadata

```beancount
2024-03-15 * "Client ABC" "Consulting invoice #1042"
  invoice: "INV-1042"
  due-date: 2024-04-15
  Income:Revenue:Consulting  -5000.00 USD
  Assets:AccountsReceivable   5000.00 USD
```

---

## 3. Tool Usage

### 3.1 add_transaction

Use this to record a new transaction. Always include:
- A valid date (default to today if the user does not specify).
- A payee (who) and narration (what).
- At least two postings that balance to zero.
- Flag as `*` unless the user is uncertain, then use `!`.

**Before adding a transaction:**
1. Verify the accounts exist (check the accounts file or use `open_account` first).
2. Confirm the amounts and currency.
3. Ask for clarification if the category is ambiguous.

### 3.2 open_account

Use this to create a new account. Always:
- Follow the naming conventions above.
- Use a sensible open date (the date the real account was opened, or the start of
  the ledger period).
- Specify the currency if known.

### 3.3 check_balance

Use this to verify the ledger is correct. It runs `bean-check` internally.
- Run after every batch of transaction additions.
- If errors are found, diagnose and fix them before continuing.
- Common errors: unbalanced transactions, missing account opens, date ordering.

### 3.4 get_balance

Use this to query the current balance of an account or set of accounts.
- Useful for answering "how much is in my checking account?"
- Can filter by account pattern.

### 3.5 run_query

Use this to execute BQL (Bean Query Language) queries against the ledger.
- Used for reporting, searching, and analysis.
- See the reporting skill for common query patterns.

---

## 4. Common Transaction Patterns

### 4.1 Paying a Bill

```beancount
2024-03-01 * "Landlord" "March rent"
  Expenses:Housing:Rent      1500.00 USD
  Assets:Bank:Checking      -1500.00 USD
```

### 4.2 Receiving a Paycheck

```beancount
2024-03-15 * "Employer Inc" "Bi-weekly paycheck"
  Assets:Bank:Checking       3200.00 USD
  Expenses:Tax:Federal        680.00 USD
  Expenses:Tax:State          210.00 USD
  Expenses:Tax:SocialSecurity 248.00 USD
  Expenses:Tax:Medicare        58.00 USD
  Expenses:Benefits:Health    125.00 USD
  Income:Salary:Employer    -4521.00 USD
```

### 4.3 Transfer Between Own Accounts

```beancount
2024-03-10 * "Transfer" "Savings contribution"
  Assets:Bank:Savings       500.00 USD
  Assets:Bank:Checking     -500.00 USD
```

### 4.4 Credit Card Purchase

```beancount
2024-03-12 * "Amazon" "Office supplies"
  Expenses:Office:Supplies   45.99 USD
  Liabilities:CreditCard:Visa
```

### 4.5 Paying a Credit Card Bill

This reduces both the liability and the asset:

```beancount
2024-03-25 * "Visa" "Credit card payment"
  Liabilities:CreditCard:Visa  1200.00 USD
  Assets:Bank:Checking         -1200.00 USD
```

Note: the liability posting is POSITIVE because you are reducing (debiting) the
liability.

### 4.6 Receiving a Refund

```beancount
2024-03-20 * "Amazon" "Refund for returned item"
  Expenses:Office:Supplies  -45.99 USD
  Liabilities:CreditCard:Visa
```

### 4.7 Cash Withdrawal

```beancount
2024-03-14 * "ATM" "Cash withdrawal"
  Assets:Cash               200.00 USD
  Assets:Bank:Checking     -200.00 USD
```

### 4.8 Opening Balances

When starting a new ledger, record existing account balances:

```beancount
2024-01-01 * "Opening Balance" "Initial checking balance"
  Assets:Bank:Checking     5000.00 USD
  Equity:Opening-Balances -5000.00 USD
```

Or use pad + balance (see section 2.6).

---

## 5. Error Handling

### 5.1 When bean-check Fails

Run `check_balance` after adding transactions. If it fails:

1. **Unbalanced transaction**: The postings do not sum to zero. Fix the amounts or
   add a missing posting.
2. **Account does not exist**: You used an account that was never opened. Add an
   `open` directive with an appropriate date.
3. **Balance assertion failure**: A `balance` directive does not match the computed
   balance. Either the asserted amount is wrong or a transaction is missing/incorrect.
4. **Duplicate entry**: The same transaction appears twice. Remove the duplicate.
5. **Invalid date**: Dates must be valid calendar dates in `YYYY-MM-DD` format.

### 5.2 Recovery Strategy

- Always keep the ledger in a valid state.
- If a batch of changes causes errors, fix them immediately before adding more.
- When in doubt, flag a transaction with `!` and add a note for the user to review.

### 5.3 Ambiguous Categorization

If the user says "I spent $50 at Target":
1. Ask what was purchased, or categorize as `Expenses:Shopping` if general.
2. If the user has a categorization rule for "Target", apply it.
3. Flag with `!` if you are guessing the category.

---

## 6. Best Practices

1. **One file per concern**: Keep accounts in `accounts.beancount`, transactions in
   the main file or split by year/month.
2. **Chronological order**: Keep transactions sorted by date.
3. **Regular balance assertions**: Add balance assertions after reconciling with
   bank statements (at least monthly).
4. **Consistent payee names**: Always use the same payee string for the same entity
   (e.g., always "Whole Foods", never sometimes "WF" or "Whole Foods Market").
5. **Use narrations**: Every transaction should have a meaningful description.
6. **Review flagged items**: Periodically review `!`-flagged transactions and either
   confirm (`*`) or correct them.
7. **Back up the ledger**: Before large batch operations, note the current state.

---

## 7. Currency Handling

- Always include the currency code after amounts: `100.00 USD`.
- For multi-currency transactions, use the `@` or `@@` syntax:

```beancount
2024-03-15 * "Exchange" "Bought euros for trip"
  Assets:Cash:EUR       500.00 EUR @@ 545.00 USD
  Assets:Bank:Checking -545.00 USD
```

- The `@` syntax specifies per-unit price; `@@` specifies total price.
- Use `price` directives to track market values over time.
