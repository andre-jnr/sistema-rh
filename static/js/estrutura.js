/* Estrutura: departamentos e cargos (compartilhados entre filiais) e filiais. */

function siglaDe(nome) {
  const p = chaveNome(nome).split(' ').filter(Boolean);
  if (!p.length) return '';
  if (p.length === 1) return p[0].slice(0, 3).toUpperCase();
  return p.slice(0, 4).map(x => x[0]).join('').toUpperCase();
}
function pessoasEm(campo, id) {
  return Ref.funcs.filter(f => String(f[campo]) === String(id) && f.status !== 'desligado' && (!App.filial || String(f.filial_id) === String(App.filial))).length;
}
async function aposSalvarEstrutura(msg) {
  await Ref.carregar();
  toast(msg);
  App.vista?.recarregar?.();
}

const Estrutura = {
  /* ---------------------------------------------------------------- departamentos */
  async departamentos(v) {
    await Ref.carregar();
    let filtro = { busca: '', status: 'ativo' };
    const desenhar = () => {
      const t = norm(filtro.busca);
      const lista = Ref.deps.filter(d => (!filtro.status || d.status === filtro.status) && (!t || norm(`${d.nome} ${d.sigla || ''} ${d.descricao || ''}`).includes(t)));
      const nAtivos = Ref.deps.filter(d => d.status === 'ativo').length;
      $('#dep-sub', v).textContent = `Valem para todas as filiais · ${nAtivos} ativo(s)${App.filial ? ` · pessoas em ${Ref.filial(App.filial)?.nome}` : ''}`;
      $('#dep-seg', v).innerHTML = [['ativo', 'Ativos'], ['desativado', 'Desativados'], ['', 'Todos']].map(([s, r]) => `<button data-s="${s}" class="${filtro.status === s ? 'on' : ''}">${r}</button>`).join('');
      $$('#dep-seg button', v).forEach(b => b.onclick = () => { filtro.status = b.dataset.s; desenhar(); });
      $('#dep-grade', v).innerHTML = lista.length ? lista.map(d => {
        const n = pessoasEm('departamento_id', d.id);
        const nc = Ref.cargos.filter(c => c.departamento_id === d.id && c.status === 'ativo').length;
        let resp;
        if (d.responsavel_modo === 'por_filial') {
          if (App.filial) { const r = d.responsaveis.find(x => String(x.filial_id) === String(App.filial)); resp = r ? esc(Ref.func(r.funcionario_id)?.nome || '—') : '<span class="mudo">sem responsável nesta filial</span>'; }
          else resp = `Um por filial · ${d.responsaveis.length}/${Ref.filiais.filter(f => f.ativa).length}`;
        } else resp = d.responsavel_id ? esc(Ref.func(d.responsavel_id)?.nome || '—') : '<span class="mudo">sem responsável</span>';
        return `<div class="cartao dep-card ${d.status !== 'ativo' ? 'inativo' : ''}" data-id="${d.id}">
          <div class="faixa" style="background:${d.cor}"></div>
          <div class="corpo"><h3><span class="dot" style="background:${d.cor}"></span>${esc(d.nome)} ${d.sigla ? `<span class="sigla">${esc(d.sigla)}</span>` : ''}
            ${d.status !== 'ativo' ? '<span class="chip desativado" style="margin-left:auto">Desativado</span>' : ''}</h3>
            <p>${esc(d.descricao || 'Sem descrição')}</p></div>
          <div class="rodape"><span title="Ver funcionários" data-ver="${d.id}" style="cursor:pointer">${ic('pessoas')}${n}</span><span>${ic('cargo')}${nc} cargo(s)</span>
            <span style="margin-left:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ic('pessoa')}${resp}</span></div>
        </div>`;
      }).join('') : `<div class="cartao vazio" style="grid-column:1/-1">${ic('dep')}<h4>Nenhum departamento ${filtro.busca ? 'encontrado' : 'aqui'}</h4>
          <button class="btn btn-primario" data-novo data-perm="editar">${ic('mais')}Novo departamento</button></div>`;
      $$('.dep-card', v).forEach(c => c.onclick = e => {
        const ver = e.target.closest('[data-ver]');
        if (ver) Lista.abrirCom({ dep: Number(ver.dataset.ver) }); else this.abrirDep(Ref.dep(c.dataset.id));
      });
      $$('[data-novo]', v).forEach(b => b.onclick = () => this.abrirDep(null, filtro.busca));
    };
    App.vista = { nome: 'departamentos', recarregar: desenhar, aoMudarFilial: desenhar, novo: () => this.abrirDep() };
    v.innerHTML = `
      <div class="cabecalho"><div><h1>Departamentos</h1><p id="dep-sub"></p></div>
        <div class="acoes">
          <div class="busca-campo" style="min-width:240px">${ic('busca')}<input class="input" data-busca placeholder="Buscar departamento"></div>
          <div class="seg" id="dep-seg"></div>
          <button class="btn btn-primario" id="dep-novo" data-perm="editar">${ic('mais')}Novo <kbd>N</kbd></button>
        </div></div>
      <div class="cards-grade" id="dep-grade"></div>`;
    $('[data-busca]', v).oninput = e => { filtro.busca = e.target.value; desenhar(); };
    $('#dep-novo', v).onclick = () => this.abrirDep();
    desenhar();
  },

  abrirDep(d = null, nomeInicial = '') {
    let siglaEditada = !!d?.sigla;
    const respPorFilial = new Map((d?.responsaveis || []).map(r => [String(r.filial_id), r.funcionario_id]));
    const combosFilial = [];
    const form = montarForm([
      { n: 'nome', l: 'Nome do departamento', w: 8, req: true, padrao: nomeInicial,
        aoMudar: (val, fm) => {
          avisoParecidos(fm.ctl.aviso.el, val, Ref.deps, d?.id, 'um departamento');
          if (!siglaEditada) fm.ctl.sigla.set(siglaDe(val || ''));
        } },
      { n: 'sigla', l: 'Sigla', w: 4, ph: 'Ex.: FIN', attrs: { maxLength: 6, style: 'text-transform:uppercase' } },
      { n: 'aviso', t: 'html', w: 12 },
      { n: 'status', l: 'Status', t: 'seg', w: 6, padrao: 'ativo', opcoes: [{ valor: 'ativo', rotulo: 'Ativo' }, { valor: 'desativado', rotulo: 'Desativado' }],
        dicaFn: v => v.status === 'desativado' ? { txt: 'Não aparece para novos cadastros; quem já está nele continua.', tipo: 'aviso' } : '' },
      { n: 'cor', l: 'Cor', t: 'cor', w: 6 },
      { n: 'responsavel_modo', l: 'Responsável', t: 'seg', w: 12, padrao: 'unico',
        opcoes: [{ valor: 'unico', rotulo: 'Um para todas as filiais' }, { valor: 'por_filial', rotulo: 'Um para cada filial' }],
        aoMudar: (val, fm) => mostrarResp(fm, val) },
      { n: 'responsavel_id', l: 'Responsável (todas as filiais)', t: 'combo', w: 12, opcoes: () => Op.funcs({ incluir: d?.responsavel_id }), ph: 'Buscar funcionário…' },
      { n: 'resp_filiais', t: 'html', w: 12 },
      { n: 'descricao', l: 'Descrição', t: 'area', w: 12, ph: 'O que o departamento faz, principais atividades…' },
    ], d || { cor: CORES_DEP[Ref.deps.length % CORES_DEP.length] });
    const siglaInp = form.ctl.sigla.input;
    siglaInp.addEventListener('input', () => { siglaEditada = !!siglaInp.value; siglaInp.value = siglaInp.value.toUpperCase(); });
    // responsáveis por filial
    const boxResp = form.ctl.resp_filiais.el;
    boxResp.innerHTML = `<div class="fld w-12"><span class="rotulo">Responsável em cada filial</span><div id="resp-linhas"></div>
      <span class="dica">Quem não tiver responsável definido fica em branco. Pessoas da própria filial aparecem primeiro.</span></div>`;
    Ref.filiais.filter(f => f.ativa || respPorFilial.has(String(f.id))).forEach(fi => {
      const linha = document.createElement('div');
      linha.className = 'resp-linha';
      linha.innerHTML = `<span>${esc(fi.nome)}</span><div></div>`;
      const c = new Combo($('div', linha), { opcoes: Op.funcs({ filial: fi.id, incluir: respPorFilial.get(String(fi.id)) }), valor: respPorFilial.get(String(fi.id)) || null, placeholder: '— sem responsável —' });
      combosFilial.push({ filial_id: fi.id, c });
      $('#resp-linhas', boxResp).append(linha);
    });
    const mostrarResp = (fm, modo) => {
      fm.ctl.responsavel_id.el.style.display = modo === 'por_filial' ? 'none' : '';
      fm.ctl.resp_filiais.el.style.display = modo === 'por_filial' ? '' : 'none';
    };
    mostrarResp(form, form.ctl.responsavel_modo.get());
    if (d) avisoParecidos(form.ctl.aviso.el, d.nome, Ref.deps, d.id, 'um departamento');
    else if (nomeInicial) form.ctl.nome.c.aoMudar(nomeInicial, form);

    modal({
      titulo: d ? (Perm.editar ? 'Editar departamento' : d.nome) : 'Novo departamento', edita: 'editar',
      sub: 'Departamentos são compartilhados: aparecem para todas as filiais.', corpo: form.el, tam: 'm',
      esquerda: d ? [
        { texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
          if (!await confirmar(`Excluir o departamento <b>${esc(d.nome)}</b>?`, { ok: 'Excluir', perigo: true })) return false;
          await api.del(`/api/departamentos/${d.id}`);
          await aposSalvarEstrutura('Departamento excluído');
        } },
        { texto: 'Ver funcionários', icone: 'pessoas', acao: () => Lista.abrirCom({ dep: d.id }) },
      ] : [],
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: d ? 'Salvar' : 'Criar departamento', classe: 'btn-primario', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          const dados = form.get();
          dados.sigla = (dados.sigla || '').toUpperCase() || null;
          const iguais = nomesParecidos(dados.nome, Ref.deps, d?.id).filter(x => x.grau === 'igual');
          if (iguais.length && !await confirmar(`Já existe o departamento <b>${esc(iguais[0].nome)}</b>${iguais[0].status === 'desativado' ? ' (desativado)' : ''}. Criar outro com o mesmo nome?`,
            { titulo: 'Nome repetido', ok: d ? 'Salvar assim mesmo' : 'Criar assim mesmo', detalhe: iguais[0].status === 'desativado' ? 'Dica: você pode reativar o existente em vez de criar outro.' : '' })) return false;
          const siglaRep = dados.sigla && Ref.deps.find(x => x.id !== d?.id && (x.sigla || '').toUpperCase() === dados.sigla);
          if (siglaRep && !await confirmar(`A sigla <b>${esc(dados.sigla)}</b> já é usada por <b>${esc(siglaRep.nome)}</b>. Continuar?`, { ok: 'Continuar' })) return false;
          dados.responsaveis = combosFilial.map(x => ({ filial_id: x.filial_id, funcionario_id: x.c.value })).filter(x => x.funcionario_id);
          if (d) await api.put(`/api/departamentos/${d.id}`, dados); else await api.post('/api/departamentos', dados);
          await aposSalvarEstrutura(d ? 'Departamento atualizado' : `Departamento “${dados.nome}” criado — disponível em todas as filiais`);
        },
      }],
    });
  },

  /* ---------------------------------------------------------------- cargos */
  async cargos(v) {
    await Ref.carregar();
    const filtro = { busca: '', dep: null, status: 'ativo' };
    v.innerHTML = `
      <div class="cabecalho"><div><h1>Cargos</h1><p id="cargo-sub"></p></div>
        <div class="acoes"><button class="btn" id="cargo-csv">${ic('planilha')}Exportar</button><button class="btn btn-primario" id="cargo-novo" data-perm="editar">${ic('mais')}Novo cargo <kbd>N</kbd></button></div></div>
      <div class="cartao">
        <div class="filtros">
          <div class="busca-campo">${ic('busca')}<input class="input" data-busca placeholder="Nome, código ou CBO"><kbd>/</kbd></div>
          <div id="cargo-dep"></div><div class="seg" id="cargo-seg"></div>
        </div>
        <div class="tabela-wrap"><table class="tabela" id="cargo-tab"></table></div>
      </div>`;
    let lista = [];
    const desenhar = () => {
      const t = norm(filtro.busca);
      lista = Ref.cargos.filter(c => (!filtro.status || c.status === filtro.status) && (!filtro.dep || String(c.departamento_id) === String(filtro.dep))
        && (!t || norm(`${c.nome} ${c.codigo || ''} ${c.cbo || ''} ${c.nivel || ''}`).includes(t)));
      $('#cargo-sub', v).textContent = `Valem para todas as filiais · ${Ref.cargos.filter(c => c.status === 'ativo').length} ativo(s)`;
      $('#cargo-seg', v).innerHTML = [['ativo', 'Ativos'], ['desativado', 'Desativados'], ['', 'Todos']].map(([s, r]) => `<button data-s="${s}" class="${filtro.status === s ? 'on' : ''}">${r}</button>`).join('');
      $$('#cargo-seg button', v).forEach(b => b.onclick = () => { filtro.status = b.dataset.s; desenhar(); });
      const maxSal = Math.max(1, ...Ref.cargos.map(c => c.salario_max || c.salario_min || 0));
      $('#cargo-tab', v).innerHTML = lista.length ? `<thead><tr><th>Código</th><th>Cargo</th><th>CBO</th><th>Departamento</th>${Perm.salarios ? '<th>Faixa salarial</th>' : ''}<th>Carga</th><th>Pessoas</th><th>Status</th></tr></thead>
        <tbody>${lista.map((c, i) => {
          const n = pessoasEm('cargo_id', c.id);
          const ini = (c.salario_min || 0) / maxSal * 100, fim = (c.salario_max || c.salario_min || 0) / maxSal * 100;
          return `<tr data-i="${i}" class="${c.status !== 'ativo' ? 'apagado' : ''}">
            <td><span class="sigla">${esc(c.codigo || '—')}</span></td>
            <td><b>${esc(c.nome)}</b>${c.nivel ? `<br><small class="mudo">${esc(c.nivel)}</small>` : ''}</td>
            <td class="num">${esc(c.cbo || '—')}</td>
            <td>${c.departamento_nome ? `<span class="tag-dep"><span class="dot" style="background:${c.departamento_cor}"></span>${esc(c.departamento_nome)}</span>` : '<span class="mudo">—</span>'}</td>
            ${Perm.salarios ? `<td><div class="faixa-sal"><span class="num pequeno">${faixaTxt(c) || '—'}</span>${faixaTxt(c) ? `<div class="barra"><i style="margin-left:${ini}%;width:${Math.max(2, fim - ini)}%"></i></div>` : ''}</div></td>` : ''}
            <td class="nowrap">${c.carga_horaria ? fmt.num(c.carga_horaria) + 'h/sem' : '—'}</td>
            <td><a href="#" data-ver="${c.id}">${n}</a></td>
            <td>${chipStatus(c.status)}</td></tr>`;
        }).join('')}</tbody>`
        : `<tbody><tr><td><div class="vazio">${ic('cargo')}<h4>Nenhum cargo encontrado</h4><button class="btn btn-primario" data-novo data-perm="editar">${ic('mais')}Novo cargo</button></div></td></tr></tbody>`;
      $$('#cargo-tab tbody tr[data-i]', v).forEach(tr => tr.onclick = e => {
        const ver = e.target.closest('[data-ver]');
        if (ver) { e.preventDefault(); Lista.abrirCom({ cargo: Number(ver.dataset.ver) }); } else this.abrirCargo(lista[tr.dataset.i]);
      });
      $$('[data-novo]', v).forEach(b => b.onclick = () => this.abrirCargo(null, filtro.busca));
    };
    new Combo($('#cargo-dep', v), { placeholder: 'Todos os departamentos', opcoes: () => Op.deps(), aoMudar: x => { filtro.dep = x; desenhar(); } });
    $('[data-busca]', v).oninput = e => { filtro.busca = e.target.value; desenhar(); };
    $('#cargo-novo', v).onclick = () => this.abrirCargo();
    $('#cargo-csv', v).onclick = () => baixarCSV(`cargos-${Ref.hoje}.csv`, [
      { t: 'Código', v: c => c.codigo }, { t: 'Cargo', v: c => c.nome }, { t: 'CBO', v: c => c.cbo }, { t: 'Departamento', v: c => c.departamento_nome },
      { t: 'Nível', v: c => c.nivel }, ...(Perm.salarios ? [{ t: 'Salário mínimo', v: c => c.salario_min != null ? fmt.num(c.salario_min, 2) : '' },
      { t: 'Salário máximo', v: c => c.salario_max != null ? fmt.num(c.salario_max, 2) : '' }] : []), { t: 'Carga horária', v: c => c.carga_horaria },
      { t: 'Status', v: c => STATUS_ROT[c.status] }, { t: 'Requisitos', v: c => c.requisitos }, { t: 'Responsabilidades', v: c => c.responsabilidades },
    ], lista);
    App.vista = { nome: 'cargos', recarregar: desenhar, aoMudarFilial: desenhar, novo: () => this.abrirCargo() };
    desenhar();
  },

  abrirCargo(c = null, nomeInicial = '') {
    const ocupantes = c ? Ref.funcs.filter(f => f.cargo_id === c.id && f.status !== 'desligado') : [];
    const form = montarForm([
      { n: 'codigo', l: 'Código interno', w: 3, ph: 'Ex.: ADM-01', attrs: { style: 'text-transform:uppercase' } },
      { n: 'nome', l: 'Nome do cargo', w: 9, req: true, padrao: nomeInicial,
        aoMudar: (val, fm) => avisoParecidos(fm.ctl.aviso.el, val, Ref.cargos, c?.id, 'um cargo') },
      { n: 'aviso', t: 'html', w: 12 },
      { n: 'cbo', l: 'CBO', t: 'cbo', w: 3, ph: '0000-00', dica: '<a href="https://www.ocupacoes.com.br/tabela-completa-da-cbo" target="_blank" rel="noopener">Consultar CBO</a>' },
      { n: 'departamento_id', l: 'Departamento', t: 'combo', w: 5, opcoes: () => Op.deps({ incluir: c?.departamento_id }),
        aoMudar: (val, fm) => {
          if (fm.ctl.codigo.get() || !val) return;
          const dep = Ref.dep(val); if (!dep?.sigla) return;
          const n = Ref.cargos.filter(x => (x.codigo || '').toUpperCase().startsWith(dep.sigla.toUpperCase() + '-')).length + 1;
          fm.ctl.codigo.set(`${dep.sigla.toUpperCase()}-${String(n).padStart(2, '0')}`);
        } },
      { n: 'nivel', l: 'Nível', t: 'combo', w: 4, livre: true, opcoes: ['Estágio', 'Aprendiz', 'Operacional', 'Júnior', 'Pleno', 'Sênior', 'Especialista', 'Supervisão', 'Coordenação', 'Gerência', 'Diretoria'] },
      Perm.salarios && { n: 'salario_min', l: 'Salário mínimo (R$)', t: 'moeda', w: 4 },
      Perm.salarios && { n: 'salario_max', l: 'Salário máximo (R$)', t: 'moeda', w: 4,
        validar: (v, vals) => v && vals.salario_min && v < vals.salario_min ? 'Menor que o salário mínimo' : null,
        dicaFn: vals => {
          if (!ocupantes.length) return '';
          const fora = ocupantes.filter(f => f.salario != null && ((vals.salario_min && f.salario < vals.salario_min) || (vals.salario_max && f.salario > vals.salario_max)));
          return fora.length ? { txt: `${fora.length} de ${ocupantes.length} ocupante(s) ficam fora desta faixa`, tipo: 'aviso' } : `${ocupantes.length} ocupante(s) dentro da faixa`;
        } },
      { n: 'carga_horaria', l: 'Carga horária (h/semana)', t: 'numero', w: 4, padrao: 44 },
      { n: 'status', l: 'Status', t: 'seg', w: 12, padrao: 'ativo', opcoes: [{ valor: 'ativo', rotulo: 'Ativo' }, { valor: 'desativado', rotulo: 'Desativado' }],
        dicaFn: v => v.status === 'desativado' && ocupantes.length ? { txt: `${ocupantes.length} pessoa(s) continuam neste cargo; ele só deixa de aparecer para novos cadastros.`, tipo: 'aviso' } : '' },
      { n: 'descricao', l: 'Descrição', t: 'area', w: 12, linhas: 2, ph: 'Resumo da função' },
      { n: 'requisitos', l: 'Requisitos', t: 'area', w: 6, ph: 'Escolaridade, cursos, experiência…' },
      { n: 'responsabilidades', l: 'Responsabilidades', t: 'area', w: 6, ph: 'Principais atividades e entregas' },
    ].filter(Boolean), c || {});
    if (c) avisoParecidos(form.ctl.aviso.el, c.nome, Ref.cargos, c.id, 'um cargo');
    else if (nomeInicial) avisoParecidos(form.ctl.aviso.el, nomeInicial, Ref.cargos, null, 'um cargo');
    modal({
      titulo: c ? (Perm.editar ? 'Editar cargo' : c.nome) : 'Novo cargo', sub: 'Cargos são compartilhados: aparecem para todas as filiais.', corpo: form.el, tam: 'g', edita: 'editar',
      esquerda: c ? [
        { texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
          if (!await confirmar(`Excluir o cargo <b>${esc(c.nome)}</b>?`, { ok: 'Excluir', perigo: true })) return false;
          await api.del(`/api/cargos/${c.id}`);
          await aposSalvarEstrutura('Cargo excluído');
        } },
        { texto: `Ver ocupantes (${ocupantes.length})`, icone: 'pessoas', acao: () => Lista.abrirCom({ cargo: c.id }) },
      ] : [],
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: c ? 'Salvar' : 'Criar cargo', classe: 'btn-primario', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          d.codigo = d.codigo ? d.codigo.toUpperCase() : null;
          const iguais = nomesParecidos(d.nome, Ref.cargos, c?.id).filter(x => x.grau === 'igual');
          if (iguais.length && !await confirmar(`Já existe o cargo <b>${esc(iguais[0].nome)}</b>${iguais[0].codigo ? ` (${esc(iguais[0].codigo)})` : ''}. Criar outro com o mesmo nome?`,
            { titulo: 'Nome repetido', ok: 'Continuar', detalhe: 'Use nomes diferentes só se forem funções realmente distintas (ex.: níveis Júnior/Pleno).' })) return false;
          const codRep = d.codigo && Ref.cargos.find(x => x.id !== c?.id && (x.codigo || '').toUpperCase() === d.codigo);
          if (codRep) { toast(`O código ${d.codigo} já é usado por “${codRep.nome}”`, 'erro'); form.focar('codigo'); return false; }
          if (c) await api.put(`/api/cargos/${c.id}`, d); else await api.post('/api/cargos', d);
          await aposSalvarEstrutura(c ? 'Cargo atualizado' : `Cargo “${d.nome}” criado — disponível em todas as filiais`);
        },
      }],
    });
  },

  /* ---------------------------------------------------------------- filiais */
  async filiais(v) {
    await Ref.carregar();
    const desenhar = () => {
      v.innerHTML = `
        <div class="cabecalho"><div><h1>Filiais</h1><p>${Ref.filiais.filter(f => f.ativa).length} ativa(s) · clique para editar</p></div>
          <div class="acoes"><button class="btn btn-primario" id="fil-novo" data-perm="filiais">${ic('mais')}Nova filial <kbd>N</kbd></button></div></div>
        <div class="cards-grade">${Ref.filiais.map(f => {
          const fs = Ref.funcs.filter(x => x.filial_id === f.id);
          const at = fs.filter(x => x.status === 'ativo').length, af = fs.filter(x => x.status === 'afastado').length;
          return `<div class="cartao dep-card ${f.ativa ? '' : 'inativo'}" data-id="${f.id}">
            <div class="corpo"><h3>${ic('filial')}${esc(f.nome)} ${f.sigla ? `<span class="sigla">${esc(f.sigla)}</span>` : ''}
              ${f.ativa ? '' : '<span class="chip desativado" style="margin-left:auto">Inativa</span>'}</h3>
              <p>${[f.cidade && `${f.cidade}${f.uf ? '/' + f.uf : ''}`, f.cnpj && `CNPJ ${f.cnpj}`].filter(Boolean).map(esc).join(' · ') || 'Sem endereço cadastrado'}</p></div>
            <div class="rodape"><span>${ic('pessoa')}${at} ativo(s)</span><span>${ic('pausa')}${af} afastado(s)</span>
              <span style="margin-left:auto" data-filtrar="${f.id}">${String(App.filial) === String(f.id) ? '<span class="chip acento">filtrando</span>' : '<a href="#">Filtrar</a>'}</span></div>
          </div>`;
        }).join('')}</div>`;
      $('#fil-novo', v).onclick = () => this.abrirFilial();
      $$('.dep-card', v).forEach(c => c.onclick = e => {
        if (e.target.closest('[data-filtrar]')) { e.preventDefault(); App.mudarFilial(c.dataset.id); desenhar(); return; }
        this.abrirFilial(Ref.filial(c.dataset.id));
      });
      hidratarIcones(v);
    };
    App.vista = { nome: 'filiais', recarregar: desenhar, aoMudarFilial: desenhar, novo: () => this.abrirFilial() };
    desenhar();
  },

  abrirFilial(f = null) {
    const form = montarForm([
      { n: 'nome', l: 'Nome', w: 8, req: true, aoMudar: (val, fm) => avisoParecidos(fm.ctl.aviso.el, val, Ref.filiais, f?.id, 'uma filial') },
      { n: 'sigla', l: 'Sigla', w: 4, attrs: { maxLength: 6, style: 'text-transform:uppercase' } },
      { n: 'aviso', t: 'html', w: 12 },
      { n: 'cnpj', l: 'CNPJ', t: 'cnpj', w: 6 },
      { n: 'cidade', l: 'Cidade', w: 4 },
      { n: 'uf', l: 'UF', t: 'combo', w: 2, opcoes: UFS },
      { n: 'ativa', l: 'Situação', t: 'seg', w: 12, padrao: '1', opcoes: [{ valor: '1', rotulo: 'Ativa' }, { valor: '0', rotulo: 'Inativa' }] },
    ], f ? { ...f, ativa: String(f.ativa) } : { cidade: 'Manaus', uf: 'AM' });
    modal({
      titulo: f ? (Perm.filiais ? 'Editar filial' : f.nome) : 'Nova filial', corpo: form.el, edita: 'filiais',
      esquerda: f ? [{ texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
        if (!await confirmar(`Excluir a filial <b>${esc(f.nome)}</b>?`, { ok: 'Excluir', perigo: true })) return false;
        await api.del(`/api/filiais/${f.id}`);
        if (String(App.filial) === String(f.id)) App.mudarFilial('');
        await aposSalvarEstrutura('Filial excluída');
      } }] : [],
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: f ? 'Salvar' : 'Criar filial', classe: 'btn-primario', primario: true,
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          d.ativa = d.ativa !== '0';
          d.sigla = d.sigla ? d.sigla.toUpperCase() : null;
          if (f) await api.put(`/api/filiais/${f.id}`, d); else await api.post('/api/filiais', d);
          await aposSalvarEstrutura(f ? 'Filial atualizada' : 'Filial criada');
        },
      }],
    });
  },
};
