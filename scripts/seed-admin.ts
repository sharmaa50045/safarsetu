import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { adminsMap, findAdminByEmail, recordAdminAudit } from '../server/services/adminStore.ts';
import { hashPassword } from '../server/services/security.ts';
import type { AdminRole } from '../src/types/admin.ts';

dotenv.config();

const SEED_ACCOUNTS: { fullName: string; email: string; role: AdminRole; envPasswordKey: string }[] = [
  {
    fullName: 'Safarsetu Super Admin',
    email: process.env.ADMIN_SEED_EMAIL || 'superadmin@safarsetu.local',
    role: 'SUPER_ADMIN',
    envPasswordKey: 'ADMIN_SEED_PASSWORD',
  },
  {
    fullName: 'Operations Lead',
    email: 'operations@safarsetu.local',
    role: 'OPERATIONS',
    envPasswordKey: 'SEED_OPERATIONS_PASSWORD',
  },
  {
    fullName: 'Content Manager',
    email: 'content@safarsetu.local',
    role: 'CONTENT_MANAGER',
    envPasswordKey: 'SEED_CONTENT_PASSWORD',
  },
  {
    fullName: 'Finance Controller',
    email: 'finance@safarsetu.local',
    role: 'FINANCE',
    envPasswordKey: 'SEED_FINANCE_PASSWORD',
  },
  {
    fullName: 'Support Specialist',
    email: 'support@safarsetu.local',
    role: 'SUPPORT_AGENT',
    envPasswordKey: 'SEED_SUPPORT_PASSWORD',
  },
];

async function run() {
  console.log('\nSafarsetu Admin Seed Script');
  console.log('---------------------------');
  for (const acct of SEED_ACCOUNTS) {
    if (findAdminByEmail(acct.email)) {
      console.log(`[SKIP] ${acct.role}: ${acct.email} already exists.`);
      continue;
    }
    const envPw = process.env[acct.envPasswordKey];
    const generated = !envPw;
    const plainPassword = envPw || crypto.randomBytes(12).toString('base64url');
    const passwordHash = await hashPassword(plainPassword);
    const id = `adm_${crypto.randomBytes(6).toString('hex')}`;
    adminsMap.set(id, {
      id,
      fullName: acct.fullName,
      email: acct.email.toLowerCase(),
      passwordHash,
      role: acct.role,
      totpSecretEncrypted: null,
      totpPendingSecretEncrypted: null,
      totpEnabled: false,
      active: true,
      failedLogins: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    });
    recordAdminAudit({
      actorId: 'seed-script',
      actorEmail: 'cli@safarsetu.local',
      actorRole: 'SUPER_ADMIN',
      action: 'ADMIN_SEEDED',
      entityType: 'admin_user',
      entityId: id,
      newValue: { email: acct.email, role: acct.role },
      ip: '127.0.0.1',
    });
    console.log(
      `[CREATED] ${acct.role} | ${acct.email}${
        generated ? ` | one-time password: ${plainPassword}` : ' | (password from env)'
      }`,
    );
  }
  console.log('\nNote: In-memory preview stores reset on server restart.');
  console.log('For persistent preview access, use the first-run setup form at /admin/login.\n');
}

run().catch((err) => {
  console.error('Seed script failed:', err);
  process.exit(1);
});
