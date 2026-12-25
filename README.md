# Leandro's Lanches — site de pedidos

Cardápio online com envio do pedido pelo WhatsApp. Site estático em HTML, CSS e JavaScript, sem dependências nem servidor, publicado no GitHub Pages.

## Funcionamento

1. Ao tocar em um item, abre a tela do produto com variante (quando houver), opção **COMPLETO**, adicionais, observação e quantidade. Ao desmarcar, o card passa a se chamar **PERSONALIZADO** e abre abaixo a lista de ingredientes da descrição para o cliente marcar os que quer (ao menos um); a mensagem traz o item como PERSONALIZADO, seguido de "Só com:" e os ingredientes marcados. Bebidas sem variante entram direto no pedido; bebidas não têm adicionais nem observação.
2. Na seção **Finalizar pedido** ficam o carrinho, a forma de recebimento (Entrega ou Retirada no food truck), os dados do cliente, o endereço e a forma de pagamento (Pix, Dinheiro, Cartão de débito ou Cartão de crédito; Pix vem marcado). Em Dinheiro, o cliente informa o valor que vai entregar e o site mostra o troco; o envio exige valor igual ou maior que o total, e a mensagem traz o valor entregue e o troco.
3. **Enviar pedido** valida os campos obrigatórios (nome, telefone e, na entrega, rua, número, bairro e complemento — ou a opção "Não tenho complemento") e abre o WhatsApp da loja com uma mensagem pronta:
   - pedido: número, cliente, itens, adicionais, observações, total, pagamento e recebimento;
   - na entrega, abaixo de um separador "PARA O MOTOBOY": número do pedido, cliente, telefone, endereço, complemento, referência, link do Google Maps, valor e pagamento.
   Na entrega, antes de abrir o WhatsApp, um aviso mostra o total do pedido, a entrega como "A calcular" e explica que o valor da entrega será informado na conversa; o pedido só é registrado e enviado no botão **Enviar pedido** do aviso. Na retirada, o envio é direto.
4. Depois do envio o pedido é zerado. O botão **Novo pedido** apaga o pedido atual sem enviar (pede confirmação com um segundo toque).

O estado do pedido fica no `localStorage` do navegador (chave `leandros_pedido_v1`), preservando carrinho e dados ao voltar do WhatsApp.

A mensagem não usa emojis: o link `wa.me` não os transmite corretamente.

## Configuração

Em `cardapio.js`:

| Campo | Uso |
|---|---|
| `CONFIG.whatsPedidos` | Número que recebe os pedidos, só dígitos: 55 + DDD + número |
| `CONFIG.nomeLoja` | Nome exibido no topo da mensagem |
| `CONFIG.cidade` | Cidade acrescentada ao endereço no link do mapa; vazio para não incluir |
| `ADICIONAIS` | Adicionais disponíveis e preços |
| `CARDAPIO` | Seções, itens, descrições, preços e variantes |

Os links do topo (Instagram e endereço do food truck no Google Maps) e o contato do rodapé ficam em `index.html`.

Propriedades de um item em `CARDAPIO`:

- `variantes`: lista de opções; o cliente escolhe uma. Cada opção pode ter preço próprio.
- `desc`: ingredientes separados por vírgula ou "e"; também formam a lista de escolha quando COMPLETO é desmarcado. Um trecho entre parênteses com "/" (ex.: `(frango / calabresa)`) é trocado pela variante escolhida.
- `adicionais: true`: mostra a opção COMPLETO e a lista de adicionais.
- `info` (na seção): linha de destaque exibida abaixo do título da seção.
- `bebida: true`: oculta observação e usa o título "Escolha o sabor" nas variantes.
- `doce: true`: oculta observação e não conta como lanche (sem maionese grátis) nem como bebida.
- `escolha`: título próprio da escolha da variante (ex.: "Com ou sem gás?").

## Comandas de mesa (painel)

No painel, **Atendimento na mesa** registra o pedido com a conta em aberto (`aberto = true`, sem forma de pagamento). Exige o número da mesa ou o nome do cliente. As comandas abertas aparecem sempre primeiro no varal, da mais antiga para a mais nova, e só entram nas métricas e na planilha depois de fechadas. **Itens** acrescenta à mesma comanda (cada acréscimo guarda o horário em `em`) e a via da cozinha traz só o que foi acrescentado. **Fechar conta** registra o pagamento, que pode ser dividido.

## Dados sensíveis (painel)

Faturamento, valor médio, total das mesas abertas, total gasto e ticket médio por cliente só aparecem para administradores e para usuários que receberam uma senha de dados sensíveis em **Usuários**. Para eles, os valores começam ocultos e são liberados no bloco de faturamento da Visão geral (administrador sem senha criada libera com um toque). Para os demais, essas informações não são exibidas. Na planilha, a prévia fica oculta e o download pede a senha de dados sensíveis a cada vez. O valor de cada pedido continua visível a toda a equipe, para atender e cobrar.

## Acesso da conta comum (painel)

Usuário que não é administrador vê só os pedidos do dia, que recomeça no horário definido pelo administrador em **Usuários → Fim da noite** (de 00:00 a 06:00, horário de Brasília; tabela `config_painel`, padrão 02:00). O mesmo horário vale para os filtros de período e os dias da semana das métricas. A conta comum vê também as mesas ainda abertas. Pedido de outra data aparece apenas ao pesquisar o número completo em Pedidos, para ver e imprimir, sem editar ou apagar. A regra fica no banco (políticas de `pedidos` e funções `inicio_do_dia` e `buscar_pedido`); a coluna `fechado_em` mantém visível no dia a mesa que abriu antes da virada e fechou depois.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `index.html` | Estrutura da página |
| `style.css` | Estilos (amarelo `#FFAA01`, preto `#141414`) |
| `cardapio.js` | Configuração e cardápio |
| `app.js` | Cardápio interativo, tela do produto, carrinho, validação e montagem da mensagem |
| `logo-leandros.png` | Logo do topo |
| `papel.png` | Estampa do fundo, em faixas de 380 × 1520 px alinhadas às bordas da coluna do cardápio |
| `papel-lucasfortes.png` | Estampa do fundo do painel (440 × 560 px), com a marca de quem desenvolveu |
| `pacifico.woff2` | Fonte do slogan |
| `favicon-hamburguer.png` | Ícone da aba do navegador (emoji de hambúrguer) |
| `icon-192.png` | Ícone do atalho na tela inicial |
| `instalar-painel-leandros.bat` | Instalador do painel no Windows, com impressão direta |
| `og.jpg` | Imagem de pré-visualização ao compartilhar o link |

## Atualização

Após alterar `style.css`, `cardapio.js`, `app.js` ou `papel.png`, aumente o número `?v=` nas referências em `index.html` e `style.css` para que os navegadores baixem a versão nova.

## Domínio próprio

Para usar um domínio, crie no provedor do domínio os registros A `185.199.108.153`, `185.199.109.153`, `185.199.110.153` e `185.199.111.153` e um CNAME `www` apontando para `lucasfortesrec-lgtm.github.io`. Depois adicione o arquivo `CNAME` com o domínio na raiz do repositório e ative HTTPS em Settings → Pages.
