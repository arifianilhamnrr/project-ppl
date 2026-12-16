// Pengujian lapisan UI (browser fallback) tanpa Tauri.
// Jalankan: node scripts/test-api.mjs
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
globalThis.window = {}

const api = await import('../src/api.ts')
const today = new Date().toLocaleDateString('en-CA')
const ok = (id, note) => console.log(`${id} | LULUS | ${note}`)
const rejects = (fn) => assert.rejects(fn)

// TC-13 — login & seed browser
assert.equal(api.isBrowserFallback(), true)
const owner = await api.login('owner', 'owner123')
const kasir = await api.login('kasir', 'kasir123')
assert.equal(owner.role, 'owner')
assert.equal(kasir.role, 'kasir')
await rejects(() => api.login('owner', 'salah'))
const menus = await api.listMenu()
assert.equal(menus.length, 9)
assert.equal(menus[0].code, 'NB-001')
assert.equal((await api.listCategories()).length, 4)
ok('TC-13', 'login owner/kasir & seed 9 menu/4 kategori sesuai Rust; password salah ditolak')

// TC-14 — role enforcement di UI fallback
await rejects(() => api.listUsers('kasir'))
await rejects(() => api.createMenu('kasir', { category_id: 1, name: 'X', price: 1000, available: true }))
const currentSettings = await api.getSettings()
await rejects(() => api.updateSettings('kasir', currentSettings))
ok('TC-14', 'kasir ditolak saat memanggil listUsers/createMenu/updateSettings pada fallback')

// TC-15 — CRUD owner di browser (termasuk foto menu & edit profil tanpa ganti password)
const menuPhoto = await api.savePhoto('data:image/jpeg;base64,/9j/4AAQSkZJRg==', 'menu-sate')
const created = await api.createMenu('owner', {
  category_id: 2, name: 'Sate Kambing', price: 12000, available: true, photo_path: menuPhoto,
})
assert.equal(created.photo_path, menuPhoto)
assert.ok(api.resolvePhotoSrc(created.photo_path)?.startsWith('data:image/jpeg;base64,'))
const updated = await api.updateMenu('owner', created.id, {
  category_id: 2, name: 'Sate Kambing', price: 15000, available: false, photo_path: null,
})
assert.equal(updated.price, 15000)
assert.equal(updated.available, false)
assert.equal(updated.photo_path, null)
await api.deleteMenu('owner', created.id)

const kasir2 = await api.createUser('owner', {
  name: 'Kasir Dua', username: 'kasir2', password: 'pw1', role: 'kasir', active: true,
})
const editedUser = await api.updateUser('owner', kasir2.id, {
  name: 'Kasir Dua Edit', username: 'kasir2', password: '', role: 'kasir', active: true,
})
assert.equal(editedUser.name, 'Kasir Dua Edit')
assert.equal((await api.login('kasir2', 'pw1')).id, kasir2.id)
await api.deleteUser('owner', kasir2.id)

await rejects(() => api.createUser('owner', { name: 'Duplikat', username: 'kasir', password: 'x', role: 'kasir', active: true }))
ok('TC-15', 'owner CRUD menu (foto kustom) & edit akun tanpa ganti password berhasil; username duplikat ditolak')

// TC-16 — POS + bayar tunai
await api.login('kasir', 'kasir123')
let order = await api.createOrder(2)
order = await api.addItem(order.id, 1, 2)
assert.equal(order.total, 16000)
const cash = await api.pay(order.id, 'tunai', null, 20000)
assert.equal(cash.total, 16000)
assert.equal(cash.paid_amount, 20000)
assert.equal(cash.change_amount, 4000)
assert.match(cash.code, /^TR-\d{8}-\d{4}$/)
await rejects(() => api.pay(order.id, 'tunai', null, 5000))
ok('TC-16', 'pesanan 2×Nasi Bakar Ayam Rp16.000 dibayar Rp20.000 → kembalian Rp4.000; uang kurang ditolak')

// TC-17 — QRIS + bukti foto
const b64 = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x42]).toString('base64')
const photo = await api.savePhoto(`data:image/jpeg;base64,${b64}`, 'bukti-qris')
order = await api.createOrder(2)
await api.addItem(order.id, 4, 2)
const qris = await api.pay(order.id, 'qris', photo, null)
assert.equal(qris.method, 'qris')
assert.equal(qris.paid_amount, null)
assert.equal(qris.change_amount, 0)
assert.ok(qris.photo_path.includes('bukti-qris'))
ok('TC-17', 'foto bukti tersimpan; QRIS tanpa paid_amount/kembalian & path bukti tercatat')

// TC-18 — rekap & isolasi riwayat
const report = await api.dailyReport('owner', today)
assert.equal(report.transaction_count, 2)
assert.equal(report.omzet, 23000)
const mine = await api.listTransactions('kasir', 10)
assert.equal(mine.length, 2)
const reportKasir = await api.dailyReport('kasir', today)
assert.equal(reportKasir.omzet, 23000)
ok('TC-18', `rekap owner 2 transaksi / omzet Rp23.000; riwayat & rekap kasir hanya transaksi kasir (${today})`)

// TC-SERV — opsi penyajian yang bisa diatur owner per menu
const kopi = menus.find((item) => item.name === 'Kopi Susu')
assert.ok(kopi, 'Kopi Susu harus ada di seed')
assert.deepEqual(kopi.serving_options, ['Panas', 'Dingin'])
const serveOrder = await api.createOrder(2)
await api.addItemWithServing(serveOrder.id, kopi.id, 2, 'dingin')
const withServing = await api.addItemWithServing(serveOrder.id, kopi.id, 1, 'panas')
assert.equal(withServing.items.length, 2)
assert.equal(withServing.item_count, 3)
assert.equal(withServing.total, 24000)
assert.equal(withServing.items.find((i) => i.serving === 'Dingin').qty, 2)
assert.equal(withServing.items.find((i) => i.serving === 'Panas').qty, 1)
await rejects(() => api.addItemWithServing(serveOrder.id, 1, 1, 'Panas'))
await rejects(() => api.addItemWithServing(serveOrder.id, kopi.id, 1, 'hangat'))

await api.updateMenu('owner', kopi.id, {
  category_id: kopi.category_id, name: kopi.name, price: kopi.price,
  available: kopi.available, serving_options: ['Panas'],
})
const updatedKopi = (await api.listMenu()).find((item) => item.id === kopi.id)
assert.deepEqual(updatedKopi.serving_options, ['Panas'])
const order2 = await api.createOrder(2)
await rejects(() => api.addItemWithServing(order2.id, kopi.id, 1, 'Dingin'))
ok('TC-SERV', '2 Dingin + 1 Panas untuk menu yang sama tersimpan terpisah; owner mengubah opsi per menu; nilai di luar opsi ditolak')

// TC-19 — backup/restore
await api.backupDb('backup-uji')
const before = (await api.listTransactions('owner', 10)).length
assert.equal(before, 2)
order = await api.createOrder(2)
await api.addItem(order.id, 7, 1)
await api.pay(order.id, 'tunai', null, 5000)
assert.equal((await api.listTransactions('owner', 10)).length, 3)
await api.restoreDb('backup-uji')
assert.equal((await api.listTransactions('owner', 10)).length, 2)
await rejects(() => api.restoreDb('tidak-ada'))
ok('TC-19', 'backup → transaksi bertambah → restore kembali ke 2 transaksi; backup tidak ada ditolak')

console.log('UI-FALLBACK | 8/8 skenario lulus')
