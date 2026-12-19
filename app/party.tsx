"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { PartyState as State, Move as Command } from "@/lib/rounds";
import { DecodedName } from "./decoded-name";
import { play } from "./actions";
const levels = ["", "Easy", "Medium", "Hard"];
export default function Party({ admin = false }: { admin?: boolean }) {
  const [s, set] = useState<State>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [tab, show] = useState("Missions"),
    [id, pick] = useState<number>(),
    [mode, choose] = useState("");
  const [ready, loaded] = useState(false),
    [url, link] = useState("");
  const briefing = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const revision = useRef<string | undefined>(undefined);
  const run = useCallback(
    async (cmd: Command) => {
      if (pending.current) return;
      pending.current = true;
      const read = cmd.action === "read";
      if (!read) {
        wait(true);
        warn("");
      }
      try {
        const r = await play({ ...cmd, revision: revision.current }, admin);
        if (r.error) {
          warn(r.error);
          return;
        }
        if (r.state?.revision !== revision.current) {
          revision.current = r.state?.revision;

          show("Missions");
          pick(undefined);
          choose("");
          warn("");
        }
        set(r.state);
        if (cmd.action === "join" && r.state?.me && !r.state.finished) {
          briefing.current?.showModal();
        } else if (!r.state?.me || r.state.finished) {
          briefing.current?.close();
        }
        if (!read) {
          pick(undefined);
          choose("");
          if (cmd.action === "completed")
            import("canvas-confetti").then((m) =>
              m.default({ disableForReducedMotion: true }),
            );
        }
      } catch {
        warn("Connection lost. Refresh and check your card.");
      } finally {
        loaded(true);
        wait(false);
        pending.current = false;
      }
    },
    [admin],
  );
  const revealing = s?.revealIndex != null || s?.awardIndex != null;
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void run({ action: "read" });
    };
    const hide = () => {
      if (document.hidden) {
        pick(undefined);
        choose("");
        show("Missions");
      } else refresh();
    };
    linkOrigin();
    function linkOrigin() {
      link(window.location.origin);
    }
    refresh();
    document.addEventListener("visibilitychange", hide);
    const timer = setInterval(refresh, revealing ? 3000 : 15000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [run, revealing]);
  const me = s?.players.find((p) => p.id === s.me);
  const name = (key: string) => s?.roster.find((p) => p.id === key)?.name;
  const all =
    s?.players.flatMap((p) =>
      p.cards.map((c) => ({ ...c, agent: p.name, key: p.id })),
    ) ?? [];
  const reveals = all.filter(
    (c) => c.status === "completed" || c.status === "caught",
  );
  const award = s?.awardIndex == null ? undefined : s.awards[s.awardIndex];
  const reveal = s?.stage;
  const card = me?.cards.find((c) => c.id === id && c.status === "active");
  const ranks = s?.players.map((p) => (
    <div className={p.id === s.me ? "row own-rank" : "row"} key={p.id}>
      <b>
        {s.players.findIndex((player) => player.score === p.score) + 1}.{" "}
        {p.alias}
        {s.finished && <> · {p.name}</>}
        {p.id === s.me ? " (you)" : ""}
      </b>
      <span>{p.score} pts</span>
    </div>
  ));
  const instructions = (
    <ol className="play-steps">
      <li>
        <h3>Pick a mission</h3>
        <p>
          Tap any seal. Finish undetected before the last gift opens tonight.
        </p>
      </li>
      <li>
        <h3>Claim your points</h3>
        <p>
          Tap <b>Mission complete</b>. Pick a witness by real name. They won’t
          be notified.
        </p>
        <p>
          Earn <b>+1 skip bonus</b> for completing a mission another agent
          skipped. Wait <b>5 minutes</b> between wins.
        </p>
      </li>
      <li>
        <h3>Catch an agent</h3>
        <p>
          Say <b>“That’s your mission!”</b> Guess the task before they finish.{" "}
          <b>2 guesses</b> per night.
        </p>
        <p>
          Caught? Name your catcher. They earn <b>1 point</b>.
        </p>
      </li>
      <li>
        <h3>Attempts & skips</h3>
        <p>
          {s?.rounds === 1 ? "One attempt" : "Two attempts"} per difficulty. You
          get <b>one free skip per round</b>. Use it on any difficulty. Later
          skips cost one attempt at that difficulty. If attempts remain, you’ll
          get a new mission at the same difficulty.
        </p>
      </li>
    </ol>
  );
  const rules = (
    <details>
      <summary>How to play</summary>
      {instructions}
    </details>
  );
  return (
    <main>
      <header>
        ✦ &nbsp; NORTH POLE &nbsp; · &nbsp; SECRET AFFAIRS &nbsp; ✦
      </header>
      {error && (
        <aside role="alert">
          {error}{" "}
          <button
            onClick={() => {
              warn("");
              run({ action: "read" });
            }}
          >
            Retry
          </button>
        </aside>
      )}
      {s && (
        <p>
          Current round · <b>{s.roundName}</b>
        </p>
      )}
      <fieldset key={s?.revision} disabled={busy}>
        {!ready ? (
          <p>Checking in…</p>
        ) : !s || (!admin && !me && !s.finished) ? (
          <section className="paper welcome">
            <div className="stamp">
              ★<br />
              NP
              <br />❄
            </div>
            <small>{admin ? "Host access" : "Classified invitation"}</small>
            <h1>
              {admin ? (
                "Mission Control"
              ) : (
                <>
                  Operation
                  <br />
                  <em>Mistletoe</em>
                </>
              )}
            </h1>
            <p>
              {admin
                ? "Enter the host password."
                : "Three secret missions. One Christmas party. Can you pull them off without getting caught?"}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run({
                  action: admin ? "login" : "join",
                  value: String(new FormData(e.currentTarget).get("value")),
                });
              }}
            >
              <label>
                {admin ? "Password" : "Your name"}
                <input
                  name="value"
                  required
                  maxLength={admin ? 128 : 24}
                  placeholder={admin ? "••••••" : "First name"}
                  aria-describedby={admin ? undefined : "name-hint"}
                  type={admin ? "password" : "text"}
                />
              </label>
              {!admin && (
                <p id="name-hint">
                  Use your real name. We’ll give you a secret codename.
                </p>
              )}
              <button className="red">
                {admin ? "Enter mission control" : "Get my missions  →"}
              </button>
            </form>
            {!admin && (
              <>
                <small>{s?.players.length ?? 0} agents recruited</small>
                {rules}
              </>
            )}
          </section>
        ) : admin ? (
          <section className="paper">
            <h2>Mission Control</h2>
            <a
              style={{ color: "var(--pine)", fontWeight: 700 }}
              href="/display"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open QR code and leaderboard ↗
            </a>
            <details>
              <summary>Manage rounds</summary>
              <p>
                Everyone follows the same QR code. Starting a round saves this
                one and gives everyone a fresh deck and scores. Players join
                again.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = String(
                    new FormData(e.currentTarget).get("round"),
                  ).trim();
                  if (
                    confirm(
                      "Start “" +
                        value +
                        "” for everyone and save the current round?",
                    )
                  )
                    run({ action: "startRound", value });
                }}
              >
                <label>
                  New round name
                  <input
                    required
                    name="round"
                    maxLength={32}
                    placeholder="Practice or Christmas party"
                  />
                </label>
                <button className="red">Start new round</button>
              </form>
              {s.saved.length > 0 && <small>Saved rounds</small>}
              {s.saved.map((r) => (
                <button
                  key={r.name}
                  onClick={() =>
                    confirm(
                      "Switch everyone to “" +
                        r.name +
                        "”? The current round will be saved.",
                    ) && run({ action: "switchRound", value: r.name })
                  }
                >
                  Switch to {r.name} · {r.count} players
                  {r.finished ? " · Finished" : ""}
                </button>
              ))}
            </details>
            {!s.finished ? (
              <>
                <p>
                  {s.players.length} agents · {s.remaining} available ·{" "}
                  {reveals.length} attempts
                </p>
                <label>
                  Attempts per tier
                  <select
                    disabled={!!s.players.length}
                    value={s.rounds}
                    onChange={(e) =>
                      run({ action: "rounds", value: e.target.value })
                    }
                  >
                    <option value="1">1 each · 3 total</option>
                    <option value="2">2 each · 6 total</option>
                  </select>
                </label>
                <label>
                  Prioritize new missions for
                  <select
                    value={s.phase}
                    onChange={(e) =>
                      run({ action: "phase", value: e.target.value })
                    }
                  >
                    {s.phases.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <details className="qr">
                  <summary>Display party QR</summary>
                  <h2>Operation Mistletoe</h2>
                  <p>Scan to receive your secret missions.</p>
                  <QRCodeSVG value={url} size={230} marginSize={4} />
                  <p>{url}</p>
                  <button onClick={() => print()}>Print sign</button>
                </details>
                {s.players.map((p) => (
                  <details key={p.id}>
                    <summary>
                      {p.name} · {p.done} completed · {p.score} pts
                    </summary>
                    <p>Secret identity · {p.alias}</p>
                    {p.cards
                      .filter((c) => c.status !== "active")
                      .map((c) => (
                        <button
                          key={c.id}
                          onClick={() =>
                            confirm(
                              "Reopen this assignment and withdraw its active replacement?",
                            ) && run({ action: "undo", id: c.id, value: p.id })
                          }
                        >
                          Undo {c.status} · {c.title}
                        </button>
                      ))}
                    <button
                      onClick={() =>
                        confirm("Delete this agent and their results?") &&
                        run({ action: "remove", value: p.id })
                      }
                    >
                      Remove {p.name}
                    </button>
                  </details>
                ))}
                <button
                  className="red"
                  onClick={() =>
                    confirm(
                      "Lock scores and start guessing identities on the party display?",
                    ) && run({ action: "end" })
                  }
                >
                  Begin the great reveal
                </button>
              </>
            ) : (
              <>
                <small>The great reveal</small>
                {award ? (
                  <>
                    <small>
                      Award {(s.awardIndex ?? 0) + 1} of {s.awardCount}
                    </small>
                    <h2>{award.title}</h2>
                    <p>{award.winners.join(", ")}</p>
                    <p>
                      {award.description} · {award.value}
                    </p>
                    <button
                      className="red"
                      onClick={() =>
                        run({
                          action: "nextAward",
                          id: s.awardIndex ?? undefined,
                        })
                      }
                    >
                      {s.awardIndex === s.awardCount - 1
                        ? "Show final standings"
                        : "Next award →"}
                    </button>
                  </>
                ) : reveal ? (
                  <>
                    <h2>{reveal.alias}</h2>
                    {reveal.kind !== "mission" ? (
                      <DecodedName key={s.revealIndex} name={reveal.agent} />
                    ) : (
                      <>
                        <h3>
                          {reveal.agent} · {reveal.title}
                        </h3>
                        <p>{reveal.description}</p>
                        {reveal.bonusEarned && <small>+1 skip bonus</small>}
                        <p>
                          {reveal.caught ? "Caught by" : "Witnessed by"}{" "}
                          {reveal.people.join(", ")}
                        </p>
                      </>
                    )}
                    <small>
                      On TV · {(s.revealIndex ?? 0) + 1} of {s.revealCount}
                    </small>
                    <button
                      onClick={() =>
                        run({
                          action: "nextReveal",
                          id: s.revealIndex ?? undefined,
                        })
                      }
                    >
                      {reveal.kind === "guess"
                        ? "Reveal identity"
                        : s.revealIndex === s.revealCount - 1
                          ? s.awardCount
                            ? "Begin awards"
                            : "Show final standings"
                          : "Next →"}
                    </button>
                  </>
                ) : (
                  <>
                    {ranks}
                    {s.revealCount > 0 && (
                      <button onClick={() => run({ action: "replay" })}>
                        Replay reveal
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            <details>
              <summary>Reset game</summary>
              <p>
                Permanently remove all {s.players.length} players, missions and
                scores from “{s.roundName}”? This restores all 108 cards, the
                Arrival phase and two attempts per tier. Saved rounds stay
                intact.
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = String(
                    new FormData(event.currentTarget).get("confirmation"),
                  );
                  run({ action: "reset", value });
                }}
              >
                <label>
                  Type RESET to confirm
                  <input
                    name="confirmation"
                    required
                    pattern="RESET"
                    autoComplete="off"
                    autoCapitalize="characters"
                  />
                </label>
                <button className="red" type="submit">
                  Reset current round
                </button>
              </form>
            </details>
            <button onClick={() => run({ action: "logout" })}>Sign out</button>
          </section>
        ) : s.finished ? (
          <section className="paper">
            {s.revealIndex !== null ? (
              <>
                <small>The great reveal</small>
                <h2>Watch the big screen</h2>
                <p>
                  Reveal {s.revealIndex + 1} of {s.revealCount}. Past reveals
                  appear below.
                </p>
              </>
            ) : s.awardIndex !== null ? (
              <>
                <small>Awards ceremony</small>
                <h2>Watch the big screen</h2>
                <p>
                  Award {s.awardIndex + 1} of {s.awardCount}
                </p>
              </>
            ) : (
              <>
                <small>Final standings</small>
                <h2>That’s a wrap!</h2>
                {ranks}
              </>
            )}
            {s.awards.map((a) => (
              <p key={a.title}>
                <b>{a.title}</b>
                <br />
                {a.winners.join(", ")}
                <br />
                {a.description} · {a.value}
              </p>
            ))}
            {reveals.map((c) => (
              <details key={c.id}>
                <summary>
                  {c.agent} · {c.title}
                </summary>
                <p>{c.description}</p>
                {c.status === "completed" && c.skipBonus && (
                  <small>+1 skip bonus</small>
                )}
                {c.status === "caught" ? "Caught" : "Seen"} by{" "}
                {c.people.map(name).join(", ")}
              </details>
            ))}
          </section>
        ) : (
          me && (
            <>
              <small>Your secret identity</small>
              <h2>{me.alias}</h2>
              <small>
                {me.score} points · {me.done} completed · {me.catches} catches
              </small>
              <nav>
                {["Missions", "History", "Rankings"].map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => {
                      show(t);
                      pick(undefined);
                      choose("");
                      warn("");
                    }}
                  >
                    {t}
                  </button>
                ))}
              </nav>
              {tab === "Rankings" ? (
                <section className="paper">{ranks}</section>
              ) : tab === "History" ? (
                <section className="paper">
                  <h2>Field notes</h2>
                  {!me.cards.some((c) => c.status !== "active") && (
                    <p>Your finished missions will appear here.</p>
                  )}
                  {me.cards
                    .filter((c) => c.status !== "active")
                    .map((c) => (
                      <details key={c.id}>
                        <summary>
                          {c.title} · {c.status}
                          {c.status === "skipped" &&
                            (c.free ? " (free)" : " (1 attempt)")}
                        </summary>
                        <p>{c.description}</p>
                        {c.status === "completed"
                          ? "+" +
                            c.value +
                            (c.skipBonus ? " (includes +1 skip bonus)" : "") +
                            " · Seen by "
                          : c.status === "caught"
                            ? "Caught by "
                            : ""}
                        {c.people.map(name).join(", ")}
                      </details>
                    ))}
                </section>
              ) : card ? (
                <section className="paper">
                  <small>
                    {levels[card.points]} · {card.value}{" "}
                    {card.value === 1 ? "pt" : "pts"}
                    {card.skipBonus && " · Includes +1 skip bonus"}
                  </small>
                  <h2>{card.title}</h2>
                  <p>{card.description}</p>
                  <button
                    onClick={() => {
                      pick(undefined);
                      choose("");
                    }}
                  >
                    Hide mission
                  </button>
                  {!mode ? (
                    <>
                      <button
                        className="red"
                        onClick={() => choose("completed")}
                      >
                        Mission complete
                      </button>
                      <button onClick={() => choose("caught")}>
                        I got caught
                      </button>
                      <button
                        className="plain"
                        onClick={() => choose("skipped")}
                      >
                        Skip mission
                      </button>
                    </>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        run({
                          action: mode,
                          value:
                            mode === "skipped"
                              ? card.skip?.free
                                ? "free"
                                : "paid"
                              : undefined,
                          id,
                          people: new FormData(e.currentTarget)
                            .getAll("people")
                            .map(String),
                        });
                      }}
                    >
                      <p>
                        {mode === "skipped" ? (
                          card.skip?.free ? (
                            <>
                              This is your <b>one free skip</b> this round.
                              You’ll get another {levels[card.points]} mission
                              without using an attempt.
                            </>
                          ) : card.skip?.replace ? (
                            <>
                              This costs{" "}
                              <b>one {levels[card.points]} attempt</b>. You’ll
                              get another {levels[card.points]} mission.
                            </>
                          ) : (
                            <>
                              This uses your{" "}
                              <b>last {levels[card.points]} attempt</b>. You
                              won’t get another {levels[card.points]} mission.
                            </>
                          )
                        ) : mode === "completed" ? (
                          "Who saw or heard you?"
                        ) : (
                          "Who caught you?"
                        )}
                      </p>
                      {mode !== "skipped" &&
                        (s.players.length === 1 ? (
                          <p>Waiting for another guest to join…</p>
                        ) : (
                          s.roster
                            .filter((p) => p.name !== s.realName)
                            .map((p) => (
                              <label className="person" key={p.id}>
                                <input
                                  type={
                                    mode === "caught" ? "radio" : "checkbox"
                                  }
                                  name="people"
                                  value={p.id}
                                />
                                {p.name}
                              </label>
                            ))
                        ))}
                      <button className="red">
                        {mode === "skipped"
                          ? "Confirm skip"
                          : "Confirm · " + mode}
                      </button>
                      <button type="button" onClick={() => choose("")}>
                        Cancel
                      </button>
                    </form>
                  )}
                </section>
              ) : (
                <>
                  {[1, 2, 3].map((n) => {
                    const c = me.cards.find(
                      (c) => c.points === n && c.status === "active",
                    );
                    return (
                      <button
                        key={n}
                        disabled={!c}
                        className="envelope"
                        onClick={() => pick(c?.id)}
                      >
                        <span className="seal">❄</span>
                        <strong>{levels[n]}</strong>
                        <small>
                          {c ? (
                            <>
                              {c.value} {c.value === 1 ? "pt" : "pts"} ·{" "}
                              {c.skipBonus ? "Skip bonus" : "Tap to open"}
                            </>
                          ) : (
                            "Finished"
                          )}
                        </small>
                      </button>
                    );
                  })}
                  {rules}
                </>
              )}
            </>
          )
        )}
      </fieldset>
      {!admin && (
        <dialog
          ref={briefing}
          className="paper briefing"
          aria-labelledby="briefing-title"
        >
          <h2 id="briefing-title">How to play</h2>
          <div className="instructions" tabIndex={0}>
            {instructions}
          </div>
          <div className="identity-card">
            <small>✦ Your secret codename ✦</small>
            <b>{me?.alias}</b>
            <span>Keep it secret. Find it in Rankings.</span>
          </div>
          <form method="dialog">
            <button className="red">Got it, show my missions</button>
          </form>
        </dialog>
      )}
      <footer>❄ &nbsp; Operation Mistletoe &nbsp; ❄</footer>
    </main>
  );
}
