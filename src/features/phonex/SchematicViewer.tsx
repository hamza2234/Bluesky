import {useEffect, useState} from 'react'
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
}: {
  visible: boolean
  url: string
  title?: string
  watermark: string
  kind?: string
  onClose: () => void
}) {
  const T = phoneXText()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
  }, [url])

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
          </View>
        ) : visible && url ? (
          <WebView
            originWhitelist={['*']}
            source={{html: buildViewerHtml(url, watermark, kind, insets.bottom)}}
            style={styles.web}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            setBuiltInZoomControls={false}
            setDisplayZoomControls={false}
            scalesPageToFit={false}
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
  error: {fontSize: 14, textAlign: 'center', lineHeight: 22},
})
