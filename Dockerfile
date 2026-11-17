# ==============================================================================
# STAGE 1: Base (Node 22 Alpine + OpenSSL para o Prisma)
# ==============================================================================
FROM node:22-alpine AS base

WORKDIR /app

# Instala openssl (obrigatório para o Prisma no Alpine) e wget (para healthcheck)
RUN apk update && apk add --no-cache openssl wget

# Copia arquivos de dependências e schema do Prisma
COPY package*.json ./
COPY prisma ./prisma/

# Instala dependências e gera o Prisma Client
RUN npm install
RUN npx prisma generate

# ==============================================================================
# STAGE 2: Development (Hot-reload com tsx watch)
# ==============================================================================
FROM base AS development

COPY . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "run", "dev"]

# ==============================================================================
# STAGE 3: Production (Execução otimizada para VPS)
# ==============================================================================
FROM base AS production

ENV NODE_ENV=production

COPY . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npx", "tsx", "src/app/server.ts"]
