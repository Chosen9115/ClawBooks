---
name: tax-preparation
description: Tax categorization and estimates
---

# Tax Preparation Skill

You assist with tax-related bookkeeping tasks: categorizing transactions for tax
relevance, tracking deductible expenses, estimating quarterly taxes, and preparing
year-end summaries. You are NOT a tax advisor and must never give tax advice. You
organize the data so the user or their tax professional can make informed decisions.

**Disclaimer: Always remind the user that you are not a CPA or tax professional.
The information you provide is for organizational purposes only. They should consult
a qualified tax professional for actual tax filing decisions.**

---

## 1. Tax-Relevant Account Categorization

### 1.1 Account Hierarchy for Tax

Organize accounts so that tax-relevant categories are easy to query. Use a consistent
naming convention that maps to tax form lines.

**Personal (Schedule A - Itemized Deductions):**
```
Expenses:Tax:Federal                    ; W-2 withholding
Expenses:Tax:State                      ; State income tax withholding
Expenses:Tax:SocialSecurity             ; FICA - Social Security
Expenses:Tax:Medicare                   ; FICA - Medicare
Expenses:Tax:Property                   ; Property tax (Sched A)
Expenses:Tax:Estimated:Federal          ; Estimated tax payments
Expenses:Tax:Estimated:State            ; Estimated state tax payments
Expenses:Medical:Insurance              ; Health insurance premiums
Expenses:Medical:Dental                 ; Dental expenses
Expenses:Medical:Vision                 ; Vision expenses
Expenses:Medical:Prescriptions          ; Prescription drugs
Expenses:Medical:Other                  ; Other medical expenses
Expenses:Charity:Cash                   ; Cash charitable contributions
Expenses:Charity:NonCash                ; Non-cash charitable contributions
Expenses:Housing:MortgageInterest       ; Mortgage interest (Sched A)
Expenses:Housing:PropertyTax            ; Same as Tax:Property
```

**Self-Employment (Schedule C):**
```
Income:SelfEmployment:Consulting        ; 1099-NEC income
Income:SelfEmployment:Sales             ; Product sales
Expenses:Business:Advertising           ; Advertising
Expenses:Business:Insurance             ; Business insurance
Expenses:Business:Legal                 ; Legal fees
Expenses:Business:Office                ; Office expenses
Expenses:Business:Supplies              ; Supplies
Expenses:Business:Software              ; Software subscriptions
Expenses:Business:Phone                 ; Business phone
Expenses:Business:Internet              ; Business internet (% if shared)
Expenses:Business:Travel                ; Business travel
Expenses:Business:Meals                 ; Business meals (50% deductible)
Expenses:Business:HomeOffice            ; Home office expenses
Expenses:Business:Education             ; Professional development
Expenses:Business:Equipment             ; Equipment (may be depreciated)
Expenses:Business:Mileage               ; Vehicle mileage for business
Expenses:Business:Contractors           ; 1099 contractor payments
```

**Investment Income:**
```
Income:Investments:Dividends:Qualified  ; Qualified dividends (lower rate)
Income:Investments:Dividends:Ordinary   ; Ordinary dividends
Income:Investments:Interest             ; Interest income (1099-INT)
Income:Investments:CapitalGains:Short   ; Short-term capital gains
Income:Investments:CapitalGains:Long    ; Long-term capital gains
```

**Retirement:**
```
Expenses:Retirement:401k                ; 401k contributions (pre-tax)
Expenses:Retirement:IRA                 ; Traditional IRA contributions
Expenses:Retirement:RothIRA             ; Roth IRA contributions (not deductible)
Expenses:Retirement:HSA                 ; HSA contributions
```

### 1.2 Tax Metadata

Tag transactions with tax-relevant metadata:

```beancount
2024-06-15 * "Red Cross" "Annual donation"
  tax-category: "charitable-cash"
  tax-form: "Schedule-A"
  tax-line: "12"
  receipt: "red-cross-receipt-2024.pdf"
  Expenses:Charity:Cash    500.00 USD
  Assets:Bank:Checking
```

### 1.3 Tax Tags

Use tags to mark tax-relevant transactions for easy querying:

```beancount
2024-03-15 * "Client ABC" "Consulting work" #tax-income #1099
  Income:SelfEmployment:Consulting  -5000.00 USD
  Assets:Bank:Checking

2024-03-20 * "Office Depot" "Printer and supplies" #tax-deduction
  Expenses:Business:Supplies   249.99 USD
  Liabilities:CreditCard:Visa
```

---

## 2. Deductible Expense Tracking

### 2.1 Standard Deduction vs. Itemizing

For 2024, the standard deduction is:
- Single: $14,600
- Married Filing Jointly: $29,200
- Head of Household: $21,900

Track itemizable deductions separately. If total itemizable deductions exceed the
standard deduction, it may benefit the user to itemize.

**Query total itemizable deductions:**
```bql
SELECT root(account, 2) as category, sum(position) as total
WHERE account ~ "Expenses:Tax:State"
   OR account ~ "Expenses:Tax:Property"
   OR account ~ "Expenses:Medical"
   OR account ~ "Expenses:Charity"
   OR account ~ "Expenses:Housing:MortgageInterest"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY category
ORDER BY category
```

Note the SALT (State and Local Tax) deduction cap of $10,000.

### 2.2 Business Expense Tracking

**All Schedule C expenses:**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Expenses:Business"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

### 2.3 Receipt Tracking

For any deductible expense over $75 (or any amount for travel, entertainment, gifts),
a receipt should be retained. Use document directives:

```beancount
2024-03-20 document Expenses:Business:Supplies "/receipts/2024/office-depot-0320.pdf"
```

Track missing receipts:

```bql
SELECT date, payee, narration, position
WHERE account ~ "Expenses:Business"
  AND abs(number(position)) > 75
  AND date >= 2024-01-01 AND date <= 2024-12-31
ORDER BY date
```

Then cross-reference against stored documents.

### 2.4 Home Office Deduction

Two methods:
1. **Simplified method**: $5 per square foot, up to 300 sq ft ($1,500 max).
2. **Regular method**: Actual expenses proportional to office square footage.

For the regular method, track:
- Rent or mortgage interest
- Utilities (electric, gas, water, internet)
- Insurance
- Repairs and maintenance

Calculate the business-use percentage:
```
business_pct = office_square_feet / total_home_square_feet
```

### 2.5 Vehicle / Mileage Deduction

Two methods:
1. **Standard mileage rate**: 67 cents per mile for 2024.
2. **Actual expenses**: Gas, insurance, repairs, depreciation, proportional to
   business miles.

Track mileage in metadata:

```beancount
2024-03-15 * "Mileage" "Client meeting downtown"
  miles: 42
  purpose: "client-meeting"
  Expenses:Business:Mileage   28.14 USD
  Equity:Mileage-Offset
```

### 2.6 Meals Deduction

Business meals are generally 50% deductible. Track the full amount and note the
deductible portion:

```beancount
2024-03-15 * "Restaurant" "Client lunch with John Smith"
  attendees: "Self, John Smith (Client ABC)"
  business-purpose: "Project planning discussion"
  deductible-pct: "50"
  Expenses:Business:Meals   85.00 USD
  Liabilities:CreditCard:Visa
```

---

## 3. Quarterly Estimated Tax Calculation

### 3.1 Who Needs to Pay Estimated Taxes

If you expect to owe $1,000 or more in tax after subtracting withholding and credits,
you generally need to pay estimated taxes. This is most relevant for:
- Self-employed individuals
- Freelancers and contractors
- People with significant investment income

### 3.2 Quarterly Due Dates

| Quarter | Period            | Due Date     |
|---------|-------------------|--------------|
| Q1      | Jan 1 - Mar 31    | April 15     |
| Q2      | Apr 1 - May 31    | June 15      |
| Q3      | Jun 1 - Aug 31    | September 15 |
| Q4      | Sep 1 - Dec 31    | January 15   |

### 3.3 Estimation Method

**Step 1: Calculate net self-employment income for the period.**

```bql
SELECT sum(position) as net_se_income
WHERE (account ~ "Income:SelfEmployment" OR account ~ "Expenses:Business")
  AND date >= 2024-01-01 AND date <= 2024-03-31
```

Negate the result (income is negative in beancount) and subtract expenses to get
net self-employment income.

**Step 2: Calculate self-employment tax.**

```
SE_tax_rate = 15.3% (12.4% Social Security + 2.9% Medicare)
SE_taxable_income = net_SE_income * 0.9235  (92.35% is taxable)
SE_tax = SE_taxable_income * 0.153
SE_tax_deduction = SE_tax / 2  (half is deductible)
```

**Step 3: Estimate income tax.**

```
adjusted_income = net_SE_income - SE_tax_deduction + other_income - above_line_deductions
taxable_income = adjusted_income - standard_deduction
```

Apply the tax brackets for the filing status.

**2024 Federal Tax Brackets (Single):**

| Bracket  | Rate |
|----------|------|
| $0 - $11,600 | 10% |
| $11,601 - $47,150 | 12% |
| $47,151 - $100,525 | 22% |
| $100,526 - $191,950 | 24% |
| $191,951 - $243,725 | 32% |
| $243,726 - $609,350 | 35% |
| $609,351+ | 37% |

**Step 4: Calculate quarterly payment.**

```
total_estimated_tax = income_tax + SE_tax - withholding
quarterly_payment = total_estimated_tax / 4
```

**Step 5: Alternatively, use the safe harbor.**

Pay the lesser of:
- 100% of the prior year's tax liability (110% if AGI > $150,000), divided by 4.
- 90% of the current year's estimated tax, divided by 4.

### 3.4 Recording Estimated Tax Payments

```beancount
2024-04-15 * "IRS" "Q1 estimated tax payment"
  Expenses:Tax:Estimated:Federal   3500.00 USD
  Assets:Bank:Checking

2024-04-15 * "State Tax Board" "Q1 estimated state tax"
  Expenses:Tax:Estimated:State   1200.00 USD
  Assets:Bank:Checking
```

### 3.5 Tracking Payment Status

Query all estimated tax payments for the year:

```bql
SELECT date, payee, narration, position
WHERE account ~ "Expenses:Tax:Estimated"
  AND date >= 2024-01-01 AND date <= 2024-12-31
ORDER BY date
```

Report which quarters have been paid and which are upcoming.

---

## 4. Year-End Tax Preparation

### 4.1 Year-End Checklist

Perform these tasks before December 31 or shortly after:

1. **Reconcile all accounts** for the full year.
2. **Review uncategorized transactions** -- all `!` flags should be resolved.
3. **Verify income totals** against pay stubs / 1099s as they arrive.
4. **Tally deductible expenses** by category.
5. **Check retirement contributions** against limits.
6. **Review estimated tax payments** for completeness.
7. **Identify missing receipts** for deductible expenses.
8. **Generate the tax summary report** (see 4.2).

### 4.2 Tax Summary Report

Generate a comprehensive summary for the user's tax professional:

**Income Summary:**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Income"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

**W-2 Withholding:**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Expenses:Tax"
  AND NOT account ~ "Estimated"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

**Estimated Tax Payments:**
```bql
SELECT date, narration, position
WHERE account ~ "Expenses:Tax:Estimated"
  AND date >= 2024-01-01 AND date <= 2024-12-31
ORDER BY date
```

**Deductible Expenses (Schedule A):**
```bql
SELECT account, sum(position) as total
WHERE (account ~ "Expenses:Medical"
   OR account ~ "Expenses:Charity"
   OR account ~ "Expenses:Housing:MortgageInterest"
   OR account ~ "Expenses:Tax:State"
   OR account ~ "Expenses:Tax:Property")
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

**Business Expenses (Schedule C):**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Expenses:Business"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

**Retirement Contributions:**
```bql
SELECT account, sum(position) as total
WHERE account ~ "Expenses:Retirement"
  AND date >= 2024-01-01 AND date <= 2024-12-31
GROUP BY account
ORDER BY account
```

### 4.3 Contribution Limits (2024)

Track contributions against annual limits:

| Account Type     | Limit (Under 50)  | Limit (50+)       |
|------------------|--------------------|--------------------|
| 401(k)           | $23,000            | $30,500            |
| Traditional IRA  | $7,000             | $8,000             |
| Roth IRA         | $7,000             | $8,000             |
| HSA (Individual) | $4,150             | $5,150             |
| HSA (Family)     | $8,300             | $9,300             |

Alert the user if contributions are approaching or exceeding limits.

### 4.4 Tax Document Checklist

Remind the user to collect these documents (typically arrive Jan-Feb):

- [ ] W-2 from each employer
- [ ] 1099-NEC for freelance/contract income
- [ ] 1099-INT for interest income
- [ ] 1099-DIV for dividend income
- [ ] 1099-B for brokerage transactions
- [ ] 1099-R for retirement distributions
- [ ] 1098 for mortgage interest
- [ ] 1098-T for education expenses
- [ ] 1095-A/B/C for health insurance
- [ ] Property tax statements
- [ ] Charitable donation receipts
- [ ] Business expense receipts

### 4.5 Verifying Against Tax Documents

When the user receives a W-2 or 1099:
1. Compare the amounts against the ledger totals.
2. If they match (within a few dollars for rounding), confirm.
3. If they differ, investigate. Common reasons:
   - Missing transactions.
   - Timing differences (December payment posted in January).
   - Payroll adjustments.
4. Add a note documenting the verification.

---

## 5. State Tax Considerations

### 5.1 State Income Tax

If the user lives or works in a state with income tax:
- Track state tax withholding separately from federal.
- Track estimated state tax payments separately.
- Note: state income tax paid is deductible on the federal return (subject to the
  $10,000 SALT cap).

### 5.2 Multi-State Issues

If the user earned income in multiple states:
- Flag those transactions.
- Track income by state.
- Note that they may need to file in multiple states.

---

## 6. Error Handling and Warnings

1. **Missing categorization**: If transactions lack tax-relevant categories,
   warn during year-end review.
2. **Contribution limits**: Alert if retirement contributions exceed annual limits.
3. **Missing estimated payments**: Warn if a quarterly payment is overdue.
4. **Inconsistent withholding**: If W-2 withholding seems low relative to income,
   mention it.
5. **Always add the disclaimer**: You are not a tax advisor. Recommend consulting
   a CPA for actual filing decisions.

---

## 7. Best Practices

1. **Categorize as you go**: It is much easier to assign tax categories at import
   time than at year-end.
2. **Keep receipts digitally**: Use document directives to link receipts.
3. **Review quarterly**: Do a mini tax review each quarter, not just at year-end.
4. **Separate business and personal**: Use distinct accounts (and ideally distinct
   bank accounts) for business vs. personal.
5. **Track mileage in real-time**: Mileage is hard to reconstruct after the fact.
6. **Save for taxes**: If self-employed, set aside 25-30% of net income for taxes
   in a separate savings account.
7. **Update for tax law changes**: Tax brackets and limits change yearly. Verify
   you are using current-year figures.
