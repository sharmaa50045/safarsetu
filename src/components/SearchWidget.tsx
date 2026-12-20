import {
  ArrowLeftRight,
  Building2,
  Bus,
  Car,
  ChevronDown,
  Clock,
  Minus,
  Palmtree,
  Plane,
  Plus,
  Search,
  Train,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { CabinClass, FareType, TravelMode, TripType } from '../types/travel.ts';
import { COPY } from '../utils/i18n.ts';
import { FareDatePicker } from './FareDatePicker.tsx';
import { LocationAutocomplete } from './LocationAutocomplete.tsx';

const MODE_META: { id: TravelMode; icon: typeof Plane }[] = [
  { id: 'flights', icon: Plane },
  { id: 'hotels', icon: Building2 },
  { id: 'holidays', icon: Palmtree },
  { id: 'trains', icon: Train },
  { id: 'cabs', icon: Car },
  { id: 'bus', icon: Bus },
];

const CABIN_LABELS: Record<CabinClass, string> = {
  economy: 'Economy',
  'premium-economy': 'Premium Economy',
  business: 'Business',
  first: 'First Class',
};

const FARE_TYPES: { id: FareType; label: string; note: string }[] = [
  { id: 'regular', label: 'Regular', note: 'Standard fare' },
  { id: 'student', label: 'Student', note: 'Up to 10% off' },
  { id: 'senior', label: 'Senior Citizen', note: 'Up to 12% off' },
];

export function SearchWidget() {
  const store = useTravelStore();
  const navigate = useNavigate();
  const t = COPY[store.language];
  const [error, setError] = useState<string | null>(null);
  const [travellerOpen, setTravellerOpen] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const travellerRef = useRef<HTMLDivElement>(null);
  const roomsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (travellerRef.current && !travellerRef.current.contains(e.target as Node)) {
        setTravellerOpen(false);
      }
      if (roomsRef.current && !roomsRef.current.contains(e.target as Node)) {
        setRoomsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const totalTravellers =
    store.travellers.adults + store.travellers.children + store.travellers.infants;
  const totalHotelAdults = store.hotelRooms.reduce((sum, r) => sum + r.adults, 0);
  const totalHotelChildren = store.hotelRooms.reduce((sum, r) => sum + r.children, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (store.activeMode === 'flights') {
      if (store.tripType !== 'multi-city' && store.flightFrom === store.flightTo) {
        setError('Departure and arrival cities cannot be the same.');
        return;
      }
      const qs = new URLSearchParams({
        from: store.flightFrom,
        to: store.flightTo,
        date: store.departureDate,
        tripType: store.tripType,
        cabin: store.cabinClass,
        fareType: store.fareType,
        adults: String(store.travellers.adults),
        children: String(store.travellers.children),
        infants: String(store.travellers.infants),
      });
      if (store.tripType === 'round-trip') qs.set('returnDate', store.returnDate);
      store.addRecentSearch({
        mode: 'flights',
        summary: `${store.flightFrom} → ${store.flightTo}`,
        subtitle: `${store.departureDate} · ${totalTravellers} traveller${totalTravellers > 1 ? 's' : ''} · ${CABIN_LABELS[store.cabinClass]}`,
        queryString: qs.toString(),
      });
      navigate(`/flights/search?${qs.toString()}`);
      return;
    }

    if (store.activeMode === 'hotels') {
      if (!store.hotelCity.trim()) {
        setError('Please choose a city or locality for your stay.');
        return;
      }
      const qs = new URLSearchParams({
        city: store.hotelCity,
        checkIn: store.checkIn,
        checkOut: store.checkOut,
        rooms: String(store.hotelRooms.length),
        guests: String(totalHotelAdults + totalHotelChildren),
      });
      store.addRecentSearch({
        mode: 'hotels',
        summary: store.hotelCity,
        subtitle: `${store.checkIn} to ${store.checkOut} · ${store.hotelRooms.length} room${store.hotelRooms.length > 1 ? 's' : ''}`,
        queryString: qs.toString(),
      });
      navigate(`/hotels/search?${qs.toString()}`);
      return;
    }

    if (store.activeMode === 'holidays') {
      const qs = new URLSearchParams({
        destination: store.holidayDestination,
        from: store.holidayDepartureCity,
        duration: store.holidayDuration,
      });
      store.addRecentSearch({
        mode: 'holidays',
        summary: `${store.holidayDestination} holiday`,
        subtitle: `From ${store.holidayDepartureCity}`,
        queryString: qs.toString(),
      });
      navigate(`/holidays?${qs.toString()}`);
      return;
    }

    if (store.activeMode === 'trains') {
      if (store.trainFrom === store.trainTo) {
        setError('Origin and destination stations must be different.');
        return;
      }
      const qs = new URLSearchParams({
        from: store.trainFrom,
        to: store.trainTo,
        date: store.trainDate,
        class: store.trainClass,
        quota: store.trainQuota,
      });
      store.addRecentSearch({
        mode: 'trains',
        summary: `${store.trainFrom} → ${store.trainTo}`,
        subtitle: `${store.trainDate} · ${store.trainClass} · ${store.trainQuota}`,
        queryString: qs.toString(),
      });
      navigate(`/trains?${qs.toString()}`);
      return;
    }

    if (store.activeMode === 'cabs') {
      if (store.cabTripType !== 'hourly' && store.cabFrom.toLowerCase() === store.cabTo.toLowerCase()) {
        setError('Pickup and drop cities should be different for outstation trips.');
        return;
      }
      const qs = new URLSearchParams({
        type: store.cabTripType,
        from: store.cabFrom,
        to: store.cabTo,
        date: store.cabDate,
        time: store.cabTime,
      });
      store.addRecentSearch({
        mode: 'cabs',
        summary: store.cabTripType === 'hourly' ? `${store.cabFrom} hourly` : `${store.cabFrom} → ${store.cabTo}`,
        subtitle: `${store.cabDate} at ${store.cabTime}`,
        queryString: qs.toString(),
      });
      navigate(`/cabs?${qs.toString()}`);
      return;
    }

    if (store.busFrom.toLowerCase() === store.busTo.toLowerCase()) {
      setError('Departure and arrival cities for bus travel cannot be identical.');
      return;
    }
    const qs = new URLSearchParams({
      from: store.busFrom,
      to: store.busTo,
      date: store.busDate,
      preference: store.busFilter,
    });
    store.addRecentSearch({
      mode: 'bus',
      summary: `${store.busFrom} → ${store.busTo}`,
      subtitle: `${store.busDate}`,
      queryString: qs.toString(),
    });
    navigate(`/bus?${qs.toString()}`);
  };

  const adjustTraveller = (key: 'adults' | 'children' | 'infants', delta: number) => {
    const next = { ...store.travellers };
    const value = next[key] + delta;
    if (key === 'adults') next.adults = Math.min(9, Math.max(1, value));
    if (key === 'children') next.children = Math.min(6, Math.max(0, value));
    if (key === 'infants') next.infants = Math.min(next.adults, Math.max(0, value));
    store.setTravellers(next);
  };

  return (
    <section
      id="search-widget"
      aria-label="Travel search"
      className="relative z-20 mx-auto -mt-20 sm:-mt-24 max-w-[1160px] px-4 sm:px-6"
    >
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-[#101B31] shadow-[0_20px_50px_-18px_rgba(11,59,112,0.22)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] border border-slate-200/70 dark:border-slate-800 p-4 sm:p-6 lg:p-7"
      >
        <div
          role="tablist"
          aria-label="Travel booking category"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-4 border-b border-slate-100 dark:border-slate-800"
        >
          {MODE_META.map(({ id, icon: Icon }) => {
            const active = store.activeMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setError(null);
                  store.setActiveMode(id);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
                  active
                    ? 'bg-brand-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-brand-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t.nav[id]}</span>
              </button>
            );
          })}
        </div>

        {/* FLIGHTS TAB */}
        {store.activeMode === 'flights' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1">
                {(['one-way', 'round-trip', 'multi-city'] as TripType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => store.setTripType(type)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize whitespace-nowrap transition-colors cursor-pointer ${
                      store.tripType === type
                        ? 'bg-white dark:bg-[#101B31] text-brand-900 dark:text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {type.replace('-', ' ')}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Direct domestic &amp; international fares · Zero hidden fees
              </span>
            </div>

            {store.tripType !== 'multi-city' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.2fr_auto_1.2fr_1fr_1fr_1.15fr] items-stretch">
                <LocationAutocomplete
                  label="From"
                  value={store.flightFrom}
                  onChange={store.setFlightFrom}
                  mode="flights"
                  useCodeValue
                />
                <div className="hidden lg:flex items-center justify-center -mx-2 z-10">
                  <button
                    type="button"
                    onClick={store.swapFlightCities}
                    aria-label="Swap departure and arrival cities"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] text-brand-900 dark:text-sky-300 hover:bg-brand-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-sm"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>
                </div>
                <LocationAutocomplete
                  label="To"
                  value={store.flightTo}
                  onChange={store.setFlightTo}
                  mode="flights"
                  useCodeValue
                />
                <FareDatePicker
                  label="Departure"
                  value={store.departureDate}
                  onChange={store.setDepartureDate}
                  fromCode={store.flightFrom}
                  toCode={store.flightTo}
                />
                <FareDatePicker
                  label="Return"
                  value={store.tripType === 'round-trip' ? store.returnDate : ''}
                  onChange={(d) => {
                    store.setTripType('round-trip');
                    store.setReturnDate(d);
                  }}
                  minDate={store.departureDate}
                  fromCode={store.flightTo}
                  toCode={store.flightFrom}
                  disabled={store.tripType === 'one-way'}
                  placeholder="Add return"
                />

                <div ref={travellerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTravellerOpen((o) => !o)}
                    aria-expanded={travellerOpen}
                    className="h-full w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] hover:border-brand-600/60 px-4 py-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
                  >
                    <span className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span>Travellers &amp; Class</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </span>
                    <span className="mt-0.5 block font-display text-[17px] font-bold leading-snug text-slate-900 dark:text-white tabular-nums">
                      {totalTravellers} {totalTravellers === 1 ? 'Traveller' : 'Travellers'}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                      {CABIN_LABELS[store.cabinClass]}
                    </span>
                  </button>

                  {travellerOpen && (
                    <div className="absolute right-0 top-full z-50 mt-2 w-[300px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] p-4 shadow-xl space-y-4">
                      {(
                        [
                          { key: 'adults', title: 'Adults', sub: '12+ years' },
                          { key: 'children', title: 'Children', sub: '2–11 years' },
                          { key: 'infants', title: 'Infants', sub: 'Under 2 years' },
                        ] as const
                      ).map((row) => (
                        <div key={row.key} className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {row.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">{row.sub}</div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              aria-label={`Decrease ${row.title}`}
                              onClick={() => adjustTraveller(row.key, -1)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                              {store.travellers[row.key]}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase ${row.title}`}
                              onClick={() => adjustTraveller(row.key, 1)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                          Cabin class
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(Object.keys(CABIN_LABELS) as CabinClass[]).map((cls) => (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => store.setCabinClass(cls)}
                              className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                                store.cabinClass === cls
                                  ? 'bg-brand-900 text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {CABIN_LABELS[cls]}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTravellerOpen(false)}
                        className="w-full rounded-lg bg-accent-500 hover:bg-accent-600 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {store.multiCitySegments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_1fr_auto] items-center"
                  >
                    <LocationAutocomplete
                      label={`Leg ${idx + 1} · From`}
                      value={seg.from}
                      onChange={(val) => store.updateMultiCitySegment(seg.id, { from: val })}
                      mode="flights"
                      useCodeValue
                      compact
                    />
                    <LocationAutocomplete
                      label={`Leg ${idx + 1} · To`}
                      value={seg.to}
                      onChange={(val) => store.updateMultiCitySegment(seg.id, { to: val })}
                      mode="flights"
                      useCodeValue
                      compact
                    />
                    <FareDatePicker
                      label="Date"
                      value={seg.date}
                      onChange={(d) => store.updateMultiCitySegment(seg.id, { date: d })}
                      fromCode={seg.from}
                      toCode={seg.to}
                    />
                    {store.multiCitySegments.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => store.removeMultiCitySegment(seg.id)}
                        aria-label={`Remove leg ${idx + 1}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : (
                      <span className="hidden sm:block w-10" />
                    )}
                  </div>
                ))}
                {store.multiCitySegments.length < 4 && (
                  <button
                    type="button"
                    onClick={store.addMultiCitySegment}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer pt-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add another city
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Fare type:
                </span>
                {FARE_TYPES.map((ft) => {
                  const selected = store.fareType === ft.id;
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => store.setFareType(ft.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'border-brand-900 bg-brand-50 text-brand-900 font-semibold dark:border-sky-400 dark:bg-brand-900/40 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 hover:border-slate-300 dark:text-slate-300'
                      }`}
                    >
                      {ft.label}
                      <span className="hidden sm:inline text-slate-400 dark:text-slate-400 font-normal">
                        {' '}· {ft.note}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent-500"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.flights}</span>
              </button>
            </div>
          </div>
        )}

        {/* HOTELS TAB */}
        {store.activeMode === 'hotels' && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.15fr] items-stretch">
              <LocationAutocomplete
                label="City, locality or destination"
                value={store.hotelCity}
                onChange={store.setHotelCity}
                mode="hotels"
              />
              <FareDatePicker
                label="Check-in"
                value={store.checkIn}
                onChange={store.setCheckIn}
                showFareHints={false}
              />
              <FareDatePicker
                label="Check-out"
                value={store.checkOut}
                onChange={store.setCheckOut}
                minDate={store.checkIn}
                showFareHints={false}
              />
              <div ref={roomsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setRoomsOpen((o) => !o)}
                  className="h-full w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] hover:border-brand-600/60 px-4 py-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span>Rooms &amp; Guests</span>
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="mt-0.5 block font-display text-[17px] font-bold leading-snug text-slate-900 dark:text-white tabular-nums">
                    {store.hotelRooms.length} {store.hotelRooms.length === 1 ? 'Room' : 'Rooms'},{' '}
                    {totalHotelAdults + totalHotelChildren} Guests
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {totalHotelAdults} adults · {totalHotelChildren} children
                  </span>
                </button>
                {roomsOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-[300px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] p-4 shadow-xl space-y-3">
                    {store.hotelRooms.map((room, idx) => (
                      <div key={idx} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            Room {idx + 1}
                          </span>
                          {store.hotelRooms.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                store.setHotelRooms(store.hotelRooms.filter((_, i) => i !== idx))
                              }
                              className="text-xs text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-slate-600 dark:text-slate-300">Adults</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                store.setHotelRooms(
                                  store.hotelRooms.map((r, i) =>
                                    i === idx ? { ...r, adults: Math.max(1, r.adults - 1) } : r,
                                  ),
                                )
                              }
                              className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-4 text-center font-mono tabular-nums">{room.adults}</span>
                            <button
                              type="button"
                              onClick={() =>
                                store.setHotelRooms(
                                  store.hotelRooms.map((r, i) =>
                                    i === idx ? { ...r, adults: Math.min(4, r.adults + 1) } : r,
                                  ),
                                )
                              }
                              className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 dark:text-slate-300">Children</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                store.setHotelRooms(
                                  store.hotelRooms.map((r, i) =>
                                    i === idx ? { ...r, children: Math.max(0, r.children - 1) } : r,
                                  ),
                                )
                              }
                              className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-4 text-center font-mono tabular-nums">{room.children}</span>
                            <button
                              type="button"
                              onClick={() =>
                                store.setHotelRooms(
                                  store.hotelRooms.map((r, i) =>
                                    i === idx ? { ...r, children: Math.min(3, r.children + 1) } : r,
                                  ),
                                )
                              }
                              className="h-7 w-7 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-2">
                      {store.hotelRooms.length < 4 ? (
                        <button
                          type="button"
                          onClick={() =>
                            store.setHotelRooms([...store.hotelRooms, { adults: 2, children: 0 }])
                          }
                          className="text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
                        >
                          + Add room
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => setRoomsOpen(false)}
                        className="rounded-lg bg-accent-500 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Free cancellation available on most stays · Pay via UPI, card or netbanking
              </span>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white cursor-pointer w-full sm:w-auto"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.hotels}</span>
              </button>
            </div>
          </div>
        )}

        {/* HOLIDAYS TAB */}
        {store.activeMode === 'holidays' && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <LocationAutocomplete
                label="Destination"
                value={store.holidayDestination}
                onChange={store.setHolidayDestination}
                mode="holidays"
              />
              <LocationAutocomplete
                label="Departure city"
                value={store.holidayDepartureCity}
                onChange={store.setHolidayDepartureCity}
                mode="holidays"
              />
              <label className="block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-4 py-3">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Duration
                </span>
                <select
                  value={store.holidayDuration}
                  onChange={(e) =>
                    store.setHolidayDuration(e.target.value as 'any' | 'short' | 'medium' | 'long')
                  }
                  className="mt-1 w-full bg-transparent font-display text-[17px] font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value="any" className="text-slate-900">Any duration</option>
                  <option value="short" className="text-slate-900">3–4 Nights</option>
                  <option value="medium" className="text-slate-900">5–6 Nights</option>
                  <option value="long" className="text-slate-900">7+ Nights</option>
                </select>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Flexible departure dates
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                12 curated itineraries across India, Dubai, Singapore, Bali &amp; Thailand
              </span>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white cursor-pointer w-full sm:w-auto"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.holidays}</span>
              </button>
            </div>
          </div>
        )}

        {/* TRAINS TAB */}
        {store.activeMode === 'trains' && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.2fr_auto_1.2fr_1fr_1fr] items-stretch">
              <LocationAutocomplete
                label="From station"
                value={store.trainFrom}
                onChange={store.setTrainFrom}
                mode="trains"
                useStationCode
              />
              <div className="hidden lg:flex items-center justify-center -mx-2 z-10">
                <button
                  type="button"
                  onClick={store.swapTrainStations}
                  aria-label="Swap stations"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] text-brand-900 dark:text-sky-300 cursor-pointer shadow-sm"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>
              <LocationAutocomplete
                label="To station"
                value={store.trainTo}
                onChange={store.setTrainTo}
                mode="trains"
                useStationCode
              />
              <FareDatePicker
                label="Journey date"
                value={store.trainDate}
                onChange={store.setTrainDate}
                showFareHints={false}
              />
              <label className="block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-4 py-3">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Class &amp; Quota
                </span>
                <select
                  value={store.trainClass}
                  onChange={(e) => store.setTrainClass(e.target.value)}
                  className="mt-1 w-full bg-transparent font-display text-[17px] font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value="ALL" className="text-slate-900">All Classes</option>
                  <option value="1A" className="text-slate-900">AC First (1A)</option>
                  <option value="2A" className="text-slate-900">AC 2-Tier (2A)</option>
                  <option value="3A" className="text-slate-900">AC 3-Tier (3A)</option>
                  <option value="CC" className="text-slate-900">Chair Car (CC)</option>
                  <option value="SL" className="text-slate-900">Sleeper (SL)</option>
                </select>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {store.trainQuota} quota
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['General', 'Tatkal', 'Senior Citizen'] as const).map((quota) => (
                  <button
                    key={quota}
                    type="button"
                    onClick={() => store.setTrainQuota(quota)}
                    className={`rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                      store.trainQuota === quota
                        ? 'border-brand-900 bg-brand-50 text-brand-900 font-semibold dark:border-sky-400 dark:bg-brand-900/40 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {quota}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white cursor-pointer w-full sm:w-auto"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.trains}</span>
              </button>
            </div>
          </div>
        )}

        {/* CABS TAB */}
        {store.activeMode === 'cabs' && (
          <div className="mt-5 space-y-4">
            <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1">
              {(
                [
                  { id: 'outstation-one-way', label: 'Outstation One-way' },
                  { id: 'outstation-round', label: 'Outstation Round-trip' },
                  { id: 'airport', label: 'Airport Transfer' },
                  { id: 'hourly', label: 'Hourly Rental' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => store.setCabTripType(item.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    store.cabTripType === item.id
                      ? 'bg-white dark:bg-[#101B31] text-brand-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              <LocationAutocomplete label="Pickup city" value={store.cabFrom} onChange={store.setCabFrom} mode="cabs" />
              {store.cabTripType !== 'hourly' && (
                <LocationAutocomplete label="Drop city" value={store.cabTo} onChange={store.setCabTo} mode="cabs" />
              )}
              <FareDatePicker label="Pickup date" value={store.cabDate} onChange={store.setCabDate} showFareHints={false} />
              <label className="block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-4 py-3">
                <span className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>Pickup time</span>
                  <Clock className="h-3.5 w-3.5" />
                </span>
                <input
                  type="time"
                  value={store.cabTime}
                  onChange={(e) => store.setCabTime(e.target.value)}
                  className="mt-1 w-full bg-transparent font-display text-[17px] font-bold text-slate-900 dark:text-white focus:outline-none tabular-nums"
                />
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Verified chauffeurs
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Clean hatchbacks, EV sedans, Innova Crysta &amp; Urbania tempo travellers
              </span>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white cursor-pointer w-full sm:w-auto"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.cabs}</span>
              </button>
            </div>
          </div>
        )}

        {/* BUS TAB */}
        {store.activeMode === 'bus' && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.2fr_auto_1.2fr_1fr_1fr] items-stretch">
              <LocationAutocomplete label="From" value={store.busFrom} onChange={store.setBusFrom} mode="bus" />
              <div className="hidden lg:flex items-center justify-center -mx-2 z-10">
                <button
                  type="button"
                  onClick={store.swapBusCities}
                  aria-label="Swap bus cities"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] text-brand-900 dark:text-sky-300 cursor-pointer shadow-sm"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>
              <LocationAutocomplete label="To" value={store.busTo} onChange={store.setBusTo} mode="bus" />
              <FareDatePicker label="Journey date" value={store.busDate} onChange={store.setBusDate} showFareHints={false} />
              <label className="block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-4 py-3">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Seat type
                </span>
                <select
                  value={store.busFilter}
                  onChange={(e) => store.setBusFilter(e.target.value as 'all' | 'ac-sleeper' | 'ac-seater' | 'electric')}
                  className="mt-1 w-full bg-transparent font-display text-[17px] font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value="all" className="text-slate-900">All Buses</option>
                  <option value="ac-sleeper" className="text-slate-900">AC Sleeper</option>
                  <option value="ac-seater" className="text-slate-900">AC Seater</option>
                  <option value="electric" className="text-slate-900">Electric AC</option>
                </select>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Live bus tracking
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Top-rated Volvo, Bharat Benz, and zero-emission electric coaches
              </span>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-8 text-sm font-bold text-white cursor-pointer w-full sm:w-auto"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchButton.bus}</span>
              </button>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {store.recentSearches.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
              {t.recentSearches}:
            </span>
            {store.recentSearches.map((rs) => (
              <button
                key={rs.id}
                type="button"
                onClick={() => navigate(`/${rs.mode}?${rs.queryString}`)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 hover:bg-brand-50 dark:bg-slate-800/70 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <span className="font-semibold">{rs.summary}</span>
                <span className="text-slate-400 hidden sm:inline">· {rs.subtitle}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={store.clearRecentSearches}
              className="ml-auto text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {t.clear}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
