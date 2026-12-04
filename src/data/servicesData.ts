import deliveryBoyBikeImg from '../assets/images/delivery_boy_rider_bike_1795948774983.jpg';

export const DEFAULT_BANNER_DISPLAY_SECONDS = 5;
export const MIN_BANNER_DISPLAY_SECONDS = 2;
export const MAX_BANNER_DISPLAY_SECONDS = 60;

export function clampBannerDisplaySeconds(val: unknown): number {
  if (val === null || val === undefined || (typeof val === 'string' && val.trim() === '')) {
    return DEFAULT_BANNER_DISPLAY_SECONDS;
  }
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_BANNER_DISPLAY_SECONDS;
  return Math.min(MAX_BANNER_DISPLAY_SECONDS, Math.max(MIN_BANNER_DISPLAY_SECONDS, Math.round(num)));
}

export interface AdSlide {
  id: string;
  serviceId: string;
  alt: string;
  imageUrl: string;
  bgColor: string;
  aspectClass: string;
  fallbackGradient: string;
  label: string;
  mediaType?: 'photo' | 'video';
  videoUrl?: string;
  displaySeconds?: number;
  enabled?: boolean;
}

export interface ServiceAppBannerConfig {
  serviceId: string;
  serviceTitle: string;
  enabled: boolean;
  mediaType: 'photo' | 'video';
  imageUrl: string;
  videoUrl: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  displaySeconds: number;
  updatedAt: string;
}

export const DEFAULT_SERVICE_APP_BANNERS: Record<string, ServiceAppBannerConfig> = {
  eats: {
    serviceId: 'eats',
    serviceTitle: 'EATS',
    enabled: true,
    mediaType: 'photo',
    imageUrl: '/assets/services/ad_eats.jpg',
    videoUrl: '',
    title: 'Smart Choice EATS — Hot Meals & Kitchens',
    subtitle: 'Fresh burgers, biryani, shawarma & fast delivery',
    badgeLabel: 'EATS PROMO',
    displaySeconds: 6,
    updatedAt: '',
  },
  spa: {
    serviceId: 'spa',
    serviceTitle: 'SPA CENTER + HOME',
    enabled: true,
    mediaType: 'video',
    imageUrl: '/assets/services/ad_spa.jpg',
    videoUrl: '/assets/spa_promo_video.mp4',
    title: 'SPA CENTER + HOME',
    subtitle: 'Luxury Suites & At-Home Salon Services 24/7',
    badgeLabel: 'SPA VIDEO AD',
    displaySeconds: 15,
    updatedAt: '',
  },
  mart: {
    serviceId: 'mart',
    serviceTitle: 'MART',
    enabled: true,
    mediaType: 'video',
    imageUrl: '/assets/services/ad_mart.jpg',
    videoUrl: '/assets/mart_promo_video.mp4',
    title: 'Smart Choice Mart Store & Express',
    subtitle: 'Groceries, Mobile Tech, Beauty & Everyday Apparel',
    badgeLabel: 'MART PROMO',
    displaySeconds: 10,
    updatedAt: '',
  },
  drive: {
    serviceId: 'drive',
    serviceTitle: 'SMART DRIVE',
    enabled: true,
    mediaType: 'video',
    imageUrl: '/assets/services/ad_drive.jpg',
    videoUrl: '/assets/smartdrive_ad_promo.mp4',
    title: 'SMART DRIVE — Rides, Pickups & Recovery',
    subtitle: 'Instant Bike, Car, 1-10 Ton Trucks & 24/7 Recovery',
    badgeLabel: 'SMART DRIVE AD',
    displaySeconds: 10,
    updatedAt: '',
  },
  marketplace: {
    serviceId: 'marketplace',
    serviceTitle: 'MARKETPLACE',
    enabled: true,
    mediaType: 'photo',
    imageUrl: '/assets/services/ad_marketplace.jpg',
    videoUrl: '',
    title: 'Smart Choice Marketplace',
    subtitle: 'Verified Electronics, Fashion, Home & Buyer Protection',
    badgeLabel: 'MARKETPLACE',
    displaySeconds: 6,
    updatedAt: '',
  },
  homeservices: {
    serviceId: 'homeservices',
    serviceTitle: 'HOME SERVICES',
    enabled: true,
    mediaType: 'photo',
    imageUrl: '/assets/services/ad_homeservices.jpg',
    videoUrl: '',
    title: 'Home Services & Verified Technicians',
    subtitle: 'AC, Plumbing, Cleaning, Electrical & Maintenance 24/7',
    badgeLabel: 'HOME PROS',
    displaySeconds: 6,
    updatedAt: '',
  },
  taxi: {
    serviceId: 'taxi',
    serviceTitle: 'TAXI SERVICE',
    enabled: true,
    mediaType: 'video',
    imageUrl: '/src/assets/images/taxi_mixed_color_banner_1795672799403.jpg',
    videoUrl: '/assets/dubai_fleet_day.mp4',
    title: 'City Taxi & Bike Rides',
    subtitle: 'Instant metered City Taxi & Bike pickups 24/7',
    badgeLabel: 'TAXI SERVICE',
    displaySeconds: 10,
    updatedAt: '',
  },
  delivery: {
    serviceId: 'delivery',
    serviceTitle: 'DELIVERY BOY',
    enabled: true,
    mediaType: 'photo',
    imageUrl: deliveryBoyBikeImg,
    videoUrl: '',
    title: 'DELIVERY BOY — Join as Rider & Earn Money',
    subtitle: 'Deliver EATS, MART & Marketplace orders with flexible payouts',
    badgeLabel: 'JOIN AS RIDER',
    displaySeconds: 6,
    updatedAt: '',
  },
};

export interface ServiceCatalogItem {
  id: string;
  category: string;
  name: string;
  description: string;
  eta: string;
  rating: string;
  priceAmount: number;
  iconName: string;
  imageUrl?: string;
  countryCode?: string;
  createdAt?: string;
  featuredUntil?: string;
}

export interface SmartDriveVehicleOption {
  id: 'Bike' | 'Car' | '1 Ton' | '2 Ton' | '10 Ton' | 'Recovery';
  label: string;
  subtitle: string;
  capacity: string;
  eta: string;
  iconName: string;
  priceAmount: number;
}

export interface TaxiClassOption {
  id: 'city-taxi' | 'bike-taxi';
  name: string;
  tagline: string;
  seats: number;
  bags: number;
  etaMins: number;
  baseFareAed: number;
  perKmAed: number;
  imageUrl: string;
  iconName: string;
}

export interface ServiceItem {
  id: string;
  title: string;
  subtitle: string;
  alt: string;
  imageUrl: string;
  iconName: string;
  fallbackGradient: string;
  description: string;
  highlights: string[];
  eta: string;
  basePricePkr: number;
  catalog: ServiceCatalogItem[];
}

export interface OfferItem {
  id: string;
  title: string;
  category: string;
  discount: string;
  code: string;
  description: string;
  minOrderPkr?: number;
  validUntil: string;
  countryCode?: string;
}

export const BRAND_LOGO_URL =
  '/assets/aistudio/smart_choice_44444444_80bd4da0.png';

export const SMART_DRIVE_VEHICLES: SmartDriveVehicleOption[] = [
  {
    id: 'Bike',
    label: 'Bike',
    subtitle: 'Quick solo ride & express parcel',
    capacity: '1 Rider / Small Parcel',
    eta: '3 mins',
    iconName: 'two_wheeler',
    priceAmount: 164.64,
  },
  {
    id: 'Car',
    label: 'Car',
    subtitle: 'AC sedan for comfortable city trips',
    capacity: 'Up to 4 Passengers',
    eta: '5 mins',
    iconName: 'directions_car',
    priceAmount: 250.11,
  },
  {
    id: '1 Ton',
    label: '1 Ton',
    subtitle: 'Pickup van for furniture & boxes',
    capacity: 'Up to 1,000 kg',
    eta: '8 mins',
    iconName: 'airport_shuttle',
    priceAmount: 420.0,
  },
  {
    id: '2 Ton',
    label: '2 Ton',
    subtitle: 'Medium cargo truck for home moves',
    capacity: 'Up to 2,000 kg',
    eta: '12 mins',
    iconName: 'local_shipping',
    priceAmount: 680.0,
  },
  {
    id: '10 Ton',
    label: '10 Ton',
    subtitle: 'Heavy commercial freight transport',
    capacity: 'Up to 10,000 kg',
    eta: '20 mins',
    iconName: 'local_shipping',
    priceAmount: 1450.0,
  },
  {
    id: 'Recovery',
    label: 'Recovery',
    subtitle: '24/7 roadside towing & flatbed assist',
    capacity: 'Vehicle Breakdown Assist',
    eta: '10 mins',
    iconName: 'car_repair',
    priceAmount: 520.0,
  },
];

export const AD_SLIDES: AdSlide[] = [
  {
    id: 'ad-marketplace-1',
    serviceId: 'marketplace',
    alt: 'Smart Choice Marketplace • Shop Everything',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-14_at_10.31.13_AM_2772c638.jpeg',
    bgColor: '#fdf3e7',
    aspectClass: 'aspect-square',
    fallbackGradient: 'from-amber-100 via-orange-50 to-amber-100',
    label: 'MARKETPLACE',
  },
  {
    id: 'ad-eats-1',
    serviceId: 'eats',
    alt: 'Smart Choice Fast Food & Restaurant • Order Now',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-14_at_10.31.13_AM__1__fb532150.jpeg',
    bgColor: '#f5ebe0',
    aspectClass: 'aspect-[4/3]',
    fallbackGradient: 'from-orange-100 via-amber-50 to-stone-100',
    label: 'EATS',
  },
  {
    id: 'ad-spa-video-1',
    serviceId: 'spa',
    alt: 'Smart Choice Spa Center • Luxury Spa & At-Home Salon Video',
    imageUrl: '/assets/services/svc_spa.jpg',
    mediaType: 'video',
    videoUrl: '/assets/spa_promo_video.mp4',
    displaySeconds: 15,
    bgColor: '#1a120b',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-amber-100 via-stone-100 to-orange-50',
    label: 'SPA VIDEO AD',
  },
  {
    id: 'ad-spa-1',
    serviceId: 'spa',
    alt: 'Smart Choice Spa Center • At Home Service',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-14_at_10.31.14_AM_a9dd9770.jpeg',
    bgColor: '#f5ebe0',
    aspectClass: 'aspect-[3/2]',
    fallbackGradient: 'from-amber-100 via-stone-100 to-orange-50',
    label: 'SPA CENTER',
  },
  {
    id: 'ad-mart-1',
    serviceId: 'mart',
    alt: 'Smart Choice Mart • Grocery Shopping',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-21_at_5.46.03_PM_2b8c0398.jpeg',
    bgColor: '#f5f5f4',
    aspectClass: 'aspect-[3/2]',
    fallbackGradient: 'from-sky-100 via-slate-50 to-indigo-100',
    label: 'MART',
  },
  {
    id: 'ad-drive-car',
    serviceId: 'drive',
    alt: 'Smart Drive • Executive City Ride',
    imageUrl: '/assets/aistudio/Car_fb9ee617.jpg',
    bgColor: '#e0f2fe',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-sky-100 via-blue-50 to-slate-100',
    label: 'SMART DRIVE CAR',
  },
  {
    id: 'ad-homeservices-1',
    serviceId: 'homeservices',
    alt: 'Smart Choice Home Services & Repairs',
    imageUrl: '/assets/aistudio/IMG_bdb97f9c-72de-465d-969f-9c9b320f8f75_8626d06a.jpg',
    bgColor: '#ffffff',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-slate-100 via-white to-slate-100',
    label: 'HOME SERVICES',
  },
  {
    id: 'ad-eats-2',
    serviceId: 'eats',
    alt: 'SmartChoice Eats • Fast Food & Restaurant App',
    imageUrl: '/assets/aistudio/Screenshot_20261119_193957_WhatsApp_cd20fb83.jpg',
    bgColor: '#ffffff',
    aspectClass: 'aspect-[4/3]',
    fallbackGradient: 'from-orange-50 via-white to-amber-50',
    label: 'EATS APP',
  },
  {
    id: 'ad-spa-2',
    serviceId: 'spa',
    alt: 'Smart Choice Spa & Salons • Book Now At Your Home',
    imageUrl: '/assets/aistudio/IMG-20261118-WA0002_c446ae9d.jpg',
    bgColor: '#f5ebe0',
    aspectClass: 'aspect-[3/2]',
    fallbackGradient: 'from-amber-100 via-stone-100 to-orange-50',
    label: 'SPA & SALONS',
  },
  {
    id: 'ad-mart-2',
    serviceId: 'mart',
    alt: 'Smart Choice Mart • Fresh Groceries & Essentials',
    imageUrl: '/assets/aistudio/Favorite-Grocery-Store-Has-Been-Revealed_GettyImages-1348854751_FT_69fd763e.jpg',
    bgColor: '#f5f5f4',
    aspectClass: 'aspect-[3/2]',
    fallbackGradient: 'from-emerald-100 via-teal-50 to-slate-100',
    label: 'MART GROCERY',
  },
  {
    id: 'ad-drive-1ton',
    serviceId: 'drive',
    alt: 'Smart Drive • 1 Ton Pickup Service',
    imageUrl: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg',
    bgColor: '#e0f2fe',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-sky-100 via-blue-50 to-slate-100',
    label: '1 TON PICKUP',
  },
  {
    id: 'ad-homeservices-2',
    serviceId: 'homeservices',
    alt: 'Smart Choice Certified Home Service Technicians',
    imageUrl: '/assets/aistudio/Screenshot_20261121_174355_Google_e090a4ff.jpg',
    bgColor: '#ffffff',
    aspectClass: 'aspect-[4/3]',
    fallbackGradient: 'from-emerald-50 via-white to-slate-50',
    label: 'HOME TEAM',
  },
  {
    id: 'ad-eats-3',
    serviceId: 'eats',
    alt: 'Smart Choice Eats • Burgers, Fries, BBQ & Biryani',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_9.22.23_PM_dd52323b.jpeg',
    bgColor: '#ffffff',
    aspectClass: 'aspect-[2/1]',
    fallbackGradient: 'from-orange-50 via-white to-amber-50',
    label: 'HOT MEALS',
  },
  {
    id: 'ad-drive-bike',
    serviceId: 'drive',
    alt: 'Smart Drive • Express Bike Courier & Ride',
    imageUrl: '/assets/aistudio/Bike_eca3edff.jpg',
    bgColor: '#e0f2fe',
    aspectClass: 'aspect-[3/2]',
    fallbackGradient: 'from-sky-100 via-blue-50 to-slate-100',
    label: 'BIKE DELIVERY',
  },
  {
    id: 'ad-spa-3d',
    serviceId: 'spa',
    alt: 'Smart Choice Spa • Premium Luxury Wellness',
    imageUrl: '/assets/aistudio/spa_3d_logo_pink_gold_6a706087.png',
    bgColor: '#f2f2f3',
    aspectClass: 'aspect-square',
    fallbackGradient: 'from-rose-50 via-stone-100 to-amber-50',
    label: 'LUXURY SPA',
  },
  {
    id: 'ad-drive-3ton',
    serviceId: 'drive',
    alt: 'Smart Drive • 3 Ton Pickup Heavy Cargo',
    imageUrl: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg',
    bgColor: '#e0f2fe',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-sky-100 via-blue-50 to-slate-100',
    label: '3 TON PICKUP',
  },
  {
    id: 'ad-drive-recovery',
    serviceId: 'drive',
    alt: 'Smart Drive • 24/7 Vehicle Recovery Flatbed',
    imageUrl: '/assets/aistudio/IMG-20261118-WA0064_1__a6f87992.jpg',
    bgColor: '#e0f2fe',
    aspectClass: 'aspect-video',
    fallbackGradient: 'from-sky-100 via-blue-50 to-slate-100',
    label: 'VEHICLE RECOVERY',
  },
];

export const SERVICE_ITEMS: ServiceItem[] = [
  {
    id: 'eats',
    title: 'EATS',
    subtitle: 'Fast Food & Restaurant',
    alt: 'EATS Fast Food & Restaurant',
    imageUrl: '/assets/services/svc_eats.jpg',
    iconName: 'restaurant',
    fallbackGradient: 'from-orange-500/20 to-amber-500/20',
    description: 'Order hot meals from top-rated restaurants, cafes, and fast-food kitchens delivered straight to your doorstep.',
    highlights: ['Burgers & Grill', 'Desi & BBQ', 'Pizza & Italian', '24/7 Late-Night Delivery'],
    eta: '25–35 mins',
    basePricePkr: 550,
    catalog: [
      {
        id: 'eats-1',
        category: 'Burgers & Grill',
        name: 'Double Smash Beef Burger Combo',
        description: 'Juicy double patty, aged cheese, crispy fries & chilled drink.',
        eta: '25 mins',
        rating: '4.9',
        priceAmount: 145.5,
        iconName: 'lunch_dining',
      },
      {
        id: 'eats-2',
        category: 'Desi & BBQ',
        name: 'Charcoal Chicken Tikka Platter',
        description: 'Smoky quarter BBQ, garlic naan, mint chutney & fresh salad.',
        eta: '30 mins',
        rating: '4.8',
        priceAmount: 185.0,
        iconName: 'kebab_dining',
      },
      {
        id: 'eats-3',
        category: 'Pizza & Italian',
        name: 'Wood-Fired Pepperoni & Herb Pizza',
        description: '12-inch hand-tossed crust with mozzarella and roasted basil.',
        eta: '35 mins',
        rating: '4.9',
        priceAmount: 260.0,
        iconName: 'local_pizza',
      },
      {
        id: 'eats-4',
        category: '24/7 Late-Night Delivery',
        name: 'Loaded Midnight Club Sandwich',
        description: 'Triple-layer grilled chicken club with spiced wedges.',
        eta: '20 mins',
        rating: '4.7',
        priceAmount: 120.25,
        iconName: 'fastfood',
      },
    ],
  },
  {
    id: 'spa',
    title: 'SPA CENTER + HOME',
    subtitle: 'Men & Ladies · 10+ Massages',
    alt: 'Spa Center Men & Ladies Massage & Salons At Home Service',
    imageUrl: '/assets/services/svc_spa.jpg',
    iconName: 'spa',
    fallbackGradient: 'from-emerald-500/20 to-teal-500/20',
    description: 'Book verified Men & Ladies spa therapists, 10 massage treatments, salon stylists, and grooming specialists either in-center or at your home.',
    highlights: ['Massage & Relaxation', 'Men / Gents & Ladies Grooming', 'Facial & Skincare', 'At-Home Salon Visits'],
    eta: '45 mins arrival',
    basePricePkr: 1500,
    catalog: [
      {
        id: 'spa-m-swedish',
        category: 'Massage & Relaxation',
        name: 'Swedish Massage',
        description: 'Classic European long-stroke full-body relaxation massage with warm essential oil (Men & Ladies).',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 280.0,
        iconName: 'spa',
      },
      {
        id: 'spa-1',
        category: 'Massage & Relaxation',
        name: 'Deep Tissue Massage',
        description: 'Full-body deep muscle & tension relief session in-center or at your residence.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 320.0,
        iconName: 'self_improvement',
      },
      {
        id: 'spa-m-head',
        category: 'Massage & Relaxation',
        name: 'Head Massage',
        description: 'Soothing warm oil scalp, temple & neck acupressure stress-relief therapy.',
        eta: '30 mins',
        rating: '4.9',
        priceAmount: 140.0,
        iconName: 'spa',
      },
      {
        id: 'spa-m-back-shoulder',
        category: 'Massage & Relaxation',
        name: 'Back & Shoulder Massage',
        description: 'Focused upper-back, shoulder blade & neck muscle fatigue release.',
        eta: '45 mins',
        rating: '4.9',
        priceAmount: 195.0,
        iconName: 'self_improvement',
      },
      {
        id: 'spa-m-foot',
        category: 'Massage & Relaxation',
        name: 'Foot Massage',
        description: 'Reflexology foot & calf pressure-point therapy with warm peppermint towel wrap.',
        eta: '45 mins',
        rating: '4.8',
        priceAmount: 175.0,
        iconName: 'spa',
      },
      {
        id: 'spa-m-thai',
        category: 'Massage & Relaxation',
        name: 'Thai Massage',
        description: 'Traditional assisted yoga stretching & rhythmic energy-line palm massage.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 310.0,
        iconName: 'self_improvement',
      },
      {
        id: 'spa-m-hot-stone',
        category: 'Massage & Relaxation',
        name: 'Hot Stone Massage',
        description: 'Heated volcanic basalt stones & warm oil therapy for deep relaxation.',
        eta: '75 mins',
        rating: '4.9',
        priceAmount: 360.0,
        iconName: 'spa',
      },
      {
        id: 'spa-m-aromatherapy',
        category: 'Massage & Relaxation',
        name: 'Aromatherapy Massage',
        description: 'Calming full-body massage with lavender, eucalyptus, or royal oud oils.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 295.0,
        iconName: 'spa',
      },
      {
        id: 'spa-m-sports',
        category: 'Massage & Relaxation',
        name: 'Sports Massage',
        description: 'Athletic muscle recovery, deep trigger-point therapy & mobility stretching.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 340.0,
        iconName: 'fitness_center',
      },
      {
        id: 'spa-m-moroccan',
        category: 'Massage & Relaxation',
        name: 'Moroccan Massage',
        description: 'Traditional Moroccan argan oil massage & eucalyptus steam bath option.',
        eta: '75 mins',
        rating: '4.9',
        priceAmount: 420.0,
        iconName: 'spa',
      },
      {
        id: 'spa-2',
        category: 'Hair & Beard Grooming',
        name: 'Executive Haircut & Royal Shave (Men)',
        description: 'Men & Gents precision styling, hot towel facial steam, and beard sculpting.',
        eta: '35 mins',
        rating: '4.8',
        priceAmount: 175.0,
        iconName: 'content_cut',
      },
      {
        id: 'spa-3',
        category: 'Facial & Skincare',
        name: 'Hydra-Glow Vitamin C Facial',
        description: 'Deep pore cleansing, exfoliation, and revitalizing serum mask.',
        eta: '45 mins',
        rating: '4.9',
        priceAmount: 290.5,
        iconName: 'face_retouching_natural',
      },
      {
        id: 'spa-4',
        category: 'At-Home Salon Visits',
        name: 'Complete Home Grooming Package',
        description: 'Certified stylist arrives with sanitized kit at your doorstep.',
        eta: '50 mins',
        rating: '4.8',
        priceAmount: 410.0,
        iconName: 'spa',
      },
    ],
  },
  {
    id: 'mart',
    title: 'MART',
    subtitle: 'Mobile • Beauty • Cloth +',
    alt: 'Smart Choice Mart Grocery & Essentials',
    imageUrl: '/assets/services/svc_mart.jpg',
    iconName: 'shopping_bag',
    fallbackGradient: 'from-sky-500/20 to-indigo-500/20',
    description: 'Shop daily groceries, mobile accessories, beauty care, clothing, and household essentials with express dispatch.',
    highlights: ['Fresh Groceries', 'Mobile Accessories', 'Beauty & Personal Care', 'Apparel & Essentials'],
    eta: '20–30 mins',
    basePricePkr: 400,
    catalog: [
      {
        id: 'mart-1',
        category: 'Fresh Groceries',
        name: 'Daily Fresh Pantry Basket',
        description: 'Farm eggs, organic milk, sourdough, fresh fruits & greens.',
        eta: '20 mins',
        rating: '4.9',
        priceAmount: 135.75,
        iconName: 'local_grocery_store',
      },
      {
        id: 'mart-2',
        category: 'Mobile Accessories',
        name: '65W GaN Fast Charger + Braided Cable',
        description: 'Universal USB-C rapid charger compatible with phones & laptops.',
        eta: '25 mins',
        rating: '4.8',
        priceAmount: 195.0,
        iconName: 'cable',
      },
      {
        id: 'mart-3',
        category: 'Beauty & Personal Care',
        name: 'Daily Skincare & Grooming Kit',
        description: 'Gentle cleanser, SPF 50 moisturizer, and matte hair clay.',
        eta: '25 mins',
        rating: '4.8',
        priceAmount: 215.5,
        iconName: 'health_and_beauty',
      },
      {
        id: 'mart-4',
        category: 'Apparel & Essentials',
        name: 'Combed Cotton Polo & Basics Pack',
        description: 'Breathable everyday wear delivered ready to wear.',
        eta: '30 mins',
        rating: '4.7',
        priceAmount: 245.0,
        iconName: 'checkroom',
      },
    ],
  },
  {
    id: 'drive',
    title: 'SMART DRIVE',
    subtitle: 'Rides & Cargo',
    alt: 'SMART DRIVE Delivery & Ride Service',
    imageUrl: '/assets/aistudio/WhatsApp_Image_2026-11-14_at_10.31.15_AM_68420c78.jpeg',
    iconName: 'directions_car',
    fallbackGradient: 'from-blue-500/20 to-slate-500/20',
    description: 'Reliable city rides, airport transfers, parcel couriers, and heavy cargo vans available round the clock.',
    highlights: ['Bike', 'Car', '1 Ton', '2 Ton', '10 Ton', 'Recovery'],
    eta: '4–8 mins pickup',
    basePricePkr: 300,
    catalog: [],
  },
  {
    id: 'marketplace',
    title: 'MARKETPLACE',
    subtitle: 'Buy & Sell Online',
    alt: 'Smart Choice Marketplace • Shop Everything',
    imageUrl: '/assets/services/svc_marketplace.jpg',
    iconName: 'storefront',
    fallbackGradient: 'from-amber-500/20 to-yellow-500/20',
    description: 'Discover verified sellers and list electronics, fashion, furniture, and vehicles with escrow buyer protection.',
    highlights: ['Verified Sellers', 'Electronics & Gadgets', 'Fashion & Watches', 'Protected Checkout'],
    eta: 'Same-day / Next-day',
    basePricePkr: 1000,
    catalog: [
      {
        id: 'mkt-1',
        category: 'Electronics & Gadgets',
        name: 'Active Noise-Cancelling Wireless Earbuds',
        description: 'Sealed box, 36-hour battery, verified seller warranty included.',
        eta: 'Same-day',
        rating: '4.9',
        priceAmount: 380.0,
        iconName: 'headphones',
      },
      {
        id: 'mkt-2',
        category: 'Fashion & Watches',
        name: 'Chronograph Stainless Steel Watch',
        description: 'Water-resistant 5ATM quartz timepiece with gift box.',
        eta: 'Same-day',
        rating: '4.8',
        priceAmount: 495.0,
        iconName: 'watch',
      },
      {
        id: 'mkt-3',
        category: 'Verified Sellers',
        name: 'Ergonomic Home Office Chair',
        description: 'Breathable lumbar mesh, adjustable height & tilt lock.',
        eta: 'Next-day',
        rating: '4.8',
        priceAmount: 790.0,
        iconName: 'chair',
      },
      {
        id: 'mkt-4',
        category: 'Protected Checkout',
        name: 'Smart LED 4K Streaming Stick',
        description: 'Plug-and-play ultra HD media player with voice remote.',
        eta: 'Same-day',
        rating: '4.7',
        priceAmount: 275.0,
        iconName: 'tv',
      },
    ],
  },
  {
    id: 'homeservices',
    title: 'HOME SERVICES',
    subtitle: 'Repairs & Cleaning',
    alt: 'SMART CHOICE Home Services',
    imageUrl: '/assets/services/svc_homeservices.jpg',
    iconName: 'home_repair_service',
    fallbackGradient: 'from-cyan-500/20 to-blue-500/20',
    description: 'Certified technicians for AC repair, electrical work, plumbing, appliance maintenance, and deep home cleaning.',
    highlights: ['AC & Appliance Repair', 'Electrician & Plumber', 'Deep Home Cleaning', '30-Day Service Warranty'],
    eta: '60 mins arrival',
    basePricePkr: 800,
    catalog: [
      {
        id: 'home-1',
        category: 'AC & Appliance Repair',
        name: 'Split AC Master Servicing & Gas Check',
        description: 'Indoor/outdoor coil wash, drain flush, and cooling diagnostics.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 280.0,
        iconName: 'ac_unit',
      },
      {
        id: 'home-2',
        category: 'Electrician & Plumber',
        name: 'Certified Electrician / Plumber Visit',
        description: 'Breaker, wiring, mixer tap, or leak repair with upfront quote.',
        eta: '45 mins',
        rating: '4.8',
        priceAmount: 190.0,
        iconName: 'plumbing',
      },
      {
        id: 'home-3',
        category: 'Deep Home Cleaning',
        name: '2-Bedroom Deep Sanitization Clean',
        description: 'Steam floor scrub, kitchen degreasing & bathroom descaling.',
        eta: '60 mins',
        rating: '4.9',
        priceAmount: 450.0,
        iconName: 'cleaning_services',
      },
      {
        id: 'home-4',
        category: '30-Day Service Warranty',
        name: 'Washing Machine & Fridge Inspection',
        description: 'Full appliance fault check covered by 30-day warranty.',
        eta: '60 mins',
        rating: '4.8',
        priceAmount: 225.0,
        iconName: 'kitchen',
      },
    ],
  },
];

export const TAXI_FLEET_CLASSES: TaxiClassOption[] = [
  {
    id: 'city-taxi',
    name: 'City Taxi',
    tagline: 'Metered yellow sedan · AC · Fast arrival',
    seats: 4,
    bags: 2,
    etaMins: 3,
    baseFareAed: 12,
    perKmAed: 2.2,
    imageUrl: '/src/assets/images/taxi_economy_sedan_1795671678960.jpg',
    iconName: 'local_taxi',
  },
  {
    id: 'bike-taxi',
    name: 'Bike Taxi',
    tagline: 'Quick solo motorbike · Beat traffic · Fast pickup',
    seats: 1,
    bags: 1,
    etaMins: 2,
    baseFareAed: 6,
    perKmAed: 1.2,
    imageUrl: '/assets/aistudio/taxi_bike_rider_orange.jpg',
    iconName: 'two_wheeler',
  },
];

export const TAXI_SERVICE_ITEM: ServiceItem = {
  id: 'taxi',
  title: 'TAXI SERVICE',
  subtitle: 'City Taxi · Bike Rides',
  alt: 'Smart Choice Taxi Service — City Taxi & Bike Rides',
  imageUrl: '/assets/aistudio/IMG-20261126-WA0079_d17f7913.jpg',
  iconName: 'local_taxi',
  fallbackGradient: 'from-amber-500/20 to-yellow-500/20',
  description:
    'Book instant metered City Taxi sedans or fast Bike Taxi rides with live Google Maps GPS tracking and verified captains.',
  highlights: ['City Taxi', 'Bike Taxi'],
  eta: '2–4 mins pickup',
  basePricePkr: 250,
  catalog: [
    {
      id: 'taxi-1',
      category: 'City Taxi',
      name: 'Standard Metered City Taxi',
      description: 'Fast 3-minute arrival AC sedan for daily city rides.',
      eta: '3 mins',
      rating: '4.9',
      priceAmount: 18.5,
      iconName: 'local_taxi',
    },
    {
      id: 'taxi-2',
      category: 'Bike Taxi',
      name: 'Express Bike Taxi',
      description: 'Quick solo motorbike ride for fast city commutes.',
      eta: '2 mins',
      rating: '4.9',
      priceAmount: 9.5,
      iconName: 'two_wheeler',
    },
  ],
};

export const ALL_SERVICES_WITH_TAXI: ServiceItem[] = [...SERVICE_ITEMS, TAXI_SERVICE_ITEM];

export const DELIVERY_BOY_SERVICE_ITEM: ServiceItem = {
  id: 'delivery',
  title: 'DELIVERY BOY',
  subtitle: 'Join as Rider - Earn Money',
  alt: 'Smart Choice Delivery Boy on Bike with Delivery Box',
  imageUrl: deliveryBoyBikeImg,
  iconName: 'delivery_dining',
  fallbackGradient: 'from-amber-500/20 to-orange-500/20',
  description:
    'Join Smart Choice as a verified Delivery Boy Rider to deliver EATS, MART, and MARKETPLACE orders with instant dispatch, transparent earnings, and flexible cash/card settlement.',
  highlights: ['EATS Delivery', 'MART Delivery', 'Marketplace Parcels', 'Instant Rider Earnings'],
  eta: 'Flexible Shifts',
  basePricePkr: 0,
  catalog: [],
};

export const ALL_SERVICES_WITH_TAXI_AND_DELIVERY: ServiceItem[] = [
  ...SERVICE_ITEMS,
  TAXI_SERVICE_ITEM,
  DELIVERY_BOY_SERVICE_ITEM,
];

export const SPECIAL_OFFERS: OfferItem[] = [
  {
    id: 'offer-1',
    title: '25% Cashback on First Eats Order',
    category: 'EATS',
    discount: '25% OFF',
    code: 'SMART25',
    description: 'Valid on all restaurant and fast food deliveries above',
    minOrderPkr: 150,
    validUntil: 'Valid 24/7 this month',
  },
  {
    id: 'offer-2',
    title: '20% Off At-Home Spa & Grooming',
    category: 'SPA CENTER + HOME',
    discount: '20% OFF',
    code: 'RELAX20',
    description: 'Instant discount on full-service salon & wellness bookings at home.',
    validUntil: 'Weekdays & Weekends',
  },
  {
    id: 'offer-3',
    title: 'Free Express Delivery on Mart',
    category: 'MART',
    discount: 'FREE DELIVERY',
    code: 'MARTFREE',
    description: 'Zero delivery fee on groceries, mobile accessories, and beauty items.',
    minOrderPkr: 250,
    validUntil: 'Orders above',
  },
  {
    id: 'offer-4',
    title: '15% Off Executive Smart Drive Rides',
    category: 'SMART DRIVE',
    discount: '15% OFF',
    code: 'DRIVE15',
    description: 'Applies to city rides and priority cargo bookings anytime.',
    validUntil: 'Up to 5 rides per week',
  },
];
