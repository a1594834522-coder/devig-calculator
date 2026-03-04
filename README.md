# Devig Calculator Web (Next.js + Vercel)

A web toolkit for sportsbook pricing:

1. Manual odds -> fair probabilities via **Shin** and **Power**.
2. Pinnacle matchup fetch (`/matchups/{id}/markets/related/straight`) -> auto-structured markets with one-click devig probabilities.

## Local Run

```bash
cd web/devig-calculator
npm install
npm run dev
```

Open `http://localhost:3000`.

## Build / Test

```bash
npm test
npm run build
```

## Deploy to Vercel

1. Push repository to GitHub.
2. In Vercel, import this repo.
3. Set project root directory to `web/devig-calculator`.
4. Build command: `npm run build`.
5. Output: default Next.js output.

No environment variables are required.

## Notes

- Browser direct calls to Pinnacle guest endpoints can return `401` in some environments. This app uses a Next.js API proxy route (`/api/pinnacle/[matchupId]`) to improve reliability.
- The Pinnacle guest endpoint can expose many related markets (including special participant-based markets).
- Prices in Pinnacle payload are American odds and are converted to decimal before devig.
