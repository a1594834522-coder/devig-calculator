# Devig Calculator Web (Next.js + Vercel)

A simple web tool to convert sportsbook odds into fair probabilities using **Shin** and **Power** models.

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
