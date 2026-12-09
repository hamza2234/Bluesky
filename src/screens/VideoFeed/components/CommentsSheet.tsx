import {useMemo} from 'react'
import {View} from 'react-native'
import {type ModerationDecision} from '@bsky/sdk/moderation'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {useLingui} from '@lingui/react/macro'
import {Trans} from '@lingui/react/macro'

import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {makeProfileLink} from '#/lib/routes/links'
import {useIsRTL} from '#/lib/rtl'
import {useCurrentAccountProfile} from '#/state/queries/useCurrentAccountProfile'
import {type ThreadItem, usePostThread} from '#/state/queries/usePostThread'
import {PostMeta} from '#/view/com/util/PostMeta'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Button} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'
import {type app} from '#/lexicons'
import {postTimestamp} from '#/lib/strings/time'

type ThreadPost = Extract<ThreadItem, {type: 'threadPost'}>

export function ReelsCommentsSheet({
  control,
  post,
}: {
  control: Dialog.DialogControlProps
  post: app.bsky.feed.defs.PostView
}) {
  const t = useTheme()
  const isRTL = useIsRTL()
  const {t: l} = useLingui()
  const thread = usePostThread({anchor: post.uri})
  const {openComposer} = useOpenComposer()
  const profile = useCurrentAccountProfile()

  const comments = useMemo(
    () =>
      thread.data.items.filter(
        (item): item is ThreadPost =>
          item.type === 'threadPost' && item.depth > 0,
      ),
    [thread.data.items],
  )

  const replyTo = (target: app.bsky.feed.defs.PostView) => {
    const record = target.record as app.bsky.feed.post.Main
    control.close(() => {
      openComposer({
        replyTo: {
          uri: target.uri,
          cid: target.cid,
          text: record.text,
          author: target.author,
          embed: target.embed,
          langs: record.langs,
        },
        onPostSuccess: data => {
          if (data?.replyToUri && data.posts.length) {
            thread.actions.insertReplies(data.replyToUri, data.posts)
          }
        },
        logContext: 'PostReply',
      })
    })
  }

  return (
    <Dialog.Outer control={control} nativeOptions={{fullHeight: true}}>
      <Dialog.Handle />
      <Dialog.InnerFlatList
        data={comments}
        keyExtractor={(item: ThreadPost) => item.uri}
        contentContainerStyle={[a.pb_4xl]}
        ListHeaderComponent={
          <View
            style={[a.px_lg, a.py_md, a.border_b, t.atoms.border_contrast_low]}>
            <Text style={[a.text_lg, a.font_bold]}>
              <Trans>Replies</Trans>
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={[a.px_lg, a.py_4xl, a.align_center]}>
            <Text style={[t.atoms.text_contrast_medium, a.text_md]}>
              <Trans>No replies yet</Trans>
            </Text>
          </View>
        }
        renderItem={({item}: {item: ThreadPost}) => (
          <CommentRow item={item} onReply={replyTo} />
        )}
        footer={
          <View
            style={[
              a.flex_row,
              a.align_center,
              a.gap_sm,
              a.px_lg,
              a.py_sm,
              a.border_t,
              t.atoms.bg,
              t.atoms.border_contrast_low,
            ]}>
            <UserAvatar
              size={32}
              avatar={profile?.avatar}
              type={profile?.associated?.labeler ? 'labeler' : 'user'}
            />
            <Button
              label={l`Write your reply`}
              onPress={() => replyTo(post)}
              style={[
                a.flex_1,
                a.rounded_full,
                t.atoms.bg_contrast_25,
                a.px_md,
                a.py_sm,
                isRTL && {alignItems: 'flex-end'},
              ]}>
              {({pressed}) => (
                <Text
                  style={[
                    a.text_md,
                    t.atoms.text_contrast_medium,
                    {opacity: pressed ? 0.6 : 1},
                  ]}>
                  <Trans>Write your reply</Trans>
                </Text>
              )}
            </Button>
          </View>
        }
      />
    </Dialog.Outer>
  )
}

function CommentRow({
  item,
  onReply,
}: {
  item: ThreadPost
  onReply: (post: app.bsky.feed.defs.PostView) => void
}) {
  const t = useTheme()
  const isRTL = useIsRTL()
  const {t: l} = useLingui()
  const post = item.value.post
  const moderation: ModerationDecision = item.moderation
  const richText = useMemo(
    () =>
      new RichTextAPI({
        text: post.record.text,
        facets: post.record.facets,
      }),
    [post.record],
  )
  const href = makeProfileLink(post.author, 'post', post.uri.split('/').pop()!)

  return (
    <View
      style={[
        a.flex_row,
        a.gap_sm,
        a.px_lg,
        a.py_sm,
        a.border_b,
        t.atoms.border_contrast_low,
      ]}>
      <UserAvatar
        size={36}
        avatar={post.author.avatar}
        type={post.author.associated?.labeler ? 'labeler' : 'user'}
      />
      <View style={[a.flex_1]}>
        <PostMeta
          author={post.author}
          moderation={moderation}
          timestamp={postTimestamp(post)}
          postHref={href}
          linkDisabled
        />
        <RichText
          value={richText}
          style={[
            a.text_md,
            a.pt_2xs,
            isRTL && {textAlign: 'right', writingDirection: 'rtl'},
          ]}
        />
        <View style={[a.flex_row, a.pt_xs]}>
          <Button label={l`Reply`} onPress={() => onReply(post)} hitSlop={8}>
            {({pressed}) => (
              <Text
                style={[
                  a.text_sm,
                  a.font_semi_bold,
                  t.atoms.text_contrast_medium,
                  {opacity: pressed ? 0.6 : 1},
                ]}>
                <Trans>Reply</Trans>
              </Text>
            )}
          </Button>
        </View>
      </View>
    </View>
  )
}
