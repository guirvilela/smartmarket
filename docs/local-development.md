# Desenvolvimento local

Fluxo pensado para estações sem Docker (sem virtualização ou sem permissão para instalar o Docker Desktop).
Tudo roda como processo do usuário: nada exige privilégios de administrador.

## Ferramentas

| Ferramenta | Versão | Observação |
|---|---|---|
| JDK | 21 (qualquer distribuição; usamos Temurin) | O build exige 21+ (enforcer). Sem admin: baixe o zip em adoptium.net e extraia em `%USERPROFILE%\.jdks\`. |
| Maven | 3.9.x | Via wrapper (`./mvnw` / `mvnw.cmd`), baixado automaticamente para `~/.m2/wrapper`. Não instale Maven. |
| Node | 24 LTS | Recomendado via nvm-windows (`nvm install 24 && nvm use 24`) ou nvm/fnm no Linux/macOS. |
| PostgreSQL | 16 | Embarcado: binários vêm do Maven (`io.zonky.test`), usados por testes e pelo runner local. |
| Git | 2.x | Line endings normalizados por `.gitattributes`. |

Para o Maven usar o JDK 21 no terminal, aponte `JAVA_HOME` para a pasta do JDK (exemplos com Temurin
extraído em `.jdks`):

```bash
# Git Bash
export JAVA_HOME="$HOME/.jdks/jdk-21.0.13.1"
# PowerShell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\jdk-21.0.13.1"
# Linux/macOS com SDKMAN
sdk install java 21-tem
```

No IntelliJ, aponte o SDK do projeto para o mesmo diretório (ou deixe a IDE baixar o Temurin 21).

### Preparando uma máquina nova

```bash
git clone https://github.com/guirvilela/smartmarket.git
cd smartmarket/apps/api
./mvnw -v        # deve mostrar Java 21 e Maven 3.9.x
./mvnw verify    # primeira execução: baixa dependências e binários do PostgreSQL (alguns minutos)
```

Se a máquina tiver Docker, veja também [infrastructure/README.md](../infrastructure/README.md).

## API

### Testes

```bash
cd apps/api
./mvnw verify
```

A primeira execução extrai os binários do PostgreSQL para `%TEMP%\embedded-pg` (uns 40 s). As próximas
sobem o banco em 2-3 s. Os testes de integração compartilham uma instância por JVM, com diretório de dados
temporário descartado no fim. Nenhum teste depende de rede externa: o endpoint JWKS do Firebase é simulado
com WireMock.

### Subir a API

```bash
cd apps/api
export FIREBASE_PROJECT_ID=<id-do-projeto-firebase>
./mvnw spring-boot:test-run
```

Ou execute a classe `br.com.smartcompras.api.LocalDevApplication` (em `src/test/java`) pela IDE. Ela:

- sobe um PostgreSQL 16 embarcado em `localhost:54329`, com dados persistidos em `apps/api/.local/pgdata`
  (ignorado pelo Git);
- ativa o perfil `dev`, que habilita o Swagger (`http://localhost:8080/swagger-ui.html`) e os detalhes do
  health check.

Para conectar DBeaver/psql: `jdbc:postgresql://localhost:54329/postgres`, usuário e senha `postgres`.
Para zerar o banco local, pare a API e apague `apps/api/.local/`.

Para usar um PostgreSQL próprio, rode a aplicação principal com as variáveis `DB_URL`, `DB_USERNAME`,
`DB_PASSWORD` e `FIREBASE_PROJECT_ID` definidas: `./mvnw spring-boot:run -Dspring-boot.run.profiles=dev`.

### Chamando um endpoint autenticado

A API aceita apenas ID tokens do Firebase do projeto configurado. Até o app existir, obtenha um token pelo
REST do Firebase (`signInWithPassword`) ou pelo console e envie `Authorization: Bearer <token>` em
`GET /api/v1/me`.

## App mobile

Pré-requisitos: Node 24, Android Studio com SDK (platform-tools, build-tools, uma imagem de sistema) e
`ANDROID_HOME` definido. O emulador Android usa WHPX (Windows Hypervisor Platform), que funciona mesmo em
máquinas onde o Docker Desktop não roda; alternativamente conecte um celular Android com depuração USB.

```bash
cd apps/mobile
npm ci
cp .env.example .env     # EXPO_PUBLIC_API_URL: 10.0.2.2 para emulador, IP da máquina para celular físico
npm run typecheck && npm run lint && npm test
npm run android          # prebuild (gera android/), compila o dev client e instala no dispositivo
```

O primeiro `npm run android` baixa Gradle e dependências nativas (10 a 20 minutos). Depois, `npm start`
sobe só o Metro e o dev client já instalado conecta nele. A pasta `android/` é gerada e ignorada pelo Git:
configuração nativa vive em `app.json` e em config plugins.

Com a API rodando em `localhost:8080`, a tela inicial atual (verificação de conexão) mostra o servidor
"Online" e a resposta 401 de `GET /api/v1/me` com o `requestId`, confirmando o fluxo completo app → API.

Build Android com Gradle 9.4 funciona com JDK 21 (`JAVA_HOME` igual ao da API). O build precisa do NDK
indicado pelo React Native (27.1.12297006 no SDK 58); o Gradle tenta instalá-lo sozinho e falha se o disco
estiver cheio (o NDK ocupa ~3 GB).

**Windows exige "caminhos longos" habilitado.** O CMake espelha o caminho absoluto de cada fonte C++ dentro
das pastas de build, e o codegen autolinkado do app (`react_codegen_rnreanimated`,
`react_codegen_rngesturehandler_codegen`) gera caminhos acima de 300 caracteres, mais que o limite de 260 do
Windows (`ninja: error: ... Filename longer than 260 characters`). Isso independe de onde o repositório está
(até em `C:\s` estoura) e não se resolve com `subst` nem redirecionando `.cxx` (testado). Precisa de um
administrador rodar uma vez:

```powershell
New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWord -Force
```

Sem isso, as alternativas para obter o dev client são:

- **EAS Build** (nuvem da Expo, conta gratuita): `npx eas-cli login`, `npx eas-cli init` (uma vez, grava o
  `projectId` no `app.json`) e `npx eas-cli build --profile development --platform android` com o perfil já
  definido em `eas.json`. Instale o APK gerado com `adb install` e rode `npm start` para servir o JS. Só é
  preciso rebuildar quando mudam dependências nativas (ex.: ao adicionar o Firebase).
- Compilar em outra máquina (Linux/macOS, ou Windows com caminhos longos habilitados) e instalar o APK
  no emulador/celular daqui.

## Docker (opcional)

`infrastructure/docker-compose.yml` sobe PostgreSQL + API em qualquer máquina com Docker (servidor de CI,
deploy). Não é necessário para desenvolver nem testar. Se quiser containers sem instalar Docker localmente,
o Testcontainers Cloud (agente local + conta Docker) é uma alternativa, mas não faz parte do fluxo padrão.

## Problemas comuns

- `Could not start embedded PostgreSQL`: verifique se o antivírus não bloqueou `%TEMP%\embedded-pg` e se a
  porta 54329 (runner local) está livre.
- Build reclama de Java 17: `JAVA_HOME` ainda aponta para o JDK 17; exporte o caminho do JDK 21.
- `mvnw: Permission denied` em Linux/macOS: `chmod +x mvnw`.
