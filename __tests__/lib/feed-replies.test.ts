import {describe, expect, it} from '@jest/globals'

import {FeedTuner, FeedViewPostsSlice} from '#/lib/api/feed-manip'
import {feedTunersFor} from '#/state/preferences/feedTunerRules'
import {app} from '#/lexicons'

let seq = 0

function post(
  author: string,
  extra: Partial<app.bsky.feed.post.Main> = {},
): app.bsky.feed.defs.PostView {
  seq++
  return {
    uri: `at://${author}/app.bsky.feed.post/${seq}`,
    cid: `cid-${seq}`,
    author: {
      did: author as `did:${string}:${string}`,
      handle: `${author.split(':').pop()}.test`,
    },
    record: {
      $type: 'app.bsky.feed.post',
      text: `post ${seq}`,
      createdAt: new Date(
        Date.UTC(2026, 0, 1, 0, 0, seq),
      ).toISOString() as app.bsky.feed.post.Main['createdAt'],
      ...extra,
    },
    indexedAt: new Date(
      Date.UTC(2026, 0, 2),
    ).toISOString() as app.bsky.feed.defs.PostView['indexedAt'],
  }
}

function replyTo(author: string, rootAuthor = 'did:plc:root') {
  return post(author, {
    reply: {
      root: {uri: `at://${rootAuthor}/app.bsky.feed.post/1`, cid: 'r'},
      parent: {uri: `at://${rootAuthor}/app.bsky.feed.post/2`, cid: 'p'},
    },
  })
}

/** يبني شريحة كما تبنيها الخلاصة تمامًا: العنصر نفسه داخل items. */
function slice(
  postView: app.bsky.feed.defs.PostView,
  reason?: app.bsky.feed.defs.FeedViewPost['reason'],
): FeedViewPostsSlice {
  const feedPost: app.bsky.feed.defs.FeedViewPost = reason
    ? {post: postView, reason}
    : {post: postView}
  const s = new FeedViewPostsSlice(feedPost, new Map())
  s.items = [
    {
      post: postView,
      record: postView.record as app.bsky.feed.post.Main,
      postNumbering: undefined,
      parentAuthor: undefined,
      isParentBlocked: false,
      isParentNotFound: false,
    },
  ]
  return s
}

const ALICE = 'did:plc:alice'
const BOB = 'did:plc:bob'

const removeReplies = (slices: FeedViewPostsSlice[]) =>
  FeedTuner.removeAllReplies(new FeedTuner([]), slices, false)

describe('FeedTuner.removeAllReplies', () => {
  it('drops replies from other authors', () => {
    const kept = slice(post(ALICE))
    const reply = slice(replyTo(BOB))
    const out = removeReplies([kept, reply])
    expect(out.length).toBe(1)
    expect(out[0].isReply).toBe(false)
  })

  it('drops self-replies too, so a user thread never shows as a post', () => {
    const selfReply = slice(replyTo(ALICE, ALICE))
    expect(removeReplies([selfReply]).length).toBe(0)
  })

  it('keeps reposts of replies (the repost itself is a top-level post)', () => {
    const repost = slice(replyTo(BOB), {
      $type: 'app.bsky.feed.defs#reasonRepost',
      by: {
        did: ALICE as `did:${string}:${string}`,
        handle: 'alice.test',
      },
      indexedAt: new Date(
        Date.UTC(2026, 0, 3),
      ).toISOString() as app.bsky.feed.defs.PostView['indexedAt'],
    })
    const out = removeReplies([repost])
    expect(out.length).toBe(1)
    expect(out[0].isRepost).toBe(true)
  })

  it('keeps top-level posts untouched', () => {
    expect(removeReplies([slice(post(ALICE)), slice(post(BOB))]).length).toBe(2)
  })

  it('removes every reply from a mixed page', () => {
    const page = [
      slice(post(ALICE)),
      slice(replyTo(BOB)),
      slice(replyTo(ALICE, ALICE)),
      slice(post(BOB)),
    ]
    const out = removeReplies(page)
    expect(out.length).toBe(2)
    expect(out.every(s => !s.isReply)).toBe(true)
  })
})

describe('feedTunersFor wiring', () => {
  const opts = {contentLanguages: ['ar']}

  it('drops replies in the discover feed (feedgen)', () => {
    const tuners = feedTunersFor('feedgen|discover', opts)
    expect(tuners).toContain(FeedTuner.removeAllReplies)
  })

  it('drops replies in the phones feed (phonex|phone)', () => {
    const tuners = feedTunersFor('phonex|phone', opts)
    expect(tuners).toContain(FeedTuner.removeAllReplies)
  })

  it('leaves the following feed on the user preference', () => {
    const shown = feedTunersFor('following', opts)
    expect(shown).not.toContain(FeedTuner.removeAllReplies)
    expect(shown).not.toContain(FeedTuner.removeReplies)

    const hidden = feedTunersFor('following', {
      ...opts,
      hideReplies: true,
    })
    expect(hidden).toContain(FeedTuner.removeReplies)
  })
})
