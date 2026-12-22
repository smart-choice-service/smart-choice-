import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import type { LanguageCode } from '../types';
import {
  isGlobalBankAccount,
  isGlobalMobileAccount,
  useCompanyBankAccounts,
} from '../utils/adminPanelStore';
import { isRtlLanguage } from '../utils/i18nAndCurrency';
import {
  DEFAULT_SETTLEMENT_48H_POLICY,
  format48hDurationShort,
  getSnoozedPopupUntilMs,
  snoozePartner48hPopupLocally,
  type Partner48hDueSummary,
} from '../utils/partnerSettlement48h';
import {
  addPaymentProof,
  compressPaymentProofImage,
} from '../utils/paymentProofStore';
import { translateUiText } from '../utils/uiPhraseDictionary';

const WARNING_48H_HEADLINE_BY_LANG: Record<LanguageCode, string> = {
  en: '⚠️ URGENT COMPANY PAYMENT WARNING (48-HOUR RULE)',
  ar: '⚠️ تحذير عاجل لدفع مستحقات الشركة (قاعدة 48 ساعة)',
  ur: '⚠️ کمپنی کی ادائیگی کی فوری وارننگ (48 گھنٹے کا اصول)',
  ur_roman: '⚠️ URGENT COMPANY PAYMENT WARNING (48-GHANTAY KA ASOOL)',
  hi: '⚠️ कंपनी भुगतान की तत्काल चेतावनी (48 घंटे का नियम)',
  bn: '⚠️ জরুরি কোম্পানি পেমেন্ট সতর্কতা (৪৮-ঘণ্টা নিয়ম)',
  tl: '⚠️ AGARANG BABALA SA BAYAD SA KUMPANYA (48-ORAS)',
  ml: '⚠️ അടിയന്തര കമ്പനി പേയ്‌മെന്റ് മുന്നറിയിപ്പ് (48 മണിക്കൂർ നിയമം)',
  ta: '⚠️ அவசர நிறுவன கட்டண எச்சரிக்கை (48-மணி நேர விதி)',
  fa: '⚠️ هشدار فوری پرداخت شرکت (قانون ۴۸ ساعت)',
  tr: '⚠️ ACİL ŞİRKET ÖDEME UYARISI (48 SAAT KURALI)',
  fr: '⚠️ AVERTISSEMENT URGENT DE PAIEMENT (RÈGLE 48H)',
  es: '⚠️ AVISO URGENTE DE PAGO A LA EMPRESA (REGLA DE 48H)',
  ru: '⚠️ СРОЧНОЕ ПРЕДУПРЕЖДЕНИЕ ОБ ОПЛАТЕ КОМПАНИИ (ПРАВИЛО 48 ЧАСОВ)',
  zh: '⚠️ 紧急公司付款警告（48小时规定）',
};

const WARNING_48H_BODY_BY_LANG: Record<LanguageCode, string> = {
  en: '48 hours have passed since your unpaid company earnings. Please deposit your pending company payment immediately into the Company Account and upload your payment proof, otherwise your partner account will be Disabled, Blocked, or Deleted.',
  ar: 'مرت 48 ساعة على مستحقات الشركة غير المدفوعة. يرجى إيداع المبلغ المستحق فوراً في حساب الشركة ورفع إيصال الدفع، وإلا سيتم تعطيل أو حظر أو حذف حساب الشريك الخاص بك.',
  ur: 'آپ کی کمپنی کی بقایا رقم پر 48 گھنٹے گزر چکے ہیں۔ براہ کرم فوراً کمپنی اکاؤنٹ میں ادائیگی جمع کروائیں اور رسید اپ لوڈ کریں، ورنہ آپ کا پارٹنر اکاؤنٹ معطل، بلاک یا حذف کر دیا جائے گا۔',
  ur_roman: '48 ghantay pooray ho chukay hain — furan company account mein payment jama karwayein aur neeche receipt upload karein warna aapka partner account Disable, Block ya Delete kar diya jayega.',
  hi: 'आपकी बकाया कंपनी आय को 48 घंटे पूरे हो चुके हैं। कृपया तुरंत कंपनी खाते में भुगतान जमा करें और रसीद अपलोड करें, अन्यथा आपका पार्टनर खाता निष्क्रिय, ब्लॉक या हटा दिया जाएगा।',
  bn: 'আপনার বকেয়া কোম্পানি পাওনার ৪৮ ঘণ্টা পার হয়েছে। অনুগ্রহ করে অবিলম্বে কোম্পানি অ্যাকাউন্টে পেমেন্ট জমা দিন এবং রসিদ আপলোড করুন, নতুবা আপনার পার্টনার অ্যাকাউন্ট নিষ্ক্রিয়, ব্লক বা মুছে ফেলা হবে।',
  tl: 'Lumipas na ang 48 oras mula sa hindi pa nababayarang kita ng kumpanya. Magdeposito agad sa Company Account at i-upload ang resibo, kundi ay maaaring i-disable, i-block, o i-delete ang iyong partner account.',
  ml: 'കമ്പനി പേയ്‌മെന്റ് കുടിശ്ശികയായിട്ട് 48 മണിക്കൂർ കഴിഞ്ഞു. ഉടൻ കമ്പനി അക്കൗണ്ടിൽ പണമടച്ച് രസീത് അപ്‌ലോഡ് ചെയ്യുക, അല്ലെങ്കിൽ നിങ്ങളുടെ പാർട്ണർ അക്കൗണ്ട് നിർജ്ജീവമാക്കുകയോ ബ്ലോക്ക് ചെയ്യുകയോ നീക്കം ചെയ്യുകയോ ചെയ്യും.',
  ta: 'உங்கள் நிலுவை நிறுவன கட்டணம் 48 மணி நேரத்தைத் தாண்டியது. உடனே நிறுவன கணக்கில் பணம் செலுத்தி ரசீதைப் பதிவேற்றவும்; இல்லையெனில் உங்கள் பார்ட்னர் கணக்கு நிறுத்தப்படும், முடக்கப்படும் அல்லது நீக்கப்படும்.',
  fa: '۴۸ ساعت از بدهی پرداخت‌نشده شما به شرکت گذشته است. لطفاً فوراً مبلغ را به حساب شرکت واریز کرده و رسید پرداخت را بارگذاری کنید، در غیر این صورت حساب همکار شما غیرفعال، مسدود یا حذف خواهد شد.',
  tr: 'Ödenmemiş şirket bakiyenizin üzerinden 48 saat geçti. Lütfen ödemeyi hemen Şirket Hesabına yatırıp dekontu yükleyin, aksi halde iş ortağı hesabınız devre dışı bırakılır, engellenir veya silinir.',
  fr: '48 heures se sont écoulées depuis vos gains dus à l’entreprise. Veuillez déposer immédiatement le paiement sur le compte de la société et importer le reçu, sinon votre compte partenaire sera désactivé, bloqué ou supprimé.',
  es: 'Han pasado 48 horas desde tus ganancias pendientes con la empresa. Deposita el pago de inmediato en la Cuenta de la Empresa y sube el comprobante, o tu cuenta de socio será desactivada, bloqueada o eliminada.',
  ru: 'Прошло 48 часов с момента образования задолженности перед компанией. Срочно внесите оплату на счёт компании и загрузите чек, иначе аккаунт партнёра будет отключён, заблокирован или удалён.',
  zh: '您的未结公司款项已超过 48 小时。请立即将款项存入公司账户并上传付款凭证，否则您的合作伙伴账号将被停用、封禁或删除。',
};

const DEPOSIT_REACTIVATE_PROMPT_BY_LANG: Record<LanguageCode, string> = {
  en: 'Deposit your payment into the Company Account immediately and upload the receipt below so your account can be reactivated.',
  ar: 'قم بإيداع الدفعة فوراً في حساب الشركة وارفع الإيصال أدناه حتى يمكن إعادة تفعيل حسابك.',
  ur: 'فوراً کمپنی اکاؤنٹ میں ادائیگی جمع کروائیں اور نیچے رسید اپ لوڈ کریں تاکہ آپ کا اکاؤنٹ دوبارہ فعال ہو سکے۔',
  ur_roman: 'Company Account mein furan payment jama karwayein aur neeche receipt upload karein taake aapka account dobara Active ho sake.',
  hi: 'कंपनी खाते में तुरंत भुगतान जमा करें और नीचे रसीद अपलोड करें ताकि आपका खाता फिर से सक्रिय हो सके।',
  bn: 'অনুগ্রহ করে অবিলম্বে কোম্পানি অ্যাকাউন্টে পেমেন্ট জমা দিন এবং নিচে রসিদ আপলোড করুন যাতে আপনার অ্যাকাউন্ট পুনরায় সক্রিয় হয়।',
  tl: 'Magdeposito agad sa Company Account at i-upload ang resibo sa ibaba upang ma-reactivate ang iyong account.',
  ml: 'നിങ്ങളുടെ അക്കൗണ്ട് വീണ്ടും സജീവമാക്കാൻ ഉടൻ കമ്പനി അക്കൗണ്ടിൽ പണമടച്ച് താഴെ രസീത് അപ്‌ലോഡ് ചെയ്യുക.',
  ta: 'உங்கள் கணக்கு மீண்டும் செயல்பட உடனே நிறுவன கணக்கில் பணம் செலுத்தி கீழே ரசீதைப் பதிவேற்றவும்.',
  fa: 'لطفاً فوراً مبلغ را به حساب شرکت واریز کرده و رسید را در پایین بارگذاری کنید تا حساب شما دوباره فعال شود.',
  tr: 'Hesabınızın yeniden aktif olması için hemen Şirket Hesabına ödeme yapın ve makbuzu aşağıya yükleyin.',
  fr: 'Déposez immédiatement le paiement sur le compte de la société et importez le reçu ci-dessous pour réactiver votre compte.',
  es: 'Deposita el pago de inmediato en la Cuenta de la Empresa y sube el comprobante abajo para reactivar tu cuenta.',
  ru: 'Срочно внесите оплату на счёт компании и загрузите чек ниже, чтобы снова активировать аккаунт.',
  zh: '请立即将款项存入公司账户并在下方上传付款凭证，以便重新激活您的账号。',
};

const WITHIN_48H_REMINDER_BY_LANG: Record<LanguageCode, { duePrefix: string; withinPrefix: string; avoidSuffix: string }> = {
  en: { duePrefix: 'Company Payment Due:', withinPrefix: 'Deposit within 48h (', avoidSuffix: ') to avoid warning or block.' },
  ar: { duePrefix: 'مستحقات الشركة:', withinPrefix: 'أودع خلال 48 ساعة (', avoidSuffix: ') لتجنب التحذير أو الحظر.' },
  ur: { duePrefix: 'کمپنی کا واجب الادا:', withinPrefix: '48 گھنٹے میں جمع کروائیں (', avoidSuffix: ') تاکہ وارننگ یا بلاک سے بچ سکیں۔' },
  ur_roman: { duePrefix: 'Company Payment Due:', withinPrefix: '48 ghantay mein jama karwayein (', avoidSuffix: ') taake warning ya block na ho.' },
  hi: { duePrefix: 'कंपनी भुगतान बकाया:', withinPrefix: '48 घंटे के भीतर जमा करें (', avoidSuffix: ') ताकि चेतावनी या ब्लॉक से बचें।' },
  bn: { duePrefix: 'কোম্পানি বকেয়া:', withinPrefix: '৪৮ ঘণ্টার মধ্যে জমা দিন (', avoidSuffix: ') সতর্কতা বা ব্লক এড়াতে।' },
  tl: { duePrefix: 'Bayarin sa Kumpanya:', withinPrefix: 'Magdeposito sa loob ng 48h (', avoidSuffix: ') upang maiwasan ang babala o pag-block.' },
  ml: { duePrefix: 'കമ്പനി കുടിശ്ശിക:', withinPrefix: '48 മണിക്കൂറിനുള്ളിൽ അടയ്ക്കുക (', avoidSuffix: ') മുന്നറിയിപ്പ് ഒഴിവാക്കാൻ.' },
  ta: { duePrefix: 'நிறுவன நிலுவை:', withinPrefix: '48 மணி நேரத்திற்குள் செலுத்தவும் (', avoidSuffix: ') எச்சரிக்கையைத் தவிர்க்க.' },
  fa: { duePrefix: 'بدهی شرکت:', withinPrefix: 'ظرف ۴۸ ساعت واریز کنید (', avoidSuffix: ') تا از مسدودی جلوگیری شود.' },
  tr: { duePrefix: 'Şirket Ödeme Borcu:', withinPrefix: '48 saat içinde yatırın (', avoidSuffix: ') uyarı veya engelden kaçınmak için.' },
  fr: { duePrefix: 'Dû à l’entreprise :', withinPrefix: 'Déposez sous 48h (', avoidSuffix: ') pour éviter un blocage.' },
  es: { duePrefix: 'Pago pendiente:', withinPrefix: 'Deposita en 48h (', avoidSuffix: ') para evitar bloqueo.' },
  ru: { duePrefix: 'К оплате компании:', withinPrefix: 'Оплатите за 48ч (', avoidSuffix: '), чтобы избежать блокировки.' },
  zh: { duePrefix: '待缴公司款项：', withinPrefix: '请在 48 小时内付款（', avoidSuffix: '）以免被警告或封号。' },
};

interface PartnerSettlement48hWarningProps {
  summary: Partner48hDueSummary;
  theme?: 'light' | 'dark';
  formatMoney: (amt: number) => string;
  onOpenDeposit?: () => void;
  onSignOut?: () => void;
  onToast?: (msg: string) => void;
}

export const PartnerSettlement48hWarning: React.FC<PartnerSettlement48hWarningProps> = ({
  summary,
  theme = 'light',
  formatMoney,
  onOpenDeposit,
  onSignOut,
  onToast,
}) => {
  const { language } = useGlobalCurrency();
  const isRtl = isRtlLanguage(language);
  const isDark = theme === 'dark';
  const companyAccounts = useCompanyBankAccounts(summary.countryCode);
  const effectiveWindowHours = Math.max(1, Math.round(summary.windowHours || 48));
  const hasCustomHeadline =
    summary.activeWarningHeadline.trim() !== '' &&
    summary.activeWarningHeadline !== DEFAULT_SETTLEMENT_48H_POLICY.warningHeadline;
  const hasCustomMessage =
    summary.activeWarningMessage.trim() !== '' &&
    summary.activeWarningMessage !== DEFAULT_SETTLEMENT_48H_POLICY.warningMessage;
  const rawHeadline = hasCustomHeadline
    ? summary.activeWarningHeadline
    : WARNING_48H_HEADLINE_BY_LANG[language] ?? WARNING_48H_HEADLINE_BY_LANG.en;
  const rawBody = hasCustomMessage
    ? summary.activeWarningMessage
    : WARNING_48H_BODY_BY_LANG[language] ?? WARNING_48H_BODY_BY_LANG.en;
  const localizedHeadline =
    !hasCustomHeadline && effectiveWindowHours !== 48
      ? rawHeadline.replace(/\b48\b/g, String(effectiveWindowHours))
      : rawHeadline;
  const localizedBody =
    !hasCustomMessage && effectiveWindowHours !== 48
      ? rawBody.replace(/\b48\b/g, String(effectiveWindowHours))
      : rawBody;
  const localizedWithin = WITHIN_48H_REMINDER_BY_LANG[language] ?? WITHIN_48H_REMINDER_BY_LANG.en;
  const [modalOpen, setModalOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [proofAmount, setProofAmount] = useState(() =>
    summary.totalPendingDue > 0 ? String(summary.totalPendingDue) : ''
  );
  const [proofMethod, setProofMethod] = useState('Company Bank Transfer');
  const [proofNote, setProofNote] = useState('');
  const [proofPreview, setProofPreview] = useState('');
  const [captureSource, setCaptureSource] = useState<'camera' | 'gallery'>('gallery');
  const [uploading, setUploading] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const snoozedUntilMs = getSnoozedPopupUntilMs(summary.partnerId);
  const shouldAutoPopModal =
    !summary.isRestricted &&
    summary.totalPendingDue > 0 &&
    (summary.isOverdue48h || summary.hasManualWarning) &&
    summary.shouldShowWarningBanner &&
    Date.now() > snoozedUntilMs;

  useEffect(() => {
    if (shouldAutoPopModal) {
      setModalOpen(true);
    }
  }, [shouldAutoPopModal, summary.partnerId, summary.isOverdue48h, summary.hasManualWarning]);

  useEffect(() => {
    if (summary.totalPendingDue > 0) {
      setProofAmount(String(summary.totalPendingDue));
    }
  }, [summary.totalPendingDue]);

  const primaryCompanyAccount = useMemo(() => {
    return (
      companyAccounts.find((a) => !isGlobalBankAccount(a) && !isGlobalMobileAccount(a)) ||
      companyAccounts[0] ||
      null
    );
  }, [companyAccounts]);

  if (!summary.shouldShowWarningBanner || summary.totalPendingDue <= 0) {
    return null;
  }

  const handleCopyText = (id: string, val: string, label: string) => {
    if (!val) return;
    try {
      void navigator.clipboard?.writeText(val);
      setCopiedId(id);
      onToast?.(`${label} copied: ${val}`);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePickFile = async (file: File | undefined, source: 'camera' | 'gallery') => {
    if (!file) return;
    setSubmitError(null);
    setUploading(true);
    try {
      const compressed = await compressPaymentProofImage(file);
      setProofPreview(compressed);
      setCaptureSource(source);
    } catch {
      setSubmitError('Could not read payment screenshot. Please try another image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!proofPreview) {
      setSubmitError('Please attach your Company Bank / Mobile Pay payment receipt photo.');
      return;
    }
    const amt = Math.max(0, Number(proofAmount) || summary.totalPendingDue || 0);
    const taggedNote = [
      `48h Company Settlement (${summary.serviceLabel})`,
      `PartnerID:${summary.partnerId}`,
      proofNote.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    addPaymentProof({
      serviceId: summary.serviceKey,
      serviceLabel: `${summary.serviceLabel} · Partner 48h Settlement`,
      customerName: summary.shopName || summary.partnerName,
      customerPhone: summary.mobile || summary.whatsappNumber,
      countryCode: summary.countryCode,
      currencyCode: summary.currencyCode,
      amount: amt,
      paymentMethod: proofMethod,
      orderId: `48H-${summary.partnerId}`,
      referenceNote: taggedNote,
      photoDataUrl: proofPreview,
      captureSource,
    });

    setSubmitSuccess(
      'Payment receipt sent to Company Admin for review. Once verified, your dues and warning will be cleared.'
    );
    setProofPreview('');
    setProofNote('');
    onToast?.('Payment proof submitted to Company Admin!');
  };

  const handleOpenPayAction = () => {
    setSubmitSuccess(null);
    setSubmitError(null);
    setUploadOpen(true);
    setModalOpen(true);
  };

  const isUrgent = summary.isRestricted || summary.isOverdue48h || summary.hasManualWarning;
  const hasPendingDue = summary.totalPendingDue > 0;
  const formattedDue = formatMoney(summary.totalPendingDue);

  return (
    <>
      {/* 1. Sticky Top Partner Screen Warning / Lock Card */}
      <div className="max-w-4xl w-full mx-auto px-3 sm:px-4 pt-2.5">
        {summary.isRestricted ? (
          <div className="rounded-2xl bg-gradient-to-br from-rose-700 via-red-700 to-rose-900 text-white border-2 border-rose-300 shadow-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[26px] text-amber-300">
                    gpp_bad
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-black/30 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                    <span>
                      {summary.approvalStatus === 'blocked'
                        ? 'ACCOUNT BLOCKED BY COMPANY'
                        : 'ACCOUNT DISABLED / SUSPENDED'}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-black mt-1 leading-snug">
                    ⚠️ Your Partner Account Has Been{' '}
                    {summary.approvalStatus === 'blocked' ? 'Blocked' : 'Disabled'}
                  </h3>
                  <p className="text-xs text-rose-100 mt-1 leading-relaxed font-medium">
                    {summary.restrictReason || localizedBody}
                  </p>
                  <p className="text-[11px] text-amber-200 mt-1 font-bold">
                    {DEPOSIT_REACTIVATE_PROMPT_BY_LANG[language] ?? DEPOSIT_REACTIVATE_PROMPT_BY_LANG.en}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenDeposit && (
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-400 text-slate-950 hover:bg-amber-300 text-xs font-black cursor-pointer"
                  >
                    Company Bank
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[40px] px-3 rounded-xl bg-black/30 hover:bg-black/45 text-white text-xs font-bold cursor-pointer border border-white/20"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </div>

            {/* Yellow / Green Amount Boxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                className={`rounded-xl border-2 px-3.5 py-2.5 shadow-md flex items-center justify-between gap-3 ${
                  hasPendingDue
                    ? 'bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-400 border-yellow-100 text-slate-950'
                    : 'bg-gradient-to-br from-emerald-600 to-green-700 border-emerald-200 text-white'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-black uppercase tracking-wider ${
                      hasPendingDue ? 'text-slate-900' : 'text-white/85'
                    }`}
                  >
                    {hasPendingDue ? 'Pending Due' : 'Paid'}
                  </div>
                  <div
                    className={`text-lg sm:text-xl font-black tabular-nums whitespace-nowrap mt-0.5 ${
                      hasPendingDue ? 'text-slate-950' : 'text-white'
                    }`}
                  >
                    {formattedDue}
                  </div>
                </div>
                {summary.isOverdue48h ? (
                  <div className="px-2.5 py-1 rounded-lg bg-red-700 border border-red-900/30 text-white text-[10px] font-black tabular-nums whitespace-nowrap shrink-0 shadow-xs">
                    OVERDUE {format48hDurationShort(summary.hoursOverdue)} (&gt;{effectiveWindowHours}h)
                  </div>
                ) : (
                  <span
                    className={`material-symbols-outlined text-[24px] shrink-0 ${
                      hasPendingDue ? 'text-slate-900' : 'text-white/90'
                    }`}
                  >
                    {hasPendingDue ? 'account_balance_wallet' : 'check_circle'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleOpenPayAction}
                className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 hover:from-emerald-500 hover:to-green-600 border-2 border-emerald-200 px-3.5 py-2.5 shadow-md flex items-center justify-between gap-3 text-left text-white cursor-pointer transition-all"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-emerald-100">
                    {summary.pendingProofCount > 0 ? 'Payment Receipt Submitted' : 'Clear Due Now'}
                  </div>
                  <div className="text-sm sm:text-base font-black whitespace-nowrap mt-0.5">
                    Pay & Upload Receipt
                  </div>
                </div>
                <span className="material-symbols-outlined text-[22px] text-white shrink-0">
                  upload_file
                </span>
              </button>
            </div>

            {summary.pendingProofCount > 0 && (
              <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/50 px-3 py-2 text-[11px] font-bold text-emerald-100 flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-emerald-300">
                  hourglass_top
                </span>
                <span>
                  {summary.pendingProofCount} payment receipt(s) submitted and awaiting Company Admin verification.
                </span>
              </div>
            )}
          </div>
        ) : isUrgent ? (
          <div className="rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-orange-600 text-white border-2 border-amber-300 shadow-lg p-3.5 sm:p-4 space-y-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-[24px] text-amber-200 animate-pulse shrink-0 mt-0.5">
                warning
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-amber-100 leading-snug">
                  {localizedHeadline}
                </div>
                <p className="text-xs font-semibold text-white/95 mt-1 leading-relaxed">
                  {localizedBody}
                </p>
              </div>
            </div>

            {/* Yellow & Green Amount / Status Boxes (clean horizontal layout, never crushes on mobile) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Yellow Box when due > 0 (or Green Box when cleared / 0) */}
              <div
                className={`rounded-xl border-2 px-3.5 py-2.5 shadow-md flex items-center justify-between gap-3 ${
                  hasPendingDue
                    ? 'bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-400 border-yellow-100 text-slate-950'
                    : 'bg-gradient-to-br from-emerald-600 to-green-700 border-emerald-200 text-white'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-black uppercase tracking-wider ${
                      hasPendingDue ? 'text-slate-900' : 'text-white/90'
                    }`}
                  >
                    {hasPendingDue ? 'Pending Due' : 'Paid'}
                  </div>
                  <div
                    className={`text-lg sm:text-xl font-black tabular-nums whitespace-nowrap mt-0.5 ${
                      hasPendingDue ? 'text-slate-950' : 'text-white'
                    }`}
                  >
                    {formattedDue}
                  </div>
                </div>
                {summary.isOverdue48h ? (
                  <div className="px-2.5 py-1 rounded-lg bg-red-700 border border-red-900/30 text-white text-[10px] font-black tabular-nums whitespace-nowrap shrink-0 shadow-xs">
                    OVERDUE {format48hDurationShort(summary.hoursOverdue)} (&gt;{effectiveWindowHours}h)
                  </div>
                ) : (
                  <span
                    className={`material-symbols-outlined text-[24px] shrink-0 ${
                      hasPendingDue ? 'text-slate-900' : 'text-white/90'
                    }`}
                  >
                    {hasPendingDue ? 'payments' : 'verified'}
                  </span>
                )}
              </div>

              {/* Green Deposit / Receipt Box */}
              <button
                type="button"
                onClick={handleOpenPayAction}
                className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 hover:from-emerald-500 hover:to-green-600 border-2 border-emerald-200 px-3.5 py-2.5 shadow-md flex items-center justify-between gap-3 text-left text-white cursor-pointer transition-all"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-emerald-100">
                    {summary.pendingProofCount > 0 ? 'Payment Receipt Submitted' : 'Clear Due Now'}
                  </div>
                  <div className="text-sm sm:text-base font-black whitespace-nowrap mt-0.5">
                    Pay Company & Upload Receipt
                  </div>
                </div>
                <span className="material-symbols-outlined text-[22px] text-white shrink-0">
                  account_balance
                </span>
              </button>
            </div>

            {primaryCompanyAccount && (
              <div className="rounded-xl bg-black/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="font-bold text-amber-100 truncate">
                  Company Account:{' '}
                  <span className="text-white">
                    {primaryCompanyAccount.bankName || primaryCompanyAccount.mobilePayProvider || 'Company Bank'}
                  </span>{' '}
                  ·{' '}
                  <span className="font-mono text-white">
                    {primaryCompanyAccount.iban ||
                      primaryCompanyAccount.accountNumber ||
                      primaryCompanyAccount.mobilePayNumber ||
                      primaryCompanyAccount.paymentNumber ||
                      ''}
                  </span>
                </div>
                {(primaryCompanyAccount.iban ||
                  primaryCompanyAccount.accountNumber ||
                  primaryCompanyAccount.mobilePayNumber) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'banner-copy',
                        primaryCompanyAccount.iban ||
                          primaryCompanyAccount.accountNumber ||
                          primaryCompanyAccount.mobilePayNumber ||
                          '',
                        'Company Account'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-black cursor-pointer"
                  >
                    {copiedId === 'banner-copy' ? 'Copied ✓' : 'Copy Account'}
                  </button>
                )}
              </div>
            )}
            {summary.pendingProofCount > 0 && (
              <div className="text-[11px] font-bold text-emerald-100 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px]">task_alt</span>
                <span>
                  {summary.pendingProofCount} receipt(s) pending Company Admin approval.
                </span>
              </div>
            )}
          </div>
        ) : (
          <div
            className={`rounded-xl px-3.5 py-3 border space-y-2.5 text-xs ${
              isDark
                ? 'bg-amber-950/60 border-amber-500/60 text-amber-50'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <span className="material-symbols-outlined text-[19px] text-amber-600 shrink-0 mt-0.5">
                  campaign
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  {(hasCustomHeadline || summary.isGlobalAnnouncement) && (
                    <div
                      className={`text-[11px] font-black uppercase tracking-wide leading-snug ${
                        isDark ? 'text-amber-200' : 'text-amber-900'
                      }`}
                    >
                      {localizedHeadline}
                    </div>
                  )}
                  <div className="font-bold leading-relaxed whitespace-pre-line">
                    {hasCustomMessage || summary.isGlobalAnnouncement ? (
                      localizedBody
                    ) : (
                      <>
                        {localizedWithin.withinPrefix.replace('48', String(effectiveWindowHours))}
                        <span className="tabular-nums text-rose-600 font-black">
                          {translateUiText(
                            `${format48hDurationShort(summary.hoursRemaining)} left`,
                            language
                          )}
                        </span>
                        {localizedWithin.avoidSuffix}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black tabular-nums whitespace-nowrap shrink-0">
                <span className="material-symbols-outlined text-[14px]">schedule</span>
                <span>
                  {summary.hoursRemaining > 0
                    ? `${format48hDurationShort(summary.hoursRemaining)} left`
                    : `${effectiveWindowHours}h`}
                </span>
              </div>
            </div>

            {hasPendingDue ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-xl border-2 px-3 py-2 flex items-center justify-between gap-2 shadow-sm bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-400 border-yellow-500 text-slate-950">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-900">
                    Pending Due
                  </span>
                  <strong className="text-sm sm:text-base font-black tabular-nums whitespace-nowrap">
                    {formattedDue}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={handleOpenPayAction}
                  className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 hover:from-emerald-500 hover:to-green-600 border-2 border-emerald-300 text-white px-3 py-2 text-xs font-black cursor-pointer shadow-sm flex items-center justify-between gap-2"
                >
                  <span className="whitespace-nowrap">Deposit & Upload Proof</span>
                  <span className="material-symbols-outlined text-[18px] shrink-0">upload_file</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                    isDark
                      ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-500/40'
                      : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]">check_circle</span>
                  <span>No Pending Due</span>
                </span>
                {onOpenDeposit && (
                  <button
                    type="button"
                    onClick={handleOpenPayAction}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">account_balance</span>
                    <span>Company Accounts / Upload Proof</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Full Screen Popup Modal (Auto-shown on >48h overdue / manual warning OR when clicking Pay & Upload Receipt) */}
      {modalOpen && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white text-slate-900 shadow-2xl border-2 border-rose-500 overflow-hidden my-auto">
            <div className="bg-gradient-to-r from-rose-700 to-red-600 text-white px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-[24px] text-amber-200 animate-bounce shrink-0">
                  {summary.isRestricted ? 'gpp_bad' : 'warning'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-black uppercase tracking-wider text-amber-200">
                    {summary.isRestricted
                      ? summary.approvalStatus === 'blocked'
                        ? 'Account Blocked — Immediate Settlement Required'
                        : 'Account Disabled — Immediate Settlement Required'
                      : summary.isOverdue48h
                        ? `${effectiveWindowHours}-Hour Deadline Crossed (${format48hDurationShort(summary.hoursOverdue)} overdue)`
                        : 'Company Payment Warning'}
                  </div>
                  <h2 className="text-sm sm:text-base font-black truncate">
                    {summary.shopName || summary.partnerName} · {summary.serviceLabel}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!summary.isRestricted && (summary.isOverdue48h || summary.hasManualWarning)) {
                    snoozePartner48hPopupLocally(summary.partnerId, 20);
                  }
                  setModalOpen(false);
                }}
                aria-label="Close warning dialog"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-4 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {/* Yellow / Green Due Summary Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  className={`rounded-xl border-2 p-3 flex items-center justify-between gap-2 shadow-sm ${
                    hasPendingDue
                      ? 'bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-400 border-yellow-500 text-slate-950'
                      : 'bg-gradient-to-br from-emerald-600 to-green-700 border-emerald-300 text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-[10px] font-black uppercase tracking-wider ${
                        hasPendingDue ? 'text-slate-900' : 'text-white/90'
                      }`}
                    >
                      {hasPendingDue ? 'Pending Due' : 'Paid'}
                    </div>
                    <div className="text-xl font-black tabular-nums whitespace-nowrap mt-0.5">
                      {formattedDue}
                    </div>
                    {summary.unpaidOrderCount > 0 && (
                      <div
                        className={`text-[11px] font-semibold ${
                          hasPendingDue ? 'text-slate-900' : 'text-white/85'
                        }`}
                      >
                        Across {summary.unpaidOrderCount} unpaid order(s)
                      </div>
                    )}
                  </div>
                  {summary.isOverdue48h && (
                    <div className="px-2 py-1 rounded-lg bg-red-700 border border-red-900/30 text-white text-[10px] font-black text-right whitespace-nowrap shrink-0">
                      <div>{effectiveWindowHours}h EXCEEDED</div>
                      <div className="text-[10px] font-bold">
                        +{format48hDurationShort(summary.hoursOverdue)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 border-2 border-emerald-300 p-3 flex items-center justify-between gap-2 text-white shadow-sm">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-100">
                      {summary.pendingProofCount > 0
                        ? 'Payment Receipt Submitted'
                        : summary.isOverdue48h
                          ? 'Clear Due Now'
                          : 'Safe Window'}
                    </div>
                    <div className="text-sm font-black mt-0.5 whitespace-nowrap">
                      {summary.pendingProofCount > 0
                        ? `${summary.pendingProofCount} Receipt(s)`
                        : !summary.isOverdue48h && summary.hoursRemaining > 0
                          ? format48hDurationShort(summary.hoursRemaining)
                          : 'Upload Receipt'}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-100">
                      {summary.pendingProofCount > 0
                        ? 'Pending Approval'
                        : 'Company Account'}
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[24px] text-white shrink-0">
                    verified_user
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-950 font-semibold leading-relaxed">
                {summary.isRestricted
                  ? summary.restrictReason || localizedBody
                  : localizedBody}
              </div>

              {/* Company Bank / Mobile Accounts */}
              <div className="space-y-2">
                <div className="text-xs font-black text-slate-800 flex items-center justify-between">
                  <span>Company Deposit Accounts ({summary.countryCode})</span>
                  {onOpenDeposit && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        onOpenDeposit();
                      }}
                      className="text-[11px] font-black text-orange-600 hover:underline cursor-pointer"
                    >
                      Open Full Bank Drawer →
                    </button>
                  )}
                </div>
                {companyAccounts.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 font-medium">
                    Contact Smart Choice Company Support or upload your transfer receipt below.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {companyAccounts.slice(0, 3).map((acc) => {
                      const acctNum =
                        acc.iban ||
                        acc.accountNumber ||
                        acc.mobilePayNumber ||
                        acc.paymentNumber ||
                        '';
                      return (
                        <div
                          key={acc.id}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-slate-900 truncate">
                              {acc.bankName || acc.mobilePayProvider || acc.companyName || 'Company Account'}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {acc.accountTitle || acc.companyName}
                            </div>
                            {acctNum && (
                              <div className="font-mono text-[11px] font-bold text-slate-900 mt-0.5 select-all">
                                {acctNum}
                              </div>
                            )}
                          </div>
                          {acctNum && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(acc.id, acctNum, acc.bankName || 'Account')}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-black cursor-pointer shrink-0"
                            >
                              {copiedId === acc.id ? 'Copied ✓' : 'Copy'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Upload Payment Proof Toggle / Form */}
              {!uploadOpen ? (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[18px]">add_a_photo</span>
                  <span>Upload Payment Receipt Screenshot</span>
                </button>
              ) : (
                <form
                  onSubmit={handleSubmitProof}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2.5"
                >
                  <div className="text-xs font-black text-emerald-950">
                    Submit Company Payment Receipt
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                        Paid Amount ({summary.currencyCode})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={proofAmount}
                        onChange={(e) => setProofAmount(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                        Payment Method
                      </label>
                      <select
                        value={proofMethod}
                        onChange={(e) => setProofMethod(e.target.value)}
                        className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                      >
                        <option value="Company Bank Transfer">Bank Transfer</option>
                        <option value="Mobile Pay">Mobile Pay</option>
                        <option value="Cash at Office">Cash at Office</option>
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    placeholder="Transaction Ref / Bank Note (optional)"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />

                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handlePickFile(e.target.files?.[0], 'gallery')}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handlePickFile(e.target.files?.[0], 'camera')}
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={uploading}
                      className="flex-1 min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">photo_library</span>
                      <span>Gallery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={uploading}
                      className="flex-1 min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                      <span>Camera</span>
                    </button>
                  </div>

                  {proofPreview && (
                    <div className="rounded-lg overflow-hidden border border-emerald-300 bg-white p-1.5">
                      <img
                        src={proofPreview}
                        alt="Payment receipt preview"
                        className="w-full max-h-40 object-contain rounded"
                      />
                    </div>
                  )}

                  {submitError && (
                    <div className="text-[11px] font-bold text-rose-700">{submitError}</div>
                  )}
                  {submitSuccess && (
                    <div className="rounded-lg bg-emerald-700 text-white p-2 text-[11px] font-bold">
                      {submitSuccess}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={uploading}
                    className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer disabled:opacity-60"
                  >
                    {uploading ? 'Processing Image...' : 'Send Receipt to Company Admin'}
                  </button>
                </form>
              )}

              {!summary.isRestricted && (
                <button
                  type="button"
                  onClick={() => {
                    snoozePartner48hPopupLocally(summary.partnerId, 20);
                    setModalOpen(false);
                  }}
                  className="w-full min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Remind Me Later (20 min) — I Will Deposit Today
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
