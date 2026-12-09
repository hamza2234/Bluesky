import {type VideoPlayer} from 'expo-video'
import {describe, expect, it, jest} from '@jest/globals'

import {
  pauseAllReels,
  registerReelPlayer,
  shouldPlayReel,
} from '#/screens/VideoFeed/reelAudio'

function fakePlayer() {
  const pause = jest.fn()
  const play = jest.fn()
  return {
    player: {pause, play} as unknown as VideoPlayer,
    pause,
    play,
  }
}

describe('reels audio', () => {
  it('never starts playback when the screen is not focused', () => {
    expect(shouldPlayReel({focused: false, moderated: false})).toBe(false)
  })

  it('never plays a moderated video even when focused', () => {
    expect(shouldPlayReel({focused: true, moderated: true})).toBe(false)
  })

  it('plays only when focused and not moderated', () => {
    expect(shouldPlayReel({focused: true, moderated: false})).toBe(true)
  })

  it('pauseAllReels silences every registered player', () => {
    const a = fakePlayer()
    const b = fakePlayer()
    registerReelPlayer(a.player)
    registerReelPlayer(b.player)

    pauseAllReels()

    expect(a.pause).toHaveBeenCalled()
    expect(b.pause).toHaveBeenCalled()
    expect(a.play).not.toHaveBeenCalled()
    expect(b.play).not.toHaveBeenCalled()
  })

  it('keeps silencing players registered after a first pause', () => {
    const late = fakePlayer()
    registerReelPlayer(late.player)
    pauseAllReels()
    expect(late.pause).toHaveBeenCalled()
  })
})
