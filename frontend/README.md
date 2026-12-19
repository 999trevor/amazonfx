# AmazonFX frontend

The responsive React Router app is organized by responsibility:

- `app/routes/` — public landing page and authenticated dashboard route
- `app/components/` — dashboard, layout, auth/profile, and course UI
- `app/data/` — sample content used by the dashboard preview
- `app/lib/` — shared API configuration
- `app/types.ts` — frontend domain types

Run `npm run dev` from this folder. The public home page is `/`; signed-in members continue to `/dashboard`. Social links shown on the public landing page are managed in the admin panel. During development, `/api` requests use the Vite proxy to reach `http://localhost:4000`. In production, API requests default to the site's origin; configure `VITE_API_URL` to the public HTTPS API origin when the API is hosted separately. Do not set it to `localhost` for a deployed build, because that refers to each visitor's device.

Build and type-check with `npm run build` and `npm run typecheck`.
