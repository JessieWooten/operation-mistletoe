import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, mutate } from "./game.ts";
import { applyMove, partyView, scoreboard, type PartyData } from "./rounds.ts";

test("a legacy game survives a new round, stale submissions and a switch back", () => {
  let data: PartyData = initial();
  for (const value of ["Alex", "Sam"])
    mutate(data, value, false, { action: "join", value });
  mutate(data, "Alex", false, {
    action: "completed",
    id: data.players[0].cards[2].id,
    people: [data.players[1].id],
  });
  const old = partyView(data, "Alex", false);
  const start = {
    action: "startRound",
    value: "Tonight",
    revision: old.revision,
  };
  assert.ok(applyMove(data, "Alex", false, start));
  assert.equal(applyMove(data, "", true, start), undefined);
  data = JSON.parse(JSON.stringify(data));
  const live = partyView(data, "Alex", false);
  assert.equal(live.remaining, 108);
  assert.equal(live.me, undefined);
  assert.deepEqual(live.players, []);
  assert.deepEqual(live.saved, []);
  assert.ok(
    applyMove(data, "Alex", false, {
      action: "join",
      value: "Alex",
      revision: old.revision,
    }),
  );
  assert.equal(
    applyMove(data, "Alex", false, {
      action: "join",
      value: "Alex",
      revision: live.revision,
    }),
    undefined,
  );
  assert.equal(partyView(data, "Alex", false).players[0].score, 0);
  assert.equal(
    applyMove(data, "", true, {
      action: "switchRound",
      value: "Round 1",
      revision: live.revision,
    }),
    undefined,
  );
  const back = partyView(data, "Alex", false);
  assert.deepEqual(back.players, old.players);
  assert.notEqual(back.revision, old.revision);
});
test("finished rounds can be saved, restored and cleared independently", () => {
  const data: PartyData = initial();
  data.finished = true;
  data.rounds = 1;
  const host = (action: string, value: string) =>
    applyMove(data, "", true, {
      action,
      value,
      revision: data.revision ?? "original",
    });
  assert.equal(host("startRound", "Practice"), undefined);
  assert.equal(data.finished, false);
  assert.equal(data.rounds, 1);
  assert.ok(host("startRound", "practice"));
  assert.equal(host("switchRound", "Round 1"), undefined);
  assert.equal(data.finished, true);
  assert.equal(host("reset", "RESET"), undefined);
  assert.equal(data.saved?.[0].name, "Practice");
});

test("only a confirmed host reset clears live play and invalidates old submissions", () => {
  const data: PartyData = {
    ...initial(),
    roundName: "Practice",
    phase: "Games",
    rounds: 1,
  };
  for (const value of ["Sam", "Alex"])
    mutate(data, value, false, { action: "join", value });
  mutate(data, "Sam", false, {
    action: "completed",
    id: data.players[0].cards[0].id,
    people: [data.players[1].id],
  });
  const before = structuredClone(data);
  const reset = { action: "reset", value: "RESET", revision: "original" };
  assert.ok(applyMove(data, "Sam", false, reset));
  assert.ok(applyMove(data, "", true, { ...reset, value: "" }));
  assert.deepEqual(data, before);
  assert.equal(applyMove(data, "", true, reset), undefined);
  const fresh = partyView(data, "Sam", false);
  assert.equal(fresh.roundName, "Practice");
  assert.equal(fresh.remaining, 108);
  assert.equal(fresh.phase, "Arrival");
  assert.equal(fresh.rounds, 2);
  assert.equal(fresh.finished, false);
  assert.deepEqual(fresh.players, []);
  const join = { action: "join", value: "Sam", revision: fresh.revision };
  assert.equal(applyMove(data, "Sam", false, join), undefined);
  assert.ok(applyMove(data, "", true, reset));
  assert.equal(data.players.length, 1);
});

test("public display only returns ranked names and points even after reveal", () => {
  const data: PartyData = initial();
  for (const value of ["Jo", "Kit"])
    mutate(data, value, false, { action: "join", value });
  mutate(data, "Kit", false, {
    action: "completed",
    id: data.players[1].cards[2].id,
    people: [data.players[0].id],
  });
  data.finished = true;
  assert.deepEqual(scoreboard(data), {
    reveal: undefined,
    award: undefined,
    activity: undefined,
    round: "Round 1",
    finished: true,
    players: [
      { name: data.players[1].alias, realName: "Kit", score: 3 },
      { name: data.players[0].alias, realName: "Jo", score: 0 },
    ],
  });
});

test("TV shows one card, phones get only previous cards, host advances exactly once", () => {
  const data: PartyData = initial();
  for (const value of ["Jo", "Kit"])
    mutate(data, value, false, { action: "join", value });
  const [a, b] = data.players;
  mutate(data, "Jo", false, {
    action: "completed",
    id: a.cards[2].id,
    people: [b.id],
  });
  mutate(data, "Kit", false, {
    action: "caught",
    id: b.cards[0].id,
    people: [a.id],
  });
  const guest = () =>
    partyView(data, "Kit", false).players.flatMap((p) => p.cards);
  const host = (action: string, id?: number) =>
    mutate(data, "", true, { action, id });
  host("end");
  const guess = scoreboard(data).reveal;
  assert.equal(guess?.kind, "guess");
  assert.equal(guess?.alias, b.alias);
  assert.equal(guess?.agent, undefined);
  assert.equal(guest().length, 0);
  assert.ok(mutate(data, "Kit", false, { action: "nextReveal", id: 0 }));
  assert.equal(host("nextReveal", 0), undefined);
  assert.ok(host("nextReveal", 0));
  assert.equal(scoreboard(data).reveal?.agent, "Kit");
  host("nextReveal", 1);
  const caught = scoreboard(data).reveal;
  assert.ok(caught?.kind === "mission");
  assert.equal(caught.caught, true);
  assert.deepEqual(caught.people, ["Jo"]);
  assert.equal(guest().length, 0);
  host("nextReveal", 2);
  assert.equal(guest().length, 1);
  assert.equal(guest()[0].status, "caught");
  assert.equal(scoreboard(data).reveal?.kind, "guess");
  host("nextReveal", 3);
  assert.equal(scoreboard(data).reveal?.agent, "Jo");
  host("nextReveal", 4);
  const success = scoreboard(data).reveal;
  assert.ok(success?.kind === "mission");
  assert.deepEqual(success.people, ["Kit"]);
  host("nextReveal", 5);
  assert.equal(guest().length, 2);
  assert.equal(scoreboard(data).reveal, undefined);
  assert.equal(scoreboard(data).award?.title, "Silent Night");
  assert.equal(partyView(data, "Kit", false).awards.length, 0);
  assert.ok(mutate(data, "Kit", false, { action: "nextAward", id: 0 }));
  assert.ok(host("nextAward", 1));
  for (let i = 0; i < 7; i++) {
    assert.equal(scoreboard(data).award?.number, i + 1);
    assert.equal(host("nextAward", i), undefined);
  }
  assert.equal(scoreboard(data).award, undefined);
  assert.equal(partyView(data, "Kit", false).awards.length, 7);
  host("replay");
  assert.equal(scoreboard(data).reveal?.number, 1);
  mutate(data, "", true, { action: "reset", value: "RESET" });
  host("end");
  assert.equal(scoreboard(data).reveal, undefined);
});
test("awards share ties, skip empty categories, and survive switching rounds", () => {
  const data: PartyData = initial();
  for (const value of ["Jo", "Kit"])
    mutate(data, value, false, { action: "join", value });
  for (const p of data.players)
    mutate(data, p.token, false, {
      action: "completed",
      id: p.cards[0].id,
      people: [data.players.find((x) => x !== p)!.id],
    });
  assert.equal(scoreboard(data).activity?.completed, 2);
  assert.equal(scoreboard(data).award, undefined);
  mutate(data, "", true, { action: "end" });
  for (const id of [0, 1, 2, 3, 4, 5])
    mutate(data, "", true, { action: "nextReveal", id });
  assert.equal(scoreboard(data).award?.total, 4);
  assert.deepEqual(scoreboard(data).award?.winners, ["Jo", "Kit"]);
  applyMove(data, "", true, {
    revision: "original",
    action: "startRound",
    value: "Party",
  });
  assert.equal(scoreboard(data).award, undefined);
  applyMove(data, "", true, {
    revision: data.revision,
    action: "switchRound",
    value: "Round 1",
  });
  assert.equal(scoreboard(data).award?.number, 1);
});

test("legacy guests get unique stable aliases and a separate real-name witness list", () => {
  const data: PartyData = initial();
  for (let i = 0; i < 15; i++)
    mutate(data, "session" + i, false, { action: "join", value: "Person" + i });
  for (const p of data.players) delete p.alias;
  const before = structuredClone(data);
  const live = scoreboard(data);
  assert.deepEqual(data, before);
  assert.equal(new Set(live.players.map((p) => p.name)).size, 15);
  assert.equal(JSON.stringify(live).includes("Person"), false);
  const guest = partyView(data, "session0", false);
  assert.equal(guest.realName, "Person0");
  assert.equal(guest.roster.length, 15);
  assert.equal(guest.players.filter((p) => p.cards.length).length, 1);
  for (const player of guest.players) {
    assert.equal(player.name, player.alias);
    assert.ok(!guest.roster.some((w) => w.id === player.id));
  }
  const host = partyView(data, "", true);
  assert.equal(guest.me, host.players.find((p) => p.name === "Person0")?.alias);
  const removed = data.players[0].id;
  mutate(data, "", true, { action: "remove", value: removed });
  const after = partyView(data, "", true);
  for (const p of after.players)
    assert.equal(p.alias, host.players.find((q) => q.id === p.id)?.alias);
});
test("agents without results get a guessing screen and an identity reveal", () => {
  const data = initial();
  mutate(data, "guest", false, { action: "join", value: "Casey" });
  mutate(data, "", true, { action: "end" });
  assert.equal(scoreboard(data).reveal?.kind, "guess");
  mutate(data, "", true, { action: "nextReveal", id: 0 });
  assert.equal(scoreboard(data).reveal?.agent, "Casey");
  mutate(data, "", true, { action: "nextReveal", id: 1 });
  assert.equal(scoreboard(data).players[0].realName, "Casey");
  assert.equal(scoreboard(data).award, undefined);
});
