import {useCallback, useEffect, useRef, useState} from 'react'
import {
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {Image} from 'expo-image'
import {LinearGradient} from 'expo-linear-gradient'
import AsyncStorage from '@react-native-async-storage/async-storage'

import {useTheme} from '#/alf'
import {type Announcement, BASE, getPublicAnnouncements} from './api'
import {palette, PX} from './theme'

const CACHE_KEY = 'phonex_ads_cache_v1'
const ROTATE_MS = 6000

let memAds: Announcement[] = []
let loadedAt = 0
const MEM_TTL = 60_000

/** يُستدعى من السحب للتحديث: يتجاوز الكاش القصير ويجلب أحدث الإعلانات. */
export async function refreshAnnouncements(): Promise<Announcement[]> {
  try {
    const ads = await getPublicAnnouncements()
    memAds = ads
    loadedAt = Date.now()
    void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(ads)).catch(() => {})
    return ads
  } catch {
    return memAds
  }
}

async function readCached(): Promise<Announcement[]> {
  if (memAds.length && Date.now() - loadedAt < MEM_TTL) return memAds
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY)
    if (!raw) return memAds
    const parsed = JSON.parse(raw) as Announcement[]
    if (Array.isArray(parsed)) {
      memAds = parsed.filter(a => a && a.title)
      return memAds
    }
  } catch {}
  return memAds
}

function absolute(url: string): string {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) return url
  return BASE + url
}

/**
 * لوحة إعلانات المالك — مطابقة لتصميم فون إكس الأصلي:
 * بانر بنسبة 16:9، صورة كاملة بلا قصّ فوق تدرّج الهوية، طبقة قراءة داكنة،
 * عنوان ووصف، شريحة «فتح»، ونقاط تنقّل تُدوَّر تلقائياً.
 */
export function AnnouncementsBanner({compact}: {compact?: boolean}) {
  const {width} = useWindowDimensions()
  const scheme = useTheme().name
  const c = palette(scheme)
  const [ads, setAds] = useState<Announcement[]>(memAds)
  const [index, setIndex] = useState(0)
  const listRef = useRef<FlatList<Announcement>>(null)
  const indexRef = useRef(0)

  useEffect(() => {
    let alive = true
    void readCached().then(cached => {
      if (alive && cached.length) setAds(cached)
    })
    void refreshAnnouncements().then(next => {
      if (alive) setAds(next)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    indexRef.current = index
  }, [index])

  useEffect(() => {
    if (ads.length < 2) return
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % ads.length
      listRef.current?.scrollToIndex({index: next, animated: true})
      setIndex(next)
    }, ROTATE_MS)
    return () => clearInterval(timer)
  }, [ads.length])

  const cardW = Math.max(0, width - 24)
  const height = compact ? Math.round(cardW * 0.42) : Math.round(cardW * 0.5625)

  const openLink = useCallback((url: string) => {
    const target = absolute(url)
    if (!/^https:\/\//i.test(target)) return
    void Linking.openURL(target).catch(() => {})
  }, [])

  if (!ads.length) return null

  return (
    <View style={styles.wrap}>
      <FlatList
        ref={listRef}
        data={ads}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={a => a.id || a.title}
        getItemLayout={(_, i) => ({length: width, offset: width * i, index: i})}
        onMomentumScrollEnd={e => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width)
          setIndex(next)
        }}
        renderItem={({item}) => (
          <View style={{width, paddingTop: 12, paddingHorizontal: 12}}>
            <Pressable
              accessibilityRole={item.linkUrl ? 'link' : 'image'}
              accessibilityLabel={item.title}
              accessibilityHint={item.linkUrl ? 'يفتح رابط الإعلان' : undefined}
              onPress={item.linkUrl ? () => openLink(item.linkUrl) : undefined}
              style={[styles.card, {height, borderColor: c.surface2}]}>
              <LinearGradient
                colors={[PX.accent, PX.accent2]}
                start={{x: 1, y: 0}}
                end={{x: 0, y: 1}}
                style={StyleSheet.absoluteFill}
              />
              {item.imageUrl ? (
                <Image
                  source={{uri: absolute(item.imageUrl)}}
                  style={styles.image}
                  contentFit="contain"
                  transition={180}
                  cachePolicy="memory-disk"
                  accessibilityIgnoresInvertColors
                />
              ) : null}
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.40)', 'rgba(0,0,0,0.86)']}
                locations={[0.3, 0.68, 1]}
                style={StyleSheet.absoluteFill}
              />
              {item.linkUrl ? (
                <View style={styles.chip}>
                  <Text style={styles.chipIcon}>↗</Text>
                  <Text style={styles.chipText}>فتح</Text>
                </View>
              ) : null}
              <View style={styles.textWrap}>
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.subtitle ? (
                  <Text style={styles.subtitle} numberOfLines={2}>
                    {item.subtitle}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </View>
        )}
      />
      {ads.length > 1 ? (
        <View style={styles.dots}>
          {ads.map((ad, i) => (
            <View
              key={ad.id || String(i)}
              style={[
                styles.dot,
                i === index
                  ? {width: 18, backgroundColor: PX.accent}
                  : {backgroundColor: c.dim + '59'},
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {paddingBottom: 2},
  card: {
    borderRadius: PX.r.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  image: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    bottom: 6,
  },
  chip: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  chipIcon: {color: '#fff', fontSize: 12, fontWeight: '800'},
  chipText: {color: '#fff', fontSize: 11, fontWeight: '700'},
  textWrap: {paddingHorizontal: 16, paddingBottom: 14, gap: 4},
  title: {
    color: '#fff',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.54)',
    textShadowRadius: 10,
  },
  subtitle: {
    color: '#fff',
    fontSize: 12.5,
    lineHeight: 17,
    textShadowColor: 'rgba(0,0,0,0.54)',
    textShadowRadius: 8,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
  },
  dot: {width: 6, height: 6, borderRadius: 4},
})
