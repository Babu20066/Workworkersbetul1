import type { LanguageCode } from './types';

export interface LanguageMeta {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGES: LanguageMeta[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish', dir: 'ltr' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
];

type TranslationKeys = {
  appName: string;
  tagline: string;
  navExplore: string;
  navMyWork: string;
  navWallet: string;
  navNetwork: string;
  navProfile: string;
  navAdmin: string;
  navSettings: string;
  postJob: string;
  signIn: string;
  signOut: string;
  installApp: string;
  searchPlaceholder: string;
  allCategories: string;
  catShops: string;
  catTrades: string;
  catDelivery: string;
  catCleaning: string;
  catOffice: string;
  verifiedOnly: string;
  radiusLabel: string;
  anyDistance: string;
  viewSplit: string;
  viewList: string;
  viewMap: string;
  useMyLocation: string;
  acceptJob: string;
  applied: string;
  escrowFunded: string;
  escrowUnfunded: string;
  escrowReleased: string;
  escrowDisputed: string;
  escrowRefunded: string;
  verified: string;
  pendingReview: string;
  unverified: string;
  rejected: string;
  offlineBanner: string;
  loadSampleJobs: string;
  noJobsTitle: string;
  noJobsDesc: string;
  shareJob: string;
  directions: string;
  notifications: string;
  markAllRead: string;
  enablePush: string;
  walletBalance: string;
  escrowHeld: string;
  totalEarned: string;
  addMoney: string;
  withdraw: string;
  recentLedger: string;
  adminConsole: string;
  verificationQueue: string;
  jobModeration: string;
  userControl: string;
  escrowDisputes: string;
  appearanceTitle: string;
  darkMode: string;
  lightMode: string;
  accentColor: string;
  layoutDensity: string;
  densityCompact: string;
  densityComfortable: string;
  densitySpacious: string;
  languageTitle: string;
  completeProfile: string;
  submitVerification: string;
  rateExperience: string;
  confirmHireLock: string;
  completeReleasePay: string;
  raiseDispute: string;
  saveChanges: string;
  cancel: string;
  connect: string;
  connected: string;
  heroHeading: string;
  heroSubheading: string;
  workersNeeded: string;
  shiftLabel: string;
  locationLabel: string;
};

const en: TranslationKeys = {
  appName: 'Work Workers',
  tagline: 'Betul Local Jobs & Skilled Workers',
  navExplore: 'Explore Jobs',
  navMyWork: 'My Work & Hiring',
  navWallet: 'Escrow Wallet',
  navNetwork: 'Network',
  navProfile: 'Profile & KYC',
  navAdmin: 'Admin Console',
  navSettings: 'Settings',
  postJob: 'Post a Job',
  signIn: 'Continue with Google',
  signOut: 'Sign Out',
  installApp: 'Install App',
  searchPlaceholder: 'Search delivery, cleaning, shops, trades, area...',
  allCategories: 'All Work',
  catShops: 'Shops & Retail',
  catTrades: 'Skilled Trades',
  catDelivery: 'Delivery',
  catCleaning: 'Cleaning',
  catOffice: 'Office & Company',
  verifiedOnly: 'Verified only',
  radiusLabel: 'Radius',
  anyDistance: 'Anywhere',
  viewSplit: 'Split',
  viewList: 'List',
  viewMap: 'Map',
  useMyLocation: 'Near Me',
  acceptJob: 'Accept / Apply',
  applied: 'Applied',
  escrowFunded: 'Escrow Funded',
  escrowUnfunded: 'Pay on Confirm',
  escrowReleased: 'Paid & Released',
  escrowDisputed: 'In Dispute',
  escrowRefunded: 'Refunded',
  verified: 'Verified',
  pendingReview: 'Pending Review',
  unverified: 'Unverified',
  rejected: 'Needs Fix',
  offlineBanner: 'Offline Mode — Showing cached jobs & saving drafts locally.',
  loadSampleJobs: 'Load Sample Local Jobs',
  noJobsTitle: 'No matching jobs nearby yet',
  noJobsDesc: 'Widen your radius, post a shop or company job, or load sample local shifts to explore.',
  shareJob: 'Share',
  directions: 'Directions',
  notifications: 'Notifications',
  markAllRead: 'Mark all read',
  enablePush: 'Enable Browser Alerts',
  walletBalance: 'Available Balance',
  escrowHeld: 'Locked in Escrow',
  totalEarned: 'Total Earned',
  addMoney: 'Add Money (UPI / Card)',
  withdraw: 'Withdraw to UPI',
  recentLedger: 'Transaction & Escrow Ledger',
  adminConsole: 'Platform Admin Dashboard',
  verificationQueue: 'Verification Queue',
  jobModeration: 'Job Moderation',
  userControl: 'User Control',
  escrowDisputes: 'Escrow & Disputes',
  appearanceTitle: 'Appearance & View Preferences',
  darkMode: 'Dark',
  lightMode: 'Light',
  accentColor: 'Theme Accent',
  layoutDensity: 'Layout Density',
  densityCompact: 'Compact',
  densityComfortable: 'Comfortable',
  densitySpacious: 'Spacious',
  languageTitle: 'Language',
  completeProfile: 'Save Profile',
  submitVerification: 'Submit for Verification',
  rateExperience: 'Rate & Review',
  confirmHireLock: 'Confirm & Lock Escrow',
  completeReleasePay: 'Complete & Release Pay',
  raiseDispute: 'Report Issue',
  saveChanges: 'Save Changes',
  cancel: 'Cancel',
  connect: 'Connect',
  connected: 'Connected',
  heroHeading: 'Find trusted local work pinned right around you.',
  heroSubheading: 'Shops, businesses, and verified workers connect with exact map locations, protected escrow payouts, and mutual ratings.',
  workersNeeded: 'Openings',
  shiftLabel: 'Shift',
  locationLabel: 'Worksite Location',
};

const hi: TranslationKeys = {
  appName: 'Work Workers',
  tagline: 'बैतूल स्थानीय काम और कुशल वर्कर',
  navExplore: 'काम खोजें',
  navMyWork: 'मेरा काम और हायरिंग',
  navWallet: 'एस्क्रो वॉलेट',
  navNetwork: 'नेटवर्क',
  navProfile: 'प्रोफ़ाइल और सत्यापन',
  navAdmin: 'एडमिन डैशबोर्ड',
  navSettings: 'सेटिंग्स',
  postJob: 'काम पोस्ट करें',
  signIn: 'Google से जारी रखें',
  signOut: 'साइन आउट',
  installApp: 'ऐप इंस्टॉल करें',
  searchPlaceholder: 'डिलीवरी, सफाई, दुकान हेल्पर, मिस्त्री या इलाका खोजें...',
  allCategories: 'सभी काम',
  catShops: 'दुकान और रिटेल',
  catTrades: 'मिस्त्री और रिपेयर',
  catDelivery: 'डिलीवरी',
  catCleaning: 'सफाई और हाउसकीपिंग',
  catOffice: 'ऑफिस और कंपनी',
  verifiedOnly: 'केवल सत्यापित',
  radiusLabel: 'दूरी',
  anyDistance: 'सभी जगह',
  viewSplit: 'मैप + सूची',
  viewList: 'सूची',
  viewMap: 'मैप',
  useMyLocation: 'मेरी लोकेशन',
  acceptJob: 'काम लें / आवेदन करें',
  applied: 'आवेदन किया',
  escrowFunded: 'एस्क्रो सुरक्षित',
  escrowUnfunded: 'कन्फर्म पर भुगतान',
  escrowReleased: 'भुगतान पूरा',
  escrowDisputed: 'विवाद में',
  escrowRefunded: 'वापस किया गया',
  verified: 'सत्यापित',
  pendingReview: 'जांच में',
  unverified: 'असत्यापित',
  rejected: 'सुधार आवश्यक',
  offlineBanner: 'ऑफ़लाइन मोड — सेव किए गए काम दिखाए जा रहे हैं।',
  loadSampleJobs: 'नमूना काम लोड करें',
  noJobsTitle: 'आसपास कोई काम नहीं मिला',
  noJobsDesc: 'दूरी बढ़ाएँ, नया काम पोस्ट करें, या नमूना स्थानीय काम लोड करें।',
  shareJob: 'शेयर करें',
  directions: 'रास्ता देखें',
  notifications: 'सूचनाएं',
  markAllRead: 'सभी पढ़ा हुआ करें',
  enablePush: 'ब्राउज़र अलर्ट चालू करें',
  walletBalance: 'उपलब्ध बैलेंस',
  escrowHeld: 'एस्क्रो में सुरक्षित',
  totalEarned: 'कुल कमाई',
  addMoney: 'पैसे जोड़ें (UPI / कार्ड)',
  withdraw: 'UPI में निकालें',
  recentLedger: 'लेनदेन और एस्क्रो रिकॉर्ड',
  adminConsole: 'एडमिन कंट्रोल डैशबोर्ड',
  verificationQueue: 'सत्यापन कतार',
  jobModeration: 'काम मॉडरेशन',
  userControl: 'यूज़र नियंत्रण',
  escrowDisputes: 'एस्क्रो और विवाद',
  appearanceTitle: 'थीम और व्यू कस्टमाइज़ेशन',
  darkMode: 'डार्क मोड',
  lightMode: 'लाइट मोड',
  accentColor: 'थीम रंग',
  layoutDensity: 'लेआउट घनत्व',
  densityCompact: 'कॉम्पैक्ट',
  densityComfortable: 'आरामदायक',
  densitySpacious: 'खुला (स्पेशियस)',
  languageTitle: 'भाषा चुनें',
  completeProfile: 'प्रोफ़ाइल सेव करें',
  submitVerification: 'सत्यापन के लिए भेजें',
  rateExperience: 'रेटिंग और समीक्षा दें',
  confirmHireLock: 'कन्फर्म करें और एस्क्रो लॉक करें',
  completeReleasePay: 'काम पूरा — पेमेंट रिलीज़ करें',
  raiseDispute: 'समस्या दर्ज करें',
  saveChanges: 'बदलाव सेव करें',
  cancel: 'रद्द करें',
  connect: 'जुड़ें',
  connected: 'जुड़े हुए',
  heroHeading: 'अपने आसपास भरोसेमंद स्थानीय काम सीधे मैप पर खोजें।',
  heroSubheading: 'दुकानदार, कंपनियाँ और सत्यापित वर्कर सटीक लोकेशन, सुरक्षित एस्क्रो पेमेंट और रेटिंग के साथ जुड़ते हैं।',
  workersNeeded: 'पद',
  shiftLabel: 'शिफ्ट',
  locationLabel: 'काम की लोकेशन',
};

const hinglish: TranslationKeys = {
  appName: 'Work Workers',
  tagline: 'Betul Ka Bharosemand Kaam & Workers',
  navExplore: 'Kaam Dekhe',
  navMyWork: 'Mera Kaam & Hiring',
  navWallet: 'Escrow Wallet',
  navNetwork: 'Network',
  navProfile: 'Profile & Verify',
  navAdmin: 'Admin Dashboard',
  navSettings: 'Settings',
  postJob: 'Job Daalein',
  signIn: 'Google se Continue',
  signOut: 'Logout',
  installApp: 'App Install Karein',
  searchPlaceholder: 'Delivery, cleaning, shop helper, mistri ya area search karein...',
  allCategories: 'Sabhi Kaam',
  catShops: 'Dukaan & Shop',
  catTrades: 'Mistri & Repair',
  catDelivery: 'Delivery',
  catCleaning: 'Cleaning & Safai',
  catOffice: 'Office & Company',
  verifiedOnly: 'Sirf Verified',
  radiusLabel: 'Duri (km)',
  anyDistance: 'Kahin Bhi',
  viewSplit: 'Map + List',
  viewList: 'List',
  viewMap: 'Map',
  useMyLocation: 'Meri Location',
  acceptJob: 'Kaam Lein / Accept',
  applied: 'Apply Kiya',
  escrowFunded: 'Payment Safe (Escrow)',
  escrowUnfunded: 'Confirm Par Pay',
  escrowReleased: 'Payment Mil Gaya',
  escrowDisputed: 'Dispute Mein',
  escrowRefunded: 'Refund Ho Gaya',
  verified: 'Verified',
  pendingReview: 'Check Ho Raha Hai',
  unverified: 'Unverified',
  rejected: 'Dubara Bhejein',
  offlineBanner: 'Offline Mode — Cached kaam dikh rahe hain, drafts local save honge.',
  loadSampleJobs: 'Sample Local Jobs Load Karein',
  noJobsTitle: 'Aas-paas koi matching kaam nahi mila',
  noJobsDesc: 'Radius badhayein, apni dukaan/company ki job daalein, ya sample jobs load karein.',
  shareJob: 'Share Karein',
  directions: 'Rasta Dekhe',
  notifications: 'Notifications',
  markAllRead: 'Sab Read Karein',
  enablePush: 'Push Alerts Chalu Karein',
  walletBalance: 'Wallet Balance',
  escrowHeld: 'Escrow Mein Locked',
  totalEarned: 'Total Kamai',
  addMoney: 'Paise Jodein (UPI / Card)',
  withdraw: 'UPI Mein Nikalein',
  recentLedger: 'Payment & Escrow History',
  adminConsole: 'Admin Control Dashboard',
  verificationQueue: 'Verification Requests',
  jobModeration: 'Jobs Control',
  userControl: 'Users Control',
  escrowDisputes: 'Escrow & Disputes',
  appearanceTitle: 'Theme, Dark Mode & Layout',
  darkMode: 'Dark Mode',
  lightMode: 'Light Mode',
  accentColor: 'Theme Color',
  layoutDensity: 'Layout Density',
  densityCompact: 'Compact',
  densityComfortable: 'Normal',
  densitySpacious: 'Khula (Spacious)',
  languageTitle: 'Bhasha (Language)',
  completeProfile: 'Profile Save Karein',
  submitVerification: 'Verification Bhejein',
  rateExperience: 'Rating & Review Dein',
  confirmHireLock: 'Confirm & Escrow Lock',
  completeReleasePay: 'Kaam Done & Pay Release',
  raiseDispute: 'Complaint Karein',
  saveChanges: 'Save Karein',
  cancel: 'Cancel',
  connect: 'Connect',
  connected: 'Connected',
  heroHeading: 'Apne area mein bharosemand kaam map par dekhein aur lein.',
  heroSubheading: 'Shop wale, companies aur verified workers exact location, secure escrow payment aur ratings ke saath kaam karein.',
  workersNeeded: 'Log Chahiye',
  shiftLabel: 'Timing',
  locationLabel: 'Kaam Ki Exact Location',
};

const mr: TranslationKeys = {
  ...en,
  tagline: 'स्थानिक काम आणि रोजगार मार्केटप्लेस',
  navExplore: 'काम शोधा',
  navMyWork: 'माझे काम',
  navWallet: 'एस्क्रो वॉलेट',
  navNetwork: 'नेटवर्क',
  navProfile: 'प्रोफाइल आणि पडताळणी',
  navAdmin: 'अॅडमिन डॅशबोर्ड',
  navSettings: 'सेटिंग्ज',
  postJob: 'काम पोस्ट करा',
  signIn: 'Google ने पुढे जा',
  allCategories: 'सर्व कामे',
  catShops: 'दुकान व रिटेल',
  catTrades: 'कुशल कारागीर',
  catDelivery: 'डिलिव्हरी',
  catCleaning: 'स्वच्छता व हाऊसकीपिंग',
  catOffice: 'ऑफिस व कंपनी',
  acceptJob: 'काम स्वीकारा',
  verified: 'सत्यापित',
  useMyLocation: 'माझे ठिकाण',
  heroHeading: 'तुमच्या जवळचे विश्वासार्ह स्थानिक काम नकाशावर शोधा.',
  heroSubheading: 'दुकाने, कंपन्या आणि सत्यापित कामगार अचूक लोकेशन, सुरक्षित एस्क्रो पेमेंट आणि रेटिंगसह जोडले जातात.',
};

const es: TranslationKeys = {
  ...en,
  tagline: 'Mercado Local de Empleo con Mapa',
  navExplore: 'Explorar Trabajos',
  navMyWork: 'Mi Trabajo',
  navWallet: 'Billetera Escrow',
  navNetwork: 'Red',
  navProfile: 'Perfil y KYC',
  navAdmin: 'Panel Admin',
  navSettings: 'Ajustes',
  postJob: 'Publicar Trabajo',
  signIn: 'Continuar con Google',
  signOut: 'Cerrar sesión',
  allCategories: 'Todos',
  catShops: 'Tiendas y Comercio',
  catTrades: 'Oficios Técnicos',
  catDelivery: 'Entregas',
  catCleaning: 'Limpieza',
  catOffice: 'Oficina y Empresa',
  acceptJob: 'Aceptar / Postular',
  verified: 'Verificado',
  useMyLocation: 'Cerca de mí',
  heroHeading: 'Encuentra trabajo local confiable ubicado cerca de ti.',
  heroSubheading: 'Comercios, empresas y trabajadores verificados conectados con mapas exactos, pagos protegidos en garantía y calificaciones.',
};

const ar: TranslationKeys = {
  ...en,
  tagline: 'سوق العمل المحلي بالخرائط',
  navExplore: 'استكشاف الوظائف',
  navMyWork: 'أعمالي والتوظيف',
  navWallet: 'محفظة الضمان',
  navNetwork: 'الشبكة',
  navProfile: 'الملف والتوثيق',
  navAdmin: 'لوحة الإدارة',
  navSettings: 'الإعدادات',
  postJob: 'نشر وظيفة',
  signIn: 'المتابعة عبر Google',
  signOut: 'تسجيل الخروج',
  allCategories: 'كل الأعمال',
  catShops: 'المتاجر والبيع',
  catTrades: 'الحرف والصيانة',
  catDelivery: 'التوصيل',
  catCleaning: 'التنظيف',
  catOffice: 'المكاتب والشركات',
  acceptJob: 'قبول / تقديم',
  verified: 'موثّق',
  useMyLocation: 'بالقرب مني',
  heroHeading: 'اعثر على أعمال محلية موثوقة مباشرة على الخريطة بالقرب منك.',
  heroSubheading: 'تربط المنصة المتاجر والشركات بالعمال الموثّقين عبر مواقع دقيقة، ودفع آمن بالضمان، وتقييمات متبادلة.',
};

const DICTIONARIES: Record<LanguageCode, TranslationKeys> = {
  en,
  hi,
  hinglish,
  mr,
  es,
  ar,
};

export function getTranslations(lang: LanguageCode): TranslationKeys {
  return DICTIONARIES[lang] || en;
}

export function getLanguageDir(lang: LanguageCode): 'ltr' | 'rtl' {
  return LANGUAGES.find((l) => l.code === lang)?.dir || 'ltr';
}
