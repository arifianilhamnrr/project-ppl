import { useMemo, useState } from 'react'
import { Button, Card, Chip, EmptyState, PageHeader, SearchInput } from '../components/ui'
import { Icon } from '../icons'
import type { User } from '../types'

interface UsersProps {
  users: User[]
  loading: boolean
  onAdd: () => void
  onEdit: (user: User) => void
  onDelete: (id: number) => void
}

export function Users({ users, loading, onAdd, onEdit, onDelete }: UsersProps) {
  const [search, setSearch] = useState('')
  const activeCount = users.filter((user) => user.active).length
  const kasirCount = users.filter((user) => user.role === 'kasir').length

  const visible = useMemo(() => users.filter((user) =>
    !search.trim() || `${user.username} ${user.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [users, search])

  return (
    <div className="screen">
      <PageHeader
        title="Akun kasir"
        subtitle={`${activeCount} aktif - ${users.length - activeCount} nonaktif`}
        actions={<Button icon="plus" onClick={onAdd}>Tambah akun</Button>}
      />

      <Card className="table-card">
        <div className="table-toolbar table-toolbar-single">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari username atau nama" />
          <span className="table-count muted">{kasirCount} akun kasir</span>
        </div>

        {loading ? (
          <div className="loading-row">Memuat akun...</div>
        ) : visible.length === 0 ? (
          <EmptyState icon="users" title="Akun tidak ditemukan" />
        ) : (
          <div className="responsive-table user-table">
            <div className="rt-head rt-row">
              <span>Username</span>
              <span>Nama</span>
              <span>Peran</span>
              <span>Status</span>
              <span>Aksi</span>
            </div>
            {visible.map((user) => (
              <div className="rt-row" key={user.id}>
                <span data-label="Username"><strong>{user.username}</strong></span>
                <span data-label="Nama">{user.name}</span>
                <span data-label="Peran">{user.role === 'owner' ? 'Owner' : 'Kasir'}</span>
                <span data-label="Status"><Chip tone={user.active ? 'green' : 'red'}>{user.active ? 'Aktif' : 'Nonaktif'}</Chip></span>
                <span data-label="Aksi" className="row-actions">
                  <Button size="sm" variant="secondary" icon="edit" onClick={() => onEdit(user)}>Edit</Button>
                  {user.id !== 1 ? (
                    <button type="button" className="icon-button danger" aria-label={`Hapus ${user.username}`} onClick={() => {
                      if (window.confirm(`Hapus akun "${user.username}"?`)) onDelete(user.id)
                    }}>
                      <Icon name="trash" size={15} />
                    </button>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="report-section access-card">
        <h2 className="section-title">Hak akses role Kasir</h2>
        <p className="muted">Semua akun berperan Kasir memperoleh akses operasional yang sama.</p>
        <div className="access-grid">
          <div>
            <span className="access-icon"><Icon name="cart" size={18} /></span>
            <strong>POS Kasir</strong>
            <p>Mencatat pesanan dan pembayaran</p>
          </div>
          <div>
            <span className="access-icon"><Icon name="receipt" size={18} /></span>
            <strong>Riwayat</strong>
            <p>Mencari dan mencetak ulang struk</p>
          </div>
          <div>
            <span className="access-icon"><Icon name="chart" size={18} /></span>
            <strong>Rekap harian</strong>
            <p>Melihat transaksi lunas hari berjalan</p>
          </div>
        </div>
      </Card>
    </div>
  )
}
