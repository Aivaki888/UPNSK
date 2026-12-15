# PlayGift — JavaScript migration

The `javascript-migration` branch contains the Node.js/Express migration scaffold for PlayGift. The existing MySQL database and schema are retained.

## Requirements
- Node.js 20+
- MySQL 8+ or MariaDB 10+
- Existing database schema from `sql/schema.sql`

## Run on Windows
1. Install Node.js 20 or newer: https://nodejs.org/
2. Start your MySQL server.
3. Run `start.bat`.
4. Configure the generated `.env` file if your MySQL credentials differ from the defaults.
5. Open http://127.0.0.1:8765

## Run manually
```bash
npm install
cp .env.example .env
npm start
```

## API currently implemented
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/designs`, `GET /api/designs/:id`
- `GET /api/favorites`, `POST /api/favorites/:designId/toggle`
- `POST /api/certificates`, `GET /api/certificates`, `GET /api/certificates/:code`
- `GET /api/profile`, `PATCH /api/profile`
- `POST /api/newsletter`, `POST /api/contact`
- `GET /api/stats`, `GET /api/leaderboard`, `GET /api/wall`, `GET /api/spin`

The original PHP pages are intentionally retained in this migration branch until their feature parity is completed and tested. Do not delete the old PHP implementation or switch production traffic yet.
