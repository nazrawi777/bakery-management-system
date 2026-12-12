# Batch 4: Decisions and Amendments

**Date:** 9 December 2026

This file overrides batch1.md, patch2.md and patch3.md wherever they differ.
Do not invent Ethiopian tax, accounting, profit, stock-valuation or return rules. Write "OWNER DECISION NEEDED" instead.

---

## Part A. Scope

- Total **53 features**: 1 to 51 except 36, plus 53, 54, 55.
- **36** Preorders and special orders: EXCLUDED. Do not build.
- **52** Historical Excel import: DROPPED. The business starts clean.
- Priorities: all MAJOR except 27, 30, 40, 41, 44, 49 (OPTIONAL), and 47 and 50 (MINOR, simple versions).

---

## Part B. Roles

Five roles: owner, manager, factory staff, cashier, driver.

| Role | Access |
|---|---|
| Owner | Full access, all locations, profit, user and permission management |
| Manager | Real role with its own login. Default: assigned locations only. Owner adjusts permissions per person and per location. No automatic access to every shop or to profit reports |
| Factory staff | Assigned production, ingredient, stock, receiving and transfer functions. No owner-only finance |
| Cashier | Assigned shop only: sales, payments, shop stock, closing. No profit, no recipes, no other shop's data |
| Driver | Assigned deliveries only: delivery confirmation and assigned cash collection |

Rules:

- Permissions are enforced on the server and API, not only by hiding screens.
- Report access can be granted and revoked per person and per shop by the owner.
- A user cannot approve their own restricted request.
- Every permission change is written to the audit log.

---

## Part C. New features

### 53 Evidence attachments (MAJOR)

- **Purpose:** Attach photos or files to records as supporting evidence: supplier invoices, bank deposit slips, damage photos, spoilage photos, delivery notes.
- **Who:** Owner views all attachments and sets rules. Manager views attachments for assigned locations. Factory staff and cashier add attachments to records they can create. Driver adds delivery photos for assigned deliveries.
- **Data:** attachment_id, business_id, record_type, record_id, location_id, file_name, file_type, file_size, storage_reference, checksum, added_by, added_at, note, status.
- **Rules:**
  - Allowed types: images and PDF. Maximum size set by the owner. ASSUMPTION: 5 MB default.
  - An attachment is linked to one record and cannot be silently replaced. A replacement keeps the old file as history.
  - Deleting an attachment requires the owner and is audited. The record keeps a note that a file existed.
  - Attachments follow the same access rules as their record.
  - A screenshot of a payment is evidence only, never proof of payment (see #21).
  - Attachments are included in backups (#51).
- **Edge cases:** Upload interrupted by power or network loss must retry without duplicates. A wrong file is corrected by adding a new one. Large photos are compressed or rejected with a clear message. Low storage warns the owner.
- **Acceptance tests:**
  - Given a spoilage record, when a cashier attaches a photo, then it appears on that record for the owner.
  - Given a cashier at Shop A, when they open an attachment from Shop B, then access is denied.
  - Given the same file is uploaded twice after a network drop, when sync finishes, then one attachment exists.
- **Depends on:** #1, #2, #15, #16, #51.
- **Phase:** 2.

### 54 Approval levels (MAJOR)

- **Purpose:** Let the owner define who may approve what, and up to which amount, so routine work is not blocked while risky actions get a second person.
- **Who:** Owner creates and changes rules. Manager approves within owner-given limits. Factory staff, cashier and driver request approvals but cannot approve their own.
- **Data:** approval_rule_id, business_id, action_type, location_id, role_or_user_id, limit_amount, limit_percent, requires_second_approver, effective_from, active_status, set_by.
- **Action types:** discount above cashier limit, cancellation of a paid sale, cash refund, return, stock adjustment, spoilage, credit limit increase, expense, purchase, cash difference, supplier payment.
- **Rules:**
  - Default: cashier discount up to 5% per sale. Above that needs a manager or the owner.
  - Cash difference above 100 ETB notifies the owner.
  - Every other limit is set by the owner. With no rule, the system defaults to owner approval.
  - Approval or rejection stores approver, time, reason and the original request. Nothing is deleted.
  - Rule changes apply to new requests only and are audited.
  - This feature holds the rules. The approve/reject workflow is #37.
- **Edge cases:** Approver revoked while a request is pending (moves to owner). Two approvers act at once (first counts). Request made offline and approved later (amount rules at request time apply). Limits changed between request and approval.
- **Acceptance tests:**
  - Given a 5% cashier limit, when a cashier applies 8%, then it waits for approval.
  - Given a manager with a 500 ETB refund limit, when they approve 800 ETB, then it is blocked and escalated to the owner.
  - Given a cashier raises a request, when they try to approve it, then access is denied.
- **Depends on:** #1, #15, #37.
- **Phase:** 1 for discount and refund rules; other actions in phase 2.

### 55 Business performance analytics (MAJOR, later phase)

- **Purpose:** Help the owner compare shops, products, days and periods: best sellers, waste per shop, production vs sales, holiday demand.
- **Who:** Owner sees everything. Manager sees assigned locations only if granted. Cashier, driver and factory staff have no access by default.
- **Data:** No new source data; reads sales, stock, production, spoilage, transfers and expenses. Saved views: view_id, owner_id, filters, date_range, created_at.
- **Rules:**
  - Compare by location, product, day of week, week, month, and Ethiopian holiday vs normal days.
  - Measures: sales, units sold, waste rate, spoilage rate, production vs dispatch vs sales, transfer discrepancy rate, credit balance and overdue, closing differences.
  - Every figure links back to the records behind it.
  - Profit figures appear only after the owner approves the rules in #48.
  - Permissions and exports follow #14.
  - Reports state the data period and generation time.
- **Edge cases:** Too little history shows a clear message, not a misleading trend. Corrected records change a report only after regeneration. Ethiopian and Gregorian dates must group a transaction into the same day.
- **Acceptance tests:**
  - Given 4 weeks of sales, when the owner compares Shop A and Shop B, then each shows its own totals.
  - Given a cashier, when they request analytics, then access is denied.
  - Given profit rules are not approved, when profit is requested, then the system says the rules are missing.
- **Depends on:** #2, #3, #4, #8, #11, #14, #15, #48.
- **Phase:** 3.

---

## Part D. Amendments to existing features

### 16 Offline-first (minor)
- Only guarantee: a sale or stock movement is saved before it is shown as done, has a unique ID, and is never lost or duplicated when mobile data drops for a few minutes.
- No conflict-resolution screen, no multi-device offline editing.
- Do not claim offline reliability until tested with real network interruptions on phones and tablets.

### 50 Offline sync monitoring (minor)
- A simple list: pending, syncing, synced, failed, with a retry button.

### 21 Payment verification (manual)
- Remove the assumption of automatic provider confirmation.
- Flow: cashier enters method and provider reference; duplicate references are blocked; payment stays pending until the owner or an authorized person matches it to the Telebirr or CBE statement and marks it verified.
- A screenshot is stored as evidence (#53) but never marks a payment verified.
- Automatic verification is a later bonus, only if a usable provider channel is confirmed.

### 47 Ethiopian tax and invoices (simple)
- Main bakery is taxable. The three shops are non-taxable. Separate books.
- Owner enters tax ID fields and a configurable tax rate.
- Record the configured tax amount on applicable Main sales and invoices; provide a period summary for the accountant.
- No tax filing, no authority submission, no tax engine. Do not state any rate, threshold or invoice rule as fact.
- OWNER DECISION NEEDED: confirm all rules, including invoice content and numbering, with an accountant.

### 22 HR light (with simple payroll record)
- Directory: employee_id, full_name, phone, job_role, user_id, location_id, employment_status, start_date, emergency_contact.
- Attendance: date, status, location, shift, recorded_by.
- Salary record: gross_amount, pay_period, pay_status (unpaid, paid), paid_date, payment_method, note.
- Deductions entered by hand with a reason (shortage, advance repayment via #44, other). No automatic deductions.
- No tax, pension or statutory calculation.
- Visibility: owner sees all pay; employees see only their own; managers only if granted.
- A paid salary creates one expense entry (#12), so it is never counted twice.
- Duplicate attendance or payment entries are blocked.
- OWNER DECISION NEEDED: written policy for deducting shortages from pay, and any legal limits.
- Phase 2.

### 24 Opening stock and opening cash (extended)
- Also record on day one: customers' outstanding credit (ዱቤ) per customer, and amounts owed to each supplier.
- Opening entries, not sales or purchases. Need owner approval, cannot be entered twice.

### 26 Batch and expiry
- Applies to ingredients and bought goods (yeast, yogurt, eggs, drinks), not to bread made and sold the same day.
- Expired items are held. Issue earliest expiry first.

### 25 Unit conversion
- Confirmed as feature 25. Store every quantity in the base unit (grams, millilitres, pieces); convert for display only. No conversion across unit types without an approved density.

### 10 Credit (ዱቤ)
- Only registered, owner-approved customers.
- Each customer has a credit limit and repayment terms (daily, weekly, monthly, other).
- Partial payments apply to the oldest debt first.
- Cashiers cannot raise limits or approve customers.

### 8 Stock shortage
- A sale is allowed with a warning when system stock is insufficient. Negative stock appears on the owner's exception report.

### 7 Daily closing
- Expected cash = opening cash + cash sales + cash credit repayments − cash expenses − cash refunds − cash handed over or deposited.
- Cashier closes first, then the owner approves.
- A difference above 100 ETB notifies the owner.

### 14 Reports and notifications
- Telegram messages go to the owner and authorized managers only, never to customers.
- A failed message never blocks or undoes a transaction.
- Daily exception report per cashier and shop: discounts, voids, cancellations, refunds, returns, credit changes, cash differences, negative stock.

### 37 Discounts, cancellations and returns
- MAJOR. Routine sales need no approval.
- Cashier discount limit 5% per sale, logged with a reason.
- Paid-sale cancellation and cash refunds need approval.
- Returns link to the original sale and record the physical quantity received.
- No cashier can reduce a customer's debt.
- Limits come from #54.

---

## Part E. Books and revenue (to confirm)

- Shops pay Main nothing for bread. Revenue from Main-produced goods belongs to Main's book, even when sold at a shop.
- For bought goods (injera, yogurt, eggs, drinks), each shop carries its own cost and revenue.
- Transfers carry a zero price between locations.
- OWNER DECISION NEEDED: confirm with the business owner before building #48.

---

## Part F. Numbers and settings

| Setting | Value |
|---|---|
| Cashier discount limit | 5% per sale |
| Cash difference alert | Above 100 ETB |
| Currency | ETB |
| Languages | Amharic and English |
| Calendar | Ethiopian display, Gregorian timestamps stored |
| Backups | Local PC plus Google Drive, encrypted, recovery key kept outside Google Drive, restore tested in a separate location |
| Notifications | Telegram, owner and authorized managers only |

---

## Part G. Owner decisions still open

- Who counts, confirms and deposits cash at each location.
- Return policy for external supplier goods (default: not accepted, owner exceptions only).
- Ingredient and spoilage approval limits.
- Recipe costing basis (default: owner-entered standard cost).
- Tax rules and invoice format (accountant).
- Payroll deduction policy (accountant or labor adviser).
- Profit and transfer costing (#48).
- Backup frequency and retention.
- Printer, scanner and scale models (#40, later).

---

## Part H. Build order guidance (for the audit to test)

- **Phase 1 (opening day):** 1, 2, 3, 25, 8, 24, 13, 38, 12, 15, 5 with 42, 4 without recipe link, 6, 7 with 43 and basic 46, 11, basic 10, 37 and 54 limited to discount and refund rules, 51, 16 narrow.
- **Phase 2 (first weeks):** 9, 14 full, 17, 18, 19, 21, 22, 23 check, 26, 28, 29, 31, 32, 33, 34, 35, 39, 45, 47, 48, 50, 53.
- **Phase 3 (later):** 20, 27, 30, 40, 41, 44, 49, 55.

Each feature must be tested before it counts as done.
