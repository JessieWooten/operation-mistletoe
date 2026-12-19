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
    round: "Round 1",
    finished: true,
    players: [
      { name: "Kit", score: 3 },
      { name: "Jo", score: 0 },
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
  assert.equal(scoreboard(data).reveal?.agent, "Jo");
  assert.deepEqual(scoreboard(data).reveal?.people, ["Kit"]);
  assert.equal(guest().length, 0);
  assert.ok(mutate(data, "Kit", false, { action: "nextReveal", id: 0 }));
  assert.equal(host("nextReveal", 0), undefined);
  assert.ok(host("nextReveal", 0));
  assert.equal(guest().length, 1);
  assert.equal(guest()[0].status, "completed");
  assert.equal(scoreboard(data).reveal?.caught, true);
  assert.deepEqual(scoreboard(data).reveal?.people, ["Jo"]);
  host("nextReveal", 1);
  assert.equal(guest().length, 2);
  assert.equal(scoreboard(data).reveal, undefined);
  host("replay");
  assert.equal(scoreboard(data).reveal?.number, 1);
  mutate(data, "", true, { action: "reset", value: "RESET" });
  host("end");
  assert.equal(scoreboard(data).reveal, undefined);
});
