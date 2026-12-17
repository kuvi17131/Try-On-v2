# Environment Configuration (`docs/CONFIG.md`)

All environment variables are validated at startup in `apps/backend/src/config/env.ts`.

| Variable | Purpose | Default | Required | Example |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` | No | `production` |
| `PORT` | HTTP port for the Express backend | `5000` | No | `5000` |
| `FRONTEND_URL` | Primary storefront/admin origin for CORS | — | **Yes** | `https://shop.example.com` |
| `API_BASE_URL` | Public URL where the backend is reachable (used for signed URLs & widget) | — | **Yes** | `https://tryon-api.example.com` |
| `DATABASE_URL` | PostgreSQL connection string for Prisma | — | **Yes** | `postgresql://tryon:pass@localhost:5432/tryon_db` |
| `LOCAL_STORAGE_DIR` | Directory for private uploads, official garments, and try-on results | `./local-storage` | No | `/app/local-storage` |
| `PHOTOROOM_MODE` | `sandbox` or `production`. Enforces key prefix (`sandbox_` vs non-sandbox) | `sandbox` | No | `production` |
| `PHOTOROOM_API_KEY` | Photoroom v2/edit API key (backend-only) | — | **Yes** | `sandbox_abc123` |
| `PHOTOROOM_API_URL` | Photoroom edit endpoint | `https://image-api.photoroom.com/v2/edit` | No | `https://image-api.photoroom.com/v2/edit` |
| `MAX_UPLOAD_SIZE_MB` | Maximum shopper/garment upload size in MB (1–25) | `10` | No | `10` |
| `SANDBOX_DAILY_LIMIT` | Global daily try-on quota | `100` | No | `100` |
| `SANDBOX_MONTHLY_LIMIT` | Global monthly try-on quota | `1000` | No | `1000` |
| `KIDS_UPLOAD_RETENTION_HOURS` | Retention hours for `BOYS`/`GIRLS` uploads & results | `2` | No | `2` |
| `GARMENT_MIN_SHORT_SIDE` | Hard minimum shorter side (px) for official product photos | `400` | No | `400` |
| `GARMENT_RECOMMENDED_SHORT_SIDE` | Recommended shorter side (px) below which warnings are emitted | `600` | No | `600` |
| `TRYON_SEND_FIT_HINT` | Whether to pass a size/product fit hint to Photoroom | `false` | No | `false` |
| `SESSION_SECRET` | 32+ char secret for HMAC shopper sessions and signed local URLs | — | **Yes** | `64-char-random-hex` |
| `ADMIN_EMAIL` | Admin login email | — | **Yes** | `admin@example.com` |
| `ADMIN_PASSWORD_HASH` | Bcrypt hash for admin login password | — | **Yes** | `$2b$10$...` |
| `INTEGRATION_IMAGE_HOSTS` | Comma-separated allowlist of HTTPS hostnames for server-side image import | `""` | No | `media.example.com,cdn.example.com` |
| `MAGENTO_BASE_URL` | Base URL of Magento 2 store for pull adapter | `""` | No | `https://shop.example.com` |
| `MAGENTO_INTEGRATION_TOKEN` | Magento Integration Bearer token (Catalog read-only) | `""` | No | `magento_bearer_token` |
| `MAGENTO_MEDIA_BASE_URL` | Base URL for Magento product media | `""` | No | `https://shop.example.com/media/catalog/product` |
| `MAGENTO_STORE_CODE` | Magento store view code | `default` | No | `default` |
| `MAGENTO_ATTR_TRYON_ENABLED` | Custom attribute code for try-on enabled flag | `tryon_enabled` | No | `tryon_enabled` |
| `MAGENTO_ATTR_TRYON_AUDIENCE` | Custom attribute code for audience | `tryon_audience` | No | `tryon_audience` |
| `MAGENTO_ATTR_TRYON_IMAGE` | Custom attribute code for try-on garment image | `tryon_image` | No | `tryon_image` |
| `CATALOGUE_SYNC_CRON` | Optional cron expression for scheduled Magento pull sync | `""` | No | `0 */6 * * *` |
