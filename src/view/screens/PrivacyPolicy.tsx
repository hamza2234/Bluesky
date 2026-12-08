import {View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'

import {usePalette} from '#/lib/hooks/usePalette'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {s} from '#/lib/styles'
import {TextLink} from '#/view/com/util/Link'
import {Text} from '#/view/com/util/text/Text'
import {ScrollView} from '#/view/com/util/Views'
import * as Layout from '#/components/Layout'
import {LEGAL_PRIVACY_URL} from '#/features/phonex/legal'
import {ViewHeader} from '../com/util/ViewHeader'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'PrivacyPolicy'>

const POINTS = [
  'نجمع معرّف الجهاز لربط حسابك بجهازك وحماية الخدمة من العبث، ولا نستخدمه لأي إعلانات.',
  'نجمع عنوان الإنترنت لحماية التطبيق من الهجمات، وكلمة المرور تُخزَّن مشفّرة.',
  'لا نصل إلى جهات الاتصال أو الصور أو الرسائل أو الموقع الجغرافي.',
  'لا نبيع بياناتك ولا نشاركها مع أي طرف ثالث لأغراض تجارية.',
  'ما تنشره علنًا يظهر على الشبكة الاجتماعية المفتوحة، ويمكنك حذف أي ريل في أي وقت.',
  'يمكنك طلب الاطلاع على بياناتك أو حذف حسابك في أي وقت عبر التواصل مع الإدارة.',
]

export const PrivacyPolicyScreen = (_props: Props) => {
  const pal = usePalette('default')
  const {_} = useLingui()

  return (
    <Layout.Screen>
      <ViewHeader title={_(msg`Privacy Policy`)} />
      <ScrollView style={[s.hContentRegion, pal.view]}>
        <View style={[s.p20, {gap: 12}]}>
          <Text style={[pal.text, {fontSize: 15, lineHeight: 25}]}>
            نحن في PhoneX نحترم خصوصيتك ونوضح لك ما نجمعه ولماذا:
          </Text>
          {POINTS.map(p => (
            <View key={p} style={{flexDirection: 'row', gap: 8}}>
              <Text style={[pal.text, {fontSize: 15}]}>•</Text>
              <Text style={[pal.text, {flex: 1, fontSize: 15, lineHeight: 24}]}>{p}</Text>
            </View>
          ))}
          <TextLink
            style={[pal.link, {marginTop: 8, fontWeight: '700'}]}
            href={LEGAL_PRIVACY_URL}
            text="عرض سياسة الخصوصية الكاملة على الويب"
          />
        </View>
        <View style={s.footerSpacer} />
      </ScrollView>
    </Layout.Screen>
  )
}
