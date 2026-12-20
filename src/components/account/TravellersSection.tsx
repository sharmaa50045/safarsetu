import { Lock, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { SavedTravellerRecord } from '../../types/auth.ts';

interface TravellerFormState {
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  nationality: string;
  passportNumber: string;
  passportExpiry: string;
  mealPreference: string;
}

const EMPTY_FORM: TravellerFormState = {
  title: 'Mr',
  firstName: '',
  lastName: '',
  gender: 'male',
  dateOfBirth: '1994-01-15',
  nationality: 'Indian',
  passportNumber: '',
  passportExpiry: '',
  mealPreference: 'No preference',
};

export function TravellersSection() {
  const { showToast } = useTravelStore();
  const [items, setItems] = useState<SavedTravellerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TravellerFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getTravellers();
      setItems(res.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load saved travellers.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (t: SavedTravellerRecord) => {
    setEditingId(t.id);
    setForm({
      title: t.title,
      firstName: t.firstName,
      lastName: t.lastName,
      gender: t.gender,
      dateOfBirth: t.dateOfBirth,
      nationality: t.nationality,
      passportNumber: '', // Never pre-fill decrypted value; enter only to replace
      passportExpiry: t.passportExpiry || '',
      mealPreference: t.mealPreference || 'No preference',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: form.title,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        nationality: form.nationality.trim() || 'Indian',
        passportExpiry: form.passportExpiry || undefined,
        mealPreference: form.mealPreference,
      };
      if (form.passportNumber.trim()) {
        payload.passportNumber = form.passportNumber.trim().toUpperCase();
      }
      if (editingId) {
        await authApi.updateTraveller(editingId, payload);
        showToast('Traveller updated.');
      } else {
        await authApi.createTraveller(payload);
        showToast('Traveller saved for faster checkout.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save traveller.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await authApi.deleteTraveller(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Traveller removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Saved Travellers</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Autofill co-traveller details during checkout. Passport numbers are encrypted at rest and displayed masked.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Add Traveller
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-10 text-center space-y-3">
          <Users className="h-8 w-8 mx-auto text-slate-400" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">No saved travellers yet</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Add family or colleagues once to skip repetitive typing on every flight, hotel, and package booking.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.title} {t.firstName} {t.lastName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                    {t.gender} · DOB {t.dateOfBirth} · {t.nationality}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${t.firstName}`}
                    onClick={() => openEdit(t)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${t.firstName}`}
                    onClick={() => handleDelete(t.id)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  {t.hasPassport ? t.passportMasked : 'No passport saved'}
                </span>
                {t.mealPreference && <span>Meal: {t.mealPreference}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Traveller' : 'Add Saved Traveller'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Title</label>
                <select
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value as TravellerFormState['title'] })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-sm"
                >
                  <option value="Mr">Mr</option>
                  <option value="Ms">Ms</option>
                  <option value="Mrs">Mrs</option>
                  <option value="Dr">Dr</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">First name</label>
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Last name</label>
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as TravellerFormState['gender'] })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-sm"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Date of birth</label>
                <input
                  type="date"
                  required
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nationality</label>
                <input
                  type="text"
                  value={form.nationality}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Passport number {editingId ? '(leave blank to keep)' : '(optional)'}
                </label>
                <input
                  type="text"
                  value={form.passportNumber}
                  onChange={(e) => setForm({ ...form, passportNumber: e.target.value })}
                  placeholder="Encrypted with AES-256-GCM"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Passport expiry (optional)</label>
                <input
                  type="date"
                  value={form.passportExpiry}
                  onChange={(e) => setForm({ ...form, passportExpiry: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Traveller'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
