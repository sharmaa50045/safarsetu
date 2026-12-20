export type TravelMode = 'flights' | 'hotels' | 'holidays' | 'trains' | 'cabs' | 'bus';

export type TripType = 'one-way' | 'round-trip' | 'multi-city';

export type CabinClass = 'economy' | 'premium-economy' | 'business' | 'first';

export type FareType = 'regular' | 'student' | 'senior';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';

export type LanguageCode = 'en' | 'hi';

export interface LocationOption {
  code: string;
  city: string;
  country: string;
  countryCode: string;
  airportName: string;
  stationCode?: string;
  stationName?: string;
  state?: string;
  popular: boolean;
  international: boolean;
}

export interface FlightSegmentInput {
  id: string;
  from: string;
  to: string;
  date: string;
}

export interface TravellerCount {
  adults: number;
  children: number;
  infants: number;
}

export interface HotelRoomGuest {
  adults: number;
  children: number;
}

export interface Flight {
  id: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  fromCode: string;
  fromCity: string;
  toCode: string;
  toCity: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  stopCity?: string;
  aircraft: string;
  basePriceInr: number;
  seatsLeft: number;
  refundable: boolean;
  cabinBaggageKg: number;
  checkInBaggageKg: number;
  mealIncluded: boolean;
  tags: string[];
}

export interface HotelMealPlan {
  id: 'room-only' | 'breakfast' | 'half-board';
  label: string;
  addonPerNightInr: number;
}

export interface HotelRoom {
  id: string;
  name: string;
  areaSqft: number;
  bedType: string;
  maxAdults: number;
  maxChildren: number;
  basePricePerNightInr: number;
  roomsLeft: number;
  features: string[];
  mealPlans: HotelMealPlan[];
}

export interface HotelReview {
  id: string;
  author: string;
  city: string;
  travellerType: 'Family' | 'Couple' | 'Solo' | 'Business';
  rating: number;
  date: string;
  title: string;
  comment: string;
  helpfulCount: number;
}

export interface HotelPolicies {
  checkIn: string;
  checkOut: string;
  cancellation: string;
  idProof: string;
  children: string;
  pets: string;
}

export interface Hotel {
  id: string;
  name: string;
  city: string;
  locality: string;
  state: string;
  starRating: number;
  guestRating: number;
  reviewCount: number;
  pricePerNightInr: number;
  originalPriceInr: number;
  amenities: string[];
  propertyType: 'Resort' | 'Heritage' | 'Boutique' | 'Business' | 'Homestay';
  imageUrl?: string;
  gallery?: string[];
  accentTheme: 'coastal' | 'heritage' | 'mountain' | 'backwater' | 'skyline' | 'forest';
  freeCancellation: boolean;
  payAtHotel?: boolean;
  breakfastIncluded: boolean;
  coordinates: { lat: number; lng: number };
  description: string;
  rooms?: HotelRoom[];
  reviews?: HotelReview[];
  policies?: HotelPolicies;
}

export type PackageTheme = 'Honeymoon' | 'Family' | 'Adventure' | 'Heritage' | 'Wellness';

export interface HolidayPackage {
  id: string;
  title: string;
  destination: string;
  departureCity: string;
  region: 'Domestic' | 'International';
  theme?: PackageTheme;
  hotelsCovered?: { name: string; city: string; starRating: number; nights: number }[];
  nights: number;
  days: number;
  startingPriceInr: number;
  originalPriceInr: number;
  rating: number;
  reviews: number;
  highlights: string[];
  inclusions: string[];
  exclusions: string[];
  bestSeason: string;
  imageUrl?: string;
  accentTheme: 'coastal' | 'heritage' | 'mountain' | 'backwater' | 'skyline' | 'forest';
  itinerary: { day: number; title: string; summary: string }[];
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface TrainRoute {
  id: string;
  trainNumber: string;
  trainName: string;
  fromCode: string;
  fromCity: string;
  toCode: string;
  toCity: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  classes: { code: string; fareInr: number; availability: string }[];
  runsOn: string[];
}

export interface CabOption {
  id: string;
  vehicleType: string;
  modelExamples: string;
  seats: number;
  bags: number;
  ac: boolean;
  baseRatePerKmInr: number;
  airportBaseFareInr: number;
  fuelType: string;
}

export interface BusRoute {
  id: string;
  operator: string;
  busType: string;
  fromCity: string;
  toCity: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  fareInr: number;
  rating: number;
  seatsAvailable: number;
  amenities: string[];
}

export type OfferCategory = 'all' | 'flights' | 'hotels' | 'holidays' | 'bank';

export interface OfferDeal {
  id: string;
  code: string;
  title: string;
  titleHi: string;
  subtitle: string;
  category: Exclude<OfferCategory, 'all'>;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxDiscountInr: number;
  minBookingInr: number;
  validUntil: string;
  terms: string;
  tone: 'blue' | 'saffron' | 'teal' | 'slate';
}

export interface DestinationHighlight {
  id: string;
  city: string;
  code: string;
  stateOrCountry: string;
  tagline: string;
  startingFareInr: number;
  staysCount: number;
  bestTime: string;
  imageUrl?: string;
  accentTheme: 'coastal' | 'heritage' | 'mountain' | 'backwater' | 'skyline' | 'forest';
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  city: string;
  route: string;
  rating: number;
  quote: string;
  date: string;
}

export interface FareCalendarDay {
  date: string;
  day: number;
  fareInr: number;
  tier: 'low' | 'mid' | 'high';
}

export interface RecentSearch {
  id: string;
  mode: TravelMode;
  summary: string;
  subtitle: string;
  queryString: string;
  timestamp: number;
}

export interface PriceBreakdown {
  baseFareInr: number;
  cabinMultiplier: number;
  subtotalInr: number;
  fareTypeDiscountInr: number;
  taxesAndFeesInr: number;
  addOnsInr: number;
  couponDiscountInr: number;
  totalInr: number;
  couponApplied?: string;
  couponMessage?: string;
}
