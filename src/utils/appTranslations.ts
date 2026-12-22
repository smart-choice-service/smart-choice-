import { useGlobalCurrency } from '../context/CurrencyContext';
import type { LanguageCode } from '../types';
import { EXTRA_APP_STRINGS_BY_LANG, translateExtraDynamicMessage } from './appTranslationsExtra';
import { translateUiText } from './uiPhraseDictionary';

export interface AppTranslationStrings {
  // Common & Header
  customerHome: string;
  welcomeUser: string;
  signOut: string;
  loginRegister: string;
  liveGoogleMap: string;
  hideLiveGoogleMap: string;
  photoBtn: string;
  selectLanguage: string;
  close: string;
  cancel: string;
  confirm: string;
  save: string;
  delete: string;
  edit: string;
  submit: string;
  yes: string;
  no: string;
  back: string;
  loading: string;
  successExcl: string;
  copiedBadge: string;
  copyBtn: string;
  copyIbanBtn: string;
  ibanCopiedBadge: string;
  reasonLabel: string;

  // Logout Modal & Top Toasts
  logoutModalTitle: string;
  logoutModalDesc: string;
  logoutStayBtn: string;
  logoutConfirmBtn: string;
  logoutBrowseHomeBtn: string;
  signedOutToast: string;
  profilePhotoUpdatedToast: string;
  ratingThanksToast: string;
  countryLockedToast: string;

  // Order / Booking Popups & Dispatch
  orderPlacedSuccess: string;
  bookingConfirmedSuccess: string;
  taxiBookedSuccess: string;
  partnerAccountCreated: string;
  findingPartner: string;
  newOrderTitle: string;
  newOrderBodyPrefix: string;
  confirmOrderBtn: string;
  cancelBookingBtn: string;
  cancelBookingConfirmTitle: string;
  cancelBookingConfirmDesc: string;
  yesCancelBtn: string;
  keepBookingBtn: string;
  deleteItemConfirmTitle: string;
  deleteConfirmYes: string;
  deleteConfirmNo: string;

  // Auth / Login / Signup / Forgot Password
  loginTab: string;
  signupTab: string;
  customerAccountLabel: string;
  partnerAccountLabel: string;
  fullNameLabel: string;
  mobileNumberLabel: string;
  mobileOrEmailLabel: string;
  emailOptionalLabel: string;
  emailLabel: string;
  passwordLabel: string;
  confirmPasswordLabel: string;
  forgotPasswordLink: string;
  sendOtpBtn: string;
  verifyOtpBtn: string;
  otpVerifiedBadge: string;
  otpCodeLabel: string;
  loginBtn: string;
  createAccountBtn: string;
  continueWithGoogle: string;
  orDivider: string;
  authSuccessDone: string;
  pendingApprovalTitle: string;
  pendingApprovalMessage: string;
  rejectedTitle: string;
  rejectedMessage: string;
  blockedTitle: string;
  blockedMessage: string;
  forgotTitle: string;
  forgotSubtitle: string;
  forgotSendOtpBtn: string;
  forgotResetBtn: string;
  forgotNewPasswordLabel: string;
  forgotConfirmPasswordLabel: string;
  forgotSuccessTitle: string;
  forgotSuccessBtn: string;

  // Payments & Bank Proof
  paymentProofInstruction: string;
  paymentProofCameraBtn: string;
  paymentProofGalleryBtn: string;
  paymentProofTitle: string;
  paymentSubmittedSuccess: string;
  companyBankAccountsTitle: string;
  companyBankAccountsSub: string;
  cashPaymentLabel: string;
  cardPaymentLabel: string;
  walletPaymentLabel: string;
  mobilePayLabel: string;
  bankTransferLabel: string;

  // GPS & Location
  gpsCapturedSuccess: string;
  gpsPinSyncedSuccess: string;
  gpsLiveLocationSynced: string;

  // Modals / Menu / Bottom Nav / Rating / Offers
  navHome: string;
  navService: string;
  navOrders: string;
  navBookings: string;
  navWallet: string;
  navProfile: string;
  navOffers: string;
  navMenu: string;
  navChat: string;
  navMap: string;
  menuTitle: string;
  offersTitle: string;
  rateTitle: string;
  submitRatingBtn: string;
  skipBtn: string;
  notificationsTitle: string;
  noNotifications: string;

  // Extended Auth / Registration / Forgot Password / Validation
  selectCountry: string;
  selectCountryCode: string;
  resendOtpBtn: string;
  verifiedBadge: string;
  verifyOtpFirst: string;
  verifyOtpToUnlock: string;
  otpVerifiedUnlockHint: string;
  otpSentHelp: string;
  minFourChars: string;
  reenterNewPassword: string;
  loadingWait: string;
  mobileTab: string;
  emailTab: string;
  orMobilePassword: string;
  orPartnerMobileEmail: string;
  submitCustomerSignupBtn: string;
  loginUnlockCustomerBtn: string;
  createPartnerAccountBtn: string;
  partnerLoginBtn: string;
  loginToServicePartner: string;
  goToCustomerLogin: string;
  goToPartnerLogin: string;
  chooseAccountType: string;
  selectHowToContinue: string;
  customerOneAccountNote: string;
  partnerOneServiceNote: string;
  selectPartnerTypeTitle: string;
  iAmCustomerTitle: string;
  iAmCustomerDesc: string;
  iAmPartnerTitle: string;
  iAmPartnerDesc: string;
  uploadPhotoOptional: string;
  countryFixedLabel: string;
  enterYourName: string;
  enterMobileNumber: string;
  enterEmailAddress: string;
  enterYourPassword: string;
  forgotResetLink: string;
  passwordChangedNotice: string;
  customerRecoverySub: string;
  partnerRecoverySub: string;
  step1EnterMobile: string;
  step1EnterMobileOrEmail: string;
  step2EnterOtpSentTo: string;
  checkingAccount: string;
  savingPassword: string;
  returningToLogin: string;
  customerAccountActiveAll: string;
  partnerStatusPendingBadge: string;
  partnerStatusPendingDesc: string;
  partnerStatusMoreDocsBadge: string;
  partnerStatusMoreDocsDesc: string;
  rejectionReasonLabel: string;
  docVerificationBreakdown: string;
  resubmitDocsBtn: string;
  pleaseSelectYesNoBank: string;
  fillBankFieldsError: string;
  deleteConfirmDesc: string;
  hasBankQuestion: string;
  hasBankYes: string;
  hasBankNo: string;
  noBankCashNote: string;
  bankNameLabel: string;
  accountHolderLabel: string;
  accountIbanLabel: string;
  branchOptionalLabel: string;
  selectBankOption: string;
  cashPaymentSelectedBadge: string;
  partnerFoundLabel: string;
  partnerOnWayLabel: string;
  cancelOrderBtn: string;
  confirmCancelBtn: string;
  logoutBtn: string;
  signOutPartnerBtn: string;
  adminRequestNoteLabel: string;
  uploadRequestedDocBtn: string;
  changeUploadedDocBtn: string;
  submitResendDocsBtn: string;
  oneAccountOneServiceLock: string;
  bankDetailsUpdatedToast: string;
  liveGpsUpdatedToast: string;
  myBankAccountsTitle: string;
  walletTitle: string;
  updateProfileBtn: string;
  closeEditorBtn: string;
}

const EN_APP_STRINGS: AppTranslationStrings = {
  customerHome: 'Customer Home',
  welcomeUser: 'Welcome',
  signOut: 'Sign Out',
  loginRegister: 'Login / Register',
  liveGoogleMap: 'Live Google Map',
  hideLiveGoogleMap: 'Hide Live Google Map',
  photoBtn: 'Photo',
  selectLanguage: 'Select Language',
  close: 'Close',
  cancel: 'Cancel',
  confirm: 'Confirm',
  save: 'Save',
  delete: 'Delete',
  edit: 'Edit',
  submit: 'Submit',
  yes: 'Yes',
  no: 'No',
  back: 'Back',
  loading: 'Loading...',
  successExcl: 'Success!',
  copiedBadge: 'Copied ✓',
  copyBtn: 'Copy',
  copyIbanBtn: 'Copy IBAN',
  ibanCopiedBadge: 'Copied!',
  reasonLabel: 'Reason',

  logoutModalTitle: 'Do You Want To Logout?',
  logoutModalDesc: 'Are you sure you want to logout from your account?',
  logoutStayBtn: 'No, Stay On Dashboard',
  logoutConfirmBtn: 'Yes, Logout',
  logoutBrowseHomeBtn: 'Browse Other Services (Customer Home)',
  signedOutToast: 'Signed out successfully.',
  profilePhotoUpdatedToast: 'Profile picture updated!',
  ratingThanksToast: 'Thank you for rating your order!',
  countryLockedToast: 'Country is linked to your account and cannot be changed',

  orderPlacedSuccess: 'Done ✓ · Order Placed!',
  bookingConfirmedSuccess: 'Done ✓ · Booking Confirmed!',
  taxiBookedSuccess: 'Done ✓ · Taxi Booked!',
  partnerAccountCreated: 'Done ✓ · Partner Account Created!',
  findingPartner: 'Finding Partner...',
  newOrderTitle: 'New Order Received 🔔',
  newOrderBodyPrefix: 'New Order Received',
  confirmOrderBtn: 'Confirm Order',
  cancelBookingBtn: 'Cancel Booking',
  cancelBookingConfirmTitle: 'Cancel This Booking?',
  cancelBookingConfirmDesc: 'Are you sure you want to cancel this booking?',
  yesCancelBtn: 'Yes, Cancel',
  keepBookingBtn: 'No, Keep It',
  deleteItemConfirmTitle: 'Are you sure you want to delete this item?',
  deleteConfirmYes: 'Yes, Delete',
  deleteConfirmNo: 'No, Cancel',

  loginTab: 'Login',
  signupTab: 'Sign Up',
  customerAccountLabel: 'Customer Account',
  partnerAccountLabel: 'Partner Account',
  fullNameLabel: 'Full Name',
  mobileNumberLabel: 'Mobile Number',
  mobileOrEmailLabel: 'Mobile Number or Email',
  emailOptionalLabel: 'Email (Optional)',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  confirmPasswordLabel: 'Confirm Password',
  forgotPasswordLink: 'Forgot Password?',
  sendOtpBtn: 'Send OTP',
  verifyOtpBtn: 'Verify OTP',
  otpVerifiedBadge: 'OTP Verified ✓',
  otpCodeLabel: 'OTP Code',
  loginBtn: 'Login',
  createAccountBtn: 'Create Account',
  continueWithGoogle: 'Continue with Google',
  orDivider: 'OR',
  authSuccessDone: 'Done ✓ · Success!',
  pendingApprovalTitle: 'Pending Admin Approval',
  pendingApprovalMessage:
    'Your account is Pending Admin Approval. Please wait until Admin approves your account.',
  rejectedTitle: 'Account Rejected',
  rejectedMessage: 'Your account was Rejected by Admin.',
  blockedTitle: 'Account Blocked',
  blockedMessage: 'Your account is currently Blocked by Admin.',
  forgotTitle: 'Reset Password',
  forgotSubtitle: 'Recover access to your account using OTP verification.',
  forgotSendOtpBtn: 'Send Verification OTP',
  forgotResetBtn: 'Update Password',
  forgotNewPasswordLabel: 'New Password',
  forgotConfirmPasswordLabel: 'Confirm New Password',
  forgotSuccessTitle: 'Password Updated Successfully!',
  forgotSuccessBtn: 'Back to Login',

  paymentProofInstruction:
    'Take a photo with Camera or select screenshot from Gallery to send payment proof to Company',
  paymentProofCameraBtn: 'Camera Photo',
  paymentProofGalleryBtn: 'Select Screenshot',
  paymentProofTitle: 'Payment Proof',
  paymentSubmittedSuccess: 'Payment proof submitted successfully!',
  companyBankAccountsTitle: 'Company Bank Accounts - For Payment',
  companyBankAccountsSub: 'Transfer payment to any active Company Bank or Mobile Pay account',
  cashPaymentLabel: 'Cash Payment',
  cardPaymentLabel: 'Card Payment',
  walletPaymentLabel: 'Wallet',
  mobilePayLabel: 'Mobile Pay',
  bankTransferLabel: 'Bank Transfer',

  gpsCapturedSuccess: 'Done ✓ Live GPS captured',
  gpsPinSyncedSuccess: 'Done ✓ Map Pin synced as Live Location',
  gpsLiveLocationSynced: 'Done ✓ Live Location synced',

  navHome: 'Home',
  navService: 'Service',
  navOrders: 'Orders',
  navBookings: 'Bookings',
  navWallet: 'Wallet',
  navProfile: 'Profile',
  navOffers: 'Offers',
  navMenu: 'Menu',
  navChat: 'Chat',
  navMap: 'Map',
  menuTitle: 'Menu',
  offersTitle: 'Special Offers & Coupons',
  rateTitle: 'Rate Your Experience',
  submitRatingBtn: 'Submit Rating',
  skipBtn: 'Skip',
  notificationsTitle: 'Notifications',
  noNotifications: 'No new notifications',

  selectCountry: 'Select Country',
  selectCountryCode: 'Select Country Code',
  resendOtpBtn: 'Resend OTP',
  verifiedBadge: 'Verified',
  verifyOtpFirst: 'Verify OTP first',
  verifyOtpToUnlock: 'Verify OTP to unlock password',
  otpVerifiedUnlockHint: 'OTP verified! You can now set your password.',
  otpSentHelp: 'Enter any 4 digits to verify OTP sent to',
  minFourChars: 'Minimum 4 characters',
  reenterNewPassword: 'Re-enter new password',
  loadingWait: 'Loading... Please Wait...',
  mobileTab: 'Mobile',
  emailTab: 'Email',
  orMobilePassword: 'Or Mobile & Password',
  orPartnerMobileEmail: 'Or Partner Mobile & Email',
  submitCustomerSignupBtn: 'Submit Account for Admin Approval',
  loginUnlockCustomerBtn: 'Login & Unlock Customer Services',
  createPartnerAccountBtn: 'Create Account',
  partnerLoginBtn: 'Partner Login',
  loginToServicePartner: 'Login to Partner Account',
  goToCustomerLogin: 'Go to Customer Login',
  goToPartnerLogin: 'Go to Partner Login',
  chooseAccountType: 'Choose Account Type',
  selectHowToContinue: 'Select how you want to continue',
  customerOneAccountNote: '1 account works for all services',
  partnerOneServiceNote: 'Select your Partner service type',
  selectPartnerTypeTitle: 'Select Partner Type',
  iAmCustomerTitle: 'I AM CUSTOMER',
  iAmCustomerDesc: '1 account unlocks all customer services (Admin approval required)',
  iAmPartnerTitle: 'I AM PARTNER',
  iAmPartnerDesc: 'One service account at a time (Admin approval required)',
  uploadPhotoOptional: 'Upload Your Photo (Optional)',
  countryFixedLabel: 'Account Country (Fixed after Sign Up)',
  enterYourName: 'Enter your name',
  enterMobileNumber: 'Enter Mobile Number',
  enterEmailAddress: 'Enter Email Address',
  enterYourPassword: 'Enter your password',
  forgotResetLink: 'Forgot Password? Reset Password',
  passwordChangedNotice: 'Password Changed Successfully. Please log in with your new password.',
  customerRecoverySub: 'Customer Account Recovery',
  partnerRecoverySub: 'Partner Account Recovery',
  step1EnterMobile: 'Step 1: Enter Mobile Number',
  step1EnterMobileOrEmail: 'Step 1: Enter Mobile Number or Email',
  step2EnterOtpSentTo: 'Step 2: Enter 4-Digit OTP sent to',
  checkingAccount: 'Checking Account...',
  savingPassword: 'Saving Password...',
  returningToLogin: 'Returning to Login screen...',
  customerAccountActiveAll: 'Your Customer account is active across all services.',
  partnerStatusPendingBadge: 'Documents Submitted - Waiting for Admin Approval',
  partnerStatusPendingDesc:
    'Documents Submitted - Waiting for Admin Approval. You cannot go Online or accept orders until Admin reviews and approves your submitted documents.',
  partnerStatusMoreDocsBadge: 'Status: MORE DOCS REQUESTED',
  partnerStatusMoreDocsDesc:
    'Admin has requested additional or clearer documents before approving your account. Please upload the requested document below and resubmit.',
  rejectionReasonLabel: 'Rejection Reason',
  docVerificationBreakdown: 'Document Verification Breakdown',
  resubmitDocsBtn: 'Submit Document & Re-Send to Admin',
  pleaseSelectYesNoBank: 'Do you have a Bank Account? Please select YES or NO.',
  fillBankFieldsError: 'Please fill Bank Name, Account Holder Name, and Account Number / IBAN.',
  deleteConfirmDesc: 'This item will be permanently deleted.',
  hasBankQuestion: 'Do you have a Bank Account?',
  hasBankYes: 'YES - I have a Bank Account',
  hasBankNo: 'NO - I do not have a Bank Account',
  noBankCashNote: 'No problem, you can work with Cash Payment.',
  bankNameLabel: 'Bank Name',
  accountHolderLabel: 'Account Holder Name',
  accountIbanLabel: 'Account Number / IBAN',
  branchOptionalLabel: 'Branch Name (Optional)',
  selectBankOption: 'Select Bank Name *',
  cashPaymentSelectedBadge: 'Cash Payment Selected ✓',
  partnerFoundLabel: 'Partner Assigned',
  partnerOnWayLabel: 'Partner On The Way',
  cancelOrderBtn: 'Cancel Order',
  confirmCancelBtn: 'Confirm Cancel',
  logoutBtn: 'Logout',
  signOutPartnerBtn: 'Sign Out Partner',
  adminRequestNoteLabel: 'Admin Request Note:',
  uploadRequestedDocBtn: 'Upload Requested Document Photo',
  changeUploadedDocBtn: 'Change Uploaded Document',
  submitResendDocsBtn: 'Submit Document & Re-Send to Admin (PENDING)',
  oneAccountOneServiceLock: '1 Account = 1 Service (Sign Out Required)',
  bankDetailsUpdatedToast: 'Payment & bank details saved.',
  liveGpsUpdatedToast: 'Live GPS location updated.',
  myBankAccountsTitle: 'My Bank Accounts',
  walletTitle: 'Wallet',
  updateProfileBtn: 'Update Profile',
  closeEditorBtn: 'Close Editor',
};

const UR_ROMAN_APP_STRINGS: AppTranslationStrings = {
  customerHome: 'Customer Home',
  welcomeUser: 'Khush Aamdeed',
  signOut: 'Logout Karein',
  loginRegister: 'Login / Sign Up',
  liveGoogleMap: 'Live Google Map',
  hideLiveGoogleMap: 'Live Google Map Chhupayein',
  photoBtn: 'Photo',
  selectLanguage: 'Language Chunein',
  close: 'Band Karein',
  cancel: 'Cancel',
  confirm: 'Confirm Karein',
  save: 'Save Karein',
  delete: 'Delete Karein',
  edit: 'Edit Karein',
  submit: 'Submit Karein',
  yes: 'Haan',
  no: 'Nahi',
  back: 'Wapas',
  loading: 'Load ho raha hai...',
  successExcl: 'Kamyabi!',
  copiedBadge: 'Copy Ho Gaya ✓',
  copyBtn: 'Copy',
  copyIbanBtn: 'Copy IBAN',
  ibanCopiedBadge: 'Copy Ho Gaya!',
  reasonLabel: 'Wajah',

  logoutModalTitle: 'Kya Aap Logout Karna Chahte Hain?',
  logoutModalDesc: 'Kya aap waqai apne account se logout karna chahte hain?',
  logoutStayBtn: 'Nahi, Dashboard Pe Rahein',
  logoutConfirmBtn: 'Haan, Logout Karein',
  logoutBrowseHomeBtn: 'Doosri Service Dekhein (Customer Home)',
  signedOutToast: 'Aap kamyabi se logout ho gaye hain.',
  profilePhotoUpdatedToast: 'Profile photo update ho gayi!',
  ratingThanksToast: 'Rating dene ka shukriya!',
  countryLockedToast: 'Country aapke account se linked hai aur badli nahi ja sakti',

  orderPlacedSuccess: 'Ho Gaya ✓ · Order Ho Gaya!',
  bookingConfirmedSuccess: 'Ho Gaya ✓ · Booking Confirm Ho Gayi!',
  taxiBookedSuccess: 'Ho Gaya ✓ · Taxi Book Ho Gayi!',
  partnerAccountCreated: 'Ho Gaya ✓ · Partner Account Ban Gaya!',
  findingPartner: 'Partner Dhoond Rahe Hain...',
  newOrderTitle: 'Naya Order Aaya Hai 🔔',
  newOrderBodyPrefix: 'Naya Order Aaya Hai',
  confirmOrderBtn: 'Order Confirm Karein',
  cancelBookingBtn: 'Booking Cancel Karein',
  cancelBookingConfirmTitle: 'Kya Aap Ye Booking Cancel Karna Chahte Hain?',
  cancelBookingConfirmDesc: 'Kya aap waqai is booking ko cancel karna chahte hain?',
  yesCancelBtn: 'Haan, Cancel Karein',
  keepBookingBtn: 'Nahi, Rehne Dein',
  deleteItemConfirmTitle: 'Kya aap waqai isay delete karna chahte hain?',
  deleteConfirmYes: 'Haan, Delete Karein',
  deleteConfirmNo: 'Nahi, Rehne Dein',

  loginTab: 'Login',
  signupTab: 'Naya Account',
  customerAccountLabel: 'Customer Account',
  partnerAccountLabel: 'Partner Account',
  fullNameLabel: 'Poora Naam',
  mobileNumberLabel: 'Mobile Number',
  mobileOrEmailLabel: 'Mobile Number ya Email',
  emailOptionalLabel: 'Email (Optional)',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  confirmPasswordLabel: 'Confirm Password',
  forgotPasswordLink: 'Password Bhool Gaye?',
  sendOtpBtn: 'OTP Bhejein',
  verifyOtpBtn: 'OTP Verify Karein',
  otpVerifiedBadge: 'OTP Verify Ho Gaya ✓',
  otpCodeLabel: 'OTP Code',
  loginBtn: 'Login Karein',
  createAccountBtn: 'Account Banayein',
  continueWithGoogle: 'Google Ke Sath Jaari Rakhein',
  orDivider: 'YA',
  authSuccessDone: 'Ho Gaya ✓ · Kamyabi!',
  pendingApprovalTitle: 'Admin Approval Baaqi Hai',
  pendingApprovalMessage:
    'Aapka naya account Admin ki manzoori ka intezar kar raha hai. Baraye mehrbani intezar karein.',
  rejectedTitle: 'Account Reject Ho Gaya',
  rejectedMessage: 'Admin ne aapka account reject kar diya hai.',
  blockedTitle: 'Account Block Hai',
  blockedMessage: 'Admin ne aapka account block kar diya hai.',
  forgotTitle: 'Password Reset Karein',
  forgotSubtitle: 'OTP verification ke zariye apna password tabdeel karein.',
  forgotSendOtpBtn: 'OTP Bhejein',
  forgotResetBtn: 'Naya Password Save Karein',
  forgotNewPasswordLabel: 'Naya Password',
  forgotConfirmPasswordLabel: 'Naya Password Dobara Likhein',
  forgotSuccessTitle: 'Password Kamyabi Se Badal Gaya!',
  forgotSuccessBtn: 'Login Pe Wapas Jayein',

  paymentProofInstruction:
    'Camera se photo banayein ya Gallery se screenshot select karke Company ko bhejein',
  paymentProofCameraBtn: 'Camera Photo',
  paymentProofGalleryBtn: 'Screenshot Chunein',
  paymentProofTitle: 'Payment Proof',
  paymentSubmittedSuccess: 'Payment proof kamyabi se jama ho gaya!',
  companyBankAccountsTitle: 'Company Bank Accounts - Payment Ke Liye',
  companyBankAccountsSub: 'Neeche diye gaye kisi bhi active Company Bank ya Mobile Pay pe raqam bhejein',
  cashPaymentLabel: 'Cash Payment',
  cardPaymentLabel: 'Card Payment',
  walletPaymentLabel: 'Wallet',
  mobilePayLabel: 'Mobile Pay',
  bankTransferLabel: 'Bank Transfer',

  gpsCapturedSuccess: 'Ho Gaya ✓ Live GPS mil gaya',
  gpsPinSyncedSuccess: 'Ho Gaya ✓ Map Pin Live Location se sync ho gaya',
  gpsLiveLocationSynced: 'Ho Gaya ✓ Live Location sync ho gayi',

  navHome: 'Home',
  navService: 'Services',
  navOrders: 'Orders',
  navBookings: 'Bookings',
  navWallet: 'Wallet',
  navProfile: 'Profile',
  navOffers: 'Offers',
  navMenu: 'Menu',
  navChat: 'Chat',
  navMap: 'Map',
  menuTitle: 'Menu',
  offersTitle: 'Khas Offers aur Coupons',
  rateTitle: 'Apna Tajurba Rate Karein',
  submitRatingBtn: 'Rating Submit Karein',
  skipBtn: 'Chhor Dein',
  notificationsTitle: 'Notifications',
  noNotifications: 'Koi nayi notification nahi hai',

  selectCountry: 'Country Chunein',
  selectCountryCode: 'Country Code Chunein',
  resendOtpBtn: 'OTP Dobara Bhejein',
  verifiedBadge: 'Verify Ho Gaya',
  verifyOtpFirst: 'Pehle OTP verify karein',
  verifyOtpToUnlock: 'Password likhne ke liye pehle OTP verify karein',
  otpVerifiedUnlockHint: 'OTP verify ho gaya! Ab aap apna password set kar sakte hain.',
  otpSentHelp: 'Verify karne ke liye 4 digits likhein, OTP bheja gaya hai',
  minFourChars: 'Kam az kam 4 harf',
  reenterNewPassword: 'Naya password dobara likhein',
  loadingWait: 'Load ho raha hai... Intezaar karein...',
  mobileTab: 'Mobile',
  emailTab: 'Email',
  orMobilePassword: 'Ya Mobile aur Password',
  orPartnerMobileEmail: 'Ya Partner Mobile aur Email',
  submitCustomerSignupBtn: 'Account Admin Approval Ke Liye Bhejein',
  loginUnlockCustomerBtn: 'Login Karein aur Services Kholen',
  createPartnerAccountBtn: 'Account Banayein',
  partnerLoginBtn: 'Partner Login',
  loginToServicePartner: 'Partner Account Mein Login Karein',
  goToCustomerLogin: 'Customer Login Pe Jayein',
  goToPartnerLogin: 'Partner Login Pe Jayein',
  chooseAccountType: 'Account Type Chunein',
  selectHowToContinue: 'Chunein ke aap kaise aage badhna chahte hain',
  customerOneAccountNote: '1 account sab services par chalta hai',
  partnerOneServiceNote: 'Apni 1 Partner service chunein',
  selectPartnerTypeTitle: 'Partner Service Chunein',
  iAmCustomerTitle: 'MAIN CUSTOMER HOON',
  iAmCustomerDesc: '1 account se sab customer services khulti hain (Admin approval zaroori hai)',
  iAmPartnerTitle: 'MAIN PARTNER HOON',
  iAmPartnerDesc: 'Ek waqt mein ek service account (Admin approval zaroori hai)',
  uploadPhotoOptional: 'Apni Photo Upload Karein (Optional)',
  countryFixedLabel: 'Account Country (Sign Up ke baad fix rahegi)',
  enterYourName: 'Apna naam likhein',
  enterMobileNumber: 'Mobile Number likhein',
  enterEmailAddress: 'Email Address likhein',
  enterYourPassword: 'Apna password likhein',
  forgotResetLink: 'Password Bhool Gaye? Reset Karein',
  passwordChangedNotice: 'Password kamyabi se tabdeel ho gaya! Ab naye password se login karein.',
  customerRecoverySub: 'Customer Account Recovery',
  partnerRecoverySub: 'Partner Account Recovery',
  step1EnterMobile: 'Step 1: Mobile Number Likhein',
  step1EnterMobileOrEmail: 'Step 1: Mobile Number ya Email Likhein',
  step2EnterOtpSentTo: 'Step 2: 4-Digit OTP likhein jo bheja gaya',
  checkingAccount: 'Account Check Ho Raha Hai...',
  savingPassword: 'Password Save Ho Raha Hai...',
  returningToLogin: 'Login screen par wapas ja rahe hain...',
  customerAccountActiveAll: 'Aapka Customer account sab services ke liye active hai.',
  partnerStatusPendingBadge: 'Documents Jama Ho Gaye - Admin Approval Ka Intezar Hai',
  partnerStatusPendingDesc:
    'Documents jama ho gaye hain aur Admin approval ka intezar hai. Jab tak Admin approve nahi karta aap Online ya order accept nahi kar sakte.',
  partnerStatusMoreDocsBadge: 'Status: MAZEED DOCUMENTS DARKAAR HAIN',
  partnerStatusMoreDocsDesc:
    'Admin ne aapka account approve karne se pehle mazeed ya saaf documents maange hain. Neeche photo upload karke dobara bhejein.',
  rejectionReasonLabel: 'Reject Karne Ki Wajah',
  docVerificationBreakdown: 'Documents Ki Tasdeeq Ki Tafseel',
  resubmitDocsBtn: 'Document Submit Karein aur Admin Ko Bhejein',
  pleaseSelectYesNoBank: 'Kya Aapke Paas Bank Account Hai? YES ya NO chunein.',
  fillBankFieldsError: 'Bank Name, Account Holder Name, aur Account Number / IBAN zaroor likhein.',
  deleteConfirmDesc: 'Ye item hamesha ke liye delete ho jayegi.',
  hasBankQuestion: 'Kya Aapke Paas Bank Account Hai?',
  hasBankYes: 'YES - Mere Paas Bank Account Hai',
  hasBankNo: 'NO - Mere Paas Bank Account Nahi Hai',
  noBankCashNote: 'Koi baat nahi, Aap Cash Payment se kaam kar sakte hain.',
  bankNameLabel: 'Bank Name',
  accountHolderLabel: 'Account Holder Name',
  accountIbanLabel: 'Account Number / IBAN',
  branchOptionalLabel: 'Branch Name (Optional)',
  selectBankOption: 'Bank Name Chunein *',
  cashPaymentSelectedBadge: 'Cash Payment Selected ✓',
  partnerFoundLabel: 'Partner Mil Gaya',
  partnerOnWayLabel: 'Partner Aa Raha Hai',
  cancelOrderBtn: 'Order Cancel Karein',
  confirmCancelBtn: 'Cancel Confirm Karein',
  logoutBtn: 'Logout',
  signOutPartnerBtn: 'Partner Sign Out Karein',
  adminRequestNoteLabel: 'Admin Request Note:',
  uploadRequestedDocBtn: 'Manga Gaya Document Photo Upload Karein',
  changeUploadedDocBtn: 'Upload Kiya Document Badlein',
  submitResendDocsBtn: 'Document Bhejein aur Admin Ko Dobara Bhejein (PENDING)',
  oneAccountOneServiceLock: '1 Account = 1 Service (Pehle Sign Out Zaroori)',
  bankDetailsUpdatedToast: 'Payment aur bank details save ho gayi hain.',
  liveGpsUpdatedToast: 'Live GPS location update ho gayi hai.',
  myBankAccountsTitle: 'Mere Bank Accounts',
  walletTitle: 'Wallet',
  updateProfileBtn: 'Profile Update Karein',
  closeEditorBtn: 'Editor Band Karein',
};

const UR_APP_STRINGS: AppTranslationStrings = {
  customerHome: 'کسٹمر ہوم',
  welcomeUser: 'خوش آمدید',
  signOut: 'لاگ آؤٹ کریں',
  loginRegister: 'لاگ ان / نیا اکاؤنٹ',
  liveGoogleMap: 'لائیو گوگل میپ',
  hideLiveGoogleMap: 'لائیو گوگل میپ چھپائیں',
  photoBtn: 'تصویر',
  selectLanguage: 'زبان منتخب کریں',
  close: 'بند کریں',
  cancel: 'منسوخ کریں',
  confirm: 'تصدیق کریں',
  save: 'محفوظ کریں',
  delete: 'حذف کریں',
  edit: 'ترمیم کریں',
  submit: 'جمع کروائیں',
  yes: 'جی ہاں',
  no: 'نہیں',
  back: 'واپس',
  loading: 'لوڈ ہو رہا ہے...',
  successExcl: 'کامیابی!',
  copiedBadge: 'کاپی ہو گیا ✓',
  copyBtn: 'کاپی',
  copyIbanBtn: 'IBAN کاپی کریں',
  ibanCopiedBadge: 'کاپی ہو گیا!',
  reasonLabel: 'وجہ',

  logoutModalTitle: 'کیا آپ لاگ آؤٹ کرنا چاہتے ہیں؟',
  logoutModalDesc: 'کیا آپ واقعی اپنے اکاؤنٹ سے لاگ آؤٹ کرنا چاہتے ہیں؟',
  logoutStayBtn: 'نہیں، ڈیش بورڈ پر رہیں',
  logoutConfirmBtn: 'جی ہاں، لاگ آؤٹ کریں',
  logoutBrowseHomeBtn: 'دوسری سروس دیکھیں (کسٹمر ہوم)',
  signedOutToast: 'آپ کامیابی سے لاگ آؤٹ ہو گئے ہیں۔',
  profilePhotoUpdatedToast: 'پروفائل تصویر اپڈیٹ ہو گئی!',
  ratingThanksToast: 'ریٹنگ دینے کا شکریہ!',
  countryLockedToast: 'ملک آپ کے اکاؤنٹ سے منسلک ہے اور تبدیل نہیں کیا جا سکتا',

  orderPlacedSuccess: 'مکمل ✓ · آرڈر ہو گیا!',
  bookingConfirmedSuccess: 'مکمل ✓ · بکنگ کنفرم ہو گئی!',
  taxiBookedSuccess: 'مکمل ✓ · ٹیکسی بک ہو گئی!',
  partnerAccountCreated: 'مکمل ✓ · پارٹنر اکاؤنٹ بن گیا!',
  findingPartner: 'پارٹنر تلاش کیا جا رہا ہے...',
  newOrderTitle: 'نیا آرڈر آیا ہے 🔔',
  newOrderBodyPrefix: 'نیا آرڈر آیا ہے',
  confirmOrderBtn: 'آرڈر کنفرم کریں',
  cancelBookingBtn: 'بکنگ منسوخ کریں',
  cancelBookingConfirmTitle: 'کیا آپ یہ بکنگ منسوخ کرنا چاہتے ہیں؟',
  cancelBookingConfirmDesc: 'کیا آپ واقعی اس بکنگ کو منسوخ کرنا چاہتے ہیں؟',
  yesCancelBtn: 'جی ہاں، منسوخ کریں',
  keepBookingBtn: 'نہیں، رہنے دیں',
  deleteItemConfirmTitle: 'کیا آپ واقعی اسے حذف کرنا چاہتے ہیں؟',
  deleteConfirmYes: 'جی ہاں، حذف کریں',
  deleteConfirmNo: 'نہیں، رہنے دیں',

  loginTab: 'لاگ ان',
  signupTab: 'نیا اکاؤنٹ',
  customerAccountLabel: 'کسٹمر اکاؤنٹ',
  partnerAccountLabel: 'پارٹنر اکاؤنٹ',
  fullNameLabel: 'پورا نام',
  mobileNumberLabel: 'موبائل نمبر',
  mobileOrEmailLabel: 'موبائل نمبر یا ای میل',
  emailOptionalLabel: 'ای میل (اختیاری)',
  emailLabel: 'ای میل',
  passwordLabel: 'پاس ورڈ',
  confirmPasswordLabel: 'پاس ورڈ کی تصدیق کریں',
  forgotPasswordLink: 'پاس ورڈ بھول گئے؟',
  sendOtpBtn: 'OTP بھیجیں',
  verifyOtpBtn: 'OTP تصدیق کریں',
  otpVerifiedBadge: 'OTP تصدیق شدہ ✓',
  otpCodeLabel: 'OTP کوڈ',
  loginBtn: 'لاگ ان کریں',
  createAccountBtn: 'اکاؤنٹ بنائیں',
  continueWithGoogle: 'Google کے ساتھ جاری رکھیں',
  orDivider: 'یا',
  authSuccessDone: 'مکمل ✓ · کامیابی!',
  pendingApprovalTitle: 'ایڈمن کی منظوری زیر التواء ہے',
  pendingApprovalMessage:
    'آپ کا نیا اکاؤنٹ ایڈمن کی منظوری کا منتظر ہے۔ براہ کرم منظوری تک انتظار کریں۔',
  rejectedTitle: 'اکاؤنٹ مسترد کر دیا گیا',
  rejectedMessage: 'ایڈمن نے آپ کا اکاؤنٹ مسترد کر دیا ہے۔',
  blockedTitle: 'اکاؤنٹ بلاک ہے',
  blockedMessage: 'ایڈمن نے آپ کا اکاؤنٹ بلاک کر دیا ہے۔',
  forgotTitle: 'پاس ورڈ ری سیٹ کریں',
  forgotSubtitle: 'OTP تصدیق کے ذریعے اپنا پاس ورڈ تبدیل کریں۔',
  forgotSendOtpBtn: 'تصدیقی OTP بھیجیں',
  forgotResetBtn: 'نیا پاس ورڈ محفوظ کریں',
  forgotNewPasswordLabel: 'نیا پاس ورڈ',
  forgotConfirmPasswordLabel: 'نیا پاس ورڈ دوبارہ درج کریں',
  forgotSuccessTitle: 'پاس ورڈ کامیابی سے تبدیل ہو گیا!',
  forgotSuccessBtn: 'لاگ ان پر واپس جائیں',

  paymentProofInstruction:
    'کیمرہ سے تصویر بنائیں یا گیلری سے اسکرین شاٹ منتخب کر کے کمپنی کو بھیجیں',
  paymentProofCameraBtn: 'کیمرہ تصویر',
  paymentProofGalleryBtn: 'اسکرین شاٹ منتخب کریں',
  paymentProofTitle: 'ادائیگی کا ثبوت',
  paymentSubmittedSuccess: 'ادائیگی کا ثبوت کامیابی سے جمع ہو گیا!',
  companyBankAccountsTitle: 'کمپنی بینک اکاؤنٹس - ادائیگی کے لیے',
  companyBankAccountsSub: 'نیچے دیے گئے کسی بھی فعال کمپنی بینک یا موبائل پے اکاؤنٹ پر رقم بھیجیں',
  cashPaymentLabel: 'نقد ادائیگی',
  cardPaymentLabel: 'کارڈ ادائیگی',
  walletPaymentLabel: 'والٹ',
  mobilePayLabel: 'موبائل پے',
  bankTransferLabel: 'بینک ٹرانسفر',

  gpsCapturedSuccess: 'مکمل ✓ لائیو GPS حاصل کر لیا گیا',
  gpsPinSyncedSuccess: 'مکمل ✓ میپ پن لائیو لوکیشن سے منسلک ہو گیا',
  gpsLiveLocationSynced: 'مکمل ✓ لائیو لوکیشن اپڈیٹ ہو گئی',

  navHome: 'ہوم',
  navService: 'سروسز',
  navOrders: 'آرڈرز',
  navBookings: 'بکنگز',
  navWallet: 'والٹ',
  navProfile: 'پروفائل',
  navOffers: 'آفرز',
  navMenu: 'مینو',
  navChat: 'چیٹ',
  navMap: 'میپ',
  menuTitle: 'مینو',
  offersTitle: 'خصوصی آفرز اور کوپنز',
  rateTitle: 'اپنے تجربے کی ریٹنگ دیں',
  submitRatingBtn: 'ریٹنگ جمع کروائیں',
  skipBtn: 'چھوڑیں',
  notificationsTitle: 'اطلاعات',
  noNotifications: 'کوئی نئی اطلاع نہیں ہے',

  selectCountry: 'ملک منتخب کریں',
  selectCountryCode: 'ملک کا کوڈ منتخب کریں',
  resendOtpBtn: 'OTP دوبارہ بھیجیں',
  verifiedBadge: 'تصدیق شدہ',
  verifyOtpFirst: 'پہلے OTP تصدیق کریں',
  verifyOtpToUnlock: 'پاس ورڈ درج کرنے کے لیے پہلے OTP تصدیق کریں',
  otpVerifiedUnlockHint: 'OTP تصدیق ہو گئی! اب آپ اپنا پاس ورڈ سیٹ کر سکتے ہیں۔',
  otpSentHelp: 'تصدیق کے لیے بھیجا گیا 4 ہندسوں کا OTP درج کریں',
  minFourChars: 'کم از کم 4 حروف',
  reenterNewPassword: 'نیا پاس ورڈ دوبارہ درج کریں',
  loadingWait: 'لوڈ ہو رہا ہے... براہ کرم انتظار کریں...',
  mobileTab: 'موبائل',
  emailTab: 'ای میل',
  orMobilePassword: 'یا موبائل اور پاس ورڈ',
  orPartnerMobileEmail: 'یا پارٹنر موبائل اور ای میل',
  submitCustomerSignupBtn: 'ایڈمن کی منظوری کے لیے اکاؤنٹ جمع کروائیں',
  loginUnlockCustomerBtn: 'لاگ ان کریں اور کسٹمر سروسز کھولیں',
  createPartnerAccountBtn: 'اکاؤنٹ بنائیں',
  partnerLoginBtn: 'پارٹنر لاگ ان',
  loginToServicePartner: 'پارٹنر اکاؤنٹ میں لاگ ان کریں',
  goToCustomerLogin: 'کسٹمر لاگ ان پر جائیں',
  goToPartnerLogin: 'پارٹنر لاگ ان پر جائیں',
  chooseAccountType: 'اکاؤنٹ کی قسم منتخب کریں',
  selectHowToContinue: 'منتخب کریں کہ آپ کیسے جاری رکھنا چاہتے ہیں',
  customerOneAccountNote: '1 اکاؤنٹ تمام سروسز پر کام کرتا ہے',
  partnerOneServiceNote: 'اپنی پارٹنر سروس منتخب کریں',
  selectPartnerTypeTitle: 'پارٹنر سروس منتخب کریں',
  iAmCustomerTitle: 'میں کسٹمر ہوں',
  iAmCustomerDesc: '1 اکاؤنٹ سے تمام کسٹمر سروسز کھلتی ہیں (ایڈمن کی منظوری ضروری ہے)',
  iAmPartnerTitle: 'میں پارٹنر ہوں',
  iAmPartnerDesc: 'ایک وقت میں ایک سروس اکاؤنٹ (ایڈمن کی منظوری ضروری ہے)',
  uploadPhotoOptional: 'اپنی تصویر اپ لوڈ کریں (اختیاری)',
  countryFixedLabel: 'اکاؤنٹ کا ملک (سائن اپ کے بعد تبدیل نہیں ہوگا)',
  enterYourName: 'اپنا نام درج کریں',
  enterMobileNumber: 'موبائل نمبر درج کریں',
  enterEmailAddress: 'ای میل ایڈریس درج کریں',
  enterYourPassword: 'اپنا پاس ورڈ درج کریں',
  forgotResetLink: 'پاس ورڈ بھول گئے؟ ری سیٹ کریں',
  passwordChangedNotice: 'پاس ورڈ کامیابی سے تبدیل ہو گیا۔ براہ کرم نئے پاس ورڈ سے لاگ ان کریں۔',
  customerRecoverySub: 'کسٹمر اکاؤنٹ بحالی',
  partnerRecoverySub: 'پارٹنر اکاؤنٹ بحالی',
  step1EnterMobile: 'مرحلہ 1: موبائل نمبر درج کریں',
  step1EnterMobileOrEmail: 'مرحلہ 1: موبائل نمبر یا ای میل درج کریں',
  step2EnterOtpSentTo: 'مرحلہ 2: 4 ہندسوں کا OTP درج کریں جو بھیجا گیا',
  checkingAccount: 'اکاؤنٹ چیک ہو رہا ہے...',
  savingPassword: 'پاس ورڈ محفوظ ہو رہا ہے...',
  returningToLogin: 'لاگ ان اسکرین پر واپس جا رہے ہیں...',
  customerAccountActiveAll: 'آپ کا کسٹمر اکاؤنٹ تمام سروسز کے لیے فعال ہے۔',
  partnerStatusPendingBadge: 'دستاویزات جمع ہو گئیں - ایڈمن کی منظوری کا انتظار ہے',
  partnerStatusPendingDesc:
    'دستاویزات جمع ہو گئی ہیں۔ جب تک ایڈمن آپ کے دستاویزات کی منظوری نہیں دیتا آپ آن لائن یا آرڈر قبول نہیں کر سکتے۔',
  partnerStatusMoreDocsBadge: 'اسٹیٹس: مزید دستاویزات درکار ہیں',
  partnerStatusMoreDocsDesc:
    'ایڈمن نے منظوری سے پہلے مزید یا واضح دستاویزات طلب کیے ہیں۔ براہ کرم نیچے تصویر اپ لوڈ کر کے دوبارہ جمع کروائیں۔',
  rejectionReasonLabel: 'مسترد کرنے کی وجہ',
  docVerificationBreakdown: 'دستاویزات کی تصدیق کی تفصیل',
  resubmitDocsBtn: 'دستاویز جمع کروائیں اور ایڈمن کو دوبارہ بھیجیں',
  pleaseSelectYesNoBank: 'کیا آپ کے پاس بینک اکاؤنٹ ہے؟ براہ کرم YES یا NO منتخب کریں۔',
  fillBankFieldsError: 'براہ کرم بینک کا نام، اکاؤنٹ ہولڈر کا نام، اور اکاؤنٹ نمبر / IBAN درج کریں۔',
  deleteConfirmDesc: 'یہ آئٹم مستقل طور پر حذف ہو جائے گا۔',
  hasBankQuestion: 'کیا آپ کے پاس بینک اکاؤنٹ ہے؟',
  hasBankYes: 'ہاں - میرے پاس بینک اکاؤنٹ ہے',
  hasBankNo: 'نہیں - میرے پاس بینک اکاؤنٹ نہیں ہے',
  noBankCashNote: 'کوئی بات نہیں، آپ نقد ادائیگی (Cash Payment) کے ساتھ کام کر سکتے ہیں۔',
  bankNameLabel: 'بینک کا نام',
  accountHolderLabel: 'اکاؤنٹ ہولڈر کا نام',
  accountIbanLabel: 'اکاؤنٹ نمبر / IBAN',
  branchOptionalLabel: 'برانچ کا نام (اختیاری)',
  selectBankOption: 'بینک کا نام منتخب کریں *',
  cashPaymentSelectedBadge: 'نقد ادائیگی منتخب ✓',
  partnerFoundLabel: 'پارٹنر مل گیا',
  partnerOnWayLabel: 'پارٹنر راستے میں ہے',
  cancelOrderBtn: 'آرڈر منسوخ کریں',
  confirmCancelBtn: 'منسوخی کی تصدیق کریں',
  logoutBtn: 'لاگ آؤٹ',
  signOutPartnerBtn: 'پارٹنر سائن آؤٹ کریں',
  adminRequestNoteLabel: 'ایڈمن کی درخواست کا نوٹ:',
  uploadRequestedDocBtn: 'مطلوبہ دستاویز کی تصویر اپ لوڈ کریں',
  changeUploadedDocBtn: 'اپ لوڈ شدہ دستاویز تبدیل کریں',
  submitResendDocsBtn: 'دستاویز جمع کرائیں اور ایڈمن کو دوبارہ بھیجیں (PENDING)',
  oneAccountOneServiceLock: '1 اکاؤنٹ = 1 سروس (پہلے سائن آؤٹ ضروری ہے)',
  bankDetailsUpdatedToast: 'ادائیگی اور بینک تفصیلات محفوظ ہو گئیں۔',
  liveGpsUpdatedToast: 'لائیو GPS لوکیشن اپ ڈیٹ ہو گئی۔',
  myBankAccountsTitle: 'میرے بینک اکاؤنٹس',
  walletTitle: 'والٹ',
  updateProfileBtn: 'پروفائل اپ ڈیٹ کریں',
  closeEditorBtn: 'ایڈیٹر بند کریں',
};

const HI_APP_STRINGS: AppTranslationStrings = {
  customerHome: 'ग्राहक होम',
  welcomeUser: 'स्वागत है',
  signOut: 'लॉग आउट करें',
  loginRegister: 'लॉगिन / रजिस्टर',
  liveGoogleMap: 'लाइव गूगल मैप',
  hideLiveGoogleMap: 'लाइव गूगल मैप छिपाएं',
  photoBtn: 'फोटो',
  selectLanguage: 'भाषा चुनें',
  close: 'बंद करें',
  cancel: 'रद्द करें',
  confirm: 'पुष्टि करें',
  save: 'सहेजें',
  delete: 'हटाएं',
  edit: 'संपादित करें',
  submit: 'सबमिट करें',
  yes: 'हाँ',
  no: 'नहीं',
  back: 'वापस',
  loading: 'लोड हो रहा है...',
  successExcl: 'सफल!',
  copiedBadge: 'कॉपी हो गया ✓',
  copyBtn: 'कॉपी',
  copyIbanBtn: 'IBAN कॉपी करें',
  ibanCopiedBadge: 'कॉपी हो गया!',
  reasonLabel: 'कारण',

  logoutModalTitle: 'क्या आप लॉग आउट करना चाहते हैं?',
  logoutModalDesc: 'क्या आप वाकई अपने खाते से लॉग आउट करना चाहते हैं?',
  logoutStayBtn: 'नहीं, डैशबोर्ड पर रहें',
  logoutConfirmBtn: 'हाँ, लॉग आउट करें',
  logoutBrowseHomeBtn: 'अन्य सेवाएं देखें (ग्राहक होम)',
  signedOutToast: 'आप सफलतापूर्वक लॉग आउट हो गए हैं।',
  profilePhotoUpdatedToast: 'प्रोफ़ाइल फ़ोटो अपडेट हो गई!',
  ratingThanksToast: 'रेटिंग देने के लिए धन्यवाद!',
  countryLockedToast: 'देश आपके खाते से जुड़ा है और इसे बदला नहीं जा सकता',

  orderPlacedSuccess: 'हो गया ✓ · ऑर्डर हो गया!',
  bookingConfirmedSuccess: 'हो गया ✓ · बुकिंग कन्फर्म हो गई!',
  taxiBookedSuccess: 'हो गया ✓ · टैक्सी बुक हो गई!',
  partnerAccountCreated: 'हो गया ✓ · पार्टनर खाता बन गया!',
  findingPartner: 'पार्टनर खोजा जा रहा है...',
  newOrderTitle: 'नया ऑर्डर आया है 🔔',
  newOrderBodyPrefix: 'नया ऑर्डर आया है',
  confirmOrderBtn: 'ऑर्डर कन्फर्म करें',
  cancelBookingBtn: 'बुकिंग रद्द करें',
  cancelBookingConfirmTitle: 'क्या आप यह बुकिंग रद्द करना चाहते हैं?',
  cancelBookingConfirmDesc: 'क्या आप वाकई इस बुकिंग को रद्द करना चाहते हैं?',
  yesCancelBtn: 'हाँ, रद्द करें',
  keepBookingBtn: 'नहीं, रहने दें',
  deleteItemConfirmTitle: 'क्या आप वाकई इसे हटाना चाहते हैं?',
  deleteConfirmYes: 'हाँ, हटाएं',
  deleteConfirmNo: 'नहीं, रहने दें',

  loginTab: 'लॉगिन',
  signupTab: 'नया खाता',
  customerAccountLabel: 'ग्राहक खाता',
  partnerAccountLabel: 'पार्टनर खाता',
  fullNameLabel: 'पूरा नाम',
  mobileNumberLabel: 'मोबाइल नंबर',
  mobileOrEmailLabel: 'मोबाइल नंबर या ईमेल',
  emailOptionalLabel: 'ईमेल (वैकल्पिक)',
  emailLabel: 'ईमेल',
  passwordLabel: 'पासवर्ड',
  confirmPasswordLabel: 'पासवर्ड की पुष्टि करें',
  forgotPasswordLink: 'पासवर्ड भूल गए?',
  sendOtpBtn: 'OTP भेजें',
  verifyOtpBtn: 'OTP सत्यापित करें',
  otpVerifiedBadge: 'OTP सत्यापित ✓',
  otpCodeLabel: 'OTP कोड',
  loginBtn: 'लॉगिन करें',
  createAccountBtn: 'खाता बनाएं',
  continueWithGoogle: 'Google के साथ जारी रखें',
  orDivider: 'या',
  authSuccessDone: 'हो गया ✓ · सफल!',
  pendingApprovalTitle: 'एडमिन की मंज़ूरी बाकी है',
  pendingApprovalMessage:
    'आपका नया खाता एडमिन की मंज़ूरी का इंतज़ार कर रहा है। कृपया प्रतीक्षा करें।',
  rejectedTitle: 'खाता अस्वीकृत',
  rejectedMessage: 'एडमिन ने आपका खाता अस्वीकार कर दिया है।',
  blockedTitle: 'खाता ब्लॉक है',
  blockedMessage: 'एडमिन ने आपका खाता ब्लॉक कर दिया है।',
  forgotTitle: 'पासवर्ड रीसेट करें',
  forgotSubtitle: 'OTP सत्यापन के माध्यम से अपना पासवर्ड बदलें।',
  forgotSendOtpBtn: 'OTP भेजें',
  forgotResetBtn: 'नया पासवर्ड सहेजें',
  forgotNewPasswordLabel: 'नया पासवर्ड',
  forgotConfirmPasswordLabel: 'नया पासवर्ड दोबारा लिखें',
  forgotSuccessTitle: 'पासवर्ड सफलतापूर्वक बदल गया!',
  forgotSuccessBtn: 'लॉगिन पर वापस जाएं',

  paymentProofInstruction:
    'कैमरे से फोटो लें या गैलरी से स्क्रीनशॉट चुनकर कंपनी को भेजें',
  paymentProofCameraBtn: 'कैमरा फोटो',
  paymentProofGalleryBtn: 'स्क्रीनशॉट चुनें',
  paymentProofTitle: 'भुगतान प्रमाण',
  paymentSubmittedSuccess: 'भुगतान प्रमाण सफलतापूर्वक सबमिट हो गया!',
  companyBankAccountsTitle: 'कंपनी बैंक खाते - भुगतान के लिए',
  companyBankAccountsSub: 'नीचे दिए गए किसी भी सक्रिय कंपनी बैंक या मोबाइल पे खाते में भुगतान भेजें',
  cashPaymentLabel: 'नकद भुगतान',
  cardPaymentLabel: 'कार्ड भुगतान',
  walletPaymentLabel: 'वॉलेट',
  mobilePayLabel: 'मोबाइल पे',
  bankTransferLabel: 'बैंक ट्रांसफर',

  gpsCapturedSuccess: 'हो गया ✓ लाइव GPS प्राप्त हो गया',
  gpsPinSyncedSuccess: 'हो गया ✓ मैप पिन लाइव लोकेशन से सिंक हो गया',
  gpsLiveLocationSynced: 'हो गया ✓ लाइव लोकेशन सिंक हो गई',

  navHome: 'होम',
  navService: 'सेवा',
  navOrders: 'ऑर्डर',
  navBookings: 'बुकिंग',
  navWallet: 'वॉलेट',
  navProfile: 'प्रोफ़ाइल',
  navOffers: 'ऑफर',
  navMenu: 'मेनू',
  navChat: 'चैट',
  navMap: 'मैप',
  menuTitle: 'मेनू',
  offersTitle: 'विशेष ऑफर और कूपन',
  rateTitle: 'अपने अनुभव को रेट करें',
  submitRatingBtn: 'रेटिंग सबमिट करें',
  skipBtn: 'छोड़ें',
  notificationsTitle: 'सूचनाएं',
  noNotifications: 'कोई नई सूचना नहीं है',

  selectCountry: 'देश चुनें',
  selectCountryCode: 'देश कोड चुनें',
  resendOtpBtn: 'OTP दोबारा भेजें',
  verifiedBadge: 'सत्यापित',
  verifyOtpFirst: 'पहले OTP सत्यापित करें',
  verifyOtpToUnlock: 'पासवर्ड सेट करने के लिए पहले OTP सत्यापित करें',
  otpVerifiedUnlockHint: 'OTP सत्यापित हो गया! अब आप अपना पासवर्ड सेट कर सकते हैं।',
  otpSentHelp: 'सत्यापित करने के लिए भेजा गया 4 अंकों का OTP दर्ज करें',
  minFourChars: 'कम से कम 4 अक्षर',
  reenterNewPassword: 'नया पासवर्ड दोबारा लिखें',
  loadingWait: 'लोड हो रहा है... कृपया प्रतीक्षा करें...',
  mobileTab: 'मोबाइल',
  emailTab: 'ईमेल',
  orMobilePassword: 'या मोबाइल और पासवर्ड',
  orPartnerMobileEmail: 'या पार्टनर मोबाइल और ईमेल',
  submitCustomerSignupBtn: 'एडमिन मंज़ूरी के लिए खाता सबमिट करें',
  loginUnlockCustomerBtn: 'लॉगिन करें और ग्राहक सेवाएं खोलें',
  createPartnerAccountBtn: 'खाता बनाएं',
  partnerLoginBtn: 'पार्टनर लॉगिन',
  loginToServicePartner: 'पार्टनर खाते में लॉगिन करें',
  goToCustomerLogin: 'ग्राहक लॉगिन पर जाएं',
  goToPartnerLogin: 'पार्टनर लॉगिन पर जाएं',
  chooseAccountType: 'खाते का प्रकार चुनें',
  selectHowToContinue: 'चुनें कि आप कैसे आगे बढ़ना चाहते हैं',
  customerOneAccountNote: '1 खाता सभी सेवाओं पर काम करता है',
  partnerOneServiceNote: 'अपनी पार्टनर सेवा चुनें',
  selectPartnerTypeTitle: 'पार्टनर सेवा चुनें',
  iAmCustomerTitle: 'मैं ग्राहक हूँ',
  iAmCustomerDesc: '1 खाते से सभी ग्राहक सेवाएं खुलती हैं (एडमिन मंज़ूरी आवश्यक)',
  iAmPartnerTitle: 'मैं पार्टनर हूँ',
  iAmPartnerDesc: 'एक समय में एक सेवा खाता (एडमिन मंज़ूरी आवश्यक)',
  uploadPhotoOptional: 'अपनी फोटो अपलोड करें (वैकल्पिक)',
  countryFixedLabel: 'खाता देश (साइन अप के बाद स्थिर रहेगा)',
  enterYourName: 'अपना नाम लिखें',
  enterMobileNumber: 'मोबाइल नंबर लिखें',
  enterEmailAddress: 'ईमेल पता लिखें',
  enterYourPassword: 'अपना पासवर्ड लिखें',
  forgotResetLink: 'पासवर्ड भूल गए? रीसेट करें',
  passwordChangedNotice: 'पासवर्ड सफलतापूर्वक बदल गया। कृपया नए पासवर्ड से लॉगिन करें।',
  customerRecoverySub: 'ग्राहक खाता रिकवरी',
  partnerRecoverySub: 'पार्टनर खाता रिकवरी',
  step1EnterMobile: 'चरण 1: मोबाइल नंबर लिखें',
  step1EnterMobileOrEmail: 'चरण 1: मोबाइल नंबर या ईमेल लिखें',
  step2EnterOtpSentTo: 'चरण 2: भेजा गया 4 अंकों का OTP दर्ज करें',
  checkingAccount: 'खाता जांचा जा रहा है...',
  savingPassword: 'पासवर्ड सहेजा जा रहा है...',
  returningToLogin: 'लॉगिन स्क्रीन पर वापस जा रहे हैं...',
  customerAccountActiveAll: 'आपका ग्राहक खाता सभी सेवाओं के लिए सक्रिय है।',
  partnerStatusPendingBadge: 'दस्तावेज़ सबमिट किए गए - एडमिन मंज़ूरी बाकी है',
  partnerStatusPendingDesc:
    'दस्तावेज़ सबमिट कर दिए गए हैं। जब तक एडमिन आपके दस्तावेज़ों को मंज़ूरी नहीं देता, आप ऑनलाइन या ऑर्डर स्वीकार नहीं कर सकते।',
  partnerStatusMoreDocsBadge: 'स्थिति: और दस्तावेज़ आवश्यक हैं',
  partnerStatusMoreDocsDesc:
    'एडमिन ने मंज़ूरी से पहले अतिरिक्त या स्पष्ट दस्तावेज़ मांगे हैं। कृपया नीचे फोटो अपलोड करके पुनः सबमिट करें।',
  rejectionReasonLabel: 'अस्वीकृति का कारण',
  docVerificationBreakdown: 'दस्तावेज़ सत्यापन विवरण',
  resubmitDocsBtn: 'दस्तावेज़ सबमिट करें और एडमिन को पुनः भेजें',
  pleaseSelectYesNoBank: 'क्या आपके पास बैंक खाता है? कृपया YES या NO चुनें।',
  fillBankFieldsError: 'कृपया बैंक का नाम, खाताधारक का नाम, और खाता नंबर / IBAN दर्ज करें।',
  deleteConfirmDesc: 'यह आइटम स्थायी रूप से हटा दिया जाएगा।',
  hasBankQuestion: 'क्या आपके पास बैंक खाता है?',
  hasBankYes: 'हाँ - मेरे पास बैंक खाता है',
  hasBankNo: 'नहीं - मेरे पास बैंक खाता नहीं है',
  noBankCashNote: 'कोई बात नहीं, आप नकद भुगतान (Cash Payment) के साथ काम कर सकते हैं।',
  bankNameLabel: 'बैंक का नाम',
  accountHolderLabel: 'खाताधारक का नाम',
  accountIbanLabel: 'खाता नंबर / IBAN',
  branchOptionalLabel: 'शाखा का नाम (वैकल्पिक)',
  selectBankOption: 'बैंक का नाम चुनें *',
  cashPaymentSelectedBadge: 'नकद भुगतान चयनित ✓',
  partnerFoundLabel: 'पार्टनर मिल गया',
  partnerOnWayLabel: 'पार्टनर आ रहा है',
  cancelOrderBtn: 'ऑर्डर रद्द करें',
  confirmCancelBtn: 'रद्द करने की पुष्टि करें',
  logoutBtn: 'लॉगआउट',
  signOutPartnerBtn: 'पार्टनर साइन आउट करें',
  adminRequestNoteLabel: 'एडमिन अनुरोध नोट:',
  uploadRequestedDocBtn: 'मांगा गया दस्तावेज़ फोटो अपलोड करें',
  changeUploadedDocBtn: 'अपलोड किया गया दस्तावेज़ बदलें',
  submitResendDocsBtn: 'दस्तावेज़ जमा करें और एडमिन को पुनः भेजें (PENDING)',
  oneAccountOneServiceLock: '1 खाता = 1 सेवा (पहले साइन आउट आवश्यक)',
  bankDetailsUpdatedToast: 'भुगतान और बैंक विवरण सहेजे गए।',
  liveGpsUpdatedToast: 'लाइव GPS लोकेशन अपडेट हो गई।',
  myBankAccountsTitle: 'मेरे बैंक खाते',
  walletTitle: 'वॉलेट',
  updateProfileBtn: 'प्रोफ़ाइल अपडेट करें',
  closeEditorBtn: 'एडिटर बंद करें',
};

const AR_APP_STRINGS: AppTranslationStrings = {
  ...EN_APP_STRINGS,
  ...(EXTRA_APP_STRINGS_BY_LANG.ar || {}),
  customerHome: 'الرئيسية للعميل',
  welcomeUser: 'مرحباً',
  signOut: 'تسجيل الخروج',
  loginRegister: 'تسجيل الدخول / حساب جديد',
  liveGoogleMap: 'خريطة جوجل المباشرة',
  hideLiveGoogleMap: 'إخفاء الخريطة المباشرة',
  photoBtn: 'صورة',
  selectLanguage: 'اختر اللغة',
  close: 'إغلاق',
  cancel: 'إلغاء',
  confirm: 'تأكيد',
  save: 'حفظ',
  delete: 'حذف',
  edit: 'تعديل',
  submit: 'إرسال',
  yes: 'نعم',
  no: 'لا',
  back: 'رجوع',
  copiedBadge: 'تم النسخ ✓',
  copyBtn: 'نسخ',
  copyIbanBtn: 'نسخ IBAN',
  ibanCopiedBadge: 'تم النسخ!',
  reasonLabel: 'السبب',
  logoutModalTitle: 'هل تريد تسجيل الخروج؟',
  logoutModalDesc: 'هل أنت متأكد أنك تريد تسجيل الخروج من حسابك؟',
  logoutStayBtn: 'لا، البقاء في لوحة التحكم',
  logoutConfirmBtn: 'نعم، تسجيل الخروج',
  logoutBrowseHomeBtn: 'تصفح الخدمات الأخرى (الرئيسية)',
  signedOutToast: 'تم تسجيل الخروج بنجاح.',
  profilePhotoUpdatedToast: 'تم تحديث صورة الملف الشخصي!',
  ratingThanksToast: 'شكراً لتقييم طلبك!',
  countryLockedToast: 'الدولة مرتبطة بحسابك ولا يمكن تغييرها',
  orderPlacedSuccess: 'تم بنجاح ✓ · تم تقديم الطلب!',
  bookingConfirmedSuccess: 'تم بنجاح ✓ · تم تأكيد الحجز!',
  taxiBookedSuccess: 'تم بنجاح ✓ · تم حجز التاكسي!',
  partnerAccountCreated: 'تم بنجاح ✓ · تم إنشاء حساب الشريك!',
  findingPartner: 'جاري البحث عن شريك...',
  newOrderTitle: 'وصل طلب جديد 🔔',
  newOrderBodyPrefix: 'وصل طلب جديد',
  cancelBookingBtn: 'إلغاء الحجز',
  cancelBookingConfirmTitle: 'هل تريد إلغاء هذا الحجز؟',
  cancelBookingConfirmDesc: 'هل أنت متأكد أنك تريد إلغاء هذا الحجز؟',
  yesCancelBtn: 'نعم، إلغاء',
  keepBookingBtn: 'لا، الإبقاء عليه',
  deleteItemConfirmTitle: 'هل أنت متأكد من الحذف؟',
  deleteConfirmYes: 'نعم، حذف',
  deleteConfirmNo: 'لا، إلغاء',
  loginTab: 'تسجيل الدخول',
  signupTab: 'حساب جديد',
  loginBtn: 'دخول',
  createAccountBtn: 'إنشاء حساب',
  forgotPasswordLink: 'نسيت كلمة المرور؟',
  sendOtpBtn: 'إرسال الرمز',
  verifyOtpBtn: 'تأكيد الرمز',
  otpVerifiedBadge: 'تم التحقق من الرمز ✓',
  authSuccessDone: 'تم بنجاح ✓',
  pendingApprovalTitle: 'بانتظار موافقة الإدارة',
  pendingApprovalMessage: 'حسابك الجديد قيد المراجعة. يرجى الانتظار حتى تتم الموافقة من الإدارة.',
  rejectedTitle: 'تم رفض الحساب',
  rejectedMessage: 'تم رفض حسابك من قبل الإدارة.',
  blockedTitle: 'الحساب محظور',
  blockedMessage: 'حسابك محظور حالياً من قبل الإدارة.',
  paymentProofInstruction: 'التقط صورة بالكاميرا أو اختر لقطة شاشة من المعرض لإرسال إثبات الدفع للشركة',
  companyBankAccountsTitle: 'الحسابات البنكية للشركة - للدفع',
  navHome: 'الرئيسية',
  navService: 'الخدمات',
  navOrders: 'الطلبات',
  navBookings: 'الحجوزات',
  navWallet: 'المحفظة',
  navProfile: 'الحساب',
  navOffers: 'العروض',
  navMenu: 'القائمة',
  navChat: 'المحادثة',
  navMap: 'الخريطة',
  cancelOrderBtn: 'إلغاء الطلب',
  confirmCancelBtn: 'تأكيد الإلغاء',
  logoutBtn: 'تسجيل الخروج',
  signOutPartnerBtn: 'تسجيل خروج الشريك',
  walletTitle: 'المحفظة',
  myBankAccountsTitle: 'حساباتي البنكية',
};

function mergeExtraAppStrings(code: LanguageCode): AppTranslationStrings {
  return {
    ...EN_APP_STRINGS,
    ...(EXTRA_APP_STRINGS_BY_LANG[code] || {}),
  };
}

const APP_STRINGS_BY_LANG: Record<LanguageCode, AppTranslationStrings> = {
  en: EN_APP_STRINGS,
  ur: UR_APP_STRINGS,
  ur_roman: UR_ROMAN_APP_STRINGS,
  hi: HI_APP_STRINGS,
  ar: AR_APP_STRINGS,
  bn: mergeExtraAppStrings('bn'),
  tl: mergeExtraAppStrings('tl'),
  ml: mergeExtraAppStrings('ml'),
  ta: mergeExtraAppStrings('ta'),
  fa: mergeExtraAppStrings('fa'),
  tr: mergeExtraAppStrings('tr'),
  fr: mergeExtraAppStrings('fr'),
  es: mergeExtraAppStrings('es'),
  ru: mergeExtraAppStrings('ru'),
  zh: mergeExtraAppStrings('zh'),
};

export function getAppTranslations(lang: LanguageCode): AppTranslationStrings {
  return APP_STRINGS_BY_LANG[lang] ?? EN_APP_STRINGS;
}

export function useAppTranslations(): { t: AppTranslationStrings; language: LanguageCode } {
  const { language } = useGlobalCurrency();
  return {
    t: getAppTranslations(language),
    language,
  };
}

/**
 * Translates common backend / authStorage / validation error & status strings dynamically
 * into the active app language so no hardcoded previous-language alert/error slips through.
 */
export function translateDynamicMessage(message: string, lang: LanguageCode): string {
  const raw = (message || '').trim();
  if (!raw || lang === 'en') return raw;

  const extraFirst = translateExtraDynamicMessage(raw, lang);
  if (extraFirst) return extraFirst;

  const lower = raw.toLowerCase();
  const pick = (ur: string, urRoman: string, hi: string, ar?: string) => {
    if (lang === 'ur') return ur;
    if (lang === 'ur_roman') return urRoman;
    if (lang === 'hi') return hi;
    if (lang === 'ar' && ar) return ar;
    return translateUiText(raw, lang);
  };

  if (lower.includes('incorrect password')) {
    return pick(
      'پاس ورڈ غلط ہے۔ براہ کرم دوبارہ کوشش کریں۔',
      'Password ghalat hai. Baraye mehrbani dobara koshish karein.',
      'पासवर्ड गलत है। कृपया पुनः प्रयास करें।',
      'كلمة المرور غير صحيحة. يرجى المحاولة مرة أخرى.'
    );
  }
  if (lower.includes('no customer account found')) {
    return pick(
      'اس موبائل یا ای میل پر کوئی کسٹمر اکاؤنٹ نہیں ملا۔ براہ کرم پہلے سائن اپ کریں۔',
      'Is mobile ya email par koi customer account nahi mila. Pehle Sign Up karein.',
      'इस मोबाइल या ईमेल से कोई ग्राहक खाता नहीं मिला। कृपया पहले साइन अप करें।',
      'لم يتم العثور على حساب عميل بهذا الرقم أو البريد الإلكتروني.'
    );
  }
  if (lower.includes('no partner account found')) {
    return pick(
      'اس موبائل یا ای میل پر کوئی پارٹنر اکاؤنٹ نہیں ملا۔',
      'Is mobile ya email par koi partner account nahi mila.',
      'इस मोबाइल या ईमेल से कोई पार्टनर खाता नहीं मिला।',
      'لم يتم العثور على حساب شريك بهذا الرقم أو البريد الإلكتروني.'
    );
  }
  if (lower.includes('already exists')) {
    return pick(
      'اس نمبر پر اکاؤنٹ پہلے سے موجود ہے۔ براہ کرم لاگ ان کریں۔',
      'Is number par account pehle se mojood hai. Baraye mehrbani Login karein.',
      'इस नंबर से खाता पहले से मौजूद है। कृपया लॉगिन करें।',
      'يوجد حساب مسجل بهذا الرقم بالفعل. يرجى تسجيل الدخول.'
    );
  }
  if (lower.includes('pending admin approval')) {
    return pick(
      'آپ کا نیا اکاؤنٹ ایڈمن کی منظوری کا منتظر ہے۔ براہ کرم انتظار کریں۔',
      'Aapka naya account Admin ki manzoori ka intezar kar raha hai. Baraye mehrbani intezar karein.',
      'आपका नया खाता एडमिन की मंज़ूरी का इंतज़ार कर रहा है। कृपया प्रतीक्षा करें।',
      'حسابك الجديد قيد انتظار موافقة الإدارة. يرجى الانتظار.'
    );
  }
  if (lower.includes('rejected by admin')) {
    const reasonMatch = raw.match(/Reason:\s*(.+)$/i);
    const reasonSuffix = reasonMatch
      ? pick(
          ` وجہ: ${reasonMatch[1]}`,
          ` Wajah: ${reasonMatch[1]}`,
          ` कारण: ${reasonMatch[1]}`,
          ` السبب: ${reasonMatch[1]}`
        )
      : '';
    return (
      pick(
        'ایڈمن نے آپ کا اکاؤنٹ مسترد کر دیا ہے۔',
        'Admin ne aapka account reject kar diya hai.',
        'एडमिन ने आपका खाता अस्वीकार कर दिया है।',
        'تم رفض حسابك من قبل الإدارة.'
      ) + reasonSuffix
    );
  }
  if (lower.includes('blocked by admin')) {
    const reasonMatch = raw.match(/Reason:\s*(.+)$/i);
    const reasonSuffix = reasonMatch
      ? pick(
          ` وجہ: ${reasonMatch[1]}`,
          ` Wajah: ${reasonMatch[1]}`,
          ` कारण: ${reasonMatch[1]}`,
          ` السبب: ${reasonMatch[1]}`
        )
      : '';
    return (
      pick(
        'ایڈمن نے آپ کا اکاؤنٹ بلاک کر دیا ہے۔',
        'Admin ne aapka account block kar diya hai.',
        'एडमिन ने आपका खाता ब्लॉक कर दिया है।',
        'تم حظر حسابك من قبل الإدارة.'
      ) + reasonSuffix
    );
  }
  if (lower.includes('country is linked to your account')) {
    return getAppTranslations(lang).countryLockedToast;
  }
  if (lower.includes('valid mobile number')) {
    return pick(
      'براہ کرم درست موبائل نمبر درج کریں۔',
      'Baraye mehrbani sahi mobile number likhein.',
      'कृपया सही मोबाइल नंबर दर्ज करें।',
      'يرجى إدخال رقم جوال صحيح.'
    );
  }
  if (lower.includes('enter your password')) {
    return pick(
      'براہ کرم اپنا پاس ورڈ درج کریں۔',
      'Baraye mehrbani apna password likhein.',
      'कृपया अपना पासवर्ड दर्ज करें।',
      'يرجى إدخال كلمة المرور.'
    );
  }
  if (lower.includes('enter your full name')) {
    return pick(
      'براہ کرم اپنا پورا نام درج کریں۔',
      'Baraye mehrbani apna poora naam likhein.',
      'कृपया अपना पूरा नाम दर्ज करें।',
      'يرجى إدخال الاسم الكامل.'
    );
  }
  if (lower.includes('otp') && (lower.includes('invalid') || lower.includes('incorrect'))) {
    return pick(
      'OTP کوڈ غلط ہے۔ براہ کرم دوبارہ چیک کریں۔',
      'OTP code ghalat hai. Baraye mehrbani dobara check karein.',
      'OTP कोड गलत है। कृपया दोबारा जांचें।',
      'رمز التحقق غير صحيح. يرجى المحاولة مرة أخرى.'
    );
  }
  if (lower.includes('complete or cancel your active') || lower.includes('active ride')) {
    return pick(
      'براہ کرم نئی بکنگ سے پہلے اپنا جاری آرڈر مکمل یا منسوخ کریں۔',
      'Nayi booking se pehle apna chal raha order complete ya cancel karein.',
      'कृपया नई बुकिंग से पहले अपना सक्रिय ऑर्डर पूरा या रद्द करें।',
      'يرجى إكمال أو إلغاء طلبك النشط قبل حجز طلب جديد.'
    );
  }
  if (lower.includes('signed out')) {
    return getAppTranslations(lang).signedOutToast;
  }
  if (lower.includes('select your country first')) {
    return pick(
      'براہ کرم پہلے اپنا ملک منتخب کریں۔',
      'Baraye mehrbani pehle apna country chunein.',
      'कृपया पहले अपना देश चुनें।',
      'يرجى اختيار دولتك أولاً.'
    );
  }
  if (lower.includes('select a service first')) {
    return pick(
      'براہ کرم پہلے سروس منتخب کریں۔',
      'Baraye mehrbani pehle service chunein.',
      'कृपया पहले सेवा चुनें।',
      'يرجى اختيار الخدمة أولاً.'
    );
  }
  if (lower.includes('valid email address')) {
    return pick(
      'براہ کرم درست ای میل ایڈریس درج کریں۔',
      'Baraye mehrbani sahi email address likhein.',
      'कृपया सही ईमेल पता दर्ज करें।',
      'يرجى إدخال بريد إلكتروني صحيح.'
    );
  }
  if (lower.includes('at least 4 characters')) {
    return pick(
      'پاس ورڈ کم از کم 4 حروف کا ہونا ضروری ہے۔',
      'Password kam az kam 4 harf ka hona zaroori hai.',
      'पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।',
      'يجب أن تتكون كلمة المرور من 4 أحرف على الأقل.'
    );
  }
  if (lower.includes('passwords do not match')) {
    return pick(
      'دونوں پاس ورڈ آپس میں نہیں ملتے۔ براہ کرم دوبارہ چیک کریں۔',
      'Dono password match nahi ho rahe. Dobara check karein.',
      'दोनों पासवर्ड मेल नहीं खाते। कृपया दोबारा जांचें।',
      'كلمتا المرور غير متطابقتين.'
    );
  }
  if (lower.includes('all 4 digits of the otp')) {
    return pick(
      'براہ کرم 4 ہندسوں کا پورا OTP کوڈ درج کریں۔',
      'Baraye mehrbani 4 digits ka poora OTP code likhein.',
      'कृपया 4 अंकों का पूरा OTP कोड दर्ज करें।',
      'يرجى إدخال رمز التحقق المكون من 4 أرقام بالكامل.'
    );
  }
  if (lower.includes('verify your mobile number with otp')) {
    return pick(
      'براہ کرم پہلے OTP کے ذریعے اپنا موبائل نمبر تصدیق کریں۔',
      'Baraye mehrbani pehle OTP se apna mobile number verify karein.',
      'कृपया पहले OTP से अपना मोबाइल नंबर सत्यापित करें।',
      'يرجى التحقق من رقم جوالك عبر OTP أولاً.'
    );
  }
  if (lower.includes('please enter your mobile number or email')) {
    return pick(
      'براہ کرم اپنا موبائل نمبر یا ای میل درج کریں۔',
      'Baraye mehrbani apna mobile number ya email likhein.',
      'कृपया अपना मोबाइल नंबर या ईमेल दर्ज करें।',
      'يرجى إدخال رقم الجوال أو البريد الإلكتروني.'
    );
  }
  if (lower.includes('invalid login credentials') || lower.includes('incorrect partner credentials')) {
    return pick(
      'لاگ ان تفصیلات غلط ہیں۔ براہ کرم موبائل/ای میل اور پاس ورڈ چیک کریں۔',
      'Login details ghalat hain. Mobile/Email aur password check karein.',
      'लॉगिन विवरण गलत हैं। कृपया मोबाइल/ईमेल और पासवर्ड जांचें।',
      'بيانات تسجيل الدخول غير صحيحة.'
    );
  }
  if (lower.includes('google sign-in failed') || lower.includes('google auth')) {
    return pick(
      'گوگل سائن ان مکمل نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔',
      'Google Sign-In mukammal nahi ho saka. Dobara koshish karein.',
      'Google साइन-इन पूरा नहीं हो सका। कृपया पुनः प्रयास करें।',
      'فشل تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.'
    );
  }
  if (lower.includes('kya aapke paas bank account hai') || lower.includes('bank account required')) {
    return getAppTranslations(lang).pleaseSelectYesNoBank;
  }
  if (lower.includes('fill bank name, account holder name')) {
    return getAppTranslations(lang).fillBankFieldsError;
  }
  if (lower.includes('partner account not found')) {
    return pick(
      'اس سروس کے لیے پارٹنر اکاؤنٹ نہیں ملا۔',
      'Is service ke liye partner account nahi mila.',
      'इस सेवा के लिए पार्टनर खाता नहीं मिला।',
      'لم يتم العثور على حساب شريك لهذه الخدمة.'
    );
  }
  if (lower.includes('partner can only hold one service account')) {
    return pick(
      'پارٹنر ایک وقت میں صرف ایک سروس اکاؤنٹ رکھ سکتا ہے۔ براہ کرم پہلے لاگ آؤٹ کریں۔',
      'Partner ek waqt mein sirf EK service account rakh sakta hai. Pehle logout karein.',
      'पार्टनर एक समय में केवल एक ही सेवा खाता रख सकता है। कृपया पहले लॉग आउट करें।',
      'يمكن للشريك امتلاك حساب خدمة واحد فقط في كل مرة.'
    );
  }
  if (lower.includes('admin requested additional documents')) {
    return getAppTranslations(lang).partnerStatusMoreDocsDesc;
  }
  if (lower.includes('gps unavailable') || lower.includes('does not support live gps')) {
    return pick(
      'آپ کا براؤزر لائیو GPS لوکیشن سپورٹ نہیں کرتا۔',
      'Aapka browser live GPS location support nahi karta.',
      'आपका ब्राउज़र लाइव GPS लोकेशन सपोर्ट नहीं करता है।',
      'متصفحك لا يدعم الموقع المباشر.'
    );
  }
  if (lower.includes('could not process withdraw') || lower.includes('withdraw error')) {
    return pick(
      'رقم نکالنے کی درخواست مکمل نہیں ہو سکی۔',
      'Withdraw ki darkhwast mukammal nahi ho saki.',
      'निकासी अनुरोध पूरा नहीं हो सका।',
      'تعذر معالجة طلب السحب.'
    );
  }
  if (lower.includes('enter a valid payout amount') || lower.includes('invalid amount')) {
    return pick(
      'براہ کرم درست رقم درج کریں۔',
      'Baraye mehrbani sahi raqam likhein.',
      'कृपया सही राशि दर्ज करें।',
      'يرجى إدخال مبلغ صحيح.'
    );
  }
  if (lower.includes('no partner available')) {
    return pick(
      'اس وقت آپ کے ملک/شہر میں کوئی پارٹنر دستیاب نہیں ہے۔',
      'Is waqt aapke city/country mein koi partner dastiyab nahi hai.',
      'इस समय आपके शहर/देश में कोई पार्टनर उपलब्ध नहीं है।',
      'لا يوجد شريك متاح في منطقتك حالياً.'
    );
  }
  if (lower.includes('profile picture updated') || lower.includes('profile photo saved')) {
    return getAppTranslations(lang).profilePhotoUpdatedToast;
  }
  if (lower.includes('new order aaya hai') || lower.includes('new order received')) {
    return getAppTranslations(lang).newOrderTitle;
  }
  if (lower.includes('partner dhoond rahe hain') || lower.includes('finding partner')) {
    return getAppTranslations(lang).findingPartner;
  }
  if (lower.includes('booking confirmed') || lower.includes('booking confirm ho')) {
    return getAppTranslations(lang).bookingConfirmedSuccess;
  }
  if (lower.includes('order placed') || lower.includes('order ho gaya')) {
    return getAppTranslations(lang).orderPlacedSuccess;
  }
  if (lower.includes('taxi booked') || lower.includes('taxi book ho')) {
    return getAppTranslations(lang).taxiBookedSuccess;
  }
  if (lower.includes('partner account created') || lower.includes('partner account ban gaya')) {
    return getAppTranslations(lang).partnerAccountCreated;
  }
  if (lower.includes('live gps location updated') || lower.includes('live location pinned')) {
    return getAppTranslations(lang).liveGpsUpdatedToast;
  }
  if (lower.includes('location access unavailable')) {
    return pick(
      'لوکیشن تک رسائی دستیاب نہیں — موجودہ پن محفوظ ہے۔',
      'Location access dastiyab nahi — active pin mehfooz hai.',
      'लोकेशन एक्सेस उपलब्ध नहीं है — वर्तमान पिन सुरक्षित है।',
      'الوصول إلى الموقع غير متاح.'
    );
  }
  if (lower.includes('payment & bank details saved') || lower.includes('payout settings saved')) {
    return getAppTranslations(lang).bankDetailsUpdatedToast;
  }
  if (lower.includes('profile updated') || lower.includes('profile saved')) {
    return pick(
      'پروفائل کی تفصیلات محفوظ ہو گئیں۔',
      'Profile ki tafseelat save ho gayi hain.',
      'प्रोफ़ाइल विवरण सहेजे गए।',
      'تم حفظ بيانات الملف الشخصي.'
    );
  }
  if (lower.includes('fields required') || lower.includes('missing fields')) {
    return pick(
      'تمام ضروری خانے پُر کریں۔',
      'Tamam zaroori khane pur karein.',
      'सभी आवश्यक फ़ील्ड भरें।',
      'يرجى ملء جميع الحقول المطلوبة.'
    );
  }
  if (lower.includes('iban copied')) {
    return pick(
      'IBAN کاپی ہو گیا ✓',
      'IBAN Copy Ho Gaya ✓',
      'IBAN कॉपी हो गया ✓',
      'تم نسخ رقم IBAN ✓'
    );
  }
  if (lower.includes('coupon copied')) {
    return pick(
      'کوپن کوڈ کاپی ہو گیا ✓',
      'Coupon Code Copy Ho Gaya ✓',
      'कूपन कोड कॉपी हो गया ✓',
      'تم نسخ رمز القسيمة ✓'
    );
  }
  if (lower.includes('booking cancelled') || lower.includes('order cancelled')) {
    return pick(
      'بکنگ منسوخ کر دی گئی۔',
      'Booking cancel kar di gayi hai.',
      'बुकिंग रद्द कर दी गई है।',
      'تم إلغاء الحجز.'
    );
  }
  if (lower.includes('order rejected')) {
    return pick(
      'آرڈر مسترد کر دیا گیا۔',
      'Order reject kar diya gaya.',
      'ऑर्डर अस्वीकार किया गया।',
      'تم رفض الطلب.'
    );
  }
  if (lower.includes('withdraw request sent')) {
    return pick(
      'رقم نکالنے کی درخواست بھیج دی گئی ✓',
      'Withdraw ki darkhwast bhej di gayi ✓',
      'निकासी अनुरोध भेज दिया गया ✓',
      'تم إرسال طلب السحب ✓'
    );
  }
  if (lower.includes('account updated')) {
    return pick('اکاؤنٹ اپ ڈیٹ ہو گیا ✓', 'Account update ho gaya ✓', 'खाता अपडेट हो गया ✓', 'تم تحديث الحساب ✓');
  }
  if (lower.includes('account added')) {
    return pick('اکاؤنٹ شامل ہو گیا ✓', 'Account shamil ho gaya ✓', 'खाता जोड़ा गया ✓', 'تمت إضافة الحساب ✓');
  }
  if (lower.includes('account deleted')) {
    return pick('اکاؤنٹ حذف کر دیا گیا', 'Account delete kar diya gaya', 'खाता हटाया गया', 'تم حذف الحساب');
  }
  if (lower.includes('default updated')) {
    return pick('ڈیفالٹ اکاؤنٹ اپ ڈیٹ ہو گیا ✓', 'Default account update ho gaya ✓', 'डिफ़ॉल्ट खाता अपडेट हो गया ✓', 'تم تحديث الحساب الافتراضي ✓');
  }
  if (lower.includes('minimum 10 aed') || lower.includes('minimum bonus withdraw')) {
    return pick(
      'کم از کم بونس نکالنے کی حد 10 AED ہے۔',
      'Kam az kam bonus withdraw limit 10 AED hai.',
      'न्यूनतम बोनस निकासी सीमा 10 AED है।',
      'الحد الأدنى لسحب المكافأة هو 10 درهم.'
    );
  }
  if (lower.includes('could not read') || lower.includes('upload error')) {
    return pick(
      'منتخب کردہ تصویر پڑھی نہیں جا سکی۔',
      'Muntakhab ki gayi tasveer padhi nahi ja saki.',
      'चयनित छवि पढ़ी नहीं जा सकी।',
      'تعذر قراءة الصورة المحددة.'
    );
  }
  if (lower.includes('payment proof submitted') || lower.includes('payment submitted')) {
    return getAppTranslations(lang).paymentSubmittedSuccess;
  }

  return translateUiText(raw, lang);
}

