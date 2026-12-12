# Batch 1 — Detailed Feature Specifications

**Scope:** Features 1–17 only. All 17 retain their supplied titles, numbers and **MAJOR** priorities.

## Common implementation principles

- ETB is the base currency.
- Each transaction must retain its original date, location and user.
- Past transactions must not silently change when prices or settings are edited.
- Corrections must be traceable.
- Do not invent Ethiopian tax, accounting, profit, stock-valuation or returns rules. Use the explicit owner-decision questions below.

---

## 1 Login and roles

1. **Purpose:** Provide secure, individual access to the bakery management system. Ensure every user sees and operates only the functions and locations authorized for them.
2. **Who can do what:** Owner—full access and user administration; Factory staff—assigned factory operations; Cashier—assigned shop operations; Driver—assigned deliveries and delivery updates.
3. **Data to record:** `user_id`, `full_name`, `username`, `password_hash`, `role`, `assigned_location`, `permissions`, `active_status`, `last_login`, `device_id`.
4. **Business rules:** No shared accounts; role and location restrictions apply to every screen, API and report; owner can disable accounts and reset passwords; cashiers cannot access profit or other shops' records.
5. **Edge cases:** Disabled accounts cannot log in; expired sessions require authentication; interrupted account creation must not create incomplete users. Role changes must be audited.
6. **Acceptance tests:**
   - Given a cashier assigned to Shop A, when they request Shop B records, then access is denied.
   - Given a driver, when they open finance, then access is denied.
   - Given a disabled user, when they log in, then access is rejected.
7. **Depends on:** #2, #14, #15.
8. **Suggested build phase — Phase 1 (opening day):** Access control must exist before employees begin entering real business transactions.

## 2 Business setup: locations, Main/Shop books, languages, Ethiopian calendar

1. **Purpose:** Configure the bakery's organizational structure and business settings. Establish separate operational books for the Main bakery and each shop while allowing the owner to view consolidated information.
2. **Who can do what:** Owner—creates locations and configures settings; Factory staff—uses Main settings; Cashier—uses assigned shop settings; Driver—views assigned delivery locations.
3. **Data to record:** `business_id`, `location_id`, `location_name`, `location_type`, `location_code`, `book_id`, `language`, `currency`, `ethiopian_date`, `gregorian_date`, `business_calendar`, `holiday_name`, `active_status`.
4. **Business rules:** Initial structure is one Main bakery and three shops; adding locations must not require redesign. Use ETB, Amharic and English. Support Ethiopian calendar display and Gregorian timestamps for reliable date storage. Keep Main and each Shop book separate.
5. **Edge cases:** Duplicate location codes must be rejected; an inactive location cannot receive new transactions; date conversion must not shift a transaction into another business day. **ASSUMPTION:** the owner initially maintains holiday and seasonal demand notes.
6. **Acceptance tests:**
   - Given four configured locations, when the owner opens the overview, then all four appear.
   - Given a cashier at Shop A, when they open Shop B's book, then access is denied.
   - Given an Ethiopian-calendar transaction date, when it is stored, then its corresponding Gregorian timestamp is retained.
7. **Depends on:** #1.
8. **Suggested build phase — Phase 1 (opening day):** All other features depend on correct locations, books, languages and dates.

## 3 Products and prices

1. **Purpose:** Maintain the bakery's complete product catalogue and selling prices. Distinguish internally manufactured bakery products from products purchased ready for resale.
2. **Who can do what:** Owner—creates products and controls prices; Factory staff—manages authorized production products; Cashier—selects and sells available products; Driver—views products assigned to deliveries.
3. **Data to record:** `product_id`, `product_name`, `category`, `product_type`, `base_unit`, `barcode`, `selling_price`, `location_id`, `sales_channel`, `effective_from`, `active_status`.
4. **Business rules:** Product types include internally produced and purchased-for-resale goods. Products include bread, injera, yogurt, eggs, drinks and other configurable items. Support different prices by location and sales channel. Record the price used on each transaction so later price changes do not rewrite history. Customer-specific pricing is handled in #39.
5. **Edge cases:** Duplicate product codes must be rejected; wrong prices require an audited correction; discontinued products remain visible on historical transactions; unsold goods must follow the appropriate return or transfer process rather than silently disappearing.
6. **Acceptance tests:**
   - Given a new product, when the owner saves it, then authorized locations can select it.
   - Given different shop prices, when cashiers sell the product, then each shop uses its configured price.
   - Given a price change, when an old sale is opened, then its original price remains unchanged.
7. **Depends on:** #1, #2.
8. **Suggested build phase — Phase 1 (opening day):** Product identity and correct prices are essential for every sale, purchase and stock movement.

## 4 Production log

1. **Purpose:** Record actual manufacturing activity at the Main bakery. Give the owner visibility into daily bread output and production performance.
2. **Who can do what:** Owner—views and corrects production records; Factory staff—records production runs; Cashier—views permitted finished-product availability; Driver—views assigned dispatch quantities.
3. **Data to record:** `production_id`, `production_date`, `shift`, `product_id`, `batch_id`, `planned_quantity`, `actual_quantity`, `good_quantity`, `rejected_quantity`, `machine_id`, `staff_id`, `notes`.
4. **Business rules:** Record production at the Main location; distinguish good output from rejected output; link production to a recipe where available; production quantities must feed finished-product inventory. Do not confuse production quantities with dispatched quantities or sales.
5. **Edge cases:** A power cut must not produce a partial production record; incorrect production quantities require a correction record; unsold bread returned from shops must be recorded as a return, not as newly manufactured output.
6. **Acceptance tests:**
   - Given a production run of 4,500 loaves, when the factory records completion, then the actual output is stored.
   - Given rejected products, when production is saved, then good and rejected quantities remain distinguishable.
   - Given a wrong production count, when corrected, then the original entry and correction remain traceable.
7. **Depends on:** #3, #8, #15, #17, #18.
8. **Suggested build phase — Phase 1 (opening day):** The Main bakery needs reliable daily production records from its first operating day.

## 5 Dispatch and transfers

1. **Purpose:** Manage movement of products from Main to shops and between shops. Make it possible to trace what was sent, what was received and what happened to any discrepancy.
2. **Who can do what:** Owner—views and controls transfers; Factory staff—prepares and dispatches goods; Cashier—requests and confirms shop receipts; Driver—views assigned deliveries and reports delivery quantities.
3. **Data to record:** `transfer_id`, `source_location`, `destination_location`, `product_id`, `quantity_sent`, `quantity_received`, `dispatch_date`, `expected_arrival`, `driver_id`, `received_by`, `status`, `discrepancy_reason`.
4. **Business rules:** Support Main-to-Shop and Shop-to-Shop transfers. Use statuses such as draft, dispatched, partially received, received and discrepancy reported. Maintain an auditable link between the sending and receiving books. Never treat a transfer as a customer sale.
5. **Edge cases:** Wrong counts must create discrepancies, not silent adjustments; partial deliveries must remain identifiable; unsold internal bread returns should use a reverse transfer and physical receipt at Main for inspection. **OWNER DECISION NEEDED:** acceptance, rejection and handling of returned external-supplier goods and unsold goods other than the established internal bread-return process.
6. **Acceptance tests:**
   - Given 500 loaves dispatched, when Shop A confirms receipt of 490, then the system records a discrepancy of 10.
   - Given a Shop A-to-Shop B transfer, when it is completed, then both locations show linked movement records.
   - Given a returned unsold internal bread shipment, when Main receives it, then it is recorded separately from a sale.
7. **Depends on:** #2, #3, #8, #15.
8. **Suggested build phase — Phase 1 (opening day):** Daily delivery and stock movement between locations are central to the bakery's operation.

## 6 Purchases of bought goods

1. **Purpose:** Record goods purchased from external suppliers for resale rather than manufactured by the bakery. Track their quantities, purchase prices, payment status and receiving location.
2. **Who can do what:** Owner—controls purchasing and supplier policies; Factory staff—records authorized Main purchases; Cashier—records authorized shop purchases; Driver—can confirm assigned delivery receipt but cannot approve purchases.
3. **Data to record:** `purchase_id`, `supplier_name`, `supplier_reference`, `location_id`, `product_id`, `quantity`, `unit`, `unit_price`, `total_amount`, `purchase_date`, `payment_status`, `payment_method`, `received_quantity`.
4. **Business rules:** Include externally purchased injera, yogurt, eggs, drinks and other resale goods. Distinguish external purchases from internal production and transfers. A purchase is not complete until the received quantity is recorded. Supplier account balances are developed further in #33.
5. **Edge cases:** Wrong delivered quantities must be recorded as discrepancies; duplicate supplier invoices must be flagged; a power failure must not duplicate the purchase; unsold-goods returns to suppliers require an explicit policy.
6. **Acceptance tests:**
   - Given a shop purchases 100 eggs, when the cashier records and receives them, then Shop stock increases by 100.
   - Given an invoice for 100 units but only 90 received, when receipt is recorded, then the discrepancy is visible.
   - Given the same supplier invoice twice, when the second is entered, then the user receives a duplicate warning.
7. **Depends on:** #2, #3, #8, #13.
8. **Suggested build phase — Phase 1 (opening day):** Shops already depend on externally purchased products, so their purchasing workflow cannot wait.

## 7 Daily closing

1. **Purpose:** Provide a controlled daily reconciliation for each business location. The cashier submits the closing first, and the owner reviews and approves it afterward.
2. **Who can do what:** Owner—reviews, approves, rejects or returns closings; Factory staff—prepares Main records if authorized; Cashier—closes assigned shop; Driver—submits delivery cash information where authorized but cannot approve a shop closing.
3. **Data to record:** `closing_id`, `business_date`, `location_id`, `opening_cash`, `cash_sales`, `digital_sales`, `credit_sales`, `credit_collections`, `expenses`, `refunds`, `expected_cash`, `actual_cash`, `cash_difference`, `submitted_by`, `approved_by`, `status`.
4. **Business rules:** One closing per location and business date unless an owner-authorized correction is recorded. Calculate expected cash from configured cash movements; show digital payments separately. Closing statuses include draft, submitted, returned and approved. Approval does not erase the original submission.
5. **Edge cases:** Wrong physical cash counts require explanation and correction; a power cut must not create two closings; unsold goods returns must appear as stock movements, not cash sales. **OWNER DECISION NEEDED:** exact treatment of cash transfers, deposits and cash collections in the expected-cash calculation.
6. **Acceptance tests:**
   - Given a cashier with a completed day's transactions, when they submit closing, then the owner receives it for review.
   - Given a closing with a cash difference, when the owner reviews it, then the difference is displayed.
   - Given an approved closing, when the cashier attempts to replace it, then the system requires an authorized correction process.
7. **Depends on:** #1, #2, #8, #10, #11, #12, #13, #15, #16.
8. **Suggested build phase — Phase 1 (opening day):** Daily owner oversight and cash reconciliation are required from the first day.

## 8 Stock per location

1. **Purpose:** Show the quantity of each finished or resale product available at each location. Maintain traceable inventory movements rather than relying on manually overwritten stock balances.
2. **Who can do what:** Owner—views all stock; Factory staff—manages Main stock; Cashier—views and manages authorized stock at their shop; Driver—views assigned dispatch quantities and reports discrepancies.
3. **Data to record:** `stock_record_id`, `location_id`, `product_id`, `opening_quantity`, `received_quantity`, `sold_quantity`, `dispatched_quantity`, `spoiled_quantity`, `returned_quantity`, `adjustment_quantity`, `available_quantity`, `movement_reference`.
4. **Business rules:** Stock is calculated from recorded movements. Production adds finished goods; purchases add bought goods; sales, spoilage and dispatch reduce available stock. Transfers must be linked across locations. Ingredient inventory is handled separately by #18. Unit conversion is handled by #25.
5. **Edge cases:** Wrong counts require an adjustment with reason and audit trail; power failure must not commit a partial movement; unsold goods returns must be recorded as physical receipts or reverse transfers. **OWNER DECISION NEEDED:** whether sales and dispatches must be blocked when available stock is insufficient or may be recorded as negative stock.
6. **Acceptance tests:**
   - Given 100 loaves at Main, when 50 are dispatched to Shop A, then the movement is reflected at both locations.
   - Given 20 sales from a shop holding 50 loaves, when the sales are saved, then its available quantity becomes 30.
   - Given a physical count that differs from recorded stock, when the discrepancy is entered, then the system preserves the original quantity and adjustment history.
7. **Depends on:** #2, #3, #4, #5, #6, #11, #15, #16.
8. **Suggested build phase — Phase 1 (opening day):** Location-level inventory is necessary to prevent stock confusion between Main and shops.

## 9 Wholesale

1. **Purpose:** Allow the Main bakery to sell its manufactured products to other businesses. Record wholesale orders, dispatches, payments and outstanding customer balances separately from ordinary shop retail sales.
2. **Who can do what:** Owner—manages wholesale customers and commercial terms; Factory staff—records authorized wholesale orders and dispatches; Cashier—records shop sales but cannot access Main wholesale accounts unless authorized; Driver—delivers assigned wholesale orders and confirms quantities.
3. **Data to record:** `wholesale_order_id`, `customer_business_id`, `customer_name`, `product_id`, `quantity`, `unit_price`, `total_amount`, `order_date`, `dispatch_id`, `delivery_status`, `payment_status`, `invoice_reference`.
4. **Business rules:** Wholesale sales originate from Main. Separate wholesale and retail channels in records and reports. Support cash, digital and approved credit transactions. Use #10 for credit eligibility and #21 for payment verification. Customer-specific price arrangements are handled in #39.
5. **Edge cases:** Short deliveries create quantity discrepancies; duplicate orders must be detected; power interruption must not duplicate an invoice; unsold returns from wholesale customers must not automatically create refunds or stock increases.
6. **Acceptance tests:**
   - Given an approved wholesale customer, when Main records an order for 1,000 loaves, then the order is stored against that customer.
   - Given an order dispatched partially, when the delivery is confirmed, then delivered and outstanding quantities are separated.
   - Given an unpaid credit order from an unapproved customer, when submitted, then credit is rejected.
7. **Depends on:** #2, #3, #5, #8, #10, #13, #15, #21, #39.
8. **Suggested build phase — Phase 1 (opening day):** Wholesale is a direct revenue channel for the new Main bakery.

## 10 Shop credit (ዱቤ)

1. **Purpose:** Manage customer credit at the shops without allowing uncontrolled borrowing. Track customer limits, outstanding balances, repayments and agreed repayment schedules.
2. **Who can do what:** Owner—registers and approves customers, sets limits and repayment terms; Factory staff—views authorized customer credit information; Cashier—issues credit only within approved limits and records repayments; Driver—records authorized collections from assigned customers only.
3. **Data to record:** `customer_id`, `customer_name`, `phone`, `registration_status`, `approval_status`, `credit_limit`, `outstanding_balance`, `available_credit`, `repayment_frequency`, `repayment_due_date`, `credit_sale_id`, `repayment_id`.
4. **Business rules:** Only registered and owner-approved customers receive credit. Limits and repayment agreements are customer-specific, including daily, weekly or monthly terms. Cashiers cannot increase limits, approve customers or bypass limits. Credit issuance must check the available limit before saving.
5. **Edge cases:** Duplicate repayments must be prevented; incorrect balances require traceable adjustments; interrupted credit transactions must not create debt twice; returned unsold goods must not automatically erase debt. **OWNER DECISION NEEDED:** how partial repayments are allocated when a customer has several outstanding credit transactions.
6. **Acceptance tests:**
   - Given an unapproved customer, when a cashier attempts credit, then the transaction is blocked.
   - Given a customer with 1,000 ETB available credit, when the cashier attempts a 1,200 ETB credit sale, then it is rejected.
   - Given a 500 ETB repayment, when recorded successfully, then the outstanding balance decreases by 500 ETB.
7. **Depends on:** #1, #2, #3, #7, #13, #15, #16, #37.
8. **Suggested build phase — Phase 1 (opening day):** Credit must be controlled from the beginning, not introduced after uncontrolled debt accumulates.

## 11 Spoilage

1. **Purpose:** Record products that cannot be sold because they are damaged, stale, expired or otherwise unsuitable. Make losses visible by product, location and reason.
2. **Who can do what:** Owner—reviews spoilage and authorizes required permissions; Factory staff—records production spoilage and damaged factory stock; Cashier—records shop spoilage; Driver—reports delivery damage for review.
3. **Data to record:** `spoilage_id`, `location_id`, `product_id`, `quantity`, `unit`, `reason`, `batch_id`, `discovery_date`, `reported_by`, `photo_reference`, `disposal_status`, `review_status`.
4. **Business rules:** Every spoilage record must identify the location, product, quantity and reason. Recorded spoilage reduces available stock. Separate manufacturing rejection from finished-goods spoilage where possible. Batch traceability is enhanced by #26.
5. **Edge cases:** Wrong spoilage quantities require correction with an audit trail; a power cut must not duplicate a loss; unsold internal goods returned from shops must be physically received and inspected before being classified as spoilage. **OWNER DECISION NEEDED:** which spoilage events require owner approval before stock deduction or disposal.
6. **Acceptance tests:**
   - Given 20 damaged loaves, when spoilage is recorded, then available stock decreases by 20.
   - Given a wrong spoilage entry, when corrected, then the original entry remains visible.
   - Given bread returned unsold from a shop, when Main receives it, then it is not automatically classified as spoiled.
7. **Depends on:** #3, #4, #5, #8, #15, #26.
8. **Suggested build phase — Phase 1 (opening day):** Spoilage must be visible immediately to avoid unexplained stock losses.

## 12 Expenses

1. **Purpose:** Record business expenses by location and category. Allow the owner to configure expense labels so the system reflects the actual business rather than fixed software-defined categories.
2. **Who can do what:** Owner—creates expense categories and controls permissions; Factory staff—records authorized Main expenses; Cashier—records authorized shop expenses; Driver—submits assigned delivery-related expenses where permitted.
3. **Data to record:** `expense_id`, `location_id`, `expense_category_id`, `description`, `amount`, `currency`, `expense_date`, `payee`, `payment_method`, `receipt_reference`, `submitted_by`, `approval_status`.
4. **Business rules:** ETB is the default currency. Categories are configurable by the owner. Every expense belongs to a location and book. Expenses link to their payment records and appear in daily closing. Do not automatically treat every expense as a particular accounting or tax category.
5. **Edge cases:** Incorrect amounts require an audited correction; missing receipts must be flagged according to owner policy; power loss must not duplicate payments; an expense must not be recorded twice through both a purchase and expense entry.
6. **Acceptance tests:**
   - Given a new expense category, when the owner creates it, then authorized users can select it.
   - Given a shop expense of 500 ETB, when recorded, then it appears in that shop's book.
   - Given a duplicate expense reference, when entered, then the system warns the user.
7. **Depends on:** #1, #2, #7, #13, #15.
8. **Suggested build phase — Phase 1 (opening day):** The owner needs visibility over operational spending from the first day.

## 13 Cash and electronic payments

1. **Purpose:** Record money received and paid through cash and supported digital channels. Connect each payment to the business transaction it settles so financial records can be reconciled.
2. **Who can do what:** Owner—views all payment records; Factory staff—records authorized Main payments; Cashier—records shop payments; Driver—records authorized cash collections for assigned deliveries.
3. **Data to record:** `payment_id`, `transaction_id`, `location_id`, `direction`, `payment_method`, `provider`, `amount`, `currency`, `provider_reference`, `payment_date`, `recorded_by`, `verification_status`.
4. **Business rules:** Support cash, Telebirr and CBE digital payments. Store each payment against its sale, purchase, expense, credit repayment or wholesale transaction. Distinguish reported digital payments from verified payments; #21 handles verification. Multiple payment methods within one transaction are expanded in #38.
5. **Edge cases:** Repeated digital callbacks must not create duplicate receipts; missing network confirmation must leave a payment unverified or pending; incorrect amounts need traceable corrections; unsold returns must not trigger an automatic refund without the appropriate authorized process.
6. **Acceptance tests:**
   - Given a 1,000 ETB cash sale, when payment is saved, then cash receipts increase by 1,000 ETB.
   - Given a Telebirr payment without confirmation, when recorded, then its status is not falsely marked verified.
   - Given the same provider reference twice, when received again, then the duplicate is rejected or flagged.
7. **Depends on:** #2, #3, #7, #9, #10, #12, #15, #16, #21.
8. **Suggested build phase — Phase 1 (opening day):** Cash and digital collections must be recorded accurately from the first sale.

## 14 Dashboards and reports

1. **Purpose:** Give the owner a clear view of business performance across Main and all shops. Allow controlled, individual access to selected reports by user and location without exposing confidential information.
2. **Who can do what:** Owner—full reporting access and permission administration; Factory staff—authorized production, stock and supplier reports; Cashier—assigned shop sales, stock and closing reports; Driver—assigned delivery reports only.
3. **Data to record:** `report_id`, `report_type`, `user_id`, `location_scope`, `permission_level`, `date_from`, `date_to`, `generated_at`, `export_status`, `access_granted_by`.
4. **Business rules:** Owner can grant or revoke report access per person and per shop. Cashiers cannot view profit. Profit reporting is enabled through #48. Reports should include sales, production, stock, wholesale, credit, expenses, spoilage and closing information as applicable. Apply the same permissions to downloads and exports.
5. **Edge cases:** A report generated before a correction must show its generation time; incorrect source counts must be corrected in their original feature; access revocation must prevent future access; stale offline reports must be clearly labelled.
6. **Acceptance tests:**
   - Given the owner grants a manager Shop A sales-report access, when that manager opens reports, then Shop A data is visible.
   - Given a cashier, when they request profit, then access is denied.
   - Given a manager whose access is revoked, when they reopen the report, then access is denied.
7. **Depends on:** #1, #2, #3, #7, #8, #9, #10, #11, #12, #13, #15, #48.
8. **Suggested build phase — Phase 1 (opening day):** Basic operational dashboards and permission controls are needed immediately; advanced profit reporting follows #48.

## 15 Audit log

1. **Purpose:** Maintain a traceable record of important actions and changes in the system. Help the owner investigate mistakes, unusual transactions and unauthorized activity.
2. **Who can do what:** Owner—views audit records; Factory staff—creates operational records that are logged; Cashier—creates shop transactions that are logged; Driver—creates delivery updates that are logged.
3. **Data to record:** `audit_id`, `user_id`, `role`, `action`, `entity_type`, `entity_id`, `location_id`, `timestamp`, `old_value`, `new_value`, `reason`, `device_id`, `transaction_reference`.
4. **Business rules:** Log logins, permission changes, price changes, credit approvals, sales, payments, transfers, stock adjustments, closings, approvals and corrections. Audit entries must not be editable by ordinary users. Never store passwords, authentication tokens or other secrets in the audit log.
5. **Edge cases:** A power interruption must not leave a committed business transaction without its required audit record; wrong counts must generate correction history; returned goods must have linked receipt and transfer records.
6. **Acceptance tests:**
   - Given a cashier changes a transaction through an authorized correction, when saved, then the old and new values are logged.
   - Given a user changes another person's access, when saved, then the actor and permission change are recorded.
   - Given a cashier attempts to edit an audit entry, when submitted, then the operation is denied.
7. **Depends on:** #1, #2 and every feature that creates or modifies business records.
8. **Suggested build phase — Phase 1 (opening day):** Auditability must exist before real financial and inventory transactions begin.

## 16 Offline-first

1. **Purpose:** Prevent sales and stock movements from being lost or duplicated when mobile data briefly disconnects. Provide simple, durable transaction storage and automatic retry when connectivity returns, without building a complex multi-device synchronization platform.
2. **Who can do what:** Owner—views connection and pending-transaction status; Factory staff—records factory transactions; Cashier—records shop sales and stock movements; Driver—records delivery confirmations for later transmission.
3. **Data to record:** `transaction_id`, `device_id`, `location_id`, `transaction_type`, `created_at`, `local_status`, `sync_status`, `retry_count`, `server_reference`, `last_sync_attempt`.
4. **Business rules:** Save a transaction locally before reporting it as successfully recorded. Assign a stable unique ID and make retries idempotent. Synchronize automatically when the connection returns. No complex conflict resolution or full multi-device offline editing is required for this opening-day scope.
5. **Edge cases:** Power failure mid-transaction must leave the transaction either fully saved or not committed; retrying must not duplicate sales or stock movements; wrong quantities require a separate correction transaction; unsold returns must be recorded as distinct return movements.
6. **Acceptance tests:**
   - Given a cashier loses mobile data, when they record a sale, then it is durably saved locally.
   - Given the connection returns, when synchronization retries, then the sale appears once on the server.
   - Given the device restarts after a committed offline transaction, when it reconnects, then the transaction is not lost or duplicated.
7. **Depends on:** #1, #2, #5, #7, #8, #13, #15.
8. **Suggested build phase — Phase 1 (opening day):** Although the feature table marks it MAJOR, this is a narrow reliability requirement, not a complex offline platform.

## 17 Recipes and costing

1. **Purpose:** Define how internally manufactured products are made and estimate their ingredient cost. Make recipes reusable by production staff while keeping recipe and cost information away from unauthorized shop users.
2. **Who can do what:** Owner—creates or approves recipe and cost settings; Factory staff—uses authorized recipes and records production; Cashier—cannot view or modify recipes by default; Driver—has no recipe access.
3. **Data to record:** `recipe_id`, `product_id`, `ingredient_id`, `ingredient_quantity`, `unit`, `base_unit_quantity`, `expected_yield`, `effective_date`, `ingredient_cost`, `estimated_batch_cost`, `estimated_unit_cost`, `created_by`.
4. **Business rules:** Recipes apply to internally produced goods, not externally purchased resale products. Support ingredient quantities and production yields. Link recipes to production logs. Use base-unit quantities after #25 is implemented. Keep a snapshot of the recipe and input quantities used for each production run. Do not assume a tax, inventory-valuation or profit calculation method.
5. **Edge cases:** Incorrect ingredient quantities require controlled recipe correction; a production run must retain its original recipe inputs if the recipe later changes; unsold returned goods do not retroactively change historical recipe costs. **OWNER DECISION NEEDED:** which purchase-cost basis should recipe costing use—latest purchase price, average purchase cost or owner-entered standard cost?
6. **Acceptance tests:**
   - Given a bread recipe with configured ingredients, when a factory user opens it, then the required ingredient quantities and expected yield appear.
   - Given a production run, when it is recorded, then the recipe inputs used are linked to that run.
   - Given an ingredient-price change, when a new cost estimate is calculated, then previously recorded production costs remain unchanged.
7. **Depends on:** #3, #4, #18, #25, #27, #28.
8. **Suggested build phase — Phase 1 (opening day):** Basic recipes are essential for controlled bread production; complete costing becomes dependable when ingredient inventory and unit conversion are available.

---

## Owner decisions to resolve before finalizing affected workflows

| Feature | Decision required |
|---|---|
| #5 Dispatch and transfers | Policy for accepting, rejecting and handling returned external goods. |
| #7 Daily closing | Which cash collections, transfers and deposits count in the expected-cash calculation. |
| #8 Stock per location | Whether insufficient stock blocks a sale/dispatch or permits negative stock. |
| #10 Shop credit (ዱቤ) | How partial repayments are allocated across multiple outstanding credit transactions. |
| #11 Spoilage | Which spoilage events require owner approval. |
| #17 Recipes and costing | Which ingredient purchase-cost basis to use. |

## Scope boundary

This document defines Batch 1, Features 1–17 only. It does not silently implement supplier accounts, advanced payment verification, complex offline synchronization, tax filing, advanced stock valuation or profit calculations ahead of their assigned features.
