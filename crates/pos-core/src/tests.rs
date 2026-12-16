//! Unit tests for pos-core. Semua test memakai DB in-memory / temp dir sendiri.

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use base64::Engine;

use crate::domain::{NewMenu, NewUser, OrderDetail, PaymentMethod, Role, Settings};
use crate::{Error, Pos};

static COUNTER: AtomicU64 = AtomicU64::new(0);

struct TempDb {
    dir: PathBuf,
    path: PathBuf,
}

impl TempDb {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!(
            "pos-core-test-{}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        Self {
            path: dir.join("pos.db"),
            dir,
        }
    }
}

impl Drop for TempDb {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

fn db() -> (TempDb, Pos) {
    let tmp = TempDb::new();
    let pos = Pos::open(&tmp.path).unwrap();
    (tmp, pos)
}

fn today() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

fn today_compact() -> String {
    chrono::Local::now().format("%Y%m%d").to_string()
}

fn user_id(pos: &Pos, username: &str) -> i64 {
    pos.login(username, &format!("{username}123")).unwrap().id
}

fn new_order(pos: &Pos) -> OrderDetail {
    pos.create_order(user_id(pos, "kasir")).unwrap()
}

fn paid_order(
    pos: &Pos,
    menu_id: i64,
    qty: i64,
    method: &str,
    paid: Option<i64>,
) -> crate::Transaction {
    let order = new_order(pos);
    pos.add_item(order.id, menu_id, qty).unwrap();
    pos.pay(order.id, method, None, paid).unwrap()
}

fn contains(haystack: &[u8], needle: &str) -> bool {
    haystack
        .windows(needle.len())
        .any(|w| w == needle.as_bytes())
}

#[test]
fn login_and_password_is_argon2_hashed() {
    let (_tmp, pos) = db();

    let hash: String = pos
        .lock()
        .unwrap()
        .query_row(
            "SELECT password_hash FROM users WHERE username = 'owner'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert!(hash.starts_with("$argon2"), "hash bukan Argon2: {hash}");
    assert_ne!(hash, "owner123");

    let owner = pos.login("owner", "owner123").unwrap();
    assert_eq!(owner.username, "owner");
    assert_eq!(owner.role, Role::Owner);
    let kasir = pos.login("kasir", "kasir123").unwrap();
    assert_eq!(kasir.role, Role::Kasir);

    assert!(matches!(
        pos.login("owner", "salah"),
        Err(Error::Unauthorized)
    ));
    assert!(matches!(
        pos.login("nobody", "owner123"),
        Err(Error::Unauthorized)
    ));

    pos.change_password(owner.id, "owner123", "rahasia456")
        .unwrap();
    assert_eq!(pos.login("owner", "rahasia456").unwrap().id, owner.id);
    assert!(matches!(
        pos.login("owner", "owner123"),
        Err(Error::Unauthorized)
    ));
    assert!(matches!(
        pos.change_password(owner.id, "salah", "x"),
        Err(Error::Unauthorized)
    ));
}

#[test]
fn automatic_seed_matches_contract() {
    let (_tmp, pos) = db();

    let users = pos.list_users("owner").unwrap();
    assert_eq!(users.len(), 2);
    assert_eq!(users[0].username, "owner");
    assert_eq!(users[1].username, "kasir");
    assert!(users.iter().all(|u| u.active));

    let categories = pos.list_categories().unwrap();
    assert_eq!(
        categories
            .iter()
            .map(|c| c.name.as_str())
            .collect::<Vec<_>>(),
        vec!["Nasi bakar", "Sate", "Gorengan", "Minuman"]
    );
    assert_eq!(
        categories.iter().map(|c| c.sort_order).collect::<Vec<_>>(),
        vec![1, 2, 3, 4]
    );

    let menu = pos.list_menu().unwrap();
    assert_eq!(menu.len(), 9);
    let expected = [
        ("Nasi Bakar Ayam", 8000, true),
        ("Nasi Bakar Tongkol", 8000, true),
        ("Sate Usus Bakar", 2500, true),
        ("Sate Telur Puyuh", 3500, true),
        ("Tempe Mendoan", 1500, true),
        ("Wedang Jahe Susu", 5000, true),
        ("Es Teh Manis", 3000, true),
        ("Sate Ati Ampela", 2500, false),
        ("Kopi Susu", 8000, true),
    ];
    for (item, (name, price, available)) in menu.iter().zip(expected.iter()) {
        assert_eq!(item.name, *name);
        assert_eq!(item.price, *price);
        assert_eq!(item.available, *available);
        assert!(!item.code.is_empty());
        assert!(!item.category_name.is_empty());
    }
}

#[test]
fn kasir_is_forbidden_for_owner_only_operations() {
    let (_tmp, pos) = db();
    let new_user = NewUser {
        name: "Kasir Baru".into(),
        username: "kasir2".into(),
        password: "rahasia".into(),
        role: Role::Kasir,
        active: true,
    };
    let new_menu = NewMenu {
        category_id: 1,
        name: "Menu Baru".into(),
        price: 9000,
        available: true,
        serving_options: vec![],
        photo_path: None,
    };

    assert!(matches!(pos.list_users("kasir"), Err(Error::Forbidden)));
    assert!(matches!(pos.list_users("guest"), Err(Error::Forbidden)));
    assert!(matches!(
        pos.create_user("kasir", new_user.clone()),
        Err(Error::Forbidden)
    ));
    assert!(matches!(
        pos.update_user("kasir", 1, new_user.clone()),
        Err(Error::Forbidden)
    ));
    assert!(matches!(pos.delete_user("kasir", 1), Err(Error::Forbidden)));
    assert!(matches!(
        pos.create_menu("kasir", new_menu.clone()),
        Err(Error::Forbidden)
    ));
    assert!(matches!(
        pos.update_menu("kasir", 1, new_menu),
        Err(Error::Forbidden)
    ));
    assert!(matches!(pos.delete_menu("kasir", 1), Err(Error::Forbidden)));
    assert!(matches!(
        pos.update_settings("kasir", Settings::default()),
        Err(Error::Forbidden)
    ));

    // Kasir boleh melihat riwayatnya sendiri dan rekapnya sendiri.
    assert!(pos.list_transactions("kasir", 10).is_ok());
    assert!(pos.daily_report_for("kasir", &today()).is_ok());
}

#[test]
fn order_to_cash_payment_full_flow() {
    let (_tmp, pos) = db();
    let order = new_order(&pos);
    assert_eq!(order.total, 0);
    assert!(order.items.is_empty());

    let detail = pos.add_item(order.id, 1, 2).unwrap();
    assert_eq!(detail.total, 16_000);
    assert_eq!(detail.item_count, 2);

    let detail = pos.add_item(order.id, 1, 1).unwrap();
    assert_eq!(detail.items.len(), 1);
    assert_eq!(detail.items[0].qty, 3);
    assert_eq!(detail.total, 24_000);

    let detail = pos.set_item_qty(order.id, 1, 1).unwrap();
    assert_eq!(detail.total, 8_000);
    assert_eq!(detail.item_count, 1);

    let detail = pos.add_item(order.id, 3, 1).unwrap();
    assert_eq!(detail.total, 10_500);
    assert_eq!(detail.item_count, 2);

    let detail = pos.remove_item(order.id, 3).unwrap();
    assert_eq!(detail.total, 8_000);
    assert_eq!(detail.items.len(), 1);

    // Menu habis tidak boleh dipesan.
    let sate_habis = pos
        .list_menu()
        .unwrap()
        .iter()
        .find(|m| m.name == "Sate Ati Ampela")
        .unwrap()
        .id;
    assert!(matches!(
        pos.add_item(order.id, sate_habis, 1),
        Err(Error::InvalidInput(_))
    ));

    let t = pos.pay(order.id, "tunai", None, Some(10_000)).unwrap();
    assert_eq!(t.total, 8_000);
    assert_eq!(t.paid_amount, Some(10_000));
    assert_eq!(t.change_amount, 2_000);
    assert_eq!(t.method, PaymentMethod::Tunai);
    assert_eq!(t.kasir_name, "Kasir");
    assert_eq!(t.item_count, 1);
    assert_eq!(t.code.len(), 16);
    assert!(t.code.starts_with(&format!("TR-{}-", today_compact())));
    assert!(t.code[12..].chars().all(|c| c.is_ascii_digit()));

    let detail = pos.get_transaction(t.id).unwrap();
    assert_eq!(detail.items.len(), 1);
    assert_eq!(detail.items[0].name, "Nasi Bakar Ayam");
    assert_eq!(detail.items[0].subtotal, 8_000);
    assert_eq!(pos.get_order(order.id).unwrap().total, 8_000);

    // Order sudah lunas tidak bisa dibayar lagi.
    assert!(matches!(
        pos.pay(order.id, "tunai", None, Some(10_000)),
        Err(Error::Conflict(_))
    ));
}

#[test]
fn payment_validation_and_qris_rules() {
    let (_tmp, pos) = db();

    let empty = new_order(&pos);
    assert!(matches!(
        pos.pay(empty.id, "tunai", None, Some(10_000)),
        Err(Error::InvalidInput(_))
    ));

    let order = new_order(&pos);
    pos.add_item(order.id, 1, 1).unwrap();
    assert!(matches!(
        pos.pay(order.id, "tunai", None, Some(7_000)),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        pos.pay(order.id, "tunai", None, None),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        pos.pay(order.id, "banksampo", None, None),
        Err(Error::InvalidInput(_))
    ));

    let t = pos
        .pay(
            order.id,
            "qris",
            Some("photos/qris.jpg".into()),
            Some(50_000),
        )
        .unwrap();
    assert_eq!(t.method, PaymentMethod::Qris);
    assert_eq!(t.paid_amount, None, "qris tidak menyimpan paid_amount");
    assert_eq!(t.change_amount, 0);
    assert_eq!(t.photo_path.as_deref(), Some("photos/qris.jpg"));

    // Kedua transaksi hari ini dapat kode urut yang berbeda.
    let t2 = paid_order(&pos, 4, 1, "tunai", Some(5_000));
    assert_ne!(t.code, t2.code);
    assert_eq!(&t2.code[12..], "0002");
}

#[test]
fn daily_report_recaps_today_only() {
    let (_tmp, pos) = db();
    pos.pay(new_order(&pos).id, "tunai", None, None)
        .unwrap_err(); // sanity: order kosong ditolak

    let a = new_order(&pos);
    pos.add_item(a.id, 1, 1).unwrap();
    pos.pay(a.id, "tunai", None, Some(10_000)).unwrap();

    let b = new_order(&pos);
    pos.add_item(b.id, 4, 2).unwrap();
    pos.pay(b.id, "qris", None, None).unwrap();

    let report = pos.daily_report(&today()).unwrap();
    assert_eq!(report.date, today());
    assert_eq!(report.omzet, 15_000);
    assert_eq!(report.transaction_count, 2);
    assert_eq!(report.items_sold, 3);
    assert_eq!(report.tunai_total, 8_000);
    assert_eq!(report.qris_total, 7_000);
    assert_eq!(report.top_items.len(), 2);
    assert_eq!(report.top_items[0].name, "Sate Telur Puyuh");
    assert_eq!(report.top_items[0].qty, 2);
    assert_eq!(report.top_items[0].total, 7_000);
    assert_eq!(report.hourly.len(), 24);
    assert_eq!(report.hourly.iter().map(|h| h.total).sum::<i64>(), 15_000);
    assert!(report.hourly.iter().any(|h| h.total > 0));

    let empty = pos.daily_report("2001-01-01").unwrap();
    assert_eq!(empty.omzet, 0);
    assert_eq!(empty.transaction_count, 0);
    assert!(empty.top_items.is_empty());
    assert!(matches!(
        pos.daily_report("hari-ini"),
        Err(Error::InvalidInput(_))
    ));

    // Rekap kasir = seluruh transaksi hari ini (semuanya dibuat kasir seed).
    let kasir_report = pos.daily_report_for("kasir", &today()).unwrap();
    assert_eq!(kasir_report.omzet, report.omzet);
}

#[test]
fn receipt_bytes_have_escpos_header_and_cut() {
    let (_tmp, pos) = db();
    let cash = paid_order(&pos, 1, 2, "tunai", Some(20_000));
    let bytes = pos.receipt_bytes(cash.id).unwrap();
    assert_eq!(&bytes[..2], &[0x1B, 0x40], "harus diawali ESC @");
    assert_eq!(
        &bytes[bytes.len() - 3..],
        &[0x1B, 0x56, 0x01],
        "harus diakhiri ESC V 1"
    );
    assert!(contains(&bytes, "ANGKRINGAN HIPHOP"));
    assert!(contains(&bytes, "ANGKRINGAN"));
    assert!(contains(&bytes, &cash.code));
    assert!(contains(&bytes, "Tanggal:"));
    assert!(contains(&bytes, "2 x Rp8000"));
    assert!(contains(&bytes, "TOTAL: Rp16000"));
    assert!(contains(&bytes, "METODE: TUNAI"));
    assert!(contains(&bytes, "Diterima: Rp20000"));
    assert!(contains(&bytes, "Kembalian: Rp4000"));
    assert!(contains(&bytes, "Terima kasih"));

    let qris = paid_order(&pos, 4, 1, "qris", None);
    let qris_bytes = pos.receipt_bytes(qris.id).unwrap();
    assert!(contains(&qris_bytes, "METODE: QRIS"));
    assert!(!contains(&qris_bytes, "Diterima:"));
    assert!(!contains(&qris_bytes, "Kembalian:"));

    assert!(matches!(pos.receipt_bytes(9999), Err(Error::NotFound(_))));
}

#[test]
fn owner_can_update_settings_and_settings_affect_receipt() {
    let (_tmp, pos) = db();
    let input = Settings {
        store_name: "ANGKRINGAN HIPHOP CABANG".into(),
        printer_mode: "network".into(),
        printer_host: "192.168.1.50".into(),
        printer_port: 9101,
        printer_port_name: "USB001".into(),
        receipt_footer: "Simpan strukmu!".into(),
    };
    let saved = pos.update_settings("owner", input.clone()).unwrap();
    assert_eq!(saved, input);
    assert_eq!(pos.settings().unwrap(), input);

    let mut bad = input.clone();
    bad.printer_mode = "bluetooth".into();
    assert!(matches!(
        pos.update_settings("owner", bad),
        Err(Error::InvalidInput(_))
    ));

    let t = paid_order(&pos, 2, 1, "tunai", Some(10_000));
    let bytes = pos.receipt_bytes(t.id).unwrap();
    assert!(contains(&bytes, "ANGKRINGAN HIPHOP CABANG"));
    assert!(contains(&bytes, "Simpan strukmu!"));
}

#[test]
fn save_photo_decodes_base64_and_returns_absolute_path() {
    let (tmp, pos) = db();
    let raw = [0xFF_u8, 0xD8, 0xFF, 0x00, 0x42];
    let b64 = base64::engine::general_purpose::STANDARD.encode(raw);
    let path = pos.save_photo(&b64, "../bukti-qris").unwrap();
    let path = PathBuf::from(path);
    assert!(path.is_absolute());
    assert!(path.starts_with(tmp.dir.join("photos")));
    assert_eq!(path.extension().unwrap(), "jpg");
    assert_eq!(std::fs::read(&path).unwrap(), raw);

    // Data URL juga diterima.
    let path2 = pos
        .save_photo(&format!("data:image/jpeg;base64,{b64}"), "foto")
        .unwrap();
    assert!(PathBuf::from(path2).exists());
    assert!(matches!(
        pos.save_photo("!!!bukan base64!!!", "x"),
        Err(Error::Base64(_))
    ));
}

#[test]
fn backup_and_restore_roundtrip() {
    let (tmp, pos) = db();
    let backup = tmp.dir.join("backup.db");
    pos.backup_db(backup.to_str().unwrap()).unwrap();
    assert!(backup.exists());

    paid_order(&pos, 1, 1, "tunai", Some(10_000));
    assert_eq!(pos.list_transactions("owner", 10).unwrap().len(), 1);

    pos.restore_db(backup.to_str().unwrap()).unwrap();
    assert!(pos.list_transactions("owner", 10).unwrap().is_empty());
    assert_eq!(pos.list_menu().unwrap().len(), 9);

    // DB bisa dipakai lagi setelah restore.
    paid_order(&pos, 3, 1, "qris", None);
    assert_eq!(pos.list_transactions("owner", 10).unwrap().len(), 1);
    assert!(pos.db_path().ends_with("pos.db"));
    assert_eq!(Pos::open(":memory:").unwrap().db_path(), ":memory:");
    assert!(matches!(
        pos.restore_db(tmp.dir.join("tidak-ada.db").to_str().unwrap()),
        Err(Error::NotFound(_))
    ));
}

#[test]
fn user_and_menu_crud_by_owner() {
    let (_tmp, pos) = db();
    let user = pos
        .create_user(
            "owner",
            NewUser {
                name: "Kasir Dua".into(),
                username: "kasir2".into(),
                password: "rahasia123".into(),
                role: Role::Kasir,
                active: true,
            },
        )
        .unwrap();
    assert_eq!(user.role, Role::Kasir);
    assert_eq!(pos.login("kasir2", "rahasia123").unwrap().id, user.id);
    assert!(matches!(
        pos.create_user(
            "owner",
            NewUser {
                name: "Duplikat".into(),
                username: "kasir2".into(),
                password: "x".into(),
                role: Role::Kasir,
                active: true,
            }
        ),
        Err(Error::Conflict(_))
    ));

    let updated_user = pos
        .update_user(
            "owner",
            user.id,
            NewUser {
                name: "Kasir Dua Baru".into(),
                username: "kasir2".into(),
                password: String::new(),
                role: Role::Kasir,
                active: true,
            },
        )
        .unwrap();
    assert_eq!(updated_user.name, "Kasir Dua Baru");
    assert_eq!(pos.login("kasir2", "rahasia123").unwrap().id, user.id);

    // Owner terakhir tidak boleh dihapus atau dinonaktifkan.
    let owner_id = user_id(&pos, "owner");
    assert!(matches!(
        pos.delete_user("owner", owner_id),
        Err(Error::InvalidInput(_))
    ));

    let menu = pos
        .create_menu(
            "owner",
            NewMenu {
                category_id: 2,
                name: "Sate Kambing".into(),
                price: 12_000,
                available: true,
                serving_options: vec![],
                photo_path: Some("/tmp/sate-kambing.jpg".into()),
            },
        )
        .unwrap();
    assert_eq!(menu.category_name, "Sate");
    assert_eq!(menu.code, "ST-004");
    assert_eq!(menu.photo_path.as_deref(), Some("/tmp/sate-kambing.jpg"));
    let updated = pos
        .update_menu(
            "owner",
            menu.id,
            NewMenu {
                category_id: 2,
                name: "Sate Kambing".into(),
                price: 15_000,
                available: false,
                serving_options: vec![],
                photo_path: Some("/tmp/sate-kambing-baru.jpg".into()),
            },
        )
        .unwrap();
    assert_eq!(updated.price, 15_000);
    assert!(!updated.available);
    assert_eq!(updated.code, menu.code);
    assert_eq!(
        updated.photo_path.as_deref(),
        Some("/tmp/sate-kambing-baru.jpg")
    );
    pos.delete_menu("owner", menu.id).unwrap();
    assert!(matches!(
        pos.delete_menu("owner", menu.id),
        Err(Error::NotFound(_))
    ));
}

#[test]
fn serialized_types_include_new_payment_fields() {
    let (_tmp, pos) = db();
    let t = paid_order(&pos, 1, 1, "tunai", Some(10_000));
    let json = serde_json::to_value(&t).unwrap();
    assert_eq!(json["paid_amount"], serde_json::json!(10_000));
    assert_eq!(json["change_amount"], serde_json::json!(2_000));
    let back: crate::Transaction = serde_json::from_value(json).unwrap();
    assert_eq!(back, t);

    let settings_json = serde_json::to_string(&pos.settings().unwrap()).unwrap();
    assert!(settings_json.contains("printer_port"));
}
