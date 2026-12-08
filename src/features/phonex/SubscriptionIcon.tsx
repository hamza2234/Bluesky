import {useState} from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'

import {useNavigation} from '@react-navigation/native'

import {useTheme, atoms as a} from '#/alf'
import {type NavigationProp} from '#/lib/routes/types'
import {Button} from '#/components/Button'
import {Clock_Stroke2_Corner0_Rounded as Clock} from '#/components/icons/Clock'

import {PX, palette} from './theme'
import {usePhoneXSession} from './usePhoneX'

function formatDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`
}

function planLabel(plan?: string | null): string {
  if (plan === 'trial') return 'تجريبي'
  if (plan === 'manual') return 'يدوي'
  return plan || '—'
}

/**
 * أيقونة اشتراك صغيرة (ساعة) في الشريط الأعلى.
 * لونها أخضر عند النشاط وأحمر عند الانتهاء، والضغط عليها يفتح التفاصيل.
 */
export function SubscriptionIcon({size = 24}: {size?: number}) {
  const {subscription, hasSession} = usePhoneXSession()
  const [open, setOpen] = useState(false)
  if (!hasSession) return null

  const active = !!subscription?.active
  const color = !subscription ? '#8A8A8A' : active ? PX.ok : PX.danger

  return (
    <>
      <Button
        label="تفاصيل الاشتراك"
        size="small"
        variant="ghost"
        color="secondary"
        shape="round"
        onPress={() => setOpen(true)}
        style={[a.justify_center, a.bg_transparent]}>
        <View>
          <Clock width={size} height={size} fill={color} />
          {subscription ? (
            <View style={[styles.dot, {backgroundColor: color}]} />
          ) : null}
        </View>
      </Button>
      <SubscriptionDetailsModal
        visible={open}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

export function SubscriptionDetailsModal({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const c = palette(useTheme().name)
  const {width} = useWindowDimensions()
  const {subscription, isOwner} = usePhoneXSession()
  const navigation = useNavigation<NavigationProp>()
  const active = !!subscription?.active
  const color = active ? PX.ok : PX.danger

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={[
            styles.card,
            {
              backgroundColor: c.surface,
              borderColor: c.surface2,
              width: Math.min(width * 0.88, 380),
            },
          ]}>
          <Text style={[styles.title, {color: c.text}]}>تفاصيل الاشتراك</Text>

          <View
            style={[
              styles.status,
              {borderColor: color, backgroundColor: color + '1A'},
            ]}>
            <Text style={{fontSize: 18}}>{active ? '✅' : '⛔'}</Text>
            <Text style={[styles.statusText, {color}]}>
              {active ? 'مشترك' : 'منتهي'}
            </Text>
          </View>

          <Row c={c} label="الخطة" value={planLabel(subscription?.plan)} />
          <Row
            c={c}
            label="تاريخ الانتهاء"
            value={
              subscription?.expires_at
                ? formatDate(subscription.expires_at)
                : '—'
            }
          />
          <Row
            c={c}
            label="المتبقي"
            value={`${subscription?.days_left ?? 0} يوم`}
          />
          {isOwner ? <Row c={c} label="الصلاحية" value="مالك التطبيق" /> : null}

          {subscription?.reason ? (
            <Text style={[styles.reason, {color: c.dim}]}>
              {subscription.reason}
            </Text>
          ) : null}

          {isOwner ? (
            <Pressable
              onPress={() => {
                onClose()
                navigation.navigate('PhoneXOwner')
              }}
              style={[
                styles.close,
                {borderColor: PX.accent, backgroundColor: PX.accent + '1A'},
              ]}>
              <Text style={[styles.closeText, {color: PX.accent}]}>
                لوحة المالك
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onClose}
            style={[styles.close, {borderColor: c.surface2}]}>
            <Text style={[styles.closeText, {color: c.text}]}>إغلاق</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

function Row({
  c,
  label,
  value,
}: {
  c: ReturnType<typeof palette>
  label: string
  value: string
}) {
  return (
    <View style={[styles.row, {borderBottomColor: c.surface2}]}>
      <Text style={[styles.rowLabel, {color: c.dim}]}>{label}</Text>
      <Text style={[styles.rowValue, {color: c.text}]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  dot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#00000022',
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#00000088',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: PX.r.lg,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  title: {fontSize: 18, fontWeight: '900', textAlign: 'center'},
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.2,
    borderRadius: PX.r.md,
    paddingVertical: 10,
  },
  statusText: {fontSize: 15, fontWeight: '900'},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: {fontSize: 13, fontWeight: '700'},
  rowValue: {fontSize: 13.5, fontWeight: '800'},
  reason: {fontSize: 12.5, textAlign: 'center', lineHeight: 19},
  close: {
    marginTop: 6,
    borderWidth: 1.2,
    borderRadius: PX.r.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  closeText: {fontSize: 14, fontWeight: '800'},
})
