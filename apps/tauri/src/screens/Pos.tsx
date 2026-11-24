import { useMemo, useState } from 'react'
import { Button, Card, Chip, EmptyState, Modal, PageHeader, SearchInput } from '../components/ui'
import { Icon } from '../icons'
import { rupiah } from '../format'
import type { Category, MenuItem, OrderDetail } from '../types'

interface PosProps {
  categories: Category[]
  menu: MenuItem[]
  order: OrderDetail | null
  busy: boolean
  onAdd: (menuId: number, serving?: string | null) => void
  onChangeQty: (menuId: number, qty: number) => void
  onRemove: (menuId: number) => void
  onCheckout: () => void
  onViewMenu: () => void
  canViewMenu: boolean
}

const THUMB_COLORS = ['#c94f2d', '#a4804c', '#7d8f7a', '#b06a48', '#8d6a48']

interface CartBodyProps {
  order: OrderDetail | null
  busy: boolean
  onChangeQty: (menuId: number, qty: number) => void
  onRemove: (menuId: number) => void
  onCheckout: () => void
}

function CartBody({ order, busy, onChangeQty, onRemove, onCheckout }: CartBodyProps) {
  if (!order || order.items.length === 0) {
    return <EmptyState icon="cart" title="Keranjang kosong" description="Pilih menu untuk memulai pesanan." />
  }
  return (
    <>
      <div className="cart-lines">
        {order.items.map((item) => (
          <div className="cart-line" key={item.menu_id}>
            <div className="cart-line-top">
              <strong>{item.name}</strong>
              {item.serving ? <span className="muted">({item.serving})</span> : null}
              <button
                type="button"
                className="icon-button subtle"
                onClick={() => onRemove(item.menu_id)}
                disabled={busy}
                aria-label={`Hapus ${item.name}`}
              >
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="cart-line-bottom">
              <span className="qty-control">
                <button type="button" className="qty-btn" onClick={() => onChangeQty(item.menu_id, item.qty - 1)} disabled={busy} aria-label="Kurangi jumlah">
                  <Icon name="minus" size={13} />
                </button>
                <span>{item.qty}</span>
                <button type="button" className="qty-btn" onClick={() => onChangeQty(item.menu_id, item.qty + 1)} disabled={busy} aria-label="Tambah jumlah">
                  <Icon name="plus" size={13} />
                </button>
              </span>
              <strong className="cart-line-price">{rupiah(item.subtotal)}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="cart-total">
        <span>Total</span>
        <strong>{rupiah(order.total)}</strong>
      </div>
      <Button block icon="arrowRight" onClick={onCheckout} disabled={busy}>Pilih pembayaran</Button>
    </>
  )
}

export function Pos({
  categories, menu, order, busy, onAdd, onChangeQty, onRemove, onCheckout, onViewMenu, canViewMenu,
}: PosProps) {
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [serving, setServing] = useState<'Panas' | 'Dingin'>('Dingin')

  const visibleMenu = useMemo(() => menu.filter((item) => {
    if (!item.available) return false
    if (selectedCategory !== 'all' && item.category_id !== selectedCategory) return false
    if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  }), [menu, selectedCategory, search])

  const unavailable = menu.filter((item) => !item.available)
  const itemCount = order?.item_count ?? 0
  const total = order?.total ?? 0

  return (
    <div className="screen">
      <PageHeader title="Pesan baru" subtitle={`${itemCount} item - Total ${rupiah(total)}`} />

      <div className="pos-layout">
        <div className="pos-left">
          <div className="pos-tools">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari menu" />
            <div className="serving-toggle" aria-label="Pilihan penyajian minuman">
              <span className="muted">Penyajian minuman</span>
              {(['Panas', 'Dingin'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`chip${serving === option ? ' is-active' : ''}`}
                  aria-pressed={serving === option}
                  onClick={() => setServing(option)}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className="category-tabs" role="tablist" aria-label="Kategori menu">
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'all'}
                className={`category-tab${selectedCategory === 'all' ? ' is-active' : ''}`}
                onClick={() => setSelectedCategory('all')}
              >
                Semua menu
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === category.id}
                  className={`category-tab${selectedCategory === category.id ? ' is-active' : ''}`}
                  onClick={() => setSelectedCategory(category.id)}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          {visibleMenu.length === 0 ? (
            <EmptyState icon="search" title="Menu tidak ditemukan" description="Coba kata kunci atau kategori lain." />
          ) : (
            <div className="menu-grid">
              {visibleMenu.map((item: MenuItem) => (
                <article className="menu-tile" key={item.id}>
                  <span className="menu-thumb" style={{ backgroundColor: THUMB_COLORS[item.id % THUMB_COLORS.length] }} aria-hidden="true" />
                  <div className="menu-tile-info">
                    <strong>{item.name}</strong>
                    <span className="muted">{item.category_name}</span>
                    <strong className="menu-price">{rupiah(item.price)}</strong>
                  </div>
                  <button
                    type="button"
                    className="add-button"
                    onClick={() => onAdd(item.id, item.category_name === 'Minuman' ? serving : null)}
                    disabled={busy}
                    aria-label={`Tambah ${item.name}`}
                  >
                    <Icon name="plus" size={17} />
                  </button>
                </article>
              ))}
            </div>
          )}

          <Card className="availability-card">
            <div className="availability-head">
              <strong>Ketersediaan menu</strong>
              <div className="availability-chips">
                <Chip tone="green">{menu.length - unavailable.length} tersedia</Chip>
                <Chip tone="red">{unavailable.length} habis</Chip>
              </div>
            </div>
            <div className="availability-foot">
              <span className="muted">{unavailable.length ? unavailable.map((item) => item.name).join(', ') : 'Semua menu tersedia'}</span>
              {canViewMenu ? (
                <Button variant="secondary" size="sm" onClick={onViewMenu}>Lihat menu</Button>
              ) : null}
            </div>
          </Card>
        </div>

        <Card className="cart-panel">
          <div className="cart-head">
            <h2>Keranjang</h2>
            <span className="muted">{itemCount} item</span>
          </div>
          <CartBody order={order} busy={busy} onChangeQty={onChangeQty} onRemove={onRemove} onCheckout={() => {
            setCartOpen(false)
            onCheckout()
          }} />
        </Card>
      </div>

      <div className="mobile-cart-bar">
        <div>
          <span className="muted">{itemCount} item</span>
          <strong>{rupiah(total)}</strong>
        </div>
        <Button variant="secondary" onClick={() => setCartOpen(true)} disabled={busy}>Bayar</Button>
      </div>

      {cartOpen ? (
        <Modal title="Keranjang" onClose={() => setCartOpen(false)}>
          <CartBody order={order} busy={busy} onChangeQty={onChangeQty} onRemove={onRemove} onCheckout={() => {
            setCartOpen(false)
            onCheckout()
          }} />
        </Modal>
      ) : null}
    </div>
  )
}
