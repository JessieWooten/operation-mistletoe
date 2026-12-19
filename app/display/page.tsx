"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { readScores } from "../actions";
import styles from "./screen.module.css";

export default function Display() {
  const [url, setUrl] = useState("");
  const [scores, setScores] =
    useState<Awaited<ReturnType<typeof readScores>>>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let closed = false,
      busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const next = await readScores();
        if (closed) return;
        if (next) setScores(next);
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
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const players = scores?.players ?? [];
  const split =
    players.length > 8 ? Math.ceil(players.length / 2) : players.length;
  const final = scores?.finished;
  const reveal = scores?.reveal;
  if (reveal)
    return (
      <main className={styles.screen}>
        <div className={styles.top}>
          <span>✦　The great reveal</span>
          <span>{offline ? "Reconnecting…" : scores?.round}</span>
        </div>
        <article
          key={reveal.number}
          className={styles.reveal}
          aria-live="polite"
        >
          <div className={styles.agent}>Agent {reveal.agent}</div>
          <h1>{reveal.title}</h1>
          <p>{reveal.description}</p>
          <div className={styles.outcome}>
            <strong>
              {reveal.caught ? "Caught!" : "Mission accomplished"}
            </strong>
            {reveal.people.length > 0 && (
              <div>
                {reveal.caught ? "Caught by" : "Witnessed by"}{" "}
                {reveal.people.join(", ")}
              </div>
            )}
          </div>
        </article>
        <div className={styles.bottom}>
          <span>Operation Mistletoe</span>
          <span>
            Mission {reveal.number} of {reveal.total}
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
            <div className={styles.columns}>
              {[0, split]
                .filter((start) => start < players.length)
                .map((start) => (
                  <ol key={start} start={start + 1}>
                    {players
                      .slice(start, start + split)
                      .map(({ name, score }, i) => {
                        const rank =
                          players.findIndex((p) => p.score === score) + 1;
                        return (
                          <li key={name} value={start + i + 1}>
                            <span className={styles.rank}>{rank}</span>
                            <span className={styles.name}>{name}</span>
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
        <span>Easy　+1　　Medium　+2　　Hard　+3　　Catch　+1</span>
      </div>
    </main>
  );
}
