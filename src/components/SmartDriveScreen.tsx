import React, { useEffect, useRef } from 'react';
import { PdfViewerModal } from './PdfViewerModal';
import { SmartDrivePartnerShell } from './SmartDrivePartnerShell';
import {
  AdminLoginModal,
  DriverIncomingOrderPopup,
  ToastStack,
} from './SharedWidgets';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { SmartDriveProvider, useSmartDrive } from '../context/SmartDriveContext';
import { CountryItem } from '../data/countriesData';
import { ServiceItem } from '../data/servicesData';
import { AdminScreen } from '../screens/AdminScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { CustomerHomeScreen } from '../screens/CustomerHomeScreen';
import { DriverHomeScreen } from '../screens/DriverHomeScreen';
import { MapScreen } from '../screens/MapScreen';
import { OrderDetailsScreen } from '../screens/OrderDetailsScreen';
import { WalletScreen } from '../screens/WalletScreen';
import { AuthSession, LOCKED_COUNTRY_MESSAGE } from '../utils/authStorage';
import { isRtlLanguage } from '../utils/i18nAndCurrency';

interface SmartDriveScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

const SmartDriveCurrencyBridge: React.FC = () => {
  const { selectedCountry } = useGlobalCurrency();
  const { countryCode, setCountryCode, showToast } = useSmartDrive();
  const lastForcedRef = useRef<string>('');

  useEffect(() => {
    const mainLower = selectedCountry.code.toLowerCase();
    if (countryCode.toLowerCase() !== mainLower && lastForcedRef.current !== mainLower) {
      lastForcedRef.current = mainLower;
      setCountryCode(mainLower, true);
    } else if (countryCode.toLowerCase() === mainLower) {
      lastForcedRef.current = mainLower;
    }
  }, [selectedCountry.code, countryCode, setCountryCode]);

  useEffect(() => {
    const handleLocked = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail || LOCKED_COUNTRY_MESSAGE;
      showToast('Country Locked', msg, 'warning');
    };
    window.addEventListener('sc-country-locked', handleLocked);
    return () => window.removeEventListener('sc-country-locked', handleLocked);
  }, [showToast]);

  return null;
};

const AppShell: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => {
  const {
    screen,
    goBack,
    role,
    pdfOrder,
    closePdfModal,
    countryCode,
    language,
    showToast,
  } = useSmartDrive();

  const handleSmartDriveBack = () => {
    if (pdfOrder) {
      closePdfModal();
      return;
    }
    if (goBack()) {
      return;
    }
    onBack();
  };

  useEffect(() => {
    const onHardwareBack = (e: Event) => {
      if (pdfOrder) {
        e.preventDefault();
        closePdfModal();
        return;
      }
      if (goBack()) {
        e.preventDefault();
      }
    };
    window.addEventListener('sc-hardware-back', onHardwareBack);
    return () => window.removeEventListener('sc-hardware-back', onHardwareBack);
  }, [pdfOrder, closePdfModal, goBack]);

  const renderScreen = () => {
    switch (screen) {
      case 'customer-home':
        return <CustomerHomeScreen onBack={onBack} />;
      case 'driver-home':
        return <DriverHomeScreen />;
      case 'map':
        return <MapScreen />;
      case 'orders':
        return <OrderDetailsScreen />;
      case 'chat':
        return <ChatScreen />;
      case 'wallet':
        return <WalletScreen />;
      case 'admin':
        return role === 'admin' ? <AdminScreen /> : <CustomerHomeScreen onBack={onBack} />;
      default:
        return <CustomerHomeScreen onBack={onBack} />;
    }
  };

  if (role === 'driver') {
    return (
      <div
        dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
        className="min-h-[100dvh] w-full overflow-x-clip bg-slate-50 font-body text-navy relative"
      >
        <SmartDriveCurrencyBridge />
        <SmartDrivePartnerShell onBack={onBack} />
        <AdminLoginModal />
        <DriverIncomingOrderPopup />
        {pdfOrder && (
          <PdfViewerModal
            open={Boolean(pdfOrder)}
            onClose={closePdfModal}
            order={pdfOrder}
            viewerRole={role}
            countryCode={countryCode}
            onToast={showToast}
          />
        )}
        <ToastStack />
      </div>
    );
  }

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] w-full overflow-x-clip bg-light-surface font-body text-navy relative"
    >
      <SmartDriveCurrencyBridge />

      {/* Full-Screen Responsive Mobile & Tablet Viewport */}
      <div className="w-full max-w-2xl lg:max-w-4xl mx-auto min-h-[100dvh] bg-light-surface shadow-2xl relative">
        {renderScreen()}
      </div>

      <AdminLoginModal />
      {pdfOrder && (
        <PdfViewerModal
          open={Boolean(pdfOrder)}
          onClose={closePdfModal}
          order={pdfOrder}
          viewerRole={role}
          countryCode={countryCode}
          onToast={showToast}
        />
      )}
      <ToastStack />
    </div>
  );
};

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Unexpected error');
    return { hasError: true, errorMessage: msg };
  }

  render() {
    if (this.state.hasError) {
      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed?.error) {
          displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'op'} on ${parsed.path})` : ''}`;
        }
      } catch {
        // plain text error message
      }
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-body text-navy">
          <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 shadow-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">error</span>
              </div>
              <div>
                <h2 className="font-headline font-bold text-base text-navy">Application Recovery</h2>
                <p className="text-xs text-slate-500">
                  A runtime or Firebase permission error occurred.
                </p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900 break-words font-mono">
              {displayDetail}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="w-full py-2.5 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline text-xs font-bold cursor-pointer"
            >
              Reload View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function SmartDriveScreen({
  session,
  onBack,
}: SmartDriveScreenProps) {
  const { selectedCountry } = useGlobalCurrency();

  try {
    window.localStorage.setItem('smartdrive_country', selectedCountry.code.toLowerCase());
  } catch {
    // ignore storage restrictions
  }

  return (
    <AppErrorBoundary>
      <SmartDriveProvider session={session}>
        <AppShell onBack={onBack} />
      </SmartDriveProvider>
    </AppErrorBoundary>
  );
}
