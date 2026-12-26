#!/usr/bin/env python3
"""Instala banco, logins, arquivos, funções e tempo real do APPRG em /opt/apprg/supabase (Supabase auto-hospedado),
como conjunto isolado na VPS dividida: projeto, contêineres (apprg-), rede, volumes e portas próprios.
Nada dos outros sistemas é alterado. Idempotente: nunca troca segredos já gerados.
Uso: instalar-base.py <host-do-site> <host-da-api>"""
import base64, hashlib, hmac, json, os, re, secrets, subprocess, sys, time

RAIZ = "/opt/apprg"
SB = f"{RAIZ}/supabase"
ORIG = "/opt/flowdocs/supabase"  # somente leitura: modelo dos arquivos de instalação (mesmas versões já baixadas)
site, api = sys.argv[1], sys.argv[2]
# portas livres na VPS, todas presas em 127.0.0.1
PORTA_API, PORTA_PG, PORTA_POOL = 8700, 5502, 6613


def sh(cmd):
    return subprocess.run(cmd, shell=True, check=True)


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def jwt(role, segredo):
    cab = b64u(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    agora = int(time.time())
    corpo = b64u(json.dumps({"role": role, "iss": "supabase", "iat": agora, "exp": agora + 10 * 365 * 86400}, separators=(",", ":")).encode())
    ass = b64u(hmac.new(segredo.encode(), f"{cab}.{corpo}".encode(), hashlib.sha256).digest())
    return f"{cab}.{corpo}.{ass}"


os.makedirs(RAIZ, exist_ok=True)
os.chmod(RAIZ, 0o700)
if not os.path.exists(f"{SB}/docker-compose.yml"):
    os.makedirs(SB)
    sh(f"cd {ORIG} && tar cf - --exclude=./.env --exclude='./.env.*' --exclude=./volumes/db/data --exclude=./volumes/storage "
       f"--exclude=./volumes/snippets --exclude='./docker-compose.override*' --exclude='./docker-compose.fd*' . | tar xf - -C {SB}")
    sh(f"cp {ORIG}/.env.example {SB}/.env.example")
    os.makedirs(f"{SB}/volumes/storage", exist_ok=True)
    os.makedirs(f"{SB}/volumes/snippets", exist_ok=True)
    for raiz, _, nomes in os.walk(SB):
        if "/volumes/db/data" in raiz:
            continue
        for n in nomes:
            if not n.endswith((".yml", ".yaml", ".sh", ".conf", ".exs")):
                continue
            p = os.path.join(raiz, n)
            t = open(p).read()
            novo = t.replace("realtime-dev.supabase-realtime", "realtime-dev.apprg-realtime").replace("container_name: supabase-", "container_name: apprg-supabase-")
            if novo != t:
                open(p, "w").write(novo)
    dc = f"{SB}/docker-compose.yml"
    t = open(dc).read()
    t = re.sub(r"^name: .*$", "name: apprg-sb", t, count=1, flags=re.M)
    t = t.replace("127.0.0.1:${API_GW_HTTP_PORT:-${KONG_HTTP_PORT:-8000}}:8000/tcp", f"127.0.0.1:{PORTA_API}:8000/tcp")
    t = t.replace("127.0.0.1:${POSTGRES_PORT}:5432", f"127.0.0.1:{PORTA_PG}:5432").replace("127.0.0.1:${POOLER_PROXY_PORT_TRANSACTION}:6543", f"127.0.0.1:{PORTA_POOL}:6543")
    assert f"{PORTA_API}:8000" in t and f"{PORTA_PG}:5432" in t and f"{PORTA_POOL}:6543" in t, "portas não ajustadas"
    assert "container_name: supabase-" not in t and "name: apprg-sb" in t, "nomes não ajustados"
    for l in t.split("\n"):  # nenhuma porta aberta para fora
        assert not re.match(r'^\s*-\s*"?(\d+|\$\{[^}]+\}):\d+', l), f"porta aberta: {l}"
    open(dc, "w").write(t)

# limites, chaves extras das funções e entrada do proxy único (rede proxy) só para o portão da API
open(f"{SB}/docker-compose.apprg.yml", "w").write("""# Limites do APPRG na VPS dividida, chaves das funções e ligação do portão da API ao proxy único.
services:
  db:        { mem_limit: 2g, cpus: 2.0 }
  api-gw:
    mem_limit: 512m
    cpus: 2.0
    networks: [default, proxy]
  auth:      { mem_limit: 512m, cpus: 1.0 }
  rest:      { mem_limit: 512m, cpus: 2.0 }
  realtime:  { mem_limit: 512m, cpus: 1.0 }
  storage:   { mem_limit: 1g, cpus: 1.0 }
  imgproxy:  { mem_limit: 512m, cpus: 1.0 }
  meta:      { mem_limit: 256m, cpus: 0.5 }
  functions:
    cpus: 2.0
    env_file: [./funcoes.env]
  studio:    { mem_limit: 512m, cpus: 0.5 }
  supavisor: { mem_limit: 512m, cpus: 1.0 }
networks:
  proxy: { external: true }
""")
fe = f"{SB}/funcoes.env"
if not os.path.exists(fe):
    open(fe, "w").write("# chaves extras lidas pelas funções (ex.: LOVABLE_API_KEY). Só o root lê.\n")
os.chmod(fe, 0o600)

env = f"{SB}/.env"
if not os.path.exists(env):
    sh(f"cp {SB}/.env.example {env}")
    s = secrets.token_hex(32)
    novos = {
        "COMPOSE_PROJECT_NAME": "apprg-sb", "COMPOSE_FILE": "docker-compose.yml:docker-compose.apprg.yml",
        "POSTGRES_PASSWORD": secrets.token_hex(24), "JWT_SECRET": s,
        "ANON_KEY": jwt("anon", s), "SERVICE_ROLE_KEY": jwt("service_role", s),
        "DASHBOARD_USERNAME": "dono", "DASHBOARD_PASSWORD": secrets.token_hex(16),
        "SECRET_KEY_BASE": secrets.token_hex(32), "VAULT_ENC_KEY": secrets.token_hex(16),
        "PG_META_CRYPTO_KEY": secrets.token_hex(16),
        "LOGFLARE_PUBLIC_ACCESS_TOKEN": secrets.token_hex(24), "LOGFLARE_PRIVATE_ACCESS_TOKEN": secrets.token_hex(24),
        "S3_PROTOCOL_ACCESS_KEY_ID": secrets.token_hex(16), "S3_PROTOCOL_ACCESS_KEY_SECRET": secrets.token_hex(32),
        "POOLER_TENANT_ID": "apprg",
        # o dono entra sem confirmar e-mail; cadastro público fechado (o dono é criado pela função admin-signup)
        "ENABLE_EMAIL_AUTOCONFIRM": "true", "ENABLE_PHONE_SIGNUP": "false", "JWT_EXPIRY": "3600", "DISABLE_SIGNUP": "true",
        "FUNCTIONS_VERIFY_JWT": "false",
    }
else:
    novos = {}
novos.update({
    "SITE_URL": f"https://{site}", "API_EXTERNAL_URL": f"https://{api}", "SUPABASE_PUBLIC_URL": f"https://{api}",
    "ADDITIONAL_REDIRECT_URLS": f"https://{site}/**,https://www.{site.removeprefix('www.')}/**",
})
L = open(env).read().split("\n")
vistos = set()
for i, l in enumerate(L):
    m = re.match(r"^([A-Z0-9_]+)=", l)
    if m and m.group(1) in novos:
        L[i] = f"{m.group(1)}={novos[m.group(1)]}"
        vistos.add(m.group(1))
L += [f"{k}={v}" for k, v in novos.items() if k not in vistos]
open(env, "w").write("\n".join(L))
os.chmod(env, 0o600)

sh("docker network inspect proxy >/dev/null 2>&1 || docker network create proxy >/dev/null")
sh(f"cd {SB} && docker compose pull -q && docker compose up -d")
print("BASE_OK")
