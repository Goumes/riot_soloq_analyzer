export const env = {
  SOLOQ_LOCAL_DEV: "1",
  SOLOQ_LOCAL_DESKTOP: "1",
  SOLOQ_DESKTOP_PREVIEW: "1",
};

export function waitUntil(promise) {
  void promise.catch(console.error);
}
