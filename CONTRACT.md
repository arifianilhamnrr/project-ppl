# Kontrak antar-komponen (sumber kebenaran bersama)

Semua agen WAJIB membaca file ini. Jangan mengubah file di luar area kepemilikan masing-masing.

## Kepemilikan file

| Agen | Area (milik sendiri, boleh tulis bebas) |
|---|---|
| Core | `crates/pos-core/**` |
| Tauri | `apps/tauri/src-tauri/**` |
| UI | `apps/tauri/src/**`, `apps/tauri/package.json`, `apps/tauri/index.html`, `apps/tauri/vite.config.ts`, `apps/tauri/tsconfig*.json` |

Root `Cargo.toml`, `README.md`, dan `CONTRACT.md` adalah milik koordinator (jangan diubah agen).

---

## 1. Tipe data bersama

Semua angka uang adalah **i64 rupiah bulat** (tanpa desimal). ID adalah `i64`. Semua struct turunan `serde::Serialize + Deserialize` (Rust) dan menjadi `interface` TS yang sama persis di frontend.

```text
Role = "owner" | "kasir"

User         { id: i64, name: String, username: String, role: Role, active: bool }
AuthUser     { id: i64, name: String, username: String, role: Role }
NewUser      { name: String, username: String, password: String, role: Role, active: bool }

Category     { id: i64, name: String, sort_order: i64 }

MenuItem     { id: i64, category_id: i64, category_name: String,
               name: String, code: String, price: i64, available: bool,
               serving_options: Vec<String>, photo_path: Option<String> }
NewMenu      { category_id: i64, name: String, price: i64, available: bool,
               serving_options: Vec<String>, photo_path: Option<String> }

OrderItem    { menu_id: i64, name: String, category_name: String,
               unit_price: i64, qty: i64, subtotal: i64, serving: Option<String> }
OrderDetail  { id: i64, items: Vec<OrderItem>, total: i64, item_count: i64 }

PaymentMethod = "tunai" | "qris"

Transaction  { id: i64, code: String, kasir_id: i64, kasir_name: String,
               method: PaymentMethod, total: i64, photo_path: Option<String>,
               paid_amount: Option<i64>, change_amount: i64,
               created_at: String, item_count: i64 }
TransactionDetail { transaction: Transaction, items: Vec<OrderItem> }

TopItem      { name: String, qty: i64, total: i64 }
HourlyPoint  { hour: String, total: i64 }
DailyReport  { date: String, omzet: i64, transaction_count: i64, items_sold: i64,
               tunai_total: i64, qris_total: i64,
               top_items: Vec<TopItem>, hourly: Vec<HourlyPoint> }

Settings     { store_name: String, printer_mode: String,  // "none" | "network" | "serial"
               printer_host: String, printer_port: u16, printer_port_name: String,
               receipt_footer: String }
```

## 2. API `pos_core::Pos` (Rust, dipanggil Tauri)

```rust
pub struct Pos { /* ... */ }

impl Pos {
    pub fn open(path: impl AsRef<Path>) -> Result<Self>;
    // Login & user
    pub fn login(&self, username: &str, password: &str) -> Result<AuthUser>;
    pub fn list_users(&self, actor: &str) -> Result<Vec<User>>;
    pub fn create_user(&self, actor: &str, input: NewUser) -> Result<User>;
    pub fn update_user(&self, actor: &str, id: i64, input: NewUser) -> Result<User>;
    pub fn delete_user(&self, actor: &str, id: i64) -> Result<()>;
    pub fn change_password(&self, id: i64, old: &str, new: &str) -> Result<()>;
    // Menu
    pub fn list_categories(&self) -> Result<Vec<Category>>;
    pub fn list_menu(&self) -> Result<Vec<MenuItem>>;
    pub fn create_menu(&self, actor: &str, input: NewMenu) -> Result<MenuItem>;
    pub fn update_menu(&self, actor: &str, id: i64, input: NewMenu) -> Result<MenuItem>;
    pub fn delete_menu(&self, actor: &str, id: i64) -> Result<()>;
    // Order
    pub fn create_order(&self, kasir_id: i64) -> Result<OrderDetail>;
    pub fn add_item(&self, order_id: i64, menu_id: i64, qty: i64) -> Result<OrderDetail>;
    pub fn set_item_qty(&self, order_id: i64, menu_id: i64, qty: i64) -> Result<OrderDetail>;
    pub fn remove_item(&self, order_id: i64, menu_id: i64) -> Result<OrderDetail>;
    pub fn get_order(&self, id: i64) -> Result<OrderDetail>;
    pub fn pay(&self, order_id: i64, method: &str,
               photo_path: Option<String>, paid_amount: Option<i64>) -> Result<Transaction>;
    // tunai: paid_amount WAJIB Some(x), x >= total, change_amount = x - total
    // qris : paid_amount = None, change_amount = 0
    // Riwayat & rekap
    pub fn list_transactions(&self, actor: &str, limit: i64) -> Result<Vec<Transaction>>;
    pub fn get_transaction(&self, id: i64) -> Result<TransactionDetail>;
    pub fn daily_report(&self, date: &str) -> Result<DailyReport>;
    // Pengaturan, struk, backup
    pub fn settings(&self) -> Result<Settings>;
    pub fn update_settings(&self, actor: &str, input: Settings) -> Result<Settings>;
    pub fn receipt_bytes(&self, transaction_id: i64) -> Result<Vec<u8>>;
    pub fn save_photo(&self, base64_data: &str, name: &str) -> Result<String>;
    pub fn backup_db(&self, dest: &str) -> Result<()>;
    pub fn restore_db(&self, src: &str) -> Result<()>;
    pub fn db_path(&self) -> String;
}
```

Aturan penting:
- `Result<T>` = `std::result::Result<T, pos_core::Error>`; `Error`implement `Display` + `std::error::Error`.
- Semua method yang menerima `actor: &str` HARUS menolak `"kasir"` dengan `Error::Forbidden` untuk operasi owner-only: `list_users`, `create_user`, `update_user`, `delete_user`, `update_settings`, `create_menu`, `update_menu`, `delete_menu`, `list_transactions` (kasir hanya boleh lihat transaksi miliknya — boleh filter di sini), `daily_report` owner-only untuk rekap penjualan; kasir punya rekap harian kasir yang hanya transaksinya.
- Seed otomatis saat DB baru: 2 user (`owner` / password `owner123`, `kasir` / password `kasir123`), 4 kategori (Nasi bakar, Sate, Gorengan, Minuman), dan menu sesuai mockup: Nasi Bakar Ayam 8000, Nasi Bakar Tongkol 8000, Sate Usus Bakar 2500, Sate Telur Puyuh 3500, Tempe Mendoan 1500, Tahu Bakso 2000, Wedang Jahe Susu 5000, Es Teh Manis 3000, Sate Ati Ampela (habis).
- `pay` hanya boleh untuk order berisi item; total harus > 0; tandai order lunas; kode transaksi `TR-YYYYMMDD-XXXX` (4 digit urut harian). Untuk `tunai`, `paid_amount` wajib `Some(x)` dengan `x >= total` (kalau kurang → error), dan `change_amount = x - total`. Untuk `qris`, `paid_amount = None`, `change_amount = 0`. Struk juga menampilkan "Diterima" dan "Kembalian" bila tunai.
- Kata sandi di-hash pakai `argon2` (jangan plaintext).
- `receipt_bytes`: ESC/POS standar — init ESC @, judul "ANGKRINGAN HIPHOP" + "ANGKRINGAN", tanggal/jam, kode, item (nama, qty x harga, subtotal), total, metode bayar, footer dari settings, ESC/V/1 (partial cut). Tanpa tergantung crate escpos; tulis byte manual.
- `save_photo`: decode base64 (pakai crate `base64`), simpan ke `<app_data>/photos/<name>.jpg`, kembalikan path absolut.

## 3. Perintah Tauri (dipanggil UI via `invoke`)

Nama perintah persis ini (snake_case), argumen memakai `#[tauri::command]`:

```
login(username, password) -> AuthUser
list_users(role) -> Vec<User>
create_user(role, input) -> User
update_user(role, id, input) -> User
delete_user(role, id) -> ()
change_password(id, old, new) -> ()
list_categories() -> Vec<Category>
list_menu() -> Vec<MenuItem>
create_menu(role, input) -> MenuItem
update_menu(role, id, input) -> MenuItem
delete_menu(role, id) -> ()
create_order(kasir_id) -> OrderDetail
add_item(order_id, menu_id, qty) -> OrderDetail
set_item_qty(order_id, menu_id, qty) -> OrderDetail
remove_item(order_id, menu_id) -> OrderDetail
get_order(id) -> OrderDetail
pay(order_id, method, photo_path, paid_amount) -> Transaction
list_transactions(role, limit) -> Vec<Transaction>
get_transaction(id) -> TransactionDetail
daily_report(role, date) -> DailyReport
get_settings() -> Settings
update_settings(role, settings) -> Settings
receipt_bytes(transaction_id) -> Vec<u8>
print_receipt(transaction_id, settings) -> String   // kirim byte ke printer
save_photo(base64_data, name) -> String
backup_db(role, dest) -> ()
restore_db(role, src) -> ()
db_path() -> String
```

`print_receipt`: baca byte dari `pos.receipt_bytes`, lalu:
- `printer_mode == "network"` → `TcpStream::connect((host, port))`, tulis byte, flush.
- `printer_mode == "serial"` → pakai crate `serialport` buka `printer_port_name`, tulis byte.
- `"none"` → kembalikan pesan `"Printer tidak dikonfigurasi"`.
Kembalikan string status yang bisa ditampilkan UI. Jangan pernah panic; map error ke `String`.

State Tauri: `Mutex<Pos>` di `AppState`, dibuka dari `app.path().app_data_dir()` (buat folder kalau belum ada). `generate_handler![...]` daftarkan semua perintah di atas.

## 4. Desain & layar (untuk UI)

Token dari file Figma v6:
```
--bg: #fbf7ee        --surface: #ffffff     --ink: #24372b
--muted: #687267     --line: #dde6d5        --brand: #15472e
--brand-2: #1e603b   --accent: #c94f2d      --soft: #f2ebdd
--slate: #0f172a     --slate-muted: #475569 --border: #cbd5e1
Font: Inter (utama), Courier Prime (kode/angka struk), Nunito (aksen)
```

Layar (16 desktop + 16 mobile, pakai komponen yang sama + CSS responsif):
Kasir: Login, POS (kategori + grid menu + keranjang), Pembayaran Tunai, Pembayaran QRIS (foto bukti), Sukses, Riwayat, Rekap.
Owner: Ringkasan, Rekap, Riwayat, Menu (list), Tambah Menu, Edit Menu, Akun Kasir, Tambah Akun, Edit Akun.
Navigasi: desktop = sidebar kiri, mobile = bottom nav. Mode mobile aktif di lebar < 768px.

UI harus punya **adapter browser fallback**: kalau `window.__TAURI__` tidak ada, pakai implementasi localStorage dengan bentuk data & fungsi yang SAMA seperti invoke, supaya `npm run build` dan preview browser tetap jalan tanpa Tauri. File foto QRIS di browser disimpan sebagai data URL.

Semua teks UI Bahasa Indonesia. Tanpa emoji sebagai ikon — pakai SVG inline.
