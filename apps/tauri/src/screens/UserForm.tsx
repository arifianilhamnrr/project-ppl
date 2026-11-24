import { useState, type FormEvent } from 'react'
import { Button, Card, Field, PageHeader } from '../components/ui'
import type { NewUser, Role, User } from '../types'

interface UserFormProps {
  initial: User | null
  busy: boolean
  onSave: (input: NewUser) => void
  onCancel: () => void
}

export function UserForm({ initial, busy, onSave, onCancel }: UserFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [username, setUsername] = useState(initial?.username ?? '')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>(initial?.role ?? 'kasir')
  const [active, setActive] = useState(initial?.active ?? true)
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return setError('Nama wajib diisi')
    if (!username.trim()) return setError('Username wajib diisi')
    if (!password) return setError('Kata sandi wajib diisi')
    setError('')
    onSave({
      name: name.trim(),
      username: username.trim().toLowerCase(),
      password,
      role,
      active,
    })
  }

  return (
    <div className="screen">
      <PageHeader
        title={initial ? 'Edit akun' : 'Tambah akun'}
        subtitle={initial ? 'Perbarui data akun dan hak aksesnya' : 'Buat akun baru untuk kasir atau owner'}
      />

      <form className="form-layout" onSubmit={submit} noValidate>
        <div className="form-intro">
          <h2 className="section-title">Informasi akun</h2>
          <p className="muted">Username digunakan untuk masuk. Kata sandi akan disimpan aman oleh backend.</p>
          <h2 className="section-title form-intro-second">Hak akses</h2>
          <p className="muted">Peran menentukan menu yang tersedia setelah masuk.</p>
        </div>

        <div className="form-main">
          <Card className="form-card soft">
            <Field label="Nama">
              <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Ahmad Fauzi" />
            </Field>
            <Field label="Username">
              <input className="input" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Contoh: ahmad_kasir" />
            </Field>
            <Field label="Kata sandi" hint={initial ? 'Isi kata sandi baru untuk akun ini.' : undefined}>
              <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" />
            </Field>
            <div className="form-row">
              <Field label="Peran">
                <select className="input select" value={role} onChange={(event) => setRole(event.target.value as Role)}>
                  <option value="kasir">Kasir</option>
                  <option value="owner">Owner</option>
                </select>
              </Field>
              <Field label="Status">
                <select className="input select" value={active ? 'active' : 'inactive'} onChange={(event) => setActive(event.target.value === 'active')}>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </Field>
            </div>
          </Card>

          <Card className="form-card soft">
            <p className="help-text muted">
              Akun nonaktif tidak bisa masuk. Peran owner memiliki akses penuh termasuk pengaturan dan rekap penjualan.
            </p>
            <div className="form-actions">
              <Button variant="secondary" onClick={onCancel}>Batal</Button>
              <Button type="submit" loading={busy}>{initial ? 'Simpan perubahan' : 'Simpan akun'}</Button>
            </div>
          </Card>

          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>
      </form>
    </div>
  )
}
