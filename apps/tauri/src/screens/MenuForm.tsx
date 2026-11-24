import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Button, Card, Field, PageHeader } from '../components/ui'
import { Icon } from '../icons'
import type { Category, MenuItem, NewMenu } from '../types'

interface MenuFormProps {
  initial: MenuItem | null
  categories: Category[]
  busy: boolean
  onSave: (input: NewMenu) => void
  onCancel: () => void
}

export function MenuForm({ initial, categories, busy, onSave, onCancel }: MenuFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? categories[0]?.id ?? 0)
  const [price, setPrice] = useState(initial ? String(initial.price) : '')
  const [available, setAvailable] = useState(initial?.available ?? true)
  const [servingOptions, setServingOptions] = useState<string[]>(initial?.serving_options ?? [])
  const [photo, setPhoto] = useState<string | null>(null)
  const [error, setError] = useState('')

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setPhoto(String(reader.result))
    reader.readAsDataURL(file)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const numericPrice = Number(price)
    if (!name.trim()) return setError('Nama menu wajib diisi')
    if (!categoryId) return setError('Pilih kategori terlebih dahulu')
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return setError('Harga harus lebih dari 0')
    setError('')
    onSave({
      category_id: categoryId,
      name: name.trim(),
      price: Math.round(numericPrice),
      available,
      serving_options: servingOptions,
    })
  }

  return (
    <div className="screen">
      <PageHeader
        title={initial ? 'Edit menu' : 'Tambah menu'}
        subtitle={initial ? 'Perbarui data menu di katalog penjualan' : 'Buat menu baru untuk katalog penjualan'}
      />

      <form className="form-layout" onSubmit={submit} noValidate>
        <div className="form-intro">
          <h2 className="section-title">Informasi dasar</h2>
          <p className="muted">Nama, kategori, harga, dan status yang digunakan pada POS.</p>
          <h2 className="section-title form-intro-second">Foto menu</h2>
          <p className="muted">Foto ditampilkan pada layar POS agar menu mudah dikenali.</p>
        </div>

        <div className="form-main">
          <Card className="form-card soft">
            <Field label="Nama menu">
              <input
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Contoh: Nasi Bakar Jamur"
              />
            </Field>
            <div className="form-row">
              <Field label="Kategori">
                <select className="input select" value={categoryId} onChange={(event) => setCategoryId(Number(event.target.value))}>
                  <option value={0}>Pilih kategori</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Harga satuan">
                <input
                  className="input"
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(event.target.value.replace(/\D/g, ''))}
                  placeholder="Rp0"
                />
              </Field>
            </div>
            <Field label="Ketersediaan">
              <select className="input select" value={available ? 'available' : 'soldout'} onChange={(event) => setAvailable(event.target.value === 'available')}>
                <option value="available">Tersedia</option>
                <option value="soldout">Habis</option>
              </select>
            </Field>
            {categories.find((category) => category.id === categoryId)?.name === 'Minuman' ? (
              <Field label="Pilihan penyajian">
                <div className="serving-options">
                  {(['Panas', 'Dingin'] as const).map((option) => (
                    <label key={option} className="serving-option">
                      <input
                        type="checkbox"
                        checked={servingOptions.includes(option)}
                        onChange={(event) => setServingOptions((current) =>
                          event.target.checked
                            ? Array.from(new Set([...current, option]))
                            : current.filter((item) => item !== option))}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
                <p className="help-text muted">Centang penyajian yang boleh dipilih kasir saat memesan menu ini.</p>
              </Field>
            ) : null}
          </Card>

          <Card className="form-card soft">
            <label className="photo-drop">
              {photo ? <img src={photo} alt="Pratinjau foto menu" /> : (
                <span className="muted"><Icon name="camera" size={18} /> Pilih foto menu</span>
              )}
              <input type="file" accept="image/*" className="visually-hidden" onChange={handlePhoto} aria-label="Pilih foto menu" />
            </label>
            {/* Kontrak NewMenu belum memiliki field foto; pratinjau ini hanya lokal. */}
            <p className="help-text muted">Foto saat ini hanya pratinjau lokal (belum menjadi field pada kontrak data).</p>
            <div className="form-actions">
              <Button variant="secondary" onClick={onCancel}>Batal</Button>
              <Button type="submit" loading={busy}>{initial ? 'Simpan perubahan' : 'Simpan menu'}</Button>
            </div>
          </Card>

          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>
      </form>
    </div>
  )
}
