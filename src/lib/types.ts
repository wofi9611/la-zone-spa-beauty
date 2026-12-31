export interface Category {
  slug: string;
  name: string;
  short_name: string;
  tagline: string;
  description: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
  services_count?: number;
}

export interface Service {
  id: number;
  external_id: string | null;
  category_slug: string;
  subcategory: string;
  name: string;
  description: string;
  duration_min: number;
  price_mad: number;
  price_type: 'FIXED' | 'STARTS_AT';
  member_price_mad: number | null;
  image_url: string;
  rating: number | null;
  reviews_count: number | null;
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface StaffSchedule {
  day_of_week: number;
  is_working: boolean;
  start_time: string;
  end_time: string;
}

export interface StaffMember {
  id: number;
  name: string;
  role: string;
  bio: string;
  initials: string;
  specialty_categories: string[];
  is_active: boolean;
  sort_order: number;
  schedules?: StaffSchedule[];
}

export interface Review {
  id: number;
  author_name: string;
  initials: string;
  rating: number;
  text: string;
  context: string;
  review_date: string;
  is_featured: boolean;
  is_approved: boolean;
}

export interface BookingItem {
  id: number;
  service_id: number | null;
  service_name: string;
  duration_min: number;
  price_mad: number;
}

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface Booking {
  id: number;
  reference: string;
  client_id: number;
  client_name: string;
  client_phone: string;
  client_email: string;
  staff_id: number;
  staff_name: string;
  staff_role: string;
  staff_initials: string;
  requested_any_staff: boolean;
  booking_date: string;
  start_time: string;
  end_time: string;
  total_duration_min: number;
  total_price_mad: number;
  is_club_member: boolean;
  status: BookingStatus;
  client_notes: string;
  admin_notes: string;
  created_at: string;
  items: BookingItem[];
}

export interface AvailabilitySlot {
  time: string;
  endTime: string;
  available: boolean;
  reason: string | null;
  availableStaffIds: number[];
  availableStaffCount: number;
}

export interface DayAvailability {
  date: string;
  isOpen: boolean;
  reason: string | null;
  slots: AvailabilitySlot[];
}

export interface MonthDayStatus {
  status: 'past' | 'closed' | 'full' | 'limited' | 'available';
  openSlots: number;
  reason?: string;
}

export interface BlockedSlot {
  id: number;
  staff_id: number | null;
  staff_name: string | null;
  block_date: string;
  start_time: string;
  end_time: string;
  reason: string;
}

export interface ClientSummary {
  id: number;
  full_name: string;
  phone: string;
  email: string;
  notes: string;
  bookings_count: number;
  total_spent: number;
  last_visit: string | null;
  created_at: string;
}

export interface ContactMessage {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface SiteSettings {
  [key: string]: string;
}

export interface BootstrapData {
  settings: SiteSettings;
  categories: Category[];
  popularServices: Service[];
  reviews: Review[];
  stats: {
    total_services: number;
    total_staff: number;
    rating: number;
    reviews_total: number;
  };
}
