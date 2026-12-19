"use server";
import { cookies } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { update } from "@/lib/store";
import { applyMove, partyView, type Move } from "@/lib/rounds";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export async function play(cmd: Move, admin = false) {
  try {
    const jar = await cookies();
    const opts = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: !!process.env.VERCEL,
      path: "/",
      maxAge: 86400,
    };
    const pass = process.env.HOST_PASSWORD;
    const key = pass ? hash("host:" + pass) : "";
    if (cmd.action === "login") {
      if (!pass)
        return { error: "Set HOST_PASSWORD to enable Mission Control." };
      if (cmd.value !== pass) return { error: "Incorrect password." };
      jar.set("control", key, opts);
    }
    if (cmd.action === "logout") jar.delete("control");
    const host = !!admin && !!key && jar.get("control")?.value === key;
    if (admin && !host) return { login: true };
    const session = jar.get("agent")?.value || randomUUID();
    const token = hash(session);
    if (cmd.action === "join") jar.set("agent", session, opts);
    const result = await update(
      ["login", "read"].includes(cmd.action)
        ? undefined
        : (g) => applyMove(g, token, host, cmd),
    );
    if (!result.body) return { error: result.error };
    return { state: partyView(result.body, token, host) };
  } catch (e) {
    console.error(e);
    return {
      error:
        "Couldn’t reach party storage. Check the connection and try again.",
    };
  }
}
