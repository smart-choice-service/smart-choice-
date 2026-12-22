import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage } from '../firebase';
import {
  PartnerRegistrationProfile,
  UploadedMediaAsset,
  updatePartnerDocumentStatusInLocalStorage,
  updatePartnerProfileAndDocs,
} from './authStorage';
import {
  PARTNER_PHOTO_HARD_LIMIT_BYTES,
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
  formatPhotoCompressionNotice,
} from './fastImageCompress';

export type PartnerDocumentVerificationStatus = 'pending' | 'approved' | 'rejected';

export interface PartnerDocumentPhotoRecord {
  docKey: string;
  documentName: string;
  label: string;
  serviceId: string;
  partnerId: string;
  storagePath: string;
  downloadUrl: string;
  firebaseLinked: boolean;
  isFallbackPreview?: boolean;
  status: PartnerDocumentVerificationStatus;
  rejectReason?: string;
  reviewedAt?: string;
  updatedAt?: string;
}

export interface PartnerDocumentSlotDefinition {
  docKey: string;
  documentName: string;
  label: string;
  required: boolean;
  getAsset: (rp?: PartnerRegistrationProfile, fallbackPhotoUrl?: string) => UploadedMediaAsset | undefined;
  setAsset?: (rp: PartnerRegistrationProfile, asset: UploadedMediaAsset) => PartnerRegistrationProfile;
}

export function sanitizeStorageSegment(raw: string, fallback = 'default'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export function sanitizeFirestoreKey(raw: string, fallback = 'doc'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function normalizePartnerStorageService(rawServiceId?: string): string {
  const s = (rawServiceId || '').trim().toLowerCase();
  if (s === 'customer' || s === 'user') return 'customer';
  if (s === 'taxi') return 'taxi';
  if (s === 'drive' || s === 'rides') return 'drive';
  if (s === 'delivery') return 'delivery';
  if (s === 'eats') return 'eats';
  if (s === 'mart' || s === 'grocery') return 'mart';
  if (s === 'homeservices' || s === 'services') return 'homeservices';
  if (s === 'spa') return 'spa';
  if (s === 'marketplace') return 'marketplace';
  return 'drive';
}

export function formatPartnerServiceLabel(rawServiceId?: string): string {
  const s = normalizePartnerStorageService(rawServiceId);
  if (s === 'customer') return 'CUSTOMER KYC';
  if (s === 'taxi') return 'TAXI SERVICE';
  if (s === 'drive') return 'SMART DRIVE';
  if (s === 'eats') return 'EATS';
  if (s === 'mart') return 'MART';
  if (s === 'spa') return 'SPA CENTER';
  if (s === 'homeservices') return 'HOME SERVICE';
  if (s === 'marketplace') return 'MARKETPLACE';
  return s.toUpperCase();
}

export interface LegacyProviderDocumentInput {
  id?: string;
  type?: string;
  docNumber?: string;
  expiryDate?: string;
  status?: string;
  rejectReason?: string;
  frontImageUrl?: string;
  backImageUrl?: string;
  imageUrl?: string;
  frontFilePath?: string;
  backFilePath?: string;
}

function resolveLegacyProviderDocFallback(
  docKey: string,
  providerDocuments?: LegacyProviderDocumentInput[]
): { url: string; filePath?: string; status?: PartnerDocumentVerificationStatus; rejectReason?: string } | null {
  if (!Array.isArray(providerDocuments) || providerDocuments.length === 0) return null;

  const findDoc = (matcher: (t: string) => boolean) =>
    providerDocuments.find((d) => matcher((d.type || '').toLowerCase()));

  let matched: LegacyProviderDocumentInput | undefined;
  let preferBack = false;

  if (docKey === 'profile_photo') {
    matched = findDoc((t) => /profile/.test(t));
  } else if (docKey === 'emirates_id_front' || docKey === 'emirates_id_back') {
    matched = findDoc((t) => /emirates id|cnic|national id|\bid\b/.test(t) && !/staff/.test(t));
    preferBack = docKey === 'emirates_id_back';
  } else if (docKey === 'passport_photo') {
    matched = findDoc((t) => /passport/.test(t));
  } else if (docKey === 'driving_license_or_visa') {
    matched = findDoc((t) => /driving|license|visa/.test(t));
  } else if (docKey === 'live_selfie') {
    matched = findDoc((t) => /selfie/.test(t));
  } else if (docKey === 'driving_license_front' || docKey === 'driving_license_back') {
    matched = findDoc((t) => (/driving|driver|rider/.test(t) && /license/.test(t)) || t === 'license');
    preferBack = docKey === 'driving_license_back';
  } else if (docKey === 'vehicle_registration_front' || docKey === 'vehicle_registration_back') {
    matched = findDoc((t) => /mulkiya|vehicle registration|vehicle papers/.test(t));
    preferBack = docKey === 'vehicle_registration_back';
  } else if (docKey === 'vehicle_front' || docKey === 'vehicle_back') {
    matched = findDoc((t) => /car|vehicle/.test(t) && !/mulkiya|registration/.test(t));
    preferBack = docKey === 'vehicle_back';
  } else if (docKey === 'bike_papers') {
    matched = findDoc((t) => /bike|mulkiya|vehicle registration/.test(t));
  } else if (docKey === 'trade_license') {
    matched = findDoc((t) => /trade license|shop license|business license/.test(t));
  } else if (docKey === 'food_safety_certificate') {
    matched = findDoc((t) => /food safety|food license/.test(t));
  } else if (docKey === 'staff_id_card') {
    matched = findDoc((t) => /staff id/.test(t));
  } else if (docKey === 'tools_photo') {
    matched = findDoc((t) => /work|tool/.test(t));
  } else if (docKey.startsWith('shop_outside_')) {
    matched = findDoc((t) => /shop|storefront|outside/.test(t));
    preferBack = docKey.endsWith('_2');
  } else if (docKey.startsWith('shop_inside_')) {
    matched = findDoc((t) => /inside|kitchen|warehouse/.test(t));
    preferBack = docKey.endsWith('_2');
  } else if (docKey === 'spa_inside_1' || docKey === 'spa_inside_2') {
    matched = findDoc((t) => /spa inside photos \(1/.test(t) || /work.*spa/i.test(t));
    preferBack = docKey === 'spa_inside_2';
  } else if (docKey === 'spa_inside_3' || docKey === 'spa_inside_4') {
    matched = findDoc((t) => /spa inside photos \(3/.test(t));
    preferBack = docKey === 'spa_inside_4';
  } else if (docKey === 'spa_outside_1' || docKey === 'spa_outside_2') {
    matched = findDoc((t) => /spa outside/.test(t));
    preferBack = docKey === 'spa_outside_2';
  }

  if (!matched) return null;
  const candidateUrl = preferBack
    ? matched.backImageUrl || ''
    : matched.frontImageUrl || matched.imageUrl || '';
  const cleanUrl = (candidateUrl || '').trim();
  const cleanStatus: PartnerDocumentVerificationStatus =
    matched.status === 'approved' || matched.status === 'rejected' ? matched.status : 'pending';

  return {
    url: cleanUrl,
    filePath: preferBack ? matched.backFilePath : matched.frontFilePath,
    status: cleanStatus,
    rejectReason: matched.rejectReason,
  };
}

export function getServiceDefaultFallbackPhoto(
  serviceId?: string,
  docKey?: string
): string {
  const sid = normalizePartnerStorageService(serviceId);
  const dk = (docKey || '').toLowerCase();
  if (dk.includes('vehicle') || dk.includes('car') || dk.includes('mulkiya')) {
    return '/assets/aistudio/Car_fb9ee617.jpg';
  }
  if (dk.includes('bike')) {
    return '/assets/aistudio/Bike_eca3edff.jpg';
  }
  if (sid === 'customer') return '/assets/aistudio/spa_3d_logo_pink_gold_6a706087.png';
  if (sid === 'drive' || sid === 'taxi') return '/assets/aistudio/Car_fb9ee617.jpg';
  if (sid === 'eats') return '/assets/services/svc_eats.jpg';
  if (sid === 'mart') return '/assets/services/svc_mart.jpg';
  if (sid === 'spa') return '/assets/services/svc_spa.jpg';
  if (sid === 'homeservices') return '/assets/services/svc_homeservices.jpg';
  if (sid === 'marketplace') return '/assets/services/svc_marketplace.jpg';
  return '/assets/services/svc_drive.jpg';
}

export function normalizeDocPhotoUrl(url?: string, fallbackServiceId?: string): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  if (clean.includes('/src/assets/images/')) {
    return getServiceDefaultFallbackPhoto(fallbackServiceId);
  }
  const uploadsOriginMatch = clean.match(/^https?:\/\/[^/]+(\/(?:uploads|api\/uploads\/files)\/.+)$/i);
  if (uploadsOriginMatch?.[1]) {
    return uploadsOriginMatch[1];
  }
  if (clean.startsWith('assets/') || clean.startsWith('uploads/')) {
    return `/${clean}`;
  }
  return clean;
}

export function isDummyOrMissingPhotoUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return true;
  if (clean.startsWith('data:image/svg+xml')) return true;
  if (clean.includes('/src/assets/images/')) return true;
  if (clean.includes('placeholder') || clean.includes('dummy')) return true;
  return false;
}

export function buildPartnerStoragePath(
  partnerId: string,
  serviceId: string,
  documentName: string
): string {
  const safePartner = sanitizeStorageSegment(partnerId, 'partner');
  const safeService = normalizePartnerStorageService(serviceId);
  const safeDocName = sanitizeStorageSegment(documentName, 'document.jpg');
  return `partners/${safePartner}/${safeService}/${safeDocName}`;
}

export function getServiceWiseDocumentDefinitions(
  serviceId: string,
  rp?: PartnerRegistrationProfile
): PartnerDocumentSlotDefinition[] {
  const sid = normalizePartnerStorageService(serviceId);

  const commonSlots: PartnerDocumentSlotDefinition[] = [
    {
      docKey: 'profile_photo',
      documentName: 'profile_photo.jpg',
      label: 'Profile Photo',
      required: true,
      getAsset: (profile, fallbackPhotoUrl) => {
        if (profile?.profilePhoto?.firebaseUrl || profile?.profilePhoto?.url) {
          return profile.profilePhoto;
        }
        if (profile?.homeServiceDetails?.personalPhoto?.url) {
          return profile.homeServiceDetails.personalPhoto;
        }
        if (fallbackPhotoUrl && !isDummyOrMissingPhotoUrl(fallbackPhotoUrl)) {
          return { url: fallbackPhotoUrl, filePath: 'profile-photo' };
        }
        return undefined;
      },
      setAsset: (profile, asset) => ({ ...profile, profilePhoto: asset }),
    },
    {
      docKey: 'emirates_id_front',
      documentName: 'emirates_id_front.jpg',
      label: 'ID Front Photo',
      required: true,
      getAsset: (profile) => profile?.idFrontPhoto,
      setAsset: (profile, asset) => ({ ...profile, idFrontPhoto: asset }),
    },
    {
      docKey: 'emirates_id_back',
      documentName: 'emirates_id_back.jpg',
      label: 'ID Back Photo',
      required: true,
      getAsset: (profile) => profile?.idBackPhoto,
      setAsset: (profile, asset) => ({ ...profile, idBackPhoto: asset }),
    },
    {
      docKey: 'driving_license_or_visa',
      documentName: 'driving_license_or_visa.jpg',
      label: 'Driving License / Visa Photo',
      required: true,
      getAsset: (profile) =>
        profile?.drivingLicenseOrVisaPhoto ||
        profile?.taxiDetails?.drivingLicenseFrontPhoto ||
        profile?.driveDetails?.drivingLicenseFrontPhoto,
      setAsset: (profile, asset) => ({ ...profile, drivingLicenseOrVisaPhoto: asset }),
    },
    {
      docKey: 'live_selfie',
      documentName: 'live_selfie.jpg',
      label: 'Selfie with ID',
      required: true,
      getAsset: (profile, fallbackPhotoUrl) => {
        if (profile?.selfiePhoto?.url || profile?.selfiePhoto?.firebaseUrl) {
          return profile.selfiePhoto;
        }
        if (profile?.driveDetails?.selfiePhotos?.[0]?.url) {
          return profile.driveDetails.selfiePhotos[0];
        }
        if (profile?.driveDetails?.selfieWithCarPhoto?.url) {
          return profile.driveDetails.selfieWithCarPhoto;
        }
        if (profile?.homeServiceDetails?.personalPhoto?.url) {
          return profile.homeServiceDetails.personalPhoto;
        }
        if (fallbackPhotoUrl && !isDummyOrMissingPhotoUrl(fallbackPhotoUrl)) {
          return { url: fallbackPhotoUrl, filePath: 'partner-selfie' };
        }
        return undefined;
      },
      setAsset: (profile, asset) => ({ ...profile, selfiePhoto: asset }),
    },
  ];

  if (sid === 'customer') {
    return [
      ...commonSlots.slice(0, 3),
      {
        docKey: 'passport_photo',
        documentName: 'passport_photo.jpg',
        label: 'Passport Photo',
        required: true,
        getAsset: (profile) => profile?.passportPhoto,
        setAsset: (profile, asset) => ({ ...profile, passportPhoto: asset }),
      },
      ...commonSlots.slice(3),
    ];
  }

  const deliveryVehicleType = (rp?.deliveryDetails?.vehicleType || '').trim();
  const deliveryNeedsLicense =
    !deliveryVehicleType || deliveryVehicleType === 'Motorbike' || deliveryVehicleType === 'Car';

  const partnerCommonSlots = commonSlots.filter((slot) => {
    if (slot.docKey === 'passport_photo') return false;
    if ((sid === 'homeservices' || sid === 'spa' || sid === 'eats' || sid === 'mart') && (slot.docKey === 'driving_license_or_visa' || slot.docKey === 'live_selfie')) return false;
    if ((sid === 'drive' || sid === 'taxi' || sid === 'delivery') && slot.docKey === 'live_selfie') return false;
    if (sid === 'delivery' && !deliveryNeedsLicense && slot.docKey === 'driving_license_or_visa') return false;
    return true;
  });

  if (sid === 'drive' || sid === 'taxi') {
    const rideSlots: PartnerDocumentSlotDefinition[] = [
      ...partnerCommonSlots,
      {
        docKey: 'driving_license_front',
        documentName: 'driving_license_front.jpg',
        label: 'Driving License - Front',
        required: true,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.drivingLicenseFrontPhoto || profile?.driveDetails?.drivingLicenseFrontPhoto
            : profile?.driveDetails?.drivingLicenseFrontPhoto || profile?.taxiDetails?.drivingLicenseFrontPhoto,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? {
                ...profile,
                taxiDetails: { ...profile.taxiDetails, drivingLicenseFrontPhoto: asset },
              }
            : profile.driveDetails
              ? {
                  ...profile,
                  driveDetails: { ...profile.driveDetails, drivingLicenseFrontPhoto: asset },
                }
              : profile,
      },
      {
        docKey: 'driving_license_back',
        documentName: 'driving_license_back.jpg',
        label: 'Driving License - Back',
        required: sid === 'taxi',
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.drivingLicenseBackPhoto || profile?.driveDetails?.drivingLicenseBackPhoto
            : profile?.driveDetails?.drivingLicenseBackPhoto || profile?.taxiDetails?.drivingLicenseBackPhoto,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? {
                ...profile,
                taxiDetails: { ...profile.taxiDetails, drivingLicenseBackPhoto: asset },
              }
            : profile.driveDetails
              ? {
                  ...profile,
                  driveDetails: { ...profile.driveDetails, drivingLicenseBackPhoto: asset },
                }
              : profile,
      },
      {
        docKey: 'vehicle_registration_front',
        documentName: 'vehicle_registration_mulkiya_front.jpg',
        label: 'Vehicle Registration / Mulkiya',
        required: true,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.mulkiyaFrontPhoto || profile?.driveDetails?.mulkiyaFrontPhoto
            : profile?.driveDetails?.mulkiyaFrontPhoto || profile?.taxiDetails?.mulkiyaFrontPhoto,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? { ...profile, taxiDetails: { ...profile.taxiDetails, mulkiyaFrontPhoto: asset } }
            : profile.driveDetails
              ? { ...profile, driveDetails: { ...profile.driveDetails, mulkiyaFrontPhoto: asset } }
              : profile,
      },
      {
        docKey: 'vehicle_front',
        documentName: 'vehicle_front.jpg',
        label: 'Vehicle Photo - Front',
        required: true,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.vehiclePhotos?.front || profile?.driveDetails?.vehiclePhotos?.front
            : profile?.driveDetails?.vehiclePhotos?.front || profile?.taxiDetails?.vehiclePhotos?.front,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? {
                ...profile,
                taxiDetails: {
                  ...profile.taxiDetails,
                  vehiclePhotos: { ...profile.taxiDetails.vehiclePhotos, front: asset },
                },
              }
            : profile.driveDetails
              ? {
                  ...profile,
                  driveDetails: {
                    ...profile.driveDetails,
                    vehiclePhotos: { ...profile.driveDetails.vehiclePhotos, front: asset },
                  },
                }
              : profile,
      },
      {
        docKey: 'vehicle_back',
        documentName: 'vehicle_back.jpg',
        label: 'Vehicle Photo - Back',
        required: true,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.vehiclePhotos?.back || profile?.driveDetails?.vehiclePhotos?.back
            : profile?.driveDetails?.vehiclePhotos?.back || profile?.taxiDetails?.vehiclePhotos?.back,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? {
                ...profile,
                taxiDetails: {
                  ...profile.taxiDetails,
                  vehiclePhotos: { ...profile.taxiDetails.vehiclePhotos, back: asset },
                },
              }
            : profile.driveDetails
              ? {
                  ...profile,
                  driveDetails: {
                    ...profile.driveDetails,
                    vehiclePhotos: { ...profile.driveDetails.vehiclePhotos, back: asset },
                  },
                }
              : profile,
      },
      {
        docKey: 'vehicle_inside',
        documentName: 'vehicle_inside.jpg',
        label: 'Vehicle Photo - Inside',
        required: true,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.vehiclePhotos?.inside || profile?.driveDetails?.vehiclePhotos?.inside
            : profile?.driveDetails?.vehiclePhotos?.inside || profile?.taxiDetails?.vehiclePhotos?.inside,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? {
                ...profile,
                taxiDetails: {
                  ...profile.taxiDetails,
                  vehiclePhotos: { ...profile.taxiDetails.vehiclePhotos, inside: asset },
                },
              }
            : profile.driveDetails
              ? {
                  ...profile,
                  driveDetails: {
                    ...profile.driveDetails,
                    vehiclePhotos: { ...profile.driveDetails.vehiclePhotos, inside: asset },
                  },
                }
              : profile,
      },
    ];

    const hasSelfieWithCar = Boolean(rp?.driveDetails?.selfieWithCarPhoto?.url);
    if (hasSelfieWithCar) {
      rideSlots.splice(2, 0, {
        docKey: 'selfie_with_car',
        documentName: 'selfie_with_car.jpg',
        label: 'Driver Selfie With Car',
        required: false,
        getAsset: (profile) => profile?.driveDetails?.selfieWithCarPhoto,
        setAsset: (profile, asset) =>
          profile.driveDetails
            ? { ...profile, driveDetails: { ...profile.driveDetails, selfieWithCarPhoto: asset } }
            : profile,
      });
    }

    const hasMulkiyaBack = Boolean(
      rp?.taxiDetails?.mulkiyaBackPhoto?.url || rp?.driveDetails?.mulkiyaBackPhoto?.url
    );
    if (hasMulkiyaBack) {
      rideSlots.splice(6, 0, {
        docKey: 'vehicle_registration_back',
        documentName: 'vehicle_registration_mulkiya_back.jpg',
        label: 'Vehicle Registration / Mulkiya - Back',
        required: false,
        getAsset: (profile) =>
          sid === 'taxi'
            ? profile?.taxiDetails?.mulkiyaBackPhoto || profile?.driveDetails?.mulkiyaBackPhoto
            : profile?.driveDetails?.mulkiyaBackPhoto || profile?.taxiDetails?.mulkiyaBackPhoto,
        setAsset: (profile, asset) =>
          sid === 'taxi' && profile.taxiDetails
            ? { ...profile, taxiDetails: { ...profile.taxiDetails, mulkiyaBackPhoto: asset } }
            : profile.driveDetails
              ? { ...profile, driveDetails: { ...profile.driveDetails, mulkiyaBackPhoto: asset } }
              : profile,
      });
    }
    return rideSlots;
  }

  if (sid === 'eats') {
    return [
      ...partnerCommonSlots,
      {
        docKey: 'bike_papers',
        documentName: 'bike_papers.jpg',
        label: 'Bike Papers / Delivery Vehicle Registration',
        required: false,
        getAsset: (profile) =>
          profile?.eatsDetails?.bikePapersPhoto || profile?.driveDetails?.mulkiyaFrontPhoto,
        setAsset: (profile, asset) =>
          profile.eatsDetails
            ? { ...profile, eatsDetails: { ...profile.eatsDetails, bikePapersPhoto: asset } }
            : profile,
      },
      {
        docKey: 'trade_license',
        documentName: 'trade_license.jpg',
        label: 'Shop License / Trade License',
        required: true,
        getAsset: (profile) => profile?.eatsDetails?.tradeLicensePhoto || profile?.tradeLicensePhoto,
        setAsset: (profile, asset) => ({
          ...profile,
          tradeLicensePhoto: asset,
          ...(profile.eatsDetails ? { eatsDetails: { ...profile.eatsDetails, tradeLicensePhoto: asset } } : {}),
        }),
      },
      {
        docKey: 'food_safety_certificate',
        documentName: 'food_safety_certificate.jpg',
        label: 'Food Safety Certificate',
        required: Boolean(profileNeedsFoodSafety(rp)),
        getAsset: (profile) => profile?.eatsDetails?.foodLicensePhoto,
        setAsset: (profile, asset) =>
          profile.eatsDetails
            ? { ...profile, eatsDetails: { ...profile.eatsDetails, foodLicensePhoto: asset } }
            : profile,
      },
      {
        docKey: 'shop_outside_1',
        documentName: 'shop_outside_1.jpg',
        label: 'Shop Outside Photo 1',
        required: true,
        getAsset: (profile) =>
          profile?.eatsDetails?.shopOutsidePhotos?.[0] || profile?.eatsDetails?.frontPhoto,
        setAsset: (profile, asset) => {
          if (!profile.eatsDetails) return profile;
          const outs = [...(profile.eatsDetails.shopOutsidePhotos || [])];
          outs[0] = asset;
          return {
            ...profile,
            eatsDetails: { ...profile.eatsDetails, frontPhoto: asset, logo: asset, shopOutsidePhotos: outs },
          };
        },
      },
      {
        docKey: 'shop_outside_2',
        documentName: 'shop_outside_2.jpg',
        label: 'Shop Outside Photo 2',
        required: true,
        getAsset: (profile) => profile?.eatsDetails?.shopOutsidePhotos?.[1],
        setAsset: (profile, asset) => {
          if (!profile.eatsDetails) return profile;
          const outs = [...(profile.eatsDetails.shopOutsidePhotos || [])];
          outs[1] = asset;
          return {
            ...profile,
            eatsDetails: { ...profile.eatsDetails, shopOutsidePhotos: outs },
          };
        },
      },
      {
        docKey: 'shop_inside_1',
        documentName: 'shop_inside_1.jpg',
        label: 'Shop Inside / Kitchen Photo 1',
        required: true,
        getAsset: (profile) =>
          profile?.eatsDetails?.shopInsidePhotos?.[0] || profile?.eatsDetails?.kitchenPhoto,
        setAsset: (profile, asset) => {
          if (!profile.eatsDetails) return profile;
          const ins = [...(profile.eatsDetails.shopInsidePhotos || [])];
          ins[0] = asset;
          return {
            ...profile,
            eatsDetails: { ...profile.eatsDetails, kitchenPhoto: asset, shopInsidePhotos: ins },
          };
        },
      },
      {
        docKey: 'shop_inside_2',
        documentName: 'shop_inside_2.jpg',
        label: 'Shop Inside / Kitchen Photo 2',
        required: true,
        getAsset: (profile) => profile?.eatsDetails?.shopInsidePhotos?.[1],
        setAsset: (profile, asset) => {
          if (!profile.eatsDetails) return profile;
          const ins = [...(profile.eatsDetails.shopInsidePhotos || [])];
          ins[1] = asset;
          return {
            ...profile,
            eatsDetails: { ...profile.eatsDetails, shopInsidePhotos: ins },
          };
        },
      },
    ];
  }

  if (sid === 'mart') {
    return [
      ...partnerCommonSlots,
      {
        docKey: 'bike_papers',
        documentName: 'bike_papers.jpg',
        label: 'Bike Papers / Delivery Vehicle Registration',
        required: false,
        getAsset: (profile) =>
          profile?.martDetails?.bikePapersPhoto || profile?.driveDetails?.mulkiyaFrontPhoto,
        setAsset: (profile, asset) =>
          profile.martDetails
            ? { ...profile, martDetails: { ...profile.martDetails, bikePapersPhoto: asset } }
            : profile,
      },
      {
        docKey: 'trade_license',
        documentName: 'trade_license.jpg',
        label: 'Trade License / Shop License',
        required: true,
        getAsset: (profile) => profile?.martDetails?.tradeLicensePhoto || profile?.tradeLicensePhoto,
        setAsset: (profile, asset) => ({
          ...profile,
          tradeLicensePhoto: asset,
          ...(profile.martDetails ? { martDetails: { ...profile.martDetails, tradeLicensePhoto: asset } } : {}),
        }),
      },
      {
        docKey: 'food_safety_certificate',
        documentName: 'food_safety_certificate.jpg',
        label: 'Food Safety Certificate',
        required: Boolean(profileNeedsFoodSafety(rp)),
        getAsset: (profile) => profile?.martDetails?.foodLicensePhoto,
        setAsset: (profile, asset) =>
          profile.martDetails
            ? { ...profile, martDetails: { ...profile.martDetails, foodLicensePhoto: asset } }
            : profile,
      },
      {
        docKey: 'shop_outside_1',
        documentName: 'shop_outside_1.jpg',
        label: 'Shop Photo - Outside',
        required: true,
        getAsset: (profile) => profile?.martDetails?.storeFrontPhoto || profile?.martDetails?.photos?.[0],
        setAsset: (profile, asset) => {
          if (!profile.martDetails) return profile;
          const photos = [...(profile.martDetails.photos || [])];
          photos[0] = asset;
          return {
            ...profile,
            martDetails: { ...profile.martDetails, storeFrontPhoto: asset, logo: asset, photos },
          };
        },
      },
      {
        docKey: 'shop_inside_1',
        documentName: 'shop_inside_1.jpg',
        label: 'Shop Photo - Inside',
        required: true,
        getAsset: (profile) => profile?.martDetails?.storeInsidePhoto || profile?.martDetails?.photos?.[1],
        setAsset: (profile, asset) => {
          if (!profile.martDetails) return profile;
          const photos = [...(profile.martDetails.photos || [])];
          photos[1] = asset;
          return {
            ...profile,
            martDetails: { ...profile.martDetails, storeInsidePhoto: asset, photos },
          };
        },
      },
    ];
  }

  if (sid === 'homeservices') {
    return [
      ...partnerCommonSlots,
      {
        docKey: 'tools_photo',
        documentName: 'tools_photo.jpg',
        label: 'Tools / Equipment Photo',
        required: false,
        getAsset: (profile) => profile?.homeServiceDetails?.toolsPhoto,
        setAsset: (profile, asset) =>
          profile.homeServiceDetails
            ? { ...profile, homeServiceDetails: { ...profile.homeServiceDetails, toolsPhoto: asset } }
            : profile,
      },
      {
        docKey: 'work_photo_1',
        documentName: 'previous_work_1.jpg',
        label: 'Previous Work Photo 1',
        required: false,
        getAsset: (profile) => profile?.homeServiceDetails?.workPhotos?.[0],
        setAsset: (profile, asset) => {
          if (!profile.homeServiceDetails) return profile;
          const work = [...(profile.homeServiceDetails.workPhotos || [])];
          work[0] = asset;
          return { ...profile, homeServiceDetails: { ...profile.homeServiceDetails, workPhotos: work } };
        },
      },
      {
        docKey: 'work_photo_2',
        documentName: 'previous_work_2.jpg',
        label: 'Previous Work Photo 2',
        required: false,
        getAsset: (profile) => profile?.homeServiceDetails?.workPhotos?.[1],
        setAsset: (profile, asset) => {
          if (!profile.homeServiceDetails) return profile;
          const work = [...(profile.homeServiceDetails.workPhotos || [])];
          work[1] = asset;
          return { ...profile, homeServiceDetails: { ...profile.homeServiceDetails, workPhotos: work } };
        },
      },
    ];
  }

  if (sid === 'spa') {
    return [
      ...partnerCommonSlots,
      {
        docKey: 'trade_license',
        documentName: 'trade_license.jpg',
        label: 'Spa / Salon Trade License',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.tradeLicensePhoto || profile?.tradeLicensePhoto,
        setAsset: (profile, asset) => ({
          ...profile,
          tradeLicensePhoto: asset,
          ...(profile.spaDetails ? { spaDetails: { ...profile.spaDetails, tradeLicensePhoto: asset } } : {}),
        }),
      },
      {
        docKey: 'spa_inside_1',
        documentName: 'spa_inside_1.jpg',
        label: 'Work / Spa Inside Photo 1',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.insidePhotos?.[0] || profile?.spaDetails?.photos?.[0],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const ins = [...(profile.spaDetails.insidePhotos || [])];
          ins[0] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, insidePhotos: ins } };
        },
      },
      {
        docKey: 'spa_inside_2',
        documentName: 'spa_inside_2.jpg',
        label: 'Work / Spa Inside Photo 2',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.insidePhotos?.[1] || profile?.spaDetails?.photos?.[1],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const ins = [...(profile.spaDetails.insidePhotos || [])];
          ins[1] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, insidePhotos: ins } };
        },
      },
      {
        docKey: 'spa_inside_3',
        documentName: 'spa_inside_3.jpg',
        label: 'Work / Spa Inside Photo 3',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.insidePhotos?.[2] || profile?.spaDetails?.photos?.[2],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const ins = [...(profile.spaDetails.insidePhotos || [])];
          ins[2] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, insidePhotos: ins } };
        },
      },
      {
        docKey: 'spa_inside_4',
        documentName: 'spa_inside_4.jpg',
        label: 'Work / Spa Inside Photo 4',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.insidePhotos?.[3] || profile?.spaDetails?.photos?.[3],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const ins = [...(profile.spaDetails.insidePhotos || [])];
          ins[3] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, insidePhotos: ins } };
        },
      },
      {
        docKey: 'spa_outside_1',
        documentName: 'spa_outside_1.jpg',
        label: 'Work / Spa Outside Photo 1',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.outsidePhotos?.[0] || profile?.spaDetails?.photos?.[4],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const outs = [...(profile.spaDetails.outsidePhotos || [])];
          outs[0] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, outsidePhotos: outs } };
        },
      },
      {
        docKey: 'spa_outside_2',
        documentName: 'spa_outside_2.jpg',
        label: 'Work / Spa Outside Photo 2',
        required: true,
        getAsset: (profile) => profile?.spaDetails?.outsidePhotos?.[1] || profile?.spaDetails?.photos?.[5],
        setAsset: (profile, asset) => {
          if (!profile.spaDetails) return profile;
          const outs = [...(profile.spaDetails.outsidePhotos || [])];
          outs[1] = asset;
          return { ...profile, spaDetails: { ...profile.spaDetails, outsidePhotos: outs } };
        },
      },
    ];
  }

  if (sid === 'delivery') {
    if (!deliveryNeedsLicense) {
      return [...partnerCommonSlots];
    }
    return [
      ...partnerCommonSlots,
      {
        docKey: 'rider_license',
        documentName: 'rider_license.jpg',
        label: 'Rider Driving License Photo',
        required: false,
        getAsset: (profile) =>
          profile?.deliveryDetails?.drivingLicenseFrontPhoto || profile?.drivingLicenseOrVisaPhoto,
        setAsset: (profile, asset) =>
          profile.deliveryDetails
            ? {
                ...profile,
                deliveryDetails: { ...profile.deliveryDetails, drivingLicenseFrontPhoto: asset },
              }
            : profile,
      },
      {
        docKey: 'bike_papers',
        documentName: 'bike_papers.jpg',
        label: 'Vehicle Registration Photo (Mulkiya)',
        required: false,
        getAsset: (profile) => profile?.deliveryDetails?.bikePapersPhoto,
        setAsset: (profile, asset) =>
          profile.deliveryDetails
            ? {
                ...profile,
                deliveryDetails: { ...profile.deliveryDetails, bikePapersPhoto: asset },
              }
            : profile,
      },
    ];
  }

  return [
    ...partnerCommonSlots,
    {
      docKey: 'trade_license',
      documentName: 'trade_license.jpg',
      label: 'Trade License / Seller Business License',
      required: true,
      getAsset: (profile) =>
        profile?.marketplaceDetails?.tradeLicensePhoto || profile?.tradeLicensePhoto,
      setAsset: (profile, asset) => ({
        ...profile,
        tradeLicensePhoto: asset,
        ...(profile.marketplaceDetails
          ? { marketplaceDetails: { ...profile.marketplaceDetails, tradeLicensePhoto: asset } }
          : {}),
      }),
    },
    {
      docKey: 'shop_outside_1',
      documentName: 'shop_outside_1.jpg',
      label: 'Shop Photos - Storefront / Outside',
      required: true,
      getAsset: (profile) =>
        profile?.marketplaceDetails?.photos?.[0] || profile?.marketplaceDetails?.logo,
      setAsset: (profile, asset) => {
        if (!profile.marketplaceDetails) return profile;
        const photos = [...(profile.marketplaceDetails.photos || [])];
        photos[0] = asset;
        return {
          ...profile,
          marketplaceDetails: { ...profile.marketplaceDetails, logo: asset, photos },
        };
      },
    },
    {
      docKey: 'shop_inside_1',
      documentName: 'shop_inside_1.jpg',
      label: 'Shop Photos - Inside / Warehouse',
      required: true,
      getAsset: (profile) => profile?.marketplaceDetails?.photos?.[1],
      setAsset: (profile, asset) => {
        if (!profile.marketplaceDetails) return profile;
        const photos = [...(profile.marketplaceDetails.photos || [])];
        photos[1] = asset;
        return {
          ...profile,
          marketplaceDetails: { ...profile.marketplaceDetails, photos },
        };
      },
    },
  ];
}

function profileNeedsFoodSafety(rp?: PartnerRegistrationProfile): boolean {
  if (!rp) return false;
  if ((rp.countryCode || '').toUpperCase() === 'AE') return true;
  return Boolean(
    rp.eatsDetails?.foodSafetyHasCertificate ||
      rp.eatsDetails?.foodLicensePhoto?.url ||
      rp.martDetails?.foodSafetyHasCertificate ||
      rp.martDetails?.foodLicensePhoto?.url
  );
}

const DEFAULT_UPLOAD_TIMEOUT_MS = 35_000;
const CHUNK_SIZE_BYTES = 64 * 1024; // 64KB chunks for fast, reliable resumable transfer
export const PHOTO_TOO_HEAVY_RETRY_MSG = 'Photo Badi Hai, Chota Karke Dobara Try Kar Rahe Hain';
export const SLOW_NETWORK_UPLOAD_ERROR = PHOTO_TOO_HEAVY_RETRY_MSG;

export function isServerOrRemoteUploadedUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean || clean.startsWith('data:')) return false;
  return (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('/uploads/')
  );
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const sliceSize = 0x8000;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, i + sliceSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = window.setTimeout(() => controller?.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function sourceToCompressedBlob(
  source: File | Blob | string,
  options?: {
    maxBytes?: number;
    maxDim?: number;
    originalBytesHint?: number;
    onProgress?: (percent: number) => void;
  }
): Promise<{
  blob: Blob;
  contentType: string;
  compressedDataUrl?: string;
  originalBytes: number;
  compressedBytes: number;
  sizeNotice: string;
}> {
  const maxBytes = options?.maxBytes ?? PARTNER_PHOTO_MAX_BYTES;
  const maxDim = options?.maxDim ?? PARTNER_PHOTO_MAX_DIM;
  const onProgress = options?.onProgress;

  if (typeof source === 'string') {
    const clean = source.trim();
    if (!clean) {
      throw new Error('Empty image source.');
    }
    if (clean.startsWith('data:')) {
      const compressed = await compressPartnerPhoto(clean, {
        maxDim,
        maxBytes,
        originalBytesHint: options?.originalBytesHint,
        onProgress,
      });
      return {
        blob: compressed.blob,
        contentType: 'image/jpeg',
        compressedDataUrl: compressed.dataUrl,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        sizeNotice: compressed.sizeMessage,
      };
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const fetchTimer = window.setTimeout(() => controller?.abort(), 8000);
    try {
      const res = await fetch(clean, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) {
        throw new Error(`Image fetch failed (${res.status}).`);
      }
      const rawBlob = await res.blob();
      const compressed = await compressPartnerPhoto(rawBlob, {
        maxDim,
        maxBytes,
        originalBytesHint: options?.originalBytesHint || rawBlob.size,
        onProgress,
      });
      return {
        blob: compressed.blob,
        contentType: 'image/jpeg',
        compressedDataUrl: compressed.dataUrl,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        sizeNotice: compressed.sizeMessage,
      };
    } finally {
      window.clearTimeout(fetchTimer);
    }
  }

  const compressed = await compressPartnerPhoto(source, {
    maxDim,
    maxBytes,
    originalBytesHint: options?.originalBytesHint || source.size,
    onProgress,
  });
  return {
    blob: compressed.blob,
    contentType: 'image/jpeg',
    compressedDataUrl: compressed.dataUrl,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
    sizeNotice: compressed.sizeMessage,
  };
}

function mirrorUploadToFirebaseBackground(params: {
  storagePath: string;
  blob: Blob;
  contentType: string;
  partnerId: string;
  serviceId: string;
  docKey: string;
  label: string;
}) {
  if (typeof window === 'undefined' || !auth.currentUser) return;
  try {
    const storageRef = ref(storage, params.storagePath);
    const task = uploadBytesResumable(storageRef, params.blob, {
      contentType: params.contentType,
      customMetadata: {
        partnerId: params.partnerId,
        serviceId: normalizePartnerStorageService(params.serviceId),
        docKey: sanitizeFirestoreKey(params.docKey),
        label: params.label,
      },
    });
    const killTimer = window.setTimeout(() => {
      try {
        task.cancel();
      } catch {
        // ignore cancel
      }
    }, 8000);
    task.on(
      'state_changed',
      undefined,
      () => window.clearTimeout(killTimer),
      () => {
        window.clearTimeout(killTimer);
        void getDownloadURL(task.snapshot.ref)
          .then((fbUrl) => {
            if (
              fbUrl.startsWith('https://') &&
              params.partnerId &&
              !params.partnerId.startsWith('draft_')
            ) {
              void writePartnerDocumentRecordToFirestore({
                partnerId: params.partnerId,
                docKey: params.docKey,
                documentName: params.storagePath.split('/').pop() || 'document.jpg',
                label: params.label,
                serviceId: params.serviceId,
                storagePath: params.storagePath,
                downloadUrl: fbUrl,
              });
            }
          })
          .catch(() => {});
      }
    );
  } catch {
    // non-blocking best-effort mirror only
  }
}

export async function uploadPartnerDocumentPhotoToFirebase(params: {
  partnerId: string;
  serviceId: string;
  docKey: string;
  documentName?: string;
  label?: string;
  source: File | Blob | string;
  originalBytesHint?: number;
  onProgress?: (percent: number) => void;
  onStatus?: (message: string) => void;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  downloadUrl?: string;
  storagePath: string;
  error?: string;
  timedOut?: boolean;
  fallbackLocalReady?: boolean;
  originalBytes?: number;
  compressedBytes?: number;
  sizeNotice?: string;
}> {
  const docName = params.documentName || `${sanitizeFirestoreKey(params.docKey)}.jpg`;
  const storagePath = buildPartnerStoragePath(params.partnerId, params.serviceId, docName);
  const overallTimeoutMs = Math.max(8_000, params.timeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS);
  const startedAt = Date.now();

  let highestProgress = 0;
  const reportProgress = (pct: number) => {
    const clamped = Math.max(highestProgress, Math.min(100, Math.round(pct)));
    highestProgress = clamped;
    try {
      params.onProgress?.(clamped);
    } catch {
      // ignore UI callback errors
    }
  };

  const reportStatus = (msg: string) => {
    try {
      params.onStatus?.(msg);
    } catch {
      // ignore UI callback errors
    }
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      timedOut: true,
      storagePath,
      error: PHOTO_TOO_HEAVY_RETRY_MSG,
    };
  }

  reportProgress(5);

  try {
    // 1. Compress strictly <= 500KB immediately on selection
    let currentTargetBytes = PARTNER_PHOTO_MAX_BYTES;
    let compressedResult = await sourceToCompressedBlob(params.source, {
      maxBytes: currentTargetBytes,
      maxDim: PARTNER_PHOTO_MAX_DIM,
      originalBytesHint: params.originalBytesHint,
      onProgress: (p) => reportProgress(Math.min(20, Math.max(5, p))),
    });

    if (compressedResult.compressedBytes > PARTNER_PHOTO_HARD_LIMIT_BYTES) {
      currentTargetBytes = 320 * 1024;
      compressedResult = await sourceToCompressedBlob(compressedResult.compressedDataUrl || params.source, {
        maxBytes: currentTargetBytes,
        maxDim: 720,
        originalBytesHint: compressedResult.originalBytes,
      });
    }

    const originalBytes = compressedResult.originalBytes;
    const sizeNotice = formatPhotoCompressionNotice(
      originalBytes,
      compressedResult.compressedBytes
    );
    reportStatus(sizeNotice);
    reportProgress(22);

    // 2. Chunked Resumable Upload with Auto-Resume + Auto-Shrink Retry (never restarts from 0%)
    const serviceNorm = normalizePartnerStorageService(params.serviceId);
    const partnerNorm = sanitizeFirestoreKey(params.partnerId, 'partner');
    const docKeyNorm = sanitizeFirestoreKey(params.docKey, 'doc');
    let uploadId = sanitizeStorageSegment(
      `${serviceNorm}_${partnerNorm}_${docKeyNorm}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      `up_${Date.now()}`
    ).slice(0, 72);

    const maxAttempts = 4;
    let lastError = PHOTO_TOO_HEAVY_RETRY_MSG;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (Date.now() - startedAt > overallTimeoutMs + 15_000) {
        break;
      }

      // On retry attempt 3+, automatically shrink photo even smaller & inform user clearly
      if (attempt >= 3 && compressedResult.compressedBytes > 220 * 1024) {
        reportStatus(PHOTO_TOO_HEAVY_RETRY_MSG);
        const smallerLimit = attempt === 3 ? 220 * 1024 : 150 * 1024;
        compressedResult = await sourceToCompressedBlob(
          compressedResult.compressedDataUrl || params.source,
          {
            maxBytes: smallerLimit,
            maxDim: attempt === 3 ? 640 : 480,
            originalBytesHint: originalBytes,
          }
        );
        reportStatus(
          formatPhotoCompressionNotice(originalBytes, compressedResult.compressedBytes)
        );
        uploadId = sanitizeStorageSegment(
          `${serviceNorm}_${partnerNorm}_${docKeyNorm}_${Date.now()}_r${attempt}`,
          `up_${Date.now()}`
        ).slice(0, 72);
      } else if (attempt > 1) {
        reportStatus(PHOTO_TOO_HEAVY_RETRY_MSG);
      }

      const rawBytes = new Uint8Array(await compressedResult.blob.arrayBuffer());
      const totalChunks = Math.max(1, Math.ceil(rawBytes.length / CHUNK_SIZE_BYTES));

      // Query server first on retry so already-received chunks are NOT re-uploaded (resume from exact stop point)
      const uploadedSet = new Set<number>();
      if (attempt > 1) {
        try {
          const statusRes = await fetchWithTimeout(
            `/api/uploads/status/${encodeURIComponent(uploadId)}`,
            { method: 'GET' },
            3500
          );
          if (statusRes.ok) {
            const statusData = (await statusRes.json()) as {
              ok?: boolean;
              complete?: boolean;
              url?: string;
              filePath?: string;
              uploadedChunks?: number[];
            };
            if (statusData.complete && statusData.url) {
              const resolvedUrl =
                typeof window !== 'undefined' && statusData.url.startsWith('/')
                  ? `${window.location.origin}${statusData.url}`
                  : statusData.url;
              reportProgress(100);
              return {
                ok: true,
                downloadUrl: resolvedUrl,
                storagePath: statusData.filePath || storagePath,
                originalBytes,
                compressedBytes: compressedResult.compressedBytes,
                sizeNotice: formatPhotoCompressionNotice(
                  originalBytes,
                  compressedResult.compressedBytes
                ),
              };
            }
            if (Array.isArray(statusData.uploadedChunks)) {
              for (const idx of statusData.uploadedChunks) {
                if (Number.isInteger(idx) && idx >= 0 && idx < totalChunks) {
                  uploadedSet.add(idx);
                }
              }
            }
          }
        } catch {
          // continue and upload missing chunks
        }
      }

      let chunkFailed = false;
      for (let idx = 0; idx < totalChunks; idx++) {
        if (uploadedSet.has(idx)) {
          const resumePct = 22 + Math.round((uploadedSet.size / totalChunks) * 72);
          reportProgress(resumePct);
          continue;
        }

        const start = idx * CHUNK_SIZE_BYTES;
        const end = Math.min(rawBytes.length, start + CHUNK_SIZE_BYTES);
        const chunkBase64 = uint8ArrayToBase64(rawBytes.subarray(start, end));

        try {
          const chunkRes = await fetchWithTimeout(
            '/api/uploads/chunk',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uploadId,
                chunkIndex: idx,
                totalChunks,
                fileName: docName,
                contentType: compressedResult.contentType,
                partnerId: partnerNorm,
                serviceId: serviceNorm,
                docKey: docKeyNorm,
                dataBase64: chunkBase64,
              }),
            },
            5000
          );

          if (!chunkRes.ok) {
            chunkFailed = true;
            lastError = PHOTO_TOO_HEAVY_RETRY_MSG;
            break;
          }
          const chunkJson = (await chunkRes.json()) as {
            ok?: boolean;
            complete?: boolean;
            url?: string;
            filePath?: string;
            uploadedChunks?: number[];
          };
          if (chunkJson.complete && chunkJson.url) {
            const resolvedUrl =
              typeof window !== 'undefined' && chunkJson.url.startsWith('/')
                ? `${window.location.origin}${chunkJson.url}`
                : chunkJson.url;
            reportProgress(100);
            return {
              ok: true,
              downloadUrl: resolvedUrl,
              storagePath: chunkJson.filePath || storagePath,
              originalBytes,
              compressedBytes: compressedResult.compressedBytes,
              sizeNotice: formatPhotoCompressionNotice(
                originalBytes,
                compressedResult.compressedBytes
              ),
            };
          }
          uploadedSet.add(idx);
          if (Array.isArray(chunkJson.uploadedChunks)) {
            for (const c of chunkJson.uploadedChunks) uploadedSet.add(c);
          }
          const chunkPct = 22 + Math.round((uploadedSet.size / totalChunks) * 72);
          reportProgress(Math.min(95, chunkPct));
        } catch {
          chunkFailed = true;
          lastError = PHOTO_TOO_HEAVY_RETRY_MSG;
          break;
        }
      }

      if (!chunkFailed) {
        try {
          const completeRes = await fetchWithTimeout(
            '/api/uploads/complete',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uploadId,
                totalChunks,
                fileName: docName,
                contentType: compressedResult.contentType,
                partnerId: partnerNorm,
                serviceId: serviceNorm,
                docKey: docKeyNorm,
              }),
            },
            5000
          );
          const completeJson = (await completeRes.json()) as {
            ok?: boolean;
            url?: string;
            filePath?: string;
          };
          if (completeRes.ok && completeJson.ok && completeJson.url) {
            const resolvedUrl =
              typeof window !== 'undefined' && completeJson.url.startsWith('/')
                ? `${window.location.origin}${completeJson.url}`
                : completeJson.url;
            reportProgress(100);
            mirrorUploadToFirebaseBackground({
              storagePath,
              blob: compressedResult.blob,
              contentType: compressedResult.contentType,
              partnerId: params.partnerId,
              serviceId: params.serviceId,
              docKey: params.docKey,
              label: params.label || docName,
            });
            return {
              ok: true,
              downloadUrl: resolvedUrl,
              storagePath: completeJson.filePath || storagePath,
              originalBytes,
              compressedBytes: compressedResult.compressedBytes,
              sizeNotice: formatPhotoCompressionNotice(
                originalBytes,
                compressedResult.compressedBytes
              ),
            };
          }
        } catch {
          lastError = PHOTO_TOO_HEAVY_RETRY_MSG;
        }
      }

      // Brief automatic pause before resuming from last chunk
      await new Promise((r) => window.setTimeout(r, 250 * attempt));
    }

    return {
      ok: false,
      timedOut: true,
      storagePath,
      error: lastError || PHOTO_TOO_HEAVY_RETRY_MSG,
      originalBytes,
      compressedBytes: compressedResult.compressedBytes,
      sizeNotice,
    };
  } catch {
    return {
      ok: false,
      timedOut: true,
      storagePath,
      error: PHOTO_TOO_HEAVY_RETRY_MSG,
    };
  }
}

export async function writePartnerDocumentRecordToFirestore(params: {
  partnerId: string;
  docKey: string;
  documentName: string;
  label: string;
  serviceId: string;
  storagePath: string;
  downloadUrl: string;
  status?: PartnerDocumentVerificationStatus;
  rejectReason?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !auth.currentUser) return false;
  if (!params.downloadUrl || params.downloadUrl.length > 2048 || params.downloadUrl.startsWith('data:')) {
    return false;
  }
  const rawPartnerId = (params.partnerId || '').trim();
  if (!rawPartnerId || rawPartnerId.startsWith('draft_')) {
    return false;
  }
  const uid = auth.currentUser.uid;
  const cleanPartnerId = sanitizeFirestoreKey(
    rawPartnerId.startsWith('part_') ? uid : rawPartnerId,
    uid
  );
  if (!cleanPartnerId || cleanPartnerId.startsWith('draft_')) {
    return false;
  }
  const cleanDocKey = sanitizeFirestoreKey(params.docKey, 'doc');
  const parentRef = doc(db, 'partners', cleanPartnerId);
  const docRef = doc(db, 'partners', cleanPartnerId, 'documents', cleanDocKey);
  try {
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) {
      // Never create subcollection entries without an existing parent partners/{id} doc
      return false;
    }
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        docKey: cleanDocKey,
        documentName: params.documentName.slice(0, 128),
        label: params.label.slice(0, 120),
        serviceId: normalizePartnerStorageService(params.serviceId),
        partnerId: cleanPartnerId,
        partnerUid: uid,
        storagePath: params.storagePath.slice(0, 300),
        downloadUrl: params.downloadUrl.slice(0, 2048),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        documentName: params.documentName.slice(0, 128),
        label: params.label.slice(0, 120),
        storagePath: params.storagePath.slice(0, 300),
        downloadUrl: params.downloadUrl.slice(0, 2048),
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncUserDocumentsMapToFirestore(params: {
  userId: string;
  role: 'customer' | 'partner' | 'driver' | 'admin';
  documents: Record<string, string>;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !auth.currentUser) return false;
  const uid = auth.currentUser.uid;
  const targetUid = sanitizeFirestoreKey(params.userId || uid, uid);
  if (targetUid !== uid && params.role !== 'admin') return false;

  const allowedKeys = new Set([
    'profile_photo',
    'emirates_id_front',
    'emirates_id_back',
    'passport_photo',
    'driving_license_or_visa',
    'live_selfie',
    'selfie_with_id',
    'driving_license_front',
    'driving_license_back',
  ]);
  const sanitizedDocs: Record<string, string> = {};
  for (const [key, val] of Object.entries(params.documents || {})) {
    const cleanKey = sanitizeFirestoreKey(key, '');
    if (!cleanKey || !allowedKeys.has(cleanKey)) continue;
    if (typeof val === 'string' && val.trim() && !val.startsWith('data:') && val.length <= 2048) {
      sanitizedDocs[cleanKey] = val.trim();
    }
  }
  if (Object.keys(sanitizedDocs).length === 0) return false;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        role: params.role === 'admin' ? 'customer' : params.role,
        documents: sanitizedDocs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prevDocs = (snap.data()?.documents as Record<string, string> | undefined) || {};
      await updateDoc(userRef, {
        documents: {
          ...prevDocs,
          ...sanitizedDocs,
        },
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Synchronously prepares document status metadata and storage paths using already-ready local
 * compressed assets so partner account creation completes in < 1 second without blocking on uploads.
 */
export function preparePartnerDocumentsLocalFast(params: {
  partnerId: string;
  serviceId: string;
  registrationProfile: PartnerRegistrationProfile;
  photoUrl?: string;
}): {
  updatedProfile: PartnerRegistrationProfile;
  records: PartnerDocumentPhotoRecord[];
} {
  const sid = normalizePartnerStorageService(params.serviceId);
  const defs = getServiceWiseDocumentDefinitions(sid, params.registrationProfile);
  let nextProfile: PartnerRegistrationProfile = { ...params.registrationProfile };
  const records: PartnerDocumentPhotoRecord[] = [];

  for (const def of defs) {
    const asset = def.getAsset(nextProfile, params.photoUrl);
    const existingUrl = (asset?.firebaseUrl || asset?.url || '').trim();
    const expectedPath =
      asset?.storagePath || buildPartnerStoragePath(params.partnerId, sid, def.documentName);

    if (!existingUrl || isDummyOrMissingPhotoUrl(existingUrl)) {
      records.push({
        docKey: def.docKey,
        documentName: def.documentName,
        label: def.label,
        serviceId: sid,
        partnerId: params.partnerId,
        storagePath: expectedPath,
        downloadUrl: '',
        firebaseLinked: false,
        status: nextProfile.documentStatuses?.[def.docKey]?.status || 'pending',
      });
      continue;
    }

    const firebaseLinked = Boolean(
      asset?.firebaseLinked || isServerOrRemoteUploadedUrl(existingUrl)
    );

    const updatedAsset: UploadedMediaAsset = {
      url: existingUrl,
      filePath: asset?.filePath || expectedPath,
      firebaseUrl: firebaseLinked ? asset?.firebaseUrl || existingUrl : asset?.firebaseUrl,
      storagePath: expectedPath,
      firebaseLinked,
    };
    if (def.setAsset) {
      nextProfile = def.setAsset(nextProfile, updatedAsset);
    }

    const existingDocState = nextProfile.documentStatuses?.[def.docKey];
    nextProfile = {
      ...nextProfile,
      documentStatuses: {
        ...(nextProfile.documentStatuses || {}),
        [def.docKey]: {
          ...(existingDocState || {}),
          status: existingDocState?.status || 'pending',
          downloadUrl: existingUrl,
          storagePath: expectedPath,
        },
      },
    };

    records.push({
      docKey: def.docKey,
      documentName: def.documentName,
      label: def.label,
      serviceId: sid,
      partnerId: params.partnerId,
      storagePath: expectedPath,
      downloadUrl: existingUrl,
      firebaseLinked,
      status: existingDocState?.status || 'pending',
      rejectReason: existingDocState?.rejectReason,
    });
  }

  return { updatedProfile: nextProfile, records };
}

export async function syncAllPartnerDocumentsToFirebaseAndServer(params: {
  partnerId: string;
  serviceId: string;
  registrationProfile: PartnerRegistrationProfile;
  photoUrl?: string;
}): Promise<{
  updatedProfile: PartnerRegistrationProfile;
  records: PartnerDocumentPhotoRecord[];
}> {
  const sid = normalizePartnerStorageService(params.serviceId);
  const defs = getServiceWiseDocumentDefinitions(sid, params.registrationProfile);
  let nextProfile: PartnerRegistrationProfile = { ...params.registrationProfile };
  const records: PartnerDocumentPhotoRecord[] = [];

  // Process slots in small parallel batches (max 3 concurrent) with 10s cap per photo
  // and SKIP any document already uploaded/linked to Firebase or HTTPS URL.
  const pendingIndices: number[] = [];
  const resolvedBySlot = new Array<PartnerDocumentPhotoRecord>(defs.length);

  defs.forEach((def, idx) => {
    const asset = def.getAsset(nextProfile, params.photoUrl);
    const existingUrl = (asset?.firebaseUrl || asset?.url || '').trim();
    const expectedPath = buildPartnerStoragePath(params.partnerId, sid, def.documentName);
    const existingDocState = nextProfile.documentStatuses?.[def.docKey];

    if (!existingUrl || isDummyOrMissingPhotoUrl(existingUrl)) {
      resolvedBySlot[idx] = {
        docKey: def.docKey,
        documentName: def.documentName,
        label: def.label,
        serviceId: sid,
        partnerId: params.partnerId,
        storagePath: expectedPath,
        downloadUrl: '',
        firebaseLinked: false,
        status: existingDocState?.status || 'pending',
      };
      return;
    }

    const alreadyUploadedHttps =
      Boolean(asset?.firebaseLinked) ||
      isServerOrRemoteUploadedUrl(existingUrl) ||
      isServerOrRemoteUploadedUrl(existingDocState?.downloadUrl);

    if (alreadyUploadedHttps) {
      const finalUrl =
        asset?.firebaseUrl ||
        (isServerOrRemoteUploadedUrl(existingUrl)
          ? existingUrl
          : existingDocState?.downloadUrl || existingUrl);
      const finalPath = asset?.storagePath || expectedPath;
      const updatedAsset: UploadedMediaAsset = {
        url: finalUrl,
        filePath: finalPath,
        firebaseUrl: finalUrl,
        storagePath: finalPath,
        firebaseLinked: true,
      };
      if (def.setAsset) {
        nextProfile = def.setAsset(nextProfile, updatedAsset);
      }
      nextProfile = {
        ...nextProfile,
        documentStatuses: {
          ...(nextProfile.documentStatuses || {}),
          [def.docKey]: {
            ...(existingDocState || {}),
            status: existingDocState?.status || 'pending',
            downloadUrl: finalUrl,
            storagePath: finalPath,
          },
        },
      };
      resolvedBySlot[idx] = {
        docKey: def.docKey,
        documentName: def.documentName,
        label: def.label,
        serviceId: sid,
        partnerId: params.partnerId,
        storagePath: finalPath,
        downloadUrl: finalUrl,
        firebaseLinked: true,
        status: existingDocState?.status || 'pending',
        rejectReason: existingDocState?.rejectReason,
      };
      return;
    }

    pendingIndices.push(idx);
  });

  const batchSize = 3;
  for (let i = 0; i < pendingIndices.length; i += batchSize) {
    const chunk = pendingIndices.slice(i, i + batchSize);
    await Promise.all(
      chunk.map(async (idx) => {
        const def = defs[idx];
        const asset = def.getAsset(nextProfile, params.photoUrl);
        const existingUrl = (asset?.firebaseUrl || asset?.url || '').trim();
        const expectedPath = buildPartnerStoragePath(params.partnerId, sid, def.documentName);
        const existingDocState = nextProfile.documentStatuses?.[def.docKey];

        let finalUrl = existingUrl;
        let finalPath = asset?.storagePath || expectedPath;
        let firebaseLinked = false;

        const uploadRes = await uploadPartnerDocumentPhotoToFirebase({
          partnerId: params.partnerId,
          serviceId: sid,
          docKey: def.docKey,
          documentName: def.documentName,
          label: def.label,
          source: existingUrl,
          timeoutMs: DEFAULT_UPLOAD_TIMEOUT_MS,
        });
        if (uploadRes.ok && uploadRes.downloadUrl) {
          finalUrl = uploadRes.downloadUrl;
          finalPath = uploadRes.storagePath;
          firebaseLinked = true;
        }

        const updatedAsset: UploadedMediaAsset = {
          url: finalUrl,
          filePath: finalPath,
          firebaseUrl: firebaseLinked ? finalUrl : asset?.firebaseUrl,
          storagePath: finalPath,
          firebaseLinked,
        };
        if (def.setAsset) {
          nextProfile = def.setAsset(nextProfile, updatedAsset);
        }

        nextProfile = {
          ...nextProfile,
          documentStatuses: {
            ...(nextProfile.documentStatuses || {}),
            [def.docKey]: {
              ...(existingDocState || {}),
              status: existingDocState?.status || 'pending',
              downloadUrl: finalUrl,
              storagePath: finalPath,
            },
          },
        };

        if (firebaseLinked && finalUrl.startsWith('https://')) {
          void writePartnerDocumentRecordToFirestore({
            partnerId: params.partnerId,
            docKey: def.docKey,
            documentName: def.documentName,
            label: def.label,
            serviceId: sid,
            storagePath: finalPath,
            downloadUrl: finalUrl,
            status: existingDocState?.status || 'pending',
            rejectReason: existingDocState?.rejectReason,
          });
        }

        resolvedBySlot[idx] = {
          docKey: def.docKey,
          documentName: def.documentName,
          label: def.label,
          serviceId: sid,
          partnerId: params.partnerId,
          storagePath: finalPath,
          downloadUrl: finalUrl,
          firebaseLinked,
          status: existingDocState?.status || 'pending',
          rejectReason: existingDocState?.rejectReason,
        };
      })
    );
  }

  for (const rec of resolvedBySlot) {
    if (rec) records.push(rec);
  }

  // Write Firestore metadata for any pre-linked docs too (non-blocking)
  for (const rec of records) {
    if (rec.firebaseLinked && rec.downloadUrl.startsWith('https://')) {
      void writePartnerDocumentRecordToFirestore({
        partnerId: params.partnerId,
        docKey: rec.docKey,
        documentName: rec.documentName,
        label: rec.label,
        serviceId: sid,
        storagePath: rec.storagePath,
        downloadUrl: rec.downloadUrl,
        status: rec.status,
        rejectReason: rec.rejectReason,
      });
    }
  }

  try {
    updatePartnerProfileAndDocs(params.partnerId, nextProfile);
  } catch {
    // non-fatal if account not yet in local list
  }

  if (typeof window !== 'undefined' && records.length > 0) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const postTimer = window.setTimeout(() => controller?.abort(), 6000);
    void fetch(`/api/partners/${encodeURIComponent(params.partnerId)}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceId: sid,
        documents: records,
        registrationProfile: nextProfile,
      }),
      ...(controller ? { signal: controller.signal } : {}),
    })
      .catch(() => {
        // non-fatal SQLite persistence fallback
      })
      .finally(() => window.clearTimeout(postTimer));
  }

  return { updatedProfile: nextProfile, records };
}

function withAsyncTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallbackValue: T
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve(fallbackValue);
            }
          }, timeoutMs)
        : setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve(fallbackValue);
            }
          }, timeoutMs);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallbackValue);
        }
      });
  });
}

const USER_DOC_KEY_ALIASES: Record<string, string> = {
  profilePhoto: 'profile_photo',
  idFrontPhoto: 'emirates_id_front',
  idBackPhoto: 'emirates_id_back',
  passportPhoto: 'passport_photo',
  drivingLicenseOrVisaPhoto: 'driving_license_or_visa',
  selfiePhoto: 'live_selfie',
  selfie_with_id: 'live_selfie',
};

export function resolvePartnerDocumentsLocalSync(params: {
  partnerId: string;
  serviceId: string;
  registrationProfile?: PartnerRegistrationProfile;
  providerDocuments?: LegacyProviderDocumentInput[];
  fallbackPhotoUrl?: string;
}): PartnerDocumentPhotoRecord[] {
  const sid = normalizePartnerStorageService(params.serviceId);
  const defs = getServiceWiseDocumentDefinitions(sid, params.registrationProfile);
  return defs.map((def) => {
    const localAsset = def.getAsset(params.registrationProfile, params.fallbackPhotoUrl);
    const localStatus = params.registrationProfile?.documentStatuses?.[def.docKey];
    const legacyFallback = resolveLegacyProviderDocFallback(def.docKey, params.providerDocuments);
    const expectedPath =
      localAsset?.storagePath ||
      legacyFallback?.filePath ||
      buildPartnerStoragePath(params.partnerId, sid, def.documentName);

    let url = normalizeDocPhotoUrl(
      localAsset?.firebaseUrl ||
        localAsset?.url ||
        localStatus?.downloadUrl ||
        legacyFallback?.url ||
        '',
      sid
    );

    const firebaseLinked = Boolean(
      localAsset?.firebaseLinked || url.startsWith('https://firebasestorage.googleapis.com/')
    );

    let isFallbackPreview = false;
    if (!url || isDummyOrMissingPhotoUrl(url)) {
      const partnerAvatarFallback = normalizeDocPhotoUrl(params.fallbackPhotoUrl, sid);
      url =
        partnerAvatarFallback && !isDummyOrMissingPhotoUrl(partnerAvatarFallback)
          ? partnerAvatarFallback
          : getServiceDefaultFallbackPhoto(sid, def.docKey);
      isFallbackPreview = true;
    }

    return {
      docKey: def.docKey,
      documentName: def.documentName,
      label: def.label,
      serviceId: sid,
      partnerId: params.partnerId,
      storagePath: expectedPath,
      downloadUrl: url,
      firebaseLinked,
      isFallbackPreview,
      status: localStatus?.status || legacyFallback?.status || 'pending',
      rejectReason: localStatus?.rejectReason || legacyFallback?.rejectReason,
      reviewedAt: localStatus?.reviewedAt,
    };
  });
}

export async function fetchPartnerDocumentsSynced(params: {
  partnerId: string;
  serviceId: string;
  registrationProfile?: PartnerRegistrationProfile;
  providerDocuments?: LegacyProviderDocumentInput[];
  fallbackPhotoUrl?: string;
  onRegistrationProfileHydrated?: (rp: PartnerRegistrationProfile) => void;
}): Promise<PartnerDocumentPhotoRecord[]> {
  try {
    const sid = normalizePartnerStorageService(params.serviceId);
    const cleanPartnerId = sanitizeFirestoreKey(params.partnerId, 'partner');
    let effectiveProfile = params.registrationProfile;
    let effectiveFallbackPhoto = params.fallbackPhotoUrl;

    const remoteByDocKey = new Map<string, Partial<PartnerDocumentPhotoRecord>>();

    // 1. Server SQLite documents (fast & bounded to 3.5s so Admin never hangs in Loading)
    if (typeof window !== 'undefined') {
      const endpoint =
        sid === 'customer'
          ? `/api/users/${encodeURIComponent(params.partnerId)}/documents`
          : `/api/partners/${encodeURIComponent(params.partnerId)}/documents`;
      try {
        const res = await fetchWithTimeout(endpoint, { method: 'GET' }, 3500);
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            documents?: PartnerDocumentPhotoRecord[];
            registrationProfile?: PartnerRegistrationProfile;
            fallbackPhotoUrl?: string;
          };
          if (data.registrationProfile && typeof data.registrationProfile === 'object') {
            effectiveProfile = effectiveProfile
              ? {
                  ...effectiveProfile,
                  ...data.registrationProfile,
                  documentStatuses: {
                    ...(effectiveProfile.documentStatuses || {}),
                    ...(data.registrationProfile.documentStatuses || {}),
                  },
                }
              : data.registrationProfile;
            try {
              params.onRegistrationProfileHydrated?.(effectiveProfile);
            } catch {
              // non-fatal callback error
            }
          }
          if (data.fallbackPhotoUrl && !effectiveFallbackPhoto) {
            effectiveFallbackPhoto = data.fallbackPhotoUrl;
          }
          if (Array.isArray(data.documents)) {
            data.documents.forEach((item) => {
              if (item?.docKey) {
                remoteByDocKey.set(item.docKey, item);
              }
            });
          }
        }
      } catch {
        // continue to Firebase
      }
    }

    const defs = getServiceWiseDocumentDefinitions(sid, effectiveProfile);

    // 2. Firestore users/{uid}.documents AND partners/{partnerId}/documents (strict 3s cap)
    if (auth.currentUser) {
      try {
        const userDocSnap = await withAsyncTimeout(
          getDoc(doc(db, 'users', cleanPartnerId)),
          3000,
          null
        );
        if (userDocSnap && userDocSnap.exists()) {
          const userData = userDocSnap.data() as Record<string, unknown>;
          const userPhoto = typeof userData?.photoUrl === 'string' ? userData.photoUrl.trim() : '';
          if (userPhoto && !effectiveFallbackPhoto) {
            effectiveFallbackPhoto = userPhoto;
          }
          const userDocsMap = userData?.documents as Record<string, unknown> | undefined;
          if (userDocsMap && typeof userDocsMap === 'object') {
            Object.entries(userDocsMap).forEach(([rawKey, val]) => {
              const k = USER_DOC_KEY_ALIASES[rawKey] || rawKey;
              if (typeof val === 'string' && val.trim() && !isDummyOrMissingPhotoUrl(val)) {
                const prev = remoteByDocKey.get(k);
                if (!prev?.downloadUrl) {
                  remoteByDocKey.set(k, {
                    ...(prev || {}),
                    docKey: k,
                    documentName: prev?.documentName || `${k}.jpg`,
                    label: prev?.label || k,
                    serviceId: sid,
                    partnerId: params.partnerId,
                    storagePath: prev?.storagePath || buildPartnerStoragePath(params.partnerId, sid, `${k}.jpg`),
                    downloadUrl: val.trim(),
                    firebaseLinked: val.trim().startsWith('https://'),
                    status: prev?.status || 'pending',
                  });
                }
              }
            });
          }
        }
      } catch {
        // ignore user doc lookup failure when not signed into Firebase as owner/admin
      }

      if (sid !== 'customer') {
        try {
          const colRef = collection(db, 'partners', cleanPartnerId, 'documents');
          const snap = await withAsyncTimeout(getDocs(colRef), 3000, null);
          snap?.forEach((docSnap) => {
            const d = docSnap.data() as Record<string, unknown>;
            const key = typeof d.docKey === 'string' ? d.docKey : docSnap.id;
            const prev = remoteByDocKey.get(key);
            const remoteUrl = typeof d.downloadUrl === 'string' ? d.downloadUrl : '';
            remoteByDocKey.set(key, {
              ...(prev || {}),
              docKey: key,
              documentName: typeof d.documentName === 'string' ? d.documentName : `${key}.jpg`,
              label: typeof d.label === 'string' ? d.label : key,
              serviceId: typeof d.serviceId === 'string' ? d.serviceId : sid,
              partnerId: params.partnerId,
              storagePath: typeof d.storagePath === 'string' ? d.storagePath : buildPartnerStoragePath(params.partnerId, sid, `${key}.jpg`),
              downloadUrl: remoteUrl || prev?.downloadUrl || '',
              firebaseLinked:
                (typeof remoteUrl === 'string' && remoteUrl.startsWith('https://')) ||
                Boolean(prev?.firebaseLinked),
              status:
                d.status === 'approved' || d.status === 'rejected'
                  ? d.status
                  : prev?.status || 'pending',
              rejectReason: typeof d.rejectReason === 'string' ? d.rejectReason : prev?.rejectReason,
              reviewedAt: typeof d.reviewedAt === 'string' ? d.reviewedAt : prev?.reviewedAt,
            });
          });
        } catch {
          // Firestore permissions or unauthenticated admin session handled gracefully via Server
        }
      }
    }

    const canProbeStorage = Boolean(
      auth.currentUser && storage?.app?.options?.storageBucket
    );

    // 3. Fast bounded Storage probe (1.8s max) only if signed into Firebase Storage & URL missing
    const resolved: PartnerDocumentPhotoRecord[] = await Promise.all(
      defs.map(async (def) => {
        const remote = remoteByDocKey.get(def.docKey);
        const localAsset = def.getAsset(effectiveProfile, effectiveFallbackPhoto);
        const localStatus = effectiveProfile?.documentStatuses?.[def.docKey];
        const legacyFallback = resolveLegacyProviderDocFallback(def.docKey, params.providerDocuments);
        const expectedPath =
          remote?.storagePath ||
          localAsset?.storagePath ||
          legacyFallback?.filePath ||
          buildPartnerStoragePath(params.partnerId, sid, def.documentName);

        let url = normalizeDocPhotoUrl(
          remote?.downloadUrl ||
            localAsset?.firebaseUrl ||
            localAsset?.url ||
            localStatus?.downloadUrl ||
            legacyFallback?.url ||
            '',
          sid
        );

        let firebaseLinked = Boolean(
          remote?.firebaseLinked ||
            localAsset?.firebaseLinked ||
            url.startsWith('https://firebasestorage.googleapis.com/')
        );

        if ((!url || isDummyOrMissingPhotoUrl(url)) && canProbeStorage) {
          const directUrl = await withAsyncTimeout(
            getDownloadURL(ref(storage, expectedPath)).catch(() => ''),
            1800,
            ''
          );
          if (directUrl && !isDummyOrMissingPhotoUrl(directUrl)) {
            url = normalizeDocPhotoUrl(directUrl, sid);
            firebaseLinked = true;
          }
        }

        let isFallbackPreview = false;
        if (!url || isDummyOrMissingPhotoUrl(url)) {
          const partnerAvatarFallback = normalizeDocPhotoUrl(effectiveFallbackPhoto, sid);
          url =
            partnerAvatarFallback && !isDummyOrMissingPhotoUrl(partnerAvatarFallback)
              ? partnerAvatarFallback
              : getServiceDefaultFallbackPhoto(sid, def.docKey);
          isFallbackPreview = true;
        }

        return {
          docKey: def.docKey,
          documentName: remote?.documentName || def.documentName,
          label: def.label,
          serviceId: sid,
          partnerId: params.partnerId,
          storagePath: expectedPath,
          downloadUrl: url,
          firebaseLinked,
          isFallbackPreview,
          status: remote?.status || localStatus?.status || legacyFallback?.status || 'pending',
          rejectReason: remote?.rejectReason || localStatus?.rejectReason || legacyFallback?.rejectReason,
          reviewedAt: remote?.reviewedAt || localStatus?.reviewedAt,
        };
      })
    );

    return resolved;
  } catch {
    return resolvePartnerDocumentsLocalSync(params);
  }
}

export function subscribePartnerDocumentsFirestore(
  partnerId: string,
  onUpdate: (docsByKey: Record<string, Partial<PartnerDocumentPhotoRecord>>) => void
): () => void {
  if (!auth.currentUser || !partnerId) return () => {};
  const cleanPartnerId = sanitizeFirestoreKey(partnerId, 'partner');
  try {
    const colRef = collection(db, 'partners', cleanPartnerId, 'documents');
    return onSnapshot(
      colRef,
      (snap) => {
        const next: Record<string, Partial<PartnerDocumentPhotoRecord>> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const key = typeof d.docKey === 'string' ? d.docKey : docSnap.id;
          next[key] = {
            docKey: key,
            downloadUrl: typeof d.downloadUrl === 'string' ? d.downloadUrl : undefined,
            storagePath: typeof d.storagePath === 'string' ? d.storagePath : undefined,
            status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
            rejectReason: typeof d.rejectReason === 'string' ? d.rejectReason : undefined,
            reviewedAt: typeof d.reviewedAt === 'string' ? d.reviewedAt : undefined,
            firebaseLinked: typeof d.downloadUrl === 'string' && d.downloadUrl.startsWith('https://'),
          };
        });
        onUpdate(next);
      },
      () => {
        // ignore listener errors when Admin uses local PIN session
      }
    );
  } catch {
    return () => {};
  }
}

export async function savePartnerDocumentDecision(params: {
  partnerId: string;
  docKey: string;
  status: PartnerDocumentVerificationStatus;
  rejectReason?: string;
  downloadUrl?: string;
  storagePath?: string;
  serviceId?: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const isCustomer = normalizePartnerStorageService(params.serviceId) === 'customer';
  if (!isCustomer) {
    updatePartnerDocumentStatusInLocalStorage(
      params.partnerId,
      params.docKey,
      params.status,
      params.rejectReason,
      {
        downloadUrl: params.downloadUrl,
        storagePath: params.storagePath,
      }
    );
  }

  const cleanPartnerId = sanitizeFirestoreKey(params.partnerId, 'partner');
  const cleanDocKey = sanitizeFirestoreKey(params.docKey, 'doc');
  if (auth.currentUser && !isCustomer) {
    try {
      const docRef = doc(db, 'partners', cleanPartnerId, 'documents', cleanDocKey);
      await updateDoc(docRef, {
        status: params.status,
        rejectReason: params.status === 'rejected' ? (params.rejectReason || 'Rejected by Admin').slice(0, 200) : '',
        reviewedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // non-fatal when Firestore admin auth isn't active
    }
  }

  if (typeof window !== 'undefined') {
    const decisionEndpoint = isCustomer
      ? `/api/users/${encodeURIComponent(params.partnerId)}/documents/${encodeURIComponent(params.docKey)}/decision`
      : `/api/partners/${encodeURIComponent(params.partnerId)}/documents/${encodeURIComponent(params.docKey)}/decision`;
    void fetch(decisionEndpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: params.status,
        rejectReason: params.rejectReason || '',
        downloadUrl: params.downloadUrl || '',
        storagePath: params.storagePath || '',
      }),
    }).catch(() => {
      // non-fatal server sync
    });
  }
}
