import {useState} from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native'

import {PX, palette} from '#/features/phonex/theme'
import {usePhoneX} from '#/features/phonex/usePhoneX'

import {CompatScreen} from './CompatScreen'
import {OwnerPanel} from './OwnerPanel'
import {SchematicsScreen} from './SchematicsScreen'

type Tab = 'compat' | 'schem' | 'owner'

/**
 * حاوية شاشتي Story: التوافقات والمخططات.
 * الاشتراك يُفحص هنا فقط؛ عند انتهائه تُقفل هاتان الشاشتان
 * وتبقى بقية تطبيق Story (الشبكة الاجتماعية) تعمل كالمعتاد.
 */
export function PhoneXScreen() {
  const c = palette(useColorScheme())
  const {did, accessJwt, hasSession, subscription, isOwner, loading, error, refresh} =
    usePhoneX()
  const [tab, setTab] = useState<Tab>('compat')

  return (
    <View style={[styles.root, {backgroundColor: c.bg}]}>
      <View style={styles.header}>
        <Text style={[styles.brand, {color: c.text}]}>فون إكس</Text>
        <Text style={[styles.brandSub, {color: c.dim}]}>توافقات ومخططات</Text>
      </View>

      <View style={[styles.segment, {backgroundColor: c.surface2}]}>
        {(['compat', 'schem', 'owner'] as Tab[]).map(t => {
          const active = tab === t
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[
                styles.segBtn,
                active && {backgroundColor: PX.accent},
              ]}>
              <Text
                style={[
                  styles.segText,
                  {color: active ? '#fff' : c.dim},
                ]}>
                {t === 'compat' ? 'التوافقات' : t === 'schem' ? 'المخططات' : 'لوحة المالك'}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {!hasSession ? (
        <Center color={c.dim} text="سجّل الدخول بحسابك للمتابعة." />
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={PX.accent} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={[styles.stateText, {color: PX.danger}]}>{error}</Text>
          <Pressable
            onPress={refresh}
            style={({pressed}) => [
              styles.retry,
              {borderColor: PX.accent, opacity: pressed ? 0.7 : 1},
            ]}>
            <Text style={[styles.retryText, {color: PX.accent}]}>إعادة المحاولة</Text>
          </Pressable>
        </View>
      ) : tab === 'owner' ? (
        <View style={styles.body}>
          <OwnerPanel did={did} accessJwt={accessJwt} isOwner={isOwner} onClaimed={refresh} />
        </View>
      ) : !subscription?.active ? (
        <View style={styles.center}>
          <View style={[styles.paywall, {backgroundColor: c.surface, borderColor: PX.danger}]}>
            <Text style={[styles.paywallTitle, {color: c.text}]}>انتهى الاشتراك</Text>
            <Text style={[styles.paywallDays, {color: PX.danger}]}>
              المتبقي: {subscription?.days_left ?? 0} يوم
            </Text>
            <Text style={[styles.paywallBody, {color: c.dim}]}>
              {subscription?.reason || 'انتهى اشتراك هذا الحساب.'}
            </Text>
            <Text style={[styles.paywallBody, {color: c.dim}]}>
              تُقفل شاشتا «التوافقات» و«المخططات» فقط، وتبقى بقية التطبيق تعمل كالمعتاد.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.body}>
          {tab === 'compat' ? (
            <CompatScreen did={did} accessJwt={accessJwt} />
          ) : (
            <SchematicsScreen did={did} accessJwt={accessJwt} />
          )}
        </View>
      )}
    </View>
  )
}

function Center({color, text}: {color: string; text: string}) {
  return (
    <View style={styles.center}>
      <Text style={[styles.stateText, {color}]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1},
  header: {paddingHorizontal: 18, paddingTop: 14, paddingBottom: 8},
  brand: {fontSize: 22, fontWeight: '900'},
  brandSub: {fontSize: 12.5, marginTop: 2},
  segment: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 6,
    borderRadius: PX.r.md,
    padding: 4,
    gap: 4,
  },
  segBtn: {flex: 1, borderRadius: PX.r.sm, paddingVertical: 9, alignItems: 'center'},
  segText: {fontSize: 13.5, fontWeight: '800'},
  body: {flex: 1},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  stateText: {fontSize: 14, textAlign: 'center'},
  retry: {marginTop: 14, borderWidth: 1.4, borderRadius: PX.r.sm, paddingHorizontal: 16, paddingVertical: 8},
  retryText: {fontSize: 13, fontWeight: '800'},
  paywall: {borderRadius: PX.r.lg, borderWidth: 1.5, padding: 20, alignItems: 'center'},
  paywallTitle: {fontSize: 18, fontWeight: '900', marginBottom: 8},
  paywallDays: {fontSize: 15, fontWeight: '800', marginBottom: 6},
  paywallBody: {fontSize: 13.5, textAlign: 'center', lineHeight: 21},
})
