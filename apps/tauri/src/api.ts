import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import type {
  AuthUser,
  Category,
  DailyReport,
  MenuItem,
  NewMenu,
  NewUser,
  OrderDetail,
  OrderItem,
  PaymentMethod,
  Role,
  Settings,
  Transaction,
  TransactionDetail,
  User,
} from './types'

declare global {
  interface Window {
    __TAURI__?: unknown
    __TAURI_INTERNALS__?: unknown
  }
}

/**
 * Satu-satunya tempat pemanggilan `invoke`. Setiap fungsi di bawah adalah
 * wrapper typed untuk perintah di CONTRACT.md bagian 3.
 *
 * Ada deteksi runtime Tauri: saat `window.__TAURI_INTERNALS__` / `window.__TAURI__`
 * tidak ada (mis. `vite preview` di browser biasa), semua panggilan dialihkan
 * ke IMPLEMENTASI BROWSER FALLBACK berbasis localStorage di bawah ini.
 * Fallback menyimpan bentuk data yang SAMA persis dengan struct Rust dan
 * mengimplementasikan SEMUA perintah, jadi UI bisa dipakai tanpa backend Rust.
 * Catatan: kata sandi pada fallback disimpan plaintext di localStorage
 * (KHUSUS browser, bukan untuk produksi — backend Rust memakai argon2).
 */

export function isBrowserFallback(): boolean {
  if (typeof window === 'undefined') return true
  return !('__TAURI_INTERNALS__' in window) && !('__TAURI__' in window)
}

export function resolvePhotoSrc(photoPath?: string | null): string | null {
  const value = photoPath?.trim()
  if (!value) return null
  if (
    value.startsWith('data:') ||
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('blob:')
  ) {
    return value
  }
  if (value.startsWith('photo://')) {
    const key = value.slice('photo://'.length)
    return readState().photos[key] ?? null
  }
  if (!isBrowserFallback()) {
    try {
      return convertFileSrc(value)
    } catch {
      return null
    }
  }
  return null
}

async function call<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isBrowserFallback()) return invoke<T>(command, args)
  return fallbackCall<T>(command, args)
}

// ---------------------------------------------------------------------------
// Browser fallback: state tersimpan di localStorage
// ---------------------------------------------------------------------------

const FALLBACK_KEY = 'angkringan-pos-browser-state-v1'
const BACKUP_PREFIX = 'angkringan-pos-backup:'

interface StoredOrder {
  detail: OrderDetail
  kasir_id: number
  paid: boolean
}

interface FallbackState {
  users: User[]
  passwords: Record<string, string>
  categories: Category[]
  menus: MenuItem[]
  orders: Record<string, StoredOrder>
  next_order_id: number
  next_user_id: number
  next_menu_id: number
  next_transaction_id: number
  transactions: Transaction[]
  transaction_items: Record<string, OrderItem[]>
  daily_counters: Record<string, number>
  photos: Record<string, string> // nama -> data URL (foto QRIS di browser)
  settings: Settings
}

// Kasir yang sedang login (dipakai fallback untuk memfilter riwayat & rekap).
let fallbackActorId = 2

function seedState(): FallbackState {
  return {
    users: [
      { id: 1, name: 'Bambang', username: 'owner', role: 'owner', active: true },
      { id: 2, name: 'Ahmad Fauzi', username: 'kasir', role: 'kasir', active: true },
    ],
    passwords: { '1': 'owner123', '2': 'kasir123' },
    categories: [
      { id: 1, name: 'Nasi bakar', sort_order: 1 },
      { id: 2, name: 'Sate', sort_order: 2 },
      { id: 3, name: 'Gorengan', sort_order: 3 },
      { id: 4, name: 'Minuman', sort_order: 4 },
    ],
    menus: [
      { id: 1, category_id: 1, category_name: 'Nasi bakar', name: 'Nasi Bakar Ayam', code: 'NB-001', price: 8000, available: true },
      { id: 2, category_id: 1, category_name: 'Nasi bakar', name: 'Nasi Bakar Tongkol', code: 'NB-002', price: 8000, available: true },
      { id: 3, category_id: 2, category_name: 'Sate', name: 'Sate Usus Bakar', code: 'ST-001', price: 2500, available: true },
      { id: 4, category_id: 2, category_name: 'Sate', name: 'Sate Telur Puyuh', code: 'ST-002', price: 3500, available: true },
      { id: 5, category_id: 3, category_name: 'Gorengan', name: 'Tempe Mendoan', code: 'GR-001', price: 1500, available: true },
      { id: 6, category_id: 4, category_name: 'Minuman', name: 'Wedang Jahe Susu', code: 'MN-001', price: 5000, available: true },
      { id: 7, category_id: 4, category_name: 'Minuman', name: 'Es Teh Manis', code: 'MN-002', price: 3000, available: true },
      { id: 8, category_id: 2, category_name: 'Sate', name: 'Sate Ati Ampela', code: 'ST-003', price: 2500, available: false },
      { id: 9, category_id: 4, category_name: 'Minuman', name: 'Kopi Susu', code: 'MN-003', price: 8000, available: true },
    ].map((item) => ({
      ...item,
      serving_options: ['Kopi Susu', 'Es Teh Manis', 'Wedang Jahe Susu'].includes(item.name)
        ? ['Panas', 'Dingin']
        : [],
      photo_path: null,
    })),
    orders: {},
    next_order_id: 1,
    next_user_id: 3,
    next_menu_id: 10,
    next_transaction_id: 1,
    transactions: [],
    transaction_items: {},
    daily_counters: {},
    photos: {},
    settings: {
      store_name: 'Angkringan Hiphop',
      printer_mode: 'none',
      printer_host: '',
      printer_port: 9100,
      printer_port_name: '',
      receipt_footer: 'Terima kasih',
    },
  }
}

function persist(state: FallbackState): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(state))
  } catch {
    // localStorage bisa penuh (data URL foto besar) — abaikan di fallback.
  }
}

function readState(): FallbackState {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY)
    if (!raw) {
      const fresh = seedState()
      persist(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw) as FallbackState
    const filteredMenus = parsed.menus.filter((item) => !(item.code === 'GR-002' && item.name === 'Tahu Bakso'))
    if (filteredMenus.length !== parsed.menus.length) {
      parsed.menus = filteredMenus
      persist(parsed)
    }
    return parsed
  } catch {
    const fresh = seedState()
    persist(fresh)
    return fresh
  }
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function fail(message: string): never {
  throw new Error(message)
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '')
}

function asNumber(value: unknown, label: string): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) fail(`${label} tidak valid`)
  return n
}

function requireOwner(role: unknown): void {
  if (asText(role) !== 'owner') fail('Akses ini hanya untuk owner')
}

function requireInput(value: unknown, label: string): string {
  const text = asText(value).trim()
  if (!text) fail(`${label} wajib diisi`)
  return text
}

function cleanServingOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const options = value.filter((item): item is string => item === 'Panas' || item === 'Dingin')
  return Array.from(new Set(options))
}

function cleanPhotoPath(value: unknown): string | null {
  if (value == null) return null
  const text = asText(value).trim()
  return text ? text : null
}

function resolveKasirFilter(args: Record<string, unknown>): number {
  const raw = args.kasir_id ?? args.kasirId
  if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) {
    return Number(raw)
  }
  return fallbackActorId
}

function recalc(order: OrderDetail): OrderDetail {
  const items = order.items.map((item) => ({
    ...item,
    subtotal: item.unit_price * item.qty,
  }))
  return {
    ...order,
    items,
    item_count: items.reduce((sum, item) => sum + item.qty, 0),
    total: items.reduce((sum, item) => sum + item.subtotal, 0),
  }
}

function jsonDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function todayString(): string {
  return jsonDate().slice(0, 10)
}

function transactionCode(state: FallbackState, date: string): string {
  const compact = date.replace(/-/g, '')
  const next = (state.daily_counters[date] ?? 0) + 1
  state.daily_counters[date] = next
  return `TR-${compact}-${String(next).padStart(4, '0')}`
}

function receiptText(tx: Transaction, items: OrderItem[], settings: Settings): string {
  const lines: string[] = []
  lines.push('ANGKRINGAN HIPHOP')
  lines.push('ANGKRINGAN')
  lines.push('------------------------------')
  lines.push(tx.created_at.replace('T', ' '))
  lines.push(tx.code)
  lines.push('------------------------------')
  for (const item of items) {
    lines.push(`${item.name}${item.serving ? ` (${item.serving})` : ''}  ${item.qty}x${item.unit_price} = ${item.subtotal}`)
  }
  lines.push('------------------------------')
  lines.push(`TOTAL       Rp${tx.total}`)
  lines.push(`METODE      ${tx.method.toUpperCase()}`)
  if (tx.method === 'tunai') {
    lines.push(`DITERIMA    Rp${tx.paid_amount ?? 0}`)
    lines.push(`KEMBALIAN   Rp${tx.change_amount}`)
  }
  lines.push(`KASIR       ${tx.kasir_name}`)
  lines.push('------------------------------')
  lines.push(settings.receipt_footer)
  lines.push('')
  return lines.join('\n')
}

function buildReport(state: FallbackState, role: unknown, date: string, kasirId: number): DailyReport {
  const ownOnly = asText(role) === 'kasir'
  const transactions = state.transactions.filter(
    (tx) => tx.created_at.startsWith(date) && (!ownOnly || tx.kasir_id === kasirId),
  )
  const ids = new Set(transactions.map((tx) => tx.id))
  const allItems = [...ids].flatMap((id) => state.transaction_items[String(id)] ?? [])
  const byName = new Map<string, { qty: number; total: number }>()
  for (const item of allItems) {
    const current = byName.get(item.name) ?? { qty: 0, total: 0 }
    current.qty += item.qty
    current.total += item.subtotal
    byName.set(item.name, current)
  }
  const byHour = new Map<string, number>()
  for (const tx of transactions) {
    const match = tx.created_at.match(/(?:T| )(\d{2}):/)
    const hour = match ? `${match[1]}:00` : '00:00'
    byHour.set(hour, (byHour.get(hour) ?? 0) + tx.total)
  }
  return {
    date,
    omzet: transactions.reduce((sum, tx) => sum + tx.total, 0),
    transaction_count: transactions.length,
    items_sold: allItems.reduce((sum, item) => sum + item.qty, 0),
    tunai_total: transactions.filter((tx) => tx.method === 'tunai').reduce((sum, tx) => sum + tx.total, 0),
    qris_total: transactions.filter((tx) => tx.method === 'qris').reduce((sum, tx) => sum + tx.total, 0),
    top_items: [...byName.entries()]
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b.qty - a.qty),
    hourly: [...byHour.entries()]
      .map(([hour, total]) => ({ hour, total }))
      .sort((a, b) => a.hour.localeCompare(b.hour)),
  }
}

async function fallbackCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  const state = readState()

  switch (command) {
    case 'login': {
      const username = asText(args.username).trim()
      const password = asText(args.password)
      const user = state.users.find((candidate) => candidate.username === username && candidate.active)
      if (!user || state.passwords[String(user.id)] !== password) {
        fail('Username atau kata sandi salah')
      }
      fallbackActorId = user.id
      return copy({ id: user.id, name: user.name, username: user.username, role: user.role }) as T
    }

    case 'list_users': {
      requireOwner(args.role)
      return copy(state.users) as T
    }

    case 'create_user': {
      requireOwner(args.role)
      const input = args.input as NewUser
      const name = requireInput(input?.name, 'Nama')
      const username = requireInput(input?.username, 'Username').toLowerCase()
      const password = requireInput(input?.password, 'Kata sandi')
      if (state.users.some((user) => user.username === username)) fail('Username sudah digunakan')
      const role: Role = input.role === 'owner' ? 'owner' : 'kasir'
      const user: User = { id: state.next_user_id++, name, username, role, active: input.active !== false }
      state.users.push(user)
      state.passwords[String(user.id)] = password
      persist(state)
      return copy(user) as T
    }

    case 'update_user': {
      requireOwner(args.role)
      const id = asNumber(args.id, 'ID akun')
      const input = args.input as NewUser
      const user = state.users.find((candidate) => candidate.id === id)
      if (!user) fail('Akun tidak ditemukan')
      const nextRole: Role = input.role === 'owner' ? 'owner' : 'kasir'
      const nextActive = input.active !== false
      if (user.role === 'owner' && (nextRole !== 'owner' || !nextActive)) {
        const otherActiveOwners = state.users.filter(
          (candidate) => candidate.id !== id && candidate.role === 'owner' && candidate.active,
        ).length
        if (otherActiveOwners === 0) fail('Harus ada minimal satu akun owner aktif')
      }
      const username = requireInput(input?.username, 'Username').toLowerCase()
      if (state.users.some((candidate) => candidate.username === username && candidate.id !== id)) {
        fail('Username sudah digunakan')
      }
      user.name = requireInput(input?.name, 'Nama')
      user.username = username
      user.role = nextRole
      user.active = nextActive
      const password = asText(input?.password)
      if (password.length > 0) state.passwords[String(id)] = password
      persist(state)
      return copy(user) as T
    }

    case 'delete_user': {
      requireOwner(args.role)
      const id = asNumber(args.id, 'ID akun')
      const index = state.users.findIndex((candidate) => candidate.id === id)
      if (index < 0) fail('Akun tidak ditemukan')
      if (state.users[index].role === 'owner') {
        const ownerCount = state.users.filter((candidate) => candidate.role === 'owner').length
        if (ownerCount <= 1) fail('Akun owner terakhir tidak bisa dihapus')
      }
      state.users.splice(index, 1)
      delete state.passwords[String(id)]
      persist(state)
      return undefined as T
    }

    case 'change_password': {
      const id = asNumber(args.id, 'ID akun')
      const oldPassword = asText(args.old)
      const newPassword = requireInput(args.new, 'Kata sandi baru')
      if (state.passwords[String(id)] !== oldPassword) fail('Kata sandi lama salah')
      state.passwords[String(id)] = newPassword
      persist(state)
      return undefined as T
    }

    case 'list_categories':
      return copy(state.categories) as T

    case 'list_menu':
      return copy(state.menus) as T

    case 'create_menu': {
      requireOwner(args.role)
      const input = args.input as NewMenu
      const category = state.categories.find((item) => item.id === Number(input?.category_id))
      if (!category) fail('Kategori tidak ditemukan')
      const price = asNumber(input?.price, 'Harga')
      if (price <= 0) fail('Harga harus lebih dari 0')
      const menu: MenuItem = {
        id: state.next_menu_id++,
        category_id: category.id,
        category_name: category.name,
        name: requireInput(input?.name, 'Nama menu'),
        code: `MNU-${String(state.next_menu_id - 1).padStart(3, '0')}`,
        price,
        available: input?.available !== false,
        serving_options: cleanServingOptions(input?.serving_options),
        photo_path: cleanPhotoPath(input?.photo_path),
      }
      state.menus.push(menu)
      persist(state)
      return copy(menu) as T
    }

    case 'update_menu': {
      requireOwner(args.role)
      const id = asNumber(args.id, 'ID menu')
      const menu = state.menus.find((item) => item.id === id)
      if (!menu) fail('Menu tidak ditemukan')
      const input = args.input as NewMenu
      const category = state.categories.find((item) => item.id === Number(input?.category_id))
      if (!category) fail('Kategori tidak ditemukan')
      const price = asNumber(input?.price, 'Harga')
      if (price <= 0) fail('Harga harus lebih dari 0')
      menu.name = requireInput(input?.name, 'Nama menu')
      menu.category_id = category.id
      menu.category_name = category.name
      menu.price = price
      menu.available = input?.available !== false
      menu.serving_options = cleanServingOptions(input?.serving_options)
      menu.photo_path = cleanPhotoPath(input?.photo_path)
      persist(state)
      return copy(menu) as T
    }

    case 'delete_menu': {
      requireOwner(args.role)
      const id = asNumber(args.id, 'ID menu')
      const index = state.menus.findIndex((item) => item.id === id)
      if (index < 0) fail('Menu tidak ditemukan')
      state.menus.splice(index, 1)
      persist(state)
      return undefined as T
    }

    case 'create_order': {
      const kasirId = asNumber(args.kasir_id ?? args.kasirId, 'ID kasir')
      const order: StoredOrder = {
        detail: { id: state.next_order_id++, items: [], total: 0, item_count: 0 },
        kasir_id: kasirId,
        paid: false,
      }
      state.orders[String(order.detail.id)] = order
      persist(state)
      return copy(order.detail) as T
    }

    case 'add_item_with_serving': {
      const orderId = asNumber(args.order_id ?? args.orderId, 'ID pesanan')
      const menuId = asNumber(args.menu_id ?? args.menuId, 'ID menu')
      const qty = asNumber(args.qty, 'Jumlah')
      const rawServing = args.serving == null ? null : String(args.serving).trim()
      let serving: string | null = null
      if (rawServing) {
        const lower = rawServing.toLowerCase()
        if (lower !== 'panas' && lower !== 'dingin') fail('Penyajian harus Panas atau Dingin')
        serving = lower === 'panas' ? 'Panas' : 'Dingin'
      }
      if (qty <= 0) fail('Jumlah harus lebih dari 0')
      const stored = state.orders[String(orderId)]
      if (!stored) fail('Pesanan tidak ditemukan')
      if (stored.paid) fail('Pesanan sudah lunas')
      const menu = state.menus.find((item) => item.id === menuId)
      if (!menu) fail('Menu tidak ditemukan')
      if (!menu.available) fail(`${menu.name} sedang habis`)
      if (serving !== null && !(menu.serving_options ?? []).includes(serving)) {
        fail(`Menu ${menu.name} tidak mengaktifkan penyajian ${serving}`)
      }
      const items = [...stored.detail.items]
      const index = items.findIndex(
        (item) => item.menu_id === menuId && (item.serving ?? null) === serving,
      )
      if (index >= 0) {
        const newQty = items[index].qty + qty
        items[index] = {
          ...items[index], qty: newQty, subtotal: menu.price * newQty,
          serving: serving ?? items[index].serving ?? null,
        }
      } else {
        items.push({
          menu_id: menuId, name: menu.name, category_name: menu.category_name,
          unit_price: menu.price, qty, subtotal: menu.price * qty, serving,
        })
      }
      stored.detail = recalc({ ...stored.detail, items })
      persist(state)
      return copy(stored.detail) as T
    }

    case 'add_item':
    case 'set_item_qty':
    case 'set_item_qty_with_serving':
    case 'remove_item':
    case 'remove_item_with_serving': {
      const orderId = asNumber(args.order_id ?? args.orderId, 'ID pesanan')
      const menuId = asNumber(args.menu_id ?? args.menuId, 'ID menu')
      const rawServing = args.serving == null ? null : String(args.serving).trim()
      const serving = rawServing
        ? rawServing.toLowerCase() === 'panas' ? 'Panas' : 'Dingin'
        : null
      const stored = state.orders[String(orderId)]
      if (!stored) fail('Pesanan tidak ditemukan')
      if (stored.paid) fail('Pesanan sudah lunas')
      const menu = state.menus.find((item) => item.id === menuId)
      if (!menu) fail('Menu tidak ditemukan')
      if (!menu.available) fail(`${menu.name} sedang habis`)

      const items = [...stored.detail.items]
      const index = items.findIndex(
        (item) => item.menu_id === menuId && (serving === null || item.serving === serving),
      )
      let qty: number
      if (command === 'add_item') {
        qty = (index >= 0 ? items[index].qty : 0) + asNumber(args.qty, 'Jumlah')
      } else if (command === 'set_item_qty' || command === 'set_item_qty_with_serving') {
        qty = asNumber(args.qty, 'Jumlah')
      } else {
        qty = 0
      }
      if (qty < 0) fail('Jumlah tidak boleh negatif')
      if (index >= 0) {
        if (qty === 0) items.splice(index, 1)
        else items[index] = {
          menu_id: menuId,
          name: menu.name,
          category_name: menu.category_name,
          unit_price: menu.price,
          qty,
          subtotal: menu.price * qty,
          serving: serving ?? items[index].serving ?? null,
        }
      } else if (qty > 0) {
        items.push({
          menu_id: menuId,
          name: menu.name,
          category_name: menu.category_name,
          unit_price: menu.price,
          qty,
          subtotal: menu.price * qty,
          serving,
        })
      }
      stored.detail = recalc({ ...stored.detail, items })
      persist(state)
      return copy(stored.detail) as T
    }

    case 'get_order': {
      const id = asNumber(args.id, 'ID pesanan')
      const stored = state.orders[String(id)]
      if (!stored) fail('Pesanan tidak ditemukan')
      return copy(stored.detail) as T
    }

    case 'pay': {
      const orderId = asNumber(args.order_id ?? args.orderId, 'ID pesanan')
      const method = asText(args.method) as PaymentMethod
      if (method !== 'tunai' && method !== 'qris') fail('Metode pembayaran tidak dikenal')
      const stored = state.orders[String(orderId)]
      if (!stored) fail('Pesanan tidak ditemukan')
      if (stored.paid) fail('Pesanan sudah dibayar')
      if (stored.detail.items.length === 0 || stored.detail.total <= 0) fail('Keranjang masih kosong')

      const paidAmountRaw = args.paid_amount ?? args.paidAmount
      const paidAmount = paidAmountRaw === null || paidAmountRaw === undefined
        ? null
        : asNumber(paidAmountRaw, 'Uang diterima')
      let changeAmount = 0
      if (method === 'tunai') {
        if (paidAmount === null || paidAmount < stored.detail.total) fail('Uang diterima kurang dari total')
        changeAmount = paidAmount - stored.detail.total
      }

      const date = todayString()
      const user = state.users.find((candidate) => candidate.id === stored.kasir_id)
      const transaction: Transaction = {
        id: state.next_transaction_id++,
        code: transactionCode(state, date),
        kasir_id: stored.kasir_id,
        kasir_name: user?.name ?? 'Kasir',
        method,
        total: stored.detail.total,
        photo_path: method === 'qris' ? (args.photo_path === undefined ? null : asText(args.photo_path)) : null,
        paid_amount: method === 'tunai' ? paidAmount : null,
        change_amount: changeAmount,
        created_at: jsonDate(),
        item_count: stored.detail.item_count,
      }
      state.transactions.push(transaction)
      state.transaction_items[String(transaction.id)] = copy(stored.detail.items)
      stored.paid = true
      persist(state)
      return copy(transaction) as T
    }

    case 'list_transactions': {
      const role = asText(args.role)
      const limit = asNumber(args.limit, 'Batas')
      const kasirId = resolveKasirFilter(args)
      const list = state.transactions
        .filter((tx) => role !== 'kasir' || tx.kasir_id === kasirId)
        .slice()
        .reverse()
        .slice(0, Math.max(0, limit))
      return copy(list) as T
    }

    case 'get_transaction': {
      const id = asNumber(args.id, 'ID transaksi')
      const transaction = state.transactions.find((tx) => tx.id === id)
      if (!transaction) fail('Transaksi tidak ditemukan')
      const detail: TransactionDetail = {
        transaction: copy(transaction),
        items: copy(state.transaction_items[String(id)] ?? []),
      }
      return detail as T
    }

    case 'daily_report': {
      const date = asText(args.date) || todayString()
      return buildReport(state, args.role, date, resolveKasirFilter(args)) as T
    }

    case 'get_settings':
      return copy(state.settings) as T

    case 'update_settings': {
      requireOwner(args.role)
      const input = (args.settings ?? args.input) as Settings
      state.settings = {
        store_name: requireInput(input?.store_name, 'Nama toko'),
        printer_mode: ['none', 'network', 'serial'].includes(input?.printer_mode) ? input.printer_mode : 'none',
        printer_host: asText(input?.printer_host),
        printer_port: asNumber(input?.printer_port, 'Port printer'),
        printer_port_name: asText(input?.printer_port_name),
        receipt_footer: asText(input?.receipt_footer),
      }
      persist(state)
      return copy(state.settings) as T
    }

    case 'receipt_bytes': {
      const id = asNumber(args.transaction_id ?? args.transactionId, 'ID transaksi')
      const transaction = state.transactions.find((tx) => tx.id === id)
      if (!transaction) fail('Transaksi tidak ditemukan')
      const text = receiptText(transaction, state.transaction_items[String(id)] ?? [], state.settings)
      return Array.from(new TextEncoder().encode(text)) as T
    }

    case 'print_receipt': {
      const settings = (args.settings ?? state.settings) as Settings
      if (settings.printer_mode === 'none') return 'Printer tidak dikonfigurasi' as T
      const target = settings.printer_mode === 'network'
        ? `${settings.printer_host}:${settings.printer_port}`
        : settings.printer_port_name
      return `Simulasi cetak ke ${target || 'printer'} (browser fallback)` as T
    }

    case 'save_photo': {
      const raw = asText(args.base64_data ?? args.base64Data).trim()
      if (!raw) fail('Foto bukti kosong')
      const dataUrl = raw.startsWith('data:') ? raw : `data:image/jpeg;base64,${raw}`
      const name = asText(args.name).replace(/[^a-zA-Z0-9_-]/g, '_') || `bukti_${Date.now()}`
      state.photos[name] = dataUrl
      persist(state)
      return `photo://${name}` as T
    }

    case 'backup_db': {
      if (args.role !== undefined) requireOwner(args.role)
      const dest = asText(args.dest)
      if (!dest) fail('Lokasi backup wajib diisi')
      localStorage.setItem(`${BACKUP_PREFIX}${dest}`, JSON.stringify(state))
      return undefined as T
    }

    case 'restore_db': {
      if (args.role !== undefined) requireOwner(args.role)
      const src = asText(args.src)
      const raw = localStorage.getItem(`${BACKUP_PREFIX}${src}`)
      if (!raw) fail('File backup tidak ditemukan di browser')
      const restored = JSON.parse(raw) as FallbackState
      persist(restored)
      return undefined as T
    }

    case 'db_path':
      return `localStorage://${FALLBACK_KEY}` as T

    default:
      return fail(`Perintah tidak dikenal: ${command}`)
  }
}

// ---------------------------------------------------------------------------
// API typed — satu fungsi per perintah Tauri
// ---------------------------------------------------------------------------

export function login(username: string, password: string): Promise<AuthUser> {
  return call<AuthUser>('login', { username, password })
}

export function listUsers(role: Role): Promise<User[]> {
  return call<User[]>('list_users', { role })
}

export function createUser(role: Role, input: NewUser): Promise<User> {
  return call<User>('create_user', { role, input })
}

export function updateUser(role: Role, id: number, input: NewUser): Promise<User> {
  return call<User>('update_user', { role, id, input })
}

export function deleteUser(role: Role, id: number): Promise<void> {
  return call<void>('delete_user', { role, id })
}

export function changePassword(id: number, oldPassword: string, newPassword: string): Promise<void> {
  // Tauri v2 mengubah argumen snake_case menjadi camelCase di sisi JS;
  // kedua bentuk dikirim agar kompatibel dengan kedua versi konvensi.
  return call<void>('change_password', {
    id, old: oldPassword, old_password: oldPassword,
    new: newPassword, new_password: newPassword,
  })
}

export function listCategories(): Promise<Category[]> {
  return call<Category[]>('list_categories')
}

export function listMenu(): Promise<MenuItem[]> {
  return call<MenuItem[]>('list_menu')
}

export function createMenu(role: Role, input: NewMenu): Promise<MenuItem> {
  return call<MenuItem>('create_menu', { role, input })
}

export function updateMenu(role: Role, id: number, input: NewMenu): Promise<MenuItem> {
  return call<MenuItem>('update_menu', { role, id, input })
}

export function deleteMenu(role: Role, id: number): Promise<void> {
  return call<void>('delete_menu', { role, id })
}

export function createOrder(kasirId: number): Promise<OrderDetail> {
  return call<OrderDetail>('create_order', { kasir_id: kasirId, kasirId })
}

export function addItem(orderId: number, menuId: number, qty: number): Promise<OrderDetail> {
  return call<OrderDetail>('add_item', { order_id: orderId, orderId, menu_id: menuId, menuId, qty })
}

export function addItemWithServing(
  orderId: number,
  menuId: number,
  qty: number,
  serving: string | null,
): Promise<OrderDetail> {
  return call<OrderDetail>('add_item_with_serving', {
    order_id: orderId, orderId, menu_id: menuId, menuId, qty, serving,
  })
}

export function setItemQty(orderId: number, menuId: number, qty: number): Promise<OrderDetail> {
  return call<OrderDetail>('set_item_qty', { order_id: orderId, orderId, menu_id: menuId, menuId, qty })
}

export function setItemQtyWithServing(
  orderId: number,
  menuId: number,
  serving: string | null,
  qty: number,
): Promise<OrderDetail> {
  return call<OrderDetail>('set_item_qty_with_serving', {
    order_id: orderId, orderId, menu_id: menuId, menuId, serving, qty,
  })
}

export function removeItem(orderId: number, menuId: number): Promise<OrderDetail> {
  return call<OrderDetail>('remove_item', { order_id: orderId, orderId, menu_id: menuId, menuId })
}

export function removeItemWithServing(
  orderId: number,
  menuId: number,
  serving: string | null,
): Promise<OrderDetail> {
  return call<OrderDetail>('remove_item_with_serving', {
    order_id: orderId, orderId, menu_id: menuId, menuId, serving,
  })
}

export function getOrder(id: number): Promise<OrderDetail> {
  return call<OrderDetail>('get_order', { id })
}

export function pay(
  orderId: number,
  method: PaymentMethod,
  photoPath: string | null,
  paidAmount: number | null,
): Promise<Transaction> {
  return call<Transaction>('pay', {
    order_id: orderId, orderId,
    method,
    photo_path: photoPath, photoPath,
    paid_amount: paidAmount, paidAmount,
  })
}

export function listTransactions(
  role: Role,
  limit: number,
  kasirId?: number | null,
): Promise<Transaction[]> {
  return call<Transaction[]>('list_transactions', {
    role,
    limit,
    kasir_id: kasirId ?? null,
    kasirId: kasirId ?? null,
  })
}

export function getTransaction(id: number): Promise<TransactionDetail> {
  return call<TransactionDetail>('get_transaction', { id })
}

export function dailyReport(
  role: Role,
  date: string,
  kasirId?: number | null,
): Promise<DailyReport> {
  return call<DailyReport>('daily_report', {
    role,
    date,
    kasir_id: kasirId ?? null,
    kasirId: kasirId ?? null,
  })
}

export function getSettings(): Promise<Settings> {
  return call<Settings>('get_settings')
}

export function updateSettings(role: Role, settings: Settings): Promise<Settings> {
  return call<Settings>('update_settings', { role, settings })
}

export function receiptBytes(transactionId: number): Promise<number[]> {
  return call<number[]>('receipt_bytes', { transaction_id: transactionId, transactionId })
}

export function printReceipt(transactionId: number, settings: Settings): Promise<string> {
  return call<string>('print_receipt', { transaction_id: transactionId, transactionId, settings })
}

export function savePhoto(base64Data: string, name: string): Promise<string> {
  return call<string>('save_photo', { base64_data: base64Data, base64Data, name })
}

export function backupDb(dest: string, role: Role = 'owner'): Promise<void> {
  return call<void>('backup_db', { role, dest })
}

export function restoreDb(src: string, role: Role = 'owner'): Promise<void> {
  return call<void>('restore_db', { role, src })
}

export function dbPath(): Promise<string> {
  return call<string>('db_path')
}
