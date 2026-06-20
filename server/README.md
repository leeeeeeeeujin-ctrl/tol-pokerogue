# TOL PokeRogue Server

Small PokeRogue-compatible API backed by PostgreSQL/Supabase.

Local secrets belong in `server/.env.local`; do not commit them.

Required env:

```env
DATABASE_URL=postgresql://...
SERVER_PORT=8001
GAME_URL=http://localhost:8000
```

Run locally:

```sh
cd server
npm install
npm run migrate
npm start
```
