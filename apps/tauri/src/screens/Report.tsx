import { BarChart, Button, Card, EmptyState, PageHeader, StatCard } from '../components/ui'
import { dateLong, rupiah, shortRupiah } from '../format'
import type { DailyReport } from '../types'

interface ReportProps {
  report: DailyReport | null
  date: string
  onDateChange: (date: string) => void
  onPrint: () => void
  loading: boolean
  subtitle?: string
}

export function Report({ report, date, onDateChange, onPrint, loading, subtitle }: ReportProps) {
  const label = subtitle ?? `Pembayaran lunas - ${dateLong(`${date}T00:00:00`)}`

  return (
    <div className="screen">
      <PageHeader
        title="Rekap harian"
        subtitle={label}
        actions={
          <div className="header-actions">
            <label className="date-picker">
              <span className="visually-hidden">Tanggal laporan</span>
              <input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} />
            </label>
            <Button size="sm" variant="accent" icon="printer" onClick={onPrint}>Cetak</Button>
          </div>
        }
      />

      {loading || !report ? (
        <Card><EmptyState icon="chart" title="Memuat rekap..." /></Card>
      ) : (
        <>
          <div className="stats-grid">
            <StatCard label="Omzet" value={rupiah(report.omzet)} accent />
            <StatCard label="Transaksi" value={String(report.transaction_count)} />
            <StatCard label="Menu terjual" value={String(report.items_sold)} />
            <StatCard label="Tunai / QRIS" value={`${shortRupiah(report.tunai_total)} / ${shortRupiah(report.qris_total)}`} />
          </div>

          <Card className="report-section">
            <h2 className="section-title">Penjualan per menu</h2>
            {report.top_items.length === 0 ? (
              <EmptyState icon="receipt" title="Belum ada penjualan" description="Pilih tanggal lain atau mulai transaksi baru." />
            ) : (
              <div className="responsive-table report-table">
                <div className="rt-head rt-row">
                  <span>Menu</span>
                  <span>Harga</span>
                  <span>Terjual</span>
                  <span>Subtotal</span>
                </div>
                {report.top_items.map((item) => (
                  <div className="rt-row" key={item.name}>
                    <span data-label="Menu"><strong>{item.name}</strong></span>
                    <span data-label="Harga">{item.qty ? rupiah(Math.round(item.total / item.qty)) : '—'}</span>
                    <span data-label="Terjual">{item.qty}</span>
                    <span data-label="Subtotal"><strong>{rupiah(item.total)}</strong></span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="report-section">
            <h2 className="section-title">Penjualan per jam</h2>
            <BarChart points={report.hourly} />
          </Card>
        </>
      )}
    </div>
  )
}
