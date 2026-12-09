import {useCallback} from 'react'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {chatErrorMessage} from '#/lib/chat-errors'
import {useRequireEmailVerification} from '#/lib/hooks/useRequireEmailVerification'
import {type NavigationProp} from '#/lib/routes/types'
import {useGetConvoAvailabilityQuery} from '#/state/queries/messages/get-convo-availability'
import {useGetConvoForMembers} from '#/state/queries/messages/get-convo-for-members'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {Message_Stroke2_Corner0_Rounded as Message} from '#/components/icons/Message'
import * as Toast from '#/components/Toast'
import {useAnalytics} from '#/analytics'
import {type app} from '#/lexicons'

export function MessageProfileButton({
  profile,
}: {
  profile: app.bsky.actor.defs.ProfileViewDetailed
}) {
  const {_} = useLingui()
  const ax = useAnalytics()
  const navigation = useNavigation<NavigationProp>()
  const requireEmailVerification = useRequireEmailVerification()

  const {data: convoAvailability} = useGetConvoAvailabilityQuery(profile.did)
  const {mutate: initiateConvo} = useGetConvoForMembers({
    onSuccess: ({convo}) => {
      ax.metric('chat:open', {logContext: 'ProfileHeader'})
      navigation.navigate('MessagesConversation', {conversation: convo.id})
    },
    onError: error => {
      Toast.show(
        chatErrorMessage(error) ??
          _(
            msg`لا يمكن بدء المحادثة. يجب المتابعة من الطرفين ورد المتابعة لغرض المراسلة.`,
          ),
        {type: 'error'},
      )
    },
  })

  const onPress = useCallback(() => {
    if (!convoAvailability?.canChat) {
      Toast.show(
        _(
          msg`لا يمكنك مراسلة هذا الشخص. يجب أن يتابعك أولًا لتتمكن من إرسال رسالة.`,
        ),
        {type: 'error'},
      )
      return
    }

    if (convoAvailability.convo) {
      ax.metric('chat:open', {logContext: 'ProfileHeader'})
      navigation.navigate('MessagesConversation', {
        conversation: convoAvailability.convo.id,
      })
    } else {
      ax.metric('chat:create', {logContext: 'ProfileHeader'})
      initiateConvo([profile.did])
    }
  }, [ax, navigation, profile.did, initiateConvo, convoAvailability])

  const wrappedOnPress = requireEmailVerification(onPress, {
    instructions: [
      <Trans key="message">
        Before you can message another user, you must first verify your email.
      </Trans>,
    ],
  })

  return (
    <Button
      accessibilityRole="button"
      testID="dmBtn"
      size="small"
      color="secondary"
      variant="solid"
      shape="round"
      label={_(msg`Message ${profile.handle}`)}
      style={[a.justify_center]}
      onPress={wrappedOnPress}>
      <ButtonIcon icon={Message} size="md" />
    </Button>
  )
}
