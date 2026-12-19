// One decision per document, including Strict Mode and later React remounts.
let claimed = false;
export function claimHistoryStart(profileId: string) {
  if (claimed) return;
  claimed = true;
  const { historyStart, ...rest } = window.history.state ?? {};
  if (historyStart) {
    window.history.replaceState(rest, "");
    if (historyStart.profileId === profileId)
      return historyStart.link ? ("link" as const) : undefined;
  }
  return "open" as const;
}

export function profileNavigation(profileId: string, link = false) {
  return { historyStart: { profileId, link } };
}
