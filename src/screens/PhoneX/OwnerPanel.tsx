import {useTheme} from '#/alf'
import {useCallback, useEffect, useState} from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import {
  ApiError,
  claimOwner,
  getOwnerStats,
  grantHandle,
  ownerLookup,
  revokeHandle,
  type OwnerLookup,
  type OwnerStats,
} from '#/features/phonex/api'
import {PX, palette} from '#/features/phonex/theme'

function formatDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`
}

export function OwnerPanel({
  did,
  accessJwt,
  isOwner,
  onClaimed,
}: {
  did: string
  accessJwt: string
  isOwner: boolean
  onClaimed: () => void
}) {
  const c = palette(useTheme().name)
  const [ownerKey, setOwnerKey] = useState('')
  const [stats, setStats] = useState<OwnerStats | null>(null)
  const [handle, setHandle] = useState('')
  const [days, setDays] = useState('30')
  const [found, setFound] = useState<OwnerLookup | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const loadStats = useCallback(async () => {
    try {
      setStats(await getOwnerStats(did, accessJwt))
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 403) setStats(null)
      else setMsg(e instanceof Error ? e.message : 'تعذّر تحميل الإحصائيات')
    }
  }, [did, accessJwt])

  useEffect(() => {
    if (isOwner) loadStats()
  }, [isOwner, loadStats])

  const claim = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await claimOwner(did, accessJwt, ownerKey.trim())
      setOwnerKey('')
      setMsg('تم تفعيل لوحة المالك لهذا الحساب')
      onClaimed()
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'فشل التفعيل')
    } finally {
      setBusy(false)
    }
  }

  const search = async () => {
    const q = handle.trim().replace(/^@/, '').toLowerCase()
    if (!q) {
      setMsg('اكتب اسم المستخدم')
      return
    }
    setBusy(true)
    setMsg(null)
    setFound(null)
    try {
      const normalized = q.includes('.') ? q : `${q}.bsky.social`
      setFound(await ownerLookup(did, accessJwt, normalized))
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'تعذّر البحث')
    } finally {
      setBusy(false)
    }
  }

  const grant = async () => {
    if (!found) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await grantHandle(did, accessJwt, found.handle, Number(days) || 0)
      setFound({...found, exists: true, days_left: r.days_left, plan: 'manual'})
      setMsg(`تم منح ${found.handle} — المتبقي ${r.days_left} يوم`)
      loadStats()
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'فشل المنح')
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    if (!found) return
    setBusy(true)
    setMsg(null)
    try {
      await revokeHandle(did, accessJwt, found.handle)
      setFound({...found, exists: true, days_left: 0})
      setMsg(`تم إلغاء اشتراك ${found.handle}`)
      loadStats()
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'فشل الإلغاء')
    } finally {
      setBusy(false)
    }
  }

  if (!isOwner) {
    return (
      <ScrollView style={{backgroundColor: c.bg}} contentContainerStyle={styles.content}>
        <View style={[styles.card, {backgroundColor: c.surface, borderColor: c.surface2}]}>
          <Text style={[styles.title, {color: c.text}]}>لوحة المالك</Text>
          <Text style={[styles.hint, {color: c.dim}]}>
            أدخل مفتاح المالك مرة واحدة لتفعيل اللوحة لهذا الحساب.
          </Text>
          <TextInput
            value={ownerKey}
            onChangeText={setOwnerKey}
            placeholder="مفتاح المالك"
            placeholderTextColor={c.dim}
            secureTextEntry
            style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
          />
          <Pressable
            onPress={claim}
            disabled={busy}
            style={({pressed}) => [
              styles.btn,
              {backgroundColor: PX.accent, opacity: busy ? 0.6 : pressed ? 0.85 : 1},
            ]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>تفعيل</Text>}
          </Pressable>
          {msg ? <Text style={[styles.msg, {color: PX.accent}]}>{msg}</Text> : null}
        </View>
      </ScrollView>
    )
  }

  return (
    <ScrollView style={{backgroundColor: c.bg}} contentContainerStyle={styles.content}>
      <Text style={[styles.section, {color: c.text}]}>الإحصائيات</Text>
      <View style={styles.grid}>
        <Stat c={c} icon="📥" color={PX.accent} label="التثبيتات" value={stats?.installs} />
        <Stat c={c} icon="👥" color={PX.cyan} label="المستخدمون" value={stats?.users} />
        <Stat c={c} icon="✅" color={PX.ok} label="المشتركون النشطون" value={stats?.subscribers} />
        <Stat c={c} icon="⏳" color={PX.danger} label="المنتهية" value={stats?.expired} />
        <Stat c={c} icon="🎁" color={PX.gold} label="تجربة" value={stats?.trial} />
        <Stat
          c={c}
          icon="📅"
          color={PX.accent2}
          label="تثبيتات اليوم"
          value={stats?.today_installs}
        />
        <Stat c={c} icon="🔎" color={PX.cyan} label="توافقات اليوم" value={stats?.compat_today} />
        <Stat c={c} icon="🗂️" color={PX.gold} label="مخططات اليوم" value={stats?.schem_today} />
      </View>

      <Text style={[styles.section, {color: c.text}]}>المستخدمون: {stats?.users ?? 0}</Text>
      <View style={[styles.card, {backgroundColor: c.surface, borderColor: c.surface2}]}>
        <Text style={[styles.hint, {color: c.dim}]}>
          ابحث باليوزرنيم لمنح أيام (لا تُعرض قائمة المشتركين).
        </Text>
        <View style={styles.row}>
          <TextInput
            value={handle}
            onChangeText={setHandle}
            placeholder="user.bsky.social"
            placeholderTextColor={c.dim}
            autoCapitalize="none"
            style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
          />
          <Pressable
            onPress={search}
            disabled={busy}
            style={({pressed}) => [
              styles.smallBtn,
              {backgroundColor: PX.accent, opacity: pressed ? 0.85 : 1},
            ]}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>بحث</Text>
            )}
          </Pressable>
        </View>

        {found ? (
          <View style={[styles.found, {borderColor: c.surface2}]}>
            <Text style={[styles.foundTitle, {color: c.text}]}>{found.handle}</Text>
            <Text style={[styles.hint, {color: c.dim}]}>
              {found.exists
                ? `المتبقي: ${found.days_left} يوم`
                : 'غير مسجّل بعد — سيُضاف عند أول دخول'}
            </Text>
            {found.exists && found.expires_at > 0 ? (
              <Text style={[styles.hint, {color: c.dim}]}>
                ينتهي: {formatDate(found.expires_at)}
              </Text>
            ) : null}
            <View style={styles.row}>
              <TextInput
                value={days}
                onChangeText={setDays}
                keyboardType="number-pad"
                placeholder="أيام"
                placeholderTextColor={c.dim}
                style={[styles.daysInput, {backgroundColor: c.surface2, color: c.text}]}
              />
              <Pressable
                onPress={grant}
                disabled={busy}
                style={({pressed}) => [
                  styles.smallBtn,
                  {backgroundColor: PX.accent, opacity: pressed ? 0.85 : 1},
                ]}>
                <Text style={styles.btnText}>منح</Text>
              </Pressable>
              <Pressable
                onPress={revoke}
                disabled={busy}
                style={({pressed}) => [
                  styles.smallBtn,
                  {borderWidth: 1.4, borderColor: PX.danger, opacity: pressed ? 0.7 : 1},
                ]}>
                <Text style={[styles.btnText, {color: PX.danger}]}>إلغاء</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {msg ? <Text style={[styles.msg, {color: PX.accent}]}>{msg}</Text> : null}
      </View>
    </ScrollView>
  )
}

function Stat({
  c,
  icon,
  color,
  label,
  value,
}: {
  c: ReturnType<typeof palette>
  icon: string
  color: string
  label: string
  value?: number
}) {
  return (
    <View style={[styles.stat, {backgroundColor: c.surface, borderColor: c.surface2}]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: color}} />
        <Text style={{fontSize: 18}}>{icon}</Text>
      </View>
      <Text style={[styles.statValue, {color: c.text}]}>{value ?? 0}</Text>
      <Text style={[styles.statLabel, {color: c.dim}]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 10, paddingBottom: 40},
  card: {borderRadius: PX.r.lg, borderWidth: 1, padding: 16, gap: 10},
  title: {fontSize: 16, fontWeight: '800'},
  hint: {fontSize: 12.5, lineHeight: 19},
  section: {fontSize: 14, fontWeight: '800', marginTop: 6},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  stat: {width: '47%', borderRadius: PX.r.md, borderWidth: 1, padding: 14, gap: 4},
  statValue: {fontSize: 22, fontWeight: '900'},
  statLabel: {fontSize: 12, marginTop: 4},
  row: {flexDirection: 'row', gap: 10, alignItems: 'center'},
  input: {flex: 1, borderRadius: PX.r.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14},
  daysInput: {
    width: 80,
    borderRadius: PX.r.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
  },
  btn: {borderRadius: PX.r.md, paddingVertical: 12, alignItems: 'center'},
  smallBtn: {borderRadius: PX.r.md, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center'},
  btnText: {color: '#fff', fontWeight: '800', fontSize: 13.5},
  msg: {fontSize: 13, textAlign: 'center'},
  found: {borderTopWidth: 1, paddingTop: 10, gap: 8},
  foundTitle: {fontSize: 15, fontWeight: '800'},
})
