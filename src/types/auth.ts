export type UserRole = 'USER' | 'ADMIN';

export interface UserPreferences {
  bookingAlerts: boolean;
  offerAlerts: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
  language: 'en' | 'hi';
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';
}

export interface SafeUserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatarUrl: string | null;
  emailVerified: boolean;
  mobileVerified: boolean;
  referralCode: string;
  authProvider: 'local' | 'google' | 'otp';
  preferences: UserPreferences;
  walletBalancePaise: number;
  rewardPoints: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedTravellerRecord {
  id: string;
  userId: string;
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  nationality: string;
  passportMasked?: string; // e.g. "••••••9104" — encrypted value stays server-side
  hasPassport: boolean;
  passportExpiry?: string;
  mealPreference?: string;
  createdAt: string;
}

export interface WalletTransactionRecord {
  id: string;
  userId: string;
  txType: 'credit' | 'debit';
  amountPaise: number;
  pointsDelta: number;
  description: string;
  bookingId?: string;
  createdAt: string;
}

export interface WishlistItemRecord {
  id: string;
  userId: string;
  itemType: 'hotel' | 'package' | 'flight';
  itemId: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  savedPriceInr: number;
  currentPriceInr: number;
  priceDropped: boolean;
  createdAt: string;
}

export interface SavedPaymentMethodRecord {
  id: string;
  userId: string;
  methodType: 'upi' | 'card';
  label: string;
  upiId?: string;
  cardBrand?: string;
  cardLast4?: string;
  cardExpiry?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface UserReviewRecord {
  id: string;
  userId: string;
  userName: string;
  itemType: 'hotel' | 'flight' | 'package';
  itemId: string;
  bookingId?: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface UserNotificationRecord {
  id: string;
  userId: string;
  category: 'booking' | 'offer' | 'security' | 'wallet';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  reference: string;
  userId: string;
  bookingId?: string;
  subject: string;
  category: 'booking' | 'refund' | 'payment' | 'account' | 'other';
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  action: string;
  status: 'SUCCESS' | 'FAILURE';
  ip: string;
  detail?: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
