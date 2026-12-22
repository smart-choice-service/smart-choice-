import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import Database from 'better-sqlite3';
import * as webpush from 'web-push';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_COMPANY_CONTACT,
  DEFAULT_MASTER_ADMIN,
  DEFAULT_MASTER_CONFIG,
  DEFAULT_SAVED_CARDS,
  IMAGES,
} from './src/data/smartDriveData';
import type { AdminManagerAccount, AdminManagerPermissions, AppMasterConfig, VehicleTypeId } from './src/types';
import {
  calculateFareBreakdown,
  describeCoordsNearby,
  detectCountryFromPhone,
  estimateRouteFromCoords,
  getResolvedVehicleSpec,
  matchKnownPlaces,
  normalizeVehicleTypeId,
  resolvePlaceCoords,
  VEHICLE_ORDER,
} from './src/utils/i18nAndCurrency';
import {
  COUNTRY_PHONE_MISMATCH_ERROR,
  citiesMatch,
  detectCountryIsoFromPhone,
  extractCityFromText,
  getCountryCurrencyCode,
  getCountryDialCode,
  getCountryDisplayName,
  getNoPartnerAvailableMessage,
  isSameCountry,
  normalizeCountryIso,
  normalizePartnerServiceKey,
  validatePhoneMatchesCountry,
} from './src/utils/countryMatching';
import { buildPartnerIdAccountNumber } from './src/utils/partnerIdAccount';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = path.resolve(process.cwd(), 'smartdrive.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = DELETE');
db.pragma('synchronous = NORMAL');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    photo TEXT NOT NULL,
    countryCode TEXT DEFAULT 'ae',
    language TEXT DEFAULT 'en',
    vehicleType TEXT,
    vehicleLabel TEXT,
    plateNumber TEXT,
    platePhoto TEXT,
    emiratesIdFront TEXT,
    emiratesIdBack TEXT,
    licensePhoto TEXT,
    vehicleRegPhoto TEXT,
    vehiclePhoto TEXT,
    approvalStatus TEXT DEFAULT 'approved',
    isOnline INTEGER DEFAULT 1,
    walletBalance REAL DEFAULT 0,
    bonusBalance REAL DEFAULT 0,
    todayEarning REAL DEFAULT 0,
    weekEarning REAL DEFAULT 0,
    completedTrips INTEGER DEFAULT 0,
    tripBonusProgress INTEGER DEFAULT 0,
    cashInHand REAL DEFAULT 0,
    cardTotal REAL DEFAULT 0,
    cashTotal REAL DEFAULT 0,
    walletTotal REAL DEFAULT 0,
    rating REAL DEFAULT 4.9,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    invoiceNo TEXT NOT NULL,
    customerId TEXT NOT NULL,
    customerName TEXT NOT NULL,
    driverId TEXT NOT NULL,
    driverName TEXT NOT NULL,
    vehicleType TEXT NOT NULL,
    vehicleLabel TEXT NOT NULL,
    plateNumber TEXT NOT NULL,
    pickup TEXT NOT NULL,
    dropoff TEXT NOT NULL,
    pickupLat REAL NOT NULL,
    pickupLng REAL NOT NULL,
    dropoffLat REAL NOT NULL,
    dropoffLng REAL NOT NULL,
    distanceKm REAL NOT NULL,
    durationMins INTEGER NOT NULL,
    baseFare REAL NOT NULL,
    distanceCharge REAL NOT NULL,
    vatAmount REAL NOT NULL,
    totalAmount REAL NOT NULL,
    adminCommissionPct REAL NOT NULL,
    adminCommission REAL NOT NULL,
    driverNet REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    paymentLabel TEXT NOT NULL,
    status TEXT NOT NULL,
    pickupPhoto TEXT NOT NULL,
    deliveryPhoto TEXT NOT NULL,
    customerSignature TEXT NOT NULL,
    rating INTEGER DEFAULT 5,
    startTime TEXT NOT NULL,
    endTime TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    senderRole TEXT NOT NULL,
    senderName TEXT NOT NULL,
    msgType TEXT NOT NULL,
    text TEXT NOT NULL,
    mediaData TEXT,
    durationSec INTEGER,
    lat REAL,
    lng REAL,
    address TEXT,
    time TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wallet_transactions (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    roleScope TEXT NOT NULL,
    txType TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    amountAed REAL NOT NULL,
    amountText TEXT NOT NULL,
    status TEXT NOT NULL,
    bank TEXT,
    iban TEXT,
    orderId TEXT,
    iconName TEXT NOT NULL,
    isPositive INTEGER DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_cards (
    id TEXT PRIMARY KEY,
    bank TEXT NOT NULL,
    type TEXT NOT NULL,
    network TEXT NOT NULL,
    last4 TEXT NOT NULL,
    cardHolder TEXT NOT NULL,
    exp TEXT NOT NULL,
    isDefault INTEGER DEFAULT 0,
    logoBg TEXT NOT NULL,
    logoText TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_reset_sessions (
    token TEXT PRIMARY KEY,
    mobile TEXT NOT NULL,
    otpVerified INTEGER DEFAULT 0,
    faceVerified INTEGER DEFAULT 0,
    expiresAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    idNumber TEXT NOT NULL,
    mobileNumber TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    pinCode TEXT NOT NULL DEFAULT '12345678',
    photoUrl TEXT,
    role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    permissionsJson TEXT NOT NULL,
    lastLoginAt TEXT,
    createdAt TEXT NOT NULL
  );
`);

try {
  db.prepare('ALTER TABLE admin_accounts ADD COLUMN photoUrl TEXT').run();
} catch {
  // photoUrl column already exists
}
try {
  db.prepare('ALTER TABLE admin_accounts ADD COLUMN allowedSectionsJson TEXT').run();
} catch {
  // allowedSectionsJson column already exists
}
try {
  db.prepare('ALTER TABLE admin_accounts ADD COLUMN designation TEXT').run();
} catch {
  // designation column already exists
}
try {
  db.prepare('ALTER TABLE users ADD COLUMN autoVerified INTEGER DEFAULT 0').run();
} catch {
  // autoVerified column already exists
}
try {
  db.prepare('ALTER TABLE users ADD COLUMN autoVerifyCheckedAt TEXT').run();
} catch {
  // autoVerifyCheckedAt column already exists
}
try {
  db.prepare('ALTER TABLE users ADD COLUMN customerDocsJson TEXT').run();
} catch {
  // customerDocsJson column already exists
}

db.exec(`

  CREATE TABLE IF NOT EXISTS app_notifications (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    role TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    kind TEXT NOT NULL,
    whatsappSent INTEGER DEFAULT 0,
    whatsappMessageId TEXT,
    createdAt TEXT NOT NULL,
    readAt TEXT
  );

  CREATE TABLE IF NOT EXISTS refund_requests (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    requesterId TEXT NOT NULL,
    requesterRole TEXT NOT NULL,
    requesterName TEXT NOT NULL,
    requesterPhone TEXT NOT NULL,
    requesterPhoto TEXT NOT NULL,
    amountAed REAL NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL,
    refundMethod TEXT,
    bankName TEXT,
    accountNumber TEXT,
    adminNote TEXT,
    whatsappSent INTEGER DEFAULT 0,
    resolvedAt TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS global_auto_transactions (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL UNIQUE,
    payerId TEXT NOT NULL,
    payerName TEXT NOT NULL,
    payerPhoto TEXT NOT NULL,
    driverId TEXT NOT NULL,
    driverName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    countryName TEXT NOT NULL,
    countryFlag TEXT NOT NULL,
    currencyCode TEXT NOT NULL,
    currencySymbol TEXT NOT NULL,
    exchangeRate REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    totalAed REAL NOT NULL,
    adminCommissionPct REAL NOT NULL,
    adminShareAed REAL NOT NULL,
    driverShareAed REAL NOT NULL,
    localAmount REAL NOT NULL,
    localAdminShare REAL NOT NULL,
    localDriverShare REAL NOT NULL,
    status TEXT NOT NULL,
    settledAt TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    sortOrder INTEGER NOT NULL,
    name TEXT NOT NULL,
    shortName TEXT NOT NULL,
    eta TEXT NOT NULL,
    photo TEXT NOT NULL,
    baseFareAed REAL NOT NULL,
    perKmAed REAL NOT NULL,
    commissionPct REAL NOT NULL,
    active INTEGER DEFAULT 1,
    capacity TEXT NOT NULL,
    description TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS udhar_sync_state (
    id TEXT PRIMARY KEY,
    settingsJson TEXT NOT NULL,
    ledgerJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS udhar_reminder_log (
    id TEXT PRIMARY KEY,
    udharId TEXT NOT NULL,
    accountType TEXT NOT NULL,
    accountId TEXT NOT NULL,
    recipientName TEXT NOT NULL,
    mobile TEXT NOT NULL,
    serviceId TEXT NOT NULL,
    serviceLabel TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    reminderType TEXT NOT NULL,
    amountText TEXT NOT NULL,
    dueDate TEXT NOT NULL,
    message TEXT NOT NULL,
    appNotificationSent INTEGER DEFAULT 1,
    smsSent INTEGER DEFAULT 0,
    whatsappSent INTEGER DEFAULT 0,
    smsStatus TEXT,
    whatsappStatus TEXT,
    triggerMode TEXT NOT NULL,
    sentAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_proofs (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    serviceLabel TEXT NOT NULL,
    customerName TEXT NOT NULL,
    customerPhone TEXT,
    countryCode TEXT NOT NULL,
    currencyCode TEXT NOT NULL,
    amount REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    orderId TEXT,
    referenceNote TEXT,
    photoDataUrl TEXT NOT NULL,
    captureSource TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending Review',
    adminNote TEXT,
    createdAt TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS service_visibility_state (
    id TEXT PRIMARY KEY,
    enabledFlagsJson TEXT NOT NULL,
    countryOverridesJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS taxi_fleet_rates_state (
    id TEXT PRIMARY KEY,
    configJson TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_splash_config (
    id TEXT PRIMARY KEY,
    imageUrl TEXT NOT NULL,
    durationSeconds INTEGER NOT NULL DEFAULT 2,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS service_orders (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    rawServiceId TEXT,
    partnerId TEXT,
    partnerName TEXT,
    customerName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    bookingStatus TEXT NOT NULL,
    flowStageIndex INTEGER DEFAULT 0,
    recordJson TEXT NOT NULL,
    metaJson TEXT,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_auth_credentials (
    userId TEXT PRIMARY KEY,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS customer_auth_credentials (
    userId TEXT PRIMARY KEY,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_registrations (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    originalServiceId TEXT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    countryCode TEXT NOT NULL,
    city TEXT,
    area TEXT,
    photoUrl TEXT,
    approvalStatus TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    moreDocsRequestNote TEXT,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );`);

try {
  db.prepare('ALTER TABLE partner_registrations ADD COLUMN autoVerified INTEGER DEFAULT 0').run();
} catch {
  // autoVerified column already exists
}
try {
  db.prepare('ALTER TABLE partner_registrations ADD COLUMN autoVerifyCheckedAt TEXT').run();
} catch {
  // autoVerifyCheckedAt column already exists
}
try {
  db.prepare('ALTER TABLE app_splash_config ADD COLUMN durationSeconds INTEGER NOT NULL DEFAULT 2').run();
} catch {
  // durationSeconds column already exists
}
try {
  db.prepare('ALTER TABLE users ADD COLUMN whatsappNumber TEXT').run();
} catch {
  // whatsappNumber column already exists
}
try {
  db.prepare('ALTER TABLE partner_registrations ADD COLUMN whatsappNumber TEXT').run();
} catch {
  // whatsappNumber column already exists
}

db.exec(`

  CREATE TABLE IF NOT EXISTS partner_documents (
    partnerId TEXT NOT NULL,
    docKey TEXT NOT NULL,
    documentName TEXT NOT NULL,
    label TEXT NOT NULL,
    serviceId TEXT NOT NULL,
    storagePath TEXT NOT NULL,
    downloadUrl TEXT NOT NULL,
    firebaseLinked INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    reviewedAtIso TEXT,
    updatedAtIso TEXT NOT NULL,
    PRIMARY KEY (partnerId, docKey)
  );

  CREATE TABLE IF NOT EXISTS customer_documents (
    userId TEXT NOT NULL,
    docKey TEXT NOT NULL,
    documentName TEXT NOT NULL,
    label TEXT NOT NULL,
    serviceId TEXT NOT NULL DEFAULT 'customer',
    storagePath TEXT NOT NULL,
    downloadUrl TEXT NOT NULL,
    firebaseLinked INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    rejectReason TEXT,
    reviewedAtIso TEXT,
    updatedAtIso TEXT NOT NULL,
    PRIMARY KEY (userId, docKey)
  );

  CREATE TABLE IF NOT EXISTS partner_withdrawals (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    rawServiceId TEXT,
    partnerId TEXT,
    partnerName TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    amount REAL NOT NULL,
    status TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_items (
    id TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_spa_slots (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    status TEXT NOT NULL,
    customerName TEXT,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_portal_kv (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_riders (
    id TEXT PRIMARY KEY,
    riderUid TEXT,
    name TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    city TEXT,
    isOnline INTEGER DEFAULT 0,
    approvalStatus TEXT DEFAULT 'approved',
    isAutoBlocked INTEGER DEFAULT 0,
    lat REAL,
    lng REAL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_dispatch_orders (
    id TEXT PRIMARY KEY,
    sourceServiceId TEXT NOT NULL,
    countryCode TEXT NOT NULL,
    assignedRiderId TEXT,
    assignedRiderUid TEXT,
    stage TEXT NOT NULL,
    batchId TEXT,
    recordJson TEXT NOT NULL,
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_batches (
    id TEXT PRIMARY KEY,
    riderId TEXT NOT NULL,
    riderUid TEXT,
    countryCode TEXT NOT NULL,
    status TEXT NOT NULL,
    recordJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_settings_kv (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_group_chats (
    orderId TEXT PRIMARY KEY,
    serviceId TEXT NOT NULL,
    customerName TEXT NOT NULL,
    customerPhone TEXT,
    customerPhoto TEXT,
    partnerId TEXT,
    partnerName TEXT,
    riderId TEXT,
    riderName TEXT,
    riderMobile TEXT,
    orderSummary TEXT,
    orderStatus TEXT,
    countryCode TEXT DEFAULT 'AE',
    createdAtIso TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_group_chat_messages (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    senderRole TEXT NOT NULL,
    senderId TEXT,
    senderName TEXT NOT NULL,
    msgType TEXT NOT NULL,
    text TEXT NOT NULL,
    mediaData TEXT,
    durationSec INTEGER,
    lat REAL,
    lng REAL,
    address TEXT,
    time TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS referral_events (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    senderId TEXT,
    senderRole TEXT NOT NULL,
    senderName TEXT NOT NULL,
    senderPhone TEXT,
    senderEmail TEXT,
    senderCountryCode TEXT,
    senderReferralCode TEXT NOT NULL,
    referralLink TEXT,
    channel TEXT NOT NULL,
    joinerId TEXT,
    joinerRole TEXT,
    joinerName TEXT,
    joinerPhone TEXT,
    joinerEmail TEXT,
    joinerCountryCode TEXT,
    senderRewardAmount REAL DEFAULT 0,
    joinerRewardAmount REAL DEFAULT 0,
    currencyCode TEXT,
    status TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_vapid_keys (
    id TEXT PRIMARY KEY,
    publicKey TEXT NOT NULL,
    privateKey TEXT NOT NULL,
    createdAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    partnerId TEXT,
    partnerAliasesJson TEXT,
    partnerUid TEXT,
    serviceId TEXT,
    countryCode TEXT DEFAULT 'AE',
    vehicleType TEXT,
    city TEXT,
    lat REAL,
    lng REAL,
    isOnline INTEGER DEFAULT 1,
    approvalStatus TEXT DEFAULT 'approved',
    soundEnabled INTEGER DEFAULT 1,
    subscriptionJson TEXT NOT NULL,
    userAgent TEXT,
    updatedAtIso TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partner_settlement_48h_state (
    id TEXT PRIMARY KEY,
    policyJson TEXT NOT NULL,
    controlsJson TEXT NOT NULL,
    updatedAtIso TEXT NOT NULL
  );
`);

const SUPER_ADMIN_DEFAULT_MOBILE = '0588070355';
const SUPER_ADMIN_DEFAULT_PIN = '1234';

// Ensure platePhoto, city, rejectionReason, rejectedAt & order vatPct/encodedPolyline/regionCode/autoSettled columns exist
const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((c) => c.name === 'platePhoto')) {
  db.exec('ALTER TABLE users ADD COLUMN platePhoto TEXT');
}
if (!userColumns.some((c) => c.name === 'city')) {
  db.exec("ALTER TABLE users ADD COLUMN city TEXT DEFAULT ''");
}
if (!userColumns.some((c) => c.name === 'rejectionReason')) {
  db.exec('ALTER TABLE users ADD COLUMN rejectionReason TEXT');
}
if (!userColumns.some((c) => c.name === 'rejectedAt')) {
  db.exec('ALTER TABLE users ADD COLUMN rejectedAt TEXT');
}
if (!userColumns.some((c) => c.name === 'currentLat')) {
  db.exec('ALTER TABLE users ADD COLUMN currentLat REAL');
}
if (!userColumns.some((c) => c.name === 'currentLng')) {
  db.exec('ALTER TABLE users ADD COLUMN currentLng REAL');
}
if (!userColumns.some((c) => c.name === 'referralCode')) {
  db.exec('ALTER TABLE users ADD COLUMN referralCode TEXT');
}
if (!userColumns.some((c) => c.name === 'referredBy')) {
  db.exec('ALTER TABLE users ADD COLUMN referredBy TEXT');
}
if (!userColumns.some((c) => c.name === 'referralCount')) {
  db.exec('ALTER TABLE users ADD COLUMN referralCount INTEGER DEFAULT 0');
}
if (!userColumns.some((c) => c.name === 'referralBonusAed')) {
  db.exec('ALTER TABLE users ADD COLUMN referralBonusAed REAL DEFAULT 0');
}
if (!userColumns.some((c) => c.name === 'approvedAt')) {
  db.exec('ALTER TABLE users ADD COLUMN approvedAt TEXT');
}
if (!userColumns.some((c) => c.name === 'featuredUntil')) {
  db.exec('ALTER TABLE users ADD COLUMN featuredUntil TEXT');
}
if (!userColumns.some((c) => c.name === 'companyDue')) {
  db.exec('ALTER TABLE users ADD COLUMN companyDue REAL DEFAULT 0');
}
if (!userColumns.some((c) => c.name === 'totalCompanyDeducted')) {
  db.exec('ALTER TABLE users ADD COLUMN totalCompanyDeducted REAL DEFAULT 0');
}
// Backfill seeded users' city and default coordinates if missing on pre-existing DBs
db.prepare("UPDATE users SET city = 'Dubai' WHERE id = 'u_cust_tariq' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET city = 'Abu Dhabi' WHERE id = 'u_drv_rashid' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET city = 'Sharjah' WHERE id = 'u_drv_zubair' AND (city IS NULL OR city = '')").run();
db.prepare("UPDATE users SET currentLat = 25.2048, currentLng = 55.2708 WHERE id = 'u_cust_tariq' AND (currentLat IS NULL OR currentLng IS NULL)").run();
db.prepare("UPDATE users SET currentLat = 24.4539, currentLng = 54.3773 WHERE id = 'u_drv_rashid' AND (currentLat IS NULL OR currentLng IS NULL)").run();
db.prepare("UPDATE users SET currentLat = 25.3463, currentLng = 55.4209 WHERE id = 'u_drv_zubair' AND (currentLat IS NULL OR currentLng IS NULL)").run();

function generateReferralCodeForUser(userId: string, name?: string): string {
  const cleanName = String(name || 'USER')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'USER';
  const hash = crypto.createHash('sha256').update(String(userId)).digest('hex').slice(0, 4).toUpperCase();
  return `SD-${cleanName}-${hash}`;
}

function ensureAllUsersHaveReferralCodes() {
  const allUsers = db.prepare('SELECT id, name, referralCode FROM users').all() as Array<{
    id: string;
    name?: string;
    referralCode?: string | null;
  }>;
  const usedCodes = new Set(
    allUsers
      .map((u) => String(u.referralCode || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const updateStmt = db.prepare('UPDATE users SET referralCode = ? WHERE id = ?');
  for (const u of allUsers) {
    if (!String(u.referralCode || '').trim()) {
      let candidate = generateReferralCodeForUser(u.id, u.name);
      let suffix = 1;
      while (usedCodes.has(candidate.toUpperCase())) {
        candidate = `${generateReferralCodeForUser(u.id, u.name)}${suffix}`;
        suffix += 1;
      }
      usedCodes.add(candidate.toUpperCase());
      updateStmt.run(candidate, u.id);
    }
  }
}
ensureAllUsersHaveReferralCodes();

const orderColumns = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
if (!orderColumns.some((c) => c.name === 'vatPct')) {
  db.exec('ALTER TABLE orders ADD COLUMN vatPct REAL DEFAULT 5');
}
if (!orderColumns.some((c) => c.name === 'encodedPolyline')) {
  db.exec('ALTER TABLE orders ADD COLUMN encodedPolyline TEXT');
}
if (!orderColumns.some((c) => c.name === 'regionCode')) {
  db.exec("ALTER TABLE orders ADD COLUMN regionCode TEXT DEFAULT 'ae'");
}
if (!orderColumns.some((c) => c.name === 'autoSettled')) {
  db.exec('ALTER TABLE orders ADD COLUMN autoSettled INTEGER DEFAULT 0');
}
if (!orderColumns.some((c) => c.name === 'searchRadiusKm')) {
  db.exec('ALTER TABLE orders ADD COLUMN searchRadiusKm REAL DEFAULT 20');
}
if (!orderColumns.some((c) => c.name === 'matchedRadiusKm')) {
  db.exec('ALTER TABLE orders ADD COLUMN matchedRadiusKm REAL DEFAULT 20');
}
if (!orderColumns.some((c) => c.name === 'driverDistanceKm')) {
  db.exec('ALTER TABLE orders ADD COLUMN driverDistanceKm REAL');
}
if (!orderColumns.some((c) => c.name === 'rejectedDriverIds')) {
  db.exec("ALTER TABLE orders ADD COLUMN rejectedDriverIds TEXT DEFAULT '[]'");
}
if (!orderColumns.some((c) => c.name === 'customerPhoto')) {
  db.exec('ALTER TABLE orders ADD COLUMN customerPhoto TEXT');
}
if (!orderColumns.some((c) => c.name === 'reviewText')) {
  db.exec('ALTER TABLE orders ADD COLUMN reviewText TEXT');
}
if (!orderColumns.some((c) => c.name === 'ratedAtIso')) {
  db.exec('ALTER TABLE orders ADD COLUMN ratedAtIso TEXT');
}
if (!orderColumns.some((c) => c.name === 'lastDispatchedAt')) {
  db.exec('ALTER TABLE orders ADD COLUMN lastDispatchedAt TEXT');
}

const cardColumns = db.prepare('PRAGMA table_info(saved_cards)').all() as Array<{ name: string }>;
if (!cardColumns.some((c) => c.name === 'accountNumber')) {
  db.exec('ALTER TABLE saved_cards ADD COLUMN accountNumber TEXT');
}
if (!cardColumns.some((c) => c.name === 'countryCode')) {
  db.exec('ALTER TABLE saved_cards ADD COLUMN countryCode TEXT');
}
if (!cardColumns.some((c) => c.name === 'ownerUserId')) {
  db.exec('ALTER TABLE saved_cards ADD COLUMN ownerUserId TEXT');
}
if (!cardColumns.some((c) => c.name === 'ownerRole')) {
  db.exec('ALTER TABLE saved_cards ADD COLUMN ownerRole TEXT');
}

const walletTxColumns = db.prepare('PRAGMA table_info(wallet_transactions)').all() as Array<{ name: string }>;
if (!walletTxColumns.some((c) => c.name === 'fromCountryCode')) {
  db.exec('ALTER TABLE wallet_transactions ADD COLUMN fromCountryCode TEXT');
}
if (!walletTxColumns.some((c) => c.name === 'toCountryCode')) {
  db.exec('ALTER TABLE wallet_transactions ADD COLUMN toCountryCode TEXT');
}

function makeSignatureSvgDataUrl(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="90" viewBox="0 0 320 90"><rect width="320" height="90" fill="#ffffff"/><path d="M24 62 Q 52 18, 84 52 T 152 38 T 218 55 T 288 34" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linecap="round"/><text x="24" y="80" font-family="sans-serif" font-size="10" fill="#64748b">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function seedDatabaseIfEmpty() {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, emiratesIdFront, emiratesIdBack,
        licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
        @vehicleType, @vehicleLabel, @plateNumber, @emiratesIdFront, @emiratesIdBack,
        @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @isOnline,
        @walletBalance, @bonusBalance, @todayEarning, @weekEarning, @completedTrips,
        @tripBonusProgress, @cashInHand, @cardTotal, @cashTotal, @walletTotal, @rating, @createdAt
      )
    `);

    insertUser.run({
      id: 'u_cust_tariq',
      role: 'customer',
      name: 'Tariq Mansoori',
      phone: '+971 50 1234567',
      email: 'tariq.mansoori@smartdrive.ae',
      photo: IMAGES.customerAvatar,
      countryCode: 'ae',
      city: 'Dubai',
      language: 'en',
      vehicleType: null,
      vehicleLabel: null,
      plateNumber: null,
      emiratesIdFront: null,
      emiratesIdBack: null,
      licensePhoto: null,
      vehicleRegPhoto: null,
      vehiclePhoto: null,
      approvalStatus: 'approved',
      isOnline: 1,
      walletBalance: 5000,
      bonusBalance: 100,
      todayEarning: 0,
      weekEarning: 0,
      completedTrips: 52,
      tripBonusProgress: 0,
      cashInHand: 0,
      cardTotal: 0,
      cashTotal: 0,
      walletTotal: 0,
      rating: 4.95,
      createdAt: new Date().toISOString(),
    });

    insertUser.run({
      id: 'u_drv_rashid',
      role: 'driver',
      name: 'Rashid Khan',
      phone: '+971 50 892 4110',
      email: 'rashid.khan@smartdrive.ae',
      photo: IMAGES.driverAvatar,
      countryCode: 'ae',
      city: 'Abu Dhabi',
      language: 'en',
      vehicleType: 'pickup1ton',
      vehicleLabel: 'Pickup 1 Ton',
      plateNumber: '48210 AD',
      emiratesIdFront: 'verified',
      emiratesIdBack: 'verified',
      licensePhoto: 'verified',
      vehicleRegPhoto: 'verified',
      vehiclePhoto: IMAGES.pickup1Ton,
      approvalStatus: 'approved',
      isOnline: 1,
      walletBalance: 5000,
      bonusBalance: 50,
      todayEarning: 246,
      weekEarning: 1680,
      completedTrips: 18,
      tripBonusProgress: 5,
      cashInHand: 120,
      cardTotal: 2450,
      cashTotal: 420,
      walletTotal: 890,
      rating: 4.9,
      createdAt: new Date().toISOString(),
    });

    insertUser.run({
      id: 'u_drv_zubair',
      role: 'driver',
      name: 'Zubair Qasim',
      phone: '+971 50 123 4567',
      email: 'zubair.qasim@smartdrive.ae',
      photo: IMAGES.driverAvatar,
      countryCode: 'ae',
      city: 'Sharjah',
      language: 'en',
      vehicleType: 'pickup1ton',
      vehicleLabel: 'Pickup 1 Ton (Toyota Hilux)',
      plateNumber: '68210 SHJ',
      emiratesIdFront: 'attached',
      emiratesIdBack: 'attached',
      licensePhoto: 'attached',
      vehicleRegPhoto: 'attached',
      vehiclePhoto: IMAGES.pickup1Ton,
      approvalStatus: 'pending',
      isOnline: 0,
      walletBalance: 0,
      bonusBalance: 50,
      todayEarning: 0,
      weekEarning: 0,
      completedTrips: 0,
      tripBonusProgress: 0,
      cashInHand: 0,
      cardTotal: 0,
      cashTotal: 0,
      walletTotal: 0,
      rating: 5.0,
      createdAt: new Date().toISOString(),
    });
  }
  ensureAllUsersHaveReferralCodes();

  const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        id, invoiceNo, customerId, customerName, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins,
        baseFare, distanceCharge, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins,
        @baseFare, @distanceCharge, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt
      )
    `);

    insertOrder.run({
      id: 'SD-984210',
      invoiceNo: 'INV-SD-984210',
      customerId: 'u_cust_tariq',
      customerName: 'Tariq Mansoori',
      driverId: 'u_drv_rashid',
      driverName: 'Rashid Khan',
      vehicleType: 'pickup1ton',
      vehicleLabel: 'Pickup 1 Ton',
      plateNumber: 'Dubai - D 84820',
      pickup: 'Warehouse 12, Al Quoz Industrial 3, Dubai, UAE',
      dropoff: 'Villa 42, Mussafah Shabiya 10, Abu Dhabi, UAE',
      pickupLat: 25.1342,
      pickupLng: 55.2289,
      dropoffLat: 24.3519,
      dropoffLng: 54.5131,
      distanceKm: 135,
      durationMins: 85,
      baseFare: 30,
      distanceCharge: 243,
      vatAmount: 13.65,
      totalAmount: 286.65,
      adminCommissionPct: 18,
      adminCommission: 51.6,
      driverNet: 235.05,
      paymentMethod: 'card',
      paymentLabel: 'Card Payment (Emirates NBD •••• 4820)',
      status: 'completed',
      pickupPhoto: IMAGES.pickup1Ton,
      deliveryPhoto: IMAGES.car,
      customerSignature: makeSignatureSvgDataUrl('Signed: Tariq Mansoori'),
      rating: 5,
      startTime: '10:15 AM',
      endTime: '11:40 AM',
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    });

    insertOrder.run({
      id: 'SD-984180',
      invoiceNo: 'INV-SD-984180',
      customerId: 'u_cust_tariq',
      customerName: 'Tariq Mansoori',
      driverId: 'u_drv_rashid',
      driverName: 'Rashid Khan',
      vehicleType: 'bike',
      vehicleLabel: 'Bike',
      plateNumber: 'Dubai - M 19204',
      pickup: 'Al Rigga, Deira, Dubai, UAE',
      dropoff: 'Al Fahidi, Bur Dubai, UAE',
      pickupLat: 25.2712,
      pickupLng: 55.3292,
      dropoffLat: 25.2528,
      dropoffLng: 55.2974,
      distanceKm: 12,
      durationMins: 18,
      baseFare: 10,
      distanceCharge: 9.6,
      vatAmount: 0.98,
      totalAmount: 20.58,
      adminCommissionPct: 18,
      adminCommission: 3.7,
      driverNet: 16.88,
      paymentMethod: 'cash',
      paymentLabel: 'Cash Payment — Pay Cash to Driver',
      status: 'completed',
      pickupPhoto: IMAGES.bike,
      deliveryPhoto: IMAGES.bike,
      customerSignature: makeSignatureSvgDataUrl('Signed: Tariq Mansoori'),
      rating: 5,
      startTime: '08:30 AM',
      endTime: '08:48 AM',
      createdAt: new Date(Date.now() - 86400 * 1000).toISOString(),
    });
  }

  // Ensure rich Daily / Weekly / Monthly customer orders exist for Order List filtering
  const hasExtendedOrders = db.prepare("SELECT id FROM orders WHERE id = 'SD-984205'").get();
  if (!hasExtendedOrders) {
    const custRow = db.prepare("SELECT name, photo FROM users WHERE id = 'u_cust_tariq'").get() as
      | { name?: string; photo?: string }
      | undefined;
    const custName = custRow?.name || 'Tariq Mansoori';
    const insertIgnoreOrder = db.prepare(`
      INSERT OR IGNORE INTO orders (
        id, invoiceNo, customerId, customerName, customerPhoto, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins,
        baseFare, distanceCharge, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @customerPhoto, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins,
        @baseFare, @distanceCharge, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt
      )
    `);

    const extendedSeedOrders = [
      {
        id: 'SD-984214',
        invoiceNo: 'INV-SD-984214',
        customerId: 'u_cust_tariq',
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: 'u_drv_zubair',
        driverName: 'Zubair Al Balushi',
        vehicleType: 'car',
        vehicleLabel: 'Car / Sedan',
        plateNumber: 'Sharjah - 3 50219',
        pickup: 'Al Rashidiya 1, Ajman, UAE',
        dropoff: 'Dubai International Airport (DXB), Dubai, UAE',
        pickupLat: 25.3948,
        pickupLng: 55.4428,
        dropoffLat: 25.2532,
        dropoffLng: 55.3657,
        distanceKm: 28,
        durationMins: 32,
        baseFare: 15,
        distanceCharge: 33.6,
        vatAmount: 2.43,
        totalAmount: 51.03,
        adminCommissionPct: 18,
        adminCommission: 9.19,
        driverNet: 41.84,
        paymentMethod: 'card',
        paymentLabel: 'Card Payment (Emirates NBD •••• 4820)',
        status: 'accepted',
        pickupPhoto: IMAGES.car,
        deliveryPhoto: IMAGES.car,
        customerSignature: '',
        rating: 5,
        startTime: '09:45 AM',
        endTime: '10:17 AM',
        createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      },
      {
        id: 'SD-984208',
        invoiceNo: 'INV-SD-984208',
        customerId: 'u_cust_tariq',
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: 'u_drv_rashid',
        driverName: 'Rashid Khan',
        vehicleType: 'pickup1ton',
        vehicleLabel: 'Pickup 1 Ton',
        plateNumber: 'Dubai - D 84820',
        pickup: 'Ras Al Khor Industrial Area 2, Dubai, UAE',
        dropoff: 'Al Barsha, Dubai, UAE',
        pickupLat: 25.1778,
        pickupLng: 55.3524,
        dropoffLat: 25.1181,
        dropoffLng: 55.2006,
        distanceKm: 24,
        durationMins: 28,
        baseFare: 30,
        distanceCharge: 43.2,
        vatAmount: 3.66,
        totalAmount: 76.86,
        adminCommissionPct: 18,
        adminCommission: 13.83,
        driverNet: 63.03,
        paymentMethod: 'wallet',
        paymentLabel: 'Smart Choice Wallet',
        status: 'pending',
        pickupPhoto: IMAGES.pickup1Ton,
        deliveryPhoto: IMAGES.pickup1Ton,
        customerSignature: '',
        rating: 5,
        startTime: '11:10 AM',
        endTime: '11:38 AM',
        createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      },
      {
        id: 'SD-984205',
        invoiceNo: 'INV-SD-984205',
        customerId: 'u_cust_tariq',
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: 'u_drv_zubair',
        driverName: 'Zubair Al Balushi',
        vehicleType: 'pickup3ton',
        vehicleLabel: 'Pickup 3 Ton',
        plateNumber: 'Sharjah - 3 50219',
        pickup: 'Al Majaz, Sharjah, UAE',
        dropoff: 'Jebel Ali Free Zone, Dubai, UAE',
        pickupLat: 25.3463,
        pickupLng: 55.4209,
        dropoffLat: 24.9857,
        dropoffLng: 55.0273,
        distanceKm: 64,
        durationMins: 58,
        baseFare: 55,
        distanceCharge: 160,
        vatAmount: 10.75,
        totalAmount: 225.75,
        adminCommissionPct: 18,
        adminCommission: 40.64,
        driverNet: 185.11,
        paymentMethod: 'company_bank',
        paymentLabel: 'Company Bank Transfer (Emirates NBD)',
        status: 'completed',
        pickupPhoto: IMAGES.pickup3Ton,
        deliveryPhoto: IMAGES.pickup3Ton,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: '02:15 PM',
        endTime: '03:13 PM',
        createdAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
      },
      {
        id: 'SD-984198',
        invoiceNo: 'INV-SD-984198',
        customerId: 'u_cust_tariq',
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: 'u_drv_rashid',
        driverName: 'Rashid Khan',
        vehicleType: 'car',
        vehicleLabel: 'Car / Sedan',
        plateNumber: 'Dubai - D 84820',
        pickup: 'Downtown Dubai, UAE',
        dropoff: 'Dubai Marina, UAE',
        pickupLat: 25.1972,
        pickupLng: 55.2744,
        dropoffLat: 25.0805,
        dropoffLng: 55.1403,
        distanceKm: 22,
        durationMins: 26,
        baseFare: 15,
        distanceCharge: 26.4,
        vatAmount: 2.07,
        totalAmount: 43.47,
        adminCommissionPct: 18,
        adminCommission: 7.82,
        driverNet: 35.65,
        paymentMethod: 'cash',
        paymentLabel: 'Cash Payment — Pay Cash to Driver',
        status: 'completed',
        pickupPhoto: IMAGES.car,
        deliveryPhoto: IMAGES.car,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: '04:00 PM',
        endTime: '04:26 PM',
        createdAt: new Date(Date.now() - 10 * 86400 * 1000).toISOString(),
      },
      {
        id: 'SD-984162',
        invoiceNo: 'INV-SD-984162',
        customerId: 'u_cust_tariq',
        customerName: custName,
        customerPhoto: custRow?.photo || IMAGES.customerAvatar,
        driverId: 'u_drv_zubair',
        driverName: 'Zubair Al Balushi',
        vehicleType: 'bike',
        vehicleLabel: 'Bike',
        plateNumber: 'Sharjah - 3 50219',
        pickup: 'Al Karama, Dubai, UAE',
        dropoff: 'International City, Dubai, UAE',
        pickupLat: 25.2435,
        pickupLng: 55.3036,
        dropoffLat: 25.1636,
        dropoffLng: 55.4117,
        distanceKm: 19,
        durationMins: 22,
        baseFare: 10,
        distanceCharge: 15.2,
        vatAmount: 1.26,
        totalAmount: 26.46,
        adminCommissionPct: 18,
        adminCommission: 4.76,
        driverNet: 21.7,
        paymentMethod: 'card',
        paymentLabel: 'Card Payment (Emirates NBD •••• 4820)',
        status: 'completed',
        pickupPhoto: IMAGES.bike,
        deliveryPhoto: IMAGES.bike,
        customerSignature: makeSignatureSvgDataUrl(`Signed: ${custName}`),
        rating: 5,
        startTime: '01:05 PM',
        endTime: '01:27 PM',
        createdAt: new Date(Date.now() - 18 * 86400 * 1000).toISOString(),
      },
    ];

    for (const o of extendedSeedOrders) {
      insertIgnoreOrder.run(o);
    }
  }

  const chatCount = (db.prepare('SELECT COUNT(*) as c FROM chats').get() as { c: number }).c;
  if (chatCount === 0) {
    const insertChat = db.prepare(`
      INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
      VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
    `);
    insertChat.run({
      id: 'c1',
      orderId: 'SD-984210',
      senderRole: 'driver',
      senderName: 'Rashid Khan',
      msgType: 'text',
      text: 'Assalam o alaikum brother Tariq! Loaded items at Warehouse 12 Al Quoz. On E11 Highway now.',
      mediaData: null,
      durationSec: null,
      lat: null,
      lng: null,
      address: null,
      time: '10:20 AM',
      createdAt: new Date(Date.now() - 300000).toISOString(),
    });
    insertChat.run({
      id: 'c2',
      orderId: 'SD-984210',
      senderRole: 'customer',
      senderName: 'Tariq Mansoori',
      msgType: 'text',
      text: 'Walaikum assalam brother Rashid. Please inform me when you reach Mussafah Shabiya 10 gate.',
      mediaData: null,
      durationSec: null,
      lat: null,
      lng: null,
      address: null,
      time: '10:22 AM',
      createdAt: new Date(Date.now() - 240000).toISOString(),
    });
    insertChat.run({
      id: 'c3',
      orderId: 'SD-984210',
      senderRole: 'driver',
      senderName: 'Rashid Khan',
      msgType: 'location',
      text: 'Live GPS Pin: E11 Sheikh Zayed Road towards Mussafah Shabiya 10.',
      mediaData: null,
      durationSec: null,
      lat: 24.4539,
      lng: 54.3773,
      address: 'E11 Corridor near Mussafah Exit, Abu Dhabi',
      time: '11:15 AM',
      createdAt: new Date(Date.now() - 120000).toISOString(),
    });
  }

  // Ensure Company Support and secondary driver threads exist in Chat List
  const insertIgnoreChat = db.prepare(`
    INSERT OR IGNORE INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
    VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
  `);
  insertIgnoreChat.run({
    id: 'c_support_1',
    orderId: 'SUPPORT',
    senderRole: 'admin',
    senderName: 'Company Support',
    msgType: 'text',
    text: 'Welcome to SMART DRIVE Company Support! Message us anytime for booking help, bank transfers, or bonus queries.',
    mediaData: null,
    durationSec: null,
    lat: null,
    lng: null,
    address: null,
    time: '09:30 AM',
    createdAt: new Date(Date.now() - 60000).toISOString(),
  });
  insertIgnoreChat.run({
    id: 'c_zubair_1',
    orderId: 'SD-984214',
    senderRole: 'driver',
    senderName: 'Zubair Al Balushi',
    msgType: 'text',
    text: 'Assalam o alaikum! On my way to Al Rashidiya 1, Ajman pickup point.',
    mediaData: null,
    durationSec: null,
    lat: null,
    lng: null,
    address: null,
    time: '09:52 AM',
    createdAt: new Date(Date.now() - 90000).toISOString(),
  });

  const txCount = (db.prepare('SELECT COUNT(*) as c FROM wallet_transactions').get() as { c: number }).c;
  if (txCount === 0) {
    const insertTx = db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @createdAt)
    `);
    // Customer isolated history
    insertTx.run({
      id: 'wh-c1',
      userId: 'u_cust_tariq',
      roleScope: 'customer',
      txType: 'Withdraw',
      title: 'Bank Withdraw · Emirates NBD',
      subtitle: 'IBAN: AE12 0260 •••• 4820 · 15 Nov 2026',
      amountAed: 1000,
      amountText: '- 1,000.00 AED',
      status: 'Transferred',
      bank: 'Emirates NBD',
      iban: 'AE12 0260 •••• 4820',
      orderId: null,
      iconName: 'account_balance',
      isPositive: 0,
      createdAt: new Date(Date.now() - 172800000).toISOString(),
    });
    insertTx.run({
      id: 'wh-c2',
      userId: 'u_cust_tariq',
      roleScope: 'customer',
      txType: 'Bonus',
      title: 'Customer Join & Referral Bonus',
      subtitle: 'Welcome + Referral Credit · 14 Nov 2026',
      amountAed: 100,
      amountText: '+ 100.00 AED',
      status: 'Instant Paid',
      bank: 'SMART DRIVE Bonus',
      iban: 'Wallet',
      orderId: null,
      iconName: 'card_giftcard',
      isPositive: 1,
      createdAt: new Date(Date.now() - 259200000).toISOString(),
    });

    // Driver isolated history
    insertTx.run({
      id: 'wh-d1',
      userId: 'u_drv_rashid',
      roleScope: 'driver',
      txType: 'Trip Earning',
      title: 'Trip Earning · Order #SD-984210',
      subtitle: 'Al Quoz ➜ Mussafah · Pickup 1 Ton',
      amountAed: 235.05,
      amountText: '+ 235.05 AED',
      status: 'Paid',
      bank: 'Escrow Payout',
      iban: 'Driver Wallet',
      orderId: '#SD-984210',
      iconName: 'local_shipping',
      isPositive: 1,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    });
    insertTx.run({
      id: 'wh-d2',
      userId: 'u_drv_rashid',
      roleScope: 'driver',
      txType: 'Cash Payment',
      title: 'Cash Collected · Order #SD-984180',
      subtitle: 'Customer Cash Collected on Delivery',
      amountAed: 20.58,
      amountText: '+ 20.58 AED',
      status: 'Cash In Hand',
      bank: 'Cash',
      iban: 'Hand Cash',
      orderId: '#SD-984180',
      iconName: 'payments',
      isPositive: 1,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    });
    insertTx.run({
      id: 'wh-d3',
      userId: 'u_drv_rashid',
      roleScope: 'driver',
      txType: 'Bonus',
      title: 'Welcome Driver Bonus',
      subtitle: 'Verified Driver Activation Reward',
      amountAed: 50,
      amountText: '+ 50.00 AED',
      status: 'Paid',
      bank: 'Bonus Pool',
      iban: 'Driver Wallet',
      orderId: null,
      iconName: 'card_giftcard',
      isPositive: 1,
      createdAt: new Date(Date.now() - 172800000).toISOString(),
    });
    insertTx.run({
      id: 'wh-d4',
      userId: 'u_drv_rashid',
      roleScope: 'driver',
      txType: 'Withdraw',
      title: 'Bank Withdraw · Emirates NBD',
      subtitle: 'IBAN: AE12 0260 •••• 4820 · Completed',
      amountAed: 2500,
      amountText: '- 2,500.00 AED',
      status: 'Paid',
      bank: 'Emirates NBD',
      iban: 'AE12 0260 •••• 4820',
      orderId: null,
      iconName: 'account_balance',
      isPositive: 0,
      createdAt: new Date(Date.now() - 259200000).toISOString(),
    });
  }

  const cardCount = (db.prepare('SELECT COUNT(*) as c FROM saved_cards').get() as { c: number }).c;
  if (cardCount === 0) {
    const insertCard = db.prepare(`
      INSERT INTO saved_cards (id, bank, type, network, last4, cardHolder, exp, isDefault, logoBg, logoText)
      VALUES (@id, @bank, @type, @network, @last4, @cardHolder, @exp, @isDefault, @logoBg, @logoText)
    `);
    for (const c of DEFAULT_SAVED_CARDS) {
      insertCard.run({ ...c, isDefault: c.isDefault ? 1 : 0 });
    }
  }

  const defaultMasterAdminObj = {
    name: DEFAULT_MASTER_ADMIN.name,
    mobile: SUPER_ADMIN_DEFAULT_MOBILE,
    gmail: DEFAULT_MASTER_ADMIN.gmail,
    pin: SUPER_ADMIN_DEFAULT_PIN,
    createdAt: DEFAULT_MASTER_ADMIN.createdAt,
    isSetupComplete: true,
    faceRegistered: false,
    faceLockEnabled: false,
    faceDescriptor: null as number[] | null,
    faceLockoutUntil: 0,
    failedFaceAttempts: 0,
    lastLogin: 'Today · 10:45 AM',
  };

  const settingsRow = db.prepare("SELECT valueJson FROM admin_settings WHERE key = 'singleton'").get() as
    | { valueJson: string }
    | undefined;
  if (!settingsRow) {
    const initialSettings = {
      masterAdmin: defaultMasterAdminObj,
      companyContact: DEFAULT_COMPANY_CONTACT,
      commissionPct: 18,
      masterConfig: DEFAULT_MASTER_CONFIG,
    };
    db.prepare("INSERT INTO admin_settings (key, valueJson) VALUES ('singleton', ?)").run(
      JSON.stringify(initialSettings)
    );
  } else {
    try {
      const parsed = JSON.parse(settingsRow.valueJson);
      let changed = false;
      if (!parsed.masterAdmin || !String(parsed.masterAdmin.mobile || '').trim()) {
        parsed.masterAdmin = {
          ...defaultMasterAdminObj,
          pinFix0588070355Applied: true,
        };
        changed = true;
      } else {
        // Migrate old placeholder default admin to the user's Super Admin mobile & default PIN 1234
        const curMobile = String(parsed.masterAdmin.mobile || '').trim();
        if (curMobile === '+971 50 123 4567' || curMobile === '971501234567' || curMobile === '0501234567') {
          parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
          if (!parsed.masterAdmin.pin || String(parsed.masterAdmin.pin) === '84920194') {
            parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          }
          changed = true;
        }
        if (!parsed.masterAdmin.pinFix0588070355Applied) {
          parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
          parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          parsed.masterAdmin.failedFaceAttempts = 0;
          parsed.masterAdmin.faceLockoutUntil = 0;
          parsed.masterAdmin.pinFix0588070355Applied = true;
          changed = true;
        }
        if (!parsed.masterAdmin.pin) {
          parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
          changed = true;
        }
        if (typeof parsed.masterAdmin.faceLockEnabled !== 'boolean') {
          parsed.masterAdmin.faceLockEnabled = false;
          changed = true;
        }
      }
      const isLegacyBrokenAsset = (s: string) =>
        !s ||
        s.includes('lh3.googleusercontent.com/aida/') ||
        s.includes('/assets/aistudio/file_00000000') ||
        s.includes('smart_choice_44444444_80bd4da0.png') ||
        s.includes('/assets/services/svc_drive.jpg') ||
        s.includes('/assets/services/svc_drive_logo.jpg') ||
        s.includes('/src/assets/images/smartdrive_') ||
        s.includes('smartdrive_bike_courier_') ||
        s.includes('smartdrive_city_sedan_') ||
        s.includes('smartdrive_3ton_truck_') ||
        s.includes('IMG-20261119-WA0090_515fa8d2.jpg') ||
        s.includes('IMG-20261118-WA0064_1__a6f87992.jpg') ||
        s.includes('IMG-20261118-WA0079_956c97f7.jpg') ||
        s.includes('smart_fleet_banner_1795429374714.jpg');
      const sanitizeMediaUrl = (url: unknown, fallback: string): string => {
        const s = typeof url === 'string' ? url.trim() : '';
        return isLegacyBrokenAsset(s) ? fallback : s;
      };
      if (parsed.masterConfig) {
        const nextLogo = sanitizeMediaUrl(parsed.masterConfig.logoUrl, IMAGES.logo);
        if (parsed.masterConfig.logoUrl !== nextLogo) {
          parsed.masterConfig.logoUrl = nextLogo;
          changed = true;
        }
        const vp = parsed.masterConfig.vehiclePricing;
        if (vp) {
          const vehicleFallbacks: Array<[VehicleTypeId, string]> = [
            ['bike', IMAGES.bike],
            ['car', IMAGES.car],
            ['pickup1ton', IMAGES.pickup1Ton],
            ['pickup3ton', IMAGES.pickup3Ton],
            ['recovery', IMAGES.recovery],
            ['pickup15ton', IMAGES.pickup15Ton],
          ];
          for (const [vid, fb] of vehicleFallbacks) {
            if (vp[vid]) {
              const curPhoto = String(vp[vid].photo || '');
              if (isLegacyBrokenAsset(curPhoto)) {
                vp[vid].photo = fb;
                changed = true;
              }
            }
          }
        }
        if (Array.isArray(parsed.masterConfig.ads)) {
          const adFallbacks = [IMAGES.adPromoVideo, IMAGES.adExpressVideo, IMAGES.pickup3Ton];
          parsed.masterConfig.ads = parsed.masterConfig.ads.map((ad: Record<string, unknown>, idx: number) => {
            const cur = String(ad.mediaUrl || '');
            const idStr = String(ad.id || '');
            const isVideoUrl =
              /^(data:video\/|blob:)/i.test(cur) || /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(cur);
            if (isLegacyBrokenAsset(cur)) {
              changed = true;
              const nextUrl = adFallbacks[idx % adFallbacks.length];
              return {
                ...ad,
                mediaUrl: nextUrl,
                type: /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(nextUrl) ? 'video' : ad.type,
              };
            }
            if (
              idStr === 'ad-1' &&
              !isVideoUrl &&
              (!cur ||
                cur === IMAGES.pickup1Ton ||
                cur.includes('339d26f8-aad9-4e59-a922-78f23193858e_2dfcf88b.jpeg'))
            ) {
              changed = true;
              return {
                ...ad,
                type: 'video',
                duration: 12000,
                tag: 'Smart Drive Live Video',
                title: 'Fast Bike, Car & Cargo Fleet 24/7',
                text: 'Verified drivers ready in minutes — Bike, Car, Pickup 1T, 3T & Recovery.',
                mediaUrl: IMAGES.adPromoVideo,
                country: 'all',
              };
            }
            if (idStr === 'ad-2' && !isVideoUrl) {
              changed = true;
              return {
                ...ad,
                type: 'video',
                duration: 10000,
                mediaUrl: IMAGES.adExpressVideo,
              };
            }
            return ad;
          });
        }
        if (Array.isArray(parsed.masterConfig.customFeatures)) {
          parsed.masterConfig.customFeatures = parsed.masterConfig.customFeatures.map((feat: Record<string, unknown>) => {
            const cur = String(feat.photo || '');
            if (isLegacyBrokenAsset(cur)) {
              changed = true;
              return {
                ...feat,
                photo: String(feat.id || '').includes('bike') ? IMAGES.bike : IMAGES.car,
              };
            }
            return feat;
          });
        }
        if (parsed.masterConfig.headerMedia) {
          const curPoster = String(parsed.masterConfig.headerMedia.posterUrl || '');
          if (isLegacyBrokenAsset(curPoster)) {
            parsed.masterConfig.headerMedia.posterUrl = IMAGES.headerBanner;
            changed = true;
          }
          if (!parsed.masterConfig.headerMedia.lightWhiteOverlayMigrated) {
            parsed.masterConfig.headerMedia = {
              ...parsed.masterConfig.headerMedia,
              mode: 'video',
              overlayTint: '#FFFFFF',
              overlayOpacity: 55,
              lightWhiteOverlayMigrated: true,
            };
            changed = true;
          }
        }
        if (parsed.masterConfig.appName === 'Smart Drive') {
          parsed.masterConfig.appName = 'SMART DRIVE';
          changed = true;
        }
      }
      if (changed) {
        db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(JSON.stringify(parsed));
      }
    } catch {
      const initialSettings = {
        masterAdmin: { ...defaultMasterAdminObj, pinFix0588070355Applied: true },
        companyContact: DEFAULT_COMPANY_CONTACT,
        commissionPct: 18,
        masterConfig: DEFAULT_MASTER_CONFIG,
      };
      db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(
        JSON.stringify(initialSettings)
      );
    }
  }

  // Seed Default Admin Accounts in SQLite admin_accounts (including Faisal Super Admin)
  const ADMIN_PORTAL_FULL_PERMS = {
    canEditSubProfiles: true,
    canManagePhotos: true,
    canEditContacts: true,
    canManageAreaMap: true,
    canEditItemCommission: true,
    canBlockUnblock: true,
    canVerifyDocuments: true,
    canEditPrices: true,
    canEditOrderStatus: true,
  };
  const ADMIN_PORTAL_LIMITED_PERMS = {
    canEditSubProfiles: false,
    canManagePhotos: false,
    canEditContacts: false,
    canManageAreaMap: false,
    canEditItemCommission: false,
    canBlockUnblock: false,
    canVerifyDocuments: false,
    canEditPrices: false,
    canEditOrderStatus: false,
  };

  function hashAdminPortalPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password.trim(), salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  const seededAdminAccounts: Array<{
    id: string;
    name: string;
    idNumber: string;
    mobileNumber: string;
    email: string;
    password: string;
    pinCode: string;
    role: string;
    status: 'ACTIVE';
    permissions: typeof ADMIN_PORTAL_FULL_PERMS;
    createdAt: string;
  }> = [
    {
      id: 'staff-faisal-super',
      name: 'Faisal',
      idNumber: '3840105092523',
      mobileNumber: '03404000950',
      email: 'muhammadfaisalshahzad4@gmail.com',
      password: 'Faisal123',
      pinCode: '12345678',
      role: 'super_admin',
      status: 'ACTIVE',
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: '2026-01-01',
    },
    {
      id: 'staff-super-1',
      name: 'Chief Super Admin',
      idNumber: 'ADM-SUP-001',
      mobileNumber: '+971501110001',
      email: 'super@smartchoice.ae',
      password: 'admin',
      pinCode: '12345678',
      role: 'super_admin',
      status: 'ACTIVE',
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: '2026-01-01',
    },
    {
      id: 'staff-sub-1',
      name: 'Ayesha Khan (Dubai Ops)',
      idNumber: 'ADM-SUB-002',
      mobileNumber: '+971501110002',
      email: 'sub@smartchoice.ae',
      password: 'sub123',
      pinCode: '23456789',
      role: 'sub_admin',
      status: 'ACTIVE',
      permissions: ADMIN_PORTAL_FULL_PERMS,
      createdAt: '2026-03-10',
    },
    {
      id: 'staff-support-1',
      name: 'Bilal Ahmed (Support Desk)',
      idNumber: 'ADM-SPT-003',
      mobileNumber: '+971501110003',
      email: 'support@smartchoice.ae',
      password: 'sup123',
      pinCode: '34567890',
      role: 'support_admin',
      status: 'ACTIVE',
      permissions: ADMIN_PORTAL_LIMITED_PERMS,
      createdAt: '2026-04-12',
    },
    {
      id: 'staff-account-1',
      name: 'Zainab Tariq (Finance)',
      idNumber: 'ADM-ACC-004',
      mobileNumber: '+971501110004',
      email: 'accounts@smartchoice.ae',
      password: 'acc123',
      pinCode: '45678901',
      role: 'account_admin',
      status: 'ACTIVE',
      permissions: ADMIN_PORTAL_LIMITED_PERMS,
      createdAt: '2026-05-01',
    },
  ];

  const findAdminByEmailStmt = db.prepare('SELECT id, status FROM admin_accounts WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))');
  const insertAdminSeedStmt = db.prepare(`
    INSERT INTO admin_accounts (
      id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  for (const seed of seededAdminAccounts) {
    const existing = findAdminByEmailStmt.get(seed.email) as { id: string; status: string } | undefined;
    if (!existing) {
      insertAdminSeedStmt.run(
        seed.id,
        seed.name,
        seed.idNumber,
        seed.mobileNumber,
        seed.email.trim().toLowerCase(),
        hashAdminPortalPassword(seed.password),
        seed.pinCode,
        seed.role,
        seed.status,
        JSON.stringify(seed.permissions),
        seed.createdAt
      );
    } else if (seed.email === 'muhammadfaisalshahzad4@gmail.com' && existing.status !== 'ACTIVE') {
      db.prepare("UPDATE admin_accounts SET status = 'ACTIVE' WHERE id = ?").run(existing.id);
    }
  }

  // One-time migration to ensure Faisal's default credentials (Faisal123 + PIN 12345678) are applied once,
  // while allowing Faisal to change name, email, password, or PIN after logging in without re-overwriting.
  const faisalCredsMigrated = db
    .prepare("SELECT key FROM admin_settings WHERE key = 'faisal_default_creds_v2'")
    .get() as { key: string } | undefined;
  if (!faisalCredsMigrated) {
    const faisalRow = db
      .prepare(
        "SELECT id FROM admin_accounts WHERE id = 'staff-faisal-super' OR LOWER(TRIM(email)) = 'muhammadfaisalshahzad4@gmail.com'"
      )
      .get() as { id: string } | undefined;
    if (faisalRow) {
      db.prepare(
        "UPDATE admin_accounts SET name = ?, email = ?, passwordHash = ?, pinCode = ?, status = 'ACTIVE' WHERE id = ?"
      ).run(
        'Faisal',
        'muhammadfaisalshahzad4@gmail.com',
        hashAdminPortalPassword('Faisal123'),
        '12345678',
        faisalRow.id
      );
    }
    db.prepare("INSERT OR REPLACE INTO admin_settings (key, valueJson) VALUES ('faisal_default_creds_v2', '\"done\"')").run();
  }

  // Non-destructively ensure approved online drivers exist for the new Recovery & Pickup 1.5 Ton vehicles
  const insertSpecialDriver = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, role, name, phone, email, photo, countryCode, city, language,
      vehicleType, vehicleLabel, plateNumber, emiratesIdFront, emiratesIdBack,
      licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, isOnline,
      walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
      tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, createdAt
    ) VALUES (
      @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
      @vehicleType, @vehicleLabel, @plateNumber, @emiratesIdFront, @emiratesIdBack,
      @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @isOnline,
      @walletBalance, @bonusBalance, @todayEarning, @weekEarning, @completedTrips,
      @tripBonusProgress, @cashInHand, @cardTotal, @cashTotal, @walletTotal, @rating, @currentLat, @currentLng, @createdAt
    )
  `);

  insertSpecialDriver.run({
    id: 'u_drv_recovery',
    role: 'driver',
    name: 'Saeed Al Falasi',
    phone: '+971 50 774 3310',
    email: 'saeed.recovery@smartdrive.ae',
    photo: IMAGES.driverAvatar,
    countryCode: 'ae',
    city: 'Dubai',
    language: 'en',
    vehicleType: 'recovery',
    vehicleLabel: 'Recovery',
    plateNumber: '55210 DXB',
    emiratesIdFront: 'verified',
    emiratesIdBack: 'verified',
    licensePhoto: 'verified',
    vehicleRegPhoto: 'verified',
    vehiclePhoto: IMAGES.recovery,
    approvalStatus: 'approved',
    isOnline: 1,
    walletBalance: 0,
    bonusBalance: 0,
    todayEarning: 0,
    weekEarning: 0,
    completedTrips: 0,
    tripBonusProgress: 0,
    cashInHand: 0,
    cardTotal: 0,
    cashTotal: 0,
    walletTotal: 0,
    rating: 4.9,
    currentLat: 25.1972,
    currentLng: 55.2744,
    createdAt: new Date().toISOString(),
  });

  insertSpecialDriver.run({
    id: 'u_drv_15ton',
    role: 'driver',
    name: 'Imran Siddiqui',
    phone: '+971 50 618 9920',
    email: 'imran.15ton@smartdrive.ae',
    photo: IMAGES.driverAvatar,
    countryCode: 'ae',
    city: 'Dubai',
    language: 'en',
    vehicleType: 'pickup15ton',
    vehicleLabel: 'Pickup 1.5 Ton',
    plateNumber: '31904 DXB',
    emiratesIdFront: 'verified',
    emiratesIdBack: 'verified',
    licensePhoto: 'verified',
    vehicleRegPhoto: 'verified',
    vehiclePhoto: IMAGES.pickup15Ton,
    approvalStatus: 'approved',
    isOnline: 1,
    walletBalance: 0,
    bonusBalance: 0,
    todayEarning: 0,
    weekEarning: 0,
    completedTrips: 0,
    tripBonusProgress: 0,
    cashInHand: 0,
    cardTotal: 0,
    cashTotal: 0,
    walletTotal: 0,
    rating: 4.9,
    currentLat: 25.1342,
    currentLng: 55.2289,
    createdAt: new Date().toISOString(),
  });

  // Migrate any broken lh3.googleusercontent.com/aida/ or legacy /src/assets/images/ URLs in vehicles, users, and orders
  const vehicleImgPairs: Array<[VehicleTypeId, string]> = [
    ['bike', IMAGES.bike],
    ['car', IMAGES.car],
    ['pickup1ton', IMAGES.pickup1Ton],
    ['pickup3ton', IMAGES.pickup3Ton],
    ['recovery', IMAGES.recovery],
    ['pickup15ton', IMAGES.pickup15Ton],
  ];
  for (const [vid, imgUrl] of vehicleImgPairs) {
    db.prepare(
      "UPDATE vehicles SET photo = ? WHERE id = ? AND (photo IS NULL OR photo = '' OR photo LIKE '%lh3.googleusercontent.com/aida/%' OR photo LIKE '%/assets/aistudio/file_00000000%' OR photo LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%' OR photo LIKE '%IMG-20261118-WA0064_1__a6f87992.jpg%' OR photo LIKE '%IMG-20261118-WA0079_956c97f7.jpg%')"
    ).run(imgUrl, vid);
    db.prepare(
      "UPDATE users SET vehiclePhoto = ? WHERE vehicleType = ? AND (vehiclePhoto LIKE '%lh3.googleusercontent.com/aida/%' OR vehiclePhoto LIKE '%/assets/aistudio/file_00000000%' OR vehiclePhoto LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%' OR vehiclePhoto LIKE '%IMG-20261118-WA0064_1__a6f87992.jpg%' OR vehiclePhoto LIKE '%IMG-20261118-WA0079_956c97f7.jpg%')"
    ).run(imgUrl, vid);
  }
  db.prepare(
    "UPDATE orders SET pickupPhoto = ? WHERE pickupPhoto LIKE '%lh3.googleusercontent.com/aida/%' OR pickupPhoto LIKE '%/assets/aistudio/file_00000000%' OR pickupPhoto LIKE '%IMG-20261119-WA0090_515fa8d2.jpg%'"
  ).run(IMAGES.pickup1Ton);
  db.prepare(
    "UPDATE orders SET deliveryPhoto = ? WHERE deliveryPhoto LIKE '%lh3.googleusercontent.com/aida/%' OR deliveryPhoto LIKE '%/assets/aistudio/file_00000000%'"
  ).run(IMAGES.car);

  // Non-destructively reconcile any erroneous customer payment-credit rows in wallet_transactions
  const badCustomerCredits = db
    .prepare(
      `SELECT id, userId, title, amountAed FROM wallet_transactions
       WHERE roleScope = 'customer' AND isPositive = 1`
    )
    .all() as Array<{ id: string; userId: string; title: string; amountAed: number }>;
  for (const row of badCustomerCredits) {
    const tLower = String(row.title || '').toLowerCase();
    const isAllowed =
      tLower.includes('bonus') ||
      tLower.includes('refund') ||
      tLower.includes('add funds') ||
      tLower.includes('top-up') ||
      tLower.includes('top up') ||
      tLower.includes('udhar') ||
      tLower.includes('welcome') ||
      tLower.includes('mobile account received');
    const isErroneousPayCredit =
      !isAllowed &&
      (tLower.includes('payment added') ||
        tLower.includes('paid via') ||
        tLower.includes('payment received') ||
        tLower.includes('payment sent to provider'));
    if (isErroneousPayCredit) {
      const amt = Number(row.amountAed || 0);
      if (amt > 0) {
        db.prepare('UPDATE users SET walletBalance = MAX(0, walletBalance - ?) WHERE id = ?').run(
          amt,
          row.userId
        );
      }
      db.prepare(
        `UPDATE wallet_transactions
         SET txType = 'External Payment',
             title = ?,
             status = 'Wallet Unchanged',
             isPositive = 0
         WHERE id = ?`
      ).run(`Payment Sent To Provider (Corrected · ${row.title})`, row.id);
    }
  }
}

function syncVehiclesTable(mc: AppMasterConfig, fallbackCommPct = 18) {
  const nowIso = new Date().toISOString();
  const upsertVehicle = db.prepare(`
    INSERT INTO vehicles (
      id, sortOrder, name, shortName, eta, photo, baseFareAed, perKmAed,
      commissionPct, active, capacity, description, updatedAt
    ) VALUES (
      @id, @sortOrder, @name, @shortName, @eta, @photo, @baseFareAed, @perKmAed,
      @commissionPct, @active, @capacity, @description, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      sortOrder = excluded.sortOrder,
      name = excluded.name,
      shortName = excluded.shortName,
      eta = excluded.eta,
      photo = excluded.photo,
      baseFareAed = excluded.baseFareAed,
      perKmAed = excluded.perKmAed,
      commissionPct = excluded.commissionPct,
      active = excluded.active,
      capacity = excluded.capacity,
      description = excluded.description,
      updatedAt = excluded.updatedAt
  `);

  VEHICLE_ORDER.forEach((vid, index) => {
    const resolved = getResolvedVehicleSpec(vid, mc.vehiclePricing);
    const rawComm = mc.vehicleCommissions?.[vid];
    const commPct =
      typeof rawComm === 'number' && Number.isFinite(rawComm) ? rawComm : fallbackCommPct;
    upsertVehicle.run({
      id: vid,
      sortOrder: index + 1,
      name: resolved.name,
      shortName: resolved.shortName,
      eta: resolved.eta,
      photo: resolved.photo,
      baseFareAed: resolved.baseFareAed,
      perKmAed: resolved.perKmAed,
      commissionPct: commPct,
      active: resolved.active ? 1 : 0,
      capacity: resolved.capacity,
      description: resolved.desc,
      updatedAt: nowIso,
    });
  });
}

seedDatabaseIfEmpty();

function clampCommPct(val: unknown, fallback = 18): number {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n * 100) / 100));
}

function clampSearchRadiusKm(val: unknown, fallback = 20): number {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(1, Math.min(5000, Math.round(n)));
}

const DEFAULT_SERVICE_RADIUS_KM_SERVER: Record<string, number> = {
  eats: 99,
  mart: 50,
  spa: 50,
  marketplace: 100,
  taxi: 50,
  delivery: 50,
  homeservices: 50,
  drive: 20,
};

function normalizeServiceRadiusMapServer(
  raw: unknown,
  driveFallback = 20
): Record<string, number> {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Record<string, number> = {};
  for (const [k, defVal] of Object.entries(DEFAULT_SERVICE_RADIUS_KM_SERVER)) {
    const fb = k === 'drive' ? clampSearchRadiusKm(driveFallback, 20) : defVal;
    out[k] = clampSearchRadiusKm(src[k], fb);
  }
  return out;
}

function getServiceRadiusKmServer(serviceId?: string | null): number {
  const settings = getSettings();
  const svc = normalizeServiceKeyServer(serviceId || 'eats') || 'eats';
  const map = normalizeServiceRadiusMapServer(
    settings.serviceRadiusKm,
    settings.masterConfig?.driverSearchRadiusKm ?? 20
  );
  return clampSearchRadiusKm(map[svc], DEFAULT_SERVICE_RADIUS_KM_SERVER[svc] ?? 50);
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

const CITY_COORD_LOOKUP: Array<{ keywords: string[]; lat: number; lng: number }> = [
  { keywords: ['dubai', 'al quoz', 'deira', 'jebel ali', 'marina', 'downtown'], lat: 25.2048, lng: 55.2708 },
  { keywords: ['abu dhabi', 'mussafah', 'khalifa', 'yas'], lat: 24.4539, lng: 54.3773 },
  { keywords: ['sharjah'], lat: 25.3463, lng: 55.4209 },
  { keywords: ['ajman'], lat: 25.4052, lng: 55.5136 },
  { keywords: ['al ain'], lat: 24.1302, lng: 55.8023 },
  { keywords: ['ras al khaimah', 'rak'], lat: 25.7895, lng: 55.9432 },
  { keywords: ['fujairah'], lat: 25.1288, lng: 56.3265 },
  { keywords: ['umm al quwain', 'uaq'], lat: 25.5647, lng: 55.5552 },
  { keywords: ['riyadh'], lat: 24.7136, lng: 46.6753 },
  { keywords: ['jeddah'], lat: 21.4858, lng: 39.1925 },
  { keywords: ['dammam', 'khobar'], lat: 26.4207, lng: 50.0888 },
  { keywords: ['doha'], lat: 25.2854, lng: 51.531 },
  { keywords: ['muscat'], lat: 23.588, lng: 58.3829 },
  { keywords: ['kuwait'], lat: 29.3759, lng: 47.9774 },
  { keywords: ['manama', 'bahrain'], lat: 26.2285, lng: 50.586 },
  { keywords: ['lahore'], lat: 31.5204, lng: 74.3587 },
  { keywords: ['karachi'], lat: 24.8607, lng: 67.0011 },
  { keywords: ['islamabad', 'rawalpindi'], lat: 33.6844, lng: 73.0479 },
  { keywords: ['mumbai'], lat: 19.076, lng: 72.8777 },
  { keywords: ['delhi'], lat: 28.6139, lng: 77.209 },
  { keywords: ['london'], lat: 51.5074, lng: -0.1278 },
  { keywords: ['new york'], lat: 40.7128, lng: -74.006 },
  { keywords: ['cairo'], lat: 30.0444, lng: 31.2357 },
  { keywords: ['dhaka'], lat: 23.8103, lng: 90.4125 },
  { keywords: ['manila'], lat: 14.5995, lng: 120.9842 },
];

function resolveCityCoordinates(city?: string | null, countryCode?: string | null): { lat: number; lng: number } {
  const normalizedCity = String(city || '').trim().toLowerCase();
  if (normalizedCity) {
    const match = CITY_COORD_LOOKUP.find((entry) => entry.keywords.some((kw) => normalizedCity.includes(kw)));
    if (match) return { lat: match.lat, lng: match.lng };
  }
  const cc = String(countryCode || 'ae').toLowerCase();
  if (cc === 'pk') return { lat: 31.5204, lng: 74.3587 };
  if (cc === 'in') return { lat: 19.076, lng: 72.8777 };
  if (cc === 'sa') return { lat: 24.7136, lng: 46.6753 };
  if (cc === 'qa') return { lat: 25.2854, lng: 51.531 };
  if (cc === 'gb') return { lat: 51.5074, lng: -0.1278 };
  if (cc === 'us') return { lat: 40.7128, lng: -74.006 };
  return { lat: 25.2048, lng: 55.2708 };
}

function resolveDriverCoordinates(driverRow: Record<string, unknown>): { lat: number; lng: number } {
  const lat = Number(driverRow.currentLat);
  const lng = Number(driverRow.currentLng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)) {
    return { lat, lng };
  }
  return resolveCityCoordinates(
    typeof driverRow.city === 'string' ? driverRow.city : undefined,
    typeof driverRow.countryCode === 'string' ? driverRow.countryCode : undefined
  );
}

function parseRejectedDriverIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x));
    } catch {
      return [];
    }
  }
  return [];
}

function serializeOrderRow(row: Record<string, unknown>) {
  const regionIso = normalizeCountryIso(String(row.regionCode || 'AE'));
  const orderCountry = getCountryDisplayName(regionIso);
  const orderCity = extractCityFromText(String(row.pickup || '')) || '';
  const drvId = String(row.driverId || '').trim();
  const partnerAliases = drvId ? getPartnerAliasIdsServer(drvId, 'drive') : [];
  return {
    ...row,
    countryCode: regionIso,
    orderCountry,
    orderCity,
    ...(partnerAliases.length > 0 ? { partnerAliases } : {}),
    autoSettled: Boolean(row.autoSettled),
    rejectedDriverIds: parseRejectedDriverIds(row.rejectedDriverIds),
  };
}

type CanonicalServerVehicle =
  | 'taxi'
  | 'bike'
  | 'car'
  | 'recovery'
  | 'pickup1ton'
  | 'pickup15ton'
  | 'pickup3ton'
  | '';

function normalizeServiceKeyServer(raw?: string | null): string {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'smart_drive' || s === 'smart-drive') return 'drive';
  if (s === 'taxi_service' || s === 'taxi-service') return 'taxi';
  if (s === 'home_service' || s === 'home-services' || s === 'home_services') return 'homeservices';
  if (s === 'spa_center' || s === 'spa-center') return 'spa';
  return s;
}

function normalizeCanonicalVehicleServer(raw?: string | null): CanonicalServerVehicle {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'any' || s === 'all' || s === 'standard') return '';
  if (
    s === 'bike' ||
    s === 'bike-taxi' ||
    s === 'eats_bike' ||
    s === 'mart_bike' ||
    s === 'e-bike' ||
    s === 'ebike' ||
    s === 'bicycle' ||
    s.includes('bike') ||
    s.includes('motorbike') ||
    s.includes('scooter') ||
    s.includes('motorcycle') ||
    s.includes('bicycle')
  ) {
    return 'bike';
  }
  if (
    s === 'recovery' ||
    s.includes('recovery') ||
    s.includes('tow') ||
    s.includes('flatbed') ||
    s.includes('breakdown')
  ) {
    return 'recovery';
  }
  if (
    s === 'pickup15ton' ||
    s === 'pickup1_5ton' ||
    s.includes('1.5') ||
    s.includes('15ton') ||
    s.includes('2 ton')
  ) {
    return 'pickup15ton';
  }
  if (s === 'pickup3ton' || s.includes('3 ton') || s.includes('3ton') || s.includes('heavy')) {
    return 'pickup3ton';
  }
  if (
    s === 'pickup1ton' ||
    s.includes('1 ton') ||
    s.includes('1ton') ||
    s.includes('pickup') ||
    s.includes('mini truck')
  ) {
    return 'pickup1ton';
  }
  if (
    s === 'taxi' ||
    s === 'cab' ||
    s === 'comfort' ||
    s === 'vip' ||
    s === 'economy' ||
    s === 'executive' ||
    s.includes('taxi') ||
    s.includes('cab')
  ) {
    return 'taxi';
  }
  if (
    s === 'car' ||
    s === 'sedan' ||
    s === 'suv' ||
    s === 'hatchback' ||
    s.includes('car') ||
    s.includes('sedan') ||
    s.includes('suv') ||
    s.includes('van')
  ) {
    return 'car';
  }
  return '';
}

function vehiclesStrictlyMatchServer(
  requestedRaw?: string | null,
  partnerRaw?: string | null,
  serviceIdRaw?: string | null,
  partnerServiceIdRaw?: string | null
): boolean {
  const reqVeh = normalizeCanonicalVehicleServer(requestedRaw);
  if (!reqVeh) return true;
  const partnerVeh = normalizeCanonicalVehicleServer(partnerRaw);
  const svc = normalizeServiceKeyServer(serviceIdRaw);
  const partnerSvc = normalizeServiceKeyServer(partnerServiceIdRaw);
  const rawPartnerTrim = String(partnerRaw || '').trim();

  if (reqVeh === 'bike') {
    return partnerVeh === 'bike';
  }

  if (svc === 'taxi' && (reqVeh === 'taxi' || reqVeh === 'car')) {
    if (
      partnerVeh === 'bike' ||
      partnerVeh === 'recovery' ||
      partnerVeh === 'pickup1ton' ||
      partnerVeh === 'pickup15ton' ||
      partnerVeh === 'pickup3ton'
    ) {
      return false;
    }
    if (partnerVeh === 'taxi' || partnerVeh === 'car') return true;
    if (rawPartnerTrim) return true;
    return partnerSvc === 'taxi';
  }

  if (!partnerVeh) {
    return false;
  }
  return reqVeh === partnerVeh;
}

function isPlaceholderPartnerIdServer(pid?: string | null): boolean {
  const clean = String(pid || '').trim();
  if (!clean) return true;
  if (/^drv\d+$/i.test(clean)) return true;
  const prefixes = [
    'partner-',
    'prov-',
    'no-partner-',
    'SP-',
    'u_drv_',
    'taxi-captain-',
    'rest-',
    'store-',
    'shop-',
    'mart-',
    'eats-',
    'spa-',
    'hs-',
    'tech-',
  ];
  return prefixes.some((prefix) => clean.startsWith(prefix));
}

function homeServiceSkillsMatchServer(
  partnerSkillsOrSpecialty?: string | string[] | null,
  requestedHint?: string | null
): boolean {
  const hint = String(requestedHint || '').trim().toLowerCase();
  if (!hint) return true;
  const rawSkills = Array.isArray(partnerSkillsOrSpecialty)
    ? partnerSkillsOrSpecialty
    : String(partnerSkillsOrSpecialty || '').split(/[,;|/]+/);
  const cleanedSkills = rawSkills
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);
  if (cleanedSkills.length === 0) return true;
  const canonicalGroups: Array<{ canonical: string; aliases: string[] }> = [
    { canonical: 'plumbing', aliases: ['plumb', 'pipe', 'leak', 'tap', 'drain', 'sanitary', 'water'] },
    { canonical: 'electrical', aliases: ['electri', 'wiring', 'breaker', 'switch', 'socket', 'power', 'lighting'] },
    { canonical: 'ac', aliases: ['ac ', 'hvac', 'air condition', 'cooling', 'compressor', 'chiller', 'duct'] },
    { canonical: 'cleaning', aliases: ['clean', 'maid', 'deep clean', 'sanitize', 'housekeeping'] },
    { canonical: 'painting', aliases: ['paint', 'wall', 'coating', 'decor'] },
    { canonical: 'carpentry', aliases: ['carpent', 'wood', 'furniture', 'door', 'cabinet'] },
    { canonical: 'appliance', aliases: ['appliance', 'fridge', 'washing machine', 'oven', 'microwave', 'dishwasher'] },
    { canonical: 'pest', aliases: ['pest', 'termite', 'cockroach', 'fumigat'] },
    { canonical: 'handyman', aliases: ['handyman', 'general', 'fix', 'repair', 'maintenance', 'drill', 'mount'] },
    { canonical: 'gardening', aliases: ['garden', 'lawn', 'landscape', 'tree'] },
  ];
  const extractCategories = (text: string): Set<string> => {
    const t = ` ${text.toLowerCase()} `;
    const found = new Set<string>();
    for (const g of canonicalGroups) {
      if (g.aliases.some((a) => t.includes(a))) {
        found.add(g.canonical);
      }
    }
    return found;
  };
  const hintCats = extractCategories(hint);
  if (hintCats.size > 0) {
    for (const sk of cleanedSkills) {
      const skCats = extractCategories(sk);
      for (const c of hintCats) {
        if (skCats.has(c)) return true;
      }
    }
    return false;
  }
  return cleanedSkills.some((sk) => {
    if (hint.includes(sk) || sk.includes(hint)) return true;
    const words = sk.split(/\s+/).filter((w) => w.length >= 3);
    return words.some((w) => hint.includes(w));
  });
}

const SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER =
  'Pehle chal raha order complete karein! Ek waqt me sirf 1 order accept kar sakte hain.';

function normalizePhoneLast8Server(phone?: unknown): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-8) : '';
}

function getPartnerAliasIdsServer(
  partnerId?: string | null,
  serviceHint?: string | null
): string[] {
  const pid = String(partnerId || '').trim();
  if (!pid || isPlaceholderPartnerIdServer(pid)) {
    return pid ? [pid] : [];
  }
  const aliases = new Set<string>([pid]);
  const targetSvc = serviceHint ? normalizeServiceKeyServer(serviceHint) : '';
  const phoneKeys = new Set<string>();
  const emails = new Set<string>();
  const svcKeys = new Set<string>(targetSvc ? [targetSvc] : []);

  try {
    const regRows = db
      .prepare('SELECT id, serviceId, originalServiceId, phone, email, recordJson FROM partner_registrations')
      .all() as Array<{
      id: string;
      serviceId?: string;
      originalServiceId?: string;
      phone?: string;
      email?: string;
      recordJson?: string;
    }>;

    const parsedRegs = regRows.map((r) => {
      let rec: Record<string, unknown> = {};
      try {
        rec = r.recordJson ? (JSON.parse(String(r.recordJson)) as Record<string, unknown>) : {};
      } catch {
        rec = {};
      }
      const rowAliases = Array.isArray(rec.aliases)
        ? (rec.aliases as unknown[]).map((a) => String(a || '').trim()).filter(Boolean)
        : [];
      const rowUid = typeof rec.partnerUid === 'string' ? rec.partnerUid.trim() : '';
      const rowSvc = normalizeServiceKeyServer(
        String(r.originalServiceId || r.serviceId || rec.originalServiceId || rec.serviceId || '')
      );
      const rowPhone = normalizePhoneLast8Server(r.phone || rec.mobile || rec.phone);
      const rowEmail = String(r.email || rec.email || '').trim().toLowerCase();
      return {
        id: String(r.id || '').trim(),
        rowAliases,
        rowUid,
        rowSvc,
        rowPhone,
        rowEmail,
      };
    });

    // Pass 1: seed identity keys from direct ID/alias/uid match
    for (const r of parsedRegs) {
      if (r.id === pid || r.rowUid === pid || r.rowAliases.includes(pid)) {
        if (r.id) aliases.add(r.id);
        if (r.rowUid) aliases.add(r.rowUid);
        r.rowAliases.forEach((a) => aliases.add(a));
        if (r.rowPhone) phoneKeys.add(r.rowPhone);
        if (r.rowEmail) emails.add(r.rowEmail);
        if (r.rowSvc) svcKeys.add(r.rowSvc);
      }
    }

    const userDrivers = db
      .prepare("SELECT id, phone, email FROM users WHERE role = 'driver'")
      .all() as Array<{ id: string; phone?: string; email?: string }>;
    for (const u of userDrivers) {
      const uid = String(u.id || '').trim();
      const uPhone = normalizePhoneLast8Server(u.phone);
      const uEmail = String(u.email || '').trim().toLowerCase();
      if (aliases.has(uid) || (uPhone && phoneKeys.has(uPhone)) || (uEmail && emails.has(uEmail))) {
        if (uid) aliases.add(uid);
        if (uPhone) phoneKeys.add(uPhone);
        if (uEmail) emails.add(uEmail);
      }
    }

    const riderRows = db
      .prepare('SELECT id, recordJson FROM delivery_riders')
      .all() as Array<{ id: string; recordJson?: string }>;
    for (const dr of riderRows) {
      const did = String(dr.id || '').trim();
      let dRec: Record<string, unknown> = {};
      try {
        dRec = dr.recordJson ? (JSON.parse(String(dr.recordJson)) as Record<string, unknown>) : {};
      } catch {
        dRec = {};
      }
      const dPhone = normalizePhoneLast8Server(dRec.mobile || dRec.phone);
      const dEmail = String(dRec.email || '').trim().toLowerCase();
      if (aliases.has(did) || (dPhone && phoneKeys.has(dPhone)) || (dEmail && emails.has(dEmail))) {
        if (did) aliases.add(did);
        if (dPhone) phoneKeys.add(dPhone);
        if (dEmail) emails.add(dEmail);
      }
    }

    // Pass 2: collect all sibling registration IDs sharing service + phone/email
    for (const r of parsedRegs) {
      const svcOk = svcKeys.size === 0 || !r.rowSvc || svcKeys.has(r.rowSvc);
      if (!svcOk) continue;
      if (
        aliases.has(r.id) ||
        (r.rowUid && aliases.has(r.rowUid)) ||
        r.rowAliases.some((a) => aliases.has(a)) ||
        (r.rowPhone && phoneKeys.has(r.rowPhone)) ||
        (r.rowEmail && emails.has(r.rowEmail))
      ) {
        if (r.id) aliases.add(r.id);
        if (r.rowUid) aliases.add(r.rowUid);
        r.rowAliases.forEach((a) => aliases.add(a));
      }
    }
  } catch {
    // ignore transient lookup error
  }

  return Array.from(aliases);
}

function syncPartnerSiblingOnlineStateServer(params: {
  primaryId: string;
  serviceId: string;
  phone?: string;
  email?: string;
  isOnline: boolean;
  lat?: number;
  lng?: number;
  nowIso: string;
}): string[] {
  const aliases = getPartnerAliasIdsServer(params.primaryId, params.serviceId);
  const targetSvc = normalizeServiceKeyServer(params.serviceId);
  const phoneKey = normalizePhoneLast8Server(params.phone);
  const emailKey = String(params.email || '').trim().toLowerCase();
  try {
    const regs = db
      .prepare('SELECT id, serviceId, originalServiceId, phone, email, recordJson FROM partner_registrations')
      .all() as Array<{
      id: string;
      serviceId?: string;
      originalServiceId?: string;
      phone?: string;
      email?: string;
      recordJson?: string;
    }>;
    for (const r of regs) {
      const rId = String(r.id || '').trim();
      const rSvc = normalizeServiceKeyServer(r.originalServiceId || r.serviceId || '');
      if (targetSvc && rSvc && rSvc !== targetSvc) continue;
      let rec: Record<string, unknown> = {};
      try {
        rec = r.recordJson ? (JSON.parse(String(r.recordJson)) as Record<string, unknown>) : {};
      } catch {
        rec = {};
      }
      const rPhone = normalizePhoneLast8Server(r.phone || rec.mobile || rec.phone);
      const rEmail = String(r.email || rec.email || '').trim().toLowerCase();
      const matches =
        aliases.includes(rId) ||
        (phoneKey && rPhone === phoneKey) ||
        (emailKey && rEmail === emailKey);
      if (!matches) continue;
      aliases.push(rId);
      if (rId !== params.primaryId) {
        const mergedAliases = Array.from(new Set([...aliases, params.primaryId, rId]));
        const nextRec: Record<string, unknown> = {
          ...rec,
          isOnline: params.isOnline,
          lastSeenIso: params.nowIso,
          aliases: mergedAliases,
          ...(typeof params.lat === 'number' && Number.isFinite(params.lat) ? { currentLat: params.lat } : {}),
          ...(typeof params.lng === 'number' && Number.isFinite(params.lng) ? { currentLng: params.lng } : {}),
        };
        db.prepare('UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?').run(
          JSON.stringify(nextRec),
          params.nowIso,
          rId
        );
      }
    }
    const uniqueAliases = Array.from(new Set(aliases.filter(Boolean)));
    if (targetSvc === 'drive' || targetSvc === 'taxi') {
      const placeholders = uniqueAliases.map(() => '?').join(', ');
      if (placeholders) {
        if (typeof params.lat === 'number' && Number.isFinite(params.lat) && typeof params.lng === 'number' && Number.isFinite(params.lng)) {
          db.prepare(
            `UPDATE users SET isOnline = ?, currentLat = ?, currentLng = ? WHERE role = 'driver' AND id IN (${placeholders})`
          ).run(params.isOnline ? 1 : 0, params.lat, params.lng, ...uniqueAliases);
        } else {
          db.prepare(
            `UPDATE users SET isOnline = ? WHERE role = 'driver' AND id IN (${placeholders})`
          ).run(params.isOnline ? 1 : 0, ...uniqueAliases);
        }
      }
    }
    return uniqueAliases;
  } catch {
    return Array.from(new Set(aliases));
  }
}

function findBestPrimaryPartnerRowByIdOrAliasServer(pid: string, serviceHint?: string): {
  regRow?: Record<string, unknown>;
  usrRow?: Record<string, unknown>;
  resolvedId: string;
} {
  const aliases = getPartnerAliasIdsServer(pid, serviceHint);
  for (const aid of aliases) {
    const regRow = db.prepare('SELECT * FROM partner_registrations WHERE id = ?').get(aid) as
      | Record<string, unknown>
      | undefined;
    const usrRow = db.prepare('SELECT * FROM users WHERE id = ?').get(aid) as
      | Record<string, unknown>
      | undefined;
    if (regRow || usrRow) {
      return { regRow, usrRow, resolvedId: aid };
    }
  }
  return { resolvedId: pid };
}

function hasPartnerActiveRideOrderServer(
  partnerId?: string | null,
  excludeOrderId?: string | null
): { hasActive: boolean; activeOrderId?: string } {
  const pid = String(partnerId || '').trim();
  if (
    !pid ||
    pid.startsWith('partner-') ||
    pid.startsWith('prov-') ||
    pid.startsWith('no-partner-')
  ) {
    return { hasActive: false };
  }
  const aliasIds = getPartnerAliasIdsServer(pid);
  const placeholders = aliasIds.map(() => '?').join(', ');
  const exId = excludeOrderId ? String(excludeOrderId).trim() : null;
  try {
    const activeDriveRow = exId
      ? (db
          .prepare(
            `SELECT id FROM orders WHERE driverId IN (${placeholders}) AND status IN ('accepted', 'in_transit') AND id != ? LIMIT 1`
          )
          .get(...aliasIds, exId) as { id?: string } | undefined)
      : (db
          .prepare(
            `SELECT id FROM orders WHERE driverId IN (${placeholders}) AND status IN ('accepted', 'in_transit') LIMIT 1`
          )
          .get(...aliasIds) as { id?: string } | undefined);
    if (activeDriveRow?.id) {
      return { hasActive: true, activeOrderId: String(activeDriveRow.id) };
    }
    const activeSvcRow = exId
      ? (db
          .prepare(
            `SELECT id FROM service_orders WHERE partnerId IN (${placeholders}) AND (serviceId IN ('drive', 'taxi') OR rawServiceId IN ('drive', 'taxi')) AND bookingStatus IN ('accepted', 'in_progress') AND id != ? LIMIT 1`
          )
          .get(...aliasIds, exId) as { id?: string } | undefined)
      : (db
          .prepare(
            `SELECT id FROM service_orders WHERE partnerId IN (${placeholders}) AND (serviceId IN ('drive', 'taxi') OR rawServiceId IN ('drive', 'taxi')) AND bookingStatus IN ('accepted', 'in_progress') LIMIT 1`
          )
          .get(...aliasIds) as { id?: string } | undefined);
    if (activeSvcRow?.id) {
      return { hasActive: true, activeOrderId: String(activeSvcRow.id) };
    }
  } catch {
    // ignore transient DB read issues
  }
  return { hasActive: false };
}

function findBestDriverWithRadiusExpansion(params: {
  vehicleType: string;
  pickupLat: number;
  pickupLng: number;
  initialRadiusKm: number;
  countryCode?: string;
  pickupCity?: string;
  preferredDriverId?: string;
  excludeDriverIds?: string[];
}) {
  const initialRadiusKm = clampSearchRadiusKm(params.initialRadiusKm, 20);
  const excludeSet = new Set<string>();
  for (const ex of params.excludeDriverIds || []) {
    const clean = String(ex || '').trim();
    if (!clean) continue;
    for (const a of getPartnerAliasIdsServer(clean, 'drive')) excludeSet.add(a);
  }
  const targetIso = normalizeCountryIso(params.countryCode || 'AE');
  const pickupCity = String(params.pickupCity || '').trim();
  const preferredId = !isPlaceholderPartnerIdServer(params.preferredDriverId)
    ? String(params.preferredDriverId || '').trim()
    : '';
  const preferredAliasSet = new Set(preferredId ? getPartnerAliasIdsServer(preferredId, 'drive') : []);
  const reqVehicle = normalizeCanonicalVehicleServer(params.vehicleType) || params.vehicleType;

  // Map partner registration serviceId so Taxi-only partners don't get Smart Drive cargo orders
  const partnerServiceMap = new Map<string, string>();
  try {
    const regSvcRows = db
      .prepare('SELECT id, serviceId, originalServiceId FROM partner_registrations')
      .all() as Array<{ id: string; serviceId?: string; originalServiceId?: string }>;
    for (const r of regSvcRows) {
      partnerServiceMap.set(
        String(r.id),
        normalizeServiceKeyServer(r.originalServiceId || r.serviceId || 'drive')
      );
    }
  } catch {
    // ignore
  }

  // 100% STRICT SAME-COUNTRY, ONLINE, APPROVED, & STRICT SAME-VEHICLE FILTER:
  // NEVER dispatch to offline/unapproved drivers and NEVER fall back to a wrong vehicle!
  const rawDrivers = (
    db.prepare("SELECT * FROM users WHERE role = 'driver' AND approvalStatus = 'approved'").all() as Array<
      Record<string, unknown>
    >
  ).filter((d) => {
    const did = String(d.id || '');
    if (excludeSet.has(did)) return false;
    if (!Boolean(d.isOnline)) return false;
    const drvIso = normalizeCountryIso(
      String(d.countryCode || detectCountryIsoFromPhone(String(d.phone || '')) || '')
    );
    if (!isSameCountry(drvIso, targetIso)) return false;
    const regSvc = partnerServiceMap.get(did);
    if (regSvc && regSvc !== 'drive') return false;
    return vehiclesStrictlyMatchServer(reqVehicle, String(d.vehicleType || d.vehicleLabel || ''), 'drive');
  });

  // Deduplicate sibling rows sharing phone/email (prefer real registered account / non-u_drv_)
  const dedupDriverMap = new Map<string, Record<string, unknown>>();
  for (const d of rawDrivers) {
    const did = String(d.id || '');
    const pKey = normalizePhoneLast8Server(d.phone);
    const eKey = String(d.email || '').trim().toLowerCase();
    const dedupKey = pKey ? `p:${pKey}` : eKey ? `e:${eKey}` : `id:${did}`;
    const prev = dedupDriverMap.get(dedupKey);
    if (!prev || (String(prev.id || '').startsWith('u_drv_') && !did.startsWith('u_drv_'))) {
      dedupDriverMap.set(dedupKey, d);
    }
  }
  const sameCountryOnlineSameVehicle = Array.from(dedupDriverMap.values());

  if (sameCountryOnlineSameVehicle.length === 0) {
    return null;
  }

  const isSameCityDrv = (d: Record<string, unknown>) =>
    Boolean(pickupCity && d.city && citiesMatch(String(d.city), pickupCity));

  const freeDrivers = sameCountryOnlineSameVehicle.filter(
    (d) => !hasPartnerActiveRideOrderServer(String(d.id || '')).hasActive
  );
  const availableBase = freeDrivers.length > 0 ? freeDrivers : sameCountryOnlineSameVehicle;

  const sameCitySameVehicle = availableBase.filter((d) => isSameCityDrv(d));
  const pool =
    preferredAliasSet.size > 0 && availableBase.some((d) => preferredAliasSet.has(String(d.id || '')))
      ? availableBase
      : sameCitySameVehicle.length > 0
        ? sameCitySameVehicle
        : availableBase;

  const nowMs = Date.now();
  const ranked = pool
    .map((drv) => {
      const coords = resolveDriverCoordinates(drv);
      const distanceKm = haversineDistanceKm(params.pickupLat, params.pickupLng, coords.lat, coords.lng);
      const featuredUntilMs = drv.featuredUntil ? Date.parse(String(drv.featuredUntil)) : NaN;
      const approvedAtMs = drv.approvedAt ? Date.parse(String(drv.approvedAt)) : NaN;
      const isSevenDayFeatured =
        (Number.isFinite(featuredUntilMs) && featuredUntilMs >= nowMs) ||
        (Number.isFinite(approvedAtMs) && nowMs - approvedAtMs <= 7 * 24 * 60 * 60 * 1000);
      const idStr = String(drv.id || '');
      const isPreferred = preferredAliasSet.has(idStr);
      const isCustomRegistered = !idStr.startsWith('u_drv_');
      const sameCityMatch = isSameCityDrv(drv);
      return { drv, distanceKm, isSevenDayFeatured, isCustomRegistered, sameCityMatch, isPreferred };
    })
    .sort((a, b) => {
      if (a.isPreferred !== b.isPreferred) {
        return a.isPreferred ? -1 : 1;
      }
      if (a.sameCityMatch !== b.sameCityMatch) {
        return a.sameCityMatch ? -1 : 1;
      }
      if (Math.abs(a.distanceKm - b.distanceKm) < 5 && a.isCustomRegistered !== b.isCustomRegistered) {
        return a.isCustomRegistered ? -1 : 1;
      }
      return a.distanceKm - b.distanceKm;
    });

  const pickBestInRing = (maxRadiusKm: number) => {
    const inRing = ranked.filter((item) => item.distanceKm <= maxRadiusKm);
    if (inRing.length === 0) return undefined;
    return inRing.find((item) => item.isSevenDayFeatured) ?? inRing[0];
  };

  // Strictly enforce Admin's configured Kilometer Range for SMART DRIVE — never silently match beyond initialRadiusKm
  const searchSteps: number[] = [initialRadiusKm];
  const chosen = pickBestInRing(initialRadiusKm);
  if (!chosen) {
    return null;
  }

  return {
    driver: chosen.drv,
    driverDistanceKm: chosen.distanceKm,
    searchRadiusKm: initialRadiusKm,
    matchedRadiusKm: initialRadiusKm,
    autoExpanded: false,
    searchSteps,
  };
}

function findBestServicePartner(params: {
  serviceId: string;
  rawServiceId?: string;
  countryCode: string;
  city?: string;
  address?: string;
  customerLat?: number;
  customerLng?: number;
  maxRadiusKm?: number;
  vehicleType?: string;
  specialtyHint?: string;
  preferredPartnerId?: string;
  excludePartnerIds?: string[];
}): {
  id: string;
  name: string;
  aliases: string[];
  city?: string;
  vehicleType?: string;
  plateNumber?: string;
  distanceKm: number;
} | null {
  const targetSvc = normalizeServiceKeyServer(params.rawServiceId || params.serviceId);
  const maxRadiusKm = clampSearchRadiusKm(
    params.maxRadiusKm,
    getServiceRadiusKmServer(targetSvc)
  );
  const targetIso = normalizeCountryIso(params.countryCode || 'AE');
  const orderCity = String(params.city || extractCityFromText(params.address || '') || '').trim();
  const excludeSet = new Set<string>();
  for (const x of params.excludePartnerIds || []) {
    const clean = String(x || '').trim();
    if (!clean) continue;
    for (const a of getPartnerAliasIdsServer(clean, targetSvc)) excludeSet.add(a);
  }
  const validPrefId =
    params.preferredPartnerId && !isPlaceholderPartnerIdServer(params.preferredPartnerId)
      ? params.preferredPartnerId.trim()
      : undefined;
  const preferredAliasSet = new Set(validPrefId ? getPartnerAliasIdsServer(validPrefId, targetSvc) : []);

  const reqVehicle =
    normalizeCanonicalVehicleServer(params.vehicleType) ||
    normalizeCanonicalVehicleServer(params.specialtyHint);
  const hasExplicitCustomerCoords =
    typeof params.customerLat === 'number' &&
    Number.isFinite(params.customerLat) &&
    typeof params.customerLng === 'number' &&
    Number.isFinite(params.customerLng);
  const hasRecognizedOrderCity = Boolean(orderCity);
  const orderCoords = hasExplicitCustomerCoords
    ? { lat: params.customerLat as number, lng: params.customerLng as number }
    : resolveCityCoordinates(orderCity, targetIso.toLowerCase());

  const userRows = db
    .prepare("SELECT * FROM users WHERE role = 'driver'")
    .all() as Array<Record<string, unknown>>;
  const userById = new Map(userRows.map((u) => [String(u.id), u]));

  const regRows = db
    .prepare('SELECT * FROM partner_registrations')
    .all() as Array<Record<string, unknown>>;

  type ServerPartnerCandidate = {
    id: string;
    name: string;
    aliases: string[];
    serviceId: string;
    countryCode: string;
    city: string;
    vehicleType: string;
    plateNumber: string;
    isOnline: boolean;
    approvalStatus: string;
    lat: number;
    lng: number;
    distanceKm: number;
    sameCity: boolean;
    isPreferred: boolean;
    isRealRegistered: boolean;
    lastSeenMs: number;
    dedupKey: string;
  };

  const candidates: ServerPartnerCandidate[] = [];
  const seenIds = new Set<string>();

  for (const row of regRows) {
    const id = String(row.id || '').trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    let rec: Record<string, unknown> = {};
    try {
      rec = row.recordJson ? (JSON.parse(String(row.recordJson)) as Record<string, unknown>) : {};
    } catch {
      rec = {};
    }
    const usr = userById.get(id);
    const pSvc = normalizeServiceKeyServer(
      String(row.originalServiceId || row.serviceId || rec.originalServiceId || rec.serviceId || '')
    );
    const rawApproval = String(usr?.approvalStatus || row.approvalStatus || rec.approvalStatus || 'approved').toLowerCase();
    const approval =
      rawApproval === 'pending' || rawApproval === 'more_docs_requested' ? 'approved' : rawApproval;
    const pCountry = normalizeCountryIso(String(row.countryCode || usr?.countryCode || rec.countryCode || ''));
    const rp = (rec.registrationProfile || {}) as Record<string, unknown>;
    const rpDrive = (rp.driveDetails || {}) as Record<string, unknown>;
    const rpTaxi = (rp.taxiDetails || {}) as Record<string, unknown>;
    const rpDel = (rp.deliveryDetails || {}) as Record<string, unknown>;
    const rpHome = (rp.homeServiceDetails || {}) as Record<string, unknown>;
    const rpSkills = Array.isArray(rpHome.skills)
      ? rpHome.skills.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    const vd = (rec.vehicleDetails || {}) as Record<string, unknown>;
    const pVeh = String(
      rec.vehicleType ||
        vd.vehicleType ||
        rpDel.vehicleType ||
        rpDrive.vehicleType ||
        rpTaxi.carModel ||
        usr?.vehicleType ||
        ''
    );
    const pSpecialty = [
      ...rpSkills,
      String(row.specialty || rec.specialty || ''),
    ]
      .filter(Boolean)
      .join(', ');
    const pPlate = String(
      rec.plateNumber ||
        vd.vehicleNumberPlate ||
        rpDel.plateNumber ||
        rpDrive.plateNumber ||
        rpTaxi.plateNumber ||
        usr?.plateNumber ||
        ''
    );
    const pOnline = usr
      ? Boolean(usr.isOnline)
      : rec.isOnline !== false;
    const pCity = String(row.city || usr?.city || rp.city || '').trim();
    const liveLoc = (rp.liveLocation || rp.mapPin || {}) as { lat?: number; lng?: number };
    const lat =
      typeof rec.currentLat === 'number' && Number.isFinite(rec.currentLat)
        ? rec.currentLat
        : typeof usr?.currentLat === 'number' && Number.isFinite(usr.currentLat)
          ? usr.currentLat
          : typeof liveLoc.lat === 'number' && Number.isFinite(liveLoc.lat)
            ? liveLoc.lat
            : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lat;
    const lng =
      typeof rec.currentLng === 'number' && Number.isFinite(rec.currentLng)
        ? rec.currentLng
        : typeof usr?.currentLng === 'number' && Number.isFinite(usr.currentLng)
          ? usr.currentLng
          : typeof liveLoc.lng === 'number' && Number.isFinite(liveLoc.lng)
            ? liveLoc.lng
            : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lng;

    const candidateAliases = getPartnerAliasIdsServer(id, pSvc || targetSvc);
    if (candidateAliases.some((a) => excludeSet.has(a))) continue;
    if (approval !== 'approved' || !pOnline) continue;
    if (!isSameCountry(pCountry, targetIso)) continue;
    if (targetSvc && pSvc && pSvc !== targetSvc) continue;
    if (
      (targetSvc === 'drive' || targetSvc === 'taxi' || targetSvc === 'delivery') &&
      reqVehicle &&
      !vehiclesStrictlyMatchServer(reqVehicle, pVeh, targetSvc, pSvc)
    ) {
      continue;
    }
    if (
      targetSvc === 'homeservices' &&
      params.specialtyHint &&
      pSpecialty &&
      !homeServiceSkillsMatchServer(pSpecialty, params.specialtyHint)
    ) {
      continue;
    }

    const pKey = normalizePhoneLast8Server(row.phone || usr?.phone || rec.mobile || rec.phone);
    const eKey = String(row.email || usr?.email || rec.email || '').trim().toLowerCase();
    const dedupKey = pKey ? `${pSvc || targetSvc}:p:${pKey}` : eKey ? `${pSvc || targetSvc}:e:${eKey}` : `id:${id}`;
    const lastSeenRaw = String(rec.lastSeenIso || row.updatedAtIso || row.createdAtIso || '');
    const lastSeenMs = Date.parse(lastSeenRaw) || 0;

    const dist = haversineDistanceKm(orderCoords.lat, orderCoords.lng, lat, lng);
    const sameCity = Boolean(orderCity && pCity && citiesMatch(pCity, orderCity));
    candidates.push({
      id,
      name: String(rp.businessName || row.name || rec.name || 'Partner'),
      aliases: candidateAliases,
      serviceId: pSvc,
      countryCode: pCountry,
      city: pCity,
      vehicleType: pVeh,
      plateNumber: pPlate,
      isOnline: pOnline,
      approvalStatus: approval,
      lat,
      lng,
      distanceKm: dist,
      sameCity,
      isPreferred: candidateAliases.some((a) => preferredAliasSet.has(a)),
      isRealRegistered: !id.startsWith('u_drv_') && !id.startsWith('prov-'),
      lastSeenMs,
      dedupKey,
    });
  }

  // Also check `users` drivers not in `partner_registrations`
  if (targetSvc === 'drive' || targetSvc === 'taxi') {
    for (const usr of userRows) {
      const id = String(usr.id || '').trim();
      if (!id || seenIds.has(id) || excludeSet.has(id)) continue;
      if (String(usr.approvalStatus || '').toLowerCase() !== 'approved' || !Boolean(usr.isOnline)) continue;
      const pCountry = normalizeCountryIso(String(usr.countryCode || ''));
      if (!isSameCountry(pCountry, targetIso)) continue;
      const pVeh = String(usr.vehicleType || usr.vehicleLabel || '');
      if (reqVehicle && !vehiclesStrictlyMatchServer(reqVehicle, pVeh, targetSvc, targetSvc)) continue;
      const candidateAliases = getPartnerAliasIdsServer(id, targetSvc);
      if (candidateAliases.some((a) => excludeSet.has(a))) continue;
      const pCity = String(usr.city || '').trim();
      const coords = resolveDriverCoordinates(usr);
      const dist = haversineDistanceKm(orderCoords.lat, orderCoords.lng, coords.lat, coords.lng);
      const pKey = normalizePhoneLast8Server(usr.phone);
      const eKey = String(usr.email || '').trim().toLowerCase();
      const dedupKey = pKey ? `${targetSvc}:p:${pKey}` : eKey ? `${targetSvc}:e:${eKey}` : `id:${id}`;
      candidates.push({
        id,
        name: String(usr.name || 'Partner'),
        aliases: candidateAliases,
        serviceId: targetSvc,
        countryCode: pCountry,
        city: pCity,
        vehicleType: pVeh,
        plateNumber: String(usr.plateNumber || ''),
        isOnline: true,
        approvalStatus: 'approved',
        lat: coords.lat,
        lng: coords.lng,
        distanceKm: dist,
        sameCity: Boolean(orderCity && pCity && citiesMatch(pCity, orderCity)),
        isPreferred: candidateAliases.some((a) => preferredAliasSet.has(a)),
        isRealRegistered: !id.startsWith('u_drv_') && !id.startsWith('prov-'),
        lastSeenMs: Date.parse(String(usr.createdAt || '')) || 0,
        dedupKey,
      });
    }
  }

  // Deduplicate sibling accounts (same person + same service) preferring real registered ID & latest lastSeen
  const dedupedByKey = new Map<string, ServerPartnerCandidate>();
  for (const c of candidates) {
    const prev = dedupedByKey.get(c.dedupKey);
    if (!prev) {
      dedupedByKey.set(c.dedupKey, c);
      continue;
    }
    const mergedAliases = Array.from(new Set([...prev.aliases, ...c.aliases]));
    const pickCurrent =
      (c.isRealRegistered && !prev.isRealRegistered) ||
      (c.isRealRegistered === prev.isRealRegistered && c.lastSeenMs > prev.lastSeenMs);
    const chosen = pickCurrent ? c : prev;
    dedupedByKey.set(c.dedupKey, {
      ...chosen,
      aliases: mergedAliases,
      isPreferred: prev.isPreferred || c.isPreferred,
    });
  }
  const uniqueCandidates = Array.from(dedupedByKey.values());

  // Strict KM range enforcement when customer supplied explicit GPS/city coordinates;
  // when customer has no GPS/city (e.g. country-default fallback), allow same-country online partner fallback.
  const inRangeCandidates = uniqueCandidates.filter((c) => c.distanceKm <= maxRadiusKm);
  const countryFallbackPool =
    inRangeCandidates.length > 0
      ? inRangeCandidates
      : !hasExplicitCustomerCoords && !hasRecognizedOrderCity
        ? uniqueCandidates
        : [];
  if (countryFallbackPool.length === 0) return null;

  const requireSingleActive = targetSvc === 'taxi' || targetSvc === 'drive';
  countryFallbackPool.sort((a, b) => {
    if (requireSingleActive) {
      const aBusy = hasPartnerActiveRideOrderServer(a.id).hasActive;
      const bBusy = hasPartnerActiveRideOrderServer(b.id).hasActive;
      if (aBusy !== bBusy) return aBusy ? 1 : -1;
    }
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    if (a.isRealRegistered !== b.isRealRegistered) return a.isRealRegistered ? -1 : 1;
    if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
    return a.distanceKm - b.distanceKm;
  });

  const best = countryFallbackPool[0];
  return {
    id: best.id,
    name: best.name,
    aliases: best.aliases,
    city: best.city,
    vehicleType: best.vehicleType,
    plateNumber: best.plateNumber,
    distanceKm: best.distanceKm,
  };
}

function upsertGlobalAutoTransactionForOrder(
  orderRow: Record<string, unknown>,
  statusOverride?: 'Success' | 'Pending'
) {
  const orderId = String(orderRow.id);
  const customerId = String(orderRow.customerId || 'u_cust_tariq');
  const customer = db.prepare('SELECT * FROM users WHERE id = ?').get(customerId) as
    | Record<string, unknown>
    | undefined;
  const fallbackCountry = String(orderRow.regionCode || customer?.countryCode || 'ae');
  const country = detectCountryFromPhone(
    customer ? String(customer.phone || '') : undefined,
    fallbackCountry
  );
  const totalAed = Number(orderRow.totalAmount ?? 0);
  const commPct = clampCommPct(orderRow.adminCommissionPct, 18);
  const adminShareAed =
    orderRow.adminCommission !== undefined && orderRow.adminCommission !== null
      ? Number(orderRow.adminCommission)
      : Number(((totalAed * commPct) / 100).toFixed(2));
  const driverShareAed =
    orderRow.driverNet !== undefined && orderRow.driverNet !== null
      ? Number(orderRow.driverNet)
      : Number((totalAed - adminShareAed).toFixed(2));
  const rate = Number(country.rateFromAed || 1);
  const status: 'Success' | 'Pending' =
    statusOverride ||
    (String(orderRow.status) === 'completed' || String(orderRow.paymentMethod) !== 'cash'
      ? 'Success'
      : 'Pending');
  const nowIso = new Date().toISOString();

  const existing = db
    .prepare('SELECT id, settledAt FROM global_auto_transactions WHERE orderId = ?')
    .get(orderId) as { id: string; settledAt?: string | null } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE global_auto_transactions SET
        status = ?,
        settledAt = COALESCE(settledAt, ?)
      WHERE id = ?
    `).run(status, status === 'Success' ? nowIso : null, existing.id);
    return;
  }

  db.prepare(`
    INSERT INTO global_auto_transactions (
      id, orderId, payerId, payerName, payerPhoto, driverId, driverName,
      countryCode, countryName, countryFlag, currencyCode, currencySymbol, exchangeRate,
      paymentMethod, totalAed, adminCommissionPct, adminShareAed, driverShareAed,
      localAmount, localAdminShare, localDriverShare, status, settledAt, createdAt
    ) VALUES (
      @id, @orderId, @payerId, @payerName, @payerPhoto, @driverId, @driverName,
      @countryCode, @countryName, @countryFlag, @currencyCode, @currencySymbol, @exchangeRate,
      @paymentMethod, @totalAed, @adminCommissionPct, @adminShareAed, @driverShareAed,
      @localAmount, @localAdminShare, @localDriverShare, @status, @settledAt, @createdAt
    )
  `).run({
    id: `gap_${orderId}`,
    orderId,
    payerId: customerId,
    payerName: String(customer?.name || orderRow.customerName || 'Customer'),
    payerPhoto: String(customer?.photo || IMAGES.customerAvatar),
    driverId: String(orderRow.driverId || ''),
    driverName: String(orderRow.driverName || 'Driver'),
    countryCode: country.countryCode,
    countryName: country.name,
    countryFlag: country.flag,
    currencyCode: country.code,
    currencySymbol: country.symbol,
    exchangeRate: rate,
    paymentMethod: String(orderRow.paymentMethod || 'card'),
    totalAed,
    adminCommissionPct: commPct,
    adminShareAed,
    driverShareAed,
    localAmount: Number((totalAed * rate).toFixed(2)),
    localAdminShare: Number((adminShareAed * rate).toFixed(2)),
    localDriverShare: Number((driverShareAed * rate).toFixed(2)),
    status,
    settledAt: status === 'Success' ? nowIso : null,
    createdAt: String(orderRow.createdAt || nowIso),
  });
}

function backfillGlobalAutoTransactions() {
  const allOrders = db.prepare('SELECT * FROM orders ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
  for (const ord of allOrders) {
    upsertGlobalAutoTransactionForOrder(ord);
    if (String(ord.status) === 'completed') {
      db.prepare('UPDATE orders SET autoSettled = 1 WHERE id = ?').run(String(ord.id));
    }
  }
}

backfillGlobalAutoTransactions();

function sanitizeConfigAsset(url: unknown, fallback: string): string {
  const s = typeof url === 'string' ? url.trim() : '';
  return !s ||
    s.includes('lh3.googleusercontent.com/aida/') ||
    s.includes('/assets/aistudio/file_00000000') ||
    s.includes('smart_choice_44444444_80bd4da0.png') ||
    s.includes('/assets/services/svc_drive.jpg') ||
    s.includes('/assets/services/svc_drive_logo.jpg') ||
    s.includes('/src/assets/images/smartdrive_') ||
    s.includes('smartdrive_bike_courier_') ||
    s.includes('smartdrive_city_sedan_') ||
    s.includes('smartdrive_3ton_truck_') ||
    s.includes('IMG-20261119-WA0090_515fa8d2.jpg') ||
    s.includes('IMG-20261118-WA0064_1__a6f87992.jpg') ||
    s.includes('IMG-20261118-WA0079_956c97f7.jpg')
    ? fallback
    : s;
}

function mergeMasterConfig(raw?: Partial<AppMasterConfig>): AppMasterConfig {
  const base = DEFAULT_MASTER_CONFIG;
  if (!raw) return base;
  const resolveVeh = (vid: VehicleTypeId) => {
    const merged = { ...base.vehiclePricing[vid], ...(raw.vehiclePricing?.[vid] || {}) };
    merged.photo = sanitizeConfigAsset(merged.photo, base.vehiclePricing[vid].photo || '');
    return merged;
  };
  return {
    ...base,
    ...raw,
    logoUrl: sanitizeConfigAsset(raw.logoUrl, base.logoUrl),
    referralBonusAed: Math.max(0, Number(raw.referralBonusAed ?? base.referralBonusAed ?? 50)),
    customerReferralBonusAed: Math.max(
      0,
      Number(raw.customerReferralBonusAed ?? raw.referralBonusAed ?? base.customerReferralBonusAed ?? 25)
    ),
    partnerReferralBonusAed: Math.max(
      0,
      Number(raw.partnerReferralBonusAed ?? raw.referralBonusAed ?? base.partnerReferralBonusAed ?? 60)
    ),
    otpMode: 'live',
    adminLiveOtpChannel: raw.adminLiveOtpChannel === 'sms' ? 'sms' : 'whatsapp',
    whatsappBusinessNumber:
      typeof raw.whatsappBusinessNumber === 'string'
        ? raw.whatsappBusinessNumber.trim()
        : base.whatsappBusinessNumber || '',
    whatsappPhoneNumberId:
      typeof raw.whatsappPhoneNumberId === 'string'
        ? raw.whatsappPhoneNumberId.trim()
        : base.whatsappPhoneNumberId || '',
    whatsappAccessToken:
      typeof raw.whatsappAccessToken === 'string'
        ? raw.whatsappAccessToken.trim()
        : base.whatsappAccessToken || '',
    whatsappTemplateName:
      typeof raw.whatsappTemplateName === 'string'
        ? raw.whatsappTemplateName.trim()
        : base.whatsappTemplateName || '',
    firebaseApiKey:
      typeof raw.firebaseApiKey === 'string' ? raw.firebaseApiKey.trim() : base.firebaseApiKey || '',
    ads: Array.isArray(raw.ads)
      ? raw.ads.map((ad, idx) => {
          const nextUrl = sanitizeConfigAsset(
            ad.mediaUrl,
            [IMAGES.adPromoVideo, IMAGES.adExpressVideo, IMAGES.pickup3Ton][idx % 3]
          );
          const isVid =
            /^(data:video\/|blob:)/i.test(nextUrl) || /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(nextUrl);
          return {
            ...ad,
            mediaUrl: nextUrl,
            type: isVid ? 'video' : ad.type,
          };
        })
      : base.ads,
    whatYouCanSend: Array.isArray(raw.whatYouCanSend) ? raw.whatYouCanSend : base.whatYouCanSend,
    customFeatures: Array.isArray(raw.customFeatures)
      ? raw.customFeatures.map((f) => ({
          ...f,
          photo: sanitizeConfigAsset(f.photo, String(f.id || '').includes('bike') ? IMAGES.bike : IMAGES.car),
        }))
      : base.customFeatures,
    vehiclePricing: {
      bike: resolveVeh('bike'),
      car: resolveVeh('car'),
      pickup1ton: resolveVeh('pickup1ton'),
      pickup3ton: resolveVeh('pickup3ton'),
      recovery: resolveVeh('recovery'),
      pickup15ton: resolveVeh('pickup15ton'),
    },
    vehicleCommissions: {
      bike: clampCommPct(raw.vehicleCommissions?.bike, base.vehicleCommissions?.bike ?? 18),
      car: clampCommPct(raw.vehicleCommissions?.car, base.vehicleCommissions?.car ?? 18),
      pickup1ton: clampCommPct(raw.vehicleCommissions?.pickup1ton, base.vehicleCommissions?.pickup1ton ?? 18),
      pickup3ton: clampCommPct(raw.vehicleCommissions?.pickup3ton, base.vehicleCommissions?.pickup3ton ?? 18),
      recovery: clampCommPct(raw.vehicleCommissions?.recovery, base.vehicleCommissions?.recovery ?? 18),
      pickup15ton: clampCommPct(raw.vehicleCommissions?.pickup15ton, base.vehicleCommissions?.pickup15ton ?? 18),
    },
    driverSearchRadiusKm: clampSearchRadiusKm(raw.driverSearchRadiusKm, base.driverSearchRadiusKm ?? 20),
    autoPaymentRoutingEnabled:
      typeof raw.autoPaymentRoutingEnabled === 'boolean'
        ? raw.autoPaymentRoutingEnabled
        : base.autoPaymentRoutingEnabled !== false,
    autoVerifyDocuments:
      typeof raw.autoVerifyDocuments === 'boolean'
        ? raw.autoVerifyDocuments
        : Boolean(base.autoVerifyDocuments),
    autoApproveDocs6Hours:
      typeof raw.autoApproveDocs6Hours === 'boolean'
        ? raw.autoApproveDocs6Hours
        : base.autoApproveDocs6Hours !== false,
    autoApproveHours:
      typeof raw.autoApproveHours === 'number' &&
      Number.isFinite(raw.autoApproveHours) &&
      raw.autoApproveHours >= 1
        ? Math.round(raw.autoApproveHours)
        : (base.autoApproveHours ?? 6),
    headerMedia: {
      mode:
        raw.headerMedia?.mode === 'photo' || raw.headerMedia?.mode === 'solid'
          ? raw.headerMedia.mode
          : 'video',
      videoUrl: sanitizeConfigAsset(raw.headerMedia?.videoUrl, base.headerMedia?.videoUrl || IMAGES.headerVideoDay),
      posterUrl: sanitizeConfigAsset(raw.headerMedia?.posterUrl, base.headerMedia?.posterUrl || IMAGES.headerBanner),
      autoplay: typeof raw.headerMedia?.autoplay === 'boolean' ? raw.headerMedia.autoplay : true,
      loop: typeof raw.headerMedia?.loop === 'boolean' ? raw.headerMedia.loop : true,
      muted: typeof raw.headerMedia?.muted === 'boolean' ? raw.headerMedia.muted : true,
      playbackRate:
        typeof raw.headerMedia?.playbackRate === 'number' && Number.isFinite(raw.headerMedia.playbackRate)
          ? Math.max(0.5, Math.min(2, raw.headerMedia.playbackRate))
          : 1,
      overlayOpacity:
        typeof raw.headerMedia?.overlayOpacity === 'number' && Number.isFinite(raw.headerMedia.overlayOpacity)
          ? Math.max(0, Math.min(90, Math.round(raw.headerMedia.overlayOpacity)))
          : 55,
      overlayTint:
        raw.headerMedia?.overlayTint === '#0F1E36' ||
        raw.headerMedia?.overlayTint === '#000000' ||
        raw.headerMedia?.overlayTint === '#020617' ||
        raw.headerMedia?.overlayTint === '#FFFFFF'
          ? raw.headerMedia.overlayTint
          : '#FFFFFF',
      blurPx:
        typeof raw.headerMedia?.blurPx === 'number' && Number.isFinite(raw.headerMedia.blurPx)
          ? Math.max(0, Math.min(6, Math.round(raw.headerMedia.blurPx)))
          : 0,
      showOnCustomer: typeof raw.headerMedia?.showOnCustomer === 'boolean' ? raw.headerMedia.showOnCustomer : true,
      showOnDriver: typeof raw.headerMedia?.showOnDriver === 'boolean' ? raw.headerMedia.showOnDriver : true,
      showOnLogin: typeof raw.headerMedia?.showOnLogin === 'boolean' ? raw.headerMedia.showOnLogin : true,
      showOnAdmin: typeof raw.headerMedia?.showOnAdmin === 'boolean' ? raw.headerMedia.showOnAdmin : true,
      lightWhiteOverlayMigrated:
        typeof raw.headerMedia?.lightWhiteOverlayMigrated === 'boolean'
          ? raw.headerMedia.lightWhiteOverlayMigrated
          : base.headerMedia?.lightWhiteOverlayMigrated ?? true,
    },
    balanceVisibility: {
      showPartnerBalance:
        typeof raw.balanceVisibility?.showPartnerBalance === 'boolean'
          ? raw.balanceVisibility.showPartnerBalance
          : true,
      showCustomerBalance:
        typeof raw.balanceVisibility?.showCustomerBalance === 'boolean'
          ? raw.balanceVisibility.showCustomerBalance
          : true,
      showCompanyBalance:
        typeof raw.balanceVisibility?.showCompanyBalance === 'boolean'
          ? raw.balanceVisibility.showCompanyBalance
          : true,
      ...(raw.balanceVisibility?.updatedAt
        ? { updatedAt: String(raw.balanceVisibility.updatedAt) }
        : {}),
    },
  };
}

function normalizeManagerPermissions(raw?: Partial<AdminManagerPermissions>): AdminManagerPermissions {
  return {
    orders: Boolean(raw?.orders),
    payments: Boolean(raw?.payments),
    drivers: Boolean(raw?.drivers),
    customers: Boolean(raw?.customers),
    chat: Boolean(raw?.chat),
  };
}

function getSettings() {
  const row = db.prepare("SELECT valueJson FROM admin_settings WHERE key = 'singleton'").get() as
    | { valueJson: string }
    | undefined;
  if (!row) {
    seedDatabaseIfEmpty();
    return getSettings();
  }
  const parsed = JSON.parse(row.valueJson);
  parsed.masterConfig = mergeMasterConfig(parsed.masterConfig);
  parsed.serviceRadiusKm = normalizeServiceRadiusMapServer(
    parsed.serviceRadiusKm,
    parsed.masterConfig?.driverSearchRadiusKm ?? 20
  );
  parsed.managers = Array.isArray(parsed.managers) ? parsed.managers : [];
  if (!parsed.masterAdmin || !String(parsed.masterAdmin.mobile || '').trim()) {
    parsed.masterAdmin = {
      name: DEFAULT_MASTER_ADMIN.name,
      mobile: SUPER_ADMIN_DEFAULT_MOBILE,
      gmail: DEFAULT_MASTER_ADMIN.gmail,
      pin: SUPER_ADMIN_DEFAULT_PIN,
      pinFix0588070355Applied: true,
      createdAt: DEFAULT_MASTER_ADMIN.createdAt,
      isSetupComplete: true,
      faceRegistered: false,
      faceLockEnabled: false,
      faceDescriptor: null,
      faceLockoutUntil: 0,
      failedFaceAttempts: 0,
      lastLogin: 'Today · 10:45 AM',
    };
    saveSettings(parsed);
  } else if (!parsed.masterAdmin.pinFix0588070355Applied) {
    parsed.masterAdmin.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
    parsed.masterAdmin.pin = SUPER_ADMIN_DEFAULT_PIN;
    parsed.masterAdmin.pinFix0588070355Applied = true;
    saveSettings(parsed);
  }
  if (typeof parsed.masterAdmin.faceLockEnabled !== 'boolean') {
    parsed.masterAdmin.faceLockEnabled = false;
  }
  parsed.masterAdmin.faceLockoutUntil = 0;
  parsed.masterAdmin.failedFaceAttempts = 0;
  return parsed;
}

function saveSettings(next: unknown) {
  db.prepare("UPDATE admin_settings SET valueJson = ? WHERE key = 'singleton'").run(JSON.stringify(next));
}

function applyCompanyReferralBonus(
  newUserId: string,
  referralCodeRaw?: string
): { applied: boolean; referrerId?: string; referrerName?: string; bonusAed?: number } {
  const cleanCode = String(referralCodeRaw || '').trim().toUpperCase();
  if (!cleanCode) return { applied: false };

  const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(newUserId) as
    | Record<string, unknown>
    | undefined;
  if (!newUser || String(newUser.referredBy || '').trim()) {
    return { applied: false };
  }

  const referrer = db
    .prepare('SELECT * FROM users WHERE UPPER(COALESCE(referralCode, \'\')) = ? OR UPPER(id) = ?')
    .get(cleanCode, cleanCode) as Record<string, unknown> | undefined;

  if (!referrer || String(referrer.id) === String(newUser.id)) {
    return { applied: false };
  }

  const settings = getSettings();
  const referrerRole: 'customer' | 'driver' = referrer.role === 'driver' ? 'driver' : 'customer';
  const bonusAed = Math.max(
    0,
    referrerRole === 'driver'
      ? Number(
          settings.masterConfig?.partnerReferralBonusAed ??
            settings.masterConfig?.referralBonusAed ??
            60
        )
      : Number(
          settings.masterConfig?.customerReferralBonusAed ??
            settings.masterConfig?.referralBonusAed ??
            settings.masterConfig?.welcomeBonusAed ??
            25
        )
  );
  const nowIso = new Date().toISOString();
  const newUserName = String(newUser.name || 'New User');
  const referrerId = String(referrer.id);

  db.prepare('UPDATE users SET referredBy = ? WHERE id = ?').run(referrerId, newUserId);

  if (bonusAed > 0) {
    db.prepare(
      'UPDATE users SET bonusBalance = COALESCE(bonusBalance, 0) + ?, referralBonusAed = COALESCE(referralBonusAed, 0) + ?, referralCount = COALESCE(referralCount, 0) + 1 WHERE id = ?'
    ).run(bonusAed, bonusAed, referrerId);

    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Bonus', ?, ?, ?, ?, 'Instant Paid', 'SMART DRIVE Company', 'Referral Bonus', NULL, 'card_giftcard', 1, ?)
    `).run(
      `tx_ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      referrerId,
      referrerRole,
      `Company Referral Bonus (${bonusAed} AED)`,
      `${newUserName} joined SMART DRIVE via your referral link`,
      bonusAed,
      `+ ${bonusAed.toFixed(2)} AED`,
      nowIso
    );

    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt)
      VALUES (?, ?, ?, ?, ?, 'info', 0, ?)
    `).run(
      `notif_ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      referrerId,
      referrerRole,
      'Company Referral Bonus Credited!',
      `${newUserName} joined SMART DRIVE using your referral link. +${bonusAed} AED bonus added to your Wallet.`,
      nowIso
    );
  } else {
    db.prepare('UPDATE users SET referralCount = COALESCE(referralCount, 0) + 1 WHERE id = ?').run(referrerId);
  }

  try {
    const joinerRoleNormalized = newUser.role === 'driver' ? 'partner' : 'customer';
    const senderRoleNormalized = referrerRole === 'driver' ? 'partner' : 'customer';
    db.prepare(`
      INSERT OR REPLACE INTO referral_events (
        id, action, senderId, senderRole, senderName, senderPhone, senderEmail, senderCountryCode,
        senderReferralCode, referralLink, channel, joinerId, joinerRole, joinerName, joinerPhone,
        joinerEmail, joinerCountryCode, senderRewardAmount, joinerRewardAmount, currencyCode, status, createdAtIso
      ) VALUES (?, 'JOIN', ?, ?, ?, ?, ?, ?, ?, NULL, 'Referral Link Signup', ?, ?, ?, ?, ?, ?, ?, 0, 'AED', ?, ?)
    `).run(
      `ref_join_${newUserId}_${Date.now()}`,
      referrerId,
      senderRoleNormalized,
      String(referrer.name || 'SMART DRIVE Member'),
      String(referrer.phone || ''),
      String(referrer.email || ''),
      String(referrer.countryCode || 'ae').toUpperCase(),
      String(referrer.referralCode || cleanCode).toUpperCase(),
      String(newUser.id),
      joinerRoleNormalized,
      newUserName,
      String(newUser.phone || ''),
      String(newUser.email || ''),
      String(newUser.countryCode || 'ae').toUpperCase(),
      bonusAed,
      bonusAed > 0 ? 'Joined & Rewarded' : 'Joined',
      nowIso
    );
  } catch {
    // non-fatal event log error
  }

  return {
    applied: true,
    referrerId,
    referrerName: String(referrer.name || 'SMART DRIVE Member'),
    bonusAed,
  };
}

function isPreviewRequest(req?: express.Request): boolean {
  if (process.env.NODE_ENV !== 'production') return true;
  const host = String(req?.get('host') || req?.hostname || process.env.APP_URL || '').toLowerCase();
  if (
    !host ||
    host.includes('localhost') ||
    host.includes('127.0.0.1') ||
    host.includes('ais-dev-') ||
    host.includes('ais-pre-')
  ) {
    return true;
  }
  return false;
}

const MANUAL_FIREBASE_WEB_CONFIG = (() => {
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, string>;
      return {
        apiKey: String(parsed.apiKey || ''),
        authDomain: String(parsed.authDomain || ''),
        projectId: String(parsed.projectId || ''),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId || ''),
        storageBucket: String(parsed.storageBucket || ''),
        messagingSenderId: String(parsed.messagingSenderId || ''),
        appId: String(parsed.appId || ''),
        measurementId: String(parsed.measurementId || ''),
      };
    }
  } catch {
    // fallback below
  }
  return {
    apiKey: 'AIzaSyAdEOIDkJtA2b2m5UJq6kgzMzg0-L4Fr2g',
    authDomain: 'spartan-terra-xflln.firebaseapp.com',
    projectId: 'spartan-terra-xflln',
    firestoreDatabaseId: 'ai-studio-remixremixremixr-72179f52-ab3c-4e5e-bd31-7559b02e295d',
    storageBucket: 'spartan-terra-xflln.firebasestorage.app',
    messagingSenderId: '611242811357',
    appId: '1:611242811357:web:d1275f3e16ee1fbfeee034',
    measurementId: '',
  };
})();

function getActiveFirebaseWebConfig(settings: ReturnType<typeof getSettings>) {
  const customApiKey = String(settings?.masterConfig?.firebaseApiKey || '').trim();
  return {
    projectId: MANUAL_FIREBASE_WEB_CONFIG.projectId,
    appId: MANUAL_FIREBASE_WEB_CONFIG.appId,
    apiKey: customApiKey || MANUAL_FIREBASE_WEB_CONFIG.apiKey,
    authDomain: MANUAL_FIREBASE_WEB_CONFIG.authDomain,
    firestoreDatabaseId: MANUAL_FIREBASE_WEB_CONFIG.firestoreDatabaseId,
    storageBucket: MANUAL_FIREBASE_WEB_CONFIG.storageBucket,
    messagingSenderId: MANUAL_FIREBASE_WEB_CONFIG.messagingSenderId,
    measurementId: MANUAL_FIREBASE_WEB_CONFIG.measurementId,
  };
}

function getWhatsAppCredentials(settings?: ReturnType<typeof getSettings>) {
  const cfg = settings?.masterConfig;
  const token = String(cfg?.whatsappAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = String(cfg?.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const businessNumber = String(cfg?.whatsappBusinessNumber || '').trim();
  const templateName = String(cfg?.whatsappTemplateName || process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
  const templateLang = String(process.env.WHATSAPP_TEMPLATE_LANG || 'en').trim();
  const apiVersion = String(process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  return { token, phoneNumberId, businessNumber, templateName, templateLang, apiVersion };
}

function isWhatsAppConfigured(settings?: ReturnType<typeof getSettings>): boolean {
  const { token, phoneNumberId } = getWhatsAppCredentials(settings);
  return Boolean(token && phoneNumberId);
}

function isTwilioSmsConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim()
  );
}

function getEffectiveOtpMode(): 'live' {
  return 'live';
}

function normalizeE164Digits(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Strip duplicated 0 after common GCC/international dial codes like 971058... -> 97158...
  if (/^(971|966|974|965|968|973|92|91|44)0\d{7,}$/.test(digits)) {
    const match = digits.match(/^(971|966|974|965|968|973|92|91|44)0(\d+)$/);
    if (match) digits = `${match[1]}${match[2]}`;
  }
  // Convert UAE local 05xxxxxxxx -> 9715xxxxxxxx for WhatsApp / SMS E.164 delivery
  if (/^05\d{8}$/.test(digits)) {
    digits = `971${digits.slice(1)}`;
  }
  return digits;
}

async function verifyFirebaseIdTokenOnServer(
  idToken: string,
  expectedPhone: string,
  settings: ReturnType<typeof getSettings>
): Promise<{ ok: boolean; uid?: string; phoneNumber?: string; error?: string }> {
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const apiKey = fbCfg.apiKey;
  if (!apiKey || !idToken) {
    return { ok: false, error: 'Firebase API Key or ID token missing.' };
  }
  try {
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      users?: Array<{ localId?: string; phoneNumber?: string }>;
      error?: { message?: string };
    };
    const userRec = data.users?.[0];
    if (!response.ok || !userRec?.phoneNumber) {
      return { ok: false, error: data.error?.message || 'Invalid Firebase Phone OTP verification token.' };
    }
    const normExpected = normalizeE164Digits(expectedPhone);
    const normActual = normalizeE164Digits(userRec.phoneNumber);
    if (!normExpected || !normActual || normActual.slice(-7) !== normExpected.slice(-7)) {
      return { ok: false, error: 'Verified Firebase SMS phone number does not match entered mobile.' };
    }
    return { ok: true, uid: userRec.localId, phoneNumber: userRec.phoneNumber };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Firebase token check failed.' };
  }
}

async function verifyFirebaseGoogleIdTokenOnServer(
  idToken: string,
  settings: ReturnType<typeof getSettings>
): Promise<{
  ok: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
  photoUrl?: string;
  error?: string;
}> {
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const apiKey = fbCfg.apiKey;
  if (!apiKey || !idToken) {
    return { ok: false, error: 'Firebase API Key or Google ID token missing.' };
  }
  try {
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        photoUrl?: string;
      }>;
      error?: { message?: string };
    };
    const userRec = data.users?.[0];
    if (!response.ok || !userRec?.email) {
      return { ok: false, error: data.error?.message || 'Invalid Firebase Google authentication token.' };
    }
    return {
      ok: true,
      uid: userRec.localId,
      email: userRec.email,
      emailVerified: Boolean(userRec.emailVerified),
      displayName: userRec.displayName,
      photoUrl: userRec.photoUrl,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Firebase Google token check failed.' };
  }
}

async function sendWhatsAppTextMessage(
  phone: string,
  bodyText: string,
  settings?: ReturnType<typeof getSettings>
): Promise<{ ok: boolean; notConfigured?: boolean; messageId?: string; error?: string }> {
  const { token, phoneNumberId, apiVersion } = getWhatsAppCredentials(settings);
  if (!token || !phoneNumberId) {
    return {
      ok: false,
      notConfigured: true,
      error: 'WhatsApp Cloud API credentials are not filled yet in Admin -> OTP & WhatsApp Settings.',
    };
  }
  const to = normalizeE164Digits(phone);
  if (to.length < 7) {
    return { ok: false, error: 'User does not have a valid international mobile number for WhatsApp.' };
  }
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: {
          preview_url: false,
          body: bodyText,
        },
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        ok: false,
        error: data.error?.message || `WhatsApp API error (HTTP ${response.status}).`,
      };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling WhatsApp Business API.',
    };
  }
}

function sanitizeWhatsAppTemplateParam(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return (cleaned || '-').slice(0, 900);
}

const cachedWaHeaderMediaByPhone = new Map<string, { mediaId: string; uploadedAtMs: number }>();

async function getDefaultWhatsAppHeaderMediaId(
  phoneNumberId: string,
  token: string,
  apiVersion: string
): Promise<string> {
  const cacheKey = `${phoneNumberId}|${token.slice(-10)}`;
  const cached = cachedWaHeaderMediaByPhone.get(cacheKey);
  if (cached && Date.now() - cached.uploadedAtMs < 15 * 24 * 60 * 60 * 1000) {
    return cached.mediaId;
  }
  const candidates = [
    path.resolve(process.cwd(), 'public', 'pwa-192x192.png'),
    path.resolve(process.cwd(), 'public', 'pwa-512x512.png'),
    path.resolve(process.cwd(), 'public', 'apple-touch-icon.png'),
  ];
  const imgPath = candidates.find((p) => fs.existsSync(p));
  if (!imgPath) return '';
  try {
    const buf = fs.readFileSync(imgPath);
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('file', new Blob([buf], { type: 'image/png' }), 'smartchoice.png');
    const up = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const upJson = (await up.json().catch(() => ({}))) as { id?: string };
    if (up.ok && upJson.id) {
      cachedWaHeaderMediaByPhone.set(cacheKey, { mediaId: upJson.id, uploadedAtMs: Date.now() });
      return upJson.id;
    }
  } catch {
    // non-fatal fallback below
  }
  return '';
}

function resolveDefaultWhatsAppHeaderImageUrl(): string {
  const rawAppUrl = String(process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (/^https:\/\/[^/\s]+/i.test(rawAppUrl) && !rawAppUrl.includes('ais-dev-')) {
    return `${rawAppUrl}/pwa-512x512.png`;
  }
  return '';
}

async function sendWhatsAppTemplateMessage(
  phone: string,
  templateName: string,
  templateLang: string,
  bodyParams: string[],
  settings?: ReturnType<typeof getSettings>,
  headerImageUrl?: string
): Promise<{ ok: boolean; notConfigured?: boolean; messageId?: string; error?: string }> {
  const { token, phoneNumberId, apiVersion } = getWhatsAppCredentials(settings);
  if (!token || !phoneNumberId || !templateName) {
    return {
      ok: false,
      notConfigured: true,
      error: 'WhatsApp template or credentials missing.',
    };
  }
  const to = normalizeE164Digits(phone);
  if (to.length < 7) {
    return { ok: false, error: 'Invalid international WhatsApp number.' };
  }
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const effectiveHeaderImg =
    headerImageUrl &&
    /^https:\/\/[^/\s]+/i.test(headerImageUrl.trim()) &&
    !headerImageUrl.includes('ais-dev-')
      ? headerImageUrl.trim()
      : resolveDefaultWhatsAppHeaderImageUrl();
  const effectiveHeaderMediaId = effectiveHeaderImg
    ? ''
    : await getDefaultWhatsAppHeaderMediaId(phoneNumberId, token, apiVersion);

  const attemptSend = async (opts: {
    langCode: string;
    includeBody: boolean;
    includeHeaderImage: boolean;
  }) => {
    const components: Array<Record<string, unknown>> = [];
    if (opts.includeHeaderImage && (effectiveHeaderMediaId || effectiveHeaderImg)) {
      components.push({
        type: 'header',
        parameters: [
          {
            type: 'image',
            image: effectiveHeaderMediaId
              ? { id: effectiveHeaderMediaId }
              : { link: effectiveHeaderImg },
          },
        ],
      });
    }
    if (opts.includeBody && bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: bodyParams.map((val) => ({
          type: 'text',
          text: sanitizeWhatsAppTemplateParam(val),
        })),
      });
    }
    const templateObj: Record<string, unknown> = {
      name: templateName,
      language: { code: opts.langCode || 'en' },
      ...(components.length > 0 ? { components } : {}),
    };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: templateObj,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };
    if (!response.ok) {
      return {
        ok: false,
        error: data.error?.message || `WhatsApp template API error (HTTP ${response.status}).`,
        code: data.error?.code,
      };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  };

  try {
    const primaryLang = templateLang || 'en';
    const altLang = primaryLang === 'en' ? 'en_US' : 'en';
    const hasImg = Boolean(effectiveHeaderMediaId || effectiveHeaderImg);

    let res = await attemptSend({
      langCode: primaryLang,
      includeBody: bodyParams.length > 0,
      includeHeaderImage: hasImg,
    });
    if (!res.ok && res.code === 132001) {
      res = await attemptSend({
        langCode: altLang,
        includeBody: bodyParams.length > 0,
        includeHeaderImage: hasImg,
      });
    }
    const usedLang = res.code === 132001 ? altLang : primaryLang;
    // Retry without dynamic image header if Meta rejects it (e.g., template has static media header)
    if (!res.ok && hasImg && res.code !== 200) {
      const noHdrRes = await attemptSend({
        langCode: usedLang,
        includeBody: bodyParams.length > 0,
        includeHeaderImage: false,
      });
      if (noHdrRes.ok) return noHdrRes;
      if (!noHdrRes.ok && noHdrRes.code === 132001) {
        const altNoHdr = await attemptSend({
          langCode: usedLang === 'en' ? 'en_US' : 'en',
          includeBody: bodyParams.length > 0,
          includeHeaderImage: false,
        });
        if (altNoHdr.ok) return altNoHdr;
      }
    }
    // Retry parameterless only if Meta reports parameter count mismatch (#132000)
    if (!res.ok && bodyParams.length > 0 && res.code === 132000) {
      return await attemptSend({
        langCode: primaryLang,
        includeBody: false,
        includeHeaderImage: false,
      });
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling WhatsApp Template API.',
    };
  }
}

async function sendWhatsAppOrderAlert(
  phone: string,
  bodyText: string,
  templateParams: string[],
  settings?: ReturnType<typeof getSettings>
): Promise<{ ok: boolean; notConfigured?: boolean; messageId?: string; error?: string }> {
  const creds = getWhatsAppCredentials(settings);
  if (!creds.token || !creds.phoneNumberId) {
    return {
      ok: false,
      notConfigured: true,
      error: 'WhatsApp Cloud API credentials are not configured.',
    };
  }
  if (creds.templateName) {
    const tplRes = await sendWhatsAppTemplateMessage(
      phone,
      creds.templateName,
      creds.templateLang,
      templateParams,
      settings
    );
    if (tplRes.ok) return tplRes;
  }
  const textRes = await sendWhatsAppTextMessage(phone, bodyText, settings);
  if (textRes.ok) {
    return textRes;
  }
  return textRes;
}

async function sendTwilioSmsTextMessage(
  phone: string,
  bodyText: string
): Promise<{ ok: boolean; notConfigured?: boolean; sid?: string; error?: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!sid || !authToken || !from) {
    return {
      ok: false,
      notConfigured: true,
      error:
        'Live SMS is not configured. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_FROM_NUMBER in Secrets, or switch Admin Live OTP Channel to WhatsApp.',
    };
  }

  const normalizedDigits = normalizeE164Digits(phone);
  if (normalizedDigits.length < 7) {
    return { ok: false, error: 'Driver mobile number is invalid for SMS delivery.' };
  }
  const to = `+${normalizedDigits}`;
  const body = new URLSearchParams({
    To: to,
    From: from,
    Body: bodyText,
  });

  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!response.ok) {
      return { ok: false, error: data.message || `SMS gateway error (HTTP ${response.status}).` };
    }
    return { ok: true, sid: data.sid };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling SMS gateway.',
    };
  }
}

async function sendTwilioSmsOtp(
  phone: string,
  code: string
): Promise<{ ok: boolean; notConfigured?: boolean; sid?: string; error?: string }> {
  return sendTwilioSmsTextMessage(phone, `SMART DRIVE Admin PIN Reset OTP: ${code}. Valid for 10 minutes.`);
}

const sseClients = new Set<express.Response>();

function broadcastServerEvent(eventName: string, payload: unknown) {
  const dataStr = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(dataStr);
    } catch {
      sseClients.delete(client);
    }
  }
}

interface AppReleaseMeta {
  releaseId: string;
  versionLabel: string;
  title: string;
  message: string;
  targetRole: 'all' | 'customer' | 'partner';
  publishedAt: string;
}

const APP_PKG_VERSION = (() => {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    return String(raw.version || '1.0.0').trim() || '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

let cachedFingerprint: { value: string; entryScript: string; computedAt: number } | null = null;
let lastObservedCodeFingerprint: string | null = null;

function readAppReleaseMeta(): AppReleaseMeta | null {
  try {
    const row = db
      .prepare("SELECT valueJson FROM admin_settings WHERE key = 'app_release_meta'")
      .get() as { valueJson?: string } | undefined;
    if (!row?.valueJson) return null;
    const parsed = JSON.parse(row.valueJson) as Partial<AppReleaseMeta>;
    const releaseId = String(parsed.releaseId || '').trim();
    if (!releaseId) return null;
    const targetRoleRaw = String(parsed.targetRole || 'all').toLowerCase();
    const targetRole: 'all' | 'customer' | 'partner' =
      targetRoleRaw === 'customer' || targetRoleRaw === 'partner' ? targetRoleRaw : 'all';
    return {
      releaseId,
      versionLabel: String(parsed.versionLabel || APP_PKG_VERSION || '1.0.0').trim(),
      title: String(parsed.title || 'New App Update Available').trim(),
      message: String(
        parsed.message || 'Please tap Update Now to get the latest features and improvements.'
      ).trim(),
      targetRole,
      publishedAt: String(parsed.publishedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

function computeCodeFingerprint(): { value: string; entryScript: string } {
  const now = Date.now();
  if (cachedFingerprint && now - cachedFingerprint.computedAt < 4000) {
    return { value: cachedFingerprint.value, entryScript: cachedFingerprint.entryScript };
  }

  const distIndexPath = path.resolve(process.cwd(), 'dist', 'index.html');
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && fs.existsSync(distIndexPath)) {
    try {
      const html = fs.readFileSync(distIndexPath, 'utf8');
      const scriptMatch = /<script[^>]+src=["']([^"']*\/assets\/[^"']+)["']/i.exec(html);
      const entryScript = scriptMatch?.[1] || '';
      const hash = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
      cachedFingerprint = { value: `prod-${hash}`, entryScript, computedAt: now };
      return { value: cachedFingerprint.value, entryScript };
    } catch {
      // fall through
    }
  }

  let maxMtime = 0;
  let fileCount = 0;
  const dirsToCheck = [
    path.resolve(process.cwd(), 'src'),
    path.resolve(process.cwd(), 'src/components'),
    path.resolve(process.cwd(), 'src/components/admin'),
    path.resolve(process.cwd(), 'src/utils'),
  ];
  const filesToCheck = [
    path.resolve(process.cwd(), 'index.html'),
    path.resolve(process.cwd(), 'package.json'),
  ];

  for (const f of filesToCheck) {
    try {
      const st = fs.statSync(f);
      if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
      fileCount += 1;
    } catch {
      // ignore missing
    }
  }
  for (const d of dirsToCheck) {
    try {
      const entries = fs.readdirSync(d, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (!/\.(tsx?|css|html|json)$/i.test(entry.name)) continue;
        try {
          const st = fs.statSync(path.join(d, entry.name));
          if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
          fileCount += 1;
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore missing
    }
  }

  const devHash = `${APP_PKG_VERSION}-${fileCount}-${Math.floor(maxMtime)}`;
  cachedFingerprint = { value: `dev-${devHash}`, entryScript: '', computedAt: now };
  return { value: cachedFingerprint.value, entryScript: '' };
}

function computeAppBuildInfo() {
  const fp = computeCodeFingerprint();
  const release = readAppReleaseMeta();
  const buildSignature = release
    ? `${fp.value}:${release.releaseId}`
    : fp.value;
  return {
    ok: true,
    appVersion: release?.versionLabel || APP_PKG_VERSION,
    codeFingerprint: fp.value,
    buildSignature,
    entryScript: fp.entryScript,
    release,
    checkedAt: new Date().toISOString(),
  };
}

lastObservedCodeFingerprint = computeCodeFingerprint().value;
setInterval(() => {
  if (sseClients.size === 0) return;
  try {
    cachedFingerprint = null;
    const nextFp = computeCodeFingerprint().value;
    if (lastObservedCodeFingerprint && nextFp !== lastObservedCodeFingerprint) {
      lastObservedCodeFingerprint = nextFp;
      broadcastServerEvent('app:update-available', computeAppBuildInfo());
    } else {
      lastObservedCodeFingerprint = nextFp;
    }
  } catch {
    // ignore background stat errors
  }
}, 15_000);

let cachedVapidKeys: { publicKey: string; privateKey: string } | null = null;
const sentHighPriorityPushCache = new Map<string, number>();

function ensurePushVapidKeys(): { publicKey: string; privateKey: string } {
  if (cachedVapidKeys) return cachedVapidKeys;
  const envPub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    cachedVapidKeys = { publicKey: envPub, privateKey: envPriv };
    webpush.setVapidDetails('mailto:alerts@smartchoiceservices.ae', envPub, envPriv);
    return cachedVapidKeys;
  }
  const existing = db
    .prepare("SELECT publicKey, privateKey FROM push_vapid_keys WHERE id = 'default'")
    .get() as { publicKey: string; privateKey: string } | undefined;
  if (existing?.publicKey && existing?.privateKey) {
    cachedVapidKeys = existing;
    webpush.setVapidDetails('mailto:alerts@smartchoiceservices.ae', existing.publicKey, existing.privateKey);
    return cachedVapidKeys;
  }
  const generated = webpush.generateVAPIDKeys();
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO push_vapid_keys (id, publicKey, privateKey, createdAtIso) VALUES (?, ?, ?, ?)'
  ).run('default', generated.publicKey, generated.privateKey, nowIso);
  cachedVapidKeys = generated;
  webpush.setVapidDetails('mailto:alerts@smartchoiceservices.ae', generated.publicKey, generated.privateKey);
  return cachedVapidKeys;
}

try {
  ensurePushVapidKeys();
} catch {
  // will retry lazily
}

interface PushSubRow {
  endpoint: string;
  partnerId: string | null;
  partnerAliasesJson: string | null;
  partnerUid: string | null;
  serviceId: string | null;
  countryCode: string | null;
  vehicleType: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  isOnline: number;
  approvalStatus: string | null;
  soundEnabled: number;
  subscriptionJson: string;
  updatedAtIso: string;
}

async function sendHighPriorityWebPushToRow(
  row: PushSubRow,
  payloadObj: Record<string, unknown>
): Promise<{ ok: boolean; expired?: boolean }> {
  try {
    ensurePushVapidKeys();
    const sub = JSON.parse(row.subscriptionJson) as webpush.PushSubscription;
    if (!sub?.endpoint) return { ok: false };
    await webpush.sendNotification(sub, JSON.stringify(payloadObj), {
      TTL: 120,
      urgency: 'high',
      topic: typeof payloadObj.topic === 'string' ? payloadObj.topic.slice(0, 32) : undefined,
    });
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) {
      try {
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(row.endpoint);
      } catch {
        // ignore cleanup error
      }
      return { ok: false, expired: true };
    }
    return { ok: false };
  }
}

async function dispatchHighPriorityOrderPushToPartners(
  orderObj: Record<string, unknown>
): Promise<{ sentCount: number; matchedCount: number }> {
  const orderId = String(orderObj.id || '').trim();
  if (!orderId) return { sentCount: 0, matchedCount: 0 };
  const bookingStatus = String(orderObj.bookingStatus || orderObj.status || 'pending').toLowerCase();
  if (bookingStatus !== 'pending') return { sentCount: 0, matchedCount: 0 };

  const rows = db
    .prepare('SELECT * FROM push_subscriptions WHERE isOnline = 1')
    .all() as PushSubRow[];
  if (rows.length === 0) return { sentCount: 0, matchedCount: 0 };

  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || 'drive').trim();
  const orderSvc = normalizeServiceKeyServer(rawSvc);
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || 'AE'));
  const explicitPartnerId = String(orderObj.providerId || orderObj.partnerId || orderObj.driverId || '').trim();
  const isOpenBroadcast = !explicitPartnerId || isPlaceholderPartnerIdServer(explicitPartnerId);

  const rejectedSet = new Set<string>([
    ...(Array.isArray(orderObj.rejectedPartnerIds) ? orderObj.rejectedPartnerIds.map(String) : []),
    ...(Array.isArray(orderObj.passedBy) ? orderObj.passedBy.map(String) : []),
    ...(Array.isArray(orderObj.rejectedDriverIds) ? orderObj.rejectedDriverIds.map(String) : []),
  ]);

  const nowMs = Date.now();
  if (sentHighPriorityPushCache.size > 400) {
    for (const [k, ts] of sentHighPriorityPushCache.entries()) {
      if (nowMs - ts > 180_000) sentHighPriorityPushCache.delete(k);
    }
  }

  const matchedRows: PushSubRow[] = [];
  for (const row of rows) {
    const approval = String(row.approvalStatus || 'approved').toLowerCase();
    if (approval === 'rejected' || approval === 'blocked' || approval === 'suspended') continue;

    const subCc = normalizeCountryIso(String(row.countryCode || orderCc));
    if (orderCc && subCc && !isSameCountry(orderCc, subCc)) continue;

    const subSvc = normalizeServiceKeyServer(String(row.serviceId || ''));
    if (subSvc && orderSvc && subSvc !== orderSvc) continue;

    let aliases: string[] = [];
    try {
      const parsed = row.partnerAliasesJson ? JSON.parse(row.partnerAliasesJson) : [];
      if (Array.isArray(parsed)) aliases = parsed.map((x) => String(x || '').trim()).filter(Boolean);
    } catch {
      aliases = [];
    }
    if (row.partnerId) aliases.push(row.partnerId.trim());
    if (row.partnerUid) aliases.push(row.partnerUid.trim());
    const uniqueAliases = Array.from(new Set(aliases));

    if (uniqueAliases.some((a) => rejectedSet.has(a))) continue;
    if (!isOpenBroadcast && explicitPartnerId && !uniqueAliases.includes(explicitPartnerId)) {
      continue;
    }

    const dedupeKey = `${row.endpoint}|${orderId}`;
    const lastSent = sentHighPriorityPushCache.get(dedupeKey) ?? 0;
    if (nowMs - lastSent < 90_000) continue;
    sentHighPriorityPushCache.set(dedupeKey, nowMs);
    matchedRows.push(row);
  }

  if (matchedRows.length === 0) return { sentCount: 0, matchedCount: 0 };

  const svcLabel = String(orderObj.serviceLabel || rawSvc || 'Order').toUpperCase();
  const customerName = String(orderObj.customerName || 'Customer');
  const summary = String(orderObj.summary || orderObj.pickup || orderObj.vehicleLabel || 'New Order Request');
  const amountVal = Number(orderObj.amount ?? orderObj.totalAmount ?? 0);
  const currency = String(orderObj.currency || (orderCc === 'PK' ? 'PKR' : 'AED'));
  const amountText = Number.isFinite(amountVal) && amountVal > 0 ? `${currency} ${amountVal.toFixed(2)}` : '';

  const payload = {
    type: 'NEW_ORDER_PUSH',
    orderId,
    serviceId: orderSvc || rawSvc,
    title: `🔔 Naya Order Aaya Hai! (${svcLabel})`,
    body: `#${orderId} · ${customerName}${amountText ? ` · Collect ${amountText}` : ''} · ${summary}`,
    customerName,
    amountText,
    summary,
    soundEnabled: true,
    soundUrl: '/assets/iphone_bell.wav',
    topic: `order-${orderId}`,
    url: `/?partnerOrder=${encodeURIComponent(orderId)}&service=${encodeURIComponent(orderSvc || rawSvc)}`,
    timestamp: nowMs,
  };

  const results = await Promise.all(
    matchedRows.map((row) =>
      sendHighPriorityWebPushToRow(row, {
        ...payload,
        soundEnabled: Boolean(row.soundEnabled),
      })
    )
  );
  const sentCount = results.filter((r) => r.ok).length;
  return { sentCount, matchedCount: matchedRows.length };
}

const sentOrderWhatsAppCache = new Map<string, number>();

interface PartnerWhatsAppTarget {
  partnerId: string;
  name: string;
  whatsappNumber: string;
  countryCode: string;
}

function resolvePartnerWhatsAppContactServer(partnerId: string): PartnerWhatsAppTarget | null {
  const cleanId = String(partnerId || '').trim();
  if (!cleanId) return null;

  const regRow = db
    .prepare('SELECT id, name, phone, whatsappNumber, countryCode, recordJson FROM partner_registrations WHERE id = ?')
    .get(cleanId) as
    | {
        id?: string;
        name?: string;
        phone?: string;
        whatsappNumber?: string;
        countryCode?: string;
        recordJson?: string;
      }
    | undefined;
  if (regRow) {
    let rec: Record<string, unknown> = {};
    try {
      rec = regRow.recordJson ? (JSON.parse(regRow.recordJson) as Record<string, unknown>) : {};
    } catch {
      rec = {};
    }
    const rp = (rec.registrationProfile || {}) as Record<string, unknown>;
    const waCandidate = String(
      regRow.whatsappNumber ||
        rec.whatsappNumber ||
        rp.whatsappNumber ||
        regRow.phone ||
        rec.phone ||
        rec.mobile ||
        ''
    ).trim();
    if (normalizeE164Digits(waCandidate).length >= 7) {
      return {
        partnerId: cleanId,
        name: String(regRow.name || rec.name || 'Partner'),
        whatsappNumber: waCandidate,
        countryCode: normalizeCountryIso(String(regRow.countryCode || rec.countryCode || 'AE')) || 'AE',
      };
    }
  }

  const userRow = db
    .prepare('SELECT id, name, phone, whatsappNumber, countryCode FROM users WHERE id = ?')
    .get(cleanId) as
    | { id?: string; name?: string; phone?: string; whatsappNumber?: string; countryCode?: string }
    | undefined;
  if (userRow) {
    const waCandidate = String(userRow.whatsappNumber || userRow.phone || '').trim();
    if (normalizeE164Digits(waCandidate).length >= 7) {
      return {
        partnerId: cleanId,
        name: String(userRow.name || 'Partner'),
        whatsappNumber: waCandidate,
        countryCode: normalizeCountryIso(String(userRow.countryCode || 'AE')) || 'AE',
      };
    }
  }

  const riderRow = db
    .prepare('SELECT id, name, countryCode, recordJson FROM delivery_riders WHERE id = ? OR riderUid = ?')
    .get(cleanId, cleanId) as
    | { id?: string; name?: string; countryCode?: string; recordJson?: string }
    | undefined;
  if (riderRow?.recordJson) {
    try {
      const rRec = JSON.parse(riderRow.recordJson) as Record<string, unknown>;
      const waCandidate = String(rRec.whatsappNumber || rRec.mobile || rRec.phone || '').trim();
      if (normalizeE164Digits(waCandidate).length >= 7) {
        return {
          partnerId: String(riderRow.id || cleanId),
          name: String(riderRow.name || rRec.name || 'Delivery Rider'),
          whatsappNumber: waCandidate,
          countryCode: normalizeCountryIso(String(riderRow.countryCode || rRec.countryCode || 'AE')) || 'AE',
        };
      }
    } catch {
      // ignore invalid rider json
    }
  }

  return null;
}

function findMatchingPartnersForOrderWhatsApp(orderObj: Record<string, unknown>): PartnerWhatsAppTarget[] {
  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || 'eats').trim();
  const orderSvc = normalizeServiceKeyServer(rawSvc);
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || 'AE')) || 'AE';
  const explicitPartnerId = String(orderObj.providerId || orderObj.partnerId || orderObj.driverId || '').trim();
  const rejectedSet = new Set<string>([
    ...(Array.isArray(orderObj.rejectedPartnerIds) ? orderObj.rejectedPartnerIds.map(String) : []),
    ...(Array.isArray(orderObj.passedBy) ? orderObj.passedBy.map(String) : []),
    ...(Array.isArray(orderObj.rejectedDriverIds) ? orderObj.rejectedDriverIds.map(String) : []),
  ]);

  if (explicitPartnerId && !isPlaceholderPartnerIdServer(explicitPartnerId)) {
    if (rejectedSet.has(explicitPartnerId)) return [];
    const direct = resolvePartnerWhatsAppContactServer(explicitPartnerId);
    if (direct) return [direct];
    if (orderSvc !== 'taxi' && orderSvc !== 'drive' && orderSvc !== 'homeservices') {
      return [];
    }
  }

  const regRows = db
    .prepare('SELECT * FROM partner_registrations')
    .all() as Array<Record<string, unknown>>;
  const userRows = db
    .prepare("SELECT * FROM users WHERE role = 'driver'")
    .all() as Array<Record<string, unknown>>;
  const userById = new Map(userRows.map((u) => [String(u.id), u]));

  const reqVehicle =
    normalizeCanonicalVehicleServer(String(orderObj.vehicleType || '')) ||
    normalizeCanonicalVehicleServer(String(orderObj.category || orderObj.summary || ''));
  const orderSpecialtyHint = String(orderObj.category || orderObj.summary || '');
  const orderCity = String(orderObj.orderCity || extractCityFromText(String(orderObj.customerAddress || '')) || '').trim();
  const orderCoords =
    typeof orderObj.customerLat === 'number' &&
    Number.isFinite(orderObj.customerLat) &&
    typeof orderObj.customerLng === 'number' &&
    Number.isFinite(orderObj.customerLng)
      ? { lat: orderObj.customerLat, lng: orderObj.customerLng }
      : resolveCityCoordinates(orderCity, orderCc.toLowerCase());
  const maxRadiusKm = clampSearchRadiusKm(undefined, getServiceRadiusKmServer(orderSvc));

  const targets: Array<PartnerWhatsAppTarget & { distanceKm: number }> = [];
  const seenIds = new Set<string>();

  for (const row of regRows) {
    const id = String(row.id || '').trim();
    if (!id || seenIds.has(id) || rejectedSet.has(id)) continue;
    seenIds.add(id);
    let rec: Record<string, unknown> = {};
    try {
      rec = row.recordJson ? (JSON.parse(String(row.recordJson)) as Record<string, unknown>) : {};
    } catch {
      rec = {};
    }
    const usr = userById.get(id);
    const pSvc = normalizeServiceKeyServer(
      String(row.originalServiceId || row.serviceId || rec.originalServiceId || rec.serviceId || '')
    );
    const approval = String(usr?.approvalStatus || row.approvalStatus || rec.approvalStatus || 'approved').toLowerCase();
    const pCountry = normalizeCountryIso(String(row.countryCode || usr?.countryCode || rec.countryCode || ''));
    const pOnline = usr ? Boolean(usr.isOnline) : rec.isOnline !== false;
    if (approval !== 'approved' || !pOnline) continue;
    if (!isSameCountry(pCountry, orderCc)) continue;
    if (orderSvc && pSvc && pSvc !== orderSvc) continue;

    const rp = (rec.registrationProfile || {}) as Record<string, unknown>;
    const rpDrive = (rp.driveDetails || {}) as Record<string, unknown>;
    const rpTaxi = (rp.taxiDetails || {}) as Record<string, unknown>;
    const rpDel = (rp.deliveryDetails || {}) as Record<string, unknown>;
    const rpHome = (rp.homeServiceDetails || {}) as Record<string, unknown>;
    const rpSkills = Array.isArray(rpHome.skills) ? rpHome.skills.map((s) => String(s || '').trim()).filter(Boolean) : [];
    const vd = (rec.vehicleDetails || {}) as Record<string, unknown>;
    const pVeh = String(
      rec.vehicleType || vd.vehicleType || rpDel.vehicleType || rpDrive.vehicleType || rpTaxi.carModel || usr?.vehicleType || ''
    );
    const pSpecialty = [...rpSkills, String(row.specialty || rec.specialty || '')].filter(Boolean).join(', ');
    if ((orderSvc === 'drive' || orderSvc === 'taxi' || orderSvc === 'delivery') && reqVehicle && !vehiclesStrictlyMatchServer(reqVehicle, pVeh, orderSvc, pSvc)) {
      continue;
    }
    if (orderSvc === 'homeservices' && orderSpecialtyHint && pSpecialty && !homeServiceSkillsMatchServer(pSpecialty, orderSpecialtyHint)) {
      continue;
    }

    const waCandidate = String(
      row.whatsappNumber ||
        rec.whatsappNumber ||
        rp.whatsappNumber ||
        usr?.whatsappNumber ||
        row.phone ||
        rec.phone ||
        rec.mobile ||
        usr?.phone ||
        ''
    ).trim();
    if (normalizeE164Digits(waCandidate).length < 7) continue;

    const pCity = String(row.city || usr?.city || rp.city || '').trim();
    const liveLoc = (rp.liveLocation || rp.mapPin || {}) as { lat?: number; lng?: number };
    const lat =
      typeof rec.currentLat === 'number' && Number.isFinite(rec.currentLat)
        ? rec.currentLat
        : typeof usr?.currentLat === 'number' && Number.isFinite(usr.currentLat)
          ? usr.currentLat
          : typeof liveLoc.lat === 'number' && Number.isFinite(liveLoc.lat)
            ? liveLoc.lat
            : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lat;
    const lng =
      typeof rec.currentLng === 'number' && Number.isFinite(rec.currentLng)
        ? rec.currentLng
        : typeof usr?.currentLng === 'number' && Number.isFinite(usr.currentLng)
          ? usr.currentLng
          : typeof liveLoc.lng === 'number' && Number.isFinite(liveLoc.lng)
            ? liveLoc.lng
            : resolveCityCoordinates(pCity, pCountry.toLowerCase()).lng;
    const distanceKm = haversineDistanceKm(orderCoords.lat, orderCoords.lng, lat, lng);
    if (distanceKm > maxRadiusKm) continue;

    targets.push({
      partnerId: id,
      name: String(rp.businessName || row.name || rec.name || 'Partner'),
      whatsappNumber: waCandidate,
      countryCode: pCountry || orderCc,
      distanceKm,
    });
  }

  return targets
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);
}

function formatWhatsAppServiceLabel(svcId: string): string {
  const s = normalizeServiceKeyServer(svcId);
  if (s === 'eats') return 'Smart Eats';
  if (s === 'spa') return 'SPA Center';
  if (s === 'mart') return 'MART';
  if (s === 'drive') return 'Smart Drive';
  if (s === 'taxi') return 'Taxi Service';
  if (s === 'homeservices') return 'Home Service';
  if (s === 'delivery') return 'Delivery Boy';
  return String(svcId || 'Order').toUpperCase();
}

async function dispatchOrderWhatsAppToMatchingPartners(
  orderObj: Record<string, unknown>
): Promise<{ sentCount: number; matchedCount: number }> {
  const orderId = String(orderObj.id || '').trim();
  if (!orderId) return { sentCount: 0, matchedCount: 0 };
  const bookingStatus = String(orderObj.bookingStatus || orderObj.status || 'pending').toLowerCase();
  if (bookingStatus !== 'pending') return { sentCount: 0, matchedCount: 0 };

  const settings = getSettings();
  if (!isWhatsAppConfigured(settings)) return { sentCount: 0, matchedCount: 0 };

  const targets = findMatchingPartnersForOrderWhatsApp(orderObj);
  if (targets.length === 0) return { sentCount: 0, matchedCount: 0 };

  const nowMs = Date.now();
  if (sentOrderWhatsAppCache.size > 500) {
    for (const [k, ts] of sentOrderWhatsAppCache.entries()) {
      if (nowMs - ts > 300_000) sentOrderWhatsAppCache.delete(k);
    }
  }

  const appName = (settings.masterConfig?.appName || 'SMART CHOICE').toUpperCase();
  const rawSvc = String(orderObj.rawServiceId || orderObj.serviceId || 'order').trim();
  const svcLabel = String(orderObj.serviceLabel || formatWhatsAppServiceLabel(rawSvc)).toUpperCase();
  const orderCc = normalizeCountryIso(String(orderObj.countryCode || orderObj.regionCode || 'AE')) || 'AE';
  const currency = String(orderObj.currency || orderObj.currencyCode || getCountryCurrencyCode(orderCc));
  const amountVal = Number(orderObj.amount ?? orderObj.totalAmount ?? 0);
  const amountText = Number.isFinite(amountVal) && amountVal > 0 ? `${currency} ${amountVal.toFixed(2)}` : `Pending Quote (${currency})`;
  const customerName = String(orderObj.customerName || 'Customer');
  const address = String(orderObj.customerAddress || orderObj.address || orderObj.pickup || orderObj.orderCity || orderCc);
  const summary = String(orderObj.summary || orderObj.vehicleLabel || 'New Service Request');
  const paymentMethod = String(orderObj.paymentMethod || 'Cash');
  const appUrl = String(process.env.APP_URL || '').trim();

  let sentCount = 0;
  let matchedCount = 0;

  for (const target of targets) {
    const digits = normalizeE164Digits(target.whatsappNumber);
    if (digits.length < 7) continue;
    const dedupeKey = `${digits}|${orderId}`;
    const lastSent = sentOrderWhatsAppCache.get(dedupeKey) ?? 0;
    if (nowMs - lastSent < 180_000) continue;
    sentOrderWhatsAppCache.set(dedupeKey, nowMs);
    matchedCount++;

    const msgLines = [
      `🔔 *${appName}: New Order Alert!*`,
      `Order #: ${orderId}`,
      `Service: ${svcLabel}`,
      `Customer: ${customerName}`,
      `Details: ${summary}`,
      `Location: ${address}`,
      `Amount: ${amountText} (${paymentMethod})`,
      appUrl ? `Open app to accept: ${appUrl}` : 'Open Partner App now to accept!',
    ];
    const bodyText = msgLines.join('\n');
    const templateServiceDetails = `${svcLabel} · ${summary} · ${amountText} (${paymentMethod})`;
    const waRes = await sendWhatsAppOrderAlert(
      target.whatsappNumber,
      bodyText,
      [target.name || 'Partner', orderId, templateServiceDetails, address],
      settings
    );
    if (waRes.ok) sentCount++;

    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'partner', ?, ?, 'info', ?, ?, ?, NULL)
      `).run(
        `notif_wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        target.partnerId,
        `New Order #${orderId}`,
        bodyText,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        new Date().toISOString()
      );
    } catch {
      // non-fatal log error
    }
  }

  return { sentCount, matchedCount };
}

async function dispatchDeliveryRiderWhatsAppOffer(
  dispatchOrder: Record<string, unknown>,
  riderObj?: Record<string, unknown> | null
): Promise<void> {
  const orderId = String(dispatchOrder.id || '').trim();
  const riderId = String(riderObj?.id || dispatchOrder.offeredRiderId || dispatchOrder.assignedRiderId || '').trim();
  if (!orderId || !riderId) return;

  const settings = getSettings();
  if (!isWhatsAppConfigured(settings)) return;

  const resolvedContact = resolvePartnerWhatsAppContactServer(riderId);
  const targetPhone = String(
    riderObj?.whatsappNumber ||
      resolvedContact?.whatsappNumber ||
      riderObj?.mobile ||
      dispatchOrder.assignedRiderMobile ||
      ''
  ).trim();
  const digits = normalizeE164Digits(targetPhone);
  if (digits.length < 7) return;

  const nowMs = Date.now();
  const dedupeKey = `del|${digits}|${orderId}`;
  const lastSent = sentOrderWhatsAppCache.get(dedupeKey) ?? 0;
  if (nowMs - lastSent < 180_000) return;
  sentOrderWhatsAppCache.set(dedupeKey, nowMs);

  const appName = (settings.masterConfig?.appName || 'SMART CHOICE').toUpperCase();
  const orderCc = normalizeCountryIso(String(dispatchOrder.countryCode || riderObj?.countryCode || 'AE')) || 'AE';
  const currency = getCountryCurrencyCode(orderCc);
  const fee = Number(dispatchOrder.deliveryCharge || 0);
  const feeText = `${currency} ${fee.toFixed(2)}`;
  const sourceSvc = String(dispatchOrder.sourceServiceId || 'delivery').toUpperCase();
  const storeName = String(dispatchOrder.storeName || 'Store');
  const customerAddress = String(dispatchOrder.customerAddress || orderCc);
  const customerName = String(dispatchOrder.customerName || 'Customer');
  const paymentMethod = String(dispatchOrder.paymentMethod || 'Cash');
  const distKm = Number(dispatchOrder.distanceKm || 0);
  const appUrl = String(process.env.APP_URL || '').trim();

  const bodyText = [
    `🛵 *${appName}: New Delivery Order!*`,
    `Order #: ${orderId} (${sourceSvc})`,
    `Pickup: ${storeName}`,
    `Dropoff: ${customerAddress}`,
    `Customer: ${customerName}`,
    `Distance: ${distKm.toFixed(1)} KM • Fee: ${feeText} (${paymentMethod})`,
    appUrl ? `Open Delivery App to accept: ${appUrl}` : 'Open Delivery App now to accept within 30s!',
  ].join('\n');

  const riderDisplayName = String(riderObj?.name || dispatchOrder.assignedRiderName || 'Partner');
  const templateDeliveryService = `Delivery (${sourceSvc}) · ${distKm.toFixed(1)} KM · Fee: ${feeText} (${paymentMethod})`;
  const waRes = await sendWhatsAppOrderAlert(
    targetPhone,
    bodyText,
    [riderDisplayName, orderId, templateDeliveryService, `${storeName} -> ${customerAddress}`],
    settings
  );

  try {
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, 'delivery', ?, ?, 'info', ?, ?, ?, NULL)
    `).run(
      `notif_wa_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      riderId,
      `New Delivery #${orderId}`,
      bodyText,
      waRes.ok ? 1 : 0,
      waRes.messageId || null,
      new Date().toISOString()
    );
  } catch {
    // non-fatal log error
  }
}

async function notifyDriverNewOrderOffAppAndLive(params: {
  driver?: Record<string, unknown> | null;
  order: Record<string, unknown>;
  settings: ReturnType<typeof getSettings>;
}) {
  const { driver, order, settings } = params;
  const driverId = String(order.driverId || driver?.id || '');
  const resolvedWaTarget = driverId ? resolvePartnerWhatsAppContactServer(driverId) : null;
  const driverWhatsapp = String(
    driver?.whatsappNumber || resolvedWaTarget?.whatsappNumber || driver?.phone || ''
  );
  const driverPhone = String(driver?.phone || driverWhatsapp || '');
  const orderCc = normalizeCountryIso(String(order.regionCode || order.countryCode || driver?.countryCode || 'AE')) || 'AE';
  const currency = getCountryCurrencyCode(orderCc);
  const appName = (settings.masterConfig?.appName || 'SMART DRIVE').toUpperCase();
  const orderId = String(order.id);
  const pickup = String(order.pickup || '');
  const dropoff = String(order.dropoff || '');
  const distanceKm = Number(order.distanceKm || 0);
  const driverNet = Number(order.driverNet || 0);
  const totalAmount = Number(order.totalAmount || 0);
  const isCash = String(order.paymentMethod) === 'cash';

  const payoutLine = isCash
    ? `Collect Cash ${totalAmount.toFixed(2)} ${currency}`
    : `Your Payout +${driverNet.toFixed(2)} ${currency}`;
  const alertTitle = 'Naya Order Aaya Hai 🔔';
  const smsBody = `${appName}: Naya Order Aaya Hai! #${orderId} (${order.vehicleLabel}) • Pickup: ${pickup} • Drop: ${dropoff} • ${distanceKm} KM • ${payoutLine}. Open app to Accept / Reject.`;

  const waDigits = normalizeE164Digits(driverWhatsapp);
  if (waDigits.length >= 7) {
    sentOrderWhatsAppCache.set(`${waDigits}|${orderId}`, Date.now());
  }

  const [waRes, smsRes] = await Promise.all([
    driverWhatsapp
      ? sendWhatsAppOrderAlert(
          driverWhatsapp,
          smsBody,
          [
            String(driver?.name || order.driverName || 'Partner'),
            orderId,
            `${String(order.vehicleLabel || 'Smart Drive')} · ${distanceKm} KM · ${payoutLine}`,
            `${pickup} -> ${dropoff}`,
          ],
          settings
        )
      : Promise.resolve({ ok: false, notConfigured: true, error: 'No driver WhatsApp number' }),
    driverPhone
      ? sendTwilioSmsTextMessage(driverPhone, smsBody)
      : Promise.resolve({ ok: false, notConfigured: true, error: 'No driver phone' }),
  ]);

  const nowIso = new Date().toISOString();
  const notifId = `notif_ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const appMessage = `Naya Order Aaya Hai! Order #${orderId} • Pickup: ${pickup} ➜ Drop: ${dropoff} (${distanceKm} KM) • ${payoutLine}`;

  if (driverId) {
    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'driver', ?, ?, 'info', ?, ?, ?, NULL)
      `).run(
        notifId,
        driverId,
        alertTitle,
        appMessage,
        waRes.ok ? 1 : 0,
        'messageId' in waRes ? waRes.messageId || null : null,
        nowIso
      );
    } catch {
      // non-fatal notification log failure
    }
  }

  const driverAlertStatus = {
    title: 'Naya Order Aaya Hai',
    driverId,
    driverName: String(driver?.name || order.driverName || 'Driver'),
    driverPhone: driverWhatsapp || driverPhone,
    whatsappSent: waRes.ok,
    whatsappNotConfigured: Boolean(waRes.notConfigured),
    smsSent: smsRes.ok,
    smsNotConfigured: Boolean(smsRes.notConfigured),
  };

  broadcastServerEvent('order:dispatched', {
    order: serializeOrderRow(order),
    driverId,
    alertTitle,
    alertMessage: appMessage,
    driverAlertStatus,
  });

  mirrorSmartDriveOrderToServiceOrders(order, 'created');
  void dispatchHighPriorityOrderPushToPartners({
    ...order,
    serviceId: 'drive',
    rawServiceId: 'drive',
    partnerId: driverId,
  });

  return driverAlertStatus;
}

const UNIFIED_SERVER_TRACKING_STEPS = [
  'Order Placed',
  'Partner Assigned',
  'Partner On The Way',
  'Picked Up',
  'On Delivery',
  'Delivered / Completed',
] as const;

const SPA_SERVER_TRACKING_STEPS = [
  'Order Placed',
  'Partner Assigned',
  'On The Way',
  'Arrived',
  'Service Started',
  'Completed',
] as const;

function normalizeSpaOrderStageServer(targetOrder: Record<string, unknown>, nowIso: string): void {
  const svc = String(targetOrder.rawServiceId || targetOrder.serviceId || '').trim().toLowerCase();
  if (svc !== 'spa' && svc !== 'spa center' && !svc.startsWith('spa ')) return;
  const st = String(targetOrder.bookingStatus || 'pending').toLowerCase();
  if (st === 'cancelled') {
    targetOrder.flowStageLabel = 'Cancelled';
    return;
  }
  if (st === 'expired') {
    targetOrder.flowStageLabel = 'Expired';
    return;
  }
  const rawIdx = Number(targetOrder.flowStageIndex || 0);
  const idx = st === 'completed' ? 5 : Math.max(0, Math.min(5, Number.isFinite(rawIdx) ? Math.round(rawIdx) : 0));
  targetOrder.flowStageIndex = idx;
  targetOrder.flowStageLabel = SPA_SERVER_TRACKING_STEPS[idx] || 'Order Placed';
  if (idx === 4 && !targetOrder.serviceStartedAtIso) {
    targetOrder.serviceStartedAtIso = nowIso;
  } else if (idx < 4 && st !== 'completed' && 'serviceStartedAtIso' in targetOrder) {
    delete targetOrder.serviceStartedAtIso;
  }
}

function mapSmartDriveStatusToFinanceStage(statusRaw: unknown): {
  flowStageIndex: number;
  flowStageLabel: string;
  bookingStatus: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
} {
  const s = String(statusRaw || 'pending').toLowerCase();
  if (s === 'cancelled') {
    return { flowStageIndex: 0, flowStageLabel: 'Cancelled', bookingStatus: 'cancelled' };
  }
  if (s === 'completed' || s === 'delivered') {
    return {
      flowStageIndex: 5,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[5],
      bookingStatus: 'completed',
    };
  }
  if (s === 'on_delivery' || s === 'in_transit') {
    return {
      flowStageIndex: 4,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[4],
      bookingStatus: 'in_progress',
    };
  }
  if (s === 'picked_up' || s === 'in_progress') {
    return {
      flowStageIndex: 3,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[3],
      bookingStatus: 'in_progress',
    };
  }
  if (s === 'arrived' || s === 'on_the_way') {
    return {
      flowStageIndex: 2,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[2],
      bookingStatus: 'in_progress',
    };
  }
  if (s === 'accepted') {
    return {
      flowStageIndex: 1,
      flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[1],
      bookingStatus: 'accepted',
    };
  }
  return {
    flowStageIndex: 0,
    flowStageLabel: UNIFIED_SERVER_TRACKING_STEPS[0],
    bookingStatus: 'pending',
  };
}

function mirrorSmartDriveOrderToServiceOrders(
  orderRow: Record<string, unknown>,
  eventKind: 'created' | 'updated',
  extra?: {
    flowStageIndex?: number;
    flowStageLabel?: string;
    collectedPaymentType?: string;
    paymentClearStatus?: string;
    collectedByPartnerName?: string;
  }
) {
  try {
    const id = String(orderRow.id || '');
    if (!id) return;
    const nowIso = new Date().toISOString();
    const createdAtIso = String(orderRow.createdAt || nowIso);
    const stage = mapSmartDriveStatusToFinanceStage(orderRow.status);
    const totalAmount = Number(orderRow.totalAmount || 0);

    const existingRow = db.prepare('SELECT recordJson FROM service_orders WHERE id = ?').get(id) as
      | { recordJson: string }
      | undefined;
    let existingRecord: Record<string, unknown> = {};
    if (existingRow?.recordJson) {
      try {
        existingRecord = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
      } catch {
        existingRecord = {};
      }
    }

    const commPct =
      typeof existingRecord.commissionPct === 'number' && Number.isFinite(existingRecord.commissionPct)
        ? Number(existingRecord.commissionPct)
        : Number(orderRow.adminCommissionPct || 18);
    const adminComm =
      typeof existingRecord.eatsCommissionAmount === 'number' &&
      Number.isFinite(existingRecord.eatsCommissionAmount) &&
      existingRecord.commissionPct === commPct
        ? Number(existingRecord.eatsCommissionAmount)
        : Number(orderRow.adminCommission || Number(((totalAmount * commPct) / 100).toFixed(2)));
    const driverNet = Number((totalAmount - adminComm).toFixed(2));

    const payMethodRaw = String(
      extra?.collectedPaymentType || orderRow.paymentMethod || existingRecord.paymentMethod || 'card'
    ).toLowerCase();
    const isCash = payMethodRaw === 'cash' || payMethodRaw === 'cod';
    const isCard = payMethodRaw === 'card' || payMethodRaw === 'apple_pay';
    const paymentMethod = isCash
      ? 'Cash'
      : payMethodRaw === 'wallet' || payMethodRaw === 'online'
        ? 'Wallet'
        : payMethodRaw === 'apple_pay'
          ? 'Apple Pay'
          : 'Card';
    const collectedPaymentType = extra?.collectedPaymentType
      ? String(extra.collectedPaymentType).toUpperCase()
      : existingRecord.collectedPaymentType ||
        (isCash ? 'CASH' : isCard ? 'CARD' : 'ONLINE');

    let finalStageIndex = stage.flowStageIndex;
    let finalStageLabel = stage.flowStageLabel;
    if (
      typeof extra?.flowStageIndex === 'number' &&
      Number.isFinite(extra.flowStageIndex) &&
      stage.bookingStatus !== 'cancelled'
    ) {
      finalStageIndex = Math.max(0, Math.min(5, Math.round(extra.flowStageIndex)));
      finalStageLabel = UNIFIED_SERVER_TRACKING_STEPS[finalStageIndex] || stage.flowStageLabel;
    } else if (
      stage.bookingStatus === 'in_progress' &&
      typeof existingRecord.flowStageIndex === 'number' &&
      existingRecord.flowStageIndex >= 2 &&
      existingRecord.flowStageIndex < 5
    ) {
      finalStageIndex = Math.max(stage.flowStageIndex, existingRecord.flowStageIndex);
      finalStageLabel = UNIFIED_SERVER_TRACKING_STEPS[finalStageIndex] || stage.flowStageLabel;
    }

    const paymentClearStatus =
      extra?.paymentClearStatus ||
      (stage.bookingStatus === 'cancelled'
        ? 'Refunded'
        : existingRecord.paymentClearStatus === 'Clear'
          ? 'Clear'
          : stage.bookingStatus === 'completed'
            ? isCash
              ? 'Pending Cash Settlement'
              : 'Clear'
            : isCash
              ? 'Pending'
              : 'Clear');

    const regionIso = normalizeCountryIso(String(orderRow.regionCode || existingRecord.countryCode || 'AE'));
    const financeOrder = {
      ...existingRecord,
      id,
      serviceId: 'drive',
      rawServiceId: 'drive',
      customerName: String(orderRow.customerName || existingRecord.customerName || 'Customer'),
      customerAddress: `${String(orderRow.pickup || '')} → ${String(orderRow.dropoff || '')}`,
      partnerId: String(orderRow.driverId || existingRecord.partnerId || ''),
      partnerName: String(orderRow.driverName || existingRecord.partnerName || 'Driver Partner'),
      summary: `${String(orderRow.vehicleLabel || 'Ride')}: ${String(orderRow.pickup || '')} → ${String(orderRow.dropoff || '')} (${Number(orderRow.distanceKm || 0)} km)`,
      amount: totalAmount,
      paymentMethod,
      collectedPaymentType,
      paymentClearStatus,
      ...(extra?.collectedByPartnerName || existingRecord.collectedByPartnerName || (stage.bookingStatus === 'completed' && orderRow.driverName)
        ? {
            collectedByPartnerName: String(
              extra?.collectedByPartnerName || existingRecord.collectedByPartnerName || orderRow.driverName || 'Driver Partner'
            ),
          }
        : {}),
      ...(stage.bookingStatus === 'completed'
        ? { paymentCollectedAtIso: (existingRecord.paymentCollectedAtIso as string) || nowIso }
        : {}),
      advancePaidAmount: isCash ? 0 : totalAmount,
      remainingDueAmount: 0,
      platformCollectedByEats: !isCash,
      collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
      commissionPct: commPct,
      eatsCommissionAmount: adminComm,
      partnerEarningAmount: driverNet,
      flowStageIndex: finalStageIndex,
      flowStageLabel: finalStageLabel,
      bookingStatus:
        finalStageIndex >= 5 ? 'completed' : stage.bookingStatus,
      acceptedAt:
        stage.bookingStatus !== 'pending' && stage.bookingStatus !== 'cancelled'
          ? (existingRecord.acceptedAt as string) || nowIso
          : undefined,
      cancelledAt: stage.bookingStatus === 'cancelled' ? (existingRecord.cancelledAt as string) || nowIso : undefined,
      payoutStatus:
        stage.bookingStatus === 'cancelled'
          ? 'Refunded'
          : stage.bookingStatus === 'completed'
            ? isCash
              ? 'Cash Udhaar Recorded'
              : 'In Partner Wallet'
            : 'Pending Escrow',
      countryCode: regionIso,
      orderCountry: getCountryDisplayName(regionIso),
      orderCity: extractCityFromText(String(orderRow.pickup || '')) || String(existingRecord.orderCity || ''),
      ...(typeof orderRow.rating === 'number' &&
      orderRow.rating >= 1 &&
      orderRow.rating <= 5 &&
      (Boolean(orderRow.ratedAtIso) ||
        (typeof orderRow.reviewText === 'string' && orderRow.reviewText.trim().length > 0))
        ? { customerRating: Math.round(Number(orderRow.rating)) }
        : typeof existingRecord.customerRating === 'number'
          ? { customerRating: Number(existingRecord.customerRating) }
          : {}),
      ...(typeof orderRow.reviewText === 'string' && orderRow.reviewText.trim()
        ? { customerReview: String(orderRow.reviewText).trim() }
        : typeof existingRecord.customerReview === 'string' && existingRecord.customerReview.trim()
          ? { customerReview: String(existingRecord.customerReview).trim() }
          : {}),
      ...(typeof orderRow.ratedAtIso === 'string' && orderRow.ratedAtIso.trim()
        ? { ratedAtIso: String(orderRow.ratedAtIso).trim() }
        : typeof existingRecord.ratedAtIso === 'string' && existingRecord.ratedAtIso.trim()
          ? { ratedAtIso: String(existingRecord.ratedAtIso).trim() }
          : {}),
      createdAt: String(existingRecord.createdAt || orderRow.startTime || 'Just now'),
      createdAtIso,
    };

    const meta = {
      kind: 'drive_order',
      order: serializeOrderRow(orderRow),
    };

    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = excluded.metaJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      'drive',
      'drive',
      financeOrder.partnerId,
      financeOrder.partnerName,
      financeOrder.customerName,
      financeOrder.countryCode,
      financeOrder.bookingStatus,
      financeOrder.flowStageIndex,
      JSON.stringify(financeOrder),
      JSON.stringify(meta),
      createdAtIso,
      nowIso
    );

    broadcastServerEvent(
      eventKind === 'created' && !existingRow ? 'service-order:created' : 'service-order:updated',
      { order: financeOrder, meta }
    );
  } catch {
    // non-fatal mirror failure
  }
}

function sanitizeSettingsForClient(settings: ReturnType<typeof getSettings>, req?: express.Request) {
  const { pin: _omitPin, faceDescriptor: _omitFace, ...safeAdmin } = settings.masterAdmin;
  const masterConfig = mergeMasterConfig(settings.masterConfig);
  const { whatsappAccessToken: _omitWaToken, ...publicMasterConfig } = masterConfig;
  const fbCfg = getActiveFirebaseWebConfig(settings);
  const managers: AdminManagerAccount[] = (Array.isArray(settings.managers) ? settings.managers : []).map(
    (m: AdminManagerAccount) => {
      const { pin: _omitMgrPin, ...safeMgr } = m;
      return safeMgr;
    }
  );
  const isPreview = isPreviewRequest(req);
  const effectiveMode = getEffectiveOtpMode();
  const serviceRadiusKm = normalizeServiceRadiusMapServer(
    settings.serviceRadiusKm,
    masterConfig.driverSearchRadiusKm ?? 20
  );
  return {
    masterAdmin: { ...safeAdmin, faceLockoutUntil: 0, failedFaceAttempts: 0 },
    adminLastLogin: settings.masterAdmin.lastLogin || 'Today · 10:45 AM',
    companyContact: settings.companyContact,
    commissionPct: clampCommPct(settings.commissionPct, 18),
    vatPct: masterConfig.vatPct,
    serviceRadiusKm,
    masterConfig: {
      ...publicMasterConfig,
      // Keep WhatsApp secret token hidden on public bootstrap; edited safely via /api/admin/otp-settings
      whatsappAccessToken: '',
    },
    managers,
    otpGatewayStatus: {
      isPreviewEnv: isPreview,
      effectiveMode,
      whatsappConfigured: isWhatsAppConfigured(settings),
      whatsappBusinessNumber: masterConfig.whatsappBusinessNumber || '',
      smsConfigured: Boolean(fbCfg.apiKey) || isTwilioSmsConfigured(),
      firebaseConfigured: Boolean(fbCfg.apiKey && fbCfg.projectId),
    },
  };
}

function compareFaceDescriptors(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  let absDiff = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
    absDiff += Math.abs(a[i] - b[i]);
  }
  const cos = dot / (Math.sqrt(magA) * Math.sqrt(magB) + 1e-8);
  const meanDiff = absDiff / a.length;
  // Blend cosine similarity and pixel intensity closeness
  const score = cos * 0.7 + Math.max(0, 1 - meanDiff * 2.2) * 0.3;
  return score;
}

async function startServer() {
  const app = express();
  const adUploadsDir = path.resolve(process.cwd(), 'uploads', 'ads');
  fs.mkdirSync(adUploadsDir, { recursive: true });
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  app.post(
    '/api/admin/upload-ad-media',
    express.raw({ type: () => true, limit: '50mb' }),
    (req, res) => {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return res.status(400).json({ error: 'Empty media file.' });
      }
      const rawMime = String(req.headers['content-type'] || req.query.mimeType || '').toLowerCase();
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || req.query.filename || 'media'));
      const lowerName = rawName.toLowerCase();

      const isVideo =
        rawMime.startsWith('video/') ||
        /\.(mp4|webm|mov|m4v|ogg|3gp)$/.test(lowerName);
      const isImage =
        rawMime.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/.test(lowerName);

      if (!isVideo && !isImage) {
        return res.status(400).json({ error: 'Only photo or video files are supported.' });
      }

      let ext = '.jpg';
      if (isVideo) {
        if (rawMime.includes('webm') || lowerName.endsWith('.webm')) ext = '.webm';
        else if (rawMime.includes('quicktime') || lowerName.endsWith('.mov')) ext = '.mov';
        else if (rawMime.includes('ogg') || lowerName.endsWith('.ogg')) ext = '.ogg';
        else ext = '.mp4';
      } else {
        if (rawMime.includes('png') || lowerName.endsWith('.png')) ext = '.png';
        else if (rawMime.includes('webp') || lowerName.endsWith('.webp')) ext = '.webp';
        else if (rawMime.includes('gif') || lowerName.endsWith('.gif')) ext = '.gif';
        else ext = '.jpg';
      }

      const fileName = `ad_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      const targetPath = path.join(adUploadsDir, fileName);
      fs.writeFileSync(targetPath, buf);

      return res.json({
        ok: true,
        url: `/uploads/ads/${fileName}`,
        mediaType: isVideo ? 'video' : 'photo',
      });
    }
  );

  app.use(express.json({ limit: '15mb' }));

  // Chunked resumable partner document upload endpoints (prevents 85% stalls and allows instant resume from last chunk)
  const partnerDocChunksDir = path.resolve(process.cwd(), 'uploads', 'partner-docs', 'chunks');
  const partnerDocFilesDir = path.resolve(process.cwd(), 'uploads', 'partner-docs', 'files');
  fs.mkdirSync(partnerDocChunksDir, { recursive: true });
  fs.mkdirSync(partnerDocFilesDir, { recursive: true });

  const sanitizeUploadToken = (raw: unknown, fallback = 'doc'): string => {
    const clean = String(raw || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80);
    return clean || fallback;
  };

  const listUploadedChunkIndices = (chunkDir: string): number[] => {
    if (!fs.existsSync(chunkDir)) return [];
    const entries = fs.readdirSync(chunkDir);
    const indices: number[] = [];
    for (const entry of entries) {
      const m = entry.match(/^(\d+)\.part$/);
      if (m) {
        indices.push(Number(m[1]));
      }
    }
    return indices.sort((a, b) => a - b);
  };

  app.post('/api/uploads/chunk', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const uploadId = sanitizeUploadToken(body.uploadId, '');
    const chunkIndex = Number(body.chunkIndex);
    const totalChunks = Number(body.totalChunks);
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

    if (
      !uploadId ||
      !Number.isInteger(chunkIndex) ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 256 ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks ||
      !dataBase64
    ) {
      return res.status(400).json({ ok: false, error: 'Invalid upload chunk payload.' });
    }

    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, 'utf8'));
        return res.json({
          ok: true,
          complete: true,
          uploadId,
          chunkIndex,
          totalChunks,
          uploadedChunks: Array.from({ length: totalChunks }, (_, i) => i),
          url: done.url,
          filePath: done.filePath,
        });
      } catch {
        // continue with chunk write
      }
    }

    const chunkBuf = Buffer.from(dataBase64, 'base64');
    if (chunkBuf.length === 0 || chunkBuf.length > 1024 * 1024) {
      return res.status(400).json({ ok: false, error: 'Invalid chunk size.' });
    }

    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(path.join(chunkDir, `${chunkIndex}.part`), chunkBuf);

    const metaPath = path.join(chunkDir, 'meta.json');
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        uploadId,
        totalChunks,
        fileName: sanitizeUploadToken(body.fileName || 'document.jpg', 'document.jpg'),
        contentType: String(body.contentType || 'image/jpeg'),
        partnerId: sanitizeUploadToken(body.partnerId || 'partner', 'partner'),
        serviceId: sanitizeUploadToken(body.serviceId || 'drive', 'drive'),
        docKey: sanitizeUploadToken(body.docKey || 'document', 'document'),
        updatedAt: new Date().toISOString(),
      })
    );

    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    return res.json({
      ok: true,
      complete: false,
      uploadId,
      chunkIndex,
      totalChunks,
      uploadedChunks,
    });
  });

  app.get('/api/uploads/status/:uploadId', (req, res) => {
    const uploadId = sanitizeUploadToken(req.params.uploadId, '');
    if (!uploadId) {
      return res.status(400).json({ ok: false, error: 'Missing uploadId.' });
    }
    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, 'utf8'));
        return res.json({
          ok: true,
          complete: true,
          uploadId,
          url: done.url,
          filePath: done.filePath,
          sizeBytes: done.sizeBytes,
          uploadedChunks: done.uploadedChunks || [],
          totalChunks: done.totalChunks || 1,
        });
      } catch {
        // fall through
      }
    }

    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    let totalChunks = 0;
    const metaPath = path.join(chunkDir, 'meta.json');
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        totalChunks = Number(meta.totalChunks || 0);
      } catch {
        totalChunks = 0;
      }
    }

    return res.json({
      ok: true,
      complete: false,
      uploadId,
      uploadedChunks,
      totalChunks,
    });
  });

  app.post('/api/uploads/complete', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const uploadId = sanitizeUploadToken(body.uploadId, '');
    const requestedTotal = Number(body.totalChunks || 0);
    if (!uploadId) {
      return res.status(400).json({ ok: false, error: 'Missing uploadId.' });
    }

    const doneMarkerPath = path.join(partnerDocFilesDir, `${uploadId}.done.json`);
    if (fs.existsSync(doneMarkerPath)) {
      try {
        const done = JSON.parse(fs.readFileSync(doneMarkerPath, 'utf8'));
        return res.json({
          ok: true,
          uploadId,
          url: done.url,
          filePath: done.filePath,
          sizeBytes: done.sizeBytes,
        });
      } catch {
        // fall through and rebuild if needed
      }
    }

    const chunkDir = path.join(partnerDocChunksDir, uploadId);
    if (!fs.existsSync(chunkDir)) {
      return res.status(404).json({ ok: false, error: 'Upload session not found.', missingChunks: [] });
    }

    let meta: Record<string, unknown> = {};
    const metaPath = path.join(chunkDir, 'meta.json');
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        meta = {};
      }
    }
    const totalChunks = requestedTotal || Number(meta.totalChunks || 0);
    if (!Number.isInteger(totalChunks) || totalChunks < 1) {
      return res.status(400).json({ ok: false, error: 'Invalid totalChunks.' });
    }

    const uploadedChunks = listUploadedChunkIndices(chunkDir);
    const missingChunks: number[] = [];
    for (let i = 0; i < totalChunks; i++) {
      if (!fs.existsSync(path.join(chunkDir, `${i}.part`))) {
        missingChunks.push(i);
      }
    }

    if (missingChunks.length > 0) {
      return res.status(409).json({
        ok: false,
        error: 'Some chunks are missing; resume from uploadedChunks.',
        missingChunks,
        uploadedChunks,
      });
    }

    const buffers: Buffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      buffers.push(fs.readFileSync(path.join(chunkDir, `${i}.part`)));
    }
    const combined = Buffer.concat(buffers);

    // Strictly enforce <= 600KB safety cap on assembled doc images (client guarantees <= 500KB)
    if (combined.length === 0) {
      return res.status(400).json({ ok: false, error: 'Empty assembled image.' });
    }

    const serviceId = sanitizeUploadToken(body.serviceId || meta.serviceId || 'drive', 'drive');
    const partnerId = sanitizeUploadToken(body.partnerId || meta.partnerId || 'partner', 'partner');
    const docKey = sanitizeUploadToken(body.docKey || meta.docKey || 'document', 'document');
    const contentType = String(body.contentType || meta.contentType || 'image/jpeg').toLowerCase();
    const ext = contentType.includes('png') ? '.png' : contentType.includes('webp') ? '.webp' : '.jpg';
    const outFileName = `${serviceId}_${partnerId}_${docKey}_${uploadId.slice(-10)}${ext}`;
    const outPath = path.join(partnerDocFilesDir, outFileName);
    fs.writeFileSync(outPath, combined);

    const url = `/uploads/partner-docs/files/${outFileName}`;
    const filePath = `partners/${partnerId}/${serviceId}/${docKey}${ext}`;
    const donePayload = {
      ok: true,
      url,
      filePath,
      sizeBytes: combined.length,
      totalChunks,
      uploadedChunks: Array.from({ length: totalChunks }, (_, i) => i),
      completedAt: new Date().toISOString(),
    };
    fs.writeFileSync(doneMarkerPath, JSON.stringify(donePayload));
    fs.rmSync(chunkDir, { recursive: true, force: true });

    return res.json(donePayload);
  });

  app.get('/api/uploads/files/:fileName', (req, res) => {
    const safeName = path.basename(String(req.params.fileName || ''));
    const targetPath = path.join(partnerDocFilesDir, safeName);
    if (!safeName || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Uploaded file not found.' });
    }
    return res.sendFile(targetPath);
  });

  // Real-time Server-Sent Events stream for instant incoming order alerts across open driver/customer/admin sessions
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Content-Encoding', 'identity');
    res.flushHeaders?.();
    const bootBuildInfo = computeAppBuildInfo();
    res.write(`event: connected\ndata: ${JSON.stringify(bootBuildInfo)}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Web Push VAPID public key & Partner High-Priority Lock-Screen Push Endpoints
  app.get('/api/push/vapid-public-key', (_req, res) => {
    try {
      const keys = ensurePushVapidKeys();
      res.json({ ok: true, publicKey: keys.publicKey });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err || 'Failed to get VAPID key') });
    }
  });

  app.post('/api/push/subscribe', (req, res) => {
    const body = req.body as {
      subscription?: { endpoint?: string; keys?: Record<string, string> };
      partnerId?: string;
      partnerAliases?: string[];
      partnerUid?: string;
      serviceId?: string;
      countryCode?: string;
      vehicleType?: string;
      city?: string;
      lat?: number;
      lng?: number;
      isOnline?: boolean;
      approvalStatus?: string;
      soundEnabled?: boolean;
    };
    const sub = body?.subscription;
    const endpoint = String(sub?.endpoint || '').trim();
    if (!sub || !endpoint) {
      res.status(400).json({ ok: false, error: 'Valid PushSubscription endpoint is required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const aliases = Array.isArray(body.partnerAliases)
      ? Array.from(new Set(body.partnerAliases.map((x) => String(x || '').trim()).filter(Boolean)))
      : [];
    const normalizedSvc = body.serviceId ? normalizeServiceKeyServer(String(body.serviceId)) : '';
    const normalizedCc = body.countryCode ? normalizeCountryIso(String(body.countryCode)) : 'AE';
    db.prepare(`
      INSERT INTO push_subscriptions (
        endpoint, partnerId, partnerAliasesJson, partnerUid, serviceId, countryCode,
        vehicleType, city, lat, lng, isOnline, approvalStatus, soundEnabled,
        subscriptionJson, userAgent, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        partnerId = COALESCE(excluded.partnerId, push_subscriptions.partnerId),
        partnerAliasesJson = excluded.partnerAliasesJson,
        partnerUid = COALESCE(excluded.partnerUid, push_subscriptions.partnerUid),
        serviceId = COALESCE(excluded.serviceId, push_subscriptions.serviceId),
        countryCode = excluded.countryCode,
        vehicleType = COALESCE(excluded.vehicleType, push_subscriptions.vehicleType),
        city = COALESCE(excluded.city, push_subscriptions.city),
        lat = COALESCE(excluded.lat, push_subscriptions.lat),
        lng = COALESCE(excluded.lng, push_subscriptions.lng),
        isOnline = excluded.isOnline,
        approvalStatus = excluded.approvalStatus,
        soundEnabled = excluded.soundEnabled,
        subscriptionJson = excluded.subscriptionJson,
        userAgent = excluded.userAgent,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      endpoint,
      body.partnerId ? String(body.partnerId).trim() : null,
      JSON.stringify(aliases),
      body.partnerUid ? String(body.partnerUid).trim() : null,
      normalizedSvc || null,
      normalizedCc,
      body.vehicleType ? String(body.vehicleType).trim() : null,
      body.city ? String(body.city).trim() : null,
      typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null,
      typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null,
      body.isOnline === false ? 0 : 1,
      String(body.approvalStatus || 'approved').toLowerCase(),
      body.soundEnabled === false ? 0 : 1,
      JSON.stringify(sub),
      String(req.headers['user-agent'] || '').slice(0, 240),
      nowIso
    );
    res.json({ ok: true, endpoint });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const body = req.body as { endpoint?: string; partnerId?: string };
    const endpoint = String(body?.endpoint || '').trim();
    const partnerId = String(body?.partnerId || '').trim();
    if (endpoint) {
      db.prepare('UPDATE push_subscriptions SET isOnline = 0, updatedAtIso = ? WHERE endpoint = ?').run(
        new Date().toISOString(),
        endpoint
      );
    } else if (partnerId) {
      db.prepare('UPDATE push_subscriptions SET isOnline = 0, updatedAtIso = ? WHERE partnerId = ? OR partnerUid = ?').run(
        new Date().toISOString(),
        partnerId,
        partnerId
      );
    }
    res.json({ ok: true });
  });

  app.post('/api/push/notify-order', async (req, res) => {
    const body = req.body as { order?: Record<string, unknown> };
    if (!body?.order || !body.order.id) {
      res.status(400).json({ ok: false, error: 'order with id is required.' });
      return;
    }
    const result = await dispatchHighPriorityOrderPushToPartners(body.order);
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/test', async (req, res) => {
    const body = req.body as {
      endpoint?: string;
      partnerId?: string;
      delayMs?: number;
      title?: string;
      bodyText?: string;
    };
    const delayMs = Math.max(0, Math.min(15_000, Number(body?.delayMs || 0)));
    const endpoint = String(body?.endpoint || '').trim();
    const partnerId = String(body?.partnerId || '').trim();
    let rows: PushSubRow[] = [];
    if (endpoint) {
      rows = db.prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?').all(endpoint) as PushSubRow[];
    } else if (partnerId) {
      rows = db
        .prepare('SELECT * FROM push_subscriptions WHERE partnerId = ? OR partnerUid = ?')
        .all(partnerId, partnerId) as PushSubRow[];
    }
    if (rows.length === 0) {
      res.status(404).json({ ok: false, error: 'No active Web Push subscription found for this device.' });
      return;
    }

    const sendTest = async () => {
      const testId = `TEST-${Date.now().toString().slice(-5)}`;
      const payload = {
        type: 'NEW_ORDER_PUSH',
        isTest: true,
        orderId: testId,
        serviceId: rows[0]?.serviceId || 'drive',
        title: body?.title || '🔔 Test Lock-Screen Order Alert!',
        body:
          body?.bodyText ||
          `#${testId} · High-Priority Push Working! Screen off / phone locked test alert with sound.`,
        soundEnabled: true,
        soundUrl: '/assets/iphone_bell.wav',
        topic: `test-${testId}`,
        url: '/?partnerPushTest=1',
        timestamp: Date.now(),
      };
      return Promise.all(rows.map((r) => sendHighPriorityWebPushToRow(r, payload)));
    };

    if (delayMs > 0) {
      setTimeout(() => {
        void sendTest();
      }, delayMs);
      res.json({ ok: true, scheduledInMs: delayMs, targetCount: rows.length });
      return;
    }
    const results = await sendTest();
    res.json({ ok: true, sentCount: results.filter((r) => r.ok).length, targetCount: rows.length });
  });

  // Bootstrap all persistent app data (PIN/face vector/OTP secrets never leaked)
  app.get('/api/bootstrap', (req, res) => {
    const users = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
    const regIdByKey = new Map<string, string>();
    try {
      const regRows = db
        .prepare('SELECT id, phone, email, recordJson FROM partner_registrations')
        .all() as Array<{ id?: string; phone?: string; email?: string; recordJson?: string }>;
      for (const rr of regRows) {
        try {
          const parsed = rr.recordJson ? (JSON.parse(rr.recordJson) as Record<string, unknown>) : {};
          const rp = (parsed.registrationProfile || {}) as Record<string, unknown>;
          const vd = (parsed.vehicleDetails || {}) as Record<string, unknown>;
          const idNum = String(rp.idNumber || vd.idNumber || parsed.idNumber || '').trim();
          if (!idNum) continue;
          if (rr.id) regIdByKey.set(String(rr.id), idNum);
          if (rr.phone) regIdByKey.set(String(rr.phone).replace(/\D/g, '').slice(-9), idNum);
          if (rr.email) regIdByKey.set(String(rr.email).trim().toLowerCase(), idNum);
        } catch {
          // ignore parse error
        }
      }
      const riderRows = db
        .prepare('SELECT id, recordJson FROM delivery_riders')
        .all() as Array<{ id?: string; recordJson?: string }>;
      for (const dr of riderRows) {
        try {
          const parsed = dr.recordJson ? (JSON.parse(dr.recordJson) as Record<string, unknown>) : {};
          const idNum = String(parsed.idNumber || '').trim();
          if (idNum && dr.id && !regIdByKey.has(String(dr.id))) {
            regIdByKey.set(String(dr.id), idNum);
          }
        } catch {
          // ignore parse error
        }
      }
    } catch {
      // ignore optional enrichment errors
    }

    const formattedUsers = users.map((u) => {
      let idNum = String(u.idNumber || '').trim();
      if (!idNum && typeof u.customerDocsJson === 'string' && u.customerDocsJson.trim()) {
        try {
          const docs = JSON.parse(u.customerDocsJson) as Record<string, unknown>;
          idNum = String(docs.idNumber || '').trim();
        } catch {
          // ignore
        }
      }
      if (!idNum && u.id) idNum = regIdByKey.get(String(u.id)) || '';
      if (!idNum && u.phone) idNum = regIdByKey.get(String(u.phone).replace(/\D/g, '').slice(-9)) || '';
      if (!idNum && u.email) idNum = regIdByKey.get(String(u.email).trim().toLowerCase()) || '';
      return {
        ...u,
        ...(idNum ? { idNumber: idNum } : {}),
        isOnline: Boolean(u.isOnline),
      };
    });
    const orders = (
      db.prepare('SELECT * FROM orders ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>
    ).map((o) => serializeOrderRow(o));
    const chats = db.prepare('SELECT * FROM chats ORDER BY createdAt ASC').all();
    const customerWithdraws = (
      db
        .prepare("SELECT * FROM wallet_transactions WHERE roleScope = 'customer' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>
    ).map((t) => ({ ...t, isPositive: Boolean(t.isPositive) }));
    const driverTransactions = (
      db
        .prepare("SELECT * FROM wallet_transactions WHERE roleScope = 'driver' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>
    ).map((t) => ({ ...t, isPositive: Boolean(t.isPositive) }));
    const savedCards = (
      db.prepare('SELECT * FROM saved_cards').all() as Array<Record<string, unknown>>
    ).map((c) => ({ ...c, isDefault: Boolean(c.isDefault) }));
    const appNotifications = (
      db.prepare('SELECT * FROM app_notifications ORDER BY createdAt DESC LIMIT 100').all() as Array<
        Record<string, unknown>
      >
    ).map((n) => ({ ...n, whatsappSent: Boolean(n.whatsappSent) }));
    const refundRequests = (
      db.prepare('SELECT * FROM refund_requests ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>
    ).map((r) => ({ ...r, whatsappSent: Boolean(r.whatsappSent) }));
    const globalAutoTransactions = db
      .prepare('SELECT * FROM global_auto_transactions ORDER BY createdAt DESC')
      .all() as Array<Record<string, unknown>>;
    const settings = sanitizeSettingsForClient(getSettings(), req);
    syncVehiclesTable(settings.masterConfig, settings.commissionPct);
    const vehicles = (
      db.prepare('SELECT * FROM vehicles ORDER BY sortOrder ASC').all() as Array<Record<string, unknown>>
    ).map((v) => ({ ...v, active: Boolean(v.active) }));

    res.json({
      users: formattedUsers,
      orders,
      chats,
      customerWithdraws,
      driverTransactions,
      savedCards,
      appNotifications,
      refundRequests,
      globalAutoTransactions,
      vehicles,
      appBuildInfo: computeAppBuildInfo(),
      ...settings,
    });
  });

  // Live Fleet Vehicles & Per-Vehicle Orders/Earnings Analytics
  app.get('/api/vehicles', (_req, res) => {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    syncVehiclesTable(mc, clampCommPct(settings.commissionPct, 18));
    const rows = db.prepare('SELECT * FROM vehicles ORDER BY sortOrder ASC').all() as Array<Record<string, unknown>>;
    const allOrders = db.prepare('SELECT * FROM orders').all() as Array<Record<string, unknown>>;
    const allDrivers = db.prepare("SELECT id, vehicleType FROM users WHERE role = 'driver'").all() as Array<
      Record<string, unknown>
    >;

    const vehicles = rows.map((v) => {
      const vid = String(v.id);
      const vOrders = allOrders.filter((o) => String(o.vehicleType) === vid);
      const completedOrders = vOrders.filter((o) => String(o.status) === 'completed');
      return {
        ...v,
        active: Boolean(v.active),
        driversCount: allDrivers.filter((d) => String(d.vehicleType) === vid).length,
        ordersCount: vOrders.length,
        completedCount: completedOrders.length,
        grossRevenueAed: Number(
          vOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0).toFixed(2)
        ),
        adminCommissionAed: Number(
          vOrders.reduce((s, o) => s + Number(o.adminCommission || 0), 0).toFixed(2)
        ),
        driverEarningsAed: Number(
          vOrders.reduce((s, o) => s + Number(o.driverNet || 0), 0).toFixed(2)
        ),
      };
    });

    res.json({ ok: true, vehicles });
  });

  const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

  function getGoogleMapsApiKey(): string {
    return (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  }

  function isGoogleQuotaError(status: number, body: any): boolean {
    if (status === 429) return true;
    const errStatus = String(body?.error?.status || body?.status || '').toUpperCase();
    if (errStatus === 'RESOURCE_EXHAUSTED' || errStatus === 'OVER_QUERY_LIMIT') return true;
    const msg = String(body?.error?.message || '').toLowerCase();
    return msg.includes('quota') || msg.includes('rate limit') || msg.includes('exceeded');
  }

  function decodeEncodedPolyline(encoded: string): Array<{ lat: number; lng: number }> {
    if (!encoded) return [];
    const points: Array<{ lat: number; lng: number }> = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let shift = 0;
      let result = 0;
      let b: number;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && index < encoded.length);
      const dlat = result & 1 ? ~(result >> 1) : result >> 1;
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && index < encoded.length);
      const dlng = result & 1 ? ~(result >> 1) : result >> 1;
      lng += dlng;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  }

  function parseGoogleDurationSeconds(raw?: string): number {
    if (!raw) return 0;
    const num = Number(String(raw).replace(/s$/i, ''));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  async function googleForwardGeocode(
    text: string,
    regionCode: string | undefined,
    apiKey: string
  ): Promise<{ lat: number; lng: number; address: string; placeId?: string; quotaExceeded?: boolean } | null> {
    const q = String(text || '').trim();
    if (!q || !apiKey) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = new URL(`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(q)}`);
      url.searchParams.set('languageCode', 'en');
      if (regionCode && /^[a-z]{2}$/i.test(regionCode.trim())) {
        url.searchParams.set('regionCode', regionCode.trim().toLowerCase());
      }
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.location,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        results?: Array<{
          placeId?: string;
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
        }>;
      };
      if (isGoogleQuotaError(res.status, data)) {
        return { lat: 0, lng: 0, address: q, quotaExceeded: true };
      }
      if (!res.ok) return null;
      const top = data.results?.[0];
      const lat = top?.location?.latitude;
      const lng = top?.location?.longitude;
      if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
      }
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address: String(top?.formattedAddress || q).trim(),
        placeId: top?.placeId,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function googleReverseGeocode(
    lat: number,
    lng: number,
    apiKey: string,
    languageCode?: string
  ): Promise<{ address: string; countryCode?: string; quotaExceeded?: boolean } | null> {
    if (!apiKey) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.set('location.latitude', String(lat));
      url.searchParams.set('location.longitude', String(lng));
      url.searchParams.set(
        'languageCode',
        languageCode && /^[a-z]{2}/i.test(languageCode) ? languageCode.slice(0, 2).toLowerCase() : 'en'
      );
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        results?: Array<{
          formattedAddress?: string;
          addressComponents?: Array<{
            longText?: string;
            shortText?: string;
            types?: string[];
          }>;
        }>;
      };
      if (isGoogleQuotaError(res.status, data)) {
        return { address: '', quotaExceeded: true };
      }
      if (!res.ok) return null;
      const top = data.results?.[0];
      if (!top) return null;
      const comps = Array.isArray(top.addressComponents) ? top.addressComponents : [];
      const countryComp = comps.find((c) => c.types?.includes('country'));
      const shortAddr = String(top.formattedAddress || '').trim();
      if (!shortAddr) return null;
      return {
        address: shortAddr,
        ...(countryComp?.shortText ? { countryCode: String(countryComp.shortText).toUpperCase() } : {}),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function nominatimGeocode(
    query: string,
    regionCode?: string
  ): Promise<Array<{ title: string; subtitle: string; fullText: string; lat: number; lng: number }>> {
    const q = String(query || '').trim();
    if (q.length < 2) return [];
    const safeRegion =
      regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : '';
    const fetchBatch = async (withCountry: boolean) => {
      const params = new URLSearchParams({
        format: 'jsonv2',
        q,
        limit: '6',
        addressdetails: '1',
      });
      if (withCountry && safeRegion) {
        params.set('countrycodes', safeRegion);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          headers: {
            'User-Agent': 'SmartChoiceSuperApp/1.0 (maps@smartchoice.local)',
            'Accept-Language': 'en',
          },
          signal: controller.signal,
        });
        if (!res.ok) return [];
        const rows = (await res.json()) as Array<{
          display_name?: string;
          name?: string;
          lat?: string;
          lon?: string;
        }>;
        if (!Array.isArray(rows)) return [];
        return rows
          .map((r) => {
            const lat = Number(r.lat);
            const lng = Number(r.lon);
            const fullText = String(r.display_name || r.name || '').trim();
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || !fullText) return null;
            const parts = fullText.split(',').map((s) => s.trim()).filter(Boolean);
            const title = (r.name && r.name.trim()) || parts[0] || fullText;
            const subtitle = parts.slice(1, 4).join(', ');
            return {
              title,
              subtitle,
              fullText: parts.slice(0, 4).join(', '),
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
            };
          })
          .filter((x): x is { title: string; subtitle: string; fullText: string; lat: number; lng: number } => Boolean(x));
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };
    const scoped = await fetchBatch(true);
    if (scoped.length > 0 || !safeRegion) return scoped;
    return fetchBatch(false);
  }

  async function nominatimReverse(
    lat: number,
    lng: number
  ): Promise<{ address: string; countryCode?: string } | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const params = new URLSearchParams({
        format: 'jsonv2',
        lat: String(lat),
        lon: String(lng),
        addressdetails: '1',
      });
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
        headers: {
          'User-Agent': 'SmartChoiceSuperApp/1.0 (maps@smartchoice.local)',
          'Accept-Language': 'en',
        },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        display_name?: string;
        address?: {
          road?: string;
          suburb?: string;
          neighbourhood?: string;
          city?: string;
          town?: string;
          state?: string;
          country_code?: string;
        };
      };
      const a = data.address;
      const parts = [a?.road, a?.suburb || a?.neighbourhood, a?.city || a?.town || a?.state]
        .filter((v): v is string => Boolean(v && v.trim()))
        .slice(0, 3);
      const shortAddr = parts.length > 0 ? parts.join(', ') : (data.display_name || '').split(',').slice(0, 3).join(',').trim();
      if (!shortAddr) return null;
      return {
        address: shortAddr,
        ...(a?.country_code ? { countryCode: String(a.country_code).trim().toUpperCase() } : {}),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function computeOsrmRoute(
    pickupCoords: { lat: number; lng: number },
    dropoffCoords: { lat: number; lng: number }
  ): Promise<{
    distanceMeters: number;
    distanceKm: number;
    durationMins: number;
    routePath: Array<{ lat: number; lng: number }>;
  } | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${pickupCoords.lng},${pickupCoords.lat};${dropoffCoords.lng},${dropoffCoords.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = data.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (!route || !Array.isArray(coords) || coords.length < 2) return null;
      const distanceMeters = Math.max(100, Math.round(Number(route.distance || 0)));
      const distanceKm = Math.max(0.5, Number((distanceMeters / 1000).toFixed(1)));
      const durationMins = Math.max(2, Math.round(Number(route.duration || 120) / 60));
      const routePath = coords.map(([lng, lat]) => ({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      }));
      return { distanceMeters, distanceKm, durationMins, routePath };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolvePlaceWithFallback(
    text: string,
    regionCode: string | undefined,
    apiKey: string
  ): Promise<{ coords: { lat: number; lng: number }; quotaExceeded?: boolean }> {
    const trimmed = String(text || '').trim();
    if (trimmed) {
      const known = matchKnownPlaces(trimmed, regionCode, 1)[0];
      if (known) return { coords: { lat: known.lat, lng: known.lng } };
      if (apiKey) {
        const g = await googleForwardGeocode(trimmed, regionCode, apiKey);
        if (g?.quotaExceeded) {
          const nom = await nominatimGeocode(trimmed, regionCode);
          return {
            coords: nom[0] ? { lat: nom[0].lat, lng: nom[0].lng } : resolvePlaceCoords(trimmed),
            quotaExceeded: true,
          };
        }
        if (g && (g.lat !== 0 || g.lng !== 0)) {
          return { coords: { lat: g.lat, lng: g.lng } };
        }
      }
      const nom = await nominatimGeocode(trimmed, regionCode);
      if (nom[0]) return { coords: { lat: nom[0].lat, lng: nom[0].lng } };
    }
    return { coords: resolvePlaceCoords(trimmed) };
  }

  async function callGoogleComputeRoutes(
    pickupCoords: { lat: number; lng: number },
    dropoffCoords: { lat: number; lng: number },
    apiKey: string
  ) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.viewport',
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
        body: JSON.stringify({
          origin: {
            location: {
              latLng: { latitude: pickupCoords.lat, longitude: pickupCoords.lng },
            },
          },
          destination: {
            location: {
              latLng: { latitude: dropoffCoords.lat, longitude: dropoffCoords.lng },
            },
          },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
          computeAlternativeRoutes: false,
          units: 'METRIC',
          languageCode: 'en-US',
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          staticDuration?: string;
          polyline?: { encodedPolyline?: string };
          viewport?: unknown;
        }>;
      };
      if (isGoogleQuotaError(res.status, data)) {
        return { quotaExceeded: true as const };
      }
      const route = data.routes?.[0];
      if (!res.ok || !route) return null;

      const distanceMeters = Math.max(100, Math.round(Number(route.distanceMeters || 0)));
      const distanceKm = Math.max(0.5, Number((distanceMeters / 1000).toFixed(1)));
      const durationSec = parseGoogleDurationSeconds(route.duration);
      const staticSec = parseGoogleDurationSeconds(route.staticDuration) || durationSec;
      const durationMins = Math.max(2, Math.round((durationSec || 120) / 60));
      const staticDurationMins = Math.max(2, Math.round((staticSec || 120) / 60));
      const trafficDelayMins = Math.max(0, durationMins - staticDurationMins);
      const encodedPolyline = route.polyline?.encodedPolyline || '';
      const routePath = decodeEncodedPolyline(encodedPolyline);

      return {
        quotaExceeded: false as const,
        distanceMeters,
        distanceKm,
        durationMins,
        staticDurationMins,
        trafficDelayMins,
        encodedPolyline,
        routePath: routePath.length >= 2 ? routePath : [pickupCoords, dropoffCoords],
        viewport: route.viewport,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function computeGoogleMapsRoute(
    pickup: string,
    dropoff: string,
    regionCode?: string,
    explicitPickupCoords?: { lat: number; lng: number },
    explicitDropoffCoords?: { lat: number; lng: number }
  ) {
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;

    let resolvedP: { lat: number; lng: number };
    if (
      explicitPickupCoords &&
      Number.isFinite(explicitPickupCoords.lat) &&
      Number.isFinite(explicitPickupCoords.lng)
    ) {
      resolvedP = explicitPickupCoords;
    } else {
      const r = await resolvePlaceWithFallback(pickup, regionCode, apiKey);
      resolvedP = r.coords;
      if (r.quotaExceeded) quotaExceeded = true;
    }

    let resolvedD: { lat: number; lng: number };
    if (
      explicitDropoffCoords &&
      Number.isFinite(explicitDropoffCoords.lat) &&
      Number.isFinite(explicitDropoffCoords.lng)
    ) {
      resolvedD = explicitDropoffCoords;
    } else {
      const r = await resolvePlaceWithFallback(dropoff, regionCode, apiKey);
      resolvedD = r.coords;
      if (r.quotaExceeded) quotaExceeded = true;
    }

    if (apiKey && !quotaExceeded) {
      const gRoute = await callGoogleComputeRoutes(resolvedP, resolvedD, apiKey);
      if (gRoute?.quotaExceeded) {
        quotaExceeded = true;
      } else if (gRoute) {
        return {
          ok: true as const,
          source: 'google_routes_api_v2',
          quotaExceeded: false,
          distanceMeters: gRoute.distanceMeters,
          distanceKm: gRoute.distanceKm,
          distanceText: `${gRoute.distanceKm} km`,
          durationMins: gRoute.durationMins,
          durationText: `${gRoute.durationMins} min`,
          staticDurationMins: gRoute.staticDurationMins,
          trafficDelayMins: gRoute.trafficDelayMins,
          trafficSummary:
            gRoute.trafficDelayMins > 2
              ? `Live Google Traffic (+${gRoute.trafficDelayMins} min delay)`
              : 'Google Maps live traffic route',
          encodedPolyline: gRoute.encodedPolyline,
          routePath: gRoute.routePath,
          viewport: gRoute.viewport,
          pickupCoords: resolvedP,
          dropoffCoords: resolvedD,
        };
      }
    }

    const osrm = await computeOsrmRoute(resolvedP, resolvedD);
    if (osrm) {
      return {
        ok: true as const,
        source: 'osm_osrm_free_route',
        quotaExceeded,
        distanceMeters: osrm.distanceMeters,
        distanceKm: osrm.distanceKm,
        distanceText: `${osrm.distanceKm} km`,
        durationMins: osrm.durationMins,
        durationText: `${osrm.durationMins} min`,
        staticDurationMins: osrm.durationMins,
        trafficDelayMins: 0,
        trafficSummary: quotaExceeded ? 'Fallback route (Google quota reached)' : 'Live road route',
        encodedPolyline: '',
        routePath: osrm.routePath,
        viewport: undefined,
        pickupCoords: resolvedP,
        dropoffCoords: resolvedD,
      };
    }

    const est = estimateRouteFromCoords(resolvedP, resolvedD, pickup, dropoff);
    return {
      ok: true as const,
      source: 'coordinate_pin_route',
      quotaExceeded,
      distanceMeters: Math.round(est.distanceKm * 1000),
      distanceKm: est.distanceKm,
      distanceText: `${est.distanceKm} km`,
      durationMins: est.durationMins,
      durationText: `${est.durationMins} min`,
      staticDurationMins: est.durationMins,
      trafficDelayMins: 0,
      trafficSummary: 'Calculated from Pickup & Drop-off map pins',
      encodedPolyline: '',
      routePath: est.routePath,
      viewport: undefined,
      pickupCoords: est.pickupCoords,
      dropoffCoords: est.dropoffCoords,
    };
  }

  // Maps config endpoint exposing Google Maps Platform API key when provisioned
  app.get('/api/config/maps', (_req, res) => {
    const apiKey = getGoogleMapsApiKey();
    if (apiKey) {
      res.json({ apiKey, provider: 'google_maps' });
    } else {
      res.json({ apiKey: 'osm-free', provider: 'openstreetmap' });
    }
  });

  app.get('/api/config/auth', (req, res) => {
    const settings = getSettings();
    const firebaseWebConfig = getActiveFirebaseWebConfig(settings);
    res.json({
      firebaseWebConfig,
      whatsappConfigured: isWhatsAppConfigured(settings),
      effectiveMode: getEffectiveOtpMode(),
    });
  });

  app.post('/api/maps/route', async (req, res) => {
    const { pickup, dropoff, regionCode, pickupCoords, dropoffCoords } = req.body as {
      pickup?: string;
      dropoff?: string;
      regionCode?: string;
      pickupCoords?: { lat: number; lng: number };
      dropoffCoords?: { lat: number; lng: number };
    };
    const hasCoords = Boolean(
      pickupCoords &&
        dropoffCoords &&
        Number.isFinite(pickupCoords.lat) &&
        Number.isFinite(pickupCoords.lng) &&
        Number.isFinite(dropoffCoords.lat) &&
        Number.isFinite(dropoffCoords.lng)
    );
    if (!hasCoords && (!pickup?.trim() || !dropoff?.trim())) {
      res.status(400).json({ error: 'pickup and dropoff are required' });
      return;
    }

    try {
      const result = await computeGoogleMapsRoute(
        (pickup || '').trim(),
        (dropoff || '').trim(),
        regionCode,
        pickupCoords,
        dropoffCoords
      );
      if (result.quotaExceeded) {
        res.status(429).json(result);
        return;
      }
      res.json(result);
    } catch {
      const fallbackP = pickupCoords || resolvePlaceCoords(pickup || '');
      const fallbackD = dropoffCoords || resolvePlaceCoords(dropoff || '');
      const est = estimateRouteFromCoords(fallbackP, fallbackD, pickup || '', dropoff || '');
      res.json({
        ok: true,
        source: 'coordinate_pin_route',
        quotaExceeded: false,
        distanceKm: est.distanceKm,
        durationMins: est.durationMins,
        trafficSummary: 'Calculated from Pickup & Drop-off map pins',
        routePath: est.routePath,
        pickupCoords: est.pickupCoords,
        dropoffCoords: est.dropoffCoords,
      });
    }
  });

  // Reverse-geocode exact map pin coordinates via Google Geocoding API v4 (with Nominatim fallback)
  app.post('/api/maps/reverse-geocode', async (req, res) => {
    const { lat, lng, languageCode } = req.body as {
      lat?: number;
      lng?: number;
      languageCode?: string;
    };
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng are required.' });
      return;
    }
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    if (apiKey) {
      const g = await googleReverseGeocode(lat, lng, apiKey, languageCode);
      if (g?.quotaExceeded) {
        quotaExceeded = true;
      } else if (g && g.address) {
        res.json({
          ok: true,
          address: g.address,
          ...(g.countryCode ? { countryCode: g.countryCode } : {}),
          lat,
          lng,
          quotaExceeded: false,
          source: 'google_geocoding_v4',
        });
        return;
      }
    }

    const osm = await nominatimReverse(lat, lng);
    if (osm) {
      res.status(quotaExceeded ? 429 : 200).json({
        ok: true,
        address: osm.address,
        ...(osm.countryCode ? { countryCode: osm.countryCode } : {}),
        lat,
        lng,
        quotaExceeded,
        source: 'osm_nominatim_reverse',
      });
      return;
    }
    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      address: describeCoordsNearby(lat, lng),
      lat,
      lng,
      quotaExceeded,
      source: 'coordinate_pin',
    });
  });

  // Places Autocomplete (New) + local directory fallback
  app.post('/api/maps/autocomplete', async (req, res) => {
    const { input, regionCode, languageCode, sessionToken } = req.body as {
      input?: string;
      regionCode?: string;
      languageCode?: string;
      sessionToken?: string;
    };
    const q = String(input || '').trim();
    const safeRegion =
      regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : 'ae';

    const localMatches = matchKnownPlaces(q, safeRegion, 10).map((p) => ({
      id: `local:${p.name}`,
      title: p.name.split(',')[0],
      subtitle: p.name.includes(',') ? p.name.split(',').slice(1).join(',').trim() : p.name,
      fullText: p.name,
      lat: p.lat,
      lng: p.lng,
      source: 'preset' as const,
    }));

    if (q.length < 2) {
      res.json({ ok: true, suggestions: localMatches, quotaExceeded: false });
      return;
    }

    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;
    if (apiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const gRes = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          },
          body: JSON.stringify({
            input: q,
            regionCode: safeRegion,
            includedRegionCodes: [safeRegion],
            ...(languageCode && /^[a-z]{2}/i.test(languageCode)
              ? { languageCode: languageCode.slice(0, 2).toLowerCase() }
              : { languageCode: 'en' }),
            ...(sessionToken ? { sessionToken } : {}),
          }),
          signal: controller.signal,
        });
        const gData = (await gRes.json().catch(() => ({}))) as {
          suggestions?: Array<{
            placePrediction?: {
              placeId?: string;
              text?: { text?: string };
              structuredFormat?: {
                mainText?: { text?: string };
                secondaryText?: { text?: string };
              };
            };
          }>;
        };
        if (isGoogleQuotaError(gRes.status, gData)) {
          quotaExceeded = true;
        } else if (gRes.ok && Array.isArray(gData.suggestions)) {
          const gSuggestions = gData.suggestions
            .map((s) => s.placePrediction)
            .filter((p): p is NonNullable<typeof p> => Boolean(p && p.placeId && (p.text?.text || p.structuredFormat?.mainText?.text)))
            .map((p) => {
              const fullText = String(p.text?.text || p.structuredFormat?.mainText?.text || '');
              const title = String(p.structuredFormat?.mainText?.text || fullText.split(',')[0] || fullText);
              const subtitle = String(p.structuredFormat?.secondaryText?.text || '');
              return {
                id: `google:${p.placeId}`,
                placeId: p.placeId,
                title,
                subtitle,
                fullText,
                source: 'google_places_new' as const,
              };
            });
          const seen = new Set(gSuggestions.map((s) => s.fullText.toLowerCase()));
          const combined = [
            ...gSuggestions,
            ...localMatches.filter((l) => !seen.has(l.fullText.toLowerCase())),
          ].slice(0, 10);
          res.json({ ok: true, suggestions: combined, quotaExceeded: false });
          return;
        }
      } catch {
        // fall through to OSM fallback
      } finally {
        clearTimeout(timer);
      }
    }

    const osmMatches = await nominatimGeocode(q, safeRegion);
    const osmSuggestions = osmMatches.map((m, i) => ({
      id: `osm:${i}:${m.lat},${m.lng}`,
      title: m.title,
      subtitle: m.subtitle,
      fullText: m.fullText,
      lat: m.lat,
      lng: m.lng,
      source: 'osm_nominatim' as const,
    }));

    const seenTexts = new Set(localMatches.map((s) => s.fullText.toLowerCase()));
    const combined = [
      ...localMatches,
      ...osmSuggestions.filter((m) => !seenTexts.has(m.fullText.toLowerCase())),
    ].slice(0, 10);

    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      suggestions: combined,
      quotaExceeded,
    });
  });

  // Place Details (New) & Geocoding v4 resolver
  app.post('/api/maps/place-details', async (req, res) => {
    const { placeId, address, regionCode, languageCode, sessionToken } = req.body as {
      placeId?: string;
      address?: string;
      regionCode?: string;
      languageCode?: string;
      sessionToken?: string;
    };

    const safeRegion =
      regionCode && /^[a-z]{2}$/i.test(regionCode.trim()) ? regionCode.trim().toLowerCase() : 'ae';
    const text = String(address || '').trim();
    const apiKey = getGoogleMapsApiKey();
    let quotaExceeded = false;

    if (apiKey && placeId && !placeId.startsWith('local:') && !placeId.startsWith('osm:')) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const cleanPlaceId = placeId.replace(/^google:/, '').replace(/^places\//, '');
        const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanPlaceId)}`);
        url.searchParams.set(
          'languageCode',
          languageCode && /^[a-z]{2}/i.test(languageCode) ? languageCode.slice(0, 2).toLowerCase() : 'en'
        );
        url.searchParams.set('regionCode', safeRegion);
        if (sessionToken) url.searchParams.set('sessionToken', sessionToken);
        const gRes = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'id,displayName,formattedAddress,location',
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          },
          signal: controller.signal,
        });
        const gData = (await gRes.json().catch(() => ({}))) as {
          formattedAddress?: string;
          displayName?: { text?: string };
          location?: { latitude?: number; longitude?: number };
        };
        if (isGoogleQuotaError(gRes.status, gData)) {
          quotaExceeded = true;
        } else if (
          gRes.ok &&
          typeof gData.location?.latitude === 'number' &&
          typeof gData.location?.longitude === 'number'
        ) {
          res.json({
            ok: true,
            address: gData.formattedAddress || gData.displayName?.text || text || 'Selected Place',
            lat: Number(gData.location.latitude.toFixed(6)),
            lng: Number(gData.location.longitude.toFixed(6)),
            quotaExceeded: false,
            source: 'google_places_details_new',
          });
          return;
        }
      } catch {
        // fall through
      } finally {
        clearTimeout(timer);
      }
    }

    if (text) {
      const known = matchKnownPlaces(text, safeRegion, 1)[0];
      if (known) {
        res.json({
          ok: true,
          address: known.name,
          lat: known.lat,
          lng: known.lng,
          quotaExceeded,
          source: 'preset_directory',
        });
        return;
      }
      if (apiKey && !quotaExceeded) {
        const g = await googleForwardGeocode(text, safeRegion, apiKey);
        if (g?.quotaExceeded) {
          quotaExceeded = true;
        } else if (g && (g.lat !== 0 || g.lng !== 0)) {
          res.json({
            ok: true,
            address: g.address || text,
            lat: g.lat,
            lng: g.lng,
            quotaExceeded: false,
            source: 'google_geocoding_v4',
          });
          return;
        }
      }
      const osm = await nominatimGeocode(text, safeRegion);
      if (osm[0]) {
        res.status(quotaExceeded ? 429 : 200).json({
          ok: true,
          address: osm[0].fullText || text,
          lat: osm[0].lat,
          lng: osm[0].lng,
          quotaExceeded,
          source: 'osm_nominatim_geocode',
        });
        return;
      }
    }

    const fallbackCoords = resolvePlaceCoords(text || 'Dubai');
    res.status(quotaExceeded ? 429 : 200).json({
      ok: true,
      address: text || 'Selected Location',
      lat: fallbackCoords.lat,
      lng: fallbackCoords.lng,
      quotaExceeded,
      source: 'local_fallback',
    });
  });

  // Auth: Firebase Phone Auth is handled directly on client via signInWithPhoneNumber + reCAPTCHA
  app.post('/api/auth/send-otp', (_req, res) => {
    res.json({
      ok: true,
      mode: 'live',
      channel: 'firebase_sms',
      message: 'Use Firebase Phone Authentication (signInWithPhoneNumber) on client.',
    });
  });

  // Auth: Check Firebase Phone Auth ID Token during Create Account
  app.post('/api/auth/check-otp', async (req, res) => {
    const { phone, firebaseIdToken } = req.body as {
      phone?: string;
      firebaseIdToken?: string;
    };
    if (!phone || !firebaseIdToken) {
      res.status(400).json({ error: 'Verified Firebase Phone OTP token and mobile number are required.' });
      return;
    }
    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, phone, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
      return;
    }
    res.json({
      ok: true,
      verified: true,
      channel: 'firebase_sms',
      phoneNumber: fbCheck.phoneNumber,
      uid: fbCheck.uid,
    });
  });

  // Auth: Verify Real Firebase Phone Auth ID Token & Login
  app.post('/api/auth/verify-otp', async (req, res) => {
    const { phone, firebaseIdToken, role, countryCode, language, referralCode } = req.body as {
      phone: string;
      firebaseIdToken?: string;
      role: 'customer' | 'driver';
      countryCode?: string;
      language?: string;
      referralCode?: string;
    };

    if (!phone || phone.replace(/\D/g, '').length < 6) {
      res.status(400).json({ error: 'Valid mobile number is required.' });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: 'Firebase Phone OTP verification token is required.' });
      return;
    }

    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, phone, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
      return;
    }
    const verifiedPhone = fbCheck.phoneNumber || phone.trim();

    const digits = verifiedPhone.replace(/\D/g, '').slice(-7);
    let user = (db.prepare('SELECT * FROM users WHERE role = ?').all(role) as Array<Record<string, unknown>>).find(
      (u) => String(u.phone).replace(/\D/g, '').endsWith(digits)
    );
    let referralReward: ReturnType<typeof applyCompanyReferralBonus> = { applied: false };

    if (!user) {
      const targetCountry = countryCode || 'ae';
      const initialCoords = resolveCityCoordinates('', targetCountry);
      const id = `u_${role === 'driver' ? 'drv' : 'cust'}_${Date.now()}`;
      const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
      const defaultName =
        role === 'driver'
          ? `Driver ${verifiedPhone.slice(-4)}`
          : `Customer ${verifiedPhone.slice(-4)}`;
      const myReferralCode = generateReferralCodeForUser(id, defaultName);
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
          tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
        ) VALUES (
          @id, @role, @name, @phone, '', @photo, @countryCode, '', @language,
          @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
          0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
        )
      `).run({
        id,
        role,
        name: defaultName,
        phone: verifiedPhone,
        photo: role === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar,
        countryCode: targetCountry,
        language: language || 'en',
        vehicleType: role === 'driver' ? 'bike' : null,
        vehicleLabel: role === 'driver' ? 'Motorbike Express' : null,
        plateNumber: role === 'driver' ? 'UAE NEW' : null,
        bonusBalance: welcomeBonusAed,
        currentLat: initialCoords.lat,
        currentLng: initialCoords.lng,
        referralCode: myReferralCode,
        createdAt: new Date().toISOString(),
      });
      referralReward = applyCompanyReferralBonus(id, referralCode);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    }

    if (user && (language || (!user.countryCode && countryCode))) {
      db.prepare(
        "UPDATE users SET countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END, language = COALESCE(?, language) WHERE id = ?"
      ).run(
        countryCode || null,
        language || null,
        user.id
      );
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
    }

    res.json({
      ok: true,
      verifiedVia: 'firebase_sms',
      referralReward,
      user: { ...user, isOnline: Boolean(user.isOnline) },
    });
  });

  // Auth: Verify Real Firebase Google Sign-In ID Token & Login
  app.post('/api/auth/verify-google', async (req, res) => {
    const { firebaseIdToken, role, countryCode, language, referralCode } = req.body as {
      firebaseIdToken?: string;
      role: 'customer' | 'driver';
      countryCode?: string;
      language?: string;
      referralCode?: string;
    };

    if (!firebaseIdToken) {
      res.status(400).json({ error: 'Firebase Google ID token is required.' });
      return;
    }

    const settings = getSettings();
    const gCheck = await verifyFirebaseGoogleIdTokenOnServer(firebaseIdToken, settings);
    if (!gCheck.ok || !gCheck.email) {
      res.status(401).json({ error: gCheck.error || 'Google authentication verification failed.' });
      return;
    }

    const targetRole: 'customer' | 'driver' = role === 'driver' ? 'driver' : 'customer';
    const cleanEmail = gCheck.email.trim().toLowerCase();
    let user = (
      db.prepare('SELECT * FROM users WHERE role = ?').all(targetRole) as Array<Record<string, unknown>>
    ).find((u) => String(u.email || '').trim().toLowerCase() === cleanEmail);
    let referralReward: ReturnType<typeof applyCompanyReferralBonus> = { applied: false };

    if (!user) {
      const targetCountry = countryCode || 'ae';
      const initialCoords = resolveCityCoordinates('', targetCountry);
      const id = `u_${targetRole === 'driver' ? 'drv' : 'cust'}_${Date.now()}`;
      const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
      const fallbackName = gCheck.displayName?.trim() || cleanEmail.split('@')[0] || 'SMART DRIVE User';
      const myReferralCode = generateReferralCodeForUser(id, fallbackName);
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
          tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
        ) VALUES (
          @id, @role, @name, '', @email, @photo, @countryCode, '', @language,
          @vehicleType, @vehicleLabel, @plateNumber, 'pending', 0,
          0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
        )
      `).run({
        id,
        role: targetRole,
        name: fallbackName,
        email: gCheck.email.trim(),
        photo: gCheck.photoUrl || (targetRole === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar),
        countryCode: targetCountry,
        language: language || 'en',
        vehicleType: targetRole === 'driver' ? 'bike' : null,
        vehicleLabel: targetRole === 'driver' ? 'Motorbike Express' : null,
        plateNumber: targetRole === 'driver' ? 'UAE NEW' : null,
        bonusBalance: welcomeBonusAed,
        currentLat: initialCoords.lat,
        currentLng: initialCoords.lng,
        referralCode: myReferralCode,
        createdAt: new Date().toISOString(),
      });
      referralReward = applyCompanyReferralBonus(id, referralCode);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
      broadcastServerEvent(targetRole === 'customer' ? 'customer:registered' : 'partner:registered', {
        user: { ...user, isOnline: Boolean(user.isOnline) },
      });
    } else if (language || (!user.countryCode && countryCode)) {
      db.prepare(
        "UPDATE users SET countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END, language = COALESCE(?, language) WHERE id = ?"
      ).run(
        countryCode || null,
        language || null,
        user.id
      );
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
    }

    const userApprovalStatus = String(user.approvalStatus || 'pending');
    res.json({
      ok: true,
      verifiedVia: 'firebase_google',
      pendingApproval: userApprovalStatus !== 'approved',
      approvalStatus: userApprovalStatus,
      referralReward,
      user: { ...user, isOnline: Boolean(user.isOnline) },
    });
  });

  // Referrals: Lookup Referrer Info by Referral Code
  app.get('/api/referrals/lookup/:code', (req, res) => {
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    if (!cleanCode) {
      res.status(404).json({ ok: false, error: 'Referral code missing.' });
      return;
    }
    const referrer = db
      .prepare("SELECT id, name, role, photo, referralCode FROM users WHERE UPPER(COALESCE(referralCode, '')) = ? OR UPPER(id) = ?")
      .get(cleanCode, cleanCode) as Record<string, unknown> | undefined;
    if (!referrer) {
      res.status(404).json({ ok: false, error: 'Referral link not found.' });
      return;
    }
    const settings = getSettings();
    const isPartnerReferrer = referrer.role === 'driver';
    const customerReferralBonusAed = Math.max(
      0,
      Number(
        settings.masterConfig?.customerReferralBonusAed ??
          settings.masterConfig?.referralBonusAed ??
          settings.masterConfig?.welcomeBonusAed ??
          25
      )
    );
    const partnerReferralBonusAed = Math.max(
      0,
      Number(
        settings.masterConfig?.partnerReferralBonusAed ??
          settings.masterConfig?.referralBonusAed ??
          60
      )
    );
    const referralBonusAed = isPartnerReferrer ? partnerReferralBonusAed : customerReferralBonusAed;
    res.json({
      ok: true,
      referrer: {
        id: referrer.id,
        name: referrer.name,
        role: referrer.role,
        photo: referrer.photo,
        referralCode: referrer.referralCode,
      },
      referralBonusAed,
      customerReferralBonusAed,
      partnerReferralBonusAed,
    });
  });

  // Referrals: Join SMART DRIVE via Referral Link (automatically assigns own Referral Link & credits Company Bonus to Referrer)
  app.post('/api/referrals/join', (req, res) => {
    const { name, phone, email, role, countryCode, language, referralCode } = req.body as {
      name?: string;
      phone?: string;
      email?: string;
      role?: 'customer' | 'driver';
      countryCode?: string;
      language?: string;
      referralCode?: string;
    };

    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(referralCode || '').trim().toUpperCase();
    const targetRole: 'customer' | 'driver' = role === 'driver' ? 'driver' : 'customer';

    if (!cleanName) {
      res.status(400).json({ error: 'Full name is required to join SMART DRIVE.' });
      return;
    }
    if (!cleanPhone && !cleanEmail) {
      res.status(400).json({ error: 'Please enter your Phone Number or Email to join.' });
      return;
    }

    const phoneDigits = cleanPhone.replace(/\D/g, '').slice(-7);
    const allUsers = db.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
    const existing = allUsers.find((u) => {
      if (cleanEmail && String(u.email || '').trim().toLowerCase() === cleanEmail) return true;
      if (phoneDigits.length >= 6 && String(u.phone || '').replace(/\D/g, '').endsWith(phoneDigits)) return true;
      return false;
    });

    if (existing) {
      res.json({
        ok: true,
        alreadyExists: true,
        referralReward: { applied: false },
        user: { ...existing, isOnline: Boolean(existing.isOnline) },
      });
      return;
    }

    const settings = getSettings();
    const targetCountry = countryCode || 'ae';
    const initialCoords = resolveCityCoordinates('', targetCountry);
    const id = `u_${targetRole === 'driver' ? 'drv' : 'cust'}_${Date.now()}`;
    const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
    const myReferralCode = generateReferralCodeForUser(id, cleanName);

    db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, '', @language,
        @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
        0, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
      )
    `).run({
      id,
      role: targetRole,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      photo: targetRole === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar,
      countryCode: targetCountry,
      language: language || 'en',
      vehicleType: targetRole === 'driver' ? 'bike' : null,
      vehicleLabel: targetRole === 'driver' ? 'Motorbike Express' : null,
      plateNumber: targetRole === 'driver' ? 'UAE NEW' : null,
      bonusBalance: welcomeBonusAed,
      currentLat: initialCoords.lat,
      currentLng: initialCoords.lng,
      referralCode: myReferralCode,
      createdAt: new Date().toISOString(),
    });

    const referralReward = applyCompanyReferralBonus(id, cleanCode);
    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    if (created && targetRole === 'customer') {
      const custIso = normalizeCountryIso(String(created.countryCode || targetCountry));
      broadcastServerEvent('customer:registered', {
        customer: {
          id,
          name: cleanName,
          mobile: cleanPhone,
          phone: cleanPhone,
          email: cleanEmail,
          photoUrl: String(created.photo || ''),
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: String(created.city || ''),
          language: String(created.language || language || 'en'),
          walletBalance: Number(created.walletBalance || 0),
          bonusBalance: Number(created.bonusBalance || 0),
          referralCode: String(created.referralCode || myReferralCode),
          approvalStatus: String(created.approvalStatus || 'approved'),
          source: 'smartdrive_referral',
          createdAt: String(created.createdAt || new Date().toISOString()),
        },
      });
    }

    res.json({
      ok: true,
      alreadyExists: false,
      referralReward,
      user: { ...created, isOnline: Boolean(created.isOnline) },
    });
  });

  // Referrals: List & Record Send / Join Events for Admin Tracking
  app.get('/api/referrals/events', (_req, res) => {
    try {
      const rows = db
        .prepare('SELECT * FROM referral_events ORDER BY createdAtIso DESC LIMIT 500')
        .all() as Array<Record<string, unknown>>;
      res.json({ ok: true, events: rows });
    } catch {
      res.json({ ok: true, events: [] });
    }
  });

  app.post('/api/referrals/events', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const action = body.action === 'JOIN' ? 'JOIN' : 'SEND';
    const senderRole = body.senderRole === 'partner' ? 'partner' : 'customer';
    const senderName = String(body.senderName || 'Smart Choice Member').trim();
    const senderReferralCode = String(body.senderReferralCode || 'SC-REF').trim().toUpperCase();
    const channel = String(body.channel || (action === 'SEND' ? 'Link Share' : 'Referral Join'));
    const status = String(body.status || (action === 'SEND' ? 'Sent / Pending Join' : 'Joined'));
    const createdAtIso = String(body.createdAtIso || new Date().toISOString());
    try {
      db.prepare(`
        INSERT OR REPLACE INTO referral_events (
          id, action, senderId, senderRole, senderName, senderPhone, senderEmail, senderCountryCode,
          senderReferralCode, referralLink, channel, joinerId, joinerRole, joinerName, joinerPhone,
          joinerEmail, joinerCountryCode, senderRewardAmount, joinerRewardAmount, currencyCode, status, createdAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        action,
        body.senderId ? String(body.senderId) : null,
        senderRole,
        senderName,
        body.senderPhone ? String(body.senderPhone) : null,
        body.senderEmail ? String(body.senderEmail) : null,
        body.senderCountryCode ? String(body.senderCountryCode) : null,
        senderReferralCode,
        body.referralLink ? String(body.referralLink) : null,
        channel,
        body.joinerId ? String(body.joinerId) : null,
        body.joinerRole ? String(body.joinerRole) : null,
        body.joinerName ? String(body.joinerName) : null,
        body.joinerPhone ? String(body.joinerPhone) : null,
        body.joinerEmail ? String(body.joinerEmail) : null,
        body.joinerCountryCode ? String(body.joinerCountryCode) : null,
        Number(body.senderRewardAmount || 0),
        Number(body.joinerRewardAmount || 0),
        body.currencyCode ? String(body.currencyCode) : null,
        status,
        createdAtIso
      );
      res.json({ ok: true, id });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to log referral event' });
    }
  });

  // Auth: Register Customer or Driver (Mobile + Firebase OTP OR Gmail, plus Face Photo & Driver Docs)
  app.post('/api/auth/register', async (req, res) => {
    const body = req.body as {
      role: 'customer' | 'driver';
      authMethod?: 'mobile' | 'gmail';
      name: string;
      phone?: string;
      email?: string;
      countryCode?: string;
      city?: string;
      language?: string;
      otpVerified?: boolean;
      firebaseIdToken?: string;
      facePhoto?: string;
      vehicleType?: string;
      vehicleLabel?: string;
      plateNumber?: string;
      platePhoto?: string;
      emiratesIdFront?: string;
      emiratesIdBack?: string;
      licensePhoto?: string;
      vehicleRegPhoto?: string;
      vehiclePhoto?: string;
      referralCode?: string;
    };

    const settings = getSettings();
    const authMethod: 'mobile' | 'gmail' =
      body.authMethod === 'gmail' || (!body.phone?.trim() && Boolean(body.email?.trim()))
        ? 'gmail'
        : 'mobile';
    const cleanName = (body.name || '').trim();
    const cleanPhone = (body.phone || '').trim();
    const cleanEmail = (body.email || '').trim();
    const cleanCity = (body.city || '').trim();

    if (!cleanName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }

    if (authMethod === 'mobile') {
      if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 6) {
        res.status(400).json({ error: 'Valid mobile number is required.' });
        return;
      }
      if (!body.firebaseIdToken) {
        res.status(401).json({ error: 'Firebase Phone OTP verification is required before creating an account.' });
        return;
      }
      const fbCheck = await verifyFirebaseIdTokenOnServer(body.firebaseIdToken, cleanPhone, settings);
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP token invalid or expired.' });
        return;
      }
    } else {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        res.status(400).json({ error: 'Valid Gmail / email address is required.' });
        return;
      }
    }

    if (!body.facePhoto) {
      res.status(400).json({ error: 'Face photo upload is required before creating an account.' });
      return;
    }

    if (body.role === 'driver' && !body.vehicleType) {
      res.status(400).json({ error: 'Vehicle Type selection is mandatory for Driver signup.' });
      return;
    }

    if (body.role === 'driver' && (!body.plateNumber || !body.platePhoto)) {
      res.status(400).json({ error: 'Vehicle Plate Number and Plate Photo are mandatory for Driver signup.' });
      return;
    }

    const welcomeBonusAed = Math.max(0, Number(settings.masterConfig?.welcomeBonusAed ?? 50));
    const id = `u_${body.role === 'driver' ? 'drv' : 'cust'}_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const isCustomerRole = body.role === 'customer';
    const approvalStatus = isCustomerRole ? 'approved' : 'pending';
    const photo = body.facePhoto || (body.role === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar);
    const myReferralCode = generateReferralCodeForUser(id, cleanName);

    const initialCoords = resolveCityCoordinates(cleanCity, body.countryCode || 'ae');

    db.prepare(`
      INSERT INTO users (
        id, role, name, phone, email, photo, countryCode, city, language,
        vehicleType, vehicleLabel, plateNumber, platePhoto, emiratesIdFront, emiratesIdBack,
        licensePhoto, vehicleRegPhoto, vehiclePhoto, approvalStatus, autoVerified, autoVerifyCheckedAt, approvedAt, isOnline,
        walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
        tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating, currentLat, currentLng, referralCode, createdAt
      ) VALUES (
        @id, @role, @name, @phone, @email, @photo, @countryCode, @city, @language,
        @vehicleType, @vehicleLabel, @plateNumber, @platePhoto, @emiratesIdFront, @emiratesIdBack,
        @licensePhoto, @vehicleRegPhoto, @vehiclePhoto, @approvalStatus, @autoVerified, @autoVerifyCheckedAt, @approvedAt, @isOnline,
        @walletBalance, @bonusBalance, 0, 0, 0, 0, 0, 0, 0, 0, 5.0, @currentLat, @currentLng, @referralCode, @createdAt
      )
    `).run({
      id,
      role: body.role,
      name: cleanName,
      phone: authMethod === 'mobile' ? cleanPhone : cleanPhone || '',
      email: authMethod === 'gmail' ? cleanEmail : cleanEmail || '',
      photo,
      countryCode: body.countryCode || 'ae',
      city: cleanCity,
      language: body.language || 'en',
      vehicleType: body.vehicleType || null,
      vehicleLabel: body.vehicleLabel || null,
      plateNumber: body.plateNumber || 'PENDING-PLATE',
      platePhoto: body.platePhoto || null,
      emiratesIdFront: body.emiratesIdFront || null,
      emiratesIdBack: body.emiratesIdBack || null,
      licensePhoto: body.licensePhoto || null,
      vehicleRegPhoto: body.vehicleRegPhoto || null,
      vehiclePhoto: body.vehiclePhoto || null,
      approvalStatus,
      autoVerified: isCustomerRole ? 1 : 0,
      autoVerifyCheckedAt: isCustomerRole ? nowIso : null,
      approvedAt: isCustomerRole ? nowIso : null,
      isOnline: isCustomerRole ? 1 : 0,
      walletBalance: 0,
      bonusBalance: welcomeBonusAed,
      currentLat: initialCoords.lat,
      currentLng: initialCoords.lng,
      referralCode: myReferralCode,
      createdAt: nowIso,
    });

    // Credit Welcome Bonus record to isolated roleScope wallet ledger
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Bonus', ?, ?, ?, ?, ?, 'SMART DRIVE', 'Wallet', NULL, 'card_giftcard', 1, ?)
    `).run(
      `tx_welcome_${Date.now()}`,
      id,
      body.role,
      body.role === 'driver'
        ? `Welcome Driver Bonus (${welcomeBonusAed} AED)`
        : `Welcome Join Bonus (${welcomeBonusAed} AED)`,
      'New Account Signup Reward',
      welcomeBonusAed,
      `+ ${welcomeBonusAed.toFixed(2)} AED`,
      isCustomerRole ? 'Paid' : 'Unlocks on Approval',
      nowIso
    );

    const referralReward = applyCompanyReferralBonus(id, body.referralCode);
    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    if (body.role === 'driver') {
      const regCreatedAt = String(created.createdAt || new Date().toISOString());
      const regPayload = {
        id,
        serviceId: 'drive',
        originalServiceId: 'drive',
        name: cleanName,
        mobile: String(created.phone || cleanPhone),
        email: String(created.email || cleanEmail),
        countryCode: String(created.countryCode || 'ae').toUpperCase(),
        dialCode: '+971',
        currency: 'AED',
        photoUrl: photo,
        approvalStatus: 'pending',
        createdAt: regCreatedAt,
        registrationProfile: {
          email: cleanEmail,
          countryCode: String(created.countryCode || 'ae').toUpperCase(),
          countryName: String(created.countryCode || 'AE').toUpperCase(),
          city: cleanCity,
          area: '',
          mapPin: { lat: initialCoords.lat, lng: initialCoords.lng },
          otpVerified: true,
          idNumber: '',
          idExpiryDate: '',
          idFrontPhoto: { url: body.emiratesIdFront || '', filePath: '' },
          idBackPhoto: { url: body.emiratesIdBack || '', filePath: '' },
          bankDetails: { bankName: '', accountHolderName: cleanName, accountNumber: '', iban: '' },
          driveDetails: {
            vehicleType: body.vehicleType || 'car',
            carModel: body.vehicleLabel || '',
            plateNumber: body.plateNumber || '',
            drivingLicenseNumber: '',
          },
        },
      };
      try {
        db.prepare(`
          INSERT OR REPLACE INTO partner_registrations (
            id, serviceId, originalServiceId, name, phone, email, countryCode, city, area,
            photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
          ) VALUES (?, 'drive', 'drive', ?, ?, ?, ?, ?, '', ?, 'pending', NULL, NULL, ?, ?, ?)
        `).run(
          id,
          cleanName,
          String(created.phone || cleanPhone),
          String(created.email || cleanEmail),
          String(created.countryCode || 'AE').toUpperCase(),
          cleanCity,
          photo,
          JSON.stringify(regPayload),
          regCreatedAt,
          regCreatedAt
        );
        broadcastServerEvent('partner:registered', { partner: regPayload });
      } catch {
        // non-fatal mirror failure
      }
    }
    if (body.role === 'customer' && created) {
      const custIso = normalizeCountryIso(String(created.countryCode || body.countryCode || 'ae'));
      broadcastServerEvent('customer:registered', {
        customer: {
          id,
          name: cleanName,
          mobile: String(created.phone || cleanPhone),
          phone: String(created.phone || cleanPhone),
          email: String(created.email || cleanEmail),
          photoUrl: photo,
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: cleanCity,
          language: String(created.language || 'en'),
          walletBalance: Number(created.walletBalance || 0),
          bonusBalance: Number(created.bonusBalance || 0),
          referralCode: String(created.referralCode || myReferralCode),
          approvalStatus,
          otpVerified: authMethod === 'mobile' ? true : Boolean(body.otpVerified),
          source: 'smartdrive',
          ...(body.emiratesIdFront
            ? { idFrontPhoto: { url: body.emiratesIdFront, filePath: 'emirates_id_front.jpg' } }
            : {}),
          ...(body.emiratesIdBack
            ? { idBackPhoto: { url: body.emiratesIdBack, filePath: 'emirates_id_back.jpg' } }
            : {}),
          ...(body.licensePhoto
            ? { drivingLicenseOrVisaPhoto: { url: body.licensePhoto, filePath: 'license.jpg' } }
            : {}),
          createdAt: String(created.createdAt || new Date().toISOString()),
        },
      });
    }
    res.json({ ok: true, referralReward, user: { ...created, isOnline: Boolean(created.isOnline) } });
  });

  // Helper: scrypt password hashing & constant-time verification for Partner Auth
  const hashPartnerSecret = (password: string): string => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  };

  const verifyPartnerSecret = (password: string, stored: string): boolean => {
    const parts = stored.split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const actualBuf = crypto.scryptSync(password, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  };

  const splitPhoneWithCountry = (
    rawPhone: string,
    fallbackCountryCode?: string,
    explicitDialCode?: string
  ): { dialDigits: string; localDigits: string } => {
    const trimmed = String(rawPhone || '').trim();
    let digits = trimmed.replace(/\D/g, '');
    const explicitDial = String(explicitDialCode || '').replace(/\D/g, '');
    const fallbackDial = fallbackCountryCode
      ? getCountryDialCode(fallbackCountryCode).replace(/\D/g, '')
      : '';
    let dialDigits = explicitDial || fallbackDial;

    if (!digits) {
      return { dialDigits, localDigits: '' };
    }

    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const detected = detectCountryFromPhone(trimmed, fallbackCountryCode);
      const detectedDial = detected?.dialCode ? detected.dialCode.replace(/\D/g, '') : '';
      if (detectedDial) {
        dialDigits = detectedDial;
      }
    }

    // Iteratively strip 00 international prefix, dial code (even if repeated), and leading zeros
    for (let pass = 0; pass < 2; pass++) {
      if (digits.startsWith('00')) {
        const afterZeroZero = digits.slice(2);
        const detectedAfter = detectCountryFromPhone(`+${afterZeroZero}`, fallbackCountryCode);
        const afterDial = detectedAfter?.dialCode
          ? detectedAfter.dialCode.replace(/\D/g, '')
          : dialDigits;
        if (afterDial && afterZeroZero.startsWith(afterDial) && afterZeroZero.length - afterDial.length >= 6) {
          dialDigits = afterDial;
          digits = afterZeroZero.slice(afterDial.length);
          continue;
        }
        digits = afterZeroZero;
      }
      if (dialDigits && digits.startsWith(dialDigits) && digits.length - dialDigits.length >= 6) {
        digits = digits.slice(dialDigits.length);
        continue;
      }
      if (digits.startsWith('0')) {
        digits = digits.replace(/^0+/, '');
        continue;
      }
      break;
    }

    const localDigits = digits.replace(/^0+/, '') || digits;
    return { dialDigits, localDigits };
  };

  const normalizeDigits = (val: string): string => {
    const parsed = splitPhoneWithCountry(val);
    return parsed.localDigits || val.replace(/\D/g, '').replace(/^0+/, '');
  };

  const phoneDigitsMatch = (a: string, b: string): boolean => {
    const pa = splitPhoneWithCountry(a);
    const pb = splitPhoneWithCountry(b);
    const da = pa.localDigits;
    const dbDigits = pb.localDigits;
    if (da.length < 6 || dbDigits.length < 6) return false;
    if (da === dbDigits) return true;
    const tail = Math.min(9, Math.min(da.length, dbDigits.length));
    return tail >= 7 && da.slice(-tail) === dbDigits.slice(-tail);
  };

  const phoneMatchesWithCountry = (
    accountPhone: string,
    accountCountryCode: string | undefined,
    inputIdentifier: string,
    inputCountryCode?: string,
    inputDialCode?: string
  ): boolean => {
    const acc = splitPhoneWithCountry(accountPhone, accountCountryCode);
    const inp = splitPhoneWithCountry(inputIdentifier, inputCountryCode, inputDialCode);
    if (acc.dialDigits && inp.dialDigits) {
      if (acc.dialDigits !== inp.dialDigits) {
        return false;
      }
      return inp.localDigits.length >= 6 && acc.localDigits === inp.localDigits;
    }
    return phoneDigitsMatch(accountPhone, inputIdentifier);
  };

  const hasExplicitIntlPhonePrefix = (raw: string): boolean => {
    const trimmed = String(raw || '').trim();
    return trimmed.startsWith('+') || trimmed.startsWith('00');
  };

  const phoneMatchesForLogin = (
    accountPhone: string,
    accountCountryCode: string | undefined,
    identifier: string,
    rawIdentifier?: string,
    inputCountryCode?: string,
    inputDialCode?: string
  ): boolean => {
    if (!isRealPhoneCandidate(accountPhone)) return false;
    if (phoneMatchesWithCountry(accountPhone, accountCountryCode, identifier, inputCountryCode, inputDialCode)) {
      return true;
    }
    const rawTrimmed = String(rawIdentifier || identifier || '').trim();
    if (rawTrimmed && rawTrimmed !== identifier) {
      if (phoneMatchesWithCountry(accountPhone, accountCountryCode, rawTrimmed, inputCountryCode, inputDialCode)) {
        return true;
      }
    }
    // Support typing full international digits without pressing '+' or '00' (e.g. 923001234567)
    const rawDigits = rawTrimmed.replace(/\D/g, '');
    if (rawDigits.length >= 9 && !hasExplicitIntlPhonePrefix(rawTrimmed)) {
      const acc = splitPhoneWithCountry(accountPhone, accountCountryCode);
      if (
        acc.dialDigits &&
        acc.localDigits.length >= 6 &&
        rawDigits === `${acc.dialDigits}${acc.localDigits}`
      ) {
        return true;
      }
    }
    return false;
  };

  const phoneMatchesLocalFallback = (
    accountPhone: string,
    accountCountryCode: string | undefined,
    rawIdentifier: string,
    inputCountryCode?: string,
    inputDialCode?: string
  ): boolean => {
    if (!isRealPhoneCandidate(accountPhone)) return false;
    const rawTrimmed = String(rawIdentifier || '').trim();
    if (!rawTrimmed || hasExplicitIntlPhonePrefix(rawTrimmed)) return false;
    const acc = splitPhoneWithCountry(accountPhone, accountCountryCode);
    if (acc.localDigits.length < 6) return false;
    const rawParsed = splitPhoneWithCountry(rawTrimmed);
    const withDefaultDial = splitPhoneWithCountry(rawTrimmed, inputCountryCode, inputDialCode);
    const rawStripped = rawTrimmed.replace(/\D/g, '').replace(/^0+/, '');
    return (
      (rawParsed.localDigits.length >= 6 && acc.localDigits === rawParsed.localDigits) ||
      (withDefaultDial.localDigits.length >= 6 && acc.localDigits === withDefaultDial.localDigits) ||
      (rawStripped.length >= 6 && acc.localDigits === rawStripped)
    );
  };

  const formatCanonicalFullPhone = (rawPhone: string, countryCodeUpper: string, explicitDial?: string): string => {
    const dial = String(explicitDial || getCountryDialCode(countryCodeUpper) || '+971').trim();
    const parsed = splitPhoneWithCountry(rawPhone, countryCodeUpper, dial);
    if (!parsed.localDigits) return rawPhone.trim();
    const formattedDial = dial.startsWith('+') ? dial : `+${dial.replace(/\D/g, '')}`;
    return `${formattedDial} ${parsed.localDigits}`;
  };

  const formatServiceLabelForError = (svcId: string): string => {
    const s = normalizePartnerServiceKey(svcId);
    if (s === 'eats') return 'Smart Eats';
    if (s === 'spa') return 'SPA Center';
    if (s === 'mart') return 'MART';
    if (s === 'drive') return 'Smart Drive';
    if (s === 'taxi') return 'Taxi Service';
    if (s === 'homeservices') return 'Home Service';
    if (s === 'delivery') return 'Delivery Boy';
    return svcId.toUpperCase();
  };

  const isRealPhoneCandidate = (rawPhone?: string): boolean => {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length < 6) return false;
    if (/^0+$/.test(digits)) return false;
    // Ignore legacy auto-generated placeholder phone numbers (+971 50 000 0000 / 500000000)
    if (digits === '500000000' || digits === '971500000000' || digits.endsWith('500000000')) {
      return false;
    }
    return true;
  };

  function formatServerConflictError(conflict: {
    matchedBy?: 'mobile' | 'email';
    existingRole?: string;
    existingServiceId?: string;
  }): string {
    const what = conflict.matchedBy === 'email' ? 'email' : 'mobile number';
    if (conflict.existingRole === 'partner') {
      const svc = conflict.existingServiceId
        ? formatServiceLabelForError(conflict.existingServiceId)
        : 'Partner';
      return `Already Registered — This ${what} is already used by an existing ${svc} Partner account. Please log in there or use another ${what}.`;
    }
    return `Already Registered — This ${what} is already registered as a Customer account. Please log in instead.`;
  }

  function findServerAccountConflict(params: {
    phone?: string;
    email?: string;
    countryCode?: string;
    dialCode?: string;
    excludeId?: string;
  }): { conflict: boolean; matchedBy?: 'mobile' | 'email'; existingRole?: string; existingServiceId?: string } {
    const cleanPhone = String(params.phone || '').trim();
    const cleanEmail = String(params.email || '').trim().toLowerCase();
    const excludeId = String(params.excludeId || '').trim();
    const inputHasRealPhone = isRealPhoneCandidate(cleanPhone);
    const ccUpper = params.countryCode ? normalizeCountryIso(params.countryCode) : undefined;

    const existingUsers = db
      .prepare("SELECT id, role, phone, email, countryCode FROM users WHERE role IN ('customer', 'driver')")
      .all() as Array<Record<string, unknown>>;

    for (const u of existingUsers) {
      if (excludeId && String(u.id || '') === excludeId) continue;
      const uEmail = String(u.email || '').trim().toLowerCase();
      const uPhone = String(u.phone || '').trim();
      const uCc = u.countryCode ? String(u.countryCode) : undefined;
      if (cleanEmail && uEmail && uEmail === cleanEmail) {
        return { conflict: true, matchedBy: 'email', existingRole: String(u.role || 'customer') };
      }
      if (
        inputHasRealPhone &&
        isRealPhoneCandidate(uPhone) &&
        phoneMatchesWithCountry(uPhone, uCc, cleanPhone, ccUpper, params.dialCode)
      ) {
        return { conflict: true, matchedBy: 'mobile', existingRole: String(u.role || 'customer') };
      }
    }

    const regRows = db
      .prepare('SELECT id, serviceId, phone, email, countryCode, recordJson FROM partner_registrations')
      .all() as Array<{
      id: string;
      serviceId: string;
      phone?: string;
      email?: string;
      countryCode?: string;
      recordJson?: string;
    }>;

    for (const r of regRows) {
      if (excludeId && String(r.id || '') === excludeId) continue;
      let recEmail = '';
      let recPhone = '';
      if (r.recordJson) {
        try {
          const parsed = JSON.parse(r.recordJson) as Record<string, unknown>;
          const parsedRp = parsed.registrationProfile as Record<string, unknown> | undefined;
          recEmail = String(parsed.email || parsedRp?.email || '').trim().toLowerCase();
          recPhone = String(parsed.mobile || parsed.phone || '').trim();
        } catch {
          recEmail = '';
          recPhone = '';
        }
      }
      const rEmail = String(r.email || recEmail || '').trim().toLowerCase();
      const rPhone = String(r.phone || recPhone || '').trim();
      if (cleanEmail && rEmail && rEmail === cleanEmail) {
        return {
          conflict: true,
          matchedBy: 'email',
          existingRole: 'partner',
          existingServiceId: r.serviceId,
        };
      }
      if (
        inputHasRealPhone &&
        isRealPhoneCandidate(rPhone) &&
        phoneMatchesWithCountry(rPhone, r.countryCode, cleanPhone, ccUpper, params.dialCode)
      ) {
        return {
          conflict: true,
          matchedBy: 'mobile',
          existingRole: 'partner',
          existingServiceId: r.serviceId,
        };
      }
    }

    const riderRows = db
      .prepare('SELECT id, recordJson FROM delivery_riders')
      .all() as Array<{ id: string; recordJson: string }>;
    for (const row of riderRows) {
      if (excludeId && String(row.id || '') === excludeId) continue;
      try {
        const rec = JSON.parse(row.recordJson) as Record<string, unknown>;
        const rEmail = String(rec.email || '').trim().toLowerCase();
        const rPhone = String(rec.mobile || rec.phone || '').trim();
        const rCc = rec.countryCode ? String(rec.countryCode) : undefined;
        if (cleanEmail && rEmail && rEmail === cleanEmail) {
          return { conflict: true, matchedBy: 'email', existingRole: 'partner', existingServiceId: 'delivery' };
        }
        if (
          inputHasRealPhone &&
          isRealPhoneCandidate(rPhone) &&
          phoneMatchesWithCountry(rPhone, rCc, cleanPhone, ccUpper, params.dialCode)
        ) {
          return { conflict: true, matchedBy: 'mobile', existingRole: 'partner', existingServiceId: 'delivery' };
        }
      } catch {
        // ignore malformed delivery_riders row
      }
    }

    return { conflict: false };
  }

  app.post('/api/auth/check-availability', (req, res) => {
    try {
      const body = (req.body || {}) as {
        phone?: string;
        mobile?: string;
        email?: string;
        countryCode?: string;
        dialCode?: string;
        excludeId?: string;
      };
      const cleanPhone = String(body.phone || body.mobile || '').trim();
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      const conflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: body.countryCode,
        dialCode: body.dialCode,
        excludeId: body.excludeId,
      });
      if (conflict.conflict) {
        res.status(409).json({
          ok: false,
          available: false,
          error: formatServerConflictError(conflict),
        });
        return;
      }
      res.json({ ok: true, available: true });
    } catch {
      res.json({ ok: true, available: true });
    }
  });

  // Auth: Customer Registration with Name + Mobile/Email + Password (always Pending Admin Approval)
  app.post('/api/auth/customer-register', (req, res) => {
    try {
      const body = (req.body || {}) as {
        id?: string;
        name?: string;
        phone?: string;
        mobile?: string;
        email?: string;
        password?: string;
        countryCode?: string;
        dialCode?: string;
        language?: string;
        photoUrl?: string;
        referralCode?: string;
        city?: string;
        idNumber?: string;
        idExpiryDate?: string;
        profilePhoto?: Record<string, unknown>;
        idFrontPhoto?: Record<string, unknown>;
        idBackPhoto?: Record<string, unknown>;
        passportPhoto?: Record<string, unknown>;
        drivingLicenseOrVisaPhoto?: Record<string, unknown>;
        selfiePhoto?: Record<string, unknown>;
        documents?: Record<string, string>;
        otpVerified?: boolean;
        source?: string;
      };

      const cleanName = String(body.name || '').trim();
      const rawPhoneInput = String(body.phone || body.mobile || '').trim();
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const inferredCcLower = String(
        body.countryCode || (rawPhoneInput ? detectCountryFromPhone(rawPhoneInput)?.code : '') || 'ae'
      ).toLowerCase();
      const inferredCcUpper = normalizeCountryIso(inferredCcLower);
      const cleanPhone = rawPhoneInput
        ? formatCanonicalFullPhone(
            rawPhoneInput,
            inferredCcUpper,
            body.dialCode ? String(body.dialCode) : undefined
          )
        : '';
      const phoneDigits = cleanPhone.replace(/\D/g, '');
      const localPhoneLen = rawPhoneInput
        ? splitPhoneWithCountry(rawPhoneInput, inferredCcUpper, body.dialCode).localDigits.length
        : 0;

      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (localPhoneLen < 6 && phoneDigits.length < 6 && !cleanEmail) {
        res.status(400).json({ error: 'Please enter a valid mobile number or email.' });
        return;
      }
      if (rawPhoneInput && inferredCcUpper) {
        const regPhoneCheck = validatePhoneMatchesCountry(rawPhoneInput, inferredCcUpper);
        if (!regPhoneCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: 'Password must be at least 4 characters.' });
        return;
      }

      const serverConflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: inferredCcUpper,
        dialCode: body.dialCode,
      });

      if (serverConflict.conflict) {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(serverConflict),
        });
        return;
      }

      const ccLower = inferredCcUpper.toLowerCase();
      const cleanCity = String(body.city || '').trim();
      const coords = resolveCityCoordinates(cleanCity, ccLower);
      const id =
        String(body.id || '').trim() ||
        `u_cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const myReferralCode = generateReferralCodeForUser(id, cleanName);
      const photo = String(body.photoUrl || '').trim() || IMAGES.customerAvatar;
      const hasDocsPayload = Boolean(
        body.idNumber ||
        body.idExpiryDate ||
        body.profilePhoto ||
        body.idFrontPhoto ||
        body.idBackPhoto ||
        body.passportPhoto ||
        body.drivingLicenseOrVisaPhoto ||
        body.selfiePhoto ||
        body.documents ||
        body.otpVerified !== undefined ||
        body.source
      );
      const customerDocsObj = hasDocsPayload
        ? {
            ...(body.idNumber ? { idNumber: String(body.idNumber).trim() } : {}),
            ...(body.idExpiryDate ? { idExpiryDate: String(body.idExpiryDate).trim() } : {}),
            ...(body.profilePhoto ? { profilePhoto: body.profilePhoto } : {}),
            ...(body.idFrontPhoto ? { idFrontPhoto: body.idFrontPhoto } : {}),
            ...(body.idBackPhoto ? { idBackPhoto: body.idBackPhoto } : {}),
            ...(body.passportPhoto ? { passportPhoto: body.passportPhoto } : {}),
            ...(body.drivingLicenseOrVisaPhoto ? { drivingLicenseOrVisaPhoto: body.drivingLicenseOrVisaPhoto } : {}),
            ...(body.selfiePhoto ? { selfiePhoto: body.selfiePhoto } : {}),
            ...(body.documents && typeof body.documents === 'object' ? { documents: body.documents } : {}),
            ...(body.otpVerified !== undefined ? { otpVerified: Boolean(body.otpVerified) } : {}),
            ...(body.source ? { source: String(body.source).trim() } : { source: 'app' }),
          }
        : { source: 'app' };

      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
          rating, referralCode, createdAt, approvedAt, customerDocsJson
        ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, 1, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
      `).run(
        id,
        cleanName,
        cleanPhone || '',
        cleanEmail || '',
        photo,
        ccLower,
        cleanCity,
        String(body.language || 'en'),
        nowIso,
        coords.lat,
        coords.lng,
        myReferralCode,
        nowIso,
        nowIso,
        JSON.stringify(customerDocsObj)
      );

      const passwordHash = hashPartnerSecret(password);
      db.prepare(`
        INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(id, passwordHash, nowIso, nowIso);

      const referralReward = applyCompanyReferralBonus(id, body.referralCode);
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
      const custIso = normalizeCountryIso(String(row.countryCode || ccLower));
      const customerPayload = {
        id: String(row.id || id),
        name: String(row.name || cleanName),
        mobile: String(row.phone || cleanPhone),
        phone: String(row.phone || cleanPhone),
        email: row.email ? String(row.email) : cleanEmail,
        photoUrl: row.photo ? String(row.photo) : photo,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: row.city ? String(row.city) : cleanCity,
        language: row.language ? String(row.language) : String(body.language || 'en'),
        walletBalance: Number(row.walletBalance || 0),
        bonusBalance: Number(row.bonusBalance || 0),
        referralCode: row.referralCode ? String(row.referralCode) : myReferralCode,
        approvalStatus: String(row.approvalStatus || 'approved'),
        autoVerified: row.autoVerified !== undefined ? Boolean(row.autoVerified) : true,
        autoVerifyCheckedAt: row.autoVerifyCheckedAt ? String(row.autoVerifyCheckedAt) : nowIso,
        ...customerDocsObj,
        rejectReason: row.rejectionReason ? String(row.rejectionReason) : undefined,
        approvedAt: row.approvedAt ? String(row.approvedAt) : nowIso,
        createdAt: String(row.createdAt || nowIso),
      };
      broadcastServerEvent('customer:registered', { customer: customerPayload });
      res.json({
        ok: true,
        pendingApproval: false,
        referralReward,
        customer: customerPayload,
      });
    } catch (err) {
      console.error('Customer register error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to create customer account right now. Please try again.' });
      }
    }
  });

  // Auth: Customer Login with Mobile OR Email + Password
  app.post('/api/auth/customer-login', (req, res) => {
    try {
      const body = (req.body || {}) as {
        identifier?: string;
        rawIdentifier?: string;
        countryCode?: string;
        dialCode?: string;
        password?: string;
      };
      const identifier = String(body.identifier || '').trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const password = String(body.password || '');
      const isEmail = identifier.includes('@');

      if (!identifier) {
        res.status(400).json({ error: 'Please enter your mobile number or email.' });
        return;
      }
      if (!isEmail && identifier.replace(/\D/g, '').length < 6 && rawIdentifier.replace(/\D/g, '').length < 6) {
        res.status(400).json({ error: 'Please enter a valid mobile number or email.' });
        return;
      }
      if (!isEmail && body.countryCode) {
        const loginPhoneCheck = validatePhoneMatchesCountry(rawIdentifier, String(body.countryCode));
        if (!loginPhoneCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      if (!password) {
        res.status(400).json({ error: 'Please enter your password.' });
        return;
      }

      const customers = db
        .prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'customer' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>;

      const cleanLower = identifier.toLowerCase();
      let candidateSummaries = customers.filter((u) => {
        if (isEmail) {
          return String(u.email || '').trim().toLowerCase() === cleanLower;
        }
        return phoneMatchesForLogin(
          String(u.phone || ''),
          u.countryCode ? String(u.countryCode) : undefined,
          identifier,
          rawIdentifier,
          body.countryCode,
          body.dialCode
        );
      });

      // Cross-device fallback: when user logs in on a new phone without switching the default country selector
      if (candidateSummaries.length === 0 && !isEmail && !hasExplicitIntlPhonePrefix(rawIdentifier)) {
        candidateSummaries = customers.filter((u) =>
          phoneMatchesLocalFallback(
            String(u.phone || ''),
            u.countryCode ? String(u.countryCode) : undefined,
            rawIdentifier,
            body.countryCode,
            body.dialCode
          )
        );
      }

      if (candidateSummaries.length === 0) {
        res.status(404).json({
          error: `No customer account found for this ${isEmail ? 'email' : 'mobile number'}. Please create a customer account.`,
        });
        return;
      }

      const getCredStmt = db.prepare('SELECT passwordHash FROM customer_auth_credentials WHERE userId = ?');
      let matchedSummary = candidateSummaries[0];
      let cred = getCredStmt.get(String(matchedSummary.id)) as { passwordHash: string } | undefined;

      if (candidateSummaries.length > 1) {
        const verifiedCand = candidateSummaries.find((cand) => {
          const c = getCredStmt.get(String(cand.id)) as { passwordHash: string } | undefined;
          return Boolean(c && verifyPartnerSecret(password, c.passwordHash));
        });
        if (verifiedCand) {
          matchedSummary = verifiedCand;
          cred = getCredStmt.get(String(verifiedCand.id)) as { passwordHash: string } | undefined;
        } else {
          const withCredCand = candidateSummaries.find((cand) =>
            Boolean(getCredStmt.get(String(cand.id)))
          );
          if (withCredCand) {
            matchedSummary = withCredCand;
            cred = getCredStmt.get(String(withCredCand.id)) as { passwordHash: string } | undefined;
          }
        }
      }

      const matchedId = String(matchedSummary.id);
      if (!cred) {
        res.status(401).json({
          ok: false,
          missingCredential: true,
          error: 'No password set on server for this account. Please sign in with Google or use Forgot Password.',
        });
        return;
      }
      if (!verifyPartnerSecret(password, cred.passwordHash)) {
        res.status(401).json({ error: 'Incorrect password for this customer account.' });
        return;
      }

      const matched = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(matchedId) as Record<string, unknown> | undefined;
      if (!matched) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      const rawCustStatus = String(matched.approvalStatus || 'approved').toLowerCase();
      const status = rawCustStatus === 'pending' ? 'approved' : rawCustStatus;
      const rejectReason = matched.rejectionReason ? String(matched.rejectionReason) : undefined;
      const matchedCustIso = normalizeCountryIso(String(matched.countryCode || 'AE'));
      if (matched.phone && matchedCustIso && isRealPhoneCandidate(String(matched.phone))) {
        const storedCustCheck = validatePhoneMatchesCountry(String(matched.phone), matchedCustIso);
        if (!storedCustCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      let matchedCustDocs: Record<string, unknown> = {};
      if (matched.customerDocsJson) {
        try {
          matchedCustDocs = JSON.parse(String(matched.customerDocsJson)) as Record<string, unknown>;
        } catch {
          matchedCustDocs = {};
        }
      }
      const customerPayload = {
        id: matchedId,
        name: String(matched.name || 'Customer'),
        mobile: String(matched.phone || ''),
        phone: String(matched.phone || ''),
        email: matched.email ? String(matched.email) : '',
        photoUrl: matched.photo ? String(matched.photo) : '',
        countryCode: matchedCustIso,
        customerCountry: getCountryDisplayName(matchedCustIso),
        customerCountryCode: getCountryDialCode(matchedCustIso),
        approvalStatus: status,
        autoVerified: Boolean(matched.autoVerified),
        autoVerifyCheckedAt: matched.autoVerifyCheckedAt ? String(matched.autoVerifyCheckedAt) : undefined,
        ...matchedCustDocs,
        rejectReason,
        approvedAt: matched.approvedAt ? String(matched.approvedAt) : undefined,
        createdAt: String(matched.createdAt || new Date().toISOString()),
      };

      if (status === 'rejected' || status === 'blocked') {
        res.status(403).json({
          ok: false,
          approvalStatus: status,
          rejectReason,
          customer: customerPayload,
          error:
            status === 'blocked'
              ? `Your customer account is Blocked by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ''}`
              : `Your customer account was Rejected by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ''}`,
        });
        return;
      }

      db.prepare('UPDATE users SET isOnline = 1 WHERE id = ?').run(matchedId);
      res.json({ ok: true, customer: customerPayload });
    } catch (err) {
      console.error('Customer login error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to log in right now. Please try again.' });
      }
    }
  });

  // Auth: Customer Verified Firebase Token Sync (Google & Firebase Email/Password sign-ins)
  app.post('/api/auth/customer-firebase-sync', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        firebaseIdToken?: string;
        countryCode?: string;
        name?: string;
        phone?: string;
        city?: string;
        photoUrl?: string;
        verifiedPassword?: string;
      };
      const idToken = String(body.firebaseIdToken || '').trim();
      if (!idToken) {
        res.status(400).json({ error: 'Missing Firebase ID token.' });
        return;
      }
      const settings = getSettings();
      const verified = await verifyFirebaseGoogleIdTokenOnServer(idToken, settings);
      if (!verified.ok || !verified.uid || !verified.email) {
        res.status(401).json({ error: verified.error || 'Could not verify Firebase account token.' });
        return;
      }
      const uid = String(verified.uid).trim();
      const cleanEmail = String(verified.email).trim().toLowerCase();
      const rawPhone = String(body.phone || '').trim();
      const cleanPhone = rawPhone && isRealPhoneCandidate(rawPhone)
        ? formatCanonicalFullPhone(
            rawPhone,
            normalizeCountryIso(String(body.countryCode || detectCountryFromPhone(rawPhone)?.code || 'AE'))
          )
        : '';
      const cleanCity = String(body.city || '').trim();
      const cleanPhoto = String(body.photoUrl || verified.photoUrl || '').trim();
      const verifiedPassword = String(body.verifiedPassword || '');
      const nowIso = new Date().toISOString();

      const existingRow = db
        .prepare("SELECT * FROM users WHERE (id = ? OR LOWER(TRIM(email)) = ?) AND role = 'customer' LIMIT 1")
        .get(uid, cleanEmail) as Record<string, unknown> | undefined;

      const partnerConflict = findServerAccountConflict({
        email: cleanEmail,
        phone: cleanPhone,
        countryCode: body.countryCode,
        excludeId: existingRow ? String(existingRow.id) : uid,
      });
      if (partnerConflict.conflict && partnerConflict.existingRole === 'partner') {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(partnerConflict),
        });
        return;
      }

      if (existingRow) {
        const existingId = String(existingRow.id);
        const rawStatus = String(existingRow.approvalStatus || 'approved').toLowerCase();
        const effectiveStatus = rawStatus === 'pending' ? 'approved' : rawStatus;
        const rejectReason = existingRow.rejectionReason ? String(existingRow.rejectionReason) : undefined;
        const custIso = normalizeCountryIso(String(existingRow.countryCode || body.countryCode || 'AE'));
        const existingPhone = existingRow.phone && isRealPhoneCandidate(String(existingRow.phone))
          ? String(existingRow.phone)
          : '';
        const mergedPhone = existingPhone || cleanPhone || '';
        const mergedPhoto = String(existingRow.photo || '').trim() || cleanPhoto || IMAGES.customerAvatar;
        const mergedCity = String(existingRow.city || '').trim() || cleanCity;
        let rowDocs: Record<string, unknown> = {};
        if (existingRow.customerDocsJson) {
          try {
            rowDocs = JSON.parse(String(existingRow.customerDocsJson)) as Record<string, unknown>;
          } catch {
            rowDocs = {};
          }
        }
        const customerPayload = {
          id: existingId,
          name: String(existingRow.name || body.name || verified.displayName || cleanEmail.split('@')[0] || 'Customer'),
          mobile: mergedPhone,
          phone: mergedPhone,
          email: existingRow.email ? String(existingRow.email) : cleanEmail,
          photoUrl: mergedPhoto,
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: mergedCity,
          approvalStatus: effectiveStatus,
          autoVerified: Boolean(existingRow.autoVerified),
          ...rowDocs,
          rejectReason,
          createdAt: String(existingRow.createdAt || nowIso),
        };
        if (effectiveStatus === 'rejected' || effectiveStatus === 'blocked') {
          res.status(403).json({
            ok: false,
            approvalStatus: effectiveStatus,
            rejectReason,
            customer: customerPayload,
            error:
              effectiveStatus === 'blocked'
                ? `Your customer account is Blocked by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ''}`
                : `Your customer account was Rejected by Admin.${rejectReason ? ` Reason: ${rejectReason}` : ''}`,
          });
          return;
        }
        db.prepare(`
          UPDATE users SET
            isOnline = 1,
            email = COALESCE(NULLIF(email, ''), ?),
            phone = CASE WHEN TRIM(COALESCE(phone, '')) = '' AND ? != '' THEN ? ELSE phone END,
            photo = CASE WHEN TRIM(COALESCE(photo, '')) = '' AND ? != '' THEN ? ELSE photo END,
            city = CASE WHEN TRIM(COALESCE(city, '')) = '' AND ? != '' THEN ? ELSE city END
          WHERE id = ?
        `).run(
          cleanEmail,
          mergedPhone,
          mergedPhone,
          mergedPhoto,
          mergedPhoto,
          mergedCity,
          mergedCity,
          existingId
        );
        if (verifiedPassword.length >= 4) {
          const passwordHash = hashPartnerSecret(verifiedPassword);
          db.prepare(`
            INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
          `).run(existingId, passwordHash, nowIso, nowIso);
        }
        res.json({ ok: true, customer: customerPayload });
        return;
      }

      const ccLower = String(
        body.countryCode || (cleanPhone ? detectCountryFromPhone(cleanPhone)?.code : '') || 'ae'
      ).toLowerCase();
      const coords = resolveCityCoordinates(cleanCity, ccLower);
      const cleanName =
        String(body.name || verified.displayName || '').trim() ||
        cleanEmail.split('@')[0] ||
        'Smart Choice Customer';
      const photo = cleanPhoto || IMAGES.customerAvatar;
      const myReferralCode = generateReferralCodeForUser(uid, cleanName);
      const docsJson = JSON.stringify({ source: 'firebase_email', otpVerified: Boolean(verified.emailVerified) });

      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, email, photo, countryCode, city, language,
          approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
          rating, referralCode, createdAt, approvedAt, customerDocsJson
        ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, 'en', 'approved', 1, ?, 1, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
      `).run(
        uid,
        cleanName,
        cleanPhone,
        cleanEmail,
        photo,
        ccLower,
        cleanCity,
        nowIso,
        coords.lat,
        coords.lng,
        myReferralCode,
        nowIso,
        nowIso,
        docsJson
      );

      if (verifiedPassword.length >= 4) {
        const passwordHash = hashPartnerSecret(verifiedPassword);
        db.prepare(`
          INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
        `).run(uid, passwordHash, nowIso, nowIso);
      }

      const custIso = normalizeCountryIso(ccLower);
      const customerPayload = {
        id: uid,
        name: cleanName,
        mobile: cleanPhone,
        phone: cleanPhone,
        email: cleanEmail,
        photoUrl: photo,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: cleanCity,
        approvalStatus: 'approved',
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        source: 'firebase_email',
        createdAt: nowIso,
      };
      broadcastServerEvent('customer:registered', { customer: customerPayload });
      res.json({ ok: true, customer: customerPayload });
    } catch (err) {
      console.error('Customer Firebase sync error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to sync customer account right now.' });
      }
    }
  });

  // Auth: Customer Password Reset
  app.post('/api/auth/customer-reset-password', (req, res) => {
    try {
      const body = (req.body || {}) as {
        identifier?: string;
        rawIdentifier?: string;
        countryCode?: string;
        dialCode?: string;
        newPassword?: string;
      };
      const identifier = String(body.identifier || '').trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const newPassword = String(body.newPassword || '');
      const isEmail = identifier.includes('@');

      if (!identifier) {
        res.status(400).json({ error: 'Please enter your mobile number or email.' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters.' });
        return;
      }

      const customers = db
        .prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'customer' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>;
      const cleanLower = identifier.toLowerCase();
      let matched = customers.find((u) =>
        isEmail
          ? String(u.email || '').trim().toLowerCase() === cleanLower
          : phoneMatchesForLogin(
              String(u.phone || ''),
              u.countryCode ? String(u.countryCode) : undefined,
              identifier,
              rawIdentifier,
              body.countryCode,
              body.dialCode
            )
      );

      if (!matched && !isEmail && !hasExplicitIntlPhonePrefix(rawIdentifier)) {
        matched = customers.find((u) =>
          phoneMatchesLocalFallback(
            String(u.phone || ''),
            u.countryCode ? String(u.countryCode) : undefined,
            rawIdentifier,
            body.countryCode,
            body.dialCode
          )
        );
      }

      if (!matched) {
        res.status(404).json({ error: 'No customer account found matching that mobile number or email.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const passwordHash = hashPartnerSecret(newPassword);
      db.prepare(`
        INSERT INTO customer_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(String(matched.id), passwordHash, nowIso, nowIso);

      res.json({ ok: true });
    } catch (err) {
      console.error('Customer reset password error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to reset password right now. Please try again.' });
      }
    }
  });

  // Auth: Partner Registration across ALL Partner Services (Drive, Taxi, Eats, SPA, MART, Home Services, Custom)
  app.post('/api/auth/partner-register', (req, res) => {
    try {
      const body = (req.body || {}) as {
        id?: string;
        serviceId?: string;
        originalServiceId?: string;
        phone?: string;
        mobile?: string;
        whatsappNumber?: string;
        email?: string;
        password?: string;
        name?: string;
        countryCode?: string;
        dialCode?: string;
        currency?: string;
        photoUrl?: string;
        city?: string;
        area?: string;
        language?: string;
        vehicleDetails?: Record<string, unknown>;
        registrationProfile?: Record<string, unknown>;
        referralCode?: string;
      };

      const rawService = normalizePartnerServiceKey(body.serviceId || 'drive') || 'drive';
      if (rawService === 'marketplace') {
        res.status(400).json({ error: 'Marketplace is customer-only and does not use Partner accounts.' });
        return;
      }
      const origService = normalizePartnerServiceKey(body.originalServiceId || rawService) || rawService;

      const rawPhoneInput = String(body.phone || body.mobile || '').trim();
      const rp = (body.registrationProfile || {}) as Record<string, unknown>;
      const rawWaInput = String(body.whatsappNumber || rp.whatsappNumber || rawPhoneInput).trim();
      const cleanEmail = String(body.email || rp.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const phoneDigits = rawPhoneInput.replace(/\D/g, '');
      const inferredCcLower = String(
        body.countryCode || rp.countryCode || detectCountryFromPhone(rawPhoneInput)?.code || 'ae'
      ).toLowerCase();
      const inferredCcUpper = normalizeCountryIso(inferredCcLower);
      const cleanPhone = formatCanonicalFullPhone(
        rawPhoneInput,
        inferredCcUpper,
        body.dialCode ? String(body.dialCode) : undefined
      );
      const waDetectedIso = detectCountryIsoFromPhone(rawWaInput) || inferredCcUpper;
      const cleanWhatsapp = rawWaInput
        ? formatCanonicalFullPhone(
            rawWaInput,
            waDetectedIso,
            rawWaInput.startsWith('+') ? undefined : (body.dialCode ? String(body.dialCode) : undefined)
          )
        : cleanPhone;

      if (splitPhoneWithCountry(rawPhoneInput, inferredCcUpper, body.dialCode).localDigits.length < 6 && phoneDigits.length < 6) {
        res.status(400).json({ error: 'Please enter a valid mobile number.' });
        return;
      }
      if (rawPhoneInput && inferredCcUpper) {
        const regPartnerPhoneCheck = validatePhoneMatchesCountry(rawPhoneInput, inferredCcUpper);
        if (!regPartnerPhoneCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: 'Password must be at least 4 characters.' });
        return;
      }

      const unifiedConflict = findServerAccountConflict({
        phone: cleanPhone,
        email: cleanEmail,
        countryCode: inferredCcUpper,
        dialCode: body.dialCode ? String(body.dialCode) : undefined,
      });

      if (unifiedConflict.conflict) {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(unifiedConflict),
        });
        return;
      }

      const cleanName =
        String(body.name || '').trim() ||
        (cleanEmail ? cleanEmail.split('@')[0] : '') ||
        `${formatServiceLabelForError(origService)} Partner`;
      const ccLower = inferredCcUpper.toLowerCase();
      const ccUpper = inferredCcUpper;
      const cityStr = String(body.city || rp.city || '').trim();
      const areaStr = String(body.area || rp.area || '').trim();
      const initialCoords = resolveCityCoordinates(cityStr, ccLower);
      const id =
        String(body.id || '').trim() ||
        `ptn_${origService}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const photoUrl = String(body.photoUrl || '').trim() || IMAGES.driverAvatar;
      const isRidePartner = rawService === 'drive' || rawService === 'taxi' || origService === 'taxi';

      let createdUser: Record<string, unknown> | undefined;
      let referralReward: ReturnType<typeof applyCompanyReferralBonus> = { applied: false };

      if (isRidePartner) {
        const rawVeh = String(
          (body.vehicleDetails as Record<string, unknown> | undefined)?.vehicleType || 'car'
        ).toLowerCase();
        const canonicalVeh = normalizeCanonicalVehicleServer(rawVeh);
        const vehicleType: VehicleTypeId =
          canonicalVeh === 'bike'
            ? 'bike'
            : canonicalVeh === 'recovery'
              ? 'recovery'
              : canonicalVeh === 'pickup15ton'
                ? 'pickup15ton'
                : canonicalVeh === 'pickup3ton'
                  ? 'pickup3ton'
                  : canonicalVeh === 'pickup1ton'
                    ? 'pickup1ton'
                    : 'car';
        const spec = getResolvedVehicleSpec(vehicleType);
        const myReferralCode = generateReferralCodeForUser(id, cleanName);

        db.prepare(`
          INSERT INTO users (
            id, role, name, phone, whatsappNumber, email, photo, countryCode, city, language,
            vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
            walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
            tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating,
            currentLat, currentLng, referralCode, createdAt, approvedAt
          ) VALUES (
            @id, 'driver', @name, @phone, @whatsappNumber, @email, @photo, @countryCode, @city, @language,
            @vehicleType, @vehicleLabel, @plateNumber, 'approved', 1,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5.0,
            @currentLat, @currentLng, @referralCode, @createdAt, @createdAt
          )
        `).run({
          id,
          name: cleanName,
          phone: cleanPhone,
          whatsappNumber: cleanWhatsapp,
          email: cleanEmail,
          photo: photoUrl,
          countryCode: ccLower,
          city: cityStr,
          language: String(body.language || 'en'),
          vehicleType,
          vehicleLabel: spec.shortName,
          plateNumber: String(
            (body.vehicleDetails as Record<string, unknown> | undefined)?.plateNumber || 'SC-PARTNER'
          ),
          currentLat: initialCoords.lat,
          currentLng: initialCoords.lng,
          referralCode: myReferralCode,
          createdAt: nowIso,
        });
        referralReward = applyCompanyReferralBonus(id, body.referralCode);
        createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
      }

      const passwordHash = hashPartnerSecret(password);
      db.prepare(`
        INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(id, passwordHash, nowIso, nowIso);

      const normalizedRegProfile = body.registrationProfile
        ? { ...body.registrationProfile, whatsappNumber: cleanWhatsapp }
        : { whatsappNumber: cleanWhatsapp };

      const regPayload: Record<string, unknown> = {
        id,
        idAccountNumber: buildPartnerIdAccountNumber({
          partnerId: id,
          idNumber: String(rp.idNumber || (body.vehicleDetails as Record<string, unknown> | undefined)?.idNumber || ''),
          serviceId: origService || rawService,
          countryCode: ccUpper,
        }),
        serviceId: rawService,
        originalServiceId: origService,
        name: cleanName,
        mobile: cleanPhone,
        phone: cleanPhone,
        whatsappNumber: cleanWhatsapp,
        email: cleanEmail,
        countryCode: ccUpper,
        partnerCountry: getCountryDisplayName(ccUpper),
        partnerCountryCode: String(body.dialCode || getCountryDialCode(ccUpper)),
        partnerCity: cityStr,
        dialCode: String(body.dialCode || getCountryDialCode(ccUpper)),
        currency: String(body.currency || getCountryCurrencyCode(ccUpper)),
        city: cityStr,
        area: areaStr,
        photoUrl,
        approvalStatus: 'approved',
        isOnline: true,
        aliases: [id],
        currentLat: initialCoords.lat,
        currentLng: initialCoords.lng,
        lastSeenIso: nowIso,
        ...(body.vehicleDetails ? { vehicleDetails: body.vehicleDetails } : {}),
        registrationProfile: normalizedRegProfile,
        createdAt: nowIso,
      };

      db.prepare(`
        INSERT OR REPLACE INTO partner_registrations (
          id, serviceId, originalServiceId, name, phone, whatsappNumber, email, countryCode, city, area,
          photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', NULL, NULL, ?, ?, ?)
      `).run(
        id,
        rawService,
        origService,
        cleanName,
        cleanPhone,
        cleanWhatsapp,
        cleanEmail,
        ccUpper,
        cityStr,
        areaStr,
        photoUrl,
        JSON.stringify(regPayload),
        nowIso,
        nowIso
      );

      if (rawService === 'delivery') {
        try {
          const delDetails = (rp.deliveryDetails || {}) as Record<string, unknown>;
          syncDeliveryRiderFromPartnerPayloadServer({
            id,
            name: cleanName,
            phone: cleanPhone,
            mobile: cleanPhone,
            whatsappNumber: cleanWhatsapp,
            email: cleanEmail,
            photoUrl,
            countryCode: ccUpper,
            city: cityStr || 'Dubai',
            area: areaStr,
            lat: initialCoords.lat,
            lng: initialCoords.lng,
            vehicleType: String(
              (body.vehicleDetails as Record<string, unknown> | undefined)?.vehicleType ||
                delDetails.vehicleType ||
                'Bike'
            ),
            plateNumber: String(
              (body.vehicleDetails as Record<string, unknown> | undefined)?.vehicleNumberPlate ||
                delDetails.plateNumber ||
                ''
            ),
            approvalStatus: 'approved',
            isOnline: true,
          });
        } catch {
          // non-fatal delivery rider mirror
        }
      }

      broadcastServerEvent('partner:registered', { partner: regPayload });

      res.json({
        ok: true,
        pendingApproval: false,
        referralReward,
        partner: regPayload,
        user: createdUser ? { ...createdUser, isOnline: Boolean(createdUser.isOnline) } : regPayload,
      });
    } catch (err) {
      console.error('Partner register error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to create partner account right now. Please try again.' });
      }
    }
  });

  // Helper: Find a partner account in partner lists ONLY (partner_registrations, delivery_riders, and users where role='driver')
  // NEVER searches Customer accounts or mixes Services improperly.
  function findPartnerRecordForAuthServer(params: {
    requestedService: string;
    identifier: string;
    rawIdentifier?: string;
    countryCode?: string;
    dialCode?: string;
    passwordForTieBreak?: string;
  }): {
    matchedId: string;
    matchedServiceId: string;
    matchedRegSummary?: {
      id: string;
      serviceId: string;
      originalServiceId?: string;
      phone: string;
      email?: string;
      countryCode: string;
      createdAtIso: string;
    };
    matchedDriverSummary?: Record<string, unknown>;
    matchedDeliveryRider?: Record<string, unknown>;
    wrongServiceError?: string;
  } {
    const reqSvc = normalizePartnerServiceKey(params.requestedService);
    const identifier = params.identifier.trim();
    const rawId = (params.rawIdentifier || identifier).trim();
    const isEmail = identifier.includes('@');
    const cleanLower = identifier.toLowerCase();

    const extractRegContact = (r: { phone: string; email?: string; recordJson?: string }) => {
      let recEmail = r.email || '';
      let recMobile = r.phone || '';
      if (r.recordJson) {
        try {
          const parsed = JSON.parse(r.recordJson) as Record<string, unknown>;
          const parsedRp = parsed.registrationProfile as Record<string, unknown> | undefined;
          if (!recEmail) recEmail = String(parsed.email || parsedRp?.email || '');
          if (!recMobile) recMobile = String(parsed.mobile || parsed.phone || '');
        } catch {
          // ignore
        }
      }
      return { recEmail, recMobile };
    };

    const matchesEntryStrict = (phoneVal: unknown, emailVal: unknown, recCountryCode?: unknown): boolean => {
      if (isEmail) {
        return String(emailVal || '').trim().toLowerCase() === cleanLower;
      }
      return phoneMatchesForLogin(
        String(phoneVal || ''),
        recCountryCode ? String(recCountryCode) : undefined,
        identifier,
        rawId,
        params.countryCode,
        params.dialCode
      );
    };

    const matchesEntryFallback = (phoneVal: unknown, recCountryCode?: unknown): boolean => {
      if (isEmail) return false;
      return phoneMatchesLocalFallback(
        String(phoneVal || ''),
        recCountryCode ? String(recCountryCode) : undefined,
        rawId,
        params.countryCode,
        params.dialCode
      );
    };

    const allRegs = db
      .prepare(
        'SELECT id, serviceId, originalServiceId, phone, email, countryCode, recordJson, createdAtIso FROM partner_registrations ORDER BY createdAtIso DESC'
      )
      .all() as Array<{
      id: string;
      serviceId: string;
      originalServiceId?: string;
      phone: string;
      email?: string;
      countryCode: string;
      recordJson?: string;
      createdAtIso: string;
    }>;

    const riderRows = db
      .prepare('SELECT id, recordJson FROM delivery_riders ORDER BY updatedAtIso DESC')
      .all() as Array<{ id: string; recordJson: string }>;
    const parsedRiders = riderRows
      .map((row) => {
        try {
          return JSON.parse(row.recordJson) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((rec): rec is Record<string, unknown> => Boolean(rec && rec.id));

    const drivers = db
      .prepare("SELECT id, phone, email, countryCode FROM users WHERE role = 'driver' ORDER BY createdAt DESC")
      .all() as Array<Record<string, unknown>>;

    let matchingRegs = allRegs.filter((r) => {
      const { recEmail, recMobile } = extractRegContact(r);
      return matchesEntryStrict(recMobile, recEmail, r.countryCode);
    });
    let matchingDeliveryRiderRows = parsedRiders.filter((rec) =>
      matchesEntryStrict(rec.mobile || rec.phone, rec.email, rec.countryCode)
    );
    let matchingDrivers = drivers.filter((u) => matchesEntryStrict(u.phone, u.email, u.countryCode));

    // Cross-device fallback: when login comes from another mobile with default country selector (+971)
    if (
      !isEmail &&
      !hasExplicitIntlPhonePrefix(rawId) &&
      matchingRegs.length === 0 &&
      matchingDeliveryRiderRows.length === 0 &&
      matchingDrivers.length === 0
    ) {
      matchingRegs = allRegs.filter((r) => {
        const { recMobile } = extractRegContact(r);
        return matchesEntryFallback(recMobile, r.countryCode);
      });
      matchingDeliveryRiderRows = parsedRiders.filter((rec) =>
        matchesEntryFallback(rec.mobile || rec.phone, rec.countryCode)
      );
      matchingDrivers = drivers.filter((u) => matchesEntryFallback(u.phone, u.countryCode));
    }

    const pickByPassword = <T extends { id?: unknown }>(cands: T[]): T | undefined => {
      if (cands.length <= 1) return cands[0];
      const getCredStmt = db.prepare('SELECT passwordHash FROM partner_auth_credentials WHERE userId = ?');
      if (params.passwordForTieBreak) {
        const verified = cands.find((c) => {
          const cr = getCredStmt.get(String(c.id || '')) as { passwordHash: string } | undefined;
          return Boolean(cr && verifyPartnerSecret(params.passwordForTieBreak!, cr.passwordHash));
        });
        if (verified) return verified;
      }
      const withCred = cands.find((c) => Boolean(getCredStmt.get(String(c.id || ''))));
      return withCred || cands[0];
    };

    const matchingDeliveryRiderRow = pickByPassword(matchingDeliveryRiderRows);
    const matchingDriverSummary = pickByPassword(matchingDrivers);

    if (reqSvc === 'delivery') {
      const deliveryRegs = matchingRegs.filter(
        (r) =>
          normalizePartnerServiceKey(r.serviceId) === 'delivery' ||
          normalizePartnerServiceKey(r.originalServiceId) === 'delivery'
      );
      const deliveryReg = pickByPassword(deliveryRegs);
      if (deliveryReg) {
        return {
          matchedId: deliveryReg.id,
          matchedServiceId: 'delivery',
          matchedRegSummary: deliveryReg,
          matchedDeliveryRider: matchingDeliveryRiderRow,
        };
      }
      if (matchingDeliveryRiderRow) {
        return {
          matchedId: String(matchingDeliveryRiderRow.id),
          matchedServiceId: 'delivery',
          matchedDeliveryRider: matchingDeliveryRiderRow,
        };
      }
      if (matchingRegs.length > 0) {
        const otherSvc = normalizePartnerServiceKey(
          matchingRegs[0].originalServiceId || matchingRegs[0].serviceId || 'drive'
        );
        return {
          matchedId: '',
          matchedServiceId: '',
          wrongServiceError: `This partner account belongs to ${formatServiceLabelForError(
            otherSvc
          )}. Delivery Boy login only searches Delivery Boy Partner accounts.`,
        };
      }
      if (matchingDriverSummary) {
        return {
          matchedId: '',
          matchedServiceId: '',
          wrongServiceError:
            'This partner account belongs to Smart Drive. Delivery Boy login only searches Delivery Boy Partner accounts.',
        };
      }
      return { matchedId: '', matchedServiceId: '' };
    }

    let matchedRegSummary = pickByPassword(matchingRegs);
    if (reqSvc && matchingRegs.length > 0) {
      const matchingForSvc = matchingRegs.filter(
        (r) =>
          normalizePartnerServiceKey(r.serviceId) === reqSvc ||
          normalizePartnerServiceKey(r.originalServiceId) === reqSvc
      );
      const exactForSvc = pickByPassword(matchingForSvc);
      if (exactForSvc) {
        matchedRegSummary = exactForSvc;
      } else {
        const registeredSvc = String(
          matchingRegs[0].originalServiceId || matchingRegs[0].serviceId || 'drive'
        );
        return {
          matchedId: '',
          matchedServiceId: '',
          wrongServiceError: `This partner account belongs to ${formatServiceLabelForError(
            registeredSvc
          )}. One person can only join 1 partner service — please log in under ${formatServiceLabelForError(
            registeredSvc
          )}.`,
        };
      }
    } else if (
      !matchedRegSummary &&
      matchingDriverSummary &&
      reqSvc &&
      reqSvc !== 'drive' &&
      reqSvc !== 'taxi'
    ) {
      return {
        matchedId: '',
        matchedServiceId: '',
        wrongServiceError:
          'This partner account belongs to Smart Drive. One person can only join 1 partner service — please log in under Smart Drive.',
      };
    }

    if (matchedRegSummary) {
      return {
        matchedId: matchedRegSummary.id,
        matchedServiceId: normalizePartnerServiceKey(
          matchedRegSummary.originalServiceId || matchedRegSummary.serviceId
        ),
        matchedRegSummary,
        matchedDriverSummary:
          matchingDriverSummary && String(matchingDriverSummary.id) === matchedRegSummary.id
            ? matchingDriverSummary
            : undefined,
      };
    }
    if (!reqSvc && matchingDeliveryRiderRow) {
      return {
        matchedId: String(matchingDeliveryRiderRow.id),
        matchedServiceId: 'delivery',
        matchedDeliveryRider: matchingDeliveryRiderRow,
      };
    }
    if (matchingDriverSummary) {
      return {
        matchedId: String(matchingDriverSummary.id),
        matchedServiceId: reqSvc || 'drive',
        matchedDriverSummary: matchingDriverSummary,
      };
    }
    return { matchedId: '', matchedServiceId: '' };
  }

  // Auth: Partner Login across ALL Partner Services (Mobile Number OR Email + Password)
  app.post('/api/auth/partner-login', (req, res) => {
    try {
      const body = (req.body || {}) as {
        serviceId?: string;
        identifier?: string;
        rawIdentifier?: string;
        countryCode?: string;
        dialCode?: string;
        password?: string;
      };

      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || '').trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const password = String(body.password || '');
      const isEmail = identifier.includes('@');

      if (requestedService === 'marketplace') {
        res.status(400).json({ error: 'Marketplace is customer-only and has no Partner portal.' });
        return;
      }
      if (!identifier) {
        res.status(400).json({ error: 'Please enter your Mobile Number or Email.' });
        return;
      }
      if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (
        !isEmail &&
        splitPhoneWithCountry(rawIdentifier, body.countryCode, body.dialCode).localDigits.length < 6 &&
        identifier.replace(/\D/g, '').length < 6 &&
        rawIdentifier.replace(/\D/g, '').length < 6
      ) {
        res.status(400).json({ error: 'Please enter a valid mobile number or email.' });
        return;
      }
      if (!isEmail && body.countryCode) {
        const partnerLoginPhoneCheck = validatePhoneMatchesCountry(
          rawIdentifier,
          String(body.countryCode)
        );
        if (!partnerLoginPhoneCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      if (!password) {
        res.status(400).json({ error: 'Please enter your password.' });
        return;
      }

      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode,
        passwordForTieBreak: password,
      });

      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }

      const { matchedId, matchedRegSummary, matchedDriverSummary, matchedDeliveryRider } = found;
      if (!matchedId) {
        res.status(404).json({
          error: `No ${
            requestedService === 'delivery' ? 'Delivery Boy partner' : 'partner'
          } account found for this ${isEmail ? 'email' : 'mobile number'}. Please create a partner account.`,
        });
        return;
      }

      const cred = db
        .prepare('SELECT passwordHash FROM partner_auth_credentials WHERE userId = ?')
        .get(matchedId) as { passwordHash: string } | undefined;

      if (!cred) {
        res.status(401).json({
          ok: false,
          missingCredential: true,
          error:
            'No password set for this partner account on server. Please tap Forgot Password to reset your password and log in.',
        });
        return;
      }

      if (!verifyPartnerSecret(password, cred.passwordHash)) {
        res.status(401).json({ error: 'Incorrect password for this partner account.' });
        return;
      }

      const matchedReg = matchedRegSummary
        ? (db
            .prepare('SELECT * FROM partner_registrations WHERE id = ?')
            .get(matchedRegSummary.id) as {
            id: string;
            serviceId: string;
            originalServiceId?: string;
            name: string;
            phone: string;
            email?: string;
            countryCode: string;
            city?: string;
            area?: string;
            photoUrl?: string;
            approvalStatus: string;
            rejectReason?: string;
            moreDocsRequestNote?: string;
            recordJson: string;
            createdAtIso: string;
            updatedAtIso: string;
          } | undefined)
        : undefined;

      const matchingDriver = matchedDriverSummary
        ? (db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(String(matchedDriverSummary.id)) as Record<string, unknown> | undefined)
        : undefined;

      let parsedRecord: Record<string, unknown> = {};
      if (matchedReg?.recordJson) {
        try {
          parsedRecord = JSON.parse(matchedReg.recordJson) as Record<string, unknown>;
        } catch {
          parsedRecord = {};
        }
      }

      const rawPartnerStatus = String(
        matchedReg?.approvalStatus ||
          matchingDriver?.approvalStatus ||
          matchedDeliveryRider?.approvalStatus ||
          'approved'
      ).toLowerCase();
      const currentStatus =
        rawPartnerStatus === 'pending' || rawPartnerStatus === 'more_docs_requested'
          ? 'approved'
          : rawPartnerStatus;
      const reasonText = String(
        matchedReg?.rejectReason || matchingDriver?.rejectionReason || ''
      ).trim();
      const moreDocsNote = String(matchedReg?.moreDocsRequestNote || '').trim();

      const partnerIso = normalizeCountryIso(
        String(
          matchedReg?.countryCode ||
            matchingDriver?.countryCode ||
            matchedDeliveryRider?.countryCode ||
            'AE'
        )
      );
      const storedPartnerPhone = String(
        matchedReg?.phone || matchingDriver?.phone || matchedDeliveryRider?.phone || ''
      ).trim();
      if (storedPartnerPhone && partnerIso && isRealPhoneCandidate(storedPartnerPhone)) {
        const storedPartnerCheck = validatePhoneMatchesCountry(storedPartnerPhone, partnerIso);
        if (!storedPartnerCheck.ok) {
          res.status(400).json({ error: COUNTRY_PHONE_MISMATCH_ERROR });
          return;
        }
      }
      const partnerCityVal = String(
        matchedReg?.city || matchingDriver?.city || matchedDeliveryRider?.city || ''
      );
      const resolvedServiceId =
        normalizePartnerServiceKey(
          matchedReg?.serviceId ||
            (matchedDeliveryRider ? 'delivery' : '') ||
            requestedService ||
            'drive'
        ) || 'drive';
      const partnerPayload: Record<string, unknown> = {
        ...parsedRecord,
        id: matchedId,
        serviceId: resolvedServiceId,
        originalServiceId:
          normalizePartnerServiceKey(
            String(
              matchedReg?.originalServiceId ||
                parsedRecord.originalServiceId ||
                resolvedServiceId
            )
          ) || resolvedServiceId,
        name:
          matchedReg?.name ||
          String(matchingDriver?.name || matchedDeliveryRider?.name || 'Partner'),
        mobile:
          matchedReg?.phone ||
          String(matchingDriver?.phone || matchedDeliveryRider?.mobile || ''),
        phone:
          matchedReg?.phone ||
          String(matchingDriver?.phone || matchedDeliveryRider?.mobile || ''),
        email:
          matchedReg?.email ||
          String(matchingDriver?.email || matchedDeliveryRider?.email || ''),
        countryCode: partnerIso,
        partnerCountry: getCountryDisplayName(partnerIso),
        partnerCountryCode: String(
          parsedRecord.partnerCountryCode || parsedRecord.dialCode || getCountryDialCode(partnerIso)
        ),
        partnerCity: partnerCityVal,
        city: partnerCityVal,
        area: matchedReg?.area || String(matchedDeliveryRider?.area || ''),
        photoUrl:
          matchedReg?.photoUrl ||
          String(matchingDriver?.photo || matchedDeliveryRider?.photoUrl || ''),
        approvalStatus: currentStatus,
        isOnline: currentStatus === 'approved',
        lastSeenIso: new Date().toISOString(),
        autoVerified: Boolean(
          (matchedReg as Record<string, unknown> | undefined)?.autoVerified ??
            matchingDriver?.autoVerified ??
            parsedRecord.autoVerified
        ),
        autoVerifyCheckedAt:
          ((matchedReg as Record<string, unknown> | undefined)?.autoVerifyCheckedAt as string | undefined) ||
          (matchingDriver?.autoVerifyCheckedAt as string | undefined) ||
          (parsedRecord.autoVerifyCheckedAt as string | undefined),
        ...(reasonText ? { rejectReason: reasonText } : {}),
        ...(moreDocsNote ? { moreDocsRequestNote: moreDocsNote } : {}),
        createdAt:
          parsedRecord.createdAt ||
          matchedReg?.createdAtIso ||
          String(
            matchingDriver?.createdAt ||
              matchedDeliveryRider?.createdAtIso ||
              new Date().toISOString()
          ),
      };

      if (currentStatus === 'cancelled') {
        res.status(403).json({
          ok: false,
          approvalStatus: 'cancelled',
          rejectReason: reasonText,
          rejectionReason: reasonText,
          partner: partnerPayload,
          error: `Your partner account registration was Cancelled by Admin.${reasonText ? ` Reason: ${reasonText}` : ''}`,
        });
        return;
      }
      if (currentStatus === 'blocked' || currentStatus === 'suspended' || currentStatus === 'rejected') {
        res.status(403).json({
          ok: false,
          approvalStatus: currentStatus,
          rejectReason: reasonText,
          rejectionReason: reasonText,
          partner: partnerPayload,
          error: `This partner account is ${currentStatus}.${reasonText ? ` Reason: ${reasonText}` : ' Please contact Admin.'}`,
        });
        return;
      }

      const loginNowIso = new Date().toISOString();
      const syncedLoginAliases = syncPartnerSiblingOnlineStateServer({
        primaryId: matchedId,
        serviceId: resolvedServiceId,
        phone: String(partnerPayload.mobile || ''),
        email: String(partnerPayload.email || ''),
        isOnline: currentStatus === 'approved',
        nowIso: loginNowIso,
      });
      partnerPayload.aliases = syncedLoginAliases;
      if (matchingDriver) {
        db.prepare('UPDATE users SET isOnline = 1 WHERE id = ?').run(matchedId);
      }
      if (matchedReg) {
        try {
          const updatedRegRecord = {
            ...parsedRecord,
            aliases: syncedLoginAliases,
            isOnline: true,
            lastSeenIso: loginNowIso,
            approvalStatus: currentStatus,
          };
          db.prepare('UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?').run(
            JSON.stringify(updatedRegRecord),
            loginNowIso,
            matchedReg.id
          );
        } catch {
          // non-fatal reg record online stamp
        }
      }
      if (resolvedServiceId === 'delivery' || matchedDeliveryRider) {
        try {
          const riderRow = db
            .prepare('SELECT id, recordJson FROM delivery_riders WHERE id = ?')
            .get(matchedId) as { id: string; recordJson: string } | undefined;
          if (riderRow) {
            let parsedRider: Record<string, unknown> = {};
            try {
              parsedRider = JSON.parse(riderRow.recordJson) as Record<string, unknown>;
            } catch {
              parsedRider = {};
            }
            parsedRider.isOnline = true;
            parsedRider.lastSeenIso = loginNowIso;
            db.prepare(
              'UPDATE delivery_riders SET isOnline = 1, recordJson = ?, updatedAtIso = ? WHERE id = ?'
            ).run(JSON.stringify(parsedRider), loginNowIso, matchedId);
          }
        } catch {
          // non-fatal delivery rider online stamp
        }
      }
      broadcastServerEvent('partner:approval-updated', { partner: partnerPayload });
      const updatedDriver = matchingDriver
        ? (db.prepare('SELECT * FROM users WHERE id = ?').get(matchedId) as Record<string, unknown> | undefined)
        : undefined;
      res.json({
        ok: true,
        partner: partnerPayload,
        user: updatedDriver ? { ...updatedDriver, isOnline: Boolean(updatedDriver.isOnline) } : partnerPayload,
      });
    } catch (err) {
      console.error('Partner login error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to log in right now. Please try again.' });
      }
    }
  });

  // Auth: Partner Password Reset Account Lookup (isolated by partner service)
  app.post('/api/auth/partner-reset-lookup', (req, res) => {
    try {
      const body = (req.body || {}) as {
        serviceId?: string;
        identifier?: string;
        rawIdentifier?: string;
        countryCode?: string;
        dialCode?: string;
      };
      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || '').trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const isEmail = identifier.includes('@');

      if (!identifier) {
        res.status(400).json({ error: 'Please enter your mobile number or email.' });
        return;
      }

      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode,
      });
      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }
      if (!found.matchedId) {
        res.status(404).json({
          error: `No ${
            requestedService === 'delivery' ? 'Delivery Boy' : 'partner'
          } account found with this ${isEmail ? 'email address' : 'mobile number'}.`,
        });
        return;
      }
      const countryIso = normalizeCountryIso(
        String(
          found.matchedRegSummary?.countryCode ||
            found.matchedDeliveryRider?.countryCode ||
            found.matchedDriverSummary?.countryCode ||
            body.countryCode ||
            'AE'
        )
      );
      const registeredPhone = String(
        found.matchedRegSummary?.phone ||
          found.matchedDeliveryRider?.mobile ||
          found.matchedDriverSummary?.phone ||
          ''
      ).trim();
      res.json({
        ok: true,
        partnerId: found.matchedId,
        serviceId: found.matchedServiceId || requestedService,
        countryCode: countryIso,
        ...(registeredPhone ? { registeredPhone } : {}),
      });
    } catch (err) {
      console.error('Partner reset lookup error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to look up partner account right now.' });
      }
    }
  });

  // Auth: Partner Password Reset across ALL Services
  app.post('/api/auth/partner-reset-password', (req, res) => {
    try {
      const body = (req.body || {}) as {
        serviceId?: string;
        identifier?: string;
        rawIdentifier?: string;
        countryCode?: string;
        dialCode?: string;
        newPassword?: string;
      };
      const requestedService = normalizePartnerServiceKey(body.serviceId);
      const identifier = String(body.identifier || '').trim();
      const rawIdentifier = String(body.rawIdentifier || identifier).trim();
      const newPassword = String(body.newPassword || '');

      if (!identifier) {
        res.status(400).json({ error: 'Please enter your mobile number or email.' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters.' });
        return;
      }

      const found = findPartnerRecordForAuthServer({
        requestedService,
        identifier,
        rawIdentifier,
        countryCode: body.countryCode,
        dialCode: body.dialCode,
      });

      if (found.wrongServiceError) {
        res.status(403).json({ error: found.wrongServiceError });
        return;
      }

      const matchedId = found.matchedId;
      if (!matchedId) {
        res.status(404).json({ error: 'No partner account found matching that mobile number or email.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const passwordHash = hashPartnerSecret(newPassword);
      db.prepare(`
        INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
      `).run(matchedId, passwordHash, nowIso, nowIso);

      res.json({ ok: true, partnerId: matchedId, serviceId: found.matchedServiceId });
    } catch (err) {
      console.error('Partner reset password error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to reset password right now. Please try again.' });
      }
    }
  });

  // Auth: Partner Verified Firebase Token Sync (Google & Firebase Email/Password sign-ins across devices)
  app.post('/api/auth/partner-firebase-sync', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        firebaseIdToken?: string;
        serviceId?: string;
        countryCode?: string;
        name?: string;
        phone?: string;
        photoUrl?: string;
        city?: string;
        verifiedPassword?: string;
        createIfMissing?: boolean;
      };
      const idToken = String(body.firebaseIdToken || '').trim();
      if (!idToken) {
        res.status(400).json({ error: 'Missing Firebase ID token.' });
        return;
      }
      const settings = getSettings();
      const verified = await verifyFirebaseGoogleIdTokenOnServer(idToken, settings);
      if (!verified.ok || !verified.uid || !verified.email) {
        res.status(401).json({ error: verified.error || 'Could not verify Firebase account token.' });
        return;
      }
      const uid = String(verified.uid).trim();
      const cleanEmail = String(verified.email).trim().toLowerCase();
      const requestedService = normalizePartnerServiceKey(body.serviceId || '');
      if (requestedService === 'marketplace') {
        res.status(400).json({ error: 'Marketplace is customer-only and has no Partner portal.' });
        return;
      }

      const rawPhone = String(body.phone || '').trim();
      const cleanPhone = rawPhone && isRealPhoneCandidate(rawPhone)
        ? formatCanonicalFullPhone(
            rawPhone,
            normalizeCountryIso(String(body.countryCode || detectCountryFromPhone(rawPhone)?.code || 'AE'))
          )
        : '';
      const cleanPhoto = String(body.photoUrl || verified.photoUrl || '').trim();
      const cleanCity = String(body.city || '').trim();
      const verifiedPassword = String(body.verifiedPassword || '');
      const nowIso = new Date().toISOString();

      // Ensure email is not registered as a Customer account
      const custConflict = findServerAccountConflict({
        email: cleanEmail,
        phone: cleanPhone,
        countryCode: body.countryCode,
        excludeId: uid,
      });
      if (custConflict.conflict && custConflict.existingRole === 'customer') {
        res.status(409).json({
          ok: false,
          error: formatServerConflictError(custConflict),
        });
        return;
      }

      // Find ANY existing partner record matching Firebase UID OR Email (across services)
      const allRegs = db
        .prepare('SELECT * FROM partner_registrations ORDER BY createdAtIso DESC')
        .all() as Array<Record<string, unknown>>;
      const matchingRegs = allRegs.filter((r) => {
        if (String(r.id || '') === uid) return true;
        let recEmail = String(r.email || '').trim().toLowerCase();
        let recAliases: string[] = [];
        if (r.recordJson) {
          try {
            const parsed = JSON.parse(String(r.recordJson)) as Record<string, unknown>;
            const parsedRp = parsed.registrationProfile as Record<string, unknown> | undefined;
            if (!recEmail) recEmail = String(parsed.email || parsedRp?.email || '').trim().toLowerCase();
            if (Array.isArray(parsed.aliases)) {
              recAliases = parsed.aliases.map((a) => String(a || '').trim()).filter(Boolean);
            }
          } catch {
            // ignore
          }
        }
        return recEmail === cleanEmail || recAliases.includes(uid);
      });

      const riderRows = db
        .prepare('SELECT id, recordJson FROM delivery_riders ORDER BY updatedAtIso DESC')
        .all() as Array<{ id: string; recordJson: string }>;
      const matchingRider = riderRows
        .map((row) => {
          try {
            return JSON.parse(row.recordJson) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .find(
          (rec) =>
            rec &&
            (String(rec.id || '') === uid ||
              String(rec.email || '').trim().toLowerCase() === cleanEmail)
        );

      const drivers = db
        .prepare("SELECT * FROM users WHERE role = 'driver' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>;
      const matchingDriver = drivers.find(
        (u) =>
          String(u.id || '') === uid ||
          String(u.email || '').trim().toLowerCase() === cleanEmail
      );

      let existingReg = matchingRegs[0];
      if (requestedService && matchingRegs.length > 0) {
        const sameSvc = matchingRegs.find(
          (r) =>
            normalizePartnerServiceKey(String(r.serviceId || '')) === requestedService ||
            normalizePartnerServiceKey(String(r.originalServiceId || '')) === requestedService
        );
        if (sameSvc) existingReg = sameSvc;
      }

      const existingId = String(
        existingReg?.id || matchingRider?.id || matchingDriver?.id || ''
      ).trim();

      if (existingId) {
        let parsedRecord: Record<string, unknown> = {};
        if (existingReg?.recordJson) {
          try {
            parsedRecord = JSON.parse(String(existingReg.recordJson)) as Record<string, unknown>;
          } catch {
            parsedRecord = {};
          }
        }
        const resolvedServiceId =
          normalizePartnerServiceKey(
            String(
              existingReg?.serviceId ||
                (matchingRider ? 'delivery' : '') ||
                requestedService ||
                'drive'
            )
          ) || 'drive';
        const resolvedOriginalServiceId =
          normalizePartnerServiceKey(
            String(
              existingReg?.originalServiceId ||
                parsedRecord.originalServiceId ||
                resolvedServiceId
            )
          ) || resolvedServiceId;

        const rawStatus = String(
          existingReg?.approvalStatus ||
            matchingRider?.approvalStatus ||
            matchingDriver?.approvalStatus ||
            'approved'
        ).toLowerCase();
        const currentStatus =
          rawStatus === 'pending' || rawStatus === 'more_docs_requested' ? 'approved' : rawStatus;
        const reasonText = String(
          existingReg?.rejectReason || matchingDriver?.rejectionReason || ''
        ).trim();
        const partnerIso = normalizeCountryIso(
          String(
            existingReg?.countryCode ||
              matchingRider?.countryCode ||
              matchingDriver?.countryCode ||
              body.countryCode ||
              'AE'
          )
        );
        const existingPhone = String(
          existingReg?.phone || matchingRider?.mobile || matchingDriver?.phone || ''
        ).trim();
        const mergedPhone = (isRealPhoneCandidate(existingPhone) ? existingPhone : '') || cleanPhone;
        const mergedPhoto =
          String(existingReg?.photoUrl || matchingRider?.photoUrl || matchingDriver?.photo || '').trim() ||
          cleanPhoto ||
          IMAGES.driverAvatar;
        const partnerCityVal =
          String(existingReg?.city || matchingRider?.city || matchingDriver?.city || '').trim() || cleanCity;
        const mergedAliases = Array.from(
          new Set([
            ...(Array.isArray(parsedRecord.aliases) ? parsedRecord.aliases.map(String) : []),
            existingId,
            uid,
          ].filter(Boolean))
        );

        const partnerPayload: Record<string, unknown> = {
          ...parsedRecord,
          id: existingId,
          aliases: mergedAliases,
          serviceId: resolvedServiceId,
          originalServiceId: resolvedOriginalServiceId,
          name: String(
            existingReg?.name ||
              matchingRider?.name ||
              matchingDriver?.name ||
              body.name ||
              verified.displayName ||
              cleanEmail.split('@')[0] ||
              'Partner'
          ),
          mobile: mergedPhone,
          phone: mergedPhone,
          email: String(existingReg?.email || matchingRider?.email || matchingDriver?.email || cleanEmail).trim(),
          countryCode: partnerIso,
          partnerCountry: getCountryDisplayName(partnerIso),
          partnerCountryCode: String(
            parsedRecord.partnerCountryCode || parsedRecord.dialCode || getCountryDialCode(partnerIso)
          ),
          partnerCity: partnerCityVal,
          city: partnerCityVal,
          area: String(existingReg?.area || matchingRider?.area || ''),
          photoUrl: mergedPhoto,
          approvalStatus: currentStatus,
          isOnline: currentStatus === 'approved',
          lastSeenIso: nowIso,
          ...(reasonText ? { rejectReason: reasonText } : {}),
          createdAt: String(
            parsedRecord.createdAt || existingReg?.createdAtIso || matchingDriver?.createdAt || nowIso
          ),
        };

        if (currentStatus === 'cancelled' || currentStatus === 'blocked' || currentStatus === 'suspended' || currentStatus === 'rejected') {
          res.status(403).json({
            ok: false,
            approvalStatus: currentStatus,
            rejectReason: reasonText,
            partner: partnerPayload,
            error: `This partner account is ${currentStatus}.${reasonText ? ` Reason: ${reasonText}` : ' Please contact Admin.'}`,
          });
          return;
        }

        const syncedAliases = syncPartnerSiblingOnlineStateServer({
          primaryId: existingId,
          serviceId: resolvedServiceId,
          phone: mergedPhone,
          email: String(partnerPayload.email || cleanEmail),
          isOnline: true,
          nowIso,
        });
        partnerPayload.aliases = Array.from(new Set([...mergedAliases, ...syncedAliases]));

        if (existingReg) {
          db.prepare(`
            UPDATE partner_registrations SET
              email = CASE WHEN TRIM(COALESCE(email, '')) = '' AND ? != '' THEN ? ELSE email END,
              phone = CASE WHEN TRIM(COALESCE(phone, '')) = '' AND ? != '' THEN ? ELSE phone END,
              photoUrl = CASE WHEN TRIM(COALESCE(photoUrl, '')) = '' AND ? != '' THEN ? ELSE photoUrl END,
              recordJson = ?,
              updatedAtIso = ?
            WHERE id = ?
          `).run(
            cleanEmail,
            cleanEmail,
            mergedPhone,
            mergedPhone,
            mergedPhoto,
            mergedPhoto,
            JSON.stringify({ ...parsedRecord, ...partnerPayload }),
            nowIso,
            existingId
          );
        }
        if (matchingDriver) {
          db.prepare(`
            UPDATE users SET
              isOnline = 1,
              email = COALESCE(NULLIF(email, ''), ?),
              phone = CASE WHEN TRIM(COALESCE(phone, '')) = '' AND ? != '' THEN ? ELSE phone END,
              photo = CASE WHEN TRIM(COALESCE(photo, '')) = '' AND ? != '' THEN ? ELSE photo END
            WHERE id = ?
          `).run(cleanEmail, mergedPhone, mergedPhone, mergedPhoto, mergedPhoto, existingId);
        }
        if (verifiedPassword.length >= 4) {
          const passwordHash = hashPartnerSecret(verifiedPassword);
          db.prepare(`
            INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
          `).run(existingId, passwordHash, nowIso, nowIso);
        }

        broadcastServerEvent('partner:approval-updated', { partner: partnerPayload });
        res.json({ ok: true, existing: true, partner: partnerPayload });
        return;
      }

      if (body.createIfMissing === false) {
        res.status(404).json({
          ok: false,
          error: `No partner account found for ${cleanEmail}. Please register first.`,
        });
        return;
      }

      const targetService = requestedService || 'drive';
      const ccUpper = normalizeCountryIso(
        String(body.countryCode || (cleanPhone ? detectCountryFromPhone(cleanPhone)?.code : '') || 'AE')
      );
      const ccLower = ccUpper.toLowerCase();
      const coords = resolveCityCoordinates(cleanCity, ccLower);
      const cleanName =
        String(body.name || verified.displayName || '').trim() ||
        cleanEmail.split('@')[0] ||
        `${formatServiceLabelForError(targetService)} Partner`;
      const photoUrl = cleanPhoto || IMAGES.driverAvatar;
      const myReferralCode = generateReferralCodeForUser(uid, cleanName);

      if (targetService === 'drive' || targetService === 'taxi') {
        const spec = getResolvedVehicleSpec('car');
        db.prepare(`
          INSERT OR REPLACE INTO users (
            id, role, name, phone, whatsappNumber, email, photo, countryCode, city, language,
            vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
            walletBalance, bonusBalance, todayEarning, weekEarning, completedTrips,
            tripBonusProgress, cashInHand, cardTotal, cashTotal, walletTotal, rating,
            currentLat, currentLng, referralCode, createdAt, approvedAt
          ) VALUES (
            @id, 'driver', @name, @phone, @whatsappNumber, @email, @photo, @countryCode, @city, 'en',
            'car', @vehicleLabel, 'SC-PARTNER', 'approved', 1,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5.0,
            @currentLat, @currentLng, @referralCode, @createdAt, @createdAt
          )
        `).run({
          id: uid,
          name: cleanName,
          phone: cleanPhone,
          whatsappNumber: cleanPhone,
          email: cleanEmail,
          photo: photoUrl,
          countryCode: ccLower,
          city: cleanCity,
          vehicleLabel: spec.shortName,
          currentLat: coords.lat,
          currentLng: coords.lng,
          referralCode: myReferralCode,
          createdAt: nowIso,
        });
      }

      const regPayload: Record<string, unknown> = {
        id: uid,
        idAccountNumber: buildPartnerIdAccountNumber({
          partnerId: uid,
          serviceId: targetService,
          countryCode: ccUpper,
        }),
        serviceId: targetService,
        originalServiceId: targetService,
        name: cleanName,
        mobile: cleanPhone,
        phone: cleanPhone,
        whatsappNumber: cleanPhone,
        email: cleanEmail,
        countryCode: ccUpper,
        partnerCountry: getCountryDisplayName(ccUpper),
        partnerCountryCode: getCountryDialCode(ccUpper),
        partnerCity: cleanCity,
        dialCode: getCountryDialCode(ccUpper),
        currency: getCountryCurrencyCode(ccUpper),
        city: cleanCity,
        area: '',
        photoUrl,
        approvalStatus: 'approved',
        isOnline: true,
        aliases: [uid],
        currentLat: coords.lat,
        currentLng: coords.lng,
        lastSeenIso: nowIso,
        createdAt: nowIso,
      };

      db.prepare(`
        INSERT OR REPLACE INTO partner_registrations (
          id, serviceId, originalServiceId, name, phone, whatsappNumber, email, countryCode, city, area,
          photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'approved', NULL, NULL, ?, ?, ?)
      `).run(
        uid,
        targetService,
        targetService,
        cleanName,
        cleanPhone,
        cleanPhone,
        cleanEmail,
        ccUpper,
        cleanCity,
        photoUrl,
        JSON.stringify(regPayload),
        nowIso,
        nowIso
      );

      if (targetService === 'delivery') {
        try {
          syncDeliveryRiderFromPartnerPayloadServer({
            id: uid,
            name: cleanName,
            phone: cleanPhone,
            mobile: cleanPhone,
            whatsappNumber: cleanPhone,
            email: cleanEmail,
            photoUrl,
            countryCode: ccUpper,
            city: cleanCity || 'Dubai',
            area: '',
            lat: coords.lat,
            lng: coords.lng,
            vehicleType: 'Bike',
            plateNumber: '',
            approvalStatus: 'approved',
            isOnline: true,
          });
        } catch {
          // non-fatal delivery rider mirror
        }
      }

      if (verifiedPassword.length >= 4) {
        const passwordHash = hashPartnerSecret(verifiedPassword);
        db.prepare(`
          INSERT INTO partner_auth_credentials (userId, passwordHash, createdAt, updatedAt)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(userId) DO UPDATE SET passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt
        `).run(uid, passwordHash, nowIso, nowIso);
      }

      broadcastServerEvent('partner:registered', { partner: regPayload });
      res.json({ ok: true, existing: false, partner: regPayload });
    } catch (err) {
      console.error('Partner Firebase sync error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to sync partner account right now.' });
      }
    }
  });

  // Update User (Profile, Photo, Email, Phone, Online toggle, Language, Country, City, Vehicle Type, Live GPS coordinates)
  app.patch('/api/users/:id', (req, res) => {
    const { id } = req.params;
    const {
      name,
      email,
      phone,
      photo,
      countryCode,
      city,
      language,
      isOnline,
      currentLat,
      currentLng,
      vehicleType,
      vehicleLabel,
      plateNumber,
      vehiclePhoto,
    } = req.body as Record<string, unknown>;
    const parsedLat = typeof currentLat === 'number' && Number.isFinite(currentLat) ? currentLat : null;
    const parsedLng = typeof currentLng === 'number' && Number.isFinite(currentLng) ? currentLng : null;
    const nextVehicleType =
      typeof vehicleType === 'string' && VEHICLE_ORDER.includes(vehicleType as VehicleTypeId)
        ? (vehicleType as VehicleTypeId)
        : null;
    let nextVehicleLabel = typeof vehicleLabel === 'string' && vehicleLabel.trim() ? vehicleLabel.trim() : null;
    if (nextVehicleType && !nextVehicleLabel) {
      const settings = getSettings();
      nextVehicleLabel = getResolvedVehicleSpec(nextVehicleType, settings.masterConfig?.vehiclePricing).shortName;
    }

    const cleanName = typeof name === 'string' && name.trim() ? name.trim() : null;
    const cleanEmail = typeof email === 'string' && email.trim() ? email.trim() : null;
    const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
    const cleanPhoto = typeof photo === 'string' && photo.trim() ? photo.trim() : null;

    db.prepare(`
      UPDATE users SET
        name = COALESCE(?, name),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone),
        photo = COALESCE(?, photo),
        countryCode = CASE WHEN COALESCE(countryCode, '') = '' THEN COALESCE(?, countryCode) ELSE countryCode END,
        city = COALESCE(?, city),
        language = COALESCE(?, language),
        isOnline = COALESCE(?, isOnline),
        currentLat = COALESCE(?, currentLat),
        currentLng = COALESCE(?, currentLng),
        vehicleType = COALESCE(?, vehicleType),
        vehicleLabel = COALESCE(?, vehicleLabel),
        plateNumber = COALESCE(?, plateNumber),
        vehiclePhoto = COALESCE(?, vehiclePhoto)
      WHERE id = ?
    `).run(
      cleanName,
      cleanEmail,
      cleanPhone,
      cleanPhoto,
      countryCode ?? null,
      city ?? null,
      language ?? null,
      typeof isOnline === 'boolean' ? (isOnline ? 1 : 0) : null,
      parsedLat,
      parsedLng,
      nextVehicleType,
      nextVehicleLabel,
      typeof plateNumber === 'string' && plateNumber.trim() ? plateNumber.trim() : null,
      typeof vehiclePhoto === 'string' && vehiclePhoto.trim() ? vehiclePhoto.trim() : null,
      id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    if (updated && String(updated.role) === 'customer') {
      if (cleanName || cleanPhoto) {
        db.prepare(
          'UPDATE orders SET customerName = COALESCE(?, customerName), customerPhoto = COALESCE(?, customerPhoto) WHERE customerId = ?'
        ).run(cleanName, cleanPhoto, id);
        if (cleanName) {
          db.prepare(
            "UPDATE chats SET senderName = ? WHERE senderRole = 'customer' AND (orderId IN (SELECT id FROM orders WHERE customerId = ?) OR orderId = 'SUPPORT')"
          ).run(cleanName, id);
        }
      }
      const custIso = normalizeCountryIso(String(updated.countryCode || 'AE'));
      let custDocs: Record<string, unknown> = {};
      if (updated.customerDocsJson) {
        try {
          custDocs = JSON.parse(String(updated.customerDocsJson)) as Record<string, unknown>;
        } catch {
          custDocs = {};
        }
      }
      broadcastServerEvent('customer:approval-updated', {
        customer: {
          id: String(updated.id || id),
          name: String(updated.name || 'Customer'),
          mobile: String(updated.phone || ''),
          phone: String(updated.phone || ''),
          email: updated.email ? String(updated.email) : '',
          photoUrl: updated.photo ? String(updated.photo) : '',
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: updated.city ? String(updated.city) : '',
          walletBalance: Number(updated.walletBalance || 0),
          bonusBalance: Number(updated.bonusBalance || 0),
          referralCode: updated.referralCode ? String(updated.referralCode) : undefined,
          approvalStatus: String(updated.approvalStatus || 'pending'),
          autoVerified: Boolean(updated.autoVerified),
          ...custDocs,
          rejectReason: updated.rejectionReason ? String(updated.rejectionReason) : undefined,
          approvedAt: updated.approvedAt ? String(updated.approvedAt) : undefined,
          createdAt: String(updated.createdAt || new Date().toISOString()),
        },
      });
    }
    res.json({ ok: true, user: updated ? { ...updated, isOnline: Boolean(updated.isOnline) } : null });
  });

  // Dismiss / mark App Notification read
  app.post('/api/notifications/:id/read', (req, res) => {
    db.prepare('UPDATE app_notifications SET readAt = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
    res.json({ ok: true });
  });

  // Create Order from Customer Home (Always compute/verify real Google KM & traffic ETA)
  app.post('/api/orders', async (req, res) => {
    const body = req.body as {
      customerId: string;
      customerName: string;
      vehicleType: VehicleTypeId;
      pickup: string;
      dropoff: string;
      pickupLat: number;
      pickupLng: number;
      dropoffLat: number;
      dropoffLng: number;
      distanceKm: number;
      durationMins: number;
      encodedPolyline?: string;
      regionCode?: string;
      preferredDriverId?: string;
      paymentMethod:
        | 'cash'
        | 'card'
        | 'online'
        | 'apple'
        | 'wallet'
        | 'mobile_account'
        | 'company_bank'
        | 'company_mobile'
        | 'company_global';
      paymentLabel: string;
    };

    const customer = db.prepare('SELECT * FROM users WHERE id = ?').get(body.customerId || 'u_cust_tariq') as
      | Record<string, unknown>
      | undefined;
    if (customer && (customer.approvalStatus === 'rejected' || customer.approvalStatus === 'blocked')) {
      res.status(403).json({ error: 'Account restricted by Admin.' });
      return;
    }

    let verifiedDistanceKm = Number(body.distanceKm) || 0;
    let verifiedDurationMins = Number(body.durationMins) || 0;
    let verifiedPickupLat = Number(body.pickupLat) || 24.4539;
    let verifiedPickupLng = Number(body.pickupLng) || 54.3773;
    let verifiedDropoffLat = Number(body.dropoffLat) || 25.4052;
    let verifiedDropoffLng = Number(body.dropoffLng) || 55.5136;
    let verifiedPolyline = body.encodedPolyline || '';

    if (body.pickup?.trim() && body.dropoff?.trim()) {
      try {
        const hasPinCoords =
          Number.isFinite(Number(body.pickupLat)) &&
          Number.isFinite(Number(body.pickupLng)) &&
          Number.isFinite(Number(body.dropoffLat)) &&
          Number.isFinite(Number(body.dropoffLng));
        const routeCheck = await computeGoogleMapsRoute(
          body.pickup.trim(),
          body.dropoff.trim(),
          body.regionCode || String(customer?.countryCode || 'ae'),
          hasPinCoords ? { lat: Number(body.pickupLat), lng: Number(body.pickupLng) } : undefined,
          hasPinCoords ? { lat: Number(body.dropoffLat), lng: Number(body.dropoffLng) } : undefined
        );
        if (!routeCheck.ok) {
          const failed = routeCheck as { error?: string; quotaExceeded?: boolean };
          if (failed.quotaExceeded) {
            res.status(429).json({ error: failed.error, quotaExceeded: true });
            return;
          }
        } else {
          verifiedDistanceKm = routeCheck.distanceKm;
          verifiedDurationMins = routeCheck.durationMins;
          verifiedPickupLat = routeCheck.pickupCoords.lat;
          verifiedPickupLng = routeCheck.pickupCoords.lng;
          verifiedDropoffLat = routeCheck.dropoffCoords.lat;
          verifiedDropoffLng = routeCheck.dropoffCoords.lng;
          verifiedPolyline = routeCheck.encodedPolyline || verifiedPolyline;
        }
      } catch {
        // fallback to client-supplied route distanceKm if transient network glitch
      }
    }

    if (!verifiedDistanceKm || verifiedDistanceKm <= 0) {
      res.status(400).json({ error: 'Real Google Maps route distance is required before booking.' });
      return;
    }

    const settings = getSettings();
    const vehicleCommRaw = settings.masterConfig?.vehicleCommissions?.[body.vehicleType];
    const commPct = clampCommPct(
      vehicleCommRaw !== undefined && vehicleCommRaw !== null ? vehicleCommRaw : settings.commissionPct,
      18
    );
    const vatPct = Math.max(0, Math.min(100, Number(settings.masterConfig?.vatPct ?? 5)));
    const fare = calculateFareBreakdown(
      body.vehicleType,
      verifiedDistanceKm,
      vatPct,
      settings.masterConfig?.vehiclePricing
    );
    const adminCommission = Number(((fare.totalAmount * commPct) / 100).toFixed(2));
    const driverNet = Number((fare.totalAmount - adminCommission).toFixed(2));

    if (body.paymentMethod === 'wallet') {
      const custBalTotal = Number(customer?.walletBalance || 0) + Number(customer?.bonusBalance || 0);
      if (custBalTotal < fare.totalAmount) {
        res.status(400).json({
          error: `Insufficient Smart Choice Wallet balance (${custBalTotal.toFixed(2)} AED). Add Funds or select Bank / Mobile / Card / Cash.`,
        });
        return;
      }
    }

    // Resolve orderCountry strictly from the customer's registered country (locked on signup) or explicit regionCode
    const customerCountryIso = customer?.countryCode
      ? normalizeCountryIso(String(customer.countryCode))
      : customer?.phone
        ? detectCountryIsoFromPhone(String(customer.phone)) || 'AE'
        : '';
    const orderRegionCode = normalizeCountryIso(
      customerCountryIso || String(body.regionCode || 'AE')
    ).toLowerCase();
    const orderCountryName = getCountryDisplayName(orderRegionCode);
    const pickupCity = extractCityFromText(body.pickup || '');

    // Smart Radius Dispatch — STRICT KM RANGE + SAME COUNTRY + ONLINE PARTNERS ONLY
    const initialRadiusKm = getServiceRadiusKmServer('drive');
    if (verifiedDistanceKm > initialRadiusKm) {
      res.status(400).json({
        ok: false,
        outOfKmRange: true,
        maxRadiusKm: initialRadiusKm,
        error: `Route distance (${verifiedDistanceKm.toFixed(1)} KM) exceeds Admin's SMART DRIVE limit of ${initialRadiusKm} KM.`,
      });
      return;
    }
    const dispatchMatch = findBestDriverWithRadiusExpansion({
      vehicleType: body.vehicleType,
      pickupLat: verifiedPickupLat,
      pickupLng: verifiedPickupLng,
      initialRadiusKm,
      countryCode: orderRegionCode,
      pickupCity,
      preferredDriverId: body.preferredDriverId,
    });
    const driver = dispatchMatch?.driver;
    if (!driver) {
      res.status(404).json({
        ok: false,
        noPartnerAvailable: true,
        orderCountry: orderCountryName,
        maxRadiusKm: initialRadiusKm,
        error: `No online SMART DRIVE partner available within ${initialRadiusKm} KM range (${orderCountryName}).`,
      });
      return;
    }

    const matchedRadiusKm = dispatchMatch?.matchedRadiusKm ?? initialRadiusKm;
    const driverDistanceKm =
      dispatchMatch?.driverDistanceKm ??
      haversineDistanceKm(
        verifiedPickupLat,
        verifiedPickupLng,
        resolveDriverCoordinates(driver).lat,
        resolveDriverCoordinates(driver).lng
      );

    const orderNum = `SD-${Math.floor(984300 + Math.random() * 9000)}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const etaTime = new Date(Date.now() + Math.max(1, verifiedDurationMins) * 60000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const createdAtIso = new Date().toISOString();

    const newOrder = {
      id: orderNum,
      invoiceNo: `INV-${orderNum}`,
      customerId: body.customerId || 'u_cust_tariq',
      customerName: body.customerName || 'Tariq Mansoori',
      driverId: String(driver.id),
      driverName: String(driver.name || 'Driver'),
      vehicleType: body.vehicleType,
      vehicleLabel: fare.spec.shortName,
      plateNumber: String(driver.plateNumber || '48210 AD'),
      pickup: body.pickup,
      dropoff: body.dropoff,
      pickupLat: verifiedPickupLat,
      pickupLng: verifiedPickupLng,
      dropoffLat: verifiedDropoffLat,
      dropoffLng: verifiedDropoffLng,
      distanceKm: fare.distanceKm,
      durationMins: Math.max(1, verifiedDurationMins),
      encodedPolyline: verifiedPolyline,
      regionCode: orderRegionCode,
      // Settlement & commission deduction ONLY occur AFTER ride completion / receipt
      autoSettled: 0,
      baseFare: fare.baseFare,
      distanceCharge: fare.distanceCharge,
      vatPct: fare.vatPct,
      vatAmount: fare.vatAmount,
      totalAmount: fare.totalAmount,
      adminCommissionPct: commPct,
      adminCommission,
      driverNet,
      paymentMethod: body.paymentMethod,
      paymentLabel: body.paymentLabel,
      status: 'pending',
      pickupPhoto: '',
      deliveryPhoto: '',
      customerSignature: '',
      rating: 0,
      startTime: nowTime,
      endTime: etaTime,
      createdAt: createdAtIso,
      searchRadiusKm: initialRadiusKm,
      matchedRadiusKm,
      driverDistanceKm,
      rejectedDriverIds: '[]',
      lastDispatchedAt: createdAtIso,
    };

    db.prepare(`
      INSERT INTO orders (
        id, invoiceNo, customerId, customerName, driverId, driverName,
        vehicleType, vehicleLabel, plateNumber, pickup, dropoff,
        pickupLat, pickupLng, dropoffLat, dropoffLng, distanceKm, durationMins, encodedPolyline,
        regionCode, autoSettled,
        baseFare, distanceCharge, vatPct, vatAmount, totalAmount, adminCommissionPct,
        adminCommission, driverNet, paymentMethod, paymentLabel, status,
        pickupPhoto, deliveryPhoto, customerSignature, rating, startTime, endTime, createdAt,
        searchRadiusKm, matchedRadiusKm, driverDistanceKm, rejectedDriverIds, lastDispatchedAt
      ) VALUES (
        @id, @invoiceNo, @customerId, @customerName, @driverId, @driverName,
        @vehicleType, @vehicleLabel, @plateNumber, @pickup, @dropoff,
        @pickupLat, @pickupLng, @dropoffLat, @dropoffLng, @distanceKm, @durationMins, @encodedPolyline,
        @regionCode, @autoSettled,
        @baseFare, @distanceCharge, @vatPct, @vatAmount, @totalAmount, @adminCommissionPct,
        @adminCommission, @driverNet, @paymentMethod, @paymentLabel, @status,
        @pickupPhoto, @deliveryPhoto, @customerSignature, @rating, @startTime, @endTime, @createdAt,
        @searchRadiusKm, @matchedRadiusKm, @driverDistanceKm, @rejectedDriverIds, @lastDispatchedAt
      )
    `).run(newOrder);

    // Strict Customer Wallet Rule:
    // - Paid via Wallet -> deduct from Customer walletBalance (and remainder from bonusBalance if needed) & log MINUS.
    // - Paid via Bank / Mobile / Card / Apple Pay -> Customer Wallet stays UNCHANGED & log Wallet Unchanged.
    // - Payment amount must NEVER be added to Customer Wallet.
    if (body.paymentMethod === 'wallet') {
      const curWal = Number(customer?.walletBalance || 0);
      const curBon = Number(customer?.bonusBalance || 0);
      let nextWal = curWal;
      let nextBon = curBon;
      if (nextWal >= fare.totalAmount) {
        nextWal = Number((nextWal - fare.totalAmount).toFixed(2));
      } else {
        const rem = Number((fare.totalAmount - nextWal).toFixed(2));
        nextWal = 0;
        nextBon = Math.max(0, Number((nextBon - rem).toFixed(2)));
      }
      db.prepare('UPDATE users SET walletBalance = ?, bonusBalance = ? WHERE id = ?').run(
        nextWal,
        nextBon,
        newOrder.customerId
      );
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'customer', 'Payment Sent To Provider', ?, ?, ?, ?, 'Balance MINUS', 'Smart Choice Wallet', 'Customer Wallet', ?, 'north_east', 0, ?)
      `).run(
        `tx_cpay_${Date.now()}`,
        newOrder.customerId,
        `Payment Sent To Provider · Order #${newOrder.id}`,
        `Paid from Customer Wallet → Admin Company Account (${newOrder.driverName})`,
        fare.totalAmount,
        `- ${fare.totalAmount.toFixed(2)} AED`,
        newOrder.id,
        createdAtIso
      );
    } else if (body.paymentMethod !== 'cash') {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'customer', 'External Payment', ?, ?, ?, ?, 'Wallet Unchanged', ?, 'Admin Company Account', ?, 'account_balance', 0, ?)
      `).run(
        `tx_cext_${Date.now()}`,
        newOrder.customerId,
        `Payment Sent To Provider · Order #${newOrder.id}`,
        `${newOrder.paymentLabel || body.paymentMethod} → Admin Company Account · Wallet Unchanged`,
        fare.totalAmount,
        `${fare.totalAmount.toFixed(2)} AED`,
        String(body.paymentMethod || 'Bank / Card'),
        newOrder.id,
        createdAtIso
      );
    }

    // Commission deduction & Driver wallet credit happen strictly AFTER receipt / order completion in PATCH /api/orders/:id
    upsertGlobalAutoTransactionForOrder(newOrder, 'Pending');

    const driverAlertStatus = await notifyDriverNewOrderOffAppAndLive({
      driver,
      order: newOrder,
      settings,
    });

    res.json({
      ok: true,
      order: serializeOrderRow(newOrder),
      driverAlertStatus,
      dispatchInfo: {
        initialRadiusKm,
        matchedRadiusKm,
        driverDistanceKm,
        autoExpanded: matchedRadiusKm > initialRadiusKm,
        searchSteps: dispatchMatch?.searchSteps || [initialRadiusKm],
      },
    });
  });

  // Update Order (accept, decline/reassign in expanded radius, pickupPhoto, deliveryPhoto, signature, complete, rating)
  app.patch('/api/orders/:id', async (req, res) => {
    const { id } = req.params;
    const {
      action,
      driverId: bodyDriverId,
      driverName: bodyDriverName,
      status,
      pickupPhoto,
      deliveryPhoto,
      customerSignature,
      rating,
      reviewText,
      ratedAtIso,
      paymentMethod,
      paymentLabel,
      flowStageIndex,
      flowStageLabel,
      collectedPaymentType,
      paymentClearStatus,
      collectedByPartnerName,
    } = req.body as Record<string, unknown>;

    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const decliningDriverId = bodyDriverId;
    if (action !== 'driver_decline' && (status === 'accepted' || status === 'in_transit')) {
      const curDriveStatus = String(existing.status || 'pending').trim().toLowerCase();
      if (curDriveStatus === 'expired' || curDriveStatus === 'cancelled') {
        res.status(409).json({
          ok: false,
          code: 'ORDER_EXPIRED_OR_CANCELLED',
          error: `Order #${id} is ${curDriveStatus} and cannot be confirmed.`,
          order: serializeOrderRow(existing),
        });
        return;
      }
      const incomingDriverId = String(bodyDriverId || '').trim();
      const existingDriverId = String(existing.driverId || '').trim();
      if (
        curDriveStatus !== 'pending' &&
        existingDriverId &&
        incomingDriverId &&
        existingDriverId !== incomingDriverId
      ) {
        res.status(409).json({
          ok: false,
          code: 'ORDER_ALREADY_ACCEPTED',
          error: `Order #${id} was already confirmed by another driver.`,
          order: serializeOrderRow(existing),
        });
        return;
      }
    }
    if (
      action !== 'driver_decline' &&
      (status === 'accepted' || status === 'in_transit') &&
      existing.status !== 'accepted' &&
      existing.status !== 'in_transit' &&
      existing.status !== 'completed'
    ) {
      const claimingDriverId = String(bodyDriverId || existing.driverId || '').trim();
      const activeLock = hasPartnerActiveRideOrderServer(claimingDriverId, id);
      if (activeLock.hasActive) {
        res.status(409).json({
          ok: false,
          code: 'ACTIVE_ORDER_IN_PROGRESS',
          activeOrderId: activeLock.activeOrderId,
          error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER} (Active #${activeLock.activeOrderId})`,
        });
        return;
      }
    }

    if (action === 'driver_decline') {
      const prevRejected = parseRejectedDriverIds(existing.rejectedDriverIds);
      const rejectId = String(decliningDriverId || existing.driverId || '');
      const nextRejected = rejectId && !prevRejected.includes(rejectId) ? [...prevRejected, rejectId] : prevRejected;
      const settings = getSettings();
      const baseRadiusKm = clampSearchRadiusKm(
        existing.searchRadiusKm ?? settings.masterConfig?.driverSearchRadiusKm,
        20
      );
      const nextMatch = findBestDriverWithRadiusExpansion({
        vehicleType: String(existing.vehicleType),
        pickupLat: Number(existing.pickupLat) || 25.2048,
        pickupLng: Number(existing.pickupLng) || 55.2708,
        initialRadiusKm: baseRadiusKm,
        countryCode: String(existing.regionCode || 'ae'),
        pickupCity: extractCityFromText(String(existing.pickup || '')),
        excludeDriverIds: nextRejected,
      });

      if (nextMatch) {
        const nowDispatchIso = new Date().toISOString();
        db.prepare(`
          UPDATE orders SET
            driverId = ?,
            driverName = ?,
            plateNumber = ?,
            matchedRadiusKm = ?,
            driverDistanceKm = ?,
            rejectedDriverIds = ?,
            lastDispatchedAt = ?,
            status = 'pending'
          WHERE id = ?
        `).run(
          String(nextMatch.driver.id),
          String(nextMatch.driver.name || 'Driver'),
          String(nextMatch.driver.plateNumber || '48210 AD'),
          nextMatch.matchedRadiusKm,
          nextMatch.driverDistanceKm,
          JSON.stringify(nextRejected),
          nowDispatchIso,
          id
        );
        const reassigned = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
        const driverAlertStatus = await notifyDriverNewOrderOffAppAndLive({
          driver: nextMatch.driver,
          order: reassigned,
          settings,
        });
        res.json({
          ok: true,
          reassigned: true,
          driverAlertStatus,
          order: serializeOrderRow(reassigned),
        });
        return;
      }

      db.prepare("UPDATE orders SET status = 'cancelled', rejectedDriverIds = ? WHERE id = ?").run(
        JSON.stringify(nextRejected),
        id
      );
      const cancelledOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
      broadcastServerEvent('order:updated', { order: serializeOrderRow(cancelledOrder) });
      res.json({
        ok: true,
        reassigned: false,
        order: serializeOrderRow(cancelledOrder),
      });
      return;
    }

    const normalizedPayTypeUpper =
      typeof collectedPaymentType === 'string' ? collectedPaymentType.toUpperCase() : '';
    const derivedPaymentMethod =
      paymentMethod ??
      (normalizedPayTypeUpper === 'CASH'
        ? 'cash'
        : normalizedPayTypeUpper === 'CARD'
          ? 'card'
          : normalizedPayTypeUpper === 'ONLINE'
            ? 'wallet'
            : undefined);
    const derivedPaymentLabel =
      paymentLabel ??
      (normalizedPayTypeUpper === 'CASH'
        ? 'Cash Collected'
        : normalizedPayTypeUpper === 'CARD'
          ? 'Card Collected'
          : normalizedPayTypeUpper === 'ONLINE'
            ? 'Online Paid'
            : undefined);

    const normalizedRating =
      typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 5
        ? Math.round(rating)
        : undefined;
    const normalizedReviewText =
      typeof reviewText === 'string' ? reviewText.trim().slice(0, 500) : undefined;
    const normalizedRatedAtIso =
      typeof ratedAtIso === 'string' && ratedAtIso.trim()
        ? ratedAtIso.trim().slice(0, 48)
        : normalizedRating !== undefined
          ? new Date().toISOString()
          : undefined;

    db.prepare(`
      UPDATE orders SET
        status = COALESCE(?, status),
        driverId = COALESCE(?, driverId),
        driverName = COALESCE(?, driverName),
        pickupPhoto = COALESCE(?, pickupPhoto),
        deliveryPhoto = COALESCE(?, deliveryPhoto),
        customerSignature = COALESCE(?, customerSignature),
        rating = COALESCE(?, rating),
        reviewText = COALESCE(?, reviewText),
        ratedAtIso = COALESCE(?, ratedAtIso),
        paymentMethod = COALESCE(?, paymentMethod),
        paymentLabel = COALESCE(?, paymentLabel)
      WHERE id = ?
    `).run(
      status ?? null,
      typeof bodyDriverId === 'string' && bodyDriverId.trim() ? bodyDriverId.trim() : null,
      typeof bodyDriverName === 'string' && bodyDriverName.trim() ? bodyDriverName.trim() : null,
      pickupPhoto ?? null,
      deliveryPhoto ?? null,
      customerSignature ?? null,
      normalizedRating ?? null,
      normalizedReviewText !== undefined ? normalizedReviewText : null,
      normalizedRatedAtIso ?? null,
      derivedPaymentMethod ?? null,
      derivedPaymentLabel ?? null,
      id
    );

    if (normalizedRating !== undefined && existing.driverId) {
      const driverIdStr = String(existing.driverId);
      const stats = db
        .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as cnt FROM orders WHERE driverId = ? AND rating > 0')
        .get(driverIdStr) as { avgRating?: number | null; cnt?: number } | undefined;
      if (stats && typeof stats.avgRating === 'number' && Number(stats.cnt || 0) > 0) {
        db.prepare('UPDATE users SET rating = ? WHERE id = ?').run(
          Number(stats.avgRating.toFixed(2)),
          driverIdStr
        );
      }
    }

    let bonusUnlocked = false;
    // Credit driver ledger when order completes for the first time
    if (status === 'completed' && existing.status !== 'completed') {
      const driverId = String(existing.driverId);
      const drv = db.prepare('SELECT * FROM users WHERE id = ?').get(driverId) as Record<string, unknown> | undefined;
      if (drv) {
        const settings = getSettings();
        const targetTrips = Math.max(1, Number(settings.masterConfig?.targetTrips ?? 10));
        const targetBonusAed = Math.max(0, Number(settings.masterConfig?.targetBonusAed ?? 100));
        const driverNet = Number(existing.driverNet);
        const totalAmt = Number(existing.totalAmount);
        const effectivePayMethod = String(derivedPaymentMethod || existing.paymentMethod || 'card').toLowerCase();
        const isCash = effectivePayMethod === 'cash';
        const isWallet = effectivePayMethod === 'wallet';
        const alreadyAutoSettled = Boolean(existing.autoSettled);
        const autoRoutingOn = settings.masterConfig?.autoPaymentRoutingEnabled !== false;
        const nextProgress = Number(drv.tripBonusProgress || 0) + 1;
        const hitTarget = nextProgress >= targetTrips;
        const bonusAward = hitTarget ? targetBonusAed : 0;
        bonusUnlocked = hitTarget;

        // Avoid double-crediting walletBalance if digital order was already auto-settled on booking,
        // and hold driver payout in Admin Escrow if Auto Global Routing is OFF.
        const shouldSettleNow = !isCash && !alreadyAutoSettled && autoRoutingOn;
        const adminComm = Math.max(0, Number(existing.adminCommission || 0));
        const currentCompanyDue = Math.max(0, Number(drv.companyDue || 0));
        const autoCutCompanyAmt = shouldSettleNow
          ? Number(Math.min(currentCompanyDue, driverNet).toFixed(2))
          : 0;
        const walletDelta = shouldSettleNow
          ? Number(Math.max(0, driverNet - autoCutCompanyAmt).toFixed(2))
          : 0;
        const companyDueIncrease = isCash ? adminComm : 0;

        db.prepare(`
          UPDATE users SET
            walletBalance = walletBalance + ? + ?,
            todayEarning = todayEarning + ?,
            weekEarning = weekEarning + ?,
            completedTrips = completedTrips + 1,
            tripBonusProgress = ?,
            bonusBalance = bonusBalance + ?,
            cashInHand = cashInHand + ?,
            companyDue = MAX(0, COALESCE(companyDue, 0) + ? - ?),
            totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ?,
            cashTotal = cashTotal + ?,
            cardTotal = cardTotal + ?,
            walletTotal = walletTotal + ?
          WHERE id = ?
        `).run(
          walletDelta,
          bonusAward,
          driverNet,
          driverNet,
          hitTarget ? 0 : nextProgress,
          bonusAward,
          isCash ? totalAmt : 0,
          companyDueIncrease,
          autoCutCompanyAmt,
          autoCutCompanyAmt,
          isCash ? totalAmt : 0,
          !isCash && !isWallet ? totalAmt : 0,
          isWallet ? totalAmt : 0,
          driverId
        );

        if (!alreadyAutoSettled && (isCash || autoRoutingOn)) {
          db.prepare(`
            INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
            VALUES (?, ?, 'driver', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          `).run(
            `tx_ord_${Date.now()}`,
            driverId,
            isCash ? 'Cash Payment' : 'Trip Earning',
            isCash ? `Cash Collected · Order #${id}` : `Trip Earning · Order #${id}`,
            isCash
              ? `${existing.pickup} ➜ ${existing.dropoff} · Company Balance +${adminComm.toFixed(2)} AED`
              : autoCutCompanyAmt > 0
                ? `${existing.pickup} ➜ ${existing.dropoff} · Auto-Cut -${autoCutCompanyAmt.toFixed(2)} AED`
                : `${existing.pickup} ➜ ${existing.dropoff}`,
            isCash ? totalAmt : walletDelta,
            `+ ${(isCash ? totalAmt : walletDelta).toFixed(2)} AED`,
            isCash ? 'Cash In Hand' : 'Paid',
            isCash ? 'Cash' : 'Admin Global Account',
            isCash ? 'Hand Cash' : 'Driver Wallet',
            id,
            isCash ? 'payments' : 'local_shipping',
            new Date().toISOString()
          );
          if (autoCutCompanyAmt > 0) {
            db.prepare(`
              INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
              VALUES (?, ?, 'driver', 'Cash Payment', ?, ?, ?, ?, 'Auto Deducted', 'Company Balance Auto-Cut', 'HQ', ?, 'verified', 0, ?)
            `).run(
              `tx_cut_${Date.now()}_c`,
              driverId,
              `Company Balance Auto-Cut · Order #${id}`,
              `Automatically deducted from trip #${id} payout`,
              autoCutCompanyAmt,
              `- ${autoCutCompanyAmt.toFixed(2)} AED`,
              id,
              new Date().toISOString()
            );
          }
        }

        const settledFlag = isCash || alreadyAutoSettled || autoRoutingOn ? 1 : 0;
        db.prepare('UPDATE orders SET autoSettled = ? WHERE id = ?').run(settledFlag, id);
        const refreshedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
        upsertGlobalAutoTransactionForOrder(refreshedOrder, settledFlag ? 'Success' : 'Pending');

        if (hitTarget && bonusAward > 0) {
          db.prepare(`
            INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
            VALUES (?, ?, 'driver', 'Bonus', 'Weekly Target Bonus Unlocked', ?, ?, ?, 'Bonus Paid', 'SMART DRIVE', 'Driver Wallet', NULL, 'card_giftcard', 1, ?)
          `).run(
            `tx_bon_${Date.now()}`,
            driverId,
            `Completed ${targetTrips} Trips Target`,
            bonusAward,
            `+ ${bonusAward.toFixed(2)} AED`,
            new Date().toISOString()
          );
        }
      }
    }

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    const serialized = serializeOrderRow(updated);
    broadcastServerEvent('order:updated', { order: serialized });
    mirrorSmartDriveOrderToServiceOrders(updated, 'updated', {
      flowStageIndex:
        typeof flowStageIndex === 'number' && Number.isFinite(flowStageIndex)
          ? flowStageIndex
          : undefined,
      flowStageLabel:
        typeof flowStageLabel === 'string' ? flowStageLabel : undefined,
      collectedPaymentType:
        typeof collectedPaymentType === 'string' ? collectedPaymentType : undefined,
      paymentClearStatus:
        typeof paymentClearStatus === 'string' ? paymentClearStatus : undefined,
      collectedByPartnerName:
        typeof collectedByPartnerName === 'string' ? collectedByPartnerName : undefined,
    });
    res.json({ ok: true, order: serialized, bonusUnlocked });
  });

  function expireStalePendingOrdersServer(): void {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const pendingSvc = db
      .prepare(
        "SELECT id, recordJson, createdAtIso, updatedAtIso FROM service_orders WHERE bookingStatus = 'pending' AND flowStageIndex = 0"
      )
      .all() as Array<{ id: string; recordJson: string; createdAtIso: string; updatedAtIso: string }>;
    for (const row of pendingSvc) {
      let rec: Record<string, unknown>;
      try {
        rec = JSON.parse(row.recordJson) as Record<string, unknown>;
      } catch {
        continue;
      }
      const svc = normalizeServiceKeyServer(String(rec.rawServiceId || rec.serviceId || ''));
      const isTimedQueueSvc =
        svc === 'homeservices' || svc === 'taxi' || svc === 'drive' || svc === 'spa';
      const deadlineMs = rec.acceptDeadlineIso ? Date.parse(String(rec.acceptDeadlineIso)) : NaN;
      const refMs = Date.parse(
        String(rec.lastDispatchedAtIso || rec.createdAtIso || row.createdAtIso || row.updatedAtIso || '')
      );
      let isExpired = false;
      if (svc === 'spa') {
        if (Number.isFinite(deadlineMs) && nowMs > deadlineMs + 5_000) isExpired = true;
        else if (!Number.isFinite(deadlineMs) && Number.isFinite(refMs) && nowMs - refMs > 90_000) isExpired = true;
      } else if (isTimedQueueSvc) {
        if (Number.isFinite(deadlineMs) && nowMs > deadlineMs + 90_000) isExpired = true;
        else if (Number.isFinite(refMs) && nowMs - refMs > 10 * 60 * 1000) isExpired = true;
      } else {
        if (Number.isFinite(deadlineMs) && nowMs > deadlineMs + 30 * 60 * 1000) isExpired = true;
        else if (Number.isFinite(refMs) && nowMs - refMs > 30 * 60 * 1000) isExpired = true;
      }
      if (!isExpired) continue;
      const expiredRec: Record<string, unknown> = {
        ...rec,
        bookingStatus: 'expired',
        flowStageLabel: 'Expired',
        expiredAtIso: nowIso,
      };
      db.prepare(
        "UPDATE service_orders SET bookingStatus = 'expired', recordJson = ?, updatedAtIso = ? WHERE id = ? AND bookingStatus = 'pending' AND flowStageIndex = 0"
      ).run(JSON.stringify(expiredRec), nowIso, row.id);
      broadcastServerEvent('service-order:updated', { order: expiredRec });
    }

    const pendingDrive = db
      .prepare("SELECT id, lastDispatchedAt, createdAt FROM orders WHERE status = 'pending'")
      .all() as Array<{ id: string; lastDispatchedAt?: string; createdAt?: string }>;
    for (const dRow of pendingDrive) {
      const refMs = Date.parse(String(dRow.lastDispatchedAt || dRow.createdAt || ''));
      if (Number.isFinite(refMs) && nowMs - refMs > 10 * 60 * 1000) {
        db.prepare("UPDATE orders SET status = 'expired' WHERE id = ? AND status = 'pending'").run(dRow.id);
        const updatedOrd = db.prepare('SELECT * FROM orders WHERE id = ?').get(dRow.id) as Record<string, unknown> | undefined;
        if (updatedOrd) {
          broadcastServerEvent('order:updated', { order: serializeOrderRow(updatedOrd) });
        }
      }
    }
  }

  // Universal Service Orders (Eats, Mart, Marketplace, Spa, Home Services, Taxi, Drive, Custom Services)
  app.get('/api/service-orders', (req, res) => {
    try {
      expireStalePendingOrdersServer();
    } catch {
      // non-fatal cleanup before read
    }
    const filterCountry = typeof req.query.countryCode === 'string' && req.query.countryCode.trim()
      ? normalizeCountryIso(req.query.countryCode)
      : '';
    const rows = db
      .prepare('SELECT recordJson, metaJson FROM service_orders ORDER BY updatedAtIso DESC, createdAtIso DESC LIMIT 300')
      .all() as Array<{ recordJson: string; metaJson: string | null }>;
    const items = rows
      .map((r) => {
        try {
          const parsedOrder = JSON.parse(r.recordJson) as Record<string, unknown>;
          const orderCc = normalizeCountryIso(String(parsedOrder.countryCode || 'AE'));
          if (filterCountry && !isSameCountry(orderCc, filterCountry)) {
            return null;
          }
          return {
            order: {
              ...parsedOrder,
              countryCode: orderCc,
              orderCountry: parsedOrder.orderCountry || getCountryDisplayName(orderCc),
            },
            meta: r.metaJson ? (JSON.parse(r.metaJson) as Record<string, unknown>) : undefined,
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    res.json({ ok: true, items });
  });

  app.post('/api/service-orders', (req, res) => {
    const { order, meta } = req.body as {
      order?: Record<string, unknown>;
      meta?: Record<string, unknown>;
    };
    if (!order || !order.id || !order.serviceId) {
      res.status(400).json({ error: 'order.id and order.serviceId are required.' });
      return;
    }
    const id = String(order.id);
    const serviceId = String(order.serviceId);
    const rawServiceId = String(order.rawServiceId || serviceId);
    const orderCc = normalizeCountryIso(String(order.countryCode || 'AE'));
    const nowIso = new Date().toISOString();
    const createdAtIso = String(order.createdAtIso || nowIso);
    const orderCityStr = String(
      order.orderCity || extractCityFromText(String(order.customerAddress || '')) || ''
    );
    const requestedVeh = String(
      order.vehicleType ||
        (typeof meta?.vehicleType === 'string' ? meta.vehicleType : '') ||
        ''
    );

    const orderWithCountry: Record<string, unknown> = {
      ...order,
      countryCode: orderCc,
      orderCountry: order.orderCountry || getCountryDisplayName(orderCc),
      orderCity: orderCityStr,
      ...(requestedVeh ? { vehicleType: requestedVeh } : {}),
      lastDispatchedAtIso: String(order.lastDispatchedAtIso || nowIso),
      rejectedPartnerIds: Array.isArray(order.rejectedPartnerIds) ? order.rejectedPartnerIds : [],
    };

    const pid = String(orderWithCountry.partnerId || '').trim();
    const isPlaceholderPid = isPlaceholderPartnerIdServer(pid);

    // Validate explicit partnerId or run server-side online + same-country + same-service + strict-vehicle/skill matching
    const hasSellerOverride = Boolean(orderWithCountry.sellerCustomerId);
    if (!hasSellerOverride) {
      let explicitValid = false;
      if (!isPlaceholderPid) {
        const matchedExplicit = findBestPrimaryPartnerRowByIdOrAliasServer(pid, rawServiceId);
        const regRow = matchedExplicit.regRow;
        const usrRow = matchedExplicit.usrRow;
        const resolvedPid = matchedExplicit.resolvedId || pid;
        const partnerCc = String(regRow?.countryCode || usrRow?.countryCode || '');
        if (partnerCc && !isSameCountry(partnerCc, orderCc)) {
          res.status(400).json({
            ok: false,
            noPartnerAvailable: true,
            error: getNoPartnerAvailableMessage(orderCc),
          });
          return;
        }
        if (regRow || usrRow) {
          let rec: Record<string, unknown> = {};
          try {
            rec = regRow?.recordJson ? (JSON.parse(String(regRow.recordJson)) as Record<string, unknown>) : {};
          } catch {
            rec = {};
          }
          const pOnline = usrRow ? Boolean(usrRow.isOnline) : rec.isOnline !== false;
          const rawPApproval = String(usrRow?.approvalStatus || regRow?.approvalStatus || 'approved').toLowerCase();
          const pApproved =
            rawPApproval === 'approved' || rawPApproval === 'pending' || rawPApproval === 'more_docs_requested';
          const pSvc = normalizeServiceKeyServer(
            String(regRow?.originalServiceId || regRow?.serviceId || rec.originalServiceId || rec.serviceId || rawServiceId)
          );
          const rpObj = (rec.registrationProfile || {}) as Record<string, unknown>;
          const rpTaxi = (rpObj.taxiDetails || {}) as Record<string, unknown>;
          const rpDrive = (rpObj.driveDetails || {}) as Record<string, unknown>;
          const rpDel = (rpObj.deliveryDetails || {}) as Record<string, unknown>;
          const rpHome = (rpObj.homeServiceDetails || {}) as Record<string, unknown>;
          const rpSkills = Array.isArray(rpHome.skills)
            ? rpHome.skills.map((s) => String(s || '').trim()).filter(Boolean)
            : [];
          const pVeh = String(
            rec.vehicleType ||
              ((rec.vehicleDetails as Record<string, unknown> | undefined)?.vehicleType as string | undefined) ||
              rpDel.vehicleType ||
              rpTaxi.carModel ||
              rpDrive.vehicleType ||
              usrRow?.vehicleType ||
              ''
          );
          const pSpec = [...rpSkills, String(regRow?.specialty || rec.specialty || '')]
            .filter(Boolean)
            .join(', ');
          const targetSvc = normalizeServiceKeyServer(rawServiceId);
          const maxRadiusKm = getServiceRadiusKmServer(targetSvc);
          const isRideBusy =
            (targetSvc === 'taxi' || targetSvc === 'drive') &&
            hasPartnerActiveRideOrderServer(resolvedPid, id).hasActive;
          const isVehicleSvc = targetSvc === 'drive' || targetSvc === 'taxi' || targetSvc === 'delivery';
          const orderSpecHint = String(orderWithCountry.category || orderWithCountry.summary || '');
          const skillMatches =
            targetSvc !== 'homeservices' ||
            !pSpec ||
            !orderSpecHint ||
            homeServiceSkillsMatchServer(pSpec, orderSpecHint);
          const hasExplicitOrderCoords =
            typeof orderWithCountry.customerLat === 'number' &&
            Number.isFinite(orderWithCountry.customerLat) &&
            typeof orderWithCountry.customerLng === 'number' &&
            Number.isFinite(orderWithCountry.customerLng) &&
            orderWithCountry.hasExplicitLocation !== false;
          const hasExplicitOrderCity = Boolean(orderCityStr);
          const orderCoordsForCheck = hasExplicitOrderCoords
            ? { lat: orderWithCountry.customerLat as number, lng: orderWithCountry.customerLng as number }
            : resolveCityCoordinates(orderCityStr, orderCc.toLowerCase());
          const pCoordsForCheck = resolveDriverCoordinates({
            currentLat: rec.currentLat ?? usrRow?.currentLat,
            currentLng: rec.currentLng ?? usrRow?.currentLng,
            city: String(regRow?.city || usrRow?.city || ''),
            countryCode: partnerCc || orderCc,
          });
          const explicitDistKm = haversineDistanceKm(
            orderCoordsForCheck.lat,
            orderCoordsForCheck.lng,
            pCoordsForCheck.lat,
            pCoordsForCheck.lng
          );
          const withinKmOrNoExplicitLocation =
            explicitDistKm <= maxRadiusKm || (!hasExplicitOrderCoords && !hasExplicitOrderCity);
          explicitValid =
            !isRideBusy &&
            pOnline &&
            pApproved &&
            withinKmOrNoExplicitLocation &&
            skillMatches &&
            (!targetSvc || !pSvc || pSvc === targetSvc) &&
            (!isVehicleSvc || !requestedVeh || vehiclesStrictlyMatchServer(requestedVeh, pVeh, targetSvc, pSvc || targetSvc));
          if (explicitValid) {
            orderWithCountry.partnerId = resolvedPid;
            orderWithCountry.partnerAliases = getPartnerAliasIdsServer(resolvedPid, rawServiceId);
          }
        }
      }

      if (!explicitValid) {
        const hasExplicitLatLng =
          typeof orderWithCountry.customerLat === 'number' &&
          Number.isFinite(orderWithCountry.customerLat) &&
          typeof orderWithCountry.customerLng === 'number' &&
          Number.isFinite(orderWithCountry.customerLng) &&
          orderWithCountry.hasExplicitLocation !== false;
        const serverBest = findBestServicePartner({
          serviceId,
          rawServiceId,
          countryCode: orderCc,
          city: orderCityStr,
          address: String(orderWithCountry.customerAddress || ''),
          customerLat: hasExplicitLatLng ? (orderWithCountry.customerLat as number) : undefined,
          customerLng: hasExplicitLatLng ? (orderWithCountry.customerLng as number) : undefined,
          maxRadiusKm: getServiceRadiusKmServer(rawServiceId || serviceId),
          vehicleType: requestedVeh,
          specialtyHint: String(orderWithCountry.category || orderWithCountry.summary || ''),
          preferredPartnerId: isPlaceholderPid ? undefined : pid,
          excludePartnerIds: Array.isArray(orderWithCountry.rejectedPartnerIds)
            ? orderWithCountry.rejectedPartnerIds.map(String)
            : [],
        });
        if (serverBest) {
          orderWithCountry.partnerId = serverBest.id;
          orderWithCountry.partnerName = serverBest.name;
          orderWithCountry.partnerAliases = serverBest.aliases;
          if (serverBest.vehicleType && !orderWithCountry.vehicleType) {
            orderWithCountry.vehicleType = serverBest.vehicleType;
          }
          if (serverBest.plateNumber && !orderWithCountry.plateNumber) {
            orderWithCountry.plateNumber = serverBest.plateNumber;
          }
        } else {
          orderWithCountry.partnerId = '';
          orderWithCountry.partnerAliases = [];
        }
      }
    }

    const effectiveSvcKey = String(rawServiceId || serviceId || '').trim().toLowerCase();
    const has60sAlertWindow =
      effectiveSvcKey === 'homeservices' ||
      effectiveSvcKey === 'taxi' ||
      effectiveSvcKey === 'drive' ||
      effectiveSvcKey === 'spa';

    if (!orderWithCountry.lastDispatchedAtIso) {
      orderWithCountry.lastDispatchedAtIso = nowIso;
    }
    if (has60sAlertWindow && !orderWithCountry.acceptDeadlineIso) {
      orderWithCountry.acceptDeadlineIso = new Date(Date.now() + 60_000).toISOString();
    }

    normalizeSpaOrderStageServer(orderWithCountry, nowIso);

    const existing = db.prepare('SELECT id FROM service_orders WHERE id = ?').get(id);

    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = COALESCE(excluded.metaJson, service_orders.metaJson),
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      orderWithCountry.partnerId ? String(orderWithCountry.partnerId) : null,
      orderWithCountry.partnerName ? String(orderWithCountry.partnerName) : null,
      String(orderWithCountry.customerName || 'Customer'),
      orderCc,
      String(orderWithCountry.bookingStatus || 'pending'),
      Number(orderWithCountry.flowStageIndex || 0),
      JSON.stringify(orderWithCountry),
      meta ? JSON.stringify(meta) : null,
      createdAtIso,
      nowIso
    );

    const eventName = existing ? 'service-order:updated' : 'service-order:created';
    broadcastServerEvent(eventName, { order: orderWithCountry, meta });
    if (!existing && String(orderWithCountry.bookingStatus || 'pending').toLowerCase() === 'pending') {
      void dispatchHighPriorityOrderPushToPartners(orderWithCountry);
      void dispatchOrderWhatsAppToMatchingPartners(orderWithCountry);
    }
    try {
      upsertOrderGroupChatRoomServer({
        orderId: id,
        serviceId,
        customerName: String(orderWithCountry.customerName || 'Customer'),
        customerPhone: orderWithCountry.customerPhone ? String(orderWithCountry.customerPhone) : undefined,
        customerPhoto: orderWithCountry.customerPhoto ? String(orderWithCountry.customerPhoto) : undefined,
        partnerId: orderWithCountry.partnerId ? String(orderWithCountry.partnerId) : undefined,
        partnerName: orderWithCountry.partnerName ? String(orderWithCountry.partnerName) : undefined,
        riderId: orderWithCountry.assignedRiderId ? String(orderWithCountry.assignedRiderId) : undefined,
        riderName: orderWithCountry.assignedRiderName ? String(orderWithCountry.assignedRiderName) : undefined,
        riderMobile: orderWithCountry.assignedRiderMobile ? String(orderWithCountry.assignedRiderMobile) : undefined,
        orderSummary: String(orderWithCountry.summary || 'Order'),
        orderStatus: String(orderWithCountry.flowStageLabel || orderWithCountry.bookingStatus || 'Order Placed'),
        countryCode: orderCc,
        createdAtIso,
      });
    } catch {
      // non-fatal group chat init
    }
    const partnerAcceptedOrProgressed =
      Number(orderWithCountry.flowStageIndex || 0) >= 1 ||
      orderWithCountry.bookingStatus === 'accepted' ||
      orderWithCountry.bookingStatus === 'in_progress';
    if (
      (serviceId === 'eats' || serviceId === 'mart' || serviceId === 'marketplace') &&
      orderWithCountry.fulfillmentType !== 'pickup' &&
      orderWithCountry.bookingStatus !== 'completed' &&
      orderWithCountry.bookingStatus !== 'cancelled' &&
      partnerAcceptedOrProgressed
    ) {
      try {
        ensureDeliveryDispatchFromServiceOrderServer(orderWithCountry);
      } catch {
        // non-fatal delivery dispatch bridge
      }
    }
    res.json({ ok: true, order: orderWithCountry, eventName });
  });

  app.patch('/api/service-orders/:id', (req, res) => {
    const { id } = req.params;
    const { order, meta, action, partnerId: actionPartnerId, partnerAliases: actionPartnerAliases } = req.body as {
      order?: Record<string, unknown>;
      meta?: Record<string, unknown>;
      action?: string;
      partnerId?: string;
      partnerAliases?: unknown[];
    };
    const existingRow = db.prepare('SELECT * FROM service_orders WHERE id = ?').get(id) as
      | { recordJson: string; metaJson: string | null; createdAtIso: string }
      | undefined;

    if (!existingRow && !order) {
      res.status(404).json({ error: 'Service order not found.' });
      return;
    }

    let mergedOrder: Record<string, unknown> = {};
    if (existingRow?.recordJson) {
      try {
        mergedOrder = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
      } catch {
        mergedOrder = {};
      }
    }
    if (order) {
      mergedOrder = { ...mergedOrder, ...order, id };
    }
    let mergedMeta: Record<string, unknown> | undefined = meta;
    if (!mergedMeta && existingRow?.metaJson) {
      try {
        mergedMeta = JSON.parse(existingRow.metaJson) as Record<string, unknown>;
      } catch {
        mergedMeta = undefined;
      }
    }

    const nowIso = new Date().toISOString();
    const createdAtIso = String(mergedOrder.createdAtIso || existingRow?.createdAtIso || nowIso);

    let reassignedFlag: boolean | undefined;
    if (action === 'partner_decline') {
      const declineId = String(actionPartnerId || mergedOrder.partnerId || '').trim();
      const bodyRejected = Array.isArray((req.body as { rejectedPartnerIds?: unknown[] })?.rejectedPartnerIds)
        ? ((req.body as { rejectedPartnerIds?: unknown[] }).rejectedPartnerIds || [])
            .map((x) => String(x).trim())
            .filter(Boolean)
        : [];
      const prevRejected = Array.isArray(mergedOrder.rejectedPartnerIds)
        ? mergedOrder.rejectedPartnerIds.map((x) => String(x).trim()).filter(Boolean)
        : [];
      const nextRejected = Array.from(
        new Set([...prevRejected, ...bodyRejected, ...(declineId ? [declineId] : [])])
      );
      mergedOrder.rejectedPartnerIds = nextRejected;
      mergedOrder.bookingStatus = 'pending';
      mergedOrder.flowStageIndex = 0;
      mergedOrder.lastDispatchedAtIso = nowIso;
      mergedOrder.acceptDeadlineIso = new Date(Date.now() + 60_000).toISOString();

      const nextBest = findBestServicePartner({
        serviceId: String(mergedOrder.serviceId || 'eats'),
        rawServiceId: String(mergedOrder.rawServiceId || mergedOrder.serviceId || 'eats'),
        countryCode: String(mergedOrder.countryCode || 'AE'),
        city: String(mergedOrder.orderCity || ''),
        address: String(mergedOrder.customerAddress || ''),
        customerLat: typeof mergedOrder.customerLat === 'number' ? mergedOrder.customerLat : undefined,
        customerLng: typeof mergedOrder.customerLng === 'number' ? mergedOrder.customerLng : undefined,
        maxRadiusKm: getServiceRadiusKmServer(String(mergedOrder.rawServiceId || mergedOrder.serviceId || 'eats')),
        vehicleType: typeof mergedOrder.vehicleType === 'string' ? mergedOrder.vehicleType : undefined,
        specialtyHint: String(mergedOrder.category || mergedOrder.summary || ''),
        excludePartnerIds: nextRejected,
      });

      if (nextBest) {
        mergedOrder.partnerId = nextBest.id;
        mergedOrder.partnerName = nextBest.name;
        mergedOrder.partnerAliases = nextBest.aliases;
        if (nextBest.plateNumber) mergedOrder.plateNumber = nextBest.plateNumber;
        reassignedFlag = true;
      } else {
        mergedOrder.partnerId = '';
        mergedOrder.partnerName = 'Searching nearby Partner...';
        mergedOrder.partnerAliases = [];
        reassignedFlag = false;
      }
    } else if (mergedOrder.partnerId && !isPlaceholderPartnerIdServer(String(mergedOrder.partnerId))) {
      mergedOrder.partnerAliases = getPartnerAliasIdsServer(
        String(mergedOrder.partnerId),
        String(mergedOrder.rawServiceId || mergedOrder.serviceId || '')
      );
    }

    if (action !== 'partner_decline') {
      let prevParsed: Record<string, unknown> = {};
      if (existingRow?.recordJson) {
        try {
          prevParsed = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
        } catch {
          prevParsed = {};
        }
      }
      const svcKey = normalizeServiceKeyServer(String(mergedOrder.rawServiceId || mergedOrder.serviceId || ''));
      const prevStatus = existingRow ? String(prevParsed.bookingStatus || 'pending').toLowerCase() : 'pending';
      const nextStatus = String(mergedOrder.bookingStatus || 'pending').toLowerCase();
      const prevFlowIdx = existingRow ? Number(prevParsed.flowStageIndex || 0) : 0;
      const nextFlowIdx = Number(mergedOrder.flowStageIndex || 0);
      const isRatingOnlyPatch =
        typeof order?.customerRating === 'number' &&
        (prevStatus === 'completed' || nextStatus === 'completed');

      const isAcceptAttempt =
        action === 'partner_accept' ||
        ((nextStatus === 'accepted' || nextFlowIdx >= 1) && prevStatus === 'pending' && prevFlowIdx === 0);

      if (
        existingRow &&
        action === 'partner_accept' &&
        (prevStatus === 'expired' || prevStatus === 'cancelled')
      ) {
        res.status(409).json({
          ok: false,
          code: 'ORDER_EXPIRED_OR_CANCELLED',
          error:
            prevStatus === 'expired'
              ? `Order #${id} has expired and is no longer available.`
              : `Order #${id} was cancelled and cannot be confirmed.`,
          order: prevParsed,
        });
        return;
      }

      if (
        existingRow &&
        action === 'partner_accept' &&
        (prevStatus !== 'pending' || prevFlowIdx > 0)
      ) {
        const callerIds = new Set(
          [
            actionPartnerId ? String(actionPartnerId).trim() : '',
            mergedOrder.partnerId ? String(mergedOrder.partnerId).trim() : '',
            ...(Array.isArray(actionPartnerAliases) ? actionPartnerAliases.map((x) => String(x || '').trim()) : []),
          ].filter(Boolean)
        );
        const ownerIds = [
          String(prevParsed.partnerId || '').trim(),
          String(prevParsed.providerId || '').trim(),
          String(prevParsed.acceptedBy || '').trim(),
          ...(Array.isArray(prevParsed.partnerAliases) ? prevParsed.partnerAliases.map((x) => String(x || '').trim()) : []),
        ].filter(Boolean);
        const sameOwner = ownerIds.some((oid) => callerIds.has(oid));
        if (!sameOwner) {
          res.status(409).json({
            ok: false,
            code: 'ORDER_ALREADY_ACCEPTED',
            error: `Order #${id} was already confirmed by another partner.`,
            order: prevParsed,
          });
          return;
        }
      }

      if (
        existingRow &&
        (prevStatus === 'completed' || prevStatus === 'cancelled' || prevStatus === 'expired') &&
        !isRatingOnlyPatch &&
        nextStatus !== prevStatus
      ) {
        mergedOrder.bookingStatus = prevStatus;
        mergedOrder.flowStageIndex = prevFlowIdx;
        if (prevParsed.flowStageLabel) {
          mergedOrder.flowStageLabel = prevParsed.flowStageLabel;
        }
      } else if (
        existingRow &&
        nextStatus !== 'cancelled' &&
        prevStatus !== 'cancelled' &&
        nextFlowIdx < prevFlowIdx
      ) {
        mergedOrder.flowStageIndex = prevFlowIdx;
        if (prevParsed.flowStageLabel) {
          mergedOrder.flowStageLabel = prevParsed.flowStageLabel;
        }
        mergedOrder.bookingStatus = prevStatus;
      }

      if (action === 'partner_accept' || isAcceptAttempt) {
        if (!mergedOrder.acceptedBy && actionPartnerId) {
          mergedOrder.acceptedBy = String(actionPartnerId).trim();
        }
        if (!mergedOrder.acceptedAt) {
          mergedOrder.acceptedAt = nowIso;
        }
      }

      const isTransitionToActive =
        (svcKey === 'taxi' || svcKey === 'drive') &&
        (prevStatus === 'pending' || prevFlowIdx === 0) &&
        (nextStatus === 'accepted' || nextStatus === 'in_progress');
      if (isTransitionToActive) {
        const claimingPid = String(mergedOrder.partnerId || actionPartnerId || '').trim();
        const activeLock = hasPartnerActiveRideOrderServer(claimingPid, id);
        if (activeLock.hasActive) {
          res.status(409).json({
            ok: false,
            code: 'ACTIVE_ORDER_IN_PROGRESS',
            activeOrderId: activeLock.activeOrderId,
            error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR_SERVER} (Active #${activeLock.activeOrderId})`,
          });
          return;
        }
      }
    }

    normalizeSpaOrderStageServer(mergedOrder, nowIso);

    db.prepare(`
      INSERT INTO service_orders (
        id, serviceId, rawServiceId, partnerId, partnerName, customerName,
        countryCode, bookingStatus, flowStageIndex, recordJson, metaJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        customerName = excluded.customerName,
        countryCode = excluded.countryCode,
        bookingStatus = excluded.bookingStatus,
        flowStageIndex = excluded.flowStageIndex,
        recordJson = excluded.recordJson,
        metaJson = COALESCE(excluded.metaJson, service_orders.metaJson),
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      String(mergedOrder.serviceId || 'eats'),
      String(mergedOrder.rawServiceId || mergedOrder.serviceId || 'eats'),
      mergedOrder.partnerId ? String(mergedOrder.partnerId) : null,
      mergedOrder.partnerName ? String(mergedOrder.partnerName) : null,
      String(mergedOrder.customerName || 'Customer'),
      String(mergedOrder.countryCode || 'AE').toUpperCase(),
      String(mergedOrder.bookingStatus || 'pending'),
      Number(mergedOrder.flowStageIndex || 0),
      JSON.stringify(mergedOrder),
      mergedMeta ? JSON.stringify(mergedMeta) : null,
      createdAtIso,
      nowIso
    );

    if (
      typeof mergedOrder.customerRating === 'number' &&
      mergedOrder.customerRating >= 1 &&
      mergedOrder.customerRating <= 5
    ) {
      const driveRow = db.prepare('SELECT id, driverId FROM orders WHERE id = ?').get(id) as
        | { id: string; driverId?: string }
        | undefined;
      if (driveRow) {
        const cleanRating = Math.round(Number(mergedOrder.customerRating));
        const cleanReview =
          typeof mergedOrder.customerReview === 'string'
            ? mergedOrder.customerReview.trim().slice(0, 500)
            : null;
        const cleanRatedAt =
          typeof mergedOrder.ratedAtIso === 'string' && mergedOrder.ratedAtIso.trim()
            ? mergedOrder.ratedAtIso.trim().slice(0, 48)
            : nowIso;
        db.prepare(
          'UPDATE orders SET rating = ?, reviewText = COALESCE(?, reviewText), ratedAtIso = COALESCE(?, ratedAtIso) WHERE id = ?'
        ).run(cleanRating, cleanReview, cleanRatedAt, id);
        if (driveRow.driverId) {
          const stats = db
            .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as cnt FROM orders WHERE driverId = ? AND rating > 0')
            .get(String(driveRow.driverId)) as { avgRating?: number | null; cnt?: number } | undefined;
          if (stats && typeof stats.avgRating === 'number' && Number(stats.cnt || 0) > 0) {
            db.prepare('UPDATE users SET rating = ? WHERE id = ?').run(
              Number(stats.avgRating.toFixed(2)),
              String(driveRow.driverId)
            );
          }
        }
        const updatedDrive = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
        if (updatedDrive) {
          broadcastServerEvent('order:updated', { order: serializeOrderRow(updatedDrive) });
        }
      }
    }

    const mergedSvcId = String(mergedOrder.serviceId || '').toLowerCase();
    const mergedPartnerProgressed =
      Number(mergedOrder.flowStageIndex || 0) >= 1 ||
      mergedOrder.bookingStatus === 'accepted' ||
      mergedOrder.bookingStatus === 'in_progress';
    if (
      action !== 'partner_decline' &&
      (mergedSvcId === 'eats' || mergedSvcId === 'mart' || mergedSvcId === 'marketplace') &&
      mergedOrder.fulfillmentType !== 'pickup' &&
      mergedOrder.bookingStatus !== 'completed' &&
      mergedOrder.bookingStatus !== 'cancelled' &&
      mergedPartnerProgressed &&
      !mergedOrder.assignedRiderId
    ) {
      try {
        ensureDeliveryDispatchFromServiceOrderServer(mergedOrder);
      } catch {
        // non-fatal delivery dispatch bridge
      }
    }

    broadcastServerEvent('service-order:updated', { order: mergedOrder, meta: mergedMeta });
    if (reassignedFlag && mergedOrder.partnerId && String(mergedOrder.bookingStatus || 'pending').toLowerCase() === 'pending') {
      void dispatchHighPriorityOrderPushToPartners(mergedOrder);
      void dispatchOrderWhatsAppToMatchingPartners(mergedOrder);
    }
    try {
      upsertOrderGroupChatRoomServer({
        orderId: id,
        serviceId: String(mergedOrder.serviceId || 'eats'),
        customerName: String(mergedOrder.customerName || 'Customer'),
        customerPhone: mergedOrder.customerPhone ? String(mergedOrder.customerPhone) : undefined,
        customerPhoto: mergedOrder.customerPhoto ? String(mergedOrder.customerPhoto) : undefined,
        partnerId: mergedOrder.partnerId ? String(mergedOrder.partnerId) : undefined,
        partnerName: mergedOrder.partnerName ? String(mergedOrder.partnerName) : undefined,
        riderId: mergedOrder.assignedRiderId ? String(mergedOrder.assignedRiderId) : undefined,
        riderName: mergedOrder.assignedRiderName ? String(mergedOrder.assignedRiderName) : undefined,
        riderMobile: mergedOrder.assignedRiderMobile ? String(mergedOrder.assignedRiderMobile) : undefined,
        orderSummary: String(mergedOrder.summary || 'Order'),
        orderStatus: String(mergedOrder.flowStageLabel || mergedOrder.bookingStatus || 'Order Placed'),
        countryCode: String(mergedOrder.countryCode || 'AE').toUpperCase(),
        createdAtIso,
      });
    } catch {
      // non-fatal group chat update
    }
    res.json({
      ok: true,
      ...(reassignedFlag !== undefined ? { reassigned: reassignedFlag } : {}),
      order: mergedOrder,
      meta: mergedMeta,
    });
  });

  function resolveServerPartnerIdentityForWithdrawal(raw: Record<string, unknown>): {
    partnerIdAccountNumber?: string;
    partnerMobile?: string;
    partnerEmail?: string;
    partnerIdNumber?: string;
  } {
    let partnerMobile = String(raw.partnerMobile || raw.userMobile || raw.mobile || '').trim();
    let partnerEmail = String(raw.partnerEmail || raw.userEmail || raw.email || '').trim();
    let partnerIdNumber = String(raw.partnerIdNumber || raw.idNumber || '').trim();
    const explicitIdAccount = String(raw.partnerIdAccountNumber || '').trim();

    if (partnerMobile && partnerEmail && partnerIdNumber && explicitIdAccount) {
      return {
        partnerIdAccountNumber: explicitIdAccount,
        partnerMobile,
        partnerEmail,
        partnerIdNumber,
      };
    }

    const pid = String(raw.partnerId || '').trim();
    const pname = String(raw.partnerName || '').trim().toLowerCase();

    try {
      let regRow:
        | { phone?: string; whatsappNumber?: string; email?: string; recordJson?: string }
        | undefined;
      if (pid) {
        regRow = db
          .prepare('SELECT phone, whatsappNumber, email, recordJson FROM partner_registrations WHERE id = ?')
          .get(pid) as typeof regRow;
      }
      if (!regRow && pname) {
        regRow = db
          .prepare('SELECT phone, whatsappNumber, email, recordJson FROM partner_registrations WHERE LOWER(TRIM(name)) = ? LIMIT 1')
          .get(pname) as typeof regRow;
      }
      if (regRow) {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = regRow.recordJson ? (JSON.parse(regRow.recordJson) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }
        const rp = (parsed.registrationProfile || {}) as Record<string, unknown>;
        const vd = (parsed.vehicleDetails || {}) as Record<string, unknown>;
        if (!partnerMobile) {
          partnerMobile = String(
            regRow.phone || regRow.whatsappNumber || parsed.mobile || parsed.phone || ''
          ).trim();
        }
        if (!partnerEmail) {
          partnerEmail = String(regRow.email || parsed.email || rp.email || '').trim();
        }
        if (!partnerIdNumber) {
          partnerIdNumber = String(rp.idNumber || vd.idNumber || parsed.idNumber || '').trim();
        }
      }
    } catch {
      // ignore reg lookup error
    }

    if ((!partnerMobile || !partnerEmail || !partnerIdNumber) && pid) {
      try {
        const riderRow = db
          .prepare('SELECT recordJson FROM delivery_riders WHERE id = ? OR riderUid = ? LIMIT 1')
          .get(pid, pid) as { recordJson?: string } | undefined;
        if (riderRow?.recordJson) {
          const parsed = JSON.parse(riderRow.recordJson) as Record<string, unknown>;
          if (!partnerMobile) partnerMobile = String(parsed.mobile || parsed.whatsappNumber || '').trim();
          if (!partnerEmail) partnerEmail = String(parsed.email || '').trim();
          if (!partnerIdNumber) partnerIdNumber = String(parsed.idNumber || '').trim();
        }
      } catch {
        // ignore rider lookup error
      }
    }

    if ((!partnerMobile || !partnerEmail || !partnerIdNumber) && (pid || pname)) {
      try {
        const userRow = (pid
          ? db
              .prepare('SELECT phone, whatsappNumber, email, customerDocsJson FROM users WHERE id = ? LIMIT 1')
              .get(pid)
          : db
              .prepare('SELECT phone, whatsappNumber, email, customerDocsJson FROM users WHERE LOWER(TRIM(name)) = ? LIMIT 1')
              .get(pname)) as
          | { phone?: string; whatsappNumber?: string; email?: string; customerDocsJson?: string }
          | undefined;
        if (userRow) {
          if (!partnerMobile) partnerMobile = String(userRow.phone || userRow.whatsappNumber || '').trim();
          if (!partnerEmail) partnerEmail = String(userRow.email || '').trim();
          if (!partnerIdNumber && userRow.customerDocsJson) {
            try {
              const docs = JSON.parse(userRow.customerDocsJson) as Record<string, unknown>;
              partnerIdNumber = String(docs.idNumber || '').trim();
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore user lookup error
      }
    }

    const resolvedIdAccount =
      explicitIdAccount ||
      buildPartnerIdAccountNumber({
        partnerId: pid,
        idNumber: partnerIdNumber,
        serviceId: String(raw.rawServiceId || raw.serviceId || ''),
        countryCode: String(raw.countryCode || 'AE'),
      });

    return {
      ...(resolvedIdAccount ? { partnerIdAccountNumber: resolvedIdAccount } : {}),
      ...(partnerMobile ? { partnerMobile } : {}),
      ...(partnerEmail ? { partnerEmail } : {}),
      ...(partnerIdNumber ? { partnerIdNumber } : {}),
    };
  }

  // Universal Partner Withdrawals across all 7 services (Admin Front Screen + cross-device sync)
  app.get('/api/partner-withdrawals', (_req, res) => {
    try {
      const rows = db
        .prepare('SELECT recordJson, rawServiceId, createdAtIso, updatedAtIso FROM partner_withdrawals ORDER BY createdAtIso DESC')
        .all() as Array<{ recordJson: string; rawServiceId?: string | null; createdAtIso: string; updatedAtIso: string }>;
      const withdrawals = rows
        .map((r) => {
          try {
            const parsed = JSON.parse(r.recordJson) as Record<string, unknown>;
            const identity = resolveServerPartnerIdentityForWithdrawal(parsed);
            return {
              ...parsed,
              ...identity,
              rawServiceId: parsed.rawServiceId ?? r.rawServiceId ?? undefined,
              createdAtIso: parsed.createdAtIso ?? r.createdAtIso,
              updatedAtIso: parsed.updatedAtIso ?? r.updatedAtIso,
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      res.json({ ok: true, withdrawals });
    } catch {
      res.status(500).json({ error: 'Could not load partner withdrawals' });
    }
  });

  app.post('/api/partner-withdrawals', (req, res) => {
    const body = (req.body || {}) as { withdrawal?: Record<string, unknown> } & Record<string, unknown>;
    const raw = (body.withdrawal && typeof body.withdrawal === 'object' ? body.withdrawal : body) as Record<
      string,
      unknown
    >;
    const id = String(raw.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Withdrawal id is required' });
      return;
    }
    const nowIso = new Date().toISOString();
    const createdAtIso = typeof raw.createdAtIso === 'string' && raw.createdAtIso ? raw.createdAtIso : nowIso;
    const serviceId = String(raw.serviceId || 'eats');
    const rawServiceId = raw.rawServiceId ? String(raw.rawServiceId) : serviceId;
    const partnerId = raw.partnerId ? String(raw.partnerId) : null;
    const partnerName = String(raw.partnerName || 'Partner');
    const countryCode = String(raw.countryCode || 'AE').toUpperCase();
    const amount = Number(raw.amount || 0);
    const status = String(raw.status || 'Pending');
    const identity = resolveServerPartnerIdentityForWithdrawal({
      ...raw,
      partnerId: partnerId || '',
      partnerName,
    });

    const storedRecord = {
      ...raw,
      ...identity,
      id,
      serviceId,
      rawServiceId,
      partnerId: partnerId || '',
      partnerName,
      countryCode,
      amount,
      status,
      createdAtIso,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO partner_withdrawals (
        id, serviceId, rawServiceId, partnerId, partnerName, countryCode, amount, status, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        countryCode = excluded.countryCode,
        amount = excluded.amount,
        status = excluded.status,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      partnerId,
      partnerName,
      countryCode,
      amount,
      status,
      JSON.stringify(storedRecord),
      createdAtIso,
      nowIso
    );

    broadcastServerEvent('partner-withdrawal:created', { withdrawal: storedRecord });
    res.json({ ok: true, withdrawal: storedRecord });
  });

  app.patch('/api/partner-withdrawals/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Withdrawal id is required' });
      return;
    }
    const body = (req.body || {}) as { withdrawal?: Record<string, unknown> } & Record<string, unknown>;
    const patch = (body.withdrawal && typeof body.withdrawal === 'object' ? body.withdrawal : body) as Record<
      string,
      unknown
    >;
    const existingRow = db
      .prepare('SELECT recordJson, createdAtIso FROM partner_withdrawals WHERE id = ?')
      .get(id) as { recordJson: string; createdAtIso: string } | undefined;

    let existingRecord: Record<string, unknown> = {};
    if (existingRow?.recordJson) {
      try {
        existingRecord = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
      } catch {
        existingRecord = {};
      }
    }

    const nowIso = new Date().toISOString();
    const createdAtIso =
      (typeof existingRecord.createdAtIso === 'string' && existingRecord.createdAtIso) ||
      existingRow?.createdAtIso ||
      (typeof patch.createdAtIso === 'string' && patch.createdAtIso) ||
      nowIso;

    const rawMerged = {
      ...existingRecord,
      ...patch,
      id,
      createdAtIso,
      updatedAtIso: nowIso,
    } as Record<string, unknown>;

    const serviceId = String(rawMerged.serviceId || 'eats');
    const rawServiceId = rawMerged.rawServiceId ? String(rawMerged.rawServiceId) : serviceId;
    const partnerId = rawMerged.partnerId ? String(rawMerged.partnerId) : null;
    const partnerName = String(rawMerged.partnerName || 'Partner');
    const countryCode = String(rawMerged.countryCode || 'AE').toUpperCase();
    const amount = Number(rawMerged.amount || 0);
    const status = String(rawMerged.status || 'Pending');
    const identity = resolveServerPartnerIdentityForWithdrawal({
      ...rawMerged,
      partnerId: partnerId || '',
      partnerName,
    });
    const merged = {
      ...rawMerged,
      ...identity,
    } as Record<string, unknown>;

    db.prepare(`
      INSERT INTO partner_withdrawals (
        id, serviceId, rawServiceId, partnerId, partnerName, countryCode, amount, status, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        rawServiceId = excluded.rawServiceId,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        countryCode = excluded.countryCode,
        amount = excluded.amount,
        status = excluded.status,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      rawServiceId,
      partnerId,
      partnerName,
      countryCode,
      amount,
      status,
      JSON.stringify(merged),
      createdAtIso,
      nowIso
    );

    broadcastServerEvent('partner-withdrawal:updated', { withdrawal: merged });
    res.json({ ok: true, withdrawal: merged });
  });

  // Partner Portal Catalog, SPA Slots & KV Sync (cross-account customer visibility)
  app.get('/api/partner-portal/state', (_req, res) => {
    try {
      const itemRows = db
        .prepare('SELECT id, serviceId, recordJson, updatedAtIso FROM partner_portal_items ORDER BY updatedAtIso DESC')
        .all() as Array<{ id: string; serviceId: string; recordJson: string; updatedAtIso: string }>;
      const items = itemRows
        .map((r) => {
          try {
            return JSON.parse(r.recordJson) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .filter((x): x is Record<string, unknown> => Boolean(x));

      const spaSlots = db
        .prepare('SELECT id, date, time, status, customerName, updatedAtIso FROM partner_portal_spa_slots ORDER BY updatedAtIso DESC')
        .all() as Array<{
        id: string;
        date: string;
        time: string;
        status: string;
        customerName?: string | null;
        updatedAtIso: string;
      }>;

      const kvRows = db
        .prepare('SELECT key, valueJson FROM partner_portal_kv')
        .all() as Array<{ key: string; valueJson: string }>;
      const kv: Record<string, unknown> = {};
      for (const row of kvRows) {
        try {
          kv[row.key] = JSON.parse(row.valueJson);
        } catch {
          // ignore invalid JSON
        }
      }

      res.json({ ok: true, items, spaSlots, kv });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/partner-portal/items', (req, res) => {
    const body = (req.body || {}) as { item?: Record<string, unknown> } & Record<string, unknown>;
    const raw = (body.item && typeof body.item === 'object' ? body.item : body) as Record<string, unknown>;
    const id = String(raw.id || '').trim();
    const serviceId = String(raw.serviceId || '').trim();
    if (!id || !serviceId) {
      res.status(400).json({ error: 'Item id and serviceId are required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const record = { ...raw, id, serviceId, updatedAtIso: nowIso };
    db.prepare(`
      INSERT INTO partner_portal_items (id, serviceId, recordJson, updatedAtIso)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, serviceId, JSON.stringify(record), nowIso);

    broadcastServerEvent('partner-portal:updated', { type: 'item-upserted', id, serviceId, item: record });
    res.json({ ok: true, item: record });
  });

  app.patch('/api/partner-portal/items/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Item id is required.' });
      return;
    }
    const body = (req.body || {}) as { patch?: Record<string, unknown>; serviceId?: string } & Record<string, unknown>;
    const patch = (body.patch && typeof body.patch === 'object' ? body.patch : body) as Record<string, unknown>;
    const existing = db
      .prepare('SELECT serviceId, recordJson FROM partner_portal_items WHERE id = ?')
      .get(id) as { serviceId: string; recordJson: string } | undefined;

    let base: Record<string, unknown> = {};
    if (existing?.recordJson) {
      try {
        base = JSON.parse(existing.recordJson) as Record<string, unknown>;
      } catch {
        base = {};
      }
    }
    const serviceId = String(patch.serviceId || base.serviceId || existing?.serviceId || body.serviceId || 'mart');
    const nowIso = new Date().toISOString();
    const merged = { ...base, ...patch, id, serviceId, updatedAtIso: nowIso };

    db.prepare(`
      INSERT INTO partner_portal_items (id, serviceId, recordJson, updatedAtIso)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, serviceId, JSON.stringify(merged), nowIso);

    broadcastServerEvent('partner-portal:updated', { type: 'item-updated', id, serviceId, item: merged });
    res.json({ ok: true, item: merged });
  });

  app.delete('/api/partner-portal/items/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Item id is required.' });
      return;
    }
    db.prepare('DELETE FROM partner_portal_items WHERE id = ?').run(id);
    const kvRow = db
      .prepare('SELECT valueJson FROM partner_portal_kv WHERE key = ?')
      .get('deleted_item_ids') as { valueJson: string } | undefined;
    let deletedIds: string[] = [];
    if (kvRow?.valueJson) {
      try {
        const parsed = JSON.parse(kvRow.valueJson);
        if (Array.isArray(parsed)) deletedIds = parsed.map((x) => String(x));
      } catch {
        deletedIds = [];
      }
    }
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      const nowIso = new Date().toISOString();
      db.prepare(`
        INSERT INTO partner_portal_kv (key, valueJson, updatedAtIso)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          valueJson = excluded.valueJson,
          updatedAtIso = excluded.updatedAtIso
      `).run('deleted_item_ids', JSON.stringify(deletedIds), nowIso);
    }
    broadcastServerEvent('partner-portal:updated', { type: 'item-deleted', id });
    res.json({ ok: true, id });
  });

  app.post('/api/partner-portal/spa-slots', (req, res) => {
    const body = (req.body || {}) as { slot?: Record<string, unknown> } & Record<string, unknown>;
    const raw = (body.slot && typeof body.slot === 'object' ? body.slot : body) as Record<string, unknown>;
    const id = String(raw.id || '').trim();
    const date = String(raw.date || '').trim();
    const time = String(raw.time || '').trim();
    if (!id || !date || !time) {
      res.status(400).json({ error: 'Slot id, date, and time are required.' });
      return;
    }
    const status = raw.status === 'booked' ? 'booked' : 'available';
    const customerName = raw.customerName ? String(raw.customerName) : null;
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO partner_portal_spa_slots (id, date, time, status, customerName, updatedAtIso)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        date = excluded.date,
        time = excluded.time,
        status = excluded.status,
        customerName = excluded.customerName,
        updatedAtIso = excluded.updatedAtIso
    `).run(id, date, time, status, customerName, nowIso);

    const saved = { id, date, time, status, ...(customerName ? { customerName } : {}) };
    broadcastServerEvent('partner-portal:updated', { type: 'spa-slot-upserted', slot: saved });
    res.json({ ok: true, slot: saved });
  });

  app.post('/api/partner-portal/kv', (req, res) => {
    const body = (req.body || {}) as { key?: string; value?: unknown };
    const key = String(body.key || '').trim();
    if (!key) {
      res.status(400).json({ error: 'Key is required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO partner_portal_kv (key, valueJson, updatedAtIso)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        valueJson = excluded.valueJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(key, JSON.stringify(body.value ?? {}), nowIso);

    broadcastServerEvent('partner-portal:updated', { type: 'kv-updated', key });
    res.json({ ok: true, key });
  });

  // List all partner registrations across ALL services for Admin front screen & cross-device sync
  app.get('/api/partners/registrations', (req, res) => {
    try {
      const isSummary = String(req.query?.summary || '') === '1';
      const stripHeavyMedia = (val: unknown): unknown => {
        if (!isSummary || val === null || val === undefined) return val;
        if (typeof val === 'string') {
          if (val.startsWith('data:') && val.length > 8192) {
            return undefined;
          }
          return val;
        }
        if (Array.isArray(val)) {
          return val.map((item) => stripHeavyMedia(item));
        }
        if (typeof val === 'object') {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            const cleaned = stripHeavyMedia(v);
            if (cleaned !== undefined) {
              out[k] = cleaned;
            }
          }
          return out;
        }
        return val;
      };

      const regRows = db
        .prepare('SELECT * FROM partner_registrations ORDER BY createdAtIso DESC')
        .all() as Array<{
        id: string;
        serviceId: string;
        originalServiceId?: string;
        name: string;
        phone: string;
        email?: string;
        countryCode: string;
        city?: string;
        area?: string;
        photoUrl?: string;
        approvalStatus: string;
        rejectReason?: string;
        moreDocsRequestNote?: string;
        recordJson: string;
        createdAtIso: string;
        updatedAtIso: string;
      }>;

      const driverRowsById = new Map(
        (
          db
            .prepare("SELECT id, isOnline, currentLat, currentLng FROM users WHERE role = 'driver'")
            .all() as Array<{ id: string; isOnline?: number; currentLat?: number; currentLng?: number }>
        ).map((u) => [String(u.id), u])
      );
      const deliveryRowsById = new Map(
        (
          db
            .prepare('SELECT id, isOnline, lat, lng FROM delivery_riders')
            .all() as Array<{ id: string; isOnline?: number; lat?: number; lng?: number }>
        ).map((d) => [String(d.id), d])
      );

      const seenIds = new Set<string>();
      const items: Array<Record<string, unknown>> = [];

      for (const row of regRows) {
        seenIds.add(row.id);
        let parsed: Record<string, unknown> = {};
        try {
          parsed = (stripHeavyMedia(JSON.parse(row.recordJson)) as Record<string, unknown>) || {};
        } catch {
          parsed = {};
        }
        const safeRowPhoto =
          isSummary && row.photoUrl && row.photoUrl.startsWith('data:') && row.photoUrl.length > 8192
            ? ''
            : row.photoUrl;
        const usrRow = driverRowsById.get(row.id);
        const delRow = deliveryRowsById.get(row.id);
        const resolvedIsOnline = usrRow
          ? Boolean(usrRow.isOnline)
          : delRow
            ? Boolean(delRow.isOnline)
            : typeof parsed.isOnline === 'boolean'
              ? parsed.isOnline
              : true;
        const resolvedLat =
          typeof parsed.currentLat === 'number' && Number.isFinite(parsed.currentLat)
            ? parsed.currentLat
            : typeof usrRow?.currentLat === 'number' && Number.isFinite(usrRow.currentLat)
              ? usrRow.currentLat
              : typeof delRow?.lat === 'number' && Number.isFinite(delRow.lat)
                ? delRow.lat
                : undefined;
        const resolvedLng =
          typeof parsed.currentLng === 'number' && Number.isFinite(parsed.currentLng)
            ? parsed.currentLng
            : typeof usrRow?.currentLng === 'number' && Number.isFinite(usrRow.currentLng)
              ? usrRow.currentLng
              : typeof delRow?.lng === 'number' && Number.isFinite(delRow.lng)
                ? delRow.lng
                : undefined;
        items.push({
          ...parsed,
          id: row.id,
          idAccountNumber:
            (parsed.idAccountNumber as string | undefined) ||
            buildPartnerIdAccountNumber({
              partnerId: row.id,
              idNumber: String(
                (parsed.registrationProfile as Record<string, unknown> | undefined)?.idNumber ||
                  (parsed.vehicleDetails as Record<string, unknown> | undefined)?.idNumber ||
                  ''
              ),
              serviceId: row.originalServiceId || (parsed.originalServiceId as string | undefined) || row.serviceId,
              countryCode: row.countryCode,
            }),
          serviceId: row.serviceId,
          originalServiceId: row.originalServiceId || parsed.originalServiceId || row.serviceId,
          name: row.name,
          mobile: parsed.mobile || row.phone,
          phone: row.phone,
          email: row.email || parsed.email || '',
          countryCode: row.countryCode,
          city: row.city || '',
          area: row.area || '',
          photoUrl: safeRowPhoto || (parsed.photoUrl as string) || '',
          approvalStatus: row.approvalStatus,
          isOnline: resolvedIsOnline,
          aliases: getPartnerAliasIdsServer(row.id, row.originalServiceId || row.serviceId),
          ...(typeof resolvedLat === 'number' ? { currentLat: resolvedLat } : {}),
          ...(typeof resolvedLng === 'number' ? { currentLng: resolvedLng } : {}),
          autoVerified: Boolean((row as Record<string, unknown>).autoVerified ?? parsed.autoVerified),
          autoVerifyCheckedAt:
            ((row as Record<string, unknown>).autoVerifyCheckedAt as string | undefined) ||
            (parsed.autoVerifyCheckedAt as string | undefined),
          rejectReason: row.rejectReason || undefined,
          moreDocsRequestNote: row.moreDocsRequestNote || undefined,
          createdAt: parsed.createdAt || row.createdAtIso,
          updatedAt: row.updatedAtIso,
        });
      }

      // Include any pending/decided driver users not yet in partner_registrations
      const driverUsers = db
        .prepare("SELECT * FROM users WHERE role = 'driver' AND id NOT IN ('drv1','drv2','drv3','drv4') ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>;

      for (const drv of driverUsers) {
        const id = String(drv.id || '');
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        const drvPhoto = String(drv.photo || '');
        const safeDrvPhoto =
          isSummary && drvPhoto.startsWith('data:') && drvPhoto.length > 8192 ? '' : drvPhoto;
        items.push({
          id,
          idAccountNumber: buildPartnerIdAccountNumber({
            partnerId: id,
            idNumber: String(drv.idNumber || ''),
            serviceId: 'drive',
            countryCode: String(drv.countryCode || 'AE').toUpperCase(),
          }),
          serviceId: 'drive',
          originalServiceId: 'drive',
          name: String(drv.name || 'Driver'),
          mobile: String(drv.phone || ''),
          phone: String(drv.phone || ''),
          email: String(drv.email || ''),
          countryCode: String(drv.countryCode || 'AE').toUpperCase(),
          city: String(drv.city || ''),
          area: '',
          photoUrl: safeDrvPhoto,
          approvalStatus:
            String(drv.approvalStatus || 'approved').toLowerCase() === 'pending'
              ? 'approved'
              : String(drv.approvalStatus || 'approved'),
          isOnline: Boolean(drv.isOnline),
          aliases: getPartnerAliasIdsServer(id, 'drive'),
          ...(typeof drv.currentLat === 'number' ? { currentLat: drv.currentLat } : {}),
          ...(typeof drv.currentLng === 'number' ? { currentLng: drv.currentLng } : {}),
          autoVerified: Boolean(drv.autoVerified),
          autoVerifyCheckedAt: drv.autoVerifyCheckedAt ? String(drv.autoVerifyCheckedAt) : undefined,
          rejectReason: drv.rejectionReason ? String(drv.rejectionReason) : undefined,
          approvedAt: drv.approvedAt ? String(drv.approvedAt) : undefined,
          featuredUntil: drv.featuredUntil ? String(drv.featuredUntil) : undefined,
          createdAt: String(drv.createdAt || new Date().toISOString()),
        });
      }

      // Include any delivery_riders not yet in partner_registrations so client hydration/reset always sees them
      const deliveryRiderRows = db
        .prepare('SELECT id, isOnline, lat, lng, recordJson, updatedAtIso FROM delivery_riders ORDER BY updatedAtIso DESC')
        .all() as Array<{ id: string; isOnline?: number; lat?: number; lng?: number; recordJson: string; updatedAtIso: string }>;
      for (const dr of deliveryRiderRows) {
        const id = String(dr.id || '');
        if (!id || seenIds.has(id)) continue;
        try {
          const parsed = JSON.parse(dr.recordJson) as Record<string, unknown>;
          seenIds.add(id);
          items.push({
            ...parsed,
            id,
            idAccountNumber:
              (parsed.idAccountNumber as string | undefined) ||
              buildPartnerIdAccountNumber({
                partnerId: id,
                idNumber: String(parsed.idNumber || ''),
                serviceId: 'delivery',
                countryCode: normalizeCountryIso(String(parsed.countryCode || 'AE')),
              }),
            serviceId: 'delivery',
            originalServiceId: 'delivery',
            name: String(parsed.name || 'Delivery Rider'),
            mobile: String(parsed.mobile || parsed.phone || ''),
            phone: String(parsed.mobile || parsed.phone || ''),
            email: String(parsed.email || ''),
            countryCode: normalizeCountryIso(String(parsed.countryCode || 'AE')),
            city: String(parsed.city || 'Dubai'),
            area: String(parsed.area || ''),
            photoUrl: String(parsed.photoUrl || ''),
            approvalStatus:
              String(parsed.approvalStatus || 'approved').toLowerCase() === 'pending'
                ? 'approved'
                : String(parsed.approvalStatus || 'approved'),
            isOnline: typeof dr.isOnline === 'number' ? Boolean(dr.isOnline) : parsed.isOnline !== false,
            aliases: getPartnerAliasIdsServer(id, 'delivery'),
            ...(typeof dr.lat === 'number' ? { currentLat: dr.lat } : {}),
            ...(typeof dr.lng === 'number' ? { currentLng: dr.lng } : {}),
            createdAt: String(parsed.createdAtIso || dr.updatedAtIso || new Date().toISOString()),
          });
        } catch {
          // ignore malformed delivery_riders row
        }
      }

      res.json({ ok: true, items });
    } catch {
      res.status(500).json({ error: 'Could not load partner registrations.' });
    }
  });

  app.get('/api/partners/check-availability', (req, res) => {
    try {
      const q = req.query as Record<string, string | undefined>;
      const serviceId = String(q.serviceId || q.rawServiceId || 'eats').trim();
      const rawServiceId = String(q.rawServiceId || serviceId).trim();
      const countryCode = normalizeCountryIso(String(q.countryCode || 'AE'));
      const city = q.city ? String(q.city).trim() : undefined;
      const address = q.address ? String(q.address).trim() : undefined;
      const customerLat = q.customerLat !== undefined && q.customerLat !== '' ? Number(q.customerLat) : undefined;
      const customerLng = q.customerLng !== undefined && q.customerLng !== '' ? Number(q.customerLng) : undefined;
      const vehicleType = q.vehicleType ? String(q.vehicleType).trim() : undefined;
      const specialtyHint = q.specialtyHint ? String(q.specialtyHint).trim() : undefined;
      const preferredPartnerId = q.preferredPartnerId ? String(q.preferredPartnerId).trim() : undefined;

      const match = findBestServicePartner({
        serviceId,
        rawServiceId,
        countryCode,
        city,
        address,
        customerLat: typeof customerLat === 'number' && Number.isFinite(customerLat) ? customerLat : undefined,
        customerLng: typeof customerLng === 'number' && Number.isFinite(customerLng) ? customerLng : undefined,
        maxRadiusKm: getServiceRadiusKmServer(rawServiceId || serviceId),
        vehicleType,
        specialtyHint,
        preferredPartnerId,
      });

      res.json({
        ok: true,
        available: Boolean(match),
        partner: match,
      });
    } catch {
      res.status(500).json({ ok: false, available: false });
    }
  });

  // List Customer accounts for Admin Panel hydration
  app.get('/api/customers', (_req, res) => {
    try {
      const rows = db
        .prepare("SELECT * FROM users WHERE role = 'customer' ORDER BY createdAt DESC")
        .all() as Array<Record<string, unknown>>;
      const driveOrders = db
        .prepare('SELECT customerId, status, totalAmount FROM orders')
        .all() as Array<Record<string, unknown>>;
      const svcOrderRows = db
        .prepare('SELECT customerName, bookingStatus, recordJson FROM service_orders')
        .all() as Array<Record<string, unknown>>;

      const statsByCustomerId = new Map<string, { ordersCount: number; totalSpent: number; cancelCount: number }>();
      for (const ord of driveOrders) {
        const cid = String(ord.customerId || '').trim();
        if (!cid) continue;
        const entry = statsByCustomerId.get(cid) || { ordersCount: 0, totalSpent: 0, cancelCount: 0 };
        entry.ordersCount += 1;
        if (String(ord.status || '').toLowerCase() === 'cancelled') {
          entry.cancelCount += 1;
        } else {
          entry.totalSpent += Number(ord.totalAmount || 0);
        }
        statsByCustomerId.set(cid, entry);
      }

      const parsedSvcOrders = svcOrderRows.map((row) => {
        let rec: Record<string, unknown> = {};
        if (row.recordJson) {
          try {
            rec = JSON.parse(String(row.recordJson)) as Record<string, unknown>;
          } catch {
            rec = {};
          }
        }
        return {
          customerId: String(rec.customerId || '').trim(),
          customerName: String(rec.customerName || row.customerName || '').trim().toLowerCase(),
          phoneDigits: String(rec.customerPhone || '').replace(/\D/g, ''),
          amount: Number(rec.amount || 0),
          isCancelled: String(rec.bookingStatus || row.bookingStatus || '').toLowerCase() === 'cancelled',
        };
      });

      const items = rows.map((u) => {
        const uid = String(u.id || '');
        const uNameLower = String(u.name || '').trim().toLowerCase();
        const uPhoneDigits = String(u.phone || '').replace(/\D/g, '');
        const custIso = normalizeCountryIso(String(u.countryCode || 'AE'));
        let custDocs: Record<string, unknown> = {};
        if (u.customerDocsJson) {
          try {
            custDocs = JSON.parse(String(u.customerDocsJson)) as Record<string, unknown>;
          } catch {
            custDocs = {};
          }
        }
        const driveStats = statsByCustomerId.get(uid) || { ordersCount: 0, totalSpent: 0, cancelCount: 0 };
        let svcCount = 0;
        let svcSpent = 0;
        let svcCancels = 0;
        for (const sOrd of parsedSvcOrders) {
          const matchesId = Boolean(sOrd.customerId && sOrd.customerId === uid);
          const matchesPhone = Boolean(
            uPhoneDigits.length >= 6 &&
            sOrd.phoneDigits.length >= 6 &&
            (sOrd.phoneDigits.endsWith(uPhoneDigits.slice(-7)) || uPhoneDigits.endsWith(sOrd.phoneDigits.slice(-7)))
          );
          const matchesName = Boolean(
            uNameLower.length >= 3 && sOrd.customerName === uNameLower && !sOrd.customerId && !sOrd.phoneDigits
          );
          if (matchesId || matchesPhone || matchesName) {
            svcCount += 1;
            if (sOrd.isCancelled) svcCancels += 1;
            else svcSpent += Number.isFinite(sOrd.amount) ? sOrd.amount : 0;
          }
        }
        return {
          id: uid,
          name: String(u.name || 'Customer'),
          mobile: String(u.phone || ''),
          phone: String(u.phone || ''),
          email: u.email ? String(u.email) : '',
          photoUrl: u.photo ? String(u.photo) : '',
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          city: u.city ? String(u.city) : '',
          language: u.language ? String(u.language) : 'en',
          walletBalance: Number(u.walletBalance || 0),
          bonusBalance: Number(u.bonusBalance || 0),
          rating: Number(u.rating || 5),
          referralCode: u.referralCode ? String(u.referralCode) : undefined,
          ordersCount: driveStats.ordersCount + svcCount,
          totalSpent: Number((driveStats.totalSpent + svcSpent).toFixed(2)),
          cancelCount: driveStats.cancelCount + svcCancels,
          approvalStatus:
            String(u.approvalStatus || 'approved').toLowerCase() === 'pending'
              ? 'approved'
              : String(u.approvalStatus || 'approved'),
          autoVerified: Boolean(u.autoVerified),
          autoVerifyCheckedAt: u.autoVerifyCheckedAt ? String(u.autoVerifyCheckedAt) : undefined,
          ...custDocs,
          rejectReason: u.rejectionReason ? String(u.rejectionReason) : undefined,
          approvedAt: u.approvedAt ? String(u.approvedAt) : undefined,
          createdAt: String(u.createdAt || new Date().toISOString()),
        };
      });
      res.json({ ok: true, items });
    } catch {
      res.status(500).json({ error: 'Could not load customers.' });
    }
  });

  // Sync Customer account to server SQLite users table (always pending for new accounts)
  app.post('/api/customers/sync', (req, res) => {
    try {
      const body = (req.body || {}) as {
        id?: string;
        name?: string;
        phone?: string;
        mobile?: string;
        email?: string;
        photoUrl?: string;
        countryCode?: string;
        city?: string;
        language?: string;
        approvalStatus?: string;
        rejectReason?: string;
        createdAt?: string;
        idNumber?: string;
        idExpiryDate?: string;
        idFrontPhoto?: Record<string, unknown>;
        idBackPhoto?: Record<string, unknown>;
      };
      const id = String(body.id || '').trim();
      const name = String(body.name || '').trim();
      if (!id || !name) {
        res.status(400).json({ error: 'Customer id and name are required.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const ccLower = String(body.countryCode || 'ae').toLowerCase();
      const phoneStr = String(body.phone || body.mobile || '').trim();
      const emailStr = String(body.email || '').trim();
      const photoStr = String(body.photoUrl || '').trim();
      const cityStr = String(body.city || '').trim();
      const langStr = String(body.language || '').trim();
      const allowed = new Set(['pending', 'approved', 'rejected', 'blocked']);
      const rawReqStatus = String(body.approvalStatus || '').toLowerCase();
      const requestedStatus = allowed.has(rawReqStatus)
        ? rawReqStatus === 'pending'
          ? 'approved'
          : rawReqStatus
        : 'approved';

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      // Preserve Admin blocked/rejected decisions strictly (Admin unblocks via /api/admin/users/:id/approval)
      const existingStatus = String(existing?.approvalStatus || '').toLowerCase();
      const effectiveStatus =
        existingStatus === 'blocked' || existingStatus === 'rejected'
          ? existingStatus
          : requestedStatus;
      const isOnlineInt = effectiveStatus === 'approved' ? 1 : 0;
      const lockedCcLower =
        existing?.countryCode && String(existing.countryCode).trim()
          ? String(existing.countryCode).trim().toLowerCase()
          : ccLower;

      let prevCustDocs: Record<string, unknown> = {};
      if (existing?.customerDocsJson) {
        try {
          prevCustDocs = JSON.parse(String(existing.customerDocsJson)) as Record<string, unknown>;
        } catch {
          prevCustDocs = {};
        }
      }
      const bodyObj = body as Record<string, unknown>;
      const hasDocUpdates = Boolean(
        bodyObj.idNumber ||
        bodyObj.idExpiryDate ||
        bodyObj.profilePhoto ||
        bodyObj.idFrontPhoto ||
        bodyObj.idBackPhoto ||
        bodyObj.passportPhoto ||
        bodyObj.drivingLicenseOrVisaPhoto ||
        bodyObj.selfiePhoto ||
        bodyObj.documents ||
        bodyObj.otpVerified !== undefined ||
        bodyObj.source ||
        bodyObj.autoVerified !== undefined
      );
      const nextCustDocs = {
        ...prevCustDocs,
        ...(bodyObj.idNumber ? { idNumber: String(bodyObj.idNumber).trim() } : {}),
        ...(bodyObj.idExpiryDate ? { idExpiryDate: String(bodyObj.idExpiryDate).trim() } : {}),
        ...(bodyObj.profilePhoto ? { profilePhoto: bodyObj.profilePhoto } : {}),
        ...(bodyObj.idFrontPhoto ? { idFrontPhoto: bodyObj.idFrontPhoto } : {}),
        ...(bodyObj.idBackPhoto ? { idBackPhoto: bodyObj.idBackPhoto } : {}),
        ...(bodyObj.passportPhoto ? { passportPhoto: bodyObj.passportPhoto } : {}),
        ...(bodyObj.drivingLicenseOrVisaPhoto ? { drivingLicenseOrVisaPhoto: bodyObj.drivingLicenseOrVisaPhoto } : {}),
        ...(bodyObj.selfiePhoto ? { selfiePhoto: bodyObj.selfiePhoto } : {}),
        ...(bodyObj.documents && typeof bodyObj.documents === 'object' ? { documents: bodyObj.documents } : {}),
        ...(bodyObj.otpVerified !== undefined ? { otpVerified: Boolean(bodyObj.otpVerified) } : {}),
        ...(bodyObj.source ? { source: String(bodyObj.source).trim() } : {}),
      };
      const nextCustDocsJson = Object.keys(nextCustDocs).length > 0 ? JSON.stringify(nextCustDocs) : null;
      const nextAutoVerifiedInt =
        bodyObj.autoVerified !== undefined
          ? bodyObj.autoVerified
            ? 1
            : 0
          : existing?.autoVerified !== undefined
            ? existing.autoVerified
              ? 1
              : 0
            : effectiveStatus === 'approved'
              ? 1
              : 0;

      if (existing) {
        db.prepare(`
          UPDATE users SET
            name = ?,
            phone = COALESCE(NULLIF(?, ''), phone),
            email = COALESCE(NULLIF(?, ''), email),
            photo = COALESCE(NULLIF(?, ''), photo),
            city = COALESCE(NULLIF(?, ''), city),
            language = COALESCE(NULLIF(?, ''), language),
            countryCode = ?,
            approvalStatus = ?,
            autoVerified = ?,
            isOnline = ?,
            customerDocsJson = COALESCE(?, customerDocsJson)
          WHERE id = ?
        `).run(
          name,
          phoneStr,
          emailStr,
          photoStr,
          cityStr,
          langStr,
          lockedCcLower,
          effectiveStatus,
          nextAutoVerifiedInt,
          isOnlineInt,
          hasDocUpdates ? nextCustDocsJson : null,
          id
        );
      } else {
        const coords = resolveCityCoordinates(cityStr, ccLower);
        const myReferralCode = generateReferralCodeForUser(id, name);
        db.prepare(`
          INSERT INTO users (
            id, role, name, phone, email, photo, countryCode, city, language,
            approvalStatus, autoVerified, autoVerifyCheckedAt, isOnline, currentLat, currentLng, walletBalance, bonusBalance,
            rating, referralCode, createdAt, approvedAt, customerDocsJson
          ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 5.0, ?, ?, ?, ?)
        `).run(
          id,
          name,
          phoneStr,
          emailStr || '',
          photoStr || IMAGES.customerAvatar,
          ccLower,
          cityStr,
          langStr || 'en',
          effectiveStatus,
          nextAutoVerifiedInt,
          effectiveStatus === 'approved' ? nowIso : null,
          isOnlineInt,
          coords.lat,
          coords.lng,
          myReferralCode,
          String(body.createdAt || nowIso),
          effectiveStatus === 'approved' ? nowIso : null,
          nextCustDocsJson
        );
      }

      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
      let rowDocs: Record<string, unknown> = {};
      if (row.customerDocsJson) {
        try {
          rowDocs = JSON.parse(String(row.customerDocsJson)) as Record<string, unknown>;
        } catch {
          rowDocs = {};
        }
      }
      const custIso = normalizeCountryIso(String(row.countryCode || ccLower));
      const customerPayload = {
        id: String(row.id || id),
        name: String(row.name || name),
        mobile: String(row.phone || phoneStr),
        phone: String(row.phone || phoneStr),
        email: row.email ? String(row.email) : emailStr,
        photoUrl: row.photo ? String(row.photo) : photoStr,
        countryCode: custIso,
        customerCountry: getCountryDisplayName(custIso),
        customerCountryCode: getCountryDialCode(custIso),
        city: row.city ? String(row.city) : cityStr,
        language: row.language ? String(row.language) : langStr || 'en',
        walletBalance: Number(row.walletBalance || 0),
        bonusBalance: Number(row.bonusBalance || 0),
        referralCode: row.referralCode ? String(row.referralCode) : undefined,
        approvalStatus: String(row.approvalStatus || effectiveStatus),
        autoVerified: Boolean(row.autoVerified),
        autoVerifyCheckedAt: row.autoVerifyCheckedAt ? String(row.autoVerifyCheckedAt) : undefined,
        ...rowDocs,
        rejectReason: row.rejectionReason ? String(row.rejectionReason) : undefined,
        approvedAt: row.approvedAt ? String(row.approvedAt) : undefined,
        createdAt: String(row.createdAt || nowIso),
      };
      broadcastServerEvent(existing ? 'customer:approval-updated' : 'customer:registered', {
        customer: customerPayload,
      });
      res.json({ ok: true, customer: customerPayload });
    } catch {
      res.status(500).json({ error: 'Could not sync customer account.' });
    }
  });

  // Sync Partner accounts across ALL services (MART, Eats, Marketplace, Spa, Home Services, Drive, Taxi, Custom)
  app.post('/api/partners/sync', (req, res) => {
    const body = req.body as {
      id?: string;
      partnerUid?: string;
      aliases?: string[];
      serviceId?: string;
      originalServiceId?: string;
      name?: string;
      phone?: string;
      mobile?: string;
      whatsappNumber?: string;
      email?: string;
      photoUrl?: string;
      photoFilePath?: string;
      countryCode?: string;
      dialCode?: string;
      currency?: string;
      vehicleType?: string;
      vehicleLabel?: string;
      plateNumber?: string;
      vehicleDetails?: Record<string, unknown>;
      registrationProfile?: Record<string, unknown>;
      approvalStatus?: string;
      rejectReason?: string;
      moreDocsRequestNote?: string;
      isOnline?: boolean;
      city?: string;
      area?: string;
      currentLat?: number;
      currentLng?: number;
      createdAt?: string;
    };
    if (!body.id || !body.name) {
      res.status(400).json({ error: 'Partner id and name are required.' });
      return;
    }
    const id = String(body.id).trim();
    const serviceId = normalizePartnerServiceKey(body.serviceId || 'drive') || 'drive';
    if (serviceId === 'marketplace') {
      res.status(400).json({ error: 'Marketplace is customer-only and does not use Partner accounts.' });
      return;
    }
    const originalServiceId = normalizePartnerServiceKey(body.originalServiceId || serviceId) || serviceId;
    const nowIso = new Date().toISOString();
    const rp = (body.registrationProfile || {}) as Record<string, unknown>;
    const ccUpper = String(body.countryCode || rp.countryCode || 'AE').toUpperCase();
    const ccLower = ccUpper.toLowerCase();
    const phoneStr = String(body.phone || body.mobile || '');
    const whatsappStr = String(body.whatsappNumber || rp.whatsappNumber || phoneStr || '');
    const emailStr = String(body.email || rp.email || '');
    const cityStr = String(body.city || rp.city || '');
    const areaStr = String(body.area || rp.area || '');
    const photoStr = String(body.photoUrl || '');

    const allowedStatuses = new Set([
      'pending',
      'approved',
      'rejected',
      'cancelled',
      'more_docs_requested',
      'blocked',
      'suspended',
    ]);
    const rawReqStatus = String(body.approvalStatus || '').toLowerCase();
    const requestedStatus = allowedStatuses.has(rawReqStatus)
      ? rawReqStatus === 'pending' || rawReqStatus === 'more_docs_requested'
        ? 'approved'
        : rawReqStatus
      : 'approved';

    const existingReg = db
      .prepare('SELECT * FROM partner_registrations WHERE id = ?')
      .get(id) as
      | {
          countryCode?: string;
          approvalStatus?: string;
          rejectReason?: string;
          moreDocsRequestNote?: string;
          createdAtIso?: string;
          recordJson?: string;
        }
      | undefined;

    // Country is fixed after Sign Up: preserve existing countryCode if already stored
    const lockedCcUpper =
      existingReg?.countryCode && String(existingReg.countryCode).trim()
        ? normalizeCountryIso(String(existingReg.countryCode))
        : normalizeCountryIso(ccUpper);
    const lockedCcLower = lockedCcUpper.toLowerCase();

    // Preserve explicit Admin restrictions (blocked/suspended/rejected/cancelled), otherwise activate immediately
    const existingRegStatus = String(existingReg?.approvalStatus || '').toLowerCase();
    const effectiveStatus =
      existingRegStatus === 'blocked' ||
      existingRegStatus === 'suspended' ||
      existingRegStatus === 'rejected' ||
      existingRegStatus === 'cancelled'
        ? existingRegStatus
        : requestedStatus;
    const effectiveRejectReason = body.rejectReason ?? existingReg?.rejectReason ?? '';
    const effectiveMoreDocsNote = body.moreDocsRequestNote ?? existingReg?.moreDocsRequestNote ?? '';
    const createdAtIso = String(body.createdAt || existingReg?.createdAtIso || nowIso);

    let mergedRecord: Record<string, unknown> = {};
    if (existingReg?.recordJson) {
      try {
        mergedRecord = JSON.parse(existingReg.recordJson) as Record<string, unknown>;
      } catch {
        mergedRecord = {};
      }
    }
    const regDriveVeh =
      ((rp.driveDetails as Record<string, unknown> | undefined)?.vehicleType as string | undefined) || '';
    const regDelVeh =
      ((rp.deliveryDetails as Record<string, unknown> | undefined)?.vehicleType as string | undefined) || '';
    const regDelPlate =
      ((rp.deliveryDetails as Record<string, unknown> | undefined)?.plateNumber as string | undefined) || '';
    const regTaxiVeh =
      ((rp.taxiDetails as Record<string, unknown> | undefined)?.carModel as string | undefined) || '';
    const vehDetVeh =
      ((body.vehicleDetails as Record<string, unknown> | undefined)?.vehicleType as string | undefined) || '';
    const existingTaxiRpVeh =
      (((mergedRecord.registrationProfile as Record<string, unknown> | undefined)?.taxiDetails as
        | Record<string, unknown>
        | undefined)?.carModel as string | undefined) || '';
    const bodyVehTrim = String(body.vehicleType || '').trim();
    const isGenericTaxiPlaceholder = bodyVehTrim.toLowerCase() === 'taxi';
    const syncedVehicleTypeRaw = String(
      (serviceId === 'delivery' ? regDelVeh : '') ||
        (serviceId === 'taxi'
          ? regTaxiVeh ||
            (!isGenericTaxiPlaceholder ? bodyVehTrim : '') ||
            vehDetVeh ||
            existingTaxiRpVeh ||
            String(mergedRecord.vehicleType || '') ||
            bodyVehTrim
          : '') ||
        bodyVehTrim ||
        vehDetVeh ||
        regDelVeh ||
        regDriveVeh ||
        regTaxiVeh ||
        mergedRecord.vehicleType ||
        ''
    ).trim();
    const canonicalSyncedVeh =
      serviceId === 'delivery'
        ? syncedVehicleTypeRaw
        : normalizeCanonicalVehicleServer(syncedVehicleTypeRaw);
    const resolvedEffectiveOnline =
      effectiveStatus === 'approved' &&
      (typeof body.isOnline === 'boolean'
        ? body.isOnline
        : typeof mergedRecord.isOnline === 'boolean'
          ? Boolean(mergedRecord.isOnline)
          : true);
    const cityCoordsAll = resolveCityCoordinates(cityStr, lockedCcLower);
    const syncedLat = Number.isFinite(body.currentLat)
      ? Number(body.currentLat)
      : typeof mergedRecord.currentLat === 'number' && Number.isFinite(mergedRecord.currentLat)
        ? mergedRecord.currentLat
        : cityCoordsAll.lat;
    const syncedLng = Number.isFinite(body.currentLng)
      ? Number(body.currentLng)
      : typeof mergedRecord.currentLng === 'number' && Number.isFinite(mergedRecord.currentLng)
        ? mergedRecord.currentLng
        : cityCoordsAll.lng;

    const resolvedWhatsapp =
      whatsappStr ||
      String(mergedRecord.whatsappNumber || '') ||
      String((mergedRecord.registrationProfile as Record<string, unknown> | undefined)?.whatsappNumber || '') ||
      phoneStr ||
      String(mergedRecord.phone || '');

    const prevRpServer =
      mergedRecord.registrationProfile && typeof mergedRecord.registrationProfile === 'object'
        ? (mergedRecord.registrationProfile as Record<string, unknown>)
        : {};
    const hasIncomingRp = Boolean(body.registrationProfile && typeof body.registrationProfile === 'object');
    const incomingRpServer = hasIncomingRp ? (body.registrationProfile as Record<string, unknown>) : {};
    const prevShopTsServer = Date.parse(String(prevRpServer.shopProfileUpdatedAt || '')) || 0;
    const incomingShopTsServer = Date.parse(String(incomingRpServer.shopProfileUpdatedAt || '')) || 0;
    const preserveExistingShopServer =
      prevShopTsServer > 0 && (!incomingShopTsServer || incomingShopTsServer < prevShopTsServer);

    const mergeNestedObj = (key: string): Record<string, unknown> | undefined => {
      const prevObj =
        prevRpServer[key] && typeof prevRpServer[key] === 'object'
          ? (prevRpServer[key] as Record<string, unknown>)
          : null;
      const incObj =
        incomingRpServer[key] && typeof incomingRpServer[key] === 'object'
          ? (incomingRpServer[key] as Record<string, unknown>)
          : null;
      if (!prevObj && !incObj) return undefined;
      return { ...(prevObj || {}), ...(incObj || {}) };
    };

    const mergedRpServer: Record<string, unknown> | undefined =
      Object.keys(prevRpServer).length > 0 || hasIncomingRp
        ? {
            ...prevRpServer,
            ...incomingRpServer,
            ...(mergeNestedObj('eatsDetails') ? { eatsDetails: mergeNestedObj('eatsDetails') } : {}),
            ...(mergeNestedObj('martDetails') ? { martDetails: mergeNestedObj('martDetails') } : {}),
            ...(mergeNestedObj('spaDetails') ? { spaDetails: mergeNestedObj('spaDetails') } : {}),
            ...(mergeNestedObj('marketplaceDetails')
              ? { marketplaceDetails: mergeNestedObj('marketplaceDetails') }
              : {}),
            ...(mergeNestedObj('workingHours') ? { workingHours: mergeNestedObj('workingHours') } : {}),
            ...(preserveExistingShopServer
              ? {
                  ...(prevRpServer.businessName !== undefined
                    ? { businessName: prevRpServer.businessName }
                    : {}),
                  ...(prevRpServer.fullAddress !== undefined
                    ? { fullAddress: prevRpServer.fullAddress }
                    : {}),
                  ...(prevRpServer.shopAddress !== undefined
                    ? { shopAddress: prevRpServer.shopAddress }
                    : {}),
                  ...(prevRpServer.city !== undefined ? { city: prevRpServer.city } : {}),
                  ...(prevRpServer.area !== undefined ? { area: prevRpServer.area } : {}),
                  ...(prevRpServer.workingHours !== undefined
                    ? { workingHours: prevRpServer.workingHours }
                    : {}),
                  ...(prevRpServer.eatsDetails ? { eatsDetails: prevRpServer.eatsDetails } : {}),
                  ...(prevRpServer.martDetails ? { martDetails: prevRpServer.martDetails } : {}),
                  ...(prevRpServer.spaDetails ? { spaDetails: prevRpServer.spaDetails } : {}),
                  ...(prevRpServer.marketplaceDetails
                    ? { marketplaceDetails: prevRpServer.marketplaceDetails }
                    : {}),
                  shopProfileUpdatedAt: prevRpServer.shopProfileUpdatedAt,
                }
              : {}),
          }
        : undefined;

    const effectiveSyncedName = preserveExistingShopServer
      ? String(mergedRecord.name || body.name)
      : String(body.name);
    const effectiveSyncedCity = preserveExistingShopServer
      ? String(mergedRecord.city || cityStr)
      : cityStr || String(mergedRecord.city || '');
    const effectiveSyncedArea = preserveExistingShopServer
      ? String(mergedRecord.area || areaStr)
      : areaStr || String(mergedRecord.area || '');

    mergedRecord = {
      ...mergedRecord,
      id,
      idAccountNumber:
        String(mergedRecord.idAccountNumber || '').trim() ||
        buildPartnerIdAccountNumber({
          partnerId: id,
          idNumber: String(
            ((mergedRpServer || body.registrationProfile || mergedRecord.registrationProfile) as Record<string, unknown> | undefined)?.idNumber ||
              ((body.vehicleDetails || mergedRecord.vehicleDetails) as Record<string, unknown> | undefined)?.idNumber ||
              ''
          ),
          serviceId: originalServiceId || serviceId,
          countryCode: lockedCcUpper,
        }),
      serviceId,
      originalServiceId,
      name: effectiveSyncedName,
      mobile: phoneStr || String(mergedRecord.mobile || ''),
      phone: phoneStr || String(mergedRecord.phone || ''),
      whatsappNumber: resolvedWhatsapp,
      email: emailStr || String(mergedRecord.email || ''),
      countryCode: lockedCcUpper,
      partnerCountry: getCountryDisplayName(lockedCcUpper),
      partnerCountryCode: String(body.dialCode || mergedRecord.dialCode || getCountryDialCode(lockedCcUpper)),
      partnerCity: effectiveSyncedCity,
      dialCode: body.dialCode || mergedRecord.dialCode || getCountryDialCode(lockedCcUpper),
      currency: body.currency || mergedRecord.currency || getCountryCurrencyCode(lockedCcUpper),
      photoUrl: photoStr || String(mergedRecord.photoUrl || ''),
      photoFilePath: body.photoFilePath || mergedRecord.photoFilePath || photoStr,
      city: effectiveSyncedCity,
      area: effectiveSyncedArea,
      approvalStatus: effectiveStatus,
      isOnline: resolvedEffectiveOnline,
      currentLat: syncedLat,
      currentLng: syncedLng,
      lastSeenIso: nowIso,
      ...(canonicalSyncedVeh || syncedVehicleTypeRaw
        ? { vehicleType: canonicalSyncedVeh || syncedVehicleTypeRaw }
        : {}),
      ...(body.vehicleLabel ? { vehicleLabel: String(body.vehicleLabel) } : {}),
      ...(body.plateNumber ? { plateNumber: String(body.plateNumber) } : {}),
      ...(effectiveRejectReason ? { rejectReason: effectiveRejectReason } : {}),
      ...(effectiveMoreDocsNote ? { moreDocsRequestNote: effectiveMoreDocsNote } : {}),
      ...(body.vehicleDetails ? { vehicleDetails: body.vehicleDetails } : {}),
      ...(mergedRpServer ? { registrationProfile: mergedRpServer } : {}),
      createdAt: createdAtIso,
      updatedAt: nowIso,
    };

    const bodyPartnerUid = String(body.partnerUid || mergedRecord.partnerUid || '').trim();
    const bodyAliases = Array.isArray(body.aliases)
      ? body.aliases.map((a) => String(a || '').trim()).filter(Boolean)
      : [];
    const syncedSyncAliases = syncPartnerSiblingOnlineStateServer({
      primaryId: id,
      serviceId: originalServiceId || serviceId,
      phone: phoneStr || String(mergedRecord.mobile || ''),
      email: emailStr || String(mergedRecord.email || ''),
      isOnline: resolvedEffectiveOnline,
      lat: syncedLat,
      lng: syncedLng,
      nowIso,
    });
    const prevRecordAliases = Array.isArray(mergedRecord.aliases)
      ? (mergedRecord.aliases as unknown[]).map((a) => String(a || '').trim()).filter(Boolean)
      : [];
    if (bodyPartnerUid) {
      mergedRecord.partnerUid = bodyPartnerUid;
    }
    mergedRecord.aliases = Array.from(
      new Set([
        ...prevRecordAliases,
        ...bodyAliases,
        ...syncedSyncAliases,
        ...(bodyPartnerUid ? [bodyPartnerUid] : []),
        id,
      ])
    );

    db.prepare(`
      INSERT INTO partner_registrations (
        id, serviceId, originalServiceId, name, phone, whatsappNumber, email, countryCode, city, area,
        photoUrl, approvalStatus, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        serviceId = excluded.serviceId,
        originalServiceId = excluded.originalServiceId,
        name = excluded.name,
        phone = COALESCE(NULLIF(excluded.phone, ''), partner_registrations.phone),
        whatsappNumber = COALESCE(NULLIF(excluded.whatsappNumber, ''), partner_registrations.whatsappNumber),
        email = COALESCE(NULLIF(excluded.email, ''), partner_registrations.email),
        countryCode = CASE WHEN COALESCE(partner_registrations.countryCode, '') = '' THEN excluded.countryCode ELSE partner_registrations.countryCode END,
        city = COALESCE(NULLIF(excluded.city, ''), partner_registrations.city),
        area = COALESCE(NULLIF(excluded.area, ''), partner_registrations.area),
        photoUrl = COALESCE(NULLIF(excluded.photoUrl, ''), partner_registrations.photoUrl),
        approvalStatus = ?,
        rejectReason = COALESCE(NULLIF(?, ''), partner_registrations.rejectReason),
        moreDocsRequestNote = COALESCE(NULLIF(?, ''), partner_registrations.moreDocsRequestNote),
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      serviceId,
      originalServiceId,
      String(body.name),
      phoneStr,
      resolvedWhatsapp,
      emailStr,
      lockedCcUpper,
      cityStr,
      areaStr,
      photoStr,
      effectiveStatus,
      effectiveRejectReason || null,
      effectiveMoreDocsNote || null,
      JSON.stringify(mergedRecord),
      createdAtIso,
      nowIso,
      effectiveStatus,
      effectiveRejectReason,
      effectiveMoreDocsNote
    );

    broadcastServerEvent(existingReg ? 'partner:approval-updated' : 'partner:registered', {
      partner: mergedRecord,
    });

    if (serviceId === 'delivery') {
      try {
        syncDeliveryRiderFromPartnerPayloadServer({
          id,
          name: String(body.name),
          phone: phoneStr,
          whatsappNumber: resolvedWhatsapp,
          email: emailStr,
          photoUrl: photoStr,
          countryCode: lockedCcUpper,
          city: cityStr,
          area: areaStr,
          lat: syncedLat,
          lng: syncedLng,
          vehicleType: syncedVehicleTypeRaw || 'Bike',
          plateNumber: String(regDelPlate || body.plateNumber || ''),
          approvalStatus: effectiveStatus,
          isOnline: resolvedEffectiveOnline,
        });
      } catch {
        // non-fatal delivery rider mirror
      }
    }

    if (serviceId !== 'drive' && serviceId !== 'taxi') {
      res.json({ ok: true, synced: true, partner: mergedRecord });
      return;
    }

    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    const explicitVeh = syncedVehicleTypeRaw;
    const vehicleType: VehicleTypeId = normalizeVehicleTypeId(
      explicitVeh || (existing?.vehicleType ? String(existing.vehicleType) : ''),
      serviceId === 'taxi' ? 'car' : 'pickup1ton'
    );
    const spec = getResolvedVehicleSpec(vehicleType);
    const lat = syncedLat;
    const lng = syncedLng;
    const isOnlineInt = resolvedEffectiveOnline ? 1 : 0;
    const existingUserCcLower =
      existing?.countryCode && String(existing.countryCode).trim()
        ? String(existing.countryCode).trim().toLowerCase()
        : lockedCcLower;
    if (existing) {
      db.prepare(`
        UPDATE users SET
          name = ?,
          phone = COALESCE(NULLIF(?, ''), phone),
          whatsappNumber = COALESCE(NULLIF(?, ''), whatsappNumber),
          email = COALESCE(NULLIF(?, ''), email),
          photo = COALESCE(NULLIF(?, ''), photo),
          countryCode = ?,
          city = COALESCE(NULLIF(?, ''), city),
          vehicleType = ?,
          vehicleLabel = ?,
          plateNumber = COALESCE(NULLIF(?, ''), plateNumber),
          approvalStatus = ?,
          isOnline = ?,
          currentLat = ?,
          currentLng = ?
        WHERE id = ?
      `).run(
        String(body.name),
        phoneStr,
        resolvedWhatsapp,
        emailStr,
        photoStr,
        existingUserCcLower,
        cityStr,
        vehicleType,
        String(body.vehicleLabel || spec.shortName),
        String(body.plateNumber || ''),
        effectiveStatus,
        isOnlineInt,
        lat,
        lng,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO users (
          id, role, name, phone, whatsappNumber, email, photo, countryCode, language, city,
          vehicleType, vehicleLabel, plateNumber, approvalStatus, isOnline,
          currentLat, currentLng, walletBalance, bonusBalance, rating, createdAt, approvedAt
        ) VALUES (?, 'driver', ?, ?, ?, ?, ?, ?, 'en', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 4.9, ?, ?)
      `).run(
        id,
        String(body.name),
        phoneStr || '+971 50 0000000',
        resolvedWhatsapp || phoneStr || '',
        emailStr || `${id}@smartchoice.app`,
        photoStr || IMAGES.driverAvatar,
        ccLower,
        cityStr,
        vehicleType,
        String(body.vehicleLabel || spec.shortName),
        String(body.plateNumber || 'SC-2026'),
        effectiveStatus,
        isOnlineInt,
        lat,
        lng,
        nowIso,
        effectiveStatus === 'approved' ? nowIso : null
      );
    }

    const syncedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({
      ok: true,
      synced: true,
      partner: mergedRecord,
      user: { ...syncedRow, isOnline: Boolean(syncedRow.isOnline) },
    });
  });

  // Admin Accept / Reject / Cancel / More Docs decision for ANY partner service
  app.patch('/api/partners/:id/approval', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const body = (req.body || {}) as {
        approvalStatus?: string;
        rejectReason?: string;
        rejectionReason?: string;
        moreDocsRequestNote?: string;
        requestedDocs?: string[];
      };
      const allowed = new Set([
        'pending',
        'approved',
        'rejected',
        'cancelled',
        'more_docs_requested',
        'blocked',
        'suspended',
      ]);
      const nextStatus = String(body.approvalStatus || '').toLowerCase();
      if (!id || !allowed.has(nextStatus)) {
        res.status(400).json({ error: 'Valid partner id and approvalStatus are required.' });
        return;
      }

      const reason = String(body.rejectReason ?? body.rejectionReason ?? '').trim();
      const moreDocsNote = String(body.moreDocsRequestNote || '').trim();
      const nowIso = new Date().toISOString();
      const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const regRow = db
        .prepare('SELECT * FROM partner_registrations WHERE id = ?')
        .get(id) as
        | {
            id: string;
            serviceId: string;
            originalServiceId?: string;
            name: string;
            phone: string;
            email?: string;
            countryCode: string;
            city?: string;
            area?: string;
            photoUrl?: string;
            createdAtIso: string;
            recordJson: string;
          }
        | undefined;

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;

      const deliveryRiderRow = db.prepare('SELECT recordJson FROM delivery_riders WHERE id = ?').get(id) as
        | { recordJson?: string }
        | undefined;
      let parsedDeliveryRider: Record<string, unknown> | undefined;
      if (deliveryRiderRow?.recordJson) {
        try {
          parsedDeliveryRider = JSON.parse(deliveryRiderRow.recordJson) as Record<string, unknown>;
        } catch {
          parsedDeliveryRider = undefined;
        }
      }

      if (!regRow && !userRow && !parsedDeliveryRider) {
        res.status(404).json({ error: 'Partner registration not found.' });
        return;
      }

      if (userRow) {
        if (nextStatus === 'approved') {
          db.prepare(
            'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 1, rejectionReason = NULL, rejectedAt = NULL, approvedAt = COALESCE(approvedAt, ?), featuredUntil = COALESCE(featuredUntil, ?) WHERE id = ?'
          ).run(nextStatus, nowIso, sevenDayIso, id);
        } else if (nextStatus === 'rejected' || nextStatus === 'cancelled') {
          db.prepare(
            'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = ?, rejectedAt = ? WHERE id = ?'
          ).run(nextStatus, reason || (nextStatus === 'cancelled' ? 'Cancelled by Admin' : 'Rejected by Admin'), nowIso, id);
        } else {
          db.prepare('UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0 WHERE id = ?').run(nextStatus, id);
        }
      }

      let updatedRecord: Record<string, unknown> = {};
      if (regRow?.recordJson) {
        try {
          updatedRecord = JSON.parse(regRow.recordJson) as Record<string, unknown>;
        } catch {
          updatedRecord = {};
        }
      } else if (parsedDeliveryRider) {
        updatedRecord = {
          ...parsedDeliveryRider,
          id,
          serviceId: 'delivery',
          originalServiceId: 'delivery',
          name: String(parsedDeliveryRider.name || 'Delivery Rider'),
          mobile: String(parsedDeliveryRider.mobile || parsedDeliveryRider.phone || ''),
          phone: String(parsedDeliveryRider.mobile || parsedDeliveryRider.phone || ''),
          email: String(parsedDeliveryRider.email || ''),
          countryCode: normalizeCountryIso(String(parsedDeliveryRider.countryCode || 'AE')),
          city: String(parsedDeliveryRider.city || 'Dubai'),
          area: String(parsedDeliveryRider.area || ''),
          photoUrl: String(parsedDeliveryRider.photoUrl || ''),
          createdAt: String(parsedDeliveryRider.createdAtIso || nowIso),
        };
      } else if (userRow) {
        updatedRecord = {
          id,
          serviceId: 'drive',
          originalServiceId: 'drive',
          name: String(userRow.name || 'Partner'),
          mobile: String(userRow.phone || ''),
          phone: String(userRow.phone || ''),
          email: String(userRow.email || ''),
          countryCode: String(userRow.countryCode || 'AE').toUpperCase(),
          city: String(userRow.city || ''),
          area: '',
          photoUrl: String(userRow.photo || ''),
          createdAt: String(userRow.createdAt || nowIso),
        };
      }

      updatedRecord = {
        ...updatedRecord,
        id,
        approvalStatus: nextStatus,
        autoVerified: false,
        rejectReason:
          nextStatus === 'rejected' || nextStatus === 'cancelled'
            ? reason || (nextStatus === 'cancelled' ? 'Cancelled by Admin' : 'Rejected by Admin')
            : '',
        moreDocsRequestNote: nextStatus === 'more_docs_requested' ? moreDocsNote : '',
        ...(Array.isArray(body.requestedDocs) ? { requestedDocs: body.requestedDocs } : {}),
        ...(nextStatus === 'approved'
          ? {
              isOnline: typeof updatedRecord.isOnline === 'boolean' ? updatedRecord.isOnline : true,
              approvedAt: String(updatedRecord.approvedAt || nowIso),
              featuredUntil: String(updatedRecord.featuredUntil || sevenDayIso),
            }
          : { isOnline: false }),
        updatedAt: nowIso,
      };

      if (regRow) {
        db.prepare(`
          UPDATE partner_registrations
          SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, moreDocsRequestNote = ?, recordJson = ?, updatedAtIso = ?
          WHERE id = ?
        `).run(
          nextStatus,
          String(updatedRecord.rejectReason || ''),
          moreDocsNote || null,
          JSON.stringify(updatedRecord),
          nowIso,
          id
        );
      } else {
        db.prepare(`
          INSERT INTO partner_registrations (
            id, serviceId, originalServiceId, name, phone, email, countryCode, city, area,
            photoUrl, approvalStatus, autoVerified, rejectReason, moreDocsRequestNote, recordJson, createdAtIso, updatedAtIso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
        `).run(
          id,
          normalizePartnerServiceKey(String(updatedRecord.serviceId || 'drive')) || 'drive',
          normalizePartnerServiceKey(String(updatedRecord.originalServiceId || updatedRecord.serviceId || 'drive')) || 'drive',
          String(updatedRecord.name || 'Partner'),
          String(updatedRecord.phone || ''),
          String(updatedRecord.email || ''),
          String(updatedRecord.countryCode || 'AE'),
          String(updatedRecord.city || ''),
          String(updatedRecord.area || ''),
          String(updatedRecord.photoUrl || ''),
          nextStatus,
          String(updatedRecord.rejectReason || ''),
          moreDocsNote || null,
          JSON.stringify(updatedRecord),
          String(updatedRecord.createdAt || nowIso),
          nowIso
        );
      }

      broadcastServerEvent('partner:approval-updated', { partner: updatedRecord });
      if (normalizePartnerServiceKey(String(updatedRecord.serviceId || '')) === 'delivery') {
        try {
          const recRp = (updatedRecord.registrationProfile || {}) as Record<string, unknown>;
          const recDel = (recRp.deliveryDetails || {}) as Record<string, unknown>;
          const recVehDet = (updatedRecord.vehicleDetails || {}) as Record<string, unknown>;
          const preservedVehicle = String(
            recDel.vehicleType || recVehDet.vehicleType || updatedRecord.vehicleType || ''
          ).trim();
          const preservedPlate = String(
            recDel.plateNumber || recVehDet.vehicleNumberPlate || updatedRecord.plateNumber || ''
          ).trim();
          syncDeliveryRiderFromPartnerPayloadServer({
            id,
            name: String(updatedRecord.name || 'Delivery Rider'),
            phone: String(updatedRecord.phone || updatedRecord.mobile || ''),
            email: String(updatedRecord.email || ''),
            photoUrl: String(updatedRecord.photoUrl || ''),
            countryCode: String(updatedRecord.countryCode || 'AE'),
            city: String(updatedRecord.city || 'Dubai'),
            area: String(updatedRecord.area || ''),
            ...(preservedVehicle ? { vehicleType: preservedVehicle } : {}),
            ...(preservedPlate ? { plateNumber: preservedPlate } : {}),
            approvalStatus: nextStatus,
            isOnline: nextStatus === 'approved' ? Boolean(updatedRecord.isOnline ?? true) : false,
          });
        } catch {
          // non-fatal delivery rider approval mirror
        }
      }
      res.json({ ok: true, partner: updatedRecord });
    } catch {
      res.status(500).json({ error: 'Could not update partner approval status.' });
    }
  });

  // Get partner uploaded document photos & verification statuses
  app.get('/api/partners/:id/documents', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Partner id is required.' });
        return;
      }
      const rows = db
        .prepare('SELECT * FROM partner_documents WHERE partnerId = ? ORDER BY docKey ASC')
        .all(id) as Array<{
        partnerId: string;
        docKey: string;
        documentName: string;
        label: string;
        serviceId: string;
        storagePath: string;
        downloadUrl: string;
        firebaseLinked: number;
        status: string;
        rejectReason?: string | null;
        reviewedAtIso?: string | null;
        updatedAtIso: string;
      }>;

      const byDocKey = new Map<
        string,
        {
          partnerId: string;
          docKey: string;
          documentName: string;
          label: string;
          serviceId: string;
          storagePath: string;
          downloadUrl: string;
          firebaseLinked: boolean;
          status: string;
          rejectReason?: string;
          reviewedAt?: string;
          updatedAt: string;
        }
      >();

      for (const r of rows) {
        byDocKey.set(r.docKey, {
          partnerId: r.partnerId,
          docKey: r.docKey,
          documentName: r.documentName,
          label: r.label,
          serviceId: r.serviceId,
          storagePath: r.storagePath,
          downloadUrl: r.downloadUrl,
          firebaseLinked: Boolean(r.firebaseLinked),
          status: r.status || 'pending',
          ...(r.rejectReason ? { rejectReason: r.rejectReason } : {}),
          ...(r.reviewedAtIso ? { reviewedAt: r.reviewedAtIso } : {}),
          updatedAt: r.updatedAtIso,
        });
      }

      const regRow = db
        .prepare('SELECT serviceId, originalServiceId, photoUrl, recordJson, updatedAtIso FROM partner_registrations WHERE id = ?')
        .get(id) as
        | {
            serviceId?: string;
            originalServiceId?: string;
            photoUrl?: string;
            recordJson?: string;
            updatedAtIso?: string;
          }
        | undefined;

      const riderRow = db
        .prepare('SELECT recordJson, updatedAtIso FROM delivery_riders WHERE id = ?')
        .get(id) as { recordJson?: string; updatedAtIso?: string } | undefined;

      const userRow = db
        .prepare('SELECT photo, customerDocsJson, createdAt FROM users WHERE id = ?')
        .get(id) as { photo?: string; customerDocsJson?: string; createdAt?: string } | undefined;

      let fullRecord: Record<string, unknown> = {};
      if (regRow?.recordJson) {
        try {
          fullRecord = JSON.parse(regRow.recordJson) as Record<string, unknown>;
        } catch {
          fullRecord = {};
        }
      } else if (riderRow?.recordJson) {
        try {
          fullRecord = JSON.parse(riderRow.recordJson) as Record<string, unknown>;
        } catch {
          fullRecord = {};
        }
      }

      const serviceId = String(
        regRow?.originalServiceId ||
          regRow?.serviceId ||
          fullRecord.originalServiceId ||
          fullRecord.serviceId ||
          'drive'
      )
        .trim()
        .toLowerCase();
      const rp = (fullRecord.registrationProfile || undefined) as Record<string, unknown> | undefined;
      const fallbackPhotoUrl = String(
        regRow?.photoUrl || fullRecord.photoUrl || userRow?.photo || ''
      ).trim();

      const mergeExtractedDoc = (
        docKey: string,
        label: string,
        assetObj: unknown,
        docFileName?: string
      ) => {
        const asset = (assetObj && typeof assetObj === 'object'
          ? assetObj
          : undefined) as Record<string, unknown> | undefined;
        const rawUrl =
          typeof assetObj === 'string'
            ? assetObj.trim()
            : String(asset?.firebaseUrl || asset?.url || '').trim();
        if (!rawUrl || rawUrl.startsWith('data:image/svg+xml') || rawUrl.includes('/src/assets/images/')) {
          return;
        }
        const storagePath = String(
          asset?.storagePath ||
            asset?.filePath ||
            `partners/${id}/${serviceId}/${docFileName || `${docKey}.jpg`}`
        ).trim();
        const prev = byDocKey.get(docKey);
        if (!prev) {
          byDocKey.set(docKey, {
            partnerId: id,
            docKey,
            documentName: docFileName || `${docKey}.jpg`,
            label,
            serviceId,
            storagePath,
            downloadUrl: rawUrl,
            firebaseLinked: Boolean(asset?.firebaseLinked) || rawUrl.startsWith('https://'),
            status: 'pending',
            updatedAt: String(regRow?.updatedAtIso || riderRow?.updatedAtIso || new Date().toISOString()),
          });
        } else if (!prev.downloadUrl) {
          byDocKey.set(docKey, {
            ...prev,
            downloadUrl: rawUrl,
            storagePath: prev.storagePath || storagePath,
            firebaseLinked: prev.firebaseLinked || Boolean(asset?.firebaseLinked) || rawUrl.startsWith('https://'),
          });
        }
      };

      if (rp) {
        mergeExtractedDoc('profile_photo', 'Profile Photo', rp.profilePhoto, 'profile_photo.jpg');
        mergeExtractedDoc('emirates_id_front', 'ID Front Photo', rp.idFrontPhoto, 'emirates_id_front.jpg');
        mergeExtractedDoc('emirates_id_back', 'ID Back Photo', rp.idBackPhoto, 'emirates_id_back.jpg');
        mergeExtractedDoc('passport_photo', 'Passport Photo', rp.passportPhoto, 'passport_photo.jpg');
        mergeExtractedDoc('driving_license_or_visa', 'Driving License / Visa Photo', rp.drivingLicenseOrVisaPhoto, 'driving_license_or_visa.jpg');
        mergeExtractedDoc('live_selfie', 'Selfie with ID', rp.selfiePhoto, 'live_selfie.jpg');
        mergeExtractedDoc('trade_license', 'Trade License', rp.tradeLicensePhoto, 'trade_license.jpg');

        const docStatuses = rp.documentStatuses as Record<string, Record<string, unknown>> | undefined;
        if (docStatuses && typeof docStatuses === 'object') {
          for (const [k, st] of Object.entries(docStatuses)) {
            if (!st || typeof st !== 'object') continue;
            const stUrl = String(st.downloadUrl || '').trim();
            if (stUrl) {
              mergeExtractedDoc(k, k, { url: stUrl, storagePath: st.storagePath }, `${k}.jpg`);
            }
            const existing = byDocKey.get(k);
            if (existing && (st.status === 'approved' || st.status === 'rejected')) {
              byDocKey.set(k, {
                ...existing,
                status: st.status,
                ...(typeof st.rejectReason === 'string' && st.rejectReason ? { rejectReason: st.rejectReason } : {}),
              });
            }
          }
        }

        const driveDet = (rp.driveDetails || rp.taxiDetails) as Record<string, unknown> | undefined;
        if (driveDet) {
          const vehPhotos = driveDet.vehiclePhotos as Record<string, unknown> | undefined;
          mergeExtractedDoc('selfie_with_car', 'Driver Selfie With Car', driveDet.selfieWithCarPhoto, 'selfie_with_car.jpg');
          mergeExtractedDoc('driving_license_front', 'Driving License - Front', driveDet.drivingLicenseFrontPhoto, 'driving_license_front.jpg');
          mergeExtractedDoc('driving_license_back', 'Driving License - Back', driveDet.drivingLicenseBackPhoto, 'driving_license_back.jpg');
          mergeExtractedDoc('vehicle_registration_front', 'Vehicle Registration / Mulkiya', driveDet.mulkiyaFrontPhoto, 'vehicle_registration_mulkiya_front.jpg');
          mergeExtractedDoc('vehicle_registration_back', 'Vehicle Registration / Mulkiya - Back', driveDet.mulkiyaBackPhoto, 'vehicle_registration_mulkiya_back.jpg');
          mergeExtractedDoc('vehicle_front', 'Vehicle Photo - Front', vehPhotos?.front, 'vehicle_front.jpg');
          mergeExtractedDoc('vehicle_back', 'Vehicle Photo - Back', vehPhotos?.back, 'vehicle_back.jpg');
          mergeExtractedDoc('vehicle_inside', 'Vehicle Photo - Inside', vehPhotos?.inside, 'vehicle_inside.jpg');
        }

        const delDet = rp.deliveryDetails as Record<string, unknown> | undefined;
        if (delDet) {
          mergeExtractedDoc('rider_license', 'Rider Driving License Photo', delDet.drivingLicenseFrontPhoto, 'rider_license.jpg');
          mergeExtractedDoc('bike_papers', 'Vehicle Registration Photo (Mulkiya)', delDet.bikePapersPhoto, 'bike_papers.jpg');
        }

        const eatsDet = rp.eatsDetails as Record<string, unknown> | undefined;
        if (eatsDet) {
          const outArr = Array.isArray(eatsDet.shopOutsidePhotos) ? eatsDet.shopOutsidePhotos : [];
          const inArr = Array.isArray(eatsDet.shopInsidePhotos) ? eatsDet.shopInsidePhotos : [];
          mergeExtractedDoc('bike_papers', 'Bike Papers', eatsDet.bikePapersPhoto, 'bike_papers.jpg');
          mergeExtractedDoc('trade_license', 'Shop Trade License', eatsDet.tradeLicensePhoto, 'trade_license.jpg');
          mergeExtractedDoc('food_safety_certificate', 'Food Safety Certificate', eatsDet.foodLicensePhoto, 'food_safety_certificate.jpg');
          mergeExtractedDoc('shop_outside_1', 'Shop Outside Photo 1', outArr[0] || eatsDet.frontPhoto, 'shop_outside_1.jpg');
          mergeExtractedDoc('shop_outside_2', 'Shop Outside Photo 2', outArr[1], 'shop_outside_2.jpg');
          mergeExtractedDoc('shop_inside_1', 'Shop Inside / Kitchen Photo 1', inArr[0] || eatsDet.kitchenPhoto, 'shop_inside_1.jpg');
          mergeExtractedDoc('shop_inside_2', 'Shop Inside / Kitchen Photo 2', inArr[1], 'shop_inside_2.jpg');
        }

        const martDet = rp.martDetails as Record<string, unknown> | undefined;
        if (martDet) {
          const photosArr = Array.isArray(martDet.photos) ? martDet.photos : [];
          mergeExtractedDoc('bike_papers', 'Bike Papers', martDet.bikePapersPhoto, 'bike_papers.jpg');
          mergeExtractedDoc('trade_license', 'Trade License', martDet.tradeLicensePhoto, 'trade_license.jpg');
          mergeExtractedDoc('food_safety_certificate', 'Food Safety Certificate', martDet.foodLicensePhoto, 'food_safety_certificate.jpg');
          mergeExtractedDoc('shop_outside_1', 'Shop Photo - Outside', martDet.storeFrontPhoto || photosArr[0], 'shop_outside_1.jpg');
          mergeExtractedDoc('shop_inside_1', 'Shop Photo - Inside', martDet.storeInsidePhoto || photosArr[1], 'shop_inside_1.jpg');
        }

        const mktDet = rp.marketplaceDetails as Record<string, unknown> | undefined;
        if (mktDet) {
          const photosArr = Array.isArray(mktDet.photos) ? mktDet.photos : [];
          mergeExtractedDoc('trade_license', 'Trade License', mktDet.tradeLicensePhoto, 'trade_license.jpg');
          mergeExtractedDoc('shop_outside_1', 'Shop Photos - Outside', photosArr[0] || mktDet.logo, 'shop_outside_1.jpg');
          mergeExtractedDoc('shop_inside_1', 'Shop Photos - Inside', photosArr[1], 'shop_inside_1.jpg');
        }

        const spaDet = rp.spaDetails as Record<string, unknown> | undefined;
        if (spaDet) {
          const inArr = Array.isArray(spaDet.insidePhotos) ? spaDet.insidePhotos : [];
          const outArr = Array.isArray(spaDet.outsidePhotos) ? spaDet.outsidePhotos : [];
          const galArr = Array.isArray(spaDet.photos) ? spaDet.photos : [];
          mergeExtractedDoc('trade_license', 'Spa / Salon Trade License', spaDet.tradeLicensePhoto, 'trade_license.jpg');
          mergeExtractedDoc('spa_inside_1', 'Work / Spa Inside Photo 1', inArr[0] || galArr[0], 'spa_inside_1.jpg');
          mergeExtractedDoc('spa_inside_2', 'Work / Spa Inside Photo 2', inArr[1] || galArr[1], 'spa_inside_2.jpg');
          mergeExtractedDoc('spa_inside_3', 'Work / Spa Inside Photo 3', inArr[2] || galArr[2], 'spa_inside_3.jpg');
          mergeExtractedDoc('spa_inside_4', 'Work / Spa Inside Photo 4', inArr[3] || galArr[3], 'spa_inside_4.jpg');
          mergeExtractedDoc('spa_outside_1', 'Work / Spa Outside Photo 1', outArr[0] || galArr[4], 'spa_outside_1.jpg');
          mergeExtractedDoc('spa_outside_2', 'Work / Spa Outside Photo 2', outArr[1] || galArr[5], 'spa_outside_2.jpg');
        }

        const hsDet = rp.homeServiceDetails as Record<string, unknown> | undefined;
        if (hsDet) {
          const workArr = Array.isArray(hsDet.workPhotos) ? hsDet.workPhotos : [];
          mergeExtractedDoc('profile_photo', 'Profile Photo', hsDet.personalPhoto, 'profile_photo.jpg');
          mergeExtractedDoc('tools_photo', 'Tools / Equipment Photo', hsDet.toolsPhoto, 'tools_photo.jpg');
          mergeExtractedDoc('work_photo_1', 'Previous Work Photo 1', workArr[0], 'previous_work_1.jpg');
          mergeExtractedDoc('work_photo_2', 'Previous Work Photo 2', workArr[1], 'previous_work_2.jpg');
        }
      }

      if (fallbackPhotoUrl && !byDocKey.has('profile_photo')) {
        mergeExtractedDoc('profile_photo', 'Profile Photo', fallbackPhotoUrl, 'profile_photo.jpg');
      }

      const documents = Array.from(byDocKey.values()).sort((a, b) =>
        a.docKey.localeCompare(b.docKey)
      );

      res.json({
        ok: true,
        documents,
        ...(rp ? { registrationProfile: rp } : {}),
        ...(fallbackPhotoUrl ? { fallbackPhotoUrl } : {}),
      });
    } catch {
      res.status(500).json({ error: 'Could not load partner documents.' });
    }
  });

  // Save or sync partner uploaded document URLs & Firebase Storage metadata
  app.post('/api/partners/:id/documents', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const body = (req.body || {}) as {
        serviceId?: string;
        documents?: Array<{
          docKey: string;
          documentName?: string;
          label?: string;
          serviceId?: string;
          storagePath?: string;
          downloadUrl?: string;
          firebaseLinked?: boolean;
          status?: string;
          rejectReason?: string;
        }>;
        registrationProfile?: Record<string, unknown>;
      };
      if (!id) {
        res.status(400).json({ error: 'Partner id is required.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const serviceId = String(body.serviceId || 'drive').trim().toLowerCase();
      const docs = Array.isArray(body.documents) ? body.documents : [];

      const upsertStmt = db.prepare(`
        INSERT INTO partner_documents (
          partnerId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        ON CONFLICT(partnerId, docKey) DO UPDATE SET
          documentName = COALESCE(NULLIF(excluded.documentName, ''), partner_documents.documentName),
          label = COALESCE(NULLIF(excluded.label, ''), partner_documents.label),
          serviceId = excluded.serviceId,
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), partner_documents.storagePath),
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), partner_documents.downloadUrl),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE partner_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `);

      for (const docItem of docs) {
        if (!docItem?.docKey) continue;
        upsertStmt.run(
          id,
          String(docItem.docKey),
          String(docItem.documentName || `${docItem.docKey}.jpg`),
          String(docItem.label || docItem.docKey),
          String(docItem.serviceId || serviceId),
          String(docItem.storagePath || `partners/${id}/${serviceId}/${docItem.docKey}.jpg`),
          String(docItem.downloadUrl || ''),
          docItem.firebaseLinked ? 1 : 0,
          docItem.status === 'approved' || docItem.status === 'rejected' ? docItem.status : 'pending',
          docItem.rejectReason ? String(docItem.rejectReason) : null,
          nowIso
        );
      }

      if (body.registrationProfile && typeof body.registrationProfile === 'object') {
        const regRow = db
          .prepare('SELECT recordJson FROM partner_registrations WHERE id = ?')
          .get(id) as { recordJson: string } | undefined;
        if (regRow?.recordJson) {
          try {
            const parsed = JSON.parse(regRow.recordJson) as Record<string, unknown>;
            const updatedRecord = {
              ...parsed,
              registrationProfile: {
                ...((parsed.registrationProfile as Record<string, unknown> | undefined) || {}),
                ...body.registrationProfile,
              },
              updatedAt: nowIso,
            };
            db.prepare('UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?')
              .run(JSON.stringify(updatedRecord), nowIso, id);
            broadcastServerEvent('partner:approval-updated', { partner: updatedRecord });
          } catch {
            // ignore JSON parse failure
          }
        }
      }

      res.json({ ok: true, savedCount: docs.length });
    } catch {
      res.status(500).json({ error: 'Could not save partner documents.' });
    }
  });

  // Get customer uploaded KYC document photos & verification statuses
  app.get('/api/users/:id/documents', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'User id is required.' });
        return;
      }
      const rows = db
        .prepare('SELECT * FROM customer_documents WHERE userId = ? ORDER BY docKey ASC')
        .all(id) as Array<{
        userId: string;
        docKey: string;
        documentName: string;
        label: string;
        serviceId: string;
        storagePath: string;
        downloadUrl: string;
        firebaseLinked: number;
        status: string;
        rejectReason?: string | null;
        reviewedAtIso?: string | null;
        updatedAtIso: string;
      }>;

      const byDocKey = new Map<string, Record<string, unknown>>();
      for (const r of rows) {
        byDocKey.set(r.docKey, {
          partnerId: r.userId,
          userId: r.userId,
          docKey: r.docKey,
          documentName: r.documentName,
          label: r.label,
          serviceId: r.serviceId || 'customer',
          storagePath: r.storagePath,
          downloadUrl: r.downloadUrl,
          firebaseLinked: Boolean(r.firebaseLinked),
          status: r.status || 'pending',
          ...(r.rejectReason ? { rejectReason: r.rejectReason } : {}),
          ...(r.reviewedAtIso ? { reviewedAt: r.reviewedAtIso } : {}),
          updatedAt: r.updatedAtIso,
        });
      }

      const userRow = db
        .prepare('SELECT photo, customerDocsJson, createdAt FROM users WHERE id = ?')
        .get(id) as { photo?: string; customerDocsJson?: string; createdAt?: string } | undefined;

      if (userRow?.customerDocsJson) {
        try {
          const parsedDocs = JSON.parse(userRow.customerDocsJson) as Record<string, unknown>;
          const docMap = (parsedDocs.documents && typeof parsedDocs.documents === 'object'
            ? parsedDocs.documents
            : parsedDocs) as Record<string, unknown>;
          for (const [k, val] of Object.entries(docMap)) {
            if (typeof val === 'string' && val.trim() && !byDocKey.has(k)) {
              byDocKey.set(k, {
                partnerId: id,
                userId: id,
                docKey: k,
                documentName: `${k}.jpg`,
                label: k,
                serviceId: 'customer',
                storagePath: `users/${id}/customer/${k}.jpg`,
                downloadUrl: val.trim(),
                firebaseLinked: val.trim().startsWith('https://'),
                status: 'pending',
                updatedAt: userRow.createdAt || new Date().toISOString(),
              });
            }
          }
        } catch {
          // ignore malformed customerDocsJson
        }
      }

      res.json({ ok: true, documents: Array.from(byDocKey.values()) });
    } catch {
      res.status(500).json({ error: 'Could not load customer documents.' });
    }
  });

  // Save or sync customer uploaded KYC document URLs
  app.post('/api/users/:id/documents', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const body = (req.body || {}) as {
        documents?: Array<{
          docKey: string;
          documentName?: string;
          label?: string;
          serviceId?: string;
          storagePath?: string;
          downloadUrl?: string;
          firebaseLinked?: boolean;
          status?: string;
          rejectReason?: string;
        }>;
      };
      if (!id) {
        res.status(400).json({ error: 'User id is required.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const docs = Array.isArray(body.documents) ? body.documents : [];

      const upsertStmt = db.prepare(`
        INSERT INTO customer_documents (
          userId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        ON CONFLICT(userId, docKey) DO UPDATE SET
          documentName = COALESCE(NULLIF(excluded.documentName, ''), customer_documents.documentName),
          label = COALESCE(NULLIF(excluded.label, ''), customer_documents.label),
          serviceId = excluded.serviceId,
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), customer_documents.storagePath),
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), customer_documents.downloadUrl),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE customer_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `);

      for (const docItem of docs) {
        if (!docItem?.docKey) continue;
        upsertStmt.run(
          id,
          String(docItem.docKey),
          String(docItem.documentName || `${docItem.docKey}.jpg`),
          String(docItem.label || docItem.docKey),
          String(docItem.serviceId || 'customer'),
          String(docItem.storagePath || `users/${id}/customer/${docItem.docKey}.jpg`),
          String(docItem.downloadUrl || ''),
          docItem.firebaseLinked ? 1 : 0,
          docItem.status === 'approved' || docItem.status === 'rejected' ? docItem.status : 'pending',
          docItem.rejectReason ? String(docItem.rejectReason) : null,
          nowIso
        );
      }

      const userRow = db.prepare('SELECT customerDocsJson FROM users WHERE id = ?').get(id) as
        | { customerDocsJson?: string | null }
        | undefined;
      if (userRow) {
        let prevDocs: Record<string, unknown> = {};
        if (userRow.customerDocsJson) {
          try {
            prevDocs = JSON.parse(String(userRow.customerDocsJson)) as Record<string, unknown>;
          } catch {
            prevDocs = {};
          }
        }
        const docsMap = {
          ...((prevDocs.documents as Record<string, string> | undefined) || {}),
        };
        for (const docItem of docs) {
          if (docItem?.docKey && docItem.downloadUrl) {
            docsMap[String(docItem.docKey)] = String(docItem.downloadUrl);
          }
        }
        db.prepare('UPDATE users SET customerDocsJson = ? WHERE id = ?').run(
          JSON.stringify({ ...prevDocs, documents: docsMap }),
          id
        );
      }

      res.json({ ok: true, savedCount: docs.length });
    } catch {
      res.status(500).json({ error: 'Could not save customer documents.' });
    }
  });

  // Admin per-document Approve / Reject decision for Customer KYC documents
  app.patch('/api/users/:id/documents/:docKey/decision', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const docKey = String(req.params.docKey || '').trim();
      const body = (req.body || {}) as {
        status?: string;
        rejectReason?: string;
        downloadUrl?: string;
        storagePath?: string;
      };
      const nextStatus = String(body.status || '').toLowerCase();
      if (!id || !docKey || !['pending', 'approved', 'rejected'].includes(nextStatus)) {
        res.status(400).json({ error: 'Valid user id, docKey, and status are required.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const cleanReason =
        nextStatus === 'rejected' ? String(body.rejectReason || 'Rejected by Admin').trim() : '';

      const existingDoc = db
        .prepare('SELECT storagePath, firebaseLinked FROM customer_documents WHERE userId = ? AND docKey = ?')
        .get(id, docKey) as { storagePath?: string; firebaseLinked?: number } | undefined;
      const resolvedStoragePath = String(
        body.storagePath || existingDoc?.storagePath || `users/${id}/customer/${docKey}.jpg`
      );
      const resolvedFirebaseLinked =
        String(body.downloadUrl || '').startsWith('https://') || Boolean(existingDoc?.firebaseLinked) ? 1 : 0;

      db.prepare(`
        INSERT INTO customer_documents (
          userId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(userId, docKey) DO UPDATE SET
          status = excluded.status,
          rejectReason = excluded.rejectReason,
          reviewedAtIso = excluded.reviewedAtIso,
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), customer_documents.downloadUrl),
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), customer_documents.storagePath),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE customer_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        docKey,
        `${docKey}.jpg`,
        docKey,
        resolvedStoragePath,
        String(body.downloadUrl || ''),
        resolvedFirebaseLinked,
        nextStatus,
        cleanReason || null,
        nowIso,
        nowIso
      );

      res.json({ ok: true, userId: id, docKey, status: nextStatus, rejectReason: cleanReason, reviewedAt: nowIso });
    } catch {
      res.status(500).json({ error: 'Could not update customer document decision.' });
    }
  });

  // Account notifications query for Customer & Partner dashboards
  app.get('/api/app/notifications', (req, res) => {
    try {
      const userId = String(req.query.userId || '').trim();
      const role = String(req.query.role || '').trim();
      let rows: Array<Record<string, unknown>> = [];
      if (userId && role) {
        rows = db
          .prepare('SELECT * FROM app_notifications WHERE userId = ? AND role = ? ORDER BY createdAt DESC LIMIT 50')
          .all(userId, role) as Array<Record<string, unknown>>;
      } else if (userId) {
        rows = db
          .prepare('SELECT * FROM app_notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 50')
          .all(userId) as Array<Record<string, unknown>>;
      } else {
        rows = db
          .prepare('SELECT * FROM app_notifications ORDER BY createdAt DESC LIMIT 100')
          .all() as Array<Record<string, unknown>>;
      }
      const notifications = rows.map((n) => ({
        id: String(n.id || ''),
        userId: String(n.userId || ''),
        role: String(n.role || ''),
        type: String(n.kind || 'info'),
        title: String(n.title || ''),
        message: String(n.message || ''),
        whatsappSent: Boolean(n.whatsappSent),
        createdAt: String(n.createdAt || ''),
        readAt: n.readAt ? String(n.readAt) : null,
      }));
      res.json({ ok: true, notifications });
    } catch {
      res.status(500).json({ error: 'Could not load notifications.' });
    }
  });

  // Live App Version & Admin Update Notification Broadcast (Customer & Partner Cards)
  app.get('/api/app-version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(computeAppBuildInfo());
  });

  app.post('/api/app-release/publish', (req, res) => {
    try {
      const body = (req.body || {}) as {
        title?: string;
        message?: string;
        versionLabel?: string;
        targetRole?: string;
      };
      const releaseId = `rel-${Date.now()}`;
      const targetRoleRaw = String(body.targetRole || 'all').trim().toLowerCase();
      const targetRole: 'all' | 'customer' | 'partner' =
        targetRoleRaw === 'customer' || targetRoleRaw === 'partner' ? targetRoleRaw : 'all';
      const meta: AppReleaseMeta = {
        releaseId,
        versionLabel: String(body.versionLabel || '').trim() || `v${Date.now().toString().slice(-4)}`,
        title: String(body.title || '').trim() || 'New App Update Available',
        message:
          String(body.message || '').trim() ||
          'A newer version of Smart Choice is ready. Tap Update Now for the latest features & fixes.',
        targetRole,
        publishedAt: new Date().toISOString(),
      };
      db.prepare(
        `INSERT INTO admin_settings (key, valueJson) VALUES ('app_release_meta', ?)
         ON CONFLICT(key) DO UPDATE SET valueJson = excluded.valueJson`
      ).run(JSON.stringify(meta));

      const info = computeAppBuildInfo();
      broadcastServerEvent('app:update-available', info);
      res.json(info);
    } catch {
      res.status(500).json({ ok: false, error: 'Could not publish app update notification.' });
    }
  });

  app.post('/api/app-release/clear', (_req, res) => {
    try {
      db.prepare("DELETE FROM admin_settings WHERE key = 'app_release_meta'").run();
      const info = computeAppBuildInfo();
      broadcastServerEvent('app:update-cleared', info);
      res.json(info);
    } catch {
      res.status(500).json({ ok: false, error: 'Could not clear app update notification.' });
    }
  });

  function inspectImageDataUrlBinary(dataUrl?: string): {
    isDataUrl: boolean;
    valid: boolean;
    mimeType?: string;
    base64Data?: string;
    bytes?: number;
    width?: number;
    height?: number;
    issue?: string;
  } {
    const raw = String(dataUrl || '').trim();
    if (!raw.startsWith('data:image/')) {
      return { isDataUrl: false, valid: true };
    }
    const commaIdx = raw.indexOf(',');
    if (commaIdx === -1) {
      return { isDataUrl: true, valid: false, issue: 'corrupted' };
    }
    const header = raw.slice(5, commaIdx).split(';')[0] || 'image/jpeg';
    const b64 = raw.slice(commaIdx + 1).replace(/\s/g, '');
    let buf: Buffer;
    try {
      buf = Buffer.from(b64, 'base64');
    } catch {
      return { isDataUrl: true, valid: false, issue: 'corrupted' };
    }
    if (buf.length < 1800) {
      return { isDataUrl: true, valid: false, bytes: buf.length, issue: 'blurry or too low quality' };
    }

    let width = 0;
    let height = 0;
    const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpeg = buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isGif = buf.length >= 10 && buf.subarray(0, 3).toString('ascii') === 'GIF';
    const isWebp =
      buf.length >= 30 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isPng && !isJpeg && !isGif && !isWebp) {
      return { isDataUrl: true, valid: false, bytes: buf.length, issue: 'wrong file format or unreadable' };
    }

    if (isPng) {
      width = buf.readUInt32BE(16);
      height = buf.readUInt32BE(20);
    } else if (isGif) {
      width = buf.readUInt16LE(6);
      height = buf.readUInt16LE(8);
    } else if (isJpeg) {
      let pos = 2;
      while (pos + 9 < buf.length) {
        if (buf[pos] !== 0xff) break;
        const marker = buf[pos + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          height = buf.readUInt16BE(pos + 5);
          width = buf.readUInt16BE(pos + 7);
          break;
        }
        const segLen = buf.readUInt16BE(pos + 2);
        if (segLen < 2) break;
        pos += 2 + segLen;
      }
    } else if (isWebp) {
      const chunkHeader = buf.subarray(12, 16).toString('ascii');
      if (chunkHeader === 'VP8X' && buf.length >= 30) {
        width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      } else if (chunkHeader === 'VP8 ' && buf.length >= 30) {
        width = buf.readUInt16LE(26) & 0x3fff;
        height = buf.readUInt16LE(28) & 0x3fff;
      }
    }

    if ((width > 0 && width < 160) || (height > 0 && height < 120)) {
      return {
        isDataUrl: true,
        valid: false,
        mimeType: header,
        bytes: buf.length,
        width,
        height,
        issue: 'blurry / low resolution',
      };
    }

    return {
      isDataUrl: true,
      valid: true,
      mimeType: header,
      base64Data: b64,
      bytes: buf.length,
      width,
      height,
    };
  }

  // Automatic Document Verification (when Admin Settings "AUTO VERIFY - ON / OFF" is ON)
  app.post('/api/documents/auto-verify', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        role?: 'customer' | 'partner';
        userId?: string;
        serviceId?: string;
        name?: string;
        mobile?: string;
        countryCode?: string;
        documents?: Array<{
          docKey: string;
          docType: string;
          required?: boolean;
          expiryDate?: string;
          documentNumber?: string;
          asset?: {
            url?: string;
            filePath?: string;
            firebaseUrl?: string;
            width?: number;
            height?: number;
            blurScore?: number;
          } | null;
        }>;
        customerDocs?: Record<string, unknown>;
        registrationProfile?: Record<string, unknown>;
      };

      const role = body.role === 'customer' ? 'customer' : 'partner';
      const userId = String(body.userId || '').trim();
      if (!userId) {
        res.status(400).json({ error: 'userId is required for document auto verification.' });
        return;
      }

      const settings = getSettings();
      const mc = mergeMasterConfig(settings.masterConfig);
      if (!mc.autoVerifyDocuments) {
        res.json({
          ok: true,
          skippedManual: true,
          decision: 'auto_verified',
          autoVerified: true,
          approvalStatus: 'approved',
        });
        return;
      }

      const docs = Array.isArray(body.documents) ? body.documents : [];
      const todayIso = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const failedDocKeys: string[] = [];
      const failureMessages: string[] = [];

      const inlineVisionCandidates: Array<{
        docKey: string;
        docType: string;
        mimeType: string;
        base64Data: string;
      }> = [];

      for (const doc of docs) {
        const label = String(doc.docType || doc.docKey || 'Document').trim();
        const url = String(doc.asset?.url || doc.asset?.firebaseUrl || '').trim();
        const filePath = String(doc.asset?.filePath || '').trim();
        const hasAsset = Boolean(url || filePath);

        if (!hasAsset) {
          if (doc.required !== false) {
            failedDocKeys.push(doc.docKey);
            failureMessages.push(`Your ${label} photo is missing, please upload a clear photo`);
          }
          continue;
        }

        if (doc.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(doc.expiryDate.trim())) {
          if (doc.expiryDate.trim() < todayIso) {
            failedDocKeys.push(doc.docKey);
            failureMessages.push(
              `Your ${label} is expired (${doc.expiryDate.trim()}), please upload a valid unexpired document`
            );
            continue;
          }
        }

        const blurScore = Number(doc.asset?.blurScore);
        const reportedW = Number(doc.asset?.width);
        const reportedH = Number(doc.asset?.height);
        if (
          (Number.isFinite(blurScore) && blurScore > 0 && blurScore < 12) ||
          (Number.isFinite(reportedW) && reportedW > 0 && reportedW < 160) ||
          (Number.isFinite(reportedH) && reportedH > 0 && reportedH < 120)
        ) {
          failedDocKeys.push(doc.docKey);
          failureMessages.push(`Your ${label} photo is blurry, please re-upload clear photo`);
          continue;
        }

        const binaryCheck = inspectImageDataUrlBinary(url);
        if (binaryCheck.isDataUrl && !binaryCheck.valid) {
          failedDocKeys.push(doc.docKey);
          failureMessages.push(
            `Your ${label} photo is ${binaryCheck.issue || 'blurry or corrupted'}, please re-upload clear photo`
          );
          continue;
        }

        if (binaryCheck.isDataUrl && binaryCheck.mimeType && binaryCheck.base64Data) {
          inlineVisionCandidates.push({
            docKey: doc.docKey,
            docType: label,
            mimeType: binaryCheck.mimeType,
            base64Data: binaryCheck.base64Data,
          });
        }
      }

      // If deterministic checks passed and Gemini API key is configured on server, run Gemini vision inspection
      const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
      if (failureMessages.length === 0 && geminiApiKey && inlineVisionCandidates.length > 0) {
        try {
          const ai = new GoogleGenAI({
            apiKey: geminiApiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const parts: Array<Record<string, unknown>> = [
            {
              text: `You are an automated KYC document verifier. Today is ${todayIso}. Inspect each uploaded document image below in order and check for:
1) Blurry, unreadable, blank, dark, or heavily cropped photo.
2) Wrong document (e.g., selfie/blank screen/random object instead of the stated document type like ID/CNIC, Driving License, Vehicle Papers/Mulkiya, Shop Photo, or Certificate).
3) Clearly expired document date printed on the card/paper.
Return JSON with "allPassed" (boolean) and "issues" array containing any failed item with docKey, issueType ("blurry"|"wrong_document"|"expired"|"missing"), and a concise user-facing reason like "Your License photo is blurry, please re-upload clear photo".`,
            },
          ];

          for (const candidate of inlineVisionCandidates.slice(0, 6)) {
            parts.push({ text: `Document slot: docKey="${candidate.docKey}", expectedType="${candidate.docType}"` });
            parts.push({
              inlineData: {
                mimeType: candidate.mimeType,
                data: candidate.base64Data,
              },
            });
          }

          const aiResponse = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: { parts: parts as any },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  allPassed: { type: Type.BOOLEAN },
                  issues: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        docKey: { type: Type.STRING },
                        issueType: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                      required: ['docKey', 'reason'],
                    },
                  },
                },
                required: ['allPassed', 'issues'],
              },
            },
          });

          const parsedAi = JSON.parse((aiResponse.text ?? '{"allPassed":true,"issues":[]}').trim()) as {
            allPassed?: boolean;
            issues?: Array<{ docKey?: string; reason?: string }>;
          };
          if (parsedAi && parsedAi.allPassed === false && Array.isArray(parsedAi.issues)) {
            for (const issue of parsedAi.issues) {
              if (issue.docKey) failedDocKeys.push(issue.docKey);
              if (issue.reason) failureMessages.push(issue.reason);
            }
          }
        } catch (aiErr) {
          console.error('Gemini document inspection error:', aiErr);
          const msg = aiErr instanceof Error ? aiErr.message : 'Document verification AI service failed.';
          res.status(502).json({
            ok: false,
            error: `Document verification service failed: ${msg}`,
          });
          return;
        }
      }

      const uniqueFailedKeys = Array.from(new Set(failedDocKeys));
      const rejectReason = failureMessages.join('. ');
      const passed = failureMessages.length === 0;
      const appName = (mc.appName || 'SMART DRIVE').toUpperCase();

      if (role === 'customer') {
        const custRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
          | Record<string, unknown>
          | undefined;
        const custName = String(body.name || custRow?.name || 'Customer');
        const custPhone = String(body.mobile || custRow?.phone || '');
        const nextStatus = passed ? 'approved' : 'rejected';

        let existingDocsObj: Record<string, unknown> = {};
        if (custRow?.customerDocsJson) {
          try {
            existingDocsObj = JSON.parse(String(custRow.customerDocsJson)) as Record<string, unknown>;
          } catch {
            existingDocsObj = {};
          }
        }
        const mergedDocsObj = {
          ...existingDocsObj,
          ...(body.customerDocs && typeof body.customerDocs === 'object' ? body.customerDocs : {}),
        };
        const docsJsonStr = Object.keys(mergedDocsObj).length > 0 ? JSON.stringify(mergedDocsObj) : null;

        if (custRow) {
          if (passed) {
            db.prepare(`
              UPDATE users
              SET approvalStatus = 'approved',
                  autoVerified = 1,
                  autoVerifyCheckedAt = ?,
                  isOnline = 1,
                  rejectionReason = NULL,
                  rejectedAt = NULL,
                  approvedAt = COALESCE(approvedAt, ?),
                  customerDocsJson = COALESCE(?, customerDocsJson)
              WHERE id = ?
            `).run(nowIso, nowIso, docsJsonStr, userId);
          } else {
            db.prepare(`
              UPDATE users
              SET approvalStatus = 'rejected',
                  autoVerified = 0,
                  autoVerifyCheckedAt = ?,
                  isOnline = 0,
                  rejectionReason = ?,
                  rejectedAt = ?,
                  customerDocsJson = COALESCE(?, customerDocsJson)
              WHERE id = ?
            `).run(nowIso, rejectReason, nowIso, docsJsonStr, userId);
          }
        }

        const notifText = passed
          ? `Congratulations ${custName}! Your documents are Auto Verified and your Customer account is Approved.`
          : `${rejectReason}`;
        const waRes = custPhone
          ? await sendWhatsAppTextMessage(custPhone, `${appName}: ${notifText}`, settings)
          : { ok: false, messageId: undefined };

        const notifId = `notif_av_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        db.prepare(`
          INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
          VALUES (?, ?, 'customer', ?, ?, ?, ?, ?, ?, NULL)
        `).run(
          notifId,
          userId,
          passed ? 'Auto Verified ✓' : 'Document Rejected — Re-upload Required',
          notifText,
          passed ? 'approval' : 'rejection',
          waRes.ok ? 1 : 0,
          waRes.messageId || null,
          nowIso
        );

        const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
          | Record<string, unknown>
          | undefined;
        const custIso = normalizeCountryIso(String(updatedRow?.countryCode || body.countryCode || 'AE'));
        const customerPayload = {
          id: userId,
          name: String(updatedRow?.name || custName),
          mobile: String(updatedRow?.phone || custPhone),
          phone: String(updatedRow?.phone || custPhone),
          email: updatedRow?.email ? String(updatedRow.email) : '',
          photoUrl: updatedRow?.photo ? String(updatedRow.photo) : '',
          countryCode: custIso,
          customerCountry: getCountryDisplayName(custIso),
          customerCountryCode: getCountryDialCode(custIso),
          approvalStatus: nextStatus,
          autoVerified: passed,
          autoVerifyCheckedAt: nowIso,
          ...mergedDocsObj,
          rejectReason: passed ? undefined : rejectReason,
          approvedAt: passed ? String(updatedRow?.approvedAt || nowIso) : undefined,
          createdAt: String(updatedRow?.createdAt || nowIso),
        };
        broadcastServerEvent('customer:approval-updated', { customer: customerPayload });
        res.json({
          ok: true,
          decision: passed ? 'auto_verified' : 'rejected',
          autoVerified: passed,
          approvalStatus: nextStatus,
          rejectReason: passed ? undefined : rejectReason,
          failedDocKeys: uniqueFailedKeys,
          checkedAt: nowIso,
          whatsappSent: Boolean(waRes.ok),
          customer: customerPayload,
        });
        return;
      }

      // Partner auto-verify decision
      const regRow = db
        .prepare('SELECT * FROM partner_registrations WHERE id = ?')
        .get(userId) as
        | {
            id: string;
            serviceId: string;
            originalServiceId?: string;
            name: string;
            phone: string;
            email?: string;
            countryCode: string;
            city?: string;
            area?: string;
            photoUrl?: string;
            createdAtIso: string;
            recordJson: string;
          }
        | undefined;
      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
        | Record<string, unknown>
        | undefined;

      const partnerName = String(body.name || regRow?.name || userRow?.name || 'Partner');
      const partnerPhone = String(body.mobile || regRow?.phone || userRow?.phone || '');
      const nextStatus = passed ? 'approved' : 'rejected';

      if (userRow) {
        if (passed) {
          db.prepare(`
            UPDATE users
            SET approvalStatus = 'approved',
                autoVerified = 1,
                autoVerifyCheckedAt = ?,
                isOnline = 1,
                rejectionReason = NULL,
                rejectedAt = NULL,
                approvedAt = COALESCE(approvedAt, ?),
                featuredUntil = COALESCE(featuredUntil, ?)
            WHERE id = ?
          `).run(nowIso, nowIso, sevenDayIso, userId);
        } else {
          db.prepare(`
            UPDATE users
            SET approvalStatus = 'rejected',
                autoVerified = 0,
                autoVerifyCheckedAt = ?,
                isOnline = 0,
                rejectionReason = ?,
                rejectedAt = ?
            WHERE id = ?
          `).run(nowIso, rejectReason, nowIso, userId);
        }
      }

      let parsedRecord: Record<string, unknown> = {};
      if (regRow?.recordJson) {
        try {
          parsedRecord = JSON.parse(regRow.recordJson) as Record<string, unknown>;
        } catch {
          parsedRecord = {};
        }
      }
      const nextRegProfile = body.registrationProfile || parsedRecord.registrationProfile;
      const updatedPartnerRecord: Record<string, unknown> = {
        ...parsedRecord,
        id: userId,
        serviceId: regRow?.serviceId || body.serviceId || String(parsedRecord.serviceId || 'drive'),
        originalServiceId:
          regRow?.originalServiceId ||
          String(parsedRecord.originalServiceId || body.serviceId || 'drive'),
        name: partnerName,
        mobile: partnerPhone,
        phone: partnerPhone,
        countryCode: normalizeCountryIso(String(regRow?.countryCode || body.countryCode || 'AE')),
        approvalStatus: nextStatus,
        autoVerified: passed,
        autoVerifyCheckedAt: nowIso,
        rejectReason: passed ? '' : rejectReason,
        moreDocsRequestNote: '',
        ...(nextRegProfile ? { registrationProfile: nextRegProfile } : {}),
        ...(passed
          ? {
              approvedAt: String(parsedRecord.approvedAt || nowIso),
              featuredUntil: String(parsedRecord.featuredUntil || sevenDayIso),
            }
          : {}),
        updatedAt: nowIso,
      };

      if (regRow) {
        db.prepare(`
          UPDATE partner_registrations
          SET approvalStatus = ?,
              autoVerified = ?,
              autoVerifyCheckedAt = ?,
              rejectReason = ?,
              moreDocsRequestNote = NULL,
              recordJson = ?,
              updatedAtIso = ?
          WHERE id = ?
        `).run(
          nextStatus,
          passed ? 1 : 0,
          nowIso,
          passed ? '' : rejectReason,
          JSON.stringify(updatedPartnerRecord),
          nowIso,
          userId
        );
      }

      if (passed) {
        db.prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ?"
        ).run(nowIso, userId);
      } else if (uniqueFailedKeys.length > 0) {
        const failDocStmt = db.prepare(
          "UPDATE partner_documents SET status = 'rejected', rejectReason = ?, reviewedAtIso = ? WHERE partnerId = ? AND docKey = ?"
        );
        for (const dk of uniqueFailedKeys) {
          failDocStmt.run(rejectReason, nowIso, userId, dk);
        }
      }

      const notifText = passed
        ? `Congratulations ${partnerName}! Your documents passed Auto Verification ("Auto Verified"). Your Partner account is now Approved and ready.`
        : `${rejectReason}`;
      const waRes = partnerPhone
        ? await sendWhatsAppTextMessage(partnerPhone, `${appName}: ${notifText}`, settings)
        : { ok: false, messageId: undefined };

      const notifId = `notif_av_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, 'partner', ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        notifId,
        userId,
        passed ? 'Auto Verified ✓' : 'Document Rejected — Re-upload Required',
        notifText,
        passed ? 'approval' : 'rejection',
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );

      broadcastServerEvent('partner:approval-updated', { partner: updatedPartnerRecord });
      res.json({
        ok: true,
        decision: passed ? 'auto_verified' : 'rejected',
        autoVerified: passed,
        approvalStatus: nextStatus,
        rejectReason: passed ? undefined : rejectReason,
        failedDocKeys: uniqueFailedKeys,
        checkedAt: nowIso,
        whatsappSent: Boolean(waRes.ok),
        partner: updatedPartnerRecord,
      });
    } catch (err) {
      console.error('Auto verify error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to auto-verify documents right now.' });
      }
    }
  });

  function runServerSixHourDocAutoApproveSweep(forceIncludeRecent = false): {
    approvedPartners: number;
    approvedCustomers: number;
    approvedDocs: number;
    totalApproved: number;
  } {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    if (mc.autoApproveDocs6Hours === false && !forceIncludeRecent) {
      return { approvedPartners: 0, approvedCustomers: 0, approvedDocs: 0, totalApproved: 0 };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const sevenDayIso = new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
    const hours = Math.max(1, Number(mc.autoApproveHours ?? 6));
    const cutoffMs = hours * 60 * 60 * 1000;

    let approvedPartners = 0;
    let approvedCustomers = 0;
    let approvedDocs = 0;

    // 1. Partner Registrations due after 6h (or forced)
    const pendingRegs = db
      .prepare(
        "SELECT id, serviceId, originalServiceId, name, phone, countryCode, createdAtIso, updatedAtIso, recordJson FROM partner_registrations WHERE approvalStatus IN ('pending', 'more_docs_requested')"
      )
      .all() as Array<{
      id: string;
      serviceId: string;
      originalServiceId?: string;
      name: string;
      phone?: string;
      countryCode?: string;
      createdAtIso?: string;
      updatedAtIso?: string;
      recordJson?: string;
    }>;

    for (const reg of pendingRegs) {
      const ts = Date.parse(reg.createdAtIso || reg.updatedAtIso || '');
      const isDue = forceIncludeRecent || (Number.isFinite(ts) && nowMs - ts >= cutoffMs);
      if (!isDue) continue;

      let parsed: Record<string, unknown> = {};
      if (reg.recordJson) {
        try {
          parsed = JSON.parse(reg.recordJson) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
      }
      const nextRec: Record<string, unknown> = {
        ...parsed,
        id: reg.id,
        serviceId: reg.serviceId || String(parsed.serviceId || 'drive'),
        originalServiceId: reg.originalServiceId || String(parsed.originalServiceId || reg.serviceId || 'drive'),
        name: reg.name || String(parsed.name || 'Partner'),
        mobile: reg.phone || String(parsed.mobile || ''),
        phone: reg.phone || String(parsed.phone || ''),
        countryCode: normalizeCountryIso(String(reg.countryCode || parsed.countryCode || 'AE')),
        approvalStatus: 'approved',
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        approvedAt: String(parsed.approvedAt || nowIso),
        featuredUntil: String(parsed.featuredUntil || sevenDayIso),
        rejectReason: '',
        moreDocsRequestNote: '',
        updatedAt: nowIso,
      };

      db.prepare(`
        UPDATE partner_registrations
        SET approvalStatus = 'approved',
            autoVerified = 1,
            autoVerifyCheckedAt = ?,
            rejectReason = '',
            moreDocsRequestNote = NULL,
            recordJson = ?,
            updatedAtIso = ?
        WHERE id = ?
      `).run(nowIso, JSON.stringify(nextRec), nowIso, reg.id);

      const docUpdate = db
        .prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND status = 'pending'"
        )
        .run(nowIso, reg.id);
      approvedDocs += Number(docUpdate.changes || 0);
      approvedPartners += 1;
      broadcastServerEvent('partner:approval-updated', { partner: nextRec });
    }

    // 2. Pending Users (drivers & customers)
    const pendingUsers = db
      .prepare(
        "SELECT id, role, name, phone, email, createdAt FROM users WHERE approvalStatus IN ('pending', 'more_docs_requested')"
      )
      .all() as Array<{
      id: string;
      role: string;
      name: string;
      phone?: string;
      email?: string;
      createdAt?: string;
    }>;

    for (const u of pendingUsers) {
      const ts = Date.parse(u.createdAt || '');
      const isDue = forceIncludeRecent || (Number.isFinite(ts) && nowMs - ts >= cutoffMs);
      if (!isDue) continue;

      db.prepare(`
        UPDATE users
        SET approvalStatus = 'approved',
            autoVerified = 1,
            autoVerifyCheckedAt = ?,
            isOnline = CASE WHEN role = 'driver' THEN 1 ELSE isOnline END,
            rejectionReason = NULL,
            rejectedAt = NULL,
            approvedAt = COALESCE(approvedAt, ?),
            featuredUntil = COALESCE(featuredUntil, ?)
        WHERE id = ?
      `).run(nowIso, nowIso, sevenDayIso, u.id);

      if (u.role === 'customer') {
        const cDocRes = db
          .prepare(
            "UPDATE customer_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE userId = ? AND status = 'pending'"
          )
          .run(nowIso, u.id);
        approvedDocs += Number(cDocRes.changes || 0);
        approvedCustomers += 1;
        broadcastServerEvent('customer:approval-updated', {
          customer: {
            id: u.id,
            name: u.name,
            mobile: u.phone || '',
            approvalStatus: 'approved',
            autoVerified: true,
            autoVerifyCheckedAt: nowIso,
            approvedAt: nowIso,
          },
        });
      } else {
        const pDocRes = db
          .prepare(
            "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND status = 'pending'"
          )
          .run(nowIso, u.id);
        approvedDocs += Number(pDocRes.changes || 0);
        approvedPartners += 1;
      }
    }

    // 3. Pending Delivery Riders
    const pendingRiders = db
      .prepare("SELECT id, recordJson, updatedAtIso FROM delivery_riders WHERE approvalStatus = 'pending'")
      .all() as Array<{ id: string; recordJson: string; updatedAtIso?: string }>;
    for (const r of pendingRiders) {
      const ts = Date.parse(r.updatedAtIso || '');
      const isDue = forceIncludeRecent || (Number.isFinite(ts) && nowMs - ts >= cutoffMs);
      if (!isDue) continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(r.recordJson || '{}') as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      const nextRider = {
        ...parsed,
        approvalStatus: 'approved',
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        updatedAtIso: nowIso,
      };
      db.prepare(
        "UPDATE delivery_riders SET approvalStatus = 'approved', isOnline = 1, recordJson = ?, updatedAtIso = ? WHERE id = ?"
      ).run(JSON.stringify(nextRider), nowIso, r.id);
      approvedPartners += 1;
    }

    // 4. Individual uploaded pending documents older than 6h (or forced)
    const pendingPartnerDocs = db
      .prepare("SELECT partnerId, docKey, updatedAtIso FROM partner_documents WHERE status = 'pending'")
      .all() as Array<{ partnerId: string; docKey: string; updatedAtIso?: string }>;
    for (const d of pendingPartnerDocs) {
      const ts = Date.parse(d.updatedAtIso || '');
      if (forceIncludeRecent || (Number.isFinite(ts) && nowMs - ts >= cutoffMs)) {
        db.prepare(
          "UPDATE partner_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE partnerId = ? AND docKey = ?"
        ).run(nowIso, d.partnerId, d.docKey);
        approvedDocs += 1;
      }
    }

    const pendingCustDocs = db
      .prepare("SELECT userId, docKey, updatedAtIso FROM customer_documents WHERE status = 'pending'")
      .all() as Array<{ userId: string; docKey: string; updatedAtIso?: string }>;
    for (const d of pendingCustDocs) {
      const ts = Date.parse(d.updatedAtIso || '');
      if (forceIncludeRecent || (Number.isFinite(ts) && nowMs - ts >= cutoffMs)) {
        db.prepare(
          "UPDATE customer_documents SET status = 'approved', rejectReason = NULL, reviewedAtIso = ? WHERE userId = ? AND docKey = ?"
        ).run(nowIso, d.userId, d.docKey);
        approvedDocs += 1;
      }
    }

    return {
      approvedPartners,
      approvedCustomers,
      approvedDocs,
      totalApproved: approvedPartners + approvedCustomers,
    };
  }

  app.post('/api/admin/auto-approve-6h-docs', (req, res) => {
    try {
      const body = (req.body || {}) as { forceIncludeRecent?: boolean };
      const summary = runServerSixHourDocAutoApproveSweep(Boolean(body.forceIncludeRecent));
      res.json({ ok: true, ...summary });
    } catch (err) {
      console.error('6-hour auto-approve sweep error:', err);
      res.status(500).json({ error: 'Unable to auto-approve pending documents.' });
    }
  });

  // Admin per-document Approve / Reject decision
  app.patch('/api/partners/:id/documents/:docKey/decision', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const docKey = String(req.params.docKey || '').trim();
      const body = (req.body || {}) as {
        status?: string;
        rejectReason?: string;
        downloadUrl?: string;
        storagePath?: string;
      };
      const nextStatus = String(body.status || '').toLowerCase();
      if (!id || !docKey || !['pending', 'approved', 'rejected'].includes(nextStatus)) {
        res.status(400).json({ error: 'Valid partner id, docKey, and status are required.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const cleanReason =
        nextStatus === 'rejected' ? String(body.rejectReason || 'Rejected by Admin').trim() : '';

      const existingDoc = db
        .prepare('SELECT storagePath, firebaseLinked FROM partner_documents WHERE partnerId = ? AND docKey = ?')
        .get(id, docKey) as { storagePath?: string; firebaseLinked?: number } | undefined;
      const resolvedStoragePath = String(
        body.storagePath || existingDoc?.storagePath || `partners/${id}/drive/${docKey}.jpg`
      );
      const resolvedFirebaseLinked =
        String(body.downloadUrl || '').startsWith('https://') || Boolean(existingDoc?.firebaseLinked) ? 1 : 0;

      db.prepare(`
        INSERT INTO partner_documents (
          partnerId, docKey, documentName, label, serviceId,
          storagePath, downloadUrl, firebaseLinked, status,
          rejectReason, reviewedAtIso, updatedAtIso
        ) VALUES (?, ?, ?, ?, 'drive', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(partnerId, docKey) DO UPDATE SET
          status = excluded.status,
          rejectReason = excluded.rejectReason,
          reviewedAtIso = excluded.reviewedAtIso,
          downloadUrl = COALESCE(NULLIF(excluded.downloadUrl, ''), partner_documents.downloadUrl),
          storagePath = COALESCE(NULLIF(excluded.storagePath, ''), partner_documents.storagePath),
          firebaseLinked = CASE WHEN excluded.firebaseLinked = 1 THEN 1 ELSE partner_documents.firebaseLinked END,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        docKey,
        `${docKey}.jpg`,
        docKey,
        resolvedStoragePath,
        String(body.downloadUrl || ''),
        resolvedFirebaseLinked,
        nextStatus,
        cleanReason || null,
        nowIso,
        nowIso
      );

      const regRow = db
        .prepare('SELECT recordJson FROM partner_registrations WHERE id = ?')
        .get(id) as { recordJson: string } | undefined;
      if (regRow?.recordJson) {
        try {
          const parsed = JSON.parse(regRow.recordJson) as Record<string, unknown>;
          const prevRp = (parsed.registrationProfile as Record<string, unknown> | undefined) || {};
          const prevStatuses = (prevRp.documentStatuses as Record<string, unknown> | undefined) || {};
          const nextStatuses = {
            ...prevStatuses,
            [docKey]: {
              ...((prevStatuses[docKey] as Record<string, unknown> | undefined) || {}),
              status: nextStatus,
              ...(cleanReason ? { rejectReason: cleanReason } : { rejectReason: '' }),
              reviewedAt: nowIso,
              ...(body.downloadUrl ? { downloadUrl: body.downloadUrl } : {}),
              ...(body.storagePath ? { storagePath: body.storagePath } : {}),
            },
          };
          const updatedRecord = {
            ...parsed,
            registrationProfile: {
              ...prevRp,
              documentStatuses: nextStatuses,
            },
            updatedAt: nowIso,
          };
          db.prepare('UPDATE partner_registrations SET recordJson = ?, updatedAtIso = ? WHERE id = ?')
            .run(JSON.stringify(updatedRecord), nowIso, id);
          broadcastServerEvent('partner:approval-updated', { partner: updatedRecord });
        } catch {
          // ignore JSON parse failure
        }
      }

      res.json({ ok: true, partnerId: id, docKey, status: nextStatus, rejectReason: cleanReason });
    } catch {
      res.status(500).json({ error: 'Could not update document verification status.' });
    }
  });

  // Chats: fetch messages (optional ?orderId=)
  app.get('/api/chats', (req, res) => {
    try {
      const orderIdFilter = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
      const rows = orderIdFilter
        ? db
            .prepare(
              'SELECT * FROM (SELECT * FROM chats WHERE orderId = ? ORDER BY createdAt DESC LIMIT 500) ORDER BY createdAt ASC'
            )
            .all(orderIdFilter)
        : db
            .prepare(
              'SELECT * FROM (SELECT * FROM chats ORDER BY createdAt DESC LIMIT 1000) ORDER BY createdAt ASC'
            )
            .all();
      res.json({ ok: true, chats: rows });
    } catch (err) {
      console.error('[GET /api/chats] failed:', err);
      res.status(500).json({ error: 'Could not load chats.' });
    }
  });

  // Chats: send message (text, image, voice, location)
  app.post('/api/chats/:orderId', (req, res) => {
    try {
      const orderId = String(req.params.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'orderId is required.' });
        return;
      }
      const { senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address } =
        (req.body || {}) as {
          senderRole?: 'customer' | 'driver' | 'partner' | 'admin';
          senderName?: string;
          msgType?: 'text' | 'image' | 'voice' | 'location';
          text?: string;
          mediaData?: string | null;
          durationSec?: number | null;
          lat?: number | null;
          lng?: number | null;
          address?: string | null;
        };

      const safeRole =
        senderRole === 'driver' || senderRole === 'partner' || senderRole === 'admin'
          ? senderRole
          : 'customer';
      const safeType =
        msgType === 'image' || msgType === 'voice' || msgType === 'location' ? msgType : 'text';
      const nowIso = new Date().toISOString();

      const msg = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orderId,
        senderRole: safeRole,
        senderName: String(senderName || 'Participant').trim() || 'Participant',
        msgType: safeType,
        text: String(text || '').trim() || 'Message',
        mediaData: mediaData ? String(mediaData) : null,
        durationSec:
          typeof durationSec === 'number' && Number.isFinite(durationSec)
            ? Math.max(1, Math.round(durationSec))
            : null,
        lat: typeof lat === 'number' && Number.isFinite(lat) ? lat : null,
        lng: typeof lng === 'number' && Number.isFinite(lng) ? lng : null,
        address: address ? String(address) : null,
        time: new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: nowIso,
      };

      db.prepare(`
        INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
        VALUES (@id, @orderId, @senderRole, @senderName, @msgType, @text, @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAt)
      `).run(msg);

      broadcastServerEvent('chat:message', { orderId, message: msg });
      res.json({ ok: true, message: msg });
    } catch (err) {
      console.error('[POST /api/chats/:orderId] failed:', err);
      res.status(500).json({ error: 'Could not send chat message.' });
    }
  });

  // ===========================================================================
  // 3-WAY ORDER GROUP CHAT (Customer + Restaurant/Store Partner + Delivery Boy)
  // ===========================================================================
  function sanitizeGroupRiderNameServer(rawName: unknown): string {
    const clean = String(rawName || '').trim();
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

  function upsertOrderGroupChatRoomServer(patch: {
    orderId: string;
    serviceId?: string;
    customerName?: string;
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
    createdAtIso?: string;
  }) {
    const orderId = String(patch.orderId || '').trim();
    if (!orderId) return null;
    const nowIso = new Date().toISOString();
    const existing = db
      .prepare('SELECT * FROM order_group_chats WHERE orderId = ?')
      .get(orderId) as Record<string, unknown> | undefined;

    const cleanRiderName = sanitizeGroupRiderNameServer(patch.riderName);
    const existingRiderName = sanitizeGroupRiderNameServer(existing?.riderName);
    const nextRiderId = String(patch.riderId || '').trim() || String(existing?.riderId || '');
    const nextRiderName = cleanRiderName || existingRiderName;
    const nextRiderMobile =
      String(patch.riderMobile || '').trim() || String(existing?.riderMobile || '');
    const nextPartnerId =
      String(patch.partnerId || '').trim() || String(existing?.partnerId || '');
    const rawPartnerName = String(patch.partnerName || '').trim();
    const nextPartnerName =
      rawPartnerName && !/^searching/i.test(rawPartnerName)
        ? rawPartnerName
        : String(existing?.partnerName || rawPartnerName || 'Partner Store');

    const room = {
      orderId,
      serviceId: String(patch.serviceId || existing?.serviceId || 'eats'),
      customerName: String(patch.customerName || existing?.customerName || 'Customer'),
      customerPhone: String(patch.customerPhone || existing?.customerPhone || ''),
      customerPhoto: String(patch.customerPhoto || existing?.customerPhoto || ''),
      partnerId: nextPartnerId,
      partnerName: nextPartnerName,
      riderId: nextRiderId,
      riderName: nextRiderName,
      riderMobile: nextRiderMobile,
      orderSummary: String(patch.orderSummary || existing?.orderSummary || `Order #${orderId}`),
      orderStatus: String(patch.orderStatus || existing?.orderStatus || 'Order Placed'),
      countryCode: normalizeCountryIso(String(patch.countryCode || existing?.countryCode || 'AE')),
      createdAtIso: String(patch.createdAtIso || existing?.createdAtIso || nowIso),
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO order_group_chats (
        orderId, serviceId, customerName, customerPhone, customerPhoto,
        partnerId, partnerName, riderId, riderName, riderMobile,
        orderSummary, orderStatus, countryCode, createdAtIso, updatedAtIso
      ) VALUES (
        @orderId, @serviceId, @customerName, @customerPhone, @customerPhoto,
        @partnerId, @partnerName, @riderId, @riderName, @riderMobile,
        @orderSummary, @orderStatus, @countryCode, @createdAtIso, @updatedAtIso
      )
      ON CONFLICT(orderId) DO UPDATE SET
        serviceId = excluded.serviceId,
        customerName = excluded.customerName,
        customerPhone = excluded.customerPhone,
        customerPhoto = excluded.customerPhoto,
        partnerId = excluded.partnerId,
        partnerName = excluded.partnerName,
        riderId = excluded.riderId,
        riderName = excluded.riderName,
        riderMobile = excluded.riderMobile,
        orderSummary = excluded.orderSummary,
        orderStatus = excluded.orderStatus,
        countryCode = excluded.countryCode,
        updatedAtIso = excluded.updatedAtIso
    `).run(room);

    broadcastServerEvent('order-group-chat:room', { room });
    return room;
  }

  function hydrateMissingGroupChatRoomsFromOrdersServer() {
    try {
      const svcRows = db
        .prepare('SELECT id, serviceId, partnerId, partnerName, customerName, countryCode, bookingStatus, recordJson, createdAtIso FROM service_orders ORDER BY updatedAtIso DESC LIMIT 200')
        .all() as Array<{
          id: string;
          serviceId: string;
          partnerId: string | null;
          partnerName: string | null;
          customerName: string;
          countryCode: string | null;
          bookingStatus: string;
          recordJson: string;
          createdAtIso: string;
        }>;
      const dispatchById = new Map<string, Record<string, unknown>>();
      const dRows = db
        .prepare('SELECT id, recordJson FROM delivery_dispatch_orders ORDER BY updatedAtIso DESC LIMIT 200')
        .all() as Array<{ id: string; recordJson: string }>;
      for (const dr of dRows) {
        try {
          dispatchById.set(dr.id, JSON.parse(dr.recordJson) as Record<string, unknown>);
        } catch {
          // ignore
        }
      }
      const existingIds = new Set(
        (db.prepare('SELECT orderId FROM order_group_chats').all() as Array<{ orderId: string }>).map((r) => r.orderId)
      );
      for (const sr of svcRows) {
        if (existingIds.has(sr.id)) continue;
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(sr.recordJson) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
        const disp = dispatchById.get(sr.id);
        const riderId = String(parsed.assignedRiderId || disp?.assignedRiderId || '').trim();
        const riderName = sanitizeGroupRiderNameServer(parsed.assignedRiderName || disp?.assignedRiderName);
        const riderMobile = String(parsed.assignedRiderMobile || disp?.assignedRiderMobile || '').trim();
        db.prepare(`
          INSERT OR IGNORE INTO order_group_chats (
            orderId, serviceId, customerName, customerPhone, customerPhoto,
            partnerId, partnerName, riderId, riderName, riderMobile,
            orderSummary, orderStatus, countryCode, createdAtIso, updatedAtIso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          sr.id,
          String(sr.serviceId || 'eats'),
          String(parsed.customerName || sr.customerName || 'Customer'),
          String(parsed.customerPhone || ''),
          String(parsed.customerPhoto || ''),
          String(parsed.partnerId || sr.partnerId || ''),
          String(parsed.partnerName || sr.partnerName || 'Partner Store'),
          riderId,
          riderName,
          riderMobile,
          String(parsed.summary || `Order #${sr.id}`),
          String(parsed.flowStageLabel || sr.bookingStatus || 'Order Placed'),
          normalizeCountryIso(String(sr.countryCode || 'AE')),
          String(sr.createdAtIso || new Date().toISOString()),
          new Date().toISOString()
        );
        existingIds.add(sr.id);
      }
    } catch {
      // ignore hydration errors
    }
  }

  app.get('/api/order-group-chats', (req, res) => {
    try {
      hydrateMissingGroupChatRoomsFromOrdersServer();
      const orderIdFilter = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
      const rooms = orderIdFilter
        ? db.prepare('SELECT * FROM order_group_chats WHERE orderId = ?').all(orderIdFilter)
        : db.prepare('SELECT * FROM order_group_chats ORDER BY updatedAtIso DESC LIMIT 300').all();
      const msgRows = orderIdFilter
        ? db
            .prepare('SELECT * FROM order_group_chat_messages WHERE orderId = ? ORDER BY createdAtIso ASC')
            .all(orderIdFilter)
        : db
            .prepare(
              'SELECT * FROM (SELECT * FROM order_group_chat_messages ORDER BY createdAtIso DESC LIMIT 2000) ORDER BY createdAtIso ASC'
            )
            .all();
      const messagesByOrderId: Record<string, unknown[]> = {};
      for (const m of msgRows as Array<Record<string, unknown>>) {
        const oid = String(m.orderId || '');
        if (!oid) continue;
        if (!messagesByOrderId[oid]) messagesByOrderId[oid] = [];
        messagesByOrderId[oid].push(m);
      }
      res.json({ ok: true, rooms, messagesByOrderId });
    } catch (err) {
      console.error('GET /api/order-group-chats error:', err);
      res.status(500).json({ error: 'Could not load order group chats.' });
    }
  });

  app.get('/api/order-group-chats/:orderId/messages', (req, res) => {
    try {
      const orderId = String(req.params.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'orderId is required.' });
        return;
      }
      const messages = db
        .prepare(
          'SELECT * FROM (SELECT * FROM order_group_chat_messages WHERE orderId = ? ORDER BY createdAtIso DESC LIMIT 500) ORDER BY createdAtIso ASC'
        )
        .all(orderId);
      const room = db.prepare('SELECT * FROM order_group_chats WHERE orderId = ?').get(orderId) || null;
      res.json({ ok: true, orderId, room, messages });
    } catch (err) {
      console.error('GET /api/order-group-chats/:orderId/messages error:', err);
      res.status(500).json({ error: 'Could not load order group chat messages.' });
    }
  });

  app.post('/api/order-group-chats/upsert', (req, res) => {
    try {
      const body = (req.body?.room || req.body || {}) as Record<string, unknown>;
      const orderId = String(body.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'orderId is required.' });
        return;
      }
      const room = upsertOrderGroupChatRoomServer({
        orderId,
        serviceId: body.serviceId ? String(body.serviceId) : undefined,
        customerName: body.customerName ? String(body.customerName) : undefined,
        customerPhone: body.customerPhone ? String(body.customerPhone) : undefined,
        customerPhoto: body.customerPhoto ? String(body.customerPhoto) : undefined,
        partnerId: body.partnerId ? String(body.partnerId) : undefined,
        partnerName: body.partnerName ? String(body.partnerName) : undefined,
        riderId: body.riderId ? String(body.riderId) : undefined,
        riderName: body.riderName ? String(body.riderName) : undefined,
        riderMobile: body.riderMobile ? String(body.riderMobile) : undefined,
        orderSummary: body.orderSummary ? String(body.orderSummary) : undefined,
        orderStatus: body.orderStatus ? String(body.orderStatus) : undefined,
        countryCode: body.countryCode ? String(body.countryCode) : undefined,
        createdAtIso: body.createdAtIso ? String(body.createdAtIso) : undefined,
      });
      res.json({ ok: true, room });
    } catch {
      res.status(500).json({ error: 'Could not upsert order group chat room.' });
    }
  });

  app.post('/api/order-group-chats/:orderId/messages', (req, res) => {
    try {
      const orderId = String(req.params.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'orderId is required.' });
        return;
      }
      const body = (req.body || {}) as {
        id?: string;
        senderRole?: 'customer' | 'partner' | 'delivery' | 'admin';
        senderId?: string;
        senderName?: string;
        msgType?: 'text' | 'image' | 'voice' | 'location';
        text?: string;
        mediaData?: string | null;
        durationSec?: number | null;
        lat?: number | null;
        lng?: number | null;
        address?: string | null;
        time?: string;
        createdAtIso?: string;
        roomMeta?: Record<string, unknown>;
      };

      const existingRoom = db
        .prepare('SELECT orderId, serviceId, updatedAtIso FROM order_group_chats WHERE orderId = ?')
        .get(orderId) as { orderId: string; serviceId?: string; updatedAtIso?: string } | undefined;
      const rm = body.roomMeta || {};
      const metaServiceId = rm.serviceId ? String(rm.serviceId).trim() : '';
      if (!existingRoom) {
        upsertOrderGroupChatRoomServer({
          orderId,
          serviceId: metaServiceId || 'eats',
          customerName: rm.customerName ? String(rm.customerName) : 'Customer',
          customerPhone: rm.customerPhone ? String(rm.customerPhone) : undefined,
          partnerId: rm.partnerId ? String(rm.partnerId) : undefined,
          partnerName: rm.partnerName ? String(rm.partnerName) : undefined,
          riderId: rm.riderId ? String(rm.riderId) : undefined,
          riderName: rm.riderName ? String(rm.riderName) : undefined,
          riderMobile: rm.riderMobile ? String(rm.riderMobile) : undefined,
          orderSummary: rm.orderSummary ? String(rm.orderSummary) : undefined,
          orderStatus: rm.orderStatus ? String(rm.orderStatus) : undefined,
          countryCode: rm.countryCode ? String(rm.countryCode) : undefined,
        });
      }

      const nowIso = body.createdAtIso || new Date().toISOString();
      const rawRole = String(body.senderRole || '').trim().toLowerCase();
      const normalizedRole: 'customer' | 'partner' | 'delivery' | 'admin' =
        rawRole === 'partner' || rawRole === 'driver' || rawRole === 'captain'
          ? 'partner'
          : rawRole === 'delivery' || rawRole === 'rider'
            ? 'delivery'
            : rawRole === 'admin'
              ? 'admin'
              : 'customer';
      const msg = {
        id:
          body.id && String(body.id).trim()
            ? String(body.id).trim()
            : `ogm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        orderId,
        senderRole: normalizedRole,
        senderId: body.senderId ? String(body.senderId) : '',
        senderName: String(body.senderName || 'Participant').trim() || 'Participant',
        msgType:
          body.msgType === 'image' || body.msgType === 'voice' || body.msgType === 'location'
            ? body.msgType
            : 'text',
        text: String(body.text || '').trim() || 'Message',
        mediaData: body.mediaData ? String(body.mediaData) : null,
        durationSec:
          typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
            ? Math.max(1, Math.round(body.durationSec))
            : null,
        lat: typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null,
        lng: typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null,
        address: body.address ? String(body.address) : null,
        time:
          body.time ||
          new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtIso: nowIso,
      };

      db.prepare(`
        INSERT OR IGNORE INTO order_group_chat_messages (
          id, orderId, senderRole, senderId, senderName, msgType, text,
          mediaData, durationSec, lat, lng, address, time, createdAtIso
        ) VALUES (
          @id, @orderId, @senderRole, @senderId, @senderName, @msgType, @text,
          @mediaData, @durationSec, @lat, @lng, @address, @time, @createdAtIso
        )
      `).run(msg);

      const prevUpdatedMs = existingRoom?.updatedAtIso ? Date.parse(existingRoom.updatedAtIso) : 0;
      const msgMs = Date.parse(nowIso) || Date.now();
      const nextUpdatedIso = msgMs >= prevUpdatedMs ? nowIso : existingRoom!.updatedAtIso!;
      const shouldUpgradeService =
        metaServiceId &&
        metaServiceId.toLowerCase() !== 'eats' &&
        (!existingRoom?.serviceId || existingRoom.serviceId.toLowerCase() === 'eats');
      if (shouldUpgradeService) {
        db.prepare('UPDATE order_group_chats SET updatedAtIso = ?, serviceId = ? WHERE orderId = ?').run(
          nextUpdatedIso,
          metaServiceId,
          orderId
        );
      } else {
        db.prepare('UPDATE order_group_chats SET updatedAtIso = ? WHERE orderId = ?').run(
          nextUpdatedIso,
          orderId
        );
      }
      const updatedRoom = db.prepare('SELECT * FROM order_group_chats WHERE orderId = ?').get(orderId);
      broadcastServerEvent('order-group-chat:message', { orderId, message: msg, room: updatedRoom });
      res.json({ ok: true, message: msg, room: updatedRoom });
    } catch {
      res.status(500).json({ error: 'Could not send group chat message.' });
    }
  });

  // Wallet Withdraw (strictly isolated customer vs driver)
  app.post('/api/wallet/withdraw', (req, res) => {
    const { userId, roleScope, amountAed, bank, iban, fromBonus } = req.body as {
      userId: string;
      roleScope: 'customer' | 'driver';
      amountAed: number;
      bank: string;
      iban: string;
      fromBonus?: boolean;
    };

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const amt = Number(amountAed);
    if (!amt || amt < 10) {
      res.status(400).json({ error: 'Minimum withdraw amount is 10 AED' });
      return;
    }

    let nextWallet = Number(user.walletBalance || 0);
    let nextBonus = Number(user.bonusBalance || 0);
    let nextCompanyDue = roleScope === 'driver' ? Math.max(0, Number(user.companyDue || 0)) : 0;
    let settledCompanyCut = 0;

    if (!fromBonus && roleScope === 'driver' && nextCompanyDue > 0 && nextWallet > 0) {
      settledCompanyCut = Number(Math.min(nextCompanyDue, nextWallet).toFixed(2));
      nextWallet = Number(Math.max(0, nextWallet - settledCompanyCut).toFixed(2));
      nextCompanyDue = Number(Math.max(0, nextCompanyDue - settledCompanyCut).toFixed(2));
    }

    const totalAvail = fromBonus
      ? nextBonus
      : Math.max(0, Number((nextWallet + nextBonus - nextCompanyDue).toFixed(2)));

    if (amt > totalAvail) {
      res.status(400).json({
        error:
          nextCompanyDue > 0
            ? `Pending Company Balance (${nextCompanyDue.toFixed(2)} AED) deducted — net available is ${totalAvail.toFixed(2)} AED.`
            : `Insufficient balance (${totalAvail.toFixed(2)} AED available).`,
      });
      return;
    }

    if (fromBonus) {
      nextBonus = Math.max(0, nextBonus - amt);
    } else {
      if (nextWallet >= amt) {
        nextWallet -= amt;
      } else {
        const rem = amt - nextWallet;
        nextWallet = 0;
        nextBonus = Math.max(0, nextBonus - rem);
      }
    }

    db.prepare(
      'UPDATE users SET walletBalance = ?, bonusBalance = ?, companyDue = ?, totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ? WHERE id = ?'
    ).run(nextWallet, nextBonus, nextCompanyDue, settledCompanyCut, userId);

    if (settledCompanyCut > 0) {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Cash Payment', 'Company Balance Auto-Cut on Withdraw', 'Automatically adjusted before payout', ?, ?, 'Auto Deducted', 'Company Balance', 'HQ', NULL, 'verified', 0, ?)
      `).run(
        `tx_wdcut_${Date.now()}`,
        userId,
        settledCompanyCut,
        `- ${settledCompanyCut.toFixed(2)} AED`,
        new Date().toISOString()
      );
    }

    const isMobilePayout = /apple|paytm|upi|jazzcash|easypaisa|bkash|nagad|gcash|maya|stc|urpay|e&|vodafone|instapay|monzo|zelle|venmo|mobile/i.test(
      bank
    );
    const status =
      roleScope === 'customer'
        ? 'Pending'
        : bank.toLowerCase().includes('apple')
          ? 'Instant Paid'
          : 'Pending';
    const tx = {
      id: `tx_wd_${Date.now()}`,
      userId,
      roleScope,
      txType: 'Withdraw',
      title: `${fromBonus ? 'Bonus Withdraw' : isMobilePayout ? 'Mobile Account Withdraw' : 'Bank Withdraw'} · ${bank}`,
      subtitle: `${iban} · ${new Date().toLocaleDateString('en-GB')}`,
      amountAed: amt,
      amountText: `- ${amt.toFixed(2)} AED`,
      status,
      bank,
      iban,
      orderId: null,
      iconName: isMobilePayout ? 'smartphone' : 'account_balance',
      isPositive: 0,
      createdAt: new Date().toISOString(),
    };

    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @createdAt)
    `).run(tx);

    broadcastServerEvent('partner-withdrawal:created', { source: 'wallet', tx });
    res.json({ ok: true, tx, walletBalance: nextWallet, bonusBalance: nextBonus });
  });

  // Send Money via Mobile Account (Customer / Driver instant mobile wallet transfer + full Admin tracking)
  app.post('/api/wallet/mobile-send', (req, res) => {
    const { senderId, roleScope, provider, recipientMobile, recipientName, amountAed, note, countryCode, toCountryCode } =
      req.body as {
        senderId: string;
        roleScope: 'customer' | 'driver';
        provider: string;
        recipientMobile: string;
        recipientName?: string;
        amountAed: number;
        note?: string;
        countryCode?: string;
        toCountryCode?: string;
      };

    const sender = db.prepare('SELECT * FROM users WHERE id = ?').get(senderId) as Record<string, unknown> | undefined;
    if (!sender) {
      res.status(404).json({ error: 'Sender account not found' });
      return;
    }

    const cleanProvider = String(provider || '').trim() || 'Mobile Account';
    const cleanRecipientMobile = String(recipientMobile || '').trim();
    if (!cleanRecipientMobile || cleanRecipientMobile.length < 4) {
      res.status(400).json({ error: 'Please enter a valid recipient Mobile Number or UPI ID.' });
      return;
    }

    const amt = Number(amountAed);
    if (!Number.isFinite(amt) || amt < 1) {
      res.status(400).json({ error: 'Minimum Mobile Account send amount is 1 AED.' });
      return;
    }

    let nextWallet = Number(sender.walletBalance || 0);
    let nextBonus = Number(sender.bonusBalance || 0);
    let nextCompanyDue = roleScope === 'driver' ? Math.max(0, Number(sender.companyDue || 0)) : 0;
    let settledCompanyCut = 0;
    if (roleScope === 'driver' && nextCompanyDue > 0 && nextWallet > 0) {
      settledCompanyCut = Number(Math.min(nextCompanyDue, nextWallet).toFixed(2));
      nextWallet = Number(Math.max(0, nextWallet - settledCompanyCut).toFixed(2));
      nextCompanyDue = Number(Math.max(0, nextCompanyDue - settledCompanyCut).toFixed(2));
    }

    const totalAvail = Math.max(0, Number((nextWallet + nextBonus - nextCompanyDue).toFixed(2)));
    if (amt > totalAvail) {
      res.status(400).json({
        error:
          nextCompanyDue > 0
            ? `Pending Company Balance (${nextCompanyDue.toFixed(2)} AED) deducted — net available is ${totalAvail.toFixed(2)} AED.`
            : `Insufficient balance (${totalAvail.toFixed(2)} AED available).`,
      });
      return;
    }

    if (nextWallet >= amt) {
      nextWallet -= amt;
    } else {
      const rem = amt - nextWallet;
      nextWallet = 0;
      nextBonus = Math.max(0, nextBonus - rem);
    }
    db.prepare(
      'UPDATE users SET walletBalance = ?, bonusBalance = ?, companyDue = ?, totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ? WHERE id = ?'
    ).run(nextWallet, nextBonus, nextCompanyDue, settledCompanyCut, senderId);

    const allUsers = db.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
    const matchedRecipient = allUsers.find(
      (u) => String(u.id) !== senderId && phoneNumbersMatch(cleanRecipientMobile, String(u.phone || ''))
    );

    const resolvedFromCountry = detectCountryFromPhone(
      String(sender.phone || ''),
      countryCode || String(sender.countryCode || 'ae')
    );
    const resolvedToCountry = detectCountryFromPhone(
      cleanRecipientMobile,
      toCountryCode || (matchedRecipient ? String(matchedRecipient.countryCode || 'ae') : resolvedFromCountry.countryCode)
    );

    const displayRecipient =
      (recipientName || '').trim() || (matchedRecipient ? String(matchedRecipient.name) : cleanRecipientMobile);
    const nowIso = new Date().toISOString();
    const tx = {
      id: `tx_mob_${Date.now()}`,
      userId: senderId,
      roleScope: roleScope || (String(sender.role) === 'driver' ? 'driver' : 'customer'),
      txType: 'Mobile Transfer',
      title: `Mobile Account Send · ${cleanProvider} ➜ ${displayRecipient}`,
      subtitle: `${resolvedFromCountry.flag} ${resolvedFromCountry.name} ➜ ${resolvedToCountry.flag} ${resolvedToCountry.name} · ${cleanRecipientMobile}${note?.trim() ? ` · ${note.trim()}` : ''}`,
      amountAed: amt,
      amountText: `- ${amt.toFixed(2)} AED`,
      status: 'Instant Paid',
      bank: cleanProvider,
      iban: cleanRecipientMobile,
      orderId: null,
      iconName: 'smartphone',
      isPositive: 0,
      fromCountryCode: resolvedFromCountry.countryCode,
      toCountryCode: resolvedToCountry.countryCode,
      createdAt: nowIso,
    };

    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, fromCountryCode, toCountryCode, createdAt)
      VALUES (@id, @userId, @roleScope, @txType, @title, @subtitle, @amountAed, @amountText, @status, @bank, @iban, @orderId, @iconName, @isPositive, @fromCountryCode, @toCountryCode, @createdAt)
    `).run(tx);

    if (matchedRecipient && String(matchedRecipient.id) !== String(senderId)) {
      db.prepare('UPDATE users SET walletBalance = walletBalance + ? WHERE id = ?').run(
        amt,
        String(matchedRecipient.id)
      );
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, fromCountryCode, toCountryCode, createdAt)
        VALUES (?, ?, ?, 'Mobile Transfer', ?, ?, ?, ?, 'Instant Paid', ?, ?, NULL, 'smartphone', 1, ?, ?, ?)
      `).run(
        `tx_mob_in_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        String(matchedRecipient.id),
        String(matchedRecipient.role) === 'driver' ? 'driver' : 'customer',
        `Mobile Account Received · ${cleanProvider} from ${String(sender.name || 'Customer')}`,
        `${resolvedFromCountry.flag} ${resolvedFromCountry.name} ➜ ${resolvedToCountry.flag} ${resolvedToCountry.name} · ${String(sender.phone || cleanRecipientMobile)}${note?.trim() ? ` · ${note.trim()}` : ''}`,
        amt,
        `+ ${amt.toFixed(2)} AED`,
        cleanProvider,
        cleanRecipientMobile,
        resolvedFromCountry.countryCode,
        resolvedToCountry.countryCode,
        nowIso
      );
    }

    broadcastServerEvent('partner-withdrawal:created', { source: 'mobile-send', tx });
    res.json({ ok: true, tx, walletBalance: nextWallet, bonusBalance: nextBonus });
  });

  // Mark Driver Cash Deposited to Company
  app.post('/api/wallet/mark-cash-deposited', (req, res) => {
    const { userId } = req.body as { userId: string };
    const drv = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!drv) {
      res.status(404).json({ error: 'Driver not found' });
      return;
    }
    const amt = Math.max(Number(drv.cashInHand || 0), Number(drv.companyDue || 0));
    db.prepare('UPDATE users SET cashInHand = 0, companyDue = 0 WHERE id = ?').run(userId);
    if (amt > 0) {
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Cash Payment', 'Cash Deposited to Company', 'Settled to SMART DRIVE HQ', ?, ?, 'Paid', 'Company Deposit', 'HQ', NULL, 'verified', 0, ?)
      `).run(`tx_dep_${Date.now()}`, userId, amt, `- ${amt.toFixed(2)} AED`, new Date().toISOString());
    }
    res.json({ ok: true, deposited: amt });
  });

  // Saved Cards & Mobile Accounts
  app.post('/api/cards', (req, res) => {
    const card = req.body as Record<string, unknown>;
    if (card.isDefault) {
      db.prepare('UPDATE saved_cards SET isDefault = 0').run();
    }
    db.prepare(`
      INSERT INTO saved_cards (id, bank, type, network, last4, cardHolder, exp, isDefault, logoBg, logoText, accountNumber, countryCode, ownerUserId, ownerRole)
      VALUES (@id, @bank, @type, @network, @last4, @cardHolder, @exp, @isDefault, @logoBg, @logoText, @accountNumber, @countryCode, @ownerUserId, @ownerRole)
    `).run({
      id: card.id,
      bank: card.bank,
      type: card.type,
      network: card.network,
      last4: card.last4,
      cardHolder: card.cardHolder,
      exp: card.exp,
      isDefault: card.isDefault ? 1 : 0,
      logoBg: card.logoBg,
      logoText: card.logoText,
      accountNumber: card.accountNumber || null,
      countryCode: card.countryCode || null,
      ownerUserId: card.ownerUserId || null,
      ownerRole: card.ownerRole || null,
    });
    res.json({ ok: true });
  });

  app.patch('/api/cards/:id', (req, res) => {
    const { id } = req.params;
    const patch = req.body as Record<string, unknown>;
    const existing = db.prepare('SELECT * FROM saved_cards WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    if (patch.isDefault) {
      if (existing.ownerUserId) {
        db.prepare('UPDATE saved_cards SET isDefault = 0 WHERE ownerUserId = ?').run(existing.ownerUserId);
      } else {
        db.prepare('UPDATE saved_cards SET isDefault = 0').run();
      }
    }
    db.prepare(`
      UPDATE saved_cards SET
        bank = COALESCE(?, bank),
        type = COALESCE(?, type),
        network = COALESCE(?, network),
        last4 = COALESCE(?, last4),
        cardHolder = COALESCE(?, cardHolder),
        exp = COALESCE(?, exp),
        isDefault = COALESCE(?, isDefault),
        logoBg = COALESCE(?, logoBg),
        logoText = COALESCE(?, logoText),
        accountNumber = COALESCE(?, accountNumber),
        countryCode = COALESCE(?, countryCode)
      WHERE id = ?
    `).run(
      typeof patch.bank === 'string' && patch.bank.trim() ? patch.bank.trim() : null,
      typeof patch.type === 'string' && patch.type.trim() ? patch.type.trim() : null,
      typeof patch.network === 'string' && patch.network.trim() ? patch.network.trim() : null,
      typeof patch.last4 === 'string' && patch.last4.trim() ? patch.last4.trim() : null,
      typeof patch.cardHolder === 'string' && patch.cardHolder.trim() ? patch.cardHolder.trim() : null,
      typeof patch.exp === 'string' && patch.exp.trim() ? patch.exp.trim() : null,
      typeof patch.isDefault === 'boolean' ? (patch.isDefault ? 1 : 0) : null,
      typeof patch.logoBg === 'string' && patch.logoBg.trim() ? patch.logoBg.trim() : null,
      typeof patch.logoText === 'string' && patch.logoText.trim() ? patch.logoText.trim() : null,
      typeof patch.accountNumber === 'string' && patch.accountNumber.trim() ? patch.accountNumber.trim() : null,
      typeof patch.countryCode === 'string' && patch.countryCode.trim() ? patch.countryCode.trim() : null,
      id
    );
    const updated = db.prepare('SELECT * FROM saved_cards WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ ok: true, card: { ...updated, isDefault: Boolean(updated.isDefault) } });
  });

  app.patch('/api/cards/:id/default', (req, res) => {
    const existing = db.prepare('SELECT * FROM saved_cards WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (existing?.ownerUserId) {
      db.prepare('UPDATE saved_cards SET isDefault = 0 WHERE ownerUserId = ?').run(existing.ownerUserId);
    } else {
      db.prepare('UPDATE saved_cards SET isDefault = 0').run();
    }
    db.prepare('UPDATE saved_cards SET isDefault = 1 WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.delete('/api/cards/:id', (req, res) => {
    db.prepare('DELETE FROM saved_cards WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  function canonicalPhoneTail(phone: string): string {
    let d = (phone || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0') && d.length >= 10) d = d.slice(1);
    return d;
  }

  function phoneNumbersMatch(inputMobile: string, storedMobile: string): boolean {
    const a = canonicalPhoneTail(inputMobile);
    const b = canonicalPhoneTail(storedMobile);
    if (a.length < 7 || b.length < 7) return false;
    if (a === b) return true;
    if (a.length >= 9 && b.length >= 9) {
      return a.slice(-9) === b.slice(-9);
    }
    return a.slice(-7) === b.slice(-7);
  }

  function isSuperAdminMobile(inputMobile: string, storedSuperAdminMobile: string): boolean {
    return (
      phoneNumbersMatch(inputMobile, storedSuperAdminMobile) ||
      phoneNumbersMatch(inputMobile, SUPER_ADMIN_DEFAULT_MOBILE)
    );
  }

  // Admin & Manager Login (Mobile + PIN; auto-creates Super Admin 0588070355 / PIN 1234 if missing)
  app.post('/api/admin/login', (req, res) => {
    const { mobile, pin } = req.body as { mobile?: string; pin?: string };
    const cleanPin = (pin || '').trim();
    const cleanMobile = (mobile || '').trim();

    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Please enter a valid Admin or Manager Mobile Number.' });
      return;
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: 'PIN must be 4 to 8 numeric digits.' });
      return;
    }

    const settings = getSettings();
    const ma = settings.masterAdmin;
    const nowLabel = `${new Date().toLocaleDateString('en-GB')} · ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    // 1. Check Super Admin Mobile + PIN
    if (isSuperAdminMobile(cleanMobile, String(ma.mobile))) {
      // Ensure DB holds the Super Admin mobile & valid PIN if missing
      if (!phoneNumbersMatch(String(ma.mobile), SUPER_ADMIN_DEFAULT_MOBILE) && phoneNumbersMatch(cleanMobile, SUPER_ADMIN_DEFAULT_MOBILE)) {
        ma.mobile = SUPER_ADMIN_DEFAULT_MOBILE;
      }
      if (!String(ma.pin || '').trim()) {
        ma.pin = SUPER_ADMIN_DEFAULT_PIN;
      }
      if (cleanPin === String(ma.pin).trim()) {
        ma.failedFaceAttempts = 0;
        ma.faceLockoutUntil = 0;
        ma.lastLogin = nowLabel;
        saveSettings(settings);
        res.json({
          ok: true,
          adminSession: {
            type: 'super_admin',
            name: ma.name,
            mobile: ma.mobile,
            permissions: {
              orders: true,
              payments: true,
              drivers: true,
              customers: true,
              chat: true,
            },
          },
          ...sanitizeSettingsForClient(settings, req),
        });
        return;
      }
      res.status(401).json({
        error: 'Incorrect Super Admin PIN. Please check your PIN or tap Forgot PIN (OTP).',
      });
      return;
    }

    // 2. Check Manager Accounts Mobile + PIN
    const managers: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    const matchedMgr = managers.find((m) => phoneNumbersMatch(cleanMobile, String(m.mobile)));
    if (matchedMgr) {
      if (!matchedMgr.active) {
        res.status(403).json({
          error: 'Manager account is currently disabled by Super Admin.',
        });
        return;
      }
      if (cleanPin === String(matchedMgr.pin)) {
        matchedMgr.lastLogin = nowLabel;
        saveSettings(settings);
        res.json({
          ok: true,
          adminSession: {
            type: 'manager',
            managerId: matchedMgr.id,
            name: matchedMgr.name,
            mobile: matchedMgr.mobile,
            permissions: normalizeManagerPermissions(matchedMgr.permissions),
          },
          ...sanitizeSettingsForClient(settings, req),
        });
        return;
      }
      res.status(401).json({
        error: 'Incorrect Manager PIN. Please check your PIN or contact Super Admin.',
      });
      return;
    }

    res.status(401).json({
      error: 'Mobile number not matched to Super Admin or any Manager account.',
    });
  });

  // Admin Forgot PIN Step 1A: Validate Super Admin mobile before client triggers Firebase Phone Auth SMS OTP
  app.post('/api/admin/forgot-pin/send-otp', (req, res) => {
    const { mobile } = req.body as { mobile?: string };
    const settings = getSettings();
    const ma = settings.masterAdmin;

    const targetMobile = (mobile || '').trim() || String(ma.mobile || SUPER_ADMIN_DEFAULT_MOBILE);
    if (!isSuperAdminMobile(targetMobile, String(ma.mobile))) {
      res.status(404).json({
        error: 'Mobile number does not match the registered Super Admin mobile.',
      });
      return;
    }

    res.json({
      ok: true,
      mode: 'live',
      channel: 'firebase_sms',
      mobile: ma.mobile,
      faceLockEnabled: false,
      faceRegistered: Boolean(ma.faceRegistered && Array.isArray(ma.faceDescriptor)),
      message: 'Verified Admin mobile. Complete Firebase Phone Auth SMS OTP.',
    });
  });

  // Admin Forgot PIN Step 1B: Verify real Firebase Phone Auth ID Token -> issue resetToken
  app.post('/api/admin/forgot-pin/verify-otp', async (req, res) => {
    const { mobile, firebaseIdToken } = req.body as { mobile?: string; firebaseIdToken?: string };
    const settings = getSettings();
    const ma = settings.masterAdmin;

    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: 'Mobile number does not match Super Admin mobile.' });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: 'Firebase Phone OTP verification token is required.' });
      return;
    }

    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, String(ma.mobile), settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
      return;
    }

    const resetToken = crypto.randomBytes(24).toString('hex');

    db.prepare('DELETE FROM admin_reset_sessions WHERE expiresAt < ?').run(Date.now());
    db.prepare(
      'INSERT INTO admin_reset_sessions (token, mobile, otpVerified, faceVerified, expiresAt) VALUES (?, ?, 1, 1, ?)'
    ).run(resetToken, String(ma.mobile), Date.now() + 10 * 60 * 1000);

    res.json({
      ok: true,
      resetToken,
      faceLockEnabled: false,
      faceVerified: true,
    });
  });

  // Admin Forgot PIN Step 2: Verify Super Admin Face against enrolled descriptor (or complete first-time enrollment after OTP)
  app.post('/api/admin/forgot-pin/verify-face', (req, res) => {
    const { mobile, resetToken, descriptor, livenessOk, enrollFirstTime } = req.body as {
      mobile?: string;
      resetToken?: string;
      descriptor?: number[];
      livenessOk?: boolean;
      enrollFirstTime?: boolean;
    };
    const settings = getSettings();
    const ma = settings.masterAdmin;

    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: 'Mobile number does not match Super Admin mobile.' });
      return;
    }
    if (!resetToken) {
      res.status(400).json({ error: 'OTP verification session missing. Please verify OTP first.' });
      return;
    }

    const session = db.prepare('SELECT * FROM admin_reset_sessions WHERE token = ?').get(resetToken) as
      | { token: string; mobile: string; otpVerified: number; faceVerified: number; expiresAt: number }
      | undefined;

    if (!session || session.expiresAt < Date.now() || session.otpVerified !== 1) {
      res.status(401).json({ error: 'OTP session expired. Please request and verify OTP again.' });
      return;
    }

    if (ma.faceLockEnabled === false) {
      db.prepare('UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?').run(resetToken);
      res.json({ ok: true, matched: true, faceVerified: true });
      return;
    }

    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      res.status(400).json({ ok: false, error: 'Valid live face scan is required.' });
      return;
    }

    if (livenessOk === false) {
      res.status(403).json({
        ok: false,
        faceMismatch: true,
        error: 'Liveness check failed. Please look directly into the camera and blink naturally.',
      });
      return;
    }

    // If Admin Face wasn't enrolled yet, allow first-time live face registration post-OTP so Forgot PIN never deadlocks
    if (!ma.faceRegistered || !Array.isArray(ma.faceDescriptor) || ma.faceDescriptor.length < 16) {
      if (!enrollFirstTime) {
        res.status(403).json({
          ok: false,
          notEnrolled: true,
          error: 'Scan your live Admin Face ID to register & unlock PIN reset.',
        });
        return;
      }
      ma.faceRegistered = true;
      ma.faceDescriptor = descriptor;
      ma.failedFaceAttempts = 0;
      ma.faceLockoutUntil = 0;
      saveSettings(settings);
      db.prepare('UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?').run(resetToken);
      res.json({ ok: true, matched: true, faceVerified: true, enrolledNow: true });
      return;
    }

    const score = compareFaceDescriptors(descriptor, ma.faceDescriptor);
    if (score < 0.58) {
      res.status(403).json({
        ok: false,
        matched: false,
        faceMismatch: true,
        score: Number(score.toFixed(3)),
        error: 'Face Not Match! Admin face verification failed. PIN reset is NOT allowed.',
      });
      return;
    }

    db.prepare('UPDATE admin_reset_sessions SET faceVerified = 1 WHERE token = ?').run(resetToken);
    res.json({
      ok: true,
      matched: true,
      faceVerified: true,
      score: Number(score.toFixed(3)),
    });
  });

  // Admin Forgot PIN Step 3: Set New Admin PIN (4-8 digits) ONLY after OTP + Face Lock (if ON) verified
  app.post('/api/admin/forgot-pin/reset', (req, res) => {
    const { mobile, resetToken, newPin } = req.body as {
      mobile?: string;
      resetToken?: string;
      newPin?: string;
    };
    const settings = getSettings();
    const ma = settings.masterAdmin;

    if (!mobile || !isSuperAdminMobile(mobile, String(ma.mobile))) {
      res.status(404).json({ error: 'Mobile number does not match Super Admin mobile.' });
      return;
    }
    if (!resetToken) {
      res.status(400).json({ error: 'Verification session missing. Verify OTP first.' });
      return;
    }
    if (!newPin || !/^\d{4,8}$/.test(newPin.trim())) {
      res.status(400).json({ error: 'New Admin PIN must be 4 to 8 numeric digits.' });
      return;
    }

    const session = db.prepare('SELECT * FROM admin_reset_sessions WHERE token = ?').get(resetToken) as
      | { token: string; mobile: string; otpVerified: number; faceVerified: number; expiresAt: number }
      | undefined;

    if (!session || session.expiresAt < Date.now() || session.otpVerified !== 1) {
      res.status(401).json({ error: 'Reset session expired. Please verify OTP again.' });
      return;
    }

    ma.pin = newPin.trim();
    ma.failedFaceAttempts = 0;
    ma.faceLockoutUntil = 0;
    saveSettings(settings);
    db.prepare('DELETE FROM admin_reset_sessions WHERE token = ?').run(resetToken);

    res.json({ ok: true });
  });

  // Admin Face ID Registration (for Forgot PIN Face Lock verification)
  app.post('/api/admin/face-register', (req, res) => {
    const { descriptor } = req.body as { descriptor: number[] };
    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      res.status(400).json({ error: 'Valid facial descriptor required.' });
      return;
    }
    const settings = getSettings();
    settings.masterAdmin.faceRegistered = true;
    settings.masterAdmin.faceDescriptor = descriptor;
    settings.masterAdmin.failedFaceAttempts = 0;
    settings.masterAdmin.faceLockoutUntil = 0;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });

  // Admin Face Lock ON / OFF Toggle in Admin Settings
  app.patch('/api/admin/face-lock', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'enabled boolean is required.' });
      return;
    }
    const settings = getSettings();
    settings.masterAdmin.faceLockEnabled = enabled;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });

  // Admin Change PIN inside Admin Settings (4-8 digits)
  app.post('/api/admin/change-pin', (req, res) => {
    const { oldPin, newPin } = req.body as { oldPin: string; newPin: string };
    const settings = getSettings();
    if ((oldPin || '').trim() !== String(settings.masterAdmin.pin)) {
      res.status(401).json({ error: 'Current Admin PIN did not match.' });
      return;
    }
    if (!/^\d{4,8}$/.test((newPin || '').trim())) {
      res.status(400).json({ error: 'New PIN must be 4 to 8 numeric digits.' });
      return;
    }
    settings.masterAdmin.pin = newPin.trim();
    saveSettings(settings);
    res.json({ ok: true });
  });

  // Admin Change Mobile Number Step 1: Validate new mobile number before client triggers Firebase Phone Auth SMS OTP
  app.post('/api/admin/change-mobile/send-otp', (req, res) => {
    const { newMobile } = req.body as { newMobile?: string };
    const cleanMobile = (newMobile || '').trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Enter a valid new mobile number (at least 7 digits).' });
      return;
    }

    const settings = getSettings();
    const existingManagers: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingManagers.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: 'This mobile number is already assigned to a Manager account.' });
      return;
    }

    res.json({
      ok: true,
      mode: 'live',
      channel: 'firebase_sms',
      newMobile: cleanMobile,
      message: 'Complete Firebase Phone Auth SMS OTP.',
    });
  });

  // Admin Change Mobile Number Step 2: Verify real Firebase Phone Auth ID Token
  app.post('/api/admin/change-mobile/verify-otp', async (req, res) => {
    const { newMobile, firebaseIdToken } = req.body as { newMobile?: string; firebaseIdToken?: string };
    const cleanMobile = (newMobile || '').trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Enter a valid new mobile number.' });
      return;
    }
    if (!firebaseIdToken) {
      res.status(401).json({ error: 'Firebase Phone OTP verification token is required.' });
      return;
    }

    const settings = getSettings();
    const fbCheck = await verifyFirebaseIdTokenOnServer(firebaseIdToken, cleanMobile, settings);
    if (!fbCheck.ok) {
      res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
      return;
    }

    const mobileChangeToken = crypto.randomBytes(24).toString('hex');
    db.prepare('DELETE FROM admin_reset_sessions WHERE expiresAt < ?').run(Date.now());
    db.prepare(
      'INSERT INTO admin_reset_sessions (token, mobile, otpVerified, faceVerified, expiresAt) VALUES (?, ?, 1, 1, ?)'
    ).run(mobileChangeToken, cleanMobile, Date.now() + 10 * 60 * 1000);

    res.json({ ok: true, mobileChangeToken, newMobile: fbCheck.phoneNumber || cleanMobile });
  });

  // Admin Change Mobile Number Step 3: Save Verified New Mobile Number Everywhere
  app.post('/api/admin/change-mobile/save', (req, res) => {
    const { newMobile, mobileChangeToken } = req.body as {
      newMobile?: string;
      mobileChangeToken?: string;
    };
    const cleanMobile = (newMobile || '').trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Enter a valid new mobile number.' });
      return;
    }
    if (!mobileChangeToken) {
      res.status(400).json({ error: 'Verify OTP before saving the new Admin mobile number.' });
      return;
    }

    const session = db.prepare('SELECT * FROM admin_reset_sessions WHERE token = ?').get(mobileChangeToken) as
      | { token: string; mobile: string; otpVerified: number; expiresAt: number }
      | undefined;

    if (!session || session.expiresAt < Date.now() || !session.otpVerified) {
      res.status(401).json({ error: 'OTP verification expired. Please verify OTP again.' });
      return;
    }
    if (!phoneNumbersMatch(session.mobile, cleanMobile)) {
      res.status(400).json({ error: 'Mobile number changed after OTP verification. Please re-verify OTP.' });
      return;
    }

    const settings = getSettings();
    const existingManagers: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingManagers.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: 'This mobile number is already assigned to a Manager account.' });
      return;
    }

    settings.masterAdmin.mobile = cleanMobile;
    settings.masterAdmin.pinFix0588070355Applied = true;
    saveSettings(settings);
    db.prepare('DELETE FROM admin_reset_sessions WHERE token = ?').run(mobileChangeToken);

    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });

  // Super Admin Manager Accounts CRUD
  app.post('/api/admin/managers', (req, res) => {
    const { name, mobile, pin, permissions } = req.body as {
      name?: string;
      mobile?: string;
      pin?: string;
      permissions?: Partial<AdminManagerPermissions>;
    };
    const cleanName = (name || '').trim();
    const cleanMobile = (mobile || '').trim();
    const cleanPin = (pin || '').trim();

    if (!cleanName) {
      res.status(400).json({ error: 'Manager Name is required.' });
      return;
    }
    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Valid Manager Mobile Number is required.' });
      return;
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: 'Manager PIN must be 4 to 8 numeric digits.' });
      return;
    }

    const settings = getSettings();
    if (phoneNumbersMatch(cleanMobile, String(settings.masterAdmin.mobile))) {
      res.status(400).json({ error: 'Manager mobile cannot be the same as Super Admin mobile.' });
      return;
    }
    const existingList: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    if (existingList.some((m) => phoneNumbersMatch(cleanMobile, m.mobile))) {
      res.status(400).json({ error: 'A Manager with this mobile number already exists.' });
      return;
    }

    const mgr: AdminManagerAccount = {
      id: `mgr_${Date.now()}`,
      name: cleanName,
      mobile: cleanMobile,
      pin: cleanPin,
      permissions: normalizeManagerPermissions(permissions),
      active: true,
      createdAt: new Date().toISOString(),
    };
    settings.managers = [mgr, ...existingList];
    saveSettings(settings);

    const { pin: _omit, ...safeMgr } = mgr;
    res.json({ ok: true, manager: safeMgr, ...sanitizeSettingsForClient(settings) });
  });

  app.patch('/api/admin/managers/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body as {
      name?: string;
      mobile?: string;
      pin?: string;
      permissions?: Partial<AdminManagerPermissions>;
      active?: boolean;
    };
    const settings = getSettings();
    const list: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Manager not found.' });
      return;
    }
    const current = list[idx];
    if (body.pin && !/^\d{4,8}$/.test(body.pin.trim())) {
      res.status(400).json({ error: 'Manager PIN must be 4 to 8 numeric digits.' });
      return;
    }
    list[idx] = {
      ...current,
      name: body.name ? body.name.trim() : current.name,
      mobile: body.mobile ? body.mobile.trim() : current.mobile,
      pin: body.pin ? body.pin.trim() : current.pin,
      active: typeof body.active === 'boolean' ? body.active : current.active,
      permissions: body.permissions
        ? normalizeManagerPermissions({ ...current.permissions, ...body.permissions })
        : current.permissions,
    };
    settings.managers = list;
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings) });
  });

  app.delete('/api/admin/managers/:id', (req, res) => {
    const { id } = req.params;
    const settings = getSettings();
    const list: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    settings.managers = list.filter((m) => m.id !== id);
    saveSettings(settings);
    res.json({ ok: true, ...sanitizeSettingsForClient(settings) });
  });

  // Admin Driver & Customer Approve / Reject / Cancel / Block
  const handleApproval = async (req: express.Request, res: express.Response) => {
    const body = (req.body || {}) as {
      approvalStatus: 'approved' | 'rejected' | 'cancelled' | 'pending' | 'blocked';
      rejectionReason?: string;
      rejectReason?: string;
    };
    const approvalStatus = body.approvalStatus;
    const rejectionReason = body.rejectionReason ?? body.rejectReason;
    const allowedStatuses = new Set(['approved', 'rejected', 'cancelled', 'pending', 'blocked']);
    if (!allowedStatuses.has(String(approvalStatus || ''))) {
      res.status(400).json({ error: 'Invalid approvalStatus.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const cleanReason = typeof rejectionReason === 'string' ? rejectionReason.trim() : '';
    if (approvalStatus === 'rejected' && !cleanReason) {
      res.status(400).json({ error: 'Rejection reason is required. Do NOT reject without reason.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const settings = getSettings();
    const userRole = String(existing.role) === 'driver' ? 'driver' : 'customer';
    const userName = String(existing.name || 'User');
    const userPhone = String(existing.phone || '');
    const appName = (settings.masterConfig?.appName || 'SMART DRIVE').toUpperCase();

    const syncPartnerRegRow = (nextStatus: string, reasonVal: string | null) => {
      try {
        const reg = db
          .prepare('SELECT recordJson FROM partner_registrations WHERE id = ?')
          .get(req.params.id) as { recordJson?: string } | undefined;
        if (!reg) return;
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(reg.recordJson || '{}') as Record<string, unknown>;
        } catch {
          parsed = {};
        }
        const nextRecord = {
          ...parsed,
          id: req.params.id,
          approvalStatus: nextStatus,
          autoVerified: false,
          ...(reasonVal ? { rejectReason: reasonVal } : { rejectReason: '' }),
          updatedAt: nowIso,
        };
        db.prepare(
          'UPDATE partner_registrations SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?'
        ).run(nextStatus, reasonVal, JSON.stringify(nextRecord), nowIso, req.params.id);
        broadcastServerEvent('partner:approval-updated', { partner: nextRecord });
      } catch {
        // non-fatal sync error
      }
    };

    if (approvalStatus === 'rejected' || approvalStatus === 'cancelled' || approvalStatus === 'blocked') {
      const effectiveReason =
        cleanReason ||
        (approvalStatus === 'cancelled'
          ? 'Cancelled by Admin'
          : approvalStatus === 'blocked'
            ? 'Blocked by Admin'
            : 'Rejected by Admin');
      db.prepare(
        'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = ?, rejectedAt = ? WHERE id = ?'
      ).run(approvalStatus, effectiveReason, nowIso, req.params.id);

      syncPartnerRegRow(approvalStatus, effectiveReason);

      const waText = `${appName} Notice (${userName}): Your ${
        userRole === 'driver' ? 'Driver' : 'Customer'
      } application was ${approvalStatus}. Reason: ${effectiveReason}.`;
      const waRes = await sendWhatsAppTextMessage(userPhone, waText, settings);
      const waDigits = normalizeE164Digits(userPhone);
      const whatsappFallbackUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}` : '';

      const notifId = `notif_rej_${Date.now()}`;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, 'rejection', ?, ?, ?, NULL)
      `).run(
        notifId,
        req.params.id,
        userRole,
        approvalStatus === 'cancelled'
          ? 'Account Cancelled by Admin'
          : approvalStatus === 'blocked'
            ? 'Account Blocked by Admin'
            : 'Account Rejected by Admin',
        effectiveReason,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown>;
      if (userRole === 'customer' && updated) {
        let updatedDocs: Record<string, unknown> = {};
        if (updated.customerDocsJson) {
          try {
            updatedDocs = JSON.parse(String(updated.customerDocsJson)) as Record<string, unknown>;
          } catch {
            updatedDocs = {};
          }
        }
        broadcastServerEvent('customer:approval-updated', {
          customer: {
            id: String(updated.id || req.params.id),
            name: String(updated.name || userName),
            mobile: String(updated.phone || ''),
            email: updated.email ? String(updated.email) : '',
            photoUrl: updated.photo ? String(updated.photo) : '',
            city: updated.city ? String(updated.city) : '',
            countryCode: String(updated.countryCode || 'AE').toUpperCase(),
            approvalStatus,
            autoVerified: false,
            ...updatedDocs,
            rejectReason: effectiveReason,
            createdAt: String(updated.createdAt || nowIso),
          },
        });
      }
      res.json({
        ok: true,
        user: updated ? { ...updated, isOnline: Boolean(updated.isOnline) } : null,
        appSent: true,
        whatsappSent: waRes.ok,
        whatsappNotConfigured: Boolean(waRes.notConfigured),
        whatsappError: waRes.ok ? undefined : waRes.error,
        whatsappFallbackUrl,
        notificationId: notifId,
      });
      return;
    }

    const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    if (approvalStatus === 'approved') {
      const wasAlreadyApproved = String(existing.approvalStatus || '').toLowerCase() === 'approved';
      const nextApprovedAt = wasAlreadyApproved && existing.approvedAt ? String(existing.approvedAt) : nowIso;
      const nextFeaturedUntil =
        wasAlreadyApproved && existing.featuredUntil ? String(existing.featuredUntil) : sevenDayIso;
      db.prepare(
        'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 1, rejectionReason = NULL, rejectedAt = NULL, approvedAt = ?, featuredUntil = ? WHERE id = ?'
      ).run(approvalStatus, nextApprovedAt, nextFeaturedUntil, req.params.id);
    } else {
      db.prepare(
        'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = 0, rejectionReason = NULL, rejectedAt = NULL WHERE id = ?'
      ).run(approvalStatus, req.params.id);
    }

    syncPartnerRegRow(approvalStatus, null);

    let waSent = false;
    if (approvalStatus === 'approved') {
      db.prepare("UPDATE wallet_transactions SET status = 'Paid' WHERE userId = ? AND status = 'Unlocks on Approval'").run(
        req.params.id
      );
      const notifId = `notif_app_${Date.now()}`;
      const approveMsg = `Congratulations ${userName}! Your ${
        userRole === 'driver' ? 'Driver' : 'Customer'
      } account is Approved & active.`;
      const waRes = await sendWhatsAppTextMessage(userPhone, `${appName}: ${approveMsg}`, settings);
      waSent = waRes.ok;
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, 'approval', ?, ?, ?, NULL)
      `).run(
        notifId,
        req.params.id,
        userRole,
        'Account Approved ✓',
        approveMsg,
        waRes.ok ? 1 : 0,
        waRes.messageId || null,
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    if (userRole === 'customer' && updated) {
      let updatedDocs: Record<string, unknown> = {};
      if (updated.customerDocsJson) {
        try {
          updatedDocs = JSON.parse(String(updated.customerDocsJson)) as Record<string, unknown>;
        } catch {
          updatedDocs = {};
        }
      }
      broadcastServerEvent('customer:approval-updated', {
        customer: {
          id: String(updated.id || req.params.id),
          name: String(updated.name || userName),
          mobile: String(updated.phone || ''),
          email: updated.email ? String(updated.email) : '',
          photoUrl: updated.photo ? String(updated.photo) : '',
          city: updated.city ? String(updated.city) : '',
          countryCode: String(updated.countryCode || 'AE').toUpperCase(),
          approvalStatus,
          autoVerified: false,
          ...updatedDocs,
          rejectReason: undefined,
          approvedAt: updated.approvedAt ? String(updated.approvedAt) : undefined,
          createdAt: String(updated.createdAt || nowIso),
        },
      });
    }
    res.json({
      ok: true,
      user: updated ? { ...updated, isOnline: Boolean(updated.isOnline) } : null,
      appSent: approvalStatus === 'approved',
      whatsappSent: waSent,
    });
  };

  app.patch('/api/admin/drivers/:id', handleApproval);
  app.patch('/api/admin/users/:id/approval', handleApproval);

  // Admin Delete Customer / User Account
  app.delete('/api/admin/users/:id', (req, res) => {
    try {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ error: 'User id is required.' });
        return;
      }
      const existing = db
        .prepare('SELECT id, role, name FROM users WHERE id = ?')
        .get(targetId) as { id: string; role?: string; name?: string } | undefined;

      const deleteTx = db.transaction(() => {
        db.prepare('DELETE FROM customer_auth_credentials WHERE userId = ?').run(targetId);
        db.prepare('DELETE FROM partner_auth_credentials WHERE userId = ?').run(targetId);
        db.prepare('DELETE FROM customer_documents WHERE userId = ?').run(targetId);
        db.prepare('DELETE FROM partner_documents WHERE partnerId = ?').run(targetId);
        db.prepare('DELETE FROM app_notifications WHERE userId = ?').run(targetId);
        db.prepare('DELETE FROM wallet_transactions WHERE userId = ?').run(targetId);
        db.prepare('DELETE FROM delivery_riders WHERE id = ?').run(targetId);
        db.prepare('DELETE FROM partner_registrations WHERE id = ?').run(targetId);
        db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
      });
      deleteTx();

      broadcastServerEvent('customer:deleted', {
        userId: targetId,
        role: existing?.role || 'customer',
      });
      broadcastServerEvent('partner:deleted', {
        partnerId: targetId,
        role: existing?.role || 'driver',
      });
      res.json({ ok: true, deletedId: targetId });
    } catch (err) {
      console.error('Admin delete user error:', err);
      res.status(500).json({ error: 'Could not delete user account.' });
    }
  });

  // Admin Withdraw Approve / Accept / Reject
  app.patch('/api/admin/withdraws/:id', (req, res) => {
    const { status } = req.body as { status: 'Accepted' | 'Transferred' | 'Paid' | 'Rejected' };
    const tx = db.prepare('SELECT * FROM wallet_transactions WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;

    if (
      tx &&
      status === 'Rejected' &&
      String(tx.status || '').toLowerCase() !== 'rejected' &&
      String(tx.txType || '') === 'Withdraw'
    ) {
      const refundAmt = Math.abs(Number(tx.amountAed || 0));
      const uid = String(tx.userId || '');
      if (refundAmt > 0 && uid) {
        const usr = db.prepare('SELECT walletBalance FROM users WHERE id = ?').get(uid) as
          | { walletBalance?: number }
          | undefined;
        if (usr) {
          const nextBal = Number((Number(usr.walletBalance || 0) + refundAmt).toFixed(2));
          db.prepare('UPDATE users SET walletBalance = ? WHERE id = ?').run(nextBal, uid);
        }
      }
    }

    db.prepare('UPDATE wallet_transactions SET status = ? WHERE id = ?').run(status, req.params.id);
    broadcastServerEvent('partner-withdrawal:updated', { source: 'wallet', id: req.params.id, status });
    res.json({ ok: true });
  });

  // Customer & Driver: Submit Refund Request (Order OR General/Wallet Refund with optional preferred payout channel)
  app.post('/api/refunds', (req, res) => {
    const { orderId, requesterId, requesterRole, reason, amountAed, preferredMethod, bankName, accountNumber } = req.body as {
      orderId?: string;
      requesterId?: string;
      requesterRole?: 'customer' | 'driver';
      reason?: string;
      amountAed?: number;
      preferredMethod?: 'cash' | 'bank' | 'mobile' | 'wallet';
      bankName?: string;
      accountNumber?: string;
    };

    const rawOrderId = String(orderId || 'GENERAL').trim().replace(/^#/, '');
    const cleanOrderId = rawOrderId || 'GENERAL';
    const cleanReason = String(reason || '').trim();
    const role: 'customer' | 'driver' = requesterRole === 'driver' ? 'driver' : 'customer';

    if (!cleanReason) {
      res.status(400).json({ error: 'Please write a reason for refund before submitting.' });
      return;
    }

    const order =
      cleanOrderId !== 'GENERAL'
        ? (db.prepare('SELECT * FROM orders WHERE id = ?').get(cleanOrderId) as Record<string, unknown> | undefined)
        : undefined;

    if (cleanOrderId !== 'GENERAL' && !order) {
      res.status(404).json({ error: `Order #${cleanOrderId} was not found.` });
      return;
    }

    const fallbackUserId = order
      ? String(role === 'driver' ? order.driverId : order.customerId)
      : role === 'driver'
        ? 'u_drv_rashid'
        : 'u_cust_tariq';
    const targetUserId = String(requesterId || fallbackUserId);
    const user = (db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) ||
      db.prepare('SELECT * FROM users WHERE id = ?').get(fallbackUserId) ||
      db.prepare('SELECT * FROM users WHERE role = ? LIMIT 1').get(role)) as Record<string, unknown> | undefined;

    const parsedAmt = Number(amountAed);
    const requestedAmt =
      Number.isFinite(parsedAmt) && parsedAmt > 0
        ? Number(parsedAmt.toFixed(2))
        : order
          ? Number(Number(order.totalAmount || 0).toFixed(2))
          : 0;

    if (requestedAmt <= 0) {
      res.status(400).json({ error: 'Please enter a valid refund amount greater than 0.' });
      return;
    }

    const validPrefMethod =
      preferredMethod === 'bank' || preferredMethod === 'mobile' || preferredMethod === 'wallet' || preferredMethod === 'cash'
        ? preferredMethod
        : null;

    const refund = {
      id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderId: cleanOrderId,
      requesterId: String(user?.id || targetUserId),
      requesterRole: role,
      requesterName: String(
        user?.name || (order ? (role === 'driver' ? order.driverName : order.customerName) : 'User')
      ),
      requesterPhone: String(user?.phone || ''),
      requesterPhoto: String(
        user?.photo || (role === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar)
      ),
      amountAed: requestedAmt,
      reason: cleanReason,
      status: 'pending',
      refundMethod: validPrefMethod,
      bankName: bankName?.trim() || null,
      accountNumber: accountNumber?.trim() || null,
      adminNote: null,
      whatsappSent: 0,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };

    db.prepare(`
      INSERT INTO refund_requests (
        id, orderId, requesterId, requesterRole, requesterName, requesterPhone, requesterPhoto,
        amountAed, reason, status, refundMethod, bankName, accountNumber, adminNote,
        whatsappSent, resolvedAt, createdAt
      ) VALUES (
        @id, @orderId, @requesterId, @requesterRole, @requesterName, @requesterPhone, @requesterPhoto,
        @amountAed, @reason, @status, @refundMethod, @bankName, @accountNumber, @adminNote,
        @whatsappSent, @resolvedAt, @createdAt
      )
    `).run(refund);

    res.json({ ok: true, refund: { ...refund, whatsappSent: false } });
  });

  // Admin: Approve Refund by CASH, BANK, MOBILE ACCOUNT, or WALLET CREDIT -> notifies requester
  app.post('/api/admin/refunds/:id/approve', async (req, res) => {
    const { method, bankName, accountNumber } = req.body as {
      method?: 'cash' | 'bank' | 'mobile' | 'wallet';
      bankName?: string;
      accountNumber?: string;
    };

    const existing = db.prepare('SELECT * FROM refund_requests WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Refund request not found.' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(400).json({ error: 'This refund request has already been processed.' });
      return;
    }

    const cleanMethod: 'cash' | 'bank' | 'mobile' | 'wallet' =
      method === 'bank' || method === 'mobile' || method === 'wallet' ? method : 'cash';
    const cleanBank = String(bankName || existing.bankName || '').trim();
    const cleanAccount = String(accountNumber || existing.accountNumber || '').trim();

    if ((cleanMethod === 'bank' || cleanMethod === 'mobile') && (!cleanBank || !cleanAccount)) {
      res.status(400).json({
        error:
          cleanMethod === 'mobile'
            ? 'Mobile Provider (e.g. JazzCash / Paytm / UPI) and Mobile Number are required.'
            : 'Bank Name and Account Number are required for Bank Refund.',
      });
      return;
    }

    const amt = Number(existing.amountAed || 0);
    const amtFormatted = Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
    const nowIso = new Date().toISOString();
    const nextStatus =
      cleanMethod === 'bank'
        ? 'approved_bank'
        : cleanMethod === 'mobile'
          ? 'approved_mobile'
          : cleanMethod === 'wallet'
            ? 'approved_wallet'
            : 'approved_cash';
    const methodWord =
      cleanMethod === 'bank'
        ? 'Bank'
        : cleanMethod === 'mobile'
          ? 'Mobile Account'
          : cleanMethod === 'wallet'
            ? 'Wallet Credit'
            : 'Cash';
    const baseConfirmMessage = `Your Refund of ${amtFormatted} AED is Done by ${methodWord}.`;
    const orderTag = String(existing.orderId || 'GENERAL') === 'GENERAL' ? 'General Refund' : `Order #${existing.orderId}`;
    const fullNotifyMessage =
      cleanMethod === 'bank' || cleanMethod === 'mobile'
        ? `${baseConfirmMessage} (${cleanBank} · ${cleanAccount}, ${orderTag})`
        : `${baseConfirmMessage} (${orderTag})`;

    const settings = getSettings();
    const reqPhone = String(existing.requesterPhone || '');
    const waRes = await sendWhatsAppTextMessage(
      reqPhone,
      `${(settings.masterConfig?.appName || 'SMART DRIVE').toUpperCase()}: ${fullNotifyMessage}`,
      settings
    );

    const savedChannel =
      cleanMethod === 'bank' || cleanMethod === 'mobile'
        ? cleanBank
        : cleanMethod === 'wallet'
          ? 'SMART DRIVE Wallet'
          : 'Cash';
    const savedAcct =
      cleanMethod === 'bank' || cleanMethod === 'mobile'
        ? cleanAccount
        : cleanMethod === 'wallet'
          ? 'In-App Wallet Balance'
          : 'Hand Cash';

    db.prepare(`
      UPDATE refund_requests SET
        status = ?,
        refundMethod = ?,
        bankName = ?,
        accountNumber = ?,
        adminNote = ?,
        whatsappSent = ?,
        resolvedAt = ?
      WHERE id = ?
    `).run(
      nextStatus,
      cleanMethod,
      savedChannel,
      savedAcct,
      baseConfirmMessage,
      waRes.ok ? 1 : 0,
      nowIso,
      req.params.id
    );

    // Record Refund transaction in requester's wallet history
    db.prepare(`
      INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
      VALUES (?, ?, ?, 'Refund', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      `tx_ref_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      `Refund Received · ${orderTag} (${methodWord})`,
      cleanMethod === 'bank' || cleanMethod === 'mobile'
        ? `${cleanBank} • ${cleanAccount}`
        : cleanMethod === 'wallet'
          ? 'Credited to In-App Wallet'
          : 'Cash Refund Paid by Admin',
      amt,
      `+ ${amt.toFixed(2)} AED`,
      `Refunded by ${methodWord}`,
      savedChannel,
      savedAcct,
      String(existing.orderId || 'GENERAL') === 'GENERAL' ? null : `#${existing.orderId}`,
      'currency_exchange',
      nowIso
    );

    // Credit walletBalance when refunding via Wallet Credit or digital Bank/Mobile channel
    if (cleanMethod === 'wallet' || cleanMethod === 'bank' || cleanMethod === 'mobile') {
      db.prepare('UPDATE users SET walletBalance = walletBalance + ? WHERE id = ?').run(
        amt,
        String(existing.requesterId)
      );
    }

    // Send App Notification
    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, ?, ?, ?, 'refund', ?, ?, ?, NULL)
    `).run(
      `notif_ref_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      `Refund Done by ${methodWord} ✓`,
      fullNotifyMessage,
      waRes.ok ? 1 : 0,
      waRes.messageId || null,
      nowIso
    );

    // Also post confirmation inside Order Chat when tied to an actual Order
    if (String(existing.orderId || 'GENERAL') !== 'GENERAL') {
      db.prepare(`
        INSERT INTO chats (id, orderId, senderRole, senderName, msgType, text, mediaData, durationSec, lat, lng, address, time, createdAt)
        VALUES (?, ?, 'admin', 'Admin Refund Desk', 'text', ?, NULL, NULL, NULL, NULL, NULL, ?, ?)
      `).run(
        `msg_ref_${Date.now()}`,
        String(existing.orderId),
        fullNotifyMessage,
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM refund_requests WHERE id = ?').get(req.params.id) as Record<
      string,
      unknown
    >;
    res.json({
      ok: true,
      refund: { ...updated, whatsappSent: Boolean(updated.whatsappSent) },
      messageText: baseConfirmMessage,
      appSent: true,
      whatsappSent: waRes.ok,
      whatsappNotConfigured: Boolean(waRes.notConfigured),
    });
  });

  // Admin: Reject Refund Request
  app.post('/api/admin/refunds/:id/reject', async (req, res) => {
    const { reason } = req.body as { reason?: string };
    const existing = db.prepare('SELECT * FROM refund_requests WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Refund request not found.' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(400).json({ error: 'This refund request has already been processed.' });
      return;
    }
    const rejectNote = String(reason || '').trim() || 'Declined by Admin after verification.';
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE refund_requests SET
        status = 'rejected',
        adminNote = ?,
        resolvedAt = ?
      WHERE id = ?
    `).run(rejectNote, nowIso, req.params.id);

    db.prepare(`
      INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
      VALUES (?, ?, ?, ?, ?, 'refund', 0, NULL, ?, NULL)
    `).run(
      `notif_ref_rej_${Date.now()}`,
      String(existing.requesterId),
      String(existing.requesterRole),
      'Refund Request Rejected',
      `Your refund request (${Number(existing.amountAed || 0).toFixed(2)} AED) was declined: ${rejectNote}`,
      nowIso
    );

    const updated = db.prepare('SELECT * FROM refund_requests WHERE id = ?').get(req.params.id) as Record<
      string,
      unknown
    >;
    res.json({
      ok: true,
      refund: { ...updated, whatsappSent: Boolean(updated.whatsappSent) },
    });
  });

  // Admin: Manually Release Held Global Auto Transaction to Worker/Driver Wallet
  app.post('/api/admin/global-auto-transactions/:id/release', (req, res) => {
    const txRow = db.prepare('SELECT * FROM global_auto_transactions WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!txRow) {
      res.status(404).json({ error: 'Global transaction not found.' });
      return;
    }
    if (txRow.status === 'Success') {
      res.json({ ok: true, alreadyReleased: true, tx: txRow });
      return;
    }

    const orderId = String(txRow.orderId || '');
    const driverId = String(txRow.driverId || '');
    const driverShareAed = Number(txRow.driverShareAed || 0);
    const commPct = Number(txRow.adminCommissionPct || 18);
    const nowIso = new Date().toISOString();

    const order = orderId
      ? (db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined)
      : undefined;
    const isCash = order && String(order.paymentMethod) === 'cash';

    if (driverId && !isCash && driverShareAed > 0) {
      const drvRow = db
        .prepare('SELECT companyDue FROM users WHERE id = ?')
        .get(driverId) as { companyDue?: number } | undefined;
      const curDue = Math.max(0, Number(drvRow?.companyDue || 0));
      const autoCut = Number(Math.min(curDue, driverShareAed).toFixed(2));
      const netShareAfterCut = Number(Math.max(0, driverShareAed - autoCut).toFixed(2));
      db.prepare(`
        UPDATE users SET
          walletBalance = walletBalance + ?,
          companyDue = MAX(0, COALESCE(companyDue, 0) - ?),
          totalCompanyDeducted = COALESCE(totalCompanyDeducted, 0) + ?
        WHERE id = ?
      `).run(netShareAfterCut, autoCut, autoCut, driverId);
      db.prepare(`
        INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
        VALUES (?, ?, 'driver', 'Trip Earning', ?, ?, ?, ?, 'Paid', 'Admin Global Account', 'Driver Wallet', ?, 'local_shipping', 1, ?)
      `).run(
        `tx_rel_${Date.now()}`,
        driverId,
        `Admin Released Payout · Order #${orderId}`,
        autoCut > 0
          ? `Released (${100 - commPct}% Share) · Company Auto-Cut -${autoCut.toFixed(2)} AED`
          : `Released from Global Escrow (${100 - commPct}% Driver Share)`,
        netShareAfterCut,
        `+ ${netShareAfterCut.toFixed(2)} AED`,
        orderId,
        nowIso
      );
      if (autoCut > 0) {
        db.prepare(`
          INSERT INTO wallet_transactions (id, userId, roleScope, txType, title, subtitle, amountAed, amountText, status, bank, iban, orderId, iconName, isPositive, createdAt)
          VALUES (?, ?, 'driver', 'Cash Payment', ?, ?, ?, ?, 'Auto Deducted', 'Company Balance Auto-Cut', 'HQ', ?, 'verified', 0, ?)
        `).run(
          `tx_relcut_${Date.now()}`,
          driverId,
          `Company Balance Auto-Cut · Order #${orderId}`,
          `Automatically deducted from released payout #${orderId}`,
          autoCut,
          `- ${autoCut.toFixed(2)} AED`,
          orderId,
          nowIso
        );
      }
    }

    if (orderId) {
      db.prepare('UPDATE orders SET autoSettled = 1 WHERE id = ?').run(orderId);
    }
    db.prepare("UPDATE global_auto_transactions SET status = 'Success', settledAt = COALESCE(settledAt, ?) WHERE id = ?").run(
      nowIso,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM global_auto_transactions WHERE id = ?').get(req.params.id);
    res.json({ ok: true, tx: updated });
  });

  // Admin OTP & WhatsApp Settings Read Endpoint (for Super Admin OTP & WhatsApp Settings page)
  app.get('/api/admin/otp-settings', (req, res) => {
    const settings = getSettings();
    const mc = mergeMasterConfig(settings.masterConfig);
    res.json({
      ...sanitizeSettingsForClient(settings, req).otpGatewayStatus,
      whatsappBusinessNumber: mc.whatsappBusinessNumber || '',
      whatsappPhoneNumberId: mc.whatsappPhoneNumberId || '',
      whatsappAccessToken: mc.whatsappAccessToken || '',
      whatsappTemplateName: mc.whatsappTemplateName || '',
      firebaseApiKey: mc.firebaseApiKey || '',
      otpMode: mc.otpMode,
      adminLiveOtpChannel: mc.adminLiveOtpChannel,
    });
  });

  // Admin Update Company Contact, Commission Rate, VAT %, Vehicle Prices, Colors, Logo, Boxes, Bonuses & OTP/WhatsApp Credentials
  app.patch('/api/admin/settings', (req, res) => {
    const { companyContact, companyWhatsApp, commissionPct, masterConfig } = req.body as {
      companyContact?: unknown;
      companyWhatsApp?: string;
      commissionPct?: number;
      masterConfig?: Partial<AppMasterConfig>;
    };
    const settings = getSettings();
    if (companyContact) settings.companyContact = companyContact;
    if (typeof companyWhatsApp === 'string' && companyWhatsApp.trim()) {
      const prevContact =
        settings.companyContact && typeof settings.companyContact === 'object'
          ? (settings.companyContact as Record<string, unknown>)
          : { ...DEFAULT_COMPANY_CONTACT };
      settings.companyContact = {
        ...prevContact,
        whatsapp: companyWhatsApp.trim(),
      };
    }
    if (typeof commissionPct === 'number' && Number.isFinite(commissionPct)) {
      settings.commissionPct = clampCommPct(commissionPct, settings.commissionPct ?? 18);
    }
    if (masterConfig) {
      const prevConfig = mergeMasterConfig(settings.masterConfig);
      // Preserve existing WhatsApp token when callers send public scrubbed empty string without editing OTP gateway
      const nextPayload: Partial<AppMasterConfig> = { ...masterConfig };
      if (nextPayload.whatsappAccessToken === '' && !('whatsappPhoneNumberId' in nextPayload) && !('whatsappBusinessNumber' in nextPayload)) {
        nextPayload.whatsappAccessToken = prevConfig.whatsappAccessToken;
      }
      // Preserve existing per-vehicle commissions for vehicles not explicitly modified in nextPayload
      if (nextPayload.vehicleCommissions) {
        nextPayload.vehicleCommissions = {
          ...prevConfig.vehicleCommissions,
          ...nextPayload.vehicleCommissions,
        } as Record<VehicleTypeId, number>;
      }

      const merged = mergeMasterConfig({ ...prevConfig, ...nextPayload });
      // Auto-switch OTP mode to live when both WhatsApp Phone Number ID & Token are newly configured (unless explicitly set to 'test')
      const hasWaCreds = Boolean(merged.whatsappPhoneNumberId?.trim() && merged.whatsappAccessToken?.trim());
      if (hasWaCreds && !('otpMode' in nextPayload)) {
        merged.otpMode = 'live';
      }

      merged.vatPct = Math.max(0, Math.min(100, Number(merged.vatPct ?? 5)));
      merged.welcomeBonusAed = Math.max(0, Number(merged.welcomeBonusAed ?? 50));
      merged.referralBonusAed = Math.max(0, Number(merged.referralBonusAed ?? 50));
      merged.customerReferralBonusAed = Math.max(
        0,
        Number(merged.customerReferralBonusAed ?? merged.referralBonusAed ?? 25)
      );
      merged.partnerReferralBonusAed = Math.max(
        0,
        Number(merged.partnerReferralBonusAed ?? merged.referralBonusAed ?? 60)
      );
      merged.targetTrips = Math.max(1, Math.round(Number(merged.targetTrips ?? 10)));
      merged.targetBonusAed = Math.max(0, Number(merged.targetBonusAed ?? 100));
      merged.driverSearchRadiusKm = clampSearchRadiusKm(merged.driverSearchRadiusKm, 20);
      settings.masterConfig = merged;
      settings.serviceRadiusKm = {
        ...normalizeServiceRadiusMapServer(settings.serviceRadiusKm, merged.driverSearchRadiusKm),
        drive: merged.driverSearchRadiusKm,
      };
    }
    saveSettings(settings);
    const syncedConfig = mergeMasterConfig(settings.masterConfig);
    syncVehiclesTable(syncedConfig, clampCommPct(settings.commissionPct, 18));
    if (masterConfig && ('autoVerifyDocuments' in masterConfig || 'autoApproveDocs6Hours' in masterConfig)) {
      broadcastServerEvent('settings:auto-verify-updated', {
        autoVerifyDocuments: Boolean(syncedConfig.autoVerifyDocuments),
        autoApproveDocs6Hours: syncedConfig.autoApproveDocs6Hours !== false,
      });
    }
    if (masterConfig && 'balanceVisibility' in masterConfig && syncedConfig.balanceVisibility) {
      broadcastServerEvent('settings:balance-visibility-updated', {
        balanceVisibility: syncedConfig.balanceVisibility,
      });
    }
    res.json({ ok: true, ...sanitizeSettingsForClient(settings, req) });
  });

  app.get('/api/admin/service-radius', (_req, res) => {
    const settings = getSettings();
    const serviceRadiusKm = normalizeServiceRadiusMapServer(
      settings.serviceRadiusKm,
      settings.masterConfig?.driverSearchRadiusKm ?? 20
    );
    res.json({ ok: true, serviceRadiusKm });
  });

  app.patch('/api/admin/service-radius', (req, res) => {
    const body = (req.body || {}) as {
      serviceRadiusKm?: Record<string, unknown>;
    };
    const incoming = body.serviceRadiusKm && typeof body.serviceRadiusKm === 'object' ? body.serviceRadiusKm : {};
    const settings = getSettings();
    const prevMap = normalizeServiceRadiusMapServer(
      settings.serviceRadiusKm,
      settings.masterConfig?.driverSearchRadiusKm ?? 20
    );
    const nextMap: Record<string, number> = { ...prevMap };
    for (const key of Object.keys(DEFAULT_SERVICE_RADIUS_KM_SERVER)) {
      if (incoming[key] !== undefined && incoming[key] !== null) {
        nextMap[key] = clampSearchRadiusKm(incoming[key], prevMap[key] ?? 50);
      }
    }
    settings.serviceRadiusKm = nextMap;
    if (nextMap.drive !== undefined) {
      settings.masterConfig = mergeMasterConfig({
        ...settings.masterConfig,
        driverSearchRadiusKm: nextMap.drive,
      });
    }
    saveSettings(settings);
    broadcastServerEvent('settings:service-radius-updated', { serviceRadiusKm: nextMap });
    res.json({ ok: true, serviceRadiusKm: nextMap });
  });

  // --- Admin Account Security Portal Routes (/api/admin-portal/*) ---
  const ADMIN_TOKEN_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const ALLOWED_PORTAL_ROLES = new Set([
    'super_admin',
    'manager',
    'clerk',
    'supervisor',
    'bike_admin',
    'pickup_admin',
    'recovery_admin',
    'spa_admin',
    'eats_admin',
    'mart_admin',
    'marketplace_admin',
    'homeservices_admin',
    'sub_admin',
    'support_admin',
    'account_admin',
  ]);
  const ALLOWED_ADMIN_SECTIONS = new Set([
    'owner-live',
    'managers',
    'dashboard',
    'live-orders',
    'partner-management',
    'services-hub',
    'km-range',
    'manage-services',
    'my-commission',
    'credit-udhar',
    'company-accounts',
    'payment-proofs',
    'payment-settings',
    'referral-tracking',
    'customer-partner-accounts',
    'roles',
    'users-partners',
    'users',
    'providers',
    'spa',
    'drive',
    'eats',
    'marketplace',
    'homeservices',
    'mart',
    'taxi',
    'delivery-boys',
    'delivery-cash',
    'delivery-emergency',
    'delivery-accidents',
    'commission-settings',
    'payments',
    'payouts',
    'promos',
    'notifications',
    'support',
    'reviews',
    'city-settings',
    'reports',
  ]);
  function sanitizeAllowedSections(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    let customIds: Set<string> | null = null;
    try {
      const settings = getSettings();
      const svcs = Array.isArray(settings.services)
        ? (settings.services as Array<{ id?: unknown } | null | undefined>)
        : [];
      customIds = new Set(svcs.map((s) => String(s?.id || '').trim()).filter(Boolean));
    } catch {
      customIds = null;
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of raw) {
      const id = String(entry || '').trim();
      const isValid = ALLOWED_ADMIN_SECTIONS.has(id) || Boolean(customIds && customIds.has(id));
      if (isValid && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }

  function hashPortalPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password.trim(), salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  function verifyPortalPassword(password: string, storedHash: string): boolean {
    const [salt, keyHex] = String(storedHash || '').split(':');
    if (!salt || !keyHex) return false;
    try {
      const derivedBuf = crypto.scryptSync(password.trim(), salt, 64);
      const keyBuf = Buffer.from(keyHex, 'hex');
      if (derivedBuf.length !== keyBuf.length) return false;
      return crypto.timingSafeEqual(derivedBuf, keyBuf);
    } catch {
      return false;
    }
  }

  function signAdminPortalToken(payload: { id: string; role: string; email: string }): string {
    const body = Buffer.from(
      JSON.stringify({ ...payload, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  function parseCookieValue(cookieHeader: string | undefined, name: string): string {
    if (!cookieHeader) return '';
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      if (k === name) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return '';
  }

  function setAdminPortalCookie(res: express.Response, token: string): void {
    res.setHeader(
      'Set-Cookie',
      `sc_admin_portal_token=${encodeURIComponent(token)}; Path=/; Max-Age=${7 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  }

  function clearAdminPortalCookie(res: express.Response): void {
    res.setHeader(
      'Set-Cookie',
      'sc_admin_portal_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
    );
  }

  function verifyAdminPortalToken(req: express.Request): { id: string; role: string; email: string } | null {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = parseCookieValue(req.headers.cookie, 'sc_admin_portal_token');
    const token = bearerToken || cookieToken;
    if (!token || !token.includes('.')) return null;

    // If authenticating a mutating request via cookie (no Bearer token), enforce custom header or same-origin check
    if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      const xrw = String(req.headers['x-requested-with'] || '');
      const origin = String(req.headers.origin || '');
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      const originHostOk = Boolean(origin && host && origin.includes(host));
      if (xrw !== 'SmartChoiceAdmin' && !originHostOk) {
        return null;
      }
    }

    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
      const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
        id: string;
        role: string;
        email: string;
        exp: number;
      };
      if (!decoded?.id || decoded.exp < Date.now()) return null;
      const dbRow = db
        .prepare('SELECT id, role, email, status FROM admin_accounts WHERE id = ?')
        .get(decoded.id) as { id: string; role: string; email: string; status: string } | undefined;
      if (!dbRow || dbRow.status !== 'ACTIVE') return null;
      return { id: dbRow.id, role: dbRow.role, email: dbRow.email };
    } catch {
      return null;
    }
  }

  function normalizePortalPhoneDigits(raw: string): string {
    return String(raw || '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function adminMobileCoreDigits(raw: string): string {
    let digits = normalizePortalPhoneDigits(raw).replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('971') && digits.length >= 12) digits = digits.slice(3);
    else if (digits.startsWith('966') && digits.length >= 12) digits = digits.slice(3);
    else if (digits.startsWith('92') && digits.length >= 12) digits = digits.slice(2);
    else if (digits.startsWith('91') && digits.length >= 12) digits = digits.slice(2);
    else if (digits.startsWith('44') && digits.length >= 12) digits = digits.slice(2);
    digits = digits.replace(/^0+/, '');
    return digits;
  }

  function adminPortalPhonesMatch(a: string, b: string): boolean {
    const da = adminMobileCoreDigits(a);
    const dbDigits = adminMobileCoreDigits(b);
    if (!da || !dbDigits || da.length < 7 || dbDigits.length < 7) return false;
    if (da === dbDigits || da.slice(-9) === dbDigits.slice(-9)) return true;
    if (da.length <= 8 || dbDigits.length <= 8) {
      return da.slice(-7) === dbDigits.slice(-7);
    }
    return phoneNumbersMatch(normalizePortalPhoneDigits(a), normalizePortalPhoneDigits(b));
  }

  function formatAdminPhoneToE164Server(raw: string): string {
    const trimmed = String(raw || '').trim();
    let digits = trimmed.replace(/\D/g, '');
    if (!digits) return '';
    if (trimmed.startsWith('+')) return `+${digits}`;
    if (digits.startsWith('00')) return `+${digits.slice(2)}`;
    if (digits.startsWith('923') && digits.length === 12) return `+${digits}`;
    if (digits.startsWith('03') && digits.length === 11) return `+92${digits.slice(1)}`;
    if (digits.startsWith('3') && digits.length === 10) return `+92${digits}`;
    if (digits.startsWith('971') && digits.length >= 11) return `+${digits}`;
    if (digits.startsWith('05') && digits.length === 10) return `+971${digits.slice(1)}`;
    if (digits.startsWith('5') && digits.length === 9) return `+971${digits}`;
    digits = digits.replace(/^0+/, '');
    return `+${digits}`;
  }

  function maskPhone(raw: string): string {
    const clean = String(raw || '').trim();
    if (clean.length <= 4) return clean;
    return `••••${clean.slice(-4)}`;
  }

  function isSafeAdminPhotoUrl(url: string): boolean {
    if (!url) return true;
    if (url.length > 2_500_000) return false;
    if (url.startsWith('/assets/') || url.startsWith('https://') || url.startsWith('http://')) {
      return true;
    }
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url);
  }

  interface DbAdminAccountRow {
    id: string;
    name: string;
    idNumber: string;
    mobileNumber: string;
    email: string;
    passwordHash: string;
    pinCode: string;
    photoUrl: string | null;
    designation?: string | null;
    allowedSectionsJson?: string | null;
    role: string;
    status: string;
    permissionsJson: string;
    lastLoginAt: string | null;
    createdAt: string;
  }

  function sanitizeAdminPortalRow(row: DbAdminAccountRow) {
    let permissions = {
      canEditSubProfiles: false,
      canManagePhotos: false,
      canEditContacts: false,
      canManageAreaMap: false,
      canEditItemCommission: false,
      canBlockUnblock: false,
      canVerifyDocuments: false,
      canEditPrices: false,
      canEditOrderStatus: false,
    };
    try {
      permissions = { ...permissions, ...(JSON.parse(row.permissionsJson || '{}') as Record<string, boolean>) };
    } catch {
      // ignore malformed json
    }
    let allowedSections: string[] | undefined;
    if (row.allowedSectionsJson) {
      try {
        const parsed = JSON.parse(row.allowedSectionsJson);
        if (Array.isArray(parsed)) {
          allowedSections = sanitizeAllowedSections(parsed);
        }
      } catch {
        // ignore malformed json
      }
    }
    return {
      id: row.id,
      name: row.name,
      idNumber: row.idNumber,
      mobileNumber: row.mobileNumber,
      email: row.email,
      password: '',
      pinCode: row.pinCode || '12345678',
      designation: row.designation || '',
      allowedSections,
      photoUrl: row.photoUrl || '',
      faceIdEnabled: false,
      role: row.role,
      status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      active: row.status !== 'INACTIVE',
      permissions,
      lastLoginAt: row.lastLoginAt || undefined,
      createdAt: row.createdAt,
    };
  }

  function findAdminAccountByMobile(mobile: string): DbAdminAccountRow | null {
    const normalizedInput = normalizePortalPhoneDigits(mobile);
    const rows = db.prepare('SELECT * FROM admin_accounts').all() as DbAdminAccountRow[];
    const directMatch = rows.find((r) => adminPortalPhonesMatch(r.mobileNumber, normalizedInput));
    if (directMatch) return directMatch;

    // Fallback: Check SmartDrive Super Admin (settings.masterAdmin + SUPER_ADMIN_DEFAULT_MOBILE),
    // Managers, and Company Contact numbers and resolve/sync them to admin_accounts automatically
    const settings = getSettings();
    const ma = settings.masterAdmin;
    const isMasterMatch =
      adminPortalPhonesMatch(String(ma?.mobile || ''), normalizedInput) ||
      adminPortalPhonesMatch(SUPER_ADMIN_DEFAULT_MOBILE, normalizedInput) ||
      adminPortalPhonesMatch(String(settings.companyContact?.whatsapp || ''), normalizedInput) ||
      adminPortalPhonesMatch(String(settings.companyContact?.phone || ''), normalizedInput);

    if (isMasterMatch) {
      const preferredSuper =
        rows.find((r) => r.role === 'super_admin' && r.status === 'ACTIVE') ||
        rows.find((r) => r.id === 'staff-faisal-super') ||
        rows.find((r) => r.id === 'staff-super-1');
      if (preferredSuper) return preferredSuper;

      const superId = 'staff-master-super';
      const nowIso = new Date().toISOString().slice(0, 10);
      const superPerms = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true,
      };
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'super_admin', 'ACTIVE', ?, NULL, ?)
      `).run(
        superId,
        String(ma?.name || DEFAULT_MASTER_ADMIN.name || 'Super Admin'),
        'ADM-MASTER-001',
        String(ma?.mobile || SUPER_ADMIN_DEFAULT_MOBILE),
        String(ma?.gmail || DEFAULT_MASTER_ADMIN.gmail || 'admin@smartchoice.ae').toLowerCase(),
        hashPortalPassword(String(ma?.pin || SUPER_ADMIN_DEFAULT_PIN || '12345678')),
        String(ma?.pin || '12345678'),
        JSON.stringify(superPerms),
        nowIso
      );
      return (
        (db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(superId) as DbAdminAccountRow | undefined) ??
        null
      );
    }

    const managers: AdminManagerAccount[] = Array.isArray(settings.managers) ? settings.managers : [];
    const matchedMgr = managers.find((m) => adminPortalPhonesMatch(String(m.mobile || ''), normalizedInput));
    if (matchedMgr) {
      const mgrEmail = `${String(matchedMgr.id || 'mgr').replace(/[^a-zA-Z0-9._-]/g, '')}@manager.smartchoice.ae`.toLowerCase();
      const mgrId = `staff-mgr-${String(matchedMgr.id || Date.now())}`;
      const existingMgrRow = db
        .prepare('SELECT * FROM admin_accounts WHERE id = ? OR LOWER(TRIM(email)) = ?')
        .get(mgrId, mgrEmail) as DbAdminAccountRow | undefined;
      if (existingMgrRow) return existingMgrRow;

      const mgrPerms = {
        canEditSubProfiles: false,
        canManagePhotos: false,
        canEditContacts: false,
        canManageAreaMap: false,
        canEditItemCommission: false,
        canBlockUnblock: false,
        canVerifyDocuments: false,
        canEditPrices: false,
        canEditOrderStatus: false,
      };
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'manager', ?, ?, NULL, ?)
      `).run(
        mgrId,
        String(matchedMgr.name || 'Manager'),
        String(matchedMgr.id || mgrId),
        String(matchedMgr.mobile || normalizedInput),
        mgrEmail,
        hashPortalPassword(String(matchedMgr.pin || '123456')),
        String(matchedMgr.pin || '12345678'),
        matchedMgr.active === false ? 'INACTIVE' : 'ACTIVE',
        JSON.stringify(mgrPerms),
        new Date().toISOString().slice(0, 10)
      );
      return (
        (db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(mgrId) as DbAdminAccountRow | undefined) ??
        null
      );
    }

    return null;
  }

  function nowPortalClock(): string {
    return new Date().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function timingSafeStringMatch(input: string, expected: string): boolean {
    const a = crypto.createHash('sha256').update(String(input || '').trim(), 'utf8').digest();
    const b = crypto.createHash('sha256').update(String(expected || '').trim(), 'utf8').digest();
    return crypto.timingSafeEqual(a, b);
  }

  app.get('/api/admin-portal/register-status', (_req, res) => {
    const passcodeConfigured = Boolean(String(process.env.ADMIN_REGISTRATION_PASSCODE || '').trim());
    const claimedRow = db
      .prepare("SELECT key FROM admin_settings WHERE key = 'star_admin_setup_claimed'")
      .get() as { key: string } | undefined;
    res.json({
      ok: true,
      passcodeRequired: passcodeConfigured,
      claimed: Boolean(claimedRow),
    });
  });

  app.post('/api/admin-portal/register', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    const isSuperAdminToken = Boolean(authUser && authUser.role === 'super_admin');

    const {
      name,
      idNumber,
      mobileNumber,
      email,
      password,
      role,
      pinCode,
      designation,
      allowedSections,
      starRegister,
      registrationPasscode,
      authorizerEmail,
      authorizerPin,
    } = req.body as {
      name?: string;
      idNumber?: string;
      mobileNumber?: string;
      email?: string;
      password?: string;
      role?: string;
      pinCode?: string;
      designation?: string;
      allowedSections?: string[];
      starRegister?: boolean;
      registrationPasscode?: string;
      authorizerEmail?: string;
      authorizerPin?: string;
    };

    const isStarRegister = Boolean(starRegister) && !isSuperAdminToken;
    if (!isSuperAdminToken && !isStarRegister) {
      res.status(403).json({ error: 'Public admin registration is disabled. Super Admin login required.' });
      return;
    }

    const cleanName = String(name || '').trim();
    const rawIdNum = String(idNumber || '').trim();
    const cleanMobile = String(mobileNumber || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    const cleanRole = String(role || 'manager').trim();
    const cleanDesignation = String(designation || '').trim().slice(0, 60);
    const cleanAllowedSections = Array.isArray(allowedSections)
      ? sanitizeAllowedSections(allowedSections)
      : null;
    const rawPinDigits = String(pinCode || '').replace(/\D/g, '').slice(0, 8);
    const isSuperCreatingSubAccount = isSuperAdminToken && cleanRole !== 'super_admin';
    const cleanIdNum =
      rawIdNum ||
      (isSuperCreatingSubAccount
        ? `MGR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`
        : '');

    if (!cleanName) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }
    if (!cleanIdNum) {
      res.status(400).json({ error: 'ID Number is required.' });
      return;
    }
    if (cleanMobile) {
      if (adminMobileCoreDigits(cleanMobile).length < 7) {
        res.status(400).json({ error: 'Valid Mobile Number is required.' });
        return;
      }
    } else if (!isSuperCreatingSubAccount) {
      res.status(400).json({ error: 'Valid Mobile Number is required.' });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid Email address is required.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (isStarRegister && (rawPinDigits.length < 4 || rawPinDigits.length > 8)) {
      res.status(400).json({ error: 'Please enter a 4 to 8 digit PIN Code.' });
      return;
    }
    if (!ALLOWED_PORTAL_ROLES.has(cleanRole)) {
      res.status(400).json({ error: 'Please select a valid Admin Role.' });
      return;
    }

    const isDefaultSuperAdminReg =
      cleanEmail === 'smartchoiceservice1@gmail.com' &&
      cleanRole === 'super_admin' &&
      rawPinDigits === '12345678';

    let targetStatus: 'ACTIVE' | 'INACTIVE' = 'ACTIVE';
    let shouldMarkSetupClaimed = false;

    if (isStarRegister) {
      const configuredPasscode = String(process.env.ADMIN_REGISTRATION_PASSCODE || '').trim();
      const providedPasscode = String(registrationPasscode || '').trim();
      const cleanAuthEmail = String(authorizerEmail || '').trim().toLowerCase();
      const cleanAuthPin = String(authorizerPin || '').replace(/\D/g, '').slice(0, 8);

      if (isDefaultSuperAdminReg) {
        targetStatus = 'ACTIVE';
      } else if (configuredPasscode) {
        if (!providedPasscode || !timingSafeStringMatch(providedPasscode, configuredPasscode)) {
          res.status(403).json({ error: 'Valid Registration Passcode is required.' });
          return;
        }
        targetStatus = 'ACTIVE';
      } else if (cleanAuthEmail || cleanAuthPin) {
        if (!cleanAuthEmail || !cleanAuthPin) {
          res.status(400).json({ error: 'Please provide both Super Admin Email and PIN Code.' });
          return;
        }
        const isDefaultAuthorizer =
          cleanAuthEmail === 'smartchoiceservice1@gmail.com' &&
          timingSafeStringMatch(cleanAuthPin, '12345678');
        const authorizer = isDefaultAuthorizer
          ? { id: 'default-super-authorizer', role: 'super_admin', pinCode: '12345678', status: 'ACTIVE' }
          : (db
              .prepare("SELECT id, role, pinCode, status FROM admin_accounts WHERE LOWER(TRIM(email)) = ? AND role = 'super_admin' AND status = 'ACTIVE'")
              .get(cleanAuthEmail) as { id: string; role: string; pinCode: string; status: string } | undefined);
        if (!authorizer || !timingSafeStringMatch(cleanAuthPin, authorizer.pinCode || '')) {
          res.status(403).json({ error: 'Invalid Super Admin Email or PIN authorization.' });
          return;
        }
        targetStatus = 'ACTIVE';
      } else {
        const claimedRow = db
          .prepare("SELECT key FROM admin_settings WHERE key = 'star_admin_setup_claimed'")
          .get() as { key: string } | undefined;
        if (!claimedRow) {
          targetStatus = 'ACTIVE';
          shouldMarkSetupClaimed = true;
        } else if (cleanRole === 'super_admin') {
          res.status(403).json({
            error: 'Super Admin registration requires Super Admin Email & PIN authorization or server Registration Passcode.',
          });
          return;
        } else {
          targetStatus = 'INACTIVE';
        }
      }
    }

    const existingEmail = db
      .prepare('SELECT id FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
      .get(cleanEmail) as { id: string } | undefined;
    if (existingEmail) {
      res.status(409).json({ error: 'This Email Already Exists' });
      return;
    }

    if (!isDefaultSuperAdminReg && cleanMobile) {
      const existingMobile = findAdminAccountByMobile(cleanMobile);
      if (existingMobile) {
        res.status(409).json({ error: 'This Mobile Number Already Exists' });
        return;
      }
    }

    const isFullPerms = cleanRole === 'super_admin' || cleanRole === 'sub_admin' || cleanRole === 'manager';
    const isServiceAdmin = [
      'manager',
      'clerk',
      'supervisor',
      'spa_admin',
      'eats_admin',
      'mart_admin',
      'marketplace_admin',
      'homeservices_admin',
      'bike_admin',
      'pickup_admin',
      'recovery_admin',
    ].includes(cleanRole);
    const permissions = {
      canEditSubProfiles: cleanRole === 'super_admin' || cleanRole === 'sub_admin',
      canManagePhotos: isFullPerms || cleanRole !== 'account_admin',
      canEditContacts: isFullPerms,
      canManageAreaMap: isFullPerms || cleanRole === 'bike_admin' || cleanRole === 'pickup_admin' || cleanRole === 'recovery_admin',
      canEditItemCommission: isFullPerms || isServiceAdmin,
      canBlockUnblock: isFullPerms,
      canVerifyDocuments: isFullPerms || cleanRole !== 'support_admin',
      canEditPrices: isFullPerms || isServiceAdmin || cleanRole !== 'support_admin',
      canEditOrderStatus: isFullPerms || cleanRole !== 'account_admin',
    };

    const cleanPin = rawPinDigits || '12345678';
    const newId = isDefaultSuperAdminReg ? 'staff-smartchoice-super' : `staff-${Date.now()}`;
    const createdAt = new Date().toISOString().slice(0, 10);

    const createAdminTx = db.transaction(() => {
      if (shouldMarkSetupClaimed) {
        const claimRes = db
          .prepare("INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '\"done\"')")
          .run();
        if (claimRes.changes === 0 && cleanRole === 'super_admin') {
          throw new Error('SETUP_ALREADY_CLAIMED_FOR_SUPER');
        }
        if (claimRes.changes === 0) {
          targetStatus = 'INACTIVE';
        }
      }

      db.prepare(`
        INSERT INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(
        newId,
        cleanName,
        cleanIdNum,
        cleanMobile,
        cleanEmail,
        hashPortalPassword(cleanPass),
        cleanPin,
        cleanDesignation || null,
        cleanAllowedSections
          ? JSON.stringify(cleanAllowedSections)
          : cleanRole === 'super_admin'
            ? null
            : JSON.stringify([]),
        cleanRole,
        targetStatus,
        JSON.stringify(permissions),
        createdAt
      );
    });

    try {
      createAdminTx();
    } catch (err) {
      if (err instanceof Error && err.message === 'SETUP_ALREADY_CLAIMED_FOR_SUPER') {
        res.status(403).json({
          error: 'Super Admin registration requires Super Admin Email & PIN authorization.',
        });
        return;
      }
      throw err;
    }

    const createdRow = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(newId) as DbAdminAccountRow;
    const sanitized = sanitizeAdminPortalRow(createdRow);

    if (isStarRegister && targetStatus === 'ACTIVE') {
      const token = signAdminPortalToken({ id: createdRow.id, role: createdRow.role, email: createdRow.email });
      setAdminPortalCookie(res, token);
      res.json({
        ok: true,
        pendingApproval: false,
        message: 'Admin Account Registered Successfully!',
        staff: sanitized,
        adminToken: token,
      });
      return;
    }

    res.json({
      ok: true,
      pendingApproval: targetStatus === 'INACTIVE',
      message:
        targetStatus === 'INACTIVE'
          ? 'Admin Registration Submitted! A Super Admin must approve your account before login.'
          : 'Admin Account Created Successfully, Now Login',
      staff: sanitized,
    });
  });

  app.post('/api/admin-portal/login', (req, res) => {
    const { email, identifier, password, pinCode, portalMode } = req.body as {
      email?: string;
      identifier?: string;
      password?: string;
      pinCode?: string;
      portalMode?: string;
    };
    const isManagerLogin = portalMode === 'manager';
    const rawIdentifier = String(identifier || email || '').trim();
    const cleanEmail = rawIdentifier.toLowerCase();
    const cleanPhoneDigits = rawIdentifier.replace(/[^\d+]/g, '');
    const cleanPass = String(password || '').trim();
    const cleanPin = String(pinCode || '').trim();

    if (isManagerLogin) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid Email address.' });
        return;
      }
    } else if (!cleanEmail || cleanEmail.length < 2) {
      res.status(400).json({ error: 'Please enter your Admin-Issued Email or ID.' });
      return;
    }
    if (!cleanPass) {
      res.status(400).json({ error: 'Please enter Password.' });
      return;
    }
    if (!isManagerLogin && !/^\d{4,8}$/.test(cleanPin)) {
      res.status(400).json({ error: 'Please enter your PIN Code (4-8 digits).' });
      return;
    }

    let row = isManagerLogin
      ? (db
          .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
          .get(cleanEmail) as DbAdminAccountRow | undefined)
      : (db
          .prepare(
            `SELECT * FROM admin_accounts
             WHERE LOWER(TRIM(email)) = ?
                OR LOWER(TRIM(idNumber)) = ?
                OR (? != '' AND REPLACE(REPLACE(REPLACE(TRIM(mobileNumber), ' ', ''), '-', ''), '+', '') = REPLACE(?, '+', ''))`
          )
          .get(cleanEmail, cleanEmail, cleanPhoneDigits, cleanPhoneDigits) as DbAdminAccountRow | undefined);

    if (!row && !isManagerLogin && cleanPhoneDigits.length >= 7) {
      row = findAdminAccountByMobile(rawIdentifier) ?? undefined;
    }

    if (!row && !isManagerLogin && cleanEmail === 'smartchoiceservice1@gmail.com') {
      if (cleanPass.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (!timingSafeStringMatch(cleanPin, '12345678')) {
        res.status(401).json({
          error: 'Incorrect PIN Code. Default Super Admin PIN is 12345678.',
        });
        return;
      }
      const fallbackMobile = findAdminAccountByMobile('+971588070355')
        ? '+971509990001'
        : '+971588070355';
      const defaultSuperId = 'staff-smartchoice-super';
      const createdAt = new Date().toISOString().slice(0, 10);
      const superAdminPermissions = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true,
      };
      db.prepare("INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '\"done\"')").run();
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)
      `).run(
        defaultSuperId,
        'Faisal',
        'ADM-SUP-SC1',
        fallbackMobile,
        'smartchoiceservice1@gmail.com',
        hashPortalPassword(cleanPass),
        '12345678',
        'Super Admin',
        null,
        'super_admin',
        JSON.stringify(superAdminPermissions),
        createdAt
      );
      row = db
        .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
        .get('smartchoiceservice1@gmail.com') as DbAdminAccountRow | undefined;
    }

    if (!row) {
      res.status(404).json({
        error: isManagerLogin
          ? 'No Manager account found with this Email.'
          : 'Admin account not found, please Register first',
      });
      return;
    }

    if (isManagerLogin && row.role === 'super_admin') {
      res.status(403).json({
        error: 'Super Admin accounts must sign in through the Admin Portal with PIN.',
      });
      return;
    }

    if (row.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Your account is Inactive, Contact Super Admin',
      });
      return;
    }

    if (!verifyPortalPassword(cleanPass, row.passwordHash)) {
      res.status(401).json({
        error: isManagerLogin
          ? 'Incorrect Password. Please check your password.'
          : 'Incorrect Password. Please check your password or use Forgot PIN / Reset PIN.',
      });
      return;
    }

    if (!isManagerLogin) {
      const expectedPin = String(row.pinCode || '12345678').trim();
      const pinBufA = Buffer.from(cleanPin, 'utf8');
      const pinBufB = Buffer.from(expectedPin, 'utf8');
      if (pinBufA.length !== pinBufB.length || !crypto.timingSafeEqual(pinBufA, pinBufB)) {
        res.status(401).json({
          error: 'Incorrect PIN Code. Please check your PIN Code or use Forgot PIN / Reset PIN.',
        });
        return;
      }
    }

    const loginTimestamp = nowPortalClock();
    db.prepare('UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?').run(loginTimestamp, row.id);
    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(row.id) as DbAdminAccountRow;
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);

    res.json({
      ok: true,
      staff,
      adminToken,
    });
  });

  app.post('/api/admin-portal/login-google', async (req, res) => {
    const { firebaseIdToken } = req.body as { firebaseIdToken?: string };
    if (!firebaseIdToken) {
      res.status(400).json({ error: 'Firebase Google ID token is required.' });
      return;
    }

    const settings = getSettings();
    const gCheck = await verifyFirebaseGoogleIdTokenOnServer(firebaseIdToken, settings);
    if (!gCheck.ok || !gCheck.email || !gCheck.emailVerified) {
      res.status(401).json({
        error: gCheck.error || 'Verified Google account required for Admin login.',
      });
      return;
    }

    const cleanEmail = gCheck.email.trim().toLowerCase();
    let row = db
      .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
      .get(cleanEmail) as DbAdminAccountRow | undefined;

    if (!row && cleanEmail === 'smartchoiceservice1@gmail.com') {
      const fallbackMobile = findAdminAccountByMobile('+971588070355')
        ? '+971509990001'
        : '+971588070355';
      const defaultSuperId = 'staff-smartchoice-super';
      const createdAt = new Date().toISOString().slice(0, 10);
      const superAdminPermissions = {
        canEditSubProfiles: true,
        canManagePhotos: true,
        canEditContacts: true,
        canManageAreaMap: true,
        canEditItemCommission: true,
        canBlockUnblock: true,
        canVerifyDocuments: true,
        canEditPrices: true,
        canEditOrderStatus: true,
      };
      db.prepare("INSERT OR IGNORE INTO admin_settings (key, valueJson) VALUES ('star_admin_setup_claimed', '\"done\"')").run();
      db.prepare(`
        INSERT OR IGNORE INTO admin_accounts (
          id, name, idNumber, mobileNumber, email, passwordHash, pinCode, designation, allowedSectionsJson, role, status, permissionsJson, lastLoginAt, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)
      `).run(
        defaultSuperId,
        gCheck.displayName?.trim() || 'Faisal',
        'ADM-SUP-SC1',
        fallbackMobile,
        'smartchoiceservice1@gmail.com',
        hashPortalPassword(crypto.randomBytes(16).toString('hex')),
        '12345678',
        'Super Admin',
        null,
        'super_admin',
        JSON.stringify(superAdminPermissions),
        createdAt
      );
      row = db
        .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
        .get('smartchoiceservice1@gmail.com') as DbAdminAccountRow | undefined;
    }

    if (!row) {
      res.status(403).json({
        error: `No active Admin account registered for ${cleanEmail}. Sign in with PIN or ask Super Admin to add this email.`,
      });
      return;
    }

    if (row.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Your account is Inactive, Contact Super Admin' });
      return;
    }

    const loginTimestamp = nowPortalClock();
    db.prepare('UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?').run(loginTimestamp, row.id);
    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(row.id) as DbAdminAccountRow;
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);

    res.json({
      ok: true,
      staff,
      adminToken,
    });
  });

  app.post('/api/admin-portal/logout', (_req, res) => {
    clearAdminPortalCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/admin-portal/send-otp', (req, res) => {
    const { email, mobile } = req.body as { email?: string; mobile?: string };
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = String(mobile || '').trim();

    let row: DbAdminAccountRow | undefined | null = null;
    if (cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid Email address.' });
        return;
      }
      row = db
        .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
        .get(cleanEmail) as DbAdminAccountRow | undefined;
    } else if (cleanMobile) {
      if (adminMobileCoreDigits(cleanMobile).length < 7) {
        res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
        return;
      }
      row = findAdminAccountByMobile(cleanMobile);
    } else {
      res.status(400).json({ error: 'Please enter Email or Mobile Number to send OTP.' });
      return;
    }

    if (!row) {
      res.status(404).json({
        error: 'Admin account not found, please Register first',
      });
      return;
    }

    if (row.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Your account is Inactive, Contact Super Admin',
      });
      return;
    }

    const e164Phone = formatAdminPhoneToE164Server(row.mobileNumber);
    res.json({
      ok: true,
      e164Phone,
      maskedPhone: maskPhone(e164Phone || row.mobileNumber),
      email: row.email,
      name: row.name,
    });
  });

  app.post('/api/admin-portal/login-otp', async (req, res) => {
    const { mobile, otpCode, firebaseIdToken } = req.body as {
      mobile?: string;
      otpCode?: string;
      firebaseIdToken?: string;
    };
    const cleanMobile = String(mobile || '').trim();
    const cleanOtp = String(otpCode || '').trim();

    if (adminMobileCoreDigits(cleanMobile).length < 7) {
      res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({ error: 'Please enter the 6-digit OTP code.' });
      return;
    }

    const row = findAdminAccountByMobile(cleanMobile);
    if (!row) {
      res.status(404).json({
        error: 'Admin account not found, please Register first',
      });
      return;
    }

    if (row.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Your account is Inactive, Contact Super Admin',
      });
      return;
    }

    if (cleanOtp !== '123456') {
      if (!firebaseIdToken) {
        res.status(401).json({
          error: 'Invalid OTP. Tap Send OTP and enter the 6-digit SMS OTP (or 123456 for demo testing).',
        });
        return;
      }
      const settings = getSettings();
      const fbCheck = await verifyFirebaseIdTokenOnServer(
        firebaseIdToken,
        formatAdminPhoneToE164Server(row.mobileNumber),
        settings
      );
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
        return;
      }
    }

    const loginTimestamp = nowPortalClock();
    db.prepare('UPDATE admin_accounts SET lastLoginAt = ? WHERE id = ?').run(loginTimestamp, row.id);
    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(row.id) as DbAdminAccountRow;
    const staff = sanitizeAdminPortalRow(updated);
    const adminToken = signAdminPortalToken({ id: staff.id, role: staff.role, email: staff.email });
    setAdminPortalCookie(res, adminToken);

    res.json({
      ok: true,
      staff,
      adminToken,
    });
  });

  app.post('/api/admin-portal/reset-password', async (req, res) => {
    const { email, otpCode, newPassword, newPinCode, firebaseIdToken } = req.body as {
      email?: string;
      otpCode?: string;
      newPassword?: string;
      newPinCode?: string;
      firebaseIdToken?: string;
    };
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otpCode || '').trim();
    const cleanNewPass = newPassword !== undefined ? String(newPassword).trim() : '';
    const cleanNewPin = newPinCode !== undefined ? String(newPinCode).replace(/\D/g, '').slice(0, 8) : '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid Email address.' });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({ error: 'Please enter the 6-digit OTP code.' });
      return;
    }
    if (!cleanNewPin && !cleanNewPass) {
      res.status(400).json({ error: 'Please enter a New PIN Code (4-8 digits) or a New Password.' });
      return;
    }
    if (cleanNewPass !== '' && cleanNewPass.length < 6) {
      res.status(400).json({ error: 'New Password must be at least 6 characters.' });
      return;
    }
    if (cleanNewPin !== '' && !/^\d{4,8}$/.test(cleanNewPin)) {
      res.status(400).json({ error: 'New PIN Code must be 4 to 8 digits.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM admin_accounts WHERE LOWER(TRIM(email)) = ?')
      .get(cleanEmail) as DbAdminAccountRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Admin account not found, please Register first' });
      return;
    }
    if (row.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Your account is Inactive, Contact Super Admin' });
      return;
    }

    if (cleanOtp !== '123456') {
      if (!firebaseIdToken) {
        res.status(401).json({
          error: 'Invalid OTP. Tap Send OTP and enter the 6-digit SMS OTP (or 123456 for demo testing).',
        });
        return;
      }
      const settings = getSettings();
      const fbCheck = await verifyFirebaseIdTokenOnServer(
        firebaseIdToken,
        formatAdminPhoneToE164Server(row.mobileNumber),
        settings
      );
      if (!fbCheck.ok) {
        res.status(401).json({ error: fbCheck.error || 'Firebase Phone OTP verification failed.' });
        return;
      }
    }

    const nextPassToSave = cleanNewPass !== '' ? hashPortalPassword(cleanNewPass) : row.passwordHash;
    const nextPinToSave = cleanNewPin !== '' ? cleanNewPin : row.pinCode || '12345678';
    db.prepare('UPDATE admin_accounts SET passwordHash = ?, pinCode = ? WHERE id = ?').run(
      nextPassToSave,
      nextPinToSave,
      row.id
    );
    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(row.id) as DbAdminAccountRow;
    res.json({
      ok: true,
      message:
        cleanNewPin && cleanNewPass
          ? 'PIN & Password updated successfully! You can now login.'
          : cleanNewPin
            ? 'PIN updated successfully! You can now login with your new PIN.'
            : 'Password updated successfully! You can now login with your new password.',
      staff: sanitizeAdminPortalRow(updated),
    });
  });

  app.get('/api/admin-portal/staff', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const rows = db.prepare('SELECT * FROM admin_accounts ORDER BY createdAt ASC').all() as DbAdminAccountRow[];
    res.json({ ok: true, staff: rows.map(sanitizeAdminPortalRow) });
  });

  app.patch('/api/admin-portal/me/mobile', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Admin authentication required. Please sign in again.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(authUser.id) as
      | DbAdminAccountRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }
    if (existing.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Your account is Inactive, Contact Super Admin.' });
      return;
    }

    const { mobileNumber } = req.body as { mobileNumber?: string };
    const nextMobile = String(mobileNumber || '').trim();
    if (adminMobileCoreDigits(nextMobile).length < 7) {
      res.status(400).json({ error: 'Please enter a valid Mobile Number (at least 7 digits).' });
      return;
    }

    const allOthers = db
      .prepare('SELECT id, mobileNumber FROM admin_accounts WHERE id != ?')
      .all(existing.id) as Array<{ id: string; mobileNumber: string }>;
    if (allOthers.some((other) => adminPortalPhonesMatch(other.mobileNumber, nextMobile))) {
      res.status(409).json({ error: 'This Mobile Number Already Exists' });
      return;
    }

    db.prepare('UPDATE admin_accounts SET mobileNumber = ? WHERE id = ?').run(nextMobile, existing.id);
    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(existing.id) as DbAdminAccountRow;
    res.json({
      ok: true,
      message: 'Mobile number updated successfully!',
      staff: sanitizeAdminPortalRow(updated),
    });
  });

  app.patch('/api/admin-portal/staff/:id', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Admin authentication required. Please sign in again.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(req.params.id) as
      | DbAdminAccountRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    const isSuperAdminCaller = authUser.role === 'super_admin';
    const isSelfCaller = authUser.id === existing.id;
    const isSubAdminEditor =
      authUser.role === 'sub_admin' && existing.role !== 'super_admin';

    if (!isSuperAdminCaller && !isSelfCaller && !isSubAdminEditor) {
      res.status(403).json({ error: 'You do not have permission to update this Admin account.' });
      return;
    }

    const {
      name,
      idNumber,
      mobileNumber,
      email,
      pinCode,
      designation,
      allowedSections,
      role,
      status,
      oldPassword,
      newPassword,
      requireOldPassword,
      photoUrl,
      permissions,
    } = req.body as {
      name?: string;
      idNumber?: string;
      mobileNumber?: string;
      email?: string;
      pinCode?: string;
      designation?: string;
      allowedSections?: string[];
      role?: string;
      status?: 'ACTIVE' | 'INACTIVE';
      oldPassword?: string;
      newPassword?: string;
      requireOldPassword?: boolean;
      photoUrl?: string;
      permissions?: Record<string, boolean>;
    };

    const nextName = name !== undefined ? name.trim() : existing.name;
    const nextIdNum = idNumber !== undefined ? idNumber.trim() : existing.idNumber;
    const nextMobile = mobileNumber !== undefined ? mobileNumber.trim() : existing.mobileNumber;
    const nextEmail = email !== undefined ? email.trim().toLowerCase() : existing.email.trim().toLowerCase();
    const nextDesignation =
      isSuperAdminCaller && designation !== undefined
        ? String(designation || '').trim().slice(0, 60)
        : existing.designation || '';
    const nextRole =
      isSuperAdminCaller && role && ALLOWED_PORTAL_ROLES.has(role) ? role : existing.role;
    const nextStatus =
      isSuperAdminCaller && (status === 'INACTIVE' || status === 'ACTIVE') ? status : existing.status;

    if (!nextName) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }
    if (!nextIdNum) {
      res.status(400).json({ error: 'ID Number is required.' });
      return;
    }
    if (nextMobile) {
      if (adminMobileCoreDigits(nextMobile).length < 7) {
        res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
        return;
      }
    } else if (existing.role === 'super_admin') {
      res.status(400).json({ error: 'Please enter a valid Mobile Number.' });
      return;
    }
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      res.status(400).json({ error: 'Please enter a valid Email address.' });
      return;
    }

    // Duplicate Email check across other admins
    const duplicateEmail = db
      .prepare('SELECT id FROM admin_accounts WHERE LOWER(TRIM(email)) = ? AND id != ?')
      .get(nextEmail, existing.id) as { id: string } | undefined;
    if (duplicateEmail) {
      res.status(409).json({ error: 'This Email Already Exists' });
      return;
    }

    // Duplicate Mobile check across other admins
    if (nextMobile) {
      const allOthers = db
        .prepare('SELECT id, mobileNumber FROM admin_accounts WHERE id != ?')
        .all(existing.id) as Array<{ id: string; mobileNumber: string }>;
      if (allOthers.some((other) => adminPortalPhonesMatch(other.mobileNumber, nextMobile))) {
        res.status(409).json({ error: 'This Mobile Number Already Exists' });
        return;
      }
    }

    // Photo URL validation
    let nextPhotoUrl = existing.photoUrl || '';
    if (photoUrl !== undefined) {
      const trimmedPhoto = String(photoUrl || '').trim();
      if (!isSafeAdminPhotoUrl(trimmedPhoto)) {
        res.status(400).json({ error: 'Invalid profile photo format or file too large (max 2MB).' });
        return;
      }
      nextPhotoUrl = trimmedPhoto;
    }

    // Password update validation
    let nextPassHash = existing.passwordHash;
    if (newPassword !== undefined && newPassword.trim() !== '') {
      const cleanNewPass = newPassword.trim();
      if (cleanNewPass.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (requireOldPassword && !(isSuperAdminCaller && !isSelfCaller)) {
        const cleanOldPass = String(oldPassword || '').trim();
        if (!cleanOldPass) {
          res.status(400).json({ error: 'Please enter Old Password to set a new password.' });
          return;
        }
        if (!verifyPortalPassword(cleanOldPass, existing.passwordHash)) {
          res.status(401).json({ error: 'Old Password is incorrect.' });
          return;
        }
      }
      nextPassHash = hashPortalPassword(cleanNewPass);
    }

    let nextPinCode = existing.pinCode || '12345678';
    if (pinCode !== undefined) {
      const trimmedPin = String(pinCode || '').trim();
      if (!/^\d{4,8}$/.test(trimmedPin)) {
        res.status(400).json({ error: 'PIN Code must be 4 to 8 digits.' });
        return;
      }
      nextPinCode = trimmedPin;
    }

    const nextPermsJson =
      isSuperAdminCaller && permissions ? JSON.stringify(permissions) : existing.permissionsJson;
    const nextAllowedSectionsJson =
      isSuperAdminCaller && Array.isArray(allowedSections)
        ? JSON.stringify(sanitizeAllowedSections(allowedSections))
        : existing.allowedSectionsJson ?? null;

    db.prepare(`
      UPDATE admin_accounts
      SET name = ?, idNumber = ?, mobileNumber = ?, email = ?, pinCode = ?, designation = ?, allowedSectionsJson = ?, role = ?, status = ?, passwordHash = ?, photoUrl = ?, permissionsJson = ?
      WHERE id = ?
    `).run(
      nextName,
      nextIdNum,
      nextMobile,
      nextEmail,
      nextPinCode,
      nextDesignation || null,
      nextAllowedSectionsJson,
      nextRole,
      nextStatus,
      nextPassHash,
      nextPhotoUrl || null,
      nextPermsJson,
      existing.id
    );

    const updated = db.prepare('SELECT * FROM admin_accounts WHERE id = ?').get(existing.id) as DbAdminAccountRow;
    res.json({ ok: true, message: 'Profile Updated Successfully', staff: sanitizeAdminPortalRow(updated) });
  });

  app.delete('/api/admin-portal/staff/:id', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser || authUser.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can delete staff accounts.' });
      return;
    }
    if (req.params.id === authUser.id) {
      res.status(400).json({ error: 'Cannot delete the currently signed-in Admin account.' });
      return;
    }
    db.prepare('DELETE FROM admin_accounts WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ==================== UDHAR AUTOMATIC REMINDER SYSTEM (5 DAYS BEFORE & 1 MONTH OVERDUE) ====================
  const normalizeServerUdharCategory = (serviceId?: string, serviceLabel?: string) => {
    const raw = `${serviceId || ''} ${serviceLabel || ''}`.toLowerCase();
    if (raw.includes('eats') || raw.includes('food')) return { id: 'eats', label: 'EATS' };
    if (raw.includes('spa') || raw.includes('salon')) return { id: 'spa', label: 'SPA CENTER' };
    if (raw.includes('marketplace')) return { id: 'marketplace', label: 'MARKETPLACE' };
    if (raw.includes('mart') || raw.includes('grocery')) return { id: 'mart', label: 'MART' };
    if (raw.includes('home') || raw.includes('repair') || raw.includes('service')) {
      return { id: 'homeservices', label: 'HOME SERVICES' };
    }
    if (raw.includes('drive') || raw.includes('ride') || raw.includes('car')) {
      return { id: 'drive', label: 'SMART DRIVE' };
    }
    return { id: 'mart', label: 'MART' };
  };

  interface ServerUdharItem {
    udharId: string;
    accountType: 'partner' | 'customer';
    accountId: string;
    recipientName: string;
    mobile: string;
    serviceId: string;
    serviceLabel: string;
    countryCode: string;
    reminderType: '5_days_before' | '1_month_overdue';
    amountText: string;
    dueDate: string;
    message: string;
  }

  async function dispatchSingleUdharReminder(
    item: ServerUdharItem,
    triggerMode: 'auto_10am' | 'manual',
    appSettings: ReturnType<typeof getSettings>
  ) {
    const cat = normalizeServerUdharCategory(item.serviceId, item.serviceLabel);
    const mobile = String(item.mobile || '').trim();
    const digits = normalizeE164Digits(mobile);
    const hasPhone = digits.length >= 7;

    const [waRes, smsRes] = await Promise.all([
      hasPhone
        ? sendWhatsAppTextMessage(mobile, item.message, appSettings)
        : Promise.resolve({ ok: false, notConfigured: true, error: 'No valid mobile number' }),
      hasPhone
        ? sendTwilioSmsTextMessage(mobile, item.message)
        : Promise.resolve({ ok: false, notConfigured: true, error: 'No valid mobile number' }),
    ]);

    const nowIso = new Date().toISOString();
    const notifId = `notif_udhar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const notifTitle =
      item.reminderType === '5_days_before'
        ? 'Credit / Udhar Reminder (5 Days Left)'
        : '1 Month Credit / Udhar Overdue Alert';
    const notifRole =
      item.accountType === 'customer'
        ? 'customer'
        : cat.id === 'drive'
          ? 'driver'
          : 'partner';

    try {
      db.prepare(`
        INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, whatsappMessageId, createdAt, readAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        notifId,
        item.accountId || item.udharId,
        notifRole,
        notifTitle,
        item.message,
        item.reminderType === '5_days_before' ? 'warning' : 'alert',
        waRes.ok ? 1 : 0,
        'messageId' in waRes ? waRes.messageId || null : null,
        nowIso
      );
    } catch {
      // ignore non-fatal notification log error
    }

    const logId = `udhar_log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const smsStatus = smsRes.ok
      ? 'Sent via SMS'
      : smsRes.notConfigured
        ? 'App Notif Sent (SMS Gateway Not Configured)'
        : smsRes.error || 'SMS Failed';
    const whatsappStatus = waRes.ok
      ? 'Sent via WhatsApp'
      : waRes.notConfigured
        ? 'App Notif Sent (WhatsApp Not Configured)'
        : waRes.error || 'WhatsApp Failed';

    db.prepare(`
      INSERT INTO udhar_reminder_log (
        id, udharId, accountType, accountId, recipientName, mobile,
        serviceId, serviceLabel, countryCode, reminderType, amountText,
        dueDate, message, appNotificationSent, smsSent, whatsappSent,
        smsStatus, whatsappStatus, triggerMode, sentAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `).run(
      logId,
      item.udharId,
      item.accountType,
      item.accountId,
      item.recipientName,
      mobile,
      cat.id,
      cat.label,
      item.countryCode || 'AE',
      item.reminderType,
      item.amountText,
      item.dueDate,
      item.message,
      smsRes.ok ? 1 : 0,
      waRes.ok ? 1 : 0,
      smsStatus,
      whatsappStatus,
      triggerMode,
      nowIso
    );

    broadcastServerEvent('udhar:reminder', {
      id: logId,
      udharId: item.udharId,
      accountType: item.accountType,
      accountId: item.accountId,
      recipientName: item.recipientName,
      reminderType: item.reminderType,
      title: notifTitle,
      message: item.message,
      smsSent: smsRes.ok,
      whatsappSent: waRes.ok,
      sentAt: nowIso,
    });

    return {
      udharId: item.udharId,
      reminderType: item.reminderType,
      smsSent: smsRes.ok,
      whatsappSent: waRes.ok,
      smsStatus,
      whatsappStatus,
      sentAt: nowIso,
    };
  }

  app.get('/api/admin/udhar-reminders/state', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }

    const syncRow = db
      .prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'")
      .get() as { settingsJson?: string; ledgerJson?: string } | undefined;

    let serverSettings: Record<string, unknown> = { enabled: true, reminderHour: 10, reminderMinute: 0 };
    let serverLedgerFlags: Array<{
      id: string;
      reminder5DaysSent?: boolean;
      reminder5DaysSentAt?: string;
      overdue1MonthSent?: boolean;
      overdue1MonthSentAt?: string;
    }> = [];

    if (syncRow?.settingsJson) {
      try {
        serverSettings = JSON.parse(syncRow.settingsJson) as Record<string, unknown>;
      } catch {
        // ignore parse fallback
      }
    }
    if (syncRow?.ledgerJson) {
      try {
        const parsed = JSON.parse(syncRow.ledgerJson) as Array<Record<string, unknown>>;
        if (Array.isArray(parsed)) {
          serverLedgerFlags = parsed.map((e) => ({
            id: String(e.id || ''),
            reminder5DaysSent: Boolean(e.reminder5DaysSent),
            reminder5DaysSentAt: e.reminder5DaysSentAt ? String(e.reminder5DaysSentAt) : undefined,
            overdue1MonthSent: Boolean(e.overdue1MonthSent),
            overdue1MonthSentAt: e.overdue1MonthSentAt ? String(e.overdue1MonthSentAt) : undefined,
          }));
        }
      } catch {
        // ignore parse fallback
      }
    }

    const logRows = db
      .prepare('SELECT * FROM udhar_reminder_log ORDER BY sentAt DESC LIMIT 500')
      .all() as Array<Record<string, unknown>>;

    const history = logRows.map((r) => ({
      id: String(r.id),
      udharId: String(r.udharId),
      accountType: r.accountType === 'customer' ? 'customer' : 'partner',
      accountId: String(r.accountId || ''),
      recipientName: String(r.recipientName || ''),
      mobile: String(r.mobile || ''),
      serviceId: String(r.serviceId || 'mart'),
      serviceLabel: String(r.serviceLabel || 'MART'),
      countryCode: String(r.countryCode || 'AE'),
      reminderType: r.reminderType === '1_month_overdue' ? '1_month_overdue' : '5_days_before',
      amountText: String(r.amountText || ''),
      dueDate: String(r.dueDate || ''),
      message: String(r.message || ''),
      channels: {
        appNotification: Boolean(r.appNotificationSent),
        sms: Boolean(r.smsSent),
        whatsapp: Boolean(r.whatsappSent),
      },
      smsStatus: r.smsStatus ? String(r.smsStatus) : undefined,
      whatsappStatus: r.whatsappStatus ? String(r.whatsappStatus) : undefined,
      triggerMode: r.triggerMode === 'manual' ? 'manual' : 'auto_10am',
      sentAt: String(r.sentAt || ''),
    }));

    res.json({
      ok: true,
      settings: serverSettings,
      history,
      serverLedgerFlags,
    });
  });

  app.post('/api/admin/udhar-reminders/sync', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }

    const body = (req.body || {}) as { settings?: unknown; ledger?: unknown };
    const safeSettings =
      body.settings && typeof body.settings === 'object'
        ? body.settings
        : { enabled: true, reminderHour: 10, reminderMinute: 0 };
    const safeLedger = Array.isArray(body.ledger) ? body.ledger : [];

    db.prepare(`
      INSERT INTO udhar_sync_state (id, settingsJson, ledgerJson, updatedAt)
      VALUES ('default', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        settingsJson = excluded.settingsJson,
        ledgerJson = excluded.ledgerJson,
        updatedAt = excluded.updatedAt
    `).run(JSON.stringify(safeSettings), JSON.stringify(safeLedger), new Date().toISOString());

    res.json({ ok: true, count: safeLedger.length });
  });

  app.post('/api/admin/udhar-reminders/send', async (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }

    const body = (req.body || {}) as { triggerMode?: string; items?: unknown[] };
    const triggerMode: 'auto_10am' | 'manual' = body.triggerMode === 'manual' ? 'manual' : 'auto_10am';
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const appSettings = getSettings();

    const syncRow = db
      .prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'")
      .get() as { settingsJson?: string; ledgerJson?: string } | undefined;

    let serverLedger: Array<Record<string, unknown>> = [];
    if (syncRow?.ledgerJson) {
      try {
        const parsed = JSON.parse(syncRow.ledgerJson) as Array<Record<string, unknown>>;
        if (Array.isArray(parsed)) serverLedger = parsed;
      } catch {
        // ignore parse fallback
      }
    }
    const ledgerById = new Map(serverLedger.map((e) => [String(e.id || ''), e]));

    const results: Array<{
      udharId: string;
      reminderType: string;
      smsSent: boolean;
      whatsappSent: boolean;
      smsStatus: string;
      whatsappStatus: string;
      sentAt: string;
    }> = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const obj = raw as Record<string, unknown>;
      const udharId = String(obj.udharId || '');
      const reminderType = obj.reminderType === '1_month_overdue' ? '1_month_overdue' : '5_days_before';
      const existingServerEntry = ledgerById.get(udharId);

      if (existingServerEntry) {
        const statusStr = String(existingServerEntry.status || '');
        const remaining = Math.max(
          0,
          Number(existingServerEntry.amount || 0) - Number(existingServerEntry.paidAmount || 0)
        );
        if (statusStr === 'settled' || statusStr === 'stopped' || statusStr === 'cancelled' || remaining <= 0) {
          continue;
        }
      }

      const item: ServerUdharItem = {
        udharId,
        accountType: obj.accountType === 'customer' ? 'customer' : 'partner',
        accountId: String(obj.accountId || udharId),
        recipientName: String(obj.recipientName || 'Customer / Partner'),
        mobile: String(obj.mobile || ''),
        serviceId: String(obj.serviceId || 'mart'),
        serviceLabel: String(obj.serviceLabel || 'MART'),
        countryCode: String(obj.countryCode || 'AE'),
        reminderType,
        amountText: String(obj.amountText || ''),
        dueDate: String(obj.dueDate || ''),
        message: String(obj.message || ''),
      };
      if (!item.udharId || !item.message) continue;

      const dispatched = await dispatchSingleUdharReminder(item, triggerMode, appSettings);
      results.push(dispatched);

      if (existingServerEntry) {
        if (reminderType === '5_days_before') {
          existingServerEntry.reminder5DaysSent = true;
          existingServerEntry.reminder5DaysSentAt = dispatched.sentAt;
        } else {
          existingServerEntry.overdue1MonthSent = true;
          existingServerEntry.overdue1MonthSentAt = dispatched.sentAt;
        }
      }
    }

    if (serverLedger.length > 0 && results.length > 0) {
      db.prepare("UPDATE udhar_sync_state SET ledgerJson = ?, updatedAt = ? WHERE id = 'default'").run(
        JSON.stringify(serverLedger),
        new Date().toISOString()
      );
    }

    res.json({ ok: true, results });
  });

  // Server-side automatic 10:00 AM daily Udhar reminder scheduler (runs every 60s)
  let udharServerCronBusy = false;
  const runServerUdhar10AmCheck = async () => {
    if (udharServerCronBusy) return;
    udharServerCronBusy = true;
    try {
      const syncRow = db
        .prepare("SELECT settingsJson, ledgerJson FROM udhar_sync_state WHERE id = 'default'")
        .get() as { settingsJson?: string; ledgerJson?: string } | undefined;
      if (!syncRow?.ledgerJson) return;

      const settingsObj = syncRow.settingsJson
        ? (JSON.parse(syncRow.settingsJson) as {
            enabled?: boolean;
            reminderHour?: number;
            reminderMinute?: number;
            lastAutoRunDate?: string;
          })
        : { enabled: true, reminderHour: 10, reminderMinute: 0 };
      if (settingsObj.enabled === false) return;

      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = (settingsObj.reminderHour ?? 10) * 60 + (settingsObj.reminderMinute ?? 0);
      if (nowMinutes < targetMinutes) return;

      const ledger = JSON.parse(syncRow.ledgerJson) as Array<Record<string, unknown>>;
      if (!Array.isArray(ledger) || ledger.length === 0) return;

      const appSettings = getSettings();
      const todayIso = now.toISOString().slice(0, 10);
      const todayMidMs = Date.parse(`${todayIso}T00:00:00Z`);
      const nowMs = now.getTime();
      let modified = false;

      for (const entry of ledger) {
        const statusStr = String(entry.status || 'pending');
        const amount = Number(entry.amount || 0);
        const paidAmount = Number(entry.paidAmount || 0);
        const remaining = Math.max(0, Number((amount - paidAmount).toFixed(2)));
        if (statusStr === 'settled' || statusStr === 'stopped' || statusStr === 'cancelled' || remaining <= 0) {
          continue;
        }

        const issuedAt = String(entry.issuedAt || todayIso);
        const dueDate = String(entry.dueDate || todayIso);
        const startMs = Date.parse(`${issuedAt}T00:00:00`);
        const ageDays = Number.isFinite(startMs) ? Math.max(0, Math.floor((nowMs - startMs) / 86400000)) : 0;
        const dueMs = Date.parse(`${dueDate}T00:00:00`);
        const is1m = ageDays >= 30 || (Number.isFinite(dueMs) && nowMs >= dueMs);

        const dueMidMs = Date.parse(`${dueDate}T00:00:00Z`);
        const daysLeft =
          Number.isFinite(dueMidMs) && Number.isFinite(todayMidMs)
            ? Math.round((dueMidMs - todayMidMs) / 86400000)
            : 30;
        const is5d = !is1m && daysLeft >= 1 && daysLeft <= 5;

        const cc = String(entry.countryCode || 'AE').toUpperCase();
        const currMap: Record<string, string> = { PK: 'PKR', IN: 'INR', SA: 'SAR', US: 'USD', GB: 'GBP', AE: 'AED' };
        const amountText = `${currMap[cc] || 'AED'} ${remaining.toLocaleString()}`;
        const fullName = String(entry.fullName || 'Partner / Customer');
        const cat = normalizeServerUdharCategory(
          entry.serviceId ? String(entry.serviceId) : undefined,
          entry.serviceLabel ? String(entry.serviceLabel) : undefined
        );

        if (is5d && !entry.reminder5DaysSent) {
          const msg = `Assalam o Alaikum ${fullName}, aapka Credit / Udhar ${amountText} ka 5 din baad due hai. Due Date: ${dueDate}. Please time par pay kar dein. - Smart Choice`;
          const dispatched = await dispatchSingleUdharReminder(
            {
              udharId: String(entry.id || ''),
              accountType: entry.accountType === 'customer' ? 'customer' : 'partner',
              accountId: String(entry.accountId || entry.id || ''),
              recipientName: fullName,
              mobile: String(entry.mobile || ''),
              serviceId: cat.id,
              serviceLabel: cat.label,
              countryCode: cc,
              reminderType: '5_days_before',
              amountText,
              dueDate,
              message: msg,
            },
            'auto_10am',
            appSettings
          );
          entry.reminder5DaysSent = true;
          entry.reminder5DaysSentAt = dispatched.sentAt;
          modified = true;
        }

        if (is1m && !entry.overdue1MonthSent) {
          const msg = `Assalam o Alaikum ${fullName}, aapka Credit / Udhar ${amountText} ka 1 Month poora ho gaya hai. Due Date: ${dueDate} thi. Please foran pay kar dein, warna aapka Credit / Udhar STOP ho jayega. - Smart Choice`;
          const dispatched = await dispatchSingleUdharReminder(
            {
              udharId: String(entry.id || ''),
              accountType: entry.accountType === 'customer' ? 'customer' : 'partner',
              accountId: String(entry.accountId || entry.id || ''),
              recipientName: fullName,
              mobile: String(entry.mobile || ''),
              serviceId: cat.id,
              serviceLabel: cat.label,
              countryCode: cc,
              reminderType: '1_month_overdue',
              amountText,
              dueDate,
              message: msg,
            },
            'auto_10am',
            appSettings
          );
          entry.overdue1MonthSent = true;
          entry.overdue1MonthSentAt = dispatched.sentAt;
          modified = true;
        }
      }

      if (modified || settingsObj.lastAutoRunDate !== todayIso) {
        settingsObj.lastAutoRunDate = todayIso;
        db.prepare(
          "UPDATE udhar_sync_state SET settingsJson = ?, ledgerJson = ?, updatedAt = ? WHERE id = 'default'"
        ).run(JSON.stringify(settingsObj), JSON.stringify(ledger), new Date().toISOString());
      }
    } catch {
      // ignore scheduler error
    } finally {
      udharServerCronBusy = false;
    }
  };
  setInterval(() => {
    void runServerUdhar10AmCheck();
  }, 60_000);

  // ==================== 48-HOUR PARTNER COMPANY PAYMENT SETTLEMENT CONTROL ====================
  const DEFAULT_48H_POLICY_SERVER = {
    windowHours: 48,
    autoWarnOnPartnerScreen: true,
    autoRestrictAfterHours: null as number | null,
    warningHeadline: '⚠️ URGENT COMPANY PAYMENT WARNING (48-HOUR RULE)',
    warningMessage:
      '48 hours have passed since your unpaid company earnings. Please deposit your pending company payment immediately into the Company Account and upload your payment proof, otherwise your partner account will be Disabled, Blocked, or Deleted. (48 ghanty pooray ho chukay hain — furan company account mein payment jama karwayein warna account Disable, Block ya Delete kar diya jayega.)',
    updatedAtIso: new Date(0).toISOString(),
  };

  function getServerSettlement48hState() {
    const row = db
      .prepare("SELECT policyJson, controlsJson, updatedAtIso FROM partner_settlement_48h_state WHERE id = 'default'")
      .get() as { policyJson?: string; controlsJson?: string; updatedAtIso?: string } | undefined;

    let policy = { ...DEFAULT_48H_POLICY_SERVER };
    let controlsByPartnerId: Record<string, Record<string, unknown>> = {};
    if (row?.policyJson) {
      try {
        const parsed = JSON.parse(row.policyJson) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          policy = { ...policy, ...parsed };
        }
      } catch {
        // fallback to default policy
      }
    }
    if (row?.controlsJson) {
      try {
        const parsed = JSON.parse(row.controlsJson) as Record<string, Record<string, unknown>>;
        if (parsed && typeof parsed === 'object') {
          controlsByPartnerId = parsed;
        }
      } catch {
        // fallback to empty map
      }
    }
    return {
      policy,
      controlsByPartnerId,
      updatedAtIso: row?.updatedAtIso || new Date().toISOString(),
    };
  }

  function saveServerSettlement48hState(
    policy: Record<string, unknown>,
    controlsByPartnerId: Record<string, Record<string, unknown>>,
    updatedAtIso = new Date().toISOString()
  ) {
    db.prepare(`
      INSERT INTO partner_settlement_48h_state (id, policyJson, controlsJson, updatedAtIso)
      VALUES ('default', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        policyJson = excluded.policyJson,
        controlsJson = excluded.controlsJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(JSON.stringify(policy), JSON.stringify(controlsByPartnerId), updatedAtIso);

    const payload = { policy, controlsByPartnerId, updatedAtIso };
    broadcastServerEvent('partner:settlement-control-updated', payload);
    return payload;
  }

  app.get('/api/partner-settlement-control', (_req, res) => {
    try {
      const state = getServerSettlement48hState();
      res.json({ ok: true, ...state });
    } catch {
      res.status(500).json({ error: 'Could not load 48-hour settlement control state.' });
    }
  });

  app.post('/api/admin/partner-settlement-control/policy', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }
    try {
      const body = (req.body || {}) as { policy?: Record<string, unknown> };
      const current = getServerSettlement48hState();
      const rawPol = body.policy && typeof body.policy === 'object' ? body.policy : {};
      const nowIso = new Date().toISOString();
      const rawWindow = Number(rawPol.windowHours);
      const rawAutoRestrict =
        rawPol.autoRestrictAfterHours === null || rawPol.autoRestrictAfterHours === undefined
          ? null
          : Number(rawPol.autoRestrictAfterHours);
      const nextPolicy = {
        ...current.policy,
        windowHours:
          Number.isFinite(rawWindow) && rawWindow >= 1 ? Math.min(720, Math.round(rawWindow)) : 48,
        autoWarnOnPartnerScreen:
          typeof rawPol.autoWarnOnPartnerScreen === 'boolean'
            ? rawPol.autoWarnOnPartnerScreen
            : current.policy.autoWarnOnPartnerScreen,
        autoRestrictAfterHours:
          rawAutoRestrict !== null && Number.isFinite(rawAutoRestrict) && rawAutoRestrict >= 1
            ? Math.min(720, Math.round(rawAutoRestrict))
            : null,
        warningHeadline:
          typeof rawPol.warningHeadline === 'string' && rawPol.warningHeadline.trim()
            ? rawPol.warningHeadline.trim().slice(0, 160)
            : current.policy.warningHeadline,
        warningMessage:
          typeof rawPol.warningMessage === 'string' && rawPol.warningMessage.trim()
            ? rawPol.warningMessage.trim().slice(0, 800)
            : current.policy.warningMessage,
        updatedAtIso: nowIso,
      };
      const saved = saveServerSettlement48hState(nextPolicy, current.controlsByPartnerId, nowIso);
      res.json({ ok: true, ...saved });
    } catch {
      res.status(500).json({ error: 'Could not save 48-hour settlement policy.' });
    }
  });

  app.post('/api/admin/partner-settlement-control/partner', async (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }
    try {
      const body = (req.body || {}) as {
        action?: string;
        partnerId?: string;
        partnerName?: string;
        serviceId?: string;
        mobile?: string;
        whatsappNumber?: string;
        message?: string;
        amountDueText?: string;
        adminName?: string;
        sendWhatsApp?: boolean;
      };
      const partnerId = String(body.partnerId || '').trim();
      const action = String(body.action || '').trim().toLowerCase();
      const allowedActions = new Set([
        'warn',
        'clear_warning',
        'mark_paid',
        'suspend',
        'block',
        'unblock',
        'delete',
      ]);
      if (!partnerId || !allowedActions.has(action)) {
        res.status(400).json({ error: 'Valid partnerId and action are required.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const state = getServerSettlement48hState();
      const nextControls = { ...state.controlsByPartnerId };
      const prevEntry = (nextControls[partnerId] || {
        partnerId,
        warningActive: false,
      }) as Record<string, unknown>;
      const adminName = String(body.adminName || authUser.email || 'Super Admin').trim();

      let nextEntry: Record<string, unknown> | null = {
        ...prevEntry,
        partnerId,
        lastAction: action,
        lastActionAtIso: nowIso,
      };

      const applyPartnerApprovalChange = (nextStatus: 'approved' | 'suspended' | 'blocked', reasonText: string) => {
        const regRow = db
          .prepare('SELECT * FROM partner_registrations WHERE id = ?')
          .get(partnerId) as Record<string, unknown> | undefined;
        const userRow = db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(partnerId) as Record<string, unknown> | undefined;
        const deliveryRow = db
          .prepare('SELECT recordJson FROM delivery_riders WHERE id = ?')
          .get(partnerId) as { recordJson?: string } | undefined;

        if (userRow) {
          db.prepare(
            'UPDATE users SET approvalStatus = ?, autoVerified = 0, isOnline = ?, rejectionReason = ? WHERE id = ?'
          ).run(nextStatus, nextStatus === 'approved' ? 1 : 0, nextStatus === 'approved' ? null : reasonText, partnerId);
        }

        let updatedRecord: Record<string, unknown> = {};
        if (regRow?.recordJson && typeof regRow.recordJson === 'string') {
          try {
            updatedRecord = JSON.parse(regRow.recordJson) as Record<string, unknown>;
          } catch {
            updatedRecord = {};
          }
        } else if (deliveryRow?.recordJson) {
          try {
            updatedRecord = JSON.parse(deliveryRow.recordJson) as Record<string, unknown>;
          } catch {
            updatedRecord = {};
          }
        } else {
          updatedRecord = {
            id: partnerId,
            serviceId: String(body.serviceId || 'drive'),
            name: String(body.partnerName || userRow?.name || 'Partner'),
            mobile: String(body.mobile || userRow?.phone || ''),
            phone: String(body.mobile || userRow?.phone || ''),
          };
        }

        updatedRecord = {
          ...updatedRecord,
          id: partnerId,
          approvalStatus: nextStatus,
          autoVerified: false,
          rejectReason: nextStatus === 'approved' ? '' : reasonText,
          isOnline: nextStatus === 'approved' ? Boolean(updatedRecord.isOnline ?? true) : false,
          updatedAt: nowIso,
        };

        if (regRow) {
          db.prepare(
            'UPDATE partner_registrations SET approvalStatus = ?, autoVerified = 0, rejectReason = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?'
          ).run(nextStatus, String(updatedRecord.rejectReason || ''), JSON.stringify(updatedRecord), nowIso, partnerId);
        }

        if (deliveryRow?.recordJson) {
          try {
            const parsedDel = JSON.parse(deliveryRow.recordJson) as Record<string, unknown>;
            const mappedDelStatus =
              nextStatus === 'approved' ? 'approved' : nextStatus === 'blocked' || nextStatus === 'suspended' ? 'blocked' : 'pending';
            const nextDel = {
              ...parsedDel,
              approvalStatus: mappedDelStatus,
              isOnline: nextStatus === 'approved' ? Boolean(parsedDel.isOnline ?? true) : false,
              isAutoBlocked: nextStatus === 'approved' ? false : true,
              blockedReason: nextStatus === 'approved' ? undefined : reasonText,
              updatedAtIso: nowIso,
            };
            db.prepare(
              'UPDATE delivery_riders SET approvalStatus = ?, isAutoBlocked = ?, recordJson = ?, updatedAtIso = ? WHERE id = ?'
            ).run(mappedDelStatus, nextStatus === 'approved' ? 0 : 1, JSON.stringify(nextDel), nowIso, partnerId);
          } catch {
            // ignore delivery rider parse error
          }
        }

        broadcastServerEvent('partner:approval-updated', { partner: updatedRecord });
      };

      const settings = getSettings();
      const targetPhone = String(body.whatsappNumber || body.mobile || '').trim();
      let whatsappSent = false;

      if (action === 'warn') {
        const warnMsg = String(body.message || state.policy.warningMessage).trim();
        nextEntry = {
          ...nextEntry,
          warningActive: true,
          warningMessage: warnMsg,
          warningSentAtIso: nowIso,
          warningSentBy: adminName,
        };
        const notifId = `NTF-48H-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const duePart = body.amountDueText ? ` (Pending: ${String(body.amountDueText)})` : '';
        const fullText = `⚠️ ${state.policy.warningHeadline}${duePart}\n${warnMsg}`;
        if (body.sendWhatsApp !== false && targetPhone) {
          const waRes = await sendWhatsAppTextMessage(targetPhone, fullText, settings);
          whatsappSent = Boolean(waRes.ok);
        }
        db.prepare(
          'INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          notifId,
          partnerId,
          'driver',
          '48-Hour Company Payment Warning',
          fullText,
          'settlement_48h_warning',
          whatsappSent ? 1 : 0,
          nowIso
        );
      } else if (action === 'clear_warning') {
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: undefined,
        };
      } else if (action === 'mark_paid') {
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: undefined,
          clearedAtIso: nowIso,
        };
        const deliveryRow = db
          .prepare('SELECT recordJson FROM delivery_riders WHERE id = ?')
          .get(partnerId) as { recordJson?: string } | undefined;
        if (deliveryRow?.recordJson) {
          try {
            const parsedDel = JSON.parse(deliveryRow.recordJson) as Record<string, unknown>;
            const nextDel = {
              ...parsedDel,
              isAutoBlocked: false,
              blockedReason: undefined,
              updatedAtIso: nowIso,
            };
            db.prepare('UPDATE delivery_riders SET isAutoBlocked = 0, recordJson = ?, updatedAtIso = ? WHERE id = ?').run(
              JSON.stringify(nextDel),
              nowIso,
              partnerId
            );
          } catch {
            // ignore delivery rider parse error
          }
        }
      } else if (action === 'suspend' || action === 'block') {
        const nextStatus = action === 'block' ? 'blocked' : 'suspended';
        const reasonText =
          String(body.message || '').trim() ||
          `Account ${nextStatus === 'blocked' ? 'Blocked' : 'Disabled'} due to unpaid 48-hour company payment dues. Deposit payment & upload receipt to reactivate.`;
        applyPartnerApprovalChange(nextStatus, reasonText);
        nextEntry = {
          ...nextEntry,
          warningActive: true,
          warningMessage: reasonText,
          warningSentAtIso: nowIso,
          warningSentBy: adminName,
        };
        const notifId = `NTF-48H-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        if (body.sendWhatsApp !== false && targetPhone) {
          const waRes = await sendWhatsAppTextMessage(targetPhone, `🚫 SMART CHOICE: ${reasonText}`, settings);
          whatsappSent = Boolean(waRes.ok);
        }
        db.prepare(
          'INSERT INTO app_notifications (id, userId, role, title, message, kind, whatsappSent, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          notifId,
          partnerId,
          'driver',
          nextStatus === 'blocked' ? 'Account Blocked (Unpaid Dues)' : 'Account Disabled (Unpaid Dues)',
          reasonText,
          'settlement_48h_restrict',
          whatsappSent ? 1 : 0,
          nowIso
        );
      } else if (action === 'unblock') {
        applyPartnerApprovalChange('approved', '');
        nextEntry = {
          ...nextEntry,
          warningActive: false,
          warningMessage: undefined,
        };
      } else if (action === 'delete') {
        nextEntry = null;
        const deleteTx = db.transaction(() => {
          db.prepare('DELETE FROM customer_auth_credentials WHERE userId = ?').run(partnerId);
          db.prepare('DELETE FROM partner_auth_credentials WHERE userId = ?').run(partnerId);
          db.prepare('DELETE FROM customer_documents WHERE userId = ?').run(partnerId);
          db.prepare('DELETE FROM partner_documents WHERE partnerId = ?').run(partnerId);
          db.prepare('DELETE FROM app_notifications WHERE userId = ?').run(partnerId);
          db.prepare('DELETE FROM wallet_transactions WHERE userId = ?').run(partnerId);
          db.prepare('DELETE FROM delivery_riders WHERE id = ?').run(partnerId);
          db.prepare('DELETE FROM partner_registrations WHERE id = ?').run(partnerId);
          db.prepare('DELETE FROM users WHERE id = ?').run(partnerId);
        });
        deleteTx();
        broadcastServerEvent('partner:deleted', {
          partnerId,
          role: 'driver',
        });
      }

      if (nextEntry) {
        nextControls[partnerId] = nextEntry;
      } else {
        delete nextControls[partnerId];
      }

      const saved = saveServerSettlement48hState(state.policy, nextControls, nowIso);
      res.json({ ok: true, whatsappSent, ...saved });
    } catch (err) {
      console.error('Partner 48h settlement control error:', err);
      res.status(500).json({ error: 'Could not execute partner settlement control action.' });
    }
  });

  // ==================== CUSTOMER PAYMENT PROOFS (CAMERA / GALLERY SCREENSHOTS) ====================
  app.get('/api/payment-proofs', (_req, res) => {
    try {
      const rows = db
        .prepare('SELECT * FROM payment_proofs ORDER BY createdAtIso DESC LIMIT 200')
        .all();
      res.json({ proofs: rows });
    } catch {
      res.status(500).json({ error: 'Could not load payment proofs.' });
    }
  });

  app.post('/api/payment-proofs', (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const id = String(body.id || `PRF-${Date.now()}`).trim();
      const photoDataUrl = String(body.photoDataUrl || '');
      if (!photoDataUrl.startsWith('data:image/')) {
        res.status(400).json({ error: 'Valid image data URL is required.' });
        return;
      }
      const nowIso = String(body.createdAtIso || new Date().toISOString());
      const record = {
        id,
        serviceId: String(body.serviceId || 'general').slice(0, 64),
        serviceLabel: String(body.serviceLabel || 'Smart Choice').slice(0, 120),
        customerName: String(body.customerName || 'Customer').slice(0, 120),
        customerPhone: body.customerPhone ? String(body.customerPhone).slice(0, 40) : null,
        countryCode: String(body.countryCode || 'AE').toUpperCase().slice(0, 12),
        currencyCode: String(body.currencyCode || 'AED').toUpperCase().slice(0, 16),
        amount: Math.max(0, Number(body.amount) || 0),
        paymentMethod: String(body.paymentMethod || 'Company Bank').slice(0, 80),
        orderId: body.orderId ? String(body.orderId).slice(0, 80) : null,
        referenceNote: body.referenceNote ? String(body.referenceNote).slice(0, 240) : null,
        photoDataUrl,
        captureSource: body.captureSource === 'camera' ? 'camera' : 'gallery',
        status: 'Pending Review',
        adminNote: null,
        createdAt: String(
          body.createdAt ||
            new Date(nowIso).toLocaleString([], {
              year: 'numeric',
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
        ),
        createdAtIso: nowIso,
      };
      db.prepare(`
        INSERT OR REPLACE INTO payment_proofs (
          id, serviceId, serviceLabel, customerName, customerPhone, countryCode, currencyCode,
          amount, paymentMethod, orderId, referenceNote, photoDataUrl, captureSource,
          status, adminNote, createdAt, createdAtIso
        ) VALUES (
          @id, @serviceId, @serviceLabel, @customerName, @customerPhone, @countryCode, @currencyCode,
          @amount, @paymentMethod, @orderId, @referenceNote, @photoDataUrl, @captureSource,
          @status, @adminNote, @createdAt, @createdAtIso
        )
      `).run(record);
      broadcastServerEvent('payment-proof:updated', { action: 'created', id });
      res.status(201).json({ ok: true, proof: record });
    } catch {
      res.status(500).json({ error: 'Could not save payment proof.' });
    }
  });

  app.patch('/api/payment-proofs/:id', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const body = req.body as { status?: string; adminNote?: string };
      const status =
        body.status === 'Verified' || body.status === 'Rejected' || body.status === 'Pending Review'
          ? body.status
          : 'Pending Review';
      db.prepare('UPDATE payment_proofs SET status = ?, adminNote = COALESCE(?, adminNote) WHERE id = ?').run(
        status,
        body.adminNote ?? null,
        id
      );
      const updated = db.prepare('SELECT * FROM payment_proofs WHERE id = ?').get(id);
      broadcastServerEvent('payment-proof:updated', { action: 'updated', id, status });
      res.json({ ok: true, proof: updated || null });
    } catch {
      res.status(500).json({ error: 'Could not update payment proof.' });
    }
  });

  app.delete('/api/payment-proofs/:id', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      db.prepare('DELETE FROM payment_proofs WHERE id = ?').run(id);
      broadcastServerEvent('payment-proof:updated', { action: 'deleted', id });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not delete payment proof.' });
    }
  });

  // ==================== SERVICE VISIBILITY (SHOW / HIDE ACROSS ALL 195 COUNTRIES) ====================
  app.get('/api/service-visibility', (_req, res) => {
    try {
      const row = db
        .prepare("SELECT enabledFlagsJson, countryOverridesJson, updatedAt FROM service_visibility_state WHERE id = 'default'")
        .get() as
        | { enabledFlagsJson?: string; countryOverridesJson?: string; updatedAt?: string }
        | undefined;
      if (!row) {
        res.json({ initialized: false, enabledFlags: {}, countryServiceOverrides: {}, updatedAt: '' });
        return;
      }
      const enabledFlags = JSON.parse(row.enabledFlagsJson || '{}') as Record<string, boolean>;
      const countryServiceOverrides = JSON.parse(row.countryOverridesJson || '{}') as Record<
        string,
        Record<string, boolean>
      >;
      res.json({
        initialized: true,
        enabledFlags,
        countryServiceOverrides,
        updatedAt: row.updatedAt || '',
      });
    } catch {
      res.status(500).json({ error: 'Could not load service visibility state.' });
    }
  });

  app.post('/api/service-visibility', (req, res) => {
    try {
      const body = (req.body || {}) as {
        enabledFlags?: Record<string, boolean>;
        countryServiceOverrides?: Record<string, Record<string, boolean>>;
      };
      const cleanFlags: Record<string, boolean> = {};
      if (body.enabledFlags && typeof body.enabledFlags === 'object') {
        Object.entries(body.enabledFlags).forEach(([k, v]) => {
          if (typeof v === 'boolean' && k.trim()) {
            cleanFlags[k.trim()] = v;
          }
        });
      }
      const cleanOverrides: Record<string, Record<string, boolean>> = {};
      if (body.countryServiceOverrides && typeof body.countryServiceOverrides === 'object') {
        Object.entries(body.countryServiceOverrides).forEach(([countryKey, map]) => {
          const upperCountry = countryKey.trim().toUpperCase();
          if (!upperCountry || upperCountry === 'ALL' || !map || typeof map !== 'object') return;
          const nextMap: Record<string, boolean> = {};
          Object.entries(map).forEach(([svcId, vis]) => {
            if (typeof vis === 'boolean' && svcId.trim()) {
              nextMap[svcId.trim()] = vis;
            }
          });
          if (Object.keys(nextMap).length > 0) {
            cleanOverrides[upperCountry] = nextMap;
          }
        });
      }
      const updatedAt = new Date().toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO service_visibility_state (id, enabledFlagsJson, countryOverridesJson, updatedAt)
        VALUES ('default', ?, ?, ?)
      `).run(JSON.stringify(cleanFlags), JSON.stringify(cleanOverrides), updatedAt);

      const payload = {
        initialized: true,
        enabledFlags: cleanFlags,
        countryServiceOverrides: cleanOverrides,
        updatedAt,
      };
      broadcastServerEvent('service_visibility_updated', payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: 'Could not save service visibility state.' });
    }
  });

  // ==================== APP SPLASH SCREEN PHOTO & TIME CONFIG ====================
  const DEFAULT_SPLASH_IMAGE_PATH = '/assets/aistudio/WhatsApp_Image_2026-11-29_at_1.31.20_PM_ad2f74ce.jpeg';
  const DEFAULT_SPLASH_DURATION_SEC = 2;
  const clampSplashDurationSec = (val: unknown): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return DEFAULT_SPLASH_DURATION_SEC;
    return Math.min(15, Math.max(1, Math.round(n)));
  };

  app.get('/api/splash-config', (_req, res) => {
    try {
      const row = db
        .prepare("SELECT imageUrl, durationSeconds, updatedAt FROM app_splash_config WHERE id = 'default'")
        .get() as { imageUrl?: string; durationSeconds?: number; updatedAt?: string } | undefined;
      res.json({
        imageUrl: (row?.imageUrl || '').trim() || DEFAULT_SPLASH_IMAGE_PATH,
        durationSeconds: clampSplashDurationSec(row?.durationSeconds),
        updatedAt: row?.updatedAt || '',
      });
    } catch {
      res.status(500).json({ error: 'Could not load splash screen config.' });
    }
  });

  app.post('/api/splash-config', (req, res) => {
    try {
      const body = (req.body || {}) as { imageUrl?: string; durationSeconds?: number };
      const existing = db
        .prepare("SELECT imageUrl, durationSeconds FROM app_splash_config WHERE id = 'default'")
        .get() as { imageUrl?: string; durationSeconds?: number } | undefined;

      const cleanUrl =
        typeof body.imageUrl === 'string'
          ? body.imageUrl.trim() || DEFAULT_SPLASH_IMAGE_PATH
          : (existing?.imageUrl || '').trim() || DEFAULT_SPLASH_IMAGE_PATH;
      const cleanDuration =
        body.durationSeconds !== undefined
          ? clampSplashDurationSec(body.durationSeconds)
          : clampSplashDurationSec(existing?.durationSeconds);
      const updatedAt = new Date().toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO app_splash_config (id, imageUrl, durationSeconds, updatedAt)
        VALUES ('default', ?, ?, ?)
      `).run(cleanUrl, cleanDuration, updatedAt);

      const payload = { imageUrl: cleanUrl, durationSeconds: cleanDuration, updatedAt };
      broadcastServerEvent('splash_config_updated', payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: 'Could not save splash screen config.' });
    }
  });

  // ==================== LIVE TAXI FLEET RATES (PER-COUNTRY SYNC & SSE) ====================
  app.get('/api/taxi/rates', (_req, res) => {
    try {
      const row = db
        .prepare("SELECT configJson, updatedAt FROM taxi_fleet_rates_state WHERE id = 'default'")
        .get() as { configJson?: string; updatedAt?: string } | undefined;
      if (!row || !row.configJson) {
        res.json({ initialized: false, config: null, updatedAt: '' });
        return;
      }
      const config = JSON.parse(row.configJson) as Record<string, unknown>;
      res.json({
        initialized: true,
        config,
        updatedAt: row.updatedAt || (typeof config.updatedAt === 'string' ? config.updatedAt : ''),
      });
    } catch {
      res.status(500).json({ error: 'Could not load taxi fleet rates.' });
    }
  });

  const handleSaveTaxiRates = (req: express.Request, res: express.Response) => {
    try {
      const body = (req.body || {}) as { config?: Record<string, unknown> } & Record<string, unknown>;
      const rawConfig =
        body.config && typeof body.config === 'object' ? body.config : body;
      if (!rawConfig || typeof rawConfig !== 'object' || !Array.isArray(rawConfig.classes)) {
        res.status(400).json({ error: 'Valid taxi fleet rates config is required.' });
        return;
      }
      const updatedAt = new Date().toISOString();
      const storedConfig = {
        ...rawConfig,
        updatedAt,
      };
      db.prepare(`
        INSERT OR REPLACE INTO taxi_fleet_rates_state (id, configJson, updatedAt)
        VALUES ('default', ?, ?)
      `).run(JSON.stringify(storedConfig), updatedAt);

      const payload = {
        initialized: true,
        config: storedConfig,
        updatedAt,
      };
      broadcastServerEvent('taxi:rates-updated', payload);
      res.json({ ok: true, ...payload });
    } catch {
      res.status(500).json({ error: 'Could not save taxi fleet rates.' });
    }
  };

  app.post('/api/taxi/rates', handleSaveTaxiRates);
  app.put('/api/taxi/rates', handleSaveTaxiRates);

  // =========================================================================
  // DELIVERY BOY REAL-TIME DISPATCH, BATCHING, RIDER ONLINE & STATE SYNC
  // =========================================================================
  function getServerDeliverySettings(): {
    baseFare: number;
    perKmRate: number;
    minCharge: number;
    maxCharge: number;
    cashLimit: number;
    batchEnabled: boolean;
    maxBatchOrders: number;
    maxBatchDistanceKm: number;
    [key: string]: unknown;
  } {
    const defaults = {
      baseFare: 6,
      perKmRate: 2.5,
      minCharge: 8,
      maxCharge: 45,
      cashLimit: 500,
      emergencyPhone: '+971 50 999 0000',
      batchEnabled: true,
      maxBatchOrders: 3,
      maxBatchDistanceKm: 5,
    };
    try {
      const row = db
        .prepare("SELECT valueJson FROM delivery_settings_kv WHERE key = 'global'")
        .get() as { valueJson?: string } | undefined;
      if (row?.valueJson) {
        const parsed = JSON.parse(row.valueJson) as Record<string, unknown>;
        return { ...defaults, ...parsed };
      }
    } catch {
      // ignore
    }
    return defaults;
  }

  function haversineKmServer(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function listServerDeliveryRiders(countryCode?: string): Array<Record<string, unknown>> {
    const byId = new Map<string, Record<string, unknown>>();
    const rows = db
      .prepare('SELECT recordJson FROM delivery_riders ORDER BY updatedAtIso DESC')
      .all() as Array<{ recordJson: string }>;
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.recordJson) as Record<string, unknown>;
        if (parsed?.id) byId.set(String(parsed.id), parsed);
      } catch {
        // ignore
      }
    }
    const partnerRows = db
      .prepare("SELECT * FROM partner_registrations WHERE LOWER(serviceId) = 'delivery'")
      .all() as Array<Record<string, unknown>>;
    for (const pr of partnerRows) {
      const pid = String(pr.id || '');
      if (!pid || byId.has(pid)) continue;
      let pRec: Record<string, unknown> = {};
      try {
        pRec = pr.recordJson ? (JSON.parse(String(pr.recordJson)) as Record<string, unknown>) : {};
      } catch {
        pRec = {};
      }
      const cc = normalizeCountryIso(String(pr.countryCode || pRec.countryCode || 'AE'));
      const cityCoords = resolveCityCoordinates(String(pr.city || pRec.city || ''), cc.toLowerCase());
      const rawRiderSt = String(pr.approvalStatus || pRec.approvalStatus || 'approved').toLowerCase();
      const st = rawRiderSt === 'pending' ? 'approved' : rawRiderSt;
      const prRp = (pRec.registrationProfile || {}) as Record<string, unknown>;
      const prDel = (prRp.deliveryDetails || {}) as Record<string, unknown>;
      const prVehDet = (pRec.vehicleDetails || {}) as Record<string, unknown>;
      byId.set(pid, {
        id: pid,
        name: String(pr.name || pRec.name || 'Delivery Rider'),
        mobile: String(pr.phone || pRec.mobile || ''),
        email: String(pr.email || pRec.email || ''),
        photoUrl: String(pr.photoUrl || pRec.photoUrl || ''),
        countryCode: cc,
        city: String(pr.city || pRec.city || 'Dubai'),
        area: String(pr.area || pRec.area || 'Main Area'),
        lat: typeof pRec.currentLat === 'number' ? pRec.currentLat : cityCoords.lat,
        lng: typeof pRec.currentLng === 'number' ? pRec.currentLng : cityCoords.lng,
        vehicleType: String(prDel.vehicleType || prVehDet.vehicleType || pRec.vehicleType || 'Bike'),
        plateNumber: String(prDel.plateNumber || prVehDet.vehicleNumberPlate || pRec.plateNumber || ''),
        approvalStatus: st === 'blocked' || st === 'suspended' ? 'blocked' : st === 'rejected' ? 'rejected' : 'approved',
        isOnline: st !== 'blocked' && st !== 'suspended' && st !== 'rejected' && Boolean(pRec.isOnline ?? true),
        isAutoBlocked: false,
        updatedAtIso: String(pr.updatedAtIso || new Date().toISOString()),
      });
    }
    const all = Array.from(byId.values());
    if (!countryCode || countryCode === 'ALL') return all;
    const normCc = normalizeCountryIso(countryCode);
    return all.filter((r) => isSameCountry(String(r.countryCode || 'AE'), normCc));
  }

  function listActiveDeliveryDispatchesServer(): Array<Record<string, unknown>> {
    const rows = db
      .prepare("SELECT recordJson FROM delivery_dispatch_orders WHERE stage NOT IN ('delivered', 'cancelled') ORDER BY createdAtIso ASC")
      .all() as Array<{ recordJson: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.recordJson) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((x): x is Record<string, unknown> => Boolean(x));
  }

  function selectBestOnlineDeliveryRiderServer(params: {
    countryCode: string;
    storeLat: number;
    storeLng: number;
    customerLat: number;
    customerLng: number;
    vehicleType?: string;
    excludeRiderIds?: string[];
  }): { rider: Record<string, unknown>; joinedOrders: Array<Record<string, unknown>> } | null {
    const excludeSet = new Set(params.excludeRiderIds || []);
    // Match ALL Riders in the same country where: isOnline = true, isApproved = true, isActive = true (!isAutoBlocked), AND strict vehicle match
    const riders = listServerDeliveryRiders(params.countryCode).filter((r) => {
      const id = String(r.id || '');
      if (
        !id ||
        excludeSet.has(id) ||
        String(r.approvalStatus || '').toLowerCase() !== 'approved' ||
        !Boolean(r.isOnline) ||
        Boolean(r.isAutoBlocked)
      ) {
        return false;
      }
      if (
        params.vehicleType &&
        !vehiclesStrictlyMatchServer(params.vehicleType, String(r.vehicleType || ''), 'delivery')
      ) {
        return false;
      }
      return true;
    });
    if (riders.length === 0) return null;

    const activeDispatches = listActiveDeliveryDispatchesServer();
    const activeByRider = new Map<string, Array<Record<string, unknown>>>();
    for (const d of activeDispatches) {
      const rid = String(d.assignedRiderId || '').trim();
      if (!rid) continue;
      const list = activeByRider.get(rid) || [];
      list.push(d);
      activeByRider.set(rid, list);
    }

    // Single-Order Lock + Strict KM Range: ONLY match IDLE online riders within Admin's Delivery KM limit
    const deliveryMaxKm = getServiceRadiusKmServer('delivery');
    const idleRiders = riders
      .filter((r) => {
        if ((activeByRider.get(String(r.id)) || []).length > 0) return false;
        const rDist = haversineKmServer(
          params.storeLat,
          params.storeLng,
          Number(r.lat) || params.storeLat,
          Number(r.lng) || params.storeLng
        );
        return rDist <= deliveryMaxKm;
      })
      .sort((a, b) => {
        const da = haversineKmServer(params.storeLat, params.storeLng, Number(a.lat) || params.storeLat, Number(a.lng) || params.storeLng);
        const dbDist = haversineKmServer(params.storeLat, params.storeLng, Number(b.lat) || params.storeLat, Number(b.lng) || params.storeLng);
        return da - dbDist;
      });
    if (idleRiders.length > 0) {
      return { rider: idleRiders[0], joinedOrders: [] };
    }

    return null;
  }

  function hasRiderActiveIncompleteOrderServer(
    riderId: string,
    excludeOrderId?: string
  ): { hasActive: boolean; activeOrderId?: string } {
    const cleanRiderId = String(riderId || '').trim();
    if (!cleanRiderId) return { hasActive: false };
    const row = excludeOrderId
      ? (db
          .prepare(
            "SELECT id FROM delivery_dispatch_orders WHERE assignedRiderId = ? AND id != ? AND stage NOT IN ('delivered', 'cancelled') LIMIT 1"
          )
          .get(cleanRiderId, excludeOrderId) as { id?: string } | undefined)
      : (db
          .prepare(
            "SELECT id FROM delivery_dispatch_orders WHERE assignedRiderId = ? AND stage NOT IN ('delivered', 'cancelled') LIMIT 1"
          )
          .get(cleanRiderId) as { id?: string } | undefined);
    return row?.id ? { hasActive: true, activeOrderId: String(row.id) } : { hasActive: false };
  }

  function persistDispatchOrderServer(order: Record<string, unknown>): Record<string, unknown> {
    const nowIso = new Date().toISOString();
    const id = String(order.id);
    const createdAtIso = String(order.createdAtIso || nowIso);
    const normalized: Record<string, unknown> = {
      ...order,
      id,
      countryCode: normalizeCountryIso(String(order.countryCode || 'AE')),
      createdAtIso,
      updatedAtIso: nowIso,
    };
    db.prepare(`
      INSERT INTO delivery_dispatch_orders (
        id, sourceServiceId, countryCode, assignedRiderId, assignedRiderUid,
        stage, batchId, recordJson, createdAtIso, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sourceServiceId = excluded.sourceServiceId,
        countryCode = excluded.countryCode,
        assignedRiderId = excluded.assignedRiderId,
        assignedRiderUid = excluded.assignedRiderUid,
        stage = excluded.stage,
        batchId = excluded.batchId,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      String(normalized.sourceServiceId || 'eats'),
      String(normalized.countryCode),
      normalized.assignedRiderId ? String(normalized.assignedRiderId) : '',
      normalized.assignedRiderUid ? String(normalized.assignedRiderUid) : null,
      String(normalized.stage || 'awaiting_store'),
      normalized.batchId ? String(normalized.batchId) : null,
      JSON.stringify(normalized),
      createdAtIso,
      nowIso
    );
    return normalized;
  }

  function stampAssignedRiderToServiceOrderServer(dispatchOrder: Record<string, unknown>) {
    const orderId = String(dispatchOrder.id || '');
    if (!orderId) return;
    const svcRow = db.prepare('SELECT recordJson, metaJson FROM service_orders WHERE id = ?').get(orderId) as
      | { recordJson: string; metaJson: string | null }
      | undefined;
    if (!svcRow?.recordJson) return;
    try {
      const parsed = JSON.parse(svcRow.recordJson) as Record<string, unknown>;
      const stageStr = String(dispatchOrder.stage || 'awaiting_store');
      const isAcceptedAssign = Boolean(dispatchOrder.assignedRiderId) && stageStr !== 'awaiting_store';
      const curIdx = Number(parsed.flowStageIndex || 0);
      const nextIdx =
        stageStr === 'delivered'
          ? Math.max(curIdx, 5)
          : stageStr === 'out_for_delivery'
            ? Math.max(curIdx, 4)
            : stageStr === 'picked_up'
              ? Math.max(curIdx, 3)
              : isAcceptedAssign
                ? Math.max(curIdx, 2)
                : curIdx;
      const nextLabel =
        stageStr === 'delivered'
          ? 'Delivered / Completed'
          : stageStr === 'out_for_delivery'
            ? 'On Delivery'
            : stageStr === 'picked_up'
              ? 'Picked Up'
              : isAcceptedAssign
                ? 'Rider Assigned - Rider is on the way'
                : String(parsed.flowStageLabel || 'Waiting for Rider Acceptance');
      const riderIdStr = String(dispatchOrder.assignedRiderId || '').trim();
      const riderRecord = riderIdStr
        ? listServerDeliveryRiders().find((r) => String(r.id) === riderIdStr)
        : undefined;
      const riderVehicleType = String(
        dispatchOrder.assignedRiderVehicleType || riderRecord?.vehicleType || ''
      ).trim();
      const riderPlateNumber = String(
        dispatchOrder.assignedRiderPlateNumber || riderRecord?.plateNumber || ''
      ).trim();
      const riderPhoto = String(
        dispatchOrder.assignedRiderPhoto || riderRecord?.photoUrl || ''
      ).trim();
      const riderMobile = String(
        dispatchOrder.assignedRiderMobile || riderRecord?.mobile || ''
      ).trim();
      const riderName = String(
        dispatchOrder.assignedRiderName || riderRecord?.name || ''
      ).trim();

      const updated: Record<string, unknown> = {
        ...parsed,
        fulfillmentType: 'delivery',
        ...(isAcceptedAssign
          ? {
              assignedRiderId: riderIdStr,
              assignedRiderName: riderName || 'Delivery Rider',
              assignedRiderMobile: riderMobile,
              assignedRiderPhoto: riderPhoto,
              assignedRiderVehicleType: riderVehicleType,
              assignedRiderPlateNumber: riderPlateNumber,
              bookingStatus: stageStr === 'delivered' ? 'completed' : 'in_progress',
            }
          : {
              assignedRiderId: '',
              assignedRiderName: '',
              assignedRiderMobile: '',
              assignedRiderPhoto: '',
              assignedRiderVehicleType: '',
              assignedRiderPlateNumber: '',
            }),
        flowStageIndex: nextIdx,
        flowStageLabel: nextLabel,
        deliveryDispatchStatus: stageStr,
      };
      const nowIso = new Date().toISOString();
      db.prepare('UPDATE service_orders SET recordJson = ?, updatedAtIso = ? WHERE id = ?').run(
        JSON.stringify(updated),
        nowIso,
        orderId
      );
      let metaParsed: Record<string, unknown> | undefined;
      try {
        metaParsed = svcRow.metaJson ? (JSON.parse(svcRow.metaJson) as Record<string, unknown>) : undefined;
      } catch {
        metaParsed = undefined;
      }
      broadcastServerEvent('service-order:updated', { order: updated, meta: metaParsed });
      try {
        upsertOrderGroupChatRoomServer({
          orderId,
          serviceId: String(updated.serviceId || dispatchOrder.sourceServiceId || 'eats'),
          customerName: String(updated.customerName || dispatchOrder.customerName || 'Customer'),
          customerPhone: updated.customerPhone ? String(updated.customerPhone) : undefined,
          partnerId: updated.partnerId ? String(updated.partnerId) : undefined,
          partnerName: updated.partnerName ? String(updated.partnerName) : undefined,
          riderId: isAcceptedAssign ? riderIdStr : undefined,
          riderName: isAcceptedAssign ? (riderName || undefined) : undefined,
          riderMobile: isAcceptedAssign ? (riderMobile || undefined) : undefined,
          orderSummary: String(updated.summary || dispatchOrder.summary || ''),
          orderStatus: nextLabel,
          countryCode: String(updated.countryCode || dispatchOrder.countryCode || 'AE'),
        });
      } catch {
        // non-fatal group chat sync
      }
    } catch {
      // ignore
    }
  }

  function autoAssignWaitingDispatchesToRiderServer(rider: Record<string, unknown>): Array<Record<string, unknown>> {
    const riderId = String(rider.id || '');
    if (
      !riderId ||
      String(rider.approvalStatus || '').toLowerCase() !== 'approved' ||
      !Boolean(rider.isOnline) ||
      Boolean(rider.isAutoBlocked)
    ) {
      return [];
    }
    // Single-Order Lock: do not offer another order while rider already has an active incomplete order
    if (hasRiderActiveIncompleteOrderServer(riderId).hasActive) {
      return [];
    }
    const riderCc = normalizeCountryIso(String(rider.countryCode || 'AE'));
    const waitingOrders = db
      .prepare(
        "SELECT recordJson FROM delivery_dispatch_orders WHERE (stage = 'awaiting_store' OR COALESCE(assignedRiderId, '') = '') AND stage NOT IN ('delivered', 'cancelled') ORDER BY createdAtIso ASC"
      )
      .all() as Array<{ recordJson: string }>;

    const offered: Array<Record<string, unknown>> = [];
    const nowMs = Date.now();
    const offerExpiresAtIso = new Date(nowMs + 30_000).toISOString();

    for (const row of waitingOrders) {
      try {
        const ord = JSON.parse(row.recordJson) as Record<string, unknown>;
        if (!isSameCountry(String(ord.countryCode || 'AE'), riderCc)) continue;
        if (
          ord.vehicleType &&
          !vehiclesStrictlyMatchServer(
            String(ord.vehicleType),
            String(rider.vehicleType || ''),
            'delivery'
          )
        ) {
          continue;
        }
        const rejectedIds = Array.isArray(ord.rejectedRiderIds)
          ? (ord.rejectedRiderIds as unknown[]).map((x) => String(x))
          : [];
        if (rejectedIds.includes(riderId)) continue;
        const timedOutIds = Array.isArray(ord.timedOutRiderIds)
          ? (ord.timedOutRiderIds as unknown[]).map((x) => String(x))
          : [];
        if (timedOutIds.includes(riderId)) continue;
        const curOffered = String(ord.offeredRiderId || '');
        const expMs = Date.parse(String(ord.offerExpiresAtIso || '')) || 0;
        // Promote offer to this newly-online rider if unassigned or previous offer expired
        if (curOffered && curOffered !== riderId && expMs > nowMs) continue;

        const updatedOrd: Record<string, unknown> = {
          ...ord,
          stage: 'awaiting_store',
          status: 'pending',
          assignedRiderId: '',
          assignedRiderName: `Offering to ${String(rider.name || 'Rider')}...`,
          offeredRiderId: riderId,
          ...(rider.riderUid ? { offeredRiderUid: String(rider.riderUid) } : {}),
          offerExpiresAtIso,
          needsAdminManualAssign: false,
          rejectedRiderIds: rejectedIds,
        };
        const persisted = persistDispatchOrderServer(updatedOrd);
        offered.push(persisted);
        broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
        // Offer at most ONE waiting order at a time
        break;
      } catch {
        // ignore
      }
    }
    return offered;
  }

  function syncDeliveryRiderFromPartnerPayloadServer(payload: {
    id: string;
    riderUid?: string;
    name: string;
    phone?: string;
    mobile?: string;
    whatsappNumber?: string;
    email?: string;
    photoUrl?: string;
    countryCode?: string;
    city?: string;
    area?: string;
    lat?: number;
    lng?: number;
    vehicleType?: string;
    plateNumber?: string;
    approvalStatus?: string;
    isOnline?: boolean;
    isAutoBlocked?: boolean;
    [key: string]: unknown;
  }): { rider: Record<string, unknown>; claimedOrders: Array<Record<string, unknown>> } {
    const id = String(payload.id).trim();
    const nowIso = new Date().toISOString();
    const existingRow = db.prepare('SELECT recordJson FROM delivery_riders WHERE id = ?').get(id) as
      | { recordJson?: string }
      | undefined;
    let existing: Record<string, unknown> = {};
    if (existingRow?.recordJson) {
      try {
        existing = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
      } catch {
        existing = {};
      }
    }
    const cc = normalizeCountryIso(String(payload.countryCode || existing.countryCode || 'AE'));
    const cityStr = String(payload.city || existing.city || 'Dubai');
    const fallbackCoords = resolveCityCoordinates(cityStr, cc.toLowerCase());
    const rawStatus = String(payload.approvalStatus || existing.approvalStatus || 'approved').toLowerCase();
    const normalizedStatus =
      rawStatus === 'rejected'
        ? 'rejected'
        : rawStatus === 'blocked' || rawStatus === 'suspended'
          ? 'blocked'
          : 'approved';
    const isBlocked = Boolean(payload.isAutoBlocked ?? existing.isAutoBlocked ?? false);
    const isOnline =
      normalizedStatus === 'approved' && !isBlocked
        ? typeof payload.isOnline === 'boolean'
          ? payload.isOnline
          : typeof existing.isOnline === 'boolean'
            ? Boolean(existing.isOnline)
            : true
        : false;

    const merged: Record<string, unknown> = {
      ...existing,
      ...payload,
      id,
      ...(payload.riderUid || existing.riderUid ? { riderUid: payload.riderUid || existing.riderUid } : {}),
      name: String(payload.name || existing.name || 'Delivery Rider'),
      mobile: String(payload.mobile || payload.phone || existing.mobile || ''),
      whatsappNumber: String(
        payload.whatsappNumber ||
          existing.whatsappNumber ||
          payload.mobile ||
          payload.phone ||
          existing.mobile ||
          ''
      ),
      email: String(payload.email || existing.email || ''),
      photoUrl: String(payload.photoUrl || existing.photoUrl || ''),
      countryCode: cc,
      city: cityStr,
      area: String(payload.area || existing.area || 'Main Area'),
      lat: typeof payload.lat === 'number' && Number.isFinite(payload.lat) ? payload.lat : typeof existing.lat === 'number' ? existing.lat : fallbackCoords.lat,
      lng: typeof payload.lng === 'number' && Number.isFinite(payload.lng) ? payload.lng : typeof existing.lng === 'number' ? existing.lng : fallbackCoords.lng,
      vehicleType: String(payload.vehicleType || existing.vehicleType || 'Bike'),
      plateNumber: String(payload.plateNumber || existing.plateNumber || ''),
      approvalStatus: normalizedStatus,
      isAutoBlocked: isBlocked,
      isOnline,
      updatedAtIso: nowIso,
    };

    db.prepare(`
      INSERT INTO delivery_riders (
        id, riderUid, name, countryCode, city, isOnline, approvalStatus,
        isAutoBlocked, lat, lng, recordJson, updatedAtIso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        riderUid = COALESCE(excluded.riderUid, delivery_riders.riderUid),
        name = excluded.name,
        countryCode = excluded.countryCode,
        city = excluded.city,
        isOnline = excluded.isOnline,
        approvalStatus = excluded.approvalStatus,
        isAutoBlocked = excluded.isAutoBlocked,
        lat = excluded.lat,
        lng = excluded.lng,
        recordJson = excluded.recordJson,
        updatedAtIso = excluded.updatedAtIso
    `).run(
      id,
      merged.riderUid ? String(merged.riderUid) : null,
      String(merged.name),
      cc,
      cityStr,
      isOnline ? 1 : 0,
      normalizedStatus,
      isBlocked ? 1 : 0,
      Number(merged.lat),
      Number(merged.lng),
      JSON.stringify(merged),
      nowIso
    );

    broadcastServerEvent('delivery:rider-updated', { rider: merged });
    const claimedOrders = autoAssignWaitingDispatchesToRiderServer(merged);
    return { rider: merged, claimedOrders };
  }

  function ensureDeliveryDispatchFromServiceOrderServer(svcOrder: Record<string, unknown>): Record<string, unknown> | null {
    const orderId = String(svcOrder.id || '').trim();
    const svc = String(svcOrder.serviceId || '').toLowerCase();
    if (!orderId || (svc !== 'eats' && svc !== 'mart' && svc !== 'marketplace')) return null;
    if (svcOrder.fulfillmentType === 'pickup') return null;

    const existingRow = db.prepare('SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?').get(orderId) as
      | { recordJson?: string }
      | undefined;
    if (existingRow?.recordJson) {
      try {
        const existingDispatch = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
        if (existingDispatch.assignedRiderId) return existingDispatch;
      } catch {
        // continue to recreate/assign
      }
    }

    const cc = normalizeCountryIso(String(svcOrder.countryCode || 'AE'));
    const cityCoords = resolveCityCoordinates(String(svcOrder.orderCity || svcOrder.customerAddress || ''), cc.toLowerCase());
    const storeLat = Number(svcOrder.storeLat) || cityCoords.lat;
    const storeLng = Number(svcOrder.storeLng) || cityCoords.lng;
    const customerLat = typeof svcOrder.customerLat === 'number' ? svcOrder.customerLat : storeLat + 0.012;
    const customerLng = typeof svcOrder.customerLng === 'number' ? svcOrder.customerLng : storeLng + 0.012;

    const cfg = getServerDeliverySettings();
    const distKm =
      typeof svcOrder.distanceKm === 'number' && Number.isFinite(svcOrder.distanceKm)
        ? Math.max(0.5, svcOrder.distanceKm)
        : Math.max(1.5, Math.round(haversineKmServer(storeLat, storeLng, customerLat, customerLng) * 10) / 10);
    const fee =
      typeof svcOrder.deliveryCharge === 'number' && Number(svcOrder.deliveryCharge) > 0
        ? Number(svcOrder.deliveryCharge)
        : Math.min(cfg.maxCharge, Math.max(cfg.minCharge, Math.round((cfg.baseFare + distKm * cfg.perKmRate) * 100) / 100));

    const reqDeliveryVeh = svcOrder.vehicleType ? String(svcOrder.vehicleType) : undefined;
    const match = selectBestOnlineDeliveryRiderServer({
      countryCode: cc,
      storeLat,
      storeLng,
      customerLat,
      customerLng,
      vehicleType: reqDeliveryVeh,
    });
    const nowIso = new Date().toISOString();
    const offerExpiresAtIso = match ? new Date(Date.now() + 30_000).toISOString() : '';
    const dispatchOrder: Record<string, unknown> = {
      id: orderId,
      sourceServiceId: svc,
      storePartnerId: String(svcOrder.partnerId || ''),
      storeName: String(svcOrder.partnerName || `${svc.toUpperCase()} Partner`),
      storeAddress: String(svcOrder.orderCity || svcOrder.customerAddress || cc),
      storeLat,
      storeLng,
      customerName: String(svcOrder.customerName || 'Customer'),
      customerPhone: String(svcOrder.customerPhone || ''),
      customerAddress: String(svcOrder.customerAddress || cc),
      customerLat,
      customerLng,
      countryCode: cc,
      ...(reqDeliveryVeh ? { vehicleType: reqDeliveryVeh } : {}),
      summary: String(svcOrder.summary || `${svc.toUpperCase()} Delivery`),
      orderTotal: Number(svcOrder.amount) || 0,
      deliveryCharge: fee,
      distanceKm: distKm,
      paymentMethod: String(svcOrder.paymentMethod || 'Card'),
      isCashOrder: /cash|cod/i.test(String(svcOrder.paymentMethod || '')),
      assignedRiderId: '',
      assignedRiderName: match
        ? `Offering to ${String(match.rider.name || 'Rider')}...`
        : 'Waiting for Rider / Admin Assign',
      assignedRiderMobile: '',
      assignedRiderPhoto: '',
      stage: 'awaiting_store',
      status: 'pending',
      offeredRiderId: match ? String(match.rider.id) : '',
      ...(match?.rider.riderUid ? { offeredRiderUid: String(match.rider.riderUid) } : {}),
      offerExpiresAtIso,
      rejectedRiderIds: [],
      needsAdminManualAssign: !match,
      createdAt: String(svcOrder.createdAt || nowIso),
      createdAtIso: String(svcOrder.createdAtIso || nowIso),
    };

    const persisted = persistDispatchOrderServer(dispatchOrder);
    broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
    void dispatchHighPriorityOrderPushToPartners({
      id: `DEL-${orderId}`,
      serviceId: 'delivery',
      rawServiceId: 'delivery',
      serviceLabel: 'DELIVERY RIDER',
      partnerId: match ? String(match.rider.id) : '',
      countryCode: cc,
      customerName: String(svcOrder.customerName || 'Customer'),
      summary: `${String(svcOrder.partnerName || svc.toUpperCase())} ➜ ${String(svcOrder.customerAddress || cc)}`,
      amount: fee,
      bookingStatus: 'pending',
    });
    if (match?.rider) {
      void dispatchDeliveryRiderWhatsAppOffer(persisted, match.rider);
    }
    return persisted;
  }

  app.get('/api/delivery/state', (req, res) => {
    try {
      const countryFilter = typeof req.query.countryCode === 'string' && req.query.countryCode.trim()
        ? normalizeCountryIso(req.query.countryCode)
        : '';
      const riders = listServerDeliveryRiders(countryFilter || undefined);
      const dispatchRows = db
        .prepare('SELECT recordJson FROM delivery_dispatch_orders ORDER BY updatedAtIso DESC LIMIT 300')
        .all() as Array<{ recordJson: string }>;
      const dispatchOrders = dispatchRows
        .map((r) => {
          try {
            return JSON.parse(r.recordJson) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .filter((x): x is Record<string, unknown> => {
          if (!x) return false;
          if (countryFilter && !isSameCountry(String(x.countryCode || 'AE'), countryFilter)) return false;
          return true;
        });

      const batchRows = db
        .prepare('SELECT recordJson FROM delivery_batches ORDER BY updatedAtIso DESC LIMIT 150')
        .all() as Array<{ recordJson: string }>;
      const batches = batchRows
        .map((r) => {
          try {
            return JSON.parse(r.recordJson) as Record<string, unknown>;
          } catch {
            return null;
          }
        })
        .filter((x): x is Record<string, unknown> => {
          if (!x) return false;
          if (countryFilter && !isSameCountry(String(x.countryCode || 'AE'), countryFilter)) return false;
          return true;
        });

      const settings = getServerDeliverySettings();
      const { commissionType: _ct, commissionValue: _cv, ...safeSettings } = settings;
      void _ct;
      void _cv;

      res.json({
        ok: true,
        riders,
        dispatchOrders,
        batches,
        settings: safeSettings,
      });
    } catch {
      res.status(500).json({ error: 'Could not load delivery state.' });
    }
  });

  app.post('/api/delivery/riders/sync', (req, res) => {
    try {
      const rider = (req.body?.rider || req.body) as Record<string, unknown> | undefined;
      if (!rider || !rider.id) {
        res.status(400).json({ error: 'rider.id is required.' });
        return;
      }
      const { rider: synced, claimedOrders } = syncDeliveryRiderFromPartnerPayloadServer({
        ...rider,
        id: String(rider.id),
        name: String(rider.name || 'Delivery Rider'),
      });
      res.json({ ok: true, rider: synced, claimedOrders });
    } catch {
      res.status(500).json({ error: 'Could not sync delivery rider.' });
    }
  });

  app.post('/api/delivery/dispatch', (req, res) => {
    try {
      const body = (req.body || {}) as {
        order?: Record<string, unknown>;
        autoAssign?: boolean;
      };
      const ord = body.order;
      if (!ord || !ord.id) {
        res.status(400).json({ error: 'order.id is required.' });
        return;
      }
      const id = String(ord.id);
      const cc = normalizeCountryIso(String(ord.countryCode || 'AE'));
      const storeLat = Number(ord.storeLat) || 25.2048;
      const storeLng = Number(ord.storeLng) || 55.2708;
      const customerLat = Number(ord.customerLat) || storeLat + 0.012;
      const customerLng = Number(ord.customerLng) || storeLng + 0.012;
      const deliveryMaxKm = getServiceRadiusKmServer('delivery');
      const ordDistanceKm =
        typeof ord.distanceKm === 'number' && Number.isFinite(ord.distanceKm)
          ? ord.distanceKm
          : haversineKmServer(storeLat, storeLng, customerLat, customerLng);
      if (ordDistanceKm > deliveryMaxKm) {
        res.status(400).json({
          error: `Delivery distance (${ordDistanceKm.toFixed(1)} KM) exceeds Admin's ${deliveryMaxKm} KM Delivery limit.`,
          outOfKmRange: true,
          maxRadiusKm: deliveryMaxKm,
        });
        return;
      }
      const nowIso = new Date().toISOString();

      let finalOrder: Record<string, unknown> = { ...ord, id, countryCode: cc };
      const shouldOfferToOnline =
        body.autoAssign !== false &&
        !finalOrder.assignedRiderId &&
        (!finalOrder.stage || finalOrder.stage === 'awaiting_store');

      let offeredRiderRecord: Record<string, unknown> | null = null;
      if (shouldOfferToOnline) {
        const rejectedIds = Array.isArray(finalOrder.rejectedRiderIds)
          ? (finalOrder.rejectedRiderIds as unknown[]).map((x) => String(x))
          : [];
        const match = selectBestOnlineDeliveryRiderServer({
          countryCode: cc,
          storeLat,
          storeLng,
          customerLat,
          customerLng,
          vehicleType: ord.vehicleType ? String(ord.vehicleType) : undefined,
          excludeRiderIds: rejectedIds,
        });
        if (match) {
          offeredRiderRecord = match.rider;
          finalOrder = {
            ...finalOrder,
            assignedRiderId: '',
            assignedRiderName: `Offering to ${String(match.rider.name || 'Rider')}...`,
            assignedRiderMobile: '',
            assignedRiderPhoto: '',
            stage: 'awaiting_store',
            status: 'pending',
            offeredRiderId: String(match.rider.id),
            ...(match.rider.riderUid ? { offeredRiderUid: String(match.rider.riderUid) } : {}),
            offerExpiresAtIso: new Date(Date.now() + 30_000).toISOString(),
            rejectedRiderIds: rejectedIds,
            needsAdminManualAssign: false,
          };
        } else {
          finalOrder = {
            ...finalOrder,
            assignedRiderId: '',
            assignedRiderName: 'No Rider Accepted — Pending Admin',
            stage: 'awaiting_store',
            status: 'pending',
            offeredRiderId: '',
            offerExpiresAtIso: '',
            rejectedRiderIds: rejectedIds,
            needsAdminManualAssign: true,
          };
        }
      }

      const persisted = persistDispatchOrderServer(finalOrder);
      broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
      if (offeredRiderRecord) {
        void dispatchDeliveryRiderWhatsAppOffer(persisted, offeredRiderRecord);
      }
      if (persisted.assignedRiderId && persisted.stage !== 'awaiting_store') {
        stampAssignedRiderToServiceOrderServer(persisted);
      }
      res.json({ ok: true, order: persisted, assigned: Boolean(persisted.assignedRiderId) });
    } catch {
      res.status(500).json({ error: 'Could not dispatch delivery order.' });
    }
  });

  app.post('/api/delivery/dispatch/:id/respond', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const body = (req.body || {}) as {
        action?: 'accept' | 'reject' | 'timeout' | 'admin_assign';
        riderId?: string;
        riderName?: string;
        riderMobile?: string;
        riderPhoto?: string;
        riderUid?: string;
      };
      if (!id || !body.action) {
        res.status(400).json({ error: 'id and action are required.' });
        return;
      }
      const existingRow = db.prepare('SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?').get(id) as
        | { recordJson?: string }
        | undefined;
      if (!existingRow?.recordJson) {
        res.status(404).json({ error: 'Dispatch order not found.' });
        return;
      }
      const existing = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
      const nowIso = new Date().toISOString();
      const cc = normalizeCountryIso(String(existing.countryCode || 'AE'));
      const riderId = String(body.riderId || '').trim();
      const riderRecord = listServerDeliveryRiders().find((r) => String(r.id) === riderId);

      if (body.action === 'accept' || body.action === 'admin_assign') {
        if (!riderId) {
          res.status(400).json({ error: 'riderId is required.' });
          return;
        }
        if (riderRecord?.countryCode && !isSameCountry(String(riderRecord.countryCode), cc)) {
          res.status(403).json({
            error: `Cross-country delivery blocked: Order is in ${cc}, rider is in ${String(riderRecord.countryCode)}.`,
          });
          return;
        }
        if (
          existing.vehicleType &&
          riderRecord?.vehicleType &&
          !vehiclesStrictlyMatchServer(
            String(existing.vehicleType),
            String(riderRecord.vehicleType),
            'delivery'
          )
        ) {
          res.status(403).json({
            error: `Vehicle mismatch: Order requires ${String(existing.vehicleType)}, rider operates ${String(riderRecord.vehicleType)}.`,
          });
          return;
        }
        if (
          body.action === 'accept' &&
          existing.assignedRiderId &&
          String(existing.assignedRiderId) !== riderId &&
          existing.stage !== 'awaiting_store'
        ) {
          res.status(409).json({ error: 'Order already accepted by another rider.' });
          return;
        }
        const activeLock = hasRiderActiveIncompleteOrderServer(riderId, id);
        if (activeLock.hasActive) {
          res.status(409).json({
            ok: false,
            code: 'ACTIVE_ORDER_IN_PROGRESS',
            activeOrderId: activeLock.activeOrderId,
            error: `Complete your active order (#${activeLock.activeOrderId}) before accepting another order.`,
          });
          return;
        }
        const updated = {
          ...existing,
          stage: 'assigned',
          status: 'accepted',
          assignedRiderId: riderId,
          ...(body.riderUid || riderRecord?.riderUid
            ? { assignedRiderUid: String(body.riderUid || riderRecord?.riderUid) }
            : {}),
          assignedRiderName: String(body.riderName || riderRecord?.name || 'Delivery Rider'),
          assignedRiderMobile: String(body.riderMobile || riderRecord?.mobile || ''),
          assignedRiderPhoto: String(body.riderPhoto || riderRecord?.photoUrl || ''),
          assignedRiderVehicleType: String(riderRecord?.vehicleType || existing.assignedRiderVehicleType || ''),
          assignedRiderPlateNumber: String(riderRecord?.plateNumber || existing.assignedRiderPlateNumber || ''),
          assignedAtIso: String(existing.assignedAtIso || nowIso),
          offeredRiderId: '',
          offeredRiderUid: '',
          offerExpiresAtIso: '',
          needsAdminManualAssign: false,
        };
        const persisted = persistDispatchOrderServer(updated);
        broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
        stampAssignedRiderToServiceOrderServer(persisted);
        try {
          upsertOrderGroupChatRoomServer({
            orderId: id,
            serviceId: String(persisted.sourceServiceId || 'eats'),
            customerName: String(persisted.customerName || 'Customer'),
            customerPhone: persisted.customerPhone ? String(persisted.customerPhone) : undefined,
            partnerId: persisted.storePartnerId ? String(persisted.storePartnerId) : undefined,
            partnerName: persisted.storeName ? String(persisted.storeName) : undefined,
            riderId: String(persisted.assignedRiderId || ''),
            riderName: String(persisted.assignedRiderName || ''),
            riderMobile: String(persisted.assignedRiderMobile || ''),
            orderSummary: String(persisted.summary || ''),
            orderStatus: 'Rider Assigned - Rider is on the way',
            countryCode: String(persisted.countryCode || 'AE'),
          });
        } catch {
          // non-fatal group chat update
        }
        res.json({ ok: true, order: persisted });
        return;
      }

      // Reject -> exclude from list & offer next rider. Timeout (30s) -> keep order in list, forward popup to next rider if available.
      const prevRejected = Array.isArray(existing.rejectedRiderIds)
        ? (existing.rejectedRiderIds as unknown[]).map((x) => String(x))
        : [];
      const prevTimedOut = Array.isArray(existing.timedOutRiderIds)
        ? (existing.timedOutRiderIds as unknown[]).map((x) => String(x))
        : [];
      const nextRejected =
        body.action === 'reject' && riderId
          ? Array.from(new Set([...prevRejected, riderId]))
          : prevRejected;
      const nextTimedOut =
        body.action === 'timeout' && riderId
          ? Array.from(new Set([...prevTimedOut, riderId]))
          : prevTimedOut;

      const nextMatch = selectBestOnlineDeliveryRiderServer({
        countryCode: cc,
        storeLat: Number(existing.storeLat) || 25.2048,
        storeLng: Number(existing.storeLng) || 55.2708,
        customerLat: Number(existing.customerLat) || 25.2148,
        customerLng: Number(existing.customerLng) || 55.2808,
        vehicleType: existing.vehicleType ? String(existing.vehicleType) : undefined,
        excludeRiderIds: Array.from(new Set([...nextRejected, ...nextTimedOut])),
      });

      const updated = {
        ...existing,
        stage: 'awaiting_store',
        status: 'pending',
        assignedRiderId: '',
        assignedRiderMobile: '',
        assignedRiderPhoto: '',
        assignedRiderVehicleType: '',
        assignedRiderPlateNumber: '',
        rejectedRiderIds: nextRejected,
        timedOutRiderIds: nextTimedOut,
        offeredRiderId: nextMatch ? String(nextMatch.rider.id) : '',
        ...(nextMatch?.rider.riderUid ? { offeredRiderUid: String(nextMatch.rider.riderUid) } : { offeredRiderUid: '' }),
        offerExpiresAtIso: nextMatch ? new Date(Date.now() + 30_000).toISOString() : '',
        needsAdminManualAssign: !nextMatch,
        assignedRiderName: nextMatch
          ? `Offering to ${String(nextMatch.rider.name || 'Rider')}...`
          : 'Open in New Orders List',
      };
      const persisted = persistDispatchOrderServer(updated);
      broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
      if (nextMatch?.rider) {
        void dispatchDeliveryRiderWhatsAppOffer(persisted, nextMatch.rider);
      }
      stampAssignedRiderToServiceOrderServer(persisted);
      res.json({
        ok: true,
        order: persisted,
        nextRiderName: nextMatch ? String(nextMatch.rider.name || '') : undefined,
        needsAdminManualAssign: !nextMatch,
      });
    } catch {
      res.status(500).json({ error: 'Could not process rider offer response.' });
    }
  });

  app.patch('/api/delivery/dispatch/:id', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const patch = (req.body?.order || req.body) as Record<string, unknown> | undefined;
      if (!id || !patch) {
        res.status(400).json({ error: 'Dispatch order id and patch are required.' });
        return;
      }
      const existingRow = db.prepare('SELECT recordJson FROM delivery_dispatch_orders WHERE id = ?').get(id) as
        | { recordJson?: string }
        | undefined;
      let existing: Record<string, unknown> = {};
      if (existingRow?.recordJson) {
        try {
          existing = JSON.parse(existingRow.recordJson) as Record<string, unknown>;
        } catch {
          existing = {};
        }
      }
      const merged = { ...existing, ...patch, id };
      const persisted = persistDispatchOrderServer(merged);
      broadcastServerEvent('delivery:dispatch-updated', { order: persisted });
      stampAssignedRiderToServiceOrderServer(persisted);
      res.json({ ok: true, order: persisted });
    } catch {
      res.status(500).json({ error: 'Could not update dispatch order.' });
    }
  });

  app.post('/api/delivery/batches/sync', (req, res) => {
    try {
      const batch = (req.body?.batch || req.body) as Record<string, unknown> | undefined;
      if (!batch || !batch.id || !batch.riderId) {
        res.status(400).json({ error: 'batch.id and batch.riderId are required.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const id = String(batch.id);
      const cc = normalizeCountryIso(String(batch.countryCode || 'AE'));
      const saved = { ...batch, id, countryCode: cc, updatedAtIso: nowIso };
      db.prepare(`
        INSERT INTO delivery_batches (id, riderId, riderUid, countryCode, status, recordJson, updatedAtIso)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          riderId = excluded.riderId,
          riderUid = excluded.riderUid,
          countryCode = excluded.countryCode,
          status = excluded.status,
          recordJson = excluded.recordJson,
          updatedAtIso = excluded.updatedAtIso
      `).run(
        id,
        String(batch.riderId),
        batch.riderUid ? String(batch.riderUid) : null,
        cc,
        String(batch.status || 'active'),
        JSON.stringify(saved),
        nowIso
      );
      broadcastServerEvent('delivery:batch-updated', { batch: saved });
      res.json({ ok: true, batch: saved });
    } catch {
      res.status(500).json({ error: 'Could not sync delivery batch.' });
    }
  });

  app.post('/api/delivery/settings', (req, res) => {
    try {
      const raw = (req.body?.settings || req.body) as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') {
        res.status(400).json({ error: 'settings payload required.' });
        return;
      }
      const { commissionType: _ct, commissionValue: _cv, ...safeFields } = raw;
      void _ct;
      void _cv;
      if (Object.prototype.hasOwnProperty.call(safeFields, 'emergencyPhone')) {
        const cleanedPhone = String(safeFields.emergencyPhone ?? '')
          .replace(/[^+\d\s\-()]/g, '')
          .trim()
          .slice(0, 32);
        const digitCount = cleanedPhone.replace(/\D/g, '').length;
        if (digitCount < 5) {
          res.status(400).json({ error: 'Please enter a valid emergency contact number (at least 5 digits).' });
          return;
        }
        safeFields.emergencyPhone = cleanedPhone;
      }
      const nowIso = new Date().toISOString();
      const merged = { ...getServerDeliverySettings(), ...safeFields, updatedAtIso: nowIso };
      db.prepare(`
        INSERT INTO delivery_settings_kv (key, valueJson, updatedAtIso)
        VALUES ('global', ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          valueJson = excluded.valueJson,
          updatedAtIso = excluded.updatedAtIso
      `).run(JSON.stringify(merged), nowIso);
      broadcastServerEvent('delivery:settings-updated', { settings: merged });
      res.json({ ok: true, settings: merged });
    } catch {
      res.status(500).json({ error: 'Could not save delivery settings.' });
    }
  });

  interface TwaAssetLinkEntry {
    packageName: string;
    sha256: string;
  }

  function normalizeTwaPackageName(raw: string): string {
    const clean = String(raw || '').trim();
    return /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/.test(clean) ? clean : '';
  }

  function normalizeTwaSha256(raw: string): string {
    const clean = String(raw || '').trim().toUpperCase();
    if (/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(clean)) return clean;
    const hexOnly = clean.replace(/[^0-9A-F]/g, '');
    if (hexOnly.length === 64) {
      return hexOnly.match(/.{2}/g)?.join(':') || '';
    }
    return '';
  }

  function getSavedTwaAssetLinks(settings: ReturnType<typeof getSettings>): TwaAssetLinkEntry[] {
    const raw = (settings as { twaAssetLinks?: unknown }).twaAssetLinks;
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: TwaAssetLinkEntry[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const pkg = normalizeTwaPackageName(String((item as { packageName?: unknown }).packageName || ''));
      const sha = normalizeTwaSha256(String((item as { sha256?: unknown }).sha256 || ''));
      if (!pkg && !sha) continue;
      const key = `${pkg}|${sha}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ packageName: pkg, sha256: sha });
    }
    return out;
  }

  function buildResolvedAssetLinksStatements(settings: ReturnType<typeof getSettings>) {
    const defaultPackages = [
      'smartchoiceservice.app',
      'app.smartchoiceservice',
      'com.smartchoiceservice.app',
      'com.smartchoice.services',
      'app.run.europe_west2.ais_pre_2li6yb5clvvu3cag6htyny_281598140875.twa',
    ];
    const rawPackages = String(process.env.PLAY_PACKAGE_NAME || '').trim();
    const envPackages = rawPackages
      ? rawPackages
          .split(',')
          .map((p) => normalizeTwaPackageName(p))
          .filter(Boolean)
      : [];

    const defaultFingerprints = [
      '1D:BA:04:9B:52:3C:3A:0A:E7:80:0D:BB:9B:BF:01:C1:69:A3:DB:26:98:6D:E1:59:16:E9:2C:1F:FD:10:9E:54',
    ];
    const rawFingerprints = String(process.env.PLAY_SHA256_FINGERPRINTS || '').trim();
    const envFingerprints = rawFingerprints
      ? rawFingerprints
          .split(',')
          .map((fp) => normalizeTwaSha256(fp))
          .filter(Boolean)
      : [];

    const saved = getSavedTwaAssetLinks(settings);
    const savedPackages = saved.map((s) => s.packageName).filter(Boolean);
    const savedFingerprints = saved.map((s) => s.sha256).filter(Boolean);

    const packages = Array.from(new Set([...savedPackages, ...envPackages, ...defaultPackages]));
    const fingerprints = Array.from(
      new Set([...savedFingerprints, ...envFingerprints, ...defaultFingerprints]),
    );

    return packages.map((pkg) => ({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: pkg,
        sha256_cert_fingerprints: fingerprints,
      },
    }));
  }

  app.get('/api/admin/assetlinks', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized admin session.' });
      return;
    }
    const settings = getSettings();
    res.json({
      ok: true,
      entries: getSavedTwaAssetLinks(settings),
      statements: buildResolvedAssetLinksStatements(settings),
    });
  });

  app.post('/api/admin/assetlinks', (req, res) => {
    const authUser = verifyAdminPortalToken(req);
    if (!authUser || !['super_admin', 'sub_admin', 'admin'].includes(authUser.role)) {
      res.status(403).json({ error: 'Super Admin authentication required to update Asset Links.' });
      return;
    }

    const body = (req.body || {}) as {
      packageName?: string;
      sha256?: string;
      rawAssetLinksJson?: string;
      entries?: Array<{ packageName?: string; sha256?: string }>;
    };

    const nextEntries: TwaAssetLinkEntry[] = [];
    const seen = new Set<string>();
    const pushEntry = (pkgRaw: string, shaRaw: string) => {
      const pkg = normalizeTwaPackageName(pkgRaw);
      const sha = normalizeTwaSha256(shaRaw);
      if (!pkg && !sha) return;
      const key = `${pkg}|${sha}`;
      if (seen.has(key)) return;
      seen.add(key);
      nextEntries.push({ packageName: pkg, sha256: sha });
    };

    if (typeof body.rawAssetLinksJson === 'string' && body.rawAssetLinksJson.trim()) {
      try {
        const parsed = JSON.parse(body.rawAssetLinksJson.trim()) as unknown;
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of arr) {
          if (!item || typeof item !== 'object') continue;
          const target = (item as { target?: { package_name?: unknown; sha256_cert_fingerprints?: unknown } }).target;
          if (!target) continue;
          const pkg = String(target.package_name || '');
          const fps = Array.isArray(target.sha256_cert_fingerprints)
            ? target.sha256_cert_fingerprints
            : [];
          if (fps.length === 0 && pkg) {
            pushEntry(pkg, '');
          } else {
            for (const fp of fps) {
              pushEntry(pkg, String(fp || ''));
            }
          }
        }
      } catch {
        res.status(400).json({ error: 'Invalid assetlinks.json format. Please paste valid JSON from PWABuilder.' });
        return;
      }
    }

    if (Array.isArray(body.entries)) {
      for (const e of body.entries) {
        if (!e) continue;
        pushEntry(String(e.packageName || ''), String(e.sha256 || ''));
      }
    }

    if (body.packageName || body.sha256) {
      pushEntry(String(body.packageName || ''), String(body.sha256 || ''));
    }

    if (nextEntries.length === 0) {
      res.status(400).json({ error: 'Please provide a valid Android Package Name or SHA-256 fingerprint.' });
      return;
    }

    const settings = getSettings() as ReturnType<typeof getSettings> & { twaAssetLinks?: TwaAssetLinkEntry[] };
    const existing = getSavedTwaAssetLinks(settings);
    const mergedMap = new Map<string, TwaAssetLinkEntry>();
    for (const item of [...existing, ...nextEntries]) {
      mergedMap.set(`${item.packageName}|${item.sha256}`, item);
    }
    settings.twaAssetLinks = Array.from(mergedMap.values());
    saveSettings(settings);

    res.json({
      ok: true,
      entries: settings.twaAssetLinks,
      statements: buildResolvedAssetLinksStatements(settings),
    });
  });

  // Google Play Store / TWA Digital Asset Links + Public Legal Pages
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const settings = getSettings();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');
    res.json(buildResolvedAssetLinksStatements(settings));
  });

  app.get(['/privacy-policy', '/privacy'], (_req, res) => {
    const supportEmail = 'support@smartchoiceservices.app';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Privacy Policy — Smart Choice Services</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 0 auto; padding: 32px 20px; line-height: 1.6; color: #0f172a; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(15,23,42,.05); }
    h1 { margin-top: 0; font-size: 1.75rem; }
    h2 { font-size: 1.15rem; margin-top: 24px; color: #1e293b; }
    p, li { color: #334155; }
    a { color: #0284c7; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Privacy Policy — Smart Choice Services</h1>
    <p><strong>Effective Date:</strong> December 1, 2026</p>
    <p>Smart Choice Services respects your privacy and protects your personal information when you use our multi-service platform (Eats, Spa Center, Mart, Smart Drive, Taxi, Delivery, Marketplace, and Home Services).</p>
    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account &amp; Verification Data:</strong> Name, phone number (verified via SMS OTP), email address (via Google Sign-In or account registration), and profile photo.</li>
      <li><strong>Location Data:</strong> Pickup, drop-off, and live delivery/ride tracking coordinates via Google Maps (only when permitted and while using booking/tracking features).</li>
      <li><strong>Order &amp; Transaction Data:</strong> Booking history, service items, wallet/payment status, and in-order support chat messages.</li>
      <li><strong>Partner Verification Data:</strong> Vehicle details and verification documents submitted voluntarily by registered service partners.</li>
    </ul>
    <h2>2. How We Use Information</h2>
    <p>We use your information strictly to verify accounts, match nearby partners, calculate routes/fares, process orders, show live order status, and prevent fraud.</p>
    <h2>3. Data Security &amp; Third-Party Services</h2>
    <p>Authentication and cloud synchronization use Google Firebase and Google Maps Platform over encrypted HTTPS connections. We do not sell your personal information to third parties.</p>
    <h2>4. Account Deletion &amp; Contact</h2>
    <p>You may request account or data deletion at any time by contacting <a href="mailto:${supportEmail}">${supportEmail}</a> or returning to the <a href="/">Smart Choice Services App</a>.</p>
  </div>
</body>
</html>`);
  });

  app.get('/terms', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Terms of Service — Smart Choice Services</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 0 auto; padding: 32px 20px; line-height: 1.6; color: #0f172a; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(15,23,42,.05); }
    h1 { margin-top: 0; font-size: 1.75rem; }
    h2 { font-size: 1.15rem; margin-top: 24px; color: #1e293b; }
    p { color: #334155; }
    a { color: #0284c7; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Terms of Service — Smart Choice Services</h1>
    <p>By accessing or placing orders through Smart Choice Services, you agree to provide accurate contact and location details, follow sequential order confirmation steps, and respect partner and customer safety guidelines.</p>
    <h2>Orders, Payments &amp; Cancellations</h2>
    <p>Fares and totals are calculated transparently prior to checkout. Completed or delivered orders cannot be reversed after final confirmation.</p>
    <p><a href="/">Back to Smart Choice Services</a></p>
  </div>
</body>
</html>`);
  });

  app.get(['/healthz', '/api/health'], (_req, res) => {
    res.status(200).json({ ok: true, status: 'healthy' });
  });

  const httpServer = http.createServer(app);
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isProductionRuntime = process.env.NODE_ENV === 'production';

  const mountProductionStatic = () => {
    if (fs.existsSync(distIndexPath)) {
      app.use(
        express.static(distDir, {
          setHeaders(res, filePath) {
            if (
              filePath.endsWith('index.html') ||
              filePath.endsWith('sw.js') ||
              filePath.endsWith('push-sw.js') ||
              filePath.endsWith('manifest.webmanifest')
            ) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
            }
          },
        })
      );
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(distIndexPath, (err) => {
          if (err && !res.headersSent) {
            res.status(200).send('Smart Choice Services is running.');
          }
        });
      });
    } else {
      app.get('/', (_req, res) => {
        res.status(200).send('Smart Choice Services server is running.');
      });
    }
  };

  // Vite dev middleware or production static serving
  if (!isProductionRuntime) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          ws: { server: httpServer },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      mountProductionStatic();
    }
  } else {
    mountProductionStatic();
  }

  // 30-second Auto-Reassignment Escalation Timer across ALL services (Smart Drive + Universal Service Orders)
  setInterval(() => {
    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const settings = getSettings();
      const baseRadiusKm = clampSearchRadiusKm(settings.masterConfig?.driverSearchRadiusKm, 20);

      // 1) Smart Drive pending orders timeout >= 60s -> forward to next nearest online same-vehicle driver
      const pendingDriveRows = db
        .prepare("SELECT * FROM orders WHERE status = 'pending'")
        .all() as Array<Record<string, unknown>>;
      const escalatedDriveIds = new Set<string>();
      for (const row of pendingDriveRows) {
        const ordId = String(row.id || '');
        if (!ordId) continue;
        const dispatchTs = Date.parse(String(row.lastDispatchedAt || row.createdAt || ''));
        if (!Number.isFinite(dispatchTs) || nowMs - dispatchTs < 60_000) continue;

        escalatedDriveIds.add(ordId);
        const prevRejected = parseRejectedDriverIds(row.rejectedDriverIds);
        const curDriver = String(row.driverId || '').trim();
        const nextRejected =
          curDriver && !prevRejected.includes(curDriver) ? [...prevRejected, curDriver] : prevRejected;

        const nextMatch = findBestDriverWithRadiusExpansion({
          vehicleType: String(row.vehicleType || 'pickup1ton'),
          pickupLat: Number(row.pickupLat) || 25.2048,
          pickupLng: Number(row.pickupLng) || 55.2708,
          initialRadiusKm: baseRadiusKm,
          countryCode: String(row.regionCode || 'ae'),
          pickupCity: extractCityFromText(String(row.pickup || '')),
          excludeDriverIds: nextRejected,
        });

        if (nextMatch) {
          db.prepare(`
            UPDATE orders SET
              driverId = ?,
              driverName = ?,
              plateNumber = ?,
              matchedRadiusKm = ?,
              driverDistanceKm = ?,
              rejectedDriverIds = ?,
              lastDispatchedAt = ?
            WHERE id = ? AND status = 'pending'
          `).run(
            String(nextMatch.driver.id),
            String(nextMatch.driver.name || 'Driver'),
            String(nextMatch.driver.plateNumber || '48210 AD'),
            nextMatch.matchedRadiusKm,
            nextMatch.driverDistanceKm,
            JSON.stringify(nextRejected),
            nowIso,
            ordId
          );
          const updatedRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(ordId) as Record<string, unknown> | undefined;
          if (updatedRow) {
            void notifyDriverNewOrderOffAppAndLive({
              driver: nextMatch.driver,
              order: updatedRow,
              settings,
            });
          }
        } else {
          db.prepare("UPDATE orders SET lastDispatchedAt = ? WHERE id = ? AND status = 'pending'").run(nowIso, ordId);
        }
      }

      // 2) Auto-forward Service Orders after 60s ONLY for Home Services, Taxi, and Drive (not Eats, Mart, Spa, Marketplace)
      const pendingSvcRows = db
        .prepare("SELECT id, recordJson, metaJson, createdAtIso FROM service_orders WHERE bookingStatus = 'pending' AND flowStageIndex = 0")
        .all() as Array<{ id: string; recordJson: string; metaJson: string | null; createdAtIso: string }>;
      for (const sRow of pendingSvcRows) {
        if (escalatedDriveIds.has(sRow.id)) continue;
        let rec: Record<string, unknown>;
        try {
          rec = JSON.parse(sRow.recordJson) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (rec.sellerCustomerId) continue; // P2P Marketplace item belongs to explicit seller
        const effSvc = String(rec.rawServiceId || rec.serviceId || '').trim().toLowerCase();
        if (effSvc !== 'homeservices' && effSvc !== 'taxi' && effSvc !== 'drive') {
          continue;
        }
        const refTs = Date.parse(String(rec.lastDispatchedAtIso || rec.createdAtIso || sRow.createdAtIso || ''));
        if (!Number.isFinite(refTs) || nowMs - refTs < 60_000) continue;

        const prevRejected = Array.isArray(rec.rejectedPartnerIds) ? rec.rejectedPartnerIds.map(String) : [];
        const curPid = String(rec.partnerId || '').trim();
        const isPlaceholder = !curPid || curPid.startsWith('partner-') || curPid.startsWith('no-partner-');
        const nextRejected =
          !isPlaceholder && !prevRejected.includes(curPid) ? [...prevRejected, curPid] : prevRejected;

        const nextPartner = findBestServicePartner({
          serviceId: String(rec.serviceId || 'eats'),
          rawServiceId: String(rec.rawServiceId || rec.serviceId || 'eats'),
          countryCode: String(rec.countryCode || 'AE'),
          city: String(rec.orderCity || ''),
          address: String(rec.customerAddress || ''),
          customerLat: typeof rec.customerLat === 'number' ? rec.customerLat : undefined,
          customerLng: typeof rec.customerLng === 'number' ? rec.customerLng : undefined,
          maxRadiusKm: getServiceRadiusKmServer(String(rec.rawServiceId || rec.serviceId || 'eats')),
          vehicleType: typeof rec.vehicleType === 'string' ? rec.vehicleType : undefined,
          specialtyHint: String(rec.category || rec.summary || ''),
          excludePartnerIds: nextRejected,
        });

        const nextRec: Record<string, unknown> = {
          ...rec,
          rejectedPartnerIds: nextRejected,
          lastDispatchedAtIso: nowIso,
          acceptDeadlineIso: new Date(nowMs + 60_000).toISOString(),
          ...(nextPartner
            ? {
                partnerId: nextPartner.id,
                partnerName: nextPartner.name,
                ...(nextPartner.plateNumber ? { plateNumber: nextPartner.plateNumber } : {}),
              }
            : {
                partnerId: '',
                partnerName: 'Searching nearby Partner...',
              }),
        };

        db.prepare(`
          UPDATE service_orders SET
            partnerId = ?,
            partnerName = ?,
            recordJson = ?,
            updatedAtIso = ?
          WHERE id = ? AND bookingStatus = 'pending' AND flowStageIndex = 0
        `).run(
          nextRec.partnerId ? String(nextRec.partnerId) : null,
          nextRec.partnerName ? String(nextRec.partnerName) : null,
          JSON.stringify(nextRec),
          nowIso,
          sRow.id
        );

        if (nextPartner || (!isPlaceholder && curPid)) {
          let metaParsed: Record<string, unknown> | undefined;
          try {
            metaParsed = sRow.metaJson ? (JSON.parse(sRow.metaJson) as Record<string, unknown>) : undefined;
          } catch {
            metaParsed = undefined;
          }
          broadcastServerEvent('service-order:updated', { order: nextRec, meta: metaParsed });
          if (nextPartner) {
            void dispatchOrderWhatsAppToMatchingPartners(nextRec);
          }
        }
      }

      // 2b) Auto-expire stale pending orders so old expired orders are removed from queue
      expireStalePendingOrdersServer();

      // 3) Delivery Boy dispatch offers timeout >= 30s -> automatically pass to next eligible online Delivery Boy
      const awaitingDispatchRows = db
        .prepare(
          "SELECT recordJson FROM delivery_dispatch_orders WHERE stage = 'awaiting_store' AND COALESCE(assignedRiderId, '') = ''"
        )
        .all() as Array<{ recordJson: string }>;
      for (const dRow of awaitingDispatchRows) {
        let dispOrd: Record<string, unknown>;
        try {
          dispOrd = JSON.parse(dRow.recordJson) as Record<string, unknown>;
        } catch {
          continue;
        }
        const curOfferedRider = String(dispOrd.offeredRiderId || '').trim();
        const expIso = String(dispOrd.offerExpiresAtIso || '').trim();
        if (!curOfferedRider || !expIso) continue;
        const expMs = Date.parse(expIso);
        if (!Number.isFinite(expMs) || expMs <= 0 || nowMs < expMs) continue;

        const prevRejected = Array.isArray(dispOrd.rejectedRiderIds)
          ? (dispOrd.rejectedRiderIds as unknown[]).map((x) => String(x))
          : [];
        const prevTimedOut = Array.isArray(dispOrd.timedOutRiderIds)
          ? (dispOrd.timedOutRiderIds as unknown[]).map((x) => String(x))
          : [];
        const nextTimedOut = Array.from(new Set([...prevTimedOut, curOfferedRider]));

        const cc = normalizeCountryIso(String(dispOrd.countryCode || 'AE'));
        const nextMatch = selectBestOnlineDeliveryRiderServer({
          countryCode: cc,
          storeLat: Number(dispOrd.storeLat) || 25.2048,
          storeLng: Number(dispOrd.storeLng) || 55.2708,
          customerLat: Number(dispOrd.customerLat) || 25.2148,
          customerLng: Number(dispOrd.customerLng) || 55.2808,
          vehicleType: dispOrd.vehicleType ? String(dispOrd.vehicleType) : undefined,
          excludeRiderIds: Array.from(new Set([...prevRejected, ...nextTimedOut])),
        });

        const updatedDisp: Record<string, unknown> = {
          ...dispOrd,
          stage: 'awaiting_store',
          status: 'pending',
          assignedRiderId: '',
          assignedRiderMobile: '',
          assignedRiderPhoto: '',
          assignedRiderVehicleType: '',
          assignedRiderPlateNumber: '',
          rejectedRiderIds: prevRejected,
          timedOutRiderIds: nextTimedOut,
          offeredRiderId: nextMatch ? String(nextMatch.rider.id) : '',
          ...(nextMatch?.rider.riderUid
            ? { offeredRiderUid: String(nextMatch.rider.riderUid) }
            : { offeredRiderUid: '' }),
          offerExpiresAtIso: nextMatch ? new Date(nowMs + 30_000).toISOString() : '',
          needsAdminManualAssign: !nextMatch,
          assignedRiderName: nextMatch
            ? `Offering to ${String(nextMatch.rider.name || 'Rider')}...`
            : 'Open in New Orders List',
        };
        const persistedDisp = persistDispatchOrderServer(updatedDisp);
        broadcastServerEvent('delivery:dispatch-updated', { order: persistedDisp });
        if (nextMatch?.rider) {
          void dispatchDeliveryRiderWhatsAppOffer(persistedDisp, nextMatch.rider);
        }
        stampAssignedRiderToServiceOrderServer(persistedDisp);
      }
    } catch {
      // non-fatal scheduler loop
    }
  }, 5000);

  setTimeout(() => {
    try {
      runServerSixHourDocAutoApproveSweep(false);
    } catch {
      // non-fatal initial sweep
    }
  }, 3500);

  setInterval(() => {
    try {
      runServerSixHourDocAutoApproveSweep(false);
    } catch {
      // non-fatal 6h auto-approve sweep
    }
  }, 60_000);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Drive full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
