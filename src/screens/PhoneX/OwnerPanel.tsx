import {useCallback, useEffect, useState} from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import {useTheme} from '#/alf'
import {
  banUser,
  blockScreens,
  claimOwner,
  getOwnerSettings,
  getOwnerStats,
  grantHandle,
  ownerAttacks,
  type OwnerBan,
  type OwnerEvent,
  type OwnerLookup,
  ownerLookup,
  ownerRecent,
  type OwnerSettings,
  type OwnerStats,
  type OwnerUser,
  revokeHandle,
  saveOwnerSettings,
  unbanUser,
} from '#/features/phonex/api'
import {palette, PX} from '#/features/phonex/theme'

const TABS = ['نظرة عامة', 'الحسابات', 'الأحداث', 'الهجمات'] as const
type Tab = (typeof TABS)[number]

const KIND_LABEL: Record<string, string> = {
  grant: 'منح اشتراك',
  revoke: 'إلغاء اشتراك',
  ban: 'حظر',
  unban: 'فك حظر',
  'device-bind': 'ربط جهاز',
  'device-mismatch': 'جهاز مختلف',
  'device-reset': 'إعادة ضبط الجهاز',
  tamper: 'تلاعب',
  settings: 'تغيير إعدادات',
  'screens-block': 'حظر الشاشتين',
  'screens-unblock': 'فك حظر الشاشتين',
}

function formatDate(ms: number): string {
  if (!ms) return '—'
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`
}

function ago(ms: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (s < 60) return 'الآن'
  const m = Math.floor(s / 60)
  if (m < 60) return `قبل ${m} د`
  const h = Math.floor(m / 60)
  if (h < 24) return `قبل ${h} س`
  const d = Math.floor(h / 24)
  if (d < 30) return `قبل ${d} يوم`
  return formatDate(ms)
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
  const [tab, setTab] = useState<Tab>('نظرة عامة')
  const [stats, setStats] = useState<OwnerStats | null>(null)
  const [settings, setSettings] = useState<OwnerSettings | null>(null)
  const [supportInput, setSupportInput] = useState('')
  const [users, setUsers] = useState<OwnerUser[]>([])
  const [events, setEvents] = useState<OwnerEvent[]>([])
  const [bans, setBans] = useState<OwnerBan[]>([])
  const [attackEvents, setAttackEvents] = useState<OwnerEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  // إجراء بطاقة مستخدم واحد: يعطّل أزرارها وحدها ويعرض نتيجته داخلها.
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<{
    key: string
    ok: boolean
    text: string
  } | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<OwnerLookup | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [days, setDays] = useState('30')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setMsg(null)
    try {
      const [s, st, rec, atk] = await Promise.all([
        getOwnerStats(did, accessJwt, ownerKey || undefined),
        getOwnerSettings(did, accessJwt, ownerKey || undefined),
        ownerRecent(did, accessJwt, 10, ownerKey || undefined),
        ownerAttacks(did, accessJwt, 20, ownerKey || undefined),
      ])
      setStats(s)
      setSettings(st)
      setSupportInput(st.supportUrl || '')
      setUsers(rec.users || [])
      setEvents(rec.events || [])
      setAttackEvents(atk.events || [])
      setBans(atk.bans || [])
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'تعذّر تحميل اللوحة')
    } finally {
      setLoading(false)
    }
  }, [did, accessJwt, ownerKey])

  useEffect(() => {
    if (isOwner) void loadAll()
  }, [isOwner, loadAll])

  const claim = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await claimOwner(did, accessJwt, ownerKey.trim())
      onClaimed()
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'تعذّر التفعيل')
    } finally {
      setBusy(false)
    }
  }

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
      setMsg(ok)
      await loadAll()
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'تعذّر التنفيذ')
    } finally {
      setBusy(false)
    }
  }

  /**
   * كل زر داخل بطاقة مستخدم يبلّغ عن نفسه: دوران أثناء التنفيذ، ثم رسالة
   * نجاح أو خطأ داخل البطاقة نفسها، فيعرف المالك أن الضغط عمل فعلًا.
   */
  const actCard = async (key: string, fn: () => Promise<string>) => {
    setBusyKey(key)
    setNotice(null)
    setMsg(null)
    try {
      const text = await fn()
      setNotice({key, ok: true, text})
      await loadAll()
    } catch (e: unknown) {
      setNotice({
        key,
        ok: false,
        text: e instanceof Error ? e.message : 'تعذّر التنفيذ',
      })
    } finally {
      setBusyKey(null)
    }
  }

  const lookup = async () => {
    const q = query.trim()
    if (!q) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await ownerLookup(did, accessJwt, q, ownerKey || undefined)
      setFound(r)
      setSelected(r.did)
    } catch (e: unknown) {
      setFound(null)
      setMsg(e instanceof Error ? e.message : 'لا يوجد حساب')
    } finally {
      setBusy(false)
    }
  }

  if (!isOwner) {
    return (
      <ScrollView
        style={{backgroundColor: c.bg}}
        contentContainerStyle={styles.content}>
        <View
          style={[
            styles.card,
            {backgroundColor: c.surface, borderColor: c.surface2},
          ]}>
          <Text style={[styles.title, {color: c.text}]}>
            تفعيل صلاحية المالك
          </Text>
          <Text style={[styles.hint, {color: c.dim}]}>
            أدخل مفتاح المالك لمرة واحدة لربط هذا الحساب بالمالك.
          </Text>
          <TextInput
            accessibilityLabel="مفتاح المالك"
            accessibilityHint="مفتاح سري يُدخل مرة واحدة لتفعيل الصلاحية"
            value={ownerKey}
            onChangeText={setOwnerKey}
            placeholder="مفتاح المالك"
            placeholderTextColor={c.dim}
            secureTextEntry
            style={[styles.input, {backgroundColor: c.surface2, color: c.text}]}
          />
          <Pressable
            accessibilityRole="button"
            onPress={claim}
            disabled={busy}
            style={({pressed}) => [
              styles.btn,
              {
                backgroundColor: PX.accent,
                opacity: busy ? 0.6 : pressed ? 0.85 : 1,
              },
            ]}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>تفعيل</Text>
            )}
          </Pressable>
          {msg ? (
            <Text style={[styles.msg, {color: PX.accent}]}>{msg}</Text>
          ) : null}
        </View>
      </ScrollView>
    )
  }

  const toggle = (key: 'compatLocked' | 'schematicsLocked' | 'freeAccess') => {
    if (!settings) return
    void act(
      () =>
        saveOwnerSettings(
          did,
          accessJwt,
          {[key]: !settings[key]},
          ownerKey || undefined,
        ),
      'تم التحديث',
    )
  }

  return (
    <ScrollView
      style={{backgroundColor: c.bg}}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={loadAll}
          tintColor={PX.accent}
        />
      }>
      <View style={styles.tabs}>
        {TABS.map(t => (
          <Pressable
            accessibilityRole="button"
            key={t}
            onPress={() => setTab(t)}
            style={[
              styles.tab,
              {
                backgroundColor: tab === t ? PX.accent : c.surface,
                borderColor: tab === t ? PX.accent : c.surface2,
              },
            ]}>
            <Text style={[styles.tabText, {color: tab === t ? '#fff' : c.dim}]}>
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      {msg ? <Text style={[styles.msg, {color: PX.accent}]}>{msg}</Text> : null}

      {tab === 'نظرة عامة' ? (
        <>
          <View style={styles.grid}>
            <Stat
              c={c}
              icon="📥"
              color={PX.accent}
              label="التثبيتات"
              value={stats?.installs}
            />
            <Stat
              c={c}
              icon="👥"
              color={PX.cyan}
              label="المستخدمون"
              value={stats?.users}
            />
            <Stat
              c={c}
              icon="✅"
              color={PX.ok}
              label="نشطون"
              value={stats?.subscribers}
            />
            <Stat
              c={c}
              icon="⏳"
              color={PX.danger}
              label="منتهية"
              value={stats?.expired}
            />
            <Stat
              c={c}
              icon="🎁"
              color={PX.gold}
              label="تجربة"
              value={stats?.trial}
            />
            <Stat
              c={c}
              icon="📅"
              color={PX.accent2}
              label="تثبيتات اليوم"
              value={stats?.today_installs}
            />
            <Stat
              c={c}
              icon="🔎"
              color={PX.cyan}
              label="توافقات اليوم"
              value={stats?.compat_today}
            />
            <Stat
              c={c}
              icon="🗂️"
              color={PX.gold}
              label="مخططات اليوم"
              value={stats?.schem_today}
            />
          </View>

          {settings ? (
            <View
              style={[
                styles.card,
                {backgroundColor: c.surface, borderColor: c.surface2},
              ]}>
              <Text style={[styles.section, {color: c.text}]}>
                التحكم بالشاشتين
              </Text>
              <SwitchRow
                c={c}
                label="قفل شاشة التوافقات"
                on={settings.compatLocked}
                onPress={() => toggle('compatLocked')}
              />
              <SwitchRow
                c={c}
                label="قفل شاشة المخططات"
                on={settings.schematicsLocked}
                onPress={() => toggle('schematicsLocked')}
              />
              <SwitchRow
                c={c}
                label="فتح مجاني للجميع"
                on={settings.freeAccess}
                onPress={() => toggle('freeAccess')}
              />
              <Text style={[styles.hint, {color: c.dim}]}>
                الحد اليومي: توافقات {settings.compatPerDay} · مخططات{' '}
                {settings.schemPerDay} · تجربة {settings.trialDays} يوم
              </Text>

              <Text style={[styles.hint, {color: c.text, marginTop: 10}]}>
                رابط الدعم (يُحوَّل إليه كل من يضغط «تواصل مع الدعم»)
              </Text>
              <View style={styles.row}>
                <TextInput
                  accessibilityLabel="رابط الدعم"
                  accessibilityHint="رابط واتساب أو تلغرام يُفتح من زر التواصل"
                  value={supportInput}
                  onChangeText={setSupportInput}
                  placeholder="https://wa.me/... أو t.me/..."
                  placeholderTextColor={c.dim}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {backgroundColor: c.surface2, color: c.text},
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    act(
                      () =>
                        saveOwnerSettings(
                          did,
                          accessJwt,
                          {supportUrl: supportInput.trim()},
                          ownerKey || undefined,
                        ),
                      'تم حفظ رابط الدعم',
                    )
                  }
                  style={({pressed}) => [
                    styles.btn,
                    {backgroundColor: PX.accent, opacity: pressed ? 0.85 : 1},
                  ]}>
                  <Text style={styles.btnText}>حفظ</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <Text style={[styles.section, {color: c.text}]}>آخر الأحداث</Text>
          {events.slice(0, 5).map(e => (
            <EventRow key={e.id} c={c} e={e} />
          ))}
        </>
      ) : null}

      {tab === 'الحسابات' ? (
        <>
          <View
            style={[
              styles.card,
              {backgroundColor: c.surface, borderColor: c.surface2},
            ]}>
            <Text style={[styles.section, {color: c.text}]}>بحث عن حساب</Text>
            <View style={styles.row}>
              <TextInput
                accessibilityLabel="اسم المستخدم للبحث"
                accessibilityHint="اكتب اسمًا ثم اضغط بحث"
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={lookup}
                placeholder="اسم المستخدم"
                placeholderTextColor={c.dim}
                autoCapitalize="none"
                style={[
                  styles.input,
                  {backgroundColor: c.surface2, color: c.text},
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={lookup}
                disabled={busy}
                style={[
                  styles.smallBtn,
                  {backgroundColor: PX.accent, opacity: busy ? 0.6 : 1},
                ]}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>بحث</Text>
                )}
              </Pressable>
            </View>
            {found ? (
              <UserCard
                c={c}
                handle={found.handle}
                did={found.did}
                daysLeft={found.days_left}
                expires={found.expires_at}
                expanded
                days={days}
                setDays={setDays}
                busy={busyKey === found.did}
                notice={notice?.key === found.did ? notice : undefined}
                onGrant={n =>
                  void actCard(found.did, async () => {
                    if (n <= 0) {
                      await revokeHandle(
                        did,
                        accessJwt,
                        found.handle,
                        ownerKey || undefined,
                      )
                      return 'تم تصفير الاشتراك (0 يوم)'
                    }
                    const r = await grantHandle(
                      did,
                      accessJwt,
                      found.handle,
                      n,
                      ownerKey || undefined,
                    )
                    return `تم منح ${n} يوم — المتبقي ${r.days_left} يوم`
                  })
                }
                onRevoke={() =>
                  void actCard(found.did, async () => {
                    await revokeHandle(
                      did,
                      accessJwt,
                      found.handle,
                      ownerKey || undefined,
                    )
                    return 'تم إلغاء الاشتراك'
                  })
                }
                onBlockScreens={b =>
                  void actCard(found.did, async () => {
                    await blockScreens(
                      did,
                      accessJwt,
                      found.did,
                      b,
                      ownerKey || undefined,
                    )
                    return b ? 'تم حظر الشاشتين' : 'تم فك حظر الشاشتين'
                  })
                }
                onBan={() =>
                  void actCard(found.did, async () => {
                    await banUser(did, accessJwt, found.did, {hours: 24})
                    return 'تم الحظر 24 ساعة'
                  })
                }
                onUnban={() =>
                  void actCard(found.did, async () => {
                    await unbanUser(did, accessJwt, found.did)
                    return 'تم فك الحظر'
                  })
                }
              />
            ) : null}
          </View>

          <Text style={[styles.section, {color: c.text}]}>آخر 10 حسابات</Text>
          {users.map(u => (
            <UserCard
              key={u.did}
              c={c}
              handle={u.handle}
              did={u.did}
              daysLeft={
                u.expires_at > Date.now()
                  ? Math.ceil((u.expires_at - Date.now()) / 86400000)
                  : 0
              }
              expires={u.expires_at}
              expanded={selected === u.did}
              onToggle={() => setSelected(selected === u.did ? null : u.did)}
              days={days}
              setDays={setDays}
              busy={busyKey === u.did}
              notice={notice?.key === u.did ? notice : undefined}
              onGrant={n =>
                void actCard(u.did, async () => {
                  if (n <= 0) {
                    await revokeHandle(
                      did,
                      accessJwt,
                      u.handle,
                      ownerKey || undefined,
                    )
                    return 'تم تصفير الاشتراك (0 يوم)'
                  }
                  const r = await grantHandle(
                    did,
                    accessJwt,
                    u.handle,
                    n,
                    ownerKey || undefined,
                  )
                  return `تم منح ${n} يوم — المتبقي ${r.days_left} يوم`
                })
              }
              onRevoke={() =>
                void actCard(u.did, async () => {
                  await revokeHandle(
                    did,
                    accessJwt,
                    u.handle,
                    ownerKey || undefined,
                  )
                  return 'تم إلغاء الاشتراك'
                })
              }
              onBlockScreens={b =>
                void actCard(u.did, async () => {
                  await blockScreens(
                    did,
                    accessJwt,
                    u.did,
                    b,
                    ownerKey || undefined,
                  )
                  return b ? 'تم حظر الشاشتين' : 'تم فك حظر الشاشتين'
                })
              }
              onBan={() =>
                void actCard(u.did, async () => {
                  await banUser(did, accessJwt, u.did, {hours: 24})
                  return 'تم الحظر 24 ساعة'
                })
              }
              onUnban={() =>
                void actCard(u.did, async () => {
                  await unbanUser(did, accessJwt, u.did)
                  return 'تم فك الحظر'
                })
              }
            />
          ))}
        </>
      ) : null}
      {tab === 'الأحداث' ? (
        <>
          <Text style={[styles.section, {color: c.text}]}>آخر 10 أحداث</Text>
          {events.length ? (
            events.map(e => <EventRow key={e.id} c={c} e={e} />)
          ) : (
            <Text style={[styles.hint, {color: c.dim}]}>
              لا توجد أحداث بعد.
            </Text>
          )}
        </>
      ) : null}

      {tab === 'الهجمات' ? (
        <>
          <Text style={[styles.section, {color: c.text}]}>
            الحسابات المحظورة
          </Text>
          {bans.length ? (
            bans.map((b, i) => (
              <View
                key={`${b.kind}-${b.target}-${i}`}
                style={[
                  styles.rowCard,
                  {backgroundColor: c.surface, borderColor: PX.danger + '55'},
                ]}>
                <View style={{flex: 1}}>
                  <Text
                    style={[styles.rowTitle, {color: c.text}]}
                    numberOfLines={1}>
                    {b.target}
                  </Text>
                  <Text style={[styles.hint, {color: c.dim}]}>
                    {b.reason} ·{' '}
                    {b.until ? `حتى ${formatDate(b.until)}` : 'دائم'}
                  </Text>
                </View>
                <Text style={{color: PX.danger, fontWeight: '800'}}>
                  {b.kind}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.hint, {color: c.dim}]}>لا توجد حظرات.</Text>
          )}

          <Text style={[styles.section, {color: c.text}]}>أحداث مشبوهة</Text>
          {attackEvents.length ? (
            attackEvents.map(e => <EventRow key={e.id} c={c} e={e} danger />)
          ) : (
            <Text style={[styles.hint, {color: c.dim}]}>
              لا توجد أحداث مشبوهة.
            </Text>
          )}
        </>
      ) : null}
    </ScrollView>
  )
}

function SwitchRow({
  c,
  label,
  on,
  onPress,
}: {
  c: ReturnType<typeof palette>
  label: string
  on: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.switchRow}>
      <Text style={{color: c.text, fontSize: 14, fontWeight: '600'}}>
        {label}
      </Text>
      <View
        style={[
          styles.switch,
          {
            backgroundColor: on ? PX.ok : c.surface2,
            borderColor: on ? PX.ok : c.surface2,
          },
        ]}>
        <View
          style={[
            styles.knob,
            {
              backgroundColor: '#fff',
              alignSelf: on ? 'flex-end' : 'flex-start',
            },
          ]}
        />
      </View>
    </Pressable>
  )
}

function UserCard({
  c,
  handle,
  did,
  daysLeft,
  expires,
  expanded,
  onToggle,
  days,
  setDays,
  busy,
  notice,
  onGrant,
  onRevoke,
  onBlockScreens,
  onBan,
  onUnban,
}: {
  c: ReturnType<typeof palette>
  handle: string
  did: string
  daysLeft: number
  expires: number
  expanded: boolean
  onToggle?: () => void
  days: string
  setDays: (v: string) => void
  busy: boolean
  notice?: {ok: boolean; text: string}
  onGrant: (n: number) => void
  onRevoke: () => void
  onBlockScreens: (b: boolean) => void
  onBan: () => void
  onUnban: () => void
}) {
  const active = daysLeft > 0
  return (
    <View
      style={[
        styles.card,
        {backgroundColor: c.surface, borderColor: c.surface2},
      ]}>
      <Pressable
        accessibilityRole="button"
        onPress={onToggle}
        style={styles.row}>
        <View
          style={[styles.dot, {backgroundColor: active ? PX.ok : PX.danger}]}
        />
        <View style={{flex: 1}}>
          <Text style={[styles.rowTitle, {color: c.text}]} numberOfLines={1}>
            @{handle || did.slice(0, 14)}
          </Text>
          <Text style={[styles.hint, {color: c.dim}]}>
            {active
              ? `متبقي ${daysLeft} يوم · ينتهي ${formatDate(expires)}`
              : 'غير مشترك'}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator color={PX.accent} style={{marginEnd: 8}} />
        ) : null}
        <Text style={{color: c.dim, fontSize: 18}}>{expanded ? '⌃' : '⌄'}</Text>
      </Pressable>

      {expanded ? (
        <View style={{gap: 10, marginTop: 10}}>
          <View style={styles.chips}>
            {[7, 30, 90, 365].map(n => (
              <Pressable
                accessibilityRole="button"
                key={n}
                disabled={busy}
                onPress={() => onGrant(n)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: PX.accent + '22',
                    borderColor: PX.accent + '55',
                  },
                ]}>
                <Text style={[styles.chipText, {color: PX.accent}]}>
                  +{n === 365 ? 'سنة' : n === 30 ? 'شهر' : `${n} يوم`}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.hint, {color: c.dim}]}>
            اكتب عدد الأيام ثم «تعيين»، أو صفر لإلغاء الاشتراك.
          </Text>
          <View style={styles.row}>
            <TextInput
              accessibilityLabel="عدد أيام الاشتراك"
              accessibilityHint="صفر يلغي الاشتراك"
              value={days}
              onChangeText={setDays}
              keyboardType="number-pad"
              placeholder="أيام مخصصة"
              placeholderTextColor={c.dim}
              style={[
                styles.daysInput,
                {backgroundColor: c.surface2, color: c.text},
              ]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                onGrant(Math.max(0, Math.floor(Number(days) || 0)))
              }
              style={[styles.smallBtn, {backgroundColor: PX.accent}]}>
              <Text style={styles.btnText}>تعيين</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onRevoke}
              style={[
                styles.smallBtn,
                {borderWidth: 1.4, borderColor: PX.danger},
              ]}>
              <Text style={[styles.btnText, {color: PX.danger}]}>إلغاء</Text>
            </Pressable>
          </View>

          <View style={styles.chips}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => onBlockScreens(true)}
              style={[
                styles.chip,
                {backgroundColor: PX.gold + '22', borderColor: PX.gold + '55'},
              ]}>
              <Text style={[styles.chipText, {color: PX.gold}]}>
                حظر الشاشتين
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => onBlockScreens(false)}
              style={[
                styles.chip,
                {backgroundColor: PX.ok + '22', borderColor: PX.ok + '55'},
              ]}>
              <Text style={[styles.chipText, {color: PX.ok}]}>
                فك حظر الشاشتين
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onBan}
              style={[
                styles.chip,
                {
                  backgroundColor: PX.danger + '22',
                  borderColor: PX.danger + '55',
                },
              ]}>
              <Text style={[styles.chipText, {color: PX.danger}]}>
                حظر 24 س
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onUnban}
              style={[
                styles.chip,
                {backgroundColor: c.surface2, borderColor: c.surface2},
              ]}>
              <Text style={[styles.chipText, {color: c.dim}]}>فك الحظر</Text>
            </Pressable>
          </View>

          {busy ? (
            <Text style={[styles.hint, {color: PX.accent}]}>جارٍ التنفيذ…</Text>
          ) : null}
          {!busy && notice ? (
            <View
              style={[
                styles.notice,
                {
                  backgroundColor: (notice.ok ? PX.ok : PX.danger) + '1A',
                  borderColor: (notice.ok ? PX.ok : PX.danger) + '55',
                },
              ]}>
              <Text
                style={[
                  styles.noticeText,
                  {color: notice.ok ? PX.ok : PX.danger},
                ]}>
                {notice.ok ? '✓ ' : '✕ '}
                {notice.text}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

function EventRow({
  c,
  e,
  danger,
}: {
  c: ReturnType<typeof palette>
  e: OwnerEvent
  danger?: boolean
}) {
  return (
    <View
      style={[
        styles.rowCard,
        {
          backgroundColor: c.surface,
          borderColor: danger ? PX.danger + '55' : c.surface2,
        },
      ]}>
      <View
        style={[styles.dot, {backgroundColor: danger ? PX.danger : PX.accent}]}
      />
      <View style={{flex: 1}}>
        <Text style={[styles.rowTitle, {color: c.text}]} numberOfLines={1}>
          {KIND_LABEL[e.kind] || e.kind} · @{e.handle || e.did.slice(0, 12)}
        </Text>
        <Text style={[styles.hint, {color: c.dim}]}>{ago(e.created_at)}</Text>
      </View>
    </View>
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
    <View
      style={[
        styles.stat,
        {backgroundColor: c.surface, borderColor: c.surface2},
      ]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <View
          style={{width: 8, height: 8, borderRadius: 4, backgroundColor: color}}
        />
        <Text style={{fontSize: 16}}>{icon}</Text>
      </View>
      <Text style={[styles.statValue, {color: c.text}]}>{value ?? 0}</Text>
      <Text style={[styles.statLabel, {color: c.dim}]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 10, paddingBottom: 60},
  tabs: {flexDirection: 'row', gap: 8, marginBottom: 4},
  tab: {
    flex: 1,
    borderRadius: PX.r.md,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  tabText: {fontSize: 12.5, fontWeight: '800'},
  card: {borderRadius: PX.r.lg, borderWidth: 1, padding: 14, gap: 8},
  title: {fontSize: 16, fontWeight: '800'},
  hint: {fontSize: 12, lineHeight: 18},
  section: {fontSize: 14, fontWeight: '800', marginTop: 8},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  stat: {
    width: '23.5%',
    borderRadius: PX.r.md,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  statValue: {fontSize: 18, fontWeight: '900'},
  statLabel: {fontSize: 10.5},
  row: {flexDirection: 'row', gap: 10, alignItems: 'center'},
  input: {
    flex: 1,
    borderRadius: PX.r.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  daysInput: {
    flex: 1,
    borderRadius: PX.r.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  btn: {borderRadius: PX.r.md, paddingVertical: 12, alignItems: 'center'},
  smallBtn: {
    borderRadius: PX.r.md,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
  },
  btnText: {color: '#fff', fontWeight: '800', fontSize: 13},
  msg: {fontSize: 13, textAlign: 'center'},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  switch: {
    width: 44,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    padding: 2,
    justifyContent: 'center',
  },
  knob: {width: 18, height: 18, borderRadius: 9},
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: PX.r.md,
    borderWidth: 1,
    padding: 12,
  },
  rowTitle: {fontSize: 13.5, fontWeight: '700'},
  dot: {width: 9, height: 9, borderRadius: 5},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  notice: {
    borderRadius: 10,
    borderWidth: 1.2,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: {fontSize: 13, fontWeight: '800'},
  chipText: {fontSize: 12, fontWeight: '800'},
})
