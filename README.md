# JWT Inspector 🔐

**See what's inside any JWT — instantly.**

Paste any JSON Web Token and decode it right in your browser: header, payload, and every claim explained in plain English — plus a live expiry countdown and security warnings. No sign-up, no uploads, no API keys.

👉 **Live demo:** https://jwt-inspector-delta.vercel.app/

## What it does

- **Instant decoding** — paste a JWT and see its header and payload as pretty, syntax-highlighted JSON.
- **Claims in plain English** — every standard claim (`iss`, `sub`, `aud`, `exp`, `iat`, `nbf`, `jti`, `roles`, `scope`…) explained in one line, so you don't need to memorise the spec.
- **Live expiry countdown** — a ticking timer shows exactly how long until the token expires, with the issued / valid-from / expires timeline.
- **Security warnings** — flags `alg: none` tokens, expired or soon-to-expire tokens, tokens with no expiry, tokens that aren't valid yet, and sensitive-looking data (passwords, secrets, API keys) hiding inside the payload.
- **Test token builder** — generate an unsigned (`alg: none`) or demo-signed test token from your own payload JSON, for local testing.
- **Sample token** — one click loads a realistic demo token so you can explore without having one handy.
- **Private by design** — everything runs 100% client-side. Your tokens are never sent to any server. Only the issuer, algorithm and expiry of recently decoded tokens are remembered locally — never the token itself.

## Why it exists

JWTs look like random strings, but they are just base64 — anyone can decode them. Developers paste tokens into random websites every day to debug auth problems. JWT Inspector does that job properly: it explains what each claim means, warns you when something looks wrong, and never uploads your token anywhere.

## Tech stack

- [Next.js 14](https://nextjs.org/) (App Router) + React 18
- TypeScript
- Tailwind CSS
- Fully client-side — no backend, no API keys, no database

## Run it locally

```bash
npm install
npm run dev
# open http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

## License

MIT — free to use, share and improve.
