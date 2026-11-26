import { useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { HousekeepingView } from './components/HousekeepingView';
import { KioskView } from './components/KioskView';
import { StaffAuthGate } from './components/StaffAuthGate';

type AppMode = 'kiosk' | 'staff_auth' | 'admin' | 'housekeeping';

export default function App() {
  const [mode, setMode] = useState<AppMode>('kiosk');
  const [staffToken, setStaffToken] = useState<string | null>(null);
  const [staffRole, setStaffRole] = useState<'admin' | 'housekeeping' | null>(null);

  const handleOpenStaffPortal = () => {
    if (staffToken && staffRole === 'admin') {
      setMode('admin');
    } else if (staffToken && staffRole === 'housekeeping') {
      setMode('housekeeping');
    } else {
      setMode('staff_auth');
    }
  };

  const handleAuthenticated = (token: string, role: 'admin' | 'housekeeping') => {
    setStaffToken(token);
    setStaffRole(role);
    setMode(role === 'admin' ? 'admin' : 'housekeeping');
  };

  const handleSignOut = () => {
    setStaffToken(null);
    setStaffRole(null);
    setMode('kiosk');
  };

  if (mode === 'staff_auth') {
    return (
      <StaffAuthGate
        onAuthenticated={handleAuthenticated}
        onBackToKiosk={() => setMode('kiosk')}
      />
    );
  }

  if (mode === 'admin' && staffToken && staffRole === 'admin') {
    return (
      <AdminDashboard
        token={staffToken}
        onBackToKiosk={() => setMode('kiosk')}
        onOpenHousekeeping={() => setMode('housekeeping')}
        onSignOut={handleSignOut}
      />
    );
  }

  if (mode === 'housekeeping' && staffToken) {
    return (
      <HousekeepingView
        token={staffToken}
        canSwitchToAdmin={staffRole === 'admin'}
        onSwitchToAdmin={() => setMode('admin')}
        onBackToKiosk={() => setMode('kiosk')}
        onSignOut={handleSignOut}
      />
    );
  }

  return <KioskView onOpenStaffPortal={handleOpenStaffPortal} />;
}
