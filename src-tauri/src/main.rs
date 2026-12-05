//! Windows entry point: delegates to the library crate so the app logic stays testable.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    aurora_desk_lib::run();
}
