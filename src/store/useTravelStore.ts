import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CabinClass,
  CurrencyCode,
  FareType,
  FlightSegmentInput,
  HotelRoomGuest,
  LanguageCode,
  RecentSearch,
  TravelMode,
  TravellerCount,
  TripType,
} from '../types/travel.ts';

function addDaysIso(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface TravelState {
  activeMode: TravelMode;
  language: LanguageCode;
  currency: CurrencyCode;
  darkMode: boolean;

  // Flights
  tripType: TripType;
  flightFrom: string;
  flightTo: string;
  departureDate: string;
  returnDate: string;
  multiCitySegments: FlightSegmentInput[];
  travellers: TravellerCount;
  cabinClass: CabinClass;
  fareType: FareType;

  // Hotels
  hotelCity: string;
  checkIn: string;
  checkOut: string;
  hotelRooms: HotelRoomGuest[];

  // Holidays
  holidayDestination: string;
  holidayDepartureCity: string;
  holidayDuration: 'any' | 'short' | 'medium' | 'long';

  // Trains
  trainFrom: string;
  trainTo: string;
  trainDate: string;
  trainClass: string;
  trainQuota: 'General' | 'Tatkal' | 'Senior Citizen';

  // Cabs
  cabTripType: 'outstation-one-way' | 'outstation-round' | 'airport' | 'hourly';
  cabFrom: string;
  cabTo: string;
  cabDate: string;
  cabTime: string;

  // Bus
  busFrom: string;
  busTo: string;
  busDate: string;
  busFilter: 'all' | 'ac-sleeper' | 'ac-seater' | 'electric';

  // Personalization
  wishlistIds: string[];
  recentSearches: RecentSearch[];
  toastMessage: string | null;
  authModalOpen: boolean;

  // Actions
  setActiveMode: (mode: TravelMode) => void;
  setLanguage: (lang: LanguageCode) => void;
  setCurrency: (currency: CurrencyCode) => void;
  toggleDarkMode: () => void;
  setTripType: (tripType: TripType) => void;
  setFlightFrom: (code: string) => void;
  setFlightTo: (code: string) => void;
  swapFlightCities: () => void;
  setDepartureDate: (date: string) => void;
  setReturnDate: (date: string) => void;
  updateMultiCitySegment: (id: string, patch: Partial<FlightSegmentInput>) => void;
  addMultiCitySegment: () => void;
  removeMultiCitySegment: (id: string) => void;
  setTravellers: (travellers: TravellerCount) => void;
  setCabinClass: (cabinClass: CabinClass) => void;
  setFareType: (fareType: FareType) => void;
  setHotelCity: (city: string) => void;
  setCheckIn: (date: string) => void;
  setCheckOut: (date: string) => void;
  setHotelRooms: (rooms: HotelRoomGuest[]) => void;
  setHolidayDestination: (dest: string) => void;
  setHolidayDepartureCity: (city: string) => void;
  setHolidayDuration: (duration: 'any' | 'short' | 'medium' | 'long') => void;
  setTrainFrom: (code: string) => void;
  setTrainTo: (code: string) => void;
  swapTrainStations: () => void;
  setTrainDate: (date: string) => void;
  setTrainClass: (cls: string) => void;
  setTrainQuota: (quota: 'General' | 'Tatkal' | 'Senior Citizen') => void;
  setCabTripType: (t: 'outstation-one-way' | 'outstation-round' | 'airport' | 'hourly') => void;
  setCabFrom: (city: string) => void;
  setCabTo: (city: string) => void;
  setCabDate: (date: string) => void;
  setCabTime: (time: string) => void;
  setBusFrom: (city: string) => void;
  setBusTo: (city: string) => void;
  swapBusCities: () => void;
  setBusDate: (date: string) => void;
  setBusFilter: (filter: 'all' | 'ac-sleeper' | 'ac-seater' | 'electric') => void;
  toggleWishlist: (id: string) => void;
  addRecentSearch: (entry: Omit<RecentSearch, 'id' | 'timestamp'>) => void;
  clearRecentSearches: () => void;
  showToast: (msg: string | null) => void;
  setAuthModalOpen: (open: boolean) => void;
}

export const useTravelStore = create<TravelState>()(
  persist(
    (set, get) => ({
      activeMode: 'flights',
      language: 'en',
      currency: 'INR',
      darkMode: false,

      tripType: 'one-way',
      flightFrom: 'DEL',
      flightTo: 'BOM',
      departureDate: addDaysIso(7),
      returnDate: addDaysIso(12),
      multiCitySegments: [
        { id: 'seg-1', from: 'DEL', to: 'BOM', date: addDaysIso(7) },
        { id: 'seg-2', from: 'BOM', to: 'GOI', date: addDaysIso(10) },
      ],
      travellers: { adults: 1, children: 0, infants: 0 },
      cabinClass: 'economy',
      fareType: 'regular',

      hotelCity: 'Goa',
      checkIn: addDaysIso(7),
      checkOut: addDaysIso(10),
      hotelRooms: [{ adults: 2, children: 0 }],

      holidayDestination: 'Kerala',
      holidayDepartureCity: 'New Delhi',
      holidayDuration: 'any',

      trainFrom: 'NDLS',
      trainTo: 'JP',
      trainDate: addDaysIso(5),
      trainClass: '3A',
      trainQuota: 'General',

      cabTripType: 'outstation-one-way',
      cabFrom: 'New Delhi',
      cabTo: 'Jaipur',
      cabDate: addDaysIso(4),
      cabTime: '08:00',

      busFrom: 'New Delhi',
      busTo: 'Jaipur',
      busDate: addDaysIso(3),
      busFilter: 'all',

      wishlistIds: [],
      recentSearches: [],
      toastMessage: null,
      authModalOpen: false,

      setActiveMode: (activeMode) => set({ activeMode }),
      setLanguage: (language) => set({ language }),
      setCurrency: (currency) => set({ currency }),
      toggleDarkMode: () =>
        set((state) => {
          const next = !state.darkMode;
          if (typeof document !== 'undefined') {
            document.documentElement.classList.toggle('dark', next);
          }
          return { darkMode: next };
        }),
      setTripType: (tripType) => set({ tripType }),
      setFlightFrom: (flightFrom) => set({ flightFrom }),
      setFlightTo: (flightTo) => set({ flightTo }),
      swapFlightCities: () =>
        set((s) => ({ flightFrom: s.flightTo, flightTo: s.flightFrom })),
      setDepartureDate: (departureDate) =>
        set((s) => ({
          departureDate,
          returnDate: s.returnDate < departureDate ? departureDate : s.returnDate,
        })),
      setReturnDate: (returnDate) => set({ returnDate }),
      updateMultiCitySegment: (id, patch) =>
        set((s) => ({
          multiCitySegments: s.multiCitySegments.map((seg) =>
            seg.id === id ? { ...seg, ...patch } : seg,
          ),
        })),
      addMultiCitySegment: () =>
        set((s) => {
          if (s.multiCitySegments.length >= 4) return s;
          const prev = s.multiCitySegments[s.multiCitySegments.length - 1];
          return {
            multiCitySegments: [
              ...s.multiCitySegments,
              {
                id: `seg-${Date.now()}`,
                from: prev ? prev.to : 'DEL',
                to: prev?.to === 'BLR' ? 'DEL' : 'BLR',
                date: addDaysIso(14),
              },
            ],
          };
        }),
      removeMultiCitySegment: (id) =>
        set((s) => ({
          multiCitySegments:
            s.multiCitySegments.length <= 2
              ? s.multiCitySegments
              : s.multiCitySegments.filter((seg) => seg.id !== id),
        })),
      setTravellers: (travellers) => set({ travellers }),
      setCabinClass: (cabinClass) => set({ cabinClass }),
      setFareType: (fareType) => set({ fareType }),
      setHotelCity: (hotelCity) => set({ hotelCity }),
      setCheckIn: (checkIn) =>
        set((s) => ({
          checkIn,
          checkOut: s.checkOut <= checkIn ? addDaysIso(2) : s.checkOut,
        })),
      setCheckOut: (checkOut) => set({ checkOut }),
      setHotelRooms: (hotelRooms) => set({ hotelRooms }),
      setHolidayDestination: (holidayDestination) => set({ holidayDestination }),
      setHolidayDepartureCity: (holidayDepartureCity) => set({ holidayDepartureCity }),
      setHolidayDuration: (holidayDuration) => set({ holidayDuration }),
      setTrainFrom: (trainFrom) => set({ trainFrom }),
      setTrainTo: (trainTo) => set({ trainTo }),
      swapTrainStations: () => set((s) => ({ trainFrom: s.trainTo, trainTo: s.trainFrom })),
      setTrainDate: (trainDate) => set({ trainDate }),
      setTrainClass: (trainClass) => set({ trainClass }),
      setTrainQuota: (trainQuota) => set({ trainQuota }),
      setCabTripType: (cabTripType) => set({ cabTripType }),
      setCabFrom: (cabFrom) => set({ cabFrom }),
      setCabTo: (cabTo) => set({ cabTo }),
      setCabDate: (cabDate) => set({ cabDate }),
      setCabTime: (cabTime) => set({ cabTime }),
      setBusFrom: (busFrom) => set({ busFrom }),
      setBusTo: (busTo) => set({ busTo }),
      swapBusCities: () => set((s) => ({ busFrom: s.busTo, busTo: s.busFrom })),
      setBusDate: (busDate) => set({ busDate }),
      setBusFilter: (busFilter) => set({ busFilter }),
      toggleWishlist: (id) =>
        set((s) => {
          const exists = s.wishlistIds.includes(id);
          const next = exists ? s.wishlistIds.filter((item) => item !== id) : [...s.wishlistIds, id];
          return {
            wishlistIds: next,
            toastMessage: exists ? 'Removed from saved list.' : 'Saved to your wishlist.',
          };
        }),
      addRecentSearch: (entry) =>
        set((s) => {
          const deduped = s.recentSearches.filter(
            (r) => !(r.mode === entry.mode && r.summary === entry.summary),
          );
          return {
            recentSearches: [
              { ...entry, id: `rs-${Date.now()}`, timestamp: Date.now() },
              ...deduped,
            ].slice(0, 5),
          };
        }),
      clearRecentSearches: () => set({ recentSearches: [] }),
      showToast: (toastMessage) => set({ toastMessage }),
      setAuthModalOpen: (authModalOpen) => set({ authModalOpen }),
    }),
    {
      name: 'safarsetu-preferences',
      partialize: (state) => ({
        language: state.language,
        currency: state.currency,
        darkMode: state.darkMode,
        wishlistIds: state.wishlistIds,
        recentSearches: state.recentSearches,
      }),
      onRehydrateStorage: () => (state) => {
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', Boolean(state?.darkMode));
        }
      },
    },
  ),
);
