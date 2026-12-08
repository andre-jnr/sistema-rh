/* Painel: visão geral da filial selecionada (ou de todas). */
const Painel = {
  async render(v) {
    App.vista = { nome: 'painel', aoMudarFilial: () => this.carregar(v) };
    await this.carregar(v);
  },

  async carregar(v) {
    const filial = App.filial;
    const p = await api.get(`/api/painel${filial ? `?filial=${filial}` : ''}`);
    const nomeFilial = filial ? Ref.filial(filial)?.nome : 'Todas as filiais';
    const k = p.kpis;
    const maxDep = Math.max(1, ...p.por_dep.map(d => d.n));
    const maxFil = Math.max(1, ...p.por_filial.map(d => d.n));
    const mes = new Date().toLocaleDateString('pt-BR', { month: 'long' });

    const exp = p.experiencia.map(f => {
      const pe = periodosExperiencia(f.tipo_contrato, f.data_admissao);
      if (!pe) return null;
      const prox = pe.prorroga && fmt.dias(pe.fim1) >= 0 ? { data: pe.fim1, et: `1º período (${pe.p1} dias)` } : { data: pe.fim, et: `fim da experiência (${pe.tot} dias)` };
      return { ...f, ...prox, d: fmt.dias(prox.data) };
    }).filter(f => f && f.d >= -7 && f.d <= 20).sort((a, b) => a.d - b.d);

    const alertas = [
      ...exp.map(f => ({ ico: 'relogio', cor: 'aviso', id: f.id, t: f.nome, s: `Experiência: ${f.et} ${f.d < 0 ? 'venceu' : 'vence'} ${fmt.relativo(f.data)} (${fmt.data(f.data)})` })),
      ...p.afastados.filter(f => f.afast_retorno && fmt.dias(f.afast_retorno) <= 7).map(f => ({ ico: 'play', cor: 'info', id: f.id, t: f.nome, s: `Retorno previsto ${fmt.relativo(f.afast_retorno)} (${fmt.data(f.afast_retorno)})` })),
      ...p.epis.map(e => ({ ico: 'escudo', cor: fmt.dias(e.data_troca) < 0 ? 'perigo' : 'aviso', id: e.id, aba: 'epi', t: e.nome, s: `EPI “${e.item}”: troca ${fmt.dias(e.data_troca) < 0 ? 'vencida' : 'prevista'} ${fmt.relativo(e.data_troca)}` })),
      ...p.docs.map(d => ({ ico: 'doc', cor: fmt.dias(d.validade) < 0 ? 'perigo' : 'aviso', id: d.id, aba: 'documentos', t: d.nome, s: `Documento “${d.doc}” ${fmt.dias(d.validade) < 0 ? 'vencido' : 'vence'} ${fmt.relativo(d.validade)}` })),
    ];
    const iconeHist = { admissao: 'mais', transferencia: 'transferir', promocao: 'subir', reajuste: 'dinheiro', merito: 'estrela', afastamento: 'pausa', retorno: 'play', desligamento: 'sair', reativacao: 'play', alteracao: 'editar' };

    v.innerHTML = `
      <div class="cabecalho">
        <div><h1>Painel</h1><p>${esc(nomeFilial)} · ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
        <div class="acoes"><a class="btn" href="#/funcionarios">${ic('pessoas')}Ver funcionários</a></div>
      </div>
      <div class="kpis" ${k.folha == null ? 'style="grid-template-columns:repeat(4,1fr)"' : ''}>
        ${this.kpi('Ativos', k.ativos, 'pessoa', 'var(--verde)', 'ativos', 'em atividade')}
        ${this.kpi('Afastados', k.afastados, 'pausa', 'var(--ambar)', 'afastados', 'licenças e INSS')}
        ${this.kpi('Desligados no ano', k.desligados_ano, 'sair', 'var(--texto-3)', 'desligados', String(new Date().getFullYear()))}
        ${this.kpi('Admissões no mês', k.admissoes_mes, 'mais', 'var(--acento)', null, mes)}
        ${k.folha == null ? '' : `<div class="cartao kpi"><div class="rot">${ic('dinheiro')}Folha nominal</div><div class="val m">${fmt.moeda(k.folha)}</div><div class="sub">salários de ativos + afastados</div></div>`}
      </div>
      <div class="painel-grade">
        <div class="cartao larga">
          <div class="cartao-cab"><h3>Pessoas por departamento</h3><a class="pequeno" href="#/departamentos">Departamentos</a></div>
          <div class="cartao-corpo"><div class="barras">
            ${p.por_dep.length ? p.por_dep.map(d => `
              <div class="barra-linha" data-dep="${d.id}"><span class="nome"><span class="tag-dep"><span class="dot" style="background:${d.cor}"></span>${esc(d.nome)}</span></span>
              <div class="barra"><i style="width:${d.n / maxDep * 100}%;background:${d.cor}"></i></div><span class="n">${d.n}</span></div>`).join('')
              : '<div class="mudo">Nenhum funcionário com departamento.</div>'}
          </div></div>
        </div>
        <div class="cartao">
          <div class="cartao-cab"><h3>Pessoas por filial</h3></div>
          <div class="cartao-corpo"><div class="barras">
            ${p.por_filial.map(f => `
              <div class="barra-linha" data-filial="${f.id}" style="grid-template-columns:120px 1fr 30px"><span class="nome" ${String(f.id) === String(filial) ? 'style="color:var(--acento-texto);font-weight:600"' : ''}>${esc(f.nome)}</span>
              <div class="barra"><i style="width:${f.n / maxFil * 100}%"></i></div><span class="n">${f.n}</span></div>`).join('')}
          </div></div>
        </div>
        <div class="cartao">
          <div class="cartao-cab"><h3>Atenção</h3><span class="chip ${alertas.length ? 'aviso' : 'ativo'}">${alertas.length}</span></div>
          <div class="cartao-corpo" style="padding-top:6px;padding-bottom:6px">
            ${alertas.length ? alertas.slice(0, 8).map(a => `
              <a class="alerta-item" href="#/funcionarios/${a.id}${a.aba ? '/' + a.aba : ''}" style="color:inherit">
                <span class="ico chip ${a.cor}" style="height:28px;padding:0;justify-content:center">${ic(a.ico)}</span>
                <span><b style="font-weight:550">${esc(a.t)}</b><br><small class="mudo">${esc(a.s)}</small></span></a>`).join('')
              : `<div class="mudo" style="padding:14px 0">${ic('check')} Nada pendente: experiências, retornos, EPIs e documentos em dia.</div>`}
          </div>
        </div>
        <div class="cartao">
          <div class="cartao-cab"><h3>Aniversariantes de ${mes}</h3><span class="chip acento">${p.aniversariantes.length}</span></div>
          <div class="cartao-corpo" style="padding-top:4px;padding-bottom:4px"><div class="lista-mini">
            ${p.aniversariantes.length ? p.aniversariantes.map(f => {
              const hoje = f.data_nascimento.slice(5) === Ref.hoje.slice(5);
              return `<a href="#/funcionarios/${f.id}">${avatarDe(f.id, f.nome)}<span class="txt"><b>${esc(f.nome)}</b><small>${esc(f.filial_nome || '')}</small></span>
                <span class="chip ${hoje ? 'acento' : ''}">${hoje ? `${ic('bolo')} hoje` : fmt.dataCurta(f.data_nascimento)}</span></a>`;
            }).join('') : '<div class="mudo" style="padding:12px 0">Ninguém faz aniversário este mês.</div>'}
          </div></div>
        </div>
        <div class="cartao">
          <div class="cartao-cab"><h3>Afastados</h3><span class="chip afastado">${p.afastados.length}</span></div>
          <div class="cartao-corpo" style="padding-top:4px;padding-bottom:4px"><div class="lista-mini">
            ${p.afastados.length ? p.afastados.map(f => `<a href="#/funcionarios/${f.id}">${avatarDe(f.id, f.nome)}<span class="txt"><b>${esc(f.nome)}</b><small>${esc(f.afast_motivo || '')}</small></span>
              <small class="mudo nowrap">${f.afast_retorno ? 'volta ' + fmt.data(f.afast_retorno) : 'sem previsão'}</small></a>`).join('')
              : '<div class="mudo" style="padding:12px 0">Nenhum funcionário afastado.</div>'}
          </div></div>
        </div>
        <div class="cartao larga">
          <div class="cartao-cab"><h3>Últimas movimentações</h3></div>
          <div class="cartao-corpo" style="padding-top:4px;padding-bottom:4px"><div class="lista-mini">
            ${p.movimentos.length ? p.movimentos.map(h => `<a href="#/funcionarios/${h.funcionario_id}/linha-do-tempo">
              <span class="ico chip" style="width:28px;height:28px;padding:0;justify-content:center;border-radius:8px">${ic(iconeHist[h.tipo] || 'tempo')}</span>
              <span class="txt"><b>${esc(h.titulo)} · ${esc(h.nome)}</b><small>${esc((h.descricao || '').split('\n')[0])}</small></span>
              <small class="mudo nowrap">${fmt.data(h.data)}</small></a>`).join('') : '<div class="mudo" style="padding:12px 0">Sem movimentações.</div>'}
          </div></div>
        </div>
        <div class="cartao">
          <div class="cartao-cab"><h3>Atestados (30 dias)</h3><a class="pequeno" href="#/atestados">Dashboard</a><span class="chip info">${p.atestados.length}</span></div>
          <div class="cartao-corpo" style="padding-top:4px;padding-bottom:4px"><div class="lista-mini">
            ${p.atestados.length ? p.atestados.map(a => `<a href="#/funcionarios/${a.id}/atestados">${avatarDe(a.id, a.nome)}<span class="txt"><b>${esc(a.nome)}</b><small>${esc(a.tipo || '')} · ${a.dias || '?'} dia(s)</small></span>
              <small class="mudo">${fmt.data(a.data_inicio)}</small></a>`).join('') : '<div class="mudo" style="padding:12px 0">Nenhum atestado no período.</div>'}
          </div></div>
        </div>
      </div>`;
    $$('[data-dep]', v).forEach(el => el.onclick = () => Lista.abrirCom({ dep: Number(el.dataset.dep) }));
    $$('[data-filial]', v).forEach(el => el.onclick = () => { App.mudarFilial(el.dataset.filial); });
    $$('[data-status]', v).forEach(el => el.onclick = () => Lista.abrirCom({ status: el.dataset.status }));
  },

  kpi(rot, n, icone, cor, status, sub) {
    return `<div class="cartao kpi" ${status ? `data-status="${status === 'ativos' ? 'ativo' : status === 'afastados' ? 'afastado' : 'desligado'}" style="cursor:pointer"` : ''}>
      <div class="rot"><span style="color:${cor}">${ic(icone)}</span>${rot}</div><div class="val">${n}</div><div class="sub">${sub}</div></div>`;
  },
};
