# APPRG no Windows e Android Studio

Site: https://meudocdigital.com

Painel do dono: https://meudocdigital.com/admin

API: https://api.meudocdigital.com/functions/v1/receive-rg

O site e o APK de produção usam a VPS. A prévia da Lovable continua separada.

## Preparação

Instale Git para Windows, Node.js 22 ou superior e Android Studio 2025.2.1 ou superior.
No Android Studio instale Android SDK Platform 36 e Build Tools pelo SDK Manager.
Use o JDK 21 incluído no Android Studio para o Gradle.

## Primeira vez, no CMD

```bat
cd /d "%USERPROFILE%"
git clone https://github.com/mikeozalski007-dev/apprg.git APPRG
cd APPRG
npm install
npm run apk
npx cap open android
```

Se o repositório for privado, entre na sua conta GitHub quando o Git solicitar.
O comando `npm run apk` prepara o pacote e o projeto Android; quem gera o APK é o Android Studio.
Ele cria a pasta Android apenas se ela ainda não existir, declara o acesso à câmera e copia os modelos faciais para o pacote.

Espere a sincronização do Gradle. Selecione **Build → Build Bundle(s) / APK(s) → Build APK(s)**
(em versões que usam o nome **Generate App Bundles or APKs**, escolha **Generate APKs**).

APK de teste: `android\app\build\outputs\apk\debug\app-debug.apk`.

Para distribuição, use **Build → Generate Signed Bundle / APK → APK** e guarde o arquivo de assinatura e suas senhas.
Use sempre a mesma assinatura para instalar atualizações por cima da versão anterior.

## Atualizações

```bat
cd /d "%USERPROFILE%\APPRG"
git pull --ff-only
npm install
npm run apk
npx cap open android
```

Não exclua a pasta Android nem o arquivo de assinatura. Se o Git informar alterações locais, preserve-as antes de atualizar.

## API e primeiro acesso

Faça pessoalmente o primeiro cadastro do dono no painel. Não há migração da senha da Lovable nem leitura automática por IA na VPS.
Gere uma chave de API no painel da VPS; a chave antiga não vale no banco novo.
Envie nome, nascimento, mãe e naturalidade explicitamente.

O domínio precisa responder por HTTPS para testar as chamadas do APK. Ele não precisa estar pronto só para abrir o projeto no Android Studio.