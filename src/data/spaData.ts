export type SpaVisitMode = 'at-home' | 'in-center';
export type SpaWingFilter = 'All' | 'Ladies' | 'Gents' | 'VIP & Couples';
export type SpaBookingStatus =
  | 'pending'
  | 'confirmed'
  | 'specialist-assigned'
  | 'en-route'
  | 'arrived'
  | 'in-session'
  | 'completed'
  | 'cancelled';

export interface SpaTreatment {
  id: string;
  category: string;
  wing: 'Ladies' | 'Gents' | 'Unisex' | 'VIP & Couples';
  name: string;
  description: string;
  duration: string;
  rating: string;
  reviewsCount: number;
  priceAmount: number;
  modes: SpaVisitMode[];
  imageUrl: string;
  inclusions: string[];
  popular?: boolean;
  partnerId?: string;
  partnerName?: string;
  createdAt?: string;
  featuredUntil?: string;
}

export interface SpaBranch {
  id: string;
  name: string;
  area: string;
  distance: string;
  rating: string;
  hours: string;
  amenities: string[];
  imageUrl: string;
  createdAt?: string;
  approvedAt?: string;
  featuredUntil?: string;
}

export interface SpaSpecialist {
  id: string;
  name: string;
  role: string;
  gender: 'Female' | 'Male' | 'Shemale / Other';
  experience: string;
  rating: string;
  languages: string;
  specialty: string;
  availableToday: boolean;
  photoUrl?: string;
}

export interface SpaBookingRecord {
  id: string;
  visitMode: SpaVisitMode;
  branchName?: string;
  address: string;
  dateLabel: string;
  timeSlot: string;
  specialistName: string;
  specialistGenderPref: 'Any' | 'Female' | 'Male' | 'Shemale / Other';
  specialistGender?: 'Female' | 'Male' | 'Shemale / Other';
  specialistRole?: string;
  specialistPhoto?: string;
  customerPhoto?: string;
  serviceStartedAtIso?: string;
  serviceTimeCompletedAtIso?: string;
  serviceCompletedAtIso?: string;
  serviceElapsedSeconds?: number;
  baseDurationMinutes?: number;
  timerEarningAmount?: number;
  pressure: 'Light' | 'Medium' | 'Firm';
  aromaOil: string;
  paymentMethod: 'Cash' | 'Card' | 'Wallet' | 'Company Bank' | 'Mobile Pay' | 'Global Bank';
  promoCode?: string;
  discountAmount: number;
  serviceFee: number;
  total: number;
  notes?: string;
  items: Array<{
    id: string;
    name: string;
    qty: number;
    duration: string;
    priceAmount: number;
    imageUrl?: string;
  }>;
  status: SpaBookingStatus;
  acceptedAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  createdAt: string;
}

export const SPA_CUSTOMER_DEFAULT_PHOTO = '/src/assets/images/laila_customer_1795793268696.jpg';

export const SPA_IMAGES = {
  heroLounge: '/src/assets/images/spa_hammam_service_1795625504543.jpg',
  massage: '/src/assets/images/spa_massage_service_1795625503163.jpg',
  facial: '/src/assets/images/spa_facial_service_1795625504465.jpg',
  salon: '/src/assets/images/spa_salon_grooming_service_1795625505410.jpg',
};

export const SPA_CATEGORIES = [
  'All',
  'Massage & Relaxation',
  'Hair & Beard Grooming',
  'Facial & Skincare',
  'At-Home Salon Visits',
] as const;

export const SPA_TREATMENTS: SpaTreatment[] = [
  {
    id: 'spa-m-swedish',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Swedish Massage',
    description:
      'Classic European long-stroke full-body relaxation massage with warm aromatic oil to relieve daily tension for ladies & men.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 412,
    priceAmount: 280.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Warm Sweet Almond Oil', 'Full-Body Circulatory Strokes', 'Sanitized Linen & Table'],
    popular: true,
  },
  {
    id: 'spa-t1',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Deep Tissue Massage',
    description:
      'Targeted deep myofascial release using warm essential oils to melt stubborn muscle knots and chronic tension.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 342,
    priceAmount: 320.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Trigger Point Release', 'Choice of Essential Oil', 'Sanitized Linen & Table'],
    popular: true,
  },
  {
    id: 'spa-m-head',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Head Massage',
    description:
      'Soothing Indian champi scalp, temple, and forehead acupressure with warm rosemary or coconut oil to ease stress and headaches.',
    duration: '30 mins',
    rating: '4.9',
    reviewsCount: 286,
    priceAmount: 140.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Warm Herbal Hair Oil', 'Temple & Scalp Acupressure', 'Neck & Crown Release'],
    popular: true,
  },
  {
    id: 'spa-m-back-shoulder',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Back & Shoulder Massage',
    description:
      'Focused upper-body therapy targeting stiff shoulders, neck muscles, and lower-back fatigue from desk or travel strain.',
    duration: '45 mins',
    rating: '4.9',
    reviewsCount: 264,
    priceAmount: 195.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Warm Herbal Compress', 'Upper Spine Release', 'Soothing Balm Finish'],
  },
  {
    id: 'spa-m-foot',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Foot Massage',
    description:
      'Restorative reflexology pressure-point foot and calf therapy with warm towel wrap to boost circulation and revive tired feet.',
    duration: '45 mins',
    rating: '4.8',
    reviewsCount: 238,
    priceAmount: 175.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Warm Peppermint Towel Wrap', 'Reflexology Balm', 'Calf Tension Relief'],
  },
  {
    id: 'spa-m-thai',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Thai Massage',
    description:
      'Traditional assisted yoga stretching and rhythmic palm-thumb pressure along body energy lines to restore flexibility.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 251,
    priceAmount: 310.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Thai Mat & Cotton Robe', 'Full-Body Assisted Stretch', 'Herbal Compress Finish'],
    popular: true,
  },
  {
    id: 'spa-m-hot-stone',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Hot Stone Massage',
    description:
      'Heated volcanic basalt stones placed and glided over muscles to melt deep stiffness and induce profound calm.',
    duration: '75 mins',
    rating: '4.9',
    reviewsCount: 198,
    priceAmount: 360.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.heroLounge,
    inclusions: ['Heated Volcanic Basalt Stones', 'Warm Sandalwood Oil', 'Deep Thermal Muscle Melt'],
  },
  {
    id: 'spa-m-aromatherapy',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Aromatherapy Massage',
    description:
      'Gentle rhythmic massage paired with pure lavender, eucalyptus, or oud essential oils for sleep, calm, and mood renewal.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 305,
    priceAmount: 295.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Custom Essential Oil Blend', 'Lymphatic Relaxation', 'Aromatic Mist Finish'],
  },
  {
    id: 'spa-m-sports',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Sports Massage',
    description:
      'High-performance athletic recovery therapy combining deep strokes, myofascial stretching, and joint mobility work for active men & women.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 184,
    priceAmount: 340.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.salon,
    inclusions: ['Pre/Post Workout Muscle Prep', 'Assisted Stretching', 'Cooling Menthol Balm'],
  },
  {
    id: 'spa-m-moroccan',
    category: 'Massage & Relaxation',
    wing: 'Unisex',
    name: 'Moroccan Massage',
    description:
      'Authentic Moroccan argan oil & eucalyptus hammam-inspired full-body massage with steam-warmed exfoliation and hydration.',
    duration: '75 mins',
    rating: '4.9',
    reviewsCount: 229,
    priceAmount: 420.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.heroLounge,
    inclusions: ['Pure Moroccan Argan Oil', 'Beldi & Kessa Ritual Option', 'Warm Eucalyptus Finish'],
    popular: true,
  },
  {
    id: 'spa-t2',
    category: 'Massage & Relaxation',
    wing: 'VIP & Couples',
    name: '90-Min Royal Serenity Couples Ritual',
    description:
      'Synchronized full-body aromatherapy massage with herbal tea service and private warm candlelight setup.',
    duration: '90 mins',
    rating: '5.0',
    reviewsCount: 128,
    priceAmount: 590.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.heroLounge,
    inclusions: ['2 Certified Therapists', 'Botanical Foot Soak', 'Organic Herbal Tea'],
    popular: true,
  },
  {
    id: 'spa-t5',
    category: 'Hair & Beard Grooming',
    wing: 'Gents',
    name: 'Executive Haircut & Royal Shave',
    description:
      'Precision scissor/fade styling, hot eucalyptus towel wrap, straight-razor contour shave, and charcoal mask.',
    duration: '50 mins',
    rating: '4.9',
    reviewsCount: 410,
    priceAmount: 175.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.salon,
    inclusions: ['Hot Towel Facial Steam', 'Beard Conditioning Balm', 'Hair Wash & Styling'],
    popular: true,
  },
  {
    id: 'spa-t6',
    category: 'Hair & Beard Grooming',
    wing: 'Ladies',
    name: 'Silk Keratin & Signature Blowout',
    description:
      'Nourishing hair spa mask, steam infusion, precision trim, and glossy salon blowout finish.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 267,
    priceAmount: 260.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.salon,
    inclusions: ['Argan Repair Mask', 'Heat Protect Serum', 'Volume or Sleek Blowout'],
  },
  {
    id: 'spa-t7',
    category: 'Hair & Beard Grooming',
    wing: 'Ladies',
    name: 'Event & Bridal Hair Styling',
    description:
      'Red-carpet updos, soft Hollywood waves, or traditional styling tailored for weddings and galas.',
    duration: '75 mins',
    rating: '4.9',
    reviewsCount: 156,
    priceAmount: 350.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.salon,
    inclusions: ['Pin & Extension Prep', 'Long-Hold Mist', 'Trial Consultation'],
  },
  {
    id: 'spa-t8',
    category: 'Facial & Skincare',
    wing: 'Unisex',
    name: 'Hydra-Glow Vitamin C Facial',
    description:
      'Ultrasonic pore cleansing, gentle fruit-acid exfoliation, vitamin C serum infusion, and soothing cryo-mask.',
    duration: '60 mins',
    rating: '4.9',
    reviewsCount: 298,
    priceAmount: 290.5,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.facial,
    inclusions: ['Botanical Steam Prep', 'Ultrasonic Extraction', 'SPF 50 Barrier Finish'],
    popular: true,
  },
  {
    id: 'spa-t9',
    category: 'Facial & Skincare',
    wing: 'Ladies',
    name: '24K Gold Collagen Lifting Ritual',
    description:
      'Lymphatic facial sculpting massage with hyaluronic ampoules and 24K gold leaf peptide mask.',
    duration: '75 mins',
    rating: '5.0',
    reviewsCount: 112,
    priceAmount: 440.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.facial,
    inclusions: ['Gua Sha Sculpting', '24K Gold Sheet Mask', 'Neck & Decollete Care'],
  },
  {
    id: 'spa-t10',
    category: 'Facial & Skincare',
    wing: 'Gents',
    name: 'Deep Pore Charcoal Detox Facial',
    description:
      'Oil-balancing activated charcoal treatment to clear congestion, calm razor irritation, and hydrate skin.',
    duration: '45 mins',
    rating: '4.8',
    reviewsCount: 175,
    priceAmount: 225.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.facial,
    inclusions: ['Warm Pore Steam', 'Blackhead Extraction', 'Cooling Aloe Recovery'],
  },
  {
    id: 'spa-t11',
    category: 'At-Home Salon Visits',
    wing: 'Unisex',
    name: 'Complete Home Grooming & Spa Package',
    description:
      'Full at-home luxury experience combining 60-min massage, express facial, and hair styling with sanitized kit.',
    duration: '120 mins',
    rating: '4.9',
    reviewsCount: 389,
    priceAmount: 410.0,
    modes: ['at-home'],
    imageUrl: SPA_IMAGES.massage,
    inclusions: ['Foldable Spa Bed Setup', 'Single-Use Sealed Kit', 'Cleanup & Aromatherapy'],
    popular: true,
  },
  {
    id: 'spa-t12',
    category: 'At-Home Salon Visits',
    wing: 'Ladies',
    name: 'Luxury Mani-Pedi Spa Deluxe',
    description:
      'Cuticle care, sea-salt sugar scrub, paraffin hydration wrap, reflexology massage, and gel or classic polish.',
    duration: '65 mins',
    rating: '4.9',
    reviewsCount: 244,
    priceAmount: 195.0,
    modes: ['at-home', 'in-center'],
    imageUrl: SPA_IMAGES.facial,
    inclusions: ['Sterilized Autoclave Tools', 'Sea-Salt Scrub', 'Gel or Matte Polish'],
  },
];

export const SPA_BRANCHES: SpaBranch[] = [
  {
    id: 'branch-1',
    name: 'Serenity Royal Spa & Hammam',
    area: 'City Center Flagship Lounge',
    distance: '1.8 km away',
    rating: '4.9',
    hours: 'Open 24/7',
    amenities: ['Private Couple Suites', 'Moroccan Hammam', 'Sauna & Steam', 'Complimentary Valet'],
    imageUrl: SPA_IMAGES.heroLounge,
  },
  {
    id: 'branch-2',
    name: 'Velvet Touch Wellness Sanctuary',
    area: 'Marina & Boulevard Wing',
    distance: '3.4 km away',
    rating: '4.8',
    hours: '9:00 AM – 1:00 AM',
    amenities: ['Ladies Private Wing', 'Hydrotherapy Tub', 'Organic Tea Bar'],
    imageUrl: SPA_IMAGES.facial,
  },
  {
    id: 'branch-3',
    name: 'Aura Executive Grooming Studio',
    area: 'Business District Tower',
    distance: '4.1 km away',
    rating: '4.9',
    hours: '8:00 AM – 12:00 AM',
    amenities: ['Gents VIP Chairs', 'Express Recovery Lounge', 'Hot Towel Bar'],
    imageUrl: SPA_IMAGES.salon,
  },
];

export const SPA_SPECIALISTS: SpaSpecialist[] = [
  {
    id: 'spec-auto',
    name: 'Top Rated Available Specialist',
    role: 'Fastest Confirmed Assignment',
    gender: 'Female',
    experience: '5+ yrs avg',
    rating: '4.9',
    languages: 'English, Urdu, Arabic',
    specialty: 'Matched automatically to your selected treatment & wing',
    availableToday: true,
    photoUrl: '/src/assets/images/amina_therapist_1795793267228.jpg',
  },
  {
    id: 'spec-1',
    name: 'Amina Al-Mansoor',
    role: 'Senior Holistic & Facial Therapist',
    gender: 'Female',
    experience: '8 yrs exp',
    rating: '5.0',
    languages: 'English, Arabic, Urdu',
    specialty: 'Aromatherapy, 24K Gold Facial & Prenatal Wellness',
    availableToday: true,
    photoUrl: '/src/assets/images/amina_therapist_1795793267228.jpg',
  },
  {
    id: 'spec-2',
    name: 'Zara Khan',
    role: 'Master Hair Stylist & Salon Artist',
    gender: 'Female',
    experience: '7 yrs exp',
    rating: '4.9',
    languages: 'English, Urdu',
    specialty: 'Keratin Blowouts, Bridal Styling & Luxury Mani-Pedi',
    availableToday: true,
    photoUrl: '/src/assets/images/zara_therapist_1795793267371.jpg',
  },
  {
    id: 'spec-3',
    name: 'Tariq Mahmood',
    role: 'Sports Recovery & Grooming Specialist',
    gender: 'Male',
    experience: '9 yrs exp',
    rating: '4.9',
    languages: 'English, Urdu, Arabic',
    specialty: 'Deep Tissue Massage, Executive Haircut & Royal Shave',
    availableToday: true,
    photoUrl: '/src/assets/images/tariq_therapist_1795793267227.jpg',
  },
];

export const SPA_TIME_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
];

export const SPA_AROMA_OILS = [
  'Lavender Calm',
  'Eucalyptus Fresh',
  'Royal Oud & Amber',
  'Sweet Almond (Unscented)',
];
