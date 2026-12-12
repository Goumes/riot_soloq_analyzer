#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{env, path::PathBuf};
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
fn restrict_preview_requests(
    webview: tauri::webview::PlatformWebview,
    entry: &Url,
    application: tauri::AppHandle,
    session_header: Option<String>,
) -> windows::core::Result<()> {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
            COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL, ICoreWebView2_22,
        },
        WebResourceRequestedEventHandler, take_pwstr,
    };
    use windows::{
        Win32::System::Com::IStream,
        core::{Interface, PWSTR, w},
    };

    let allowed = entry.origin();
    let session_header =
        session_header.map(|value| value.encode_utf16().chain([0]).collect::<Vec<_>>());
    // Tauri runs this setup and the resource callback on the WebView2 UI thread.
    unsafe {
        let core = webview.controller().CoreWebView2()?;
        let filters = core.cast::<ICoreWebView2_22>()?;
        let response = webview.environment().CreateWebResourceResponse(
            None::<&IStream>,
            403,
            w!("Forbidden"),
            w!("Cache-Control: no-store\r\n"),
        )?;
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |sender, args| {
            let Some(args) = args else { return Ok(()) };
            let authorized = (|| {
                let request = args.Request()?;
                let mut uri = PWSTR::null();
                request.Uri(&mut uri)?;
                if !Url::parse(&take_pwstr(uri)).is_ok_and(|url| url.origin() == allowed) {
                    return Ok::<_, windows::core::Error>(false);
                }
                if let Some(value) = &session_header {
                    request.Headers()?.SetHeader(
                        w!("X-SoloQ-Desktop-Session"),
                        windows::core::PCWSTR(value.as_ptr()),
                    )?;
                }
                Ok(true)
            })()
            .unwrap_or(false);
            if !authorized && let Err(error) = args.SetResponse(&response) {
                if let Some(webview) = sender {
                    let _ = webview.Stop();
                }
                application.exit(1);
                return Err(error);
            }
            Ok(())
        }));
        let mut token = 0;
        core.add_WebResourceRequested(&handler, &mut token)?;
        filters.AddWebResourceRequestedFilterWithRequestSourceKinds(
            w!("*"),
            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
            COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
        )?;
    }
    Ok(())
}

fn loopback_entry(value: &str) -> Option<Url> {
    let url = Url::parse(value).ok()?;
    let port = url.port().filter(|port| *port > 0)?;
    (value == format!("http://127.0.0.1:{port}/")).then_some(url)
}

fn is_installed_host() -> bool {
    env::args_os()
        .nth(1)
        .is_some_and(|arg| arg == "--installed-host")
}

#[cfg(windows)]
fn launch_installed() -> std::io::Result<Option<i32>> {
    use std::{
        os::windows::process::CommandExt,
        process::{Command, Stdio},
    };

    if is_installed_host() {
        return Ok(None);
    }

    let executable = env::current_exe()?;
    let Some(directory) = executable.parent() else {
        return Ok(None);
    };
    let runtime = directory.join("runtime");
    if !runtime.is_dir() {
        return Ok(None);
    }

    let mut command = Command::new(runtime.join("node.exe"));
    command
        .arg(runtime.join("desktop").join("installed.mjs"))
        .arg(&executable)
        .current_dir(&runtime)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    for (name, _) in env::vars_os() {
        let upper = name.to_string_lossy().to_ascii_uppercase();
        if ["NODE_", "PYTHON", "WEBVIEW2_", "SOLOQ_", "RIOT_", "OPENAI_"]
            .iter()
            .any(|prefix| upper.starts_with(*prefix))
        {
            command.env_remove(name);
        }
    }
    let mut launcher = command.spawn()?;
    // Retain the pipe until the launcher exits. Child::wait normally closes stdin.
    let _lifeline = launcher.stdin.take();
    Ok(Some(launcher.wait()?.code().unwrap_or(1)))
}

fn main() {
    #[cfg(windows)]
    if let Some(code) = launch_installed().expect("No se pudo abrir la instalación de SoloQ Lab.")
    {
        std::process::exit(code);
    }
    let entry = env::var("SOLOQ_DESKTOP_LOCAL_URL")
        .ok()
        .and_then(|value| loopback_entry(&value))
        .expect("Abre SoloQ Lab con node desktop/run.mjs dev o preview.");
    let data_directory = env::var_os("SOLOQ_DESKTOP_WEBVIEW_DATA_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute() && path.is_dir())
        .expect("El lanzador debe preparar un perfil de WebView exclusivo.");
    #[cfg(windows)]
    let session_header = env::var("SOLOQ_DESKTOP_SESSION").ok().map(|value| {
        assert!(
            value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit()),
            "Credencial de inicio de escritorio inválida."
        );
        value
    });
    #[cfg(windows)]
    if env::var("SOLOQ_DESKTOP_PERSISTENT").as_deref() == Ok("1") {
        assert!(
            session_header.is_some() && !cfg!(debug_assertions),
            "El candidato persistente requiere el filtro de sesión del host optimizado."
        );
    }
    let origin = entry.origin();
    let guarded_preview = cfg!(all(windows, not(debug_assertions)));
    let force_preview_exit = guarded_preview && !is_installed_host();

    tauri::Builder::default()
        .on_window_event(move |window, event| {
            if force_preview_exit
                && window.label() == "main"
                && matches!(event, tauri::WindowEvent::CloseRequested { .. })
            {
                window.app_handle().exit(0);
            }
        })
        .setup(move |app| {
            let initial = if guarded_preview {
                Url::parse("about:blank").expect("URL inicial de preview")
            } else {
                entry.clone()
            };
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(initial))
                .title("SoloQ Lab")
                .inner_size(1280.0, 850.0)
                .min_inner_size(420.0, 540.0)
                .visible(!guarded_preview)
                .data_directory(data_directory)
                .devtools(false)
                .disable_drag_drop_handler()
                .on_navigation(move |url| {
                    url.origin() == origin || (guarded_preview && url.as_str() == "about:blank")
                })
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .on_permission_request(|_, _| tauri::webview::PermissionResponse::Deny)
                .build()?;
            #[cfg(windows)]
            if guarded_preview {
                let preview = window.clone();
                let application = app.handle().clone();
                let session_header = session_header.clone();
                window.with_webview(move |webview| {
                    let startup = (|| -> Result<(), Box<dyn std::error::Error>> {
                        restrict_preview_requests(
                            webview,
                            &entry,
                            application.clone(),
                            session_header.clone(),
                        )?;
                        preview.navigate(entry)?;
                        preview.show()?;
                        Ok(())
                    })();
                    if let Err(error) = startup {
                        eprintln!("No se pudo iniciar el WebView aislado: {error}");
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
