import { TEST_MODELS } from "../tests/helpers/coach-models";
import { expect, test } from "@playwright/test";

test("fijar una jugada por teclado conserva el reloj de juego y no consulta al Coach", async ({
  page,
}) => {
  let turns = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST") turns++;
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByText("Vincular vídeo", { exact: true }).click();
  const offset = detail.getByLabel("Desfase vídeo", { exact: false });
  await offset.fill("12");
  const time = detail.getByLabel("Instante de juego", { exact: false });
  await time.fill("12:34");
  await time.press("Tab");
  await page.keyboard.press("Enter");
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
  const draft = detail.getByLabel("Pregunta al Coach", { exact: false });
  await draft.fill("¿Qué sabía del rival?");
  await page.route("https://video.invalid/test.mp4", (route) => route.abort());
  await detail.getByLabel("URL del VOD").fill("https://video.invalid/test.mp4");
  const video = detail.locator("video");
  await video.evaluate(
    (el) =>
      Object.defineProperty(el, "currentTime", {
        value: 810,
        writable: true,
      }) && undefined,
  );
  await time.fill("13:00");
  await expect(draft).toHaveValue("¿Qué sabía del rival?");
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();

  await detail
    .getByRole("button", { name: /12:34 · Jugada/ })
    .first()
    .click();
  await expect(offset).toHaveValue("12");
  await expect(time).toHaveValue("12:34");
  await detail.getByRole("button", { name: "Ir a 12:34" }).click();
  await expect(video).toHaveJSProperty("currentTime", 766);
  await video.evaluate((el) => {
    (el as HTMLVideoElement).currentTime = 820;
    el.dispatchEvent(new Event("timeupdate"));
  });
  await expect(draft).toHaveValue("¿Qué sabía del rival?");
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
  await page.reload();
  await detail
    .getByRole("button", { name: /12:34 · Jugada/ })
    .first()
    .click();
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
  expect(turns).toBe(0);
});

test("una repetición verificada usa el reloj oficial sin aplicar el desfase ni pedir turnos", async ({
  page,
}) => {
  let turns = 0;
  let time = 754;
  let paused = false;
  let disconnected = false;
  const actions: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST") turns++;
  });
  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.settings.replay_control = true;
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/replay/EUW1_9000001", async (route) => {
    const command = route.request().postDataJSON();
    actions.push(command.action);
    if (disconnected)
      return route.fulfill({ status: 409, json: { error: "sin conexión" } });
    if (command.action === "pause") paused = true;
    if (command.action === "resume") paused = false;
    if (command.action === "seek") time = command.time;
    await route.fulfill({
      json: {
        link: "6b2c6975-17f8-44ea-bd70-dd47306e0134",
        source: command.action === "link" ? "pending" : "manual",
        playback: { time, paused, speed: 1 },
      },
    });
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const click = (name: string) =>
    detail.getByRole("button", { name, exact: true }).click();
  await detail.getByText("Vincular vídeo", { exact: true }).click();
  await detail.getByLabel("Desfase vídeo", { exact: false }).fill("12");
  expect(actions).toEqual([]);
  await click("Vincular repetición oficial");
  await click("Sí, corresponde a esta partida");
  await click("Pausar");
  await click("Marcar desde la repetición");
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
  await click("Reanudar");
  time = 810;
  await expect(detail.getByText("Vínculo manual · 13:30")).toBeVisible();
  await click("Saltar a 12:34");
  await expect.poll(() => time).toBe(754);
  disconnected = true;
  await expect(detail.getByText(/Se perdió el vínculo/)).toBeVisible();
  await expect(
    detail.getByLabel("Pregunta al Coach", { exact: false }),
  ).toBeEnabled();
  expect(turns).toBe(0);
});

test("guía por teclado conserva la pregunta del segundo punto y la consulta libre sin inferencia", async ({
  page,
}) => {
  let turns = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST") turns++;
  });
  await page.goto("/#matches?match=EUW1_9000002&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const press = (name: string) =>
    detail.getByRole("button", { name, exact: true }).press("Enter");
  const draft = detail.getByLabel("Pregunta al Coach");
  const list = detail.getByRole("region", { name: "Jugadas de la revisión" });
  const play = (n: number) =>
    list.getByRole("button", { name: new RegExp("· Jugada " + n + " ·") });
  for (const [index, time] of ["0:00", "12:34", "12:34"].entries()) {
    await detail.getByLabel("Instante de juego").fill(time);
    await press("Marcar jugada");
    await expect(play(index + 1)).toHaveAttribute("aria-current", "step");
    await draft.fill("Pregunta " + index);
  }
  await press("Comenzar revisión");
  await play(2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  const remove = async () => {
    await list
      .getByLabel("Opciones de jugada 2", { exact: true })
      .press("Enter");
    await press("Quitar");
  };
  await remove();
  await press("Deshacer");
  await play(2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  await remove();
  await expect(
    page.getByText("Cambios guardados", { exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await list.getByText("Opciones de revisión", { exact: true }).press("Enter");
  await press("Regenerar guía");
  await press("Restaurar 12:34 · Jugada 2");
  await page.setViewportSize({ width: 490, height: 800 });
  await play(2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  await press("12:34 · Ver jugadas");
  await play(3).press("Enter");
  await expect(draft).toHaveValue("Pregunta 2");
  expect(turns).toBe(0);
});

test("ampliar y volver mantiene un solo envío y el siguiente borrador", async ({
  page,
}) => {
  let sends = 0;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: { connected: true, authenticated: true, models: TEST_MODELS },
    }),
  );
  await page.route("**/api/coach/threads/*/messages", async (route) => {
    sends++;
    await waiting;
    await route.abort();
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail
    .getByRole("button", { name: "Marcar jugada", exact: true })
    .click();
  const draft = detail.getByLabel("Pregunta al Coach");
  await draft.fill("Dame una pista");
  await detail.getByRole("button", { name: "Enviar mensaje al coach" }).click();
  await expect.poll(() => sends).toBe(1);
  await draft.fill("Mi siguiente duda");
  await detail.getByRole("button", { name: "Ampliar", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Coach ampliado" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(draft).toHaveValue("Mi siguiente duda");
  release();
  await expect(
    detail.getByRole("button", { name: "Recuperar conversación" }),
  ).toBeVisible();
  expect(sends).toBe(1);
});

test("una respuesta progresiva se puede ampliar y detener sin otro envío", async ({
  page,
}) => {
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: { connected: true, authenticated: true, models: TEST_MODELS },
    }),
  );
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = async (url, options) => {
      if (!String(url).endsWith("/messages")) return real(url, options);
      const stream = new ReadableStream({
        start(control) {
          for (const event of [
            { type: "start", run_id: "pending" },
            { type: "delta", text: "**Mira la oleada**" },
          ]) {
            control.enqueue(
              new TextEncoder().encode(JSON.stringify(event) + "\n"),
            );
          }
          options?.signal?.addEventListener("abort", () => control.close());
        },
      });
      return new Response(stream);
    };
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  await page
    .getByRole("button", { name: "Marcar jugada", exact: true })
    .click();
  const draft = page.getByLabel("Pregunta al Coach");
  await draft.fill("¿Salgo?");
  await page.getByRole("button", { name: "Enviar mensaje al coach" }).click();
  const message = page
    .getByLabel("Respuesta del coach")
    .locator("strong")
    .filter({ hasText: "Mira la oleada" });
  await expect(message).toBeVisible();
  await page.getByRole("button", { name: "Ampliar", exact: true }).click();
  await expect(message).toBeVisible();
  await page
    .getByRole("dialog", { name: "Coach ampliado" })
    .getByRole("button", { name: "Volver", exact: true })
    .click();
  await expect(message).toBeVisible();
  await page.getByRole("button", { name: "Detener", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Enviar mensaje al coach" }),
  ).toBeVisible();
});
