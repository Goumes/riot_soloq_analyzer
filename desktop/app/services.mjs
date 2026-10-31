import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}
export class InstalledServices {
  constructor({
    resources,
    data,
    node,
    version,
    native,
    onFailure = () => {},
  }) {
    Object.assign(this, { resources, data, node, version, native, onFailure });
    this.children = new Set();
    this.stopping = false;
    this.output = "";
  }
  diagnostics(output = this.output) {
    try {
      for (const line of readFileSync(
        join(this.data, "web/.dev.vars"),
        "utf8",
      ).split("\n")) {
        const match = /^(?:RIOT_API_KEY|SOLOQ_COACH_BRIDGE_TOKEN)=(.*)$/.exec(
          line,
        );
        if (match) {
          let value = match[1].trim();
          try {
            value = JSON.parse(value);
          } catch {
            /* unquoted dotenv value */
          }
          if (value) output = output.replaceAll(value, "[privado]");
        }
      }
    } catch {
      /* configuration may not exist yet */
    }
    return output
      .replace(/\bRGAPI-[A-Za-z0-9-]{20,120}\b/g, "[privado]")
      .slice(-3000);
  }
  phase(value) {
    mkdirSync(join(this.data, ".runtime"), { recursive: true });
    writeFileSync(
      join(this.data, ".runtime/startup-status.json"),
      JSON.stringify({ phase: value }),
    );
  }
  async nativeCommand(operation, args = [], input) {
    const child = spawn(
      this.native,
      [operation, "--data-dir", this.data, ...args],
      {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    this.children.add(child);
    let output = "";
    let result = "";
    child.stdout.on("data", (chunk) => {
      result = (result + chunk).slice(-4096);
    });
    child.stderr.on("data", (chunk) => {
      output = (output + chunk).slice(-2000);
    });
    const timeout = setTimeout(() => child.kill(), 120_000);
    try {
      await new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code) =>
          code === 0
            ? resolve()
            : reject(
                new Error(
                  this.diagnostics(output) ||
                    "No se pudo completar la operación local.",
                ),
              ),
        );
        child.stdin.end(input ? JSON.stringify(input) : undefined);
      });
      return result;
    } finally {
      clearTimeout(timeout);
      this.children.delete(child);
    }
  }
  spawn(command, args, env, cwd, persistent = true) {
    const child = spawn(command, args, {
      cwd,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const capture = (chunk) => {
      this.output = (this.output + chunk).slice(-8000);
    };
    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    this.children.add(child);
    child.once("error", () => {
      if (persistent && !this.stopping && !this.starting) this.onFailure();
    });
    child.once("exit", () => {
      this.children.delete(child);
      if (persistent && !this.stopping && !this.starting) this.onFailure();
    });
    return child;
  }
  async ready(url, child) {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (this.stopping || child.exitCode !== null || child.signalCode !== null)
        throw new Error(
          "Un servicio terminó durante el arranque de SoloQ Lab.\n" +
            this.diagnostics(),
        );
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        /* wait for the private local runtime */
      }
      await delay(500);
    }
    throw new Error(
      "SoloQ Lab no ha podido completar el arranque.\n" + this.diagnostics(),
    );
  }
  async start() {
    this.stopping = false;
    this.starting = true;
    this.phase("preparing");
    this.port = await freePort();
    let bridgePort = await freePort();
    while (bridgePort === this.port) bridgePort = await freePort();
    this.url = `http://127.0.0.1:${this.port}`;
    await this.nativeCommand("prepare", [
      "--version",
      this.version,
      "--app-port",
      String(this.port),
      "--bridge-port",
      String(bridgePort),
    ]);
    const web = join(this.resources, "web");
    const installed = join(this.data, "web");
    mkdirSync(installed, { recursive: true });
    const source = JSON.parse(
      readFileSync(join(web, "dist/server/wrangler.json"), "utf8"),
    );
    const config = {
      name: "soloq-lab",
      main: join(web, "dist/server/index.js"),
      compatibility_date: source.compatibility_date,
      compatibility_flags: source.compatibility_flags,
      rules: source.rules,
      no_bundle: true,
      assets: { directory: join(web, "dist/client") },
      d1_databases: source.d1_databases.map((db) => ({
        ...db,
        migrations_dir: join(web, "drizzle"),
      })),
      r2_buckets: source.r2_buckets,
    };
    const configPath = join(installed, "wrangler.json");
    writeFileSync(configPath, JSON.stringify(config));
    const env = {
      ...process.env,
      SOLOQ_DATA_DIR: this.data,
      SOLOQ_WRANGLER_CONFIG: configPath,
      CI: "true",
      NO_COLOR: "1",
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_WRITE_LOGS: "false",
    };
    delete env.NODE_OPTIONS;
    this.phase("migrating");
    const migrate = this.spawn(
      this.node,
      [join(web, "scripts/migrate.mjs")],
      env,
      installed,
      false,
    );
    // A migration is an owned one-shot task, not a persistent service.
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        migrate.kill();
        reject(new Error("No se pudo actualizar la base de datos."));
      }, 120_000);
      migrate.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      migrate.once("exit", (code) => {
        clearTimeout(timer);
        this.children.delete(migrate);
        code === 0
          ? resolve()
          : reject(
              new Error(
                "No se pudo actualizar la base de datos. Tus datos y su copia se conservan.\n" +
                  this.diagnostics(),
              ),
            );
      });
    });
    this.phase("starting-coach");
    const coach = this.spawn(
      this.native,
      [
        "serve",
        "--data-dir",
        this.data,
        "--codex",
        join(this.resources, "native/codex/codex.exe"),
      ],
      { ...process.env },
      this.data,
    );
    await this.ready(`http://127.0.0.1:${bridgePort}/health`, coach);
    this.phase("starting-web");
    const app = this.spawn(
      this.node,
      [join(web, "scripts/start-server.mjs"), "--port", String(this.port)],
      env,
      installed,
    );
    await this.ready(this.url + "/api/bootstrap", app);
    this.starting = false;
    this.phase("ready");
    return this.url;
  }
  async stop() {
    this.stopping = true;
    await Promise.all(
      [...this.children].map(
        (child) =>
          new Promise((resolve) => {
            if (
              !child.pid ||
              child.exitCode !== null ||
              child.signalCode !== null
            )
              return resolve();
            child.once("exit", resolve);
            if (process.platform === "win32") {
              const killer = spawn(
                "taskkill.exe",
                ["/PID", String(child.pid), "/T", "/F"],
                { windowsHide: true, stdio: "ignore" },
              );
              killer.once("error", () => {
                child.kill();
              });
            } else child.kill("SIGTERM");
          }),
      ),
    );
    this.children.clear();
  }
}
