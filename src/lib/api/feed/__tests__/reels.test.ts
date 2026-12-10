import {type app} from '#/lexicons'
import {hasVideo} from '../reels'

function postWithEmbed(embed: unknown) {
  return {
    $type: 'app.bsky.feed.defs#postView',
    uri: 'at://did:plc:alice/app.bsky.feed.post/1',
    cid: '1',
    author: {did: 'did:plc:alice', handle: 'alice.test'},
    record: {
      $type: 'app.bsky.feed.post',
      text: 'clip',
      createdAt: '2026-08-31T00:00:00.000Z',
    },
    embed,
    indexedAt: '2026-08-31T00:00:00.000Z',
  } as unknown as app.bsky.feed.defs.PostView
}

describe('hasVideo', () => {
  it('accepts a direct video embed', () => {
    expect(hasVideo(postWithEmbed({$type: 'app.bsky.embed.video#view'}))).toBe(
      true,
    )
  })

  it('accepts a record with media video embed', () => {
    expect(
      hasVideo(
        postWithEmbed({
          $type: 'app.bsky.embed.recordWithMedia#view',
          media: {$type: 'app.bsky.embed.video#view'},
        }),
      ),
    ).toBe(true)
  })

  it('rejects images and text-only posts', () => {
    expect(
      hasVideo(postWithEmbed({$type: 'app.bsky.embed.images#view'})),
    ).toBe(false)
    expect(hasVideo(postWithEmbed(undefined))).toBe(false)
  })
})
