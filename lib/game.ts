import { cooldownMinutes } from "./timing.ts";
import { identities, assignIdentities } from "./identities.ts";
import { deck } from "./deck.ts";
export type Card = {
  id: number;
  status: "active" | "completed" | "caught" | "skipped";
  people: string[];
  at?: number;
  free?: boolean;
  skipBonus?: boolean;
};
type Player = {
  alias?: string;
  id: string;
  name: string;
  token: string;
  cards: Card[];
};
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
// A skipped card stays in its owner's history but becomes available to others.
function reservedIds(g: Game) {
  return new Set(
    g.players.flatMap((p) =>
      p.cards.filter((c) => c.status !== "skipped").map((c) => c.id),
    ),
  );
}
function deal(g: Game, p: Player, points: number) {
  const used = reservedIds(g);
  for (const card of p.cards) used.add(card.id);
  const pool = deck.filter((d) => d.points === points && !used.has(d.id));
  const preferred = pool.filter((d) => d.phase === g.phase);
  const options = preferred.length ? preferred : pool.filter((d) => !d.phase);
  if (!options.length) return false;
  const id = options[Math.floor(Math.random() * options.length)].id;
  // Snapshot eligibility so removing a former player cannot change a score.
  const skipBonus = g.players.some(
    (other) =>
      other !== p &&
      other.cards.some((c) => c.id === id && c.status === "skipped"),
  );
  p.cards.push({
    id,
    skipBonus,
    status: "active",
    people: [],
  });
  return true;
}
function resolution(g: Game, p: Player, card: Card, skip: boolean) {
  const tier = deck[card.id].points;
  const free = skip && !p.cards.some((c) => c.status === "skipped" && c.free);
  const spent = p.cards.filter(
    (c) => deck[c.id].points === tier && c.status !== "active" && !c.free,
  ).length;
  return { free, replace: spent + Number(!free) < g.rounds };
}
function stepCount(g: Game) {
  return (
    2 * g.players.length +
    g.players.reduce(
      (count, p) =>
        count +
        p.cards.filter((c) => c.status === "completed" || c.status === "caught")
          .length,
      0,
    )
  );
}
function missionValue(card: Card) {
  return deck[card.id].points + Number(!!card.skipBonus);
}
function totalPoints(wins: Card[], catches: number) {
  return wins.reduce((sum, card) => sum + missionValue(card), catches);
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
      points: totalPoints(wins, catches),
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
      g.revealIndex = stepCount(g) ? 0 : null;
      g.finished = true;
      return;
    }
    if (g.finished && action === "nextReveal") {
      if (g.revealIndex == null || id !== g.revealIndex)
        return "The reveal moved. Refresh to continue.";
      g.revealIndex = id + 1 < stepCount(g) ? id + 1 : null;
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
      stepCount(g)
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
      assignIdentities(g);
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
      if (card.status === "skipped" && reservedIds(g).has(card.id))
        return "Another guest has already received this mission. It can’t be reopened.";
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
    assignIdentities(g);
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
  if (action === "completed") {
    const last = Math.max(
      0,
      ...p.cards.filter((c) => c.status === "completed").map((c) => c.at ?? 0),
    );
    const retryAfterMs = last + cooldownMinutes * 60_000 - Date.now();
    if (last && retryAfterMs > 0) return { retryAfterMs };
  }
  const { free, replace } = resolution(g, p, card, action === "skipped");
  if (action === "skipped" && value && value !== (free ? "free" : "paid"))
    return "Your skip allowance changed. Refresh and confirm again.";
  // Pick the replacement before committing so a failed deal cannot charge a skip.
  if (replace && !deal(g, p, deck[card.id].points))
    return "No eligible replacement at this difficulty. Your card and attempts are unchanged.";
  card.status = action;
  card.at = Date.now();
  card.people = people;
  card.free = free;
}
function rankedPlayers(g: Game) {
  const names = identities(g);
  const all = g.players.flatMap((x) => x.cards);
  return g.players
    .map((x, i) => {
      const catches = all.filter(
        (c) => c.status === "caught" && c.people.includes(x.id),
      ).length;
      const completed = x.cards.filter((c) => c.status === "completed");
      return {
        alias: names[i],
        id: x.id,
        name: x.name,
        catches,
        watched: all.filter(
          (c) => c.status === "completed" && c.people.includes(x.id),
        ).length,
        done: completed.length,
        score: totalPoints(completed, catches),
        cards: x.cards
          .filter(
            (c) =>
              !g.finished || c.status === "completed" || c.status === "caught",
          )
          .map((c) => ({
            ...deck[c.id],
            ...c,
            value: missionValue(c),
            skip: c.status === "active" ? resolution(g, x, c, true) : undefined,
          })),
      };
    })
    .sort((a, b) => b.score - a.score || a.alias.localeCompare(b.alias, "en"));
}

// The host, TV and phones all use this same sequence, including agents with
// no resolved missions. The winner is introduced last.
function sequence(players: ReturnType<typeof rankedPlayers>) {
  return [...players].reverse().flatMap((p) => [
    { kind: "guess" as const, alias: p.alias },
    { kind: "identity" as const, alias: p.alias, agent: p.name },
    ...p.cards.map((card) => ({
      kind: "mission" as const,
      alias: p.alias,
      agent: p.name,
      card,
    })),
  ]);
}

export function view(g: Game, token: string, host: boolean) {
  const ranked = rankedPlayers(g);
  const index = g.finished ? (g.revealIndex ?? null) : null;
  const steps = g.finished ? sequence(ranked) : [];
  const step = index === null ? undefined : steps[index];
  const mine = g.players.find((p) => p.token === token);
  const roster =
    host || mine || g.finished
      ? g.players
          .map(({ id, name }) => ({ id, name }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];
  const published = steps.slice(0, index ?? steps.length);
  const released = new Set(
    published.flatMap((s) => (s.kind === "mission" ? [s.card.id] : [])),
  );
  const known = new Set(
    published.filter((s) => s.kind === "identity").map((s) => s.alias),
  );
  // Guest ranking keys never match the real IDs used by the witness picker.
  const players = ranked.map((p) => {
    const self = mine?.id === p.id;
    const visible = host || known.has(p.alias);
    return {
      ...p,
      id: host ? p.id : p.alias,
      name: visible ? p.name : p.alias,
      cards: host
        ? p.cards
        : g.finished
          ? p.cards.filter((c) => released.has(c.id))
          : self
            ? p.cards
            : [],
    };
  });
  const me = players.find((_, i) => ranked[i].id === mine?.id)?.id;
  const stage =
    host && step
      ? step.kind === "mission"
        ? {
            kind: step.kind,
            agent: step.agent,
            alias: step.alias,
            title: step.card.title,
            description: step.card.description,
            bonusEarned:
              step.card.status === "completed" && !!step.card.skipBonus,
            caught: step.card.status === "caught",
            people: step.card.people
              .map((id) => roster.find((p) => p.id === id)?.name)
              .filter(Boolean),
          }
        : step
      : undefined;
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
    revealCount: steps.length,
    stage,
    roster,
    realName: mine?.name,
    players,
    me,
    phase: g.phase,
    finished: g.finished,
    rounds: g.rounds,
    host,
    phases,
    remaining: deck.length - reservedIds(g).size,
  };
}
export type State = ReturnType<typeof view>;
