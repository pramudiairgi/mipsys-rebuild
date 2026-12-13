# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

# Build tools untuk modul native (mis. bcrypt) di musl/alpine
RUN apk add --no-cache python3 make g++

# Dependency layer (cache-friendly)
COPY package.json package-lock.json ./
RUN npm ci

# Source + build
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Jalankan sebagai non-root
RUN addgroup -g 1001 -S appgroup \
 && adduser -S appuser -u 1001 -G appgroup

COPY --from=builder --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/package.json ./package.json

USER appuser
EXPOSE 3001

# Healthcheck ramah busybox; port mengikuti $PORT (aman di Render)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-3001}/health" || exit 1

CMD ["node", "dist/main"]