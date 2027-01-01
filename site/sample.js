// Makes a sample profile and posts, signed with a key that is thrown away.
// Usage: node sample.js <file>. Prints pubkey and npub.
import { writeFileSync } from "node:fs";
import { npubEncode } from "nostr-tools/nip19";
import { finalizeEvent, generateSecretKey, getPublicKey } from "nostr-tools/pure";

const LONG = `This is a sample post, made up by the website. The list shows only this first paragraph, cut after four lines if it is longer than that, so that a visitor can tell what a post is about before opening it. Click anywhere on it to read the rest in place, and click the title again, or the button at the end, to close it. Several posts can be open at the same time, and the address bar always holds a link to the one opened last.

## A heading inside the post

Posts are written in Markdown, so they can have **bold** and *italic* text, [links](https://github.com/gugabfigueiredo/area21) and lists:

- one point
- another point
- and a last one

> A quote stands apart from the text around it.

### Code

Short code goes in a line, like \`mise run site\`. Longer code gets a block of its own:

\`\`\`go
func main() {
	fmt.Println("a sample line that is long enough to need scrolling on a narrow phone screen, not wrapping")
}
\`\`\`

| Column | Another |
|---|---|
| a table | with two rows |
| is possible | too |

HTML is not run. <b>This stays plain text.</b>
`;

const POSTS = [
  ["Sample: a longer post with headings, code and a table", "Open this one to see how a full post looks.", LONG],
  ["Sample: a short post", "A few lines are enough for some thoughts.", "This sample post is short.\n\nIt has two paragraphs."],
  ["Sample: a one-line post", "", "One line is fine too."],
  ["Sample: a post whose title is long enough that it has to continue on a second line in the list", "Long titles wrap.", "Nothing more to see here."],
  ...Array.from({ length: 10 }, (_, i) => [`Sample: older post ${10 - i}`, "Filler, so that the list is long enough to scroll.", "This is filler, so that the list is long enough to scroll."]),
];

const NOTES = [
  ["Sample note. Short everyday posts go in this column."],
  ["Sample reply. The post it answers is linked and not shown, because someone else wrote it.", "reply"],
  ["Sample note with a link: https://github.com/gugabfigueiredo/gg-stack"],
  ["Sample note with a picture: https://example.com/picture.jpg"],
  ["Short sample."],
  ...Array.from({ length: 25 }, (_, i) => [`Older sample note ${25 - i}, so that the column has something to scroll.`]),
];

const DAY = 86400;
const key = generateSecretKey();
const now = Math.floor(Date.now() / 1000);
const sign = (kind, content, created_at, tags = []) => finalizeEvent({ kind, content, created_at, tags }, key);

const events = [
  sign(0, JSON.stringify({ about: "Sample bio. The real one will come from my Nostr profile." }), now),
  ...POSTS.map(([title, summary, content], i) =>
    sign(30023, content, now - i * 9 * DAY, [["d", `sample-${POSTS.length - i}`], ["title", title], ["summary", summary]]),
  ),
  ...NOTES.map(([content, marker], i) =>
    sign(1, content, now - 600 - i * 0.6 * DAY, marker ? [["e", "a".repeat(64), "", marker]] : []),
  ),
  ...Array.from({ length: 12 }, (_, i) => sign(1617, `Sample patch ${i}`, now - i * i * 2 * DAY)),
];
writeFileSync(process.argv[2], JSON.stringify(events));
const pubkey = getPublicKey(key);
console.log(`${pubkey}\n${npubEncode(pubkey)}`);
