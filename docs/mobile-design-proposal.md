# Proposta visual do app (para aprovação)

- Status: proposta, aguardando aprovação
- Data: 2026-12-05
- Base: verde primário `#1E8E3E` do mockup; UI em pt-BR; tema claro e escuro

## Para quem e para quê

Quem usa está no corredor do mercado, com uma mão livre, ou no sofá revisando gastos. O app tem dois
trabalhos: capturar uma nota em segundos e responder "onde isso está mais barato?" e "isso subiu?".
Tudo o que não ajuda nesses dois momentos sai do caminho.

## De onde vem a identidade

Do próprio universo do supermercado brasileiro, não de um kit genérico de app:

- **Cupom fiscal**: papel térmico branco-frio, itens à esquerda, valores alinhados à direita, borda
  serrilhada. É a metáfora da tela de compra importada.
- **Cartaz de oferta**: números grandes, condensados e pesados, "R$" e centavos menores. É o tratamento
  de todo preço no app, o único elemento visualmente ousado.
- **Etiqueta de gôndola**: verde para "baixou", vermelho para "subiu", amarelo para "atenção".

## Tokens

### Cores

| Nome | Claro | Escuro | Uso |
|---|---|---|---|
| Verde | `#1E8E3E` | `#3DB15F` | ações primárias, "mais barato", marca |
| Papel | `#F4F7F3` | `#0F1813` | fundo |
| Superfície | `#FFFFFF` | `#172119` | cupom, folhas, campos |
| Tinta | `#14211A` | `#E9EFE9` | texto |
| Rótulo | `#5B6B60` | `#9AA89E` | texto secundário, unidades |
| Etiqueta | `#C8402B` | `#E0583F` | "mais caro", erro |
| Cartaz | `#F2C94C` | `#F2C94C` | atenção: cobertura parcial, confiança baixa |

Verde e etiqueta nunca aparecem sem um sinal textual junto (↑ 12% / ↓ 8%, "mais caro em"), para não depender
só da cor.

### Tipografia

- **Atkinson Hyperlegible Next** (400, 500, 700) para toda a interface. Foi desenhada para leitura
  rápida e dígitos inconfundíveis (0 com barra, 1 e l distintos), exatamente o que um app lido de relance
  no corredor precisa. Hierarquia por tamanho e peso: 13 / 15 / 17 texto, 20 / 24 títulos.
- **Barlow Condensed** (600, 700) só para preços e números grandes: 28 a 56 pt, "R$" e centavos a 40% do
  tamanho, algarismos tabulares para colunas alinharem. Nunca em rótulos ou texto corrido.

### Forma e espaço

- Raio 12 em botões e campos, 24 em folhas (bottom sheets), chips redondos. Um raio por nível de hierarquia.
- Listas separadas por espaço (12/16), sem um card por item e sem sombras repetidas. Linhas finas só dentro
  do cupom, onde significam "item da nota".
- Texto alinhado à esquerda; preços alinhados à direita (grade do cupom).
- Alvos de toque mínimos de 48 pt; ação principal sempre na zona do polegar.

## Estrutura

Abas inferiores: **Início · Compras · Listas · Conta**, com o botão **Escanear nota** fixo ao centro, acima
da barra. Dentro de uma aba a navegação é em pilha.

```
 Início                              Compra importada
 ┌──────────────────────────────┐    ┌──────────────────────────────┐
 │ Olá, Guilherme               │    │ ‹  PRINCESA · Varginha       │
 │                              │    │ ╭╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╮ │  <- borda serrilhada
 │ Última compra   ter, 2 dez   │    │ │ 02/12/2026 · 12 itens    │ │
 │ PRINCESA        R$ 196,02    │    │ │                          │ │
 │                 ──────────   │    │ │ BANANA PRATA             │ │
 │ Subiram desde a última vez   │    │ │ 1,888 kg         R$ 33,95│ │
 │  Café Pilão 500g   ↑ R$ 2,10 │    │ │ ARROZ TIO JOÃO 5KG       │ │
 │  Óleo Soya 900ml   ↑ R$ 0,80 │    │ │ 1 un             R$ 32,90│ │
 │                              │    │ │ ...                      │ │
 │ Baixaram                     │    │ │ Total           R$ 196,02│ │  <- cartaz 32pt
 │  Leite Itambé 1L   ↓ R$ 0,45 │    │ ╰──────────────────────────╯ │
 │                              │    │                              │
 │        [ Escanear nota ]     │    │ Produtos não reconhecidos (2)│
 │ Início Compras  ⊕  Listas Conta   │ [ Revisar ]                  │
 └──────────────────────────────┘    └──────────────────────────────┘

 Produto                             Comparar lista
 ┌──────────────────────────────┐    ┌──────────────────────────────┐
 │ ‹ Café Pilão 500g            │    │ ‹ Feira da semana · 14 itens │
 │                              │    │                              │
 │ R$ 18,90          ↑ 12%      │    │ PRINCESA        R$ 212,40    │  <- preço em cartaz
 │ último preço · PRINCESA      │    │ 14 de 14 itens               │
 │ R$ 37,80 / kg                │    │                              │
 │                              │    │ BH SUPERMERCADOS R$ 198,10   │
 │ ▂▃▃▅▄▆▇  (90 dias)           │    │ 11 de 14 itens · faltam 3    │  <- cartaz amarelo
 │ confiança alta               │    │                              │
 │                              │    │ ABC             R$ 231,00    │
 │ Onde está mais barato        │    │ 14 de 14 itens               │
 │  BH SUPERMERCADOS  R$ 16,99  │    │                              │
 │  PRINCESA          R$ 18,90  │    │ Cobertura parcial não é      │
 │  ABC               R$ 19,50  │    │ "mais barato": a lista mostra│
 │                              │    │ sempre quantos itens faltam. │
 └──────────────────────────────┘    └──────────────────────────────┘
```

## Movimento

Um único momento orquestrado: ao concluir a importação, o cupom "sai da impressora" (itens entram de cima
para baixo em sequência, 400 ms no total, Reanimated). Sucesso do scanner com uma animação Lottie curta.
Nada de fade-in por seção nem efeito em cada card. `prefers-reduced-motion` desliga tudo isso.

## Texto

Frases curtas, verbos no imperativo, caixa de sentença. O botão diz o que acontece: "Escanear nota",
"Comparar lista", "Adicionar produto". Erro explica e orienta, sem pedir desculpas: "Não deu para ler o
QR Code. Aproxime a câmera do código impresso na nota." Tela vazia convida: "Suas compras aparecem aqui.
Escaneie a primeira nota."

## Revisão contra o "app padrão"

Conferi a proposta contra os clichês mais comuns de design gerado: fundo creme com serifa e terracota;
fundo preto com verde-neon; hairlines e cantos retos de jornal; kit de cards idênticos com sombra;
rótulos em caixa alta, pontos-medianos e fontes mono para legendas. Nenhum entra: o fundo é papel
frio-esverdeado, não creme; o verde é a marca, com saturação moderada no escuro; linhas finas só dentro
do cupom; itens de lista sem card; a condensada fica restrita a números. O risco assumido é a tipografia
(Atkinson tem letras de personalidade forte); se parecer demais, a alternativa de mesmo propósito é
**Public Sans**, mantendo Barlow Condensed nos preços.

## O que preciso de você

1. Aprovação desta direção (ou o mockup original, para eu alinhar cores secundárias, ícone e wordmark).
2. `google-services.json` do projeto Firebase e o Web client ID do Google Sign-In (Task 10).
3. Confirmar o nome exibido do app: "Smart Compras".
