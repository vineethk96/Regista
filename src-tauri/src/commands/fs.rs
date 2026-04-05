use std::fs;
use std::path::PathBuf;

pub fn regista_dir() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("Could not determine home directory")?;
    Ok(home.join("Regista"))
}

pub fn regista_config_path() -> Result<PathBuf, String> {
    Ok(regista_dir()?.join("config.json"))
}

/// Creates the full ~/Regista/ directory tree on first run.
/// Idempotent: safe to call on every app launch.
#[tauri::command]
pub async fn setup_regista_dir() -> Result<(), String> {
    let base = regista_dir()?;

    let dirs_to_create = [
        base.join("wiki").join("experience"),
        base.join("wiki").join("stories"),
        base.join("wiki").join("projects"),
        base.join("wiki").join("education"),
        base.join("wiki").join("skills"),
        base.join("raw"),
        base.join("generated").join("resumes"),
    ];

    for dir in &dirs_to_create {
        fs::create_dir_all(dir)
            .map_err(|e| format!("Failed to create directory {}: {}", dir.display(), e))?;
    }

    Ok(())
}
