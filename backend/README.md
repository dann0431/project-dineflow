# DineFlow Backend Verification

## Install and run

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm start
```

Set `DATABASE_URL` to a Neon connection string and set a strong `JWT_SECRET`.
On startup, the server runs `ensureSchema` against that database. It creates missing tables with `CREATE TABLE IF NOT EXISTS` and adds missing compatibility columns with `ADD COLUMN IF NOT EXISTS`, guarded by a shared promise and PostgreSQL advisory transaction lock. A legacy numeric `orders.user_id` is copied into `customer_id` when present. Existing rows are preserved; foreign-key validation is deferred if legacy values conflict. If initialization fails, the error is logged and the server does not begin listening.

## Database setup and migrations

Set `DATABASE_URL` to the same Neon branch used by the deployed Render API, then run:

```powershell
npm run migrate
```

The migration applies [schema.sql](db/schema.sql) and [seed.sql](db/seed.sql) in one transaction. Both scripts are idempotent and can be rerun safely. The root [database/schema.sql](../database/schema.sql) remains the original legacy schema; the backend migration adds the auth and normalized order-item tables and reconciles the legacy `venues` schema.
The startup initializer only creates missing tables; continue using the migration command when an existing installation needs schema updates or seed data.

## PowerShell/curl checklist

```powershell
curl.exe http://localhost:5000/
curl.exe http://localhost:5000/api/health
curl.exe http://localhost:5000/api/menu
curl.exe http://localhost:5000/api/orders

$email = "verification-$([guid]::NewGuid().ToString('N'))@example.com"
$session = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/register `
  -ContentType 'application/json' `
  -Body (@{ name = 'Verification'; email = $email; password = 'test-pass' } | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($session.token)" }
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/orders `
  -Headers $headers -ContentType 'application/json' `
  -Body (@{
    venue_id = 1
    table_number = '04'
    items = @(@{ name = 'Verification item'; quantity = 1; price_etb = 1 })
    total_etb = 1
  } | ConvertTo-Json -Depth 5)
```

The registration and order commands create test rows; remove them after verification if desired.

## Render

Add `DATABASE_URL`, `PORT`, `JWT_SECRET`, and `CORS_ORIGINS` as Render environment variables. Generate a strong, unique Render `JWT_SECRET`; do not use the example value in production.
