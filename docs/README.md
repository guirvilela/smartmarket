# Documentação

- [Configuração do Supabase](supabase-setup.md): projeto, migrações, autenticação, variáveis do app.
- [Desenvolvimento local](local-development.md): ferramentas, Expo Go, validação de migrações sem Docker.
- [QR Code da NFC-e](nfce-qr-code.md): chave de acesso, leiautes 2/3, portais por UF e allowlist.
- [Regras de domínio](business-rules.md): catálogo compartilhado, deduplicação de notas por fingerprint, exclusão de dados.
- [Direção visual do app](mobile-design-proposal.md): tokens, tipografia, estrutura de telas.
- Architecture Decision Records em [`adr/`](adr/): uma decisão por arquivo, numeração sequencial, status
  `proposto | aceito | substituído por ADR-nnnn`.
  - [ADR-0001: monorepo e stack](adr/0001-monorepo-and-stack.md) (parcialmente substituído)
  - [ADR-0002: baseline de segurança da API](adr/0002-api-security-baseline.md) (substituído)
  - [ADR-0003: backend no Supabase](adr/0003-supabase-backend.md)
