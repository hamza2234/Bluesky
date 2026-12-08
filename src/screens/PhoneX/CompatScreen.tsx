import {useCallback, useEffect, useState} from 'react'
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

import {
  listBrands,
  searchCompat,
  type Brand,
  type CompatResult,
} from '#/features/phonex/api'
import {PX, palette} from '#/features/phonex/theme'

const TYPES = [
  {key: '', label: 'الكل'},
  {key: 'SCREEN', label: 'شاشة'},
  {key: 'BATTERY', label: 'بطارية'},
  {key: 'GLASS', label: 'زجاج'},
  {key: 'INCASSABLE', label: 'Incassable'},
]

const TYPE_LABEL: Record<string, string> = {
  SCREEN: 'شاشة',
  BATTERY: 'بطارية',
  GLASS: 'زجاج',
  INCASSABLE: 'Incassable',
}

function typeLabel(t: string): string {
  return TYPE_LABEL[String(t || '').toUpperCase()] || String(t || '')
}

export function CompatScreen({did, accessJwt}: {did: string; accessJwt: string}) {
  const c = palette(useColorScheme())
  const [brands, setBrands] = useState<Brand[]>([])
  const [brandId, setBrandId] = useState('')
  const [type, setType] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CompatResult[]>([])
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listBrands(did, accessJwt)
      .then(b => {
        if (alive) setBrands(b)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [did, accessJwt])

  const run = useCallback(
    async (q: string, b: string, t: string) => {
      setBusy(true)
      setMessage(null)
      try {
        const d = await searchCompat(did, accessJwt, q, b, t)
        setResults(d.results)
        setTotal(d.total)
        if (d.results.length === 0) {
          setMessage('لا نتائج — جرّب موديلًا آخر أو شركة أخرى')
        }
      } catch (e: unknown) {
        setMessage(e instanceof Error ? e.message : 'تعذّر البحث')
      } finally {
        setBusy(false)
      }
    },
    [did, accessJwt],
  )

  useEffect(() => {
    run('', brandId, type)
  }, [brandId, type, run])

  return (
    <ScrollView
      style={{backgroundColor: c.bg}}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <View style={[styles.card, {backgroundColor: c.surface, borderColor: c.surface2}]}>
        <Text style={[styles.cardTitle, {color: c.text}]}>بحث التوافقات</Text>
        <Text style={[styles.cardHint, {color: c.dim}]}>
          اكتب الموديل (مثل: redmi 9a، galaxy s21، note 8) أو اختر شركة ونوع القطعة.
        </Text>
        <View style={styles.row}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => run(query, brandId, type)}
            placeholder="اسم الموديل أو القطعة"
            placeholderTextColor={c.dim}
            style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
            returnKeyType="search"
          />
          <Pressable
            onPress={() => run(query, brandId, type)}
            disabled={busy}
            style={({pressed}) => [
              styles.btn,
              {backgroundColor: PX.accent, opacity: busy ? 0.6 : pressed ? 0.85 : 1},
            ]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>بحث</Text>}
          </Pressable>
        </View>
      </View>

      <Text style={[styles.section, {color: c.text}]}>الشركات ({brands.length})</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        <Chip c={c} label="الكل" active={!brandId} onPress={() => setBrandId('')} />
        {brands.map(b => (
          <Chip
            key={b.id}
            c={c}
            label={`${b.label} (${b.records})`}
            active={brandId === b.id}
            onPress={() => setBrandId(b.id)}
          />
        ))}
      </ScrollView>

      <Text style={[styles.section, {color: c.text}]}>نوع القطعة</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        {TYPES.map(t => (
          <Chip
            key={t.key || 'all'}
            c={c}
            label={t.label}
            active={type === t.key}
            onPress={() => setType(t.key)}
          />
        ))}
      </ScrollView>

      <Text style={[styles.count, {color: c.dim}]}>النتائج: {total}</Text>
      {message ? <Text style={[styles.message, {color: c.dim}]}>{message}</Text> : null}

      {results.map(r => (
        <View
          key={r.id}
          style={[styles.item, {backgroundColor: c.surface, borderColor: c.surface2}]}>
          <View style={[styles.dot, {backgroundColor: PX.gold}]} />
          <View style={{flex: 1}}>
            <Text style={[styles.itemTitle, {color: c.text}]}>
              {r.brand} • {typeLabel(r.type)}
            </Text>
            <Text style={[styles.itemSub, {color: c.dim}]} numberOfLines={3}>
              {r.models.join(' · ')}
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  )
}

function Chip({
  c,
  label,
  active,
  onPress,
}: {
  c: ReturnType<typeof palette>
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? PX.accent : c.surface2,
          borderColor: active ? PX.accent : c.surface2,
        },
      ]}>
      <Text style={[styles.chipText, {color: active ? '#fff' : c.text}]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 10, paddingBottom: 40},
  card: {borderRadius: PX.r.lg, borderWidth: 1, padding: 16},
  cardTitle: {fontSize: 16, fontWeight: '800'},
  cardHint: {fontSize: 12.5, marginTop: 4, lineHeight: 19},
  row: {flexDirection: 'row', gap: 10, marginTop: 12},
  input: {flex: 1, borderRadius: PX.r.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14},
  btn: {borderRadius: PX.r.md, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center'},
  btnText: {color: '#fff', fontWeight: '800', fontSize: 14},
  section: {fontSize: 14, fontWeight: '800', marginTop: 6},
  chips: {gap: 8, paddingVertical: 2},
  chip: {borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8},
  chipText: {fontSize: 12.5, fontWeight: '700'},
  count: {fontSize: 12.5, marginTop: 4},
  message: {fontSize: 13, textAlign: 'center', marginTop: 4},
  item: {flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: PX.r.md, borderWidth: 1, padding: 14},
  dot: {width: 10, height: 10, borderRadius: 5, marginTop: 5},
  itemTitle: {fontSize: 14.5, fontWeight: '700'},
  itemSub: {fontSize: 12.5, marginTop: 3, lineHeight: 18},
})
