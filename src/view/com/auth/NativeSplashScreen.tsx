import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'
import {View} from 'react-native'

import {useHaptics} from '#/lib/haptics'
import {Logo} from '#/view/icons/Logo'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'

export function NativeSplashScreen({
  onPressSignin,
  onPressCreateAccount,
}: {
  onPressSignin: () => void
  onPressCreateAccount: () => void
}) {
  const t = useTheme()
  const {_} = useLingui()
  const haptics = useHaptics()

  return (
    <View
      testID="signinOrCreateAccount"
      style={[a.flex_1, a.align_center, a.justify_center, a.px_xl]}>
      <View style={[a.align_center, {gap: 10, marginBottom: 56}]}>
        <Logo width={92} fill={t.palette.primary_500} />
        <Text
          style={[
            t.atoms.text,
            {fontSize: 40, fontWeight: '800', letterSpacing: 1, marginTop: 6},
          ]}>
          PhoneX
        </Text>
        <Text
          style={[
            t.atoms.text_contrast_medium,
            {fontSize: 15, textAlign: 'center'},
          ]}>
          توافقات الهواتف ومخططات الصيانة
        </Text>
      </View>

      <View style={[a.gap_md, {width: '100%', maxWidth: 360}]}>
        <Button
          testID="createAccountButton"
          onPress={() => {
            onPressCreateAccount()
            haptics.tap()
          }}
          label={_(msg`Create new account`)}
          accessibilityHint={_(msg`Opens flow to create a new PhoneX account`)}
          size="large"
          color="primary">
          <ButtonText>
            <Trans>Create account</Trans>
          </ButtonText>
        </Button>

        <Button
          testID="signInButton"
          onPress={() => {
            onPressSignin()
            haptics.tap()
          }}
          label={_(msg`Sign in`)}
          accessibilityHint={_(
            msg`Opens flow to sign in to your existing PhoneX account`,
          )}
          size="large"
          color="secondary">
          <ButtonText>
            <Trans>Sign in</Trans>
          </ButtonText>
        </Button>
      </View>
    </View>
  )
}
