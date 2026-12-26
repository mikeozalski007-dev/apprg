# Migração do APPRG para a VPS

- [x] Inventário, instalação isolada na VPS, 7 migrações, funções, site, cópia criptografada e restauração testada.
- [x] Decisões do dono: domínio meudocdigital.com (www e api), funções em api.meudocdigital.com/functions/v1, banco novo (dono se cadastra primeiro no domínio, sem exportar senha), sem IA na VPS.
- [x] Bloco do APPRG no Caddy único (acrescentado e recarregado; outros sites intactos); site e API respondem pelo domínio dentro da VPS.
- [x] Modo `vite build --mode apk` (`.env.apk`) para o app Android falar só com a VPS.
- [x] Bloco APPRG e endereços da VPS trocados para meudocdigital.com; site, modelos faciais e API respondem pelo domínio público.
- [x] Pacote Android verificado com a API nova; comandos em scripts/vps/ANDROID-WINDOWS.md. Falta o dono gerar e testar o APK em aparelho.
- [ ] Dono: fazer o primeiro cadastro em https://meudocdigital.com/admin (vira dono) e testar login, envio, facial, assinador pelo domínio real.
- [x] Corrigido o erro "Não foi possível empacotar face_landmarker.task" no CMD (modelos vêm do npm e do Google, sem depender do DNS).
- [ ] Dono: gerar o APK no Android Studio (comandos entregues) e testar.
- [ ] Destino externo das cópias (aguarda máquina/serviço do dono).
- [x] Versão Lovable fechada ao público em 26/12 com autorização do dono (endereço first-sprout-owner.lovable.app só para a conta dele; nada apagado, prévia continua para edição).
- [x] Uma senha por CPF: RG e CHA Náutica do mesmo CPF compartilham a senha do documento criado por último; a Carteira mostra os dois.
- [x] Facial: a câmera é gravada da abertura até a foto e a gravação vai ao painel do dono (função face-video, coluna video_path); login e facial do CPF 05286477844 excluídos na VPS a pedido do dono.
- [x] Painel do dono: botão "Excluir facial" (apaga registro, foto e gravação; o rosto é pedido de novo no próximo login).
