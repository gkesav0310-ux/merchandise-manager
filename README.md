# Merchandise Manager

A private merchandise sales and student-order management portal for Winter Event and Summer Event.

## Included functionality

- Owner login and one-time initial owner setup.
- Owner profile and security settings.
- Event creation, activation/deactivation and event-specific T-shirt pricing.
- Student records page with search across student name, registration number, phone, department and sales representative; event filter; refresh; CSV export; and owner soft-delete action.
- Owner reports with event/date filters, sales and order KPIs, cash/UPI collection, T-shirt size demand, sales-representative performance, and CSV exports.
- Sales representatives can view their own student records; owners can view all active records.
- Cloudflare Worker API with D1 persistence and HttpOnly session cookies.

Reports and the records screen use the latest 500 active orders returned by the existing `/api/orders` endpoint. If the database grows beyond 500 orders, pagination/report aggregation should be added before relying on the report totals for formal accounting.

## Stack

- React + TypeScript + Vite
- Cloudflare Workers
- Cloudflare D1
- Wrangler

## Requirements

- Node.js 22.19.0 or later (the repository includes `.nvmrc`).
- npm
- A Cloudflare account with access to the configured Worker and D1 database.

## Install and run locally

```bash
nvm use
npm ci
npm run db:migrate:local
npm run dev
```

For local first-owner setup, configure `SETUP_SECRET` in the local Wrangler environment, then open the app and use the one-time setup flow.

## Deploy to Cloudflare

1. Keep the GitHub repository private because student personal information is stored.
2. Confirm the D1 database binding `DB` in `wrangler.jsonc` points to the intended database. The configured database name is `merchandise-manager-db`.
3. Apply the D1 migration:

   ```bash
   npm run db:migrate:remote
   ```

4. Add the one-time owner setup secret. Do not commit this value to Git:

   ```bash
   npx wrangler secret put SETUP_SECRET
   ```

5. Build and deploy:

   ```bash
   npm ci
   npm run build
   npx wrangler deploy
   ```

   Or use `npm run deploy` after dependencies are installed.

For Cloudflare Workers Builds, use:

- Build command: `npm ci && npm run build`
- Deploy command: `npx wrangler deploy`
- Root directory: `/`
- Node version: `22.19.0` or later

The Worker serves the Vite-built assets through the `ASSETS` binding configured in `wrangler.jsonc`.

## First owner setup

1. After deployment, visit `/api/setup/status`.
2. If it returns `{"needsInitialOwner":true}`, open the app and complete the initial owner setup using the value configured as `SETUP_SECRET`.
3. Create an owner password with at least 12 characters.
4. Sign in and configure events and prices.
5. Remove/rotate the setup secret after initial setup if you no longer need it; the endpoint also refuses to create a second owner.

## Important operational notes

- Run the D1 migration before using the deployed application.
- Never commit `SETUP_SECRET`, passwords, student records or exported student CSVs.
- The app currently stores currency in INR minor units (paise).
- Deleting a student order is a soft delete; it is excluded from ordinary records and reports.
- Validate backups, permissions and real-world workflows with test data before entering actual student information.

## Verification

The source files were syntax-transpiled successfully during packaging. A full `npm run build` could not be completed in this environment because the dependency installation did not finish; run the build in your Node 22.19+ environment before deployment. This ZIP has not been deployed to your Cloudflare account, and successful live operation still depends on the D1 migration, Worker secrets and Cloudflare bindings being configured correctly.
