import {JSDOM} from 'jsdom'

import {buildViewerHtml} from '../viewer-html'

type Rect = {left: number; top: number; width: number; height: number}
type FakePage = {
  getViewport(opts: {scale: number}): {
    width: number
    height: number
    scale: number
  }
  render(args: {canvasContext: unknown; viewport: {scale: number}}): {
    promise: Promise<void>
  }
}

const num = (v: string | undefined) =>
  Number((/^(\d+(?:\.\d+)?)px$/.exec(String(v || '')) || [0, 0])[1])

/* jsdom لا يحسب التخطيط: نُعطي العناصر مقاساتها من أنماطها المضمّنة. */
function installLayout(win: Record<string, unknown>, sw: number, sh: number) {
  const proto = (win.HTMLElement as {prototype: Record<string, unknown>})
    .prototype
  const size = (el: {id?: string; style?: {width?: string; height?: string}}) =>
    el.id === 'stage'
      ? {w: sw, h: sh}
      : {w: num(el.style?.width), h: num(el.style?.height)}
  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get(this: {id?: string; style?: {width?: string}}) {
      return size(this).w
    },
  })
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get(this: {id?: string; style?: {height?: string}}) {
      return size(this).h
    },
  })
  Object.defineProperty(proto, 'clientWidth', {
    configurable: true,
    get(this: {id?: string; style?: {width?: string}}) {
      return size(this).w
    },
  })
  Object.defineProperty(proto, 'clientHeight', {
    configurable: true,
    get(this: {id?: string; style?: {height?: string}}) {
      return size(this).h
    },
  })
  Object.defineProperty(proto, 'getBoundingClientRect', {
    configurable: true,
    value(this: {id?: string; style?: {width?: string; height?: string}}) {
      const {w, h} = size(this)
      const r: Rect = {left: 0, top: 0, width: w, height: h}
      return {...r, x: 0, y: 0, right: w, bottom: h}
    },
  })
}

function mount(sw: number, sh: number, dpr = 3) {
  const dom = new JSDOM(buildViewerHtml('https://example.test/f/abc', ''), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      const win = window as unknown as Record<string, unknown>
      Object.defineProperty(win, 'innerWidth', {value: sw, configurable: true})
      Object.defineProperty(win, 'innerHeight', {value: sh, configurable: true})
      Object.defineProperty(win, 'devicePixelRatio', {
        value: dpr,
        configurable: true,
      })
      win.visualViewport = {
        width: sw,
        height: sh,
        addEventListener() {},
      }
      win.ReactNativeWebView = {postMessage() {}}
      win.fetch = () => new Promise(() => {})
      installLayout(win, sw, sh)
      win.pdfjsLib = {
        getDocument: () => ({
          promise: Promise.resolve({numPages: 2, getPage: async () => null}),
        }),
      }
    },
  })
  const win = dom.window as unknown as Record<string, unknown> & {
    document: {createElement(t: string): HTMLElement}
    HTMLCanvasElement: {prototype: Record<string, unknown>}
  }
  win.HTMLCanvasElement.prototype.getContext = function (
    this: Record<string, unknown>,
  ) {
    return {canvas: this, translate() {}, drawImage() {}, clearRect() {}}
  } as unknown as (t: string) => unknown
  const engine = win.__engine as {
    content: HTMLElement
    setScale(v: number): void
    fit(): void
    settle(): void
  }
  const tile = win.__tile as {
    pages: unknown[]
    renderTile(i: number): void
    showPdf(buf: ArrayBuffer): void
    renderVisible(q: number): void
  }
  const addPage = (cssW: number, cssH: number) => {
    const wrap = win.document.createElement('div')
    wrap.className = 'page'
    wrap.style.width = cssW + 'px'
    wrap.style.height = cssH + 'px'
    const cv = win.document.createElement('canvas')
    cv.style.width = cssW + 'px'
    cv.style.height = cssH + 'px'
    wrap.appendChild(cv)
    engine.content.appendChild(wrap)
    return {wrap, cv}
  }
  return {engine, tile, addPage, win}
}

type RenderCall = {scale: number; w: number; h: number}

function fakePage(cssW: number, cssH: number, calls: RenderCall[]) {
  const page: FakePage = {
    getViewport: ({scale}) => ({
      width: cssW * scale,
      height: cssH * scale,
      scale,
    }),
    render: ({canvasContext, viewport}) => {
      const cv = (canvasContext as {canvas: {width: number; height: number}})
        .canvas
      calls.push({scale: viewport.scale, w: cv.width, h: cv.height})
      return {promise: Promise.resolve()}
    },
  }
  return page
}

describe('viewer tile rendering', () => {
  it('renders a tile at device resolution when zoomed in', () => {
    const {engine, tile, addPage} = mount(360, 780, 3)
    const {wrap, cv} = addPage(1125, 2436)
    const calls: RenderCall[] = []
    const page = fakePage(1125, 2436, calls)
    tile.pages.push({
      page,
      canvas: cv,
      wrap,
      cssW: 1125,
      cssH: 2436,
      renderedQuality: 0.5,
      rendering: false,
      tiling: false,
      tile: null,
    })
    engine.setScale(2)
    tile.renderTile(0)
    /* 2× تكبير × كثافة 3 = 6 بكسل جهاز لكل نقطة صفحة. */
    expect(calls).toHaveLength(1)
    expect(calls[0].scale).toBeCloseTo(6, 1)
    /* البلاطة تغطي المنطقة المرئية وحدها لا الصفحة كلها. */
    expect(calls[0].h).toBeLessThan(2436 * 6)
  })

  it('skips the tile when the base canvas is already sharp enough', () => {
    const {engine, tile, addPage} = mount(360, 780, 3)
    const {wrap, cv} = addPage(1125, 2436)
    const calls: RenderCall[] = []
    const page = fakePage(1125, 2436, calls)
    tile.pages.push({
      page,
      canvas: cv,
      wrap,
      cssW: 1125,
      cssH: 2436,
      renderedQuality: 3,
      rendering: false,
      tiling: false,
      tile: null,
    })
    engine.setScale(0.4)
    tile.renderTile(0)
    expect(calls).toHaveLength(0)
  })

  it('caps the tile pixels so memory stays bounded', () => {
    const {engine, tile, addPage} = mount(360, 780, 3)
    const {wrap, cv} = addPage(1125, 2436)
    const calls: RenderCall[] = []
    const page = fakePage(1125, 2436, calls)
    tile.pages.push({
      page,
      canvas: cv,
      wrap,
      cssW: 1125,
      cssH: 2436,
      renderedQuality: 0.5,
      rendering: false,
      tiling: false,
      tile: null,
    })
    /* تكبير 64× يطلب 192 بكسل/نقطة: تُخفَّض لتبقى البلاطة ضمن الحد. */
    engine.setScale(64)
    tile.renderTile(0)
    expect(calls).toHaveLength(1)
    expect(calls[0].scale).toBeGreaterThan(0)
    expect(Math.max(calls[0].w, calls[0].h)).toBeLessThanOrEqual(3072)
  })
})

describe('pdf page pipeline', () => {
  it('creates a page per document page and tiles only when zoomed past the base', async () => {
    const {engine, tile, win} = mount(360, 780, 3)
    const calls: RenderCall[] = []
    const page = fakePage(1125, 2436, calls)
    ;(win.pdfjsLib as {getDocument: () => unknown}).getDocument = () => ({
      promise: Promise.resolve({numPages: 2, getPage: async () => page}),
    })
    tile.showPdf(new ArrayBuffer(8))
    await new Promise(r => setTimeout(r, 50))
    expect(tile.pages.length).toBe(2)
    /* الصفحة الأساسية تُرسم فورًا بدقة الملاءمة. */
    expect(calls.length).toBeGreaterThan(0)
    const base = calls[0]
    expect(base.scale).toBeGreaterThan(0)
    expect(base.scale).toBeLessThan(2)
    /* عند الملاءمة لا حاجة لبلاطة: الأساسية تغطي دقة العرض. */
    engine.setScale(0.32)
    const before = calls.length
    tile.renderTile(0)
    expect(calls.length).toBe(before)
  })
})
