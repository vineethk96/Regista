use keyring::Entry;
use serde_json::Value;
use std::fs;

use crate::commands::fs::regista_config_path;

const KEYRING_SERVICE: &str = "regista";

/// Store an API key in the OS keychain.
#[tauri::command]
pub async fn store_api_key(provider: String, key: String) -> Result<(), String> {
    let entry = Entry::new(KEYRING_SERVICE, &provider)
        .map_err(|e| format!("Failed to open keychain entry: {e}"))?;
    entry
        .set_password(&key)
        .map_err(|e| format!("Failed to store API key: {e}"))
}

/// Retrieve an API key from the OS keychain.
/// Returns None if no key has been stored for this provider.
#[tauri::command]
pub async fn get_api_key(provider: String) -> Result<Option<String>, String> {
    let entry = Entry::new(KEYRING_SERVICE, &provider)
        .map_err(|e| format!("Failed to open keychain entry: {e}"))?;
    match entry.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to retrieve API key: {e}")),
    }
}

/// Delete an API key from the OS keychain.
#[tauri::command]
pub async fn delete_api_key(provider: String) -> Result<(), String> {
    let entry = Entry::new(KEYRING_SERVICE, &provider)
        .map_err(|e| format!("Failed to open keychain entry: {e}"))?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()), // already absent — not an error
        Err(e) => Err(format!("Failed to delete API key: {e}")),
    }
}

/// Read ~/Regista/config.json; returns an empty object if the file doesn't exist.
#[tauri::command]
pub async fn read_config() -> Result<Value, String> {
    let path = regista_config_path()?;
    if !path.exists() {
        return Ok(serde_json::json!({}));
    }
    let contents = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read config.json: {e}"))?;
    serde_json::from_str(&contents).map_err(|e| format!("Failed to parse config.json: {e}"))
}

/// Write ~/Regista/config.json with the provided JSON value.
#[tauri::command]
pub async fn write_config(config: Value) -> Result<(), String> {
    let path = regista_config_path()?;
    // Ensure the parent directory exists
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
    }
    let contents = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    fs::write(&path, contents).map_err(|e| format!("Failed to write config.json: {e}"))
}
