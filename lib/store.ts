import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import type { PartyData as Game } from "./rounds.ts";
import { initial } from "./game.ts";

async function connect() {
  if (process.env.DATABASE_URL) {
    const db = drizzle(process.env.DATABASE_URL);
    await db.execute(
      sql`CREATE TABLE IF NOT EXISTS mistletoe (id int primary key, version int not null, body jsonb not null)`,
    );
    await db.execute(
      sql`INSERT INTO mistletoe VALUES (1,0,${JSON.stringify(initial())}::jsonb) ON CONFLICT DO NOTHING`,
    );
    return {
      async read() {
        return (
          await db.execute(sql`SELECT version,body FROM mistletoe WHERE id=1`)
        ).rows[0] as { version: number; body: Game };
      },
      async save(version: number, g: Game) {
        return (
          (
            await db.execute(
              sql`UPDATE mistletoe SET version=version+1,body=${JSON.stringify(g)}::jsonb WHERE id=1 AND version=${version}`,
            )
          ).rowCount === 1
        );
      },
    };
  }
  if (process.env.VERCEL) throw Error("Connect Neon and set DATABASE_URL.");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(".party.sqlite");
  db.exec("CREATE TABLE IF NOT EXISTS party (version integer,body text)");
  db.prepare(
    "INSERT INTO party SELECT 0,? WHERE NOT EXISTS(SELECT 1 FROM party)",
  ).run(JSON.stringify(initial()));
  return {
    async read() {
      const row = db.prepare("SELECT * FROM party").get()!;
      return {
        version: Number(row.version),
        body: JSON.parse(String(row.body)) as Game,
      };
    },
    async save(version: number, g: Game) {
      return (
        db
          .prepare("UPDATE party SET body=?,version=version+1 WHERE version=?")
          .run(JSON.stringify(g), version).changes === 1
      );
    },
  };
}
let connection: ReturnType<typeof connect> | undefined;
export async function update(
  change?: (g: Game) => string | { retryAfterMs: number } | undefined,
) {
  const db = await (connection ??= connect().catch((e) => {
    connection = undefined;
    throw e;
  }));
  for (let i = 0; i < 30; i++) {
    const { version, body } = await db.read();
    if (!change) return { body };
    const error = change(body);
    if (error) return { error };
    if (await db.save(version, body)) return { body };
  }
  return { error: "Party is busy. Try again." };
}
