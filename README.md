# Leandro's Lanches — site de pedidos

Cardápio online com pedido pelo WhatsApp. HTML, CSS e JavaScript puros, sem servidor: roda direto no GitHub Pages.

## Como funciona
1. O cliente toca num item e escolhe a opção, os adicionais, a quantidade e uma observação.
2. No fim da página preenche os dados e o endereço e escolhe o pagamento (Pix em destaque, crédito ou débito).
3. O botão **Enviar pedido** abre o WhatsApp do food truck com uma mensagem já escrita:
   - em cima, o pedido completo: número, itens, adicionais, observações, total e pagamento;
   - embaixo, depois de uma linha "PARA O MOTOBOY", o bloco da entrega: número do pedido, nome, telefone, endereço, link do mapa e valor, para copiar e mandar ao entregador.
   - Na retirada, vai só a parte do pedido.

O pedido fica salvo no aparelho do cliente, então nada se perde quando ele vai ao WhatsApp e volta.

## Onde editar
Tudo fica em `cardapio.js`:
- `CONFIG.whatsPedidos`: o número que recebe os pedidos. **Hoje está o número de teste**; para usar o do food truck, troque por `5548999412345`.
- `CONFIG.cidade`: a cidade usada no link do mapa (ex.: `'São José - SC'`).
- `ADICIONAIS` e `CARDAPIO`: os itens, os preços, as descrições e as opções.

## Arquivos
- `index.html`: a estrutura da página
- `style.css`: o visual (cores do cardápio: amarelo `#FFAA01` e preto)
- `cardapio.js`: o cardápio e as configurações
- `app.js`: o carrinho, a tela do produto, a finalização e as mensagens
- `logo.png`, `favicon.png`, `icon-192.png`, `og.jpg`: o logo, os ícones e a imagem de compartilhamento
