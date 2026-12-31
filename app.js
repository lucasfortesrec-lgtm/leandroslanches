/* Leandro's Lanches — lógica do pedido */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  // Modo balcão: o mesmo site aberto dentro do Painel (quem atende vê exatamente o que o cliente vê)
  const BALCAO = new URLSearchParams(location.search).has('balcao') && window.parent !== window;
  // Edição: o mesmo formulário, preenchido com um pedido já registrado (não mexe no rascunho do Fazer Pedido)
  const EDITAR = BALCAO && new URLSearchParams(location.search).has('editar');
  // Acrescentar: o cardápio para somar itens a uma comanda de mesa que está aberta (não mexe no rascunho do Fazer Pedido)
  const ACRESCENTAR = BALCAO && !EDITAR && new URLSearchParams(location.search).has('acrescentar');
  let original = null;
  const CHAVE = EDITAR ? 'leandros_edicao' : ACRESCENTAR ? 'leandros_acrescimo' : BALCAO ? 'leandros_balcao_v1' : 'leandros_pedido_v1';
  if (BALCAO) document.documentElement.classList.add('modo-balcao');
  const dinheiro = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
  const curto = (v) => (v % 1 ? v.toFixed(2).replace('.', ',') : String(v));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Índice dos itens por id
  const ITENS = {};
  CARDAPIO.forEach((s) => s.itens.forEach((it) => { ITENS[it.id] = it; }));

  // ---------- Estado (fica salvo no aparelho, para não perder ao voltar do WhatsApp) ----------
  const padrao = { carrinho: [], modo: BALCAO ? 'Retirada' : 'Entrega', pag: '', dividir: false, pags: [], linhas: [], form: {}, molhos: [], semMolhos: EDITAR ? [] : ['Ketchup', 'Mostarda'], molhosV: 2, maioAd: 0, numero: null, passo: 0 };
  let E;
  let salvoAntes = {};
  try { salvoAntes = JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; E = Object.assign({}, padrao, salvoAntes); } catch (e) { E = Object.assign({}, padrao); }
  E.carrinho = (E.carrinho || []).filter((l) => ITENS[l.id]);
  E.pag = ''; E.dividir = false; E.pags = []; E.linhas = []; // nenhuma forma vem marcada: o cliente escolhe
  // Pagamento como no caixa, no site e no painel: uma linha por forma com o seu valor
  const CAIXA = !ACRESCENTAR;
  // Maionese agora tem quantidade (versões anteriores guardavam só se estava marcada)
  // Ketchup, mostarda e 1 maionese caseira já vêm em cada lanche; o cliente só escolhe a maionese adicional (paga)
  delete E.maio; E.molhos = [];
  E.semMolhos = (Array.isArray(E.semMolhos) ? E.semMolhos : []).filter((m) => ['Ketchup', 'Mostarda'].includes(m)); // o que não vai
  // Ketchup e mostarda começam desmarcados: o cliente marca o que quer (pedido guardado de antes da mudança também)
  if (!EDITAR && salvoAntes.molhosV !== 2) { E.semMolhos = ['Ketchup', 'Mostarda']; E.molhosV = 2; }
  if (!EDITAR) document.documentElement.classList.add('molhos-escolher');
  E.maioAd = Math.max(0, parseInt(E.maioAd, 10) || 0);
  const salvar = () => { if (EDITAR || ACRESCENTAR) return; try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch (e) { /* sem armazenamento */ } };

  // ---------- Cálculos ----------
  const precoBase = (l) => { const it = ITENS[l.id]; return l.v >= 0 && it.variantes ? it.variantes[l.v].preco : it.preco; };
  // Item que já estava no pedido (l.reg): mantém o preço e os dados com que foi vendido
  const precoUnit = (l) => l.reg ? Number(l.reg.preco_unit) : precoBase(l) + l.ad.reduce((a, i) => a + ADICIONAIS[i].preco, 0);
  const nomeLinha = (l) => { if (l.reg) return l.reg.nome + (l.reg.variante ? ' (' + l.reg.variante + ')' : ''); const it = ITENS[l.id]; return it.nome + (l.v >= 0 && it.variantes ? ' (' + it.variantes[l.v].nome + ')' : ''); };
  const adTexto = (l) => l.reg ? (l.reg.adicionais || []).join(', ') : l.ad.map((i) => ADICIONAIS[i].nome).join(', ');
  const ingTexto = (l) => (l.ing || []).join(', ').toLowerCase();
  const semTexto = (l) => (l.sem || []).join(', ').toLowerCase();
  // Ingredientes da descrição; um grupo entre parênteses com "/" vira a variante escolhida
  function ingredientes(it, v) {
    if (!it.desc) return [];
    const lista = it.desc.split(/,\s*|\s+e\s+/).map((t) => t.trim()).filter(Boolean)
      .map((t) => (/^\(.*\/.*\)$/.test(t) ? (it.variantes && v >= 0 ? it.variantes[v].nome : '') : t))
      .filter(Boolean).map((t) => t.charAt(0).toUpperCase() + t.slice(1));
    // Opção escolhida que não está na descrição (ex.: X Galinha desfiado/bife): entra no item principal
    const base = principalBase(it);
    return base ? lista.map((t) => (t === base ? principalNome(it, v) : t)) : lista;
  }
  const temGrupo = (it) => /\(.*\/.*\)/.test(it.desc || '');
  const principalBase = (it) => (it.variantes && !it.bebida && !temGrupo(it) && it.fixos && it.fixos.length ? it.fixos[0] : null);
  const principalNome = (it, v) => principalBase(it) + (v >= 0 ? ' (' + it.variantes[v].nome.toLowerCase() + ')' : '');
  // Maionese caseira: 1 grátis por lanche; cada unidade a mais custa MAIO_EXTRA
  const MAIO_EXTRA = 3;
  const lanchesQtd = () => E.carrinho.reduce((a, l) => a + (ITENS[l.id].bebida || ITENS[l.id].doce ? 0 : l.q), 0);
  const maioExtraQtd = () => E.maioAd;
  const maioExtraValor = () => maioExtraQtd() * MAIO_EXTRA;
  const totalItens = () => E.carrinho.reduce((a, l) => a + precoUnit(l) * l.q, 0);
  // Desconto (só no painel, em pedido fechado na hora): o total já sai com ele descontado
  // Valor extra ao acrescentar itens numa comanda (vira um item "EXTRA" na comanda)
  const extraAcr = () => { if (!ACRESCENTAR) return 0; const el = document.getElementById('acrExtraValor'); const n = parseFloat(String(el ? el.value : '').replace(/\./g, '').replace(',', '.')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
  const subtotal = () => totalItens() + maioExtraValor() + extraAcr();
  // Mesa e mensalista: a conta fica aberta (só no painel); o pagamento e o desconto ficam para o fechamento
  function contaPendura() { return E.modo === 'Mesa' || E.modo === 'Mensalista'; }
  function temDesconto() { return BALCAO && !ACRESCENTAR && !(contaPendura() && !(EDITAR && original && !original.aberto)); }
  function descontoDigitado() { const n = parseFloat(String(E.form.desconto || '').replace(/\./g, '').replace(',', '.')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }
  function desconto() { const d = temDesconto() ? descontoDigitado() : 0; return d <= subtotal() ? d : 0; } // maior que o pedido: não vale até corrigir
  const total = () => Math.round((subtotal() - desconto()) * 100) / 100;
  const qtdTotal = () => E.carrinho.reduce((a, l) => a + l.q, 0);

  // ---------- Cardápio ----------
  function alternarFotos(cam) {
    const caixa = document.getElementById(cam.getAttribute('aria-controls'));
    const abrir = cam.getAttribute('aria-expanded') !== 'true';
    if (abrir) {
      // As imagens só carregam na primeira vez que a câmera é tocada; se uma falhar, some sem afetar o pedido
      caixa.querySelectorAll('img[data-src]').forEach((img) => {
        img.addEventListener('error', () => { img.remove(); if (!caixa.querySelector('img')) fecharFotos(cam, caixa); }, { once: true });
        img.src = img.dataset.src; img.removeAttribute('data-src');
      });
    }
    cam.setAttribute('aria-expanded', String(abrir));
    cam.setAttribute('aria-label', (abrir ? 'Fechar foto de ' : 'Ver foto de ') + ITENS[cam.dataset.cam].nome);
    caixa.classList.toggle('aberto', abrir);
  }
  function fecharFotos(cam, caixa) { cam.setAttribute('aria-expanded', 'false'); caixa.classList.remove('aberto'); }
  function montarCardapio() {
    $('#cats').innerHTML = CARDAPIO.map((s) => `<a href="#sec-${s.id}" data-sec="${s.id}">${esc(s.titulo)}</a>`).join('');
    $('#cardapio').innerHTML = CARDAPIO.map((s) => `
      <section class="secao" id="sec-${s.id}" aria-labelledby="t-${s.id}">
        <h2 id="t-${s.id}">${esc(s.titulo)}</h2>
        ${s.info ? `<p class="secao__info">${esc(s.info)}</p>` : ''}
        ${s.itens.map((it) => {
          const varia = it.variantes && it.variantes.some((v) => v.preco !== it.variantes[0].preco);
          const p = it.variantes ? Math.min(...it.variantes.map((v) => v.preco)) : it.preco;
          const fotos = it.fotos && it.fotos.length;
          const botao = `
          <button type="button" class="item" data-id="${it.id}" aria-label="${esc(it.nome)}, ${varia ? 'a partir de ' : ''}${dinheiro(p)}. Toque para adicionar">
            <span class="item__corpo">
              <span class="item__linha">
                <span class="item__nome">${esc(it.nome)}</span>
                <span class="item__pontos" aria-hidden="true"></span>
                <span class="item__rs">${varia ? 'a partir de ' : ''}R$</span><span class="item__preco">${curto(p)}</span>
              </span>
              ${it.desc ? `<span class="item__desc" style="display:block">${esc(it.desc)}</span>` : ''}
            </span>
            <span class="item__add${fotos ? ' item__add--vaga' : ''}" aria-hidden="true">+${fotos ? '' : `<span class="item__badge" data-badge="${it.id}" hidden></span>`}</span>
          </button>`;
          if (!fotos) return botao;
          // Produto com fotos: a câmera (no lugar do "+") abre as fotos abaixo do card, sem mexer no pedido
          const larg = it.fotos.reduce((a, f) => a + f.w, 0) / it.fotos.length;
          return `
          <div class="item-foto">
            <div class="item-foto__linha">${botao}
              <button type="button" class="item__add item__cam" data-cam="${it.id}" aria-expanded="false" aria-controls="fotos-${it.id}" aria-label="Ver foto de ${esc(it.nome)}">
                <svg class="item__cam-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-1.9c.2-.3.5-.4.8-.4h3.6c.3 0 .6.1.8.4L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12.5" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>
                <span class="item__badge" data-badge="${it.id}" hidden></span>
              </button>
            </div>
            <div class="item__fotos" id="fotos-${it.id}" data-fotos="${it.id}">
              <div class="item__fotos-dentro"><div class="item__fotos-fila" style="--gw:${Math.round(larg)}">
                ${it.fotos.map((f) => `<img data-src="${esc(f.src)}" alt="${esc(f.alt)}" width="${f.w}" height="${f.h}" style="--h:${f.h}" decoding="async">`).join('')}
              </div></div>
            </div>
          </div>`;
        }).join('')}
      </section>`).join('');

    $('#cardapio').addEventListener('click', (e) => {
      // Câmera ou a própria foto: abre/fecha as fotos (nunca mexe no pedido)
      const cam = e.target.closest('[data-cam]') || (e.target.closest('.item__fotos') && e.target.closest('.item-foto').querySelector('[data-cam]'));
      if (cam) return alternarFotos(cam);
      const b = e.target.closest('.item');
      if (!b) return;
      const it = ITENS[b.dataset.id];
      if (!it.adicionais && !it.variantes) return addDireto(it);
      abrirModal(b.dataset.id);
    });

    // Ao abrir, o site começa no topo e o menu começa pela primeira categoria
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const voltarAoInicio = () => { window.scrollTo(0, 0); $('#cats').scrollLeft = 0; };
    if (location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
      if (document.readyState === 'complete') requestAnimationFrame(voltarAoInicio); else window.addEventListener('load', () => requestAnimationFrame(voltarAoInicio), { once: true });
    }
    window.scrollTo(0, 0);

    // Seta "deslize para ver mais": aparece quando as categorias não cabem na tela
    const nav = $('#cats'), dica = $('#catsDica');
    nav.scrollLeft = 0;
    // No fim do carrossel a seta vira para a esquerda, indicando que dá para voltar
    const checaDica = () => {
      const rola = nav.scrollWidth > nav.clientWidth + 8;
      dica.hidden = !rola;
      if (!rola) return;
      const fim = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 8;
      dica.classList.toggle('cats__dica--volta', fim);
      dica.querySelector('span').textContent = fim ? 'deslize para voltar' : 'deslize para ver mais';
    };
    nav.addEventListener('scroll', checaDica, { passive: true });
    window.addEventListener('resize', checaDica);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(checaDica);
    checaDica();

    // Botões do menu: rolam até a seção sem gravar "#" no endereço
    nav.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-sec]');
      if (!a) return;
      e.preventDefault();
      document.getElementById('sec-' + a.dataset.sec).scrollIntoView({ behavior: 'smooth' });
    });

    // Destaca a categoria visível
    const links = [...document.querySelectorAll('#cats a')];
    // A seção atual é a última cujo começo já chegou perto do menu (funciona também com seções curtas)
    const secoes = [...document.querySelectorAll('.secao')];
    let atual = null, espera = false;
    const destacar = () => {
      espera = false;
      if (atual === null && window.scrollY < 50) return;
      const linha = nav.getBoundingClientRect().bottom + 90;
      const s = secoes.filter((x) => x.getBoundingClientRect().top <= linha).pop() || secoes[0];
      const id = s.id.slice(4);
      if (id === atual) return;
      atual = id;
      links.forEach((a) => a.classList.toggle('ativo', a.dataset.sec === id));
      const at = links.find((a) => a.dataset.sec === id);
      // Move só o menu na horizontal (nunca a página)
      if (at) nav.scrollTo({ left: at.offsetLeft - (nav.clientWidth - at.offsetWidth) / 2, behavior: 'smooth' });
    };
    window.addEventListener('scroll', () => { if (!espera) { espera = true; requestAnimationFrame(destacar); } }, { passive: true });
  }

  // Bebidas: entram direto no pedido, sem opcionais nem observação
  function addDireto(it) {
    const l = E.carrinho.find((x) => !x.reg && x.id === it.id && x.v === -1 && !x.ad.length && !x.obs);
    if (l) l.q++; else E.carrinho.push({ id: it.id, v: -1, ad: [], obs: '', q: 1 });
    mudou();
    aviso(it.nome + ' adicionado ✓');
  }

  // ---------- Modal do produto ----------
  let M = null;
  function abrirModal(id) {
    const it = ITENS[id];
    M = { id, v: it.variantes ? 0 : -1, ad: [], q: 1, c: !!it.adicionais, sem: [] }; // sem: ingredientes que o cliente tirou
    $('#mNome').textContent = it.nome;
    $('#mDesc').textContent = it.desc || '';
    $('#mDesc').hidden = !it.desc;
    $('#mObs').value = '';
    $('.modal__obs').hidden = !!(it.bebida || it.doce); // bebidas e doces não têm observações
    $('#mVariantes').innerHTML = it.variantes ? `
      <h3>${it.escolha || (it.bebida ? 'Escolha o sabor' : 'Escolha uma opção')} <small>Obrigatório</small></h3>
      <div class="opcoes" role="radiogroup">
        ${it.variantes.map((v, i) => `<button type="button" class="opcao opcao--radio" role="radio" data-v="${i}"><span class="opcao__marca"></span><span class="opcao__nome">${esc(v.nome)}</span><span>${dinheiro(v.preco)}</span></button>`).join('')}
      </div>` : '';
    $('#mAdicionais').innerHTML = it.adicionais ? `
      <button type="button" class="completo" role="checkbox" data-completo>
        <span class="completo__marca"></span>
        <span class="completo__txt"><strong></strong><small></small><em class="completo__dica"></em></span>
      </button>
      <div class="ingredientes" id="mIngredientes"><div class="ingredientes__in"></div></div>
      <h3>Adicionais <small>Opcional</small></h3>
      <div class="opcoes">
        ${ADICIONAIS.map((a, i) => `<button type="button" class="opcao opcao--check" role="checkbox" data-ad="${i}"><span class="opcao__marca"></span><span class="opcao__nome">${esc(a.nome)}</span><span>+ ${dinheiro(a.preco)}</span></button>`).join('')}
      </div>` : '';
    atualizarModal();
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('.modal__x').focus(), 50);
  }
  function fecharModal() {
    $('#modal').hidden = true;
    document.body.style.overflow = '';
    M = null;
  }
  function atualizarModal() {
    document.querySelectorAll('#mVariantes .opcao').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.v === M.v)));
    document.querySelectorAll('#mAdicionais .opcao').forEach((b) => b.setAttribute('aria-checked', String(M.ad.includes(+b.dataset.ad))));
    const comp = $('#mAdicionais [data-completo]');
    if (comp) {
      comp.setAttribute('aria-checked', String(M.c));
      comp.querySelector('strong').textContent = M.c ? 'COMPLETO' : 'PERSONALIZADO';
      comp.querySelector('small').textContent = M.c
        ? 'Vem com todos os ingredientes da descrição. Não é necessário marcar item por item.'
        : 'Todos os ingredientes já vêm marcados. Toque no que não quiser para tirar.';
      comp.querySelector('.completo__dica').textContent = M.c
        ? '👆 Quer o lanche sem algum ingrediente? Toque aqui e escolha só os que deseja.'
        : '👆 Toque aqui para voltar ao lanche completo.';
    }
    const caixa = $('#mIngredientes');
    if (caixa) {
      const lista = ingredientes(ITENS[M.id], M.v);
      // Itens principais não saem: os fixos do cardápio e a opção escolhida (ex.: o frango da Torrada Especial)
      // A opção de "Escolha uma opção" é sempre o item principal e não pode ser tirada
      const itM = ITENS[M.id], variante = itM.variantes && M.v >= 0 && temGrupo(itM) ? itM.variantes[M.v].nome : null;
      // No painel (Fazer Pedido) o lanche é 100% personalizável: nenhum item é obrigatório
      const fixos = BALCAO ? [] : (itM.fixos || []).map((n) => (n === principalBase(itM) ? principalNome(itM, M.v) : n))
        .concat(variante ? [variante.charAt(0).toUpperCase() + variante.slice(1)] : []);
      M.sem = M.sem.filter((n) => lista.includes(n) && !fixos.includes(n));
      caixa.firstElementChild.innerHTML = `
        <h3>Tire o que não quiser <small${M.sem.length ? ' class="tirados"' : ''}>${M.sem.length ? M.sem.length + (M.sem.length === 1 ? ' retirado' : ' retirados') : 'Tudo incluído'}</small></h3>
        ${lista.length ? `<div class="opcoes opcoes--duas">${lista.map((n) => fixos.includes(n)
          ? `<div class="opcao opcao--check opcao--fixo" role="checkbox" aria-checked="true" aria-disabled="true"><span class="opcao__marca"></span><span class="opcao__nome">${esc(n)}<small>item principal</small></span></div>`
          : `<button type="button" class="opcao opcao--check" role="checkbox" aria-checked="${!M.sem.includes(n)}" aria-label="${esc(n)}${M.sem.includes(n) ? ' (tirado)' : ''}" data-ing="${esc(n)}"><span class="opcao__marca"></span><span class="opcao__nome">${esc(n)}</span></button>`).join('')}</div>`
          : '<p class="ingredientes__nota">Escreva nas observações como quer o lanche.</p>'}`;
      caixa.classList.toggle('aberto', !M.c);
      caixa.setAttribute('aria-hidden', String(M.c));
    }
    $('#mQtd').textContent = M.q;
    const l = { id: M.id, v: M.v, ad: M.ad };
    $('#mAdd').textContent = 'Adicionar · ' + dinheiro(precoUnit(l) * M.q);
  }
  $('#modal').addEventListener('click', (e) => {
    if (e.target.closest('[data-fechar]')) return fecharModal();
    if (e.target.closest('[data-completo]')) { M.c = !M.c; return atualizarModal(); }
    const v = e.target.closest('[data-v]');
    if (v) { M.v = +v.dataset.v; return atualizarModal(); }
    const g = e.target.closest('[data-ing]');
    if (g) {
      const n = g.dataset.ing;
      M.sem = M.sem.includes(n) ? M.sem.filter((x) => x !== n) : M.sem.concat(n);
      return atualizarModal();
    }
    const a = e.target.closest('[data-ad]');
    if (a) {
      const i = +a.dataset.ad;
      M.ad = M.ad.includes(i) ? M.ad.filter((x) => x !== i) : M.ad.concat(i).sort((x, y) => x - y);
      atualizarModal();
    }
  });
  $('#mMais').addEventListener('click', () => { M.q++; atualizarModal(); });
  $('#mMenos').addEventListener('click', () => { M.q = Math.max(1, M.q - 1); atualizarModal(); });
  $('#mAdd').addEventListener('click', () => {
    const obs = $('#mObs').value.trim();
    const it = ITENS[M.id];
    const lista = it.adicionais && !M.c ? ingredientes(it, M.v) : [];
    const sem = lista.filter((n) => M.sem.includes(n));
    let ing = lista.filter((n) => !M.sem.includes(n));
    if (lista.length && !ing.length) {
      $('#mIngredientes').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return aviso('Deixe pelo menos um ingrediente no lanche');
    }
    // Personalizado sem tirar nada é o lanche completo
    const c = M.c || (!!it.adicionais && !sem.length);
    if (c) ing = [];
    const igual = E.carrinho.find((l) => !l.reg && l.id === M.id && l.v === M.v && l.obs === obs && !!l.c === c && l.ad.join() === M.ad.join() && (l.ing || []).join() === ing.join());
    if (igual) igual.q += M.q; else E.carrinho.push({ id: M.id, v: M.v, ad: M.ad.slice(), obs, q: M.q, c, ing, sem: c ? [] : sem });
    const nome = ITENS[M.id].nome;
    mudou();
    fecharModal();
    aviso(nome + ' adicionado ✓');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && M) fecharModal(); });

  // ---------- Carrinho ----------
  function linhaHTML(l, i) {
    return `<div class="linha">
      <div class="linha__info">
        <div class="linha__nome">${l.q} · ${esc(nomeLinha(l))}</div>
        ${l.c ? '<div class="linha__extra"><b>COMPLETO</b></div>' : ''}
        ${l.ing && l.ing.length ? `<div class="linha__extra"><b>PERSONALIZADO</b> — ${l.sem && l.sem.length ? 'sem: <s>' + esc(semTexto(l)) + '</s>' : 'só com: ' + esc(ingTexto(l))}</div>` : ''}
        ${adTexto(l) ? `<div class="linha__extra">+ ${esc(adTexto(l))}</div>` : ''}
        ${l.obs ? `<div class="linha__extra">Obs.: ${esc(l.obs)}</div>` : ''}
        <div class="linha__ctrl">
          <button type="button" data-menos="${i}" aria-label="Diminuir">−</button><span>${l.q}</span>
          <button type="button" class="mais" data-mais="${i}" aria-label="Aumentar">+</button>
          <button type="button" class="remover" data-remover="${i}">remover</button>
        </div>
      </div>
      <div class="linha__valor">${dinheiro(precoUnit(l) * l.q)}</div>
    </div>`;
  }
  function renderCarrinho() {
    const vazio = '<p class="carrinho__vazio">Seu pedido está vazio. Escolha um lanche no cardápio. 🍔</p>';
    $('#carrinho').innerHTML = E.carrinho.length ? E.carrinho.map((l, i) => linhaHTML(l, i)).join('') : vazio;
    renderMolhos();
    const t = dinheiro(total());
    $('#carrinhoTotal').textContent = t;
    $('#barraTotal').textContent = t;
    $('#barraQtd').textContent = qtdTotal();
    document.querySelectorAll('[data-badge]').forEach((b) => {
      const n = E.carrinho.filter((l) => l.id === b.dataset.badge).reduce((a, l) => a + l.q, 0);
      b.hidden = !n; b.textContent = n;
    });
  }
  $('#carrinho').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mais) E.carrinho[+b.dataset.mais].q++;
    else if (b.dataset.menos) { const l = E.carrinho[+b.dataset.menos]; if (l.q > 1) l.q--; else E.carrinho.splice(+b.dataset.menos, 1); }
    else if (b.dataset.remover) E.carrinho.splice(+b.dataset.remover, 1);
    else return;
    mudou();
  });

  // ---------- Recebimento, dados e pagamento ----------
  // Valor em dinheiro digitado como numa maquininha: os números entram pela direita (5 → 0,05 · 500 → 5,00 · 123456 → 1.234,56)
  function mascaraDinheiro(v) {
    const d = String(v || '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
    if (!d) return '';
    const t = d.padStart(3, '0');
    return t.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + t.slice(-2);
  }  // Campos de valor como numa maquininha: o cursor fica sempre no fim; Backspace/Delete apagam o último número,
  // esteja o cursor onde estiver (com tudo selecionado, apaga tudo)
  function maquininha(sel) {
    const fim = (i) => { const n = i.value.length; if (!(i.selectionStart === 0 && i.selectionEnd === n && n)) i.setSelectionRange(n, n); };
    document.addEventListener('keydown', (e) => {
      const i = e.target;
      if (!i.matches || !i.matches(sel)) return;
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        const tudo = i.selectionStart === 0 && i.selectionEnd === i.value.length;
        i.value = tudo ? '' : mascaraDinheiro(i.value.replace(/\D/g, '').slice(0, -1));
        i.dispatchEvent(new Event('input', { bubbles: true }));
        fim(i);
      } else if (/^\d$/.test(e.key)) fim(i);
    }, true);
    ['focusin', 'mouseup'].forEach((ev) => document.addEventListener(ev, (e) => {
      const i = e.target;
      if (i.matches && i.matches(sel)) setTimeout(() => { if (document.activeElement === i) fim(i); }, 0);
    }, true));
  }
  maquininha('#troco, #desconto, [data-valor], [data-cx-linha], [data-cx-receb], #acrExtraValor');

  const CAMPOS = ['nome', 'tel', 'mesa', 'cep', 'rua', 'numero', 'bairro', 'comp', 'ref', 'troco', 'desconto'];
  CAMPOS.forEach((c) => {
    const el = $('#' + c);
    el.value = E.form[c] || '';
    el.addEventListener('input', () => {
      if (c === 'tel') el.value = mascaraTel(el.value);
      if (c === 'troco' || c === 'desconto') el.value = mascaraDinheiro(el.value);
      if (c === 'cep') { const d = el.value.replace(/\D/g, '').slice(0, 8); el.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
      E.form[c] = el.value; el.classList.remove('erro');
      mudou(true);
      if (c === 'troco') renderTroco();
      if (c === 'desconto') { renderCarrinho(); renderDesconto(); if (CAIXA) renderCaixa(); else renderTroco(); }
      if (c === 'cep') buscarCep();
    });
  });
  // CEP: busca rua, bairro e cidade no ViaCEP (gratuito, sem chave) e preenche o endereço
  let cepFeito = '';
  async function buscarCep() {
    const d = ($('#cep').value || '').replace(/\D/g, ''), res = $('#cepRes');
    if (d.length < 8) { res.hidden = true; cepFeito = ''; return; }
    if (d === cepFeito) return;
    cepFeito = d;
    res.hidden = false; res.className = 'cep__res'; res.textContent = 'Buscando endereço…';
    try {
      const r = await fetch('https://viacep.com.br/ws/' + d + '/json/');
      const j = await r.json();
      if (cepFeito !== d) return;
      if (!r.ok || j.erro) throw new Error('nao');
      const por = (id, v) => { if (v) { $('#' + id).value = v; E.form[id] = v; $('#' + id).classList.remove('erro'); } };
      por('rua', j.logradouro); por('bairro', j.bairro);
      E.form.cidade = [j.localidade, j.uf].filter(Boolean).join('/');
      mudou(true);
      res.className = 'cep__res cep__res--ok';
      res.textContent = '✓ ' + [j.logradouro, j.bairro, E.form.cidade].filter(Boolean).join(' · ') + (j.logradouro ? '' : ' — complete a rua abaixo');
      $(j.logradouro ? '#numero' : '#rua').focus();
    } catch (e) {
      if (cepFeito !== d) return;
      res.className = 'cep__res cep__res--erro';
      res.textContent = 'Não encontramos esse CEP. Confira os números ou preencha o endereço abaixo.';
    }
  }
  // Complemento: obrigatório na entrega, a menos que o cliente marque "Não tenho complemento"
  const semComp = $('#semComp');
  function renderSemComp() {
    semComp.checked = !!E.form.semComp;
    $('#comp').disabled = !!E.form.semComp;
    if (E.form.semComp) $('#comp').classList.remove('erro');
  }
  semComp.addEventListener('change', () => {
    E.form.semComp = semComp.checked;
    if (semComp.checked) { E.form.comp = ''; $('#comp').value = ''; }
    renderSemComp(); mudou(true);
  });
  renderSemComp();
  // Maionese caseira adicional: cada unidade a mais custa MAIO_EXTRA (a do lanche, o ketchup e a mostarda já vêm inclusos)
  function renderMolhos() {
    const extra = maioExtraQtd(), lanches = lanchesQtd();
    $('#maioQtd').textContent = extra;
    $('#maioMenos').disabled = !extra;
    $('#maioBox').classList.toggle('molho--on', extra > 0);
    const ex = $('#maioExtra');
    ex.hidden = !extra;
    if (extra) ex.textContent = `+ ${dinheiro(maioExtraValor())} de maionese adicional (${extra} × ${dinheiro(MAIO_EXTRA)})`;
    document.querySelectorAll('#molhosTirar input').forEach((i) => {
      i.checked = !E.semMolhos.includes(i.value);
      i.closest('.molho').querySelector('[data-estado]').textContent = i.checked ? (EDITAR ? 'incluso' : 'vai junto') : (EDITAR ? 'sem ' + i.value.toLowerCase() : 'toque para incluir');
    });
    $('#molhosInclusos').textContent = !EDITAR ? (lanches > 1 ? `1 maionese caseira já vem em cada um dos ${lanches} lanches. Ketchup e mostarda só vão se marcar.` : '1 maionese caseira já vem em cada lanche. Ketchup e mostarda só vão se marcar.') : lanches > 1 ? `Ketchup, mostarda e 1 maionese caseira já vêm em cada um dos ${lanches} lanches.` : 'Ketchup, mostarda e 1 maionese caseira já vêm em cada lanche.';
  }
  document.querySelectorAll('#molhosTirar input').forEach((i) => i.addEventListener('change', () => {
    E.semMolhos = [...document.querySelectorAll('#molhosTirar input')].filter((x) => !x.checked).map((x) => x.value);
    renderMolhos(); salvar();
  }));
  $('#maioMais').addEventListener('click', () => { if (E.maioAd < 20) { E.maioAd++; mudou(); } });
  $('#maioMenos').addEventListener('click', () => { if (E.maioAd > 0) { E.maioAd--; mudou(); } });
  renderMolhos();
  const maioTotal = () => lanchesQtd() + maioExtraQtd(); // 1 por lanche + as adicionais
  const molhosQuer = () => ['Ketchup', 'Mostarda'].filter((m) => !E.semMolhos.includes(m));
  const molhosTexto = () => (lanchesQtd() ? [`Maionese caseira (${maioTotal()})`, ...molhosQuer(), ...E.semMolhos.map((m) => 'SEM ' + m.toUpperCase())].join(', ') : maioExtraQtd() ? `Maionese caseira (${maioExtraQtd()})` : '');
  function mascaraTel(v) {
    // Sempre DDD do estado: tira o código do país (+55) e o zero de operadora quando vierem juntos (ex.: preenchimento automático)
    let d = String(v || '').replace(/\D/g, '');
    if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
    d = d.replace(/^0+/, '').slice(0, 11);
    if (d.length <= 2) return d ? '(' + d : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  document.querySelectorAll('.aba').forEach((b) => b.addEventListener('click', () => { E.modo = b.dataset.modo; mudou(); }));
  const ORDEM_PAG = ['Pix', 'Dinheiro', 'Débito', 'Crédito'];
  document.querySelectorAll('.pag').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.pag;
    if (!E.dividir) E.pag = f;
    else if (E.pags.includes(f)) E.pags = E.pags.filter((x) => x !== f);
    else E.pags = ORDEM_PAG.filter((x) => x === f || E.pags.includes(x));
    mudou();
  }));
  $('#dividir').addEventListener('change', (e) => {
    E.dividir = e.target.checked;
    if (E.dividir) E.pags = []; // ao dividir, desmarca tudo: o cliente escolhe as formas
    else E.pag = E.pags[0] || '';
    mudou();
  });
  document.querySelectorAll('[data-valor]').forEach((el) => {
    el.addEventListener('input', () => {
      el.value = mascaraDinheiro(el.value);
      E.form['v_' + el.dataset.valor] = el.value; el.classList.remove('erro');
      salvar(); renderTroco(); $('#falta').hidden = true;
    });
    el.addEventListener('blur', () => { el.value = mascaraDinheiro(el.value, true); E.form['v_' + el.dataset.valor] = el.value; salvar(); renderTroco(); });
  });
  $('#troco').addEventListener('blur', () => { const el = $('#troco'); el.value = mascaraDinheiro(el.value, true); E.form.troco = el.value; salvar(); renderTroco(); });
  $('#desconto').addEventListener('blur', () => { const el = $('#desconto'); el.value = mascaraDinheiro(el.value, true); E.form.desconto = el.value; salvar(); });
  function renderDesconto() {
    const box = $('#descontoBox'), info = $('#descontoInfo');
    box.hidden = !temDesconto();
    const d = descontoDigitado(), passou = !box.hidden && d > subtotal() && E.carrinho.length;
    info.hidden = box.hidden || !d;
    info.classList.toggle('erro', !!passou);
    info.textContent = passou ? `O desconto passa do valor do pedido (${dinheiro(subtotal())}). Corrija para valer.` : `${dinheiro(subtotal())} − ${dinheiro(desconto())} de desconto = ${dinheiro(total())}`;
  }

  // Atendimento na mesa (só no painel): a conta fica aberta e o pagamento é escolhido ao fechar
  const contaAberta = () => BALCAO && contaPendura() && !(EDITAR && original && !original.aberto);
  function renderOpcoes() {
    if (!BALCAO && contaPendura()) E.modo = 'Entrega'; // mesa e mensalista só existem no painel
    const entrega = E.modo === 'Entrega';
    document.querySelectorAll('.aba').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.modo === E.modo)));
    $('#mesaBox').hidden = E.modo !== 'Mesa';
    const fs = formas();
    $('#dividir').checked = !!E.dividir;
    $('.pagamentos').classList.toggle('pagamentos--dividir', !!E.dividir);
    $('.pagamentos').setAttribute('role', E.dividir ? 'group' : 'radiogroup');
    document.querySelectorAll('.pag').forEach((b) => { b.setAttribute('role', E.dividir ? 'checkbox' : 'radio'); b.setAttribute('aria-checked', String((E.dividir ? E.pags : fs).includes(b.dataset.pag))); });
    const aberta = contaAberta();
    const comEnd = (entrega || BALCAO) && !aberta; // no painel o endereço aparece também na retirada
    $('#blocoEndereco').hidden = !comEnd;
    $('#tituloEndereco').textContent = '4. ' + (entrega ? 'Endereço de entrega' : 'Endereço do cliente') + (BALCAO ? ' (opcional)' : '');
    $('#tituloPagamento').textContent = (comEnd ? '5' : '4') + (aberta ? '. Conta' : '. Forma de pagamento');
    $('.dividir').hidden = $('.pagamentos').hidden = aberta || CAIXA;
    if (CAIXA) { $('#divisao').hidden = true; $('#caixaPag').hidden = aberta; if (!aberta) renderCaixa(); }
    $('#contaAberta').hidden = !aberta;
    $('#contaAberta').innerHTML = E.modo === 'Mensalista'
      ? '<strong>Conta de mensalista</strong><span>Fica aberta até o cliente pagar, mesmo por vários dias. Se ele já tiver uma conta aberta, este pedido entra nela.</span>'
      : '<strong>A conta fica aberta</strong><span>O cliente paga no final. Até lá, dá para acrescentar itens quando quiser.</span>';
    renderDesconto();
    document.querySelectorAll('[data-pag="Débito"] small, [data-pag="Crédito"] small').forEach((s) => { s.textContent = entrega ? 'Na entrega, na maquininha' : E.modo === 'Mesa' ? 'Na mesa, na maquininha' : 'Na retirada, na maquininha'; });
    renderTroco();
  }

  // ---------- Pagamento: uma forma ou dividido; dinheiro com troco ----------
  const numero = (t) => {
    const v = (t || '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const n = parseFloat(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  // Formas escolhidas, na ordem da tela
  const formas = () => (CAIXA ? E.linhas.map((l) => l.forma) : E.dividir ? ORDEM_PAG.filter((f) => E.pags.includes(f)) : (E.pag ? [E.pag] : []));
  const dividido = () => formas().length > 1;
  // Valor de cada forma: o cliente digita quanto vai em cada uma
  function partes() {
    if (CAIXA) return E.linhas.map((l) => ({ forma: l.forma, valor: numero(l.valor) }));
    const fs = formas(), t = r2(total());
    if (!fs.length) return [];
    if (fs.length === 1) return [{ forma: fs[0], valor: t }];
    return fs.map((f) => ({ forma: f, valor: numero(E.form['v_' + f]) })); // cada forma com o valor que o cliente digitou
  }
  const parteDe = (f) => (partes().find((p) => p.forma === f) || { valor: 0 }).valor;
  const temDinheiro = () => formas().includes('Dinheiro');
  // Dividido com valor digitado em dinheiro: o cliente entrega exatamente esse valor (um campo só, sem troco)
  const dinSoValor = () => dividido();
  const somaPartes = () => r2(partes().reduce((a, p) => a + p.valor, 0));
  const valorPago = () => (CAIXA ? (numero(E.form.troco) || parteDe('Dinheiro')) : dinSoValor() ? parteDe('Dinheiro') : numero(E.form.troco));
  const troco = () => r2(valorPago() - parteDe('Dinheiro'));
  const nomeForma = (f) => (f === 'Pix' ? 'Pix' : f === 'Dinheiro' ? 'dinheiro' : 'cartão de ' + f.toLowerCase());
  // ---------- Caixa do painel: toca na forma e ela entra com o que falta pagar ----------
  const valorTxt = (v) => mascaraDinheiro(String(Math.round(Math.max(0, v) * 100)));
  const faltaCaixa = () => r2(total() - somaPartes());
  const nomeCx = (f) => (f === 'Pix' || f === 'Dinheiro' ? f : f.toLowerCase());
  function statusCaixa() {
    const st = $('#cxStatus'); if (!st) return;
    const f = faltaCaixa();
    st.className = 'cx-status' + (!E.linhas.length ? '' : f === 0 ? ' cx-status--ok' : f > 0 ? ' cx-status--falta' : ' cx-status--erro');
    st.textContent = !E.linhas.length ? '' : f === 0 ? '✓ Pagamento completo: ' + partes().map((p) => p.forma + ' ' + dinheiro(p.valor)).join(' + ')
      : f > 0 ? `Falta ${dinheiro(f)}. Toque em outra forma para pagar o resto.` : `Passou ${dinheiro(-f)} do total. Diminua um dos valores.`;
    const t = $('#cxTroco');
    if (t) { const rec = numero(E.form.troco), d = r2(rec - parteDe('Dinheiro')); t.innerHTML = `<span>Troco</span><b>${!rec || d === 0 ? 'Sem troco' : d > 0 ? dinheiro(d) : 'Faltam ' + dinheiro(-d)}</b>`;
      t.classList.remove('troco--falta', 'troco--mais', 'troco--exato'); t.classList.add(rec && d < 0 ? 'troco--falta' : rec && d > 0 ? 'troco--mais' : 'troco--exato'); } // falta: vermelho · troco: amarelo · valor certo: verde
  }
  // Celular: depois que o teclado abre, rola a tela para o campo da forma escolhida ficar visível (perto do topo, acima do teclado)
  function verCampo(el) {
    const alvo = el.closest('.cx-linha, .conta__linha') || el; // a linha toda (nome da forma + valor), um pouco abaixo do topo, acima do teclado
    const ir = () => { try { alvo.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { alvo.scrollIntoView(true); } };
    setTimeout(ir, 60); setTimeout(ir, 380);
  }
  function renderCaixa(foco) {
    const cx = $('#caixaPag'); if (!cx) return;
    if (E.linhas.length === 1 && document.activeElement !== cx.querySelector('[data-cx-linha]')) E.linhas[0].valor = valorTxt(total()); // uma forma só: paga tudo
    const entrega = E.modo === 'Entrega', quando = entrega ? 'na entrega' : E.modo === 'Mesa' ? 'na mesa' : 'na retirada';
    const nota = (f) => (f === 'Pix' ? (BALCAO ? '' : 'Mais rápido e sem maquininha') : f === 'Dinheiro' ? '' : 'Na maquininha, ' + quando);
    cx.innerHTML = `<p class="cx-pergunta">${BALCAO ? 'Como o cliente vai pagar?' : 'Como você vai pagar?'}<small>${BALCAO ? 'Toque numa forma. Se ele for pagar parte em outra, toque em outra forma também.' : 'Toque numa forma. Para pagar uma parte em outra forma, toque nela também.'}</small></p>
      <div class="cx-formas">${ORDEM_PAG.map((f) => `<button type="button" class="cx-forma" data-cx-forma="${f}" aria-pressed="${E.linhas.some((l) => l.forma === f)}">${f}</button>`).join('')}</div>
      <div class="cx-linhas">${E.linhas.map((l, i) => `<div class="cx-linha"><div class="cx-topo"><span class="cx-nome">${l.forma === 'Débito' || l.forma === 'Crédito' ? 'Cartão de ' + l.forma.toLowerCase() : l.forma}${nota(l.forma) ? `<small>${nota(l.forma)}</small>` : ''}</span>
          <label class="cx-valor"><span class="sr">Valor no ${nomeCx(l.forma)}</span><em>R$</em><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-cx-linha="${i}" value="${l.valor || ''}"></label>
          <button type="button" class="cx-x" data-cx-tirar="${i}" aria-label="Tirar ${l.forma}">✕</button></div>
          ${l.forma === 'Dinheiro' ? `<div class="cx-din"><label class="campo">${BALCAO ? 'Cliente entrega' : 'Vai pagar com quanto?'}<input inputmode="numeric" autocomplete="off" placeholder="${BALCAO ? 'Valor certo' : 'Ex.: 100,00'}" data-cx-receb value="${E.form.troco || ''}"></label><p class="cx-troco" id="cxTroco"></p></div>` : ''}</div>`).join('')}</div>
      <p class="cx-status" id="cxStatus" aria-live="polite"></p>`;
    statusCaixa();
    if (foco != null) { const i = cx.querySelector(`[data-cx-linha="${foco}"]`); if (i) { i.focus(); i.select(); verCampo(i); } }
  }
  if (CAIXA) {
    const cx = $('#caixaPag');
    cx.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cx-forma], [data-cx-tirar]'); if (!b) return;
      $('#falta').hidden = true;
      if (b.dataset.cxTirar != null) {
        E.linhas.splice(Number(b.dataset.cxTirar), 1);
        // Tirou uma forma: o total é dividido por igual entre as que ficaram (centavos que sobram vão para as primeiras)
        const n = E.linhas.length, cent = Math.round(total() * 100);
        E.linhas.forEach((l, i) => { l.valor = valorTxt((Math.floor(cent / n) + (i < cent % n ? 1 : 0)) / 100); });
        if (!E.linhas.some((l) => l.forma === 'Dinheiro') || numero(E.form.troco) < parteDe('Dinheiro')) E.form.troco = '';
        salvar(); renderCaixa(); renderEnvio(); return;
      }
      const f = b.dataset.cxForma, ja = E.linhas.findIndex((l) => l.forma === f);
      if (ja >= 0) { const i = cx.querySelector(`[data-cx-linha="${ja}"]`); if (i) { i.focus(); i.select(); verCampo(i); } return; }
      // Mais de uma forma: a nova entra com o que falta (ou vazia, para digitar quanto vai nela). Para trocar de forma, toque no ✕.
      E.linhas.push({ forma: f, valor: faltaCaixa() > 0 ? valorTxt(faltaCaixa()) : '' }); renderCaixa(E.linhas.length > 1 ? E.linhas.length - 1 : null);
      salvar(); renderEnvio();
    });
    cx.addEventListener('input', (e) => {
      const i = e.target;
      if (i.dataset.cxLinha != null) {
        i.value = mascaraDinheiro(i.value); E.linhas[i.dataset.cxLinha].valor = i.value;
        // Duas formas: a outra fica com o resto do total, conforme digita
        if (E.linhas.length === 2) { const j = 1 - Number(i.dataset.cxLinha), o = cx.querySelector(`[data-cx-linha="${j}"]`); E.linhas[j].valor = valorTxt(total() - numero(i.value)); if (o) o.value = E.linhas[j].valor; }
      }
      else if (i.matches('[data-cx-receb]')) { i.value = mascaraDinheiro(i.value); E.form.troco = i.value; }
      else return;
      $('#falta').hidden = true; salvar(); statusCaixa();
    });
  }
  function renderTroco() {
    if (CAIXA) { statusCaixa(); return; }
    const fs = formas(), div = dividido(), ps = partes();
    document.querySelectorAll('.parte').forEach((el) => {
      const f = el.dataset.parte, p = ps.find((x) => x.forma === f);
      el.hidden = !(div && p);
      if (el.hidden) return;
      const inp = el.querySelector('input'), resto = el.querySelector('.parte__resto');
      el.querySelector('.parte__campo').hidden = !!p.resto;
      if (!p.resto && document.activeElement !== inp) inp.value = E.form['v_' + f] || '';
      resto.hidden = !p.resto;
      resto.classList.toggle('erro', p.resto && p.valor <= 0);
      if (p.resto) resto.textContent = p.valor > 0 ? `Restante no ${nomeForma(f)}: ${dinheiro(p.valor)}` : `Os valores acima já passam do total. Diminua para sobrar algo no ${nomeForma(f)}.`;
    });
    const dv = $('#divisao');
    dv.hidden = !div;
    if (div) {
      const t = r2(total()), soma = somaPartes(), dif = r2(t - soma);
      const ok = ps.every((p) => p.valor > 0) && dif === 0;
      dv.classList.toggle('erro', !ok);
      dv.textContent = ok ? ps.map((p) => `${p.forma} ${dinheiro(p.valor)}`).join(' + ') + ` = ${dinheiro(t)} ✓`
        : dif < 0 ? `Os valores passam ${dinheiro(-dif)} do total do pedido (${dinheiro(t)}).`
        : soma > 0 ? `Faltam ${dinheiro(dif)} para fechar o total do pedido (${dinheiro(t)}).`
        : `Digite quanto vai em cada forma. Total do pedido: ${dinheiro(t)}.`;
    }
    const din = temDinheiro();
    $('#blocoTroco').hidden = !din;
    if (!din) return;
    const parte = parteDe('Dinheiro');
    const pDin = ps.find((x) => x.forma === 'Dinheiro');
    $('#blocoTroco').classList.toggle('troco--dividido', div);
    $('#dinParte').hidden = !div || !!pDin.resto;
    $('#dinResto').hidden = true; // um campo só: o valor da parte em dinheiro aparece na mensagem abaixo
    if (div && pDin.resto) $('#dinRestoValor').textContent = pDin.valor > 0 ? dinheiro(pDin.valor) : '—';
    if (div && !pDin.resto && document.activeElement !== $('[data-valor="Dinheiro"]')) $('[data-valor="Dinheiro"]').value = E.form.v_Dinheiro || '';
    $('#trocoRotulo').textContent = div ? 'Vai entregar quanto?' : 'Vai pagar com quanto?';
    const soValor = div && !pDin.resto;
    $('#dinEntrega').hidden = soValor;
    $('#blocoTroco').classList.toggle('troco--um', div);
    const res = $('#trocoRes'), pago = valorPago();
    res.classList.remove('erro');
    if ((div && parte <= 0) || soValor) res.textContent = '';
    else if (!pago) res.textContent = div ? `Parte em dinheiro: ${dinheiro(parte)}. Digite o valor que vai entregar.` : `Total do pedido: ${dinheiro(total())}. Digite o valor que vai entregar.`;
    else if (troco() < 0) { res.textContent = `Faltam ${dinheiro(-troco())} para completar ${div ? 'a parte em dinheiro' : 'o total do pedido'} (${dinheiro(parte)}).`; res.classList.add('erro'); }
    else if (troco() === 0) res.textContent = 'Valor exato: sem troco.';
    else res.textContent = `Seu troco: ${dinheiro(troco())}`;
  }
  const textoForma = (p, motoboy) => {
    const v = dividido() ? ' — ' + dinheiro(p.valor) : '';
    if (p.forma === 'Pix') return (motoboy ? 'Pix' : 'PIX') + v + (motoboy ? ' (confirmar se já foi pago)' : '');
    const din = `${motoboy ? 'cliente ' : ''}paga com ${dinheiro(valorPago())}, ${troco() > 0 ? (motoboy ? 'levar troco de ' : 'troco de ') + dinheiro(troco()) : 'sem troco'}`;
    if (p.forma === 'Dinheiro') return dividido() ? `Dinheiro${v} (${din})` : `Dinheiro — ${din}`;
    return `Cartão de ${p.forma.toLowerCase()}${v} (levar maquininha)`;
  };
  const pagamentoTexto = (motoboy) => (dividido()
    ? 'dividido em ' + formas().length + '\n' + partes().map((p) => '     • ' + textoForma(p, motoboy)).join('\n')
    : textoForma(partes()[0], motoboy));

  // ---------- Envio do pedido ----------
  function faltando() {
    const f = E.form, falta = [], campos = [];
    if (!E.carrinho.length && !extraAcr()) falta.push('escolher pelo menos um item');
    if (!BALCAO && !(f.nome || '').trim()) { falta.push('nome'); campos.push('nome'); }
    const nTel = (f.tel || '').replace(/\D/g, '').length;
    if (BALCAO ? (nTel > 0 && nTel < 10) : nTel < 10) { falta.push('telefone'); campos.push('tel'); }
    if (E.modo === 'Entrega' && !BALCAO) { // no painel (balcão) o endereço é opcional
      ['rua', 'numero', 'bairro'].forEach((c) => { if (!(f[c] || '').trim()) campos.push(c); });
      if (campos.some((c) => ['rua', 'numero', 'bairro'].includes(c))) falta.push('endereço (rua, número e bairro)');
      if (!f.semComp && !(f.comp || '').trim()) { falta.push('complemento (ou marque "Não tenho complemento")'); campos.push('comp'); }
    }
    if (ACRESCENTAR) return { falta, campos };
    if (contaAberta()) {
      if (E.modo === 'Mensalista') { // o mensalista vira cliente no sistema: nome e telefone identificam a conta dele
        if (!(f.nome || '').trim()) { falta.push('nome do mensalista'); campos.push('nome'); }
        if (nTel < 10) { falta.push('telefone do mensalista'); campos.push('tel'); }
      }
      else if (!(f.mesa || '').trim() && !(f.nome || '').trim()) { falta.push('número da mesa ou nome do cliente'); campos.push('mesa'); }
      return { falta, campos };
    }
    if (temDesconto() && E.carrinho.length && descontoDigitado() > subtotal()) { falta.push('desconto menor que o valor do pedido'); campos.push('desconto'); }
    // No painel a forma de pagamento não é obrigatória (o pedido fica em aberto; ela é exigida só no fechamento)
    if (BALCAO) return { falta, campos };
    if (CAIXA) {
      const ps = partes(), f = faltaCaixa();
      if (!ps.length) falta.push('forma de pagamento');
      ps.filter((p) => p.valor <= 0).forEach((p) => falta.push('valor no ' + nomeForma(p.forma) + ' (ou toque no ✕ para tirar)'));
      if (E.carrinho.length && ps.length && ps.every((p) => p.valor > 0) && f !== 0) falta.push(f > 0 ? `pagar o resto (faltam ${dinheiro(f)})` : `diminuir um valor (passou ${dinheiro(-f)} do total)`);
      if (temDinheiro() && numero(E.form.troco) && troco() < 0) falta.push(BALCAO ? `o cliente entregar pelo menos ${dinheiro(parteDe('Dinheiro'))} em dinheiro` : `pagar pelo menos ${dinheiro(parteDe('Dinheiro'))} em dinheiro`);
      if (!BALCAO && temDinheiro() && parteDe('Dinheiro') > 0 && !numero(E.form.troco)) { falta.push('com quanto vai pagar em dinheiro (para o troco)'); }
      return { falta, campos };
    }
    if (!E.dividir && !E.pag) falta.push('forma de pagamento');
    if (E.dividir && E.pags.length < 2) falta.push('escolher as formas de pagamento (pelo menos duas para dividir)');
    if (E.carrinho.length && dividido()) {
      const ps = partes();
      ps.filter((p) => p.valor <= 0).forEach((p) => { falta.push('valor no ' + nomeForma(p.forma)); campos.push('v_' + p.forma); });
      if (ps.every((p) => p.valor > 0) && somaPartes() !== r2(total())) { falta.push(`ajustar a divisão (a soma tem que dar ${dinheiro(total())})`); campos.push('v_' + ps[0].forma); }
    }
    if (temDinheiro() && E.carrinho.length && parteDe('Dinheiro') > 0 && (!valorPago() || troco() < 0)) {
      falta.push(valorPago() ? `completar o valor em dinheiro (faltam ${dinheiro(-troco())})` : 'com quanto vai pagar em dinheiro'); campos.push('troco');
    }
    return { falta, campos };
  }
  function novoNumero() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(Math.floor(100 + Math.random() * 900));
  }
  function enderecoTexto() {
    const f = E.form;
    return `${f.rua.trim()}, ${f.numero.trim()} — ${f.bairro.trim()}`;
  }
  function enderecoMapa() {
    const f = E.form;
    const cep = (f.cep || '').replace(/\D/g, '').length === 8 ? f.cep : '';
    return [f.rua.trim() + ' ' + f.numero.trim(), f.bairro.trim(), (f.cep && f.cidade) || CONFIG.cidade, cep].filter(Boolean).join(', ');
  }
  function mensagemPedido() {
    const f = E.form, entrega = E.modo === 'Entrega';
    const itens = E.carrinho.map((l) =>
      `• *${l.q} · ${nomeLinha(l)}${l.c ? ' — COMPLETO' : (l.ing && l.ing.length ? ' — PERSONALIZADO' : '')}* — ${dinheiro(precoUnit(l) * l.q)}` +
      (l.ing && l.ing.length ? (l.sem && l.sem.length ? `\n     SEM: ${semTexto(l)}` : `\n     Só com: ${ingTexto(l)}`) : '') +
      (l.ad.length ? `\n     + ${adTexto(l)}` : '') +
      (l.obs ? `\n     _Obs.: ${l.obs}_` : '')
    ).join('\n') + (maioExtraQtd() ? `\n• *${maioExtraQtd()} · Maionese caseira extra* — ${dinheiro(maioExtraValor())}` : '');
    return `*NOVO PEDIDO #${E.numero}*\n${CONFIG.nomeLoja}\n\n` +
      `*Cliente:* ${f.nome.trim()}\n*Telefone:* ${f.tel}\n\n` +
      `*ITENS*\n${itens}\n\n` +
      `*Molhos:* ${molhosTexto() || 'nenhum'}\n\n` +
      `*TOTAL${entrega ? ' (sem a entrega)' : ''}: ${dinheiro(total())}*\n` +
      (entrega ? '*Entrega:* valor a informar por aqui\n' : '') +
      `*Pagamento:* ${pagamentoTexto(false)}\n` +
      `*Recebimento:* ${entrega ? 'Entrega' : 'Retirada no food truck'}`;
  }
  function mensagemEntrega() {
    const f = E.form;
    const end = enderecoTexto();
    const cobrar = pagamentoTexto(true);
    return `*ENTREGA — PEDIDO #${E.numero}*\n\n` +
      `*Cliente:* ${f.nome.trim()}\n*Telefone:* ${f.tel}\n\n` +
      `*Endereço:* ${end}` +
      (f.semComp ? '\n*Complemento:* não tem' : (f.comp || '').trim() ? `\n*Complemento:* ${f.comp.trim()}` : '') +
      ((f.ref || '').trim() ? `\n*Referência:* ${f.ref.trim()}` : '') +
      ((f.cep || '').replace(/\D/g, '').length === 8 ? `\n*CEP:* ${f.cep}` : '') +
      `\n*Mapa:* https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa())}\n\n` +
      `*Valor (sem a entrega):* ${dinheiro(total())}\n*Pagamento:* ${cobrar}`;
  }
  function abrirWhats(texto) {
    const url = `https://wa.me/${CONFIG.whatsPedidos}?text=${encodeURIComponent(texto)}`;
    // Abre só uma aba nova e o site continua aberto onde estava. (Com 'noopener' o navegador devolve null mesmo
    // abrindo a aba, e o site também ia para o WhatsApp: duas abas.) Se o navegador bloquear a aba, abre aqui mesmo.
    const w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) { /* */ } } else location.href = url;
  }
  function verificar() {
    const { falta, campos } = faltando();
    document.querySelectorAll('.campo input').forEach((i) => i.classList.toggle('erro', campos.includes(i.id) || campos.includes('v_' + i.dataset.valor)));
    if (falta.length) {
      $('#falta').textContent = 'Para enviar, falta: ' + falta.join(', ') + '.';
      $('#falta').hidden = false;
      const primeiro = campos[0] ? (campos[0].startsWith('v_') ? document.querySelector(`[data-valor="${campos[0].slice(2)}"]`) : $('#' + campos[0])) : null;
      if (primeiro) { primeiro.scrollIntoView({ block: 'center', behavior: 'smooth' }); primeiro.focus({ preventScroll: true }); }
      else $('#finalizar').scrollIntoView({ behavior: 'smooth' });
      return false;
    }
    $('#falta').hidden = true;
    return true;
  }
  // Zera carrinho, dados, endereço e número do pedido
  // Fazer Pedido (painel): comandas que saem ao registrar. Começa com a escolha salva no menu Impressora.
  const viasCx = () => [...document.querySelectorAll('#viasOp input')];
  const viasMarcadas = () => viasCx().filter((c) => c.checked && (c.value !== 'delivery' || (E.modo === 'Entrega' && !ACRESCENTAR)) && (c.value !== 'completa' || !ACRESCENTAR)).map((c) => c.value);
  function viasPadrao() {
    let l = [];
    try {
      if (localStorage.getItem('ll_impressao_auto') === '1') l = (JSON.parse(localStorage.getItem('ll_vias_auto_3') || '{}')).balcao || ['cozinha', 'completa', 'delivery'];
    } catch (e) { /* sem armazenamento: nada marcado */ }
    if (ACRESCENTAR) l = []; // ao acrescentar itens numa comanda aberta, nenhuma via vem marcada
    viasCx().forEach((c) => { c.checked = l.includes(c.value); });
  }
  let ultimoEnviado = null;
  function zerarPedido() {
    E = Object.assign({}, padrao, { form: {}, carrinho: [] });
    CAMPOS.forEach((c) => { const el = $('#' + c); el.value = ''; el.classList.remove('erro'); });
    $('#falta').hidden = true;
    renderSemComp(); renderMolhos();
    salvar(); renderTudo();
  }

  // ---------- Registro do pedido no painel (Supabase) ----------
  // "nao informado", "Não Informado"… vira sempre NÃO INFORMADO (o banco faz o mesmo)
  const nomePadrao = (n) => (n && /^n(a|ao)?[\s._-]*informad[oa]s?[\s.!]*$/.test(n.trim().toLowerCase().replace(/[ãáâà]/g, 'a')) ? 'NÃO INFORMADO' : n);
  function registroPedido() {
    const aberta = contaAberta();
    const f = E.form, entrega = E.modo === 'Entrega', ps = aberta ? [] : partes().filter((p) => p.valor > 0), din = ps.some((p) => p.forma === 'Dinheiro');
    const comEndereco = entrega || (BALCAO && !aberta);
    const limpa = (t, n) => ((t || '').trim().slice(0, n) || null);
    return Object.assign(BALCAO ? { aberto: aberta, desconto: desconto() } : {}, {
      numero: E.numero, origem: 'site', recebimento: entrega ? 'Entrega' : (BALCAO && contaPendura()) ? E.modo : 'Retirada',
      cliente_nome: nomePadrao(limpa(f.nome, 120)) || (BALCAO ? 'NÃO INFORMADO' : null), cliente_tel: (f.tel || '').replace(/\D/g, '').slice(0, 13) || null,
      mesa: E.modo === 'Mesa' ? limpa(f.mesa, 10) : null,
      rua: comEndereco ? limpa(f.rua, 200) : null, numero_end: comEndereco ? limpa(f.numero, 20) : null,
      complemento: comEndereco && !f.semComp ? limpa(f.comp, 120) : null, sem_complemento: !!(comEndereco && f.semComp && (f.rua || '').trim()),
      bairro: comEndereco ? limpa(f.bairro, 120) : null, referencia: comEndereco ? limpa(f.ref, 200) : null,
      cep: comEndereco && /^\d{5}-?\d{3}$/.test((f.cep || '').trim()) ? f.cep.trim() : null,
      itens: E.carrinho.map((l) => {
        const it = ITENS[l.id];
        if (l.reg) return Object.assign({}, l.reg, { qtd: l.q, subtotal: precoUnit(l) * l.q });
        return {
          id: l.id, nome: it.nome, variante: l.v >= 0 && it.variantes ? it.variantes[l.v].nome : null,
          qtd: l.q, preco_unit: precoUnit(l), subtotal: precoUnit(l) * l.q,
          completo: !!l.c, ingredientes: l.ing && l.ing.length ? l.ing : null, sem: l.sem && l.sem.length ? l.sem : null,
          adicionais: l.ad.map((i) => ADICIONAIS[i].nome), obs: l.obs || null
        };
      }).concat(maioExtraQtd() ? [{ id: 'maionese_extra', nome: 'Maionese caseira extra', variante: null, qtd: maioExtraQtd(),
        preco_unit: MAIO_EXTRA, subtotal: maioExtraValor(), completo: true, ingredientes: null, adicionais: [], obs: null }] : []).concat(extraAcr() ? [{ id: 'extra', nome: (document.getElementById('acrExtraNome').value || '').trim().slice(0, 40) || 'EXTRA', variante: null, qtd: 1,
        preco_unit: extraAcr(), subtotal: extraAcr(), completo: true, ingredientes: null, adicionais: [], obs: null }] : []),
      molhos: maioTotal() ? ['Maionese caseira'].concat(lanchesQtd() ? molhosQuer() : []) : [],
      maionese_qtd: maioTotal(),
      total: Math.round(total() * 100) / 100, pagamento: ps.map((p) => p.forma).join(' + '),
      pagamentos: aberta || !ps.length ? null : ps.map((p) => ({ forma: p.forma, valor: p.valor })),
      valor_pago: din ? valorPago() : null, troco: din ? Math.max(0, troco()) : null
    });
  }
  function gravarNoPainel(reg) {
    if (!CONFIG.supabaseUrl || !CONFIG.supabaseKey) return;
    try {
      fetch(CONFIG.supabaseUrl + '/rest/v1/pedidos', {
        method: 'POST', keepalive: true,
        headers: { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(reg)
      }).catch(() => {});
    } catch (e) { /* o pedido segue pelo WhatsApp mesmo sem o registro */ }
  }

  // Edição: preenche o formulário com o pedido que o painel mandou
  function carregarPedido(p) {
    original = p;
    E = Object.assign({}, padrao, { form: {}, carrinho: [] });
    let extra = 0;
    (p.itens || []).forEach((it) => {
      if (it.id === 'maionese_extra') { extra += Number(it.qtd) || 0; return; }
      const id = ITENS[it.id] ? it.id : 'reg_' + it.id;
      if (!ITENS[id]) ITENS[id] = { id, nome: it.nome, preco: Number(it.preco_unit) }; // saiu do cardápio
      E.carrinho.push({ id, v: -1, ad: [], obs: it.obs || '', q: Number(it.qtd) || 1, c: !!it.completo, ing: it.ingredientes || [], sem: it.sem || [], reg: it });
    });
    E.maioAd = extra; // pedido antigo sem linha de maionese extra: nada adicional
    E.semMolhos = (p.molhos || []).includes('Maionese caseira') ? ['Ketchup', 'Mostarda'].filter((m) => !(p.molhos || []).includes(m)) : [];
    E.modo = ['Entrega', 'Mesa', 'Mensalista'].includes(p.recebimento) ? p.recebimento : 'Retirada';
    const txt = (v) => (v == null ? '' : String(v)), val = (v) => Number(v).toFixed(2).replace('.', ',');
    E.form = { desconto: Number(p.desconto) > 0 ? val(p.desconto) : '', nome: p.cliente_nome === 'NÃO INFORMADO' ? '' : txt(p.cliente_nome), tel: p.cliente_tel ? mascaraTel(p.cliente_tel) : '', mesa: txt(p.mesa),
      cep: txt(p.cep), rua: txt(p.rua), numero: txt(p.numero_end), bairro: txt(p.bairro), comp: txt(p.complemento), ref: txt(p.referencia), semComp: !!p.sem_complemento };
    const fs = ORDEM_PAG.filter((f) => String(p.pagamento || '').split(' + ').includes(f));
    if (fs.length > 1) {
      E.dividir = true; E.pags = fs;
      (p.pagamentos || []).forEach((x) => { E.form['v_' + x.forma] = val(x.valor); });
    } else { E.pag = fs[0] || ''; if (E.pag === 'Dinheiro' && p.valor_pago) E.form.troco = val(p.valor_pago); }
    E.linhas = (Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos : fs.map((f) => ({ forma: f, valor: p.total })))
      .filter((x) => ORDEM_PAG.includes(x.forma)).map((x) => ({ forma: x.forma, valor: val(x.valor) }));
    E.form.troco = p.valor_pago ? val(p.valor_pago) : '';
    CAMPOS.forEach((c) => { $('#' + c).value = E.form[c] || ''; });
    document.querySelectorAll('[data-valor]').forEach((el) => { el.value = E.form['v_' + el.dataset.valor] || ''; });
    renderSemComp(); renderMolhos(); renderTudo();
    $('#finalizar').scrollIntoView();
  }

  // Pedido feito de dentro de um cliente no painel: já vem com os dados dele (o carrinho fica como está)
  function preencherCliente(c) {
    const txt = (v) => (v == null ? '' : String(v));
    Object.assign(E.form, { nome: txt(c.nome), tel: c.tel ? mascaraTel(c.tel) : '', cep: txt(c.cep), rua: txt(c.rua), numero: txt(c.numero_end), bairro: txt(c.bairro), comp: txt(c.complemento), ref: txt(c.referencia), semComp: !!c.sem_complemento });
    if (c.recebimento) E.modo = c.recebimento;
    ['nome', 'tel', 'cep', 'rua', 'numero', 'bairro', 'comp', 'ref'].forEach((k) => { const el = $('#' + k); if (el) el.value = E.form[k] || ''; });
    renderSemComp(); mudou();
  }
  // Balcão: o pedido é registrado pelo Painel (sem WhatsApp)
  let esperando = null, atrasado = null; // atrasado: passou do tempo, mas a resposta ainda vale
  window.addEventListener('message', (ev) => {
    if (!BALCAO || ev.source !== window.parent || ev.origin !== location.origin) return;
    const d = ev.data || {};
    if (EDITAR && d.tipo === 'editar-pedido' && d.pedido) { carregarPedido(d.pedido); return; }
    if (!EDITAR && !ACRESCENTAR && d.tipo === 'balcao-cliente' && d.cliente) { preencherCliente(d.cliente); return; }
    if (ACRESCENTAR && d.tipo === 'acrescentar-mesa') { $('#finalizarTitulo').textContent = 'Acrescentar: ' + d.rotulo; $('#btnEnvio1 span').textContent = 'Acrescentar na comanda'; return; }
    if (d.tipo !== 'balcao-resposta' || !d.numero || d.numero !== (esperando || atrasado)) return;
    esperando = atrasado = null; $('#falta').hidden = true;
    const b = $('#btnEnvio1'); b.disabled = false;
    if (d.ok && (EDITAR || ACRESCENTAR)) return; // o painel volta para Pedidos
    if (!d.ok) { $('#falta').textContent = 'Não foi possível registrar: ' + (d.erro || 'tente de novo.'); $('#falta').hidden = false; return; }
    ultimoEnviado = d.numero;
    viasPadrao();
    zerarPedido();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#btnEnvio1').addEventListener('click', () => {
    if (!verificar()) return;
    if (BALCAO) {
      if (esperando) return;
      if (EDITAR && !original) return;
      const d = new Date();
      E.numero = EDITAR ? original.numero : ACRESCENTAR ? 'acrescimo' : String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + '-B' + String(Math.floor(100 + Math.random() * 900));
      const reg = registroPedido(); reg.origem = EDITAR ? original.origem : 'balcao';
      if (EDITAR && original.troco > 0 && reg.pagamento === original.pagamento && JSON.stringify(reg.pagamentos) === JSON.stringify(original.pagamentos)) { reg.valor_pago = original.valor_pago; reg.troco = original.troco; }
      esperando = E.numero; $('#btnEnvio1').disabled = true;
      window.parent.postMessage({ tipo: EDITAR ? 'editar-salvar' : ACRESCENTAR ? 'acrescentar-salvar' : 'balcao-pedido', pedido: reg, vias: viasMarcadas() }, location.origin);
      setTimeout(() => { if (esperando === reg.numero) { atrasado = esperando; esperando = null; $('#btnEnvio1').disabled = false; $('#falta').textContent = 'O painel não respondeu. Confira em Pedidos se ele já foi registrado antes de tentar de novo.'; $('#falta').hidden = false; } }, 15000);
      return;
    }
    if (!siteAberto) return avisarPausa();
    statusSite().then((ok) => { // confere de novo na hora de enviar: o painel pode ter pausado agora
      if (!ok) return avisarPausa();
      if (E.modo === 'Entrega') return abrirAvisoEntrega();
      enviarPedido();
    });
  });

  // Pedidos pelo site ligados/desligados no painel (menu do topo): desligado, o botão de enviar fica travado
  let siteAberto = true;
  function statusSite() {
    if (BALCAO || !CONFIG.supabaseUrl) return Promise.resolve(true);
    // situação calculada no banco: desligado à mão, pausa agendada ou pausa junto com o aviso do site
    return fetch(CONFIG.supabaseUrl + '/rest/v1/rpc/site_status', { method: 'POST', headers: { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey, 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((st) => { siteAberto = !(st && st.recebendo === false); aplicarPausa(); return siteAberto; })
      .catch(() => siteAberto); // sem conexão: fica como estava
  }
  function aplicarPausa() {
    const b = $('#btnEnvio1'); if (!b || BALCAO) return;
    b.disabled = !siteAberto; b.classList.toggle('btn--pausado', !siteAberto);
    b.querySelector('span').textContent = siteAberto ? 'Enviar pedido' : 'Pedidos pelo site pausados';
    let aviso = document.getElementById('sitePausa');
    if (!siteAberto && !aviso) {
      aviso = document.createElement('div'); aviso.id = 'sitePausa'; aviso.className = 'site-pausa'; aviso.setAttribute('role', 'status');
      aviso.innerHTML = '<b>No momento não estamos recebendo pedidos pelo site.</b><span>Você pode ver o cardápio à vontade. Volte mais tarde para fazer o seu pedido.</span>';
      const topo = document.querySelector('header') || document.body.firstElementChild; topo.insertAdjacentElement('afterend', aviso);
    }
    if (aviso) aviso.hidden = siteAberto;
  }
  function avisarPausa() { aplicarPausa(); if (window.popAviso) window.popAviso('No momento não estamos recebendo pedidos pelo site. Volte mais tarde para fazer o seu pedido.'); }
  if (!BALCAO) { statusSite(); setInterval(statusSite, 60000); }

  // Entrega: antes de abrir o WhatsApp, avisa que o valor da entrega será informado por lá
  const avEnt = $('#avisoEntrega');
  function abrirAvisoEntrega() {
    $('#aeTotal').textContent = dinheiro(total());
    $('#aeEndereco').textContent = enderecoTexto();
    avEnt.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#aeTitulo').focus({ preventScroll: true });
  }
  function fecharAvisoEntrega() {
    avEnt.hidden = true;
    document.body.style.overflow = '';
    $('#btnEnvio1').focus({ preventScroll: true });
  }
  avEnt.addEventListener('click', (e) => { if (e.target.closest('[data-voltar]')) fecharAvisoEntrega(); });
  document.addEventListener('keydown', (e) => {
    if (avEnt.hidden) return;
    if (e.key === 'Escape') return fecharAvisoEntrega();
    if (e.key !== 'Tab') return; // o foco fica dentro do aviso
    const bs = [...avEnt.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    e.preventDefault();
    bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
  });
  $('#aeEnviar').addEventListener('click', () => { if (avEnt.hidden) return; fecharAvisoEntrega(); enviarPedido(); });

  function enviarPedido() {
    E.numero = novoNumero();
    $('#okResposta').textContent = E.modo === 'Entrega' ? 'Já já respondemos com o valor da entrega.' : 'Já já confirmamos seu pedido.';
    gravarNoPainel(registroPedido());
    let texto = mensagemPedido();
    if (E.modo === 'Entrega') {
      texto += '\n\n━━━━━━━━━━━━━━━━\n*PARA O MOTOBOY* — copie daqui para baixo\n━━━━━━━━━━━━━━━━\n\n' + mensagemEntrega();
    }
    abrirWhats(texto);
    ultimoEnviado = E.numero;
    zerarPedido();
  }

  // "Novo pedido": limpa sem enviar (pede um segundo toque para confirmar)
  let tLimpar;
  $('#btnNovo').addEventListener('click', () => {
    const b = $('#btnNovo');
    if (!b.classList.contains('confirmar')) {
      b.classList.add('confirmar'); b.textContent = 'Apagar tudo?';
      clearTimeout(tLimpar);
      tLimpar = setTimeout(() => { b.classList.remove('confirmar'); b.textContent = 'Novo pedido'; }, 3500);
      return;
    }
    clearTimeout(tLimpar);
    b.classList.remove('confirmar'); b.textContent = 'Novo pedido';
    ultimoEnviado = null;
    zerarPedido();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    aviso('Pedido apagado. Pode começar um novo ✓');
  });

  function renderEnvio() {
    $('#envioInfo').textContent = ACRESCENTAR ? 'A cozinha imprime sozinha só as comidas acrescentadas agora. Bebidas não saem.' : !EDITAR && contaAberta() ? (E.modo === 'Mensalista' ? 'O pedido entra na conta do mensalista (em Pedidos → Mensalistas).' : 'A comanda vai para o começo do varal e fica aberta até fechar a conta.') : EDITAR ? 'A alteração vale só no painel. O cliente não recebe aviso.' : BALCAO ? 'O pedido é registrado no painel como Balcão (sem WhatsApp).' : 'O pedido abre no WhatsApp do Leandro\'s já escrito. É só tocar em enviar.';
    $('#viaDelivery').hidden = E.modo !== 'Entrega';
    $('#envioOk').hidden = !(ultimoEnviado && !E.carrinho.length);
    $('#okNumero').textContent = ultimoEnviado ? '#' + ultimoEnviado : '';
    if (BALCAO && !EDITAR && !ACRESCENTAR) $('#btnEnvio1 span').textContent = contaAberta() ? (E.modo === 'Mensalista' ? 'Lançar na conta do mensalista' : 'Abrir comanda' + ((E.form.mesa || '').trim() ? ' da mesa ' + E.form.mesa.trim() : '')) : 'Registrar pedido do balcão';
    $('#btnNovo').hidden = EDITAR || ACRESCENTAR || !E.carrinho.length && !Object.values(E.form).some((v) => (v || '').trim());
  }

  // Salva o estado e atualiza a tela (soForm: só os campos de dados mudaram)
  function mudou(soForm) {
    salvar();
    if (soForm) { renderEnvio(); $('#falta').hidden = true; return; }
    renderTudo();
  }
  if (BALCAO) {
    $('.aba[data-modo="Mesa"]').hidden = false;
    $('.aba[data-modo="Mensalista"]').hidden = false;
    $('#viasOp').hidden = ACRESCENTAR; // ao acrescentar a cozinha imprime sozinha (só as comidas)
    viasPadrao();
    window.addEventListener('storage', (ev) => { if (ev.key === 'll_impressao_auto' || ev.key === 'll_vias_auto_3') viasPadrao(); });
    $('#nome').placeholder = 'Se não informar, fica como NÃO INFORMADO';
    $('#btnEnvio1 span').textContent = 'Registrar pedido do balcão';
    const ok = $('#envioOk');
    ok.querySelector('strong').innerHTML = 'Pedido <b id="okNumero"></b> registrado! ✓';
    ok.querySelector('span').textContent = 'Já está no painel como Balcão. Pode começar o próximo pedido.';
  }
  function renderTudo() { renderCarrinho(); renderOpcoes(); renderEnvio(); }

  // ---------- Barra: contorno amarelo sobre as áreas pretas ----------
  const barra = $('#barra'), areasPretas = document.querySelectorAll('.topo, .finalizar, .rodape');
  function contornoBarra() {
    const b = barra.getBoundingClientRect();
    barra.classList.toggle('no-preto', [...areasPretas].some((el) => {
      const r = el.getBoundingClientRect(); return r.top < b.bottom && r.bottom > b.top;
    }));
  }
  window.addEventListener('scroll', contornoBarra, { passive: true });
  window.addEventListener('resize', contornoBarra);

  // ---------- Aviso rápido ----------
  let tAviso;
  function aviso(t) {
    if (!/adicionado ✓$/.test(t)) return window.popAviso(t); // avisos abrem a janela; "adicionado ✓" segue rápido, sem travar a compra
    const el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(tAviso); tAviso = setTimeout(() => el.classList.remove('on'), 1800);
  }

  montarCardapio();
  renderTudo();
  contornoBarra();
  if (EDITAR) {
    $('#btnEnvio1 span').textContent = 'Salvar alterações';
    $('#viasOp legend').textContent = 'Imprimir ao salvar';
    const dicaE = document.querySelector('.molhos__dica'); if (dicaE) dicaE.textContent = 'Não quer ketchup ou mostarda? Toque para tirar.';
    window.parent.postMessage({ tipo: 'editar-pronto' }, location.origin);
  }
  if (BALCAO && !EDITAR && !ACRESCENTAR) window.parent.postMessage({ tipo: 'balcao-pronto' }, location.origin);
  if (ACRESCENTAR) {
    // ao acrescentar, nada vem marcado: marca-se só o que for junto
    E.semMolhos = ['Ketchup', 'Mostarda']; renderMolhos();
    const dica = document.querySelector('.molhos__dica'); if (dica) dica.textContent = 'Marque só o que for junto com os itens acrescentados.';
    $('#acrExtra').hidden = false;
    $('#acrExtraValor').addEventListener('input', (e) => { e.target.value = mascaraDinheiro(e.target.value); mudou(); });
    $('#acrExtraNome').addEventListener('input', () => mudou());
    document.documentElement.classList.add('modo-acrescentar');
    $('#viasOp legend').textContent = 'Imprimir ao acrescentar';
    window.parent.postMessage({ tipo: 'acrescentar-pronto' }, location.origin);
  }
})();

// Caixa alta: tudo o que se digita em campos de texto vira MAIÚSCULA na hora (o cursor fica onde estava).
// Ficam de fora e-mail, senha, números, valores em dinheiro e datas.
(() => {
  const FORA = /^(email|password|number|date|datetime-local|time|month|week|url|hidden|checkbox|radio|range|color|file)$/;
  const caixaAlta = (el) => (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !FORA.test(el.type)))
    && !el.readOnly && el.inputMode !== 'numeric' && el.inputMode !== 'decimal' && !el.hasAttribute('data-dinheiro') && !el.hasAttribute('data-livre') && !el.hasAttribute('data-titulo');
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (e.isComposing || !el || !caixaAlta(el)) return;
    const v = el.value, up = v.toLocaleUpperCase('pt-BR');
    if (v === up || up.length !== v.length) { if (v !== up) el.value = up; return; }
    let a = null, b = null; try { a = el.selectionStart; b = el.selectionEnd; } catch (_) {}
    el.value = up;
    if (a != null) try { el.setSelectionRange(a, b); } catch (_) {}
  }, true);
  // Nome e bairro: só a inicial de cada palavra maiúscula ("joão DA silva" -> "João da Silva"), ao sair do campo
  const titulo = (t) => t.toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim().split(' ').map((w, i) => (i && /^(de|da|do|das|dos|e|di|du|del)$/.test(w) ? w : w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1))).join(' ');
  document.addEventListener('focusout', (e) => {
    const el = e.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('data-titulo') || !el.value.trim()) return;
    const v = titulo(el.value);
    if (v !== el.value) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }, true);
})();

// Avisos em janela: toda mensagem de aviso ou erro aparece numa janela no meio da tela e só some quando a pessoa toca em "Entendi".
// Também pega sozinho as mensagens de erro que aparecem nos formulários (role="alert" e o aviso do envio do pedido).
(() => {
  if (window.popAviso) return;
  const css = document.createElement('style');
  css.textContent = `.pop-fundo{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(20,20,20,.62);animation:popIn .15s ease-out}
.pop{width:min(440px,100%);max-height:calc(100vh - 40px);overflow:auto;background:#fff;color:#141414;border-radius:20px;border:1.5px solid #FFAA01;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:22px 22px 18px;display:flex;flex-direction:column;gap:14px;font-family:inherit;text-align:left}
.pop__tit{display:flex;align-items:center;gap:10px;margin:0;font-size:20px;font-weight:900;line-height:1.2}
.pop__ic{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:900;background:#FFAA01;color:#141414}
.pop--erro .pop__ic{background:#D93A2B;color:#fff}
.pop--ok{border-color:#1E7B3E}.pop--ok .pop__ic{background:#1E7B3E;color:#fff}.pop--ok .pop__tit{color:#1E7B3E}.pop--ok .pop__ok{background:#1E7B3E;color:#fff}.pop--ok .pop__msg li{color:#14532D}
.pop__msg{margin:0;padding:0;list-style:none;display:grid;gap:10px}
.pop__msg li{font-size:16px;font-weight:600;line-height:1.4;white-space:pre-line}
.pop__msg li+li{padding-top:10px;border-top:1px dashed #D9D2C3}
.pop__ok{align-self:stretch;min-height:52px;border:0;border-radius:14px;background:#FFAA01;color:#141414;font-weight:900;font-size:17px;font-family:inherit;cursor:pointer}
.pop__ok:focus-visible{outline:3px solid #141414;outline-offset:2px}
@keyframes popIn{from{opacity:0}to{opacity:1}}`;
  document.head.appendChild(css);
  let fundo = null, lista = [], volta = null, oks = new Set(), pagos = new Set();
  const ERRO = /não foi possível|nao foi possivel|erro|inválid|precisa|não cobre|já foi|sem conexão|recus|incomplet|passa|para enviar|deixe|não respondeu/i;
  function fechar() {
    if (!fundo) return;
    fundo.remove(); fundo = null; lista = []; oks = new Set(); pagos = new Set();
    document.removeEventListener('keydown', tecla, true);
    if (volta && document.contains(volta)) try { volta.focus(); } catch (_) {}
  }
  function tecla(e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fechar(); } }
  function desenhar() {
    const ok = lista.every((t) => oks.has(t)), erro = !ok && lista.some((t) => ERRO.test(t));
    fundo.innerHTML = `<div class="pop${erro ? ' pop--erro' : ok ? ' pop--ok' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="popTit" aria-describedby="popMsg">
      <p class="pop__tit" id="popTit"><span class="pop__ic" aria-hidden="true">${erro ? '!' : ok ? '✓' : 'i'}</span>${erro ? 'Atenção' : ok ? (lista.some((t) => pagos.has(t)) ? 'Pagamento confirmado' : 'Pronto') : 'Aviso'}</p>
      <ul class="pop__msg" id="popMsg"></ul>
      <button type="button" class="pop__ok">Entendi</button></div>`;
    const ul = fundo.querySelector('.pop__msg');
    lista.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    fundo.querySelector('.pop__ok').addEventListener('click', fechar);
    fundo.querySelector('.pop__ok').focus();
  }
  window.popAviso = (texto, tipo) => {
    const t = String(texto || '').trim();
    if (!t) return;
    if (tipo === 'ok' || tipo === 'pago') oks.add(t); // sucesso (verde)
    if (tipo === 'pago') pagos.add(t);
    if (!fundo) {
      volta = document.activeElement;
      fundo = document.createElement('div'); fundo.className = 'pop-fundo';
      fundo.addEventListener('click', (e) => { if (e.target === fundo) fundo.querySelector('.pop__ok').focus(); }); // fora da janela não fecha: precisa tocar em Entendi
      document.body.appendChild(fundo);
      document.addEventListener('keydown', tecla, true);
    }
    if (lista[lista.length - 1] !== t) lista.push(t);
    if (lista.length > 6) lista = lista.slice(-6);
    desenhar();
  };
  // Mensagens de erro dos formulários: ao aparecerem (ou mudarem de texto), abrem a janela
  const ALVOS = '[role="alert"], #falta';
  const olhar = () => document.querySelectorAll(ALVOS).forEach((el) => {
    if (el.closest('.pop-fundo')) return;
    const t = el.hidden || el.offsetParent === null ? '' : el.textContent.trim();
    if (t && t !== el.__popVisto) window.popAviso(t);
    el.__popVisto = t;
  });
  let agendado = 0;
  new MutationObserver(() => { if (!agendado) agendado = requestAnimationFrame(() => { agendado = 0; olhar(); }); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
})();
