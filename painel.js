/* Painel do Leandro's Lanches — login, métricas, pedidos, balcão, clientes e exportação */
(function () {
  'use strict';

  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const n0 = (v) => Number(v || 0);
  const TZ = 'America/Sao_Paulo';
  const dataBR = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: TZ });
  const horaBR = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  // Hora em que a noite de trabalho termina (definida pelo administrador em Usuários): um pedido de 0h20 conta na noite anterior
  let virada = 2;
  const noite = (t) => new Date(new Date(t) - virada * 36e5);
  const diaSemana = (iso) => noite(iso).toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'short' }).replace('.', '');
  const horaNum = (iso) => Number(new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, hour: '2-digit', hour12: false }));
  const telFmt = (t) => {
    const d = String(t || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return d;
  };
  const recebTxt = (p) => (p.recebimento === 'Mesa' ? 'Mesa' + (p.mesa ? ' ' + p.mesa : '') : p.recebimento);
  const ehMensal = (p) => p && p.recebimento === 'Mensalista';
  const ehConta = (p) => p && (p.recebimento === 'Mesa' || ehMensal(p)); // mesa e mensalista: conta que vai somando
  const nomeMesa = (p) => (ehMensal(p) ? 'Mensalista' + (p.cliente_nome && p.cliente_nome !== 'NÃO INFORMADO' ? ' · ' + p.cliente_nome : '') : p.recebimento === 'Mesa' ? (p.mesa ? 'Mesa ' + p.mesa : 'Mesa') : 'Pedido #' + p.numero);
  // Mensalistas aparecem só no filtro "Mensalistas" de Pedidos (depois de pagos, o valor entra no faturamento)
  const semMensal = (lista) => (filtro.oris.has('mensal') ? lista : lista.filter((p) => !ehMensal(p)));
  const chaveTel = (t) => String(t || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const nomeItem = (it) => it.nome + (it.variante ? ' (' + it.variante + ')' : '');
  const endereco = (p) => [p.rua && (p.rua + (p.numero_end ? ', ' + p.numero_end : '')), p.complemento, p.bairro].filter(Boolean).join(' — ');
  const mapa = (p) => (p.rua ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([p.rua + ' ' + (p.numero_end || ''), p.bairro, CONFIG.cidade].filter(Boolean).join(', ')) : '');
  // Molhos com a quantidade de maionese; pagamento com a divisão por forma
  const molhosTxt = (p) => (p.molhos || []).map((m) => (m === 'Maionese caseira' && p.maionese_qtd > 1 ? m + ' (' + p.maionese_qtd + ')' : m))
    .concat(String(p.criado_em || '') >= '2026-12-20T17:30' && (p.molhos || []).includes('Maionese caseira') ? ['Ketchup', 'Mostarda'].filter((m) => !(p.molhos || []).includes(m)).map((m) => 'SEM ' + m.toUpperCase()) : []).join(', ');
  // Molhos que o cliente pediu para tirar (ketchup e mostarda vêm em todo lanche): vai na via da cozinha
  const molhosSem = (p) => (String(p.criado_em || '') >= '2026-12-20T17:30' && (p.molhos || []).includes('Maionese caseira') ? ['Ketchup', 'Mostarda'].filter((m) => !(p.molhos || []).includes(m)) : []);
  const ehBebida = (it) => { if (it.id === 'bebidas_div') return true; const c = (typeof CARDAPIO !== 'undefined' ? CARDAPIO : []).find((k) => k.itens.some((i) => i.id === it.id)); if (!c) return false; const i = c.itens.find((x) => x.id === it.id); return c.id === 'bebidas' || !!i.bebida; };
  // Lanche (não é bebida, doce, maionese extra nem valor extra): é nele que vão os molhos
  const ehLanche = (it) => { const c = (typeof CARDAPIO !== 'undefined' ? CARDAPIO : []).find((k) => k.itens.some((i) => i.id === it.id)); if (!c) return false; const i = c.itens.find((x) => x.id === it.id); return c.id !== 'bebidas' && c.id !== 'doces' && !i.bebida && !i.doce; };
  const formasDe = (p) => (Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos.map((x) => x.forma) : String(p.pagamento || '').split(' + ').filter(Boolean));
  const pagTxt = (p) => (Array.isArray(p.pagamentos) && p.pagamentos.length > 1
    ? p.pagamentos.map((x) => x.forma + ' ' + brl(x.valor)).join(' + ') : (p.pagamento || ''));
  const personalizacao = (it) => [it.completo ? '' : (it.sem && it.sem.length ? 'Sem: ' + it.sem.join(', ').toLowerCase() : it.ingredientes ? 'Só com: ' + it.ingredientes.join(', ').toLowerCase() : ''), it.obs ? 'Obs.: ' + it.obs : ''].filter(Boolean).join(' · ');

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
  maquininha('[data-dinheiro]');

  // Liga/desliga e caixinhas: só muda clicando na própria chave/caixa, nunca no texto ou no espaço vazio ao lado.
  document.addEventListener('click', (e) => {
    const lb = e.target.closest && e.target.closest('label');
    if (!lb || e.target.matches('input')) return;
    if (lb.querySelector('input[type=checkbox], input[type=radio]')) e.preventDefault();
  }, true);
  document.addEventListener('input', (e) => { const i = e.target; if (i.matches && i.matches('[data-dinheiro]')) i.value = mascaraDinheiro(i.value); }, true);
  document.addEventListener('focusout', (e) => {
    const i = e.target;
    if (!i.matches || !i.matches('[data-dinheiro]')) return;
    const v = mascaraDinheiro(i.value, true);
    if (v !== i.value) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }
  });

  // Aviso rápido: aparece e some sozinho em poucos segundos (sem botão)
  let tRapido;
  function avisoRapido(t) {
    let el = document.getElementById('avisoRapido');
    if (!el) { el = document.createElement('div'); el.id = 'avisoRapido'; el.className = 'aviso-rapido'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.classList.add('on');
    clearTimeout(tRapido); tRapido = setTimeout(() => el.classList.remove('on'), 2200);
  }
  function aviso(t, tipo) { if (window.popAviso) window.popAviso(t, tipo); else setTimeout(() => aviso(t, tipo), 50); } // todo aviso abre a janela (fecha no Entendi)

  // ---------- Supabase ----------
  if (!window.supabase || !CONFIG.supabaseUrl || !CONFIG.supabaseKey) {
    document.body.innerHTML = '<p style="padding:24px;font:600 16px system-ui">Painel ainda não configurado: falta o endereço do banco de dados em cardapio.js.</p>';
    return;
  }
  const sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });

  document.querySelectorAll('[data-olho]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.preventDefault();
    const i = b.parentElement.querySelector('input');
    const ver = i.type === 'password';
    i.type = ver ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(ver));
    b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
    i.focus();
  }));

  const telas = { login: $('#telaLogin'), senha: $('#telaSenha'), app: $('#telaApp') };
  const mostrar = (nome) => Object.entries(telas).forEach(([k, el]) => { el.hidden = k !== nome; });

  let sessao = null, canal = null, souAdmin = false;

  async function entrouComSessao(s) {
    sessao = s;
    const { data, error } = await sb.from('equipe').select('nome, admin').eq('user_id', s.user.id).maybeSingle();
    if (error || !data) {
      await sb.auth.signOut();
      erroLogin('Este usuário não tem acesso ao painel. Fale com o administrador.');
      mostrar('login');
      return;
    }
    $('#userEmail').textContent = $('#userEmailCel').textContent = s.user.email;
    souAdmin = !!data.admin;
    filtro.pers = new Set(['hoje']); filtro.oris = new Set(); chavePeriodo(); filtro.busca = ''; achados.clear(); // conta comum: só os pedidos do dia
    aplicarPerms();
    temSenhaSens = false; await Promise.all([conferirAcesso(), lerVirada().catch(() => {})]);
    document.querySelectorAll('[data-rota="configuracoes"]').forEach((a) => { a.hidden = !podeSite(); });
    diaTela = diaEquipe();
    mostrar('app');
    ouvirPedidosNovos();
    rotear();
  }
  function erroLogin(t) { const e = $('#loginErro'); e.textContent = t; e.hidden = !t; }

  $('#formLogin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erroLogin('');
    const b = $('#btnEntrar'); b.disabled = true; b.textContent = 'Entrando…';
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginSenha').value });
    b.disabled = false; b.textContent = 'Entrar';
    if (error) return erroLogin('E-mail ou senha incorretos.');
    entrouComSessao(data.session);
  });
  $('#btnEsqueci').addEventListener('click', async () => {
    const email = $('#loginEmail').value.trim();
    if (!email) return erroLogin('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
    await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    erroLogin('');
    aviso('Se o e-mail estiver cadastrado, chega um link para criar uma nova senha.');
  });
  $('#formSenha').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const { error } = await sb.auth.updateUser({ password: $('#novaSenha').value });
    const e = $('#senhaErro');
    if (error) { e.textContent = 'Não foi possível salvar: ' + error.message; e.hidden = false; return; }
    aviso('Senha salva.');
    const { data } = await sb.auth.getSession();
    if (data.session) entrouComSessao(data.session); else mostrar('login');
  });
  // Impressora (computador) e "Mais" (celular): abrem no toque e fecham ao tocar fora ou trocar de tela
  const MENUS = [['#btnImp', '#caixaImp'], ['#btnMais', '#caixaMais']];
  // Tocar na aba Pedidos (menu de cima ou do celular) sempre começa em "Hoje" e "Todos"
  document.querySelectorAll('a[data-rota="pedidos"]').forEach((a) => a.addEventListener('click', () => {
    filtro.pers = new Set(['hoje']); filtro.oris = new Set(); chavePeriodo();
    if (location.hash === '#/pedidos') rotear(); // já estava em Pedidos: redesenha com o filtro novo
  }));
  function fecharMenus(menos) {
    MENUS.forEach(([b, c]) => { if (c !== menos) { $(c).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
  }
  MENUS.forEach(([b, c]) => $(b).addEventListener('click', () => {
    const abrir = $(c).hidden; fecharMenus(); $(c).hidden = !abrir; $(b).setAttribute('aria-expanded', String(abrir));
  }));
  document.addEventListener('click', (e) => { if (!e.target.closest('#btnImp, #caixaImp, #btnMais, #caixaMais')) fecharMenus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenus(); });

  $('#btnSairMais').addEventListener('click', () => $('#btnSair').click());
  $('#btnSair').addEventListener('click', async () => {
    libUser = null;
    if (canal) { sb.removeChannel(canal); canal = null; }
    await sb.auth.signOut();
    sessao = null; cache = {}; achados.clear();
    mostrar('login');
  });

  sb.auth.onAuthStateChange((evento) => { if (evento === 'PASSWORD_RECOVERY') mostrar('senha'); });
  (async () => {
    if (/type=(recovery|invite)/.test(location.hash)) { mostrar('senha'); return; }
    const { data } = await sb.auth.getSession();
    if (data.session) entrouComSessao(data.session); else mostrar('login');
  })();

  // ---------- Dados ----------
  let cache = {};
  const PERIODOS = { hoje: 'Hoje', ontem: 'Ontem', '7': '7 dias', '30': '30 dias', mes: 'Este mês', periodo: 'Período', tudo: 'Total' };
  // Filtros com várias escolhas: toque para marcar ou desmarcar. Períodos e origens marcados somam (ex.: Hoje + Ontem; Mesas + Mensalistas)
  const filtro = { pers: new Set(['hoje']), oris: new Set(), de: '', ate: '', busca: '', periodo: 'hoje', manual: false }; // manual: a pessoa escolheu o período
  const diaNoite = (t) => noite(t).toLocaleDateString('en-CA', { timeZone: TZ }); // AAAA-MM-DD da noite de trabalho
  const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function faixas() { // cada período marcado vira um intervalo de noites [de, até]
    if (filtro.pers.has('tudo')) return null;
    const hoje = diaNoite(Date.now()), f = [];
    filtro.pers.forEach((k) => {
      if (k === 'hoje') f.push([hoje, hoje]);
      else if (k === 'ontem') f.push([somaDias(hoje, -1), somaDias(hoje, -1)]);
      else if (k === '7') f.push([somaDias(hoje, -6), hoje]);
      else if (k === '30') f.push([somaDias(hoje, -29), hoje]);
      else if (k === 'mes') f.push([hoje.slice(0, 8) + '01', hoje]);
      else if (k === 'periodo' && filtro.de) f.push([filtro.de, filtro.ate || filtro.de].sort());
    });
    return f.length ? f : null;
  }
  const inicioNoite = (iso) => new Date(Date.parse(iso + 'T00:00:00-03:00') + virada * 36e5);
  function inicioPeriodo() { const f = faixas(); return f ? inicioNoite(f.map((x) => x[0]).sort()[0]) : null; }
  const noPeriodo = (p) => { const f = faixas(); if (!f) return true; const d = diaNoite(p.criado_em); return f.some(([a, b]) => d >= a && d <= b); };
  // Chave do filtro (para guardar o que já foi carregado) e o nome do período na tela
  function chavePeriodo() { filtro.periodo = filtro.pers.has('tudo') ? 'tudo' : [...filtro.pers].sort().join('+') + (filtro.pers.has('periodo') ? ':' + filtro.de + ':' + filtro.ate : ''); return filtro.periodo; }
  const brCurto = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
  function rotuloPeriodo() {
    return ['hoje', 'ontem', '7', '30', 'mes', 'periodo', 'tudo'].filter((k) => filtro.pers.has(k))
      .map((k) => (k === 'periodo' ? (filtro.de ? brCurto(filtro.de) + (filtro.ate && filtro.ate !== filtro.de ? ' a ' + brCurto(filtro.ate) : '') : 'Período') : PERIODOS[k])).join(' + ') || 'Total';
  }
  async function carregar(per, forcar) {
    if (cache[per] && !forcar) return cache[per];
    const f = per !== 'tudo' ? faixas() : null; // conta comum: o banco devolve só esta noite e a anterior
    const ini = f ? inicioNoite(f.map((x) => x[0]).sort()[0]) : null, fim = f ? inicioNoite(somaDias(f.map((x) => x[1]).sort().pop(), 1)) : null;
    let todos = [], de = 0;
    for (;;) {
      let q = sb.from('pedidos').select('*').order('criado_em', { ascending: false }).range(de, de + 999);
      if (ini) q = q.gte('criado_em', ini.toISOString()).lt('criado_em', fim.toISOString());
      const { data, error } = await q;
      if (error) throw error;
      todos = todos.concat(data.filter((p) => !p.aberto)); // comanda de mesa só entra nas contas depois de fechada
      if (data.length < 1000) break;
      de += 1000;
    }
    if (f) todos = todos.filter(noPeriodo); // períodos marcados que não se encostam (ex.: Ontem + Este mês)
    cache[per] = todos;
    return todos;
  }
  // Conta comum: pedidos de outras datas só pelo número completo, um por vez (a regra fica no banco, em buscar_pedido)
  const achados = new Map();
  const codigoCompleto = (t) => { const c = String(t || '').trim().replace(/^#/, '').toUpperCase(); return /^(\d{4}-B?\d{3}|SIM-\d{3})$/.test(c) ? c : ''; };
  async function buscarPorCodigo(cod) {
    const { data, error } = await sb.rpc('buscar_pedido', { codigo: cod });
    if (error) throw error;
    (data || []).forEach((p) => achados.set(p.id, p));
    return data || [];
  }
  // ---------- O que o usuário comum pode ver e fazer (o administrador escolhe em Configurações) ----------
  const PERMS = [
    ['Abas', 'inicio', 'Visão geral', 'Faturamento, gráficos e números do período', false],
    ['Abas', 'pedidos', 'Pedidos', 'Lista de pedidos e comandas', true],
    ['Abas', 'clientes', 'Clientes', 'Lista e página de cada cliente', false],
    ['Abas', 'exportar', 'Planilha', 'Exportar a planilha dos pedidos', false],
    ['Abas', 'ontem', 'Pedidos de ontem', 'Ver também os pedidos da noite anterior (sem isso, só os de hoje)', false],
    ['Pedidos', 'balcao', 'Fazer Pedido', 'Lançar pedidos novos pelo painel', true],
    ['Pedidos', 'acrescentar', 'Adicionar itens', 'Acrescentar itens numa comanda aberta', true],
    ['Pedidos', 'editar', 'Editar pedidos', 'Mudar itens, cliente e pagamento de um pedido', true],
    ['Pedidos', 'fechar', 'Fechar contas', 'Receber o pagamento e fechar pedidos e mesas (Pagar tudo e Pagar por consumo)', true],
    ['Pedidos', 'zerar', 'Zerar pagamentos', 'Zerar os pagamentos por consumo de uma comanda', false],
    ['Pedidos', 'cancelar', 'Cancelar pedidos', 'Cancelar mesa, conta ou pedido (apaga o pedido)', false],
    ['Pedidos', 'excluirVarios', 'Excluir vários pedidos', 'Botão "Excluir pedidos" para apagar vários de uma vez', false],
    ['Pedidos', 'caixa', 'Caixa', 'Abrir, acompanhar e fechar o caixa (sangria e reforço)', true],
    ['Pedidos', 'resumo', 'Resumo da noite', 'Imprimir o resumo (os valores continuam pedindo a senha de dados sensíveis)', false],
    ['Clientes', 'clientesEditar', 'Editar e juntar clientes', 'Editar dados, juntar repetidos e excluir clientes', false]
  ];
  let perms = {}, permsPadrao = {};
  // valor de uma permissão num conjunto (o que não estiver marcado usa o de fábrica)
  const valorPerm = (conj, k) => { const d = PERMS.find((x) => x[1] === k); return k in conj ? !!conj[k] : d ? d[4] : true; };
  const pode = (k) => { if (souAdmin) return true; const d = PERMS.find((x) => x[1] === k); return k in perms ? !!perms[k] : d ? d[4] : true; };
  // Esconde no painel o que o comum não pode: todo elemento com data-perm="chave" some (body.sem-chave)
  function aplicarPerms() {
    PERMS.forEach(([, k]) => document.body.classList.toggle('sem-' + k, !pode(k)));
  }
  // Horário da virada, guardado no banco (o mesmo que inicio_do_dia() usa)
  async function lerVirada() {
    const { data, error } = await sb.from('config_painel').select('virada_hora, permissoes').maybeSingle();
    if (!error && data) {
      permsPadrao = data.permissoes || {}; perms = permsPadrao;
      // usuário comum: o administrador pode ter escolhido permissões só para ele
      if (!souAdmin) { const r = await sb.rpc('minhas_permissoes').catch(() => ({})); if (r && !r.error && r.data) perms = r.data; }
      aplicarPerms();
    }
    if (error || !data || data.virada_hora === virada) return false;
    virada = data.virada_hora;
    return true;
  }
  // Na virada, ou se o horário mudar em outro aparelho, as listas recomeçam sem interromper um pedido em andamento
  const diaEquipe = () => dataBR(noite(Date.now()));
  let diaTela = diaEquipe();
  let voltas = 0;
  setInterval(async () => {
    const mudou = sessao && ++voltas % 15 === 0 && await lerVirada().catch(() => false); // a cada 5 minutos
    const d = diaEquipe();
    if (d === diaTela && !mudou) return;
    diaTela = d;
    if (!sessao) return;
    cache = {}; achados.clear();
    if (/^#\/(|pedidos|clientes|exportar)$/.test(location.hash || '#/')) rotear();
  }, 20000);
  // Comandas de mesa em aberto, da mais antiga para a mais nova (não dependem do período)
  async function carregarAbertos() {
    if (cache.abertos) return cache.abertos;
    const { data, error } = await sb.from('pedidos').select('*').eq('aberto', true).order('criado_em', { ascending: true });
    if (error) throw error;
    cache.abertos = data;
    return data;
  }
  const casaOrigem = { mesa: (p) => p.recebimento === 'Mesa', mensal: ehMensal, site: (p) => p.origem === 'site', balcao: (p) => p.origem === 'balcao' };
  const porOrigem = (lista) => (!filtro.oris.size ? lista : lista.filter((p) => [...filtro.oris].some((k) => casaOrigem[k](p))));

  // Pedidos deste painel ainda sendo salvos: a impressão espera a tela do pedido receber a resposta,
  // porque a janela de impressão do Chrome congela a página enquanto está aberta
  const salvando = new Map();
  const viasEscolhidas = new Map(); // vias marcadas no Fazer Pedido deste painel, por número do pedido
  function ouvirPedidosNovos() {
    if (canal) return;
    canal = sb.channel('pedidos-novos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, (msg) => {
        cache = {};
        const p = msg.new || {};
        const noVaral = /^#\/(|pedidos)$/.test(location.hash || '#/');
        // Pedido de simulação (SIM-): atualiza a tela sem avisar nem imprimir
        if (/^SIM-/.test(p.numero || '')) {
          clearTimeout(ouvirPedidosNovos.t);
          if (noVaral) ouvirPedidosNovos.t = setTimeout(rotear, 700);
          return;
        }
        if (msg.eventType === 'DELETE') { if (noVaral) rotear(); return; }
        // Comanda alterada ou fechada em outro aparelho: atualiza o varal e a mesa que estiver na tela
        if (msg.eventType === 'UPDATE') {
          if (noVaral) rotear();
          else if (mesaTela && location.hash === '#/pedido/' + p.id && mesaTela.id === p.id && (!p.aberto || n0(p.total) !== mesaTela.total || n0(p.pago_parcial) !== mesaTela.pago)) rotear();
          return;
        }
        aviso(p.aberto && ehConta(p) ? nomeMesa(p) + ' aberta — ' + brl(p.total) : 'Novo pedido ' + (p.numero ? '#' + p.numero : '') + (p.origem === 'balcao' ? ' (balcão)' : ' pelo site') + ' — ' + brl(p.total));
        // Automática: as vias escolhidas para a origem do pedido (site ou painel)
        // Pedido feito neste painel: exatamente o que foi marcado antes de registrar, mesmo com a automática desligada
        const marcadas = p.origem === 'balcao' ? viasEscolhidas.get(p.numero) : null;
        viasEscolhidas.delete(p.numero);
        const vias = marcadas || (autoLigada() ? viasAuto(p.origem) : []);
        if (vias.length && p.id && !jaImpresso(p.id)) (salvando.get(p.numero) || Promise.resolve()).then(() => imprimir(p, vias));
        if (noVaral) rotear();
      })
      .subscribe();
  }

  // ---------- Dados sensíveis (faturamento, valores): ocultos até digitar a senha definida pelo administrador ----------
  // A liberação fica só na memória desta página: ao abrir ou recarregar o painel, os dados voltam a ficar ocultos.
  const LIB_KEY = 'll_sensivel_liberado';
  let libUser = null;
  try { localStorage.removeItem(LIB_KEY); } catch (e) { /* limpa a liberação antiga, que ficava salva */ }
  const CADEADO = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';
  // Quem pode ver: administradores e quem recebeu do administrador uma senha de dados sensíveis.
  // Para os demais, as somas em dinheiro nem aparecem (o valor de cada pedido continua, para atender e cobrar).
  let temSenhaSens = false;
  async function conferirAcesso() {
    const { data, error } = await sb.rpc('senha_sensivel_definida');
    if (!error) temSenhaSens = !!data;
    if (!podeVer()) libUser = null;
    return !error;
  }
  const podeVer = () => souAdmin || temSenhaSens;
  const liberado = () => !!sessao && libUser === sessao.user.id && podeVer();
  // Cartão de valor: some para quem não pode ver; para quem pode, fica oculto até liberar na Visão geral
  const kpiSensivel = (nome, valor) => (podeVer() ? `<div class="card${liberado() ? '' : ' card--oculto'}"${liberado() ? ' data-ocultar tabindex="0" role="button"' : ' data-desbloquear tabindex="0" role="button" aria-label="' + nome + ' oculto. Toque para liberar os dados sensíveis"'}><div class="kpi__nome">${nome}</div><div class="kpi__valor${liberado() ? '' : ' kpi__valor--oculto'}">${liberado() ? valor : 'R$ ••••'}</div></div>` : '');
  // Tocar em qualquer valor oculto pede a senha uma vez; liberada, a tela redesenha e todos os valores ocultos se abrem juntos
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-desbloquear]');
    if (!t || e.target.closest('a') || !sessao || liberado()) return;
    pedirSenhaSensivel();
  });
  // Do mesmo jeito: tocar num valor aberto oculta todos de novo
  const ocultarTudo = () => { libUser = null; rotear(); };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ocultar]') || e.target.closest('a') || !sessao || !liberado()) return;
    ocultarTudo();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-ocultar]') && liberado()) { e.preventDefault(); ocultarTudo(); }
  });
  function ligarSensiveis(raiz) {
    raiz.querySelectorAll('[data-desbloquear]').forEach((c) => {
      c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pedirSenhaSensivel(); } });
    });
    raiz.querySelectorAll('[data-bloquear]').forEach((b) => b.addEventListener('click', () => {
      libUser = null;
      rotear();
    }));
  }
  // Sem opções, libera os valores do painel; com "aprovada", só executa a ação (a planilha pede a senha a cada download)
  async function pedirSenhaSensivel({ titulo = 'Dados protegidos', botao = 'Liberar', aprovada } = {}) {
    const aprovar = aprovada || (() => { libUser = sessao.user.id; rotear(); });
    if ($('#senhaSens')) return;
    if (!(await conferirAcesso())) return aviso('Não foi possível conferir agora. Tente de novo.');
    if (!podeVer()) return aprovada ? aviso('Você não tem senha de dados sensíveis. Peça ao administrador.') : rotear();
    if (!temSenhaSens) return aprovar(); // administrador sem senha criada
    if ($('#senhaSens')) return;
    const fundo = document.createElement('div');
    fundo.className = 'trava'; fundo.id = 'senhaSens';
    fundo.innerHTML = `<form class="trava__card" role="dialog" aria-modal="true" aria-labelledby="travaTit">
        <button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <div class="trava__icone">${CADEADO}</div>
        <h2 id="travaTit">${titulo}</h2>
        <label class="campo" for="travaSenha">Senha de dados sensíveis<span class="senha"><input type="password" id="travaSenha" autocomplete="off" required><button type="button" class="olho" data-olho aria-label="Mostrar senha" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path class="olho__risco" d="M3 3l18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></span></label>
        <p class="trava__erro" id="travaErro" role="alert" hidden></p>
        <button class="btn btn--amarelo" id="travaOk">${botao}</button>
      </form>`;
    document.body.appendChild(fundo);
    const fechar = () => fundo.remove();
    fundo.addEventListener('click', (e) => { if (e.target === fundo || e.target.closest('.trava__x')) fechar(); });
    fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
    const olho = fundo.querySelector('[data-olho]'), inp = $('#travaSenha'), err = $('#travaErro'), ok = $('#travaOk');
    olho.addEventListener('click', () => { const ver = inp.type === 'password'; inp.type = ver ? 'text' : 'password'; olho.setAttribute('aria-pressed', String(ver)); olho.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha'); });
    inp.focus();
    fundo.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      ok.disabled = true; ok.textContent = 'Conferindo…'; err.hidden = true;
      const { data, error } = await sb.rpc('conferir_senha_sensivel', { senha: inp.value });
      ok.disabled = false; ok.textContent = botao;
      if (error || !data) { err.hidden = false; err.textContent = error ? 'Não foi possível conferir agora. Tente de novo.' : 'Senha incorreta.'; inp.select(); return; }
      fechar(); aprovar();
    });
  }

  // ---------- Métricas ----------
  function contar(lista, chave, peso) {
    const m = new Map();
    lista.forEach((x) => { const k = chave(x); if (k == null || k === '') return; m.set(k, (m.get(k) || 0) + (peso ? peso(x) : 1)); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }
  // Chave do cliente: o telefone; sem telefone, o nome (NÃO INFORMADO sem telefone fica tudo junto)
  const tituloTxt = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').map((w, i) => (i && /^(de|da|do|das|dos|e|di|du|del)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  // Endereço da página do cliente (telefone; sem telefone, o nome). Sem nome e sem telefone: não tem cadastro
  const linkCliente = (p) => { const t = chaveTel(p.cliente_tel); return t ? '#/cliente/' + t : temNome(p.cliente_nome) ? '#/cliente/' + chaveNome(p.cliente_nome) : ''; };
  const btnCliente = (p, cls) => { const h = linkCliente(p); return h ? `<a class="btn ${cls || ''}" data-perm="clientes" href="${h}">${svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>')}Ver cliente</a>` : ''; };
  // Cor do troco: falta = vermelho · troco = amarelo · valor certo = verde
  const corTroco = (el, rec, d) => { el.classList.remove('troco--falta', 'troco--mais', 'troco--exato'); el.classList.add(rec && d < 0 ? 'troco--falta' : rec && d > 0 ? 'troco--mais' : 'troco--exato'); };
  const nomeChave = (n) => semAcento(n).replace(/\s+/g, ' ').trim();
  const temNome = (n) => { const k = nomeChave(n); return !!k && k !== 'nao informado'; };
  const chaveNome = (n) => 'n-' + nomeChave(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const semTel = (k) => !/^\d+$/.test(k);
  function chavesClientes(lista) {
    // Pedido sem telefone cujo nome é igual ao de UM único cliente com telefone: é a mesma pessoa
    const tels = new Map();
    lista.forEach((p) => { const t = chaveTel(p.cliente_tel), k = nomeChave(p.cliente_nome); if (t && temNome(p.cliente_nome)) { if (!tels.has(k)) tels.set(k, new Set()); tels.get(k).add(t); } });
    return (p) => {
      const t = chaveTel(p.cliente_tel);
      if (t) return t;
      if (!temNome(p.cliente_nome)) return 'sem-telefone';
      const k = nomeChave(p.cliente_nome), achou = tels.get(k);
      return achou && achou.size === 1 ? [...achou][0] : chaveNome(p.cliente_nome); // nome igual a um único cliente com telefone: junta sozinho
    };
  }
  function clientesDe(lista) {
    const m = new Map(), chave = chavesClientes(lista);
    lista.slice().sort((a, b) => a.criado_em.localeCompare(b.criado_em)).forEach((p) => {
      const k = chave(p);
      const c = m.get(k) || { tel: k, nome: '', pedidos: [], gasto: 0 };
      c.nome = k === 'sem-telefone' ? 'NÃO INFORMADO' : (temNome(p.cliente_nome) ? p.cliente_nome : c.nome || 'NÃO INFORMADO'); c.pedidos.push(p); c.gasto += n0(p.total);
      if (p.bairro) c.bairro = p.bairro;
      if (p.rua) c.ultimoEnd = p;
      m.set(k, c);
    });
    return [...m.values()].map((c) => {
      const itens = contar([].concat(...c.pedidos.map((p) => p.itens)), (it) => nomeItem(it), (it) => it.qtd);
      return Object.assign(c, { qtd: c.pedidos.length, primeiro: c.pedidos[0].criado_em, ultimo: c.pedidos[c.pedidos.length - 1].criado_em, fav: itens[0] ? itens[0][0] : '', itens });
    }).sort((a, b) => b.qtd - a.qtd || b.gasto - a.gasto);
  }
  const itensDe = (lista) => [].concat(...lista.map((p) => (p.itens || []).map((it) => Object.assign({ _p: p }, it))));

  function barras(pares, sufixo, max) {
    if (!pares.length) return '<p class="vazio">Sem dados no período.</p>';
    const topo = max || pares[0][1] || 1;
    return '<div class="barras">' + pares.map(([nome, v]) => `<div class="barra"><div class="barra__top"><span>${esc(nome)}</span><span>${esc(v)}${sufixo || ''}</span></div><div class="barra__trilho"><div class="barra__cheio" style="width:${Math.max(2, Math.round(v / topo * 100))}%"></div></div></div>`).join('') + '</div>';
  }
  function colunas(pares) {
    const max = Math.max(1, ...pares.map((p) => p[1]));
    const soma = pares.reduce((a, p) => a + p[1], 0) || 1;
    return '<div class="colunas">' + pares.map(([nome, v]) => `<div class="coluna"><b data-dica="${v} ${v === 1 ? 'pedido' : 'pedidos'} · ${Math.round(v / soma * 100)}%">${v || ''}</b><div class="coluna__barra${v === max && v ? ' pico' : ''}" style="height:calc(var(--alt, 130px) * ${(v / max).toFixed(3)})"></div><span>${esc(nome)}</span></div>`).join('') + '</div>';
  }
  function filtrosHTML(comResumo, comSelecao) {
    const hoje = diaNoite(Date.now());
    return `${`<div class="pilulas" role="group" aria-label="Período">${(souAdmin ? ['hoje', 'ontem', '7', '30', 'mes', 'periodo', 'tudo'] : pode('ontem') ? ['hoje', 'ontem'] : ['hoje']).map((k) => `<button type="button" class="pilula" data-per="${k}" aria-pressed="${filtro.pers.has(k)}">${PERIODOS[k]}</button>`).join('')}</div>
      ${filtro.pers.has('periodo') ? `<div class="filtro-datas"><label>De<input type="date" data-pdata="de" value="${filtro.de}" max="${hoje}"></label><label>Até<input type="date" data-pdata="ate" value="${filtro.ate}" max="${hoje}"></label></div>` : ''}`}
      <div class="pilulas" role="group" aria-label="Origem (toque para marcar ou desmarcar)">${[['todos', 'Todos'], ['mesa', 'Mesas'], ['mensal', 'Mensalistas'], ['site', 'Só site'], ['balcao', 'Só balcão']].map(([k, v]) => `<button type="button" class="pilula" data-ori="${k}" aria-pressed="${k === 'todos' ? !filtro.oris.size : filtro.oris.has(k)}">${v}</button>`).join('')}</div>
      ${comResumo && podeVer() && pode('resumo') ? `<button type="button" class="btn btn--preto btn--resumo" data-resumo>${IC.imp}Resumo da noite</button>` : ''}${comSelecao && pode('exportar') ? `<a class="btn btn--preto btn--resumo btn--planilha" href="#/exportar">${svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>')}Planilha</a>` : ''}${comSelecao && pode('excluirVarios') ? `<button type="button" class="btn btn--perigo btn--selecionar" data-selecionar aria-pressed="${selPed.on}">${svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')}${selPed.on ? 'Sair da seleção' : 'Excluir pedidos'}</button>` : ''}`;
  }
  function ligarFiltros(el) {
    // Período: uma opção por vez (as origens, abaixo, podem ser várias)
    el.querySelectorAll('[data-per]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.per;
      if (filtro.pers.has(k) && filtro.pers.size === 1) return;
      filtro.pers = new Set([k]);
      if (k === 'periodo' && !filtro.de) filtro.de = filtro.ate = diaNoite(Date.now());
      filtro.manual = true; chavePeriodo(); rotear();
    }));
    el.querySelectorAll('[data-pdata]').forEach((i) => i.addEventListener('change', () => {
      filtro[i.dataset.pdata] = i.value;
      if (filtro.de && filtro.ate && filtro.de > filtro.ate) [filtro.de, filtro.ate] = [filtro.ate, filtro.de];
      filtro.manual = true; chavePeriodo(); rotear();
    }));
    // Origem: "Todos" limpa as marcações; marcar várias soma (ex.: Mesas + Mensalistas)
    el.querySelectorAll('[data-ori]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.ori;
      if (k === 'todos') filtro.oris.clear(); else if (filtro.oris.has(k)) filtro.oris.delete(k); else filtro.oris.add(k);
      rotear();
    }));
    el.querySelectorAll('[data-resumo]').forEach((b) => b.addEventListener('click', () => (liberado() ? abrirResumo() : pedirSenhaSensivel({ titulo: 'Resumo da noite', botao: 'Abrir o resumo', aprovada: abrirResumo }))));
  }

  // ---------- Desenhos do varal ----------
  const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    olho: svg('<path d="M2 12c2-4 6-7 10-7s8 3 10 7c-2 4-6 7-10 7s-8-3-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    imp: svg('<path d="M7 9V3h10v6M7 17H3V9h18v8h-4M7 14h10v7H7z"/>'),
    mais: svg('<path d="M12 5v14M5 12h14"/>'),
    reabrir: svg('<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7"/>'),
    moto: svg('<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M8.5 17h7l-2-9h-3M15 12l-6 1-3 1M13.5 8H17"/>'),
    sacola: svg('<path d="M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2"/>'),
    mesa: svg('<path d="M3 9h18M5 9l-1 11M19 9l1 11M12 9v11M8 20h8"/>'),
    ok: svg('<path d="M5 12l5 5 9-10"/>'),
    fone: svg('<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>'),
    pessoa: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
    whats: svg('<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>'),
    pino: svg('<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>'),
    copiar: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>')
  };
  // "há 52 min", "há 1h05", ou a data quando passa de um dia
  function haQuanto(iso) {
    const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 6e4));
    if (m < 1) return 'agora';
    if (m < 60) return 'há ' + m + ' min';
    if (m < 1440) return 'há ' + Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0');
    return 'desde ' + dataBR(iso).slice(0, 5);
  }
  setInterval(() => document.querySelectorAll('[data-desde]').forEach((e) => { e.textContent = haQuanto(e.dataset.desde); }), 30000);
  // Formas de pagamento como camadas de um hambúrguer (altura = porcentagem)
  function burger(pags) {
    if (!pags.length) return '<p class="vazio">Sem dados no período.</p>';
    const cls = { Pix: 'carne', Crédito: 'alface', Débito: 'queijo', Dinheiro: 'tomate' };
    const soma = pags.reduce((a, x) => a + x[1], 0) || 1;
    return `<div class="burger"><div class="burger__pao burger__pao--cima" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>${pags.map(([f, v]) => `<div class="burger__linha"><span class="burger__box" aria-hidden="true"><span class="burger__${cls[f] || 'queijo'}" style="height:${Math.max(8, Math.round(v / soma * 150))}px"></span></span><span>${esc(f)}</span><b>${v}%</b></div>`).join('')}<div class="burger__pao burger__pao--baixo" aria-hidden="true"></div></div>`;
  }
  // Mesmo gráfico de pagamento em três formatos: hambúrguer, pizza ou barras (a escolha fica salva neste aparelho)
  const COR_PAG = { Pix: '#5B321D', Crédito: '#5C9A36', Débito: '#FFCB3D', Dinheiro: '#D23F2A' };
  const GRAF_KEY = 'll_grafico_pag';
  const GRAFICOS = { burger: ['Hambúrguer', 'Cada camada é uma forma de pagamento'], pizza: ['Pizza', 'Cada fatia é uma forma de pagamento'], barras: ['Barras', 'Cada barra é uma forma de pagamento'] };
  const grafEscolhido = () => { try { const g = localStorage.getItem(GRAF_KEY); return GRAFICOS[g] ? g : 'burger'; } catch (e) { return 'burger'; } };
  const legendaPag = (pags) => `<div class="pizza__leg">${pags.map(([f, v]) => `<div class="pizza__item"><i style="background:${COR_PAG[f] || '#999'}"></i><span>${esc(f)}</span><b>${v}%</b></div>`).join('')}</div>`;
  function pizza(pags) {
    if (!pags.length) return '<p class="vazio">Sem dados no período.</p>';
    const soma = pags.reduce((a, x) => a + x[1], 0) || 1, R = 84, C = 100;
    let ang = -Math.PI / 2;
    const fatias = pags.map(([f, v]) => {
      const a = (v / soma) * Math.PI * 2, a2 = ang + a, meio = ang + a / 2;
      const p = (t, r) => (C + r * Math.cos(t)).toFixed(2) + ' ' + (C + r * Math.sin(t)).toFixed(2);
      const d = a >= Math.PI * 2 - 1e-6 ? `M ${C - R} ${C} a ${R} ${R} 0 1 0 ${2 * R} 0 a ${R} ${R} 0 1 0 ${-2 * R} 0` : `M ${C} ${C} L ${p(ang, R)} A ${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${p(a2, R)} Z`;
      // pedacinhos de queijo espalhados na fatia
      const bolinhas = a > 0.35 ? [0.45, 0.72].map((r, i) => `<circle cx="${(C + R * r * Math.cos(meio + (i ? 0.18 : -0.12) * a)).toFixed(1)}" cy="${(C + R * r * Math.sin(meio + (i ? 0.18 : -0.12) * a)).toFixed(1)}" r="5" fill="#FFF3D1" opacity=".55"/>`).join('') : '';
      ang = a2;
      return `<path d="${d}" fill="${COR_PAG[f] || '#999'}" stroke="#F6D98B" stroke-width="3" stroke-linejoin="round"><title>${esc(f)}: ${v}%</title></path>${bolinhas}`;
    }).join('');
    return `<div class="pizza"><svg viewBox="0 0 200 200" width="190" height="190" role="img" aria-label="Formas de pagamento em pizza"><circle cx="100" cy="100" r="97" fill="#E08F1A"/><circle cx="100" cy="100" r="88" fill="#F6D98B"/>${fatias}</svg>${legendaPag(pags)}</div>`;
  }
  function barrasPag(pags) {
    if (!pags.length) return '<p class="vazio">Sem dados no período.</p>';
    const max = Math.max(1, ...pags.map((x) => x[1]));
    return `<div class="vbarras">${pags.map(([f, v]) => `<div class="vbarras__col"><b>${v}%</b><div class="vbarras__barra" style="height:${Math.max(3, Math.round(v / max * 150))}px;background:${COR_PAG[f] || '#999'}"></div><span>${esc(f)}</span></div>`).join('')}</div>`;
  }
  const grafPag = (pags, g) => (g === 'pizza' ? pizza(pags) : g === 'barras' ? barrasPag(pags) : burger(pags));
  function cardPagamentos(pags) {
    const g = grafEscolhido();
    return `<div class="card" id="cardPag"><div class="card__topo"><h2>Como pagaram</h2><div class="pilulas pilulas--peq" role="group" aria-label="Tipo de gráfico">${Object.entries(GRAFICOS).map(([k, [n]]) => `<button type="button" class="pilula" data-graf="${k}" aria-pressed="${g === k}">${n}</button>`).join('')}</div></div><p class="card__sub" id="pagSub">${GRAFICOS[g][1]}</p><div id="pagGraf">${grafPag(pags, g)}</div></div>`;
  }
  function ligarCardPag(pags) {
    document.querySelectorAll('#cardPag [data-graf]').forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.graf;
      try { localStorage.setItem(GRAF_KEY, g); } catch (e) { /* */ }
      document.querySelectorAll('#cardPag [data-graf]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#pagSub').textContent = GRAFICOS[g][1];
      $('#pagGraf').innerHTML = grafPag(pags, g);
    }));
  }
  const ranking = (top) => (top.length ? `<ol class="ranking">${top.slice(0, 6).map(([n, q], i) => `<li><b>${i + 1}</b><span>${esc(n)}</span><em>${esc(q)} un.</em></li>`).join('')}</ol>` : '<p class="vazio">Sem dados no período.</p>');

  // ---------- Telas ----------
  const C = () => $('#conteudo');
  function carregando() { C().innerHTML = '<p class="carregando">Carregando…</p>'; }
  function erroTela(e) { C().innerHTML = `<div class="card"><h2>Não foi possível carregar</h2><p class="vazio">${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`; }

  async function telaInicio() {
    carregando();
    if (!souAdmin) await conferirAcesso(); // senha criada ou removida pelo administrador vale sem precisar entrar de novo
    const abertos = semMensal(porOrigem(await carregarAbertos()));
    const lista = porOrigem(await carregar(filtro.periodo));
    const fat = lista.reduce((a, p) => a + n0(p.total), 0);
    // Só Mensalistas marcado: em destaque o que está em aberto (a receber); o faturamento pago vai para a direita
    const soMensal = filtro.oris.size === 1 && filtro.oris.has('mensal');
    const devido = abertos.reduce((a, p) => a + n0(p.total), 0);
    const clientes = clientesDe(soMensal ? lista.concat(abertos) : lista);
    const todos = clientesDe(porOrigem(await comMensalistas(await carregar('tudo')))); // "novos" respeita a origem marcada
    const ini = inicioPeriodo();
    const novos = ini ? todos.filter((c) => new Date(c.primeiro) >= ini).length : todos.length;
    const itens = itensDe(lista);
    const top = contar(itens, (it) => nomeItem(it), (it) => it.qtd).slice(0, 10);
    const ordemDias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
    const dias = contar(lista, (p) => diaSemana(p.criado_em));
    const diasPares = ordemDias.map((d) => [d.charAt(0).toUpperCase() + d.slice(1), (dias.find((x) => x[0] === d) || [0, 0])[1]]);
    const horasCont = contar(lista, (p) => horaNum(p.criado_em));
    const horas = [19, 20, 21, 22, 23, 0].map((h) => [h + 'h', (horasCont.find((x) => x[0] === h) || [0, 0])[1]]);
    const pags = contar([].concat(...lista.map(formasDe)), (f) => f).map(([k, v]) => [k, Math.round(v / (lista.length || 1) * 100)]);
    // Bairro escrito de jeitos diferentes (maiúscula, acento) conta como um só, com a grafia mais usada
    const grafia = new Map();
    lista.forEach((p) => { if (!p.bairro) return; const k = nomeChave(p.bairro), g = grafia.get(k) || new Map(), t = tituloTxt(p.bairro); g.set(t, (g.get(t) || 0) + 1); grafia.set(k, g); });
    const bairros = contar(lista.filter((p) => p.bairro), (p) => { const g = [...grafia.get(nomeChave(p.bairro))].sort((a, b) => b[1] - a[1]); return g[0][0]; }).slice(0, 8);
    const receb = contar(lista, (p) => p.recebimento).map(([k, v]) => [k, Math.round(v / (lista.length || 1) * 100)]);
    const origens = contar(lista, (p) => (p.origem === 'balcao' ? 'Feito no balcão' : 'Feito pelo site')).map(([k, v]) => [k, Math.round(v / (lista.length || 1) * 100)]);
    const molhos = contar([].concat(...lista.filter((p) => p.origem === 'site').map((p) => p.molhos || [])), (m) => m)
      .map(([k, v]) => [k, Math.round(v / (lista.filter((p) => p.origem === 'site').length || 1) * 100)]);
    const adic = contar([].concat(...itens.map((it) => (it.adicionais || []).map((a) => ({ a, q: it.qtd })))), (x) => x.a, (x) => x.q).slice(0, 8);

    const todosVar = abertos.concat(lista), recentes = todosVar.slice(0, 15); // só os 15 primeiros; o resto fica em Pedidos
    const picoH = horas.reduce((a, x) => (x[1] > a[1] ? x : a), horas[0]);
    const per = esc(rotuloPeriodo().toLowerCase());
    C().innerHTML = `
      <section class="faixa faixa--inicio">
        <div class="faixa__num">
          <div class="faixa__filtros">${filtrosHTML()}</div>
          <div class="faixa__dados">
          ${!podeVer() ? `<h1 class="faixa__rotulo">${soMensal ? 'Contas de mensalistas abertas' : 'Pedidos · ' + per}</h1><div class="faixa__valor">${soMensal ? abertos.length : lista.length}</div>` : `<h1 class="faixa__rotulo">${soMensal ? 'Em aberto · mensalistas' : 'Faturamento · ' + per}${liberado() ? ` <button type="button" class="olhinho" data-bloquear aria-label="Ocultar valores">${IC.olho}</button>` : ''}</h1>
          ${liberado() ? `<div class="faixa__valor${soMensal ? ' faixa__valor--devido' : ''}" data-ocultar role="button" tabindex="0">${brl(soMensal ? devido : fat)}</div>` : `<div class="faixa__valor faixa__valor--oculto" data-desbloquear role="button" tabindex="0">R$ •••• <span>${CADEADO} Toque para ver</span></div>`}`}
          <p class="faixa__linha">${podeVer() && !soMensal ? `<span><b>${lista.length}</b> ${lista.length === 1 ? 'pedido' : 'pedidos'}</span><span><b>${liberado() ? brl(lista.length ? fat / lista.length : 0) : 'R$ ••'}</b> valor médio</span>` : ''}<span><b>${clientes.length}</b> ${clientes.length === 1 ? 'cliente' : 'clientes'}${souAdmin ? `, ${novos} ${novos === 1 ? 'novo' : 'novos'}` : ''}</span>${abertos.length ? `<span><b>${abertos.length}</b> ${soMensal ? (abertos.length === 1 ? 'conta aberta' : 'contas abertas') : 'em aberto'}</span>` : ''}</p>
          </div>
        </div>
        ${soMensal && podeVer() ? `<div class="faixa__lado"><h2>Faturamento · ${per}</h2><div class="faixa__lado-valor"${liberado() ? ' data-ocultar role="button" tabindex="0"' : ' data-desbloquear role="button" tabindex="0"'}>${liberado() ? brl(fat) : 'R$ ••••'}</div><p>${lista.length} ${lista.length === 1 ? 'conta paga' : 'contas pagas'} no período</p></div>`
          : picoH[1] ? `<div class="faixa__horas"><h2>Pedidos por hora · pico às ${picoH[0]}</h2>${colunas(horas)}</div>` : ''}
      </section>
      <div class="varal varal--inicio" id="varal">${recentes.map(cardPedido).join('') || '<p class="vazio">Nenhum pedido no período.</p>'}</div>
      ${todosVar.length > recentes.length ? `<a class="mais-pedidos" href="#/pedidos"><span class="mais-pedidos__n">+${todosVar.length - recentes.length}</span><span><b>Pedidos</b><small>Ver todos na aba Pedidos</small></span>${svg('<path d="M9 6l6 6-6 6"/>')}</a>` : ''}
      <div class="grade" style="--min:320px">
        ${cardPagamentos(pags)}
        <div class="card"><h2>Mais pedidos</h2>${ranking(top)}</div>
        ${souAdmin ? `<div class="card"><h2>Pedidos por dia da semana</h2>${colunas(diasPares)}</div>` : ''}
      </div>
      <div class="grade" style="--min:320px">
        <div class="card"><h2>Recebimento e origem</h2>${barras(receb.concat(origens), '%', 100)}</div>
        <div class="card"><h2>Bairros que mais pedem</h2>${barras(bairros, ' pedidos')}</div>
        <div class="card"><h2>Adicionais mais pedidos</h2>${barras(adic, ' un.')}</div>
        <div class="card"><h2>Molhos pedidos <small style="font-weight:700;color:#5C4A1F;font-size:13px">% dos pedidos do site</small></h2>${barras(molhos, '%', 100)}</div>
      </div>
      <div class="card"><h2>Clientes que mais pedem</h2>${tabelaClientes(clientes.slice(0, 10))}</div>`;
    ligarVaral(recentes);
    ligarCardPag(pags);
    ligarFiltros(C());
    ligarSensiveis(C());
  }

  // Dias de calendário (fuso de Brasília) desde o último pedido
  function diasDesde(iso) {
    const dia = (d) => Date.parse(noite(d).toLocaleDateString('en-CA', { timeZone: TZ }));
    return Math.max(0, Math.round((dia(Date.now()) - dia(iso)) / 864e5));
  }
  function semPedir(iso) {
    const n = diasDesde(iso);
    const txt = n === 0 ? 'hoje' : String(n);
    return n >= 30 ? `<b class="sumido" title="Mais de 30 dias sem pedir">${txt}</b>` : txt;
  }
  function tabelaClientes(cs) {
    if (!cs.length) return '<p class="vazio">Nenhum cliente no período.</p>';
    return `<div class="tabela-box"><table><thead><tr><th>Cliente</th><th>WhatsApp</th><th>Bairro</th><th class="num">Pedidos</th>${podeVer() ? '<th class="num">Total gasto</th>' : ''}<th>Mais pede</th><th>Último pedido</th><th class="num">Dias sem pedir</th></tr></thead><tbody>` +
      cs.map((c) => `<tr><td><a href="#/cliente/${c.tel}"><b>${esc(c.nome || 'NÃO INFORMADO')}</b></a></td><td style="white-space:nowrap">${semTel(c.tel) ? '—' : esc(telFmt(c.tel))}</td><td>${esc(c.bairro || '—')}</td><td class="num"><b>${c.qtd}</b></td>${podeVer() ? `<td class="num">${liberado() ? '<span class="sens-aberto" data-ocultar role="button" tabindex="0">' + brl(c.gasto) + '</span>' : '<span class="sens-oculto" data-desbloquear role="button" tabindex="0">R$ ••••</span>'}</td>` : ''}<td>${esc(c.fav)}</td><td>${dataBR(c.ultimo)}</td><td class="num">${semPedir(c.ultimo)}</td></tr>`).join('') +
      '</tbody></table></div>';
  }

  // O mensalista vira cliente assim que a conta dele é aberta (antes mesmo de pagar)
  async function comMensalistas(lista) {
    const ab = await carregarAbertos(), ids = new Set(lista.map((p) => p.id));
    return lista.concat(ab.filter((p) => !ids.has(p.id)));
  }
  async function telaClientes() {
    carregando();
    const cs = clientesDe(porOrigem(await comMensalistas(await carregar(filtro.periodo))));
    C().innerHTML = `<div class="topo"><div><h1>Clientes</h1><p>${cs.length} clientes · ${esc(rotuloPeriodo())}</p></div></div>
      <label class="busca"><span class="sr">Pesquisar cliente</span><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><input type="search" id="busca" placeholder="Pesquisar cliente: nome, telefone ou bairro" autocomplete="off"><button type="button" class="busca__limpar" id="buscaCliLimpar" aria-label="Limpar pesquisa" hidden>✕</button></label>
      <div class="topo">${filtrosHTML()}</div><div class="card" id="listaCli">${tabelaClientes(cs)}</div>`;
    ligarFiltros(C());
    const campo = $('#busca');
    const filtrar = () => {
      const q = semAcento(campo.value).trim(), qd = q.replace(/\D/g, '');
      $('#buscaCliLimpar').hidden = !q;
      $('#listaCli').innerHTML = tabelaClientes(cs.filter((c) => !q || semAcento(c.nome).includes(q) || semAcento(c.bairro).includes(q) || (qd && c.tel.includes(qd))));
    };
    campo.addEventListener('input', filtrar);
    $('#buscaCliLimpar').addEventListener('click', () => { campo.value = ''; filtrar(); campo.focus(); });
  }

  async function telaCliente(tel) {
    carregando();
    const todosCli = clientesDe(await comMensalistas(await carregar('tudo')));
    const c = todosCli.find((x) => x.tel === tel) || (tel.startsWith('n-') ? todosCli.find((x) => chaveNome(x.nome) === tel) : null);
    if (!c) { C().innerHTML = `<div class="card"><h2>${souAdmin ? 'Cliente não encontrado' : 'Nenhum pedido deste cliente hoje'}</h2><a href="#/clientes">← Voltar</a></div>`; return; }
    const ps = c.pedidos.slice().reverse();
    const intervalo = c.qtd > 1 ? Math.round((new Date(c.ultimo) - new Date(c.primeiro)) / 864e5 / (c.qtd - 1)) : null;
    const desde = diasDesde(c.ultimo);
    const its = itensDe(c.pedidos);
    const pref = (lista) => (lista[0] ? lista[0][0] : '—');
    const prefs = [
      ['Dia preferido', pref(contar(c.pedidos, (p) => diaSemana(p.criado_em)))],
      ['Horário', (() => { const h = pref(contar(c.pedidos, (p) => horaNum(p.criado_em))); return h === '—' ? h : 'por volta das ' + h + 'h'; })()],
      ['Pagamento', pref(contar([].concat(...c.pedidos.map(formasDe)), (f) => f))],
      ['Recebimento', pref(contar(c.pedidos, (p) => p.recebimento))],
      ['Molhos', pref(contar([].concat(...c.pedidos.map((p) => p.molhos || [])), (m) => m))],
      ['Adicional favorito', pref(contar([].concat(...its.map((it) => it.adicionais || [])), (a) => a))]
    ];
    const pers = contar(its.filter((it) => it.obs || !it.completo), (it) => personalizacao(it)).slice(0, 8);
    const e = c.ultimoEnd;
    C().innerHTML = `
      <a class="ped__voltar" href="#/clientes">← Clientes</a>
      <div class="card card--preto" style="background:#141414;color:#FFF;display:flex;flex-wrap:wrap;justify-content:space-between;gap:14px;align-items:center">
        <div><h1 style="margin:0;font-size:26px">${esc(c.nome || 'Sem nome')}</h1>
          <p style="margin:4px 0 0;color:#D6D6D6">${c.tel === 'sem-telefone' ? 'Pedidos sem nome e sem telefone' : semTel(c.tel) ? 'Sem telefone' : esc(telFmt(c.tel))}${e ? ' · ' + esc(endereco(e)) + (e.cep ? ' · CEP ' + esc(e.cep) : '') : ''}</p>
          <p style="margin:4px 0 0;color:#FFAA01;font-size:13px">${souAdmin ? 'Cliente desde ' + dataBR(c.primeiro) : 'Pedidos de hoje'}</p></div>
        <div class="pilulas">${c.tel !== 'sem-telefone' ? `<a class="btn btn--amarelo" data-perm="balcao" href="#/balcao/${encodeURIComponent(c.tel)}">${IC.mais}Fazer pedido</a>` : ''}${pode('clientesEditar') && c.tel !== 'sem-telefone' ? '<button type="button" class="btn" id="cliEditar">Editar</button><button type="button" class="btn" id="cliJuntar">Juntar com outro cliente</button>' : ''}${e ? `<a class="btn btn--mapa" href="${esc(mapa(e))}" target="_blank" rel="noopener">Ver no mapa</a>` : ''}${semTel(c.tel) ? '' : `<a class="btn btn--whats" href="https://wa.me/55${c.tel}" target="_blank" rel="noopener">Chamar no WhatsApp</a>`}</div>
      </div>
      <div class="grade grade--kpi" style="--min:170px">
        <div class="card"><div class="kpi__nome">Pedidos</div><div class="kpi__valor">${c.qtd}</div></div>
        ${kpiSensivel('Total gasto', brl(c.gasto))}
        ${kpiSensivel('Ticket médio', brl(c.gasto / c.qtd))}
        <div class="card"><div class="kpi__nome">Pede a cada</div><div class="kpi__valor">${intervalo == null ? '—' : intervalo + ' dias'}</div></div>
        <div class="card"><div class="kpi__nome">Último pedido</div><div class="kpi__valor">${desde <= 0 ? 'hoje' : desde === 1 ? 'ontem' : 'há ' + desde + ' dias'}</div></div>
      </div>
      <div class="grade" style="--min:300px">
        <div class="card"><h2>O que mais pede</h2>${barras(c.itens.slice(0, 8))}</div>
        <div class="card"><h2>Preferências</h2><div class="tabela-box larga"><table><tbody>${prefs.map(([k, v]) => `<tr><td style="color:#5C4A1F">${k}</td><td class="num"><b>${esc(v)}</b></td></tr>`).join('')}</tbody></table></div></div>
        <div class="card"><h2>Personalizações</h2>${barras(pers)}</div>
      </div>
      <div class="card"><h2>Histórico de pedidos</h2>${tabelaPedidos(ps)}</div>`;
    C().querySelectorAll('tr[data-ir]').forEach((tr) => { const ir = () => { location.hash = tr.dataset.ir; }; tr.addEventListener('click', (e) => { if (!e.target.closest('a, button')) ir(); }); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); }); });
    const ed = $('#cliEditar');
    if (ed) ed.addEventListener('click', async () => {
      const ids = new Set(c.pedidos.map((p) => p.id));
      const abertos = (await carregarAbertos()).filter((p) => !ids.has(p.id) && chaveTel(p.cliente_tel) === c.tel);
      editarCliente(c, abertos);
    });
    const jt = $('#cliJuntar');
    if (jt) jt.addEventListener('click', () => juntarCliente(c, todosCli.filter((x) => x.tel !== c.tel && x.tel !== 'sem-telefone')));
  }

  // ---------- Juntar clientes repetidos (só administrador): os pedidos de um passam para o outro ----------
  function juntarCliente(c, outros) {
    if ($('#cliModal')) return;
    const ult8 = (t) => (semTel(t) ? '' : t.slice(-8));
    const parecido = (x) => {
      const a = nomeChave(c.nome).split(' '), b = nomeChave(x.nome).split(' ');
      let n = 0;
      if (a[0] && a[0] === b[0]) n += 2;
      n += a.slice(1).filter((w) => w.length > 2 && b.includes(w)).length;
      if (ult8(c.tel) && ult8(x.tel)) { const d = [...ult8(c.tel)].filter((ch, i) => ch !== ult8(x.tel)[i]).length; if (d <= 2) n += 3; }
      if (c.bairro && x.bairro && nomeChave(c.bairro) === nomeChave(x.bairro)) n += 1;
      return n;
    };
    const lista = outros.map((x) => ({ x, n: parecido(x) })).sort((a, b) => b.n - a.n || b.x.qtd - a.x.qtd);
    const fundo = document.createElement('div');
    fundo.className = 'trava'; fundo.id = 'cliModal';
    fundo.innerHTML = `<div class="trava__card cli-modal" role="dialog" aria-modal="true" aria-labelledby="jtTit">
        <button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <h2 id="jtTit">Juntar ${esc(c.nome)}</h2>
        <p class="jt__ajuda">Use quando a mesma pessoa aparece duas vezes (telefone diferente, nome incompleto ou escrito de outro jeito). Escolha com qual cliente juntar: os ${c.qtd} ${c.qtd === 1 ? 'pedido passa' : 'pedidos passam'} para o nome e o telefone dele.</p>
        <label class="busca jt__busca"><span class="sr">Pesquisar cliente</span><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><input type="search" id="jtBusca" placeholder="Nome, telefone ou bairro" autocomplete="off"></label>
        <div class="jt__lista" id="jtLista"></div>
        <div id="jtConfirma" hidden></div>
        <p class="trava__erro" id="jtErro" role="alert" hidden></p>
      </div>`;
    document.body.appendChild(fundo);
    const tecla = (ev) => { if (ev.key === 'Escape') fechar(); };
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('hashchange', fechar); };
    document.addEventListener('keydown', tecla); window.addEventListener('hashchange', fechar);
    fundo.addEventListener('click', (ev) => { if (ev.target === fundo || ev.target.closest('.trava__x')) fechar(); });
    const linha = (x, sug) => `<button type="button" class="jt__item" data-jt="${esc(x.tel)}"><span><b>${esc(x.nome)}</b>${sug ? '<em>parecido</em>' : ''}<small>${semTel(x.tel) ? 'sem telefone' : esc(telFmt(x.tel))}${x.bairro ? ' · ' + esc(x.bairro) : ''}</small></span><span class="jt__qtd">${x.qtd} ${x.qtd === 1 ? 'pedido' : 'pedidos'}<small>último ${dataBR(x.ultimo)}</small></span></button>`;
    const desenhar = () => {
      const q = semAcento($('#jtBusca').value).trim(), qd = q.replace(/\D/g, '');
      const vis = lista.filter(({ x }) => !q || semAcento(x.nome).includes(q) || semAcento(x.bairro).includes(q) || (qd.length >= 3 && x.tel.includes(qd)));
      $('#jtLista').innerHTML = vis.slice(0, 40).map(({ x, n }) => linha(x, n >= 2)).join('') || '<p class="vazio">Nenhum cliente encontrado.</p>';
    };
    $('#jtBusca').addEventListener('input', desenhar);
    $('#jtLista').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-jt]'); if (!b) return;
      const alvo = outros.find((x) => x.tel === b.dataset.jt); if (!alvo) return;
      $('#jtLista').hidden = true; fundo.querySelector('.jt__busca').hidden = true; fundo.querySelector('.jt__ajuda').hidden = true;
      const box = $('#jtConfirma'); box.hidden = false;
      box.innerHTML = `<div class="jt__par"><div><small>Este</small><b>${esc(c.nome)}</b><span>${semTel(c.tel) ? 'sem telefone' : esc(telFmt(c.tel))} · ${c.qtd} ${c.qtd === 1 ? 'pedido' : 'pedidos'}</span></div><i aria-hidden="true">→</i><div><small>Fica como</small><b>${esc(alvo.nome)}</b><span>${semTel(alvo.tel) ? 'sem telefone' : esc(telFmt(alvo.tel))} · ${alvo.qtd} ${alvo.qtd === 1 ? 'pedido' : 'pedidos'}</span></div></div>
        <p class="jt__ajuda">Depois de juntar, fica um cliente só com ${c.qtd + alvo.qtd} pedidos, no nome e telefone de <b>${esc(alvo.nome)}</b>. Os pedidos e valores não mudam.</p>
        <div class="pilulas acoes-lados"><button type="button" class="btn" id="jtVoltar">Voltar</button><button type="button" class="btn btn--amarelo" id="jtSim">Juntar os clientes</button></div>`;
      $('#jtVoltar').addEventListener('click', () => { box.hidden = true; $('#jtLista').hidden = false; fundo.querySelector('.jt__busca').hidden = false; fundo.querySelector('.jt__ajuda').hidden = false; });
      $('#jtSim').addEventListener('click', async (e2) => {
        e2.target.disabled = true; e2.target.textContent = 'Juntando…';
        const { error } = await sb.from('pedidos').update({ cliente_nome: alvo.nome, cliente_tel: semTel(alvo.tel) ? null : alvo.tel }).in('id', c.pedidos.map((p) => p.id));
        if (error) { e2.target.disabled = false; e2.target.textContent = 'Juntar os clientes'; $('#jtErro').textContent = 'Não foi possível juntar: ' + error.message; $('#jtErro').hidden = false; return; }
        cache = {}; fechar(); aviso('Clientes juntados: ' + alvo.nome + '.');
        location.hash = '#/cliente/' + alvo.tel;
      });
    });
    desenhar(); $('#jtBusca').focus();
  }

  // ---------- Editar ou excluir um cliente (só administrador). O cliente existe a partir dos pedidos dele. ----------
  const mascaraTelP = (v) => {
    let d = String(v || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); d = d.replace(/^0+/, '').slice(0, 11);
    if (d.length <= 2) return d ? '(' + d : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  };
  function editarCliente(c, abertos) {
    if ($('#cliModal')) return;
    const todos = [...new Map(c.pedidos.concat(abertos).map((p) => [p.id, p])).values()], ids = todos.map((p) => p.id);
    const ult = c.pedidos[c.pedidos.length - 1], e = c.ultimoEnd || {};
    const gasto = c.pedidos.reduce((a, p) => a + n0(p.total), 0);
    const fundo = document.createElement('div');
    fundo.className = 'trava'; fundo.id = 'cliModal';
    const campo = (id, rot, val, extra) => `<label class="campo">${rot}<input id="${id}" value="${esc(val || '')}" autocomplete="off" ${extra || ''}></label>`;
    fundo.innerHTML = `<form class="trava__card cli-modal" role="dialog" aria-modal="true" aria-labelledby="cliTit">
        <button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <h2 id="cliTit">Editar cliente</h2>
        <div class="cli-modal__grade">
          ${campo('cliNome', 'Nome', c.nome === 'NÃO INFORMADO' ? '' : c.nome, 'maxlength="120" placeholder="NÃO INFORMADO" data-titulo')}
          ${campo('cliTel', 'Telefone / WhatsApp', mascaraTelP(c.tel), 'inputmode="numeric" placeholder="(48) 99999-9999"')}
        </div>
        <p class="cli-modal__sub">Endereço <small>(fica como o endereço atual do cliente)</small></p>
        <div class="cli-modal__grade">
          <label class="campo">CEP <small>(preenche a rua e o bairro sozinho)</small><input id="cliCep" inputmode="numeric" maxlength="9" placeholder="00000-000" autocomplete="off" value="${esc(e.cep || '')}"></label>
          <p class="cli-modal__cep" id="cliCepInfo" aria-live="polite"></p>
          ${campo('cliRua', 'Rua', e.rua, 'maxlength="200"')}
          ${campo('cliNum', 'Número', e.numero_end, 'maxlength="20"')}
          ${campo('cliComp', 'Complemento', e.complemento, 'maxlength="120"')}
          ${campo('cliBairro', 'Bairro', e.bairro, 'maxlength="120" data-titulo')}
          ${campo('cliRef', 'Ponto de referência', e.referencia, 'maxlength="200"')}
        </div>
        <p class="trava__erro" id="cliErro" role="alert" hidden></p>
        <button class="btn btn--amarelo" id="cliSalvar">Salvar alterações</button>
        <div class="cli-modal__perigo" id="cliPerigo">
          <button type="button" class="btn btn--perigo" id="cliExcluir">Excluir cliente</button>
        </div>
      </form>`;
    document.body.appendChild(fundo);
    const tecla = (ev) => { if (ev.key === 'Escape') fechar(); };
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('hashchange', fechar); };
    document.addEventListener('keydown', tecla); window.addEventListener('hashchange', fechar);
    fundo.addEventListener('click', (ev) => { if (ev.target === fundo || ev.target.closest('.trava__x')) fechar(); });
    const erro = (t) => { $('#cliErro').textContent = t || ''; $('#cliErro').hidden = !t; };
    $('#cliTel').addEventListener('input', (ev) => { ev.target.value = mascaraTelP(ev.target.value); });
    // CEP: busca a rua e o bairro (ViaCEP), igual ao site
    $('#cliCep').addEventListener('input', async (ev) => {
      const d = ev.target.value.replace(/\D/g, '').slice(0, 8), info = $('#cliCepInfo');
      ev.target.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
      info.textContent = ''; info.classList.remove('erro');
      if (d.length !== 8) return;
      info.textContent = 'Buscando o endereço…';
      try {
        const r = await (await fetch('https://viacep.com.br/ws/' + d + '/json/')).json();
        if (r.erro) throw new Error();
        if (r.logradouro) $('#cliRua').value = r.logradouro;
        if (r.bairro) $('#cliBairro').value = r.bairro;
        info.textContent = '✓ ' + [r.logradouro, r.bairro, r.localidade].filter(Boolean).join(', ') + '. Confira e digite o número.';
        $('#cliNum').focus();
      } catch (e3) { info.textContent = 'CEP não encontrado. Digite a rua e o bairro.'; info.classList.add('erro'); }
    });
    $('#cliNome').focus();
    const limpa = (id, n) => ($('#' + id).value.trim().slice(0, n) || null);
    fundo.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro();
      const tel = $('#cliTel').value.replace(/\D/g, '');
      if (tel && tel.length < 10) return erro('O telefone ficou incompleto: digite com DDD (10 ou 11 números) ou deixe em branco.');
      const b = $('#cliSalvar'); b.disabled = true; b.textContent = 'Salvando…';
      try {
        let r = await sb.from('pedidos').update({ cliente_nome: limpa('cliNome', 120) || 'NÃO INFORMADO', cliente_tel: tel || null }).in('id', ids);
        if (r.error) throw r.error;
        const alvo = (c.ultimoEnd || ult).id; // o endereço atual vem do pedido mais recente com endereço
        const cepV = ($('#cliCep').value || '').trim();
        r = await sb.from('pedidos').update({ cep: /^\d{5}-?\d{3}$/.test(cepV) ? cepV : null, rua: limpa('cliRua', 200), numero_end: limpa('cliNum', 20), complemento: limpa('cliComp', 120), sem_complemento: !limpa('cliComp', 120) && !!limpa('cliRua', 200), bairro: limpa('cliBairro', 120), referencia: limpa('cliRef', 200) }).eq('id', alvo);
        if (r.error) throw r.error;
      } catch (e2) { b.disabled = false; b.textContent = 'Salvar alterações'; return erro('Não foi possível salvar: ' + (e2.message || e2)); }
      cache = {}; fechar(); aviso('Cliente atualizado.');
      location.hash = tel ? '#/cliente/' + chaveTel(tel) : temNome($('#cliNome').value) ? '#/cliente/' + chaveNome($('#cliNome').value) : '#/clientes'; // sem nome e sem telefone: grupo NÃO INFORMADO
      rotear();
    });
    $('#cliExcluir').addEventListener('click', () => {
      $('#cliPerigo').innerHTML = `<p class="cli-modal__aviso"><b>Apagar ${esc(c.nome || 'este cliente')} e ${todos.length} ${todos.length === 1 ? 'pedido' : 'pedidos'}${podeVer() ? ` (${brl(gasto)})` : ''}?</b> Os pedidos saem do histórico, do faturamento e dos resumos. Isso não pode ser desfeito.</p>
        <div class="pilulas acoes-lados"><button type="button" class="btn" id="cliApagarNao">Não apagar</button><button type="button" class="btn btn--perigo" id="cliApagarSim">Sim, apagar tudo</button></div>`;
      $('#cliApagarNao').addEventListener('click', () => { fechar(); editarCliente(c, abertos); });
      $('#cliApagarSim').addEventListener('click', async (ev) => {
        ev.target.disabled = true; ev.target.textContent = 'Apagando…';
        const { error } = await sb.from('pedidos').delete().in('id', ids);
        if (error) { ev.target.disabled = false; ev.target.textContent = 'Sim, apagar tudo'; return erro('Não foi possível apagar: ' + error.message); }
        cache = {}; fechar(); aviso('Cliente e pedidos apagados.'); location.hash = '#/clientes';
      });
    });
  }

  function tabelaPedidos(ps) {
    return `<div class="tabela-box"><table><thead><tr><th>Pedido</th><th>Data</th><th>Itens</th><th>Recebimento</th><th>Pagamento</th><th class="num">Total</th></tr></thead><tbody>` +
      ps.map((p) => `<tr class="tr--link${p.aberto && (p.origem === 'site' && !/^SIM-/.test(p.numero || '')) ? ' tr--site' : ''}" data-ir="#/pedido/${p.id}" tabindex="0"><td><a href="#/pedido/${p.id}"><b>#${esc(p.numero)}</b></a></td><td style="white-space:nowrap">${dataBR(p.criado_em)} ${horaBR(p.criado_em)}</td><td>${(p.itens || []).map((it) => esc(it.qtd + ' · ' + nomeItem(it) + (personalizacao(it) ? ' (' + personalizacao(it) + ')' : ''))).join('<br>')}</td><td>${esc(recebTxt(p))}</td><td>${esc(pagTxt(p))}</td><td class="num"><b>${brl(p.total)}</b></td></tr>`).join('') +
      '</tbody></table></div>';
  }

  // Busca: nº do pedido, nome, telefone, endereço ou item (sem diferenciar acentos/maiúsculas)
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function casaBusca(p, termo) {
    const t = semAcento(termo).trim();
    if (!t) return true;
    const dig = t.replace(/\D/g, '');
    const texto = semAcento([p.numero, p.recebimento === 'Mesa' ? nomeMesa(p) : '', p.cliente_nome, p.rua, p.numero_end, p.complemento, p.bairro, p.referencia, p.pagamento,
      (p.itens || []).map((it) => nomeItem(it)).join(' ')].join(' '));
    return t.split(/\s+/).every((w) => texto.includes(w.replace(/^#/, ''))) ||
      (dig.length >= 3 && (String(p.cliente_tel || '').includes(dig) || String(p.numero || '').replace(/\D/g, '') === dig));
  }
  const selPed = { on: false, ids: new Set() };
  // Sem pedido hoje: mostra ontem ou o último dia que teve pedido, já com esse período marcado nos filtros.
  // Vale até a pessoa escolher um período; quando entra o primeiro pedido do dia, volta sozinho para Hoje.
  async function periodoAutomatico() {
    if (filtro.manual || filtro.busca) return;
    filtro.pers = new Set(['hoje']); chavePeriodo();
    const abertosHoje = (await carregarAbertos()).filter((p) => !ehMensal(p) && noPeriodo(p));
    if (abertosHoje.length || (await carregar(filtro.periodo)).length) return;
    try {
      const hoje = diaNoite(Date.now()), ontem = somaDias(hoje, -1);
      const { data, error } = await sb.from('pedidos').select('criado_em, numero').lt('criado_em', inicioNoite(hoje).toISOString()).order('criado_em', { ascending: false }).limit(20);
      if (error) return;
      const ult = (data || []).find((p) => !/^SIM-/.test(p.numero || ''));
      if (!ult) return;
      const dia = diaNoite(ult.criado_em);
      if (dia === ontem && (souAdmin || pode('ontem'))) filtro.pers = new Set(['ontem']);
      else if (souAdmin) { filtro.pers = new Set(['periodo']); filtro.de = filtro.ate = dia; }
      chavePeriodo();
    } catch (e) { /* sem internet: fica em Hoje */ }
  }
  async function telaPedidos() {
    carregando();
    await periodoAutomatico();
    // Pedidos: também as comandas em aberto só do período escolhido (conta de mensalista fica sempre, pois junta vários dias)
    const abertos = semMensal(porOrigem(await carregarAbertos())).filter((p) => filtro.periodo === 'tudo' || ehMensal(p) || noPeriodo(p));
    const fechados = semMensal(porOrigem(await carregar(filtro.periodo)));
    C().innerHTML = `<section class="faixa"><div><h1>Pedidos</h1><p id="pedResumo"></p></div>
        <div class="faixa__busca"><label class="busca"><span class="sr">Pesquisar pedido</span><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><input type="search" id="buscaPedido" placeholder="${souAdmin ? 'Número, nome, mesa, telefone, bairro ou item' : 'Pedido de hoje, de ontem ou nº completo'}" autocomplete="off" value="${esc(filtro.busca || '')}"><button type="button" class="busca__limpar" id="buscaLimpar" aria-label="Limpar pesquisa" hidden>✕</button></label>
        <div class="faixa__filtros">${filtrosHTML(true, true)}</div></div></section>
      <div class="selbar" id="selBar" hidden></div>
      <div id="varal" class="varal"></div>`;
    ligarFiltros(C());
    let antigos = { cod: '', ps: [], estado: '' }; // conta comum: pedido de outra data achado pelo número completo
    function desenhar() {
      const termo = filtro.busca || '';
      const mesas = abertos.filter((p) => casaBusca(p, termo)), ps = fechados.filter((p) => casaBusca(p, termo));
      const cod = souAdmin ? '' : codigoCompleto(termo);
      if (!cod) antigos = { cod: '', ps: [], estado: '' };
      else if (!mesas.length && !ps.length) {
        if (antigos.cod !== cod) {
          const b = antigos = { cod, ps: [], estado: 'buscando' };
          buscarPorCodigo(cod).then((r) => { b.ps = r; b.estado = ''; }, () => { b.estado = 'erro'; }).then(() => { if (antigos === b && $('#varal') && $('#pedResumo')) desenhar(); });
        }
        ps.push(...antigos.ps);
      }
      const n = mesas.length + ps.length, per = rotuloPeriodo();
      $('#buscaLimpar').hidden = !termo;
      $('#pedResumo').textContent = termo
        ? `${n} ${n === 1 ? 'pedido encontrado' : 'pedidos encontrados'} para "${termo}"${antigos.ps.length ? '' : ' · ' + per}`
        : (abertos.length ? `${abertos.length} ${filtro.oris.size === 1 && filtro.oris.has('mensal') ? (abertos.length === 1 ? 'conta de mensalista aberta' : 'contas de mensalista abertas') : 'em aberto'}${liberado() ? ', ' + brl(abertos.reduce((a, p) => a + n0(p.total), 0)) + ' até agora' : ''} · ` : '') + `${fechados.length} ${fechados.length === 1 ? 'pedido' : 'pedidos'} · ${per}`;
      // Comandas em aberto sempre na frente, da que espera há mais tempo para a mais nova
      const lista = mesas.concat(ps.slice(0, 300));
      $('#varal').innerHTML = lista.length ? lista.map(cardPedido).join('')
        : cod && antigos.estado ? `<p class="vazio">${antigos.estado === 'erro' ? 'Não foi possível buscar agora. Confira a internet e tente de novo.' : 'Buscando o pedido ' + esc(cod) + '…'}</p>`
        : termo && !souAdmin ? `<p class="vazio">${cod ? `Nenhum pedido com o número ${esc(cod)}.` : `Nenhum pedido de hoje para "${esc(termo)}". Para ver um pedido de outra data, digite o número completo, como 1712-B937.`}</p>`
        : termo ? `<p class="vazio">Nenhum pedido encontrado para "${esc(termo)}" em ${esc(per.toLowerCase())}.${filtro.periodo !== 'tudo' ? ' Tente o período "Tudo".' : ''}</p>`
        : '<p class="vazio">Nenhum pedido no período.</p>';
      ligarVaral(lista);
      desenharSelecao(lista);
    }
    // Seleção para excluir: toque nas comandas para marcar; a barra mostra quantas e apaga de uma vez
    function desenharSelecao(lista) {
      const v = $('#varal'), bar = $('#selBar');
      v.classList.toggle('varal--sel', selPed.on);
      bar.hidden = !selPed.on;
      const ids = new Set(lista.map((p) => p.id));
      [...selPed.ids].forEach((id) => { if (!ids.has(id)) selPed.ids.delete(id); }); // some da lista (filtro/busca): sai da seleção
      v.querySelectorAll('[data-abrir]').forEach((c) => { c.classList.toggle('cmd--marcada', selPed.ids.has(c.dataset.abrir)); c.setAttribute('aria-pressed', String(selPed.ids.has(c.dataset.abrir))); });
      if (!selPed.on) return;
      const n = selPed.ids.size, todos = lista.length && n === lista.length;
      const soma = lista.filter((p) => selPed.ids.has(p.id)).reduce((a, p) => a + n0(p.total), 0);
      bar.innerHTML = `<div class="selbar__info"><b>${n}</b> ${n === 1 ? 'pedido selecionado' : 'pedidos selecionados'}${n && liberado() ? ' · ' + brl(soma) : ''}<small>Toque nas comandas para marcar ou desmarcar.</small></div>
        <div class="selbar__acoes"><button type="button" class="btn" id="selTodos" ${lista.length ? '' : 'disabled'}>${todos ? 'Desmarcar todos' : `Selecionar todos (${lista.length})`}</button>
        <button type="button" class="btn" id="selSair">Cancelar</button></div>
        <button type="button" class="btn btn--perigo" id="selApagar" ${n ? '' : 'disabled'}>Excluir ${n || ''} ${n === 1 ? 'pedido' : 'pedidos'}</button>`;
      $('#selTodos').addEventListener('click', () => { if (todos) selPed.ids.clear(); else lista.forEach((p) => selPed.ids.add(p.id)); desenharSelecao(lista); });
      $('#selSair').addEventListener('click', () => { selPed.on = false; selPed.ids.clear(); rotear(); });
      const ap = $('#selApagar');
      ap.addEventListener('click', async () => {
        if (!ap.classList.contains('conf')) { ap.classList.add('conf'); ap.textContent = `Confirmar: apagar ${n} ${n === 1 ? 'pedido' : 'pedidos'}? Não dá para desfazer`; setTimeout(() => { if (ap.isConnected) desenharSelecao(lista); }, 5000); return; }
        ap.disabled = true; ap.textContent = 'Apagando…';
        const { error } = await sb.from('pedidos').delete().in('id', [...selPed.ids]);
        if (error) { aviso('Não foi possível apagar: ' + error.message); return desenharSelecao(lista); }
        cache = {}; aviso(`${n} ${n === 1 ? 'pedido apagado' : 'pedidos apagados'}.`);
        selPed.on = false; selPed.ids.clear(); rotear();
      });
    }
    // Em modo de seleção, tocar na comanda marca em vez de abrir (vale também para os botões dela)
    $('#varal').addEventListener('click', (e) => {
      if (!selPed.on) return;
      const c = e.target.closest('[data-abrir]'); if (!c) return;
      e.preventDefault(); e.stopPropagation();
      const id = c.dataset.abrir;
      if (selPed.ids.has(id)) selPed.ids.delete(id); else selPed.ids.add(id);
      desenhar();
    }, true);
    C().querySelectorAll('[data-selecionar]').forEach((b) => b.addEventListener('click', () => { selPed.on = !selPed.on; selPed.ids.clear(); rotear(); }));
    const campo = $('#buscaPedido');
    let t;
    campo.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { filtro.busca = campo.value; desenhar(); }, 150); });
    $('#buscaLimpar').addEventListener('click', () => { campo.value = ''; filtro.busca = ''; desenhar(); campo.focus(); });
    desenhar();
  }
  function ligarVaral(lista) {
    const v = $('#varal');
    if (!v) return;
    // Toque na comanda (fora dos botões e links) abre a página do pedido
    v.querySelectorAll('[data-abrir]').forEach((c) => {
      c.addEventListener('click', (e) => { if (!e.target.closest('a, button')) location.hash = '#/pedido/' + c.dataset.abrir; });
      c.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === c) location.hash = '#/pedido/' + c.dataset.abrir; });
    });
    v.querySelectorAll('[data-vias]').forEach((b) => b.addEventListener('click', () => {
      const cx = b.nextElementSibling; cx.hidden = !cx.hidden; b.setAttribute('aria-expanded', String(!cx.hidden));
    }));
    v.querySelectorAll('[data-imprimir]').forEach((b) => b.addEventListener('click', () => imprimir(lista.find((p) => p.id === b.dataset.imprimir), b.dataset.via === 'todas' ? VIAS : [b.dataset.via], b.dataset.via !== 'todas')));
  }
  const quando = (iso) => (dataBR(iso) === dataBR(Date.now()) ? '' : dataBR(iso).slice(0, 5) + ' · ') + horaBR(iso);
  function cardPedido(p) {
    const tel = chaveTel(p.cliente_tel), nome = esc(p.cliente_nome || 'NÃO INFORMADO');
    const itens = (p.itens || []).map((it) => `<li>${esc(it.qtd + ' · ' + nomeItem(it))}${it.adicionais && it.adicionais.length ? `<small>+ ${esc(it.adicionais.join(', '))}</small>` : ''}${personalizacao(it) ? `<small>${esc(personalizacao(it))}</small>` : ''}</li>`).join('');
    const extra = (p.molhos && p.molhos.length ? `<p class="cmd__obs">Molhos: ${esc(molhosTxt(p))}</p>` : '') + (p.observacao ? `<p class="cmd__obs">Obs.: ${esc(p.observacao)}</p>` : '');
    if (p.aberto && ehConta(p)) return `<article class="cmd cmd--aberta${ehMensal(p) ? ' cmd--mensal' : ''}" data-abrir="${p.id}" tabindex="0" aria-label="${esc(nomeMesa(p))}, comanda aberta"><div class="cmd__papel">
        <div class="cmd__topo"><strong class="cmd__num">${esc(ehMensal(p) ? p.cliente_nome || 'Mensalista' : nomeMesa(p))}</strong>${/^SIM-/.test(p.numero) ? '<span class="tag tag--sim">Simulação</span>' : (ehMensal(p) ? '<span class="tag tag--aberta">Mensalista</span>' : '<span class="tag tag--aberta">Aberta</span>')}</div>
        <div class="cmd__quem"><span>${ehMensal(p) && !p.cliente_nome ? (p.cliente_tel ? esc(telFmt(p.cliente_tel)) : 'Mensalista') : nome}</span><span data-desde="${esc(p.criado_em)}">${haQuanto(p.criado_em)}</span></div>
        <ul>${itens}</ul>${extra}
        <div class="cmd__total"><span>Até agora</span><b>${brl(p.total)}</b></div>${n0(p.pago_parcial) > 0 ? `<p class="cmd__pagoparc">Já pago ${brl(p.pago_parcial)} · falta ${brl(r2(n0(p.total) - n0(p.pago_parcial)))}</p>` : ''}
        <div class="cmd__acoes"><a class="btn" data-perm="acrescentar" href="#/adicionar/${p.id}" aria-label="Acrescentar itens: ${esc(nomeMesa(p))}">${IC.mais}Itens</a><a class="btn btn--preto" data-perm="fechar" href="#/pedido/${p.id}">Fechar conta</a></div></div></article>`;
    return `<article class="cmd${p.aberto ? ' cmd--pendente' : ''}${p.aberto && p.origem === 'site' && !/^SIM-/.test(p.numero) ? ' cmd--site' : ''}" data-abrir="${p.id}" tabindex="0" aria-label="Abrir o pedido #${esc(p.numero)}${p.aberto ? ', em aberto' : ''}"><div class="cmd__papel">
        ${p.aberto ? '' : `<p class="cmd__pago">${IC.ok}PAGO</p>`}
        <div class="cmd__topo cmd__topo--num"><strong class="cmd__num">#${esc(p.numero)}</strong>${/^SIM-/.test(p.numero) ? '<span class="tag tag--sim">Simulação</span>' : `<span class="tag ${p.origem === 'balcao' ? 'tag--balcao' : ''}">${p.origem === 'balcao' ? 'Balcão' : 'Site'}</span>`}${p.aberto ? '<span class="tag tag--aberta">Em aberto</span>' : ''}</div>
        <div class="cmd__quem"><span>${tel && p.cliente_nome && !achados.has(p.id) ? `<a href="#/cliente/${tel}">${nome}</a>` : nome}</span><span>${quando(p.criado_em)}</span></div>
        <ul>${itens}</ul>${extra}
        <div class="cmd__receb">${p.recebimento === 'Entrega' ? IC.moto : p.recebimento === 'Mesa' ? IC.mesa : IC.sacola}<span>${esc(recebTxt(p))}${p.recebimento === 'Entrega' && p.bairro ? ' · ' + esc(p.bairro) : ''}</span></div>
        <div class="cmd__total"><span>${esc(formasDe(p).join(' + '))}</span><b>${brl(p.total)}</b></div>
        <button type="button" class="btn btn--preto cmd__imp" data-vias aria-expanded="false">${IC.imp}Imprimir</button>
        <div class="cmd__vias" hidden>${[...VIAS.map((v) => [v, NOME_VIA[v]]), ['todas', 'Todas']].map(([v, n]) => `<button type="button" class="btn" data-imprimir="${p.id}" data-via="${v}" aria-label="Imprimir: ${n}">${n}</button>`).join('')}</div>
        ${p.aberto ? `<a class="btn btn--amarelo cmd__fechar" data-perm="fechar" href="#/pedido/${p.id}">${IC.ok}Fechar pedido</a>` : ''}</div></article>`;
  }

  // ---------- Comanda de mesa em aberto: itens, acréscimos e fechamento da conta ----------
  let mesaTela = null;
  const FORMAS = ['Pix', 'Dinheiro', 'Débito', 'Crédito'];
  const r2 = (v) => Math.round(n0(v) * 100) / 100;
  const lerValor = (t) => { const n = parseFloat(String(t || '').replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? r2(n) : 0; };
  function telaMesa(p) {
    mesaTela = { id: p.id, total: n0(p.total), pago: n0(p.pago_parcial) };
    const jaPago = n0(p.pago_parcial); // já recebido por consumo (pagamentos individuais)
    const grupos = new Map();
    (p.itens || []).forEach((it, l) => { const k = it.em || ''; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(Object.assign({}, it, { __l: l })); });
    const mensal = ehMensal(p), avulso = !ehConta(p), quandoG = (iso) => (mensal ? dataBR(iso).slice(0, 5) + ' ' : '') + horaBR(iso);
    const linhas = (l) => l.map((it) => `<div class="mesa__item"><span>${esc(it.qtd)} ·</span><span>${esc(nomeItem(it))}${it.adicionais && it.adicionais.length ? `<small>+ ${esc(it.adicionais.join(', '))}</small>` : ''}${personalizacao(it) ? `<small>${esc(personalizacao(it))}</small>` : ''}</span><b>${brl(it.subtotal)}</b>${pode('editar') ? `<button type="button" class="mesa__tirar" data-tirar="${it.__l}" title="Tirar 1 da comanda" aria-label="Tirar 1 ${esc(nomeItem(it))} da comanda"><svg viewBox='0 0 10 10' width='10' height='10' aria-hidden='true'><path d='M2 2l6 6M8 2l-6 6' stroke='currentColor' stroke-width='1.8' stroke-linecap='round'/></svg></button>` : ''}</div>`).join('');
    // Pagamento como no caixa: cada forma tocada vira uma linha com o valor (já vem com o que falta pagar)
    const F = { linhas: [], recebido: '', desconto: '', entrega: '', extra: '', extraNome: (p.acrescimo_nome || '').trim() || 'Extra' };
    const taxa = () => lerValor(F.entrega); // taxa de entrega somada à conta (sai na comanda)
    const desc = () => Math.min(lerValor(F.desconto), n0(p.total));
    const extra = () => lerValor(F.extra); // valor a mais (serviço etc.), com o nome que o usuário escreveu
    const extraReg = () => (extra() > 0 || n0(p.acrescimo) > 0 ? { acrescimo: r2(n0(p.acrescimo) + extra()), acrescimo_nome: maiusc1((F.extraNome || '').trim().slice(0, 30)) || 'Extra' } : {});
    const contaCheia = () => r2(n0(p.total) - desc() + taxa() + extra());
    const aPagar = () => r2(contaCheia() - jaPago);
    C().innerHTML = `<section class="faixa"><div><a class="ped__voltar" href="#/pedidos">← Pedidos</a><h1>${esc(mensal ? p.cliente_nome || 'Mensalista' : nomeMesa(p))}</h1><p>${mensal ? 'Conta de mensalista' : esc(p.cliente_nome || 'NÃO INFORMADO')}${avulso ? ' · ' + esc(recebTxt(p)) + (p.recebimento === 'Entrega' && p.bairro ? ' · ' + esc(p.bairro) : '') + ' · ' + (p.origem === 'balcao' ? 'feito no balcão' : 'feito pelo site') : ''} · ${avulso ? 'chegou' : 'aberta'} ${mensal ? 'em ' + dataBR(p.criado_em).slice(0, 5) + ' às' : 'às'} ${horaBR(p.criado_em)}, <span data-desde="${esc(p.criado_em)}">${haQuanto(p.criado_em)}</span></p></div>
        <div class="pilulas"><a class="btn btn--preto" data-perm="editar" href="#/editar/${p.id}">Editar</a>${btnCliente(p, 'btn--preto')}<button type="button" class="btn btn--preto" data-perm="fechar" id="contaImprimir">${IC.imp}Imprimir a conta para conferir</button><button type="button" class="btn btn--perigo" data-perm="cancelar" id="mesaApagar">${mensal ? 'Cancelar conta' : avulso ? 'Cancelar pedido' : 'Cancelar mesa'}</button></div></section>
      <div class="mesa"><div class="mesa__comanda"><div class="cmd cmd--aberta cmd--grande${mensal ? ' cmd--mensal' : ''}${(p.origem === 'site' && !/^SIM-/.test(p.numero || '')) ? ' cmd--site' : ''}"><div class="cmd__papel">
          ${[...grupos].map(([k, l]) => `<div class="mesa__grupo"><p><span>${k ? 'Acrescentado' : 'Primeiro pedido'}</span><span>${quandoG(k || p.criado_em)}</span></p>${linhas(l)}</div>`).join('')}
          ${p.molhos && p.molhos.length ? `<p class="cmd__obs">Molhos: ${esc(molhosTxt(p))}</p>` : ''}
          <div class="cmd__total"><span>Até agora</span><b>${brl(p.total)}</b></div>${n0(p.pago_parcial) > 0 ? `<p class="cmd__pagoparc">Já pago ${brl(p.pago_parcial)} · falta ${brl(r2(n0(p.total) - n0(p.pago_parcial)))}</p>` : ''}
          <a class="btn" data-perm="acrescentar" href="#/adicionar/${p.id}">${IC.mais}Adicionar itens</a><p class="mesa__nota">Na cozinha sai só o que for acrescentado.</p></div></div></div>
        <div class="mesa__lado" data-perm="fechar">${mensal ? '' : `<div class="pilulas mesa__modo" role="group" aria-label="Como fechar"><button type="button" class="pilula" data-modo="tudo" aria-pressed="true">Pagar tudo</button><button type="button" class="pilula" data-modo="consumo" aria-pressed="false">Pagar por consumo</button></div>`}
        <form class="card mesa__conta" id="formConta"><h2>${avulso ? 'Fechar pedido' : 'Fechar conta'}</h2>${avulso && p.pagamento ? '<p class="conta__cliente">O cliente escolheu: <b>' + esc(p.pagamento) + '</b>. Confira e troque se ele pagou de outro jeito.</p>' : ''}
          ${jaPago ? `<p class="conta__cliente">Já recebido por consumo: <b>${brl(jaPago)}</b>. Aqui fecha o que falta.</p>` : ''}
          <div class="mesa__total"><span>${jaPago ? 'Falta pagar' : 'Total'}</span><b id="contaTotal">${brl(r2(n0(p.total) - jaPago))}</b></div>
          <div class="mesa__desc"><label class="campo">Desconto <small>(opcional, em R$)</small><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro id="contaDesconto"></label><label class="campo">Taxa de entrega <small>(opcional, em R$)</small><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro id="contaEntrega"></label><div class="campo campo--extra"><span class="extra__rot"><input id="contaExtraNome" class="extra__nome" data-titulo maxlength="30" autocomplete="off" value="${esc(F.extraNome)}" aria-label="Nome do valor a mais (toque para mudar)" title=""><span class="extra__lapis" aria-hidden="true">✎</span> <small>(opcional, em R$)</small></span><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro id="contaExtra" aria-label="Valor a mais"></div><p class="mesa__soma" id="contaDescInfo" aria-live="polite" hidden></p></div>
          <p class="conta__pergunta">Como o cliente vai pagar?<small>Toque numa forma. Se ele for pagar parte em outra, toque em outra forma também.</small></p>
          <div class="mesa__formas" id="contaFormas" role="group" aria-label="Formas de pagamento"></div>
          <div class="conta__linhas" id="contaLinhas"></div>
          <p class="conta__status" id="contaStatus" aria-live="polite"></p>
          <p class="mesa__erro" id="contaErro" role="alert" hidden></p>
          <button class="btn btn--amarelo mesa__fechar" id="contaFechar">${IC.ok}Receber e fechar${p.mesa ? ' a mesa ' + esc(p.mesa) : ''}</button>
          </form>
        <section class="card mesa__conta cons" id="consumo" hidden aria-label="Pagar por consumo"></section></div></div>`;
    const erro = (t) => { $('#contaErro').textContent = t || ''; $('#contaErro').hidden = !t; };
    const valorTxt = (v) => brl(v).replace('R$ ', '');
    const nomeF = (f) => (f === 'Pix' || f === 'Dinheiro' ? f : f.toLowerCase());
    const partes = () => F.linhas.map((l) => ({ forma: l.forma, valor: lerValor(l.valor) }));
    const pago = () => r2(partes().reduce((a, x) => a + x.valor, 0));
    const falta = () => r2(aPagar() - pago());
    const emDinheiro = () => (partes().find((x) => x.forma === 'Dinheiro') || { valor: 0 }).valor;
    function resumo() {
      const di = $('#contaDescInfo'), dd = lerValor(F.desconto), tx = taxa(), ex = extra();
      di.hidden = !dd && !tx && !ex; di.classList.toggle('erro', dd >= n0(p.total));
      di.textContent = dd >= n0(p.total) ? 'O desconto precisa ser menor que o total da mesa.' : brl(p.total) + (dd ? ' − ' + brl(desc()) + ' de desconto' : '') + (tx ? ' + ' + brl(tx) + ' de entrega' : '') + (ex ? ' + ' + brl(ex) + ' de ' + (F.extraNome.trim() || 'Extra').toLowerCase() : '') + ' = ' + brl(aPagar());
      $('#contaTotal').textContent = brl(aPagar());
      const t = $('#contaTroco');
      if (t) { const rec = lerValor(F.recebido), d = r2(rec - emDinheiro()); t.innerHTML = `<span>Troco</span><b>${!rec || d === 0 ? 'Sem troco' : d > 0 ? brl(d) : 'Faltam ' + brl(-d)}</b>`; corTroco(t, rec, d); }
      const st = $('#contaStatus'), f = falta();
      st.className = 'conta__status' + (!F.linhas.length ? '' : f === 0 ? ' conta__status--ok' : f > 0 ? ' conta__status--falta' : ' conta__status--erro');
      st.innerHTML = !F.linhas.length ? '' : f === 0 ? `${IC.ok}<span>Pagamento completo: ${esc(partes().map((x) => x.forma + ' ' + brl(x.valor)).join(' + '))}</span>`
        : f > 0 ? `<span>Falta <b>${brl(f)}</b>. Toque em outra forma para pagar o resto.</span>` : `<span>Passou <b>${brl(-f)}</b> do total. Diminua um dos valores.</span>`;
    }
    function desenhar(foco) {
      $('#contaFormas').innerHTML = FORMAS.map((f) => `<button type="button" class="pilula" aria-pressed="${F.linhas.some((l) => l.forma === f)}" data-forma="${f}">${f}</button>`).join('');
      $('#contaLinhas').innerHTML = F.linhas.map((l, i) => `<div class="conta__linha">
          <div class="conta__topo"><span class="conta__forma">${esc(l.forma)}</span>
            <label class="conta__valor"><span class="sr">Valor no ${esc(nomeF(l.forma))}</span><em>R$</em><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro data-linha="${i}" value="${esc(l.valor)}"></label>
            <button type="button" class="conta__x" data-tirar="${i}" aria-label="Tirar ${esc(l.forma)}">✕</button></div>
          ${l.forma === 'Dinheiro' ? `<div class="conta__din"><label class="campo">Cliente entrega<input inputmode="numeric" autocomplete="off" placeholder="Valor certo" data-dinheiro id="contaRecebido" value="${esc(F.recebido)}"></label><p class="mesa__troco" id="contaTroco" aria-live="polite"></p></div>` : ''}
        </div>`).join('');
      $('#contaFormas').querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => {
        const f = b.dataset.forma, ja = F.linhas.findIndex((l) => l.forma === f);
        erro();
        if (ja >= 0) { const i = $(`[data-linha="${ja}"]`); if (i) { i.focus(); i.select(); verCampo(i); } return; }
        // Mais de uma forma: a nova entra com o que falta (ou vazia, para digitar quanto vai nela). Para trocar de forma, toque no ✕.
        F.linhas.push({ forma: f, valor: falta() > 0 ? valorTxt(falta()) : '' });
        desenhar(F.linhas.length > 1 ? F.linhas.length - 1 : null);
      }));
      $('#contaLinhas').querySelectorAll('[data-linha]').forEach((i) => i.addEventListener('input', () => {
        F.linhas[i.dataset.linha].valor = i.value;
        // Duas formas: a outra fica com o resto do total, conforme digita
        if (F.linhas.length === 2) { const j = 1 - Number(i.dataset.linha), o = $(`[data-linha="${j}"]`); F.linhas[j].valor = valorTxt(Math.max(0, aPagar() - lerValor(i.value))); if (o) o.value = F.linhas[j].valor; }
        erro(); resumo();
      }));
      $('#contaLinhas').querySelectorAll('[data-tirar]').forEach((b) => b.addEventListener('click', () => {
        const saiu = F.linhas.splice(Number(b.dataset.tirar), 1)[0];
        // Tirou uma forma: o total é dividido por igual entre as que ficaram (centavos que sobram vão para as primeiras)
        const n = F.linhas.length, cent = Math.round(aPagar() * 100);
        F.linhas.forEach((l, i) => { l.valor = valorTxt((Math.floor(cent / n) + (i < cent % n ? 1 : 0)) / 100); });
        if (saiu.forma === 'Dinheiro' || lerValor(F.recebido) < emDinheiro()) F.recebido = '';
        erro(); desenhar();
      }));
      const rec = $('#contaRecebido'); if (rec) rec.addEventListener('input', () => { F.recebido = rec.value; erro(); resumo(); });
      resumo();
      if (foco != null) { const i = $(`[data-linha="${foco}"]`); if (i) { i.focus(); i.select(); verCampo(i); } }
    }
    [['#contaDesconto', 'desconto'], ['#contaEntrega', 'entrega'], ['#contaExtra', 'extra']].forEach(([sel, k]) => $(sel).addEventListener('input', (e) => {
      F[k] = e.target.value; erro();
      if (F.linhas.length === 1) { F.linhas[0].valor = valorTxt(aPagar()); const i = $('[data-linha="0"]'); if (i) i.value = F.linhas[0].valor; }
      resumo();
    }));
    $('#contaExtraNome').addEventListener('input', (e) => { F.extraNome = e.target.value; resumo(); });
    $('#contaExtraNome').addEventListener('blur', (e) => { if (!e.target.value.trim()) e.target.value = F.extraNome = 'Extra'; resumo(); });
    // A conta impressa mostra o desconto e as formas de pagamento escolhidas na tela (com troco, se tiver dinheiro)
    $('#contaImprimir').addEventListener('click', () => {
      const ps = partes().filter((x) => x.valor > 0), din = ps.some((x) => x.forma === 'Dinheiro'), rec = lerValor(F.recebido) || emDinheiro();
      const conta = Object.assign({}, p, { total: contaCheia(), desconto: r2(n0(p.desconto) + desc()), taxa_entrega: r2(n0(p.taxa_entrega) + taxa()), ...extraReg() });
      if (ps.length || PP.length) Object.assign(conta, { aberto: false }, comParciais(ps, din ? rec : null, din ? Math.max(0, r2(rec - emDinheiro())) : null));
      imprimir(conta, ['completa'], true);
    });
    $('#formConta').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const ps = partes(), din = ps.some((x) => x.forma === 'Dinheiro'), rec = lerValor(F.recebido);
      if (!ps.length) return erro('Toque na forma de pagamento.');
      if (jaPago && !PP.length) return erro('Carregando os pagamentos já feitos. Tente de novo em instantes.');
      const zerada = ps.find((x) => x.valor <= 0);
      if (zerada) return erro('Digite o valor no ' + nomeF(zerada.forma) + ' ou toque no ✕ para tirar.');
      if (lerValor(F.desconto) >= n0(p.total)) return erro('O desconto precisa ser menor que o total da mesa.');
      if (falta() > 0) return erro('Ainda falta ' + brl(falta()) + '. Toque em outra forma para pagar o resto.');
      if (falta() < 0) return erro('Os valores passam ' + brl(-falta()) + ' do total. Diminua um deles.');
      if (din && rec && rec < emDinheiro()) return erro('O valor em dinheiro não cobre a conta.');
      const b = $('#contaFechar'); b.disabled = true;
      const pago = din ? (rec || emDinheiro()) : null;
      let data, error;
      // Só fecha se a comanda ainda estiver aberta e com o mesmo total que está na tela
      try {
        ({ data, error } = await sb.from('pedidos').update({ ...(mensal ? { criado_em: new Date().toISOString(), itens: (p.itens || []).map((it) => (it.em ? it : Object.assign({}, it, { em: p.criado_em }))) } : {}), aberto: false, total: contaCheia(), desconto: r2(n0(p.desconto) + desc()), taxa_entrega: r2(n0(p.taxa_entrega) + taxa()), ...extraReg(), ...comParciais(ps, pago, din ? r2(pago - emDinheiro()) : null) })
          .eq('id', p.id).eq('aberto', true).eq('total', p.total).eq('pago_parcial', jaPago).select('*'));
      } catch (e) { error = { message: 'sem conexão. Confira em Pedidos antes de tentar de novo.' }; }
      if (error) { b.disabled = false; return erro('Não foi possível fechar: ' + error.message); }
      cache = {};
      if (!data || !data.length) { aviso('Esta comanda mudou em outro aparelho. Confira de novo.'); return rotear(); }
      mesaTela = null;
      aviso(nomeMesa(p) + (avulso ? ' pago e fechado — ' : ' paga e fechada — ') + brl(contaCheia()), 'pago');
      location.hash = '#/pedidos';
    });
    const XTIRAR = "<svg viewBox='0 0 10 10' width='10' height='10' aria-hidden='true'><path d='M2 2l6 6M8 2l-6 6' stroke='currentColor' stroke-width='1.8' stroke-linecap='round'/></svg>";
    // Tirar item: 1º toque pergunta, 2º toque tira 1 unidade (só o que ainda não foi pago)
    C().querySelectorAll('[data-tirar]').forEach((bt) => bt.addEventListener('click', async () => {
      if (!bt.classList.contains('conf')) {
        C().querySelectorAll('.mesa__tirar.conf').forEach((x) => { x.classList.remove('conf'); x.innerHTML = XTIRAR; });
        bt.classList.add('conf'); bt.textContent = 'Tirar 1?';
        clearTimeout(bt.__t); bt.__t = setTimeout(() => { bt.classList.remove('conf'); bt.innerHTML = XTIRAR; }, 4000); return;
      }
      clearTimeout(bt.__t); bt.disabled = true; bt.textContent = '…';
      const { error } = await sb.rpc('remover_item_comanda', { p_pedido: p.id, p_linha: Number(bt.dataset.tirar), p_total: n0(p.total) });
      if (error) { bt.disabled = false; bt.classList.remove('conf'); bt.innerHTML = XTIRAR; return aviso('Não foi possível tirar: ' + error.message); }
      cache = {}; mesaTela = null; avisoRapido('✓ Item tirado da comanda'); telaPedido(p.id);
    }));
    const ap = $('#mesaApagar');
    ap.addEventListener('click', async () => {
      if (!ap.classList.contains('conf')) { ap.classList.add('conf'); ap.textContent = 'Apagar a comanda?'; setTimeout(() => { ap.classList.remove('conf'); ap.textContent = mensal ? 'Cancelar conta' : 'Cancelar mesa'; }, 4000); return; }
      const { error } = await sb.from('pedidos').delete().eq('id', p.id);
      if (error) return aviso('Não foi possível apagar: ' + error.message);
      cache = {}; mesaTela = null; aviso('Comanda apagada.'); location.hash = '#/pedidos';
    });
    // ---------- Pagar por consumo: cada cliente paga o que consumiu (fica registrado; a comanda fecha quando zera) ----------
    let PP = []; // pagamentos já feitos nesta comanda
    const BEB = new Set([].concat(...CARDAPIO.map((c) => c.itens.map((i) => (c.id === 'bebidas' || i.bebida ? i.id : null)))).filter(Boolean));
    const ehBeb = (it) => BEB.has(it.id);
    const valorUni = (it, u) => { const q = Number(it.qtd) || 1, s = n0(it.subtotal), b = r2(s / q); return u === q - 1 ? r2(s - b * (q - 1)) : b; };
    const UN = [].concat(...(p.itens || []).map((it, l) => Array.from({ length: Number(it.qtd) || 0 }, (_, u) => ({ k: l + ':' + u, l, u, it, v: valorUni(it, u), beb: ehBeb(it) }))));
    const S = { sel: new Set(), modo: 'individual', n: '', cotas: 1, quitar: false, linhas: [], recebido: '', extra: '', extraNome: 'Extra' }; // linhas: formas de pagamento deste cliente (uma ou mais)
    const formasTxt = (x) => (Array.isArray(x.formas) && x.formas.length ? x.formas.map((f) => f.forma + ' ' + brl(f.valor)).join(' + ') : x.forma);
    const formasDePag = (x) => (Array.isArray(x.formas) && x.formas.length ? x.formas.map((f) => ({ forma: f.forma, valor: n0(f.valor) })) : [{ forma: x.forma, valor: n0(x.valor) }]);
    // Formas somadas (pagamentos por consumo + o que está sendo fechado agora no Pagar tudo)
    function comParciais(ps, valorPago, troco) {
      const soma = new Map();
      PP.forEach((x) => formasDePag(x).forEach((f) => soma.set(f.forma, r2((soma.get(f.forma) || 0) + f.valor))));
      ps.forEach((x) => soma.set(x.forma, r2((soma.get(x.forma) || 0) + x.valor)));
      const din = PP.filter((x) => x.recebido != null);
      return { pagamento: [...soma.keys()].join(' + '), pagamentos: [...soma].map(([forma, valor]) => ({ forma, valor })),
        valor_pago: valorPago != null || din.length ? r2((valorPago || 0) + din.reduce((a, x) => a + n0(x.recebido || x.valor), 0)) : null,
        troco: troco != null || din.length ? r2((troco || 0) + din.reduce((a, x) => a + n0(x.troco), 0)) : null };
    }
    const estado = () => {
      const pagoPor = new Map(), rat = PP.find((x) => x.rateio_n);
      PP.forEach((x) => (x.unidades || []).forEach(([l, u]) => pagoPor.set(l + ':' + u, x.seq)));
      const naDivisao = new Set(rat ? (rat.rateio_unidades || []).map(([l, u]) => l + ':' + u) : []);
      const pagas = PP.reduce((a, x) => a + (x.rateio_cotas || 0), 0), pagoRat = r2(PP.reduce((a, x) => a + n0(x.rateio_valor), 0));
      const livres = UN.filter((x) => !pagoPor.has(x.k) && !naDivisao.has(x.k));
      return { pagoPor, rat, naDivisao, pagas, pagoRat, livres, bebLivres: livres.filter((x) => x.beb) };
    };
    // Parte das bebidas neste pagamento: { valor, k (cotas), unidades extras, modo, texto }
    function parteBebidas(E) {
      const cota = (tot, n, j, k) => (k <= 0 ? 0 : j + k === n ? r2(tot - (E.rat ? E.pagoRat : 0)) : r2(r2(tot / n) * k));
      const selBeb = [...S.sel].filter((k) => UN.find((x) => x.k === k).beb).length;
      if (E.rat) {
        const n = E.rat.rateio_n, tot = n0(E.rat.rateio_total), rest = n - E.pagas;
        if (S.quitar && rest > 0) return { valor: r2(tot - E.pagoRat), k: rest, modo: 'unico', texto: `Bebidas divididas: as ${rest} ${rest === 1 ? 'cota que falta' : 'cotas que faltam'}` };
        const k = Math.min(S.cotas, rest);
        if (k > 0) return { valor: cota(tot, n, E.pagas, k), k, modo: 'dividir', texto: `Bebidas divididas: ${k} ${k === 1 ? 'cota' : 'cotas'} de ${n}` };
        return { valor: 0, k: 0, modo: selBeb ? 'individual' : null, texto: '' };
      }
      const tot = r2(E.bebLivres.reduce((a, x) => a + x.v, 0));
      if (S.modo === 'dividir' && E.bebLivres.length) {
        const n = Math.round(lerNum(S.n));
        if (n < 2) return { valor: 0, k: 0, modo: null, texto: '', falta: 'Diga entre quantas pessoas dividir as bebidas.' };
        const k = Math.min(S.cotas, n);
        return { valor: cota(tot, n, 0, k), k, n, modo: 'dividir', comeca: E.bebLivres.map((x) => [x.l, x.u]), texto: k ? `Bebidas divididas: ${k} ${k === 1 ? 'cota' : 'cotas'} de ${n}` : `Bebidas divididas entre ${n} (sem cota agora)` };
      }
      if (S.modo === 'unico' && E.bebLivres.length) return { valor: tot, k: 0, modo: 'unico', extras: E.bebLivres.map((x) => [x.l, x.u]), texto: `Todas as bebidas (${E.bebLivres.length})` };
      return { valor: 0, k: 0, modo: selBeb ? 'individual' : null, texto: '' };
    }
    const lerNum = (t) => Number(String(t || '').replace(/\D/g, '')) || 0;
    const tile = (x, E) => {
      const seq = E.pagoPor.get(x.k), div = E.naDivisao.has(x.k), sel = S.sel.has(x.k), trava = seq || div || (x.beb && !E.rat && S.modo !== 'individual');
      const det = [x.it.adicionais && x.it.adicionais.length ? '+ ' + x.it.adicionais.join(', ') : '', personalizacao(x.it)].filter(Boolean).join(' · ');
      return `<button type="button" class="cons__un${sel ? ' cons__un--sel' : ''}${seq ? ' cons__un--pago' : ''}${div || (x.beb && !E.rat && !seq && S.modo !== 'individual') ? ' cons__un--div' : ''}" data-un="${x.k}" aria-pressed="${sel}" ${trava ? 'disabled' : ''}>
        <span class="cons__nome">${esc(nomeItem(x.it))}${det ? `<small>${esc(det)}</small>` : ''}</span>
        <span class="cons__v">${seq ? `Pago · cliente ${seq}` : div ? 'Na divisão' : brl(x.v)}</span>${sel ? `<i class="cons__ok" aria-hidden="true">${IC.ok}</i>` : ''}</button>`;
    };
    function desenharConsumo() {
      const box = $('#consumo'); if (!box) return;
      const E = estado(), B = parteBebidas(E);
      const comida = UN.filter((x) => !x.beb), bebidas = UN.filter((x) => x.beb);
      const selUn = [...S.sel].map((k) => UN.find((x) => x.k === k));
      const totalItens = r2(selUn.reduce((a, x) => a + x.v, 0) + B.valor);
      const ex = totalItens > 0 ? lerValor(S.extra) : 0, exNome = maiusc1((S.extraNome || '').trim()) || 'Extra'; // valor a mais só deste cliente (serviço etc.)
      const total = r2(totalItens + ex);
      const cheia = r2(n0(p.total)), falta = r2(cheia - jaPago); // o total já vem com desconto e taxa
      const rest = E.rat ? E.rat.rateio_n - E.pagas : 0;
      const nDiv = Math.round(lerNum(S.n)), maxCotas = E.rat ? rest : nDiv >= 2 ? nDiv : 0;
      const cotasChips = maxCotas ? `<div class="pilulas cons__cotas" role="group" aria-label="Cotas das bebidas neste pagamento">${[0, ...Array.from({ length: Math.min(maxCotas, 6) }, (_, i) => i + 1)].map((k) => `<button type="button" class="pilula" data-cotas="${k}" aria-pressed="${!S.quitar && Math.min(S.cotas, maxCotas) === k}">${k === 0 ? 'Sem bebidas' : k + (k === 1 ? ' cota' : ' cotas')}</button>`).join('')}</div>` : '';
      let bebHtml = '';
      if (bebidas.length) {
        if (E.rat) {
          const tot = n0(E.rat.rateio_total), n = E.rat.rateio_n;
          bebHtml = `<div class="cons__info"><p>Bebidas de ${brl(tot)} divididas entre <b>${n} pessoas</b>: ${brl(r2(tot / n))} cada · <b>${E.pagas} de ${n}</b> cotas pagas${rest ? ` · falta ${brl(r2(tot - E.pagoRat))}` : ' · tudo pago'}</p></div>
            ${rest ? `<p class="cons__perg">Quantas cotas este cliente paga?</p>${cotasChips}<button type="button" class="btn cons__quitar" id="consQuitar" aria-pressed="${S.quitar}">Este cliente paga o resto das bebidas (${brl(r2(tot - E.pagoRat))})</button>` : ''}
            ${E.bebLivres.length ? '<p class="cons__perg">Bebidas pedidas depois da divisão: toque nas que este cliente vai pagar.</p>' : ''}`;
        } else if (E.bebLivres.length) {
          const tot = r2(E.bebLivres.reduce((a, x) => a + x.v, 0));
          bebHtml = `<div class="pilulas cons__modos" role="group" aria-label="Como pagar as bebidas">${[['individual', 'Cada um a sua'], ['dividir', 'Dividir igualmente'], ['unico', 'Uma pessoa paga todas']].map(([m, t]) => `<button type="button" class="pilula" data-bmodo="${m}" aria-pressed="${S.modo === m}">${t}</button>`).join('')}</div>
            ${S.modo === 'dividir' ? `<div class="cons__info"><label class="cons__n">Dividir ${brl(tot)} entre <input inputmode="numeric" maxlength="2" id="consN" value="${esc(S.n)}" placeholder="0" aria-label="Número de pessoas"> pessoas</label>${nDiv >= 2 ? `<span>${brl(r2(tot / nDiv))} cada</span>` : ''}</div>${nDiv >= 2 ? `<p class="cons__perg">Quantas cotas este cliente paga agora?</p>${cotasChips}` : ''}`
              : S.modo === 'unico' ? `<div class="cons__info"><p>Este cliente paga todas as bebidas que faltam: <b>${brl(tot)}</b></p></div>` : '<p class="cons__perg">Toque nas bebidas que este cliente tomou.</p>'}`;
        }
        bebHtml += `<div class="cons__grade">${bebidas.map((x) => tile(x, E)).join('')}</div>`;
      }
      const linhasRes = selUn.map((x) => `<li><span>${esc(nomeItem(x.it))}</span><b>${brl(x.v)}</b></li>`).join('') + (B.valor && B.texto ? `<li class="cons__lbeb"><span>${esc(B.texto)}</span><b>${brl(B.valor)}</b></li>` : '');
      // Formas deste cliente, como no Pagar tudo: uma forma só acompanha o valor; com mais de uma, cada uma com o seu valor
      if (S.linhas.length === 1) S.linhas[0].valor = valorTxt(total);
      const partesC = () => S.linhas.map((l) => ({ forma: l.forma, valor: lerValor(l.valor) }));
      const faltaC = () => r2(total - partesC().reduce((a, x) => a + x.valor, 0));
      const dinC = () => (partesC().find((x) => x.forma === 'Dinheiro') || { valor: 0 }).valor;
      const prontoC = () => total > 0 && S.linhas.length > 0 && faltaC() === 0 && partesC().every((x) => x.valor > 0);
      const troco = S.linhas.some((l) => l.forma === 'Dinheiro') && lerValor(S.recebido) ? r2(lerValor(S.recebido) - dinC()) : null;
      const statusC = () => { const f = faltaC(); return !S.linhas.length ? ['', ''] : f === 0 ? [' conta__status--ok', `${IC.ok}<span>Pagamento completo: ${esc(partesC().map((x) => x.forma + ' ' + brl(x.valor)).join(' + '))}</span>`] : f > 0 ? [' conta__status--falta', `<span>Falta <b>${brl(f)}</b>. Toque em outra forma para pagar o resto.</span>`] : [' conta__status--erro', `<span>Passou <b>${brl(-f)}</b> do valor. Diminua um deles.</span>`]; };
      const proximo = PP.length + 1;
      box.innerHTML = `<h2>Pagar por consumo</h2>
        ${PP.length ? '<button type="button" class="btn btn--peq cons__tudoimp" id="consImpTudo">' + IC.imp + 'Imprimir a conta inteira com o pagamento de cada cliente</button>' : ''}
        <div class="cons__saldo"><div><small>Total da conta</small><b>${brl(cheia)}</b></div><div class="ok"><small>Recebido</small><b>${brl(jaPago)}</b></div><div class="${falta > 0 ? 'falta' : 'ok'}"><small>Falta</small><b>${brl(falta)}</b></div></div>
        ${comida.length ? `<h3 class="cons__tit">Lanches e porções <small>toque no que o cliente ${proximo} comeu</small></h3><div class="cons__grade">${comida.map((x) => tile(x, E)).join('')}</div>` : ''}
        ${bebHtml ? `<h3 class="cons__tit">Bebidas</h3>${bebHtml}` : ''}
        <div class="cons__resumo">
          <p class="cons__quem">Cliente ${proximo}</p>
          ${linhasRes ? `<ul>${linhasRes}</ul>` : '<p class="cons__vazio">Toque nos itens que este cliente vai pagar.</p>'}
          <div class="mesa__desc cons__extra"><div class="campo campo--extra"><span class="extra__rot"><input id="consExtraNome" class="extra__nome" data-titulo maxlength="30" autocomplete="off" value="${esc(S.extraNome)}" aria-label="Nome do valor a mais (toque para mudar)"><span class="extra__lapis" aria-hidden="true">✎</span> <small>(opcional, em R$)</small></span><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro id="consExtra" value="${esc(S.extra)}" aria-label="Valor a mais deste cliente"></div>${ex ? `<p class="mesa__soma">${brl(totalItens)} + ${brl(ex)} de ${esc(exNome.toLowerCase())} = ${brl(total)}</p>` : ''}</div>
          <div class="mesa__total"><span>A receber</span><b>${brl(total)}</b></div>
          <p class="cons__perg2">Como este cliente vai pagar?<small>Toque numa forma. Se ele for pagar parte em outra, toque em outra forma também.</small></p>
          <div class="mesa__formas" role="group" aria-label="Formas de pagamento">${FORMAS.map((f) => `<button type="button" class="pilula" data-cforma="${f}" aria-pressed="${S.linhas.some((l) => l.forma === f)}">${f}</button>`).join('')}</div>
          <div class="conta__linhas cons__linhas">${S.linhas.map((l, i) => `<div class="conta__linha">
            <div class="conta__topo"><span class="conta__forma">${esc(l.forma)}</span>
              <label class="conta__valor"><span class="sr">Valor no ${esc(l.forma)}</span><em>R$</em><input inputmode="numeric" autocomplete="off" placeholder="0,00" data-dinheiro data-clinha="${i}" value="${esc(l.valor)}"></label>
              <button type="button" class="conta__x" data-ctirar="${i}" aria-label="Tirar ${esc(l.forma)}">✕</button></div>
            ${l.forma === 'Dinheiro' ? `<div class="conta__din"><label class="campo">Cliente entrega<input inputmode="numeric" autocomplete="off" placeholder="Valor certo" data-dinheiro id="consRecebido" value="${esc(S.recebido)}"></label><p class="mesa__troco ${troco == null || troco === 0 ? 'troco--exato' : troco > 0 ? 'troco--mais' : 'troco--falta'}" id="consTroco" aria-live="polite"><span>Troco</span><b>${troco == null || troco === 0 ? 'Sem troco' : troco > 0 ? brl(troco) : 'Faltam ' + brl(-troco)}</b></p></div>` : ''}
          </div>`).join('')}</div>
          <p class="conta__status${statusC()[0]}" id="consStatus" aria-live="polite">${statusC()[1]}</p>
          <p class="mesa__erro" id="consErro" role="alert" hidden></p>
          <button type="button" class="btn btn--amarelo mesa__fechar" id="consPagar" ${prontoC() ? '' : 'disabled'}>${IC.ok}${total > 0 ? `Confirmar pagamento · ${brl(total)}` : 'Confirmar pagamento'}</button>
          <button type="button" class="btn cons__imprimir" id="consImprimir" ${total > 0 ? '' : 'disabled'}>${IC.imp}Imprimir a conta deste cliente</button>
          ${S.sel.size || B.valor ? '<button type="button" class="cons__limpar" id="consLimpar">Limpar seleção</button>' : ''}
        </div>
        ${PP.length ? `<div class="cons__hist"><div class="cons__histtopo"><h3 class="cons__tit">Pagamentos desta comanda</h3><button type="button" class="btn btn--perigo cons__zerar" data-perm="zerar" id="consZerar">Zerar pagamentos</button></div><div id="consZerarBox" hidden></div><ol>${PP.map((x) => {
          const its = (x.unidades || []).map(([l, u]) => UN.find((y) => y.l === l && y.u === u)).filter(Boolean).map((y) => nomeItem(y.it));
          const beb = x.rateio_cotas ? `${x.rateio_cotas} ${x.rateio_cotas === 1 ? 'cota' : 'cotas'} das bebidas divididas` : x.bebidas_modo === 'unico' ? 'pagou as bebidas' : '';
          return `<li><div><b>Cliente ${x.seq}</b><span>${horaBR(x.criado_em)} · ${esc(formasTxt(x))}${x.operador ? ' · ' + esc(String(x.operador).split('@')[0]) : ''}</span></div><p>${esc([its.join(', '), beb, n0(x.extra) > 0 ? (x.extra_nome || 'Extra') + ' ' + brl(x.extra) : ''].filter(Boolean).join(' · ') || '—')}</p><b class="cons__hv">${brl(x.valor)}</b><button type="button" class="cons__himp" data-himp="${x.seq}" aria-label="Imprimir o comprovante do cliente ${x.seq}" title="Imprimir">${IC.imp}</button></li>`;
        }).join('')}</ol></div>` : ''}`;
      // eventos
      box.querySelectorAll('[data-un]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.un; S.sel.has(k) ? S.sel.delete(k) : S.sel.add(k); desenharConsumo(); }));
      box.querySelectorAll('[data-bmodo]').forEach((b) => b.addEventListener('click', () => {
        S.modo = b.dataset.bmodo; S.quitar = false; S.cotas = 1;
        if (S.modo !== 'individual') [...S.sel].forEach((k) => { if (UN.find((x) => x.k === k).beb) S.sel.delete(k); }); // as bebidas vão todas para a divisão / para um só
        desenharConsumo(); if (S.modo === 'dividir') { const i = $('#consN'); if (i) i.focus(); }
      }));
      const nIn = $('#consN'); if (nIn) nIn.addEventListener('input', () => { S.n = nIn.value.replace(/\D/g, '').slice(0, 2); const pos = S.n.length; desenharConsumo(); const i = $('#consN'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } });
      box.querySelectorAll('[data-cotas]').forEach((b) => b.addEventListener('click', () => { S.cotas = Number(b.dataset.cotas); S.quitar = false; desenharConsumo(); }));
      const q = $('#consQuitar'); if (q) q.addEventListener('click', () => { S.quitar = !S.quitar; desenharConsumo(); });
      // Formas de pagamento: tocar numa forma acrescenta uma linha já com o que falta; ✕ tira e divide igual entre as outras
      const focar = (i) => { const el = box.querySelector(`[data-clinha="${i}"]`); if (el) { el.focus(); el.select(); verCampo(el); } };
      box.querySelectorAll('[data-cforma]').forEach((b) => b.addEventListener('click', () => {
        const f = b.dataset.cforma, ja = S.linhas.findIndex((l) => l.forma === f);
        if (ja >= 0) return focar(ja);
        S.linhas.push({ forma: f, valor: faltaC() > 0 ? valorTxt(faltaC()) : '' }); desenharConsumo(); if (S.linhas.length > 1) focar(S.linhas.length - 1);
        if (f === 'Dinheiro' && S.linhas.length === 1) { const i = $('#consRecebido'); if (i) i.focus(); }
      }));
      box.querySelectorAll('[data-ctirar]').forEach((b) => b.addEventListener('click', () => {
        const saiu = S.linhas.splice(Number(b.dataset.ctirar), 1)[0];
        const n = S.linhas.length, cent = Math.round(total * 100);
        S.linhas.forEach((l, i) => { l.valor = valorTxt((Math.floor(cent / n) + (i < cent % n ? 1 : 0)) / 100); });
        if (saiu.forma === 'Dinheiro') S.recebido = '';
        desenharConsumo();
      }));
      // Tudo em tempo real enquanto digita (sem redesenhar a tela, o cursor fica no campo)
      const atualizarC = () => {
        const st = $('#consStatus'), [cl, tx] = statusC(); if (st) { st.className = 'conta__status' + cl; st.innerHTML = tx; }
        const t = $('#consTroco'), rec = lerValor(S.recebido), d = r2(rec - dinC());
        if (t) { t.innerHTML = `<span>Troco</span><b>${!rec || d === 0 ? 'Sem troco' : d > 0 ? brl(d) : 'Faltam ' + brl(-d)}</b>`; corTroco(t, rec, d); }
        $('#consPagar').disabled = !prontoC();
      };
      box.querySelectorAll('[data-clinha]').forEach((i) => i.addEventListener('input', () => {
        S.linhas[i.dataset.clinha].valor = i.value;
        if (S.linhas.length === 2) { const j = 1 - Number(i.dataset.clinha), o = box.querySelector(`[data-clinha="${j}"]`); S.linhas[j].valor = valorTxt(Math.max(0, total - lerValor(i.value))); if (o) o.value = S.linhas[j].valor; }
        atualizarC();
      }));
      const rc = $('#consRecebido'); if (rc) rc.addEventListener('input', () => { S.recebido = rc.value; atualizarC(); });
      const cx = $('#consExtra'); if (cx) cx.addEventListener('input', () => { S.extra = cx.value; desenharConsumo(); const i = $('#consExtra'); if (i) { i.focus(); const n = i.value.length; i.setSelectionRange(n, n); } });
      const cxn = $('#consExtraNome'); if (cxn) { cxn.addEventListener('input', () => { S.extraNome = cxn.value; }); cxn.addEventListener('blur', () => { cxn.value = S.extraNome = maiusc1(cxn.value.trim()) || 'Extra'; desenharConsumo(); }); }
      // Zerar: apaga os pagamentos por consumo desta comanda e tudo volta a ficar em aberto
      const zr = $('#consZerar');
      if (zr) zr.addEventListener('click', () => {
        const zb = $('#consZerarBox'); zb.hidden = false; zr.hidden = true;
        zb.innerHTML = `<p class="cli-modal__aviso"><b>Zerar ${PP.length} ${PP.length === 1 ? 'pagamento' : 'pagamentos'} (${brl(jaPago)})?</b> Todos os itens voltam a ficar em aberto e a divisão das bebidas é desfeita. Se alguém já pagou, devolva ou cobre de novo.</p>
          <div class="pilulas acoes-lados"><button type="button" class="btn" id="consZerarNao">Não zerar</button><button type="button" class="btn btn--perigo" id="consZerarSim">Sim, zerar</button></div>`;
        $('#consZerarNao').addEventListener('click', () => { zb.hidden = true; zb.innerHTML = ''; zr.hidden = false; });
        $('#consZerarSim').addEventListener('click', async () => {
          const bt = $('#consZerarSim'); bt.disabled = true; bt.textContent = 'Zerando…';
          const antes = mesaTela.pago; mesaTela.pago = 0;
          const { error } = await sb.rpc('resetar_pagamentos_parciais', { p_pedido: p.id });
          if (error) { mesaTela.pago = antes; bt.disabled = false; bt.textContent = 'Sim, zerar'; return aviso('Não foi possível zerar: ' + error.message); }
          cache = {}; aviso('Pagamentos zerados. A comanda está toda em aberto de novo.'); rotear();
        });
      });
      // Imprimir: a conta só do que este cliente vai pagar (ou do pagamento já feito, no histórico)
      // Quais bebidas entram na divisão (ex.: 1 Refri 1,5L (Coca-Cola)), para sair na comanda impressa
      const bebidasDe = (pares) => { const m = new Map(); (pares || []).forEach(([l, u]) => { const x = UN.find((y) => y.l === l && y.u === u); if (x) { const nm = nomeItem(x.it); m.set(nm, (m.get(nm) || 0) + 1); } }); return [...m].map(([nm, q]) => `${q} · ${nm}`); };
      const bebidasDivisao = () => { const E = estado(); return bebidasDe(E.rat ? E.rat.rateio_unidades : B.comeca || []); };
      const contaCliente = (n, uns, linhaBeb, valorBeb, partes, valor, recebido, extraV, extraN, listaBeb) => {
        partes = (partes || []).filter((x) => x.valor > 0);
        const din = (partes.find((x) => x.forma === 'Dinheiro') || { valor: 0 }).valor;
        const porLinha = new Map();
        uns.forEach((x) => { const k = x.l; const a = porLinha.get(k) || { it: x.it, qtd: 0, sub: 0 }; a.qtd++; a.sub = r2(a.sub + x.v); porLinha.set(k, a); });
        const itens = [...porLinha.values()].map((a) => Object.assign({}, a.it, { qtd: a.qtd, subtotal: a.sub, preco_unit: r2(a.sub / a.qtd) }));
        if (valorBeb > 0) itens.push({ id: 'bebidas_div', nome: linhaBeb, qtd: 1, preco_unit: valorBeb, subtotal: valorBeb, completo: false, adicionais: [], bebidas: listaBeb || [] });
        return Object.assign({}, p, { itens, molhos: [], maionese_qtd: 0, total: valor, desconto: 0, taxa_entrega: 0, acrescimo: n0(extraV), acrescimo_nome: extraN || null,
          cliente_nome: (p.recebimento === 'Mesa' && p.mesa ? 'Mesa ' + p.mesa + ' · ' : '') + (p.cliente_nome ? String(p.cliente_nome).trim() + ' · ' : '') + 'Cliente ' + n,
          aberto: !partes.length, pagamento: partes.map((x) => x.forma).join(' + '), pagamentos: partes.length ? partes : null,
          valor_pago: din ? (recebido || din) : null, troco: din ? Math.max(0, r2((recebido || din) - din)) : null });
      };
      $('#consImprimir').addEventListener('click', () => {
        imprimir(contaCliente(proximo, selUn, B.texto, B.valor, partesC(), total, lerValor(S.recebido), ex, exNome, bebidasDivisao()), ['completa'], true);
      });
      const it2 = $('#consImpTudo');
      if (it2) it2.addEventListener('click', () => {
        const porCliente = PP.map((x) => {
          const nomes = (x.unidades || []).map(([l, u]) => UN.find((y) => y.l === l && y.u === u)).filter(Boolean).map((y) => nomeItem(y.it));
          const cont = {}; nomes.forEach((n) => { cont[n] = (cont[n] || 0) + 1; });
          const ratU = (PP.find((y) => y.rateio_n) || {}).rateio_unidades, lb = x.rateio_cotas ? bebidasDe(ratU).join(', ') : '';
          const beb = x.rateio_cotas ? `${x.rateio_cotas} ${x.rateio_cotas === 1 ? 'cota' : 'cotas'} das bebidas${lb ? ' (' + lb + ')' : ''}` : '';
          return { seq: x.seq, forma: formasTxt(x), valor: n0(x.valor), recebido: n0(x.recebido), troco: n0(x.troco), itens: [Object.entries(cont).map(([n, q]) => q + ' · ' + n).join(', '), beb, n0(x.extra) > 0 ? (x.extra_nome || 'Extra') + ' ' + brl(x.extra) : ''].filter(Boolean).join(' + ') };
        });
        imprimir(Object.assign({}, p, { porCliente }), ['completa'], true);
      });
      box.querySelectorAll('[data-himp]').forEach((b) => b.addEventListener('click', () => {
        const x = PP.find((y) => String(y.seq) === b.dataset.himp); if (!x) return;
        const uns = (x.unidades || []).map(([l, u]) => UN.find((y) => y.l === l && y.u === u)).filter(Boolean);
        const vb = n0(x.rateio_valor) || r2(n0(x.valor) - n0(x.extra) - uns.reduce((a, y) => a + y.v, 0));
        const tb = x.rateio_cotas ? `Bebidas divididas: ${x.rateio_cotas} ${x.rateio_cotas === 1 ? 'cota' : 'cotas'}` : 'Bebidas';
        const E0 = estado(), listaB = x.rateio_cotas ? bebidasDe(E0.rat ? E0.rat.rateio_unidades : x.rateio_unidades) : [];
        imprimir(contaCliente(x.seq, uns, tb, vb > 0.004 ? vb : 0, formasDePag(x), n0(x.valor), n0(x.recebido), x.extra, x.extra_nome, listaB), ['completa'], true);
      }));
      const lp = $('#consLimpar'); if (lp) lp.addEventListener('click', () => { S.sel.clear(); S.quitar = false; S.cotas = E.rat ? 1 : S.cotas; S.linhas = []; S.recebido = ''; S.extra = ''; desenharConsumo(); });
      $('#consPagar').addEventListener('click', async () => {
        const ev = { target: $('#consPagar') };
        if (ev.target.disabled) return;
        const er = (t) => { $('#consErro').textContent = t; $('#consErro').hidden = false; };
        if (B.falta) return er(B.falta);
        if (!prontoC()) return er(faltaC() > 0 ? 'Ainda falta ' + brl(faltaC()) + '. Toque em outra forma para pagar o resto.' : 'Confira os valores das formas de pagamento.');
        const rec = dinC() ? lerValor(S.recebido) : 0;
        if (rec && rec < dinC()) return er('O dinheiro entregue não cobre ' + brl(dinC()) + '.');
        ev.target.disabled = true; ev.target.textContent = 'Registrando…';
        const pagoAntes = mesaTela.pago; mesaTela.pago = r2(jaPago + total); // o aviso de outro aparelho não recarrega a tela no meio do pagamento
        const unidades = [...S.sel].map((k) => k.split(':').map(Number)).concat(B.extras || []);
        let res;
        try {
          res = await sb.rpc('registrar_pagamento_parcial', { p_pedido: p.id, p_unidades: unidades, p_bebidas: B.modo || null, p_rateio_unidades: B.comeca || null, p_rateio_n: B.n || null, p_cotas: B.k || 0, p_forma: null, p_recebido: rec || null, p_esperado: totalItens, p_formas: partesC(), p_extra: ex, p_extra_nome: exNome });
        } catch (e) { res = { error: { message: 'sem conexão. Confira antes de tentar de novo.' } }; }
        if (res.error) { if (mesaTela) mesaTela.pago = pagoAntes; er('Não foi possível registrar: ' + res.error.message); if (/mudaram|já foi|atualizar/.test(res.error.message)) { cache = {}; setTimeout(rotear, 1500); } else { ev.target.disabled = false; ev.target.innerHTML = IC.ok + 'Confirmar pagamento · ' + brl(total); } return; }
        const d = res.data || {};
        cache = {};
        if (d.fechou) { mesaTela = null; aviso(nomeMesa(p) + (avulso ? ' pago por completo e fechado.' : ' paga por completo e fechada.'), 'pago'); location.hash = '#/pedidos'; return; }
        mesaTela.pago = r2(jaPago + total);
        aviso(`Cliente ${proximo} pagou ${brl(total)}. Falta ${brl(n0(d.falta))}.`, 'pago');
        ficarConsumo.add(p.id); // logo depois de registrar, continua no Pagar por consumo
        rotear();
      });
    }
    const modoBtns = document.querySelectorAll('[data-modo]');
    const trocarModo = (m) => {
      modoBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === m)));
      $('#formConta').hidden = m === 'consumo'; $('#consumo').hidden = m !== 'consumo';
      if (m === 'consumo') desenharConsumo();
    };
    modoBtns.forEach((b) => b.addEventListener('click', () => trocarModo(b.dataset.modo)));
    if (!mensal) {
      sb.from('pagamentos_parciais').select('*').eq('pedido_id', p.id).order('seq').then(({ data }) => {
        PP = data || [];
        // Sempre abre em Pagar tudo; Pagar por consumo só quando a pessoa toca (ou logo depois de registrar um pagamento por consumo)
        if (ficarConsumo.delete(p.id)) trocarModo('consumo'); else if (!$('#consumo').hidden) desenharConsumo();
      });
    }
    // Pedido avulso (site, entrega, retirada, balcão): a forma que o cliente escolheu já vem marcada; dá para trocar
    if (avulso && !F.linhas.length) {
      const ps0 = Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos : (p.pagamento ? p.pagamento.split(' + ').map((f) => ({ forma: f, valor: p.pagamento.includes('+') ? 0 : p.total })) : []);
      F.linhas = ps0.filter((x) => FORMAS.includes(x.forma)).map((x) => ({ forma: x.forma, valor: valorTxt(n0(x.valor)) }));
      if (n0(p.valor_pago)) F.recebido = valorTxt(n0(p.valor_pago));
    }
    desenhar();
  }
  // Soma itens à comanda: lê a versão mais nova e só grava se ninguém mexeu nela nesse meio tempo
  const ficarConsumo = new Set();
  async function acrescentarNaMesa(id, d) {
    for (let i = 0; i < 4; i++) {
      const { data: p, error } = await sb.from('pedidos').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!p) throw new Error('o pedido não foi encontrado.');
      // Pedido finalizado: volta a ficar aberto e o que já foi pago continua pago (só os itens novos ficam para pagar)
      if (!p.aberto) { const rr = await sb.rpc('reabrir_para_acrescentar', { p_pedido: id }); if (rr.error) throw rr.error; continue; }
      const em = new Date().toISOString();
      const novos = (d.itens || []).map((it) => Object.assign({}, it, { em }));
      const itens = (p.itens || []).concat(novos);
      const lim = ehMensal(p) ? 300 : 60; // conta de mensalista junta pedidos de vários dias
      if (itens.length > lim) throw new Error(`a comanda chegou ao limite de ${lim} linhas. Feche esta e abra outra.`);
      const r = await sb.from('pedidos').update({
        itens, molhos: [...new Set((p.molhos || []).concat(d.molhos || []))], maionese_qtd: Math.min(20, n0(p.maionese_qtd) + n0(d.maionese_qtd)), total: r2(n0(p.total) + n0(d.total))
      }).eq('id', id).eq('aberto', true).eq('total', p.total).select('*');
      if (r.error) throw r.error;
      if (r.data && r.data.length) return Object.assign({}, r.data[0], { itens: novos, molhos: d.molhos || [], maionese_qtd: n0(d.maionese_qtd), total: n0(d.total), criado_em: em, acrescimo: true });
    }
    throw new Error('a comanda está sendo alterada em outro aparelho. Tente de novo.');
  }

  async function telaPedido(id) {
    carregando();
    const { data, error } = await sb.from('pedidos').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    const p = data || achados.get(id), soVer = !data; // achado pelo número: ver e imprimir
    if (p && p.aberto) return telaMesa(p);
    if (!p) { C().innerHTML = `<div class="card"><h2>Pedido não encontrado</h2><p class="vazio">${souAdmin ? 'Ele pode ter sido apagado.' : 'Se ele for de outra data, pesquise pelo número completo em Pedidos.'}</p><a class="btn" href="#/pedidos">Voltar para Pedidos</a></div>`; return; }
    const tel = chaveTel(p.cliente_tel), ps = Array.isArray(p.pagamentos) ? p.pagamentos : [];
    const linha = (rot, val) => (val ? `<div class="ped__linha"><span>${rot}</span><b>${val}</b></div>` : '');
    const itens = (p.itens || []).map((it) => `<tr>
        <td class="num" style="white-space:nowrap"><b>${esc(it.qtd)} ·</b></td>
        <td><b>${esc(nomeItem(it))}</b>${it.adicionais && it.adicionais.length ? `<div class="ped__sub">+ ${esc(it.adicionais.join(', '))}</div>` : ''}${it.completo ? '<div class="ped__sub">Completo</div>' : ''}${it.sem && it.sem.length && !it.completo ? `<div class="ped__sub ped__sem">SEM: ${esc(it.sem.join(', '))}</div>` : ''}${it.ingredientes && !it.completo && !(it.sem && it.sem.length) ? `<div class="ped__sub">Só com: ${esc(it.ingredientes.join(', '))}</div>` : ''}${it.obs ? `<div class="ped__sub"><i>Preparo: ${esc(it.obs)}</i></div>` : ''}</td>
        <td class="num">${brl(it.subtotal)}</td></tr>`).join('');
    const site = p.origem === 'site' && !/^SIM-/.test(p.numero || '');
    const sub = (it) => `${it.adicionais && it.adicionais.length ? `<small>+ ${esc(it.adicionais.join(', '))}</small>` : ''}${it.completo ? '<small>Completo</small>' : ''}${it.sem && it.sem.length && !it.completo ? `<small class="ped__sem">SEM: ${esc(it.sem.join(', '))}</small>` : ''}${it.ingredientes && !it.completo && !(it.sem && it.sem.length) ? `<small>Só com: ${esc(it.ingredientes.join(', '))}</small>` : ''}${it.obs ? `<small><i>Preparo: ${esc(it.obs)}</i></small>` : ''}`;
    const itensC = (p.itens || []).map((it) => `<div class="mesa__item"><span>${esc(it.qtd)} ·</span><span>${esc(nomeItem(it))}${sub(it)}</span><b>${brl(it.subtotal)}</b></div>`).join('');
    const lC = (rot, val) => `<p class="cmdp__linha"><span>${rot}</span><b>${val}</b></p>`;
    const contas = (n0(p.desconto) > 0 || n0(p.taxa_entrega) > 0 || n0(p.acrescimo) > 0 ? lC('Subtotal', brl(subtotalPed(p))) + (n0(p.desconto) > 0 ? lC('Desconto', '− ' + brl(p.desconto)) : '') + (n0(p.taxa_entrega) > 0 ? lC('Entrega', '+ ' + brl(p.taxa_entrega)) : '') + (n0(p.acrescimo) > 0 ? lC(esc(nomeExtra(p)), '+ ' + brl(p.acrescimo)) : '') : '')
      + (ps.length > 1 ? ps.map((x) => lC(esc(x.forma), brl(x.valor))).join('') : '')
      + (formasDe(p).includes('Dinheiro') && p.valor_pago ? lC('Din. Espécie', brl(p.valor_pago)) + lC('Troco', p.troco > 0 ? brl(p.troco) : 'Sem troco') : '');
    C().innerHTML = `<section class="faixa"><div><a class="ped__voltar" href="#/pedidos">← Pedidos</a>
        <h1>Pedido #${esc(p.numero)}</h1>
        <p>${dataBR(p.criado_em)} às ${horaBR(p.criado_em)} · ${esc(recebTxt(p))} · ${p.origem === 'balcao' ? 'feito no balcão' : 'feito pelo site'}</p></div>
        ${soVer ? '' : `<div class="pilulas"><a class="btn btn--amarelo btn--na-faixa" data-perm="acrescentar" href="#/adicionar/${p.id}">${IC.mais}Adicionar itens</a><a class="btn btn--preto" data-perm="editar" href="#/editar/${p.id}">Editar</a>${pode('acrescentar') || pode('editar') ? `<button type="button" class="btn btn--preto" id="pedReabrir">${IC.reabrir}Reabrir comanda</button>` : ''}<button type="button" class="btn btn--perigo" data-perm="cancelar" id="pedApagar">Apagar</button></div>`}</section>
      <div class="mesa"><div class="mesa__comanda"><div class="cmd cmd--grande${p.aberto && site ? ' cmd--site' : ''}"><div class="cmd__papel">
          ${p.aberto ? '' : `<p class="cmd__pago">${IC.ok}PAGO</p>`}
          <div class="cmd__topo cmd__topo--num"><strong class="cmd__num">#${esc(p.numero)}</strong>${/^SIM-/.test(p.numero) ? '<span class="tag tag--sim">Simulação</span>' : `<span class="tag ${p.origem === 'balcao' ? 'tag--balcao' : ''}">${p.origem === 'balcao' ? 'Balcão' : 'Site'}</span>`}</div>
          <div class="cmd__quem"><span>${esc(p.cliente_nome || 'NÃO INFORMADO')}</span><span>${dataBR(p.criado_em).slice(0, 5)} · ${horaBR(p.criado_em)}</span></div>
          <div class="mesa__grupo">${itensC}</div>
          ${p.molhos && p.molhos.length ? `<p class="cmd__obs">Molhos: ${esc(molhosTxt(p))}</p>` : ''}${p.observacao ? `<p class="cmd__obs">Obs.: ${esc(p.observacao)}</p>` : ''}
          <div class="cmd__receb">${p.recebimento === 'Entrega' ? IC.moto : p.recebimento === 'Mesa' ? IC.mesa : IC.sacola}<span>${esc(recebTxt(p))}${p.recebimento === 'Entrega' && p.bairro ? ' · ' + esc(p.bairro) : ''}</span></div>
          ${contas ? `<div class="cmdp__contas">${contas}</div>` : ''}
          <div class="cmd__total"><span>${esc(formasDe(p).join(' + '))}</span><b>${brl(p.total)}</b></div>
          <p class="cmdp__rot">Imprimir</p>
          <div class="cmd__vias cmdp__vias">${[...VIAS.map((v) => [v, NOME_VIA[v]]), ['todas', 'Todas']].map(([v, n]) => `<button type="button" class="btn" data-via="${v}">${n}</button>`).join('')}</div></div></div></div>
        <div class="mesa__lado">
          <div class="card pc"><p class="pc__rot">Cliente</p>
            <p class="pc__nome">${esc(p.cliente_nome || 'NÃO INFORMADO')}</p>
            ${tel ? `<p class="pc__info">${IC.fone}<span>${esc(telFmt(tel))}</span></p>` : '<p class="pc__info pc__info--vazio">Sem telefone</p>'}
            <div class="pc__acoes">${tel && p.cliente_nome && !soVer ? `<a class="btn btn--preto" href="#/cliente/${tel}">${IC.pessoa}Ver cliente</a>` : ''}${tel ? `<a class="btn btn--whats" href="https://wa.me/55${tel}" target="_blank" rel="noopener">${IC.whats}WhatsApp</a><a class="btn" href="tel:+55${tel}">${IC.fone}Ligar</a>` : ''}</div>
          </div>
          <div class="card pc"><p class="pc__rot">${p.recebimento === 'Entrega' ? 'Endereço de entrega' : 'Recebimento'}</p>
            <p class="pc__receb">${p.recebimento === 'Entrega' ? IC.moto : p.recebimento === 'Mesa' ? IC.mesa : IC.sacola}<span>${esc(recebTxt(p))}</span></p>
            ${p.rua ? `<p class="pc__nome pc__nome--end">${esc(p.rua)}${p.numero_end ? ', ' + esc(p.numero_end) : ''}</p>
              <dl class="pc__dados">${p.complemento || p.sem_complemento ? `<div><dt>Complemento</dt><dd>${p.complemento ? esc(p.complemento) : 'Sem complemento'}</dd></div>` : ''}${p.bairro ? `<div><dt>Bairro</dt><dd>${esc(p.bairro)}</dd></div>` : ''}${p.cep ? `<div><dt>CEP</dt><dd>${esc(p.cep)}</dd></div>` : ''}${p.referencia ? `<div><dt>Referência</dt><dd>${esc(p.referencia)}</dd></div>` : ''}</dl>
              <div class="pc__acoes"><a class="btn btn--mapa" href="${esc(mapa(p))}" target="_blank" rel="noopener">${IC.pino}Ver no mapa</a><button type="button" class="btn" id="pcCopiar">${IC.copiar}Copiar endereço</button></div>` : (p.recebimento === 'Entrega' ? '<p class="pc__info pc__info--vazio">Sem endereço</p>' : '')}
          </div>
        </div></div>`;
    const rb = $('#pedReabrir');
    if (rb) rb.addEventListener('click', async () => {
      if (!rb.classList.contains('conf')) { rb.classList.add('conf'); const t0 = rb.innerHTML; rb.lastChild.textContent = 'Reabrir? Toque de novo'; rb.__t = setTimeout(() => { rb.classList.remove('conf'); rb.innerHTML = t0; }, 4000); return; }
      clearTimeout(rb.__t); rb.disabled = true;
      const { error } = await sb.rpc('reabrir_comanda', { p_pedido: p.id });
      if (error) { rb.disabled = false; return aviso('Não foi possível reabrir: ' + error.message); }
      cache = {}; avisoRapido('✓ Comanda reaberta · o que já foi pago continua pago'); telaPedido(p.id);
    });
    const cp = $('#pcCopiar');
    if (cp) cp.addEventListener('click', async () => {
      const t = [`${p.rua || ''}${p.numero_end ? ', ' + p.numero_end : ''}`, p.complemento, p.bairro, p.cep ? 'CEP ' + p.cep : '', p.referencia ? 'Ref.: ' + p.referencia : ''].filter(Boolean).join(' - ');
      try { await navigator.clipboard.writeText(t); avisoRapido('✓ Endereço copiado'); } catch (e) { avisoRapido('Não foi possível copiar'); }
    });
    C().querySelectorAll('[data-via]').forEach((b) => b.addEventListener('click', () => imprimir(p, b.dataset.via === 'todas' ? VIAS : [b.dataset.via], b.dataset.via !== 'todas')));
    const ap = $('#pedApagar');
    if (!ap) return;
    ap.addEventListener('click', async () => {
      if (!ap.classList.contains('conf')) { ap.classList.add('conf'); ap.textContent = 'Confirmar exclusão?'; setTimeout(() => { ap.classList.remove('conf'); ap.textContent = 'Apagar'; }, 4000); return; }
      const { error: e2 } = await sb.from('pedidos').delete().eq('id', p.id);
      if (e2) return aviso('Não foi possível apagar: ' + e2.message);
      cache = {}; aviso('Pedido apagado.'); location.hash = '#/pedidos';
    });
  }

  // ---------- Resumo da noite: marca o que entra, confere na tela e imprime na térmica ----------
  const RESUMO_OP = [
    ['fat', 'Valor bruto, descontos e líquido'], ['qtd', 'Quantidade de pedidos'], ['ticket', 'Ticket médio'],
    ['formas', 'Quanto entrou em cada forma de pagamento'], ['dinheiro', 'Dinheiro: recebido e troco'], ['desc', 'Descontos dados'],
    ['receb', 'Como o cliente recebeu (entrega, retirada, mesa…)'], ['origem', 'Onde o pedido foi feito (site ou painel)'], ['entregas', 'Entregas: quantidade e taxas de entrega'], ['itens', 'Itens vendidos'], ['adic', 'Adicionais vendidos'],
    ['horas', 'Primeiro e último pedido'], ['abertas', 'Pedidos ainda em aberto'], ['mensal', 'Mensalistas: em aberto e pago'], ['lista', 'Lista dos pedidos']
  ];
  const RES_KEY = 'll_resumo_op';
  const isoNoite = (t) => noite(t).toLocaleDateString('en-CA', { timeZone: TZ });
  function resumoEscolhas() {
    try { const v = JSON.parse(localStorage.getItem(RES_KEY) || 'null'); if (Array.isArray(v)) return new Set(v); } catch (e) { /* */ }
    return new Set(['fat', 'qtd', 'ticket', 'formas', 'dinheiro', 'desc', 'receb', 'itens']);
  }
  // Da noite "de" até a noite "ate" (cada noite vai da hora da virada até a virada seguinte)
  async function pedidosDaNoite(de0, ate0) {
    const ini = new Date(Date.parse(de0 + 'T00:00:00-03:00') + virada * 36e5), fim = new Date(Date.parse(ate0 + 'T00:00:00-03:00') + virada * 36e5 + 864e5);
    let todos = [], de = 0;
    for (;;) {
      const { data, error } = await sb.from('pedidos').select('*').gte('criado_em', ini.toISOString()).lt('criado_em', fim.toISOString()).order('criado_em').range(de, de + 999);
      if (error) throw error;
      todos = todos.concat(data);
      if (data.length < 1000) break;
      de += 1000;
    }
    return todos.filter((p) => !/^SIM-/.test(p.numero || ''));
  }
  function resumoHtml(de0, ate0, todos, op, contasMensal) {
    const ps = todos.filter((p) => !p.aberto), abertas = todos.filter((p) => p.aberto && !ehMensal(p));
    const fat = ps.reduce((a, p) => a + n0(p.total), 0), n = ps.length;
    const L = (a, b) => `<p class="c-linha"><span>${esc(a)}</span><b>${esc(b)}</b></p>`;
    const T = (t) => `<hr><p class="c-tit">${t}</p>`;
    const partesDe = (p) => (Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos : [{ forma: p.pagamento || 'Sem forma', valor: p.total }]);
    const somaPor = (lista, k, v) => { const m = new Map(); lista.forEach((x) => { const c = k(x); m.set(c, (m.get(c) || 0) + v(x)); }); return [...m]; };
    const br = (x) => x.split('-').reverse().join('/'), umaNoite = de0 === ate0;
    let h = `<p class="c-dest c-dest--resumo">${umaNoite ? 'RESUMO DA NOITE' : 'RESUMO'}</p><p class="c-loja">LEANDRO'S LANCHES</p><p class="c-num">${umaNoite ? br(de0) : br(de0).slice(0, 5) + ' a ' + br(ate0)}</p>
      <p class="c-data">Impresso em ${dataBR(Date.now()).slice(0, 5)} às ${horaBR(Date.now())}</p>`;
    if (op.has('fat') || op.has('qtd') || op.has('ticket')) {
      h += T('GERAL');
      // Bruto: soma dos pedidos antes dos descontos; líquido: o que entrou de fato (o total de cada pedido já vem com o desconto)
      const descT = ps.reduce((a2, p) => a2 + n0(p.desconto), 0);
      if (op.has('fat')) h += L('Valor bruto', brl(fat + descT)) + L('Descontos', (descT ? '− ' : '') + brl(descT)) + `<p class="c-total c-total--liq"><span>LÍQUIDO</span><span>${brl(fat)}</span></p>`;
      if (op.has('qtd')) h += L('Pedidos', n);
      if (op.has('ticket')) h += L('Ticket médio', brl(n ? fat / n : 0));
    }
    if (op.has('formas')) {
      // Quanto entrou em cada forma (pagamento dividido conta a parte de cada uma), sempre as quatro, mesmo zeradas
      h += T('PAGAMENTOS');
      const tudo = [].concat(...ps.map(partesDe)), nomes = {};
      const outras = [...new Set(tudo.map((x) => x.forma))].filter((x) => !FORMAS.includes(x));
      h += FORMAS.concat(outras).map((k) => {
        const l = tudo.filter((x) => x.forma === k);
        return `<p class="c-linha"><span>${esc(nomes[k] || k)}${l.length ? ` <small>(${l.length})</small>` : ''}</span><b>${brl(l.reduce((a2, x) => a2 + n0(x.valor), 0))}</b></p>`;
      }).join('');
      h += `<p class="c-linha c-linha--soma"><span>Total</span><b>${brl(tudo.reduce((a2, x) => a2 + n0(x.valor), 0))}</b></p>`;
    }
    if (op.has('dinheiro')) {
      const din = ps.filter((p) => formasDe(p).includes('Dinheiro'));
      const vendas = din.reduce((s, p) => s + n0((partesDe(p).find((x) => x.forma === 'Dinheiro') || {}).valor), 0);
      h += T('DINHEIRO') + L('Vendas', brl(vendas)) + L('Recebido', brl(din.reduce((s, p) => s + (n0(p.valor_pago) || n0((partesDe(p).find((x) => x.forma === 'Dinheiro') || {}).valor)), 0))) + L('Troco dado', brl(din.reduce((s, p) => s + n0(p.troco), 0)));
    }
    if (op.has('desc')) {
      const cd = ps.filter((p) => n0(p.desconto) > 0);
      h += T('DESCONTOS') + L('Pedidos', cd.length) + L('Total', brl(cd.reduce((s, p) => s + n0(p.desconto), 0)));
    }
    if (op.has('receb')) {
      h += T('COMO O CLIENTE RECEBEU');
      const rc = [...new Set(ps.map((p) => p.recebimento || 'Outro'))].sort((x, y) => ['Entrega', 'Retirada', 'Mesa'].indexOf(x) - ['Entrega', 'Retirada', 'Mesa'].indexOf(y));
      h += rc.map((k) => { const l = ps.filter((p) => (p.recebimento || 'Outro') === k); return L(k + ' (' + l.length + ')', brl(l.reduce((s, p) => s + n0(p.total), 0))); }).join('') || L('Sem vendas', '—');
    }
    if (op.has('entregas')) {
      const en = ps.filter((p) => p.recebimento === 'Entrega'), tx = en.reduce((s, p) => s + n0(p.taxa_entrega), 0), comTx = en.filter((p) => n0(p.taxa_entrega) > 0);
      h += T('ENTREGAS') + L('Entregas feitas', en.length) + L('Total das taxas', brl(tx))
        + (comTx.length ? L('Média por entrega', brl(tx / comTx.length)) : '')
        + (en.length - comTx.length ? L('Sem taxa informada', en.length - comTx.length) : '')
        + L('Valor dos pedidos (com a taxa)', brl(en.reduce((s, p) => s + n0(p.total), 0)));
    }
    if (op.has('origem')) {
      h += T('ONDE O PEDIDO FOI FEITO');
      h += [['site', 'Site'], ['balcao', 'Painel (balcão)']].map(([k, nome]) => { const l = ps.filter((p) => (p.origem === 'balcao') === (k === 'balcao')); return l.length ? L(nome + ' (' + l.length + ')', brl(l.reduce((s, p) => s + n0(p.total), 0))) : ''; }).join('') || L('Sem vendas', '—');
    }
    if (op.has('itens')) {
      const it = contar(itensDe(ps), (x) => nomeItem(x), (x) => x.qtd);
      h += T('ITENS VENDIDOS') + (it.map(([k, q]) => `<p class="c-conf">${esc(q)} · ${esc(k)}</p>`).join('') || '<p>Nenhum</p>');
    }
    if (op.has('adic')) {
      const ad = contar([].concat(...itensDe(ps).map((x) => (x.adicionais || []).map((nome) => ({ nome, q: x.qtd })))), (x) => x.nome, (x) => x.q);
      h += T('ADICIONAIS') + (ad.map(([k, q]) => `<p class="c-conf">${esc(q)} · ${esc(k)}</p>`).join('') || '<p>Nenhum</p>');
    }
    if (op.has('horas') && ps.length) h += T('HORÁRIOS') + L('Primeiro pedido', (umaNoite ? '' : dataBR(ps[0].criado_em).slice(0, 5) + ' ') + horaBR(ps[0].criado_em)) + L('Último pedido', (umaNoite ? '' : dataBR(ps[ps.length - 1].criado_em).slice(0, 5) + ' ') + horaBR(ps[ps.length - 1].criado_em));
    if (op.has('mensal')) { // em aberto: todas as contas de mensalista abertas agora; pago: as que foram pagas no período
      const ab = contasMensal || [], pagos = ps.filter(ehMensal);
      h += T('MENSALISTAS') + L('Em aberto', brl(ab.reduce((a2, p) => a2 + n0(p.total), 0))) + L('Contas abertas', ab.length)
        + L('Pago', brl(pagos.reduce((a2, p) => a2 + n0(p.total), 0))) + L('Contas pagas', pagos.length);
    }
    if (op.has('abertas')) h += T('AINDA EM ABERTO') + (abertas.map((p) => L(nomeMesa(p), brl(p.total))).join('') || '<p>Nenhuma</p>');
    if (op.has('lista')) h += T('PEDIDOS') + (ps.map((p) => L('#' + p.numero + ' ' + (umaNoite ? '' : dataBR(p.criado_em).slice(0, 5) + ' ') + horaBR(p.criado_em), brl(p.total))).join('') || '<p>Nenhum</p>');
    return h + '<p class="c-corte">- - - - - corte aqui - - - - -</p>';
  }
  async function abrirResumo() {
    if ($('#resumoNoite')) return;
    const op = resumoEscolhas(), hoje = isoNoite(Date.now());
    let de0 = hoje, ate0 = hoje, todos = [], contasMensal = [];
    const fundo = document.createElement('div');
    fundo.className = 'trava'; fundo.id = 'resumoNoite';
    fundo.innerHTML = `<div class="trava__card resumo" role="dialog" aria-modal="true" aria-labelledby="resumoTit">
        <button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <div class="resumo__op"><h2 id="resumoTit">Resumo</h2>
          <div class="resumo__datas"><label class="campo">De<input type="date" id="resumoDe" value="${hoje}" max="${hoje}"${souAdmin ? '' : ` min="${somaDias(hoje, -1)}"`}></label><label class="campo">Até<input type="date" id="resumoAte" value="${hoje}" max="${hoje}"${souAdmin ? '' : ` min="${somaDias(hoje, -1)}"`}></label></div>
          <div class="resumo__atalhos"><button type="button" class="btn btn--peq" data-dias="0">Hoje</button><button type="button" class="btn btn--peq" data-dias="ontem">Ontem</button>${souAdmin ? '<button type="button" class="btn btn--peq" data-dias="6">7 dias</button><button type="button" class="btn btn--peq" data-dias="mes">Este mês</button>' : ''}</div>
          <p class="resumo__dica">Marque o que vai sair na comanda</p>
          <div class="resumo__lista">${RESUMO_OP.map(([k, t]) => `<label class="check"><input type="checkbox" value="${k}"${op.has(k) ? ' checked' : ''}>${t}</label>`).join('')}</div>
          <div class="resumo__atalhos"><button type="button" class="btn btn--peq" data-todos="1">Marcar tudo</button><button type="button" class="btn btn--peq" data-todos="0">Desmarcar tudo</button></div>
          <button type="button" class="btn btn--amarelo" id="resumoImp">${IC.imp}Imprimir resumo</button></div>
        <div class="resumo__papel"><style>${COMANDA_CSS}</style><div class="comanda" id="resumoPrevia"><p class="carregando">Carregando…</p></div></div>
      </div>`;
    document.body.appendChild(fundo);
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('hashchange', fechar); };
    document.addEventListener('keydown', tecla);
    window.addEventListener('hashchange', fechar);
    fundo.addEventListener('click', (e) => { if (e.target === fundo || e.target.closest('.trava__x')) fechar(); });
    fundo.querySelector('.trava__x').focus();
    const marcadas = () => new Set([...fundo.querySelectorAll('.resumo__lista input:checked')].map((i) => i.value));
    const desenhar = () => { $('#resumoPrevia').innerHTML = resumoHtml(de0, ate0, todos, marcadas(), contasMensal); };
    async function carregarNoite() {
      $('#resumoPrevia').innerHTML = '<p>Carregando…</p>';
      const pedido = de0 + ate0;
      try { const [r, ab] = await Promise.all([pedidosDaNoite(de0, ate0), carregarAbertos()]); if (pedido !== de0 + ate0) return; todos = r; contasMensal = ab.filter(ehMensal); desenhar(); } catch (e) { $('#resumoPrevia').innerHTML = '<p>Não foi possível carregar. Confira a internet.</p>'; }
    }
    fundo.querySelector('.resumo__lista').addEventListener('change', () => { try { localStorage.setItem(RES_KEY, JSON.stringify([...marcadas()])); } catch (e) { /* */ } desenhar(); });
    fundo.querySelectorAll('[data-todos]').forEach((b) => b.addEventListener('click', () => { fundo.querySelectorAll('.resumo__lista input').forEach((i) => { i.checked = b.dataset.todos === '1'; }); fundo.querySelector('.resumo__lista').dispatchEvent(new Event('change')); }));
    const datas = () => {
      let a2 = $('#resumoDe').value || hoje, b2 = $('#resumoAte').value || hoje;
      if (a2 > b2) [a2, b2] = [b2, a2];
      $('#resumoDe').value = de0 = a2; $('#resumoAte').value = ate0 = b2;
      carregarNoite();
    };
    $('#resumoDe').addEventListener('change', datas);
    $('#resumoAte').addEventListener('change', datas);
    fundo.querySelectorAll('[data-dias]').forEach((b) => b.addEventListener('click', () => {
      const d = new Date(hoje + 'T12:00:00');
      if (b.dataset.dias === 'ontem') { const o = somaDias(hoje, -1); $('#resumoDe').value = o; $('#resumoAte').value = o; datas(); return; }
      if (b.dataset.dias === 'mes') d.setDate(1); else d.setDate(d.getDate() - Number(b.dataset.dias));
      $('#resumoDe').value = d.toISOString().slice(0, 10); $('#resumoAte').value = hoje; datas();
    }));
    $('#resumoImp').addEventListener('click', () => {
      if (!marcadas().size) return aviso('Marque pelo menos um item para imprimir.');
      imprimir({ numero: 'Resumo', html: resumoHtml(de0, ate0, todos, marcadas(), contasMensal) }, ['resumo'], true);
    });
    carregarNoite();
  }

  // ---------- Comanda para impressora térmica 58 mm (POS-5890C, área útil 48 mm) ----------
  // Vias: "cozinha" (sem valores), "completa" (do estabelecimento) e "delivery" (do entregador, só em entregas).
  // As escolhidas saem juntas num só trabalho de impressão, cada uma com o destino no topo.
  const VIAS = ['cozinha', 'completa', 'delivery'];
  const NOME_VIA = { cozinha: 'Cozinha', completa: 'Estabelecimento', delivery: 'Delivery' };
  const viasDe = (p) => VIAS.filter((v) => v !== 'delivery' || p.recebimento === 'Entrega');
  // R$ e o valor nunca se separam na quebra de linha
  const viasHtml = (p, vias) => vias.map((v, i) => `<div class="c-bloco${i ? ' c-bloco--seguinte' : ''}">${comandaHtml(p, v)}</div>`).join('').replace(/R\$ /g, 'R$\u00a0');
  // Subtotal, desconto e taxa de entrega antes do total (só quando houver algum deles)
  // Valor a mais cobrado no fechamento (serviço, embalagem...): o nome é o que o usuário escreveu, "Extra" se não escreveu
  const maiusc1 = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
  // Celular: depois que o teclado abre, rola a tela para o campo escolhido ficar visível (perto do topo, acima do teclado)
  function verCampo(el) {
    const alvo = el.closest('.cx-linha, .conta__linha') || el; // a linha toda (nome da forma + valor), um pouco abaixo do topo, acima do teclado
    const ir = () => { try { alvo.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { alvo.scrollIntoView(true); } };
    setTimeout(ir, 60); setTimeout(ir, 380);
  }
  const nomeExtra = (p) => (p.acrescimo_nome || '').trim() || 'Extra';
  const subtotalPed = (p) => r2(n0(p.total) + n0(p.desconto) - n0(p.taxa_entrega) - n0(p.acrescimo));
  const linhasDesconto = (p) => (n0(p.desconto) > 0 || n0(p.taxa_entrega) > 0 || n0(p.acrescimo) > 0 ? `<p class="c-linha"><span>Subtotal</span><b>${brl(subtotalPed(p))}</b></p>`
    + (n0(p.desconto) > 0 ? `<p class="c-linha"><span>Desconto</span><b>− ${brl(p.desconto)}</b></p>` : '') + (n0(p.taxa_entrega) > 0 ? `<p class="c-linha"><span>Entrega</span><b>+ ${brl(p.taxa_entrega)}</b></p>` : '') + (n0(p.acrescimo) > 0 ? `<p class="c-linha"><span>${esc(nomeExtra(p))}</span><b>+ ${brl(p.acrescimo)}</b></p>` : '') : '');
  // Pagamento na comanda, igual em todas as vias: cada forma com o valor. O dinheiro fica por último e,
  // logo abaixo, uma linha de apoio mostra quanto o cliente entregou (ou com quanto vai pagar) e o troco
  // (na via do entregador, um lembrete embaixo do Pix e do cartão)
  function blocoPagamento(p, entregador) {
    // Conta inteira de uma comanda paga por consumo: cada cliente com o que pagou
    if (Array.isArray(p.porCliente)) {
      const pago = r2(p.porCliente.reduce((a, x) => a + n0(x.valor), 0)), falta = r2(n0(p.total) - pago);
      return '<p class="c-tit">PAGAMENTOS POR CLIENTE</p>' + p.porCliente.map((x) => `<p class="c-linha"><span>Cliente ${esc(x.seq)} · ${esc(x.forma)}</span><b>${brl(x.valor)}</b></p>${x.itens ? `<p class="c-sub c-obs">${esc(x.itens)}</p>` : ''}${n0(x.recebido) > 0 && n0(x.troco) > 0 ? `<p class="c-sub">↳ entregou ${brl(x.recebido)}, troco ${brl(x.troco)}</p>` : ''}`).join('')
        + `<p class="c-linha"><span>RECEBIDO</span><b>${brl(pago)}</b></p>` + (falta > 0.004 ? `<p class="c-troco">FALTA PAGAR: ${brl(falta)}</p>` : '<p class="c-troco">CONTA PAGA</p>');
    }
    if (p.aberto && !p.pagamento) return '<p class="c-troco">CONTA EM ABERTO</p>'; // pedido em aberto que já tem forma escolhida mostra a forma
    const formas = Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos : (p.pagamento ? [{ forma: p.pagamento, valor: p.total }] : []);
    if (!formas.length) return '';
    const partes = formas.filter((x) => x.forma !== 'Dinheiro').concat(formas.filter((x) => x.forma === 'Dinheiro'));
    const nota = (f) => (!entregador ? '' : f === 'Pix' ? 'Confirmar se já foi pago' : f === 'Dinheiro' ? '' : 'Levar maquininha');
    const parteDin = partes.filter((x) => x.forma === 'Dinheiro').reduce((a, x) => a + n0(x.valor), 0);
    const rec = n0(p.valor_pago) || parteDin, troco = n0(p.troco) > 0 ? n0(p.troco) : Math.max(0, r2(rec - parteDin));
    const levar = entregador || p.recebimento === 'Entrega';
    // Só aparece quando o valor foi informado; em entregas e pedidos do site o cliente ainda vai pagar
    const apoio = n0(p.valor_pago) > 0 ? `<p class="c-sub c-apoio">↳ ${levar || p.origem !== 'balcao' ? 'Vai pagar com' : 'Entregou'} ${brl(rec)}</p>` : '';
    return `<p class="c-tit">${partes.length > 1 ? 'PAGAMENTO DIVIDIDO' : 'PAGAMENTO'}</p>` +
      partes.map((x) => `<p class="c-linha"><span>${esc(x.forma)}</span><b>${brl(x.valor)}</b></p>${nota(x.forma) ? `<p class="c-sub c-obs">${nota(x.forma)}</p>` : ''}`).join('') +
      (parteDin > 0 ? `${apoio}<p class="c-troco">${troco > 0 ? (levar ? 'LEVAR TROCO: ' : 'TROCO: ') + brl(troco) : 'SEM TROCO'}</p>` : '');
  }
  function comandaHtml(p, via) {
    if (via === 'resumo') return p.html;
    if (via === 'delivery') return comandaDelivery(p);
    const completa = via === 'completa'; // só a do estabelecimento leva telefone e endereço
    const valores = via !== 'cozinha'; // a da cozinha sai sem preços, total e pagamento
    // Cozinha: o molho que o cliente tirou (ketchup, mostarda) vai na mesma caixa do "Sem" de cada lanche
    const semM = via === 'cozinha' ? molhosSem(p).map((m) => m.toLowerCase()) : [];
    const itens = (p.itens || []).map((it) => {
      const sub = [];
      const tirar = (it.sem && it.sem.length && !it.completo ? it.sem.map((x) => String(x).toLowerCase()) : []).concat(semM.length && ehLanche(it) ? semM : []);
      if (it.completo) sub.push('<p class="c-sub">COMPLETO</p>');
      if (tirar.length) sub.push(`<p class="c-sub c-sem">Sem: ${esc(tirar.join(', '))}</p>`);
      if (!it.completo && !(it.sem && it.sem.length) && it.ingredientes) sub.push(`<p class="c-sub">SÓ COM: ${esc(it.ingredientes.join(', '))}</p>`);
      if (it.adicionais && it.adicionais.length) it.adicionais.forEach((a) => sub.push(`<p class="c-sub">+ ${esc(a)}</p>`));
      if (it.bebidas && it.bebidas.length) it.bebidas.forEach((b) => sub.push(`<p class="c-sub">${esc(b)}</p>`));
      if (it.obs) sub.push(`<p class="c-sub c-obs">Preparo: ${esc(it.obs)}</p>`);
      return `<div class="c-item"><p class="c-nome"><span class="c-qtd">${esc(it.qtd)}</span> · ${esc(nomeItem(it).toUpperCase())}</p>${sub.join('')}${valores ? `<p class="c-preco">${brl(it.subtotal)}</p>` : ''}</div>`;
    }).join('');
    const entrega = p.recebimento === 'Entrega';
    return `<p class="c-dest">${NOME_VIA[via].toUpperCase()}</p><p class="c-loja">LEANDRO'S LANCHES</p>
      <p class="c-num">PEDIDO #${esc(p.numero)}</p>${p.acrescimo ? '<p class="c-alt">ACRÉSCIMO</p>' : ''}${p.alterado ? '<p class="c-alt">PEDIDO ALTERADO</p>' : ''}
      ${completa && entrega ? '' : `<p class="c-modo">${entrega ? 'ENTREGA' : p.recebimento === 'Mesa' ? 'MESA' + (p.mesa ? ' ' + esc(p.mesa) : '') : ehMensal(p) ? 'MENSALISTA' : 'RETIRADA'}</p>`}
      <p class="c-data">${dataBR(p.criado_em)} às ${horaBR(p.criado_em)}</p>
      <hr>
      ${completa ? (p.cliente_nome ? `<p class="c-cli">${esc(p.cliente_nome)}</p>` : '') + (p.cliente_tel ? `<p>${esc(telFmt(p.cliente_tel))}</p>` : '') : nomeCurto(p)}
      ${completa && entrega && p.rua ? `<p class="c-end">${esc(p.rua)}, ${esc(p.numero_end || '')}</p>${p.complemento ? `<p class="c-end">${esc(p.complemento)}</p>` : ''}<p class="c-end">${esc(p.bairro || '')}</p>${p.referencia ? `<p>Ref.: ${esc(p.referencia)}</p>` : ''}` : ''}
      <hr><p class="c-tit">ITENS</p>${itens}
      ${valores && p.molhos && p.molhos.length ? `<hr><p class="c-tit">MOLHOS</p><p class="c-sub">${esc(molhosTxt(p))}</p>` : ''}
      ${p.observacao ? `<hr><p class="c-tit">OBSERVAÇÃO</p><p>${esc(p.observacao)}</p>` : ''}
      ${valores ? `<hr>${linhasDesconto(p)}<p class="c-total"><span>TOTAL</span><span>${brl(p.total)}</span></p>
      ${blocoPagamento(p)}` : ''}
      ${completa ? '<p class="c-fim">Obrigado pela preferência!</p>' : ''}
      <p class="c-corte">- - - - - corte aqui - - - - -</p>`;
  }
  // Cozinha e entrega: só nome e sobrenome do cliente (sem telefone nem endereço)
  function nomeCurto(p) {
    const n = String(p.cliente_nome || '').trim().split(/\s+/).filter(Boolean);
    if (!n.length) return '';
    return `<p class="c-cli">${esc(n.join(' '))}</p>`; // nome completo
  }
  // Via do entregador: nome, itens para conferir e quanto receber em cada forma
  function comandaDelivery(p) {
    return `<p class="c-dest">DELIVERY</p><p class="c-loja">LEANDRO'S LANCHES</p>
      <p class="c-num">PEDIDO #${esc(p.numero)}</p>${p.alterado ? '<p class="c-alt">PEDIDO ALTERADO</p>' : ''}
      <p class="c-modo">ENTREGA</p>
      <p class="c-data">${dataBR(p.criado_em)} às ${horaBR(p.criado_em)}</p>
      <hr><p class="c-tit">ENTREGAR PARA</p>${nomeCurto(p)}
      <hr><p class="c-tit">CONFERIR ITENS</p>${(p.itens || []).map((it) => `<p class="c-conf">${esc(it.qtd)} · ${esc(nomeItem(it))}</p>`).join('')}
      ${p.molhos && p.molhos.length ? `<p class="c-conf">Molhos: ${esc(molhosTxt(p))}</p>` : ''}
      <hr>${linhasDesconto(p)}<p class="c-total"><span>TOTAL</span><span>${brl(p.total)}</span></p>
      ${blocoPagamento(p, true)}
      <p class="c-corte">- - - - - corte aqui - - - - -</p>`;
  }
  const COMANDA_CSS = `.comanda, .comanda * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .comanda { width: 44mm; word-spacing: -.6px; font: 700 12px/1.12 Arial, Helvetica, sans-serif; color: #000; background: #fff; } .comanda p { margin: 0 0 .3mm; overflow-wrap: break-word; } .comanda hr { border: 0; border-top: 2px dashed #000; margin: 1.2mm 0; } .comanda .c-dest { text-align: center; white-space: nowrap; font-size: min(13.5px, 7.2vw); font-weight: 900; letter-spacing: 0; border-bottom: 3px solid #000; padding-bottom: .8mm; margin-bottom: 1.5mm; } .comanda .c-rua { font-size: 16px; font-weight: 900; } .comanda .c-fone { font-size: 14px; } .comanda .c-conf { font-size: 13px; } .comanda .c-alt { text-align: center; font-size: min(14px, 8vw); font-weight: 900; margin: 1mm 0; } .comanda .c-loja { text-align: center; white-space: nowrap; font-size: min(11.5px, 6.8vw); letter-spacing: 0; } .comanda .c-num { text-align: center; white-space: nowrap; font-size: min(13px, 6.6vw); letter-spacing: -.2px; font-weight: 900; padding: 0; margin: 1mm 0; } .comanda .c-modo { text-align: center; white-space: nowrap; font-size: min(17.5px, 10.5vw); font-weight: 900; border: 2px solid #000; padding: .8mm 0; } .comanda .c-data { text-align: center; font-size: 11px; } .comanda .c-cli { font-size: 15px; font-weight: 900; } .comanda .c-end { font-size: 13px; } .comanda .c-tit { font-size: 11px; letter-spacing: 1px; margin-bottom: .6mm; } .comanda .c-item { margin-bottom: 1mm; } .comanda .c-nome { font-size: 14px; font-weight: 900; } .comanda .c-qtd { font-size: 15.5px; } .comanda .c-sub { font-size: 12.5px; padding-left: 1.5mm; } .comanda .c-sem { border: 2px solid #000; font-weight: 900; padding: .4mm 1mm; margin-left: 0; } .comanda .c-obs { font-style: italic; } .comanda .c-apoio { padding-left: 1mm; letter-spacing: -.2px; } .comanda .c-preco { text-align: right; font-size: 12px; } .comanda .c-total { display: flex; justify-content: space-between; font-size: 16.5px; font-weight: 900; margin: .5mm 0 1mm; } .comanda .c-linha { display: flex; justify-content: space-between; gap: 2mm; font-size: 13px; } .comanda .c-linha b { } .comanda .c-total span { } .comanda .c-dest--resumo { font-size: min(14px, 6.8vw); letter-spacing: -.2px; } .comanda .c-total--liq { font-size: 16px; gap: 2mm; } .comanda .c-linha small { font-size: 10.5px; } .comanda .c-linha--soma { border-top: 2px solid #000; padding-top: .8mm; margin-top: 1mm; font-weight: 900; } .comanda .c-troco { text-align: center; font-size: 12.5px; font-weight: 900; border: 2px solid #000; padding: .8mm 0; margin-top: 1.5mm; } .comanda .c-fim { text-align: center; font-size: 11px; margin-top: 4mm; } .comanda .c-corte { text-align: center; font-size: 9px; margin: 10mm 0 0; } .comanda .c-bloco { padding: 6mm 0 0; } .comanda .c-bloco--seguinte { break-before: avoid; } .comanda, .comanda * { overflow-wrap: break-word; min-width: 0; } .comanda .c-total, .comanda .c-linha { flex-wrap: wrap; column-gap: 2mm; } .comanda .c-total > :last-child, .comanda .c-linha > :last-child { margin-left: auto; text-align: right; }`;
  // Imprime só a comanda. Sem tamanho em @page: com um tamanho diferente do papel do driver, o Chrome
  // centraliza a página e sobra papel em cima e embaixo. Assim ela começa sempre no topo do papel.
  let filaImpressao = Promise.resolve();
  function imprimirJanela(p, vias) {
    if (!p) return filaImpressao;
    filaImpressao = filaImpressao.then(() => new Promise((ok) => {
      document.querySelectorAll('iframe.ll-imprimir').forEach((x) => x.remove()); // sobra de uma impressão anterior
      const fr = document.createElement('iframe');
      fr.className = 'll-imprimir';
      fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:58mm;height:10px;border:0;opacity:0;pointer-events:none';
      document.body.appendChild(fr);
      const d = fr.contentDocument;
      d.open();
      d.write(`<!doctype html><html><head><meta charset="utf-8"><title>Pedido ${esc(p.numero)}</title><style>@page{margin:0}html,body{margin:0;padding:0;background:#fff}.comanda p,.comanda .c-sem{break-inside:avoid}${COMANDA_CSS}.comanda{width:min(44mm,100%);margin:0 auto;box-sizing:border-box;padding:0 2.5mm 12mm 1mm}</style></head><body><div class="comanda">${viasHtml(p, vias)}</div></body></html>`);
      d.close();
      setTimeout(() => {
        // A comanda só é removida quando a janela de impressão fecha (afterprint): removê-la antes
        // deixa a visualização do Chrome travada. A fila anda quando a janela fecha (ou, por segurança, em 20 s).
        let feito = false;
        const fim = () => { if (feito) return; feito = true; ok(); };
        fr.contentWindow.addEventListener('afterprint', () => { fim(); setTimeout(() => fr.remove(), 1000); });
        fr.contentWindow.focus();
        const t0 = Date.now();
        fr.contentWindow.print(); // com a janela do Chrome, só volta quando ela fecha
        if (Date.now() - t0 > 400) fim(); else setTimeout(fim, 20000);
      }, 150);
    }));
    return filaImpressao;
  }

  // ---------- Impressora USB escolhida no próprio painel (WebUSB, sem janela do Chrome) ----------
  let usbDev = null, usbOut = null;
  const USB_USADA_KEY = 'll_usb_usada'; // este computador já imprimiu por uma térmica USB
  const temUSB = () => !!(navigator.usb && window.isSecureContext);
  async function abrirUSB(dev) {
    if (!dev.opened) await dev.open();
    if (dev.configuration === null) await dev.selectConfiguration(1);
    for (const itf of dev.configuration.interfaces) {
      for (const alt of itf.alternates) {
        const ep = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
        if (ep) { await dev.claimInterface(itf.interfaceNumber); usbDev = dev; usbOut = ep.endpointNumber; return; }
      }
    }
    throw new Error('sem saída');
  }
  const nomeUSB = (d) => ((d.manufacturerName || '') + ' ' + (d.productName || '')).trim() || 'Impressora USB';
  function renderImpressora(msg, erro) {
    const st = $('#impStatus');
    st.textContent = msg || (usbDev ? '✓ ' + nomeUSB(usbDev) : 'Nenhuma impressora escolhida');
    st.classList.toggle('erro', !!erro);
    $('#impTeste').hidden = false;
    $('#impEscolher').textContent = usbDev ? 'Trocar impressora' : 'Selecionar impressora';
    $('#btnImpTxt').textContent = usbDev ? 'Impressora pronta' : 'Impressora';
    $('#btnImp').classList.toggle('pronta', !!usbDev);
    if (usbDev) { try { localStorage.setItem(USB_USADA_KEY, '1'); } catch (e) { /* */ } }
    renderAuto();
  }
  async function escolherImpressora() {
    if (!temUSB()) { renderImpressora('Use o Google Chrome ou o Edge no computador para escolher a impressora.', true); return; }
    try {
      const dev = await navigator.usb.requestDevice({ filters: [] });
      await abrirUSB(dev);
      renderImpressora();
      aviso('Impressora conectada: ' + nomeUSB(dev));
    } catch (e) {
      if (e && e.name === 'NotFoundError') return; // fechou a lista sem escolher
      usbDev = null;
      renderImpressora('Não consegui usar essa impressora pelo navegador. Os pedidos vão abrir a janela de impressão do Chrome.', true);
    }
  }
  async function reconectarUSB() {
    if (!temUSB()) return renderImpressora();
    // Tenta cada aparelho autorizado (pela escolha feita aqui ou pela regra do Chrome gravada pelo instalador)
    let ds = []; try { ds = await navigator.usb.getDevices(); } catch (e) { /* */ }
    usbDev = null;
    for (const d of ds) { try { await abrirUSB(d); break; } catch (e) { usbDev = null; } }
    renderImpressora();
  }
  if (temUSB()) {
    navigator.usb.addEventListener('disconnect', (e) => { if (e.device === usbDev) { usbDev = null; renderImpressora('Impressora desligada ou desconectada.', true); } });
    navigator.usb.addEventListener('connect', () => { if (!usbDev) reconectarUSB(); });
  }

  // Desenha a comanda numa faixa de 384 pontos = 48 mm a 203 dpi, com 2 mm (16 pontos) livres de cada lado
  async function comandaImagem(p, vias) {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff';
    box.innerHTML = `<style>${COMANDA_CSS}</style><div class="comanda" xmlns="http://www.w3.org/1999/xhtml">${viasHtml(p, vias)}</div>`;
    document.body.appendChild(box);
    const el = box.querySelector('.comanda'), w = el.offsetWidth, h = el.offsetHeight;
    const xml = new XMLSerializer().serializeToString(box.querySelector('.comanda'));
    box.remove();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${COMANDA_CSS}</style>${xml}</div></foreignObject></svg>`;
    const img = new Image();
    await new Promise((ok, falha) => { img.onload = ok; img.onerror = falha; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    const L = 384, M = 16, A = Math.ceil(h * (L - 2 * M) / w);
    const cv = document.createElement('canvas'); cv.width = L; cv.height = A;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, L, A); cx.drawImage(img, M, 0, L - 2 * M, A);
    return cx.getImageData(0, 0, L, A);
  }
  // Converte em comandos ESC/POS (imagem em faixas) + avanço de papel para cortar
  function escpos(im) {
    const bpl = im.width / 8, partes = [new Uint8Array([0x1B, 0x40])];
    for (let y0 = 0; y0 < im.height; y0 += 24) {
      const hh = Math.min(24, im.height - y0), buf = new Uint8Array(8 + bpl * hh);
      buf.set([0x1D, 0x76, 0x30, 0, bpl & 255, bpl >> 8, hh & 255, hh >> 8]);
      for (let y = 0; y < hh; y++) for (let x = 0; x < im.width; x++) {
        const i = ((y0 + y) * im.width + x) * 4;
        if (im.data[i] * .3 + im.data[i + 1] * .59 + im.data[i + 2] * .11 < 150) buf[8 + y * bpl + (x >> 3)] |= 0x80 >> (x & 7);
      }
      partes.push(buf);
    }
    partes.push(new Uint8Array([0x1B, 0x4A, 96])); // +12 mm: leva a linha de corte até a serrilha
    return partes;
  }
  async function imprimirUSB(p, vias) {
    const partes = escpos(await comandaImagem(p, vias));
    for (const b of partes) await usbDev.transferOut(usbOut, b);
  }
  // vias: qualquer combinação de VIAS; delivery só sai sozinha em entrega,
  // mas o botão manual (forcar) reimprime qualquer via em qualquer pedido
  function imprimir(p, vias = VIAS, forcar = false) {
    if (!p || !vias) return filaImpressao;
    vias = vias[0] === 'resumo' ? ['resumo'] : (forcar ? VIAS : viasDe(p)).filter((v) => vias.includes(v));
    if (!vias.length) return filaImpressao;
    if (!usbDev) return imprimirJanela(p, vias);
    filaImpressao = filaImpressao.then(() => imprimirUSB(p, vias)).catch(() => {
      usbDev = null; renderImpressora('Falha ao imprimir na impressora USB. Imprimindo pela janela do Chrome.', true);
      setTimeout(() => imprimirJanela(p, vias), 0); // fora da fila atual, para não esperar por ela mesma
    });
    return filaImpressao;
  }
  $('#impEscolher').addEventListener('click', escolherImpressora);
  // Vias automáticas por origem (fica salvo neste computador). Padrão: todas, para site e painel.
  const VIAS_KEY = 'll_vias_auto_3';
  const VIAS_PADRAO = { site: VIAS, balcao: VIAS };
  try { // quem já tinha escolhido entre cozinha e completa mantém a escolha e ganha a via de delivery
    const antes = JSON.parse(localStorage.getItem('ll_vias_auto') || 'null');
    if (antes && !localStorage.getItem(VIAS_KEY)) {
      ['site', 'balcao'].forEach((o) => { if (antes[o]) antes[o] = antes[o].concat('delivery'); });
      localStorage.setItem(VIAS_KEY, JSON.stringify(antes));
    }
  } catch (e) { /* sem armazenamento: padrão */ }
  const lerVias = () => { try { return Object.assign({}, VIAS_PADRAO, JSON.parse(localStorage.getItem(VIAS_KEY) || '{}')); } catch (e) { return VIAS_PADRAO; } };
  const viasAuto = (origem) => lerVias()[origem === 'balcao' ? 'balcao' : 'site'] || [];
  document.querySelectorAll('[data-via-auto]').forEach((c) => {
    const [org, via] = c.dataset.viaAuto.split(':');
    c.checked = (lerVias()[org] || []).includes(via);
    c.addEventListener('change', () => {
      const v = lerVias(), l = (v[org] || []).filter((x) => x !== via);
      if (c.checked) l.push(via);
      v[org] = l;
      try { localStorage.setItem(VIAS_KEY, JSON.stringify(v)); } catch (e) { /* vale até recarregar */ }
    });
  });
  $('#impAjuda').addEventListener('click', () => { $('#impComo').hidden = !$('#impComo').hidden; });
  $('#impTeste').addEventListener('click', () => imprimir({
    id: 'teste', numero: 'TESTE', origem: 'balcao', recebimento: 'Entrega', rua: 'Rua de Teste', numero_end: '100', bairro: 'Centro', criado_em: new Date().toISOString(), cliente_nome: 'Teste de impressão',
    itens: [{ qtd: 1, nome: 'X Salada', completo: false, sem: ['Tomate'], adicionais: ['Bacon'], obs: 'carne ao ponto', subtotal: 30 }],
    molhos: [], total: 30, pagamento: 'Pix', pagamentos: [{ forma: 'Pix', valor: 30 }]
  }));
  reconectarUSB();

  // ---------- Impressão automática dos pedidos novos (liga/desliga por computador) ----------
  const AUTO_KEY = 'll_impressao_auto', IMPRESSOS_KEY = 'll_impressos';
  const autoLigada = () => { try { return localStorage.getItem(AUTO_KEY) === '1'; } catch (e) { return false; } };
  function jaImpresso(id) {
    try {
      const l = JSON.parse(localStorage.getItem(IMPRESSOS_KEY) || '[]');
      if (l.includes(id)) return true;
      l.push(id); localStorage.setItem(IMPRESSOS_KEY, JSON.stringify(l.slice(-300)));
    } catch (e) { /* sem armazenamento: imprime assim mesmo */ }
    return false;
  }
  function renderAuto() {
    const on = autoLigada();
    $('#autoImp').checked = on;
    $('#autoImpDica').hidden = !on || !!usbDev;
    // Alerta no topo: impressão automática ligada, este computador usa térmica USB e ela não está pronta
    let usada = false; try { usada = localStorage.getItem(USB_USADA_KEY) === '1'; } catch (e) { /* */ }
    const alerta = on && usada && temUSB() && !usbDev;
    $('#btnImp').classList.toggle('alerta', alerta);
    $('#btnImpTxt').textContent = alerta ? 'Impressora desconectada' : (usbDev ? 'Impressora pronta' : 'Impressora');
  }
  $('#autoImp').addEventListener('change', (e) => {
    try { localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0'); } catch (er) { /* */ }
    renderAuto();
    aviso(e.target.checked ? 'Impressão automática ligada neste computador.' : 'Impressão automática desligada.');
  });
  renderAuto();

  // ---------- Pedido do balcão ----------
  const ITENS_BALCAO = [];
  CARDAPIO.forEach((s) => s.itens.forEach((it) => {
    if (it.variantes) it.variantes.forEach((v) => ITENS_BALCAO.push({ chave: it.id + '|' + v.nome, id: it.id, nome: it.nome, variante: v.nome, preco: v.preco, secao: s.titulo }));
    else ITENS_BALCAO.push({ chave: it.id, id: it.id, nome: it.nome, variante: null, preco: it.preco, secao: s.titulo });
  }));
  // ---------- Pedido do balcão: o próprio site do cliente, aberto dentro do painel ----------
  // Fazer pedido de dentro de um cliente: o formulário já vem com nome, telefone e o último endereço dele
  let balcaoCli = null;
  async function telaBalcao(tel) {
    balcaoCli = null;
    if (tel) {
      carregando();
      const todosCli = clientesDe(await comMensalistas(await carregar('tudo')));
      if (location.hash !== '#/balcao/' + tel) return;
      const c = todosCli.find((x) => x.tel === tel) || (tel.startsWith('n-') ? todosCli.find((x) => chaveNome(x.nome) === tel) : null);
      if (c) {
        const e = c.ultimoEnd, ult = c.pedidos[c.pedidos.length - 1] || {};
        balcaoCli = { nome: c.nome || '', tel: semTel(c.tel) ? '' : c.tel, recebimento: ult.recebimento === 'Entrega' && e ? 'Entrega' : ult.recebimento === 'Retirada' ? 'Retirada' : '',
          cep: e ? e.cep || '' : '', rua: e ? e.rua : '', numero_end: e ? e.numero_end : '', bairro: e ? e.bairro : '', complemento: e ? e.complemento : '', sem_complemento: e ? !!e.sem_complemento : false, referencia: e ? e.referencia : '' };
      }
    }
    C().innerHTML = (balcaoCli ? `<div class="editando"><span>Pedido para <b>${esc(balcaoCli.nome || 'cliente')}</b>${balcaoCli.tel ? ' · ' + esc(telFmt(balcaoCli.tel)) : ''}</span><a class="btn btn--peq" href="#/cliente/${encodeURIComponent(tel)}">Voltar ao cliente</a></div>` : '')
      + `<iframe class="balcao-site" id="balcaoSite" src="index.html?balcao=1&v=${Date.now().toString(36)}" title="Fazer Pedido"></iframe>`;
  }
  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin || !ev.data || ev.data.tipo !== 'balcao-pronto' || !balcaoCli) return;
    const fr = $('#balcaoSite');
    if (fr && ev.source === fr.contentWindow) fr.contentWindow.postMessage({ tipo: 'balcao-cliente', cliente: balcaoCli }, location.origin);
  });
  // ---------- Editar pedido: o mesmo formulário, preenchido ----------
  let editando = null;
  async function telaEditar(id) {
    editando = null;
    carregando();
    const { data, error } = await sb.from('pedidos').select('*').eq('id', id).maybeSingle();
    if (location.hash !== '#/editar/' + id) return;
    if (error) throw error;
    if (!data) { aviso('Esse pedido não existe mais.'); location.hash = '#/pedidos'; return; }
    editando = data;
    C().innerHTML = `<div class="editando"><span>Editando <b>${data.aberto ? esc(nomeMesa(data)) : 'o pedido #' + esc(data.numero)}</b></span><a class="btn btn--peq" href="#/pedidos">Cancelar</a></div>
      <iframe class="balcao-site" id="editarSite" src="index.html?balcao=1&editar=1&v=${Date.now().toString(36)}" title="Editar pedido"></iframe>`;
  }
  window.addEventListener('message', async (ev) => {
    const fr = $('#editarSite');
    if (!fr || !editando || ev.source !== fr.contentWindow || ev.origin !== location.origin) return;
    const d = ev.data || {};
    if (d.tipo === 'editar-pronto') { fr.contentWindow.postMessage({ tipo: 'editar-pedido', pedido: editando }, location.origin); return; }
    if (d.tipo !== 'editar-salvar' || !d.pedido || d.pedido.numero !== editando.numero) return;
    const { id, numero } = editando, novo = Object.assign({}, d.pedido);
    delete novo.numero; delete novo.origem; // número, origem e data do pedido não mudam
    novo.aberto = !!editando.aberto; // editar não fecha nem reabre: quem fecha é o Fechar conta
    // a tela de edição soma só itens e desconto: a taxa de entrega e o valor extra já cobrados continuam no total
    if (!('taxa_entrega' in novo) && !('acrescimo' in novo)) novo.total = r2(n0(novo.total) + n0(editando.taxa_entrega) + n0(editando.acrescimo));
    // Pedido já fechado editado sem forma de pagamento: continua com a forma que já tinha (o fechado precisa ter uma)
    if (!novo.aberto && !novo.pagamento) Object.assign(novo, { pagamento: editando.pagamento, pagamentos: editando.pagamentos, valor_pago: editando.valor_pago, troco: editando.troco });
    let data, error;
    let alvo = sb.from('pedidos').update(novo).eq('id', id);
    if (editando.aberto) alvo = alvo.eq('aberto', true).eq('total', editando.total); // comanda aberta: não passa por cima de acréscimo ou fechamento feito em outro aparelho
    try { ({ data, error } = await alvo.select('*')); } catch (e) { error = { message: 'sem conexão.' }; }
    if (!error && !(data && data.length)) error = { message: editando.aberto ? 'a comanda mudou em outro aparelho. Abra de novo para editar.' : 'o pedido não existe mais.' };
    if (fr.contentWindow) fr.contentWindow.postMessage({ tipo: 'balcao-resposta', numero, ok: !error, erro: error ? error.message : null }, location.origin);
    if (error) return aviso('Não foi possível salvar: ' + error.message);
    cache = {};
    if (location.hash === '#/editar/' + id) location.hash = '#/pedidos';
    aviso('Pedido #' + numero + ' alterado.');
    if (Array.isArray(d.vias) && d.vias.length) setTimeout(() => imprimir(Object.assign({}, data[0], { alterado: true }), d.vias), 600);
  });

  window.addEventListener('message', async (ev) => {
    const fr = $('#balcaoSite');
    if (!fr || ev.source !== fr.contentWindow || ev.origin !== location.origin) return;
    const d = ev.data || {};
    if (d.tipo !== 'balcao-pedido' || !d.pedido) return;
    const p = Object.assign({}, d.pedido, { origem: 'balcao' });
    if (Array.isArray(d.vias)) viasEscolhidas.set(p.numero, VIAS.filter((v) => d.vias.includes(v)));
    let liberar;
    salvando.set(p.numero, new Promise((ok) => { liberar = () => setTimeout(() => { salvando.delete(p.numero); ok(); }, 600); }));
    let error, juntou = null;
    try {
      // Mensalista que já tem conta aberta: o pedido entra nela (mesmo telefone ou, sem telefone, mesmo nome)
      if (p.aberto && ehMensal(p)) {
        const { data: contas, error: e1 } = await sb.from('pedidos').select('id, cliente_nome, cliente_tel').eq('aberto', true).eq('recebimento', 'Mensalista');
        if (e1) throw e1;
        const tel = chaveTel(p.cliente_tel), nome = semAcento(p.cliente_nome).trim();
        const conta = (contas || []).find((c) => (tel ? chaveTel(c.cliente_tel) === tel : !chaveTel(c.cliente_tel) && semAcento(c.cliente_nome).trim() === nome));
        if (conta) juntou = await acrescentarNaMesa(conta.id, p);
      }
      if (!juntou) ({ error } = await sb.from('pedidos').insert(p));
    } catch (e) { error = { message: e && e.message ? e.message : 'sem conexão. Confira em Pedidos antes de tentar de novo.' }; }
    if (fr.contentWindow) fr.contentWindow.postMessage({ tipo: 'balcao-resposta', numero: p.numero, ok: !error, erro: error ? error.message : null }, location.origin);
    liberar();
    if (juntou) {
      const vias = viasEscolhidas.get(p.numero) || []; viasEscolhidas.delete(p.numero);
      cache = {}; location.hash = '#/pedidos'; aviso('Pedido lançado na conta de ' + nomeMesa(juntou) + '.');
      if (vias.length) setTimeout(() => imprimir(juntou, vias), 600);
      return;
    }
    if (error) viasEscolhidas.delete(p.numero);
    if (error) return aviso('Não foi possível salvar: ' + error.message);
    cache = {};
    location.hash = '#/pedidos'; // depois de registrar, vai para Pedidos
    aviso(p.aberto ? (ehMensal(p) ? 'Conta de ' + nomeMesa(p) + ' aberta. Ela fica em Pedidos → Mensalistas.' : nomeMesa(p) + ' aberta. Já está no começo do varal.') : 'Pedido #' + p.numero + ' registrado como Balcão.');
  });

  // ---------- Acrescentar itens a uma mesa aberta: o mesmo cardápio do site ----------
  let acrescentando = null;
  async function telaAcrescentar(id) {
    acrescentando = null;
    carregando();
    const { data, error } = await sb.from('pedidos').select('*').eq('id', id).maybeSingle();
    if (location.hash !== '#/adicionar/' + id) return;
    if (error) throw error;
    if (!data) { aviso('Pedido não encontrado.'); location.hash = '#/pedidos'; return; }
    acrescentando = data;
    C().innerHTML = `<div class="editando"><span>Acrescentando itens: <b>${esc(nomeMesa(data))}</b>${data.cliente_nome && data.cliente_nome !== 'NÃO INFORMADO' ? ' · ' + esc(data.cliente_nome) : ''}${data.aberto ? '' : ' · <small>pedido finalizado: ao salvar ele volta a ficar aberto, o que já foi pago continua pago e só os itens novos ficam para pagar</small>'}</span><a class="btn btn--peq" href="#/pedido/${data.id}">Cancelar</a></div>
      <iframe class="balcao-site" id="acrescentarSite" src="index.html?balcao=1&acrescentar=1&v=${Date.now().toString(36)}" title="Acrescentar itens"></iframe>`;
  }
  window.addEventListener('message', async (ev) => {
    const fr = $('#acrescentarSite');
    if (!fr || !acrescentando || ev.source !== fr.contentWindow || ev.origin !== location.origin) return;
    const d = ev.data || {}, { id } = acrescentando;
    if (d.tipo === 'acrescentar-pronto') { fr.contentWindow.postMessage({ tipo: 'acrescentar-mesa', rotulo: nomeMesa(acrescentando) }, location.origin); return; }
    if (d.tipo !== 'acrescentar-salvar' || !d.pedido) return;
    let novo, erro = null;
    try { novo = await acrescentarNaMesa(id, d.pedido); } catch (e) { erro = e.message || 'sem conexão. Confira a comanda antes de tentar de novo.'; }
    if (fr.contentWindow) fr.contentWindow.postMessage({ tipo: 'balcao-resposta', numero: d.pedido.numero, ok: !erro, erro }, location.origin);
    if (erro) return aviso('Não foi possível acrescentar: ' + erro);
    cache = {};
    if (location.hash === '#/adicionar/' + id) location.hash = '#/pedido/' + id;
    aviso('Itens acrescentados: ' + nomeMesa(novo) + '.');
    // Cozinha imprime sozinha só as comidas acrescentadas (bebidas e valor extra não saem)
    const comidas = (novo.itens || []).filter((it) => it.id !== 'extra' && !ehBebida(it));
    if (comidas.length) setTimeout(() => imprimir(Object.assign({}, novo, { itens: comidas }), ['cozinha']), 600);
  });

  // ---------- Exportar planilha ----------
  const COLS = [
    ['Pedido', 'numero', 'Número do pedido', (p) => p.numero],
    ['Pedido', 'data', 'Data', (p) => dataBR(p.criado_em)],
    ['Pedido', 'hora', 'Hora', (p) => horaBR(p.criado_em)],
    ['Pedido', 'origem', 'Origem', (p) => (p.origem === 'balcao' ? 'Balcão' : 'Site')],
    ['Pedido', 'receb', 'Recebimento', (p) => recebTxt(p)],
    ['Cliente', 'nome', 'Nome', (p) => p.cliente_nome || ''],
    ['Cliente', 'whats', 'WhatsApp', (p) => telFmt(p.cliente_tel)],
    ['Endereço', 'rua', 'Rua e número', (p) => (p.rua ? p.rua + ', ' + (p.numero_end || '') : '')],
    ['Endereço', 'comp', 'Complemento', (p) => (p.sem_complemento ? 'não tem' : p.complemento || '')],
    ['Endereço', 'bairro', 'Bairro', (p) => p.bairro || ''],
    ['Endereço', 'ref', 'Ponto de referência', (p) => p.referencia || ''],
    ['Endereço', 'mapa', 'Localização (link do mapa)', (p) => mapa(p)],
    ['Produtos', 'itens', 'Itens', (p, it) => (it ? nomeItem(it) : (p.itens || []).map((x) => x.qtd + ' · ' + nomeItem(x)).join(' · '))],
    ['Produtos', 'qtd', 'Quantidade', (p, it) => (it ? it.qtd : (p.itens || []).reduce((a, x) => a + x.qtd, 0))],
    ['Produtos', 'adic', 'Adicionais', (p, it) => (it ? (it.adicionais || []).join(', ') : [].concat(...(p.itens || []).map((x) => x.adicionais || [])).join(', '))],
    ['Produtos', 'molhos', 'Molhos', (p) => molhosTxt(p)],
    ['Produtos', 'pers', 'Observações e personalização', (p, it) => (it ? personalizacao(it) : [(p.itens || []).map(personalizacao).filter(Boolean).join(' | '), p.observacao || ''].filter(Boolean).join(' | '))],
    ['Pagamento', 'total', 'Valor', (p, it) => (it ? n0(it.subtotal) : n0(p.total))],
    ['Pagamento', 'desc', 'Desconto', (p) => (n0(p.desconto) > 0 ? n0(p.desconto) : '')],
    ['Pagamento', 'taxa', 'Taxa de entrega', (p) => (n0(p.taxa_entrega) > 0 ? n0(p.taxa_entrega) : '')],
    ['Pagamento', 'extra', 'Extra (valor a mais)', (p) => (n0(p.acrescimo) > 0 ? nomeExtra(p) + ': ' + n0(p.acrescimo) : '')],
    ['Pagamento', 'pag', 'Forma de pagamento', (p) => p.pagamento],
    ['Pagamento', 'divisao', 'Divisão do pagamento', (p) => (Array.isArray(p.pagamentos) && p.pagamentos.length > 1 ? pagTxt(p) : '')],
    ['Pagamento', 'pago', 'Pago com (dinheiro)', (p) => (p.valor_pago ? n0(p.valor_pago) : '')],
    ['Pagamento', 'troco', 'Troco', (p) => (p.troco ? n0(p.troco) : '')]
  ];
  const COLS_CLI = [
    ['Cliente', 'nome', 'Nome', (c) => c.nome || ''],
    ['Cliente', 'whats', 'WhatsApp', (c) => telFmt(c.tel)],
    ['Endereço', 'end', 'Último endereço', (c) => (c.ultimoEnd ? endereco(c.ultimoEnd) : '')],
    ['Endereço', 'bairro', 'Bairro', (c) => c.bairro || ''],
    ['Endereço', 'mapa', 'Localização (link do mapa)', (c) => (c.ultimoEnd ? mapa(c.ultimoEnd) : '')],
    ['Consumo', 'qtd', 'Pedidos', (c) => c.qtd],
    ['Consumo', 'gasto', 'Total gasto', (c) => Math.round(c.gasto * 100) / 100],
    ['Consumo', 'ticket', 'Ticket médio', (c) => Math.round(c.gasto / c.qtd * 100) / 100],
    ['Consumo', 'fav', 'Mais pede', (c) => c.fav],
    ['Datas', 'primeiro', 'Primeiro pedido', (c) => dataBR(c.primeiro)],
    ['Datas', 'ultimo', 'Último pedido', (c) => dataBR(c.ultimo)]
  ];
  const X = { modo: 'pedido', sel: new Set(['numero', 'data', 'hora', 'nome', 'whats', 'bairro', 'itens', 'total', 'pag']), selCli: new Set(['nome', 'whats', 'bairro', 'qtd', 'gasto', 'fav', 'ultimo']) };
  const MODELOS = {
    'Lista de clientes': () => { X.modo = 'cliente'; X.selCli = new Set(COLS_CLI.map((c) => c[1])); },
    'Entregas': () => { X.modo = 'pedido'; X.sel = new Set(['numero', 'data', 'hora', 'nome', 'whats', 'rua', 'comp', 'bairro', 'ref', 'mapa', 'itens', 'molhos', 'total', 'pag', 'pago', 'troco']); },
    'Produtos vendidos': () => { X.modo = 'produto'; X.sel = new Set(['data', 'numero', 'itens', 'qtd', 'adic', 'pers', 'total', 'origem']); },
    'Tudo': () => { if (X.modo === 'cliente') X.selCli = new Set(COLS_CLI.map((c) => c[1])); else X.sel = new Set(COLS.map((c) => c[1])); }
  };
  async function linhasExport() {
    const lista = porOrigem(await carregar(filtro.periodo));
    if (X.modo === 'cliente') {
      const cols = COLS_CLI.filter((c) => X.selCli.has(c[1]));
      return { cols, linhas: clientesDe(lista).map((c) => cols.map((col) => col[3](c))) };
    }
    const cols = COLS.filter((c) => X.sel.has(c[1]));
    if (X.modo === 'produto') return { cols, linhas: [].concat(...lista.map((p) => (p.itens || []).map((it) => cols.map((col) => col[3](p, it))))) };
    return { cols, linhas: lista.map((p) => cols.map((col) => col[3](p))) };
  }
  async function telaExportar() {
    carregando();
    const catalogo = X.modo === 'cliente' ? COLS_CLI : COLS, sel = X.modo === 'cliente' ? X.selCli : X.sel;
    const grupos = [...new Set(catalogo.map((c) => c[0]))];
    const { cols, linhas } = await linhasExport();
    C().innerHTML = `<div class="topo"><div><a class="ped__voltar" href="#/pedidos">← Pedidos</a><h1>Exportar planilha</h1><p>${souAdmin ? 'Escolha o período e as colunas.' : 'Pedidos de hoje ou de ontem. Escolha as colunas.'} O arquivo abre no Excel.</p></div></div>
      <div class="card" style="display:flex;flex-direction:column;gap:12px">${filtrosHTML(true)}
        <div class="pilulas" role="group" aria-label="Cada linha é">${[['pedido', 'Uma linha por pedido'], ['cliente', 'Uma linha por cliente'], ['produto', 'Uma linha por produto']].map(([k, v]) => `<button type="button" class="pilula" data-modo="${k}" aria-pressed="${X.modo === k}">${v}</button>`).join('')}</div></div>
      <div class="card"><div class="topo" style="margin-bottom:12px"><h2 style="margin:0">O que vai na planilha</h2><div class="pilulas">${Object.keys(MODELOS).map((m) => `<button type="button" class="pilula" data-modelo="${m}">${m}</button>`).join('')}<button type="button" class="pilula" data-nenhuma>Limpar</button></div></div>
        <div class="grupos">${grupos.map((g) => `<fieldset><legend>${g}</legend>${catalogo.filter((c) => c[0] === g).map((c) => `<label class="check"><input type="checkbox" data-col="${c[1]}" ${sel.has(c[1]) ? 'checked' : ''}>${c[2]}</label>`).join('')}</fieldset>`).join('')}</div></div>
      <div class="card"><div class="topo" style="margin-bottom:12px"><h2 style="margin:0">Prévia · ${cols.length} colunas · ${linhas.length} linhas</h2><button type="button" class="btn btn--preto" id="btnBaixar" ${cols.length && linhas.length ? '' : 'disabled'}>Baixar planilha Excel (.xlsx)</button></div>
        <div class="tabela-box larga"><table><thead><tr>${cols.map((c) => `<th>${c[2]}</th>`).join('')}</tr></thead><tbody>${linhas.slice(0, 5).map((l) => `<tr>${l.map(() => `<td class="oculto">••••</td>`).join('')}</tr>`).join('') || '<tr><td>Nenhum dado no período.</td></tr>'}</tbody></table></div><p class="card__nota">Os dados ficam ocultos na tela. Ao baixar, o painel pede a senha de dados sensíveis.</p></div>`;
    ligarFiltros(C());
    C().querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { X.modo = b.dataset.modo; telaExportar(); }));
    C().querySelectorAll('[data-modelo]').forEach((b) => b.addEventListener('click', () => { MODELOS[b.dataset.modelo](); telaExportar(); }));
    $('[data-nenhuma]').addEventListener('click', () => { sel.clear(); telaExportar(); });
    C().querySelectorAll('[data-col]').forEach((i) => i.addEventListener('change', () => { if (i.checked) sel.add(i.dataset.col); else sel.delete(i.dataset.col); telaExportar(); }));
    $('#btnBaixar').addEventListener('click', () => pedirSenhaSensivel({ titulo: 'Baixar planilha', botao: 'Baixar', aprovada: baixarPlanilha }));
  }
  async function baixarPlanilha() {
    try {
      const r = await linhasExport();
      const ws = XLSX.utils.aoa_to_sheet([r.cols.map((c) => c[2])].concat(r.linhas));
      ws['!cols'] = r.cols.map((c, i) => ({ wch: Math.min(60, Math.max(c[2].length, ...r.linhas.slice(0, 200).map((l) => String(l[i] == null ? '' : l[i]).length)) + 2) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, X.modo === 'cliente' ? 'Clientes' : X.modo === 'produto' ? 'Produtos' : 'Pedidos');
      const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: TZ }).split('/').reverse().join('-');
      XLSX.writeFile(wb, `leandros-lanches-${X.modo === 'cliente' ? 'clientes' : X.modo === 'produto' ? 'produtos' : 'pedidos'}-${hoje}.xlsx`);
      aviso('Planilha baixada.');
    } catch (e) { aviso('Não foi possível baixar a planilha. Tente de novo.'); }
  }

  // ---------- Editor do cardápio (Configurações > Cardápio, só administradores) ----------
  // As alterações ficam no banco e o site aplica por cima do cardapio.js. Aqui se trabalha numa cópia e só vale ao publicar.
  async function telaCardapio() {
    carregando();
    const { data: lin } = await sb.from('cardapio_edicao').select('dados, atualizado_em, atualizado_por').eq('id', true).maybeSingle();
    const ED = (lin && lin.dados) || {};
    const B = JSON.parse(JSON.stringify(window.CARDAPIO_BASE || CARDAPIO)), BA = JSON.parse(JSON.stringify(window.ADICIONAIS_BASE || ADICIONAIS));
    const idsBase = new Set([].concat(...B.map((c) => c.itens.map((i) => i.id))));
    // Monta a cópia de trabalho: arquivo + alterações (itens escondidos continuam aqui, marcados)
    const W = B.map((c) => {
      const rem = new Set(ED.removidos || []), mud = ED.itens || {};
      const cat = Object.assign({}, c, (ED.cats || {})[c.id] || {});
      const novos = (ED.novos || []).filter((n) => n && n.cat === c.id && n.item).map((n) => n.item);
      cat.itens = c.itens.concat(novos).filter((i) => !rem.has(i.id)).map((i) => JSON.parse(JSON.stringify(mud[i.id] ? Object.assign({}, i, mud[i.id]) : i)));
      const ordem = ED.ordem && ED.ordem[c.id];
      if (Array.isArray(ordem)) { const pos = {}; ordem.forEach((id, k) => { pos[id] = k; }); cat.itens.sort((a, b) => (pos[a.id] ?? 999) - (pos[b.id] ?? 999)); }
      return cat;
    });
    let AD = JSON.parse(JSON.stringify(Array.isArray(ED.adicionais) && ED.adicionais.length ? ED.adicionais : BA));
    let sujo = false;
    const valorTxt = (v) => brl(v).replace('R$ ', '');
    const CAMPOS = ['nome', 'desc', 'preco', 'fotos', 'variantes', 'oculto', 'escolha', 'faltaAte'];
    // Fim da noite (horário configurado em Configurações): o item em falta volta sozinho nessa hora
    const fimDaNoite = () => {
      const agora = new Date(), sp = new Date(agora.getTime() - 3 * 3600e3); // horário de Brasília (UTC-3)
      const dia = new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() + (sp.getUTCHours() >= virada ? 1 : 0), virada + 3));
      return dia.toISOString();
    };
    const emFalta = (i) => !!(i.faltaAte && new Date(i.faltaAte).getTime() > Date.now());
    const horaVolta = '0' + virada + ':00';
    // O que mudou em relação ao arquivo (é isso que vai para o banco)
    function diferenca() {
      const d = { cats: {}, itens: {}, novos: [], removidos: [], ordem: {} };
      const presentes = new Set();
      W.forEach((c, ci) => {
        const bc = B[ci];
        ['titulo', 'info'].forEach((k) => { if ((c[k] || '') !== (bc[k] || '')) (d.cats[c.id] = d.cats[c.id] || {})[k] = c[k] || ''; });
        d.ordem[c.id] = c.itens.map((i) => i.id);
        c.itens.forEach((i) => {
          presentes.add(i.id);
          if (!idsBase.has(i.id)) { d.novos.push({ cat: c.id, item: i }); return; }
          const bi = bc.itens.find((x) => x.id === i.id) || [].concat(...B.map((x) => x.itens)).find((x) => x.id === i.id);
          CAMPOS.forEach((k) => { if (JSON.stringify(i[k] ?? null) !== JSON.stringify(bi[k] ?? null)) (d.itens[i.id] = d.itens[i.id] || {})[k] = i[k] ?? null; });
        });
      });
      idsBase.forEach((id) => { if (!presentes.has(id)) d.removidos.push(id); });
      if (JSON.stringify(AD) !== JSON.stringify(BA)) d.adicionais = AD;
      return d;
    }
    const mudou = () => { sujo = true; const b = $('#edBarra'); if (b) b.classList.add('ed-barra--sujo'); const t = $('#edEstado'); if (t) t.textContent = 'Alterações ainda não publicadas'; };
    const ce = (campo, txt, extra) => `<span class="ed-txt" contenteditable="true" spellcheck="true" data-campo="${campo}" ${extra || ''}>${esc(txt || '')}</span>`;
    const item = (c, ci, i, ii) => {
      const vars = i.variantes || [];
      return `<article class="ed-item${i.oculto ? ' ed-item--oculto' : ''}${emFalta(i) ? ' ed-item--falta' : ''}" data-ci="${ci}" data-ii="${ii}">
        <div class="ed-linha"><h4 class="ed-nome">${ce('nome', i.nome, 'data-uma-linha')}</h4><span class="ed-pontos" aria-hidden="true"></span>
          <label class="ed-preco">${vars.length ? '<small>a partir de</small>' : ''}<span>R$</span><input inputmode="numeric" data-dinheiro data-campo="preco" value="${esc(valorTxt(i.preco))}" aria-label="Preço de ${esc(i.nome)}"></label></div>
        <p class="ed-desc">${ce('desc', i.desc, 'data-vazio="Toque para escrever a descrição"')}</p>
        <div class="ed-extra">
          <div class="ed-fotos">${(i.fotos || []).map((f, fi) => `<button type="button" class="ed-foto" data-foto="${fi}" title="Trocar ou tirar esta foto"><img src="${esc(f.src)}" alt="${esc(f.alt || i.nome)}"></button>`).join('')}
            <button type="button" class="ed-foto ed-foto--mais" data-foto="novo" title="Adicionar foto">${IC.mais}<small>Foto</small></button></div>
          ${vars.length ? `<div class="ed-vars"><p class="ed-vars__tit">${ce('escolha', i.escolha || '', 'data-uma-linha data-vazio="Escolha uma opção"')}</p>
            ${vars.map((v, vi) => `<div class="ed-var"><span class="ed-txt" contenteditable="true" data-var="${vi}" data-uma-linha>${esc(v.nome)}</span><label class="ed-var__preco"><span>R$</span><input inputmode="numeric" data-dinheiro data-varpreco="${vi}" value="${esc(valorTxt(v.preco))}" aria-label="Preço de ${esc(v.nome)}"></label><button type="button" class="ed-x" data-delvar="${vi}" aria-label="Tirar a opção ${esc(v.nome)}">✕</button></div>`).join('')}
            <button type="button" class="ed-link" data-addvar>+ opção</button></div>` : '<button type="button" class="ed-link" data-addvar>+ opções (sabores, tipos…)</button>'}
        </div>
        <div class="ed-acoes">
          <button type="button" class="ed-mover" data-mover="-1" aria-label="Subir" ${ii === 0 ? 'disabled' : ''}>↑</button><button type="button" class="ed-mover" data-mover="1" aria-label="Descer" ${ii === c.itens.length - 1 ? 'disabled' : ''}>↓</button>
          <label class="ed-oculto ed-falta"><input type="checkbox" data-falta ${emFalta(i) ? 'checked' : ''}>Em falta hoje <small>(volta às ${horaVolta})</small></label>
          <label class="ed-oculto"><input type="checkbox" data-oculto ${i.oculto ? 'checked' : ''}>Esconder do site</label>
          <button type="button" class="btn btn--perigo btn--peq ed-del" data-del>Remover</button>
        </div>
      </article>`;
    };
    function desenhar() {
      C().innerHTML = `<div class="ed">
        <div class="ed-barra${sujo ? ' ed-barra--sujo' : ''}" id="edBarra">
          <div><a class="ped__voltar" href="#/configuracoes">← Configurações</a><h1>Editar cardápio</h1>
            <p id="edEstado">${sujo ? 'Alterações ainda não publicadas' : lin && lin.atualizado_em && Object.keys(ED).length ? 'Publicado em ' + dataBR(lin.atualizado_em) + ' às ' + horaBR(lin.atualizado_em) + (lin.atualizado_por ? ' por ' + esc(String(lin.atualizado_por).split('@')[0]) : '') : 'Igual ao cardápio original'}</p></div>
          <div class="ed-barra__acoes"><button type="button" class="btn ed-desfazer" id="edDescartar">Descartar</button><button type="button" class="btn btn--amarelo" id="edPublicar">Publicar no site</button></div>
        </div>
        <p class="ed-dica">✏️ <b>Modo edição.</b> Toque em qualquer nome, descrição, preço ou foto para mudar. Nada aparece no site até você tocar em <b>Publicar no site</b>.</p>
        ${W.map((c, ci) => `<section class="ed-cat" data-ci="${ci}">
          <h2 class="ed-cat__tit">${ce('titulo', c.titulo, 'data-cat data-uma-linha')}</h2>
          <p class="ed-cat__info">${ce('info', c.info || '', 'data-cat data-uma-linha data-vazio="Toque para escrever um aviso da seção (opcional)"')}</p>
          <div class="ed-lista">${c.itens.map((i, ii) => item(c, ci, i, ii)).join('')}
            <button type="button" class="ed-novo" data-novo="${ci}">${IC.mais}<span>Novo item em ${esc(c.titulo)}</span></button></div>
        </section>`).join('')}
        <section class="ed-cat"><h2 class="ed-cat__tit">Adicionais</h2><p class="ed-cat__info">Valem para os lanches, cachorros e torradas.</p>
          <div class="ed-ads">${AD.map((a, k) => `<div class="ed-var ed-ad"><span class="ed-txt" contenteditable="true" data-ad="${k}" data-uma-linha>${esc(a.nome)}</span><label class="ed-var__preco"><span>R$</span><input inputmode="numeric" data-dinheiro data-adpreco="${k}" value="${esc(valorTxt(a.preco))}" aria-label="Preço de ${esc(a.nome)}"></label><button type="button" class="ed-x" data-delad="${k}" aria-label="Tirar ${esc(a.nome)}">✕</button></div>`).join('')}
            <button type="button" class="ed-link" id="edAddAd">+ adicional</button></div></section>
        <input type="file" id="edArquivo" accept="image/*" hidden>
      </div>`;
      ligar();
    }
    const doItem = (el) => { const a = el.closest('.ed-item'); return a ? W[a.dataset.ci].itens[a.dataset.ii] : null; };
    let fotoAlvo = null;
    function ligar() {
      const raiz = C();
      // Textos: muda ao sair do campo; Enter sai do campo nos de uma linha
      raiz.querySelectorAll('[contenteditable]').forEach((el) => {
        el.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text').replace(/\s+/g, ' ')); });
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && el.hasAttribute('data-uma-linha')) { e.preventDefault(); el.blur(); } });
        el.addEventListener('blur', () => {
          const t = el.textContent.replace(/\s+/g, ' ').trim();
          if (el.hasAttribute('data-cat')) { const c = W[el.closest('.ed-cat').dataset.ci]; if (el.dataset.campo === 'titulo' && !t) { el.textContent = c.titulo; return; } if ((c[el.dataset.campo] || '') !== t) { c[el.dataset.campo] = t; mudou(); } return; }
          if (el.dataset.ad != null) { const a = AD[el.dataset.ad]; if (t && a.nome !== t) { a.nome = t; mudou(); } else if (!t) el.textContent = a.nome; return; }
          const it = doItem(el); if (!it) return;
          if (el.dataset.var != null) { const v = it.variantes[el.dataset.var]; if (t && v.nome !== t) { v.nome = t; mudou(); } else if (!t) el.textContent = v.nome; return; }
          const k = el.dataset.campo;
          if (k === 'nome' && !t) { el.textContent = it.nome; return; }
          if ((it[k] || '') !== t) { if (t) it[k] = t; else delete it[k]; mudou(); }
        });
      });
      // Preços
      raiz.querySelectorAll('input[data-dinheiro]').forEach((inp) => inp.addEventListener('change', () => {
        const v = lerValor(inp.value);
        if (inp.dataset.adpreco != null) AD[inp.dataset.adpreco].preco = v;
        else {
          const it = doItem(inp); if (!it) return;
          if (inp.dataset.varpreco != null) { it.variantes[inp.dataset.varpreco].preco = v; if (Number(inp.dataset.varpreco) === 0) it.preco = v; } // o preço do item segue a 1ª opção
          else it.preco = v;
        }
        inp.value = valorTxt(v); mudou();
      }));
      // Em falta hoje: como tudo no editor, só vale no site depois de Publicar; o item volta sozinho no fim da noite
      raiz.querySelectorAll('[data-falta]').forEach((c) => c.addEventListener('change', () => {
        const it = doItem(c);
        if (c.checked) it.faltaAte = fimDaNoite(); else delete it.faltaAte;
        c.closest('.ed-item').classList.toggle('ed-item--falta', c.checked);
        mudou();
      }));
      raiz.querySelectorAll('[data-oculto]').forEach((c) => c.addEventListener('change', () => { const it = doItem(c); if (c.checked) it.oculto = true; else delete it.oculto; c.closest('.ed-item').classList.toggle('ed-item--oculto', c.checked); mudou(); }));
      raiz.querySelectorAll('[data-addvar]').forEach((b) => b.addEventListener('click', () => { const it = doItem(b); it.variantes = (it.variantes || []).concat([{ nome: 'Nova opção', preco: n0(it.preco) }]); mudou(); desenhar(); }));
      raiz.querySelectorAll('[data-delvar]').forEach((b) => b.addEventListener('click', () => { const it = doItem(b); it.variantes.splice(Number(b.dataset.delvar), 1); if (!it.variantes.length) { delete it.variantes; delete it.escolha; } mudou(); desenhar(); }));
      raiz.querySelectorAll('[data-mover]').forEach((b) => b.addEventListener('click', () => {
        const a = b.closest('.ed-item'), lista = W[a.dataset.ci].itens, i = Number(a.dataset.ii), j = i + Number(b.dataset.mover);
        if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; mudou(); desenhar();
      }));
      raiz.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const a = b.closest('.ed-item'), it = doItem(b);
        if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Confirmar remoção'; setTimeout(() => { if (document.contains(b)) { b.classList.remove('conf'); b.textContent = 'Remover'; } }, 4000); return; }
        W[a.dataset.ci].itens.splice(Number(a.dataset.ii), 1); mudou(); desenhar(); aviso(it.nome + ' saiu do cardápio. Publique para valer no site.');
      }));
      raiz.querySelectorAll('[data-novo]').forEach((b) => b.addEventListener('click', () => {
        const c = W[b.dataset.novo], ehBeb = c.id === 'bebidas', ehDoce = c.id === 'doces';
        c.itens.push(Object.assign({ id: 'n' + Date.now().toString(36), nome: 'Novo item', preco: 0, desc: '' }, ehBeb ? { bebida: true } : ehDoce ? { doce: true } : { adicionais: true }));
        mudou(); desenhar();
        const ult = C().querySelectorAll(`.ed-cat[data-ci="${b.dataset.novo}"] .ed-item`); const n = ult[ult.length - 1];
        if (n) { n.scrollIntoView({ block: 'center' }); const t = n.querySelector('[data-campo="nome"]'); t.focus(); document.execCommand('selectAll', false, null); }
      }));
      raiz.querySelectorAll('[data-delad]').forEach((b) => b.addEventListener('click', () => { AD.splice(Number(b.dataset.delad), 1); mudou(); desenhar(); }));
      $('#edAddAd').addEventListener('click', () => { AD.push({ nome: 'Novo adicional', preco: 0 }); mudou(); desenhar(); });
      // Fotos: tocar numa foto troca ou tira; "+ Foto" envia uma nova
      raiz.querySelectorAll('[data-foto]').forEach((b) => b.addEventListener('click', () => {
        const it = doItem(b), fi = b.dataset.foto;
        if (fi === 'novo') { fotoAlvo = { it, fi: null }; $('#edArquivo').click(); return; }
        const menu = document.createElement('div'); menu.className = 'ed-fotomenu';
        menu.innerHTML = `<button type="button" data-fm="trocar">Trocar foto</button><button type="button" class="ed-fotomenu__tirar" data-fm="tirar">Tirar foto</button>`;
        C().querySelectorAll('.ed-fotomenu').forEach((m) => m.remove());
        b.after(menu);
        menu.querySelector('[data-fm="trocar"]').addEventListener('click', () => { menu.remove(); fotoAlvo = { it, fi: Number(fi) }; $('#edArquivo').click(); });
        menu.querySelector('[data-fm="tirar"]').addEventListener('click', () => { it.fotos.splice(Number(fi), 1); if (!it.fotos.length) delete it.fotos; mudou(); desenhar(); });
        setTimeout(() => document.addEventListener('click', function fora(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', fora); } }), 0);
      }));
      $('#edArquivo').addEventListener('change', async (e) => {
        const arq = e.target.files && e.target.files[0]; e.target.value = '';
        if (!arq || !fotoAlvo) return;
        const alvo = fotoAlvo; fotoAlvo = null;
        aviso('Enviando a foto…');
        try {
          const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falha; i.src = URL.createObjectURL(arq); });
          const esc2 = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.round(img.naturalWidth * esc2), h = Math.round(img.naturalHeight * esc2);
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
          const blob = await new Promise((ok) => cv.toBlob(ok, 'image/webp', 0.86));
          const caminho = 'itens/' + alvo.it.id + '-' + Date.now().toString(36) + '.webp';
          const { error } = await sb.storage.from('cardapio').upload(caminho, blob, { contentType: 'image/webp', upsert: true });
          if (error) throw error;
          const url = sb.storage.from('cardapio').getPublicUrl(caminho).data.publicUrl;
          const foto = { src: url, w, h, alt: alvo.it.nome };
          alvo.it.fotos = alvo.it.fotos || [];
          if (alvo.fi == null) alvo.it.fotos.push(foto); else alvo.it.fotos[alvo.fi] = foto;
          mudou(); desenhar(); aviso('Foto pronta. Publique para valer no site.', 'ok');
        } catch (er) { aviso('Não foi possível enviar a foto: ' + (er.message || er)); }
      });
      $('#edDescartar').addEventListener('click', () => {
        if (!sujo) return aviso('Não há alterações para descartar.');
        const b = $('#edDescartar');
        if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Descartar mesmo?'; setTimeout(() => { if (document.contains(b)) { b.classList.remove('conf'); b.textContent = 'Descartar'; } }, 4000); return; }
        sujo = false; telaCardapio();
      });
      $('#edPublicar').addEventListener('click', async () => {
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // grava o campo que estava sendo digitado
        const b = $('#edPublicar'); b.disabled = true; b.textContent = 'Publicando…';
        const { data, error } = await sb.from('cardapio_edicao').update({ dados: diferenca() }).eq('id', true).select('atualizado_em');
        b.disabled = false; b.textContent = 'Publicar no site';
        if (error || !data || !data.length) return aviso('Não foi possível publicar: ' + (error ? error.message : 'sem resposta'));
        sujo = false; $('#edBarra').classList.remove('ed-barra--sujo'); $('#edEstado').textContent = 'Publicado agora há pouco';
        aviso('Cardápio publicado. Quem abrir o site agora já vê as mudanças.', 'ok');
      });
    }
    window.onbeforeunload = () => (sujo ? 'Há alterações no cardápio que ainda não foram publicadas.' : undefined);
    desenhar();
  }

  // Card "Pedidos pelo site" (Configurações, junto do aviso): ligar/desligar na hora, pausar junto com o aviso ou em datas próprias
  const paraLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
  const htmlSite = (LS) => `
      <div class="cfg-site" id="cardSite">
        <div><h3 class="cfg-site__tit">Pedidos pelo site</h3><p class="cfg-aviso__d">Quando estiver pausado, o cliente vê o cardápio, mas não consegue enviar pedido pelo site. O "Fazer Pedido" do painel continua funcionando.</p></div>
        <span class="cfg-aviso__st" id="siteStatus"></span>
        <label class="cfg-site__lin"><input type="checkbox" class="chave" id="siteLig" ${LS.site_recebendo !== false ? 'checked' : ''}><span><b>Receber pedidos pelo site</b><small>Desligue para pausar agora, até ligar de novo.</small></span></label>
        <div><p class="cfg-aviso__perg">Ou pausar em datas próprias</p><p class="cfg-site__exp">O site pausa sozinho no começo e volta a receber pedidos sozinho no fim.</p>
          <div class="cfg-aviso__datas"><label class="campo">Pausar a partir de<input type="datetime-local" id="sitePIni" value="${esc(paraLocal(LS.pausa_inicio))}"></label><label class="campo">Voltar a receber em<input type="datetime-local" id="sitePFim" value="${esc(paraLocal(LS.pausa_fim))}"></label></div>
          <div class="cfg-aviso__acoes cfg-site__acoes"><button type="button" class="btn btn--amarelo" id="sitePSalvar">Salvar datas</button><button type="button" class="btn-link-remover" id="sitePLimpar">Tirar datas</button></div></div>
      </div>`;
  function ligarSite(LS) {
    const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
    const pintar = async () => {
      const { data: st } = await sb.rpc('site_status');
      const el = $('#siteStatus'); if (!el) return;
      const r = st || { recebendo: true };
      el.className = 'cfg-aviso__st ' + (r.recebendo ? 'cfg-aviso__st--ok' : 'cfg-site__st--off');
      el.textContent = r.recebendo ? '● Recebendo pedidos pelo site agora'
        : r.motivo === 'agenda' ? '● Pausado agora (datas próprias) até ' + dataHora(r.ate)
        : r.motivo === 'aviso' ? '● Pausado agora junto com o aviso' + (r.ate ? ', até ' + String(r.ate).split('-').reverse().slice(0, 2).join('/') : '')
        : '● Pausado agora (desligado)';
    };
    const salvar = async (campos, ok) => {
      const { data, error } = await sb.from('loja_status').update(Object.assign({ atualizado_em: new Date().toISOString(), atualizado_por: sessao && sessao.user ? sessao.user.email : null }, campos)).eq('id', true).select().maybeSingle();
      if (error || !data) { aviso('Não foi possível salvar: ' + (error ? error.message : 'sem permissão')); return null; }
      Object.assign(LS, data); await pintar(); if (ok) aviso(ok, 'ok'); return data;
    };
    $('#siteLig').addEventListener('change', async (e) => {
      const on = e.target.checked; e.target.disabled = true;
      const r = await salvar({ site_recebendo: on }, on ? 'Pedidos pelo site ligados.' : 'Pedidos pelo site pausados. Os clientes veem o cardápio, mas não conseguem enviar pedido.');
      e.target.disabled = false; if (!r) e.target.checked = !on;
    });
    $('#sitePSalvar').addEventListener('click', async () => {
      const ini = $('#sitePIni').value, fim = $('#sitePFim').value;
      if (!ini || !fim) return aviso('Escolha o dia e a hora de pausar e de voltar a receber pedidos.');
      if (new Date(fim) <= new Date(ini)) return aviso('A volta precisa ser depois do começo da pausa.');
      await salvar({ pausa_inicio: new Date(ini).toISOString(), pausa_fim: new Date(fim).toISOString() }, 'Datas salvas: o site pausa e volta sozinho nesses horários.');
    });
    $('#sitePLimpar').addEventListener('click', async () => {
      $('#sitePIni').value = ''; $('#sitePFim').value = '';
      await salvar({ pausa_inicio: null, pausa_fim: null }, 'Datas tiradas.');
    });
    // Enter nas datas não salva o aviso (o card do aviso é um formulário)
    ['#sitePIni', '#sitePFim'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }));
    pintar();
  }
  // Card "Aviso no site" (Configurações): administrador e quem tem senha dos dados sensíveis
  const htmlAviso = (AV, LS) => `
      <form class="card cfg-aviso" id="formAviso">
        <div><h2 class="cfg-aviso__h">Aviso no site <span class="cfg-aviso__st" id="avStatus"></span></h2><p class="cfg-aviso__d">Uma janela que abre para o cliente toda vez que ele entra no site: feriado, férias, horário diferente, promoção…</p></div>
        <div class="cfg-aviso__lados">
          <div><p class="cfg-aviso__etq">Como o cliente vê</p><div class="cfg-aviso__janela" id="avEditor"></div><p class="cfg-aviso__nota">Toque no texto da janela para ajustar, se quiser.</p></div>
          <div class="cfg-aviso__opcoes">
            <div class="cfg-aviso__passo"><h3><b>1</b> Escolha um modelo</h3>
              <div class="cfg-aviso__modelos" role="group" aria-label="Modelos de aviso">${AV_MODELOS.map((m) => `<button type="button" class="cfg-aviso__modelo" data-avmod="${m.id}" aria-pressed="false"><b>${m.nome}</b><small>${m.dica}</small></button>`).join('')}</div></div>
            <div class="cfg-aviso__passo"><h3><b>2</b> Escolha as datas</h3>
              <div class="cfg-aviso__datas"><label class="campo">Primeiro dia<input type="date" id="avInicio" value="${esc(AV.inicio || '')}"></label>
              <label class="campo">Último dia<input type="date" id="avFim" value="${esc(AV.fim || '')}"></label></div>
              <p class="cfg-aviso__auto" id="avAuto"></p>
              <label class="cfg-aviso__cx"><input type="checkbox" id="avPausa" ${LS.pausa_com_aviso ? 'checked' : ''}><span>Não receber pedidos pelo site nesses dias<small>O cardápio continua aparecendo, mas o cliente não consegue enviar pedido.</small></span></label>
              <details class="cfg-aviso__mais"><summary>Mais opções (cabeçalho)</summary>
                <div class="cfg-aviso__temas" role="group" aria-label="Cabeçalho do aviso">${[['padrao', 'Padrão'], ['natal', 'Natal'], ['anonovo', 'Ano Novo']].map(([t, n]) => `<button type="button" class="cfg-aviso__tema" data-avtema="${t}" aria-pressed="${AV.tema === t}"><img src="topo-${t}.webp?v=5" alt=""><span>${n}</span></button>`).join('')}</div></details></div>
            <div class="cfg-aviso__passo"><h3><b>3</b> Publique</h3>
              <div class="cfg-aviso__pub"><button type="button" class="btn btn--amarelo" id="avSalvar">Publicar no site</button><button type="button" class="btn-link-remover" id="avTirar">Tirar do site</button></div>
              <div class="cfg-aviso__sec"><button type="button" class="btn" id="avVer">Ver como o cliente vê</button><button type="button" class="btn btn--preto" id="avFeed">Baixar imagem para o Instagram</button></div></div>
            ${htmlSite(LS)}
          </div>
        </div>
      </form>`;
  // Modelos do aviso: um toque preenche a janela. datas: o quadro preto e a volta saem das datas escolhidas
  const AV_MODELOS = [
    { id: 'feriado', nome: 'Fechado no feriado', dica: 'Um ou mais dias fechado', datas: true, pausa: true, selo: 'Aviso de funcionamento', titulo: 'Estaremos', titulo_grande: 'Fechados', mensagem: 'Voltamos dia {volta}!', mensagem_grande: 'Bom feriado!' },
    { id: 'ferias', nome: 'Férias', dica: 'Fechado por uns dias', datas: true, pausa: true, selo: 'Aviso de funcionamento', titulo: 'Estaremos', titulo_grande: 'De férias', mensagem: 'Voltamos dia {volta} com tudo!', mensagem_grande: 'Até já!' },
    { id: 'horario', nome: 'Horário diferente', dica: 'Abre mais tarde ou fecha antes', selo: 'Aviso', titulo: 'Hoje abrimos', titulo_grande: 'Mais tarde', destaque: 'Às 20h', destaque_pequeno: '', mensagem: 'Os pedidos pelo site também começam nesse horário.', mensagem_grande: 'Te esperamos!' },
    { id: 'promo', nome: 'Promoção', dica: 'Oferta por tempo limitado', selo: 'Promoção', titulo: 'Só esta semana', titulo_grande: 'X Bacon', destaque: 'R$ 29,90', destaque_pequeno: 'no lanche', mensagem: 'Válido até {fim}.', mensagem_grande: 'Peça já pelo site!' },
    { id: 'voltamos', nome: 'Voltamos', dica: 'Avisar que reabriu', selo: 'Aviso', titulo: 'Já estamos', titulo_grande: 'De volta', destaque: '', destaque_pequeno: '', mensagem: 'Os pedidos pelo site já estão liberados.', mensagem_grande: 'Bom apetite!' },
    { id: 'branco', nome: 'Em branco', dica: 'Escrever do zero', selo: 'Aviso', titulo: '', titulo_grande: '', destaque: '', destaque_pequeno: '', mensagem: '', mensagem_grande: '' }
  ];
  function ligarAviso(AV, avRow, LS) {
    let avSalvo = avRow || {};
    // Aviso no site: o texto é escrito direto na janela (igual o cliente vê); ao lado só datas, ligar e quantas vezes
    const vv = (id) => ($('#' + id) ? $('#' + id).value.trim() : '');
    const avDados = () => ({ ativo: AV.ativo, frequencia: 'sempre', tema: AV.tema, selo: vv('avSelo'), titulo: vv('avT1'), titulo_grande: vv('avT2'), destaque: vv('avD1'), destaque_pequeno: vv('avD2'), mensagem: vv('avM1'), mensagem_grande: vv('avM2'), inicio: $('#avInicio').value || null, fim: $('#avFim').value || null });
    const temTexto = (d) => [d.titulo, d.titulo_grande, d.destaque, d.destaque_pequeno, d.mensagem, d.mensagem_grande].some(Boolean);
    // As linhas grandes diminuem a letra para caber na largura da janela; a mensagem cresce para baixo
    const caber = (el) => {
      if (!el) return;
      if (el.tagName === 'TEXTAREA') { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; return; }
      el.style.fontSize = '';
      let t = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && t > 9) { t -= 1; el.style.fontSize = t + 'px'; }
    };
    const edIds = ['avSelo', 'avT1', 'avT2', 'avD1', 'avD2', 'avM1', 'avM2'];
    // Monta a janela editável (de novo ao trocar o cabeçalho, mantendo o que já foi escrito)
    const montarEditor = (dados) => {
      $('#avEditor').innerHTML = window.avisoSiteEditor ? window.avisoSiteEditor(dados) : '<p>Recarregue a página para editar o aviso.</p>';
      edIds.forEach((id) => { const el = $('#' + id); if (!el) return; el.addEventListener('input', () => caber(el)); });
      requestAnimationFrame(() => edIds.forEach((id) => caber($('#' + id))));
    };
    montarEditor(AV);
    document.querySelectorAll('[data-avtema]').forEach((b) => b.addEventListener('click', () => {
      const d = avDados(); AV.tema = b.dataset.avtema; d.tema = AV.tema;
      document.querySelectorAll('[data-avtema]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      montarEditor(d);
    }));
    const diaBR = (d) => d.split('-').reverse().slice(0, 2).join('/');
    const avPintar = () => {
      const st = $('#avStatus'), salvo = avSalvo;
      const hj = new Date(), hoje = hj.getFullYear() + '-' + String(hj.getMonth() + 1).padStart(2, '0') + '-' + String(hj.getDate()).padStart(2, '0');
      let t = '○ Fora do site', c = '';
      if (window.avisoValendo && window.avisoValendo(salvo)) { t = '● No site agora' + (salvo.fim ? ' até ' + diaBR(salvo.fim) : ''); c = ' cfg-aviso__st--ok'; }
      else if (salvo.ativo && salvo.inicio && hoje < salvo.inicio) { t = '● Publicado: entra no site em ' + diaBR(salvo.inicio); c = ' cfg-aviso__st--esp'; }
      else if (salvo.ativo && salvo.fim && hoje > salvo.fim) t = '○ Fora do site (terminou em ' + diaBR(salvo.fim) + ')';
      $('#avTirar').hidden = !salvo.ativo || (salvo.fim && hoje > salvo.fim);
      st.className = 'cfg-aviso__st' + c; st.textContent = t;
    };
    avPintar();
    // Imagem do aviso para o feed do Instagram (1080 × 1350, retrato 4:5), no mesmo layout das artes do Leandro's:
    // cabeçalho do tema, fundo amarelo com a estampa, selo, título, quadro preto das datas, mensagem e rodapé preto.
    // Desenhada direto no canvas (medidas tiradas da arte de referência, que tem 1122 × 1402); só os textos mudam.
    const carregarImg = (src) => new Promise((ok, falha) => { const im = new Image(); im.onload = () => ok(im); im.onerror = falha; im.src = src; });
    const desenharAvisoFeed = async (d) => {
      const RW = 1122, RH = 1402, AM = '#FFAA01', PR = '#141414', F = 'Montserrat, Arial, sans-serif';
      try { await Promise.all(['900 40px Montserrat', '800 40px Montserrat', '700 40px Montserrat', '400 40px Pacifico'].map((f) => document.fonts.load(f))); } catch (e) { /* segue */ }
      const tema = d.tema === 'natal' || d.tema === 'anonovo' ? d.tema : 'padrao';
      const [topoImg, papel] = await Promise.all([carregarImg('topo-' + tema + '.webp?v=5'), carregarImg('papel.png?v=62').catch(() => null)]);
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      const c = cv.getContext('2d'); c.scale(1080 / RW, 1350 / RH);
      const fonte = (peso, tam, fam) => { c.font = peso + ' ' + tam + 'px ' + (fam || F); };
      // Largura de um texto com espaço entre letras (desenhado letra a letra: funciona em todo navegador)
      const larg = (t, esp) => [...t].reduce((s, ch) => s + c.measureText(ch).width + esp, 0) - (t ? esp : 0);
      const escrever = (t, cx, y, esp) => { if (!esp) { c.textAlign = 'center'; c.fillText(t, cx, y); return; } let x = cx - larg(t, esp) / 2; c.textAlign = 'left'; [...t].forEach((ch) => { c.fillText(ch, x, y); x += c.measureText(ch).width + esp; }); };
      // Tamanho que cabe na largura (começa no tamanho da arte e só diminui)
      const caberTam = (t, peso, tam, max, esp, minimo) => { let z = tam; fonte(peso, z); while (z > (minimo || 20) && larg(t, esp * z / tam) > max) { z -= 2; fonte(peso, z); } return z; };
      const quebrar = (t, max) => { const out = []; let lin = ''; t.split(/\s+/).forEach((w) => { const tt = lin ? lin + ' ' + w : w; if (lin && c.measureText(tt).width > max) { out.push(lin); lin = w; } else lin = tt; }); if (lin) out.push(lin); return out; };
      const ret = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
      // Fundo amarelo com a estampa
      c.fillStyle = AM; c.fillRect(0, 0, RW, RH);
      if (papel) { c.save(); c.globalAlpha = .38; const tw = 560, th = tw * 4; for (let y = 300; y < RH; y += th) for (let x = -60; x < RW; x += tw) c.drawImage(papel, x, y, tw, th); c.restore(); }
      // Cabeçalho do tema escolhido
      const TOPO = RW * topoImg.naturalHeight / topoImg.naturalWidth;
      c.drawImage(topoImg, 0, 0, RW, TOPO);
      // Rodapé preto
      const ROD = 1303;
      c.fillStyle = PR; c.beginPath(); c.moveTo(0, RH); c.lineTo(0, ROD + 48); c.quadraticCurveTo(0, ROD, 48, ROD); c.lineTo(RW - 48, ROD); c.quadraticCurveTo(RW, ROD, RW, ROD + 48); c.lineTo(RW, RH); c.closePath(); c.fill();
      c.fillStyle = AM; c.textBaseline = 'middle'; fonte(700, 26); escrever('@leandros_lanches', 330, 1355, 0); escrever('leandroslanches.com.br', 795, 1355, 0);
      c.fillRect(560, 1339, 2, 32);
      // Partes do aviso (vazias não aparecem), cada uma com a altura e o espaço da arte
      const up = (t) => String(t || '').trim().toLocaleUpperCase('pt-BR');
      const lin = (t) => String(t || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      const partes = [];
      const selo = up(d.selo);
      if (selo) partes.push({ h: 68, gap: 0, des: (y) => {
        const z = caberTam(selo, 800, 28, 880, 2.2); const w = larg(selo, 2.2 * z / 28) + 110;
        c.save(); c.translate(RW / 2, y + 34); c.rotate(-2 * Math.PI / 180);
        c.fillStyle = 'rgba(0,0,0,.2)'; ret(-w / 2 + 5, -34 + 7, w, 68, 34); c.fill();
        c.fillStyle = PR; ret(-w / 2, -34, w, 68, 34); c.fill();
        c.fillStyle = AM; c.textBaseline = 'middle'; escrever(selo, 0, 2, 2.2 * z / 28); c.restore();
      } });
      lin(d.titulo).map(up).forEach((t, k) => partes.push({ h: 50, gap: k ? 4 : 55, des: (y) => { const z = caberTam(t, 800, 50, 960, 1.5); c.fillStyle = PR; c.textBaseline = 'middle'; escrever(t, RW / 2, y + 27, 1.5 * z / 50); } }));
      const t2 = up(d.titulo_grande);
      if (t2) partes.push({ h: 95, gap: 23, des: (y) => { const z = caberTam(t2, 900, 116, 980, -2, 50); c.save(); c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowOffsetX = 2; c.shadowOffsetY = 4; c.shadowBlur = 3; c.fillStyle = PR; c.textBaseline = 'middle'; escrever(t2, RW / 2, y + 50, -2 * z / 116); c.restore(); } });
      const d1 = String(d.destaque || '').trim(), d2 = lin(d.destaque_pequeno).map(up);
      if (d1 || d2.length) {
        const hNum = d1 ? 120 : 0, hPeq = d2.length ? d2.length * 37 + (d2.length - 1) * 16 : 0;
        const h = (d1 ? 65 : 45) + hNum + (d1 && d2.length ? 45 : 0) + hPeq + (d2.length ? 45 : 65);
        partes.push({ h, gap: 45, des: (y) => {
          const X = 126, W = 871;
          c.fillStyle = 'rgba(0,0,0,.2)'; ret(X + 8, y + 10, W, h, 30); c.fill();
          c.fillStyle = PR; ret(X, y, W, h, 30); c.fill();
          let yy = y + (d1 ? 65 : 45);
          if (d1) {
            // "24 a 27": os números em Montserrat e o "a/e/até" em letra cursiva, como na arte
            const pedacos = d1.split(/ (a|e|até) /);
            const medir = (z) => pedacos.reduce((s, pc, k) => { if (k % 2) { fonte(400, z * .36, 'Pacifico, cursive'); return s + c.measureText(pc).width + z * .6; } fonte(900, z); return s + c.measureText(pc).width; }, 0);
            let z = 172; while (z > 50 && medir(z) > W - 90) z -= 3;
            let x = RW / 2 - medir(z) / 2; c.fillStyle = AM; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            const base = yy + 120;
            pedacos.forEach((pc, k) => {
              if (k % 2) { fonte(400, z * .36, 'Pacifico, cursive'); x += z * .3; c.fillText(pc, x, base - z * .24); x += c.measureText(pc).width + z * .3; }
              else { fonte(900, z); c.fillText(pc, x, base - (120 - z * .7) / 2); x += c.measureText(pc).width; }
            });
            yy += 120 + (d2.length ? 45 : 0);
          }
          d2.forEach((t) => { const z = caberTam(t, 800, 52, W - 90, 7); c.fillStyle = '#fff'; c.textBaseline = 'middle'; escrever(t, RW / 2, yy + 20, 7 * z / 52); yy += 37 + 16; });
        } });
      }
      fonte(800, 32);
      const msg = []; lin(d.mensagem).forEach((t) => msg.push(...quebrar(t, 940)));
      msg.forEach((t, k) => partes.push({ h: 40, gap: k ? 2 : 48, des: (y) => { fonte(800, 32); c.fillStyle = PR; c.textBaseline = 'middle'; escrever(t, RW / 2, y + 21, 0); } }));
      const m2 = String(d.mensagem_grande || '').trim();
      if (m2) partes.push({ h: 90, gap: msg.length ? 20 : 48, des: (y) => { const z = caberTam(m2, 900, 100, 1000, 0, 44); c.save(); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowOffsetX = 2; c.shadowOffsetY = 3; c.shadowBlur = 3; c.fillStyle = PR; c.textBaseline = 'middle'; escrever(m2, RW / 2, y + 47, 0); c.restore(); } });
      // Centraliza tudo entre o cabeçalho e o rodapé (se for texto demais, diminui o conjunto para caber)
      if (partes.length) partes[0].gap = 0;
      const total = partes.reduce((s, pt) => s + pt.gap + pt.h, 0), livre = ROD - TOPO, esc = Math.min(1, (livre - 40) / total);
      let y = TOPO + (livre - total * esc) * .54;
      c.save(); c.translate(RW / 2, y); c.scale(esc, esc); c.translate(-RW / 2, 0); y = 0;
      partes.forEach((pt) => { y += pt.gap; pt.des(y); y += pt.h; });
      c.restore();
      return cv;
    };
    $('#avFeed').addEventListener('click', async () => {
      const d = avDados();
      if (!temTexto(d)) return aviso('Escreva o aviso na janela antes de baixar a imagem.');
      const bt = $('#avFeed'), txtBt = bt.textContent; bt.disabled = true; bt.textContent = 'Gerando a imagem…';
      try {
        const cv = await desenharAvisoFeed(d);
        const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
        const nome = 'aviso-leandros-instagram.png';
        const arq = new File([blob], nome, { type: 'image/png' });
        let foi = false;
        if (/iPhone|iPad|Android/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [arq] })) {
          try { await navigator.share({ files: [arq] }); foi = true; } catch (e) { foi = e && e.name === 'AbortError'; }
        }
        if (!foi) {
          const url = URL.createObjectURL(blob), a = document.createElement('a');
          a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
      } catch (e) {
        aviso('Não foi possível gerar a imagem. Tente de novo.');
      } finally { bt.disabled = false; bt.textContent = txtBt; }
    });
    // Publicar / tirar do site (o cliente vê toda vez que abre o site)
    const gravar = async (ativo, bt) => {
      const d = Object.assign(avDados(), { ativo });
      if (ativo && !temTexto(d)) return aviso('Escolha um modelo ou escreva o aviso na janela antes de publicar.');
      if (d.inicio && d.fim && d.fim < d.inicio) return aviso('O último dia está antes do primeiro dia.');
      const txt = bt.textContent; bt.disabled = true; bt.textContent = ativo ? 'Publicando…' : 'Tirando…';
      const { data: salvo, error } = await sb.from('aviso_site').update(Object.assign({}, d, { atualizado_em: new Date().toISOString() })).eq('id', true).select().maybeSingle();
      let erroPausa = null;
      const pausa = $('#avPausa').checked;
      if (!error && salvo && ativo && LS && !!LS.pausa_com_aviso !== pausa) {
        const r = await sb.from('loja_status').update({ pausa_com_aviso: pausa, atualizado_em: new Date().toISOString(), atualizado_por: sessao && sessao.user ? sessao.user.email : null }).eq('id', true).select().maybeSingle();
        if (r.error || !r.data) erroPausa = r.error ? r.error.message : 'sem permissão'; else Object.assign(LS, r.data);
      }
      bt.disabled = false; bt.textContent = txt;
      if (error || !salvo) return aviso('Não foi possível salvar o aviso: ' + (error ? error.message : 'sem permissão'));
      avSalvo = salvo; AV.ativo = salvo.ativo; avPintar();
      if (erroPausa) return aviso('O aviso foi salvo, mas não deu para mudar a pausa dos pedidos: ' + erroPausa);
      aviso(!salvo.ativo ? 'Aviso tirado do site.' : window.avisoValendo(salvo) ? 'Aviso publicado. Quem abrir o site agora já vê.' : 'Aviso publicado. Ele aparece no site nas datas escolhidas.', 'ok');
    };
    $('#avSalvar').addEventListener('click', (e) => gravar(true, e.currentTarget));
    $('#avTirar').addEventListener('click', (e) => gravar(false, e.currentTarget));
    $('#avVer').addEventListener('click', () => { const d = avDados(); if (!temTexto(d)) return aviso('Escolha um modelo ou escreva o aviso na janela.'); window.mostrarAvisoSite(d); });
    $('#formAviso').addEventListener('submit', (ev) => ev.preventDefault());
    // Modelos e datas: as datas viram o quadro preto ("02 a 10 · de janeiro") e o dia da volta
    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    let modelo = null, temaTocado = false;
    const textoDatas = (ini, fim) => {
      if (!ini && !fim) return null;
      const a = (ini || fim).split('-'), b = (fim || ini).split('-');
      if (a.join() === b.join()) return { d1: 'Dia ' + a[2], d2: 'de ' + MESES[+a[1] - 1] };
      if (a[1] === b[1] && a[0] === b[0]) return { d1: a[2] + ' a ' + b[2], d2: 'de ' + MESES[+a[1] - 1] };
      return { d1: a[2] + '/' + a[1] + ' a ' + b[2] + '/' + b[1], d2: '' };
    };
    const temaDaData = (iso) => { if (!iso) return null; const [, m, d] = iso.split('-').map(Number); if ((m === 12 && d >= 31) || (m === 1 && d <= 2)) return 'anonovo'; if (m === 12 && d >= 15) return 'natal'; return 'padrao'; };
    const aplicarModelo = (inicial) => {
      const ini = $('#avInicio').value, fim = $('#avFim').value, d = avDados();
      if (modelo) {
        const t = modelo.datas ? textoDatas(ini, fim) : null;
        const volta = fim ? somaDias(fim, 1).split('-')[2].replace(/^0/, '') : '';
        const troca = (x) => String(x || '').replace('{volta}', volta).replace('{fim}', fim ? diaBR(fim) : '');
        Object.assign(d, { selo: modelo.selo, titulo: modelo.titulo, titulo_grande: modelo.titulo_grande,
          destaque: modelo.datas ? (t ? t.d1 : '') : modelo.destaque, destaque_pequeno: modelo.datas ? (t ? t.d2 : '') : modelo.destaque_pequeno,
          mensagem: !fim && /\{volta\}|\{fim\}/.test(modelo.mensagem) ? (modelo.datas ? 'Voltamos em breve!' : '') : troca(modelo.mensagem), mensagem_grande: modelo.mensagem_grande });
      }
      if (!inicial && !temaTocado && (ini || fim)) { const tm = temaDaData(ini || fim); if (tm) { AV.tema = d.tema = tm; document.querySelectorAll('[data-avtema]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.avtema === tm))); } }
      d.tema = AV.tema;
      if (!inicial) montarEditor(d);
      const t = textoDatas(ini, fim), au = $('#avAuto');
      au.hidden = !(ini || fim);
      if (ini || fim) au.innerHTML = (modelo && modelo.datas && t ? `O aviso escreve sozinho <b>"${esc((t.d1 + ' ' + t.d2).trim())}"</b> e ` : 'O aviso ') + (ini && fim ? `fica no site de <b>${diaBR(ini)}</b> até <b>${diaBR(fim)}</b>.` : fim ? `fica no site até <b>${diaBR(fim)}</b>.` : `entra no site em <b>${diaBR(ini)}</b>.`);
    };
    // Férias: pergunta o cabeçalho (sem arte ou com arte de Natal / Ano Novo)
    const escolherCabecalho = (atual) => new Promise((ok) => {
      const fundo = document.createElement('div');
      fundo.className = 'trava';
      fundo.innerHTML = `<div class="trava__card av-cab" role="dialog" aria-modal="true" aria-label="Escolha o cabeçalho"><button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <h2>Escolha o cabeçalho do aviso</h2><p class="av-cab__d">Com arte ou sem arte. Dá para trocar depois em "Mais opções".</p>
        <div class="av-cab__ops">${[['padrao', 'Sem arte', 'Só a marca'], ['natal', 'Natal', 'Gorro e árvore'], ['anonovo', 'Ano Novo', 'Fogos']].map(([t, n, d]) => `<button type="button" class="av-cab__op" data-cab="${t}" aria-pressed="${t === atual}"><img src="topo-${t}.webp?v=5" alt=""><b>${n}</b><small>${d}</small></button>`).join('')}</div></div>`;
      document.body.appendChild(fundo);
      const sair = (v) => { fundo.remove(); ok(v); };
      fundo.querySelector('.trava__x').addEventListener('click', () => sair(null));
      fundo.addEventListener('click', (e) => { if (e.target === fundo) sair(null); });
      fundo.querySelectorAll('[data-cab]').forEach((x) => x.addEventListener('click', () => sair(x.dataset.cab)));
    });
    document.querySelectorAll('[data-avmod]').forEach((b) => b.addEventListener('click', async () => {
      modelo = AV_MODELOS.find((m) => m.id === b.dataset.avmod);
      document.querySelectorAll('[data-avmod]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#avPausa').checked = !!modelo.pausa;
      if (modelo.id === 'ferias') {
        const t = await escolherCabecalho(AV.tema || 'padrao');
        if (t) { AV.tema = t; temaTocado = true; document.querySelectorAll('[data-avtema]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.avtema === t))); }
      }
      aplicarModelo();
    }));
    ['#avInicio', '#avFim'].forEach((id) => $(id).addEventListener('change', () => {
      if (id === '#avInicio' && $('#avInicio').value && (!$('#avFim').value || $('#avFim').value < $('#avInicio').value)) $('#avFim').value = $('#avInicio').value;
      aplicarModelo();
    }));
    document.querySelectorAll('[data-avtema]').forEach((b) => b.addEventListener('click', () => { temaTocado = true; }));
    aplicarModelo(true);
  }
  // Quem cuida do site: administrador ou usuário com senha dos dados sensíveis (pedidos pelo site, aviso e cardápio)
  const podeSite = () => souAdmin || temSenhaSens;
  async function telaGerencia() {
    carregando();
    const { data: avRow } = await sb.from('aviso_site').select('*').eq('id', true).maybeSingle();
    const { data: lsRow } = await sb.from('loja_status').select('*').eq('id', true).maybeSingle();
    const LS = lsRow || { site_recebendo: true };
    const AV = Object.assign({ ativo: false, selo: 'Aviso', titulo: '', titulo_grande: '', destaque: '', destaque_pequeno: '', mensagem: '', mensagem_grande: '', inicio: null, fim: null, frequencia: 'visita', tema: 'padrao' }, avRow || {});
    C().innerHTML = `<div class="topo"><div><h1>Configurações</h1><p>Cardápio e aviso do site.</p></div></div>
      <div class="card cfg-cardapio"><div><h2>Cardápio</h2><p>Mude nomes, descrições, preços, opções e fotos dos itens, esconda o que acabou ou crie itens novos. As mudanças aparecem no site ao publicar.</p></div>
        <a class="btn btn--amarelo" href="#/cardapio">${svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>')}Editar cardápio</a></div>
      ${htmlAviso(AV, LS)}
`;
    ligarAviso(AV, avRow, LS); ligarSite(LS);
  }
  // ---------- Usuários do painel (só administradores) ----------
  async function fnUsuarios(corpo) {
    const { data, error } = await sb.functions.invoke('usuarios', { body: corpo });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j && j.erro) msg = j.erro; } catch (e) { /* sem corpo */ }
      throw new Error(msg);
    }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  }
  async function telaUsuarios() {
    carregando();
    const { usuarios } = await fnUsuarios({ acao: 'listar' });
    await lerVirada();
    const { data: idsSenha } = await sb.rpc('quem_tem_senha_sensivel');
    const { data: pu } = await sb.rpc('permissoes_usuarios');
    const { data: avRow } = await sb.from('aviso_site').select('*').eq('id', true).maybeSingle();
    const { data: lsRow } = await sb.from('loja_status').select('*').eq('id', true).maybeSingle();
    const LS = lsRow || { site_recebendo: true };
    const AV = Object.assign({ ativo: false, selo: 'Aviso', titulo: '', titulo_grande: '', destaque: '', destaque_pequeno: '', mensagem: '', mensagem_grande: '', inicio: null, fim: null, frequencia: 'visita', tema: 'padrao' }, avRow || {});
    const permsUsu = new Map((pu || []).filter((x) => x.permissoes).map((x) => [x.user_id, x.permissoes]));
    const comSenha = new Set(idsSenha || []);
    const dataHora = (iso) => (iso ? dataBR(iso) + ' ' + horaBR(iso) : '');
    C().innerHTML = `<div class="topo"><div><h1>Configurações</h1><p>Usuários do painel, o que cada um pode fazer, senha dos dados sensíveis e horário da noite.</p></div></div>
      <div class="card cfg-cardapio"><div><h2>Cardápio</h2><p>Mude nomes, descrições, preços, opções e fotos dos itens, esconda o que acabou ou crie itens novos. As mudanças aparecem no site ao publicar.</p></div>
        <a class="btn btn--amarelo" href="#/cardapio">${svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>')}Editar cardápio</a></div>
      ${htmlAviso(AV, LS)}
      <div class="card cx-cfg"><h2>Caixa do usuário comum</h2><p class="cx-d">Como o usuário comum abre o caixa. O administrador escolhe na hora de abrir.</p>
        <div class="cx-cfg__op"><button type="button" class="cx-opt" data-cxmodo="geral"><span class="cx-opt__sel"></span><b>Caixa da noite</b><small>Um caixa só para o food truck inteiro.</small></button><button type="button" class="cx-opt" data-cxmodo="pessoal"><span class="cx-opt__sel"></span><b>Caixa por pessoa</b><small>Cada usuário abre e fecha o seu.</small></button></div>
        <p class="cx-cfg__agora" id="cxModoAgora"></p></div>
      <form class="card perms" id="formPerms">
        <h2>O que o usuário comum pode ver e fazer</h2>
        <label class="campo perms__quem">Valem para
          <select id="permAlvo"><option value="">Todos os usuários comuns (padrão)</option>${usuarios.filter((u) => !u.admin).map((u) => `<option value="${u.user_id}">${esc(u.nome)} — ${esc(u.email)}${permsUsu.get(u.user_id) ? ' · personalizado' : ''}</option>`).join('')}</select></label>
        <p class="perms__ajuda" id="permAjuda"></p>
        <div id="permOpcoes"></div>
        <div class="perms__rodape"><button type="button" class="btn btn--peq perms__padrao" id="permVoltar" hidden>Voltar ao padrão</button><button class="btn btn--amarelo" id="salvarPerms">Salvar permissões</button></div>
      </form>
      <form class="card" id="formVirada" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end">
        <h2 style="grid-column:1/-1;margin:0">Fim da noite</h2>
        <p style="grid-column:1/-1;margin:0;color:#5C4A1F;font-size:13px">Os pedidos feitos até este horário contam na mesma noite, nos filtros de período e nas métricas. Depois dele, a lista de hoje recomeça e o usuário comum só encontra os pedidos anteriores pelo número completo. Mesas abertas continuam no varal.</p>
        <label class="campo" for="viradaHora">A noite termina às<select id="viradaHora">${[0, 1, 2, 3, 4, 5, 6].map((h) => `<option value="${h}"${h === virada ? ' selected' : ''}>0${h}:00${h === 0 ? ' (meia-noite)' : ''}</option>`).join('')}</select></label>
        <button class="btn btn--amarelo" id="salvarVirada" style="min-height:46px">Salvar horário</button>
      </form>
      <form class="card" id="formSenhaSens" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end">
        <h2 style="grid-column:1/-1;margin:0">Senha de acesso aos dados sensíveis</h2>
        <p style="grid-column:1/-1;margin:0;color:#5C4A1F;font-size:13px">Faturamento, valor médio, total gasto por cliente e o download da planilha são só para administradores e para quem receber uma senha aqui. Os demais usuários não veem essas informações. A senha é enviada por e-mail para o usuário.</p>
        <label class="campo" for="sensUsuario">Usuário<select id="sensUsuario" required>${usuarios.map((u) => `<option value="${u.user_id}">${esc(u.nome)} — ${esc(u.email)}${comSenha.has(u.user_id) ? ' (já tem senha)' : ''}</option>`).join('')}</select></label>
        <label class="campo" for="novaSenhaSens">Senha (letras, números e símbolos; mínimo 4)<span class="senha"><input type="password" id="novaSenhaSens" minlength="4" maxlength="72" autocomplete="new-password" required><button type="button" class="olho" data-olho aria-label="Mostrar senha" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path class="olho__risco" d="M3 3l18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></span></label>
        <button class="btn btn--amarelo" id="salvarSenhaSens" style="min-height:46px;white-space:normal;line-height:1.2">Criar senha e enviar</button>
        <div class="sens-remover" id="sensRemoverBox" style="grid-column:1/-1"><span id="sensSituacao"></span><button type="button" class="btn btn--perigo btn--peq" id="sensRemover">Remover a senha deste usuário</button></div>
      </form>
      <form class="card" id="formConvite" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end">
        <h2 style="grid-column:1/-1;margin:0">Criar novo usuário</h2>
        <div class="pilulas" role="radiogroup" aria-label="Como criar" style="grid-column:1/-1">
          <button type="button" class="pilula" role="radio" data-umodo="senha" aria-checked="true">Criar com senha</button>
          <button type="button" class="pilula" role="radio" data-umodo="convite" aria-checked="false">Enviar convite por e-mail</button>
        </div>
        <p id="uDica" style="grid-column:1/-1;margin:0;color:#5C4A1F;font-size:13px"></p>
        <label class="campo">Nome<input id="uNome" maxlength="80" required placeholder="Ex.: Leandro"></label>
        <label class="campo">E-mail<input id="uEmail" type="email" maxlength="120" required placeholder="nome@email.com" autocomplete="off"></label>
        <label class="campo" id="uSenhaBox" for="uSenha">Senha (mínimo 8 caracteres)<span class="senha"><input type="password" id="uSenha" minlength="8" maxlength="72" autocomplete="new-password" placeholder="Senha de acesso"><button type="button" class="olho" data-olho aria-label="Mostrar senha" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path class="olho__risco" d="M3 3l18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></span></label>
        <label class="check"><input type="checkbox" class="chave" id="uAdmin">Administrador (pode gerenciar usuários)</label>
        <button class="btn btn--amarelo" id="uEnviar" style="min-height:46px">Criar usuário</button>
      </form>
      <div class="card"><h2>Equipe (${usuarios.length})</h2><div class="tabela-box"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Tipo</th><th>Situação</th><th>Dados sensíveis</th><th></th><th></th></tr></thead><tbody>
      ${usuarios.map((u) => `<tr><td><b>${esc(u.nome)}</b>${u.eu ? ' <span class="tag">você</span>' : ''}</td><td>${esc(u.email)}</td>
        <td><label class="check" style="min-height:0"><input type="checkbox" class="chave chave--p" data-uadmin="${u.user_id}" ${u.admin ? 'checked' : ''} ${u.eu ? 'disabled' : ''}>Admin</label></td>
        <td>${u.ativo ? 'Último acesso ' + dataHora(u.ultimo_acesso) : '<i>Ainda não entrou</i>'}</td>
        <td style="white-space:nowrap">${comSenha.has(u.user_id) ? `✓ Com senha <button type="button" class="link" data-usensrem="${u.user_id}">remover</button>` : u.admin ? 'Vê (administrador)' : '<i>Não vê</i>'}</td>
        <td style="white-space:nowrap"><button type="button" class="btn" data-ulink="${u.user_id}">${u.ativo ? 'Enviar link de nova senha' : 'Reenviar convite'}</button></td>
        <td class="num" style="white-space:nowrap;padding-left:40px">${u.eu ? '' : `<button type="button" class="btn btn--perigo" data-urem="${u.user_id}">Remover</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="card" id="cardSim" hidden><h2>Dados de simulação</h2><p class="vazio" id="simInfo">Contando…</p>
        <button type="button" class="btn btn--perigo" id="btnSim" hidden style="margin-top:12px">Apagar dados de simulação</button></div>`;
    (async () => {
      // O cartão só aparece enquanto existir pedido de simulação; depois de apagados, ele some de vez
      const { count, error } = await sb.from('pedidos').select('id', { count: 'exact', head: true }).like('numero', 'SIM-%');
      if (error || !count || !$('#cardSim')) return;
      $('#cardSim').hidden = false;
      $('#simInfo').textContent = count + ' pedidos de teste (número começando com SIM-) estão nas métricas. Apague antes de começar a usar de verdade.';
      $('#btnSim').hidden = false;
    })();
    $('#btnSim').addEventListener('click', async () => {
      const b = $('#btnSim');
      if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Confirmar: apagar todos os pedidos SIM-?'; setTimeout(() => { b.classList.remove('conf'); b.textContent = 'Apagar dados de simulação'; }, 5000); return; }
      b.disabled = true;
      const { error } = await sb.from('pedidos').delete().like('numero', 'SIM-%');
      if (error) { b.disabled = false; return aviso('Não foi possível apagar: ' + error.message); }
      cache = {}; achados.clear(); aviso('Dados de simulação apagados de todo o sistema.'); $('#cardSim').remove();
    });
    // Permissões: padrão para todos os comuns, ou só para um usuário escolhido
    const desenharPerms = () => {
      const alvo = $('#permAlvo').value, propria = alvo ? permsUsu.get(alvo) : null;
      const conj = alvo ? Object.assign({}, permsPadrao, propria || {}) : permsPadrao;
      const u = usuarios.find((x) => x.user_id === alvo);
      $('#permAjuda').textContent = !alvo ? 'Vale para todos os usuários que não são administradores e que não têm permissões próprias. O administrador sempre vê e faz tudo.'
        : propria ? `${u ? u.nome : 'Este usuário'} tem permissões próprias (não segue o padrão).` : `${u ? u.nome : 'Este usuário'} está seguindo o padrão. Ao salvar aqui, ele passa a ter permissões próprias.`;
      $('#permVoltar').hidden = !propria;
      $('#permOpcoes').innerHTML = [...new Set(PERMS.map((x) => x[0]))].map((g) => `<fieldset class="perms__grupo"><legend>${g}</legend>${PERMS.filter((x) => x[0] === g).map(([, k, nome, desc]) => `<label class="perms__item"><input type="checkbox" class="chave" data-perm-op="${k}" ${valorPerm(conj, k) ? 'checked' : ''}><span><b>${nome}</b><small>${desc}</small></span></label>`).join('')}</fieldset>`).join('');
    };
    $('#permAlvo').addEventListener('change', desenharPerms);
    desenharPerms();
    const rotuloAlvo = () => { const o = $('#permAlvo').selectedOptions[0]; const u = usuarios.find((x) => x.user_id === o.value); if (u) o.textContent = `${u.nome} — ${u.email}${permsUsu.get(u.user_id) ? ' · personalizado' : ''}`; };
    $('#permVoltar').addEventListener('click', async () => {
      const alvo = $('#permAlvo').value; if (!alvo) return;
      const { error } = await sb.rpc('definir_permissoes_usuario', { alvo, novas: null });
      if (error) return aviso('Não foi possível voltar ao padrão: ' + error.message);
      permsUsu.delete(alvo); rotuloAlvo(); desenharPerms();
      aviso('Pronto: este usuário voltou a seguir o padrão.', 'ok');
    });
    $('#formPerms').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const alvo = $('#permAlvo').value;
      const novo = {}; C().querySelectorAll('[data-perm-op]').forEach((c) => { novo[c.dataset.permOp] = c.checked; });
      const b = $('#salvarPerms'); b.disabled = true; b.textContent = 'Salvando…';
      let erroS = null;
      if (alvo) { const { error } = await sb.rpc('definir_permissoes_usuario', { alvo, novas: novo }); erroS = error; }
      else { const { data, error } = await sb.from('config_painel').update({ permissoes: novo }).eq('id', true).select('permissoes'); erroS = error || (!data || !data.length ? { message: 'sem resposta' } : null); }
      b.disabled = false; b.textContent = 'Salvar permissões';
      if (erroS) return aviso('Não foi possível salvar as permissões. Tente de novo.');
      if (alvo) { permsUsu.set(alvo, novo); rotuloAlvo(); } else { permsPadrao = novo; perms = novo; aplicarPerms(); }
      desenharPerms();
      const u = usuarios.find((x) => x.user_id === alvo);
      aviso(alvo ? `Permissões de ${u ? u.nome : 'este usuário'} salvas. Ele já vê assim ao abrir ou atualizar o painel.` : 'Permissões padrão salvas. Os usuários comuns já veem assim ao abrir ou atualizar o painel.', 'ok');
    });
    ligarAviso(AV, avRow, LS); ligarSite(LS);
    { const cfgCx = await sb.from('config_painel').select('caixa_modo_comum').maybeSingle(); let modoCx = (cfgCx.data && cfgCx.data.caixa_modo_comum) || 'geral';
      const marcar = () => { C().querySelectorAll('[data-cxmodo]').forEach((b) => { const on = b.dataset.cxmodo === modoCx; b.setAttribute('aria-pressed', String(on)); b.querySelector('.cx-opt__sel').textContent = on ? '✓ Em uso' : 'Usar esta'; }); $('#cxModoAgora').innerHTML = 'Em uso agora: <b>' + (modoCx === 'geral' ? 'Caixa da noite' : 'Caixa por pessoa') + '</b>'; };
      marcar();
      C().querySelectorAll('[data-cxmodo]').forEach((b) => b.addEventListener('click', async () => {
        if (b.dataset.cxmodo === modoCx) return;
        const { data, error } = await sb.from('config_painel').update({ caixa_modo_comum: b.dataset.cxmodo }).eq('id', true).select('caixa_modo_comum');
        if (error || !data || !data.length) return aviso('Não foi possível salvar. Tente de novo.');
        modoCx = b.dataset.cxmodo; marcar(); avisoRapido(modoCx === 'geral' ? '✓ Usuário comum: caixa da noite' : '✓ Usuário comum: caixa por pessoa');
      })); }
    $('#formVirada').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const h = Number($('#viradaHora').value), b = $('#salvarVirada');
      b.disabled = true;
      const { data, error } = await sb.from('config_painel').update({ virada_hora: h }).eq('id', true).select('virada_hora');
      b.disabled = false;
      if (error || !data || !data.length) return aviso('Não foi possível salvar o horário. Tente de novo.');
      virada = h; cache = {}; diaTela = diaEquipe();
      aviso('Pronto: a noite termina às 0' + h + ':00.');
    });
    let modo = 'senha';
    const renderModo = () => {
      C().querySelectorAll('[data-umodo]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.umodo === modo)));
      $('#uSenhaBox').hidden = modo !== 'senha';
      $('#uSenha').required = modo === 'senha';
      $('#uEnviar').textContent = modo === 'senha' ? 'Criar usuário' : 'Enviar convite';
      $('#uDica').textContent = modo === 'senha'
        ? 'O usuário já entra no painel com este e-mail e a senha que você definir. Passe a senha para ele pessoalmente.'
        : 'A pessoa recebe um e-mail e cria a própria senha.';
    };
    C().querySelectorAll('[data-umodo]').forEach((b) => b.addEventListener('click', () => { modo = b.dataset.umodo; renderModo(); }));
    C().querySelectorAll('#formConvite [data-olho]').forEach((b) => b.addEventListener('click', (ev) => {
      ev.preventDefault();
      const i = b.parentElement.querySelector('input'), ver = i.type === 'password';
      i.type = ver ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(ver)); b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
    }));
    renderModo();
    C().querySelectorAll('#formSenhaSens [data-olho]').forEach((b) => b.addEventListener('click', (ev) => {
      ev.preventDefault();
      const i = b.parentElement.querySelector('input'), ver = i.type === 'password';
      i.type = ver ? 'text' : 'password'; b.setAttribute('aria-pressed', String(ver));
    }));
    $('#formSenhaSens').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const alvo = $('#sensUsuario').value, senha = $('#novaSenhaSens').value;
      const u = usuarios.find((x) => x.user_id === alvo) || {};
      const b = $('#salvarSenhaSens'), txt = b.textContent; b.disabled = true; b.textContent = 'Salvando…';
      const { error } = await sb.rpc('definir_senha_sensivel', { alvo, nova: senha });
      if (error) { b.disabled = false; b.textContent = txt; return aviso(error.message.replace(/^.*?:\s*/, '')); }
      // E-mail com a senha para o usuário
      let enviado = false, motivo = '';
      try { const r = await fnUsuarios({ acao: 'email_senha_sensivel', user_id: alvo, senha }); enviado = !!r.enviado; motivo = r.motivo || ''; } catch (e) { motivo = e.message; }
      aviso(enviado ? `Senha criada e enviada para ${u.email}.` : `Senha criada para ${u.nome}, mas o e-mail não foi enviado${motivo ? ': ' + motivo : ''}. Passe a senha pessoalmente.`);
      telaUsuarios();
    });
    // Remover a senha do usuário escolhido (a conta dele continua)
    const situacaoSens = () => {
      const id = $('#sensUsuario').value, u = usuarios.find((x) => x.user_id === id) || {}, tem = comSenha.has(id);
      $('#sensSituacao').textContent = tem ? `${u.nome || 'Este usuário'} tem senha de dados sensíveis.` : `${u.nome || 'Este usuário'} ainda não tem senha de dados sensíveis.`;
      const r = $('#sensRemover'); r.hidden = !tem; r.classList.remove('conf'); r.textContent = 'Remover a senha deste usuário';
    };
    $('#sensUsuario').addEventListener('change', situacaoSens);
    situacaoSens();
    $('#sensRemover').addEventListener('click', async () => {
      const r = $('#sensRemover'), id = $('#sensUsuario').value, u = usuarios.find((x) => x.user_id === id) || {};
      if (!r.classList.contains('conf')) { r.classList.add('conf'); r.textContent = `Confirmar: remover a senha de ${u.nome || 'este usuário'}?`; setTimeout(() => { if (r.isConnected) situacaoSens(); }, 5000); return; }
      r.disabled = true;
      const { error } = await sb.rpc('remover_senha_sensivel', { alvo: id });
      r.disabled = false;
      if (error) return aviso('Não foi possível remover: ' + error.message);
      aviso(`Senha de dados sensíveis de ${u.nome || 'usuário'} removida. A conta continua ativa.`); telaUsuarios();
    });
    C().querySelectorAll('[data-usensrem]').forEach((b) => b.addEventListener('click', async () => {
      if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'confirmar?'; setTimeout(() => { b.classList.remove('conf'); b.textContent = 'remover'; }, 4000); return; }
      const { error } = await sb.rpc('remover_senha_sensivel', { alvo: b.dataset.usensrem });
      if (error) return aviso(error.message);
      aviso('Senha de acesso removida.'); telaUsuarios();
    }));
    $('#formConvite').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = $('#uEnviar'), txt = b.textContent; b.disabled = true; b.textContent = modo === 'senha' ? 'Criando…' : 'Enviando…';
      try {
        const email = $('#uEmail').value.trim();
        if (modo === 'senha') {
          await fnUsuarios({ acao: 'criar', nome: $('#uNome').value, email, senha: $('#uSenha').value, admin: $('#uAdmin').checked });
          aviso('Usuário ' + email + ' criado. Já pode entrar no painel.');
        } else {
          await fnUsuarios({ acao: 'convidar', nome: $('#uNome').value, email, admin: $('#uAdmin').checked });
          aviso('Convite enviado para ' + email + '.');
        }
        telaUsuarios();
      } catch (e) { aviso(e.message); b.disabled = false; b.textContent = txt; }
    });
    C().querySelectorAll('[data-uadmin]').forEach((i) => i.addEventListener('change', async () => {
      try { await fnUsuarios({ acao: 'alterar', user_id: i.dataset.uadmin, admin: i.checked }); aviso('Permissão atualizada.'); }
      catch (e) { i.checked = !i.checked; aviso(e.message); }
    }));
    C().querySelectorAll('[data-ulink]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await fnUsuarios({ acao: 'link_senha', user_id: b.dataset.ulink }); aviso('E-mail enviado.'); }
      catch (e) { aviso(e.message); }
      b.disabled = false;
    }));
    C().querySelectorAll('[data-urem]').forEach((b) => b.addEventListener('click', async () => {
      if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Confirmar remoção?'; setTimeout(() => { b.classList.remove('conf'); b.textContent = 'Remover'; }, 4000); return; }
      try { await fnUsuarios({ acao: 'remover', user_id: b.dataset.urem }); aviso('Usuário removido.'); telaUsuarios(); }
      catch (e) { aviso(e.message); }
    }));
  }

  // Rótulos das colunas (no celular as tabelas viram cartões)
  function rotular() {
    C().querySelectorAll('.tabela-box:not(.larga) table').forEach((t) => {
      const nomes = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      if (!nomes.length) return;
      t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', nomes[i] || ''); }));
    });
  }
  let rotularPend = false;
  new MutationObserver(() => { if (rotularPend) return; rotularPend = true; requestAnimationFrame(() => { rotularPend = false; rotular(); }); }).observe($('#conteudo'), { childList: true, subtree: true });

  // ---------- Caixa: abrir, acompanhar (sangria e reforço) e fechar ----------
  const NOTAS = [200, 100, 50, 20, 10, 5, 2];
  const diaCx = (iso) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const horaCx = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const quemCx = (e) => esc(String(e || '').split('@')[0] || '—');
  const partesPed = (p) => (Array.isArray(p.pagamentos) && p.pagamentos.length ? p.pagamentos : [{ forma: p.pagamento || 'Sem forma', valor: p.total }]);
  const meuId = () => (sessao && sessao.user ? sessao.user.id : null);
  // caixa em que entra o que eu recebo: o meu (pessoal) aberto, senão o da noite
  const caixaMeu = (abertos) => abertos.find((c) => c.tipo === 'pessoal' && c.dono === meuId()) || abertos.find((c) => c.tipo === 'geral') || null;
  const nomeCx = (c) => (c.tipo === 'geral' ? 'Caixa da noite' : 'Caixa de ' + quemCx(c.dono_email));

  function contadorNotas(id) {
    return `<details class="cx-notas" id="${id}"><summary>Contar por notas</summary>
      <div class="cx-ngrid">${NOTAS.map((n) => `<label><span>R$ ${n}</span><input type="number" min="0" step="1" inputmode="numeric" data-nota="${n}" placeholder="0"></label>`).join('')}<label><span>Moedas (R$)</span><input data-dinheiro data-moedas inputmode="numeric" placeholder="0,00"></label></div>
      <p class="cx-nsoma">Soma das notas: <b data-soma>R$ 0,00</b> <button type="button" class="btn btn--preto btn--peq" data-usar>Usar este valor</button></p></details>`;
  }
  function ligarNotas(box, alvo) {
    if (!box) return;
    const soma = () => r2([...box.querySelectorAll('[data-nota]')].reduce((s, i) => s + Math.max(0, Math.floor(n0(i.value))) * n0(i.dataset.nota), 0) + lerValor(box.querySelector('[data-moedas]').value));
    const notas = () => { const o = {}; box.querySelectorAll('[data-nota]').forEach((i) => { const q = Math.floor(n0(i.value)); if (q > 0) o[i.dataset.nota] = q; }); const m = lerValor(box.querySelector('[data-moedas]').value); if (m > 0) o.moedas = m; return o; };
    box.addEventListener('input', () => { box.querySelector('[data-soma]').textContent = brl(soma()); });
    box.querySelector('[data-usar]').addEventListener('click', () => { alvo.value = mascaraDinheiro(String(Math.round(soma() * 100))); alvo.__notas = notas(); alvo.dispatchEvent(new Event('input', { bubbles: true })); avisoRapido('✓ Valor das notas usado'); });
  }

  async function telaCaixa(idVer) {
    carregando();
    const [ab, cfg] = await Promise.all([
      sb.from('caixas').select('*').is('fechado_em', null).order('aberto_em'),
      sb.from('config_painel').select('caixa_modo_comum').maybeSingle()]);
    if (ab.error) throw ab.error;
    const abertos = ab.data || [], modoComum = (cfg.data && cfg.data.caixa_modo_comum) || 'geral';
    let c = idVer ? abertos.find((x) => x.id === idVer) : caixaMeu(abertos);
    if (idVer && !c) { const r = await sb.from('caixas').select('*').eq('id', idVer).maybeSingle(); c = r.data; }
    if (!c || (!c.fechado_em && c.tipo === 'pessoal' && c.dono !== meuId() && !souAdmin && !idVer)) return telaAbrirCaixa(abertos, modoComum);
    if (c.fechado_em) return telaCaixaFechado(c);
    return telaCaixaAberto(c, abertos);
  }

  async function telaAbrirCaixa(abertos, modoComum) {
    const ult = await sb.from('caixas').select('fundo, aberto_em').not('fechado_em', 'is', null).order('aberto_em', { ascending: false }).limit(1);
    const ontem = (ult.data || [])[0];
    const outros = abertos.filter((x) => x !== caixaMeu(abertos));
    C().innerHTML = `<section class="faixa"><div><h1>Caixa</h1><p>${esc(diaCx(new Date().toISOString()))} · <span class="cx-pill cx-pill--fe">● Caixa fechado</span></p></div></section>
      <form class="card cx-abrir" id="cxAbrir"><h2>Abrir o caixa${souAdmin ? '' : modoComum === 'pessoal' ? ' (só o seu)' : ' da noite'}</h2><p class="cx-d">Confira o dinheiro que já está na gaveta para o troco.</p>
        <label class="cx-campo">Fundo de troco<input id="cxFundo" data-dinheiro inputmode="numeric" value="${ontem ? mascaraDinheiro(String(Math.round(n0(ontem.fundo) * 100))) : ''}" placeholder="0,00" required></label>
        ${ontem ? `<button type="button" class="cx-ontem" id="cxOntem">↺ Usar o mesmo de ontem · ${brl(ontem.fundo)} <small>abriu ${esc(diaCx(ontem.aberto_em))}</small></button>` : ''}
        ${contadorNotas('cxNotasAbrir')}
        <div class="cx-btns"><button class="btn btn--amarelo cx-btn-grande">Abrir caixa</button></div>
        <p class="cx-d" style="margin:12px 0 0">Quem abre: ${esc(sessao.user.email)}</p></form>
      ${outros.length ? `<div class="card cx-abrir"><h2>Outros caixas abertos</h2>${outros.map((x) => `<a class="cx-mov" href="#/caixa/${x.id}"><span>${nomeCx(x)}<small>aberto ${horaCx(x.aberto_em)}</small></span><b>Ver →</b></a>`).join('')}</div>` : ''}`;
    const f = $('#cxFundo');
    ligarNotas($('#cxNotasAbrir'), f);
    const o = $('#cxOntem'); if (o) o.addEventListener('click', () => { f.value = mascaraDinheiro(String(Math.round(n0(ontem.fundo) * 100))); f.__notas = null; avisoRapido('✓ Fundo de ontem'); });
    $('#cxAbrir').addEventListener('submit', async (e) => {
      e.preventDefault();
      let tipo = null;
      if (souAdmin) { tipo = await escolherTipoCaixa(); if (!tipo) return; }
      const bt = e.target.querySelector('button.btn--amarelo'); bt.disabled = true;
      const { error } = await sb.rpc('caixa_abrir', { p_tipo: tipo, p_fundo: lerValor(f.value), p_notas: f.__notas || null });
      bt.disabled = false;
      if (error) return aviso('Não foi possível abrir: ' + error.message);
      avisoRapido('✓ Caixa aberto'); avisoCaixa(true); telaCaixa();
    });
  }

  function escolherTipoCaixa() {
    return new Promise((ok) => {
      const fundo = document.createElement('div');
      fundo.className = 'trava';
      fundo.innerHTML = `<div class="trava__card cx-tipo" role="dialog" aria-modal="true"><button type="button" class="trava__x" aria-label="Fechar">✕</button>
        <h2>Qual caixa abrir?</h2>
        <button type="button" class="cx-opt" data-t="geral"><b>Caixa da noite</b><small>Um caixa para o food truck inteiro: tudo que for recebido entra nele.</small></button>
        <button type="button" class="cx-opt" data-t="pessoal"><b>Só o meu caixa</b><small>Entra só o que você receber. Os outros continuam no caixa deles ou no da noite.</small></button></div>`;
      document.body.appendChild(fundo);
      const sair = (v) => { fundo.remove(); ok(v); };
      fundo.querySelector('.trava__x').addEventListener('click', () => sair(null));
      fundo.addEventListener('click', (e) => { if (e.target === fundo) sair(null); });
      fundo.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => sair(b.dataset.t)));
    });
  }

  async function dadosCaixa(c) {
    const [ps, mv, abertas] = await Promise.all([
      sb.from('pedidos').select('id, total, pagamento, pagamentos').eq('caixa_id', c.id),
      sb.from('caixa_movimentos').select('*').eq('caixa_id', c.id).is('removido_em', null).order('criado_em'),
      sb.from('pedidos').select('id, numero, mesa, recebimento, total, cliente_nome', { count: 'exact' }).eq('aberto', true).gte('criado_em', new Date(Date.now() - 36e5 * 36).toISOString())]);
    const peds = ps.data || [], movs = mv.data || [];
    const forma = {}; FORMAS.forEach((k) => { forma[k] = { n: 0, v: 0 }; });
    peds.forEach((p) => partesPed(p).forEach((x) => { const k = x.forma || 'Sem forma'; if (!forma[k]) forma[k] = { n: 0, v: 0 }; forma[k].n += 1; forma[k].v = r2(forma[k].v + n0(x.valor)); }));
    const sang = r2(movs.filter((m) => m.tipo === 'sangria').reduce((s, m) => s + n0(m.valor), 0));
    const ref = r2(movs.filter((m) => m.tipo === 'reforco').reduce((s, m) => s + n0(m.valor), 0));
    const gaveta = r2(n0(c.fundo) + forma.Dinheiro.v + ref - sang);
    const total = r2(peds.reduce((s, p) => s + n0(p.total), 0));
    return { peds, movs, forma, sang, ref, gaveta, total, abertas: abertas.data || [] };
  }

  async function telaCaixaAberto(c, abertos) {
    const d = await dadosCaixa(c);
    const meu = c.tipo === 'geral' || c.dono === meuId() || souAdmin;
    const outros = abertos.filter((x) => x.id !== c.id);
    C().innerHTML = `<section class="faixa"><div><h1>${c.tipo === 'geral' ? 'Caixa' : esc(nomeCx(c))}</h1><p>Aberto às ${horaCx(c.aberto_em)} por ${quemCx(c.aberto_por_email)} · <span class="cx-pill cx-pill--ab">● ${c.tipo === 'geral' ? 'Caixa da noite aberto' : 'Caixa pessoal aberto'}</span></p></div>
        ${meu && pode('caixa') ? `<div class="pilulas"><button type="button" class="btn btn--preto" data-mov="sangria">− Sangria</button><button type="button" class="btn btn--preto" data-mov="reforco">+ Reforço</button><button type="button" class="btn btn--amarelo btn--na-faixa" id="cxFechar">Fechar caixa</button></div>` : ''}</section>
      <div class="cx-g"><div class="cx-k cx-k--dest"><small>Deve ter na gaveta</small><b>${brl(d.gaveta)}</b></div><div class="cx-k"><small>Vendido neste caixa</small><b>${brl(d.total)}</b></div><div class="cx-k"><small>Pedidos pagos</small><b>${d.peds.length}</b></div><a class="cx-k" href="#/pedidos"><small>Comandas abertas</small><b>${d.abertas.length}</b></a></div>
      <div class="cx-dois"><div class="card"><h2>Por forma de pagamento</h2><table class="cx-tab"><tr><th>Forma</th><th>Pagamentos</th><th>Total</th></tr>
        ${Object.entries(d.forma).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${x.n}</td><td>${brl(x.v)}</td></tr>`).join('')}</table>
        <p class="cx-d" style="margin:14px 0 0">Gaveta: fundo ${brl(c.fundo)} + dinheiro ${brl(d.forma.Dinheiro.v)}${d.ref ? ' + reforços ' + brl(d.ref) : ''}${d.sang ? ' − sangrias ' + brl(d.sang) : ''}</p></div>
        <div class="card"><h2>Movimentos da gaveta</h2>
          <div class="cx-mov"><span>Abertura · fundo de troco<small>${horaCx(c.aberto_em)} · ${quemCx(c.aberto_por_email)}</small></span><b>${brl(c.fundo)}</b></div>
          ${d.movs.map((m) => `<div class="cx-mov"><span>${m.tipo === 'sangria' ? 'Sangria' : 'Reforço'}${m.motivo ? ' · ' + esc(m.motivo) : ''}<small>${horaCx(m.criado_em)} · ${quemCx(m.criado_por_email)}</small></span><span class="cx-mov__v"><b class="${m.tipo === 'sangria' ? 'cx-falta' : 'cx-ok'}">${m.tipo === 'sangria' ? '−' : '+'} ${brl(m.valor)}</b>${meu && (souAdmin || m.criado_por_email === sessao.user.email) ? `<button type="button" class="cx-x" data-tirarmov="${m.id}" title="Apagar este movimento" aria-label="Apagar este movimento">×</button>` : ''}</span></div>`).join('')}
          ${d.movs.length ? '' : '<p class="cx-d" style="margin:10px 0 0">Nenhuma sangria ou reforço ainda.</p>'}</div></div>
      ${outros.length ? `<div class="card" style="margin-top:18px"><h2>Outros caixas abertos</h2>${outros.map((x) => `<a class="cx-mov" href="#/caixa/${x.id}"><span>${nomeCx(x)}<small>aberto ${horaCx(x.aberto_em)}</small></span><b>Ver →</b></a>`).join('')}</div>` : ''}
      ${souAdmin ? '<p style="margin-top:18px"><a class="btn" href="#/caixas">Histórico de caixas</a></p>' : ''}`;
    C().querySelectorAll('[data-mov]').forEach((b) => b.addEventListener('click', () => movimentoCaixa(c, b.dataset.mov)));
    C().querySelectorAll('[data-tirarmov]').forEach((b) => b.addEventListener('click', async () => {
      if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Apagar?'; b.__t = setTimeout(() => { b.classList.remove('conf'); b.textContent = '×'; }, 4000); return; }
      clearTimeout(b.__t); b.disabled = true;
      const { error } = await sb.rpc('caixa_remover_movimento', { p_mov: b.dataset.tirarmov });
      if (error) { b.disabled = false; return aviso('Não foi possível apagar: ' + error.message); }
      avisoRapido('✓ Movimento apagado'); telaCaixa(c.id === (caixaMeu(abertos) || {}).id ? undefined : c.id);
    }));
    const fc = $('#cxFechar'); if (fc) fc.addEventListener('click', () => telaFecharCaixa(c, d));
  }

  function movimentoCaixa(c, tipo) {
    const fundo = document.createElement('div');
    fundo.className = 'trava';
    fundo.innerHTML = `<form class="trava__card cx-tipo" role="dialog" aria-modal="true"><button type="button" class="trava__x" aria-label="Fechar">✕</button>
      <h2>${tipo === 'sangria' ? 'Sangria · tirar dinheiro da gaveta' : 'Reforço · colocar troco na gaveta'}</h2>
      <label class="cx-campo">Valor<input data-dinheiro inputmode="numeric" placeholder="0,00" required id="cxMovV"></label>
      <label class="cx-campo">Motivo<input id="cxMovM" maxlength="120" placeholder="${tipo === 'sangria' ? 'Ex.: levado para o cofre' : 'Ex.: trocado do mercado'}"></label>
      <button class="btn btn--amarelo cx-btn-grande">${tipo === 'sangria' ? 'Registrar sangria' : 'Registrar reforço'}</button></form>`;
    document.body.appendChild(fundo);
    const sair = () => fundo.remove();
    fundo.querySelector('.trava__x').addEventListener('click', sair);
    setTimeout(() => $('#cxMovV').focus(), 50);
    fundo.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = lerValor($('#cxMovV').value); if (!(v > 0)) return aviso('Digite o valor.');
      const { error } = await sb.rpc('caixa_movimento', { p_caixa: c.id, p_tipo: tipo, p_valor: v, p_motivo: $('#cxMovM').value });
      if (error) return aviso('Não foi possível registrar: ' + error.message);
      sair(); avisoRapido(tipo === 'sangria' ? '✓ Sangria registrada' : '✓ Reforço registrado'); telaCaixa(location.hash.split('/')[2]);
    });
  }

  function telaFecharCaixa(c, d) {
    const sis = { Dinheiro: d.gaveta }; FORMAS.filter((k) => k !== 'Dinheiro').forEach((k) => { sis[k] = d.forma[k].v; });
    const ordem = ['Dinheiro'].concat(FORMAS.filter((k) => k !== 'Dinheiro'));
    C().innerHTML = `<section class="faixa"><div><a class="ped__voltar" href="#/caixa${c.id === undefined ? '' : ''}" id="cxVoltar">← Caixa</a><h1>Fechar caixa</h1><p>Aberto às ${horaCx(c.aberto_em)} · agora ${horaCx(new Date().toISOString())}</p></div></section>
      <form class="card cx-fechar" id="cxFecharF">${d.abertas.length ? `<div class="cx-alerta">⚠ Ainda ${d.abertas.length === 1 ? 'há 1 comanda aberta' : 'há ' + d.abertas.length + ' comandas abertas'}: ${d.abertas.slice(0, 4).map((p) => esc(p.recebimento === 'Mesa' && p.mesa ? 'Mesa ' + p.mesa : p.cliente_nome || '#' + p.numero) + ' · ' + brl(p.total)).join(', ')}${d.abertas.length > 4 ? '…' : ''}. O que for recebido depois entra no próximo caixa aberto.</div>` : ''}
        <h2>Conferência</h2><p class="cx-d">Conte a gaveta e confira o app do banco e a maquininha.</p>
        <table class="cx-tab"><tr><th>Forma</th><th class="cx-col">Sistema</th><th>Conferido</th><th>Diferença</th></tr>
          ${ordem.map((k) => `<tr><td>${k === 'Dinheiro' ? 'Dinheiro (gaveta)' : esc(k)}<small class="cx-sis">Sistema ${brl(sis[k])}</small></td><td class="cx-col">${brl(sis[k])}</td><td><input data-dinheiro inputmode="numeric" data-conf="${esc(k)}" placeholder="0,00"></td><td data-dif="${esc(k)}">—</td></tr>`).join('')}
          <tr class="cx-tot"><td><b>Total</b><small class="cx-sis">Sistema ${brl(ordem.reduce((s, k) => s + sis[k], 0))}</small></td><td class="cx-col"><b>${brl(ordem.reduce((s, k) => s + sis[k], 0))}</b></td><td><b id="cxTotConf">—</b></td><td id="cxTotDif">—</td></tr></table>
        ${contadorNotas('cxNotasFechar')}
        <label class="cx-campo">Observação do fechamento (opcional)<textarea id="cxObs" maxlength="500" placeholder="Ex.: diferença explicada…"></textarea></label>
        <div class="cx-btns"><button class="btn btn--amarelo cx-btn-grande">Fechar caixa e imprimir</button><button type="button" class="btn" id="cxVoltar2">Voltar</button></div></form>`;
    const difTxt = (x) => (Math.abs(x) < 0.005 ? '<span class="cx-ok">ok</span>' : x < 0 ? `<span class="cx-falta">− ${brl(-x)}</span>` : `<span class="cx-sobra">+ ${brl(x)}</span>`);
    const conf = () => { const o = {}; C().querySelectorAll('[data-conf]').forEach((i) => { o[i.dataset.conf] = i.value.trim() === '' ? null : lerValor(i.value); }); return o; };
    const atualizar = () => {
      const o = conf(); let tc = 0, td = 0, todos = true;
      ordem.forEach((k) => { const el = C().querySelector(`[data-dif="${k}"]`); if (o[k] == null) { el.textContent = '—'; todos = false; return; } const x = r2(o[k] - sis[k]); el.innerHTML = difTxt(x); tc += o[k]; td += x; });
      $('#cxTotConf').textContent = todos ? brl(tc) : '—'; $('#cxTotDif').innerHTML = todos ? difTxt(r2(td)) : '—';
    };
    C().querySelector('#cxFecharF').addEventListener('input', atualizar);
    ligarNotas($('#cxNotasFechar'), C().querySelector('[data-conf="Dinheiro"]'));
    const volta = () => telaCaixa(location.hash.split('/')[2]);
    $('#cxVoltar').addEventListener('click', (e) => { e.preventDefault(); volta(); });
    $('#cxVoltar2').addEventListener('click', volta);
    $('#cxFecharF').addEventListener('submit', async (e) => {
      e.preventDefault();
      const o = conf();
      if (ordem.some((k) => o[k] == null)) return aviso('Preencha o valor conferido de todas as formas (se não teve, coloque 0,00).');
      const bt = e.target.querySelector('.btn--amarelo'); bt.disabled = true;
      const obs = $('#cxObs').value;
      const { error } = await sb.rpc('caixa_fechar', { p_caixa: c.id, p_sistema: Object.assign({ fundo: n0(c.fundo), sangrias: d.sang, reforcos: d.ref, pedidos: d.peds.length, vendido: d.total }, sis), p_conferido: o, p_obs: obs });
      bt.disabled = false;
      if (error) return aviso('Não foi possível fechar: ' + error.message);
      imprimir({ numero: 'Caixa', html: comprovanteCaixa(c, sis, o, d, obs) }, ['resumo'], true);
      avisoRapido('✓ Caixa fechado'); avisoCaixa(true); location.hash = '#/caixa'; telaCaixa();
    });
  }

  function comprovanteCaixa(c, sis, conf, d, obs) {
    const L = (a, b) => `<p class="c-linha"><span>${a}</span><b>${b}</b></p>`;
    const ordem = Object.keys(sis);
    let tS = 0, tC = 0;
    const linhas = ordem.map((k) => { tS += sis[k]; tC += n0(conf[k]); const x = r2(n0(conf[k]) - sis[k]); return `<p class="c-tit">${esc(k === 'Dinheiro' ? 'DINHEIRO (GAVETA)' : k.toUpperCase())}</p>` + L('Sistema', brl(sis[k])) + L('Conferido', brl(conf[k])) + L('Diferença', Math.abs(x) < 0.005 ? 'ok' : (x < 0 ? '− ' : '+ ') + brl(Math.abs(x))); }).join('');
    const agora = new Date().toISOString();
    return `<p class="c-dest">FECHAMENTO DE CAIXA</p><p class="c-loja">LEANDRO'S LANCHES</p><p class="c-data">${esc(nomeCx(c))}</p><hr>
      ${L('Aberto', dataBR(c.aberto_em) + ' ' + horaCx(c.aberto_em))}${L('Por', quemCx(c.aberto_por_email))}${L('Fechado', dataBR(agora) + ' ' + horaCx(agora))}${L('Por', quemCx(sessao.user.email))}<hr>
      ${L('Fundo de troco', brl(c.fundo))}${d.ref ? L('Reforços', '+ ' + brl(d.ref)) : ''}${d.sang ? L('Sangrias', '− ' + brl(d.sang)) : ''}${L('Pedidos pagos', d.peds.length)}${L('Vendido', brl(d.total))}<hr>
      ${linhas}<hr>${L('TOTAL SISTEMA', brl(tS))}${L('TOTAL CONFERIDO', brl(tC))}${L('DIFERENÇA', (tC - tS < -0.004 ? '− ' : tC - tS > 0.004 ? '+ ' : '') + brl(Math.abs(r2(tC - tS))))}
      ${obs ? `<hr><p class="c-sub">Obs.: ${esc(obs)}</p>` : ''}<p class="c-fim">Conferido por: ____________</p>`;
  }

  async function telaCaixaFechado(c) {
    const s = c.sistema || {}, o = c.conferido || {};
    const ordem = Object.keys(o);
    C().innerHTML = `<section class="faixa"><div><a class="ped__voltar" href="#/caixas">← Histórico</a><h1>${esc(nomeCx(c))}</h1><p>${esc(diaCx(c.aberto_em))} · ${horaCx(c.aberto_em)} às ${horaCx(c.fechado_em)} · <span class="cx-pill cx-pill--fe">● Fechado</span></p></div>
        ${souAdmin ? '<div class="pilulas"><button type="button" class="btn btn--preto" id="cxReabrir">Reabrir caixa</button></div>' : ''}</section>
      <div class="card cx-fechar"><h2>Conferência</h2><table class="cx-tab"><tr><th>Forma</th><th class="cx-col">Sistema</th><th>Conferido</th><th>Diferença</th></tr>
        ${ordem.map((k) => { const x = r2(n0(o[k]) - n0(s[k])); return `<tr><td>${esc(k)}<small class="cx-sis">Sistema ${brl(s[k])}</small></td><td class="cx-col">${brl(s[k])}</td><td>${brl(o[k])}</td><td>${Math.abs(x) < 0.005 ? '<span class="cx-ok">ok</span>' : x < 0 ? `<span class="cx-falta">− ${brl(-x)}</span>` : `<span class="cx-sobra">+ ${brl(x)}</span>`}</td></tr>`; }).join('')}</table>
        <p class="cx-d" style="margin:14px 0 0">Fundo ${brl(c.fundo)} · ${n0(s.pedidos)} pedidos · vendido ${brl(s.vendido)} · aberto por ${quemCx(c.aberto_por_email)} · fechado por ${quemCx(c.fechado_por_email)}</p>
        ${c.obs ? `<p class="cx-d" style="margin:8px 0 0"><b>Obs.:</b> ${esc(c.obs)}</p>` : ''}</div>`;
    const rb = $('#cxReabrir');
    if (rb) rb.addEventListener('click', async () => {
      if (!rb.classList.contains('conf')) { rb.classList.add('conf'); rb.textContent = 'Reabrir? Toque de novo'; rb.__t = setTimeout(() => { rb.classList.remove('conf'); rb.textContent = 'Reabrir caixa'; }, 4000); return; }
      const { error } = await sb.rpc('caixa_reabrir', { p_caixa: c.id });
      if (error) return aviso('Não foi possível reabrir: ' + error.message);
      avisoRapido('✓ Caixa reaberto'); avisoCaixa(true); location.hash = '#/caixa/' + c.id;
    });
  }

  async function telaHistoricoCaixas() {
    carregando();
    const { data, error } = await sb.from('caixas').select('*').order('aberto_em', { ascending: false }).limit(60);
    if (error) throw error;
    const dif = (c) => { if (!c.conferido || !c.sistema) return null; return r2(Object.keys(c.conferido).reduce((s, k) => s + n0(c.conferido[k]) - n0(c.sistema[k]), 0)); };
    C().innerHTML = `<section class="faixa"><div><a class="ped__voltar" href="#/caixa">← Caixa</a><h1>Histórico de caixas</h1><p>Os últimos 60 caixas abertos</p></div></section>
      <div class="card"><div class="tabela-box"><table class="cx-tab cx-hist"><tr><th>Dia</th><th>Caixa</th><th class="cx-col">Aberto · fechado</th><th>Vendido</th><th>Diferença</th></tr>
      ${(data || []).map((c) => { const x = dif(c); return `<tr data-ir="#/caixa/${c.id}" class="tr--link"><td>${dataBR(c.aberto_em)}</td><td>${esc(nomeCx(c))}</td><td class="cx-col">${horaCx(c.aberto_em)} · ${c.fechado_em ? horaCx(c.fechado_em) : '<b class="cx-ok">aberto</b>'}</td><td>${c.sistema ? brl(c.sistema.vendido) : '—'}</td><td>${x == null ? '—' : Math.abs(x) < 0.005 ? '<span class="cx-ok">ok</span>' : x < 0 ? `<span class="cx-falta">− ${brl(-x)}</span>` : `<span class="cx-sobra">+ ${brl(x)}</span>`}</td></tr>`; }).join('') || '<tr><td colspan="5" class="vazio">Nenhum caixa ainda.</td></tr>'}</table></div></div>`;
    C().querySelectorAll('tr[data-ir]').forEach((tr) => tr.addEventListener('click', () => { location.hash = tr.dataset.ir; }));
  }

  // Aviso (não bloqueia): sem caixa aberto, a faixa lembra de abrir
  let cxEstado = null;
  async function avisoCaixa(recarregar) {
    if (!sessao || !pode('caixa')) return;
    if (recarregar || cxEstado === null) {
      const { data } = await sb.from('caixas').select('id, tipo, dono').is('fechado_em', null);
      cxEstado = !!caixaMeu(data || []);
    }
    let el = document.getElementById('cxAviso');
    const h = location.hash;
    const mostrar = !cxEstado && !/^#\/caixa/.test(h) && (h === '' || h === '#/' || h === '#/pedidos');
    if (!mostrar) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('a'); el.id = 'cxAviso'; el.className = 'cx-aviso'; el.href = '#/caixa'; }
    el.innerHTML = '<b>Caixa fechado</b><span>Os pedidos continuam entrando normalmente. Toque para abrir o caixa.</span>';
    const alvo = C(); if (alvo && el.parentNode !== alvo) alvo.prepend(el);
  }

  setInterval(() => { if (sessao) avisoCaixa(Date.now() % 60000 < 5000); }, 5000);
  // ---------- Rotas ----------
  function rotear() {
    if (!sessao) return;
    const h = location.hash.replace(/^#/, '') || '/';
    if (h !== '/pedidos') { selPed.on = false; selPed.ids.clear(); } // saiu de Pedidos: sai da seleção
    const nome = (h === '/caixa' || h.startsWith('/caixa/') || h === '/caixas') ? 'caixa' : h.startsWith('/cliente/') ? 'clientes' : (h.startsWith('/editar/') || h.startsWith('/adicionar/') || h.startsWith('/pedido/') || h === '/exportar') ? 'pedidos' : (h === '/usuarios' || h === '/cardapio') ? 'configuracoes' : h.startsWith('/balcao/') ? 'balcao' : (h.slice(1) || 'inicio');
    document.querySelectorAll('[data-rota]').forEach((a) => a.classList.toggle('ativo', a.dataset.rota === nome));
    document.body.classList.toggle('tela-balcao', nome === 'balcao' || h.startsWith('/editar/') || h.startsWith('/adicionar/'));
    mesaTela = null; fecharMenus();
    if (h !== '/cardapio') window.onbeforeunload = null;
    const ativo = document.querySelector('[data-rota].ativo'), faixa = document.querySelector('.menu__links');
    // Menu em faixa (celular): só rola se a opção ativa estiver fora da tela, deixando o começo alinhado
    if (ativo && faixa.scrollWidth > faixa.clientWidth) {
      const ini = ativo.offsetLeft - faixa.offsetLeft, fim = ini + ativo.offsetWidth;
      if (fim > faixa.scrollLeft + faixa.clientWidth - 12) faixa.scrollLeft = fim - faixa.clientWidth + 12;
      else if (ini < faixa.scrollLeft + 12) faixa.scrollLeft = Math.max(0, ini - 12);
    }
    let p;
    const aba = (h === '/caixa' || h.startsWith('/caixa/') || h === '/caixas') ? 'caixa' : h.startsWith('/cliente/') ? 'clientes' : h.startsWith('/editar/') ? 'editar' : h.startsWith('/adicionar/') ? 'acrescentar' : h.startsWith('/pedido/') ? 'pedidos' : h === '/pedidos' ? 'pedidos' : (h === '/balcao' || h.startsWith('/balcao/')) ? 'balcao' : h === '/clientes' ? 'clientes' : h === '/exportar' ? 'exportar' : (h === '/' || h === '') ? 'inicio' : null;
    if (aba && !pode(aba)) {
      const prim = ['pedidos', 'inicio', 'clientes', 'balcao', 'exportar'].find(pode);
      const rota = { inicio: '#/', pedidos: '#/pedidos', clientes: '#/clientes', balcao: '#/balcao', exportar: '#/exportar' };
      if (prim && rota[prim] !== '#' + h && !(h === '/' && prim === 'inicio')) { location.replace(rota[prim]); return; }
      C().innerHTML = '<div class="card"><h2>Sem acesso</h2><p class="vazio">Seu usuário não tem acesso a esta parte do painel. Fale com o administrador.</p></div>'; return;
    }
    if (h.startsWith('/cliente/')) p = telaCliente(h.split('/')[2]);
    else if (h.startsWith('/editar/')) p = telaEditar(h.split('/')[2]);
    else if (h.startsWith('/adicionar/')) p = telaAcrescentar(h.split('/')[2]);
    else if (h.startsWith('/pedido/')) p = telaPedido(h.split('/')[2]);
    else if (h === '/pedidos') p = telaPedidos();
    else if (h === '/balcao') p = telaBalcao();
    else if (h.startsWith('/balcao/')) p = telaBalcao(decodeURIComponent(h.split('/')[2]));
    else if (h === '/caixa') p = telaCaixa();
    else if (h.startsWith('/caixa/')) p = telaCaixa(h.split('/')[2]);
    else if (h === '/caixas' && souAdmin) p = telaHistoricoCaixas();
    else if (h === '/clientes') p = telaClientes();
    else if (h === '/exportar') p = telaExportar();
    else if ((h === '/configuracoes' || h === '/usuarios') && souAdmin) p = telaUsuarios();
    else if (h === '/configuracoes' && podeSite()) p = telaGerencia();
    else if (h === '/cardapio' && podeSite()) p = telaCardapio();
    else p = telaInicio();
    Promise.resolve(p).then(() => avisoCaixa()).catch(erroTela);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', rotear);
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
.pop{width:min(440px,100%);max-height:calc(100vh - 40px);overflow:auto;background:#fff;color:#141414;border-radius:20px;border:3px solid #141414;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:22px 22px 18px;display:flex;flex-direction:column;gap:14px;font-family:inherit;text-align:left}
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
