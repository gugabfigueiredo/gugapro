// Puts a profile and articles on the page. Plain fields are only ever set as text.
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

export function showStatus(document, message) {
  const status = document.querySelector("[data-status]");
  if (!status) return;
  status.textContent = message;
  status.hidden = !message;
}
