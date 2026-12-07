import {useEffect, useState} from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native'

import {listSchematics, type SchematicFile} from '#/features/phonex/api'
import {PX, palette} from '#/features/phonex/theme'

export function SchematicsScreen({did, accessJwt}: {did: string; accessJwt: string}) {
  const c = palette(useColorScheme())
  const [files, setFiles] = useState<SchematicFile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const list = await listSchematics(did, accessJwt)
        if (alive) setFiles(list)
      } catch (e: any) {
        if (alive) setError(e?.message || 'تعذّر تحميل المخططات')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [did, accessJwt])

  if (loading) {
    return (
      <View style={[styles.center, {backgroundColor: c.bg}]}>
        <ActivityIndicator color={PX.accent} />
      </View>
    )
  }

  if (error) {
    return (
      <View style={[styles.center, {backgroundColor: c.bg}]}>
        <Text style={[styles.errText, {color: PX.danger}]}>{error}</Text>
      </View>
    )
  }

  return (
    <FlatList
      style={{backgroundColor: c.bg}}
      contentContainerStyle={styles.content}
      data={files}
      keyExtractor={item => item.id}
      ListEmptyComponent={
        <Text style={[styles.empty, {color: c.dim}]}>لا توجد مخططات بعد.</Text>
      }
      renderItem={({item}) => (
        <View style={[styles.item, {backgroundColor: c.surface, borderColor: c.surface2}]}>
          <View style={[styles.badge, {backgroundColor: PX.accent}]}>
            <Text style={styles.badgeText}>PDF</Text>
          </View>
          <View style={{flex: 1}}>
            <Text style={[styles.itemTitle, {color: c.text}]} numberOfLines={1}>
              {item.id.split('/').pop() || item.id}
            </Text>
            {typeof item.size === 'number' ? (
              <Text style={[styles.itemSub, {color: c.dim}]}>
                {Math.max(1, Math.round(item.size / 1024))} كيلوبايت
              </Text>
            ) : null}
          </View>
          <Pressable
            style={({pressed}) => [
              styles.openBtn,
              {borderColor: PX.accent, opacity: pressed ? 0.7 : 1},
            ]}>
            <Text style={[styles.openText, {color: PX.accent}]}>فتح</Text>
          </Pressable>
        </View>
      )}
    />
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 10},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  errText: {fontSize: 14, textAlign: 'center'},
  empty: {textAlign: 'center', marginTop: 40, fontSize: 13.5},
  item: {flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: PX.r.md, borderWidth: 1, padding: 14},
  badge: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4},
  badgeText: {color: '#fff', fontSize: 10, fontWeight: '800'},
  itemTitle: {fontSize: 14.5, fontWeight: '700'},
  itemSub: {fontSize: 12, marginTop: 2},
  openBtn: {borderWidth: 1.4, borderRadius: PX.r.sm, paddingHorizontal: 12, paddingVertical: 7},
  openText: {fontSize: 12.5, fontWeight: '800'},
})
