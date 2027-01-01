// Checks the identity and prints what the build needs: pubkey, npub, relays.
import { readFileSync } from "node:fs";
import { decode } from "nostr-tools/nip19";
import { isRelayUrl } from "./client/events.js";

export function parse(raw) {
  if (/nsec1/i.test(raw)) throw new Error("this file holds a private key (nsec). Remove it, and treat that key as leaked if it was ever committed");
  const { npub, relays } = JSON.parse(raw);
  if (typeof npub !== "string" || !npub.startsWith("npub1")) throw new Error("npub is missing or not an npub");
  const pubkey = decode(npub).data;
  if (!Array.isArray(relays) || !relays.length || !relays.every(isRelayUrl)) throw new Error("relays must be a list of wss:// addresses");
  return { pubkey, npub, relays: relays.map((r) => new URL(r).href).join(" ") };
}

if (import.meta.main) {
  try {
    const { pubkey, npub, relays } = parse(readFileSync(process.argv[2], "utf8"));
    console.log([pubkey, npub, relays].join("\n"));
  } catch (error) {
    console.error(`${process.argv[2]}: ${error.message}`);
    process.exit(1);
  }
}
