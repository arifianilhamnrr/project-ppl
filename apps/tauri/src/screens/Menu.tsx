import { useMemo, useState } from 'react'
import { Button, Card, Chip, EmptyState, PageHeader, SearchInput } from '../components/ui'
import { rupiah } from '../format'
import { Icon } from '../icons'
import { menuImageFor } from '../menuImages'
import type { Category, MenuItem } from '../types'

interface MenuProps {
  menus: MenuItem[]
  categories: Category[]
  loading: boolean
  onAdd: () => void
  onEdit: (menu: MenuItem) => void
  onDelete: (id: number) => void
}

export function Menu({ menus, categories, loading, onAdd, onEdit, onDelete }: MenuProps) {
  const [search, setSearch] = useState('')
  const availableCount = menus.filter((item) => item.available).length
  const soldOut = menus.filter((item) => !item.available)

  const visible = useMemo(() => menus.filter((item) =>
    !search.trim() || item.name.toLowerCase().includes(search.trim().toLowerCase()),
  ), [menus, search])

  return (
    <div className="screen">
      <PageHeader
        title="Menu"
        subtitle={`${availableCount} tersedia - ${soldOut.length} habis`}
        actions={<Button icon="plus" onClick={onAdd}>Tambah menu</Button>}
      />

      <Card className="info-strip">
        <div>
          <span className="muted">Ketersediaan hari ini</span>
          <div className="strip-values">
            <Chip tone="green">{availableCount} tersedia</Chip>
            <Chip tone="red">{soldOut.length} habis</Chip>
          </div>
        </div>
        <div>
          <span className="muted">Menu habis</span>
          <strong>{soldOut.length ? soldOut.map((item) => item.name).join(', ') : 'Tidak ada'}</strong>
        </div>
        <div>
          <span className="muted">Kategori</span>
          <strong>{categories.length} kategori</strong>
        </div>
      </Card>

      <Card className="table-card">
        <div className="table-toolbar table-toolbar-single">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari menu" />
          <span className="table-count muted">{visible.length} menu</span>
        </div>

        {loading ? (
          <div className="loading-row">Memuat menu...</div>
        ) : visible.length === 0 ? (
          <EmptyState icon="grid" title="Menu tidak ditemukan" description="Tambah menu baru untuk mulai berjualan." />
        ) : (
          <div className="responsive-table menu-table">
            <div className="rt-head rt-row">
              <span>Menu</span>
              <span>Kategori</span>
              <span>Harga</span>
              <span>Status</span>
              <span>Aksi</span>
            </div>
            {visible.map((item) => {
              const img = menuImageFor(item)
              return (
              <div className="rt-row" key={item.id}>
                <span data-label="Menu">
                  <span className="menu-row-title">
                    {img ? (
                      <span className="menu-row-thumb">
                        <img src={img} alt={item.name} loading="lazy" />
                      </span>
                    ) : null}
                    <strong>{item.name}</strong>
                  </span>
                </span>
                <span data-label="Kategori">{item.category_name}</span>
                <span data-label="Harga">{rupiah(item.price)}</span>
                <span data-label="Status"><Chip tone={item.available ? 'green' : 'red'}>{item.available ? 'Tersedia' : 'Habis'}</Chip></span>
                <span data-label="Aksi" className="row-actions">
                  <Button size="sm" variant="secondary" icon="edit" onClick={() => onEdit(item)}>Edit</Button>
                  <button type="button" className="icon-button danger" aria-label={`Hapus ${item.name}`} onClick={() => {
                    if (window.confirm(`Hapus menu "${item.name}"?`)) onDelete(item.id)
                  }}>
                    <Icon name="trash" size={15} />
                  </button>
                </span>
              </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
