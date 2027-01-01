// Markdown from relays to safe page content. HTML inside it is shown as text, as NIP-23 asks,
// and the result is sanitized again before it reaches the page.
import DOMPurify from "dompurify";
import { Marked } from "marked";

const HEADING_SHIFT = 2; // The article's title is an h2.
const escape = (html) => html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const marked = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => escape(text),
    heading({ tokens, depth }) {
      const level = Math.min(depth + HEADING_SHIFT, 6);
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>`;
    },
  },
});

const ALLOWED = {
  ALLOWED_TAGS: [
    "a", "blockquote", "br", "code", "del", "em", "h3", "h4", "h5", "h6", "hr", "img", "li", "ol",
    "p", "pre", "strong", "table", "tbody", "td", "th", "thead", "tr", "ul",
  ],
  ALLOWED_ATTR: ["alt", "href", "src", "start", "title"],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|nostr:)/i,
  RETURN_DOM_FRAGMENT: true,
};

export function render(document, markdown) {
  const fragment = DOMPurify(document.defaultView).sanitize(marked.parse(markdown), ALLOWED);
  for (const a of fragment.querySelectorAll("a")) {
    const href = a.getAttribute("href") ?? "";
    if (/^nostr:/i.test(href)) a.href = `https://njump.me/${href.slice("nostr:".length)}`;
    a.rel = "noopener noreferrer nofollow";
  }
  for (const img of fragment.querySelectorAll("img")) {
    if (!/^https:/i.test(img.getAttribute("src") ?? "")) img.remove();
    img.referrerPolicy = "no-referrer";
    img.loading = "lazy";
  }
  return fragment;
}

// The first paragraph with words in it, as plain text. Nothing in the post is loaded for this.
export function firstParagraph(document, markdown) {
  const purify = DOMPurify(document.defaultView);
  for (const token of marked.lexer(markdown)) {
    if (token.type !== "paragraph") continue;
    const text = purify.sanitize(marked.parser([token]), { ALLOWED_TAGS: [], RETURN_DOM_FRAGMENT: true }).textContent.trim();
    if (text) return text;
  }
  return "";
}
