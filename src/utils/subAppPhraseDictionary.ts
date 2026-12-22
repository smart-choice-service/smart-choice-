import type { LanguageCode } from '../types';

type PhraseMap = Partial<Record<LanguageCode, string>>;

/**
 * Comprehensive 15-language dictionary specifically covering all 8 sub-apps
 * (Customer + Partner): SPA CENTER, SMART DRIVE, EATS, MART, TAXI,
 * MARKETPLACE, HOME SERVICES, and DELIVERY BOY.
 *
 * Merged into EXACT_PHRASES inside uiPhraseDictionary.ts.
 */
export const SUB_APP_EXACT_PHRASES: Record<string, PhraseMap> = {
  // === SPA CENTER ===
  'SPA CENTER': {
    ar: 'مركز السبا', ur: 'سپا سینٹر', ur_roman: 'SPA CENTER', hi: 'स्पा सेंटर', bn: 'স্পা সেন্টার', tl: 'SPA CENTER',
    ml: 'സ്പാ സെന്റർ', ta: 'ஸ்பா மையம்', fa: 'مرکز اسپا', tr: 'SPA MERKEZİ', fr: 'CENTRE SPA', es: 'CENTRO SPA', ru: 'СПА-ЦЕНТР', zh: '水疗中心',
  },
  'Spa Center': {
    ar: 'مركز السبا', ur: 'سپا سینٹر', ur_roman: 'Spa Center', hi: 'स्पा सेंटर', bn: 'স্পা সেন্টার', tl: 'Spa Center',
    ml: 'സ്പാ സെന്റർ', ta: 'ஸ்பா மையம்', fa: 'مرکز اسپا', tr: 'Spa Merkezi', fr: 'Centre Spa', es: 'Centro Spa', ru: 'Спа-центр', zh: '水疗中心',
  },
  'Home Service': {
    ar: 'خدمة منزلية', ur: 'ہوم سروس', ur_roman: 'Home Service', hi: 'होम सर्विस', bn: 'হোম সার্ভিস', tl: 'Home Service',
    ml: 'ഹോം സർവീസ്', ta: 'வீட்டுச் சேவை', fa: 'خدمات در منزل', tr: 'Evde Hizmet', fr: 'Service à domicile', es: 'Servicio a domicilio', ru: 'На дому', zh: '上门服务',
  },
  'At-Home': {
    ar: 'في المنزل', ur: 'گھر پر', ur_roman: 'Ghar Par', hi: 'घर पर', bn: 'বাড়িতে', tl: 'Sa Bahay',
    ml: 'വീട്ടിൽ', ta: 'வீட்டில்', fa: 'در منزل', tr: 'Evde', fr: 'À domicile', es: 'A domicilio', ru: 'На дому', zh: '上门',
  },
  'In-Center': {
    ar: 'في المركز', ur: 'سینٹر میں', ur_roman: 'Center Mein', hi: 'सेंटर में', bn: 'সেন্টারে', tl: 'Sa Center',
    ml: 'സെന്ററിൽ', ta: 'மையத்தில்', fa: 'در مرکز', tr: 'Merkezde', fr: 'Au centre', es: 'En centro', ru: 'В центре', zh: '到店',
  },
  'Velvet Touch Spa Center': {
    ar: 'مركز فيلفيت تاتش سبا', ur: 'ویلویٹ ٹچ سپا سینٹر', ur_roman: 'Velvet Touch Spa Center', hi: 'वेलवेट टच स्पा सेंटर', bn: 'ভেলভেট টাচ স্পা সেন্টার', tl: 'Velvet Touch Spa Center',
    ml: 'വെൽവെറ്റ് ടച്ച് സ്പാ സെന്റർ', ta: 'வெல்வெட் டச் ஸ்பா மையம்', fa: 'مرکز اسپا ولوت تاچ', tr: 'Velvet Touch Spa Merkezi', fr: 'Centre Spa Velvet Touch', es: 'Centro Spa Velvet Touch', ru: 'Спа-центр Velvet Touch', zh: '丝绒之触水疗中心',
  },
  'Velvet Touch Wellness Sanctuary': {
    ar: 'ملاذ فيلفيت تاتش للعافية', ur: 'ویلویٹ ٹچ ویلنس سینکچوری', ur_roman: 'Velvet Touch Wellness Sanctuary', hi: 'वेलवेट टच वेलनेस सैंक्चुअरी', bn: 'ভেলভেট টাচ ওয়েলনেস স্যাঙ্কচুয়ারি', tl: 'Velvet Touch Wellness Sanctuary',
    ml: 'വെൽവെറ്റ് ടച്ച് വെൽനസ് സാൻക്ച്വറി', ta: 'வெல்வெட் டச் ஆரோக்கிய மையம்', fa: 'مجموعه تندرستی ولوت تاچ', tr: 'Velvet Touch Wellness Merkezi', fr: 'Sanctuaire bien-être Velvet Touch', es: 'Santuario Velvet Touch', ru: 'Велнес-центр Velvet Touch', zh: '丝绒之触养生会所',
  },
  'Serenity Royal Spa & Hammam': {
    ar: 'سيرينيتي رويال سبا وحمام', ur: 'سیرینیٹی رائل سپا اینڈ حمام', ur_roman: 'Serenity Royal Spa aur Hammam', hi: 'सेरेनिटी रॉयल स्पा और हमाम', bn: 'সেরেনিটি রয়্যাল স্পা ও হাম্মাম', tl: 'Serenity Royal Spa & Hammam',
    ml: 'സെറനിറ്റി റോയൽ സ്പാ & ഹമ്മാം', ta: 'செரினிட்டி ராயல் ஸ்பா & ஹமாம்', fa: 'اسپا و حمام سلطنتی سرنیتی', tr: 'Serenity Royal Spa & Hamam', fr: 'Spa Royal Serenity & Hammam', es: 'Spa Real Serenity & Hammam', ru: 'Королевский спа и хаммам Serenity', zh: '宁静皇家水疗与土耳其浴',
  },
  'Aura Executive Grooming Studio': {
    ar: 'أورا استوديو للعناية التنفيذية', ur: 'اورا ایگزیکٹو گرومنگ اسٹوڈیو', ur_roman: 'Aura Executive Grooming Studio', hi: 'ऑरा एग्ज़ीक्यूटिव ग्रूमिंग स्टूडियो', bn: 'অরা এক্সিকিউটিভ গ্রুমিং স্টুডিও', tl: 'Aura Executive Grooming Studio',
    ml: 'ഓറ എക്സിക്യൂട്ടീവ് ഗ്രൂമിംഗ് സ്റ്റുഡിയോ', ta: 'ஆரா எக்ஸிக்யூட்டிவ் க்ரூமிங் ஸ்டுடியோ', fa: 'استودیو آرایش تخصصی اورا', tr: 'Aura Executive Bakım Stüdyosu', fr: 'Studio coiffure Aura Executive', es: 'Estudio Aura Executive', ru: 'Студия ухода Aura Executive', zh: '光韵尊享造型工作室',
  },
  'Massage & Relaxation': {
    ar: 'المساج والاسترخاء', ur: 'مساج اور آرام', ur_roman: 'Massage aur Aaram', hi: 'मसाज और आराम', bn: 'ম্যাসাজ ও বিশ্রাম', tl: 'Masahe at Pagpapahinga',
    ml: 'മസാജ് & വിശ്രമം', ta: 'மசாஜ் & ஓய்வு', fa: 'ماساژ و آرامش', tr: 'Masaj ve Rahatlama', fr: 'Massage & Relaxation', es: 'Masaje y Relajación', ru: 'Массаж и релакс', zh: '按摩与放松',
  },
  'Hair & Beard Grooming': {
    ar: 'العناية بالشعر واللحية', ur: 'بال اور داڑھی کی گرومنگ', ur_roman: 'Baal aur Daarhi Grooming', hi: 'बाल और दाढ़ी ग्रूमिंग', bn: 'চুল ও দাড়ি গ্রুমিং', tl: 'Pag-ayos ng Buhok at Balbas',
    ml: 'മുടി & താടി പരിചരണം', ta: 'முடி & தாடி பராமரிப்பு', fa: 'اصلاح مو و ریش', tr: 'Saç ve Sakal Bakımı', fr: 'Coiffure & Barbe', es: 'Cabello y Barba', ru: 'Стрижка и борода', zh: '美发与修须',
  },
  'Facial & Skincare': {
    ar: 'تنظيف البشرة والعناية بها', ur: 'فیشل اور اسکن کیئر', ur_roman: 'Facial aur Skin Care', hi: 'फेशियल और स्किनकेयर', bn: 'ফেসিয়াল ও ত্বকের যত্ন', tl: 'Facial at Pangangalaga sa Balat',
    ml: 'ഫേഷ്യൽ & സ്കിൻകെയർ', ta: 'ஃபேஷியல் & சரும பராமரிப்பு', fa: 'فیشیال و مراقبت پوست', tr: 'Yüz ve Cilt Bakımı', fr: 'Soin du visage & Peau', es: 'Facial y Cuidado de la Piel', ru: 'Уход за лицом и кожей', zh: '面部护理与护肤',
  },
  'At-Home Salon Visits': {
    ar: 'زيارات الصالون المنزلية', ur: 'گھر پر سیلون وزٹ', ur_roman: 'Ghar Par Salon Visit', hi: 'घर पर सैलून सेवा', bn: 'বাড়িতে সেলুন সেবা', tl: 'Salon sa Bahay',
    ml: 'വീട്ടിൽ സലൂൺ സേവനം', ta: 'வீட்டிற்கு சலூன் சேவை', fa: 'خدمات سالن در منزل', tr: 'Evde Kuaför Hizmeti', fr: 'Salon à domicile', es: 'Salón a domicilio', ru: 'Салон на дому', zh: '上门沙龙服务',
  },
  'Swedish Massage': {
    ar: 'مساج سويدي', ur: 'سویڈش مساج', ur_roman: 'Swedish Massage', hi: 'स्वीडिश मसाज', bn: 'সুইডিশ ম্যাসাজ', tl: 'Swedish Massage',
    ml: 'സ്വീഡിഷ് മസാജ്', ta: 'ஸ்வீடிஷ் மசாஜ்', fa: 'ماساژ سوئدی', tr: 'İsveç Masajı', fr: 'Massage suédois', es: 'Masaje sueco', ru: 'Шведский массаж', zh: '瑞典式按摩',
  },
  'Deep Tissue Massage': {
    ar: 'مساج الأنسجة العميقة', ur: 'ڈیپ ٹشو مساج', ur_roman: 'Deep Tissue Massage', hi: 'डीप टिश्यू मसाज', bn: 'ডিপ টিস্যু ম্যাসাজ', tl: 'Deep Tissue Massage',
    ml: 'ഡീപ് ടിഷ്യു മസാജ്', ta: 'ஆழ்ந்த திசு மசாஜ்', fa: 'ماساژ بافت عمیق', tr: 'Derin Doku Masajı', fr: 'Massage des tissus profonds', es: 'Masaje de tejido profundo', ru: 'Глубокий массаж тканей', zh: '深层组织按摩',
  },
  'Head Massage': {
    ar: 'مساج الرأس', ur: 'سر کا مساج', ur_roman: 'Sar ka Massage', hi: 'सिर की मालिश', bn: 'মাথার ম্যাসাজ', tl: 'Masahe sa Ulo',
    ml: 'ഹെഡ് മസാജ്', ta: 'தலை மசாஜ்', fa: 'ماساژ سر', tr: 'Baş Masajı', fr: 'Massage crânien', es: 'Masaje de cabeza', ru: 'Массаж головы', zh: '头部按摩',
  },
  'Back & Shoulder Massage': {
    ar: 'مساج الظهر والكتفين', ur: 'کمر اور کندھوں کا مساج', ur_roman: 'Kamar aur Kandhon ka Massage', hi: 'पीठ और कंधे की मालिश', bn: 'পিঠ ও কাঁধের ম্যাসাজ', tl: 'Masahe sa Likod at Balikat',
    ml: 'മുതുക് & തോൾ മസാജ്', ta: 'முதுகு & தோள் மசாஜ்', fa: 'ماساژ کمر و شانه', tr: 'Sırt ve Omuz Masajı', fr: 'Massage dos et épaules', es: 'Masaje de espalda y hombros', ru: 'Массаж спины и плеч', zh: '肩背按摩',
  },
  'Foot Massage': {
    ar: 'مساج القدمين', ur: 'پاؤں کا مساج', ur_roman: 'Paon ka Massage', hi: 'पैरों की मालिश', bn: 'পায়ের ম্যাসাজ', tl: 'Masahe sa Paa',
    ml: 'ഫുട്ട് മസാജ്', ta: 'கால் மசாஜ்', fa: 'ماساژ پا', tr: 'Ayak Masajı', fr: 'Massage des pieds', es: 'Masaje de pies', ru: 'Массаж стоп', zh: '足部按摩',
  },
  'Thai Massage': {
    ar: 'مساج تايلاندي', ur: 'تھائی مساج', ur_roman: 'Thai Massage', hi: 'थाई मसाज', bn: 'থাই ম্যাসাজ', tl: 'Thai Massage',
    ml: 'തായ് മസാജ്', ta: 'தாய் மசாஜ்', fa: 'ماساژ تایلندی', tr: 'Tay Masajı', fr: 'Massage thaïlandais', es: 'Masaje tailandés', ru: 'Тайский массаж', zh: '泰式按摩',
  },
  'Hot Stone Massage': {
    ar: 'مساج الأحجار الساخنة', ur: 'ہاٹ اسٹون مساج', ur_roman: 'Hot Stone Massage', hi: 'हॉट स्टोन मसाज', bn: 'হট স্টোন ম্যাসাজ', tl: 'Hot Stone Massage',
    ml: 'ഹോട്ട് സ്റ്റോൺ മസാജ്', ta: 'ஹாட் ஸ்டோன் மசாஜ்', fa: 'ماساژ سنگ داغ', tr: 'Sıcak Taş Masajı', fr: 'Massage aux pierres chaudes', es: 'Masaje con piedras calientes', ru: 'Массаж горячими камнями', zh: '热石按摩',
  },
  'Aromatherapy Massage': {
    ar: 'مساج الزيوت العطرية', ur: 'اروما تھراپی مساج', ur_roman: 'Aromatherapy Massage', hi: 'अरोमाथेरेपी मसाज', bn: 'অ্যারোমাথেরাপি ম্যাসাজ', tl: 'Aromatherapy Massage',
    ml: 'അരോമതെറാപ്പി മസാജ്', ta: 'நறுமண எண்ணெய் மசாஜ்', fa: 'ماساژ آروماتراپی', tr: 'Aromaterapi Masajı', fr: 'Massage aromathérapie', es: 'Masaje de aromaterapia', ru: 'Аромамассаж', zh: '芳香精油按摩',
  },
  'Sports Massage': {
    ar: 'مساج رياضي', ur: 'اسپورٹس مساج', ur_roman: 'Sports Massage', hi: 'स्पोर्ट्स मसाज', bn: 'স্পোর্টস ম্যাসাজ', tl: 'Sports Massage',
    ml: 'സ്പോർട്സ് മസാജ്', ta: 'விளையாட்டு மசாஜ்', fa: 'ماساژ ورزشی', tr: 'Spor Masajı', fr: 'Massage sportif', es: 'Masaje deportivo', ru: 'Спортивный массаж', zh: '运动按摩',
  },
  'Moroccan Massage': {
    ar: 'مساج مغربي', ur: 'مراکش مساج', ur_roman: 'Moroccan Massage', hi: 'मोरक्कन मसाज', bn: 'মরক্কান ম্যাসাজ', tl: 'Moroccan Massage',
    ml: 'മൊറോക്കൻ മസാജ്', ta: 'மொராக்கோ மசாஜ்', fa: 'ماساژ مراکشی', tr: 'Fas Masajı', fr: 'Massage marocain', es: 'Masaje marroquí', ru: 'Марокканский массаж', zh: '摩洛哥精油按摩',
  },
  '90-Min Royal Serenity Couples Ritual': {
    ar: 'جلسة الأزواج الملكية 90 دقيقة', ur: '90 منٹ رائل کپل مساج', ur_roman: '90-Min Royal Couple Ritual', hi: '90-मिनट रॉयल कपल्स रिचुअल', bn: '৯০ মিনিট রয়্যাল কাপল রিট্যুয়াল', tl: '90-Min Royal Couples Ritual',
    ml: '90-മിനിറ്റ് റോയൽ കപ്പിൾസ് റിച്വൽ', ta: '90-நிமிட ராயல் தம்பதியர் சடங்கு', fa: 'پکیج زوجین سلطنتی ۹۰ دقیقه‌ای', tr: '90 Dk Kraliyet Çift Ritüeli', fr: 'Rituel Royal Couple 90 min', es: 'Ritual Real de Parejas 90 min', ru: 'Королевский спа-ритуал для двоих 90 мин', zh: '90分钟皇家双人水疗套餐',
  },
  'Executive Haircut & Royal Shave': {
    ar: 'قصة شعر تنفيذية وحلاقة ملكية', ur: 'ایگزیکٹو ہیئر کٹ اور رائل شیو', ur_roman: 'Executive Haircut aur Royal Shave', hi: 'एग्ज़ीक्यूटिव हेयरकट और रॉयल शेव', bn: 'এক্সিকিউটিভ হেয়ারকাট ও রয়্যাল শেভ', tl: 'Executive Haircut at Royal Shave',
    ml: 'എക്സിക്യൂട്ടീവ് ഹെയർകട്ടും റോയൽ ഷേവും', ta: 'எக்ஸிக்யூட்டிவ் ஹேர்கட் & ராயல் ஷேவ்', fa: 'کوتاهی مو و اصلاح سلطنتی', tr: 'Özel Saç Kesimi ve Tıraş', fr: 'Coupe Executive & Rasage Royal', es: 'Corte Ejecutivo y Afeitado Real', ru: 'Мужская стрижка и королевское бритьё', zh: '尊享剪发与皇家修面',
  },
  'Silk Keratin & Signature Blowout': {
    ar: 'كيراتين الحرير وتصفيف الشعر', ur: 'سلک کیراٹین اور بلو آؤٹ', ur_roman: 'Silk Keratin aur Blowout', hi: 'सिल्क केराटिन और ब्लोआउट', bn: 'সিল্ক কেরাটিন ও ব্লোআউট', tl: 'Silk Keratin at Blowout',
    ml: 'സിൽക്ക് കെരാറ്റിൻ & ബ്ലോഔട്ട്', ta: 'சில்க் கெராட்டின் & ப்ளோஅவுட்', fa: 'کراتین ابریشم و براشینگ', tr: 'İpek Keratin ve Fön', fr: 'Kératine Soie & Brushing', es: 'Keratina Seda y Peinado', ru: 'Шёлковый кератин и укладка', zh: '丝滑角蛋白护理与吹风造型',
  },
  'Event & Bridal Hair Styling': {
    ar: 'تصفيف شعر للمناسبات والعرائس', ur: 'ایونٹ اور برائیڈل ہیئر اسٹائلنگ', ur_roman: 'Event aur Bridal Hair Styling', hi: 'इवेंट और ब्राइडल हेयर स्टाइलिंग', bn: 'ইভেন্ট ও ব্রাইডাল হেয়ার স্টাইলিং', tl: 'Event at Bridal Hair Styling',
    ml: 'ബ്രൈഡൽ & ഇവന്റ് ഹെയർ സ്റ്റൈലിംഗ്', ta: 'மணப்பெண் & விழா சிகை அலங்காரம்', fa: 'آرایش موی مجلسی و عروس', tr: 'Özel Gün ve Gelin Saç Tasarımı', fr: 'Coiffure Mariée & Événements', es: 'Peinado de Novia y Eventos', ru: 'Свадебная и вечерняя укладка', zh: '宴会与新娘美发造型',
  },
  'Hydra-Glow Vitamin C Facial': {
    ar: 'تنظيف الوجه هيدرا جلو بفيتامين سي', ur: 'ہائیڈرا گلو وٹامن سی فیشل', ur_roman: 'Hydra-Glow Vitamin C Facial', hi: 'हाइड्रा-ग्लो विटामिन सी फेशियल', bn: 'হাইড্রা-গ্লো ভিটামিন সি ফেসিয়াল', tl: 'Hydra-Glow Vitamin C Facial',
    ml: 'ഹൈഡ്രാ-ഗ്ലോ വിറ്റാമിൻ സി ഫേഷ്യൽ', ta: 'ஹைட்ரா-க்ளோ வைட்டமின் சி ஃபேஷியல்', fa: 'فیشیال هیدراگلو ویتامین سی', tr: 'Hydra-Glow C Vitamini Yüz Bakımı', fr: 'Soin Hydra-Glow Vitamine C', es: 'Facial Hydra-Glow Vitamina C', ru: 'Уход для лица Hydra-Glow с витамином C', zh: '水光维C面部护理',
  },
  '24K Gold Collagen Lifting Ritual': {
    ar: 'طقوس شد الوجه بالذهب عيار 24', ur: '24K گولڈ کولیجن فیشل', ur_roman: '24K Gold Collagen Lifting Ritual', hi: '24K गोल्ड कोलेजन लिफ्टिंग फेशियल', bn: '24K গোল্ড কোলাজেন লিফটিং ফেসিয়াল', tl: '24K Gold Collagen Facial',
    ml: '24K ഗോൾഡ് കൊളാജൻ ഫേഷ്യൽ', ta: '24K கோல்ட் கொலாஜன் ஃபேஷியல்', fa: 'فیشیال لیفتینگ طلای ۲۴ عیار', tr: '24K Altın Kolajen Yüz Bakımı', fr: 'Rituel Lifting Or 24K Collagène', es: 'Ritual Lifting Oro 24K Colágeno', ru: 'Лифтинг-уход с золотом 24K', zh: '24K黄金胶原提升护理',
  },
  'Deep Pore Charcoal Detox Facial': {
    ar: 'تنظيف المسام العميق بالفحم', ur: 'ڈیپ پور چارکول ڈیٹاکس فیشل', ur_roman: 'Deep Pore Charcoal Detox Facial', hi: 'डीप पोर चारकोल डिटॉक्स फेशियल', bn: 'ডিপ পোর চারকোল ডিটক্স ফেসিয়াল', tl: 'Deep Pore Charcoal Detox Facial',
    ml: 'ചാർക്കോൾ ഡീറ്റോക്സ് ഫേഷ്യൽ', ta: 'கரி நச்சு நீக்க ஃபேஷியல்', fa: 'فیشیال پاک‌سازی عمیق با زغال فعال', tr: 'Derin Gözenek Kömür Detoks Bakımı', fr: 'Soin Détox Charbon Pores Profonds', es: 'Facial Detox Carbón Poros Profundos', ru: 'Глубокая детокс-чистка углём', zh: '深层毛孔竹炭排毒面部护理',
  },
  'Complete Home Grooming & Spa Package': {
    ar: 'باقة السبا والعناية المنزلية الكاملة', ur: 'مکمل ہوم گرومنگ اور سپا پیکیج', ur_roman: 'Mukammal Home Grooming aur Spa Package', hi: 'संपूर्ण होम ग्रूमिंग और स्पा पैकेज', bn: 'সম্পূর্ণ হোম গ্রুমিং ও স্পা প্যাকেজ', tl: 'Kumpletong Home Grooming at Spa Package',
    ml: 'സമ്പൂർണ്ണ ഹോം ഗ്രൂമിംഗ് & സ്പാ പാക്കേജ്', ta: 'முழுமையான வீட்டு ஸ்பா தொகுப்பு', fa: 'پکیج کامل اسپا و آرایش در منزل', tr: 'Tam Evde Bakım ve Spa Paketi', fr: 'Forfait Complet Spa & Soins à domicile', es: 'Paquete Completo de Spa en Casa', ru: 'Полный пакет спа и ухода на дому', zh: '尊享上门造型与水疗套餐',
  },
  'Luxury Mani-Pedi Spa Deluxe': {
    ar: 'مانيكير وباديكير سبا فاخر', ur: 'لگژری مینی پیڈی سپا ڈیلکس', ur_roman: 'Luxury Mani-Pedi Spa Deluxe', hi: 'लक्ज़री मैनी-पेडी स्पा डीलक्स', bn: 'লাক্সারি ম্যানি-পেডি স্পা ডিলাক্স', tl: 'Luxury Mani-Pedi Spa Deluxe',
    ml: 'ലക്ഷ്വറി മാനി-പെഡി സ്പാ ഡീലക്സ്', ta: 'லக்ஸரி மனி-பெடி ஸ்பா டீலக்ஸ்', fa: 'مانیکور و پدیکور لوکس اسپا', tr: 'Lüks Manikür-Pedikür Spa', fr: 'Manucure-Pédicure Spa Deluxe', es: 'Mani-Pedi Spa de Lujo', ru: 'Люкс спа маникюр и педикюр', zh: '奢华手足水疗护理',
  },
  'Facial & Deep Tissue Massage': {
    ar: 'تنظيف البشرة ومساج الأنسجة العميقة', ur: 'فیشل اور ڈیپ ٹشو مساج', ur_roman: 'Facial aur Deep Tissue Massage', hi: 'फेशियल और डीप टिश्यू मसाज', bn: 'ফেসিয়াল ও ডিপ টিস্যু ম্যাসাজ', tl: 'Facial at Deep Tissue Massage',
    ml: 'ഫേഷ്യൽ & ഡീപ് ടിഷ്യു മസാജ്', ta: 'ஃபேஷியல் & ஆழ்ந்த திசு மசாஜ்', fa: 'فیشیال و ماساژ بافت عمیق', tr: 'Yüz Bakımı ve Derin Doku Masajı', fr: 'Facial & Massage profond', es: 'Facial y Masaje profundo', ru: 'Уход за лицом и глубокий массаж', zh: '面部护理与深层按摩',
  },
  'Unisex': {
    ar: 'للجنسين', ur: 'یونیسیکس', ur_roman: 'Unisex', hi: 'यूनिसेक्स', bn: 'ইউনিসেক্স', tl: 'Unisex',
    ml: 'യൂണിസെക്സ്', ta: 'இருபாலருக்கும்', fa: 'مشترک', tr: 'Unisex', fr: 'Mixte', es: 'Unisex', ru: 'Унисекс', zh: '男女通用',
  },
  'Ladies': {
    ar: 'للنساء', ur: 'خواتین', ur_roman: 'Khawateen', hi: 'महिलाएं', bn: 'মহিলা', tl: 'Babae',
    ml: 'സ്ത്രീകൾ', ta: 'பெண்கள்', fa: 'بانوان', tr: 'Kadın', fr: 'Femmes', es: 'Damas', ru: 'Женщинам', zh: '女士',
  },
  'Gents': {
    ar: 'للرجال', ur: 'مرد حضرات', ur_roman: 'Mard Hazraat', hi: 'पुरुष', bn: 'পুরুষ', tl: 'Lalaki',
    ml: 'പുരുഷന്മാർ', ta: 'ஆண்கள்', fa: 'آقایان', tr: 'Erkek', fr: 'Hommes', es: 'Caballeros', ru: 'Мужчинам', zh: '男士',
  },
  'VIP & Couples': {
    ar: 'VIP والأزواج', ur: 'VIP اور جوڑے', ur_roman: 'VIP aur Couples', hi: 'VIP और कपल्स', bn: 'VIP ও কাপল', tl: 'VIP at Couples',
    ml: 'VIP & ദമ്പതികൾ', ta: 'VIP & தம்பதியர்', fa: 'VIP و زوجین', tr: 'VIP ve Çiftler', fr: 'VIP & Couples', es: 'VIP y Parejas', ru: 'VIP и пары', zh: 'VIP与双人',
  },
  'BOOK': {
    ar: 'احجز', ur: 'بک کریں', ur_roman: 'BOOK', hi: 'बुक करें', bn: 'বুক', tl: 'I-BOOK',
    ml: 'ബുക്ക്', ta: 'முன்பதிவு', fa: 'رزرو', tr: 'REZERVE', fr: 'RÉSERVER', es: 'RESERVAR', ru: 'ЗАКАЗАТЬ', zh: '预订',
  },
  'Book Now': {
    ar: 'احجز الآن', ur: 'ابھی بک کریں', ur_roman: 'Abhi Book Karein', hi: 'अभी बुक करें', bn: 'এখনই বুক করুন', tl: 'Mag-book Ngayon',
    ml: 'ഇപ്പോൾ ബുക്ക് ചെയ്യുക', ta: 'இப்போதே முன்பதிவு', fa: 'اکنون رزرو کنید', tr: 'Şimdi Rezerve Et', fr: 'Réserver maintenant', es: 'Reservar ahora', ru: 'Забронировать', zh: '立即预订',
  },
  'Book Appointment': {
    ar: 'احجز موعداً', ur: 'اپوائنٹمنٹ بک کریں', ur_roman: 'Appointment Book Karein', hi: 'अपॉइंटमेंट बुक करें', bn: 'অ্যাপয়েন্টমেন্ট বুক করুন', tl: 'Mag-book ng Appointment',
    ml: 'അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്യുക', ta: 'நேரம் முன்பதிவு செய்', fa: 'رزرو نوبت', tr: 'Randevu Al', fr: 'Prendre rendez-vous', es: 'Reservar cita', ru: 'Записаться', zh: '预约服务',
  },
  'Top Rated Available Specialist': {
    ar: 'أفضل أخصائي متاح', ur: 'بہترین دستیاب ماہر', ur_roman: 'Top Rated Available Specialist', hi: 'सर्वश्रेष्ठ उपलब्ध विशेषज्ञ', bn: 'সেরা উপলব্ধ বিশেষজ্ঞ', tl: 'Pinakamahusay na Espesyalista',
    ml: 'മികച്ച സ്പെഷ്യലിസ്റ്റ്', ta: 'சிறந்த நிபுணர்', fa: 'بهترین متخصص در دسترس', tr: 'En İyi Uzman', fr: 'Spécialiste le mieux noté', es: 'Especialista mejor valorado', ru: 'Лучший доступный мастер', zh: '高评分可用技师',
  },
  'Lavender Calm': {
    ar: 'لافندر مريح', ur: 'لیوینڈر سکون', ur_roman: 'Lavender Calm', hi: 'लैवेंडर काम', bn: 'ল্যাভেন্ডার কাম', tl: 'Lavender Calm',
    ml: 'ലാവെൻഡർ കാം', ta: 'லாவெண்டர் அமைதி', fa: 'آرامش اسطوخودوس', tr: 'Lavanta Ferahlığı', fr: 'Lavande Apaisante', es: 'Lavanda Relajante', ru: 'Лаванда', zh: '薰衣草舒缓',
  },
  'Eucalyptus Fresh': {
    ar: 'أوكالبتوس منعش', ur: 'یوکلپٹس تازگی', ur_roman: 'Eucalyptus Fresh', hi: 'यूकेलिप्टस फ्रेश', bn: 'ইউক্যালিপটাস ফ্রেশ', tl: 'Eucalyptus Fresh',
    ml: 'യൂക്കാലിപ്റ്റസ് ഫ്രഷ്', ta: 'யூகலிப்டஸ் புத்துணர்ச்சி', fa: 'اکالیپتوس تازه', tr: 'Okaliptüs Ferahlığı', fr: 'Eucalyptus Frais', es: 'Eucalipto Fresco', ru: 'Эвкалипт', zh: '尤加利清新',
  },
  'Royal Oud & Amber': {
    ar: 'عود ملكي وعنبر', ur: 'رائل عود اور عنبر', ur_roman: 'Royal Oud aur Amber', hi: 'रॉयल ऊद और अंबर', bn: 'রয়্যাল উদ ও অ্যাম্বার', tl: 'Royal Oud at Amber',
    ml: 'റോയൽ ഊദ് & ആംബർ', ta: 'ராயல் ஊத் & அம்பர்', fa: 'عود و عنبر سلطنتی', tr: 'Kraliyet Ud ve Amber', fr: 'Oud Royal & Ambre', es: 'Oud Real y Ámbar', ru: 'Королевский уд и амбра', zh: '皇家沉香琥珀',
  },
  'Sweet Almond (Unscented)': {
    ar: 'لوز حلو (بدون عطر)', ur: 'میٹھا بادام (بغیر خوشبو)', ur_roman: 'Sweet Almond (Unscented)', hi: 'मीठा बादाम (बिना खुशबू)', bn: 'মিষ্টি বাদাম (গন্ধহীন)', tl: 'Sweet Almond (Walang Amoy)',
    ml: 'സ്വീറ്റ് ആൽമണ്ട്', ta: 'இனிப்பு பாதாம்', fa: 'بادام شیرین (بدون بو)', tr: 'Tatlı Badem (Kokusuz)', fr: 'Amande douce (sans parfum)', es: 'Almendra dulce (sin aroma)', ru: 'Сладкий миндаль (без запаха)', zh: '甜杏仁油（无香）',
  },
  'Light': {
    ar: 'خفيف', ur: 'ہلکا', ur_roman: 'Halka', hi: 'हल्का', bn: 'হালকা', tl: 'Mahina',
    ml: 'കുറഞ്ഞത്', ta: 'லேசான', fa: 'ملایم', tr: 'Hafif', fr: 'Léger', es: 'Suave', ru: 'Лёгкий', zh: '轻柔',
  },
  'Medium': {
    ar: 'متوسط', ur: 'درمیانہ', ur_roman: 'Darmiyana', hi: 'मध्यम', bn: 'মাঝারি', tl: 'Katamtaman',
    ml: 'മിതമായത്', ta: 'நடுத்தர', fa: 'متوسط', tr: 'Orta', fr: 'Moyen', es: 'Medio', ru: 'Средний', zh: '适中',
  },
  'Firm': {
    ar: 'قوي', ur: 'مضبوط', ur_roman: 'Tez', hi: 'तेज़', bn: 'জোরে', tl: 'Malakas',
    ml: 'ശക്തമായത്', ta: 'வலுவான', fa: 'محکم', tr: 'Sert', fr: 'Ferme', es: 'Firme', ru: 'Сильный', zh: '重度',
  },
  'Open 24/7': {
    ar: 'مفتوح 24/7', ur: '24/7 کھلا ہے', ur_roman: '24/7 Khula Hai', hi: '24/7 खुला', bn: '২৪/৭ খোলা', tl: 'Bukas 24/7',
    ml: '24/7 തുറന്നിരിക്കുന്നു', ta: '24/7 திறந்திருக்கும்', fa: 'باز ۲۴/۷', tr: '7/24 Açık', fr: 'Ouvert 24h/24', es: 'Abierto 24/7', ru: 'Круглосуточно', zh: '24小时营业',
  },

  // === SMART DRIVE ===
  'SMART DRIVE': {
    ar: 'سمارت درايف', ur: 'سمارٹ ڈرائیو', ur_roman: 'SMART DRIVE', hi: 'स्मार्ट ड्राइव', bn: 'স্মার্ট ড্রাইভ', tl: 'SMART DRIVE',
    ml: 'സ്മാർട്ട് ഡ്രൈവ്', ta: 'ஸ்மார்ட் டிரைவ்', fa: 'اسمارت درایو', tr: 'SMART DRIVE', fr: 'SMART DRIVE', es: 'SMART DRIVE', ru: 'SMART DRIVE', zh: '智驾货运',
  },
  'SMART DRIVE — Rides, Pickups & Recovery': {
    ar: 'سمارت درايف — توصيل، بيك أب وسطحات', ur: 'سمارٹ ڈرائیو — رائیڈز، پک اپ اور ریکوری', ur_roman: 'SMART DRIVE — Rides, Pickups aur Recovery', hi: 'स्मार्ट ड्राइव — राइड, पिकअप और रिकवरी', bn: 'স্মার্ট ড্রাইভ — রাইড, পিকআপ ও রিকভারি', tl: 'SMART DRIVE — Rides, Pickups at Recovery',
    ml: 'സ്മാർട്ട് ഡ്രൈവ് — റൈഡുകൾ, പിക്കപ്പ് & റിക്കവറി', ta: 'ஸ்மார்ட் டிரைவ் — சவாரி, பிக்கப் & ரெக்கவரி', fa: 'اسمارت درایو — سفر، وانت و یدک‌کش', tr: 'SMART DRIVE — Araç, Kamyonet ve Çekici', fr: 'SMART DRIVE — Trajets, Pickup & Dépannage', es: 'SMART DRIVE — Viajes, Pickup y Grúa', ru: 'SMART DRIVE — Поездки, пикапы и эвакуатор', zh: '智驾货运 — 出行、货车与救援车',
  },
  'Instant Bike, Car, 1-10 Ton Trucks & 24/7 Recovery': {
    ar: 'دراجة، سيارة، شاحنات 1-10 طن وسطحة 24/7', ur: 'فوری بائیک، کار، 1-10 ٹن ٹرک اور 24/7 ریکوری', ur_roman: 'Fauri Bike, Car, 1-10 Ton Trucks aur 24/7 Recovery', hi: 'तुरंत बाइक, कार, 1-10 टन ट्रक और 24/7 रिकवरी', bn: 'তাৎক্ষণিক বাইক, কার, ১-১০ টন ট্রাক ও ২৪/৭ রিকভারি', tl: 'Mabilis na Bike, Car, 1-10 Ton Truck at 24/7 Recovery',
    ml: 'ബൈക്ക്, കാർ, 1-10 ടൺ ട്രക്കുകൾ & 24/7 റിക്കവറി', ta: 'உடனடி பைக், கார், 1-10 டன் லாரி & 24/7 ரெக்கவரி', fa: 'موتور، خودرو، کامیون ۱ تا ۱۰ تن و امداد شبانه‌روزی', tr: 'Anında Motor, Araç, 1-10 Ton Kamyon & 7/24 Çekici', fr: 'Moto, Voiture, Camions 1-10 T & Dépannage 24/7', es: 'Moto, Auto, Camiones 1-10 Ton y Grúa 24/7', ru: 'Мото, авто, грузовики 1-10 т и эвакуатор 24/7', zh: '即时摩托、轿车、1-10吨货车及24小时救援',
  },
  'Recovery': {
    ar: 'سطحة / إنقاذ', ur: 'ریکوری', ur_roman: 'Recovery', hi: 'रिकवरी', bn: 'রিকভারি', tl: 'Recovery',
    ml: 'റിക്കവറി', ta: 'ரெக்கவரி', fa: 'یدک‌کش', tr: 'Çekici', fr: 'Dépannage', es: 'Grúa', ru: 'Эвакуатор', zh: '道路救援车',
  },
  'Recovery Vehicle': {
    ar: 'مركبة إنقاذ / سطحة', ur: 'ریکوری گاڑی', ur_roman: 'Recovery Gaari', hi: 'रिकवरी वाहन', bn: 'রিকভারি গাড়ি', tl: 'Recovery Vehicle',
    ml: 'റിക്കവറി വാഹനം', ta: 'ரெக்கவரி வாகனம்', fa: 'خودرو یدک‌کش', tr: 'Çekici Araç', fr: 'Dépanneuse', es: 'Vehículo Grúa', ru: 'Эвакуатор', zh: '救援拖车',
  },
  'Flatbed Recovery': {
    ar: 'سطحة هيدروليك', ur: 'فلیٹ بیڈ ریکوری', ur_roman: 'Flatbed Recovery', hi: 'फ्लैटबेड रिकवरी', bn: 'ফ্ল্যাটবেড রিকভারি', tl: 'Flatbed Recovery',
    ml: 'ഫ്ലാറ്റ്ബെഡ് റിക്കവറി', ta: 'ஃபிளாட்பெட் ரெக்கவரி', fa: 'یدک‌کش کفی', tr: 'Platform Çekici', fr: 'Dépanneuse plateau', es: 'Grúa plataforma', ru: 'Эвакуатор с платформой', zh: '平板救援车',
  },
  'Pickup 1 Ton': {
    ar: 'بيك أب 1 طن', ur: 'پک اپ 1 ٹن', ur_roman: 'Pickup 1 Ton', hi: 'पिकअप 1 टन', bn: 'পিকআপ ১ টন', tl: 'Pickup 1 Ton',
    ml: 'പിക്കപ്പ് 1 ടൺ', ta: 'பிக்கப் 1 டன்', fa: 'وانت ۱ تن', tr: 'Kamyonet 1 Ton', fr: 'Pickup 1 Tonne', es: 'Pickup 1 Ton', ru: 'Пикап 1 тонна', zh: '1吨货车',
  },
  'Pickup 1.5 Ton': {
    ar: 'بيك أب 1.5 طن', ur: 'پک اپ 1.5 ٹن', ur_roman: 'Pickup 1.5 Ton', hi: 'पिकअप 1.5 टन', bn: 'পিকআপ ১.৫ টন', tl: 'Pickup 1.5 Ton',
    ml: 'പിക്കപ്പ് 1.5 ടൺ', ta: 'பிக்கப் 1.5 டன்', fa: 'وانت ۱.۵ تن', tr: 'Kamyonet 1.5 Ton', fr: 'Pickup 1.5 Tonne', es: 'Pickup 1.5 Ton', ru: 'Пикап 1.5 тонны', zh: '1.5吨货车',
  },
  'Pickup 3 Ton': {
    ar: 'بيك أب 3 طن', ur: 'پک اپ 3 ٹن', ur_roman: 'Pickup 3 Ton', hi: 'पिकअप 3 टन', bn: 'পিকআপ ৩ টন', tl: 'Pickup 3 Ton',
    ml: 'പിക്കപ്പ് 3 ടൺ', ta: 'பிக்கப் 3 டன்', fa: 'کامیونت ۳ تن', tr: 'Kamyonet 3 Ton', fr: 'Pickup 3 Tonnes', es: 'Pickup 3 Ton', ru: 'Грузовик 3 тонны', zh: '3吨货车',
  },
  'Motorcycle / Bike': {
    ar: 'دراجة نارية', ur: 'موٹر سائیکل / بائیک', ur_roman: 'Motorcycle / Bike', hi: 'मोटरसाइकिल / बाइक', bn: 'মোটরসাইকেল / বাইক', tl: 'Motorsiklo / Bike',
    ml: 'മോട്ടോർസൈക്കിൾ / ബൈക്ക്', ta: 'மோட்டார் சைக்கிள் / பைக்', fa: 'موتورسیکلت', tr: 'Motosiklet', fr: 'Moto', es: 'Motocicleta', ru: 'Мотоцикл / байк', zh: '摩托车',
  },
  'Car / Sedan': {
    ar: 'سيارة / سيدان', ur: 'کار / سیڈان', ur_roman: 'Car / Sedan', hi: 'कार / सेडान', bn: 'কার / সেডান', tl: 'Kotse / Sedan',
    ml: 'കാർ / സെഡാൻ', ta: 'கார் / செடான்', fa: 'خودرو سواری', tr: 'Otomobil / Sedan', fr: 'Voiture / Berline', es: 'Auto / Sedán', ru: 'Автомобиль / седан', zh: '轿车',
  },
  'Bike': {
    ar: 'دراجة', ur: 'بائیک', ur_roman: 'Bike', hi: 'बाइक', bn: 'বাইক', tl: 'Bike',
    ml: 'ബൈക്ക്', ta: 'பைக்', fa: 'موتور', tr: 'Motor', fr: 'Moto', es: 'Moto', ru: 'Байк', zh: '摩托',
  },
  'Car': {
    ar: 'سيارة', ur: 'کار', ur_roman: 'Car', hi: 'कार', bn: 'কার', tl: 'Kotse',
    ml: 'കാർ', ta: 'கார்', fa: 'خودرو', tr: 'Araç', fr: 'Voiture', es: 'Auto', ru: 'Авто', zh: '轿车',
  },
  'Cash Payment': {
    ar: 'الدفع نقداً', ur: 'کیش ادائیگی', ur_roman: 'Cash Payment', hi: 'नकद भुगतान', bn: 'নগদ পেমেন্ট', tl: 'Cash Payment',
    ml: 'ക്യാഷ് പേയ്‌മെന്റ്', ta: 'ரொக்கப் பணம்', fa: 'پرداخت نقدی', tr: 'Nakit Ödeme', fr: 'Paiement en espèces', es: 'Pago en efectivo', ru: 'Оплата наличными', zh: '现金支付',
  },
  'Card Payment': {
    ar: 'الدفع بالبطاقة', ur: 'کارڈ ادائیگی', ur_roman: 'Card Payment', hi: 'कार्ड भुगतान', bn: 'কার্ড পেমেন্ট', tl: 'Bayad sa Card',
    ml: 'കാർഡ് പേയ്‌മെന്റ്', ta: 'கார்டு கட்டணம்', fa: 'پرداخت با کارت', tr: 'Kartla Ödeme', fr: 'Paiement par carte', es: 'Pago con tarjeta', ru: 'Оплата картой', zh: '银行卡支付',
  },
  'Apple Pay': {
    ar: 'آبل باي', ur: 'ایپل پے', ur_roman: 'Apple Pay', hi: 'एप्पल पे', bn: 'অ্যাপল পে', tl: 'Apple Pay',
    ml: 'ആപ്പിൾ പേ', ta: 'ஆப்பிள் பே', fa: 'اپل پی', tr: 'Apple Pay', fr: 'Apple Pay', es: 'Apple Pay', ru: 'Apple Pay', zh: 'Apple Pay 支付',
  },
  'Bank Transfer': {
    ar: 'تحويل بنكي', ur: 'بینک ٹرانسفر', ur_roman: 'Bank Transfer', hi: 'बैंक ट्रांसफर', bn: 'ব্যাংক ট্রান্সফার', tl: 'Bank Transfer',
    ml: 'ബാങ്ക് ട്രാൻസ്ഫർ', ta: 'வங்கிப் பரிமாற்றம்', fa: 'انتقال بانکی', tr: 'Banka Havalesi', fr: 'Virement bancaire', es: 'Transferencia bancaria', ru: 'Банковский перевод', zh: '银行转账',
  },
  'Set Pickup Pin': {
    ar: 'تحديد موقع الاستلام', ur: 'پک اپ پن سیٹ کریں', ur_roman: 'Pickup Pin Set Karein', hi: 'पिकअप पिन सेट करें', bn: 'পিকআপ পিন সেট করুন', tl: 'Itakda ang Pickup Pin',
    ml: 'പിക്കപ്പ് പിൻ സെറ്റ് ചെയ്യുക', ta: 'பிக்கப் பின் அமை', fa: 'تعیین پین مبدا', tr: 'Alış Pinini Ayarla', fr: 'Définir point de départ', es: 'Fijar punto de recogida', ru: 'Точка подачи', zh: '设置取货定位',
  },
  'Set Drop-off Pin': {
    ar: 'تحديد موقع التوصيل', ur: 'ڈراپ آف پن سیٹ کریں', ur_roman: 'Drop-off Pin Set Karein', hi: 'ड्रॉप-ऑफ पिन सेट करें', bn: 'ড্রপ-অফ পিন সেট করুন', tl: 'Itakda ang Drop-off Pin',
    ml: 'ഡ്രോപ്പ്-ഓഫ് പിൻ സെറ്റ് ചെയ്യുക', ta: 'சேரும் இடப் பின் அமை', fa: 'تعیین پین مقصد', tr: 'Teslim Pinini Ayarla', fr: 'Définir point d’arrivée', es: 'Fijar destino', ru: 'Точка назначения', zh: '设置送达定位',
  },
  'Sender Pays (At Pickup)': {
    ar: 'المرسل يدفع (عند الاستلام)', ur: 'بھیجنے والا ادا کرے گا (پک اپ پر)', ur_roman: 'Bhejne Wala Pay Karega (Pickup Par)', hi: 'भेजने वाला भुगतान करेगा (पिकअप पर)', bn: 'প্রেরক পরিশোধ করবেন (পিকআপে)', tl: 'Magbabayad ang Sender (Sa Pickup)',
    ml: 'അയക്കുന്നയാൾ അടയ്ക്കും', ta: 'அனுப்புபவர் செலுத்துவார்', fa: 'پرداخت توسط فرستنده (در مبدا)', tr: 'Gönderen Öder (Alışta)', fr: 'Payé par l’expéditeur', es: 'Paga el remitente', ru: 'Платит отправитель', zh: '寄件人付款（取件时）',
  },
  'Receiver Pays (On Delivery)': {
    ar: 'المستلم يدفع (عند التسليم)', ur: 'وصول کرنے والا ادا کرے گا (ڈلیوری پر)', ur_roman: 'Lene Wala Pay Karega (Delivery Par)', hi: 'प्राप्तकर्ता भुगतान करेगा (डिलीवरी पर)', bn: 'প্রাপক পরিশোধ করবেন (ডেলিভারিতে)', tl: 'Magbabayad ang Receiver (Sa Delivery)',
    ml: 'സ്വീകരിക്കുന്നയാൾ അടയ്ക്കും', ta: 'பெறுபவர் செலுத்துவார்', fa: 'پرداخت توسط گیرنده (در مقصد)', tr: 'Alıcı Öder (Teslimatta)', fr: 'Payé par le destinataire', es: 'Paga el destinatario', ru: 'Платит получатель', zh: '收件人付款（送达时）',
  },
  'Type Pickup location...': {
    ar: 'اكتب موقع الاستلام...', ur: 'پک اپ جگہ لکھیں...', ur_roman: 'Pickup jagah likhein...', hi: 'पिकअप स्थान लिखें...', bn: 'পিকআপ ঠিকানা লিখুন...', tl: 'I-type ang pickup location...',
    ml: 'പിക്കപ്പ് സ്ഥലം ടൈപ്പ് ചെയ്യുക...', ta: 'எடுக்கும் இடத்தை தட்டச்சு செய்க...', fa: 'آدرس مبدا را وارد کنید...', tr: 'Alış adresini yazın...', fr: 'Entrez le lieu de départ...', es: 'Escribe la dirección de recogida...', ru: 'Введите адрес подачи...', zh: '输入取货地址...',
  },
  'Type Drop-off location...': {
    ar: 'اكتب موقع التوصيل...', ur: 'ڈراپ آف جگہ لکھیں...', ur_roman: 'Drop-off jagah likhein...', hi: 'ड्रॉप-ऑफ स्थान लिखें...', bn: 'ড্রপ-অফ ঠিকানা লিখুন...', tl: 'I-type ang drop-off location...',
    ml: 'ഡ്രോപ്പ്-ഓഫ് സ്ഥലം ടൈപ്പ് ചെയ്യുക...', ta: 'சேரும் இடத்தை தட்டச்சு செய்க...', fa: 'آدرس مقصد را وارد کنید...', tr: 'Teslim adresini yazın...', fr: 'Entrez la destination...', es: 'Escribe el destino...', ru: 'Введите адрес доставки...', zh: '输入送达地址...',
  },
  'Pickup Pin': {
    ar: 'موقع الاستلام', ur: 'پک اپ پن', ur_roman: 'Pickup Pin', hi: 'पिकअप पिन', bn: 'পিকআপ পিন', tl: 'Pickup Pin',
    ml: 'പിക്കപ്പ് പിൻ', ta: 'பிக்கப் பின்', fa: 'پین مبدا', tr: 'Alış Pini', fr: 'Point départ', es: 'Pin recogida', ru: 'Точка подачи', zh: '取货定位',
  },
  'Drop-off Pin': {
    ar: 'موقع التوصيل', ur: 'ڈراپ آف پن', ur_roman: 'Drop-off Pin', hi: 'ड्रॉप-ऑफ पिन', bn: 'ড্রপ-অফ পিন', tl: 'Drop-off Pin',
    ml: 'ഡ്രോപ്പ്-ഓഫ് പിൻ', ta: 'சேரும் பின்', fa: 'پین مقصد', tr: 'Teslim Pini', fr: 'Point arrivée', es: 'Pin destino', ru: 'Точка доставки', zh: '送达定位',
  },
  'Cash Payment — Pay Cash to Driver on Delivery': {
    ar: 'الدفع نقداً — ادفع كاش للسائق عند التسليم', ur: 'کیش ادائیگی — ڈلیوری پر ڈرائیور کو کیش دیں', ur_roman: 'Cash Payment — Delivery par Driver ko Cash dein', hi: 'नकद भुगतान — डिलीवरी पर ड्राइवर को दें', bn: 'নগদ পেমেন্ট — ডেলিভারিতে ড্রাইভারকে দিন', tl: 'Cash Payment — Magbayad ng Cash sa Driver',
    ml: 'ക്യാഷ് പേയ്‌മെന്റ് — ഡെലിവറിയിൽ നൽകുക', ta: 'ரொக்கப் பணம் — டெலிவரியில் செலுத்தவும்', fa: 'پرداخت نقدی به راننده هنگام تحویل', tr: 'Nakit Ödeme — Teslimatta Sürücüye Öde', fr: 'Paiement en espèces à la livraison', es: 'Pago en efectivo al conductor', ru: 'Наличные водителю при получении', zh: '现金支付 — 货到付款给司机',
  },

  // === EATS, MART, MARKETPLACE ===
  'SMART CHOICE EATS': {
    ar: 'سمارت تشويس إيتس', ur: 'سمارٹ چوائس ایٹس', ur_roman: 'SMART CHOICE EATS', hi: 'स्मार्ट चॉइस ईट्स', bn: 'স্মার্ট চয়েস ইটস', tl: 'SMART CHOICE EATS',
    ml: 'സ്മാർട്ട് ചോയ്സ് ഈറ്റ്സ്', ta: 'ஸ்மார்ட் சாய்ஸ் ஈட்ஸ்', fa: 'اسمارت چویس ایتس', tr: 'SMART CHOICE EATS', fr: 'SMART CHOICE EATS', es: 'SMART CHOICE EATS', ru: 'SMART CHOICE EATS', zh: '智选美食',
  },
  'SMART CHOICE MART': {
    ar: 'سمارت تشويس مارت', ur: 'سمارٹ چوائس مارٹ', ur_roman: 'SMART CHOICE MART', hi: 'स्मार्ट चॉइस मार्ट', bn: 'স্মার্ট চয়েস মার্ট', tl: 'SMART CHOICE MART',
    ml: 'സ്മാർട്ട് ചോയ്സ് മാർട്ട്', ta: 'ஸ்மார்ட் சாய்ஸ் மார்ட்', fa: 'اسمارت چویس مارت', tr: 'SMART CHOICE MART', fr: 'SMART CHOICE MART', es: 'SMART CHOICE MART', ru: 'SMART CHOICE MART', zh: '智选超市',
  },
  'SMART CHOICE MARKETPLACE': {
    ar: 'سوق سمارت تشويس', ur: 'سمارٹ چوائس مارکیٹ پلیس', ur_roman: 'SMART CHOICE MARKETPLACE', hi: 'स्मार्ट चॉइस मार्केटप्लेस', bn: 'স্মার্ট চয়েস মার্কেটপ্লেস', tl: 'SMART CHOICE MARKETPLACE',
    ml: 'സ്മാർട്ട് ചോയ്സ് മാർക്കറ്റ്പ്ലേസ്', ta: 'ஸ்மார்ட் சாய்ஸ் சந்தை', fa: 'بازار اسمارت چویس', tr: 'SMART CHOICE PAZARYERİ', fr: 'SMART CHOICE MARKETPLACE', es: 'SMART CHOICE MARKETPLACE', ru: 'SMART CHOICE МАРКЕТПЛЕЙС', zh: '智选商城',
  },
  'Everything Mix - Food, Grocery & Bottles': {
    ar: 'كل شيء معاً - طعام، بقالة ومشروبات', ur: 'سب کچھ ایک جگہ - کھانا، گروسری اور بوتلیں', ur_roman: 'Sab Kuch Mix - Khana, Grocery aur Bottles', hi: 'सब कुछ एक साथ - खाना, किराना और पेय', bn: 'সব কিছু একসাথে - খাবার, মুদি ও পানীয়', tl: 'Lahat ng Mix - Pagkain, Grocery at Inumin',
    ml: 'എല്ലാം ഒരുമിച്ച് - ഭക്ഷണം, ഗ്രോസറി & പാനീയങ്ങൾ', ta: 'அனைத்தும் ஒன்றாக - உணவு, மளிகை & பானங்கள்', fa: 'همه چیز یکجا - غذا، سوپرمارکت و نوشیدنی', tr: 'Hepsi Bir Arada - Yemek, Market ve İçecek', fr: 'Tout en un - Repas, Épicerie & Boissons', es: 'Todo Mix - Comida, Supermercado y Bebidas', ru: 'Всё вместе — еда, продукты и напитки', zh: '美食、百货与饮品综合专区',
  },
  'Search Food, Restaurants, Biryani, Pizza...': {
    ar: 'ابحث عن الطعام، المطاعم، برياني، بيتزا...', ur: 'کھانا، ریسٹورنٹ، بریانی، پیزا تلاش کریں...', ur_roman: 'Khana, Restaurants, Biryani, Pizza search karein...', hi: 'खाना, रेस्टोरेंट, बिरयानी, पिज़्ज़ा खोजें...', bn: 'খাবার, রেস্তোরাঁ, বিরিয়ানি, পিজ্জা খুঁজুন...', tl: 'Maghanap ng Pagkain, Restaurant, Biryani, Pizza...',
    ml: 'ഭക്ഷണം, റെസ്റ്റോറന്റ്, ബിരിയാണി, പിസ്സ തിരയുക...', ta: 'உணவு, உணவகம், பிரியாணி, பீட்சா தேடுங்கள்...', fa: 'جستجوی غذا، رستوران، بریانی، پیتزا...', tr: 'Yemek, Restoran, Biryani, Pizza ara...', fr: 'Rechercher plats, restaurants, biryani, pizza...', es: 'Buscar comida, restaurantes, biryani, pizza...', ru: 'Поиск еды, ресторанов, бирьяни, пиццы...', zh: '搜索美食、餐厅、手抓饭、披萨...',
  },
  'Search groceries, fruits, drinks, snacks...': {
    ar: 'ابحث عن البقالة، الفواكه، المشروبات...', ur: 'گروسری، پھل، مشروبات، اسنیکس تلاش کریں...', ur_roman: 'Grocery, Fruits, Drinks, Snacks search karein...', hi: 'किराना, फल, ड्रिंक्स, स्नैक्स खोजें...', bn: 'মুদি, ফল, পানীয়, স্ন্যাকস খুঁজুন...', tl: 'Maghanap ng grocery, prutas, inumin, snacks...',
    ml: 'ഗ്രോസറി, പഴങ്ങൾ, പാനീയങ്ങൾ, ലഘുഭക്ഷണങ്ങൾ...', ta: 'மளிகை, பழங்கள், பானங்கள், தின்பண்டங்கள்...', fa: 'جستجوی خواربار، میوه، نوشیدنی، تنقلات...', tr: 'Market, meyve, içecek, atıştırmalık ara...', fr: 'Rechercher épicerie, fruits, boissons...', es: 'Buscar comestibles, frutas, bebidas...', ru: 'Поиск продуктов, фруктов, напитков...', zh: '搜索生鲜、水果、饮料、零食...',
  },
  'Search by Title, Mart Name, City': {
    ar: 'ابحث بالعنوان، اسم المتجر، المدينة', ur: 'نام، مارٹ یا شہر سے تلاش کریں', ur_roman: 'Title, Mart Name, City se search karein', hi: 'नाम, मार्ट या शहर से खोजें', bn: 'নাম, মার্ট বা শহর দিয়ে খুঁজুন', tl: 'Maghanap ayon sa Pangalan, Mart, Lungsod',
    ml: 'പേര്, മാർട്ട്, നഗരം എന്നിവ ഉപയോഗിച്ച് തിരയുക', ta: 'பெயர், மார்ட், நகரம் மூலம் தேடுக', fa: 'جستجو بر اساس عنوان، فروشگاه یا شهر', tr: 'Başlık, Mağaza veya Şehir Ara', fr: 'Rechercher par titre, boutique ou ville', es: 'Buscar por título, tienda o ciudad', ru: 'Поиск по названию, магазину, городу', zh: '按标题、店铺或城市搜索',
  },
  'Bookings': {
    ar: 'الحجوزات', ur: 'بکنگز', ur_roman: 'Bookings', hi: 'बुकिंग', bn: 'বুকিং', tl: 'Mga Booking',
    ml: 'ബുക്കിംഗുകൾ', ta: 'முன்பதிவுகள்', fa: 'رزروها', tr: 'Rezervasyonlar', fr: 'Réservations', es: 'Reservas', ru: 'Брони', zh: '预订记录',
  },
  'My Bookings': {
    ar: 'حجوزاتي', ur: 'میری بکنگز', ur_roman: 'Meri Bookings', hi: 'मेरी बुकिंग', bn: 'আমার বুকিং', tl: 'Mga Booking Ko',
    ml: 'എന്റെ ബുക്കിംഗുകൾ', ta: 'என் முன்பதிவுகள்', fa: 'رزروهای من', tr: 'Rezervasyonlarım', fr: 'Mes réservations', es: 'Mis reservas', ru: 'Мои брони', zh: '我的预订',
  },
  'All': {
    ar: 'الكل', ur: 'سب', ur_roman: 'Sab', hi: 'सभी', bn: 'সব', tl: 'Lahat',
    ml: 'എല്ലാം', ta: 'அனைத்தும்', fa: 'همه', tr: 'Tümü', fr: 'Tout', es: 'Todo', ru: 'Все', zh: '全部',
  },
  'Order Now': {
    ar: 'اطلب الآن', ur: 'ابھی آرڈر کریں', ur_roman: 'Abhi Order Karein', hi: 'अभी ऑर्डर करें', bn: 'এখনই অর্ডার করুন', tl: 'Umorder Ngayon',
    ml: 'ഇപ്പോൾ ഓർഡർ ചെയ്യുക', ta: 'இப்போதே ஆர்டர் செய்', fa: 'اکنون سفارش دهید', tr: 'Şimdi Sipariş Ver', fr: 'Commander', es: 'Pedir ahora', ru: 'Заказать', zh: '立即下单',
  },
  'Add to Cart': {
    ar: 'أضف للسلة', ur: 'کارٹ میں شامل کریں', ur_roman: 'Cart mein Shamil Karein', hi: 'कार्ट में जोड़ें', bn: 'কার্টে যোগ করুন', tl: 'Idagdag sa Cart',
    ml: 'കാർട്ടിൽ ചേർക്കുക', ta: 'கூடையில் சேர்', fa: 'افزودن به سبد', tr: 'Sepete Ekle', fr: 'Ajouter au panier', es: 'Añadir al carrito', ru: 'В корзину', zh: '加入购物车',
  },
  'Cart': {
    ar: 'السلة', ur: 'کارٹ', ur_roman: 'Cart', hi: 'कार्ट', bn: 'কার্ট', tl: 'Cart',
    ml: 'കാർട്ട്', ta: 'கூடை', fa: 'سبد خرید', tr: 'Sepet', fr: 'Panier', es: 'Carrito', ru: 'Корзина', zh: '购物车',
  },
  'Checkout': {
    ar: 'إتمام الطلب', ur: 'چیک آؤٹ', ur_roman: 'Checkout', hi: 'चेकआउट', bn: 'চেকআউট', tl: 'Checkout',
    ml: 'ചെക്കൗട്ട്', ta: 'செக்அவுட்', fa: 'تسویه حساب', tr: 'Ödeme', fr: 'Passer la commande', es: 'Pagar', ru: 'Оформить', zh: '去结算',
  },
  'Fresh Mart Listings': {
    ar: 'أحدث عروض المتاجر', ur: 'تازہ مارٹ لسٹنگز', ur_roman: 'Fresh Mart Listings', hi: 'ताज़ा मार्ट लिस्टिंग', bn: 'নতুন মার্ট তালিকা', tl: 'Mga Bagong Listing sa Mart',
    ml: 'പുതിയ മാർട്ട് ലിസ്റ്റിംഗുകൾ', ta: 'புதிய மார்ட் பொருட்கள்', fa: 'فهرست فروشگاه‌های تازه', tr: 'Yeni Market İlanları', fr: 'Nouvelles annonces Mart', es: 'Nuevos productos Mart', ru: 'Свежие предложения Mart', zh: '精选商家商品',
  },
  'Become a Rider': {
    ar: 'كن مندوب توصيل', ur: 'رائیڈر بنیں', ur_roman: 'Rider Banein', hi: 'राइडर बनें', bn: 'রাইডার হোন', tl: 'Maging Rider',
    ml: 'റൈഡറാകുക', ta: 'ரைடராகுங்கள்', fa: 'پیک شوید', tr: 'Kurye Ol', fr: 'Devenir livreur', es: 'Hazte repartidor', ru: 'Стать курьером', zh: '成为骑手',
  },
  'Rider Earnings': {
    ar: 'أرباح المندوب', ur: 'رائیڈر کی کمائی', ur_roman: 'Rider Ki Kamai', hi: 'राइडर की कमाई', bn: 'রাইডারের আয়', tl: 'Kita ng Rider',
    ml: 'റൈഡർ വരുമാനം', ta: 'ரைடர் வருமானம்', fa: 'درآمد پیک', tr: 'Kurye Kazancı', fr: 'Gains livreur', es: 'Ganancias repartidor', ru: 'Заработок курьера', zh: '骑手收益',
  },
  'My Profile & QR Code': {
    ar: 'ملفي الشخصي ورمز QR', ur: 'میری پروفائل اور QR کوڈ', ur_roman: 'Meri Profile aur QR Code', hi: 'मेरी प्रोफ़ाइल और QR कोड', bn: 'আমার প্রোফাইল ও QR কোড', tl: 'Aking Profile at QR Code',
    ml: 'എന്റെ പ്രൊഫൈലും QR കോഡും', ta: 'என் சுயவிவரம் & QR குறியீடு', fa: 'پروفایل و کد QR من', tr: 'Profilim ve QR Kodum', fr: 'Mon profil & QR Code', es: 'Mi perfil y código QR', ru: 'Мой профиль и QR-код', zh: '我的资料与二维码',
  },
  'My Wallet Balance': {
    ar: 'رصيد محفظتي', ur: 'میرا والٹ بیلنس', ur_roman: 'Mera Wallet Balance', hi: 'मेरा वॉलेट बैलेंस', bn: 'আমার ওয়ালেট ব্যালেন্স', tl: 'Balanse ng Aking Wallet',
    ml: 'എന്റെ വാലറ്റ് ബാലൻസ്', ta: 'என் வாலட் இருப்பு', fa: 'موجودی کیف پول من', tr: 'Cüzdan Bakiyem', fr: 'Solde de mon portefeuille', es: 'Saldo de mi billetera', ru: 'Баланс кошелька', zh: '我的钱包余额',
  },
  'Restaurants': {
    ar: 'المطاعم', ur: 'ریسٹورنٹس', ur_roman: 'Restaurants', hi: 'रेस्टोरेंट', bn: 'রেস্তোরাঁ', tl: 'Mga Restaurant',
    ml: 'റെസ്റ്റോറന്റുകൾ', ta: 'உணவகங்கள்', fa: 'رستوران‌ها', tr: 'Restoranlar', fr: 'Restaurants', es: 'Restaurantes', ru: 'Рестораны', zh: '餐厅',
  },
  'Grocery': {
    ar: 'البقالة', ur: 'گروسری', ur_roman: 'Grocery', hi: 'किराना', bn: 'মুদিখানা', tl: 'Grocery',
    ml: 'ഗ്രോസറി', ta: 'மளிகை', fa: 'سوپرمارکت', tr: 'Market', fr: 'Épicerie', es: 'Supermercado', ru: 'Продукты', zh: '生鲜百货',
  },
  'Fast Food': {
    ar: 'وجبات سريعة', ur: 'فاسٹ فوڈ', ur_roman: 'Fast Food', hi: 'फ़ास्ट फ़ूड', bn: 'ফাস্ট ফুড', tl: 'Fast Food',
    ml: 'ഫാസ്റ്റ് ഫുഡ്', ta: 'துரித உணவு', fa: 'فست‌فود', tr: 'Fast Food', fr: 'Restauration rapide', es: 'Comida rápida', ru: 'Фастфуд', zh: '快餐',
  },
  'Biryani': {
    ar: 'برياني', ur: 'بریانی', ur_roman: 'Biryani', hi: 'बिरयानी', bn: 'বিরিয়ানি', tl: 'Biryani',
    ml: 'ബിരിയാണി', ta: 'பிரியாணி', fa: 'بریانی', tr: 'Biryani', fr: 'Biryani', es: 'Biryani', ru: 'Бирьяни', zh: '印度香饭',
  },
  'Pizza': {
    ar: 'بيتزا', ur: 'پیزا', ur_roman: 'Pizza', hi: 'पिज़्ज़ा', bn: 'পিজ্জা', tl: 'Pizza',
    ml: 'പിസ്സ', ta: 'பீட்சா', fa: 'پیتزا', tr: 'Pizza', fr: 'Pizza', es: 'Pizza', ru: 'Пицца', zh: '披萨',
  },
  'Burgers': {
    ar: 'برجر', ur: 'برگر', ur_roman: 'Burgers', hi: 'बर्गर', bn: 'বার্গার', tl: 'Burger',
    ml: 'ബർഗർ', ta: 'பர்கர்', fa: 'برگر', tr: 'Burger', fr: 'Burgers', es: 'Hamburguesas', ru: 'Бургеры', zh: '汉堡',
  },
  'Fruits': {
    ar: 'فواكه', ur: 'پھل', ur_roman: 'Phal', hi: 'फल', bn: 'ফল', tl: 'Prutas',
    ml: 'പഴങ്ങൾ', ta: 'பழங்கள்', fa: 'میوه', tr: 'Meyveler', fr: 'Fruits', es: 'Frutas', ru: 'Фрукты', zh: '水果',
  },
  'Vegetables': {
    ar: 'خضروات', ur: 'سبزیاں', ur_roman: 'Sabziyan', hi: 'सब्जियां', bn: 'সবজি', tl: 'Gulay',
    ml: 'പച്ചക്കറികൾ', ta: 'காய்கறிகள்', fa: 'سبزیجات', tr: 'Sebzeler', fr: 'Légumes', es: 'Verduras', ru: 'Овощи', zh: '蔬菜',
  },
  'Beverages': {
    ar: 'مشروبات', ur: 'مشروبات', ur_roman: 'Mashroobat', hi: 'पेय पदार्थ', bn: 'পানীয়', tl: 'Inumin',
    ml: 'പാനീയങ്ങൾ', ta: 'பானங்கள்', fa: 'نوشیدنی', tr: 'İçecekler', fr: 'Boissons', es: 'Bebidas', ru: 'Напитки', zh: '饮品',
  },
  'Snacks': {
    ar: 'وجبات خفيفة', ur: 'اسنیکس', ur_roman: 'Snacks', hi: 'स्नैक्स', bn: 'স্ন্যাকস', tl: 'Meryenda',
    ml: 'ലഘുഭക്ഷണങ്ങൾ', ta: 'தின்பண்டங்கள்', fa: 'تنقلات', tr: 'Atıştırmalık', fr: 'Snacks', es: 'Snacks', ru: 'Снеки', zh: '零食',
  },
  'Dairy': {
    ar: 'الألبان', ur: 'ڈیری', ur_roman: 'Dairy', hi: 'डेयरी', bn: 'দুগ্ধজাত', tl: 'Dairy',
    ml: 'പാൽ ഉൽപന്നങ്ങൾ', ta: 'பால் பொருட்கள்', fa: 'لبنیات', tr: 'Süt Ürünleri', fr: 'Produits laitiers', es: 'Lácteos', ru: 'Молочные продукты', zh: '乳制品',
  },
  'Bakery': {
    ar: 'مخبوزات', ur: 'بیکری', ur_roman: 'Bakery', hi: 'बेकरी', bn: 'বেকারি', tl: 'Panaderya',
    ml: 'ബേക്കറി', ta: 'பேக்கரி', fa: 'نانوایی و شیرینی', tr: 'Fırın', fr: 'Boulangerie', es: 'Panadería', ru: 'Выпечка', zh: '烘焙',
  },

  // === TAXI, HOME SERVICES, DELIVERY BOY ===
  'SMART CHOICE TAXI': {
    ar: 'تاكسي سمارت تشويس', ur: 'سمارٹ چوائس ٹیکسی', ur_roman: 'SMART CHOICE TAXI', hi: 'स्मार्ट चॉइस टैक्सी', bn: 'স্মার্ট চয়েস ট্যাক্সি', tl: 'SMART CHOICE TAXI',
    ml: 'സ്മാർട്ട് ചോയ്സ് ടാക്സി', ta: 'ஸ்மார்ட் சாய்ஸ் டாக்ஸி', fa: 'تاکسی اسمارت چویس', tr: 'SMART CHOICE TAKSİ', fr: 'SMART CHOICE TAXI', es: 'SMART CHOICE TAXI', ru: 'SMART CHOICE ТАКСИ', zh: '智选出行打车',
  },
  'Book Taxi': {
    ar: 'احجز تاكسي', ur: 'ٹیکسی بک کریں', ur_roman: 'Taxi Book Karein', hi: 'टैक्सी बुक करें', bn: 'ট্যাক্সি বুক করুন', tl: 'Mag-book ng Taxi',
    ml: 'ടാക്സി ബുക്ക് ചെയ്യുക', ta: 'டாக்ஸி முன்பதிவு', fa: 'رزرو تاکسی', tr: 'Taksi Çağır', fr: 'Réserver un taxi', es: 'Reservar taxi', ru: 'Вызвать такси', zh: '立即打车',
  },
  'HOME SERVICES': {
    ar: 'الخدمات المنزلية', ur: 'ہوم سروسز', ur_roman: 'HOME SERVICES', hi: 'होम सर्विसेज', bn: 'হোম সার্ভিসেস', tl: 'HOME SERVICES',
    ml: 'ഹോം സർവീസസ്', ta: 'வீட்டுச் சேவைகள்', fa: 'خدمات منزل', tr: 'EV HİZMETLERİ', fr: 'SERVICES À DOMICILE', es: 'SERVICIOS DEL HOGAR', ru: 'УСЛУГИ НА ДОМУ', zh: '家政维修服务',
  },
  'AC Repair': {
    ar: 'تصليح المكيفات', ur: 'اے سی مرمت', ur_roman: 'AC Repair', hi: 'एसी रिपेयर', bn: 'এসি মেরামত', tl: 'Pag-aayos ng AC',
    ml: 'എസി റിപ്പയർ', ta: 'ஏசி பழுதுபார்ப்பு', fa: 'تعمیر کولر گازی', tr: 'Klima Tamiri', fr: 'Réparation climatisation', es: 'Reparación de AC', ru: 'Ремонт кондиционеров', zh: '空调维修',
  },
  'Plumbing': {
    ar: 'سباكة', ur: 'پلمبنگ', ur_roman: 'Plumbing', hi: 'प्लंबिंग', bn: 'প্লাম্বিং', tl: 'Tubero',
    ml: 'പ്ലംബിംഗ്', ta: 'குழாய் பணி', fa: 'لوله‌کشی', tr: 'Tesisat', fr: 'Plomberie', es: 'Plomería', ru: 'Сантехника', zh: '水管维修',
  },
  'Electrical': {
    ar: 'كهرباء', ur: 'الیکٹریکل', ur_roman: 'Electrical', hi: 'इलेक्ट्रिकल', bn: 'ইলেকট্রিক্যাল', tl: 'Elektrisyan',
    ml: 'ഇലക്ട്രിക്കൽ', ta: 'மின்சார பணி', fa: 'برق‌کاری', tr: 'Elektrik', fr: 'Électricité', es: 'Electricidad', ru: 'Электрика', zh: '电路维修',
  },
  'Cleaning': {
    ar: 'تنظيف', ur: 'صفائی', ur_roman: 'Safai', hi: 'सफाई', bn: 'পরিষ্কার', tl: 'Paglilinis',
    ml: 'ക്ലീനിംഗ്', ta: 'சுத்தம் செய்தல்', fa: 'نظافت', tr: 'Temizlik', fr: 'Nettoyage', es: 'Limpieza', ru: 'Уборка', zh: '保洁服务',
  },
  'Carpentry': {
    ar: 'نجارة', ur: 'بڑھئی کا کام', ur_roman: 'Carpentry', hi: 'बढ़ईगीरी', bn: 'কাঠের কাজ', tl: 'Karpintero',
    ml: 'ആശാരിപ്പണി', ta: 'தச்சு வேலை', fa: 'نجاری', tr: 'Marangozluk', fr: 'Menuiserie', es: 'Carpintería', ru: 'Плотницкие работы', zh: '木工维修',
  },
  'Painting': {
    ar: 'دهان', ur: 'پینٹنگ', ur_roman: 'Painting', hi: 'पेंटिंग', bn: 'রঙের কাজ', tl: 'Pagpipinta',
    ml: 'പെയിന്റിംഗ്', ta: 'பெயிண்டிங்', fa: 'نقاشی ساختمان', tr: 'Boya Badana', fr: 'Peinture', es: 'Pintura', ru: 'Покраска', zh: '墙面粉刷',
  },
  'Pest Control': {
    ar: 'مكافحة الحشرات', ur: 'کیڑے مار سپرے', ur_roman: 'Pest Control', hi: 'पेस्ट कंट्रोल', bn: 'কীটপতঙ্গ দমন', tl: 'Pest Control',
    ml: 'കീടനിയന്ത്രണം', ta: 'பூச்சி கட்டுப்பாடு', fa: 'سمپاشی', tr: 'İlaçlama', fr: 'Désinsectisation', es: 'Control de plagas', ru: 'Дезинсекция', zh: '除虫服务',
  },
  'DELIVERY BOY': {
    ar: 'مندوب التوصيل', ur: 'ڈیلیوری بوائے', ur_roman: 'DELIVERY BOY', hi: 'डिलीवरी बॉय', bn: 'ডেলিভারি বয়', tl: 'DELIVERY BOY',
    ml: 'ഡെലിവറി ബോയ്', ta: 'டெலிவரி நபர்', fa: 'پیک تحویل', tr: 'KURYE', fr: 'LIVREUR', es: 'REPARTIDOR', ru: 'КУРЬЕР', zh: '配送骑手',
  },
  'Go Online': {
    ar: 'اتصل الآن', ur: 'آن لائن ہوں', ur_roman: 'Online Hon', hi: 'ऑनलाइन हों', bn: 'অনলাইন হোন', tl: 'Mag-online',
    ml: 'ഓൺലൈൻ ആകുക', ta: 'ஆன்லைனுக்குச் செல்', fa: 'آنلاین شوید', tr: 'Çevrimiçi Ol', fr: 'Passer en ligne', es: 'Conectarse', ru: 'Выйти на линию', zh: '上线接单',
  },
  'Go Offline': {
    ar: 'اقطع الاتصال', ur: 'آف لائن ہوں', ur_roman: 'Offline Hon', hi: 'ऑफ़लाइन हों', bn: 'অফলাইন হোন', tl: 'Mag-offline',
    ml: 'ഓഫ്‌ലൈൻ ആകുക', ta: 'ஆஃப்லைனுக்குச் செல்', fa: 'آفلاین شوید', tr: 'Çevrimdışı Ol', fr: 'Passer hors ligne', es: 'Desconectarse', ru: 'Уйти с линии', zh: '下线休息',
  },
  'Today\'s Earnings': {
    ar: 'أرباح اليوم', ur: 'آج کی کمائی', ur_roman: 'Aaj Ki Kamai', hi: 'आज की कमाई', bn: 'আজকের আয়', tl: 'Kita Ngayong Araw',
    ml: 'ഇന്നത്തെ വരുമാനം', ta: 'இன்றைய வருமானம்', fa: 'درآمد امروز', tr: 'Bugünkü Kazanç', fr: 'Gains du jour', es: 'Ganancias de hoy', ru: 'Доход за сегодня', zh: '今日收益',
  },
  'Total Earnings': {
    ar: 'إجمالي الأرباح', ur: 'کل کمائی', ur_roman: 'Kul Kamai', hi: 'कुल कमाई', bn: 'মোট আয়', tl: 'Kabuuang Kita',
    ml: 'ആകെ വരുമാനം', ta: 'மொத்த வருமானம்', fa: 'کل درآمد', tr: 'Toplam Kazanç', fr: 'Gains totaux', es: 'Ganancias totales', ru: 'Общий доход', zh: '累计收益',
  },
  'Cash Collected': {
    ar: 'النقد المحصل', ur: 'وصول شدہ کیش', ur_roman: 'Wasool Shuda Cash', hi: 'नकद वसूली', bn: 'সংগৃহীত নগদ', tl: 'Nakolektang Cash',
    ml: 'ശേഖരിച്ച പണം', ta: 'வசூலித்த ரொக்கம்', fa: 'نقد دریافت شده', tr: 'Toplanan Nakit', fr: 'Espèces collectées', es: 'Efectivo cobrado', ru: 'Собрано наличными', zh: '已收现金',
  },
  'Add Funds': {
    ar: 'إضافة رصيد', ur: 'رقم جمع کریں', ur_roman: 'Raqam Add Karein', hi: 'पैसे जोड़ें', bn: 'টাকা যোগ করুন', tl: 'Magdagdag ng Pondo',
    ml: 'തുക ചേർക്കുക', ta: 'பணம் சேர்', fa: 'افزایش موجودی', tr: 'Bakiye Ekle', fr: 'Ajouter des fonds', es: 'Agregar fondos', ru: 'Пополнить', zh: '充值',
  },
  'Transaction History': {
    ar: 'سجل المعاملات', ur: 'لین دین کی تاریخ', ur_roman: 'Transaction History', hi: 'लेनदेन इतिहास', bn: 'লেনদেনের ইতিহাস', tl: 'Kasaysayan ng Transaksyon',
    ml: 'ഇടപാട് ചരിത്രം', ta: 'பரிவர்த்தனை வரலாறு', fa: 'تاریخچه تراکنش‌ها', tr: 'İşlem Geçmişi', fr: 'Historique des transactions', es: 'Historial de transacciones', ru: 'История операций', zh: '交易记录',
  },
  'Company Bank Accounts': {
    ar: 'حسابات الشركة البنكية', ur: 'کمپنی بینک اکاؤنٹس', ur_roman: 'Company Bank Accounts', hi: 'कंपनी बैंक खाते', bn: 'কোম্পানি ব্যাংক অ্যাকাউন্ট', tl: 'Mga Bank Account ng Kumpanya',
    ml: 'കമ്പനി ബാങ്ക് അക്കൗണ്ടുകൾ', ta: 'நிறுவன வங்கிக் கணக்குகள்', fa: 'حساب‌های بانکی شرکت', tr: 'Şirket Banka Hesapları', fr: 'Comptes bancaires société', es: 'Cuentas bancarias de la empresa', ru: 'Банковские счета компании', zh: '公司收款银行账户',
  },
  'Pending': {
    ar: 'قيد الانتظار', ur: 'زیر التوا', ur_roman: 'Pending', hi: 'लंबित', bn: 'অপেক্ষমাণ', tl: 'Nakabinbin',
    ml: 'തീർപ്പുകൽപ്പിക്കാത്തത്', ta: 'நிலுவையில்', fa: 'در انتظار', tr: 'Beklemede', fr: 'En attente', es: 'Pendiente', ru: 'Ожидает', zh: '待处理',
  },
  'Failed': {
    ar: 'فشل', ur: 'ناکام', ur_roman: 'Nakaam', hi: 'विफल', bn: 'ব্যর্থ', tl: 'Nabigo',
    ml: 'പരാജയപ്പെട്ടു', ta: 'தோல்வி', fa: 'ناموفق', tr: 'Başarısız', fr: 'Échoué', es: 'Fallido', ru: 'Ошибка', zh: '失败',
  },
  'Success': {
    ar: 'ناجح', ur: 'کامیاب', ur_roman: 'Kaamyab', hi: 'सफल', bn: 'সফল', tl: 'Tagumpay',
    ml: 'വിജയിച്ചു', ta: 'வெற்றி', fa: 'موفق', tr: 'Başarılı', fr: 'Réussi', es: 'Éxito', ru: 'Успешно', zh: '成功',
  },
  'Settings': {
    ar: 'الإعدادات', ur: 'سیٹنگز', ur_roman: 'Settings', hi: 'सेटिंग्स', bn: 'সেটিংস', tl: 'Mga Setting',
    ml: 'ക്രമീകരണങ്ങൾ', ta: 'அமைப்புகள்', fa: 'تنظیمات', tr: 'Ayarlar', fr: 'Paramètres', es: 'Ajustes', ru: 'Настройки', zh: '设置',
  },
  'Notifications': {
    ar: 'الإشعارات', ur: 'اطلاعات', ur_roman: 'Notifications', hi: 'सूचनाएं', bn: 'নোটিফিকেশন', tl: 'Mga Notipikasyon',
    ml: 'അറിയിപ്പുകൾ', ta: 'அறிவிப்புகள்', fa: 'اعلان‌ها', tr: 'Bildirimler', fr: 'Notifications', es: 'Notificaciones', ru: 'Уведомления', zh: '通知',
  },
  'Sign Out': {
    ar: 'تسجيل الخروج', ur: 'سائن آؤٹ', ur_roman: 'Sign Out', hi: 'साइन आउट', bn: 'সাইন আউট', tl: 'Mag-sign Out',
    ml: 'സൈൻ ഔട്ട്', ta: 'வெளியேறு', fa: 'خروج', tr: 'Çıkış Yap', fr: 'Déconnexion', es: 'Cerrar sesión', ru: 'Выйти', zh: '退出登录',
  },
  'Delivery Fee': {
    ar: 'رسوم التوصيل', ur: 'ڈلیوری فیس', ur_roman: 'Delivery Fee', hi: 'डिलीवरी शुल्क', bn: 'ডেলিভারি ফি', tl: 'Bayad sa Delivery',
    ml: 'ഡെലിവറി ഫീസ്', ta: 'டெலிவரி கட்டணம்', fa: 'هزینه ارسال', tr: 'Teslimat Ücreti', fr: 'Frais de livraison', es: 'Tarifa de envío', ru: 'Стоимость доставки', zh: '配送费',
  },
  'Free Delivery': {
    ar: 'توصيل مجاني', ur: 'مفت ڈلیوری', ur_roman: 'Muft Delivery', hi: 'मुफ्त डिलीवरी', bn: 'ফ্রি ডেলিভারি', tl: 'Libreng Delivery',
    ml: 'സൗജന്യ ഡെലിവറി', ta: 'இலவச டெலிவரி', fa: 'ارسال رایگان', tr: 'Ücretsiz Teslimat', fr: 'Livraison gratuite', es: 'Envío gratis', ru: 'Бесплатная доставка', zh: '免费配送',
  },
  'Subtotal': {
    ar: 'المجموع الفرعي', ur: 'ذیلی کل', ur_roman: 'Subtotal', hi: 'उपयोग', bn: 'উপমোট', tl: 'Subtotal',
    ml: 'സബ്ടോട്ടൽ', ta: 'உப மொத்தம்', fa: 'جمع جزء', tr: 'Ara Toplam', fr: 'Sous-total', es: 'Subtotal', ru: 'Подытог', zh: '小计',
  },
  'Total': {
    ar: 'الإجمالي', ur: 'کل رقم', ur_roman: 'Kul', hi: 'कुल', bn: 'মোট', tl: 'Kabuuan',
    ml: 'ആകെ', ta: 'மொத்தம்', fa: 'جمع کل', tr: 'Toplam', fr: 'Total', es: 'Total', ru: 'Итого', zh: '合计',
  },
  'Discount': {
    ar: 'الخصم', ur: 'رعایت', ur_roman: 'Discount', hi: 'छूट', bn: 'ছাড়', tl: 'Diskwento',
    ml: 'കിഴിവ്', ta: 'தள்ளுபடி', fa: 'تخفیف', tr: 'İndirim', fr: 'Remise', es: 'Descuento', ru: 'Скидка', zh: '优惠',
  },
  'Promo Code': {
    ar: 'رمز الخصم', ur: 'پرومو کوڈ', ur_roman: 'Promo Code', hi: 'प्रोमो कोड', bn: 'প্রোমো কোড', tl: 'Promo Code',
    ml: 'പ്രൊമോ കോഡ്', ta: 'சலுகை குறியீடு', fa: 'کد تخفیف', tr: 'Promosyon Kodu', fr: 'Code promo', es: 'Código promo', ru: 'Промокод', zh: '优惠码',
  },
};
