import { BRAND_LOGO_URL } from '../data/servicesData';

export const COMPANY_NAME = 'SMART CHOICE SERVICES';
export const COMPANY_TAGLINE = 'Trusted Multi-Service Platform • Official Bill & Tax Invoice';
export const COMPANY_LOGO_URL = BRAND_LOGO_URL;

export interface ServiceBillMeta {
  serviceId: string;
  label: string;
  shortLabel: string;
  prefix: string;
  accentHex: string;
}

const SERVICE_BILL_META_MAP: Record<string, ServiceBillMeta> = {
  eats: {
    serviceId: 'eats',
    label: 'Smart Choice EATS',
    shortLabel: 'EATS',
    prefix: 'EAT',
    accentHex: '#FF6B35',
  },
  mart: {
    serviceId: 'mart',
    label: 'Smart Choice MART',
    shortLabel: 'MART',
    prefix: 'MRT',
    accentHex: '#10B981',
  },
  spa: {
    serviceId: 'spa',
    label: 'SPA CENTER & Home Salon',
    shortLabel: 'SPA CENTER',
    prefix: 'SPA',
    accentHex: '#EC4899',
  },
  marketplace: {
    serviceId: 'marketplace',
    label: 'Smart Choice MARKETPLACE',
    shortLabel: 'MARKETPLACE',
    prefix: 'MKT',
    accentHex: '#6366F1',
  },
  taxi: {
    serviceId: 'taxi',
    label: 'TAXI SERVICE',
    shortLabel: 'TAXI SERVICE',
    prefix: 'TAX',
    accentHex: '#F59E0B',
  },
  delivery: {
    serviceId: 'delivery',
    label: 'DELIVERY BOY Express',
    shortLabel: 'DELIVERY BOY',
    prefix: 'DLV',
    accentHex: '#EAB308',
  },
  homeservices: {
    serviceId: 'homeservices',
    label: 'HOME SERVICE Pros',
    shortLabel: 'HOME SERVICE',
    prefix: 'HMS',
    accentHex: '#0EA5E9',
  },
  drive: {
    serviceId: 'drive',
    label: 'SMART DRIVE Logistics',
    shortLabel: 'SMART DRIVE',
    prefix: 'DRV',
    accentHex: '#FF6B00',
  },
};

export function getServiceBillMeta(serviceId?: string | null): ServiceBillMeta {
  const key = String(serviceId || 'drive')
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, '');
  if (key === 'eats' || key === 'smarteats' || key === 'food') return SERVICE_BILL_META_MAP.eats;
  if (key === 'mart' || key === 'grocery') return SERVICE_BILL_META_MAP.mart;
  if (key === 'spa' || key === 'spacenter' || key === 'spasalon') return SERVICE_BILL_META_MAP.spa;
  if (key === 'marketplace' || key === 'market') return SERVICE_BILL_META_MAP.marketplace;
  if (key === 'taxi' || key === 'taxiservice') return SERVICE_BILL_META_MAP.taxi;
  if (key === 'delivery' || key === 'deliveryboy') return SERVICE_BILL_META_MAP.delivery;
  if (key === 'homeservices' || key === 'homeservice') return SERVICE_BILL_META_MAP.homeservices;
  return SERVICE_BILL_META_MAP.drive;
}

let cachedLogoDataUrl: string | null = null;
let logoLoadPromise: Promise<string | null> | null = null;

export async function loadCompanyLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (logoLoadPromise) return logoLoadPromise;
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  logoLoadPromise = new Promise<string | null>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = Math.max(64, img.naturalWidth || 160);
          const h = Math.max(64, img.naturalHeight || 160);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/png');
          cachedLogoDataUrl = dataUrl;
          resolve(dataUrl);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = COMPANY_LOGO_URL;
    } catch {
      resolve(null);
    }
  });

  return logoLoadPromise;
}
