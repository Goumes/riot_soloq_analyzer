const { app, BrowserWindow } = require("electron");

const origin = "http://127.0.0.1:5176";
const [width, height] = process.argv.slice(2).map(Number);

if (![width, height].every((value) => Number.isInteger(value) && value > 0)) {
  throw new Error("Expected the synthetic rank viewport width and height");
}

function allowed(url) {
  const parsed = new URL(url);
  return parsed.origin === origin && !parsed.pathname.startsWith("/api/");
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
    await window.loadURL(origin);
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });

app.on("window-all-closed", () => app.quit());
