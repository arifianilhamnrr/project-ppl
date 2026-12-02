// Mencegah munculnya jendela konsol di Windows pada build rilis
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    angkringan_pos_lib::run();
}
