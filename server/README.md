# TOL PokeRogue Server

Small PokeRogue-compatible API backed by PostgreSQL/Supabase.

Local secrets belong in `server/.env.local`; do not commit them.

Required env:

```env
DATABASE_URL=postgresql://...
SERVER_PORT=8001
GAME_URL=http://localhost:8000
CHAT_RETAIN_MESSAGES=300
```

Run locally:

```sh
cd server
npm install
npm run migrate
npm start
```

Vercel deployment:

- Set `DATABASE_URL` in the Vercel project environment.
- Set `DATABASE_SSL=1`.
- Set frontend `VITE_SERVER_URL=/api` for same-project deployments.
- Chat keeps only the latest `CHAT_RETAIN_MESSAGES` messages. The default is `300`.
