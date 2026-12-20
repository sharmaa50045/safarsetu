import { Check, RefreshCcw, Send, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/admin/ConfirmDialog.tsx';
import { DataTable } from '../../../components/admin/DataTable.tsx';
import { StatusBadge } from '../../../components/admin/StatusBadge.tsx';
import { adminApi } from '../../../services/adminApi.ts';
import { useAdminStore } from '../../../store/useAdminStore.ts';
import type { RefundQueueItem } from '../../../types/admin.ts';
import type { BookingRecord } from '../../../types/booking.ts';
import { hasAdminPermission } from '../../../utils/adminPermissions.ts';

export function BookingsModule() {
  const { admin, showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BookingRecord | null>(null);
  const [newStatus, setNewStatus] = useState('CONFIRMED');
  const [reason, setReason] = useState('');
  const [refundInr, setRefundInr] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<BookingRecord | null>(null);

  const canFinance = admin ? hasAdminPermission(admin.role, 'finance:write') : false;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getBookings({ q, status: statusFilter, type: typeFilter, page: 1 });
      setRows(res.items);
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, typeFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Bookings Management</h1>
        <p className="text-xs text-slate-500">Inspect booking timelines, manually update statuses with mandatory reason, resend tickets, or trigger refunds.</p>
      </div>

      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={setQ}
        searchPlaceholder="Search PNR, ID, email..."
        exportFilename="safarsetu-bookings"
        filterSlot={
          <div className="flex items-center gap-2">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-xs">
              <option value="all">All statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING">Pending</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="REFUNDED">Refunded</option>
              <option value="FAILED">Failed</option>
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-xs">
              <option value="all">All types</option>
              <option value="flight">Flights</option>
              <option value="hotel">Hotels</option>
              <option value="package">Packages</option>
            </select>
          </div>
        }
        columns={[
          { key: 'pnr', label: 'PNR / ID', csvValue: (r) => r.pnr, render: (r) => <div><div className="font-mono font-semibold text-slate-900 dark:text-white">{r.pnr}</div><div className="font-mono text-[10px] text-slate-500">{r.id}</div></div> },
          { key: 'item', label: 'Itinerary', csvValue: (r) => r.snapshot.title, render: (r) => <div><div className="font-medium">{r.snapshot.title}</div><div className="text-[11px] text-slate-500">{r.contact.email}</div></div> },
          { key: 'type', label: 'Type', csvValue: (r) => r.type, render: (r) => <span className="capitalize">{r.type}</span> },
          { key: 'status', label: 'Status', csvValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
          { key: 'total', label: 'Amount', align: 'right', csvValue: (r) => r.pricing.totalPayablePaise / 100, render: (r) => <span className="font-mono font-semibold">₹{(r.pricing.totalPayablePaise / 100).toLocaleString('en-IN')}</span> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-2">
                <button type="button" onClick={() => { setSelected(r); setNewStatus(r.status); setRefundInr(String(Math.round(r.pricing.totalPayablePaise / 100))); }} className="text-[11px] font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer">
                  Inspect
                </button>
                <button type="button" onClick={() => setDeleteTarget(r)} className="text-[11px] text-rose-500 hover:underline cursor-pointer">
                  Archive
                </button>
              </div>
            ),
          },
        ]}
      />

      {selected && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{selected.pnr} — {selected.snapshot.title}</h3>
                <p className="text-xs text-slate-500">{selected.contact.email} · Travel {selected.snapshot.travelDate}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">Timeline</div>
              <div>Created: <span className="font-mono">{new Date(selected.createdAt).toLocaleString('en-IN')}</span></div>
              {selected.payment && <div>Payment ({selected.payment.method.toUpperCase()}): <StatusBadge status={selected.payment.status} /></div>}
              <div>Current Booking Status: <StatusBadge status={selected.status} /></div>
              {selected.cancellation && <div>Refunded: <span className="font-mono">₹{(selected.cancellation.refundAmountPaise / 100).toLocaleString('en-IN')}</span> ({selected.cancellation.reason})</div>}
            </div>

            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="text-xs font-semibold">Manual Status Override</div>
              <div className="flex gap-2">
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs">
                  <option value="PENDING">PENDING</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="CANCELLED">CANCELLED</option>
                  <option value="FAILED">FAILED</option>
                </select>
                <input type="text" placeholder="Mandatory reason..." value={reason} onChange={(e) => setReason(e.target.value)} className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await adminApi.updateBookingStatus(selected.id, newStatus, reason);
                      showAdminToast(`Updated ${selected.pnr} to ${newStatus}.`);
                      setReason('');
                      setSelected(null);
                      load();
                    } catch (err) {
                      showAdminToast(err instanceof Error ? err.message : 'Status update failed.');
                    }
                  }}
                  className="h-9 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3 text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
              <button
                type="button"
                onClick={async () => {
                  const res = await adminApi.resendTicket(selected.id);
                  showAdminToast(res.message);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Resend E-Ticket
              </button>

              {canFinance && (
                <div className="flex items-center gap-2">
                  <input type="number" value={refundInr} onChange={(e) => setRefundInr(e.target.value)} className="h-8 w-24 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs font-mono" />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.refundBooking(selected.id, Math.round(Number(refundInr) * 100), 'Manual finance refund');
                        showAdminToast(`Refund initiated for ${selected.pnr}.`);
                        setSelected(null);
                        load();
                      } catch (err) {
                        showAdminToast(err instanceof Error ? err.message : 'Refund failed.');
                      }
                    }}
                    className="h-8 rounded-lg bg-indigo-600 text-white px-3 text-xs font-semibold cursor-pointer"
                  >
                    Issue Refund
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Archive booking?"
        description={`Soft-delete booking ${deleteTarget?.pnr}. Financial records remain auditable.`}
        destructive
        confirmLabel="Archive"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await adminApi.deleteBooking(deleteTarget.id);
          setDeleteTarget(null);
          showAdminToast('Booking archived.');
          load();
        }}
      />
    </div>
  );
}

export function PaymentsModule() {
  const { showAdminToast } = useAdminStore();
  const [txns, setTxns] = useState<{ id: string; pnr: string; customerEmail: string; method: string; amountPaise: number; status: string; reference: string; createdAt: string }[]>([]);
  const [queue, setQueue] = useState<RefundQueueItem[]>([]);
  const [recon, setRecon] = useState<{ grossPaise: number; refundedPaise: number; gatewayFeeEstimatePaise: number; netSettlementPaise: number; failedCount: number } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getPayments();
      setTxns(res.transactions);
      setQueue(res.refundQueue);
      setRecon(res.reconciliation);
    } catch (err) {
      showAdminToast(err instanceof Error ? err.message : 'Access denied or failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, [showAdminToast]);

  useEffect(() => { load(); }, [load]);

  const decide = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await adminApi.decideRefund(id, decision, `Processed via queue (${decision})`);
      showAdminToast(`Refund request ${decision.toLowerCase()}.`);
      load();
    } catch (err) {
      showAdminToast(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Payments &amp; Refunds</h1>
          <p className="text-xs text-slate-500">Reconciliation ledger, settlement totals, and refund approval queue.</p>
        </div>
        <button type="button" onClick={load} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold cursor-pointer">
          <RefreshCcw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {recon && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Gross Captured', val: `₹${Math.round(recon.grossPaise / 100).toLocaleString('en-IN')}` },
            { label: 'Refunds Approved', val: `₹${Math.round(recon.refundedPaise / 100).toLocaleString('en-IN')}` },
            { label: 'Est. Gateway Fee (1.8%)', val: `₹${Math.round(recon.gatewayFeeEstimatePaise / 100).toLocaleString('en-IN')}` },
            { label: 'Net Settlement', val: `₹${Math.round(recon.netSettlementPaise / 100).toLocaleString('en-IN')}` },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
              <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* Refund Approval Queue */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-white">
          Refund Approval Queue
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {queue.map((r) => (
            <div key={r.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{r.pnr}</span>
                  <span className="font-medium">{r.customerName}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-slate-500 mt-0.5">{r.reason} · ₹{(r.amountPaise / 100).toLocaleString('en-IN')}</p>
              </div>
              {r.status === 'PENDING' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => decide(r.id, 'APPROVED')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-semibold cursor-pointer">
                    <Check className="h-3 w-3" /> Approve
                  </button>
                  <button type="button" onClick={() => decide(r.id, 'REJECTED')} className="rounded-lg border border-rose-200 text-rose-600 px-3 py-1.5 text-[11px] font-semibold cursor-pointer">
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <DataTable
        rows={txns}
        loading={loading}
        exportFilename="safarsetu-payments"
        columns={[
          { key: 'ref', label: 'Reference', csvValue: (r) => r.reference, render: (r) => <span className="font-mono font-semibold">{r.reference}</span> },
          { key: 'pnr', label: 'PNR', csvValue: (r) => r.pnr, render: (r) => <span className="font-mono">{r.pnr}</span> },
          { key: 'email', label: 'Customer', csvValue: (r) => r.customerEmail, render: (r) => r.customerEmail },
          { key: 'method', label: 'Method', csvValue: (r) => r.method, render: (r) => <span className="uppercase font-mono">{r.method}</span> },
          { key: 'status', label: 'Status', csvValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
          { key: 'amount', label: 'Amount', align: 'right', csvValue: (r) => r.amountPaise / 100, render: (r) => <span className="font-mono font-semibold">₹{(r.amountPaise / 100).toLocaleString('en-IN')}</span> },
        ]}
      />
    </div>
  );
}

export function UsersModule() {
  const { showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<{ id: string; fullName: string; email: string; walletBalancePaise: number; blocked: boolean; bookingsCount: number }[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [walletTarget, setWalletTarget] = useState<{ id: string; fullName: string } | null>(null);
  const [walletAmount, setWalletAmount] = useState('250');
  const [walletReason, setWalletReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getUsers(q, 1);
      setRows(res.items);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Registered Customers</h1>
        <p className="text-xs text-slate-500">Manage customer status, inspect trip counts, and perform audited wallet adjustments.</p>
      </div>
      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={setQ}
        emptyTitle="No customer accounts yet"
        emptySubtitle="Users who register on the storefront will appear here."
        exportFilename="safarsetu-users"
        columns={[
          { key: 'name', label: 'Customer', csvValue: (r) => r.fullName, render: (r) => <div><div className="font-semibold">{r.fullName}</div><div className="text-[11px] text-slate-500">{r.email}</div></div> },
          { key: 'trips', label: 'Bookings', align: 'right', csvValue: (r) => r.bookingsCount, render: (r) => <span className="font-mono">{r.bookingsCount}</span> },
          { key: 'wallet', label: 'Wallet', align: 'right', csvValue: (r) => r.walletBalancePaise / 100, render: (r) => <span className="font-mono font-semibold">₹{(r.walletBalancePaise / 100).toLocaleString('en-IN')}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.blocked ? 'BLOCKED' : 'ACTIVE'} /> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-2">
                <button type="button" onClick={() => setWalletTarget({ id: r.id, fullName: r.fullName })} className="text-[11px] font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer">
                  Adjust Wallet
                </button>
                <button type="button" onClick={async () => { await adminApi.toggleBlockUser(r.id); showAdminToast('User status updated.'); load(); }} className="text-[11px] text-rose-600 hover:underline cursor-pointer">
                  {r.blocked ? 'Unblock' : 'Block'}
                </button>
              </div>
            ),
          },
        ]}
      />

      {walletTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Adjust Wallet — {walletTarget.fullName}</h3>
            <input type="number" value={walletAmount} onChange={(e) => setWalletAmount(e.target.value)} placeholder="Amount in INR (+ or -)" className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-sm font-mono" />
            <input type="text" required value={walletReason} onChange={(e) => setWalletReason(e.target.value)} placeholder="Mandatory reason (logged in audit)" className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWalletTarget(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold cursor-pointer">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.adjustUserWallet(walletTarget.id, Number(walletAmount), walletReason);
                    showAdminToast('Wallet adjusted and audited.');
                    setWalletTarget(null);
                    setWalletReason('');
                    load();
                  } catch (err) {
                    showAdminToast(err instanceof Error ? err.message : 'Adjustment failed.');
                  }
                }}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
