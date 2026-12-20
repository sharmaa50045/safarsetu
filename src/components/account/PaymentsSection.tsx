import { CreditCard, Plus, ShieldCheck, Smartphone, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { SavedPaymentMethodRecord } from '../../types/auth.ts';

export function PaymentsSection() {
  const { showToast } = useTravelStore();
  const [items, setItems] = useState<SavedPaymentMethodRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [methodType, setMethodType] = useState<'upi' | 'card'>('upi');
  const [label, setLabel] = useState('');
  const [upiId, setUpiId] = useState('');
  const [cardBrand, setCardBrand] = useState('Visa');
  const [cardLast4, setCardLast4] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getPaymentMethods();
      setItems(res.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load payment methods.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        methodType === 'upi'
          ? { methodType: 'upi', label: label.trim() || upiId.trim(), upiId: upiId.trim() }
          : {
              methodType: 'card',
              label: label.trim() || `${cardBrand} •••• ${cardLast4}`,
              cardBrand,
              cardLast4: cardLast4.replace(/\D/g, '').slice(-4),
              cardExpiry: cardExpiry.trim(),
            };
      await authApi.addPaymentMethod(payload);
      showToast('Payment method saved securely.');
      setModalOpen(false);
      setLabel('');
      setUpiId('');
      setCardLast4('');
      setCardExpiry('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save payment method.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await authApi.deletePaymentMethod(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Payment method removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove method.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Saved Payment Methods</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Store UPI handles and tokenized card references only—raw card numbers and CVVs are never accepted or stored.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Add Method
        </button>
      </div>

      <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        Safarsetu follows RBI tokenization standards: only card brand, last 4 digits, and expiry are kept for quick reference.
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-10 text-center space-y-2">
          <CreditCard className="h-8 w-8 mx-auto text-slate-400" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">No saved payment methods</div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save a UPI ID or tokenized card nickname to check out faster next time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((pm) => (
            <div key={pm.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {pm.methodType === 'upi' ? <Smartphone className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{pm.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {pm.methodType === 'upi'
                      ? pm.upiId
                      : `${pm.cardBrand} •••• ${pm.cardLast4} · Exp ${pm.cardExpiry}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label={`Remove ${pm.label}`}
                onClick={() => handleDelete(pm.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Save Payment Method</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMethodType('upi')}
                className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                  methodType === 'upi'
                    ? 'border-brand-900 bg-brand-900 text-white dark:border-accent-500 dark:bg-accent-500'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                UPI ID
              </button>
              <button
                type="button"
                onClick={() => setMethodType('card')}
                className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                  methodType === 'card'
                    ? 'border-brand-900 bg-brand-900 text-white dark:border-accent-500 dark:bg-accent-500'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                Card Reference
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Nickname (optional)</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={methodType === 'upi' ? 'Personal GPay' : 'Travel Rewards Card'}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
              />
            </div>

            {methodType === 'upi' ? (
              <div>
                <label className="block text-xs font-medium mb-1">UPI ID</label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@okhdfcbank"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Network</label>
                  <select
                    value={cardBrand}
                    onChange={(e) => setCardBrand(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-xs"
                  >
                    <option value="Visa">Visa</option>
                    <option value="Mastercard">Mastercard</option>
                    <option value="RuPay">RuPay</option>
                    <option value="Amex">Amex</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Last 4 digits</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    inputMode="numeric"
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4242"
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Expiry</label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="09/28"
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Method'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
