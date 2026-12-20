import { AlertTriangle, Tag, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { BookingPricingPaise, CouponRule } from '../../types/booking.ts';
import { formatPaise } from '../../utils/priceEngine.ts';

interface PriceSummaryCardProps {
  pricing: BookingPricingPaise;
  coupons: CouponRule[];
  couponInput: string;
  onCouponInputChange: (val: string) => void;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  redeemWallet: boolean;
  walletBalancePaise: number;
  onToggleWallet: (checked: boolean) => void;
  couponError?: string | null;
  priceChangedAlert?: {
    previousTotalPaise: number;
    currentTotalPaise: number;
    message: string;
  };
  disabled?: boolean;
}

export function PriceSummaryCard({
  pricing,
  coupons,
  couponInput,
  onCouponInputChange,
  onApplyCoupon,
  onRemoveCoupon,
  redeemWallet,
  walletBalancePaise,
  onToggleWallet,
  couponError,
  priceChangedAlert,
  disabled = false,
}: PriceSummaryCardProps) {
  const { currency } = useTravelStore();
  const [showAllCoupons, setShowAllCoupons] = useState(false);

  return (
    <aside className="lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Price summary
        </h2>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Server verified
        </span>
      </div>

      {priceChangedAlert && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-700 p-3 text-xs text-amber-900 dark:text-amber-200 flex gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Fare updated before payment</div>
            <p className="mt-0.5">
              {priceChangedAlert.message} ({formatPaise(priceChangedAlert.previousTotalPaise, currency)} →{' '}
              {formatPaise(priceChangedAlert.currentTotalPaise, currency)})
            </p>
          </div>
        </div>
      )}

      <dl className="space-y-2.5 text-sm tabular-nums">
        <div className="flex justify-between text-slate-700 dark:text-slate-200">
          <dt>Base fare</dt>
          <dd>{formatPaise(pricing.baseFarePaise, currency)}</dd>
        </div>
        {pricing.fareTypeDiscountPaise > 0 && (
          <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
            <dt>Special fare discount</dt>
            <dd>-{formatPaise(pricing.fareTypeDiscountPaise, currency)}</dd>
          </div>
        )}
        {pricing.addOnsPaise > 0 && (
          <div className="flex justify-between text-slate-700 dark:text-slate-200">
            <dt>Add-ons &amp; seats</dt>
            <dd>{formatPaise(pricing.addOnsPaise, currency)}</dd>
          </div>
        )}
        <div className="flex justify-between text-slate-700 dark:text-slate-200">
          <dt>Taxes &amp; GST</dt>
          <dd>{formatPaise(pricing.taxesPaise, currency)}</dd>
        </div>
        <div className="flex justify-between text-slate-700 dark:text-slate-200">
          <dt>Convenience fee</dt>
          <dd>{formatPaise(pricing.convenienceFeePaise, currency)}</dd>
        </div>
        {pricing.couponDiscountPaise > 0 && (
          <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
            <dt>Coupon ({pricing.couponCode})</dt>
            <dd>-{formatPaise(pricing.couponDiscountPaise, currency)}</dd>
          </div>
        )}
        {pricing.walletRedeemedPaise > 0 && (
          <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
            <dt>Wallet / rewards</dt>
            <dd>-{formatPaise(pricing.walletRedeemedPaise, currency)}</dd>
          </div>
        )}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex justify-between items-baseline">
          <dt className="font-display font-bold text-slate-900 dark:text-white">Total payable</dt>
          <dd className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {formatPaise(pricing.totalPayablePaise, currency)}
          </dd>
        </div>
      </dl>

      {/* Wallet toggle */}
      <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
        <div className="flex gap-2">
          <Wallet className="h-4 w-4 text-brand-900 dark:text-sky-300 mt-0.5 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Use Safarsetu wallet / points
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Available: {formatPaise(walletBalancePaise, currency)} (up to 25% of total)
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          disabled={disabled}
          checked={redeemWallet}
          onChange={(e) => onToggleWallet(e.target.checked)}
          className="h-4 w-4 mt-0.5 accent-[#0B3B70]"
        />
      </label>

      {/* Coupon section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Tag className="h-3.5 w-3.5 text-accent-500" />
            Apply coupon
          </span>
          <button
            type="button"
            onClick={() => setShowAllCoupons((s) => !s)}
            className="text-[11px] font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
          >
            {showAllCoupons ? 'Hide offers' : `View ${coupons.length} offers`}
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            disabled={disabled}
            value={couponInput}
            onChange={(e) => onCouponInputChange(e.target.value.toUpperCase())}
            placeholder="SAFARFIRST"
            className="flex-1 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 font-mono text-xs uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
          />
          {pricing.couponCode ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onRemoveCoupon}
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-rose-600 cursor-pointer"
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled || !couponInput.trim()}
              onClick={() => onApplyCoupon(couponInput)}
              className="h-10 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-50 px-3.5 text-xs font-semibold text-white cursor-pointer"
            >
              Apply
            </button>
          )}
        </div>

        {couponError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{couponError}</p>}
        {!couponError && pricing.couponMessage && (
          <p className={`text-[11px] ${pricing.couponCode ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
            {pricing.couponMessage}
          </p>
        )}

        {showAllCoupons && (
          <div className="space-y-2 pt-1">
            {coupons.map((c) => (
              <button
                key={c.code}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onCouponInputChange(c.code);
                  onApplyCoupon(c.code);
                }}
                className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-700 hover:border-brand-700 p-2.5 text-xs transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-brand-900 dark:text-sky-300">{c.code}</span>
                  <span className="text-[10px] text-slate-500">Min {formatPaise(c.minCartPaise, currency)}</span>
                </div>
                <div className="mt-0.5 text-slate-600 dark:text-slate-300">{c.title}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
