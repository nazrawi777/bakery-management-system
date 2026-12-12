# Batch 2 — Detailed feature specifications

**Scope:** Features 18–34 only. Feature numbers, titles and priorities are preserved from the supplied list. This batch does not add or renumber features.

## 18 Ingredient inventory [MAJOR]
- **Purpose:** Track raw materials used by the Main bakery separately from finished products and goods bought for resale. Show available ingredient quantities and movements so production cannot rely on unexplained stock balances.
- **Who:** Owner—views all ingredient stock and configures controls; Factory staff—records receipts, consumption and authorized adjustments; Cashier—no ingredient access by default; Driver—no ingredient access except an assigned collection/delivery task.
- **Data:** `ingredient_id`, `ingredient_name`, `category`, `base_unit`, `location_id`, `quantity_on_hand`, `minimum_stock_level`, `supplier_id`, `batch_id`, `expiry_date`, `movement_type`, `movement_quantity`, `reference_id`.
- **Business rules:** Main is the primary ingredient location unless the owner configures another; production consumption links to a production record and recipe; receipts link to purchases/receiving; movements must be traceable; unit normalization follows #25. OWNER DECISION NEEDED: which roles may approve ingredient adjustments and set reorder thresholds.
- **Edge cases:** A power cut must not partially deduct ingredients; a wrong physical count creates a traceable adjustment, not an overwrite; returned unsold finished goods must not be added to ingredient stock; expired or damaged ingredients are held or written off only through an authorized process.
- **Acceptance tests:** Given 100 kg of flour received, when the receipt is posted, then ingredient stock increases by 100 kg; given a production run consuming 25 kg, when it is completed, then flour stock decreases by 25 kg once; given a count of 72 kg against 75 kg recorded, when a count discrepancy is submitted, then the 3 kg variance is shown for review.
- **Depends on:** #2, #4, #15, #17, #24, #25, #26, #31, #32.
- **Suggested build phase:** **Phase 1 — Opening day.** The Main bakery needs reliable ingredient balances as soon as commercial production begins.

## 19 Notifications [MAJOR]
- **Purpose:** Alert the owner and authorized managers about important operational events without requiring them to constantly watch the application. Notifications are internal management messages and must never be sent to customers.
- **Who:** Owner—configures recipients and event preferences; Factory staff—triggers relevant operational events but cannot manage recipients; Cashier—triggers shop events but cannot configure recipients; Driver—may trigger delivery-status events; authorized managers—receive only assigned notifications.
- **Data:** `notification_id`, `event_type`, `business_id`, `location_id`, `record_id`, `recipient_user_id`, `telegram_chat_id`, `message_text`, `created_at`, `delivery_status`, `attempt_count`.
- **Business rules:** Telegram is the delivery channel; recipients must be owner/manager accounts explicitly authorized by the owner; no customer phone numbers or customer Telegram accounts are recipients; notifications must link back to the relevant in-app record; notification failure must not undo a business transaction.
- **Edge cases:** Telegram/network outage queues or marks the alert for retry; repeated events must not flood recipients; revoked users stop receiving future alerts; a wrong stock count is corrected in its source record and the alert remains an event notice, not a stock adjustment.
- **Acceptance tests:** Given a configured owner recipient and a low-stock event, when the event is committed, then an owner notification is queued; given a customer record, when a notification is generated, then the customer cannot be selected as a recipient; given Telegram is unavailable, when a transaction is saved, then the transaction remains saved and the notification shows a retry/failure state.
- **Depends on:** #1, #2, #8, #10, #11, #14, #15, #18, #20, #21, #31, #33.
- **Suggested build phase:** **Phase 2 — First weeks.** Core transactions should work first; alerts can follow once the important event conditions and recipients are confirmed.

## 20 Production planning [MAJOR]
- **Purpose:** Let the Main bakery plan what it intends to produce for a business day or shift. Help staff compare planned quantities with ingredient availability, machine capacity and shop/wholesale demand.
- **Who:** Owner—sets targets and approves plans; Factory staff—prepares and updates assigned plans; Cashier—may submit shop demand but cannot change factory plans; Driver—views planned dispatch requirements relevant to assigned routes.
- **Data:** `plan_id`, `business_date`, `shift_id`, `product_id`, `planned_quantity`, `target_location`, `wholesale_demand`, `shop_demand`, `machine_id`, `capacity_assumption`, `ingredient_check_status`, `created_by`, `approval_status`.
- **Business rules:** Plans are forecasts/targets, not completed production or stock movements; convert demand into ingredient requirements using the applicable recipe version; allow the owner to configure machine capacity and production targets. ASSUMPTION: the stated approximate capacity of 4,500 loaves/day is an initial planning reference, not a guaranteed machine output.
- **Edge cases:** A power cut during plan editing must not create duplicate plans; a wrong demand count must be corrected with history; unsold returned goods may inform future demand but must not be counted as new production; an ingredient shortage must be visible before the plan is approved.
- **Acceptance tests:** Given a plan for 4,000 loaves, when the owner approves it, then it is stored as a target without increasing finished stock; given insufficient flour, when staff check the plan, then the shortage is displayed; given actual production differs from the plan, when the run is completed, then the plan remains unchanged for comparison in #28.
- **Depends on:** #3, #4, #5, #8, #17, #18, #25, #34.
- **Suggested build phase:** **Phase 2 — First weeks.** Start with accurate production and ingredient records, then use actual demand and consumption data to make planning useful.

## 21 Payment verification [MAJOR]
- **Purpose:** Confirm that an electronic payment was actually received before treating it as settled. Reduce errors caused by mistyped references, delayed provider responses or screenshots that do not prove payment.
- **Who:** Owner—reviews exceptions and configures verification access; Factory staff—views/records authorized Main payments; Cashier—initiates and checks shop payment status but cannot mark an unverified payment as verified; Driver—may view payment status for assigned deliveries but cannot verify payments unless separately authorized.
- **Data:** `verification_id`, `payment_id`, `provider`, `provider_reference`, `merchant_account`, `expected_amount`, `received_amount`, `currency`, `provider_status`, `provider_timestamp`, `verification_method`, `verified_by`, `verification_status`.
- **Business rules:** Support Telebirr and CBE records; use provider confirmation, a supported integration or an authorized reconciliation process as evidence; screenshots alone are not proof; match amount, currency, destination and reference; make verification idempotent; keep pending, verified, failed and exception statuses distinct. OWNER DECISION NEEDED: which CBE/Telebirr verification method and account access the business can use.
- **Edge cases:** Delayed callbacks remain pending; duplicate callbacks cannot create duplicate receipts; a power cut after provider confirmation must be recoverable using the same reference; returned goods do not reverse a payment automatically.
- **Acceptance tests:** Given a provider confirmation matching the amount and reference, when it is received, then the payment becomes verified once; given a screenshot without authoritative confirmation, when a cashier submits it, then the payment remains unverified; given the same provider callback twice, when both are processed, then only one payment settlement is recorded.
- **Depends on:** #1, #2, #13, #15, #16, #38, #45.
- **Suggested build phase:** **Phase 1 — Opening day.** Digital payments represent a meaningful share of sales, so basic verification must be reliable from launch.

## 22 HR light [MAJOR]
- **Purpose:** Maintain a simple employee directory and work assignment record for the Main bakery and three shops. Give the owner a basic view of who works where and who is responsible for a shift without building a full payroll or enterprise HR system.
- **Who:** Owner—creates, edits and deactivates employee records; Factory staff—views own/authorized shift information; Cashier—views own/authorized shift information; Driver—views own/assigned work information.
- **Data:** `employee_id`, `full_name`, `phone`, `job_role`, `user_id`, `location_id`, `employment_status`, `start_date`, `shift_assignment`, `attendance_date`, `attendance_status`, `emergency_contact`.
- **Business rules:** Keep employee records separate from login accounts while linking them where needed; only the owner or specifically authorized users manage employee details; HR light does not calculate payroll, statutory benefits or tax. Employee advances/loans remain under #44.
- **Edge cases:** A staff member changing locations must retain historical assignments; duplicate employee records should be flagged; a power cut during attendance entry must not create duplicate attendance; an absent employee must not be silently assigned as present.
- **Acceptance tests:** Given a new employee, when the owner assigns them to Main, then the assignment is saved; given an employee transferred to Shop A, when historical assignments are viewed, then the former location remains recorded; given an attendance entry is submitted twice, when the second submission is processed, then a duplicate is prevented or flagged.
- **Depends on:** #1, #2, #7, #15, #43, #44.
- **Suggested build phase:** **Phase 2 — First weeks.** Basic staffing records are useful early, but sales, stock and production controls take precedence on opening day.

## 23 Future expansion: business ID on records [MAJOR]
- **Purpose:** Give business data a clear business ownership identifier so the system can support future expansion without mixing records. Prepare the data model for additional businesses later without turning the current internal bakery system into a multi-customer SaaS product now.
- **Who:** Owner—sets up the current business identity and controls business-level configuration; Factory staff—creates records within the assigned business; Cashier—creates records within the assigned business/location; Driver—updates assigned records within the assigned business.
- **Data:** `business_id`, `business_name`, `business_code`, `record_id`, `location_id`, `created_at`, `created_by`, `updated_at`, `business_scope`.
- **Business rules:** Business-owned tables must carry or reliably inherit `business_id`; records must be scoped to the active business in server-side queries and permissions; current deployment may have one business, but migrations must preserve existing data; do not assume cross-business sharing or billing.
- **Edge cases:** A migration must not assign records to the wrong business; missing identifiers must be detected before launch; a user cannot access another business by changing a request parameter; historical transactions and stock movements retain their original business association.
- **Acceptance tests:** Given an existing record, when the business-ID migration runs, then it receives the correct current business identifier; given a user from the active business, when they query its records, then only that business's records are returned; given a request specifying another business ID without permission, when processed, then access is denied.
- **Depends on:** #1, #2, #15 and the database foundations used by all record-creating features.
- **Suggested build phase:** **Phase 1 — Opening day.** Add the ownership boundary before real records accumulate, because retrofitting it later increases migration risk.

## 24 Opening stock and opening cash [MAJOR]
- **Purpose:** Record the verified starting quantities and cash balances when the bakery system begins operating. Establish a controlled baseline so later sales, purchases, transfers and closings can be reconciled against a known opening position.
- **Who:** Owner—sets the opening date and approves opening balances; Factory staff—counts Main stock and records approved figures; Cashier—counts assigned shop stock and opening float; Driver—does not enter opening balances unless specifically assigned to assist with a physical count.
- **Data:** `opening_balance_id`, `business_date`, `location_id`, `product_id`, `ingredient_id`, `quantity`, `base_unit`, `opening_cash_amount`, `currency`, `counted_by`, `verified_by`, `source_note`, `status`.
- **Business rules:** Capture opening stock by location and item, and opening cash by cash-holding location/shift as configured; each opening record is a one-time baseline, not a normal purchase or sale; corrections require authorization and audit history; opening entries must not be imported twice. OWNER DECISION NEEDED: the exact opening date/time cut-off and who signs off each location's count.
- **Edge cases:** Power loss during entry must leave a draft or a complete committed record, never a partial baseline; wrong counts require reviewed adjustments; unsold returned goods discovered during setup must be physically identified and classified before inclusion; cash discrepancies must remain visible.
- **Acceptance tests:** Given Shop A has 200 counted loaves and 1,000 ETB opening cash, when its opening balance is approved, then both baselines are recorded; given an opening balance has already been approved, when a user attempts to submit it again, then a duplicate is blocked; given a count changes from 200 to 190 before approval, when reviewed, then the final approved quantity and correction history are retained.
- **Depends on:** #1, #2, #3, #8, #13, #15, #25, #31.
- **Suggested build phase:** **Phase 1 — Opening day.** Stock and cash transactions cannot be reconciled correctly without a verified starting baseline.

## 25 Unit conversion: bags to kg to grams, store in the base unit [MAJOR]
- **Purpose:** Allow ingredients and products to be purchased, stored and consumed using different practical units while keeping quantities consistent. Store inventory in a configured base unit and convert purchase, recipe and production quantities accurately.
- **Who:** Owner—configures units and package sizes; Factory staff—records receiving and consumption in permitted units; Cashier—uses product units relevant to shop sales; Driver—views dispatch quantities in the configured display unit.
- **Data:** `unit_id`, `unit_name`, `unit_dimension`, `base_unit`, `conversion_factor`, `package_name`, `package_size`, `supplier_id`, `ingredient_id`, `entered_quantity`, `entered_unit`, `base_quantity`, `decimal_precision`.
- **Business rules:** Support units such as bag, kg, g, litre, ml and piece where appropriate; package size is configurable by ingredient and supplier (ASSUMPTION: a 50 kg bag is only an example, not a universal size); normalize stock to its configured base unit; use decimal-safe arithmetic; reject conversions across dimensions such as kg to litre unless an approved density conversion is configured.
- **Edge cases:** Incorrect bag size must not silently alter prior receipts; rounding must be visible and consistent; power interruption must not apply a conversion twice; unsold finished goods returns must use the product's unit definition, not an ingredient conversion.
- **Acceptance tests:** Given a supplier bag configured as 50 kg, when 10 bags are received, then stock increases by 500 kg; given a recipe uses 500 g of flour, when consumption is posted, then 0.5 kg is deducted from kg-based stock; given a user attempts kg-to-litre conversion without an approved density, when saved, then the conversion is rejected.
- **Depends on:** #2, #3, #6, #17, #18, #24, #26, #32.
- **Suggested build phase:** **Phase 1 — Opening day.** Base-unit consistency is foundational for ingredient receiving, recipes and production deductions.

## 26 Batch and expiry [MAJOR]
- **Purpose:** Track identifiable batches and expiry dates for ingredients and purchased goods where those details apply. Help staff locate affected stock, avoid selling expired items and trace quality or spoilage issues.
- **Who:** Owner—configures traceability requirements and reviews exceptions; Factory staff—records ingredient batches and production batches; Cashier—records/uses batch information for applicable shop goods; Driver—preserves batch identity during assigned deliveries.
- **Data:** `batch_id`, `product_id`, `ingredient_id`, `supplier_batch_number`, `internal_batch_number`, `received_date`, `manufacture_date`, `expiry_date`, `location_id`, `quantity_received`, `quantity_remaining`, `batch_status`.
- **Business rules:** Apply batch tracking to items requiring traceability, not automatically to every item; preserve batch identity through receipts, production, transfers, sales and returns where practical; expired stock must be flagged and blocked or held according to owner policy. OWNER DECISION NEEDED: whether eligible stock is issued by earliest-expiry-first (FEFO), FIFO or a controlled manual selection.
- **Edge cases:** Missing supplier expiry data must be flagged rather than invented; a wrong expiry date requires an auditable correction; power loss must not duplicate a batch receipt; returned unsold goods retain their batch identity and require inspection before re-entry to available stock.
- **Acceptance tests:** Given a received product with an expiry date, when its batch is saved, then the date and quantity are traceable; given a batch reaches its configured expiry date, when staff attempt to sell or issue it, then the configured hold/block rule is applied; given goods are returned from a shop, when Main receives them, then their original batch is retained and inspection status is recorded.
- **Depends on:** #3, #4, #5, #6, #8, #11, #18, #25, #29, #31, #32.
- **Suggested build phase:** **Phase 1 — Opening day.** Basic traceability for perishable ingredients and bought goods is safest to establish before stock begins moving.

## 27 Recipe version history [OPTIONAL]
- **Purpose:** Preserve the history of changes made to a recipe over time. Ensure production records can identify exactly which recipe revision was used for a batch.
- **Who:** Owner—approves or authorizes recipe revisions; Factory staff—uses the active approved recipe and may propose changes if permitted; Cashier—no recipe access by default; Driver—no recipe access.
- **Data:** `recipe_version_id`, `recipe_id`, `version_number`, `effective_from`, `ingredient_lines`, `expected_yield`, `change_reason`, `created_by`, `approved_by`, `approval_status`.
- **Business rules:** Published recipe revisions are immutable; changes create a new version; production records reference the version used; a revision cannot retroactively change historical production consumption or cost snapshots. OWNER DECISION NEEDED: who besides the owner may approve recipe changes.
- **Edge cases:** A power cut during editing must not publish an incomplete version; an incorrect recipe revision can be superseded but not erased from history; a returned unsold product does not change the recipe version used to make it.
- **Acceptance tests:** Given an approved recipe, when an authorized user changes ingredient quantities, then a new draft version is created; given a production batch made with version 1, when version 2 becomes active, then the old batch still references version 1; given an unapproved version, when production is started, then the system continues to use the approved active version.
- **Depends on:** #4, #17, #18, #25, #28.
- **Suggested build phase:** **Phase 3 — Later.** The bakery can begin with controlled recipe records and add detailed revision history after core production is stable.

## 28 Actual vs expected production [MAJOR]
- **Purpose:** Compare production targets and recipe-based expected output with what the factory actually produced and consumed. Make production differences visible so the owner can investigate waste, machine performance or recording errors.
- **Who:** Owner—reviews variances and assigns follow-up; Factory staff—records actual output, consumption and reasons; Cashier—may submit demand information but cannot alter production variance records; Driver—views dispatch quantities, not production calculations.
- **Data:** `production_id`, `plan_id`, `recipe_version_id`, `expected_output`, `actual_good_output`, `rejected_output`, `expected_ingredient_quantity`, `actual_ingredient_quantity`, `variance_quantity`, `variance_percent`, `reason_code`, `review_status`.
- **Business rules:** Compare like-for-like product, unit, time period and recipe version; distinguish good output from rejected output; show quantity and percentage variance; do not automatically classify a variance as theft, waste or machine failure; corrections remain auditable.
- **Edge cases:** A power cut must not create duplicate actual output; wrong counts must be corrected with reason; an incomplete production run must be labelled incomplete; unsold returns are not additional production and must not inflate actual output.
- **Acceptance tests:** Given an expected output of 4,500 loaves and actual good output of 4,300, when the run is closed, then a 200-loaf variance is displayed; given ingredient consumption differs from the recipe expectation, when production is reviewed, then the difference is shown by ingredient; given the recipe changes after a run, when the report is reopened, then the original recipe version remains the comparison basis.
- **Depends on:** #4, #17, #18, #20, #25, #27, #29.
- **Suggested build phase:** **Phase 2 — First weeks.** Useful variance analysis needs dependable production, recipe and ingredient records from actual operating days.

## 29 Quality control [MAJOR]
- **Purpose:** Record product-quality checks at relevant stages such as production, receiving and return inspection. Allow the bakery to identify, hold and review products that do not meet its owner-defined quality criteria.
- **Who:** Owner—defines criteria and reviews serious failures; Factory staff—performs production and ingredient checks; Cashier—records shop receiving/condition checks and reports issues; Driver—records delivery damage or condition exceptions.
- **Data:** `quality_check_id`, `record_type`, `product_id`, `ingredient_id`, `batch_id`, `location_id`, `check_time`, `check_item`, `expected_value`, `observed_value`, `result`, `inspector_id`, `hold_status`, `disposition`, `notes`.
- **Business rules:** Checklists and acceptable values are configurable by the owner; failed items can be held from sale/use pending review; link checks to batches and receipts where available; do not claim legal food-safety standards or mandatory thresholds that have not been confirmed. OWNER DECISION NEEDED: the specific quality criteria, acceptable ranges and who can release held stock.
- **Edge cases:** A power cut during a check leaves it draft or complete, not falsely passed; wrong observations require an auditable correction; returned unsold goods are inspected before restocking; failed batches must not be silently mixed with approved stock.
- **Acceptance tests:** Given a batch fails an owner-configured check, when the result is saved, then the batch is marked held; given a returned bread batch arrives at Main, when inspected, then its condition and disposition are recorded before stock is made available; given a held batch, when an unauthorized user tries to dispatch it, then dispatch is blocked.
- **Depends on:** #4, #5, #6, #8, #11, #15, #18, #26, #31, #32.
- **Suggested build phase:** **Phase 1 — Opening day.** Basic configurable checks and a hold/release trail should exist before products are produced and distributed.

## 30 Equipment maintenance [OPTIONAL]
- **Purpose:** Keep a simple history of the bakery's major equipment, especially the production machine, and its maintenance events. Help the owner plan servicing and understand when breakdowns affect production.
- **Who:** Owner—registers equipment and reviews maintenance; Factory staff—records inspections, breakdowns and completed work; Cashier—no equipment administration access by default; Driver—no equipment access unless assigned to transport equipment or parts.
- **Data:** `equipment_id`, `equipment_name`, `serial_number`, `location_id`, `manufacturer`, `model`, `commissioned_date`, `maintenance_due_date`, `maintenance_type`, `work_performed`, `downtime_start`, `downtime_end`, `service_provider`, `cost_reference`.
- **Business rules:** Maintenance intervals and checks must follow owner-confirmed manufacturer guidance; the app records reminders and history but does not claim to certify equipment safety; link downtime to production planning where useful. OWNER DECISION NEEDED: the machine's recommended service schedule and who authorizes return to service after repair.
- **Edge cases:** An interrupted maintenance entry must not erase the previous service history; an incorrect due date requires correction history; production plans must show equipment marked unavailable; stock returns from a machine-related quality issue must be inspected separately.
- **Acceptance tests:** Given the main bread machine is registered, when a maintenance event is logged, then its history is updated; given equipment is marked unavailable, when a production plan is checked, then the machine is not treated as available capacity; given a service date is corrected, when saved, then the previous value remains auditable.
- **Depends on:** #4, #15, #20, #28, #29.
- **Suggested build phase:** **Phase 3 — Later.** Equipment history is useful, but it can follow reliable production and inventory workflows.

## 31 Physical stock counting [MAJOR]
- **Purpose:** Let staff compare physical quantities with recorded stock and investigate differences. Support full or selected-item counts without requiring a shop to close for the entire day.
- **Who:** Owner—starts/reviews counts and approves adjustments; Factory staff—counts Main stock and ingredients; Cashier—counts assigned shop products; Driver—may confirm quantities physically carried for a delivery but cannot approve stock adjustments.
- **Data:** `stock_count_id`, `location_id`, `count_started_at`, `counted_by`, `product_id`, `ingredient_id`, `system_quantity_snapshot`, `physical_quantity`, `variance`, `unit`, `reason`, `reviewed_by`, `adjustment_id`, `status`.
- **Business rules:** Support selected products and locations; record a system-stock snapshot and count time; account for sales, receipts and transfers occurring during the count so they are not mistaken for count differences; a count does not change stock until an authorized adjustment is posted.
- **Edge cases:** A power cut preserves saved count lines; wrong counts are corrected with history; concurrent movements during a count are included in reconciliation; returned unsold goods are counted only after physical receipt and inspection status is recorded.
- **Acceptance tests:** Given a shop has 50 units recorded and counts 47, when the count is submitted, then a variance of -3 is shown without changing stock immediately; given a sale occurs during counting, when the count is reconciled, then that sale is accounted for; given the owner approves the variance, when the adjustment is posted, then stock changes once and the audit trail remains.
- **Depends on:** #2, #8, #15, #16, #18, #24, #25, #26.
- **Suggested build phase:** **Phase 2 — First weeks.** Initial opening balances are essential on day one; repeatable discrepancy counts can follow once routine stock movements are established.

## 32 Purchase orders and receiving [MAJOR]
- **Purpose:** Manage planned purchases separately from the physical receipt of goods. Give the owner visibility into what was ordered, what arrived, what was accepted and what remains outstanding.
- **Who:** Owner—creates/approves purchase orders and exceptions; Factory staff—prepares Main ingredient orders and records receipts; Cashier—records authorized shop purchase orders/receipts; Driver—may confirm physical delivery but cannot approve the order or supplier payment by default.
- **Data:** `purchase_order_id`, `supplier_id`, `location_id`, `order_date`, `expected_date`, `product_or_ingredient_id`, `ordered_quantity`, `unit`, `agreed_unit_price`, `received_quantity`, `accepted_quantity`, `rejected_quantity`, `invoice_reference`, `receipt_status`, `approved_by`.
- **Business rules:** Keep purchase order, goods receipt and payment as separate linked records; support partial receipts and discrepancies; receiving updates the appropriate stock only for accepted quantities; use #25 for unit conversion and #26 for batch/expiry details. OWNER DECISION NEEDED: approval limits and which purchases require owner approval before ordering.
- **Edge cases:** A power cut during receiving must not add the same goods twice; wrong delivered quantities are recorded against the order; supplier substitutions require an explicit record; unsold goods returns to suppliers must be handled through the separately defined return process, not by editing the original receipt.
- **Acceptance tests:** Given an order for 100 bags, when 60 are received, then the order remains partially received with 40 outstanding; given a receipt of 50 kg bags, when posted, then stock is updated in the base unit; given the same invoice/receipt is entered twice, when the duplicate is submitted, then the system flags it and prevents duplicate stock.
- **Depends on:** #2, #3, #6, #8, #15, #18, #21, #25, #26.
- **Suggested build phase:** **Phase 2 — First weeks.** Basic purchases can operate initially, while formal ordering, partial receiving and approval controls can be added after supplier workflows are confirmed.

## 33 Supplier accounts and balances [MAJOR]
- **Purpose:** Maintain a traceable record of what the bakery owes suppliers and what it has paid. Give the owner a per-supplier view of invoices, payments, due dates and unresolved differences without claiming to replace a full accounting system.
- **Who:** Owner—views all supplier balances and authorizes adjustments; Factory staff—records authorized Main supplier invoices and payments; Cashier—records authorized shop supplier transactions; Driver—cannot edit supplier balances and may only confirm an assigned goods movement.
- **Data:** `supplier_id`, `supplier_name`, `supplier_contact`, `invoice_id`, `invoice_date`, `due_date`, `invoice_amount`, `payment_id`, `payment_amount`, `payment_date`, `credit_note_reference`, `outstanding_amount`, `dispute_status`.
- **Business rules:** Link balances to purchase invoices/receipts and recorded payments; show invoice-level and supplier-level outstanding amounts; retain a history of changes; supplier credits/returns must link to their supporting records. This is an operational payable register, not a complete general ledger. OWNER DECISION NEEDED: how to verify opening supplier balances and handle disputed or unallocated payments.
- **Edge cases:** Duplicate invoices or payments must be flagged; a wrong balance is corrected through a linked adjustment, not overwritten; power failure must not duplicate a payment; returned goods do not reduce a supplier balance until the relevant supplier credit/settlement is recorded.
- **Acceptance tests:** Given a supplier invoice of 10,000 ETB and a recorded payment of 4,000 ETB, when the account is viewed, then 6,000 ETB remains outstanding; given the same payment reference is entered twice, when processed, then it is not counted twice; given goods are returned but no supplier credit is recorded, when the balance is viewed, then the return is visible but the payable is not silently reduced.
- **Depends on:** #2, #6, #12, #13, #15, #21, #32, #35, #45.
- **Suggested build phase:** **Phase 2 — First weeks.** Supplier balances become valuable once purchase invoices and payment records are being captured consistently.

## 34 Supplier price history [MAJOR]
- **Purpose:** Preserve the prices quoted and charged by suppliers over time for comparable products and ingredients. Help the owner compare suppliers and understand purchasing-cost changes without rewriting old purchase records.
- **Who:** Owner—views comparisons and configures supplier/product records; Factory staff—records authorized Main supplier quotes and invoice prices; Cashier—records authorized shop purchase prices; Driver—no price-management access by default.
- **Data:** `supplier_price_id`, `supplier_id`, `product_or_ingredient_id`, `quoted_price`, `purchased_price`, `currency`, `package_size`, `purchase_unit`, `base_unit_price`, `effective_date`, `source_reference`, `recorded_by`.
- **Business rules:** Preserve historical prices with supplier, date and unit/package context; compare prices only after normalizing equivalent units through #25; distinguish a quote from an actual invoiced purchase price; price history must not automatically change selling prices or recipe costs. ASSUMPTION: supplier quotations may be entered manually when no electronic quote is available.
- **Edge cases:** A wrong price is corrected with history; different bag sizes must not be compared as if identical; power interruption must not duplicate an imported price record; a supplier credit or return must not rewrite the original purchase price.
- **Acceptance tests:** Given two suppliers quote different prices for the same ingredient and equivalent base quantity, when compared, then normalized unit prices are displayed; given a supplier changes its price, when the new price is recorded, then earlier prices remain visible; given a quotation is entered but no purchase occurs, when history is viewed, then it is labelled as a quote rather than an actual purchase.
- **Depends on:** #2, #3, #6, #18, #25, #32, #33.
- **Suggested build phase:** **Phase 2 — First weeks.** Reliable price comparisons require a small history of real supplier quotes and receipts.

---

## Owner decisions to resolve for Batch 2

| Feature | Decision required |
|---|---|
| #18 Ingredient inventory | Who may approve ingredient adjustments and configure reorder thresholds? |
| #21 Payment verification | Which Telebirr/CBE confirmation methods and merchant-account access are available? |
| #24 Opening stock and opening cash | What is the opening date/time cut-off, and who signs off each location's figures? |
| #26 Batch and expiry | Should stock issue follow FEFO, FIFO or controlled manual selection? |
| #27 Recipe version history | Who besides the owner may approve recipe revisions? |
| #29 Quality control | Which quality criteria/ranges apply, and who can release held stock? |
| #30 Equipment maintenance | What is the machine's manufacturer-recommended service schedule, and who authorizes return to service? |
| #32 Purchase orders and receiving | What purchase approval limits apply, and which orders require owner approval? |
| #33 Supplier accounts and balances | How will opening supplier balances be verified, and how are disputed/unallocated payments handled? |

**Scope boundary:** Feature 36 remains excluded. Supplier returns are not specified in this batch; they retain their assigned number and are addressed separately under Feature 35. Do not infer Ethiopian tax, accounting, profit, stock-valuation or return rules from these specifications.
