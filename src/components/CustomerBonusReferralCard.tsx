import { useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  recordReferralActivityEvent,
  useAdminReferralAmounts,
} from '../utils/adminPanelStore';
import { AuthSession } from '../utils/authStorage';
import { creditSuperAppWalletAllowed } from '../utils/customerWalletLedger';
import {
  applyTaxiFriendReferralCode,
  useTaxiReferralUser,
} from '../utils/taxiAdminStore';
import { ReferralQrScannerPanel } from './ReferralQrScannerPanel';

interface CustomerBonusReferralCardProps {
  session?: AuthSession;
  customerName?: string;
  customerPhone?: string;
  serviceScope?: string;
  variant?: 'light' | 'dark';
  onWalletCredited?: (amount: number) => void;
  onNotify?: (message: string) => void;
}

export function CustomerBonusReferralCard({
  session,
  customerName,
  customerPhone,
  serviceScope,
  variant = 'light',
  onWalletCredited,
  onNotify,
}: CustomerBonusReferralCardProps) {
  const { formatPrice } = useGlobalCurrency();
  const { customerAmount, customerWelcomeAmount } = useAdminReferralAmounts();
  const resolvedName = customerName || session?.customer?.name || 'Smart Choice Member';
  const resolvedPhone = customerPhone || session?.customer?.mobile || '';

  const { profile } = useTaxiReferralUser({
    userId: session?.customer?.id,
    userName: resolvedName,
    userPhone: resolvedPhone,
  });

  const [friendCode, setFriendCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const isDark = variant === 'dark';

  const handleApplyFriendCode = () => {
    const res = applyTaxiFriendReferralCode({
      userKey: profile.userKey,
      friendCode,
    });
    setNotice(res.message);
    onNotify?.(res.message);
    if (res.ok) {
      const cleanFriendCode = friendCode.trim().toUpperCase();
      recordReferralActivityEvent({
        action: 'JOIN',
        senderReferralCode: cleanFriendCode,
        joinerId: session?.customer?.id || profile.userKey,
        joinerRole: 'customer',
        joinerName: resolvedName,
        joinerPhone: resolvedPhone,
        joinerEmail: session?.customer?.email,
        joinerCountryCode: session?.customer?.countryCode,
        joinerRewardAmount: customerWelcomeAmount,
        channel: 'Customer Referral Code',
      });
      // Also credit customer SuperApp wallet so bonus is immediately usable
      if (customerWelcomeAmount > 0) {
        creditSuperAppWalletAllowed({
          category: 'bonus',
          amount: customerWelcomeAmount,
          subtitle: `Referral Code Applied (${cleanFriendCode})`,
          serviceScope,
        });
        onWalletCredited?.(customerWelcomeAmount);
      }
      setFriendCode('');
    }
  };

  return (
    <section
      className={
        isDark
          ? 'rounded-2xl p-4 bg-[#171e37] border border-indigo-400/35 text-white shadow-md space-y-3'
          : 'rounded-2xl p-4 bg-white border border-indigo-200 text-slate-900 shadow-sm space-y-3'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className={`material-symbols-outlined text-[18px] ${
                isDark ? 'text-amber-300' : 'text-indigo-600'
              }`}
            >
              redeem
            </span>
            <h3 className="text-xs sm:text-sm font-extrabold">
              Customer Bonus &amp; Referral Only
            </h3>
          </div>
          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Customer account credits come only from Bonus &amp; Referrals (+
            {formatPrice(customerAmount)} per friend invite).
          </p>
        </div>
        <div className="text-right shrink-0">
          <span
            className={`text-[10px] font-bold uppercase block ${
              isDark ? 'text-amber-300' : 'text-indigo-600'
            }`}
          >
            Referral Bonus
          </span>
          <strong className="text-sm sm:text-base font-black tabular-nums">
            {formatPrice(profile.availableBonusAed)}
          </strong>
        </div>
      </div>

      <ReferralQrScannerPanel
        compact
        accountId={session?.customer?.id || profile.userKey}
        accountRole="customer"
        accountName={resolvedName}
        referralCode={profile.referralCode}
        rewardAmountLabel={formatPrice(customerAmount)}
        onScannedResult={(parsed) => {
          setFriendCode(parsed.code);
          if (!profile.referredByCode) {
            const res = applyTaxiFriendReferralCode({
              userKey: profile.userKey,
              friendCode: parsed.code,
            });
            setNotice(res.message);
            onNotify?.(res.message);
            if (res.ok) {
              recordReferralActivityEvent({
                action: 'JOIN',
                senderId: parsed.uid,
                senderRole:
                  parsed.role === 'partner'
                    ? 'partner'
                    : parsed.role === 'customer'
                      ? 'customer'
                      : undefined,
                senderReferralCode: parsed.code,
                joinerId: session?.customer?.id || profile.userKey,
                joinerRole: 'customer',
                joinerName: resolvedName,
                joinerPhone: resolvedPhone,
                joinerEmail: session?.customer?.email,
                joinerCountryCode: session?.customer?.countryCode,
                joinerRewardAmount: customerWelcomeAmount,
                channel: 'QR Scan Apply',
              });
              if (customerWelcomeAmount > 0) {
                creditSuperAppWalletAllowed({
                  category: 'bonus',
                  amount: customerWelcomeAmount,
                  subtitle: `QR Referral Applied (${parsed.code})`,
                  serviceScope,
                });
                onWalletCredited?.(customerWelcomeAmount);
              }
              setFriendCode('');
            }
          } else {
            const msg = `Scanned QR Code: ${parsed.code}`;
            setNotice(msg);
            onNotify?.(msg);
          }
        }}
        onNotify={(msg) => {
          setNotice(msg);
          onNotify?.(msg);
        }}
      />

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div
          className={
            isDark
              ? 'rounded-xl bg-white/5 border border-white/10 p-2'
              : 'rounded-xl bg-slate-50 border border-slate-200 p-2'
          }
        >
          <div className="text-xs sm:text-sm font-black tabular-nums">{profile.invitedCount}</div>
          <div className={`text-[10px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
            Invited
          </div>
        </div>
        <div
          className={
            isDark
              ? 'rounded-xl bg-white/5 border border-white/10 p-2'
              : 'rounded-xl bg-slate-50 border border-slate-200 p-2'
          }
        >
          <div
            className={`text-xs sm:text-sm font-black tabular-nums ${
              isDark ? 'text-emerald-300' : 'text-emerald-700'
            }`}
          >
            {formatPrice(profile.totalEarnedAed)}
          </div>
          <div className={`text-[10px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
            Bonus Earned
          </div>
        </div>
        <div
          className={
            isDark
              ? 'rounded-xl bg-white/5 border border-white/10 p-2'
              : 'rounded-xl bg-slate-50 border border-slate-200 p-2'
          }
        >
          <div className="text-xs sm:text-sm font-black tabular-nums">
            {formatPrice(profile.withdrawnAed)}
          </div>
          <div className={`text-[10px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
            Withdrawn
          </div>
        </div>
      </div>

      {/* Apply Friend Referral Code */}
      <div className={`pt-2 border-t space-y-1.5 ${isDark ? 'border-white/10' : 'border-slate-100'}`}>
        {profile.referredByCode ? (
          <div
            className={`text-xs font-bold flex items-center gap-1.5 ${
              isDark ? 'text-emerald-300' : 'text-emerald-700'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">verified</span>
            <span>Applied Friend Referral Code: {profile.referredByCode}</span>
          </div>
        ) : (
          <>
            <label className="block text-[11px] font-bold">
              Referral / Reference Code (Optional — skip if none)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={friendCode}
                onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
                placeholder="Enter code if received (optional)..."
                className={
                  isDark
                    ? 'flex-1 min-h-[36px] rounded-lg bg-black/30 border border-white/20 px-3 text-xs font-mono uppercase text-white placeholder-slate-400 focus:outline-none focus:border-amber-400'
                    : 'flex-1 min-h-[36px] rounded-lg bg-slate-50 border border-slate-300 px-3 text-xs font-mono uppercase text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500'
                }
              />
              <button
                type="button"
                onClick={handleApplyFriendCode}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#FF6B35] hover:bg-[#F77F00] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Apply
              </button>
            </div>
          </>
        )}

        {notice && (
          <p className={`text-[11px] font-bold ${isDark ? 'text-amber-300' : 'text-indigo-700'}`}>
            {notice}
          </p>
        )}
      </div>
    </section>
  );
}
