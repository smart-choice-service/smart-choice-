import { useEffect, useState } from 'react';
import { subscribeSseEvents } from './sharedSseClient';

export type OrderGroupChatRole = 'customer' | 'partner' | 'delivery' | 'admin';
export type OrderGroupChatMsgType = 'text' | 'image' | 'voice' | 'location';

export interface OrderGroupChatRoom {
  orderId: string;
  serviceId: string;
  customerName: string;
  customerPhone?: string;
  customerPhoto?: string;
  partnerId?: string;
  partnerName?: string;
  riderId?: string;
  riderName?: string;
  riderMobile?: string;
  orderSummary?: string;
  orderStatus?: string;
  countryCode?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OrderGroupChatMessage {
  id: string;
  orderId: string;
  senderRole: OrderGroupChatRole;
  senderId?: string;
  senderName: string;
  msgType: OrderGroupChatMsgType;
  text: string;
  mediaData?: string | null;
  durationSec?: number | null;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  time: string;
  createdAtIso: string;
}

interface OrderGroupChatState {
  rooms: Record<string, OrderGroupChatRoom>;
  messagesByOrderId: Record<string, OrderGroupChatMessage[]>;
}

const GROUP_CHAT_STORAGE_KEY = 'sc_order_group_chats_v1';
const GROUP_CHAT_EVENT = 'sc-order-group-chat-updated';
const GROUP_CHAT_BC_NAME = 'sc_order_group_chat_bc_v1';

let sseStarted = false;
let hydrationInFlight: Promise<void> | null = null;
let lastHydratedAtMs = 0;

function sanitizeRiderName(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (
    !clean ||
    /^offering to /i.test(clean) ||
    /^waiting for /i.test(clean) ||
    /^no rider/i.test(clean) ||
    /^searching/i.test(clean)
  ) {
    return '';
  }
  return clean;
}

function sanitizePartnerName(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean || /^searching/i.test(clean)) return '';
  return clean;
}

function emptyState(): OrderGroupChatState {
  return { rooms: {}, messagesByOrderId: {} };
}

function readState(): OrderGroupChatState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(GROUP_CHAT_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<OrderGroupChatState>;
    return {
      rooms: parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {},
      messagesByOrderId:
        parsed.messagesByOrderId && typeof parsed.messagesByOrderId === 'object'
          ? parsed.messagesByOrderId
          : {},
    };
  } catch {
    return emptyState();
  }
}

function writeState(next: OrderGroupChatState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GROUP_CHAT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage quota guard
  }
  window.dispatchEvent(new CustomEvent(GROUP_CHAT_EVENT));
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(GROUP_CHAT_BC_NAME);
      bc.postMessage({ type: 'sync', updatedAt: Date.now() });
      bc.close();
    }
  } catch {
    // ignore BroadcastChannel failures
  }
}

function mergeRoom(
  existing: OrderGroupChatRoom | undefined,
  patch: Partial<OrderGroupChatRoom> & { orderId: string }
): OrderGroupChatRoom {
  const nowIso = new Date().toISOString();
  const nextRiderName = sanitizeRiderName(patch.riderName) || sanitizeRiderName(existing?.riderName);
  const nextRiderId = String(patch.riderId || '').trim() || String(existing?.riderId || '');
  const nextRiderMobile =
    String(patch.riderMobile || '').trim() || String(existing?.riderMobile || '');
  const nextPartnerName =
    sanitizePartnerName(patch.partnerName) ||
    sanitizePartnerName(existing?.partnerName) ||
    'Partner Store';
  const nextPartnerId = String(patch.partnerId || '').trim() || String(existing?.partnerId || '');

  return {
    orderId: patch.orderId,
    serviceId: String(patch.serviceId || existing?.serviceId || 'eats'),
    customerName: String(patch.customerName || existing?.customerName || 'Customer'),
    customerPhone: String(patch.customerPhone || existing?.customerPhone || ''),
    customerPhoto: String(patch.customerPhoto || existing?.customerPhoto || ''),
    partnerId: nextPartnerId,
    partnerName: nextPartnerName,
    riderId: nextRiderId,
    riderName: nextRiderName,
    riderMobile: nextRiderMobile,
    orderSummary: String(patch.orderSummary || existing?.orderSummary || `Order #${patch.orderId}`),
    orderStatus: String(patch.orderStatus || existing?.orderStatus || 'Order Placed'),
    countryCode: String(patch.countryCode || existing?.countryCode || 'AE').toUpperCase(),
    createdAtIso: String(patch.createdAtIso || existing?.createdAtIso || nowIso),
    updatedAtIso: String(patch.updatedAtIso || nowIso),
  };
}

function mergeMessages(
  existing: OrderGroupChatMessage[],
  incoming: OrderGroupChatMessage[]
): OrderGroupChatMessage[] {
  const byId = new Map<string, OrderGroupChatMessage>();
  for (const m of existing) {
    if (m?.id) byId.set(m.id, m);
  }
  for (const m of incoming) {
    if (m?.id) byId.set(m.id, m);
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.createdAtIso || '') - Date.parse(b.createdAtIso || '')
  );
}

/**
 * Derive rooms from existing local Finance & Dispatch orders so EVERY order
 * (active or delivered) always has a 3-way Group Chat room ready.
 */
function seedRoomsFromLocalOrderStores(cur: OrderGroupChatState): OrderGroupChatState {
  if (typeof window === 'undefined') return cur;
  let changed = false;
  const nextRooms = { ...cur.rooms };

  const dispatchById: Record<string, Record<string, unknown>> = {};
  try {
    const rawDisp = window.localStorage.getItem('sc_delivery_boy_dispatch_v1');
    if (rawDisp) {
      const parsedDisp = JSON.parse(rawDisp) as {
        dispatchOrders?: Record<string, Record<string, unknown>>;
      };
      if (parsedDisp?.dispatchOrders) {
        Object.assign(dispatchById, parsedDisp.dispatchOrders);
      }
    }
  } catch {
    // ignore
  }

  try {
    const rawFin = window.localStorage.getItem('sc_service_finance_ledger_v1');
    if (rawFin) {
      const parsedFin = JSON.parse(rawFin) as {
        orders?: Array<Record<string, unknown>>;
      };
      for (const ord of parsedFin?.orders || []) {
        const oid = String(ord?.id || '').trim();
        if (!oid) continue;
        const disp = dispatchById[oid];
        const riderId = String(ord.assignedRiderId || disp?.assignedRiderId || '').trim();
        const riderName =
          sanitizeRiderName(String(ord.assignedRiderName || '')) ||
          sanitizeRiderName(String(disp?.assignedRiderName || ''));
        const riderMobile = String(
          ord.assignedRiderMobile || disp?.assignedRiderMobile || ''
        ).trim();
        const merged = mergeRoom(nextRooms[oid], {
          orderId: oid,
          serviceId: String(ord.serviceId || 'eats'),
          customerName: String(ord.customerName || 'Customer'),
          customerPhone: ord.customerPhone ? String(ord.customerPhone) : undefined,
          customerPhoto: ord.customerPhoto ? String(ord.customerPhoto) : undefined,
          partnerId: ord.partnerId ? String(ord.partnerId) : undefined,
          partnerName: ord.partnerName ? String(ord.partnerName) : undefined,
          riderId: riderId || undefined,
          riderName: riderName || undefined,
          riderMobile: riderMobile || undefined,
          orderSummary: String(ord.summary || `Order #${oid}`),
          orderStatus: String(ord.flowStageLabel || ord.bookingStatus || 'Order Placed'),
          countryCode: String(ord.countryCode || 'AE'),
          createdAtIso: String(ord.createdAtIso || new Date().toISOString()),
          updatedAtIso: String(
            ord.deliveredAt || ord.acceptedAt || ord.createdAtIso || new Date().toISOString()
          ),
        });
        const prev = nextRooms[oid];
        if (
          !prev ||
          prev.riderName !== merged.riderName ||
          prev.riderId !== merged.riderId ||
          prev.partnerName !== merged.partnerName ||
          prev.orderStatus !== merged.orderStatus
        ) {
          nextRooms[oid] = merged;
          changed = true;
        }
      }
    }
  } catch {
    // ignore
  }

  for (const disp of Object.values(dispatchById)) {
    const oid = String(disp?.id || '').trim();
    if (!oid) continue;
    const riderId = String(disp.assignedRiderId || '').trim();
    const riderName = sanitizeRiderName(String(disp.assignedRiderName || ''));
    const merged = mergeRoom(nextRooms[oid], {
      orderId: oid,
      serviceId: String(disp.sourceServiceId || 'eats'),
      customerName: String(disp.customerName || 'Customer'),
      customerPhone: disp.customerPhone ? String(disp.customerPhone) : undefined,
      partnerId: disp.storePartnerId ? String(disp.storePartnerId) : undefined,
      partnerName: disp.storeName ? String(disp.storeName) : undefined,
      riderId: riderId || undefined,
      riderName: riderName || undefined,
      riderMobile: disp.assignedRiderMobile ? String(disp.assignedRiderMobile) : undefined,
      orderSummary: String(disp.summary || `Order #${oid}`),
      orderStatus:
        disp.stage === 'delivered'
          ? 'Delivered / Completed'
          : disp.stage === 'out_for_delivery'
            ? 'On Delivery'
            : disp.stage === 'picked_up'
              ? 'Picked Up'
              : disp.stage === 'assigned'
                ? 'Rider Assigned'
                : 'Waiting for Rider',
      countryCode: String(disp.countryCode || 'AE'),
      createdAtIso: String(disp.createdAtIso || new Date().toISOString()),
    });
    const prev = nextRooms[oid];
    if (
      !prev ||
      prev.riderName !== merged.riderName ||
      prev.riderId !== merged.riderId ||
      prev.orderStatus !== merged.orderStatus
    ) {
      nextRooms[oid] = merged;
      changed = true;
    }
  }

  if (!changed) return cur;
  return { ...cur, rooms: nextRooms };
}

export function ensureOrderGroupChatRoom(
  patch: Partial<OrderGroupChatRoom> & { orderId: string },
  options?: { skipRemote?: boolean }
): OrderGroupChatRoom {
  const cleanId = String(patch.orderId || '').trim();
  const state = readState();
  const merged = mergeRoom(state.rooms[cleanId], { ...patch, orderId: cleanId });
  writeState({
    ...state,
    rooms: {
      ...state.rooms,
      [cleanId]: merged,
    },
  });

  if (!options?.skipRemote && typeof window !== 'undefined' && cleanId) {
    void fetch('/api/order-group-chats/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: merged }),
    }).catch(() => {
      // non-fatal background sync
    });
  }
  return merged;
}

export function sendOrderGroupChatMessage(params: {
  orderId: string;
  senderRole: OrderGroupChatRole;
  senderId?: string;
  senderName: string;
  msgType: OrderGroupChatMsgType;
  text: string;
  mediaData?: string | null;
  durationSec?: number | null;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  roomMeta?: Partial<OrderGroupChatRoom>;
}): OrderGroupChatMessage {
  const orderId = String(params.orderId || '').trim();
  const nowIso = new Date().toISOString();
  const msg: OrderGroupChatMessage = {
    id: `ogm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    orderId,
    senderRole: params.senderRole,
    senderId: params.senderId || '',
    senderName: params.senderName.trim() || 'Participant',
    msgType: params.msgType,
    text: params.text.trim() || 'Message',
    mediaData: params.mediaData ?? null,
    durationSec: params.durationSec ?? null,
    lat: params.lat ?? null,
    lng: params.lng ?? null,
    address: params.address ?? null,
    time: new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    createdAtIso: nowIso,
  };

  const state = readState();
  const room = mergeRoom(state.rooms[orderId], {
    ...(params.roomMeta || {}),
    orderId,
    updatedAtIso: nowIso,
  });
  const existingMsgs = state.messagesByOrderId[orderId] || [];
  writeState({
    rooms: {
      ...state.rooms,
      [orderId]: room,
    },
    messagesByOrderId: {
      ...state.messagesByOrderId,
      [orderId]: mergeMessages(existingMsgs, [msg]),
    },
  });

  if (typeof window !== 'undefined' && orderId) {
    void fetch(`/api/order-group-chats/${encodeURIComponent(orderId)}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...msg,
        roomMeta: room,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((resData: { room?: OrderGroupChatRoom; message?: OrderGroupChatMessage } | null) => {
        if (!resData) return;
        const latest = readState();
        const nextRoom = resData.room ? mergeRoom(latest.rooms[orderId], resData.room) : latest.rooms[orderId];
        const nextMsgs = resData.message
          ? mergeMessages(latest.messagesByOrderId[orderId] || [], [resData.message])
          : latest.messagesByOrderId[orderId] || [];
        writeState({
          rooms: nextRoom ? { ...latest.rooms, [orderId]: nextRoom } : latest.rooms,
          messagesByOrderId: { ...latest.messagesByOrderId, [orderId]: nextMsgs },
        });
      })
      .catch(() => {
        // offline / local persistence already succeeded
      });
  }

  return msg;
}

export async function hydrateOrderGroupChatsFromServer(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (!force && hydrationInFlight) return hydrationInFlight;
  if (!force && now - lastHydratedAtMs < 1500) return;

  hydrationInFlight = (async () => {
    try {
      const res = await fetch('/api/order-group-chats');
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        rooms?: OrderGroupChatRoom[];
        messagesByOrderId?: Record<string, OrderGroupChatMessage[]>;
      };
      if (!data?.ok) return;
      const cur = seedRoomsFromLocalOrderStores(readState());
      const nextRooms = { ...cur.rooms };
      for (const r of data.rooms || []) {
        if (!r?.orderId) continue;
        nextRooms[r.orderId] = mergeRoom(nextRooms[r.orderId], r);
      }
      const nextMsgs: Record<string, OrderGroupChatMessage[]> = { ...cur.messagesByOrderId };
      for (const [oid, list] of Object.entries(data.messagesByOrderId || {})) {
        nextMsgs[oid] = mergeMessages(nextMsgs[oid] || [], Array.isArray(list) ? list : []);
      }
      lastHydratedAtMs = Date.now();
      writeState({ rooms: nextRooms, messagesByOrderId: nextMsgs });
    } catch {
      // ignore network error
    } finally {
      hydrationInFlight = null;
    }
  })();

  return hydrationInFlight;
}

let groupChatSseUnsub: (() => void) | null = null;
let groupChatBroadcastChannel: BroadcastChannel | null = null;
let groupChatPageHideBound = false;

function ensureRealtimeSubscription() {
  if (typeof window === 'undefined' || sseStarted) return;
  sseStarted = true;

  groupChatSseUnsub?.();
  groupChatSseUnsub = subscribeSseEvents({
    'order-group-chat:room': (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { room?: OrderGroupChatRoom };
        if (!parsed?.room?.orderId) return;
        const cur = readState();
        const oid = parsed.room.orderId;
        writeState({
          ...cur,
          rooms: {
            ...cur.rooms,
            [oid]: mergeRoom(cur.rooms[oid], parsed.room),
          },
        });
      } catch {
        // ignore
      }
    },
    'order-group-chat:message': (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          orderId?: string;
          message?: OrderGroupChatMessage;
          room?: OrderGroupChatRoom;
        };
        if (!parsed?.orderId || !parsed?.message) return;
        const cur = readState();
        const oid = parsed.orderId;
        const nextRoom = parsed.room
          ? mergeRoom(cur.rooms[oid], parsed.room)
          : mergeRoom(cur.rooms[oid], { orderId: oid, updatedAtIso: parsed.message.createdAtIso });
        writeState({
          rooms: {
            ...cur.rooms,
            [oid]: nextRoom,
          },
          messagesByOrderId: {
            ...cur.messagesByOrderId,
            [oid]: mergeMessages(cur.messagesByOrderId[oid] || [], [parsed.message]),
          },
        });
      } catch {
        // ignore
      }
    },
  });

  try {
    if (!groupChatBroadcastChannel && typeof BroadcastChannel !== 'undefined') {
      groupChatBroadcastChannel = new BroadcastChannel(GROUP_CHAT_BC_NAME);
      groupChatBroadcastChannel.onmessage = () => {
        window.dispatchEvent(new CustomEvent(GROUP_CHAT_EVENT));
      };
    }
  } catch {
    // ignore
  }

  if (!groupChatPageHideBound) {
    groupChatPageHideBound = true;
    window.addEventListener(
      'pagehide',
      () => {
        groupChatSseUnsub?.();
        groupChatSseUnsub = null;
        if (groupChatBroadcastChannel) {
          try {
            groupChatBroadcastChannel.close();
          } catch {
            // ignore
          }
          groupChatBroadcastChannel = null;
        }
        sseStarted = false;
        groupChatPageHideBound = false;
      },
      { once: true }
    );
  }
}

export function useOrderGroupChats() {
  const [state, setState] = useState<OrderGroupChatState>(() =>
    seedRoomsFromLocalOrderStores(readState())
  );

  useEffect(() => {
    ensureRealtimeSubscription();
    const refreshLocal = () => {
      setState(seedRoomsFromLocalOrderStores(readState()));
    };
    refreshLocal();
    void hydrateOrderGroupChatsFromServer(false);

    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === GROUP_CHAT_STORAGE_KEY ||
        e.key === 'sc_service_finance_ledger_v1' ||
        e.key === 'sc_delivery_boy_dispatch_v1'
      ) {
        refreshLocal();
      }
    };
    const onCustom = () => refreshLocal();
    const onFinanceOrDispatch = () => {
      const seeded = seedRoomsFromLocalOrderStores(readState());
      setState(seeded);
    };
    const onVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastHydratedAtMs >= 20_000) {
        void hydrateOrderGroupChatsFromServer(true);
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(GROUP_CHAT_EVENT, onCustom);
    window.addEventListener('sc-service-finance-updated', onFinanceOrDispatch);
    window.addEventListener('sc-delivery-boy-updated', onFinanceOrDispatch);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(GROUP_CHAT_EVENT, onCustom);
      window.removeEventListener('sc-service-finance-updated', onFinanceOrDispatch);
      window.removeEventListener('sc-delivery-boy-updated', onFinanceOrDispatch);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const roomList = Object.values(state.rooms).sort(
    (a, b) => Date.parse(b.updatedAtIso || b.createdAtIso || '') - Date.parse(a.updatedAtIso || a.createdAtIso || '')
  );

  return {
    rooms: state.rooms,
    roomList,
    messagesByOrderId: state.messagesByOrderId,
  };
}

export async function compressGroupChatImage(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Empty image file'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}
