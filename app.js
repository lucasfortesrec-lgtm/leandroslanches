/* Leandro's Lanches — lógica do pedido */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const CHAVE = 'leandros_pedido_v1';
  const dinheiro = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
  const curto = (v) => (v % 1 ? v.toFixed(2).replace('.', ',') : String(v));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Índice dos itens por id
  const ITENS = {};
  CARDAPIO.forEach((s) => s.itens.forEach((it) => { ITENS[it.id] = it; }));

  // ---------- Estado (fica salvo no aparelho, para não perder ao voltar do WhatsApp) ----------
  const padrao = { carrinho: [], modo: 'Entrega', pag: 'Pix', form: {}, molhos: [], numero: null, passo: 0 };
  let E;
  try { E = Object.assign({}, padrao, JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch (e) { E = Object.assign({}, padrao); }
  E.carrinho = (E.carrinho || []).filter((l) => ITENS[l.id]);
  E.pag = 'Pix'; // Pix sempre vem marcado ao abrir o site
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch (e) { /* sem armazenamento */ } };

  // ---------- Cálculos ----------
  const precoBase = (l) => { const it = ITENS[l.id]; return l.v >= 0 && it.variantes ? it.variantes[l.v].preco : it.preco; };
  const precoUnit = (l) => precoBase(l) + l.ad.reduce((a, i) => a + ADICIONAIS[i].preco, 0);
  const nomeLinha = (l) => { const it = ITENS[l.id]; return it.nome + (l.v >= 0 && it.variantes ? ' (' + it.variantes[l.v].nome + ')' : ''); };
  const adTexto = (l) => l.ad.map((i) => ADICIONAIS[i].nome).join(', ');
  const ingTexto = (l) => (l.ing || []).join(', ').toLowerCase();
  // Ingredientes da descrição; um grupo entre parênteses com "/" vira a variante escolhida
  function ingredientes(it, v) {
    if (!it.desc) return [];
    return it.desc.split(/,\s*|\s+e\s+/).map((t) => t.trim()).filter(Boolean)
      .map((t) => (/^\(.*\/.*\)$/.test(t) ? (it.variantes && v >= 0 ? it.variantes[v].nome : '') : t))
      .filter(Boolean).map((t) => t.charAt(0).toUpperCase() + t.slice(1));
  }
  const total = () => E.carrinho.reduce((a, l) => a + precoUnit(l) * l.q, 0);
  const qtdTotal = () => E.carrinho.reduce((a, l) => a + l.q, 0);

  // ---------- Cardápio ----------
  function montarCardapio() {
    $('#cats').innerHTML = CARDAPIO.map((s) => `<a href="#sec-${s.id}" data-sec="${s.id}">${esc(s.titulo)}</a>`).join('');
    $('#cardapio').innerHTML = CARDAPIO.map((s) => `
      <section class="secao" id="sec-${s.id}" aria-labelledby="t-${s.id}">
        <h2 id="t-${s.id}">${esc(s.titulo)}</h2>
        ${s.info ? `<p class="secao__info">${esc(s.info)}</p>` : ''}
        ${s.itens.map((it) => {
          const varia = it.variantes && it.variantes.some((v) => v.preco !== it.variantes[0].preco);
          const p = it.variantes ? Math.min(...it.variantes.map((v) => v.preco)) : it.preco;
          return `
          <button type="button" class="item" data-id="${it.id}" aria-label="${esc(it.nome)}, ${varia ? 'a partir de ' : ''}${dinheiro(p)}. Toque para adicionar">
            <span class="item__corpo">
              <span class="item__linha">
                <span class="item__nome">${esc(it.nome)}</span>
                <span class="item__pontos" aria-hidden="true"></span>
                <span class="item__rs">${varia ? 'a partir de ' : ''}R$</span><span class="item__preco">${curto(p)}</span>
              </span>
              ${it.desc ? `<span class="item__desc" style="display:block">${esc(it.desc)}</span>` : ''}
            </span>
            <span class="item__add" aria-hidden="true">+<span class="item__badge" data-badge="${it.id}" hidden></span></span>
          </button>`;
        }).join('')}
      </section>`).join('');

    $('#cardapio').addEventListener('click', (e) => {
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
      window.addEventListener('load', () => requestAnimationFrame(voltarAoInicio), { once: true });
    }
    window.scrollTo(0, 0);

    // Seta "deslize para ver mais": aparece só quando há categorias escondidas à direita
    const nav = $('#cats'), dica = $('#catsDica');
    nav.scrollLeft = 0;
    const checaDica = () => { dica.hidden = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 8; };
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
    if ('IntersectionObserver' in window) {
      let atual = null;
      const io = new IntersectionObserver((ents) => {
        ents.forEach((en) => {
          if (!en.isIntersecting) return;
          const id = en.target.id.slice(4);
          if (id === atual || (atual === null && window.scrollY < 50)) { atual = atual || id; return; }
          atual = id;
          links.forEach((a) => a.classList.toggle('ativo', a.dataset.sec === id));
          const at = links.find((a) => a.dataset.sec === id);
          // Move só o menu na horizontal (nunca a página)
          if (at) nav.scrollTo({ left: at.offsetLeft - (nav.clientWidth - at.offsetWidth) / 2, behavior: 'smooth' });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      document.querySelectorAll('.secao').forEach((s) => io.observe(s));
    }
  }

  // Bebidas: entram direto no pedido, sem opcionais nem observação
  function addDireto(it) {
    const l = E.carrinho.find((x) => x.id === it.id && x.v === -1 && !x.ad.length && !x.obs);
    if (l) l.q++; else E.carrinho.push({ id: it.id, v: -1, ad: [], obs: '', q: 1 });
    mudou();
    aviso(it.nome + ' adicionado ✓');
  }

  // ---------- Modal do produto ----------
  let M = null;
  function abrirModal(id) {
    const it = ITENS[id];
    M = { id, v: it.variantes ? 0 : -1, ad: [], q: 1, c: !!it.adicionais, ing: [] };
    $('#mNome').textContent = it.nome;
    $('#mDesc').textContent = it.desc || '';
    $('#mDesc').hidden = !it.desc;
    $('#mObs').value = '';
    $('.modal__obs').hidden = !!it.bebida; // bebidas não têm observações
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
        : 'Marque abaixo só os ingredientes que quer.';
      comp.querySelector('.completo__dica').textContent = M.c
        ? '👆 Quer o lanche sem algum ingrediente? Toque aqui e escolha só os que deseja.'
        : '👆 Toque aqui para voltar ao lanche completo.';
    }
    const caixa = $('#mIngredientes');
    if (caixa) {
      const lista = ingredientes(ITENS[M.id], M.v);
      const fixos = ITENS[M.id].fixos || [];
      M.ing = M.ing.filter((n) => lista.includes(n));
      fixos.forEach((n) => { if (lista.includes(n) && !M.ing.includes(n)) M.ing.push(n); });
      caixa.firstElementChild.innerHTML = `
        <h3>Escolha os ingredientes <small>Obrigatório</small></h3>
        ${lista.length ? `<div class="opcoes opcoes--duas">${lista.map((n) => fixos.includes(n)
          ? `<div class="opcao opcao--check opcao--fixo" role="checkbox" aria-checked="true" aria-disabled="true"><span class="opcao__marca"></span><span class="opcao__nome">${esc(n)}<small>sempre vai</small></span></div>`
          : `<button type="button" class="opcao opcao--check" role="checkbox" aria-checked="${M.ing.includes(n)}" data-ing="${esc(n)}"><span class="opcao__marca"></span><span class="opcao__nome">${esc(n)}</span></button>`).join('')}</div>`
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
      M.ing = M.ing.includes(n) ? M.ing.filter((x) => x !== n) : M.ing.concat(n);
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
    const ing = lista.filter((n) => M.ing.includes(n));
    if (lista.length && !ing.length) {
      $('#mIngredientes').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return aviso('Marque os ingredientes que quer no lanche');
    }
    const igual = E.carrinho.find((l) => l.id === M.id && l.v === M.v && l.obs === obs && !!l.c === M.c && l.ad.join() === M.ad.join() && (l.ing || []).join() === ing.join());
    if (igual) igual.q += M.q; else E.carrinho.push({ id: M.id, v: M.v, ad: M.ad.slice(), obs, q: M.q, c: M.c, ing });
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
        <div class="linha__nome">${l.q}× ${esc(nomeLinha(l))}</div>
        ${l.c ? '<div class="linha__extra"><b>COMPLETO</b></div>' : ''}
        ${l.ing && l.ing.length ? `<div class="linha__extra"><b>PERSONALIZADO</b> — só com: ${esc(ingTexto(l))}</div>` : ''}
        ${l.ad.length ? `<div class="linha__extra">+ ${esc(adTexto(l))}</div>` : ''}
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
  const CAMPOS = ['nome', 'tel', 'rua', 'numero', 'bairro', 'comp', 'ref', 'troco'];
  CAMPOS.forEach((c) => {
    const el = $('#' + c);
    el.value = E.form[c] || '';
    el.addEventListener('input', () => {
      if (c === 'tel') el.value = mascaraTel(el.value);
      if (c === 'troco') el.value = el.value.replace(/[^\d,.]/g, '');
      E.form[c] = el.value; el.classList.remove('erro');
      mudou(true);
      if (c === 'troco') renderTroco();
    });
  });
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
  // Molhos: maionese caseira, ketchup e mostarda (sem custo)
  const molhosInputs = [...document.querySelectorAll('#molhos input')];
  function renderMolhos() { molhosInputs.forEach((i) => { i.checked = (E.molhos || []).includes(i.value); }); }
  molhosInputs.forEach((i) => i.addEventListener('change', () => {
    E.molhos = molhosInputs.filter((x) => x.checked).map((x) => x.value);
    salvar();
  }));
  renderMolhos();
  function mascaraTel(v) {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d ? '(' + d : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  document.querySelectorAll('.aba').forEach((b) => b.addEventListener('click', () => { E.modo = b.dataset.modo; mudou(); }));
  document.querySelectorAll('.pag').forEach((b) => b.addEventListener('click', () => { E.pag = b.dataset.pag; mudou(); }));

  function renderOpcoes() {
    const entrega = E.modo === 'Entrega';
    document.querySelectorAll('.aba').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.modo === E.modo)));
    document.querySelectorAll('.pag').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.pag === E.pag)));
    $('#blocoEndereco').hidden = !entrega;
    $('#tituloPagamento').textContent = (entrega ? '5' : '4') + '. Forma de pagamento';
    document.querySelectorAll('[data-pag="Débito"] small, [data-pag="Crédito"] small').forEach((s) => { s.textContent = entrega ? 'Na entrega, na maquininha' : 'Na retirada, na maquininha'; });
    renderTroco();
  }

  // ---------- Dinheiro: valor entregue e troco ----------
  const valorPago = () => {
    const v = (E.form.troco || '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const n = parseFloat(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  };
  const troco = () => Math.round((valorPago() - total()) * 100) / 100;
  function renderTroco() {
    const din = E.pag === 'Dinheiro';
    $('#blocoTroco').hidden = !din;
    if (!din) return;
    const res = $('#trocoRes'), pago = valorPago();
    res.classList.remove('erro');
    if (!pago) res.textContent = `Total do pedido: ${dinheiro(total())}. Digite o valor que vai entregar.`;
    else if (troco() < 0) { res.textContent = `Faltam ${dinheiro(-troco())} para completar o total do pedido (${dinheiro(total())}).`; res.classList.add('erro'); }
    else if (troco() === 0) res.textContent = 'Valor exato: sem troco.';
    else res.textContent = `Seu troco: ${dinheiro(troco())}`;
  }
  const pagamentoTexto = () => {
    if (E.pag === 'Pix') return 'PIX';
    if (E.pag === 'Dinheiro') return `Dinheiro — paga com ${dinheiro(valorPago())}, ${troco() > 0 ? 'troco de ' + dinheiro(troco()) : 'sem troco'}`;
    return 'Cartão de ' + E.pag.toLowerCase() + ' (levar maquininha)';
  };

  // ---------- Envio do pedido ----------
  function faltando() {
    const f = E.form, falta = [], campos = [];
    if (!E.carrinho.length) falta.push('escolher pelo menos um item');
    if (!(f.nome || '').trim()) { falta.push('nome'); campos.push('nome'); }
    if ((f.tel || '').replace(/\D/g, '').length < 10) { falta.push('telefone'); campos.push('tel'); }
    if (E.modo === 'Entrega') {
      ['rua', 'numero', 'bairro'].forEach((c) => { if (!(f[c] || '').trim()) campos.push(c); });
      if (campos.some((c) => ['rua', 'numero', 'bairro'].includes(c))) falta.push('endereço (rua, número e bairro)');
      if (!f.semComp && !(f.comp || '').trim()) { falta.push('complemento (ou marque "Não tenho complemento")'); campos.push('comp'); }
    }
    if (E.pag === 'Dinheiro' && E.carrinho.length && (!valorPago() || troco() < 0)) {
      falta.push(valorPago() ? `completar o valor em dinheiro (faltam ${dinheiro(-troco())})` : 'valor em dinheiro (igual ou maior que o total)'); campos.push('troco');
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
    return [f.rua.trim() + ' ' + f.numero.trim(), f.bairro.trim(), CONFIG.cidade].filter(Boolean).join(', ');
  }
  function mensagemPedido() {
    const f = E.form, entrega = E.modo === 'Entrega';
    const itens = E.carrinho.map((l) =>
      `• *${l.q}x ${nomeLinha(l)}${l.c ? ' — COMPLETO' : (l.ing && l.ing.length ? ' — PERSONALIZADO' : '')}* — ${dinheiro(precoUnit(l) * l.q)}` +
      (l.ing && l.ing.length ? `\n     Só com: ${ingTexto(l)}` : '') +
      (l.ad.length ? `\n     + ${adTexto(l)}` : '') +
      (l.obs ? `\n     _Obs.: ${l.obs}_` : '')
    ).join('\n');
    return `*NOVO PEDIDO #${E.numero}*\n${CONFIG.nomeLoja}\n\n` +
      `*Cliente:* ${f.nome.trim()}\n*Telefone:* ${f.tel}\n\n` +
      `*ITENS*\n${itens}\n\n` +
      `*Molhos:* ${(E.molhos || []).length ? E.molhos.join(', ') : 'nenhum'}\n\n` +
      `*TOTAL: ${dinheiro(total())}*\n` +
      `*Pagamento:* ${pagamentoTexto()}\n` +
      `*Recebimento:* ${entrega ? 'Entrega' : 'Retirada no food truck'}`;
  }
  function mensagemEntrega() {
    const f = E.form;
    const end = enderecoTexto();
    const cobrar = E.pag === 'Pix' ? 'Pix (confirmar se já foi pago)'
      : E.pag === 'Dinheiro' ? `Dinheiro — cliente paga com ${dinheiro(valorPago())}, ${troco() > 0 ? 'levar troco de ' + dinheiro(troco()) : 'sem troco'}`
      : `Cartão de ${E.pag.toLowerCase()} — levar maquininha`;
    return `*ENTREGA — PEDIDO #${E.numero}*\n\n` +
      `*Cliente:* ${f.nome.trim()}\n*Telefone:* ${f.tel}\n\n` +
      `*Endereço:* ${end}` +
      (f.semComp ? '\n*Complemento:* não tem' : (f.comp || '').trim() ? `\n*Complemento:* ${f.comp.trim()}` : '') +
      ((f.ref || '').trim() ? `\n*Referência:* ${f.ref.trim()}` : '') +
      `\n*Mapa:* https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa())}\n\n` +
      `*Valor:* ${dinheiro(total())}\n*Pagamento:* ${cobrar}`;
  }
  function abrirWhats(texto) {
    const url = `https://wa.me/${CONFIG.whatsPedidos}?text=${encodeURIComponent(texto)}`;
    const w = window.open(url, '_blank', 'noopener');
    if (!w) location.href = url;
  }
  function verificar() {
    const { falta, campos } = faltando();
    document.querySelectorAll('.campo input').forEach((i) => i.classList.toggle('erro', campos.includes(i.id)));
    if (falta.length) {
      $('#falta').textContent = 'Para enviar, falta: ' + falta.join(', ') + '.';
      $('#falta').hidden = false;
      const primeiro = campos[0] ? $('#' + campos[0]) : null;
      if (primeiro) { primeiro.scrollIntoView({ block: 'center', behavior: 'smooth' }); primeiro.focus({ preventScroll: true }); }
      else $('#finalizar').scrollIntoView({ behavior: 'smooth' });
      return false;
    }
    $('#falta').hidden = true;
    return true;
  }
  // Zera carrinho, dados, endereço e número do pedido
  let ultimoEnviado = null;
  function zerarPedido() {
    E = Object.assign({}, padrao, { form: {}, carrinho: [] });
    CAMPOS.forEach((c) => { const el = $('#' + c); el.value = ''; el.classList.remove('erro'); });
    $('#falta').hidden = true;
    renderSemComp(); renderMolhos();
    salvar(); renderTudo();
  }

  // ---------- Registro do pedido no painel (Supabase) ----------
  function registroPedido() {
    const f = E.form, entrega = E.modo === 'Entrega', din = E.pag === 'Dinheiro';
    const limpa = (t, n) => ((t || '').trim().slice(0, n) || null);
    return {
      numero: E.numero, origem: 'site', recebimento: entrega ? 'Entrega' : 'Retirada',
      cliente_nome: limpa(f.nome, 120), cliente_tel: (f.tel || '').replace(/\D/g, '').slice(0, 13) || null,
      rua: entrega ? limpa(f.rua, 200) : null, numero_end: entrega ? limpa(f.numero, 20) : null,
      complemento: entrega && !f.semComp ? limpa(f.comp, 120) : null, sem_complemento: !!(entrega && f.semComp),
      bairro: entrega ? limpa(f.bairro, 120) : null, referencia: entrega ? limpa(f.ref, 200) : null,
      itens: E.carrinho.map((l) => {
        const it = ITENS[l.id];
        return {
          id: l.id, nome: it.nome, variante: l.v >= 0 && it.variantes ? it.variantes[l.v].nome : null,
          qtd: l.q, preco_unit: precoUnit(l), subtotal: precoUnit(l) * l.q,
          completo: !!l.c, ingredientes: l.ing && l.ing.length ? l.ing : null,
          adicionais: l.ad.map((i) => ADICIONAIS[i].nome), obs: l.obs || null
        };
      }),
      molhos: (E.molhos || []).filter((m) => ['Maionese caseira', 'Ketchup', 'Mostarda'].includes(m)),
      total: Math.round(total() * 100) / 100, pagamento: E.pag,
      valor_pago: din ? valorPago() : null, troco: din ? Math.max(0, troco()) : null
    };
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

  $('#btnEnvio1').addEventListener('click', () => {
    if (!verificar()) return;
    E.numero = novoNumero();
    gravarNoPainel(registroPedido());
    let texto = mensagemPedido();
    if (E.modo === 'Entrega') {
      texto += '\n\n━━━━━━━━━━━━━━━━\n*PARA O MOTOBOY* — copie daqui para baixo\n━━━━━━━━━━━━━━━━\n\n' + mensagemEntrega();
    }
    abrirWhats(texto);
    ultimoEnviado = E.numero;
    zerarPedido();
  });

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
    $('#envioInfo').innerHTML = 'O pedido abre no WhatsApp do Leandro\'s já escrito. É só tocar em enviar.<br><small>Seus dados ficam salvos pelo Leandro\'s para entregar e acompanhar pedidos. <a href="privacidade.html">Saiba mais</a></small>';
    $('#envioOk').hidden = !(ultimoEnviado && !E.carrinho.length);
    $('#okNumero').textContent = ultimoEnviado ? '#' + ultimoEnviado : '';
    $('#btnNovo').hidden = !E.carrinho.length && !Object.values(E.form).some((v) => (v || '').trim());
  }

  // Salva o estado e atualiza a tela (soForm: só os campos de dados mudaram)
  function mudou(soForm) {
    salvar();
    if (soForm) { renderEnvio(); $('#falta').hidden = true; return; }
    renderTudo();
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
    const el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(tAviso); tAviso = setTimeout(() => el.classList.remove('on'), 1800);
  }

  montarCardapio();
  renderTudo();
  contornoBarra();
})();
