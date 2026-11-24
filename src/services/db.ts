import { collection, doc, type CollectionReference, type DocumentReference } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'

/**
 * Hamma ma'lumot bitta umumiy yo'lda saqlanadi: users/me/...
 * Shunda istalgan qurilmadan (har biri o'z anonim uid'iga ega bo'lsa ham) bir xil ma'lumot chiqadi.
 */
export const ROOT = 'users/me'

export function userCol(name: string, ...rest: string[]): CollectionReference {
  return collection(firestore(), ROOT, name, ...rest)
}

export function userDoc(name: string, id: string, ...rest: string[]): DocumentReference {
  return doc(firestore(), ROOT, name, id, ...rest)
}

export const pad = (n: number, len = 2) => String(n).padStart(len, '0')
