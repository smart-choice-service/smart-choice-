import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  compressGroupChatImage,
  ensureOrderGroupChatRooms,
  filterOrderChatRooms,
  getRoomLastActivityMs,
  getRoomLatestMessage,
  normalizeChatRole,
  sendOrderGroupChatMessage,
  useOrderChatUnreadCounts,
  useOrderGroupChats,
  type OrderGroupChatMessage,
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

function getCounterpartName(
  room: OrderGroupChatRoom,
  viewerRole: 'customer' | 'partner' | 'delivery'
): string {
  const isTaxi = String(room.serviceId || '').toLowerCase().includes('taxi');
  if (viewerRole === 'customer') {
    const partner = String(room.partnerName || '').trim();
    const rider = String(room.riderName || '').trim();
    if (isTaxi) return partner || rider || 'Captain';
    if (partner && partner.toLowerCase() !== 'partner store') return partner;
    if (rider) return rider;
    return partner || 'Partner';
  }
  const customer = String(room.customerName || '').trim();
  return customer || 'Customer';
}

function isValidAvatarUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return '';
}

function getCounterpartPhoto(
  room: OrderGroupChatRoom,
  viewerRole: 'customer' | 'partner' | 'delivery'
): string {
  const isTaxi = String(room.serviceId || '').toLowerCase().includes('taxi');
  if (viewerRole === 'customer') {
    const partnerPhoto = isValidAvatarUrl(room.partnerPhoto);
    const riderPhoto = isValidAvatarUrl(room.riderPhoto);
    if (isTaxi) return partnerPhoto || riderPhoto;
    const partner = String(room.partnerName || '').trim().toLowerCase();
    if (partner && partner !== 'partner store' && partnerPhoto) return partnerPhoto;
    if (riderPhoto) return riderPhoto;
    return partnerPhoto;
  }
  return isValidAvatarUrl(room.customerPhoto);
}

const AVATAR_COLOR_CLASSES = [
  'bg-orange-500 text-white',
  'bg-emerald-600 text-white',
  'bg-blue-600 text-white',
  'bg-violet-600 text-white',
  'bg-rose-600 text-white',
  'bg-amber-600 text-white',
  'bg-teal-600 text-white',
  'bg-indigo-600 text-white',
];

function ChatAvatar({
  name,
  photoUrl,
  sizeClass = 'w-10 h-10',
  active = false,
}: {
  name: string;
  photoUrl?: string;
  sizeClass?: string;
  active?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanUrl = isValidAvatarUrl(photoUrl);
  useEffect(() => {
    setImgFailed(false);
  }, [cleanUrl]);
  const safeName = String(name || '').trim() || '?';
  const initial = safeName.charAt(0).toUpperCase();
  let hash = 0;
  for (let i = 0; i < safeName.length; i += 1) {
    hash = (hash * 31 + safeName.charCodeAt(i)) >>> 0;
  }
  const colorCls = active
    ? 'bg-white text-[#FF6B35] border-white/80'
    : `${AVATAR_COLOR_CLASSES[hash % AVATAR_COLOR_CLASSES.length]} border-black/10`;

  if (cleanUrl && !imgFailed) {
    return (
      <img
        src={cleanUrl}
        alt={safeName}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border ${
          active ? 'border-white/80' : 'border-slate-300/70'
        }`}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full shrink-0 border flex items-center justify-center font-black text-sm select-none ${colorCls}`}
    >
      {initial}
    </div>
  );
}

function sanitizeChatMessageText(msg: OrderGroupChatMessage): string {
  const raw = String(msg.text || '').trim();
  if (!raw) return '';
  if (msg.msgType === 'image' && /photo shared/i.test(raw)) return '';
  if (msg.msgType === 'location' && /live location shared/i.test(raw)) return '';
  return raw
    .replace(/\s*\bin\s+group\b/gi, '')
    .replace(/\bgroup\s+chat\b/gi, 'chat')
    .trim();
}

function formatOrderLabel(room: OrderGroupChatRoom): string {
  const isTaxi = String(room.serviceId || '').toLowerCase().includes('taxi');
  return `${isTaxi ? 'Ride' : 'Order'} #${room.orderId}`;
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
  emptyTitle = 'No Messages Yet',
  emptySubtitle = 'Place or accept an order to start a 1-to-1 chat.',
  inModal = false,
  hasBottomNav,
}) => {
  const showBottomNavOffset = typeof hasBottomNav === 'boolean' ? hasBottomNav : !inModal;
  const { selectedCountry } = useGlobalCurrency();
  const { roomList, messagesByOrderId } = useOrderGroupChats();
  const fallbackOrderIds = useMemo(
    () => fallbackRooms.map((r) => String(r?.orderId || '').trim()).filter(Boolean),
    [fallbackRooms]
  );
  const { unreadByOrderId, markRead } = useOrderChatUnreadCounts(
    viewerRole,
    viewerId,
    serviceFilter,
    {
      partnerIdFilter,
      partnerNameFilter,
      riderIdFilter,
      riderNameFilter,
      customerNameFilter,
      fallbackOrderIds,
      initialOrderId,
    }
  );
  const isDark = theme === 'dark';

  // Batch-ensure caller-provided orders exist in the group chat store without re-render loops
  const fallbackSignature = useMemo(
    () =>
      fallbackRooms
        .map(
          (r) =>
            `${r?.orderId || ''}|${r?.serviceId || ''}|${r?.partnerId || ''}|${r?.partnerName || ''}|${r?.partnerPhoto ? '1' : '0'}|${r?.riderId || ''}|${r?.riderPhoto ? '1' : '0'}|${r?.orderStatus || ''}|${r?.customerName || ''}|${r?.customerPhoto ? '1' : '0'}`
        )
        .join(';;'),
    [fallbackRooms]
  );

  useEffect(() => {
    const valid = fallbackRooms.filter((r) => Boolean(r?.orderId));
    if (valid.length > 0) {
      ensureOrderGroupChatRooms(valid, { skipRemote: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallbackSignature]);

  const filteredRooms = useMemo(() => {
    const list = filterOrderChatRooms(roomList, viewerRole, serviceFilter, {
      partnerIdFilter,
      partnerNameFilter,
      riderIdFilter,
      riderNameFilter,
      customerNameFilter,
      fallbackOrderIds,
      initialOrderId,
    });

    const withMessagesOnly = list.filter((r) => {
      if (inModal && initialOrderId && r.orderId === initialOrderId) return true;
      const msgs = messagesByOrderId[r.orderId];
      return Array.isArray(msgs) && msgs.length > 0;
    });

    return [...withMessagesOnly].sort((a, b) => {
      const aActivity = getRoomLastActivityMs(a, messagesByOrderId[a.orderId] || []);
      const bActivity = getRoomLastActivityMs(b, messagesByOrderId[b.orderId] || []);
      if (bActivity !== aActivity) return bActivity - aActivity;
      if (initialOrderId) {
        if (a.orderId === initialOrderId) return -1;
        if (b.orderId === initialOrderId) return 1;
      }
      return 0;
    });
  }, [
    roomList,
    messagesByOrderId,
    fallbackOrderIds,
    serviceFilter,
    viewerRole,
    partnerIdFilter,
    partnerNameFilter,
    riderIdFilter,
    riderNameFilter,
    customerNameFilter,
    initialOrderId,
  ]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(() =>
    inModal ? initialOrderId || '' : ''
  );
  const [hasUserSelectedRoom, setHasUserSelectedRoom] = useState<boolean>(() =>
    Boolean(inModal && initialOrderId)
  );
  const [mobileThreadOpen, setMobileThreadOpen] = useState<boolean>(() =>
    Boolean(inModal && initialOrderId)
  );

  useEffect(() => {
    if (inModal && initialOrderId) {
      setSelectedOrderId(initialOrderId);
      setHasUserSelectedRoom(true);
      setMobileThreadOpen(true);
    }
  }, [inModal, initialOrderId]);

  const activeRoom = useMemo(() => {
    if (!hasUserSelectedRoom && !selectedOrderId) return null;
    if (selectedOrderId) {
      const exact = filteredRooms.find((r) => r.orderId === selectedOrderId);
      if (exact) return exact;
    }
    return hasUserSelectedRoom ? filteredRooms[0] || null : null;
  }, [filteredRooms, selectedOrderId, hasUserSelectedRoom]);

  const activeMessages = useMemo(() => {
    if (!activeRoom) return [];
    return messagesByOrderId[activeRoom.orderId] || [];
  }, [activeRoom, messagesByOrderId]);

  // Only clear unread badge when the user has actually opened this specific chat room
  useEffect(() => {
    if (!activeRoom || !hasUserSelectedRoom) return;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    if (mobileThreadOpen || isDesktop) {
      const maxMsgMs = getRoomLastActivityMs(activeRoom, activeMessages);
      markRead(activeRoom.orderId, Date.now(), maxMsgMs);
    }
  }, [activeRoom?.orderId, activeMessages.length, mobileThreadOpen, hasUserSelectedRoom]);

  const [draftText, setDraftText] = useState('');
  const [locLoading, setLocLoading] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);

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
    };
  }, []);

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
      onError: (msg) => notify(msg),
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
        text: 'Photo',
        mediaData: dataUrl,
        roomMeta: activeRoom,
        onError: (msg) => notify(msg),
      });
      notify('Photo sent.');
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

    let sent = false;
    let safetyTimer: number | null = null;
    const pushLoc = (lat: number, lng: number) => {
      if (sent) return;
      sent = true;
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      sendOrderGroupChatMessage({
        orderId: activeRoom.orderId,
        senderRole: viewerRole,
        senderId: viewerId,
        senderName: viewerName,
        msgType: 'location',
        text: 'Live Location',
        lat,
        lng,
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        roomMeta: activeRoom,
        onError: (msg) => notify(msg),
      });
      setLocLoading(false);
      notify('Live location sent.');
    };

    if (!navigator.geolocation) {
      pushLoc(fallback.lat, fallback.lng);
      return;
    }

    safetyTimer = window.setTimeout(() => {
      pushLoc(fallback.lat, fallback.lng);
    }, 6000);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => pushLoc(pos.coords.latitude, pos.coords.longitude),
        () => pushLoc(fallback.lat, fallback.lng),
        { enableHighAccuracy: true, timeout: 5500, maximumAge: 30000 }
      );
    } catch {
      pushLoc(fallback.lat, fallback.lng);
    }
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
        onError: (msg) => notify(msg),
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
            onError: (msg) => notify(msg),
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
          <span className="material-symbols-outlined text-[28px]">chat</span>
        </div>
        <h3 className="text-sm font-black">{emptyTitle}</h3>
        <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>{emptySubtitle}</p>
      </div>
    );
  }

  const activeCounterpartName = activeRoom ? getCounterpartName(activeRoom, viewerRole) : '';
  const activeCounterpartPhoto = activeRoom ? getCounterpartPhoto(activeRoom, viewerRole) : '';

  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-3 gap-3 ${
        inModal ? 'h-full min-h-0 flex-1' : ''
      }`}
    >
      {/* LEFT: 1-to-1 Chat List */}
      <div
        className={`rounded-2xl border p-3 space-y-2.5 ${cardCls} ${
          mobileThreadOpen ? 'hidden md:block' : 'block'
        } ${inModal ? 'min-h-0 overflow-y-auto' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-[#FF6B35]">chat</span>
            <span>Chats ({filteredRooms.length})</span>
          </div>
          <span className={`text-[10px] font-bold md:hidden ${mutedTextCls}`}>Tap to open</span>
        </div>

        <div className="space-y-1.5 max-h-[62vh] md:max-h-[480px] overflow-y-auto pr-0.5">
          {filteredRooms.map((room) => {
            const active = activeRoom?.orderId === room.orderId;
            const msgs = messagesByOrderId[room.orderId] || [];
            const lastMsg = getRoomLatestMessage(msgs);
            const counterpart = getCounterpartName(room, viewerRole);
            const counterpartPhoto = getCounterpartPhoto(room, viewerRole);
            const unreadCount = unreadByOrderId[room.orderId] || 0;
            const lastPreview = lastMsg
              ? lastMsg.msgType === 'image'
                ? 'Photo 📷'
                : lastMsg.msgType === 'voice'
                  ? 'Voice Note 🎤'
                  : lastMsg.msgType === 'location'
                    ? 'Location 📍'
                    : sanitizeChatMessageText(lastMsg) || 'New message'
              : 'No messages yet';
            const lastTime = lastMsg?.time || '';
            return (
              <button
                key={room.orderId}
                type="button"
                onClick={() => {
                  setSelectedOrderId(room.orderId);
                  setHasUserSelectedRoom(true);
                  setMobileThreadOpen(true);
                  markRead(room.orderId, Date.now(), getRoomLastActivityMs(room, msgs));
                }}
                className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-2.5 ${
                  active
                    ? 'bg-[#FF6B35] border-[#FF6B35] text-white shadow-sm'
                    : `${subtleCls} hover:border-[#FF6B35]/60`
                }`}
              >
                <ChatAvatar
                  name={counterpart}
                  photoUrl={counterpartPhoto}
                  sizeClass="w-10 h-10"
                  active={active}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="text-xs font-black truncate">{counterpart}</span>
                      <span
                        className={`text-[10px] font-mono font-bold shrink-0 ${
                          active ? 'text-orange-100' : mutedTextCls
                        }`}
                      >
                        {formatOrderLabel(room)}
                      </span>
                    </div>
                    {lastTime && (
                      <span
                        className={`text-[10px] font-semibold shrink-0 tabular-nums ${
                          unreadCount > 0 && !active
                            ? 'text-red-600 font-extrabold'
                            : active
                              ? 'text-orange-100'
                              : mutedTextCls
                        }`}
                      >
                        {lastTime}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] truncate ${
                        unreadCount > 0 && !active
                          ? isDark
                            ? 'text-white font-bold'
                            : 'text-slate-900 font-bold'
                          : active
                            ? 'text-white/95'
                            : isDark
                              ? 'text-slate-300'
                              : 'text-slate-600'
                      }`}
                    >
                      {lastPreview}
                    </span>
                    {unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums shadow-xs">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Active 1-to-1 Chat Room */}
      <div
        className={`md:col-span-2 rounded-2xl border flex-col overflow-hidden ${cardCls} ${
          mobileThreadOpen ? 'flex' : 'hidden md:flex'
        } ${
          inModal
            ? 'h-full min-h-[320px] flex-1'
            : 'min-h-[380px] md:h-[calc(100dvh-220px)] md:min-h-[440px] md:max-h-[640px]'
        }`}
      >
        {!activeRoom && (
          <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#FF6B35]/15 text-[#FF6B35] flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">chat</span>
            </div>
            <div className="text-sm font-black">Select a conversation</div>
            <p className={`text-xs max-w-xs ${mutedTextCls}`}>
              Tap any order or ride on the left to view messages and reply.
            </p>
          </div>
        )}
        {activeRoom && (
          <>
            {/* TOP: ONLY Partner/Captain Name + Order/Ride ID + Online status */}
            <div
              className={`px-3.5 py-3 border-b shrink-0 flex items-center justify-between gap-2 ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileThreadOpen(false);
                    setHasUserSelectedRoom(false);
                    setSelectedOrderId('');
                  }}
                  aria-label="Back to chats"
                  className={`md:hidden w-9 h-9 rounded-xl border inline-flex items-center justify-center cursor-pointer shrink-0 ${subtleCls}`}
                >
                  <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                </button>
                <ChatAvatar
                  name={activeCounterpartName}
                  photoUrl={activeCounterpartPhoto}
                  sizeClass="w-9 h-9"
                />
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{activeCounterpartName}</div>
                  <div className={`text-[11px] font-mono truncate ${mutedTextCls}`}>
                    {formatOrderLabel(activeRoom)}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 text-[11px] font-extrabold shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Online</span>
              </span>
            </div>

            {/* MIDDLE: ONLY 1-to-1 Messages (Text, Voice Note, Photo, compact Location link) */}
            <div className={`flex-1 p-3.5 space-y-2.5 overflow-y-auto ${feedBgCls}`}>
              {activeMessages.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center space-y-1 px-4">
                  <span className="material-symbols-outlined text-[30px] text-[#FF6B35]">
                    chat
                  </span>
                  <div className="text-xs font-extrabold">{activeCounterpartName}</div>
                  <div className={`text-[11px] ${mutedTextCls}`}>
                    Send a message, voice note, photo, or live location.
                  </div>
                </div>
              ) : (
                activeMessages.map((m) => {
                  const isMine = normalizeChatRole(m.senderRole) === normalizeChatRole(viewerRole);
                  const isVoice = m.msgType === 'voice' || (m.durationSec ?? 0) > 0;
                  const cleanText = sanitizeChatMessageText(m);
                  const hasCoords =
                    m.msgType === 'location' &&
                    typeof m.lat === 'number' &&
                    typeof m.lng === 'number';
                  const mapsUrl = hasCoords
                    ? `https://www.google.com/maps?q=${encodeURIComponent(`${m.lat},${m.lng}`)}`
                    : '';

                  if (isVoice) {
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <OriginalVoiceBubble
                          msgId={m.id}
                          senderLabel=""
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

                  if (hasCoords) {
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`block w-52 rounded-2xl overflow-hidden border shadow-2xs transition-opacity hover:opacity-95 ${
                            isMine
                              ? 'bg-[#FF6B35] border-[#FF6B35] text-white rounded-br-sm'
                              : isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-100 rounded-bl-sm'
                                : 'bg-white border-slate-200 text-slate-900 rounded-bl-sm'
                          }`}
                        >
                          {/* Mini Map Preview */}
                          <div className="relative h-20 w-full bg-[#e8eef3] overflow-hidden">
                            <svg
                              viewBox="0 0 208 80"
                              className="w-full h-full"
                              aria-hidden="true"
                            >
                              <rect width="208" height="80" fill="#e5edf5" />
                              <rect x="14" y="10" width="46" height="24" rx="4" fill="#cde6d0" />
                              <rect x="142" y="44" width="54" height="26" rx="4" fill="#cde6d0" />
                              <path d="M0 40 H208" stroke="#ffffff" strokeWidth="6" />
                              <path d="M68 0 V80" stroke="#ffffff" strokeWidth="5" />
                              <path d="M132 0 V80" stroke="#ffffff" strokeWidth="4" />
                              <path d="M0 64 L208 18" stroke="#fde68a" strokeWidth="3" />
                            </svg>
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="w-7 h-7 rounded-full bg-red-600/20 flex items-center justify-center">
                                <span className="material-symbols-outlined text-[24px] text-red-600 drop-shadow-xs">
                                  location_on
                                </span>
                              </span>
                            </span>
                          </div>
                          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`font-extrabold underline truncate ${
                                isMine ? 'text-white' : 'text-emerald-700'
                              }`}
                            >
                              Open in Google Maps
                            </span>
                            <span className="text-[10px] opacity-75 shrink-0">{m.time}</span>
                          </div>
                        </a>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs space-y-1.5 shadow-2xs ${
                          isMine
                            ? 'bg-[#FF6B35] text-white rounded-br-sm'
                            : isDark
                              ? 'bg-slate-800 border border-slate-700 text-slate-100 rounded-bl-sm'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        {m.msgType === 'image' && m.mediaData && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoUrl(m.mediaData || null)}
                            className="block w-52 aspect-[4/3] rounded-xl overflow-hidden bg-black/10 border border-black/10 cursor-pointer"
                          >
                            <ResilientImage
                              src={m.mediaData}
                              alt="Shared photo"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}

                        {cleanText && (
                          <p className="leading-relaxed whitespace-pre-wrap break-words">
                            {cleanText}
                          </p>
                        )}

                        <div className="flex items-center justify-end">
                          <span className="text-[10px] opacity-75">{m.time}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={feedEndRef} className={!inModal ? 'h-28 md:h-0 scroll-mb-48' : 'scroll-mb-24'} />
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

            {/* BOTTOM: ONLY Type message + Send + Attach Photo + Mic + ONE "Send Live Location" button */}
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

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isRecording || recordedVoiceDraft) {
                      handleStopVoice('send');
                    } else {
                      handleSendText();
                    }
                  }}
                  className="px-2 sm:px-3 pt-2 pb-1.5 flex items-center gap-1.5"
                >
                  {/* Attach Photo */}
                  <button
                    type="button"
                    onClick={() => setShowPhotoPickerMenu((v) => !v)}
                    title="Attach Photo"
                    aria-label="Attach Photo"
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

                  {/* Type a message */}
                  <input
                    ref={textInputRef}
                    type="text"
                    value={draftText}
                    onFocus={() => {
                      setShowPhotoPickerMenu(false);
                      window.setTimeout(() => {
                        feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                      }, 180);
                    }}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Type a message..."
                    className={`flex-1 min-w-0 min-h-[44px] rounded-xl border px-3 py-2 text-xs sm:text-sm outline-none ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-400 focus:border-emerald-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500 focus:border-emerald-500'
                    }`}
                  />

                  {/* Mic */}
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

                  {/* Send */}
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1 shadow-md shadow-emerald-600/30 cursor-pointer shrink-0 transition-transform"
                  >
                    <span>Send</span>
                    <span className="material-symbols-outlined text-[18px]">send</span>
                  </button>
                </form>

                {/* ONE Send Live Location Button */}
                <div className="px-2 sm:px-3 pb-2">
                  <button
                    type="button"
                    onClick={handleSendLocation}
                    disabled={locLoading}
                    className="w-full min-h-[38px] rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]">my_location</span>
                    <span>{locLoading ? 'Getting GPS Location...' : 'Send Live Location'}</span>
                  </button>
                </div>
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
              alt="Chat Photo"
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
