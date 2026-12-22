import { useEffect, useState } from 'react';
import { subscribeSseEvents, subscribeSseReconnect } from './sharedSseClient';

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
  partnerPhoto?: string;
  riderId?: string;
  riderName?: string;
  riderPhoto?: string;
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

let memoryState: OrderGroupChatState | null = null;
let sseStarted = false;
let hydrationInFlight: Promise<void> | null = null;
let lastHydratedAtMs = 0;
let activeChatViewCount = 0;
let fallbackPollTimer: number | null = null;

export function normalizeChatRole(raw?: string | null): OrderGroupChatRole {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'partner' || clean === 'driver' || clean === 'captain' || clean === 'provider' || clean === 'vendor' || clean === 'merchant') {
    return 'partner';
  }
  if (clean === 'delivery' || clean === 'rider' || clean === 'courier') {
    return 'delivery';
  }
  if (clean === 'admin' || clean === 'support') {
    return 'admin';
  }
  return 'customer';
}

export function normalizeChatServiceId(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!clean) return '';
  if (clean === 'smart_eats' || clean === 'food' || clean === 'restaurant' || clean === 'eats') return 'eats';
  if (clean === 'smart_mart' || clean === 'grocery' || clean === 'mart') return 'mart';
  if (clean === 'smart_drive' || clean === 'smartdrive' || clean === 'drive' || clean === 'courier') return 'drive';
  if (clean === 'city_taxi' || clean === 'taxi_service' || clean === 'ride' || clean === 'taxi') return 'taxi';
  if (clean === 'spa_center' || clean === 'wellness' || clean === 'salon' || clean === 'spa') return 'spa';
  if (clean === 'home_service' || clean === 'home_services' || clean === 'homeservice' || clean === 'homeservices') return 'homeservices';
  if (clean === 'market' || clean === 'shop' || clean === 'marketplace') return 'marketplace';
  if (clean === 'delivery_boy' || clean === 'rider' || clean === 'delivery') return 'delivery';
  return clean;
}

export interface OrderChatFilterOptions {
  partnerIdFilter?: string;
  partnerNameFilter?: string;
  riderIdFilter?: string;
  riderNameFilter?: string;
  customerNameFilter?: string;
  fallbackOrderIds?: string[];
  initialOrderId?: string | null;
}

export function filterOrderChatRooms(
  roomList: OrderGroupChatRoom[],
  viewerRole: 'customer' | 'partner' | 'delivery' | 'admin',
  serviceFilter?: string | string[],
  options?: OrderChatFilterOptions
): OrderGroupChatRoom[] {
  const svcSet = (() => {
    if (!serviceFilter) return null;
    const arr = Array.isArray(serviceFilter) ? serviceFilter : [serviceFilter];
    const cleaned = arr.map((s) => normalizeChatServiceId(s)).filter(Boolean);
    return cleaned.length > 0 && !cleaned.includes('all') ? new Set(cleaned) : null;
  })();

  const fallbackIdSet = new Set(
    (options?.fallbackOrderIds || []).map((id) => String(id || '').trim()).filter(Boolean)
  );
  const initialOrderId = String(options?.initialOrderId || '').trim();
  const pidLow = (options?.partnerIdFilter || '').trim().toLowerCase();
  const pnameLow = (options?.partnerNameFilter || '').trim().toLowerCase();
  const ridLow = (options?.riderIdFilter || '').trim().toLowerCase();
  const rnameLow = (options?.riderNameFilter || '').trim().toLowerCase();
  const cnameLow = (options?.customerNameFilter || '').trim().toLowerCase();

  const baseList = roomList.filter((r) => {
    if (initialOrderId && r.orderId === initialOrderId) return true;
    if (fallbackIdSet.has(r.orderId)) return true;
    if (svcSet && !svcSet.has(normalizeChatServiceId(r.serviceId))) return false;
    if (viewerRole === 'partner') {
      const matchPid = pidLow && (r.partnerId || '').toLowerCase() === pidLow;
      const matchPname =
        pnameLow &&
        (r.partnerName || '').trim() !== '' &&
        ((r.partnerName || '').toLowerCase().includes(pnameLow) ||
          pnameLow.includes((r.partnerName || '').toLowerCase()));
      if (pidLow || pnameLow) {
        if (!matchPid && !matchPname) return false;
      }
    }
    if (viewerRole === 'delivery') {
      const matchRid = ridLow && (r.riderId || '').toLowerCase() === ridLow;
      const matchRname =
        rnameLow &&
        (r.riderName || '').trim() !== '' &&
        (r.riderName || '').toLowerCase() === rnameLow;
      if (ridLow || rnameLow) {
        if (!matchRid && !matchRname) return false;
      }
    }
    if (viewerRole === 'customer' && cnameLow) {
      const cName = (r.customerName || '').toLowerCase();
      if (cName && !cName.includes(cnameLow) && !cnameLow.includes(cName)) {
        if (initialOrderId && r.orderId === initialOrderId) return true;
      }
    }
    return true;
  });

  const seenIds = new Set<string>();
  const deduped: OrderGroupChatRoom[] = [];
  for (const r of baseList) {
    const normId = String(r.orderId || '').trim().replace(/^#+/, '').toUpperCase();
    if (!normId || seenIds.has(normId)) continue;
    seenIds.add(normId);
    deduped.push(r);
  }
  return deduped;
}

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

function readFromLocalStorage(): OrderGroupChatState {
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

function mergeStates(a: OrderGroupChatState, b: OrderGroupChatState): OrderGroupChatState {
  const rooms: Record<string, OrderGroupChatRoom> = { ...a.rooms };
  for (const [oid, room] of Object.entries(b.rooms)) {
    if (!room?.orderId) continue;
    rooms[oid] = rooms[oid] ? mergeRoom(rooms[oid], room) : room;
  }
  const messagesByOrderId: Record<string, OrderGroupChatMessage[]> = { ...a.messagesByOrderId };
  for (const [oid, list] of Object.entries(b.messagesByOrderId)) {
    if (!Array.isArray(list)) continue;
    messagesByOrderId[oid] = mergeMessages(messagesByOrderId[oid] || [], list);
  }
  return { rooms, messagesByOrderId };
}

function readState(): OrderGroupChatState {
  if (typeof window === 'undefined') return emptyState();
  if (!memoryState) {
    memoryState = readFromLocalStorage();
  }
  return memoryState;
}

/**
 * Compact state ONLY for localStorage persistence so voice/image base64 notes
 * never blow past the 5MB quota and silently break chat persistence.
 * Full media stays intact in `memoryState` and on the server.
 */
function buildStorageSafeSnapshot(state: OrderGroupChatState): OrderGroupChatState {
  const compactedMsgs: Record<string, OrderGroupChatMessage[]> = {};
  for (const [oid, list] of Object.entries(state.messagesByOrderId)) {
    const tail = list.slice(-40);
    let mediaKept = 0;
    const out = new Array<OrderGroupChatMessage>(tail.length);
    for (let i = tail.length - 1; i >= 0; i -= 1) {
      const m = tail[i];
      if (m.mediaData && m.mediaData.length > 512) {
        if (mediaKept < 4) {
          mediaKept += 1;
          out[i] = m;
        } else {
          out[i] = { ...m, mediaData: null };
        }
      } else {
        out[i] = m;
      }
    }
    compactedMsgs[oid] = out;
  }
  return { rooms: state.rooms, messagesByOrderId: compactedMsgs };
}

function writeState(next: OrderGroupChatState, options?: { broadcastLocal?: boolean }) {
  memoryState = next;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GROUP_CHAT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    try {
      const safe = buildStorageSafeSnapshot(next);
      window.localStorage.setItem(GROUP_CHAT_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // Keep working cleanly from in-memory state + server even if localStorage is full/blocked
    }
  }
  window.dispatchEvent(new CustomEvent(GROUP_CHAT_EVENT));
  if (options?.broadcastLocal !== false) {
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
  const nextCustomerName =
    String(patch.customerName || '').trim() &&
    String(patch.customerName || '').trim().toLowerCase() !== 'customer'
      ? String(patch.customerName).trim()
      : String(existing?.customerName || patch.customerName || 'Customer').trim() || 'Customer';

  const existingUpdated = existing?.updatedAtIso ? Date.parse(existing.updatedAtIso) : 0;
  const patchUpdated = patch.updatedAtIso ? Date.parse(patch.updatedAtIso) : 0;
  const bestUpdated =
    Number.isFinite(patchUpdated) && patchUpdated >= existingUpdated
      ? patch.updatedAtIso!
      : existing?.updatedAtIso || patch.updatedAtIso || nowIso;

  const rawPatchService = String(patch.serviceId || '').trim();
  const rawExistingService = String(existing?.serviceId || '').trim();
  const resolvedServiceId =
    rawPatchService && !(rawPatchService.toLowerCase() === 'eats' && rawExistingService && rawExistingService.toLowerCase() !== 'eats')
      ? rawPatchService
      : rawExistingService || 'eats';

  return {
    orderId: patch.orderId,
    serviceId: resolvedServiceId,
    customerName: nextCustomerName,
    customerPhone: String(patch.customerPhone || existing?.customerPhone || ''),
    customerPhoto: String(patch.customerPhoto || existing?.customerPhoto || ''),
    partnerId: nextPartnerId,
    partnerName: nextPartnerName,
    partnerPhoto: String(patch.partnerPhoto || existing?.partnerPhoto || ''),
    riderId: nextRiderId,
    riderName: nextRiderName,
    riderPhoto: String(patch.riderPhoto || existing?.riderPhoto || ''),
    riderMobile: nextRiderMobile,
    orderSummary: String(patch.orderSummary || existing?.orderSummary || `Order #${patch.orderId}`),
    orderStatus: String(patch.orderStatus || existing?.orderStatus || 'Order Placed'),
    countryCode: String(patch.countryCode || existing?.countryCode || 'AE').toUpperCase(),
    createdAtIso: String(existing?.createdAtIso || patch.createdAtIso || nowIso),
    updatedAtIso: bestUpdated,
  };
}

function roomsEqual(a: OrderGroupChatRoom | undefined, b: OrderGroupChatRoom): boolean {
  if (!a) return false;
  return (
    a.orderId === b.orderId &&
    a.serviceId === b.serviceId &&
    a.customerName === b.customerName &&
    (a.customerPhone || '') === (b.customerPhone || '') &&
    (a.customerPhoto || '') === (b.customerPhoto || '') &&
    (a.partnerId || '') === (b.partnerId || '') &&
    (a.partnerName || '') === (b.partnerName || '') &&
    (a.partnerPhoto || '') === (b.partnerPhoto || '') &&
    (a.riderId || '') === (b.riderId || '') &&
    (a.riderName || '') === (b.riderName || '') &&
    (a.riderPhoto || '') === (b.riderPhoto || '') &&
    (a.riderMobile || '') === (b.riderMobile || '') &&
    (a.orderSummary || '') === (b.orderSummary || '') &&
    (a.orderStatus || '') === (b.orderStatus || '') &&
    (a.countryCode || '') === (b.countryCode || '')
  );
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
    if (!m?.id) continue;
    const prev = byId.get(m.id);
    // Never overwrite existing mediaData with null/empty from compacted storage
    if (prev && prev.mediaData && !m.mediaData) {
      byId.set(m.id, { ...m, mediaData: prev.mediaData });
    } else {
      byId.set(m.id, m);
    }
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
        const metaObj = (ord.meta && typeof ord.meta === 'object' ? ord.meta : {}) as Record<string, unknown>;
        const hbMeta = (metaObj.homeBooking && typeof metaObj.homeBooking === 'object' ? metaObj.homeBooking : {}) as Record<string, unknown>;
        const spaMeta = (metaObj.spaBooking && typeof metaObj.spaBooking === 'object' ? metaObj.spaBooking : {}) as Record<string, unknown>;
        const rawPartnerPhoto =
          ord.partnerPhoto ||
          ord.therapistPhoto ||
          hbMeta.partnerPhoto ||
          spaMeta.specialistPhoto ||
          undefined;
        const rawRiderPhoto = ord.riderPhoto || ord.assignedRiderPhoto || undefined;
        const merged = mergeRoom(nextRooms[oid], {
          orderId: oid,
          serviceId: String(ord.rawServiceId || ord.serviceId || 'eats'),
          customerName: String(ord.customerName || 'Customer'),
          customerPhone: ord.customerPhone ? String(ord.customerPhone) : undefined,
          customerPhoto: ord.customerPhoto ? String(ord.customerPhoto) : undefined,
          partnerId: ord.partnerId ? String(ord.partnerId) : undefined,
          partnerName: ord.partnerName ? String(ord.partnerName) : undefined,
          partnerPhoto: rawPartnerPhoto ? String(rawPartnerPhoto) : undefined,
          riderId: riderId || undefined,
          riderName: riderName || undefined,
          riderPhoto: rawRiderPhoto ? String(rawRiderPhoto) : undefined,
          riderMobile: riderMobile || undefined,
          orderSummary: String(ord.summary || `Order #${oid}`),
          orderStatus: String(ord.flowStageLabel || ord.bookingStatus || 'Order Placed'),
          countryCode: String(ord.countryCode || 'AE'),
          createdAtIso: String(ord.createdAtIso || new Date().toISOString()),
          updatedAtIso: String(
            ord.deliveredAt || ord.acceptedAt || ord.createdAtIso || new Date().toISOString()
          ),
        });
        if (!roomsEqual(nextRooms[oid], merged)) {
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
    if (!roomsEqual(nextRooms[oid], merged)) {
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
  const prev = state.rooms[cleanId];
  const merged = mergeRoom(prev, { ...patch, orderId: cleanId });
  if (!roomsEqual(prev, merged)) {
    writeState({
      ...state,
      rooms: {
        ...state.rooms,
        [cleanId]: merged,
      },
    });
  }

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

/**
 * Batch upsert rooms without causing redundant writes or re-render loops.
 */
export function ensureOrderGroupChatRooms(
  patches: Array<Partial<OrderGroupChatRoom> & { orderId: string }>,
  options?: { skipRemote?: boolean }
): void {
  if (!patches.length) return;
  const state = readState();
  let changed = false;
  const nextRooms = { ...state.rooms };
  const changedList: OrderGroupChatRoom[] = [];
  for (const patch of patches) {
    const cleanId = String(patch?.orderId || '').trim();
    if (!cleanId) continue;
    const prev = nextRooms[cleanId];
    const merged = mergeRoom(prev, { ...patch, orderId: cleanId });
    if (!roomsEqual(prev, merged)) {
      nextRooms[cleanId] = merged;
      changedList.push(merged);
      changed = true;
    }
  }
  if (changed) {
    writeState({ ...state, rooms: nextRooms });
    if (!options?.skipRemote && typeof window !== 'undefined') {
      for (const room of changedList) {
        void fetch('/api/order-group-chats/upsert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ room }),
        }).catch(() => {
          // non-fatal background sync
        });
      }
    }
  }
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
  onDelivered?: (msg: OrderGroupChatMessage) => void;
  onError?: (errMessage: string) => void;
}): OrderGroupChatMessage {
  const orderId = String(params.orderId || '').trim();
  const nowIso = new Date().toISOString();
  const normalizedRole = normalizeChatRole(params.senderRole);
  const msg: OrderGroupChatMessage = {
    id: `ogm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    orderId,
    senderRole: normalizedRole,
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
  // Sender has obviously read their own conversation up to this sent message
  markOrderChatRead(orderId, normalizedRole, params.senderId, Date.parse(nowIso) || Date.now());

  if (typeof window !== 'undefined' && orderId) {
    const postOnce = async (): Promise<{
      ok: boolean;
      error?: string;
      room?: OrderGroupChatRoom;
      message?: OrderGroupChatMessage;
    }> => {
      const res = await fetch(`/api/order-group-chats/${encodeURIComponent(orderId)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...msg,
          roomMeta: room,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        room?: OrderGroupChatRoom;
        message?: OrderGroupChatMessage;
      } | null;
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          error: json?.error || `Server error (HTTP ${res.status})`,
        };
      }
      return { ok: true, room: json.room, message: json.message };
    };

    void (async () => {
      try {
        let result = await postOnce();
        if (!result.ok) {
          // One automatic retry after short pause for transient mobile drops
          await new Promise((r) => window.setTimeout(r, 800));
          result = await postOnce();
        }
        if (!result.ok) {
          params.onError?.(result.error || 'Message could not reach the server. Please retry.');
          return;
        }
        const latest = readState();
        const nextRoom = result.room
          ? mergeRoom(latest.rooms[orderId], result.room)
          : latest.rooms[orderId];
        const nextMsgs = result.message
          ? mergeMessages(latest.messagesByOrderId[orderId] || [], [result.message])
          : latest.messagesByOrderId[orderId] || [];
        writeState({
          rooms: nextRoom ? { ...latest.rooms, [orderId]: nextRoom } : latest.rooms,
          messagesByOrderId: { ...latest.messagesByOrderId, [orderId]: nextMsgs },
        });
        params.onDelivered?.(result.message || msg);
      } catch {
        params.onError?.('Network issue sending message. Check internet connection.');
      }
    })();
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
      const res = await fetch('/api/order-group-chats', { cache: 'no-store' });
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
      writeState({ rooms: nextRooms, messagesByOrderId: nextMsgs }, { broadcastLocal: false });
    } catch {
      // ignore network error
    } finally {
      hydrationInFlight = null;
    }
  })();

  return hydrationInFlight;
}

let groupChatSseUnsub: (() => void) | null = null;
let groupChatReconnectUnsub: (() => void) | null = null;
let groupChatBroadcastChannel: BroadcastChannel | null = null;
let groupChatPageHideBound = false;

function ensureFallbackPollRunning() {
  if (typeof window === 'undefined') return;
  if (fallbackPollTimer !== null) return;
  fallbackPollTimer = window.setInterval(() => {
    if (activeChatViewCount <= 0) {
      if (fallbackPollTimer !== null) {
        window.clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
      return;
    }
    if (!document.hidden) {
      void hydrateOrderGroupChatsFromServer(true);
    }
  }, 4000);
}

function stopFallbackPollIfIdle() {
  if (activeChatViewCount <= 0 && fallbackPollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(fallbackPollTimer);
    fallbackPollTimer = null;
  }
}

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
        writeState(
          {
            ...cur,
            rooms: {
              ...cur.rooms,
              [oid]: mergeRoom(cur.rooms[oid], parsed.room),
            },
          },
          { broadcastLocal: false }
        );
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
        const hadRoom = Boolean(cur.rooms[oid]);
        const nextRoom = parsed.room
          ? mergeRoom(cur.rooms[oid], parsed.room)
          : mergeRoom(cur.rooms[oid], { orderId: oid, updatedAtIso: parsed.message.createdAtIso });
        writeState(
          {
            rooms: {
              ...cur.rooms,
              [oid]: nextRoom,
            },
            messagesByOrderId: {
              ...cur.messagesByOrderId,
              [oid]: mergeMessages(cur.messagesByOrderId[oid] || [], [parsed.message]),
            },
          },
          { broadcastLocal: false }
        );
        if (!hadRoom && !parsed.room) {
          void hydrateOrderGroupChatsFromServer(true);
        }
      } catch {
        // ignore
      }
    },
  });

  groupChatReconnectUnsub?.();
  groupChatReconnectUnsub = subscribeSseReconnect(({ isReconnect }) => {
    if (isReconnect) {
      void hydrateOrderGroupChatsFromServer(true);
    }
  });

  try {
    if (!groupChatBroadcastChannel && typeof BroadcastChannel !== 'undefined') {
      groupChatBroadcastChannel = new BroadcastChannel(GROUP_CHAT_BC_NAME);
      groupChatBroadcastChannel.onmessage = () => {
        memoryState = mergeStates(readState(), readFromLocalStorage());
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
        groupChatReconnectUnsub?.();
        groupChatReconnectUnsub = null;
        if (groupChatBroadcastChannel) {
          try {
            groupChatBroadcastChannel.close();
          } catch {
            // ignore
          }
          groupChatBroadcastChannel = null;
        }
        if (fallbackPollTimer !== null) {
          window.clearInterval(fallbackPollTimer);
          fallbackPollTimer = null;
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
    activeChatViewCount += 1;
    ensureRealtimeSubscription();
    ensureFallbackPollRunning();

    const refreshLocal = () => {
      setState(seedRoomsFromLocalOrderStores(readState()));
    };
    refreshLocal();
    void hydrateOrderGroupChatsFromServer(true);

    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === GROUP_CHAT_STORAGE_KEY ||
        e.key === 'sc_service_finance_ledger_v1' ||
        e.key === 'sc_delivery_boy_dispatch_v1'
      ) {
        if (e.key === GROUP_CHAT_STORAGE_KEY) {
          memoryState = mergeStates(readState(), readFromLocalStorage());
        }
        refreshLocal();
      }
    };
    const onCustom = () => refreshLocal();
    const onFinanceOrDispatch = () => {
      const seeded = seedRoomsFromLocalOrderStores(readState());
      setState(seeded);
    };
    const onVisibilityChange = () => {
      if (!document.hidden) {
        void hydrateOrderGroupChatsFromServer(true);
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(GROUP_CHAT_EVENT, onCustom);
    window.addEventListener('sc-service-finance-updated', onFinanceOrDispatch);
    window.addEventListener('sc-delivery-boy-updated', onFinanceOrDispatch);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      activeChatViewCount = Math.max(0, activeChatViewCount - 1);
      stopFallbackPollIfIdle();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(GROUP_CHAT_EVENT, onCustom);
      window.removeEventListener('sc-service-finance-updated', onFinanceOrDispatch);
      window.removeEventListener('sc-delivery-boy-updated', onFinanceOrDispatch);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const roomList = Object.values(state.rooms).sort(
    (a, b) =>
      Date.parse(b.updatedAtIso || b.createdAtIso || '') -
      Date.parse(a.updatedAtIso || a.createdAtIso || '')
  );

  return {
    rooms: state.rooms,
    roomList,
    messagesByOrderId: state.messagesByOrderId,
  };
}

const CHAT_READ_STORAGE_KEY = 'sc_order_chat_read_ts_v1';
const CHAT_READ_EVENT = 'sc-order-chat-read-updated';

function readKeyForViewer(viewerRole: string, viewerId?: string): string {
  const cleanId = String(viewerId || 'default').trim().toLowerCase() || 'default';
  return `${String(viewerRole || 'customer').toLowerCase()}:${cleanId}`;
}

function readAllChatReadMaps(): Record<string, Record<string, number>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHAT_READ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Record<string, number>>) : {};
  } catch {
    return {};
  }
}

export function getChatReadMap(viewerRole: string, viewerId?: string): Record<string, number> {
  const all = readAllChatReadMaps();
  const key = readKeyForViewer(viewerRole, viewerId);
  return all[key] && typeof all[key] === 'object' ? all[key] : {};
}

export function parseChatMessageMs(msg?: OrderGroupChatMessage | null): number {
  if (!msg) return 0;
  const parsed = Date.parse(msg.createdAtIso || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getRoomLatestMessage(
  messages: OrderGroupChatMessage[]
): OrderGroupChatMessage | undefined {
  if (!messages || messages.length === 0) return undefined;
  let latest = messages[0];
  let latestMs = parseChatMessageMs(latest);
  for (let i = 1; i < messages.length; i += 1) {
    const candidate = messages[i];
    const ms = parseChatMessageMs(candidate);
    if (ms >= latestMs) {
      latest = candidate;
      latestMs = ms;
    }
  }
  return latest;
}

export function getRoomLastActivityMs(
  room: OrderGroupChatRoom,
  messages: OrderGroupChatMessage[]
): number {
  let lastMsgMs = 0;
  if (messages && messages.length > 0) {
    for (const m of messages) {
      const ms = parseChatMessageMs(m);
      if (ms > lastMsgMs) lastMsgMs = ms;
    }
  }
  const roomUpdatedMs = Date.parse(room.updatedAtIso || room.createdAtIso || '');
  return Math.max(lastMsgMs, Number.isFinite(roomUpdatedMs) ? roomUpdatedMs : 0);
}

export function getRoomUnreadCount(
  messages: OrderGroupChatMessage[],
  viewerRole: 'customer' | 'partner' | 'delivery' | 'admin',
  lastReadMs: number
): number {
  if (!messages || messages.length === 0) return 0;
  const normalizedViewer = normalizeChatRole(viewerRole);
  let count = 0;
  for (const m of messages) {
    if (normalizeChatRole(m.senderRole) === normalizedViewer) continue;
    const ms = parseChatMessageMs(m);
    if (ms > lastReadMs || (lastReadMs === 0 && ms === 0)) {
      count += 1;
    }
  }
  return count;
}

export function markOrderChatRead(
  orderId: string,
  viewerRole: string,
  viewerId?: string,
  readAtMs?: number,
  maxMessageMs?: number
): void {
  if (typeof window === 'undefined' || !orderId) return;
  const key = readKeyForViewer(normalizeChatRole(viewerRole), viewerId);
  const all = readAllChatReadMaps();
  const existingMap = all[key] && typeof all[key] === 'object' ? all[key] : {};
  const nextTs = Math.max(existingMap[orderId] || 0, readAtMs ?? Date.now(), maxMessageMs || 0);
  if (existingMap[orderId] === nextTs) return;
  all[key] = { ...existingMap, [orderId]: nextTs };
  try {
    window.localStorage.setItem(CHAT_READ_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(CHAT_READ_EVENT, { detail: { orderId, key } }));
}

export function useOrderChatUnreadCounts(
  viewerRole: 'customer' | 'partner' | 'delivery' | 'admin',
  viewerId?: string,
  serviceFilter?: string | string[],
  filterOptions?: OrderChatFilterOptions
): {
  readMap: Record<string, number>;
  unreadByOrderId: Record<string, number>;
  totalUnread: number;
  markRead: (orderId: string, readAtMs?: number, maxMessageMs?: number) => void;
} {
  const { roomList, messagesByOrderId } = useOrderGroupChats();
  const normalizedViewer = normalizeChatRole(viewerRole);
  const [readMap, setReadMap] = useState<Record<string, number>>(() =>
    getChatReadMap(normalizedViewer, viewerId)
  );

  useEffect(() => {
    const syncRead = () => setReadMap(getChatReadMap(normalizedViewer, viewerId));
    syncRead();
    window.addEventListener(CHAT_READ_EVENT, syncRead);
    window.addEventListener('storage', syncRead);
    return () => {
      window.removeEventListener(CHAT_READ_EVENT, syncRead);
      window.removeEventListener('storage', syncRead);
    };
  }, [normalizedViewer, viewerId]);

  const matchedRooms = filterOrderChatRooms(roomList, normalizedViewer, serviceFilter, filterOptions);

  const unreadByOrderId: Record<string, number> = {};
  let totalUnread = 0;

  for (const room of matchedRooms) {
    const msgs = messagesByOrderId[room.orderId] || [];
    const unread = getRoomUnreadCount(msgs, normalizedViewer, readMap[room.orderId] || 0);
    unreadByOrderId[room.orderId] = unread;
    totalUnread += unread;
  }

  return {
    readMap,
    unreadByOrderId,
    totalUnread,
    markRead: (orderId: string, readAtMs?: number, maxMessageMs?: number) =>
      markOrderChatRead(orderId, normalizedViewer, viewerId, readAtMs, maxMessageMs),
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
