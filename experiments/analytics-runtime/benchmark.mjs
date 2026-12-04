import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync, statSync } from "node:fs";
import { cpus, endianness } from "node:os";
import { performance } from "node:perf_hooks";
import {
  cohortStats,
  eligibleMatches,
  quantile,
} from "../../web/lib/domain/analytics.ts";
import {
  hasReliableTimeline,
  metricValue,
  trainingMetric,
} from "../../web/lib/domain/training-metrics.ts";

const [nativePath, wasmPath] = process.argv.slice(2);
assert.ok(nativePath && wasmPath, "Uso: benchmark.mjs <binario> <módulo.wasm>");
assert.equal(endianness(), "LE");
const wasmBytes = readFileSync(wasmPath);
const compilationStarted = performance.now();
const wasmModule = await WebAssembly.compile(wasmBytes);
const wasmCompilationMs = performance.now() - compilationStarted;
const metric = trainingMetric("gold_delta_at_10");
const fields = ["n", "mean", "median", "p25", "p75"];
const warmups = 10;
const repetitions = 21;

function fixture(index, gold, offset, checkpoint = {}) {
  return {
    match_id: `TEST_${index}`,
    queue_id: 420,
    game_start_timestamp: 1_767_225_600_000 + index * 3_600_000,
    champion: "Ashe",
    role: "BOTTOM",
    patch: "16.1",
    side: "blue",
    win: index % 2 === 0,
    game_duration_seconds: 1_500,
    game_duration_minutes: 25,
    kills: 0,
    deaths: 0,
    assists: 0,
    cs: null,
    cs_per_min: null,
    damage_per_min: null,
    gold: null,
    turret_damage: null,
    kill_participation_percent: null,
    team_id: 100,
    participant_id: 1,
    items: [],
    data_quality: { eligible_for_coaching: true, exclusion_reasons: [] },
    timeline_available: true,
    timeline_valid_for_events: true,
    metrics: { [metric.id]: null },
    checkpoint_deltas: {
      10: {
        gold,
        offset_seconds: offset,
        cs: null,
        xp: null,
        status: "available",
      },
    },
    ...checkpoint,
  };
}

const representativeCases = [
  ["cero observado en −15 s", 0, -15, {}, 0],
  ["delta negativo en +15 s", -200, 15, {}, -200],
  ["delta en −16 s", 400, -16, {}, null],
  ["delta en +16 s", 400, 16, {}, null],
  ["valor ausente", null, 0, {}, null],
  ["offset ausente", 450, null, {}, null],
  ["checkpoint ausente", 450, 0, { checkpoint_deltas: {} }, null],
  ["cronología no disponible", 450, 0, { timeline_available: false }, null],
  ["cronología no fiable", 450, 0, { timeline_valid_for_events: false }, null],
  [
    "cronología histórica reconciliada",
    140,
    0,
    {
      timeline_valid_for_events: undefined,
      metrics: { [metric.id]: null, deaths_after_14: 0 },
    },
    140,
  ],
  [
    "cronología histórica sin evidencia",
    450,
    0,
    { timeline_valid_for_events: undefined },
    null,
  ],
  ["cola ajena", 450, 0, { queue_id: 430 }, null],
  ["fecha no válida", 450, 0, { game_start_timestamp: -1 }, null],
  [
    "partida no elegible",
    450,
    0,
    {
      data_quality: {
        eligible_for_coaching: false,
        exclusion_reasons: ["remake_candidate"],
      },
    },
    null,
  ],
];

function history(size) {
  return Array.from({ length: size }, (_, index) => {
    const variation = ((index * 7_919) % 4_001) - 2_000;
    if (index % 4 !== 0) return fixture(index, variation, (index % 31) - 15);
    const [, gold, offset, checkpoint] =
      representativeCases[(index / 4) % representativeCases.length];
    return fixture(index, gold, offset, checkpoint);
  });
}

const empty = [0, null, null, null, null];
function reference(matches) {
  const output = cohortStats(matches).metrics[metric.id];
  return output ? fields.map((field) => output[field]) : empty;
}

function singleMetricTs(matches) {
  const values = [];
  for (const match of eligibleMatches(matches)) {
    const gold = metricValue(match, metric);
    if (gold !== null) values.push(gold);
  }
  if (!values.length) return empty;
  values.sort((a, b) => a - b);
  return [
    values.length,
    values.reduce((a, b) => a + b, 0) / values.length,
    quantile(values, 0.5),
    quantile(values, 0.25),
    quantile(values, 0.75),
  ];
}

function project(matches) {
  const eligible = eligibleMatches(matches);
  const values = new Float64Array(eligible.length * 2);
  for (let index = 0; index < eligible.length; index++) {
    const match = eligible[index];
    const sample = hasReliableTimeline(match)
      ? match.checkpoint_deltas?.[10]
      : undefined;
    const offset = sample?.offset_seconds;
    const gold = sample?.gold;
    values[index * 2] = typeof offset === "number" ? offset : NaN;
    values[index * 2 + 1] = typeof gold === "number" ? gold : NaN;
  }
  return values;
}

function decode(values) {
  return Array.from(values, (value) => (Number.isNaN(value) ? null : value));
}

async function openWasm(rowCount) {
  const started = performance.now();
  const { allocate, release, memory, summarize } = (
    await WebAssembly.instantiate(wasmModule)
  ).exports;
  const cells = rowCount * 2;
  const input = allocate(cells);
  const output = allocate(fields.length);
  return {
    setupMs: performance.now() - started,
    copy(rows) {
      assert.equal(rows.length, cells);
      new Float64Array(memory.buffer, input, cells).set(rows);
    },
    run() {
      summarize(input, rowCount, output);
      return decode(new Float64Array(memory.buffer, output, fields.length));
    },
    memoryBytes() {
      return memory.buffer.byteLength;
    },
    close() {
      release(input, cells);
      release(output, fields.length);
    },
  };
}

async function openNative(rowCount) {
  const started = performance.now();
  const child = spawn(nativePath, [String(rowCount)], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  const chunks = child.stdout[Symbol.asyncIterator]();
  let pending = Buffer.alloc(0);
  async function read(length) {
    while (pending.length < length) {
      const { value, done } = await chunks.next();
      assert.ok(
        !done,
        "La salida nativa se cerró antes de completar la respuesta",
      );
      pending = pending.length ? Buffer.concat([pending, value]) : value;
    }
    const packet = pending.subarray(0, length);
    pending = pending.subarray(length);
    return packet;
  }
  assert.equal((await read(1))[0], 0);
  return {
    setupMs: performance.now() - started,
    async run(rows) {
      assert.equal(rows.length, rowCount * 2);
      child.stdin.write(
        Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength),
      );
      const result = await read(48);
      const values = fields.map((_, index) => result.readDoubleLE(index * 8));
      return {
        values: decode(values),
        kernelMs: Number(result.readBigUInt64LE(40)) / 1e6,
      };
    },
    peakRssKiB() {
      if (process.platform !== "linux") return null;
      const status = readFileSync(`/proc/${child.pid}/status`, "utf8");
      return Number(/^VmHWM:\s+(\d+) kB$/m.exec(status)?.[1]) || null;
    },
    async close() {
      child.stdin.end();
      assert.deepEqual(await closed, [0, null]);
    },
  };
}

async function verifyContract() {
  const wasm = await openWasm(1);
  const native = await openNative(1);
  const results = [];
  try {
    for (const [
      name,
      gold,
      offset,
      checkpoint,
      expectedGold,
    ] of representativeCases) {
      const matches = [fixture(1, gold, offset, checkpoint)];
      const expected =
        expectedGold === null ? empty : [1, ...Array(4).fill(expectedGold)];
      assert.deepEqual(reference(matches), expected, name);
      assert.deepEqual(singleMetricTs(matches), expected, name);
      const rows = project(matches);
      if (rows.length === 0) {
        results.push({ name, expected, excludedBySharedProjection: true });
        continue;
      }
      wasm.copy(rows);
      assert.deepEqual(wasm.run(), expected, name);
      assert.deepEqual((await native.run(rows)).values, expected, name);
      results.push({ name, expected });
    }
  } finally {
    wasm.close();
    await native.close();
  }
  return results;
}

function percentiles(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (p) => sorted[Math.ceil(sorted.length * p) - 1];
  return {
    median: Number(at(0.5).toFixed(6)),
    p95: Number(at(0.95).toFixed(6)),
  };
}

async function measure(operations, expected) {
  const stages = Object.entries(operations).map(([name, operation]) => ({
    name,
    operation,
    durations: [],
    kernelDurations: [],
    boundaryDurations: [],
    heapDeltas: [],
  }));
  for (let index = 0; index < warmups + repetitions; index++) {
    for (let position = 0; position < stages.length; position++) {
      const stage = stages[(index + position) % stages.length];
      const heapBefore = process.memoryUsage().heapUsed;
      const start = performance.now();
      const pending = stage.operation();
      const result = pending instanceof Promise ? await pending : pending;
      const duration = performance.now() - start;
      const heapDelta = process.memoryUsage().heapUsed - heapBefore;
      assert.deepEqual(result.values, expected, stage.name);
      if (index < warmups) continue;
      stage.durations.push(duration);
      stage.heapDeltas.push(heapDelta);
      if (result.kernelMs !== undefined) {
        stage.kernelDurations.push(result.kernelMs);
        stage.boundaryDurations.push(duration - result.kernelMs);
      }
    }
  }
  return Object.fromEntries(
    stages.map((stage) => [
      stage.name,
      {
        elapsedMs: percentiles(stage.durations),
        ...(stage.kernelDurations.length
          ? {
              kernelMs: percentiles(stage.kernelDurations),
              outsideKernelMs: percentiles(stage.boundaryDurations),
            }
          : {}),
        v8HeapDeltaBytes: percentiles(stage.heapDeltas),
      },
    ]),
  );
}

async function runCase(size) {
  const matches = history(size);
  const expected = reference(matches);
  const rows = project(matches);
  const rowCount = rows.length / 2;
  const wasm = await openWasm(rowCount);
  const native = await openNative(rowCount);
  try {
    wasm.copy(rows);
    const timings = await measure(
      {
        tsCohort: () => ({ values: reference(matches) }),
        tsSingleMetric: () => ({ values: singleMetricTs(matches) }),
        wasmEndToEnd: () => {
          wasm.copy(project(matches));
          return { values: wasm.run() };
        },
        wasmPreloaded: () => ({ values: wasm.run() }),
        nativeEndToEnd: () => native.run(project(matches)),
        nativePreprojected: () => native.run(rows),
      },
      expected,
    );

    return {
      size,
      rowCount,
      result: Object.fromEntries(
        fields.map((field, index) => [field, expected[index]]),
      ),
      sha256: createHash("sha256")
        .update(JSON.stringify(expected))
        .digest("hex"),
      ...timings,
      nativeStandaloneSetupMs: native.setupMs,
      nativePeakRssKiB: native.peakRssKiB(),
      nativeRequestBytes: rows.byteLength,
      nativeResponseBytes: 48,
      wasmInstanceSetupMs: wasm.setupMs,
      wasmLinearMemoryBytes: wasm.memoryBytes(),
    };
  } finally {
    wasm.close();
    await native.close();
  }
}

const contractChecks = await verifyContract();
const cases = [];
for (const size of [100, 1_000, 10_000, 100_000]) {
  cases.push(await runCase(size));
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpu: cpus()[0]?.model,
      warmups,
      repetitions,
      wasmCompilationMs,
      wasmModuleBytes: wasmBytes.byteLength,
      nativeExecutableBytes: statSync(nativePath).size,
      contractChecks,
      cases,
    },
    null,
    2,
  ),
);
