import { Download, FileText, Plus, Save, ShieldCheck, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DataTable } from '../../../components/admin/DataTable.tsx';
import { DateRangePicker, type DateRangePreset } from '../../../components/admin/DateRangePicker.tsx';
import { FormBuilder } from '../../../components/admin/FormBuilder.tsx';
import { StatusBadge } from '../../../components/admin/StatusBadge.tsx';
import { adminApi } from '../../../services/adminApi.ts';
import { useAdminStore } from '../../../store/useAdminStore.ts';
import type {
  AdminAuditEntry,
  AdminRole,
  SafeAdminUser,
  ScheduledReportConfig,
  SiteSettings,
} from '../../../types/admin.ts';
import { ADMIN_ROLES, ROLE_LABELS, hasAdminPermission } from '../../../utils/adminPermissions.ts';

const REPORT_TYPES = [
  { id: 'sales', label: 'Sales' },
  { id: 'gst', label: 'GST / Tax' },
  { id: 'cancellations', label: 'Cancellations' },
  { id: 'agents', label: 'Agent Performance' },
  { id: 'coupons', label: 'Coupon Usage' },
] as const;

export function ReportsModule() {
  const { showAdminToast } = useAdminStore();
  const [reportType, setReportType] = useState<string>('sales');
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledReportConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getReport(reportType, preset === 'custom' ? from : undefined, preset === 'custom' ? to : undefined);
      setHeaders(res.headers);
      setRows(res.rows);
      setScheduled(res.scheduled);
    } finally {
      setLoading(false);
    }
  }, [reportType, preset, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const tableRows: (Record<string, unknown> & { id: string })[] = rows.map((r, i) => ({ ...r, id: String(i) }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Reports & Exports</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Generate sales, GST, cancellation, agent, and coupon reports in CSV or PDF.</p>
        </div>
        <DateRangePicker
          preset={preset}
          from={from}
          to={to}
          onChange={(next) => {
            setPreset(next.preset);
            if (next.from !== undefined) setFrom(next.from);
            if (next.to !== undefined) setTo(next.to);
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] p-0.5 text-xs">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.id}
              type="button"
              onClick={() => setReportType(rt.id)}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                reportType === rt.id ? 'bg-brand-900 text-white dark:bg-accent-500' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <a
            href={adminApi.getReportDownloadUrl(reportType, 'csv', preset === 'custom' ? from : undefined, preset === 'custom' ? to : undefined)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href={adminApi.getReportDownloadUrl(reportType, 'pdf', preset === 'custom' ? from : undefined, preset === 'custom' ? to : undefined)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5" /> PDF
          </a>
          <button
            type="button"
            onClick={() => setScheduleOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Schedule Email
          </button>
        </div>
      </div>

      <DataTable<Record<string, unknown> & { id: string }>
        rows={tableRows}
        loading={loading}
        emptyTitle="No report rows"
        emptySubtitle="Try widening the date range or selecting another report type."
        columns={headers.map((h) => ({
          key: h,
          label: h.replace(/([A-Z])/g, ' $1').trim(),
          render: (r) => <span className="tabular-nums text-xs">{String(r[h] ?? '—')}</span>,
        }))}
      />

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Scheduled Report Deliveries ({scheduled.length})</h2>
        {scheduled.length === 0 ? (
          <p className="text-xs text-slate-500">No recurring schedules configured yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {scheduled.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between py-2 gap-2">
                <div>
                  <span className="font-semibold uppercase">{s.reportType}</span> · {s.frequency} ({s.format.toUpperCase()})
                </div>
                <div className="text-slate-500">{s.recipients}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <FormBuilder
        open={scheduleOpen}
        title="Schedule Recurring Report"
        fields={[
          {
            name: 'reportType',
            label: 'Report Type',
            type: 'select',
            defaultValue: reportType,
            options: REPORT_TYPES.map((r) => ({ value: r.id, label: r.label })),
          },
          {
            name: 'frequency',
            label: 'Frequency',
            type: 'select',
            defaultValue: 'weekly',
            options: [
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
            ],
          },
          {
            name: 'format',
            label: 'Format',
            type: 'select',
            defaultValue: 'csv',
            options: [
              { value: 'csv', label: 'CSV' },
              { value: 'pdf', label: 'PDF' },
            ],
          },
          { name: 'recipients', label: 'Recipient Emails (comma-separated)', type: 'text', required: true, placeholder: 'finance@safarsetu.example' },
        ]}
        onSubmit={async (vals) => {
          await adminApi.createReportSchedule(vals as { reportType: string; frequency: string; recipients: string; format: string });
          setScheduleOpen(false);
          showAdminToast('Report schedule saved.');
          await load();
        }}
        onClose={() => setScheduleOpen(false)}
      />
    </div>
  );
}

export function SettingsModule() {
  const { admin, setAdmin, showAdminToast } = useAdminStore();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [team, setTeam] = useState<SafeAdminUser[]>([]);
  const [memberOpen, setMemberOpen] = useState(false);

  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  const canManageTeam = admin ? hasAdminPermission(admin.role, 'admin_users:write') : false;

  const load = useCallback(async () => {
    const res = await adminApi.getSettings();
    setSettings(res.settings);
    if (canManageTeam) {
      const t = await adminApi.getTeam();
      setTeam(t.items);
    }
  }, [canManageTeam]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!settings) {
    return <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Settings, Security & Team</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Configure taxes, gateways, maintenance mode, 2FA TOTP, and role-based team access.</p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await adminApi.saveSettings(settings);
          setSettings(res.settings);
          showAdminToast('Site settings saved and synced.');
        }}
        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-4"
      >
        <h2 className="text-sm font-bold">General, Taxes & Providers</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Site Name</label>
            <input value={settings.siteName} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3" />
          </div>
          <div>
            <label className="block font-medium mb-1">Flight GST (%)</label>
            <input type="number" value={settings.gstFlightPercent} onChange={(e) => setSettings({ ...settings, gstFlightPercent: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Hotel GST (%)</label>
            <input type="number" value={settings.gstHotelPercent} onChange={(e) => setSettings({ ...settings, gstHotelPercent: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Convenience Fee (Flight INR)</label>
            <input type="number" value={settings.convenienceFeeFlightInr} onChange={(e) => setSettings({ ...settings, convenienceFeeFlightInr: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Early Cancellation Fee (%)</label>
            <input type="number" value={settings.cancellationEarlyFeePercent} onChange={(e) => setSettings({ ...settings, cancellationEarlyFeePercent: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Late Cancellation Fee (%)</label>
            <input type="number" value={settings.cancellationLateFeePercent} onChange={(e) => setSettings({ ...settings, cancellationLateFeePercent: Number(e.target.value) })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Payment Gateway</label>
            <select value={settings.paymentGateway} onChange={(e) => setSettings({ ...settings, paymentGateway: e.target.value as SiteSettings['paymentGateway'] })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5">
              <option value="mock">Mock Sandbox</option>
              <option value="razorpay">Razorpay</option>
              <option value="cashfree">Cashfree</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Email Provider (SMTP)</label>
            <select value={settings.emailProvider} onChange={(e) => setSettings({ ...settings, emailProvider: e.target.value as SiteSettings['emailProvider'] })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5">
              <option value="mock">Mock Logger</option>
              <option value="smtp">Custom SMTP</option>
              <option value="ses">Amazon SES</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">SMS Provider</label>
            <select value={settings.smsProvider} onChange={(e) => setSettings({ ...settings, smsProvider: e.target.value as SiteSettings['smsProvider'] })} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5">
              <option value="mock">Mock Logger</option>
              <option value="msg91">MSG91</option>
              <option value="twilio">Twilio</option>
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-2">
          <label className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
              className="rounded border-amber-400"
            />
            Enable Public Maintenance Mode (keeps /admin accessible)
          </label>
          <input
            value={settings.maintenanceMessage}
            onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
            placeholder="Message shown to visitors during maintenance..."
            className="w-full h-9 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-[#101D35] px-3 text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-5 py-2 text-xs font-semibold cursor-pointer">
            <Save className="h-3.5 w-3.5" /> Save Settings
          </button>
        </div>
      </form>

      {/* 2FA TOTP Card */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-brand-700 dark:text-accent-400" />
            <h2 className="text-sm font-bold">Two-Factor Authentication (TOTP)</h2>
          </div>
          <StatusBadge status={admin?.twoFactorEnabled ? 'ACTIVE' : 'DISABLED'} label={admin?.twoFactorEnabled ? 'Enabled' : 'Disabled'} />
        </div>
        {!admin?.twoFactorEnabled ? (
          qrUrl ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <img src={qrUrl} alt="2FA QR Code" className="h-36 w-36 rounded-lg border border-slate-200 p-1 bg-white" />
              <div className="space-y-2 text-xs">
                <p className="text-slate-600 dark:text-slate-300">Scan with Google Authenticator, Authy, or 1Password, or enter secret:</p>
                <div className="font-mono text-[11px] bg-slate-100 dark:bg-slate-800 rounded px-2.5 py-1 inline-block select-all">{secret}</div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="h-9 w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await adminApi.enable2FA(totpCode.trim());
                      setAdmin(res.admin);
                      setQrUrl(null);
                      setTotpCode('');
                      showAdminToast('2FA enabled on your admin account.');
                    }}
                    className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Verify & Enable
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const res = await adminApi.setup2FA();
                setQrUrl(res.qrDataUrl);
                setSecret(res.secret);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Set up Authenticator App
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={async () => {
              const res = await adminApi.disable2FA();
              setAdmin(res.admin);
              showAdminToast('2FA disabled.');
            }}
            className="rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Disable 2FA
          </button>
        )}
      </div>

      {/* Team & Roles (SUPER_ADMIN) */}
      {canManageTeam && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Admin Team & Roles</h2>
            <button
              type="button"
              onClick={() => setMemberOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add Team Member
            </button>
          </div>
          <DataTable
            rows={team}
            columns={[
              { key: 'name', label: 'Member', render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.fullName}</div><div className="text-[11px] text-slate-500">{r.email}</div></div> },
              { key: 'role', label: 'Role', render: (r) => <StatusBadge status={r.role} label={ROLE_LABELS[r.role]} /> },
              { key: '2fa', label: '2FA', render: (r) => <StatusBadge status={r.twoFactorEnabled ? 'ACTIVE' : 'DISABLED'} label={r.twoFactorEnabled ? 'On' : 'Off'} /> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'DISABLED'} /> },
              {
                key: 'actions',
                label: 'Toggle',
                align: 'right',
                render: (r) =>
                  r.id !== admin?.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.updateTeamMember(r.id, { active: !r.active });
                        showAdminToast(`Updated access for ${r.email}`);
                        await load();
                      }}
                      className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {r.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">You</span>
                  ),
              },
            ]}
          />
          <FormBuilder
            open={memberOpen}
            title="Create Admin Team Member"
            fields={[
              { name: 'fullName', label: 'Full Name', type: 'text', required: true },
              { name: 'email', label: 'Work Email', type: 'email', required: true },
              {
                name: 'role',
                label: 'Role',
                type: 'select',
                defaultValue: 'SUPPORT_AGENT',
                options: ADMIN_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
              },
              { name: 'password', label: 'Temporary Password (min 10 chars)', type: 'password', required: true },
            ]}
            onSubmit={async (vals) => {
              await adminApi.createTeamMember({
                fullName: String(vals.fullName),
                email: String(vals.email),
                role: vals.role as AdminRole,
                password: String(vals.password),
              });
              setMemberOpen(false);
              showAdminToast('Team member created.');
              await load();
            }}
            onClose={() => setMemberOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export function AuditLogModule() {
  const [rows, setRows] = useState<AdminAuditEntry[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [diffEntry, setDiffEntry] = useState<AdminAuditEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getAuditLogs(q, page);
      setRows(res.items);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Audit Log</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Immutable record of admin actions showing actor, IP, and before/after diffs.</p>
      </div>

      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={(val) => {
          setQ(val);
          setPage(1);
        }}
        searchPlaceholder="Filter actor, action, entity..."
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        exportFilename="safarsetu-audit-log"
        columns={[
          { key: 'time', label: 'Timestamp', csvValue: (r) => r.createdAt, render: (r) => <span className="font-mono text-[11px] whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</span> },
          {
            key: 'actor',
            label: 'Actor',
            csvValue: (r) => `${r.actorEmail} (${r.actorRole})`,
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.actorEmail}</div>
                <div className="text-[11px] text-slate-500">{r.actorRole}</div>
              </div>
            ),
          },
          { key: 'action', label: 'Action', csvValue: (r) => r.action, render: (r) => <StatusBadge status={r.action} /> },
          { key: 'entity', label: 'Entity', csvValue: (r) => `${r.entityType}:${r.entityId}`, render: (r) => <span className="font-mono text-[11px]">{r.entityType}:{r.entityId}</span> },
          { key: 'ip', label: 'IP', csvValue: (r) => r.ip, render: (r) => <span className="font-mono text-[11px] text-slate-500">{r.ip}</span> },
          {
            key: 'diff',
            label: 'Diff',
            align: 'right',
            render: (r) =>
              r.oldValue || r.newValue ? (
                <button type="button" onClick={() => setDiffEntry(r)} className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold cursor-pointer">
                  Inspect
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">—</span>
              ),
          },
        ]}
      />

      {diffEntry && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" onClick={() => setDiffEntry(null)}>
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{diffEntry.action} — {diffEntry.entityType}:{diffEntry.entityId}</h3>
              <button type="button" onClick={() => setDiffEntry(null)} className="text-xs font-semibold text-slate-500 cursor-pointer">Close</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
              <div className="rounded-lg bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 p-3 overflow-x-auto">
                <div className="font-sans font-bold text-rose-700 dark:text-rose-300 mb-1">Old Value</div>
                <pre>{JSON.stringify(diffEntry.oldValue ?? null, null, 2)}</pre>
              </div>
              <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 p-3 overflow-x-auto">
                <div className="font-sans font-bold text-emerald-700 dark:text-emerald-300 mb-1">New Value</div>
                <pre>{JSON.stringify(diffEntry.newValue ?? null, null, 2)}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
