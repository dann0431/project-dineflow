const translations = {
  en: {
    home: 'Home', restaurants: 'Restaurants', menu: 'Food Menu', orders: 'Orders',
    payments: 'Payments', contact: 'Contact', profile: 'Profile settings', logout: 'Log out',
    greeting: 'Good food, good mood.', subtitle: 'A little taste of Ethiopia, made just for you.',
    search: 'Search dishes or ingredients...', all: 'All', traditional: 'Traditional & Injera',
    grill: 'Grill & Tibs', mains: 'Mains', drinks: 'Drinks & Bar', desserts: 'Desserts & Sides',
    add: 'Add to order', soldOut: 'Sold out', prep: 'Prep', notes: 'Prep / allergy notes',
    yourOrder: 'Your order', empty: 'Your order is looking a little empty.',
    browse: 'Explore the menu to find something delicious.', subtotal: 'Subtotal', vat: 'VAT (15%)',
    service: 'Service charge (10%)', total: 'Total', checkout: 'Continue to checkout',
    orderType: 'How would you like to enjoy?', dineIn: 'Dine in', roomService: 'Room service',
    takeaway: 'Takeaway', zone: 'Zone', table: 'Table', seat: 'Seat number (optional)',
    room: 'Room number', locationNote: 'Location note (optional)', payment: 'Payment method',
    telebirr: 'Telebirr', chapa: 'Chapa', scanQr: 'Scan QR', payLater: 'Pay at venue',
    payAtTable: 'Pay at table', payAtRoom: 'Pay at room', payAtCounter: 'Pay at counter',
    placeOrder: 'Place order', cancel: 'Cancel', close: 'Close', received: 'Received',
    preparing: 'Preparing', ready: 'Ready', served: 'Served', modify: 'Modify order',
    cancelOrder: 'Cancel order', staff: 'Request staff assistance', bill: 'Request bill',
    feedback: 'Rate your experience', sendFeedback: 'Send feedback', orderAgain: 'Reorder',
    scanHelp: 'Choose how you would like to continue.',
    qrEntry: 'QR entry', continueWebsite: 'Continue to Website', downloadApp: 'Download App',
    pickupNote: 'Pickup note (optional)',
    chooseVenue: 'Choose a restaurant', webOrder: 'Order instantly on the web',
    appTitle: 'DineFlow in your pocket', appText: 'Order, track, and enjoy — wherever you are.',
    downloadAndroid: 'Android APK', downloadApple: 'App Store', appStatus: 'Coming soon — web ordering is ready!',
    closed: 'Currently closed', pickupTime: 'Pickup time', pickupReference: 'Pickup counter',
    name: 'Customer name', paymentPhone: 'Ethiopian phone number', email: 'Email address',
    dietaryNotes: 'Dietary notes (optional)',
    invalidPhone: 'Enter a valid Ethiopian number starting with 09 or 07.',
    invalidEmail: 'Enter a valid email address.', requiredLocation: 'Please complete your serving location.',
    paymentSuccess: 'Payment confirmed. Your order is on its way to the kitchen.',
    paymentError: 'Payment could not be completed. Please try again.',
    editLocked: 'Preparation has started. Please ask staff for help with this order.',
    refund: 'Cancellation received. Any eligible refund has been initiated.',
    adjustment: 'Order updated. Price adjustment/refund credit: ',
    assistanceSent: 'Your request was sent to the venue team.',
    billSent: 'Your bill request was sent to the venue team.',
    feedbackThanks: 'Thank you! Your feedback was shared with the venue.',
    ratePrompt: 'Tap a star to rate your visit', reviewPlaceholder: 'Tell us about your experience...',
    scanPayment: 'Align the QR code within the frame', noDelivery: 'Dine-in, room service, and takeaway only',
    location: 'Serving location', currentOrder: 'Your live order', pastOrders: 'Past orders',
    noOrders: 'Your orders will appear here after checkout.', status: 'Status',
    alertModify: 'Modification alert sent to the kitchen.', paymentWaiting: 'Waiting for payment confirmation…',
    processing: 'Processing payment…', retry: 'Retry payment', orderSent: 'Order sent',
    contactTitle: 'We’re here to help', contactCopy: 'Ask your venue team for anything you need.',
    profileTitle: 'Your profile', profileCopy: 'Your details are saved on this device.',
    saveProfile: 'Save profile', saved: 'Profile saved on this device.',
    tableOccupied: 'Occupied', perPerson: 'per person', zoneA: 'Zone A · Main Hall',
  },
  am: {
    home: 'መነሻ', restaurants: 'ምግብ ቤቶች', menu: 'የምግብ ዝርዝር', orders: 'ትዕዛዞች',
    payments: 'ክፍያዎች', contact: 'ያግኙን', profile: 'የመገለጫ ቅንብር', logout: 'ውጣ',
    greeting: 'ጣፋጭ ምግብ፣ ጥሩ ስሜት።', subtitle: 'የኢትዮጵያ ጣዕም ለእርስዎ ብቻ።',
    search: 'ምግብ ወይም ንጥረ ነገር ፈልግ...', all: 'ሁሉም', traditional: 'ባህላዊ እና እንጀራ',
    grill: 'ጥብስ እና ቲብስ', mains: 'ዋና ምግቦች', drinks: 'መጠጦች', desserts: 'ጣፋጭ እና ተጨማሪ',
    add: 'ወደ ትዕዛዝ ጨምር', soldOut: 'አልቋል', prep: 'ዝግጅት', notes: 'የዝግጅት / አለርጂ ማስታወሻ',
    yourOrder: 'ትዕዛዝዎ', empty: 'ትዕዛዝዎ ባዶ ነው።', browse: 'ጣፋጭ ምግብ ለማግኘት ዝርዝሩን ይመልከቱ።',
    subtotal: 'ንዑስ ድምር', vat: 'ተ.እ.ታ (15%)', service: 'አገልግሎት (10%)',
    total: 'ጠቅላላ', checkout: 'ወደ ክፍያ ቀጥል', orderType: 'እንዴት ይደሰቱ?',
    dineIn: 'በምግብ ቤት', roomService: 'የክፍል አገልግሎት', takeaway: 'ይዘው ይሂዱ',
    zone: 'ዞን', table: 'ጠረጴዛ', seat: 'የመቀመጫ ቁጥር (አማራጭ)', room: 'የክፍል ቁጥር',
    locationNote: 'የቦታ ማስታወሻ (አማራጭ)', payment: 'የክፍያ ዘዴ', telebirr: 'ቴሌብር',
    chapa: 'ጫፓ', scanQr: 'QR ስካን', payLater: 'በቦታው ይክፈሉ',
    payAtTable: 'በጠረጴዛ ይክፈሉ', payAtRoom: 'በክፍል ይክፈሉ', payAtCounter: 'በቆጣሪ ይክፈሉ',
    placeOrder: 'ትዕዛዝ ይላኩ',
    cancel: 'ሰርዝ', close: 'ዝጋ', received: 'ተቀብሏል', preparing: 'በዝግጅት ላይ', ready: 'ዝግጁ', served: 'ቀርቧል',
    modify: 'ትዕዛዝ አስተካክል', cancelOrder: 'ትዕዛዝ ሰርዝ', staff: 'የሰራተኛ እገዛ ጠይቅ',
    bill: 'ሂሳብ ጠይቅ', feedback: 'ተሞክሮዎን ይገምግሙ', sendFeedback: 'አስተያየት ላክ',
    orderAgain: 'እንደገና ይዘዙ',
    scanHelp: 'እንዴት መቀጠል እንደሚፈልጉ ይምረጡ።', chooseVenue: 'ምግብ ቤት ይምረጡ',
    qrEntry: 'QR መግቢያ', continueWebsite: 'በድር ላይ ይቀጥሉ', downloadApp: 'መተግበሪያ ያውርዱ',
    pickupNote: 'የመውሰጃ ማስታወሻ (አማራጭ)',
    webOrder: 'በድር ላይ ወዲያውኑ ይዘዙ', appTitle: 'DineFlow በኪስዎ',
    appText: 'ይዘዙ፣ ይከታተሉ እና ይደሰቱ።', downloadAndroid: 'Android APK',
    downloadApple: 'App Store', appStatus: 'በቅርቡ — የድር ትዕዛዝ ዝግጁ ነው!',
    closed: 'በአሁኑ ጊዜ ዝግ ነው', pickupTime: 'የመውሰጃ ሰዓት', pickupReference: 'የመውሰጃ ቆጣሪ',
    name: 'የደንበኛ ስም', paymentPhone: 'የኢትዮጵያ ስልክ ቁጥር', email: 'ኢሜይል',
    dietaryNotes: 'የምግብ ምርጫ ማስታወሻ (አማራጭ)',
    invalidPhone: 'በ09 ወይም 07 የሚጀምር ትክክለኛ ቁጥር ያስገቡ።',
    invalidEmail: 'ትክክለኛ ኢሜይል ያስገቡ።', requiredLocation: 'እባክዎ የሚያገለግሉበትን ቦታ ይምረጡ።',
    paymentSuccess: 'ክፍያ ተረጋግጧል። ትዕዛዝዎ ወደ ኩሽና ተልኳል።',
    paymentError: 'ክፍያው አልተሳካም። እንደገና ይሞክሩ።',
    editLocked: 'ዝግጅት ተጀምሯል። ለእገዛ ሰራተኞችን ያነጋግሩ።',
    refund: 'ስረዛው ተቀብሏል። ተመላሽ ክፍያ ተጀምሯል።',
    adjustment: 'ትዕዛዝ ተሻሽሏል። የዋጋ ልዩነት/ተመላሽ፦ ',
    assistanceSent: 'ጥያቄዎ ለቦታው ቡድን ተልኳል።', billSent: 'የሂሳብ ጥያቄዎ ተልኳል።',
    feedbackThanks: 'እናመሰግናለን! አስተያየትዎ ተልኳል።', ratePrompt: 'ጉብኝትዎን በኮከብ ይገምግሙ',
    reviewPlaceholder: 'ስለ ተሞክሮዎ ይንገሩን...', scanPayment: 'QR ኮዱን በፍሬሙ ውስጥ ያስተካክሉ',
    noDelivery: 'በምግብ ቤት፣ የክፍል አገልግሎት እና ይዘው መሄድ ብቻ',
    location: 'የማገልገያ ቦታ', currentOrder: 'የአሁኑ ትዕዛዝ', pastOrders: 'ያለፉ ትዕዛዞች',
    noOrders: 'ከክፍያ በኋላ ትዕዛዞችዎ እዚህ ይታያሉ።', status: 'ሁኔታ',
    alertModify: 'የማስተካከያ ማሳወቂያ ወደ ኩሽና ተልኳል።',
    paymentWaiting: 'የክፍያ ማረጋገጫ በመጠበቅ ላይ…', processing: 'ክፍያ በሂደት ላይ…',
    retry: 'ክፍያን እንደገና ይሞክሩ', orderSent: 'ትዕዛዝ ተልኳል',
    contactTitle: 'ለመርዳት ዝግጁ ነን', contactCopy: 'ለሚፈልጉት ነገር የቦታውን ቡድን ያነጋግሩ።',
    profileTitle: 'መገለጫዎ', profileCopy: 'ዝርዝርዎ በዚህ መሣሪያ ላይ ይቀመጣል።',
    saveProfile: 'መገለጫ አስቀምጥ', saved: 'መገለጫ በዚህ መሣሪያ ላይ ተቀምጧል።',
    tableOccupied: 'ተይዟል', perPerson: 'በአንድ ሰው', zoneA: 'ዞን A · ዋና አዳራሽ',
  },
};

const STORAGE_KEY = 'dineflow-language';

export function getInitialLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'am' ? 'am' : 'en';
  } catch (error) {
    console.warn('Could not read the saved language preference.', error);
    return 'en';
  }
}

export function saveLanguage(language) {
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch (error) {
    console.warn('Could not save the language preference.', error);
  }
}

export function translate(language, key) {
  return translations[language]?.[key] || translations.en[key] || key;
}

export default translations;
