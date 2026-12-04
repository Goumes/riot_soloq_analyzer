import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const requireWeb = createRequire(
  new URL("../../web/package.json", import.meta.url),
);
const { Miniflare } = requireWeb("miniflare");
const directory = await mkdtemp(join(tmpdir(), "soloq-worker-kernel-"));
const binary = join(directory, "kernel.wasm");
let worker;

try {
  execFileSync(
    "rustc",
    [
      "--edition",
      "2021",
      "-O",
      "--crate-type=cdylib",
      "--target=wasm32-unknown-unknown",
      fileURLToPath(new URL("wasm.rs", import.meta.url)),
      "-o",
      binary,
    ],
    { stdio: "inherit" },
  );
  worker = new Miniflare({
    host: "127.0.0.1",
    port: 0,
    compatibilityDate: "2026-05-15",
    modulesRoot: directory,
    modules: [
      {
        type: "ESModule",
        path: join(directory, "worker.mjs"),
        contents: `
          import kernel from "./kernel.wasm";
          const api = new WebAssembly.Instance(kernel).exports;
          export default {
            async fetch(request) {
              const rows = new Float64Array(await request.arrayBuffer());
              if (!rows.length || rows.length % 2 !== 0)
                return new Response("Invalid fixture", { status: 400 });
              const input = api.allocate(rows.length);
              const output = api.allocate(5);
              try {
                new Float64Array(api.memory.buffer, input, rows.length).set(rows);
                api.summarize(input, rows.length / 2, output);
                return Response.json(Array.from(new Float64Array(api.memory.buffer, output, 5)));
              } finally {
                api.release(output, 5);
                api.release(input, rows.length);
              }
            }
          };
        `,
      },
      { type: "CompiledWasm", path: binary },
    ],
  });
  const run = async (rows) => {
    const response = await worker.dispatchFetch("http://127.0.0.1/kernel", {
      method: "POST",
      body: new Float64Array(rows).buffer,
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual(
    await run([-15, -9, 0, 0, 15, 9, -16, -100, 16, 100, NaN, 5]),
    [3, 0, 0, -4.5, 4.5],
  );
  assert.deepEqual(await run([16, 20, NaN, 5]), [0, null, null, null, null]);
  console.log(
    "El Worker local ejecutó el módulo Rust y reprodujo ambos resultados.",
  );
} finally {
  try {
    await worker?.dispose();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
