# Supabase Setup (PostgreSQL + Private Storage)

## 1. Database Connection Strings
- **Transaction Pooler (`DATABASE_URL`)**: Port `6543` with `?pgbouncer=true` for runtime Express/Prisma queries.
- **Direct Connection (`DIRECT_URL`)**: Port `5432` for `prisma migrate deploy`.

## 2. Private Storage Bucket
1. Open **Storage** in your Supabase project dashboard.
2. Create a bucket named **`tryon-images`**.
3. Keep **Public bucket** **OFF** (private).
4. The backend uses `SUPABASE_SERVICE_ROLE_KEY` to upload/download/delete objects under:
   - `garments/<storeId>/<filename>` (verified official garments)
   - `uploads/<storeId>/<userId>/<uploadId>.<ext>` (shopper photos, 24h TTL)
   - `results/<storeId>/<userId>/<jobId>-<uuid>.<ext>` (generated try-on results)
5. Browsers only ever receive short-lived signed URLs (`createSignedUrl`), never raw storage keys.
