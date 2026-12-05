#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

#[cfg(feature = "dashboard-benchmark")]
fn dashboard_url() -> tauri::Url {
    let url = std::env::var("SOLOQ_DASHBOARD_BENCHMARK_URL")
        .ok()
        .and_then(|value| tauri::Url::parse(&value).ok())
        .filter(|url| {
            url.scheme() == "http"
                && url.host_str() == Some("127.0.0.1")
                && url.port().is_some()
                && url.path() == "/api/health"
                && url.username().is_empty()
                && url.password().is_none()
                && url.query().is_none()
                && url.fragment().is_none()
        });
    url.expect("Expected a disposable loopback dashboard URL")
}

fn main() {
    let (width, height) = std::env::var("SOLOQ_RANK_BENCHMARK_SIZE")
        .ok()
        .and_then(|size| {
            let (width, height) = size.split_once('x')?;
            Some((width.parse::<u32>().ok()?, height.parse::<u32>().ok()?))
        })
        .filter(|&(width, height)| width >= 420 && height >= 540)
        .unwrap_or((1080, 850));
    #[cfg(feature = "dashboard-benchmark")]
    let dashboard = dashboard_url();
    #[cfg(feature = "dashboard-benchmark")]
    let origin = dashboard.origin();
    tauri::Builder::default()
        .setup(move |app| {
            #[cfg(feature = "dashboard-benchmark")]
            let entry = WebviewUrl::External(dashboard);
            #[cfg(not(feature = "dashboard-benchmark"))]
            let entry = WebviewUrl::App("index.html".into());

            let window = WebviewWindowBuilder::new(app, "main", entry)
                .title("SoloQ Lab · Demostración")
                .inner_size(f64::from(width), f64::from(height))
                .min_inner_size(420.0, 540.0)
                .on_navigation(move |url| {
                    #[cfg(feature = "dashboard-benchmark")]
                    return url.origin() == origin;
                    #[cfg(not(feature = "dashboard-benchmark"))]
                    return url.scheme() == "http" && url.host_str() == Some("tauri.localhost");
                });
            #[cfg(feature = "dashboard-benchmark")]
            let window = window
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .on_permission_request(|_, _| tauri::webview::PermissionResponse::Deny);
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar SoloQ Lab en el WebView del sistema");
}
