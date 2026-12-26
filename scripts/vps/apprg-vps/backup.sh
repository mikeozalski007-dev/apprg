#!/bin/bash
# Cópia de segurança criptografada do APPRG: banco (dados, contas e registro dos arquivos) e os arquivos guardados.
# Fica em /opt/apprg/backups (14 dias) e, se configurado, vai também para fora da VPS (enviar-copia.sh).
set -euo pipefail
R=/opt/apprg; B=$R/backups; CH=$R/backup.chave; D=apprg-supabase-db
umask 077; mkdir -p $B
[ -s $CH ] || openssl rand -base64 48 > $CH
T=$(date +%Y%m%d-%H%M%S); TMP=$(mktemp -d /tmp/apprg-bkp.XXXX); trap 'rm -rf $TMP' EXIT
docker exec $D pg_dump -U postgres -d postgres -Fc -n public -n auth -n storage > $TMP/banco.dump
tar -C $R/supabase/volumes -cf $TMP/arquivos.tar storage
docker exec $D psql -U postgres -d postgres -Atc "select 'contas='||(select count(*) from auth.users)||' rg='||(select count(*) from public.rg_documents)||' cnh='||(select count(*) from public.cnh_documents)||' faces='||(select count(*) from public.face_verifications)||' objetos='||(select count(*) from storage.objects)" > $TMP/contagem.txt
tar -C $TMP -cf - banco.dump arquivos.tar contagem.txt | gzip -6 | gpg --batch --yes --quiet --symmetric --cipher-algo AES256 --passphrase-file $CH -o $B/apprg-$T.tar.gz.gpg
find $B -name 'apprg-*.tar.gz.gpg' -mtime +14 -delete
echo "$(date -Is) cópia $B/apprg-$T.tar.gz.gpg ($(du -h $B/apprg-$T.tar.gz.gpg | cut -f1)) $(cat $TMP/contagem.txt)"
[ -x $R/enviar-copia.sh ] && $R/enviar-copia.sh "$B/apprg-$T.tar.gz.gpg" || true
