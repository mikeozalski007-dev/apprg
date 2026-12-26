#!/bin/bash
# Copia as funções do servidor (supabase/functions) para o Supabase do APPRG e reinicia só o contêiner de funções do APPRG.
set -euo pipefail
F=/opt/apprg/app/fonte/supabase/functions; V=/opt/apprg/supabase/volumes/functions
[ -d "$F" ] || { echo "sem funções no pacote"; exit 1; }
for d in "$F"/*/; do
  n=$(basename "$d"); [ "$n" = main ] && continue
  rm -rf "$V/$n.novo"; cp -r "$d" "$V/$n.novo"; rm -rf "$V/$n"; mv "$V/$n.novo" "$V/$n"
done
cd /opt/apprg/supabase && docker compose restart functions >/dev/null
echo FUNCOES_OK
