---
status: accepted
date: 2026-12-30
---

# Opaque session tokens in an httpOnly cookie

## Context and Problem Statement

The web app and API share an origin through the nginx (or Vite) proxy. How should users stay signed
in, and how can API clients authenticate too?

## Decision Drivers

- Tokens must not be readable by page scripts (XSS should not steal sessions).
- Signing out, and expiring sessions, must take effect immediately.
- Scripts and tests should be able to call the API without a browser.

## Considered Options

- Opaque random token, stored hashed in a `sessions` table, sent as an httpOnly cookie or Bearer header
- Stateless JWT access token (+ refresh token)
- Server-side session store such as Redis

## Decision Outcome

Chosen option: **opaque tokens**: 32 random bytes, only the SHA-256 stored, sent as an httpOnly,
`SameSite=Lax` cookie (`Secure` behind HTTPS) or as `Authorization: Bearer`. Login and register are
rate limited; unknown emails are checked against a dummy bcrypt hash to keep timings similar.

### Consequences

- Good, because logout deletes the row and the session is gone; a database leak exposes no usable
  tokens.
- Good, because no extra infrastructure is needed.
- Bad, because every request does one indexed lookup; acceptable at this scale.
- Neutral: with JSON-only endpoints and `SameSite=Lax`, cross-site form posts cannot carry the
  cookie, so no separate CSRF token is used. Revisit if cross-site embedding is ever needed.
