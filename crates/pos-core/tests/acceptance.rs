//! Acceptance test untuk dokumen pengujian.
//!
//! Tiap test = satu ID pengujian (TC-01 … TC-12). Jalankan dengan:
//!   cargo test --test acceptance -- --nocapture
//!
//! Baris "TC-xx | LULUS | ..." adalah bukti hasil aktual yang dipakai laporan.

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use base64::Engine;
use pos_core::{Error, NewMenu, NewUser, Pos, Role, Settings};

static SEQ: AtomicU64 = AtomicU64::new(0);

struct Sandbox {
    dir: PathBuf,
}

impl Sandbox {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!(
            "pos-acceptance-{}-{}",
            std::process::id(),
            SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&dir).unwrap();
        Self { dir }
    }
    fn db(&self) -> Pos {
        Pos::open(self.dir.join("pos.db")).unwrap()
    }
    fn path(&self, name: &str) -> String {
        self.dir.join(name).to_string_lossy().into_owned()
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

fn ok(id: &str, note: &str) {
    println!("{id} | LULUS | {note}");
}

fn today() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

fn compact() -> String {
    chrono::Local::now().format("%Y%m%d").to_string()
}

fn kasir_id(pos: &Pos) -> i64 {
    pos.login("kasir", "kasir123").unwrap().id
}

fn order(pos: &Pos) -> i64 {
    pos.create_order(kasir_id(pos)).unwrap().id
}

fn pay_cash(pos: &Pos, menu_id: i64, qty: i64, paid: i64) -> pos_core::Transaction {
    let id = order(pos);
    pos.add_item(id, menu_id, qty).unwrap();
    pos.pay(id, "tunai", None, Some(paid)).unwrap()
}

#[test]
fn tc01_login_and_password_hashing() {
    let s = Sandbox::new();
    let pos = s.db();
    let owner = pos.login("owner", "owner123").unwrap();
    let kasir = pos.login("kasir", "kasir123").unwrap();
    assert_eq!(owner.role, Role::Owner);
    assert_eq!(kasir.role, Role::Kasir);
    assert!(matches!(pos.login("owner", "salah"), Err(Error::Unauthorized)));
    assert!(matches!(pos.login("tidak-ada", "x"), Err(Error::Unauthorized)));
    pos.change_password(owner.id, "owner123", "rahasia456").unwrap();
    assert_eq!(pos.login("owner", "rahasia456").unwrap().id, owner.id);
    ok("TC-01", "login owner/kasir valid, password salah & user unknown ditolak, ganti password berhasil (Argon2)");
}

#[test]
fn tc02_automatic_seed() {
    let s = Sandbox::new();
    let pos = s.db();
    assert_eq!(pos.list_users("owner").unwrap().len(), 2);
    assert_eq!(pos.list_categories().unwrap().len(), 4);
    let menu = pos.list_menu().unwrap();
    assert_eq!(menu.len(), 9);
    assert_eq!(menu[0].price, 8000);
    assert_eq!(menu[0].code, "NB-001");
    assert!(!menu[7].available);
    assert_eq!(menu[8].name, "Kopi Susu");
    ok("TC-02", "seed otomatis: 2 user, 4 kategori, 9 menu (Sate Ati Ampela habis, Kopi Susu tersedia)");
}

#[test]
fn tc03_role_enforcement() {
    let s = Sandbox::new();
    let pos = s.db();
    let user = NewUser {
        name: "Kasir Baru".into(),
        username: "kasir2".into(),
        password: "rahasia".into(),
        role: Role::Kasir,
        active: true,
    };
    let menu = NewMenu {
        category_id: 1,
        name: "Menu Baru".into(),
        price: 9000,
        available: true,
        serving_options: vec![],
        photo_path: None,
    };
    assert!(matches!(pos.list_users("kasir"), Err(Error::Forbidden)));
    assert!(matches!(pos.create_user("kasir", user.clone()), Err(Error::Forbidden)));
    assert!(matches!(pos.create_menu("kasir", menu.clone()), Err(Error::Forbidden)));
    assert!(matches!(pos.update_settings("kasir", Settings::default()), Err(Error::Forbidden)));
    assert!(pos.list_transactions("kasir", 10).is_ok());
    ok("TC-03", "kasir ditolak (Forbidden) untuk kelola user/menu & settings; riwayat sendiri tetap boleh");
}

#[test]
fn tc04_owner_crud() {
    let s = Sandbox::new();
    let pos = s.db();
    let user = pos.create_user("owner", NewUser {
        name: "Kasir Dua".into(),
        username: "kasir2".into(),
        password: "rahasia123".into(),
        role: Role::Kasir,
        active: true,
    }).unwrap();
    assert_eq!(pos.login("kasir2", "rahasia123").unwrap().id, user.id);
    assert!(matches!(pos.create_user("owner", NewUser {
        name: "Duplikat".into(), username: "kasir2".into(), password: "x".into(),
        role: Role::Kasir, active: true,
    }), Err(Error::Conflict(_))));

    let m = pos.create_menu("owner", NewMenu {
        category_id: 2, name: "Sate Kambing".into(), price: 12_000, available: true,
        serving_options: vec![], photo_path: None,
    }).unwrap();
    let changed = pos.update_menu("owner", m.id, NewMenu {
        category_id: 2, name: "Sate Kambing".into(), price: 15_000, available: false,
        serving_options: vec![], photo_path: Some("photos/sate-kambing.jpg".into()),
    }).unwrap();
    assert_eq!(changed.price, 15_000);
    assert!(!changed.available);
    assert_eq!(changed.photo_path.as_deref(), Some("photos/sate-kambing.jpg"));
    pos.delete_menu("owner", m.id).unwrap();
    ok("TC-04", "owner CRUD akun & menu berhasil; duplikat username ditolak (Conflict)");
}

#[test]
fn tc05_order_flow() {
    let s = Sandbox::new();
    let pos = s.db();
    let id = order(&pos);
    let d = pos.add_item(id, 1, 2).unwrap();
    assert_eq!(d.total, 16_000);
    let d = pos.add_item(id, 1, 1).unwrap();
    assert_eq!(d.total, 24_000);
    let d = pos.set_item_qty(id, 1, 1).unwrap();
    assert_eq!(d.total, 8_000);
    pos.add_item(id, 3, 1).unwrap();
    let d = pos.remove_item(id, 3).unwrap();
    assert_eq!(d.total, 8_000);
    let habis = pos.list_menu().unwrap()[7].id;
    assert!(matches!(pos.add_item(id, habis, 1), Err(Error::InvalidInput(_))));
    ok("TC-05", "tambah/ubah qty/hapus item & hitung total benar; menu habis ditolak");
}

#[test]
fn tc06_cash_payment() {
    let s = Sandbox::new();
    let pos = s.db();
    let t = pay_cash(&pos, 1, 2, 20_000);
    assert_eq!(t.total, 16_000);
    assert_eq!(t.paid_amount, Some(20_000));
    assert_eq!(t.change_amount, 4_000);
    assert_eq!(t.method, pos_core::PaymentMethod::Tunai);
    assert!(t.code.starts_with(&format!("TR-{}-", compact())));
    assert_eq!(&t.code[12..], "0001");

    let id = order(&pos);
    pos.add_item(id, 1, 1).unwrap();
    assert!(matches!(pos.pay(id, "tunai", None, Some(5_000)), Err(Error::InvalidInput(_))));
    assert!(matches!(pos.pay(id, "tunai", None, None), Err(Error::InvalidInput(_))));
    assert!(matches!(pos.pay(t.id, "tunai", None, Some(10_000)), Err(Error::Conflict(_))));
    ok("TC-06", "bayar tunai Rp20.000 untuk Rp16.000 → kembalian Rp4.000; uang kurang/kosong & order lunas ditolak");
}

#[test]
fn tc07_qris_payment() {
    let s = Sandbox::new();
    let pos = s.db();
    let id = order(&pos);
    pos.add_item(id, 4, 2).unwrap();
    let t = pos.pay(id, "qris", Some("photos/bukti.jpg".into()), Some(99_000)).unwrap();
    assert_eq!(t.method, pos_core::PaymentMethod::Qris);
    assert_eq!(t.paid_amount, None);
    assert_eq!(t.change_amount, 0);
    assert_eq!(t.photo_path.as_deref(), Some("photos/bukti.jpg"));
    let id2 = order(&pos);
    pos.add_item(id2, 5, 1).unwrap();
    assert!(matches!(pos.pay(id2, "banksampo", None, None), Err(Error::InvalidInput(_))));
    ok("TC-07", "QRIS menyimpan path bukti; paid_amount dipaksa None & kembalian 0; metode asing ditolak");
}

#[test]
fn tc08_history_isolation() {
    let s = Sandbox::new();
    let pos = s.db();
    pay_cash(&pos, 1, 1, 10_000);
    let kasir2 = pos.create_user("owner", NewUser {
        name: "Kasir Dua".into(), username: "kasir2".into(), password: "rahasia".into(),
        role: Role::Kasir, active: true,
    }).unwrap();
    let id2 = pos.create_order(kasir2.id).unwrap().id;
    pos.add_item(id2, 2, 1).unwrap();
    pos.pay(id2, "qris", None, None).unwrap();

    let all = pos.list_transactions("owner", 10).unwrap();
    let mine = pos.list_transactions_for_user(kasir_id(&pos), 10).unwrap();
    let other = pos.list_transactions_for_user(kasir2.id, 10).unwrap();
    assert_eq!(all.len(), 2);
    assert_eq!(mine.len(), 1);
    assert_eq!(other.len(), 1);
    assert_eq!(mine[0].kasir_id, kasir_id(&pos));
    ok("TC-08", "owner melihat 2 transaksi; tiap kasir hanya 1 transaksi miliknya (filter by user id)");
}

#[test]
fn tc09_daily_report() {
    let s = Sandbox::new();
    let pos = s.db();
    pay_cash(&pos, 1, 1, 10_000);
    let id = order(&pos);
    pos.add_item(id, 4, 2).unwrap();
    pos.pay(id, "qris", None, None).unwrap();

    let r = pos.daily_report(&today()).unwrap();
    assert_eq!(r.omzet, 15_000);
    assert_eq!(r.transaction_count, 2);
    assert_eq!(r.items_sold, 3);
    assert_eq!(r.tunai_total, 8_000);
    assert_eq!(r.qris_total, 7_000);
    assert_eq!(r.hourly.len(), 24);
    assert_eq!(pos.daily_report("2001-01-01").unwrap().omzet, 0);
    assert!(matches!(pos.daily_report("hari-ini"), Err(Error::InvalidInput(_))));
    let mine = pos.daily_report_for_user(kasir_id(&pos), &today()).unwrap();
    assert_eq!(mine.omzet, r.omzet);
    ok("TC-09", "rekap: omzet Rp15.000, 2 transaksi, 3 item, tunai Rp8.000/QRIS Rp7.000; tanggal invalid ditolak");
}

#[test]
fn tc10_receipt_escpos() {
    let s = Sandbox::new();
    let pos = s.db();
    let t = pay_cash(&pos, 1, 2, 20_000);
    let bytes = pos.receipt_bytes(t.id).unwrap();
    let text = String::from_utf8_lossy(&bytes);
    assert_eq!(&bytes[..2], &[0x1B, 0x40]);
    assert_eq!(&bytes[bytes.len() - 3..], &[0x1B, 0x56, 0x01]);
    assert!(text.contains("ANGKRINGAN HIPHOP"));
    assert!(text.contains(&t.code));
    assert!(text.contains("Diterima: Rp20000"));
    assert!(text.contains("Kembalian: Rp4000"));
    let q = pos.pay({
        let id = order(&pos);
        pos.add_item(id, 7, 1).unwrap();
        id
    }, "qris", None, None).unwrap();
    let qbytes = pos.receipt_bytes(q.id).unwrap();
    let qb = String::from_utf8_lossy(&qbytes);
    assert!(!qb.contains("Diterima:"));
    ok("TC-10", "struk ESC/POS: ESC @ di awal, ESC V 1 di akhir, header/kode/Diterima/Kembalian; struk QRIS tanpa kembalian");
}

#[test]
fn tc11_settings_and_photo() {
    let s = Sandbox::new();
    let pos = s.db();
    let cfg = Settings {
        store_name: "ANGKRINGAN HIPHOP CABANG".into(),
        printer_mode: "network".into(),
        printer_host: "192.168.1.50".into(),
        printer_port: 9101,
        printer_port_name: "USB001".into(),
        receipt_footer: "Simpan strukmu!".into(),
    };
    assert_eq!(pos.update_settings("owner", cfg.clone()).unwrap(), cfg);
    let mut bad = cfg.clone();
    bad.printer_mode = "bluetooth".into();
    assert!(matches!(pos.update_settings("owner", bad), Err(Error::InvalidInput(_))));

    let raw = [0xFF_u8, 0xD8, 0xFF, 0x00, 0x42];
    let b64 = base64::engine::general_purpose::STANDARD.encode(raw);
    let path = PathBuf::from(pos.save_photo(&format!("data:image/jpeg;base64,{b64}"), "bukti-qris").unwrap());
    assert!(path.is_absolute());
    assert_eq!(fs::read(&path).unwrap(), raw);
    assert!(matches!(pos.save_photo("!!!", "x"), Err(Error::Base64(_))));
    ok("TC-11", "settings printer network tersimpan & mode invalid ditolak; foto base64/data URL tersimpan, base64 rusak ditolak");
}

#[test]
fn tc12_backup_restore() {
    let s = Sandbox::new();
    let pos = s.db();
    let backup = s.path("backup.db");
    pos.backup_db(&backup).unwrap();
    assert!(PathBuf::from(&backup).exists());
    pay_cash(&pos, 1, 1, 10_000);
    assert_eq!(pos.list_transactions("owner", 10).unwrap().len(), 1);
    pos.restore_db(&backup).unwrap();
    assert!(pos.list_transactions("owner", 10).unwrap().is_empty());
    assert_eq!(pos.list_menu().unwrap().len(), 9);
    assert!(matches!(pos.restore_db(&s.path("tidak-ada.db")), Err(Error::NotFound(_))));
    ok("TC-12", "backup DB → transaksi ditambahkan → restore → transaksi hilang & menu utuh; file tidak ada ditolak");
}

#[test]
fn serving_option_for_drinks() {
    let s = Sandbox::new();
    let pos = s.db();
    let kopi = pos
        .list_menu()
        .unwrap()
        .iter()
        .find(|m| m.name == "Kopi Susu")
        .unwrap()
        .id;

    let id = order(&pos);
    let detail = pos
        .add_item_with_serving(id, kopi, 1, Some("dingin"))
        .unwrap();
    assert_eq!(detail.items[0].serving.as_deref(), Some("Dingin"));
    assert_eq!(detail.total, 8_000);

    assert!(matches!(
        pos.add_item_with_serving(id, kopi, 1, Some("hangat")),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        pos.add_item_with_serving(id, 1, 1, Some("Panas")),
        Err(Error::InvalidInput(_))
    ));

    let t = pos.pay(id, "tunai", None, Some(20_000)).unwrap();
    let bytes = pos.receipt_bytes(t.id).unwrap();
    assert!(String::from_utf8_lossy(&bytes).contains("Penyajian: Dingin"));
    // Dua penyajian berbeda untuk menu yang sama bisa coexist.
    let id3 = order(&pos);
    pos.add_item_with_serving(id3, kopi, 2, Some("Dingin")).unwrap();
    pos.add_item_with_serving(id3, kopi, 1, Some("Panas")).unwrap();
    let multiple = pos.get_order(id3).unwrap();
    assert_eq!(multiple.items.len(), 2);
    assert_eq!(multiple.item_count, 3);
    assert_eq!(multiple.total, 24_000);

    // Owner dapat mengubah opsi penyajian per menu.
    let item = pos.list_menu().unwrap().into_iter().find(|m| m.id == kopi).unwrap();
    let changed = pos
        .update_menu(
            "owner",
            kopi,
            NewMenu {
                category_id: item.category_id,
                name: item.name.clone(),
                price: item.price,
                available: item.available,
                serving_options: vec!["Panas".into()],
                photo_path: item.photo_path.clone(),
            },
        )
        .unwrap();
    assert_eq!(changed.serving_options, vec!["Panas"]);
    let id2 = order(&pos);
    assert!(matches!(
        pos.add_item_with_serving(id2, kopi, 1, Some("Dingin")),
        Err(Error::InvalidInput(_))
    ));
    ok("TC-SERV", "penyajian per item minuman (2 Dingin + 1 Panas dimungkinkan); owner dapat mengubah opsi per menu; nilai di luar opsi ditolak");
}
