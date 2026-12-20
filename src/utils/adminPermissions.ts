import type { AdminPermission, AdminRole } from '../types/admin.ts';

export const ADMIN_ROLES: AdminRole[] = [
  'SUPER_ADMIN',
  'OPERATIONS',
  'CONTENT_MANAGER',
  'FINANCE',
  'SUPPORT_AGENT',
];

export const ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  OPERATIONS: 'Operations',
  CONTENT_MANAGER: 'Content Manager',
  FINANCE: 'Finance',
  SUPPORT_AGENT: 'Support Agent',
};

export const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  SUPER_ADMIN: [
    'dashboard:view',
    'flights:read',
    'flights:write',
    'hotels:read',
    'hotels:write',
    'packages:read',
    'packages:write',
    'bookings:read',
    'bookings:write',
    'finance:read',
    'finance:write',
    'users:read',
    'users:write',
    'offers:read',
    'offers:write',
    'cms:read',
    'cms:write',
    'reviews:read',
    'reviews:write',
    'support:read',
    'support:write',
    'notifications:read',
    'notifications:write',
    'reports:read',
    'settings:read',
    'settings:write',
    'audit:read',
    'admin_users:write',
  ],
  OPERATIONS: [
    'dashboard:view',
    'flights:read',
    'flights:write',
    'hotels:read',
    'hotels:write',
    'packages:read',
    'packages:write',
    'bookings:read',
    'bookings:write',
    'reports:read',
  ],
  CONTENT_MANAGER: [
    'dashboard:view',
    'packages:read',
    'packages:write',
    'offers:read',
    'offers:write',
    'cms:read',
    'cms:write',
    'reviews:read',
    'reviews:write',
    'notifications:read',
    'notifications:write',
  ],
  FINANCE: [
    'dashboard:view',
    'bookings:read',
    'finance:read',
    'finance:write',
    'offers:read',
    'reports:read',
    'audit:read',
  ],
  SUPPORT_AGENT: [
    'dashboard:view',
    'bookings:read',
    'bookings:write',
    'users:read',
    'reviews:read',
    'reviews:write',
    'support:read',
    'support:write',
    'notifications:read',
  ],
};

export function getPermissionsForRole(role: AdminRole): AdminPermission[] {
  return ROLE_PERMISSIONS[role] || [];
}

export function hasAdminPermission(
  role: AdminRole,
  permission: AdminPermission,
): boolean {
  if (role === 'SUPER_ADMIN') return true;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function hasAnyAdminPermission(
  role: AdminRole,
  permissions: AdminPermission[],
): boolean {
  return permissions.some((p) => hasAdminPermission(role, p));
}
