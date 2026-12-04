export type MartCategory =
  | 'All'
  | 'Fresh Groceries'
  | 'Mobile Accessories'
  | 'Beauty & Personal Care'
  | 'Apparel & Essentials'
  | 'Home & Kitchen';

export type MartOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packing'
  | 'dispatched'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface MartOrderStatusEvent {
  status: MartOrderStatus;
  label: string;
  detail: string;
  time: string;
}

export interface MartProduct {
  id: string;
  category: Exclude<MartCategory, 'All'>;
  brand: string;
  name: string;
  unit: string;
  description: string;
  priceAmount: number;
  originalPriceAmount?: number;
  rating: string;
  reviewsCount: number;
  eta: string;
  stock: number;
  variants: string[];
  highlights: string[];
  imageUrl: string;
  createdAt?: string;
  featuredUntil?: string;
}

export interface MartOrderItemSnapshot {
  productId: string;
  name: string;
  variant: string;
  qty: number;
  unitPrice: number;
  imageUrl: string;
}

export interface MartOrderRecord {
  id: string;
  items: MartOrderItemSnapshot[];
  itemsSummary: string;
  address: string;
  phone: string;
  email?: string;
  deliverySlot: 'Express (20–30 mins)' | 'Scheduled Today';
  paymentMethod:
    | 'Cash on Delivery'
    | 'Card'
    | 'Smart Wallet'
    | 'Company Bank'
    | 'Mobile Pay'
    | 'Global Bank';
  promoCode?: string;
  discountAmount: number;
  deliveryFee: number;
  vatPct?: number;
  vatAmount?: number;
  subtotal: number;
  total: number;
  notes?: string;
  status: MartOrderStatus;
  acceptedAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  statusHistory?: MartOrderStatusEvent[];
  createdAt: string;
}

export const MART_IMAGES = {
  heroStore: '/src/assets/images/mart_hero_store_1795435249154.jpg',
  groceries: '/src/assets/images/mart_fresh_groceries_1795435249578.jpg',
  mobileTech: '/src/assets/images/mart_mobile_tech_1795435249234.jpg',
  beauty: '/src/assets/images/mart_beauty_skincare_1795435250004.jpg',
  apparel: '/src/assets/images/mart_apparel_cloth_1795435250611.jpg',
  kitchen: '/src/assets/images/mart_home_kitchen_1795435250302.jpg',
  audioPower: '/src/assets/images/mart_audio_powerbank_1795435251476.jpg',
  fragrance: '/src/assets/images/mart_fragrance_grooming_1795435251505.jpg',
};

export interface MartBannerSlide {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  category: MartCategory;
  imageUrl: string;
  accentBg: string;
}

export const MART_HOME_BANNERS: MartBannerSlide[] = [
  {
    id: 'banner-mart-express',
    kicker: 'EXPRESS 20-MIN DELIVERY · CODE: MARTFREE',
    title: 'Fresh Daily Groceries & Organic Pantry',
    subtitle: 'Farm eggs, cold milk, sourdough & orchard fruit delivered chilled to your door.',
    ctaLabel: 'Shop Groceries',
    category: 'Fresh Groceries',
    imageUrl: MART_IMAGES.groceries,
    accentBg: 'from-[#1C2541] via-[#152238] to-[#0B132B]',
  },
  {
    id: 'banner-mart-tech',
    kicker: 'UP TO 18% OFF · CODE: SMART10',
    title: '65W GaN Chargers, Earbuds & MagSafe Power',
    subtitle: 'Tested tech accessories with 18-month warranty and rapid local rider dispatch.',
    ctaLabel: 'Explore Mobile Tech',
    category: 'Mobile Accessories',
    imageUrl: MART_IMAGES.audioPower,
    accentBg: 'from-[#0F172A] via-[#1E293B] to-[#0B132B]',
  },
  {
    id: 'banner-mart-beauty',
    kicker: 'DERMATOLOGIST TESTED · GLASS SEAL',
    title: 'Skincare Serums, SPF & Signature Scents',
    subtitle: 'Sealed Vitamin C skincare kits and luxury Eau de Parfum ready for same-hour drop.',
    ctaLabel: 'Shop Beauty',
    category: 'Beauty & Personal Care',
    imageUrl: MART_IMAGES.beauty,
    accentBg: 'from-[#1E293B] via-[#312E81] to-[#0F172A]',
  },
  {
    id: 'banner-mart-apparel',
    kicker: '100% COMBED COTTON · READY TO WEAR',
    title: 'Everyday Apparel, Polos & Heavy Canvas Totes',
    subtitle: 'Breathable wardrobe staples and structured carryalls delivered Cash on Delivery.',
    ctaLabel: 'Browse Apparel',
    category: 'Apparel & Essentials',
    imageUrl: MART_IMAGES.apparel,
    accentBg: 'from-[#172554] via-[#1E293B] to-[#0B132B]',
  },
  {
    id: 'banner-mart-kitchen',
    kicker: 'NORDIC BREW & ARTISAN ESSENTIALS',
    title: 'Gooseneck Kettles, Stoneware & Bamboo Trays',
    subtitle: 'Upgrade your morning coffee ritual and kitchen counter with express delivery.',
    ctaLabel: 'Explore Home & Kitchen',
    category: 'Home & Kitchen',
    imageUrl: MART_IMAGES.kitchen,
    accentBg: 'from-[#1C2541] via-[#2A365B] to-[#0F172A]',
  },
];

export const MART_CATEGORIES: MartCategory[] = [
  'All',
  'Fresh Groceries',
  'Mobile Accessories',
  'Beauty & Personal Care',
  'Apparel & Essentials',
  'Home & Kitchen',
];

export const MART_PRODUCTS: MartProduct[] = [
  {
    id: 'mart-p1',
    category: 'Fresh Groceries',
    brand: 'Oakwood & Heritage',
    name: 'Daily Fresh Pantry Basket',
    unit: '6 Eggs · 1L Milk · Sourdough · Fruit',
    description:
      'Morning-harvest farm eggs, chilled whole dairy milk in glass bottle, artisan sourdough loaf, ripe avocados, and crisp red apples packed in an insulated basket.',
    priceAmount: 135.75,
    originalPriceAmount: 165.0,
    rating: '4.9',
    reviewsCount: 428,
    eta: '20 mins',
    stock: 24,
    variants: ['Standard Basket', 'Family Pack (2x)'],
    highlights: ['Farm Fresh Daily', 'Cold-Chain Packed', 'Zero Preservatives'],
    imageUrl: MART_IMAGES.groceries,
  },
  {
    id: 'mart-p2',
    category: 'Mobile Accessories',
    brand: 'VoltCore Pro',
    name: '65W GaN Fast Charger + Braided Cable',
    unit: 'Dual USB-C + USB-A · 1.5m Cable',
    description:
      'Compact Gallium Nitride 65W wall adapter with smart thermal protection, bundled with a reinforced 65W braided USB-C cable and true wireless earbuds charging case.',
    priceAmount: 195.0,
    originalPriceAmount: 235.0,
    rating: '4.8',
    reviewsCount: 312,
    eta: '25 mins',
    stock: 19,
    variants: ['UK 3-Pin Plug', 'EU 2-Pin Plug'],
    highlights: ['65W PD Fast Charge', '18-Month Warranty', 'Laptop & Phone Ready'],
    imageUrl: MART_IMAGES.mobileTech,
  },
  {
    id: 'mart-p3',
    category: 'Beauty & Personal Care',
    brand: 'Botanica Lab',
    name: 'Daily Skincare & Grooming Kit',
    unit: '30ml Serum · 50ml Cream · 100ml Cleanser',
    description:
      'Gentle cleanser, SPF 50 moisturizer, Vitamin C brightening serum, and daily grooming essentials in sealed glass bottles.',
    priceAmount: 215.5,
    originalPriceAmount: 260.0,
    rating: '4.8',
    reviewsCount: 289,
    eta: '25 mins',
    stock: 15,
    variants: ['Full 3-Piece Kit', 'Sensitive Skin Edition'],
    highlights: ['Dermatologist Tested', 'Paraben & Sulfate Free', 'Sealed Glass Bottles'],
    imageUrl: MART_IMAGES.beauty,
  },
  {
    id: 'mart-p4',
    category: 'Apparel & Essentials',
    brand: 'Avon Studio',
    name: 'Combed Cotton Polo & Basics Pack',
    unit: '2 Breathable Polos · Heavyweight Tote',
    description:
      'Breathable everyday wear delivered ready to wear: two tailored 100% combed cotton polo shirts with a reinforced natural canvas carryall tote.',
    priceAmount: 245.0,
    originalPriceAmount: 295.0,
    rating: '4.7',
    reviewsCount: 194,
    eta: '30 mins',
    stock: 16,
    variants: ['Size M', 'Size L', 'Size XL'],
    highlights: ['100% Combed Cotton', 'Pre-Shrunk Fit', 'Includes Canvas Tote'],
    imageUrl: MART_IMAGES.apparel,
  },
  {
    id: 'mart-p5',
    category: 'Mobile Accessories',
    brand: 'AeroSound',
    name: 'Magnetic Power Bank & ANC Headphones Kit',
    unit: '10,000mAh MagSafe · 40h Wireless Audio',
    description:
      'Slim brushed aluminum magnetic wireless power bank paired with studio-tuned active noise-cancelling over-ear headphones for travel and daily commutes.',
    priceAmount: 380.0,
    originalPriceAmount: 440.0,
    rating: '4.9',
    reviewsCount: 267,
    eta: '25 mins',
    stock: 11,
    variants: ['Matte Graphite', 'Obsidian Black'],
    highlights: ['15W Wireless Snap', 'Hybrid ANC Audio', 'USB-C Fast Recharge'],
    imageUrl: MART_IMAGES.audioPower,
  },
  {
    id: 'mart-p6',
    category: 'Beauty & Personal Care',
    brand: 'Aurora & Nocturne',
    name: 'Aurora Eau de Parfum & Beard Grooming Oil',
    unit: '50ml EDP · 30ml Cedar & Sandalwood Oil',
    description:
      'Signature warm amber-citrus Eau de Parfum presented in faceted crystal glass alongside cold-pressed cedar and sandalwood beard conditioning oil.',
    priceAmount: 310.0,
    originalPriceAmount: 365.0,
    rating: '4.9',
    reviewsCount: 176,
    eta: '25 mins',
    stock: 13,
    variants: ['Gift Duo Box', '50ml Parfum Only'],
    highlights: ['Long-Lasting 12h Scent', 'Natural Essential Oils', 'Gift Ready Box'],
    imageUrl: MART_IMAGES.fragrance,
  },
  {
    id: 'mart-p7',
    category: 'Home & Kitchen',
    brand: 'Nordic Brew',
    name: 'Matte Gooseneck Kettle & Ceramic Mug Set',
    unit: '0.9L Variable Temp · 2 Stoneware Mugs',
    description:
      'Precision-pour matte charcoal stainless steel electric kettle with walnut handle, digital base, two speckled ceramic mugs, and woven bamboo serving tray.',
    priceAmount: 290.0,
    originalPriceAmount: 340.0,
    rating: '4.8',
    reviewsCount: 205,
    eta: '30 mins',
    stock: 9,
    variants: ['Charcoal + Bamboo Tray', 'Kettle Only'],
    highlights: ['1200W Quick Boil', 'Auto Shut-Off', 'Includes 2 Ceramic Mugs'],
    imageUrl: MART_IMAGES.kitchen,
  },
  {
    id: 'mart-p8',
    category: 'Fresh Groceries',
    brand: 'Modern Harvest',
    name: 'Organic Breakfast & Fruit Refill Pack',
    unit: 'Artisan Bread · Whole Milk · Seasonal Fruit',
    description:
      'Weekly organic restock curated from local partner farms with crisp orchard apples, creamy avocados, pasture-raised brown eggs, and fresh-baked sourdough.',
    priceAmount: 118.0,
    rating: '4.8',
    reviewsCount: 154,
    eta: '20 mins',
    stock: 30,
    variants: ['2-Day Pack', '5-Day Pack'],
    highlights: ['Same-Morning Harvest', 'Eco Paper Packaging', 'Quality Guaranteed'],
    imageUrl: MART_IMAGES.groceries,
  },
  {
    id: 'mart-p9',
    category: 'Apparel & Essentials',
    brand: 'Avon Studio',
    name: 'Everyday Structured Natural Canvas Tote',
    unit: '16oz Heavy Canvas · Leather Patch',
    description:
      'Heavy-duty unbleached cotton canvas tote with reinforced double-stitched handles, inner laptop sleeve, and clean minimalist silhouette for work or grocery runs.',
    priceAmount: 95.0,
    rating: '4.8',
    reviewsCount: 142,
    eta: '25 mins',
    stock: 27,
    variants: ['Natural Sand', 'Navy Trim'],
    highlights: ['Fits 15" Laptop', 'Washable 16oz Canvas', 'Reinforced Base'],
    imageUrl: MART_IMAGES.apparel,
  },
  {
    id: 'mart-p10',
    category: 'Mobile Accessories',
    brand: 'VoltCore Pro',
    name: 'True Wireless Earbuds + 65W Braided Cable',
    unit: '32h Battery · IPX5 · Fast USB-C Lead',
    description:
      'Low-latency pocket earbuds with crisp call microphones bundled with a tangle-free 65W braided charging cable for universal Type-C devices.',
    priceAmount: 168.0,
    rating: '4.7',
    reviewsCount: 189,
    eta: '20 mins',
    stock: 22,
    variants: ['Matte Black', 'Graphite Gray'],
    highlights: ['Bluetooth 5.3', '10-Min Quick Charge', 'Universal USB-C'],
    imageUrl: MART_IMAGES.mobileTech,
  },
  {
    id: 'mart-p11',
    category: 'Home & Kitchen',
    brand: 'Nordic Brew',
    name: 'Woven Bamboo Tray & Stoneware Coffee Duo',
    unit: 'Serving Tray · 2 Mugs · Tasting Spoon',
    description:
      'Handcrafted woven bamboo breakfast tray paired with two thermal-retaining stoneware mugs and matching ceramic spoon for effortless hosting.',
    priceAmount: 145.0,
    rating: '4.9',
    reviewsCount: 118,
    eta: '30 mins',
    stock: 14,
    variants: ['Warm Sand Set', '4-Mug Host Set'],
    highlights: ['Dishwasher-Safe Mugs', 'Natural Bamboo Frame', 'Gift Packaged'],
    imageUrl: MART_IMAGES.kitchen,
  },
  {
    id: 'mart-p12',
    category: 'Beauty & Personal Care',
    brand: 'Botanica Lab',
    name: 'Hydrate & Restore Ceramide Night Cream',
    unit: '50ml Glass Jar · Walnut Lid',
    description:
      'Rich squalane and ceramide overnight barrier cream sealed in frosted apothecary glass to deeply nourish skin without clogging pores.',
    priceAmount: 112.0,
    rating: '4.8',
    reviewsCount: 231,
    eta: '20 mins',
    stock: 21,
    variants: ['50ml Jar', '100ml Value Jar'],
    highlights: ['Ceramides + Squalane', 'Fragrance Free', 'Recyclable Glass'],
    imageUrl: MART_IMAGES.beauty,
  },
];
