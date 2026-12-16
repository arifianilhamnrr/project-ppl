import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { pay, printReceipt, savePhoto } from '../api'
import { Button, Card, Chip, Field, PageHeader } from '../components/ui'
import { errorMessage, rupiah } from '../format'
import { Icon } from '../icons'
import { captureVideoFrameToJpeg, compressFileToJpeg } from '../image'
import type { OrderDetail, PaymentMethod, Settings, Transaction } from '../types'

interface PaymentProps {
  order: OrderDetail
  method: PaymentMethod
  onMethodChange: (method: PaymentMethod) => void
  onBack: () => void
  onPaid: (transaction: Transaction, paidAmount: number | null, changeAmount: number) => void
  settings: Settings | null
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void
}

const DEFAULT_SETTINGS: Settings = {
  store_name: 'Angkringan Hiphop',
  printer_mode: 'none',
  printer_host: '',
  printer_port: 9100,
  printer_port_name: '',
  receipt_footer: 'Terima kasih',
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

function grouped(value: number): string {
  return value.toLocaleString('id-ID')
}

function describeCameraError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan atau pilih foto dari galeri.'
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'Kamera tidak ditemukan di perangkat ini. Gunakan Pilih dari galeri.'
    }
    if (error.name === 'NotReadableError') {
      return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut atau pilih dari galeri.'
    }
  }
  return errorMessage(error)
}

export function Payment({ order, method, onMethodChange, onBack, onPaid, settings, notify }: PaymentProps) {
  const [tendered, setTendered] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraDismissed, setCameraDismissed] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const fileRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const openingRef = useRef(false)

  const paidAmount = digitsOnly(tendered) ? Number(digitsOnly(tendered)) : 0
  const changeAmount = paidAmount - order.total
  const canPayCash = paidAmount >= order.total && order.total > 0

  const groups = useMemo(() => {
    const map = new Map<string, { qty: number; subtotal: number }>()
    for (const item of order.items) {
      const current = map.get(item.category_name) ?? { qty: 0, subtotal: 0 }
      current.qty += item.qty
      current.subtotal += item.subtotal
      map.set(item.category_name, current)
    }
    return [...map.entries()]
  }, [order.items])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraOpen(false)
    setCameraReady(false)
  }, [])

  const openCamera = useCallback(async (requestedFacing: 'environment' | 'user', silentError = false) => {
    if (openingRef.current) return
    setCameraError('')
    setCameraDismissed(false)
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg = 'Kamera dalam aplikasi tidak didukung di perangkat ini. Gunakan Pilih dari galeri.'
      setCameraError(msg)
      setCameraDismissed(true)
      if (!silentError) notify(msg, 'error')
      return
    }
    openingRef.current = true
    stopCamera()
    setBusy(true)
    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        })
      } catch (constraintError) {
        if (constraintError instanceof DOMException && constraintError.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        } else {
          throw constraintError
        }
      }
      streamRef.current = stream
      setFacingMode(requestedFacing)
      setCameraReady(false)
      setCameraOpen(true)
    } catch (error) {
      const msg = describeCameraError(error)
      setCameraError(msg)
      setCameraDismissed(true)
      if (!silentError) notify(msg, 'error')
    } finally {
      openingRef.current = false
      setBusy(false)
    }
  }, [notify, stopCamera])

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return
    const video = videoRef.current
    video.srcObject = streamRef.current
    void video.play().catch(() => undefined)
  }, [cameraOpen, facingMode])

  useEffect(() => {
    if (method !== 'qris') {
      stopCamera()
      setCameraDismissed(false)
      setCameraError('')
      return
    }
    if (!preview && !cameraOpen && !cameraDismissed) {
      void openCamera(facingMode, true)
    }
  }, [method, preview, cameraOpen, cameraDismissed, facingMode, openCamera, stopCamera])

  useEffect(() => () => stopCamera(), [stopCamera])

  async function captureFromCamera() {
    if (!videoRef.current) return
    setBusy(true)
    setCameraError('')
    try {
      const encoded = captureVideoFrameToJpeg(videoRef.current, 1280, 0.85)
      stopCamera()
      setPreview(encoded.dataUrl)
      const path = await savePhoto(encoded.base64, `bukti_${Date.now()}`)
      setPhotoPath(path)
      notify('Foto bukti tersimpan', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    stopCamera()
    setBusy(true)
    setCameraError('')
    try {
      const encoded = await compressFileToJpeg(file, 1280, 0.85)
      setPreview(encoded.dataUrl)
      const path = await savePhoto(encoded.base64, `bukti_${Date.now()}`)
      setPhotoPath(path)
      notify('Foto bukti tersimpan', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function finish(transaction: Transaction, paid: number | null, change: number) {
    try {
      const status = await printReceipt(transaction.id, settings ?? DEFAULT_SETTINGS)
      if (status) notify(status, 'info')
    } catch {
      // Cetak gagal tidak membatalkan transaksi yang sudah lunas.
    }
    onPaid(transaction, paid, change)
  }

  async function confirmCash() {
    if (!canPayCash) return
    setBusy(true)
    try {
      const transaction = await pay(order.id, 'tunai', null, paidAmount)
      await finish(transaction, paidAmount, transaction.change_amount)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function confirmQris() {
    if (!preview || !photoPath) return
    stopCamera()
    setBusy(true)
    try {
      const transaction = await pay(order.id, 'qris', photoPath, null)
      await finish(transaction, null, transaction.change_amount)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen">
      <PageHeader
        title={method === 'tunai' ? 'Pembayaran' : 'Pembayaran QRIS'}
        subtitle={`${order.item_count} item`}
        actions={<Button variant="ghost" size="sm" icon="arrowRight" onClick={() => { stopCamera(); onBack() }}>Kembali</Button>}
      />

      <Card className="payment-card">
        <div className="payment-left">
          <span className="section-label">Total tagihan</span>
          <strong className="payment-total">{rupiah(order.total)}</strong>
          <span className="muted">{order.item_count} item</span>

          <div className="payment-breakdown">
            {groups.map(([name, value]) => (
              <div className="breakdown-row" key={name}>
                <span>{name}</span>
                <span>{value.qty}x</span>
                <strong>{rupiah(value.subtotal)}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="payment-divider" />

        <div className="payment-right">
          <span className="section-label">Metode pembayaran</span>
          <div className="segmented" role="tablist" aria-label="Metode pembayaran">
            <button
              type="button"
              role="tab"
              aria-selected={method === 'tunai'}
              className={`segment${method === 'tunai' ? ' is-active' : ''}`}
              onClick={() => onMethodChange('tunai')}
            >
              <Icon name="wallet" size={15} /> Tunai
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'qris'}
              className={`segment${method === 'qris' ? ' is-active' : ''}`}
              onClick={() => onMethodChange('qris')}
            >
              <Icon name="qr" size={15} /> QRIS
            </button>
          </div>

          {method === 'tunai' ? (
            <div className="payment-form">
              <Field label="Uang diterima">
                <div className="money-input">
                  <span>Rp</span>
                  <input
                    inputMode="numeric"
                    type="text"
                    value={tendered ? grouped(paidAmount) : ''}
                    onChange={(event) => setTendered(digitsOnly(event.target.value))}
                    placeholder="0"
                    aria-label="Uang diterima"
                  />
                </div>
              </Field>
              <div className="quick-cash">
                <Button size="sm" variant="secondary" onClick={() => setTendered(String(order.total))}>Uang pas</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('40000')}>Rp40.000</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('50000')}>Rp50.000</Button>
                <Button size="sm" variant="secondary" onClick={() => setTendered('100000')}>Rp100.000</Button>
              </div>

              <span className="section-label">Kembalian</span>
              <strong className={`change-amount${changeAmount < 0 ? ' is-short' : ''}`}>
                {paidAmount ? rupiah(changeAmount) : '—'}
              </strong>
              {paidAmount > 0 && changeAmount < 0 ? (
                <p className="form-error">Uang diterima kurang {rupiah(-changeAmount)}</p>
              ) : null}

              <Button block icon="printer" onClick={confirmCash} disabled={!canPayCash || busy} loading={busy} className="payment-submit">
                Konfirmasi & cetak
              </Button>
            </div>
          ) : (
            <div className="payment-form">
              <div className={`qris-upload${cameraOpen ? ' is-camera' : ''}`}>
                {cameraOpen ? (
                  <video
                    ref={videoRef}
                    className="qris-video"
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => setCameraReady(true)}
                  />
                ) : preview ? (
                  <img src={preview} alt="Pratinjau foto bukti pembayaran" />
                ) : (
                  <div className="qris-placeholder">
                    <Icon name="camera" size={26} />
                    <span>Belum ada foto</span>
                  </div>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(event) => void handleFile(event)}
                aria-label="Pilih foto bukti dari galeri"
              />
              <div className="qris-actions">
                {cameraOpen ? (
                  <>
                    <Button
                      size="sm"
                      icon="camera"
                      onClick={() => void captureFromCamera()}
                      disabled={!cameraReady || busy}
                      loading={busy}
                    >
                      Jepret
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="refresh"
                      onClick={() => void openCamera(facingMode === 'environment' ? 'user' : 'environment')}
                      disabled={busy}
                    >
                      Balik
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="image"
                      onClick={() => fileRef.current?.click()}
                      disabled={busy}
                    >
                      Galeri
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="x"
                      onClick={() => { setCameraDismissed(true); stopCamera() }}
                      disabled={busy}
                    >
                      Tutup
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="camera"
                      onClick={() => void openCamera(facingMode)}
                      disabled={busy}
                    >
                      {preview ? 'Foto ulang' : 'Kamera'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="image"
                      onClick={() => fileRef.current?.click()}
                      disabled={busy}
                    >
                      Galeri
                    </Button>
                    {photoPath ? <Chip tone="green">Tersimpan</Chip> : null}
                  </>
                )}
              </div>
              {cameraError ? <p className="form-error" role="alert">{cameraError}</p> : null}
              <Button block icon="check" onClick={confirmQris} disabled={!photoPath || cameraOpen || busy} loading={busy} className="payment-submit">
                Konfirmasi
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
