import React, { useEffect, useRef, useState } from 'react';
import { CompanyPaymentBanner } from '../components/CompanyPaymentBanner';
import { CountrySelector } from '../components/CountrySelector';
import { MainMenuButton } from '../components/MainMenuDrawer';
import { ReferralQrScannerPanel } from '../components/ReferralQrScannerPanel';
import {
  BottomNav,
  CompanyContactCard,
  RefundRequestModal,
  SmartImage,
} from '../components/SharedWidgets';
import { useSmartDrive } from '../context/SmartDriveContext';
import { useAppTranslations } from '../utils/appTranslations';
import { CountryItem, findCountryByCode, DEFAULT_COUNTRY } from '../data/countriesData';
import { IMAGES } from '../data/smartDriveData';
import {
  authenticatePartnerViaServer,
  inferCountryFromPhone,
  registerPartner,
  rollbackLocalPartnerAccount,
  updateActiveCustomerPhoto,
  upsertPartnerAccountFromServer,
} from '../utils/authStorage';
import {
  recordReferralActivityEvent,
  syncRegisteredPartnerToAdminPanel,
  useAdminReferralAmounts,
  useBalanceVisibilityControl,
  useCompanyBankAccounts,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { getCombinedCustomerBalance } from '../utils/customerWalletLedger';
import {
  detectCountryFromPhone,
  formatUserCityCountry,
  getCountryBankingConfig,
  getCountryByCode,
  getCurrency,
  getResolvedVehicleSpec,
  isRtlLanguage,
  tr,
  VEHICLE_ORDER,
} from '../utils/i18nAndCurrency';
import {
  UDHAAR_BLOCK_THRESHOLD,
  getPartnerWalletSummary,
  payPartnerUdhaar,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import { ensurePartnerFirebaseAuthAndSaveUserDoc } from '../firebase';

export const WalletScreen: React.FC = () => {
  const {
    navigate,
    role,
    setRole,
    partnerLoggedIn,
    setPartnerLoggedIn,
    logoutPartner,
    countryCode,
    currencyCode,
    language,
    users,
    orders,
    activeCustomer,
    activeDriver,
    setActiveDriverId,
    updateProfile,
    refreshBootstrap,
    pendingReferralCode,
    clearPendingReferralCode,
    joinWithReferral,
    customerWithdraws,
    driverTransactions,
    savedCards,
    addSavedCard,
    updateSavedCard,
    setDefaultCard,
    deleteSavedCard,
    refundRequests,
    globalAutoTransactions,
    submitWithdraw,
    sendMobileAccountMoney,
    markDriverCashDeposited,
    formatAmount,
    showToast,
    masterConfig,
    vatPct,
    commissionPct,
  } = useSmartDrive();
  const { t: at } = useAppTranslations();
  const balanceVisibility = useBalanceVisibilityControl();

  const [refundOpen, setRefundOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(activeDriver.photo || '');
  const [profileName, setProfileName] = useState(activeDriver.name || '');
  const [profileEmail, setProfileEmail] = useState(activeDriver.email || '');
  const [profilePhone, setProfilePhone] = useState(activeDriver.phone || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [partnerAuthTab, setPartnerAuthTab] = useState<'login' | 'signup'>('login');
  const [partnerAuthCountry, setPartnerAuthCountry] = useState<CountryItem>(
    () => findCountryByCode(countryCode) ?? DEFAULT_COUNTRY
  );
  const partnerAuthManualCountryRef = useRef(false);
  const [partnerAuthIdentifier, setPartnerAuthIdentifier] = useState('');
  const [partnerAuthPhone, setPartnerAuthPhone] = useState('');
  const [partnerAuthEmail, setPartnerAuthEmail] = useState('');
  const [partnerAuthPassword, setPartnerAuthPassword] = useState('');
  const [showPartnerAuthPassword, setShowPartnerAuthPassword] = useState(false);
  const [partnerAuthBusy, setPartnerAuthBusy] = useState(false);
  const [partnerAuthError, setPartnerAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!partnerAuthManualCountryRef.current) {
      setPartnerAuthCountry(findCountryByCode(countryCode) ?? DEFAULT_COUNTRY);
    }
  }, [countryCode]);
  const [referralCopied, setReferralCopied] = useState(false);
  const [refJoinName, setRefJoinName] = useState('');
  const [refJoinContact, setRefJoinContact] = useState('');
  const [refJoinRole, setRefJoinRole] = useState<'customer' | 'driver'>('customer');
  const [refJoining, setRefJoining] = useState(false);
  const [inviterInfo, setInviterInfo] = useState<{ name: string; referralCode: string } | null>(null);
  const [drvUdhaarPayMethod, setDrvUdhaarPayMethod] = useState<'Card' | 'Apple Pay' | 'Mobile Pay'>('Card');
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);

  const driveFinance = useServiceFinance();
  const driverUdhaarSummary = getPartnerWalletSummary(driveFinance, 'drive', {
    partnerId: activeDriver.id,
    partnerName: activeDriver.name,
  });

  const isPartnerLoggedIn = partnerLoggedIn || role === 'driver';
  const liveCompanyBankAccounts = useCompanyBankAccounts(countryCode);
  const { panel: superAdminPanel } = useSuperAdminPanel();
  const [copiedBankKey, setCopiedBankKey] = useState<string | null>(null);
  const [copiedCouponId, setCopiedCouponId] = useState<string | null>(null);
  const [bonusWithdrawOpen, setBonusWithdrawOpen] = useState(false);
  const [bonusAmount, setBonusAmount] = useState(() =>
    activeCustomer.bonusBalance >= 10 ? String(Math.min(100, Math.floor(activeCustomer.bonusBalance))) : '10'
  );

  // Customer Profile Editor State (Customer Wallet only)
  const [custEditOpen, setCustEditOpen] = useState(false);
  const [custPhoto, setCustPhoto] = useState(activeCustomer.photo || '');
  const [custName, setCustName] = useState(activeCustomer.name || '');
  const [custEmail, setCustEmail] = useState(activeCustomer.email || '');
  const [custPhone, setCustPhone] = useState(activeCustomer.phone || '');
  const [custProfileSaving, setCustProfileSaving] = useState(false);
  const custPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Customer My Bank Accounts Form State
  const [custAcctFormOpen, setCustAcctFormOpen] = useState(false);
  const [editingCustAcctId, setEditingCustAcctId] = useState<string | null>(null);
  const [custAcctType, setCustAcctType] = useState<'bank' | 'mobile'>('bank');
  const [custAcctBank, setCustAcctBank] = useState('Emirates NBD');
  const [custAcctHolder, setCustAcctHolder] = useState(activeCustomer.name || '');
  const [custAcctNumber, setCustAcctNumber] = useState('');
  const [custAcctMobile, setCustAcctMobile] = useState('');
  const [custAcctSaving, setCustAcctSaving] = useState(false);

  useEffect(() => {
    setCustPhoto(activeCustomer.photo || '');
    setCustName(activeCustomer.name || '');
    setCustEmail(activeCustomer.email || '');
    setCustPhone(activeCustomer.phone || '');
    if (!editingCustAcctId) {
      setCustAcctHolder((prev) => prev || activeCustomer.name || '');
    }
  }, [activeCustomer.id, activeCustomer.photo, activeCustomer.name, activeCustomer.email, activeCustomer.phone, editingCustAcctId]);

  useEffect(() => {
    setProfilePhoto(activeDriver.photo || '');
    setProfileName(activeDriver.name || '');
    setProfileEmail(activeDriver.email || '');
    setProfilePhone(activeDriver.phone || '');
  }, [activeDriver.id, activeDriver.photo, activeDriver.name, activeDriver.email, activeDriver.phone]);

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            setProfilePhoto(canvas.toDataURL('image/jpeg', 0.85));
            return;
          }
        } catch {
          // fallback to raw data url
        }
        setProfilePhoto(rawUrl);
      };
      img.onerror = () => setProfilePhoto(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileName.trim();
    const cleanEmail = profileEmail.trim();
    const cleanPhone = profilePhone.trim();
    const cleanPhoto = profilePhoto.trim() || activeDriver.photo;
    if (!cleanName || !cleanEmail || !cleanPhone) {
      showToast('Fields Required', 'Please enter Name, Email, and Phone Number.', 'warning');
      return;
    }
    setProfileSaving(true);
    try {
      await updateProfile(activeDriver.id, {
        photo: cleanPhoto,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
      });
      setEditProfileOpen(false);
      showToast('Profile Updated ✓', 'Partner photo, name, email, and phone number saved.', 'success');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePartnerMobileEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (partnerAuthBusy) return;
    setPartnerAuthError(null);
    const rawEntry = partnerAuthTab === 'signup' ? partnerAuthPhone : partnerAuthIdentifier;
    if (partnerAuthTab === 'login') {
      if (!partnerAuthIdentifier.trim()) {
        setPartnerAuthError('Please enter your Mobile Number or Email.');
        return;
      }
      if (!partnerAuthPassword) {
        setPartnerAuthError('Please enter your password.');
        return;
      }
    }
    const explicitPlusCountry =
      !rawEntry.includes('@') && rawEntry.trim().startsWith('+')
        ? inferCountryFromPhone(rawEntry)
        : null;
    const activeCountryItem = explicitPlusCountry ?? partnerAuthCountry;

    setPartnerAuthBusy(true);
    let localPartnerIdToRollback = '';
    try {
      if (partnerAuthTab === 'signup') {
        const emailPrefix = partnerAuthEmail.trim().split('@')[0] || 'Partner';
        const fullMobileForFb = partnerAuthPhone.trim().startsWith('+')
          ? partnerAuthPhone.trim()
          : `${activeCountryItem.dialCode} ${partnerAuthPhone.replace(/\D/g, '').replace(/^0+/, '')}`;
        const fbPartnerSync = await ensurePartnerFirebaseAuthAndSaveUserDoc({
          name: emailPrefix,
          mobileNumber: fullMobileForFb,
          email: partnerAuthEmail.trim(),
          password: partnerAuthPassword,
          country: activeCountryItem.code.toUpperCase() === 'AE' ? 'UAE' : activeCountryItem.name,
          countryCode: activeCountryItem.code,
          currency: activeCountryItem.currency,
          serviceId: 'drive',
          status: 'approved',
        });

        const localReg = registerPartner(
          'drive',
          activeCountryItem,
          '',
          partnerAuthPhone,
          partnerAuthPassword,
          undefined,
          undefined,
          {
            email: partnerAuthEmail.trim(),
            emailOtpVerified: true,
            countryCode: activeCountryItem.code,
            countryName: activeCountryItem.name,
            city: '',
            area: '',
            mapPin: { lat: 25.2048, lng: 55.2708 },
            otpVerified: true,
            idNumber: '',
            idExpiryDate: '',
            idFrontPhoto: { url: '', filePath: '' },
            idBackPhoto: { url: '', filePath: '' },
            bankDetails: {
              bankName: '',
              accountHolderName: emailPrefix,
              accountNumber: '',
              iban: '',
            },
          },
          undefined,
          fbPartnerSync.uid
        );

        if (!localReg.ok) {
          setPartnerAuthError(localReg.error);
          return;
        }

        localPartnerIdToRollback = localReg.account.id;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller ? window.setTimeout(() => controller.abort(), 8000) : undefined;
        let res: Response;
        try {
          res = await fetch('/api/auth/partner-register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            ...(controller ? { signal: controller.signal } : {}),
            body: JSON.stringify({
              id: localReg.account.id,
              serviceId: 'drive',
              originalServiceId: 'drive',
              phone: localReg.account.mobile,
              email: localReg.account.email,
              password: partnerAuthPassword,
              name: localReg.account.name,
              countryCode: localReg.account.countryCode,
              dialCode: localReg.account.dialCode,
              currency: localReg.account.currency,
              language,
              referralCode: pendingReferralCode || undefined,
            }),
          });
        } finally {
          if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          rollbackLocalPartnerAccount(localReg.account.id);
          setPartnerAuthError(data.error || 'Could not create partner account.');
          return;
        }

        syncRegisteredPartnerToAdminPanel(localReg.account);
        const srvPartner = data.partner || data.user;
        if (srvPartner?.id) {
          upsertPartnerAccountFromServer({
            ...srvPartner,
            serviceId: srvPartner.serviceId || 'drive',
          });
        }

        await refreshBootstrap();
        if (srvPartner?.id) {
          setActiveDriverId(srvPartner.id);
        }
        if (pendingReferralCode) {
          clearPendingReferralCode();
        }
        const srvStatus = String(srvPartner?.approvalStatus || 'approved').toLowerCase();
        const isAllowed =
          srvStatus !== 'rejected' &&
          srvStatus !== 'blocked' &&
          srvStatus !== 'suspended' &&
          srvStatus !== 'cancelled';
        setPartnerLoggedIn(isAllowed);
        setPartnerAuthPassword('');
        showToast(
          isAllowed ? 'Partner Account Active ✓' : 'Partner Account Restricted',
          data.referralReward?.applied
            ? `${srvPartner?.name || 'Partner'} registered! Bonus credited to ${data.referralReward.referrerName}. Account is active now.`
            : `Partner account active for ${localReg.account.mobile}. Welcome!`,
          isAllowed ? 'success' : 'info'
        );
        return;
      }

      // Partner Login via Mobile Number or Email (Server-verified + Service-scoped)
      const authRes = await authenticatePartnerViaServer({
        serviceId: 'drive',
        serviceTitle: 'Smart Drive',
        country: activeCountryItem,
        identifier: partnerAuthIdentifier,
        password: partnerAuthPassword,
        getServiceTitleById: (id) => id.toUpperCase(),
      });

      if (!authRes.ok) {
        const msg = authRes.rejectReason
          ? `${authRes.error} Reason: ${authRes.rejectReason}`
          : authRes.moreDocsRequestNote
            ? `${authRes.error} Admin Note: ${authRes.moreDocsRequestNote}`
            : authRes.error;
        setPartnerAuthError(msg);
        return;
      }

      await ensurePartnerFirebaseAuthAndSaveUserDoc({
        name: authRes.account.name,
        mobileNumber: authRes.account.mobile,
        email: authRes.account.email,
        password: partnerAuthPassword,
        country: authRes.account.partnerCountry || authRes.country.name,
        countryCode: authRes.account.countryCode || authRes.country.code,
        currency: authRes.account.currency || authRes.country.currency,
        serviceId: authRes.account.serviceId || 'drive',
        photoUrl: authRes.account.photoUrl,
        status: 'approved',
      });
      await refreshBootstrap();
      setActiveDriverId(authRes.account.id);
      setRole('driver');
      setPartnerLoggedIn(true);
      setPartnerAuthPassword('');
      showToast(
        'Partner Signed In ✓',
        `Welcome ${authRes.account.name}.`,
        'success'
      );
    } catch (err) {
      if (localPartnerIdToRollback) {
        rollbackLocalPartnerAccount(localPartnerIdToRollback);
      }
      setPartnerAuthError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Request timed out. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Authentication failed. Please try again.'
      );
    } finally {
      setPartnerAuthBusy(false);
    }
  };

  const bankingConfig = getCountryBankingConfig(countryCode);
  const custCountry = detectCountryFromPhone(activeCustomer.phone, countryCode || activeCustomer.countryCode);
  const drvCountry = detectCountryFromPhone(activeDriver.phone, countryCode || activeDriver.countryCode);
  const formatTxDate = (iso?: string, fallback?: string) => {
    if (iso) {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    return fallback || 'Recent';
  };

  const isDriver = role === 'driver';
  const activeWalletUser = isPartnerLoggedIn ? activeDriver : isDriver ? activeDriver : activeCustomer;
  const activeCurrencyInfo = getCurrency(countryCode);

  // Customer Withdraw Form State (auto-updates when countryCode changes)
  const [custWithdrawMode, setCustWithdrawMode] = useState<'bank' | 'mobile'>('bank');
  const [custAmount, setCustAmount] = useState('500');
  const [custBank, setCustBank] = useState<string>(() => bankingConfig.defaultBank);
  const [custIban, setCustIban] = useState<string>(() => bankingConfig.defaultAccountPlaceholder);
  const [custSentBanner, setCustSentBanner] = useState(false);

  // Driver Withdraw Modal/Form State (auto-updates when countryCode changes)
  const [drvWithdrawOpen, setDrvWithdrawOpen] = useState(false);
  const [drvWithdrawMode, setDrvWithdrawMode] = useState<'bank' | 'mobile'>('bank');
  const [drvAmount, setDrvAmount] = useState('500');
  const [drvBank, setDrvBank] = useState<string>(() => bankingConfig.defaultBank);
  const [drvIban, setDrvIban] = useState<string>(() => bankingConfig.defaultAccountPlaceholder);
  const [drvSentBanner, setDrvSentBanner] = useState(false);
  const [busy, setBusy] = useState(false);

  // Mobile Account Add Box + Send Money State (Customer & Driver)
  const [addMobOpen, setAddMobOpen] = useState(false);
  const [mobProvider, setMobProvider] = useState<string>(() => bankingConfig.defaultMobileAccount);
  const [mobNumber, setMobNumber] = useState<string>('');
  const [mobTitle, setMobTitle] = useState<string>(activeWalletUser.name);

  const [sendProvider, setSendProvider] = useState<string>(() => bankingConfig.defaultMobileAccount);
  const [sendRecipientMobile, setSendRecipientMobile] = useState<string>('');
  const [sendRecipientName, setSendRecipientName] = useState<string>('');
  const [sendToCountryCode, setSendToCountryCode] = useState<string>(() => countryCode || 'ae');
  const [sendAmountAed, setSendAmountAed] = useState<string>('100');
  const [sendNote, setSendNote] = useState<string>('');
  const [sendBusy, setSendBusy] = useState(false);
  const [sendSuccessMsg, setSendSuccessMsg] = useState<string>('');

  // Auto-switch Banks, Mobile Providers, and Account Placeholders whenever country changes
  useEffect(() => {
    const cfg = getCountryBankingConfig(countryCode);
    setCustBank(custWithdrawMode === 'mobile' ? cfg.defaultMobileAccount : cfg.defaultBank);
    setCustIban(custWithdrawMode === 'mobile' ? cfg.defaultMobilePlaceholder : cfg.defaultAccountPlaceholder);
    setDrvBank(drvWithdrawMode === 'mobile' ? cfg.defaultMobileAccount : cfg.defaultBank);
    setDrvIban(drvWithdrawMode === 'mobile' ? cfg.defaultMobilePlaceholder : cfg.defaultAccountPlaceholder);
    setMobProvider(cfg.defaultMobileAccount);
    setSendProvider(cfg.defaultMobileAccount);
    setSendToCountryCode(countryCode || 'ae');
  }, [countryCode, custWithdrawMode, drvWithdrawMode]);

  const savedMobileAccounts = savedCards.filter((c) => c.network === 'MOBILE_ACCOUNT');

  const { customerAmount, partnerAmount } = useAdminReferralAmounts();
  const targetTrips = Math.max(1, masterConfig.targetTrips || 10);
  const targetBonus = masterConfig.targetBonusAed || 100;
  const welcomeBonus = masterConfig.welcomeBonusAed || 50;
  const customerRefBonusAed = Math.max(
    0,
    Number(masterConfig.customerReferralBonusAed ?? customerAmount ?? masterConfig.referralBonusAed ?? 25)
  );
  const partnerRefBonusAed = Math.max(
    0,
    Number(masterConfig.partnerReferralBonusAed ?? partnerAmount ?? masterConfig.referralBonusAed ?? 60)
  );
  const referralBonusRewardAed =
    activeWalletUser.role === 'driver' ? partnerRefBonusAed : customerRefBonusAed;

  const activeReferralCode = (
    activeWalletUser.referralCode ||
    `SD-${activeWalletUser.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`
  ).toUpperCase();
  const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://smartdrive.app';
  const activeReferralLink = `${originBase}/?ref=${encodeURIComponent(activeReferralCode)}`;

  const activeUserReferralTransactions = [
    ...(activeWalletUser.role === 'driver' ? driverTransactions : customerWithdraws),
  ].filter(
    (tx) =>
      tx.userId === activeWalletUser.id &&
      tx.txType === 'Bonus' &&
      (tx.bank?.toLowerCase().includes('company') || tx.title.toLowerCase().includes('referral'))
  );

  useEffect(() => {
    if (!pendingReferralCode) {
      setInviterInfo(null);
      return;
    }
    const localMatch = users.find(
      (u) =>
        (u.referralCode || '').toUpperCase() === pendingReferralCode.toUpperCase() ||
        u.id.toUpperCase() === pendingReferralCode.toUpperCase()
    );
    if (localMatch) {
      setInviterInfo({
        name: localMatch.name,
        referralCode: localMatch.referralCode || pendingReferralCode,
      });
      return;
    }
    let cancelled = false;
    fetch(`/api/referrals/lookup/${encodeURIComponent(pendingReferralCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && data.referrer) {
          setInviterInfo({
            name: String(data.referrer.name || 'SMART DRIVE Member'),
            referralCode: String(data.referrer.referralCode || pendingReferralCode),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pendingReferralCode, users]);

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      return copied;
    } catch {
      return false;
    }
  };

  const handleCopyReferralLink = async () => {
    const ok = await copyTextSafely(activeReferralLink);
    recordReferralActivityEvent({
      action: 'SEND',
      senderId: activeWalletUser.id,
      senderRole: isDriver ? 'partner' : 'customer',
      senderName: activeWalletUser.name,
      senderPhone: activeWalletUser.phone,
      senderEmail: activeWalletUser.email,
      senderCountryCode: activeWalletUser.countryCode || countryCode,
      senderReferralCode: activeReferralCode,
      referralLink: activeReferralLink,
      channel: 'Link Copy',
    });
    if (ok) {
      setReferralCopied(true);
      showToast('Referral Link Copied ✓', 'Share this link to earn Company Bonus when friends join SMART DRIVE.', 'success');
      window.setTimeout(() => setReferralCopied(false), 2500);
    } else {
      showToast('Referral Link', activeReferralLink, 'info');
    }
  };

  const handleShareReferralLink = async () => {
    const shareData = {
      title: 'Join SMART DRIVE',
      text: `Join SMART DRIVE using my referral link!`,
      url: activeReferralLink,
    };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        recordReferralActivityEvent({
          action: 'SEND',
          senderId: activeWalletUser.id,
          senderRole: isDriver ? 'partner' : 'customer',
          senderName: activeWalletUser.name,
          senderPhone: activeWalletUser.phone,
          senderEmail: activeWalletUser.email,
          senderCountryCode: activeWalletUser.countryCode || countryCode,
          senderReferralCode: activeReferralCode,
          referralLink: activeReferralLink,
          channel: 'Link Share',
        });
        showToast('Referral Link Shared ✓', 'When your friend joins SMART DRIVE, Company Bonus will be added to your Wallet.', 'success');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyReferralLink();
  };

  const handleJoinViaReferralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (refJoining || !pendingReferralCode) return;
    const cleanName = refJoinName.trim();
    const cleanContact = refJoinContact.trim();
    if (!cleanName || !cleanContact) {
      showToast('Details Required', 'Enter your Full Name and Phone Number or Email to join SMART DRIVE.', 'warning');
      return;
    }
    const isEmail = cleanContact.includes('@');
    setRefJoining(true);
    const result = await joinWithReferral({
      name: cleanName,
      email: isEmail ? cleanContact : undefined,
      phone: isEmail ? undefined : cleanContact,
      role: refJoinRole,
      referralCode: pendingReferralCode,
    });
    setRefJoining(false);
    if (!result.ok) {
      showToast('Signup Error', result.error || 'Could not join SMART DRIVE.', 'error');
      return;
    }
    recordReferralActivityEvent({
      action: 'JOIN',
      senderReferralCode: pendingReferralCode,
      senderName: result.referralReward?.referrerName || inviterInfo?.name || 'Referrer',
      senderRewardAmount: result.referralReward?.bonusAed ?? referralBonusRewardAed,
      joinerId: result.user?.id,
      joinerRole: refJoinRole === 'driver' ? 'partner' : 'customer',
      joinerName: result.user?.name || cleanName,
      joinerPhone: isEmail ? undefined : cleanContact,
      joinerEmail: isEmail ? cleanContact : undefined,
      joinerCountryCode: result.user?.countryCode || countryCode,
      channel: 'Smart Drive Referral Join',
      syncServer: false,
    });
    setRefJoinName('');
    setRefJoinContact('');
    if (result.referralReward?.applied) {
      showToast(
        'Welcome to SMART DRIVE ✓',
        `Joined via ${result.referralReward.referrerName}'s link! Company Bonus (${formatAmount(result.referralReward.bonusAed || referralBonusRewardAed)}) credited to referrer.`,
        'success'
      );
    } else {
      showToast('Welcome to SMART DRIVE ✓', 'Your account and automatic Referral Link are ready in Wallet.', 'success');
    }
  };

  const custWithdrawable = activeCustomer.walletBalance + activeCustomer.bonusBalance;
  const driverRemainingTrips = Math.max(1, targetTrips - activeDriver.tripBonusProgress);
  const driverBonusPct = Math.min(100, Math.round((activeDriver.tripBonusProgress / targetTrips) * 100));

  const handleSelectBankOption = (optionName: string, scope: 'customer' | 'driver') => {
    const opt = bankingConfig.allOptions.find((o) => o.name === optionName);
    const matchingSavedMobile = savedMobileAccounts.find(
      (m) => m.bank.toLowerCase() === optionName.toLowerCase()
    );
    const nextAccountValue = matchingSavedMobile?.accountNumber || opt?.placeholder || bankingConfig.defaultAccountPlaceholder;
    if (scope === 'customer') {
      setCustBank(optionName);
      setCustIban(nextAccountValue);
    } else {
      setDrvBank(optionName);
      setDrvIban(nextAccountValue);
    }
  };

  const handleAddMobileAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = mobNumber.trim();
    if (!cleanNum || cleanNum.length < 4) {
      showToast('Mobile Number / ID Required', 'Enter a valid Mobile Account number or UPI ID.', 'warning');
      return;
    }
    const cleanDigits = cleanNum.replace(/[^a-zA-Z0-9]/g, '');
    const last4 = cleanDigits.slice(-4) || cleanNum.slice(-4);
    const holder = mobTitle.trim() || activeWalletUser.name;
    const providerOpt = bankingConfig.mobileAccounts.find((m) => m.name === mobProvider);

    await addSavedCard({
      id: `mob_${Date.now()}`,
      bank: mobProvider,
      type: `Mobile Account (${bankingConfig.flag} ${bankingConfig.countryName})`,
      network: 'MOBILE_ACCOUNT',
      last4,
      cardHolder: holder,
      exp: cleanNum,
      isDefault: savedMobileAccounts.length === 0,
      logoBg: 'bg-emerald-700',
      logoText: providerOpt?.shortTag || mobProvider.slice(0, 4).toUpperCase(),
      accountNumber: cleanNum,
      countryCode,
      ownerUserId: activeWalletUser.id,
      ownerRole: isDriver ? 'driver' : 'customer',
    });
    setAddMobOpen(false);
    setSendProvider(mobProvider);
    setSendRecipientMobile(cleanNum);
    setSendRecipientName(holder);
    setMobNumber('');
    showToast('Mobile Account Added ✓', `${mobProvider} (${cleanNum}) saved to Wallet & Admin Ledger.`, 'success');
  };

  const handleSendMobileMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendBusy) return;
    const amt = Number(sendAmountAed);
    if (!Number.isFinite(amt) || amt < 1) {
      showToast('Invalid Amount', 'Enter at least 1 AED base amount.', 'warning');
      return;
    }
    if (!sendRecipientMobile.trim()) {
      showToast('Mobile Required', 'Enter recipient Mobile Number or pick a saved Mobile Account.', 'warning');
      return;
    }
    setSendBusy(true);
    const ok = await sendMobileAccountMoney({
      senderId: activeWalletUser.id,
      roleScope: isDriver ? 'driver' : 'customer',
      provider: sendProvider,
      recipientMobile: sendRecipientMobile.trim(),
      recipientName: sendRecipientName.trim() || undefined,
      amountAed: amt,
      note: sendNote.trim() || undefined,
      countryCode,
      toCountryCode: sendToCountryCode,
    });
    setSendBusy(false);
    if (ok) {
      const toC = getCountryByCode(sendToCountryCode);
      const msg = `${formatAmount(amt)} sent via ${sendProvider} to ${toC.flag} ${sendRecipientMobile.trim()}`;
      setSendSuccessMsg(msg);
      setSendNote('');
      showToast('Mobile Account Money Sent ✓', msg, 'success');
    }
  };

  const handleCustomerWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const ok = await submitWithdraw({
      userId: activeCustomer.id,
      roleScope: 'customer',
      amountAed: Number(custAmount),
      bank: custBank,
      iban: custIban.trim() || custBank,
    });
    setBusy(false);
    if (ok) {
      setCustSentBanner(true);
      showToast('Withdraw Request Sent ✓', `${formatAmount(Number(custAmount))} requested via ${custBank}.`, 'success');
    }
  };

  const handleDriverWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const ok = await submitWithdraw({
      userId: activeDriver.id,
      roleScope: 'driver',
      amountAed: Number(drvAmount),
      bank: drvBank,
      iban: drvIban.trim() || drvBank,
    });
    setBusy(false);
    if (ok) {
      setDrvSentBanner(true);
      setDrvWithdrawOpen(false);
      showToast(
        'Withdraw Request Sent',
        'Withdraw Request Sent - Will arrive in 24 Hours.',
        'success'
      );
    }
  };

  const handleCustomerBonusWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const amt = Number(bonusAmount);
    if (!Number.isFinite(amt) || amt < 10) {
      showToast('Minimum 10 AED', 'Minimum bonus withdraw amount is 10 AED.', 'warning');
      return;
    }
    if (amt > activeCustomer.bonusBalance) {
      showToast(
        'Insufficient Bonus',
        `Your Bonus Balance is ${formatAmount(activeCustomer.bonusBalance)}.`,
        'warning'
      );
      return;
    }
    setBusy(true);
    const ok = await submitWithdraw({
      userId: activeCustomer.id,
      roleScope: 'customer',
      amountAed: amt,
      bank: custBank,
      iban: custIban.trim() || custBank,
      fromBonus: true,
    });
    setBusy(false);
    if (ok) {
      setCustSentBanner(true);
      setBonusWithdrawOpen(false);
      showToast(
        'Bonus Withdraw Requested ✓',
        `${formatAmount(amt)} bonus withdraw requested to ${custBank}.`,
        'success'
      );
    }
  };

  if (role === 'customer') {
    const normalizedCc = (countryCode || 'ae').trim().toLowerCase();
    const displayedCompanyBanks: Array<{
      id: string;
      bankName: string;
      accountTitle: string;
      iban: string;
      accountNumber?: string;
      countryFlag?: string;
      countryName?: string;
      isGlobal?: boolean;
      isGlobalMobile?: boolean;
    }> = liveCompanyBankAccounts
      .map((acc) => {
        const isGlbMob = Boolean(acc.isGlobalMobile);
        const primaryNumber = isGlbMob
          ? acc.paymentNumber || acc.mobilePayNumber || acc.contactNumber || acc.iban || acc.accountNumber
          : acc.iban || acc.accountNumber || acc.mobilePayNumber || '';
        return {
          id: acc.id,
          bankName: isGlbMob
            ? acc.mobileName || acc.mobilePayProvider || acc.bankName
            : acc.bankName,
          accountTitle: acc.accountTitle || acc.companyName || 'Smart Choice Services LLC',
          iban: primaryNumber,
          accountNumber: acc.accountNumber,
          countryFlag: acc.countryFlag,
          countryName: acc.countryName,
          isGlobal: Boolean(acc.isGlobal),
          isGlobalMobile: isGlbMob,
        };
      })
      .filter((b) => Boolean(b.iban || b.bankName));

    const customerBonusWithdraws = customerWithdraws.filter(
      (tx) => tx.userId === activeCustomer.id && tx.txType === 'Withdraw'
    );

    const customerSavedAccounts = savedCards.filter(
      (c) => c.ownerRole !== 'driver' && (!c.ownerUserId || c.ownerUserId === activeCustomer.id)
    );

    const bankDropdownOptions = Array.from(
      new Set([
        'Emirates NBD',
        'ADCB',
        'FAB',
        'Mashreq',
        ...bankingConfig.banks.map((b) => b.name),
      ])
    );

    const mobileDropdownOptions = Array.from(
      new Set(bankingConfig.mobileAccounts.map((m) => m.name))
    );

    const handleCustPhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawUrl) return;
        const persistPhoto = (finalUrl: string) => {
          setCustPhoto(finalUrl);
          updateActiveCustomerPhoto(finalUrl);
          void updateProfile(activeCustomer.id, { photo: finalUrl });
          showToast('Photo Updated ✓', 'Your profile photo is updated across Wallet, Orders & Chat.', 'success');
        };
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 320;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              persistPhoto(canvas.toDataURL('image/jpeg', 0.85));
              return;
            }
          } catch {
            // fallback
          }
          persistPhoto(rawUrl);
        };
        img.onerror = () => persistPhoto(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    };

    const handleSaveCustProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanName = custName.trim();
      const cleanEmail = custEmail.trim();
      const cleanPhone = custPhone.trim();
      const cleanPhoto = custPhoto.trim() || activeCustomer.photo;
      if (!cleanName || !cleanEmail || !cleanPhone) {
        showToast('Fields Required', 'Please enter Name, Email, and Mobile Number.', 'warning');
        return;
      }
      setCustProfileSaving(true);
      try {
        await updateProfile(activeCustomer.id, {
          photo: cleanPhoto,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
        });
        if (cleanPhoto) {
          updateActiveCustomerPhoto(cleanPhoto);
        }
        setCustEditOpen(false);
        showToast('Profile Saved ✓', 'Name, Email, Mobile & Photo synced to Orders and Chat.', 'success');
      } finally {
        setCustProfileSaving(false);
      }
    };

    const openAddNewCustAccount = () => {
      setEditingCustAcctId(null);
      setCustAcctType('bank');
      setCustAcctBank(bankDropdownOptions[0] || 'Emirates NBD');
      setCustAcctHolder(activeCustomer.name || '');
      setCustAcctNumber('');
      setCustAcctMobile('');
      setCustAcctFormOpen(true);
    };

    const openEditCustAccount = (acc: (typeof savedCards)[number]) => {
      const isMob = acc.network === 'MOBILE_ACCOUNT' || acc.type.toLowerCase().includes('mobile');
      setEditingCustAcctId(acc.id);
      setCustAcctType(isMob ? 'mobile' : 'bank');
      setCustAcctBank(acc.bank || (isMob ? mobileDropdownOptions[0] || 'e& money' : 'Emirates NBD'));
      setCustAcctHolder(acc.cardHolder || activeCustomer.name || '');
      const rawVal = acc.accountNumber || acc.last4 || '';
      if (isMob) {
        setCustAcctMobile(rawVal);
        setCustAcctNumber('');
      } else {
        setCustAcctNumber(rawVal);
        setCustAcctMobile('');
      }
      setCustAcctFormOpen(true);
    };

    const handleSaveCustAccount = async (e: React.FormEvent) => {
      e.preventDefault();
      const holder = custAcctHolder.trim();
      const rawAcc = custAcctType === 'mobile' ? custAcctMobile.trim() : custAcctNumber.trim();
      if (!holder) {
        showToast('Holder Name Required', 'Enter Account Holder Name.', 'warning');
        return;
      }
      if (!rawAcc || rawAcc.replace(/\s+/g, '').length < 4) {
        showToast(
          custAcctType === 'mobile' ? 'Mobile Number Required' : 'IBAN / Account Number Required',
          custAcctType === 'mobile'
            ? 'Enter valid Mobile Pay number.'
            : 'Enter valid IBAN or Bank Account number.',
          'warning'
        );
        return;
      }
      const cleanAcc = rawAcc.replace(/\s+/g, ' ').trim();
      const digitsOnly = cleanAcc.replace(/[^a-zA-Z0-9]/g, '');
      const last4 = digitsOnly.slice(-4).padStart(4, '*');
      const isMob = custAcctType === 'mobile';
      setCustAcctSaving(true);
      try {
        if (editingCustAcctId) {
          await updateSavedCard(editingCustAcctId, {
            bank: custAcctBank,
            type: isMob ? 'Mobile Pay' : 'Bank Account',
            network: isMob ? 'MOBILE_ACCOUNT' : 'IBAN',
            last4,
            cardHolder: holder,
            exp: isMob ? 'Active' : 'IBAN',
            logoBg: isMob ? 'bg-emerald-700' : 'bg-navy',
            logoText: 'text-white',
            accountNumber: cleanAcc,
            countryCode: normalizedCc,
          });
          showToast('Account Updated ✓', `${custAcctBank} (**** ${last4}) updated.`, 'success');
        } else {
          await addSavedCard({
            id: `cust_acc_${Date.now()}`,
            bank: custAcctBank,
            type: isMob ? 'Mobile Pay' : 'Bank Account',
            network: isMob ? 'MOBILE_ACCOUNT' : 'IBAN',
            last4,
            cardHolder: holder,
            exp: isMob ? 'Active' : 'IBAN',
            isDefault: customerSavedAccounts.length === 0,
            logoBg: isMob ? 'bg-emerald-700' : 'bg-navy',
            logoText: 'text-white',
            accountNumber: cleanAcc,
            countryCode: normalizedCc,
            ownerUserId: activeCustomer.id,
            ownerRole: 'customer',
          });
          showToast('Account Added ✓', `${custAcctBank} (**** ${last4}) saved to My Bank Accounts.`, 'success');
        }
        setCustAcctFormOpen(false);
        setEditingCustAcctId(null);
      } finally {
        setCustAcctSaving(false);
      }
    };

    const applySavedAccountToWithdraw = (acc: (typeof savedCards)[number]) => {
      const isMob = acc.network === 'MOBILE_ACCOUNT' || acc.type.toLowerCase().includes('mobile');
      setCustWithdrawMode(isMob ? 'mobile' : 'bank');
      setCustBank(acc.bank);
      setCustIban(acc.accountNumber || `**** ${acc.last4}`);
    };

    const customerCoupons = (() => {
      const adminCoupons = superAdminPanel.coupons || [];
      const hasDriveSpecific = adminCoupons.some(
        (c) => c.code.toUpperCase() === 'DRIVE15' || c.services.includes('drive')
      );
      const list = [...adminCoupons];
      if (!hasDriveSpecific) {
        list.unshift({
          id: 'cp-drive-15',
          code: 'DRIVE15',
          title: '15% Off SMART DRIVE Ride & Pickup',
          discountPct: 15,
          maxDiscount: 40,
          minOrder: 50,
          startDate: '2026-11-01',
          endDate: '2026-12-31',
          services: ['drive'],
          cities: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman'],
          firstOrderOnly: false,
          festivalName: 'SMART DRIVE Saver',
        });
      }
      return list;
    })();

    const handleCopyCouponCode = async (couponId: string, code: string) => {
      const ok = await copyTextSafely(code);
      if (ok) {
        setCopiedCouponId(couponId);
        showToast('Coupon Copied ✓', `Promo code ${code} copied to clipboard.`, 'success');
        window.setTimeout(() => {
          setCopiedCouponId((curr) => (curr === couponId ? null : curr));
        }, 2200);
      } else {
        showToast('Coupon Code', code, 'info');
      }
    };

    const handleCopyCompanyIban = async (bankKey: string, bankName: string, iban: string) => {
      const ok = await copyTextSafely(iban);
      if (ok) {
        setCopiedBankKey(bankKey);
        showToast('IBAN Copied ✓', `${bankName} IBAN copied to clipboard.`, 'success');
        window.setTimeout(() => {
          setCopiedBankKey((curr) => (curr === bankKey ? null : curr));
        }, 2200);
      } else {
        showToast(bankName, `IBAN: ${iban}`, 'info');
      }
    };

    return (
      <div
        dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
        className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24"
      >
        <header className="bg-navy text-white px-4 pt-3 pb-3 shadow-md relative z-10">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MainMenuButton />
              <button
                type="button"
                onClick={() => navigate('customer-home')}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                title="Back to Home"
              >
                <span className="material-symbols-outlined text-lg">arrow_back</span>
              </button>
              <div className="min-w-0">
                <h1 className="font-headline text-title-lg text-white font-bold leading-none truncate">
                  {at.walletTitle}
                </h1>
                <p className="font-body text-[10px] text-orange tracking-wide uppercase font-semibold truncate">
                  Profile • Banks • Bonus • Coupons
                </p>
              </div>
            </div>
            <span className="text-[11px] bg-white/10 border border-white/20 text-white px-2.5 py-1 rounded-full font-mono font-bold shrink-0">
              {bankingConfig.flag} {currencyCode}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 space-y-4 max-w-md mx-auto w-full">
          {/* 0) CUSTOMER PROFILE CARD (PHOTO + NAME + EMAIL + MOBILE + EDIT) */}
          <section className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3">
            <input
              ref={custPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleCustPhotoFileChange}
              className="hidden"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <SmartImage
                    src={custPhoto || activeCustomer.photo || IMAGES.customerAvatar}
                    alt={activeCustomer.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-orange shadow-xs"
                  />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange block">
                    Customer Profile
                  </span>
                  <strong className="font-headline text-base font-extrabold text-navy block truncate">
                    {activeCustomer.name}
                  </strong>
                  <span className="text-[11px] text-slate-600 block truncate">
                    {activeCustomer.email || 'tariq@gmail.com'}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-navy block truncate">
                    {activeCustomer.phone}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustEditOpen((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-navy hover:bg-navy-dark text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">edit</span>
                <span>{custEditOpen ? 'Close' : 'Edit'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => custPhotoInputRef.current?.click()}
                className="flex-1 py-2 px-3 rounded-xl bg-orange/10 hover:bg-orange/20 border border-orange/40 text-navy font-headline text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-sm text-orange">photo_camera</span>
                <span>Change Photo / Upload Photo</span>
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                className="py-2 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-headline text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-sm">logout</span>
                <span>Logout</span>
              </button>
            </div>

            {custEditOpen && (
              <form
                onSubmit={handleSaveCustProfile}
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs"
              >
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="Tariq Mansoori"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    placeholder="tariq@gmail.com"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-navy"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="+971 50 1234567"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-navy"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCustEditOpen(false)}
                    className="py-2 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    {at.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={custProfileSaving}
                    className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold cursor-pointer disabled:opacity-60"
                  >
                    {custProfileSaving ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 1) COMPANY BANK ACCOUNTS */}
          <section className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-orange text-lg">account_balance</span>
                <div>
                  <h2 className="font-headline font-bold text-navy text-sm">
                    {at.companyBankAccountsTitle}
                  </h2>
                  <p className="text-[10px] text-slate-500 font-medium">
                    Send ride or delivery payment directly to Company Bank
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-navy">
                {bankingConfig.flag} {bankingConfig.countryName}
              </span>
            </div>

            <div className="space-y-2">
              {displayedCompanyBanks.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                  No Company Bank Accounts are currently visible (turned OFF in Admin).
                </div>
              ) : (
                displayedCompanyBanks.map((bank) => {
                  const isCopied = copiedBankKey === bank.id;
                  return (
                    <div
                      key={bank.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[11px] text-slate-600 truncate">
                          Bank Name:{' '}
                          <strong className="font-headline text-xs font-extrabold text-navy">
                            {bank.bankName}
                          </strong>
                          {bank.isGlobal && (
                            <span className="ml-1.5 text-[9px] font-extrabold text-indigo-700">
                              (Global)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          Account Title:{' '}
                          <strong className="font-semibold text-slate-900">{bank.accountTitle}</strong>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          Account Number / IBAN:{' '}
                          <span className="font-mono font-bold text-slate-900">{bank.iban}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyCompanyIban(bank.id, bank.bankName, bank.iban)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                          isCopied
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white hover:bg-navy hover:text-white text-navy border-slate-300'
                        }`}
                      >
                        {isCopied ? at.copiedBadge : at.copyBtn}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* 2) MY BANK ACCOUNTS */}
          <section className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="min-w-0">
                <h2 className="font-headline font-bold text-navy text-sm leading-tight">
                  {at.myBankAccountsTitle}
                </h2>
                <p className="text-[10px] text-slate-500 font-medium">
                  Save your Bank Account or Mobile Pay for Bonus Withdraw
                </p>
              </div>
              <button
                type="button"
                onClick={openAddNewCustAccount}
                className="px-2.5 py-1.5 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline text-[11px] font-bold shrink-0 cursor-pointer shadow-xs"
              >
                + Add New Account
              </button>
            </div>

            {custAcctFormOpen && (
              <form
                onSubmit={handleSaveCustAccount}
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="font-headline text-navy text-xs">
                    {editingCustAcctId ? 'Edit Saved Account' : 'Add New Bank / Mobile Pay Account'}
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      setCustAcctFormOpen(false);
                      setEditingCustAcctId(null);
                    }}
                    className="text-slate-500 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Type</label>
                  <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setCustAcctType('bank');
                        setCustAcctBank(bankDropdownOptions[0] || 'Emirates NBD');
                      }}
                      className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                        custAcctType === 'bank'
                          ? 'bg-navy text-white shadow-xs'
                          : 'text-slate-600 hover:text-navy'
                      }`}
                    >
                      Bank Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustAcctType('mobile');
                        setCustAcctBank(mobileDropdownOptions[0] || bankingConfig.defaultMobileAccount);
                      }}
                      className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                        custAcctType === 'mobile'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-emerald-800'
                      }`}
                    >
                      Mobile Pay
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {custAcctType === 'mobile' ? 'Mobile Pay Provider' : 'Bank Name'}
                  </label>
                  <select
                    value={custAcctBank}
                    onChange={(e) => setCustAcctBank(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
                  >
                    {(custAcctType === 'mobile' ? mobileDropdownOptions : bankDropdownOptions).map(
                      (optName) => (
                        <option key={optName} value={optName}>
                          {optName}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Account Holder Name</label>
                  <input
                    type="text"
                    value={custAcctHolder}
                    onChange={(e) => setCustAcctHolder(e.target.value)}
                    placeholder={activeCustomer.name || 'Tariq Mansoori'}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
                  />
                </div>

                {custAcctType === 'mobile' ? (
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Mobile Number</label>
                    <input
                      type="tel"
                      value={custAcctMobile}
                      onChange={(e) => setCustAcctMobile(e.target.value)}
                      placeholder={bankingConfig.defaultMobilePlaceholder}
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-navy"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      IBAN / Account Number
                    </label>
                    <input
                      type="text"
                      value={custAcctNumber}
                      onChange={(e) => setCustAcctNumber(e.target.value)}
                      placeholder={bankingConfig.defaultAccountPlaceholder}
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-navy"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={custAcctSaving}
                  className="w-full py-2.5 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs shadow cursor-pointer disabled:opacity-60"
                >
                  {custAcctSaving ? 'Saving...' : 'Save Account'}
                </button>
              </form>
            )}

            {customerSavedAccounts.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                No personal account added yet. Tap &quot;+ Add New Account&quot; to add yours.
              </div>
            ) : (
              <div className="space-y-2">
                {customerSavedAccounts.map((acc) => {
                  const isMob =
                    acc.network === 'MOBILE_ACCOUNT' || acc.type.toLowerCase().includes('mobile');
                  return (
                    <div
                      key={acc.id}
                      className={`p-3 rounded-xl border space-y-2 ${
                        acc.isDefault
                          ? 'bg-emerald-50/60 border-emerald-400'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="font-headline text-xs font-extrabold text-navy">
                              {acc.bank} - **** {acc.last4} - {acc.cardHolder}
                            </strong>
                            {acc.isDefault && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                                Default
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 font-semibold block truncate">
                            {isMob ? 'Mobile Pay' : 'Bank Account'}
                            {acc.accountNumber ? ` • ${acc.accountNumber}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                        {!acc.isDefault && (
                          <button
                            type="button"
                            onClick={() => {
                              void setDefaultCard(acc.id).then(() => {
                                showToast('Default Updated ✓', `${acc.bank} (**** ${acc.last4}) set as Default.`, 'success');
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-300 cursor-pointer transition-colors"
                          >
                            Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditCustAccount(acc)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-navy hover:text-white text-navy border border-slate-300 cursor-pointer transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteSavedCard(acc.id).then(() => {
                              showToast('Account Deleted', `${acc.bank} (**** ${acc.last4}) removed.`, 'info');
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 cursor-pointer transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3) CUSTOMER BONUS ONLY + WITHDRAW BONUS */}
          <section className="bg-gradient-to-br from-navy via-[#172C50] to-navy-dark text-white rounded-2xl p-5 shadow-lg border-2 border-orange/60 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-orange text-xl">card_giftcard</span>
                <span className="font-headline font-bold text-sm text-white">
                  Customer Bonus
                </span>
              </div>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-bold">
                {activeCustomer.name}
              </span>
            </div>

            {balanceVisibility.showCustomerBalance && (
              <div className="bg-white/10 rounded-xl p-4 border border-white/15 text-center">
                <strong className="font-headline font-black text-2xl sm:text-3xl text-emerald-300 font-mono tracking-tight block">
                  Your Balance: {formatAmount(getCombinedCustomerBalance(activeCustomer.walletBalance, activeCustomer.bonusBalance))}
                </strong>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const nextOpen = !bonusWithdrawOpen;
                if (nextOpen) {
                  const defAcc =
                    customerSavedAccounts.find((c) => c.isDefault) || customerSavedAccounts[0];
                  if (defAcc) {
                    applySavedAccountToWithdraw(defAcc);
                  }
                }
                setBonusWithdrawOpen(nextOpen);
              }}
              className="w-full py-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-base">account_balance_wallet</span>
              <span>Withdraw Bonus</span>
            </button>

            {custSentBanner && (
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
                <span>✓ Bonus Withdraw Request Sent!</span>
                <button
                  type="button"
                  onClick={() => setCustSentBanner(false)}
                  className="font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {bonusWithdrawOpen && (
              <form
                onSubmit={handleCustomerBonusWithdraw}
                className="bg-white text-navy rounded-xl p-3.5 space-y-3 text-xs"
              >
                {customerSavedAccounts.length > 0 && (
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      Quick Select From My Saved Accounts:
                    </label>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {customerSavedAccounts.map((acc) => {
                        const selected =
                          custBank === acc.bank &&
                          custIban === (acc.accountNumber || `**** ${acc.last4}`);
                        return (
                          <button
                            key={`wd-${acc.id}`}
                            type="button"
                            onClick={() => applySavedAccountToWithdraw(acc)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                              selected
                                ? 'bg-orange text-white border-orange'
                                : 'bg-slate-50 text-navy border-slate-200 hover:border-navy'
                            }`}
                          >
                            {acc.bank} •••• {acc.last4} {acc.isDefault ? '(Default)' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setCustWithdrawMode('bank');
                      setCustBank(bankingConfig.defaultBank);
                      setCustIban(bankingConfig.defaultAccountPlaceholder);
                    }}
                    className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer transition-colors ${
                      custWithdrawMode === 'bank'
                        ? 'bg-navy text-white shadow'
                        : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    🏦 Bank Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustWithdrawMode('mobile');
                      const firstMob = bankingConfig.mobileAccounts[0];
                      setCustBank(firstMob?.name || bankingConfig.defaultMobileAccount);
                      setCustIban(firstMob?.placeholder || bankingConfig.defaultMobilePlaceholder);
                    }}
                    className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer transition-colors ${
                      custWithdrawMode === 'mobile'
                        ? 'bg-emerald-700 text-white shadow'
                        : 'text-slate-600 hover:text-emerald-800'
                    }`}
                  >
                    📱 Mobile Pay
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {custWithdrawMode === 'mobile'
                      ? 'Select Mobile Pay Account:'
                      : 'Select Your Bank:'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(custWithdrawMode === 'mobile'
                      ? bankingConfig.mobileAccounts
                      : bankingConfig.banks
                    ).map((opt) => (
                      <button
                        key={opt.name}
                        type="button"
                        onClick={() => handleSelectBankOption(opt.name, 'customer')}
                        className={`py-2 px-2 rounded-lg border text-[11px] font-bold cursor-pointer truncate ${
                          custBank === opt.name
                            ? opt.kind === 'mobile_account'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-navy text-white border-navy'
                            : opt.kind === 'mobile_account'
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-slate-50 text-navy border-slate-200'
                        }`}
                      >
                        {opt.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {custWithdrawMode === 'mobile'
                      ? `${custBank} Mobile Number / ID:`
                      : bankingConfig.accountLabel}
                  </label>
                  <input
                    type="text"
                    value={custIban}
                    onChange={(e) => setCustIban(e.target.value)}
                    placeholder={
                      bankingConfig.allOptions.find((o) => o.name === custBank)?.placeholder ||
                      (custWithdrawMode === 'mobile'
                        ? bankingConfig.defaultMobilePlaceholder
                        : bankingConfig.defaultAccountPlaceholder)
                    }
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-navy"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Withdraw Bonus Amount (Available: {formatAmount(activeCustomer.bonusBalance)}):
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={Math.max(10, activeCustomer.bonusBalance)}
                    value={bonusAmount}
                    onChange={(e) => setBonusAmount(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy"
                  />
                </div>

                {activeCustomer.bonusBalance < 10 && (
                  <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Minimum bonus withdraw is {formatAmount(10)}.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy || activeCustomer.bonusBalance < 10}
                  className={`w-full py-2.5 rounded-xl text-white font-headline font-bold text-xs shadow cursor-pointer disabled:opacity-50 ${
                    custWithdrawMode === 'mobile'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-orange hover:bg-orange-dark'
                  }`}
                >
                  {busy
                    ? 'PROCESSING...'
                    : `Confirm Withdraw Bonus (${custBank})`}
                </button>
              </form>
            )}
          </section>

          {/* 4) MY COUPONS - CUSTOMER COUPONS */}
          <section className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-orange text-lg">confirmation_number</span>
                <div>
                  <h2 className="font-headline font-bold text-navy text-sm">
                    My Coupons - Customer Coupons
                  </h2>
                  <p className="text-[10px] text-slate-500 font-medium">
                    Copy promo code &amp; apply discounts on your rides
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange/15 text-orange-dark">
                {customerCoupons.length} Active
              </span>
            </div>

            <div className="space-y-2">
              {customerCoupons.map((cp) => {
                const isCopied = copiedCouponId === cp.id;
                return (
                  <div
                    key={cp.id}
                    className="p-3 rounded-xl bg-gradient-to-r from-orange/5 to-amber-50 border border-orange/30 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-navy text-white tracking-wider">
                          {cp.code}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          {cp.discountPct}% OFF
                        </span>
                      </div>
                      <strong className="font-headline text-xs font-bold text-navy block truncate">
                        {cp.title}
                      </strong>
                      <span className="text-[10px] text-slate-600 block truncate">
                        Min {formatAmount(cp.minOrder)} • Max {formatAmount(cp.maxDiscount)} • Valid till {cp.endDate}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCouponCode(cp.id, cp.code)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                        isCopied
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white hover:bg-orange hover:text-white text-navy border-orange/40'
                      }`}
                    >
                      {isCopied ? 'Copied ✓' : 'Copy Code'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5) CUSTOMER REFERRAL QR CODE & SCANNER */}
          <ReferralQrScannerPanel
            accountId={activeCustomer.id}
            accountRole="customer"
            accountName={activeCustomer.name}
            referralCode={activeCustomer.referralCode}
            rewardAmountLabel={formatAmount(customerRefBonusAed)}
            onScannedResult={(parsed) => {
              const matched = users.find(
                (u) =>
                  (u.referralCode || '').toUpperCase() === parsed.code.toUpperCase() ||
                  u.id.toUpperCase() === parsed.code.toUpperCase()
              );
              if (matched) {
                showToast(
                  'Referral QR Verified ✓',
                  `${matched.name} (${parsed.code}) recognized! Bonus reward: ${formatAmount(customerRefBonusAed)}.`,
                  'success'
                );
              } else {
                showToast(
                  'QR Code Scanned ✓',
                  `Scanned referral code ${parsed.code}${parsed.uid ? ` (ID: ${parsed.uid})` : ''}.`,
                  'success'
                );
              }
            }}
            onNotify={(msg) => showToast('Referral QR', msg, 'info')}
          />

          {customerBonusWithdraws.length > 0 && (
            <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider">
                  Bonus Withdraw History
                </h3>
                <span className="text-[10px] text-slate-400 font-mono">
                  {customerBonusWithdraws.length} Records
                </span>
              </div>
              <div className="space-y-2 text-xs">
                {customerBonusWithdraws.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <strong className="text-navy text-xs block truncate">{item.title}</strong>
                      <span className="text-[10px] text-slate-500 block truncate">
                        {item.iban || item.bank} • {formatTxDate(item.createdAt, item.subtitle)}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <strong className="font-mono text-xs text-rose-600 block">
                        - {formatAmount(item.amountAed)}
                      </strong>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>

        <BottomNav active="wallet" />
      </div>
    );
  }

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24"
    >
      <header className="bg-navy text-white px-4 pt-3 pb-3 shadow-md relative z-10">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MainMenuButton />
            <button
              type="button"
              onClick={() => navigate(isDriver ? 'driver-home' : 'customer-home')}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              title="Back to Home"
            >
              <span className="material-symbols-outlined text-lg">arrow_back</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-title-lg text-white font-bold leading-none truncate">
                Wallet &amp; SMART DRIVE
              </h1>
              <p className="font-body text-[10px] text-orange tracking-wide uppercase font-semibold truncate">
                {isPartnerLoggedIn
                  ? `${activeDriver.name} • Partner Wallet & Profile`
                  : `${activeCustomer.name} • All SMART DRIVE Data`}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-md mx-auto w-full">
        {/* ==================== TOP PROFILE SECTION ==================== */}
        <section className="bg-white rounded-2xl p-4 border-2 border-orange/40 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="font-headline font-bold text-navy text-sm flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-lg">account_circle</span>
              <span>Profile</span>
            </h2>
            {isPartnerLoggedIn ? (
              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                Partner Logged In ✓
              </span>
            ) : (
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                Not Logged In
              </span>
            )}
          </div>

          {isPartnerLoggedIn ? (
            <>
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-full border-2 border-orange p-0.5 shadow-sm overflow-hidden bg-slate-100 shrink-0">
                  <SmartImage
                    src={activeDriver.photo}
                    alt={activeDriver.name}
                    className="w-full h-full object-cover rounded-full"
                    fallbackText={activeDriver.name.slice(0, 2).toUpperCase()}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <div>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Name</span>
                    <strong className="font-headline text-sm font-bold text-navy block truncate">
                      {activeDriver.name}
                    </strong>
                  </div>
                  <div className="grid grid-cols-1 gap-0.5 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-700 truncate">
                      <span className="material-symbols-outlined text-sm text-orange shrink-0">mail</span>
                      <span className="truncate font-medium">{activeDriver.email || 'Not provided'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700 truncate">
                      <span className="material-symbols-outlined text-sm text-orange shrink-0">call</span>
                      <span className="truncate font-mono font-semibold">
                        {activeDriver.phone || 'Not provided'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfilePhoto(activeDriver.photo || '');
                    setProfileName(activeDriver.name || '');
                    setProfileEmail(activeDriver.email || '');
                    setProfilePhone(activeDriver.phone || '');
                    setEditProfileOpen((v) => !v);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-base text-orange">edit</span>
                  <span>{editProfileOpen ? at.closeEditorBtn : at.updateProfileBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logoutPartner()}
                  className="py-2.5 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-base">logout</span>
                  <span>{at.logoutBtn}</span>
                </button>
              </div>

              {editProfileOpen && (
                <form
                  onSubmit={handleSaveProfile}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs"
                >
                  <strong className="font-headline text-navy block">Edit Partner Profile</strong>

                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full border border-orange overflow-hidden bg-white shrink-0">
                      <SmartImage
                        src={profilePhoto}
                        alt={profileName || 'Partner'}
                        className="w-full h-full object-cover"
                        fallbackText={(profileName || 'SD').slice(0, 2).toUpperCase()}
                      />
                    </div>
                    <div className="flex-1 space-y-1">
                      <input
                        ref={photoFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => photoFileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-orange text-navy font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm text-orange">photo_camera</span>
                        <span>Change Photo</span>
                      </button>
                      <input
                        type="url"
                        value={profilePhoto}
                        onChange={(e) => setProfilePhoto(e.target.value)}
                        placeholder="Or paste photo URL"
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] text-navy"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Name</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      required
                      placeholder="Partner full name"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Email</label>
                    <input
                      type="email"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      required
                      placeholder="partner@example.com"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      required
                      placeholder="+971 50 123 4567"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono font-semibold text-navy"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditProfileOpen(false)}
                      className="py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-headline font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="py-2 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold cursor-pointer disabled:opacity-60"
                    >
                      {profileSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <form onSubmit={handlePartnerMobileEmailAuth} autoComplete="off" className="space-y-3 py-1">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setPartnerAuthTab('login');
                    setPartnerAuthBusy(false);
                    setPartnerAuthPassword('');
                    setShowPartnerAuthPassword(false);
                    setPartnerAuthError(null);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    partnerAuthTab === 'login'
                      ? 'bg-navy text-white shadow-xs'
                      : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  Partner Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPartnerAuthTab('signup');
                    setPartnerAuthError(null);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    partnerAuthTab === 'signup'
                      ? 'bg-orange text-white shadow-xs'
                      : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  Create Partner Account
                </button>
              </div>

              <CountrySelector
                selectedCountry={partnerAuthCountry}
                onSelect={(c) => {
                  partnerAuthManualCountryRef.current = true;
                  setPartnerAuthCountry(c);
                  if (partnerAuthTab === 'signup') {
                    setPartnerAuthPhone('');
                  }
                  setPartnerAuthError(null);
                }}
                variant="partner"
                theme="light"
                label="Select Country"
              />

              {partnerAuthTab === 'login' ? (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Mobile Number or Email
                    </label>
                    <div className="flex items-stretch gap-1.5">
                      <CountrySelector
                        selectedCountry={partnerAuthCountry}
                        onSelect={(c) => {
                          partnerAuthManualCountryRef.current = true;
                          setPartnerAuthCountry(c);
                          setPartnerAuthError(null);
                        }}
                        variant="partner"
                        theme="light"
                        renderTrigger={({ open, country }) => (
                          <button
                            type="button"
                            onClick={open}
                            aria-label="Select Country Code"
                            className="inline-flex items-center gap-1 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-navy shrink-0 cursor-pointer"
                          >
                            {partnerAuthIdentifier.includes('@') ? (
                              <span>@ Email</span>
                            ) : (
                              <>
                                <span>{country.flag}</span>
                                <span>{country.dialCode}</span>
                                <span className="material-symbols-outlined text-[14px] text-slate-600">
                                  expand_more
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      />
                      <input
                        type={partnerAuthIdentifier.includes('@') ? 'email' : 'tel'}
                        inputMode={partnerAuthIdentifier.includes('@') ? 'email' : 'tel'}
                        name="sc-wallet-partner-id"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        required
                        disabled={false}
                        readOnly={false}
                        value={partnerAuthIdentifier}
                        onChange={(e) => {
                          setPartnerAuthIdentifier(e.target.value);
                          setPartnerAuthError(null);
                        }}
                        placeholder="Enter Mobile Number or Email"
                        className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-navy"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        name="sc-wallet-partner-secret"
                        autoComplete="off"
                        aria-autocomplete="none"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        required
                        disabled={false}
                        readOnly={false}
                        value={partnerAuthPassword}
                        onChange={(e) => {
                          setPartnerAuthPassword(e.target.value);
                          setPartnerAuthError(null);
                        }}
                        placeholder="Enter password"
                        className={`w-full bg-white border border-slate-300 rounded-lg pl-3 pr-10 py-2 text-xs text-navy ${!showPartnerAuthPassword ? 'sc-secret-mask' : ''}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPartnerAuthPassword((v) => !v)}
                        aria-label={showPartnerAuthPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:text-navy cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {showPartnerAuthPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Mobile Number
                    </label>
                    <div className="flex items-stretch gap-1.5">
                      <CountrySelector
                        selectedCountry={partnerAuthCountry}
                        onSelect={(c) => {
                          partnerAuthManualCountryRef.current = true;
                          setPartnerAuthCountry(c);
                          if (partnerAuthTab === 'signup') {
                            setPartnerAuthPhone('');
                          }
                          setPartnerAuthError(null);
                        }}
                        variant="partner"
                        theme="light"
                        renderTrigger={({ open, country }) => (
                          <button
                            type="button"
                            onClick={open}
                            aria-label="Select Country Code"
                            className="inline-flex items-center gap-1 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-navy shrink-0 cursor-pointer"
                          >
                            <span>{country.flag}</span>
                            <span>{country.dialCode}</span>
                            <span className="material-symbols-outlined text-[14px] text-slate-600">
                              expand_more
                            </span>
                          </button>
                        )}
                      />
                      <input
                        type="tel"
                        required
                        value={partnerAuthPhone}
                        onChange={(e) => {
                          setPartnerAuthPhone(e.target.value);
                          setPartnerAuthError(null);
                        }}
                        placeholder="Enter Mobile Number"
                        className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-navy placeholder:text-[#9CA3AF]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={partnerAuthEmail}
                      onChange={(e) => {
                        setPartnerAuthEmail(e.target.value);
                        setPartnerAuthError(null);
                      }}
                      placeholder="partner@domain.com"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-navy"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Password
                    </label>
                    <input
                      type="text"
                      name="sc-wallet-partner-reg-secret"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      required
                      minLength={4}
                      value={partnerAuthPassword}
                      onChange={(e) => {
                        setPartnerAuthPassword(e.target.value);
                        setPartnerAuthError(null);
                      }}
                      placeholder="Minimum 4 characters"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-navy sc-secret-mask"
                    />
                  </div>
                </div>
              )}

              {partnerAuthError && (
                <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  {partnerAuthError}
                </div>
              )}

              <button
                type="submit"
                disabled={partnerAuthBusy}
                className="w-full bg-orange hover:bg-orange-dark text-white font-headline text-xs font-bold py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>
                  {partnerAuthBusy
                    ? 'Please wait...'
                    : partnerAuthTab === 'signup'
                      ? 'Create Partner Account'
                      : 'Login as Partner'}
                </span>
              </button>
            </form>
          )}
        </section>

        {/* ==================== PROMINENT CURRENT CURRENCY BALANCE CARD ==================== */}
        <section className="bg-gradient-to-br from-navy via-[#172C50] to-navy-dark text-white rounded-2xl p-5 shadow-lg border-2 border-orange/60 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-orange/20 border border-orange/40 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-orange text-xl">account_balance_wallet</span>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange block">
                  Current Currency Balance
                </span>
                <strong className="font-headline text-xs font-bold text-white block truncate">
                  {activeWalletUser.name} • {isPartnerLoggedIn || isDriver ? 'Partner' : 'Customer'}
                </strong>
              </div>
            </div>
            <span className="text-[11px] bg-white/10 border border-white/20 text-white px-2.5 py-1 rounded-full font-mono font-bold shrink-0">
              {bankingConfig.flag} {currencyCode}
            </span>
          </div>

          {(isPartnerLoggedIn || isDriver
            ? balanceVisibility.showPartnerBalance
            : balanceVisibility.showCustomerBalance) && (
            <div className="bg-white/10 rounded-xl p-4 border border-white/15 text-center">
              <strong className="font-headline font-black text-2xl sm:text-3xl text-white font-mono tracking-tight block">
                Your Balance:{' '}
                {formatAmount(
                  getCombinedCustomerBalance(
                    activeWalletUser.walletBalance,
                    activeWalletUser.bonusBalance
                  )
                )}
              </strong>
            </div>
          )}
        </section>

        {/* ==================== INVITED JOIN CARD (SHOWN WHEN VISITOR OPENS A ?ref= LINK) ==================== */}
        {pendingReferralCode && pendingReferralCode.toUpperCase() !== activeReferralCode.toUpperCase() && (
          <section className="bg-gradient-to-br from-emerald-50 to-white rounded-2xl p-4 border-2 border-emerald-500 shadow-md space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-emerald-200 pb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-emerald-600 text-xl shrink-0">card_giftcard</span>
                <div className="min-w-0">
                  <strong className="font-headline text-sm font-bold text-navy block truncate">
                    Invited to Join SMART DRIVE
                  </strong>
                  <span className="text-[11px] text-emerald-800 font-semibold block truncate">
                    {inviterInfo
                      ? `Referred by ${inviterInfo.name} (${inviterInfo.referralCode})`
                      : `Referral Code: ${pendingReferralCode}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={clearPendingReferralCode}
                className="text-[10px] font-bold text-slate-400 hover:text-slate-700 px-2 py-1 rounded-lg cursor-pointer"
              >
                Dismiss
              </button>
            </div>

            <p className="text-[11px] text-slate-700 font-medium">
              Complete your signup below to join SMART DRIVE and automatically unlock{' '}
              <strong className="text-emerald-700">{formatAmount(referralBonusRewardAed)}</strong> Company Referral
              Bonus for your referrer plus your own automatic Referral Link.
            </p>

            <form onSubmit={handleJoinViaReferralSubmit} className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setRefJoinRole('customer')}
                  className={`py-1.5 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                    refJoinRole === 'customer' ? 'bg-navy text-white shadow' : 'text-slate-600'
                  }`}
                >
                  Join as Customer
                </button>
                <button
                  type="button"
                  onClick={() => setRefJoinRole('driver')}
                  className={`py-1.5 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                    refJoinRole === 'driver' ? 'bg-orange text-white shadow' : 'text-slate-600'
                  }`}
                >
                  Join as Partner
                </button>
              </div>
              <input
                type="text"
                value={refJoinName}
                onChange={(e) => setRefJoinName(e.target.value)}
                placeholder="Your Full Name"
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-navy font-semibold"
              />
              <input
                type="text"
                value={refJoinContact}
                onChange={(e) => setRefJoinContact(e.target.value)}
                placeholder="Phone Number or Gmail / Email"
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-navy font-semibold"
              />
              <button
                type="submit"
                disabled={refJoining}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-xs shadow cursor-pointer disabled:opacity-60"
              >
                {refJoining ? 'Creating Account...' : 'Join SMART DRIVE Now'}
              </button>
            </form>
          </section>
        )}

        {/* ==================== REFERRAL LINK & COMPANY BONUS EARNINGS ==================== */}
        <section className="bg-white rounded-2xl p-4 border-2 border-orange/50 shadow-sm space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="font-headline font-bold text-navy text-sm flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-lg">link</span>
              <span>Referral Link &amp; Bonus</span>
            </h2>
            <span className="text-[10px] bg-orange/15 text-orange-dark px-2.5 py-0.5 rounded-full font-bold">
              +{formatAmount(referralBonusRewardAed)} / Join
            </span>
          </div>

          <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
            Your automatic SMART DRIVE Referral Link is ready. Share this link — whenever someone joins SMART DRIVE
            using your link, you earn <strong className="text-emerald-700">{formatAmount(referralBonusRewardAed)}</strong>{' '}
            Bonus directly from the Company in your Wallet.
          </p>

          {/* Automatic Referral Link + Unique ID QR & Scanner */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span>Your Automatic Referral Link</span>
              <span className="font-mono text-navy">{activeReferralCode}</span>
            </div>
            <input
              type="text"
              readOnly
              value={activeReferralLink}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Automatic Referral Link"
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-[11px] font-semibold text-navy select-all"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyReferralLink}
                className="py-2.5 px-3 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-base text-orange">
                  {referralCopied ? 'check' : 'content_copy'}
                </span>
                <span>{referralCopied ? 'Copied ✓' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareReferralLink}
                className="py-2.5 px-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-base">share</span>
                <span>Share Link</span>
              </button>
            </div>
          </div>

          <ReferralQrScannerPanel
            compact
            accountId={activeWalletUser.id}
            accountRole={isDriver ? 'partner' : 'customer'}
            accountName={activeWalletUser.name}
            referralCode={activeReferralCode}
            rewardAmountLabel={formatAmount(referralBonusRewardAed)}
            onScannedResult={(parsed) =>
              showToast(
                'QR Verified ✓',
                `Scanned code ${parsed.code}${parsed.uid ? ` (Account ID: ${parsed.uid})` : ''}`,
                'success'
              )
            }
            onNotify={(msg) => showToast('Referral QR', msg, 'info')}
          />

          {/* Bonus Earnings Summary */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-[10px] text-emerald-700 font-bold block">Referral Earned</span>
              <strong className="font-mono text-sm font-black text-emerald-900">
                {formatAmount(activeWalletUser.referralBonusAed || 0)}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 font-bold block">Joined Users</span>
              <strong className="font-mono text-sm font-black text-navy">
                {activeWalletUser.referralCount || 0}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-[10px] text-amber-800 font-bold block">Wallet Bonus</span>
              <strong className="font-mono text-sm font-black text-amber-950">
                {formatAmount(activeWalletUser.bonusBalance)}
              </strong>
            </div>
          </div>

          {activeUserReferralTransactions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Company Referral Bonus History
              </span>
              {activeUserReferralTransactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <strong className="text-navy text-[11px] block truncate">{tx.title}</strong>
                    <span className="text-[10px] text-slate-600 block truncate">{tx.subtitle}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <strong className="font-mono text-xs text-emerald-700 block">
                      + {formatAmount(tx.amountAed)}
                    </strong>
                    <span className="text-[9px] font-bold text-emerald-800">{tx.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ==================== CUSTOMER WALLET & PAYMENTS ==================== */}
        <div className="space-y-4">
            <section className="bg-gradient-to-br from-navy to-navy-dark text-white rounded-2xl p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-headline font-bold text-orange uppercase">
                  {tr('myWalletBonus', language)}
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono font-bold">
                  Customer Account
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                  <span className="text-[10px] text-slate-300 block">{tr('walletBalance', language)}</span>
                  <strong className="font-headline font-extrabold text-lg text-white font-mono">
                    {balanceVisibility.showCustomerBalance
                      ? formatAmount(activeCustomer.walletBalance)
                      : 'Hidden'}
                  </strong>
                </div>
                <div className="bg-emerald-500/20 rounded-xl p-3 border border-emerald-400/30">
                  <span className="text-[10px] text-emerald-200 block">{tr('customerBonus', language)}</span>
                  <strong className="font-headline font-extrabold text-lg text-emerald-300 font-mono">
                    {balanceVisibility.showCustomerBalance
                      ? formatAmount(activeCustomer.bonusBalance)
                      : 'Hidden'}
                  </strong>
                </div>
              </div>

              <div className="bg-white/10 rounded-xl p-3 flex items-center justify-between border border-orange/40">
                <span className="text-xs font-bold text-slate-200">{tr('totalWithdrawable', language)}</span>
                <strong className="font-headline font-black text-xl text-orange font-mono">
                  {balanceVisibility.showCustomerBalance
                    ? formatAmount(custWithdrawable)
                    : 'Hidden'}
                </strong>
              </div>

              <button
                type="button"
                onClick={() => setRefundOpen(true)}
                className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs shadow flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">currency_exchange</span>
                <span>Refund Request</span>
              </button>
            </section>

            {refundRequests.filter((r) => r.requesterRole === 'customer' && r.requesterId === activeCustomer.id).length >
              0 && (
              <section className="bg-white rounded-2xl p-4 border-2 border-orange/40 shadow-sm space-y-2 text-xs">
                <h3 className="font-headline font-bold text-navy text-xs uppercase flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-orange text-base">currency_exchange</span>
                  <span>My Refund Requests</span>
                </h3>
                {refundRequests
                  .filter((r) => r.requesterRole === 'customer' && r.requesterId === activeCustomer.id)
                  .map((ref) => (
                    <div
                      key={ref.id}
                      className={`p-2.5 rounded-xl border ${
                        ref.status === 'pending'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : ref.status === 'rejected'
                            ? 'bg-red-50 border-red-300 text-red-900'
                            : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{ref.orderId === 'GENERAL' ? 'General / Wallet Refund' : `Order #${ref.orderId}`}</span>
                        <span className="font-mono">{formatAmount(ref.amountAed)}</span>
                      </div>
                      <p className="text-[11px] font-semibold mt-0.5">
                        {ref.status === 'pending'
                          ? 'Status: Pending Admin Review'
                          : ref.status === 'rejected'
                            ? `Rejected: ${ref.adminNote || 'Declined by Admin'}`
                            : ref.status === 'approved_bank'
                              ? `Your Refund of ${ref.amountAed} AED is Done by Bank (${ref.bankName} • ${ref.accountNumber})`
                              : ref.status === 'approved_mobile'
                                ? `Your Refund of ${ref.amountAed} AED is Done by Mobile Account (${ref.bankName} • ${ref.accountNumber})`
                                : ref.status === 'approved_wallet'
                                  ? `Your Refund of ${ref.amountAed} AED is Credited to Your Wallet`
                                  : `Your Refund of ${ref.amountAed} AED is Done by Cash`}
                      </p>
                      <span className="text-[10px] opacity-80 block mt-0.5">Reason: {ref.reason}</span>
                    </div>
                  ))}
              </section>
            )}

            {custSentBanner && (
              <div className="p-3 rounded-xl bg-emerald-50 border-2 border-emerald-400 text-emerald-900 text-xs font-bold flex items-center justify-between">
                <span>✓ Withdraw Request Sent! Track status in Withdraw History below.</span>
                <button
                  type="button"
                  onClick={() => setCustSentBanner(false)}
                  className="text-emerald-700 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* CUSTOMER MOBILE ACCOUNT ADD BOX + SEND MONEY TO MOBILE ACCOUNT */}
            <section className="bg-white rounded-2xl p-4 border-2 border-emerald-500/40 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
                <div>
                  <h2 className="font-headline font-bold text-navy text-sm flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-emerald-600 text-base">smartphone</span>
                    <span>Mobile Account — Add &amp; Send Money</span>
                  </h2>
                  <span className="text-[10px] text-slate-500 font-semibold block">
                    {bankingConfig.flag} {bankingConfig.countryName}: {bankingConfig.mobileAccounts.map((m) => m.name).join(' · ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddMobOpen((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer shrink-0 shadow-xs"
                >
                  {addMobOpen ? 'Close' : '+ Add Mobile Account'}
                </button>
              </div>

              {addMobOpen && (
                <form onSubmit={handleAddMobileAccount} className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-xs">
                  <strong className="text-emerald-950 font-headline block">
                    Add {bankingConfig.countryName} Mobile Account ({bankingConfig.flag})
                  </strong>
                  <div className="flex flex-wrap gap-1.5">
                    {bankingConfig.mobileAccounts.map((m) => (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => setMobProvider(m.name)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          mobProvider === m.name
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-navy border-slate-300'
                        }`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={mobNumber}
                    onChange={(e) => setMobNumber(e.target.value)}
                    placeholder={
                      bankingConfig.mobileAccounts.find((m) => m.name === mobProvider)?.placeholder ||
                      bankingConfig.defaultMobilePlaceholder
                    }
                    required
                    className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 font-mono font-bold text-navy"
                  />
                  <input
                    type="text"
                    value={mobTitle}
                    onChange={(e) => setMobTitle(e.target.value)}
                    placeholder="Account Holder Name"
                    required
                    className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 font-bold text-navy"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-navy text-white font-headline font-bold text-xs cursor-pointer"
                  >
                    SAVE MOBILE ACCOUNT ✓
                  </button>
                </form>
              )}

              {/* LINKED MOBILE ACCOUNTS */}
              {savedMobileAccounts.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Saved Mobile Accounts ({savedMobileAccounts.length})
                  </span>
                  {savedMobileAccounts.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        m.isDefault ? 'border-emerald-500 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSendProvider(m.bank);
                          setSendRecipientMobile(m.accountNumber || m.exp || '');
                          setSendRecipientName(m.cardHolder);
                          showToast('Selected Mobile Account', `${m.bank} (${m.accountNumber || m.exp}) filled below.`, 'info');
                        }}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer flex-1"
                      >
                        <div className={`w-9 h-7 rounded ${m.logoBg} text-white text-[9px] font-black flex items-center justify-center shrink-0`}>
                          {m.logoText}
                        </div>
                        <div className="min-w-0">
                          <strong className="text-navy text-xs block truncate">
                            {m.bank} · {m.accountNumber || m.exp || `•••• ${m.last4}`}
                          </strong>
                          <span className="text-[10px] text-slate-500 block truncate">{m.cardHolder}</span>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {!m.isDefault && (
                          <button
                            type="button"
                            onClick={() => setDefaultCard(m.id)}
                            className="text-[9px] bg-white border border-slate-300 text-navy font-bold px-1.5 py-0.5 rounded cursor-pointer"
                          >
                            Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteSavedCard(m.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sendSuccessMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-400 text-emerald-900 text-xs font-bold flex items-center justify-between">
                  <span>✓ {sendSuccessMsg}</span>
                  <button type="button" onClick={() => setSendSuccessMsg('')} className="cursor-pointer font-bold">
                    ✕
                  </button>
                </div>
              )}

              {/* SEND MONEY VIA MOBILE ACCOUNT */}
              <form onSubmit={handleSendMobileMoney} className="space-y-2.5 text-xs pt-1">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Select Mobile Account Provider ({bankingConfig.flag} {bankingConfig.countryName}):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {bankingConfig.mobileAccounts.map((m) => (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => setSendProvider(m.name)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          sendProvider === m.name
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-navy border-slate-200'
                        }`}
                      >
                        📱 {m.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">From Country:</label>
                    <div className="bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-navy truncate">
                      {custCountry.flag} {custCountry.name}
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">To Country (Receiver):</label>
                    <button
                      type="button"
                      onClick={() =>
                        showToast(
                          'Country Locked',
                          'Country is linked to your account and cannot be changed',
                          'warning'
                        )
                      }
                      className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-navy flex items-center justify-between gap-1 text-left cursor-default"
                    >
                      <span className="truncate">
                        {bankingConfig.flag} {bankingConfig.countryName}
                      </span>
                      <span className="material-symbols-outlined text-xs text-slate-400 shrink-0">lock</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Mobile Number / UPI ID:</label>
                    <input
                      type="text"
                      value={sendRecipientMobile}
                      onChange={(e) => {
                        setSendRecipientMobile(e.target.value);
                      }}
                      placeholder={
                        bankingConfig.mobileAccounts.find((m) => m.name === sendProvider)?.placeholder ||
                        bankingConfig.defaultMobilePlaceholder
                      }
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-navy"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Receiver Name (Optional):</label>
                    <input
                      type="text"
                      value={sendRecipientName}
                      onChange={(e) => setSendRecipientName(e.target.value)}
                      placeholder="e.g. Tariq / Driver"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-navy"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Amount (AED Base):</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, custWithdrawable)}
                      value={sendAmountAed}
                      onChange={(e) => setSendAmountAed(e.target.value)}
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-bold text-navy"
                    />
                    <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
                      = {formatAmount(Number(sendAmountAed) || 0)}
                    </span>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Note (Optional):</label>
                    <input
                      type="text"
                      value={sendNote}
                      onChange={(e) => setSendNote(e.target.value)}
                      placeholder="Cargo / Wallet transfer"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-navy"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sendBusy}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-base">send_to_mobile</span>
                  <span>
                    {sendBusy
                      ? 'SENDING MOBILE MONEY...'
                      : `SEND MOBILE ACCOUNT MONEY (${formatAmount(Number(sendAmountAed) || 0)})`}
                  </span>
                </button>
              </form>
            </section>

            {/* COUNTRY-AUTO-SWITCH BANK & MOBILE WITHDRAW SECTION */}
            <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h2 className="font-headline font-bold text-navy text-sm flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-orange text-base">account_balance</span>
                  <span>{tr('withdrawBtn', language)}</span>
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-navy">
                  {bankingConfig.flag} {bankingConfig.countryName} Banks
                </span>
              </div>

              <form onSubmit={handleCustomerWithdraw} className="space-y-3 text-xs">
                {/* 2-TAB MODE SWITCH: BANK ACCOUNT VS MOBILE ACCOUNT */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setCustWithdrawMode('bank');
                      setCustBank(bankingConfig.defaultBank);
                      setCustIban(bankingConfig.defaultAccountPlaceholder);
                    }}
                    className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer transition-colors ${
                      custWithdrawMode === 'bank'
                        ? 'bg-navy text-white shadow'
                        : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    🏦 Bank Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustWithdrawMode('mobile');
                      const firstMob = bankingConfig.mobileAccounts[0];
                      const matched = savedMobileAccounts.find((m) =>
                        bankingConfig.mobileAccounts.some((b) => b.name.toLowerCase() === m.bank.toLowerCase())
                      );
                      setCustBank(matched?.bank || firstMob?.name || bankingConfig.defaultMobileAccount);
                      setCustIban(
                        matched?.accountNumber || firstMob?.placeholder || bankingConfig.defaultMobilePlaceholder
                      );
                    }}
                    className={`py-2 rounded-lg font-headline font-bold text-[11px] cursor-pointer transition-colors ${
                      custWithdrawMode === 'mobile'
                        ? 'bg-emerald-700 text-white shadow'
                        : 'text-slate-600 hover:text-emerald-800'
                    }`}
                  >
                    📱 Mobile Account
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Enter Amount (AED Base · {formatAmount(Number(custAmount) || 0)}):
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={custWithdrawable}
                    value={custAmount}
                    onChange={(e) => setCustAmount(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {custWithdrawMode === 'mobile'
                      ? `Select ${bankingConfig.flag} ${bankingConfig.countryName} Mobile Account:`
                      : `Select ${bankingConfig.flag} ${bankingConfig.countryName} Bank:`}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(custWithdrawMode === 'mobile' ? bankingConfig.mobileAccounts : bankingConfig.banks).map((opt) => (
                      <button
                        key={opt.name}
                        type="button"
                        onClick={() => handleSelectBankOption(opt.name, 'customer')}
                        className={`py-2 px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer truncate ${
                          custBank === opt.name
                            ? opt.kind === 'mobile_account'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-navy text-white border-navy'
                            : opt.kind === 'mobile_account'
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-slate-50 text-navy border-slate-200'
                        }`}
                      >
                        {opt.kind === 'mobile_account' ? `📱 ${opt.name}` : `🏦 ${opt.name}`}
                      </button>
                    ))}
                  </div>
                </div>

                {custWithdrawMode === 'mobile' && savedMobileAccounts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {savedMobileAccounts.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setCustBank(m.bank);
                          setCustIban(m.accountNumber || m.exp);
                        }}
                        className="text-[10px] px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold cursor-pointer"
                      >
                        Use Saved: {m.bank} ({m.accountNumber || m.exp})
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {custWithdrawMode === 'mobile'
                      ? `${custBank} Mobile Number / UPI ID:`
                      : bankingConfig.accountLabel}
                  </label>
                  <input
                    type="text"
                    value={custIban}
                    onChange={(e) => setCustIban(e.target.value)}
                    placeholder={
                      bankingConfig.allOptions.find((o) => o.name === custBank)?.placeholder ||
                      (custWithdrawMode === 'mobile'
                        ? bankingConfig.defaultMobilePlaceholder
                        : bankingConfig.defaultAccountPlaceholder)
                    }
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-navy"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className={`w-full py-3 rounded-xl text-white font-headline font-bold text-xs shadow-md cursor-pointer ${
                    custWithdrawMode === 'mobile'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-orange hover:bg-orange-dark'
                  }`}
                >
                  {busy
                    ? 'PROCESSING...'
                    : custWithdrawMode === 'mobile'
                      ? `WITHDRAW TO MOBILE ACCOUNT (${custBank})`
                      : `${tr('withdrawBtn', language)} (${custBank})`}
                </button>
              </form>
            </section>

            <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider">
                  {tr('withdrawHistory', language)}
                </h3>
                <span className="text-[10px] text-slate-400 font-mono">{customerWithdraws.length} Records</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {customerWithdraws.map((item) => {
                  const isCash = item.txType === 'Cash Payment';
                  const isMobile = item.txType === 'Mobile Transfer';
                  const isExternalUnchanged =
                    item.txType === 'External Payment' || item.status === 'Wallet Unchanged';
                  const pType = isCash
                    ? 'CASH'
                    : isMobile
                      ? 'MOBILE'
                      : item.txType === 'Bonus'
                        ? 'BONUS'
                        : item.txType === 'Refund'
                          ? 'REFUND'
                          : isExternalUnchanged
                            ? 'PAID'
                            : 'BANK';
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border space-y-2 ${
                        isMobile ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase ${
                                isCash ? 'bg-amber-500 text-white' : isMobile ? 'bg-emerald-600 text-white' : 'bg-blue-700 text-white'
                              }`}
                            >
                              {pType}
                            </span>
                            <strong className="text-navy text-[11px] truncate">{item.title}</strong>
                          </div>
                          <span className="text-[10px] text-slate-500 block mt-0.5">
                            {formatTxDate(item.createdAt, item.subtitle)}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <strong
                            className={`font-mono text-xs block ${
                              item.isPositive
                                ? 'text-emerald-600'
                                : isExternalUnchanged
                                  ? 'text-slate-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {item.isPositive ? '+' : isExternalUnchanged ? '' : '-'}{' '}
                            {formatAmount(item.amountAed)}
                          </strong>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              item.isPositive
                                ? 'bg-emerald-100 text-emerald-800'
                                : isExternalUnchanged
                                  ? 'bg-slate-200 text-slate-700'
                                  : item.status === 'Pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {item.isPositive
                              ? 'Balance PLUS'
                              : isExternalUnchanged
                                ? 'Wallet Unchanged'
                                : item.status === 'Pending'
                                  ? 'Pending · MINUS'
                                  : 'Balance MINUS'}
                          </span>
                        </div>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-slate-200 text-[10px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-6 h-6 rounded-full overflow-hidden border border-orange shrink-0">
                              <SmartImage
                                src={item.isPositive ? IMAGES.logo : activeCustomer.photo}
                                alt={activeCustomer.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="truncate font-semibold text-navy">
                              {item.isPositive ? 'SMART DRIVE → ' : 'Sent by: '}
                              {activeCustomer.name} {custCountry.flag} {custCountry.name}
                            </span>
                          </div>
                        </div>
                        <div className="text-slate-600 font-mono">
                          {isMobile ? 'Mobile Account' : 'Channel'}:{' '}
                          <strong className="text-navy">{item.bank || bankingConfig.defaultBank}</strong> •{' '}
                          {item.iban || 'Wallet / Bank Account'}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {orders
                  .filter((o) => o.customerId === activeCustomer.id)
                  .slice(0, 5)
                  .map((ord) => {
                    const drv = users.find((u) => u.id === ord.driverId);
                    const recCountry = detectCountryFromPhone(drv?.phone, drv?.countryCode || 'ae');
                    const isCash = ord.paymentMethod === 'cash';
                    return (
                      <div key={`cust_ord_${ord.id}`} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase ${
                                isCash ? 'bg-amber-500 text-white' : 'bg-blue-700 text-white'
                              }`}
                            >
                              {isCash ? 'CASH' : 'BANK'}
                            </span>
                            <strong className="text-navy text-[11px]">Order #{ord.id}</strong>
                          </div>
                          <strong className="font-mono text-xs text-navy">{formatAmount(ord.totalAmount)}</strong>
                        </div>
                        <div className="text-[10px] text-slate-600">
                          Who Paid: <strong>{activeCustomer.name}</strong> ({custCountry.flag} {custCountry.name}) ➜
                          Received by: <strong>{drv?.name || ord.driverName}</strong> ({recCountry.flag} {recCountry.name})
                        </div>
                        <div className="text-[10px] text-slate-500 flex justify-between">
                          <span>{ord.paymentLabel}</span>
                          <span>{formatTxDate(ord.createdAt, ord.startTime)}</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
        </div>

        {/* ==================== DRIVER / PARTNER WALLET, BONUS, CASH IN HAND & LEDGER ==================== */}
        <div className="space-y-4">
            {/* 1) DRIVER WALLET CARD */}
            <section className="bg-gradient-to-br from-navy to-navy-dark text-white rounded-2xl p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-headline font-bold text-orange uppercase">
                  1. {tr('driverWallet', language)}
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono font-bold">
                  {activeDriver.completedTrips} Completed Trips
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                  <span className="text-[9px] text-slate-300 block">{tr('walletBalance', language)}</span>
                  <strong
                    className={`font-mono font-extrabold text-sm ${
                      driverUdhaarSummary.udhaarBalance > 0 ? 'text-red-300' : 'text-orange'
                    }`}
                  >
                    {!balanceVisibility.showPartnerBalance
                      ? 'Hidden'
                      : driverUdhaarSummary.udhaarBalance > 0
                        ? balanceVisibility.showCompanyBalance
                          ? `-${formatAmount(driverUdhaarSummary.udhaarBalance)}`
                          : 'Hidden'
                        : formatAmount(activeDriver.walletBalance)}
                  </strong>
                </div>
                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                  <span className="text-[9px] text-slate-300 block">Today&apos;s Earning</span>
                  <strong className="font-mono font-extrabold text-sm text-emerald-300">
                    {balanceVisibility.showPartnerBalance
                      ? formatAmount(activeDriver.todayEarning)
                      : 'Hidden'}
                  </strong>
                </div>
                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                  <span className="text-[9px] text-slate-300 block">This Week</span>
                  <strong className="font-mono font-extrabold text-sm text-white">
                    {balanceVisibility.showPartnerBalance
                      ? formatAmount(activeDriver.weekEarning)
                      : 'Hidden'}
                  </strong>
                </div>
              </div>

              {balanceVisibility.showCompanyBalance && driverUdhaarSummary.udhaarBalance > 0 && (
                <div className="rounded-xl bg-red-600/95 border-2 border-red-300 p-3 space-y-2 text-white">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <strong className="font-headline text-xs font-extrabold block">
                        You Owe EATS {formatAmount(driverUdhaarSummary.udhaarBalance)} - Pay Now
                      </strong>
                      <span className="text-[10px] text-red-100 block">
                        {driverUdhaarSummary.isBlockedByUdhaar
                          ? `Clear Your Dues To Get New Work (Blocked > ${formatAmount(UDHAAR_BLOCK_THRESHOLD)})`
                          : 'Pay via Card / Apple Pay / Mobile Pay OR auto-cut from next Online ride'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['Card', 'Apple Pay', 'Mobile Pay'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDrvUdhaarPayMethod(m)}
                        className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer active:scale-95 transition-transform ${
                          drvUdhaarPayMethod === m
                            ? 'bg-slate-900 text-white border-white'
                            : 'bg-white/15 text-white border-white/30'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const res = payPartnerUdhaar({
                          serviceId: 'drive',
                          partnerId: activeDriver.id,
                          partnerName: activeDriver.name,
                          amount: driverUdhaarSummary.udhaarBalance,
                          paymentMethod: drvUdhaarPayMethod,
                        });
                        if (res.ok) {
                          showToast(
                            'Udhaar Settled ✓',
                            `Paid ${formatAmount(driverUdhaarSummary.udhaarBalance)} to EATS via ${drvUdhaarPayMethod}.`,
                            'success'
                          );
                        }
                      }}
                      className="ml-auto px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-600 active:scale-95 transition-transform text-white font-headline text-[10px] font-bold cursor-pointer"
                    >
                      Pay Now
                    </button>
                  </div>
                </div>
              )}

              {drvSentBanner && (
                <div className="p-2.5 rounded-xl bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-bold text-center">
                  ✓ Withdraw Request Sent - Will arrive in 24 Hours
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDrvWithdrawOpen((v) => !v)}
                  className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-xs shadow-lg flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">account_balance</span>
                  <span>Withdraw (Bank / Mobile)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundOpen(true)}
                  className="py-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs shadow-lg flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">currency_exchange</span>
                  <span>Refund Request</span>
                </button>
              </div>

              {drvWithdrawOpen && (
                <form onSubmit={handleDriverWithdraw} className="bg-white text-navy rounded-xl p-3 space-y-2.5 text-xs">
                  {/* 2-TAB MODE SWITCH: BANK ACCOUNT VS MOBILE ACCOUNT */}
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setDrvWithdrawMode('bank');
                        setDrvBank(bankingConfig.defaultBank);
                        setDrvIban(bankingConfig.defaultAccountPlaceholder);
                      }}
                      className={`py-1.5 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                        drvWithdrawMode === 'bank' ? 'bg-navy text-white shadow' : 'text-slate-600'
                      }`}
                    >
                      🏦 Bank Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrvWithdrawMode('mobile');
                        const firstMob = bankingConfig.mobileAccounts[0];
                        setDrvBank(firstMob?.name || bankingConfig.defaultMobileAccount);
                        setDrvIban(firstMob?.placeholder || bankingConfig.defaultMobilePlaceholder);
                      }}
                      className={`py-1.5 rounded-lg font-headline font-bold text-[11px] cursor-pointer ${
                        drvWithdrawMode === 'mobile' ? 'bg-emerald-700 text-white shadow' : 'text-slate-600'
                      }`}
                    >
                      📱 Mobile Account
                    </button>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      Amount (AED Base · {formatAmount(Number(drvAmount) || 0)}):
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={activeDriver.walletBalance + activeDriver.bonusBalance}
                      value={drvAmount}
                      onChange={(e) => setDrvAmount(e.target.value)}
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      {drvWithdrawMode === 'mobile'
                        ? `Select ${bankingConfig.flag} ${bankingConfig.countryName} Mobile Account:`
                        : `Select ${bankingConfig.flag} ${bankingConfig.countryName} Bank:`}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(drvWithdrawMode === 'mobile' ? bankingConfig.mobileAccounts : bankingConfig.banks).map((opt) => (
                        <button
                          key={opt.name}
                          type="button"
                          onClick={() => handleSelectBankOption(opt.name, 'driver')}
                          className={`py-1.5 px-1 rounded-lg border font-bold text-[11px] cursor-pointer truncate ${
                            drvBank === opt.name
                              ? opt.kind === 'mobile_account'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-navy text-white border-navy'
                              : opt.kind === 'mobile_account'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          {opt.kind === 'mobile_account' ? `📱 ${opt.name}` : `🏦 ${opt.name}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      {drvWithdrawMode === 'mobile'
                        ? `${drvBank} Mobile Number / UPI ID:`
                        : bankingConfig.accountLabel}
                    </label>
                    <input
                      type="text"
                      value={drvIban}
                      onChange={(e) => setDrvIban(e.target.value)}
                      placeholder={
                        bankingConfig.allOptions.find((o) => o.name === drvBank)?.placeholder ||
                        (drvWithdrawMode === 'mobile'
                          ? bankingConfig.defaultMobilePlaceholder
                          : bankingConfig.defaultAccountPlaceholder)
                      }
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 rounded-xl text-white font-headline font-bold cursor-pointer ${
                      drvWithdrawMode === 'mobile'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {busy
                      ? 'SUBMITTING...'
                      : drvWithdrawMode === 'mobile'
                        ? `CONFIRM WITHDRAW TO MOBILE (${drvBank})`
                        : `CONFIRM WITHDRAW TO BANK (${drvBank})`}
                  </button>
                </form>
              )}
            </section>

            {/* 2) TOTAL CASH IN HAND (AUTO-TRACKED + OPTIONAL DEPOSIT TO COMPANY) */}
            <section className="bg-gradient-to-r from-amber-50 to-orange/10 rounded-2xl p-4 border-2 border-amber-400 shadow-sm space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-amber-700 text-lg">payments</span>
                  <h3 className="font-headline font-bold text-navy text-xs uppercase">
                    {tr('cashInHand', language)}
                  </h3>
                </div>
                <span className="text-[10px] bg-amber-200 text-amber-950 font-bold px-2 py-0.5 rounded-full">
                  Live Admin Sync
                </span>
              </div>

              <div className="flex items-center justify-between bg-white rounded-xl p-3 border border-amber-200">
                <div>
                  <span className="text-[10px] text-slate-500 block">Cash Collected from Orders</span>
                  <strong className="font-headline font-black text-xl text-navy font-mono">
                    {formatAmount(activeDriver.cashInHand)}
                  </strong>
                </div>
                <button
                  type="button"
                  disabled={activeDriver.cashInHand <= 0}
                  onClick={async () => {
                    await markDriverCashDeposited();
                    showToast('Cash Deposited ✓', 'Cash In Hand settled with Company.', 'success');
                  }}
                  className="px-3 py-2.5 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline text-[11px] font-bold disabled:opacity-40 cursor-pointer shrink-0 shadow"
                >
                  {tr('depositToCompany', language)}
                </button>
              </div>
              <p className="text-[10px] text-amber-900 font-medium">
                Every Cash order you complete automatically adds to Total Cash In Hand. Deposit to Company anytime (optional) or hold until settlement.
              </p>
            </section>

            {/* 3) DRIVER BONUS SECTION (ADMIN CONFIGURED) */}
            <section className="bg-white rounded-2xl p-4 border-2 border-emerald-500/40 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="font-headline font-bold text-navy text-xs uppercase flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-emerald-600 text-base">card_giftcard</span>
                  2. Driver Bonus Rewards
                </h3>
                <strong className="font-mono text-emerald-700 font-bold">
                  Bonus: {formatAmount(activeDriver.bonusBalance)}
                </strong>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200">
                  <span className="text-emerald-700 block">Welcome Bonus</span>
                  <strong className="text-emerald-950 font-mono">{formatAmount(welcomeBonus)}</strong>
                </div>
                <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block">Target Reward</span>
                  <strong className="text-navy font-mono">{formatAmount(targetBonus)} Active</strong>
                </div>
              </div>

              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-amber-950">
                  <span>Target Trip Progress</span>
                  <span className="font-mono">
                    {activeDriver.tripBonusProgress}/{targetTrips} Trips
                  </span>
                </div>
                <div className="w-full h-2.5 bg-amber-200 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${driverBonusPct}%` }} />
                </div>
                <p className="text-[11px] text-amber-900 font-semibold">
                  Do {driverRemainingTrips} more trips to unlock {formatAmount(targetBonus)} Bonus (auto-adds to Wallet!)
                </p>
              </div>
            </section>

            {/* 4) PAYMENT CHANNEL BREAKDOWN */}
            <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3 text-xs">
              <h3 className="font-headline font-bold text-navy text-xs uppercase border-b border-slate-100 pb-2">
                3. Payment Channel Breakdown
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <span className="text-[10px] text-blue-700 font-bold block">Card Total</span>
                  <strong className="font-mono text-navy text-xs">{formatAmount(activeDriver.cardTotal)}</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 font-bold block">Cash Total</span>
                  <strong className="font-mono text-emerald-900 text-xs">{formatAmount(activeDriver.cashTotal)}</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="text-[10px] text-amber-700 font-bold block">Wallet Total</span>
                  <strong className="font-mono text-navy text-xs">{formatAmount(activeDriver.walletTotal)}</strong>
                </div>
              </div>
            </section>

            {/* 5) FULL DRIVER TRANSACTION HISTORY */}
            <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider">
                  4. Full Driver Transaction History
                </h3>
                <span className="text-[10px] text-slate-400 font-mono">{driverTransactions.length} Records</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {driverTransactions.map((tx) => {
                  const isCash = tx.txType === 'Cash Payment';
                  const isMobile = tx.txType === 'Mobile Transfer';
                  const relatedOrd = tx.orderId
                    ? orders.find((o) => o.id === tx.orderId?.replace(/^#/, ''))
                    : undefined;
                  const payer = relatedOrd ? users.find((u) => u.id === relatedOrd.customerId) : undefined;
                  const payerCountry = payer
                    ? detectCountryFromPhone(payer.phone, payer.countryCode)
                    : drvCountry;
                  return (
                    <div
                      key={tx.id}
                      className={`p-3 rounded-xl border space-y-2 ${
                        isMobile ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase ${
                                isCash ? 'bg-amber-500 text-white' : isMobile ? 'bg-emerald-600 text-white' : 'bg-blue-700 text-white'
                              }`}
                            >
                              {isCash ? 'CASH' : isMobile ? 'MOBILE' : 'BANK'}
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-navy text-white font-bold">
                              {tx.txType}
                            </span>
                            <strong className="text-navy text-[11px] truncate">{tx.title}</strong>
                          </div>
                          <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                            {tx.orderId ? `${tx.orderId} • ` : ''}
                            {formatTxDate(tx.createdAt, tx.subtitle)}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <strong className={`font-mono text-xs block ${tx.isPositive ? 'text-emerald-600' : 'text-navy'}`}>
                            {tx.isPositive ? '+' : '-'} {formatAmount(tx.amountAed)}
                          </strong>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              tx.status === 'Pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-slate-200 text-[10px] space-y-1">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full overflow-hidden border border-orange shrink-0">
                            <SmartImage
                              src={payer?.photo || activeDriver.photo}
                              alt={payer?.name || activeDriver.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-navy font-semibold truncate">
                            {payer
                              ? `${payer.name} (${payerCountry.flag} ${payerCountry.name}) ➜ ${activeDriver.name} (${drvCountry.flag} ${drvCountry.name})`
                              : `${activeDriver.name} (${drvCountry.flag} ${drvCountry.name})`}
                          </span>
                        </div>
                        <div className="text-slate-600 font-mono">
                          {isCash ? 'Channel' : 'Bank'}: <strong className="text-navy">{tx.bank || 'Bank Transfer'}</strong> •{' '}
                          {tx.iban || 'Hand Cash'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {refundRequests.filter((r) => r.requesterRole === 'driver' && r.requesterId === activeDriver.id).length > 0 && (
              <section className="bg-white rounded-2xl p-4 border-2 border-orange/40 shadow-sm space-y-2 text-xs">
                <h3 className="font-headline font-bold text-navy text-xs uppercase flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-orange text-base">currency_exchange</span>
                  <span>Driver Refund Requests</span>
                </h3>
                {refundRequests
                  .filter((r) => r.requesterRole === 'driver' && r.requesterId === activeDriver.id)
                  .map((ref) => (
                    <div
                      key={ref.id}
                      className={`p-2.5 rounded-xl border ${
                        ref.status === 'pending'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : ref.status === 'rejected'
                            ? 'bg-red-50 border-red-300 text-red-900'
                            : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{ref.orderId === 'GENERAL' ? 'General / Wallet Refund' : `Order #${ref.orderId}`}</span>
                        <span className="font-mono">{formatAmount(ref.amountAed)}</span>
                      </div>
                      <p className="text-[11px] font-semibold mt-0.5">
                        {ref.status === 'pending'
                          ? 'Status: Pending Admin Review'
                          : ref.status === 'rejected'
                            ? `Rejected: ${ref.adminNote || 'Declined by Admin'}`
                            : ref.status === 'approved_bank'
                              ? `Your Refund of ${ref.amountAed} AED is Done by Bank (${ref.bankName} • ${ref.accountNumber})`
                              : ref.status === 'approved_mobile'
                                ? `Your Refund of ${ref.amountAed} AED is Done by Mobile Account (${ref.bankName} • ${ref.accountNumber})`
                                : ref.status === 'approved_wallet'
                                  ? `Your Refund of ${ref.amountAed} AED is Credited to Your Wallet`
                                  : `Your Refund of ${ref.amountAed} AED is Done by Cash`}
                      </p>
                      <span className="text-[10px] opacity-80 block mt-0.5">Reason: {ref.reason}</span>
                    </div>
                  ))}
              </section>
            )}
        </div>

        {/* ==================== ALL SMART DRIVE PLATFORM DATA ==================== */}
        <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="font-headline font-bold text-navy text-sm flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-lg">hub</span>
              <span>SMART DRIVE Overview</span>
            </h2>
            <span className="text-[10px] bg-navy text-white px-2 py-0.5 rounded font-bold uppercase">
              {(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Total Orders</span>
              <strong className="font-headline text-base font-bold text-navy">{orders.length}</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Registered Users</span>
              <strong className="font-headline text-base font-bold text-navy">
                {users.length} ({users.filter((u) => u.role === 'driver').length} Partners)
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Country &amp; Currency</span>
              <strong className="font-headline text-sm font-bold text-navy">
                {bankingConfig.flag} {bankingConfig.countryName}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">
                {role === 'admin' ? 'VAT & Commission' : 'Service Status'}
              </span>
              <strong className="font-mono text-sm font-bold text-navy">
                {role === 'admin' ? `${vatPct}% VAT • ${commissionPct}% Fee` : 'Verified Active'}
              </strong>
            </div>
          </div>
        </section>

        {/* ALL SMART DRIVE FLEET VEHICLES & PRICING */}
        <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-base">local_shipping</span>
              <span>SMART DRIVE Fleet &amp; Rates</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">{VEHICLE_ORDER.length} Vehicles</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {VEHICLE_ORDER.map((vid) => {
              const spec = getResolvedVehicleSpec(vid, masterConfig.vehiclePricing);
              return (
                <div key={vid} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="w-full aspect-video rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                    <SmartImage src={spec.photo} alt={spec.shortName} className="w-full h-full object-contain object-top" />
                  </div>
                  <strong className="font-headline text-navy text-xs block truncate">{spec.shortName}</strong>
                  <div className="text-[10px] text-slate-600 font-mono">
                    Base {formatAmount(spec.baseFareAed)} • {formatAmount(spec.perKmAed)}/km
                  </div>
                  <span className="text-[9px] font-bold text-emerald-700 block">ETA {spec.eta}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ALL SMART DRIVE ORDERS */}
        <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-base">receipt_long</span>
              <span>All SMART DRIVE Orders</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">{orders.length} Orders</span>
          </div>
          <div className="space-y-2">
            {orders.map((ord) => (
              <div key={ord.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-headline text-navy text-xs">
                    #{ord.id} • {ord.vehicleLabel}
                  </strong>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-navy text-white">
                    {ord.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 font-medium">
                  {ord.pickup} ➜ {ord.dropoff}
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    {ord.customerName} ➜ {ord.driverName}
                  </span>
                  {role !== 'driver' && (
                    <strong className="font-mono text-navy">{formatAmount(ord.totalAmount)}</strong>
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    {ord.paymentLabel} • {ord.distanceKm} km ({ord.durationMins} min)
                  </span>
                  {(role === 'admin' || role === 'driver') && (
                    <span className="text-emerald-700 font-bold">
                      {role === 'admin' ? 'Partner Net: ' : 'Your Earning: '}
                      {formatAmount(ord.driverNet)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ALL SMART DRIVE PARTNERS & CUSTOMERS */}
        <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-base">groups</span>
              <span>SMART DRIVE Partners &amp; Customers</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">{users.length} Profiles</span>
          </div>
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full overflow-hidden border border-orange shrink-0 bg-white">
                    <SmartImage
                      src={u.photo}
                      alt={u.name}
                      className="w-full h-full object-cover"
                      fallbackText={u.name.slice(0, 2).toUpperCase()}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <strong className="font-headline text-navy text-xs truncate">{u.name}</strong>
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-orange/15 text-orange-dark">
                        {u.role === 'driver' ? 'Partner' : 'Customer'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block truncate">
                      {u.email} • {u.phone}
                    </span>
                    <span className="text-[10px] text-slate-500 block truncate">
                      {formatUserCityCountry(u)}
                      {u.vehicleLabel ? ` • ${u.vehicleLabel}` : ''}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <strong className="font-mono text-navy text-xs block">{formatAmount(u.walletBalance)}</strong>
                  <span className="text-[9px] font-bold uppercase text-emerald-700">{u.approvalStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* GLOBAL AUTO SETTLEMENT TRANSACTIONS */}
        {globalAutoTransactions.length > 0 && (
          <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-headline font-bold text-navy text-xs uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-orange text-base">payments</span>
                <span>Global Auto-Settlement Ledger</span>
              </h3>
              <span className="text-[10px] text-slate-400 font-mono">{globalAutoTransactions.length} Records</span>
            </div>
            <div className="space-y-2">
              {globalAutoTransactions.map((tx) => (
                <div key={tx.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>
                      {tx.countryFlag} Order #{tx.orderId}
                    </span>
                    <span className="font-mono">{formatAmount(tx.totalAed)}</span>
                  </div>
                  <div className="text-[10px] text-slate-600 flex justify-between">
                    <span>
                      {tx.payerName} ➜ {tx.driverName}
                    </span>
                    <span className="font-bold text-emerald-700">{tx.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* COMPANY ACCOUNT DETAILS — BOTTOM (LAST) OF WALLET PAGE */}
        <CompanyPaymentBanner
          variant="light"
          serviceId="drive"
          serviceName={isDriver ? 'Partner / Rider Payout & Settlement' : 'SMART DRIVE — Pay Company'}
          countryCode={countryCode}
          allowProofUpload={!isDriver}
          defaultCustomerName={isDriver ? activeDriver.name : activeCustomer.name}
          defaultCustomerPhone={isDriver ? activeDriver.phone : activeCustomer.phone}
        />

        <CompanyContactCard />
      </main>

      <RefundRequestModal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        requesterRole={isDriver ? 'driver' : 'customer'}
      />

      <BottomNav active="wallet" />
    </div>
  );
};
