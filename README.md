# Operation Mistletoe

Use Node 24 and pnpm. Run `pnpm install`, put a private `HOST_PASSWORD` in .env.local and start `pnpm dev`. The guest page is / and Mission Control is /host. Local sessions use .party.sqlite unless DATABASE_URL is provided.

## Host tonight

1. Import this project into Vercel. Connect a Neon Postgres database and verify that DATABASE_URL and a strong HOST_PASSWORD are set for production. Redeploy after changing variables. The first request creates the mistletoe table. Use a dedicated database or branch for previews so they cannot change the live party.
2. Open /host on the public production domain, choose one or two attempts per difficulty before anyone joins, then expand Display party QR and print. Test scanning with a phone on cellular. A localhost QR only works on the computer running the app.
3. Use a first name or nickname. Keep using the same browser. The guest cookie lasts 24 hours. Removing an agent deletes their results, including catch points they awarded. To correct a report, undo the latest result first.
4. Switch phases as the night progresses. Matching cards get priority on new deals. Active cards stay in place. Witnesses and accusations use the honor system. First skips are free while spare cards remain in that tier. A later skip consumes an attempt. No more than 15 players.
5. Begin the great reveal after White Elephant. This locks play and makes all completed and caught cards visible. Present the results from /host. Clear party permanently erases the game and returns to two attempts per tier.

## Development

Run `node --test lib/game.test.ts`, `pnpm lint` and `pnpm build`. The deck is in lib/deck.ts. Keep card order stable during a party because IDs use deck positions. One versioned JSON record stores the entire game. Writes retry on version conflicts. No OpenAI account or API key is used.
