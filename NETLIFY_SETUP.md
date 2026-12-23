# Netlify deployment

The frontend is published from `frontend/sivapyroparadise`. The root
`netlify.toml` routes `/api/*` to the Express app through a Netlify Function.

## Configure and deploy

1. Connect the repository to Netlify and deploy from the repository root.
   Leave the publish directory and functions directory configured by
   `netlify.toml`. Netlify installs root dependencies automatically.
2. In Netlify environment variables, set `MONGODB_URI` to the same MongoDB
   Atlas connection string used by your local backend if you want the same
   updates. Give it Functions runtime scope. Allow the relevant connection
   network access in Atlas.
3. Set a long, random `ADMIN_TOKEN_SECRET`. For a database without an admin
   account, set `ADMIN_USER` and a strong `ADMIN_PASS` to initialize it.
   Existing accounts retain their credentials. Rotate any default password.
   Do not commit credentials. Optional SMTP variables are listed in
   `backend/.env.example`.
4. Trigger a new deploy after setting the variables. Open
   `/api/health` and check that `dbConnected` is true, then open
   `/api/news/public` and check that `items` contains your active news cards.
5. Manage cards in `/admin.html`. The home page checks for updates every
   minute while the tab is visible. An empty list hides the bar.

If the endpoints return 503, check the function logs, connection string and
Atlas network access. If they return 404, confirm the latest deployment
includes the root configuration and function. If you previously hosted the
API elsewhere, ensure it and Netlify use the intended database.

## Local checks

Run `npm ci` at the repository root, then
`node --test backend/tests/netlify.test.js` for tests that need no database.
For local development, configure `backend/.env` and run `npm start`.
The existing database smoke test requires a configured database.
