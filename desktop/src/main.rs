#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{env, path::PathBuf};
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
fn restrict_preview_requests(
    webview: tauri::webview::PlatformWebview,
    entry: &Url,
) -> windows::core::Result<()> {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
        WebResourceRequestedEventHandler, take_pwstr,
    };
    use windows::{
        Win32::System::Com::IStream,
        core::{PWSTR, w},
    };

    let allowed = entry.origin();
    // Tauri runs this setup and the resource callback on the WebView2 UI thread.
    unsafe {
        let core = webview.controller().CoreWebView2()?;
        let environment = webview.environment();
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let authorized = (|| {
                let mut uri = PWSTR::null();
                args.Request()?.Uri(&mut uri)?;
                Ok::<_, windows::core::Error>(
                    Url::parse(&take_pwstr(uri)).is_ok_and(|url| url.origin() == allowed),
                )
            })()
            .unwrap_or(false);
            if !authorized {
                let response = environment.CreateWebResourceResponse(
                    None::<&IStream>,
                    403,
                    w!("Forbidden"),
                    w!("Cache-Control: no-store\r\n"),
                )?;
                args.SetResponse(&response)?;
            }
            Ok(())
        }));
        let mut token = 0;
        core.add_WebResourceRequested(&handler, &mut token)?;
        core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
    }
    Ok(())
}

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
            let guarded_preview = cfg!(all(windows, not(debug_assertions)));
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::External(entry.clone()))
                    .title("SoloQ Lab")
                    .inner_size(1280.0, 850.0)
                    .min_inner_size(420.0, 540.0)
                    .visible(!guarded_preview)
                    .data_directory(data_directory)
                    .devtools(false)
                    .disable_drag_drop_handler()
                    .on_navigation(move |url| url.origin() == origin)
                    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                    .on_permission_request(|_, _| tauri::webview::PermissionResponse::Deny)
                    .build()?;
            #[cfg(windows)]
            if guarded_preview {
                let preview = window.clone();
                let application = app.handle().clone();
                window.with_webview(move |webview| {
                    if let Err(error) = restrict_preview_requests(webview, &entry) {
                        eprintln!("No se pudo aislar la red del WebView: {error}");
                        application.exit(1);
                    } else if let Err(error) = preview.show() {
                        eprintln!("No se pudo mostrar el WebView: {error}");
                        application.exit(1);
                    }
                })?;
            }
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
