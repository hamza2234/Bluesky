import {Linking} from 'react-native'
import {useCameraPermissions as useExpoCameraPermissions} from 'expo-camera'

import {usePermissions as useMediaLibraryPermissions} from '#/lib/media/media-library'
import {Alert} from '#/view/com/util/Alert'
import {IS_ANDROID, IS_WEB} from '#/env'

const openPermissionAlert = (perm: string) => {
  Alert.alert(
    'Permission needed',
    `Story does not have permission to access your ${perm}.`,
    [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {text: 'Open Settings', onPress: () => Linking.openSettings()},
    ],
  )
}

export function usePhotoLibraryPermission() {
  const [, requestPermission, getPermission] = useMediaLibraryPermissions({
    granularPermissions: ['photo'],
    get: false,
  })
  const requestPhotoAccessIfNeeded = async () => {
    // On the, we use <input type="file"> to produce a filepicker
    // This does not need any permission granting.
    // On Android the system photo picker is used, which also needs no permission
    // (the media read permissions are not declared).
    if (IS_WEB || IS_ANDROID) {
      return true
    }

    const res = await getPermission()
    if (res?.granted) {
      return true
    } else if (!res || res.status === 'undetermined' || res?.canAskAgain) {
      const {canAskAgain, granted, status} = await requestPermission()

      if (!canAskAgain && status === 'undetermined') {
        openPermissionAlert('photo library')
      }

      return granted
    } else {
      openPermissionAlert('photo library')
      return false
    }
  }
  return {requestPhotoAccessIfNeeded}
}

export function useVideoLibraryPermission() {
  const [, requestPermission, getPermission] = useMediaLibraryPermissions({
    granularPermissions: ['video'],
    get: false,
  })
  const requestVideoAccessIfNeeded = async () => {
    // On the, we use <input type="file"> to produce a filepicker
    // This does not need any permission granting.
    // On Android the system photo picker is used, which also needs no permission
    // (the media read permissions are not declared).
    if (IS_WEB || IS_ANDROID) {
      return true
    }

    const res = await getPermission()
    if (res?.granted) {
      return true
    } else if (!res || res.status === 'undetermined' || res?.canAskAgain) {
      const {canAskAgain, granted, status} = await requestPermission()

      if (!canAskAgain && status === 'undetermined') {
        openPermissionAlert('video library')
      }

      return granted
    } else {
      openPermissionAlert('video library')
      return false
    }
  }
  return {requestVideoAccessIfNeeded}
}

export function useCameraPermission() {
  const [res, requestPermission] = useExpoCameraPermissions()

  const requestCameraAccessIfNeeded = async () => {
    if (res?.granted) {
      return true
    } else if (!res || res?.status === 'undetermined' || res?.canAskAgain) {
      const updatedRes = await requestPermission()
      return updatedRes?.granted
    } else {
      openPermissionAlert('camera')
      return false
    }
  }

  return {requestCameraAccessIfNeeded}
}
