mod commands;

use commands::fs::setup_regista_dir;
use commands::keychain::{delete_api_key, get_api_key, read_config, store_api_key, write_config};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            setup_regista_dir,
            store_api_key,
            get_api_key,
            delete_api_key,
            read_config,
            write_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
