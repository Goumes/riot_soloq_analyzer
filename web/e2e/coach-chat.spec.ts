import { expect, test } from "@playwright/test";
import type { ChatMessage, ChatThread } from "../lib/domain/chat";

test.beforeEach(async ({ request }) => {
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.mode", value: "chat" },
  });
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.chatDraft", value: "" },
  });
});

test("el coach conserva la conversación y el contexto al recargar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let thread: ChatThread | null = null;
  let messages: ChatMessage[] = [];
  let sends = 0;
  const usageRequests: string[] = [];
  await page.route("**/api/coach/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const now = "2026-10-30T12:00:00Z";
    if (path === "/api/coach/usage") {
      usageRequests.push(request.url());
      return route.fulfill({
        json: {
          status: "unavailable",
          scope: "codex",
          fetched_at: now,
          stale: false,
          ordinary_usage_allowed: null,
          buckets: [],
        },
      });
    }
    if (path === "/api/coach/status")
      return route.fulfill({
        json: {
          connected: true,
          authenticated: true,
          auth_mode: "chatgpt",
          model_available: true,
          high_available: true,
          model: "gpt-6.1-sol",
          effort: "high",
        },
      });
    if (path === "/api/coach/threads" && request.method() === "GET")
      return route.fulfill({ json: thread ? [thread] : [] });
    if (path === "/api/coach/threads" && request.method() === "POST") {
      const input = request.postDataJSON();
      thread = {
        id: "browser-test-thread",
        title: input.title,
        match_ids: input.match_ids,
        goal_ids: input.goal_ids,
        model: "gpt-6.1-sol",
        effort: "high",
        created_at: now,
        updated_at: now,
      };
      return route.fulfill({ json: thread });
    }
    if (path.endsWith("/messages")) {
      sends++;
      const input = request.postDataJSON();
      expect(input.client_request_id).toBeTruthy();
      expect(input.match_ids).toHaveLength(5);
      const answer: ChatMessage = {
        id: "assistant-1",
        thread_id: thread!.id,
        role: "assistant",
        content:
          "## Tu siguiente práctica\n**Conserva la ventaja.** Revisa tu siguiente decisión tras conseguir una baja.",
        status: "completed",
        created_at: now,
        updated_at: now,
      };
      messages = [
        { ...answer, id: "user-1", role: "user", content: input.content },
        answer,
      ];
      return route.fulfill({
        contentType: "application/x-ndjson",
        body:
          [
            { type: "start", message_id: answer.id, run_id: "run-1" },
            { type: "tool", name: "get_coaching_context" },
            { type: "delta", text: answer.content },
            { type: "done", message: answer, thread },
          ]
            .map((event) => JSON.stringify(event))
            .join("\n") + "\n",
      });
    }
    if (thread && path === `/api/coach/threads/${thread.id}`)
      return route.fulfill({ json: { thread, messages, proposals: [] } });
    return route.fulfill({
      status: 404,
      json: { error: "Unexpected coaching request" },
    });
  });
  await page.goto("/#coach");
  await expect(
    page.getByRole("heading", { name: "Tu coach, dentro de SoloQ Lab" }),
  ).toBeVisible();
  await expect(
    page.getByText("Tu cuenta de ChatGPT está conectada"),
  ).toBeVisible();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill("Revisa cómo protejo mis ventajas.");
  await draft.press("Shift+Enter");
  await expect(draft).toHaveValue("Revisa cómo protejo mis ventajas.\n");
  await draft.press("Enter");
  await expect(
    page.getByLabel("Respuesta del coach").getByText("Conserva la ventaja."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copiar respuesta" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      usageRequests.some(
        (url) => new URL(url).searchParams.get("force") === "true",
      ),
    )
    .toBeTruthy();
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Tu mensaje", { exact: true })).toContainText(
    "Revisa cómo protejo mis ventajas.",
  );
  await expect(page.getByLabel("Respuesta del coach")).toContainText(
    "Tu siguiente práctica",
  );
  expect(sends).toBe(1);
  expect(errors).toEqual([]);
});

test("el coach móvil muestra la conexión pendiente y conserva la pregunta", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: false,
        authenticated: false,
        model_available: false,
        high_available: false,
        model: "gpt-6.1-sol",
        effort: "high",
        setup_required: true,
      },
    }),
  );
  await page.route("**/api/coach/threads", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/#coach");
  await expect(page.getByText("npm start", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Comprobar conexión del coach" }),
  ).toContainText("Reparar conexión");
  await page.getByRole("button", { name: "Encuentra una prioridad" }).click();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await expect(draft).toHaveValue(/Qué decisión debería priorizar/);
  await expect(
    page.getByRole("button", { name: "Enviar mensaje al coach" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "5 partidas ·", exact: false })
    .click();
  await expect(
    page.getByText("Contexto para tu siguiente mensaje"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("la aplicación repara la conexión y abre el acceso oficial sin terminal ni perder el borrador", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const native = { repaired: false, opened: [] as string[] };
    Object.assign(window, {
      __coachNative: native,
      soloqDesktop: {
        recoverCoach: async () => {
          native.repaired = true;
          return { ok: true };
        },
        openCoachLogin: async (url: string) => {
          native.opened.push(url);
          return { ok: true };
        },
      },
    });
  });
  let authenticated = false;
  await page.route("**/api/coach/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/coach/status") {
      const repaired = await page.evaluate(
        () =>
          (window as unknown as { __coachNative: { repaired: boolean } })
            .__coachNative.repaired,
      );
      return route.fulfill({
        json: {
          connected: repaired,
          authenticated,
          state: authenticated
            ? "ready"
            : repaired
              ? "auth_required"
              : "unavailable",
          can_logout: true,
          model_available: authenticated,
          high_available: authenticated,
          model: "gpt-6.1-sol",
          effort: "high",
        },
      });
    }
    if (path === "/api/coach/threads") return route.fulfill({ json: [] });
    if (path === "/api/coach/usage")
      return route.fulfill({
        json: {
          status: "unavailable",
          scope: "codex",
          stale: false,
          fetched_at: null,
          ordinary_usage_allowed: null,
          buckets: [],
        },
      });
    if (path === "/api/coach/auth/login") {
      authenticated = true;
      return route.fulfill({
        json: {
          login_id: "synthetic-login",
          auth_url: "https://auth.openai.com/authorize?state=synthetic",
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/#coach");
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill("Mi pregunta debe conservarse tras reparar.");
  await page
    .getByRole("button", { name: "Comprobar conexión del coach" })
    .click();
  await expect(
    page.getByRole("button", { name: "Conectar ChatGPT", exact: true }),
  ).toBeEnabled();
  await expect(draft).toHaveValue("Mi pregunta debe conservarse tras reparar.");
  await page
    .getByRole("button", { name: "Conectar ChatGPT", exact: true })
    .click();
  await expect(
    page.getByText("Tu cuenta de ChatGPT está conectada", { exact: true }),
  ).toBeVisible();
  await expect(draft).toHaveValue("Mi pregunta debe conservarse tras reparar.");
  await expect(page.getByText("npm start", { exact: true })).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __coachNative: { opened: string[] } })
          .__coachNative.opened,
    ),
  ).toEqual(["https://auth.openai.com/authorize?state=synthetic"]);
});
