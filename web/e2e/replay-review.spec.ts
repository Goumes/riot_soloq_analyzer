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
  await detail.getByRole("button", { name: "Sugerir jugadas" }).click();
  await detail
    .getByRole("button", { name: /Retomar 12:34/ })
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
    .getByRole("button", { name: /Retomar 12:34/ })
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
        windowStatus: command.action === "window" ? "unique" : undefined,
      },
    });
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const click = (name: string) =>
    detail.getByRole("button", { name, exact: true }).click();
  await detail.getByLabel("Desfase vídeo", { exact: false }).fill("12");
  expect(actions).toEqual([]);
  await click("Vincular repetición oficial");
  await expect(detail.getByText("Comprobar ventana")).toHaveCount(0);
  await click("Sí, corresponde a esta partida");
  await click("Comprobar ventana");
  await expect(detail.getByText(/una única ventana estable/)).toBeVisible();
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
  expect(actions.filter((action) => action === "window")).toHaveLength(1);
  await expect(detail.getByText(/una única ventana estable/)).toHaveCount(0);
  expect(turns).toBe(0);
});

test("el diagnóstico requiere una acción y TLS no concede control", async ({
  page,
}) => {
  let checks = 0;
  let other = 0;
  page.on("request", (request) => {
    if (/\/api\/replay\/|\/messages$/.test(request.url())) other++;
  });
  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.settings.replay_check = true;
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/replay-check/EUW1_9000001", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({});
    checks++;
    await route.fulfill({
      json: { status: checks === 1 ? "certificate" : "tls" },
    });
  });
  await page.goto("/#matches?match=EUW1_9000001&tab=replay");
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  const button = detail.getByRole("button", {
    name: "Comprobar conexión con League",
  });
  await expect(button).toBeVisible();
  expect(checks).toBe(0);
  await button.click();
  await expect(
    detail.getByText(/No se pudo validar la conexión TLS/),
  ).toBeVisible();
  await button.click();
  await expect(
    detail.getByText(/El modo y la partida siguen sin verificar/),
  ).toBeVisible();
  await expect(detail.getByRole("button", { name: /Vincular/ })).toHaveCount(0);
  await detail.getByLabel("Instante de juego", { exact: false }).fill("12:34");
  expect(checks).toBe(2);
  expect(other).toBe(0);
});
