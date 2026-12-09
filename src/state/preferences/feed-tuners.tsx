import {useMemo} from 'react'

import {type FeedDescriptor} from '../queries/post-feed'
import {usePreferencesQuery} from '../queries/preferences'
import {useSession} from '../session'
import {feedTunersFor} from './feedTunerRules'
import {useLanguagePrefs} from './languages'

export function useFeedTuners(feedDesc: FeedDescriptor) {
  const langPrefs = useLanguagePrefs()
  const {data: preferences} = usePreferencesQuery()
  const {currentAccount} = useSession()

  return useMemo(
    () =>
      feedTunersFor(feedDesc, {
        contentLanguages: langPrefs.contentLanguages,
        hideReposts: preferences?.feedViewPrefs.hideReposts,
        hideReplies: preferences?.feedViewPrefs.hideReplies,
        hideQuotePosts: preferences?.feedViewPrefs.hideQuotePosts,
        userDid: currentAccount?.did,
      }),
    [feedDesc, currentAccount, preferences, langPrefs],
  )
}
