# Direção visual do app

- Status: aprovada com ajustes em 2026-12-05 (pedido: moderno e limpo, sem o visual de folheto de
  supermercado)
- Base: verde primário `#1E8E3E`; UI em pt-BR; tema claro e escuro

## Para quem e para quê

Quem usa está no corredor do mercado, com uma mão livre, ou em casa revisando gastos. O app tem dois
trabalhos: capturar uma nota em segundos e responder "onde isso está mais barato?" e "isso subiu?". Tudo o
que não ajuda nesses dois momentos sai do caminho.

## Direção

Um app de finanças pessoais para o carrinho de compras: superfícies claras e calmas, muito espaço, uma só
família tipográfica, o verde como único acento de marca. O supermercado aparece na organização da
informação, não em decoração: rótulos à esquerda, valores à direita, colunas de preço alinhadas. Nada de
borda serrilhada, amarelo de cartaz ou tipografia condensada de oferta (descartados na revisão).

O único elemento ousado é o preço: grande, em peso semibold, com "R$" e centavos menores. Todo o resto é
contido para que ele apareça.

## Tokens

### Cores

| Nome | Claro | Escuro | Uso |
|---|---|---|---|
| Verde | `#1E8E3E` | `#3DB15F` | ações primárias, "baixou", marca |
| Fundo | `#F4F7F3` | `#0F1813` | fundo das telas |
| Superfície | `#FFFFFF` | `#172119` | listas agrupadas, folhas, campos |
| Texto | `#14211A` | `#E9EFE9` | texto principal |
| Texto secundário | `#5B6B60` | `#9AA89E` | unidades, datas, legendas |
| Alerta | `#C8402B` | `#E0583F` | "subiu", erro |
| Atenção | `#C98A1B` | `#E0A93A` | só em badges pequenos: cobertura parcial, confiança baixa |

Verde e alerta sempre acompanhados de um sinal textual (↑ 12%, ↓ 8%, "mais caro em"), para não depender
só da cor. O fundo é um branco frio levemente esverdeado, não creme.

### Tipografia

**Manrope** (400, 500, 600, 700) para tudo. Geométrica contemporânea, com algarismos tabulares, então
colunas de preço alinham. Escala: 13 / 15 / 17 texto; 20 / 24 títulos; 32 a 44 para o preço em destaque,
com "R$" e centavos a 50% do tamanho. Uma família só: hierarquia por tamanho e peso.

### Forma e espaço

- Raios: 12 em botões e campos, 16 em contêineres de lista, 24 em folhas (bottom sheets).
- Listas agrupadas em uma superfície por seção (estilo iOS Settings), itens separados por espaço, sem um
  card por item, sem sombras. Divisórias finas apenas entre itens da mesma nota.
- Texto alinhado à esquerda; preços alinhados à direita.
- Alvos de toque mínimos de 48 pt; ação principal sempre na zona do polegar.
- Ícones: Lucide, traço 1,75, sem preenchimento.

## Estrutura

Abas inferiores: **Início · Histórico · Listas · Conta**, com o botão **Escanear nota** fixo ao centro,
elevado sobre a barra. Dentro de uma aba a navegação é em pilha.

**Início é a comparação.** Troca de lista no topo quando há mais de uma (sem listar os produtos: o foco
aqui é a comparação; a lista se monta na tela do mercado ou em Listas), seguida da economia potencial e do
ranking de supermercados com o total da lista em cada um. Só mercados com **todos** os itens disputam o
"mais barato"; os que não têm algum item ficam em uma seção à parte. A cobertura é dita em texto ("Tem
todos os 2 produtos da lista", "Tem 1 dos 3 produtos da lista · faltam 2"), nunca como "2 de 2 itens".
Abaixo, os supermercados conhecidos com apelido e endereço.

**Tela do supermercado: só preços.** Sem header nativo: um botão redondo de voltar flutua no canto, e o
conteúdo começa com o apelido em destaque (definido por um administrador; "Supermercado Alvorada" em vez
da razão social da nota), a razão social e o CNPJ em texto pequeno, o endereço e "N produtos com preço ·
atualizado d mmm aaaa". Cada produto mostra o nome, "atualizado d mmm aaaa" e o preço grande à direita
("por kg" quando é pesado). Nada de botão "+" na linha: tocar no produto abre um painel inferior com
"Adicionar à lista ›" (que pede em qual lista, e soma 1 se já estiver nela) e "Ver histórico de preços".
A lista fica atrás de um botão de carrinho flutuante com contador, no canto inferior direito; ao tocar,
um painel sobe com a lista escolhida (chips para trocar quando há mais de uma), cada item com −/+
(lixeira no mínimo) e o total naquele mercado. Produtos já na lista continuam na tabela de preços, com a
marca "na lista ×N".
O gasto do mês mora na aba Histórico. Distância e tempo até o mercado (do mockup) entram quando houver
coordenadas das lojas e permissão de localização; "Ofertas" está fora do MVP por falta de fonte de dados.

```
 Início                              Compra importada
 ┌──────────────────────────────┐    ┌──────────────────────────────┐
 │ Boa tarde, Guilherme         │    │ ‹  Princesa · Varginha       │
 │                              │    │    2 dez 2026 · 12 itens     │
 │ Gasto em dezembro            │    │                              │
 │ R$ 196,02                    │    │ ┌──────────────────────────┐ │
 │ 1 compra · Princesa          │    │ │ Banana prata             │ │
 │                              │    │ │ 1,888 kg        R$ 33,95 │ │
 │ ┌──────────────────────────┐ │    │ │ Arroz Tio João 5 kg      │ │
 │ │ Subiram                  │ │    │ │ 1 un            R$ 32,90 │ │
 │ │ Café Pilão 500 g  ↑ 2,10 │ │    │ │ ...                      │ │
 │ │ Óleo Soya 900 ml  ↑ 0,80 │ │    │ └──────────────────────────┘ │
 │ │ Baixaram                 │ │    │                              │
 │ │ Leite Itambé 1 L  ↓ 0,45 │ │    │ Total           R$ 196,02    │
 │ └──────────────────────────┘ │    │                              │
 │                              │    │ 2 produtos não reconhecidos  │
 │        ( Escanear nota )     │    │ [ Revisar ]                  │
 │ Início Compras  ⊕  Listas Conta   │                              │
 └──────────────────────────────┘    └──────────────────────────────┘

 Produto                             Comparar lista
 ┌──────────────────────────────┐    ┌──────────────────────────────┐
 │ ‹ Café Pilão 500 g           │    │ ‹ Feira da semana · 14 itens │
 │                              │    │                              │
 │ R$ 18,90             ↑ 12%   │    │ ┌──────────────────────────┐ │
 │ último preço · Princesa      │    │ │ BH Supermercados         │ │
 │ R$ 37,80 / kg                │    │ │ 11 de 14 itens R$ 198,10 │ │  <- badge "faltam 3"
 │                              │    │ │ Princesa                 │ │
 │ ▂▃▃▅▄▆▇  90 dias             │    │ │ 14 de 14 itens R$ 212,40 │ │
 │ confiança alta               │    │ │ ABC                      │ │
 │                              │    │ │ 14 de 14 itens R$ 231,00 │ │
 │ ┌──────────────────────────┐ │    │ └──────────────────────────┘ │
 │ │ BH Supermercados R$ 16,99│ │    │                              │
 │ │ Princesa         R$ 18,90│ │    │ Cobertura parcial não é      │
 │ │ ABC              R$ 19,50│ │    │ "mais barato": a lista mostra│
 │ └──────────────────────────┘ │    │ sempre quantos itens faltam. │
 └──────────────────────────────┘    └──────────────────────────────┘
```

## Movimento

Um único momento orquestrado: ao concluir a importação, os itens da nota entram em sequência (stagger de
30 ms, 400 ms no total, Reanimated). Sucesso do scanner com uma animação Lottie curta. Nada de fade-in por
seção nem efeito em cada card. Com "reduzir movimento" ativo no sistema, tudo isso desliga.

## Texto

Frases curtas, verbos no imperativo, caixa de sentença. O botão diz o que acontece: "Escanear nota",
"Comparar lista", "Adicionar produto". Erro explica e orienta, sem pedir desculpas: "Não deu para ler o
QR Code. Aproxime a câmera do código impresso na nota." Tela vazia convida: "Suas compras aparecem aqui.
Escaneie a primeira nota."

## Pendências

- Ícone do app e splash: hoje são os placeholders do template Expo; proposta de ícone na Task 9.
- Nome exibido confirmado como "Smart Compras" até aviso em contrário.
