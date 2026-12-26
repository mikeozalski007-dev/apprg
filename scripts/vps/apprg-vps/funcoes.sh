#!/bin/bash
# Copia as funções do servidor (supabase/functions) para o Supabase do APPRG e reinicia só o contêiner de funções do APPRG.
set -euo pipefail
F=/opt/apprg/app/fonte/supabase/functions; V=/opt/apprg/supabase/volumes/functions
[ -d "$F" ] || { echo "sem funções no pacote"; exit 1; }
for d in "$F"/*/; do
  n=$(basename "$d"); [ "$n" = main ] && continue
  rm -rf "$V/$n.novo"; cp -r "$d" "$V/$n.novo"; rm -rf "$V/$n"; mv "$V/$n.novo" "$V/$n"
done
cd /opt/apprg/supabase
# A produção na VPS foi escolhida sem IA. O arquivo não contém chaves no código-fonte.
umask 077
grep -q '^APPRG_DISABLE_AI=' funcoes.env || printf '\nAPPRG_DISABLE_AI=true\n' >> funcoes.env
docker compose up -d --no-deps --force-recreate functions >/dev/null
echo FUNCOES_OK
