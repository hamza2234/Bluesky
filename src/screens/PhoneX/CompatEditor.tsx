import {useEffect, useState} from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import {useTheme} from '#/alf'
import {splitModelLines} from '#/features/phonex/compat-edit'
import {palette, PX} from '#/features/phonex/theme'

/** غلاف موحّد لنوافذ المالك فوق شاشة التوافقات. */
function Sheet({
  visible,
  title,
  children,
  onCancel,
  cancelLabel = 'إلغاء',
  onConfirm,
  confirmLabel = 'حفظ',
  confirmDisabled,
  saving,
}: {
  visible: boolean
  title: string
  children: React.ReactNode
  onCancel: () => void
  cancelLabel?: string
  onConfirm: () => void
  confirmLabel?: string
  confirmDisabled?: boolean
  saving?: boolean
}) {
  const c = palette(useTheme().name)
  if (!visible) return null
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {backgroundColor: c.surface, borderColor: c.surface2},
          ]}>
          <Text style={[styles.title, {color: c.text}]}>{title}</Text>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={!!saving}
              onPress={onCancel}
              style={[styles.btn, {borderColor: c.dim + '55'}]}>
              <Text style={[styles.btnText, {color: c.dim}]}>
                {cancelLabel}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!!saving || confirmDisabled}
              onPress={onConfirm}
              style={[
                styles.btn,
                {
                  backgroundColor: confirmDisabled ? c.surface2 : PX.accent,
                  borderColor: confirmDisabled ? c.surface2 : PX.accent,
                  opacity: saving ? 0.6 : 1,
                },
              ]}>
              <Text style={[styles.btnText, {color: '#fff'}]}>
                {saving ? '…' : confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

export function CompatRowModal({
  visible,
  title,
  hint,
  initialModels,
  initialSub,
  initialType,
  types,
  saving,
  onCancel,
  onSave,
}: {
  visible: boolean
  title: string
  hint?: string
  initialModels: string
  initialSub: string
  initialType: string
  types: string[]
  saving?: boolean
  onCancel: () => void
  onSave: (v: {models: string[]; sub: string; type: string}) => void
}) {
  const c = palette(useTheme().name)
  const [models, setModels] = useState(initialModels)
  const [sub, setSub] = useState(initialSub)
  const [type, setType] = useState(initialType)

  useEffect(() => {
    if (visible) {
      setModels(initialModels)
      setSub(initialSub)
      setType(initialType)
    }
  }, [visible, initialModels, initialSub, initialType])

  const parsed = splitModelLines(models)
  const choices = types.includes(type) || !type ? types : [...types, type]

  return (
    <Sheet
      visible={visible}
      title={title}
      saving={saving}
      confirmDisabled={parsed.length === 0}
      onCancel={onCancel}
      onConfirm={() => onSave({models: parsed, sub: sub.trim(), type})}>
      <Text style={[styles.hint, {color: c.dim}]}>
        {hint ||
          'اكتب موديلاً في كل سطر — والنزول للأسفل يعني موديلات أكثر. الفاصلة ليست فاصلاً: احتفظ بها إن كانت جزءاً من الاسم.'}
      </Text>
      <TextInput
        accessibilityLabel="الموديلات المتوافقة"
        accessibilityHint="سطر لكل موديل"
        value={models}
        onChangeText={setModels}
        multiline
        autoFocus
        placeholder="سطر لكل موديل"
        placeholderTextColor={c.dim}
        style={[
          styles.input,
          styles.multi,
          {color: c.text, borderColor: c.surface2},
        ]}
      />
      <TextInput
        accessibilityLabel="الوصف أو النوع الفرعي"
        accessibilityHint="اختياري، يظهر فوق الموديلات"
        value={sub}
        onChangeText={setSub}
        placeholder="الوصف / النوع الفرعي (اختياري)"
        placeholderTextColor={c.dim}
        style={[styles.input, {color: c.text, borderColor: c.surface2}]}
      />
      <View style={styles.typeWrap}>
        {choices.map(t => {
          const active = t === type
          return (
            <Pressable
              key={t}
              accessibilityRole="button"
              onPress={() => setType(t)}
              style={[
                styles.typeChip,
                {
                  backgroundColor: active ? PX.accent + '2E' : 'transparent',
                  borderColor: active ? PX.accent : c.surface2,
                },
              ]}>
              <Text
                style={[styles.typeText, {color: active ? PX.accent : c.dim}]}>
                {t}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </Sheet>
  )
}

export function CompatTextModal({
  visible,
  title,
  helper,
  saving,
  onCancel,
  onSave,
}: {
  visible: boolean
  title: string
  helper?: string
  saving?: boolean
  onCancel: () => void
  onSave: (text: string) => void
}) {
  const c = palette(useTheme().name)
  const [text, setText] = useState('')

  useEffect(() => {
    if (visible) setText('')
  }, [visible])

  return (
    <Sheet
      visible={visible}
      title={title}
      saving={saving}
      confirmLabel="إضافة"
      confirmDisabled={splitModelLines(text).length === 0}
      onCancel={onCancel}
      onConfirm={() => onSave(text)}>
      <Text style={[styles.hint, {color: c.dim}]}>
        {helper || 'سطر لكل موديل إن أضفت أكثر من واحد'}
      </Text>
      <TextInput
        accessibilityLabel="الموديل الجديد"
        accessibilityHint="سطر لكل موديل إن أضفت أكثر من واحد"
        value={text}
        onChangeText={setText}
        multiline
        autoFocus
        placeholder="الموديل الجديد"
        placeholderTextColor={c.dim}
        style={[
          styles.input,
          styles.multi,
          {color: c.text, borderColor: c.surface2},
        ]}
      />
    </Sheet>
  )
}

export function CompatConfirmModal({
  visible,
  title,
  body,
  confirmLabel = 'تأكيد',
  saving,
  onCancel,
  onConfirm,
}: {
  visible: boolean
  title: string
  body: string
  confirmLabel?: string
  saving?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const c = palette(useTheme().name)
  return (
    <Sheet
      visible={visible}
      title={title}
      saving={saving}
      confirmLabel={confirmLabel}
      onCancel={onCancel}
      onConfirm={onConfirm}>
      <Text style={[styles.hint, {color: c.dim}]}>{body}</Text>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000AA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  title: {fontSize: 16, fontWeight: '900', marginBottom: 10},
  body: {flexGrow: 0},
  hint: {fontSize: 11.5, lineHeight: 18, marginBottom: 10},
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    marginBottom: 10,
  },
  multi: {minHeight: 96, textAlignVertical: 'top'},
  typeWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  typeChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  typeText: {fontSize: 11, fontWeight: '800'},
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 14,
  },
  btn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  btnText: {fontSize: 13, fontWeight: '800'},
})
