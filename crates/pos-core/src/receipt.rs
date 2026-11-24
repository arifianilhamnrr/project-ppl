//! Manual ESC/POS receipt byte generator (no external escpos crate).

use crate::domain::PaymentMethod;
use crate::error::Result;

fn line(out: &mut Vec<u8>, text: &str) {
    out.extend_from_slice(text.as_bytes());
    out.push(b'\n');
}

fn rupiah(value: i64) -> String {
    format!("Rp{value}")
}

impl super::Pos {
    /// ESC/POS bytes: init, header, timestamp, code, items, total, payment,
    /// footer, two line feeds and a partial cut (ESC V 1).
    pub fn receipt_bytes(&self, transaction_id: i64) -> Result<Vec<u8>> {
        let detail = self.get_transaction(transaction_id)?;
        let t = &detail.transaction;
        let settings = self.settings()?;

        let mut out = Vec::new();
        // ESC @ — initialize printer.
        out.extend_from_slice(&[0x1B, 0x40]);
        // Center + bold header.
        out.extend_from_slice(&[0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01]);
        line(&mut out, &settings.store_name.to_ascii_uppercase());
        line(&mut out, "ANGKRINGAN");
        out.extend_from_slice(&[0x1B, 0x45, 0x00, 0x1B, 0x61, 0x00]);

        line(&mut out, &format!("Tanggal: {}", t.created_at));
        line(&mut out, &format!("Kode: {}", t.code));
        line(&mut out, "------------------------------");

        for item in &detail.items {
            line(&mut out, &item.name);
            if let Some(serving) = &item.serving {
                line(&mut out, &format!("  Penyajian: {serving}"));
            }
            line(
                &mut out,
                &format!(
                    "  {} x {}          {}",
                    item.qty,
                    rupiah(item.unit_price),
                    rupiah(item.subtotal)
                ),
            );
        }

        line(&mut out, "------------------------------");
        line(&mut out, &format!("TOTAL: {}", rupiah(t.total)));
        line(
            &mut out,
            &format!("METODE: {}", t.method.as_str().to_ascii_uppercase()),
        );
        if t.method == PaymentMethod::Tunai {
            line(
                &mut out,
                &format!("Diterima: {}", rupiah(t.paid_amount.unwrap_or(0))),
            );
            line(&mut out, &format!("Kembalian: {}", rupiah(t.change_amount)));
        }
        line(&mut out, &settings.receipt_footer);
        out.extend_from_slice(b"\n\n");
        // ESC V 1 — partial cut.
        out.extend_from_slice(&[0x1B, 0x56, 0x01]);
        Ok(out)
    }
}
