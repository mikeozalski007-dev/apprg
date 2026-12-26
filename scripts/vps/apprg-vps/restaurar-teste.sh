#!/bin/bash
# Teste de restauração: abre a cópia mais recente num banco temporário (contêiner apprg-teste-restauracao),
# compara as contagens com as gravadas na cópia e apaga o temporário. Não toca no banco em uso.
set -euo pipefail
R=/opt/apprg; B=$R/backups; CH=$R/backup.chave; C=apprg-teste-restauracao
ARQ=${1:-$(ls -1t $B/apprg-*.tar.gz.gpg | head -1)}
TMP=$(mktemp -d /tmp/apprg-rest.XXXX); trap 'docker rm -f $C >/dev/null 2>&1 || true; rm -rf $TMP' EXIT
gpg --batch --quiet --decrypt --passphrase-file $CH "$ARQ" | gunzip | tar -C $TMP -xf -
IMG=$(docker inspect -f '{{.Config.Image}}' apprg-supabase-db)
docker rm -f $C >/dev/null 2>&1 || true
docker run -d --name $C --network none -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=postgres "$IMG" >/dev/null
for i in $(seq 1 60); do docker exec $C pg_isready -U supabase_admin -h localhost >/dev/null 2>&1 && break; sleep 2; done
sleep 5
docker exec $C psql -U supabase_admin -d postgres -qc "drop schema if exists auth cascade; drop schema if exists storage cascade; drop schema if exists public cascade;" >/dev/null 2>&1 || true
docker cp $TMP/banco.dump $C:/tmp/banco.dump
docker exec $C pg_restore -U supabase_admin -d postgres --no-owner --no-privileges /tmp/banco.dump > $TMP/restore.log 2>&1 || true
cp $TMP/restore.log /opt/apprg/backups/restauracao-ultimo.log
grep -m12 -A4 "ERROR:" $TMP/restore.log || true
GOT=$(docker exec $C psql -U supabase_admin -d postgres -Atc "select 'contas='||(select count(*) from auth.users)||' rg='||(select count(*) from public.rg_documents)||' cnh='||(select count(*) from public.cnh_documents)||' faces='||(select count(*) from public.face_verifications)||' objetos='||(select count(*) from storage.objects)")
N=$(tar -tf $TMP/arquivos.tar | grep -vc '/$' || true)
echo "cópia:      $(basename "$ARQ")"
echo "gravado:    $(cat $TMP/contagem.txt)"
echo "restaurado: $GOT"
echo "arquivos no pacote: $N"
[ "$GOT" = "$(cat $TMP/contagem.txt)" ] && echo RESTAURACAO_OK || { echo RESTAURACAO_DIFERENTE; grep -m5 -i error $TMP/restore.log || true; exit 1; }
