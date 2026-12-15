# DineFlow — Smart Restaurant & Cafe Ordering System

**Scan. Order. Enjoy.**

DineFlow is a full-stack restaurant and cafe order, payment verification, and kitchen display management system designed to streamline table-side ordering and kitchen operations.

---

## Project Structure

```text
dineflow-Final/
├── backend/                  # Node.js / Express REST API server
│   ├── package.json
│   └── server.js
├── database/                 # Database schema and seed SQL scripts
│   └── schema.sql
├── frontend/
│   ├── Customer/             # Customer QR table-side menu & ordering web app
│   ├── KDS/                  # Kitchen Display System for real-time order tracking
│   ├── restorant admin/      # Restaurant Admin dashboard (menu, payments, shifts, analytics)
│   └── super admin/          # Multi-venue Super Admin platform management portal
└── .gitignore
