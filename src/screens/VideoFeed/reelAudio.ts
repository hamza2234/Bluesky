import {type VideoPlayer} from 'expo-video'

/**
 * سجل كل مشغّلات الريلز الحيّة. وحدة منفصلة عن الشاشة كي تبقى قواعد كتم
 * الصوت قابلة للاختبار بلا تحميل واجهة كاملة.
 */
const allPlayers = new Set<VideoPlayer>()

export function registerReelPlayer(p: VideoPlayer) {
  allPlayers.add(p)
}

export function unregisterReelPlayer(p: VideoPlayer) {
  allPlayers.delete(p)
}

export function pauseAllReels() {
  allPlayers.forEach(p => {
    try {
      p.pause()
    } catch {}
  })
}

/**
 * قرار التشغيل في مكان واحد: لا صوت إلا للشاشة المرئية حاليًا، ولا للمقطع
 * المحجوب. كل استدعاءات play() تمر من هنا.
 */
export function shouldPlayReel({
  focused,
  moderated,
}: {
  focused: boolean
  moderated: boolean
}) {
  return focused && !moderated
}
