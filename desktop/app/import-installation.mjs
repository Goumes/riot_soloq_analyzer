// Validate while the current screen is still available. Once services stop,
// both success and failure need a new origin and a native, persistent result.
export async function importInstallation({
  services,
  source,
  reload,
  showResult,
}) {
  await services.nativeCommand("inspect-import", ["--source", source]);
  await services.stop();
  let failure;
  let summary;
  try {
    summary = JSON.parse(
      await services.nativeCommand("import", ["--source", source]),
    );
  } catch (error) {
    failure = error;
  }
  await services.start();
  await reload(services.url);
  if (failure) {
    await showResult({
      type: "error",
      title: "No se pudo importar la instalación",
      message: failure.message,
      detail:
        "La aplicación vuelve a estar disponible. Puedes elegir otra carpeta o copia ZIP.",
    });
    return { ok: false };
  }
  await showResult({
    type: "info",
    title: "Importación completada",
    message: `${summary.accounts} cuentas y ${summary.matches} partidas importadas.`,
    detail:
      "Tus entrenamientos y configuración ya están disponibles. La copia original se conserva.",
  });
  return { ok: true };
}
