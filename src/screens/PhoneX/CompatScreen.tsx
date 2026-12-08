import {useState} from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native'

import {searchCompat, type CompatResult} from '#/features/phonex/api'
import {PX, palette} from '#/features/phonex/theme'

export function CompatScreen({did, accessJwt}: {did: string; accessJwt: string}) {
  const c = palette(useColorScheme())
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<CompatResult[]>([])
  const [message, setMessage] = useState<string | null>(null)

  async function run() {
    const q = query.trim()
    if (!q || busy) return
    setBusy(true)
    setMessage(null)
    try {
      const found = await searchCompat(did, accessJwt, q)
      setResults(found)
      if (found.length === 0) setMessage('لا نتائج مطابقة — جرّب كلمة أخرى')
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'تعذّر البحث')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView
      style={{backgroundColor: c.bg}}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <View style={[styles.card, {backgroundColor: c.surface, borderColor: c.surface2}]}>
        <Text style={[styles.cardTitle, {color: c.text}]}>بحث التوافقات</Text>
        <Text style={[styles.cardHint, {color: c.dim}]}>
          اكتب اسم الهاتف أو القطعة للبحث في قاعدة التوافقات.
        </Text>
        <View style={styles.row}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={run}
            placeholder="مثال: شاشة آيفون 13"
            placeholderTextColor={c.dim}
            style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
            returnKeyType="search"
          />
          <Pressable
            onPress={run}
            disabled={busy}
            style={({pressed}) => [
              styles.btn,
              {backgroundColor: PX.accent, opacity: busy ? 0.6 : pressed ? 0.85 : 1},
            ]}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>بحث</Text>
            )}
          </Pressable>
        </View>
      </View>

      {message ? (
        <Text style={[styles.message, {color: c.dim}]}>{message}</Text>
      ) : null}

      {results.map((r, i) => (
        <View
          key={r.id || String(i)}
          style={[styles.item, {backgroundColor: c.surface, borderColor: c.surface2}]}>
          <View style={[styles.dot, {backgroundColor: PX.gold}]} />
          <View style={{flex: 1}}>
            <Text style={[styles.itemTitle, {color: c.text}]}>
              {r.title || 'نتيجة'}
            </Text>
            {r.subtitle ? (
              <Text style={[styles.itemSub, {color: c.dim}]}>{r.subtitle}</Text>
            ) : null}
          </View>
        </View>
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 12},
  card: {borderRadius: PX.r.lg, borderWidth: 1, padding: 16},
  cardTitle: {fontSize: 16, fontWeight: '800'},
  cardHint: {fontSize: 12.5, marginTop: 4},
  row: {flexDirection: 'row', gap: 10, marginTop: 12},
  input: {flex: 1, borderRadius: PX.r.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14},
  btn: {borderRadius: PX.r.md, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center'},
  btnText: {color: '#fff', fontWeight: '800', fontSize: 14},
  message: {fontSize: 13, textAlign: 'center', marginTop: 4},
  item: {flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: PX.r.md, borderWidth: 1, padding: 14},
  dot: {width: 10, height: 10, borderRadius: 5},
  itemTitle: {fontSize: 14.5, fontWeight: '700'},
  itemSub: {fontSize: 12, marginTop: 2},
})
