// Candidate only. A single user action owns this short-lived HTTPS session.
import { execFile } from "node:child_process";
import { Agent, request } from "node:https";
import { join } from "node:path";
import { promisify } from "node:util";
import { guardReplayRequest } from "./replay.mjs";
import { riotRoot } from "./replay-windows.mjs";
import {
  installation,
  readLocalFile,
  checkWindows,
} from "./replay-settings.mjs";

export class ClientError extends Error {}

function check(value) {
  if (!value) throw new Error("client");
}

export function clientSession(bytes) {
  const match =
    /^LeagueClient:([1-9]\d{0,9}):([1-9]\d{0,4}):([\x21-\x39\x3b-\x7e]{8,256}):https(?:\r?\n)?$/.exec(
      bytes.toString("latin1"),
    );
  check(
    match &&
      Number(match[1]) <= 4294967295 &&
      Number(match[2]) >= 1024 &&
      Number(match[2]) <= 65535,
  );
  return {
    pid: match[1],
    port: Number(match[2]),
    auth: "Basic " + Buffer.from("riot:" + match[3]).toString("base64"),
  };
}

async function verifyPeer(pid, port, localPort, signal) {
  const shell = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const { stdout } = await promisify(execFile)(
    shell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$client = Get-Process -Id ([int]$env:SOLOQ_CLIENT_PID)
if ($client.ProcessName -ne 'LeagueClient') { exit 1 }
$started = $client.StartTime
$peer = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort ([int]$env:SOLOQ_CLIENT_PORT) -RemoteAddress '127.0.0.1' -RemotePort ([int]$env:SOLOQ_CLIENT_PEER) -State Established)
$client.Refresh()
if ($peer.Count -ne 1 -or $peer[0].OwningProcess -ne $client.Id -or $client.HasExited -ne $false -or $started -isnot [datetime] -or $client.StartTime -ne $started) { exit 1 }
[Console]::Write($started.ToFileTimeUtc())
`,
    ],
    {
      signal,
      timeout: 8000,
      windowsHide: true,
      maxBuffer: 1024,
      env: {
        ...process.env,
        SOLOQ_CLIENT_PID: pid,
        SOLOQ_CLIENT_PORT: String(port),
        SOLOQ_CLIENT_PEER: String(localPort),
      },
    },
  );
  check(/^\d+$/.test(stdout));
  return stdout;
}

// No URL, port, method or JSON from the WebView. Only these operations exist.
function operation(name, id, fields) {
  // The standalone mode comparison has no match and can only read status.
  if (id === null) check(name === "config" || name === "phase");
  else check(/^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id)));
  switch (name) {
    case "region":
      return ["/riotclient/region-locale"];
    case "account":
      return ["/lol-summoner/v1/current-summoner"];
    case "phase":
      return ["/lol-gameflow/v1/gameflow-phase"];
    case "config":
      return ["/lol-replays/v1/configuration"];
    case "metadata":
      return ["/lol-replays/v1/metadata/" + id];
    case "create":
      return ["/lol-replays/v2/metadata/" + id + "/create", fields];
    case "download":
    case "watch":
      return [
        "/lol-replays/v1/rofls/" + id + "/" + name,
        { componentType: "match-history" },
      ];
    default:
      throw new Error();
  }
}

export function clientTransport(
  session,
  id,
  ca,
  verify = verifyPeer,
  send = request,
  expectedStart,
) {
  const agent = new Agent({
    keepAlive: true,
    maxSockets: 1,
    maxCachedSessions: 0,
  });
  const verified = new WeakSet();
  let instance = expectedStart;
  let watchSentAt;
  return {
    get watchSentAt() {
      return watchSentAt;
    },
    get identity() {
      if (!instance) return undefined;
      return { pid: session.pid, port: session.port, started: instance };
    },
    close: () => agent.destroy(),
    async call(name, signal, fields) {
      signal.throwIfAborted();
      const [path, data] = operation(name, id, fields);
      const stop = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
      return new Promise((resolve, reject) => {
        let sent = false;
        let stage = "clientTls";
        const req = send(
          {
            protocol: "https:",
            hostname: "127.0.0.1",
            port: session.port,
            agent,
            ca,
            rejectUnauthorized: true,
            method: data ? "POST" : "GET",
            path,
            signal: stop,
            maxHeaderSize: 16384,
            headers: {
              Accept: "application/json",
              "Accept-Encoding": "identity",
            },
          },
          async (res) => {
            try {
              check(sent && !res.headers["content-encoding"]);
              let size = 0;
              const chunks = [];
              for await (const chunk of res) {
                size += chunk.length;
                check(size <= 65536);
                chunks.push(chunk);
              }
              check(res.complete && !stop.aborted);
              if (name === "metadata" && res.statusCode === 404)
                return resolve(null);
              check(res.statusCode === 200 || (data && res.statusCode === 204));
              resolve(
                data
                  ? true
                  : JSON.parse(Buffer.concat(chunks).toString("utf8")),
              );
            } catch {
              res.destroy();
              req.destroy();
              reject(new ClientError(stage));
            }
          },
        );
        req.on("error", () => reject(new ClientError(stage)));
        req.once("socket", (socket) => {
          const ready = guardReplayRequest(req, socket, reject);
          async function authorize() {
            stage = "clientOwner";
            try {
              check(
                socket.authorized &&
                  socket.remotePort === session.port &&
                  socket.remoteAddress === "127.0.0.1" &&
                  socket.localAddress === "127.0.0.1" &&
                  Number.isInteger(socket.localPort) &&
                  socket.localPort > 0,
              );
              if (!verified.has(socket)) {
                const owner = await verify(
                  session.pid,
                  session.port,
                  socket.localPort,
                  stop,
                );
                check(owner && (!instance || instance === owner));
                instance = owner;
                verified.add(socket);
              }
              stop.throwIfAborted();
              ready();
              req.setHeader("Authorization", session.auth);
              if (data) req.setHeader("Content-Type", "application/json");
              stage = "clientProtocol";
              sent = true;
              const body = data ? JSON.stringify(data) : undefined;
              if (name === "watch") watchSentAt = Date.now();
              req.end(body);
            } catch {
              req.destroy();
              reject(new ClientError(stage));
            }
          }
          if (verified.has(socket)) void authorize();
          else socket.once("secureConnect", authorize);
        });
      });
    },
  };
}

export async function connectLeague(id, signal) {
  const root = await installation();
  if ((await checkWindows(root)) !== "closed") return "running";
  return openSession(root, id, signal);
}

export async function connectLeagueStatus(identity, signal) {
  const root = await installation();
  check((await checkWindows(root)) === "running");
  const client = await openSession(root, null, signal, identity);
  return { client, root };
}

async function openSession(root, id, signal, identity) {
  const bytes = await readLocalFile(join(root, "lockfile"));
  try {
    signal.throwIfAborted();
    const session = clientSession(bytes);
    check(session.port !== 2999);
    if (id === null)
      check(
        identity &&
          identity.pid === session.pid &&
          identity.port === session.port &&
          typeof identity.started === "string" &&
          /^[1-9]\d{0,18}$/.test(identity.started),
      );
    return clientTransport(
      session,
      id,
      await riotRoot(),
      verifyPeer,
      request,
      identity?.started,
    );
  } finally {
    bytes.fill(0);
  }
}
