# تكامل Phone X داخل Story (معزول)

## ما أُضيف (كله ملفات جديدة — لا يمسّ نواة Story)
```
src/features/phonex/
  theme.ts        ألوان فون إكس (accent #FF7A18، خلفية #0B0E17 …)
  api.ts          عميل story-api (تحقق الجلسة، الاشتراك، المخططات، التوافقات)
  usePhoneX.ts    hook: DID + accessJwt من جلسة AT Protocol + حالة الاشتراك
src/screens/PhoneX/
  PhoneXScreen.tsx     حاوية: رأس «فون إكس» + تبويب التوافقات/المخططات + بوابة الاشتراك
  CompatScreen.tsx     شاشة التوافقات
  SchematicsScreen.tsx شاشة المخططات
```
+ تسجيل مسار واحد فقط في النواة (3 أسطر):
- `src/lib/routes/types.ts`: `PhoneX: undefined`
- `src/routes.ts`: `PhoneX: '/phonex'`
- `src/Navigation.tsx`: استيراد `PhoneXScreen` + `<Stack.Screen name="PhoneX" … requireAuth />`

## الوصول للشاشة
- ويب/رابط عميق: `https://<host>/phonex`
- داخل الكود: `navigation.navigate('PhoneX')`
- الشاشة تتطلّب تسجيل دخول (`requireAuth`)، وتستخدم جلسة AT Protocol الموجودة.

## متغيّر البيئة
```
EXPO_PUBLIC_PHONEX_API=https://story-api.<subdomain>.workers.dev
```

## بوابة الاشتراك
- تُفحص **داخل شاشة فون إكس فقط**. عند انتهاء الاشتراك تظهر شاشة «انتهى الاشتراك»
  لهاتين الشاشتين، وتبقى بقية Story (الشبكة الاجتماعية) تعمل.
- الفحص الحقيقي على الخادم (`/v1/schematics`, `/v1/file/*`, `/v1/compat` ترد 402).
  لا يمكن تجاوزها من العميل.

## الخطوة الاختيارية التالية: تبويب سفلي «فون إكس»
لإظهار الشاشة كتبويب في الشريط السفلي (مثل Reels)، تُضاف الأسطر التالية بنفس نمط Reels:
- `src/lib/routes/types.ts`: `PhoneXTab` في `BottomTabNavigatorParams`
- `src/Navigation.tsx`: `Tab.Screen name="PhoneXTab"` + `PhoneXTabNavigator`
- `src/lib/routes/helpers.ts`: `PhoneX` في `SECONDARY_TAB_ROUTES` و`isStateAtTabRoot`
- `src/lib/routes/tab-to-nav-item.ts`: `'PhoneX'` في `SharedNavTab` والخرائط
- `src/lib/hooks/useNavigationTabState(.web).ts`: `isAtPhoneX`
- `src/view/shell/bottom-bar/BottomBar.tsx` و`BottomBarWeb.tsx` و`desktop/LeftNav.tsx`: زر/أيقونة

> عزل: هذه الشاشات لا تلمس شبكة Bluesky ولا مستخدميها، ولا تستدعي أي مورد من فون إكس.
