#!/bin/bash
# Atualiza o APPRG na VPS a partir de um pacote do código (git archive).
# Uso: atualizar.sh /root/apprg-fonte.tgz — troca o código, aplica migrações novas, atualiza as funções, compila e troca o site.
# Se algo falhar, volta sozinho ao código, às funções e ao site anteriores. Limpa só o cache de compilação do próprio APPRG.
# O corpo é um bloco só entre chaves: o arquivo substitui a si mesmo no meio da execução.
set -Eeuo pipefail
{
PACOTE=${1:-/root/apprg-fonte.tgz}; R=/opt/apprg; A=$R/app; V=scripts/vps/apprg-vps; FN=$R/supabase/volumes/functions
[ -s "$PACOTE" ] || { echo "pacote não encontrado: $PACOTE"; exit 1; }
exec 9>/run/apprg-atualizar.lock; flock -n 9 || { echo "outra atualização em andamento"; exit 1; }
mkdir -p $A; rm -rf $A/fonte.novo && mkdir -p $A/fonte.novo && tar -xzf "$PACOTE" -C $A/fonte.novo
[ -f $A/fonte.novo/package.json ] && [ -d $A/fonte.novo/$V ] || { echo "pacote inválido"; exit 1; }
rm -rf $A/fonte.antigo; [ -d $A/fonte ] && mv $A/fonte $A/fonte.antigo; mv $A/fonte.novo $A/fonte
# guarda as funções e a imagem do site em uso para poder voltar
rm -rf $R/funcoes.antigas; mkdir -p $R/funcoes.antigas; cp -r $FN/. $R/funcoes.antigas/
docker image inspect apprg-app:atual >/dev/null 2>&1 && docker tag apprg-app:atual apprg-app:anterior
voltar() {
  trap - ERR
  echo "FALHOU ($1): voltando à versão anterior"
  rm -rf $A/fonte; [ -d $A/fonte.antigo ] && mv $A/fonte.antigo $A/fonte
  rm -rf $FN.tmp && cp -r $R/funcoes.antigas $FN.tmp && rm -rf $FN && mv $FN.tmp $FN
  (cd $R/supabase && docker compose restart functions >/dev/null 2>&1) || true
  if docker image inspect apprg-app:anterior >/dev/null 2>&1; then
    docker tag apprg-app:anterior apprg-app:atual; (cd $A && docker compose up -d --no-build >/dev/null 2>&1) || true
  fi
  exit 1
}
trap 'voltar "erro inesperado na atualização"' ERR
cp $A/fonte/$V/{migrar.sh,atualizar.sh,montar-app.sh,funcoes.sh,instalar-base.py,backup.sh,restaurar-teste.sh,enviar-copia.sh} $R/; chmod 700 $R/*.sh $R/*.py
cp $A/fonte/$V/Dockerfile $A/Dockerfile; cp $A/fonte/$V/compose.yml $A/compose.yml
install -m 644 $A/fonte/$V/cron $R/cron.modelo
ok=0
for t in 1 2 3; do
  if bash $R/migrar.sh > /tmp/apprg-migrar.out 2>&1; then ok=1; tail -1 /tmp/apprg-migrar.out; break; fi
  tail -4 /tmp/apprg-migrar.out; sleep 5
done
[ $ok = 1 ] || voltar migrações
bash $R/funcoes.sh || voltar funções
cd $A
# construtor próprio do APPRG: o cache de compilação dele fica separado do dos outros sistemas
docker buildx inspect apprg-construtor >/dev/null 2>&1 || docker buildx create --name apprg-construtor --driver docker-container >/dev/null
export BUILDX_BUILDER=apprg-construtor
nice -n 10 ionice -c2 -n7 docker compose build > /tmp/apprg-montar.out 2>&1 || { tail -25 /tmp/apprg-montar.out; voltar compilação; }
docker compose up -d 2>&1 | tail -1
for i in $(seq 1 30); do curl -fsS -m 5 -o /dev/null http://127.0.0.1:38800/saude && curl -fsS -m 5 -o /dev/null http://127.0.0.1:38800/ && break; sleep 2; done
curl -fsS -m 5 -o /dev/null http://127.0.0.1:38800/ || { docker compose logs --tail 20 app; voltar "site não respondeu"; }
# funções respondendo (a função de login recusa pedido vazio com 400, sem tocar em dados)
for i in $(seq 1 20); do c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:8700/functions/v1/rg-login -H 'Content-Type: application/json' -d '{}'); [ "$c" -ge 400 ] && [ "$c" -lt 500 ] && break; sleep 3; done
[ "$c" -ge 400 ] && [ "$c" -lt 500 ] || voltar "funções não responderam ($c)"
cmp -s $R/cron.modelo /etc/cron.d/apprg-agendador 2>/dev/null || cp $R/cron.modelo /etc/cron.d/apprg-agendador
# limpa só o cache de compilação e imagens soltas do próprio APPRG
docker image prune -f --filter "label=com.docker.compose.project=apprg-app" >/dev/null 2>&1 || true
docker buildx prune --builder apprg-construtor -f --keep-storage 3gb >/dev/null 2>&1 || true
rm -rf $A/fonte.antigo $R/funcoes.antigas "$PACOTE"; echo ATUALIZADO
exit 0
}
