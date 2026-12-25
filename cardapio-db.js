/* Alterações do cardápio feitas no painel (Configurações > Cardápio).
   Ficam no banco e são aplicadas por cima do cardapio.js: o que não foi alterado lá continua vindo daqui do arquivo. */
(function () {
  // Guarda o cardápio do arquivo como veio (o editor do painel compara com ele)
  window.CARDAPIO_BASE = JSON.parse(JSON.stringify(CARDAPIO));
  window.ADICIONAIS_BASE = JSON.parse(JSON.stringify(ADICIONAIS));
  window.CARDAPIO_EDICAO = {};
  window.aplicarCardapio = function (d) {
    if (!d || typeof d !== 'object') return;
    const rem = new Set(d.removidos || []), mud = d.itens || {}, cats = d.cats || {};
    CARDAPIO.forEach(function (c) {
      if (cats[c.id]) Object.assign(c, cats[c.id]);
      const novos = (d.novos || []).filter(function (n) { return n && n.cat === c.id && n.item && n.item.id; }).map(function (n) { return n.item; });
      c.itens = c.itens.concat(novos)
        .filter(function (i) { return !rem.has(i.id); })
        .map(function (i) { return mud[i.id] ? Object.assign({}, i, mud[i.id]) : i; })
        .filter(function (i) { return (!i.oculto && !(i.faltaAte && new Date(i.faltaAte).getTime() > Date.now())) || window.CARDAPIO_COM_OCULTOS; }); // em falta: some até o fim da noite
      if (Array.isArray(d.ordem && d.ordem[c.id])) { // ordem dos itens na seção
        const pos = {}; d.ordem[c.id].forEach(function (id, k) { pos[id] = k; });
        c.itens.sort(function (a, b) { return (pos[a.id] != null ? pos[a.id] : 999) - (pos[b.id] != null ? pos[b.id] : 999); });
      }
    });
    if (Array.isArray(d.adicionais) && d.adicionais.length) ADICIONAIS.splice(0, ADICIONAIS.length, ...d.adicionais);
  };
  let pronto;
  try {
    const ctl = 'AbortController' in window ? new AbortController() : null;
    const tempo = setTimeout(function () { if (ctl) ctl.abort(); }, 2500);
    pronto = fetch(CONFIG.supabaseUrl + '/rest/v1/cardapio_edicao?select=dados&id=eq.true', {
      headers: { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey }, cache: 'no-store', signal: ctl ? ctl.signal : undefined
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      clearTimeout(tempo);
      const d = rows && rows[0] && rows[0].dados;
      if (d) { window.CARDAPIO_EDICAO = d; window.aplicarCardapio(d); }
    }).catch(function () { /* sem internet ou banco fora: usa o cardápio do arquivo */ });
  } catch (e) { pronto = Promise.resolve(); }
  window.cardapioPronto = pronto;
})();
