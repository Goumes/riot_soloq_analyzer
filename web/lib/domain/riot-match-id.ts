export function isPlatformMatchId(
  value: unknown,
  platform: string,
): value is string {
  if (typeof value !== "string") return false;
  const prefix = `${platform.toUpperCase()}_`;
  return (
    value.startsWith(prefix) && /^[0-9]+$/.test(value.slice(prefix.length))
  );
}
