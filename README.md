# Operation Mistletoe

Use Node 24 and pnpm. Run `pnpm install`, put a private `HOST_PASSWORD` in .env.local and start `pnpm dev`. The guest page is / and Mission Control is /host. Local sessions use .party.sqlite unless DATABASE_URL is provided.

## Secret identities

Each guest gets a unique emoji and codename. The rankings show codenames, with your own row highlighted. Pick witnesses and catchers by their real names. Hosts can expand a player in Mission Control to check their identity.

During the finale, let guests guess each codename before pressing **Reveal identity**. Use **Next** to show that agent’s resolved cards, then move to the next agent. Everyone gets a turn, starting with the lowest score. Final standings show both names.

## Single-game setup

Players wait two minutes between successful submissions. A blocked submission shows the time left and keeps the selected witnesses while the form stays open. The player must confirm again.

For practice, use a separate test database or reset the game before guests arrive. Reset permanently clears the current game.

**Future multi-event support** — Restore the round labels on guest, host and TV screens and the Manage rounds controls in Mission Control. The saved games and server actions in `lib/rounds.ts` are still available. See commit `7dc2595` for the previous UI.

## Host tonight

1. Import this project into Vercel. Connect a Neon Postgres database and verify that DATABASE_URL and a strong HOST_PASSWORD are set for production. Redeploy after changing variables. The first request creates the mistletoe table. Use a dedicated database or branch for previews so they cannot change the live party.
2. Open /host on the public production domain, choose one or two attempts per difficulty before anyone joins, then expand Display party QR and print. Test scanning with a phone on cellular. A localhost QR only works on the computer running the app.
3. Use a first name or nickname. Keep using the same browser. The guest cookie lasts 24 hours. Removing an agent deletes their results, including catch points they awarded. To correct a report, undo the latest result first.
4. Switch phases as the night progresses. Matching cards get priority on new deals. Active cards stay in place. Witnesses and accusations use the honor system. Each guest gets one free skip per round across all difficulties. Every later skip consumes an attempt at that difficulty. If attempts remain, the replacement is a different card of the same difficulty. Skipped cards return to the pool for other guests only. A guest who completes a reassigned card earns a single extra point, even if multiple guests skipped it. Skipping or getting caught earns no bonus. A host cannot undo a skip once the mission is in use by another guest. No more than 15 players.
5. Begin the great reveal after White Elephant. This locks play and starts the TV reveal on /display. Use Next in /host to advance. Phones get each card after it leaves the TV. Select Begin awards on the last card, use Next award to present each category, then Show final standings. Ties share an award and empty categories are skipped. To clear an active or finished game, expand **Reset game**, type `RESET` and select **Confirm reset**. This deletes the current players and results, restores the deck and returns to Arrival with two attempts per tier. Saved rounds and the QR link stay intact.

## Development

Run `node --test lib/*.test.ts`, `pnpm lint` and `pnpm build`. The deck is in lib/deck.ts. Keep card order stable during a party because IDs use deck positions. One versioned JSON record stores the entire game. Writes retry on version conflicts. No OpenAI account or API key is used.
