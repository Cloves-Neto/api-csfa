# ==============================================================================
# STAGE 1: Base (Node 22 Alpine + OpenSSL para Prisma + wget para healthcheck)
# ==============================================================================
FROM node:22-alpine AS base

WORKDIR /app

RUN apk add --no-cache openssl wget

COPY package*.json ./
COPY prisma ./prisma/

# ==============================================================================
# STAGE 2: Development (Hot-reload com tsx watch)
# ==============================================================================
FROM base AS development

RUN npm ci
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate

COPY . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "run", "dev"]

# ==============================================================================
# STAGE 3: Builder (Compila TypeScript -> dist/ e gera Prisma Client)
# ==============================================================================
FROM base AS builder

RUN npm ci
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate

COPY tsconfig.json ./
COPY src ./src/

RUN npm run build

# ==============================================================================
# STAGE 4: Production (Imagem enxuta sem devDependencies)
# ==============================================================================
FROM node:22-alpine AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

RUN apk add --no-cache openssl wget

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist/
COPY prisma ./prisma/
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "dist/src/app/server.js"]
