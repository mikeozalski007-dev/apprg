# Migração do APPRG para a VPS

- [x] Inventário do projeto e contagens da Lovable Cloud.
- [x] Medir VPS; instalar APPRG isolado e aplicar 7 migrações.
- [x] Site e funções respondendo em portas locais; roteiro de envio e atualização.
- [x] Cópia criptografada local e teste de restauração do banco vazio.
- [ ] Transferir contas (preservando senha), dados e 58 arquivos: aguarda exportação do dono em More → Database → Manage → Settings → Export data. Não usar dump completo via agente.
- [ ] Confirmar domínio real; não instalar bloco Caddy nem alterar DNS até resposta.
- [ ] Definir acesso às seis funções: roteiro limita API a auth/rest/storage/realtime, mas app precisa functions/v1; aguarda escolha do dono.
- [ ] Definir chave de IA externa: chave gerenciada Lovable não é exportável.
- [ ] Configurar destino externo das cópias: aguarda máquina/serviço escolhido pelo dono.
- [ ] Testar por túnel SSH com os dados transferidos; cadastro/login/envio/facial/assinador e restauração com dados reais.
- [ ] Configurar domínio/proxy; conferir cadeado e tempos pelo domínio, comparar outros sistemas.
- [ ] Desativar uso da versão Lovable apenas depois da confirmação expressa do dono; não apagar nada.
