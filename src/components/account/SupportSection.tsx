import { ChevronDown, LifeBuoy, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { SupportTicketRecord } from '../../types/auth.ts';

const FAQS = [
  {
    q: 'How long do flight or hotel cancellation refunds take?',
    a: 'Safarsetu initiates eligible refunds immediately upon cancellation. UPI and wallet credits reflect within minutes; card and netbanking refunds settle in 5–7 business days.',
  },
  {
    q: 'Can I link guest bookings made before creating an account?',
    a: 'Yes. Verify the same email address or mobile number used during guest checkout and your bookings will automatically attach to your dashboard.',
  },
  {
    q: 'How do Safarsetu reward points work?',
    a: 'You earn 2 reward points per ₹100 on confirmed bookings and 50 bonus points per verified review. Each point equals ₹1 off at checkout.',
  },
];

const TICKET_STATUS_STYLE: Record<string, string> = {
  OPEN: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40',
  IN_PROGRESS: 'text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-950/40',
  RESOLVED: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40',
};

export function SupportSection() {
  const { showToast } = useTravelStore();
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'booking' | 'refund' | 'payment' | 'account' | 'other'>('booking');
  const [bookingId, setBookingId] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getTickets(1);
      setTickets(res.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 10) {
      showToast('Please provide a clear subject and brief details (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.createTicket({
        subject: subject.trim(),
        category,
        bookingId: bookingId.trim() || undefined,
        message: message.trim(),
      });
      showToast(res.message || `Ticket ${res.ticket.reference} created.`);
      setSubject('');
      setBookingId('');
      setMessage('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not raise ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Help &amp; Support</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Raise a support ticket for bookings, refunds, or account help—24×7 concierge response.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-brand-700 dark:text-brand-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Raise a Support Ticket</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
              >
                <option value="booking">Booking &amp; Itinerary</option>
                <option value="refund">Refund Status</option>
                <option value="payment">Payment Issue</option>
                <option value="account">Account &amp; Security</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Booking Ref / ID (optional)</label>
              <input
                type="text"
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                placeholder="SS-XXXXXX"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of how we can help"
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Message</label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share dates, route, or issue details..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-5 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" /> {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quick Answers</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {FAQS.map((faq, idx) => (
              <div key={faq.q} className="py-3 first:pt-1 last:pb-0">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === idx && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{faq.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ticket list */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Your Support Tickets</h3>
        </div>
        {loading ? (
          <div className="p-5 text-xs text-slate-500">Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No tickets raised yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tickets.map((t) => (
              <div key={t.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{t.reference}</span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">{t.subject}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{t.message}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${TICKET_STATUS_STYLE[t.status] || ''}`}>
                    {t.status.replace('_', ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {new Date(t.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
