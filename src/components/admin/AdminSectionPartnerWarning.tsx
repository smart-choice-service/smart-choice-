import React, { useEffect, useState } from 'react';
import {
  DEFAULT_SETTLEMENT_48H_POLICY,
  format48hDurationShort,
  saveSettlement48hPolicyOnServer,
  useSettlement48hState,
} from '../../utils/partnerSettlement48h';

interface AdminSectionPartnerWarningProps {
  totalPartnersCount: number;
  onNotify: (msg: string) => void;
}

const PRESET_HOURS = [12, 24, 48, 72];
const EXAMPLE_SHORT_MESSAGE = 'Deposit within 48h to avoid warning or block.';

export const AdminSectionPartnerWarning: React.FC<AdminSectionPartnerWarningProps> = ({
  totalPartnersCount,
  onNotify,
}) => {
  const settlementState = useSettlement48hState();
  const policy = settlementState.policy;

  const [enabled, setEnabled] = useState<boolean>(Boolean(policy.autoWarnOnPartnerScreen));
  const [headline, setHeadline] = useState<string>(
    policy.warningHeadline || 'Partner Warning / Announcement'
  );
  const [message, setMessage] = useState<string>(
    policy.warningMessage || EXAMPLE_SHORT_MESSAGE
  );
  const [hoursInput, setHoursInput] = useState<string>(String(policy.windowHours || 48));
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEnabled(Boolean(policy.autoWarnOnPartnerScreen));
    setHeadline(policy.warningHeadline || 'Partner Warning / Announcement');
    setMessage(policy.warningMessage || EXAMPLE_SHORT_MESSAGE);
    setHoursInput(String(policy.windowHours || 48));
  }, [
    policy.autoWarnOnPartnerScreen,
    policy.warningHeadline,
    policy.warningMessage,
    policy.windowHours,
  ]);

  const parsedHours = Math.max(1, Math.min(720, Math.round(Number(hoursInput) || 48)));

  const handleToggleWarning = async () => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    setToggling(true);
    setFeedback(null);
    const trimmedMessage = message.trim() || EXAMPLE_SHORT_MESSAGE;
    const trimmedHeadline = headline.trim() || 'Partner Warning / Announcement';
    const res = await saveSettlement48hPolicyOnServer({
      autoWarnOnPartnerScreen: nextEnabled,
      windowHours: parsedHours,
      warningHeadline: trimmedHeadline,
      warningMessage: trimmedMessage,
    });
    setToggling(false);
    const text = nextEnabled
      ? `Warning turned ON — now visible to ALL Partners (${totalPartnersCount}).`
      : 'Warning turned OFF — now hidden from all Partners.';
    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.ok ? text : res.error || text });
    onNotify(res.ok ? text : res.error || text);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      setFeedback({ type: 'err', text: 'Please enter a warning message before saving.' });
      return;
    }
    const trimmedHeadline = headline.trim() || 'Partner Warning / Announcement';
    setSaving(true);
    setFeedback(null);
    const res = await saveSettlement48hPolicyOnServer({
      autoWarnOnPartnerScreen: enabled,
      windowHours: parsedHours,
      warningHeadline: trimmedHeadline,
      warningMessage: trimmedMessage,
    });
    setSaving(false);
    const text = res.ok
      ? enabled
        ? `Saved & applied live to ALL Partners (${parsedHours}h countdown, ON).`
        : `Saved (${parsedHours}h countdown). Warning is currently OFF (hidden from everyone).`
      : res.error || 'Saved locally (server offline).';
    setFeedback({ type: res.ok ? 'ok' : 'err', text });
    onNotify(text);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              enabled
                ? 'bg-amber-100 text-amber-700 border border-amber-300'
                : 'bg-slate-100 text-slate-500 border border-slate-200'
            }`}
          >
            <span className="material-symbols-outlined text-[24px]">
              {enabled ? 'campaign' : 'notifications_off'}
            </span>
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Partner Warning / Announcement Control
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Control the top warning banner shown inside Partner, Captain, and Delivery Rider screens across the entire app.
            </p>
          </div>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black border whitespace-nowrap shrink-0 self-start sm:self-center ${
            enabled
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : 'bg-slate-100 text-slate-700 border-slate-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}
          />
          <span>
            {enabled
              ? `ON — All ${totalPartnersCount} Partners`
              : 'OFF — Hidden from All Partners'}
          </span>
        </div>
      </div>

      {/* Controls Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-5"
      >
        {/* 1. Master ON / OFF Toggle */}
        <div
          className={`rounded-xl border-2 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
            enabled
              ? 'bg-amber-50/70 border-amber-300'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="text-sm font-black text-slate-900">
              WARNING ON / OFF (All Partner Apps)
            </div>
            <p className="text-xs text-slate-600">
              {enabled
                ? `ON: Shows ONLY when Company Due > 0 and unpaid time reaches ${parsedHours} Hours across all 8 apps (${totalPartnersCount} Partners). Due = 0 partners NEVER see warning.`
                : 'OFF: Hidden from ALL Partners across Eats, SPA, MART, Taxi, Drive, Marketplace, Home Services & Delivery Boy (even if due > 0).'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Show Warning to Partners"
            disabled={toggling || saving}
            onClick={() => void handleToggleWarning()}
            className={`relative inline-flex h-9 w-20 shrink-0 items-center rounded-full border-2 transition-colors cursor-pointer disabled:opacity-60 ${
              enabled
                ? 'bg-emerald-600 border-emerald-700'
                : 'bg-slate-300 border-slate-400'
            }`}
          >
            <span
              className={`inline-block h-7 w-7 transform rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-11' : 'translate-x-0.5'
              }`}
            />
            <span
              className={`absolute text-[10px] font-black uppercase text-white pointer-events-none ${
                enabled ? 'left-2.5' : 'right-2 text-slate-700'
              }`}
            >
              {enabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* 2. Warning Title / Headline */}
        <div className="space-y-1.5">
          <label
            htmlFor="partner-warning-headline"
            className="block text-xs font-black text-slate-800 uppercase tracking-wide"
          >
            Warning Title / Headline
          </label>
          <input
            id="partner-warning-headline"
            type="text"
            maxLength={160}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Partner Warning / Announcement"
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        {/* 3. Warning Message Text Box */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="partner-warning-message"
              className="block text-xs font-black text-slate-800 uppercase tracking-wide"
            >
              Warning Message Text
            </label>
            <span className="text-[11px] font-bold text-slate-500">
              {message.length}/800
            </span>
          </div>
          <textarea
            id="partner-warning-message"
            rows={4}
            maxLength={800}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={EXAMPLE_SHORT_MESSAGE}
            className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-[11px] font-bold text-slate-500">Quick fill:</span>
            <button
              type="button"
              onClick={() => setMessage(EXAMPLE_SHORT_MESSAGE)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              Short Deposit Reminder
            </button>
            <button
              type="button"
              onClick={() => setMessage(DEFAULT_SETTLEMENT_48H_POLICY.warningMessage)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              Default 48h Rule
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Whatever you type here is shown verbatim to Partners inside the warning banner.
          </p>
        </div>

        {/* 4. Hours / Countdown Input */}
        <div className="space-y-2">
          <label
            htmlFor="partner-warning-hours"
            className="block text-xs font-black text-slate-800 uppercase tracking-wide"
          >
            Hours / Countdown Input
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <input
                id="partner-warning-hours"
                type="number"
                min={1}
                max={720}
                value={hoursInput}
                onChange={(e) => setHoursInput(e.target.value)}
                className="w-28 h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm font-black text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <span className="text-xs font-black text-slate-700">hours</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHoursInput(String(h))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                    parsedHours === h
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Enter a number between 1 and 720 hours (e.g. 24, 48, 72). Partner warning shows only when Warning = ON, Company Due &gt; 0, and unpaid hours reach this time.
          </p>
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : 'bg-rose-50 text-rose-900 border-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Save Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-[11px] text-slate-500 font-medium">
            {policy.updatedAtIso && Date.parse(policy.updatedAtIso) > 86_400_000
              ? `Last updated: ${new Date(policy.updatedAtIso).toLocaleString()}`
              : 'Not updated yet'}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-black cursor-pointer disabled:opacity-60 inline-flex items-center gap-2 shadow-sm"
          >
            <span className="material-symbols-outlined text-[18px]">save</span>
            <span>{saving ? 'Saving...' : 'Save & Apply to All Partners'}</span>
          </button>
        </div>
      </form>

      {/* Live Preview */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
            Live Partner Preview
          </h3>
          <span className="text-[11px] font-bold text-slate-500">
            {enabled ? 'Visible to all Partners' : 'Hidden'}
          </span>
        </div>

        {enabled ? (
          <div className="rounded-xl px-3.5 py-3 border bg-amber-50 border-amber-300 text-amber-950 space-y-2 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <span className="material-symbols-outlined text-[19px] text-amber-600 shrink-0 mt-0.5">
                  campaign
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[11px] font-black uppercase tracking-wide text-amber-900 leading-snug">
                    {headline.trim() || 'Partner Warning / Announcement'}
                  </div>
                  <div className="font-bold leading-relaxed whitespace-pre-line">
                    {message.trim() || EXAMPLE_SHORT_MESSAGE}
                  </div>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black tabular-nums whitespace-nowrap shrink-0">
                <span className="material-symbols-outlined text-[14px]">schedule</span>
                <span>{format48hDurationShort(parsedHours)} left</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl px-4 py-5 border border-dashed border-slate-300 bg-slate-50 text-center text-xs font-bold text-slate-500">
            Warning is currently OFF — no Partner will see any warning banner.
          </div>
        )}
      </div>
    </div>
  );
};
