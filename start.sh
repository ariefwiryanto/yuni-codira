#!/bin/bash
cd "$(dirname "$0")/api"

if [ -f .env ]; then
  set -a; source .env; set +a
fi

if [ -z "$ANTHROPIC_API_KEY" ]; then
  echo "ERROR: ANTHROPIC_API_KEY belum di-set"
  echo "Buat file api/.env (lihat api/.env.example)"
  exit 1
fi

export PATH="$HOME/.nvm/versions/node/v24.20.0/bin:$PATH"
echo "Starting Yunilia API on port 4400..."
exec node server.js
