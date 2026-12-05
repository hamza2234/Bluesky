import {useCallback, useMemo, useState} from 'react'
import {type StyleProp, StyleSheet, View, type ViewStyle} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {moderatePost, type ModerationDecision} from '@bsky/sdk/moderation'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {useNavigation} from '@react-navigation/native'
import {useQueryClient} from '@tanstack/react-query'

import {MAX_POST_LINES} from '#/lib/constants'
import {makeProfileLink} from '#/lib/routes/links'
import {type NavigationProp} from '#/lib/routes/types'
import {countLines} from '#/lib/strings/helpers'
import {
  POST_TOMBSTONE,
  type Shadow,
  usePostShadow,
} from '#/state/cache/post-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {unstableCacheProfileView} from '#/state/queries/profile'
import {Link} from '#/view/com/util/Link'
import {PostMeta} from '#/view/com/util/PostMeta'
import {PreviewableUserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, select, useTheme} from '#/alf'
import {
  GalleryBleed,
  maybeApplyGalleryOffsetStyles,
} from '#/components/images/Gallery'
import {ContentHider} from '#/components/moderation/ContentHider'
import {PostAlerts} from '#/components/moderation/PostAlerts'
import * as ReportDialogMetadataContext from '#/components/moderation/ReportDialog/ReportDialogMetadataContext'
import {Embed, PostEmbedViewContext} from '#/components/Post/Embed'
import {PostRepliedTo} from '#/components/Post/PostRepliedTo'
import {ShowMoreTextButton} from '#/components/Post/ShowMoreTextButton'
import {TranslatedPost} from '#/components/Post/Translated'
import {PostControls} from '#/components/PostControls'
import {PostMenuButton} from '#/components/PostControls/PostMenu'
import {RichText} from '#/components/RichText'
import {SubtleHover} from '#/components/SubtleHover'
import {app} from '#/lexicons'
import {
  useNoteLayout,
  usePostWidth,
  useUiStyle,
} from '#/storage/hooks/ui-preferences'
import * as bsky from '#/types/bsky'

export function Post({
  post,
  showReplyLine,
  hideTopBorder,
  style,
  onBeforePress,
}: {
  post: app.bsky.feed.defs.PostView
  showReplyLine?: boolean
  hideTopBorder?: boolean
  style?: StyleProp<ViewStyle>
  onBeforePress?: () => void
}) {
  const moderationOpts = useModerationOpts()
  const record = useMemo<app.bsky.feed.post.Main | undefined>(
    () =>
      bsky.matches(app.bsky.feed.post, post.record) ? post.record : undefined,
    [post],
  )
  const postShadowed = usePostShadow(post)
  const richText = useMemo(
    () =>
      record
        ? new RichTextAPI({
            text: record.text,
            facets: record.facets,
          })
        : undefined,
    [record],
  )
  const moderation = useMemo(
    () => (moderationOpts ? moderatePost(post, moderationOpts) : undefined),
    [moderationOpts, post],
  )
  if (postShadowed === POST_TOMBSTONE) {
    return null
  }
  if (record && richText && moderation) {
    return (
      <ReportDialogMetadataContext.Provider key={postShadowed.uri}>
        <PostInner
          post={postShadowed}
          record={record}
          richText={richText}
          moderation={moderation}
          showReplyLine={showReplyLine}
          hideTopBorder={hideTopBorder}
          style={style}
          onBeforePress={onBeforePress}
        />
      </ReportDialogMetadataContext.Provider>
    )
  }
  return null
}

function PostInner({
  post,
  record,
  richText,
  moderation,
  showReplyLine,
  hideTopBorder,
  style,
  onBeforePress: outerOnBeforePress,
}: {
  post: Shadow<app.bsky.feed.defs.PostView>
  record: app.bsky.feed.post.Main
  richText: RichTextAPI
  moderation: ModerationDecision
  showReplyLine?: boolean
  hideTopBorder?: boolean
  style?: StyleProp<ViewStyle>
  onBeforePress?: () => void
}) {
  const queryClient = useQueryClient()
  const navigation = useNavigation<NavigationProp>()
  const t = useTheme()
  const [limitLines, setLimitLines] = useState(
    () => countLines(richText?.text) >= MAX_POST_LINES,
  )
  const itemUrip = new AtUri(post.uri)
  const itemHref = makeProfileLink(post.author, 'post', itemUrip.rkey)
  let replyAuthorDid = ''
  if (record.reply) {
    const urip = new AtUri(record.reply.parent?.uri || record.reply.root.uri)
    replyAuthorDid = urip.hostname
  }

  const onPressReply = useCallback(() => {
    navigation.navigate('PostThread', {
      name: post.author.did,
      rkey: itemUrip.rkey,
    })
  }, [navigation, post.author.did, itemUrip.rkey])

  const onPressShowMore = useCallback(() => {
    setLimitLines(false)
  }, [setLimitLines])

  const onBeforePress = useCallback(() => {
    unstableCacheProfileView(queryClient, post.author)
    outerOnBeforePress?.()
  }, [queryClient, post.author, outerOnBeforePress])

  const [hover, setHover] = useState(false)
  const [noteLayout] = useNoteLayout()
  const [postWidth] = usePostWidth()
  const [uiStyle] = useUiStyle()
  const simplified = uiStyle !== 'complete'
  const performance = uiStyle === 'performance'
  const edgeToEdge = noteLayout === 'edge_to_edge'

  const menu = (
    <PostMenuButton
      testID="postDropdownBtn"
      post={post}
      record={record}
      richText={richText}
      timestamp={post.indexedAt}
      logContext="Post"
      forceGoogleTranslate={false}
    />
  )

  const meta = (
    <PostMeta
      author={post.author}
      moderation={moderation}
      timestamp={post.indexedAt}
      postHref={itemHref}
      action={menu}
    />
  )

  const body = (
    <ContentHider
      modui={moderation.ui('contentView')}
      style={styles.contentHider}
      childContainerStyle={styles.contentHiderChild}>
      <PostAlerts
        post={post}
        modui={moderation.ui('contentView')}
        style={[a.pb_xs]}
      />
      {richText.text ? (
        <View style={[a.mb_2xs]}>
          <RichText
            enableTags
            testID="postText"
            value={richText}
            numberOfLines={limitLines ? MAX_POST_LINES : undefined}
            style={[a.flex_1, a.text_md]}
            authorHandle={post.author.handle}
            shouldProxyLinks={true}
          />
          {limitLines && (
            <ShowMoreTextButton style={[a.text_md]} onPress={onPressShowMore} />
          )}
        </View>
      ) : undefined}
      {!simplified && <TranslatedPost hideTranslateLink post={post} />}
      {!performance && post.embed ? (
        <View
          style={[
            maybeApplyGalleryOffsetStyles('embed', {
              post,
              modui: moderation.ui('contentList'),
              additionalCauses: [],
            }),
            edgeToEdge && styles.edgeToEdgeEmbed,
          ]}>
          <Embed
            embed={post.embed}
            moderation={moderation}
            viewContext={PostEmbedViewContext.Feed}
            post={post}
          />
        </View>
      ) : null}
    </ContentHider>
  )

  const controls = (
    <PostControls
      post={post}
      record={record}
      richText={richText}
      onPressReply={onPressReply}
      logContext="Post"
      big
    />
  )

  const widthStyle =
    postWidth === 'narrow'
      ? styles.postNarrow
      : postWidth === 'wide'
        ? styles.postWide
        : postWidth === 'full'
          ? styles.postFull
          : undefined

  return (
    <GalleryBleed>
      <Link
        href={itemHref}
        style={[
          styles.outer,
          edgeToEdge && styles.outerEdgeToEdge,
          t.atoms.border_contrast_low,
          !hideTopBorder && a.border_t,
          widthStyle,
          style,
        ]}
        onBeforePress={onBeforePress}
        onPointerEnter={() => {
          setHover(true)
        }}
        onPointerLeave={() => {
          setHover(false)
        }}>
        <SubtleHover hover={hover} />
        {showReplyLine && (
          <View
            style={[
              styles.replyLine,
              {
                backgroundColor: select(t.name, {
                  light: t.palette.contrast_100,
                  dim: t.palette.contrast_200,
                  dark: t.palette.contrast_200,
                }),
              },
            ]}
          />
        )}
        {noteLayout === 'author_column' ? (
          <View style={styles.layout}>
            {!performance && (
              <View style={styles.layoutAvi}>
                <PreviewableUserAvatar
                  size={42}
                  profile={post.author}
                  moderation={moderation.ui('avatar')}
                  type={post.author.associated?.labeler ? 'labeler' : 'user'}
                />
              </View>
            )}
            <View
              style={[
                styles.layoutContent,
                edgeToEdge && styles.edgeToEdgeContent,
                maybeApplyGalleryOffsetStyles('meta', {
                  post,
                  modui: moderation.ui('contentList'),
                  additionalCauses: [],
                }),
              ]}>
              {meta}
              {!simplified && replyAuthorDid !== '' && (
                <PostRepliedTo parentAuthor={replyAuthorDid} />
              )}
              {body}
              {controls}
            </View>
          </View>
        ) : (
          <View
            style={[styles.layoutFull, edgeToEdge && styles.edgeToEdgeContent]}>
            <PostMeta
              author={post.author}
              moderation={moderation}
              timestamp={post.indexedAt}
              postHref={itemHref}
              showAvatar={!performance}
              avatarSize={42}
              action={menu}
            />
            {!simplified && replyAuthorDid !== '' && (
              <PostRepliedTo parentAuthor={replyAuthorDid} />
            )}
            {body}
            {controls}
          </View>
        )}
      </Link>
    </GalleryBleed>
  )
}

const styles = StyleSheet.create({
  outer: {
    paddingTop: 10,
    paddingRight: 15,
    paddingBottom: 5,
    paddingLeft: 10,
    cursor: 'pointer',
  },
  outerEdgeToEdge: {
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 6,
  },
  edgeToEdgeContent: {
    paddingLeft: 12,
    paddingRight: 12,
  },
  layout: {
    flexDirection: 'row',
    gap: 10,
  },
  layoutFull: {
    flex: 1,
  },
  layoutAvi: {
    paddingLeft: 8,
  },
  layoutContent: {
    flex: 1,
  },
  edgeToEdgeEmbed: {
    marginLeft: -12,
    marginRight: -12,
  },
  postNarrow: {
    width: '85%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  postWide: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  postFull: {
    width: '100%',
  },
  alert: {
    marginBottom: 6,
  },
  replyLine: {
    position: 'absolute',
    left: 36,
    top: 70,
    bottom: 0,
    borderLeftWidth: 2,
  },
  contentHider: {
    marginBottom: 2,
  },
  contentHiderChild: {
    marginTop: 6,
  },
})
