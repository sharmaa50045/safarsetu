export type AdminRole =
  | 'SUPER_ADMIN'
  | 'OPERATIONS'
  | 'CONTENT_MANAGER'
  | 'FINANCE'
  | 'SUPPORT_AGENT';

export type AdminPermission =
  | 'dashboard:view'
  | 'flights:read'
  | 'flights:write'
  | 'hotels:read'
  | 'hotels:write'
  | 'packages:read'
  | 'packages:write'
  | 'bookings:read'
  | 'bookings:write'
  | 'finance:read'
  | 'finance:write'
  | 'users:read'
  | 'users:write'
  | 'offers:read'
  | 'offers:write'
  | 'cms:read'
  | 'cms:write'
  | 'reviews:read'
  | 'reviews:write'
  | 'support:read'
  | 'support:write'
  | 'notifications:read'
  | 'notifications:write'
  | 'reports:read'
  | 'settings:read'
  | 'settings:write'
  | 'audit:read'
  | 'admin_users:write';

export interface SafeAdminUser {
  id: string;
  fullName: string;
  email: string;
  role: AdminRole;
  permissions: AdminPermission[];
  twoFactorEnabled: boolean;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  ip: string;
  createdAt: string;
}

export interface AdminBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  imageUrl: string;
  placement: 'hero' | 'carousel' | 'promo';
  startDate: string;
  endDate: string;
  active: boolean;
  sortOrder: number;
}

export interface CmsPage {
  id: string;
  slug: string;
  title: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  status: 'published' | 'draft';
  updatedAt: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  author: string;
  category: string;
  coverImage?: string;
  seoTitle: string;
  seoDescription: string;
  status: 'published' | 'draft';
  publishedAt: string;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  active: boolean;
  sortOrder: number;
}

export interface BroadcastRecord {
  id: string;
  channel: 'email' | 'push' | 'sms';
  segment: 'all_users' | 'recent_bookers' | 'high_value' | 'unverified';
  subject: string;
  bodyTemplate: string;
  recipientCount: number;
  status: 'SENT' | 'SCHEDULED';
  sentBy: string;
  sentAt: string;
}

export interface NotificationTemplate {
  id: string;
  key: string;
  name: string;
  channel: 'email' | 'push' | 'sms';
  subject: string;
  body: string;
  variables: string[];
  updatedAt: string;
}

export interface RateCalendarEntry {
  id: string;
  hotelId: string;
  date: string; // YYYY-MM-DD
  priceInr: number;
  availableRooms: number;
  blackout: boolean;
}

export interface RefundQueueItem {
  id: string;
  bookingId: string;
  pnr: string;
  customerName: string;
  customerEmail: string;
  amountPaise: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
  processedBy?: string;
  processedAt?: string;
  notes?: string;
}

export interface AdminSupportTicket {
  id: string;
  reference: string;
  userId: string;
  userName: string;
  userEmail: string;
  bookingId?: string;
  subject: string;
  category: 'booking' | 'refund' | 'payment' | 'account' | 'other';
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assignedTo: string | null;
  internalNotes: { author: string; text: string; createdAt: string }[];
  slaDueAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ModeratedReview {
  id: string;
  itemType: 'hotel' | 'flight' | 'package';
  itemId: string;
  itemName: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'FLAGGED';
  brandReply?: string;
  repliedAt?: string;
  createdAt: string;
}

export interface ScheduledReportConfig {
  id: string;
  reportType: 'sales' | 'gst' | 'cancellations' | 'agents' | 'coupons';
  frequency: 'daily' | 'weekly';
  recipients: string;
  format: 'csv' | 'pdf';
  enabled: boolean;
  lastRunAt?: string;
}

export interface SiteSettings {
  siteName: string;
  logoUrl: string;
  gstFlightPercent: number;
  gstHotelPercent: number;
  gstPackagePercent: number;
  convenienceFeeFlightInr: number;
  convenienceFeeHotelInr: number;
  cancellationEarlyFeePercent: number;
  cancellationLateFeePercent: number;
  paymentGateway: 'mock' | 'razorpay' | 'cashfree';
  emailProvider: 'mock' | 'smtp' | 'ses';
  smsProvider: 'mock' | 'msg91' | 'twilio';
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedAt: string;
}

export interface DashboardStatsPayload {
  range: { from: string; to: string; prevFrom: string; prevTo: string; preset: string };
  kpis: {
    bookingsToday: { value: number; deltaPct: number };
    revenueInr: { value: number; deltaPct: number };
    cancellations: { value: number; deltaPct: number };
    newUsers: { value: number; deltaPct: number };
    pendingTickets: { value: number; deltaPct: number };
    conversionRate: { value: number; deltaPct: number };
  };
  charts: {
    revenueSeries: { date: string; revenueInr: number; prevRevenueInr: number; bookings: number }[];
    bookingsByType: { name: string; value: number }[];
    topRoutes: { route: string; bookings: number; revenueInr: number }[];
    topDestinations: { destination: string; bookings: number; revenueInr: number }[];
    paymentSplit: { method: string; value: number; amountInr: number }[];
    statusFunnel: { stage: string; count: number }[];
  };
  recentBookings: {
    id: string;
    pnr: string;
    customer: string;
    type: string;
    title: string;
    amountInr: number;
    status: string;
    createdAt: string;
  }[];
  alerts: {
    id: string;
    severity: 'warning' | 'critical' | 'info';
    title: string;
    detail: string;
    module: string;
  }[];
}
