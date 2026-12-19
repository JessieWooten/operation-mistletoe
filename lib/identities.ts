import { createHash } from "node:crypto";
import type { Game } from "./game.ts";

const aliases = [
  "🎅 Kringle",
  "🦌 Rudolph",
  "☃️ Frostbite",
  "🎄 Evergreen",
  "🍪 Gingerbread",
  "🎁 Tinsel",
  "🔔 Jingle",
  "🧦 Stocking",
  "🍬 Peppermint",
  "🛷 Sleigh",
  "⭐ Starbright",
  "🥛 Milk",
  "🥕 Carrot",
  "🕯️ Candlewick",
  "🌰 Chestnut",
];

// Existing sessions already have a random secret. Use it to make the same
// choice on concurrent reads, then persist the choice on the next write.
export function identities(g: Game) {
  const pool = aliases.filter(
    (name) => !g.players.some((p) => p.alias === name),
  );
  return g.players.map((p) => {
    if (p.alias) return p.alias;
    const seed = createHash("sha256")
      .update("identity:" + p.id + ":" + p.token)
      .digest()
      .readUInt32BE();
    return pool.splice(seed % pool.length, 1)[0];
  });
}
export function assignIdentities(g: Game) {
  const names = identities(g);
  g.players.forEach((p, i) => {
    p.alias = names[i];
  });
}
