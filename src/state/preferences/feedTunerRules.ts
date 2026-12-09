import {FeedTuner, type FeedTunerFn} from '#/lib/api/feed-manip'

export type FeedTunerOptions = {
  contentLanguages: string[]
  hideReposts?: boolean
  hideReplies?: boolean
  hideQuotePosts?: boolean
  userDid?: string
}

/** Rules only — no React/RN imports so they can be unit-tested. */
export function feedTunersFor(
  feedDesc: string,
  opts: FeedTunerOptions,
): FeedTunerFn[] {
  if (feedDesc.startsWith('author')) {
    if (
      feedDesc.endsWith('|posts_with_replies') ||
      feedDesc.endsWith('|posts_and_replies_only')
    ) {
      // Older AppViews may return reposts for the new filter.
      return [FeedTuner.removeReposts]
    }
  }
  if (feedDesc.startsWith('feedgen')) {
    return [
      // الردود لا تظهر كمنشورات في «اكتشاف» أبدًا، ولا حتى ردود المستخدم
      // على نفسه: مكانها شاشة التعليقات.
      FeedTuner.removeAllReplies,
      FeedTuner.preferredLangOnly(opts.contentLanguages),
      FeedTuner.removeMutedThreads,
    ]
  }
  if (feedDesc === 'phonex|phone') {
    return [FeedTuner.removeAllReplies, FeedTuner.removeMutedThreads]
  }
  if (feedDesc === 'following' || feedDesc.startsWith('list')) {
    const feedTuners = [FeedTuner.removeOrphans]

    if (opts.hideReposts) {
      feedTuners.push(FeedTuner.removeReposts)
    }
    if (opts.hideReplies) {
      feedTuners.push(FeedTuner.removeReplies)
    } else {
      feedTuners.push(
        FeedTuner.followedRepliesOnly({userDid: opts.userDid || ''}),
      )
    }
    if (opts.hideQuotePosts) {
      feedTuners.push(FeedTuner.removeQuotePosts)
    }
    feedTuners.push(FeedTuner.dedupThreads)
    feedTuners.push(FeedTuner.removeMutedThreads)

    return feedTuners
  }
  return []
}
