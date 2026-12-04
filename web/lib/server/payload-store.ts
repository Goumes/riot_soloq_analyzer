import { HttpError } from "./http.ts";

type Payload = { text(): Promise<string> };
export interface PayloadStore {
  get(key: string): Promise<Payload | null>;
  put(key: string, value: string): Promise<unknown>;
  preparePut?(key: string, value: string): D1PreparedStatement[];
  getMany?(keys: string[]): Promise<(Payload | null)[]>;
}

export async function payloadWrites(
  store: PayloadStore,
  key: string,
  value: string,
) {
  if (store.preparePut) return store.preparePut(key, value);
  await store.put(key, value);
  return [];
}

export async function getPayloads(store: PayloadStore, keys: string[]) {
  if (store.getMany) return store.getMany(keys);
  return Promise.all(keys.map((key) => store.get(key)));
}

const chunkBytes = 512 * 1024;
export function payloadPartCount(byteLength: number) {
  return Math.ceil(byteLength / chunkBytes);
}
type Part = { bytes: ArrayBuffer | number[] };

function restore(parts: Part[]): Payload | null {
  if (!parts.length) return null;
  return {
    async text() {
      const utf8 = new TextDecoder("utf-8", { fatal: true });
      return (
        parts
          .map(({ bytes }) =>
            utf8.decode(Array.isArray(bytes) ? new Uint8Array(bytes) : bytes, {
              stream: true,
            }),
          )
          .join("") + utf8.decode()
      );
    },
  };
}

/** Stores private JSON alongside its SQL references, within D1's per-row limit. */
export class D1PayloadStore implements PayloadStore {
  constructor(private db: D1Database) {}

  private query(key: string) {
    return this.db
      .prepare("SELECT bytes FROM payload_parts WHERE key=? ORDER BY part")
      .bind(key);
  }
  async get(key: string) {
    return restore((await this.query(key).all<Part>()).results);
  }
  async getMany(keys: string[]) {
    if (!keys.length) return [];
    return (await this.db.batch<Part>(keys.map((key) => this.query(key)))).map(
      ({ results }) => restore(results),
    );
  }
  preparePut(key: string, value: string) {
    const encoded = new TextEncoder().encode(value);
    if (encoded.byteLength > 30 * 1024 * 1024)
      throw new HttpError(
        413,
        "El documento supera el tamaño de almacenamiento.",
      );
    const rows = [];
    for (let from = 0; from < encoded.byteLength; from += chunkBytes) {
      rows.push(
        this.db
          .prepare(
            "INSERT INTO payload_parts(key,part,bytes) VALUES(?,?,?) ON CONFLICT(key,part) DO NOTHING",
          )
          .bind(
            key,
            from / chunkBytes,
            encoded.slice(from, from + chunkBytes).buffer,
          ),
      );
    }
    return rows;
  }
  async put(key: string, value: string) {
    await this.db.batch(this.preparePut(key, value));
  }
}
