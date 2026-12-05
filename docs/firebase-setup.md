# Firebase Authentication: configuração

O app autentica com Firebase Authentication (e-mail/senha e Google); a API só valida os ID tokens emitidos
pelo Firebase (ADR-0002). Nenhum segredo do Firebase vai para o repositório: `google-services.json` fica
fora do Git e os identificadores públicos entram por variáveis de ambiente.

## 1. Projeto Firebase

1. Em [console.firebase.google.com](https://console.firebase.google.com) crie o projeto (ex.: `smart-compras`).
   Anote o **Project ID** (fica em Configurações do projeto > Geral). É esse valor que a API usa.
2. Em **Authentication > Sign-in method** habilite:
   - **E-mail/senha**;
   - **Google** (informe um e-mail de suporte). Ao salvar, o Firebase cria um **Web client ID** OAuth
     (`xxxx.apps.googleusercontent.com`), visível em "Configuração do SDK da Web" dentro do provedor
     Google. O app usa esse ID no Google Sign-In nativo.

## 2. App Android

1. Em **Configurações do projeto > Seus apps > Adicionar app > Android**:
   - Nome do pacote: `br.com.smartcompras.app` (igual a `expo.android.package` em `apps/mobile/app.json`);
   - Apelido: Smart Compras;
   - Certificado SHA-1 de depuração (obrigatório para o Google Sign-In). Obtenha com o keystore gerado
     pelo prebuild:

     ```bash
     cd apps/mobile && npx expo prebuild --platform android --no-install
     keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android | grep -E "SHA1|SHA256"
     ```

     Cadastre SHA-1 e SHA-256. Quando houver keystore de release (EAS ou própria), cadastre também os
     dela.
2. Baixe o **`google-services.json`** e salve em `apps/mobile/google-services.json` (ignorado pelo Git).

## 3. Variáveis

| Onde | Variável | Valor |
|---|---|---|
| API (`infrastructure/.env` ou ambiente) | `FIREBASE_PROJECT_ID` | Project ID |
| App (`apps/mobile/.env`) | `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Project ID (exibido em diagnósticos; valida que app e API falam do mesmo projeto) |
| App (`apps/mobile/.env`) | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Web client ID do provedor Google |

`EXPO_PUBLIC_*` são públicos por natureza (vão para o bundle). O `google-services.json` também contém apenas
identificadores públicos, mas fica fora do Git para que cada ambiente (dev, produção) use o seu.

## 4. O que acontece no app

`apps/mobile/app.config.ts` detecta a presença de `google-services.json` e só então ativa
`expo.android.googleServicesFile` e os config plugins do Firebase. Sem o arquivo, o app compila e roda sem
autenticação (a tela de conexão mostra "nenhum usuário conectado" e a API responde 401). Com o arquivo:

```bash
cd apps/mobile
npx expo install @react-native-firebase/app @react-native-firebase/auth @react-native-google-signin/google-signin expo-local-authentication
npm run android     # novo prebuild + build do dev client com os módulos nativos
```

A implementação da sessão (login por e-mail/senha, Google, bloqueio por biometria com
`expo-local-authentication`) entra em `src/features/auth/` substituindo o provedor atual, que hoje responde
"sem sessão". Esse é o escopo da Task 10; este documento cobre só o que precisa existir antes dela.

## 5. Verificando

1. API rodando com `FIREBASE_PROJECT_ID` do mesmo projeto.
2. No app, entrar com e-mail/senha; a tela de conexão deve mostrar `GET /api/v1/me` com `uid` e e-mail.
3. Um token de outro projeto Firebase deve ser recusado com 401 (`aud`/`iss` diferentes), o que já está
   coberto pelos testes da API.

## Problemas comuns

- **`DEVELOPER_ERROR` no Google Sign-In**: SHA-1 do keystore em uso não cadastrado no Firebase, ou Web
  client ID errado. Baixe o `google-services.json` de novo após cadastrar o SHA.
- **401 na API com usuário logado**: `FIREBASE_PROJECT_ID` da API diferente do projeto do app; compare com
  `EXPO_PUBLIC_FIREBASE_PROJECT_ID`.
- **Build falha com "Path to google-services.json is not defined"**: o arquivo não está em
  `apps/mobile/google-services.json`.
