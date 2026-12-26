#!/bin/bash
# Aplica drizzle/migrations em ordem, uma vez cada (registro em public._migracoes_vps), e garante a área de arquivos.
# A estrutura do banco da VPS vem só daqui, nunca de uma cópia do banco.
set -euo pipefail
cd /opt/apprg/app/fonte/drizzle/migrations
D=apprg-supabase-db
P="docker exec -i $D psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
# Igual à Lovable Cloud: tabelas novas não ganham acesso automático; cada migração concede o que precisa.
cat <<'SQL' | $P
create table if not exists public._migracoes_vps(nome text primary key, em timestamptz default now());
alter table public._migracoes_vps enable row level security;
revoke all on public._migracoes_vps from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
SQL
for f in $(ls *.sql 2>/dev/null | sort); do
  ja=$(docker exec $D psql -U postgres -d postgres -Atc "select 1 from public._migracoes_vps where nome='$f'")
  [ "$ja" = "1" ] && continue
  if (echo "begin;"; cat "$f"; echo; echo "insert into public._migracoes_vps(nome) values ('$f'); commit;") | $P > /tmp/apprg-mig.out 2>&1; then echo "ok $f"; else echo "FALHA $f"; grep -m5 -n "ERROR\|ERRO" /tmp/apprg-mig.out; exit 1; fi
done
# área de arquivos privada, igual à da Lovable Cloud (documentos, fotos e rostos)
echo "insert into storage.buckets(id,name,public) values ('rg-images','rg-images',false) on conflict (id) do nothing; notify pgrst, 'reload schema';" | $P
echo MIGRACOES_OK
