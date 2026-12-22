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
  await detail.getByText("Opciones de revisión", { exact: true }).click();
  await detail.getByText("Grabación propia", { exact: true }).click();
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
  let hold = false;
  const gate = Promise.withResolvers<void>();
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
    if (hold && command.action === "read") await gate.promise;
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
  await detail.getByText("Opciones de revisión", { exact: true }).click();
  await detail.getByText("Grabación propia", { exact: true }).click();
  await detail.getByLabel("Desfase vídeo", { exact: false }).fill("12");
  expect(actions).toEqual([]);
  await click("Vincular repetición oficial");
  await click("Sí, corresponde a esta partida");
  await click("Pausar");
  hold = true;
  await click("Marcar desde la repetición");
  await expect(
    detail.getByRole("button", { name: "Marcar jugada", exact: true }),
  ).toBeDisabled();
  hold = false;
  gate.resolve();
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
  await click("Reanudar");
  time = 810;
  await expect(detail.getByText("Vínculo manual · 13:30")).toBeVisible();
  await click("Ver desde 12:24");
  await expect.poll(() => time).toBe(744);
  await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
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
  await expect(list.locator("li").first()).toBeVisible();
  const start = await list.locator("li").count();
  for (const [index, time] of ["0:00", "12:34", "12:34"].entries()) {
    await detail.getByLabel("Instante de juego").fill(time);
    await press("Marcar jugada");
    await expect(play(start + index + 1)).toHaveAttribute(
      "aria-current",
      "step",
    );
    await draft.fill("Pregunta " + index);
  }
  await play(start + 2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  const remove = async () => {
    await list
      .getByLabel("Opciones de jugada " + (start + 2), { exact: true })
      .press("Enter");
    await press("Quitar");
  };
  await remove();
  await press("Deshacer");
  await play(start + 2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  await remove();
  await expect(
    page.getByText("Cambios guardados", { exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await list.getByText("Opciones de revisión", { exact: true }).press("Enter");
  await press("Regenerar guía");
  await press("Restaurar 12:34 · Jugada " + (start + 2));
  await page.setViewportSize({ width: 490, height: 800 });
  await play(start + 2).press("Enter");
  await expect(draft).toHaveValue("Pregunta 1");
  await press("12:34 · Ver jugadas");
  await play(start + 3).press("Enter");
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

test("una sola revisión enlaza la guía, el reloj, las notas y el chat por teclado", async ({
  page,
}) => {
  const sends: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/messages"))
      sends.push(r.url());
  });
  await page.goto("/#matches?match=EUW1_9000003&tab=review");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const button = (name: RegExp) => detail.getByRole("button", { name });
  const draft = detail.getByLabel("Pregunta al Coach");
  const note = detail.getByLabel("Nota rápida");
  await expect(detail.getByRole("tab")).toHaveCount(2);
  await button(/^Primera jugada/).press("Enter");
  await expect(draft).toBeVisible();
  await button(/^Siguiente jugada/).press("Enter");
  await expect(detail.getByText(/^Guía · 2 de/)).toBeVisible();
  await draft.fill("¿Podía salir antes?");
  const guided = page.url();
  const clock = detail.getByLabel("Instante de juego");
  const time = await clock.inputValue();
  await button(/^Notas/).press("Enter");
  await expect(detail.getByLabel("Minuto (mm:ss)")).toHaveValue(time);
  await note.fill("Mi duda sobre la segunda jugada");
  await button(/^Cronología$/).press("Enter");
  await button(/^Mis compras$/).press("Enter");
  await detail.locator(".timeline-event").first().press("Enter");
  await expect(detail.getByText("Jugada fijada · 9:50")).toBeVisible();
  await expect(draft).toHaveValue("");
  await button(/^Notas/).press("Enter");
  await expect(note).toHaveValue("");
  await expect(detail.getByLabel("Minuto (mm:ss)")).toHaveValue("9:50");
  await expect(
    detail.locator(".reflection-form-panel").getByRole("textbox"),
  ).toHaveCount(1);
  const post = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/annotations"),
  );
  await note.fill("Quería rotar. Podría haber esperado.");
  await note.press("Control+Enter");
  expect((await post).postDataJSON()).toMatchObject({
    body: "Quería rotar. Podría haber esperado.",
    decision: "Quería rotar.",
    alternative: "Podría haber esperado.",
    timestamp_seconds: 590,
    event_id: expect.any(String),
    exercise_applied: null,
  });
  await expect(
    detail.getByText("Quería rotar. Podría haber esperado.", { exact: true }),
  ).toBeVisible();
  await button(/^Retomar guía/).press("Enter");
  await expect(page).toHaveURL(guided);
  await expect(draft).toHaveValue("¿Podía salir antes?");
  await button(/^Notas/).press("Enter");
  await expect(note).toHaveValue("Mi duda sobre la segunda jugada");
  await detail.getByRole("tab", { name: "Resumen" }).click();
  await detail.getByRole("tab", { name: "Revisión" }).click();
  await expect(clock).toHaveValue(time);
  await expect(draft).toHaveValue("¿Podía salir antes?");
  const rows = detail.locator(".play-list li");
  const count = await rows.count();
  await detail
    .getByLabel("Opciones de jugada 2", { exact: true })
    .press("Enter");
  await button(/^Quitar$/).press("Enter");
  await expect(rows).toHaveCount(count - 1);
  await button(/^Cronología$/).press("Enter");
  await detail
    .locator(".timeline-event")
    .filter({ hasText: time })
    .first()
    .press("Enter");
  await button(/^Restaurar y abrir/).press("Enter");
  await expect(rows).toHaveCount(count);
  await expect(page).toHaveURL(guided);
  await expect(draft).toHaveValue("¿Podía salir antes?");
  expect(sends).toEqual([]);
});

test("enlace antiguo y conversación ausente permiten explorar en ventana estrecha", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/#matches?match=EUW1_9000004&tab=timeline&at=0");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(
    detail.getByRole("button", { name: "Cronología", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(detail.getByLabel("Instante de juego")).toHaveValue("0:00");
  await page.goto("/#matches?match=EUW1_9000004&tab=replay&review=ausente");
  await expect(
    detail.getByText(/No se encontró esa conversación/),
  ).toBeVisible();
  await expect(
    detail.getByRole("button", { name: /^Primera jugada/ }),
  ).toBeVisible();
  expect(
    await detail.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await detail.getByRole("button", { name: /^Primera jugada/ }).press("Enter");
  await expect(detail.getByLabel("Pregunta al Coach")).toBeVisible();
  await detail.getByRole("button", { name: /Ver jugadas/ }).press("Enter");
  await expect(
    detail.getByRole("button", { name: /Ver conversación/ }),
  ).toBeFocused();
});

test("una duda general se puede corregir y retomar desde 0:00 sin enviar mensajes", async ({
  page,
}) => {
  let turns = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/messages")) turns++;
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=review");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const notes = detail.getByRole("button", { name: /^Notas/ });
  await notes.click();
  const post = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/annotations"),
  );
  await detail.getByLabel("Nota rápida").fill("¿Cuándo salgo de base?");
  await detail.getByRole("button", { name: "Guardar nota" }).click();
  expect((await post).postDataJSON()).toMatchObject({
    timestamp_seconds: null,
    goal_id: null,
    event_id: null,
    exercise_applied: null,
    kind: "question",
  });
  const row = detail
    .locator(".saved-note")
    .filter({ hasText: "¿Cuándo salgo de base?" });
  await row.getByText("Editar", { exact: true }).click();
  await detail.getByText("Ajustar detalles", { exact: true }).click();
  await detail.getByLabel("Minuto (mm:ss)").fill("0:00");
  await detail
    .getByLabel("Editar nota", { exact: true })
    .fill("Quería salir de base.");
  await detail.getByRole("button", { name: "Guardar cambios" }).click();
  const review = detail
    .locator(".saved-note")
    .filter({ hasText: "Quería salir de base." })
    .getByRole("button", { name: "Revisar nota de 0:00" });
  await expect(review).toBeVisible();
  await page.reload();
  await notes.click();
  await review.click();
  await expect(detail.getByText("Jugada fijada · 0:00")).toBeVisible();
  const url = page.url();
  await detail.getByLabel("Pregunta al Coach").fill("¿A qué lado voy?");
  await notes.click();
  await review.click();
  await expect(page).toHaveURL(url);
  await expect(detail.getByLabel("Pregunta al Coach")).toHaveValue(
    "¿A qué lado voy?",
  );
  expect(turns).toBe(0);
});

test("revisión manual, confirmación de borrado y conversación con la nota ya eliminada", async ({
  page,
}) => {
  const unexpected: string[] = [];
  let deletes = 0;
  page.on("request", (r) => {
    if (r.method() === "DELETE") deletes++;
    if (
      r.url().includes("/api/replay/") ||
      (r.method() === "POST" && r.url().endsWith("/messages"))
    )
      unexpected.push(r.url());
  });
  await page.goto("/#matches?match=EUW1_9000002&tab=review");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const button = (name: string | RegExp) =>
    detail.getByRole("button", { name, exact: true });
  await button("Estoy viendo la repetición").press("Enter");
  await expect(detail.getByText(/Control manual/)).toBeVisible();
  await detail.getByLabel("Instante de juego").fill("0:04");
  await button("Marcar jugada").click();
  await expect(
    detail.getByText(/Mira desde 0:00 y pausa en 0:04/),
  ).toBeVisible();
  await button(/^Notas/).click();
  const quick = detail.getByLabel("Nota rápida");
  await quick.fill("Guardar la posición inicial");
  await button("Guardar nota").click();
  const row = detail
    .locator(".saved-note")
    .filter({ hasText: "Guardar la posición inicial" });
  await page.route("**/api/coach/threads", async (route) => {
    if (route.request().method() === "POST") {
      await expect(detail.locator(".review-chat")).toHaveAttribute("inert", "");
    }
    await route.continue();
  });
  await row.getByRole("button", { name: "Revisar nota de 0:04" }).click();
  await expect(quick).toBeHidden();
  const draft = detail.getByLabel("Pregunta al Coach");
  await draft.fill("¿Dónde me coloco?");
  await button(/^Notas/).click();
  await quick.fill("Otra nota pendiente");
  await row.getByText("Editar", { exact: true }).click();
  await detail.getByLabel("Editar nota").fill("Edición sin guardar");
  const remove = row.getByRole("button", {
    name: "Eliminar nota",
    exact: true,
  });
  await remove.click();
  await row.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(deletes).toBe(0);
  await expect(detail.getByLabel("Editar nota")).toHaveValue(
    "Edición sin guardar",
  );
  await remove.press("Enter");
  await row.getByRole("button", { name: "Sí, eliminar" }).press("Enter");
  await expect(row).toHaveCount(0);
  await expect(quick).toHaveValue("Otra nota pendiente");
  await expect(draft).toHaveValue("¿Dónde me coloco?");
  await button("Terminar revisión manual").click();
  await expect(
    page.getByText("Cambios guardados", { exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await button(/^Notas/).click();
  await expect(row).toHaveCount(0);
  await expect(quick).toHaveValue("Otra nota pendiente");
  await expect(draft).toHaveValue("¿Dónde me coloco?");
  expect(deletes).toBe(1);
  expect(unexpected).toEqual([]);
});
