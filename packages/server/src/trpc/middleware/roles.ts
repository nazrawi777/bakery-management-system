import { TRPCError } from '@trpc/server';
import {
  ACCOUNTING_READ_ROLES,
  ADMIN_ONLY_ROLES,
  DASHBOARD_ROLES,
  MANAGER_OR_ADMIN_ROLES,
  PRODUCTION_ROLES,
  SALES_ROLES,
  STOCK_VIEW_ROLES,
  TAX_READ_ROLES,
  type UserRole,
} from '@puntovivo/shared/roles';
import { middleware } from '../init.js';
import { tenantProcedure } from './tenant.js';

export function createRoleGuard(allowedRoles: readonly UserRole[], message: string) {
  return middleware(async ({ ctx, next }) => {
    const role = ctx.user?.role as UserRole | undefined;

    if (!role || !allowedRoles.includes(role)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message,
      });
    }

    return next();
  });
}

export const adminProcedure = tenantProcedure.use(
  createRoleGuard(ADMIN_ONLY_ROLES, 'Only administrators can perform this action')
);

export const managerOrAdminProcedure = tenantProcedure.use(
  createRoleGuard(
    MANAGER_OR_ADMIN_ROLES,
    'Only administrators and managers can perform this action'
  )
);

/** Read-only operational pulse shared by the dashboard and Companion PWA. */
export const companionReadProcedure = tenantProcedure.use(
  createRoleGuard(
    DASHBOARD_ROLES,
    'Only administrators, managers, and viewers can read the companion snapshot'
  )
);

export const dashboardReadProcedure = tenantProcedure.use(
  createRoleGuard(
    DASHBOARD_ROLES,
    'Only administrators, managers, and viewers can view dashboard summaries'
  )
);

export const cashierManagerOrAdminProcedure = tenantProcedure.use(
  createRoleGuard(
    SALES_ROLES,
    'Only cashiers, managers, and administrators can perform this action'
  )
);

export const productionProcedure = tenantProcedure.use(
  createRoleGuard(
    PRODUCTION_ROLES,
    'Only factory staff, managers, and administrators can perform this action'
  )
);

export const stockViewProcedure = tenantProcedure.use(
  createRoleGuard(
    STOCK_VIEW_ROLES,
    'Only factory staff, managers, and administrators can view stock'
  )
);

export const accountingReadProcedure = tenantProcedure.use(
  createRoleGuard(
    ACCOUNTING_READ_ROLES,
    'Only accountants, managers, and administrators can view accounting and financial reports'
  )
);

export const accountantOrAdminReadProcedure = tenantProcedure.use(
  createRoleGuard(
    ['admin', 'accountant'],
    'Only administrators and accountants can view accounting reports'
  )
);

export const taxReadProcedure = tenantProcedure.use(
  createRoleGuard(
    TAX_READ_ROLES,
    'Only authorized staff can view tax rates'
  )
);

/**
 * Blocks `factory_staff` from commercial, sales, supplier, customer, and
 * cash-session endpoints without changing what any other role can access.
 */
export const nonFactoryStaffProcedure = tenantProcedure.use(
  middleware(async ({ ctx, next }) => {
    if (ctx.user?.role === 'factory_staff') {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Factory staff cannot access commercial or financial data',
      });
    }
    return next();
  })
);
