export interface Lesson {
  id: string // "01".."25"
  number: number
  title: string
  note: string | null // "FAKE FINAL", "REVISION (Murphy)"
  murphyUnits: number[]
  murphyMiniTest: string | null
  readingPassages: string[]
  readingMiniTest: string | null
  destinationUnits: number[] // qo'lda biriktiriladi
  topic?: string // Definitions uchun lesson nomi
}

export interface DefinitionInput {
  word: string
  wordTranslation: string
  definition: string
  definitionTranslation: string
}

export interface Definition extends DefinitionInput {
  id: string
  lesson: number
  createdAt: number
}

export type DestinationSectionTitle =
  | 'Topic vocabulary'
  | 'Phrasal verbs'
  | 'Prepositional phrases'
  | 'Word formation'
  | 'Word patterns'

export interface DestinationUnit {
  id: string // "u03"
  unit: number
  title: string
  sections: DestinationSectionTitle[]
  lessons: number[]
}

export interface DestinationWord {
  id: string // "u03-s1-007"
  unit: number
  section: DestinationSectionTitle
  sectionIndex: number
  order: number
  word: string
  translation: string
  example: string
  exampleTranslation: string
  group: string | null // adjectives / verbs / nouns
  learned: boolean
}
