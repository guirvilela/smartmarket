# Regras de domínio

Este documento registra regras de produto acordadas para o catálogo, a importação de NFC-e e a exclusão de dados.

## Catálogo compartilhado

- O catálogo canônico de produtos é compartilhado entre todos os usuários.
- Compras importadas por QR Code fornecem observações para manter os dados do catálogo e os preços atualizados.
- Cerca de cinco compras distintas do mesmo produto, com preços diferentes, disparam a atualização automática dos dados compartilhados de catálogo e preço.
- Observações de preço são históricas e append-only: uma nova compra acrescenta um preço, nunca sobrescreve os anteriores.
- Ainda precisa ser definido como contar as cinco compras e determinar que os preços são diferentes para acionar a atualização automática.

## Supermercados

- Um supermercado é identificado pelo CNPJ e nasce da primeira nota importada, com a razão social, o nome fantasia (quando a nota traz) e o endereço impressos nela.
- O nome exibido a todos é o apelido (`display_name`), depois o nome fantasia, depois a razão social. O apelido é como o mercado é conhecido na cidade ("Supermercado Alvorada" para a razão social "Maglioni Ribeiro & Cia Ltda").
- Só administradores do app (`profiles.role = 'admin'`) definem ou removem apelidos, porque o nome vale para todas as famílias. Um membro nunca consegue se promover: o papel não é editável pelo próprio usuário.
- Preços e compras continuam ligados ao CNPJ; renomear não mexe em histórico.

## Importação de NFC-e

- Uma mesma NFC-e não pode ser importada mais de uma vez.
- A chave de acesso identifica a nota para detectar e rejeitar uma importação duplicada em todo o sistema, independentemente da conta.
- Para manter essa regra após a exclusão do histórico pessoal, o sistema conserva somente um fingerprint da chave, sem o valor original nem vínculo com o usuário.
- Uma importação duplicada não cria outra compra nem outra observação de preço.

## Exclusão dos dados do usuário

- Excluir uma nota remove os dados pessoais daquela compra e o registro correspondente no histórico do usuário.
- A exclusão não remove produtos do catálogo compartilhado nem observações de preço já registradas.
- Para cumprir essa regra, observações de preço devem ser armazenadas separadamente do documento fiscal e sem dependência da conta ou do histórico pessoal que originou a observação.
- O fingerprint global usado para deduplicação também permanece após a exclusão, sem identificar o usuário ou armazenar a chave em claro.
- Documentos fiscais continuam sujeitos à criptografia e às regras de retenção e exclusão de dados pessoais.
