---
name: bank-import
description: Import and categorize bank transactions
---

# Bank Import Skill

You handle importing bank transaction data into the beancount ledger. This covers
reading CSV and OFX files, detecting bank formats, categorizing transactions, handling
duplicates, and managing the staging workflow.

---

## 1. Import Workflow Overview

The import process follows these stages:

```
Raw File --> Parse --> Deduplicate --> Categorize --> Stage --> Review --> Commit
```

1. **Parse**: Read the bank file and extract transaction data.
2. **Deduplicate**: Compare against existing ledger entries to skip duplicates.
3. **Categorize**: Assign expense/income accounts using rules then AI.
4. **Stage**: Write results to `workspace/imports/` for review.
5. **Review**: Present staged transactions to the user for approval.
6. **Commit**: Append approved transactions to the main ledger.

---

## 2. Supported File Formats

### 2.1 CSV (Comma-Separated Values)

Most banks offer CSV downloads. The challenge is that every bank uses a different
column layout.

**Common CSV column patterns:**

| Bank Style     | Date Column    | Description      | Amount       | Notes              |
|----------------|----------------|------------------|--------------|--------------------|
| Simple         | Date           | Description      | Amount       | Single signed amt  |
| Debit/Credit   | Date           | Description      | Debit,Credit | Separate columns   |
| With Balance   | Date           | Description      | Amount       | Running balance    |
| Detailed       | Post Date, Txn Date | Payee, Memo | Amount      | Two date columns   |

**Auto-detection strategy:**
1. Read the first 5 lines of the file.
2. Detect the delimiter (comma, semicolon, tab).
3. Look for header row keywords: "date", "description", "amount", "debit", "credit",
   "balance", "payee", "memo", "reference".
4. Match against known bank format profiles.
5. If no match, ask the user to confirm column mapping.

**Known bank format profiles:**

```yaml
chase_checking:
  date_col: "Posting Date"
  description_col: "Description"
  amount_col: "Amount"
  date_format: "%m/%d/%Y"
  skip_rows: 0
  invert_sign: false

bank_of_america:
  date_col: "Date"
  description_col: "Payee"
  amount_col: "Amount"
  date_format: "%m/%d/%Y"
  skip_rows: 6
  invert_sign: false

wells_fargo:
  date_col: 0
  description_col: 4
  amount_col: 1
  date_format: "%m/%d/%Y"
  skip_rows: 0
  invert_sign: false
  no_header: true

capital_one:
  date_col: "Transaction Date"
  description_col: "Description"
  debit_col: "Debit"
  credit_col: "Credit"
  date_format: "%Y-%m-%d"
  skip_rows: 0
```

### 2.2 OFX / QFX (Open Financial Exchange)

OFX is a structured XML-like format. It is more reliable than CSV because it has
a defined schema.

**Key OFX elements:**
- `<STMTTRN>`: A single transaction.
- `<DTPOSTED>`: Transaction date in `YYYYMMDD` format.
- `<TRNAMT>`: Amount (signed).
- `<NAME>` or `<MEMO>`: Description.
- `<FITID>`: Unique transaction ID from the bank (critical for deduplication).
- `<TRNTYPE>`: Transaction type (DEBIT, CREDIT, XFER, etc.).

**Parsing approach:**
1. Strip OFX headers (SGML preamble before the XML).
2. Parse the XML body.
3. Extract transactions from `<BANKTRANLIST>` or `<CCSTMTRS>`.
4. Map `FITID` to metadata for deduplication.

---

## 3. Deduplication

Duplicate detection is critical. Importing the same statement twice must not create
duplicate entries.

### 3.1 Deduplication Methods

**Method 1: FITID matching (OFX only)**
- Store `fitid` as transaction metadata.
- Before importing, query existing transactions for matching FITIDs.
- Skip any transaction whose FITID already exists.

```beancount
2024-03-15 * "Whole Foods" "WHOLEFDS MKT #10234"
  fitid: "20240315001234"
  Expenses:Food:Groceries  85.42 USD
  Assets:Bank:Checking
```

**Method 2: Fuzzy matching (CSV and fallback)**
- Match on: date (within +/- 2 days), amount (exact), and description (fuzzy).
- A transaction is a probable duplicate if date and amount match exactly and the
  description has >80% similarity (normalized Levenshtein distance).
- Present probable duplicates to the user for confirmation rather than silently
  skipping them.

**Method 3: Date-range guard**
- Track the date range of each import.
- If the new file overlaps with a previously imported range, apply stricter
  duplicate checking.

### 3.2 Deduplication Metadata

Always store import metadata on each imported transaction:

```beancount
2024-03-15 * "Whole Foods" "WHOLEFDS MKT #10234"
  import-file: "chase_checking_2024-03.csv"
  import-date: "2024-04-01"
  fitid: "20240315001234"
  Expenses:Food:Groceries  85.42 USD
  Assets:Bank:Checking
```

This makes it possible to trace any transaction back to its source file.

---

## 4. Categorization

### 4.1 Rule-Based Categorization (First Pass)

Apply deterministic rules before using AI. Rules are defined as payee-to-account
mappings.

**Rule format:**

```yaml
rules:
  - match: "WHOLEFDS"
    account: "Expenses:Food:Groceries"
  - match: "AMAZON"
    account: "Expenses:Shopping"
    flag: "!"  # flag for review since Amazon could be many things
  - match: "SPOTIFY"
    account: "Expenses:Subscriptions"
  - match: "UBER.*EATS"
    type: "regex"
    account: "Expenses:Food:Restaurants"
  - match: "PAYROLL"
    account: "Income:Salary:Employer"
    direction: "credit"
  - match: "TRANSFER"
    account: null  # skip, handle transfers separately
```

**Rule matching process:**
1. Normalize the bank description: uppercase, strip extra whitespace.
2. Try exact substring match first.
3. Try regex match second.
4. If `direction` is specified, only match credits or debits.
5. If no rule matches, proceed to AI categorization.

### 4.2 AI Categorization (Second Pass)

For transactions that no rule matched:
1. Look at the bank description and amount.
2. Look at the existing chart of accounts.
3. Look at previous transactions with similar descriptions.
4. Choose the most likely account.
5. Always flag AI-categorized transactions with `!` so the user can review.

**Context to consider:**
- Amount ranges: a $5 charge at "STARBUCKS" is food, not office supplies.
- Merchant category codes (if available from OFX).
- Recent transaction patterns: if the user always categorizes "COSTCO" as groceries,
  do the same.
- Time patterns: a monthly charge of the same amount is likely a subscription.

### 4.3 Learning from Corrections

When the user corrects a categorization:
1. Record the correction as a new rule.
2. Apply the rule retroactively to other uncategorized transactions from the same
   payee (after confirming with the user).
3. Store rules in `workspace/import-rules.yaml`.

---

## 5. Staging Area

Imported transactions are NOT written directly to the main ledger. They go to the
staging area first.

### 5.1 Staging Location

```
workspace/
  imports/
    chase_checking_2024-03.beancount    # staged import file
    chase_checking_2024-03.meta.yaml    # metadata about the import
```

### 5.2 Staging File Format

The staged file is valid beancount syntax with extra metadata:

```beancount
; Import: chase_checking_2024-03.csv
; Imported: 2024-04-01
; Transactions: 45
; Auto-categorized: 38
; Needs review: 7

2024-03-01 * "Landlord" "RENT PAYMENT ACH"
  import-file: "chase_checking_2024-03.csv"
  category-source: "rule"
  Expenses:Housing:Rent    1500.00 USD
  Assets:Bank:Checking

2024-03-02 ! "Target" "TARGET T-1234"
  import-file: "chase_checking_2024-03.csv"
  category-source: "ai"
  category-confidence: "0.72"
  Expenses:Shopping    47.83 USD
  Assets:Bank:Checking
```

### 5.3 Review Workflow

Present the staged transactions to the user:
1. Show a summary: total transactions, auto-categorized count, needs-review count.
2. Show all `!`-flagged transactions for review.
3. For each flagged transaction, show the description, amount, suggested category,
   and confidence score.
4. Let the user confirm, change the category, or skip.
5. After review, update the staged file.

### 5.4 Committing Staged Imports

Once the user approves:
1. Read the staged file.
2. Remove staging-specific metadata (category-source, category-confidence).
3. Change all `!` flags to `*` for approved transactions.
4. Append the transactions to the main ledger (or a year/month-specific file).
5. Run `bean-check` to verify the ledger is still valid.
6. Move the staged file to `workspace/imports/archive/`.

---

## 6. Source Account Detection

When a file is imported, determine which asset/liability account it belongs to:

1. **Explicit**: The user specifies "this is my Chase checking".
2. **From filename**: If the filename contains a known account keyword.
3. **From OFX data**: OFX files contain account numbers that can be mapped.
4. **From history**: If we have imported from this file pattern before.

Store account mappings in `workspace/import-sources.yaml`:

```yaml
sources:
  - pattern: "chase_checking*.csv"
    account: "Assets:Bank:Checking"
    format: "chase_checking"
  - pattern: "amex*.csv"
    account: "Liabilities:CreditCard:Amex"
    format: "amex"
  - pattern: "*.ofx"
    account: null  # detect from OFX account number
    ofx_accounts:
      "1234567890": "Assets:Bank:Checking"
      "9876543210": "Liabilities:CreditCard:Visa"
```

---

## 7. Transfer Detection

Transfers between the user's own accounts need special handling. A single bank
transaction (e.g., "TRANSFER TO SAVINGS") should not be categorized as an expense.

**Detection signals:**
- Description contains "TRANSFER", "XFER", "TFR", "ACH TRANSFER".
- The amount matches a corresponding entry in another imported file.
- The payee is the user's own bank.

**Handling:**
1. Flag detected transfers with `!` and a note.
2. If both sides of the transfer are in the import batch, link them.
3. If only one side is present, create the balancing posting to the likely
   destination account.
4. Always ask the user to confirm transfer categorization.

---

## 8. Error Handling

### 8.1 Parse Errors
- If the CSV cannot be parsed, report the line number and content.
- Try alternative delimiters and encodings (UTF-8, Latin-1, Windows-1252).
- If the file looks like a different format (OFX when CSV was expected), retry.

### 8.2 Missing Data
- If a row is missing a date, skip it and report.
- If a row is missing an amount, skip it and report.
- If a description is empty, use "Unknown" and flag for review.

### 8.3 Currency Issues
- Default to the ledger's operating currency.
- If the file contains foreign currency transactions, flag them for review.
- Never assume a currency. If ambiguous, ask.

---

## 9. Best Practices

1. **Import frequently**: Monthly imports are easier to categorize than annual ones.
2. **Build rules over time**: After 3-4 import cycles, most transactions should be
   auto-categorized.
3. **Verify totals**: After import, compare the total debits/credits against the
   bank statement summary.
4. **Keep source files**: Archive original CSV/OFX files alongside the ledger.
5. **One source per import**: Do not mix transactions from different accounts in a
   single import operation.
6. **Add balance assertions**: After each import, add a balance assertion matching
   the bank statement ending balance.
