# DineFlow Super Admin

A frontend-only multi-tenant administration demo built with React, Vite, JavaScript, and standard CSS. Tenant, billing, support, notification, audit, and platform settings data are stored locally in the browser.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`, then serve `dist/` from any static web host. `npm run preview` runs Vite's local production preview.

## Demo access

- Email: `admin@dineflow.com`
- Password: `DemoAdmin123!`

Use **System Settings → Reset all demo data** to restore the seed venues and records. Data is saved in browser `localStorage`; clearing site storage also clears the demo.

The optional `VITE_API_BASE_URL` environment variable marks the future REST API boundary. No backend or API calls are made by this demo. Production authentication must replace demo credentials with JWT sessions and server-side RBAC.
