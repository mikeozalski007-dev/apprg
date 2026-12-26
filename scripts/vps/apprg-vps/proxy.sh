#!/bin/bash
# Atualiza somente o bloco do APPRG no Caddy único, sem reiniciar o Caddy.
# Uso: proxy.sh <dominio>   (ex.: meudocdigital.com → domínio, www e api)
# Preserva os demais blocos, guarda cópia e valida antes de recarregar (reload).
set -euo pipefail
DOM=${1:?domínio}; F=/opt/proxy/Caddyfile; C=proxy-caddy-1
[[ "$DOM" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || { echo "domínio inválido"; exit 1; }
exec 8>/run/apprg-proxy.lock; flock -n 8 || { echo "outra alteração do APPRG em andamento"; exit 1; }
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
python3 - "$F" "$BLOCO" "${BLOCO}.cand" <<'PY'
import pathlib, sys
current, block, candidate = map(pathlib.Path, sys.argv[1:])
text = current.read_text()
start, end = '# ---- APPRG (atrás da Cloudflare) ----', '# ---- fim APPRG ----'
if start in text or end in text:
    if text.count(start) != 1 or text.count(end) != 1:
        raise SystemExit('marcadores APPRG inválidos; nada foi alterado')
    before, rest = text.split(start, 1)
    _, after = rest.split(end, 1)
    # O bloco gerado termina em newline; a quebra antiga pertence ao próprio bloco.
    if after.startswith('\n'):
        after = after[1:]
    result = before + block.read_text() + after
else:
    result = text + ('\n' if text and not text.endswith('\n') else '') + block.read_text()
candidate.write_text(result)
PY
docker cp ${BLOCO}.cand $C:/tmp/Caddyfile.apprg >/dev/null
docker exec $C caddy validate --config /tmp/Caddyfile.apprg --adapter caddyfile >/tmp/apprg-caddy.out 2>&1 || { tail -5 /tmp/apprg-caddy.out; echo "VALIDACAO_FALHOU (nada foi alterado)"; exit 1; }
cat ${BLOCO}.cand > $F
if ! docker exec $C caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/apprg-caddy.out 2>&1; then
  tail -5 /tmp/apprg-caddy.out; cat /opt/apprg/proxy-antes/Caddyfile.$T > $F
  docker exec $C caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || true
  echo "RELOAD_FALHOU: arquivo devolvido ao estado anterior"; exit 1
fi
docker exec $C rm -f /tmp/Caddyfile.apprg
echo "PROXY_OK (cópia anterior em /opt/apprg/proxy-antes/Caddyfile.$T)"
