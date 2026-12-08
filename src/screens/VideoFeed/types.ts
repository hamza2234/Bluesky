import {type AuthorFilter} from '#/state/queries/post-feed'

/**
 * Kind of like `FeedDescriptor` but not
 */
export type VideoFeedSourceContext =
  | {
      type: 'feedgen'
      uri: string
      sourceInterstitial: 'discover' | 'explore' | 'none'
      initialPostUri?: string
      /**
       * Opened from the Following v2 fork of Home, which caches its feeds
       * under its own query key.
       */
      followingV2?: boolean
      /** Reels-style presentation with a vertical action rail. */
      mode?: 'reels'
    }
  | {
      type: 'author'
      did: string
      filter: AuthorFilter
      initialPostUri?: string
      mode?: 'reels'
    }
  | {
      /** ريلز الصيانة: نفس محرّك تغذية «هواتف» مع فلترة الفيديو فقط. */
      type: 'phonex'
      uri?: string
      sourceInterstitial?: 'discover' | 'explore' | 'none'
      initialPostUri?: string
      mode?: 'reels'
    }
