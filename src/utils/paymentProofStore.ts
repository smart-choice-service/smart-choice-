import { useEffect, useState } from 'react';

export type PaymentProofStatus = 'Pending Review' | 'Verified' | 'Rejected';

export interface PaymentProofRecord {
  id: string;
  serviceId: string;
  serviceLabel: string;
  customerName: string;
  customerPhone?: string;
  countryCode: string;
  currencyCode: string;
  amount: number;
  paymentMethod: string;
  orderId?: string;
  referenceNote?: string;
  photoDataUrl: string;
  captureSource: 'camera' | 'gallery';
  status: PaymentProofStatus;
  adminNote?: string;
  createdAt: string;
  createdAtIso: string;
}

const STORAGE_KEY = 'sc_payment_proofs_v1';
export const PAYMENT_PROOFS_UPDATED_EVENT = 'sc-payment-proofs-updated';

let hydratedFromServer = false;

function safeReadProofs(): PaymentProofRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PaymentProofRecord[]) : [];
  } catch {
    return [];
  }
}

function safeWriteProofs(records: PaymentProofRecord[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = records.slice(0, 80);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // If localStorage quota is tight, keep fewer photo records locally
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed.slice(0, 25)));
    } catch {
      // ignore storage quota errors; server DB still holds records
    }
  }
  window.dispatchEvent(new CustomEvent(PAYMENT_PROOFS_UPDATED_EVENT));
}

export function getPaymentProofs(): PaymentProofRecord[] {
  return safeReadProofs();
}

export async function compressPaymentProofImage(file: File): Promise<string> {
  const readAsDataUrl = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read selected photo.'));
      };
      reader.onerror = () => reject(new Error('Could not read selected photo.'));
      reader.readAsDataURL(file);
    });

  const rawUrl = await readAsDataUrl();
  if (typeof document === 'undefined') return rawUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 960;
        let width = img.naturalWidth || img.width || maxDim;
        let height = img.naturalHeight || img.height || maxDim;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve(compressed && compressed.length < rawUrl.length ? compressed : rawUrl);
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export async function hydratePaymentProofsFromServer(): Promise<PaymentProofRecord[]> {
  if (typeof window === 'undefined') return [];
  try {
    const res = await fetch('/api/payment-proofs', { credentials: 'include' });
    if (!res.ok) return safeReadProofs();
    const data = (await res.json()) as { proofs?: PaymentProofRecord[] };
    if (!Array.isArray(data.proofs)) return safeReadProofs();

    const local = safeReadProofs();
    const byId = new Map<string, PaymentProofRecord>();
    for (const item of data.proofs) {
      if (item && item.id) byId.set(item.id, item);
    }
    for (const item of local) {
      if (item && item.id && !byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''))
    );
    hydratedFromServer = true;
    safeWriteProofs(merged);
    return merged;
  } catch {
    return safeReadProofs();
  }
}

export function addPaymentProof(input: {
  serviceId: string;
  serviceLabel: string;
  customerName: string;
  customerPhone?: string;
  countryCode: string;
  currencyCode: string;
  amount: number;
  paymentMethod: string;
  orderId?: string;
  referenceNote?: string;
  photoDataUrl: string;
  captureSource: 'camera' | 'gallery';
}): PaymentProofRecord {
  const nowIso = new Date().toISOString();
  const record: PaymentProofRecord = {
    id: `PRF-${Date.now().toString().slice(-7)}-${Math.floor(100 + Math.random() * 899)}`,
    serviceId: (input.serviceId || 'general').toLowerCase(),
    serviceLabel: input.serviceLabel || 'Smart Choice',
    customerName: input.customerName.trim() || 'Customer',
    customerPhone: input.customerPhone?.trim() || undefined,
    countryCode: (input.countryCode || 'AE').toUpperCase(),
    currencyCode: (input.currencyCode || 'AED').toUpperCase(),
    amount: Math.max(0, Number(input.amount) || 0),
    paymentMethod: input.paymentMethod || 'Company Bank',
    orderId: input.orderId?.trim() || undefined,
    referenceNote: input.referenceNote?.trim() || undefined,
    photoDataUrl: input.photoDataUrl,
    captureSource: input.captureSource,
    status: 'Pending Review',
    createdAt: new Date(nowIso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAtIso: nowIso,
  };

  const current = safeReadProofs();
  safeWriteProofs([record, ...current.filter((p) => p.id !== record.id)]);

  if (typeof window !== 'undefined') {
    void fetch('/api/payment-proofs', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    }).catch(() => {
      // Offline / local fallback already saved
    });
  }

  return record;
}

export function updatePaymentProofStatus(
  id: string,
  status: PaymentProofStatus,
  adminNote?: string
): PaymentProofRecord | null {
  let updated: PaymentProofRecord | null = null;
  const current = safeReadProofs();
  const next = current.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      status,
      adminNote: adminNote !== undefined ? adminNote : item.adminNote,
    };
    return updated;
  });
  safeWriteProofs(next);

  if (typeof window !== 'undefined') {
    void fetch(`/api/payment-proofs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNote }),
    }).catch(() => {
      // ignore offline error
    });
  }

  return updated;
}

export function deletePaymentProof(id: string): void {
  const current = safeReadProofs();
  safeWriteProofs(current.filter((item) => item.id !== id));

  if (typeof window !== 'undefined') {
    void fetch(`/api/payment-proofs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    }).catch(() => {
      // ignore offline error
    });
  }
}

export function usePaymentProofs(): PaymentProofRecord[] {
  const [proofs, setProofs] = useState<PaymentProofRecord[]>(() => safeReadProofs());

  useEffect(() => {
    const sync = () => setProofs(safeReadProofs());
    if (!hydratedFromServer) {
      void hydratePaymentProofsFromServer();
    }
    window.addEventListener(PAYMENT_PROOFS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PAYMENT_PROOFS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return proofs;
}
