# Migração do APPRG para a VPS

- [x] Inventário, instalação isolada na VPS, 7 migrações, funções, site, cópia criptografada e restauração testada.
- [x] Decisões do dono: domínio meudocdigital.com (www e api), funções em api.meudocdigital.com/functions/v1, banco novo (dono se cadastra primeiro no domínio, sem exportar senha), sem IA na VPS.
- [x] Bloco do APPRG no Caddy único (acrescentado e recarregado; outros sites intactos); site e API respondem pelo domínio dentro da VPS.
- [x] Modo `vite build --mode apk` (`.env.apk`) para o app Android falar só com a VPS.
- [ ] Trocar somente o bloco APPRG e os endereços da VPS para meudocdigital.com e verificar pelo domínio público.
- [ ] Verificar o pacote Android com a API nova e entregar comandos usando https://github.com/mikeozalski007-dev/apprg.git.
- [ ] Dono: fazer o primeiro cadastro em https://meudocdigital.com/admin (vira dono) e testar login, envio, facial, assinador pelo domínio real.
- [ ] Dono: gerar o APK no Android Studio (comandos entregues) e testar.
- [ ] Destino externo das cópias (aguarda máquina/serviço do dono).
- [ ] Desativar a versão Lovable só após confirmação expressa do dono; nada é apagado.
