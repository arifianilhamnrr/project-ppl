import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api'
import { Shell } from './components/Shell'
import { Button, Card, EmptyState, Modal, Toast, type ToastMessage } from './components/ui'
import { errorMessage, rupiah } from './format'
import { Icon } from './icons'
import { isOwnerScreen, type Screen } from './navigation'
import { History } from './screens/History'
import { Login } from './screens/Login'
import { Menu } from './screens/Menu'
import { MenuForm } from './screens/MenuForm'
import { Overview } from './screens/Overview'
import { Payment } from './screens/Payment'
import { Pos } from './screens/Pos'
import { Report } from './screens/Report'
import { SettingsScreen } from './screens/Settings'
import { Success } from './screens/Success'
import { UserForm } from './screens/UserForm'
import { Users } from './screens/Users'
import type {
  AuthUser, Category, DailyReport, MenuItem, NewMenu, NewUser,
  OrderDetail, OrderItem, PaymentMethod, Settings, Transaction,
  TransactionDetail, User,
} from './types'

const AUTH_KEY = 'angkringan-pos-auth-v1'

const DEFAULT_SETTINGS: Settings = {
  store_name: 'Angkringan Hiphop',
  printer_mode: 'none',
  printer_host: '',
  printer_port: 9100,
  printer_port_name: '',
  receipt_footer: 'Terima kasih',
}

interface PaidResult {
  transaction: Transaction
  paidAmount: number | null
  changeAmount: number
  items: OrderItem[]
}

export default function App() {
  const [auth, setAuth] = useState<AuthUser | null>(null)
  const [booting, setBooting] = useState(true)
  const [screen, setScreen] = useState<Screen>('pos')
  const [categories, setCategories] = useState<Category[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [method, setMethod] = useState<PaymentMethod>('tunai')
  const [paid, setPaid] = useState<PaidResult | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [report, setReport] = useState<DailyReport | null>(null)
  const [date, setDate] = useState(() => {
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  })
  const [users, setUsers] = useState<User[]>([])
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [detail, setDetail] = useState<TransactionDetail | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const [screenLoading, setScreenLoading] = useState(false)
  const toastCounter = useRef(0)

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    toastCounter.current += 1
    setToast({ id: toastCounter.current, text, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const bootstrap = useCallback(async (user: AuthUser) => {
    try {
      const [cats, items, st] = await Promise.all([
        api.listCategories(), api.listMenu(), api.getSettings(),
      ])
      setCategories(cats)
      setMenuItems(items)
      setSettings(st)
      setScreen(user.role === 'owner' ? 'overview' : 'pos')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }, [notify])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_KEY)
      if (raw) {
        const user = JSON.parse(raw) as AuthUser
        if (user?.id && user?.role) {
          setAuth(user)
          void bootstrap(user)
        } else {
          localStorage.removeItem(AUTH_KEY)
        }
      }
    } catch {
      localStorage.removeItem(AUTH_KEY)
    }
    setBooting(false)
  }, [bootstrap])

  useEffect(() => {
    if (!auth) return
    let cancelled = false
    const load = async () => {
      setScreenLoading(true)
      try {
        if (screen === 'history' || screen === 'overview') {
          setTransactions(await api.listTransactions(auth.role, 100, auth.id))
        }
        if (screen === 'report' || screen === 'overview') {
          setReport(await api.dailyReport(auth.role, date, auth.id))
        }
        if (screen === 'menu' || screen === 'menu-form') {
          const [items, cats] = await Promise.all([api.listMenu(), api.listCategories()])
          if (!cancelled) {
            setMenuItems(items)
            setCategories(cats)
          }
        }
        if (screen === 'users' || screen === 'user-form') {
          setUsers(await api.listUsers(auth.role))
        }
        if (screen === 'settings') {
          setSettings(await api.getSettings())
        }
      } catch (error) {
        if (!cancelled) notify(errorMessage(error), 'error')
      } finally {
        if (!cancelled) setScreenLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [screen, auth, date, notify])

  function navigate(next: Screen) {
    if (auth?.role === 'kasir' && isOwnerScreen(next)) {
      notify('Akses ini hanya untuk owner', 'error')
      return
    }
    setScreen(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleLogin(username: string, password: string) {
    setBusy(true)
    try {
      const user = await api.login(username, password)
      localStorage.setItem(AUTH_KEY, JSON.stringify(user))
      setAuth(user)
      await bootstrap(user)
      notify(`Selamat datang, ${user.name}`, 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_KEY)
    setAuth(null)
    setScreen('pos')
    setOrder(null)
    setPaid(null)
    setDetail(null)
    notify('Anda telah keluar', 'info')
  }

  async function addToCart(menuId: number, serving?: string | null, qty = 1) {
    if (!auth || !menuId) return
    setBusy(true)
    try {
      let current = order
      if (!current) {
        current = await api.createOrder(auth.id)
        setOrder(current)
      }
      setOrder(serving
        ? await api.addItemWithServing(current.id, menuId, qty, serving)
        : await api.addItem(current.id, menuId, qty))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function changeQty(menuId: number, qty: number, serving?: string | null) {
    if (!order) return
    setBusy(true)
    try {
      const updated = qty <= 0
        ? (serving
          ? await api.removeItemWithServing(order.id, menuId, serving)
          : await api.removeItem(order.id, menuId))
        : (serving
          ? await api.setItemQtyWithServing(order.id, menuId, serving, qty)
          : await api.setItemQty(order.id, menuId, qty))
      setOrder(updated)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function removeFromCart(menuId: number, serving?: string | null) {
    if (!order) return
    setBusy(true)
    try {
      setOrder(serving
        ? await api.removeItemWithServing(order.id, menuId, serving)
        : await api.removeItem(order.id, menuId))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  function checkout() {
    if (!order || order.items.length === 0) {
      notify('Keranjang masih kosong', 'error')
      return
    }
    setMethod('tunai')
    navigate('payment')
  }

  function handlePaid(transaction: Transaction, paidAmount: number | null, changeAmount: number) {
    setPaid({ transaction, paidAmount, changeAmount, items: order?.items ?? [] })
    setOrder(null)
    navigate('success')
    notify(`Transaksi ${transaction.code} berhasil`, 'success')
  }

  async function reprint(transactionId: number) {
    try {
      const status = await api.printReceipt(transactionId, settings ?? DEFAULT_SETTINGS)
      notify(status, 'info')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  async function openDetail(id: number) {
    try {
      setDetail(await api.getTransaction(id))
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  async function saveMenu(input: NewMenu) {
    if (!auth) return
    setBusy(true)
    try {
      if (editingMenu) await api.updateMenu(auth.role, editingMenu.id, input)
      else await api.createMenu(auth.role, input)
      notify('Menu berhasil disimpan', 'success')
      setMenuItems(await api.listMenu())
      setEditingMenu(null)
      navigate('menu')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function deleteMenu(id: number) {
    if (!auth) return
    try {
      await api.deleteMenu(auth.role, id)
      setMenuItems(await api.listMenu())
      notify('Menu dihapus', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  async function saveUser(input: NewUser) {
    if (!auth) return
    setBusy(true)
    try {
      const saved = editingUser
        ? await api.updateUser(auth.role, editingUser.id, input)
        : await api.createUser(auth.role, input)
      if (editingUser && editingUser.id === auth.id) {
        const updatedAuth: AuthUser = {
          id: saved.id,
          name: saved.name,
          username: saved.username,
          role: saved.role,
        }
        localStorage.setItem(AUTH_KEY, JSON.stringify(updatedAuth))
        setAuth(updatedAuth)
      }
      notify('Akun berhasil disimpan', 'success')
      setUsers(await api.listUsers(auth.role))
      setEditingUser(null)
      navigate('users')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function deleteUser(id: number) {
    if (!auth) return
    try {
      await api.deleteUser(auth.role, id)
      setUsers(await api.listUsers(auth.role))
      notify('Akun dihapus', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  async function saveSettings(next: Settings) {
    if (!auth) return
    setBusy(true)
    try {
      setSettings(await api.updateSettings(auth.role, next))
      notify('Pengaturan berhasil disimpan', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function backup(dest: string) {
    if (!auth) return
    setBusy(true)
    try {
      await api.backupDb(dest, auth.role)
      notify(`Backup tersimpan: ${dest}`, 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function restore(src: string) {
    if (!auth) return
    setBusy(true)
    try {
      await api.restoreDb(src, auth.role)
      const [cats, items, st, userList] = await Promise.all([
        api.listCategories(), api.listMenu(), api.getSettings(), api.listUsers(auth.role),
      ])
      setCategories(cats)
      setMenuItems(items)
      setSettings(st)
      setUsers(userList)
      notify('Data berhasil dipulihkan', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function testPrint() {
    try {
      const list = transactions.length
        ? transactions
        : await api.listTransactions(auth?.role ?? 'kasir', 1, auth?.id ?? null)
      if (!list.length) {
        notify('Belum ada transaksi untuk dicetak', 'info')
        return
      }
      notify(await api.printReceipt(list[0].id, settings ?? DEFAULT_SETTINGS), 'info')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  function renderScreen() {
    if (auth?.role === 'kasir' && isOwnerScreen(screen)) {
      return <Card><EmptyState icon="shield" title="Akses ditolak" description="Halaman ini hanya tersedia untuk owner." /></Card>
    }

    switch (screen) {
      case 'pos':
        return (
          <Pos
            categories={categories}
            menu={menuItems}
            order={order}
            busy={busy}
            onAdd={addToCart}
            onChangeQty={changeQty}
            onRemove={removeFromCart}
            onCheckout={checkout}
            onViewMenu={() => navigate('menu')}
            canViewMenu={auth?.role === 'owner'}
          />
        )
      case 'payment':
        return order ? (
          <Payment
            order={order}
            method={method}
            onMethodChange={setMethod}
            onBack={() => navigate('pos')}
            onPaid={handlePaid}
            settings={settings}
            notify={notify}
          />
        ) : (
          <Card><EmptyState icon="cart" title="Tidak ada pesanan" description="Buat pesanan baru terlebih dahulu." />
            <Button onClick={() => navigate('pos')}>Kembali ke kasir</Button>
          </Card>
        )
      case 'success':
        return paid ? (
          <Success
            transaction={paid.transaction}
            paidAmount={paid.paidAmount}
            changeAmount={paid.changeAmount}
            items={paid.items}
            settings={settings}
            onNew={() => { setPaid(null); setOrder(null); navigate('pos') }}
            onReprint={() => void reprint(paid.transaction.id)}
          />
        ) : (
          <Card><EmptyState icon="check" title="Tidak ada transaksi terbaru" />
            <Button onClick={() => navigate('pos')}>Buat transaksi</Button>
          </Card>
        )
      case 'history':
        return <History transactions={transactions} loading={screenLoading} onDetail={(id) => void openDetail(id)} />
      case 'report':
        return (
          <Report
            report={report}
            date={date}
            onDateChange={setDate}
            onPrint={() => { window.print(); notify('Laporan dikirim ke pencetak', 'info') }}
            loading={screenLoading}
          />
        )
      case 'overview':
        return (
          <Overview
            report={report}
            transactions={transactions}
            date={date}
            onDateChange={setDate}
            onViewAll={() => navigate('history')}
            onDetail={(id) => void openDetail(id)}
            loading={screenLoading}
          />
        )
      case 'menu':
        return (
          <Menu
            menus={menuItems}
            categories={categories}
            loading={screenLoading}
            onAdd={() => { setEditingMenu(null); navigate('menu-form') }}
            onEdit={(item) => { setEditingMenu(item); navigate('menu-form') }}
            onDelete={(id) => void deleteMenu(id)}
          />
        )
      case 'menu-form':
        return (
          <MenuForm
            initial={editingMenu}
            categories={categories}
            busy={busy}
            onSave={(input) => void saveMenu(input)}
            onCancel={() => navigate('menu')}
          />
        )
      case 'users':
        return (
          <Users
            users={users}
            loading={screenLoading}
            onAdd={() => { setEditingUser(null); navigate('user-form') }}
            onEdit={(user) => { setEditingUser(user); navigate('user-form') }}
            onDelete={(id) => void deleteUser(id)}
          />
        )
      case 'user-form':
        return (
          <UserForm
            initial={editingUser}
            busy={busy}
            onSave={(input) => void saveUser(input)}
            onCancel={() => navigate('users')}
          />
        )
      case 'settings':
        return (
          <SettingsScreen
            settings={settings}
            role={auth?.role ?? 'kasir'}
            busy={busy}
            onSave={(next) => void saveSettings(next)}
            onBackup={(dest) => void backup(dest)}
            onRestore={(src) => void restore(src)}
            onTestPrint={() => void testPrint()}
          />
        )
      default:
        return <EmptyState title="Halaman tidak ditemukan" />
    }
  }

  if (booting) {
    return <div className="boot-screen"><span className="boot-mark"><Icon name="home" size={24} /></span><p>Memuat aplikasi...</p></div>
  }

  if (!auth) {
    return (
      <>
        <Login onLogin={(username, password) => void handleLogin(username, password)} busy={busy} />
        <Toast toast={toast} />
      </>
    )
  }

  return (
    <>
      <Shell auth={auth} screen={screen} onNavigate={navigate} onLogout={handleLogout}>
        {renderScreen()}
      </Shell>

      {detail ? (
        <Modal
          title="Detail transaksi"
          onClose={() => setDetail(null)}
          footer={<Button variant="secondary" icon="printer" onClick={() => void reprint(detail.transaction.id)}>Cetak ulang</Button>}
        >
          <div className="detail-code">
            <span className="success-check"><Icon name="check" size={16} /></span>
            <strong>{detail.transaction.code}</strong>
            <span className="muted">{detail.transaction.created_at.replace('T', ' ').slice(0, 16)} WIB</span>
          </div>
          <dl className="detail-list">
            <div><dt>Kasir</dt><dd>{detail.transaction.kasir_name}</dd></div>
            <div><dt>Metode</dt><dd>{detail.transaction.method === 'tunai' ? 'Tunai' : 'QRIS'}</dd></div>
            <div><dt>Total</dt><dd>{rupiah(detail.transaction.total)}</dd></div>
            {detail.transaction.method === 'tunai' ? (
              <>
                <div><dt>Diterima</dt><dd>{rupiah(detail.transaction.paid_amount ?? 0)}</dd></div>
                <div><dt>Kembalian</dt><dd>{rupiah(detail.transaction.change_amount)}</dd></div>
              </>
            ) : null}
            <div><dt>Status</dt><dd className="status-lunas">Lunas</dd></div>
          </dl>
          <h3 className="section-title detail-items-title">Item pesanan</h3>
          {detail.items.length ? (
            <div className="detail-items">
              {detail.items.map((item) => (
                <div key={`${item.menu_id}-${item.serving ?? ''}`}>
                  <span>
                    <strong>{item.name}{item.serving ? ` (${item.serving})` : ''}</strong>
                    <small>{item.qty} x {rupiah(item.unit_price)}</small>
                  </span>
                  <strong>{rupiah(item.subtotal)}</strong>
                </div>
              ))}
            </div>
          ) : <EmptyState icon="receipt" title="Tidak ada item" />}
          {(() => {
            const proofSrc = api.resolvePhotoSrc(detail.transaction.photo_path)
            return proofSrc ? (
              <div className="detail-photo">
                <h3 className="section-title detail-items-title">Bukti pembayaran</h3>
                <img src={proofSrc} alt={`Bukti pembayaran ${detail.transaction.code}`} />
              </div>
            ) : null
          })()}
        </Modal>
      ) : null}

      <Toast toast={toast} />
    </>
  )
}
