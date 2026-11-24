import { Button, Card, PageHeader } from '../components/ui'
import { rupiah } from '../format'
import { Icon } from '../icons'
import type { OrderItem, Settings, Transaction } from '../types'

interface SuccessProps {
  transaction: Transaction
  paidAmount: number | null
  changeAmount: number
  items: OrderItem[]
  settings: Settings | null
  onNew: () => void
  onReprint: () => void
}

export function Success({ transaction, paidAmount, changeAmount, items, settings, onNew, onReprint }: SuccessProps) {
  const receiptLines = [
    'ANGKRINGAN HIPHOP',
    'ANGKRINGAN',
    '------------------------------',
    transaction.created_at.replace('T', ' ').slice(0, 19),
    transaction.code,
    '------------------------------',
    ...items.map((item) => `${item.name}  ${item.qty}x${item.unit_price} = ${item.subtotal}`),
    '------------------------------',
    `TOTAL       Rp${transaction.total}`,
    `METODE      ${transaction.method.toUpperCase()}`,
    ...(transaction.method === 'tunai'
      ? [`DITERIMA    Rp${paidAmount ?? transaction.paid_amount ?? 0}`, `KEMBALIAN   Rp${changeAmount}`]
      : []),
    `KASIR       ${transaction.kasir_name}`,
    '------------------------------',
    settings?.receipt_footer || 'Terima kasih',
  ]

  return (
    <div className="screen">
      <PageHeader title="Pembayaran berhasil" subtitle="Transaksi tersimpan - Struk siap dicetak" />

      <div className="success-layout">
        <Card className="success-card">
          <div className="success-code">
            <span className="success-check"><Icon name="check" size={17} /></span>
            <strong>{transaction.code}</strong>
          </div>

          <dl className="detail-list">
            <div><dt>Metode</dt><dd>{transaction.method === 'tunai' ? 'Tunai' : 'QRIS'}</dd></div>
            <div><dt>Total</dt><dd>{rupiah(transaction.total)}</dd></div>
            {transaction.method === 'tunai' ? (
              <>
                <div><dt>Diterima</dt><dd>{rupiah(paidAmount ?? transaction.paid_amount ?? 0)}</dd></div>
                <div><dt>Kembalian</dt><dd>{rupiah(changeAmount)}</dd></div>
              </>
            ) : null}
            <div><dt>Status</dt><dd className="status-lunas">Lunas</dd></div>
          </dl>

          <div className="success-actions">
            <Button block icon="plus" onClick={onNew}>Transaksi baru</Button>
            <Button block variant="secondary" icon="printer" onClick={onReprint}>Cetak ulang</Button>
          </div>
        </Card>

        <Card className="receipt-card">
          <div className="receipt-head">
            <strong>Struk 58 mm</strong>
            <span className="muted">Pratinjau</span>
          </div>
          <pre className="receipt-paper">{receiptLines.join('\n')}</pre>
        </Card>
      </div>
    </div>
  )
}
