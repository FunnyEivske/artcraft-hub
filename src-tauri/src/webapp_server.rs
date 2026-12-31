use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::models::get_hub_home;

static SERVER_PORTS: OnceLock<Mutex<HashMap<String, u16>>> = OnceLock::new();

fn mime_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .as_deref()
    {
        Some("html") | Some("htm") => "text/html; charset=utf-8",
        Some("js") | Some("mjs") => "application/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("wasm") => "application/wasm",
        Some("json") => "application/json; charset=utf-8",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("ico") => "image/x-icon",
        Some("woff2") => "font/woff2",
        Some("woff") => "font/woff",
        Some("ttf") => "font/ttf",
        _ => "application/octet-stream",
    }
}

fn sanitize_request_path(raw: &str) -> PathBuf {
    let clean = raw.split('?').next().unwrap_or("/").split('#').next().unwrap_or("/");
    let trimmed = clean.trim_start_matches('/');
    let mut out = PathBuf::new();
    for comp in Path::new(trimmed).components() {
        if let Component::Normal(part) = comp {
            out.push(part);
        }
    }
    if out.as_os_str().is_empty() {
        out.push("index.html");
    }
    out
}

fn find_web_root(app_dir: &Path) -> Option<PathBuf> {
    if app_dir.join("index.html").is_file() {
        return Some(app_dir.to_path_buf());
    }
    // Many release zips wrap contents in a single top-level directory.
    if let Ok(entries) = std::fs::read_dir(app_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && p.join("index.html").is_file() {
                return Some(p);
            }
        }
    }
    None
}

async fn handle_client(mut stream: tokio::net::TcpStream, root: PathBuf) {
    let mut buf = vec![0u8; 8192];
    let n = match stream.read(&mut buf).await {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let first_line = req.lines().next().unwrap_or("");
    let raw_path = first_line.split_whitespace().nth(1).unwrap_or("/");
    let rel = sanitize_request_path(raw_path);
    let mut target = root.join(&rel);
    if target.is_dir() {
        target = target.join("index.html");
    }

    if let Ok(bytes) = tokio::fs::read(&target).await {
        let mime = mime_for_path(&target);
        // COOP + COEP are mandatory for multi-threaded WebAssembly (SharedArrayBuffer)
        let header = format!(
            "HTTP/1.1 200 OK\r\n\
Content-Type: {mime}\r\n\
Content-Length: {}\r\n\
Cross-Origin-Opener-Policy: same-origin\r\n\
Cross-Origin-Embedder-Policy: require-corp\r\n\
Cross-Origin-Resource-Policy: cross-origin\r\n\
Cache-Control: no-cache\r\n\
Connection: close\r\n\r\n",
            bytes.len()
        );
        let _ = stream.write_all(header.as_bytes()).await;
        let _ = stream.write_all(&bytes).await;
    } else {
        let body = b"404 Not Found";
        let header = format!(
            "HTTP/1.1 404 Not Found\r\n\
Content-Type: text/plain; charset=utf-8\r\n\
Content-Length: {}\r\n\
Cross-Origin-Opener-Policy: same-origin\r\n\
Cross-Origin-Embedder-Policy: require-corp\r\n\
Connection: close\r\n\r\n",
            body.len()
        );
        let _ = stream.write_all(header.as_bytes()).await;
        let _ = stream.write_all(body).await;
    }
}

/// Starts a lightweight localhost HTTP server with COOP/COEP headers for an offline
/// WebAssembly ArtCraft app and returns its URL (`http://127.0.0.1:<port>/index.html`).
#[tauri::command]
pub async fn launch_offline_webapp(app_id: String) -> Result<String, String> {
    let app_dir = get_hub_home().join("WebApps").join(&app_id);
    let root = find_web_root(&app_dir).ok_or_else(|| {
        format!(
            "Offline WASM-pakken for «{}» er ikke installert ennå.",
            app_id
        )
    })?;

    let ports = SERVER_PORTS.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(guard) = ports.lock() {
        if let Some(port) = guard.get(&app_id) {
            return Ok(format!("http://127.0.0.1:{}/index.html", port));
        }
    }

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Kunne ikke starte lokal WASM-server: {}", e))?;
    let port = listener
        .local_addr()
        .map_err(|e| e.to_string())?
        .port();

    if let Ok(mut guard) = ports.lock() {
        guard.insert(app_id, port);
    }

    tokio::spawn(async move {
        loop {
            match listener.accept().await {
                Ok((stream, _)) => {
                    let root_clone = root.clone();
                    tokio::spawn(async move {
                        handle_client(stream, root_clone).await;
                    });
                }
                Err(_) => break,
            }
        }
    });

    Ok(format!("http://127.0.0.1:{}/index.html", port))
}
