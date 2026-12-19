import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, mutate, view } from "./game.ts";
import { deck } from "./deck.ts";
test("15 players can each play two cards per tier without duplicates", () => {
  const g = initial();
  assert.equal(deck.length, 108);
  for (let i = 0; i < 15; i++)
    assert.equal(
      mutate(g, String(i), false, { action: "join", value: String(i) }),
      undefined,
    );
  assert.ok(mutate(g, "extra", false, { action: "join", value: "extra" }));
  for (const p of g.players) {
    for (const c of p.cards)
      assert.equal(
        mutate(g, p.token, false, {
          action: "caught",
          id: c.id,
          people: [g.players.find((x) => x !== p)!.id],
        }),
        undefined,
      );
    for (const points of [1, 2, 3])
      assert.equal(
        p.cards.filter((c) => deck[c.id].points === points).length,
        2,
      );
  }
  assert.equal(
    new Set(g.players.flatMap((p) => p.cards.map((c) => c.id))).size,
    90,
  );
});
test("witness validation, secrecy, duplicate and cooldown protection, catches and reveal", () => {
  const g = initial();
  for (const value of ["A", "B"])
    mutate(g, value, false, { action: "join", value });
  const [a, b] = g.players;
  const cmd = { action: "completed", id: a.cards[2].id, people: [b.id] };
  assert.ok(mutate(g, "A", false, { ...cmd, people: [a.id] }));
  assert.equal(mutate(g, "A", false, cmd), undefined);
  assert.ok(mutate(g, "A", false, cmd));
  assert.ok(mutate(g, "A", false, { ...cmd, id: a.cards[0].id }));
  assert.equal(
    mutate(g, "A", false, { ...cmd, id: a.cards[0].id, action: "caught" }),
    undefined,
  );
  const state = view(g, "B", false);
  assert.deepEqual(
    state.players.map((p) => p.score),
    [3, 1],
  );
  assert.equal(state.players[0].cards.length, 0);
  assert.equal(state.players[1].watched, 1);
  mutate(g, "A", false, { action: "end" });
  assert.equal(g.finished, false);
  mutate(g, "", true, { action: "end" });
  assert.equal(view(g, "B", false).players[0].cards.length, 0);
  assert.ok(mutate(g, "A", false, { action: "skipped", id: a.cards[1].id }));
});
test("early skips cannot exhaust late guests' hands", () => {
  const g = initial();
  for (let i = 0; i < 15; i++) {
    const token = String(i);
    assert.equal(
      mutate(g, token, false, { action: "join", value: token }),
      undefined,
    );
    const p = g.players[i];
    for (const c of p.cards)
      mutate(g, token, false, { action: "skipped", id: c.id });
    assert.ok(p.cards.length >= 6 && p.cards.length <= 7);
  }
});

test("every player can skip the same tier for free, even on their last attempt", () => {
  for (const rounds of [1, 2])
    for (const tier of [1, 2, 3]) {
      const g = { ...initial(), rounds };
      for (let i = 0; i < 15; i++)
        assert.equal(
          mutate(g, String(i), false, { action: "join", value: String(i) }),
          undefined,
        );
      const active = (p: (typeof g.players)[number]) =>
        p.cards.find(
          (c) => c.status === "active" && deck[c.id].points === tier,
        )!;
      const finish = (p: (typeof g.players)[number]) =>
        assert.equal(
          mutate(g, p.token, false, {
            action: "caught",
            id: active(p).id,
            people: [g.players.find((x) => x !== p)!.id],
          }),
          undefined,
        );
      if (rounds === 2) g.players.forEach(finish);
      for (const p of g.players) {
        const card = active(p);
        assert.equal(
          mutate(g, p.token, false, {
            action: "skipped",
            id: card.id,
            value: "free",
          }),
          undefined,
        );
        assert.equal(card.free, true);
        assert.notEqual(active(p).id, card.id);
        assert.equal(new Set(p.cards.map((c) => c.id)).size, p.cards.length);
      }
      const reserved = g.players.flatMap((p) =>
        p.cards.filter((c) => c.status !== "skipped").map((c) => c.id),
      );
      assert.equal(new Set(reserved).size, reserved.length);
      assert.equal(view(g, "", true).remaining, 108 - reserved.length);
      g.players.forEach(finish);
      for (const p of g.players) assert.equal(active(p), undefined);
    }
});
test("one shared free skip, then paid skips only consume the selected tier", () => {
  const g = initial();
  mutate(g, "A", false, { action: "join", value: "Alex" });
  const p = g.players[0];
  const active = (tier: number) =>
    view(g, "A", false).players[0].cards.find(
      (c) => c.status === "active" && c.points === tier,
    );
  const skip = (tier: number, value: string) =>
    mutate(g, "A", false, { action: "skipped", id: active(tier)!.id, value });
  assert.deepEqual(active(1)?.skip, { free: true, replace: true });
  assert.equal(skip(1, "free"), undefined);
  assert.deepEqual(active(2)?.skip, { free: false, replace: true });
  const before = structuredClone(g);
  assert.ok(skip(2, "free"));
  assert.deepEqual(g, before);
  assert.equal(skip(2, "paid"), undefined);
  assert.deepEqual(active(2)?.skip, { free: false, replace: false });
  assert.equal(skip(2, "paid"), undefined);
  assert.equal(active(2), undefined);
  assert.ok(active(1) && active(3));
  assert.equal(p.cards.filter((c) => c.free).length, 1);
  assert.equal(view(g, "", true).remaining, 106);
  assert.equal(view(g, "A", false).players[0].score, 0);
});
test("a skipped phase card can go to another guest and cannot be reclaimed by undo", () => {
  const g = initial();
  mutate(g, "A", false, { action: "join", value: "Alex" });
  const p = g.players[0];
  const card = p.cards.find((c) => deck[c.id].phase === "Arrival")!;
  assert.equal(
    mutate(g, "A", false, { action: "skipped", id: card.id }),
    undefined,
  );
  assert.equal(
    mutate(g, "B", false, { action: "join", value: "Blair" }),
    undefined,
  );
  assert.ok(g.players[1].cards.some((c) => c.id === card.id));
  const before = structuredClone(g);
  assert.ok(mutate(g, "", true, { action: "undo", id: card.id, value: p.id }));
  assert.deepEqual(g, before);
});
test("no replacement leaves the player's card and free skip intact", () => {
  const g = initial();
  for (const value of ["Alex", "Blair"])
    mutate(g, value, false, { action: "join", value });
  const [a, b] = g.players;
  const card = a.cards[0];
  // Simulate a smaller deck by blocking every other easy card.
  for (const d of deck.filter(
    (d) =>
      d.points === 1 && d.id !== card.id && !b.cards.some((c) => c.id === d.id),
  ))
    b.cards.push({ id: d.id, status: "completed", people: [] });
  const before = structuredClone(g);
  assert.match(
    String(mutate(g, a.token, false, { action: "skipped", id: card.id })),
    /No eligible replacement/,
  );
  assert.deepEqual(g, before);
});

test("a repeated skip earns one bonus only for completion and undo restores eligibility", () => {
  const g = initial();
  const join = (name: string) => {
    assert.equal(
      mutate(g, name, false, { action: "join", value: name }),
      undefined,
    );
    return g.players.at(-1)!;
  };
  const a = join("Alex");
  const id = a.cards.find(
    (c) => deck[c.id].phase === "Arrival" && deck[c.id].points === 2,
  )!.id;
  const score = (token: string) => {
    const v = view(g, token, false);
    return v.players.find((p) => p.id === v.me)!.score;
  };
  assert.equal(mutate(g, a.token, false, { action: "skipped", id }), undefined);
  const b = join("Blair");
  assert.equal(mutate(g, b.token, false, { action: "skipped", id }), undefined);
  const c = join("Casey");
  const card = view(g, c.token, false)
    .players.flatMap((p) => p.cards)
    .find((x) => x.id === id)!;
  assert.equal(card.value, 3);
  assert.equal(card.points, 2);
  assert.equal(score(a.token), 0);
  assert.equal(score(b.token), 0);
  const report = { id, people: [a.id] };
  assert.equal(
    mutate(g, c.token, false, { ...report, action: "caught" }),
    undefined,
  );
  assert.equal(score(c.token), 0);
  assert.equal(score(a.token), 1);
  assert.equal(
    mutate(g, "", true, { action: "undo", value: c.id, id }),
    undefined,
  );
  assert.equal(
    mutate(g, c.token, false, { ...report, action: "completed" }),
    undefined,
  );
  assert.ok(mutate(g, c.token, false, { ...report, action: "completed" }));
  assert.equal(score(c.token), 3);
  assert.equal(score(a.token), 0);
  mutate(g, "", true, { action: "remove", value: b.id });
  mutate(g, "", true, { action: "remove", value: a.id });
  assert.equal(score(c.token), 3);
  mutate(g, "", true, { action: "end" });
  for (let i = 0; i < 2; i++)
    mutate(g, "", true, { action: "nextReveal", id: i });
  const stage = view(g, "", true).stage;
  assert.ok(stage?.kind === "mission" && stage.bonusEarned);
  mutate(g, "", true, { action: "nextReveal", id: 2 });
  while (g.awardIndex != null)
    mutate(g, "", true, { action: "nextAward", id: g.awardIndex });
  const awards = view(g, "", true).awards;
  assert.equal(awards.at(-1)?.value, 3);
  assert.equal(
    awards.some((x) => x.title === "Mission Impossible"),
    false,
  );
});

test("cooldown blocks only the same player's wins and expires at exactly two minutes", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const game = initial();
  for (const value of ["A", "B"])
    mutate(game, value, false, { action: "join", value });
  const [a, b] = game.players;
  const win = (n: number) =>
    mutate(game, "A", false, {
      action: "completed",
      id: a.cards[n].id,
      people: [b.id],
    });
  assert.equal(win(0), undefined);
  const before = structuredClone(game);
  assert.deepEqual(win(1), { retryAfterMs: 120000 });
  assert.deepEqual(game, before);
  assert.equal(
    mutate(game, "B", false, {
      action: "completed",
      id: b.cards[0].id,
      people: [a.id],
    }),
    undefined,
  );
  assert.equal(
    mutate(game, "A", false, { action: "skipped", id: a.cards[2].id }),
    undefined,
  );
  t.mock.timers.tick(119999);
  assert.deepEqual(win(1), { retryAfterMs: 1 });
  t.mock.timers.tick(1);
  assert.equal(win(1), undefined);
});
