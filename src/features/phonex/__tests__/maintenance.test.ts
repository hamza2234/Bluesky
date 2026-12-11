import {MaintenanceBuffer, searchMaintenance} from '../maintenance'

type Post = {
  uri: string
  indexedAt: string
  record: {text: string; createdAt: string}
}

const post = (uri: string, text: string, createdAt: string): Post => ({
  uri,
  indexedAt: createdAt,
  record: {text, createdAt},
})

type Call = {q: string; sort?: string; lang?: string; cursor?: string}

function fakeClient(pages: Record<string, Post[][]>) {
  const calls: Call[] = []
  const used: Record<string, number> = {}
  return {
    calls,
    client: {
      async call(_lex: unknown, params: Call) {
        calls.push(params)
        const list = pages[params.q] ?? [[]]
        const i = used[params.q] ?? 0
        used[params.q] = i + 1
        const posts = list[Math.min(i, list.length - 1)] ?? []
        return {posts, cursor: i + 1 < list.length ? `${params.q}:${i + 1}` : undefined}
      },
    },
  }
}

describe('maintenance search', () => {
  it('keeps only Arabic maintenance posts, newest first', async () => {
    const {client} = fakeClient({
      صيانة: [
        [
          post('a', 'مخطط شحن ايفون 11 كامل', '2026-12-01T10:00:00Z'),
          post('b', 'hello world repair', '2026-12-01T11:00:00Z'),
          post('c', 'صيانة شاشة سامسونج', '2026-12-01T12:00:00Z'),
          post('d', 'الطقس جميل اليوم', '2026-12-01T13:00:00Z'),
        ],
      ],
      مخطط: [[]],
      شحن: [[]],
      شاشة: [[]],
    })
    const res = await searchMaintenance(client as never, {
      queries: ['صيانة', 'مخطط', 'شحن', 'شاشة'],
    })
    expect(res.posts.map(p => p.uri)).toEqual(['c', 'a'])
    expect(res.exhausted).toBe(false)
  })

  it('asks the network for the latest Arabic posts', async () => {
    const {client, calls} = fakeClient({صيانة: [[]]})
    await searchMaintenance(client as never, {queries: ['صيانة']})
    expect(calls[0]).toMatchObject({q: 'صيانة', sort: 'latest', lang: 'ar'})
  })

  it('reports exhaustion when every query returns nothing', async () => {
    const {client} = fakeClient({صيانة: [[]], مخطط: [[]]})
    const res = await searchMaintenance(client as never, {
      queries: ['صيانة', 'مخطط'],
    })
    expect(res.posts).toEqual([])
    expect(res.exhausted).toBe(true)
  })

  it('survives a failing query and keeps the others', async () => {
    const client = {
      async call(_lex: unknown, params: Call) {
        if (params.q === 'صيانة') throw new Error('boom')
        return {posts: [post('x', 'مخطط بوردة شاومي', '2026-12-02T00:00:00Z')]}
      },
    }
    const res = await searchMaintenance(client as never, {
      queries: ['صيانة', 'مخطط'],
    })
    expect(res.posts.map(p => p.uri)).toEqual(['x'])
  })
})

describe('maintenance buffer', () => {
  it('serves pages from memory without hitting the network again', async () => {
    const {client, calls} = fakeClient({
      صيانة: [
        [
          post('1', 'مخطط شحن', '2026-12-01T10:00:00Z'),
          post('2', 'مخطط شحن', '2026-12-01T11:00:00Z'),
        ],
      ],
    })
    const buf = new MaintenanceBuffer(client as never)
    const first = await buf.take(1)
    expect(first.map(p => p.uri)).toEqual(['2'])
    const before = calls.length
    const second = await buf.take(1)
    expect(second.map(p => p.uri)).toEqual(['1'])
    expect(calls.length).toBe(before)
  })

  it('does not duplicate posts across fills', async () => {
    const same = [post('1', 'مخطط شحن', '2026-12-01T10:00:00Z')]
    const {client} = fakeClient({صيانة: [same], مخطط: [same]})
    const buf = new MaintenanceBuffer(client as never)
    await buf.take(10)
    const rest = await buf.take(10)
    expect(rest).toEqual([])
  })
})
