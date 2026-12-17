# Production Go-Live Checklist

1. **HTTPS & Reverse Proxy:** Terminate TLS at Nginx/Caddy/ALB in front of `:5000`; set `API_BASE_URL` and `FRONTEND_URL` to `https://` URLs.
2. **Allowed Origins:** Add all production & staging storefront origins (including `www.` and apex domains) in **Admin → Integration → Allowed Origins**.
3. **Photoroom Paid Plan:**
   - Upgrade Photoroom account to a paid Virtual Try-On plan.
   - Set `PHOTOROOM_MODE=production` and `PHOTOROOM_API_KEY=<live_key>` (must NOT start with `sandbox_`).
   - Adjust `SANDBOX_DAILY_LIMIT` / `SANDBOX_MONTHLY_LIMIT` to match your plan budget.
4. **Secrets & Key Rotation:**
   - Generate a 64-char random hex `SESSION_SECRET`.
   - Set a strong `ADMIN_PASSWORD_HASH` (bcrypt).
   - Rotate the Public Store Key and Server API Secret if used in staging.
5. **Database & Backups:** Run `npm run prisma:migrate` against production PostgreSQL and configure automated daily `pg_dump` backups.
6. **Retention & Privacy:**
   - Ensure `KIDS_UPLOAD_RETENTION_HOURS=2` and the retention purge job runs regularly.
   - Update your store Privacy Policy to cover virtual try-on photo processing and 2h/24h auto-deletion.
7. **Monitoring & Health Checks:** Point uptime/load-balancer probes to `GET /api/health` (liveness) and `GET /api/ready` (DB + storage readiness).
