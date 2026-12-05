# Desenvolvimento local

Fluxo pensado para estações sem Docker (sem virtualização ou sem permissão para instalar o Docker Desktop).
Tudo roda como processo do usuário: nada exige privilégios de administrador.

## Ferramentas

| Ferramenta | Versão | Observação |
|---|---|---|
| JDK | 21 (Temurin) | Instalado em `%USERPROFILE%\.jdks\jdk-21.0.13.1` (sem admin). O build exige 21+ (enforcer). |
| Maven | 3.9.x | Via wrapper (`./mvnw`), baixado automaticamente para `~/.m2/wrapper`. |
| Node | 24 LTS | Via nvm-windows: `nvm use 24.14.1`. |
| PostgreSQL | 16 | Embarcado: binários vêm do Maven (`io.zonky.test`), usados por testes e pelo runner local. |
| Git | 2.x | Line endings normalizados por `.gitattributes`. |

Para o Maven usar o JDK 21 no terminal:

```bash
# Git Bash
export JAVA_HOME="$HOME/.jdks/jdk-21.0.13.1"
# PowerShell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\jdk-21.0.13.1"
```

No IntelliJ, aponte o SDK do projeto para o mesmo diretório.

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

## Docker (opcional)

`infrastructure/docker-compose.yml` sobe PostgreSQL + API em qualquer máquina com Docker (servidor de CI,
deploy). Não é necessário para desenvolver nem testar. Se quiser containers sem instalar Docker localmente,
o Testcontainers Cloud (agente local + conta Docker) é uma alternativa, mas não faz parte do fluxo padrão.

## Problemas comuns

- `Could not start embedded PostgreSQL`: verifique se o antivírus não bloqueou `%TEMP%\embedded-pg` e se a
  porta 54329 (runner local) está livre.
- Build reclama de Java 17: `JAVA_HOME` ainda aponta para o JDK 17; exporte o caminho do JDK 21.
- `mvnw: Permission denied` em Linux/macOS: `chmod +x mvnw`.
