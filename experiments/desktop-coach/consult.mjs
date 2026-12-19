import goal from "../../web/tests/fixtures/personal-proposal.json" with { type: "json" };
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { withLocalService } from "../../desktop/local-service.mjs";

const clientFetch = globalThis.fetch;
const token = "b".repeat(64);
const models = [{
  model: "synthetic-coach",
  display_name: "Coach sintético",
  efforts: ["medium"],
  default_effort: "medium",
  is_default: true,
}];

export async function verifyCoachConsultation(directory, session, match, riotConfig) {
  let authenticated = false;
  let interrupt = false;
  let threadId, proposalId;
  let bridgeUrl;
  const providerGate = Promise.withResolvers();

  function json(res, value, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }

  async function startCoach(app) {
    await providerGate.promise;
    const bridge = createServer(async (req, res) => {
      try {
        assert.equal(req.headers.authorization, `Bearer ${token}`);
        assert.equal(req.headers["x-riot-token"], undefined);
        if (req.url === "/status") {
          return json(res, { authenticated, connected: true, models, can_logout: true,
            state: authenticated ? "ready" : "auth_required" });
        }
        if (req.url === "/auth/login") {
          authenticated = true;
          return json(res, { login_id: "synthetic-login" });
        }
        if (req.url === "/auth/logout") {
          authenticated = false;
          return json(res, { ok: true });
        }
        assert.equal(req.url, "/turn");
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const turn = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(turn.app_thread_id, threadId);
        assert.equal(turn.tool_callback_token, token);
        assert.equal(turn.tool_callback_url, new URL("api/coach/tools", app).href);
        assert(turn.prompt.includes(match));
        assert(!turn.prompt.includes(session) && !turn.prompt.includes(token));

        const call = (name, args, authorization = token) => clientFetch(turn.tool_callback_url, {
          method: "POST",
          headers: { Authorization: `Bearer ${authorization}`, "Content-Type": "application/json" },
          body: JSON.stringify({ thread_id: threadId, run_id: turn.run_id, name, arguments: args }),
          signal: AbortSignal.timeout(10_000),
        });
        const unauthorized = await call("list_matches", { limit: 1 }, "forged");
        assert.equal(unauthorized.status, 403);
        await unauthorized.body?.cancel();
        const rejected = await call("update_coaching_workspace", {});
        assert.equal(rejected.status, 403);
        await rejected.body?.cancel();
        {
          const draft = await call("propose_goal",goal);
          assert.equal(draft.status,200);
          const {result:{proposal}} = await draft.json();
          assert.equal(proposal.status,"pending");
          proposalId=proposal.id;
          const forged = await clientFetch(new URL("api/coach/proposals/"+proposalId+"/apply",app),{
            method:"POST", headers:{Authorization:"Bearer "+token,Origin:app.origin,"Content-Type":"application/json"},body:"{}"
          });
          assert.equal(forged.status,403);
          await forged.body?.cancel();
        }
        const allowed = await call("get_match", { match_id: match });
        assert.equal(allowed.status, 200);
        const { result: evidence } = await allowed.json();
        assert(JSON.stringify(evidence).includes(match));
        const citation = evidence.source_inventory.sources.find((source) => source.type === "riot");
        assert(citation?.href.startsWith("soloq://reference/"));

        res.writeHead(200, { "Content-Type": "application/x-ndjson" });
        const event = interrupt
          ? { type: "error", code: "provider_disconnected", message: "Proveedor sintético interrumpido." }
          : { type: "done", text: `Revisa [la evidencia](${citation.href}).`, thread_id: "provider-thread" };
        res.end(JSON.stringify(event) + "\n");
      } catch (error) {
        console.error(error.message);
        json(res, { error: "synthetic_bridge_failure" }, 500);
      }
    });
    bridge.listen(0, "127.0.0.1");
    await once(bridge, "listening");
    bridgeUrl = `http://127.0.0.1:${bridge.address().port}/`;
    return {
      url: bridgeUrl, token,
      close: () => new Promise((done) => bridge.close(done)),
    };
  }

  async function local(visit, config) {
    return withLocalService(directory, session, (entry) => visit(async (path, body, status = 200) => {
      const response = await clientFetch(new URL("api/" + path, entry), {
        headers: {
          "X-SoloQ-Desktop-Session": session,
          ...(body && { Origin: entry.origin, "Content-Type": "application/json" }),
        },
        ...(body && { method: "POST", body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(20_000),
      });
      const text = await response.text();
      assert(!text.includes(session) && !text.includes(token));
      assert.equal(response.status, status, text.slice(0, 1000));
      return path.endsWith("/messages") ? text.trim().split("\n").map((line) => JSON.parse(line)) : JSON.parse(text);
    }, entry), config);
  }

  await local(async (api, entry) => {
    const coachStatus = api("coach/status");
    void coachStatus.catch(() => undefined);
    try {
      const bootstrap = await api("bootstrap");
      assert(bootstrap.matches.some(({ match_id }) => match_id === match));
      assert.equal(bridgeUrl, undefined, "El perfil debe cargar aunque el puente siga iniciándose.");
      const unauthorized = await clientFetch(new URL("api/coach/status", entry), {
        signal: AbortSignal.timeout(1000),
      });
      assert.equal(unauthorized.status, 403);
      await unauthorized.body?.cancel();
    } finally {
      providerGate.resolve();
    }
    assert.equal((await coachStatus).connected, true);
    await api("settings/riot-check", {});
    assert.equal((await api("coach/status")).authenticated, false);
    const status = await globalThis.fetch(new URL("status", bridgeUrl), {
      headers: { Authorization: `Bearer ${token}`, "X-Riot-Token": riotConfig.riotKey },
    });
    assert.equal(status.status, 200);
    await status.body?.cancel();
    await api("coach/auth/login", { method: "browser" });
    assert.equal((await api("coach/status")).authenticated, true);
    const thread = await api("coach/threads", { match_ids: [match], title: "Ensayo local" }, 201);
    threadId = thread.id;
    const turn = (request) => api(`coach/threads/${threadId}/messages`, {
      content: "Revisa esta partida con la evidencia guardada.",
      client_request_id: request,
      match_ids: [match],
    });
    const completed = await turn("synthetic-success");
    assert(completed.some((event) => event.type === "done"));
    const before = await api("bootstrap");
    const decision={profile_id:before.active_profile_id, version:proposalId};
    assert(!before.context.active_goals.some(g=>g.focus===goal.focus));
    const path="coach/proposals/"+proposalId+"/apply";
    await api(path,{...decision,version:"wrong"},409);
    await api(path,decision);
    await api(path,decision);
    const after=await api("bootstrap");
    assert.equal(after.context.active_goals.filter(g=>g.focus===goal.focus).length,1);
    interrupt = true;
    const failed = await turn("synthetic-interrupted");
    assert(failed.some((event) => event.type === "error" && event.code === "provider_disconnected"));
    assert(!(await api("coach/threads/"+threadId)).proposals.some(p=>p.id===proposalId));
    await api("coach/auth/logout", {});
    assert.equal((await api("coach/status")).authenticated, false);
  }, { ...riotConfig, startCoach });
  await local(async (api) => {
    assert.equal((await api("bootstrap")).settings.riot_key_configured, false);
    await api("settings/riot-check", {}, 503);
    const profile = await api("export");
    assert(profile.matches.some(({ match_id }) => match_id === match));
    assert(profile.rank_history.length > 0);
    const detail = await api(`coach/threads/${threadId}`);
    const retained = detail.messages.find((message) => message.role === "assistant" &&
      message.status === "completed");
    assert.match(retained.content, /soloq:\/\/reference\/source/);
    assert(!retained.content.includes("unverified-source"));
  });
  let startupAborted = false;
  await local((api) => api("bootstrap"), {
    startCoach: async (_app, { signal }) => {
      await once(signal, "abort");
      startupAborted = true;
    },
  });
  assert(startupAborted, "Cerrar la aplicación debe cancelar el arranque pendiente del puente.");
  console.log("Coach sintético: cita de la partida recién sincronizada, propuesta confirmada por el perfil, decisión del puente rechazada, desconexión y reapertura del perfil sin proveedores.");
}
