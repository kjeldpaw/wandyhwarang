# Review standards

The software factory's automated review reads this file alongside `CLAUDE.md`
and `docs/adr/`. A PR fails review only for breaching a rule written in one of
them, or the ticket it closes.

Add a rule each time a human reviewer catches something the automated review missed.

## Checks

- `npm test` in `frontend/` must pass.
- `npm run build` in `frontend/` must pass.

## Rules

- Words follow member-service's `GLOSSARY.md`
  (https://github.com/kjeldpaw/member-service/blob/main/GLOSSARY.md), as
  `CLAUDE.md` says; avoid the words it lists under _Avoid_.
- Every UI text is a key in all three of `frontend/src/i18n/locales/{da,en,de}.json`.
- Keycloak and member-service settings are read only through `frontend/src/config.js`.
- A PR does not contradict an accepted ADR in `docs/adr/`. Changing a decision
  means a new ADR in the same PR.
