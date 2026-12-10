import {
  mergeModels,
  modelLines,
  normalizeModel,
  removeModel,
  splitModelLines,
} from './compat-edit'

describe('splitModelLines', () => {
  it('splits on newlines and keeps commas inside a name', () => {
    expect(splitModelLines('a7, 2020\nnote 8\r\n\n redmi 9 ')).toEqual([
      'a7, 2020',
      'note 8',
      'redmi 9',
    ])
  })

  it('drops empty input', () => {
    expect(splitModelLines('   ')).toEqual([])
  })
})

describe('mergeModels', () => {
  it('adds only new models and dedupes normalized forms', () => {
    expect(mergeModels(['Note 8'], ['note-8', 'Note 9', '  '])).toEqual([
      'Note 8',
      'Note 9',
    ])
  })

  it('keeps the original text of existing models', () => {
    expect(mergeModels(['SM-A505F'], ['sm a505f', 'A505'])).toEqual([
      'SM-A505F',
      'A505',
    ])
  })
})

describe('removeModel', () => {
  it('removes one model and leaves the rest', () => {
    expect(removeModel(['A', 'B', 'C'], 'b')).toEqual(['A', 'C'])
  })

  it('returns an empty list when the last model goes', () => {
    expect(removeModel(['A'], 'a')).toEqual([])
  })
})

describe('modelLines', () => {
  it('joins one model per line', () => {
    expect(modelLines(['A', 'B'])).toBe('A\nB')
  })

  it('normalizes spacing and dashes', () => {
    expect(normalizeModel(' Note-8 Pro ')).toBe('note8pro')
  })
})
