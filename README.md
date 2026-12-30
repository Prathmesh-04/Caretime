# Caretime

Online doctor appointment system built with Node.js, Express 5, SQLite (or MySQL 8), React 18 + HTM, and Bootstrap 5. Local academic demo; use fictional data only.

## Run

Requires Node.js 24 LTS.

```bash
npm ci
npm start
```

Windows: double-click `START.bat`. Open `http://127.0.0.1:3000`.

## Demo accounts

Default password for seeded accounts is `Demo@123` (override with `SEED_PASSWORD`):

| Role | Email |
| --- | --- |
| Patient | `patient@demo.test` |
| Doctor | `doctor@demo.test`, `doctor1@demo.test`, `doctor2@demo.test` |
| Admin | `admin@demo.test` |

## Tests

```bash
npm test
```

Runs `run-tests.js` (updates `Set-5-Results.csv`) and `verify.js` (API tests against in-memory SQLite).

## Environment variables

See `.env.example`. Do not commit `.env` or `*.sqlite` files. See `README.txt` for viva notes.

On Vercel, SQLite uses `/tmp/clinic.sqlite` by default so the demo can start. Vercel temporary storage is not persistent and may differ between function instances; use `MYSQL_URL` with a managed MySQL database if data must persist.
