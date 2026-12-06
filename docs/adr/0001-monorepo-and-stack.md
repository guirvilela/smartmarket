# ADR-0001: Monorepo e stack tecnológica

- Status: substituído por ADR-0003 (backend no Supabase); a seção sobre o app continua válida
- Data: 2026-12-04

## Contexto

O MVP tem dois entregáveis acoplados pelo contrato da API: um app mobile (Expo/React Native) e um backend
(Java/Spring). Um único desenvolvedor mantém ambos. A estação de desenvolvimento não tem virtualização
disponível, portanto nem Docker Desktop nem alternativas baseadas em WSL2 funcionam.

## Decisões

### Monorepo com projetos independentes

`apps/api` e `apps/mobile` vivem no mesmo repositório, com `docs/` e `infrastructure/` ao lado, mas sem
workspace npm na raiz nem build agregador: cada projeto é construído com sua própria ferramenta (Maven
wrapper, npm). O Jenkinsfile roda os dois em estágios paralelos. Mudanças de contrato (OpenAPI) e de cliente
entram no mesmo commit.

### API: Java 21 + Spring Boot 4.2

O plano citava Spring Boot 3. A linha 3.5 teve o último release OSS em 25/06/2026 (3.5.16) e não recebe
mais correções sem suporte comercial; as linhas com suporte OSS em dezembro de 2026 são 4.0.x, 4.1.x e
4.2.x. Adotamos 4.2.0 (Spring Framework 7.1, Spring Security 7.2, Hibernate 7.4, Jackson 3), que é a versão
contra a qual o springdoc 3.2.1 é publicado. Consequências práticas: starters modulares
(`spring-boot-starter-webmvc`, `*-test` por módulo), `MockMvcTester` nos testes, Jackson 3
(`tools.jackson`).

Demais escolhas da API: Maven via wrapper (nenhuma instalação global), Flyway para migrações
(`ddl-auto=validate`), JPA/Hibernate, springdoc, Bucket4j (rate limit, Task 7), jsoup (parser HTML, Task 3),
WireMock para stubs HTTP e ArchUnit para regras estruturais. Lombok não é usado: records e Java 21 bastam.

### Banco de dados sem Docker: PostgreSQL embarcado

Testes de integração e o runner local usam `io.zonky.test:embedded-postgres`, que baixa os binários
oficiais do PostgreSQL 16 como artefatos Maven e sobe um servidor real como processo do usuário. Isso
substitui o Testcontainers tanto localmente quanto no CI: a suíte não depende de Docker em nenhum ambiente,
e os binários incluem as extensões `contrib` necessárias (`pg_trgm`, `unaccent`).

O Docker continua em `infrastructure/` (compose e Dockerfile) para deploy e para máquinas que o tenham.
Testcontainers Cloud e GitHub Codespaces foram considerados: ambos exigem conta externa e não removem a
necessidade de rodar o Expo e a IDE na estação local, então ficam como alternativas documentadas.

### Estrutura de pacotes da API

Monólito modular em `br.com.smartcompras.api.<módulo>`: `shared` (segurança, web, erros), `identity`,
e em seguida `fiscal`, `stores`, `catalog`, `invoices`, `pricing`, `lists`. Controllers ficam em
`<módulo>.web`. Regras ArchUnit impedem ciclos entre módulos e dependências de `shared` em módulos de
negócio.

### Convenções

Código, nomes de pacotes e commits em inglês; textos exibidos ao usuário (inclusive `detail` dos erros da
API) em pt-BR. Line endings LF no repositório (`.gitattributes`), tabs em Java (estilo Spring), dois espaços
em YAML/JSON/TS.

## Consequências

- Nenhuma dependência de virtualização para desenvolver ou testar; o CI precisa apenas de JDK 21 e Node.
- Spring Boot 4 é recente: documentação de terceiros ainda cita APIs do Boot 3; validar nomes de pacotes
  e propriedades diretamente nos jars quando houver dúvida (foi assim nesta task).
- Primeira execução de testes extrai ~50 MB de binários do PostgreSQL para `%TEMP%`.
