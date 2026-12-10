import {
  type HomeTabNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {HomeScreen} from '#/view/screens/Home'

/**
 * مسار الرئيسية: شاشة واحدة («فور يو») على كل المنصات. مسار Following v2
 * القديم لم يعد يُستخدم حتى لا تظهر تبويبات إضافية فوق الخلاصة.
 */
export function HomeScreenRoute(
  props: NativeStackScreenProps<HomeTabNavigatorParams, 'Home' | 'Start'>,
) {
  return <HomeScreen {...props} />
}

export {HomeScreenRoute as HomeScreen}
