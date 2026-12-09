import {type UseSiftReturn} from '@bsky.app/sift'

import {type com} from '#/lexicons'

export type HandleSuggestionsProps = {
  suggestions: com.atproto.temp.checkHandleAvailability.Suggestion[]
  onSelect: (
    suggestion: com.atproto.temp.checkHandleAvailability.Suggestion,
  ) => void
  /**
   * Web only: the Sift instance shared with the handle input. It carries the
   * anchor/positioning refs and keyboard bindings for the floating dropdown.
   * Ignored on native, which renders the suggestions inline.
   */
  sift: UseSiftReturn
}

/**
 * الاقتراح يظهر للمستخدم باسم مختصر بلا نطاق الشبكة (bsky.social)، كما لا
 * يُعرض النطاق في أي مكان آخر من التطبيق.
 */
export function shortHandle(handle: string): string {
  return handle.replace(/\.bsky\.social$/i, '')
}
