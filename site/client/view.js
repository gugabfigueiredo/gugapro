// Puts a profile and articles on the page. Plain fields are only ever set as text.
import { neventEncode, npubEncode } from "nostr-tools/nip19";
import { describe } from "./square.js";
import { firstParagraph, render } from "./markdown.js";

const PAGE = 10;
const text = (value) => (typeof value === "string" ? value.trim() : "");
const isSecure = (url) => URL.canParse(url) && new URL(url).protocol === "https:";

function element(document, name, content, attributes = {}) {
  const el = document.createElement(name);
  el.append(content);
  return Object.assign(el, attributes);
}

function picture(document, src) {
  const img = document.createElement("img");
  img.alt = "";
  img.referrerPolicy = "no-referrer";
  img.src = src;
  return img;
}

function date(document, seconds) {
  const day = new Date(seconds * 1000);
  return element(document, "time", day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), {
    dateTime: day.toISOString(),
  });
}

export function showProfile(document, profile) {
  const box = document.querySelector("[data-profile]");
  if (!box || !profile) return;
  const about = text(profile.about);
  const p = box.querySelector("[data-about]");
  p.textContent = about;
  p.hidden = !about;
  const src = text(profile.picture);
  if (!isSecure(src) || box.querySelector("img")?.src === new URL(src).href) return;
  const img = picture(document, src);
  img.onload = () => box.querySelector("[data-avatar]").replaceChildren(img);
}

// The list of posts. Each shows its first paragraph and opens in place. A post that did not
// change keeps its element, so one being read stays open when a late relay adds another.
export class Feed {
  #posts = new Map();
  #articles = [];
  #count = PAGE;

  constructor(document, onToggle) {
    this.document = document;
    this.box = document.querySelector("[data-feed]");
    this.onToggle = onToggle;
  }

  show(articles) {
    this.#articles = articles;
    const shown = articles.slice(0, this.#count).map((article) => this.#post(article));
    if (articles.length > this.#count) {
      const more = element(this.document, "button", "Show more", { type: "button" });
      more.onclick = () => {
        this.#count += PAGE;
        this.show(this.#articles);
      };
      shown.push(more);
    }
    const now = [...this.box.children];
    if (shown.length !== now.length || shown.some((el, i) => el !== now[i])) this.box.replaceChildren(...shown);
  }

  // Opens one post and brings it into view. False when there is no such post.
  open(slug) {
    const index = this.#articles.findIndex((article) => article.slug === slug);
    if (index < 0) return false;
    if (index >= this.#count) {
      this.#count = index + 1;
      this.show(this.#articles);
    }
    const { el } = this.#posts.get(slug);
    el.open = true;
    this.#fill(slug);
    el.scrollIntoView();
    return true;
  }

  #post(article) {
    const version = JSON.stringify(article);
    const known = this.#posts.get(article.slug);
    if (known?.version === version) return known.el;

    const { document } = this;
    const el = document.createElement("details");
    const head = document.createElement("summary");
    head.append(element(document, "h2", article.title), date(document, article.published));
    const preview = firstParagraph(document, article.markdown) || article.summary;
    if (preview) head.append(element(document, "p", preview));
    el.append(head);
    this.#posts.set(article.slug, { version, el, article });
    el.addEventListener("toggle", () => {
      if (el.open) this.#fill(article.slug);
      this.onToggle(article.slug, el.open);
    });
    if (known?.el.open) {
      el.open = true;
      this.#fill(article.slug);
    }
    return el;
  }

  // The body is made when a post is first opened, so closed posts load no pictures.
  #fill(slug) {
    const { el, article } = this.#posts.get(slug);
    if (el.children.length > 1) return;
    const body = this.document.createElement("div");
    body.className = "body";
    if (isSecure(article.image)) body.append(picture(this.document, article.image));
    body.append(render(this.document, article.markdown));
    const close = element(this.document, "button", "Close", { type: "button" });
    close.onclick = () => {
      el.open = false;
      el.scrollIntoView({ block: "nearest" });
      el.querySelector("summary").focus({ preventScroll: true });
    };
    body.append(close);
    el.append(body);
  }
}

// Marks the weeks and months with Git activity on Nostr, on top of what GitHub shows.
export function showGitDays(document, activity, pubkey) {
  let any = false;
  for (const square of document.querySelectorAll("[data-board] [data-from]")) {
    const { from, days, count, name } = square.dataset;
    const first = Date.parse(from) / 86400_000;
    let nostr = 0;
    for (let day = first; day < first + Number(days); day++) nostr += activity.get(day) ?? 0;
    any ||= nostr > 0;
    square.classList.toggle("nostr", nostr > 0);
    square.title = describe(name, Number(count), nostr);
  }
  const key = document.querySelector("[data-nostr-key]");
  key.href = `https://njump.me/${npubEncode(pubkey)}`;
  key.hidden = !any;
}

const LINK = /\bhttps?:\/\/[^\s<>"]+|\bnostr:(?:npub|nprofile|note|nevent|naddr)1[a-z0-9]+/g;
const PICTURE = /\.(?:jpe?g|png|gif|webp|avif)$/i;

function link(document, href, label) {
  return element(document, "a", label, { href, rel: "noopener noreferrer nofollow" });
}

function linkFor(document, found) {
  if (found.startsWith("nostr:")) {
    const id = found.slice("nostr:".length);
    return link(document, `https://njump.me/${id}`, `${id.slice(0, 12)}…`);
  }
  const url = new URL(found);
  // A picture in a note stays a link: loading it would tell its host who visits this page.
  if (PICTURE.test(url.pathname)) return link(document, url.href, `Picture on ${url.hostname}`);
  const label = url.hostname + (url.pathname === "/" ? "" : url.pathname);
  return link(document, url.href, label.length > 40 ? `${label.slice(0, 39)}…` : label);
}

// Plain text with its web and Nostr addresses made into links.
function linked(document, value) {
  const out = document.createDocumentFragment();
  let end = 0;
  for (const match of value.matchAll(LINK)) {
    const found = match[0].replace(/[.,;:!?'")\]]+$/, "");
    if (!found.startsWith("nostr:") && !URL.canParse(found)) continue;
    out.append(value.slice(end, match.index), linkFor(document, found));
    end = match.index + found.length;
  }
  out.append(value.slice(end));
  return out;
}

const pageOf = (id) => `https://njump.me/${neventEncode({ id })}`;

function noteItem(document, note) {
  const li = document.createElement("li");
  const when = new Date(note.at * 1000);
  const time = element(
    document,
    "time",
    when.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }),
    { dateTime: when.toISOString() },
  );
  const head = element(document, "div", link(document, pageOf(note.id), time));
  // What was answered is someone else's text, so it is linked and not shown.
  if (note.replyTo) head.append(" · in reply to ", link(document, pageOf(note.replyTo), "this post"));
  li.append(head, element(document, "p", linked(document, note.text)));
  return li;
}

const NOTES = 20;

// The short notes. A note never changes, so each keeps its element.
export class Notes {
  #items = new Map();
  #count = NOTES;

  constructor(document) {
    this.document = document;
    this.box = document.querySelector("[data-notes]");
  }

  show(notes) {
    const shown = notes.slice(0, this.#count).map((note) => {
      if (!this.#items.has(note.id)) this.#items.set(note.id, noteItem(this.document, note));
      return this.#items.get(note.id);
    });
    const now = [...this.box.children];
    if (shown.length !== now.length || shown.some((el, i) => el !== now[i])) this.box.replaceChildren(...shown);
    const more = this.document.querySelector("[data-notes-more]");
    more.hidden = notes.length <= this.#count;
    more.onclick = () => {
      this.#count += NOTES;
      this.show(notes);
    };
  }
}

export function showStatus(document, message, name = "status") {
  const status = document.querySelector(`[data-${name}]`);
  if (!status) return;
  status.textContent = message;
  status.hidden = !message;
}
