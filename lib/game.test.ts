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
