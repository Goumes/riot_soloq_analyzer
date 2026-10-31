import { expect, test } from "@playwright/test";

test("installed application exposes private configuration, migration and versions through its native bridge", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const calls = {
      savedKey: false,
      imports: [] as string[],
      folders: 0,
      releases: 0,
    };
    Object.assign(window, {
      __desktopCalls: calls,
      soloqDesktop: {
        info: async () => ({ version: "1.1.0" }),
        saveRiotKey: async (key: string) => {
          calls.savedKey = key.startsWith("RGAPI-");
          return { ok: true };
        },
        importInstallation: async (kind = "folder") => {
          calls.imports.push(kind);
          return { canceled: true };
        },
        openDataFolder: async () => {
          calls.folders++;
        },
        openReleases: async () => {
          calls.releases++;
        },
      },
    });
  });
  await page.goto("/#data");
  await expect(
    page.getByRole("heading", { name: "SoloQ Lab para Windows", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Versión 1.1.0. Las actualizaciones conservan tus cuentas y entrenamientos.",
    ),
  ).toBeVisible();
  const key = page.getByLabel("Personal API Key de Riot", { exact: true });
  await expect(key).toHaveAttribute("type", "password");
  await key.fill(["RGAPI", "synthetic-private-setting-for-test"].join("-"));
  await page
    .getByRole("button", { name: "Importar copia ZIP", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Guardar clave y reiniciar", exact: true })
    .click();
  await expect(key).toHaveValue("");
  await page
    .getByRole("button", { name: "Importar instalación anterior", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Importar instalación anterior",
      exact: true,
    }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Abrir mis datos y copias", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ver versiones para actualizar", exact: true })
    .click();
  const calls = await page.evaluate(
    () => (window as unknown as { __desktopCalls: unknown }).__desktopCalls,
  );
  expect(calls).toEqual({
    savedKey: true,
    imports: ["zip", "folder"],
    folders: 1,
    releases: 1,
  });
  expect(errors).toEqual([]);
});

test("the browser edition does not offer native actions it cannot perform", async ({
  page,
}) => {
  await page.goto("/#data");
  await expect(
    page.getByRole("heading", { name: "Datos y conexiones", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Personal API Key de Riot", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Importar instalación anterior",
      exact: true,
    }),
  ).toHaveCount(0);
});
