import assert from "node:assert/strict";
import { after, test } from "node:test";
import { JSDOM } from "jsdom";
import { npubEncode, nsecEncode } from "nostr-tools/nip19";
import { finalizeEvent, generateSecretKey, getPublicKey } from "nostr-tools/pure";
import { WebSocketServer } from "ws";
import { draw } from "../board.js";
import { parse } from "../config.js";
import { Author } from "./events.js";
import { start } from "./main.js";
import { readRelay } from "./relay.js";
import { render } from "./markdown.js";

const key = generateSecretKey();
const me = getPublicKey(key);
const sign = (kind, text, created_at = 1000, tags = [], by = key) =>
  JSON.parse(JSON.stringify(finalizeEvent({ kind, content: text, created_at, tags }, by)));

const servers = [];
after(() => servers.forEach((s) => { s.clients.forEach((c) => c.terminate()); s.close(); }));

// A relay that answers a REQ with the given messages, as they are.
async function relay(reply) {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  const sent = [];
  servers.push(server);
  server.on("connection", (socket) =>
    socket.on("message", (data) => {
      const message = JSON.parse(data);
      sent.push(message);
      if (message[0] === "REQ") reply(message[1]).forEach((m) => socket.send(typeof m === "string" ? m : JSON.stringify(m)));
    }));
  await new Promise((ready) => server.on("listening", ready));
  return { url: `ws://127.0.0.1:${server.address().port}`, sent };
}
const serving = (...events) => relay((id) => [...events.map((e) => ["EVENT", id, e]), ["EOSE", id]]);

const post = (slug, { at = 1000, title = slug, body = "text", by = key, tags = [] } = {}) =>
  sign(30023, body, at, [["d", slug], ["title", title], ...tags], by);

const page = (relays, hash = "") => new JSDOM(`<title>Site</title><body data-pubkey="${me}" data-relays="${relays.join(" ")}">
  <section data-profile><div data-avatar>GF</div><p data-about hidden></p></section>
  <p data-status></p><div data-feed></div>
  <p data-notes-status></p><ol data-notes></ol><button data-notes-more hidden></button></body>`, { url: `https://site.example/${hash}` }).window;
const open = async (window) => { window.Element.prototype.scrollIntoView = () => {}; await start(window); return window.document; };
const titles = (document) => [...document.querySelectorAll("details h2")].map((h) => h.textContent);
const status = (document) => document.querySelector("[data-status]").textContent;
const show = (...events) => { const a = new Author(me); events.forEach((e) => a.add(e)); return a.articles().map((x) => x.title); };

test("another author is not shown", () => {
  assert.deepEqual(show(post("theirs", { by: generateSecretKey() }), post("mine")), ["mine"]);
});

test("another author under my name is not shown", () => {
  assert.deepEqual(show({ ...post("forged", { by: generateSecretKey() }), pubkey: me }), []);
});

test("a changed post is not shown, and does not hide the real one", () => {
  const real = post("real");
  assert.deepEqual(show({ ...real, content: "changed", tags: [["d", "x"], ["title", "changed"]] }, real), ["real"]);
});

test("a bad signature is not shown", () => {
  assert.deepEqual(show({ ...post("x"), sig: post("y").sig }), []);
});

test("malformed events are ignored", () => {
  assert.deepEqual(show(null, 7, {}, { pubkey: me }, { ...post("x"), tags: "no" }, sign(30023, "no d tag")), []);
});

test("only long posts are shown, not everyday notes", () => {
  assert.deepEqual(show(sign(1, "a note"), post("a post")), ["a post"]);
});

test("an edited post shows its latest version only, in its first place", () => {
  const first = [["published_at", "10"]];
  const old = post("a", { at: 10, title: "old", tags: first });
  const edited = post("a", { at: 99, title: "edited", tags: first });
  assert.deepEqual(show(edited, old, post("b", { at: 50 })), ["b", "edited"]);
  assert.deepEqual(show(old, edited, post("b", { at: 50 })), ["b", "edited"]);
});

test("a strange publishing date falls back to the signing date", () => {
  const a = new Author(me);
  ["junk", "-5", "99999999999999"].forEach((d, i) => a.add(post(`p${i}`, { at: 7, tags: [["published_at", d]] })));
  assert.deepEqual(a.articles().map((x) => x.published), [7, 7, 7]);
});

test("a deleted post is left out, unless someone else deleted it or it was published again", () => {
  const address = (slug) => [["a", `30023:${me}:${slug}`]];
  const byId = post("by-id");
  assert.deepEqual(show(byId, post("by-id", { at: 1, title: "older version" }), sign(5, "", 2000, [["e", byId.id]])), []);
  assert.deepEqual(show(post("x"), sign(5, "", 2000, address("x"))), []);
  assert.deepEqual(show(post("x"), sign(5, "", 2000, address("x"), generateSecretKey())), ["x"]);
  assert.deepEqual(show(post("x", { at: 3000 }), sign(5, "", 2000, address("x"))), ["x"]);
});

test("the newest profile wins, and a broken one shows nothing", () => {
  const a = new Author(me);
  a.add(sign(0, '{"about":"new"}', 2));
  a.add(sign(0, '{"about":"old"}', 1));
  assert.equal(a.profile().about, "new");
  a.add(sign(0, "not json", 3));
  assert.equal(a.profile(), null);
});

test("only secure write relays are taken from the relay list", () => {
  const a = new Author(me);
  a.add(sign(10002, "", 1, [["r", "wss://both.example"], ["r", "wss://w.example", "write"], ["r", "wss://r.example", "read"], ["r", "ws://plain.example"], ["r", "junk"], ["r"]]));
  assert.deepEqual(a.writeRelays(), ["wss://both.example", "wss://w.example"]);
});

test("nothing in a post can run or load by itself", () => {
  const { document } = new JSDOM("<body></body>").window;
  const box = document.createElement("div");
  box.append(render(document, [
    "<script>alert(1)</script>", "a <img src=x onerror=alert(1)> b", "[x](javascript:alert(1))", "[y](data:text/html,hi)",
    "![p](http://plain.example/a.png)", "![q](data:image/png;base64,AA)", '[z](https://z.example "t\" onclick=alert(1)")',
    "<iframe src=https://f.example></iframe>", "<style>body{display:none}</style>",
  ].join("\n\n")));
  assert.equal(box.querySelector("script, img, iframe, style, [onerror], [onclick]"), null);
  assert.deepEqual([...box.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => !h.startsWith("https://")), []);
  assert.match(box.textContent, /<script>alert\(1\)<\/script>/);
});

test("Markdown becomes headings under the title, lists, code, links and pictures", () => {
  const { document } = new JSDOM("<body></body>").window;
  const box = document.createElement("div");
  box.append(render(document, "# One\n\n## Two\n\n- a\n\n`c<d`\n\n[n](nostr:npub1abc) ![p](https://p.example/a.png)"));
  assert.equal(box.querySelector("h3").textContent, "One");
  assert.equal(box.querySelector("h4").textContent, "Two");
  assert.equal(box.querySelector("li").textContent, "a");
  assert.equal(box.querySelector("code").textContent, "c<d");
  assert.equal(box.querySelector("a").href, "https://njump.me/npub1abc");
  assert.equal(box.querySelector("img").referrerPolicy, "no-referrer");
});

test("the page joins several relays, shows a post once, and survives broken ones", async () => {
  const shared = post("on both", { at: 5 });
  const good = await serving(shared, sign(0, '{"about":"hello <b>you</b>"}'));
  const other = await serving(shared, post("on one", { at: 4 }));
  const garbage = await relay((id) => ["{nonsense", "[]", "null", ["EVENT", id], ["EVENT", "else", post("wrong subscription")], ["EOSE", id]]);
  const refusing = await relay((id) => [["CLOSED", id, "blocked"]]);
  const document = await open(page([good.url, other.url, garbage.url, refusing.url, "ws://127.0.0.1:1"]));
  assert.deepEqual(titles(document), ["on both", "on one"]);
  assert.equal(document.querySelector("[data-about]").textContent, "hello <b>you</b>");
  assert.equal(status(document), "");
  assert.deepEqual([...new Set(good.sent.map((m) => m[0]))].filter((t) => t !== "REQ" && t !== "CLOSE"), []);
});

const tick = () => new Promise((done) => setTimeout(done, 20));

test("a closed post shows its first paragraph only, and loads nothing", async () => {
  const body = "# Heading\n\n![p](https://p.example/a.png)\n\nFirst *words* <b>.\n\nSecond.";
  const document = await open(page([(await serving(post("a", { body, tags: [["image", "https://p.example/cover.png"]] }))).url]));
  assert.equal(document.querySelector("summary p").textContent, "First words <b>.");
  assert.equal(document.querySelector("details").open, false);
  assert.equal(document.querySelector("details img"), null);
});

test("a post without a paragraph shows its summary", async () => {
  const document = await open(page([(await serving(post("a", { body: "- list", tags: [["summary", "about it"]] }))).url]));
  assert.equal(document.querySelector("summary p").textContent, "about it");
});

test("opening shows the whole post, closing restores the address", async () => {
  const window = page([(await serving(post("a b", { body: "one\n\n**two**" }), post("c"))).url]);
  const document = await open(window);
  const details = [...document.querySelectorAll("details")].find((d) => d.querySelector("h2").textContent === "a b");
  details.open = true;
  await tick();
  assert.equal(details.querySelector(".body strong").textContent, "two");
  assert.equal(window.location.hash, "#a%20b");
  details.querySelector(".body button").click();
  await tick();
  assert.equal(details.open, false);
  assert.equal(window.location.hash, "");
});

test("a link to a post opens it, even far down the list", async () => {
  const slug = "olá / mundo?";
  const newer = Array.from({ length: 12 }, (_, i) => post(`n${i}`));
  const server = await serving(post(slug, { at: 1, body: "the body" }), ...newer);
  const document = await open(page([server.url], `#${encodeURIComponent(slug)}`));
  const opened = [...document.querySelectorAll("details")].filter((d) => d.open);
  assert.deepEqual(opened.map((d) => d.querySelector("h2").textContent), [slug]);
  assert.equal(status(document), "");
});

test("a post being read stays open when a slower relay answers", async () => {
  const fast = await serving(post("reading"));
  let answer;
  const slow = await relay(() => []);
  servers.at(-1).on("connection", (socket) => socket.on("message", (data) => {
    const [type, id] = JSON.parse(data);
    if (type === "REQ") answer = () => [["EVENT", id, post("late", { at: 2000 })], ["EOSE", id]].forEach((m) => socket.send(JSON.stringify(m)));
  }));
  const window = page([fast.url, slow.url]);
  const done = open(window);
  while (!window.document.querySelector("details") || !answer) await tick();
  const reading = window.document.querySelector("details");
  reading.open = true;
  await tick();
  answer();
  const document = await done;
  assert.deepEqual(titles(document), ["late", "reading"]);
  assert.equal(document.querySelectorAll("details")[1], reading);
  assert.equal(reading.open, true);
});

test("an unknown or broken address says so and shows the list", async () => {
  const server = await serving(post("a"));
  assert.equal(status(await open(page([server.url], "#gone"))), "This post was not found.");
  const document = await open(page([server.url], "#%E0%A4%A"));
  assert.deepEqual([status(document), titles(document)], ["", ["a"]]);
});

test("with every relay down the page says so and keeps the rest", async () => {
  const document = await open(page(["ws://127.0.0.1:1"]));
  assert.equal(status(document), "The posts could not be loaded right now.");
  assert.equal(document.querySelector("[data-avatar]").textContent, "GF");
});

test("with no posts the page says so", async () => {
  assert.equal(status(await open(page([(await serving()).url]))), "No posts yet.");
});

test("a silent relay is given up on", async () => {
  const silent = await relay(() => []);
  assert.equal(await readRelay(silent.url, [{}], () => {}, { timeout: 100 }), false);
});

const noteTexts = (document) => [...document.querySelectorAll("[data-notes] p")].map((p) => p.textContent);

test("notes show my own notes and replies, newest first, apart from the blog", async () => {
  const gone = sign(1, "gone", 9);
  const id = "b".repeat(64);
  const server = await serving(
    sign(1, "older", 1), sign(1, "a reply", 3, [["e", id, "", "root"]]), post("an article"), gone, sign(5, "", 10, [["e", gone.id]]),
    sign(1, "mentions me", 5, [["p", me]], generateSecretKey()), { ...sign(1, "changed", 6), content: "forged" },
  );
  const document = await open(page([server.url]));
  assert.deepEqual(noteTexts(document), ["a reply", "older"]);
  assert.deepEqual(titles(document), ["an article"]);
  const heads = [...document.querySelectorAll("[data-notes] div")].map((d) => d.querySelectorAll("a").length);
  assert.deepEqual(heads, [2, 1]);
});

test("a note answers the right post", () => {
  const [a, b, c] = ["a", "b", "c"].map((x) => x.repeat(64));
  const answers = (...tags) => { const x = new Author(me); x.add(sign(1, "n", 1, tags)); return x.notes()[0].replyTo; };
  assert.equal(answers(["e", a, "", "root"], ["e", b, "", "reply"]), b);
  assert.equal(answers(["e", a, "", "root"], ["e", c, "", "mention"]), a);
  assert.equal(answers(["e", a], ["e", b]), b);
  assert.equal(answers(["e", c, "", "mention"]), "");
  assert.equal(answers(["e", "junk"]), "");
});

test("HTML in a note stays text, and only web addresses become links", async () => {
  const text = "<script>alert(1)</script> <img src=x onerror=alert(1)> javascript:alert(1) https://a.example/x). http:// https://p.example/a.png end";
  const document = await open(page([(await serving(sign(1, text))).url]));
  const p = document.querySelector("[data-notes] p");
  assert.equal(p.querySelector("script, img"), null);
  assert.deepEqual([...p.querySelectorAll("a")].map((a) => a.href), ["https://a.example/x", "https://p.example/a.png"]);
  assert.match(p.textContent, /^<script>alert\(1\)<\/script> <img.*Picture on p\.example end$/);
});

test("a note published while the page is open appears by itself", async () => {
  let publish;
  const server = await relay((id) => [["EVENT", id, sign(1, "first", 1)], ["EOSE", id]]);
  servers.at(-1).on("connection", (socket) => { publish = (e) => socket.send(JSON.stringify(["EVENT", "site", e])); });
  const document = await open(page([server.url]));
  publish(sign(1, "just now", 2));
  publish(sign(1, "not mine", 3, [], generateSecretKey()));
  await tick();
  await tick();
  assert.deepEqual(noteTexts(document), ["just now", "first"]);
});

test("more notes open in steps, and an empty or failed column says so", async () => {
  const many = await open(page([(await serving(...Array.from({ length: 25 }, (_, i) => sign(1, `n${i}`, i + 1)))).url]));
  const more = many.querySelector("[data-notes-more]");
  assert.deepEqual([noteTexts(many).length, more.hidden], [20, false]);
  more.click();
  assert.deepEqual([noteTexts(many).length, more.hidden], [25, true]);
  const text = (document) => document.querySelector("[data-notes-status]").textContent;
  assert.equal(text(await open(page([(await serving()).url]))), "No notes yet.");
  assert.equal(text(await open(page(["ws://127.0.0.1:1"]))), "The notes could not be loaded right now.");
});

const week = (date, ...counts) => ({
  contributionDays: counts.map((contributionCount, i) => ({ date: new Date(Date.parse(date) + i * 86400_000).toISOString().slice(0, 10), contributionCount })),
});
const weeks = [week("2026-02-22", 0, 0, 0, 0, 0, 3, 0), week("2026-03-01", 4, 0, 2, 0, 0, 0, 0), week("2026-03-08", 0), week("2026-03-15", 0), week("2026-03-22", 1)];
const at = (date) => Date.parse(`${date}T12:00:00Z`) / 1000;
const boardPage = (relays) => {
  const window = page(relays);
  window.document.querySelectorAll("[data-feed], [data-notes]").forEach((el) => el.remove());
  window.document.body.insertAdjacentHTML("beforeend", draw(weeks));
  return window;
};
const squares = (document, box) => [...document.querySelectorAll(`.${box} i`)].map((s) => `${s.className} ${s.title}`);

test("the Git activity shows GitHub by week and by month, without any script", () => {
  const { document } = new JSDOM(draw(weeks)).window;
  assert.deepEqual(squares(document, "weeks"), [
    "l3 Week of 22 February 2026: 3 on GitHub", "l4 Week of 1 March 2026: 6 on GitHub", "l0 Week of 8 March 2026: nothing public",
    "l0 Week of 15 March 2026: nothing public", "l2 Week of 22 March 2026: 1 on GitHub",
  ]);
  assert.deepEqual(squares(document, "months"), ["l2 February 2026: 3 on GitHub", "l4 March 2026: 7 on GitHub"]);
  assert.deepEqual([...document.querySelectorAll(".weeks small")].map((s) => s.textContent), ["Mar"]);
  assert.throws(() => draw([{ contributionDays: [{ date: '"><script>', contributionCount: 1 }] }]), /not a date/);
});

test("the Git activity adds my Git events from Nostr, and nothing else", async () => {
  const gone = sign(1617, "deleted patch", at("2026-03-16"));
  const server = await serving(
    sign(1617, "first day", at("2026-03-01")), sign(1618, "last day", at("2026-03-07")), sign(1621, "issue", at("2026-03-08")),
    sign(1, "a note", at("2026-03-22")), gone, sign(5, "", at("2026-03-23"), [["e", gone.id]]),
    sign(1617, "theirs", at("2026-03-22"), [], generateSecretKey()), sign(1617, "outside the year", 1),
  );
  const document = await open(boardPage([server.url]));
  assert.deepEqual(squares(document, "weeks").slice(1), [
    "l4 nostr Week of 1 March 2026: 6 on GitHub, 2 on Nostr", "l0 nostr Week of 8 March 2026: 1 on Nostr",
    "l0 Week of 15 March 2026: nothing public", "l2 Week of 22 March 2026: 1 on GitHub",
  ]);
  const key = document.querySelector("[data-nostr-key]");
  assert.deepEqual([key.hidden, key.href], [false, `https://njump.me/${npubEncode(me)}`]);
  assert.deepEqual(squares(document, "months"), ["l2 February 2026: 3 on GitHub", "l4 nostr March 2026: 7 on GitHub, 3 on Nostr"]);
  const kinds = server.sent.find((m) => m[0] === "REQ").slice(2).flatMap((f) => f.kinds);
  assert.equal(kinds.includes(1) || kinds.includes(30023), false);
});

test("with every relay down the Git activity keeps GitHub", async () => {
  const document = await open(boardPage(["ws://127.0.0.1:1"]));
  assert.equal(squares(document, "weeks")[1], "l4 Week of 1 March 2026: 6 on GitHub");
  assert.equal(document.querySelector("[data-nostr-key]").hidden, true);
});

test("long feeds open in steps", async () => {
  const many = await serving(...Array.from({ length: 15 }, (_, i) => post(`n${i}`, { at: i + 1 })));
  const document = await open(page([many.url]));
  assert.equal(titles(document).length, 10);
  document.querySelector("[data-feed] > button").click();
  assert.equal(titles(document).length, 15);
  assert.equal(document.querySelector("[data-feed] > button"), null);
});

test("the config takes an npub and secure relays only", () => {
  const relays = ["wss://relay.example"];
  const config = (value) => () => parse(JSON.stringify(value));
  assert.equal(config({ npub: npubEncode(me), relays })().pubkey, me);
  assert.throws(config({ npub: nsecEncode(key), relays }), /private key/);
  assert.throws(config({ npub: npubEncode(me), relays, note: nsecEncode(key) }), /private key/);
  assert.throws(config({ npub: me, relays }), /npub/);
  assert.throws(config({ npub: npubEncode(me), relays: ["ws://relay.example"] }), /wss/);
  assert.throws(config({ npub: npubEncode(me), relays: [] }), /wss/);
});
