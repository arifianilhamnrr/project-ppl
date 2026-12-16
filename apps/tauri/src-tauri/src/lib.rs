//! Shell aplikasi Tauri 2 untuk POS Angkringan Hiphop.
//!
//! Layer ini hanya menjembatani UI ke `pos_core::Pos`: seluruh aturan bisnis,
//! otorisasi, dan format struk ada di core. Setiap perintah mengembalikan
//! `Result<T, String>` agar kegagalan tampil sebagai pesan di UI, bukan panic.

use std::fs;
use std::io::Write;
use std::net::TcpStream;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use pos_core::{
    AuthUser, Category, DailyReport, MenuItem, NewMenu, NewUser, OrderDetail, Settings,
    Transaction, TransactionDetail, User,
};
use tauri::{Manager, State};

/// State aplikasi: satu koneksi `Pos` yang dipakai semua perintah.
pub struct AppState {
    pub pos: Mutex<pos_core::Pos>,
}

type CmdResult<T> = Result<T, String>;

/// Ambil guard koneksi. Error lock diubah jadi pesan, tidak pernah panic.
fn lock_pos(state: &AppState) -> Result<MutexGuard<'_, pos_core::Pos>, String> {
    state
        .pos
        .lock()
        .map_err(|e| format!("State aplikasi tidak tersedia: {e}"))
}

// ---------------------------------------------------------------------------
// Login & user
// ---------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
fn login(state: State<'_, AppState>, username: String, password: String) -> CmdResult<AuthUser> {
    let pos = lock_pos(&state)?;
    pos.login(&username, &password).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_users(state: State<'_, AppState>, role: String) -> CmdResult<Vec<User>> {
    let pos = lock_pos(&state)?;
    pos.list_users(&role).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn create_user(
    state: State<'_, AppState>,
    role: String,
    input: NewUser,
) -> CmdResult<User> {
    let pos = lock_pos(&state)?;
    pos.create_user(&role, input).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn update_user(
    state: State<'_, AppState>,
    role: String,
    id: i64,
    input: NewUser,
) -> CmdResult<User> {
    let pos = lock_pos(&state)?;
    pos.update_user(&role, id, input).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn delete_user(state: State<'_, AppState>, role: String, id: i64) -> CmdResult<()> {
    let pos = lock_pos(&state)?;
    pos.delete_user(&role, id).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn change_password(
    state: State<'_, AppState>,
    id: i64,
    old: String,
    new: String,
) -> CmdResult<()> {
    let pos = lock_pos(&state)?;
    pos.change_password(id, &old, &new)
        .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
fn list_categories(state: State<'_, AppState>) -> CmdResult<Vec<Category>> {
    let pos = lock_pos(&state)?;
    pos.list_categories().map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_menu(state: State<'_, AppState>) -> CmdResult<Vec<MenuItem>> {
    let pos = lock_pos(&state)?;
    pos.list_menu().map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn create_menu(
    state: State<'_, AppState>,
    role: String,
    input: NewMenu,
) -> CmdResult<MenuItem> {
    let pos = lock_pos(&state)?;
    pos.create_menu(&role, input).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn update_menu(
    state: State<'_, AppState>,
    role: String,
    id: i64,
    input: NewMenu,
) -> CmdResult<MenuItem> {
    let pos = lock_pos(&state)?;
    pos.update_menu(&role, id, input).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn delete_menu(state: State<'_, AppState>, role: String, id: i64) -> CmdResult<()> {
    let pos = lock_pos(&state)?;
    pos.delete_menu(&role, id).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Order & pembayaran
// ---------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
fn create_order(state: State<'_, AppState>, kasir_id: i64) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.create_order(kasir_id).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_item(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
    qty: i64,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.add_item(order_id, menu_id, qty)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_item_with_serving(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
    qty: i64,
    serving: Option<String>,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.add_item_with_serving(order_id, menu_id, qty, serving.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn set_item_qty(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
    qty: i64,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.set_item_qty(order_id, menu_id, qty)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn set_item_qty_with_serving(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
    serving: Option<String>,
    qty: i64,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.set_item_qty_with_serving(order_id, menu_id, serving.as_deref(), qty)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn remove_item(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.remove_item(order_id, menu_id)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn remove_item_with_serving(
    state: State<'_, AppState>,
    order_id: i64,
    menu_id: i64,
    serving: Option<String>,
) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.remove_item_with_serving(order_id, menu_id, serving.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_order(state: State<'_, AppState>, id: i64) -> CmdResult<OrderDetail> {
    let pos = lock_pos(&state)?;
    pos.get_order(id).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn pay(
    state: State<'_, AppState>,
    order_id: i64,
    method: String,
    photo_path: Option<String>,
    paid_amount: Option<i64>,
) -> CmdResult<Transaction> {
    let pos = lock_pos(&state)?;
    pos.pay(order_id, &method, photo_path, paid_amount)
        .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Riwayat & rekap
// ---------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
fn list_transactions(
    state: State<'_, AppState>,
    role: String,
    kasir_id: Option<i64>,
    limit: i64,
) -> CmdResult<Vec<Transaction>> {
    let pos = lock_pos(&state)?;
    if role == "kasir" {
        if let Some(id) = kasir_id {
            return pos
                .list_transactions_for_user(id, limit)
                .map_err(|e| e.to_string());
        }
    }
    pos.list_transactions(&role, limit)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_transaction(
    state: State<'_, AppState>,
    id: i64,
) -> CmdResult<TransactionDetail> {
    let pos = lock_pos(&state)?;
    pos.get_transaction(id).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn daily_report(
    state: State<'_, AppState>,
    role: String,
    kasir_id: Option<i64>,
    date: String,
) -> CmdResult<DailyReport> {
    let pos = lock_pos(&state)?;
    match role.as_str() {
        "owner" => pos.daily_report(&date).map_err(|e| e.to_string()),
        // Rekap kasir hanya menghitung transaksi milik kasir itu (by id).
        "kasir" => match kasir_id {
            Some(id) => pos
                .daily_report_for_user(id, &date)
                .map_err(|e| e.to_string()),
            None => pos
                .daily_report_for(&role, &date)
                .map_err(|e| e.to_string()),
        },
        other => Err(format!("Peran tidak dikenal: {other}")),
    }
}

// ---------------------------------------------------------------------------
// Pengaturan, struk, foto, backup
// ---------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
fn get_settings(state: State<'_, AppState>) -> CmdResult<Settings> {
    let pos = lock_pos(&state)?;
    pos.settings().map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn update_settings(
    state: State<'_, AppState>,
    role: String,
    settings: Settings,
) -> CmdResult<Settings> {
    let pos = lock_pos(&state)?;
    pos.update_settings(&role, settings)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn receipt_bytes(state: State<'_, AppState>, transaction_id: i64) -> CmdResult<Vec<u8>> {
    let pos = lock_pos(&state)?;
    pos.receipt_bytes(transaction_id)
        .map_err(|e| e.to_string())
}

/// Cetak struk ke printer jaringan/serial. Tidak pernah panic: semua kegagalan
/// I/O dikembalikan sebagai pesan `String`.
#[tauri::command(rename_all = "snake_case")]
fn print_receipt(
    state: State<'_, AppState>,
    transaction_id: i64,
    settings: Settings,
) -> CmdResult<String> {
    let bytes = {
        let pos = lock_pos(&state)?;
        pos.receipt_bytes(transaction_id)
            .map_err(|e| e.to_string())?
    };

    match settings.printer_mode.as_str() {
        "network" => {
            let host = settings.printer_host.as_str();
            let port = settings.printer_port;
            let mut stream = TcpStream::connect((host, port))
                .map_err(|e| format!("Gagal terhubung ke printer {host}:{port}: {e}"))?;
            stream
                .write_all(&bytes)
                .map_err(|e| format!("Gagal mengirim struk ke printer: {e}"))?;
            stream
                .flush()
                .map_err(|e| format!("Gagal menyelesaikan pengiriman struk: {e}"))?;
            Ok(format!(
                "Struk {} ({} byte) terkirim ke printer {host}:{port}",
                transaction_id,
                bytes.len()
            ))
        }
        "serial" => {
            let name = settings.printer_port_name.as_str();
            let mut port = serialport::new(name, 9600)
                .timeout(Duration::from_secs(3))
                .open()
                .map_err(|e| format!("Gagal membuka printer serial {name}: {e}"))?;
            port.write_all(&bytes)
                .map_err(|e| format!("Gagal mengirim struk ke printer serial: {e}"))?;
            port.flush()
                .map_err(|e| format!("Gagal menyelesaikan cetak serial: {e}"))?;
            Ok(format!(
                "Struk {} ({} byte) terkirim ke printer serial {name}",
                transaction_id,
                bytes.len()
            ))
        }
        "none" => Ok("Printer tidak dikonfigurasi".to_string()),
        other => Err(format!("Mode printer tidak dikenal: {other}")),
    }
}

#[tauri::command(rename_all = "snake_case")]
fn save_photo(
    state: State<'_, AppState>,
    base64_data: String,
    name: String,
) -> CmdResult<String> {
    let pos = lock_pos(&state)?;
    pos.save_photo(&base64_data, &name)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn backup_db(state: State<'_, AppState>, role: String, dest: String) -> CmdResult<()> {
    if !role.trim().eq_ignore_ascii_case("owner") {
        return Err("akses ditolak: hanya owner yang diizinkan".to_string());
    }
    let pos = lock_pos(&state)?;
    pos.backup_db(&dest).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn restore_db(state: State<'_, AppState>, role: String, src: String) -> CmdResult<()> {
    if !role.trim().eq_ignore_ascii_case("owner") {
        return Err("akses ditolak: hanya owner yang diizinkan".to_string());
    }
    let pos = lock_pos(&state)?;
    pos.restore_db(&src).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn db_path(state: State<'_, AppState>) -> String {
    match lock_pos(&state) {
        Ok(pos) => pos.db_path(),
        Err(err) => err,
    }
}

/// Entry point yang dipanggil `src/main.rs` (desktop) dan diekspos ke JNI
/// lewat makro `mobile_entry_point` saat build Android/iOS.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&app_data_dir)?;
            let db_file = app_data_dir.join("angkringan.db");
            let pos = pos_core::Pos::open(&db_file)
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            app.manage(AppState {
                pos: Mutex::new(pos),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            login,
            list_users,
            create_user,
            update_user,
            delete_user,
            change_password,
            list_categories,
            list_menu,
            create_menu,
            update_menu,
            delete_menu,
            create_order,
            add_item,
            add_item_with_serving,
            set_item_qty,
            set_item_qty_with_serving,
            remove_item,
            remove_item_with_serving,
            get_order,
            pay,
            list_transactions,
            get_transaction,
            daily_report,
            get_settings,
            update_settings,
            receipt_bytes,
            print_receipt,
            save_photo,
            backup_db,
            restore_db,
            db_path,
        ])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan Angkringan Hiphop POS");
}
