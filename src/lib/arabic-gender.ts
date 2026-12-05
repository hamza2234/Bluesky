export type ArabicGender = 'male' | 'female' | 'unknown'

/**
 * Profiles expose free-form pronouns, not a gender field. Only use them when
 * they clearly indicate one grammatical gender; otherwise stay neutral rather
 * than risk misgendering someone.
 */
export function getArabicGender(pronouns?: string): ArabicGender {
  const value = (pronouns || '').toLowerCase()
  if (!value) return 'unknown'
  if (/(^|[\s/,(])(هي|أنثى|انثى|she|her|hers)(?=$|[\s/),])/.test(value)) {
    return 'female'
  }
  if (/(^|[\s/,(])(هو|ذكر|he|him|his)(?=$|[\s/),])/.test(value)) {
    return 'male'
  }
  return 'unknown'
}

export function followPhrase(gender: ArabicGender): string {
  if (gender === 'female') return 'تابعتك'
  if (gender === 'male') return 'تابعك'
  return 'من متابعيك الآن'
}

export function followBackPhrase(gender: ArabicGender): string {
  if (gender === 'female') return 'تابعتك مرة أخرى'
  if (gender === 'male') return 'تابعك مرة أخرى'
  return 'من متابعيك مجددًا'
}

export function verifiedPhrase(gender: ArabicGender): string {
  if (gender === 'female') return 'وثّقتك'
  if (gender === 'male') return 'وثّقك'
  return 'تم توثيقك'
}
