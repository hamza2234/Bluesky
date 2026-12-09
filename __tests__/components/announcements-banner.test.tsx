import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals'
import {render, screen, waitFor} from '@testing-library/react-native'

import {
  AnnouncementsBanner,
  refreshAnnouncements,
} from '#/features/phonex/AnnouncementsBanner'
import {BASE} from '#/features/phonex/api'

jest.mock('#/alf', () => ({
  useTheme: () => ({name: 'dark'}),
}))

jest.mock('expo-image', () => ({
  Image: () => null,
}))

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({children}: {children?: unknown}) => children ?? null,
}))

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: () => Promise.resolve(null),
    setItem: () => Promise.resolve(),
  },
}))

const ad = {
  id: 'smoke1',
  title: 'إعلان تجريبي',
  subtitle: 'اختبار سريع للبانر',
  linkUrl: 'https://example.com',
  imageUrl: '/v1/ads/smoke1.png',
  active: true,
  order: 1,
  createdAt: 1700000000000,
}

const fetchMock = jest.fn((_url: string, _init?: unknown) =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ok: true, announcements: [ad]}),
  }),
)

beforeEach(() => {
  ;(globalThis as unknown as {fetch: unknown}).fetch = fetchMock
})

afterEach(() => {
  fetchMock.mockClear()
})

describe('AnnouncementsBanner', () => {
  it('shows the owner ad title and subtitle', async () => {
    render(<AnnouncementsBanner />)
    expect(await screen.findByText('إعلان تجريبي')).toBeTruthy()
    expect(screen.getByText('اختبار سريع للبانر')).toBeTruthy()
  })

  it('loads ads from the public endpoint and keeps image paths relative', async () => {
    const ads = await refreshAnnouncements()
    expect(ads).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/public/announcements'),
      expect.anything(),
    )
    // الخادم يعيد مساراً نسبياً؛ الشاشة تضيف BASE قبل العرض.
    expect(ads[0].imageUrl).toBe('/v1/ads/smoke1.png')
    expect(BASE.endsWith('/')).toBe(false)
  })

  it('renders nothing when the owner has no active ads', async () => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ok: true, announcements: []}),
      }),
    )
    const {toJSON} = render(<AnnouncementsBanner />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(toJSON()).toBeNull()
  })
})
