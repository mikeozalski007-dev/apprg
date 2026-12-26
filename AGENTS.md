
## Backend
- Document logins are written only through the `api_upsert_document` database function (API key check + upsert in one call): keeps the external API fast and safe under simultaneous requests.
- Logic of an edge function that needs unit tests lives in a pure module beside its `index.ts` (no Deno or URL imports) and is tested from `src/test`: Vitest cannot load Deno entrypoints.
- End-user screens (/inicio, /carteira, /dados, /menu) read the signed-in document from localStorage `rg_session` through `useUserSession`; the profile photo comes from `photo_url` (set by the API) unless the user picked one on the device.
- receive-rg answers first and, in the background, saves files plus the data the caller sent; whatever of name/birth date/mother/birthplace is missing is read from the PDF or images by the AI gateway (`receive-rg/extractor.ts`, model slug generated types in `supabase/functions/_shared/ai-gateway`): keeps the API fast.
- Phone, e-mail and address of the end user are kept on the device (localStorage `rg_contact_<cpf>`), like the profile photo: end users have no account to save them to.
