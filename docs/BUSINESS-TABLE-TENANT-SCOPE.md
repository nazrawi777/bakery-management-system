# Business table tenant scope audit

Schema audit of the 223 Drizzle `sqliteTable` declarations under `packages/server/src/db/schema`. “Direct” means the table has its own `tenantId` column. “Inherited” means every business row reaches a tenant through a foreign-key parent. “Global / no tenant FK” identifies shared catalog, installation, or technical tables, not business records. Foreign-key targets are listed so inheritance paths are reviewable.

| Table | Scope | Foreign-key targets | Schema file |
|---|---|---|---|
| `account_recovery_codes` | direct | users, tenants | `auth.ts` |
| `ai_anomaly_snoozes` | direct | tenants, users | `syncAi.ts` |
| `ai_audit_log` | direct | tenants, sites, users | `syncAi.ts` |
| `ai_budget_reservations` | direct | tenants, ai_audit_log | `syncAi.ts` |
| `app_settings` | global / no tenant FK | — | `config.ts` |
| `audit_chain_heads` | direct | tenants | `quotationsAudit.ts` |
| `audit_logs` | direct | tenants, users | `quotationsAudit.ts` |
| `auth_refresh_families` | direct | tenants, users | `auth.ts` |
| `business_calendar_notes` | direct | tenants, users | `businessCalendar.ts` |
| `cash_movements` | direct | tenants, cash_sessions, users | `sales.ts` |
| `cash_session_handoffs` | direct | tenants, sites, cash_sessions, users | `cashHandoffs.ts` |
| `cash_sessions` | direct | tenants, sites, users, employee_shifts | `sales.ts` |
| `categories` | direct | tenants | `catalogs.ts` |
| `category_x_provider` | direct | tenants, categories, providers | `products.ts` |
| `cities` | direct | tenants, departments | `catalogs.ts` |
| `client_types` | direct | tenants | `customers.ts` |
| `commercial_activities` | direct | tenants | `customers.ts` |
| `companies` | direct | tenants, logos | `auth.ts` |
| `countries` | direct | tenants | `catalogs.ts` |
| `country_catalog` | global / no tenant FK | currency_catalog | `config.ts` |
| `currency_catalog` | global / no tenant FK | — | `config.ts` |
| `customer_ledger_entries` | direct | tenants, customers, sales, users | `types.ts` |
| `customers` | direct | tenants | `customers.ts` |
| `day_close_artifacts` | direct | tenants | `reports.ts` |
| `day_close_signoffs` | direct | tenants, users | `reports.ts` |
| `delivery_order_events` | direct | tenants, sites, delivery_orders, users | `fulfillment.ts` |
| `delivery_orders` | direct | tenants, sites, customers, sales | `types.ts` |
| `denomination_templates` | direct | tenants, sites | `sales.ts` |
| `departments` | direct | tenants, countries | `catalogs.ts` |
| `device_pairing_codes` | direct | tenants, sites, users, devices | `devices.ts` |
| `device_sessions` | direct | tenants, devices, users, auth_refresh_families | `devices.ts` |
| `devices` | direct | tenants, users, sites | `devices.ts` |
| `employee_availability` | direct | tenants, users | `availability.ts` |
| `employee_availability_events` | direct | tenants, employee_availability, users | `availability.ts` |
| `employee_schedule_occurrences` | direct | tenants, users, scheduled_shifts | `schedulePlans.ts` |
| `employee_schedule_plan_events` | direct | tenants, users | `schedulePlans.ts` |
| `employee_schedule_plans` | direct | tenants, sites, users | `schedulePlans.ts` |
| `employee_shift_breaks` | direct | tenants, employee_shifts, users | `labor.ts` |
| `employee_shift_corrections` | direct | tenants, employee_shifts, users | `labor.ts` |
| `employee_shift_reconciliation_events` | direct | tenants, employee_shift_reconciliations, users | `labor.ts` |
| `employee_shift_reconciliations` | direct | tenants, scheduled_shifts, employee_shifts, users, sites | `labor.ts` |
| `employee_shift_swap_claims` | direct | scheduled_shifts | `shiftSwaps.ts` |
| `employee_shift_swap_events` | direct | users | `shiftSwaps.ts` |
| `employee_shift_swaps` | direct | tenants, users, scheduled_shifts | `shiftSwaps.ts` |
| `employee_shifts` | direct | tenants, users, sites | `labor.ts` |
| `employee_time_off` | direct | tenants, users, sites | `timeOff.ts` |
| `employee_time_off_events` | direct | tenants, sites, employee_time_off, users | `timeOff.ts` |
| `employment_contract_events` | direct | tenants, sites, employment_contracts, users | `workforce.ts` |
| `employment_contracts` | direct | tenants, users, sites, currency_catalog | `workforce.ts` |
| `external_order_connectors` | direct | tenants, sites | `externalOrders.ts` |
| `external_order_events` | direct | tenants, sites, external_orders, users | `externalOrders.ts` |
| `external_order_nonces` | direct | tenants, external_order_connectors, external_order_receipts | `externalOrders.ts` |
| `external_order_receipts` | direct | tenants, external_order_connectors, external_orders | `externalOrders.ts` |
| `external_orders` | direct | tenants, sites, external_order_connectors, sales | `externalOrders.ts` |
| `fiscal_cafs` | direct | tenants | `types.ts` |
| `fiscal_certificates` | direct | tenants | `fiscal.ts` |
| `fiscal_document_item_tax_components` | direct | tenants, fiscal_document_items | `taxComponents.ts` |
| `fiscal_document_items` | inherits | fiscal_documents | `fiscal.ts` |
| `fiscal_documents` | direct | tenants, fiscal_numbering_resolutions, customers, country_catalog, users | `fiscal.ts` |
| `fiscal_emission_intents` | direct | tenants, users, fiscal_documents | `fiscal.ts` |
| `fiscal_identification_types` | global / no tenant FK | country_catalog | `config.ts` |
| `fiscal_numbering_resolutions` | direct | tenants, sites | `fiscal.ts` |
| `fiscal_outbox` | direct | tenants, fiscal_documents | `fiscal.ts` |
| `hardware_outbox` | direct | tenants, site_peripherals | `hardware.ts` |
| `idempotency_keys` | direct | tenants, devices | `devices.ts` |
| `identification_types` | direct | tenants | `customers.ts` |
| `initial_inventory` | direct | tenants, products, units, sites, users | `inventory/core.ts` |
| `installation_setup` | global / no tenant FK | — | `installation.ts` |
| `inventory_balances` | direct | tenants, sites, products | `inventory/core.ts` |
| `inventory_count_identities` | direct | tenants, inventory_count_lines | `inventory/counts.ts` |
| `inventory_count_lines` | direct | tenants, inventory_count_sessions, products, units, users | `inventory/counts.ts` |
| `inventory_count_sessions` | direct | tenants, sites, users | `inventory/counts.ts` |
| `inventory_lot_events` | direct | tenants, sites, products, inventory_lots, users | `pharmacy.ts` |
| `inventory_lots` | direct | tenants, sites, products | `inventory/lots.ts` |
| `inventory_movements` | direct | tenants, products, sites, users | `inventory/core.ts` |
| `inventory_transformation_inputs` | direct | tenants, inventory_transformations, products, inventory_lots | `inventory/transformations.ts` |
| `inventory_transformation_outputs` | direct | tenants, inventory_transformations, products, inventory_lots | `inventory/transformations.ts` |
| `inventory_transformation_recipe_inputs` | direct | tenants, inventory_transformation_recipes, products | `inventory/transformations.ts` |
| `inventory_transformation_recipe_outputs` | direct | tenants, inventory_transformation_recipes, products | `inventory/transformations.ts` |
| `inventory_transformation_recipes` | direct | tenants, sites, users | `inventory/transformations.ts` |
| `inventory_transformation_waste` | direct | tenants, inventory_transformations, inventory_transformation_inputs | `inventory/transformations.ts` |
| `inventory_transformations` | direct | tenants, sites, inventory_transformation_recipes, users | `inventory/transformations.ts` |
| `invoice_uploads` | direct | tenants, sites, users | `purchasing.ts` |
| `kds_line_dispatches` | direct | tenants, sites, kds_order_lines | `kds.ts` |
| `kds_order_events` | direct | tenants, sites, kds_orders, users | `kds.ts` |
| `kds_order_lines` | direct | tenants, kds_orders, users | `kds.ts` |
| `kds_orders` | direct | tenants, sites, sales, restaurant_tables, users | `realtime.ts` |
| `kds_outbox` | direct | tenants, kds_order_events | `kds.ts` |
| `kds_routing_rules` | direct | tenants, sites, kds_stations | `kds.ts` |
| `kds_stations` | direct | tenants, sites | `kds.ts` |
| `location_x_site` | direct | tenants, locations, sites | `catalogs.ts` |
| `locations` | direct | tenants | `catalogs.ts` |
| `login_attempts` | global / no tenant FK | — | `syncAi.ts` |
| `logos` | direct | tenants | `auth.ts` |
| `loss_prevention_settings` | direct | tenants | `config.ts` |
| `loyalty_accounts` | direct | tenants, customers | `customers.ts` |
| `loyalty_movements` | direct | tenants, loyalty_accounts, sales, currency_catalog, users | `customers.ts` |
| `manager_approval_requests` | direct | tenants, sites, users | `approvals.ts` |
| `operation_effects` | inherits | operation_events | `devices.ts` |
| `operation_errors` | inherits | operation_events | `devices.ts` |
| `operation_events` | direct | tenants, devices, users | `devices.ts` |
| `operational_alert_deliveries` | direct | tenants, operational_alerts, webhook_subscriptions | `operations.ts` |
| `operational_alert_delivery_attempts` | direct | tenants, operational_alert_deliveries | `operations.ts` |
| `operational_alerts` | direct | tenants, users | `operations.ts` |
| `order_items` | inherits | orders, products, units | `purchasing.ts` |
| `orders` | direct | tenants, providers, sites, users | `purchasing.ts` |
| `outbox_metadata` | direct | tenants | `devices.ts` |
| `payment_outbox` | direct | tenants, sale_payments | `salesAux.ts` |
| `payment_reconciliation_proposals` | direct | tenants | `salesAux.ts` |
| `payroll_concept_lines` | direct | tenants, payroll_employee_results, users | `payroll.ts` |
| `payroll_employee_profile_events` | direct | tenants, payroll_employee_profiles, users | `payroll.ts` |
| `payroll_employee_profiles` | direct | tenants, users, sites | `payroll.ts` |
| `payroll_employee_results` | direct | tenants, payroll_run_revisions, users, payroll_employee_profiles, employment_contracts, currency_catalog | `payroll.ts` |
| `payroll_periods` | direct | tenants, currency_catalog, users | `payroll.ts` |
| `payroll_provider_jobs` | direct | tenants, payroll_runs, payroll_employee_results | `payroll.ts` |
| `payroll_result_sources` | direct | tenants, payroll_employee_results | `payroll.ts` |
| `payroll_run_events` | direct | tenants, payroll_runs, users | `payroll.ts` |
| `payroll_run_revisions` | direct | tenants, payroll_runs, currency_catalog, users | `payroll.ts` |
| `payroll_runs` | direct | tenants, payroll_periods, users | `payroll.ts` |
| `person_types` | direct | tenants | `customers.ts` |
| `pharmacy_customer_allergies` | direct | tenants, customers, users | `pharmacy.ts` |
| `pharmacy_dispensations` | direct | tenants, sales, sale_items, products, customers, pharmacy_prescription_evidence, pharmacy_professional_authorizations | `pharmacy.ts` |
| `pharmacy_environmental_logs` | direct | tenants, sites, users | `pharmacy.ts` |
| `pharmacy_evidence_keys` | global / no tenant FK | — | `pharmacy.ts` |
| `pharmacy_fne_authorizations` | direct | tenants, sites, users | `pharmacy.ts` |
| `pharmacy_fne_ledger` | direct | tenants, sites, products, inventory_lots, pharmacy_fne_authorizations, sales, pharmacy_prescription_evidence, users | `pharmacy.ts` |
| `pharmacy_invima_catalog` | direct | tenants | `pharmacy.ts` |
| `pharmacy_lot_fractionations` | direct | tenants, sites, products, inventory_lots, inventory_movements, users | `pharmacy.ts` |
| `pharmacy_prescription_evidence` | direct | tenants, products, customers, users | `pharmacy.ts` |
| `pharmacy_product_profiles` | direct | products, tenants | `pharmacy.ts` |
| `pharmacy_professional_authorizations` | direct | tenants, users, sites | `pharmacy.ts` |
| `pharmacy_recall_lots` | direct | pharmacy_recalls, inventory_lots, tenants | `pharmacy.ts` |
| `pharmacy_recalls` | direct | tenants, products, inventory_lots, providers, users | `pharmacy.ts` |
| `price_suggestions` | direct | tenants, sites, products, inventory_lots, users | `inventory/lots.ts` |
| `product_bundle_components` | direct | tenants, products | `products.ts` |
| `product_serial_transfers` | direct | tenants, transfer_order_items, product_serials | `salesAux.ts` |
| `product_serials` | direct | tenants, sites, products, purchase_items, sale_items | `salesAux.ts` |
| `product_stock_totals` | direct | tenants, products | `inventory/core.ts` |
| `product_tax_components` | direct | tenants, products | `taxComponents.ts` |
| `product_x_provider` | inherits | products, providers | `products.ts` |
| `products` | direct | tenants, categories, vat_rates, providers, currency_catalog | `products.ts` |
| `promotions` | direct | tenants, sites, products, categories, customers, users | `promotions.ts` |
| `provider_payable_allocations` | direct | tenants, providers, provider_payable_invoices, provider_payable_payments, provider_payable_credits, users | `purchasing.ts` |
| `provider_payable_credits` | direct | tenants, providers, sites, users | `purchasing.ts` |
| `provider_payable_invoice_purchases` | direct | tenants, provider_payable_invoices, purchases | `purchasing.ts` |
| `provider_payable_invoices` | direct | tenants, providers, sites, purchases, users | `purchasing.ts` |
| `provider_payable_payments` | direct | tenants, providers, sites, users | `purchasing.ts` |
| `providers` | direct | tenants | `catalogs.ts` |
| `purchase_documents` | direct | tenants, purchases, users | `purchasing.ts` |
| `purchase_item_lots` | direct | tenants, purchase_items, inventory_lots | `purchasing.ts` |
| `purchase_items` | inherits | purchases, products, order_items, units | `purchasing.ts` |
| `purchase_return_item_lots` | direct | tenants, purchase_return_items, purchase_item_lots, inventory_lots | `purchasing.ts` |
| `purchase_return_items` | inherits | purchase_returns, purchase_items, products, units | `purchasing.ts` |
| `purchase_returns` | direct | tenants, purchases, users | `purchasing.ts` |
| `purchases` | direct | tenants, providers, orders, sites, users | `purchasing.ts` |
| `push_subscriptions` | direct | tenants, users | `push.ts` |
| `quotation_item_tax_components` | direct | tenants, quotation_items | `taxComponents.ts` |
| `quotation_items` | inherits | quotations, products, units, currency_catalog | `quotationsAudit.ts` |
| `quotation_sale_links` | direct | tenants, quotations, sales, users | `quotationsAudit.ts` |
| `quotations` | direct | tenants, sites, customers, currency_catalog, users | `quotationsAudit.ts` |
| `receipt_templates` | direct | tenants, users | `config.ts` |
| `regime_types` | direct | tenants | `customers.ts` |
| `register_incidents` | direct | tenants, sites, products, users, cash_sessions | `registerIncidents.ts` |
| `reservation_events` | direct | tenants, sites, restaurant_reservations, restaurant_tables, restaurant_services, users | `reservations.ts` |
| `restaurant_check_lines` | direct | tenants, restaurant_checks, sale_items, restaurant_rounds, restaurant_courses, restaurant_diners | `restaurant.ts` |
| `restaurant_checks` | direct | tenants, restaurant_services, sales, users | `restaurant.ts` |
| `restaurant_courses` | direct | tenants, restaurant_checks | `restaurant.ts` |
| `restaurant_diners` | direct | tenants, restaurant_services | `restaurant.ts` |
| `restaurant_line_modifiers` | direct | tenants, restaurant_check_lines, restaurant_modifier_catalog | `restaurant.ts` |
| `restaurant_modifier_bom_components` | direct | tenants, restaurant_modifier_catalog, products | `restaurant.ts` |
| `restaurant_modifier_catalog` | direct | tenants, sites, users | `restaurant.ts` |
| `restaurant_modifier_group_items` | direct | tenants, restaurant_modifier_groups, restaurant_modifier_catalog | `restaurant.ts` |
| `restaurant_modifier_groups` | direct | tenants, sites, users | `restaurant.ts` |
| `restaurant_product_modifier_groups` | direct | tenants, restaurant_modifier_groups, products | `restaurant.ts` |
| `restaurant_reservations` | direct | tenants, sites, restaurant_tables, restaurant_services | `reservations.ts` |
| `restaurant_rounds` | direct | tenants, restaurant_checks, users | `restaurant.ts` |
| `restaurant_services` | direct | tenants, sites, restaurant_tables, users | `restaurant.ts` |
| `restaurant_tables` | direct | tenants, sites | `salesAux.ts` |
| `sale_exchanges` | direct | tenants, sale_returns, sales, users | `salesAux.ts` |
| `sale_item_bundle_components` | direct | tenants, sale_items, products | `products.ts` |
| `sale_item_lots` | direct | tenants, sale_items, inventory_lots | `salesAux.ts` |
| `sale_item_modifier_bom_components` | direct | tenants, sale_items, products | `restaurant.ts` |
| `sale_item_promotions` | direct | tenants, sale_items, promotions | `promotions.ts` |
| `sale_item_serials` | direct | tenants, sale_items, product_serials | `salesAux.ts` |
| `sale_item_tax_components` | direct | tenants, sale_items | `taxComponents.ts` |
| `sale_items` | inherits | sales, products, units, currency_catalog | `salesAux.ts` |
| `sale_payments` | direct | tenants, sales, users | `salesAux.ts` |
| `sale_return_item_lots` | direct | tenants, sale_return_items, sale_item_lots, inventory_lots | `salesAux.ts` |
| `sale_return_item_serials` | direct | tenants, sale_return_items, sale_item_serials, product_serials | `salesAux.ts` |
| `sale_return_item_tax_components` | direct | tenants, sale_return_items, vat_rates | `salesAux.ts` |
| `sale_return_items` | direct | tenants, sale_returns, sale_items, products, currency_catalog | `salesAux.ts` |
| `sale_return_payment_allocations` | direct | tenants, sale_returns, sale_payments | `salesAux.ts` |
| `sale_returns` | direct | tenants, sales, currency_catalog, users | `salesAux.ts` |
| `sales` | direct | tenants, customers, restaurant_tables, currency_catalog, cash_sessions, users, devices | `sales.ts` |
| `scheduled_shifts` | direct | tenants, users, sites | `labor.ts` |
| `sequentials` | direct | tenants, sites | `catalogs.ts` |
| `site_peripherals` | direct | tenants, sites | `hardware.ts` |
| `site_quick_keys` | direct | tenants, sites, products, units, users | `quickKeys.ts` |
| `site_transfer_destinations` | direct | tenants, sites, users | `transferDestinations.ts` |
| `sites` | direct | tenants, companies | `auth.ts` |
| `store_credit_accounts` | direct | tenants, customers, currency_catalog | `types.ts` |
| `store_credit_movements` | direct | tenants, store_credit_accounts, customers, sale_returns, sales, currency_catalog, users | `types.ts` |
| `sync_conflicts` | direct | tenants | `config.ts` |
| `sync_outbox` | direct | tenants, devices, operation_events | `syncAi.ts` |
| `system_audit_logs` | global / no tenant FK | — | `syncAi.ts` |
| `task_measurement_samples` | direct | tenants | `realtime.ts` |
| `tenant_locale_settings` | direct | tenants, country_catalog, currency_catalog | `config.ts` |
| `tenants` | global / no tenant FK | currency_catalog | `auth.ts` |
| `transfer_order_item_lots` | direct | tenants, transfer_order_items, inventory_lots | `inventory/transfers.ts` |
| `transfer_order_items` | inherits | transfer_orders, products | `inventory/transfers.ts` |
| `transfer_orders` | direct | tenants, sites, users | `inventory/transfers.ts` |
| `unit_x_product` | inherits | products, units | `products.ts` |
| `units` | direct | tenants | `catalogs.ts` |
| `user_password_metadata` | direct | users, tenants | `auth.ts` |
| `user_site_assignments` | direct | tenants, users, sites | `auth.ts` |
| `users` | direct | tenants | `auth.ts` |
| `vat_rates` | direct | tenants | `catalogs.ts` |
| `web_vital_samples` | direct | tenants | `realtime.ts` |
| `webhook_deliveries` | direct | tenants, webhook_outbox, webhook_subscriptions | `types.ts` |
| `webhook_outbox` | direct | tenants, operation_events | `types.ts` |
| `webhook_subscriptions` | direct | tenants, users | `types.ts` |
| `whats_new_acks` | inherits | whats_new_entries, users | `types.ts` |
| `whats_new_entries` | direct | tenants | `types.ts` |

## Audit notes

- Count: 202 tables carry `tenantId` directly, 12 inherit tenant ownership through a foreign key, and 9 are global or technical tables without tenant ownership. All business tables in this schema inventory are in the first two groups.
- The inherited classification is structural: code that reads these child tables must join through the listed tenant-owned parent or otherwise scope the parent ID using the current `ctx.tenantId`. An untrusted record ID alone is not tenant authorization.
- Request identity supplies the business ID through authenticated context. Routes must derive scope from `ctx.tenantId`; a caller-provided foreign tenant ID is not accepted as authority.
- Focused read-isolation coverage: `tenant-isolation-mutations.test.ts` confirms tenant B cannot fetch tenant A customer detail, see tenant A customer in list results, or see tenant A site in site results. Existing tests also cover tenant-scoped mutation rejection and product foreign-site rejection.
- No schema-level data gaps requiring a migration were identified in this inventory. The tenant columns and parent links already exist; adding redundant tenant columns to child tables would not be a data-preserving fix to a demonstrated gap.
- This is a schema and targeted router audit. The web typecheck remains skipped as directed due the known memory limit.
