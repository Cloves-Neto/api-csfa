#!/bin/sh
set -e

echo "🔄 Verificando banco de dados PostgreSQL e aplicando migrations Prisma..."

if [ "$NODE_ENV" = "production" ]; then
  echo "📦 Executando migrations de produção (prisma migrate deploy)..."
  npx prisma migrate deploy
else
  if ! npx prisma migrate deploy; then
    echo "⚠️ Banco local pré-existente detectado; marcando baseline 20261201000000_init e reaplicando..."
    npx prisma migrate resolve --applied 20261201000000_init || true
    npx prisma migrate deploy
  fi
fi

if [ "$RUN_SEED" = "true" ]; then
  echo "🌱 Executando seed inicial do banco de dados..."
  if [ -f "./dist/prisma/seed.js" ]; then
    node ./dist/prisma/seed.js || echo "⚠️ Aviso: falha ao executar seed ou seed já aplicado."
  else
    npx prisma db seed || echo "⚠️ Aviso: falha ao executar seed ou seed já aplicado."
  fi
fi

echo "🚀 Inicializando aplicação API CSFA..."
exec "$@"
