import { deck } from "./deck.ts";
export type Card = {
  id: number;
  status: "active" | "completed" | "caught" | "skipped";
  people: string[];
  at?: number;
  free?: boolean;
};
type Player = { id: string; name: string; token: string; cards: Card[] };
export type Game = {
  players: Player[];
  phase: string;
  finished: boolean;
  awardIndex?: number | null;
  revealIndex?: number | null;
  rounds: number;
};
export const initial = (): Game => ({
  players: [],
  phase: "Arrival",
  finished: false,
  awardIndex: null,
  revealIndex: null,
  rounds: 2,
});
export type Command = {
  action: string;
  value?: string;
  id?: number;
  people?: string[];
};
export const phases = ["Arrival", "Games", "Dinner", "Exchange"];
function deal(g: Game, p: Player, points: number) {
  const used = new Set(g.players.flatMap((x) => x.cards.map((c) => c.id)));
  const pool = deck.filter((d) => d.points === points && !used.has(d.id));
  const preferred = pool.filter((d) => d.phase === g.phase);
  const options = preferred.length ? preferred : pool.filter((d) => !d.phase);
  if (!options.length) return false;
  p.cards.push({
    id: options[Math.floor(Math.random() * options.length)].id,
    status: "active",
    people: [],
  });
  return true;
}
function resultCount(g: Game) {
  return g.players.reduce(
    (count, p) =>
      count +
      p.cards.filter((c) => c.status === "completed" || c.status === "caught")
        .length,
    0,
  );
}
function awards(g: Game) {
  const cards = g.players.flatMap((p) => p.cards);
  const stats = g.players.map((p) => {
    const wins = p.cards.filter((c) => c.status === "completed");
    const caught = p.cards.filter((c) => c.status === "caught").length;
    const catches = cards.filter(
      (c) => c.status === "caught" && c.people.includes(p.id),
    ).length;
    return {
      name: p.name,
      silent: caught ? 0 : wins.length,
      catches,
      caught,
      witnessed: cards.filter(
        (c) => c.status === "completed" && c.people.includes(p.id),
      ).length,
      hard: wins.filter((c) => deck[c.id].points === 3).length,
      unique: new Set(wins.flatMap((c) => c.people)).size,
      points: catches + wins.reduce((sum, c) => sum + deck[c.id].points, 0),
    };
  });
  const categories = [
    [
      "silent",
      "Silent Night",
      "Missions completed without ever getting caught",
    ],
    ["catches", "The Grinch", "Agents caught, counting repeat catches"],
    ["witnessed", "Rudolph", "Missions witnessed"],
    ["caught", "Blown Cover", "Times caught"],
    ["hard", "Mission Impossible", "Hard missions completed"],
    [
      "unique",
      "Social Butterfly",
      "Different witnesses to successful missions",
    ],
    ["points", "Santa’s Most Valuable Agent", "Total points"],
  ] as const;
  return categories.flatMap(([key, title, description]) => {
    const value = Math.max(0, ...stats.map((p) => p[key]));
    return value
      ? [
          {
            title,
            description,
            value,
            winners: stats.filter((p) => p[key] === value).map((p) => p.name),
          },
        ]
      : [];
  });
}
export function mutate(
  g: Game,
  token: string,
  host: boolean,
  { action, value = "", id, people = [] }: Command,
) {
  const p = g.players.find((x) => x.token === token);
  if (host) {
    if (action === "end" && !g.finished) {
      g.revealIndex = resultCount(g) ? 0 : null;
      g.finished = true;
      return;
    }
    if (g.finished && action === "nextReveal") {
      if (g.revealIndex == null || id !== g.revealIndex)
        return "The reveal moved. Refresh to continue.";
      g.revealIndex = id + 1 < resultCount(g) ? id + 1 : null;
      if (g.revealIndex === null && awards(g).length) g.awardIndex = 0;
      return;
    }
    if (g.finished && action === "nextAward") {
      if (g.awardIndex == null || id !== g.awardIndex)
        return "Awards changed. Refresh to continue.";
      g.awardIndex = id + 1 < awards(g).length ? id + 1 : null;
      return;
    }
    if (
      g.finished &&
      g.awardIndex == null &&
      action === "replay" &&
      g.revealIndex == null &&
      resultCount(g)
    ) {
      g.revealIndex = 0;
      return;
    }
    if (action === "reset") {
      if (value !== "RESET") return "Type RESET to confirm.";
      Object.assign(g, initial());
      return;
    }
    if (action === "remove" && !g.finished) {
      g.players = g.players.filter((x) => x.id !== value);
      for (const player of g.players)
        for (const c of player.cards)
          c.people = c.people.filter((s) => s !== value);
      return;
    }
    if (action === "phase" && phases.includes(value) && !g.finished) {
      g.phase = value;
      return;
    }
    if (
      action === "rounds" &&
      !g.players.length &&
      ["1", "2"].includes(value)
    ) {
      g.rounds = Number(value);
      return;
    }
    if (action === "undo" && !g.finished) {
      const owner = g.players.find((x) => x.id === value);
      const card = owner?.cards.find((c) => c.id === id);
      if (!owner || !card) return "Card not found.";
      if (owner.cards.some((c) => c.at && card.at && c.at > card.at))
        return "Undo the most recent result first.";
      const next = owner.cards.find(
        (c) =>
          c.id !== id &&
          deck[c.id].points === deck[card.id].points &&
          c.status === "active",
      );
      if (next) owner.cards.splice(owner.cards.indexOf(next), 1);
      Object.assign(card, {
        status: "active",
        people: [],
        at: undefined,
        free: undefined,
      });
      return;
    }
  }
  if (g.finished) return "The party has ended.";
  if (action === "join") {
    if (p) return;
    const name = value.trim().replace(/\s+/g, " ");
    if (!name || name.length > 24) return "Enter a name up to 24 characters.";
    if (g.players.some((x) => x.name.toLowerCase() === name.toLowerCase()))
      return "Name taken. Try adding an initial.";
    if (g.players.length >= 15) return "All 15 spots are filled.";
    const player = { name, id: crypto.randomUUID(), token, cards: [] };
    g.players.push(player);
    for (const n of [1, 2, 3])
      if (!deal(g, player, n)) return "Deck exhausted. Ask the host for help.";
    return;
  }
  if (!p) return "Please join first.";
  const card = p.cards.find((c) => c.id === id);
  if (!card || card.status !== "active")
    return "This card has already been played.";
  if (action !== "completed" && action !== "caught" && action !== "skipped")
    return "Invalid move.";
  if (action === "skipped") people = [];
  else if (
    !Array.isArray(people) ||
    !people.length ||
    people.length > 15 ||
    new Set(people).size !== people.length ||
    people.some((s) => !g.players.some((x) => x.id === s && x !== p)) ||
    (action === "caught" && people.length !== 1)
  )
    return "Choose another guest.";
  if (
    action === "completed" &&
    p.cards.some(
      (c) => c.status === "completed" && Date.now() - (c.at ?? 0) < 300000,
    )
  )
    return "Wait five minutes between successful missions.";
  card.status = action;
  card.at = Date.now();
  card.people = people;
  const tier = deck[card.id].points;
  const same = p.cards.filter((c) => deck[c.id].points === tier);
  // Protect every guest's regular attempts even if all skips target one tier.
  const spare =
    deck.filter((d) => d.points === tier && !d.phase).length - 15 * g.rounds;
  const taken = g.players
    .flatMap((x) => x.cards)
    .filter((c) => c.free && deck[c.id].points === tier).length;
  card.free =
    action === "skipped" &&
    p.cards.filter((c) => c.status === "skipped").length === 1 &&
    taken < spare;
  if (same.filter((c) => !c.free).length < g.rounds) deal(g, p, tier);
}
export function view(g: Game, token: string, host: boolean) {
  const all = g.players.flatMap((x) => x.cards);
  const players = g.players
    .map((x) => {
      const catches = all.filter(
        (c) => c.status === "caught" && c.people.includes(x.id),
      ).length;
      const completed = x.cards.filter((c) => c.status === "completed");
      return {
        id: x.id,
        name: x.name,
        catches,
        watched: all.filter(
          (c) => c.status === "completed" && c.people.includes(x.id),
        ).length,
        done: completed.length,
        score: catches + completed.reduce((s, c) => s + deck[c.id].points, 0),
        cards:
          x.token === token || host || g.finished
            ? x.cards
                .filter(
                  (c) =>
                    !g.finished ||
                    c.status === "completed" ||
                    c.status === "caught",
                )
                .map((c) => ({ ...deck[c.id], ...c }))
            : [],
      };
    })
    .sort((a, b) => b.score - a.score);
  // Only release a card to guests once the host has moved past it on TV.
  const index = g.finished ? (g.revealIndex ?? null) : null;
  if (!host && index !== null) {
    let released = index;
    for (const player of players) {
      player.cards = player.cards.slice(0, released);
      released -= player.cards.length;
    }
  }
  const results = g.finished ? awards(g) : [];
  const awardIndex = g.awardIndex ?? null;
  return {
    awardIndex,
    awardCount: results.length,
    awards:
      index !== null
        ? []
        : awardIndex === null
          ? results
          : results.slice(0, awardIndex + Number(host)),
    revealIndex: index,
    revealCount: g.finished ? resultCount(g) : 0,
    players,
    me: g.players.find((x) => x.token === token)?.id,
    phase: g.phase,
    finished: g.finished,
    rounds: g.rounds,
    host,
    phases,
    remaining: deck.length - all.length,
  };
}
export type State = ReturnType<typeof view>;
