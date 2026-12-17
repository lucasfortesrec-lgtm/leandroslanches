/* =========================================================
   CONFIGURAÇÃO E CARDÁPIO — Leandro's Lanches
   Para mudar preço, item ou número, edite só este arquivo.
   ========================================================= */

const CONFIG = {
  // WhatsApp que recebe os pedidos (só números: 55 + DDD + número)
  whatsPedidos: '5548999412345',
  nomeLoja: "Leandro's Lanches",
  // Cidade acrescentada ao endereço no link do mapa (ex.: 'São José - SC'); vazio = sem cidade
  cidade: '',
  // Banco de dados do painel (Supabase). A chave publicável é pública por natureza:
  // com ela o site só consegue gravar pedidos, nunca ler (regras em supabase/schema.sql).
  supabaseUrl: 'https://dwbnfzsfemhoiodjwpoo.supabase.co',
  supabaseKey: 'sb_publishable_E9vDm0tDfO904Yw8pIvEvw_T-Pvz70k'
};

// Descrição base que se repete em vários lanches
const BASE = 'milho, ervilha, alface, tomate, queijo, maionese, ketchup e mostarda';

// Adicionais (valem para lanches, cachorros e torradas)
const ADICIONAIS = [
  { nome: 'Ovo', preco: 3.5 },
  { nome: 'Batata palha', preco: 3.5 },
  { nome: 'Queijo', preco: 3.5 },
  { nome: 'Apresuntado', preco: 3.5 },
  { nome: 'Cebola', preco: 3.5 },
  { nome: 'Hambúrguer', preco: 10 },
  { nome: 'Calabresa', preco: 10 },
  { nome: 'Frango', preco: 10 },
  { nome: 'Bacon', preco: 10 },
  { nome: 'Filé mignon', preco: 15 },
  { nome: 'Coração', preco: 15 },
  { nome: 'Contra filé', preco: 15 },
  { nome: 'Maionese extra para levar', preco: 3 }
];

// variantes: o cliente escolhe uma (ex.: desfiado ou bife)
// adicionais: true = mostra a lista de adicionais na tela do produto
// fixos: ingredientes que não podem ser tirados no lanche personalizado
const CARDAPIO = [
  {
    id: 'xis', titulo: 'Xis Prensado', itens: [
      { id: 'xsimples', nome: 'X Simples', preco: 23, desc: 'Pão, hambúrguer, ovo, queijo, apresuntado, maionese, ketchup e mostarda', adicionais: true },
      { id: 'xsalada', nome: 'X Salada', preco: 27, desc: 'Pão, hambúrguer, ovo, tomate, alface, milho, ervilha, queijo, apresuntado, maionese, ketchup e mostarda', adicionais: true },
      { id: 'xgalinha', nome: 'X Galinha', preco: 27, desc: 'Pão, frango, ovo, ' + BASE, adicionais: true,
        variantes: [{ nome: 'Desfiado', preco: 27 }, { nome: 'Bife', preco: 29 }] },
      { id: 'xbacon', nome: 'X Bacon', preco: 35, desc: 'Pão, hambúrguer, bacon picado, ovo, ' + BASE, adicionais: true },
      { id: 'xcalabresa', nome: 'X Calabresa', preco: 27, desc: 'Pão, calabresa, ovo, ' + BASE, adicionais: true },
      { id: 'xlombinho', nome: 'X Lombinho', preco: 29, desc: 'Pão, lombo suíno, ovo, ' + BASE, adicionais: true },
      { id: 'xcoracao', nome: 'X Coração', preco: 38, desc: 'Pão, coração de frango, ovo, ' + BASE, adicionais: true },
      { id: 'xcarne', nome: 'X Carne', preco: 38, desc: 'Pão, carne (contra filé), ovo, ' + BASE, adicionais: true },
      { id: 'xfile', nome: 'X Filé Mignon', preco: 45, desc: 'Pão, filé mignon, ovo, ' + BASE, adicionais: true },
      { id: 'xcasa', nome: 'X da Casa', preco: 52, desc: 'Pão, hambúrguer, filé mignon, frango, coração, calabresa, bacon, ovo, milho, ervilha, alface, tomate, queijo, apresuntado, maionese, ketchup e mostarda', adicionais: true },
      { id: 'xcalifornia', nome: 'X Califórnia', preco: 37, desc: 'Pão, hambúrguer, figo, abacaxi, pêssego, ovo, ' + BASE, adicionais: true,
        fixos: ['Figo', 'Abacaxi', 'Pêssego'] },
      { id: 'xvegetariano', nome: 'X Vegetariano', preco: 33, desc: 'Pão, hambúrguer vegetariano, ' + BASE, adicionais: true }
    ]
  },
  {
    id: 'cachorro', titulo: 'Cachorro Quente', info: 'Prensado na chapa', itens: [
      { id: 'cachorrao', nome: 'Cachorrão', preco: 24, desc: 'Pão, 2 salsichas, ' + BASE, adicionais: true },
      { id: 'cachorraocal', nome: 'Cachorrão Calabresa', preco: 26, desc: 'Pão, 2 calabresas, ' + BASE, adicionais: true }
    ]
  },
  {
    id: 'torradas', titulo: 'Torradas', info: 'Prensado na chapa', itens: [
      { id: 'tsimples', nome: 'Torrada Simples', preco: 10, desc: 'Pão de forma (2 fatias), queijo, apresuntado, maionese', adicionais: true },
      { id: 'tovo', nome: 'Torrada Simples com Ovo', preco: 12, desc: 'Pão de forma (2 fatias), ovo, queijo, apresuntado, maionese', adicionais: true },
      { id: 'tespecial', nome: 'Torrada Especial', preco: 21, desc: 'Pão de forma (3 fatias), (frango / calabresa / hambúrguer), ovo, queijo, apresuntado, milho, ervilha, alface, tomate, maionese, ketchup e mostarda', adicionais: true,
        variantes: [{ nome: 'Frango', preco: 21 }, { nome: 'Calabresa', preco: 21 }, { nome: 'Hambúrguer', preco: 21 }] },
      { id: 'tfile', nome: 'Torrada do Chefe', preco: 24, desc: 'Pão de forma (3 fatias), (filé mignon / coração / contra filé), ovo, queijo, apresuntado, milho, ervilha, alface, tomate, maionese, ketchup e mostarda', adicionais: true,
        variantes: [{ nome: 'Filé mignon', preco: 24 }, { nome: 'Coração', preco: 24 }, { nome: 'Contra filé', preco: 24 }] },
      { id: 'tamericana', nome: 'Torrada Americana', preco: 20, desc: 'Pão de X, ovo, queijo, apresuntado, alface, tomate, maionese, ketchup e mostarda', adicionais: true }
    ]
  },
  {
    id: 'bebidas', titulo: 'Bebidas', itens: [
      { id: 'refrilata', nome: 'Refri lata 350ml', preco: 8, bebida: true,
        variantes: [{ nome: 'Coca-Cola', preco: 8 }, { nome: 'Coca-Cola Zero', preco: 8 }, { nome: 'Guaraná', preco: 8 }, { nome: 'Fanta Laranja', preco: 8 }, { nome: 'Fanta Uva', preco: 8 }, { nome: 'Sprite', preco: 8 }] },
      { id: 'refri600', nome: 'Refri 600ml', preco: 11, bebida: true,
        variantes: [{ nome: 'Coca-Cola', preco: 11 }, { nome: 'Coca-Cola Zero', preco: 11 }, { nome: 'Guaraná Antarctica', preco: 11 }, { nome: 'Guaraná Pureza', preco: 11 }] },
      { id: 'refri15', nome: 'Refri 1,5L', preco: 18, bebida: true,
        variantes: [{ nome: 'Coca-Cola', preco: 18 }, { nome: 'Coca-Cola Zero', preco: 18 }, { nome: 'Guaraná Antarctica', preco: 18 }] },
      { id: 'sucolata', nome: 'Suco Del Valle lata', preco: 8, bebida: true,
        variantes: [{ nome: 'Pêssego', preco: 8 }, { nome: 'Uva', preco: 8 }, { nome: 'Goiaba', preco: 8 }, { nome: 'Maracujá', preco: 8 }] },
      { id: 'suconatural', nome: 'Suco integral Citrovida 300ml', preco: 8, bebida: true,
        variantes: [{ nome: 'Laranja', preco: 8 }, { nome: 'Uva', preco: 8 }, { nome: 'Goiaba', preco: 8 }] },
      { id: 'agua', nome: 'Água mineral 500ml', preco: 5, bebida: true, escolha: 'Com ou sem gás?',
        variantes: [{ nome: 'Com gás', preco: 5 }, { nome: 'Sem gás', preco: 5 }] },
      { id: 'brahma', nome: 'Brahma 350ml', preco: 8 },
      { id: 'original', nome: 'Original 350ml', preco: 10 },
      { id: 'heineken', nome: 'Heineken 350ml', preco: 11 }
    ]
  }
];
