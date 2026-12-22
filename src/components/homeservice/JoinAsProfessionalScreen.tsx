import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import {
  type CountryItem as GlobalCountryItem,
  DEFAULT_COUNTRY,
  findCountryByCode,
} from '../../data/countriesData';
import {
  isBankYesNoEnabledForService,
  recordReferralActivityEvent,
  syncRegisteredPartnerToAdminPanel,
  useAutoVerifyDocuments,
  useSuperAdminPanel,
} from '../../utils/adminPanelStore';
import {
  type PartnerAccount,
  type PartnerApprovalStatus,
  type UploadedMediaAsset,
  authenticatePartnerViaServer,
  buildPartnerAutoVerifyDocs,
  fetchServerNotificationsForAccount,
  getPartnerNotifications,
  inferCountryFromPhone,
  registerPartner,
  registerPartnerViaServer,
  rollbackLocalPartnerAccount,
  runAutoVerifyDocumentsOnServer,
  updatePartnerProfileAndDocs,
} from '../../utils/authStorage';
import { analyzeImageFileQuality } from '../../utils/documentSharpness';
import { syncPartnerAccountToServer } from '../../utils/realtimeOrderSync';
import {
  COUNTRY_PHONE_MISMATCH_ERROR,
  validatePhoneMatchesCountry,
} from '../../utils/countryMatching';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
} from '../../utils/fastImageCompress';
import {
  SLOW_NETWORK_UPLOAD_ERROR,
  syncAllPartnerDocumentsToFirebaseAndServer,
  uploadPartnerDocumentPhotoToFirebase,
} from '../../utils/partnerDocumentsFirebase';
import { auth, ensurePartnerFirebaseAuthAndSaveUserDoc } from '../../firebase';
import { CountrySelector } from '../CountrySelector';
import { PartnerBankYesNoSection } from '../PartnerBankYesNoSection';
import { translateDynamicMessage, useAppTranslations } from '../../utils/appTranslations';
import { COUNTRY_PRIMARY_CITY, getCountryIdLabel } from './countries195';
import { HsResilientImage } from './HsResilientImage';
import {
  DOC_THUMBNAILS,
  PARTNER_AVATARS,
  PROFESSIONAL_TRADE_SKILLS,
} from './initialData';
import type { CountryItem, PartnerApplication, TeamMember } from './types';

const ALL_CATEGORIES = Object.keys(PROFESSIONAL_TRADE_SKILLS);

export type NewPartnerApplicationPayload = Omit<PartnerApplication, 'id' | 'status'> & {
  email?: string;
  address?: string;
  skills?: string[];
  certificateDocUrl?: string;
};

interface JoinAsProfessionalScreenProps {
  activeCountry: CountryItem;
  onBack: () => void;
  onSubmitApplication: (payload: NewPartnerApplicationPayload) => void;
  onPartnerLoginSuccess?: (account: PartnerAccount) => void;
}

export function JoinAsProfessionalScreen({
  activeCountry,
  onBack,
  onSubmitApplication,
  onPartnerLoginSuccess,
}: JoinAsProfessionalScreenProps) {
  const { t: at, language } = useAppTranslations();
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappSameAsMobile, setWhatsappSameAsMobile] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [category, setCategory] = useState(ALL_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [experienceYears, setExperienceYears] = useState('5');
  const [emiratesId, setEmiratesId] = useState('');
  const [serviceArea, setServiceArea] = useState(
    activeCountry.isoCode === 'AE'
      ? 'Al Majaz, Sharjah'
      : COUNTRY_PRIMARY_CITY[activeCountry.isoCode] || activeCountry.name,
  );
  const [isCompany, setIsCompany] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [tradeLicenseNumber, setTradeLicenseNumber] = useState('');
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([
    { id: 'CMP-1', name: '', phone: '', trade: 'AC Service' },
    { id: 'CMP-2', name: '', phone: '', trade: 'Cleaning' },
  ]);
  const [emiratesIdDoc, setEmiratesIdDoc] = useState(DOC_THUMBNAILS.emiratesId);
  const [profilePhoto, setProfilePhoto] = useState(PARTNER_AVATARS.tariq);
  const { panel: adminPanel } = useSuperAdminPanel();
  const autoVerifyDocsEnabled = useAutoVerifyDocuments();
  const showBankYesNoToggle = isBankYesNoEnabledForService(adminPanel, 'homeservices');
  const [hasBankAccount, setHasBankAccount] = useState<boolean | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [iban, setIban] = useState('');
  const [branchName, setBranchName] = useState('');
  const [mobileMoney, setMobileMoney] = useState('');
  const [intlPayment, setIntlPayment] = useState('');
  const [preferredMethod, setPreferredMethod] = useState('bank');
  const [submitted, setSubmitted] = useState(false);
  const [idDocMeta, setIdDocMeta] = useState<UploadedMediaAsset | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    partnerId: string;
    status: PartnerApprovalStatus;
    autoVerified: boolean;
    rejectReason?: string;
    notifications?: Array<{ title: string; message: string }>;
  } | null>(null);
  const [reuploadBusy, setReuploadBusy] = useState(false);
  const [reuploadError, setReuploadError] = useState<string | null>(null);

  const isBankSelectionValid = !showBankYesNoToggle
    ? true
    : hasBankAccount === false ||
      (hasBankAccount === true &&
        Boolean(bankName.trim() && accountHolderName.trim() && iban.trim()));

  const countryIdMeta = getCountryIdLabel(activeCountry.isoCode);
  const superCountry = findCountryByCode(activeCountry.isoCode) ?? DEFAULT_COUNTRY;
  const [authCountry, setAuthCountry] = useState<GlobalCountryItem>(superCountry);
  const manualCountryRef = useRef(false);

  useEffect(() => {
    if (!manualCountryRef.current) {
      setAuthCountry(findCountryByCode(activeCountry.isoCode) ?? DEFAULT_COUNTRY);
    }
  }, [activeCountry.isoCode]);

  const [uploadProgressByKey, setUploadProgressByKey] = useState<
    Record<'id' | 'profile', number>
  >({ id: 0, profile: 0 });
  const [sizeNoticeByKey, setSizeNoticeByKey] = useState<
    Partial<Record<'id' | 'profile', string>>
  >({});
  const [uploadStatusError, setUploadStatusError] = useState<string | null>(null);

  const handleSelectAuthCountry = (next: GlobalCountryItem) => {
    manualCountryRef.current = true;
    setAuthCountry(next);
    if (authMode === 'signup') {
      setMobile('');
    }
    setAuthError(null);
  };

  const handleFilePreview = async (
    e: ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void,
    slotKey: 'id' | 'profile',
    docKey: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadStatusError(null);
    setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: 10 }));
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
        onProgress: (p) =>
          setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: Math.min(25, p) })),
      });
      const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
      setter(compressed.dataUrl);
      if (slotKey === 'id') {
        setIdDocMeta({
          url: compressed.dataUrl,
          filePath: docKey,
          width: quality.width,
          height: quality.height,
          blurScore: quality.blurScore,
          compressedBytes: compressed.compressedBytes,
          originalBytes: compressed.originalBytes,
        });
      }
      setSizeNoticeByKey((prev) => ({ ...prev, [slotKey]: compressed.sizeMessage }));
      setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: 30 }));

      const pid = auth.currentUser?.uid || `draft_homeservices_${mobile.replace(/\D/g, '') || 'new'}`;
      const res = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: pid,
        serviceId: 'homeservices',
        docKey,
        documentName: `${docKey}.jpg`,
        source: compressed.dataUrl,
        originalBytesHint: file.size,
        timeoutMs: 35_000,
        onProgress: (pct) =>
          setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: pct })),
        onStatus: (msg) => {
          if (msg.includes('Chota karke')) {
            setSizeNoticeByKey((prev) => ({ ...prev, [slotKey]: msg }));
          } else {
            setUploadStatusError(msg);
          }
        },
      });
      if (res.ok && res.downloadUrl) {
        setter(res.downloadUrl);
        if (slotKey === 'id') {
          setIdDocMeta((prev) => ({
            ...(prev || { url: res.downloadUrl!, filePath: docKey }),
            url: res.downloadUrl!,
            firebaseUrl: res.downloadUrl!,
            storagePath: res.storagePath,
            firebaseLinked: true,
          }));
        }
        if (res.sizeNotice) {
          setSizeNoticeByKey((prev) => ({ ...prev, [slotKey]: res.sizeNotice }));
        }
        setUploadStatusError(null);
        setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: 100 }));
      } else {
        setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: 0 }));
        setUploadStatusError(res.error || SLOW_NETWORK_UPLOAD_ERROR);
      }
    } catch {
      setUploadProgressByKey((prev) => ({ ...prev, [slotKey]: 0 }));
      setUploadStatusError(SLOW_NETWORK_UPLOAD_ERROR);
    }
  };

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
  };

  const handleAddTeamMember = () => {
    setTeamMembers((prev) => [
      ...prev,
      {
        id: `CMP-${Date.now()}-${prev.length + 1}`,
        name: '',
        phone: '',
        trade: category === 'Other' ? customCategory.trim() || 'Handyman' : category,
      },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    const cleanEmail = email.trim();
    const cleanMobile = mobile.trim();
    const rawWaInput = (whatsappSameAsMobile ? cleanMobile : whatsappNumber).trim();
    const waDigits = rawWaInput.replace(/\D/g, '').replace(/^0+/, '');
    if (!cleanMobile || waDigits.length < 6 || !cleanEmail || !password.trim()) {
      setAuthError('Please enter your Mobile Number, WhatsApp Number, Email Address, and Password.');
      return;
    }
    const signupPhoneCheck = validatePhoneMatchesCountry(cleanMobile, authCountry.code);
    if (!signupPhoneCheck.ok) {
      setAuthError(COUNTRY_PHONE_MISMATCH_ERROR);
      return;
    }
    if (showBankYesNoToggle) {
      if (hasBankAccount === null) {
        setAuthError(at.pleaseSelectYesNoBank);
        return;
      }
      if (
        hasBankAccount === true &&
        (!bankName.trim() || !accountHolderName.trim() || !iban.trim())
      ) {
        setAuthError(at.fillBankFieldsError);
        return;
      }
    }

    const derivedName =
      fullName.trim() ||
      (isCompany && companyName.trim() ? companyName.trim() : '') ||
      cleanEmail.split('@')[0] ||
      'Home Service Partner';

    const resolvedCategory =
      category === 'Other' ? customCategory.trim() || 'Custom Service' : category;

    setAuthBusy(true);
    try {
      const fullPartnerMobile = cleanMobile.startsWith('+')
        ? cleanMobile
        : `${authCountry.dialCode} ${cleanMobile.replace(/\D/g, '').replace(/^0+/, '')}`;
      const fullPartnerWhatsapp = rawWaInput.startsWith('+')
        ? rawWaInput
        : `${authCountry.dialCode} ${waDigits}`;
      const fbPartnerSync = await ensurePartnerFirebaseAuthAndSaveUserDoc({
        name: derivedName,
        mobileNumber: fullPartnerMobile,
        email: cleanEmail,
        password,
        country: authCountry.code.toUpperCase() === 'AE' ? 'UAE' : authCountry.name,
        countryCode: authCountry.code,
        currency: authCountry.currency,
        serviceId: 'homeservices',
        photoUrl: profilePhoto,
        status: 'approved',
      });

      const regResult = registerPartner(
        'homeservices',
        authCountry,
        derivedName,
        cleanMobile,
        password,
        profilePhoto,
        undefined,
        {
          businessName: isCompany && companyName.trim() ? companyName.trim() : derivedName,
          email: cleanEmail,
          whatsappNumber: fullPartnerWhatsapp,
          emailOtpVerified: true,
          countryCode: authCountry.code,
          countryName: authCountry.name,
          city:
            serviceArea.split(',')[1]?.trim() ||
            (authCountry.code === 'AE' ? 'Sharjah' : authCountry.name),
          area: serviceArea,
          mapPin: { lat: 25.3223, lng: 55.3885 },
          otpVerified: true,
          idNumber: emiratesId.trim(),
          idExpiryDate: '2028-12-31',
          idFrontPhoto: idDocMeta || { url: emiratesIdDoc, filePath: 'optional-id' },
          idBackPhoto: { url: '', filePath: '' },
          hasBankAccount: showBankYesNoToggle ? Boolean(hasBankAccount) : true,
          bankDetails:
            showBankYesNoToggle && hasBankAccount === false
              ? {
                  bankName: '',
                  accountHolderName: '',
                  accountNumber: '',
                  iban: '',
                  branchName: '',
                }
              : {
                  bankName: bankName.trim(),
                  accountHolderName: accountHolderName.trim() || derivedName,
                  accountNumber: iban.trim(),
                  iban: iban.trim(),
                  ...(branchName.trim() ? { branchName: branchName.trim() } : {}),
                },
          homeServiceDetails: {
            skills: [resolvedCategory],
            experienceYears,
            workPhotos: [],
            toolsPhoto: { url: '', filePath: '' },
            workingAreas: [{ name: serviceArea, lat: 25.3223, lng: 55.3885 }],
            visitCharge: 80,
            perHourCharge: 120,
          },
        },
        undefined,
        fbPartnerSync.uid || auth.currentUser?.uid
      );

      if (!regResult.ok) {
        setAuthError(regResult.error);
        return;
      }

      const srvReg = await registerPartnerViaServer({
        id: regResult.account.id,
        serviceId: 'homeservices',
        originalServiceId: 'homeservices',
        name: regResult.account.name,
        phone: regResult.account.mobile,
        whatsappNumber: regResult.account.whatsappNumber || fullPartnerWhatsapp,
        email: regResult.account.email,
        password,
        countryCode: regResult.account.countryCode,
        dialCode: regResult.account.dialCode,
        currency: regResult.account.currency,
        photoUrl: regResult.account.photoUrl,
        city: regResult.account.registrationProfile?.city,
        area: serviceArea,
        registrationProfile: regResult.account.registrationProfile,
      });

      if (!srvReg.ok) {
        rollbackLocalPartnerAccount(regResult.account.id);
        setAuthError(srvReg.error);
        return;
      }

      syncRegisteredPartnerToAdminPanel(regResult.account);
      try {
        const pendingRef = window.localStorage.getItem('smartdrive_pending_ref')?.trim().toUpperCase();
        if (pendingRef) {
          recordReferralActivityEvent({
            action: 'JOIN',
            senderReferralCode: pendingRef,
            joinerId: regResult.account.id,
            joinerRole: 'partner',
            joinerName: regResult.account.name,
            joinerPhone: regResult.account.mobile,
            joinerEmail: regResult.account.email,
            joinerCountryCode: regResult.account.countryCode,
            channel: 'Home Service Partner Signup',
          });
          window.localStorage.removeItem('smartdrive_pending_ref');
        }
      } catch {
        // ignore storage errors
      }
      syncPartnerAccountToServer({
        id: regResult.account.id,
        serviceId: 'homeservices',
        name: regResult.account.name,
        phone: regResult.account.mobile,
        whatsappNumber: regResult.account.whatsappNumber || fullPartnerWhatsapp,
        email: regResult.account.email,
        photoUrl: regResult.account.photoUrl,
        countryCode: regResult.account.countryCode,
        registrationProfile: regResult.account.registrationProfile,
        approvalStatus: 'approved',
        isOnline: true,
      });
      if (regResult.account.registrationProfile) {
        void syncAllPartnerDocumentsToFirebaseAndServer({
          partnerId: regResult.account.id,
          serviceId: 'homeservices',
          registrationProfile: regResult.account.registrationProfile,
          photoUrl: regResult.account.photoUrl,
        }).catch(() => {
          // non-fatal background upload
        });
      }

      const finalAccount: PartnerAccount = {
        ...regResult.account,
        approvalStatus: 'approved',
        autoVerified: true,
      };
      setSubmittedResult({
        partnerId: regResult.account.id,
        status: 'approved',
        autoVerified: true,
      });

      const initials = (isCompany && companyName.trim() ? companyName.trim() : derivedName)
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
      const rawIban = iban.trim() || 'AE07 0331 ... 88412';
      const ibanMask =
        rawIban.length > 10 ? `${rawIban.slice(0, 9)} ... ${rawIban.slice(-5)}` : rawIban;

      const validMembers = isCompany
        ? teamMembers
            .filter((tm) => tm.name.trim())
            .map((tm) => ({
              ...tm,
              name: tm.name.trim(),
              phone: tm.phone.trim() || companyPhone.trim() || cleanMobile,
              trade: tm.trade || resolvedCategory,
            }))
        : undefined;

      onSubmitApplication({
        fullName: derivedName,
        initials: initials || 'SP',
        avatarUrl: profilePhoto,
        phone: regResult.account.mobile,
        email: cleanEmail,
        category: resolvedCategory,
        experienceYears: Math.max(0, Number(experienceYears) || 1),
        emiratesId: emiratesId.trim() || countryIdMeta.placeholder,
        emiratesIdDocUrl: emiratesIdDoc,
        workPhotoUrl: '',
        serviceArea,
        isCompany,
        companyName: isCompany ? companyName.trim() || derivedName : undefined,
        companyPhone: isCompany ? companyPhone.trim() || regResult.account.mobile : undefined,
        companyAddress: isCompany ? companyAddress.trim() || serviceArea : undefined,
        tradeLicenseNumber: isCompany ? tradeLicenseNumber.trim() || undefined : undefined,
        teamMembers: validMembers,
        bankName:
          showBankYesNoToggle && hasBankAccount === false
            ? 'Cash Payment'
            : bankName.trim() || 'Emirates NBD',
        ibanMask:
          showBankYesNoToggle && hasBankAccount === false
            ? 'Cash Payment (No Bank)'
            : ibanMask,
        mobileMoney: mobileMoney.trim() || undefined,
        internationalPayment: intlPayment.trim() || undefined,
        preferredPaymentMethod:
          showBankYesNoToggle && hasBankAccount === false ? 'cash' : preferredMethod,
        city:
          serviceArea.split(',')[1]?.trim() ||
          (activeCountry.isoCode === 'AE' ? 'Sharjah' : activeCountry.name),
        country: activeCountry.isoCode === 'AE' ? 'UAE' : activeCountry.name,
      });
      if (regResult.session || finalAccount.approvalStatus === 'approved') {
        onPartnerLoginSuccess?.(finalAccount);
      }
      setSubmitted(true);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not create partner account. Please try again.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    if (!loginIdentifier.trim()) {
      setAuthError('Please enter your Mobile Number or Email.');
      return;
    }
    if (!loginPassword) {
      setAuthError('Please enter your password.');
      return;
    }
    const isLoginEmail = loginIdentifier.trim().includes('@');
    if (!isLoginEmail) {
      const loginPhoneCheck = validatePhoneMatchesCountry(loginIdentifier.trim(), authCountry.code);
      if (!loginPhoneCheck.ok) {
        setAuthError(COUNTRY_PHONE_MISMATCH_ERROR);
        return;
      }
    }
    setAuthBusy(true);
    try {
      const loginCountry = authCountry;
      const res = await authenticatePartnerViaServer({
        serviceId: 'homeservices',
        serviceTitle: 'Home Services',
        country: loginCountry,
        identifier: loginIdentifier,
        password: loginPassword,
        getServiceTitleById: (id) => id.toUpperCase(),
      });
      if (!res.ok) {
        setAuthError(res.rejectReason ? `${res.error} Reason: ${res.rejectReason}` : res.error);
        return;
      }
      await ensurePartnerFirebaseAuthAndSaveUserDoc({
        name: res.account.name,
        mobileNumber: res.account.mobile,
        email: res.account.email,
        password: loginPassword,
        country: res.account.partnerCountry || res.country.name,
        countryCode: res.account.countryCode || res.country.code,
        currency: res.account.currency || res.country.currency,
        serviceId: 'homeservices',
        photoUrl: res.account.photoUrl,
        status: 'approved',
      });
      syncPartnerAccountToServer({
        id: res.account.id,
        serviceId: 'homeservices',
        name: res.account.name,
        phone: res.account.mobile,
        email: res.account.email,
        photoUrl: res.account.photoUrl,
        countryCode: res.account.countryCode,
        registrationProfile: res.account.registrationProfile,
        approvalStatus: res.account.approvalStatus || 'approved',
        isOnline: res.account.approvalStatus === 'approved',
      });
      onPartnerLoginSuccess?.(res.account);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to login. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="w-full md:max-w-[430px] mx-auto bg-surface min-h-[100dvh] md:min-h-[760px] md:max-h-[calc(100dvh-5rem)] md:rounded-[26px] md:border md:border-outline-variant md:shadow-sm overflow-hidden flex flex-col">
      <header className="sticky top-0 z-30 bg-surface-container-low border-b border-outline-variant px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="p-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="min-w-0">
          <h1 className="font-headline text-[17px] leading-[22px] font-bold text-on-surface truncate">
            Partner Account (Mobile &amp; Email)
          </h1>
          <p className="font-label text-[11px] text-accent font-semibold">
            Home Services · Create Account or Login
          </p>
        </div>
      </header>

      {submitted ? (
        <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4 overflow-y-auto">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center ${
              submittedResult?.status === 'approved'
                ? 'bg-emerald-500/20 text-emerald-600'
                : submittedResult?.status === 'rejected'
                  ? 'bg-rose-500/20 text-rose-600'
                  : 'bg-amber-500/20 text-amber-500'
            }`}
          >
            <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
              {submittedResult?.status === 'approved'
                ? 'verified'
                : submittedResult?.status === 'rejected'
                  ? 'error'
                  : 'hourglass_top'}
            </span>
          </div>
          <div className="flex flex-col gap-2 w-full">
            <h2 className="font-headline text-[21px] font-bold text-on-surface">
              {submittedResult?.status === 'approved'
                ? submittedResult.autoVerified
                  ? 'Auto Verified — Account Approved'
                  : 'Account Approved'
                : submittedResult?.status === 'rejected'
                  ? 'Document Rejected — Re-upload Required'
                  : 'Account Active'}
            </h2>
            <p className="font-body text-[14px] text-primary font-semibold">
              {submittedResult?.status === 'approved'
                ? `Active now for ${activeCountry.name}`
                : submittedResult?.status === 'rejected'
                  ? 'Automatic verification found a document issue.'
                  : `Created with Mobile Number & Email (${activeCountry.name})`}
            </p>
            <p className="font-body text-[13px] text-on-surface-variant leading-[19px]">
              {submittedResult?.status === 'approved'
                ? 'Your Home Services Partner account is active right away. You can receive jobs immediately.'
                : submittedResult?.status === 'rejected'
                  ? submittedResult.rejectReason ||
                    'Please re-upload a clear ID / Document photo below.'
                  : 'Your Home Services Partner account is active right away.'}
            </p>

            {submittedResult?.notifications && submittedResult.notifications.length > 0 && (
              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3 text-left space-y-1.5 mt-1">
                <div className="text-[10px] font-extrabold uppercase text-on-surface-variant">
                  Account &amp; WhatsApp Notifications
                </div>
                {submittedResult.notifications.map((n, i) => (
                  <div key={i} className="text-xs text-on-surface border-t border-outline-variant/60 pt-1">
                    <span className="font-bold">{n.title}: </span>
                    <span>{n.message}</span>
                  </div>
                ))}
              </div>
            )}

            {submittedResult?.status === 'rejected' && submittedResult.partnerId && (
              <div className="rounded-xl bg-rose-50 border border-rose-300 p-3 text-left space-y-2.5 mt-1">
                <div className="text-xs font-extrabold text-rose-900">
                  Re-upload Clear {countryIdMeta.label} Photo
                </div>
                <label className="w-full min-h-[42px] rounded-lg border border-dashed border-rose-400 bg-white px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                  <span className="material-symbols-outlined text-[16px]">upload_file</span>
                  <span>Choose Clear ID / Document Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (ev) => {
                      const f = ev.target.files?.[0];
                      ev.currentTarget.value = '';
                      if (!f) return;
                      setReuploadError(null);
                      setReuploadBusy(true);
                      try {
                        const compressed = await compressPartnerPhoto(f, {
                          maxDim: PARTNER_PHOTO_MAX_DIM,
                          maxBytes: PARTNER_PHOTO_MAX_BYTES,
                          originalBytesHint: f.size,
                        });
                        const quality = await analyzeImageFileQuality(f, compressed.dataUrl);
                        const nextAsset: UploadedMediaAsset = {
                          url: compressed.dataUrl,
                          filePath: `reupload_${f.name}`,
                          width: quality.width,
                          height: quality.height,
                          blurScore: quality.blurScore,
                          compressedBytes: compressed.compressedBytes,
                        };
                        setEmiratesIdDoc(compressed.dataUrl);
                        setIdDocMeta(nextAsset);
                        const updatedAcc = updatePartnerProfileAndDocs(
                          submittedResult.partnerId,
                          { idFrontPhoto: nextAsset },
                          { resubmitPending: true }
                        );
                        if (updatedAcc) {
                          await syncPartnerAccountToServer({
                            id: updatedAcc.id,
                            serviceId: 'homeservices',
                            name: updatedAcc.name,
                            phone: updatedAcc.mobile,
                            email: updatedAcc.email,
                            photoUrl: updatedAcc.photoUrl,
                            countryCode: updatedAcc.countryCode,
                            registrationProfile: updatedAcc.registrationProfile,
                            approvalStatus: 'approved',
                          });
                          if (autoVerifyDocsEnabled) {
                            const autoRes = await runAutoVerifyDocumentsOnServer({
                              role: 'partner',
                              userId: updatedAcc.id,
                              serviceId: 'homeservices',
                              name: updatedAcc.name,
                              mobile: updatedAcc.mobile,
                              countryCode: updatedAcc.countryCode,
                              documents: buildPartnerAutoVerifyDocs(updatedAcc),
                              registrationProfile: updatedAcc.registrationProfile,
                            });
                            const srvNotifs = await fetchServerNotificationsForAccount(updatedAcc.id);
                            const localNotifs = getPartnerNotifications(updatedAcc.id);
                            setSubmittedResult({
                              partnerId: updatedAcc.id,
                              status: autoRes.approvalStatus,
                              autoVerified: autoRes.decision === 'auto_verified',
                              rejectReason: autoRes.rejectReason,
                              notifications: (srvNotifs.length > 0 ? srvNotifs : localNotifs).slice(0, 4),
                            });
                            if (autoRes.decision === 'auto_verified') {
                              onPartnerLoginSuccess?.({
                                ...updatedAcc,
                                approvalStatus: 'approved',
                                autoVerified: true,
                              });
                            }
                          } else {
                            setSubmittedResult({
                              partnerId: updatedAcc.id,
                              status: 'pending',
                              autoVerified: false,
                            });
                          }
                        }
                      } catch {
                        setReuploadError('Could not upload photo. Please try another clear image.');
                      } finally {
                        setReuploadBusy(false);
                      }
                    }}
                  />
                </label>
                {reuploadBusy && (
                  <div className="text-[11px] font-bold text-blue-700">Checking document...</div>
                )}
                {reuploadError && (
                  <div className="text-[11px] font-bold text-rose-700">{reuploadError}</div>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onBack}
            className="w-full rounded-xl bg-primary text-on-primary py-3 font-label text-[14px] font-bold cursor-pointer mt-2"
          >
            Back to Home Services
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-container border border-outline-variant">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg font-label text-[12px] font-bold cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`py-2 rounded-lg font-label text-[12px] font-bold cursor-pointer ${
                authMode === 'login'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant'
              }`}
            >
              Partner Login
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleLoginSubmit} autoComplete="off" className="flex flex-col gap-4">
              <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
                <h2 className="font-headline text-[14px] font-bold text-on-surface">
                  Login with Mobile Number or Email
                </h2>
                <CountrySelector
                  selectedCountry={
                    (!loginIdentifier.includes('@') && loginIdentifier.trim().startsWith('+')
                      ? inferCountryFromPhone(loginIdentifier)
                      : null) ?? authCountry
                  }
                  onSelect={handleSelectAuthCountry}
                  variant="partner"
                  theme="light"
                  label="Select Country"
                />
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Mobile Number or Email Address *
                  </span>
                  <div className="flex items-stretch gap-1.5">
                    <CountrySelector
                      selectedCountry={
                        (!loginIdentifier.includes('@') && loginIdentifier.trim().startsWith('+')
                          ? inferCountryFromPhone(loginIdentifier)
                          : null) ?? authCountry
                      }
                      onSelect={handleSelectAuthCountry}
                      variant="partner"
                      theme="light"
                      renderTrigger={({ open, country }) => (
                        <button
                          type="button"
                          onClick={open}
                          aria-label="Select Country Code"
                          className="inline-flex items-center gap-1 px-2.5 rounded-md bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-bold text-on-surface shrink-0 cursor-pointer"
                        >
                          {loginIdentifier.includes('@') ? (
                            <span>@ Email</span>
                          ) : (
                            <>
                              <span>{country.flag}</span>
                              <span>{country.dialCode}</span>
                              <span className="material-symbols-outlined text-[14px] text-on-surface-variant">
                                expand_more
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    />
                    <input
                      type="text"
                      name="sc-hs-partner-login-id"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      required
                      value={loginIdentifier}
                      onChange={(e) => {
                        setLoginIdentifier(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="Enter Mobile Number or Email"
                      className="flex-1 min-w-0 rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Password *
                  </span>
                  <div className="relative">
                    <input
                      type="text"
                      name="sc-hs-partner-login-secret"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      required
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="Enter partner password"
                      className={`w-full rounded-md bg-surface border border-outline-variant pl-3 pr-10 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary ${!showPassword ? 'sc-secret-mask' : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </label>
              </section>

              {authError && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-[12px] font-semibold text-rose-800">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                aria-busy={authBusy}
                className="w-full rounded-xl bg-accent text-white py-3.5 font-label text-[14px] font-bold hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {authBusy ? (
                  <>
                    <span className="inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                    <span>Loading... Please Wait...</span>
                  </>
                ) : (
                  <span>Login as Partner</span>
                )}
              </button>
            </form>
          ) : (
        <form onSubmit={handleSubmit} autoComplete="off" className="flex flex-col gap-4">
          <div className="rounded-lg bg-primary-container/50 border border-primary/20 p-3 flex items-start gap-2.5">
            <span
              className="material-symbols-outlined text-[20px] text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              workspace_premium
            </span>
            <p className="font-body text-[12px] text-on-surface leading-[17px]">
              Create your Home Services partner account in seconds using only your Mobile Number &amp; Email.
            </p>
          </div>

          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              Mobile Number, Email &amp; Service
            </h2>
            <CountrySelector
              selectedCountry={authCountry}
              onSelect={handleSelectAuthCountry}
              variant="partner"
              theme="light"
              label="Select Country"
            />
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Mobile Number *
              </span>
              <div className="flex items-stretch gap-1.5">
                <CountrySelector
                  selectedCountry={authCountry}
                  onSelect={handleSelectAuthCountry}
                  variant="partner"
                  theme="light"
                  renderTrigger={({ open, country }) => (
                    <button
                      type="button"
                      onClick={open}
                      aria-label="Select Country Code"
                      className="inline-flex items-center gap-1 px-2.5 rounded-md bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-bold text-on-surface shrink-0 cursor-pointer"
                    >
                      <span>{country.flag}</span>
                      <span>{country.dialCode}</span>
                      <span className="material-symbols-outlined text-[14px] text-on-surface-variant">
                        expand_more
                      </span>
                    </button>
                  )}
                />
                <input
                  type="tel"
                  name="sc-hs-partner-reg-mobile"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  required
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value);
                    setAuthError(null);
                  }}
                  placeholder="Enter Mobile Number"
                  className="flex-1 min-w-0 rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface placeholder:text-[#9CA3AF] focus:outline-none focus:border-primary"
                />
              </div>
            </label>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  WhatsApp Number (Auto Order Alerts) *
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextSame = !whatsappSameAsMobile;
                    setWhatsappSameAsMobile(nextSame);
                    if (nextSame || !whatsappNumber.trim()) {
                      setWhatsappNumber(mobile);
                    }
                    setAuthError(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                    whatsappSameAsMobile
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-surface border-outline-variant text-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]">
                    {whatsappSameAsMobile ? 'check_box' : 'check_box_outline_blank'}
                  </span>
                  <span>Same as Mobile</span>
                </button>
              </div>
              <div className="flex items-stretch gap-1.5">
                <div className="inline-flex items-center gap-1 px-2.5 rounded-md bg-surface-container border border-outline-variant text-xs font-bold text-on-surface shrink-0">
                  <span>{authCountry.flag}</span>
                  <span>{authCountry.dialCode}</span>
                </div>
                <input
                  type="tel"
                  name="sc-hs-partner-reg-whatsapp"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  required
                  value={whatsappSameAsMobile ? mobile : whatsappNumber}
                  onChange={(e) => {
                    setWhatsappSameAsMobile(false);
                    setWhatsappNumber(e.target.value);
                    setAuthError(null);
                  }}
                  placeholder="WhatsApp Number for new order alerts"
                  className="flex-1 min-w-0 rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface placeholder:text-[#9CA3AF] focus:outline-none focus:border-primary"
                />
              </div>
              <span className="text-[10px] text-emerald-700 font-medium">
                New orders arrive automatically on this WhatsApp number via Cloud API.
              </span>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Email Address *
              </span>
              <input
                type="email"
                name="sc-hs-partner-reg-email"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAuthError(null);
                }}
                placeholder="partner@domain.com"
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Account Password *
              </span>
              <div className="relative">
                <input
                  type="text"
                  name="sc-hs-partner-reg-secret"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setAuthError(null);
                  }}
                  placeholder="Create partner login password"
                  className={`w-full rounded-md bg-surface border border-outline-variant pl-3 pr-10 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary ${!showPassword ? 'sc-secret-mask' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Service Select / Primary Category *
              </span>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROFESSIONAL_TRADE_SKILLS[cat].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-accent">
                Other Service (Apni Service Likhein){category === 'Other' ? ' *' : ''}
              </span>
              <input
                type="text"
                required={category === 'Other'}
                value={customCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomCategory(val);
                  if (val.trim() && category !== 'Other') {
                    handleCategoryChange('Other');
                  }
                }}
                placeholder="e.g. Solar Panel Repair, Welding, Gardening..."
                className="rounded-md bg-surface border border-accent px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none"
              />
            </label>
          </section>

          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="w-full rounded-xl bg-surface-container-low border border-outline-variant px-4 py-2.5 flex items-center justify-between font-label text-[12px] font-bold text-on-surface cursor-pointer"
          >
            <span>{showOptional ? 'Hide' : '+ Add'} Optional Name, Service &amp; Payout Details</span>
            <span className="material-symbols-outlined text-[18px]">
              {showOptional ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {showOptional && (
          <div className="flex flex-col gap-4">
          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              Optional Name &amp; Service
            </h2>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Full Name (Optional)
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Tariq Al-Mansoor"
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
          </section>

          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              2. Service &amp; Experience
            </h2>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Kaam / Primary Service Category
              </span>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROFESSIONAL_TRADE_SKILLS[cat].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-accent">
                Other — Apna Kaam Likhein{category === 'Other' ? ' *' : ''}
              </span>
              <input
                type="text"
                required={category === 'Other'}
                value={customCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomCategory(val);
                  if (val.trim() && category !== 'Other') {
                    handleCategoryChange('Other');
                  }
                }}
                placeholder="e.g. Solar Panel Repair, Welding, Gardening..."
                className="rounded-md bg-surface border border-accent px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Experience (Years)
                </span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  {countryIdMeta.label}
                </span>
                <input
                  type="text"
                  value={emiratesId}
                  onChange={(e) => setEmiratesId(e.target.value)}
                  placeholder={countryIdMeta.placeholder}
                  className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[12px]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Service Area / Zone
              </span>
              <select
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
              >
                {activeCountry.isoCode !== 'AE' && (
                  <option
                    value={COUNTRY_PRIMARY_CITY[activeCountry.isoCode] || activeCountry.name}
                  >
                    {COUNTRY_PRIMARY_CITY[activeCountry.isoCode] || activeCountry.name}
                  </option>
                )}
                <option value="Al Majaz, Sharjah">Al Majaz, Sharjah</option>
                <option value="Al Nahda, Sharjah">Al Nahda, Sharjah</option>
                <option value="Muwaileh, Sharjah">Muwaileh, Sharjah</option>
                <option value="Al Jurf, Ajman">Al Jurf, Ajman</option>
                <option value="Business Bay, Dubai">Business Bay, Dubai</option>
                <option value="JLT / Marina, Dubai">JLT / Marina, Dubai</option>
                <option value="Al Reem Island, Abu Dhabi">Al Reem Island, Abu Dhabi</option>
              </select>
            </label>

            <div className="rounded-lg bg-surface border border-outline-variant p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-label text-[12px] font-bold text-on-surface">Add Company</p>
                  <p className="font-body text-[10px] text-on-surface-variant">
                    Company ke naam pe booking &amp; 2–3 professionals add karein
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCompany((v) => !v)}
                  className={`rounded-full px-3 py-1 font-label text-[11px] font-bold cursor-pointer ${
                    isCompany
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container border border-outline-variant text-on-surface'
                  }`}
                >
                  {isCompany ? '✓ Company Added' : '+ Add Company'}
                </button>
              </div>

              {isCompany && (
                <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold text-on-surface">
                      Company Name *
                    </span>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. ABC Cleaning LLC"
                      className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[12px]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] font-semibold text-on-surface">
                        Company Mobile Number
                      </span>
                      <input
                        type="tel"
                        value={companyPhone}
                        onChange={(e) => setCompanyPhone(e.target.value)}
                        placeholder={`${activeCountry.phoneCode} 50 ...`}
                        className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-mono text-[12px]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] font-semibold text-on-surface">
                        Trade License No. (Optional)
                      </span>
                      <input
                        type="text"
                        value={tradeLicenseNumber}
                        onChange={(e) => setTradeLicenseNumber(e.target.value)}
                        placeholder="TL-88412"
                        className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-mono text-[12px]"
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold text-on-surface">
                      Company Address (Optional)
                    </span>
                    <input
                      type="text"
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                      placeholder="Office / Building Address"
                      className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[12px]"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-[11px] font-bold text-primary">
                        Company Professionals ({teamMembers.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddTeamMember}
                        className="rounded bg-primary-container text-primary px-2 py-0.5 font-label text-[10px] font-bold cursor-pointer"
                      >
                        + Add Professional
                      </button>
                    </div>
                    {teamMembers.map((tm, idx) => (
                      <div
                        key={tm.id}
                        className="rounded-md bg-surface-container-low border border-outline-variant p-2 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-label text-[10px] font-bold text-outline">
                            Staff #{idx + 1}
                          </span>
                          {teamMembers.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setTeamMembers((prev) => prev.filter((item) => item.id !== tm.id))
                              }
                              className="font-label text-[10px] font-semibold text-error cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={tm.name}
                            onChange={(e) =>
                              setTeamMembers((prev) =>
                                prev.map((item) =>
                                  item.id === tm.id ? { ...item, name: e.target.value } : item,
                                ),
                              )
                            }
                            placeholder="Staff Name"
                            className="rounded bg-surface border border-outline-variant px-2 py-1.5 font-body text-[11px]"
                          />
                          <input
                            type="tel"
                            value={tm.phone}
                            onChange={(e) =>
                              setTeamMembers((prev) =>
                                prev.map((item) =>
                                  item.id === tm.id ? { ...item, phone: e.target.value } : item,
                                ),
                              )
                            }
                            placeholder="Mobile Number"
                            className="rounded bg-surface border border-outline-variant px-2 py-1.5 font-mono text-[11px]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              3. {countryIdMeta.label} &amp; Profile Photo
            </h2>
            {uploadStatusError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-[11px] font-bold text-rose-700">
                {uploadStatusError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2.5">
              <label className="rounded-lg border border-outline-variant bg-surface p-2 flex flex-col items-center gap-1.5 cursor-pointer hover:border-primary">
                <div className="w-full h-16 rounded overflow-hidden bg-surface-container relative">
                  <HsResilientImage
                    src={emiratesIdDoc}
                    alt={countryIdMeta.label}
                    className="w-full h-full object-cover"
                    fallbackIcon="badge"
                  />
                  {uploadProgressByKey.id > 0 && uploadProgressByKey.id < 100 && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold">
                      Upload Ho Rahi Hai {uploadProgressByKey.id}%
                    </span>
                  )}
                </div>
                <span className="font-label text-[10px] font-semibold text-center text-on-surface">
                  {uploadProgressByKey.id > 0 && uploadProgressByKey.id < 100
                    ? `Upload Ho Rahi Hai ${uploadProgressByKey.id}%...`
                    : uploadProgressByKey.id === 100
                      ? `${countryIdMeta.label} Photo Ready ✓`
                      : `Upload ${countryIdMeta.label}`}
                </span>
                {sizeNoticeByKey.id && (
                  <span className="text-[9px] font-bold text-emerald-700 text-center">
                    {sizeNoticeByKey.id}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    void handleFilePreview(e, setEmiratesIdDoc, 'id', 'emirates_id_front')
                  }
                  className="sr-only"
                />
              </label>
            </div>

            <label className="rounded-lg border border-outline-variant bg-surface p-2 flex items-center gap-3 cursor-pointer hover:border-primary">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-surface-container shrink-0">
                <HsResilientImage
                  src={profilePhoto}
                  alt="Profile Photo Preview"
                  className="w-full h-full object-cover"
                  fallbackIcon="person"
                />
              </div>
              <div className="flex flex-col">
                <span className="font-label text-[11px] font-semibold text-on-surface">
                  Profile Photo / Logo
                </span>
                <span className="font-body text-[10px] text-primary">
                  {uploadProgressByKey.profile > 0 && uploadProgressByKey.profile < 100
                    ? `Upload Ho Rahi Hai ${uploadProgressByKey.profile}%...`
                    : uploadProgressByKey.profile === 100
                      ? 'Photo Ready ✓'
                      : 'Tap to upload photo (Max 500KB Auto-Compress)'}
                </span>
                {sizeNoticeByKey.profile && (
                  <span className="text-[9px] font-bold text-emerald-700">
                    {sizeNoticeByKey.profile}
                  </span>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleFilePreview(e, setProfilePhoto, 'profile', 'profile_photo')}
                className="sr-only"
              />
            </label>
          </section>

          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              4. Optional Wallet Details
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'bank', label: 'Bank / IBAN' },
                { id: 'mobile', label: 'Mobile Money' },
                { id: 'intl', label: 'International' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreferredMethod(m.id)}
                  className={`rounded-md py-2 px-2 font-label text-[11px] font-semibold border cursor-pointer ${
                    preferredMethod === m.id
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline-variant'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Mobile Money Wallet (Optional)
              </span>
              <input
                type="text"
                value={mobileMoney}
                onChange={(e) => setMobileMoney(e.target.value)}
                placeholder="e& money / Payit / JazzCash"
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                International Payment Account (Optional)
              </span>
              <input
                type="text"
                value={intlPayment}
                onChange={(e) => setIntlPayment(e.target.value)}
                placeholder="Wise / Payoneer / SWIFT"
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px]"
              />
            </label>
          </section>
          </div>
          )}

          {/* Step 3 - Bank & Submit (Always Visible Above Submit Button) */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[14px] font-bold text-on-surface">
                Bank Account &amp; Payout Details
              </h2>
              {showBankYesNoToggle && hasBankAccount === false ? (
                <span className="text-[11px] font-bold text-amber-700">Cash Payment ✓</span>
              ) : (
                <span className="text-[11px] font-bold text-rose-600">* Mandatory</span>
              )}
            </div>

            {showBankYesNoToggle ? (
              <PartnerBankYesNoSection
                hasBankAccount={hasBankAccount}
                onChangeHasBankAccount={(val) => {
                  setHasBankAccount(val);
                  if (!val) {
                    setBankName('');
                    setAccountHolderName('');
                    setIban('');
                    setBranchName('');
                  }
                }}
                bankName={bankName}
                onChangeBankName={setBankName}
                accountHolderName={accountHolderName}
                onChangeAccountHolderName={setAccountHolderName}
                accountNumberOrIban={iban}
                onChangeAccountNumberOrIban={setIban}
                branchName={branchName}
                onChangeBranchName={setBranchName}
                countryCode={activeCountry.isoCode}
              />
            ) : (
              <div className="space-y-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Bank Name
                  </span>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    IBAN / Account Number
                  </span>
                  <input
                    type="text"
                    value={iban}
                    onChange={(e) => setIban(e.target.value)}
                    placeholder="AE07 0331 0000 0012 3456 789"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[12px]"
                  />
                </label>
              </div>
            )}
          </section>

          {authError && (
            <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-[12px] font-semibold text-rose-800">
              {translateDynamicMessage(authError, language)}
            </div>
          )}

          <button
            type="submit"
            disabled={!isBankSelectionValid || authBusy}
            aria-busy={authBusy}
            className={`w-full rounded-xl ${
              submitted ? 'sc-btn-success-flash' : 'bg-accent'
            } text-white py-3.5 font-label text-[14px] font-bold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer`}
          >
            {authBusy ? (
              <>
                <span className="inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                <span>{at.loadingWait}</span>
              </>
            ) : submitted ? (
              <>
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{at.partnerAccountCreated}</span>
              </>
            ) : (
              <span>{at.createPartnerAccountBtn}</span>
            )}
          </button>
        </form>
          )}
        </div>
      )}
    </div>
  );
}
