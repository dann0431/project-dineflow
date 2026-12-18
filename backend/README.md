# DineFlow Backend Verification

## Install and run

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm start
```

Set `DATABASE_URL` to a Neon connection string and set a strong `JWT_SECRET`.

## Database setup

Run [schema.sql](db/schema.sql) and [seed.sql](db/seed.sql) once in the Neon SQL editor or with `psql`.

## PowerShell/curl checklist

```powershell
curl.exe http://localhost:5000/
curl.exe http://localhost:5000/api/health
curl.exe http://localhost:5000/api/menu
curl.exe http://localhost:5000/api/orders
curl.exe -X POST http://localhost:5000/api/orders `
  -H "Content-Type: application/json" `
  -d '{\"venue_id\":1,\"table_number\":\"04\",\"items\":[],\"total_etb\":0}'
```

## Render

Add `DATABASE_URL`, `PORT`, `JWT_SECRET`, and `CORS_ORIGINS` as Render environment variables. Generate a strong, unique Render `JWT_SECRET`; do not use the example value in production.
