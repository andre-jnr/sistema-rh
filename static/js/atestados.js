/* Atestados: lançamento (o mesmo formulário da ficha do funcionário), lista geral e dashboard. */

const CAPITULOS_CID = [
  [/^[AB]/, 'Infecciosas e parasitárias'], [/^(C|D[0-4])/, 'Neoplasias'], [/^D[5-8]/, 'Sangue e imunidade'],
  [/^E/, 'Endócrinas e metabólicas'], [/^F/, 'Transtornos mentais'], [/^G/, 'Sistema nervoso'], [/^H[0-5]/, 'Olhos'],
  [/^H[6-9]/, 'Ouvido'], [/^I/, 'Circulatório'], [/^J/, 'Respiratório'], [/^K/, 'Digestivo e odontológico'], [/^L/, 'Pele'],
  [/^M/, 'Osteomuscular'], [/^N/, 'Geniturinário'], [/^O/, 'Gravidez e parto'], [/^[ST]/, 'Lesões e traumatismos'],
  [/^R/, 'Sintomas sem diagnóstico'], [/^[V-Y]/, 'Causas externas'], [/^Z/, 'Consultas e exames'],
];
const capituloCid = cid => { const c = String(cid || '').toUpperCase().trim(); if (!c) return 'Sem CID'; return CAPITULOS_CID.find(([r]) => r.test(c))?.[1] || 'Outros'; };
const fimAtestado = a => somaDias(a.data_inicio, Math.max(1, Number(a.dias) || 1) - 1);
const diffDias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const PERIODOS = [
  { valor: 'mes', rotulo: 'Este mês' }, { valor: 'mes_ant', rotulo: 'Mês passado' }, { valor: '30d', rotulo: 'Últimos 30 dias' },
  { valor: '90d', rotulo: 'Últimos 90 dias' }, { valor: 'ano', rotulo: 'Este ano' }, { valor: '12m', rotulo: 'Últimos 12 meses' },
  { valor: 'custom', rotulo: 'Personalizado…' },
];

const Atestados = {
  filtro: JSON.parse(sessionStorage.getItem('rh.atest') || 'null') || { periodo: '12m', inicio: null, fim: null, dep: null, tipo: null, busca: '' },
  ordem: { col: 'data_inicio', dir: -1 },
  medidaMensal: 'dias',
  dados: [],

  /* ---------------------------------------------------------------- formulário (usado aqui e na ficha) */
  abrir({ reg = null, funcionarioId = null, aoSalvar, naFicha = false, inicial = {} } = {}) {
    let existentes = null;
    const campos = [];
    if (!funcionarioId) campos.push({ n: 'funcionario_id', l: 'Funcionário', t: 'combo', w: 12, req: true, ph: 'Buscar por nome, matrícula ou CPF…',
      opcoes: () => Op.funcs({ filial: App.filial }), aoMudar: (v, fm) => carregarResumo(v, fm) });
    campos.push({ n: 'resumo', t: 'html', w: 12 });
    campos.push(...SUBCFG.atestados.campos());
    const form = montarForm(campos, reg || inicial);
    const carregarResumo = async (fid, fm) => {
      const el = fm.ctl.resumo.el;
      existentes = null;
      if (!fid) { el.innerHTML = ''; return; }
      existentes = await api.get(`/api/funcionarios/${fid}/atestados`).catch(() => []);
      const outros = existentes.filter(a => a.id !== reg?.id);
      const u12 = outros.filter(a => fmt.dias(a.data_inicio) >= -365);
      const d60 = outros.filter(a => fmt.dias(a.data_inicio) >= -60).reduce((s, a) => s + (a.dias || 0), 0);
      const f = Ref.func(fid);
      if (!u12.length) { el.innerHTML = `<div class="aviso-caixa info">${ic('info')}<div><b>${esc(f?.nome || '')}</b> não tem atestados nos últimos 12 meses.</div></div>`; return; }
      const ult = u12[0];
      el.innerHTML = `<div class="aviso-caixa ${d60 > 15 ? '' : 'info'}">${ic(d60 > 15 ? 'alerta' : 'info')}<div>
        <b>${esc(f?.nome || '')}</b>: ${u12.length} atestado(s) e ${u12.reduce((s, a) => s + (a.dias || 0), 0)} dia(s) nos últimos 12 meses ·
        último em ${fmt.data(ult.data_inicio)} (${esc(ult.tipo || '')}${ult.cid ? ' · ' + esc(ult.cid) : ''}).
        ${d60 > 15 ? `<br><b>${d60} dias nos últimos 60 dias</b> — se for a mesma doença, a partir do 16º dia é com o INSS.` : ''}</div></div>`;
    };
    if (funcionarioId) carregarResumo(funcionarioId, form);
    else if (reg?.funcionario_id) carregarResumo(reg.funcionario_id, form);

    const salvar = async () => {
      if (form.validar().length) return false;
      const fid = funcionarioId || form.ctl.funcionario_id.get();
      const func = Ref.func(fid);
      const d = form.get();
      d.cid = d.cid ? d.cid.toUpperCase() : null;
      if (!existentes) existentes = await api.get(`/api/funcionarios/${fid}/atestados`);
      const ini = d.data_inicio, fim = fimAtestado(d);
      const conflito = existentes.find(a => a.id !== reg?.id && a.data_inicio <= fim && fimAtestado(a) >= ini);
      if (conflito && !await confirmar(`Já existe um atestado de <b>${fmt.data(conflito.data_inicio)}</b> (${conflito.dias} dia(s), ${esc(conflito.tipo || '')}) que coincide com este período. Lançar mesmo assim?`,
        { titulo: 'Período repetido', ok: 'Lançar mesmo assim' })) return false;
      const vals = await enviarAnexosDoForm(form, fid, 'Atestado');
      const corpo = { ...d, documento_id: vals.documento_id };
      delete corpo.funcionario_id; delete corpo.resumo;
      if (reg) await api.put(`/api/atestados/${reg.id}`, corpo);
      else await api.post(`/api/funcionarios/${fid}/atestados`, corpo);
      await aoSalvar?.(reg ? 'Atestado atualizado' : `Atestado lançado · ${func?.nome?.split(' ')[0] || ''}, ${d.dias} dia(s)`);
      if (!reg && Number(d.dias) > 15 && func?.status === 'ativo') {
        setTimeout(async () => {
          if (await confirmar(`O atestado tem <b>${d.dias} dias</b>. A partir do 16º dia o afastamento é pago pelo INSS. Registrar o afastamento de ${esc(func.nome)} agora?`,
            { titulo: 'Afastamento pelo INSS', ok: 'Registrar afastamento' })) {
            Acoes.afastar(func, () => { aoSalvar?.(); App.vista?.recarregar?.(); },
              { motivo: 'Auxílio-doença (INSS)', inicio: somaDias(ini, 15), retorno: somaDias(fim, 1), observacoes: `Atestado de ${fmt.data(ini)} com ${d.dias} dias${d.cid ? ' · CID ' + d.cid : ''}` });
          }
        }, 250);
      }
    };
    const nomeFunc = Ref.func(funcionarioId || reg?.funcionario_id)?.nome;
    modal({
      titulo: reg ? (Perm.editar ? 'Editar atestado' : 'Atestado') : 'Lançar atestado', sub: nomeFunc ? esc(nomeFunc) : 'Fica registrado na ficha do funcionário', corpo: form.el, tam: 'm', edita: 'editar',
      esquerda: reg ? [
        { texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
          if (!await confirmar('Excluir este atestado?', { ok: 'Excluir', perigo: true })) return false;
          await api.del(`/api/atestados/${reg.id}`);
          await aoSalvar?.('Atestado excluído');
        } },
        !naFicha && { texto: 'Abrir ficha', icone: 'pessoa', acao: () => { location.hash = `#/funcionarios/${reg.funcionario_id}/atestados`; } },
      ].filter(Boolean) : [],
      botoes: [
        { texto: 'Cancelar', classe: 'btn-fantasma' },
        !reg && { texto: 'Salvar e lançar outro', acao: async () => { if (await salvar() === false) return false; setTimeout(() => this.abrir({ funcionarioId: naFicha ? funcionarioId : null, aoSalvar, naFicha }), 60); } },
        { texto: reg ? 'Salvar' : 'Lançar', classe: 'btn-primario', primario: true, kbd: 'Ctrl Enter', acao: salvar },
      ].filter(Boolean),
    });
  },

  /* ---------------------------------------------------------------- filtros */
  salvarFiltro() { sessionStorage.setItem('rh.atest', JSON.stringify(this.filtro)); },
  intervalo() {
    const h = Ref.hoje, [Y, M] = h.split('-').map(Number), f = this.filtro;
    const pad = n => String(n).padStart(2, '0');
    const ultimoDia = (y, m) => new Date(y, m, 0).getDate();
    switch (f.periodo) {
      case 'mes': return { ini: `${Y}-${pad(M)}-01`, fim: h };
      case 'mes_ant': { const y = M === 1 ? Y - 1 : Y, m = M === 1 ? 12 : M - 1; return { ini: `${y}-${pad(m)}-01`, fim: `${y}-${pad(m)}-${ultimoDia(y, m)}` }; }
      case '30d': return { ini: somaDias(h, -29), fim: h };
      case '90d': return { ini: somaDias(h, -89), fim: h };
      case 'ano': return { ini: `${Y}-01-01`, fim: h };
      case 'custom': return { ini: f.inicio || somaDias(h, -29), fim: f.fim || h };
      default: return { ini: somaDias(somaDias(h, 1), -365), fim: h };
    }
  },
  /* filtros que não são de data: filial (global), departamento, tipo */
  base() {
    const f = this.filtro;
    return this.dados.filter(a => (!App.filial || String(a.filial_id) === String(App.filial))
      && (!f.dep || String(a.departamento_id) === String(f.dep)) && (!f.tipo || a.tipo === f.tipo));
  },
  noPeriodo(lista, ini, fim) {
    return lista.map(a => {
      const s = a.data_inicio, e = fimAtestado(a);
      const ov = Math.max(0, diffDias(s > ini ? s : ini, e < fim ? e : fim) + 1);
      return (s <= fim && e >= ini) ? { ...a, diasPeriodo: Number(a.dias) === 0 ? 0 : ov } : null;
    }).filter(Boolean);
  },
  quadro() {
    const f = this.filtro;
    return Ref.funcs.filter(x => x.status !== 'desligado' && (!App.filial || String(x.filial_id) === String(App.filial)) && (!f.dep || String(x.departamento_id) === String(f.dep)));
  },

  barraFiltros(v, comBusca) {
    const f = this.filtro, { ini, fim } = this.intervalo();
    const box = $('#at-filtros', v);
    box.innerHTML = `
      <div id="at-periodo" style="width:190px"></div>
      <div id="at-datas" style="display:${f.periodo === 'custom' ? 'flex' : 'none'};gap:6px;align-items:center">
        <input type="date" class="input" style="width:150px" id="at-ini" value="${ini}"><span class="mudo">até</span><input type="date" class="input" style="width:150px" id="at-fim" value="${fim}"></div>
      <div id="at-dep" style="width:210px"></div><div id="at-tipo" style="width:210px"></div>
      ${comBusca ? `<div class="busca-campo">${ic('busca')}<input class="input" data-busca placeholder="Funcionário, CID ou médico" value="${esc(f.busca || '')}"><kbd>/</kbd></div>` : ''}
      <span class="mudo pequeno" style="margin-left:auto">${fmt.data(ini)} – ${fmt.data(fim)}</span>`;
    const re = () => { this.salvarFiltro(); this.desenhar(); };
    new Combo($('#at-periodo', box), { opcoes: PERIODOS, valor: f.periodo, vazio: false, aoMudar: x => {
      if (x === 'custom') { const r = this.intervalo(); f.inicio = r.ini; f.fim = r.fim; }
      f.periodo = x; re();
    } });
    new Combo($('#at-dep', box), { placeholder: 'Todos os departamentos', valor: f.dep, opcoes: () => Op.deps({ incluir: f.dep }), aoMudar: x => { f.dep = x; re(); } });
    const tipos = [...new Set(this.dados.map(a => a.tipo).filter(Boolean))].sort();
    new Combo($('#at-tipo', box), { placeholder: 'Todos os tipos', valor: f.tipo, opcoes: tipos, aoMudar: x => { f.tipo = x; re(); } });
    $('#at-ini', box).onchange = e => { f.inicio = e.target.value; re(); };
    $('#at-fim', box).onchange = e => { f.fim = e.target.value; re(); };
    const b = $('[data-busca]', box);
    if (b) b.oninput = debounce(() => { f.busca = b.value; this.salvarFiltro(); this.desenharLista(); }, 120);
  },

  /* ---------------------------------------------------------------- página */
  async render(v, aba = 'dashboard') {
    this.v = v; this.aba = aba;
    await Ref.carregar();
    this.dados = await api.get('/api/atestados');
    App.vista = {
      nome: 'atestados',
      novo: () => this.abrir({ aoSalvar: () => this.recarregar() }),
      aoMudarFilial: () => this.desenhar(),
      recarregar: () => this.recarregar(),
      teclas: e => this.aba === 'lancamentos' ? this.teclasLista(e) : false,
    };
    v.innerHTML = `
      <div class="cabecalho">
        <div><h1>Atestados</h1><p id="at-sub"></p></div>
        <div class="acoes">
          <div class="seg"><a href="#/atestados" class="${aba === 'dashboard' ? 'on' : ''}" style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:7px;color:inherit;font-weight:550">${ic('grafico')}Dashboard</a>
            <a href="#/atestados/lancamentos" class="${aba === 'lancamentos' ? 'on' : ''}" style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:7px;color:inherit;font-weight:550">${ic('lista')}Lançamentos</a></div>
          <button class="btn btn-primario" id="at-novo" data-perm="editar">${ic('mais')}Lançar atestado <kbd>N</kbd></button>
        </div>
      </div>
      <div class="cartao filtros" id="at-filtros" style="margin-bottom:16px"></div>
      <div id="at-corpo"></div>`;
    $('#at-novo', v).onclick = () => App.vista.novo();
    this.barraFiltros(v, aba === 'lancamentos');
    this.desenhar();
  },

  async recarregar() {
    this.dados = await api.get('/api/atestados');
    await Ref.carregar();
    this.desenhar();
  },

  desenhar() {
    if (!this.v || !$('#at-corpo', this.v)) return;
    const fil = App.filial ? Ref.filial(App.filial)?.nome : 'Todas as filiais';
    $('#at-sub', this.v).textContent = `${fil} · ${this.dados.length} atestado(s) lançados no total`;
    $('.mudo.pequeno', $('#at-filtros', this.v)).textContent = (({ ini, fim }) => `${fmt.data(ini)} – ${fmt.data(fim)}`)(this.intervalo());
    $('#at-datas', this.v).style.display = this.filtro.periodo === 'custom' ? 'flex' : 'none';
    const r = this.intervalo();
    $('#at-ini', this.v).value = r.ini; $('#at-fim', this.v).value = r.fim;
    if (this.aba === 'lancamentos') this.desenharLista(); else this.desenharDashboard();
  },

  /* ---------------------------------------------------------------- lançamentos */
  desenharLista() {
    const corpo = $('#at-corpo', this.v);
    const { ini, fim } = this.intervalo();
    const t = norm(this.filtro.busca), partes = t.split(/\s+/).filter(Boolean);
    let lista = this.noPeriodo(this.base(), ini, fim).filter(a => !partes.length || partes.every(p => norm(`${a.nome} ${a.matricula} ${a.cid || ''} ${a.medico || ''} ${a.tipo || ''}`).includes(p)));
    const { col, dir } = this.ordem;
    lista.sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? ''), 'pt-BR', { numeric: true }) * dir || (b.id - a.id));
    this.linhas = lista; this.foco = -1;
    const th = (c, tt) => `<th class="ord" data-c="${c}">${tt}${col === c ? `<span class="seta-ord">${dir > 0 ? '↑' : '↓'}</span>` : ''}</th>`;
    const dias = lista.reduce((s, a) => s + a.diasPeriodo, 0);
    corpo.innerHTML = `<div class="cartao">
      <div class="sub-topo"><h3>${lista.length} atestado(s)</h3><div class="resumo">${dias} dia(s) no período · ${new Set(lista.map(a => a.funcionario_id)).size} pessoa(s) ·
        ${lista.filter(a => !a.documento_id).length} sem documento anexado</div>
        <button class="btn" id="at-csv">${ic('planilha')}Exportar</button></div>
      ${lista.length ? `<div class="tabela-wrap"><table class="tabela" id="at-tab"><thead><tr>${th('nome', 'Funcionário')}${th('data_inicio', 'Período')}${th('dias', 'Dias')}${th('tipo', 'Tipo')}${th('cid', 'CID')}${th('medico', 'Médico')}${th('departamento_nome', 'Departamento')}<th>Anexo</th></tr></thead>
        <tbody>${lista.map((a, i) => `<tr data-i="${i}">
          <td><div class="pessoa">${avatar(a.nome, '', a.foto)}<div><b>${esc(a.nome)}</b><small>${esc(a.matricula)}${App.filial ? '' : ' · ' + esc(a.filial_nome || '')}</small></div></div></td>
          <td class="nowrap">${fmt.data(a.data_inicio)}${a.dias > 1 ? `<br><small class="mudo">até ${fmt.data(fimAtestado(a))}</small>` : ''}</td>
          <td><b>${a.dias ?? '—'}</b>${a.dias > 15 ? ` <span class="chip aviso" title="Acima de 15 dias">${ic('alerta')}INSS</span>` : ''}</td>
          <td>${esc(a.tipo || '—')}</td>
          <td>${a.cid ? `<span class="chip">${esc(a.cid)}</span><br><small class="mudo">${esc(capituloCid(a.cid))}</small>` : '<span class="mudo">—</span>'}</td>
          <td>${esc(a.medico || '—')}${a.crm ? `<br><small class="mudo">CRM ${esc(a.crm)}</small>` : ''}</td>
          <td>${a.departamento_nome ? `<span class="tag-dep"><span class="dot" style="background:${a.departamento_cor}"></span>${esc(a.departamento_nome)}</span>` : '—'}</td>
          <td>${a.documento_id ? `<button class="btn btn-fantasma btn-p btn-icone" data-doc="${i}" title="Ver atestado">${ic('doc')}</button>` : '<span class="chip aviso" title="Sem documento anexado">pendente</span>'}</td>
        </tr>`).join('')}</tbody></table></div>`
        : `<div class="vazio">${ic('saude')}<h4>Nenhum atestado no período</h4><p>Ajuste o período ou os filtros.</p><button class="btn btn-primario" data-novo data-perm="editar">${ic('mais')}Lançar atestado</button></div>`}
      <div class="rodape-tabela"><span><kbd>↑</kbd><kbd>↓</kbd> navegar · <kbd>Enter</kbd> abrir · <kbd>N</kbd> lançar</span></div></div>`;
    $$('th.ord', corpo).forEach(h => h.onclick = () => { const c = h.dataset.c; this.ordem = { col: c, dir: this.ordem.col === c ? -this.ordem.dir : (c === 'data_inicio' || c === 'dias' ? -1 : 1) }; this.desenharLista(); });
    $$('tbody tr[data-i]', corpo).forEach(tr => tr.onclick = e => { if (!e.target.closest('[data-doc]')) this.editar(lista[tr.dataset.i]); });
    $$('[data-doc]', corpo).forEach(b => b.onclick = e => { e.stopPropagation(); const a = lista[b.dataset.doc]; Docs.ver({ id: a.documento_id, nome_original: a.documento_nome, mime: a.documento_mime }); });
    $$('[data-novo]', corpo).forEach(b => b.onclick = () => App.vista.novo());
    $('#at-csv', corpo).onclick = () => baixarCSV(`atestados-${ini}-a-${fim}.csv`, [
      { t: 'Matrícula', v: a => a.matricula }, { t: 'Funcionário', v: a => a.nome }, { t: 'Filial', v: a => a.filial_nome }, { t: 'Departamento', v: a => a.departamento_nome },
      { t: 'Cargo', v: a => a.cargo_nome }, { t: 'Início', v: a => fmt.data(a.data_inicio) }, { t: 'Fim', v: a => fmt.data(fimAtestado(a)) }, { t: 'Dias', v: a => a.dias },
      { t: 'Dias no período', v: a => a.diasPeriodo }, { t: 'Tipo', v: a => a.tipo }, { t: 'CID', v: a => a.cid }, { t: 'Capítulo CID', v: a => capituloCid(a.cid) },
      { t: 'Médico', v: a => a.medico }, { t: 'CRM', v: a => a.crm }, { t: 'Documento anexado', v: a => a.documento_id ? 'Sim' : 'Não' },
    ], lista);
  },
  editar(a) { this.abrir({ reg: a, aoSalvar: () => this.recarregar() }); },
  teclasLista(e) {
    const linhas = $$('#at-tab tbody tr', this.v);
    if (!linhas.length) return false;
    const mover = d => { this.foco = Math.max(0, Math.min(linhas.length - 1, this.foco + d)); linhas.forEach((tr, i) => tr.classList.toggle('foco', i === this.foco)); linhas[this.foco].scrollIntoView({ block: 'nearest' }); };
    if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); mover(1); return true; }
    if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); mover(-1); return true; }
    if (e.key === 'Enter' && this.foco >= 0) { this.editar(this.linhas[this.foco]); return true; }
    return false;
  },

  /* ---------------------------------------------------------------- dashboard */
  desenharDashboard() {
    const corpo = $('#at-corpo', this.v);
    const { ini, fim } = this.intervalo();
    const n = diffDias(ini, fim) + 1;
    const pIni = somaDias(ini, -n), pFim = somaDias(ini, -1);
    const base = this.base();
    const at = this.noPeriodo(base, ini, fim);
    const ant = this.noPeriodo(base, pIni, pFim);
    const quadro = this.quadro();
    const hc = Math.max(1, quadro.length);
    const soma = l => l.reduce((s, a) => s + a.diasPeriodo, 0);
    const dias = soma(at), diasAnt = soma(ant);
    const pessoas = new Set(at.map(a => a.funcionario_id)).size;
    const taxa = dias / (hc * n) * 100, taxaAnt = diasAnt / (hc * n) * 100;
    const curtos = at.filter(a => Number(a.dias) <= 1).length;
    const semDoc = at.filter(a => !a.documento_id).length;
    const acima15 = at.filter(a => Number(a.dias) > 15);

    const delta = (agora, antes, invert = true) => {
      if (!antes && !agora) return '<span class="mudo">igual ao período anterior</span>';
      if (!antes) return '<span class="mudo">sem base no período anterior</span>';
      const p = (agora / antes - 1) * 100;
      if (Math.abs(p) < 0.5) return '<span class="mudo">→ estável vs anterior</span>';
      const ruim = invert ? p > 0 : p < 0;
      return `<span class="delta ${ruim ? 'ruim' : 'bom'}">${p > 0 ? '▲' : '▼'} ${fmt.num(Math.abs(p), Math.abs(p) < 10 ? 1 : 0)}%</span> <span class="mudo">vs anterior (${fmt.num(antes, antes % 1 ? 1 : 0)})</span>`;
    };

    // agrupamentos
    const agrupar = (lista, chave) => {
      const m = new Map();
      lista.forEach(a => {
        const k = chave(a) ?? '—';
        const o = m.get(k) || { k, n: 0, dias: 0, pessoas: new Set(), ex: a };
        o.n++; o.dias += a.diasPeriodo; o.pessoas.add(a.funcionario_id); m.set(k, o);
      });
      return [...m.values()];
    };
    const porDep = agrupar(at, a => a.departamento_id).map(o => {
      const dep = Ref.dep(o.k), hcDep = quadro.filter(f => String(f.departamento_id) === String(o.k)).length || o.pessoas.size;
      return { ...o, nome: dep?.nome || 'Sem departamento', cor: dep?.cor, hc: hcDep, porPessoa: o.dias / hcDep };
    }).sort((a, b) => b.porPessoa - a.porPessoa);
    const porFilial = agrupar(at, a => a.filial_id).map(o => {
      const hcF = quadro.filter(f => String(f.filial_id) === String(o.k)).length || o.pessoas.size;
      return { ...o, nome: Ref.filial(o.k)?.nome || '—', hc: hcF, porPessoa: o.dias / hcF };
    }).sort((a, b) => b.porPessoa - a.porPessoa);
    const porTipo = agrupar(at, a => a.tipo || 'Não informado').sort((a, b) => b.dias - a.dias);
    const porCap = agrupar(at, a => capituloCid(a.cid)).sort((a, b) => b.dias - a.dias);
    const porCid = agrupar(at.filter(a => a.cid), a => a.cid.toUpperCase()).sort((a, b) => b.n - a.n || b.dias - a.dias).slice(0, 8);
    const semana = Array.from({ length: 7 }, (_, i) => ({ i, n: 0 }));
    at.forEach(a => { semana[new Date(a.data_inicio + 'T12:00:00').getDay()].n++; });
    const faixas = [['1 dia', 0, 1], ['2–3 dias', 2, 3], ['4–7 dias', 4, 7], ['8–15 dias', 8, 15], ['16+ dias', 16, 1e9]]
      .map(([rot, a, b]) => ({ rot, n: at.filter(x => (Number(x.dias) || 0) >= a && (Number(x.dias) || 0) <= b).length + (a === 0 ? 0 : 0) }));
    faixas[0].n = at.filter(x => (Number(x.dias) || 0) <= 1).length;

    // Fator de Bradford por pessoa: S² × D
    const brad = agrupar(at, a => a.funcionario_id).map(o => ({ id: o.k, nome: o.ex.nome, foto: o.ex.foto, dep: o.ex.departamento_nome, filial: o.ex.filial_nome, s: o.n, d: o.dias, b: o.n * o.n * o.dias }))
      .sort((a, b) => b.b - a.b);
    const nivel = b => b >= 400 ? ['perigo', 'alerta', 'Crítico'] : b >= 125 ? ['serio', 'alerta', 'Alto'] : b >= 50 ? ['aviso', 'aviso', 'Atenção'] : ['', 'check', 'Normal'];

    // meses: o período, completado para trás até 6 meses para dar contexto
    const mFim = fim.slice(0, 7);
    const addMes = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
    let mIni = ini.slice(0, 7);
    if (addMes(mFim, -5) < mIni) mIni = addMes(mFim, -5);
    const meses = [];
    for (let ym = mIni; ym <= mFim; ym = addMes(ym, 1)) meses.push(ym);
    const porMes = meses.map(ym => {
      const ultimo = `${ym}-${String(new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate()).padStart(2, '0')}`;
      const l = this.noPeriodo(base, `${ym}-01`, ultimo);
      return { ym, n: l.length, dias: soma(l), dentro: ym >= ini.slice(0, 7) };
    });

    // insights
    const ins = [];
    if (diasAnt && Math.abs(dias / diasAnt - 1) >= 0.1) ins.push([dias > diasAnt ? 'subir' : 'check', `Dias perdidos ${dias > diasAnt ? 'subiram' : 'caíram'} <b>${fmt.num(Math.abs(dias / diasAnt - 1) * 100)}%</b> em relação ao período anterior (${diasAnt} → ${dias}).`]);
    const mediaPP = dias / hc;
    if (porDep[0] && porDep.length > 1 && porDep[0].porPessoa > mediaPP * 1.4) ins.push(['dep', `<b>${esc(porDep[0].nome)}</b> perde ${fmt.num(porDep[0].porPessoa, 1)} dias por pessoa — ${fmt.num(porDep[0].porPessoa / mediaPP, 1)}× a média (${fmt.num(mediaPP, 1)}).`]);
    if (at.length >= 10) {
      const segsex = (semana[1].n + semana[5].n) / at.length;
      if (segsex > 0.4) ins.push(['calendario', `<b>${fmt.num(segsex * 100)}%</b> dos atestados começam na segunda ou na sexta (numa escala 6x1 o esperado seria ~33%).`]);
      if (curtos / at.length > 0.45) ins.push(['relogio', `<b>${fmt.num(curtos / at.length * 100)}%</b> são de 1 dia. Ausências curtas e frequentes costumam apontar para engajamento, escala ou liderança.`]);
    }
    if (porCap[0] && porCap[0].k !== 'Sem CID' && dias) ins.push(['saude', `Principal causa: <b>${esc(porCap[0].k.toLowerCase())}</b>, com ${fmt.num(porCap[0].dias / dias * 100)}% dos dias perdidos.`]);
    const mental = at.filter(a => /^F/i.test(a.cid || ''));
    if (mental.length) ins.push(['alerta', `<b>${mental.length}</b> atestado(s) por transtornos mentais (CID F), somando ${soma(mental)} dias — avalie ações de saúde mental.`]);
    const criticos = brad.filter(x => x.b >= 400).length;
    if (criticos) ins.push(['pessoas', `<b>${criticos}</b> pessoa(s) com Fator de Bradford crítico — vale uma conversa individual (veja a lista abaixo).`]);
    if (acima15.length) ins.push(['escudo', `<b>${acima15.length}</b> atestado(s) acima de 15 dias — confira se o afastamento foi encaminhado ao INSS.`]);
    if (semDoc) ins.push(['doc', `<b>${semDoc}</b> atestado(s) sem o documento digitalizado anexado.`]);

    corpo.innerHTML = `
      ${ins.length ? `<div class="cartao insights"><div class="cartao-cab"><h3>${ic('estrela')} O que chama atenção</h3><span class="mudo pequeno">gerado a partir dos filtros</span></div>
        <ul>${ins.slice(0, 6).map(([i, t]) => `<li>${ic(i)}<span>${t}</span></li>`).join('')}</ul></div>` : ''}
      <div class="kpis k6">
        ${this.kpi('Atestados', fmt.num(at.length), delta(at.length, ant.length), 'saude')}
        ${this.kpi('Dias perdidos', fmt.num(dias), delta(dias, diasAnt), 'calendario')}
        ${this.kpi('Absenteísmo', `${fmt.num(taxa, 2)}%`, delta(taxa, taxaAnt), 'grafico', 'Dias perdidos ÷ (pessoas no quadro × dias do período)')}
        ${this.kpi('Pessoas com atestado', `${fmt.num(pessoas)}<small> de ${hc}</small>`, `<span class="mudo">${fmt.num(pessoas / hc * 100)}% do quadro</span>`, 'pessoas')}
        ${this.kpi('Média por atestado', `${fmt.num(at.length ? dias / at.length : 0, 1)}<small> dias</small>`, `<span class="mudo">${curtos} de 1 dia (${fmt.num(at.length ? curtos / at.length * 100 : 0)}%)</span>`, 'relogio')}
        ${this.kpi('Sem documento', fmt.num(semDoc), semDoc ? `<a href="#/atestados/lancamentos" class="pequeno">ver pendentes</a>` : '<span class="mudo">todos anexados</span>', 'doc')}
      </div>
      <div class="painel-grade">
        ${this.card('mensal', `Evolução mensal`, `${meses.length} meses${porMes.some(m => !m.dentro) ? ' · meses antes do período em tom claro' : ''}`, 'larga',
          `<div class="seg seg-p" id="seg-mensal"><button data-m="dias" class="${this.medidaMensal === 'dias' ? 'on' : ''}">Dias perdidos</button><button data-m="n" class="${this.medidaMensal === 'n' ? 'on' : ''}">Atestados</button></div>`)}
        ${this.card('duracao', 'Duração dos atestados', 'quantidade por faixa de dias')}
        ${this.card('semana', 'Dia da semana do início', 'quantidade de atestados')}
        ${this.card('dep', 'Dias perdidos por pessoa — departamento', 'dias perdidos ÷ pessoas no departamento')}
        ${App.filial ? this.card('tipo', 'Por tipo', 'dias perdidos') : this.card('filial', 'Dias perdidos por pessoa — filial', 'dias perdidos ÷ pessoas na filial')}
        ${this.card('cap', 'Causas (capítulo do CID)', 'dias perdidos')}
        ${this.card('cids', 'CIDs mais frequentes', 'atestados e dias')}
        ${App.filial ? '' : this.card('tipo', 'Por tipo', 'dias perdidos')}
        ${this.card('brad', 'Frequência de ausências por pessoa (Fator de Bradford)', 'S² × D — S = nº de atestados, D = dias no período. Muitas ausências curtas pesam mais que uma longa.', 'inteira')}
      </div>`;
    if (!at.length) {
      $$('.graf-corpo', corpo).forEach(el => { el.innerHTML = '<div class="vazio" style="padding:30px">Nenhum atestado no período.</div>'; });
    }
    const corpoDe = id => $(`[data-graf="${id}"] .graf-corpo`, corpo);
    const valM = m => this.medidaMensal === 'dias' ? m.dias : m.n;
    Graf.colunas(corpoDe('mensal'), porMes.map(m => ({
      rot: `${MESES[+m.ym.slice(5) - 1]}${m.ym.slice(5) === '01' || m === porMes[0] ? '/' + m.ym.slice(2, 4) : ''}`, valor: valM(m), apagado: !m.dentro,
      tip: [[`${MESES[+m.ym.slice(5) - 1]}/${m.ym.slice(0, 4)}`, ''], ['Dias perdidos', fmt.num(m.dias)], ['Atestados', fmt.num(m.n)], ['Absenteísmo', `${fmt.num(m.dias / (hc * 30.4) * 100, 2)}%`]],
    })), { tabela: [['Mês', 'Atestados', 'Dias perdidos'], ...porMes.map(m => [`${MESES[+m.ym.slice(5) - 1]}/${m.ym.slice(0, 4)}`, m.n, m.dias])] });
    $$('#seg-mensal button', corpo).forEach(b => b.onclick = () => { this.medidaMensal = b.dataset.m; this.desenharDashboard(); });
    if (!at.length) return;
    Graf.colunas(corpoDe('duracao'), faixas.map(f => ({ rot: f.rot, valor: f.n, tip: [[f.rot, ''], ['Atestados', f.n], ['Do total', `${fmt.num(f.n / at.length * 100)}%`]] })),
      { tabela: [['Faixa', 'Atestados'], ...faixas.map(f => [f.rot, f.n])] });
    const ordemSem = [1, 2, 3, 4, 5, 6, 0];
    Graf.colunas(corpoDe('semana'), ordemSem.map(i => ({ rot: SEMANA[i], valor: semana[i].n, tip: [[SEMANA[i], ''], ['Atestados', semana[i].n], ['Do total', `${fmt.num(semana[i].n / at.length * 100)}%`]] })),
      { tabela: [['Dia', 'Atestados'], ...ordemSem.map(i => [SEMANA[i], semana[i].n])] });
    const hPessoa = (lista, filtro) => Graf.barrasH(corpoDe(filtro), lista.map(o => ({
      rot: o.nome, cor: o.cor, valor: o.porPessoa, rotValor: fmt.num(o.porPessoa, 1),
      tip: [[o.nome, ''], ['Dias por pessoa', fmt.num(o.porPessoa, 1)], ['Dias perdidos', o.dias], ['Atestados', o.n], ['Pessoas com atestado', `${o.pessoas.size} de ${o.hc}`]],
      acao: filtro === 'dep' ? () => { this.filtro.dep = o.k; this.salvarFiltro(); App.hashAtual = ''; App.rotear(); } : () => App.mudarFilial(o.k),
    })), { media: mediaPP, rotMedia: `média ${fmt.num(mediaPP, 1)}`, tabela: [['Nome', 'Dias por pessoa', 'Dias', 'Atestados', 'Pessoas'], ...lista.map(o => [o.nome, fmt.num(o.porPessoa, 1), o.dias, o.n, o.hc])] });
    hPessoa(porDep, 'dep');
    if (!App.filial) hPessoa(porFilial, 'filial');
    Graf.barrasH(corpoDe('tipo'), porTipo.map(o => ({ rot: o.k, valor: o.dias, rotValor: `${o.dias} d`, tip: [[o.k, ''], ['Dias perdidos', o.dias], ['Atestados', o.n]],
      acao: () => { this.filtro.tipo = o.k === 'Não informado' ? null : o.k; this.salvarFiltro(); App.hashAtual = ''; App.rotear(); } })),
      { tabela: [['Tipo', 'Dias', 'Atestados'], ...porTipo.map(o => [o.k, o.dias, o.n])] });
    Graf.barrasH(corpoDe('cap'), porCap.slice(0, 9).map(o => ({ rot: o.k, valor: o.dias, rotValor: `${o.dias} d`, tip: [[o.k, ''], ['Dias perdidos', o.dias], ['Atestados', o.n], ['Do total de dias', `${fmt.num(o.dias / Math.max(1, dias) * 100)}%`]] })),
      { tabela: [['Capítulo', 'Dias', 'Atestados'], ...porCap.map(o => [o.k, o.dias, o.n])] });
    const maxCid = Math.max(1, ...porCid.map(o => o.n));
    corpoDe('cids').innerHTML = porCid.length ? `<table class="tabela compacta"><thead><tr><th>CID</th><th>Capítulo</th><th style="width:34%">Atestados</th><th>Dias</th></tr></thead><tbody>${porCid.map(o => `
      <tr style="cursor:default"><td><span class="chip">${esc(o.k)}</span></td><td class="pequeno">${esc(capituloCid(o.k))}</td>
      <td><div class="mini-barra"><i style="width:${o.n / maxCid * 100}%"></i><span>${o.n}</span></div></td><td class="num">${o.dias}</td></tr>`).join('')}</tbody></table>`
      : '<div class="vazio" style="padding:30px">Nenhum atestado com CID no período.</div>';
    corpoDe('brad').innerHTML = `<table class="tabela compacta"><thead><tr><th>Funcionário</th><th>Departamento</th><th class="num">Atestados (S)</th><th class="num">Dias (D)</th><th class="num">Bradford</th><th>Nível</th></tr></thead>
      <tbody>${brad.slice(0, 10).map(x => { const [c, i, r] = nivel(x.b); return `<tr data-f="${x.id}">
        <td><div class="pessoa">${avatar(x.nome, '', x.foto)}<div><b>${esc(x.nome)}</b><small>${esc(x.filial || '')}</small></div></div></td>
        <td>${esc(x.dep || '—')}</td><td class="num">${x.s}</td><td class="num">${x.d}</td><td class="num"><b>${fmt.num(x.b)}</b></td>
        <td><span class="chip ${c}">${ic(i)}${r}</span></td></tr>`; }).join('')}</tbody></table>
      <div class="rodape-tabela"><span>Faixas: Normal &lt; 50 · Atenção 50–124 · Alto 125–399 · Crítico ≥ 400. Use como ponto de partida para conversar, nunca como punição automática.</span></div>`;
    $$('[data-f]', corpoDe('brad')).forEach(tr => tr.onclick = () => { location.hash = `#/funcionarios/${tr.dataset.f}/atestados`; });
  },

  kpi(rot, val, sub, icone, dica) {
    return `<div class="cartao kpi" ${dica ? `title="${esc(dica)}"` : ''}><div class="rot">${ic(icone)}${rot}${dica ? ` <span class="mudo" style="margin-left:auto">${ic('info')}</span>` : ''}</div>
      <div class="val m">${val}</div><div class="sub">${sub}</div></div>`;
  },
  card(id, titulo, sub, cls = '', extra = '') {
    return `<div class="cartao graf-card ${cls}" data-graf="${id}">
      <div class="cartao-cab"><div style="flex:1;min-width:0"><h3>${titulo}</h3><small class="mudo">${sub}</small></div>${extra}
        ${['cids', 'brad'].includes(id) ? '' : `<button class="btn btn-fantasma btn-p btn-icone" data-tab title="Ver como tabela">${ic('lista')}</button>`}</div>
      <div class="cartao-corpo graf-corpo"></div></div>`;
  },
};

/* ======================================================================== gráficos (HTML/CSS, sem bibliotecas) */
const Graf = {
  tip: null,
  mostrarTip(el, linhas, e) {
    if (!this.tip) { this.tip = document.createElement('div'); this.tip.className = 'graf-tip'; document.body.append(this.tip); }
    const t = this.tip;
    t.textContent = '';
    linhas.forEach(([r, v], i) => {
      const l = document.createElement('div');
      if (i === 0) { l.className = 'tt'; l.textContent = r; }
      else { const b = document.createElement('b'); b.textContent = v; const s = document.createElement('span'); s.textContent = r; l.append(b, s); }
      t.append(l);
    });
    t.style.display = 'block';
    const r = el.getBoundingClientRect();
    const x = e?.clientX ?? (r.left + r.width / 2), y = e?.clientY ?? r.top;
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.min(innerWidth - w - 8, Math.max(8, x + 14)) + 'px';
    t.style.top = Math.max(8, y - h - 12) + 'px';
  },
  esconderTip() { if (this.tip) this.tip.style.display = 'none'; },
  ligarTip(el, linhas) {
    el.addEventListener('pointermove', e => this.mostrarTip(el, linhas, e));
    el.addEventListener('pointerleave', () => this.esconderTip());
    el.addEventListener('focus', () => this.mostrarTip(el, linhas));
    el.addEventListener('blur', () => this.esconderTip());
  },
  escalaMax(v) {
    if (v <= 0) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    const passo = (n <= 1.2 ? 0.25 : n <= 2.5 ? 0.5 : n <= 6 ? 1 : 2) * p;
    return Math.ceil(v / passo / 4) * passo * 4 || 4;
  },
  /* alterna gráfico ↔ tabela pelo botão do cabeçalho do card */
  ligarTabela(el, tabela, redesenhar) {
    const card = el.closest('.graf-card'), bt = card && $('[data-tab]', card);
    if (!bt || !tabela) return;
    bt.onclick = () => {
      card.classList.toggle('modo-tabela');
      if (card.classList.contains('modo-tabela')) {
        el.innerHTML = `<table class="tabela compacta"><thead><tr>${tabela[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${tabela.slice(1).map(l => `<tr style="cursor:default">${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        bt.innerHTML = ic('grafico'); bt.title = 'Ver como gráfico';
      } else { bt.innerHTML = ic('lista'); bt.title = 'Ver como tabela'; redesenhar(); }
    };
  },

  colunas(el, itens, { tabela } = {}) {
    if (!el) return;
    const desenhar = () => {
      const max = Math.max(0, ...itens.map(i => i.valor));
      const topo = this.escalaMax(max);
      const imax = itens.findIndex(i => i.valor === max && max > 0);
      el.innerHTML = `<div class="gc">
        <div class="gc-area">
          ${[1, .75, .5, .25, 0].map(f => `<div class="gc-grade" style="bottom:${f * 100}%"><span>${fmt.num(topo * f, topo * f % 1 ? 1 : 0)}</span></div>`).join('')}
          <div class="gc-cols">${itens.map((it, i) => `<div class="gc-col" tabindex="0" data-i="${i}" aria-label="${esc(it.rot)}: ${it.valor}">
            ${i === imax ? `<span class="gc-rot-val" style="bottom:${it.valor / topo * 100}%">${fmt.num(it.valor)}</span>` : ''}
            <div class="gc-bar ${it.apagado ? 'apagado' : ''}" style="height:${it.valor / topo * 100}%"></div></div>`).join('')}</div>
        </div>
        <div class="gc-x">${itens.map(it => `<span>${esc(it.rot)}</span>`).join('')}</div></div>`;
      $$('.gc-col', el).forEach(c => this.ligarTip(c, itens[c.dataset.i].tip || [[itens[c.dataset.i].rot, ''], ['Valor', itens[c.dataset.i].valor]]));
    };
    desenhar();
    this.ligarTabela(el, tabela, desenhar);
  },

  barrasH(el, itens, { media, rotMedia, tabela } = {}) {
    if (!el) return;
    const desenhar = () => {
      if (!itens.length) { el.innerHTML = '<div class="vazio" style="padding:30px">Sem dados.</div>'; return; }
      const max = Math.max(...itens.map(i => i.valor), media || 0) || 1;
      el.innerHTML = `<div class="gh">${itens.map((it, i) => `
        <div class="gh-linha ${it.acao ? 'clicavel' : ''}" tabindex="0" data-i="${i}">
          <span class="gh-rot">${it.cor ? `<span class="dot" style="background:${it.cor}"></span>` : ''}<span>${esc(it.rot)}</span></span>
          <span class="gh-trilho"><i style="width:${it.valor / max * 100}%"></i>${media ? `<em style="left:${media / max * 100}%"></em>` : ''}</span>
          <span class="gh-val">${esc(it.rotValor ?? fmt.num(it.valor))}</span></div>`).join('')}
        ${media ? `<div class="gh-legenda"><em></em>${esc(rotMedia || 'média')}</div>` : ''}</div>`;
      $$('.gh-linha', el).forEach(l => {
        const it = itens[l.dataset.i];
        this.ligarTip(l, it.tip || [[it.rot, ''], ['Valor', it.rotValor]]);
        if (it.acao) { l.onclick = () => { this.esconderTip(); it.acao(); }; l.onkeydown = e => { if (e.key === 'Enter') it.acao(); }; }
      });
    };
    desenhar();
    this.ligarTabela(el, tabela, desenhar);
  },
};
