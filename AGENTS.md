
## Backend
- Document logins are written only through the `api_upsert_document` database function (API key check + upsert in one call): keeps the external API fast and safe under simultaneous requests.
- Logic of an edge function that needs unit tests lives in a pure module beside its `index.ts` (no Deno or URL imports) and is tested from `src/test`: Vitest cannot load Deno entrypoints.
- End-user screens (/inicio, /carteira, /dados, /menu) read the signed-in document from localStorage `rg_session` through `useUserSession`; the profile photo comes from `photo_url` (set by the API) unless the user picked one on the device.
