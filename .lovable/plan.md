# Plano: banco de dados novo, dono no primeiro cadastro e API rápida

## O que encontrei

- Este projeto ainda não tem banco de dados próprio: o app aponta para um banco antigo, de outro projeto. Por isso nada do painel funciona de verdade aqui hoje.
- A estrutura salva no projeto não cria o local onde os PDFs e imagens ficam guardados, então o envio de documentos falharia em um banco novo.
- Cadastro do dono: já dispensa confirmação de e-mail, mas se duas pessoas se cadastrarem no mesmo instante, as duas podem virar dono.
- API de geração de logins: faz três consultas seguidas ao banco a cada pedido, e dois pedidos simultâneos para o mesmo CPF podem dar erro. A senha é gerada com um sorteio fraco. Uma data de validade inválida derruba o pedido com erro genérico.

## O que vou fazer

1. Banco de dados novo
   - Ativar o Lovable Cloud neste projeto e criar toda a estrutura do zero, vazia: documentos de RG e CNH Náutica, chave da API, ajustes de recorte, permissões, registro de tentativas de login e o armazenamento privado dos arquivos.
   - Gerar automaticamente uma chave de API nova e os ajustes de recorte padrão.
   - Ligar o app a esse banco novo.

2. Primeiro cadastro vira dono
   - A primeira pessoa que se cadastrar em /admin vira dono; depois disso o cadastro fecha sozinho.
   - Sem confirmação de e-mail: ao criar a conta, a pessoa já entra direto no painel.
   - Trava no próprio banco para garantir que só exista um dono, mesmo com dois cadastros no mesmo segundo.

3. API do painel do dono (integração com outro sistema)
   - Validar a chave e criar ou atualizar o login em uma única operação no banco, em vez de três: resposta mais rápida.
   - Pedidos simultâneos, inclusive para o mesmo CPF, passam a funcionar sem erro e sem duplicar registros.
   - Senha de 6 dígitos gerada com sorteio seguro.
   - A resposta com CPF e senha continua saindo imediatamente; os arquivos seguem sendo gravados em segundo plano.
   - Mensagens de erro claras para CPF inválido, data de validade inválida, arquivo ausente e chave incorreta.
   - Mesmo formato de resposta de hoje, para não quebrar o sistema que já consome a API.
   - Atualizar no painel os endereços e exemplos de uso para o banco novo.

4. Conferência final
   - Cadastrar o dono, entrar no painel, gerar um login pelo painel e pela API, entrar com esse login na tela do usuário e abrir o documento.
   - Disparar vários pedidos ao mesmo tempo na API (CPFs diferentes e CPF repetido) e medir o tempo de resposta.
   - Tentar um segundo cadastro de dono e confirmar que é recusado.

## O que não muda

- Aparência das telas, tela de login do usuário e visualização do documento.
- Os dados do banco antigo não são trazidos: o banco começa vazio.

## Detalhes técnicos

- Uma migração única e consolidada: tabelas `rg_documents`, `cnh_documents`, `api_keys`, `crop_settings`, `user_roles`, `login_attempts`, funções `has_role`, `owner_exists`, limite de tentativas, gatilhos de `updated_at`, GRANTs e RLS, mais o bucket privado `rg-images`.
- Índice único parcial em `user_roles (role) WHERE role = 'admin'` para impedir um segundo dono em corrida; `admin-signup` trata a violação como "cadastro fechado" e desfaz o usuário criado.
- Nova função de banco `api_upsert_document(...)`, restrita ao `service_role`: confere a chave ativa e faz `INSERT ... ON CONFLICT (cpf) DO UPDATE` em uma única ida ao banco. `receive-rg` passa a chamá-la.
- Senha com `crypto.getRandomValues`; validação de `expires_at` e de CPF com 11 dígitos antes de gravar.
- `AdminLogin.tsx`: após `admin-signup` com sucesso, `signInWithPassword` e ida ao painel. Login por e-mail e senha ativado no Cloud.
- Testes: primeiro cadastro vira dono e o segundo é recusado; geração de senha e validações da API.

## Ideias opcionais

- Endpoint para enviar vários CPFs em um único pedido.
- Mais de uma chave de API, uma por sistema conectado.
