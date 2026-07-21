# Development

## Local Setup

Install dependencies:

```bash
npm install
```

Run the local development server:

```bash
npm run dev
```

Then open the local URL shown by Next.js, usually `http://localhost:3000`.

## Verification

Run the pure logic tests:

```bash
npm test
```

Create a production build:

```bash
npm run build
```

The current app uses the Next.js App Router and can be deployed as a normal static/serverless Next.js site. The local prototype still works without backend environment variables. The revised v0.1 target requires Supabase Auth and Supabase Postgres so the owner can manage the current challenge across devices and visitors can view it from a public read-only link.

## Known Notes

`npm audit` currently reports 2 moderate dependency vulnerabilities. Do not run `npm audit fix --force` casually; it may introduce breaking dependency changes. Review the dependency tree before changing framework versions.

