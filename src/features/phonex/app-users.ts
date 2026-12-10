/**
 * حسابات مستخدمي فون إكس المعروفين.
 *
 * تُقرأ منشوراتهم من Bluesky مباشرة عبر `app.bsky.feed.getAuthorFeed`، بلا أي
 * خادم وسيط. أضف معرّف الحساب (DID) هنا ليدخل في طبقة «مستخدمي التطبيق» التي
 * تظهر أول الخلاصة.
 */
export const PHONEX_USER_DIDS: string[] = [
  'did:plc:22ndd5xanonqioppubmdgxi4', // alopjf56.bsky.social
  'did:plc:l3sgyr5pabthxinfj3twntai', // hamza544.bsky.social
  'did:plc:spug5lk2bux6qipzz4sthddr', // mahmuod89.bsky.social
  'did:plc:gqbrsb2cdeaz5ybuo3kk7vs7', // joedudekjd.bsky.social
  'did:plc:yds3cf6uhwxmpq6kjgqfkrrc', // balengo.bsky.social
  'did:plc:xtpfu6mswicefxo6aq427per', // jartitameteneis.bsky.social
]

/**
 * قائمة Bluesky عامة لمستخدمي التطبيق (اختياري).
 *
 * إن ضبطتها، تُقرأ منشورات كل أعضاء القائمة بطلب واحد عبر
 * `app.bsky.feed.getListFeed` بدل قراءة كل حساب على حدة، ويمكن تحديث القائمة
 * من داخل Bluesky دون تحديث التطبيق.
 */
export const PHONEX_USERS_LIST: string | null = null
