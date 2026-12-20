import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  Smartphone,
  Building2,
  Wallet,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PriceSummaryCard } from '../components/booking/PriceSummaryCard.tsx';
import { SeatMap, getSeatPricePaise } from '../components/booking/SeatMap.tsx';
import { api } from '../services/api.ts';
import { authApi } from '../services/authApi.ts';
import { useAuthStore } from '../store/useAuthStore.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type {
  BookingAddOnSelection,
  BookingRecord,
  BookingTraveller,
  BookingType,
  CouponRule,
  PaymentMethod,
} from '../types/booking.ts';
import type { CabinClass, FareType, Flight, HolidayPackage, Hotel } from '../types/travel.ts';
import {
  calculateBookingPricingPaise,
  DEFAULT_WALLET_BALANCE_PAISE,
  formatPaise,
  luhnCheck,
  validateCardExpiry,
  validateUpiId,
} from '../utils/priceEngine.ts';

const SAVED_TRAVELLERS_DEMO: Omit<BookingTraveller, 'id'>[] = [
  {
    type: 'adult',
    title: 'Mr',
    firstName: 'Aarav',
    lastName: 'Sharma',
    gender: 'male',
    dateOfBirth: '1993-05-14',
    nationality: 'Indian',
    passportNumber: 'M4829104',
    passportExpiry: '2031-04-20',
  },
  {
    type: 'adult',
    title: 'Ms',
    firstName: 'Meera',
    lastName: 'Sharma',
    gender: 'female',
    dateOfBirth: '1995-09-22',
    nationality: 'Indian',
    passportNumber: 'P9182301',
    passportExpiry: '2032-08-15',
  },
];

const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra Bank'];

const STEPS = [
  { num: 1, label: 'Review' },
  { num: 2, label: 'Travellers' },
  { num: 3, label: 'Add-ons' },
  { num: 4, label: 'Payment' },
];

const SESSION_KEY = 'safarsetu-checkout-draft-v1';

export default function BookingCheckoutPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { currency, showToast } = useTravelStore();
  const { user: authUser } = useAuthStore();

  const type = (params.get('type') || 'flight') as BookingType;
  const itemId = params.get('itemId') || (type === 'hotel' ? 'ht-001' : type === 'package' ? 'pkg-001' : 'fl-001');
  const travelDate = params.get('date') || new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const returnDate = params.get('returnDate') || undefined;
  const cabinClass = (params.get('cabin') || 'economy') as CabinClass;
  const fareType = (params.get('fareType') || 'regular') as FareType;
  const adultsCount = Math.max(1, Number(params.get('adults') || 1));
  const childrenCount = Math.max(0, Number(params.get('children') || 0));
  const nights = Math.max(1, Number(params.get('nights') || 2));
  const roomId = params.get('roomId') || '';
  const mealPlanId = params.get('mealPlanId') || '';

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [flight, setFlight] = useState<Flight | null>(null);
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [pkg, setPkg] = useState<HolidayPackage | null>(null);
  const [coupons, setCoupons] = useState<CouponRule[]>([]);
  const [walletBalancePaise, setWalletBalancePaise] = useState(DEFAULT_WALLET_BALANCE_PAISE);
  const [addOnCatalog, setAddOnCatalog] = useState<{ id: string; label: string; category: string; unitPricePaise: number }[]>([]);

  useEffect(() => {
    if (authUser) {
      setWalletBalancePaise(authUser.walletBalancePaise);
    }
  }, [authUser]);

  // Traveller & contact state (persisted in sessionStorage — NO card/CVV fields!)
  const [travellers, setTravellers] = useState<BookingTraveller[]>(() => {
    const initial: BookingTraveller[] = [];
    for (let i = 0; i < adultsCount; i++) {
      initial.push({
        id: `a-${i + 1}`,
        type: 'adult',
        title: 'Mr',
        firstName: '',
        lastName: '',
        gender: 'male',
        dateOfBirth: '1994-01-15',
        nationality: 'Indian',
        passportNumber: '',
        passportExpiry: '',
      });
    }
    for (let i = 0; i < childrenCount; i++) {
      initial.push({
        id: `c-${i + 1}`,
        type: 'child',
        title: 'Ms',
        firstName: '',
        lastName: '',
        gender: 'female',
        dateOfBirth: '2018-06-10',
        nationality: 'Indian',
        passportNumber: '',
        passportExpiry: '',
      });
    }
    return initial;
  });
  const [contactEmail, setContactEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [contactPhone, setContactPhone] = useState('');
  const [showGst, setShowGst] = useState(false);
  const [gstCompany, setGstCompany] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [gstEmail, setGstEmail] = useState('');
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // Add-ons, seats, coupon, wallet
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [redeemWallet, setRedeemWallet] = useState(false);

  // Server booking + hold + payment state
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [creatingBooking, setCreatingBooking] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const bookingIdempRef = useRef(`bk_key_${itemId}_${Date.now()}`);
  const paymentIdempRef = useRef(`pay_key_${itemId}_${Date.now()}`);

  // Payment fields (NEVER persisted in sessionStorage or sent as raw PAN/CVV!)
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [upiId, setUpiId] = useState('traveller@okaxis');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [simulateOutcome, setSimulateOutcome] = useState<'success' | 'failure' | 'pending'>('success');
  const [payStatus, setPayStatus] = useState<'idle' | 'processing' | 'failed' | 'pending'>('idle');
  const [payError, setPayError] = useState<string | null>(null);

  // Restore non-sensitive draft from sessionStorage on refresh
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        itemId?: string;
        travellers?: BookingTraveller[];
        contactEmail?: string;
        contactPhone?: string;
        countryCode?: string;
        selectedAddOnIds?: string[];
        selectedSeats?: string[];
        appliedCoupon?: string;
        redeemWallet?: boolean;
      };
      if (saved.itemId === itemId) {
        if (saved.travellers?.length) setTravellers(saved.travellers);
        if (saved.contactEmail) setContactEmail(saved.contactEmail);
        if (saved.contactPhone) setContactPhone(saved.contactPhone);
        if (saved.countryCode) setCountryCode(saved.countryCode);
        if (saved.selectedAddOnIds) setSelectedAddOnIds(saved.selectedAddOnIds);
        if (saved.selectedSeats) setSelectedSeats(saved.selectedSeats);
        if (saved.appliedCoupon) {
          setAppliedCoupon(saved.appliedCoupon);
          setCouponInput(saved.appliedCoupon);
        }
        if (saved.redeemWallet) setRedeemWallet(saved.redeemWallet);
      }
    } catch {
      // ignore corrupted sessionStorage
    }
  }, [itemId]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          itemId,
          travellers,
          contactEmail,
          contactPhone,
          countryCode,
          selectedAddOnIds,
          selectedSeats,
          appliedCoupon,
          redeemWallet,
        }),
      );
    } catch {
      // ignore quota issues
    }
  }, [itemId, travellers, contactEmail, contactPhone, countryCode, selectedAddOnIds, selectedSeats, appliedCoupon, redeemWallet]);

  // Fetch canonical inventory, coupons, add-on catalog
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        const [couponRes, addOnRes] = await Promise.all([api.getCoupons(), api.getBookingAddOns()]);
        if (!active) return;
        setCoupons(couponRes.items);
        setAddOnCatalog(addOnRes.items);
        setWalletBalancePaise(addOnRes.walletBalancePaise);

        if (type === 'flight') {
          const flRes = await api.getFlights({ pageSize: 50 });
          const matched = flRes.items.find((f) => f.id === itemId);
          if (!matched) throw new Error('Flight not found.');
          if (active) setFlight(matched);
        } else if (type === 'hotel') {
          const htRes = await api.getHotelById(itemId);
          if (active) setHotel(htRes.hotel);
        } else {
          const pkRes = await api.getPackageById(itemId);
          if (active) setPkg(pkRes.package);
        }
        document.title = 'Checkout – Safarsetu';
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load booking item.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [type, itemId]);

  // Countdown timer once booking is held
  useEffect(() => {
    if (!booking || booking.status === 'CONFIRMED') return;
    const tick = () => {
      const rem = Math.max(0, Math.floor((booking.holdExpiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [booking]);

  // Generate real UPI QR code
  useEffect(() => {
    if (step !== 4 || payMethod !== 'upi') return;
    const amountInr = ((booking?.pricing.totalPayablePaise ?? 0) / 100).toFixed(2);
    const uri = `upi://pay?pa=safarsetu@okaxis&pn=Safarsetu&am=${amountInr}&cu=INR&tn=${booking?.pnr || 'BOOKING'}`;
    QRCode.toDataURL(uri, { width: 150, margin: 1 })
      .then((url) => setUpiQrDataUrl(url))
      .catch(() => setUpiQrDataUrl(''));
  }, [step, payMethod, booking]);

  const isInternational = Boolean(
    flight && ['DXB', 'SIN', 'BKK', 'DPS', 'MLE'].includes(flight.toCode),
  );

  const selectedRoom = hotel?.rooms?.find((r) => r.id === roomId) || hotel?.rooms?.[0];
  const selectedMeal =
    selectedRoom?.mealPlans.find((m) => m.id === mealPlanId) || selectedRoom?.mealPlans[0];
  const unitBaseInr =
    type === 'flight'
      ? flight?.basePriceInr || 0
      : type === 'hotel'
        ? (selectedRoom?.basePricePerNightInr ?? hotel?.pricePerNightInr ?? 0) +
          (selectedMeal?.addonPerNightInr ?? 0)
        : pkg?.startingPriceInr || 0;

  const computedAddOns: BookingAddOnSelection[] = useMemo(() => {
    const items: BookingAddOnSelection[] = [];
    selectedAddOnIds.forEach((id) => {
      const cat = addOnCatalog.find((c) => c.id === id);
      if (cat) {
        items.push({
          id: cat.id,
          label: cat.label,
          category: cat.category as BookingAddOnSelection['category'],
          unitPricePaise: cat.unitPricePaise,
          quantity: cat.category === 'hotel' ? nights : Math.max(1, travellers.length),
        });
      }
    });
    selectedSeats.forEach((s) => {
      const p = getSeatPricePaise(s);
      if (p > 0) {
        items.push({ id: `seat-${s}`, label: `Seat ${s}`, category: 'seat', unitPricePaise: p, quantity: 1 });
      }
    });
    return items;
  }, [selectedAddOnIds, selectedSeats, addOnCatalog, nights, travellers.length]);

  const localPricing = useMemo(
    () =>
      calculateBookingPricingPaise({
        bookingType: type,
        unitBasePriceInr: unitBaseInr,
        adults: travellers.filter((t) => t.type === 'adult').length || 1,
        children: travellers.filter((t) => t.type === 'child').length,
        nights,
        cabinClass,
        fareType,
        addOns: computedAddOns,
        couponCode: appliedCoupon || undefined,
        coupons,
        redeemWallet,
        walletBalancePaise,
      }),
    [type, unitBaseInr, travellers, nights, cabinClass, fareType, computedAddOns, appliedCoupon, coupons, redeemWallet, walletBalancePaise],
  );

  const activePricing = booking ? booking.pricing : localPricing;

  const availableAddOns = addOnCatalog.filter((item) =>
    type === 'hotel'
      ? item.id.startsWith('ht-')
      : type === 'package'
        ? item.id === 'insurance-std' || item.id === 'ht-airport'
        : !item.id.startsWith('ht-'),
  );

  const handleApplyCoupon = async (code: string) => {
    setCouponError(null);
    const clean = code.trim().toUpperCase();
    if (booking) {
      try {
        const res = await api.applyCouponToBooking(booking.id, clean, redeemWallet);
        setBooking(res.booking);
        setAppliedCoupon(clean);
        showToast(res.message);
      } catch (err) {
        setCouponError(err instanceof Error ? err.message : 'Invalid coupon.');
      }
      return;
    }
    const testPricing = calculateBookingPricingPaise({
      bookingType: type,
      unitBasePriceInr: unitBaseInr,
      adults: travellers.filter((t) => t.type === 'adult').length || 1,
      children: travellers.filter((t) => t.type === 'child').length,
      nights,
      cabinClass,
      fareType,
      addOns: computedAddOns,
      couponCode: clean,
      coupons,
      redeemWallet,
      walletBalancePaise,
    });
    if (!testPricing.couponCode) {
      setCouponError(testPricing.couponMessage || 'Coupon could not be applied.');
    } else {
      setAppliedCoupon(testPricing.couponCode);
      showToast(testPricing.couponMessage || `Applied ${testPricing.couponCode}`);
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponError(null);
    setCouponInput('');
    setAppliedCoupon('');
    if (booking) {
      try {
        const res = await api.applyCouponToBooking(booking.id, '', redeemWallet);
        setBooking(res.booking);
      } catch {
        // ignore
      }
    }
  };

  const handleToggleWallet = async (checked: boolean) => {
    setRedeemWallet(checked);
    if (booking) {
      try {
        const res = await api.applyCouponToBooking(booking.id, appliedCoupon, checked);
        setBooking(res.booking);
      } catch {
        // ignore
      }
    }
  };

  const validateStep2 = (): boolean => {
    const errs: string[] = [];
    const seen = new Set<string>();
    travellers.forEach((tr, idx) => {
      if (!tr.firstName.trim() || !tr.lastName.trim()) {
        errs.push(`Traveller ${idx + 1}: enter first and last name as on government ID.`);
      } else {
        const norm = `${tr.firstName.trim()} ${tr.lastName.trim()}`.toLowerCase();
        if (seen.has(norm)) errs.push(`Duplicate traveller name: ${tr.firstName} ${tr.lastName}.`);
        seen.add(norm);
      }
      if (!tr.dateOfBirth) errs.push(`Traveller ${idx + 1}: date of birth is required.`);
      if (isInternational) {
        if (!tr.passportNumber || tr.passportNumber.trim().length < 6) {
          errs.push(`Traveller ${idx + 1}: valid passport number required for international flight.`);
        }
        if (!tr.passportExpiry) errs.push(`Traveller ${idx + 1}: passport expiry required.`);
      }
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail.trim())) {
      errs.push('Enter a valid contact email address.');
    }
    if (!/^\d{7,15}$/.test(contactPhone.replace(/\s+/g, ''))) {
      errs.push('Enter a valid mobile number.');
    }
    if (showGst && gstNumber.trim() && gstNumber.trim().length !== 15) {
      errs.push('GSTIN must be 15 characters.');
    }
    setFormErrors(errs);
    return errs.length === 0;
  };

  const proceedToPayment = async () => {
    setError(null);
    setCreatingBooking(true);
    try {
      const created = await api.createBooking({
        idempotencyKey: bookingIdempRef.current,
        type,
        itemId,
        travelDate,
        returnDate,
        cabinClass,
        fareType,
        nights,
        roomId: selectedRoom?.id,
        mealPlanId: selectedMeal?.id,
        travellers,
        contact: { email: contactEmail.trim(), countryCode, phone: contactPhone.trim() },
        gstDetails: showGst && gstNumber.trim() ? { companyName: gstCompany, gstNumber, billingEmail: gstEmail || contactEmail } : undefined,
        addOnIds: selectedAddOnIds,
        seats: selectedSeats,
        couponCode: appliedCoupon || undefined,
        redeemWallet,
        clientQuotedTotalPaise: localPricing.totalPayablePaise,
      });
      setBooking(created);
      setSecondsLeft(Math.max(0, Math.floor((created.holdExpiresAt - Date.now()) / 1000)));
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to lock fare and proceed to payment.');
    } finally {
      setCreatingBooking(false);
    }
  };

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    if (secondsLeft <= 0) {
      setPayError('Your 15-minute session expired. Please refresh and start a new hold.');
      return;
    }
    setPayError(null);

    if (payMethod === 'upi' && !validateUpiId(upiId)) {
      setPayError('Enter a valid UPI ID (example: name@okaxis).');
      return;
    }
    if (payMethod === 'card') {
      if (!luhnCheck(cardNumber)) {
        setPayError('Invalid card number (failed Luhn check).');
        return;
      }
      if (!validateCardExpiry(cardExpiry)) {
        setPayError('Enter a valid future expiry date (MM/YY).');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setPayError('Enter a 3 or 4 digit CVV.');
        return;
      }
    }

    setPayStatus('processing');
    try {
      const last4 = cardNumber.replace(/\D/g, '').slice(-4);
      const idempotencyKey = paymentIdempRef.current;
      const init = await api.initiatePayment({
        bookingId: booking.id,
        method: payMethod,
        idempotencyKey,
        upiId: payMethod === 'upi' ? upiId : undefined,
        cardLast4: payMethod === 'card' ? last4 : undefined,
        bankName: payMethod === 'netbanking' ? selectedBank : undefined,
      });

      await new Promise((r) => setTimeout(r, 900));

      const verified = await api.verifyPayment({
        bookingId: booking.id,
        paymentId: init.payment.id,
        signature: init.orderSignature,
        simulateOutcome,
      });

      setBooking(verified.booking);

      // Clear raw card inputs from memory immediately
      setCardNumber('');
      setCardCvv('');

      if (verified.status === 'SUCCEEDED') {
        try {
          sessionStorage.removeItem(SESSION_KEY);
          const recentRaw = localStorage.getItem('safarsetu-booking-ids');
          const ids = recentRaw ? (JSON.parse(recentRaw) as string[]) : [];
          if (!ids.includes(verified.booking.id)) {
            localStorage.setItem('safarsetu-booking-ids', JSON.stringify([verified.booking.id, ...ids].slice(0, 15)));
          }
        } catch {
          // ignore storage errors
        }
        navigate(`/booking/${verified.booking.id}/confirmation`);
      } else if (verified.status === 'PENDING') {
        setPayStatus('pending');
        setPayError(verified.message);
      } else {
        setPayStatus('failed');
        setPayError(verified.message);
      }
    } catch (err) {
      setPayStatus('failed');
      setPayError(err instanceof Error ? err.message : 'Payment failed.');
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1180px] px-4 sm:px-6 py-12 space-y-4 animate-pulse">
        <div className="h-10 w-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-96 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1180px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to search
      </Link>

      {/* Progress indicator */}
      <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-4 flex flex-wrap items-center justify-between gap-4">
        <ol className="flex items-center gap-2 sm:gap-5 overflow-x-auto no-scrollbar">
          {STEPS.map((s) => {
            const done = step > s.num;
            const active = step === s.num;
            return (
              <li key={s.num} className="flex items-center gap-2 whitespace-nowrap">
                <span
                  className={`h-7 w-7 rounded-full text-xs font-mono font-bold flex items-center justify-center ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? 'bg-brand-900 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : s.num}
                </span>
                <span className={`text-xs font-semibold ${active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>

        {booking && (
          <div className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold tabular-nums ${secondsLeft < 180 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-brand-50 text-brand-900 dark:bg-slate-800 dark:text-sky-300'}`}>
            <Clock className="h-3.5 w-3.5" />
            Hold expires in {formatTimer(secondsLeft)}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="space-y-6">
          {/* STEP 1: Review itinerary */}
          {step === 1 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 space-y-4">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Step 1: Review your itinerary
              </h1>
              {type === 'flight' && flight && (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  <div className="font-display text-lg font-bold">
                    {flight.fromCity} ({flight.fromCode}) → {flight.toCity} ({flight.toCode})
                  </div>
                  <p className="text-xs text-slate-500">
                    {flight.airline} · {flight.flightNumber} · {travelDate} · {flight.departureTime} – {flight.arrivalTime}
                  </p>
                  <p className="text-xs">
                    Cabin: <strong className="capitalize">{cabinClass.replace('-', ' ')}</strong> · Fare: <strong className="capitalize">{fareType}</strong> · Baggage: Cabin {flight.cabinBaggageKg}kg, Check-in {flight.checkInBaggageKg}kg
                  </p>
                  <p className="text-xs text-slate-500">
                    Cancellation: {flight.refundable ? 'Refundable with applicable fee.' : 'Non-refundable promotional fare.'}
                  </p>
                </div>
              )}
              {type === 'hotel' && hotel && (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  <div className="font-display text-lg font-bold">{hotel.name}</div>
                  <p className="text-xs text-slate-500">{hotel.locality}, {hotel.city}</p>
                  <p className="text-xs">
                    Room: <strong>{selectedRoom?.name}</strong> · Meal Plan: <strong>{selectedMeal?.label}</strong> · {nights} night{nights > 1 ? 's' : ''} starting {travelDate}
                  </p>
                  <p className="text-xs text-slate-500">{hotel.policies?.cancellation}</p>
                </div>
              )}
              {type === 'package' && pkg && (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  <div className="font-display text-lg font-bold">{pkg.title}</div>
                  <p className="text-xs text-slate-500">{pkg.nights}N / {pkg.days}D · Departure {travelDate} · From {pkg.departureCity}</p>
                  <p className="text-xs">{pkg.highlights.join(' · ')}</p>
                </div>
              )}
              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl bg-accent-500 hover:bg-accent-600 px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  Continue to Travellers
                </button>
              </div>
            </section>
          )}

          {/* STEP 2: Traveller details */}
          {step === 2 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Step 2: Traveller &amp; contact details
                </h1>
                <button
                  type="button"
                  onClick={async () => {
                    if (authUser) {
                      try {
                        const res = await authApi.getTravellers();
                        if (res.items.length > 0) {
                          setTravellers((prev) =>
                            prev.map((tr, i) => {
                              const saved = res.items[i % res.items.length];
                              return {
                                ...tr,
                                title: saved.title,
                                firstName: i >= res.items.length ? `${saved.firstName}${i}` : saved.firstName,
                                lastName: saved.lastName,
                                gender: saved.gender,
                                dateOfBirth: saved.dateOfBirth,
                                nationality: saved.nationality,
                                passportExpiry: saved.passportExpiry || tr.passportExpiry,
                              };
                            }),
                          );
                          if (!contactEmail && authUser.email) setContactEmail(authUser.email);
                          if (!contactPhone && authUser.phone) {
                            setContactPhone(authUser.phone.replace(/^\+91/, ''));
                          }
                          showToast('Autofilled from your saved travellers.');
                          return;
                        }
                      } catch {
                        // Fall through to demo hint if unreachable
                      }
                    }
                    setTravellers((prev) =>
                      prev.map((tr, i) => ({
                        ...tr,
                        ...(SAVED_TRAVELLERS_DEMO[i % SAVED_TRAVELLERS_DEMO.length]),
                        firstName:
                          i >= SAVED_TRAVELLERS_DEMO.length
                            ? `${SAVED_TRAVELLERS_DEMO[i % SAVED_TRAVELLERS_DEMO.length].firstName}${i}`
                            : SAVED_TRAVELLERS_DEMO[i].firstName,
                      })),
                    );
                    if (!contactEmail) setContactEmail(authUser?.email || 'aarav.sharma@example.com');
                    if (!contactPhone) setContactPhone(authUser?.phone?.replace(/^\+91/, '') || '9876543210');
                    showToast(
                      authUser
                        ? 'No saved travellers yet—filled sample details. Save travellers in your dashboard anytime.'
                        : 'Autofilled from saved demo travellers.',
                    );
                  }}
                  className="text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  Autofill saved travellers
                </button>
              </div>

              {travellers.map((tr, idx) => (
                <div key={tr.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 capitalize">
                    Traveller {idx + 1} · {tr.type}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select
                      aria-label="Title"
                      value={tr.title}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, title: e.target.value as BookingTraveller['title'] } : x)))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="Mr">Mr</option>
                      <option value="Ms">Ms</option>
                      <option value="Mrs">Mrs</option>
                      <option value="Dr">Dr</option>
                    </select>
                    <input
                      type="text"
                      placeholder="First name (as per ID)"
                      value={tr.firstName}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, firstName: e.target.value } : x)))
                      }
                      className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Last name"
                      value={tr.lastName}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, lastName: e.target.value } : x)))
                      }
                      className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      aria-label="Gender"
                      value={tr.gender}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, gender: e.target.value as BookingTraveller['gender'] } : x)))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="date"
                      aria-label="Date of birth"
                      value={tr.dateOfBirth}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, dateOfBirth: e.target.value } : x)))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Nationality"
                      value={tr.nationality}
                      onChange={(e) =>
                        setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, nationality: e.target.value } : x)))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  {isInternational && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <input
                        type="text"
                        placeholder="Passport number (required)"
                        value={tr.passportNumber || ''}
                        onChange={(e) =>
                          setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, passportNumber: e.target.value.toUpperCase() } : x)))
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                      />
                      <input
                        type="date"
                        aria-label="Passport expiry"
                        value={tr.passportExpiry || ''}
                        onChange={(e) =>
                          setTravellers((p) => p.map((x, i) => (i === idx ? { ...x, passportExpiry: e.target.value } : x)))
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              ))}

              {/* Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px_1fr] gap-3">
                <input
                  type="email"
                  placeholder="Email for e-ticket"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  aria-label="Country code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="tel"
                  placeholder="Mobile number"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {/* Optional GST */}
              <div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={showGst} onChange={(e) => setShowGst(e.target.checked)} className="h-4 w-4 accent-[#0B3B70]" />
                  <span>Add GST details for business travel (optional)</span>
                </label>
                {showGst && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input type="text" placeholder="Company name" value={gstCompany} onChange={(e) => setGstCompany(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-xs text-slate-900 dark:text-white" />
                    <input type="text" placeholder="15-digit GSTIN" value={gstNumber} onChange={(e) => setGstNumber(e.target.value.toUpperCase())} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white" />
                    <input type="email" placeholder="Billing email" value={gstEmail} onChange={(e) => setGstEmail(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-xs text-slate-900 dark:text-white" />
                  </div>
                )}
              </div>

              {formErrors.length > 0 && (
                <ul className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 list-disc pl-6 space-y-1">
                  {formErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setStep(1)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep2()) setStep(3);
                  }}
                  className="rounded-xl bg-accent-500 hover:bg-accent-600 px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  Continue to Add-ons
                </button>
              </div>
            </section>
          )}

          {/* STEP 3: Add-ons */}
          {step === 3 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 space-y-5">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Step 3: Optional add-ons &amp; seat selection
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableAddOns.map((item) => {
                  const checked = selectedAddOnIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`rounded-xl border p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        checked ? 'border-brand-900 bg-brand-50/50 dark:border-sky-400 dark:bg-brand-900/30' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedAddOnIds((prev) =>
                              prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id],
                            )
                          }
                          className="h-4 w-4 mt-0.5 accent-[#0B3B70]"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.label}</div>
                          <div className="text-[11px] text-slate-500 capitalize">{item.category}</div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        +{formatPaise(item.unitPricePaise, currency)}
                      </span>
                    </label>
                  );
                })}
              </div>

              {type === 'flight' && (
                <SeatMap
                  maxSeats={travellers.length}
                  selectedSeats={selectedSeats}
                  onChange={setSelectedSeats}
                />
              )}

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setStep(2)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  Back
                </button>
                <button
                  type="button"
                  disabled={creatingBooking}
                  onClick={proceedToPayment}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  {creatingBooking && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{creatingBooking ? 'Holding seat…' : 'Proceed to Payment'}</span>
                </button>
              </div>
            </section>
          )}

          {/* STEP 4: Payment */}
          {step === 4 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Step 4: Secure payment
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Booking <span className="font-mono font-semibold">{booking?.pnr}</span> · Raw card details never leave your browser.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  <Lock className="h-3.5 w-3.5" />
                  Mock Gateway Ready
                </span>
              </div>

              {/* Test outcome simulator */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Test gateway outcome:</span>
                <div className="flex gap-1.5">
                  {(['success', 'pending', 'failure'] as const).map((out) => (
                    <button
                      key={out}
                      type="button"
                      onClick={() => setSimulateOutcome(out)}
                      className={`rounded-md px-2.5 py-1 capitalize font-semibold cursor-pointer ${
                        simulateOutcome === out ? 'bg-brand-900 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {out}
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment method tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                    { id: 'card', label: 'Card', icon: CreditCard },
                    { id: 'netbanking', label: 'Netbanking', icon: Building2 },
                    { id: 'wallet', label: 'Wallets', icon: Wallet },
                    { id: 'emi', label: 'Pay Later', icon: Clock },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      paymentIdempRef.current = `pay_key_${booking?.id || itemId}_${id}_${Date.now()}`;
                      setPayMethod(id);
                      setPayError(null);
                      setPayStatus('idle');
                    }}
                    className={`rounded-xl border py-2.5 px-2 flex flex-col items-center gap-1 text-xs font-semibold cursor-pointer transition-colors ${
                      payMethod === id
                        ? 'border-brand-900 bg-brand-900 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <form onSubmit={handlePayNow} className="space-y-4">
                {payMethod === 'upi' && (
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        UPI ID
                        <input
                          type="text"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="name@okaxis"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                        />
                      </label>
                      <p className="mt-1.5 text-[11px] text-slate-500">Supports BHIM, Google Pay, PhonePe &amp; Paytm UPI.</p>
                    </div>
                    {upiQrDataUrl && (
                      <div className="text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2">
                        <img src={upiQrDataUrl} alt="UPI payment QR code" className="h-28 w-28 mx-auto" />
                        <span className="block text-[10px] text-slate-500 mt-1">Scan to pay (mock)</span>
                      </div>
                    )}
                  </div>
                )}

                {payMethod === 'card' && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Card number (validated locally via Luhn)"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value.replace(/[^\d\s]/g, '').slice(0, 23))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Cardholder name"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="MM/YY"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value.slice(0, 5))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        placeholder="CVV"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {payMethod === 'netbanking' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BANKS.map((bank) => (
                      <button
                        key={bank}
                        type="button"
                        onClick={() => setSelectedBank(bank)}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-medium text-left cursor-pointer ${
                          selectedBank === bank ? 'border-brand-900 bg-brand-50 text-brand-900 dark:bg-brand-900/40 dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {bank}
                      </button>
                    ))}
                  </div>
                )}

                {payMethod === 'wallet' && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Pay using Paytm, Amazon Pay, Mobikwik, or your Safarsetu wallet balance.
                  </p>
                )}

                {payMethod === 'emi' && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Pay Later &amp; No-Cost EMI preview: 3 / 6 monthly instalments available upon live gateway activation.
                  </p>
                )}

                {payStatus === 'failed' && payError && (
                  <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 space-y-2">
                    <div className="text-sm font-bold text-rose-700 dark:text-rose-300">Payment unsuccessful</div>
                    <p className="text-xs text-rose-700/90 dark:text-rose-300">{payError}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          paymentIdempRef.current = `pay_key_${booking?.id || itemId}_retry_${Date.now()}`;
                          setSimulateOutcome('success');
                          setPayStatus('idle');
                          setPayError(null);
                        }}
                        className="rounded-lg bg-brand-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Retry payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextMethod = payMethod === 'upi' ? 'card' : 'upi';
                          paymentIdempRef.current = `pay_key_${booking?.id || itemId}_${nextMethod}_${Date.now()}`;
                          setPayMethod(nextMethod);
                          setPayStatus('idle');
                          setPayError(null);
                        }}
                        className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        Change method
                      </button>
                    </div>
                  </div>
                )}

                {payStatus === 'pending' && payError && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200">
                    <strong>Payment pending:</strong> {payError}
                  </div>
                )}

                {payStatus !== 'failed' && payError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{payError}</p>
                )}

                <button
                  type="submit"
                  disabled={payStatus === 'processing' || secondsLeft <= 0}
                  className="w-full h-12 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {payStatus === 'processing' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying payment…</span>
                    </>
                  ) : (
                    <span>Pay {formatPaise(activePricing.totalPayablePaise, currency)}</span>
                  )}
                </button>
              </form>
            </section>
          )}
        </div>

        <PriceSummaryCard
          pricing={activePricing}
          coupons={coupons}
          couponInput={couponInput}
          onCouponInputChange={setCouponInput}
          onApplyCoupon={handleApplyCoupon}
          onRemoveCoupon={handleRemoveCoupon}
          redeemWallet={redeemWallet}
          walletBalancePaise={walletBalancePaise}
          onToggleWallet={handleToggleWallet}
          couponError={couponError}
          priceChangedAlert={booking?.priceChangedAlert}
          disabled={payStatus === 'processing'}
        />
      </div>
    </main>
  );
}
