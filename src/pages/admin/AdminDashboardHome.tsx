import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  IndianRupee,
  LifeBuoy,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DateRangePicker, type DateRangePreset } from '../../components/admin/DateRangePicker.tsx';
import { StatusBadge } from '../../components/admin/StatusBadge.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { DashboardStatsPayload } from '../../types/admin.ts';

const CHART_COLORS = ['#0F294D', '#EA580C', '#0D9488', '#6366F1', '#D97706'];

function DeltaBadge({ pct }: { pct: number }) {
  const up = pct >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(pct)}%
    </span>
  );
}

export function AdminDashboardHome() {
  const navigate = useNavigate();
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [from, setFrom] = useState(new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DashboardStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getDashboardStats({
        range: preset,
        from: preset === 'custom' ? from : undefined,
        to: preset === 'custom' ? to : undefined,
      });
      setData(res);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [preset, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = data?.kpis;
  const cards = kpis
    ? [
        { label: "Today's Bookings", value: kpis.bookingsToday.value, delta: kpis.bookingsToday.deltaPct, icon: CalendarCheck, fmt: (v: number) => String(v) },
        { label: 'Revenue', value: kpis.revenueInr.value, delta: kpis.revenueInr.deltaPct, icon: IndianRupee, fmt: (v: number) => `₹${v.toLocaleString('en-IN')}` },
        { label: 'Cancellations', value: kpis.cancellations.value, delta: kpis.cancellations.deltaPct, icon: XCircle, fmt: (v: number) => String(v) },
        { label: 'New Users', value: kpis.newUsers.value, delta: kpis.newUsers.deltaPct, icon: Users, fmt: (v: number) => String(v) },
        { label: 'Pending Tickets', value: kpis.pendingTickets.value, delta: kpis.pendingTickets.deltaPct, icon: LifeBuoy, fmt: (v: number) => String(v) },
        { label: 'Conversion Rate', value: kpis.conversionRate.value, delta: kpis.conversionRate.deltaPct, icon: TrendingUp, fmt: (v: number) => `${v}%` },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Operations Overview</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data ? `Comparing ${data.range.from} – ${data.range.to} vs prior period (${data.range.prevFrom} – ${data.range.prevTo})` : 'Live bookings, revenue, and alerts'}
          </p>
        </div>
        <DateRangePicker
          preset={preset}
          from={from}
          to={to}
          onChange={(next) => {
            setPreset(next.preset);
            if (next.from) setFrom(next.from);
            if (next.to) setTo(next.to);
          }}
        />
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {loading || !data
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] animate-pulse" />
            ))
          : cards.map(({ label, value, delta, icon: Icon, fmt }) => (
              <div key={label} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="truncate">{label}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">{fmt(value)}</span>
                  <DeltaBadge pct={delta} />
                </div>
              </div>
            ))}
      </div>

      {/* Alerts bar */}
      {data && data.alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.alerts.map((al) => (
            <button
              key={al.id}
              type="button"
              onClick={() => navigate(`/admin/${al.module}`)}
              className={`text-left rounded-xl border p-3.5 flex items-start gap-2.5 cursor-pointer transition-colors ${
                al.severity === 'critical'
                  ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/20'
                  : al.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/20'
                    : 'border-blue-200 bg-blue-50/70 dark:border-blue-900/60 dark:bg-blue-950/20'
              }`}
            >
              <AlertCircle className={`h-4 w-4 mt-0.5 shrink-0 ${al.severity === 'critical' ? 'text-rose-600' : al.severity === 'warning' ? 'text-amber-600' : 'text-blue-600'}`} />
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{al.title}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{al.detail}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Charts Row 1 */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Revenue Over Time (vs Previous Period)</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.revenueSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: unknown) => `₹${Number(val).toLocaleString('en-IN')}`} />
                  <Area type="monotone" dataKey="revenueInr" name="Current" stroke="#0F294D" fill="#0F294D" fillOpacity={0.14} strokeWidth={2} />
                  <Area type="monotone" dataKey="prevRevenueInr" name="Previous" stroke="#EA580C" fill="#EA580C" fillOpacity={0.06} strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Bookings by Type</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.bookingsByType} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                    {data.charts.bookingsByType.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Charts Row 2 */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">Top Flight Routes</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.topRoutes} layout="vertical">
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="route" width={72} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="bookings" fill="#0F294D" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">Top Destinations (₹)</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.topDestinations}>
                  <XAxis dataKey="destination" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="revenueInr" fill="#0D9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">Payment Method Split</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.paymentSplit} dataKey="value" nameKey="method" innerRadius={32} outerRadius={60}>
                    {data.charts.paymentSplit.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[(idx + 1) % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">Booking Status Funnel</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.statusFunnel} layout="vertical">
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="stage" width={92} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#EA580C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent Bookings */}
      {data && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Bookings</h2>
            <button type="button" onClick={() => navigate('/admin/bookings')} className="text-xs font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer">
              Manage all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0C1628] text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2">PNR</th>
                  <th className="px-4 py-2">Item</th>
                  <th className="px-4 py-2">Customer</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.recentBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">{b.pnr}</td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">{b.title}</td>
                    <td className="px-4 py-2.5 text-slate-500">{b.customer}</td>
                    <td className="px-4 py-2.5 capitalize">{b.type}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={b.status} /></td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">₹{b.amountInr.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
