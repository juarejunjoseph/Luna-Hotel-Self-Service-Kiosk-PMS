import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Shield } from 'lucide-react';

interface StaffAuthGateProps {
  onAuthenticated: (token: string, role: 'admin' | 'housekeeping') => void;
  onBackToKiosk: () => void;
}

export const StaffAuthGate: React.FC<StaffAuthGateProps> = ({
  onAuthenticated,
  onBackToKiosk,
}) => {
  const [loading, setLoading] = useState(true);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [mode, setMode] = useState<'admin' | 'housekeeping'>('admin');

  // Login form
  const [secret, setSecret] = useState('');

  // First-run setup form
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupHkPin, setSetupHkPin] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data) => {
        setAdminConfigured(Boolean(data.adminConfigured));
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPassword: setupAdminPass,
          housekeepingPin: setupHkPin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Setup failed');
      } else {
        onAuthenticated(data.token, data.role);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: mode, secret }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials');
      } else {
        onAuthenticated(data.token, data.role);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] text-[#5C5850]">
        Loading staff portal…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col justify-center px-5 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <button
          type="button"
          onClick={onBackToKiosk}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#5C5850] hover:text-[#1A1916]"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Guest Kiosk
        </button>

        {!adminConfigured ? (
          <form
            onSubmit={handleFirstRunSetup}
            className="bg-white border border-[#E6E2DA] rounded-3xl p-8 space-y-5"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#1A1916]">First-Run Staff Setup</h1>
              <p className="text-sm text-[#5C5850] mt-1">
                Set your management password and housekeeping PIN to lock the staff dashboard and
                mobile cleaning view.
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-[#3A3832] mb-1.5">
                Admin Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={setupAdminPass}
                onChange={(e) => setSetupAdminPass(e.target.value)}
                placeholder="Choose an admin password"
                className="w-full h-12 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] focus:outline-none focus:ring-2 focus:ring-[#14362B]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#3A3832] mb-1.5">
                Housekeeping PIN (4–6 digits)
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={setupHkPin}
                onChange={(e) => setSetupHkPin(e.target.value)}
                placeholder="e.g. 2468"
                className="w-full h-12 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] font-mono focus:outline-none focus:ring-2 focus:ring-[#14362B]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-[#14362B] text-white font-semibold hover:bg-[#1C493A] disabled:opacity-50"
            >
              {submitting ? 'Saving Credentials…' : 'Save & Open Admin Dashboard'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleLogin}
            className="bg-white border border-[#E6E2DA] rounded-3xl p-8 space-y-5"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#1A1916]">Staff Portal Sign In</h1>
              <p className="text-sm text-[#5C5850] mt-1">
                Select your role to open the Admin Dashboard or mobile Housekeeping View.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1EFEA] rounded-xl border border-[#E6E2DA]">
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setError(null);
                }}
                className={`min-h-[42px] rounded-lg text-sm font-semibold transition ${
                  mode === 'admin'
                    ? 'bg-white text-[#14362B] shadow-sm'
                    : 'text-[#5C5850] hover:text-[#1A1916]'
                }`}
              >
                Admin / Front Desk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('housekeeping');
                  setError(null);
                }}
                className={`min-h-[42px] rounded-lg text-sm font-semibold transition ${
                  mode === 'housekeeping'
                    ? 'bg-white text-[#14362B] shadow-sm'
                    : 'text-[#5C5850] hover:text-[#1A1916]'
                }`}
              >
                Housekeeping
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-[#3A3832] mb-1.5">
                {mode === 'admin' ? 'Admin Password' : 'Housekeeping PIN'}
              </label>
              <input
                type="password"
                required
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={mode === 'admin' ? 'Enter admin password' : 'Enter housekeeping PIN'}
                className="w-full h-12 px-4 rounded-xl border border-[#D6D1C7] bg-[#F8F7F4] focus:outline-none focus:ring-2 focus:ring-[#14362B]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-[#14362B] text-white font-semibold flex items-center justify-center gap-2 hover:bg-[#1C493A] disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              {submitting ? 'Signing In…' : 'Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
