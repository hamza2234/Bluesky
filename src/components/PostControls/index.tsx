import {memo, useMemo, useState} from 'react'
import {type StyleProp, View, type ViewStyle} from 'react-native'
import {type RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {CountWheel} from '#/lib/custom-animations/CountWheel'
import {AnimatedLikeIcon} from '#/lib/custom-animations/LikeIcon'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {type Shadow} from '#/state/cache/types'
import {
  usePostLikeMutationQueue,
  usePostRepostMutationQueue,
} from '#/state/queries/post'
import {useRequireAuth} from '#/state/session'
import {
  ProgressGuideAction,
  useProgressGuideControls,
} from '#/state/shell/progress-guide'
import {type ThreadItemPostNumbering} from '#/screens/PostThread/components/ThreadItemPostNumber'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Reply_Stroke2_Corner0_Rounded as Bubble} from '#/components/icons/Reply'
import {useFormatPostStatCount} from '#/components/PostControls/util'
import * as Skele from '#/components/Skeleton'
import * as Toast from '#/components/Toast'
import {useAnalytics} from '#/analytics'
import {useFeedItemFeedback} from '#/features/feedFeedback'
import {type app} from '#/lexicons'
import {BookmarkButton} from './BookmarkButton'
import {
  PostControlButton,
  PostControlButtonIcon,
  PostControlButtonText,
} from './PostControlButton'
import {RepostButton} from './RepostButton'
import {ShareMenuButton} from './ShareMenu'
import {postTimestamp} from '#/lib/strings/time'

let PostControls = ({
  big,
  post,
  record,
  richText,
  style,
  onPressReply,
  onPostReply,
  logContext,
  threadgateRecord,
  postNumbering,
}: {
  big?: boolean
  post: Shadow<app.bsky.feed.defs.PostView>
  record: app.bsky.feed.post.Main
  richText: RichTextAPI
  style?: StyleProp<ViewStyle>
  onPressReply: () => void
  onPostReply?: (postUri: string | undefined) => void
  logContext: 'FeedItem' | 'PostThreadItem' | 'Post' | 'ImmersiveVideo'
  threadgateRecord?: app.bsky.feed.threadgate.Main
  /** Where the post sits in its author's thread, for sharing it as an image. */
  postNumbering?: ThreadItemPostNumbering
  onShowLess?: (interaction: app.bsky.feed.defs.Interaction) => void
  variant?: 'compact' | 'normal' | 'large'
  forceGoogleTranslate?: boolean
  /** Feed/post surfaces render the options menu in the post header instead. */
}): React.ReactNode => {
  const ax = useAnalytics()
  const t = useTheme()
  const {t: l} = useLingui()
  const {openComposer} = useOpenComposer()
  const feedItem = useFeedItemFeedback()
  const {feedDescriptor} = feedItem
  const [queueLike, queueUnlike] = usePostLikeMutationQueue(
    post,
    feedItem.item?.via,
    feedDescriptor,
    logContext,
  )
  const [queueRepost, queueUnrepost] = usePostRepostMutationQueue(
    post,
    feedItem.item?.via,
    feedDescriptor,
    logContext,
  )
  const requireAuth = useRequireAuth()
  const {captureAction} = useProgressGuideControls()
  const isBlocked = Boolean(
    post.author.viewer?.blocking ||
    post.author.viewer?.blockedBy ||
    post.author.viewer?.blockingByList,
  )
  const replyDisabled = post.viewer?.replyDisabled
  const formatPostStatCount = useFormatPostStatCount()

  const [hasLikeIconBeenToggled, setHasLikeIconBeenToggled] = useState(false)

  const onPressToggleLike = async () => {
    if (isBlocked) {
      Toast.show(l`Cannot interact with a blocked user`, {
        type: 'warning',
      })
      return
    }

    const existingLike = post.viewer?.like
    try {
      setHasLikeIconBeenToggled(true)
      if (!existingLike) {
        feedItem.send('app.bsky.feed.defs#interactionLike')
        captureAction(ProgressGuideAction.Like)
        await queueLike()
      } else {
        await queueUnlike()
      }
    } catch (err) {
      const e = err as Error
      if (e?.name !== 'AbortError') {
        throw e
      }
    }
  }

  const onRepost = async () => {
    if (isBlocked) {
      Toast.show(l`Cannot interact with a blocked user`, {
        type: 'warning',
      })
      return
    }

    const existingRepost = post.viewer?.repost
    try {
      if (!existingRepost) {
        feedItem.send('app.bsky.feed.defs#interactionRepost')
        await queueRepost()
      } else {
        await queueUnrepost()
      }
    } catch (err) {
      const e = err as Error
      if (e?.name !== 'AbortError') {
        throw e
      }
    }
  }

  const onQuote = () => {
    if (isBlocked) {
      Toast.show(l`Cannot interact with a blocked user`, {
        type: 'warning',
      })
      return
    }

    feedItem.send('app.bsky.feed.defs#interactionQuote')
    ax.metric('post:clickQuotePost', {
      uri: post.uri,
      authorDid: post.author.did,
      logContext,
      feedDescriptor,
    })
    openComposer({
      quote: post,
      onPost: onPostReply,
      logContext: 'QuotePost',
    })
  }

  const onShare = () => {
    feedItem.send('app.bsky.feed.defs#interactionShare')
  }

  return (
    <View
      style={[
        a.w_full,
        a.flex_row,
        a.align_center,
        !big && a.pt_2xs,
        a.gap_xs,
        style,
      ]}>
      <PostControlButton
        testID="likeBtn"
        big={big}
        active={Boolean(post.viewer?.like)}
        activeColor={t.palette.pink}
        onPress={() => requireAuth(() => onPressToggleLike())}
        label={
          post.viewer?.like
            ? l({
                message: `Unlike (${plural(post.likeCount || 0, {
                  one: '# like',
                  other: '# likes',
                })})`,
                comment:
                  'Accessibility label for the like button when the post has been liked, verb followed by number of likes and noun',
              })
            : l({
                message: `Like (${plural(post.likeCount || 0, {
                  one: '# like',
                  other: '# likes',
                })})`,
                comment:
                  'Accessibility label for the like button when the post has not been liked, verb form followed by number of likes and noun form',
              })
        }>
        <AnimatedLikeIcon
          isLiked={Boolean(post.viewer?.like)}
          big={big}
          hasBeenToggled={hasLikeIconBeenToggled}
        />
        <CountWheel
          count={post.likeCount ?? 0}
          isToggled={Boolean(post.viewer?.like)}
          hasBeenToggled={hasLikeIconBeenToggled}
          renderCount={({count}) => (
            <PostControlButtonText testID="likeCount">
              {formatPostStatCount(count)}
            </PostControlButtonText>
          )}
        />
      </PostControlButton>

      <PostControlButton
        testID="replyBtn"
        big={big}
        onPress={
          !replyDisabled
            ? () =>
                requireAuth(() => {
                  ax.metric('post:clickReply', {
                    uri: post.uri,
                    authorDid: post.author.did,
                    logContext,
                    feedDescriptor,
                  })
                  onPressReply()
                })
            : undefined
        }
        label={l({
          message: `Reply (${plural(post.replyCount || 0, {
            one: '# reply',
            other: '# replies',
          })})`,
          comment:
            'Accessibility label for the reply button, verb form followed by number of replies and noun form',
        })}>
        <PostControlButtonIcon icon={Bubble} />
        {typeof post.replyCount !== 'undefined' && post.replyCount > 0 && (
          <PostControlButtonText>
            {formatPostStatCount(post.replyCount)}
          </PostControlButtonText>
        )}
      </PostControlButton>

      <RepostButton
        isReposted={!!post.viewer?.repost}
        repostCount={(post.repostCount ?? 0) + (post.quoteCount ?? 0)}
        onRepost={() => void onRepost()}
        onQuote={onQuote}
        big={big}
        embeddingDisabled={Boolean(post.viewer?.embeddingDisabled)}
      />

      <BookmarkButton post={post} big={big} logContext={logContext} />

      <View style={[a.flex_1, {minWidth: 12}]} />

      <ShareMenuButton
        testID="postShareBtn"
        post={post}
        big={big}
        record={record}
        richText={richText}
        timestamp={postTimestamp(post)}
        threadgateRecord={threadgateRecord}
        postNumbering={postNumbering}
        onShare={onShare}
        logContext={logContext}
      />
    </View>
  )
}
PostControls = memo(PostControls)
export {PostControls}

export function PostControlsSkeleton({
  big,
  style,
  variant,
}: {
  big?: boolean
  style?: StyleProp<ViewStyle>
  variant?: 'compact' | 'normal' | 'large'
}) {
  const {gtPhone} = useBreakpoints()

  const rowHeight = big ? 32 : 28
  const padding = 4
  const size = rowHeight - padding * 2

  const secondaryControlSpacingStyles = useSecondaryControlSpacingStyles({
    variant,
    big,
    gtPhone,
  })

  const itemStyles = {
    padding,
  }

  return (
    <Skele.Row
      style={[a.flex_row, a.justify_between, a.align_center, a.gap_md, style]}>
      <View style={[a.flex_row, a.flex_1, {maxWidth: 320}]}>
        <View
          style={[itemStyles, a.flex_1, a.align_start, {marginLeft: -padding}]}>
          <Skele.Pill blend size={size} />
        </View>

        <View style={[itemStyles, a.flex_1, a.align_start]}>
          <Skele.Pill blend size={size} />
        </View>

        <View style={[itemStyles, a.flex_1, a.align_start]}>
          <Skele.Pill blend size={size} />
        </View>
      </View>
      <View style={[a.flex_row, a.justify_end, secondaryControlSpacingStyles]}>
        <View style={itemStyles}>
          <Skele.Circle blend size={size} />
        </View>
        <View style={itemStyles}>
          <Skele.Circle blend size={size} />
        </View>
        <View style={itemStyles}>
          <Skele.Circle blend size={size} />
        </View>
      </View>
    </Skele.Row>
  )
}

function useSecondaryControlSpacingStyles({
  variant,
  big,
  gtPhone,
}: {
  variant?: 'compact' | 'normal' | 'large'
  big?: boolean
  gtPhone: boolean
}) {
  return useMemo(() => {
    let gap = 0 // default, we want `gap` to be defined on the resulting object
    if (variant !== 'compact') gap = a.gap_xs.gap
    if (big || gtPhone) gap = a.gap_sm.gap
    return {gap}
  }, [variant, big, gtPhone])
}
