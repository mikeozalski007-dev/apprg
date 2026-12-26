#!/bin/bash
# Envia o código atual (último commit, via git archive) para a produção do APPRG na VPS e roda /opt/apprg/atualizar.sh,
# que aplica migrações, atualiza funções, compila e troca o site, voltando sozinho à versão anterior se algo falhar.
# Uso (no sandbox da Lovable): bash scripts/vps/enviar.sh — a senha vem do segredo VPS_CONTABO_SENHA, nunca é impressa.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
VPS=root@5.189.134.48
[ -n "${VPS_CONTABO_SENHA:-}" ] || { echo "segredo VPS_CONTABO_SENHA ausente"; exit 1; }
export SSHPASS="$VPS_CONTABO_SENHA"
KH=/tmp/apprg_known_hosts
OPTS="-o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=$KH -o ConnectTimeout=15 -o PubkeyAuthentication=no -o ServerAliveInterval=20"
SP="sshpass"; command -v sshpass >/dev/null || SP="nix shell nixpkgs#sshpass -c sshpass"
[ -z "$(git status --porcelain)" ] || echo "aviso: há mudanças sem commit; vai só o último commit ($(git rev-parse --short HEAD))"
git archive --format=tar.gz HEAD | $SP -e ssh $OPTS $VPS 'umask 077; cat > /root/apprg-fonte.tgz'
$SP -e ssh $OPTS $VPS 'set -e; mkdir -p /opt/apprg; chmod 700 /opt/apprg
  tar -xzOf /root/apprg-fonte.tgz scripts/vps/apprg-vps/atualizar.sh > /opt/apprg/atualizar.sh.novo
  chmod 700 /opt/apprg/atualizar.sh.novo; mv /opt/apprg/atualizar.sh.novo /opt/apprg/atualizar.sh
  bash /opt/apprg/atualizar.sh /root/apprg-fonte.tgz'
