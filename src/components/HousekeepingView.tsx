import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { HousekeepingIssue, HousekeepingRoom } from '../types';

interface HousekeepingViewProps {
  token: string;
  canSwitchToAdmin: boolean;
  onSwitchToAdmin: () => void;
  onBackToKiosk: () => void;
  onSignOut: () => void;
}

export const HousekeepingView: React.FC<HousekeepingViewProps> = ({
  token,
  canSwitchToAdmin,
  onSwitchToAdmin,
  onBackToKiosk,
  onSignOut,
}) => {
  const [rooms, setRooms] = useState<HousekeepingRoom[]>([]);
  const [issues, setIssues] = useState<HousekeepingIssue[]>([]);
  const [cleaningWindow, setCleaningWindow] = useState('11:00 AM – 5:00 PM');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ready modal state (requires entering new lockbox code)
  const [readyModalRoom, setReadyModalRoom] = useState<HousekeepingRoom | null>(null);
  const [newLockboxCode, setNewLockboxCode] = useState('');

  // Report issue sheet state
  const [issueModalRoom, setIssueModalRoom] = useState<HousekeepingRoom | null>(null);
  const [issueType, setIssueType] = useState<'damage' | 'missing_item' | 'maintenance'>('damage');
  const [issueDesc, setIssueDesc] = useState('');
  const [reportedBy, setReportedBy] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/housekeeping/rooms', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load housekeeping queue');
      const data = await res.json();
      setRooms(data.rooms || []);
      setIssues(data.issues || []);
      if (data.cleaningWindow) setCleaningWindow(data.cleaningWindow);
      setError(null);
    } catch {
      setError('Unable to load room queue.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleStartCleaning = async (roomId: number) => {
    const res = await fetch(`/api/housekeeping/rooms/${roomId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) fetchData();
  };

  const handleSubmitReady = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readyModalRoom) return;
    setError(null);
    const res = await fetch(`/api/housekeeping/rooms/${readyModalRoom.id}/ready`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ lockboxCode: newLockboxCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Please enter a valid 4 to 6 digit lockbox code.');
      return;
    }
    setReadyModalRoom(null);
    setNewLockboxCode('');
    fetchData();
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueModalRoom || !issueDesc.trim()) return;
    const res = await fetch('/api/housekeeping/issues', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        roomId: issueModalRoom.id,
        issueType,
        description: issueDesc.trim(),
        reportedBy: reportedBy.trim() || 'Housekeeping Staff',
      }),
    });
    if (res.ok) {
      setIssueModalRoom(null);
      setIssueDesc('');
      fetchData();
    }
  };

  const generateRandomPin = () => {
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    setNewLockboxCode(pin);
  };

  const dirtyCount = rooms.filter((r) => r.cleaning_status === 'dirty').length;
  const cleaningCount = rooms.filter((r) => r.cleaning_status === 'cleaning').length;
  const readyCount = rooms.filter((r) => r.cleaning_status === 'ready').length;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1A1916] pb-12">
      {/* Compact Sticky Top Bar (<= 56px) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E2DA] px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={canSwitchToAdmin ? onSwitchToAdmin : onBackToKiosk}
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#4A4740] hover:bg-[#F3F1EC]"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-base sm:text-lg truncate">
            Housekeeping Queue
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchData}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F3F1EC]"
            aria-label="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E2DA] bg-white text-xs font-semibold text-[#4A4740] flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Shift & Summary Strip */}
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-[#B4833E] shrink-0" />
            <div>
              <p className="text-xs text-[#6B675E]">Cleaning Window</p>
              <p className="text-base font-bold tabular-nums">{cleaningWindow}</p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-sm tabular-nums">
            <div>
              <span className="text-[#DC2626] font-bold text-lg">{dirtyCount}</span>{' '}
              <span className="text-[#6B675E]">Dirty</span>
            </div>
            <div>
              <span className="text-[#D97706] font-bold text-lg">{cleaningCount}</span>{' '}
              <span className="text-[#6B675E]">Cleaning</span>
            </div>
            <div>
              <span className="text-[#16A34A] font-bold text-lg">{readyCount}</span>{' '}
              <span className="text-[#6B675E]">Ready</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        {/* Room Turnover Cards (Sorted by urgency + next arrival) */}
        {loading ? (
          <div className="text-sm text-[#6B675E]">Loading rooms…</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => (
              <div
                key={room.id}
                className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6B675E]">
                    <span>{room.room_type}</span>
                    <span
                      className={`font-semibold uppercase ${
                        room.cleaning_status === 'dirty'
                          ? 'text-[#DC2626]'
                          : room.cleaning_status === 'cleaning'
                            ? 'text-[#D97706]'
                            : 'text-[#16A34A]'
                      }`}
                    >
                      {room.cleaning_status}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-[#1A1916]">
                    Room {room.room_number}
                  </h2>
                  <p className="text-sm text-[#5C5850]">{room.name}</p>

                  {room.nextBooking ? (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                        room.arrivingToday
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#F8F7F4] border-[#E6E2DA] text-[#4A4740]'
                      }`}
                    >
                      <p className="font-semibold">
                        {room.arrivingToday ? 'Priority: Arriving Today (3:00 PM)' : `Next Arrival: ${room.nextBooking.check_in_date}`}
                      </p>
                      <p className="mt-0.5">
                        {room.nextBooking.guest_name_preview} · {room.nextBooking.booking_ref}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B675E]">No upcoming arrival scheduled</p>
                  )}

                  <p className="text-xs text-[#6B675E] font-mono tabular-nums pt-1">
                    Current Lockbox PIN: <strong>{room.lockbox_code}</strong>
                  </p>
                </div>

                {/* Ergonomic 48px+ Thumb Zone Controls */}
                <div className="space-y-2 pt-2 border-t border-[#E6E2DA]">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={room.cleaning_status === 'cleaning'}
                      onClick={() => handleStartCleaning(room.id)}
                      className="min-h-[48px] px-3 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-sm font-semibold text-[#1A1916] flex items-center justify-center gap-1.5 disabled:opacity-40 hover:bg-[#EFECE4] active:scale-[0.98] transition"
                    >
                      <Play className="w-4 h-4" />
                      Start Cleaning
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReadyModalRoom(room);
                        setNewLockboxCode(room.lockbox_code);
                        setError(null);
                      }}
                      className="min-h-[48px] px-3 rounded-xl bg-[#14362B] text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#1C493A] active:scale-[0.98] transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Mark Ready
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIssueModalRoom(room);
                      setIssueDesc('');
                    }}
                    className="w-full min-h-[44px] rounded-xl text-xs font-medium text-[#6B675E] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center gap-1.5 transition"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Report Damage or Missing Item
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Open Issues List */}
        {issues.length > 0 && (
          <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#1A1916]">Open Housekeeping Reports</h3>
            <div className="divide-y divide-[#E6E2DA]">
              {issues.map((issue) => (
                <div key={issue.id} className="py-3 flex items-start justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#1A1916]">
                      Room {issue.room_number} ·{' '}
                      <span className="capitalize text-[#DC2626]">
                        {issue.issue_type.replace('_', ' ')}
                      </span>
                    </p>
                    <p className="text-[#5C5850] mt-0.5">{issue.description}</p>
                  </div>
                  <span className="text-xs text-[#6B675E] shrink-0">{issue.reported_by}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Sheet / Modal: Enter New Lockbox Code After Cleaning */}
      {readyModalRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitReady}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-5"
          >
            <div className="w-10 h-1.5 bg-[#D6D1C7] rounded-full mx-auto sm:hidden" />
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#1A1916]">
                  Room {readyModalRoom.room_number} Lockbox Code
                </h3>
                <p className="text-sm text-[#5C5850]">
                  Reset the physical manual lockbox dials and enter the new 4-to-6 digit code
                  before marking the room Ready.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-[#3A3832]">New Lockbox PIN</label>
                <button
                  type="button"
                  onClick={generateRandomPin}
                  className="text-xs font-semibold text-[#14362B] underline"
                >
                  Generate Random 4-Digit PIN
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{4,6}"
                required
                value={newLockboxCode}
                onChange={(e) => setNewLockboxCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="4821"
                className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-2xl font-mono text-center tracking-[0.25em] focus:outline-none focus:ring-2 focus:ring-[#14362B]"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setReadyModalRoom(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-[#D6D1C7] font-semibold text-[#4A4740]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#14362B] text-white font-semibold hover:bg-[#1C493A]"
              >
                Save & Mark Ready
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom Sheet / Modal: Report Damage or Missing Item */}
      {issueModalRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleReportIssue}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4"
          >
            <div className="w-10 h-1.5 bg-[#D6D1C7] rounded-full mx-auto sm:hidden" />
            <h3 className="text-xl font-bold text-[#1A1916]">
              Report Issue · Room {issueModalRoom.room_number}
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'damage' as const, label: 'Damage' },
                { id: 'missing_item' as const, label: 'Missing Item' },
                { id: 'maintenance' as const, label: 'Maintenance' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIssueType(opt.id)}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold border ${
                    issueType === opt.id
                      ? 'bg-[#14362B] text-white border-[#14362B]'
                      : 'bg-[#F8F7F4] text-[#4A4740] border-[#E6E2DA]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3A3832] mb-1">
                Staff Name (Optional)
              </label>
              <input
                type="text"
                value={reportedBy}
                onChange={(e) => setReportedBy(e.target.value)}
                placeholder="e.g. Ana"
                className="w-full h-11 px-3 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3A3832] mb-1">
                Description
              </label>
              <textarea
                required
                rows={3}
                value={issueDesc}
                onChange={(e) => setIssueDesc(e.target.value)}
                placeholder="Describe damaged item or missing towels/supplies…"
                className="w-full p-3 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-sm"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setIssueModalRoom(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-[#D6D1C7] font-semibold text-[#4A4740]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#DC2626] text-white font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
