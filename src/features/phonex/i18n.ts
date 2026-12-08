import {getLocales} from 'expo-localization'

const AR = {
  brand: 'فون إكس',
  subtitle: 'توافقات ومخططات',
  compat: 'التوافقات',
  schem: 'المخططات',
  loginPrompt: 'سجّل الدخول بحسابك للمتابعة.',
  retry: 'إعادة المحاولة',
  expiredTitle: 'انتهى الاشتراك',
  remaining: 'المتبقي',
  day: 'يوم',
  expiresOn: 'تاريخ الانتهاء',
  expiredBody: 'انتهى اشتراك هذا الحساب.',
  lockNote:
    'تُقفل شاشتا «التوافقات» و«المخططات» فقط، وتبقى بقية التطبيق تعمل كالمعتاد.',
  close: 'إغلاق',
  schematic: 'المخطط',
  loading: 'جارٍ التحميل…',
  loadError: 'تعذّر فتح المخطط. تحقق من الاتصال.',
}

const EN: typeof AR = {
  brand: 'Phone X',
  subtitle: 'Compatibilities & Schematics',
  compat: 'Compatibilities',
  schem: 'Schematics',
  loginPrompt: 'Sign in to your account to continue.',
  retry: 'Retry',
  expiredTitle: 'Subscription expired',
  remaining: 'Remaining',
  day: 'days',
  expiresOn: 'Expires on',
  expiredBody: 'This account subscription has expired.',
  lockNote:
    'Only the Compatibilities and Schematics screens are locked. The rest of the app keeps working.',
  close: 'Close',
  schematic: 'Schematic',
  loading: 'Loading…',
  loadError: 'Could not open the schematic. Check your connection.',
}

export type PhoneXText = typeof AR

/** نصوص شاشات فون إكس حسب لغة الجهاز (عربي/إنجليزي). */
export function phoneXText(): PhoneXText {
  const code = (getLocales()[0]?.languageCode || 'ar').toLowerCase()
  return code.startsWith('ar') ? AR : EN
}
