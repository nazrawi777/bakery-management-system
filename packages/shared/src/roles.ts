/**
 * Canonical user-role and role-group contract.
 *
 * These tuples are consumed by the database enum, tRPC validation and
 * middleware, and the renderer's route catalogue. Keeping the groups here
 * prevents a permission change from drifting between server enforcement and
 * the UI that explains the default role templates to administrators.
 */
export const USER_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'factory_staff',
  'cashier',
  'accountant',
  'viewer',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ADMIN_ONLY_ROLES = ['admin'] as const satisfies readonly UserRole[];

export const MANAGER_OR_ADMIN_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
] as const satisfies readonly UserRole[];

export const SALES_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'cashier',
] as const satisfies readonly UserRole[];

export const DASHBOARD_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'viewer',
] as const satisfies readonly UserRole[];

export const PRODUCTION_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'factory_staff',
] as const satisfies readonly UserRole[];

export const STOCK_VIEW_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'factory_staff',
] as const satisfies readonly UserRole[];

export const ACCOUNTING_READ_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'accountant',
] as const satisfies readonly UserRole[];

export const TAX_READ_ROLES = [
  'admin',
  'manager',
  'shop_supervisor',
  'cashier',
  'accountant',
  'viewer',
] as const satisfies readonly UserRole[];
