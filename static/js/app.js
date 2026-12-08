/* Núcleo: dados de referência, rotas, filtro global de filial, atalhos e paleta de comandos. */

const Ref = {
  filiais: [], deps: [], cargos: [], funcs: [], hoje: hojeISO(),
  _m: {},
  async carregar() {
    const r = await api.get('/api/referencia');
    this.filiais = r.filiais; this.deps = r.departamentos; this.cargos = r.cargos; this.funcs = r.funcionarios; this.hoje = r.hoje;
    this._m = {
      filial: new Map(r.filiais.map(x => [x.id, x])),
      dep: new Map(r.departamentos.map(x => [x.id, x])),
      cargo: new Map(r.cargos.map(x => [x.id, x])),
      func: new Map(r.funcionarios.map(x => [x.id, x])),
    };
    App.atualizarFiltroFilial();
  },
  filial(id) { return this._m.filial?.get(Number(id)); },
  dep(id) { return this._m.dep?.get(Number(id)); },
  cargo(id) { return this._m.cargo?.get(Number(id)); },
  func(id) { return this._m.func?.get(Number(id)); },
};

/* Opções prontas para os combos */
const Op = {
  filiais({ todas = false, exceto, incluir } = {}) {
    return Ref.filiais.filter(f => (todas || f.ativa || f.id == incluir) && f.id != exceto)
      .map(f => ({ valor: f.id, rotulo: f.nome, sub: [f.sigla, `${f.headcount} pessoa${f.headcount == 1 ? '' : 's'}`].filter(Boolean).join(' · '), busca: f.sigla }));
  },
  deps({ incluir } = {}) {
    return Ref.deps.filter(d => d.status === 'ativo' || d.id == incluir)
      .map(d => ({ valor: d.id, rotulo: d.nome, sub: [d.sigla, d.status !== 'ativo' ? 'desativado' : ''].filter(Boolean).join(' · '), cor: d.cor, busca: d.sigla }));
  },
  cargos({ incluir } = {}) {
    return Ref.cargos.filter(c => c.status === 'ativo' || c.id == incluir)
      .sort((a, b) => (a.departamento_nome || 'zz').localeCompare(b.departamento_nome || 'zz') || a.nome.localeCompare(b.nome))
      .map(c => ({
        valor: c.id, rotulo: c.nome, grupo: c.departamento_nome || 'Sem departamento',
        sub: [c.codigo, c.nivel, faixaTxt(c)].filter(Boolean).join(' · '), busca: `${c.codigo || ''} ${c.cbo || ''} ${c.departamento_nome || ''}`,
      }));
  },
  funcs({ filial, exceto, desligados = false, incluir } = {}) {
    const lista = Ref.funcs.filter(f => (desligados || f.status !== 'desligado' || f.id == incluir) && f.id != exceto);
    const pref = filial ? Number(filial) : null;
    lista.sort((a, b) => ((b.filial_id === pref) - (a.filial_id === pref)) || (a.filial_nome || '').localeCompare(b.filial_nome || '') || a.nome.localeCompare(b.nome));
    return lista.map(f => ({
      valor: f.id, rotulo: f.nome, avatar: f.nome, foto: f.foto, grupo: f.filial_nome || 'Sem filial',
      sub: [f.matricula, f.cargo_nome, f.status !== 'ativo' ? STATUS_ROT[f.status] : ''].filter(Boolean).join(' · '),
      busca: `${f.matricula} ${digitos(f.cpf)} ${f.filial_nome || ''}`,
    }));
  },
};
function faixaTxt(c) {
  if (!c) return '';
  if (c.salario_min && c.salario_max) return `${fmt.moeda(c.salario_min)} – ${fmt.moeda(c.salario_max)}`;
  if (c.salario_min) return `a partir de ${fmt.moeda(c.salario_min)}`;
  if (c.salario_max) return `até ${fmt.moeda(c.salario_max)}`;
  return '';
}

const App = {
  filial: localStorage.getItem('rh.filial') || '',
  hashAtual: '',
  vista: null,          // { nome, sujo(), salvar(), novo(), aba(n), teclas(e), acoes() }

  async iniciar() {
    hidratarIcones();
    let eu;
    try { eu = await api.get('/api/auth/eu'); }
    catch (e) { $('#view').innerHTML = `<div class="vazio">${ic('alerta')}<h4>Não foi possível falar com o servidor</h4><p>${esc(e.message)}</p></div>`; return; }
    if (!eu.usuario) { eu.precisa_configurar ? Login.primeiroAcesso() : Login.mostrar(); return; }
    Perm.definir(eu.usuario);
    if (eu.usuario.trocar_senha) { Login.trocaObrigatoria(eu.usuario); return; }
    Login.renderUsuario();
    this.comboFilial = new Combo($('#filtro-filial'), {
      placeholder: 'Todas as filiais', vazio: true, larguraMin: 280,
      opcoes: () => [{ valor: '', rotulo: 'Todas as filiais', sub: `${Ref.funcs.filter(f => f.status !== 'desligado').length} pessoas` }, ...Op.filiais({ todas: true })],
      valor: this.filial,
      aoMudar: v => this.mudarFilial(v),
    });
    $('#btn-busca').onclick = () => Paleta.abrir();
    $('#btn-atalhos').onclick = () => mostrarAtalhos();
    $('#btn-tema').onclick = () => this.alternarTema();
    $('#btn-novo-func').onclick = () => { location.hash = '#/funcionarios/novo'; };
    this.renderTema();
    document.addEventListener('keydown', e => this.teclado(e));
    window.addEventListener('hashchange', () => this.rotear());
    window.addEventListener('beforeunload', e => { if (this.vista?.sujo?.()) { e.preventDefault(); e.returnValue = ''; } });
    try { await Ref.carregar(); }
    catch (e) { $('#view').innerHTML = `<div class="vazio">${ic('alerta')}<h4>Não foi possível carregar o sistema</h4><p>${esc(e.message)}</p></div>`; return; }
    if (this.filial && !Ref.filial(this.filial)) this.mudarFilial('');
    if (!location.hash) location.replace('#/painel');
    this.rotear();
  },

  atualizarFiltroFilial() { this.comboFilial?.setOpcoes(this.comboFilial.cfg.opcoes); this.comboFilial.value = this.filial; },
  mudarFilial(v) {
    this.filial = v ? String(v) : '';
    localStorage.setItem('rh.filial', this.filial);
    if (this.comboFilial.value != this.filial) this.comboFilial.value = this.filial;
    this.vista?.aoMudarFilial?.();
    toast(this.filial ? `Filial: ${Ref.filial(this.filial)?.nome}` : 'Mostrando todas as filiais', 'ok', { ms: 1600 });
  },

  async rotear() {
    const h = location.hash || '#/painel';
    if (h === this.hashAtual) return;
    if (this.vista?.sujo?.() && !this.vista.mesmaFicha?.(h)) {
      const ok = await confirmar('Há alterações não salvas neste cadastro. Sair mesmo assim?', { titulo: 'Sair sem salvar?', ok: 'Sair sem salvar', perigo: true });
      if (!ok) { history.replaceState(null, '', this.hashAtual); return; }
    }
    // troca de aba dentro da mesma ficha não recarrega a página
    if (this.vista?.mesmaFicha?.(h)) { this.hashAtual = h; this.vista.irPara(h); return; }
    this.hashAtual = h;
    Combo.fecharTodos();
    $$('.menu-pop').forEach(m => m.remove());
    this.vista?.sair?.();
    this.vista = null;
    const raiz = h.split('/')[1] || 'painel';
    $$('.menu a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === raiz));
    const v = $('#view');
    v.innerHTML = '';
    let m;
    try {
      if (h === '#/painel') await Painel.render(v);
      else if (h === '#/funcionarios') await Lista.render(v);
      else if (h === '#/funcionarios/novo') {
        if (Perm.editar) await Ficha.render(v, null);
        else v.innerHTML = `<div class="vazio">${ic('olho')}<h4>Somente visualização</h4><p>Seu usuário não tem permissão para cadastrar funcionários.</p><a class="btn" href="#/funcionarios">Ver funcionários</a></div>`;
      }
      else if ((m = h.match(/^#\/funcionarios\/(\d+)(?:\/([\w-]+))?$/))) await Ficha.render(v, Number(m[1]), m[2]);
      else if (h === '#/atestados') await Atestados.render(v, 'dashboard');
      else if (h === '#/atestados/lancamentos') await Atestados.render(v, 'lancamentos');
      else if (h === '#/departamentos') await Estrutura.departamentos(v);
      else if (h === '#/cargos') await Estrutura.cargos(v);
      else if (h === '#/filiais') await Estrutura.filiais(v);
      else if (h === '#/usuarios') await Usuarios.render(v);
      else v.innerHTML = `<div class="vazio">${ic('alerta')}<h4>Página não encontrada</h4><a class="btn" href="#/painel">Ir para o painel</a></div>`;
    } catch (e) {
      console.error(e);
      v.innerHTML = `<div class="vazio">${ic('alerta')}<h4>Algo deu errado</h4><p>${esc(e.message)}</p></div>`;
    }
    hidratarIcones(v);
    window.scrollTo(0, 0);
  },

  alternarTema() {
    const t = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    document.documentElement.dataset.tema = t;
    localStorage.setItem('rh.tema', t);
    this.renderTema();
  },
  renderTema() {
    const esc_ = document.documentElement.dataset.tema === 'escuro';
    $('#btn-tema').innerHTML = `${ic(esc_ ? 'sol' : 'lua')}<span>${esc_ ? 'Tema claro' : 'Tema escuro'}</span>`;
  },

  _g: 0,
  teclado(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const topo = modalTopo();
    if (ctrl && k === 'k') { e.preventDefault(); Paleta.abrir(); return; }
    if (topo) {
      if (e.key === 'Escape') { e.preventDefault(); topo.fechar(); }
      else if (ctrl && (k === 's' || e.key === 'Enter')) { e.preventDefault(); topo.primario(); }
      return;
    }
    if (ctrl && k === 's') { e.preventDefault(); this.vista?.salvar?.(); return; }
    if (e.altKey && /^[0-9]$/.test(e.key)) { e.preventDefault(); this.vista?.aba?.(e.key === '0' ? 10 : Number(e.key)); return; }
    if (digitando(document.activeElement)) {
      if (e.key === 'Escape' && document.activeElement.tagName !== 'DIV') document.activeElement.blur();
      return;
    }
    if (ctrl || e.altKey) return;
    if (this._g && Date.now() - this._g < 1200) {
      this._g = 0;
      const ir = { p: '#/painel', f: '#/funcionarios', a: '#/atestados', d: '#/departamentos', c: '#/cargos', l: '#/filiais' }[k];
      if (ir) { e.preventDefault(); location.hash = ir; }
      return;
    }
    if (k === 'g') { this._g = Date.now(); return; }
    if (e.key === '?') { e.preventDefault(); mostrarAtalhos(); return; }
    if (e.key === '/') {
      e.preventDefault();
      const b = $('[data-busca]', $('#view'));
      b ? b.focus() : Paleta.abrir();
      return;
    }
    // sem permissão de edição, atalhos que alteram dados não fazem nada
    const nome = this.vista?.nome;
    const podeNovo = nome === 'filiais' ? Perm.filiais : nome === 'usuarios' ? Perm.super : Perm.editar;
    if (k === 'n' && !podeNovo) { toast('Seu usuário só tem permissão para visualizar.', 'aviso', { ms: 1800 }); return; }
    if (!Perm.editar && ['t', 'p', 'a'].includes(k) && (nome === 'ficha' || nome === 'lista')) return;
    if (this.vista?.teclas?.(e)) return;
    if (k === 'n') { e.preventDefault(); this.vista?.novo ? this.vista.novo() : (location.hash = '#/funcionarios/novo'); return; }
    if (k === 'f' && !e.shiftKey) { e.preventDefault(); this.comboFilial.abrir(); }
  },
};

/* ---------------------------------------------------------------- paleta de comandos */
const Paleta = {
  abrir(termoInicial = '') {
    if (modalTopo()?.classe === 'paleta') return;
    const m = modal({ semCab: true, classe: 'paleta' });
    m.classe = 'paleta';
    const box = $('.modal', m.el);
    box.insertAdjacentHTML('afterbegin', `
      <div class="paleta-busca">${ic('busca')}<input placeholder="Buscar funcionário (nome, matrícula, CPF), cargo, departamento ou ação…" autocomplete="off" spellcheck="false"></div>
      <div class="paleta-lista"></div>
      <div class="paleta-rodape"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></div>`);
    const inp = $('input', box), lista = $('.paleta-lista', box);
    inp.value = termoInicial;
    let itens = [], foco = 0;
    const render = () => {
      itens = this.itens(inp.value);
      foco = Math.min(foco, Math.max(0, itens.length - 1));
      let grupo = null;
      lista.innerHTML = itens.length ? itens.map((it, i) => {
        const g = it.grupo !== grupo ? `<div class="combo-grupo">${esc(grupo = it.grupo)}</div>` : '';
        return `${g}<div class="paleta-item ${i === foco ? 'foco' : ''}" data-i="${i}">
          ${it.avatar ? avatar(it.avatar, '', it.foto) : `<span class="ico">${ic(it.icone || 'dir')}</span>`}
          <span class="txt"><b>${esc(it.titulo)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
          ${it.kbd ? `<kbd>${it.kbd}</kbd>` : ''}${it.status ? chipStatus(it.status) : ''}</div>`;
      }).join('') : `<div class="combo-vazio">Nada encontrado</div>`;
      $$('.paleta-item', lista).forEach(el => {
        el.onclick = () => executar(Number(el.dataset.i));
        el.onmousemove = () => { if (foco !== Number(el.dataset.i)) { foco = Number(el.dataset.i); marcar(); } };
      });
    };
    const marcar = () => { $$('.paleta-item', lista).forEach((el, i) => el.classList.toggle('foco', i === foco)); $$('.paleta-item', lista)[foco]?.scrollIntoView({ block: 'nearest' }); };
    const executar = i => { const it = itens[i]; if (!it) return; m.fechar(); setTimeout(() => it.acao(), 10); };
    inp.addEventListener('input', () => { foco = 0; render(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); foco = Math.min(itens.length - 1, foco + 1); marcar(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); foco = Math.max(0, foco - 1); marcar(); }
      else if (e.key === 'Enter') { e.preventDefault(); executar(foco); }
    });
    render();
    setTimeout(() => inp.focus(), 20);
  },

  itens(q) {
    const t = norm(q), partes = t.split(/\s+/).filter(Boolean), d = digitos(q);
    const casa = txt => partes.every(p => norm(txt).includes(p));
    const out = [];
    const acoes = [
      ...(App.vista?.acoes?.() || []),
      Perm.editar && { titulo: 'Novo funcionário', icone: 'mais', kbd: 'N', acao: () => { location.hash = '#/funcionarios/novo'; } },
      Perm.editar && { titulo: 'Lançar atestado', icone: 'saude', acao: () => Atestados.abrir({ aoSalvar: () => App.vista?.recarregar?.() }) },
      { titulo: 'Dashboard de atestados', icone: 'grafico', kbd: 'G A', acao: () => { location.hash = '#/atestados'; } },
      Perm.editar && { titulo: 'Novo departamento', icone: 'dep', acao: () => Estrutura.abrirDep() },
      Perm.editar && { titulo: 'Novo cargo', icone: 'cargo', acao: () => Estrutura.abrirCargo() },
      Perm.filiais && { titulo: 'Nova filial', icone: 'filial', acao: () => Estrutura.abrirFilial() },
      Perm.super && { titulo: 'Usuários e permissões', icone: 'escudo', acao: () => { location.hash = '#/usuarios'; } },
      Perm.super && { titulo: 'Novo usuário', icone: 'mais', acao: () => { location.hash = '#/usuarios'; setTimeout(() => Usuarios.abrir(), 300); } },
      { titulo: 'Alterar minha senha', icone: 'escudo', acao: () => Login.trocarSenha() },
      { titulo: 'Sair do sistema', icone: 'sair', acao: () => Login.sair() },
      { titulo: 'Ir para o painel', icone: 'painel', kbd: 'G P', acao: () => { location.hash = '#/painel'; } },
      { titulo: 'Ir para funcionários', icone: 'pessoas', kbd: 'G F', acao: () => { location.hash = '#/funcionarios'; } },
      { titulo: 'Ir para departamentos', icone: 'dep', kbd: 'G D', acao: () => { location.hash = '#/departamentos'; } },
      { titulo: 'Ir para cargos', icone: 'cargo', kbd: 'G C', acao: () => { location.hash = '#/cargos'; } },
      { titulo: 'Ir para filiais', icone: 'filial', kbd: 'G L', acao: () => { location.hash = '#/filiais'; } },
      { titulo: 'Alternar tema claro/escuro', icone: 'lua', acao: () => App.alternarTema() },
      { titulo: 'Atalhos do teclado', icone: 'teclado', kbd: '?', acao: () => mostrarAtalhos() },
    ].filter(Boolean);
    if (!partes.length) {
      const recentes = (JSON.parse(localStorage.getItem('rh.recentes') || '[]')).map(id => Ref.func(id)).filter(Boolean).slice(0, 5);
      recentes.forEach(f => out.push({ grupo: 'Abertos recentemente', titulo: f.nome, sub: `${f.matricula} · ${f.cargo_nome || 'sem cargo'} · ${f.filial_nome || ''}`, avatar: f.nome, foto: f.foto, status: f.status, acao: () => { location.hash = `#/funcionarios/${f.id}`; } }));
      acoes.forEach(a => out.push({ grupo: 'Ações', ...a }));
      return out;
    }
    const funcs = Ref.funcs.filter(f => casa(`${f.nome} ${f.matricula} ${f.cargo_nome || ''} ${f.filial_nome || ''}`) || (d.length >= 3 && (digitos(f.cpf).includes(d) || f.matricula.includes(d))));
    funcs.sort((a, b) => (a.status === 'desligado') - (b.status === 'desligado') || (norm(b.nome).startsWith(t) - norm(a.nome).startsWith(t)));
    funcs.slice(0, 8).forEach(f => out.push({ grupo: 'Funcionários', titulo: f.nome, sub: `${f.matricula} · ${f.cargo_nome || 'sem cargo'} · ${f.filial_nome || ''}`, avatar: f.nome, foto: f.foto, status: f.status, acao: () => { location.hash = `#/funcionarios/${f.id}`; } }));
    acoes.filter(a => casa(a.titulo)).forEach(a => out.push({ grupo: 'Ações', ...a }));
    Ref.filiais.filter(f => casa(`${f.nome} ${f.sigla || ''}`)).slice(0, 4).forEach(f => out.push({ grupo: 'Filiais', titulo: `Filtrar pela filial ${f.nome}`, sub: `${f.headcount} pessoas`, icone: 'filial', acao: () => App.mudarFilial(f.id) }));
    Ref.deps.filter(x => casa(`${x.nome} ${x.sigla || ''}`)).slice(0, 4).forEach(x => out.push({ grupo: 'Departamentos', titulo: x.nome, sub: `${x.sigla || ''} · ver funcionários`, icone: 'dep', acao: () => Lista.abrirCom({ dep: x.id }) }));
    Ref.cargos.filter(x => casa(`${x.nome} ${x.codigo || ''} ${x.cbo || ''}`)).slice(0, 4).forEach(x => out.push({ grupo: 'Cargos', titulo: x.nome, sub: `${x.codigo || ''} · ${x.departamento_nome || ''}`, icone: 'cargo', acao: () => Estrutura.abrirCargo(x) }));
    return out;
  },
};

function lembrarRecente(id) {
  const r = JSON.parse(localStorage.getItem('rh.recentes') || '[]').filter(x => x !== id);
  r.unshift(id);
  localStorage.setItem('rh.recentes', JSON.stringify(r.slice(0, 8)));
}

function mostrarAtalhos() {
  const l = (t, ...k) => `<div><span>${t}</span><span>${k.map(x => `<kbd>${x}</kbd>`).join('')}</span></div>`;
  modal({
    titulo: 'Atalhos do teclado', tam: 'm',
    corpo: `<div class="atalhos-grade">
      <h4>Geral</h4>
      ${l('Buscar qualquer coisa', 'Ctrl', 'K')}${l('Focar a busca da página', '/')}
      ${l('Novo (funcionário, cargo…)', 'N')}${l('Trocar filial', 'F')}
      ${l('Salvar', 'Ctrl', 'S')}${l('Fechar janela / voltar', 'Esc')}
      ${l('Mostrar atalhos', '?')}${l('Confirmar janela', 'Ctrl', 'Enter')}
      <h4>Navegação</h4>
      ${l('Painel', 'G', 'P')}${l('Funcionários', 'G', 'F')}
      ${l('Departamentos', 'G', 'D')}${l('Cargos', 'G', 'C')}
      ${l('Filiais', 'G', 'L')}${l('Atestados', 'G', 'A')}
      <h4>Listas</h4>
      ${l('Mover seleção', '↑', '↓')}${l('Abrir item', 'Enter')}
      ${l('Status: todos / ativos / afastados / desligados', '1', '–', '4')}${l('Exportar CSV', 'E')}
      <h4>Ficha do funcionário</h4>
      ${l('Ir para a aba 1…10', 'Alt', '1–0')}${l('Aba anterior / próxima', '[', ']')}
      ${l('Transferir de filial', 'T')}${l('Promoção / reajuste', 'P')}
      ${l('Afastar / retornar', 'A')}${l('Adicionar registro na aba', 'N')}
      <h4>Listas suspensas</h4>
      ${l('Abrir já buscando', 'digite')}${l('Limpar seleção', 'Del')}
    </div>`,
  });
}
