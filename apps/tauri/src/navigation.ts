import type { IconName } from './icons'
import type { Role } from './types'

export type Screen =
  | 'pos'
  | 'payment'
  | 'success'
  | 'history'
  | 'report'
  | 'overview'
  | 'menu'
  | 'menu-form'
  | 'users'
  | 'user-form'
  | 'settings'

export interface NavItem {
  screen: Screen
  label: string
  icon: IconName
  short?: string
}

export const kasirNav: NavItem[] = [
  { screen: 'pos', label: 'Kasir', icon: 'cart' },
  { screen: 'history', label: 'Riwayat', icon: 'receipt' },
  { screen: 'report', label: 'Rekap', icon: 'chart' },
]

export const ownerNav: NavItem[] = [
  { screen: 'overview', label: 'Ringkasan', icon: 'chart', short: 'Beranda' },
  { screen: 'report', label: 'Rekap', icon: 'receipt' },
  { screen: 'history', label: 'Riwayat', icon: 'receipt' },
  { screen: 'menu', label: 'Menu', icon: 'grid' },
  { screen: 'users', label: 'Akun kasir', icon: 'users', short: 'Kasir' },
]

export function navFor(role: Role): NavItem[] {
  return role === 'owner' ? ownerNav : kasirNav
}

export function screenTitle(screen: Screen): string {
  const titles: Record<Screen, string> = {
    pos: 'Pesan baru',
    payment: 'Pembayaran',
    success: 'Pembayaran berhasil',
    history: 'Riwayat transaksi',
    report: 'Rekap harian',
    overview: 'Ringkasan penjualan',
    menu: 'Menu',
    'menu-form': 'Menu',
    users: 'Akun kasir',
    'user-form': 'Akun kasir',
    settings: 'Pengaturan',
  }
  return titles[screen]
}

export function isOwnerScreen(screen: Screen): boolean {
  return screen === 'overview' || screen === 'menu' || screen === 'menu-form' || screen === 'users' || screen === 'user-form'
}
