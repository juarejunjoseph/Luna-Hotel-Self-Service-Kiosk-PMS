import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  KeyRound,
  Languages,
  LogOut,
  Minus,
  Phone,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { kioskCopy, stepGuideCopy, type KioskLang } from '../i18n/kioskCopy';
import type { KioskConfig, KioskRoom } from '../types';
import { CameraCapture } from './CameraCapture';

const STEP_GUIDE_IMAGES: Record<keyof typeof stepGuideCopy, string> = {
  registration: '/src/assets/images/guide_registration_1795608867524.jpg',
  photos: '/src/assets/images/guide_id_selfie_1795608867384.jpg',
  booking_path: '/src/assets/images/guide_booking_path_1795608868787.jpg',
  airbnb_lookup: '/src/assets/images/checkout_airbnb_guide_1795608172143.jpg',
  walkin_room: '/src/assets/images/guide_payment_1795608868790.jpg',
  walkin_payment_wait: '/src/assets/images/guide_payment_1795608868790.jpg',
  result: '/src/assets/images/guide_lockbox_1795608867802.jpg',
};

const StepGuideCard: React.FC<{
  stepKey: keyof typeof stepGuideCopy;
  lang: KioskLang;
}> = ({ stepKey, lang }) => {
  const copy = stepGuideCopy[stepKey][lang];
  const imgSrc = STEP_GUIDE_IMAGES[stepKey];
  return (
    <aside className="bg-white border border-[#E6E2DA] rounded-3xl overflow-hidden flex flex-col h-full">
      <div className="relative aspect-[4/3] lg:aspect-auto lg:flex-1 bg-[#EFECE4] overflow-hidden">
        <img
          src={imgSrc}
          alt={copy.title}
          className="w-full h-full lg:absolute lg:inset-0 object-cover object-top"
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="p-6 shrink-0">
        <p className="text-sm text-[#4A4740] leading-relaxed">{copy.tip}</p>
      </div>
    </aside>
  );
};

const WELCOME_SLIDES: Array<{
  src: string;
  title: Record<KioskLang, string>;
  meta: Record<KioskLang, string>;
}> = [
  {
    src: '/src/assets/images/kiosk_lobby_welcome_1795607345612.jpg',
    title: {
      en: 'Luna Hotel Reception Lounge',
      fil: 'Reception Lounge ng Luna Hotel',
      zh: 'Luna 酒店大堂休息区',
      ko: 'Luna 호텔 리셉션 라운지',
    },
    meta: {
      en: '24/7 Self-Service Desk · Standard Check-in 3:00 PM',
      fil: '24/7 Self-Service Desk · Check-in mula 3:00 PM',
      zh: '24/7 自助前台 · 标准入住 3:00 PM',
      ko: '24시간 셀프 데스크 · 기본 체크인 3:00 PM',
    },
  },
  {
    src: '/src/assets/images/room_standard_queen_1795607346287.jpg',
    title: {
      en: 'Courtyard & Garden Queen',
      fil: 'Courtyard at Garden Queen',
      zh: '庭院与花园大床房',
      ko: '코트야드 & 가든 퀸 룸',
    },
    meta: {
      en: 'Standard Queen · ₱2,400 / night',
      fil: 'Standard Queen · ₱2,400 / gabi',
      zh: '标准大床房 · ₱2,400 / 晚',
      ko: '스탠다드 퀸 · ₱2,400 / 1박',
    },
  },
  {
    src: '/src/assets/images/room_deluxe_king_1795607346589.jpg',
    title: {
      en: 'Travertine Deluxe King',
      fil: 'Travertine Deluxe King',
      zh: '洞石豪华特大床套房',
      ko: '트라버틴 디럭스 킹 룸',
    },
    meta: {
      en: 'Deluxe King · ₱3,500 / night',
      fil: 'Deluxe King · ₱3,500 / gabi',
      zh: '豪华特大床房 · ₱3,500 / 晚',
      ko: '디럭스 킹 · ₱3,500 / 1박',
    },
  },
  {
    src: '/src/assets/images/room_family_loft_1795607347515.jpg',
    title: {
      en: 'Horizon Family Loft',
      fil: 'Horizon Family Loft',
      zh: '地平线家庭复式套房',
      ko: '호라이즌 패밀리 로프트',
    },
    meta: {
      en: 'Two Queen Beds · ₱4,800 / night',
      fil: 'Dalawang Queen Bed · ₱4,800 / gabi',
      zh: '双大床家庭房 · ₱4,800 / 晚',
      ko: '퀸 베드 2개 · ₱4,800 / 1박',
    },
  },
];

interface KioskViewProps {
  onOpenStaffPortal: () => void;
}

type KioskStep =
  | 'welcome'
  | 'consent'
  | 'registration'
  | 'photos'
  | 'booking_path'
  | 'airbnb_lookup'
  | 'walkin_room'
  | 'walkin_payment_wait'
  | 'result'
  | 'check_status'
  | 'checkout'
  | 'checkout_done';

interface AirbnbLookupResult {
  id: number;
  booking_ref: string;
  airbnb_confirmation_code: string;
  guest_name_preview: string;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_amount: number;
  room_number: string;
  room_name: string;
  room_type: string;
  image_url: string;
  cleaning_status: 'dirty' | 'cleaning' | 'ready';
  lockbox_location: string;
}

interface BookingStatusResult {
  bookingRef: string;
  roomNumber: string;
  roomName: string;
  checkInDate: string;
  checkOutDate: string;
  cleaningStatus: 'dirty' | 'cleaning' | 'ready';
  paymentStatus: 'pending' | 'paid' | 'refunded';
  paymentMethod?: string;
  codeRevealed: boolean;
  lockboxCode: string | null;
  lockboxLocation: string | null;
  conciergePhone?: string;
  qrDataUrl?: string;
  totalAmount?: number;
  nights?: number;
}

export const KioskView: React.FC<KioskViewProps> = ({ onOpenStaffPortal }) => {
  const [lang, setLang] = useState<KioskLang>('en');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const t = kioskCopy[lang];

  const [config, setConfig] = useState<KioskConfig | null>(null);
  const [step, setStep] = useState<KioskStep>('welcome');
  const [slideIndex, setSlideIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Registration & Consent
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [idPhotoDataUrl, setIdPhotoDataUrl] = useState<string | null>(null);
  const [selfiePhotoDataUrl, setSelfiePhotoDataUrl] = useState<string | null>(null);

  // Airbnb Path
  const [airbnbCode, setAirbnbCode] = useState('');
  const [airbnbBooking, setAirbnbBooking] = useState<AirbnbLookupResult | null>(null);

  // Walk-in Path
  const [nights, setNights] = useState(1);
  const [rooms, setRooms] = useState<KioskRoom[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'qrph' | 'gcash' | 'card' | 'cash'>('qrph');

  // Result / Waiting Polling
  const [bookingResult, setBookingResult] = useState<BookingStatusResult | null>(null);
  const [statusLookupRef, setStatusLookupRef] = useState('');

  // Self Check-out
  const [checkoutIdentifier, setCheckoutIdentifier] = useState('');
  const [checkoutResult, setCheckoutResult] = useState<{
    bookingRef: string;
    guestName: string;
    roomNumber: string;
    roomName: string;
    lockboxLocation: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/kiosk/config')
      .then((r) => r.json())
      .then((data) => setConfig(data))
      .catch(() => null);
  }, []);

  // Auto-advance welcome slideshow
  useEffect(() => {
    if (step !== 'welcome') return;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % WELCOME_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [step]);

  const loadRoomsForWalkIn = async (nightCount: number) => {
    const res = await fetch(`/api/kiosk/rooms?nights=${nightCount}`);
    const data = await res.json();
    if (res.ok) {
      setRooms(data.rooms || []);
      const firstAvailReady = (data.rooms as KioskRoom[]).find(
        (r) => r.available && r.cleaning_status === 'ready'
      );
      const firstAvail = (data.rooms as KioskRoom[]).find((r) => r.available);
      setSelectedRoomId(firstAvailReady?.id ?? firstAvail?.id ?? null);
    }
  };

  useEffect(() => {
    if (step === 'walkin_room') {
      loadRoomsForWalkIn(nights);
    }
  }, [step, nights]);

  // Live polling for Cash approval OR Housekeeping Ready status
  useEffect(() => {
    const shouldPoll =
      (step === 'walkin_payment_wait' && bookingResult?.paymentMethod === 'cash') ||
      (step === 'result' && bookingResult && !bookingResult.codeRevealed);

    if (!shouldPoll || !bookingResult?.bookingRef) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/kiosk/booking/${encodeURIComponent(bookingResult.bookingRef)}/status`
        );
        if (!res.ok) return;
        const data = await res.json();
        setBookingResult((prev) => ({
          ...prev,
          ...data,
        }));
        if (step === 'walkin_payment_wait' && data.paymentStatus === 'paid') {
          setStep('result');
        }
      } catch {
        // ignore transient polling failure
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [step, bookingResult?.bookingRef, bookingResult?.paymentMethod, bookingResult?.codeRevealed]);

  const resetKiosk = () => {
    setStep('welcome');
    setError(null);
    setBusy(false);
    setConsentAccepted(false);
    setFullName('');
    setAddress('');
    setContactNumber('');
    setIdPhotoDataUrl(null);
    setSelfiePhotoDataUrl(null);
    setAirbnbCode('');
    setAirbnbBooking(null);
    setNights(1);
    setSelectedRoomId(null);
    setPaymentMethod('qrph');
    setBookingResult(null);
    setStatusLookupRef('');
    setCheckoutIdentifier('');
    setCheckoutResult(null);
  };

  const handleAirbnbLookup = async (codeOverride?: string) => {
    const code = (codeOverride ?? airbnbCode).trim();
    if (!code) {
      setError('Please enter your Airbnb confirmation code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/kiosk/airbnb/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmationCode: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Booking not found.');
        setAirbnbBooking(null);
      } else {
        setAirbnbBooking(data.booking);
      }
    } catch {
      setError('Unable to reach hotel server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteAirbnbCheckIn = async () => {
    if (!airbnbBooking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/kiosk/checkin/airbnb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmationCode: airbnbBooking.airbnb_confirmation_code || airbnbBooking.booking_ref,
          fullName,
          address,
          contactNumber,
          consentAccepted,
          idPhotoDataUrl,
          selfiePhotoDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to complete Airbnb check-in.');
      } else {
        setBookingResult(data);
        setStep('result');
      }
    } catch {
      setError('Network error during check-in.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitWalkIn = async () => {
    if (!selectedRoomId) {
      setError('Please select an available room.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/kiosk/checkin/walkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: selectedRoomId,
          nights,
          fullName,
          address,
          contactNumber,
          consentAccepted,
          idPhotoDataUrl,
          selfiePhotoDataUrl,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to start walk-in booking.');
      } else {
        setBookingResult(data);
        setStep('walkin_payment_wait');
      }
    } catch {
      setError('Network error while creating walk-in booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmGatewayPayment = async () => {
    if (!bookingResult) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/kiosk/payment/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingRef: bookingResult.bookingRef,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Payment confirmation failed.');
      } else {
        setBookingResult(data);
        setStep('result');
      }
    } catch {
      setError('Unable to verify payment right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelfCheckOut = async () => {
    if (!checkoutIdentifier.trim()) {
      setError('Please enter your room number or booking code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/kiosk/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: checkoutIdentifier.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Check-out lookup failed.');
      } else {
        setCheckoutResult(data);
        setStep('checkout_done');
      }
    } catch {
      setError('Network error during check-out.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckBookingStatus = async () => {
    const ref = statusLookupRef.trim().toUpperCase();
    if (!ref) {
      setError('Please enter your Booking Reference or Airbnb code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/kiosk/booking/${encodeURIComponent(ref)}/status`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No active check-in found for that reference.');
      } else {
        setBookingResult(data);
        if (data.paymentStatus === 'pending' && data.paymentMethod === 'cash') {
          setStep('walkin_payment_wait');
        } else {
          setStep('result');
        }
      }
    } catch {
      setError('Unable to check booking status right now.');
    } finally {
      setBusy(false);
    }
  };

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) || null;

  const progressMap: Record<KioskStep, number> = {
    welcome: 0,
    consent: 1,
    registration: 2,
    photos: 3,
    booking_path: 4,
    airbnb_lookup: 5,
    walkin_room: 5,
    walkin_payment_wait: 5,
    result: 6,
    check_status: 0,
    checkout: 0,
    checkout_done: 0,
  };
  const currentProgress = progressMap[step];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#1A1916]">
      {/* Kiosk Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E2DA] px-6 lg:px-10 h-18 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={resetKiosk}
          className="text-xl font-bold tracking-tight text-[#14362B] whitespace-nowrap shrink-0 font-display text-left"
        >
          {config?.hotelName || 'Luna Hotel'}
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {/* Primary English / Filipino Switcher + Animated Chinese/Korean Translation Symbol */}
          <div className="relative flex items-center gap-2">
            <div className="flex items-center p-1 bg-[#F1EFEA] rounded-xl border border-[#E6E2DA]">
              <button
                type="button"
                onClick={() => {
                  setLang('en');
                  setLangMenuOpen(false);
                }}
                className={`min-h-[40px] px-3.5 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#14362B] text-white shadow-sm'
                    : 'text-[#5C5850] hover:text-[#1A1916]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => {
                  setLang('fil');
                  setLangMenuOpen(false);
                }}
                className={`min-h-[40px] px-3.5 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                  lang === 'fil'
                    ? 'bg-[#14362B] text-white shadow-sm'
                    : 'text-[#5C5850] hover:text-[#1A1916]'
                }`}
              >
                Filipino
              </button>
            </div>

            <motion.button
              type="button"
              aria-label="Translate to Chinese or Korean"
              onClick={() => setLangMenuOpen((open) => !open)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className={`min-h-[48px] px-3.5 rounded-xl border flex items-center gap-2 text-sm font-semibold transition whitespace-nowrap ${
                lang === 'zh' || lang === 'ko'
                  ? 'bg-[#14362B] text-white border-[#14362B] shadow-sm'
                  : 'bg-white text-[#14362B] border-[#E6E2DA] hover:bg-[#F3F1EC]'
              }`}
            >
              <motion.span
                key={lang}
                initial={{ rotate: -25, scale: 0.85 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="inline-flex items-center justify-center"
              >
                <Languages className="w-5 h-5" />
              </motion.span>
              {lang === 'zh' && <span>中文</span>}
              {lang === 'ko' && <span>한국어</span>}
            </motion.button>

            <AnimatePresence>
              {langMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 top-full mt-2 w-48 bg-white border border-[#E6E2DA] rounded-2xl shadow-lg p-1.5 z-50 flex flex-col gap-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLang('zh');
                      setLangMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-left text-sm font-semibold flex items-center justify-between transition ${
                      lang === 'zh'
                        ? 'bg-[#14362B] text-white'
                        : 'text-[#1A1916] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    <span>中文 (Chinese)</span>
                    {lang === 'zh' && <Check className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLang('ko');
                      setLangMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-left text-sm font-semibold flex items-center justify-between transition ${
                      lang === 'ko'
                        ? 'bg-[#14362B] text-white'
                        : 'text-[#1A1916] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    <span>한국어 (Korean)</span>
                    {lang === 'ko' && <Check className="w-4 h-4" />}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onOpenStaffPortal}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white text-sm font-medium text-[#4A4740] hover:bg-[#F3F1EC] transition whitespace-nowrap shrink-0"
          >
            {t.staffAccess}
          </button>
        </div>
      </header>

      {/* Progress Bar during Check-In */}
      {currentProgress > 0 && (
        <div className="bg-white border-b border-[#E6E2DA] px-6 lg:px-10 py-3">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-1">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className={`h-2 flex-1 rounded-full transition-colors ${
                    idx <= currentProgress ? 'bg-[#14362B]' : 'bg-[#E6E2DA]'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6B675E] shrink-0">
              Step {currentProgress} / 6
            </span>
            {step !== 'result' && (
              <button
                type="button"
                onClick={resetKiosk}
                className="min-h-[40px] px-3 text-sm font-medium text-[#6B675E] hover:text-[#1A1916] whitespace-nowrap"
              >
                {t.startOver}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Touchscreen Content Area */}
      <main className="flex-1 px-5 sm:px-8 lg:px-12 py-8 flex flex-col justify-center">
        <div className="max-w-5xl w-full mx-auto">
          {error && (
            <div className="mb-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-5 py-4 text-[#B91C1C] text-base font-medium flex items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-sm underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* STEP 0: WELCOME KIOSK SCREEN */}
          {step === 'welcome' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-[#E6E2DA] rounded-3xl overflow-hidden">
                <div className="lg:col-span-5 min-w-0 p-7 sm:p-10 flex flex-col justify-between gap-8">
                  <div className="space-y-4">
                    <h1 className="text-3xl sm:text-4xl xl:text-5xl font-bold tracking-tight text-[#1A1916] leading-[1.1] text-balance">
                      {t.welcomeTitle}
                    </h1>
                    <p className="text-base text-[#5C5850] leading-relaxed">
                      {t.welcomeSubtitle}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep('consent');
                      }}
                      className="w-full min-h-[64px] px-6 py-4 rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center justify-center gap-3 hover:bg-[#1C493A] active:scale-[0.98] transition shadow-sm"
                    >
                      <KeyRound className="w-6 h-6 shrink-0" />
                      <span>{t.startCheckIn}</span>
                      <ArrowRight className="w-5 h-5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep('checkout');
                      }}
                      className="w-full min-h-[56px] px-6 py-3.5 rounded-2xl bg-[#F8F7F4] text-[#1A1916] border border-[#D6D1C7] font-semibold text-base flex items-center justify-center gap-2.5 hover:bg-[#EFECE4] active:scale-[0.98] transition"
                    >
                      <LogOut className="w-5 h-5 shrink-0" />
                      <span>{t.startCheckOut}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep('check_status');
                      }}
                      className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl text-[#14362B] border border-[#E6E2DA] bg-white font-medium text-sm flex items-center justify-center gap-2 hover:bg-[#F3F1EC] active:scale-[0.98] transition"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>{t.checkCodeBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Right Column: Interactive Hotel & Room Slideshow */}
                <div className="lg:col-span-7 relative min-h-[300px] lg:min-h-[480px] bg-[#EFECE4] overflow-hidden">
                  {WELCOME_SLIDES.map((slide, idx) => (
                    <img
                      key={slide.src}
                      src={slide.src}
                      alt={slide.title[lang]}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
                        idx === slideIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
                      }`}
                      referrerPolicy="no-referrer"
                    />
                  ))}

                  {/* Contrast Scrim & Slide Caption */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 sm:p-8 flex items-end justify-between gap-4">
                    <div className="text-white space-y-1 min-w-0">
                      <p className="text-lg sm:text-xl font-bold truncate">
                        {WELCOME_SLIDES[slideIndex].title[lang]}
                      </p>
                      <p className="text-xs sm:text-sm text-white/85 tabular-nums">
                        {WELCOME_SLIDES[slideIndex].meta[lang]}
                      </p>
                    </div>

                    {/* Slideshow Touch Controls */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Previous slide"
                        onClick={() =>
                          setSlideIndex(
                            (prev) => (prev - 1 + WELCOME_SLIDES.length) % WELCOME_SLIDES.length
                          )
                        }
                        className="w-11 h-11 rounded-xl bg-white/90 text-[#1A1916] flex items-center justify-center hover:bg-white active:scale-95 transition"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next slide"
                        onClick={() =>
                          setSlideIndex((prev) => (prev + 1) % WELCOME_SLIDES.length)
                        }
                        className="w-11 h-11 rounded-xl bg-white/90 text-[#1A1916] flex items-center justify-center hover:bg-white active:scale-95 transition"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Top-right slide bar indicators */}
                  <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-black/35 backdrop-blur-sm px-2.5 py-2 rounded-xl">
                    {WELCOME_SLIDES.map((s, idx) => (
                      <button
                        key={s.src}
                        type="button"
                        aria-label={`Go to slide ${idx + 1}`}
                        onClick={() => setSlideIndex(idx)}
                        className={`h-2 rounded-full transition-all ${
                          idx === slideIndex ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* 3 Standard Hotel Policy Highlights */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F1EFEA] flex items-center justify-center text-[#14362B] shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6B675E]">{t.standardCheckInLabel}</p>
                    <p className="text-lg font-semibold text-[#1A1916] tabular-nums">
                      {t.standardCheckInValue}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F1EFEA] flex items-center justify-center text-[#14362B] shrink-0">
                    <LogOut className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6B675E]">{t.standardCheckOutLabel}</p>
                    <p className="text-lg font-semibold text-[#1A1916] tabular-nums">
                      {t.standardCheckOutValue}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F1EFEA] flex items-center justify-center text-[#14362B] shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6B675E]">{t.housekeepingWindowLabel}</p>
                    <p className="text-lg font-semibold text-[#1A1916] tabular-nums">
                      {t.housekeepingWindowValue}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: PRIVACY CONSENT */}
          {step === 'consent' && (
            <div className="bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 max-w-3xl mx-auto space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                    {t.consentStepTitle}
                  </h2>
                  <p className="text-[#5C5850] mt-1">{t.consentStepSubtitle}</p>
                </div>
              </div>

              <div className="space-y-3 bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-6">
                {t.consentPoints.map((point, idx) => (
                  <div key={idx} className="flex items-start gap-3 text-[#2F2D28] text-base">
                    <span className="font-mono text-sm font-semibold text-[#B4833E] mt-0.5">
                      0{idx + 1}.
                    </span>
                    <span>{point}</span>
                  </div>
                ))}
                <p className="text-xs text-[#6B675E] pt-2 border-t border-[#E6E2DA]">
                  Retention window: ID photos & selfies are purged automatically{' '}
                  <strong className="tabular-nums">{config?.idRetentionDays ?? 7} days</strong> after
                  check-out.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConsentAccepted((prev) => !prev)}
                className={`w-full min-h-[64px] p-5 rounded-2xl border-2 text-left flex items-center gap-4 transition ${
                  consentAccepted
                    ? 'border-[#14362B] bg-[#14362B]/5'
                    : 'border-[#D6D1C7] bg-white hover:bg-[#F8F7F4]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border-2 transition ${
                    consentAccepted
                      ? 'bg-[#14362B] border-[#14362B] text-white'
                      : 'border-[#B8B1A4] bg-white'
                  }`}
                >
                  {consentAccepted && <Check className="w-5 h-5" />}
                </div>
                <span className="text-base font-medium text-[#1A1916]">{t.consentCheckbox}</span>
              </button>

              <div className="flex items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('welcome')}
                  className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                >
                  <ArrowLeft className="w-5 h-5" />
                  {t.back}
                </button>
                <button
                  type="button"
                  disabled={!consentAccepted}
                  onClick={() => {
                    setError(null);
                    setStep('registration');
                  }}
                  className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center gap-2 disabled:opacity-40 hover:bg-[#1C493A] active:scale-[0.98] transition"
                >
                  {t.continueBtn}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: GUEST REGISTRATION */}
          {step === 'registration' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 space-y-6">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">{t.regStepTitle}</h2>
                  <p className="text-[#5C5850] mt-1">{t.regStepSubtitle}</p>
                </div>

                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-[#3A3832] mb-2">
                      {t.fullNameLabel}
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-lg focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-[#3A3832] mb-2">
                      {t.addressLabel}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t.addressPlaceholder}
                      className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-lg focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-[#3A3832] mb-2">
                      {t.contactLabel}
                    </label>
                    <input
                      type="tel"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder={t.contactPlaceholder}
                      className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep('consent')}
                    className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    {t.back}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!fullName.trim() || !address.trim() || !contactNumber.trim()) {
                        setError('Please complete your name, address, and contact number.');
                        return;
                      }
                      setError(null);
                      setStep('photos');
                    }}
                    className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center gap-2 hover:bg-[#1C493A] active:scale-[0.98] transition"
                  >
                    {t.continueBtn}
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="registration" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 3: GOVERNMENT ID & SELFIE */}
          {step === 'photos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 space-y-6">
                <div className="bg-white border border-[#E6E2DA] rounded-3xl p-6 sm:p-8">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                    {t.photoStepTitle}
                  </h2>
                  <p className="text-[#5C5850] mt-1">{t.photoStepSubtitle}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <CameraCapture
                    title={t.idPhotoTitle}
                    facingMode="environment"
                    value={idPhotoDataUrl}
                    onChange={setIdPhotoDataUrl}
                    labels={{
                      openCamera: t.openCamera,
                      uploadFallback: t.uploadFallback,
                      captureBtn: t.captureBtn,
                      retakeBtn: t.retakeBtn,
                      photoCaptured: t.photoCaptured,
                      idGuideHint: t.idGuideHint,
                      faceGuideHint: t.faceGuideHint,
                      scanningLabel: t.scanningLabel,
                      cancelLabel: t.cancelLabel,
                    }}
                  />
                  <CameraCapture
                    title={t.selfieTitle}
                    facingMode="user"
                    value={selfiePhotoDataUrl}
                    onChange={setSelfiePhotoDataUrl}
                    labels={{
                      openCamera: t.openCamera,
                      uploadFallback: t.uploadFallback,
                      captureBtn: t.captureBtn,
                      retakeBtn: t.retakeBtn,
                      photoCaptured: t.photoCaptured,
                      idGuideHint: t.idGuideHint,
                      faceGuideHint: t.faceGuideHint,
                      scanningLabel: t.scanningLabel,
                      cancelLabel: t.cancelLabel,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('registration')}
                    className="min-h-[56px] px-6 py-3 rounded-2xl bg-white border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    {t.back}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!idPhotoDataUrl || !selfiePhotoDataUrl) {
                        setError('Please capture both your Government ID photo and Selfie before continuing.');
                        return;
                      }
                      setError(null);
                      setStep('booking_path');
                    }}
                    className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center gap-2 hover:bg-[#1C493A] active:scale-[0.98] transition"
                  >
                    {t.continueBtn}
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="photos" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 4: BOOKING PATH (AIRBNB OR WALK-IN) */}
          {step === 'booking_path' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 space-y-6">
                <div className="bg-white border border-[#E6E2DA] rounded-3xl p-8">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                    {t.pathStepTitle}
                  </h2>
                  <p className="text-[#5C5850] mt-2">{t.pathStepSubtitle}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setStep('airbnb_lookup');
                    }}
                    className="bg-white border-2 border-[#E6E2DA] hover:border-[#14362B] rounded-3xl p-7 text-left flex flex-col justify-between gap-6 transition active:scale-[0.99] min-h-[240px]"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center">
                      <UserCheck className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-[#1A1916]">{t.airbnbCardTitle}</h3>
                      <p className="text-[#5C5850] mt-2 text-base">{t.airbnbCardDesc}</p>
                    </div>
                    <span className="inline-flex items-center gap-2 font-semibold text-[#14362B]">
                      {t.continueBtn} <ArrowRight className="w-5 h-5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setStep('walkin_room');
                    }}
                    className="bg-white border-2 border-[#E6E2DA] hover:border-[#14362B] rounded-3xl p-7 text-left flex flex-col justify-between gap-6 transition active:scale-[0.99] min-h-[240px]"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#B4833E]/15 text-[#B4833E] flex items-center justify-center">
                      <Building2 className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-[#1A1916]">{t.walkInCardTitle}</h3>
                      <p className="text-[#5C5850] mt-2 text-base">{t.walkInCardDesc}</p>
                    </div>
                    <span className="inline-flex items-center gap-2 font-semibold text-[#14362B]">
                      {t.continueBtn} <ArrowRight className="w-5 h-5" />
                    </span>
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setStep('photos')}
                    className="min-h-[56px] px-6 py-3 rounded-2xl bg-white border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    {t.back}
                  </button>
                </div>
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="booking_path" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 5A: AIRBNB CONFIRMATION LOOKUP */}
          {step === 'airbnb_lookup' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 space-y-6">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">{t.airbnbTitle}</h2>
                  <p className="text-[#5C5850] mt-1">{t.airbnbSubtitle}</p>
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-[#3A3832]">
                    {t.airbnbCodeLabel}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={airbnbCode}
                      onChange={(e) => setAirbnbCode(e.target.value.toUpperCase())}
                      placeholder={t.airbnbCodePlaceholder}
                      className="flex-1 h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-xl font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAirbnbLookup()}
                      className="min-h-[56px] px-7 rounded-xl bg-[#14362B] text-white font-semibold text-base hover:bg-[#1C493A] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busy ? 'Searching…' : t.verifyBooking}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#6B675E]">
                    <span>Sample active Airbnb codes:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAirbnbCode('HM84K29P');
                        handleAirbnbLookup('HM84K29P');
                      }}
                      className="font-mono underline text-[#14362B] font-semibold"
                    >
                      HM84K29P (Room 101 · Ready)
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAirbnbCode('HM52T91X');
                        handleAirbnbLookup('HM52T91X');
                      }}
                      className="font-mono underline text-[#B4833E] font-semibold"
                    >
                      HM52T91X (Room 301 · Cleaning)
                    </button>
                  </div>
                </div>

                {airbnbBooking && (
                  <div className="rounded-2xl border border-[#D6D1C7] bg-[#F8F7F4] p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row gap-5 items-start">
                      <img
                        src={airbnbBooking.image_url}
                        alt={airbnbBooking.room_name}
                        className="w-full sm:w-40 h-28 object-cover rounded-xl border border-[#E6E2DA]"
                        referrerPolicy="no-referrer"
                      />
                      <div className="flex-1 space-y-1.5">
                        <p className="text-xs font-mono text-[#6B675E]">
                          {airbnbBooking.booking_ref} · {airbnbBooking.room_type}
                        </p>
                        <h3 className="text-xl font-bold text-[#1A1916]">
                          {airbnbBooking.room_name}
                        </h3>
                        <p className="text-sm text-[#4A4740]">
                          Guest on reservation: <strong>{airbnbBooking.guest_name_preview}</strong>
                        </p>
                        <p className="text-sm text-[#4A4740] tabular-nums">
                          {airbnbBooking.check_in_date} (3:00 PM) → {airbnbBooking.check_out_date}{' '}
                          (11:00 AM) · {airbnbBooking.nights} nights
                        </p>
                        <p
                          className={`text-sm font-semibold pt-1 ${
                            airbnbBooking.cleaning_status === 'ready'
                              ? 'text-[#16A34A]'
                              : 'text-[#D97706]'
                          }`}
                        >
                          {airbnbBooking.cleaning_status === 'ready'
                            ? t.roomReadyLabel
                            : t.roomPreparingLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCompleteAirbnbCheckIn}
                      className="w-full min-h-[60px] rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center justify-center gap-2 hover:bg-[#1C493A] active:scale-[0.99] transition"
                    >
                      <KeyRound className="w-5 h-5" />
                      {busy ? 'Completing Check-In…' : t.confirmAirbnbCheckIn}
                    </button>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => setStep('booking_path')}
                    className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    {t.back}
                  </button>
                </div>
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="airbnb_lookup" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 5B: WALK-IN ROOM PICKER & PAYMENT */}
          {step === 'walkin_room' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 space-y-6">
                <div className="bg-white border border-[#E6E2DA] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">{t.walkInTitle}</h2>
                    <p className="text-[#5C5850] mt-1">{t.walkInSubtitle}</p>
                  </div>

                  <div className="flex items-center gap-3 bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-2 shrink-0">
                    <span className="text-sm font-medium text-[#5C5850] pl-2">{t.nightsLabel}:</span>
                    <button
                      type="button"
                      onClick={() => setNights((n) => Math.max(1, n - 1))}
                      className="w-11 h-11 rounded-xl bg-white border border-[#D6D1C7] flex items-center justify-center hover:bg-[#F3F1EC]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="min-w-[80px] text-center font-bold text-lg tabular-nums">
                      {nights} {nights === 1 ? t.nightSingular : t.nightPlural}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNights((n) => Math.min(14, n + 1))}
                      className="w-11 h-11 rounded-xl bg-white border border-[#D6D1C7] flex items-center justify-center hover:bg-[#F3F1EC]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Room Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {rooms.map((room) => {
                    const isSelected = selectedRoomId === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        disabled={!room.available}
                        onClick={() => setSelectedRoomId(room.id)}
                        className={`text-left rounded-2xl border-2 overflow-hidden bg-white transition flex flex-col ${
                          !room.available
                            ? 'opacity-50 border-[#E6E2DA] cursor-not-allowed'
                            : isSelected
                              ? 'border-[#14362B] ring-2 ring-[#14362B]/20'
                              : 'border-[#E6E2DA] hover:border-[#B8B1A4]'
                        }`}
                      >
                        <div className="aspect-[4/3] bg-[#EFECE4] overflow-hidden">
                          <img
                            src={room.image_url}
                            alt={room.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs text-[#6B675E]">
                              <span>{room.room_type}</span>
                              <span
                                className={`font-semibold ${
                                  !room.available
                                    ? 'text-[#DC2626]'
                                    : room.cleaning_status === 'ready'
                                      ? 'text-[#16A34A]'
                                      : 'text-[#D97706]'
                                }`}
                              >
                                {!room.available
                                  ? t.bookedLabel
                                  : room.cleaning_status === 'ready'
                                    ? t.readyNow
                                    : t.preparingNow}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-[#1A1916] mt-1">{room.name}</h3>
                          </div>

                          <div className="pt-3 border-t border-[#E6E2DA] flex items-baseline justify-between">
                            <span className="text-sm text-[#6B675E] tabular-nums">
                              ₱{room.rate_per_night.toLocaleString()} {t.perNight}
                            </span>
                            <span className="text-xl font-bold text-[#14362B] tabular-nums">
                              ₱{room.totalAmount.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Payment Method Selector */}
                {selectedRoom && (
                  <div className="bg-white border border-[#E6E2DA] rounded-3xl p-6 sm:p-8 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h3 className="text-xl font-bold text-[#1A1916]">{t.paymentTitle}</h3>
                      <div className="text-lg font-bold text-[#14362B] tabular-nums">
                        {t.totalLabel}: ₱{selectedRoom.totalAmount.toLocaleString()}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        { id: 'qrph' as const, label: t.payQrPh, icon: QrCode },
                        { id: 'gcash' as const, label: t.payGcash, icon: Smartphone },
                        { id: 'card' as const, label: t.payCard, icon: CreditCard },
                        { id: 'cash' as const, label: t.payCash, icon: Wallet },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = paymentMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPaymentMethod(opt.id)}
                            className={`min-h-[64px] p-4 rounded-2xl border-2 flex items-center gap-3 text-left transition ${
                              active
                                ? 'border-[#14362B] bg-[#14362B]/5 text-[#14362B]'
                                : 'border-[#E6E2DA] bg-[#F8F7F4] text-[#1A1916] hover:bg-[#EFECE4]'
                            }`}
                          >
                            <Icon className="w-5 h-5 shrink-0" />
                            <span className="font-semibold text-sm">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-4 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep('booking_path')}
                        className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center gap-2 hover:bg-[#F3F1EC]"
                      >
                        <ArrowLeft className="w-5 h-5" />
                        {t.back}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !selectedRoomId}
                        onClick={handleSubmitWalkIn}
                        className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center gap-2 hover:bg-[#1C493A] disabled:opacity-50 active:scale-[0.98] transition"
                      >
                        {busy ? 'Processing…' : t.proceedPayment}
                        <ArrowRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="walkin_room" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 5C: PAYMENT CONFIRMATION (QR Ph / GCash / Card OR Cash Concierge) */}
          {step === 'walkin_payment_wait' && bookingResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 text-center space-y-6">
                {bookingResult.paymentMethod === 'cash' ? (
                  <>
                    <div className="w-16 h-16 rounded-2xl bg-[#D97706]/15 text-[#D97706] flex items-center justify-center mx-auto">
                      <Phone className="w-8 h-8" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">{t.cashTitle}</h2>
                      <p className="text-[#5C5850] text-base">{t.cashSubtitle}</p>
                    </div>

                    <div className="bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-6 space-y-2">
                      <p className="text-xs font-medium text-[#6B675E]">{t.callConciergeLabel}</p>
                      <p className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#14362B]">
                        {bookingResult.conciergePhone || config?.conciergePhone}
                      </p>
                      <p className="text-sm text-[#4A4740] pt-2 tabular-nums">
                        Booking Ref: <strong className="font-mono">{bookingResult.bookingRef}</strong> ·{' '}
                        Room {bookingResult.roomNumber} · Amount Due:{' '}
                        <strong>₱{(bookingResult.totalAmount || 0).toLocaleString()}</strong>
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-5 py-4 text-sm font-medium text-[#92400E]">
                      {t.waitingCashConfirm}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-2">
                      <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                        {t.scanToPayTitle}
                      </h2>
                      <p className="text-[#5C5850] tabular-nums">
                        {bookingResult.roomName} · Booking Ref:{' '}
                        <strong className="font-mono">{bookingResult.bookingRef}</strong>
                      </p>
                    </div>

                    <div className="text-3xl font-bold text-[#14362B] tabular-nums">
                      ₱{(bookingResult.totalAmount || 0).toLocaleString()}
                    </div>

                    {bookingResult.qrDataUrl && (
                      <div className="inline-block p-4 bg-white border border-[#E6E2DA] rounded-2xl">
                        <img
                          src={bookingResult.qrDataUrl}
                          alt="Payment QR Code"
                          className="w-56 h-56 mx-auto"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    )}

                    <p className="text-xs text-[#6B675E]">
                      Method:{' '}
                      <span className="font-semibold uppercase">{bookingResult.paymentMethod}</span> ·
                      Once payment completes on your banking app or card terminal, tap below to verify.
                    </p>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmGatewayPayment}
                      className="w-full min-h-[60px] rounded-2xl bg-[#14362B] text-white font-semibold text-lg flex items-center justify-center gap-2 hover:bg-[#1C493A] active:scale-[0.98] transition"
                    >
                      <Check className="w-5 h-5" />
                      {busy ? 'Verifying Gateway…' : t.confirmGatewayPayment}
                    </button>
                  </>
                )}
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="walkin_payment_wait" lang={lang} />
              </div>
            </div>
          )}

          {/* STEP 6: LOCKBOX CODE REVEAL OR ROOM CLEANING GATE */}
          {step === 'result' && bookingResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 space-y-8">
                {!bookingResult.codeRevealed ? (
                  <div className="text-center space-y-5 py-4">
                    <div className="w-16 h-16 rounded-2xl bg-[#D97706]/15 text-[#D97706] flex items-center justify-center mx-auto">
                      <Sparkles className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                      {t.waitingRoomTitle}
                    </h2>
                    <p className="text-[#5C5850] text-base max-w-xl mx-auto">
                      {t.waitingRoomDesc}
                    </p>
                    <div className="bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-5 inline-block text-sm text-[#4A4740] tabular-nums">
                      {bookingResult.roomName} · Ref:{' '}
                      <strong className="font-mono text-base text-[#14362B]">
                        {bookingResult.bookingRef}
                      </strong>{' '}
                      · Status: <strong className="uppercase">{bookingResult.cleaningStatus}</strong>
                    </div>
                    <p className="text-xs text-[#6B675E] max-w-lg mx-auto leading-relaxed">
                      {t.waitingSaveRefHint}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={resetKiosk}
                        className="min-h-[54px] px-7 py-3 rounded-2xl border border-[#D6D1C7] bg-[#F8F7F4] text-[#1A1916] font-semibold text-base hover:bg-[#EFECE4] active:scale-[0.98] transition"
                      >
                        {t.freeKioskBtn}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-center space-y-2">
                      <div className="w-14 h-14 rounded-2xl bg-[#16A34A]/15 text-[#16A34A] flex items-center justify-center mx-auto">
                        <KeyRound className="w-7 h-7" />
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                        {t.lockboxSuccessTitle}
                      </h2>
                      <p className="text-[#5C5850] tabular-nums">
                        {bookingResult.roomName} · Ref:{' '}
                        <strong className="font-mono">{bookingResult.bookingRef}</strong>
                      </p>
                    </div>

                    {/* Lockbox Code Box */}
                    <div className="rounded-3xl bg-[#14362B] text-white p-8 text-center space-y-3">
                      <p className="text-sm font-medium text-white/80">{t.lockboxCodeLabel}</p>
                      <p className="text-6xl sm:text-7xl font-bold font-mono tracking-[0.25em] tabular-nums">
                        {bookingResult.lockboxCode}
                      </p>
                      <p className="text-sm text-white/85 pt-2">
                        {t.lockboxLocationLabel}: <strong>{bookingResult.lockboxLocation}</strong>
                      </p>
                    </div>

                    {/* Check-out Time & Instructions */}
                    <div className="rounded-2xl bg-[#F8F7F4] border border-[#E6E2DA] p-6 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h3 className="text-lg font-bold text-[#1A1916]">
                          {t.checkOutInstructionsTitle}
                        </h3>
                        <span className="text-sm font-semibold text-[#B4833E] tabular-nums">
                          {t.checkOutTimeBold} ({bookingResult.checkOutDate})
                        </span>
                      </div>
                      <ul className="space-y-2 text-sm text-[#4A4740]">
                        {t.checkOutInstructionsList.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <span className="font-mono font-semibold text-[#14362B]">
                              0{idx + 1}.
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={resetKiosk}
                      className="w-full min-h-[60px] rounded-2xl bg-[#14362B] text-white font-semibold text-lg hover:bg-[#1C493A] active:scale-[0.98] transition"
                    >
                      {t.doneHome}
                    </button>
                  </>
                )}
              </div>
              <div className="lg:col-span-4">
                <StepGuideCard stepKey="result" lang={lang} />
              </div>
            </div>
          )}

          {/* RETURNING GUEST: CHECK ROOM STATUS & RETRIEVE LOCKBOX CODE */}
          {step === 'check_status' && (
            <div className="bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 max-w-2xl mx-auto space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center shrink-0">
                  <KeyRound className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                    {t.statusLookupTitle}
                  </h2>
                  <p className="text-[#5C5850] mt-1">{t.statusLookupSubtitle}</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#3A3832]">
                  Booking Reference / Airbnb Code
                </label>
                <input
                  type="text"
                  value={statusLookupRef}
                  onChange={(e) => setStatusLookupRef(e.target.value.toUpperCase())}
                  placeholder="e.g. WLK-XXXXXX or AB-HM52T91X"
                  className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-xl font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetKiosk}
                  className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center justify-center gap-2 hover:bg-[#F3F1EC]"
                >
                  <ArrowLeft className="w-5 h-5 shrink-0" />
                  <span>{t.back}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckBookingStatus}
                  className="min-h-[56px] flex-1 px-6 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 hover:bg-[#1C493A] disabled:opacity-50"
                >
                  <KeyRound className="w-5 h-5 shrink-0" />
                  <span>{busy ? 'Checking…' : t.checkStatusBtn}</span>
                </button>
              </div>
            </div>
          )}

          {/* SELF CHECK-OUT SCREEN */}
          {step === 'checkout' && (
            <div className="bg-white border border-[#E6E2DA] rounded-3xl overflow-hidden max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-12 items-stretch">
              {/* Left Column: Person Guiding with Airbnb Reference Phone Example */}
              <div className="md:col-span-5 bg-[#F8F7F4] border-b md:border-b-0 md:border-r border-[#E6E2DA] flex flex-col">
                <div className="relative aspect-[4/3] md:aspect-auto md:flex-1 bg-[#EFECE4] overflow-hidden">
                  <img
                    src="/src/assets/images/checkout_airbnb_guide_1795608172143.jpg"
                    alt="Staff member guiding guest with Airbnb booking reference on smartphone"
                    className="w-full h-full object-cover object-top"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#B4833E]">
                    {t.guideWhereTitle}
                  </p>
                  <p className="text-xs text-[#4A4740] leading-relaxed">
                    {t.guideWhereDesc}
                  </p>
                </div>
              </div>

              {/* Right Column: Check-Out Form */}
              <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                    {t.checkOutScreenTitle}
                  </h2>
                  <p className="text-[#5C5850] text-sm sm:text-base">
                    {t.checkOutScreenSubtitle}
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#3A3832] mb-2">
                      {t.roomOrCodeLabel}
                    </label>
                    <input
                      type="text"
                      value={checkoutIdentifier}
                      onChange={(e) => setCheckoutIdentifier(e.target.value.toUpperCase())}
                      placeholder={t.roomOrCodePlaceholder}
                      className="w-full h-14 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] text-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#14362B] focus:bg-white"
                    />
                  </div>

                  <div className="rounded-2xl bg-[#F8F7F4] border border-[#E6E2DA] p-4 space-y-1.5 text-xs text-[#4A4740]">
                    <p className="font-semibold text-[#1A1916]">
                      {t.guideReminderTitle}
                    </p>
                    <p>
                      {t.guideReminderDesc}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={resetKiosk}
                    className="min-h-[56px] px-6 py-3 rounded-2xl border border-[#D6D1C7] font-semibold text-[#4A4740] flex items-center justify-center gap-2 hover:bg-[#F3F1EC]"
                  >
                    <ArrowLeft className="w-5 h-5 shrink-0" />
                    <span>{t.back}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSelfCheckOut}
                    className="min-h-[56px] flex-1 px-6 py-3 rounded-2xl bg-[#14362B] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 hover:bg-[#1C493A] disabled:opacity-50"
                  >
                    <LogOut className="w-5 h-5 shrink-0" />
                    <span>{busy ? 'Checking Out…' : t.confirmCheckOutBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SELF CHECK-OUT DONE */}
          {step === 'checkout_done' && checkoutResult && (
            <div className="bg-white border border-[#E6E2DA] rounded-3xl p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-[#16A34A]/15 text-[#16A34A] flex items-center justify-center mx-auto">
                <Check className="w-8 h-8" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1A1916]">
                {t.checkOutDoneTitle}
              </h2>
              <p className="text-[#5C5850]">{t.checkOutDoneDesc}</p>
              <div className="bg-[#F8F7F4] border border-[#E6E2DA] rounded-2xl p-5 text-sm text-[#4A4740]">
                {checkoutResult.roomName} · Guest: <strong>{checkoutResult.guestName}</strong> ·
                Lockbox: {checkoutResult.lockboxLocation}
              </div>
              <button
                type="button"
                onClick={resetKiosk}
                className="w-full min-h-[60px] rounded-2xl bg-[#14362B] text-white font-semibold text-lg hover:bg-[#1C493A]"
              >
                {t.doneHome}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
