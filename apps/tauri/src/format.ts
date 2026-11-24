// Format angka & tanggal untuk tampilan Bahasa Indonesia.

export function rupiah(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0)
  return `Rp${rounded.toLocaleString('id-ID')}`
}

export function shortRupiah(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(Math.round(n))
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'long', year: 'numeric',
})

function parseDate(value: string): Date {
  // created_at dari Rust bisa "2026-09-23T19:45:00" atau "2026-09-23 19:45:00".
  const normalized = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)
    ? value.replace(' ', 'T')
    : value
  const parsed = new Date(normalized)
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed
}

export function dateLong(value: string): string {
  return dateFormatter.format(parseDate(value))
}

export function timeShort(value: string): string {
  const match = value.match(/(?:T| )(\d{2}):(\d{2})/)
  if (match) return `${match[1]}:${match[2]}`
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(parseDate(value))
}

export function hourOf(value: string): string {
  const match = value.match(/(?:T| )(\d{2}):/)
  return match ? `${match[1]}:00` : '00:00'
}

export function todayInput(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return 'Terjadi kesalahan'
  }
}
