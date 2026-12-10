import {brandLabel, detectBrand, groupByBrand} from './brand-group'

describe('detectBrand', () => {
  it('detects Latin brand names and product lines', () => {
    expect(detectBrand('iPhone 16 Pro review')).toBe('apple')
    expect(detectBrand('Samsung Galaxy S25')).toBe('samsung')
    expect(detectBrand('redmi note 13')).toBe('xiaomi')
    expect(detectBrand('Pixel 9 camera')).toBe('google')
  })

  it('detects Arabic brand names', () => {
    expect(detectBrand('مراجعة سامسونج جالكسي')).toBe('samsung')
    expect(detectBrand('ايفون الجديد')).toBe('apple')
    expect(detectBrand('شاومي ريدمي')).toBe('xiaomi')
  })

  it('does not match inside longer words', () => {
    expect(detectBrand('microsoft surface')).toBe(null)
    expect(detectBrand('hello world')).toBe(null)
  })
})

describe('groupByBrand', () => {
  it('keeps same-brand posts together and preserves first-seen order', () => {
    const posts = [
      {text: 'apple one'},
      {text: 'samsung one'},
      {text: 'apple two'},
      {text: 'no brand here'},
      {text: 'samsung two'},
    ]
    expect(groupByBrand(posts, p => p.text).map(p => p.text)).toEqual([
      'apple one',
      'apple two',
      'samsung one',
      'samsung two',
      'no brand here',
    ])
  })
})

describe('brandLabel', () => {
  it('falls back to the raw key', () => {
    expect(brandLabel('apple')).toBe('Apple')
    expect(brandLabel('unknown')).toBe('unknown')
  })
})
