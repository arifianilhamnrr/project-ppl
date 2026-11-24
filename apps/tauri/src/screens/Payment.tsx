import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { pay, printReceipt, savePhoto } from '../api'
import { Button, Card, Chip, Field, PageHeader } from '../components/ui'
import { errorMessage, rupiah } from '../format'
import { Icon } from '../icons'
import type { OrderDetail, PaymentMethod, Settings, Transaction } from '../types'

interface PaymentProps {
  order: OrderDetail
  method: PaymentMethod
  onMethodChange: (method: PaymentMethod) => void
  onBack: () => void
  onPaid: (transaction: Transaction, paidAmount: number | null, changeAmount: number) => void
  settings: Settings | null
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void
}

const DEFAULT_SETTINGS: Settings = {
  store_name: 'Angkringan Hiphop',
  printer_mode: 'none',
  printer_host: '',
  printer_port: 9100,
  printer_port_name: '',
  receipt_footer: 'Terima kasih',
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

function grouped(value: number): string {
  return value.toLocaleString('id-ID')
}

export function Payment({ order, method, onMethodChange, onBack, onPaid, settings, notify }: PaymentProps) {
  const [tendered, setTendered] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const paidAmount = digitsOnly(tendered) ? Number(digitsOnly(tendered)) : 0
  const changeAmount = paidAmount - order.total
  const canPayCash = paidAmount >= order.total && order.total > 0

  const groups = useMemo(() => {
    const map = new Map<string, { qty: number; subtotal: number }>()
    for (const item of order.items) {
      const current = map.get(item.category_name) ?? { qty: 0, subtotal: 0 }
      current.qty += item.qty
      current.subtotal += item.subtotal
      map.set(item.category_name, current)
    }
    return [...map.entries()]
  }, [order.items])

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Gagal membaca foto'))
        reader.readAsDataURL(file)
      })
      setPreview(dataUrl)
      const base64 = dataUrl.split(',')[1] ?? ''
      if (!base64) throw new Error('Foto bukti tidak valid')
      const path = await savePhoto(base64, `bukti_${Date.now()}`)
      setPhotoPath(path)
      notify('Foto bukti tersimpan', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function finish(transaction: Transaction, paid: number | null, change: number) {
    try {
      const status = await printReceipt(transaction.id, settings ?? DEFAULT_SETTINGS)
      if (status) notify(status, 'info')
    } catch {
      // Cetak gagal tidak membatalkan transaksi yang sudah lunas.
    }
    onPaid(transaction, paid, change)
  }

  async function confirmCash() {
    if (!canPayCash) return
    setBusy(true)
    try {
      const transaction = await pay(order.id, 'tunai', null, paidAmount)
      await finish(transaction, paidAmount, transaction.change_amount)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function confirmQris() {
    if (!preview || !photoPath) return
    setBusy(true)
    try {
      const transaction = await pay(order.id, 'qris', photoPath, null)
      await finish(transaction, null, transaction.change_amount)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen">
      <PageHeader
        title={method === 'tunai' ? 'Pembayaran' : 'Pembayaran QRIS'}
        subtitle={`Pesanan #${order.id} - ${order.item_count} item`}
        actions={<Button variant="ghost" size="sm" icon="arrowRight" onClick={onBack}>Kembali</Button>}
      />

      <Card className="payment-card">
        <div className="payment-left">
          <span className="section-label">Total tagihan</span>
          <strong className="payment-total">{rupiah(order.total)}</strong>
          <span className="muted">{order.item_count} item</span>

          <div className="payment-breakdown">
            {groups.map(([name, value]) => (
              <div className="breakdown-row" key={name}>
                <span>{name}</span>
                <span>{value.qty}x</span>
                <strong>{rupiah(value.subtotal)}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="payment-divider" />

        <div className="payment-right">
          <span className="section-label">Metode pembayaran</span>
          <div className="segmented" role="tablist" aria-label="Metode pembayaran">
            <button
              type="button"
              role="tab"
              aria-selected={method === 'tunai'}
              className={`segment${method === 'tunai' ? ' is-active' : ''}`}
              onClick={() => onMethodChange('tunai')}
            >
              <Icon name="wallet" size={15} /> Tunai
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'qris'}
              className={`segment${method === 'qris' ? ' is-active' : ''}`}
              onClick={() => onMethodChange('qris')}
            >
              <Icon name="qr" size={15} /> QRIS
            </button>
          </div>

          {method === 'tunai' ? (
            <div className="payment-form">
              <Field label="Uang diterima">
                <div className="money-input">
                  <span>Rp</span>
                  <input
                    inputMode="numeric"
                    type="text"
                    value={tendered ? grouped(paidAmount) : ''}
                    onChange={(event) => setTendered(digitsOnly(event.target.value))}
                    placeholder="0"
                    aria-label="Uang diterima"
                  />
                </div>
              </Field>
              <div className="quick-cash">
                <Button size="sm" variant="secondary" onClick={() => setTendered(String(order.total))}>Uang pas</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('40000')}>Rp40.000</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('50000')}>Rp50.000</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('100000')}>Rp100.000</Button>
              </div>

              <span className="section-label">Kembalian</span>
              <strong className={`change-amount${changeAmount < 0 ? ' is-short' : ''}`}>
                {paidAmount ? rupiah(changeAmount) : '—'}
              </strong>
              {paidAmount > 0 && changeAmount < 0 ? (
                <p className="form-error">Uang diterima kurang {rupiah(-changeAmount)}</p>
              ) : null}

              <Button block icon="printer" onClick={confirmCash} disabled={!canPayCash || busy} loading={busy} className="payment-submit">
                Konfirmasi dan cetak
              </Button>
            </div>
          ) : (
            <div className="payment-form">
              <div className="qris-upload">
                {preview ? (
                  <img src={preview} alt="Pratinjau foto bukti pembayaran" />
                ) : (
                  <div className="qris-placeholder">
                    <Icon name="camera" size={26} />
                    <span>Belum ada foto bukti</span>
                  </div>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="visually-hidden"
                onChange={handleFile}
                aria-label="Pilih foto bukti pembayaran"
              />
              <div className="qris-actions">
                <Button variant="secondary" size="sm" icon="camera" onClick={() => fileRef.current?.click()} disabled={busy}>
                  {preview ? 'Ganti foto' : 'Ambil foto'}
                </Button>
                {preview ? (
                  <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>Ambil foto</Button>
                ) : null}
                {photoPath ? <Chip tone="green">Tersimpan lokal</Chip> : null}
              </div>
              <p className="help-text">Pastikan nominal pada foto sesuai dengan total tagihan sebelum menyimpan transaksi.</p>
              <Button block icon="check" onClick={confirmQris} disabled={!photoPath || busy} loading={busy} className="payment-submit">
                Konfirmasi pembayaran
              </Button>
              <p className="help-text muted">Tidak memerlukan koneksi internet. Foto disimpan lokal.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
