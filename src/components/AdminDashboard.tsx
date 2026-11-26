import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  FileBarChart,
  Hotel,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AdminBooking,
  AdminRoom,
  CashAlert,
  GuestRecord,
  HousekeepingIssue,
  LockboxAuditLog,
} from '../types';

interface AdminDashboardProps {
  token: string;
  onBackToKiosk: () => void;
  onOpenHousekeeping: () => void;
  onSignOut: () => void;
}

type AdminTab = 'calendar' | 'rooms' | 'guests' | 'issues' | 'reports';

interface OverviewResponse {
  today: string;
  rooms: AdminRoom[];
  bookings: AdminBooking[];
  cashAlerts: CashAlert[];
  issues: HousekeepingIssue[];
  auditLogs: LockboxAuditLog[];
  settings: {
    hotelName: string;
    conciergePhone: string;
    checkInTime: string;
    checkOutTime: string;
    cleaningWindow: string;
    idRetentionDays: number;
  };
  reports: {
    totalRooms: number;
    occupiedToday: number;
    occupancyRate: number;
    checkInsToday: number;
    paymentSummary: Array<{
      payment_method: string;
      payment_status: string;
      count: number;
      total: number;
    }>;
  };
}

function buildDateColumns(startIso: string, count: number): string[] {
  const base = new Date(`${startIso}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() - 2);
  const cols: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    cols.push(d.toISOString().slice(0, 10));
  }
  return cols;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  onBackToKiosk,
  onOpenHousekeeping,
  onSignOut,
}) => {
  const [tab, setTab] = useState<AdminTab>('calendar');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters & reveal state
  const [bookingSearch, setBookingSearch] = useState('');
  const [guestSearch, setGuestSearch] = useState('');
  const [revealedRoomPins, setRevealedRoomPins] = useState<Record<number, boolean>>({});

  // Add/Edit Booking modal
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<AdminBooking | null>(null);
  const [formRoomId, setFormRoomId] = useState<number>(1);
  const [formSource, setFormSource] = useState<'walk_in' | 'airbnb'>('walk_in');
  const [formAbCode, setFormAbCode] = useState('');
  const [formGuestName, setFormGuestName] = useState('');
  const [formCheckIn, setFormCheckIn] = useState('');
  const [formCheckOut, setFormCheckOut] = useState('');
  const [formPayMethod, setFormPayMethod] = useState<'cash' | 'qrph' | 'gcash' | 'card'>('cash');
  const [formPayStatus, setFormPayStatus] = useState<'pending' | 'paid'>('paid');
  const [formStatus, setFormStatus] = useState<'confirmed' | 'checked_in' | 'checked_out' | 'cancelled'>('confirmed');
  const [formNotes, setFormNotes] = useState('');

  // Room Edit modal
  const [editingRoom, setEditingRoom] = useState<AdminRoom | null>(null);
  const [roomLockboxCode, setRoomLockboxCode] = useState('');
  const [roomRate, setRoomRate] = useState('');
  const [roomStatus, setRoomStatus] = useState<'dirty' | 'cleaning' | 'ready'>('ready');
  const [roomIcalUrl, setRoomIcalUrl] = useState('');

  // Guest ID Photo Viewer modal
  const [photoModalGuest, setPhotoModalGuest] = useState<GuestRecord | null>(null);
  const [idImgUrl, setIdImgUrl] = useState<string | null>(null);
  const [selfieImgUrl, setSelfieImgUrl] = useState<string | null>(null);

  // Settings form
  const [conciergePhoneInput, setConciergePhoneInput] = useState('');
  const [retentionDaysInput, setRetentionDaysInput] = useState('7');
  const [newHkPin, setNewHkPin] = useState('');

  const fetchOverview = useCallback(async () => {
    try {
      const [ovRes, gRes] = await Promise.all([
        fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/guests', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (!ovRes.ok) throw new Error('Failed to load overview');
      const ovJson = (await ovRes.json()) as OverviewResponse;
      setData(ovJson);
      setConciergePhoneInput(ovJson.settings.conciergePhone);
      setRetentionDaysInput(String(ovJson.settings.idRetentionDays));

      if (gRes.ok) {
        const gJson = await gRes.json();
        setGuests(gJson.guests || []);
      }
      setError(null);
    } catch {
      setError('Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchOverview();
    const timer = setInterval(fetchOverview, 10000);
    return () => clearInterval(timer);
  }, [fetchOverview]);

  const handleMarkCashPaid = async (bookingId: number) => {
    setError(null);
    const res = await fetch(`/api/admin/bookings/${bookingId}/mark-cash-paid`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotice('Cash payment confirmed — lockbox code released to guest kiosk.');
      fetchOverview();
    } else {
      const d = await res.json();
      setError(d.error || 'Failed to mark cash paid');
    }
  };

  const handleRevealPin = async (roomId: number) => {
    const currentlyVisible = Boolean(revealedRoomPins[roomId]);
    if (!currentlyVisible) {
      await fetch(`/api/admin/rooms/${roomId}/log-view`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchOverview();
    }
    setRevealedRoomPins((prev) => ({ ...prev, [roomId]: !currentlyVisible }));
  };

  const openAddBookingModal = () => {
    if (!data) return;
    const today = data.today;
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    const tomorrow = d.toISOString().slice(0, 10);

    setEditingBooking(null);
    setFormRoomId(data.rooms[0]?.id || 1);
    setFormSource('walk_in');
    setFormAbCode('');
    setFormGuestName('');
    setFormCheckIn(today);
    setFormCheckOut(tomorrow);
    setFormPayMethod('cash');
    setFormPayStatus('paid');
    setFormStatus('confirmed');
    setFormNotes('');
    setBookingModalOpen(true);
  };

  const openEditBookingModal = (b: AdminBooking) => {
    setEditingBooking(b);
    setFormRoomId(b.room_id);
    setFormSource(b.source);
    setFormAbCode(b.airbnb_confirmation_code || '');
    setFormGuestName(b.guest_name_preview);
    setFormCheckIn(b.check_in_date);
    setFormCheckOut(b.check_out_date);
    setFormPayMethod(
      b.payment_method === 'airbnb_prepaid' ? 'cash' : (b.payment_method as 'cash' | 'qrph' | 'gcash' | 'card')
    );
    setFormPayStatus(b.payment_status === 'paid' ? 'paid' : 'pending');
    setFormStatus(b.status);
    setFormNotes(b.notes || '');
    setBookingModalOpen(true);
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (editingBooking) {
      const res = await fetch(`/api/admin/bookings/${editingBooking.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          room_id: formRoomId,
          guest_name_preview: formGuestName,
          check_in_date: formCheckIn,
          check_out_date: formCheckOut,
          status: formStatus,
          payment_status: formPayStatus,
          notes: formNotes,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Failed to update booking');
        return;
      }
      setNotice('Booking updated.');
    } else {
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roomId: formRoomId,
          source: formSource,
          airbnbConfirmationCode: formAbCode,
          guestName: formGuestName,
          checkInDate: formCheckIn,
          checkOutDate: formCheckOut,
          paymentMethod: formPayMethod,
          paymentStatus: formPayStatus,
          notes: formNotes,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Failed to create booking');
        return;
      }
      setNotice(`Booking ${d.bookingRef} created.`);
    }
    setBookingModalOpen(false);
    fetchOverview();
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    setError(null);
    const res = await fetch(`/api/admin/rooms/${editingRoom.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        lockbox_code: roomLockboxCode,
        rate_per_night: Number(roomRate),
        cleaning_status: roomStatus,
        airbnb_ical_url: roomIcalUrl,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Failed to save room settings');
      return;
    }
    setEditingRoom(null);
    setNotice(`Room ${editingRoom.room_number} updated.`);
    fetchOverview();
  };

  const handleSyncIcal = async (roomId?: number) => {
    setError(null);
    const res = await fetch('/api/admin/ical/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'iCal sync failed');
      return;
    }
    const totalImported = (d.results || []).reduce(
      (sum: number, r: { imported: number }) => sum + r.imported,
      0
    );
    setNotice(`Airbnb iCal sync complete (${totalImported} new bookings imported).`);
    fetchOverview();
  };

  const openGuestPhotos = async (guest: GuestRecord) => {
    setPhotoModalGuest(guest);
    setIdImgUrl(null);
    setSelfieImgUrl(null);

    if (guest.hasIdPhoto) {
      const r = await fetch(`/api/admin/guests/${guest.id}/photo/id`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        const blob = await r.blob();
        setIdImgUrl(URL.createObjectURL(blob));
      }
    }
    if (guest.hasSelfiePhoto) {
      const r = await fetch(`/api/admin/guests/${guest.id}/photo/selfie`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        const blob = await r.blob();
        setSelfieImgUrl(URL.createObjectURL(blob));
      }
    }
  };

  const handleRunCleanup = async () => {
    const res = await fetch('/api/admin/retention/cleanup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const d = await res.json();
    if (res.ok) {
      setNotice(
        `Retention cleanup ran: purged ${d.purgedGuests} guest records (${d.deletedFiles} files removed).`
      );
      fetchOverview();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        conciergePhone: conciergePhoneInput,
        idRetentionDays: retentionDaysInput,
        housekeepingPin: newHkPin || undefined,
      }),
    });
    if (res.ok) {
      setNewHkPin('');
      setNotice('Hotel settings saved.');
      fetchOverview();
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] text-[#5C5850]">
        Loading Admin Dashboard…
      </div>
    );
  }

  const dateCols = buildDateColumns(data.today, 14);
  const filteredBookings = data.bookings.filter((b) => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.guest_name_preview.toLowerCase().includes(q) ||
      b.booking_ref.toLowerCase().includes(q) ||
      b.room_number.toLowerCase().includes(q)
    );
  });

  const filteredGuests = guests.filter((g) => {
    const q = guestSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      g.full_name.toLowerCase().includes(q) ||
      g.contact_number.toLowerCase().includes(q) ||
      (g.booking_ref || '').toLowerCase().includes(q)
    );
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'calendar', label: 'Calendar & Bookings', icon: Calendar },
    { id: 'rooms', label: 'Rooms, Lockbox & iCal', icon: KeyRound },
    { id: 'guests', label: 'Guests & ID Vault', icon: Users },
    { id: 'issues', label: 'Housekeeping & Issues', icon: ClipboardList },
    { id: 'reports', label: 'Reports & Audit Log', icon: FileBarChart },
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1A1916] flex flex-col lg:flex-row">
      {/* Left Sidebar (250px on Desktop) */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#E6E2DA] flex flex-col justify-between shrink-0">
        <div className="p-5 space-y-6">
          <div>
            <p className="text-lg font-bold text-[#14362B] font-display">
              {data.settings.hotelName}
            </p>
            <p className="text-xs text-[#6B675E] mt-0.5">Management Console</p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2.5 transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#14362B] text-white'
                      : 'text-[#4A4740] hover:bg-[#F3F1EC]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E6E2DA] flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={onOpenHousekeeping}
            className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] text-xs font-semibold text-[#1A1916] flex items-center justify-center gap-2 hover:bg-[#F3F1EC] whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4" />
            Housekeeping View
          </button>
          <button
            type="button"
            onClick={onBackToKiosk}
            className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] text-xs font-semibold text-[#1A1916] flex items-center justify-center gap-2 hover:bg-[#F3F1EC] whitespace-nowrap"
          >
            <Hotel className="w-4 h-4" />
            Guest Kiosk Mode
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-[#6B675E] hover:text-[#DC2626] flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-[#E6E2DA] px-6 py-4 flex items-center justify-between gap-6">
          <div className="text-sm text-[#6B675E] truncate">
            Admin <span aria-hidden="true">/</span>{' '}
            <span className="font-semibold text-[#1A1916]">
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={fetchOverview}
              className="min-h-[40px] px-3.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-medium text-[#4A4740] flex items-center gap-1.5 hover:bg-[#F3F1EC] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={openAddBookingModal}
              className="min-h-[40px] px-4 rounded-lg bg-[#14362B] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#1C493A] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Booking
            </button>
          </div>
        </header>

        <main className="p-6 space-y-6 max-w-[1440px] w-full">
          {notice && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-sm text-[#065F46] flex items-center justify-between gap-4">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C] flex items-center justify-between gap-4">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {/* LIVE PENDING CASH CONCIERGE ALERTS */}
          {data.cashAlerts.length > 0 && (
            <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#92400E] font-bold text-sm">
                <Wallet className="w-4 h-4" />
                Pending Cash Walk-In Payments Requiring Concierge Collection
              </div>
              <div className="divide-y divide-[#FDE68A]">
                {data.cashAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-sm text-[#78350F]">
                      <p className="font-semibold">
                        Room {alert.room_number} · {alert.guest_name_preview} ·{' '}
                        <span className="font-mono tabular-nums">
                          ₱{alert.total_amount.toLocaleString()}
                        </span>
                      </p>
                      <p className="text-xs mt-0.5">{alert.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkCashPaid(alert.booking_id)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#14362B] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#1C493A] whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Mark Cash Received & Release Code
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1: CALENDAR & BOOKINGS */}
          {tab === 'calendar' && (
            <div className="space-y-6">
              {/* 14-Day Timeline Matrix */}
              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E6E2DA] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#1A1916]">
                      14-Day Room Calendar Mapping
                    </h2>
                    <p className="text-xs text-[#6B675E]">
                      Airbnb synced reservations & Walk-ins · Check-in 3:00 PM / Check-out 11:00 AM
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[#5C5850]">
                    <span>Airbnb = Blue</span>
                    <span aria-hidden="true">·</span>
                    <span>Walk-In Paid = Pine Green</span>
                    <span aria-hidden="true">·</span>
                    <span>Cash Pending = Amber</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8F7F4] border-b border-[#E6E2DA]">
                        <th className="text-left px-4 py-3 font-semibold text-[#4A4740] sticky left-0 bg-[#F8F7F4] min-w-[170px] border-r border-[#E6E2DA]">
                          Room
                        </th>
                        {dateCols.map((dateStr) => {
                          const isToday = dateStr === data.today;
                          return (
                            <th
                              key={dateStr}
                              className={`px-2 py-2.5 text-center font-mono tabular-nums min-w-[78px] border-r border-[#E6E2DA] ${
                                isToday ? 'bg-[#14362B] text-white' : 'text-[#5C5850]'
                              }`}
                            >
                              {dateStr.slice(5)}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {data.rooms.map((room) => (
                        <tr key={room.id}>
                          <td className="px-4 py-3 font-medium text-[#1A1916] sticky left-0 bg-white border-r border-[#E6E2DA]">
                            <div className="font-bold">Room {room.room_number}</div>
                            <div className="text-[11px] text-[#6B675E] truncate max-w-[150px]">
                              {room.room_type} · {room.cleaning_status}
                            </div>
                          </td>
                          {dateCols.map((dateStr) => {
                            const match = data.bookings.find(
                              (b) =>
                                b.room_id === room.id &&
                                b.status !== 'cancelled' &&
                                b.check_in_date <= dateStr &&
                                b.check_out_date > dateStr
                            );
                            if (!match) {
                              return (
                                <td
                                  key={dateStr}
                                  className="px-1 py-2 border-r border-[#E6E2DA] text-center text-[#B8B1A4]"
                                >
                                  —
                                </td>
                              );
                            }

                            const cellColor =
                              match.payment_status === 'pending'
                                ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                                : match.source === 'airbnb'
                                  ? 'bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]'
                                  : 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]';

                            return (
                              <td
                                key={dateStr}
                                className="p-1 border-r border-[#E6E2DA]"
                              >
                                <button
                                  type="button"
                                  onClick={() => openEditBookingModal(match)}
                                  title={`${match.guest_name_preview} (${match.booking_ref})`}
                                  className={`w-full px-1.5 py-1.5 rounded-md border text-[11px] font-medium truncate text-left ${cellColor}`}
                                >
                                  {match.guest_name_preview.split(' ')[0]}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bookings List Table */}
              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[#1A1916]">All Reservations</h2>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-[#6B675E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search guest, ref, room…"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-[#F8F7F4] border-b border-[#E6E2DA] text-xs text-[#5C5850]">
                        <th className="text-left px-4 py-2.5 font-semibold">Ref</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Guest</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Room</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Dates</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Source / Pay</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Amount</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-[#F8F7F4]/60">
                          <td className="px-4 py-2.5 font-mono text-xs">{b.booking_ref}</td>
                          <td className="px-4 py-2.5 font-medium">{b.guest_name_preview}</td>
                          <td className="px-4 py-2.5 tabular-nums">Room {b.room_number}</td>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                            {b.check_in_date} → {b.check_out_date}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#5C5850]">
                            {b.source === 'airbnb' ? 'Airbnb' : 'Walk-in'} ·{' '}
                            <span
                              className={
                                b.payment_status === 'paid'
                                  ? 'text-[#16A34A] font-semibold'
                                  : 'text-[#D97706] font-semibold'
                              }
                            >
                              {b.payment_method} ({b.payment_status})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                            ₱{b.total_amount.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-semibold capitalize">
                            {b.status.replace('_', ' ')}
                          </td>
                          <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                            {b.payment_method === 'cash' && b.payment_status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleMarkCashPaid(b.id)}
                                className="text-xs font-semibold text-[#14362B] underline"
                              >
                                Mark Cash Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditBookingModal(b)}
                              className="text-xs font-medium text-[#4A4740] underline"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ROOMS, LOCKBOX & ICAL */}
          {tab === 'rooms' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#1A1916]">
                    Manual Lockbox Codes & Airbnb iCal Sync
                  </h2>
                  <p className="text-xs text-[#5C5850]">
                    Every PIN reveal or change is recorded in the lockbox audit log. Paste each
                    room&apos;s export `.ics` URL into Airbnb to prevent walk-in double-bookings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSyncIcal()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#14362B] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#1C493A] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                  Sync All Airbnb iCal Feeds
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.rooms.map((room) => {
                  const isOccupiedNow = data.bookings.some(
                    (b) =>
                      b.room_id === room.id &&
                      b.status === 'checked_in' &&
                      b.check_in_date <= data.today &&
                      b.check_out_date > data.today
                  );
                  const icsExportUrl = `${window.location.origin}/api/ical/${room.room_number}.ics`;
                  const pinVisible = Boolean(revealedRoomPins[room.id]);

                  return (
                    <div
                      key={room.id}
                      className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#6B675E]">
                          <span>{room.room_type}</span>
                          <span
                            className={`font-semibold uppercase ${
                              isOccupiedNow
                                ? 'text-[#1D4ED8]'
                                : room.cleaning_status === 'ready'
                                  ? 'text-[#16A34A]'
                                  : room.cleaning_status === 'cleaning'
                                    ? 'text-[#D97706]'
                                    : 'text-[#DC2626]'
                            }`}
                          >
                            {isOccupiedNow ? 'Occupied' : room.cleaning_status}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-[#1A1916]">{room.name}</h3>
                        <p className="text-sm font-mono tabular-nums text-[#4A4740]">
                          ₱{room.rate_per_night.toLocaleString()} / night
                        </p>

                        <div className="rounded-xl bg-[#F8F7F4] border border-[#E6E2DA] p-3 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] text-[#6B675E]">Manual Lockbox PIN</p>
                            <p className="text-xl font-bold font-mono tracking-widest tabular-nums">
                              {pinVisible ? room.lockbox_code : '••••'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRevealPin(room.id)}
                            className="min-h-[38px] px-3 rounded-lg border border-[#D6D1C7] bg-white text-xs font-medium flex items-center gap-1.5"
                          >
                            {pinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {pinVisible ? 'Hide' : 'Reveal'}
                          </button>
                        </div>

                        <div className="pt-1 space-y-1">
                          <p className="text-[11px] text-[#6B675E]">Airbnb Export iCal URL:</p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={icsExportUrl}
                              className="flex-1 h-8 px-2 rounded-lg border border-[#E6E2DA] bg-[#F8F7F4] font-mono text-[11px] text-[#4A4740]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(icsExportUrl);
                                setNotice(`Copied Room ${room.room_number} iCal URL.`);
                              }}
                              className="h-8 px-2.5 rounded-lg border border-[#E6E2DA] bg-white text-xs hover:bg-[#F3F1EC]"
                              title="Copy iCal Export URL"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#E6E2DA]">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoom(room);
                            setRoomLockboxCode(room.lockbox_code);
                            setRoomRate(String(room.rate_per_night));
                            setRoomStatus(room.cleaning_status);
                            setRoomIcalUrl(room.airbnb_ical_url || '');
                          }}
                          className="flex-1 min-h-[40px] rounded-xl bg-[#14362B] text-white text-xs font-semibold hover:bg-[#1C493A]"
                        >
                          Edit Code / Settings
                        </button>
                        {room.airbnb_ical_url && (
                          <button
                            type="button"
                            onClick={() => handleSyncIcal(room.id)}
                            className="min-h-[40px] px-3 rounded-xl border border-[#D6D1C7] text-xs font-medium hover:bg-[#F3F1EC]"
                          >
                            Sync iCal
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: GUESTS & ID VAULT */}
          {tab === 'guests' && (
            <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#1A1916]">
                    Guest Registry & ID Photo Vault
                  </h2>
                  <p className="text-xs text-[#6B675E]">
                    ID photos and selfies automatically delete {data.settings.idRetentionDays} days
                    after check-out.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6B675E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={guestSearch}
                      onChange={(e) => setGuestSearch(e.target.value)}
                      placeholder="Search guest…"
                      className="h-10 pl-9 pr-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRunCleanup}
                    className="h-10 px-3.5 rounded-lg border border-[#D6D1C7] text-xs font-semibold text-[#4A4740] flex items-center gap-1.5 hover:bg-[#F3F1EC]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Run Auto-Delete Cleanup
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#F8F7F4] border-b border-[#E6E2DA] text-xs text-[#5C5850]">
                      <th className="text-left px-4 py-2.5 font-semibold">Guest Name</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Contact & Address</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Room / Stay</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Consent</th>
                      <th className="text-left px-4 py-2.5 font-semibold">ID & Selfie</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E2DA]">
                    {filteredGuests.map((g) => (
                      <tr key={g.id}>
                        <td className="px-4 py-3 font-medium">{g.full_name}</td>
                        <td className="px-4 py-3 text-xs text-[#5C5850]">
                          <div className="font-mono">{g.contact_number}</div>
                          <div>{g.address}</div>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {g.room_number ? `Room ${g.room_number}` : '—'} ·{' '}
                          <span className="font-mono">{g.booking_ref || '—'}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#16A34A] font-medium">
                          {g.consent_accepted ? 'Accepted' : 'Pending'}
                        </td>
                        <td className="px-4 py-3">
                          {g.photosDeletedAt ? (
                            <span className="text-xs text-[#6B675E]">
                              Purged ({g.photosDeletedAt.slice(0, 10)})
                            </span>
                          ) : g.hasIdPhoto || g.hasSelfiePhoto ? (
                            <button
                              type="button"
                              onClick={() => openGuestPhotos(g)}
                              className="text-xs font-semibold text-[#14362B] underline inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View ID & Selfie
                            </button>
                          ) : (
                            <span className="text-xs text-[#6B675E]">No photos</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: HOUSEKEEPING & ISSUES */}
          {tab === 'issues' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {data.rooms.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white border border-[#E6E2DA] rounded-2xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-base">Room {r.room_number}</p>
                      <p className="text-xs text-[#6B675E]">{r.room_type}</p>
                    </div>
                    <span
                      className={`text-xs font-bold uppercase ${
                        r.cleaning_status === 'ready'
                          ? 'text-[#16A34A]'
                          : r.cleaning_status === 'cleaning'
                            ? 'text-[#D97706]'
                            : 'text-[#DC2626]'
                      }`}
                    >
                      {r.cleaning_status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E6E2DA] flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1A1916]">
                    Housekeeping Damage & Missing Item Reports
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenHousekeeping}
                    className="text-xs font-semibold text-[#14362B] underline"
                  >
                    Open Mobile Housekeeping Queue
                  </button>
                </div>
                <div className="divide-y divide-[#E6E2DA]">
                  {data.issues.length === 0 ? (
                    <div className="p-6 text-sm text-[#6B675E]">
                      No housekeeping issues reported.
                    </div>
                  ) : (
                    data.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <AlertTriangle
                              className={`w-4 h-4 ${
                                issue.status === 'open' ? 'text-[#DC2626]' : 'text-[#6B675E]'
                              }`}
                            />
                            <span>
                              Room {issue.room_number} ·{' '}
                              <span className="capitalize">
                                {issue.issue_type.replace('_', ' ')}
                              </span>
                            </span>
                            <span className="text-xs font-normal text-[#6B675E]">
                              · Reported by {issue.reported_by}
                            </span>
                          </div>
                          <p className="text-sm text-[#4A4740]">{issue.description}</p>
                        </div>

                        {issue.status === 'open' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/issues/${issue.id}/resolve`, {
                                method: 'PATCH',
                                headers: { Authorization: `Bearer ${token}` },
                              });
                              fetchOverview();
                            }}
                            className="min-h-[38px] px-4 rounded-xl bg-[#14362B] text-white text-xs font-semibold shrink-0"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-[#16A34A]">Resolved</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: REPORTS, AUDIT LOG & SETTINGS */}
          {tab === 'reports' && (
            <div className="space-y-6">
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                  <p className="text-xs text-[#6B675E]">Occupancy Today</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">
                    {data.reports.occupancyRate}%{' '}
                    <span className="text-sm font-normal text-[#6B675E]">
                      ({data.reports.occupiedToday}/{data.reports.totalRooms})
                    </span>
                  </p>
                </div>
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                  <p className="text-xs text-[#6B675E]">Scheduled Check-Ins Today</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">
                    {data.reports.checkInsToday}
                  </p>
                </div>
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                  <p className="text-xs text-[#6B675E]">Pending Cash Alerts</p>
                  <p className="text-2xl font-bold tabular-nums mt-1 text-[#D97706]">
                    {data.cashAlerts.length}
                  </p>
                </div>
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5">
                  <p className="text-xs text-[#6B675E]">Open Housekeeping Issues</p>
                  <p className="text-2xl font-bold tabular-nums mt-1 text-[#DC2626]">
                    {data.issues.filter((i) => i.status === 'open').length}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Payment Breakdown */}
                <div className="lg:col-span-6 bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E6E2DA]">
                    <h3 className="text-base font-bold">Payments Report</h3>
                  </div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-[#F8F7F4] border-b border-[#E6E2DA] text-xs text-[#5C5850]">
                        <th className="text-left px-4 py-2.5">Method</th>
                        <th className="text-left px-4 py-2.5">Status</th>
                        <th className="text-right px-4 py-2.5">Bookings</th>
                        <th className="text-right px-4 py-2.5">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {data.reports.paymentSummary.map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 font-medium uppercase text-xs">
                            {row.payment_method || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs capitalize">{row.payment_status}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {row.count}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                            ₱{row.total.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Settings Form */}
                <form
                  onSubmit={handleSaveSettings}
                  className="lg:col-span-6 bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#14362B]" />
                    <h3 className="text-base font-bold">Concierge & Retention Settings</h3>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                      On-Call Concierge Phone Number (Displayed for Cash Walk-Ins)
                    </label>
                    <input
                      type="text"
                      value={conciergePhoneInput}
                      onChange={(e) => setConciergePhoneInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                      ID Photo Auto-Deletion Period (Days after check-out)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={retentionDaysInput}
                      onChange={(e) => setRetentionDaysInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                      Update Housekeeping PIN (Leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      minLength={4}
                      value={newHkPin}
                      onChange={(e) => setNewHkPin(e.target.value)}
                      placeholder="New 4-6 digit PIN"
                      className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    className="min-h-[42px] px-5 rounded-xl bg-[#14362B] text-white text-xs font-semibold hover:bg-[#1C493A]"
                  >
                    Save Settings
                  </button>
                </form>
              </div>

              {/* Lockbox Code Audit Log */}
              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E6E2DA]">
                  <h3 className="text-base font-bold">Lockbox Code Access & Change Audit Log</h3>
                  <p className="text-xs text-[#6B675E]">
                    Tracks who viewed, revealed, or modified each room&apos;s manual lockbox code
                    and when.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-[#F8F7F4] border-b border-[#E6E2DA] text-xs text-[#5C5850]">
                        <th className="text-left px-4 py-2.5">Timestamp</th>
                        <th className="text-left px-4 py-2.5">Room</th>
                        <th className="text-left px-4 py-2.5">Actor</th>
                        <th className="text-left px-4 py-2.5">Booking Ref</th>
                        <th className="text-left px-4 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {data.auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#5C5850]">
                            {log.viewed_at.replace('T', ' ').slice(0, 19)}
                          </td>
                          <td className="px-4 py-2.5 font-semibold">Room {log.room_number}</td>
                          <td className="px-4 py-2.5 text-xs">
                            {log.actor_label} ({log.actor_type.replace('_', ' ')})
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">
                            {log.booking_ref || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#4A4740]">{log.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ADD / EDIT BOOKING MODAL */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBooking}
            className="bg-white border border-[#E6E2DA] rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-xl font-bold">
              {editingBooking ? `Edit ${editingBooking.booking_ref}` : 'Add Manual Booking'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">Room</label>
                <select
                  value={formRoomId}
                  onChange={(e) => setFormRoomId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                >
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      Room {r.room_number} ({r.room_type})
                    </option>
                  ))}
                </select>
              </div>

              {!editingBooking && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A4740] mb-1">Source</label>
                  <select
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value as 'walk_in' | 'airbnb')}
                    className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                  >
                    <option value="walk_in">Walk-In</option>
                    <option value="airbnb">Airbnb</option>
                  </select>
                </div>
              )}
            </div>

            {!editingBooking && formSource === 'airbnb' && (
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Airbnb Confirmation Code
                </label>
                <input
                  type="text"
                  value={formAbCode}
                  onChange={(e) => setFormAbCode(e.target.value.toUpperCase())}
                  placeholder="HMXXXXXX"
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm uppercase"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#4A4740] mb-1">Guest Name</label>
              <input
                type="text"
                required
                value={formGuestName}
                onChange={(e) => setFormGuestName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Check-In Date (3:00 PM)
                </label>
                <input
                  type="date"
                  required
                  value={formCheckIn}
                  onChange={(e) => setFormCheckIn(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Check-Out Date (11:00 AM)
                </label>
                <input
                  type="date"
                  required
                  value={formCheckOut}
                  onChange={(e) => setFormCheckOut(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {!editingBooking && formSource === 'walk_in' && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={formPayMethod}
                    onChange={(e) =>
                      setFormPayMethod(e.target.value as 'cash' | 'qrph' | 'gcash' | 'card')
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="qrph">QR Ph</option>
                    <option value="gcash">GCash</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Payment Status
                </label>
                <select
                  value={formPayStatus}
                  onChange={(e) => setFormPayStatus(e.target.value as 'pending' | 'paid')}
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
              </div>

              {editingBooking && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                    Stay Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(
                        e.target.value as 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled'
                      )
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="checked_in">Checked In</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4740] mb-1">Notes</label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D6D1C7] text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#14362B] text-white text-sm font-semibold"
              >
                Save Booking
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT ROOM LOCKBOX & ICAL MODAL */}
      {editingRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRoom}
            className="bg-white border border-[#E6E2DA] rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-xl font-bold">Edit {editingRoom.name}</h3>

            <div>
              <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                Manual Lockbox PIN (4–6 digits)
              </label>
              <input
                type="text"
                required
                pattern="\d{4,6}"
                value={roomLockboxCode}
                onChange={(e) => setRoomLockboxCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full h-11 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-lg tracking-widest"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Rate / Night (PHP)
                </label>
                <input
                  type="number"
                  required
                  value={roomRate}
                  onChange={(e) => setRoomRate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                  Cleaning Status
                </label>
                <select
                  value={roomStatus}
                  onChange={(e) =>
                    setRoomStatus(e.target.value as 'dirty' | 'cleaning' | 'ready')
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
                >
                  <option value="ready">Ready</option>
                  <option value="cleaning">Cleaning</option>
                  <option value="dirty">Dirty</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4740] mb-1">
                Airbnb Import iCal URL (.ics)
              </label>
              <input
                type="url"
                value={roomIcalUrl}
                onChange={(e) => setRoomIcalUrl(e.target.value)}
                placeholder="https://www.airbnb.com/calendar/ical/..."
                className="w-full h-10 px-3 rounded-lg border border-[#D6D1C7] bg-[#F8F7F4] font-mono text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D6D1C7] text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#14362B] text-white text-sm font-semibold"
              >
                Save Room
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GUEST ID PHOTO & SELFIE VIEWER MODAL */}
      {photoModalGuest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E2DA] rounded-3xl max-w-2xl w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold">{photoModalGuest.full_name}</h3>
                <p className="text-xs text-[#5C5850]">
                  {photoModalGuest.contact_number} · {photoModalGuest.address}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (idImgUrl) URL.revokeObjectURL(idImgUrl);
                  if (selfieImgUrl) URL.revokeObjectURL(selfieImgUrl);
                  setPhotoModalGuest(null);
                }}
                className="min-h-[38px] px-4 rounded-xl border border-[#D6D1C7] text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4A4740]">Government ID Photo</p>
                {idImgUrl ? (
                  <img
                    src={idImgUrl}
                    alt="Guest Government ID"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-[#E6E2DA]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="aspect-[4/3] rounded-xl bg-[#F8F7F4] border border-[#E6E2DA] flex items-center justify-center text-xs text-[#6B675E]">
                    Loading / Unavailable
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4A4740]">Guest Selfie</p>
                {selfieImgUrl ? (
                  <img
                    src={selfieImgUrl}
                    alt="Guest Selfie"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-[#E6E2DA]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="aspect-[4/3] rounded-xl bg-[#F8F7F4] border border-[#E6E2DA] flex items-center justify-center text-xs text-[#6B675E]">
                    Loading / Unavailable
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
