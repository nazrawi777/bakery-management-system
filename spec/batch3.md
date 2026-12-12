# Batch 3 — Detailed Feature Specifications

**Scope:** Features 35 and 37–51 only. Feature 36 is excluded and intentionally omitted. Feature numbers and titles are preserved from the supplied list. Priorities follow the latest detailed specification: #37 MAJOR, #47 MINOR and #50 MINOR.

## 35 Supplier returns — MAJOR
- **Purpose:** Record goods returned to external suppliers when deliveries are damaged, incorrect, expired or otherwise accepted for return under the supplier's agreement. Preserve the link between the original purchase, the physical goods returned and any supplier credit or repayment.
- **Who:** Owner—sets return policy and approves exceptions; Factory staff—records authorized Main returns; Cashier—records authorized shop returns; Driver—may transport assigned returns and confirm handover, but cannot approve the financial adjustment.
- **Data:** `supplier_return_id`, `supplier_id`, `original_purchase_id`, `location_id`, `product_id`, `quantity`, `unit`, `reason`, `condition`, `return_date`, `transported_by`, `supplier_acknowledgement`, `credit_note_reference`, `refund_amount`, `status`.
- **Rules:** A return must reference the original purchase where available; record dispatched quantity separately from supplier-accepted quantity; reduce stock only when goods physically leave the location; keep supplier credit/refund separate from a cash receipt until confirmed. **OWNER DECISION NEEDED:** which reasons and time limits make a supplier return eligible, and whether goods may be exchanged, credited or refunded.
- **Edge cases:** If only part of a return is accepted, retain the rejected quantity at the location; wrong counts require an audited correction; a power cut must not create duplicate return movements; returned unsold goods are not automatically supplier-returnable without the supplier policy.
- **Acceptance tests:** Given 20 damaged units linked to a purchase, when Main dispatches them to the supplier, then a return movement is recorded; given the supplier accepts only 15, when acceptance is entered, then 5 remain unresolved; given the supplier issues a credit note, when it is recorded, then the supplier account shows the linked credit without inventing a cash refund.
- **Depends on:** #2, #3, #6, #8, #15, #32, #33.
- **Build phase:** **Phase 2 — First weeks.** The system can begin with purchase discrepancy records, while supplier return eligibility and credit workflows should be finalized with actual supplier agreements.

## 37 Discount, cancellation and return approval — MAJOR
- **Purpose:** Prevent unauthorized price reductions, cancellations, refunds and return adjustments while keeping everyday cashier work practical. Provide an approval and audit trail for actions that can affect cash, stock or customer balances.
- **Who:** Owner—sets limits and approves/reviews restricted actions; Factory staff—requests or records authorized corrections for Main transactions; Cashier—applies permitted discounts and requests restricted cancellations/returns; Driver—may report delivery damage or returned quantities but cannot approve refunds or debt changes.
- **Data:** `request_id`, `transaction_id`, `receipt_id`, `location_id`, `action_type`, `reason`, `discount_amount`, `return_product_id`, `return_quantity`, `refund_amount`, `requested_by`, `approved_by`, `approval_status`, `created_at`, `audit_reference`.
- **Rules:** Configure cashier discount limits; discounts beyond the limit require approval. Unpaid cancellations require a reason and audit record; paid-sale cancellations and cash refunds require approval. Returns must reference the original sale and record physically received quantities. Credit/debt reductions require owner or explicitly delegated approval; a user must not approve their own restricted request. Internal unsold bread returns are physically received and inspected by Main; other unsold-goods policies remain subject to owner decision.
- **Edge cases:** A duplicate approval must not issue two refunds; power loss must leave the request either fully saved or not submitted; wrong return quantities require a traceable correction; a refund must not be issued merely because a customer presents a screenshot of a digital payment.
- **Acceptance tests:** Given a cashier exceeds the configured discount limit, when they apply the discount, then approval is required; given a paid sale, when the cashier requests cancellation, then it remains pending until an authorized approver acts; given a customer returns 3 units against a receipt for 5, when the return is approved and physically received, then stock and refund calculations use 3 units only.
- **Depends on:** #1, #3, #7, #8, #10, #13, #15, #16, #21, #38.
- **Build phase:** **Phase 1 — Opening day.** Basic controls for paid cancellations, refunds, discounts and returns are required before cashiers handle live sales; advanced approval workflows can be extended later.

## 38 Multiple payment methods — MAJOR
- **Purpose:** Allow one transaction to be settled using more than one payment method. Make the amount received through each method visible for cashier closing and later reconciliation.
- **Who:** Owner—configures enabled payment methods and reviews totals; Factory staff—records Main receipts and payments; Cashier—allocates a sale across permitted methods; Driver—records assigned collections only where authorized.
- **Data:** `payment_group_id`, `transaction_id`, `payment_id`, `method`, `provider`, `amount`, `currency`, `provider_reference`, `received_at`, `recorded_by`, `verification_status`.
- **Rules:** A transaction may combine cash, Telebirr and CBE payments; each component is a separate payment record linked to the same transaction. The sum of payment components must equal the amount settled, or the transaction must clearly show the remaining balance. Digital components remain pending until verified under #21; do not treat a screenshot as proof of payment.
- **Edge cases:** Duplicate provider references must not be counted twice; a failed digital component must not erase a valid cash component; interrupted entry must not save only part of a payment group; refunds must be linked to the appropriate original payment components.
- **Acceptance tests:** Given a 1,000 ETB sale, when 600 ETB cash and 400 ETB Telebirr are recorded, then the payment group totals 1,000 ETB; given a digital component remains unverified, when closing is prepared, then its verification status is visible; given the same provider reference is submitted twice, when the duplicate arrives, then it is not counted as a second payment.
- **Depends on:** #7, #13, #15, #16, #21, #45.
- **Build phase:** **Phase 1 — Opening day.** The business already receives cash and digital payments, and split payments should not require workarounds.

## 39 Customer-specific pricing — MAJOR
- **Purpose:** Allow the owner to set negotiated prices for particular customers or customer groups. Ensure the correct approved price is applied consistently to wholesale and other eligible sales.
- **Who:** Owner—creates, changes and disables customer prices; Factory staff—uses authorized Main customer prices; Cashier—applies eligible shop prices without editing them; Driver—views delivery quantities and agreed prices only if needed for delivery documentation.
- **Data:** `customer_price_id`, `customer_id`, `customer_group_id`, `product_id`, `location_id`, `sales_channel`, `price`, `currency`, `effective_from`, `effective_to`, `approved_by`, `active_status`.
- **Rules:** A negotiated price must identify its customer or group, product, applicable location/channel and effective period. The system must show which price was applied on the sale and preserve it in transaction history. Owner-configured rules take precedence over ordinary catalogue pricing only within their defined scope; cashiers cannot create or alter negotiated prices.
- **Edge cases:** Expired prices must not apply to new sales; overlapping rules must be flagged for owner resolution; incorrect historical prices require an audited correction rather than editing the product catalogue; offline transactions must retain the price applied when the sale was made.
- **Acceptance tests:** Given Customer A has a special bread price, when an eligible sale is created, then that price is applied; given the special price expires, when a new sale is made, then the normal applicable price is used; given a cashier attempts to change a customer's negotiated price, when saved, then permission is denied.
- **Depends on:** #1, #2, #3, #9, #10, #15, #16.
- **Build phase:** **Phase 2 — First weeks.** Standard product and wholesale pricing should stabilize first; negotiated customer terms can then be configured without delaying opening-day sales.

## 40 Printing, barcodes and scales — OPTIONAL
- **Purpose:** Support printing of receipts and product/stock labels and, where compatible equipment is available, reading barcodes or weighing products. Keep normal sales and stock workflows usable without dedicated hardware.
- **Who:** Owner—selects supported hardware and print formats; Factory staff—prints production/stock labels and uses approved scales; Cashier—prints receipts and scans product codes; Driver—may print or scan delivery documents if enabled.
- **Data:** `device_id`, `device_type`, `printer_name`, `barcode_value`, `product_id`, `label_template`, `receipt_template`, `scale_reading`, `unit`, `connected_status`, `last_used_at`.
- **Rules:** Printing and scanning are optional enhancements; every product must remain selectable by search/manual entry. Barcode values must be unique where the owner requires uniqueness. Never assume a scale model, barcode standard, label size or printer protocol without testing it.
- **Edge cases:** Printer failure must not cancel an already saved sale; unreadable barcodes must allow manual lookup; an invalid scale reading must not silently change quantity; duplicate barcode assignments must be flagged.
- **Acceptance tests:** Given a configured printer, when a cashier completes a sale, then a receipt can be printed; given a product with a registered barcode, when scanned, then the correct product is selected; given a disconnected printer or scale, when the device is unavailable, then the user can continue through manual entry. **OWNER DECISION NEEDED:** which printer, scanner, scale models and receipt/label formats should be supported first?
- **Depends on:** #1, #3, #7, #8, #49.
- **Build phase:** **Phase 3 — Later.** The system can operate with on-screen records and manual product selection before compatible hardware is selected and tested.

## 41 Delivery routes — OPTIONAL
- **Purpose:** Organize the driver's daily deliveries from Main to the three shops and any approved wholesale customers. Make planned stops and delivery sequence visible without requiring advanced route-optimization software.
- **Who:** Owner—sets route rules and assigns drivers; Factory staff—prepares the delivery run; Cashier—views expected deliveries for their shop; Driver—views assigned stops and updates progress.
- **Data:** `route_id`, `route_date`, `driver_id`, `vehicle_reference`, `stop_sequence`, `destination_location`, `planned_departure`, `planned_arrival`, `dispatch_id`, `route_status`, `notes`.
- **Rules:** Routes group existing dispatches and deliveries; they do not create stock or sales by themselves. Support a second delivery when stock runs low by creating another dispatch/run. Route order is configurable by the owner or authorized factory staff; no automatic shortest-route claim is made.
- **Edge cases:** A missed stop must remain open or be marked with a reason; a driver reassignment must be logged; network loss must not erase route progress; an unscheduled shop-to-shop transfer must remain a separate transfer record.
- **Acceptance tests:** Given a morning route with three shop stops, when assigned to a driver, then the stops appear in sequence; given Shop B needs a second delivery, when a second run is created, then it is separate from the morning route; given a stop is skipped, when the driver records the reason, then it remains visible to the owner.
- **Depends on:** #2, #5, #42, #49.
- **Build phase:** **Phase 3 — Later.** Dispatch and delivery confirmation are more important than route planning; simple route sequencing can be added after those workflows work reliably.

## 42 Delivery confirmation — MAJOR
- **Purpose:** Confirm what quantity physically reached each shop or wholesale customer. Give Main and the owner evidence of delivery completion, partial receipt and discrepancies.
- **Who:** Owner—reviews discrepancies and delivery performance; Factory staff—dispatches and reviews outstanding deliveries; Cashier or authorized receiver—confirms quantities physically received at the shop; Driver—records delivery progress and requests receiver confirmation.
- **Data:** `delivery_id`, `dispatch_id`, `destination_location`, `driver_id`, `product_id`, `quantity_sent`, `quantity_received`, `quantity_rejected`, `received_by`, `received_at`, `condition`, `discrepancy_reason`, `evidence_reference`, `confirmation_status`.
- **Rules:** Confirmation must reference the original dispatch; sent and received quantities remain separately visible. Support full, partial, rejected and discrepancy-reported deliveries. Only an authorized receiver confirms physical receipt; the driver's own delivery status is not a substitute for shop receipt confirmation.
- **Edge cases:** Wrong counts must create a discrepancy; partial delivery must not mark the entire dispatch received; power/network loss must preserve a saved confirmation and prevent duplicate receipt; damaged goods must be reported separately from accepted stock.
- **Acceptance tests:** Given 500 units dispatched and 490 received, when the receiver confirms, then 10 units are flagged as a discrepancy; given only part of a delivery arrives, when confirmed, then the remaining quantity stays outstanding; given a driver tries to confirm receipt on behalf of an absent receiver, when submitted, then the system follows the configured authorization rule and does not falsely record receiver approval.
- **Depends on:** #1, #2, #5, #8, #15, #16, #41.
- **Build phase:** **Phase 1 — Opening day.** Deliveries happen daily, so physical receipt and discrepancy tracking must be available from the start.

## 43 Shift handover — MAJOR
- **Purpose:** Record the transfer of responsibility when one employee hands an operational shift to another. Preserve cash, stock and pending-task information so the next shift can continue without unexplained differences.
- **Who:** Owner—sets handover requirements and reviews exceptions; Factory staff—hands over Main operational responsibilities; Cashier—hands over shop cash drawer and outstanding work; Driver—hands over assigned delivery/cash collection status where applicable.
- **Data:** `handover_id`, `location_id`, `shift_id`, `outgoing_user_id`, `incoming_user_id`, `handover_time`, `opening_cash_count`, `closing_cash_count`, `pending_transactions`, `stock_notes`, `discrepancies`, `acknowledged_by`, `status`.
- **Rules:** Both outgoing and incoming users should acknowledge the handover where both are available; record cash and unresolved tasks separately from formal daily closing. A handover does not approve expenses, erase shortages or replace the owner-approved daily close.
- **Edge cases:** If the next employee is absent, record an unaccepted handover and notify the owner; wrong cash counts require a discrepancy; power loss must not create two active handovers for the same shift; unsold goods returns remain linked to their stock receipt and inspection records.
- **Acceptance tests:** Given an outgoing cashier and incoming cashier, when both acknowledge handover, then responsibility changes with a timestamp; given a cash difference, when handover is submitted, then the difference is recorded and visible; given no incoming employee is available, when the outgoing employee submits, then the handover remains pending rather than falsely accepted.
- **Depends on:** #1, #2, #7, #8, #13, #15, #16.
- **Build phase:** **Phase 1 — Opening day.** Staff responsibility and cash custody should be traceable from the first operating day, even if advanced shift scheduling is deferred.

## 44 Employee advances and loans — OPTIONAL
- **Purpose:** Record money advanced or lent to employees and track repayments against the outstanding balance. Keep these records separate from customer credit and ordinary business expenses until the owner defines their treatment.
- **Who:** Owner—approves advances/loans and repayment terms; Factory staff—may submit a request and view their own permitted records; Cashier—may submit a request and view their own permitted records; Driver—may submit a request and view their own permitted records. Non-owner users cannot approve their own requests.
- **Data:** `employee_id`, `advance_id`, `request_type`, `principal_amount`, `request_date`, `approved_by`, `repayment_schedule`, `repayment_amount`, `outstanding_balance`, `payment_reference`, `status`.
- **Rules:** Record approval before disbursement; maintain a balance and a separate repayment history; restrict each employee to their own records unless additional access is granted. Do not automatically deduct repayments from wages until the owner confirms the policy and obtains any required professional guidance.
- **Edge cases:** Duplicate disbursements must be prevented; incorrect repayments require an audited correction; a power cut must not duplicate an advance; an employee leaving must not silently erase an outstanding balance. **OWNER DECISION NEEDED:** repayment method, handling on employee departure and whether any payroll deduction is permitted.
- **Acceptance tests:** Given an employee request for an advance, when the owner approves it, then the amount becomes an outstanding employee balance; given a repayment is recorded, when saved, then the balance decreases by that amount; given an employee views the system, when opening another employee's advance, then access is denied unless explicitly authorized.
- **Depends on:** #1, #2, #12, #13, #15.
- **Build phase:** **Phase 3 — Later.** It is useful for administration but is not required to sell, produce, dispatch or close the bakery's daily operations.

## 45 Bank and mobile-money reconciliation — MAJOR
- **Purpose:** Compare recorded digital payments with actual bank and mobile-money provider records. Help the owner identify missing, duplicated, delayed or mismatched transactions.
- **Who:** Owner—controls reconciliation and resolves exceptions; Factory staff—may prepare authorized Main reconciliation records; Cashier—can view payment status and submit references but cannot approve their own adjustments; Driver—has no reconciliation approval rights.
- **Data:** `reconciliation_id`, `account_or_wallet`, `provider`, `statement_period`, `statement_reference`, `transaction_reference`, `recorded_payment_id`, `statement_amount`, `recorded_amount`, `match_status`, `difference`, `reviewed_by`, `reviewed_at`.
- **Rules:** Match by provider reference, amount, date and account where available; support manual statement entry/import initially without assuming a provider API. Mark matched, unmatched, duplicate and amount-mismatch records. Reconciliation does not itself create a sale or payment; adjustments require a linked authorized transaction.
- **Edge cases:** Delayed provider transactions remain pending; duplicate statement rows must not be matched twice; wrong references require an audit trail; interrupted import must be safely repeatable without duplicate statement entries.
- **Acceptance tests:** Given a recorded Telebirr payment with a matching statement reference and amount, when reconciled, then it is marked matched; given a statement entry with no recorded payment, when imported, then it appears as unmatched; given one statement row is imported twice, when the second import runs, then it is detected and not counted twice. **OWNER DECISION NEEDED:** which CBE and Telebirr statement formats and accounts should be supported first?
- **Depends on:** #13, #15, #16, #21, #38, #46.
- **Build phase:** **Phase 2 — First weeks.** Digital receipts must be recorded on opening day; structured statement reconciliation can follow once actual provider records and formats are available.

## 46 Cash collection and bank deposits — MAJOR
- **Purpose:** Track physical cash collected from shops or wholesale customers and the later transfer of that cash into a bank account. Maintain custody and deposit evidence so collected cash is not confused with sales or digital payments.
- **Who:** Owner—reviews collections, deposits and discrepancies; Factory staff—prepares or receives authorized collections; Cashier—records cash handed over from their shop; Driver—records cash collected and physically handed over; each receiving person confirms custody.
- **Data:** `cash_collection_id`, `source_location`, `collected_by`, `received_by`, `collection_date`, `expected_amount`, `counted_amount`, `difference`, `handover_reference`, `bank_name`, `deposit_date`, `deposit_amount`, `deposit_slip_reference`, `status`.
- **Rules:** Record cash custody changes with sender and receiver; a collection is not a new sale; a bank deposit references one or more collections and must not be counted as new income. Keep collection, physical handover and bank deposit statuses distinct. OWNER DECISION NEEDED: who may transport, receive, count and approve cash at each location and what difference tolerance requires escalation.
- **Edge cases:** Short or excess cash must be recorded as a discrepancy; missing deposit slips keep the deposit unconfirmed; duplicate deposit references must be flagged; power interruption must not duplicate a cash handover or deposit.
- **Acceptance tests:** Given a driver collects 5,000 ETB from Shop A, when the factory receiver confirms 5,000 ETB, then custody is recorded; given only 4,900 ETB is received, when confirmed, then a 100 ETB discrepancy is visible; given 5,000 ETB is deposited at the bank, when the deposit slip is recorded, then it links to the collection without adding another 5,000 ETB sale.
- **Depends on:** #2, #7, #13, #15, #16, #43, #45.
- **Build phase:** **Phase 1 — Opening day, basic custody records.** Physical cash moves between shops, drivers, Main and banks, so basic handover traceability is needed immediately; deposit reconciliation can be expanded in Phase 2.

## 47 Ethiopian tax and invoices — MINOR
- **Purpose:** Store owner-configured tax identification and tax settings for the Main bakery and record tax amounts on applicable Main sales or invoices. Produce a simple period summary for the accountant without implementing tax filing, automatic submission or a general tax engine.
- **Who:** Owner—enters tax IDs, configurable rate and taxable-location settings; Factory staff—issues or records authorized Main invoices; Cashier—records shop sales under the shop's configured non-taxable book and cannot change tax settings; Driver—may view delivery documents but cannot change tax data.
- **Data:** `tax_profile_id`, `business_id`, `location_id`, `tax_identifier_type`, `tax_identifier_value`, `configured_tax_rate`, `taxable_status`, `invoice_id`, `invoice_date`, `taxable_amount`, `tax_amount`, `period_start`, `period_end`.
- **Rules:** Per supplied business setup, Main is configured as taxable and the three shops as non-taxable, with separate books; the owner configures tax rate and identification fields. Record the configured tax amount on each applicable Main sale/invoice and provide a period summary. Do not hardcode a rate, threshold, invoice rule, tax classification engine, filing workflow or authority submission.
- **Edge cases:** Missing tax settings must block or clearly flag a taxable invoice rather than invent a rate; changed settings must not rewrite historical invoices; corrected or returned sales must retain a traceable link to the original tax record; power loss must not duplicate an invoice number or tax entry.
- **Acceptance tests:** Given Main has owner-configured tax settings, when an applicable taxable sale is recorded, then the configured rate and tax amount are stored; given a sale occurs in a shop configured as non-taxable, when recorded, then it is kept in that shop's separate book without applying Main's tax setting; given a period is selected, when the tax summary is generated, then it totals the recorded Main taxable amounts and tax amounts only. **OWNER DECISION NEEDED:** confirm with an accountant the applicable rate, taxable base, rounding, required tax-ID fields, invoice content/numbering rules, reporting period and treatment of discounts, cancellations and returns.
- **Depends on:** #1, #2, #3, #7, #9, #13, #15, #37, #38.
- **Build phase:** **Phase 2 — First weeks.** Keep the feature small and owner-configurable; confirm every legal and calculation detail with the accountant before relying on tax outputs.

## 48 Profit calculation rules — MAJOR
- **Purpose:** Calculate and explain profitability using the business's approved cost and revenue policies. Ensure the owner can understand the components of each result rather than seeing an unexplained profit number.
- **Who:** Owner—chooses and approves calculation policies and views profit; Factory staff—records production, purchases and costs but cannot change profit rules; Cashier—cannot view profit or alter cost rules; Driver—has no profit access.
- **Data:** `profit_period`, `location_id`, `sales_revenue`, `discounts`, `returns`, `ingredient_cost`, `purchased_goods_cost`, `spoilage_cost`, `expense_amount`, `tax_amount`, `valuation_method`, `calculation_version`, `approved_by`.
- **Rules:** Keep Main and Shop books distinct while allowing owner consolidation. Show the data sources and calculation version used. **OWNER DECISION NEEDED:** choose inventory/COGS valuation method, treatment of production overhead and shared expenses, treatment of spoilage and returns, whether tax is included or excluded from each profit view, and how transfers are costed. Do not present a definitive profit figure until required policies are approved.
- **Edge cases:** A late purchase-cost correction must not silently rewrite a closed report; missing costs must be flagged; returned goods must follow an approved cost treatment; power loss must not create duplicate expense or cost entries.
- **Acceptance tests:** Given all required cost policies are configured, when the owner requests a period report, then revenue, costs and the resulting profit are shown with their calculation basis; given a cost policy is missing, when a profit report is requested, then the system flags the missing decision rather than inventing a figure; given a cashier opens the profit report, when access is checked, then access is denied.
- **Depends on:** #2, #3, #4, #6, #7, #8, #11, #12, #14, #17, #18, #25, #33, #34, #47.
- **Build phase:** **Phase 2 — First weeks.** Basic financial records should be stable first; accurate profit reporting depends on owner-approved costing and valuation decisions.

## 49 Device management — OPTIONAL
- **Purpose:** Register and manage devices that access the bakery system. Help the owner identify which device performed a transaction and revoke access from lost, replaced or unauthorized devices.
- **Who:** Owner—registers, authorizes and revokes devices; Factory staff—uses authorized factory devices; Cashier—uses assigned shop devices; Driver—uses an authorized delivery device where provided.
- **Data:** `device_id`, `device_name`, `device_type`, `assigned_user_id`, `assigned_location_id`, `platform`, `app_version`, `registered_at`, `last_seen_at`, `device_status`, `revoked_at`.
- **Rules:** Devices must be associated with an authorized user and, where appropriate, a location. Revocation blocks future authenticated access and synchronization after the server receives the revocation; do not claim remote deletion of local data unless separately implemented and tested. Device records must not expose passwords or private keys.
- **Edge cases:** A lost device must be revocable; a replaced device must not inherit another user's permissions automatically; offline revocation cannot reach an offline device until it reconnects; duplicate device registrations must be identifiable.
- **Acceptance tests:** Given a new authorized device, when it is registered, then its user and location are recorded; given a device is revoked, when it reconnects, then it cannot continue authenticated operations; given a device is replaced, when the new device is registered, then the old device remains identifiable in history.
- **Depends on:** #1, #2, #15, #16, #50.
- **Build phase:** **Phase 3 — Later.** Individual user accounts and role restrictions are the opening-day requirement; centralized device administration can follow once the number of devices and operating pattern are understood.

## 50 Offline sync monitoring — MINOR
- **Purpose:** Give users and the owner a simple view of whether locally saved transactions have reached the server. Surface pending or failed sync attempts without building complex conflict resolution or multi-device offline synchronization.
- **Who:** Owner—views all locations' sync health; Factory staff—views Main pending/failed status; Cashier—views their shop/device pending transactions; Driver—views pending delivery updates on their device.
- **Data:** `sync_item_id`, `transaction_id`, `device_id`, `location_id`, `created_at`, `sync_status`, `attempt_count`, `last_attempt_at`, `last_success_at`, `error_code`, `server_reference`.
- **Rules:** Show statuses such as pending, syncing, synced and failed; provide retry for safely retryable items. Stable transaction IDs and server-side idempotency must prevent duplicates. The core guarantee that sales and stock movements are not lost or duplicated belongs to #16; this feature only monitors that process. No complex conflict-resolution interface is required.
- **Edge cases:** A power cut must preserve the queue; repeated retry must not duplicate a transaction; a permanently invalid item must remain visible with an actionable error; unsold-goods returns must remain distinct stock movements and not be merged with sales.
- **Acceptance tests:** Given a sale is saved while offline, when the user opens sync status, then it appears as pending; given connectivity returns and the server accepts it, when sync completes, then it appears as synced with a server reference; given the same queued item is retried several times, when the server processes it, then only one business transaction exists.
- **Depends on:** #1, #2, #5, #7, #8, #13, #15, #16, #49.
- **Build phase:** **Phase 2 — First weeks.** The basic save-and-retry reliability must exist at opening under #16; a dedicated monitoring view can follow after real connection patterns are observed.

## 51 Automatic backups and recovery — MAJOR
- **Purpose:** Protect business records against device failure, database corruption, accidental deletion and other data-loss events. Provide a tested recovery process that restores the system to a known consistent state without silently overwriting newer data.
- **Who:** Owner—configures backup policy, access and restore approval; Factory staff—may view backup status if authorized but cannot delete or restore backups; Cashier—no backup administration; Driver—no backup administration.
- **Data:** `backup_id`, `created_at`, `backup_scope`, `database_version`, `file_size`, `checksum`, `encryption_status`, `storage_destination`, `retention_until`, `verification_status`, `restore_test_id`, `restored_by`, `restore_time`.
- **Rules:** Backups must be consistent with the database state, encrypted where the source data is encrypted, integrity-checked and separated from ordinary application files. Keep required recovery-key material protected separately from the backup copy. Do not assume a cloud provider or retention schedule. A restore must require authorized approval and should first be tested in an isolated location.
- **Edge cases:** Power loss during backup must leave the previous valid backup intact; corrupted or incomplete backups must be flagged; loss of an encryption key must not be hidden; restore must not silently overwrite the only current database; unsynchronized offline transactions must be considered in recovery planning. **OWNER DECISION NEEDED:** backup destination(s), frequency, retention period, who controls recovery keys, acceptable data-loss window and target recovery time.
- **Acceptance tests:** Given a configured backup schedule, when a backup runs, then a completed backup with checksum and status is recorded; given a backup file is corrupted, when verification runs, then it is rejected and the previous valid backup remains available; given a restore is requested, when an authorized recovery test runs against an isolated target, then the restored database is checked before any production replacement is approved.
- **Depends on:** #1, #2, #15, #16, #50.
- **Build phase:** **Phase 1 — Opening day, basic automatic backup and verified restore.** The business must not begin accumulating valuable production, sales and credit data without a recovery path; advanced retention and remote backup options can be extended later.

---

## Owner decisions to resolve for Batch 3

1. **#35 Supplier returns:** Eligibility, time limits, exchanges versus credit notes versus refunds, and responsibility for transport costs.
2. **#37 Discount, cancellation and return approval:** Cashier discount limits, delegated approvers, and approval thresholds for exceptional returns or refunds.
3. **#40 Printing, barcodes and scales:** First printer, scanner and scale models; barcode and receipt/label formats.
4. **#44 Employee advances and loans:** Repayment method, treatment when an employee leaves, and whether payroll deductions are permitted.
5. **#45 Bank and mobile-money reconciliation:** Actual CBE and Telebirr statement formats and accounts to support first.
6. **#46 Cash collection and bank deposits:** Authorized collectors, receivers, counters and approvers; discrepancy escalation tolerance.
7. **#47 Ethiopian tax and invoices:** Confirm with an accountant the applicable rate, taxable base, rounding, tax-ID fields, invoice content and numbering, reporting period, and adjustments/returns treatment. No rate or legal requirement is assumed here.
8. **#48 Profit calculation rules:** Inventory/COGS valuation, overhead allocation, spoilage and returns treatment, tax presentation, and transfer costing.
9. **#51 Automatic backups and recovery:** Backup destination, frequency, retention, key custody, acceptable data-loss window and recovery-time target.

**Scope boundary:** Feature 36 remains excluded. This document covers only Features 35 and 37–51; it does not add, rename or renumber any feature. All tax and profit outputs must follow owner-approved decisions and accountant guidance rather than assumptions.
