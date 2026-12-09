import {StyleSheet, Text, View} from 'react-native'

import {useTheme} from '#/alf'
import {SubscriptionIcon} from '#/features/phonex/SubscriptionIcon'
import {palette} from '#/features/phonex/theme'

import {PhoneXTabContent} from './PhoneXScreen'

export function HomePhoneXPage({tab}: {tab: 'compat' | 'schem'}) {
  const c = palette(useTheme().name)
  return (
    <View style={[styles.root, {backgroundColor: c.bg}]}>
      <View style={styles.header}>
        <Text style={[styles.title, {color: c.text}]}>
          {tab === 'compat' ? 'التوافقات' : 'المخططات'}
        </Text>
        <SubscriptionIcon size={22} />
      </View>
      <PhoneXTabContent tab={tab} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  title: {fontSize: 20, fontWeight: '900'},
})
