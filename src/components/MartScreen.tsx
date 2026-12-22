import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EatsMartBottomNav,
  type EatsMartNavTab,
  EatsMartTopBar,
  ProfileRiderSectionCard,
} from './EatsMartChrome';
import { generateServiceBillPdf, type ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { WalletAddFundsModal, WalletTopUpHistoryList } from './WalletAddFundsModal';
import { CustomerRangeDebugBanner } from './CustomerRangeDebugBanner';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { CountryItem } from '../data/countriesData';
import {
  getCitiesForCountry,
  getDefaultCoordsForCountry,
} from '../data/countryCityAreasData';
import {
  MART_CATEGORIES,
  MART_IMAGES,
  MART_PRODUCTS,
  MartCategory,
  MartOrderItemSnapshot,
  MartOrderRecord,
  MartOrderStatus,
  MartOrderStatusEvent,
  MartProduct,
} from '../data/martData';
import { clampBannerDisplaySeconds, ServiceItem } from '../data/servicesData';
import { AuthSession, getAuthSession, getPartnerAccounts } from '../utils/authStorage';
import { auth } from '../firebase';
import {
  getApprovedProvidersForService,
  useBalanceVisibilityControl,
  useGlobalAccountVisibility,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { useServiceAppBanner } from '../utils/adminServicesStore';
import {
  createSevenDayWindow,
  getNewBusinessPromoStatus,
  sortWithSevenDayTop,
} from '../utils/newBusinessPromo';
import { usePartnerPortal } from '../utils/partnerPortalStore';
import { playIphoneBellSound } from '../utils/notificationSound';
import {
  buildPartnerIdAliasSet,
  doesPendingOrderMatchPartner,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
  markPartnerOrderAlerted,
  resolveAssignedPartner,
  subscribeIncomingServiceOrders,
} from '../utils/realtimeOrderSync';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  ensureCountryPartnerAvailabilityWithServer,
  getCountryPaymentLabels,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getServiceFinanceState,
  openCustomerRatingModal,
  recordServiceOrderToFinanceLedger,
  ServiceFinanceOrderRecord,
  setOrderLiveTrackingStage,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  calculateDeliveryCharge,
  useDeliveryBoyStore,
} from '../utils/deliveryBoyStore';
import {
  extractCityFromText,
  getCustomerOrdersCountryBanner,
  isSameCountry,
  normalizeCountryIso,
} from '../utils/countryMatching';
import { CustomerBonusReferralCard } from './CustomerBonusReferralCard';
import {
  creditSuperAppWalletAllowed,
  debitSuperAppWalletWithdraw,
  getSuperAppWalletState,
  processSuperAppCustomerPayment,
  reconcileSuperAppCustomerWallet,
  SUPERAPP_WALLET_UPDATED_EVENT,
  type SuperAppWalletTx,
} from '../utils/customerWalletLedger';
import { SERVICE_ORDERS_STORAGE_KEY, StoredServiceOrder } from './AppSecondaryTabs';
import { CompanyPaymentBanner } from './CompanyPaymentBanner';
import {
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { CustomerAssignedRiderCard } from './CustomerAssignedRiderCard';
import { CustomerPaymentProofBox } from './CustomerPaymentProofBox';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';
import { OrderGroupChatView } from './OrderGroupChatView';
import { PartnerAccountShell } from './PartnerAccountShell';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { ResilientImage } from './ResilientImage';
import {
  LocationPinCard,
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';

interface MartScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

type MartBottomTab = 'home' | 'categories' | 'cart' | 'chat' | 'orders' | 'wallet' | 'profile';
type ProfileSubMode = 'account' | 'saved';
type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'rating';

const MART_ORDERS_KEY = 'sc_mart_orders_v1';
const MART_CUSTOM_PRODUCTS_KEY = 'sc_mart_custom_products_v1';
const MART_WISHLIST_KEY = 'sc_mart_wishlist_v1';
const MART_CART_KEY = 'sc_mart_cart_v1';
const MART_CARDS_KEY = 'sc_mart_cards_v1';
const MART_ACCOUNT_KEY = 'sc_mart_account_v1';
const WITHDRAW_HISTORY_KEY = 'sc_wallet_withdraws_v1';

const BASE_DELIVERY_FEE = 20.0;
const FREE_DELIVERY_THRESHOLD = 250.0;

const ORDER_STEPS: Array<{
  key: MartOrderStatus;
  label: string;
  detail: string;
  icon: string;
}> = [
  {
    key: 'pending',
    label: 'Pending',
    detail: 'Waiting for Mart Partner to accept',
    icon: 'hourglass_top',
  },
  {
    key: 'confirmed',
    label: 'Accepted',
    detail: 'Order accepted by Mart hub',
    icon: 'check_circle',
  },
  {
    key: 'packing',
    label: 'Packing',
    detail: 'Items packed & quality sealed',
    icon: 'inventory_2',
  },
  {
    key: 'dispatched',
    label: 'Dispatched',
    detail: 'Rider picked up parcel',
    icon: 'two_wheeler',
  },
  {
    key: 'out_for_delivery',
    label: 'Out for Delivery',
    detail: 'Rider near your GPS pin',
    icon: 'local_shipping',
  },
  {
    key: 'delivered',
    label: 'Delivered',
    detail: 'Handed over at doorstep',
    icon: 'home',
  },
];

const CATEGORY_CARDS: Array<{
  category: Exclude<MartCategory, 'All'>;
  kicker: string;
  subtitle: string;
  imageUrl: string;
}> = [
  {
    category: 'Fresh Groceries',
    kicker: '20 mins · Best Value',
    subtitle: 'Farm Eggs, Milk & Pantry',
    imageUrl: MART_IMAGES.groceries,
  },
  {
    category: 'Mobile Accessories',
    kicker: '65W & ANC · Tech Pick',
    subtitle: 'Chargers, Audio & Power',
    imageUrl: MART_IMAGES.mobileTech,
  },
  {
    category: 'Beauty & Personal Care',
    kicker: 'Top Rated · Glass Seal',
    subtitle: 'Skincare, Serum & Parfum',
    imageUrl: MART_IMAGES.beauty,
  },
  {
    category: 'Apparel & Essentials',
    kicker: '100% Cotton · Everyday',
    subtitle: 'Polos, Basics & Canvas Tote',
    imageUrl: MART_IMAGES.apparel,
  },
  {
    category: 'Home & Kitchen',
    kicker: 'Artisan · Home Ready',
    subtitle: 'Kettles, Mugs & Trays',
    imageUrl: MART_IMAGES.kitchen,
  },
];

interface CartEntry {
  productId: string;
  qty: number;
  variant: string;
}

type MartWalletTx = SuperAppWalletTx;

interface MartWithdrawRecord {
  id: string;
  method: 'Bank Account' | 'Mobile Payment' | 'Global Payment';
  provider: string;
  accountRef: string;
  amount: number;
  date: string;
  status: 'Processing' | 'Approved';
}

interface MartSavedCard {
  id: string;
  brand: 'Visa' | 'Mastercard';
  last4: string;
  expiry: string;
  holder: string;
  isDefault: boolean;
}

function resizeProductPhoto(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) {
    return Promise.reject(new Error('Photo exceeds 8MB (8MP) maximum limit. Please select a photo from 50KB to 8MB.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read photo.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('Empty image.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const naturalW = img.naturalWidth || img.width || 1;
          const naturalH = img.naturalHeight || img.height || 1;
          const mpScale = naturalW * naturalH > 8_000_000 ? Math.sqrt(8_000_000 / (naturalW * naturalH)) : 1;
          const dimScale = Math.min(1, 1080 / Math.max(naturalW, naturalH));
          const scale = Math.min(mpScale, dimScale);
          const width = Math.max(1, Math.round(naturalW * scale));
          const height = Math.max(1, Math.round(naturalH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        } catch {
          resolve(raw);
        }
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

function MartBrandEmblem({ size = 'sm' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'lg'
      ? 'w-14 h-14 text-[11px]'
      : size === 'md'
        ? 'w-11 h-11 text-[9px]'
        : 'w-9 h-9 text-[8px]';
  return (
    <div
      className={`${dims} rounded-full bg-gradient-to-br from-[#FF6B35] via-[#F59E0B] to-[#D97706] border-2 border-[#FEF3C7] shadow-sm flex flex-col items-center justify-center text-white font-black leading-none shrink-0 select-none`}
      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
    >
      <span>SMART</span>
      <span className="tracking-tighter opacity-95 mt-0.5">MART</span>
    </div>
  );
}

export function MartScreen({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: MartScreenProps) {
  const {
    selectedCountry,
    selectedCurrency,
    selectedFlag,
    formatPrice,
  } = useGlobalCurrency();
  const { t: at } = useAppTranslations();

  const partnerSession =
    session.activeRole === 'partner' ? session.partnersByService[service.id] : undefined;

  const [bottomTab, setBottomTab] = useState<MartBottomTab>('home');
  const { totalUnread: martUnreadChatCount } = useOrderChatUnreadCounts(
    'customer',
    session.customer?.id || session.customer?.email || 'customer',
    'mart'
  );
  const [profileSubMode, setProfileSubMode] = useState<ProfileSubMode>('account');
  const martTabHistRef = useRef<MartBottomTab[]>([]);
  const martLastTabRef = useRef<MartBottomTab>('home');
  const martSkipHistRef = useRef(false);
  useEffect(() => {
    if (martLastTabRef.current !== bottomTab) {
      if (!martSkipHistRef.current) {
        const prev = martLastTabRef.current;
        if (martTabHistRef.current[martTabHistRef.current.length - 1] !== prev) {
          martTabHistRef.current = [...martTabHistRef.current.slice(-19), prev];
        }
      }
      martSkipHistRef.current = false;
      martLastTabRef.current = bottomTab;
    }
  }, [bottomTab]);
  const [selectedCategory, setSelectedCategory] = useState<MartCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');

  const [ordersFilter, setOrdersFilter] = useState<BookingStatusFilter>('all');
  const [partnerOrdersFilter] = useState<BookingStatusFilter>('all');
  const [selectedGroupChatOrderId, setSelectedGroupChatOrderId] = useState<string | null>(null);

  const { panel } = useSuperAdminPanel();
  const portal = usePartnerPortal();
  const finance = useServiceFinance();
  const mapsConfig = useGoogleMapsClientConfig();
  const [showMartStoresMap, setShowMartStoresMap] = useState(false);
  const [expandedMapOrderId, setExpandedMapOrderId] = useState<string | null>(null);
  const placeOrderLockRef = useRef(false);
  useEffect(() => {
    void hydratePartnerRegistrationsFromServer({ summary: true });
  }, []);
  const martRule = finance.rules.mart;
  const countryPay = getCountryPaymentLabels(selectedCountry.code);

  const approvedMartStores = useMemo(
    () => getApprovedProvidersForService(panel.providers, 'mart', selectedCountry.code),
    [panel.providers, selectedCountry.code]
  );

  const [customProducts, setCustomProducts] = useState<MartProduct[]>(() => {
    try {
      const raw = localStorage.getItem(MART_CUSTOM_PRODUCTS_KEY);
      return raw ? (JSON.parse(raw) as MartProduct[]) : [];
    } catch {
      return [];
    }
  });

  const partnerPortalProducts = useMemo<MartProduct[]>(() => {
    const activeCode = (selectedCountry.code || 'AE').trim().toUpperCase();
    return (portal.catalogByService.mart || [])
      .filter(
        (item) =>
          item.available !== false &&
          (!item.countryCode || item.countryCode.trim().toUpperCase() === activeCode)
      )
      .map((item) => {
        const disc = Number(item.discountPct || 0);
        const finalPrice =
          disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
        return {
          id: item.id,
          category:
            item.category === 'Mobile Accessories' ||
            item.category === 'Beauty & Personal Care' ||
            item.category === 'Apparel & Essentials' ||
            item.category === 'Home & Kitchen'
              ? item.category
              : 'Fresh Groceries',
          brand: item.serviceLocation || 'Smart Choice Mart',
          name: item.name,
          unit: item.serviceTime || item.durationLabel || '1 Unit · Fresh Stock',
          description: item.details || item.offerText || 'Freshly stocked quality product.',
          priceAmount: finalPrice,
          ...(disc > 0 ? { originalPriceAmount: item.price } : {}),
          rating: '5.0',
          reviewsCount: 1,
          eta: '25 mins',
          stock: item.stock ?? 20,
          variants: ['Standard Pack', 'Value Bundle'],
          highlights: [item.offerText || 'Quality Checked', 'Express Dispatch', 'In Stock'],
          imageUrl: item.photos?.[0] || MART_IMAGES.groceries,
          createdAt: item.createdAt,
          featuredUntil: item.featuredUntil,
        };
      });
  }, [portal.catalogByService.mart, selectedCountry.code]);

  const allProducts = useMemo(
    () =>
      sortWithSevenDayTop(
        [...partnerPortalProducts, ...customProducts, ...MART_PRODUCTS],
        (p) => p
      ),
    [partnerPortalProducts, customProducts]
  );

  const [cart, setCart] = useState<Record<string, CartEntry>>(() => {
    try {
      const raw = localStorage.getItem(MART_CART_KEY);
      if (raw) return JSON.parse(raw) as Record<string, CartEntry>;
    } catch {
      // ignore
    }
    return {};
  });

  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MART_WISHLIST_KEY);
      return raw ? (JSON.parse(raw) as string[]) : ['mart-p2', 'mart-p3'];
    } catch {
      return ['mart-p2', 'mart-p3'];
    }
  });

  const [orders, setOrders] = useState<MartOrderRecord[]>(() => {
    try {
      const raw = localStorage.getItem(MART_ORDERS_KEY);
      return raw ? (JSON.parse(raw) as MartOrderRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Account & Profile State (Name, Mobile, Email, Address, Photo)
  const [accountName, setAccountName] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string };
        if (parsed.name) return parsed.name;
      }
    } catch {
      // ignore
    }
    return session.customer?.name || partnerSession?.name || 'Smart Choice Member';
  });

  const [email, setEmail] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { email?: string };
        if (parsed.email) return parsed.email;
      }
    } catch {
      // ignore
    }
    return 'member@smartchoice.app';
  });

  const [profilePhoto, setProfilePhoto] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { photoUrl?: string };
        if (parsed.photoUrl) return parsed.photoUrl;
      }
    } catch {
      // ignore
    }
    return session.customer?.photoUrl || partnerSession?.photoUrl || '';
  });

  const [city, setCity] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { city?: string };
        if (parsed.city && extractCityFromText(parsed.city, selectedCountry.code)) {
          return parsed.city;
        }
      }
    } catch {
      // ignore
    }
    return getCitiesForCountry(selectedCountry.code)[0]?.name || selectedCountry.name;
  });

  const [area, setArea] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { area?: string };
        if (parsed.area && parsed.area !== 'F-7 / Gulshan Block 13D') return parsed.area;
      }
    } catch {
      // ignore
    }
    return getCitiesForCountry(selectedCountry.code)[0]?.areas?.[0]?.name || 'City Center';
  });

  const [building, setBuilding] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { building?: string };
        if (parsed.building) return parsed.building;
      }
    } catch {
      // ignore
    }
    return 'Street 4, House 14';
  });

  const [address, setAddress] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { address?: string };
        if (parsed.address && parsed.address !== 'Street 4, House 14, Islamabad') {
          return parsed.address;
        }
      }
    } catch {
      // ignore
    }
    const defaultCity =
      getCitiesForCountry(selectedCountry.code)[0]?.name || selectedCountry.name;
    return `${defaultCity}, ${selectedCountry.name}`;
  });

  const [phone, setPhone] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(MART_ACCOUNT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { phone?: string };
        if (parsed.phone) return parsed.phone;
      }
    } catch {
      // ignore
    }
    return session.customer?.mobile || partnerSession?.mobile || '+92 300 1234567';
  });

  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [paymentModalOrder, setPaymentModalOrder] = useState<PaymentCollectionModalOrder | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const accountCameraInputRef = useRef<HTMLInputElement | null>(null);
  const accountGalleryInputRef = useRef<HTMLInputElement | null>(null);

  // Wallet & Withdraw State (separate per-app Customer Wallet)
  const [walletBalance, setWalletBalance] = useState<number>(
    () => reconcileSuperAppCustomerWallet('mart').balance
  );

  const [walletTxs, setWalletTxs] = useState<MartWalletTx[]>(
    () => reconcileSuperAppCustomerWallet('mart').txs
  );

  const [savedCards, setSavedCards] = useState<MartSavedCard[]>(() => {
    try {
      const raw = localStorage.getItem(MART_CARDS_KEY);
      if (raw) return JSON.parse(raw) as MartSavedCard[];
    } catch {
      // ignore
    }
    return [
      {
        id: 'card-1',
        brand: 'Visa',
        last4: '4821',
        expiry: '08/28',
        holder: session.customer?.name || 'Smart Member',
        isDefault: true,
      },
    ];
  });

  const [customTopUp, setCustomTopUp] = useState('');
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardExpiry, setNewCardExpiry] = useState('');
  const [newCardHolder, setNewCardHolder] = useState('');
  const [showAddCardForm, setShowAddCardForm] = useState(false);

  const [withdraws, setWithdraws] = useState<MartWithdrawRecord[]>(() => {
    try {
      const raw = localStorage.getItem(WITHDRAW_HISTORY_KEY);
      if (raw) return JSON.parse(raw) as MartWithdrawRecord[];
    } catch {
      // ignore
    }
    return [];
  });
  const [wdMethod, setWdMethod] = useState<'bank' | 'mobile' | 'global'>('bank');
  const [wdAmount, setWdAmount] = useState('');
  const [wdErr, setWdErr] = useState<string | null>(null);
  const [bankName, setBankName] = useState('Meezan Bank / HBL');
  const [bankHolder, setBankHolder] = useState('');
  const [bankIban, setBankIban] = useState('');
  const [bankSwift, setBankSwift] = useState('');
  const [mobProvider, setMobProvider] = useState('JazzCash / Easypaisa');
  const [mobNumber, setMobNumber] = useState('');
  const [mobTitle, setMobTitle] = useState('');
  const [globProvider, setGlobProvider] = useState('PayPal');
  const [globCurrency, setGlobCurrency] = useState('USD');
  const [globAccount, setGlobAccount] = useState('');

  // Live GPS Tracking Pin State (exact feature from video!)
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number }>(() =>
    getDefaultCoordsForCountry(selectedCountry.code, selectedCountry.name)
  );
  const [hasUserGpsPin, setHasUserGpsPin] = useState(false);
  const [gpsSyncing, setGpsSyncing] = useState(false);
  const [gpsAutoSync, setGpsAutoSync] = useState(true);
  const [gpsLastSyncText, setGpsLastSyncText] = useState('5s auto-sync');

  // Quick View modal
  const [quickViewProduct, setQuickViewProduct] = useState<MartProduct | null>(null);
  const [quickViewVariant, setQuickViewVariant] = useState<string>('');
  const [quickViewQty, setQuickViewQty] = useState<number>(1);

  // Checkout options
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number>(3);
  const deliveryBoyState = useDeliveryBoyStore();
  void deliveryBoyState.settings;
  const [deliverySlot, setDeliverySlot] = useState<'Express (20–30 mins)' | 'Scheduled Today'>(
    'Express (20–30 mins)'
  );
  const { globalBankEnabled } = useGlobalAccountVisibility();
  const balanceVisibility = useBalanceVisibilityControl();
  const [paymentMethod, setPaymentMethod] = useState<
    'Cash on Delivery' | 'Card' | 'Smart Wallet' | 'Company Bank' | 'Mobile Pay' | 'Global Bank'
  >(martRule.codAllowed ? 'Cash on Delivery' : 'Card');
  useEffect(() => {
    if (!martRule.codAllowed && paymentMethod === 'Cash on Delivery') {
      setPaymentMethod('Card');
    } else if (!globalBankEnabled && paymentMethod === 'Global Bank') {
      setPaymentMethod('Company Bank');
    }
  }, [martRule.codAllowed, globalBankEnabled, paymentMethod]);
  const [orderNotes, setOrderNotes] = useState('');

  const martBanner = useServiceAppBanner('mart');
  const martBannerSlides = useMemo(() => {
    if (!martBanner.enabled) return [];
    const slides: Array<{
      id: string;
      type: 'photo' | 'video';
      src: string;
      poster: string;
    }> = [];
    const customVid = martBanner.videoUrl?.trim() || '';
    const customImg = martBanner.imageUrl?.trim() || '';
    if (martBanner.updatedAt) {
      if (martBanner.mediaType === 'video' && customVid) {
        slides.push({
          id: 'mart-admin-video',
          type: 'video',
          src: customVid,
          poster: customImg || '/assets/services/ad_mart.jpg',
        });
      } else if (customImg) {
        slides.push({
          id: 'mart-admin-photo',
          type: 'photo',
          src: customImg,
          poster: customImg,
        });
      }
    }
    const defaults: Array<{
      id: string;
      type: 'photo' | 'video';
      src: string;
      poster: string;
    }> = [
      {
        id: 'mart-default-video',
        type: 'video',
        src: '/assets/mart_promo_video.mp4',
        poster: '/assets/services/ad_mart.jpg',
      },
      {
        id: 'mart-default-ad',
        type: 'photo',
        src: '/assets/services/ad_mart.jpg',
        poster: '/assets/services/ad_mart.jpg',
      },
      {
        id: 'mart-default-store',
        type: 'photo',
        src: MART_IMAGES.heroStore,
        poster: MART_IMAGES.heroStore,
      },
      {
        id: 'mart-default-svc',
        type: 'photo',
        src: '/assets/services/svc_mart.jpg',
        poster: '/assets/services/svc_mart.jpg',
      },
      {
        id: 'mart-default-groceries',
        type: 'photo',
        src: MART_IMAGES.groceries,
        poster: MART_IMAGES.groceries,
      },
      {
        id: 'mart-default-tech',
        type: 'photo',
        src: MART_IMAGES.mobileTech,
        poster: MART_IMAGES.mobileTech,
      },
    ];
    for (const item of defaults) {
      if (!slides.some((s) => s.src === item.src && s.type === item.type)) {
        slides.push(item);
      }
    }
    return slides;
  }, [martBanner]);
  const [martSlideIdx, setMartSlideIdx] = useState(0);
  const [martVideoErr, setMartVideoErr] = useState(false);
  const martBannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const safeMartSlideIdx = martBannerSlides.length > 0 ? martSlideIdx % martBannerSlides.length : 0;
  const activeMartSlide = martBannerSlides[safeMartSlideIdx] ?? null;

  useEffect(() => {
    setMartVideoErr(false);
  }, [activeMartSlide?.src, activeMartSlide?.type]);

  useEffect(() => {
    if (martBannerSlides.length <= 1 || !activeMartSlide) return;
    const ms =
      activeMartSlide.type === 'video'
        ? clampBannerDisplaySeconds(martBanner.displaySeconds) * 1000
        : 4500;
    const timer = window.setTimeout(() => {
      setMartSlideIdx((prev) => (prev + 1) % martBannerSlides.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [martBannerSlides.length, martSlideIdx, activeMartSlide, martBanner.displaySeconds]);

  useEffect(() => {
    const vid = martBannerVideoRef.current;
    if (!vid || activeMartSlide?.type !== 'video' || martVideoErr) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
  }, [activeMartSlide?.src, activeMartSlide?.type, martVideoErr]);

  // Partner add-product form state
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState(partnerSession?.name || 'Smart Mart Partner');
  const [newProdCategory, setNewProdCategory] =
    useState<Exclude<MartCategory, 'All'>>('Fresh Groceries');
  const [newProdUnit, setNewProdUnit] = useState('1 Pack · Standard');
  const [newProdPrice, setNewProdPrice] = useState('150');
  const [newProdStock, setNewProdStock] = useState('20');
  const [newProdDescription, setNewProdDescription] = useState('');
  const [newProdPhoto, setNewProdPhoto] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const partnerCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Sync storage
  useEffect(() => {
    try {
      localStorage.setItem(MART_CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(MART_WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      const nextJson = JSON.stringify(orders);
      if (localStorage.getItem(MART_ORDERS_KEY) !== nextJson) {
        localStorage.setItem(MART_ORDERS_KEY, nextJson);
      }
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    void hydrateServiceOrdersFromServer({ notifyNew: true });
    const syncExternalOrders = () => {
      try {
        const raw = localStorage.getItem(MART_ORDERS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as MartOrderRecord[];
        if (Array.isArray(parsed)) {
          setOrders((prev) =>
            JSON.stringify(prev) === JSON.stringify(parsed) ? prev : parsed
          );
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener(BOOKINGS_SYNCED_EVENT, syncExternalOrders);
    window.addEventListener('sc-service-finance-updated', syncExternalOrders);
    window.addEventListener('storage', syncExternalOrders);
    return () => {
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, syncExternalOrders);
      window.removeEventListener('sc-service-finance-updated', syncExternalOrders);
      window.removeEventListener('storage', syncExternalOrders);
    };
  }, []);

  const normalizeMartPaymentMethod = (raw?: string): MartOrderRecord['paymentMethod'] => {
    const lower = (raw || '').toLowerCase();
    if (lower.includes('wallet')) return 'Smart Wallet';
    if (lower.includes('global')) return 'Global Bank';
    if (lower.includes('bank')) return 'Company Bank';
    if (lower.includes('mobile')) return 'Mobile Pay';
    if (lower === 'cod' || lower.includes('cash')) return 'Cash on Delivery';
    return 'Card';
  };

  useEffect(() => {
    const checkPendingMartForPartner = () => {
      const liveAuth = getAuthSession();
      const partnerActiveNow =
        liveAuth.activeRole === 'partner' && Boolean(liveAuth.partnersByService?.mart);
      if (!partnerActiveNow) return;
      const martPartner = liveAuth.partnersByService?.mart;
      const partnerCountryIso = normalizeCountryIso(
        martPartner?.countryCode || selectedCountry.code,
        'AE'
      );
      const scopeKey = `mart:${partnerSession?.id || martPartner?.id || 'store'}`;
      const unalerted = findLatestUnalertedPendingOrder(
        getServiceFinanceState().orders,
        ['mart'],
        scopeKey,
        partnerCountryIso,
        partnerSession?.id || martPartner?.id
      );
      if (unalerted) {
        markPartnerOrderAlerted(scopeKey, unalerted.id);
        playIphoneBellSound({ orderId: unalerted.id });
        onOrderConfirmed(
          `Naya Mart Order #${unalerted.id} (${unalerted.customerName}) — ${unalerted.summary}`
        );
      }
    };

    if (partnerSession) {
      void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
        checkPendingMartForPartner();
      });
      checkPendingMartForPartner();
    } else {
      void hydrateServiceOrdersFromServer({ notifyNew: false });
    }

    const onFinUpdated = () => checkPendingMartForPartner();
    window.addEventListener('sc-service-finance-updated', onFinUpdated);

    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      if (ord.serviceId !== 'mart' && ord.rawServiceId !== 'mart') return;

      const mappedStatus: MartOrderStatus =
        ord.bookingStatus === 'cancelled'
          ? 'cancelled'
          : ord.bookingStatus === 'completed' || ord.flowStageIndex >= 3
            ? 'delivered'
            : ord.flowStageIndex === 2
              ? 'out_for_delivery'
              : ord.flowStageIndex === 1 || ord.bookingStatus === 'accepted'
                ? 'confirmed'
                : 'pending';

      const metaMart = ev.meta?.martOrder as MartOrderRecord | undefined;
      setOrders((prev) => {
        const idx = prev.findIndex((o) => o.id === ord.id);
        if (idx >= 0) {
          const cur = prev[idx];
          if (cur.status === mappedStatus) return prev;
          return prev.map((o) =>
            o.id === ord.id
              ? {
                  ...o,
                  status: mappedStatus,
                  ...(ord.cancelledBy ? { cancelledBy: ord.cancelledBy } : {}),
                  ...(ord.cancelReason ? { cancelReason: ord.cancelReason } : {}),
                }
              : o
          );
        }
        const entry: MartOrderRecord = metaMart
          ? { ...metaMart, id: ord.id, status: mappedStatus }
          : {
              id: ord.id,
              items: [
                {
                  productId: `mart-${ord.id}`,
                  name: ord.summary || 'Mart Order',
                  variant: 'Standard',
                  qty: 1,
                  unitPrice: ord.amount,
                  imageUrl: MART_IMAGES.groceries,
                },
              ],
              itemsSummary: ord.summary || 'Mart Order',
              address: ord.customerAddress || ord.countryCode || 'Delivery Address',
              phone: ord.customerPhone || '+971 50 000 0000',
              deliverySlot: 'Express (20–30 mins)',
              paymentMethod: normalizeMartPaymentMethod(ord.paymentMethod),
              discountAmount: 0,
              deliveryFee: 0,
              subtotal: ord.amount,
              total: ord.amount,
              status: mappedStatus,
              statusHistory: [
                {
                  status: mappedStatus,
                  label: mappedStatus === 'pending' ? 'Order Placed' : 'Status Updated',
                  detail: ord.summary || 'Synced from server',
                  time: ord.createdAt || 'Now',
                },
              ],
              createdAt: ord.createdAt || 'Now',
            };
        return [entry, ...prev];
      });

      if (ev.type === 'created' && ord.bookingStatus !== 'cancelled') {
        const liveAuth = getAuthSession();
        const partnerActiveNow =
          liveAuth.activeRole === 'partner' && Boolean(liveAuth.partnersByService?.mart);
        if (partnerActiveNow) {
          const martPartner = liveAuth.partnersByService?.mart;
          const partnerCountryIso = normalizeCountryIso(
            martPartner?.countryCode || selectedCountry.code,
            'AE'
          );
          const myPid = partnerSession?.id || martPartner?.id;
          const matchedMartAcc = myPid
            ? getPartnerAccounts().find(
                (a) => a.id === myPid || a.partnerUid === myPid || a.aliases?.includes(myPid)
              )
            : undefined;
          const martAliases = Array.from(
            buildPartnerIdAliasSet(myPid, [
              auth.currentUser?.uid,
              matchedMartAcc?.id,
              matchedMartAcc?.partnerUid,
              ...(matchedMartAcc?.aliases || []),
            ])
          );
          const martCoords = getPartnerCoordinatesForKmCheck(martPartner, partnerCountryIso);
          if (
            !doesPendingOrderMatchPartner(ord, {
              serviceIds: ['mart'],
              partnerCountryCode: partnerCountryIso,
              partnerId: myPid,
              partnerAliases: martAliases,
              partnerCoords: martCoords,
              partnerCity: martCoords?.city || martPartner?.partnerCity,
            })
          ) {
            return;
          }
          const scopeKey = `mart:${myPid || 'store'}`;
          markPartnerOrderAlerted(scopeKey, ord.id);
          playIphoneBellSound({ orderId: ord.id });
          onOrderConfirmed(
            `Naya Mart Order #${ord.id} (${ord.customerName}) — ${ord.summary}`
          );
        }
      }
    });

    return () => {
      window.removeEventListener('sc-service-finance-updated', onFinUpdated);
      unsubscribe();
    };
  }, [partnerSession, onOrderConfirmed]);

  useEffect(() => {
    try {
      localStorage.setItem(MART_CUSTOM_PRODUCTS_KEY, JSON.stringify(customProducts));
    } catch {
      // ignore
    }
  }, [customProducts]);

  useEffect(() => {
    const rec = reconcileSuperAppCustomerWallet('mart');
    setWalletBalance(rec.balance);
    setWalletTxs(rec.txs);
    const syncWallet = () => {
      const state = getSuperAppWalletState('mart');
      setWalletBalance(state.balance);
      setWalletTxs(state.txs);
    };
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
    window.addEventListener('storage', syncWallet);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
      window.removeEventListener('storage', syncWallet);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MART_CARDS_KEY, JSON.stringify(savedCards));
    } catch {
      // ignore
    }
  }, [savedCards]);

  useEffect(() => {
    try {
      localStorage.setItem(
        MART_ACCOUNT_KEY,
        JSON.stringify({
          name: accountName,
          email,
          address,
          phone,
          photoUrl: profilePhoto,
          city,
          area,
          building,
        })
      );
    } catch {
      // ignore
    }
  }, [accountName, email, address, phone, profilePhoto, city, area, building]);

  useEffect(() => {
    try {
      localStorage.setItem(WITHDRAW_HISTORY_KEY, JSON.stringify(withdraws));
    } catch {
      // ignore
    }
  }, [withdraws]);

  // 5-second live GPS auto-refresh on Orders tab
  useEffect(() => {
    if (bottomTab !== 'orders' || !gpsAutoSync) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setGpsCoords({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
            setHasUserGpsPin(true);
            setGpsLastSyncText(
              `Synced ${new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}`
            );
          },
          () => {
            setGpsLastSyncText('5s auto-sync active');
          },
          { enableHighAccuracy: true, timeout: 4000, maximumAge: 3000 }
        );
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [bottomTab, gpsAutoSync]);

  const handleManualGpsSync = () => {
    setGpsSyncing(true);
    setGpsAutoSync(true);
    if (!navigator.geolocation) {
      setGpsSyncing(false);
      onOrderConfirmed(`GPS pin updated: ${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)}`);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setGpsCoords(next);
        setHasUserGpsPin(true);
        setGpsSyncing(false);
        setGpsLastSyncText(
          `Synced ${new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}`
        );
        onOrderConfirmed(`High-Accuracy GPS synced: ${next.lat.toFixed(6)}, ${next.lng.toFixed(6)}`);
      },
      () => {
        setGpsSyncing(false);
        onOrderConfirmed(`Using pinned delivery coordinates: ${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)}`);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: allProducts.length };
    for (const p of allProducts) {
      counts[p.category] = (counts[p.category] ?? 0) + 1;
    }
    return counts;
  }, [allProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allProducts.filter((item) => {
      const catOk = selectedCategory === 'All' || item.category === selectedCategory;
      const queryOk =
        !q ||
        `${item.name} ${item.brand} ${item.category} ${item.unit} ${item.description}`
          .toLowerCase()
          .includes(q);
      return catOk && queryOk;
    });

    if (sortMode === 'price-asc') {
      return [...list].sort((a, b) => a.priceAmount - b.priceAmount);
    }
    if (sortMode === 'price-desc') {
      return [...list].sort((a, b) => b.priceAmount - a.priceAmount);
    }
    if (sortMode === 'rating') {
      return [...list].sort((a, b) => Number(b.rating) - Number(a.rating));
    }
    return list;
  }, [allProducts, searchQuery, selectedCategory, sortMode]);

  const savedProducts = useMemo(
    () => allProducts.filter((p) => wishlist.includes(p.id)),
    [allProducts, wishlist]
  );

  const cartLines = useMemo(() => {
    return Object.values(cart)
      .map((entry) => {
        const product = allProducts.find((p) => p.id === entry.productId);
        if (!product || entry.qty <= 0) return null;
        return { product, qty: entry.qty, variant: entry.variant };
      })
      .filter(
        (x): x is { product: MartProduct; qty: number; variant: string } => x !== null
      );
  }, [cart, allProducts]);

  const totalCartItems = useMemo(
    () => cartLines.reduce((acc, line) => acc + line.qty, 0),
    [cartLines]
  );

  const subtotal = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.product.priceAmount * line.qty, 0),
    [cartLines]
  );

  const deliveryFee = useMemo(() => {
    if (cartLines.length === 0) return 0;
    if (fulfillmentType === 'pickup') return 0;
    return calculateDeliveryCharge(deliveryDistanceKm);
  }, [cartLines.length, fulfillmentType, deliveryDistanceKm, deliveryBoyState.settings]);

  const martVatPct =
    typeof martRule?.vatPct === 'number' && Number.isFinite(martRule.vatPct)
      ? Math.max(0, Math.min(100, martRule.vatPct))
      : 5;

  const vatAmount = useMemo(
    () => Math.round((subtotal + deliveryFee) * (martVatPct / 100) * 100) / 100,
    [subtotal, deliveryFee, martVatPct]
  );

  const totalBill = useMemo(
    () => Math.max(0, Math.round((subtotal + deliveryFee + vatAmount) * 100) / 100),
    [subtotal, deliveryFee, vatAmount]
  );

  const updateCartQty = (product: MartProduct, delta: number, variantOverride?: string) => {
    setCart((prev) => {
      const existing = prev[product.id];
      const currentQty = existing?.qty ?? 0;
      const nextQty = Math.max(0, currentQty + delta);
      if (nextQty === 0) {
        const next = { ...prev };
        delete next[product.id];
        return next;
      }
      return {
        ...prev,
        [product.id]: {
          productId: product.id,
          qty: nextQty,
          variant: variantOverride || existing?.variant || product.variants[0] || 'Standard',
        },
      };
    });
  };

  const setExactCartItem = (product: MartProduct, qty: number, variant: string) => {
    setCart((prev) => {
      if (qty <= 0) {
        const next = { ...prev };
        delete next[product.id];
        return next;
      }
      return {
        ...prev,
        [product.id]: {
          productId: product.id,
          qty,
          variant,
        },
      };
    });
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const openQuickView = (product: MartProduct) => {
    const existing = cart[product.id];
    setQuickViewProduct(product);
    setQuickViewVariant(existing?.variant || product.variants[0] || 'Standard');
    setQuickViewQty(existing?.qty && existing.qty > 0 ? existing.qty : 1);
  };

  const handleOpenAddFunds = (amount?: number) => {
    const val = amount !== undefined ? amount : Number(customTopUp);
    if (Number.isFinite(val) && val > 0) {
      setCustomTopUp(String(val));
    }
    setIsAddFundsOpen(true);
  };

  const handleAccountPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeProductPhoto(file);
      setProfilePhoto(dataUrl);
      onOrderConfirmed('Profile photo updated.');
    } catch {
      onOrderConfirmed('Could not process selected profile photo.');
    }
  };

  const handleSaveProfileData = () => {
    setProfileErr(null);
    if (!accountName.trim() || !phone.trim() || !email.trim() || !area.trim() || !building.trim()) {
      setProfileErr('Please complete Name, Mobile Number, Email, Area, and Building/Street.');
      return;
    }
    const composed = `${building.trim()}, ${area.trim()}, ${city.trim()}`;
    setAddress(composed);
    setProfileSaved(true);
    onOrderConfirmed('Mart Profile, Contact & Address Saved.');
    setTimeout(() => setProfileSaved(false), 2400);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWdErr(null);
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setWdErr('Enter a valid withdrawal amount.');
      return;
    }
    if (amt > walletBalance) {
      setWdErr(`Amount exceeds available wallet balance (${formatPrice(walletBalance)}).`);
      return;
    }

    let methodLabel: MartWithdrawRecord['method'] = 'Bank Account';
    let providerLabel = bankName;
    let refLabel = '';

    if (wdMethod === 'bank') {
      if (!bankHolder.trim() || !bankIban.trim()) {
        setWdErr('Please enter Account Holder Name and IBAN / Account Number.');
        return;
      }
      refLabel = `${bankHolder.trim()} · ${bankIban.trim().slice(-6)}${bankSwift.trim() ? ` (${bankSwift.trim()})` : ''}`;
    } else if (wdMethod === 'mobile') {
      if (!mobNumber.trim()) {
        setWdErr('Please enter Mobile Number / Wallet ID.');
        return;
      }
      methodLabel = 'Mobile Payment';
      providerLabel = mobProvider;
      refLabel = `${mobTitle.trim() ? `${mobTitle.trim()} · ` : ''}${mobNumber.trim()}`;
    } else {
      if (!globAccount.trim()) {
        setWdErr('Please enter Global Account Email / ID.');
        return;
      }
      methodLabel = 'Global Payment';
      providerLabel = `${globProvider} (${globCurrency})`;
      refLabel = globAccount.trim();
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const wdRes = debitSuperAppWalletWithdraw({
      amount: amt,
      title: `Withdraw · ${providerLabel}`,
      date: nowTime,
      serviceScope: 'mart',
    });
    if (!wdRes.ok) {
      setWdErr(wdRes.error || 'Could not process withdraw request.');
      return;
    }

    const req: MartWithdrawRecord = {
      id: `WD-${Math.floor(1000 + Math.random() * 8999)}`,
      method: methodLabel,
      provider: providerLabel,
      accountRef: refLabel,
      amount: amt,
      date: nowTime,
      status: 'Processing',
    };

    setWalletBalance(wdRes.balance);
    setWalletTxs(wdRes.txs);
    setWithdraws((prev) => [req, ...prev]);
    setWdAmount('');
    onOrderConfirmed(`Withdraw request #${req.id} submitted (${formatPrice(amt)}).`);
  };

  const handleDeleteCustomProduct = (id: string) => {
    setCustomProducts((prev) => prev.filter((p) => p.id !== id));
    onOrderConfirmed('Listing removed from Mart Store.');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartLines.length === 0 || placeOrderLockRef.current) return;
    placeOrderLockRef.current = true;
    try {
      const effectiveCustomerCountry = session.customer?.countryCode || selectedCountry.code;
      const explicitCustomerCity =
        extractCityFromText(address.trim(), effectiveCustomerCountry) ||
        extractCityFromText(city, effectiveCustomerCountry) ||
        undefined;
      const effectiveLat = hasUserGpsPin ? gpsCoords.lat : undefined;
      const effectiveLng = hasUserGpsPin ? gpsCoords.lng : undefined;

      const availability = await ensureCountryPartnerAvailabilityWithServer({
        serviceId: 'mart',
        countryCode: effectiveCustomerCountry,
        city: explicitCustomerCity,
        address: address.trim(),
        customerLat: effectiveLat,
        customerLng: effectiveLng,
        preferredPartnerId: partnerSession?.id,
        preferredPartnerName: partnerSession?.name || 'Smart Choice Mart Shop',
      });
      if (!availability.matched) {
        onOrderConfirmed(availability.message);
        return;
      }

    const orderId = `SCM-${Math.floor(1000 + Math.random() * 8999)}`;
    const payRes = processSuperAppCustomerPayment({
      serviceLabel: 'Mart',
      serviceScope: 'mart',
      orderId,
      amount: totalBill,
      paymentMethod,
      providerName: availability.partnerName || partnerSession?.name || 'Smart Choice Mart Shop',
    });
    if (!payRes.ok) {
      onOrderConfirmed(payRes.error);
      setBottomTab('profile');
      return;
    }
    setWalletBalance(payRes.balance);
    setWalletTxs(payRes.txs);

    const itemsSnapshot: MartOrderItemSnapshot[] = cartLines.map((line) => ({
      productId: line.product.id,
      name: line.product.name,
      variant: line.variant,
      qty: line.qty,
      unitPrice: line.product.priceAmount,
      imageUrl: line.product.imageUrl,
    }));

    const itemsSummary = itemsSnapshot
      .map((item) => `${item.qty}x ${item.name}`)
      .join(', ');

    const createdAtNow = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const initialHistory: MartOrderStatusEvent[] = [
      {
        status: 'pending',
        label: 'Order Placed',
        detail: 'Waiting for Mart partner to accept order',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];

    const newOrder: MartOrderRecord = {
      id: orderId,
      items: itemsSnapshot,
      itemsSummary,
      address: address.trim() || 'Default Delivery Address',
      phone: phone.trim() || '+92 300 0000000',
      email: email.trim() || undefined,
      deliverySlot,
      paymentMethod,
      discountAmount: 0,
      deliveryFee,
      vatPct: martVatPct,
      vatAmount,
      subtotal,
      total: totalBill,
      notes: orderNotes.trim() || undefined,
      status: 'pending',
      statusHistory: initialHistory,
      createdAt: createdAtNow,
    };

    setOrders((prev) => [newOrder, ...prev]);

    const resolvedMartPartner = resolveAssignedPartner({
      serviceId: 'mart',
      preferredPartnerId: availability.partnerId ?? partnerSession?.id,
      preferredPartnerName: availability.partnerName || partnerSession?.name || 'Smart Choice Mart Shop',
      countryCode: availability.countryCode,
      city: explicitCustomerCity,
      address: newOrder.address,
      customerLat: effectiveLat,
      customerLng: effectiveLng,
    });

    recordServiceOrderToFinanceLedger({
      id: newOrder.id,
      serviceId: 'mart',
      serviceName: 'Smart Choice Mart',
      customerName: accountName || 'Mart Customer',
      customerPhone: newOrder.phone,
      customerPhoto: profilePhoto || session.customer?.photoUrl,
      customerAddress: newOrder.address,
      partnerId: resolvedMartPartner.partnerId ?? availability.partnerId ?? partnerSession?.id,
      partnerName: resolvedMartPartner.partnerName || availability.partnerName || partnerSession?.name || 'Smart Choice Mart Shop',
      summary: newOrder.itemsSummary,
      orderPhoto: itemsSnapshot[0]?.imageUrl,
      itemPhotos: itemsSnapshot.map((i) => ({
        name: i.name,
        photoUrl: i.imageUrl,
        qty: i.qty,
      })),
      amount: newOrder.total,
      paymentMethod,
      countryCode: availability.countryCode,
      orderCountry: availability.orderCountry,
      orderCity: explicitCustomerCity,
      time: deliverySlot,
      customerLat: effectiveLat,
      customerLng: effectiveLng,
      hasExplicitLocation: hasUserGpsPin,
      fulfillmentType,
      deliveryCharge: deliveryFee,
      distanceKm: fulfillmentType === 'delivery' ? deliveryDistanceKm : 0,
      meta: { martOrder: newOrder },
    });

    try {
      const rawSvc = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
      const existingSvc: StoredServiceOrder[] = rawSvc
        ? (JSON.parse(rawSvc) as StoredServiceOrder[])
        : [];
      const svcEntry: StoredServiceOrder = {
        id: newOrder.id,
        serviceId: service.id,
        serviceTitle: service.title,
        itemsSummary: newOrder.itemsSummary,
        address: newOrder.address,
        total: newOrder.total,
        timestamp: newOrder.createdAt,
        status: 'Pending',
      };
      localStorage.setItem(
        SERVICE_ORDERS_STORAGE_KEY,
        JSON.stringify([svcEntry, ...existingSvc])
      );
      window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
    } catch {
      // ignore
    }

    setCart({});
    setOrderNotes('');
    setBottomTab('orders');
    onOrderConfirmed(
      `Mart order #${newOrder.id} placed · Pending Confirmation (${formatPrice(newOrder.total)})`
    );
    } finally {
      placeOrderLockRef.current = false;
    }
  };

  const advanceOrderStatus = (
    orderId: string,
    collectedPaymentType?: CollectedPaymentType
  ) => {
    const target = syncedOrders.find((o) => o.id === orderId);
    if (!target || target.status === 'cancelled' || target.status === 'delivered') return;

    const sequence: MartOrderStatus[] = [
      'pending',
      'confirmed',
      'packing',
      'dispatched',
      'out_for_delivery',
      'delivered',
    ];
    const currentIdx = Math.max(0, sequence.indexOf(target.status));
    const nextStatus = sequence[Math.min(sequence.length - 1, currentIdx + 1)];

    if (nextStatus === 'delivered' && !collectedPaymentType) {
      const matchedFinance = finance.orders.find((f) => f.id === target.id);
      setPaymentModalOrder({
        id: target.id,
        customerName: matchedFinance?.customerName || session.customer?.name || 'Customer',
        summary: target.itemsSummary,
        amount: target.total,
        currentPaymentMethod: target.paymentMethod,
        serviceLabel: 'MART DELIVERY',
      });
      return;
    }

    const stepMeta = ORDER_STEPS.find((s) => s.key === nextStatus);
    const nextEvent: MartOrderStatusEvent = {
      status: nextStatus,
      label: stepMeta?.label || nextStatus,
      detail: stepMeta?.detail || 'Delivery status updated',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setOrders((prev) => {
      const updatedOrder: MartOrderRecord = {
        ...target,
        status: nextStatus,
        ...(collectedPaymentType
          ? {
              paymentMethod:
                collectedPaymentType === 'CASH'
                  ? ('Cash on Delivery' as const)
                  : collectedPaymentType === 'CARD'
                    ? ('Card' as const)
                    : ('Smart Wallet' as const),
            }
          : {}),
        statusHistory: [...(target.statusHistory || []), nextEvent],
      };
      if (prev.some((o) => o.id === orderId)) {
        return prev.map((o) => (o.id === orderId ? updatedOrder : o));
      }
      return [updatedOrder, ...prev];
    });
    if (target.status === 'pending' && nextStatus === 'confirmed') {
      acceptFinanceOrder(orderId, partnerSession?.name || 'Smart Choice Mart Shop');
    } else if (nextStatus === 'delivered' && collectedPaymentType) {
      completeFinanceOrderWithPayment({
        orderId,
        collectedPaymentType,
        partnerName: partnerSession?.name || 'Smart Choice Mart Shop',
      });
    } else if (nextStatus === 'packing') {
      setOrderLiveTrackingStage(orderId, 2);
    } else if (nextStatus === 'dispatched') {
      setOrderLiveTrackingStage(orderId, 3);
    } else if (nextStatus === 'out_for_delivery') {
      setOrderLiveTrackingStage(orderId, 4);
    } else {
      advanceFinanceOrderFlow(orderId);
    }
  };

  const handleCancelMartOrder = (
    orderId: string,
    cancelledBy: 'customer' | 'partner' = 'customer'
  ) => {
    const target = syncedOrders.find((o) => o.id === orderId);
    if (!target || target.status === 'cancelled' || target.status === 'delivered') return;
    if (target.paymentMethod === 'Smart Wallet' && target.total > 0) {
      const refRes = creditSuperAppWalletAllowed({
        category: 'refund',
        amount: target.total,
        subtitle: `Cancelled Mart #${orderId}`,
        serviceScope: 'mart',
      });
      if (refRes.ok) {
        setWalletBalance(refRes.balance);
        setWalletTxs(refRes.txs);
      }
    }
    const cancelReason =
      cancelledBy === 'partner' ? 'Cancelled by Mart Partner' : 'Cancelled by Customer';
    const cancelTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) => {
      const updatedOrder: MartOrderRecord = {
        ...target,
        status: 'cancelled',
        cancelledBy,
        cancelReason,
        statusHistory: [
          ...(target.statusHistory || []),
          {
            status: 'cancelled',
            label: 'Cancelled',
            detail: cancelReason,
            time: cancelTime,
          },
        ],
      };
      if (prev.some((o) => o.id === orderId)) {
        return prev.map((o) => (o.id === orderId ? updatedOrder : o));
      }
      return [updatedOrder, ...prev];
    });
    cancelFinanceOrder({
      orderId,
      cancelledBy,
      reason: cancelReason,
    });
    onOrderConfirmed(`Mart order #${orderId} cancelled.`);
  };

  const handleReorder = (order: MartOrderRecord) => {
    const nextCart: Record<string, CartEntry> = { ...cart };
    for (const snap of order.items) {
      const exists = allProducts.find((p) => p.id === snap.productId);
      if (exists) {
        nextCart[exists.id] = {
          productId: exists.id,
          qty: (nextCart[exists.id]?.qty ?? 0) + snap.qty,
          variant: snap.variant,
        };
      }
    }
    setCart(nextCart);
    setBottomTab('cart');
    onOrderConfirmed(`Items from #${order.id} added back to My Cart.`);
  };

  const buildMartBillData = (order: MartOrderRecord): ServiceBillData => {
    const finRec = finance.orders.find((f) => f.id === order.id);
    return {
      orderId: order.id,
      serviceId: 'mart',
      customerName: finRec?.customerName || accountName || 'Customer',
      customerPhone: order.phone || finRec?.customerPhone,
      customerAddress: order.address || finRec?.customerAddress,
      partnerName: finRec?.partnerName || 'Smart Choice Mart',
      riderName: finRec?.assignedRiderName,
      createdAt: order.createdAt,
      scheduledAt: order.deliverySlot,
      status: order.status.toUpperCase(),
      countryCode: finRec?.countryCode || selectedCountry.code,
      paymentMethod: order.paymentMethod,
      payoutStatus: finRec?.payoutStatus,
      deliveryOtp: finRec?.deliveryOtp,
      distanceKm: finRec?.distanceKm,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      vatAmount: order.vatAmount,
      discountAmount: order.discountAmount,
      totalAmount: order.total,
      summary: order.itemsSummary,
      items: order.items.map((item) => ({
        label: `${item.name}${item.variant ? ` (${item.variant})` : ''}`,
        qty: item.qty,
        unitPrice: item.unitPrice,
        total: item.unitPrice * item.qty,
      })),
      viewerRole: session.activeRole === 'partner' ? 'partner' : 'customer',
    };
  };

  const handleDownloadReceipt = async (order: MartOrderRecord) => {
    const bill = buildMartBillData(order);
    const pdf = await generateServiceBillPdf(bill);
    const a = document.createElement('a');
    a.href = pdf.blobUrl;
    a.download = pdf.fileName;
    a.click();
    onOrderConfirmed(`Branded PDF invoice downloaded for #${order.id}.`);
  };

  const handlePartnerPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeProductPhoto(file);
      setNewProdPhoto(dataUrl);
    } catch {
      onOrderConfirmed('Could not process selected photo.');
    }
  };

  const handleAddPartnerProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProdName.trim();
    const numericPrice = Number(newProdPrice);
    const numericStock = Math.max(1, Number(newProdStock) || 10);
    if (!cleanName || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      onOrderConfirmed('Please enter a valid product title and price.');
      return;
    }

    const promoWindow = createSevenDayWindow();
    const created: MartProduct = {
      id: `mart-custom-${Date.now()}`,
      category: newProdCategory,
      brand: newProdBrand.trim() || 'Smart Mart Partner',
      name: cleanName,
      unit: newProdUnit.trim() || '1 Unit · Standard',
      description:
        newProdDescription.trim() ||
        'Freshly listed by verified Smart Choice Mart partner with express local dispatch.',
      priceAmount: numericPrice,
      rating: '5.0',
      reviewsCount: 1,
      eta: '25 mins',
      stock: numericStock,
      variants: ['Standard Pack', 'Value Bundle'],
      highlights: ['Partner Verified', 'Express Dispatch', 'In Stock'],
      imageUrl: newProdPhoto || MART_IMAGES.groceries,
      createdAt: promoWindow.createdAt,
      featuredUntil: promoWindow.featuredUntil,
    };

    setCustomProducts((prev) => [created, ...prev]);
    setNewProdName('');
    setNewProdDescription('');
    setBottomTab('categories');
    setSelectedCategory('All');
    onOrderConfirmed(`Listed "${created.name}" in Smart Choice Mart.`);
  };

  const handleAddSavedCard = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = newCardNumber.replace(/\D/g, '');
    if (digits.length < 4) {
      onOrderConfirmed('Please enter at least the last 4 digits of your card.');
      return;
    }
    const brand: 'Visa' | 'Mastercard' = digits.startsWith('5') ? 'Mastercard' : 'Visa';
    const created: MartSavedCard = {
      id: `card-${Date.now()}`,
      brand,
      last4: digits.slice(-4),
      expiry: newCardExpiry.trim() || '12/29',
      holder: newCardHolder.trim() || accountName,
      isDefault: true,
    };
    setSavedCards((prev) => [
      created,
      ...prev.map((c) => ({ ...c, isDefault: false })),
    ]);
    setNewCardNumber('');
    setNewCardExpiry('');
    setNewCardHolder('');
    setShowAddCardForm(false);
    onOrderConfirmed(`Saved ${brand} ending in ${created.last4}.`);
  };

  const syncedOrders = useMemo<MartOrderRecord[]>(() => {
    const mapFinanceStatusToMart = (ord: ServiceFinanceOrderRecord): MartOrderStatus => {
      if (ord.bookingStatus === 'cancelled') return 'cancelled';
      if (ord.bookingStatus === 'completed' || ord.flowStageIndex >= 3) return 'delivered';
      if (ord.flowStageIndex === 2) return 'out_for_delivery';
      if (ord.flowStageIndex === 1 || ord.bookingStatus === 'accepted') return 'confirmed';
      return 'pending';
    };

    const financeMartMap = new Map<string, ServiceFinanceOrderRecord>();
    for (const ord of finance.orders) {
      if (ord.serviceId === 'mart' || ord.rawServiceId === 'mart') {
        financeMartMap.set(ord.id, ord);
      }
    }

    const seen = new Set<string>();
    const merged: MartOrderRecord[] = orders.map((o) => {
      seen.add(o.id);
      const fin = financeMartMap.get(o.id);
      if (!fin) return o;
      const finStatus = mapFinanceStatusToMart(fin);
      const resolvedStatus =
        finStatus === 'cancelled' || finStatus === 'delivered'
          ? finStatus
          : o.status === 'packing' || o.status === 'dispatched' || o.status === 'out_for_delivery'
            ? o.status
            : finStatus !== 'pending' && o.status === 'pending'
              ? finStatus
              : o.status;
      return {
        ...o,
        status: resolvedStatus,
        ...(fin.cancelledBy ? { cancelledBy: fin.cancelledBy } : {}),
        ...(fin.cancelReason ? { cancelReason: fin.cancelReason } : {}),
      };
    });

    const missing: MartOrderRecord[] = [];
    for (const ord of financeMartMap.values()) {
      if (seen.has(ord.id)) continue;
      missing.push({
        id: ord.id,
        items: [
          {
            productId: `mart-${ord.id}`,
            name: ord.summary || 'Mart Order',
            variant: 'Standard',
            qty: 1,
            unitPrice: ord.amount,
            imageUrl: MART_IMAGES.groceries,
          },
        ],
        itemsSummary: ord.summary || 'Mart Order',
        address: ord.customerAddress || ord.countryCode || 'Delivery Address',
        phone: ord.customerPhone || '+971 50 000 0000',
        deliverySlot: 'Express (20–30 mins)',
        paymentMethod: normalizeMartPaymentMethod(ord.paymentMethod),
        discountAmount: 0,
        deliveryFee: 0,
        subtotal: ord.amount,
        total: ord.amount,
        status: mapFinanceStatusToMart(ord),
        ...(ord.cancelledBy ? { cancelledBy: ord.cancelledBy } : {}),
        ...(ord.cancelReason ? { cancelReason: ord.cancelReason } : {}),
        statusHistory: [],
        createdAt: ord.createdAt || 'Now',
      });
    }

    return [...missing, ...merged];
  }, [orders, finance.orders]);

  const partnerRevenue = useMemo(
    () =>
      syncedOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce(
          (acc, o) => acc + Math.round(o.total * (martRule.partnerSharePct / 100) * 100) / 100,
          0
        ),
    [syncedOrders, martRule.partnerSharePct]
  );

  const martStatusCounts = useMemo(
    () => ({
      total: syncedOrders.length,
      accepted: syncedOrders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled').length,
      pending: syncedOrders.filter((o) => o.status === 'pending').length,
      cancelled: syncedOrders.filter((o) => o.status === 'cancelled').length,
      inProgress: syncedOrders.filter(
        (o) =>
          o.status === 'packing' ||
          o.status === 'dispatched' ||
          o.status === 'out_for_delivery'
      ).length,
    }),
    [syncedOrders]
  );

  const filteredOrders = useMemo(() => {
    if (ordersFilter === 'pending') return syncedOrders.filter((o) => o.status === 'pending');
    if (ordersFilter === 'cancelled') return syncedOrders.filter((o) => o.status === 'cancelled');
    if (ordersFilter === 'in_progress') {
      return syncedOrders.filter(
        (o) =>
          o.status === 'packing' ||
          o.status === 'dispatched' ||
          o.status === 'out_for_delivery'
      );
    }
    if (ordersFilter === 'accepted') {
      return syncedOrders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled');
    }
    return syncedOrders;
  }, [syncedOrders, ordersFilter]);

  const partnerFilteredOrders = useMemo(() => {
    if (partnerOrdersFilter === 'pending') return syncedOrders.filter((o) => o.status === 'pending');
    if (partnerOrdersFilter === 'cancelled') return syncedOrders.filter((o) => o.status === 'cancelled');
    if (partnerOrdersFilter === 'in_progress') {
      return syncedOrders.filter(
        (o) =>
          o.status === 'packing' ||
          o.status === 'dispatched' ||
          o.status === 'out_for_delivery'
      );
    }
    if (partnerOrdersFilter === 'accepted') {
      return syncedOrders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled');
    }
    return syncedOrders;
  }, [syncedOrders, partnerOrdersFilter]);

  const latestOrder = syncedOrders[0];

  const renderVideoProductCard = (product: MartProduct) => {
    const cartEntry = cart[product.id];
    const qty = cartEntry?.qty ?? 0;
    const isSaved = wishlist.includes(product.id);
    const savingsPct =
      product.originalPriceAmount && product.originalPriceAmount > product.priceAmount
        ? Math.round(
            ((product.originalPriceAmount - product.priceAmount) /
              product.originalPriceAmount) *
              100
          )
        : 0;

    return (
      <article
        key={product.id}
        className="rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md overflow-hidden flex flex-col justify-between transition-all"
      >
        <div>
          <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
            <button
              type="button"
              onClick={() => openQuickView(product)}
              className="w-full h-full block cursor-pointer group focus:outline-none"
              aria-label={`View ${product.name}`}
            >
              <ResilientImage
                src={product.imageUrl}
                alt={product.name}
                className="w-full h-full object-cover block transition-transform duration-300 group-hover:scale-105"
                fallbackGradient="from-slate-200 to-slate-300"
                fallbackIcon="shopping_bag"
                fallbackLabel={product.name}
              />
            </button>

            {getNewBusinessPromoStatus(product).isFeatured && (
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#FF6B35] text-white text-[9px] font-extrabold uppercase tracking-wider shadow">
                {getNewBusinessPromoStatus(product).badgeLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={isSaved ? 'Remove from saved' : 'Save product'}
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 shadow border border-slate-200 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <span
                className={`material-symbols-outlined text-[17px] ${
                  isSaved ? 'text-rose-500' : 'text-slate-500'
                }`}
                style={{
                  fontVariationSettings: isSaved ? "'FILL' 1, 'wght' 600" : "'FILL' 0, 'wght' 400",
                }}
              >
                favorite
              </span>
            </button>
          </div>

          <div className="p-2.5 sm:p-3 space-y-1">
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-slate-600 tabular-nums">
              <span className="text-amber-500">★</span>
              <span className="font-bold text-slate-800">{product.rating}</span>
              <span className="text-slate-400">· {product.reviewsCount} reviews</span>
            </div>

            <button
              type="button"
              onClick={() => openQuickView(product)}
              className="text-left w-full cursor-pointer block"
            >
              <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] leading-snug line-clamp-2 hover:text-[#FF6B35] transition-colors">
                {product.name}
              </h3>
            </button>

            <div className="text-[10px] sm:text-[11px] text-slate-500 truncate">
              {product.unit}
            </div>

            <div className="pt-1 space-y-0.5 tabular-nums">
              <div
                className="text-sm sm:text-base font-extrabold text-[#0F172A]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {formatPrice(product.priceAmount)}
              </div>
              {product.originalPriceAmount && (
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px]">
                  <span className="text-slate-400 line-through">
                    {formatPrice(product.originalPriceAmount)}
                  </span>
                  {savingsPct > 0 && (
                    <span className="font-bold text-emerald-600">{savingsPct}% off</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-1">
          {qty === 0 ? (
            <button
              type="button"
              onClick={() => {
                updateCartQty(product, 1);
                onOrderConfirmed(`Added ${product.name} to My Cart.`);
              }}
              className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.98]"
            >
              <span className="material-symbols-outlined text-[15px]">add_shopping_cart</span>
              <span>Add to Cart</span>
            </button>
          ) : (
            <div className="w-full min-h-[38px] flex items-center justify-between gap-2 bg-[#1E293B] text-white rounded-xl px-2 py-1">
              <button
                type="button"
                onClick={() => updateCartQty(product, -1)}
                aria-label="Decrease quantity"
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-bold cursor-pointer flex items-center justify-center"
              >
                -
              </button>
              <span className="text-xs font-extrabold tabular-nums">
                {qty} in Cart
              </span>
              <button
                type="button"
                onClick={() => updateCartQty(product, 1)}
                aria-label="Increase quantity"
                className="w-7 h-7 rounded-lg bg-[#FF6B35] hover:bg-[#F77F00] text-white text-sm font-bold cursor-pointer flex items-center justify-center"
              >
                +
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  const martBackRef = useRef({
    bottomTab,
    profileSubMode,
    hasQuickView: false,
    showMartStoresMap,
    expandedMapOrderId,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.mart),
  });
  martBackRef.current = {
    bottomTab,
    profileSubMode,
    hasQuickView: Boolean(quickViewProduct),
    showMartStoresMap,
    expandedMapOrderId,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.mart),
  };

  const handleMartBack = useCallback(() => {
    const st = martBackRef.current;
    if (st.hasQuickView) {
      setQuickViewProduct(null);
      return;
    }
    if (st.showMartStoresMap) {
      setShowMartStoresMap(false);
      return;
    }
    if (st.expandedMapOrderId) {
      setExpandedMapOrderId(null);
      return;
    }
    if (st.bottomTab === 'profile' && st.profileSubMode === 'saved') {
      setProfileSubMode('account');
      return;
    }
    while (martTabHistRef.current.length > 0) {
      const prev = martTabHistRef.current.pop();
      if (prev && prev !== st.bottomTab) {
        martSkipHistRef.current = true;
        setBottomTab(prev);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (st.bottomTab !== 'home') {
      martSkipHistRef.current = true;
      setBottomTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    onBack();
  }, [onBack]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (martBackRef.current.isPartner) return;
      e.preventDefault();
      handleMartBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => window.removeEventListener('sc-hardware-back', onHwBack);
  }, [handleMartBack]);

  if (session.activeRole === 'partner' && session.partnersByService.mart) {
    return (
      <PartnerAccountShell
        serviceId="mart"
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="light"
      />
    );
  }

  const activeMartNavTab: EatsMartNavTab =
    bottomTab === 'orders'
      ? 'bookings'
      : bottomTab === 'wallet'
        ? 'wallet'
        : bottomTab === 'chat'
          ? 'chat'
          : bottomTab === 'profile'
            ? 'profile'
            : 'home';

  const handleSelectMartNavTab = (tab: EatsMartNavTab) => {
    if (tab === 'home') {
      setBottomTab('home');
    } else if (tab === 'bookings') {
      setBottomTab('orders');
    } else if (tab === 'wallet') {
      setBottomTab('wallet');
    } else if (tab === 'chat') {
      setBottomTab('chat');
    } else {
      setBottomTab('profile');
    }
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip flex flex-col bg-[#F1F5F9] text-[#0F172A] relative">
      {/* Clean Unified Top Bar: Menu, Title, Search only (identical to EATS) */}
      <EatsMartTopBar
        currentServiceId="mart"
        title="SMART CHOICE MART"
        onGoHome={handleMartBack}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim()) {
            setBottomTab('categories');
          }
        }}
        searchPlaceholder="Search Mart, Tech, Beauty, Cloth..."
      />

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-4 pt-3 pb-24 space-y-4">
        {/* ==================== 1. HOME TAB ==================== */}
        {bottomTab === 'home' && (
          <>
            <div className="rounded-xl px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-emerald-700">public</span>
                <span>{getCustomerOrdersCountryBanner(session.customer?.countryCode || selectedCountry.code)}</span>
              </span>
              <span className="text-[10px] font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded">
                {selectedCountry.flag} {selectedCountry.code}
              </span>
            </div>
            {/* Full-Fit Banner Box (Pictures & Video) */}
            {martBanner.enabled && activeMartSlide && (
              <section
                aria-label="Mart Media Banner"
                className="w-full aspect-video max-h-[260px] rounded-2xl overflow-hidden shadow-md border border-slate-700/40 bg-[#0B132B] relative"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedCategory('All');
                    setBottomTab('categories');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedCategory('All');
                      setBottomTab('categories');
                    }
                  }}
                  aria-label="Explore Mart Catalog"
                  className="w-full h-full block cursor-pointer relative"
                >
                  {activeMartSlide.type === 'video' && !martVideoErr ? (
                    <video
                      ref={martBannerVideoRef}
                      key={activeMartSlide.src}
                      src={activeMartSlide.src}
                      poster={activeMartSlide.poster}
                      autoPlay
                      muted
                      loop={martBannerSlides.length <= 1}
                      playsInline
                      preload="metadata"
                      onCanPlay={(e) => {
                        const vid = e.currentTarget;
                        vid.muted = true;
                        vid.defaultMuted = true;
                        void vid.play().catch(() => {});
                      }}
                      onEnded={() => {
                        if (martBannerSlides.length > 1) {
                          setMartSlideIdx((prev) => (prev + 1) % martBannerSlides.length);
                        }
                      }}
                      onError={() => setMartVideoErr(true)}
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <ResilientImage
                      src={activeMartSlide.type === 'video' ? activeMartSlide.poster : activeMartSlide.src}
                      alt="Smart Choice Mart"
                      className="w-full h-full object-cover block"
                      fallbackIcon="shopping_cart"
                      fallbackLabel={service.title}
                    />
                  )}
                </div>
                {martBannerSlides.length > 1 && (
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs">
                    {martBannerSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        aria-label={`Mart slide ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMartSlideIdx(idx);
                        }}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === safeMartSlideIdx ? 'w-5 bg-[#FF6B35]' : 'w-1.5 bg-white/55'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Dark Navy Mart Brand Overview Card with Full-Fit Service Image */}
            <section className="rounded-2xl bg-gradient-to-br from-[#1C2541] via-[#151F3B] to-[#0B132B] p-4 shadow-sm border border-slate-700/40">
              <div className="flex items-center justify-between gap-3 sm:gap-5">
                <div className="min-w-0 flex-1 space-y-1">
                  <h1
                    className="text-sm sm:text-lg font-extrabold text-white leading-snug"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Smart Choice Mart Store &amp; Express
                  </h1>
                  <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                    Groceries, Mobile Tech, Beauty &amp; Everyday Apparel · Cash on Delivery
                  </p>
                  <div className="text-xs font-extrabold text-[#FBBF24] tabular-nums">
                    Starting {formatPrice(95)} · Free Delivery Above {formatPrice(FREE_DELIVERY_THRESHOLD)}
                  </div>
                </div>

                <div className="w-24 h-18 sm:w-32 sm:h-22 rounded-xl bg-[#0B132B] shadow overflow-hidden shrink-0 border border-white/25">
                  <ResilientImage
                    src={service.imageUrl}
                    alt={service.alt}
                    className="w-full h-full object-cover block"
                    fallbackGradient={service.fallbackGradient}
                    fallbackIcon="shopping_bag"
                    fallbackLabel={service.title}
                  />
                </div>
              </div>
            </section>

            {/* Top Mart Categories (matches video 00:02-00:06) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm sm:text-base font-extrabold text-[#0F172A]"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Top Mart Categories
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  5 Collections · Cash on Delivery
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                {CATEGORY_CARDS.map((cat) => (
                  <div
                    key={cat.category}
                    className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                        <ResilientImage
                          src={cat.imageUrl}
                          alt={cat.category}
                          className="w-full h-full object-cover block"
                          fallbackGradient="from-slate-200 to-slate-300"
                          fallbackIcon="category"
                          fallbackLabel={cat.category}
                        />
                      </div>
                      <div className="p-2.5 sm:p-3 space-y-0.5">
                        <div className="text-[10px] font-bold text-[#EA580C] truncate">
                          {cat.kicker}
                        </div>
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] leading-tight truncate">
                          {cat.category}
                        </h3>
                        <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                          {cat.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.category);
                          setBottomTab('categories');
                        }}
                        className="w-full min-h-[36px] rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>Explore</span>
                        <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Approved Partner Stores (7-Day Automatic Top Placement) */}
            {approvedMartStores.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="text-sm sm:text-base font-extrabold text-[#0F172A]"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Featured Local Stores
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMartStoresMap((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        showMartStoresMap
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">location_on</span>
                      <span>{showMartStoresMap ? 'Hide Live Map' : 'Live Google Map'}</span>
                    </button>
                    <span className="text-[11px] font-bold text-[#FF6B35]">
                      {approvedMartStores.length} Active
                    </span>
                  </div>
                </div>
                {showMartStoresMap && (() => {
                  const storePins: ServiceMapPinItem[] = approvedMartStores.map((st, idx) => {
                    const c = resolveEntityCoords({
                      lat: st.lat,
                      lng: st.lng,
                      liveLocation: st.registrationProfile?.liveLocation,
                      mapPin: st.registrationProfile?.mapPin,
                      countryCode: selectedCountry.code,
                      countryName: selectedCountry.name,
                      city: st.city || city,
                      area: st.area,
                      offsetIndex: idx,
                    });
                    return {
                      id: st.id,
                      label: st.name,
                      subtitle: st.area || st.city || city,
                      lat: c.lat,
                      lng: c.lng,
                      isOnline: st.online,
                    };
                  });
                  return (
                    <MultiPinServiceMapCard
                      apiKey={mapsConfig.apiKey}
                      quotaExceeded={mapsConfig.quotaExceeded}
                      title={`Smart Mart Stores Live Map (${selectedCountry.name})`}
                      pins={storePins}
                      centerCoords={gpsCoords}
                      userGps={gpsCoords}
                      region={selectedCountry.code}
                      heightClass="h-48"
                    />
                  );
                })()}
                <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {approvedMartStores.map((store) => {
                    const promo = getNewBusinessPromoStatus(store);
                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory('All');
                          setBottomTab('categories');
                        }}
                        className={`min-w-[205px] max-w-[235px] rounded-2xl p-2.5 border text-left flex items-center gap-2.5 cursor-pointer transition-all shrink-0 ${
                          promo.isFeatured
                            ? 'bg-gradient-to-r from-orange-50 to-amber-50 border-[#FF6B35]/60 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                          <ResilientImage
                            src={store.photoUrl || MART_IMAGES.groceries}
                            alt={store.name}
                            className="w-full h-full object-cover block"
                            fallbackGradient="from-slate-200 to-slate-300"
                            fallbackIcon="storefront"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          {promo.isFeatured && (
                            <span className="inline-block mb-0.5 px-1.5 py-0.5 rounded bg-[#FF6B35] text-white text-[9px] font-extrabold uppercase tracking-wider">
                              {promo.badgeLabel}
                            </span>
                          )}
                          <div className="text-xs font-extrabold text-[#0F172A] truncate">
                            {store.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {store.area || store.city || city} · ★ {store.rating}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Same Signature Mart Products Grid (matches video 00:06-00:08) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm sm:text-base font-extrabold text-[#0F172A]"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Featured Mart Products
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setBottomTab('categories');
                  }}
                  className="text-xs font-bold text-[#FF6B35] hover:underline cursor-pointer whitespace-nowrap"
                >
                  View All ({allProducts.length}) →
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                {allProducts.slice(0, 6).map((product) => renderVideoProductCard(product))}
              </div>
            </section>

            {/* Featured Seller Hubs List (matches video 00:09-00:11) */}
            <section className="rounded-2xl bg-white border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
              {allProducts.slice(0, 3).map((item) => {
                const promo = getNewBusinessPromoStatus(item);
                return (
                  <button
                    key={`hub-${item.id}`}
                    type="button"
                    onClick={() => openQuickView(item)}
                    className="w-full p-3 flex items-center gap-3 hover:bg-slate-50 text-left cursor-pointer transition-colors"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                      <ResilientImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover block"
                        fallbackGradient="from-slate-200 to-slate-300"
                        fallbackIcon="storefront"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <div className="text-xs font-extrabold text-[#0F172A] truncate">
                          {item.brand} · {city}
                        </div>
                        {promo.isFeatured && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FF6B35] text-white text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                            {promo.badgeLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.name}</div>
                      <div className="text-xs font-extrabold text-[#0F172A] mt-0.5 tabular-nums">
                        {formatPrice(item.priceAmount)}
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                      chevron_right
                    </span>
                  </button>
                );
              })}
            </section>

            {/* Official Storefront Footer (matches video 00:11) */}
            <footer className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <MartBrandEmblem size="md" />
                <div className="min-w-0">
                  <div
                    className="text-sm font-extrabold text-[#0F172A] truncate"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Smart Choice Mart
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Official Storefront &amp; Marketplace · {selectedFlag} {selectedCurrency}
                  </div>
                </div>
              </div>
            </footer>
          </>
        )}

        {/* ==================== 2. CATEGORIES & CATALOG TAB ==================== */}
        {bottomTab === 'categories' && (
          <>
            {/* Header Card matching video 00:12 */}
            <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex items-center gap-3">
              <MartBrandEmblem size="md" />
              <div className="min-w-0">
                <h1
                  className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-tight"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Mart Categories &amp; Catalog
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Browse verified products across all 5 Smart Choice Mart collections
                </p>
              </div>
            </section>

            {/* Horizontal Category Chips with Counts */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {MART_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                const count = categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E293B] border-[#1E293B] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {/* Filter Input & Sort Select (matches video 00:13) */}
            <section className="space-y-2.5">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter catalog items..."
                  className="w-full min-h-[42px] bg-white border border-slate-200 rounded-xl pl-10 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <select
                aria-label="Sort catalog items"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="w-full min-h-[42px] bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF6B35] cursor-pointer"
              >
                <option value="featured">Sort: Most Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
              </select>
            </section>

            {totalCartItems > 0 && (
              <div className="rounded-2xl bg-[#1E293B] text-white p-3 flex items-center justify-between gap-3 shadow-sm">
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {totalCartItems} {totalCartItems === 1 ? 'Item' : 'Items'} in My Cart
                  </div>
                  <div className="text-xs font-extrabold text-[#FBBF24] tabular-nums">
                    Subtotal: {formatPrice(subtotal)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBottomTab('cart')}
                  className="min-h-[38px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] text-[#0F172A] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open My Cart →
                </button>
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <section className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
                <span className="material-symbols-outlined text-[36px] text-slate-400">
                  search_off
                </span>
                <p className="text-sm font-bold text-[#0F172A]">
                  No Mart items matched your filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              </section>
            ) : (
              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                {filteredProducts.map((product) => renderVideoProductCard(product))}
              </section>
            )}
          </>
        )}

        {/* ==================== 3. MY CART TAB ==================== */}
        {bottomTab === 'cart' && (
          <>
            {cartLines.length === 0 ? (
              /* Exact Empty Cart Card matching video 00:17-00:20 */
              <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-8 sm:p-10 text-center space-y-4">
                <div className="flex justify-center">
                  <MartBrandEmblem size="lg" />
                </div>
                <div className="space-y-1.5">
                  <h2
                    className="text-lg font-extrabold text-[#0F172A]"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Your Cart is Empty
                  </h2>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Add groceries, mobile tech, beauty kits, or everyday apparel from the
                    storefront.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBottomTab('home')}
                  className="min-h-[44px] px-6 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-xs sm:text-sm font-bold cursor-pointer shadow-sm"
                >
                  Explore Smart Choice Mart
                </button>
              </section>
            ) : (
              <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 space-y-3">
                  {cartLines.map(({ product, qty, variant }) => (
                    <div
                      key={product.id}
                      className="rounded-2xl bg-white border border-slate-200 shadow-sm p-3 flex gap-3 items-center"
                    >
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                        <ResilientImage
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover block"
                          fallbackGradient="from-slate-200 to-slate-300"
                          fallbackIcon="shopping_bag"
                          fallbackLabel={product.brand}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] leading-snug line-clamp-2">
                            {product.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setExactCartItem(product, 0, variant)}
                            aria-label={`Remove ${product.name}`}
                            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[17px]">delete</span>
                          </button>
                        </div>

                        <div className="text-[11px] text-slate-500">
                          Option: <span className="font-semibold text-slate-700">{variant}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-sm font-extrabold text-[#0F172A] tabular-nums">
                            {formatPrice(product.priceAmount * qty)}
                          </span>

                          <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => updateCartQty(product, -1)}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                            >
                              -
                            </button>
                            <span className="text-xs font-extrabold text-slate-900 min-w-[18px] text-center tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(product, 1)}
                              className="w-7 h-7 rounded-lg bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handlePlaceOrder}
                  className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h3
                      className="text-sm font-extrabold text-[#0F172A] uppercase tracking-wide"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      Delivery &amp; Bill Summary
                    </h3>
                    <span className="text-xs font-bold text-[#EA580C]">
                      {selectedFlag} {selectedCurrency}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      required
                      placeholder="Delivery Address"
                      className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                        placeholder="Mobile Number"
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                      />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                      />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                      <div className="text-[11px] font-extrabold text-[#0F172A]">
                        Delivery Option
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setFulfillmentType('delivery')}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            fulfillmentType === 'delivery'
                              ? 'bg-[#FACC15] border-[#0F172A] text-black font-extrabold'
                              : 'bg-white border-slate-200 text-slate-700 font-bold'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-[11px]">
                            <span className="material-symbols-outlined text-[16px]">
                              delivery_dining
                            </span>
                            <span>Delivery by Smart Choice Rider</span>
                          </span>
                          <span className="text-[11px] font-black tabular-nums">
                            {formatPrice(calculateDeliveryCharge(deliveryDistanceKm))}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFulfillmentType('pickup')}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            fulfillmentType === 'pickup'
                              ? 'bg-[#1E293B] border-[#1E293B] text-white font-extrabold'
                              : 'bg-white border-slate-200 text-slate-700 font-bold'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-[11px]">
                            <span className="material-symbols-outlined text-[16px]">
                              storefront
                            </span>
                            <span>Pickup by Customer</span>
                          </span>
                          <span className="text-[11px] font-black">Free</span>
                        </button>
                      </div>
                      {fulfillmentType === 'delivery' && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="font-bold text-slate-600">Distance:</span>
                          {[2, 3, 5, 10].map((km) => (
                            <button
                              key={km}
                              type="button"
                              onClick={() => setDeliveryDistanceKm(km)}
                              className={`px-2 py-0.5 rounded-md border font-bold cursor-pointer ${
                                deliveryDistanceKm === km
                                  ? 'bg-[#FF6B35] border-[#FF6B35] text-white'
                                  : 'bg-white border-slate-300 text-slate-700'
                              }`}
                            >
                              {km} km
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(['Express (20–30 mins)', 'Scheduled Today'] as const).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setDeliverySlot(slot)}
                          className={`min-h-[40px] px-2.5 py-2 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                            deliverySlot === slot
                              ? 'bg-[#1E293B] border-[#1E293B] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          'Cash on Delivery',
                          'Card',
                          'Smart Wallet',
                          'Company Bank',
                          'Mobile Pay',
                          'Global Bank',
                        ] as const
                      )
                        .filter(
                          (method) =>
                            (martRule.codAllowed || method !== 'Cash on Delivery') &&
                            (globalBankEnabled || method !== 'Global Bank')
                        )
                        .map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPaymentMethod(method)}
                            className={`min-h-[40px] px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                              paymentMethod === method
                                ? 'bg-[#FF6B35] border-[#FF6B35] text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            {method === 'Cash on Delivery' ? 'Cash (COD)' : method}
                          </button>
                        ))}
                    </div>

                    <div className="rounded-xl bg-blue-50 border border-blue-200 p-2.5 text-[11px] space-y-1">
                      <div className="font-extrabold text-slate-900">
                        {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode}) · 30-Min Grocery Delivery
                      </div>
                      <div className="text-slate-700">
                        <strong>Banks:</strong> {countryPay.bankNames.join(', ')} ·{' '}
                        <strong>Mobile Pay:</strong> {countryPay.mobileNames.join(', ')}
                      </div>
                    </div>

                    {paymentMethod === 'Smart Wallet' && balanceVisibility.showCustomerBalance && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-700">
                          Your Balance:{' '}
                          <strong className="text-[#0F172A]">{formatPrice(walletBalance)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setBottomTab('profile')}
                          className="font-bold text-[#EA580C] hover:underline cursor-pointer"
                        >
                          Top Up →
                        </button>
                      </div>
                    )}

                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Gate / delivery instructions (optional)"
                      className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                    />
                  </div>

                  <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200 tabular-nums">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Items Subtotal ({totalCartItems})</span>
                      <span className="font-bold text-[#0F172A]">{formatPrice(subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>
                        {fulfillmentType === 'delivery'
                          ? 'Delivery by Smart Choice Rider'
                          : 'Pickup by Customer'}
                      </span>
                      <span className="font-bold text-[#0F172A]">
                        {deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-extrabold">
                      <span className="text-[#0F172A]">Total Bill</span>
                      <span className="text-[#EA580C] text-base">{formatPrice(totalBill)}</span>
                    </div>
                  </div>

                  <CustomerRangeDebugBanner
                    serviceId="mart"
                    countryCode={session.customer?.countryCode || selectedCountry.code}
                    city={city}
                    address={address.trim()}
                    lat={gpsCoords.lat}
                    lng={gpsCoords.lng}
                    preferredPartnerId={partnerSession?.id}
                    preferredPartnerName={partnerSession?.name || 'Smart Choice Mart Shop'}
                    theme="light"
                  />

                  <button
                    type="submit"
                    className="w-full min-h-[48px] rounded-xl bg-[#FF6B35] hover:bg-[#F77F00] text-white text-sm font-extrabold shadow-lg shadow-[#FF6B35]/30 flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    <span>Confirm Mart Order · {formatPrice(totalBill)}</span>
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                </form>
              </div>
              </>
            )}
          </>
        )}

        {/* ==================== 4. UNIFIED 3-WAY ORDER GROUP CHAT (Customer + Partner + Delivery Boy) ==================== */}
        {bottomTab === 'chat' && (
          <section className="space-y-3">
            <OrderGroupChatView
              viewerRole="customer"
              viewerId={session.customer?.id || session.customer?.email || 'customer'}
              viewerName={accountName || session.customer?.name || 'Customer'}
              serviceFilter="mart"
              initialOrderId={selectedGroupChatOrderId}
              fallbackRooms={syncedOrders.map((ord) => {
                const finRec = finance.orders.find((f) => f.id === ord.id);
                const disp = deliveryBoyState.dispatchOrders[ord.id];
                return {
                  orderId: ord.id,
                  serviceId: 'mart',
                  customerName: accountName || finRec?.customerName || 'Customer',
                  customerPhone: phone || finRec?.customerPhone,
                  customerPhoto: profilePhoto || finRec?.customerPhoto,
                  partnerId: finRec?.partnerId || disp?.storePartnerId,
                  partnerName: finRec?.partnerName || disp?.storeName || 'Mart Partner',
                  riderId: disp?.assignedRiderId || finRec?.assignedRiderId || '',
                  riderName: disp?.assignedRiderName || finRec?.assignedRiderName || '',
                  riderMobile: disp?.assignedRiderMobile || finRec?.assignedRiderMobile || '',
                  orderSummary: ord.itemsSummary || finRec?.summary || 'Mart Order',
                  orderStatus: finRec?.bookingStatus || ord.status,
                  countryCode: selectedCountry.code,
                };
              })}
              onToast={onOrderConfirmed}
            />
          </section>
        )}

        {/* ==================== 5. MY ORDERS, ORDER HISTORY & ALL DELIVERY STATUSES ==================== */}
        {bottomTab === 'orders' && (
          <section className="space-y-4">
            {/* Header Card with Order History Filter */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MartBrandEmblem size="md" />
                  <div className="min-w-0">
                    <h1
                      className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-tight"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      MART Bookings &amp; Live Status
                    </h1>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                      Only SMART CHOICE MART orders &amp; live delivery tracking appear here
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0 tabular-nums">
                  {syncedOrders.length} Mart Orders
                </span>
              </div>

              <BookingStatusFilterBar
                filter={ordersFilter}
                onChange={setOrdersFilter}
                counts={martStatusCounts}
                theme="light"
              />
            </div>

            {syncedOrders.length > 0 && (
              <CustomerPaymentProofBox
                variant="light"
                serviceId="mart"
                serviceName="Smart Mart"
                defaultAmount={syncedOrders[0].total}
                defaultPaymentMethod={syncedOrders[0].paymentMethod}
                defaultOrderId={syncedOrders[0].id}
                defaultCustomerName={accountName}
                defaultCustomerPhone={phone}
                onProofSubmitted={(prf) =>
                  onOrderConfirmed(`Payment Screenshot #${prf.id} sent to Company!`)
                }
              />
            )}

            {/* Dark Navy Live Location Map Card */}
            <div className="rounded-2xl bg-[#1E293B] text-white p-4 sm:p-5 shadow-md border border-slate-700/60 space-y-3">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-[#FF6B35] mt-0.5 shrink-0">
                  location_on
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-white">
                    Live Location Map · Order #{latestOrder?.id || 'SCM-LIVE'}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate mt-0.5">
                    {latestOrder
                      ? latestOrder.itemsSummary
                      : 'Place a Mart order or sync your high-accuracy delivery GPS pin'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleManualGpsSync}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] text-[#0F172A] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98]"
              >
                <span className="material-symbols-outlined text-[18px]">my_location</span>
                <span>
                  {gpsSyncing ? 'Syncing High-Accuracy GPS...' : 'Sync My High-Accuracy GPS'}
                </span>
              </button>

              <a
                href={`https://maps.google.com/?q=${gpsCoords.lat},${gpsCoords.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 text-[#0F172A] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[17px] text-[#FF6B35]">map</span>
                <span>Open Pin in Google Maps</span>
              </a>

              <div className="rounded-xl bg-[#0F172A] border border-emerald-500/30 px-3.5 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-400 tabular-nums">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span>
                      LIVE PIN: {gpsCoords.lat.toFixed(6)}, {gpsCoords.lng.toFixed(6)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGpsAutoSync((v) => !v)}
                    className="text-[10px] font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    {gpsAutoSync ? 'Pause' : 'Resume'}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400">
                  Live · Updating every 5s · {gpsLastSyncText}
                </div>
              </div>

              {(() => {
                const storePinSource = approvedMartStores[0];
                const storePin = storePinSource
                  ? {
                      ...resolveEntityCoords({
                        lat: storePinSource.lat,
                        lng: storePinSource.lng,
                        liveLocation: storePinSource.registrationProfile?.liveLocation,
                        mapPin: storePinSource.registrationProfile?.mapPin,
                        countryCode: selectedCountry.code,
                        countryName: selectedCountry.name,
                        city: storePinSource.city || city,
                        area: storePinSource.area,
                      }),
                      label: storePinSource.name,
                    }
                  : null;
                return (
                  <LocationPinCard
                    apiKey={mapsConfig.apiKey}
                    quotaExceeded={mapsConfig.quotaExceeded}
                    lat={gpsCoords.lat}
                    lng={gpsCoords.lng}
                    title={`Delivery GPS · #${latestOrder?.id || 'SCM-LIVE'}`}
                    address={latestOrder?.address || `${city}, ${selectedCountry.name}`}
                    region={selectedCountry.code}
                    heightClass="h-44"
                    secondaryPin={storePin}
                    interactivePinSelect
                    onPinChange={(next) => {
                      setGpsCoords(next);
                      setHasUserGpsPin(true);
                      setGpsLastSyncText('Pinned on Google Map');
                    }}
                    darkTheme
                  />
                );
              })()}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center space-y-4 shadow-xs">
                <span className="material-symbols-outlined text-[36px] text-slate-400">
                  local_shipping
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {syncedOrders.length === 0
                      ? 'No Mart Orders Found'
                      : `No ${ordersFilter.replace('_', ' ')} Mart Orders`}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Every Mart order tracks all 5 live delivery sub-statuses below. Add items to
                    My Cart and checkout to watch live progression.
                  </p>
                </div>

                {/* All 5 Delivery Sub-Statuses Overview */}
                <div className="grid grid-cols-5 gap-1.5 text-left">
                  {ORDER_STEPS.map((st, idx) => (
                    <div
                      key={st.key}
                      className="rounded-xl p-2 bg-slate-50 border border-slate-200 text-center space-y-1"
                    >
                      <span className="material-symbols-outlined text-[16px] text-[#FF6B35]">
                        {st.icon}
                      </span>
                      <div className="text-[10px] font-bold text-[#0F172A] leading-tight">
                        {idx + 1}. {st.label}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setBottomTab('categories')}
                  className="min-h-[42px] px-5 rounded-xl bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                >
                  Start Shopping
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredOrders.map((order) => {
                  const isCancelled = order.status === 'cancelled';
                  const isPending = order.status === 'pending';
                  const currentStepIdx = isCancelled
                    ? -1
                    : Math.max(
                        0,
                        ORDER_STEPS.findIndex((s) => s.key === order.status)
                      );
                  const decisionLabel = isCancelled
                    ? 'Cancelled'
                    : isPending
                      ? 'Pending Acceptance'
                      : order.status === 'confirmed'
                        ? 'Accepted'
                        : ORDER_STEPS[currentStepIdx]?.label || order.status;

                  return (
                    <div
                      key={order.id}
                      className={`rounded-2xl border shadow-sm p-4 space-y-3.5 ${
                        isCancelled
                          ? 'bg-rose-50/40 border-rose-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-[#0F172A]">
                              Order #{order.id}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                                isCancelled
                                  ? 'bg-rose-100 text-rose-700 border-rose-300'
                                  : isPending
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {decisionLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {order.createdAt} · {order.deliverySlot} · {order.paymentMethod}
                          </div>
                        </div>
                        <span className="text-sm font-extrabold text-[#EA580C] tabular-nums">
                          {formatPrice(order.total)}
                        </span>
                      </div>

                      {isCancelled ? (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0">
                            cancel
                          </span>
                          <span>
                            Order Cancelled
                            {order.cancelledBy ? ` by ${order.cancelledBy.toUpperCase()}` : ''}
                            {order.cancelReason ? ` — ${order.cancelReason}` : ''}
                          </span>
                        </div>
                      ) : (
                        <>
                          {isPending && (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                              <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0">
                                schedule
                              </span>
                              <span>
                                Waiting for Mart Partner / Admin to accept your order.
                              </span>
                            </div>
                          )}

                          {/* Unified Live 6-Stage Delivery Tracking Bar */}
                          {(() => {
                            const finRec = finance.orders.find((f) => f.id === order.id);
                            const payBadge = finRec
                              ? getOrderPaymentBadgeType(finRec)
                              : (order.paymentMethod || '').toLowerCase().includes('cash')
                                ? 'CASH'
                                : (order.paymentMethod || '').toLowerCase().includes('card')
                                  ? 'CARD'
                                  : 'ONLINE';
                            const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
                            return (
                              <div className="space-y-1.5">
                                <LiveOrderTrackingBar
                                  compact
                                  stageIndex={
                                    typeof finRec?.flowStageIndex === 'number'
                                      ? finRec.flowStageIndex
                                      : Math.max(0, currentStepIdx)
                                  }
                                  bookingStatus={finRec?.bookingStatus}
                                  collectedPaymentType={payBadge}
                                  paymentClearStatus={clearLabel}
                                />
                                <CustomerAssignedRiderCard
                                  orderId={order.id}
                                  serviceOrder={finRec}
                                  fulfillmentType={finRec?.fulfillmentType || 'delivery'}
                                  bookingStatus={finRec?.bookingStatus || (order.status === 'cancelled' ? 'cancelled' : undefined)}
                                  customerLat={gpsCoords.lat}
                                  customerLng={gpsCoords.lng}
                                  onOpenGroupChat={(oid) => {
                                    setSelectedGroupChatOrderId(oid);
                                    setBottomTab('chat');
                                  }}
                                  compact
                                />
                              </div>
                            );
                          })()}
                        </>
                      )}

                      {/* Delivery Sub-Status Timeline Log */}
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                        <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[15px] text-[#FF6B35]">
                            timeline
                          </span>
                          <span>Delivery Sub-Status Updates</span>
                        </div>
                        <div className="space-y-1.5">
                          {ORDER_STEPS.map((step, idx) => {
                            const done = idx <= currentStepIdx;
                            const logged = order.statusHistory?.find((h) => h.status === step.key);
                            return (
                              <div
                                key={`${order.id}-log-${step.key}`}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      done ? 'bg-emerald-500' : 'bg-slate-300'
                                    }`}
                                  />
                                  <span
                                    className={`font-bold truncate ${
                                      done ? 'text-[#0F172A]' : 'text-slate-400'
                                    }`}
                                  >
                                    {step.label}
                                  </span>
                                  <span
                                    className={`truncate ${
                                      done ? 'text-slate-600' : 'text-slate-400'
                                    }`}
                                  >
                                    · {logged?.detail || step.detail}
                                  </span>
                                </div>
                                <span className="text-[10px] font-semibold text-slate-500 shrink-0 tabular-nums">
                                  {logged?.time || (done ? order.createdAt : 'Pending')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                        {order.items.map((item) => (
                          <div
                            key={`${order.id}-${item.productId}`}
                            className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-1.5 pr-3 shrink-0"
                          >
                            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                              <ResilientImage
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-full h-full object-cover block"
                                fallbackGradient="from-slate-200 to-slate-300"
                                fallbackIcon="shopping_bag"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-[#0F172A] max-w-[160px] truncate">
                                {item.qty}x {item.name}
                              </div>
                              <div className="text-[10px] text-slate-500">{item.variant}</div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <div className="truncate">
                          Deliver to:{' '}
                          <span className="font-semibold text-slate-800">{order.address}</span> (
                          {order.phone})
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMapOrderId((prev) => (prev === order.id ? null : order.id))
                          }
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                            expandedMapOrderId === order.id
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[13px]">location_on</span>
                          <span>{expandedMapOrderId === order.id ? 'Hide Map' : 'Live Map'}</span>
                        </button>
                      </div>

                      {expandedMapOrderId === order.id && (() => {
                        const ordCoords = resolveEntityCoords({
                          lat: gpsCoords.lat,
                          lng: gpsCoords.lng,
                          countryCode: selectedCountry.code,
                          countryName: selectedCountry.name,
                          city,
                          area: order.address,
                        });
                        return (
                          <LocationPinCard
                            apiKey={mapsConfig.apiKey}
                            quotaExceeded={mapsConfig.quotaExceeded}
                            lat={ordCoords.lat}
                            lng={ordCoords.lng}
                            title={`Order #${order.id}`}
                            address={order.address}
                            region={selectedCountry.code}
                            heightClass="h-40"
                          />
                        );
                      })()}

                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        {order.status === 'delivered' && (() => {
                          const finRec = finance.orders.find((f) => f.id === order.id);
                          if (finRec?.customerRating) {
                            return (
                              <span className="min-h-[38px] px-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5">
                                <span>★ {finRec.customerRating}/5 Rated</span>
                                {finRec.customerReview ? (
                                  <span className="font-normal text-slate-600 truncate max-w-[160px]">
                                    · &ldquo;{finRec.customerReview}&rdquo;
                                  </span>
                                ) : null}
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openCustomerRatingModal(order.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">star</span>
                              <span>Rate &amp; Review</span>
                            </button>
                          );
                        })()}
                        {order.status !== 'delivered' && order.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => advanceOrderStatus(order.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {order.status === 'pending' ? 'Accept Order' : 'Update Delivery Step'}
                          </button>
                        )}
                        {order.status !== 'delivered' && order.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelMartOrder(order.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {at.cancelOrderBtn}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceBill(buildMartBillData(order))}
                          className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                          <span>Bill / Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadReceipt(order)}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">download</span>
                          <span>PDF Receipt</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorder(order)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          Reorder All
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroupChatOrderId(order.id);
                            setBottomTab('chat');
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          Chat
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================== 5. PROFILE, ACCOUNT, WALLET & PARTNER STUDIO TAB ==================== */}
        {bottomTab === 'profile' && (
          <section className="space-y-4">
            {/* Profile Sub-Mode Switcher: Account & Wallet | Saved */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-slate-200 shadow-xs">
              <button
                type="button"
                onClick={() => setProfileSubMode('account')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  profileSubMode === 'account'
                    ? 'bg-[#1E293B] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Profile &amp; Wallet
              </button>
              <button
                type="button"
                onClick={() => setProfileSubMode('saved')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  profileSubMode === 'saved'
                    ? 'bg-[#1E293B] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Saved ({savedProducts.length})
              </button>
            </div>

            {profileSubMode === 'saved' && (
              <div className="space-y-3">
                {savedProducts.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
                    <span className="material-symbols-outlined text-[36px] text-slate-400">
                      favorite_border
                    </span>
                    <p className="text-sm font-bold text-[#0F172A]">
                      No saved items yet. Tap the heart icon on any product photo to save it here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setBottomTab('categories')}
                      className="min-h-[42px] px-4 rounded-xl bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                    >
                      Explore Mart Catalog
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {savedProducts.map((product) => renderVideoProductCard(product))}
                  </div>
                )}
              </div>
            )}

            {profileSubMode === 'account' && (
              <div className="space-y-4">
                {/* Rider, Profile & QR, Settings Section (inside Profile) */}
                <ProfileRiderSectionCard
                  memberName={accountName || session.customer?.name || 'Smart Choice Member'}
                  memberId={session.customer?.id}
                  riderFeeLabel={formatPrice(calculateDeliveryCharge(deliveryDistanceKm))}
                  onOpenWallet={() => setBottomTab('wallet')}
                />

                {/* Profile Card: Name, Mobile, Email, Address, Photo (exact audio requirements from video) */}
                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-16 h-16 rounded-full bg-[#F1F3F5] border-2 border-[#D4AF37] flex items-center justify-center overflow-hidden shadow-sm">
                          {profilePhoto ? (
                            <img
                              src={profilePhoto}
                              alt={accountName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[28px] text-[#64748B]">
                              photo_camera
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => accountGalleryInputRef.current?.click()}
                          aria-label="Edit profile photo"
                          className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#FF6B35] border-2 border-white text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">edit</span>
                        </button>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                            Mart Member Profile
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600">Active</span>
                        </div>
                        <h2
                          className="text-base sm:text-lg font-extrabold text-[#0F172A] truncate mt-0.5"
                          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                        >
                          {accountName}
                        </h2>
                        <div className="text-[11px] text-slate-500 truncate">
                          {phone} · {email}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBottomTab('chat')}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px] text-[#FF6B35]">
                        chat
                      </span>
                      <span>Mart Support</span>
                    </button>
                  </div>

                  {/* #F1F3F5 Camera Container: Camera se lo & Gallery se */}
                  <input
                    ref={accountCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleAccountPhotoUpload}
                    className="hidden"
                  />
                  <input
                    ref={accountGalleryInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAccountPhotoUpload}
                    className="hidden"
                  />
                  <div className="p-3 rounded-xl bg-[#F1F3F5] border-2 border-dashed border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-[22px] text-[#64748B]">
                        photo_camera
                      </span>
                      <div className="text-left">
                        <div className="text-xs font-bold text-[#0F172A]">Profile Photo</div>
                        <div className="text-[11px] text-[#475569]">
                          Camera se lo or Gallery se upload karo.
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => accountCameraInputRef.current?.click()}
                        className="min-h-[38px] px-3 rounded-lg bg-[#1E293B] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[15px] text-[#FF6B35]">
                          photo_camera
                        </span>
                        <span>Camera se lo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => accountGalleryInputRef.current?.click()}
                        className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[15px] text-[#EA580C]">
                          image
                        </span>
                        <span>Gallery se</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Profile Metrics */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setBottomTab('orders')}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center cursor-pointer hover:border-[#FF6B35]"
                    >
                      <div className="text-base font-extrabold text-[#0F172A] tabular-nums">
                        {syncedOrders.length}
                      </div>
                      <div className="text-[10px] text-slate-500 font-bold">My Orders</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSubMode('saved')}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center cursor-pointer hover:border-[#FF6B35]"
                    >
                      <div className="text-base font-extrabold text-rose-600 tabular-nums">
                        {savedProducts.length}
                      </div>
                      <div className="text-[10px] text-slate-500 font-bold">Saved</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBottomTab('cart')}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center cursor-pointer hover:border-[#FF6B35]"
                    >
                      <div className="text-base font-extrabold text-[#EA580C] tabular-nums">
                        {totalCartItems}
                      </div>
                      <div className="text-[10px] text-slate-500 font-bold">In Cart</div>
                    </button>
                  </div>

                  {/* Profile Fields: Name, Mobile, Email, City, Area, Address */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-[#FF6B35]">
                        badge
                      </span>
                      <span>Profile Details (Name, Mobile, Email &amp; Address)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          1. Full Name *
                        </label>
                        <input
                          type="text"
                          value={accountName}
                          onChange={(e) => setAccountName(e.target.value)}
                          placeholder="Full Name"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          2. Mobile Number *
                        </label>
                        <input
                          type="tel"
                          autoComplete="one-time-code"
                          data-lpignore="true"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Enter Mobile Number"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          3. Email Address *
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@email.com"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          4. City / Region *
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Islamabad, Karachi, Dubai"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          5. Area / Sector *
                        </label>
                        <input
                          type="text"
                          value={area}
                          onChange={(e) => setArea(e.target.value)}
                          placeholder="Area / Community"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600">
                          6. House / Building / Street *
                        </label>
                        <input
                          type="text"
                          value={building}
                          onChange={(e) => setBuilding(e.target.value)}
                          placeholder="Street, House / Apt No."
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                    </div>

                    {profileErr && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                        {profileErr}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSaveProfileData}
                      className="w-full min-h-[46px] rounded-xl bg-[#FF6B35] hover:bg-[#F77F00] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#FF6B35]/25"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {profileSaved ? 'check_circle' : 'save'}
                      </span>
                      <span>{profileSaved ? 'Profile Saved' : 'Save Profile Data'}</span>
                    </button>

                    {session.activeRole === 'customer' && (
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                        className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        <span>Logout</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== 6. WALLET TAB ==================== */}
        {bottomTab === 'wallet' && (
          <section className="space-y-4">
                <CustomerBonusReferralCard
                  session={session}
                  serviceScope="mart"
                  customerName={accountName}
                  customerPhone={phone}
                  variant="light"
                  onWalletCredited={(amt) => {
                    setWalletBalance((prev) => Math.round((prev + amt) * 100) / 100);
                  }}
                  onNotify={(msg) => onOrderConfirmed(msg)}
                />

                {/* Dark Navy Wallet Card matching Video Palette */}
                <div className="rounded-2xl p-5 bg-gradient-to-br from-[#1C2541] via-[#131a33] to-[#0B132B] text-white border border-slate-700/60 shadow-md space-y-4">
                  {balanceVisibility.showCustomerBalance && (
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums"
                        style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                      >
                        Your Balance: {formatPrice(walletBalance)}
                      </h3>
                      <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-[#FBBF24]/40 text-xs font-bold text-white">
                        {selectedFlag} {selectedCurrency}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {[100, 250, 500].map((amt) => {
                      const selected = Number(customTopUp) === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCustomTopUp(String(amt))}
                          className={`min-h-[40px] py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#FF6B35] border-[#FF6B35] text-white shadow'
                              : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                          }`}
                        >
                          + {formatPrice(amt)}
                        </button>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleOpenAddFunds();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={customTopUp}
                      onChange={(e) => setCustomTopUp(e.target.value)}
                      placeholder="Select or enter amount..."
                      className="flex-1 min-h-[42px] bg-[#0F172A] border border-slate-600 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF6B35] hover:bg-[#F77F00] text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Add Funds
                    </button>
                  </form>
                </div>

                {/* Top-Up Payment Transaction History (Pending / Success / Failed) */}
                <WalletTopUpHistoryList
                  ownerRole="customer"
                  onNotify={onOrderConfirmed}
                />

                {/* Withdraw Funds (Bank Account / Mobile Payment / Global Payment) */}
                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4
                      className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      <span className="material-symbols-outlined text-[#FF6B35] text-[20px]">
                        payments
                      </span>
                      <span>Withdraw Funds</span>
                    </h4>
                    <span className="text-[11px] font-bold text-[#EA580C]">Select Method</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'bank', label: 'Bank Account', icon: 'account_balance' },
                        { id: 'mobile', label: 'Mobile Payment', icon: 'smartphone' },
                        { id: 'global', label: 'Global Payment', icon: 'public' },
                      ] as const
                    ).map((tab) => {
                      const active = wdMethod === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setWdMethod(tab.id);
                            setWdErr(null);
                          }}
                          className={`min-h-[54px] py-2 px-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1E293B] border-[#1E293B] text-white font-bold'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                          <span className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap">
                            {tab.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <form onSubmit={handleWithdrawSubmit} className="space-y-3">
                    {wdMethod === 'bank' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <select
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        >
                          <option value="Meezan Bank / HBL">Meezan Bank / HBL</option>
                          <option value="Emirates NBD">Emirates NBD</option>
                          <option value="Dubai Islamic Bank (DIB)">Dubai Islamic Bank (DIB)</option>
                          <option value="First Abu Dhabi Bank (FAB)">First Abu Dhabi Bank (FAB)</option>
                          <option value="Mashreq Bank">Mashreq Bank</option>
                          <option value="Other Local / Intl Bank">Other Local / Intl Bank</option>
                        </select>
                        <input
                          type="text"
                          value={bankHolder}
                          onChange={(e) => setBankHolder(e.target.value)}
                          placeholder="Account Holder Name *"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                        <input
                          type="text"
                          value={bankIban}
                          onChange={(e) => setBankIban(e.target.value)}
                          placeholder="IBAN / Account Number *"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                        <input
                          type="text"
                          value={bankSwift}
                          onChange={(e) => setBankSwift(e.target.value)}
                          placeholder="SWIFT / Branch Code (Optional)"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                    )}

                    {wdMethod === 'mobile' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          value={mobProvider}
                          onChange={(e) => setMobProvider(e.target.value)}
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        >
                          <option value="JazzCash / Easypaisa">JazzCash / Easypaisa</option>
                          <option value="Apple Pay / Wallet">Apple Pay / Wallet</option>
                          <option value="Payit Wallet">Payit Wallet</option>
                          <option value="Careem Pay">Careem Pay</option>
                          <option value="STC Pay">STC Pay</option>
                        </select>
                        <input
                          type="tel"
                          value={mobNumber}
                          onChange={(e) => setMobNumber(e.target.value)}
                          placeholder="Mobile Number / Wallet ID *"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                        <input
                          type="text"
                          value={mobTitle}
                          onChange={(e) => setMobTitle(e.target.value)}
                          placeholder="Registered Name"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                    )}

                    {wdMethod === 'global' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          value={globProvider}
                          onChange={(e) => setGlobProvider(e.target.value)}
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        >
                          <option value="PayPal">PayPal</option>
                          <option value="Wise">Wise (TransferWise)</option>
                          <option value="Payoneer">Payoneer</option>
                          <option value="Western Union">Western Union</option>
                          <option value="Visa / Mastercard Direct">Visa / Mastercard Direct</option>
                        </select>
                        <select
                          value={globCurrency}
                          onChange={(e) => setGlobCurrency(e.target.value)}
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 focus:outline-none focus:border-[#FF6B35]"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="AED">AED</option>
                          <option value="PKR">PKR (Rs)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="GBP">GBP (£)</option>
                          <option value="SAR">SAR</option>
                        </select>
                        <input
                          type="text"
                          value={globAccount}
                          onChange={(e) => setGlobAccount(e.target.value)}
                          placeholder="Global Account Email / ID *"
                          className="min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={wdAmount}
                        onChange={(e) => setWdAmount(e.target.value)}
                        placeholder="Withdraw Amount"
                        className="flex-1 min-w-[140px] min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
                      />
                      {[50, 100, 250].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWdAmount(String(Math.min(walletBalance, amt)))}
                          className="min-h-[38px] px-2.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer tabular-nums"
                        >
                          {amt}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setWdAmount(String(walletBalance))}
                        className="min-h-[38px] px-3 rounded-lg bg-amber-100 border border-amber-300 text-[11px] font-extrabold text-amber-900 cursor-pointer"
                      >
                        Max
                      </button>
                    </div>

                    {wdErr && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                        {wdErr}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full min-h-[46px] rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#FBBF24]">
                        outbox
                      </span>
                      <span>Request Withdraw</span>
                    </button>
                  </form>

                  {withdraws.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        Recent Withdraw Requests
                      </div>
                      <div className="space-y-1.5">
                        {withdraws.slice(0, 4).map((w) => (
                          <div
                            key={w.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#0F172A] truncate">
                                {w.method} · {w.provider}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                #{w.id} · {w.accountRef} · {w.date}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-extrabold text-[#EA580C] tabular-nums">
                                -{formatPrice(w.amount)}
                              </div>
                              <div className="text-[10px] font-bold text-emerald-600">
                                {w.status}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Saved Cards & Activity */}
                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4
                      className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wide"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      Saved Payment Cards
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowAddCardForm((s) => !s)}
                      className="text-xs font-bold text-[#FF6B35] hover:underline cursor-pointer"
                    >
                      {showAddCardForm ? 'Cancel' : '+ Add Card'}
                    </button>
                  </div>

                  {showAddCardForm && (
                    <form
                      onSubmit={handleAddSavedCard}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <input
                        type="text"
                        value={newCardNumber}
                        onChange={(e) => setNewCardNumber(e.target.value)}
                        placeholder="Card Number (e.g. 4242...)"
                        className="min-h-[38px] bg-white border border-slate-200 rounded-lg px-2.5 text-xs text-slate-900"
                      />
                      <input
                        type="text"
                        value={newCardExpiry}
                        onChange={(e) => setNewCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="min-h-[38px] bg-white border border-slate-200 rounded-lg px-2.5 text-xs text-slate-900"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newCardHolder}
                          onChange={(e) => setNewCardHolder(e.target.value)}
                          placeholder="Cardholder Name"
                          className="flex-1 min-h-[38px] bg-white border border-slate-200 rounded-lg px-2.5 text-xs text-slate-900"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-3 rounded-lg bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2">
                    {savedCards.map((card) => (
                      <div
                        key={card.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="material-symbols-outlined text-[20px] text-[#EA580C]">
                            credit_card
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-[#0F172A] truncate">
                              {card.brand} •••• {card.last4}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {card.holder} · Exp {card.expiry}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-600 shrink-0">
                          {card.isDefault ? 'Default' : 'Active'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-2">
                  <h4
                    className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wide"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Recent Wallet Activity
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {walletTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] truncate">{tx.title}</div>
                          <div className="text-[11px] text-slate-400">{tx.date}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-extrabold tabular-nums block ${
                              tx.type === 'credit'
                                ? 'text-emerald-600'
                                : tx.type === 'neutral'
                                  ? 'text-slate-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {tx.type === 'credit' ? '+' : tx.type === 'debit' ? '-' : ''}
                            {formatPrice(tx.amount)}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 block">
                            {tx.type === 'credit'
                              ? 'Balance PLUS'
                              : tx.type === 'debit'
                                ? 'Balance MINUS'
                                : 'Wallet Unchanged'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

            {/* Company Account Details — Bottom (Last) of Mart Wallet */}
            <CompanyPaymentBanner
              variant="light"
              serviceId="mart"
              serviceName="Smart Mart"
              defaultAmount={totalBill}
              defaultPaymentMethod={paymentMethod}
              defaultCustomerName={accountName}
              defaultCustomerPhone={phone}
            />
          </section>
        )}
      </main>

      {/* Compact Floating Cart Pill when items are added */}
      {totalCartItems > 0 && bottomTab !== 'cart' && (
        <button
          type="button"
          onClick={() => setBottomTab('cart')}
          className="fixed bottom-[74px] right-3 sm:right-5 z-40 px-3.5 py-2 rounded-full bg-[#FF6B35] hover:bg-[#EA580C] text-white shadow-lg flex items-center gap-2 text-xs font-extrabold cursor-pointer transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">shopping_cart</span>
          <span>
            Cart ({totalCartItems}) · {formatPrice(totalBill)}
          </span>
        </button>
      )}

      {/* Unified 5-Item Bottom Navigation: Home | Bookings | Wallet | Chat | Profile */}
      <EatsMartBottomNav
        activeTab={activeMartNavTab}
        onSelectTab={handleSelectMartNavTab}
        bookingsCount={syncedOrders.length}
        unreadChatCount={martUnreadChatCount}
        ariaLabel="SMART CHOICE MART Navigation"
      />

      {/* Product Quick View Modal */}
      {quickViewProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setQuickViewProduct(null)}
        >
          <div
            className="w-full sm:max-w-xl bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
              <div className="text-xs font-extrabold text-[#EA580C] uppercase tracking-wide truncate">
                {quickViewProduct.brand} · {quickViewProduct.category}
              </div>
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                aria-label="Close product details"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="overflow-y-auto p-4 space-y-4">
              <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <ResilientImage
                  src={quickViewProduct.imageUrl}
                  alt={quickViewProduct.name}
                  className="w-full h-full object-cover block"
                  fallbackGradient="from-slate-200 to-slate-300"
                  fallbackIcon="shopping_bag"
                  fallbackLabel={quickViewProduct.name}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    ★ {quickViewProduct.rating} ({quickViewProduct.reviewsCount} reviews)
                  </span>
                  <span className="text-emerald-600 font-bold">
                    In Stock ({quickViewProduct.stock}) · {quickViewProduct.eta}
                  </span>
                </div>
                <h3
                  className="text-lg sm:text-xl font-extrabold text-[#0F172A] leading-snug"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {quickViewProduct.name}
                </h3>
                <div className="text-xs text-slate-500">{quickViewProduct.unit}</div>
                <div className="flex items-baseline gap-2 pt-1 tabular-nums">
                  <span className="text-xl font-extrabold text-[#0F172A]">
                    {formatPrice(quickViewProduct.priceAmount)}
                  </span>
                  {quickViewProduct.originalPriceAmount && (
                    <span className="text-xs text-slate-400 line-through">
                      {formatPrice(quickViewProduct.originalPriceAmount)}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {quickViewProduct.description}
              </p>

              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#0F172A]">Select Option</div>
                <div className="flex flex-wrap gap-2">
                  {quickViewProduct.variants.map((variant) => (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setQuickViewVariant(variant)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        quickViewVariant === variant
                          ? 'bg-[#1E293B] border-[#1E293B] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {variant}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#0F172A]">Highlights</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {quickViewProduct.highlights.map((hl) => (
                    <div
                      key={hl}
                      className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[14px] text-emerald-600">
                        check_circle
                      </span>
                      <span>{hl}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-white flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl px-2 py-1 min-h-[44px]">
                <button
                  type="button"
                  onClick={() => setQuickViewQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-900 font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="text-sm font-extrabold text-[#0F172A] min-w-[22px] text-center tabular-nums">
                  {quickViewQty}
                </span>
                <button
                  type="button"
                  onClick={() => setQuickViewQty((q) => q + 1)}
                  className="w-8 h-8 rounded-lg bg-[#1E293B] text-white font-bold cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setExactCartItem(quickViewProduct, quickViewQty, quickViewVariant);
                  onOrderConfirmed(
                    `Added ${quickViewQty}x ${quickViewProduct.name} to My Cart.`
                  );
                  setQuickViewProduct(null);
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#FF6B35] hover:bg-[#F77F00] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>
                  Add to Cart · {formatPrice(quickViewProduct.priceAmount * quickViewQty)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalOrder)}
        order={paymentModalOrder}
        onClose={() => setPaymentModalOrder(null)}
        onConfirm={(paymentType) => {
          if (!paymentModalOrder) return;
          advanceOrderStatus(paymentModalOrder.id, paymentType);
          setPaymentModalOrder(null);
        }}
      />
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={onOrderConfirmed}
      />
      <WalletAddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        ownerRole="customer"
        ownerId={session.customer?.id}
        serviceId="mart"
        serviceTitle="Smart Choice Mart"
        initialAmount={Number(customTopUp) > 0 ? Number(customTopUp) : 100}
        onNotify={onOrderConfirmed}
      />
    </div>
  );
}
