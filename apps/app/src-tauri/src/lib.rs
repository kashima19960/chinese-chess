use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct AppMetadata {
    pub name: &'static str,
    pub version: &'static str,
    pub license: &'static str,
    pub os: &'static str,
    pub arch: &'static str,
}

mod commands {
    use super::AppMetadata;

    #[tauri::command]
    pub fn app_metadata() -> AppMetadata {
        AppMetadata {
            name: "Chinese Chess",
            version: env!("CARGO_PKG_VERSION"),
            license: "GPL-3.0",
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![commands::app_metadata])
        .run(tauri::generate_context!())
        .expect("error while running Chinese Chess Tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_valid_app_metadata() {
        let meta = commands::app_metadata();
        assert_eq!(meta.name, "Chinese Chess");
        assert_eq!(meta.license, "GPL-3.0");
        assert!(!meta.version.is_empty());
        assert!(!meta.os.is_empty());
        assert!(!meta.arch.is_empty());
    }

    #[test]
    fn serializes_metadata_to_json() {
        let meta = commands::app_metadata();
        let json = serde_json::to_string(&meta).expect("metadata should serialize");
        assert!(json.contains("\"name\":\"Chinese Chess\""));
        assert!(json.contains("\"license\":\"GPL-3.0\""));
    }
}
