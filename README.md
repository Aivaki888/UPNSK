# PlayGift — JavaScript migration

This branch adds HTML page versions and a Node.js/Express API. The browser-facing pages are served from `public/`; database operations and authentication run on the Node.js server. MySQL and the existing schema are retained.

## Requirements
- Node.js 20+
- MySQL 8+ or MariaDB 10+
- Database imported from `sql/schema.sql`

## Run on Windows
1. Install Node.js 20+: https://nodejs.org/
2. Start MySQL and import `sql/schema.sql` into the `giftshop` database.
3. Run `start.bat` (it creates `.env` from `.env.example` on first launch).
4. Check the MySQL credentials in `.env`.
5. Open http://127.0.0.1:8765

## HTML pages
The Node server serves the HTML pages in `public/`: `index.html`, `catalog.html`, `order.html`, `spin.html`, `quiz.html`, `wall.html`, `leaderboard.html`, `compare.html`, `guide.html`, `about.html`, `login.html`, `register.html`, `profile.html`, `certificates.html`, `verify.html`, `contact.html`, `favorites.html` and `print-certificate.html`.

## API implemented
- Authentication: register, login, logout, current user
- Designs and favorites
- Create, list and verify certificates
- Profile read/update
- Newsletter and contact submission
- Statistics, leaderboard, wall and random design spin

## Migration status
The HTML pages and shared JavaScript client are an initial migration layer, not yet verified as a complete one-to-one replacement for every legacy PHP workflow. Original PHP source files are retained in this branch as a safety reference; the Node server does not execute them. Some older PHP-only workflows still need feature-parity work and testing before the PHP files can safely be deleted.
