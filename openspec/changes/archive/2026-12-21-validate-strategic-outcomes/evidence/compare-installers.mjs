// node compare-installers.mjs <run> <inventory-normal> <inventory-interrupt>
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [run, normal, interrupt] = process.argv.slice(2);
assert.match(run, /^[1-9]\d*$/);
const candidate = "0e5aed0a76dd7a92d541ce87d2e17764ac684b5e";

function inventory(directory) {
  const manifest = JSON.parse(
    readFileSync(join(directory, "manifest.json"), "utf8"),
  );
  assert.equal(manifest.commit, candidate);
  assert.equal(manifest.version, "2.0.0-rc.7");
  assert.equal(manifest.destination, "synthetic");
  assert.equal(manifest.run, run);
  assert.match(manifest.sha256, /^[a-f0-9]{64}$/);
  const bytes = readFileSync(join(directory, "inventory.txt"));
  const files = new Map();
  for (const line of bytes.toString("utf8").trimEnd().split(/\r?\n/)) {
    const [, hash, length, path] =
      /^([A-F0-9]{64}) (\d+) (.+)$/.exec(line) ?? [];
    assert.ok(path && !files.has(path), line);
    files.set(path, { hash, bytes: Number(length) });
  }
  for (const path of [
    "soloq-lab-desktop.exe",
    "runtime/node.exe",
    "runtime/web/dist/client/index.html",
  ]) {
    assert.ok(files.has(path), path);
  }
  return {
    files,
    summary: {
      installer: manifest.sha256,
      inventory: createHash("sha256").update(bytes).digest("hex"),
      count: files.size,
      bytes: [...files.values()].reduce((sum, item) => sum + item.bytes, 0),
    },
  };
}

const a = inventory(normal);
const b = inventory(interrupt);
const paths = new Set([...a.files.keys(), ...b.files.keys()]);
const differences = [];
let bytecode = 0;
let equal = 0;
for (const path of [...paths].sort()) {
  const left = a.files.get(path);
  const right = b.files.get(path);
  if (left?.hash === right?.hash) {
    assert.equal(left.bytes, right.bytes);
    equal++;
  } else if (left && right && path.endsWith(".pyc")) {
    bytecode++;
  } else {
    differences.push({ path, normal: left ?? null, interrupt: right ?? null });
  }
}
console.log(
  JSON.stringify(
    {
      candidate,
      run,
      normal: a.summary,
      interrupt: b.summary,
      equal,
      bytecode,
      differences,
    },
    null,
    2,
  ),
);
