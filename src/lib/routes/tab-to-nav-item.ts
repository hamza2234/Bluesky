import {type Events} from '#/analytics/metrics/types'

export type SharedNavTab =
  | 'Home'
  | 'Search'
  | 'Reels'
  | 'PhoneX'
  | 'Schematics'
  | 'Messages'
  | 'Notifications'
  | 'MyProfile'

export type SidebarTab =
  SharedNavTab | 'Atmosphere' | 'Feeds' | 'Lists' | 'Bookmarks' | 'Settings'

export const TAB_TO_NAV_ITEM: Record<
  SharedNavTab,
  Events['nav:click']['item']
> = {
  Home: 'home',
  Search: 'search',
  Reels: 'reels',
  PhoneX: 'phonex',
  Schematics: 'phonex',
  Messages: 'chat',
  Notifications: 'notifications',
  MyProfile: 'profile',
}
