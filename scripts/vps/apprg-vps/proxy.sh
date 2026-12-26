#!/bin/bash
# Acrescenta o bloco do APPRG ao Caddy único (/opt/proxy), sem reescrever o arquivo e sem reiniciar o Caddy.
# Uso: proxy.sh <dominio>   (ex.: identidade-doc.com → domínio, www e api)
# Guarda uma cópia antes, valida a configuração nova dentro do contêiner e só então acrescenta e recarrega (reload).
set -euo pipefail
DOM=${1:?domínio}; F=/opt/proxy/Caddyfile; C=proxy-caddy-1
if grep -q "^# ---- APPRG" $F; then echo "bloco do APPRG já existe"; exit 0; fi
T=$(date +%Y%m%d-%H%M%S); mkdir -p /opt/apprg/proxy-antes; cp -p $F /opt/apprg/proxy-antes/Caddyfile.$T
BLOCO=$(mktemp); trap 'rm -f $BLOCO ${BLOCO}.cand' EXIT
cat > $BLOCO <<CAD
# ---- APPRG (atrás da Cloudflare) ----
$DOM, www.$DOM {
	import so_cloudflare
	import comum
	respond /.onde "apprg-contabo" 200
	@assets path /assets/*
	header @assets Cache-Control "public, max-age=31536000, immutable"
	reverse_proxy apprg-app:3000 {
		transport http {
			keepalive 2s
		}
	}
}
api.$DOM {
	import so_cloudflare
	import comum
	request_body {
		max_size 50MB
	}
	@api path /auth/v1/* /rest/v1/* /storage/v1/* /realtime/v1/* /functions/v1/*
	handle @api {
		reverse_proxy apprg-supabase-envoy:8000 {
			transport http {
				keepalive 2s
			}
		}
	}
	handle {
		respond 404
	}
}
# ---- fim APPRG ----
CAD
cat $F $BLOCO > ${BLOCO}.cand
docker cp ${BLOCO}.cand $C:/tmp/Caddyfile.apprg >/dev/null
docker exec $C caddy validate --config /tmp/Caddyfile.apprg --adapter caddyfile >/tmp/apprg-caddy.out 2>&1 || { tail -5 /tmp/apprg-caddy.out; echo "VALIDACAO_FALHOU (nada foi alterado)"; exit 1; }
cat $BLOCO >> $F
if ! docker exec $C caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/apprg-caddy.out 2>&1; then
  tail -5 /tmp/apprg-caddy.out; cat /opt/apprg/proxy-antes/Caddyfile.$T > $F
  docker exec $C caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || true
  echo "RELOAD_FALHOU: arquivo devolvido ao estado anterior"; exit 1
fi
docker exec $C rm -f /tmp/Caddyfile.apprg
echo "PROXY_OK (cópia anterior em /opt/apprg/proxy-antes/Caddyfile.$T)"
