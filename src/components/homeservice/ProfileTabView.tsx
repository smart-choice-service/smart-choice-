import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  appendHomeServiceWalletEntry,
  getHomeServiceWalletHistory,
  type HomeServiceWalletEntry,
  HS_WALLET_UPDATED_EVENT,
  reconcileHomeServiceCustomerWallet,
} from '../../utils/customerWalletLedger';
import {
  useAdminReferralAmounts,
  useBalanceVisibilityControl,
  useGlobalAccountVisibility,
} from '../../utils/adminPanelStore';
import { recordServiceOrderToFinanceLedger } from '../../utils/serviceFinanceStore';
import { CompanyPaymentBanner } from '../CompanyPaymentBanner';
import { CompanyWhatsAppBadge } from '../CompanyWhatsAppBadge';
import { ReferralQrScannerPanel } from '../ReferralQrScannerPanel';
import type { NewPartnerApplicationPayload } from './JoinAsProfessionalScreen';
import type {
  BookingItem,
  CountryItem,
  CustomerRecord,
  PreferredPayMethod,
  SmartPartner,
  UserProfile,
} from './types';

interface ProfileTabViewProps {
  profile: UserProfile;
  activeCountry: CountryItem;
  preferredPayMethod: PreferredPayMethod;
  partners: SmartPartner[];
  bookings?: BookingItem[];
  customers?: CustomerRecord[];
  onChangePayMethod: (method: PreferredPayMethod) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onToggleSelfPartnerAvailability?: () => void;
  onRegisterProfessional?: (payload: NewPartnerApplicationPayload) => void;
  onRegisterCustomer?: (c: {
    name: string;
    phone: string;
    email: string;
    address: string;
    residencyType?: string;
  }) => void;
  onOpenCountrySelector?: () => void;
}

export function ProfileTabView({
  profile,
  activeCountry,
  preferredPayMethod,
  partners,
  bookings = [],
  onChangePayMethod,
  onUpdateProfile,
}: ProfileTabViewProps) {
  const isPartner = profile.role === 'Partner';
  const matchedPartner = isPartner
    ? partners.find(
        (p) =>
          p.name.toLowerCase() === profile.fullName.toLowerCase() ||
          p.phone.replace(/\D+/g, '') === profile.phone.replace(/\D+/g, ''),
      )
    : undefined;

  const { globalBankEnabled } = useGlobalAccountVisibility();
  const balanceVisibility = useBalanceVisibilityControl();
  const canShowBalance = isPartner
    ? balanceVisibility.showPartnerBalance
    : balanceVisibility.showCustomerBalance;

  // Strictly isolate Customer Wallet vs Partner Wallet
  const currentBalanceAed = isPartner
    ? Number(matchedPartner?.walletBalanceAed ?? profile.walletBalanceAed ?? 0)
    : Number(profile.walletBalanceAed ?? 1450);

  const formatMoney = (amountAed: number) => {
    if (activeCountry.currency === 'AED') {
      return `AED ${amountAed.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    const converted = (amountAed / 3.6725) * activeCountry.fxRatePerUsd;
    return `${activeCountry.currency} ${converted.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const { customerAmount, partnerAmount } = useAdminReferralAmounts();
  const [editingUserInfo, setEditingUserInfo] = useState(false);
  const [draftName, setDraftName] = useState(profile.fullName);
  const [draftPhone, setDraftPhone] = useState(profile.phone);
  const [draftEmail, setDraftEmail] = useState(profile.email);
  const [editingBank, setEditingBank] = useState(false);
  const [draftBankName, setDraftBankName] = useState(profile.bankName);
  const [draftAccountNumber, setDraftAccountNumber] = useState(profile.iban);
  const [activeAction, setActiveAction] = useState<
    'none' | 'withdraw' | 'add-funds' | 'mobile-pay' | 'bank-pay'
  >('none');
  const [withdrawAmount, setWithdrawAmount] = useState('250');
  const [withdrawDestination, setWithdrawDestination] = useState<'bank' | 'mobile'>('bank');
  const [addFundsAmount, setAddFundsAmount] = useState('200');
  const [addFundsSource, setAddFundsSource] = useState<'Card / Apple Pay' | 'Bank Transfer' | 'Mobile Payment'>(
    'Card / Apple Pay',
  );
  const [mobilePayNumber, setMobilePayNumber] = useState(
    profile.mobilePaymentNumber || profile.phone,
  );
  const [mobilePayAmount, setMobilePayAmount] = useState('150');
  const [mobilePaySource, setMobilePaySource] = useState<'external' | 'wallet'>('external');
  const [bankPayAmount, setBankPayAmount] = useState('300');
  const [bankPaySource, setBankPaySource] = useState<'external' | 'wallet'>('external');
  const [selectedRecipientPartnerId, setSelectedRecipientPartnerId] = useState<string>(() => {
    const activeBookingPartner = bookings.find((b) => b.partnerId || b.partnerName);
    if (activeBookingPartner?.partnerId) return activeBookingPartner.partnerId;
    return partners[0]?.id || '';
  });
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const [walletHistory, setWalletHistory] = useState<HomeServiceWalletEntry[]>(() => {
    const rec = reconcileHomeServiceCustomerWallet(profile);
    return rec.history;
  });

  const lastSubmitGuardRef = useRef<{ key: string; ts: number } | null>(null);
  const isDuplicateSubmit = (key: string) => {
    const now = Date.now();
    if (lastSubmitGuardRef.current && lastSubmitGuardRef.current.key === key && now - lastSubmitGuardRef.current.ts < 800) {
      return true;
    }
    lastSubmitGuardRef.current = { key, ts: now };
    return false;
  };

  useEffect(() => {
    if (!isPartner) {
      const rec = reconcileHomeServiceCustomerWallet(profile);
      setWalletHistory(rec.history);
      if (rec.repaired && rec.profile.walletBalanceAed !== profile.walletBalanceAed) {
        onUpdateProfile(rec.profile);
      }
    } else {
      setWalletHistory(getHomeServiceWalletHistory(profile, 'Partner'));
    }
    const syncHistory = () => {
      setWalletHistory(getHomeServiceWalletHistory(profile, isPartner ? 'Partner' : 'Customer'));
    };
    window.addEventListener(HS_WALLET_UPDATED_EVENT, syncHistory);
    return () => window.removeEventListener(HS_WALLET_UPDATED_EVENT, syncHistory);
  }, [profile.role, profile.fullName, profile.walletBalanceAed, isPartner]);

  const recipientPartner =
    partners.find((p) => p.id === selectedRecipientPartnerId) || partners[0];

  const openUserEdit = () => {
    setDraftName(profile.fullName);
    setDraftPhone(profile.phone);
    setDraftEmail(profile.email);
    setEditingUserInfo(true);
    setStatusBanner(null);
  };

  const handleSaveUserInfo = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    const cleanPhone = draftPhone.trim();
    const cleanEmail = draftEmail.trim();
    if (!cleanName || !cleanPhone || !cleanEmail) return;
    onUpdateProfile({
      ...profile,
      fullName: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      mobilePaymentNumber: profile.mobilePaymentNumber || cleanPhone,
    });
    setEditingUserInfo(false);
    setStatusBanner({
      tone: 'success',
      text: 'Account details updated successfully.',
    });
  };

  const openBankEdit = () => {
    setDraftBankName(profile.bankName);
    setDraftAccountNumber(profile.iban);
    setEditingBank(true);
    setStatusBanner(null);
  };

  const handleSaveBankDetails = (e: FormEvent) => {
    e.preventDefault();
    const cleanBank = draftBankName.trim();
    const cleanAcct = draftAccountNumber.trim();
    if (!cleanBank || !cleanAcct) return;
    onUpdateProfile({
      ...profile,
      bankName: cleanBank,
      iban: cleanAcct,
    });
    setEditingBank(false);
    setStatusBanner({
      tone: 'success',
      text: `Linked bank updated to ${cleanBank}.`,
    });
  };

  const handleConfirmWithdraw = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatusBanner({
        tone: 'error',
        text: 'Enter a valid withdrawal amount greater than 0.',
      });
      return;
    }
    if (amount > currentBalanceAed) {
      setStatusBanner({
        tone: 'error',
        text: `Insufficient wallet balance. Maximum available is ${formatMoney(currentBalanceAed)}.`,
      });
      return;
    }
    if (isDuplicateSubmit(`withdraw-${amount}`)) return;

    const nextBalance = Number((currentBalanceAed - amount).toFixed(2));
    onUpdateProfile({
      ...profile,
      walletBalanceAed: nextBalance,
    });
    const destinationLabel =
      withdrawDestination === 'bank'
        ? `${profile.bankName} · ${profile.iban}`
        : `Mobile Wallet · ${mobilePayNumber || profile.phone}`;
    const nextHist = appendHomeServiceWalletEntry(
      {
        id: `WAL-${Date.now()}`,
        title:
          withdrawDestination === 'bank'
            ? 'Withdraw to Bank Account'
            : 'Withdraw to Mobile Payment',
        subtitle: destinationLabel,
        amountAed: amount,
        kind: 'debit',
        category: 'withdraw',
        timeLabel: 'Just now',
      },
      profile,
      isPartner ? 'Partner' : 'Customer',
    );
    setWalletHistory(nextHist);
    setActiveAction('none');
    setStatusBanner({
      tone: 'success',
      text: `Withdrew ${formatMoney(amount)} to ${
        withdrawDestination === 'bank' ? profile.bankName : mobilePayNumber || profile.phone
      }.`,
    });
  };

  const handleAddFundsSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(addFundsAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatusBanner({
        tone: 'error',
        text: 'Enter a valid Add Funds amount greater than 0.',
      });
      return;
    }
    if (isDuplicateSubmit(`add-funds-${amount}`)) return;

    const nextBalance = Number((currentBalanceAed + amount).toFixed(2));
    onUpdateProfile({
      ...profile,
      walletBalanceAed: nextBalance,
    });
    const nextHist = appendHomeServiceWalletEntry(
      {
        id: `WAL-${Date.now()}`,
        title: 'Add Funds',
        subtitle: `${addFundsSource} · Added to Smart Choice Wallet`,
        amountAed: amount,
        kind: 'credit',
        category: 'add_funds',
        timeLabel: 'Just now',
      },
      profile,
      isPartner ? 'Partner' : 'Customer',
    );
    setWalletHistory(nextHist);
    setActiveAction('none');
    setStatusBanner({
      tone: 'success',
      text: `Added ${formatMoney(amount)} to your Smart Choice Wallet via ${addFundsSource}.`,
    });
  };

  // Customer Payment via Mobile Payment -> NEVER increases Customer Wallet!
  // Routes through Admin Company / Global Account -> Commission cut -> Partner Share.
  // Deducts from Customer Wallet ONLY if Customer pays using Smart Choice Wallet.
  const handleMobilePaymentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(mobilePayAmount);
    const cleanMobile = mobilePayNumber.trim() || profile.phone;
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatusBanner({
        tone: 'error',
        text: 'Enter a valid Mobile Payment amount.',
      });
      return;
    }
    if (mobilePaySource === 'wallet' && amount > currentBalanceAed) {
      setStatusBanner({
        tone: 'error',
        text: `Insufficient Smart Choice Wallet balance (${formatMoney(currentBalanceAed)}). Choose Mobile Payment or Add Funds first.`,
      });
      return;
    }
    if (isDuplicateSubmit(`mob-pay-${mobilePaySource}-${amount}`)) return;

    const payId = `HSPAY-${Date.now().toString().slice(-6)}`;
    const partnerTargetName = recipientPartner?.name || 'Smart Choice Provider';
    const methodLabel =
      mobilePaySource === 'wallet' ? 'Wallet' : 'Mobile Pay';

    recordServiceOrderToFinanceLedger({
      id: payId,
      serviceId: 'homeservices',
      customerName: profile.fullName,
      partnerId: recipientPartner?.id,
      partnerName: partnerTargetName,
      summary: `Direct Home Service Payment #${payId}`,
      amount,
      paymentMethod: methodLabel,
      countryCode: activeCountry.isoCode,
    });

    if (mobilePaySource === 'wallet') {
      const nextBalance = Number((currentBalanceAed - amount).toFixed(2));
      onChangePayMethod('wallet');
      onUpdateProfile({
        ...profile,
        mobilePaymentNumber: cleanMobile,
        walletBalanceAed: nextBalance,
      });
      const nextHist = appendHomeServiceWalletEntry(
        {
          id: `WAL-${Date.now()}`,
          title: 'Payment Sent To Provider',
          subtitle: `To ${partnerTargetName} via Admin Account · Paid from Smart Choice Wallet`,
          amountAed: amount,
          kind: 'debit',
          category: 'payment_debit',
          timeLabel: 'Just now',
        },
        profile,
        isPartner ? 'Partner' : 'Customer',
      );
      setWalletHistory(nextHist);
      setStatusBanner({
        tone: 'success',
        text: `Paid ${formatMoney(amount)} to ${partnerTargetName} from Smart Choice Wallet (Wallet balance deducted).`,
      });
    } else {
      onChangePayMethod('company_mobile');
      onUpdateProfile({
        ...profile,
        mobilePaymentNumber: cleanMobile,
      });
      const nextHist = appendHomeServiceWalletEntry(
        {
          id: `WAL-${Date.now()}`,
          title: 'Payment Sent To Provider',
          subtitle: `Mobile Payment (${cleanMobile}) → Company / Global Account · Wallet Unchanged`,
          amountAed: amount,
          kind: 'neutral',
          category: 'external_payment',
          timeLabel: 'Just now',
        },
        profile,
        isPartner ? 'Partner' : 'Customer',
      );
      setWalletHistory(nextHist);
      setStatusBanner({
        tone: 'success',
        text: `Mobile Payment of ${formatMoney(amount)} sent to Company Account for ${partnerTargetName}. Your Smart Choice Wallet balance remained unchanged.`,
      });
    }
    setActiveAction('none');
  };

  // Customer Payment via Bank Account -> NEVER increases Customer Wallet!
  // Routes through Admin Company / Global Account -> Commission cut -> Partner Share.
  // Deducts from Customer Wallet ONLY if Customer pays using Smart Choice Wallet.
  const handleBankPaymentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(bankPayAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatusBanner({
        tone: 'error',
        text: 'Enter a valid Bank Account Payment amount.',
      });
      return;
    }
    if (bankPaySource === 'wallet' && amount > currentBalanceAed) {
      setStatusBanner({
        tone: 'error',
        text: `Insufficient Smart Choice Wallet balance (${formatMoney(currentBalanceAed)}). Choose Bank Transfer or Add Funds first.`,
      });
      return;
    }
    if (isDuplicateSubmit(`bank-pay-${bankPaySource}-${amount}`)) return;

    const payId = `HSPAY-${Date.now().toString().slice(-6)}`;
    const partnerTargetName = recipientPartner?.name || 'Smart Choice Provider';
    const methodLabel = bankPaySource === 'wallet' ? 'Wallet' : 'Bank Transfer';

    recordServiceOrderToFinanceLedger({
      id: payId,
      serviceId: 'homeservices',
      customerName: profile.fullName,
      partnerId: recipientPartner?.id,
      partnerName: partnerTargetName,
      summary: `Direct Home Service Payment #${payId}`,
      amount,
      paymentMethod: methodLabel,
      countryCode: activeCountry.isoCode,
    });

    if (bankPaySource === 'wallet') {
      const nextBalance = Number((currentBalanceAed - amount).toFixed(2));
      onChangePayMethod('wallet');
      onUpdateProfile({
        ...profile,
        walletBalanceAed: nextBalance,
      });
      const nextHist = appendHomeServiceWalletEntry(
        {
          id: `WAL-${Date.now()}`,
          title: 'Payment Sent To Provider',
          subtitle: `To ${partnerTargetName} via Admin Account · Paid from Smart Choice Wallet`,
          amountAed: amount,
          kind: 'debit',
          category: 'payment_debit',
          timeLabel: 'Just now',
        },
        profile,
        isPartner ? 'Partner' : 'Customer',
      );
      setWalletHistory(nextHist);
      setStatusBanner({
        tone: 'success',
        text: `Paid ${formatMoney(amount)} to ${partnerTargetName} from Smart Choice Wallet (Wallet balance deducted).`,
      });
    } else {
      onChangePayMethod('company_bank');
      const nextHist = appendHomeServiceWalletEntry(
        {
          id: `WAL-${Date.now()}`,
          title: 'Payment Sent To Provider',
          subtitle: `Bank Payment (${profile.bankName}) → Company / Global Account · Wallet Unchanged`,
          amountAed: amount,
          kind: 'neutral',
          category: 'external_payment',
          timeLabel: 'Just now',
        },
        profile,
        isPartner ? 'Partner' : 'Customer',
      );
      setWalletHistory(nextHist);
      setStatusBanner({
        tone: 'success',
        text: `Bank Payment of ${formatMoney(amount)} sent to Company Account for ${partnerTargetName}. Your Smart Choice Wallet balance remained unchanged.`,
      });
    }
    setActiveAction('none');
  };

  return (
    <section aria-label="Smart Choice Wallet" className="flex flex-col gap-4 pb-2">
      {statusBanner && (
        <div
          role="status"
          className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px] font-label font-semibold border ${
            statusBanner.tone === 'success'
              ? 'bg-[#FFF7ED] border-[#FDBA74] text-[#9A3412]'
              : 'bg-error-container border-error/25 text-on-error-container'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#FED7AA] p-4 shadow-xs flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-[#C2410C]">
              {isPartner ? 'Partner Account' : 'Customer Account Holder'}
            </span>
            <h2 className="font-headline text-[18px] leading-[24px] font-bold text-[#111827] truncate">
              {profile.fullName}
            </h2>
            <p className="font-mono text-[13px] font-medium text-[#374151] tabular-nums truncate">
              {profile.phone}
            </p>
            <p className="font-body text-[13px] text-[#6B7280] truncate">{profile.email}</p>
          </div>
          {!editingUserInfo && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openUserEdit}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] hover:bg-[#FFEDD5] font-label text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  edit
                </span>
                <span>Edit / Update</span>
              </button>
              {!isPartner && (
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-label text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    logout
                  </span>
                  <span>Logout</span>
                </button>
              )}
            </div>
          )}
        </div>

        {editingUserInfo && (
          <form
            onSubmit={handleSaveUserInfo}
            className="pt-3 border-t border-[#FFEDD5] flex flex-col gap-2.5"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-[#111827]">
                Profile Name
              </span>
              <input
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Enter full name"
                className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2.5 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-[#111827]">
                Mobile Number
              </span>
              <input
                type="tel"
                required
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                placeholder="+971 50 000 0000"
                className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2.5 font-mono text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-[#111827]">
                Gmail / Email
              </span>
              <input
                type="email"
                required
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2.5 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingUserInfo(false)}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-[#374151] font-label text-[13px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[13px] font-bold cursor-pointer transition-colors"
              >
                Save Details
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Official Company WhatsApp Support (Customer & Partner Account) */}
      <CompanyWhatsAppBadge
        variant="compact"
        audience={isPartner ? 'Partner' : 'Customer'}
      />

      <div className="rounded-2xl bg-gradient-to-br from-[#F97316] via-[#EA580C] to-[#C2410C] text-white p-5 flex flex-col gap-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          {canShowBalance ? (
            <p className="font-headline text-[24px] sm:text-[28px] leading-tight font-extrabold text-white tabular-nums tracking-[-0.4px]">
              Your Balance: {formatMoney(currentBalanceAed)}
            </p>
          ) : (
            <span className="text-xs font-bold text-white/85">Wallet</span>
          )}
          <span className="font-mono text-[11px] font-semibold text-white/90">
            {activeCountry.flag} {activeCountry.currency}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveAction((prev) => (prev === 'withdraw' ? 'none' : 'withdraw'))}
            className="min-h-[44px] rounded-xl bg-white text-[#C2410C] hover:bg-[#FFF7ED] px-4 py-2.5 font-label text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              south_west
            </span>
            <span>Withdraw</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveAction((prev) => (prev === 'add-funds' ? 'none' : 'add-funds'))
            }
            className="min-h-[44px] rounded-xl bg-white/20 hover:bg-white/30 text-white border border-white/35 px-4 py-2.5 font-label text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add Funds</span>
          </button>
        </div>
      </div>

      {activeAction === 'add-funds' && (
        <form
          onSubmit={handleAddFundsSubmit}
          className="rounded-2xl bg-[#FFF7ED] border border-[#FDBA74] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[15px] font-bold text-[#9A3412]">
              Add Funds to Wallet
            </h3>
            <button
              type="button"
              onClick={() => setActiveAction('none')}
              className="font-label text-[12px] font-semibold text-[#C2410C] cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="font-body text-[11px] text-[#7C2D12]">
            Top up your own Smart Choice Wallet balance. Payments for services never add money here.
          </p>
          <div className="flex flex-wrap gap-2">
            {[100, 200, 500, 1000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAddFundsAmount(String(preset))}
                className={`px-3 py-1.5 rounded-lg font-mono text-[12px] font-bold cursor-pointer border ${
                  Number(addFundsAmount) === preset
                    ? 'bg-[#EA580C] text-white border-[#EA580C]'
                    : 'bg-white text-[#9A3412] border-[#FDBA74]'
                }`}
              >
                + AED {preset}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-[#111827]">
              Top-Up Source
            </span>
            <select
              value={addFundsSource}
              onChange={(e) =>
                setAddFundsSource(
                  e.target.value as 'Card / Apple Pay' | 'Bank Transfer' | 'Mobile Payment',
                )
              }
              className="rounded-xl bg-white border border-[#FDBA74] px-3 py-2 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            >
              <option value="Card / Apple Pay">Card / Apple Pay</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Mobile Payment">Mobile Payment</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-[#111827]">
              Add Funds Amount (AED)
            </span>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={addFundsAmount}
              onChange={(e) => setAddFundsAmount(e.target.value)}
              className="rounded-xl bg-white border border-[#FDBA74] px-3 py-2.5 font-mono text-[14px] font-bold text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
            />
          </label>
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[13px] font-bold cursor-pointer transition-colors"
          >
            Confirm Add Funds
          </button>
        </form>
      )}

      {activeAction === 'withdraw' && (
        <form
          onSubmit={handleConfirmWithdraw}
          className="rounded-2xl bg-[#FFF7ED] border border-[#FDBA74] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[15px] font-bold text-[#9A3412]">
              Withdraw Wallet Balance
            </h3>
            <button
              type="button"
              onClick={() => setActiveAction('none')}
              className="font-label text-[12px] font-semibold text-[#C2410C] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {[100, 250, 500, currentBalanceAed].map((preset, idx) => (
              <button
                key={`${preset}-${idx}`}
                type="button"
                onClick={() => setWithdrawAmount(String(preset))}
                className={`px-3 py-1.5 rounded-lg font-mono text-[12px] font-bold cursor-pointer border ${
                  Number(withdrawAmount) === preset
                    ? 'bg-[#EA580C] text-white border-[#EA580C]'
                    : 'bg-white text-[#9A3412] border-[#FDBA74]'
                }`}
              >
                {idx === 3 ? 'All Balance' : `AED ${preset}`}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-[#111827]">
              Withdrawal Amount (AED)
            </span>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="rounded-xl bg-white border border-[#FDBA74] px-3 py-2.5 font-mono text-[14px] font-bold text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setWithdrawDestination('bank')}
              className={`min-h-[44px] rounded-xl px-3 py-2 font-label text-[12px] font-bold border cursor-pointer ${
                withdrawDestination === 'bank'
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-white text-[#374151] border-[#FED7AA]'
              }`}
            >
              To Bank Account
            </button>
            <button
              type="button"
              onClick={() => setWithdrawDestination('mobile')}
              className={`min-h-[44px] rounded-xl px-3 py-2 font-label text-[12px] font-bold border cursor-pointer ${
                withdrawDestination === 'mobile'
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-white text-[#374151] border-[#FED7AA]'
              }`}
            >
              To Mobile Wallet
            </button>
          </div>
          <p className="font-body text-[12px] text-[#7C2D12]">
            {withdrawDestination === 'bank'
              ? `Transferring to: ${profile.bankName} (${profile.iban})`
              : `Transferring to: ${mobilePayNumber || profile.phone}`}
          </p>
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[13px] font-bold cursor-pointer transition-colors"
          >
            Confirm Withdraw
          </button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-[#FED7AA] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-9 h-9 rounded-xl bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[20px]">account_balance</span>
            </span>
            <div>
              <h3 className="font-headline text-[15px] font-bold text-[#111827]">Bank Account</h3>
              <p className="font-body text-[12px] text-[#6B7280]">Linked payout &amp; transfer bank</p>
            </div>
          </div>
          {!editingBank && (
            <button
              type="button"
              onClick={openBankEdit}
              className="min-h-[40px] px-3 rounded-xl bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5] font-label text-[12px] font-bold whitespace-nowrap cursor-pointer"
            >
              Change Bank
            </button>
          )}
        </div>

        {!editingBank ? (
          <div className="rounded-xl bg-[#FFF7ED]/70 border border-[#FFEDD5] p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] text-[#6B7280]">Bank Name</span>
              <span className="font-title text-[14px] font-bold text-[#111827]">
                {profile.bankName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] text-[#6B7280]">Account Number</span>
              <span className="font-mono text-[12px] font-semibold text-[#C2410C] tabular-nums text-right">
                {profile.iban}
              </span>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveBankDetails}
            className="flex flex-col gap-2.5 pt-2 border-t border-[#FFEDD5]"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-[#111827]">Bank Name</span>
              <input
                type="text"
                required
                value={draftBankName}
                onChange={(e) => setDraftBankName(e.target.value)}
                className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-[#111827]">
                Account Number / IBAN
              </span>
              <input
                type="text"
                required
                value={draftAccountNumber}
                onChange={(e) => setDraftAccountNumber(e.target.value)}
                className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-mono text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditingBank(false)}
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white text-[#374151] font-label text-[12px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#EA580C] text-white font-label text-[12px] font-bold cursor-pointer"
              >
                Save Bank
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-headline text-[15px] font-bold text-[#111827] px-0.5">
          {globalBankEnabled
            ? 'Payment Options (Company Bank, Mobile Pay & Global Bank)'
            : 'Payment Options (Company Bank & Mobile Pay)'}
        </h3>

        <div
          className={`rounded-2xl bg-white border p-4 flex flex-col gap-3 transition-colors ${
            preferredPayMethod === 'company_mobile' || preferredPayMethod === 'apple'
              ? 'border-[#EA580C]'
              : 'border-[#FED7AA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[21px]">smartphone</span>
              </span>
              <div className="min-w-0">
                <p className="font-title text-[14px] font-bold text-[#111827]">Mobile Payment</p>
                <p className="font-mono text-[12px] text-[#6B7280] truncate tabular-nums">
                  {mobilePayNumber || profile.phone} · Instant Service Payment
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveAction((prev) => (prev === 'mobile-pay' ? 'none' : 'mobile-pay'))
              }
              className="min-h-[40px] px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[12px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {activeAction === 'mobile-pay' ? 'Close' : 'Pay Provider'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#FFEDD5] text-[12px]">
            <span className="font-body text-[#6B7280]">
              {preferredPayMethod === 'company_mobile' || preferredPayMethod === 'apple'
                ? 'Active default method'
                : 'Set as default payment'}
            </span>
            <button
              type="button"
              onClick={() => {
                onChangePayMethod('company_mobile');
                setStatusBanner({
                  tone: 'success',
                  text: 'Mobile Payment selected as active payment option.',
                });
              }}
              className={`px-3 py-1.5 rounded-lg font-label text-[11px] font-bold cursor-pointer ${
                preferredPayMethod === 'company_mobile' || preferredPayMethod === 'apple'
                  ? 'bg-[#EA580C] text-white'
                  : 'bg-[#FFF7ED] text-[#C2410C]'
              }`}
            >
              {preferredPayMethod === 'company_mobile' || preferredPayMethod === 'apple'
                ? 'Selected'
                : 'Use Mobile Pay'}
            </button>
          </div>

          {activeAction === 'mobile-pay' && (
            <form
              onSubmit={handleMobilePaymentSubmit}
              className="pt-2 border-t border-[#FFEDD5] flex flex-col gap-2.5"
            >
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-[#111827]">
                  Provider / Worker Recipient
                </span>
                <select
                  value={selectedRecipientPartnerId}
                  onChange={(e) => setSelectedRecipientPartnerId(e.target.value)}
                  className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                >
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.trade})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMobilePaySource('external')}
                  className={`min-h-[40px] rounded-xl px-2.5 py-2 font-label text-[11px] font-bold border cursor-pointer ${
                    mobilePaySource === 'external'
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#374151] border-[#FED7AA]'
                  }`}
                >
                  Mobile Pay (Wallet Same)
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePaySource('wallet')}
                  className={`min-h-[40px] rounded-xl px-2.5 py-2 font-label text-[11px] font-bold border cursor-pointer ${
                    mobilePaySource === 'wallet'
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#374151] border-[#FED7AA]'
                  }`}
                >
                  Smart Choice Wallet (-)
                </button>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-[#111827]">
                  Mobile Number
                </span>
                <input
                  type="tel"
                  required
                  value={mobilePayNumber}
                  onChange={(e) => setMobilePayNumber(e.target.value)}
                  className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-mono text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-[#111827]">
                  Payment Amount (AED)
                </span>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={mobilePayAmount}
                  onChange={(e) => setMobilePayAmount(e.target.value)}
                  className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-mono text-[13px] font-bold text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
                />
              </label>
              <p className="font-body text-[11px] text-[#6B7280]">
                {mobilePaySource === 'wallet'
                  ? `Deducts ${mobilePayAmount || 0} AED from Smart Choice Wallet → Company Account → Service Provider Payout.`
                  : `Sends ${mobilePayAmount || 0} AED via Mobile Pay → Company Account → Service Provider Payout. Wallet stays ${formatMoney(currentBalanceAed)}.`}
              </p>
              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[13px] font-bold cursor-pointer"
              >
                Send Payment to Company Account
              </button>
            </form>
          )}
        </div>

        <div
          className={`rounded-2xl bg-white border p-4 flex flex-col gap-3 transition-colors ${
            preferredPayMethod === 'company_bank' || preferredPayMethod === 'visa'
              ? 'border-[#EA580C]'
              : 'border-[#FED7AA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[21px]">credit_card</span>
              </span>
              <div className="min-w-0">
                <p className="font-title text-[14px] font-bold text-[#111827]">
                  Bank Account Payment
                </p>
                <p className="font-mono text-[12px] text-[#6B7280] truncate tabular-nums">
                  {profile.bankName} · Direct Bank Transfer
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveAction((prev) => (prev === 'bank-pay' ? 'none' : 'bank-pay'))
              }
              className="min-h-[40px] px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[12px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {activeAction === 'bank-pay' ? 'Close' : 'Pay Provider'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#FFEDD5] text-[12px]">
            <span className="font-body text-[#6B7280]">
              {preferredPayMethod === 'company_bank' || preferredPayMethod === 'visa'
                ? 'Active default method'
                : 'Set as default payment'}
            </span>
            <button
              type="button"
              onClick={() => {
                onChangePayMethod('company_bank');
                setStatusBanner({
                  tone: 'success',
                  text: 'Bank Account Payment selected as active payment option.',
                });
              }}
              className={`px-3 py-1.5 rounded-lg font-label text-[11px] font-bold cursor-pointer ${
                preferredPayMethod === 'company_bank' || preferredPayMethod === 'visa'
                  ? 'bg-[#EA580C] text-white'
                  : 'bg-[#FFF7ED] text-[#C2410C]'
              }`}
            >
              {preferredPayMethod === 'company_bank' || preferredPayMethod === 'visa'
                ? 'Selected'
                : 'Use Bank Payment'}
            </button>
          </div>

          {activeAction === 'bank-pay' && (
            <form
              onSubmit={handleBankPaymentSubmit}
              className="pt-2 border-t border-[#FFEDD5] flex flex-col gap-2.5"
            >
              <div className="rounded-xl bg-[#FFF7ED]/70 border border-[#FFEDD5] px-3 py-2 text-[12px] text-[#7C2D12]">
                {profile.bankName} · <span className="font-mono">{profile.iban}</span>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-[#111827]">
                  Provider / Worker Recipient
                </span>
                <select
                  value={selectedRecipientPartnerId}
                  onChange={(e) => setSelectedRecipientPartnerId(e.target.value)}
                  className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-body text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                >
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.trade})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBankPaySource('external')}
                  className={`min-h-[40px] rounded-xl px-2.5 py-2 font-label text-[11px] font-bold border cursor-pointer ${
                    bankPaySource === 'external'
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#374151] border-[#FED7AA]'
                  }`}
                >
                  Bank Transfer (Wallet Same)
                </button>
                <button
                  type="button"
                  onClick={() => setBankPaySource('wallet')}
                  className={`min-h-[40px] rounded-xl px-2.5 py-2 font-label text-[11px] font-bold border cursor-pointer ${
                    bankPaySource === 'wallet'
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#374151] border-[#FED7AA]'
                  }`}
                >
                  Smart Choice Wallet (-)
                </button>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-[#111827]">
                  Payment Amount (AED)
                </span>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={bankPayAmount}
                  onChange={(e) => setBankPayAmount(e.target.value)}
                  className="rounded-xl bg-[#FFF7ED]/50 border border-[#FDBA74] px-3 py-2 font-mono text-[13px] font-bold text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
                />
              </label>
              <p className="font-body text-[11px] text-[#6B7280]">
                {bankPaySource === 'wallet'
                  ? `Deducts ${bankPayAmount || 0} AED from Smart Choice Wallet → Company Account → Service Provider Payout.`
                  : `Transfers ${bankPayAmount || 0} AED via Bank Account → Company Account → Service Provider Payout. Wallet stays ${formatMoney(currentBalanceAed)}.`}
              </p>
              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-label text-[13px] font-bold cursor-pointer"
              >
                Send Bank Payment
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#FED7AA] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="font-headline text-[15px] font-bold text-[#111827]">Wallet Activity</h3>
          <span className="font-label text-[11px] font-semibold text-[#C2410C] tabular-nums">
            {walletHistory.length} Entries
          </span>
        </div>
        <div className="flex flex-col divide-y divide-[#FFEDD5]">
          {walletHistory.map((item) => (
            <div
              key={item.id}
              className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    item.kind === 'credit'
                      ? 'bg-success-container text-on-success-container'
                      : item.kind === 'neutral'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-[#FFF7ED] text-[#EA580C]'
                  }`}
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    {item.kind === 'credit'
                      ? 'south_east'
                      : item.kind === 'neutral'
                        ? 'account_balance'
                        : 'north_east'}
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="font-title text-[13px] font-semibold text-[#111827] truncate">
                    {item.title}
                  </p>
                  <p className="font-body text-[11px] text-[#6B7280] truncate">
                    {item.subtitle} · {item.timeLabel}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`font-mono text-[13px] font-bold tabular-nums block ${
                    item.kind === 'credit'
                      ? 'text-success'
                      : item.kind === 'neutral'
                        ? 'text-slate-700'
                        : 'text-[#C2410C]'
                  }`}
                >
                  {item.kind === 'credit' ? '+' : item.kind === 'debit' ? '-' : ''}
                  {formatMoney(item.amountAed)}
                </span>
                <span className="font-label text-[10px] font-semibold text-[#6B7280] block">
                  {item.kind === 'credit'
                    ? 'Balance PLUS'
                    : item.kind === 'debit'
                      ? 'Balance MINUS'
                      : 'Wallet Unchanged'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ReferralQrScannerPanel
        compact
        accountId={
          isPartner
            ? matchedPartner?.id || `hs-partner-${(profile.phone || profile.fullName).replace(/\s+/g, '')}`
            : `hs-cust-${(profile.phone || profile.email || profile.fullName).replace(/\s+/g, '')}`
        }
        accountRole={isPartner ? 'partner' : 'customer'}
        accountName={profile.fullName}
        rewardAmountLabel={formatMoney(isPartner ? partnerAmount : customerAmount)}
        onScannedResult={(parsed) =>
          setStatusBanner({
            tone: 'success',
            text: `Scanned Referral QR: ${parsed.code}${parsed.uid ? ` (ID: ${parsed.uid})` : ''}`,
          })
        }
        onNotify={(msg) => setStatusBanner({ tone: 'success', text: msg })}
      />

      <CompanyPaymentBanner
        variant="light"
        serviceId="homeservices"
        serviceName="Home Services"
        countryCode={activeCountry.isoCode}
        allowProofUpload={!isPartner}
        defaultPaymentMethod={
          preferredPayMethod === 'company_global' && globalBankEnabled
            ? 'Global Bank'
            : preferredPayMethod === 'company_mobile'
              ? 'Mobile Payment'
              : 'Company Bank'
        }
        defaultCustomerName={profile.fullName}
        defaultCustomerPhone={profile.phone}
      />
    </section>
  );
}
