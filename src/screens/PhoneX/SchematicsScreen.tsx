import {useCallback, useEffect, useMemo, useState} from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native'

import {
  getFileToken,
  listSchemBrands,
  listSchematics,
  type SchemBrand,
  type SchematicFile,
} from '#/features/phonex/api'
import {BrandLogo} from '#/features/phonex/BrandLogo'
import {SchematicViewer} from '#/features/phonex/SchematicViewer'
import {PX, palette} from '#/features/phonex/theme'

const NAMES: Record<string, string> = {
  APPLE: 'Apple',
  XIAOMI: 'Xiaomi',
  SAMSUNG: 'Samsung',
  HUAWEI: 'Huawei',
  OPPO: 'Oppo',
  VIVO: 'Vivo',
  REALME: 'Realme',
  INFINIX: 'Infinix',
  TECNO: 'Tecno',
  NOKIA: 'Nokia',
  ONEPLUS: 'OnePlus',
  LENOVO: 'Lenovo',
  ITEL: 'Itel',
  CLEAN: 'Clean',
}

function prettyBrand(key: string): string {
  return NAMES[key.toUpperCase()] || key
}

/**
 * شاشة المخططات — مطابقة لتصميم فون إكس:
 * شبكة شركات بأيقوناتها، وبالنقر على شركة تظهر ملفاتها مباشرة.
 */
export function SchematicsScreen({
  did,
  accessJwt,
  handle,
}: {
  did: string
  accessJwt: string
  handle?: string
}) {
  const scheme = useColorScheme()
  const c = palette(scheme)
  const {width} = useWindowDimensions()
  const cardW = (width - 28 - 24) / 3

  const [brands, setBrands] = useState<SchemBrand[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selected, setSelected] = useState<SchemBrand | null>(null)
  const [files, setFiles] = useState<SchematicFile[]>([])
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [viewerUrl, setViewerUrl] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)

  const loadBrands = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setBrands(await listSchemBrands(did, accessJwt))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'تعذّر تحميل الشركات')
    } finally {
      setLoading(false)
    }
  }, [did, accessJwt])

  useEffect(() => {
    loadBrands()
  }, [loadBrands])

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase()
    if (!f) return brands
    return brands.filter(b => prettyBrand(b.key).toLowerCase().includes(f))
  }, [brands, filter])

  const openBrand = async (b: SchemBrand) => {
    setSelected(b)
    setFiles([])
    setTotal(0)
    setQuery('')
    setNote(null)
    setBusy(true)
    try {
      const r = await listSchematics(did, accessJwt, '', b.key)
      setFiles(r.files)
      setTotal(r.total)
    } catch (e: unknown) {
      setNote(e instanceof Error ? e.message : 'تعذّر التحميل')
    } finally {
      setBusy(false)
    }
  }

  const search = async (q: string) => {
    if (!selected) return
    setBusy(true)
    setNote(null)
    try {
      const r = await listSchematics(did, accessJwt, q.trim(), selected.key)
      setFiles(r.files)
      setTotal(r.total)
    } catch (e: unknown) {
      setNote(e instanceof Error ? e.message : 'تعذّر البحث')
    } finally {
      setBusy(false)
    }
  }

  const openFile = async (key: string) => {
    setNote(null)
    setOpening(true)
    try {
      const t = await getFileToken(did, accessJwt, key)
      setViewerUrl(t.url)
    } catch (e: unknown) {
      setNote(e instanceof Error ? e.message : 'تعذّر فتح الملف')
    } finally {
      setOpening(false)
    }
  }

  if (selected) {
    return (
      <View style={[styles.root, {backgroundColor: c.bg}]}>
        <View style={styles.detailHeader}>
          <Pressable onPress={() => setSelected(null)}>
            <Text style={[styles.backText, {color: PX.accent}]}>‹ رجوع</Text>
          </Pressable>
          <View style={styles.detailTitleRow}>
            <BrandLogo name={selected.key} size={34} />
            <View>
              <Text style={[styles.detailTitle, {color: c.text}]}>
                {prettyBrand(selected.key)}
              </Text>
              <Text style={[styles.detailSub, {color: c.dim}]}>{total} ملف</Text>
            </View>
          </View>
        </View>

        <View style={[styles.searchRow, {backgroundColor: c.surface, borderColor: c.surface2}]}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => search(query)}
            placeholder={`ابحث داخل ${prettyBrand(selected.key)}…`}
            placeholderTextColor={c.dim}
            style={[styles.searchInput, {color: c.text}]}
          />
          <Pressable
            onPress={() => search(query)}
            style={[styles.searchBtn, {backgroundColor: PX.accent}]}>
            <Text style={styles.searchBtnText}>بحث</Text>
          </Pressable>
        </View>

        {busy ? (
          <View style={styles.center}>
            <ActivityIndicator color={PX.accent} />
          </View>
        ) : (
          <FlatList
            data={files}
            keyExtractor={f => f.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={[styles.empty, {color: c.dim}]}>لا توجد ملفات.</Text>
            }
            renderItem={({item}) => {
              const parts = item.id.split('/')
              const name = parts.pop() || item.id
              const group = parts.slice(1).join(' / ')
              return (
                <Pressable
                  onPress={() => openFile(item.id)}
                  style={[
                    styles.fileCard,
                    {backgroundColor: c.surface, borderColor: c.surface2},
                  ]}>
                  <View style={[styles.badge, {backgroundColor: PX.accent}]}>
                    <Text style={styles.badgeText}>PDF</Text>
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={[styles.fileName, {color: c.text}]} numberOfLines={2}>
                      {name}
                    </Text>
                    <Text style={[styles.fileSub, {color: c.dim}]} numberOfLines={1}>
                      {group}
                    </Text>
                  </View>
                  <View style={[styles.openBtn, {borderColor: PX.accent}]}>
                    <Text style={{color: PX.accent, fontWeight: '800', fontSize: 12.5}}>
                      فتح
                    </Text>
                  </View>
                </Pressable>
              )
            }}
          />
        )}
        {note ? <Text style={[styles.note, {color: PX.danger}]}>{note}</Text> : null}
        {opening ? (
          <View style={styles.opening}>
            <ActivityIndicator color={PX.accent} />
            <Text style={[styles.openingText, {color: c.dim}]}>
              جارٍ فتح المخطط…
            </Text>
          </View>
        ) : null}
        <SchematicViewer
          visible={!!viewerUrl}
          url={viewerUrl ?? ''}
          watermark={handle || did}
          onClose={() => setViewerUrl(null)}
        />
      </View>
    )
  }

  return (
    <View style={[styles.root, {backgroundColor: c.bg}]}>
      <View style={[styles.searchRow, {backgroundColor: c.surface, borderColor: c.surface2}]}>
        <TextInput
          value={filter}
          onChangeText={setFilter}
          placeholder="ابحث عن شركة…"
          placeholderTextColor={c.dim}
          style={[styles.searchInput, {color: c.text}]}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={PX.accent} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={[styles.stateText, {color: PX.danger}]}>{error}</Text>
          <Pressable onPress={loadBrands} style={[styles.retry, {borderColor: PX.accent}]}>
            <Text style={{color: PX.accent, fontWeight: '800'}}>إعادة المحاولة</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={b => b.key}
          numColumns={3}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={{gap: 12}}
          renderItem={({item}) => (
            <Pressable
              onPress={() => openBrand(item)}
              style={({pressed}) => [
                styles.brandCard,
                {
                  width: cardW,
                  backgroundColor: c.surface,
                  borderColor: c.surface2,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}>
              <View
                style={[
                  styles.logoWrap,
                  {
                    backgroundColor: scheme === 'light' ? '#fff' : 'rgba(255,255,255,0.06)',
                    borderColor: c.dim + '22',
                  },
                ]}>
                <BrandLogo name={item.key} size={46} />
              </View>
              <Text style={[styles.brandName, {color: c.text}]} numberOfLines={1}>
                {prettyBrand(item.key)}
              </Text>
              <Text style={[styles.brandMembers, {color: c.dim}]} numberOfLines={1}>
                {item.n} ملف
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1},
  searchRow: {
    marginHorizontal: 14,
    marginTop: 10,
    borderRadius: PX.r.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {flex: 1, paddingVertical: 12, fontSize: 14},
  searchBtn: {borderRadius: PX.r.sm, paddingHorizontal: 16, paddingVertical: 9},
  searchBtnText: {color: '#fff', fontWeight: '800', fontSize: 12.5},
  grid: {padding: 14, paddingBottom: 30, gap: 12},
  brandCard: {borderRadius: PX.r.lg, borderWidth: 1, padding: 10, alignItems: 'center'},
  logoWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  brandName: {fontSize: 12.5, fontWeight: '800', marginTop: 8},
  brandMembers: {fontSize: 9.5, fontWeight: '600', marginTop: 3},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  stateText: {fontSize: 14, textAlign: 'center'},
  retry: {
    marginTop: 14,
    borderWidth: 1.4,
    borderRadius: PX.r.sm,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  detailHeader: {paddingHorizontal: 14, paddingTop: 10, gap: 8},
  backText: {fontSize: 14, fontWeight: '800'},
  detailTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  detailTitle: {fontSize: 18, fontWeight: '900'},
  detailSub: {fontSize: 12, marginTop: 2},
  list: {padding: 14, gap: 10, paddingBottom: 30},
  empty: {textAlign: 'center', marginTop: 40, fontSize: 13.5},
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: PX.r.md,
    borderWidth: 1,
    padding: 14,
  },
  badge: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4},
  badgeText: {color: '#fff', fontSize: 10, fontWeight: '800'},
  fileName: {fontSize: 14, fontWeight: '700'},
  fileSub: {fontSize: 11.5, marginTop: 3},
  openBtn: {borderWidth: 1.4, borderRadius: PX.r.sm, paddingHorizontal: 12, paddingVertical: 7},
  note: {textAlign: 'center', padding: 10, fontSize: 13},
  opening: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#00000055',
  },
  openingText: {fontSize: 13, fontWeight: '700'},
})
