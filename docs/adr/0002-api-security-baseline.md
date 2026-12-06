# ADR-0002: Baseline de segurança da API

- Status: substituído por ADR-0003 (a API Java foi removida; os requisitos de segurança foram reimplementados em RLS e funções SQL)
- Data: 2026-12-04

## Contexto

A API recebe documentos fiscais com dados pessoais do usuário (chave da NFC-e, histórico de compras) e é
consumida exclusivamente pelo app mobile. A autenticação é delegada ao Firebase Authentication; o backend
só valida ID tokens. Requisitos do plano: deny-by-default, nenhum dado pessoal em logs, erros previsíveis.

## Decisões

### Resource server stateless validando ID tokens do Firebase

Spring Security OAuth2 Resource Server com `JwtDecoder` próprio (`FirebaseJwtDecoderConfiguration`):

- assinatura RS256 contra o JWK set
  `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
  (timeouts de 5 s; cache de chaves do Nimbus). O endpoint de descoberta OIDC não é consultado no startup,
  então a aplicação sobe sem rede e os testes apontam o JWK set para um WireMock;
- claims exigidas pela documentação do Firebase para verificação com biblioteca de terceiros: `exp` no
  futuro, `iat` e `auth_time` no passado, `aud` igual ao project id, `iss` igual a
  `https://securetoken.google.com/<project-id>`, `sub` não vazio (uid). Tolerância de 60 s para relógio.
- `FIREBASE_PROJECT_ID` é configuração obrigatória; a aplicação não sobe sem ele.

Sessão `STATELESS`, sem cookies, sem form login/basic auth. CSRF desabilitado por não existir credencial
ambiente (cookie) que uma requisição cross-site pudesse reaproveitar.

### Autorização deny-by-default

Cadeia única para a API (`SecurityConfiguration`):

| Caminho | Regra |
|---|---|
| `GET /actuator/health`, `/actuator/health/**` | público (probe de liveness/readiness, sem detalhes) |
| `/api/**` | autenticado |
| qualquer outro | `denyAll` |

Somente o endpoint `health` do Actuator é exposto. Swagger/OpenAPI só existem quando
`springdoc.api-docs.enabled=true` (perfil `dev`), em uma cadeia própria registrada condicionalmente; em
qualquer outro perfil esses caminhos caem na regra `denyAll`.

### Erros no formato RFC 9457

Todo erro (inclusive 401/403 gerados dentro do filtro de segurança, via delegação ao
`HandlerExceptionResolver`) vira `application/problem+json` com `status`, `title`, `detail` em pt-BR,
`instance` e `requestId`. Mensagens de exceção e stack traces nunca chegam ao cliente;
`server.error.include-*` fica em `never`. O header `WWW-Authenticate` segue a RFC 6750 sem
`error_description`.

### Correlação sem PII

`RequestIdFilter` (primeiro filtro) aceita `X-Request-Id` do cliente se casar com `[A-Za-z0-9._-]{1,64}`,
senão gera um UUID; o valor vai para o header de resposta, para o problem detail e para o MDC (`requestId`).
Logs em nível INFO, sem SQL (`show-sql=false`), sem headers nem corpos. No perfil `prod` a saída é JSON
estruturado (ECS). Regra: nunca logar token, e-mail, CPF, chave de acesso ou corpo de requisição.

### Cabeçalhos de endurecimento

Além dos padrões do Spring Security (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Cache-Control: no-store`), a API envia `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`,
`Referrer-Policy: no-referrer` e HSTS de um ano (emitido em conexões TLS; `forward-headers-strategy=framework`
no perfil `prod` para reconhecer o proxy).

### Limites de entrada

Uploads e formulários limitados a 2 MB (documentos fiscais são pequenos), headers a 16 KB. Rate limit por
usuário/IP (Bucket4j) entra na Task 7.

## Consequências

- Qualquer novo endpoint é protegido por padrão; exceções exigem alteração explícita em
  `SecurityConfiguration`, coberta por teste.
- Testes de segurança rodam com tokens reais assinados por uma chave de teste publicada via WireMock, o que
  exercita decoder, resolução de `kid` e validadores de ponta a ponta.
- O app precisa enviar `X-Request-Id` (opcional) e exibir `requestId` em telas de erro para suporte.
