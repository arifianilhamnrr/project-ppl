import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { savePhoto } from '../api'
import { Button, Card, Field, PageHeader } from '../components/ui'
import { errorMessage } from '../format'
import { Icon } from '../icons'
import { compressFileToJpeg } from '../image'
import { defaultMenuImageFor, menuImageFor } from '../menuImages'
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
  const [photoPath, setPhotoPath] = useState<string | null>(initial?.photo_path ?? null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(() => (initial ? menuImageFor(initial) : null))
  const [photoBusy, setPhotoBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const defaultPhoto = initial ? defaultMenuImageFor(initial) : null

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setPhotoBusy(true)
    setError('')
    try {
      const encoded = await compressFileToJpeg(file, 640, 0.85)
      const savedPath = await savePhoto(encoded.base64, `menu_${Date.now()}`)
      setPhotoPath(savedPath)
      setPhotoPreview(encoded.dataUrl)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPhotoBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function clearCustomPhoto() {
    setPhotoPath(null)
    setPhotoPreview(defaultPhoto)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (photoBusy) return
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
      photo_path: photoPath,
    })
  }

  return (
    <div className="screen">
      <PageHeader
        title={initial ? 'Edit menu' : 'Tambah menu'}
        actions={<Button variant="ghost" size="sm" onClick={onCancel}>Kembali</Button>}
      />

      <form className="form-layout" onSubmit={submit} noValidate>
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
              <Field label="Opsi penyajian">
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
              </Field>
            ) : null}
          </Card>

          <Card className="form-card soft">
            <Field label="Foto menu">
              <label className="photo-drop">
                {photoPreview ? <img src={photoPreview} alt="Pratinjau foto menu" /> : (
                  <span className="muted"><Icon name="image" size={18} /> Pilih foto menu</span>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(event) => void handlePhoto(event)}
                  disabled={photoBusy || busy}
                  aria-label="Pilih foto menu"
                />
              </label>
              <div className="photo-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon="image"
                  onClick={() => fileRef.current?.click()}
                  disabled={photoBusy || busy}
                  loading={photoBusy}
                >
                  {photoPreview ? 'Ganti foto' : 'Pilih foto'}
                </Button>
                {photoPath ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="trash"
                    onClick={clearCustomPhoto}
                    disabled={photoBusy || busy}
                  >
                    {defaultPhoto ? 'Reset foto' : 'Hapus'}
                  </Button>
                ) : null}
              </div>
            </Field>
            <div className="form-actions">
              <Button variant="secondary" onClick={onCancel}>Batal</Button>
              <Button type="submit" loading={busy || photoBusy}>Simpan</Button>
            </div>
          </Card>

          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>
      </form>
    </div>
  )
}
