import type { Flight, HolidayPackage, Hotel, LocationOption } from '../types/travel.ts';

export function matchLocations(
  locations: LocationOption[],
  query: string,
  options?: { trainsOnly?: boolean; limit?: number },
): LocationOption[] {
  const q = query.trim().toLowerCase();
  const limit = options?.limit ?? 8;
  const pool = options?.trainsOnly ? locations.filter((l) => Boolean(l.stationCode)) : locations;

  if (!q) {
    return pool.filter((l) => l.popular).slice(0, limit);
  }

  const scored = pool
    .map((loc) => {
      const code = loc.code.toLowerCase();
      const city = loc.city.toLowerCase();
      const stationCode = (loc.stationCode || '').toLowerCase();
      const airport = loc.airportName.toLowerCase();
      const country = loc.country.toLowerCase();
      let score = 0;

      if (code === q || stationCode === q) score += 100;
      else if (city.startsWith(q)) score += 80;
      else if (code.startsWith(q) || stationCode.startsWith(q)) score += 70;
      else if (city.includes(q)) score += 50;
      else if (airport.includes(q) || country.includes(q)) score += 25;

      if (loc.popular) score += 5;
      return { loc, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((e) => e.loc);
}

export type TimeSlot = 'all' | 'morning' | 'afternoon' | 'evening' | 'night';

export interface FlightFilterCriteria {
  from?: string;
  to?: string;
  maxStops?: number | null;
  allowedStops?: number[];
  airlines?: string[];
  minPrice?: number;
  maxPrice?: number;
  departureSlot?: TimeSlot;
  arrivalSlot?: TimeSlot;
  refundableOnly?: boolean;
  sort?: 'price_asc' | 'price_desc' | 'duration' | 'departure';
}

function getHour(timeStr: string): number {
  const [h] = timeStr.split(':');
  return Number(h) || 0;
}

function matchesTimeSlot(timeStr: string, slot: TimeSlot): boolean {
  if (slot === 'all') return true;
  const hour = getHour(timeStr);
  if (slot === 'morning') return hour >= 5 && hour < 12;
  if (slot === 'afternoon') return hour >= 12 && hour < 17;
  if (slot === 'evening') return hour >= 17 && hour < 21;
  return hour >= 21 || hour < 5;
}

export function filterAndSortFlights(flights: Flight[], criteria: FlightFilterCriteria): Flight[] {
  const from = (criteria.from || '').trim().toUpperCase();
  const to = (criteria.to || '').trim().toUpperCase();
  const allowedAirlines = (criteria.airlines || []).map((a) => a.toLowerCase());

  const filtered = flights.filter((f) => {
    if (from && f.fromCode !== from && !f.fromCity.toLowerCase().includes(from.toLowerCase())) {
      return false;
    }
    if (to && f.toCode !== to && !f.toCity.toLowerCase().includes(to.toLowerCase())) {
      return false;
    }
    if (criteria.maxStops !== undefined && criteria.maxStops !== null && f.stops > criteria.maxStops) {
      return false;
    }
    if (criteria.allowedStops && criteria.allowedStops.length > 0) {
      const stopBucket = f.stops >= 2 ? 2 : f.stops;
      if (!criteria.allowedStops.includes(stopBucket)) return false;
    }
    if (allowedAirlines.length > 0 && !allowedAirlines.includes(f.airline.toLowerCase())) {
      return false;
    }
    if (criteria.minPrice !== undefined && f.basePriceInr < criteria.minPrice) {
      return false;
    }
    if (criteria.maxPrice !== undefined && f.basePriceInr > criteria.maxPrice) {
      return false;
    }
    if (criteria.departureSlot && !matchesTimeSlot(f.departureTime, criteria.departureSlot)) {
      return false;
    }
    if (criteria.arrivalSlot && !matchesTimeSlot(f.arrivalTime, criteria.arrivalSlot)) {
      return false;
    }
    if (criteria.refundableOnly && !f.refundable) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  const sortMode = criteria.sort || 'price_asc';
  if (sortMode === 'price_desc') sorted.sort((a, b) => b.basePriceInr - a.basePriceInr);
  else if (sortMode === 'duration') sorted.sort((a, b) => a.durationMinutes - b.durationMinutes);
  else if (sortMode === 'departure') sorted.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
  else sorted.sort((a, b) => a.basePriceInr - b.basePriceInr);

  return sorted;
}

export interface HotelFilterCriteria {
  city?: string;
  minStars?: number;
  minRating?: number;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  locality?: string;
  freeCancelOnly?: boolean;
  payAtHotelOnly?: boolean;
  sort?: 'popularity' | 'rating' | 'price_asc' | 'price_desc';
}

export function filterAndSortHotels(hotels: Hotel[], criteria: HotelFilterCriteria): Hotel[] {
  const city = (criteria.city || '').trim().toLowerCase();
  const locality = (criteria.locality || '').trim().toLowerCase();
  const reqAmenities = (criteria.amenities || []).map((a) => a.toLowerCase());

  const filtered = hotels.filter((h) => {
    if (
      city &&
      !h.city.toLowerCase().includes(city) &&
      !h.locality.toLowerCase().includes(city) &&
      !h.state.toLowerCase().includes(city)
    ) {
      return false;
    }
    if (locality && !h.locality.toLowerCase().includes(locality)) return false;
    if (criteria.minStars && h.starRating < criteria.minStars) return false;
    if (criteria.minRating && h.guestRating < criteria.minRating) return false;
    if (criteria.minPrice !== undefined && h.pricePerNightInr < criteria.minPrice) return false;
    if (criteria.maxPrice !== undefined && h.pricePerNightInr > criteria.maxPrice) return false;
    if (criteria.freeCancelOnly && !h.freeCancellation) return false;
    if (criteria.payAtHotelOnly && !h.payAtHotel) return false;
    if (reqAmenities.length > 0) {
      const hotelAmenities = h.amenities.map((a) => a.toLowerCase());
      const allMatch = reqAmenities.every((req) => hotelAmenities.some((ha) => ha.includes(req)));
      if (!allMatch) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (criteria.sort === 'price_asc') sorted.sort((a, b) => a.pricePerNightInr - b.pricePerNightInr);
  else if (criteria.sort === 'price_desc') sorted.sort((a, b) => b.pricePerNightInr - a.pricePerNightInr);
  else if (criteria.sort === 'popularity') sorted.sort((a, b) => b.reviewCount - a.reviewCount);
  else sorted.sort((a, b) => b.guestRating - a.guestRating);

  return sorted;
}

export interface PackageFilterCriteria {
  destination?: string;
  region?: string;
  duration?: 'any' | 'short' | 'medium' | 'long';
  theme?: string;
  maxPrice?: number;
  sort?: 'popular' | 'price_asc' | 'price_desc' | 'rating';
}

export function filterAndSortPackages(
  packages: HolidayPackage[],
  criteria: PackageFilterCriteria,
): HolidayPackage[] {
  const dest = (criteria.destination || '').trim().toLowerCase();
  const region = (criteria.region || '').trim().toLowerCase();
  const theme = (criteria.theme || '').trim().toLowerCase();

  const filtered = packages.filter((p) => {
    if (
      dest &&
      !p.destination.toLowerCase().includes(dest) &&
      !p.title.toLowerCase().includes(dest)
    ) {
      return false;
    }
    if (region && region !== 'all' && p.region.toLowerCase() !== region) return false;
    if (theme && theme !== 'all' && (p.theme || '').toLowerCase() !== theme) return false;
    if (criteria.duration === 'short' && p.nights > 4) return false;
    if (criteria.duration === 'medium' && (p.nights < 5 || p.nights > 6)) return false;
    if (criteria.duration === 'long' && p.nights < 7) return false;
    if (criteria.maxPrice !== undefined && p.startingPriceInr > criteria.maxPrice) return false;
    return true;
  });

  const sorted = [...filtered];
  if (criteria.sort === 'price_asc') sorted.sort((a, b) => a.startingPriceInr - b.startingPriceInr);
  else if (criteria.sort === 'price_desc') sorted.sort((a, b) => b.startingPriceInr - a.startingPriceInr);
  else if (criteria.sort === 'rating') sorted.sort((a, b) => b.rating - a.rating);
  else sorted.sort((a, b) => b.reviews - a.reviews);

  return sorted;
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number,
): { items: T[]; page: number; pageSize: number; total: number; totalPages: number } {
  const safePageSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages,
  };
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}
