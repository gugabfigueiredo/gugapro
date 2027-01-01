// What a square of the Git activity says. Used by the build and by the page.
export function describe(period, github, nostr = 0) {
  const counts = [github && `${github} on GitHub`, nostr && `${nostr} on Nostr`].filter(Boolean);
  return `${period}: ${counts.join(", ") || "nothing public"}`;
}
