/* Aviso no site (Configurações > Aviso no site): a janela que abre para o cliente ao entrar no site.
   Também é usado pelo painel no "Ver como fica" (window.mostrarAvisoSite). */
(function () {
  var CSS = '.av-fundo{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:16px;background:rgba(20,20,20,.72);overflow:auto;animation:avIn .18s ease-out}' +
    '.av{width:min(420px,100%);margin:auto;background:#FFAA01;color:#141414;border-radius:24px;overflow:hidden;text-align:center;font-family:Montserrat,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}' +
    '.av__topo{background:#141414;padding:16px 20px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom-right-radius:60px}' +
    '.av__topo img{width:120px;max-width:45%;height:auto}' +
    '.av__desde{color:#FFAA01;text-align:center;line-height:1}' +
    '.av__desde b{display:block;font-family:Pacifico,cursive;font-weight:400;font-size:20px}' +
    '.av__desde strong{display:block;font-size:34px;font-weight:900;letter-spacing:-1px}' +
    '.av__desde small{display:block;color:#fff;font-size:10px;font-weight:700;margin-top:4px;line-height:1.2}' +
    '.av__corpo{padding:20px 22px 22px;display:grid;justify-items:center;gap:12px}' +
    '.av__selo{background:#141414;color:#FFAA01;font-weight:800;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;padding:8px 18px;border-radius:999px;transform:rotate(-2deg);box-shadow:3px 4px 0 rgba(0,0,0,.18);max-width:100%}' +
    '.av__tit{margin:0;font-weight:900;text-transform:uppercase;line-height:.95;overflow-wrap:anywhere}' +
    '.av__tit span{display:block;font-size:22px;letter-spacing:1px}' +
    '.av__tit em{display:block;font-style:normal;font-size:clamp(30px,12vw,52px);letter-spacing:-1px}' +
    '.av__tit em.av--longo{font-size:clamp(24px,8vw,36px)}' +
    '.av__dest{width:100%;box-sizing:border-box;background:#141414;color:#FFAA01;border-radius:18px;padding:16px 12px 14px;box-shadow:4px 5px 0 rgba(0,0,0,.18);overflow-wrap:anywhere}' +
    '.av__dest b{display:block;font-size:clamp(30px,11vw,46px);font-weight:900;line-height:1}' +
    '.av__dest b.av--longo{font-size:clamp(22px,7vw,30px)}' +
    '.av__dest b i{font-family:Pacifico,cursive;font-style:normal;font-weight:400;font-size:.52em;margin:0 8px;vertical-align:middle}' +
    '.av__dest small{display:block;color:#fff;font-size:17px;font-weight:800;letter-spacing:3px;margin-top:6px;text-transform:uppercase}' +
    '.av__msg{margin:2px 0 0;font-size:15px;font-weight:800;line-height:1.35;white-space:pre-line}' +
    '.av__msg2{margin:0;font-size:clamp(24px,8vw,32px);font-weight:900;line-height:1.05;overflow-wrap:anywhere}' +
    '.av__ok{width:100%;min-height:52px;border:0;border-radius:14px;background:#141414;color:#FFAA01;font-weight:900;font-size:17px;font-family:inherit;margin-top:4px;cursor:pointer}' +
    '.av__ok:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '.av__rodape{background:#141414;color:#FFAA01;font-size:12px;font-weight:700;display:flex;justify-content:space-around;gap:8px;flex-wrap:wrap;padding:10px 12px}' +
    '@keyframes avIn{from{opacity:0}to{opacity:1}}';

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linhas(t) { return String(t || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }

  // Monta a janela: no título e na mensagem a última linha sai grande; no destaque a primeira linha sai grande
  function html(d) {
    var tit = linhas(d.titulo), dest = linhas(d.destaque), msg = linhas(d.mensagem);
    var grande = tit.pop(), destG = dest.shift(), msgG = msg.pop();
    var h = '<div class="av" role="dialog" aria-modal="true" aria-label="' + esc(d.selo || 'Aviso') + '">' +
      '<div class="av__topo"><img src="logo-leandros.png" alt="Leandro\'s Lanches"><div class="av__desde"><b>Desde</b><strong>1993</strong><small>A fome bate,<br>o Leandro\'s resolve</small></div></div>' +
      '<div class="av__corpo">';
    if (d.selo && d.selo.trim()) h += '<span class="av__selo">' + esc(d.selo.trim()) + '</span>';
    if (grande) h += '<p class="av__tit">' + tit.map(function (l) { return '<span>' + esc(l) + '</span>'; }).join('') + '<em' + (grande.length > 11 ? ' class="av--longo"' : '') + '>' + esc(grande) + '</em></p>';
    if (destG) h += '<div class="av__dest"><b' + (destG.length > 9 ? ' class="av--longo"' : '') + '>' + esc(destG).replace(/ (a|e|até) /g, ' <i>$1</i> ') + '</b>' + dest.map(function (l) { return '<small>' + esc(l) + '</small>'; }).join('') + '</div>';
    if (msg.length) h += '<p class="av__msg">' + esc(msg.join('\n')) + '</p>';
    if (msgG) h += '<p class="av__msg2">' + esc(msgG) + '</p>';
    h += '<button type="button" class="av__ok">Entendi</button></div>' +
      '<div class="av__rodape"><span>@leandros_lanches</span><span>leandroslanches.com.br</span></div></div>';
    return h;
  }

  window.mostrarAvisoSite = function (d) {
    if (!document.getElementById('avCss')) { var s = document.createElement('style'); s.id = 'avCss'; s.textContent = CSS; document.head.appendChild(s); }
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
    if (!linhas(d.titulo).length && !linhas(d.destaque).length && !linhas(d.mensagem).length) return false;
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
