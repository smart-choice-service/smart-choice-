import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  compressGroupChatImage,
  ensureOrderGroupChatRoom,
  sendOrderGroupChatMessage,
  useOrderGroupChats,
  type OrderGroupChatMessage,
  type OrderGroupChatRole,
  type OrderGroupChatRoom,
} from '../utils/orderGroupChatStore';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../utils/microphonePermission';
import { OriginalVoiceBubble } from './OriginalVoiceBubble';
import { ResilientImage } from './ResilientImage';

export interface OrderGroupChatViewProps {
  viewerRole: 'customer' | 'partner' | 'delivery';
  viewerId?: string;
  viewerName: string;
  theme?: 'light' | 'dark';
  initialOrderId?: string | null;
  serviceFilter?: string | string[];
  partnerIdFilter?: string;
  partnerNameFilter?: string;
  riderIdFilter?: string;
  riderNameFilter?: string;
  customerNameFilter?: string;
  onToast?: (msg: string) => void;
  fallbackRooms?: Array<Partial<OrderGroupChatRoom> & { orderId: string }>;
  emptyTitle?: string;
  emptySubtitle?: string;
  inModal?: boolean;
  hasBottomNav?: boolean;
}

function isDeliveredStatus(status?: string): boolean {
  const low = String(status || '').toLowerCase();
  return low.includes('delivered') || low.includes('completed');
}

function isCancelledStatus(status?: string): boolean {
  return String(status || '').toLowerCase().includes('cancelled');
}

function getRoleBadgeMeta(role: OrderGroupChatRole, isDark: boolean) {
  switch (role) {
    case 'customer':
      return {
        label: 'Customer',
        badgeCls: isDark
          ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
          : 'bg-sky-100 text-sky-900 border-sky-200',
      };
    case 'partner':
      return {
        label: 'Partner',
        badgeCls: isDark
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
          : 'bg-emerald-100 text-emerald-900 border-emerald-200',
      };
    case 'delivery':
      return {
        label: 'Delivery Boy',
        badgeCls: isDark
          ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
          : 'bg-amber-100 text-amber-900 border-amber-300',
      };
    default:
      return {
        label: 'Support',
        badgeCls: isDark
          ? 'bg-purple-500/20 text-purple-300 border-purple-400/30'
          : 'bg-purple-100 text-purple-900 border-purple-200',
      };
  }
}

export const OrderGroupChatView: React.FC<OrderGroupChatViewProps> = ({
  viewerRole,
  viewerId,
  viewerName,
  theme = 'light',
  initialOrderId,
  serviceFilter,
  partnerIdFilter,
  partnerNameFilter,
  riderIdFilter,
  riderNameFilter,
  customerNameFilter,
  onToast,
  fallbackRooms = [],
  emptyTitle = 'No Order Group Chats Yet',
  emptySubtitle = 'Place or accept an order to start messaging in the 3-way Order Group Chat.',
  inModal = false,
  hasBottomNav,
}) => {
  const showBottomNavOffset = typeof hasBottomNav === 'boolean' ? hasBottomNav : !inModal;
  const { selectedCountry } = useGlobalCurrency();
  const { roomList, messagesByOrderId } = useOrderGroupChats();
  const isDark = theme === 'dark';

  // Ensure any caller-provided orders are present in the group chat store
  useEffect(() => {
    for (const r of fallbackRooms) {
      if (r?.orderId) {
        ensureOrderGroupChatRoom(r, { skipRemote: true });
      }
    }
  }, [fallbackRooms]);

  const filteredRooms = useMemo(() => {
    const svcSet = (() => {
      if (!serviceFilter) return null;
      const arr = Array.isArray(serviceFilter) ? serviceFilter : [serviceFilter];
      const cleaned = arr.map((s) => s.trim().toLowerCase()).filter(Boolean);
      return cleaned.length > 0 && !cleaned.includes('all') ? new Set(cleaned) : null;
    })();

    const pidLow = (partnerIdFilter || '').trim().toLowerCase();
    const pnameLow = (partnerNameFilter || '').trim().toLowerCase();
    const ridLow = (riderIdFilter || '').trim().toLowerCase();
    const rnameLow = (riderNameFilter || '').trim().toLowerCase();
    const cnameLow = (customerNameFilter || '').trim().toLowerCase();

    const mergedMap = new Map<string, OrderGroupChatRoom>();
    for (const r of roomList) {
      mergedMap.set(r.orderId, r);
    }

    const baseList = Array.from(mergedMap.values()).filter((r) => {
      if (svcSet && !svcSet.has((r.serviceId || '').toLowerCase())) return false;
      if (viewerRole === 'partner') {
        const matchPid = pidLow && (r.partnerId || '').toLowerCase() === pidLow;
        const matchPname =
          pnameLow &&
          ((r.partnerName || '').toLowerCase().includes(pnameLow) ||
            pnameLow.includes((r.partnerName || '').toLowerCase()));
        if (pidLow || pnameLow) {
          if (!matchPid && !matchPname) return false;
        }
      }
      if (viewerRole === 'delivery') {
        const matchRid = ridLow && (r.riderId || '').toLowerCase() === ridLow;
        const matchRname =
          rnameLow && (r.riderName || '').toLowerCase() === rnameLow;
        if (ridLow || rnameLow) {
          if (!matchRid && !matchRname) return false;
        }
      }
      if (viewerRole === 'customer' && cnameLow) {
        // Prefer customer's own orders, but if none match keep visible ones if single demo session
        const cName = (r.customerName || '').toLowerCase();
        if (cName && !cName.includes(cnameLow) && !cnameLow.includes(cName)) {
          // Keep if this order matches initialOrderId explicitly
          if (initialOrderId && r.orderId === initialOrderId) return true;
        }
      }
      return true;
    });

    const list =
      baseList.length > 0
        ? baseList
        : roomList.filter((r) => !svcSet || svcSet.has((r.serviceId || '').toLowerCase()));

    return list.sort((a, b) => {
      if (initialOrderId) {
        if (a.orderId === initialOrderId) return -1;
        if (b.orderId === initialOrderId) return 1;
      }
      return (
        Date.parse(b.updatedAtIso || b.createdAtIso || '') -
        Date.parse(a.updatedAtIso || a.createdAtIso || '')
      );
    });
  }, [
    roomList,
    serviceFilter,
    viewerRole,
    partnerIdFilter,
    partnerNameFilter,
    riderIdFilter,
    riderNameFilter,
    customerNameFilter,
    initialOrderId,
  ]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(() => initialOrderId || '');
  const [mobileThreadOpen, setMobileThreadOpen] = useState<boolean>(Boolean(initialOrderId));
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (initialOrderId) {
      setSelectedOrderId(initialOrderId);
      setMobileThreadOpen(true);
    }
  }, [initialOrderId]);

  const activeRoom = useMemo(() => {
    if (selectedOrderId) {
      const exact = filteredRooms.find((r) => r.orderId === selectedOrderId);
      if (exact) return exact;
    }
    return filteredRooms[0] || null;
  }, [filteredRooms, selectedOrderId]);

  const visibleThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredRooms;
    return filteredRooms.filter((r) =>
      `${r.orderId} ${r.customerName} ${r.partnerName || ''} ${r.riderName || ''} ${r.orderSummary || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [filteredRooms, searchQuery]);

  const activeMessages = useMemo(() => {
    if (!activeRoom) return [];
    return messagesByOrderId[activeRoom.orderId] || [];
  }, [activeRoom, messagesByOrderId]);

  const [draftText, setDraftText] = useState('');
  const [locLoading, setLocLoading] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);
  const [playingTextId, setPlayingTextId] = useState<string | null>(null);

  // Voice Recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micRequesting, setMicRequesting] = useState(false);
  const [micErrorModal, setMicErrorModal] = useState<string | null>(null);
  const [recordedVoiceDraft, setRecordedVoiceDraft] = useState<{
    audioUrl: string;
    durationSec: number;
  } | null>(null);
  const [showPhotoPickerMenu, setShowPhotoPickerMenu] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);
  const voiceHoldActiveRef = useRef<boolean>(false);
  const voiceHoldStartMsRef = useRef<number>(0);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeRoom?.orderId]);

  // Track mobile soft keyboard via VisualViewport so the Chat Input Bar stays above the keyboard
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateKeyboardInset = () => {
      const vv = window.visualViewport;
      if (!vv) {
        setKeyboardInset(0);
        return;
      }
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardInset(inset > 80 ? inset : 0);
    };
    updateKeyboardInset();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateKeyboardInset);
    vv?.addEventListener('scroll', updateKeyboardInset);
    window.addEventListener('resize', updateKeyboardInset);
    return () => {
      vv?.removeEventListener('resize', updateKeyboardInset);
      vv?.removeEventListener('scroll', updateKeyboardInset);
      window.removeEventListener('resize', updateKeyboardInset);
    };
  }, []);

  const notify = (msg: string) => {
    if (onToast) onToast(msg);
  };

  const stopMicStream = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMicStream();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handlePlayTextMsg = (msg: OrderGroupChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playingTextId === msg.id) {
      window.speechSynthesis.cancel();
      setPlayingTextId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.text);
    utter.onend = () => setPlayingTextId(null);
    utter.onerror = () => setPlayingTextId(null);
    setPlayingTextId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const handleSendText = (textOverride?: string) => {
    if (!activeRoom) return;
    const text = (textOverride ?? draftText).trim();
    if (!text) return;
    sendOrderGroupChatMessage({
      orderId: activeRoom.orderId,
      senderRole: viewerRole,
      senderId: viewerId,
      senderName: viewerName,
      msgType: 'text',
      text,
      roomMeta: activeRoom,
    });
    if (!textOverride) setDraftText('');
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'Camera' | 'Gallery'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeRoom) return;
    try {
      const dataUrl = await compressGroupChatImage(file, 960);
      sendOrderGroupChatMessage({
        orderId: activeRoom.orderId,
        senderRole: viewerRole,
        senderId: viewerId,
        senderName: viewerName,
        msgType: 'image',
        text: `${source} photo shared in group`,
        mediaData: dataUrl,
        roomMeta: activeRoom,
      });
      notify(`${source} photo sent to Order #${activeRoom.orderId} group.`);
    } catch {
      notify('Could not process selected photo.');
    }
  };

  const handleSendLocation = () => {
    if (!activeRoom) return;
    setLocLoading(true);
    const cc = (activeRoom.countryCode || selectedCountry.code || 'AE').toUpperCase();
    const fallback =
      cc === 'PK'
        ? { lat: 33.68442, lng: 73.047885 }
        : cc === 'IN'
          ? { lat: 28.613939, lng: 77.209021 }
          : { lat: 25.204849, lng: 55.270783 };

    const pushLoc = (lat: number, lng: number, note: string) => {
      sendOrderGroupChatMessage({
        orderId: activeRoom.orderId,
        senderRole: viewerRole,
        senderId: viewerId,
        senderName: viewerName,
        msgType: 'location',
        text: `Live Location Shared (${note})`,
        lat,
        lng,
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        roomMeta: activeRoom,
      });
      setLocLoading(false);
      notify(`Location pin shared in Order #${activeRoom.orderId} group.`);
    };

    if (!navigator.geolocation) {
      pushLoc(fallback.lat, fallback.lng, selectedCountry.name);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => pushLoc(pos.coords.latitude, pos.coords.longitude, 'Live GPS Pin'),
      () => pushLoc(fallback.lat, fallback.lng, selectedCountry.name),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleStartVoice = async () => {
    if (!activeRoom) return;
    if (isRecordingRef.current) {
      handleStopVoice('send');
      return;
    }
    if (micRequesting) return;

    setRecordedVoiceDraft(null);
    setMicErrorModal(null);
    stopMicStream();
    audioChunksRef.current = [];
    setMicRequesting(true);
    const perm = await requestMicrophoneAccess();
    setMicRequesting(false);

    if (!perm.ok || !perm.stream) {
      setMicErrorModal(
        perm.message || 'Microphone access blocked. Allow microphone permission to send voice notes.'
      );
      return;
    }

    const stream = perm.stream;
    micStreamRef.current = stream;
    const mime = pickSupportedAudioMimeType();
    let rec: MediaRecorder;
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      rec = new MediaRecorder(stream);
    }
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
    };
    mediaRecorderRef.current = rec;
    try {
      rec.start(250);
    } catch {
      rec.start();
    }

    isRecordingRef.current = true;
    recordStartMsRef.current = Date.now();
    setRecordSeconds(0);
    setIsRecording(true);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds(Math.max(0, Math.floor((Date.now() - recordStartMsRef.current) / 1000)));
    }, 250);
  };

  const handleStopVoice = (mode: 'send' | 'stopOnly' | 'delete') => {
    if (!activeRoom) return;
    if (mode === 'send' && !isRecordingRef.current && recordedVoiceDraft) {
      const { audioUrl, durationSec } = recordedVoiceDraft;
      setRecordedVoiceDraft(null);
      sendOrderGroupChatMessage({
        orderId: activeRoom.orderId,
        senderRole: viewerRole,
        senderId: viewerId,
        senderName: viewerName,
        msgType: 'voice',
        text: `Voice note (${durationSec}s)`,
        mediaData: audioUrl,
        durationSec,
        roomMeta: activeRoom,
      });
      notify(`Voice note (${durationSec}s) sent.`);
      return;
    }

    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const duration = Math.max(
      1,
      recordStartMsRef.current > 0 ? Math.round((Date.now() - recordStartMsRef.current) / 1000) : 1
    );
    isRecordingRef.current = false;
    setIsRecording(false);
    setRecordSeconds(0);

    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    if (mode === 'delete') {
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      audioChunksRef.current = [];
      stopMicStream();
      setRecordedVoiceDraft(null);
      return;
    }

    const finalize = () => {
      stopMicStream();
      const mime = rec?.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: mime });
      audioChunksRef.current = [];
      if (blob.size === 0) {
        notify('No audio captured. Please speak closer to the mic.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        if (mode === 'stopOnly') {
          setRecordedVoiceDraft({ audioUrl: dataUrl, durationSec: duration });
        } else {
          sendOrderGroupChatMessage({
            orderId: activeRoom.orderId,
            senderRole: viewerRole,
            senderId: viewerId,
            senderName: viewerName,
            msgType: 'voice',
            text: `Voice note (${duration}s)`,
            mediaData: dataUrl,
            durationSec: duration,
            roomMeta: activeRoom,
          });
          notify(`Voice note (${duration}s) sent.`);
        }
      };
      reader.readAsDataURL(blob);
    };

    if (rec && rec.state !== 'inactive') {
      let done = false;
      const runOnce = () => {
        if (done) return;
        done = true;
        finalize();
      };
      const safety = window.setTimeout(runOnce, 1200);
      rec.onstop = () => {
        window.clearTimeout(safety);
        runOnce();
      };
      try {
        rec.stop();
      } catch {
        window.clearTimeout(safety);
        runOnce();
      }
    } else {
      finalize();
    }
  };

  const handleVoicePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!activeRoom) return;
    if (isRecordingRef.current) {
      handleStopVoice('send');
      return;
    }
    voiceHoldActiveRef.current = true;
    voiceHoldStartMsRef.current = Date.now();
    void handleStartVoice();
  };

  useEffect(() => {
    const finishHoldIfNeeded = () => {
      if (!voiceHoldActiveRef.current) return;
      voiceHoldActiveRef.current = false;
      const heldMs = Date.now() - voiceHoldStartMsRef.current;
      if (isRecordingRef.current && heldMs >= 450) {
        handleStopVoice('send');
      }
    };
    window.addEventListener('pointerup', finishHoldIfNeeded);
    window.addEventListener('pointercancel', finishHoldIfNeeded);
    return () => {
      window.removeEventListener('pointerup', finishHoldIfNeeded);
      window.removeEventListener('pointercancel', finishHoldIfNeeded);
    };
  });

  const quickReplies =
    viewerRole === 'delivery'
      ? [
          'Picked up order, on the way!',
          'Reached restaurant, waiting for order.',
          'I am outside the customer location.',
          'Please share exact location pin.',
        ]
      : viewerRole === 'partner'
        ? [
            'Order is being prepared fresh!',
            'Order packed & ready for Rider pickup.',
            'Rider has picked up your order.',
            'Thank you! Please rate us after delivery.',
          ]
        : [
            'Please share order update.',
            'Sending my live GPS location pin.',
            'How much time for delivery?',
            'Order received — need help / rating.',
          ];

  const cardCls = isDark
    ? 'bg-[#09122b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const subtleCls = isDark
    ? 'bg-slate-900/70 border-slate-800 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-800';
  const mutedTextCls = isDark ? 'text-slate-400' : 'text-slate-500';
  const feedBgCls = isDark ? 'bg-[#060d20]' : 'bg-[#F1F5F9]';

  if (filteredRooms.length === 0) {
    return (
      <div className={`rounded-2xl border p-8 text-center space-y-2 ${cardCls}`}>
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FF6B35]/15 text-[#FF6B35] flex items-center justify-center">
          <span className="material-symbols-outlined text-[28px]">groups</span>
        </div>
        <h3 className="text-sm font-black">{emptyTitle}</h3>
        <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>{emptySubtitle}</p>
      </div>
    );
  }

  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-3 gap-3 ${
        inModal ? 'h-full min-h-0 flex-1' : ''
      }`}
    >
      {/* LEFT: Order Group List */}
      <div
        className={`rounded-2xl border p-3 space-y-2.5 ${cardCls} ${
          mobileThreadOpen ? 'hidden md:block' : 'block'
        } ${inModal ? 'min-h-0 overflow-y-auto' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#FF6B35]">groups</span>
              <span>Order Group Chats ({filteredRooms.length})</span>
            </div>
            <div className={`text-[10px] ${mutedTextCls}`}>
              Customer + Partner + Delivery Boy
            </div>
          </div>
          <span className={`text-[10px] font-bold md:hidden ${mutedTextCls}`}>Tap to open</span>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search Order ID or name..."
          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-400'
              : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
          }`}
        />

        <div className="space-y-1.5 max-h-[62vh] md:max-h-[480px] overflow-y-auto pr-0.5">
          {visibleThreads.map((room) => {
            const active = activeRoom?.orderId === room.orderId;
            const msgs = messagesByOrderId[room.orderId] || [];
            const lastMsg = msgs[msgs.length - 1];
            const delivered = isDeliveredStatus(room.orderStatus);
            const cancelled = isCancelledStatus(room.orderStatus);
            return (
              <button
                key={room.orderId}
                type="button"
                onClick={() => {
                  setSelectedOrderId(room.orderId);
                  setMobileThreadOpen(true);
                }}
                className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                  active
                    ? 'bg-[#FF6B35] border-[#FF6B35] text-white shadow-sm'
                    : `${subtleCls} hover:border-[#FF6B35]/60`
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-black font-mono truncate">
                    Order #{room.orderId}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                      active
                        ? 'bg-white/20 text-white'
                        : delivered
                          ? 'bg-emerald-100 text-emerald-800'
                          : cancelled
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {delivered ? 'Delivered · Open' : room.orderStatus || 'Active'}
                  </span>
                </div>
                <div
                  className={`text-[10px] font-bold truncate ${
                    active ? 'text-orange-50' : mutedTextCls
                  }`}
                >
                  {room.customerName} · {room.partnerName || 'Partner'} ·{' '}
                  {room.riderName || 'Waiting Rider'}
                </div>
                <div
                  className={`text-[11px] truncate ${
                    active ? 'text-white/90' : isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {lastMsg
                    ? `${lastMsg.senderName}: ${lastMsg.text}`
                    : room.orderSummary || 'Tap to message in 3-way group'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Active 3-Way Group Chat Room */}
      <div
        className={`md:col-span-2 rounded-2xl border flex-col overflow-hidden ${cardCls} ${
          mobileThreadOpen ? 'flex' : 'hidden md:flex'
        } ${
          inModal
            ? 'h-full min-h-[320px] flex-1'
            : 'min-h-[360px] md:h-[calc(100dvh-220px)] md:min-h-[420px] md:max-h-[620px]'
        }`}
      >
        {activeRoom && (
          <>
            {/* RULE 2 HEADER: Order ID + ALL 3 Participant Names */}
            <div
              className={`px-3.5 py-3 border-b space-y-2 shrink-0 ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileThreadOpen(false)}
                    className={`md:hidden px-2.5 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 ${subtleCls}`}
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                    <span>Orders</span>
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black font-mono">
                        Order #{activeRoom.orderId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isDeliveredStatus(activeRoom.orderStatus)
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {activeRoom.orderStatus || 'Active'}
                      </span>
                    </div>
                    {activeRoom.orderSummary && (
                      <div className={`text-[11px] truncate ${mutedTextCls}`}>
                        {activeRoom.orderSummary}
                      </div>
                    )}
                  </div>
                </div>
                <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 text-[10px] font-black shrink-0">
                  3-Way Group Open
                </span>
              </div>

              {/* 3 Participant Badges: Customer | Partner | Delivery Boy (compact 3-col on mobile) */}
              <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:text-[11px]">
                <div
                  className={`rounded-lg border px-2 py-1 flex items-center gap-1 min-w-0 ${
                    isDark ? 'bg-sky-500/10 border-sky-500/30' : 'bg-sky-50 border-sky-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] text-sky-600 shrink-0 hidden sm:inline">
                    person
                  </span>
                  <div className="min-w-0">
                    <div className="text-[8px] sm:text-[9px] font-black uppercase text-sky-600">
                      Customer
                    </div>
                    <div className="font-extrabold truncate">{activeRoom.customerName}</div>
                  </div>
                </div>
                <div
                  className={`rounded-lg border px-2 py-1 flex items-center gap-1 min-w-0 ${
                    isDark
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] text-emerald-600 shrink-0 hidden sm:inline">
                    storefront
                  </span>
                  <div className="min-w-0">
                    <div className="text-[8px] sm:text-[9px] font-black uppercase text-emerald-600">
                      Partner
                    </div>
                    <div className="font-extrabold truncate">
                      {activeRoom.partnerName || 'Assigned Partner'}
                    </div>
                  </div>
                </div>
                <div
                  className={`rounded-lg border px-2 py-1 flex items-center gap-1 min-w-0 ${
                    isDark ? 'bg-amber-500/10 border-amber-500/30' : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] text-amber-600 shrink-0 hidden sm:inline">
                    two_wheeler
                  </span>
                  <div className="min-w-0">
                    <div className="text-[8px] sm:text-[9px] font-black uppercase text-amber-600">
                      Delivery Boy
                    </div>
                    <div className="font-extrabold truncate">
                      {activeRoom.riderName || 'Waiting Rider'}
                    </div>
                  </div>
                </div>
              </div>

              {isDeliveredStatus(activeRoom.orderStatus) && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px]">verified</span>
                  <span>
                    Order Delivered — Group chat stays open for ratings, feedback, or support.
                  </span>
                </div>
              )}
            </div>

            {/* MESSAGE FEED (All 3 roles see every message) */}
            <div className={`flex-1 p-3.5 space-y-2.5 overflow-y-auto ${feedBgCls}`}>
              {activeMessages.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center space-y-1.5 px-4">
                  <span className="material-symbols-outlined text-[32px] text-[#FF6B35]">
                    forum
                  </span>
                  <div className="text-xs font-extrabold">
                    Order #{activeRoom.orderId} Group Chat Ready
                  </div>
                  <div className={`text-[11px] max-w-sm ${mutedTextCls}`}>
                    Customer ({activeRoom.customerName}), Partner (
                    {activeRoom.partnerName || 'Store'}), and Delivery Boy (
                    {activeRoom.riderName || 'Rider'}) can send text, voice notes, photos, and live
                    location here.
                  </div>
                </div>
              ) : (
                activeMessages.map((m) => {
                  const isMine = m.senderRole === viewerRole;
                  const roleMeta = getRoleBadgeMeta(m.senderRole, isDark);
                  const isVoice = m.msgType === 'voice' || (m.durationSec ?? 0) > 0;

                  if (isVoice) {
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold">
                          <span className={`px-1.5 py-0.5 rounded border ${roleMeta.badgeCls}`}>
                            {roleMeta.label}
                          </span>
                          <span>{m.senderName}</span>
                        </div>
                        <OriginalVoiceBubble
                          msgId={m.id}
                          senderLabel={`${roleMeta.label}: ${m.senderName}`}
                          audioUrl={m.mediaData || undefined}
                          durationSec={m.durationSec || 1}
                          time={m.time}
                          isMine={isMine}
                          isActive={activeVoiceId === m.id}
                          onRequestPlay={(id) => setActiveVoiceId(id)}
                          onRequestPause={(id) =>
                            setActiveVoiceId((curr) => (curr === id ? null : curr))
                          }
                        />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 shadow-2xs ${
                          isMine
                            ? 'bg-[#FF6B35] text-white rounded-br-sm'
                            : isDark
                              ? 'bg-slate-800 border border-slate-700 text-slate-100 rounded-bl-sm'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              isMine ? 'bg-white/20 text-white border-white/30' : roleMeta.badgeCls
                            }`}
                          >
                            {roleMeta.label}
                          </span>
                          <span className={isMine ? 'text-white' : ''}>{m.senderName}</span>
                        </div>

                        {m.msgType === 'image' && m.mediaData && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoUrl(m.mediaData || null)}
                            className="block w-48 aspect-[4/3] rounded-xl overflow-hidden bg-black/10 border border-black/10 cursor-pointer"
                          >
                            <ResilientImage
                              src={m.mediaData}
                              alt="Shared group photo"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}

                        {m.msgType === 'location' &&
                          typeof m.lat === 'number' &&
                          typeof m.lng === 'number' && (
                            <div className="rounded-xl bg-[#0F172A] text-white p-2.5 space-y-1.5 border border-white/15">
                              <div className="flex items-center gap-1 text-[11px] font-bold text-[#FBBF24]">
                                <span className="material-symbols-outlined text-[15px]">
                                  location_on
                                </span>
                                <span>Live GPS Pin</span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-300 tabular-nums">
                                {m.address || `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`}
                              </div>
                              <a
                                href={`https://maps.google.com/?q=${m.lat},${m.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#0F172A] text-[10px] font-extrabold"
                              >
                                <span className="material-symbols-outlined text-[13px] text-[#FF6B35]">
                                  map
                                </span>
                                <span>Open in Google Maps</span>
                              </a>
                            </div>
                          )}

                        <p className="leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handlePlayTextMsg(m)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                              isMine
                                ? 'bg-white/20 hover:bg-white/30 text-white'
                                : isDark
                                  ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[12px]">
                              {playingTextId === m.id ? 'stop' : 'play_arrow'}
                            </span>
                            <span>{playingTextId === m.id ? 'Stop' : 'Play'}</span>
                          </button>
                          <span className="text-[10px] opacity-75">{m.time}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={feedEndRef} className={!inModal ? 'h-4 md:h-0 scroll-mb-44' : 'scroll-mb-24'} />
            </div>

            {/* Quick Replies */}
            <div
              className={`px-3 py-1.5 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 ${
                isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-100 bg-white'
              } ${!inModal ? 'mb-[72px] md:mb-0' : ''}`}
            >
              {quickReplies.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendText(q)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:border-[#FF6B35]'
                      : 'bg-orange-50 border-orange-200 text-[#ea580c] hover:bg-orange-100'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Hidden File Inputs for Camera & Gallery */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                setShowPhotoPickerMenu(false);
                void handlePhotoUpload(e, 'Camera');
              }}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                setShowPhotoPickerMenu(false);
                void handlePhotoUpload(e, 'Gallery');
              }}
              className="hidden"
            />

            {/* UNIFIED ALWAYS-VISIBLE CHAT INPUT BAR (Never hidden on DELIVERED or OPEN; floats above Bottom Nav on mobile & lifts above keyboard) */}
            <div
              style={
                !inModal
                  ? {
                      bottom:
                        keyboardInset > 0
                          ? `${keyboardInset}px`
                          : showBottomNavOffset
                            ? 'calc(64px + env(safe-area-inset-bottom, 0px))'
                            : '0px',
                    }
                  : keyboardInset > 0
                    ? { paddingBottom: `${keyboardInset}px` }
                    : undefined
              }
              className={`${
                inModal
                  ? 'sticky bottom-0 z-20 shrink-0'
                  : 'fixed left-0 right-0 z-[45] md:static md:z-auto shrink-0'
              } border-t backdrop-blur-md transition-[bottom] duration-150 ${
                isDark
                  ? 'border-slate-700 bg-[#09122b]/95 shadow-[0_-6px_24px_rgba(0,0,0,0.45)] md:shadow-none'
                  : 'border-slate-200 bg-white/95 shadow-[0_-6px_24px_rgba(15,23,42,0.12)] md:shadow-none'
              }`}
            >
              <div className="max-w-4xl mx-auto relative">
                {/* Camera / Gallery Picker Popover */}
                {showPhotoPickerMenu && (
                  <div
                    className={`absolute bottom-full left-2 mb-2 rounded-2xl border p-2 shadow-2xl flex items-center gap-2 z-50 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhotoPickerMenu(false);
                        cameraInputRef.current?.click();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FF6B35] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                      <span>Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhotoPickerMenu(false);
                        galleryInputRef.current?.click();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">photo_library</span>
                      <span>Gallery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPhotoPickerMenu(false)}
                      aria-label="Close photo menu"
                      className="w-9 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                )}

                {/* Active Voice Recording / Voice Draft Strip */}
                {(isRecording || recordedVoiceDraft) && (
                  <div className="px-3 py-2 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleStopVoice('delete')}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                    <span className="font-mono font-bold text-rose-700 flex items-center gap-1.5">
                      {isRecording && (
                        <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                      )}
                      {isRecording
                        ? `Recording ${formatTimerMMSS(recordSeconds)} (Release to send)`
                        : `Voice ready (${recordedVoiceDraft?.durationSec || 1}s)`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isRecording && (
                        <button
                          type="button"
                          onClick={() => handleStopVoice('stopOnly')}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Stop
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStopVoice('send')}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-black cursor-pointer"
                      >
                        Send Voice
                      </button>
                    </div>
                  </div>
                )}

                {/* Main 1-Row Chat Input Bar: Camera/Gallery | Location | Type a message... | Voice (Hold) | Big Green Send */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isRecording || recordedVoiceDraft) {
                      handleStopVoice('send');
                    } else {
                      handleSendText();
                    }
                  }}
                  className="px-2 sm:px-3 py-2 flex items-center gap-1.5"
                >
                  {/* 1. Camera / Gallery Button */}
                  <button
                    type="button"
                    onClick={() => setShowPhotoPickerMenu((v) => !v)}
                    title="Camera or Gallery Photo"
                    aria-label="Camera or Gallery Photo"
                    className={`w-10 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      showPhotoPickerMenu
                        ? 'bg-[#FF6B35] border-[#FF6B35] text-white'
                        : isDark
                          ? 'bg-slate-800 border-slate-700 text-orange-400 hover:border-[#FF6B35]'
                          : 'bg-slate-100 border-slate-200 text-[#FF6B35] hover:bg-orange-50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                  </button>

                  {/* 2. Live Location Button */}
                  <button
                    type="button"
                    onClick={handleSendLocation}
                    disabled={locLoading}
                    title="Send Live Location"
                    aria-label="Send Live Location"
                    className={`w-10 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60 transition-colors ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:border-emerald-500'
                        : 'bg-slate-100 border-slate-200 text-emerald-600 hover:bg-emerald-50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {locLoading ? 'my_location' : 'location_on'}
                    </span>
                  </button>

                  {/* 3. Type Message Box */}
                  <input
                    ref={textInputRef}
                    type="text"
                    value={draftText}
                    onFocus={() => {
                      setShowPhotoPickerMenu(false);
                      window.setTimeout(() => {
                        feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                      }, 180);
                      window.setTimeout(() => {
                        feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                      }, 400);
                    }}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Type a message..."
                    className={`flex-1 min-w-0 min-h-[44px] rounded-xl border px-3 py-2 text-xs sm:text-sm outline-none ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-400 focus:border-emerald-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500 focus:border-emerald-500'
                    }`}
                  />

                  {/* 4. Voice Message Button (Press & Hold to Record) */}
                  <button
                    type="button"
                    onPointerDown={handleVoicePointerDown}
                    onContextMenu={(e) => e.preventDefault()}
                    title="Hold to record voice message"
                    aria-label="Hold to record voice message"
                    className={`w-10 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer select-none touch-none transition-colors ${
                      isRecording
                        ? 'bg-rose-600 border-rose-600 text-white animate-pulse scale-105'
                        : isDark
                          ? 'bg-slate-800 border-slate-700 text-rose-400 hover:border-rose-500'
                          : 'bg-slate-100 border-slate-200 text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">mic</span>
                  </button>

                  {/* 5. Big Green Send Button */}
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1 shadow-md shadow-emerald-600/30 cursor-pointer shrink-0 transition-transform"
                  >
                    <span>Send</span>
                    <span className="material-symbols-outlined text-[18px]">send</span>
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Lightbox for Shared Photos */}
      {previewPhotoUrl && (
        <div
          onClick={() => setPreviewPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div className="relative max-w-xl w-full">
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute -top-10 right-0 px-3 py-1 rounded-lg bg-white text-slate-900 text-xs font-black cursor-pointer"
            >
              Close
            </button>
            <img
              src={previewPhotoUrl}
              alt="Group Chat Full Photo"
              className="w-full max-h-[80vh] object-contain rounded-2xl"
            />
          </div>
        </div>
      )}

      {/* Microphone Error Notice */}
      {micErrorModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white text-slate-900 p-4 space-y-3 shadow-xl">
            <div className="text-sm font-black">Microphone Permission Needed</div>
            <p className="text-xs text-slate-600">{micErrorModal}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMicErrorModal(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setMicErrorModal(null);
                  void handleStartVoice();
                }}
                className="px-3 py-1.5 rounded-xl bg-[#FF6B35] text-white text-xs font-black cursor-pointer"
              >
                Retry Mic
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
