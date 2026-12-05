#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    let (width, height) = std::env::var("SOLOQ_RANK_BENCHMARK_SIZE")
        .ok()
        .and_then(|size| {
            let (width, height) = size.split_once('x')?;
            Some((width.parse::<u32>().ok()?, height.parse::<u32>().ok()?))
        })
        .filter(|&(width, height)| width >= 420 && height >= 540)
        .unwrap_or((1080, 850));
    tauri::Builder::default()
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("SoloQ Lab · Demostración")
                .inner_size(f64::from(width), f64::from(height))
                .min_inner_size(420.0, 540.0)
                .on_navigation(|url| {
                    url.scheme() == "http" && url.host_str() == Some("tauri.localhost")
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar SoloQ Lab en el WebView del sistema");
}
