import { useEffect, useState, type FormEvent } from 'react'
import { dbPath as getDbPath, isBrowserFallback } from '../api'
import { Button, Card, Chip, Field, PageHeader } from '../components/ui'
import { Icon } from '../icons'
import type { Role, Settings } from '../types'

interface SettingsProps {
  settings: Settings | null
  role: Role
  busy: boolean
  onSave: (settings: Settings) => void
  onBackup: (dest: string) => void
  onRestore: (src: string) => void
  onTestPrint: () => void
}

const EMPTY_SETTINGS: Settings = {
  store_name: 'Angkringan Hiphop',
  printer_mode: 'none',
  printer_host: '',
  printer_port: 9100,
  printer_port_name: '',
  receipt_footer: 'Terima kasih',
}

export function SettingsScreen({ settings, role, busy, onSave, onBackup, onRestore, onTestPrint }: SettingsProps) {
  const [draft, setDraft] = useState<Settings>(settings ?? EMPTY_SETTINGS)
  const [backupDest, setBackupDest] = useState('backup-angkringan.json')
  const [restoreSrc, setRestoreSrc] = useState('backup-angkringan.json')
  const [path, setPath] = useState('')
  const isOwner = role === 'owner'

  useEffect(() => {
    if (settings) setDraft(settings)
  }, [settings])

  useEffect(() => {
    let mounted = true
    getDbPath().then((value) => {
      if (mounted) setPath(value)
    }).catch(() => undefined)
    return () => { mounted = false }
  }, [])

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isOwner) return
    onSave({
      ...draft,
      store_name: draft.store_name.trim() || EMPTY_SETTINGS.store_name,
      printer_port: Number.isFinite(draft.printer_port) ? Math.max(0, Math.round(draft.printer_port)) : 9100,
    })
  }

  return (
    <div className="screen">
      <PageHeader
        title="Pengaturan"
        subtitle="Printer struk, identitas toko, dan cadangan data"
        actions={isBrowserFallback() ? <Chip tone="accent">Mode browser</Chip> : undefined}
      />

      <form className="settings-layout" onSubmit={submit} noValidate>
        <Card className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><Icon name="printer" size={19} /></span>
            <div>
              <h2 className="section-title">Printer struk</h2>
              <p className="muted">Pilih metode cetak setelah pembayaran lunas.</p>
            </div>
          </div>
          <Field label="Mode printer">
            <select className="input select" value={draft.printer_mode} onChange={(event) => update('printer_mode', event.target.value)} disabled={!isOwner}>
              <option value="none">Tidak ada printer</option>
              <option value="network">Printer jaringan (TCP)</option>
              <option value="serial">Printer serial (USB/COM)</option>
            </select>
          </Field>
          {draft.printer_mode === 'network' ? (
            <div className="form-row">
              <Field label="Host printer">
                <input className="input" value={draft.printer_host} onChange={(event) => update('printer_host', event.target.value)} placeholder="192.168.1.50" disabled={!isOwner} />
              </Field>
              <Field label="Port">
                <input className="input" inputMode="numeric" value={draft.printer_port} onChange={(event) => update('printer_port', Number(event.target.value))} disabled={!isOwner} />
              </Field>
            </div>
          ) : null}
          {draft.printer_mode === 'serial' ? (
            <Field label="Nama port">
              <input className="input" value={draft.printer_port_name} onChange={(event) => update('printer_port_name', event.target.value)} placeholder="/dev/usb/lp0 atau COM3" disabled={!isOwner} />
            </Field>
          ) : null}
          <Button variant="secondary" size="sm" icon="printer" onClick={onTestPrint}>Cetak struk uji</Button>
        </Card>

        <Card className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><Icon name="store" size={19} /></span>
            <div>
              <h2 className="section-title">Identitas struk</h2>
              <p className="muted">Nama toko dan pesan di bawah struk.</p>
            </div>
          </div>
          <Field label="Nama toko">
            <input className="input" value={draft.store_name} onChange={(event) => update('store_name', event.target.value)} disabled={!isOwner} />
          </Field>
          <Field label="Footer struk">
            <input className="input" value={draft.receipt_footer} onChange={(event) => update('receipt_footer', event.target.value)} disabled={!isOwner} />
          </Field>
          {isOwner ? (
            <Button type="submit" loading={busy}>Simpan pengaturan</Button>
          ) : (
            <p className="help-text muted">Hanya owner yang dapat mengubah pengaturan.</p>
          )}
        </Card>

        <Card className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><Icon name="database" size={19} /></span>
            <div>
              <h2 className="section-title">Cadangan data</h2>
              <p className="muted">Lokasi database: <code>{path || 'memuat...'}</code></p>
            </div>
          </div>
          <div className="backup-grid">
            <Card className="backup-card">
              <strong>Backup database</strong>
              <p className="muted">Simpan salinan data ke lokasi yang dipilih.</p>
              <input className="input" value={backupDest} onChange={(event) => setBackupDest(event.target.value)} placeholder="Nama file backup" aria-label="Lokasi backup" />
              <Button variant="secondary" size="sm" icon="database" onClick={() => onBackup(backupDest)} disabled={busy || !isOwner}>
                Buat backup
              </Button>
            </Card>
            <Card className="backup-card">
              <strong>Restore database</strong>
              <p className="muted">Pulihkan data dari file backup sebelumnya.</p>
              <input className="input" value={restoreSrc} onChange={(event) => setRestoreSrc(event.target.value)} placeholder="Nama file backup" aria-label="Lokasi restore" />
              <Button variant="secondary" size="sm" icon="refresh" onClick={() => onRestore(restoreSrc)} disabled={busy || !isOwner}>
                Pulihkan data
              </Button>
            </Card>
          </div>
          {isBrowserFallback() ? (
            <p className="help-text muted">Di browser, backup disimpan pada localStorage dengan nama kunci di atas.</p>
          ) : null}
        </Card>
      </form>
    </div>
  )
}
