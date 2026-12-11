import {JSDOM} from 'jsdom'

import {buildViewerHtml} from '../viewer-html'

type El = {
  id?: string
  style: {width?: string; height?: string; display?: string}
  children?: ArrayLike<El>
  appendChild(child: El): void
}

type Engine = {
  content: El
  fit(): void
  settle(): void
  diag(tag: string): void
  setFitMode(mode: string): void
}

type Fit = {
  W: number
  H: number
  cw: number
  ch: number
  pw: number
  ph: number
  s: number
  right: number
  bottom: number
}

const num = (v: string | undefined) =>
  Math.round(Number((/^(\d+(?:\.\d+)?)px$/.exec(String(v || '')) || [0, 0])[1]))

/* jsdom لا يحسب التخطيط: نحاكي عمودًا (العرض = أكبر ابن، الارتفاع = المجموع). */
function widthOf(el: El): number {
  const own = num(el.style && el.style.width)
  if (own) return own
  let max = 0
  const kids = el.children
  for (let i = 0; kids && i < kids.length; i++) max = Math.max(max, widthOf(kids[i]))
  return max
}

function heightOf(el: El): number {
  const own = num(el.style && el.style.height)
  if (own) return own
  let sum = 0
  const kids = el.children
  for (let i = 0; kids && i < kids.length; i++) sum += heightOf(kids[i])
  return sum
}

function installLayout(win: Record<string, unknown>, screenW: number, screenH: number) {
  const proto = (win.HTMLElement as {prototype: Record<string, unknown>}).prototype
  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get(this: El) {
      return widthOf(this)
    },
  })
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get(this: El) {
      return heightOf(this)
    },
  })
  Object.defineProperty(proto, 'clientWidth', {
    configurable: true,
    get(this: El) {
      return this.id === 'stage' ? screenW : 0
    },
  })
  Object.defineProperty(proto, 'clientHeight', {
    configurable: true,
    get(this: El) {
      return this.id === 'stage' ? screenH : 0
    },
  })
  Object.defineProperty(proto, 'getBoundingClientRect', {
    configurable: true,
    value(this: El) {
      const w = widthOf(this)
      const h = heightOf(this)
      return {x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, width: w, height: h}
    },
  })
}

function mount(screenW: number, screenH: number) {
  const messages: string[] = []
  const dom = new JSDOM(buildViewerHtml('https://example.test/f/abc', 'wm'), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      const win = window as unknown as Record<string, unknown>
      Object.defineProperty(win, 'innerWidth', {value: screenW, configurable: true})
      Object.defineProperty(win, 'innerHeight', {value: screenH, configurable: true})
      win.visualViewport = {width: screenW, height: screenH, addEventListener() {}}
      win.ReactNativeWebView = {postMessage: (m: string) => messages.push(m)}
      win.fetch = () => new Promise(() => {})
      installLayout(win, screenW, screenH)
    },
  })
  const win = dom.window as unknown as Record<string, unknown>
  const doc = win.document as {
    createElement(tag: string): El & {className: string}
  }
  const E = win.__engine as Engine
  const addPage = (cssW: number, cssH: number) => {
    const wrap = doc.createElement('div')
    wrap.className = 'page'
    const cv = doc.createElement('canvas')
    cv.style.width = cssW + 'px'
    cv.style.height = cssH + 'px'
    cv.style.display = 'block'
    wrap.appendChild(cv)
    E.content.appendChild(wrap)
  }
  const fit = (): Fit => {
    E.setFitMode('page')
    E.fit()
    E.settle()
    E.diag('t')
    const line = messages.filter(m => m.startsWith('fit:')).pop()
    if (!line) throw new Error('no fit diag')
    return JSON.parse(line.slice(4)) as Fit
  }
  return {addPage, fit}
}

describe('viewer fit', () => {
  const screens: Array<[number, number]> = [
    [360, 780],
    [320, 640],
    [412, 915],
    [780, 360],
  ]
  const contents: Array<[number, number]> = [
    [3370, 2384],
    [2384, 3370],
    [595, 842],
    [2400, 1200],
    [200, 100],
  ]

  for (const [sw, sh] of screens) {
    for (const [cw, ch] of contents) {
      it(`fits ${cw}x${ch} inside ${sw}x${sh}`, () => {
        const {addPage, fit} = mount(sw, sh)
        addPage(cw, ch)
        const f = fit()
        expect(f.s).toBeGreaterThan(0)
        /* الصفحة كاملة داخل الشاشة: لا قصّ أفقي ولا رأسي. */
        expect(f.pw * f.s).toBeLessThanOrEqual(f.W + 1)
        expect(f.ph * f.s).toBeLessThanOrEqual(f.H + 1)
        expect(f.right).toBeLessThanOrEqual(f.W + 1)
        expect(f.bottom).toBeLessThanOrEqual(f.H + 1)
        expect(f.right).toBeGreaterThanOrEqual(0)
        expect(f.bottom).toBeGreaterThanOrEqual(0)
        if (cw > sw) expect(f.s).toBeLessThan(1)
      })
    }
  }

  it('enlarges tiny content to fill the screen', () => {
    const {addPage, fit} = mount(360, 780)
    addPage(100, 200)
    const f = fit()
    expect(f.s).toBeGreaterThan(1)
    expect(f.pw * f.s).toBeLessThanOrEqual(f.W + 1)
  })
})
