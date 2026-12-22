import type { LanguageCode } from '../types';
import { SUB_APP_EXACT_PHRASES } from './subAppPhraseDictionary';

type PhraseMap = Partial<Record<LanguageCode, string>>;

/**
 * Comprehensive 15-language dictionary for UI labels, buttons, headings,
 * navigation tabs, badges, partner/rider dashboards, 48h settlement warnings,
 * booking statuses, wallets, invoices, and modals.
 */
const EXACT_PHRASES: Record<string, PhraseMap> = {
  'Service': {
    ar: 'الخدمات', ur: 'سروسز', ur_roman: 'Services', hi: 'सेवा', bn: 'সেবা', tl: 'Serbisyo',
    ml: 'സേവനം', ta: 'சேவை', fa: 'خدمات', tr: 'Hizmet', fr: 'Services', es: 'Servicios', ru: 'Сервисы', zh: '服务',
  },
  'Services': {
    ar: 'الخدمات', ur: 'سروسز', ur_roman: 'Services', hi: 'सेवाएं', bn: 'সেবাসমূহ', tl: 'Mga Serbisyo',
    ml: 'സേവനങ്ങൾ', ta: 'சேவைகள்', fa: 'خدمات', tr: 'Hizmetler', fr: 'Services', es: 'Servicios', ru: 'Сервисы', zh: '服务',
  },
  'SERVICE': {
    ar: 'خدمة', ur: 'سروس', ur_roman: 'SERVICE', hi: 'सेवा', bn: 'সেবা', tl: 'SERBISYO',
    ml: 'സേവനം', ta: 'சேவை', fa: 'خدمات', tr: 'HİZMET', fr: 'SERVICE', es: 'SERVICIO', ru: 'СЕРВИС', zh: '服务',
  },
  'Home': {
    ar: 'الرئيسية', ur: 'ہوم', ur_roman: 'Home', hi: 'होम', bn: 'হোম', tl: 'Home',
    ml: 'ഹോം', ta: 'முகப்பு', fa: 'خانه', tr: 'Ana Sayfa', fr: 'Accueil', es: 'Inicio', ru: 'Главная', zh: '首页',
  },
  'Orders': {
    ar: 'الطلبات', ur: 'آرڈرز', ur_roman: 'Orders', hi: 'ऑर्डर', bn: 'অর্ডার', tl: 'Mga Order',
    ml: 'ഓർഡറുകൾ', ta: 'ஆர்டர்கள்', fa: 'سفارش‌ها', tr: 'Siparişler', fr: 'Commandes', es: 'Pedidos', ru: 'Заказы', zh: '订单',
  },
  'My Orders': {
    ar: 'طلباتي', ur: 'میرے آرڈرز', ur_roman: 'Mere Orders', hi: 'मेरे ऑर्डर', bn: 'আমার অর্ডার', tl: 'Mga Order Ko',
    ml: 'എന്റെ ഓർഡറുകൾ', ta: 'என் ஆர்டர்கள்', fa: 'سفارش‌های من', tr: 'Siparişlerim', fr: 'Mes commandes', es: 'Mis pedidos', ru: 'Мои заказы', zh: '我的订单',
  },
  'Chat': {
    ar: 'المحادثة', ur: 'چیٹ', ur_roman: 'Chat', hi: 'चैट', bn: 'চ্যাট', tl: 'Chat',
    ml: 'ചാറ്റ്', ta: 'அரட்டை', fa: 'چت', tr: 'Sohbet', fr: 'Chat', es: 'Chat', ru: 'Чат', zh: '聊天',
  },
  'Wallet': {
    ar: 'المحفظة', ur: 'والٹ', ur_roman: 'Wallet', hi: 'वॉलेट', bn: 'ওয়ালেট', tl: 'Wallet',
    ml: 'വാലറ്റ്', ta: 'வாலட்', fa: 'کیف پول', tr: 'Cüzdan', fr: 'Portefeuille', es: 'Billetera', ru: 'Кошелёк', zh: '钱包',
  },
  'Profile': {
    ar: 'الملف الشخصي', ur: 'پروفائل', ur_roman: 'Profile', hi: 'प्रोफ़ाइल', bn: 'প্রোফাইল', tl: 'Profile',
    ml: 'പ്രൊഫൈൽ', ta: 'சுயவிவரம்', fa: 'پروفایل', tr: 'Profil', fr: 'Profil', es: 'Perfil', ru: 'Профиль', zh: '个人资料',
  },
  'Available Partners': {
    ar: 'الشركاء المتاحون', ur: 'دستیاب پارٹنرز', ur_roman: 'Dastiyab Partners', hi: 'उपलब्ध पार्टनर', bn: 'উপলব্ধ পার্টনার', tl: 'Mga Available na Partner',
    ml: 'ലഭ്യമായ പാർട്ണർമാർ', ta: 'கிடைக்கும் பார்ட்னர்கள்', fa: 'همکاران در دسترس', tr: 'Müsait İş Ortakları', fr: 'Partenaires disponibles', es: 'Socios disponibles', ru: 'Доступные партнёры', zh: '在线合作伙伴',
  },
  'Live Google Map': {
    ar: 'خريطة جوجل المباشرة', ur: 'لائیو گوگل میپ', ur_roman: 'Live Google Map', hi: 'लाइव गूगल मैप', bn: 'লাইভ গুগল ম্যাপ', tl: 'Live Google Map',
    ml: 'ലൈവ് ഗൂഗിൾ മാപ്പ്', ta: 'நேரடி கூகுள் வரைபடம்', fa: 'نقشه زنده گوگل', tr: 'Canlı Google Harita', fr: 'Google Map en direct', es: 'Mapa en vivo de Google', ru: 'Онлайн-карта Google', zh: '实时 Google 地图',
  },
  'Hide Live Google Map': {
    ar: 'إخفاء الخريطة المباشرة', ur: 'لائیو میپ چھپائیں', ur_roman: 'Live Map Chhupayein', hi: 'लाइव मैप छिपाएं', bn: 'লাইভ ম্যাপ লুকান', tl: 'Itago ang Live Map',
    ml: 'ലൈവ് മാപ്പ് മറയ്ക്കുക', ta: 'நேரடி வரைபடத்தை மறை', fa: 'پنهان کردن نقشه زنده', tr: 'Canlı Haritayı Gizle', fr: 'Masquer la carte', es: 'Ocultar mapa en vivo', ru: 'Скрыть карту', zh: '隐藏实时地图',
  },
  'Live': {
    ar: 'مباشر', ur: 'لائیو', ur_roman: 'Live', hi: 'लाइव', bn: 'লাইভ', tl: 'Live',
    ml: 'ലൈവ്', ta: 'நேரடி', fa: 'زنده', tr: 'Canlı', fr: 'En direct', es: 'En vivo', ru: 'Онлайн', zh: '实时',
  },
  'Online': {
    ar: 'متصل', ur: 'آن لائن', ur_roman: 'Online', hi: 'ऑनलाइन', bn: 'অনলাইন', tl: 'Online',
    ml: 'ഓൺലൈൻ', ta: 'ஆன்லைன்', fa: 'آنلاین', tr: 'Çevrimiçi', fr: 'En ligne', es: 'En línea', ru: 'В сети', zh: '在线',
  },
  'Offline': {
    ar: 'غير متصل', ur: 'آف لائن', ur_roman: 'Offline', hi: 'ऑफ़लाइन', bn: 'অফলাইন', tl: 'Offline',
    ml: 'ഓഫ്‌ലൈൻ', ta: 'ஆஃப்லைன்', fa: 'آفلاین', tr: 'Çevrimdışı', fr: 'Hors ligne', es: 'Sin conexión', ru: 'Не в сети', zh: '离线',
  },
  'Loading service...': {
    ar: 'جاري تحميل الخدمة...', ur: 'سروس لوڈ ہو رہی ہے...', ur_roman: 'Service load ho rahi hai...', hi: 'सेवा लोड हो रही है...', bn: 'সেবা লোড হচ্ছে...', tl: 'Nilo-load ang serbisyo...',
    ml: 'സേവനം ലോഡ് ചെയ്യുന്നു...', ta: 'சேவை ஏற்றப்படுகிறது...', fa: 'در حال بارگذاری سرویس...', tr: 'Hizmet yükleniyor...', fr: 'Chargement du service...', es: 'Cargando servicio...', ru: 'Загрузка сервиса...', zh: '正在加载服务...',
  },
  'Search food, mart items, spa, services...': {
    ar: 'ابحث عن الطعام، المارت، السبا، الخدمات...', ur: 'کھانا، مارٹ اشیاء، سپا، سروسز تلاش کریں...', ur_roman: 'Khana, mart items, spa, services search karein...', hi: 'खाना, मार्ट सामान, स्पा, सेवाएं खोजें...', bn: 'খাবার, মার্ট পণ্য, স্পা, সেবা খুঁজুন...', tl: 'Maghanap ng pagkain, mart, spa, serbisyo...',
    ml: 'ഭക്ഷണം, മാർട്ട്, സ്പാ, സേവനങ്ങൾ തിരയുക...', ta: 'உணவு, மார்ட் பொருட்கள், ஸ்பா, சேவைகளைத் தேடுங்கள்...', fa: 'جستجوی غذا، مارت، اسپا، خدمات...', tr: 'Yemek, market ürünleri, spa, hizmet ara...', fr: 'Rechercher repas, articles, spa, services...', es: 'Buscar comida, tienda, spa, servicios...', ru: 'Поиск еды, товаров, спа, услуг...', zh: '搜索美食、商品、水疗、服务...',
  },
  'Profile & Referral QR': {
    ar: 'الملف الشخصي ورمز الإحالة', ur: 'پروفائل اور ریفرل QR', ur_roman: 'Profile aur Referral QR', hi: 'प्रोफ़ाइल और रेफरल QR', bn: 'প্রোফাইল ও রেফারেল QR', tl: 'Profile at Referral QR',
    ml: 'പ്രൊഫൈലും റഫറൽ QR ഉം', ta: 'சுயவிவரம் & பரிந்துரை QR', fa: 'پروفایل و کد معرف QR', tr: 'Profil & Davet QR', fr: 'Profil & QR de parrainage', es: 'Perfil y QR de referidos', ru: 'Профиль и реферальный QR', zh: '个人资料与推荐二维码',
  },
  'Partner Studio': {
    ar: 'استوديو الشريك', ur: 'پارٹنر اسٹوڈیو', ur_roman: 'Partner Studio', hi: 'पार्टनर स्टूडियो', bn: 'পার্টনার স্টুডিও', tl: 'Partner Studio',
    ml: 'പാർട്ണർ സ്റ്റുഡിയോ', ta: 'பார்ட்னர் ஸ்டுடியோ', fa: 'استودیو همکار', tr: 'İş Ortağı Stüdyosu', fr: 'Studio Partenaire', es: 'Estudio de Socio', ru: 'Кабинет партнёра', zh: '合作伙伴中心',
  },
  'Partner Wallet': {
    ar: 'محفظة الشريك', ur: 'پارٹنر والٹ', ur_roman: 'Partner Wallet', hi: 'पार्टनर वॉलेट', bn: 'পার্টনার ওয়ালেট', tl: 'Partner Wallet',
    ml: 'പാർട്ണർ വാലറ്റ്', ta: 'பார்ட்னர் வாலட்', fa: 'کیف پول همکار', tr: 'İş Ortağı Cüzdanı', fr: 'Portefeuille Partenaire', es: 'Billetera de Socio', ru: 'Кошелёк партнёра', zh: '合作伙伴钱包',
  },
  'Help Center': {
    ar: 'مركز المساعدة', ur: 'ہیلپ سینٹر', ur_roman: 'Help Center', hi: 'सहायता केंद्र', bn: 'সহায়তা কেন্দ্র', tl: 'Help Center',
    ml: 'ഹെൽപ്പ് സെന്റർ', ta: 'உதவி மையம்', fa: 'مرکز راهنما', tr: 'Yardım Merkezi', fr: 'Centre d’aide', es: 'Centro de ayuda', ru: 'Центр помощи', zh: '帮助中心',
  },
  'Back': {
    ar: 'رجوع', ur: 'واپس', ur_roman: 'Wapas', hi: 'वापस', bn: 'পেছনে', tl: 'Bumalik',
    ml: 'തിരികെ', ta: 'பின்செல்', fa: 'بازگشت', tr: 'Geri', fr: 'Retour', es: 'Atrás', ru: 'Назад', zh: '返回',
  },
  'Back to Home': {
    ar: 'العودة للرئيسية', ur: 'ہوم پر واپس جائیں', ur_roman: 'Home Par Wapas Jayein', hi: 'होम पर वापस जाएं', bn: 'হোমে ফিরুন', tl: 'Bumalik sa Home',
    ml: 'ഹോമിലേക്ക് മടങ്ങുക', ta: 'முகப்புக்குத் திரும்பு', fa: 'بازگشت به خانه', tr: 'Ana Sayfaya Dön', fr: 'Retour à l’accueil', es: 'Volver al inicio', ru: 'На главную', zh: '返回首页',
  },
  'Back to Menu': {
    ar: 'العودة للقائمة', ur: 'مینو پر واپس', ur_roman: 'Menu Par Wapas', hi: 'मेनू पर वापस', bn: 'মেনুতে ফিরুন', tl: 'Bumalik sa Menu',
    ml: 'മെനുവിലേക്ക് മടങ്ങുക', ta: 'மெனுவுக்குத் திரும்பு', fa: 'بازگشت به منو', tr: 'Menüye Dön', fr: 'Retour au menu', es: 'Volver al menú', ru: 'Назад в меню', zh: '返回菜单',
  },
  'Back to Smart Choice Cards': {
    ar: 'العودة إلى بطاقات سمارت تشويس', ur: 'سمارٹ چوائس کارڈز پر واپس', ur_roman: 'Smart Choice Cards Par Wapas', hi: 'स्मार्ट चॉइस कार्ड्स पर वापस', bn: 'স্মার্ট চয়েস কার্ডে ফিরুন', tl: 'Bumalik sa Smart Choice Cards',
    ml: 'സ്മാർട്ട് ചോയ്സ് കാർഡുകളിലേക്ക് മടങ്ങുക', ta: 'ஸ்மார்ட் சாய்ஸ் கார்டுகளுக்குத் திரும்பு', fa: 'بازگشت به کارت‌های اسمارت چویس', tr: 'Smart Choice Kartlarına Dön', fr: 'Retour aux cartes Smart Choice', es: 'Volver a tarjetas Smart Choice', ru: 'Назад к карточкам', zh: '返回服务卡片页',
  },
  'Back to All Services': {
    ar: 'العودة لكل الخدمات', ur: 'تمام سروسز پر واپس', ur_roman: 'Tamam Services Par Wapas', hi: 'सभी सेवाओं पर वापस', bn: 'সব সেবায় ফিরুন', tl: 'Bumalik sa Lahat ng Serbisyo',
    ml: 'എല്ലാ സേവനങ്ങളിലേക്കും മടങ്ങുക', ta: 'அனைத்து சேவைகளுக்கும் திரும்பு', fa: 'بازگشت به همه خدمات', tr: 'Tüm Hizmetlere Dön', fr: 'Retour à tous les services', es: 'Volver a todos los servicios', ru: 'Ко всем сервисам', zh: '返回所有服务',
  },
  'Customer Booking': {
    ar: 'حجز العميل', ur: 'کسٹمر بکنگ', ur_roman: 'Customer Booking', hi: 'ग्राहक बुकिंग', bn: 'গ্রাহক বুকিং', tl: 'Booking ng Customer',
    ml: 'കസ്റ്റമർ ബുക്കിംഗ്', ta: 'வாடிக்கையாளர் முன்பதிவு', fa: 'رزرو مشتری', tr: 'Müşteri Rezervasyonu', fr: 'Réservation Client', es: 'Reserva de Cliente', ru: 'Бронирование клиента', zh: '客户预订',
  },
  'Book Bike, Car, Pickup or Recovery': {
    ar: 'احجز دراجة، سيارة، بيك أب أو سطحة', ur: 'بائیک، کار، پک اپ یا ریکوری بک کریں', ur_roman: 'Bike, Car, Pickup ya Recovery book karein', hi: 'बाइक, कार, पिकअप या रिकवरी बुक करें', bn: 'বাইক, কার, পিকআপ বা রিকভারি বুক করুন', tl: 'Mag-book ng Bike, Car, Pickup o Recovery',
    ml: 'ബൈക്ക്, കാർ, പിക്കപ്പ് അല്ലെങ്കിൽ റിക്കവറി ബുക്ക് ചെയ്യുക', ta: 'பைக், கார், பிக்கப் அல்லது ரெக்கவரி முன்பதிவு செய்யுங்கள்', fa: 'رزرو موتور، خودرو، وانت یا یدک‌کش', tr: 'Motor, Araç, Kamyonet veya Çekici Çağır', fr: 'Réserver Moto, Voiture, Pickup ou Dépannage', es: 'Reserva Moto, Auto, Pickup o Grúa', ru: 'Заказ мото, авто, пикапа или эвакуатора', zh: '预订摩托、轿车、货车或救援车',
  },
  'Accept Orders, Earnings & GPS Radar': {
    ar: 'قبول الطلبات، الأرباح ورادار GPS', ur: 'آرڈرز قبول کریں، کمائی اور GPS ریڈار', ur_roman: 'Orders qabool karein, kamai aur GPS radar', hi: 'ऑर्डर स्वीकार करें, कमाई और GPS रडार', bn: 'অর্ডার গ্রহণ, আয় ও GPS রাডার', tl: 'Tanggapin ang Order, Kita at GPS Radar',
    ml: 'ഓർഡറുകൾ സ്വീകരിക്കുക, വരുമാനം & GPS റഡാർ', ta: 'ஆர்டர்களை ஏற்கவும், வருமானம் & GPS ரேடார்', fa: 'پذیرش سفارش، درآمد و رادار GPS', tr: 'Sipariş Onayla, Kazanç & GPS Radarı', fr: 'Accepter commandes, Gains & Radar GPS', es: 'Aceptar pedidos, Ganancias y Radar GPS', ru: 'Заказы, заработок и GPS-радар', zh: '接单、收益与 GPS 雷达',
  },
  'Super Admin Portal': {
    ar: 'بوابة المشرف العام', ur: 'سپر ایڈمن پورٹل', ur_roman: 'Super Admin Portal', hi: 'सुपर एडमिन पोर्टल', bn: 'সুপার অ্যাডমিন পোর্টাল', tl: 'Super Admin Portal',
    ml: 'സൂപ്പർ അഡ്മിൻ പോർട്ടൽ', ta: 'சூப்பர் நிர்வாக போர்டல்', fa: 'پورتال ادمین کل', tr: 'Süper Admin Portalı', fr: 'Portail Super Admin', es: 'Portal Super Admin', ru: 'Портал Супер-Админа', zh: '超级管理员后台',
  },
  'Company Manager Portal': {
    ar: 'بوابة مدير الشركة', ur: 'کمپنی مینیجر پورٹل', ur_roman: 'Company Manager Portal', hi: 'कंपनी मैनेजर पोर्टल', bn: 'কোম্পানি ম্যানেজার পোর্টাল', tl: 'Company Manager Portal',
    ml: 'കമ്പനി മാനേജർ പോർട്ടൽ', ta: 'நிறுவன மேலாளர் போர்டல்', fa: 'پورتال مدیر شرکت', tr: 'Şirket Yönetici Portalı', fr: 'Portail Manager', es: 'Portal de Gerente', ru: 'Портал менеджера', zh: '公司经理后台',
  },
  'Portals & Modes': {
    ar: 'البوابات والأوضاع', ur: 'پورٹلز اور موڈز', ur_roman: 'Portals aur Modes', hi: 'पोर्टल और मोड', bn: 'পোর্টাল ও মোড', tl: 'Mga Portal at Mode',
    ml: 'പോർട്ടലുകളും മോഡുകളും', ta: 'போர்டல்கள் & முறைகள்', fa: 'پورتال‌ها و حالت‌ها', tr: 'Portallar & Modlar', fr: 'Portails & Modes', es: 'Portales y Modos', ru: 'Порталы и режимы', zh: '入口与模式',
  },
  'Navigation': {
    ar: 'التنقل', ur: 'نیویگیشن', ur_roman: 'Navigation', hi: 'नेविगेशन', bn: 'নেভিগেশন', tl: 'Nabigasyon',
    ml: 'നാവിഗേഷൻ', ta: 'வழிசெலுத்தல்', fa: 'ناوبری', tr: 'Gezinme', fr: 'Navigation', es: 'Navegación', ru: 'Навигация', zh: '导航',
  },
  'Install Phone App': {
    ar: 'تثبيت تطبيق الهاتف', ur: 'فون ایپ انسٹال کریں', ur_roman: 'Phone App Install Karein', hi: 'फ़ोन ऐप इंस्टॉल करें', bn: 'ফোন অ্যাপ ইনস্টল করুন', tl: 'I-install ang Phone App',
    ml: 'ഫോൺ ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക', ta: 'போன் ஆப்பை நிறுவுக', fa: 'نصب اپلیکیشن موبایل', tr: 'Telefon Uygulamasını Yükle', fr: 'Installer l’application', es: 'Instalar App móvil', ru: 'Установить приложение', zh: '安装手机应用',
  },
  'Open standalone without Chrome bar': {
    ar: 'افتح كتطبيق مستقل بدون شريط المتصفح', ur: 'بغیر کروم بار کے الگ ایپ کھولیں', ur_roman: 'Chrome bar ke baghair app kholen', hi: 'बिना क्रोम बार के अलग ऐप खोलें', bn: 'ক্রোম বার ছাড়া আলাদা অ্যাপ খুলুন', tl: 'Buksan bilang hiwalay na app',
    ml: 'ക്രോം ബാർ ഇല്ലാതെ ആപ്പായി തുറക്കുക', ta: 'குரோம் பார் இல்லாமல் ஆப்பாக திறக்கவும்', fa: 'باز کردن مستقیم بدون نوار مرورگر', tr: 'Tarayıcı çubuğu olmadan bağımsız aç', fr: 'Ouvrir en application autonome', es: 'Abrir como aplicación independiente', ru: 'Открыть как отдельное приложение', zh: '独立打开（无浏览器栏）',
  },
  '24/7 Dispatch Support': {
    ar: 'دعم الإرسال على مدار 24/7', ur: '24/7 ڈسپیچ سپورٹ', ur_roman: '24/7 Dispatch Support', hi: '24/7 डिस्पैच सहायता', bn: '২৪/৭ ডিসপ্যাচ সহায়তা', tl: '24/7 Dispatch Support',
    ml: '24/7 ഡിസ്പാച്ച് സപ്പോർട്ട്', ta: '24/7 டிஸ்பாட்ச் உதவி', fa: 'پشتیبانی ۲۴/۷ ارسال', tr: '7/24 Sevkiyat Desteği', fr: 'Support Dispatch 24/7', es: 'Soporte 24/7', ru: 'Круглосуточная поддержка 24/7', zh: '24/7 全天候调度支持',
  },
  'Copy': {
    ar: 'نسخ', ur: 'کاپی', ur_roman: 'Copy', hi: 'कॉपी', bn: 'কপি', tl: 'Kopyahin',
    ml: 'പകർത്തുക', ta: 'நகலெடு', fa: 'کپی', tr: 'Kopyala', fr: 'Copier', es: 'Copiar', ru: 'Копировать', zh: '复制',
  },
  'Copied!': {
    ar: 'تم النسخ!', ur: 'کاپی ہو گیا!', ur_roman: 'Copy Ho Gaya!', hi: 'कॉपी हो गया!', bn: 'কপি হয়েছে!', tl: 'Nakopya!',
    ml: 'പകർത്തി!', ta: 'நகலெடுக்கப்பட்டது!', fa: 'کپی شد!', tr: 'Kopyalandı!', fr: 'Copié !', es: '¡Copiado!', ru: 'Скопировано!', zh: '已复制！',
  },
  'Copied ✓': {
    ar: 'تم النسخ ✓', ur: 'کاپی ہو گیا ✓', ur_roman: 'Copy Ho Gaya ✓', hi: 'कॉपी हो गया ✓', bn: 'কপি হয়েছে ✓', tl: 'Nakopya ✓',
    ml: 'പകർത്തി ✓', ta: 'நகலெடுக்கப்பட்டது ✓', fa: 'کپی شد ✓', tr: 'Kopyalandı ✓', fr: 'Copié ✓', es: 'Copiado ✓', ru: 'Скопировано ✓', zh: '已复制 ✓',
  },
  'Sign Out': {
    ar: 'تسجيل الخروج', ur: 'سائن آؤٹ', ur_roman: 'Sign Out', hi: 'साइन आउट', bn: 'সাইন আউট', tl: 'Mag-sign Out',
    ml: 'സൈൻ ഔട്ട്', ta: 'வெளியேறு', fa: 'خروج', tr: 'Çıkış Yap', fr: 'Déconnexion', es: 'Cerrar sesión', ru: 'Выйти', zh: '退出登录',
  },
  'Logout': {
    ar: 'تسجيل الخروج', ur: 'لاگ آؤٹ', ur_roman: 'Logout', hi: 'लॉग आउट', bn: 'লগআউট', tl: 'Mag-logout',
    ml: 'ലോഗൗട്ട്', ta: 'வெளியேறு', fa: 'خروج', tr: 'Çıkış Yap', fr: 'Déconnexion', es: 'Cerrar sesión', ru: 'Выйти', zh: '退出',
  },
  // Partner 48h Settlement Warning strings
  'ACCOUNT BLOCKED BY COMPANY': {
    ar: 'الحساب محظور من قبل الشركة', ur: 'کمپنی کی طرف سے اکاؤنٹ بلاک ہے', ur_roman: 'Company Ne Account Block Kar Diya Hai', hi: 'कंपनी द्वारा खाता ब्लॉक किया गया', bn: 'কোম্পানি অ্যাকাউন্ট ব্লক করেছে', tl: 'NA-BLOCK NG KUMPANYA ANG ACCOUNT',
    ml: 'കമ്പനി അക്കൗണ്ട് ബ്ലോക്ക് ചെയ്തു', ta: 'நிறுவனத்தால் கணக்கு முடக்கப்பட்டது', fa: 'حساب توسط شرکت مسدود شد', tr: 'HESAP ŞİRKET TARAFINDAN ENGELLENDİ', fr: 'COMPTE BLOQUÉ PAR LA SOCIÉTÉ', es: 'CUENTA BLOQUEADA POR LA EMPRESA', ru: 'АККАУНТ ЗАБЛОКИРОВАН КОМПАНИЕЙ', zh: '账号已被公司封禁',
  },
  'ACCOUNT DISABLED / SUSPENDED': {
    ar: 'الحساب معطل / موقوف', ur: 'اکاؤنٹ معطل / غیر فعال ہے', ur_roman: 'Account Disable / Suspend Kar Diya Gaya Hai', hi: 'खाता निष्क्रिय / निलंबित किया गया', bn: 'অ্যাকাউন্ট নিষ্ক্রিয় / স্থগিত', tl: 'NAKA-DISABLE / SUSPENDIDO ANG ACCOUNT',
    ml: 'അക്കൗണ്ട് പ്രവർത്തനരഹിതമാക്കി / സസ്‌പെൻഡ് ചെയ്തു', ta: 'கணக்கு முடக்கப்பட்டது / இடைநிறுத்தப்பட்டது', fa: 'حساب غیرفعال / معلق شد', tr: 'HESAP DEVRE DIŞI / ASKIYA ALINDI', fr: 'COMPTE DÉSACTIVÉ / SUSPENDU', es: 'CUENTA DESACTIVADA / SUSPENDIDA', ru: 'АККАУНТ ОТКЛЮЧЁН / ПРИОСТАНОВЛЕН', zh: '账号已被停用 / 暂停',
  },
  'Pay & Upload Receipt': {
    ar: 'ادفع وارفع الإيصال', ur: 'ادائیگی کریں اور رسید اپ لوڈ کریں', ur_roman: 'Pay Karein aur Receipt Upload Karein', hi: 'भुगतान करें और रसीद अपलोड करें', bn: 'পেমেন্ট করুন ও রসিদ আপলোড করুন', tl: 'Magbayad at I-upload ang Resibo',
    ml: 'പണമടച്ച് രസീത് അപ്‌ലോഡ് ചെയ്യുക', ta: 'பணம் செலுத்தி ரசீதைப் பதிவேற்றுக', fa: 'پرداخت و آپلود رسید', tr: 'Öde ve Makbuz Yükle', fr: 'Payer & Télécharger le reçu', es: 'Pagar y subir recibo', ru: 'Оплатить и загрузить чек', zh: '付款并上传凭证',
  },
  'Pay Company & Upload Receipt': {
    ar: 'ادفع للشركة وارفع الإيصال', ur: 'کمپنی کو ادائیگی کریں اور رسید بھیجیں', ur_roman: 'Company Ko Pay Karein aur Receipt Upload Karein', hi: 'कंपनी को भुगतान करें और रसीद अपलोड करें', bn: 'কোম্পানিকে পেমেন্ট করুন ও রসিদ দিন', tl: 'Magbayad sa Kumpanya at I-upload ang Resibo',
    ml: 'കമ്പനിക്ക് പണമടച്ച് രസീത് അപ്‌ലോഡ് ചെയ്യുക', ta: 'நிறுவனத்திற்கு செலுத்தி ரசீதைப் பதிவேற்றுக', fa: 'پرداخت به شرکت و آپلود رسید', tr: 'Şirkete Öde ve Makbuz Yükle', fr: 'Payer la société & Envoyer le reçu', es: 'Pagar a la empresa y subir recibo', ru: 'Оплатить компании и загрузить чек', zh: '向公司付款并上传凭证',
  },
  'Company Bank': {
    ar: 'بنك الشركة', ur: 'کمپنی بینک', ur_roman: 'Company Bank', hi: 'कंपनी बैंक', bn: 'কোম্পানি ব্যাংক', tl: 'Banko ng Kumpanya',
    ml: 'കമ്പനി ബാങ്ക്', ta: 'நிறுவன வங்கி', fa: 'بانک شرکت', tr: 'Şirket Bankası', fr: 'Banque de la société', es: 'Banco de la empresa', ru: 'Банк компании', zh: '公司银行',
  },
  'Copy Account': {
    ar: 'نسخ الحساب', ur: 'اکاؤنٹ کاپی کریں', ur_roman: 'Account Copy Karein', hi: 'खाता कॉपी करें', bn: 'অ্যাকাউন্ট কপি করুন', tl: 'Kopyahin ang Account',
    ml: 'അക്കൗണ്ട് പകർത്തുക', ta: 'கணக்கை நகலெடு', fa: 'کپی حساب', tr: 'Hesabı Kopyala', fr: 'Copier le compte', es: 'Copiar cuenta', ru: 'Копировать счёт', zh: '复制账号',
  },
  'Deposit & Upload Proof': {
    ar: 'إيداع ورفع الإثبات', ur: 'جمع کروائیں اور ثبوت اپ لوڈ کریں', ur_roman: 'Jama Karein aur Receipt Upload Karein', hi: 'जमा करें और प्रमाण अपलोड करें', bn: 'জমা দিন ও প্রমাণ আপলোড করুন', tl: 'Magdeposito at I-upload ang Katibayan',
    ml: 'നിക്ഷേപിച്ച് തെളിവ് അപ്‌ലോഡ് ചെയ്യുക', ta: 'டெபாசிட் செய்து ஆதாரம் பதிவேற்றுக', fa: 'واریز و آپلود رسید', tr: 'Yatır ve Kanıt Yükle', fr: 'Déposer & Envoyer preuve', es: 'Depositar y subir comprobante', ru: 'Внести и загрузить чек', zh: '存款并上传凭证',
  },
  'Total Pending Company Payment': {
    ar: 'إجمالي مستحقات الشركة المعلقة', ur: 'کمپنی کی کل واجب الادا رقم', ur_roman: 'Company Ki Kul Baqi Payment', hi: 'कंपनी का कुल बकाया भुगतान', bn: 'কোম্পানির মোট বকেয়া পেমেন্ট', tl: 'Kabuuang Nakabinbing Bayad sa Kumpanya',
    ml: 'കമ്പനിക്ക് നൽകാനുള്ള ആകെ തുക', ta: 'நிறுவனத்திற்கு செலுத்த வேண்டிய மொத்த தொகை', fa: 'مجموع بدهی معوقه به شرکت', tr: 'Toplam Bekleyen Şirket Ödemesi', fr: 'Total dû à la société', es: 'Total pendiente a la empresa', ru: 'Всего к оплате компании', zh: '待向公司结算总额',
  },
  '48h EXCEEDED': {
    ar: 'تجاوز 48 ساعة', ur: '48 گھنٹے گزر گئے', ur_roman: '48 Ghantay Guzar Gaye', hi: '48 घंटे से अधिक', bn: '৪৮ ঘণ্টা অতিক্রান্ত', tl: 'LUMAGPAS SA 48h',
    ml: '48 മണിക്കൂർ കഴിഞ്ഞു', ta: '48 மணி நேரம் கடந்தது', fa: 'بیش از ۴۸ ساعت', tr: '48 SAAT AŞILDI', fr: '48H DÉPASSÉES', es: 'MÁS DE 48H', ru: 'ПРОСРОЧЕНО >48Ч', zh: '已超过 48 小时',
  },
  'Upload Payment Receipt Screenshot': {
    ar: 'رفع صورة إيصال الدفع', ur: 'ادائیگی کی رسید کا اسکرین شاٹ اپ لوڈ کریں', ur_roman: 'Payment Receipt Screenshot Upload Karein', hi: 'भुगतान रसीद का स्क्रीनशॉट अपलोड करें', bn: 'পেমেন্ট রসিদের স্ক্রিনশট আপলোড করুন', tl: 'I-upload ang Screenshot ng Resibo',
    ml: 'പേയ്‌മെന്റ് രസീത് സ്‌ക്രീൻഷോട്ട് അപ്‌ലോഡ് ചെയ്യുക', ta: 'கட்டண ரசீது ஸ்கிரீன்ஷாட்டைப் பதிவேற்றுக', fa: 'آپلود تصویر رسید پرداخت', tr: 'Ödeme Makbuzu Ekran Görüntüsü Yükle', fr: 'Télécharger le reçu de paiement', es: 'Subir captura del recibo de pago', ru: 'Загрузить скриншот чека оплаты', zh: '上传付款凭证截图',
  },
  'Submit Company Payment Receipt': {
    ar: 'إرسال إيصال دفع الشركة', ur: 'کمپنی ادائیگی کی رسید جمع کروائیں', ur_roman: 'Company Payment Receipt Bhejein', hi: 'कंपनी भुगतान रसीद सबमिट करें', bn: 'কোম্পানি পেমেন্ট রসিদ জমা দিন', tl: 'Ipasa ang Resibo ng Bayad sa Kumpanya',
    ml: 'കമ്പനി പേയ്‌മെന്റ് രസീത് സമർപ്പിക്കുക', ta: 'நிறுவன கட்டண ரசீதை சமர்ப்பி', fa: 'ارسال رسید پرداخت به شرکت', tr: 'Şirket Ödeme Makbuzunu Gönder', fr: 'Envoyer le reçu à la société', es: 'Enviar recibo de pago a la empresa', ru: 'Отправить чек оплаты в компанию', zh: '提交公司付款凭证',
  },
  'Send Receipt to Company Admin': {
    ar: 'إرسال الإيصال لإدارة الشركة', ur: 'کمپنی ایڈمن کو رسید بھیجیں', ur_roman: 'Company Admin Ko Receipt Bhejein', hi: 'कंपनी एडमिन को रसीद भेजें', bn: 'কোম্পানি অ্যাডমিনকে রসিদ পাঠান', tl: 'Ipadala ang Resibo sa Company Admin',
    ml: 'കമ്പനി അഡ്മിന് രസീത് അയക്കുക', ta: 'நிறுவன நிர்வாகிக்கு ரசீதை அனுப்புக', fa: 'ارسال رسید به مدیر شرکت', tr: 'Makbuzu Şirket Adminine Gönder', fr: 'Envoyer le reçu à l’Admin', es: 'Enviar recibo al Admin de la empresa', ru: 'Отправить чек админу компании', zh: '发送凭证给公司管理员',
  },
  'Gallery': {
    ar: 'المعرض', ur: 'گیلری', ur_roman: 'Gallery', hi: 'गैलरी', bn: 'গ্যালারি', tl: 'Gallery',
    ml: 'ഗാലറി', ta: 'கேலரி', fa: 'گالری', tr: 'Galeri', fr: 'Galerie', es: 'Galería', ru: 'Галерея', zh: '相册',
  },
  'Camera': {
    ar: 'الكاميرا', ur: 'کیمرہ', ur_roman: 'Camera', hi: 'कैमरा', bn: 'ক্যামেরা', tl: 'Kamera',
    ml: 'ക്യാമറ', ta: 'கேமரா', fa: 'دوربین', tr: 'Kamera', fr: 'Caméra', es: 'Cámara', ru: 'Камера', zh: '相机',
  },
  'Payment Method': {
    ar: 'طريقة الدفع', ur: 'ادائیگی کا طریقہ', ur_roman: 'Payment Method', hi: 'भुगतान का तरीका', bn: 'পেমেন্ট মাধ্যম', tl: 'Paraan ng Bayad',
    ml: 'പേയ്മെന്റ് രീതി', ta: 'கட்டண முறை', fa: 'روش پرداخت', tr: 'Ödeme Yöntemi', fr: 'Mode de paiement', es: 'Método de pago', ru: 'Способ оплаты', zh: '支付方式',
  },
  'Bank Transfer': {
    ar: 'تحويل بنكي', ur: 'بینک ٹرانسفر', ur_roman: 'Bank Transfer', hi: 'बैंक ट्रांसफर', bn: 'ব্যাংক ট্রান্সফার', tl: 'Bank Transfer',
    ml: 'ബാങ്ക് ട്രാൻസ്ഫർ', ta: 'வங்கி பரிமாற்றம்', fa: 'انتقال بانکی', tr: 'Banka Havalesi', fr: 'Virement bancaire', es: 'Transferencia bancaria', ru: 'Банковский перевод', zh: '银行转账',
  },
  'Mobile Pay': {
    ar: 'دفع الجوال', ur: 'موبائل پے', ur_roman: 'Mobile Pay', hi: 'मोबाइल पे', bn: 'মোবাইল পে', tl: 'Mobile Pay',
    ml: 'മൊബൈൽ പേ', ta: 'மொபைல் பே', fa: 'پرداخت موبایلی', tr: 'Mobil Ödeme', fr: 'Paiement mobile', es: 'Pago móvil', ru: 'Мобильный платёж', zh: '移动支付',
  },
  'Cash at Office': {
    ar: 'كاش في المكتب', ur: 'دفتر میں نقد رقم', ur_roman: 'Office Mein Cash', hi: 'ऑफिस में नकद', bn: 'অফিসে নগদ', tl: 'Cash sa Opisina',
    ml: 'ഓഫീസിൽ ക്യാഷ്', ta: 'அலுவலகத்தில் ரொக்கம்', fa: 'نقدی در دفتر', tr: 'Ofiste Nakit', fr: 'Espèces au bureau', es: 'Efectivo en oficina', ru: 'Наличными в офисе', zh: '办公室现金交款',
  },
  'Open Full Bank Drawer →': {
    ar: 'فتح قائمة البنوك الكاملة ←', ur: 'مکمل بینک لسٹ کھولیں ←', ur_roman: 'Poori Bank Details Kholen →', hi: 'पूर्ण बैंक विवरण खोलें →', bn: 'সম্পূর্ণ ব্যাংক তালিকা খুলুন →', tl: 'Buksan ang Buong Bank Drawer →',
    ml: 'മുഴുവൻ ബാങ്ക് വിവരങ്ങളും തുറക്കുക →', ta: 'முழு வங்கிப் பட்டியலைத் திற →', fa: 'باز کردن لیست کامل بانک ←', tr: 'Tüm Banka Bilgilerini Aç →', fr: 'Ouvrir tous les comptes bancaires →', es: 'Abrir todos los bancos →', ru: 'Открыть все счета компании →', zh: '打开完整银行账户 →',
  },
  'Processing Image...': {
    ar: 'جاري معالجة الصورة...', ur: 'تصویر پروسیس ہو رہی ہے...', ur_roman: 'Tasveer Process Ho Rahi Hai...', hi: 'छवि प्रोसेस हो रही है...', bn: 'ছবি প্রসেস হচ্ছে...', tl: 'Pinoproseso ang Larawan...',
    ml: 'ചിത്രം പ്രോസസ്സ് ചെയ്യുന്നു...', ta: 'படம் செயலாக்கப்படுகிறது...', fa: 'در حال پردازش تصویر...', tr: 'Görsel İşleniyor...', fr: 'Traitement de l’image...', es: 'Procesando imagen...', ru: 'Обработка изображения...', zh: '正在处理图片...',
  },
  // Secondary tabs, Bookings, Orders, Rider, Partner, Admin common phrases
  'All Smart Choice Services': {
    ar: 'جميع خدمات سمارت تشويس', ur: 'سمارٹ چوائس کی تمام سروسز', ur_roman: 'Smart Choice Ki Tamam Services', hi: 'सभी स्मार्ट चॉइस सेवाएं', bn: 'সব স্মার্ট চয়েস সেবা', tl: 'Lahat ng Serbisyo ng Smart Choice',
    ml: 'എല്ലാ സ്മാർട്ട് ചോയ്സ് സേവനങ്ങളും', ta: 'அனைத்து ஸ்மார்ட் சாய்ஸ் சேவைகளும்', fa: 'تمام خدمات اسمارت چویس', tr: 'Tüm Smart Choice Hizmetleri', fr: 'Tous les services Smart Choice', es: 'Todos los servicios Smart Choice', ru: 'Все сервисы Smart Choice', zh: 'Smart Choice 全部服务',
  },
  'Select any category below to book, order, or manage partner tools.': {
    ar: 'اختر أي فئة أدناه للحجز أو الطلب أو إدارة أدوات الشريك.', ur: 'بکنگ، آرڈر یا پارٹنر ٹولز کے لیے نیچے کوئی بھی کیٹیگری منتخب کریں۔', ur_roman: 'Booking, order ya partner tools ke liye neeche koi category chunein.', hi: 'बुकिंग, ऑर्डर या पार्टनर टूल्स के लिए नीचे कोई श्रेणी चुनें।', bn: 'বুকিং, অর্ডার বা পার্টনার টুলসের জন্য নিচে একটি বিভাগ নির্বাচন করুন।', tl: 'Pumili ng kategorya sa ibaba upang mag-book o mag-order.',
    ml: 'ബുക്കിംഗിനോ ഓർഡറിനോ താഴെ ഒരു വിഭാഗം തിരഞ്ഞെടുക്കുക.', ta: 'முன்பதிவு அல்லது ஆர்டர் செய்ய கீழே ஒரு வகையைத் தேர்ந்தெடுக்கவும்.', fa: 'برای رزرو یا سفارش یکی از دسته‌های زیر را انتخاب کنید.', tr: 'Rezervasyon veya sipariş için aşağıdan bir kategori seçin.', fr: 'Sélectionnez une catégorie ci-dessous pour réserver ou commander.', es: 'Selecciona una categoría abajo para reservar o pedir.', ru: 'Выберите категорию ниже для заказа или управления.', zh: '选择下方类别进行预订、下单或管理。',
  },
  'No Orders Placed Yet': {
    ar: 'لا توجد طلبات حتى الآن', ur: 'ابھی تک کوئی آرڈر نہیں دیا گیا', ur_roman: 'Abhi Tak Koi Order Nahi Diya Gaya', hi: 'अभी तक कोई ऑर्डर नहीं दिया गया', bn: 'এখনো কোনো অর্ডার দেওয়া হয়নি', tl: 'Wala Pang Nailagay na Order',
    ml: 'ഇതുവരെ ഓർഡറുകളൊന്നുമില്ല', ta: 'இதுவரை ஆர்டர்கள் எதுவும் இல்லை', fa: 'هنوز سفارشی ثبت نشده است', tr: 'Henüz Sipariş Verilmedi', fr: 'Aucune commande passée', es: 'Aún no hay pedidos', ru: 'Заказов пока нет', zh: '暂无订单',
  },
  'Order List': {
    ar: 'قائمة الطلبات', ur: 'آرڈر لسٹ', ur_roman: 'Order List', hi: 'ऑर्डर सूची', bn: 'অর্ডার তালিকা', tl: 'Listahan ng Order',
    ml: 'ഓർഡർ പട്ടിക', ta: 'ஆர்டர் பட்டியல்', fa: 'فهرست سفارش‌ها', tr: 'Sipariş Listesi', fr: 'Liste des commandes', es: 'Lista de pedidos', ru: 'Список заказов', zh: '订单列表',
  },
  'New Orders': {
    ar: 'طلبات جديدة', ur: 'نئے آرڈرز', ur_roman: 'Naye Orders', hi: 'नए ऑर्डर', bn: 'নতুন অর্ডার', tl: 'Mga Bagong Order',
    ml: 'പുതിയ ഓർഡറുകൾ', ta: 'புதிய ஆர்டர்கள்', fa: 'سفارش‌های جدید', tr: 'Yeni Siparişler', fr: 'Nouvelles commandes', es: 'Nuevos pedidos', ru: 'Новые заказы', zh: '新订单',
  },
  'Active Orders': {
    ar: 'الطلبات النشطة', ur: 'فعال آرڈرز', ur_roman: 'Active Orders', hi: 'सक्रिय ऑर्डर', bn: 'সক্রিয় অর্ডার', tl: 'Mga Aktibong Order',
    ml: 'സജീവ ഓർഡറുകൾ', ta: 'செயலில் உள்ள ஆர்டர்கள்', fa: 'سفارش‌های فعال', tr: 'Aktif Siparişler', fr: 'Commandes actives', es: 'Pedidos activos', ru: 'Активные заказы', zh: '进行中订单',
  },
  'Status': {
    ar: 'الحالة', ur: 'اسٹیٹس', ur_roman: 'Status', hi: 'स्थिति', bn: 'অবস্থা', tl: 'Katayuan',
    ml: 'നില', ta: 'நிலை', fa: 'وضعیت', tr: 'Durum', fr: 'Statut', es: 'Estado', ru: 'Статус', zh: '状态',
  },
  'All Statuses': {
    ar: 'جميع الحالات', ur: 'تمام اسٹیٹس', ur_roman: 'Tamam Statuses', hi: 'सभी स्थितियाँ', bn: 'সব অবস্থা', tl: 'Lahat ng Katayuan',
    ml: 'എല്ലാ നിലകളും', ta: 'அனைத்து நிலைகளும்', fa: 'همه وضعیت‌ها', tr: 'Tüm Durumlar', fr: 'Tous les statuts', es: 'Todos los estados', ru: 'Все статусы', zh: '所有状态',
  },
  'Pending': {
    ar: 'قيد الانتظار', ur: 'زیر التواء', ur_roman: 'Pending', hi: 'लंबित', bn: 'অপেক্ষমাণ', tl: 'Nakabinbin',
    ml: 'കാത്തിരിക്കുന്നു', ta: 'நிலுவையில்', fa: 'در انتظار', tr: 'Beklemede', fr: 'En attente', es: 'Pendiente', ru: 'Ожидание', zh: '待处理',
  },
  'Pending Acceptance': {
    ar: 'بانتظار القبول', ur: 'منظوری کا منتظر', ur_roman: 'Qabool Hone Ka Intezar', hi: 'स्वीकृति की प्रतीक्षा में', bn: 'গ্রহণের অপেক্ষায়', tl: 'Naghihintay ng Pagtanggap',
    ml: 'സ്വീകരിക്കാൻ കാത്തിരിക്കുന്നു', ta: 'ஏற்பதற்காகக் காத்திருக்கிறது', fa: 'در انتظار پذیرش', tr: 'Onay Bekliyor', fr: 'En attente d’acceptation', es: 'Pendiente de aceptación', ru: 'Ожидает принятия', zh: '等待接单',
  },
  'Accepted': {
    ar: 'مقبول', ur: 'قبول شدہ', ur_roman: 'Qabool Shuda', hi: 'स्वीकृत', bn: 'গৃহীত', tl: 'Tinanggap',
    ml: 'സ്വീകരിച്ചു', ta: 'ஏற்கப்பட்டது', fa: 'پذیرفته شد', tr: 'Kabul Edildi', fr: 'Acceptée', es: 'Aceptado', ru: 'Принят', zh: '已接单',
  },
  'Confirmed': {
    ar: 'مؤكد', ur: 'تصدیق شدہ', ur_roman: 'Confirm Ho Gaya', hi: 'पुष्ट', bn: 'নিশ্চিত', tl: 'Kumpirmado',
    ml: 'സ്ഥിരീകരിച്ചു', ta: 'உறுதியானது', fa: 'تایید شده', tr: 'Onaylandı', fr: 'Confirmée', es: 'Confirmado', ru: 'Подтверждён', zh: '已确认',
  },
  'Completed': {
    ar: 'مكتمل', ur: 'مکمل', ur_roman: 'Mukammal', hi: 'पूर्ण', bn: 'সম্পন্ন', tl: 'Nakumpleto',
    ml: 'പൂർത്തിയായി', ta: 'முடிந்தது', fa: 'تکمیل شده', tr: 'Tamamlandı', fr: 'Terminée', es: 'Completado', ru: 'Завершён', zh: '已完成',
  },
  'Cancelled': {
    ar: 'ملغي', ur: 'منسوخ شدہ', ur_roman: 'Cancel Shuda', hi: 'रद्द', bn: 'বাতিল', tl: 'Kinansela',
    ml: 'റദ്ദാക്കി', ta: 'ரத்து செய்யப்பட்டது', fa: 'لغو شده', tr: 'İptal Edildi', fr: 'Annulée', es: 'Cancelado', ru: 'Отменён', zh: '已取消',
  },
  'Rejected': {
    ar: 'مرفوض', ur: 'مسترد', ur_roman: 'Mustarad', hi: 'अस्वीकृत', bn: 'প্রত্যাখ্যাত', tl: 'Tinanggihan',
    ml: 'നിരസിച്ചു', ta: 'நிராகரிக்கப்பட்டது', fa: 'رد شده', tr: 'Reddedildi', fr: 'Refusée', es: 'Rechazado', ru: 'Отклонён', zh: '已拒绝',
  },
  'Active': {
    ar: 'نشط', ur: 'فعال', ur_roman: 'Active', hi: 'सक्रिय', bn: 'সক্রিয়', tl: 'Aktibo',
    ml: 'സജീവം', ta: 'செயலில்', fa: 'فعال', tr: 'Aktif', fr: 'Actif', es: 'Activo', ru: 'Активен', zh: '活跃',
  },
  'Blocked': {
    ar: 'محظور', ur: 'بلاک شدہ', ur_roman: 'Blocked', hi: 'ब्लॉक किया गया', bn: 'ব্লকড', tl: 'Naka-block',
    ml: 'ബ്ലോക്ക് ചെയ്തു', ta: 'முடக்கப்பட்டது', fa: 'مسدود', tr: 'Engelli', fr: 'Bloqué', es: 'Bloqueado', ru: 'Заблокирован', zh: '已封禁',
  },
  'Suspended': {
    ar: 'موقوف', ur: 'معطل', ur_roman: 'Suspended', hi: 'निलंबित', bn: 'স্থগিত', tl: 'Suspendido',
    ml: 'സസ്പെൻഡ് ചെയ്തു', ta: 'இடைநிறுத்தப்பட்டது', fa: 'معلق', tr: 'Askıda', fr: 'Suspendu', es: 'Suspendido', ru: 'Приостановлен', zh: '已暂停',
  },
  'Packing': {
    ar: 'جاري التجهيز', ur: 'پیکنگ ہو رہی ہے', ur_roman: 'Packing Ho Rahi Hai', hi: 'पैकिंग हो रही है', bn: 'প্যাকিং চলছে', tl: 'Ipinapack',
    ml: 'പാക്കിംഗ് നടക്കുന്നു', ta: 'பேக்கிங் செய்யப்படுகிறது', fa: 'در حال بسته‌بندی', tr: 'Hazırlanıyor', fr: 'Préparation', es: 'Empacando', ru: 'Упаковка', zh: '正在打包',
  },
  'Dispatched': {
    ar: 'تم الإرسال', ur: 'روانہ کر دیا گیا', ur_roman: 'Rawaana Ho Gaya', hi: 'भेज दिया गया', bn: 'পাঠানো হয়েছে', tl: 'Ipinadala Na',
    ml: 'അയച്ചു', ta: 'அனுப்பப்பட்டது', fa: 'ارسال شد', tr: 'Yola Çıktı', fr: 'Expédiée', es: 'Enviado', ru: 'Отправлен', zh: '已发出',
  },
  'Out for Delivery': {
    ar: 'خارج للتوصيل', ur: 'ڈیلیوری کے لیے نکل چکا ہے', ur_roman: 'Delivery Ke Liye Nikal Gaya', hi: 'डिलीवरी के लिए निकला', bn: 'ডেলিভারির পথে', tl: 'Papunta Na Para Ihatid',
    ml: 'ഡെലിവറിക്കായി പുറപ്പെട്ടു', ta: 'டெலிவரிக்குப் புறப்பட்டது', fa: 'در حال ارسال به مقصد', tr: 'Dağıtımda', fr: 'En cours de livraison', es: 'En camino de entrega', ru: 'В пути к вам', zh: '派送中',
  },
  'Delivered': {
    ar: 'تم التسليم', ur: 'ڈیلیور ہو گیا', ur_roman: 'Deliver Ho Gaya', hi: 'डिलीवर हो गया', bn: 'ডেলিভারি হয়েছে', tl: 'Naihatid Na',
    ml: 'ഡെലിവറി ചെയ്തു', ta: 'டெலிவரி செய்யப்பட்டது', fa: 'تحویل داده شد', tr: 'Teslim Edildi', fr: 'Livrée', es: 'Entregado', ru: 'Доставлен', zh: '已送达',
  },
  'Bill / Print Invoice': {
    ar: 'الفاتورة / الطباعة', ur: 'بل / انوائس پرنٹ', ur_roman: 'Bill / Invoice Print', hi: 'बिल / इनवॉइस प्रिंट', bn: 'বিল / ইনভয়েস প্রিন্ট', tl: 'Resibo / I-print ang Invoice',
    ml: 'ബിൽ / ഇൻവോയ്സ് പ്രിന്റ്', ta: 'பில் / இன்வாய்ஸ் அச்சு', fa: 'صورت‌حساب / چاپ فاکتور', tr: 'Fatura / Yazdır', fr: 'Facture / Imprimer', es: 'Factura / Imprimir', ru: 'Счёт / Печать', zh: '账单 / 打印发票',
  },
  'Bill / Print': {
    ar: 'الفاتورة / طباعة', ur: 'بل / پرنٹ', ur_roman: 'Bill / Print', hi: 'बिल / प्रिंट', bn: 'বিল / প্রিন্ট', tl: 'Bill / I-print',
    ml: 'ബിൽ / പ്രിന്റ്', ta: 'பில் / அச்சு', fa: 'فاکتور / چاپ', tr: 'Fatura / Yazdır', fr: 'Facture / Imprimer', es: 'Factura / Imprimir', ru: 'Чек / Печать', zh: '账单 / 打印',
  },
  'PDF Receipt': {
    ar: 'إيصال PDF', ur: 'PDF رسید', ur_roman: 'PDF Receipt', hi: 'PDF रसीद', bn: 'PDF রসিদ', tl: 'PDF na Resibo',
    ml: 'PDF രസീത്', ta: 'PDF ரசீது', fa: 'رسید PDF', tr: 'PDF Makbuzu', fr: 'Reçu PDF', es: 'Recibo PDF', ru: 'PDF-квитанция', zh: 'PDF 收据',
  },
  'Group Chat': {
    ar: 'محادثة جماعية', ur: 'گروپ چیٹ', ur_roman: 'Group Chat', hi: 'ग्रुप चैट', bn: 'গ্রুপ চ্যাট', tl: 'Group Chat',
    ml: 'ഗ്രൂപ്പ് ചാറ്റ്', ta: 'குழு அரட்டை', fa: 'چت گروهی', tr: 'Grup Sohbeti', fr: 'Chat de groupe', es: 'Chat grupal', ru: 'Групповой чат', zh: '群聊',
  },
  'Rate & Review': {
    ar: 'تقييم ومراجعة', ur: 'ریٹنگ اور ریویو', ur_roman: 'Rate aur Review', hi: 'रेट और रिव्यू', bn: 'রেটিং ও রিভিউ', tl: 'I-rate at Mag-review',
    ml: 'റേറ്റ് & റിവ്യൂ', ta: 'மதிப்பீடு & விமர்சனம்', fa: 'امتیاز و نظر', tr: 'Puanla & Yorumla', fr: 'Noter & Avis', es: 'Calificar y opinar', ru: 'Оценить и отзыв', zh: '评分与评价',
  },
  'Refund Request': {
    ar: 'طلب استرداد', ur: 'رقم واپسی کی درخواست', ur_roman: 'Refund Request', hi: 'रिफंड अनुरोध', bn: 'রিফান্ড অনুরোধ', tl: 'Hiling na Refund',
    ml: 'റീഫണ്ട് അഭ്യർത്ഥന', ta: 'பணம் திரும்பப் பெறும் கோரிக்கை', fa: 'درخواست بازگشت وجه', tr: 'İade Talebi', fr: 'Demande de remboursement', es: 'Solicitud de reembolso', ru: 'Запрос возврата', zh: '退款申请',
  },
  'Order ID': {
    ar: 'رقم الطلب', ur: 'آرڈر آئی ڈی', ur_roman: 'Order ID', hi: 'ऑर्डर आईडी', bn: 'অর্ডার আইডি', tl: 'Order ID',
    ml: 'ഓർഡർ ഐഡി', ta: 'ஆர்டர் ஐடி', fa: 'شناسه سفارش', tr: 'Sipariş No', fr: 'N° commande', es: 'ID del pedido', ru: 'ID заказа', zh: '订单号',
  },
  'Order Amount': {
    ar: 'مبلغ الطلب', ur: 'آرڈر کی رقم', ur_roman: 'Order Ki Raqam', hi: 'ऑर्डर राशि', bn: 'অর্ডারের পরিমাণ', tl: 'Halaga ng Order',
    ml: 'ഓർഡർ തുക', ta: 'ஆர்டர் தொகை', fa: 'مبلغ سفارش', tr: 'Sipariş Tutarı', fr: 'Montant', es: 'Monto del pedido', ru: 'Сумма заказа', zh: '订单金额',
  },
  'Total Received': {
    ar: 'إجمالي المستلم', ur: 'کل موصول شدہ', ur_roman: 'Kul Wasool Shuda', hi: 'कुल प्राप्त', bn: 'মোট প্রাপ্ত', tl: 'Kabuuang Natanggap',
    ml: 'ആകെ ലഭിച്ചത്', ta: 'மொத்தம் பெற்றது', fa: 'مجموع دریافتی', tr: 'Toplam Alınan', fr: 'Total reçu', es: 'Total recibido', ru: 'Всего получено', zh: '总收入',
  },
  'Company Commission': {
    ar: 'عمولة الشركة', ur: 'کمپنی کمیشن', ur_roman: 'Company Commission', hi: 'कंपनी कमीशन', bn: 'কোম্পানি কমিশন', tl: 'Komisyon ng Kumpanya',
    ml: 'കമ്പനി കമ്മീഷൻ', ta: 'நிறுவன கமிஷன்', fa: 'کمیسیون شرکت', tr: 'Şirket Komisyonu', fr: 'Commission société', es: 'Comisión de la empresa', ru: 'Комиссия компании', zh: '公司佣金',
  },
  'Your Net Earning': {
    ar: 'صافي أرباحك', ur: 'آپ کی خالص کمائی', ur_roman: 'Aapki Khalis Kamai', hi: 'आपकी शुद्ध कमाई', bn: 'আপনার নিট আয়', tl: 'Iyong Netong Kita',
    ml: 'നിങ്ങളുടെ അറ്റ വരുമാനം', ta: 'உங்கள் நிகர வருமானம்', fa: 'درآمد خالص شما', tr: 'Net Kazancınız', fr: 'Votre gain net', es: 'Tu ganancia neta', ru: 'Ваш чистый доход', zh: '您的净收益',
  },
  'Your Earning': {
    ar: 'أرباحك', ur: 'آپ کی کمائی', ur_roman: 'Aapki Kamai', hi: 'आपकी कमाई', bn: 'আপনার আয়', tl: 'Iyong Kita',
    ml: 'നിങ്ങളുടെ വരുമാനം', ta: 'உங்கள் வருமானம்', fa: 'درآمد شما', tr: 'Kazancınız', fr: 'Vos gains', es: 'Tu ganancia', ru: 'Ваш доход', zh: '您的收益',
  },
  'Total Balance': {
    ar: 'الرصيد الإجمالي', ur: 'کل بیلنس', ur_roman: 'Kul Balance', hi: 'कुल बैलेंस', bn: 'মোট ব্যালেন্স', tl: 'Kabuuang Balanse',
    ml: 'ആകെ ബാലൻസ്', ta: 'மொத்த இருப்பு', fa: 'موجودی کل', tr: 'Toplam Bakiye', fr: 'Solde total', es: 'Saldo total', ru: 'Общий баланс', zh: '总余额',
  },
  'Company Balance': {
    ar: 'رصيد الشركة', ur: 'کمپنی بیلنس', ur_roman: 'Company Balance', hi: 'कंपनी बैलेंस', bn: 'কোম্পানি ব্যালেন্স', tl: 'Balanse ng Kumpanya',
    ml: 'കമ്പനി ബാലൻസ്', ta: 'நிறுவன இருப்பு', fa: 'موجودی شرکت', tr: 'Şirket Bakiyesi', fr: 'Solde société', es: 'Saldo de la empresa', ru: 'Баланс компании', zh: '公司余额',
  },
  'Withdraw': {
    ar: 'سحب', ur: 'نکالیں', ur_roman: 'Withdraw', hi: 'निकालें', bn: 'তুলুন', tl: 'Mag-withdraw',
    ml: 'പിൻവലിക്കുക', ta: 'பணம் எடு', fa: 'برداشت', tr: 'Para Çek', fr: 'Retirer', es: 'Retirar', ru: 'Вывести', zh: '提现',
  },
  'Withdraw Funds': {
    ar: 'سحب الرصيد', ur: 'رقم نکالیں', ur_roman: 'Raqam Nikalein', hi: 'पैसे निकालें', bn: 'তহবিল তুলুন', tl: 'Mag-withdraw ng Pondo',
    ml: 'പണം പിൻവലിക്കുക', ta: 'பணம் எடுக்க', fa: 'برداشت وجه', tr: 'Para Çek', fr: 'Retirer des fonds', es: 'Retirar fondos', ru: 'Вывести средства', zh: '提现资金',
  },
  'Request Withdraw': {
    ar: 'طلب سحب', ur: 'نکالنے کی درخواست', ur_roman: 'Withdraw Ki Darkhwast', hi: 'निकासी अनुरोध', bn: 'উত্তোলনের অনুরোধ', tl: 'Humiling ng Withdraw',
    ml: 'പിൻവലിക്കാൻ അഭ്യർത്ഥിക്കുക', ta: 'பணம் எடுக்க கோரிக்கை', fa: 'درخواست برداشت', tr: 'Çekim Talebi', fr: 'Demander un retrait', es: 'Solicitar retiro', ru: 'Запросить вывод', zh: '申请提现',
  },
  'Withdraw Amount': {
    ar: 'مبلغ السحب', ur: 'نکالنے کی رقم', ur_roman: 'Withdraw Amount', hi: 'निकासी राशि', bn: 'উত্তোলনের পরিমাণ', tl: 'Halaga ng Withdraw',
    ml: 'പിൻവലിക്കേണ്ട തുക', ta: 'எடுக்கும் தொகை', fa: 'مبلغ برداشت', tr: 'Çekilecek Tutar', fr: 'Montant à retirer', es: 'Monto a retirar', ru: 'Сумма вывода', zh: '提现金额',
  },
  'Withdraw Earnings': {
    ar: 'سحب الأرباح', ur: 'کمائی نکالیں', ur_roman: 'Kamai Nikalein', hi: 'कमाई निकालें', bn: 'আয় তুলুন', tl: 'I-withdraw ang Kita',
    ml: 'വരുമാനം പിൻവലിക്കുക', ta: 'வருமானத்தை எடுக்க', fa: 'برداشت درآمد', tr: 'Kazancı Çek', fr: 'Retirer les gains', es: 'Retirar ganancias', ru: 'Вывести заработок', zh: '提取收益',
  },
  'Available to Withdraw': {
    ar: 'المتاح للسحب', ur: 'نکالنے کے لیے دستیاب', ur_roman: 'Nikalne Ke Liye Dastiyab', hi: 'निकासी के लिए उपलब्ध', bn: 'তোলার জন্য উপলব্ধ', tl: 'Available na I-withdraw',
    ml: 'പിൻവലിക്കാൻ ലഭ്യമായത്', ta: 'எடுக்கக் கிடைப்பது', fa: 'مبلغ قابل برداشت', tr: 'Çekilebilir Tutar', fr: 'Disponible pour retrait', es: 'Disponible para retirar', ru: 'Доступно к выводу', zh: '可提现余额',
  },
  'Amount': {
    ar: 'المبلغ', ur: 'رقم', ur_roman: 'Raqam', hi: 'राशि', bn: 'পরিমাণ', tl: 'Halaga',
    ml: 'തുക', ta: 'தொகை', fa: 'مبلغ', tr: 'Tutar', fr: 'Montant', es: 'Monto', ru: 'Сумма', zh: '金额',
  },
  'Price': {
    ar: 'السعر', ur: 'قیمت', ur_roman: 'Qeemat', hi: 'कीमत', bn: 'মূল্য', tl: 'Presyo',
    ml: 'വില', ta: 'விலை', fa: 'قیمت', tr: 'Fiyat', fr: 'Prix', es: 'Precio', ru: 'Цена', zh: '价格',
  },
  'Total': {
    ar: 'الإجمالي', ur: 'کل', ur_roman: 'Kul', hi: 'कुल', bn: 'মোট', tl: 'Kabuuan',
    ml: 'ആകെ', ta: 'மொத்தம்', fa: 'جمع کل', tr: 'Toplam', fr: 'Total', es: 'Total', ru: 'Итого', zh: '总计',
  },
  'Total Bill': {
    ar: 'إجمالي الفاتورة', ur: 'کل بل', ur_roman: 'Kul Bill', hi: 'कुल बिल', bn: 'মোট বিল', tl: 'Kabuuang Bill',
    ml: 'ആകെ ബിൽ', ta: 'மொத்த பில்', fa: 'مبلغ کل صورت‌حساب', tr: 'Toplam Fatura', fr: 'Facture totale', es: 'Factura total', ru: 'Общий счёт', zh: '账单总额',
  },
  'Total Amount': {
    ar: 'المبلغ الإجمالي', ur: 'کل رقم', ur_roman: 'Kul Raqam', hi: 'कुल राशि', bn: 'মোট পরিমাণ', tl: 'Kabuuang Halaga',
    ml: 'ആകെ തുക', ta: 'மொத்த தொகை', fa: 'مبلغ کل', tr: 'Toplam Tutar', fr: 'Montant total', es: 'Monto total', ru: 'Итоговая сумма', zh: '总金额',
  },
  'Category': {
    ar: 'الفئة', ur: 'کیٹیگری', ur_roman: 'Category', hi: 'श्रेणी', bn: 'বিভাগ', tl: 'Kategorya',
    ml: 'വിഭാഗം', ta: 'வகை', fa: 'دسته‌بندی', tr: 'Kategori', fr: 'Catégorie', es: 'Categoría', ru: 'Категория', zh: '分类',
  },
  'Date': {
    ar: 'التاريخ', ur: 'تاریخ', ur_roman: 'Tareekh', hi: 'तारीख', bn: 'তারিখ', tl: 'Petsa',
    ml: 'തീയതി', ta: 'தேதி', fa: 'تاریخ', tr: 'Tarih', fr: 'Date', es: 'Fecha', ru: 'Дата', zh: '日期',
  },
  'Date & Time': {
    ar: 'التاريخ والوقت', ur: 'تاریخ اور وقت', ur_roman: 'Tareekh aur Waqt', hi: 'तारीख और समय', bn: 'তারিখ ও সময়', tl: 'Petsa at Oras',
    ml: 'തീയതിയും സമയവും', ta: 'தேதி & நேரம்', fa: 'تاریخ و زمان', tr: 'Tarih & Saat', fr: 'Date & Heure', es: 'Fecha y hora', ru: 'Дата и время', zh: '日期与时间',
  },
  'Action': {
    ar: 'إجراء', ur: 'عمل', ur_roman: 'Action', hi: 'कार्रवाई', bn: 'পদক্ষেপ', tl: 'Aksyon',
    ml: 'നടപടി', ta: 'செயல்', fa: 'عملیات', tr: 'İşlem', fr: 'Action', es: 'Acción', ru: 'Действие', zh: '操作',
  },
  'Share': {
    ar: 'مشاركة', ur: 'شیئر کریں', ur_roman: 'Share Karein', hi: 'शेयर करें', bn: 'শেয়ার করুন', tl: 'I-share',
    ml: 'ഷെയർ ചെയ്യുക', ta: 'பகிர்', fa: 'اشتراک‌گذاری', tr: 'Paylaş', fr: 'Partager', es: 'Compartir', ru: 'Поделиться', zh: '分享',
  },
  'Delete': {
    ar: 'حذف', ur: 'حذف کریں', ur_roman: 'Delete Karein', hi: 'हटाएं', bn: 'মুছুন', tl: 'Burahin',
    ml: 'നീക്കം ചെയ്യുക', ta: 'நீக்கு', fa: 'حذف', tr: 'Sil', fr: 'Supprimer', es: 'Eliminar', ru: 'Удалить', zh: '删除',
  },
  'Save': {
    ar: 'حفظ', ur: 'محفوظ کریں', ur_roman: 'Save Karein', hi: 'सहेजें', bn: 'সংরক্ষণ করুন', tl: 'I-save',
    ml: 'സേവ് ചെയ്യുക', ta: 'சேமி', fa: 'ذخیره', tr: 'Kaydet', fr: 'Enregistrer', es: 'Guardar', ru: 'Сохранить', zh: '保存',
  },
  'Cancel': {
    ar: 'إلغاء', ur: 'منسوخ', ur_roman: 'Cancel', hi: 'रद्द करें', bn: 'বাতিল', tl: 'Kanselahin',
    ml: 'റദ്ദാക്കുക', ta: 'ரத்து செய்', fa: 'لغو', tr: 'İptal', fr: 'Annuler', es: 'Cancelar', ru: 'Отмена', zh: '取消',
  },
  'Close': {
    ar: 'إغلاق', ur: 'بند کریں', ur_roman: 'Band Karein', hi: 'बंद करें', bn: 'বন্ধ করুন', tl: 'Isara',
    ml: 'അടയ്ക്കുക', ta: 'மூடு', fa: 'بستن', tr: 'Kapat', fr: 'Fermer', es: 'Cerrar', ru: 'Закрыть', zh: '关闭',
  },
  'Send': {
    ar: 'إرسال', ur: 'بھیجیں', ur_roman: 'Bhejein', hi: 'भेजें', bn: 'পাঠান', tl: 'Ipadala',
    ml: 'അയക്കുക', ta: 'அனுப்பு', fa: 'ارسال', tr: 'Gönder', fr: 'Envoyer', es: 'Enviar', ru: 'Отправить', zh: '发送',
  },
  'Stop': {
    ar: 'إيقاف', ur: 'روکیں', ur_roman: 'Rokein', hi: 'रोकें', bn: 'থামান', tl: 'Ihinto',
    ml: 'നിർത്തുക', ta: 'நிறுத்து', fa: 'توقف', tr: 'Durdur', fr: 'Arrêter', es: 'Detener', ru: 'Стоп', zh: '停止',
  },
  'Free': {
    ar: 'مجاني', ur: 'مفت', ur_roman: 'Muft', hi: 'मुफ़्त', bn: 'ফ্রি', tl: 'Libre',
    ml: 'സൗജന്യം', ta: 'இலவசம்', fa: 'رایگان', tr: 'Ücretsiz', fr: 'Gratuit', es: 'Gratis', ru: 'Бесплатно', zh: '免费',
  },
  'Name': {
    ar: 'الاسم', ur: 'نام', ur_roman: 'Naam', hi: 'नाम', bn: 'নাম', tl: 'Pangalan',
    ml: 'പേര്', ta: 'பெயர்', fa: 'نام', tr: 'Ad', fr: 'Nom', es: 'Nombre', ru: 'Имя', zh: '姓名',
  },
  'Full Name': {
    ar: 'الاسم الكامل', ur: 'پورا نام', ur_roman: 'Poora Naam', hi: 'पूरा नाम', bn: 'পুরো নাম', tl: 'Buong Pangalan',
    ml: 'പൂർണ്ണ പേര്', ta: 'முழுப் பெயர்', fa: 'نام کامل', tr: 'Ad Soyad', fr: 'Nom complet', es: 'Nombre completo', ru: 'Полное имя', zh: '全名',
  },
  'Mobile Number': {
    ar: 'رقم الجوال', ur: 'موبائل نمبر', ur_roman: 'Mobile Number', hi: 'मोबाइल नंबर', bn: 'মোবাইল নম্বর', tl: 'Numero ng Mobile',
    ml: 'മൊബൈൽ നമ്പർ', ta: 'மொபைல் எண்', fa: 'شماره موبایل', tr: 'Telefon Numarası', fr: 'Numéro de mobile', es: 'Número móvil', ru: 'Номер телефона', zh: '手机号码',
  },
  'Email': {
    ar: 'البريد الإلكتروني', ur: 'ای میل', ur_roman: 'Email', hi: 'ईमेल', bn: 'ইমেইল', tl: 'Email',
    ml: 'ഇമെയിൽ', ta: 'மின்னஞ்சல்', fa: 'ایمیل', tr: 'E-posta', fr: 'E-mail', es: 'Correo', ru: 'Email', zh: '邮箱',
  },
  'Email Address': {
    ar: 'عنوان البريد الإلكتروني', ur: 'ای میل ایڈریس', ur_roman: 'Email Address', hi: 'ईमेल पता', bn: 'ইমেইল ঠিকানা', tl: 'Email Address',
    ml: 'ഇമെയിൽ വിലാസം', ta: 'மின்னஞ்சல் முகவரி', fa: 'آدرس ایمیل', tr: 'E-posta Adresi', fr: 'Adresse e-mail', es: 'Correo electrónico', ru: 'Адрес Email', zh: '邮箱地址',
  },
  'Country': {
    ar: 'الدولة', ur: 'ملک', ur_roman: 'Country', hi: 'देश', bn: 'দেশ', tl: 'Bansa',
    ml: 'രാജ്യം', ta: 'நாடு', fa: 'کشور', tr: 'Ülke', fr: 'Pays', es: 'País', ru: 'Страна', zh: '国家',
  },
  'City': {
    ar: 'المدينة', ur: 'شہر', ur_roman: 'Shehar', hi: 'शहर', bn: 'শহর', tl: 'Lungsod',
    ml: 'നഗരം', ta: 'நகரம்', fa: 'شهر', tr: 'Şehir', fr: 'Ville', es: 'Ciudad', ru: 'Город', zh: '城市',
  },
  'Area': {
    ar: 'المنطقة', ur: 'علاقہ', ur_roman: 'Ilaqa', hi: 'क्षेत्र', bn: 'এলাকা', tl: 'Lugar',
    ml: 'പ്രദേശം', ta: 'பகுதி', fa: 'منطقه', tr: 'Bölge', fr: 'Quartier', es: 'Zona', ru: 'Район', zh: '区域',
  },
  'Location': {
    ar: 'الموقع', ur: 'لوکیشن', ur_roman: 'Location', hi: 'स्थान', bn: 'অবস্থান', tl: 'Lokasyon',
    ml: 'ലൊക്കേഷൻ', ta: 'இடம்', fa: 'موقعیت', tr: 'Konum', fr: 'Emplacement', es: 'Ubicación', ru: 'Местоположение', zh: '位置',
  },
  'Pickup': {
    ar: 'الاستلام', ur: 'پک اپ', ur_roman: 'Pickup', hi: 'पिकअप', bn: 'পিকআপ', tl: 'Pickup',
    ml: 'പിക്കപ്പ്', ta: 'எடுக்கும் இடம்', fa: 'مبدا', tr: 'Alış', fr: 'Prise en charge', es: 'Recogida', ru: 'Откуда', zh: '取货点',
  },
  'Dropoff': {
    ar: 'التسليم', ur: 'ڈراپ آف', ur_roman: 'Drop-off', hi: 'ड्रॉप', bn: 'ড্রপ', tl: 'Dropoff',
    ml: 'ഡ്രോപ്പ്', ta: 'இறக்கும் இடம்', fa: 'مقصد', tr: 'Teslimat', fr: 'Livraison', es: 'Entrega', ru: 'Куда', zh: '送达点',
  },
  'My GPS': {
    ar: 'موقعي GPS', ur: 'میرا GPS', ur_roman: 'Mera GPS', hi: 'मेरा GPS', bn: 'আমার GPS', tl: 'Aking GPS',
    ml: 'എന്റെ GPS', ta: 'என் GPS', fa: 'GPS من', tr: 'GPS Konumum', fr: 'Mon GPS', es: 'Mi GPS', ru: 'Мой GPS', zh: '我的 GPS',
  },
  'Open in Google Maps': {
    ar: 'فتح في خرائط جوجل', ur: 'گوگل میپس میں کھولیں', ur_roman: 'Google Maps Mein Kholen', hi: 'गूगल मैप्स में खोलें', bn: 'গুগল ম্যাপে খুলুন', tl: 'Buksan sa Google Maps',
    ml: 'ഗൂഗിൾ മാപ്പിൽ തുറക്കുക', ta: 'கூகுள் மேப்ஸில் திறக்கவும்', fa: 'باز کردن در نقشه گوگل', tr: 'Google Haritalar’da Aç', fr: 'Ouvrir dans Google Maps', es: 'Abrir en Google Maps', ru: 'Открыть в Google Картах', zh: '在 Google 地图中打开',
  },
  'Open Pin in Google Maps': {
    ar: 'فتح الدبوس في خرائط جوجل', ur: 'میپ پن گوگل میپس میں کھولیں', ur_roman: 'Google Maps Mein Pin Kholen', hi: 'गूगल मैप्स में पिन खोलें', bn: 'গুগল ম্যাপে পিন খুলুন', tl: 'Buksan ang Pin sa Google Maps',
    ml: 'ഗൂഗിൾ മാപ്പിൽ പിൻ തുറക്കുക', ta: 'கூகுள் மேப்ஸில் பின்னை திற', fa: 'باز کردن پین در نقشه گوگل', tr: 'Pini Google Haritalar’da Aç', fr: 'Ouvrir le repère dans Google Maps', es: 'Abrir pin en Google Maps', ru: 'Открыть точку в Google Картах', zh: '在 Google 地图打开定位',
  },
  'Add to Cart': {
    ar: 'أضف إلى السلة', ur: 'کارٹ میں شامل کریں', ur_roman: 'Cart Mein Daalein', hi: 'कार्ट में जोड़ें', bn: 'কার্টে যোগ করুন', tl: 'Idagdag sa Cart',
    ml: 'കാർട്ടിലേക്ക് ചേർക്കുക', ta: 'கார்ட்டில் சேர்', fa: 'افزودن به سبد', tr: 'Sepete Ekle', fr: 'Ajouter au panier', es: 'Añadir al carrito', ru: 'В корзину', zh: '加入购物车',
  },
  'In Cart': {
    ar: 'في السلة', ur: 'کارٹ میں', ur_roman: 'Cart Mein', hi: 'कार्ट में', bn: 'কার্টে আছে', tl: 'Nasa Cart',
    ml: 'കാർട്ടിൽ', ta: 'கார்ட்டில் உள்ளது', fa: 'در سبد', tr: 'Sepette', fr: 'Dans le panier', es: 'En el carrito', ru: 'В корзине', zh: '已在购物车',
  },
  'Explore': {
    ar: 'استكشاف', ur: 'دیکھیں', ur_roman: 'Dekhein', hi: 'देखें', bn: 'দেখুন', tl: 'Tuklasin',
    ml: 'കാണുക', ta: 'பார்க்க', fa: 'کاوش', tr: 'Keşfet', fr: 'Explorer', es: 'Explorar', ru: 'Обзор', zh: '探索',
  },
  'Saved': {
    ar: 'المحفوظة', ur: 'محفوظ شدہ', ur_roman: 'Mahfooz', hi: 'सहेजा गया', bn: 'সংরক্ষিত', tl: 'Naka-save',
    ml: 'സേവ് ചെയ്തവ', ta: 'சேமித்தவை', fa: 'ذخیره‌شده', tr: 'Kaydedilenler', fr: 'Enregistrés', es: 'Guardados', ru: 'Сохранённые', zh: '已收藏',
  },
  'Delivery Address': {
    ar: 'عنوان التوصيل', ur: 'ڈیلیوری کا پتہ', ur_roman: 'Delivery Ka Pata', hi: 'डिलीवरी का पता', bn: 'ডেলিভারি ঠিকানা', tl: 'Address ng Paghahatid',
    ml: 'ഡെലിവറി വിലാസം', ta: 'டெலிவரி முகவரி', fa: 'آدرس تحویل', tr: 'Teslimat Adresi', fr: 'Adresse de livraison', es: 'Dirección de entrega', ru: 'Адрес доставки', zh: '收货地址',
  },
  'Profile Photo': {
    ar: 'صورة الملف الشخصي', ur: 'پروفائل فوٹو', ur_roman: 'Profile Photo', hi: 'प्रोफ़ाइल फ़ोटो', bn: 'প্রোফাইল ছবি', tl: 'Larawan ng Profile',
    ml: 'പ്രൊഫൈൽ ഫോട്ടോ', ta: 'சுயவிவரப் படம்', fa: 'عکس پروفایل', tr: 'Profil Fotoğrafı', fr: 'Photo de profil', es: 'Foto de perfil', ru: 'Фото профиля', zh: '个人头像',
  },
  'Bank Name': {
    ar: 'اسم البنك', ur: 'بینک کا نام', ur_roman: 'Bank Name', hi: 'बैंक का नाम', bn: 'ব্যাংকের নাম', tl: 'Pangalan ng Bangko',
    ml: 'ബാങ്കിന്റെ പേര്', ta: 'வங்கி பெயர்', fa: 'نام بانک', tr: 'Banka Adı', fr: 'Nom de la banque', es: 'Nombre del banco', ru: 'Название банка', zh: '银行名称',
  },
  'Account Title': {
    ar: 'اسم صاحب الحساب', ur: 'اکاؤنٹ ٹائٹل', ur_roman: 'Account Title', hi: 'खाता शीर्षक', bn: 'অ্যাকাউন্ট শিরোনাম', tl: 'Pamagat ng Account',
    ml: 'അക്കൗണ്ട് പേര്', ta: 'கணக்கு பெயர்', fa: 'عنوان حساب', tr: 'Hesap Adı', fr: 'Titulaire du compte', es: 'Titular de cuenta', ru: 'Название счёта', zh: '账户户名',
  },
  'Account Holder Name': {
    ar: 'اسم صاحب الحساب', ur: 'اکاؤنٹ ہولڈر کا نام', ur_roman: 'Account Holder Name', hi: 'खाताधारक का नाम', bn: 'অ্যাকাউন্টধারীর নাম', tl: 'May-ari ng Account',
    ml: 'അക്കൗണ്ട് ഉടമയുടെ പേര്', ta: 'கணக்குதாரர் பெயர்', fa: 'نام صاحب حساب', tr: 'Hesap Sahibi Adı', fr: 'Nom du titulaire', es: 'Nombre del titular', ru: 'Владелец счёта', zh: '开户人姓名',
  },
  'Account Number': {
    ar: 'رقم الحساب', ur: 'اکاؤنٹ نمبر', ur_roman: 'Account Number', hi: 'खाता संख्या', bn: 'অ্যাকাউন্ট নম্বর', tl: 'Numero ng Account',
    ml: 'അക്കൗണ്ട് നമ്പർ', ta: 'கணக்கு எண்', fa: 'شماره حساب', tr: 'Hesap Numarası', fr: 'Numéro de compte', es: 'Número de cuenta', ru: 'Номер счёта', zh: '账号',
  },
  'Customer': {
    ar: 'العميل', ur: 'کسٹمر', ur_roman: 'Customer', hi: 'ग्राहक', bn: 'গ্রাহক', tl: 'Customer',
    ml: 'കസ്റ്റമർ', ta: 'வாடிக்கையாளர்', fa: 'مشتری', tr: 'Müşteri', fr: 'Client', es: 'Cliente', ru: 'Клиент', zh: '客户',
  },
  'Partner': {
    ar: 'الشريك', ur: 'پارٹنر', ur_roman: 'Partner', hi: 'पार्टनर', bn: 'পার্টনার', tl: 'Partner',
    ml: 'പാർട്ണർ', ta: 'பார்ட்னர்', fa: 'همکار', tr: 'İş Ortağı', fr: 'Partenaire', es: 'Socio', ru: 'Партнёр', zh: '合作伙伴',
  },
  'Customer Name': {
    ar: 'اسم العميل', ur: 'کسٹمر کا نام', ur_roman: 'Customer Ka Naam', hi: 'ग्राहक का नाम', bn: 'গ্রাহকের নাম', tl: 'Pangalan ng Customer',
    ml: 'കസ്റ്റമറുടെ പേര്', ta: 'வாடிக்கையாளர் பெயர்', fa: 'نام مشتری', tr: 'Müşteri Adı', fr: 'Nom du client', es: 'Nombre del cliente', ru: 'Имя клиента', zh: '客户姓名',
  },
  'Partner Name': {
    ar: 'اسم الشريك', ur: 'پارٹنر کا نام', ur_roman: 'Partner Ka Naam', hi: 'पार्टनर का नाम', bn: 'পার্টনারের নাম', tl: 'Pangalan ng Partner',
    ml: 'പാർട്ണറുടെ പേര്', ta: 'பார்ட்னர் பெயர்', fa: 'نام همکار', tr: 'İş Ortağı Adı', fr: 'Nom du partenaire', es: 'Nombre del socio', ru: 'Имя партнёра', zh: '合作伙伴名称',
  },
  'Shop Name': {
    ar: 'اسم المتجر', ur: 'دکان کا نام', ur_roman: 'Shop Ka Naam', hi: 'दुकान का नाम', bn: 'দোকানের নাম', tl: 'Pangalan ng Tindahan',
    ml: 'കടയുടെ പേര്', ta: 'கடையின் பெயர்', fa: 'نام فروشگاه', tr: 'Mağaza Adı', fr: 'Nom de la boutique', es: 'Nombre de la tienda', ru: 'Название магазина', zh: '店铺名称',
  },
  'ACCEPT': {
    ar: 'قبول', ur: 'قبول کریں', ur_roman: 'ACCEPT', hi: 'स्वीकार करें', bn: 'গ্রহণ করুন', tl: 'TANGGAPIN',
    ml: 'സ്വീകരിക്കുക', ta: 'ஏற்கவும்', fa: 'پذیرش', tr: 'ONAYLA', fr: 'ACCEPTER', es: 'ACEPTAR', ru: 'ПРИНЯТЬ', zh: '接单',
  },
  'REJECT': {
    ar: 'رفض', ur: 'مسترد کریں', ur_roman: 'REJECT', hi: 'अस्वीकार करें', bn: 'প্রত্যাখ্যান', tl: 'TANGGIHAN',
    ml: 'നിരസിക്കുക', ta: 'நிராகரி', fa: 'رد کردن', tr: 'REDDET', fr: 'REFUSER', es: 'RECHAZAR', ru: 'ОТКЛОНИТЬ', zh: '拒绝',
  },
  'Grab Order': {
    ar: 'استلام الطلب', ur: 'آرڈر پکڑیں', ur_roman: 'Order Grab Karein', hi: 'ऑर्डर लें', bn: 'অর্ডার নিন', tl: 'Kunin ang Order',
    ml: 'ഓർഡർ എടുക്കുക', ta: 'ஆர்டரை எடு', fa: 'گرفتن سفارش', tr: 'Siparişi Al', fr: 'Prendre la commande', es: 'Tomar pedido', ru: 'Взять заказ', zh: '抢单',
  },
  'Complete Service': {
    ar: 'إتمام الخدمة', ur: 'سروس مکمل کریں', ur_roman: 'Service Mukammal Karein', hi: 'सेवा पूरी करें', bn: 'সেবা সম্পন্ন করুন', tl: 'Tapusin ang Serbisyo',
    ml: 'സേവനം പൂർത്തിയാക്കുക', ta: 'சேவையை முடிக்கவும்', fa: 'تکمیل سرویس', tr: 'Hizmeti Tamamla', fr: 'Terminer le service', es: 'Completar servicio', ru: 'Завершить услугу', zh: '完成服务',
  },
  'Start Service': {
    ar: 'بدء الخدمة', ur: 'سروس شروع کریں', ur_roman: 'Service Shuru Karein', hi: 'सेवा शुरू करें', bn: 'সেবা শুরু করুন', tl: 'Simulan ang Serbisyo',
    ml: 'സേവനം ആരംഭിക്കുക', ta: 'சேவையைத் தொடங்கு', fa: 'شروع سرویس', tr: 'Hizmeti Başlat', fr: 'Démarrer le service', es: 'Iniciar servicio', ru: 'Начать услугу', zh: '开始服务',
  },
  'Start Navigation': {
    ar: 'بدء الملاحة', ur: 'نیویگیشن شروع کریں', ur_roman: 'Navigation Shuru Karein', hi: 'नेविगेशन शुरू करें', bn: 'নেভিগেশন শুরু করুন', tl: 'Simulan ang Nabigasyon',
    ml: 'നാവിഗേഷൻ ആരംഭിക്കുക', ta: 'வழிகாட்டுதலைத் தொடங்கு', fa: 'شروع مسیریابی', tr: 'Navigasyonu Başlat', fr: 'Démarrer la navigation', es: 'Iniciar navegación', ru: 'Начать навигацию', zh: '开始导航',
  },
  'Listening Live...': {
    ar: 'جاري الاستماع المباشر...', ur: 'لائیو سن رہا ہے...', ur_roman: 'Live Sun Raha Hai...', hi: 'लाइव सुन रहा है...', bn: 'লাইভ শুনছে...', tl: 'Nakikinig nang Live...',
    ml: 'ലൈവ് കേൾക്കുന്നു...', ta: 'நேரலையில் கேட்கிறது...', fa: 'در حال دریافت زنده...', tr: 'Canlı Dinleniyor...', fr: 'Écoute en direct...', es: 'Escuchando en vivo...', ru: 'Прямой эфир...', zh: '实时监听中...',
  },
  'No Pending Orders Right Now': {
    ar: 'لا توجد طلبات معلقة حالياً', ur: 'اس وقت کوئی زیر التواء آرڈر نہیں ہے', ur_roman: 'Is Waqt Koi Pending Order Nahi Hai', hi: 'अभी कोई लंबित ऑर्डर नहीं है', bn: 'এখন কোনো অপেক্ষমাণ অর্ডার নেই', tl: 'Walang Nakabinbing Order Ngayon',
    ml: 'ഇപ്പോൾ തീർപ്പാക്കാനുള്ള ഓർഡറുകളൊന്നുമില്ല', ta: 'தற்போது நிலுவையில் ஆர்டர்கள் இல்லை', fa: 'در حال حاضر سفارش معلقی وجود ندارد', tr: 'Şu Anda Bekleyen Sipariş Yok', fr: 'Aucune commande en attente', es: 'No hay pedidos pendientes ahora', ru: 'Сейчас нет ожидающих заказов', zh: '当前暂无待处理订单',
  },
  'Live Grab Queue': {
    ar: 'قائمة الاستلام المباشر', ur: 'لائیو آرڈر قطار', ur_roman: 'Live Grab Queue', hi: 'लाइव ऑर्डर कतार', bn: 'লাইভ গ্র্যাব কিউ', tl: 'Live Grab Queue',
    ml: 'ലൈവ് ഗ്രാബ് ക്യൂ', ta: 'நேரடி ஆர்டர் வரிசை', fa: 'صف زنده دریافت سفارش', tr: 'Canlı Sipariş Kuyruğu', fr: 'File de commandes en direct', es: 'Cola en vivo', ru: 'Очередь заказов', zh: '实时抢单队列',
  },
  'Refresh Queue': {
    ar: 'تحديث القائمة', ur: 'قطار تازہ کریں', ur_roman: 'Queue Refresh Karein', hi: 'कतार रिफ्रेश करें', bn: 'কিউ রিফ্রেশ করুন', tl: 'I-refresh ang Queue',
    ml: 'ക്യൂ പുതുക്കുക', ta: 'வரிசையை புதுப்பி', fa: 'به‌روزرسانی صف', tr: 'Kuyruğu Yenile', fr: 'Actualiser la file', es: 'Actualizar cola', ru: 'Обновить очередь', zh: '刷新队列',
  },
  'Refresh Orders': {
    ar: 'تحديث الطلبات', ur: 'آرڈرز تازہ کریں', ur_roman: 'Orders Refresh Karein', hi: 'ऑर्डर रिफ्रेश करें', bn: 'অর্ডার রিফ্রেশ করুন', tl: 'I-refresh ang mga Order',
    ml: 'ഓർഡറുകൾ പുതുക്കുക', ta: 'ஆர்டர்களைப் புதுப்பி', fa: 'به‌روزرسانی سفارش‌ها', tr: 'Siparişleri Yenile', fr: 'Actualiser les commandes', es: 'Actualizar pedidos', ru: 'Обновить заказы', zh: '刷新订单',
  },
  'Account Status': {
    ar: 'حالة الحساب', ur: 'اکاؤنٹ اسٹیٹس', ur_roman: 'Account Status', hi: 'खाता स्थिति', bn: 'অ্যাকাউন্টের অবস্থা', tl: 'Katayuan ng Account',
    ml: 'അക്കൗണ്ട് നില', ta: 'கணக்கு நிலை', fa: 'وضعیت حساب', tr: 'Hesap Durumu', fr: 'Statut du compte', es: 'Estado de la cuenta', ru: 'Статус аккаунта', zh: '账号状态',
  },
  'Wallet Net': {
    ar: 'صافي المحفظة', ur: 'والٹ نیٹ', ur_roman: 'Wallet Net', hi: 'वॉलेट नेट', bn: 'ওয়ালেট নিট', tl: 'Net ng Wallet',
    ml: 'വാലറ്റ് നെറ്റ്', ta: 'வாலட் நிகரம்', fa: 'خالص کیف پول', tr: 'Cüzdan Net', fr: 'Portefeuille Net', es: 'Billetera Neta', ru: 'Чистый баланс', zh: '钱包净额',
  },
  'Account Clear': {
    ar: 'الحساب مسوّى', ur: 'اکاؤنٹ کلیئر', ur_roman: 'Account Clear Hai', hi: 'खाता साफ़ है', bn: 'অ্যাকাউন্ট ক্লিয়ার', tl: 'Malinis ang Account',
    ml: 'അക്കൗണ്ട് ക്ലിയർ', ta: 'கணக்கு தெளிவாக உள்ளது', fa: 'حساب تسویه شده', tr: 'Hesap Temiz', fr: 'Compte régularisé', es: 'Cuenta al día', ru: 'Долгов нет', zh: '账目已结清',
  },
  'Emergency SOS': {
    ar: 'طوارئ SOS', ur: 'ایمرجنسی SOS', ur_roman: 'Emergency SOS', hi: 'आपातकालीन SOS', bn: 'জরুরি SOS', tl: 'Emergency SOS',
    ml: 'അടിയന്തര SOS', ta: 'அவசர SOS', fa: 'اورژانس SOS', tr: 'Acil SOS', fr: 'Urgence SOS', es: 'SOS de emergencia', ru: 'Экстренный SOS', zh: '紧急求助 SOS',
  },
  'Call Admin': {
    ar: 'اتصل بالإدارة', ur: 'ایڈمن کو کال کریں', ur_roman: 'Admin Ko Call Karein', hi: 'एडमिन को कॉल करें', bn: 'অ্যাডমিনকে কল করুন', tl: 'Tawagan ang Admin',
    ml: 'അഡ്മിനെ വിളിക്കുക', ta: 'நிர்வாகியை அழை', fa: 'تماس با ادمین', tr: 'Admini Ara', fr: 'Appeler l’Admin', es: 'Llamar al Admin', ru: 'Позвонить админу', zh: '致电管理员',
  },
  'Call': {
    ar: 'اتصال', ur: 'کال کریں', ur_roman: 'Call', hi: 'कॉल', bn: 'কল', tl: 'Tawag',
    ml: 'വിളിക്കുക', ta: 'அழை', fa: 'تماس', tr: 'Ara', fr: 'Appeler', es: 'Llamar', ru: 'Позвонить', zh: '致电',
  },
  'Type a message...': {
    ar: 'اكتب رسالة...', ur: 'پیغام لکھیں...', ur_roman: 'Paigham likhein...', hi: 'संदेश लिखें...', bn: 'একটি বার্তা লিখুন...', tl: 'Mag-type ng mensahe...',
    ml: 'സന്ദേശം ടൈപ്പ് ചെയ്യുക...', ta: 'செய்தியைத் தட்டச்சு செய்யவும்...', fa: 'پیامی بنویسید...', tr: 'Bir mesaj yazın...', fr: 'Écrire un message...', es: 'Escribe un mensaje...', ru: 'Введите сообщение...', zh: '输入消息...',
  },
  'Send message': {
    ar: 'إرسال الرسالة', ur: 'پیغام بھیجیں', ur_roman: 'Paigham Bhejein', hi: 'संदेश भेजें', bn: 'বার্তা পাঠান', tl: 'Ipadala ang mensahe',
    ml: 'സന്ദേശം അയക്കുക', ta: 'செய்தி அனுப்பு', fa: 'ارسال پیام', tr: 'Mesaj gönder', fr: 'Envoyer le message', es: 'Enviar mensaje', ru: 'Отправить сообщение', zh: '发送消息',
  },
  '100% In-App Private Chat - No Phone Numbers Shared': {
    ar: 'محادثة خاصة 100% داخل التطبيق - بدون مشاركة أرقام الهاتف', ur: 'ایپ کے اندر 100% پرائیویٹ چیٹ - کوئی فون نمبر شیئر نہیں ہوتا', ur_roman: '100% App Ke Andar Private Chat - Phone Number Share Nahi Hota', hi: '100% इन-ऐप निजी चैट - कोई फ़ोन नंबर साझा नहीं', bn: '১০০% অ্যাপের ভেতর প্রাইভেট চ্যাট - কোনো ফোন নম্বর শেয়ার হয় না', tl: '100% Pribadong Chat sa App - Walang Ibinabahaging Numero',
    ml: '100% ആപ്പിനുള്ളിലെ സ്വകാര്യ ചാറ്റ് - ഫോൺ നമ്പറുകൾ പങ്കിടില്ല', ta: '100% செயலிக்குள் தனிப்பட்ட அரட்டை - எண் பகிரப்படாது', fa: 'گفتگوی ۱۰۰٪ خصوصی درون برنامه - بدون اشتراک شماره تلفن', tr: '%100 Uygulama İçi Gizli Sohbet - Numara Paylaşılmaz', fr: 'Chat 100% privé dans l’app - Aucun numéro partagé', es: 'Chat 100% privado en la app - Sin compartir teléfonos', ru: '100% приватный чат в приложении — номера скрыты', zh: '100% 应用内私密聊天 — 不公开手机号',
  },
  'Rating': {
    ar: 'التقييم', ur: 'ریٹنگ', ur_roman: 'Rating', hi: 'रेटिंग', bn: 'রেটিং', tl: 'Rating',
    ml: 'റേറ്റിംഗ്', ta: 'மதிப்பீடு', fa: 'امتیاز', tr: 'Puan', fr: 'Note', es: 'Calificación', ru: 'Рейтинг', zh: '评分',
  },
  'Account': {
    ar: 'الحساب', ur: 'اکاؤنٹ', ur_roman: 'Account', hi: 'खाता', bn: 'অ্যাকাউন্ট', tl: 'Account',
    ml: 'അക്കൗണ്ട്', ta: 'கணக்கு', fa: 'حساب', tr: 'Hesap', fr: 'Compte', es: 'Cuenta', ru: 'Аккаунт', zh: '账户',
  },
  'Today': {
    ar: 'اليوم', ur: 'آج', ur_roman: 'Aaj', hi: 'आज', bn: 'আজ', tl: 'Ngayon',
    ml: 'ഇന്ന്', ta: 'இன்று', fa: 'امروز', tr: 'Bugün', fr: 'Aujourd’hui', es: 'Hoy', ru: 'Сегодня', zh: '今天',
  },
  'Today Net': {
    ar: 'صافي اليوم', ur: 'آج کی خالص کمائی', ur_roman: 'Aaj Ki Net Kamai', hi: 'आज की शुद्ध कमाई', bn: 'আজকের নিট আয়', tl: 'Kita Ngayon',
    ml: 'ഇന്നത്തെ വരുമാനം', ta: 'இன்றைய நிகரம்', fa: 'درآمد خالص امروز', tr: 'Bugünkü Net', fr: 'Net du jour', es: 'Neto de hoy', ru: 'За сегодня', zh: '今日净收益',
  },
  'Dismiss': {
    ar: 'إغلاق', ur: 'بند کریں', ur_roman: 'Band Karein', hi: 'बंद करें', bn: 'বন্ধ করুন', tl: 'Isara',
    ml: 'അടയ്ക്കുക', ta: 'மூடு', fa: 'بستن', tr: 'Kapat', fr: 'Fermer', es: 'Cerrar', ru: 'Закрыть', zh: '关闭',
  },
  'Confirm': {
    ar: 'تأكيد', ur: 'تصدیق کریں', ur_roman: 'Confirm Karein', hi: 'पुष्टि करें', bn: 'নিশ্চিত করুন', tl: 'Kumpirmahin',
    ml: 'ഉറപ്പിക്കുക', ta: 'உறுதி செய்', fa: 'تایید', tr: 'Onayla', fr: 'Confirmer', es: 'Confirmar', ru: 'Подтвердить', zh: '确认',
  },
  'Submit': {
    ar: 'إرسال', ur: 'جمع کروائیں', ur_roman: 'Submit Karein', hi: 'सबमिट करें', bn: 'জমা দিন', tl: 'Ipasa',
    ml: 'സമർപ്പിക്കുക', ta: 'சமர்ப்பி', fa: 'ارسال', tr: 'Gönder', fr: 'Envoyer', es: 'Enviar', ru: 'Отправить', zh: '提交',
  },
  'Edit': {
    ar: 'تعديل', ur: 'ترمیم', ur_roman: 'Edit Karein', hi: 'संपादित करें', bn: 'সম্পাদনা', tl: 'I-edit',
    ml: 'തിരുത്തുക', ta: 'திருத்து', fa: 'ویرایش', tr: 'Düzenle', fr: 'Modifier', es: 'Editar', ru: 'Изменить', zh: '编辑',
  },
  'Verify OTP': {
    ar: 'تأكيد الرمز', ur: 'OTP تصدیق کریں', ur_roman: 'OTP Verify Karein', hi: 'OTP सत्यापित करें', bn: 'OTP যাচাই করুন', tl: 'I-verify ang OTP',
    ml: 'OTP പരിശോധിക്കുക', ta: 'OTP சரிபார்', fa: 'تایید OTP', tr: 'OTP Doğrula', fr: 'Vérifier OTP', es: 'Verificar OTP', ru: 'Проверить OTP', zh: '验证 OTP',
  },
  'Send OTP': {
    ar: 'إرسال الرمز', ur: 'OTP بھیجیں', ur_roman: 'OTP Bhejein', hi: 'OTP भेजें', bn: 'OTP পাঠান', tl: 'Ipadala ang OTP',
    ml: 'OTP അയക്കുക', ta: 'OTP அனுப்பு', fa: 'ارسال OTP', tr: 'OTP Gönder', fr: 'Envoyer OTP', es: 'Enviar OTP', ru: 'Отправить OTP', zh: '发送 OTP',
  },
  'Resend OTP': {
    ar: 'إعادة إرسال الرمز', ur: 'OTP دوبارہ بھیجیں', ur_roman: 'OTP Dobara Bhejein', hi: 'OTP दोबारा भेजें', bn: 'OTP আবার পাঠান', tl: 'Ipadala Muli ang OTP',
    ml: 'OTP വീണ്ടും അയക്കുക', ta: 'OTP மீண்டும் அனுப்பு', fa: 'ارسال مجدد OTP', tr: 'OTP Tekrar Gönder', fr: 'Renvoyer OTP', es: 'Reenviar OTP', ru: 'Отправить OTP повторно', zh: '重新发送 OTP',
  },
  'Login': {
    ar: 'تسجيل الدخول', ur: 'لاگ ان', ur_roman: 'Login', hi: 'लॉगिन', bn: 'লগইন', tl: 'Mag-login',
    ml: 'ലോഗിൻ', ta: 'உள்நுழைக', fa: 'ورود', tr: 'Giriş Yap', fr: 'Connexion', es: 'Iniciar sesión', ru: 'Войти', zh: '登录',
  },
  'Sign Up': {
    ar: 'حساب جديد', ur: 'سائن اپ', ur_roman: 'Sign Up', hi: 'साइन अप', bn: 'সাইন আপ', tl: 'Mag-sign Up',
    ml: 'സൈൻ അപ്പ്', ta: 'பதிவு செய்க', fa: 'ثبت‌نام', tr: 'Kayıt Ol', fr: 'Inscription', es: 'Registrarse', ru: 'Регистрация', zh: '注册',
  },
  'Browse': {
    ar: 'تصفح', ur: 'دیکھیں', ur_roman: 'Dekhein', hi: 'ब्राउज़ करें', bn: 'ব্রাউজ করুন', tl: 'Mag-browse',
    ml: 'ബ്രൗസ്', ta: 'உலாவுக', fa: 'مرور', tr: 'Keşfet', fr: 'Parcourir', es: 'Explorar', ru: 'Обзор', zh: '浏览',
  },
  'My Ads': {
    ar: 'إعلاناتي', ur: 'میرے اشتہارات', ur_roman: 'Mere Ads', hi: 'मेरे विज्ञापन', bn: 'আমার বিজ্ঞাপন', tl: 'Mga Ad Ko',
    ml: 'എന്റെ പരസ്യങ്ങൾ', ta: 'என் விளம்பரங்கள்', fa: 'آگهی‌های من', tr: 'İlanlarım', fr: 'Mes annonces', es: 'Mis anuncios', ru: 'Мои объявления', zh: '我的发布',
  },
  'Chats': {
    ar: 'المحادثات', ur: 'چیٹس', ur_roman: 'Chats', hi: 'चैट', bn: 'চ্যাট', tl: 'Mga Chat',
    ml: 'ചാറ്റുകൾ', ta: 'அரட்டைகள்', fa: 'گفتگوها', tr: 'Sohbetler', fr: 'Discussions', es: 'Chats', ru: 'Чаты', zh: '聊天',
  },
  'SELL': {
    ar: 'بيع', ur: 'بیچیں', ur_roman: 'Beichein', hi: 'बेचें', bn: 'বিক্রি করুন', tl: 'IBENTA',
    ml: 'വിൽക്കുക', ta: 'விற்க', fa: 'فروش', tr: 'SAT', fr: 'VENDRE', es: 'VENDER', ru: 'ПРОДАТЬ', zh: '发布出售',
  },
  'Make Offer': {
    ar: 'تقديم عرض', ur: 'آفر دیں', ur_roman: 'Offer Dein', hi: 'ऑफर दें', bn: 'অফার করুন', tl: 'Mag-alok ng Presyo',
    ml: 'ഓഫർ നൽകുക', ta: 'சலுகை வழங்கு', fa: 'پیشنهاد قیمت', tr: 'Teklif Ver', fr: 'Faire une offre', es: 'Hacer oferta', ru: 'Предложить цену', zh: '出价',
  },
  'View Ad Details': {
    ar: 'عرض تفاصيل الإعلان', ur: 'تفصیل دیکھیں', ur_roman: 'Tafseel Dekhein', hi: 'विवरण देखें', bn: 'বিস্তারিত দেখুন', tl: 'Tingnan ang Detalye',
    ml: 'വിശദാംശങ്ങൾ കാണുക', ta: 'விவரங்களைப் பார்க்க', fa: 'مشاهده جزئیات آگهی', tr: 'İlan Detaylarını Gör', fr: 'Voir l’annonce', es: 'Ver detalles', ru: 'Подробнее', zh: '查看详情',
  },
  'View Mart': {
    ar: 'عرض المارت', ur: 'مارٹ دیکھیں', ur_roman: 'Mart Dekhein', hi: 'मार्ट देखें', bn: 'মার্ট দেখুন', tl: 'Tingnan ang Mart',
    ml: 'മാർട്ട് കാണുക', ta: 'மார்ட்டைப் பார்க்க', fa: 'مشاهده مارت', tr: 'Market’i Gör', fr: 'Voir Mart', es: 'Ver Mart', ru: 'Открыть Mart', zh: '查看超市',
  },
  'Live Deals': {
    ar: 'عروض مباشرة', ur: 'لائیو آفرز', ur_roman: 'Live Deals', hi: 'लाइव डील्स', bn: 'লাইভ ডিল', tl: 'Mga Live Deal',
    ml: 'ലൈവ് ഡീലുകൾ', ta: 'நேரடி சலுகைகள்', fa: 'تخفیف‌های زنده', tr: 'Canlı Fırsatlar', fr: 'Offres en direct', es: 'Ofertas en vivo', ru: 'Горячие предложения', zh: '限时特惠',
  },
  'Reset Filters': {
    ar: 'إعادة ضبط الفلاتر', ur: 'فلٹر صاف کریں', ur_roman: 'Filters Saaf Karein', hi: 'फ़िल्टर रीसेट करें', bn: 'ফিল্টার রিসেট করুন', tl: 'I-reset ang Filter',
    ml: 'ഫിൽട്ടറുകൾ പുനഃസജ്ജമാക്കുക', ta: 'வடிகட்டிகளை மீட்டமை', fa: 'بازنشانی فیلترها', tr: 'Filtreleri Sıfırla', fr: 'Réinitialiser', es: 'Restablecer filtros', ru: 'Сбросить фильтры', zh: '重置筛选',
  },
  'Submit Offer': {
    ar: 'إرسال العرض', ur: 'آفر بھیجیں', ur_roman: 'Offer Bhejein', hi: 'ऑफर सबमिट करें', bn: 'অফার জমা দিন', tl: 'Ipasa ang Alok',
    ml: 'ഓഫർ സമർപ്പിക്കുക', ta: 'சலுகையைச் சமர்ப்பி', fa: 'ثبت پیشنهاد', tr: 'Teklif Gönder', fr: 'Envoyer l’offre', es: 'Enviar oferta', ru: 'Отправить предложение', zh: '提交报价',
  },
  'Post Ad': {
    ar: 'نشر إعلان', ur: 'اشتہار لگائیں', ur_roman: 'Ad Lagayein', hi: 'विज्ञापन पोस्ट करें', bn: 'বিজ্ঞাপন দিন', tl: 'Mag-post ng Ad',
    ml: 'പരസ്യം പോസ്റ്റ് ചെയ്യുക', ta: 'விளம்பரம் இடு', fa: 'ثبت آگهی', tr: 'İlan Yayınla', fr: 'Publier l’annonce', es: 'Publicar anuncio', ru: 'Опубликовать', zh: '发布商品',
  },
  'All': {
    ar: 'الكل', ur: 'سب', ur_roman: 'Sab', hi: 'सभी', bn: 'সব', tl: 'Lahat',
    ml: 'എല്ലാം', ta: 'அனைத்தும்', fa: 'همه', tr: 'Tümü', fr: 'Tous', es: 'Todos', ru: 'Все', zh: '全部',
  },
  'Sold': {
    ar: 'مباع', ur: 'فروخت ہو گیا', ur_roman: 'Bik Gaya', hi: 'बिक गया', bn: 'বিক্রিত', tl: 'Nabenta',
    ml: 'വിറ്റു', ta: 'விற்கப்பட்டது', fa: 'فروخته شد', tr: 'Satıldı', fr: 'Vendu', es: 'Vendido', ru: 'Продано', zh: '已售出',
  },
  'Install App': {
    ar: 'تثبيت التطبيق', ur: 'ایپ انسٹال کریں', ur_roman: 'App Install Karein', hi: 'ऐप इंस्टॉल करें', bn: 'অ্যাপ ইনস্টল করুন', tl: 'I-install ang App',
    ml: 'ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക', ta: 'ஆப்பை நிறுவுக', fa: 'نصب برنامه', tr: 'Uygulamayı Yükle', fr: 'Installer l’app', es: 'Instalar App', ru: 'Установить приложение', zh: '安装应用',
  },
  'Install Now (1-Tap)': {
    ar: 'تثبيت الآن (بنقرة واحدة)', ur: 'ابھی انسٹال کریں', ur_roman: 'Abhi Install Karein', hi: 'अभी इंस्टॉल करें', bn: 'এখনই ইনস্টল করুন', tl: 'I-install Ngayon',
    ml: 'ഇപ്പോൾ ഇൻസ്റ്റാൾ ചെയ്യുക', ta: 'இப்போது நிறுவுக', fa: 'نصب فوری', tr: 'Şimdi Yükle', fr: 'Installer maintenant', es: 'Instalar ahora', ru: 'Установить сейчас', zh: '立即安装',
  },
  'You are offline — showing saved view': {
    ar: 'أنت غير متصل — يتم عرض البيانات المحفوظة', ur: 'آپ آف لائن ہیں — محفوظ شدہ ڈیٹا دکھایا جا رہا ہے', ur_roman: 'Aap offline hain — saved view dikhaya ja raha hai', hi: 'आप ऑफ़लाइन हैं — सहेजा गया दृश्य दिखाया जा रहा है', bn: 'আপনি অফলাইনে আছেন — সংরক্ষিত ভিউ দেখানো হচ্ছে', tl: 'Offline ka — ipinapakita ang naka-save',
    ml: 'നിങ്ങൾ ഓഫ്‌ലൈനാണ് — സേവ് ചെയ്തവ കാണിക്കുന്നു', ta: 'நீங்கள் ஆஃப்லைனில் உள்ளீர்கள்', fa: 'شما آفلاین هستید — نمای ذخیره‌شده نمایش داده می‌شود', tr: 'Çevrimdışısınız — kayıtlı görünüm gösteriliyor', fr: 'Vous êtes hors ligne', es: 'Estás sin conexión', ru: 'Вы офлайн — показаны сохранённые данные', zh: '您当前离线 — 显示已保存视图',
  },
  'New app version available': {
    ar: 'يتوفر إصدار جديد من التطبيق', ur: 'ایپ کا نیا ورژن دستیاب ہے', ur_roman: 'App ka naya version dastiyab hai', hi: 'नया ऐप संस्करण उपलब्ध है', bn: 'নতুন অ্যাপ সংস্করণ উপলব্ধ', tl: 'May bagong bersyon ng app',
    ml: 'പുതിയ ആപ്പ് പതിപ്പ് ലഭ്യമാണ്', ta: 'புதிய செயலி பதிப்பு கிடைக்கிறது', fa: 'نسخه جدید برنامه موجود است', tr: 'Yeni uygulama sürümü mevcut', fr: 'Nouvelle version disponible', es: 'Nueva versión disponible', ru: 'Доступна новая версия', zh: '发现新版本',
  },
  'Install Smart Choice App': {
    ar: 'تثبيت تطبيق سمارت تشويس', ur: 'سمارٹ چوائس ایپ انسٹال کریں', ur_roman: 'Smart Choice App Install Karein', hi: 'स्मार्ट चॉइस ऐप इंस्टॉल करें', bn: 'স্মার্ট চয়েস অ্যাপ ইনস্টল করুন', tl: 'I-install ang Smart Choice App',
    ml: 'സ്മാർട്ട് ചോയ്സ് ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക', ta: 'ஸ்மார்ட் சாய்ஸ் செயலியை நிறுவுக', fa: 'نصب اپلیکیشن اسمارت چویس', tr: 'Smart Choice Uygulamasını Yükle', fr: 'Installer l’app Smart Choice', es: 'Instalar Smart Choice', ru: 'Установить Smart Choice', zh: '安装 Smart Choice 应用',
  },
  'Customer Profile': {
    ar: 'ملف العميل', ur: 'کسٹمر پروفائل', ur_roman: 'Customer Profile', hi: 'ग्राहक प्रोफ़ाइल', bn: 'গ্রাহক প্রোফাইল', tl: 'Profile ng Customer',
    ml: 'കസ്റ്റമർ പ്രൊഫൈൽ', ta: 'வாடிக்கையாளர் சுயவிவரம்', fa: 'پروفایل مشتری', tr: 'Müşteri Profili', fr: 'Profil Client', es: 'Perfil del Cliente', ru: 'Профиль клиента', zh: '客户资料',
  },
  'Partner Profile': {
    ar: 'ملف الشريك', ur: 'پارٹنر پروفائل', ur_roman: 'Partner Profile', hi: 'पार्टनर प्रोफ़ाइल', bn: 'পার্টনার প্রোফাইল', tl: 'Profile ng Partner',
    ml: 'പാർട്ണർ പ്രൊഫൈൽ', ta: 'பார்ட்னர் சுயவிவரம்', fa: 'پروفایل همکار', tr: 'İş Ortağı Profili', fr: 'Profil Partenaire', es: 'Perfil de Socio', ru: 'Профиль партнёра', zh: '合作伙伴资料',
  },
  'Save Changes': {
    ar: 'حفظ التغييرات', ur: 'تبدیلیاں محفوظ کریں', ur_roman: 'Tabdeelian Save Karein', hi: 'बदलाव सहेजें', bn: 'পরিবর্তন সংরক্ষণ করুন', tl: 'I-save ang mga Pagbabago',
    ml: 'മാറ്റങ്ങൾ സേവ് ചെയ്യുക', ta: 'மாற்றங்களைச் சேமி', fa: 'ذخیره تغییرات', tr: 'Değişiklikleri Kaydet', fr: 'Enregistrer les modifications', es: 'Guardar cambios', ru: 'Сохранить изменения', zh: '保存更改',
  },
  'Save Profile': {
    ar: 'حفظ الملف الشخصي', ur: 'پروفائل محفوظ کریں', ur_roman: 'Profile Save Karein', hi: 'प्रोफ़ाइल सहेजें', bn: 'প্রোফাইল সংরক্ষণ করুন', tl: 'I-save ang Profile',
    ml: 'പ്രൊഫൈൽ സേവ് ചെയ്യുക', ta: 'சுயவிவரத்தைச் சேமி', fa: 'ذخیره پروفایل', tr: 'Profili Kaydet', fr: 'Enregistrer le profil', es: 'Guardar perfil', ru: 'Сохранить профиль', zh: '保存资料',
  },
  'Complete Profile': {
    ar: 'إكمال الملف الشخصي', ur: 'پروفائل مکمل کریں', ur_roman: 'Profile Mukammal Karein', hi: 'प्रोफ़ाइल पूरी करें', bn: 'প্রোফাইল সম্পূর্ণ করুন', tl: 'Kumpletuhin ang Profile',
    ml: 'പ്രൊഫൈൽ പൂർത്തിയാക്കുക', ta: 'சுயவிவரத்தை முடிக்கவும்', fa: 'تکمیل پروفایل', tr: 'Profili Tamamla', fr: 'Compléter le profil', es: 'Completar perfil', ru: 'Заполнить профиль', zh: '完善资料',
  },
  'Update Profile': {
    ar: 'تحديث الملف الشخصي', ur: 'پروفائل اپ ڈیٹ کریں', ur_roman: 'Profile Update Karein', hi: 'प्रोफ़ाइल अपडेट करें', bn: 'প্রোফাইল আপডেট করুন', tl: 'I-update ang Profile',
    ml: 'പ്രൊഫൈൽ അപ്‌ഡേറ്റ് ചെയ്യുക', ta: 'சுயவிவரத்தை புதுப்பி', fa: 'به‌روزرسانی پروفایل', tr: 'Profili Güncelle', fr: 'Mettre à jour le profil', es: 'Actualizar perfil', ru: 'Обновить профиль', zh: '更新资料',
  },
  'Select Country': {
    ar: 'اختر الدولة', ur: 'ملک منتخب کریں', ur_roman: 'Country Chunein', hi: 'देश चुनें', bn: 'দেশ নির্বাচন করুন', tl: 'Piliin ang Bansa',
    ml: 'രാജ്യം തിരഞ്ഞെടുക്കുക', ta: 'நாட்டைத் தேர்ந்தெடுக்கவும்', fa: 'انتخاب کشور', tr: 'Ülke Seçin', fr: 'Choisir le pays', es: 'Seleccionar país', ru: 'Выберите страну', zh: '选择国家',
  },
  'Select Country Code': {
    ar: 'اختر رمز الدولة', ur: 'ملک کا کوڈ منتخب کریں', ur_roman: 'Country Code Chunein', hi: 'देश कोड चुनें', bn: 'দেশের কোড নির্বাচন করুন', tl: 'Piliin ang Country Code',
    ml: 'കൺട്രി കോഡ് തിരഞ്ഞെടുക്കുക', ta: 'நாட்டு குறியீட்டைத் தேர்ந்தெடுக்கவும்', fa: 'انتخاب کد کشور', tr: 'Ülke Kodu Seçin', fr: 'Choisir l’indicatif', es: 'Seleccionar código de país', ru: 'Код страны', zh: '选择国家代码',
  },
  'Change Country & Currency': {
    ar: 'تغيير الدولة والعملة', ur: 'ملک اور کرنسی تبدیل کریں', ur_roman: 'Country aur Currency Badlein', hi: 'देश और मुद्रा बदलें', bn: 'দেশ ও মুদ্রা পরিবর্তন করুন', tl: 'Palitan ang Bansa at Pera',
    ml: 'രാജ്യവും കറൻസിയും മാറ്റുക', ta: 'நாடு & நாணயத்தை மாற்று', fa: 'تغییر کشور و ارز', tr: 'Ülke ve Para Birimini Değiştir', fr: 'Changer pays & devise', es: 'Cambiar país y moneda', ru: 'Сменить страну и валюту', zh: '更改国家与货币',
  },
  'Close Country List': {
    ar: 'إغلاق قائمة الدول', ur: 'ملکوں کی فہرست بند کریں', ur_roman: 'Country List Band Karein', hi: 'देश सूची बंद करें', bn: 'দেশের তালিকা বন্ধ করুন', tl: 'Isara ang Listahan ng Bansa',
    ml: 'രാജ്യങ്ങളുടെ പട്ടിക അടയ്ക്കുക', ta: 'நாடுகளின் பட்டியலை மூடு', fa: 'بستن لیست کشورها', tr: 'Ülke Listesini Kapat', fr: 'Fermer la liste des pays', es: 'Cerrar lista de países', ru: 'Закрыть список стран', zh: '关闭国家列表',
  },
  'Search country by name, dial code (+92), or currency...': {
    ar: 'ابحث عن الدولة بالاسم أو الرمز (+92) أو العملة...', ur: 'نام، ڈائل کوڈ (+92) یا کرنسی سے ملک تلاش کریں...', ur_roman: 'Naam, dial code (+92) ya currency se country search karein...', hi: 'नाम, डायल कोड (+92) या मुद्रा से देश खोजें...', bn: 'নাম, ডায়াল কোড (+92) বা মুদ্রা দিয়ে দেশ খুঁজুন...', tl: 'Maghanap ng bansa ayon sa pangalan o code...',
    ml: 'പേര്, കോഡ് (+92), അല്ലെങ്കിൽ കറൻസി ഉപയോഗിച്ച് തിരയുക...', ta: 'பெயர், குறியீடு (+92) அல்லது நாணயம் மூலம் தேடுக...', fa: 'جستجوی کشور با نام، کد (+92) یا ارز...', tr: 'Ülke adı, kod (+92) veya para birimi ara...', fr: 'Rechercher un pays par nom ou indicatif...', es: 'Buscar país por nombre, código o moneda...', ru: 'Поиск страны по названию, коду или валюте...', zh: '按名称、区号 (+92) 或货币搜索国家...',
  },
  'All Countries': {
    ar: 'جميع الدول', ur: 'تمام ممالک', ur_roman: 'Tamam Mumalik', hi: 'सभी देश', bn: 'সব দেশ', tl: 'Lahat ng Bansa',
    ml: 'എല്ലാ രാജ്യങ്ങളും', ta: 'அனைத்து நாடுகளும்', fa: 'همه کشورها', tr: 'Tüm Ülkeler', fr: 'Tous les pays', es: 'Todos los países', ru: 'Все страны', zh: '所有国家',
  },
  'Admin Control Center': {
    ar: 'مركز تحكم الإدارة', ur: 'ایڈمن کنٹرول سینٹر', ur_roman: 'Admin Control Center', hi: 'एडमिन कंट्रोल सेंटर', bn: 'অ্যাডমিন কন্ট্রোল সেন্টার', tl: 'Admin Control Center',
    ml: 'അഡ്മിൻ കൺട്രോൾ സെന്റർ', ta: 'நிர்வாக கட்டுப்பாட்டு மையம்', fa: 'مرکز کنترل ادمین', tr: 'Yönetici Kontrol Merkezi', fr: 'Centre de contrôle Admin', es: 'Centro de control Admin', ru: 'Центр управления', zh: '管理员控制中心',
  },
  'Settlement Due': {
    ar: 'مستحقات التسوية', ur: 'کمپنی کا بقایا واجب الادا', ur_roman: 'Company Settlement Baaqi Hai', hi: 'बकाया भुगतान', bn: 'বকেয়া নিষ্পত্তি', tl: 'Nakatakdang Bayad',
    ml: 'നൽകാനുള്ള സെറ്റിൽമെന്റ്', ta: 'செலுத்த வேண்டிய நிலுவை', fa: 'بدهی تسویه حساب', tr: 'Ödenmesi Gereken', fr: 'Règlement dû', es: 'Liquidación pendiente', ru: 'К оплате компании', zh: '待结算款项',
  },
  'Open WhatsApp': {
    ar: 'فتح واتساب', ur: 'واٹس ایپ کھولیں', ur_roman: 'WhatsApp Kholen', hi: 'व्हाट्सएप खोलें', bn: 'হোয়াটসঅ্যাপ খুলুন', tl: 'Buksan ang WhatsApp',
    ml: 'വാട്ട്‌സ്ആപ്പ് തുറക്കുക', ta: 'வாட்ஸ்அப்பைத் திற', fa: 'باز کردن واتساپ', tr: 'WhatsApp’ı Aç', fr: 'Ouvrir WhatsApp', es: 'Abrir WhatsApp', ru: 'Открыть WhatsApp', zh: '打开 WhatsApp',
  },
  'Help Center WhatsApp': {
    ar: 'واتساب مركز المساعدة', ur: 'ہیلپ سینٹر واٹس ایپ', ur_roman: 'Help Center WhatsApp', hi: 'सहायता केंद्र व्हाट्सएप', bn: 'সহায়তা কেন্দ্র হোয়াটসঅ্যাপ', tl: 'Help Center WhatsApp',
    ml: 'ഹെൽപ്പ് സെന്റർ വാട്ട്‌സ്ആപ്പ്', ta: 'உதவி மையம் வாட்ஸ்அப்', fa: 'واتساپ پشتیبانی', tr: 'Yardım Merkezi WhatsApp', fr: 'WhatsApp Support', es: 'WhatsApp de Ayuda', ru: 'Поддержка WhatsApp', zh: '客服 WhatsApp',
  },
  'Searching places...': {
    ar: 'جاري البحث عن الأماكن...', ur: 'جگہیں تلاش ہو رہی ہیں...', ur_roman: 'Jagah dhoondi ja rahi hain...', hi: 'स्थान खोजे जा रहे हैं...', bn: 'স্থান খোঁজা হচ্ছে...', tl: 'Naghahanap ng mga lugar...',
    ml: 'സ്ഥലങ്ങൾ തിരയുന്നു...', ta: 'இடங்களைத் தேடுகிறது...', fa: 'در حال جستجوی مکان‌ها...', tr: 'Konumlar aranıyor...', fr: 'Recherche de lieux...', es: 'Buscando lugares...', ru: 'Поиск мест...', zh: '正在搜索地点...',
  },
  'Clear search': {
    ar: 'مسح البحث', ur: 'تلاش صاف کریں', ur_roman: 'Search Saaf Karein', hi: 'खोज साफ़ करें', bn: 'অনুসন্ধান মুছুন', tl: 'I-clear ang search',
    ml: 'തിരയൽ മായ്ക്കുക', ta: 'தேடலை அழி', fa: 'پاک کردن جستجو', tr: 'Aramayı Temizle', fr: 'Effacer la recherche', es: 'Borrar búsqueda', ru: 'Очистить поиск', zh: '清除搜索',
  },
  'Clear filter': {
    ar: 'مسح الفلتر', ur: 'فلٹر صاف کریں', ur_roman: 'Filter Saaf Karein', hi: 'फ़िल्टर साफ़ करें', bn: 'ফিল্টার মুছুন', tl: 'I-clear ang filter',
    ml: 'ഫിൽട്ടർ മായ്ക്കുക', ta: 'வடிகட்டியை அழி', fa: 'پاک کردن فیلتر', tr: 'Filtreyi Temizle', fr: 'Effacer le filtre', es: 'Borrar filtro', ru: 'Сбросить фильтр', zh: '清除筛选',
  },
  'Booked': {
    ar: 'محجوز', ur: 'بک ہو گیا', ur_roman: 'Book Ho Gaya', hi: 'बुक किया गया', bn: 'বুক করা হয়েছে', tl: 'Na-book',
    ml: 'ബുക്ക് ചെയ്തു', ta: 'முன்பதிவு செய்யப்பட்டது', fa: 'رزرو شد', tr: 'Rezerve Edildi', fr: 'Réservé', es: 'Reservado', ru: 'Забронировано', zh: '已预订',
  },
  'Vehicle': {
    ar: 'المركبة', ur: 'گاڑی', ur_roman: 'Gaari', hi: 'वाहन', bn: 'গাড়ি', tl: 'Sasakyan',
    ml: 'വാഹനം', ta: 'வாகனம்', fa: 'خودرو', tr: 'Araç', fr: 'Véhicule', es: 'Vehículo', ru: 'Транспорт', zh: '车辆',
  },
  'Plate Number': {
    ar: 'رقم اللوحة', ur: 'نمبر پلیٹ', ur_roman: 'Number Plate', hi: 'नंबर प्लेट', bn: 'নম্বর প্লেট', tl: 'Plaka',
    ml: 'നമ്പർ പ്ലേറ്റ്', ta: 'நம்பர் பிளேட்', fa: 'شماره پلاک', tr: 'Plaka', fr: 'Plaque', es: 'Matrícula', ru: 'Госномер', zh: '车牌号',
  },
  'Base Fare': {
    ar: 'الأجرة الأساسية', ur: 'بنیادی کرایہ', ur_roman: 'Bunyadi Kiraya', hi: 'मूल किराया', bn: 'মূল ভাড়া', tl: 'Base Fare',
    ml: 'അടിസ്ഥാന നിരക്ക്', ta: 'அடிப்படை கட்டணம்', fa: 'کرایه پایه', tr: 'Açılış Ücreti', fr: 'Tarif de base', es: 'Tarifa base', ru: 'Базовый тариф', zh: '起步价',
  },
  'Distance': {
    ar: 'المسافة', ur: 'فاصلہ', ur_roman: 'Faasla', hi: 'दूरी', bn: 'দূরত্ব', tl: 'Distansya',
    ml: 'ദൂരം', ta: 'தூரம்', fa: 'مسافت', tr: 'Mesafe', fr: 'Distance', es: 'Distancia', ru: 'Расстояние', zh: '距离',
  },
  'Visit Charge': {
    ar: 'رسوم الزيارة', ur: 'وزٹ چارج', ur_roman: 'Visit Charge', hi: 'विज़िट शुल्क', bn: 'ভিজিট চার্জ', tl: 'Bayad sa Pagbisita',
    ml: 'സന്ദർശന നിരക്ക്', ta: 'வருகை கட்டணம்', fa: 'هزینه بازدید', tr: 'Servis Ücreti', fr: 'Frais de déplacement', es: 'Cargo por visita', ru: 'Выезд мастера', zh: '上门费',
  },
  'Per Hour Charge': {
    ar: 'رسوم الساعة', ur: 'فی گھنٹہ چارج', ur_roman: 'Fi Ghanta Charge', hi: 'प्रति घंटा शुल्क', bn: 'প্রতি ঘণ্টা চার্জ', tl: 'Singil Bawat Oras',
    ml: 'മണിക്കൂർ നിരക്ക്', ta: 'மணி நேரக் கட்டணம்', fa: 'هزینه ساعتی', tr: 'Saatlik Ücret', fr: 'Tarif horaire', es: 'Tarifa por hora', ru: 'Оплата в час', zh: '每小时费用',
  },
  'Opening Time': {
    ar: 'وقت الافتتاح', ur: 'کھلنے کا وقت', ur_roman: 'Khulne Ka Waqt', hi: 'खुलने का समय', bn: 'খোলার সময়', tl: 'Oras ng Pagbubukas',
    ml: 'തുറക്കുന്ന സമയം', ta: 'திறக்கும் நேரம்', fa: 'ساعت شروع', tr: 'Açılış Saati', fr: 'Heure d’ouverture', es: 'Hora de apertura', ru: 'Время открытия', zh: '营业开始',
  },
  'Closing Time': {
    ar: 'وقت الإغلاق', ur: 'بند ہونے کا وقت', ur_roman: 'Band Hone Ka Waqt', hi: 'बंद होने का समय', bn: 'বন্ধের সময়', tl: 'Oras ng Pagsasara',
    ml: 'അടയ്ക്കുന്ന സമയം', ta: 'மூடும் நேரம்', fa: 'ساعت پایان', tr: 'Kapanış Saati', fr: 'Heure de fermeture', es: 'Hora de cierre', ru: 'Время закрытия', zh: '营业结束',
  },
  'Cash': {
    ar: 'نقداً', ur: 'نقد', ur_roman: 'Cash', hi: 'नकद', bn: 'নগদ', tl: 'Cash',
    ml: 'ക്യാഷ്', ta: 'ரொக்கம்', fa: 'نقدی', tr: 'Nakit', fr: 'Espèces', es: 'Efectivo', ru: 'Наличные', zh: '现金',
  },
  'Card': {
    ar: 'بطاقة', ur: 'کارڈ', ur_roman: 'Card', hi: 'कार्ड', bn: 'কার্ড', tl: 'Card',
    ml: 'കാർഡ്', ta: 'கார்டு', fa: 'کارت', tr: 'Kart', fr: 'Carte', es: 'Tarjeta', ru: 'Карта', zh: '银行卡',
  },
  'Cash In Hand': {
    ar: 'النقد باليد', ur: 'ہاتھ میں نقد رقم', ur_roman: 'Haath Mein Cash', hi: 'हाथ में नकद', bn: 'হাতে নগদ', tl: 'Cash sa Kamay',
    ml: 'കൈയിലുള്ള പണം', ta: 'கையில் உள்ள பணம்', fa: 'وجه نقد در دست', tr: 'Eldeki Nakit', fr: 'Espèces en main', es: 'Efectivo en mano', ru: 'Наличные на руках', zh: '手持现金',
  },
  'Order Details': {
    ar: 'تفاصيل الطلب', ur: 'آرڈر کی تفصیلات', ur_roman: 'Order Ki Tafseelat', hi: 'ऑर्डर विवरण', bn: 'অর্ডার বিবরণ', tl: 'Detalye ng Order',
    ml: 'ഓർഡർ വിശദാംശങ്ങൾ', ta: 'ஆர்டர் விவரங்கள்', fa: 'جزئیات سفارش', tr: 'Sipariş Detayları', fr: 'Détails de la commande', es: 'Detalles del pedido', ru: 'Детали заказа', zh: '订单详情',
  },
  'Withdraw History': {
    ar: 'سجل السحب', ur: 'نکالنے کی تاریخ', ur_roman: 'Withdraw History', hi: 'निकासी इतिहास', bn: 'উত্তোলনের ইতিহাস', tl: 'Kasaysayan ng Withdraw',
    ml: 'പിൻവലിക്കൽ ചരിത്രം', ta: 'பணம் எடுத்த வரலாறு', fa: 'سابقه برداشت', tr: 'Para Çekme Geçmişi', fr: 'Historique des retraits', es: 'Historial de retiros', ru: 'История выводов', zh: '提现记录',
  },
  'Customer Ratings & Reviews': {
    ar: 'تقييمات ومراجعات العملاء', ur: 'کسٹمر ریٹنگز اور ریویوز', ur_roman: 'Customer Ratings aur Reviews', hi: 'ग्राहक रेटिंग और समीक्षाएं', bn: 'গ্রাহক রেটিং ও রিভিউ', tl: 'Mga Rating at Review ng Customer',
    ml: 'ഉപഭോക്തൃ റേറ്റിംഗുകളും അവലോകനങ്ങളും', ta: 'வாடிக்கையாளர் மதிப்பீடுகள்', fa: 'امتیازها و نظرات مشتریان', tr: 'Müşteri Puanları & Yorumları', fr: 'Notes et avis clients', es: 'Calificaciones y reseñas', ru: 'Отзывы и оценки клиентов', zh: '客户评分与评价',
  },
  'Remind Me Later (20 min) — I Will Deposit Today': {
    ar: 'ذكرني لاحقاً (20 دقيقة) — سأودع اليوم', ur: 'مجھے بعد میں یاد دلائیں (20 منٹ) — میں آج جمع کروا دوں گا', ur_roman: 'Baad Mein Yaad Dilayein (20 min) — Aaj Jama Karwa Doonga', hi: 'बाद में याद दिलाएं (20 मिनट) — मैं आज जमा कर दूँगा', bn: 'পরে মনে করিয়ে দিন (২০ মিনিট) — আজই জমা দেব', tl: 'Ipaalala Mamaya (20 min) — Magdedeposito Ako Ngayon',
    ml: 'പിന്നീട് ഓർമ്മിപ്പിക്കുക (20 മിനിറ്റ്) — ഇന്ന് നിക്ഷേപിക്കാം', ta: 'பின்னர் நினைவூட்டு (20 நிமி) — இன்று டெபாசிட் செய்வேன்', fa: 'یادآوری در ۲۰ دقیقه — امروز واریز می‌کنم', tr: 'Daha Sonra Hatırlat (20 dk) — Bugün Yatıracağım', fr: 'Me rappeler dans 20 min — Je dépose aujourd’hui', es: 'Recordarme en 20 min — Depositaré hoy', ru: 'Напомнить через 20 мин — оплачу сегодня', zh: '稍后提醒（20 分钟）— 我今天会付款',
  },
  'Company Account': {
    ar: 'حساب الشركة', ur: 'کمپنی اکاؤنٹ', ur_roman: 'Company Account', hi: 'कंपनी खाता', bn: 'কোম্পানি অ্যাকাউন্ট', tl: 'Account ng Kumpanya',
    ml: 'കമ്പനി അക്കൗണ്ട്', ta: 'நிறுவன கணக்கு', fa: 'حساب شرکت', tr: 'Şirket Hesabı', fr: 'Compte société', es: 'Cuenta de la empresa', ru: 'Счёт компании', zh: '公司账户',
  },
  'Company Payment Warning': {
    ar: 'تحذير دفع الشركة', ur: 'کمپنی ادائیگی کی وارننگ', ur_roman: 'Company Payment Warning', hi: 'कंपनी भुगतान चेतावनी', bn: 'কোম্পানি পেমেন্ট সতর্কতা', tl: 'Babala sa Bayad sa Kumpanya',
    ml: 'കമ്പനി പേയ്‌മെന്റ് മുന്നറിയിപ്പ്', ta: 'நிறுவன கட்டண எச்சரிக்கை', fa: 'هشدار پرداخت شرکت', tr: 'Şirket Ödeme Uyarısı', fr: 'Avertissement de paiement', es: 'Aviso de pago a la empresa', ru: 'Предупреждение об оплате', zh: '公司付款警告',
  },
  'Account Blocked — Immediate Settlement Required': {
    ar: 'الحساب محظور — يلزم السداد الفوري', ur: 'اکاؤنٹ بلاک ہے — فوری ادائیگی ضروری ہے', ur_roman: 'Account Block Hai — Furan Payment Jama Karwayein', hi: 'खाता ब्लॉक — तुरंत भुगतान आवश्यक', bn: 'অ্যাকাউন্ট ব্লক — অবিলম্বে পরিশোধ প্রয়োজন', tl: 'Na-block ang Account — Kailangan Agad Magbayad',
    ml: 'അക്കൗണ്ട് ബ്ലോക്ക് ചെയ്തു — ഉടൻ പണമടയ്ക്കുക', ta: 'கணக்கு முடக்கப்பட்டது — உடனே செலுத்தவும்', fa: 'حساب مسدود شد — تسویه فوری الزامی است', tr: 'Hesap Engellendi — Acil Ödeme Gerekli', fr: 'Compte bloqué — Règlement immédiat requis', es: 'Cuenta bloqueada — Pago inmediato requerido', ru: 'Аккаунт заблокирован — требуется срочная оплата', zh: '账号已封禁 — 需立即结清',
  },
  'Account Disabled — Immediate Settlement Required': {
    ar: 'الحساب معطل — يلزم السداد الفوري', ur: 'اکاؤنٹ معطل ہے — فوری ادائیگی ضروری ہے', ur_roman: 'Account Disable Hai — Furan Payment Jama Karwayein', hi: 'खाता निष्क्रिय — तुरंत भुगतान आवश्यक', bn: 'অ্যাকাউন্ট নিষ্ক্রিয় — অবিলম্বে পরিশোধ প্রয়োজন', tl: 'Na-disable ang Account — Kailangan Agad Magbayad',
    ml: 'അക്കൗണ്ട് പ്രവർത്തനരഹിതമാണ് — ഉടൻ പണമടയ്ക്കുക', ta: 'கணக்கு முடக்கப்பட்டது — உடனே செலுத்தவும்', fa: 'حساب غیرفعال شد — تسویه فوری الزامی است', tr: 'Hesap Devre Dışı — Acil Ödeme Gerekli', fr: 'Compte désactivé — Règlement immédiat requis', es: 'Cuenta desactivada — Pago inmediato requerido', ru: 'Аккаунт отключён — требуется срочная оплата', zh: '账号已停用 — 需立即结清',
  },
  'Total Rides': {
    ar: 'إجمالي الرحلات', ur: 'کل رائیڈز', ur_roman: 'Kul Rides', hi: 'कुल राइड्स', bn: 'মোট রাইড', tl: 'Kabuuang Biyahe',
    ml: 'ആകെ റൈഡുകൾ', ta: 'மொத்த பயணங்கள்', fa: 'مجموع سفرها', tr: 'Toplam Yolculuk', fr: 'Total trajets', es: 'Total viajes', ru: 'Всего поездок', zh: '总行程数',
  },
  'Total Orders': {
    ar: 'إجمالي الطلبات', ur: 'کل آرڈرز', ur_roman: 'Kul Orders', hi: 'कुल ऑर्डर', bn: 'মোট অর্ডার', tl: 'Kabuuang Order',
    ml: 'ആകെ ഓർഡറുകൾ', ta: 'மொத்த ஆர்டர்கள்', fa: 'مجموع سفارش‌ها', tr: 'Toplam Sipariş', fr: 'Total commandes', es: 'Total pedidos', ru: 'Всего заказов', zh: '总订单数',
  },
  'Smart Choice Wallet': {
    ar: 'محفظة سمارت تشويس', ur: 'سمارٹ چوائس والٹ', ur_roman: 'Smart Choice Wallet', hi: 'स्मार्ट चॉइस वॉलेट', bn: 'স্মার্ট চয়েস ওয়ালেট', tl: 'Smart Choice Wallet',
    ml: 'സ്മാർട്ട് ചോയ്സ് വാലറ്റ്', ta: 'ஸ்மார்ட் சாய்ஸ் வாலட்', fa: 'کیف پول اسمارت چویس', tr: 'Smart Choice Cüzdan', fr: 'Portefeuille Smart Choice', es: 'Billetera Smart Choice', ru: 'Кошелёк Smart Choice', zh: 'Smart Choice 钱包',
  },
  'Auto Verified': {
    ar: 'تم التحقق تلقائياً', ur: 'آٹو تصدیق شدہ', ur_roman: 'Auto Verified', hi: 'ऑटो सत्यापित', bn: 'স্বয়ংক্রিয় যাচাইকৃত', tl: 'Auto Verified',
    ml: 'ഓട്ടോ പരിശോധിച്ചു', ta: 'தானாக சரிபார்க்கப்பட்டது', fa: 'تایید خودکار', tr: 'Otomatik Doğrulandı', fr: 'Vérifié auto', es: 'Verificado automático', ru: 'Автопроверка', zh: '自动验证',
  },
  'Trade License No.': {
    ar: 'رقم الرخصة التجارية', ur: 'ٹریڈ لائسنس نمبر', ur_roman: 'Trade License No.', hi: 'ट्रेड लाइसेंस नंबर', bn: 'ট্রেড লাইসেন্স নম্বর', tl: 'Numero ng Trade License',
    ml: 'ട്രേഡ് ലൈസൻസ് നമ്പർ', ta: 'வணிக உரிம எண்', fa: 'شماره پروانه کسب', tr: 'Ticaret Sicil No', fr: 'N° de licence commerciale', es: 'N.º de licencia comercial', ru: 'Номер торговой лицензии', zh: '营业执照号',
  },
  'Collect from Customer': {
    ar: 'التحصيل من العميل', ur: 'کسٹمر سے وصول کریں', ur_roman: 'Customer Se Wasool Karein', hi: 'ग्राहक से प्राप्त करें', bn: 'গ্রাহকের কাছ থেকে সংগ্রহ করুন', tl: 'Kolektahin sa Customer',
    ml: 'കസ്റ്റമറിൽ നിന്ന് വാങ്ങുക', ta: 'வாடிக்கையாளரிடம் வசூலிக்கவும்', fa: 'دریافت از مشتری', tr: 'Müşteriden Tahsil Et', fr: 'Encaisser du client', es: 'Cobrar al cliente', ru: 'Получить с клиента', zh: '向客户收取',
  },
  'All Services': {
    ar: 'جميع الخدمات', ur: 'تمام سروسز', ur_roman: 'Tamam Services', hi: 'सभी सेवाएं', bn: 'সব সেবা', tl: 'Lahat ng Serbisyo',
    ml: 'എല്ലാ സേവനങ്ങളും', ta: 'அனைத்து சேவைகளும்', fa: 'همه خدمات', tr: 'Tüm Hizmetler', fr: 'Tous les services', es: 'Todos los servicios', ru: 'Все сервисы', zh: '所有服务',
  },
  'Not added': {
    ar: 'غير مضاف', ur: 'شامل نہیں', ur_roman: 'Shamil Nahi', hi: 'जोड़ा नहीं गया', bn: 'যোগ করা হয়নি', tl: 'Hindi pa idinagdag',
    ml: 'ചേർത്തിട്ടില്ല', ta: 'சேர்க்கப்படவில்லை', fa: 'اضافه نشده', tr: 'Eklenmedi', fr: 'Non ajouté', es: 'No añadido', ru: 'Не добавлено', zh: '未添加',
  },
  'Service Name': {
    ar: 'اسم الخدمة', ur: 'سروس کا نام', ur_roman: 'Service Ka Naam', hi: 'सेवा का नाम', bn: 'সেবার নাম', tl: 'Pangalan ng Serbisyo',
    ml: 'സേവനത്തിന്റെ പേര്', ta: 'சேவையின் பெயர்', fa: 'نام سرویس', tr: 'Hizmet Adı', fr: 'Nom du service', es: 'Nombre del servicio', ru: 'Название услуги', zh: '服务名称',
  },
  'You': {
    ar: 'أنت', ur: 'آپ', ur_roman: 'Aap', hi: 'आप', bn: 'আপনি', tl: 'Ikaw',
    ml: 'നിങ്ങൾ', ta: 'நீங்கள்', fa: 'شما', tr: 'Siz', fr: 'Vous', es: 'Tú', ru: 'Вы', zh: '您',
  },
  'Experience': {
    ar: 'الخبرة', ur: 'تجربہ', ur_roman: 'Tajurba', hi: 'अनुभव', bn: 'অভিজ্ঞতা', tl: 'Karanasan',
    ml: 'പരിചയം', ta: 'அனுபவம்', fa: 'تجربه', tr: 'Deneyim', fr: 'Expérience', es: 'Experiencia', ru: 'Опыт', zh: '经验',
  },
  'Non-Veg': {
    ar: 'غير نباتي', ur: 'نان ویج', ur_roman: 'Non-Veg', hi: 'नॉन-वेज', bn: 'নন-ভেজ', tl: 'Non-Veg',
    ml: 'നോൺ-വെജ്', ta: 'அசைவம்', fa: 'غیرگیاهی', tr: 'Etli', fr: 'Non végétarien', es: 'No vegetariano', ru: 'Не вегетарианское', zh: '荤食',
  },
  'Veg': {
    ar: 'نباتي', ur: 'ویج', ur_roman: 'Veg', hi: 'वेज', bn: 'ভেজ', tl: 'Veg',
    ml: 'വെജ്', ta: 'சைவம்', fa: 'گیاهی', tr: 'Vejetaryen', fr: 'Végétarien', es: 'Vegetariano', ru: 'Вегетарианское', zh: '素食',
  },
  'Mobile Payment': {
    ar: 'الدفع عبر الجوال', ur: 'موبائل ادائیگی', ur_roman: 'Mobile Payment', hi: 'मोबाइल भुगतान', bn: 'মোবাইল পেমেন্ট', tl: 'Mobile Payment',
    ml: 'മൊബൈൽ പേയ്‌മെന്റ്', ta: 'மொபைல் கட்டணம்', fa: 'پرداخت موبایلی', tr: 'Mobil Ödeme', fr: 'Paiement mobile', es: 'Pago móvil', ru: 'Мобильный платёж', zh: '移动支付',
  },
  'Photo': {
    ar: 'صورة', ur: 'تصویر', ur_roman: 'Photo', hi: 'फोटो', bn: 'ছবি', tl: 'Larawan',
    ml: 'ഫോട്ടോ', ta: 'புகைப்படம்', fa: 'عکس', tr: 'Fotoğraf', fr: 'Photo', es: 'Foto', ru: 'Фото', zh: '照片',
  },
  'Partner Share': {
    ar: 'حصة الشريك', ur: 'پارٹنر کا حصہ', ur_roman: 'Partner Hissa', hi: 'पार्टनर हिस्सा', bn: 'পার্টনারের অংশ', tl: 'Bahagi ng Partner',
    ml: 'പാർട്ണർ വിഹിതം', ta: 'பார்ட்னர் பங்கு', fa: 'سهم همکار', tr: 'İş Ortağı Payı', fr: 'Part du partenaire', es: 'Parte del socio', ru: 'Доля партнёра', zh: '合作伙伴分成',
  },
  'More Docs Requested': {
    ar: 'مطلوب مستندات إضافية', ur: 'مزید دستاویزات درکار', ur_roman: 'Mazeed Docs Darkaar', hi: 'और दस्तावेज़ मांगे गए', bn: 'আরও নথি প্রয়োজন', tl: 'Higit Pang Dokumento ang Kailangan',
    ml: 'കൂടുതൽ രേഖകൾ ആവശ്യപ്പെട്ടു', ta: 'கூடுதல் ஆவணங்கள் தேவை', fa: 'مدارک بیشتری درخواست شده', tr: 'Ek Belge Talep Edildi', fr: 'Documents supplémentaires requis', es: 'Se solicitan más documentos', ru: 'Запрошены доп. документы', zh: '需补充材料',
  },
  'Uploaded Documents - Photos': {
    ar: 'المستندات المرفوعة - الصور', ur: 'اپ لوڈ شدہ دستاویزات - تصاویر', ur_roman: 'Upload Shuda Documents - Photos', hi: 'अपलोड किए गए दस्तावेज़ - फ़ोटो', bn: 'আপলোডকৃত নথি - ছবি', tl: 'Mga Na-upload na Dokumento',
    ml: 'അപ്‌ലോഡ് ചെയ്ത രേഖകൾ', ta: 'பதிவேற்றிய ஆவணங்கள்', fa: 'مدارک بارگذاری‌شده', tr: 'Yüklenen Belgeler', fr: 'Documents téléchargés', es: 'Documentos subidos', ru: 'Загруженные документы', zh: '已上传证件照片',
  },
  'Download Document': {
    ar: 'تنزيل المستند', ur: 'دستاویز ڈاؤن لوڈ کریں', ur_roman: 'Document Download Karein', hi: 'दस्तावेज़ डाउनलोड करें', bn: 'নথি ডাউনলোড করুন', tl: 'I-download ang Dokumento',
    ml: 'രേഖ ഡൗൺലോഡ് ചെയ്യുക', ta: 'ஆவணத்தைப் பதிவிறக்குக', fa: 'دانلود مدرک', tr: 'Belgeyi İndir', fr: 'Télécharger le document', es: 'Descargar documento', ru: 'Скачать документ', zh: '下载文件',
  },
  'Upload Photo': {
    ar: 'رفع صورة', ur: 'تصویر اپ لوڈ کریں', ur_roman: 'Photo Upload Karein', hi: 'फोटो अपलोड करें', bn: 'ছবি আপলোড করুন', tl: 'Mag-upload ng Larawan',
    ml: 'ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യുക', ta: 'புகைப்படம் பதிவேற்று', fa: 'بارگذاری عکس', tr: 'Fotoğraf Yükle', fr: 'Télécharger une photo', es: 'Subir foto', ru: 'Загрузить фото', zh: '上传照片',
  },
  'Select Method': {
    ar: 'اختر الطريقة', ur: 'طریقہ منتخب کریں', ur_roman: 'Tariqa Chunein', hi: 'तरीका चुनें', bn: 'পদ্ধতি নির্বাচন করুন', tl: 'Piliin ang Paraan',
    ml: 'രീതി തിരഞ്ഞെടുക്കുക', ta: 'முறையைத் தேர்ந்தெடுக்கவும்', fa: 'انتخاب روش', tr: 'Yöntem Seçin', fr: 'Choisir la méthode', es: 'Seleccionar método', ru: 'Выберите способ', zh: '选择方式',
  },
  'Report Accident': {
    ar: 'الإبلاغ عن حادث', ur: 'حادثے کی اطلاع دیں', ur_roman: 'Haadse Ki Report Karein', hi: 'दुर्घटना की रिपोर्ट करें', bn: 'দুর্ঘটনার রিপোর্ট করুন', tl: 'I-report ang Aksidente',
    ml: 'അപകടം റിപ്പോർട്ട് ചെയ്യുക', ta: 'விபத்தை புகாரளி', fa: 'گزارش تصادف', tr: 'Kaza Bildir', fr: 'Signaler un accident', es: 'Reportar accidente', ru: 'Сообщить об аварии', zh: '报告事故',
  },
  'Total Hours': {
    ar: 'إجمالي الساعات', ur: 'کل گھنٹے', ur_roman: 'Kul Ghantay', hi: 'कुल घंटे', bn: 'মোট ঘণ্টা', tl: 'Kabuuang Oras',
    ml: 'ആകെ മണിക്കൂർ', ta: 'மொத்த மணி நேரம்', fa: 'مجموع ساعات', tr: 'Toplam Saat', fr: 'Total d’heures', es: 'Horas totales', ru: 'Всего часов', zh: '总时长',
  },
  'Total KM': {
    ar: 'إجمالي المسافة (كم)', ur: 'کل کلومیٹر', ur_roman: 'Kul KM', hi: 'कुल किमी', bn: 'মোট কিমি', tl: 'Kabuuang KM',
    ml: 'ആകെ കിലോമീറ്റർ', ta: 'மொத்த கி.மீ', fa: 'مجموع کیلومتر', tr: 'Toplam KM', fr: 'Total KM', es: 'KM totales', ru: 'Всего км', zh: '总里程',
  },
  'Delivery by Smart Choice Rider': {
    ar: 'التوصيل بواسطة مندوب سمارت تشويس', ur: 'سمارٹ چوائس رائیڈر کے ذریعے ڈیلیوری', ur_roman: 'Smart Choice Rider Se Delivery', hi: 'स्मार्ट चॉइस राइडर द्वारा डिलीवरी', bn: 'স্মার্ট চয়েস রাইডার দ্বারা ডেলিভারি', tl: 'Delivery ng Smart Choice Rider',
    ml: 'സ്മാർട്ട് ചോയ്സ് റൈഡർ വഴി ഡെലിവറി', ta: 'ஸ்மார்ட் சாய்ஸ் ரைடர் மூலம் டெலிவரி', fa: 'تحویل توسط پیک اسمارت چویس', tr: 'Smart Choice Kurye ile Teslimat', fr: 'Livraison par livreur Smart Choice', es: 'Entrega por repartidor Smart Choice', ru: 'Доставка курьером Smart Choice', zh: 'Smart Choice 骑手配送',
  },
  'Pickup by Customer': {
    ar: 'استلام بواسطة العميل', ur: 'کسٹمر خود وصول کرے گا', ur_roman: 'Customer Khud Pick Karega', hi: 'ग्राहक द्वारा स्वयं पिकअप', bn: 'গ্রাহকের মাধ্যমে পিকআপ', tl: 'Pickup ng Customer',
    ml: 'ഉപഭോക്താവ് നേരിട്ട് എടുക്കുന്നു', ta: 'வாடிக்கையாளர் நேரில் பெறுவார்', fa: 'دریافت حضوری توسط مشتری', tr: 'Müşteri Tarafından Teslim Alma', fr: 'Retrait par le client', es: 'Recogida por el cliente', ru: 'Самовывоз клиентом', zh: '客户自取',
  },
  'Wallet Order Ledger': {
    ar: 'سجل طلبات المحفظة', ur: 'والٹ آرڈر کھاتہ', ur_roman: 'Wallet Order Ledger', hi: 'वॉलेट ऑर्डर खाता', bn: 'ওয়ালেট অর্ডার খাতা', tl: 'Ledger ng Wallet Order',
    ml: 'വാലറ്റ് ഓർഡർ ലെഡ്ജർ', ta: 'வாலட் ஆர்டர் கணக்கு', fa: 'دفتر حساب سفارش‌های کیف پول', tr: 'Cüzdan Sipariş Defteri', fr: 'Grand livre du portefeuille', es: 'Registro de pedidos de billetera', ru: 'Журнал заказов кошелька', zh: '钱包订单账本',
  },
  'Stock Qty': {
    ar: 'الكمية المتوفرة', ur: 'اسٹاک تعداد', ur_roman: 'Stock Tadad', hi: 'स्टॉक मात्रा', bn: 'স্টক পরিমাণ', tl: 'Dami ng Stock',
    ml: 'സ്റ്റോക്ക് അളവ്', ta: 'இருப்பு அளவு', fa: 'موجودی انبار', tr: 'Stok Miktarı', fr: 'Quantité en stock', es: 'Cantidad en stock', ru: 'Количество на складе', zh: '库存数量',
  },
  'Loading... Please Wait...': {
    ar: 'جاري التحميل... يرجى الانتظار...', ur: 'لوڈ ہو رہا ہے... براہ کرم انتظار کریں...', ur_roman: 'Load ho raha hai... Intezaar karein...', hi: 'लोड हो रहा है... कृपया प्रतीक्षा करें...', bn: 'লোড হচ্ছে... অনুগ্রহ করে অপেক্ষা করুন...', tl: 'Nilo-load... Pakihintay...',
    ml: 'ലോഡ് ചെയ്യുന്നു... ദയവായി കാത്തിരിക്കുക...', ta: 'ஏற்றப்படுகிறது... காத்திருக்கவும்...', fa: 'در حال بارگذاری... لطفاً صبر کنید...', tr: 'Yükleniyor... Lütfen Bekleyin...', fr: 'Chargement... Veuillez patienter...', es: 'Cargando... Por favor espera...', ru: 'Загрузка... Пожалуйста, подождите...', zh: '加载中…请稍候…',
  },
  'Apple Pay': {
    ar: 'Apple Pay', ur: 'Apple Pay', ur_roman: 'Apple Pay', hi: 'Apple Pay', bn: 'Apple Pay', tl: 'Apple Pay',
    ml: 'Apple Pay', ta: 'Apple Pay', fa: 'Apple Pay', tr: 'Apple Pay', fr: 'Apple Pay', es: 'Apple Pay', ru: 'Apple Pay', zh: 'Apple Pay',
  },
  'Bank Account / IBAN': {
    ar: 'الحساب البنكي / IBAN', ur: 'بینک اکاؤنٹ / IBAN', ur_roman: 'Bank Account / IBAN', hi: 'बैंक खाता / IBAN', bn: 'ব্যাংক অ্যাকাউন্ট / IBAN', tl: 'Bank Account / IBAN',
    ml: 'ബാങ്ക് അക്കൗണ്ട് / IBAN', ta: 'வங்கிக் கணக்கு / IBAN', fa: 'حساب بانکی / شبا', tr: 'Banka Hesabı / IBAN', fr: 'Compte bancaire / IBAN', es: 'Cuenta bancaria / IBAN', ru: 'Банковский счёт / IBAN', zh: '银行账号 / IBAN',
  },
  'Bank Account': {
    ar: 'حساب بنكي', ur: 'بینک اکاؤنٹ', ur_roman: 'Bank Account', hi: 'बैंक खाता', bn: 'ব্যাংক অ্যাকাউন্ট', tl: 'Bank Account',
    ml: 'ബാങ്ക് അക്കൗണ്ട്', ta: 'வங்கிக் கணக்கு', fa: 'حساب بانکی', tr: 'Banka Hesabı', fr: 'Compte bancaire', es: 'Cuenta bancaria', ru: 'Банковский счёт', zh: '银行账户',
  },
  'Paid Out': {
    ar: 'تم الصرف', ur: 'ادا شدہ', ur_roman: 'Ada Shuda', hi: 'भुगतान किया गया', bn: 'পরিশোধিত', tl: 'Nabayaran Na',
    ml: 'നൽകി', ta: 'செலுத்தப்பட்டது', fa: 'پرداخت‌شده', tr: 'Ödendi', fr: 'Payé', es: 'Pagado', ru: 'Выплачено', zh: '已支付',
  },
  'Remaining': {
    ar: 'المتبقي', ur: 'بقیہ', ur_roman: 'Baaqi', hi: 'शेष', bn: 'বাকি', tl: 'Natitira',
    ml: 'ബാക്കിയുള്ളത്', ta: 'மீதமுள்ளது', fa: 'باقی‌مانده', tr: 'Kalan', fr: 'Restant', es: 'Restante', ru: 'Остаток', zh: '剩余',
  },
  'In Progress': {
    ar: 'قيد التنفيذ', ur: 'جاری ہے', ur_roman: 'Jari Hai', hi: 'प्रगति में', bn: 'চলমান', tl: 'Isinasagawa',
    ml: 'പുരോഗമിക്കുന്നു', ta: 'நடைபெற்று வருகிறது', fa: 'در حال انجام', tr: 'Devam Ediyor', fr: 'En cours', es: 'En curso', ru: 'В процессе', zh: '进行中',
  },
  'Balance to Pay': {
    ar: 'الرصيد المستحق للدفع', ur: 'واجب الادا رقم', ur_roman: 'Ada Karne Ki Raqam', hi: 'बकाया राशि', bn: 'পরিশোধযোগ্য ব্যালেন্স', tl: 'Balanse na Babayaran',
    ml: 'അടയ്ക്കാനുള്ള ബാക്കി', ta: 'செலுத்த வேண்டிய நிலுவை', fa: 'مبلغ قابل پرداخت', tr: 'Ödenecek Bakiye', fr: 'Solde à payer', es: 'Saldo a pagar', ru: 'К оплате', zh: '待付余额',
  },
  'ID Expiry Date': {
    ar: 'تاريخ انتهاء الهوية', ur: 'شناختی کارڈ کی میعاد ختم ہونے کی تاریخ', ur_roman: 'ID Expiry Date', hi: 'पहचान पत्र की समाप्ति तिथि', bn: 'পরিচয়পত্রের মেয়াদ', tl: 'Petsa ng Pag-expire ng ID',
    ml: 'ID കാലാവധി തീരുന്ന തീയതി', ta: 'அடையாள அட்டை காலாவதி தேதி', fa: 'تاریخ انقضای کارت شناسایی', tr: 'Kimlik Geçerlilik Tarihi', fr: 'Date d’expiration de la pièce', es: 'Fecha de caducidad del ID', ru: 'Срок действия удостоверения', zh: '证件有效期',
  },
  'Nationality': {
    ar: 'الجنسية', ur: 'قومیت', ur_roman: 'Qoumiyat', hi: 'राष्ट्रीयता', bn: 'জাতীয়তা', tl: 'Nasyonalidad',
    ml: 'പൗരത്വം', ta: 'தேசியம்', fa: 'ملیت', tr: 'Uyruk', fr: 'Nationalité', es: 'Nacionalidad', ru: 'Гражданство', zh: '国籍',
  },
  'Total Earning': {
    ar: 'إجمالي الأرباح', ur: 'کل کمائی', ur_roman: 'Kul Kamai', hi: 'कुल कमाई', bn: 'মোট আয়', tl: 'Kabuuang Kita',
    ml: 'ആകെ വരുമാനം', ta: 'மொத்த வருமானம்', fa: 'مجموع درآمد', tr: 'Toplam Kazanç', fr: 'Gains totaux', es: 'Ganancias totales', ru: 'Общий доход', zh: '总收入',
  },
  'Today Earning': {
    ar: 'أرباح اليوم', ur: 'آج کی کمائی', ur_roman: 'Aaj Ki Kamai', hi: 'आज की कमाई', bn: 'আজকের আয়', tl: 'Kita Ngayon',
    ml: 'ഇന്നത്തെ വരുമാനം', ta: 'இன்றைய வருமானம்', fa: 'درآمد امروز', tr: 'Bugünkü Kazanç', fr: 'Gains du jour', es: 'Ganancias de hoy', ru: 'Доход за сегодня', zh: '今日收入',
  },
  'Settings': {
    ar: 'الإعدادات', ur: 'سیٹنگز', ur_roman: 'Settings', hi: 'सेटिंग्स', bn: 'সেটিংস', tl: 'Mga Setting',
    ml: 'ക്രമീകരണങ്ങൾ', ta: 'அமைப்புகள்', fa: 'تنظیمات', tr: 'Ayarlar', fr: 'Paramètres', es: 'Ajustes', ru: 'Настройки', zh: '设置',
  },
  'Book Now': {
    ar: 'احجز الآن', ur: 'ابھی بک کریں', ur_roman: 'Abhi Book Karein', hi: 'अभी बुक करें', bn: 'এখনই বুক করুন', tl: 'Mag-book Ngayon',
    ml: 'ഇപ്പോൾ ബുക്ക് ചെയ്യുക', ta: 'இப்போது முன்பதிவு செய்', fa: 'رزرو فوری', tr: 'Hemen Rezerve Et', fr: 'Réserver maintenant', es: 'Reservar ahora', ru: 'Забронировать', zh: '立即预订',
  },
  'Order Now': {
    ar: 'اطلب الآن', ur: 'ابھی آرڈر کریں', ur_roman: 'Abhi Order Karein', hi: 'अभी ऑर्डर करें', bn: 'এখনই অর্ডার করুন', tl: 'Mag-order Ngayon',
    ml: 'ഇപ്പോൾ ഓർഡർ ചെയ്യുക', ta: 'இப்போது ஆர்டர் செய்', fa: 'سفارش فوری', tr: 'Hemen Sipariş Ver', fr: 'Commander maintenant', es: 'Pedir ahora', ru: 'Заказать сейчас', zh: '立即下单',
  },
  'Checkout': {
    ar: 'إتمام الطلب', ur: 'چیک آؤٹ', ur_roman: 'Checkout', hi: 'चेकआउट', bn: 'চেকআউট', tl: 'Checkout',
    ml: 'ചെക്കൗട്ട്', ta: 'செக்அவுட்', fa: 'تکمیل خرید', tr: 'Ödeme', fr: 'Commander', es: 'Finalizar pedido', ru: 'Оформить заказ', zh: '去结算',
  },
  'Place Order': {
    ar: 'تأكيد الطلب', ur: 'آرڈر کریں', ur_roman: 'Order Karein', hi: 'ऑर्डर दें', bn: 'অর্ডার দিন', tl: 'I-place ang Order',
    ml: 'ഓർഡർ നൽകുക', ta: 'ஆர்டர் செய்', fa: 'ثبت سفارش', tr: 'Siparişi Ver', fr: 'Passer la commande', es: 'Realizar pedido', ru: 'Оформить заказ', zh: '提交订单',
  },
  'Confirm Order': {
    ar: 'تأكيد الطلب', ur: 'آرڈر کنفرم کریں', ur_roman: 'Order Confirm Karein', hi: 'ऑर्डर कन्फर्म करें', bn: 'অর্ডার নিশ্চিত করুন', tl: 'Kumpirmahin ang Order',
    ml: 'ഓർഡർ ഉറപ്പാക്കുക', ta: 'ஆர்டரை உறுதி செய்', fa: 'تایید سفارش', tr: 'Siparişi Onayla', fr: 'Confirmer la commande', es: 'Confirmar pedido', ru: 'Подтвердить заказ', zh: '确认订单',
  },
  'Accept Order': {
    ar: 'قبول الطلب', ur: 'آرڈر قبول کریں', ur_roman: 'Order Accept Karein', hi: 'ऑर्डर स्वीकार करें', bn: 'অর্ডার গ্রহণ করুন', tl: 'Tanggapin ang Order',
    ml: 'ഓർഡർ സ്വീകരിക്കുക', ta: 'ஆர்டரை ஏற்றுக்கொள்', fa: 'پذیرش سفارش', tr: 'Siparişi Kabul Et', fr: 'Accepter la commande', es: 'Aceptar pedido', ru: 'Принять заказ', zh: '接受订单',
  },
  'Apply': {
    ar: 'تطبيق', ur: 'لاگو کریں', ur_roman: 'Apply Karein', hi: 'लागू करें', bn: 'প্রয়োগ করুন', tl: 'Ilapat',
    ml: 'പ്രയോഗിക്കുക', ta: 'பயன்படுத்து', fa: 'اعمال', tr: 'Uygula', fr: 'Appliquer', es: 'Aplicar', ru: 'Применить', zh: '应用',
  },
  'Clear': {
    ar: 'مسح', ur: 'صاف کریں', ur_roman: 'Saaf Karein', hi: 'साफ़ करें', bn: 'মুছুন', tl: 'I-clear',
    ml: 'മായ്ക്കുക', ta: 'அழி', fa: 'پاک کردن', tr: 'Temizle', fr: 'Effacer', es: 'Limpiar', ru: 'Очистить', zh: '清除',
  },
  'Search': {
    ar: 'بحث', ur: 'تلاش کریں', ur_roman: 'Talaash Karein', hi: 'खोजें', bn: 'অনুসন্ধান', tl: 'Hanapin',
    ml: 'തിരയുക', ta: 'தேடு', fa: 'جستجو', tr: 'Ara', fr: 'Rechercher', es: 'Buscar', ru: 'Поиск', zh: '搜索',
  },
  'Filter': {
    ar: 'تصفية', ur: 'فلٹر', ur_roman: 'Filter', hi: 'फ़िल्टर', bn: 'ফিল্টার', tl: 'Filter',
    ml: 'ഫിൽട്ടർ', ta: 'வடிகட்டி', fa: 'فیلتر', tr: 'Filtrele', fr: 'Filtrer', es: 'Filtrar', ru: 'Фильтр', zh: '筛选',
  },
  'Reviews': {
    ar: 'التقييمات', ur: 'ریویوز', ur_roman: 'Reviews', hi: 'समीक्षाएं', bn: 'রিভিউ', tl: 'Mga Review',
    ml: 'അവലോകനങ്ങൾ', ta: 'மதிப்புரைகள்', fa: 'نظرات', tr: 'Yorumlar', fr: 'Avis', es: 'Reseñas', ru: 'Отзывы', zh: '评价',
  },
  'About': {
    ar: 'حول', ur: 'تفصیل', ur_roman: 'Tafseel', hi: 'जानकारी', bn: 'সম্পর্কে', tl: 'Tungkol',
    ml: 'വിവരങ്ങൾ', ta: 'பற்றி', fa: 'درباره', tr: 'Hakkında', fr: 'À propos', es: 'Acerca de', ru: 'О сервисе', zh: '关于',
  },
  'Catalog': {
    ar: 'الكتالوج', ur: 'کیٹلاگ', ur_roman: 'Catalog', hi: 'कैटलॉग', bn: 'ক্যাটালগ', tl: 'Katalogo',
    ml: 'കാറ്റലോഗ്', ta: 'பட்டியல்', fa: 'کاتالوگ', tr: 'Katalog', fr: 'Catalogue', es: 'Catálogo', ru: 'Каталог', zh: '目录',
  },
  'Products': {
    ar: 'المنتجات', ur: 'مصنوعات', ur_roman: 'Products', hi: 'उत्पाद', bn: 'পণ্য', tl: 'Mga Produkto',
    ml: 'ഉൽപ്പന്നങ്ങൾ', ta: 'தயாரிப்புகள்', fa: 'محصولات', tr: 'Ürünler', fr: 'Produits', es: 'Productos', ru: 'Товары', zh: '商品',
  },
  'Packages': {
    ar: 'الباقات', ur: 'پیکجز', ur_roman: 'Packages', hi: 'पैकेज', bn: 'প্যাকেজ', tl: 'Mga Package',
    ml: 'പാക്കേജുകൾ', ta: 'தொகுப்புகள்', fa: 'پکیج‌ها', tr: 'Paketler', fr: 'Forfaits', es: 'Paquetes', ru: 'Пакеты', zh: '套餐',
  },
  'Schedule': {
    ar: 'الجدول', ur: 'شیڈول', ur_roman: 'Schedule', hi: 'समय-सारणी', bn: 'সময়সূচী', tl: 'Iskedyul',
    ml: 'സമയക്രമം', ta: 'அட்டவணை', fa: 'زمان‌بندی', tr: 'Program', fr: 'Calendrier', es: 'Horario', ru: 'Расписание', zh: '日程',
  },
  'Notes': {
    ar: 'ملاحظات', ur: 'نوٹس', ur_roman: 'Notes', hi: 'नोट्स', bn: 'নোট', tl: 'Mga Tala',
    ml: 'കുറിപ്പുകൾ', ta: 'குறிப்புகள்', fa: 'یادداشت‌ها', tr: 'Notlar', fr: 'Notes', es: 'Notas', ru: 'Заметки', zh: '备注',
  },
  'Phone': {
    ar: 'الهاتف', ur: 'فون', ur_roman: 'Phone', hi: 'फ़ोन', bn: 'ফোন', tl: 'Telepono',
    ml: 'ഫോൺ', ta: 'தொலைபேசி', fa: 'تلفن', tr: 'Telefon', fr: 'Téléphone', es: 'Teléfono', ru: 'Телефон', zh: '电话',
  },
  'Address': {
    ar: 'العنوان', ur: 'پتہ', ur_roman: 'Pata', hi: 'पता', bn: 'ঠিকানা', tl: 'Address',
    ml: 'വിലാസം', ta: 'முகவரி', fa: 'آدرس', tr: 'Adres', fr: 'Adresse', es: 'Dirección', ru: 'Адрес', zh: '地址',
  },
  'Browse & Checkout': {
    ar: 'التصفح والدفع', ur: 'دیکھیں اور چیک آؤٹ کریں', ur_roman: 'Browse aur Checkout', hi: 'ब्राउज़ और चेकआउट', bn: 'ব্রাউজ ও চেকআউট', tl: 'Mag-browse at Mag-checkout',
    ml: 'ബ്രൗസ് & ചെക്കൗട്ട്', ta: 'உலாவல் & செக்அவுட்', fa: 'مرور و پرداخت', tr: 'Göz At & Öde', fr: 'Parcourir et commander', es: 'Explorar y pagar', ru: 'Каталог и оплата', zh: '浏览与结算',
  },
  'Wallet & Profile': {
    ar: 'المحفظة والملف الشخصي', ur: 'والٹ اور پروفائل', ur_roman: 'Wallet aur Profile', hi: 'वॉलेट और प्रोफ़ाइल', bn: 'ওয়ালেট ও প্রোফাইল', tl: 'Wallet at Profile',
    ml: 'വാലറ്റും പ്രൊഫൈലും', ta: 'வாலட் & சுயவிவரம்', fa: 'کیف پول و پروفایل', tr: 'Cüzdan ve Profil', fr: 'Portefeuille et Profil', es: 'Billetera y Perfil', ru: 'Кошелёк и профиль', zh: '钱包与资料',
  },
  'Hide Map': {
    ar: 'إخفاء الخريطة', ur: 'میپ چھپائیں', ur_roman: 'Map Chhupayein', hi: 'मैप छिपाएं', bn: 'ম্যাপ লুকান', tl: 'Itago ang Mapa',
    ml: 'മാപ്പ് മറയ്ക്കുക', ta: 'வரைபடத்தை மறை', fa: 'پنهان کردن نقشه', tr: 'Haritayı Gizle', fr: 'Masquer la carte', es: 'Ocultar mapa', ru: 'Скрыть карту', zh: '隐藏地图',
  },
  'Live Map': {
    ar: 'الخريطة المباشرة', ur: 'لائیو میپ', ur_roman: 'Live Map', hi: 'लाइव मैप', bn: 'লাইভ ম্যাপ', tl: 'Live Map',
    ml: 'ലൈവ് മാപ്പ്', ta: 'நேரடி வரைபடம்', fa: 'نقشه زنده', tr: 'Canlı Harita', fr: 'Carte en direct', es: 'Mapa en vivo', ru: 'Живая карта', zh: '实时地图',
  },
  'Opening Smart Choice Marketplace...': {
    ar: 'جاري فتح سوق سمارت تشويس...', ur: 'سمارٹ چوائس مارکیٹ پلیس کھل رہی ہے...', ur_roman: 'Smart Choice Marketplace khul rahi hai...', hi: 'स्मार्ट चॉइस मार्केटप्लेस खुल रहा है...', bn: 'স্মার্ট চয়েস মার্কেটপ্লেস খোলা হচ্ছে...', tl: 'Binubuksan ang Smart Choice Marketplace...',
    ml: 'സ്മാർട്ട് ചോയ്സ് മാർക്കറ്റ്പ്ലേസ് തുറക്കുന്നു...', ta: 'ஸ்மார்ட் சாய்ஸ் சந்தை திறக்கிறது...', fa: 'در حال باز کردن بازار اسمارت چویس...', tr: 'Smart Choice Pazaryeri Açılıyor...', fr: 'Ouverture de Smart Choice Marketplace...', es: 'Abriendo Smart Choice Marketplace...', ru: 'Открытие маркетплейса Smart Choice...', zh: '正在打开 Smart Choice 商城...',
  },
  'Marketplace Orders & Delivery Boy Status': {
    ar: 'طلبات السوق وحالة مندوب التوصيل', ur: 'مارکیٹ پلیس آرڈرز اور ڈیلیوری بوائے اسٹیٹس', ur_roman: 'Marketplace Orders aur Delivery Boy Status', hi: 'मार्केटप्लेस ऑर्डर और डिलीवरी बॉय स्थिति', bn: 'মার্কেটপ্লেস অর্ডার ও ডেলিভারি বয় অবস্থা', tl: 'Mga Order sa Marketplace at Status ng Rider',
    ml: 'മാർക്കറ്റ്പ്ലേസ് ഓർഡറുകളും ഡെലിവറി ബോയ് നിലയും', ta: 'சந்தை ஆர்டர்கள் & டெலிவரி நபர் நிலை', fa: 'سفارش‌های بازار و وضعیت پیک', tr: 'Pazaryeri Siparişleri ve Kurye Durumu', fr: 'Commandes Marketplace et statut du livreur', es: 'Pedidos del Marketplace y estado del repartidor', ru: 'Заказы маркетплейса и статус курьера', zh: '商城订单与骑手状态',
  },
  'Loading Manager Portal...': {
    ar: 'جاري تحميل بوابة المدير...', ur: 'مینیجر پورٹل لوڈ ہو رہا ہے...', ur_roman: 'Manager Portal load ho raha hai...', hi: 'मैनेजर पोर्टल लोड हो रहा है...', bn: 'ম্যানেজার পোর্টাল লোড হচ্ছে...', tl: 'Nilo-load ang Manager Portal...',
    ml: 'മാനേജർ പോർട്ടൽ ലോഡ് ചെയ്യുന്നു...', ta: 'மேலாளர் தளம் ஏற்றப்படுகிறது...', fa: 'در حال بارگذاری پنل مدیر...', tr: 'Yönetici Portalı Yükleniyor...', fr: 'Chargement du portail Manager...', es: 'Cargando portal de Gerente...', ru: 'Загрузка портала менеджера...', zh: '正在加载经理门户...',
  },
  'Loading Admin Portal...': {
    ar: 'جاري تحميل بوابة الإدارة...', ur: 'ایڈمن پورٹل لوڈ ہو رہا ہے...', ur_roman: 'Admin Portal load ho raha hai...', hi: 'एडमिन पोर्टल लोड हो रहा है...', bn: 'অ্যাডমিন পোর্টাল লোড হচ্ছে...', tl: 'Nilo-load ang Admin Portal...',
    ml: 'അഡ്മിൻ പോർട്ടൽ ലോഡ് ചെയ്യുന്നു...', ta: 'நிர்வாக தளம் ஏற்றப்படுகிறது...', fa: 'در حال بارگذاری پنل ادمین...', tr: 'Admin Portalı Yükleniyor...', fr: 'Chargement du portail Admin...', es: 'Cargando portal Admin...', ru: 'Загрузка панели администратора...', zh: '正在加载管理门户...',
  },
  'Transaction Ref / Bank Note (optional)': {
    ar: 'رقم المرجع / ملاحظة التحويل (اختياري)', ur: 'ٹرانزیکشن ریفرنس / بینک نوٹ (اختیاری)', ur_roman: 'Transaction Ref / Bank Note (optional)', hi: 'लेनदेन संदर्भ / बैंक नोट (वैकल्पिक)', bn: 'লেনদেন রেফারেন্স / ব্যাংক নোট (ঐচ্ছিক)', tl: 'Transaction Ref / Bank Note (opsyonal)',
    ml: 'ട്രാൻസാക്ഷൻ റഫറൻസ് / ബാങ്ക് കുറിപ്പ്', ta: 'பரிவர்த்தனை எண் / குறிப்பு (விருப்பம்)', fa: 'شماره پیگیری / توضیح تراکنش (اختیاری)', tr: 'İşlem Referansı / Banka Notu (isteğe bağlı)', fr: 'Référence transaction / Note (optionnel)', es: 'Referencia / Nota bancaria (opcional)', ru: 'Номер транзакции / примечание', zh: '交易参考号/银行备注（可选）',
  },
  'Bonus': {
    ar: 'المكافآت', ur: 'بونس', ur_roman: 'Bonus', hi: 'बोनस', bn: 'বোনাস', tl: 'Bonus',
    ml: 'ബോണസ്', ta: 'போனஸ்', fa: 'پاداش', tr: 'Bonus', fr: 'Bonus', es: 'Bonos', ru: 'Бонусы', zh: '奖金',
  },
  'Messages': {
    ar: 'الرسائل', ur: 'پیغامات', ur_roman: 'Paighamat', hi: 'संदेश', bn: 'বার্তা', tl: 'Mga Mensahe',
    ml: 'സന്ദേശങ്ങൾ', ta: 'செய்திகள்', fa: 'پیام‌ها', tr: 'Mesajlar', fr: 'Messages', es: 'Mensajes', ru: 'Сообщения', zh: '消息',
  },
  'Profile & QR': {
    ar: 'الملف الشخصي و QR', ur: 'پروفائل اور QR', ur_roman: 'Profile aur QR', hi: 'प्रोफ़ाइल और QR', bn: 'প্রোফাইল ও QR', tl: 'Profile at QR',
    ml: 'പ്രൊഫൈലും QR ഉം', ta: 'சுயவிவரம் & QR', fa: 'پروفایل و QR', tr: 'Profil & QR', fr: 'Profil & QR', es: 'Perfil y QR', ru: 'Профиль и QR', zh: '资料与二维码',
  },
  'Past Orders': {
    ar: 'الطلبات السابقة', ur: 'پچھلے آرڈرز', ur_roman: 'Pichle Orders', hi: 'पिछले ऑर्डर', bn: 'পূর্ববর্তী অর্ডার', tl: 'Mga Nakaraang Order',
    ml: 'മുൻ ഓർഡറുകൾ', ta: 'முந்தைய ஆர்டர்கள்', fa: 'سفارش‌های قبلی', tr: 'Geçmiş Siparişler', fr: 'Commandes passées', es: 'Pedidos anteriores', ru: 'Прошлые заказы', zh: '历史订单',
  },
  'Pay Now': {
    ar: 'ادفع الآن', ur: 'ابھی ادائیگی کریں', ur_roman: 'Abhi Pay Karein', hi: 'अभी भुगतान करें', bn: 'এখনই পেমেন্ট করুন', tl: 'Magbayad Ngayon',
    ml: 'ഇപ്പോൾ പണമടയ്ക്കുക', ta: 'இப்போது செலுத்து', fa: 'پرداخت فوری', tr: 'Şimdi Öde', fr: 'Payer maintenant', es: 'Pagar ahora', ru: 'Оплатить сейчас', zh: '立即付款',
  },
  'Approved': {
    ar: 'معتمد', ur: 'منظور شدہ', ur_roman: 'Manzoor Shuda', hi: 'स्वीकृत', bn: 'অনুমোদিত', tl: 'Aprubado',
    ml: 'അംഗീകരിച്ചു', ta: 'அங்கீகரிக்கப்பட்டது', fa: 'تاییدشده', tr: 'Onaylandı', fr: 'Approuvé', es: 'Aprobado', ru: 'Одобрено', zh: '已批准',
  },
  'Pending Due': {
    ar: 'المستحق المعلق', ur: 'واجب الادا رقم', ur_roman: 'Wajib-ul-Ada Raqam', hi: 'बकाया राशि', bn: 'বকেয়া টাকা', tl: 'Nakatakdang Bayarin',
    ml: 'കുടിശ്ശിക തുക', ta: 'நிலுவைத் தொகை', fa: 'مبلغ بدهی', tr: 'Bekleyen Borç', fr: 'Montant dû', es: 'Saldo pendiente', ru: 'К оплате', zh: '待缴金额',
  },
  'Clear Due Now': {
    ar: 'سدد المستحق الآن', ur: 'ابھی بقایا جمع کروائیں', ur_roman: 'Abhi Raqam Jama Karwayein', hi: 'अभी बकाया जमा करें', bn: 'এখনই বকেয়া পরিশোধ করুন', tl: 'Bayaran Ngayon',
    ml: 'കുടിശ്ശിക ഉടൻ അടയ്ക്കുക', ta: 'நிலுவையை உடனே செலுத்து', fa: 'اکنون بدهی را تسویه کنید', tr: 'Borcu Şimdi Öde', fr: 'Régler maintenant', es: 'Pagar ahora', ru: 'Оплатить сейчас', zh: '立即结清欠款',
  },
  'Paid': {
    ar: 'مدفوع', ur: 'ادائیگی مکمل', ur_roman: 'Adaigi Mukammal', hi: 'भुगतान हो गया', bn: 'পরিশোধিত', tl: 'Bayad Na',
    ml: 'അടച്ചു', ta: 'செலுத்தப்பட்டது', fa: 'پرداخت شده', tr: 'Ödendi', fr: 'Payé', es: 'Pagado', ru: 'Оплачено', zh: '已付款',
  },
  'Payment Receipt Submitted': {
    ar: 'تم إرسال إيصال الدفع', ur: 'ادائیگی کی رسید جمع ہو گئی', ur_roman: 'Payment Receipt Jama Ho Gayi', hi: 'भुगतान रसीद जमा हो गई', bn: 'পেমেন্ট রসিদ জমা হয়েছে', tl: 'Naipasa ang Resibo',
    ml: 'പേയ്‌മെന്റ് രസീത് സമർപ്പിച്ചു', ta: 'கட்டண ரசீது சமர்ப்பிக்கப்பட்டது', fa: 'رسید پرداخت ارسال شد', tr: 'Ödeme Makbuzu Gönderildi', fr: 'Reçu de paiement envoyé', es: 'Recibo enviado', ru: 'Чек отправлен', zh: '付款凭证已提交',
  },
  'Safe Window': {
    ar: 'ضمن المهلة', ur: 'محفوظ وقت باقی', ur_roman: 'Mahfooz Waqt Baqi', hi: 'सुरक्षित समय शेष', bn: 'নিরাপদ সময় বাকি', tl: 'Ligtas na Oras',
    ml: 'സുരക്ഷിത സമയം ബാക്കി', ta: 'பாதுகாப்பான நேரம் உள்ளது', fa: 'مهلت باقی‌مانده', tr: 'Güvenli Süre', fr: 'Délai en cours', es: 'Plazo vigente', ru: 'Безопасный срок', zh: '安全期限内',
  },
};

// Merge all 8 sub-app phrases into EXACT_PHRASES without overwriting existing core entries
for (const [key, map] of Object.entries(SUB_APP_EXACT_PHRASES)) {
  if (!EXACT_PHRASES[key]) {
    EXACT_PHRASES[key] = map;
  }
}

// Case-insensitive index built once
const LOWER_PHRASE_MAP = new Map<string, PhraseMap>();
for (const [k, v] of Object.entries(EXACT_PHRASES)) {
  LOWER_PHRASE_MAP.set(k.trim().toLowerCase(), v);
}

// Reusable label maps for dynamic pattern interpolation
const COUNTRY_BANNER_SHOWING: Record<LanguageCode, (c: string) => string> = {
  en: (c) => `Showing Orders for: ${c} Only`,
  ur: (c) => `صرف ${c} کے آرڈرز دکھائے جا رہے ہیں`,
  ur_roman: (c) => `Sirf ${c} ke Orders dikhaye ja rahe hain`,
  hi: (c) => `केवल ${c} के ऑर्डर दिखाए जा रहे हैं`,
  ar: (c) => `عرض الطلبات لـ: ${c} فقط`,
  bn: (c) => `শুধুমাত্র ${c}-এর অর্ডার দেখানো হচ্ছে`,
  tl: (c) => `Ipinapakita ang mga Order para sa ${c} lamang`,
  ml: (c) => `${c}-ലെ ഓർഡറുകൾ മാത്രം കാണിക്കുന്നു`,
  ta: (c) => `${c} ஆர்டர்கள் மட்டுமே காட்டப்படுகின்றன`,
  fa: (c) => `نمایش سفارش‌ها فقط برای: ${c}`,
  tr: (c) => `Yalnızca ${c} siparişleri gösteriliyor`,
  fr: (c) => `Commandes affichées pour : ${c} uniquement`,
  es: (c) => `Mostrando pedidos solo para: ${c}`,
  ru: (c) => `Показаны заказы только для: ${c}`,
  zh: (c) => `仅显示 ${c} 的订单`,
};

const COUNTRY_BANNER_GOING: Record<LanguageCode, (c: string) => string> = {
  en: (c) => `Your Orders will go to ${c} Partners Only`,
  ur: (c) => `آپ کے آرڈرز صرف ${c} کے پارٹنرز کو جائیں گے`,
  ur_roman: (c) => `Aapke Orders sirf ${c} ke Partners ko jayenge`,
  hi: (c) => `आपके ऑर्डर केवल ${c} के पार्टनर्स को जाएंगे`,
  ar: (c) => `ستُرسل طلباتك إلى شركاء ${c} فقط`,
  bn: (c) => `আপনার অর্ডার শুধুমাত্র ${c}-এর পার্টনারদের কাছে যাবে`,
  tl: (c) => `Ang iyong mga Order ay mapupunta sa mga Partner sa ${c} lamang`,
  ml: (c) => `നിങ്ങളുടെ ഓർഡറുകൾ ${c}-ലെ പാർട്ണർമാർക്ക് മാത്രമേ ലഭിക്കൂ`,
  ta: (c) => `உங்கள் ஆர்டர்கள் ${c} பார்ட்னர்களுக்கு மட்டுமே செல்லும்`,
  fa: (c) => `سفارش‌های شما فقط برای همکاران ${c} ارسال می‌شود`,
  tr: (c) => `Siparişleriniz yalnızca ${c} iş ortaklarına gönderilecek`,
  fr: (c) => `Vos commandes iront uniquement aux partenaires en ${c}`,
  es: (c) => `Tus pedidos irán solo a socios de ${c}`,
  ru: (c) => `Ваши заказы будут направлены только партнёрам в: ${c}`,
  zh: (c) => `您的订单将仅派送给 ${c} 的合作伙伴`,
};

const NO_PARTNER_IN_COUNTRY: Record<LanguageCode, (c: string) => string> = {
  en: (c) => `No Partner Available in ${c} Right Now, Please Try Again`,
  ur: (c) => `اس وقت ${c} میں کوئی پارٹنر دستیاب نہیں ہے، براہ کرم دوبارہ کوشش کریں`,
  ur_roman: (c) => `Is waqt ${c} mein koi Partner dastiyab nahi hai, dobara koshish karein`,
  hi: (c) => `अभी ${c} में कोई पार्टनर उपलब्ध नहीं है, कृपया पुनः प्रयास करें`,
  ar: (c) => `لا يوجد شريك متاح في ${c} الآن، يرجى المحاولة مرة أخرى`,
  bn: (c) => `এই মুহূর্তে ${c}-এ কোনো পার্টনার উপলব্ধ নেই, অনুগ্রহ করে আবার চেষ্টা করুন`,
  tl: (c) => `Walang Partner sa ${c} ngayon, pakisubukan muli`,
  ml: (c) => `ഇപ്പോൾ ${c}-ൽ പാർട്ണർമാർ ലഭ്യമല്ല, ദയവായി വീണ്ടും ശ്രമിക്കുക`,
  ta: (c) => `தற்போது ${c}-ல் பார்ட்னர் இல்லை, மீண்டும் முயற்சிக்கவும்`,
  fa: (c) => `در حال حاضر هیچ همکاری در ${c} در دسترس نیست، دوباره تلاش کنید`,
  tr: (c) => `Şu anda ${c} bölgesinde müsait iş ortağı yok, lütfen tekrar deneyin`,
  fr: (c) => `Aucun partenaire disponible en ${c} pour le moment, veuillez réessayer`,
  es: (c) => `No hay socios disponibles en ${c} ahora mismo, inténtalo de nuevo`,
  ru: (c) => `Сейчас в стране ${c} нет доступных партнёров, попробуйте снова`,
  zh: (c) => `${c} 目前暂无可用合作伙伴，请稍后再试`,
};

const OPEN_WORD: Partial<Record<LanguageCode, string>> = {
  ar: 'فتح', ur: 'کھولیں', ur_roman: 'Kholen', hi: 'खोलें', bn: 'খুলুন', tl: 'Buksan',
  ml: 'തുറക്കുക', ta: 'திற', fa: 'باز کردن', tr: 'Aç', fr: 'Ouvrir', es: 'Abrir', ru: 'Открыть', zh: '打开',
};

const WELCOME_BACK_PARTNER: Record<LanguageCode, (svc: string) => string> = {
  en: (s) => `${s} Partner - Welcome Back`,
  ar: (s) => `شريك ${s} - أهلاً بعودتك`,
  ur: (s) => `${s} پارٹنر - خوش آمدید`,
  ur_roman: (s) => `${s} Partner - Khush Aamdeed`,
  hi: (s) => `${s} पार्टनर - पुनः स्वागत है`,
  bn: (s) => `${s} পার্টনার - স্বাগতম`,
  tl: (s) => `${s} Partner - Maligayang Pagbabalik`,
  ml: (s) => `${s} പാർട്ണർ - വീണ്ടും സ്വാഗതം`,
  ta: (s) => `${s} பார்ட்னர் - மீண்டும் நல்வரவு`,
  fa: (s) => `همکار ${s} - خوش آمدید`,
  tr: (s) => `${s} İş Ortağı - Tekrar Hoş Geldiniz`,
  fr: (s) => `Partenaire ${s} - Bon retour`,
  es: (s) => `Socio ${s} - Bienvenido de nuevo`,
  ru: (s) => `Партнёр ${s} — с возвращением`,
  zh: (s) => `${s} 合作伙伴 - 欢迎回来`,
};

const WELCOME_BACK_RIDER: Record<LanguageCode, (svc: string) => string> = {
  en: (s) => `${s} Rider Dashboard - Welcome Back`,
  ar: (s) => `لوحة المندوب (${s}) - أهلاً بعودتك`,
  ur: (s) => `${s} رائیڈر ڈیش بورڈ - خوش آمدید`,
  ur_roman: (s) => `${s} Rider Dashboard - Khush Aamdeed`,
  hi: (s) => `${s} राइडर डैशबोर्ड - पुनः स्वागत है`,
  bn: (s) => `${s} রাইডার ড্যাশবোর্ড - স্বাগতম`,
  tl: (s) => `${s} Rider Dashboard - Maligayang Pagbabalik`,
  ml: (s) => `${s} റൈഡർ ഡാഷ്‌ബോർഡ് - വീണ്ടും സ്വാഗതം`,
  ta: (s) => `${s} ரைடர் டாஷ்போர்டு - மீண்டும் நல்வரவு`,
  fa: (s) => `داشبورد پیک ${s} - خوش آمدید`,
  tr: (s) => `${s} Kurye Paneli - Hoş Geldiniz`,
  fr: (s) => `Tableau Livreur ${s} - Bon retour`,
  es: (s) => `Panel Repartidor ${s} - Bienvenido`,
  ru: (s) => `Панель курьера ${s} — с возвращением`,
  zh: (s) => `${s} 骑手控制台 - 欢迎回来`,
};

export function translateCountryBanner(
  kind: 'showing_orders' | 'going_to_partners' | 'no_partner',
  countryName: string,
  lang: LanguageCode
): string {
  if (kind === 'showing_orders') return (COUNTRY_BANNER_SHOWING[lang] ?? COUNTRY_BANNER_SHOWING.en)(countryName);
  if (kind === 'going_to_partners') return (COUNTRY_BANNER_GOING[lang] ?? COUNTRY_BANNER_GOING.en)(countryName);
  return (NO_PARTNER_IN_COUNTRY[lang] ?? NO_PARTNER_IN_COUNTRY.en)(countryName);
}

/**
 * Checks whether a raw string looks like code/numeric/phone/ID data that should NOT be altered.
 */
export function isNonTranslatableValue(trimmed: string): boolean {
  if (!trimmed || trimmed.length < 2) return true;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return true;
  if (/^(https?:\/\/|mailto:|tel:|data:)/i.test(trimmed)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^\+?\d[\d\s\-()]{5,}$/.test(trimmed)) return true;
  // Pure currency / codes / plate numbers like "AED 120.00", "PKR 500", "#ORD-1234", "INV-123"
  if (/^(AED|PKR|SAR|INR|USD|EUR|GBP|OMR|QAR|BHD|KWD|BDT|TRY|RUB|CNY|PHP)\s+[\d,.]+$/i.test(trimmed)) {
    return true;
  }
  if (/^[#]?[A-Z0-9_-]{3,}$/.test(trimmed) && !EXACT_PHRASES[trimmed]) {
    // Allow uppercase English words in dictionary like ACCEPT, REJECT, SELL, LIVE, SERVICE
    if (!/^[A-Z]{3,}$/.test(trimmed)) return true;
  }
  // snake_case material icon names like "account_balance_wallet"
  if (/^[a-z0-9]+_[a-z0-9_]+$/.test(trimmed)) return true;
  return false;
}

/**
 * Translates any known UI text or dynamic parameterized phrase into `lang`.
 * Returns original string if `lang === 'en'` or no safe translation matches.
 */
export function translateUiText(raw: string, lang: LanguageCode): string {
  if (!raw || lang === 'en') return raw;
  const matchWhitespace = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  if (!matchWhitespace) return raw;
  const [, leadingWs, core, trailingWs] = matchWhitespace;
  if (isNonTranslatableValue(core)) return raw;

  // 1. Exact lookup
  const exact = EXACT_PHRASES[core]?.[lang];
  if (exact) return `${leadingWs}${exact}${trailingWs}`;

  // 2. Normalized trailing punctuation (: or ✓ or !) lookup
  const lower = core.toLowerCase();
  const ciExact = LOWER_PHRASE_MAP.get(lower)?.[lang];
  if (ciExact) return `${leadingWs}${ciExact}${trailingWs}`;

  if (core.endsWith(':')) {
    const base = core.slice(0, -1).trim();
    const tBase = EXACT_PHRASES[base]?.[lang] || LOWER_PHRASE_MAP.get(base.toLowerCase())?.[lang];
    if (tBase) return `${leadingWs}${tBase}:${trailingWs}`;
  }

  // 3. Dynamic patterns (country banners, 48h warnings, order notifications, headers)
  let m = /^Showing Orders for:\s*(.+?)\s*Only$/i.exec(core);
  if (m) return `${leadingWs}${translateCountryBanner('showing_orders', m[1], lang)}${trailingWs}`;

  m = /^Your Orders will go to\s+(.+?)\s+Partners Only$/i.exec(core);
  if (m) return `${leadingWs}${translateCountryBanner('going_to_partners', m[1], lang)}${trailingWs}`;

  m = /^No Partner Available in\s+(.+?)\s+Right Now, Please Try Again$/i.exec(core);
  if (m) return `${leadingWs}${translateCountryBanner('no_partner', m[1], lang)}${trailingWs}`;

  m = /^(.+?)\s+Partner\s*-\s*Welcome Back$/i.exec(core);
  if (m) return `${leadingWs}${(WELCOME_BACK_PARTNER[lang] ?? WELCOME_BACK_PARTNER.en)(m[1])}${trailingWs}`;

  m = /^(.+?)\s+Rider Dashboard\s*-\s*Welcome Back$/i.exec(core);
  if (m) return `${leadingWs}${(WELCOME_BACK_RIDER[lang] ?? WELCOME_BACK_RIDER.en)(m[1])}${trailingWs}`;

  m = /^Open\s+([A-Z0-9 +&_-]{2,32})$/i.exec(core);
  if (m && OPEN_WORD[lang]) {
    return `${leadingWs}${OPEN_WORD[lang]} ${m[1]}${trailingWs}`;
  }

  m = /^Customer:\s*(.+)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES.Customer?.[lang] || 'Customer';
    return `${leadingWs}${lbl}: ${m[1]}${trailingWs}`;
  }

  m = /^Partner:\s*(.+)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES.Partner?.[lang] || 'Partner';
    return `${leadingWs}${lbl}: ${m[1]}${trailingWs}`;
  }

  m = /^Pending Due:\s*(.+)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES['Settlement Due']?.[lang] || 'Due';
    return `${leadingWs}${lbl}: ${m[1]}${trailingWs}`;
  }

  m = /^OVERDUE\s+(.+?)\s*\(>48h\)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES['48h EXCEEDED']?.[lang] || 'OVERDUE';
    return `${leadingWs}${lbl} ${m[1]}${trailingWs}`;
  }

  m = /^48-Hour Deadline Crossed\s*\((.+?)\s*overdue\)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES['48h EXCEEDED']?.[lang] || '48h EXCEEDED';
    return `${leadingWs}${lbl} (${m[1]})${trailingWs}`;
  }

  m = /^Paid Amount\s*\(([^)]+)\)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES.Amount?.[lang] || 'Amount';
    return `${leadingWs}${lbl} (${m[1]})${trailingWs}`;
  }

  m = /^Company Deposit Accounts\s*\(([^)]+)\)$/i.exec(core);
  if (m) {
    const lbl = EXACT_PHRASES['Company Account']?.[lang] || 'Company Account';
    return `${leadingWs}${lbl} (${m[1]})${trailingWs}`;
  }

  m = /^(\d+)\s+payment receipt\(s\) submitted and awaiting Company Admin verification\.?$/i.exec(core);
  if (m) {
    const count = m[1];
    const map: Record<LanguageCode, string> = {
      en: `${count} payment receipt(s) submitted and awaiting Company Admin verification.`,
      ar: `تم إرسال ${count} إيصال(ات) دفع وبانتظار مراجعة إدارة الشركة.`,
      ur: `${count} ادائیگی کی رسیدیں جمع کروا دی گئی ہیں اور کمپنی ایڈمن کی تصدیق کی منتظر ہیں۔`,
      ur_roman: `${count} payment receipt jama ho chuki hain aur Company Admin ki tasdeeq ka intezar hai.`,
      hi: `${count} भुगतान रसीदें जमा कर दी गई हैं और कंपनी एडमिन के सत्यापन की प्रतीक्षा में हैं।`,
      bn: `${count}টি পেমেন্ট রসিদ জমা দেওয়া হয়েছে এবং কোম্পানি অ্যাডমিনের যাচাইয়ের অপেক্ষায় আছে।`,
      tl: `${count} resibo ng bayad ang naipasa at naghihintay ng beripikasyon ng Company Admin.`,
      ml: `${count} പേയ്‌മെന്റ് രസീതുകൾ സമർപ്പിച്ചു, അഡ്മിൻ പരിശോധനയ്ക്കായി കാത്തിരിക്കുന്നു.`,
      ta: `${count} கட்டண ரசீதுகள் சமர்ப்பிக்கப்பட்டு நிர்வாக சரிபார்ப்பிற்காக காத்திருக்கின்றன.`,
      fa: `${count} رسید پرداخت ارسال شد و در انتظار تایید مدیر شرکت است.`,
      tr: `${count} ödeme makbuzu gönderildi ve Şirket Admini onayı bekliyor.`,
      fr: `${count} reçu(s) envoyé(s), en attente de vérification par l’Admin.`,
      es: `${count} recibo(s) enviado(s), pendiente(s) de verificación del Admin.`,
      ru: `Отправлено чеков: ${count}. Ожидает проверки администратором.`,
      zh: `已提交 ${count} 张付款凭证，等待公司管理员审核。`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^(\d+)\s+receipt\(s\) pending Company Admin approval\.?$/i.exec(core);
  if (m) {
    const count = m[1];
    const map: Record<LanguageCode, string> = {
      en: `${count} receipt(s) pending Company Admin approval.`,
      ar: `${count} إيصال(ات) بانتظار موافقة إدارة الشركة.`,
      ur: `${count} رسیدیں کمپنی ایڈمن کی منظوری کی منتظر ہیں۔`,
      ur_roman: `${count} receipt Company Admin ki manzoori ki muntazir hain.`,
      hi: `${count} रसीदें कंपनी एडमिन की मंज़ूरी की प्रतीक्षा में हैं।`,
      bn: `${count}টি রসিদ কোম্পানি অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে।`,
      tl: `${count} resibo ang naghihintay ng pag-apruba ng Company Admin.`,
      ml: `${count} രസീതുകൾ കമ്പനി അഡ്മിൻ അംഗീകാരം കാത്തിരിക്കുന്നു.`,
      ta: `${count} ரசீதுகள் நிர்வாக ஒப்புதலுக்காகக் காத்திருக்கின்றன.`,
      fa: `${count} رسید در انتظار تایید مدیر شرکت است.`,
      tr: `${count} makbuz Şirket Admini onayı bekliyor.`,
      fr: `${count} reçu(s) en attente d’approbation de l’Admin.`,
      es: `${count} recibo(s) pendiente(s) de aprobación del Admin.`,
      ru: `Чеков на проверке: ${count}.`,
      zh: `${count} 张凭证等待管理员审核。`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^Across\s+(\d+)\s+unpaid order\(s\)$/i.exec(core);
  if (m) {
    const count = m[1];
    const map: Record<LanguageCode, string> = {
      en: `Across ${count} unpaid order(s)`,
      ar: `عبر ${count} طلب(ات) غير مدفوعة`,
      ur: `${count} غیر ادا شدہ آرڈرز پر مشتمل`,
      ur_roman: `${count} ghair ada shuda orders par`,
      hi: `${count} अवैतनिक ऑर्डर में`,
      bn: `${count}টি অপরিশোধিত অর্ডারে`,
      tl: `Sa ${count} hindi pa nabayarang order`,
      ml: `${count} അടയ്ക്കാത്ത ഓർഡറുകളിലായി`,
      ta: `${count} செலுத்தப்படாத ஆர்டர்களில்`,
      fa: `مربوط به ${count} سفارش پرداخت‌نشده`,
      tr: `${count} ödenmemiş siparişte`,
      fr: `Sur ${count} commande(s) impayée(s)`,
      es: `En ${count} pedido(s) sin pagar`,
      ru: `По ${count} неоплаченным заказам`,
      zh: `共涉及 ${count} 笔未结订单`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^⚠️\s*Your Partner Account Has Been (Blocked|Disabled)$/i.exec(core);
  if (m) {
    const isBlocked = m[1].toLowerCase() === 'blocked';
    const map: Record<LanguageCode, string> = {
      en: `⚠️ Your Partner Account Has Been ${m[1]}`,
      ar: isBlocked ? '⚠️ تم حظر حساب الشريك الخاص بك' : '⚠️ تم تعطيل حساب الشريك الخاص بك',
      ur: isBlocked ? '⚠️ آپ کا پارٹنر اکاؤنٹ بلاک کر دیا گیا ہے' : '⚠️ آپ کا پارٹنر اکاؤنٹ غیر فعال کر دیا گیا ہے',
      ur_roman: isBlocked ? '⚠️ Aapka Partner Account Block Kar Diya Gaya Hai' : '⚠️ Aapka Partner Account Disable Kar Diya Gaya Hai',
      hi: isBlocked ? '⚠️ आपका पार्टनर खाता ब्लॉक कर दिया गया है' : '⚠️ आपका पार्टनर खाता निष्क्रिय कर दिया गया है',
      bn: isBlocked ? '⚠️ আপনার পার্টনার অ্যাকাউন্ট ব্লক করা হয়েছে' : '⚠️ আপনার পার্টনার অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে',
      tl: isBlocked ? '⚠️ Na-block ang Iyong Partner Account' : '⚠️ Na-disable ang Iyong Partner Account',
      ml: isBlocked ? '⚠️ നിങ്ങളുടെ പാർട്ണർ അക്കൗണ്ട് ബ്ലോക്ക് ചെയ്തു' : '⚠️ നിങ്ങളുടെ പാർട്ണർ അക്കൗണ്ട് പ്രവർത്തനരഹിതമാക്കി',
      ta: isBlocked ? '⚠️ உங்கள் பார்ட்னர் கணக்கு முடக்கப்பட்டது' : '⚠️ உங்கள் பார்ட்னர் கணக்கு நிறுத்தப்பட்டது',
      fa: isBlocked ? '⚠️ حساب همکار شما مسدود شده است' : '⚠️ حساب همکار شما غیرفعال شده است',
      tr: isBlocked ? '⚠️ İş Ortağı Hesabınız Engellendi' : '⚠️ İş Ortağı Hesabınız Devre Dışı Bırakıldı',
      fr: isBlocked ? '⚠️ Votre compte partenaire a été bloqué' : '⚠️ Votre compte partenaire a été désactivé',
      es: isBlocked ? '⚠️ Tu cuenta de socio ha sido bloqueada' : '⚠️ Tu cuenta de socio ha sido desactivada',
      ru: isBlocked ? '⚠️ Ваш аккаунт партнёра заблокирован' : '⚠️ Ваш аккаунт партнёра отключён',
      zh: isBlocked ? '⚠️ 您的合作伙伴账号已被封禁' : '⚠️ 您的合作伙伴账号已被停用',
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^Order #([A-Za-z0-9_-]+)\s+accepted!?$/i.exec(core);
  if (m) {
    const id = m[1];
    const map: Record<LanguageCode, string> = {
      en: `Order #${id} accepted!`,
      ar: `تم قبول الطلب #${id}!`,
      ur: `آرڈر #${id} قبول کر لیا گیا!`,
      ur_roman: `Order #${id} qabool ho gaya!`,
      hi: `ऑर्डर #${id} स्वीकार किया गया!`,
      bn: `অর্ডার #${id} গৃহীত হয়েছে!`,
      tl: `Tinanggap ang Order #${id}!`,
      ml: `ഓർഡർ #${id} സ്വീകരിച്ചു!`,
      ta: `ஆர்டர் #${id} ஏற்கப்பட்டது!`,
      fa: `سفارش #${id} پذیرفته شد!`,
      tr: `Sipariş #${id} kabul edildi!`,
      fr: `Commande #${id} acceptée !`,
      es: `¡Pedido #${id} aceptado!`,
      ru: `Заказ #${id} принят!`,
      zh: `订单 #${id} 已接单！`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^Order #([A-Za-z0-9_-]+)\s+was cancelled\.?$/i.exec(core);
  if (m) {
    const id = m[1];
    const map: Record<LanguageCode, string> = {
      en: `Order #${id} was cancelled.`,
      ar: `تم إلغاء الطلب #${id}.`,
      ur: `آرڈر #${id} منسوخ کر دیا گیا۔`,
      ur_roman: `Order #${id} cancel ho gaya.`,
      hi: `ऑर्डर #${id} रद्द कर दिया गया।`,
      bn: `অর্ডার #${id} বাতিল করা হয়েছে।`,
      tl: `Kinansela ang Order #${id}.`,
      ml: `ഓർഡർ #${id} റദ്ദാക്കി.`,
      ta: `ஆர்டர் #${id} ரத்து செய்யப்பட்டது.`,
      fa: `سفارش #${id} لغو شد.`,
      tr: `Sipariş #${id} iptal edildi.`,
      fr: `Commande #${id} annulée.`,
      es: `El pedido #${id} fue cancelado.`,
      ru: `Заказ #${id} отменён.`,
      zh: `订单 #${id} 已取消。`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^(.+?)\s+copied:\s*(.+)$/i.exec(core);
  if (m) {
    const cp = EXACT_PHRASES['Copied ✓']?.[lang] || 'Copied';
    return `${leadingWs}${m[1]} ${cp}: ${m[2]}${trailingWs}`;
  }

  m = /^(\d+d\s+\d+h|\d+h\s+\d+m|\d+m)\s+left$/i.exec(core);
  if (m) {
    const map: Record<LanguageCode, string> = {
      en: `${m[1]} left`,
      ar: `متبقي ${m[1]}`,
      ur: `${m[1]} باقی`,
      ur_roman: `${m[1]} baaqi`,
      hi: `${m[1]} शेष`,
      bn: `${m[1]} বাকি`,
      tl: `${m[1]} natitira`,
      ml: `${m[1]} ബാക്കി`,
      ta: `${m[1]} மீதம்`,
      fa: `${m[1]} مانده`,
      tr: `${m[1]} kaldı`,
      fr: `${m[1]} restant`,
      es: `${m[1]} restante`,
      ru: `осталось ${m[1]}`,
      zh: `剩余 ${m[1]}`,
    };
    return `${leadingWs}${map[lang] ?? map.en}${trailingWs}`;
  }

  m = /^(\d+)\s*mins?$/i.exec(core);
  if (m) {
    const n = m[1];
    const minMap: Record<LanguageCode, string> = {
      en: `${n} mins`,
      ar: `${n} دقيقة`,
      ur: `${n} منٹ`,
      ur_roman: `${n} mins`,
      hi: `${n} मिनट`,
      bn: `${n} মিনিট`,
      tl: `${n} min`,
      ml: `${n} മിനിറ്റ്`,
      ta: `${n} நிமிடம்`,
      fa: `${n} دقیقه`,
      tr: `${n} dk`,
      fr: `${n} min`,
      es: `${n} min`,
      ru: `${n} мин`,
      zh: `${n} 分钟`,
    };
    return `${leadingWs}${minMap[lang] ?? minMap.en}${trailingWs}`;
  }

  m = /^([\d.]+)\s*km\s+away$/i.exec(core);
  if (m) {
    const d = m[1];
    const kmMap: Record<LanguageCode, string> = {
      en: `${d} km away`,
      ar: `يبعد ${d} كم`,
      ur: `${d} کلومیٹر دور`,
      ur_roman: `${d} km door`,
      hi: `${d} किमी दूर`,
      bn: `${d} কিমি দূরে`,
      tl: `${d} km ang layo`,
      ml: `${d} കി.മീ ദൂരെ`,
      ta: `${d} கி.மீ தொலைவில்`,
      fa: `${d} کیلومتر فاصله`,
      tr: `${d} km uzaklıkta`,
      fr: `à ${d} km`,
      es: `a ${d} km`,
      ru: `${d} км от вас`,
      zh: `距离 ${d} 公里`,
    };
    return `${leadingWs}${kmMap[lang] ?? kmMap.en}${trailingWs}`;
  }

  m = /^Naya\s+(.+?)\s+Order Aaya Hai!?$/i.exec(core);
  if (m) {
    const hdr = EXACT_PHRASES['New Order Received 🔔']?.[lang] || 'New Order Received';
    return `${leadingWs}${hdr} (${m[1]})${trailingWs}`;
  }

  // Compound labels like "45 mins · Massage & Relaxation" or "Velvet Touch Spa Center • Unisex"
  for (const sep of [' • ', ' · ', ' — ', ' | ']) {
    if (core.includes(sep)) {
      const parts = core.split(sep);
      let changed = false;
      const mapped = parts.map((p) => {
        const tp = translateUiText(p, lang);
        if (tp !== p) changed = true;
        return tp;
      });
      if (changed) {
        return `${leadingWs}${mapped.join(sep)}${trailingWs}`;
      }
    }
  }

  return raw;
}
