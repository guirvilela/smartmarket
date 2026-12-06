# Smart Compras

Aplicativo para registrar compras de supermercado a partir do QR Code da NFC-e, acompanhar o histórico de
preços por produto e comparar listas de compras entre supermercados. Fase 1 (MVP) do documento
"Compras Inteligentes".

## Estrutura

```
apps/api/          API REST (Java 21, Spring Boot 4, PostgreSQL 16, Flyway)
apps/mobile/       App Expo SDK 58 / React Native (Expo Router, NativeWind, react-native-reusables)
docs/              Documentação, ADRs e proposta visual
infrastructure/    docker-compose, Dockerfile da API, Jenkinsfile
```

## Começando

Pré-requisitos: JDK 21, Node 24 (LTS), Git. Docker é opcional: testes e desenvolvimento local usam um
PostgreSQL embarcado (processo local, sem virtualização). Detalhes em
[docs/local-development.md](docs/local-development.md).

```bash
cd apps/api
./mvnw verify                                   # compila, testa e gera relatório JaCoCo
FIREBASE_PROJECT_ID=<id> ./mvnw spring-boot:test-run   # sobe a API em http://localhost:8080 (perfil dev)
```

Com o perfil `dev` ativo, a documentação OpenAPI fica em `http://localhost:8080/swagger-ui.html`.

```bash
cd apps/mobile
npm ci && cp .env.example .env
npm run android                                 # dev client no emulador/celular Android
```

## Documentação

- [Regras de domínio](docs/business-rules.md)
- [Desenvolvimento local](docs/local-development.md)
- [Configuração do Supabase](docs/supabase-setup.md)
- [Infraestrutura (Docker, Jenkins)](infrastructure/README.md)
- [Firebase Authentication](docs/firebase-setup.md)
- [QR Code da NFC-e](docs/nfce-qr-code.md)
- [Direção visual do app](docs/mobile-design-proposal.md)
- [ADR-0001: monorepo e stack](docs/adr/0001-monorepo-and-stack.md)
- [ADR-0002: baseline de segurança da API](docs/adr/0002-api-security-baseline.md)
