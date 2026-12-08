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
import {LEGAL_TERMS_URL} from '#/features/phonex/legal'
import {ViewHeader} from '../com/util/ViewHeader'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'TermsOfService'>

const POINTS = [
  'يجب أن يكون عمرك 13 سنة على الأقل، وأنت مسؤول عن حسابك وكلمة مرورك.',
  'يُمنع المحتوى المسيء أو المضايقة أو خطاب الكراهية أو المحتوى الجنسي أو العنيف أو غير القانوني.',
  'تحتفظ بملكية ما تنشره، وتمنحنا ترخيصًا لعرضه داخل التطبيق فقط.',
  'بيانات التوافقات والمخططات معلوماتية، تحقّق منها قبل الاستخدام.',
  'يحق لنا تعليق الحسابات المخالفة، ويمكنك حذف حسابك في أي وقت.',
  'تُقدَّم الخدمة «كما هي» دون ضمانات، في الحدود التي يسمح بها القانون.',
]

export const TermsOfServiceScreen = (_props: Props) => {
  const pal = usePalette('default')
  const {_} = useLingui()

  return (
    <Layout.Screen>
      <ViewHeader title={_(msg`Terms of Service`)} />
      <ScrollView style={[s.hContentRegion, pal.view]}>
        <View style={[s.p20, {gap: 12}]}>
          <Text style={[pal.text, {fontSize: 15, lineHeight: 25}]}>
            باستخدامك تطبيق PhoneX فإنك توافق على هذه الشروط:
          </Text>
          {POINTS.map(p => (
            <View key={p} style={{flexDirection: 'row', gap: 8}}>
              <Text style={[pal.text, {fontSize: 15}]}>•</Text>
              <Text style={[pal.text, {flex: 1, fontSize: 15, lineHeight: 24}]}>{p}</Text>
            </View>
          ))}
          <TextLink
            style={[pal.link, {marginTop: 8, fontWeight: '700'}]}
            href={LEGAL_TERMS_URL}
            text="عرض الشروط الكاملة على الويب"
          />
        </View>
        <View style={s.footerSpacer} />
      </ScrollView>
    </Layout.Screen>
  )
}
