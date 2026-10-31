const { app, dialog } = require("electron");

function failure(error) {
  const message =
    error instanceof Error ? error.message : "No se pudo iniciar SoloQ Lab.";
  console.error(message);
  if (!process.argv.includes("--smoke-test"))
    dialog.showErrorBox("SoloQ Lab", message);
  app.exit(1);
}
process.on("uncaughtException", failure);
process.on("unhandledRejection", failure);
import("./main.mjs").catch(failure);
