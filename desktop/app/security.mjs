export const RELEASES_URL =
  "https://github.com/Goumes/riot_soloq_analyzer/releases/latest";

export function trustedSender(event, window, origin) {
  return (
    !!window &&
    event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame &&
    new URL(event.senderFrame.url).origin === origin
  );
}
export function externalURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function officialLoginURL(value) {
  if (!externalURL(value)) return false;
  const host = new URL(value).hostname;
  return ["openai.com", "chatgpt.com"].some(
    (name) => host === name || host.endsWith("." + name),
  );
}
