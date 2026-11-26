export type CleaningStatus = 'dirty' | 'cleaning' | 'ready';
export type BookingSource = 'airbnb' | 'walk_in';
export type PaymentMethod = 'airbnb_prepaid' | 'qrph' | 'gcash' | 'card' | 'cash';
export type PaymentStatus = 'pending' | 'paid' | 'refunded';
export type BookingStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';

export interface KioskConfig {
  hotelName: string;
  conciergePhone: string;
  checkInTime: string;
  checkOutTime: string;
  cleaningWindow: string;
  idRetentionDays: number;
  today: string;
  tomorrow: string;
  paymongoEnabled: boolean;
}

export interface KioskRoom {
  id: number;
  room_number: string;
  name: string;
  room_type: string;
  rate_per_night: number;
  capacity: number;
  image_url: string;
  lockbox_location: string;
  cleaning_status: CleaningStatus;
  available: boolean;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalAmount: number;
}

export interface AdminRoom {
  id: number;
  room_number: string;
  name: string;
  room_type: string;
  rate_per_night: number;
  capacity: number;
  image_url: string;
  lockbox_code: string;
  lockbox_location: string;
  cleaning_status: CleaningStatus;
  airbnb_ical_url: string;
  last_ical_sync: string | null;
  updated_at: string;
}

export interface AdminBooking {
  id: number;
  booking_ref: string;
  room_id: number;
  room_number: string;
  room_name: string;
  guest_id: number | null;
  source: BookingSource;
  airbnb_confirmation_code: string | null;
  guest_name_preview: string;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_reference: string | null;
  status: BookingStatus;
  code_revealed_at: string | null;
  notes: string;
  created_at: string;
}

export interface CashAlert {
  id: number;
  booking_id: number;
  booking_ref: string;
  guest_name_preview: string;
  total_amount: number;
  nights: number;
  room_number: string;
  cleaning_status: CleaningStatus;
  channel: string;
  message: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface HousekeepingIssue {
  id: number;
  room_id: number;
  room_number: string;
  room_name?: string;
  issue_type: 'damage' | 'missing_item' | 'maintenance';
  description: string;
  reported_by: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface LockboxAuditLog {
  id: number;
  room_id: number;
  room_number: string;
  booking_ref: string | null;
  actor_type: 'guest_kiosk' | 'admin' | 'housekeeping';
  actor_label: string;
  action: string;
  viewed_at: string;
}

export interface GuestRecord {
  id: number;
  full_name: string;
  address: string;
  contact_number: string;
  consent_accepted: boolean;
  consent_accepted_at: string | null;
  hasIdPhoto: boolean;
  hasSelfiePhoto: boolean;
  photosDeletedAt: string | null;
  created_at: string;
  booking_ref: string | null;
  check_in_date: string | null;
  check_out_date: string | null;
  source: string | null;
  room_number: string | null;
  retentionDays: number;
}

export interface HousekeepingRoom {
  id: number;
  room_number: string;
  name: string;
  room_type: string;
  cleaning_status: CleaningStatus;
  lockbox_code: string;
  lockbox_location: string;
  updated_at: string;
  arrivingToday: boolean;
  nextBooking: {
    id: number;
    booking_ref: string;
    source: BookingSource;
    guest_name_preview: string;
    check_in_date: string;
    check_out_date: string;
    status: BookingStatus;
    payment_status: PaymentStatus;
  } | null;
}
