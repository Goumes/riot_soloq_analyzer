import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeBackupSegment,
  MAX_BACKUP_SEGMENT_BYTES,
  MAX_BACKUP_SEGMENT_MATCHES,
  parseBackupManifest,
  readBackupFrames,
  SEGMENTED_BACKUP_VERSION,
  verifyBackupSegment,
  type BackupManifest,
  type BackupSection,
} from "../lib/server/segmented-backup.ts";

const account = { platform: "euw1", puuid: "player-fixture" };
const utf8 = new TextEncoder();
const json = (value: unknown) => utf8.encode(JSON.stringify(value));

async function backup(
  segments: [BackupSection, unknown[]][] = [
    ["profile", [{ riot_id: "Sintético#EUW" }]],
    ["matches", [{ id: "EUW1_1" }]],
  ],
) {
  const packets = await Promise.all(
    segments.map(([section, records]) =>
      encodeBackupSegment(section, account, records),
    ),
  );
  const manifest: BackupManifest = {
    schema_version: SEGMENTED_BACKUP_VERSION,
    export_kind: "segmented_profile",
    account,
    segments: packets.map((packet) => packet.descriptor),
  };
  return {
    manifest,
    frames: [json(manifest), ...packets.map(({ bytes }) => bytes)],
  };
}

function stream(frames: Uint8Array[]) {
  const chunks = frames.flatMap((bytes) => [
    bytes.subarray(0, 3),
    bytes.subarray(3),
    utf8.encode("\n"),
  ]);
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks.shift();
      if (next) controller.enqueue(next);
      else controller.close();
    },
  });
}

async function read(frames: Uint8Array[]) {
  let manifest: BackupManifest | undefined;
  const segments = [];
  for await (const bytes of readBackupFrames(stream(frames))) {
    if (!manifest) manifest = parseBackupManifest(bytes);
    else
      segments.push(
        await verifyBackupSegment(manifest, segments.length, bytes),
      );
  }
  return segments;
}

test("a segmented backup preserves the order and bytes, including when retried", async () => {
  const { frames } = await backup();
  const expected = [
    { section: "profile", records: [{ riot_id: "Sintético#EUW" }] },
    { section: "matches", records: [{ id: "EUW1_1" }] },
  ];
  assert.deepEqual(await read(frames), expected);
  assert.deepEqual(await read(frames), expected);
});

test("a missing, additional, reordered or modified segment fails verification", async () => {
  const { frames } = await backup();
  const [manifest, profile, matches] = frames;
  const corrupted = matches.slice();
  corrupted[corrupted.length - 4] ^= 1;
  await assert.rejects(() => read([manifest, profile]), /incompleta/);
  await assert.rejects(() => read([...frames, matches]), /tamaño declarado/);
  await assert.rejects(
    () => read([manifest, matches, profile]),
    /fuera del manifiesto/,
  );
  await assert.rejects(() => read([manifest, profile, corrupted]), /huella/);
});

test("an intact segment cannot change players or exceed the record budget", async () => {
  const { frames, manifest } = await backup();
  const [_, profile] = frames;
  const foreign = await encodeBackupSegment(
    "matches",
    {
      ...account,
      puuid: "other-player",
    },
    [{}],
  );
  const foreignManifest = {
    ...manifest,
    segments: [manifest.segments[0], foreign.descriptor],
  };
  await assert.rejects(
    () => read([json(foreignManifest), profile, foreign.bytes]),
    /otro perfil/,
  );

  const many = await backup([
    ["profile", [{}]],
    [
      "matches",
      Array.from({ length: MAX_BACKUP_SEGMENT_MATCHES + 1 }, () => ({})),
    ],
  ]);
  await assert.rejects(() => read(many.frames), /número de registros/);
  await assert.rejects(
    () =>
      encodeBackupSegment("profile", account, [
        "é".repeat(MAX_BACKUP_SEGMENT_BYTES / 2),
      ]),
    /4 MiB/,
  );
});

test("the manifest checks version, section order and total bytes before reading segments", async () => {
  const { manifest } = await backup();
  assert.throws(
    () => parseBackupManifest(json({ ...manifest, schema_version: 3 })),
    /manifiesto/,
  );
  assert.throws(
    () =>
      parseBackupManifest(
        json({ ...manifest, segments: manifest.segments.toReversed() }),
      ),
    /primer segmento/,
  );
  assert.throws(
    () =>
      parseBackupManifest(
        json({
          ...manifest,
          segments: [
            manifest.segments[0],
            ...Array.from({ length: 64 }, () => ({
              ...manifest.segments[1],
              bytes: MAX_BACKUP_SEGMENT_BYTES,
            })),
          ],
        }),
      ),
    /límite total/,
  );
});
