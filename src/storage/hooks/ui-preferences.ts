import * as Network from 'expo-network'

import {type Device, device, useStorage} from '#/storage'

export type AccentColor = NonNullable<Device['accentColor']>
export type NoteLayout = NonNullable<Device['noteLayout']>
export type ChatLayout = NonNullable<Device['chatLayout']>
export type PostWidth = NonNullable<Device['postWidth']>
export type UiStyle = NonNullable<Device['uiStyle']>
export type MediaPreference = NonNullable<Device['mediaImages']>
export type NavigationLayout = NonNullable<Device['navigationLayout']>

export function useAccentColor() {
  const [value, setValue] = useStorage(device, ['accentColor'])
  return [value ?? 'purple', setValue] as const
}

export function useNoteLayout() {
  const [value, setValue] = useStorage(device, ['noteLayout'])
  return [value ?? 'author_column', setValue] as const
}

export function useChatLayout() {
  const [value, setValue] = useStorage(device, ['chatLayout'])
  return [value ?? 'bubbles', setValue] as const
}

export function usePostWidth() {
  const [value, setValue] = useStorage(device, ['postWidth'])
  return [value ?? 'standard', setValue] as const
}

export function useUiStyle() {
  const [value, setValue] = useStorage(device, ['uiStyle'])
  return [value ?? 'complete', setValue] as const
}

export function useMediaImages() {
  const [value, setValue] = useStorage(device, ['mediaImages'])
  return [value ?? 'always', setValue] as const
}

export function useMediaVideoPlayback() {
  const [value, setValue] = useStorage(device, ['mediaVideoPlayback'])
  return [value ?? 'always', setValue] as const
}

export function useMediaUrlPreview() {
  const [value, setValue] = useStorage(device, ['mediaUrlPreview'])
  return [value ?? 'always', setValue] as const
}

export function useMediaProfilePictures() {
  const [value, setValue] = useStorage(device, ['mediaProfilePictures'])
  return [value ?? 'always', setValue] as const
}

export function useMediaTranslationModels() {
  const [value, setValue] = useStorage(device, ['mediaTranslationModels'])
  return [value ?? 'always', setValue] as const
}

export function useImmersiveScrolling() {
  const [value, setValue] = useStorage(device, ['immersiveScrolling'])
  return [value ?? false, setValue] as const
}

export function useNavigationLayout() {
  const [value, setValue] = useStorage(device, ['navigationLayout'])
  return [value ?? 'stack', setValue] as const
}

/**
 * Resolves a media preference against the current connection. Web reports
 * `UNKNOWN` for the connection type, so it is treated as allowed.
 */
export function useMediaAllowed(preference: MediaPreference) {
  const network = Network.useNetworkState()
  if (preference === 'always') return true
  if (preference === 'never') return false
  return (
    network.type === Network.NetworkStateType.WIFI ||
    network.type === Network.NetworkStateType.ETHERNET ||
    network.type === Network.NetworkStateType.UNKNOWN
  )
}
