#!/bin/bash
# Monta /opt/apprg/app (ambiente + compose). Uso: montar-app.sh <host-site> <host-api>. Nunca mostra valores.
set -euo pipefail
SITE=$1; API=$2; A=/opt/apprg/app; SB=/opt/apprg/supabase/.env
val() { grep -m1 "^$1=" "$SB" | cut -d= -f2-; }
mkdir -p $A; umask 077
# O site é estático (React compilado): o navegador fala com o endereço público da API, porque links de arquivos vão para ele.
printf 'PUBLIC_API_URL=https://%s\nSUPABASE_PUBLISHABLE_KEY=%s\nSITE_URL=https://%s\n' "$API" "$(val ANON_KEY)" "$SITE" > $A/.env
echo "${SITE#www.}" > $A/dominio
docker network inspect proxy >/dev/null 2>&1 || docker network create proxy >/dev/null
echo MONTADO
