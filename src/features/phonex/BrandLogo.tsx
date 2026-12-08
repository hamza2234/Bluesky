import {Image, StyleSheet, Text, View} from 'react-native'

import {BRAND_IMAGES} from './brandAssets'

// ألوان العلامات مطابقة لـ BrandLogo في تطبيق فون إكس الأصلي.
const COLORS: Record<string, string> = {
  xiaomi: '#FF6900',
  realme: '#FFC915',
  huawei: '#CF0A2C',
  samsung: '#1428A0',
  infinix: '#44B979',
  itel: '#00A8E8',
  tecno: '#005EB8',
  vivo: '#415FFF',
  oppo: '#2D683D',
  nokia: '#0065A3',
  oneplus: '#EB0028',
  sony: '#8A8A8A',
  meizu: '#008DEB',
  zte: '#0A50A0',
  google: '#4285F4',
  reno: '#2D683D',
  motorola: '#5B92E5',
  iphone: '#555555',
  apple: '#555555',
  honor: '#00C4D8',
  poco: '#FFD900',
  redmi: '#E00040',
  blackshark: '#00C060',
  lenovo: '#E2231A',
  clean: '#22D3EE',
}

const ALIAS: Record<string, string> = {
  mi: 'xiaomi',
  one_plus: 'oneplus',
  'one plus': 'oneplus',
  pixel: 'google',
  'black shark': 'blackshark',
}

export function brandKey(name: string): string {
  const k = String(name || '')
    .replace(/^\d+/, '')
    .replace(/\.json$/i, '')
    .toLowerCase()
    .trim()
  return ALIAS[k] ?? k.replace(/\s+/g, '')
}

function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${a})`
}

export function BrandLogo({name, size = 46}: {name: string; size?: number}) {
  const k = brandKey(name)
  const color = COLORS[k] ?? '#22D3EE'
  const src = BRAND_IMAGES[k]
  const initial = (String(name || '').replace(/^\d+/, '').trim()[0] || '?').toUpperCase()
  return (
    <View
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: 14,
          backgroundColor: rgba(color, 0.12),
          borderColor: rgba(color, 0.18),
        },
      ]}>
      {src ? (
        <Image source={src} style={{width: size, height: size}} resizeMode="contain" />
      ) : (
        <Text style={{fontSize: size * 0.48, fontWeight: '900', color}}>{initial}</Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
})
