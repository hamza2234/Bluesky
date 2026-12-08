import {useCallback, useEffect, useState} from 'react'
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native'

import {getFileToken, listSchematics, type SchematicFile} from '#/features/phonex/api'
import {PX, palette} from '#/features/phonex/theme'

export function SchematicsScreen({did, accessJwt}: {did: string; accessJwt: string}) {
  const c = palette(useColorScheme())
  const [files, setFiles] = useState<SchematicFile[]>([])
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const load = useCallback(
    async (q: string) => {
      setLoading(true)
      setError(null)
      try {
        const d = await listSchematics(did, accessJwt, q)
        setFiles(d.files)
        setTotal(d.total)
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'تعذّر تحميل المخططات')
      } finally {
        setLoading(false)
      }
    },
    [did, accessJwt],
  )

  useEffect(() => {
    load('')
  }, [load])

  const open = useCallback(
    async (key: string) => {
      setNote(null)
      try {
        const t = await getFileToken(did, accessJwt, key)
        await Linking.openURL(t.url)
      } catch (e: unknown) {
        setNote(e instanceof Error ? e.message : 'تعذّر فتح الملف')
      }
    },
    [did, accessJwt],
  )

  const header = (
    <View style={styles.header}>
      <View style={[styles.searchRow, {backgroundColor: c.surface, borderColor: c.surface2}]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => load(query)}
          placeholder="ابحث: iphone 11، redmi note 8، samsung s21"
          placeholderTextColor={c.dim}
          style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
          returnKeyType="search"
        />
        <Pressable
          onPress={() => load(query)}
          style={({pressed}) => [
            styles.btn,
            {backgroundColor: PX.accent, opacity: pressed ? 0.85 : 1},
          ]}>
          <Text style={styles.btnText}>بحث</Text>
        </Pressable>
      </View>
      <Text style={[styles.total, {color: c.dim}]}>
        المخططات: {total} ملف (فهرس R2 الأصلي)
      </Text>
      {note ? <Text style={[styles.note, {color: PX.accent}]}>{note}</Text> : null}
    </View>
  )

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
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Text style={[styles.empty, {color: c.dim}]}>لا توجد مخططات مطابقة.</Text>
      }
      renderItem={({item}) => {
        const parts = item.id.split('/')
        const name = parts.pop() || item.id
        const group = parts.slice(0, 2).join(' / ')
        return (
          <Pressable
            onPress={() => open(item.id)}
            style={({pressed}) => [
              styles.item,
              {backgroundColor: c.surface, borderColor: c.surface2, opacity: pressed ? 0.8 : 1},
            ]}>
            <View style={[styles.badge, {backgroundColor: PX.accent}]}>
              <Text style={styles.badgeText}>PDF</Text>
            </View>
            <View style={{flex: 1}}>
              <Text style={[styles.itemTitle, {color: c.text}]} numberOfLines={2}>
                {name}
              </Text>
              <Text style={[styles.itemSub, {color: c.dim}]} numberOfLines={1}>
                {group} • {Math.max(1, Math.round((item.size || 0) / 1024))} KB
              </Text>
            </View>
            <View style={[styles.openBtn, {borderColor: PX.accent}]}>
              <Text style={[styles.openText, {color: PX.accent}]}>فتح</Text>
            </View>
          </Pressable>
        )
      }}
    />
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 10, paddingBottom: 40},
  header: {gap: 8, marginBottom: 6},
  searchRow: {flexDirection: 'row', gap: 10, borderRadius: PX.r.lg, borderWidth: 1, padding: 10},
  input: {flex: 1, borderRadius: PX.r.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13.5},
  btn: {borderRadius: PX.r.md, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center'},
  btnText: {color: '#fff', fontWeight: '800', fontSize: 13.5},
  total: {fontSize: 12.5, marginTop: 2},
  note: {fontSize: 12.5, marginTop: 2},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  errText: {fontSize: 14, textAlign: 'center'},
  empty: {textAlign: 'center', marginTop: 40, fontSize: 13.5},
  item: {flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: PX.r.md, borderWidth: 1, padding: 14},
  badge: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4},
  badgeText: {color: '#fff', fontSize: 10, fontWeight: '800'},
  itemTitle: {fontSize: 14, fontWeight: '700'},
  itemSub: {fontSize: 11.5, marginTop: 3},
  openBtn: {borderWidth: 1.4, borderRadius: PX.r.sm, paddingHorizontal: 12, paddingVertical: 7},
  openText: {fontSize: 12.5, fontWeight: '800'},
})
