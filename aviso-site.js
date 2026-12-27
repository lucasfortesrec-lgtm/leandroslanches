/* Aviso no site (Configurações > Aviso no site): a janela que abre para o cliente ao entrar no site.
   Também é usado pelo painel no "Ver como fica" (window.mostrarAvisoSite). */
(function () {
  var CSS = '.av-fundo{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:16px;background:rgba(20,20,20,.72);overflow:auto;animation:avIn .18s ease-out}' +
    '@font-face{font-family:Pacifico;src:url(pacifico.woff2) format("woff2");font-display:swap}' +
    '.av{container-type:inline-size;box-sizing:border-box;width:min(420px,100%);margin:auto;background:#FFAA01;color:#141414;border-radius:24px;border:1.5px solid #FFAA01;overflow:hidden;text-align:center;font-family:Montserrat,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}' +
    '.av__topo{background:#141414;padding:16px 20px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom-right-radius:60px}' +
    '.av__topo{position:relative;overflow:hidden}.av__topo>*{position:relative;z-index:1}' +
    '.av__topo--img{display:block;padding:0;background:#FFAA01;border-radius:0}.av__topo--img img{display:block;width:100%;height:auto}' +
    '.av__desde{color:#FFAA01;text-align:center;line-height:1}' +
    '.av__desde b{display:block;font-family:Pacifico,cursive;font-weight:400;font-size:20px}' +
    '.av__desde strong{display:block;font-size:34px;font-weight:900;letter-spacing:-1px}' +
    '.av__desde small{display:block;color:#fff;font-size:10px;font-weight:700;margin-top:4px;line-height:1.2}' +
    '.av__corpo{padding:20px 22px 22px;display:grid;justify-items:center;gap:12px}' +
    '.av__selo{background:#141414;color:#FFAA01;font-weight:800;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;padding:8px 18px;border-radius:999px;transform:rotate(-2deg);box-shadow:3px 4px 0 rgba(0,0,0,.18);max-width:100%}' +
    '.av__tit{margin:0;font-weight:900;text-transform:uppercase;line-height:.95;overflow-wrap:break-word}' +
    '.av__tit span{display:block;font-size:22px;letter-spacing:1px}' +
    '.av__tit em{display:block;font-style:normal;font-size:clamp(28px,14cqw,52px);letter-spacing:-1px}' +
    '.av__tit em.av--longo{font-size:clamp(22px,9cqw,36px)}' +
    '.av__dest{width:100%;box-sizing:border-box;background:#141414;color:#FFAA01;border-radius:18px;padding:16px 12px 14px;box-shadow:4px 5px 0 rgba(0,0,0,.18);overflow-wrap:break-word}' +
    '.av__dest b{display:block;font-size:clamp(28px,12.5cqw,46px);font-weight:900;line-height:1}' +
    '.av__dest b.av--longo{font-size:clamp(20px,8cqw,30px)}' +
    '.av__dest b i{font-family:Pacifico,cursive;font-style:normal;font-weight:400;font-size:.52em;margin:0 8px;vertical-align:middle}' +
    '.av__dest small{display:block;color:#fff;font-size:17px;font-weight:800;letter-spacing:3px;margin-top:6px;text-transform:uppercase}' +
    '.av__msg{margin:2px 0 0;font-size:15px;font-weight:800;line-height:1.35;white-space:pre-line}' +
    '.av__msg2{margin:0;font-size:clamp(22px,8.5cqw,32px);font-weight:900;line-height:1.05;overflow-wrap:break-word}' +
    '.av__ok{width:100%;min-height:52px;border:0;border-radius:14px;background:#141414;color:#FFAA01;font-weight:900;font-size:17px;font-family:inherit;margin-top:4px;cursor:pointer}' +
    '.av__ok:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '.av__rodape{background:#141414;color:#FFAA01;font-size:12px;font-weight:700;display:flex;justify-content:space-around;gap:8px;flex-wrap:wrap;padding:10px 12px}' +
    '.av-ed{display:block;width:100%;box-sizing:border-box;margin:0;padding:2px 6px;border:2px dashed transparent;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:center;outline:none;text-transform:inherit;letter-spacing:inherit;line-height:1.05;resize:none;overflow:hidden}' +
    '.av-ed:hover{border-color:rgba(20,20,20,.35)}.av-ed:focus{border-color:#141414;background:rgba(255,255,255,.35)}' +
    '.av-ed::placeholder{color:rgba(20,20,20,.38);opacity:1}' +
    '.av__dest .av-ed:hover{border-color:rgba(255,170,1,.4)}.av__dest .av-ed:focus{border-color:#FFAA01;background:rgba(255,255,255,.08)}.av__dest .av-ed::placeholder{color:rgba(255,170,1,.35)}' +
    '.av__dest .av-ed--d2::placeholder{color:rgba(255,255,255,.35)}' +
    '.av-ed-selo{padding:4px 8px}.av-ed-selo .av-ed{color:#FFAA01;font-weight:800;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;width:260px;max-width:100%;padding:3px 6px}' +
    '.av-ed-selo .av-ed:hover{border-color:rgba(255,170,1,.4)}.av-ed-selo .av-ed:focus{border-color:#FFAA01;background:rgba(255,255,255,.08)}.av-ed-selo .av-ed::placeholder{color:rgba(255,170,1,.45)}' +
    '.av--editor .av__corpo{justify-items:stretch}.av--editor .av__corpo>*{min-width:0;max-width:100%}.av--editor .av-ed-selo{justify-self:center;box-sizing:border-box}.av-ed-selo .av-ed{max-width:100%}.av--editor .av__ok{justify-self:stretch}' +
    '.av--editor .av__tit{width:100%;display:grid;gap:2px}' +
    '.av-ed--t1{font-size:22px;font-weight:900;letter-spacing:1px;text-transform:uppercase}' +
    '.av-ed--t2{font-size:44px;font-weight:900;letter-spacing:-1px;text-transform:uppercase}' +
    '.av--editor .av__dest{display:grid;gap:4px}' +
    '.av-ed--d1{font-size:40px;font-weight:900;color:#FFAA01}' +
    '.av-ed--d2{font-size:17px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:#fff}' +
    '.av-ed--m1{font-size:15px;font-weight:800;line-height:1.35;min-height:30px}' +
    '.av-ed--m2{font-size:30px;font-weight:900}' +
    '.av-ed-ok{display:grid;place-items:center;cursor:default}' +
    '@keyframes avIn{from{opacity:0}to{opacity:1}}';

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linhas(t) { return String(t || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }

  // Monta a janela. Partes: selo; título (linha pequena + linha grande); destaque (quadro preto: número grande + linha pequena);
  // mensagem (texto normal + frase final grande). Parte vazia não aparece.
  function topo(tema) {
    // Cabeçalho pronto em imagem, igual às artes do Leandro's: padrão, Natal (gorro + árvore com presente) ou Ano Novo (fogos)
    tema = tema === 'natal' || tema === 'anonovo' ? tema : 'padrao';
    return '<div class="av__topo av__topo--img"><img src="topo-' + tema + '.webp?v=5" alt="Leandro\'s Lanches" width="840" height="264"></div>';
  }
  var RODAPE = '<div class="av__rodape"><span>@leandros_lanches</span><span>leandroslanches.com.br</span></div>';
  function txt(t) { return String(t || '').trim(); }
  function html(d) {
    var selo = txt(d.selo), t1 = linhas(d.titulo), t2 = txt(d.titulo_grande), d1 = txt(d.destaque), d2 = linhas(d.destaque_pequeno), m1 = linhas(d.mensagem), m2 = txt(d.mensagem_grande);
    var h = '<div class="av" role="dialog" aria-modal="true" aria-label="' + esc(selo || 'Aviso') + '">' + topo(d.tema) + '<div class="av__corpo">';
    if (selo) h += '<span class="av__selo">' + esc(selo) + '</span>';
    if (t1.length || t2) h += '<p class="av__tit">' + t1.map(function (l) { return '<span>' + esc(l) + '</span>'; }).join('') + (t2 ? '<em' + (t2.length > 11 ? ' class="av--longo"' : '') + '>' + esc(t2) + '</em>' : '') + '</p>';
    if (d1 || d2.length) h += '<div class="av__dest">' + (d1 ? '<b' + (d1.length > 9 ? ' class="av--longo"' : '') + '>' + esc(d1).replace(/ (a|e|até) /g, ' <i>$1</i> ') + '</b>' : '') + d2.map(function (l) { return '<small>' + esc(l) + '</small>'; }).join('') + '</div>';
    if (m1.length) h += '<p class="av__msg">' + esc(m1.join('\n')) + '</p>';
    if (m2) h += '<p class="av__msg2">' + esc(m2) + '</p>';
    return h + '<button type="button" class="av__ok">Entendi</button></div>' + RODAPE + '</div>';
  }
  // Editor do painel: a mesma janela, com cada parte virando um campo para escrever no lugar
  function editor(d) {
    var c = function (id, cls, ph, max, v) { return '<input id="' + id + '" class="av-ed ' + cls + '" data-livre autocomplete="off" maxlength="' + max + '" placeholder="' + ph + '" value="' + esc(v) + '" aria-label="' + ph + '">'; };
    return '<div class="av av--editor">' + topo(d.tema) + '<div class="av__corpo">' +
      '<span class="av__selo av-ed-selo">' + c('avSelo', '', 'Selo', 60, d.selo || '') + '</span>' +
      '<div class="av__tit">' + c('avT1', 'av-ed--t1', 'Linha de cima', 60, d.titulo || '') + c('avT2', 'av-ed--t2', 'Título', 60, d.titulo_grande || '') + '</div>' +
      '<div class="av__dest">' + c('avD1', 'av-ed--d1', 'Destaque', 40, d.destaque || '') + c('avD2', 'av-ed--d2', 'Linha de baixo', 60, d.destaque_pequeno || '') + '</div>' +
      '<textarea id="avM1" class="av-ed av-ed--m1" data-livre rows="1" maxlength="600" placeholder="Mensagem" aria-label="Mensagem">' + esc(d.mensagem || '') + '</textarea>' +
      c('avM2', 'av-ed--m2', 'Frase final', 80, d.mensagem_grande || '') +
      '<span class="av__ok av-ed-ok" aria-hidden="true">Entendi</span></div>' + RODAPE + '</div>';
  }

  function css() { if (!document.getElementById('avCss')) { var s = document.createElement('style'); s.id = 'avCss'; s.textContent = CSS; document.head.appendChild(s); } }
  window.avisoSiteHTML = function (d) { css(); return html(d); };
  window.avisoSiteEditor = function (d) { css(); return editor(d); };
  window.mostrarAvisoSite = function (d) {
    css();
    var velho = document.querySelector('.av-fundo'); if (velho) velho.remove();
    var volta = document.activeElement;
    var f = document.createElement('div'); f.className = 'av-fundo'; f.innerHTML = html(d);
    function fechar() { f.remove(); document.removeEventListener('keydown', tecla, true); try { if (volta) volta.focus(); } catch (e) {} }
    function tecla(e) { if (e.key === 'Escape') { e.preventDefault(); fechar(); } }
    f.querySelector('.av__ok').addEventListener('click', fechar);
    f.addEventListener('click', function (e) { if (e.target === f) fechar(); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(f);
    f.querySelector('.av__ok').focus({ preventScroll: true });
  };

  // Está valendo hoje? (as datas são dias: do início até o último dia, inclusive)
  function hoje() { var n = new Date(); return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); }
  window.avisoValendo = function (d) {
    if (!d || !d.ativo) return false;
    if (![d.titulo, d.titulo_grande, d.destaque, d.destaque_pequeno, d.mensagem, d.mensagem_grande].some(function (t) { return txt(t); })) return false;
    var h = hoje();
    if (d.inicio && h < d.inicio) return false;
    if (d.fim && h > d.fim) return false;
    return true;
  };

  // No site: busca o aviso e mostra (não aparece no painel nem no pedido de balcão, que abre o site dentro do painel)
  if (/painel/.test(location.pathname) || window.parent !== window || typeof CONFIG === 'undefined') return;
  try {
    fetch(CONFIG.supabaseUrl + '/rest/v1/aviso_site?select=*&id=eq.true', {
      headers: { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey }, cache: 'no-store'
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      var d = rows && rows[0];
      if (!window.avisoValendo(d)) return;
      var chave = 'avisoVisto:' + d.atualizado_em;
      if (d.frequencia !== 'sempre') { try { if (sessionStorage.getItem(chave)) return; sessionStorage.setItem(chave, '1'); } catch (e) {} }
      var abrir = function () { setTimeout(function () { window.mostrarAvisoSite(d); }, 400); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', abrir); else abrir();
    }).catch(function () { /* sem internet: sem aviso */ });
  } catch (e) { /* navegador antigo */ }
})();
