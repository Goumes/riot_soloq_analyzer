#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{env, path::PathBuf};
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

fn loopback_entry(value: &str) -> Option<Url> {
    let url = Url::parse(value).ok()?;
    let port = url.port().filter(|port| *port > 0)?;
    (value == format!("http://127.0.0.1:{port}/")).then_some(url)
}

fn main() {
    let entry = env::var("SOLOQ_DESKTOP_LOCAL_URL")
        .ok()
        .and_then(|value| loopback_entry(&value))
        .expect("Abre SoloQ Lab con node desktop/run.mjs dev o preview.");
    let data_directory = env::var_os("SOLOQ_DESKTOP_WEBVIEW_DATA_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute() && path.is_dir())
        .expect("El lanzador debe preparar un perfil de WebView exclusivo.");
    let origin = entry.origin();

    tauri::Builder::default()
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(entry))
                .title("SoloQ Lab")
                .inner_size(1280.0, 850.0)
                .min_inner_size(420.0, 540.0)
                .data_directory(data_directory)
                .devtools(false)
                .disable_drag_drop_handler()
                .on_navigation(move |url| url.origin() == origin)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .on_permission_request(|_, _| tauri::webview::PermissionResponse::Deny)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar SoloQ Lab con el WebView del sistema.");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_launchers_exact_loopback_entry() {
        assert!(loopback_entry("http://127.0.0.1:5175/").is_some());
        for value in [
            "https://127.0.0.1:5175/",
            "http://127.0.0.1:0/",
            "http://127.0.0.1:80/",
            "http://localhost:5175/",
            "http://127.1:5175/",
            "http://127.0.0.1:5175/?mode=debug",
            "http://127.0.0.1:5175/#app",
            "http://127.0.0.1:5175/api",
            "http://x@127.0.0.1:5175/",
        ] {
            assert!(loopback_entry(value).is_none());
        }
    }
}
