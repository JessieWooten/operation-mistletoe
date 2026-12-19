"use client";
import { useEffect, useState, useLayoutEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { DecodedName } from "../decoded-name";
import { readScores } from "../actions";
import styles from "./screen.module.css";

export default function Display() {
  const [url, setUrl] = useState("");
  const [scores, setScores] =
    useState<Awaited<ReturnType<typeof readScores>>>(null);
  const list = useRef<HTMLDivElement>(null);
  const [event, notify] = useState<{
    text: string;
    gains: Map<string, number>;
    key: number;
  }>();
  const positions = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const previous = positions.current;
    positions.current = new Map();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    list.current?.querySelectorAll("li").forEach((row) => {
      const name = row.dataset.agent!;
      const rect = row.getBoundingClientRect();
      positions.current.set(name, rect);
      const old = previous.get(name);
      if (old && (old.top !== rect.top || old.left !== rect.left)) {
        row.animate(
          [
            {
              transform:
                "translate(" +
                (old.left - rect.left) +
                "px," +
                (old.top - rect.top) +
                "px)",
            },
            { transform: "none" },
          ],
          { duration: 680, easing: "ease-out" },
        );
      }
    });
  }, [scores]);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let closed = false,
      busy = false;
    let last: typeof scores = null;
    let clear: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const next = await readScores();
        if (closed) return;
        if (next) {
          if (
            last?.activity &&
            next.activity &&
            last.activity.revision === next.activity.revision
          ) {
            const old = last.activity,
              now = next.activity;
            const prior = new Map(last.players.map((p) => [p.name, p.score]));
            const gains = new Map(
              next.players.map((p) => [
                p.name,
                p.score - (prior.get(p.name) ?? 0),
              ]),
            );
            const leader = next.players[0];
            const text =
              now.hard > old.hard
                ? "An agent completed a hard mission!"
                : now.caught > old.caught
                  ? "An agent got caught!"
                  : now.completed > old.completed
                    ? leader?.name !== last.players[0]?.name &&
                      leader.score > next.players[1]?.score
                      ? "Someone took the lead!"
                      : "Mission accomplished!"
                    : "";
            if (text) {
              clearTimeout(clear);
              notify({ text, gains, key: Date.now() });
              clear = setTimeout(() => notify(undefined), 4500);
            }
          } else notify(undefined);
          last = next;
          setScores(next);
        }
        setOffline(!next);
      } catch {
        if (!closed) setOffline(true);
      } finally {
        busy = false;
      }
    }
    const start = setTimeout(() => {
      setUrl(window.location.origin);
      void refresh();
    }, 0);
    const timer = setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      closed = true;
      clearTimeout(start);
      clearTimeout(clear);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const players = scores?.players ?? [];
  const split =
    players.length > 8 ? Math.ceil(players.length / 2) : players.length;
  const final = scores?.finished;
  const reveal = scores?.reveal;
  const award = scores?.award;
  if (award)
    return (
      <main className={styles.screen}>
        <div className={styles.top}>
          <span>✦　North Pole Awards</span>
          <span>{offline ? "Reconnecting…" : scores?.round}</span>
        </div>
        <article
          className={styles.reveal}
          key={award.number}
          aria-live="polite"
        >
          <div className={styles.agent}>✦　♛　✦</div>
          <h1>{award.title}</h1>
          <p>{award.description}</p>
          <div className={styles.outcome}>
            <strong
              className={award.winners.length > 4 ? styles.many : styles.winner}
            >
              {award.winners.join(", ")}
            </strong>
            <div>
              {award.value} {award.winners.length > 1 ? "each" : ""}
            </div>
          </div>
        </article>
        <div className={styles.bottom}>
          <span>Operation Mistletoe</span>
          <span>
            Award {award.number} of {award.total}
          </span>
        </div>
      </main>
    );
  if (reveal)
    return (
      <main className={styles.screen}>
        <div className={styles.top}>
          <span>✦　The great reveal</span>
          <span>{offline ? "Reconnecting…" : scores?.round}</span>
        </div>
        <article
          key={reveal.kind === "mission" ? reveal.number : reveal.alias}
          className={styles.reveal}
          aria-live="polite"
        >
          {reveal.kind !== "mission" ? (
            <>
              <div className={styles.agent}>
                {reveal.kind === "guess"
                  ? "Classified identity"
                  : "Identity revealed"}
              </div>
              <h1>{reveal.alias}</h1>
              <DecodedName key={reveal.number} name={reveal.agent} />
            </>
          ) : (
            <>
              <div className={styles.agent}>
                {reveal.alias} · {reveal.agent}
              </div>
              <h1>{reveal.title}</h1>
              <p>{reveal.description}</p>
              <div className={styles.outcome}>
                <strong>
                  {reveal.caught ? "Caught!" : "Mission accomplished"}
                </strong>
                {reveal.bonusEarned && <div>+1 skip bonus</div>}
                {reveal.people.length > 0 && (
                  <div>
                    {reveal.caught ? "Caught by" : "Witnessed by"}{" "}
                    {reveal.people.join(", ")}
                  </div>
                )}
              </div>
            </>
          )}
        </article>
        <div className={styles.bottom}>
          <span>Operation Mistletoe</span>
          <span>
            Reveal {reveal.number} of {reveal.total}
          </span>
        </div>
      </main>
    );
  return (
    <main className={styles.screen}>
      <div className={styles.top}>
        <span>✦　North Pole　 /　 Secret Affairs</span>
        <span role="status">
          {offline
            ? "Reconnecting…"
            : scores
              ? final
                ? "Final results"
                : "● Live"
              : "Connecting…"}
        </span>
      </div>
      <div className={styles.panels}>
        <section className={styles.invite}>
          <h1>
            Operation <em>Mistletoe</em>
          </h1>
          {url && (
            <a className={styles.code} href={url}>
              <QRCodeSVG
                value={url}
                marginSize={4}
                size={480}
                level="M"
                title="Open Operation Mistletoe"
              />
            </a>
          )}
          <h2>
            {final
              ? "Scan for results"
              : players.length >= 15
                ? "Scan to return"
                : "Scan to join"}
          </h2>
          <div>
            {final
              ? "The great reveal"
              : players.length >= 15
                ? "All 15 spots are taken"
                : "Get your secret missions"}
          </div>
        </section>
        <section className={styles.board}>
          <div className={styles.round}>{scores?.round}</div>
          <h2>{final ? "Final standings" : "Leaderboard"}</h2>
          {players.length ? (
            <div className={styles.columns} ref={list}>
              {[0, split]
                .filter((start) => start < players.length)
                .map((start) => (
                  <ol key={start} start={start + 1}>
                    {players
                      .slice(start, start + split)
                      .map(({ name, score, realName }, i) => {
                        const rank =
                          players.findIndex((p) => p.score === score) + 1;
                        return (
                          <li
                            key={name}
                            data-agent={name}
                            value={start + i + 1}
                            className={
                              (event?.gains.get(name) ?? 0) > 0
                                ? styles.gained
                                : undefined
                            }
                          >
                            <span className={styles.rank}>
                              {rank === 1 && score > 0 ? "♛" : rank}
                            </span>
                            <span className={styles.name}>
                              {name}
                              {realName && (
                                <span className={styles.realName}>
                                  {realName}
                                </span>
                              )}
                            </span>
                            {(event?.gains.get(name) ?? 0) > 0 && (
                              <span key={event?.key} className={styles.bonus}>
                                +{event?.gains.get(name)}
                              </span>
                            )}
                            <b>{score}</b>
                          </li>
                        );
                      })}
                  </ol>
                ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <div aria-hidden="true">❄</div>
              {scores
                ? final
                  ? "No scores this round"
                  : "Waiting for the first agent…"
                : offline
                  ? "Trying to reconnect…"
                  : "Loading scores…"}
            </div>
          )}
        </section>
      </div>
      <div className={styles.bottom}>
        <span>
          {players.length} {players.length === 1 ? "agent" : "agents"}
        </span>
        {event ? (
          <span className={styles.notice} role="status" key={event.key}>
            {event.text}
          </span>
        ) : (
          <span>Easy　+1　　Medium　+2　　Hard　+3　　Catch　+1</span>
        )}
      </div>
    </main>
  );
}
