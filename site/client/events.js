// What may be shown: events by one author, each with a valid id and signature.
import { verifyEvent } from "nostr-tools/pure";

export const PROFILE = 0;
export const NOTE = 1;
export const DELETION = 5;
export const RELAY_LIST = 10002;
export const ARTICLE = 30023;
// NIP-34: patches, pull requests and their updates, issues, status changes, repositories and their state.
export const GIT = [1617, 1618, 1619, 1621, 1630, 1631, 1632, 1633, 30617, 30618];

export class Author {
  #events = new Map();

  constructor(pubkey) {
    this.pubkey = pubkey;
  }

  add(event) {
    if (event?.pubkey !== this.pubkey || this.#events.has(event.id)) return;
    try {
      // Copied first, so that nothing a relay sends can carry a cached "verified" mark.
      const { id, pubkey, created_at, kind, tags, content, sig } = event;
      const copy = { id, pubkey, created_at, kind, tags, content, sig };
      if (verifyEvent(copy)) this.#events.set(id, copy);
    } catch {
      // Malformed: not shown.
    }
  }

  #newestFirst(kind) {
    return [...this.#events.values()]
      .filter((e) => e.kind === kind)
      .sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
  }

  profile() {
    try {
      const profile = JSON.parse(this.#newestFirst(PROFILE)[0].content);
      return profile && typeof profile === "object" ? profile : null;
    } catch {
      return null;
    }
  }

  // The newest version of each article (NIP-23), last published first.
  articles() {
    const newest = new Map();
    for (const event of this.#newestFirst(ARTICLE)) {
      const slug = tag(event, "d");
      if (slug && !newest.has(slug)) newest.set(slug, event);
    }
    return [...newest.values()]
      .filter((event) => !this.#isDeleted(event))
      .map(article)
      .sort((a, b) => b.published - a.published);
  }

  // How many Git events were signed on each day, in UTC.
  gitDays() {
    const days = new Map();
    for (const event of this.#events.values()) {
      if (!GIT.includes(event.kind) || this.#isDeleted(event)) continue;
      const day = Math.floor(event.created_at / 86400);
      days.set(day, (days.get(day) ?? 0) + 1);
    }
    return days;
  }

  // Short posts and replies, newest first.
  notes() {
    return this.#newestFirst(NOTE)
      .filter((event) => !this.#isDeleted(event))
      .map((event) => ({ id: event.id, at: event.created_at, text: event.content.trim(), replyTo: parent(event) }));
  }

  #isDeleted(event) {
    const address = `${event.kind}:${event.pubkey}:${tag(event, "d")}`;
    return this.#newestFirst(DELETION).some((deletion) =>
      deletion.tags.some(
        ([name, value]) =>
          (name === "e" && value === event.id) ||
          (name === "a" && value === address && event.created_at <= deletion.created_at),
      ),
    );
  }

  writeRelays() {
    const tags = this.#newestFirst(RELAY_LIST)[0]?.tags ?? [];
    return tags.filter((t) => t[0] === "r" && t[2] !== "read" && isRelayUrl(t[1])).map((t) => t[1]);
  }
}

const tag = (event, name) => event.tags.find((t) => t[0] === name)?.[1]?.trim() ?? "";

// The note this one answers (NIP-10): marked "reply", else "root", else the last unmarked one.
function parent(event) {
  const tags = event.tags.filter((t) => t[0] === "e" && /^[0-9a-f]{64}$/.test(t[1]));
  const marked = (marker) => tags.find((t) => t[3] === marker);
  return (marked("reply") ?? marked("root") ?? tags.findLast((t) => !t[3]))?.[1] ?? "";
}

function article(event) {
  const published = Number(tag(event, "published_at"));
  return {
    slug: tag(event, "d"),
    title: tag(event, "title") || "Untitled",
    summary: tag(event, "summary"),
    image: tag(event, "image"),
    // A date in the future, or one that is no date, falls back to when this version was signed.
    published: published > 0 && published <= event.created_at ? published : event.created_at,
    markdown: event.content,
  };
}

export const isRelayUrl = (url) => URL.canParse(url ?? "") && new URL(url).protocol === "wss:";
