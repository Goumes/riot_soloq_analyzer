const { app, BrowserWindow } = require("electron");

const dashboard = process.env.SOLOQ_DASHBOARD_BENCHMARK_URL || undefined;
const entry = new URL(dashboard ?? "http://127.0.0.1:5176/");
if (
  entry.protocol !== "http:" ||
  entry.hostname !== "127.0.0.1" ||
  !entry.port ||
  entry.pathname !== (dashboard ? "/api/health" : "/") ||
  entry.username ||
  entry.password ||
  entry.search ||
  entry.hash
) {
  throw new Error("Expected a disposable loopback URL");
}
const width = Number(process.env.SOLOQ_RANK_ELECTRON_WIDTH);
const height = Number(process.env.SOLOQ_RANK_ELECTRON_HEIGHT);
const profile = process.env.SOLOQ_RANK_ELECTRON_PROFILE;

if (
  !profile ||
  ![width, height].every((value) => Number.isInteger(value) && value > 0)
) {
  throw new Error(
    "Expected the synthetic rank viewport and disposable profile",
  );
}
app.setPath("userData", profile);

function allowed(url) {
  const parsed = new URL(url);
  return (
    parsed.origin === entry.origin &&
    (dashboard || !parsed.pathname.startsWith("/api/"))
  );
}

app
  .whenReady()
  .then(async () => {
    const window = new BrowserWindow({
      width,
      height,
      useContentSize: true,
      frame: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        partition: "rank-benchmark",
      },
    });
    const contents = window.webContents;
    contents.session.setPermissionRequestHandler(
      (_contents, _permission, respond) => respond(false),
    );
    contents.session.webRequest.onBeforeRequest(({ url }, respond) =>
      respond({ cancel: !allowed(url) }),
    );
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (event, url) => {
      if (!allowed(url)) event.preventDefault();
    });
    await window.loadURL(entry.href);
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });

app.on("window-all-closed", () => app.quit());
