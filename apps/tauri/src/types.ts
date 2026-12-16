// Tipe data bersama — disalin persis dari CONTRACT.md bagian 1.
// Semua uang adalah i64 rupiah bulat (represented as `number` di TS/JS).

export type Role = 'owner' | 'kasir'

export interface User {
  id: number
  name: string
  username: string
  role: Role
  active: boolean
}

export interface AuthUser {
  id: number
  name: string
  username: string
  role: Role
}

export interface NewUser {
  name: string
  username: string
  password: string
  role: Role
  active: boolean
}

export interface Category {
  id: number
  name: string
  sort_order: number
}

export interface MenuItem {
  id: number
  category_id: number
  category_name: string
  name: string
  code: string
  price: number
  available: boolean
  serving_options: string[]
  photo_path?: string | null
}

export interface NewMenu {
  category_id: number
  name: string
  price: number
  available: boolean
  serving_options: string[]
  photo_path?: string | null
}

export interface OrderItem {
  menu_id: number
  name: string
  category_name: string
  unit_price: number
  qty: number
  subtotal: number
  serving?: string | null
}

export interface OrderDetail {
  id: number
  items: OrderItem[]
  total: number
  item_count: number
}

export type PaymentMethod = 'tunai' | 'qris'

export interface Transaction {
  id: number
  code: string
  kasir_id: number
  kasir_name: string
  method: PaymentMethod
  total: number
  photo_path: string | null
  paid_amount: number | null
  change_amount: number
  created_at: string
  item_count: number
}

export interface TransactionDetail {
  transaction: Transaction
  items: OrderItem[]
}

export interface TopItem {
  name: string
  qty: number
  total: number
}

export interface HourlyPoint {
  hour: string
  total: number
}

export interface DailyReport {
  date: string
  omzet: number
  transaction_count: number
  items_sold: number
  tunai_total: number
  qris_total: number
  top_items: TopItem[]
  hourly: HourlyPoint[]
}

export interface Settings {
  store_name: string
  printer_mode: string // "none" | "network" | "serial"
  printer_host: string
  printer_port: number
  printer_port_name: string
  receipt_footer: string
}
