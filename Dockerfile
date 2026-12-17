# Multi-stage production Dockerfile for AI Virtual Try-On Backend & Widget
FROM node:20-alpine AS builder
WORKDIR /app

# Install dependencies
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY prisma ./prisma/

RUN npm ci

# Copy source
COPY packages/shared-types ./packages/shared-types
COPY apps/backend ./apps/backend
COPY apps/frontend ./apps/frontend

# Generate Prisma client and build all workspaces (including widget.js)
RUN npm run prisma:generate && npm run build

# --- Runtime Stage ---
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Non-root user
RUN addgroup -S tryon && adduser -S tryon -G tryon

COPY package.json package-lock.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY apps/backend/package.json ./apps/backend/
COPY prisma ./prisma/

RUN npm ci --omit=dev --workspace=packages/shared-types --workspace=apps/backend --include-workspace-root

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/frontend/dist/widget.js ./apps/frontend/dist/widget.js

RUN mkdir -p /app/local-storage && chown -R tryon:tryon /app

USER tryon
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1

CMD ["node", "apps/backend/dist/server.js"]
