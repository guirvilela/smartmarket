# Regras de domínio

Este documento registra regras de produto acordadas para o catálogo, a importação de NFC-e e a exclusão de dados.

## Catálogo compartilhado

- O catálogo canônico de produtos é compartilhado entre todos os usuários.
- Compras importadas por QR Code fornecem observações para manter os dados do catálogo e os preços atualizados.
- Cerca de cinco compras distintas do mesmo produto, com preços diferentes, disparam a atualização automática dos dados compartilhados de catálogo e preço.
- Observações de preço são históricas e append-only: uma nova compra acrescenta um preço, nunca sobrescreve os anteriores.
- Ainda precisa ser definido como contar as cinco compras e determinar que os preços são diferentes para acionar a atualização automática.

## Famílias

- Uma pessoa pertence a exatamente uma família. Toda conta nasce com a própria ("Minha família"), administrada por ela.
- Entrar em outra família (código de convite) leva junto as compras e listas da pessoa e apaga a família que ficou vazia. Quem administra uma família com outras pessoas não consegue entrar em outra sem antes removê-las.
- Só o administrador convida e renomeia; convidar exige que a família tenha um nome próprio (não o padrão "Minha família"). O administrador não sai da própria família; membros podem sair e voltam a ter uma família só sua, com seus dados.

## Compras e listas pessoais

- Cada compra e cada lista é **da família** (padrão) ou **pessoal**: pessoal só aparece para quem criou, inclusive no histórico, nos totais e no documento fiscal arquivado.
- Os preços de uma compra pessoal alimentam o catálogo compartilhado do mesmo jeito (eles não identificam a compra nem a pessoa).
- Uma nota já importada como compra pessoal por outra pessoa da família é recusada como "já cadastrada", sem dizer por quem.

## Fotos de produtos

- Um produto tem no máximo uma foto, visível para todas as famílias (bucket público `product-images`, caminho `<id do produto>/<timestamp>.jpg`, reduzida a 640 px pelo app).
- Qualquer pessoa pode enviar a **primeira** foto de um produto; trocar ou remover é só para administradores do app.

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
