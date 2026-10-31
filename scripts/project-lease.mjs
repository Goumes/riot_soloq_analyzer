import {
  existsSync,
  mkdirSync,
  openSync,
  writeFileSync,
  closeSync,
  readFileSync,
  statSync,
  unlinkSync,
  utimesSync,
} from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export function projectLease(
  root,
  { inherited = process.env.SOLOQ_LAUNCH_ID } = {},
) {
  const directory = join(root, ".runtime");
  mkdirSync(directory, { recursive: true });
  const path = join(directory, "application.lock");
  const read = () => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return null;
    }
  };
  if (existsSync(path)) {
    const owner = read();
    if (inherited && owner?.id === inherited)
      return { id: inherited, release() {} };
    let active = Date.now() - statSync(path).mtimeMs < 20000;
    if (owner?.host === hostname() && owner?.platform === process.platform) {
      try {
        process.kill(owner.pid, 0);
        active = true;
      } catch (error) {
        if (error.code === "ESRCH") active = false;
      }
    }
    if (active)
      throw new Error(
        "SoloQ Lab ya está abierto en este proyecto. Cierra su ventana o detén la instancia del contenedor antes de iniciarlo en Windows.",
      );
    unlinkSync(path);
  }
  const id = randomUUID();
  const handle = openSync(path, "wx", 0o600);
  try {
    writeFileSync(
      handle,
      JSON.stringify({
        id,
        pid: process.pid,
        host: hostname(),
        platform: process.platform,
      }),
    );
  } finally {
    closeSync(handle);
  }
  const timer = setInterval(() => {
    if (read()?.id === id) {
      const now = new Date();
      utimesSync(path, now, now);
    }
  }, 5000);
  timer.unref();
  return {
    id,
    release() {
      clearInterval(timer);
      if (read()?.id === id) unlinkSync(path);
    },
  };
}
