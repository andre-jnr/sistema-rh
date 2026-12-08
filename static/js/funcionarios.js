/* Lista de funcionários + ações rápidas (transferir, promover, afastar, retornar). */

const Lista = {
  filtros: JSON.parse(sessionStorage.getItem('rh.lista') || 'null') || { busca: '', dep: null, cargo: null, status: 'ativo' },
  ordem: { col: 'nome', dir: 1 },
  foco: -1,
  linhas: [],

  abrirCom(f) {
    this.filtros = { busca: '', dep: null, cargo: null, status: '', ...f };
    this.salvarFiltros();
    if (location.hash === '#/funcionarios') { App.hashAtual = ''; App.rotear(); } else location.hash = '#/funcionarios';
  },
  salvarFiltros() { sessionStorage.setItem('rh.lista', JSON.stringify(this.filtros)); },

  async render(v) {
    await Ref.carregar();
    App.vista = {
      nome: 'lista',
      aoMudarFilial: () => this.renderTabela(),
      teclas: e => this.teclas(e),
      novo: () => { location.hash = '#/funcionarios/novo'; },
    };
    v.innerHTML = `
      <div class="cabecalho">
        <div><h1>Funcionários</h1><p id="lista-sub"></p></div>
        <div class="acoes">
          <button class="btn" id="btn-csv" title="Exportar a lista filtrada (E)">${ic('planilha')}Exportar</button>
          <a class="btn btn-primario" data-perm="editar" href="#/funcionarios/novo">${ic('mais')}Novo <kbd>N</kbd></a>
        </div>
      </div>
      <div class="cartao">
        <div class="filtros">
          <div class="busca-campo">${ic('busca')}<input class="input" data-busca placeholder="Nome, matrícula, CPF ou cargo" value="${esc(this.filtros.busca)}"><kbd>/</kbd></div>
          <div id="f-dep"></div>
          <div id="f-cargo"></div>
          <div class="seg" id="f-status"></div>
          <button class="btn btn-fantasma btn-p" id="f-limpar" style="display:none">${ic('x')}Limpar filtros</button>
        </div>
        <div class="tabela-wrap"><table class="tabela" id="tab-func"></table></div>
        <div class="rodape-tabela"><span id="lista-cont"></span><span style="margin-left:auto"><kbd>↑</kbd><kbd>↓</kbd> navegar · <kbd>Enter</kbd> abrir · <kbd>1</kbd>–<kbd>4</kbd> status</span></div>
      </div>`;
    const busca = $('[data-busca]', v);
    busca.addEventListener('input', debounce(() => { this.filtros.busca = busca.value; this.foco = -1; this.renderTabela(); }, 120));
    busca.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); busca.blur(); this.moverFoco(1); }
      if (e.key === 'Enter') { e.preventDefault(); if (this.linhas[0]) this.abrir(this.linhas[Math.max(0, this.foco)]); }
    });
    this.cDep = new Combo($('#f-dep', v), { placeholder: 'Todos os departamentos', valor: this.filtros.dep, opcoes: () => Op.deps({ incluir: this.filtros.dep }),
      aoMudar: x => { this.filtros.dep = x; this.renderTabela(); } });
    this.cCargo = new Combo($('#f-cargo', v), { placeholder: 'Todos os cargos', valor: this.filtros.cargo, opcoes: () => Op.cargos({ incluir: this.filtros.cargo }),
      aoMudar: x => { this.filtros.cargo = x; this.renderTabela(); } });
    $('#f-limpar', v).onclick = () => { this.filtros = { busca: '', dep: null, cargo: null, status: 'ativo' }; busca.value = ''; this.cDep.value = null; this.cCargo.value = null; this.renderTabela(); };
    $('#btn-csv', v).onclick = () => this.exportar();
    this.renderTabela();
  },

  filtrar(ignorarStatus = false) {
    const f = this.filtros, termo = norm(f.busca), d = digitos(f.busca), partes = termo.split(/\s+/).filter(Boolean);
    return Ref.funcs.filter(x => {
      if (App.filial && String(x.filial_id) !== String(App.filial)) return false;
      if (f.dep && String(x.departamento_id) !== String(f.dep)) return false;
      if (f.cargo && String(x.cargo_id) !== String(f.cargo)) return false;
      if (!ignorarStatus && f.status && x.status !== f.status) return false;
      if (partes.length) {
        const alvo = norm(`${x.nome} ${x.matricula} ${x.cargo_nome || ''} ${x.departamento_nome || ''}`);
        if (!partes.every(p => alvo.includes(p)) && !(d.length >= 3 && digitos(x.cpf).includes(d))) return false;
      }
      return true;
    });
  },

  renderTabela() {
    const v = $('#view');
    const base = this.filtrar(true);
    const cont = { '': base.length, ativo: 0, afastado: 0, desligado: 0 };
    base.forEach(x => cont[x.status]++);
    $('#f-status', v).innerHTML = [['ativo', 'Ativos'], ['afastado', 'Afastados'], ['desligado', 'Desligados'], ['', 'Todos']]
      .map(([s, r]) => `<button data-s="${s}" class="${this.filtros.status === s ? 'on' : ''}">${r} <span class="n">${cont[s]}</span></button>`).join('');
    $$('#f-status button', v).forEach(b => b.onclick = () => { this.filtros.status = b.dataset.s; this.foco = -1; this.renderTabela(); });

    const { col, dir } = this.ordem;
    let lista = this.filtrar();
    lista.sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? ''), 'pt-BR', { numeric: true }) * dir);
    this.linhas = lista;
    const mostrarFilial = !App.filial;
    const th = (c, t) => `<th class="ord" data-c="${c}">${t}${col === c ? `<span class="seta-ord">${dir > 0 ? '↑' : '↓'}</span>` : ''}</th>`;
    const tab = $('#tab-func', v);
    if (!lista.length) {
      tab.innerHTML = `<tbody><tr style="cursor:default"><td><div class="vazio">${ic('busca')}<h4>Nenhum funcionário encontrado</h4>
        <p>${Ref.funcs.length ? 'Ajuste os filtros ou a busca.' : 'Comece cadastrando o primeiro funcionário.'}</p>
        <a class="btn btn-primario" data-perm="editar" href="#/funcionarios/novo">${ic('mais')}Novo funcionário</a></div></td></tr></tbody>`;
    } else {
      tab.innerHTML = `<thead><tr>${th('nome', 'Funcionário')}${th('cargo_nome', 'Cargo')}${th('departamento_nome', 'Departamento')}
        ${mostrarFilial ? th('filial_nome', 'Filial') : ''}${th('data_admissao', 'Admissão')}${th('status', 'Status')}<th></th></tr></thead>
        <tbody>${lista.map((x, i) => `
          <tr data-i="${i}" class="${i === this.foco ? 'foco' : ''} ${x.status === 'desligado' ? 'apagado' : ''}">
            <td><div class="pessoa">${avatar(x.nome, '', x.foto)}<div><b>${esc(x.nome)}</b><small>${esc(x.matricula)}${x.cpf ? ' · ' + esc(x.cpf) : ''}</small></div></div></td>
            <td>${esc(x.cargo_nome || '—')}</td>
            <td>${x.departamento_nome ? `<span class="tag-dep"><span class="dot" style="background:${x.departamento_cor}"></span>${esc(x.departamento_nome)}</span>` : '<span class="mudo">—</span>'}</td>
            ${mostrarFilial ? `<td>${esc(x.filial_nome || '—')}</td>` : ''}
            <td class="nowrap">${fmt.data(x.data_admissao)}<br><small class="mudo">${x.status === 'desligado' ? 'saiu ' + fmt.data(x.deslig_data) : fmt.tempoCasa(x.data_admissao)}</small></td>
            <td>${chipStatus(x.status)}${x.status === 'afastado' && x.afast_retorno ? `<br><small class="mudo">volta ${fmt.dataCurta(x.afast_retorno)}</small>` : ''}</td>
            <td class="acoes-linha"><button class="btn btn-fantasma btn-p btn-icone" data-menu="${i}" title="Ações">${ic('mais3')}</button></td>
          </tr>`).join('')}</tbody>`;
    }
    $$('th.ord', tab).forEach(t => t.onclick = () => { const c = t.dataset.c; this.ordem = { col: c, dir: this.ordem.col === c ? -this.ordem.dir : 1 }; this.renderTabela(); });
    $$('tbody tr[data-i]', tab).forEach(tr => tr.onclick = e => { if (!e.target.closest('[data-menu]')) this.abrir(lista[tr.dataset.i]); });
    $$('[data-menu]', tab).forEach(b => b.onclick = e => { e.stopPropagation(); this.menu(b, lista[b.dataset.menu]); });

    const fil = App.filial ? Ref.filial(App.filial)?.nome : 'Todas as filiais';
    $('#lista-sub', v).textContent = `${fil} · ${base.filter(x => x.status !== 'desligado').length} em atividade`;
    $('#lista-cont', v).textContent = `${lista.length} de ${base.length} funcionário(s)`;
    const algum = this.filtros.busca || this.filtros.dep || this.filtros.cargo || this.filtros.status !== 'ativo';
    $('#f-limpar', v).style.display = algum ? '' : 'none';
    this.salvarFiltros();
  },

  abrir(x) { location.hash = `#/funcionarios/${x.id}`; },

  menu(ancora, x) {
    const recarregar = () => this.renderTabela();
    menuPop(ancora, [
      { texto: 'Abrir ficha', icone: 'pessoa', acao: () => this.abrir(x) },
      ...(Perm.editar ? ['-',
      x.status !== 'desligado' && { texto: 'Transferir de filial', icone: 'transferir', acao: () => Acoes.transferir(x, recarregar) },
      x.status !== 'desligado' && { texto: 'Promoção / reajuste', icone: 'subir', acao: () => Acoes.movimentar(x, recarregar) },
      x.status === 'ativo' && { texto: 'Afastar', icone: 'pausa', acao: () => Acoes.afastar(x, recarregar) },
      x.status === 'afastado' && { texto: 'Registrar retorno', icone: 'play', acao: () => Acoes.retornar(x, recarregar) },
      x.status !== 'desligado' && { texto: 'Desligar…', icone: 'sair', perigo: true, acao: () => { location.hash = `#/funcionarios/${x.id}/desligamento`; } }] : []),
    ]);
  },

  moverFoco(d) {
    if (!this.linhas.length) return;
    this.foco = Math.max(0, Math.min(this.linhas.length - 1, this.foco + d));
    $$('#tab-func tbody tr').forEach((tr, i) => tr.classList.toggle('foco', i === this.foco));
    $$('#tab-func tbody tr')[this.foco]?.scrollIntoView({ block: 'nearest' });
  },

  teclas(e) {
    const k = e.key;
    if (k === 'ArrowDown' || k === 'j') { e.preventDefault(); this.moverFoco(1); return true; }
    if (k === 'ArrowUp' || k === 'k') { e.preventDefault(); this.moverFoco(-1); return true; }
    if (k === 'Enter' && this.foco >= 0) { e.preventDefault(); this.abrir(this.linhas[this.foco]); return true; }
    if (['1', '2', '3', '4'].includes(k)) { this.filtros.status = ['ativo', 'afastado', 'desligado', ''][Number(k) - 1]; this.foco = -1; this.renderTabela(); return true; }
    if (k.toLowerCase() === 'e') { this.exportar(); return true; }
    if (k.toLowerCase() === 't' && this.foco >= 0) { Acoes.transferir(this.linhas[this.foco], () => this.renderTabela()); return true; }
    if (k.toLowerCase() === 'p' && this.foco >= 0) { Acoes.movimentar(this.linhas[this.foco], () => this.renderTabela()); return true; }
    return false;
  },

  exportar() {
    const fil = App.filial ? Ref.filial(App.filial)?.sigla || 'filial' : 'todas';
    baixarCSV(`funcionarios-${fil}-${Ref.hoje}.csv`, [
      { t: 'Matrícula', v: x => x.matricula }, { t: 'Nome', v: x => x.nome }, { t: 'CPF', v: x => x.cpf },
      { t: 'Filial', v: x => x.filial_nome }, { t: 'Departamento', v: x => x.departamento_nome }, { t: 'Cargo', v: x => x.cargo_nome },
      { t: 'Gestor', v: x => x.gestor_nome }, { t: 'Admissão', v: x => fmt.data(x.data_admissao) }, { t: 'Contrato', v: x => x.tipo_contrato },
      ...(Perm.salarios ? [{ t: 'Salário', v: x => x.salario != null ? fmt.num(x.salario, 2) : '' }] : []), { t: 'Status', v: x => STATUS_ROT[x.status] },
      { t: 'Celular', v: x => x.celular }, { t: 'E-mail', v: x => x.email },
    ], this.linhas);
    toast(`${this.linhas.length} funcionário(s) exportados`);
  },
};

/* ---------------------------------------------------------------- ações de movimentação */
function responsavelDe(depId, filialId) {
  const d = Ref.dep(depId);
  if (!d) return null;
  if (d.responsavel_modo === 'por_filial') return d.responsaveis.find(r => String(r.filial_id) === String(filialId))?.funcionario_id || null;
  return d.responsavel_id || null;
}

const MOTIVOS_AFAST = ['Auxílio-doença (INSS)', 'Acidente de trabalho', 'Licença-maternidade', 'Licença-paternidade', 'Licença não remunerada',
  'Férias', 'Serviço militar', 'Suspensão disciplinar', 'Licença casamento', 'Licença luto', 'Outro'];

const Acoes = {
  async concluir(cb, msg) {
    await Ref.carregar();
    toast(msg);
    cb?.();
  },

  transferir(f, cb) {
    const atual = Ref.filial(f.filial_id);
    const form = montarForm([
      { t: 'html', w: 12, html: `<div class="aviso-caixa info">${ic('transferir')}<div><b>${esc(f.nome)}</b> está hoje em <b>${esc(atual?.nome || 'nenhuma filial')}</b>. A transferência fica registrada na linha do tempo.</div></div>` },
      { n: 'filial_id', l: 'Filial de destino', t: 'combo', w: 8, req: true, opcoes: () => Op.filiais({ exceto: f.filial_id }),
        aoMudar: (v, fm) => {
          fm.ctl.gestor_id.combo.setOpcoes(Op.funcs({ filial: v, exceto: f.id }));
          const r = responsavelDe(fm.ctl.departamento_id.get(), v);
          if (r && r !== f.id) fm.ctl.gestor_id.set(r);
        } },
      { n: 'data', l: 'Data da transferência', t: 'data', req: true, padrao: Ref.hoje },
      { n: 'departamento_id', l: 'Departamento', t: 'combo', w: 6, padrao: f.departamento_id, opcoes: () => Op.deps({ incluir: f.departamento_id }), dica: 'Mantém o atual se não mudar' },
      { n: 'gestor_id', l: 'Gestor na nova filial', t: 'combo', w: 6, padrao: f.gestor_id, opcoes: Op.funcs({ filial: f.filial_id, exceto: f.id }), dica: 'Sugerido pelo responsável do departamento' },
      { n: 'motivo', l: 'Motivo / observação', t: 'area', w: 12, ph: 'Ex.: abertura de vaga, pedido do funcionário, proximidade da residência…' },
    ]);
    modal({
      titulo: 'Transferir de filial', sub: `${esc(f.nome)} · ${esc(f.matricula)}`, corpo: form.el, tam: 'm',
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Transferir', classe: 'btn-primario', icone: 'transferir', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          await api.post(`/api/funcionarios/${f.id}/transferir`, d);
          await this.concluir(cb, `${f.nome.split(' ')[0]} transferido(a) para ${Ref.filial(d.filial_id)?.nome}`);
        },
      }],
    });
  },

  movimentar(f, cb) {
    const cargoAtual = Ref.cargo(f.cargo_id);
    let mudarDep = true;
    const form = montarForm([
      { n: 'tipo', l: 'Tipo de movimentação', t: 'seg', w: 12, padrao: 'promocao', opcoes: [
        { valor: 'promocao', rotulo: 'Promoção' }, { valor: 'reajuste', rotulo: 'Reajuste' }, { valor: 'merito', rotulo: 'Mérito' }, { valor: 'enquadramento', rotulo: 'Enquadramento' }] },
      { n: 'cargo_id', l: 'Cargo', t: 'combo', w: 8, padrao: f.cargo_id, vazio: false, opcoes: () => Op.cargos({ incluir: f.cargo_id }),
        dicaFn: v => v.cargo_id != f.cargo_id ? { txt: `Antes: ${cargoAtual?.nome || 'sem cargo'}`, tipo: '' } : 'Cargo atual',
        aoMudar: (v, fm) => {
          const c = Ref.cargo(v);
          if (fm.ctl.salario && c?.salario_min && (fm.ctl.salario.get() || 0) < c.salario_min) fm.ctl.salario.set(c.salario_min);
          renderDep(fm);
        } },
      { n: 'data', l: 'Vigência', t: 'data', req: true, padrao: Ref.hoje },
      Perm.salarios && { n: 'salario', l: 'Novo salário (R$)', t: 'moeda', w: 6, padrao: f.salario,
        dicaFn: v => {
          const antes = Number(f.salario || 0), novo = Number(v.salario || 0), c = Ref.cargo(v.cargo_id);
          const partes = [];
          let tipo = '';
          if (antes && novo !== antes) partes.push(`${novo > antes ? '+' : ''}${fmt.num((novo / antes - 1) * 100, 1)}% (${novo > antes ? '+' : '−'}${fmt.moeda(Math.abs(novo - antes))})`);
          else partes.push(`Atual: ${fmt.moeda(f.salario)}`);
          if (c && ((c.salario_min && novo < c.salario_min) || (c.salario_max && novo > c.salario_max))) { partes.push(`fora da faixa do cargo (${faixaTxt(c)})`); tipo = 'aviso'; }
          else if (c && faixaTxt(c)) partes.push(`faixa ${faixaTxt(c)}`);
          return { txt: partes.join(' · '), tipo };
        } },
      { n: 'dep', t: 'html', w: 6 },
      { n: 'motivo', l: 'Motivo / observação', t: 'area', w: 12, ph: 'Ex.: dissídio 2026, avaliação de desempenho, nova função…' },
    ].filter(Boolean));
    const renderDep = fm => {
      const c = Ref.cargo(fm.ctl.cargo_id.get());
      const el = fm.ctl.dep.el;
      if (c?.departamento_id && c.departamento_id != f.departamento_id) {
        el.innerHTML = `<label class="aviso-caixa info" style="cursor:pointer;margin-top:22px"><input type="checkbox" ${mudarDep ? 'checked' : ''}>
          <span>Mudar o departamento para <b>${esc(c.departamento_nome)}</b></span></label>`;
        $('input', el).onchange = e => { mudarDep = e.target.checked; };
      } else el.innerHTML = '';
    };
    modal({
      titulo: 'Promoção / reajuste salarial', sub: `${esc(f.nome)} · ${esc(cargoAtual?.nome || 'sem cargo')}${Perm.salarios ? ` · ${fmt.moeda(f.salario)}` : ''}`, corpo: form.el, tam: 'm',
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Registrar', classe: 'btn-primario', icone: 'subir', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          if (String(d.cargo_id) === String(f.cargo_id || '') && Number(d.salario || 0) === Number(f.salario || 0)) { toast(Perm.salarios ? 'Altere o cargo ou o salário.' : 'Escolha o novo cargo.', 'erro'); return false; }
          const c = Ref.cargo(d.cargo_id);
          if (mudarDep && c?.departamento_id && c.departamento_id != f.departamento_id) d.departamento_id = c.departamento_id;
          await api.post(`/api/funcionarios/${f.id}/movimentar`, d);
          await this.concluir(cb, 'Movimentação registrada');
        },
      }],
    });
  },

  afastar(f, cb, preset = {}) {
    const form = montarForm([
      { n: 'motivo', l: 'Motivo', t: 'combo', w: 12, req: true, livre: true, opcoes: MOTIVOS_AFAST,
        aoMudar: (v, fm) => {
          const ini = fm.ctl.inicio.get() || Ref.hoje;
          const dias = { 'Licença-maternidade': 120, 'Licença-paternidade': 5, 'Licença casamento': 3, 'Licença luto': 2, 'Férias': 30 }[v];
          if (dias && !fm.ctl.retorno.get()) fm.ctl.retorno.set(somaDias(ini, dias));
        } },
      { n: 'inicio', l: 'Início', t: 'data', w: 6, req: true, padrao: Ref.hoje },
      { n: 'retorno', l: 'Previsão de retorno', t: 'data', w: 6,
        validar: (v, vals) => v && vals.inicio && v < vals.inicio ? 'Retorno antes do início' : null,
        dicaFn: v => v.retorno && v.inicio ? `${Math.round((new Date(v.retorno) - new Date(v.inicio)) / 864e5)} dias de afastamento` : 'Opcional' },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12 },
    ], preset);
    modal({
      titulo: 'Afastar funcionário', sub: esc(f.nome), corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Afastar', classe: 'btn-primario', icone: 'pausa', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          await api.post(`/api/funcionarios/${f.id}/afastar`, form.get());
          await this.concluir(cb, `${f.nome.split(' ')[0]} afastado(a)`);
        },
      }],
    });
  },

  retornar(f, cb) {
    const form = montarForm([
      { t: 'html', w: 12, html: `<div class="aviso-caixa">${ic('pausa')}<div>Afastado(a) desde <b>${fmt.data(f.afast_inicio)}</b> — ${esc(f.afast_motivo || '')}</div></div>` },
      { n: 'data', l: 'Data do retorno', t: 'data', w: 6, req: true, padrao: Ref.hoje },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12, ph: 'Ex.: ASO de retorno apto' },
    ]);
    modal({
      titulo: 'Registrar retorno ao trabalho', sub: esc(f.nome), corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Registrar retorno', classe: 'btn-primario', icone: 'play', primario: true,
        acao: async () => {
          if (form.validar().length) return false;
          await api.post(`/api/funcionarios/${f.id}/retornar`, form.get());
          await this.concluir(cb, `${f.nome.split(' ')[0]} voltou ao trabalho`);
        },
      }],
    });
  },
};
