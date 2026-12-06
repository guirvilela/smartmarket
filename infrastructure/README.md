# Infraestrutura

Arquivos para rodar a API em uma máquina com Docker (servidor próprio, VM, CI) e a pipeline Jenkins. Para
desenvolver sem Docker, veja [docs/local-development.md](../docs/local-development.md).

```
infrastructure/
  docker-compose.yml   PostgreSQL 16 + API (imagem construída a partir do Dockerfile)
  api/Dockerfile       build multi-stage, camadas do Spring Boot, usuário non-root, read-only
  Jenkinsfile          CI com estágios paralelos api/mobile e build da imagem em main
  .env.example         modelo das variáveis exigidas pelo compose
```

## Subindo com Docker Compose

Pré-requisitos: Docker Engine 24+ com Compose v2 (`docker compose version`).

```bash
git clone https://github.com/guirvilela/smartmarket.git
cd smartmarket
cp infrastructure/.env.example infrastructure/.env
# edite infrastructure/.env: DB_PASSWORD (senha forte) e FIREBASE_PROJECT_ID
docker compose -f infrastructure/docker-compose.yml --env-file infrastructure/.env up -d --build
docker compose -f infrastructure/docker-compose.yml --env-file infrastructure/.env logs -f api
curl http://localhost:8080/actuator/health
```

Comportamento:

- PostgreSQL fica disponível no host em `127.0.0.1:15432` por padrão (`DB_HOST_PORT` em `infrastructure/.env` pode alterar a porta); dados no volume `pgdata`.
- A API escuta em `0.0.0.0:8080` e aplica as migrações Flyway ao iniciar.
- Perfil padrão `prod` (logs JSON, `forward-headers-strategy=framework`). Para ver Swagger no servidor,
  defina `SPRING_PROFILES_ACTIVE=dev` no `.env`, apenas em ambiente de desenvolvimento.
- O container da API roda como uid 10001, sistema de arquivos somente leitura e sem capabilities.

Atualizar após um `git pull`:

```bash
docker compose -f infrastructure/docker-compose.yml --env-file infrastructure/.env up -d --build api
```

Backup e restauração do banco:

```bash
docker exec smartcompras-postgres pg_dump -U smartcompras -Fc smartcompras > backup-$(date +%F).dump
docker exec -i smartcompras-postgres pg_restore -U smartcompras -d smartcompras --clean < backup-YYYY-MM-DD.dump
```

## Acesso pelo app

O app Android aceita HTTP sem TLS apenas em builds de desenvolvimento. Para uso fora da rede local ou em
builds de produção, coloque a API atrás de um proxy com TLS (Caddy, nginx ou Traefik) e exponha só a porta
443; `forward-headers-strategy=framework` já faz a API reconhecer `X-Forwarded-*`.

## Jenkins

O `Jenkinsfile` espera no Jenkins: JDK configurado com o nome `temurin-21`, instalação NodeJS `node-24`
(plugin NodeJS), plugins JUnit e Coverage. O estágio da API roda `./mvnw verify` (testes usam PostgreSQL
embarcado, sem Docker); o estágio mobile só roda quando `apps/mobile/package.json` existir. A imagem Docker
é construída apenas em `main` e apenas se o agente tiver Docker.

## Verificação feita sem Docker

O Dockerfile não pôde ser construído na estação de desenvolvimento (sem virtualização). O passo de extração
em camadas (`java -Djarmode=tools -jar app.jar extract --layers --launcher`) e a inicialização via
`org.springframework.boot.loader.launch.JarLauncher` foram validados localmente com o jar gerado; o build da
imagem em si precisa ser confirmado na primeira máquina com Docker.
