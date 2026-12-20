import { ArrowDownLeft, ArrowUpRight, Copy, Gift, Plus, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { useAuthStore } from '../../store/useAuthStore.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { WalletTransactionRecord } from '../../types/auth.ts';
import { formatPaise } from '../../utils/priceEngine.ts';

const PRESET_AMOUNTS = [500, 1000, 2500, 5000];

export function WalletSection() {
  const { user, setUser } = useAuthStore();
  const { currency, showToast } = useTravelStore();

  const [balancePaise, setBalancePaise] = useState(user?.walletBalancePaise ?? 0);
  const [rewardPoints, setRewardPoints] = useState(user?.rewardPoints ?? 0);
  const [referralCode, setReferralCode] = useState(user?.referralCode ?? '');
  const [txns, setTxns] = useState<WalletTransactionRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [topUpAmount, setTopUpAmount] = useState('1000');
  const [toppingUp, setToppingUp] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getWallet(page, 8);
      setBalancePaise(res.balancePaise);
      setRewardPoints(res.rewardPoints);
      setReferralCode(res.referralCode);
      setTxns(res.items);
      setTotalPages(Math.max(1, res.totalPages));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load wallet.');
    } finally {
      setLoading(false);
    }
  }, [page, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      showToast(`Referral code ${referralCode} copied.`);
    } catch {
      showToast(`Referral code: ${referralCode}`);
    }
  };

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(topUpAmount);
    if (!Number.isFinite(amount) || amount < 100 || amount > 25000) {
      showToast('Enter an amount between ₹100 and ₹25,000.');
      return;
    }
    setToppingUp(true);
    try {
      const res = await authApi.topUpWallet(amount);
      setBalancePaise(res.balancePaise);
      setRewardPoints(res.rewardPoints);
      if (user) setUser({ ...user, walletBalancePaise: res.balancePaise, rewardPoints: res.rewardPoints });
      showToast(res.message || `Added ₹${amount} to your wallet.`);
      setPage(1);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Top-up failed.');
    } finally {
      setToppingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Wallet &amp; Rewards</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Track instant refunds, Safarsetu reward points, and referral bonuses in one ledger.
        </p>
      </div>

      {/* Balance KPI row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Wallet className="h-4 w-4 text-brand-700 dark:text-brand-300" /> Wallet Balance
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatPaise(balancePaise, currency)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Usable at checkout on flights, hotels &amp; holidays.</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Gift className="h-4 w-4 text-accent-500" /> Reward Points
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {rewardPoints.toLocaleString('en-IN')} pts
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Earn 2 pts per ₹100 spent · 1 pt = ₹1 value.</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Your Referral Code</div>
            <div className="mt-2 flex items-center gap-2">
              <span className="font-mono text-lg font-bold text-slate-900 dark:text-white tracking-wide">
                {referralCode || 'SAFAR'}
              </span>
              <button
                type="button"
                onClick={handleCopyReferral}
                aria-label="Copy referral code"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Share with friends—both earn 250 bonus points on their first trip.
          </p>
        </div>
      </div>

      {/* Add money (mock demo top-up) */}
      <form onSubmit={handleTopUp} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Money (Preview Top-Up)</h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Min ₹100 · Max ₹25,000 per transaction</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setTopUpAmount(String(amt))}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums cursor-pointer ${
                Number(topUpAmount) === amt
                  ? 'border-brand-900 bg-brand-900 text-white dark:border-accent-500 dark:bg-accent-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              +₹{amt.toLocaleString('en-IN')}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <input
            type="number"
            min={100}
            max={25000}
            value={topUpAmount}
            onChange={(e) => setTopUpAmount(e.target.value)}
            className="h-10 w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono tabular-nums"
          />
          <button
            type="submit"
            disabled={toppingUp}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> {toppingUp ? 'Adding...' : 'Add to Wallet'}
          </button>
        </div>
      </form>

      {/* Transaction Ledger */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Transaction History</h3>
        </div>
        {loading ? (
          <div className="p-5 text-xs text-slate-500">Loading transactions...</div>
        ) : txns.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No wallet transactions yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {txns.map((tx) => {
              const isCredit = tx.txType === 'credit';
              return (
                <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isCredit
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                      }`}
                    >
                      {isCredit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{tx.description}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {new Date(tx.createdAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {tx.amountPaise > 0 && (
                      <div className={`text-xs font-semibold tabular-nums ${isCredit ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {isCredit ? '+' : '-'}{formatPaise(tx.amountPaise, currency)}
                      </div>
                    )}
                    {tx.pointsDelta !== 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {tx.pointsDelta > 0 ? '+' : ''}{tx.pointsDelta} pts
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 tabular-nums">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
