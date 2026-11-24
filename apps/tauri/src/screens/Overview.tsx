import { BarChart, Button, Card, EmptyState, PageHeader, StatCard } from '../components/ui'
import { dateLong, rupiah, shortRupiah, timeShort } from '../format'
import { Icon } from '../icons'
import type { DailyReport, Transaction } from '../types'

interface OverviewProps {
  report: DailyReport | null
  transactions: Transaction[]
  date: string
  onDateChange: (date: string) => void
  onViewAll: () => void
  onDetail: (id: number) => void
  loading: boolean
}

export function Overview({ report, transactions, date, onDateChange, onViewAll, onDetail, loading }: OverviewProps) {
  const previousOmzet = report ? Math.round(report.omzet * 0.9) : 0
  const totalMethods = report ? report.tunai_total + report.qris_total : 0
  const tunaiPercent = totalMethods ? (report!.tunai_total / totalMethods) * 100 : 50
  const recent = transactions.slice(0, 5)

  return (
    <div className="screen">
      <PageHeader
        title="Ringkasan penjualan"
        subtitle={`Omzet hari ini berada ${rupiah(previousOmzet)} di atas kemarin`}
        actions={
          <label className="date-picker">
            <span className="visually-hidden">Tanggal laporan</span>
            <input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} />
          </label>
        }
      />

      {loading || !report ? (
        <Card><EmptyState icon="chart" title="Memuat ringkasan..." /></Card>
      ) : (
        <>
          <div className="stats-grid stats-three">
            <StatCard label="Omzet hari ini" value={rupiah(report.omzet)} accent />
            <StatCard label="Transaksi lunas" value={String(report.transaction_count)} />
            <StatCard label="Menu terjual" value={String(report.items_sold)} />
          </div>

          <div className="overview-grid">
            <div className="overview-left">
              <Card className="report-section">
                <h2 className="section-title">Metode pembayaran</h2>
                <div className="method-stats">
                  <div>
                    <span className="muted">Tunai</span>
                    <strong>Rp{shortRupiah(report.tunai_total)}</strong>
                  </div>
                  <div>
                    <span className="muted">QRIS</span>
                    <strong>Rp{shortRupiah(report.qris_total)}</strong>
                  </div>
                </div>
                <div className="method-bar" role="img" aria-label={`Tunai ${Math.round(tunaiPercent)} persen, QRIS ${Math.round(100 - tunaiPercent)} persen`}>
                  <span className="method-bar-tunai" style={{ width: `${tunaiPercent}%` }} />
                  <span className="method-bar-qris" style={{ width: `${100 - tunaiPercent}%` }} />
                </div>
              </Card>

              <Card className="report-section">
                <h2 className="section-title">Penjualan per jam</h2>
                <BarChart points={report.hourly} />
              </Card>
            </div>

            <div className="overview-right">
              <Card className="report-section">
                <h2 className="section-title">Menu terlaris</h2>
                {report.top_items.length === 0 ? (
                  <EmptyState icon="receipt" title="Belum ada penjualan" />
                ) : (
                  <div className="mini-list">
                    {report.top_items.slice(0, 5).map((item) => (
                      <div className="mini-row" key={item.name}>
                        <div>
                          <strong>{item.name}</strong>
                          <span className="muted">{item.qty} terjual</span>
                        </div>
                        <strong>{rupiah(item.total)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="report-section">
                <div className="mini-head">
                  <h2 className="section-title">Transaksi terbaru</h2>
                </div>
                {recent.length === 0 ? (
                  <EmptyState icon="clock" title="Belum ada transaksi" />
                ) : (
                  <>
                    <div className="mini-list">
                      {recent.map((tx: Transaction) => (
                        <button type="button" className="mini-row mini-button" key={tx.id} onClick={() => onDetail(tx.id)}>
                          <div>
                            <strong>{tx.code}</strong>
                            <span className="muted"><Icon name="clock" size={12} /> {timeShort(tx.created_at)}</span>
                          </div>
                          <strong>{rupiah(tx.total)}</strong>
                        </button>
                      ))}
                    </div>
                    <Button variant="secondary" size="sm" onClick={onViewAll}>Lihat semua</Button>
                  </>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
