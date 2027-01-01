import { ARTICLE, Author, DELETION, NOTE, PROFILE, RELAY_LIST } from "./events.js";
import { readRelay } from "./relay.js";
import { Feed, Notes, showProfile, showStatus } from "./view.js";

const MAX_EXTRA_RELAYS = 4;
const normal = (url) => new URL(url).href;

function slugIn(address) {
  try {
    return decodeURIComponent(address.slice(1));
  } catch {
    return "";
  }
}

export async function start(window) {
  const { document } = window;
  const { pubkey, relays, sample } = document.body.dataset;
  const author = new Author(pubkey);
  const address = () => slugIn(window.location.hash);
  const feed =
    document.querySelector("[data-feed]") &&
    new Feed(document, (slug, open) => {
      // The address bar follows the post that was opened last, so it can be shared.
      if (open) window.history.replaceState(null, "", `#${encodeURIComponent(slug)}`);
      else if (address() === slug) window.history.replaceState(null, "", window.location.pathname);
    });
  const noteList = document.querySelector("[data-notes]") && new Notes(document);
  let state = "loading";
  let wanted = address();

  const show = () => {
    showProfile(document, author.profile());
    if (!feed) return;
    const articles = author.articles();
    feed.show(articles);
    if (wanted && feed.open(wanted)) wanted = "";

    let message = "";
    if (state === "loading") message = articles.length && !wanted ? "" : "Loading posts from Nostr…";
    else if (wanted && articles.length) message = "This post was not found.";
    else if (!articles.length) message = state === "failed" ? "The posts could not be loaded right now." : "No posts yet.";
    showStatus(document, message);

    if (!noteList) return;
    const notes = author.notes();
    noteList.show(notes);
    const empty = { loading: "Loading notes…", failed: "The notes could not be loaded right now.", ready: "No notes yet." };
    showStatus(document, notes.length ? "" : empty[state], "notes-status");
  };

  window.addEventListener("hashchange", () => {
    wanted = address();
    show();
  });
  show();

  let answered = false;
  if (sample) {
    const response = await fetch(sample).catch(() => null);
    answered = Boolean(response?.ok);
    if (answered) (await response.json()).forEach((event) => author.add(event));
  } else {
    const filters = [
      { authors: [pubkey], kinds: [PROFILE, RELAY_LIST] },
      { authors: [pubkey], kinds: [ARTICLE], limit: 200 },
      { authors: [pubkey], kinds: [DELETION], limit: 200 },
      { authors: [pubkey], kinds: [NOTE], limit: 100 },
    ];
    const read = (url) =>
      // Kept open, so that something published now appears without a reload.
      readRelay(url, filters, (event) => author.add(event), { onLive: show }).then((ok) => {
        answered ||= ok;
        show();
      });
    const first = new Set(relays.split(" ").map(normal));
    await Promise.all([...first].map(read));
    const extra = new Set(author.writeRelays().map(normal).filter((url) => !first.has(url)));
    await Promise.all([...extra].slice(0, MAX_EXTRA_RELAYS).map(read));
  }
  state = answered ? "ready" : "failed";
  show();
}

if (globalThis.document?.body?.dataset.pubkey) start(globalThis.window);
