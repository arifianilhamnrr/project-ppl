//! Shared data types. Every struct mirrors the TypeScript interface described
//! in `CONTRACT.md`; all money values are whole rupiah (`i64`).

use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;

use crate::error::Error;

/// `Role = "owner" | "kasir"`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Owner,
    Kasir,
}

impl Role {
    pub fn as_str(self) -> &'static str {
        match self {
            Role::Owner => "owner",
            Role::Kasir => "kasir",
        }
    }
}

impl fmt::Display for Role {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for Role {
    type Err = Error;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_lowercase().as_str() {
            "owner" => Ok(Role::Owner),
            "kasir" => Ok(Role::Kasir),
            other => Err(Error::InvalidInput(format!("role tidak dikenal: {other}"))),
        }
    }
}

/// `PaymentMethod = "tunai" | "qris"`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PaymentMethod {
    Tunai,
    Qris,
}

impl PaymentMethod {
    pub fn as_str(self) -> &'static str {
        match self {
            PaymentMethod::Tunai => "tunai",
            PaymentMethod::Qris => "qris",
        }
    }
}

impl fmt::Display for PaymentMethod {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for PaymentMethod {
    type Err = Error;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_lowercase().as_str() {
            "tunai" => Ok(PaymentMethod::Tunai),
            "qris" => Ok(PaymentMethod::Qris),
            other => Err(Error::InvalidInput(format!(
                "metode bayar tidak dikenal: {other}"
            ))),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub name: String,
    pub username: String,
    pub role: Role,
    pub active: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: i64,
    pub name: String,
    pub username: String,
    pub role: Role,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NewUser {
    pub name: String,
    pub username: String,
    pub password: String,
    pub role: Role,
    pub active: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub sort_order: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MenuItem {
    pub id: i64,
    pub category_id: i64,
    pub category_name: String,
    pub name: String,
    pub code: String,
    pub price: i64,
    pub available: bool,
    /// Opsi penyajian yang diaktifkan owner, mis. ["Panas", "Dingin"].
    pub serving_options: Vec<String>,
    /// Path foto kustom menu (opsional). `None` memakai gambar bawaan.
    #[serde(default)]
    pub photo_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NewMenu {
    pub category_id: i64,
    pub name: String,
    pub price: i64,
    pub available: bool,
    #[serde(default)]
    pub serving_options: Vec<String>,
    #[serde(default)]
    pub photo_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderItem {
    pub menu_id: i64,
    pub name: String,
    pub category_name: String,
    pub unit_price: i64,
    pub qty: i64,
    pub subtotal: i64,
    /// Pilihan penyajian minuman: "Panas" atau "Dingin". None untuk menu bukan minuman.
    pub serving: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderDetail {
    pub id: i64,
    pub items: Vec<OrderItem>,
    pub total: i64,
    pub item_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Transaction {
    pub id: i64,
    pub code: String,
    pub kasir_id: i64,
    pub kasir_name: String,
    pub method: PaymentMethod,
    pub total: i64,
    pub photo_path: Option<String>,
    /// Tunai: uang diterima dari pelanggan. QRIS: selalu `None`.
    pub paid_amount: Option<i64>,
    /// Tunai: `paid_amount - total`. QRIS: selalu `0`.
    pub change_amount: i64,
    pub created_at: String,
    pub item_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TransactionDetail {
    pub transaction: Transaction,
    pub items: Vec<OrderItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TopItem {
    pub name: String,
    pub qty: i64,
    pub total: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HourlyPoint {
    pub hour: String,
    pub total: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DailyReport {
    pub date: String,
    pub omzet: i64,
    pub transaction_count: i64,
    pub items_sold: i64,
    pub tunai_total: i64,
    pub qris_total: i64,
    pub top_items: Vec<TopItem>,
    pub hourly: Vec<HourlyPoint>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    pub store_name: String,
    /// `"none" | "network" | "serial"`
    pub printer_mode: String,
    pub printer_host: String,
    pub printer_port: u16,
    pub printer_port_name: String,
    pub receipt_footer: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            store_name: "ANGKRINGAN HIPHOP".to_owned(),
            printer_mode: "none".to_owned(),
            printer_host: "127.0.0.1".to_owned(),
            printer_port: 9100,
            printer_port_name: "COM1".to_owned(),
            receipt_footer: "Terima kasih, sampai jumpa!".to_owned(),
        }
    }
}
