#!/bin/sh
set -e

echo "🔄 Verificando banco de dados e sincronizando schema Prisma..."

if [ -d "./prisma/migrations" ] && [ "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "📦 Executando migrations de produção (prisma migrate deploy)..."
  npx prisma migrate deploy
else
  echo "📦 Sincronizando schema com o banco (prisma db push)..."
  npx prisma db push --accept-data-loss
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
