import { useMemo, useState } from 'react'
import { Button, Card, Chip, EmptyState, PageHeader, SearchInput, Tabs } from '../components/ui'
import { dateLong, rupiah, timeShort, todayInput } from '../format'
import type { Transaction } from '../types'

interface HistoryProps {
  transactions: Transaction[]
  loading: boolean
  onDetail: (id: number) => void
}

type Filter = 'semua' | 'tunai' | 'qris'

export function History({ transactions, loading, onDetail }: HistoryProps) {
  const [filter, setFilter] = useState<Filter>('semua')
  const [search, setSearch] = useState('')
  const [todayOnly, setTodayOnly] = useState(false)
  const today = todayInput()

  const visible = useMemo(() => transactions.filter((tx) => {
    if (filter !== 'semua' && tx.method !== filter) return false
    if (search.trim() && !tx.code.toLowerCase().includes(search.trim().toLowerCase())) return false
    if (todayOnly && !tx.created_at.startsWith(today)) return false
    return true
  }), [transactions, filter, search, todayOnly, today])

  return (
    <div className="screen">
      <PageHeader
        title="Riwayat transaksi"
        subtitle={`${transactions.length} transaksi lunas pada ${dateLong(`${today}T00:00:00`)}`}
        actions={
          <Button variant="secondary" size="sm" icon="calendar" onClick={() => setTodayOnly((value) => !value)}>
            {todayOnly ? 'Semua tanggal' : 'Hari ini'}
          </Button>
        }
      />

      <Card className="table-card">
        <div className="table-toolbar">
          <Tabs<Filter>
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'semua', label: 'Semua' },
              { value: 'tunai', label: 'Tunai' },
              { value: 'qris', label: 'QRIS' },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Cari no. transaksi" />
          <span className="table-count muted">{visible.length} transaksi</span>
        </div>

        {loading ? (
          <div className="loading-row">Memuat riwayat...</div>
        ) : visible.length === 0 ? (
          <EmptyState icon="receipt" title="Belum ada transaksi" description="Transaksi yang lunas akan tampil di sini." />
        ) : (
          <div className="responsive-table">
            <div className="rt-head rt-row">
              <span>Transaksi</span>
              <span>Waktu</span>
              <span>Total</span>
              <span>Metode</span>
              <span>Aksi</span>
            </div>
            {visible.map((tx) => (
              <div className="rt-row" key={tx.id}>
                <span data-label="Transaksi"><strong>{tx.code}</strong></span>
                <span data-label="Waktu">{timeShort(tx.created_at)}</span>
                <span data-label="Total"><strong>{rupiah(tx.total)}</strong></span>
                <span data-label="Metode"><Chip tone={tx.method === 'tunai' ? 'green' : 'soft'}>{tx.method === 'tunai' ? 'Tunai' : 'QRIS'}</Chip></span>
                <span data-label="Aksi">
                  <Button size="sm" variant="secondary" onClick={() => onDetail(tx.id)}>Lihat</Button>
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
