import { initial, mutate, view, type Game, type Command } from "./game.ts";

// Keep the active game at the top level so existing parties need no migration.
type Saved = { name: string; game: Game };
export type PartyData = Game & {
  roundName?: string;
  revision?: string;
  saved?: Saved[];
};
export type Move = Command & { revision?: string };
function current(data: PartyData): Saved {
  const { players, phase, finished, rounds } = data;
  return {
    name: data.roundName ?? "Round 1",
    game: {
      players,
      phase,
      finished,
      rounds,
      awardIndex: data.awardIndex ?? null,
      revealIndex: data.revealIndex ?? null,
    },
  };
}
export function applyMove(
  data: PartyData,
  token: string,
  host: boolean,
  cmd: Move,
) {
  if (cmd.revision !== (data.revision ?? "original"))
    return "The round changed. Refresh to see the current game.";
  if (cmd.action === "startRound" || cmd.action === "switchRound") {
    if (!host) return "Host access required.";
    const active = current(data);
    const saved = data.saved ?? [];
    const name = cmd.value?.trim().replace(/\s+/g, " ");
    if (!name || name.length > 32)
      return "Use a round name up to 32 characters.";
    let next: Saved;
    if (cmd.action === "startRound") {
      if (
        [active, ...saved].some(
          (r) => r.name.toLowerCase() === name.toLowerCase(),
        )
      )
        return "That round already exists.";
      next = { name, game: { ...initial(), rounds: data.rounds } };
    } else {
      const found = saved.find((r) => r.name === name);
      if (!found) return "Round not found.";
      next = found;
    }
    Object.assign(data, next.game, {
      awardIndex: next.game.awardIndex ?? null,
      revealIndex: next.game.revealIndex ?? null,
      roundName: next.name,
      revision: crypto.randomUUID(),
      saved: [active, ...saved.filter((r) => r !== next)],
    });
    return;
  }
  const error = mutate(data, token, host, cmd);
  if (!error && host && cmd.action === "reset")
    data.revision = crypto.randomUUID();
  return error;
}
export function partyView(data: PartyData, token: string, host: boolean) {
  return {
    ...view(data, token, host),
    roundName: data.roundName ?? "Round 1",
    revision: data.revision ?? "original",
    saved: host
      ? (data.saved ?? []).map((r) => ({
          name: r.name,
          count: r.game.players.length,
          finished: r.game.finished,
        }))
      : [],
  };
}
export type PartyState = ReturnType<typeof partyView>;

// Project only public fields, even after the reveal or on a host's device.
export function scoreboard(data: PartyData) {
  const { players, revealIndex, revealCount, awardIndex, awardCount, awards } =
    view(data, "", true);
  const currentCard =
    revealIndex === null
      ? undefined
      : players.flatMap((p) =>
          p.cards.map((card) => ({ agent: p.name, card })),
        )[revealIndex];
  const card = currentCard?.card;
  const reveal =
    currentCard && card && revealIndex !== null
      ? {
          number: revealIndex + 1,
          total: revealCount,
          agent: currentCard.agent,
          title: card.title,
          description: card.description,
          caught: card.status === "caught",
          people: card.people
            .map((id) => players.find((p) => p.id === id)?.name)
            .filter(Boolean),
        }
      : undefined;
  return {
    reveal,
    award:
      awardIndex === null
        ? undefined
        : { ...awards[awardIndex], number: awardIndex + 1, total: awardCount },
    activity: data.finished
      ? undefined
      : {
          revision: data.revision ?? "original",
          completed: players.reduce((n, p) => n + p.done, 0),
          caught: players.reduce((n, p) => n + p.catches, 0),
          hard: players
            .flatMap((p) => p.cards)
            .filter((c) => c.status === "completed" && c.points === 3).length,
        },
    round: data.roundName ?? "Round 1",
    finished: data.finished,
    players: players.map(({ name, score }) => ({ name, score })),
  };
}
