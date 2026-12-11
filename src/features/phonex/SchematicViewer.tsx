import {useEffect, useRef, useState} from 'react'
import * as Clipboard from 'expo-clipboard'
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {WebView} from 'react-native-webview'

import {phoneXText} from './i18n'
import {PX} from './theme'
import {buildViewerHtml} from './viewer-html'

export function SchematicViewer({
  visible,
  url,
  title,
  watermark,
  kind = '',
  onClose,
  onReloadUrl,
}: {
  visible: boolean
  url: string
  title?: string
  watermark: string
  kind?: string
  onClose: () => void
  onReloadUrl?: () => Promise<string>
}) {
  const T = phoneXText()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState<string | null>(null)
  const [activeUrl, setActiveUrl] = useState(url)
  const [html, setHtml] = useState('')
  const [diag, setDiag] = useState('')
  const retries = useRef(0)

  useEffect(() => {
    setError(null)
    setActiveUrl(url)
    retries.current = 0
  }, [url])

  useEffect(() => {
    if (!visible || !activeUrl) return
    setHtml(buildViewerHtml(activeUrl, watermark, kind, insets.bottom))
  }, [visible, activeUrl, watermark, kind, insets.bottom])

  const onMessage = async (raw: string) => {
    if (raw.startsWith('diag:')) {
      setDiag(raw.slice(5))
      return
    }
    if (raw !== 'retry' || retries.current >= 1 || !onReloadUrl) {
      if (raw === 'retry' && retries.current >= 1) {
        setError('تعذّر فتح المخطط الآن. أعد المحاولة بعد قليل.')
      }
      return
    }
    retries.current += 1
    try {
      const fresh = await onReloadUrl()
      setActiveUrl(fresh)
    } catch {
      setError('تعذّر فتح المخطط الآن. أعد المحاولة بعد قليل.')
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {backgroundColor: '#000', paddingTop: insets.top},
        ]}>
        <View style={[styles.bar, {borderBottomColor: '#22222c'}]}>
          <Text style={[styles.title, {color: '#fff'}]} numberOfLines={1}>
            {title || T.schematic}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.close}>
            <Text style={styles.closeText}>{T.close}</Text>
          </Pressable>
        </View>
        {error ? (
          <View style={styles.center}>
            <Text style={[styles.error, {color: PX.danger}]}>{error}</Text>
            {diag ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void Clipboard.setStringAsync(diag)}
                style={styles.diagBtn}>
                <Text style={styles.diagText}>نسخ تفاصيل المشكلة</Text>
              </Pressable>
            ) : null}
          </View>
        ) : visible && activeUrl ? (
          <WebView
            originWhitelist={['*']}
            source={{html}}
            style={styles.web}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            setBuiltInZoomControls={false}
            setDisplayZoomControls={false}
            scalesPageToFit={false}
            useWideViewPort={false}
            setSupportZoom={false}
            textZoom={100}
            onMessage={e => void onMessage(e.nativeEvent.data)}
            onError={() => setError('تعذّر فتح المخطط. تحقق من الاتصال.')}
          />
        ) : null}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1},
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#111118',
  },
  title: {fontSize: 15, fontWeight: '900', flex: 1, textAlign: 'left'},
  close: {
    borderWidth: 1.2,
    borderColor: '#33333f',
    borderRadius: PX.r.sm,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  closeText: {fontSize: 13, fontWeight: '800', color: '#fff'},
  web: {flex: 1, backgroundColor: '#000'},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  diagBtn: {marginTop: 18, paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: PX.r.sm, borderWidth: 1, borderColor: '#33333f'},
  diagText: {color: '#8a8a96', fontSize: 13, fontWeight: '700'},
  error: {fontSize: 14, textAlign: 'center', lineHeight: 22},
})
