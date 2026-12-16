import { resolvePhotoSrc } from './api'
import esTehManis from './assets/menu/es-teh-manis.jpg'
import kopiSusu from './assets/menu/kopi-susu.jpg'
import nasiBakarAyam from './assets/menu/nasi-bakar-ayam.jpg'
import nasiBakarTongkol from './assets/menu/nasi-bakar-tongkol.jpg'
import sateAtiAmpela from './assets/menu/sate-ati-ampela.jpg'
import sateTelurPuyuh from './assets/menu/sate-telur-puyuh.jpg'
import sateUsusBakar from './assets/menu/sate-usus-bakar.jpg'
import tempeMendoan from './assets/menu/tempe-mendoan.jpg'
import wedangJaheSusu from './assets/menu/wedang-jahe-susu.jpg'
import type { MenuItem } from './types'

const BY_CODE: Record<string, string> = {
  'NB-001': nasiBakarAyam,
  'NB-002': nasiBakarTongkol,
  'ST-001': sateUsusBakar,
  'ST-002': sateTelurPuyuh,
  'ST-003': sateAtiAmpela,
  'GR-001': tempeMendoan,
  'MN-001': wedangJaheSusu,
  'MN-002': esTehManis,
  'MN-003': kopiSusu,
}

export function defaultMenuImageFor(item: Pick<MenuItem, 'code' | 'name'>): string | null {
  const byCode = BY_CODE[item.code]
  if (byCode) return byCode

  const name = item.name.toLowerCase()
  if (name.includes('tongkol')) return nasiBakarTongkol
  if (name.includes('nasi bakar') || name.includes('ayam')) return nasiBakarAyam
  if (name.includes('usus')) return sateUsusBakar
  if (name.includes('puyuh')) return sateTelurPuyuh
  if (name.includes('ati') || name.includes('ampela')) return sateAtiAmpela
  if (name.includes('mendoan') || name.includes('tempe')) return tempeMendoan
  if (name.includes('jahe')) return wedangJaheSusu
  if (name.includes('teh')) return esTehManis
  if (name.includes('kopi')) return kopiSusu
  return null
}

export function menuImageFor(item: Pick<MenuItem, 'code' | 'name' | 'photo_path'>): string | null {
  const custom = resolvePhotoSrc(item.photo_path)
  if (custom) return custom
  return defaultMenuImageFor(item)
}
