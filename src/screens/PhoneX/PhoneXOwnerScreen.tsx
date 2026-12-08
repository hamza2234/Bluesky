import {View} from 'react-native'

import {usePhoneX} from '#/features/phonex/usePhoneX'

import {OwnerPanel} from './OwnerPanel'

export function PhoneXOwnerScreen() {
  const {did, accessJwt, isOwner, refresh} = usePhoneX()
  return (
    <View style={{flex: 1}}>
      <OwnerPanel
        did={did}
        accessJwt={accessJwt}
        isOwner={isOwner}
        onClaimed={refresh}
      />
    </View>
  )
}
