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
