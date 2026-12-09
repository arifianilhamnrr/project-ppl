import { useMemo, useState } from 'react'
import { Button, Card, Chip, EmptyState, Field, Modal, PageHeader, SearchInput } from '../components/ui'
import { Icon } from '../icons'
import { rupiah } from '../format'
import { menuImageFor } from '../menuImages'
import type { Category, MenuItem, OrderDetail } from '../types'

interface PosProps {
  categories: Category[]
  menu: MenuItem[]
  order: OrderDetail | null
  busy: boolean
  onAdd: (menuId: number, serving?: string | null, qty?: number) => void
  onChangeQty: (menuId: number, qty: number, serving?: string | null) => void
  onRemove: (menuId: number, serving?: string | null) => void
  onCheckout: () => void
  onViewMenu: () => void
  canViewMenu: boolean
}

const THUMB_COLORS = ['#c94f2d', '#a4804c', '#7d8f7a', '#b06a48', '#8d6a48']

interface CartBodyProps {
  order: OrderDetail | null
  busy: boolean
  onChangeQty: (menuId: number, qty: number, serving?: string | null) => void
  onRemove: (menuId: number, serving?: string | null) => void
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
          <div className="cart-line" key={`${item.menu_id}-${item.serving ?? ''}`}>
            <div className="cart-line-top">
              <strong>{item.name}</strong>
              {item.serving ? <span className="muted">({item.serving})</span> : null}
              <button
                type="button"
                className="icon-button subtle"
                onClick={() => onRemove(item.menu_id, item.serving)}
                disabled={busy}
                aria-label={`Hapus ${item.name}`}
              >
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="cart-line-bottom">
              <span className="qty-control">
                <button type="button" className="qty-btn" onClick={() => onChangeQty(item.menu_id, item.qty - 1, item.serving)} disabled={busy} aria-label="Kurangi jumlah">
                  <Icon name="minus" size={13} />
                </button>
                <span>{item.qty}</span>
                <button type="button" className="qty-btn" onClick={() => onChangeQty(item.menu_id, item.qty + 1, item.serving)} disabled={busy} aria-label="Tambah jumlah">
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
  const [servingPrompt, setServingPrompt] = useState<MenuItem | null>(null)
  const [servingChoice, setServingChoice] = useState('Dingin')
  const [servingQty, setServingQty] = useState(1)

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

      <div className={`pos-layout${itemCount > 0 ? ' has-mobile-cart' : ''}`}>
        <div className="pos-left">
          <div className="pos-tools">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari menu" />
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
              {visibleMenu.map((item: MenuItem) => {
                const img = menuImageFor(item)
                return (
                <article className="menu-tile" key={item.id}>
                  {img ? (
                    <span className="menu-thumb">
                      <img src={img} alt={item.name} loading="lazy" />
                    </span>
                  ) : (
                    <span className="menu-thumb" style={{ backgroundColor: THUMB_COLORS[item.id % THUMB_COLORS.length] }} aria-hidden="true" />
                  )}
                  <div className="menu-tile-info">
                    <strong>{item.name}</strong>
                    <span className="muted">{item.category_name}</span>
                    <strong className="menu-price">{rupiah(item.price)}</strong>
                  </div>
                  <button
                    type="button"
                    className="add-button"
                    onClick={() => {
                      if (item.serving_options.length > 0) {
                        setServingPrompt(item)
                        setServingChoice(item.serving_options[0])
                        setServingQty(1)
                      } else {
                        onAdd(item.id)
                      }
                    }}
                    disabled={busy}
                    aria-label={`Tambah ${item.name}`}
                  >
                    <Icon name="plus" size={17} />
                  </button>
                </article>
                )
              })}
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
            <h2>Detail pesanan</h2>
            <span className="muted">{itemCount} item</span>
          </div>
          <CartBody order={order} busy={busy} onChangeQty={onChangeQty} onRemove={onRemove} onCheckout={() => {
            setCartOpen(false)
            onCheckout()
          }} />
        </Card>
      </div>

      {itemCount > 0 ? (
        <div className="mobile-cart-bar">
          <button
            type="button"
            className="mobile-cart-summary"
            onClick={() => setCartOpen(true)}
            disabled={busy}
            aria-label="Lihat detail pesanan"
          >
            <span className="muted">{itemCount} item · Lihat detail</span>
            <strong>{rupiah(total)}</strong>
          </button>
          <div className="mobile-cart-actions">
            <Button size="sm" variant="secondary" className="mobile-cart-detail" onClick={() => setCartOpen(true)} disabled={busy}>Detail</Button>
            <Button size="sm" variant="secondary" onClick={onCheckout} disabled={busy}>Bayar</Button>
          </div>
        </div>
      ) : null}

      {cartOpen ? (
        <Modal title="Detail pesanan" onClose={() => setCartOpen(false)}>
          <CartBody order={order} busy={busy} onChangeQty={onChangeQty} onRemove={onRemove} onCheckout={() => {
            setCartOpen(false)
            onCheckout()
          }} />
        </Modal>
      ) : null}

      {servingPrompt ? (
        <Modal title={`Penyajian ${servingPrompt.name}`} onClose={() => setServingPrompt(null)}>
          <div className="serving-prompt">
            <p className="muted">Pilih penyajian dan jumlah untuk menu ini.</p>
            <div className="serving-options">
              {servingPrompt.serving_options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`chip${servingChoice === option ? ' is-active' : ''}`}
                  aria-pressed={servingChoice === option}
                  onClick={() => setServingChoice(option)}
                >
                  {option}
                </button>
              ))}
            </div>
            <Field label="Jumlah">
              <input
                className="input"
                inputMode="numeric"
                value={servingQty}
                onChange={(event) => setServingQty(Math.max(1, Number(event.target.value.replace(/\D/g, '')) || 1))}
              />
            </Field>
            <div className="form-actions">
              <Button variant="secondary" onClick={() => setServingPrompt(null)}>Batal</Button>
              <Button
                loading={busy}
                onClick={() => {
                  onAdd(servingPrompt.id, servingChoice, servingQty)
                  setServingPrompt(null)
                }}
              >
                Tambah ke pesanan
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
