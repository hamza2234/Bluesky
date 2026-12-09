/* oxlint-disable typescript/no-explicit-any, typescript/no-unsafe-member-access, typescript/no-unsafe-argument, typescript/no-unsafe-assignment, typescript/require-await, typescript/no-unnecessary-type-assertion */
import {beforeEach, describe, expect, it, jest} from '@jest/globals'

import {PhoneFeedAPI} from '#/lib/api/feed/phone'

type Post = any

let seq = 0

function makePost(tag: string, extra: Record<string, unknown> = {}): Post {
  seq++
  return {
    uri: `at://did:plc:test/app.bsky.feed.post/${tag}-${seq}`,
    cid: `cid-${seq}`,
    author: {did: 'did:plc:test', handle: 'test.bsky.social'},
    record: {
      $type: 'app.bsky.feed.post',
      text: `${tag} #${seq}`,
      createdAt: new Date(2026, 0, 1, 0, 0, seq).toISOString(),
      langs: ['ar'],
      ...extra,
    },
    indexedAt: new Date(2026, 5, 1).toISOString(),
  }
}

function makeReply(tag: string): Post {
  return makePost(tag, {
    reply: {
      root: {uri: 'at://did:plc:test/app.bsky.feed.post/root', cid: 'root'},
      parent: {uri: 'at://did:plc:test/app.bsky.feed.post/parent', cid: 'p'},
    },
  })
}

type TagResult = {posts: Post[]; cursor?: string}

function makeClient(byTag: Record<string, TagResult>) {
  const calls: Array<{q: string; limit: number; cursor?: string}> = []
  const client = {
    call: async (
      _ns: unknown,
      params: {q: string; limit: number; cursor?: string},
    ) => {
      calls.push({q: params.q, limit: params.limit, cursor: params.cursor})
      const res = byTag[params.q] ?? {posts: []}
      return {posts: res.posts, cursor: res.cursor}
    },
  }
  return {client: client as any, calls}
}

let community: Post[] = []
const fetchMock = jest.fn(async (_url: string) => ({
  ok: true,
  json: async () => ({posts: community}),
}))

beforeEach(() => {
  community = []
  fetchMock.mockClear()
  ;(global as any).fetch = fetchMock
})

describe('PhoneFeedAPI', () => {
  it('merges several tags into one page so a refresh brings lots of posts', async () => {
    const calls: Array<{q: string; limit: number; cursor?: string}> = []
    // كل وسم يعيد ثلاث منشورات
    const tags = new Map<string, Post[]>()
    const api = new PhoneFeedAPI({
      client: {
        call: async (
          _ns: unknown,
          params: {q: string; limit: number; cursor?: string},
        ) => {
          calls.push({q: params.q, limit: params.limit, cursor: params.cursor})
          if (!tags.has(params.q)) {
            tags.set(
              params.q,
              [1, 2, 3].map(() => makePost(params.q)),
            )
          }
          return {posts: tags.get(params.q)!, cursor: `cur-${params.q}`}
        },
      } as any,
    })

    const page = await api.fetch({cursor: undefined, limit: 30})

    expect(calls.length).toBe(4)
    expect(new Set(calls.map(c => c.q)).size).toBe(4)
    expect(calls.every(c => c.limit === 30)).toBe(true)
    expect(page.feed.length).toBe(12)
    expect(page.cursor).toBeTruthy()
  })

  it('never returns replies, from the community feed or from search', async () => {
    community = [makePost('community'), makeReply('community')]
    const api = new PhoneFeedAPI({
      client: {
        call: async (_ns: unknown, params: {q: string}) => ({
          posts: [makePost(params.q), makeReply(params.q)],
          cursor: undefined,
        }),
      } as any,
    })

    const page = await api.fetch({cursor: undefined, limit: 30})

    expect(page.feed.length).toBeGreaterThan(0)
    for (const item of page.feed) {
      expect(item.post.record.reply).toBeUndefined()
    }
    const uris = page.feed.map(p => p.post.uri)
    expect(new Set(uris).size).toBe(uris.length)
  })

  it('refetches the community feed fresh on every pull to refresh', async () => {
    community = [makePost('community')]
    const {client} = makeClient({})
    const api = new PhoneFeedAPI({client})

    await api.fetch({cursor: undefined, limit: 30})
    await api.fetch({cursor: undefined, limit: 30})

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const urls = fetchMock.mock.calls.map(c => String(c[0]))
    expect(urls.every(u => u.includes('fresh=1'))).toBe(true)
  })

  it('starts from a different set of tags on the next refresh', async () => {
    // الاستعلام ينشئ نسخة جديدة من الـ API في كل تحديث
    const first = new PhoneFeedAPI({client: makeClient({}).client})
    const firstCalls = makeClient({})
    const apiA = new PhoneFeedAPI({client: firstCalls.client})
    await apiA.fetch({cursor: undefined, limit: 30})

    const secondCalls = makeClient({})
    const apiB = new PhoneFeedAPI({client: secondCalls.client})
    await apiB.fetch({cursor: undefined, limit: 30})

    const tagsA = new Set(firstCalls.calls.map(c => c.q))
    const tagsB = new Set(secondCalls.calls.map(c => c.q))
    expect([...tagsA].some(t => !tagsB.has(t))).toBe(true)
    expect(first).toBeTruthy()
  })

  it('continues each tag cursor on the next page', async () => {
    const calls: Array<{q: string; limit: number; cursor?: string}> = []
    const api = new PhoneFeedAPI({
      client: {
        call: async (
          _ns: unknown,
          params: {q: string; limit: number; cursor?: string},
        ) => {
          calls.push({q: params.q, limit: params.limit, cursor: params.cursor})
          return {posts: [makePost(params.q)], cursor: `next-${params.q}`}
        },
      } as any,
    })

    const first = await api.fetch({cursor: undefined, limit: 30})
    const firstTags = calls.map(c => c.q)
    calls.length = 0

    const second = await api.fetch({cursor: first.cursor, limit: 30})

    expect(calls.length).toBe(4)
    expect(calls.map(c => c.q).sort()).toEqual([...firstTags].sort())
    expect(calls.every(c => c.cursor === `next-${c.q}`)).toBe(true)
    expect(second.feed.length).toBe(4)
    expect(fetchMock).toHaveBeenCalledTimes(1) // الصفحة التالية لا تعيد جلب المجتمع
  })

  it('does not repeat a post that appears under two tags', async () => {
    const shared = makePost('shared')
    const api = new PhoneFeedAPI({
      client: {
        call: async (_ns: unknown, params: {q: string}) => ({
          posts: [shared, makePost(params.q)],
          cursor: undefined,
        }),
      } as any,
    })

    const page = await api.fetch({cursor: undefined, limit: 30})
    const uris = page.feed.map(p => p.post.uri)
    expect(uris.filter(u => u === shared.uri).length).toBe(1)
  })

  it('shows the real publish time, not the search index time', async () => {
    const created = '2025-03-04T05:06:07.000Z'
    community = [makePost('community', {createdAt: created})]
    const api = new PhoneFeedAPI({client: makeClient({}).client})

    const page = await api.fetch({cursor: undefined, limit: 30})
    expect(page.feed[0].post.indexedAt).toBe(created)
  })

  it('moves to the next tag batch instead of ending when a batch is empty', async () => {
    let calls = 0
    const api = new PhoneFeedAPI({
      client: {
        call: async (_ns: unknown, params: {q: string}) => {
          calls++
          // أول دفعة (٤ طلبات) فارغة، والثانية فيها منشور لكل وسم
          return {
            posts: calls <= 4 ? [] : [makePost(params.q)],
            cursor: undefined,
          }
        },
      } as any,
    })

    const page = await api.fetch({cursor: undefined, limit: 30})
    expect(calls).toBe(8)
    expect(page.feed.length).toBe(4)
  })
})
