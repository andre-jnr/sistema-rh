/* Ficha do funcionário: cabeçalho com ações, abas de cadastro (um único "Salvar") e abas de registros. */

const ABAS = [
  { id: 'pessoais', t: 'Pessoais', form: true },
  { id: 'trabalhistas', t: 'Trabalhistas', form: true },
  { id: 'endereco', t: 'Endereço', form: true },
  { id: 'contatos', t: 'Contatos', form: true },
  { id: 'bancarios', t: 'Bancários', form: true },
  { id: 'documentos', t: 'Documentos', cont: 'documentos' },
  { id: 'dependentes', t: 'Dependentes', cont: 'dependentes' },
  { id: 'advertencias', t: 'Advertências', cont: 'advertencias' },
  { id: 'atestados', t: 'Atestados', cont: 'atestados' },
  { id: 'epi', t: 'EPI', cont: 'epis' },
  { id: 'desenvolvimento', t: 'Desenvolvimento', cont: 'desenvolvimento' },
  { id: 'desligamento', t: 'Desligamento' },
  { id: 'linha-do-tempo', t: 'Linha do tempo' },
];
const ABAS_FORM = ABAS.filter(a => a.form).map(a => a.id);

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const BANCOS = ['001 - Banco do Brasil', '104 - Caixa Econômica Federal', '237 - Bradesco', '341 - Itaú Unibanco', '033 - Santander', '260 - Nubank',
  '077 - Banco Inter', '336 - C6 Bank', '290 - PagBank', '380 - PicPay', '323 - Mercado Pago', '748 - Sicredi', '756 - Sicoob', '041 - Banrisul',
  '070 - BRB', '037 - Banpará', '003 - Banco da Amazônia', '004 - Banco do Nordeste', '208 - BTG Pactual', '212 - Banco Original', '655 - Votorantim', '422 - Safra'];
const CONTRATOS = ['CLT — prazo indeterminado', 'Experiência (45+45 dias)', 'Experiência (30+60 dias)', 'Experiência (90 dias)', 'Prazo determinado',
  'Temporário', 'Intermitente', 'Estágio', 'Jovem aprendiz', 'Autônomo / PJ'];
const JORNADAS = ['44h semanais — 6x1', '44h semanais — 5x2', '40h semanais', '36h — 12x36', '30h semanais', '20h semanais (meio período)', 'Intermitente'];
const DOC_CATS = ['RG / CPF', 'CNH', 'CTPS', 'Comprovante de residência', 'Título de eleitor', 'Certidão de nascimento/casamento', 'Reservista',
  'Contrato de trabalho', 'ASO (exame ocupacional)', 'Atestado', 'Advertência', 'Ficha de EPI', 'Certificado', 'Foto 3x4', 'Outros'];

function nomeProprio(s) {
  if (!s || (s !== s.toUpperCase() && s !== s.toLowerCase())) return s;
  const min = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return s.toLowerCase().replace(/\S+/g, (w, i) => (i > 0 && min.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1));
}
function periodosExperiencia(tipo, adm) {
  if (!adm || !/^Experi/i.test(tipo || '')) return null;
  const m = (tipo || '').match(/(\d+)\+(\d+)/);
  const p1 = m ? Number(m[1]) : (/(\d+)/.exec(tipo)?.[1] ? Number(/(\d+)/.exec(tipo)[1]) : 90);
  const tot = m ? p1 + Number(m[2]) : p1;
  return { fim1: somaDias(adm, p1 - 1), fim: somaDias(adm, tot - 1), p1, tot, prorroga: !!m };
}
function avisoProporcional(adm, ate) {
  if (!adm) return 30;
  const anos = Math.floor((new Date((ate || Ref.hoje) + 'T12:00:00') - new Date(adm + 'T12:00:00')) / (365.25 * 864e5));
  return Math.min(90, 30 + 3 * Math.max(0, anos));
}

/* ======================================================================== */
const Ficha = {
  async render(v, id, aba) {
    this.v = v;
    this.id = id;
    this.fotoPendente = null; this.fotoPendenteUrl = null;
    this.f = id ? await api.get(`/api/funcionarios/${id}`) : { status: 'ativo', filial_id: App.filial ? Number(App.filial) : null, nacionalidade: 'Brasileira', data_admissao: Ref.hoje, tipo_contrato: 'Experiência (45+45 dias)', jornada: '44h semanais — 6x1' };
    if (id) lembrarRecente(id);
    this.aba = ABAS.some(a => a.id === aba) && (id || ABAS_FORM.includes(aba)) ? aba : 'pessoais';
    App.vista = {
      nome: 'ficha',
      sujo: () => this.sujo(),
      salvar: () => this.salvar(),
      aba: n => { const a = ABAS[n - 1]; if (a) this.trocarAba(a.id); },
      teclas: e => this.teclas(e),
      novo: () => this.novoNaAba(),
      mesmaFicha: h => !!this.id && new RegExp(`^#/funcionarios/${this.id}(/[\\w-]+)?$`).test(h),
      irPara: h => { const a = h.split('/')[3] || 'pessoais'; this.trocarAba(a, false); },
      acoes: () => this.acoesPaleta(),
    };
    v.innerHTML = `
      <a class="voltar" href="#/funcionarios">${ic('voltar')}Funcionários</a>
      <div class="cartao"><div class="ficha-cab" id="ficha-cab"></div><div class="abas" id="abas"></div></div>
      <div class="aba-corpo">
        <div class="cartao" id="card-form"><div class="cartao-corpo" id="secoes"></div></div>
        <div id="painel-aba"></div>
      </div>
      <div class="barra-salvar" id="barra-salvar">
        <span>${id ? 'Alterações não salvas' : 'Novo cadastro'}</span>
        <button class="btn btn-fantasma btn-p" id="btn-descartar">${id ? 'Descartar' : 'Cancelar'}</button>
        <button class="btn btn-primario btn-p" id="btn-salvar">${ic('check')}${id ? 'Salvar' : 'Cadastrar'} <kbd>Ctrl S</kbd></button>
      </div>`;
    $('#btn-salvar', v).onclick = () => this.salvar();
    $('#btn-descartar', v).onclick = () => this.descartar();
    this.montarForms();
    this.renderCab();
    this.trocarAba(this.aba, false);
    if (!id) { $('#barra-salvar', v).classList.add('on'); setTimeout(() => this.forms.pessoais.focar('nome'), 50); }
  },

  /* ---------------------------------------------------------------- cabeçalho e abas */
  renderCab() {
    const f = this.f, novo = !this.id;
    const nome = novo ? (this.forms?.pessoais.ctl.nome.get() || 'Novo funcionário') : f.nome;
    const cargo = Ref.cargo(f.cargo_id), dep = Ref.dep(f.departamento_id), filial = Ref.filial(f.filial_id);
    const cab = $('#ficha-cab', this.v);
    let acoes = '';
    if (!novo && Perm.editar) {
      if (f.status !== 'desligado') {
        acoes = `<button class="btn" data-a="transferir" title="Transferir de filial (T)">${ic('transferir')}Transferir</button>
          <button class="btn" data-a="movimentar" title="Promoção ou reajuste (P)">${ic('subir')}Promoção / reajuste</button>
          ${f.status === 'afastado' ? `<button class="btn" data-a="retornar" title="Registrar retorno (A)">${ic('play')}Retorno</button>`
            : `<button class="btn" data-a="afastar" title="Afastar (A)">${ic('pausa')}Afastar</button>`}`;
      } else acoes = `<button class="btn" data-a="reativar">${ic('play')}Readmitir / cancelar desligamento</button>`;
    }
    if (!novo) acoes += `<button class="btn btn-icone" data-a="menu" title="Mais ações">${ic('mais3')}</button>`;
    const idade = fmt.idade(f.data_nascimento);
    const fotoHtml = this.fotoPendenteUrl
      ? `<span class="avatar g com-foto"><img src="${this.fotoPendenteUrl}" alt=""></span>` : avatar(nome, 'g', f.foto);
    cab.innerHTML = `
      <button type="button" class="avatar-editar" id="foto-btn" title="${f.foto || this.fotoPendente ? 'Trocar foto' : 'Adicionar foto'} (ou arraste uma imagem aqui)">
        ${fotoHtml}<span class="avatar-cam">${ic('camera')}</span></button>
      <div class="info">
        <h1>${esc(nome)} ${novo ? '<span class="chip acento">novo cadastro</span>' : chipStatus(f.status)}</h1>
        <div class="meta">
          ${f.matricula ? `<span>#${esc(f.matricula)}</span>` : ''}
          <span>${ic('maleta')}${esc(cargo?.nome || 'Sem cargo')}</span>
          ${dep ? `<span><span class="dot" style="background:${dep.cor}"></span>${esc(dep.nome)}</span>` : ''}
          <span>${ic('filial')}${esc(filial?.nome || 'Sem filial')}</span>
          ${!novo && f.data_admissao ? `<span>${ic('calendario')}${f.status === 'desligado' ? `${fmt.data(f.data_admissao)} a ${fmt.data(f.deslig_data)}` : `${fmt.tempoCasa(f.data_admissao)} de casa`}</span>` : ''}
          ${idade !== null && !novo ? `<span>${ic('bolo')}${idade} anos</span>` : ''}
        </div>
        ${f.status === 'afastado' ? `<div class="meta" style="color:var(--ambar)"><span>${ic('pausa')}Afastado desde ${fmt.data(f.afast_inicio)} — ${esc(f.afast_motivo || '')}${f.afast_retorno ? ` · retorno previsto ${fmt.data(f.afast_retorno)} (${fmt.relativo(f.afast_retorno)})` : ''}</span></div>` : ''}
      </div>
      <div class="acoes">${acoes}</div>`;
    $$('[data-a]', cab).forEach(b => b.onclick = () => this.acao(b.dataset.a, b));
    const fb = $('#foto-btn', cab);
    if (!Perm.editar) { fb.title = ''; fb.tabIndex = -1; this.renderAbas(); return; }
    fb.onclick = () => Foto.editar({
      ancora: fb, temFoto: !!(f.foto || this.fotoPendente),
      aoEscolher: blob => this.definirFoto(blob),
      aoRemover: () => this.removerFoto(),
    });
    fb.addEventListener('dragover', e => { e.preventDefault(); fb.classList.add('sobre'); });
    fb.addEventListener('dragleave', () => fb.classList.remove('sobre'));
    fb.addEventListener('drop', e => {
      e.preventDefault(); fb.classList.remove('sobre');
      const arq = e.dataTransfer.files[0];
      if (arq) Foto.recortar(arq).then(b => b && this.definirFoto(b));
    });
    this.renderAbas();
  },

  async definirFoto(blob) {
    if (!this.id) {
      if (this.fotoPendenteUrl) URL.revokeObjectURL(this.fotoPendenteUrl);
      this.fotoPendente = blob;
      this.fotoPendenteUrl = URL.createObjectURL(blob);
      this.renderCab();
      toast('Foto pronta — será salva junto com o cadastro');
      return;
    }
    try {
      const r = await Foto.enviar(this.id, blob);
      this.f.foto = r.foto;
      await Ref.carregar();
      this.renderCab();
      toast('Foto atualizada');
    } catch (e) { falha(e); }
  },

  async removerFoto() {
    if (!this.id) { this.fotoPendente = null; this.fotoPendenteUrl = null; this.renderCab(); return; }
    if (!await confirmar('Remover a foto de perfil?', { ok: 'Remover', perigo: true })) return;
    await api.del(`/api/funcionarios/${this.id}/foto`).catch(falha);
    this.f.foto = null;
    await Ref.carregar();
    this.renderCab();
    toast('Foto removida');
  },

  async posSub(msg) {
    this.f.contagem = (await api.get(`/api/funcionarios/${this.id}`)).contagem;
    this.renderAbas();
    this.renderPainel($('#painel-aba', this.v));
    if (msg) toast(msg);
  },

  renderAbas() {
    const c = this.f.contagem || {};
    $('#abas', this.v).innerHTML = ABAS.map((a, i) => {
      const n = a.cont ? c[a.cont] : null;
      const desab = !this.id && !a.form;
      return `<button class="aba ${a.id === this.aba ? 'on' : ''}" data-aba="${a.id}" ${desab ? 'disabled title="Salve o cadastro primeiro"' : `title="Alt+${i < 9 ? i + 1 : i === 9 ? 0 : '…'}"`}>
        ${a.t}${n ? `<span class="n">${n}</span>` : ''}${a.id === 'desligamento' && this.f.status === 'desligado' ? '<span class="erro-ponto"></span>' : ''}</button>`;
    }).join('');
    $$('.aba', this.v).forEach(b => b.onclick = () => this.trocarAba(b.dataset.aba));
  },

  trocarAba(id, mudarHash = true) {
    const a = ABAS.find(x => x.id === id);
    if (!a || (!this.id && !a.form)) return;
    this.aba = id;
    $$('.aba', this.v).forEach(b => b.classList.toggle('on', b.dataset.aba === id));
    $(`.aba[data-aba="${id}"]`, this.v)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const ehForm = !!a.form;
    $('#card-form', this.v).style.display = ehForm ? '' : 'none';
    const painel = $('#painel-aba', this.v);
    painel.style.display = ehForm ? 'none' : '';
    if (ehForm) ABAS_FORM.forEach(s => { this.forms[s].el.style.display = s === id ? '' : 'none'; });
    else this.renderPainel(painel);
    if (mudarHash && this.id) {
      const h = `#/funcionarios/${this.id}/${id}`;
      history.replaceState(null, '', h);
      App.hashAtual = h;
    }
  },

  async renderPainel(painel) {
    painel.innerHTML = `<div class="cartao"><div class="cartao-corpo"><div class="esqueleto" style="height:16px;width:40%"></div><div class="esqueleto" style="height:60px;margin-top:14px"></div></div></div>`;
    const aba = this.aba;
    try {
      if (aba === 'documentos') await Docs.painel(painel, this);
      else if (aba === 'desligamento') this.painelDesligamento(painel);
      else if (aba === 'linha-do-tempo') await this.painelLinhaTempo(painel);
      else await this.painelSub(painel, SUBCFG[aba]);
    } catch (e) { painel.innerHTML = `<div class="cartao"><div class="vazio">${ic('alerta')}<h4>Erro ao carregar</h4><p>${esc(e.message)}</p></div></div>`; }
  },

  async recarregar(manterForm = true) {
    const novo = await api.get(`/api/funcionarios/${this.id}`);
    const chaves = ['matricula', 'filial_id', 'cargo_id', 'salario', 'status', 'departamento_id', 'gestor_id', 'data_admissao'];
    const sujo = this.sujo();
    this.f = novo;
    if (manterForm && sujo) {
      // preserva o que o usuário digitou e atualiza só os campos que a ação mudou
      const vals = {};
      chaves.forEach(k => { vals[k] = novo[k] ?? null; });
      this.forms.trabalhistas.set(vals);
      const atuais = this.valores();
      chaves.forEach(k => { if (k in atuais) this.snapshot[k] = atuais[k]; });
    } else {
      this.montarForms();
      if (ABAS_FORM.includes(this.aba)) this.trocarAba(this.aba, false);
    }
    this.renderCab();
    if (!ABAS_FORM.includes(this.aba)) this.renderPainel($('#painel-aba', this.v));
    this.atualizarBarra();
  },

  /* ---------------------------------------------------------------- formulários (5 abas, um salvar) */
  montarForms() {
    const f = this.f, editar = !!this.id;
    const trab = () => this.forms.trabalhistas;
    const vals = () => this.valores();
    const def = {
      pessoais: [
        { t: 'titulo', l: 'Identificação' },
        { n: 'nome', l: 'Nome completo', w: 8, req: true, ph: 'Como está no documento', aoSair: (v, fm) => { if (v) fm.ctl.nome.set(nomeProprio(v)); this.renderCab(); } },
        { n: 'cpf', l: 'CPF', t: 'cpf', w: 4, req: true, ph: '000.000.000-00',
          dicaFn: v => {
            if (!v.cpf) return '';
            if (digitos(v.cpf).length === 11 && !cpfValido(v.cpf)) return { txt: 'CPF inválido', tipo: 'erro' };
            const outro = Ref.funcs.find(x => x.id !== this.id && digitos(x.cpf) === digitos(v.cpf) && digitos(v.cpf).length === 11);
            return outro ? { html: `Já cadastrado: <a href="#/funcionarios/${outro.id}">${esc(outro.nome)}</a> (${STATUS_ROT[outro.status].toLowerCase()})`, tipo: 'erro' } : '';
          } },
        { n: 'rg', l: 'RG', w: 4 },
        { n: 'rg_orgao', l: 'Órgão emissor / UF', w: 2, ph: 'SSP/AM' },
        { n: 'data_nascimento', l: 'Data de nascimento', t: 'data', w: 3,
          dicaFn: v => { const i = fmt.idade(v.data_nascimento); if (i === null) return ''; return i < 14 ? { txt: `${i} anos — idade abaixo do permitido`, tipo: 'erro' } : i < 18 ? { txt: `${i} anos — menor de idade`, tipo: 'aviso' } : `${i} anos`; } },
        { n: 'genero', l: 'Gênero', t: 'combo', w: 3, opcoes: ['Feminino', 'Masculino', 'Não binário', 'Prefiro não informar'] },
        { n: 'estado_civil', l: 'Estado civil', t: 'combo', w: 4, opcoes: ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Separado(a)', 'Viúvo(a)'] },
        { n: 'nacionalidade', l: 'Nacionalidade', t: 'combo', w: 4, livre: true, opcoes: ['Brasileira', 'Venezuelana', 'Haitiana', 'Colombiana', 'Peruana', 'Boliviana', 'Cubana', 'Argentina', 'Paraguaia'] },
        { n: 'naturalidade', l: 'Naturalidade', w: 4, ph: 'Cidade / UF' },
        { t: 'titulo', l: 'Documentos trabalhistas' },
        { n: 'pis', l: 'PIS / NIS', t: 'pis', w: 4 },
        { n: 'ctps', l: 'CTPS (número / série)', w: 4, ph: 'Digital: use o CPF' },
        { n: 'observacoes', l: 'Observações gerais', t: 'area', w: 12 },
      ],
      trabalhistas: [
        { n: 'matricula', l: 'Matrícula', t: 'fixo', w: 3, exibir: v => v ? `<b>${esc(v)}</b>` : '<span class="mudo">Gerada ao salvar</span>' },
        editar
          ? { n: 'filial_id', l: 'Filial atual', t: 'fixo', w: 5, exibir: v => esc(Ref.filial(v)?.nome || '—'), acao: f.status !== 'desligado' && { texto: 'Transferir', icone: 'transferir', fn: () => this.acao('transferir') } }
          : { n: 'filial_id', l: 'Filial', t: 'combo', w: 5, req: true, opcoes: () => Op.filiais() },
        { n: 'status', l: 'Situação', t: 'fixo', w: 4, exibir: v => chipStatus(v || 'ativo'),
          acao: editar && f.status !== 'desligado' && (f.status === 'afastado' ? { texto: 'Retorno', icone: 'play', fn: () => this.acao('retornar') } : { texto: 'Afastar', icone: 'pausa', fn: () => this.acao('afastar') }) },
        editar
          ? { n: 'cargo_id', l: 'Cargo', t: 'fixo', w: 6, exibir: v => esc(Ref.cargo(v)?.nome || '—'), acao: f.status !== 'desligado' && { texto: 'Registrar promoção', icone: 'subir', fn: () => this.acao('movimentar') } }
          : { n: 'cargo_id', l: 'Cargo', t: 'combo', w: 6, req: true, opcoes: () => Op.cargos(),
            aoMudar: (v, fm) => {
              const c = Ref.cargo(v); if (!c) return;
              if (c.departamento_id && !fm.ctl.departamento_id.get()) { fm.ctl.departamento_id.set(c.departamento_id); this.sugerirGestor(); }
              if (fm.ctl.salario && c.salario_min && !fm.ctl.salario.get()) fm.ctl.salario.set(c.salario_min);
              if (c.carga_horaria && !fm.ctl.jornada.get()) fm.ctl.jornada.set(`${fmt.num(c.carga_horaria)}h semanais`);
            } },
        !Perm.salarios ? null : editar
          ? { n: 'salario', l: 'Salário', t: 'fixo', w: 6, exibir: v => `<b class="num">${fmt.moeda(v)}</b>`, acao: f.status !== 'desligado' && { texto: 'Reajustar', icone: 'dinheiro', fn: () => this.acao('movimentar') },
            dicaFn: v => { const c = Ref.cargo(v.cargo_id); return c && faixaTxt(c) ? `Faixa do cargo: ${faixaTxt(c)}` : ''; } }
          : { n: 'salario', l: 'Salário (R$)', t: 'moeda', w: 6,
            dicaFn: v => {
              const c = Ref.cargo(v.cargo_id); if (!c || !faixaTxt(c)) return '';
              const s = v.salario || 0;
              return (c.salario_min && s < c.salario_min) || (c.salario_max && s > c.salario_max) ? { txt: `Fora da faixa do cargo (${faixaTxt(c)})`, tipo: 'aviso' } : `Faixa do cargo: ${faixaTxt(c)}`;
            } },
        { n: 'departamento_id', l: 'Departamento', t: 'combo', w: 6, opcoes: () => Op.deps({ incluir: f.departamento_id }), aoMudar: () => this.sugerirGestor() },
        { n: 'gestor_id', l: 'Gestor imediato', t: 'combo', w: 6, opcoes: () => Op.funcs({ filial: trab()?.ctl.filial_id.get() || f.filial_id, exceto: this.id, incluir: f.gestor_id }),
          dica: 'Pessoas da mesma filial aparecem primeiro' },
        { n: 'data_admissao', l: 'Data de admissão', t: 'data', w: 3, req: true,
          dicaFn: v => v.data_admissao ? (fmt.dias(v.data_admissao) > 0 ? { txt: `Começa ${fmt.relativo(v.data_admissao)}`, tipo: 'aviso' } : `${fmt.tempoCasa(v.data_admissao, f.status === 'desligado' ? f.deslig_data : null)} de casa`) : '' },
        { n: 'tipo_contrato', l: 'Tipo de contrato', t: 'combo', w: 3, livre: true, opcoes: CONTRATOS,
          dicaFn: v => {
            const p = periodosExperiencia(v.tipo_contrato, v.data_admissao); if (!p) return '';
            const ref = fmt.dias(p.fim1) >= 0 && p.prorroga ? `1º período até ${fmt.data(p.fim1)} · ` : '';
            const tipo = fmt.dias(p.fim) >= 0 && fmt.dias(p.fim) <= 15 ? 'aviso' : '';
            return { txt: `${ref}termina em ${fmt.data(p.fim)}${fmt.dias(p.fim) < 0 ? ' (vencido — atualize o contrato)' : ''}`, tipo: fmt.dias(p.fim) < 0 ? 'aviso' : tipo };
          } },
        { n: 'jornada', l: 'Jornada', t: 'combo', w: 6, livre: true, opcoes: JORNADAS },
      ],
      endereco: [
        { n: 'cep', l: 'CEP', t: 'cep', w: 3, ph: '00000-000', aoMudar: (v, fm) => { if (digitos(v).length === 8) this.buscarCep(v, fm); },
          dica: '<a href="https://buscacepinter.correios.com.br/" target="_blank" rel="noopener">Não sabe o CEP?</a> Preenche o resto sozinho' },
        { n: 'logradouro', l: 'Rua / logradouro', w: 7 },
        { n: 'numero', l: 'Número', w: 2 },
        { n: 'complemento', l: 'Complemento', w: 3, ph: 'Casa, apto, bloco…' },
        { n: 'bairro', l: 'Bairro', w: 4 },
        { n: 'cidade', l: 'Cidade', w: 3 },
        { n: 'uf', l: 'Estado', t: 'combo', w: 2, opcoes: UFS, larguraMin: 120 },
      ],
      contatos: [
        { n: 'email', l: 'E-mail', t: 'email', w: 6, ph: 'nome@exemplo.com', acao: { icone: 'email', titulo: 'Escrever e-mail', fn: fm => { const e = fm.ctl.email.get(); if (e) location.href = `mailto:${e}`; } } },
        { n: 'celular', l: 'Celular / WhatsApp', t: 'tel', w: 3, ph: '(92) 90000-0000', acao: { icone: 'whats', titulo: 'Abrir no WhatsApp', fn: fm => { const d = digitos(fm.ctl.celular.get()); if (d.length >= 10) window.open(`https://wa.me/55${d}`, '_blank'); } } },
        { n: 'telefone', l: 'Telefone fixo', t: 'tel', w: 3, ph: '(92) 0000-0000' },
        { t: 'titulo', l: 'Contato de emergência' },
        { n: 'emergencia_nome', l: 'Nome e parentesco', w: 6, ph: 'Ex.: Maria (mãe)' },
        { n: 'emergencia_telefone', l: 'Telefone', t: 'tel', w: 3 },
      ],
      bancarios: [
        { n: 'banco', l: 'Banco', t: 'combo', w: 6, livre: true, opcoes: BANCOS, ph: 'Digite o nome ou o código' },
        { n: 'tipo_conta', l: 'Tipo de conta', t: 'combo', w: 3, opcoes: ['Corrente', 'Poupança', 'Salário'] },
        { n: 'agencia', l: 'Agência', w: 3, ph: '0000' },
        { n: 'conta', l: 'Conta com dígito', w: 4, ph: '00000-0' },
        { t: 'titulo', l: 'Pix' },
        { n: 'pix_tipo', l: 'Tipo de chave', t: 'combo', w: 3, opcoes: ['CPF', 'Celular', 'E-mail', 'Aleatória'],
          aoMudar: (v, fm) => {
            const all = vals();
            const sug = { CPF: all.cpf, Celular: all.celular, 'E-mail': all.email }[v];
            const atual = fm.ctl.pix_chave.get();
            if (sug && (!atual || [all.cpf, all.celular, all.email].includes(atual))) fm.ctl.pix_chave.set(sug);
          } },
        { n: 'pix_chave', l: 'Chave Pix', w: 6,
          acao: { icone: 'copiar', titulo: 'Copiar chave', fn: fm => { const c = fm.ctl.pix_chave.get(); if (c) { navigator.clipboard?.writeText(c); toast('Chave Pix copiada'); } } } },
      ],
    };
    this.forms = {};
    const secoes = $('#secoes', this.v);
    secoes.innerHTML = '';
    for (const s of ABAS_FORM) {
      this.forms[s] = montarForm(def[s].filter(Boolean), f, { aoMudar: () => this.atualizarBarra() });
      secoes.append(this.forms[s].el);
    }
    if (!Perm.editar) travarEdicao(secoes);
    this.snapshot = this.valores();
  },

  valores() {
    const o = {};
    for (const s of ABAS_FORM) Object.assign(o, this.forms[s].get());
    return o;
  },
  sujo() {
    if (!this.forms) return false;
    if (!this.id) { const v = this.valores(); return !!(v.nome || v.cpf); }
    const v = this.valores();
    return Object.keys(v).some(k => String(v[k] ?? '') !== String(this.snapshot[k] ?? ''));
  },
  atualizarBarra() {
    const barra = $('#barra-salvar', this.v);
    if (barra) barra.classList.toggle('on', !this.id || this.sujo());
  },

  sugerirGestor() {
    const t = this.forms.trabalhistas;
    if (t.ctl.gestor_id.get()) return;
    const r = responsavelDe(t.ctl.departamento_id.get(), t.ctl.filial_id.get() || this.f.filial_id);
    if (r && r !== this.id) { t.ctl.gestor_id.set(r); toast(`Gestor sugerido: ${Ref.func(r)?.nome}`, 'ok', { ms: 2200 }); }
  },

  async buscarCep(cep, fm) {
    const d = digitos(cep);
    if (this._cep === d) return;
    this._cep = d;
    const fld = fm.ctl.cep.el;
    fld.insertAdjacentHTML('beforeend', '<span class="campo-carregando"></span>');
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const j = await r.json();
      if (j.erro) { toast('CEP não encontrado — preencha o endereço manualmente', 'erro'); return; }
      fm.set({ logradouro: j.logradouro || fm.ctl.logradouro.get(), bairro: j.bairro || fm.ctl.bairro.get(), cidade: j.localidade, uf: j.uf });
      this.atualizarBarra();
      fm.focar(j.logradouro ? 'numero' : 'logradouro');
    } catch { toast('Não foi possível consultar o CEP agora (sem internet?)', 'erro'); }
    finally { $('.campo-carregando', fld)?.remove(); }
  },

  async salvar() {
    if (!ABAS_FORM.includes(this.aba) && !this.sujo() && this.id) { toast('Nada para salvar'); return; }
    for (const s of ABAS_FORM) {
      const erros = this.forms[s].validar();
      if (erros.length) { this.trocarAba(s); setTimeout(() => this.forms[s].focar(erros[0].n), 30); toast(`${ABAS.find(a => a.id === s).t}: ${erros[0].cx.c.l} — ${erros[0].msg}`, 'erro'); return; }
    }
    const d = this.valores();
    const btn = $('#btn-salvar', this.v);
    btn.disabled = true;
    try {
      if (this.id) {
        await api.put(`/api/funcionarios/${this.id}`, d);
        this.snapshot = this.valores();
        await Ref.carregar();
        this.f = { ...this.f, ...d };
        this.renderCab();
        this.atualizarBarra();
        toast('Alterações salvas');
      } else {
        const r = await api.post('/api/funcionarios', d);
        if (this.fotoPendente) await Foto.enviar(r.id, this.fotoPendente).catch(() => toast('Cadastro salvo, mas a foto não foi enviada', 'erro'));
        this.snapshot = this.valores();
        this.forms = null;
        await Ref.carregar();
        toast(`${d.nome.split(' ')[0]} cadastrado(a) · matrícula ${r.matricula}`, 'ok', { acao: 'Cadastrar outro', aoAcao: () => { location.hash = '#/funcionarios/novo'; } });
        App.hashAtual = '';
        location.hash = `#/funcionarios/${r.id}/documentos`;
      }
    } catch (e) { falha(e); }
    finally { btn.disabled = false; }
  },

  async descartar() {
    if (!this.id) { if (!this.sujo() || await confirmar('Descartar este novo cadastro?', { ok: 'Descartar', perigo: true })) { this.forms = null; location.hash = '#/funcionarios'; } return; }
    for (const s of ABAS_FORM) this.forms[s].set(this.snapshot);
    this.atualizarBarra();
    toast('Alterações descartadas');
  },

  /* ---------------------------------------------------------------- ações */
  async acao(a, ancora) {
    const f = { ...this.f, id: this.id, nome: this.f.nome };
    const cb = () => this.recarregar();
    if (['transferir', 'movimentar', 'afastar', 'retornar'].includes(a) && this.sujo()) {
      if (!await confirmar('Você tem alterações não salvas. Salvar antes de continuar?', { ok: 'Salvar e continuar' })) return;
      await this.salvar();
      if (this.sujo()) return;
    }
    if (a === 'transferir') Acoes.transferir(f, cb);
    else if (a === 'movimentar') Acoes.movimentar(f, cb);
    else if (a === 'afastar') Acoes.afastar(f, cb);
    else if (a === 'retornar') Acoes.retornar(f, cb);
    else if (a === 'reativar') this.reativar();
    else if (a === 'menu') menuPop(ancora, [
      { texto: 'Linha do tempo', icone: 'tempo', acao: () => this.trocarAba('linha-do-tempo') },
      Perm.editar && { texto: 'Anexar documento', icone: 'upload', acao: () => { this.trocarAba('documentos'); setTimeout(() => $('#doc-input')?.click(), 200); } },
      { texto: 'Copiar resumo do cadastro', icone: 'copiar', acao: () => this.copiarResumo() },
      Perm.editar && '-',
      Perm.editar && this.f.status !== 'desligado' && { texto: 'Desligar…', icone: 'sair', perigo: true, acao: () => this.trocarAba('desligamento') },
      Perm.editar && { texto: 'Excluir cadastro', icone: 'lixo', perigo: true, acao: () => this.excluir() },
    ]);
  },

  copiarResumo() {
    const f = this.f;
    const txt = [`${f.nome} — matrícula ${f.matricula}`, `CPF: ${f.cpf || '—'}`, `Cargo: ${Ref.cargo(f.cargo_id)?.nome || '—'}`,
      `Departamento: ${Ref.dep(f.departamento_id)?.nome || '—'}`, `Filial: ${Ref.filial(f.filial_id)?.nome || '—'}`,
      `Admissão: ${fmt.data(f.data_admissao)}`, `Situação: ${STATUS_ROT[f.status]}`, `Celular: ${f.celular || '—'}`, `E-mail: ${f.email || '—'}`].join('\n');
    navigator.clipboard?.writeText(txt);
    toast('Resumo copiado');
  },

  async excluir() {
    const ok = await confirmar(`Excluir definitivamente o cadastro de <b>${esc(this.f.nome)}</b>?`, {
      titulo: 'Excluir cadastro', ok: 'Excluir definitivamente', perigo: true,
      detalhe: 'Todos os documentos, registros e a linha do tempo serão apagados. Para quem saiu da empresa, use “Desligar” — o histórico fica guardado.',
    });
    if (!ok) return;
    await api.del(`/api/funcionarios/${this.id}`).catch(falha);
    this.forms = null;
    await Ref.carregar();
    toast('Cadastro excluído');
    location.hash = '#/funcionarios';
  },

  reativar() {
    const form = montarForm([
      { n: 'modo', l: 'O que aconteceu?', t: 'seg', w: 12, padrao: 'cancelar', opcoes: [{ valor: 'cancelar', rotulo: 'Desligamento lançado por engano' }, { valor: 'readmissao', rotulo: 'Readmissão (voltou a trabalhar)' }],
        aoMudar: (v, fm) => { fm.ctl.data.el.querySelector('.rotulo').firstChild.textContent = v === 'readmissao' ? 'Nova data de admissão' : 'Data'; } },
      { n: 'data', l: 'Data', t: 'data', w: 6, req: true, padrao: Ref.hoje },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12 },
    ]);
    modal({
      titulo: 'Reativar funcionário', sub: esc(this.f.nome), corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Reativar', classe: 'btn-primario', primario: true, icone: 'play',
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          if (this.f.deslig_recontratar === 'Não' && d.modo === 'readmissao' && !await confirmar('No desligamento foi marcado que esta pessoa <b>não</b> é recomendada para recontratação. Continuar?', { ok: 'Continuar' })) return false;
          await api.post(`/api/funcionarios/${this.id}/reativar`, { ...d, readmissao: d.modo === 'readmissao' });
          await Ref.carregar();
          toast('Funcionário reativado');
          App.hashAtual = ''; this.forms = null; App.rotear();
        },
      }],
    });
  },

  acoesPaleta() {
    if (!this.id) return [];
    const f = this.f, cb = a => () => this.acao(a);
    return [
      f.status !== 'desligado' && { titulo: `Transferir ${f.nome.split(' ')[0]} de filial`, icone: 'transferir', kbd: 'T', acao: cb('transferir') },
      f.status !== 'desligado' && { titulo: `Registrar promoção / reajuste de ${f.nome.split(' ')[0]}`, icone: 'subir', kbd: 'P', acao: cb('movimentar') },
      f.status === 'ativo' && { titulo: `Afastar ${f.nome.split(' ')[0]}`, icone: 'pausa', kbd: 'A', acao: cb('afastar') },
      f.status === 'afastado' && { titulo: `Registrar retorno de ${f.nome.split(' ')[0]}`, icone: 'play', kbd: 'A', acao: cb('retornar') },
      ...ABAS.map(a => ({ titulo: `Aba: ${a.t}`, icone: 'dir', acao: () => this.trocarAba(a.id) })),
    ].filter(Boolean);
  },

  teclas(e) {
    const k = e.key.toLowerCase();
    if (e.key === '[' || e.key === ']') {
      const lista = ABAS.filter(a => this.id || a.form);
      const i = lista.findIndex(a => a.id === this.aba);
      const n = lista[(i + (e.key === ']' ? 1 : -1) + lista.length) % lista.length];
      this.trocarAba(n.id); return true;
    }
    if (e.key === 'Escape') { location.hash = '#/funcionarios'; return true; }
    if (!this.id || this.f.status === 'desligado') return false;
    if (k === 't') { this.acao('transferir'); return true; }
    if (k === 'p') { this.acao('movimentar'); return true; }
    if (k === 'a') { this.acao(this.f.status === 'afastado' ? 'retornar' : 'afastar'); return true; }
    return false;
  },

  novoNaAba() {
    if (SUBCFG[this.aba]) this.abrirSub(SUBCFG[this.aba]);
    else if (this.aba === 'documentos') $('#doc-input')?.click();
    else location.hash = '#/funcionarios/novo';
  },

  /* ---------------------------------------------------------------- abas de registros */
  async painelSub(painel, cfg) {
    const lista = await api.get(`/api/funcionarios/${this.id}/${cfg.api}`);
    this.listaAtual = lista;
    painel.innerHTML = `<div class="cartao">
      <div class="sub-topo"><h3>${cfg.titulo}</h3><div class="resumo">${lista.length ? (cfg.resumo?.(lista, this) || '') : ''}</div>
        ${cfg.extraTopo?.(lista, this) || ''}
        <button class="btn btn-primario" data-novo data-perm="editar">${ic('mais')}Adicionar <kbd>N</kbd></button></div>
      ${cfg.alerta ? `<div style="padding:14px 18px 0">${cfg.alerta(lista, this) || ''}</div>` : ''}
      ${lista.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr>${cfg.colunas.map(c => `<th>${c.t}</th>`).join('')}<th></th></tr></thead>
        <tbody>${lista.map((r, i) => `<tr data-i="${i}">${cfg.colunas.map(c => `<td>${c.v(r, this)}</td>`).join('')}
          <td class="acoes-linha">${r.documento_id ? `<button class="btn btn-fantasma btn-p btn-icone" data-doc="${i}" title="Ver anexo">${ic('doc')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="vazio">${ic(cfg.icone)}<h4>${cfg.vazio}</h4><p>${cfg.vazioDica || ''}</p><button class="btn btn-primario" data-novo data-perm="editar">${ic('mais')}Adicionar ${cfg.singular}</button></div>`}
    </div>`;
    $$('[data-novo]', painel).forEach(b => b.onclick = () => this.abrirSub(cfg));
    $$('tbody tr', painel).forEach(tr => tr.onclick = e => { if (!e.target.closest('[data-doc]')) this.abrirSub(cfg, lista[tr.dataset.i]); });
    $$('[data-doc]', painel).forEach(b => b.onclick = e => { e.stopPropagation(); const r = lista[b.dataset.doc]; Docs.ver({ id: r.documento_id, nome_original: r.documento_nome, mime: r.documento_mime }); });
    hidratarIcones(painel);
  },

  abrirSub(cfg, reg, inicial) {
    if (cfg.abrir) return cfg.abrir(this, reg, inicial);
    const form = montarForm(cfg.campos(this), reg || inicial || {});
    const depois = async msg => {
      this.f.contagem = (await api.get(`/api/funcionarios/${this.id}`)).contagem;
      this.renderAbas();
      this.renderPainel($('#painel-aba', this.v));
      toast(msg);
    };
    const salvar = async () => {
      if (form.validar().length) return false;
      const d = await enviarAnexosDoForm(form, this.id, cfg.categoriaAnexo || 'Outros');
      if (reg) await api.put(`/api/${cfg.api}/${reg.id}`, d);
      else await api.post(`/api/funcionarios/${this.id}/${cfg.api}`, d);
      await depois(reg ? 'Registro atualizado' : `${cfg.singular[0].toUpperCase() + cfg.singular.slice(1)} adicionado(a)`);
    };
    const m = modal({
      titulo: reg ? (Perm.editar ? `Editar ${cfg.singular}` : cfg.singular[0].toUpperCase() + cfg.singular.slice(1)) : `Adicionar ${cfg.singular}`, sub: esc(this.f.nome), corpo: form.el, tam: 'm', edita: 'editar',
      esquerda: reg ? [{ texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
        if (!await confirmar(`Excluir este registro de ${cfg.singular}?`, { ok: 'Excluir', perigo: true })) return false;
        await api.del(`/api/${cfg.api}/${reg.id}`);
        await depois('Registro excluído');
      } }, ...(cfg.extrasEdicao?.(reg, this) || [])] : [],
      botoes: [
        { texto: 'Cancelar', classe: 'btn-fantasma' },
        !reg && { texto: 'Salvar e adicionar outro', acao: async () => { if (await salvar() === false) return false; setTimeout(() => this.abrirSub(cfg), 50); } },
        { texto: reg ? 'Salvar' : 'Adicionar', classe: 'btn-primario', primario: true, kbd: 'Ctrl Enter', acao: salvar },
      ].filter(Boolean),
    });
    return m;
  },

  /* ---------------------------------------------------------------- desligamento */
  painelDesligamento(painel) {
    const f = this.f, deslig = f.status === 'desligado';
    const aviso = avisoProporcional(f.data_admissao, f.deslig_data);
    const form = montarForm([
      { n: 'deslig_data', l: 'Data do desligamento', t: 'data', w: 4, req: true, padrao: Ref.hoje,
        validar: v => v && f.data_admissao && v < f.data_admissao ? 'Antes da data de admissão' : null },
      { n: 'deslig_tipo', l: 'Tipo de desligamento', t: 'combo', w: 8, req: true, livre: true, opcoes: [
        'Dispensa sem justa causa', 'Dispensa por justa causa', 'Pedido de demissão', 'Acordo entre as partes (art. 484-A)',
        'Término do contrato de experiência', 'Rescisão antecipada da experiência', 'Término de contrato por prazo determinado', 'Aposentadoria', 'Falecimento'] },
      { n: 'deslig_aviso', l: 'Aviso prévio', t: 'combo', w: 4, opcoes: ['Trabalhado', 'Indenizado', 'Dispensado', 'Não se aplica'],
        dicaFn: v => {
          const dias = avisoProporcional(f.data_admissao, v.deslig_data);
          if (v.deslig_aviso === 'Indenizado' && v.deslig_data) return `${dias} dias (proporcional) · projeção até ${fmt.data(somaDias(v.deslig_data, dias))}`;
          return `Proporcional: ${dias} dias (Lei 12.506/2011)`;
        } },
      { n: 'deslig_motivo', l: 'Motivo principal', t: 'combo', w: 8, livre: true, opcoes: ['Proposta de outra empresa', 'Insatisfação com salário', 'Insatisfação com a gestão',
        'Mudança de cidade', 'Motivos pessoais / familiares', 'Estudos', 'Baixo desempenho', 'Faltas / indisciplina', 'Redução de quadro', 'Fim do período de experiência', 'Outro'] },
      { n: 'deslig_recontratar', l: 'Recomendado para recontratação?', t: 'seg', w: 12, opcoes: ['Sim', 'Avaliar', 'Não'], alternar: true },
      { n: 'deslig_obs', l: 'Observações / entrevista de desligamento', t: 'area', w: 12, ph: 'Pontos levantados na entrevista de saída, pendências (devolução de EPI, crachá, uniforme)…' },
    ], f);
    const episAbertos = (this.f.contagem?.epis || 0);
    painel.innerHTML = `<div class="cartao"><div class="cartao-corpo" style="padding:22px">
      <div id="deslig-topo" style="margin-bottom:18px"></div><div id="deslig-form"></div></div>
      <div class="modal-rodape" style="border-radius:0 0 var(--raio) var(--raio)" id="deslig-botoes"></div></div>`;
    $('#deslig-topo', painel).innerHTML = deslig
      ? `<div class="aviso-caixa perigo">${ic('sair')}<div><b>Desligado em ${fmt.data(f.deslig_data)}</b> · ${esc(f.deslig_tipo || '')} · ${fmt.tempoCasa(f.data_admissao, f.deslig_data)} de empresa.
          Os dados abaixo podem ser corrigidos.</div></div>`
      : `<div class="aviso-caixa info">${ic('info')}<div><b>${esc(f.nome.split(' ')[0])}</b> está ${f.status === 'afastado' ? 'afastado(a)' : 'em atividade'} há ${fmt.tempoCasa(f.data_admissao)}.
          Preencha abaixo para registrar o desligamento — aviso prévio proporcional de <b>${aviso} dias</b>.
          ${episAbertos ? `<br>Lembre-se de conferir a devolução dos EPIs (${episAbertos} registro(s)).` : ''}</div></div>`;
    $('#deslig-form', painel).append(form.el);
    const bot = $('#deslig-botoes', painel);
    if (!Perm.editar) {
      travarEdicao(form.el); bot.remove();
      if (!deslig) $('#deslig-topo', painel).innerHTML = `<div class="aviso-caixa info">${ic('olho')}<div><b>${esc(f.nome.split(' ')[0])}</b> está ${f.status === 'afastado' ? 'afastado(a)' : 'em atividade'}. Seu usuário só pode visualizar, por isso não registra desligamentos.</div></div>`;
      if (!deslig) form.el.remove();
      return;
    }
    if (deslig) {
      bot.innerHTML = `<div class="esq"><button class="btn" data-r>${ic('play')}Readmitir / cancelar desligamento</button></div><button class="btn btn-primario" data-s>${ic('check')}Salvar alterações</button>`;
      $('[data-r]', bot).onclick = () => this.reativar();
    } else bot.innerHTML = `<span class="mudo pequeno" style="margin-right:auto">O funcionário deixa de aparecer como responsável de departamentos.</span><button class="btn btn-perigo-cheio" data-s>${ic('sair')}Registrar desligamento</button>`;
    $('[data-s]', bot).onclick = async () => {
      if (form.validar().length) return;
      const d = form.get();
      if (!deslig && !await confirmar(`Desligar <b>${esc(f.nome)}</b> em ${fmt.data(d.deslig_data)}?`, { titulo: 'Registrar desligamento', ok: 'Desligar', perigo: true, detalhe: 'O cadastro e todo o histórico continuam guardados. É possível desfazer depois.' })) return;
      try {
        await api.post(`/api/funcionarios/${this.id}/desligar`, d);
        await Ref.carregar();
        toast(deslig ? 'Dados do desligamento atualizados' : `${f.nome.split(' ')[0]} desligado(a)`);
        App.hashAtual = ''; this.forms = null; App.rotear();
      } catch (e) { falha(e); }
    };
    hidratarIcones(painel);
  },

  /* ---------------------------------------------------------------- linha do tempo */
  async painelLinhaTempo(painel) {
    const ev = await api.get(`/api/funcionarios/${this.id}/linha-do-tempo`);
    const EST = {
      admissao: ['mais', 'verde'], transferencia: ['transferir', 'azul'], promocao: ['subir', 'acento'], reajuste: ['dinheiro', 'acento'],
      merito: ['estrela', 'acento'], enquadramento: ['cargo', 'acento'], afastamento: ['pausa', 'ambar'], retorno: ['play', 'verde'],
      desligamento: ['sair', 'vermelho'], reativacao: ['play', 'verde'], alteracao: ['editar', 'cinza'], advertencia: ['alerta', 'vermelho'],
      atestado: ['saude', 'azul'], epi: ['escudo', 'ambar'], desenvolvimento: ['livro', 'acento'],
    };
    const GRUPOS = { todos: null, mov: ['admissao', 'transferencia', 'promocao', 'reajuste', 'merito', 'enquadramento', 'afastamento', 'retorno', 'desligamento', 'reativacao', 'alteracao'],
      advertencia: ['advertencia'], atestado: ['atestado'], epi: ['epi'], desenvolvimento: ['desenvolvimento'] };
    const rot = { todos: 'Tudo', mov: 'Movimentações', advertencia: 'Advertências', atestado: 'Atestados', epi: 'EPI', desenvolvimento: 'Desenvolvimento' };
    let filtro = this._filtroTempo || 'todos';
    const desenhar = () => {
      const lista = ev.filter(e => !GRUPOS[filtro] || GRUPOS[filtro].includes(e.tipo));
      const cor = c => ({ verde: 'var(--verde-suave);color:var(--verde)', azul: 'var(--azul-suave);color:var(--azul)', acento: 'var(--acento-suave);color:var(--acento-texto)',
        ambar: 'var(--ambar-suave);color:var(--ambar)', vermelho: 'var(--vermelho-suave);color:var(--vermelho)', cinza: 'var(--cinza-suave);color:var(--texto-2)' }[c]);
      painel.innerHTML = `<div class="cartao">
        <div class="sub-topo"><h3>Linha do tempo</h3><div class="resumo">${ev.length} evento(s) desde ${fmt.data(this.f.data_admissao)}</div>
          <div class="filtro-chips">${Object.keys(GRUPOS).map(g => `<button data-g="${g}" class="${g === filtro ? 'on' : ''}">${rot[g]}</button>`).join('')}</div></div>
        ${lista.length ? `<div class="tempo">${lista.map(e => {
          const [i, c] = EST[e.tipo] || ['tempo', 'cinza'];
          return `<div class="tempo-item ${e.aba ? 'clicavel' : ''}" ${e.aba ? `data-aba="${e.aba}"` : ''}>
            <div class="quando">${fmt.data(e.data || e.criado_em)}</div>
            <div class="eixo"><span class="bola" style="background:${cor(c)}">${ic(i)}</span></div>
            <div class="conteudo"><b>${esc(e.titulo)}</b>${e.descricao ? `<p>${esc(e.descricao)}</p>` : ''}${e.autor ? `<small class="mudo">por ${esc(e.autor)}</small>` : ''}</div></div>`;
        }).join('')}</div>` : `<div class="vazio">${ic('tempo')}<h4>Nada por aqui</h4></div>`}
      </div>`;
      $$('[data-g]', painel).forEach(b => b.onclick = () => { filtro = this._filtroTempo = b.dataset.g; desenhar(); });
      $$('.tempo-item[data-aba] b', painel).forEach(b => b.onclick = () => this.trocarAba(b.closest('.tempo-item').dataset.aba));
    };
    desenhar();
  },
};

/* ======================================================================== configuração das abas de registros */
const sim = v => v === 'Sim' ? '<span class="chip ativo">Sim</span>' : v === 'Não' ? '<span class="chip">Não</span>' : '<span class="mudo">—</span>';
const ultimos = (lista, campo, dias) => lista.filter(r => r[campo] && fmt.dias(r[campo]) >= -dias);

const SUBCFG = {
  dependentes: {
    api: 'dependentes', titulo: 'Dependentes', singular: 'dependente', icone: 'dependentes',
    vazio: 'Nenhum dependente cadastrado', vazioDica: 'Filhos, cônjuge e outros dependentes para IR, salário-família e plano de saúde.',
    campos: () => [
      { n: 'nome', l: 'Nome completo', w: 8, req: true, aoSair: (v, fm) => v && fm.ctl.nome.set(nomeProprio(v)) },
      { n: 'parentesco', l: 'Parentesco', t: 'combo', w: 4, req: true, livre: true, opcoes: ['Filho(a)', 'Enteado(a)', 'Cônjuge', 'Companheiro(a)', 'Pai', 'Mãe', 'Irmão(ã)', 'Menor sob guarda', 'Outro'] },
      { n: 'data_nascimento', l: 'Data de nascimento', t: 'data', w: 4, dicaFn: v => { const i = fmt.idade(v.data_nascimento); return i === null ? '' : `${i} anos${i < 14 ? ' · salário-família' : ''}`; } },
      { n: 'cpf', l: 'CPF', t: 'cpf', w: 4 },
      { n: 'dependente_ir', l: 'Dependente no IR', t: 'seg', w: 4, opcoes: ['Sim', 'Não'], alternar: true },
      { n: 'plano_saude', l: 'No plano de saúde', t: 'seg', w: 4, opcoes: ['Sim', 'Não'], alternar: true },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12 },
    ],
    colunas: [
      { t: 'Nome', v: r => `<b>${esc(r.nome)}</b><br><small class="mudo">${esc(r.parentesco || '')}</small>` },
      { t: 'Nascimento', v: r => r.data_nascimento ? `${fmt.data(r.data_nascimento)} <small class="mudo">(${fmt.idade(r.data_nascimento)} anos)</small>` : '—' },
      { t: 'CPF', v: r => esc(r.cpf || '—') },
      { t: 'IR', v: r => sim(r.dependente_ir) },
      { t: 'Plano', v: r => sim(r.plano_saude) },
    ],
    resumo: l => {
      const ir = l.filter(r => r.dependente_ir === 'Sim').length;
      const sf = l.filter(r => /Filho|Enteado|guarda/i.test(r.parentesco || '') && fmt.idade(r.data_nascimento) !== null && fmt.idade(r.data_nascimento) < 14).length;
      return `${l.length} dependente(s) · ${ir} no IR${sf ? ` · <span class="chip info">${sf} menor(es) de 14 anos</span>` : ''}`;
    },
  },

  advertencias: {
    api: 'advertencias', titulo: 'Advertências e suspensões', singular: 'advertência', icone: 'alerta', categoriaAnexo: 'Advertência',
    vazio: 'Nenhuma advertência registrada', vazioDica: 'Registre advertências verbais, escritas e suspensões com o documento assinado.',
    campos: () => [
      { n: 'data', l: 'Data', t: 'data', w: 4, req: true, padrao: Ref.hoje },
      { n: 'tipo', l: 'Tipo', t: 'combo', w: 4, req: true, opcoes: ['Advertência verbal', 'Advertência escrita', 'Suspensão'] },
      { n: 'dias_suspensao', l: 'Dias de suspensão', t: 'numero', w: 4, attrs: { min: 1, max: 30 },
        validar: (v, vals) => vals.tipo === 'Suspensão' && !v ? 'Informe os dias' : v > 30 ? 'Máximo de 30 dias (CLT art. 474)' : null, dica: 'Só para suspensão' },
      { n: 'motivo', l: 'Motivo', t: 'combo', w: 8, req: true, livre: true, opcoes: ['Atrasos recorrentes', 'Falta injustificada', 'Abandono de posto', 'Insubordinação',
        'Uso indevido do celular', 'Descumprimento de norma interna', 'Não uso de EPI', 'Desídia (negligência)', 'Mau atendimento ao cliente', 'Conduta inadequada', 'Diferença de caixa'] },
      { n: 'aplicada_por', l: 'Aplicada por', w: 4, ph: 'Nome do gestor' },
      { n: 'descricao', l: 'Descrição dos fatos', t: 'area', w: 12, ph: 'O que aconteceu, quando, onde e quem presenciou.' },
      { n: 'documento_id', l: 'Documento assinado (opcional)', t: 'arquivo', w: 12, accept: '.pdf,image/*' },
    ],
    colunas: [
      { t: 'Data', v: r => `<span class="nowrap">${fmt.data(r.data)}</span>` },
      { t: 'Tipo', v: r => `<span class="chip ${r.tipo === 'Suspensão' ? 'perigo' : r.tipo === 'Advertência escrita' ? 'aviso' : ''}">${esc(r.tipo || '—')}${r.dias_suspensao ? ` · ${r.dias_suspensao}d` : ''}</span>` },
      { t: 'Motivo', v: r => `${esc(r.motivo || '')}${r.descricao ? `<br><small class="mudo">${esc(r.descricao.slice(0, 90))}${r.descricao.length > 90 ? '…' : ''}</small>` : ''}` },
      { t: 'Aplicada por', v: r => esc(r.aplicada_por || '—') },
    ],
    resumo: l => {
      const u = ultimos(l, 'data', 365);
      const c = t => u.filter(r => r.tipo === t).length;
      return `Últimos 12 meses: ${c('Advertência verbal')} verbal · ${c('Advertência escrita')} escrita · ${c('Suspensão')} suspensão`;
    },
    alerta: l => {
      const u = ultimos(l, 'data', 365).filter(r => r.tipo !== 'Advertência verbal');
      return u.length >= 3 ? `<div class="aviso-caixa perigo">${ic('alerta')}<div><b>Reincidência:</b> ${u.length} medidas formais nos últimos 12 meses. Avalie a próxima medida com cuidado (gradação da pena).</div></div>` : '';
    },
  },

  atestados: {
    api: 'atestados', titulo: 'Atestados médicos', singular: 'atestado', icone: 'saude', categoriaAnexo: 'Atestado',
    abrir: (ficha, reg) => Atestados.abrir({ reg, funcionarioId: ficha.id, aoSalvar: msg => ficha.posSub(msg), naFicha: true }),
    extraTopo: () => `<a class="btn btn-fantasma" href="#/atestados">${ic('grafico')}Dashboard</a>`,
    vazio: 'Nenhum atestado registrado', vazioDica: 'Lance atestados com período, CID e o arquivo digitalizado.',
    campos: () => [
      { n: 'data_inicio', l: 'Início', t: 'data', w: 4, req: true, padrao: Ref.hoje },
      { n: 'dias', l: 'Dias', t: 'numero', w: 2, req: true, padrao: 1, attrs: { min: 0 },
        dicaFn: v => v.dias > 15 ? { txt: 'Acima de 15 dias: INSS a partir do 16º', tipo: 'aviso' } : v.data_inicio && v.dias ? `Volta ${fmt.data(somaDias(v.data_inicio, Number(v.dias)))}` : '' },
      { n: 'tipo', l: 'Tipo', t: 'combo', w: 6, req: true, livre: true, opcoes: ['Doença', 'Consulta / exame (horas)', 'Odontológico', 'Acompanhamento de familiar', 'Acidente de trabalho', 'Acidente fora do trabalho', 'Gestação / pré-natal', 'Doação de sangue', 'Outro'] },
      { n: 'cid', l: 'CID', w: 3, ph: 'Ex.: J11', attrs: { style: 'text-transform:uppercase' } },
      { n: 'medico', l: 'Médico(a)', w: 5 },
      { n: 'crm', l: 'CRM', w: 4 },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12 },
      { n: 'documento_id', l: 'Atestado digitalizado', t: 'arquivo', w: 12, accept: '.pdf,image/*' },
    ],
    colunas: [
      { t: 'Período', v: r => `<span class="nowrap">${fmt.data(r.data_inicio)}${r.dias > 1 ? ` → ${fmt.data(somaDias(r.data_inicio, r.dias - 1))}` : ''}</span>` },
      { t: 'Dias', v: r => `<b>${r.dias ?? '—'}</b>` },
      { t: 'Tipo', v: r => esc(r.tipo || '—') },
      { t: 'CID', v: r => r.cid ? `<span class="chip">${esc(r.cid.toUpperCase())}</span>` : '—' },
      { t: 'Médico', v: r => `${esc(r.medico || '—')}${r.crm ? `<br><small class="mudo">CRM ${esc(r.crm)}</small>` : ''}` },
    ],
    resumo: l => {
      const u = ultimos(l, 'data_inicio', 365);
      return `Últimos 12 meses: ${u.length} atestado(s) · ${u.reduce((s, r) => s + (r.dias || 0), 0)} dia(s)`;
    },
    alerta: l => {
      const d60 = ultimos(l, 'data_inicio', 60).reduce((s, r) => s + (r.dias || 0), 0);
      return d60 > 15 ? `<div class="aviso-caixa">${ic('alerta')}<div><b>${d60} dias de atestado nos últimos 60 dias.</b> Se forem pela mesma doença, a partir do 16º dia o afastamento deve ser encaminhado ao INSS.</div></div>` : '';
    },
  },

  epi: {
    api: 'epis', titulo: 'EPI — equipamentos de proteção', singular: 'entrega de EPI', icone: 'escudo', categoriaAnexo: 'Ficha de EPI',
    vazio: 'Nenhum EPI entregue', vazioDica: 'Controle entregas, número do CA, trocas previstas e devoluções.',
    campos: () => [
      { n: 'item', l: 'Equipamento', t: 'combo', w: 6, req: true, livre: true, opcoes: ['Bota de segurança', 'Botina', 'Luva de procedimento', 'Luva térmica', 'Luva de malha de aço',
        'Luva de raspa', 'Avental de PVC', 'Avental térmico', 'Japona térmica', 'Calça térmica', 'Protetor auricular', 'Óculos de proteção', 'Capacete', 'Máscara PFF2', 'Touca', 'Cinto de segurança', 'Uniforme'] },
      { n: 'ca', l: 'Nº do CA', w: 3, ph: 'Certificado de aprovação' },
      { n: 'quantidade', l: 'Quantidade', t: 'numero', w: 3, padrao: 1, attrs: { min: 1 } },
      { n: 'data_entrega', l: 'Entrega', t: 'data', w: 4, req: true, padrao: Ref.hoje },
      { n: 'data_troca', l: 'Próxima troca prevista', t: 'data', w: 4,
        dicaFn: v => v.data_troca ? fmt.relativo(v.data_troca) : { html: `Atalhos: ${[30, 90, 180, 365].map(d => `<a href="#" data-troca="${d}">${d < 365 ? d + 'd' : '1 ano'}</a>`).join(' · ')}` } },
      { n: 'data_devolucao', l: 'Devolução', t: 'data', w: 4, dica: 'Preencha quando o item for devolvido/substituído' },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12, linhas: 2 },
      { n: 'documento_id', l: 'Ficha de EPI assinada', t: 'arquivo', w: 12, accept: '.pdf,image/*' },
    ],
    colunas: [
      { t: 'Equipamento', v: r => `<b>${esc(r.item)}</b>${r.ca ? `<br><small class="mudo">CA ${esc(r.ca)}</small>` : ''}` },
      { t: 'Qtd', v: r => r.quantidade ?? 1 },
      { t: 'Entrega', v: r => fmt.data(r.data_entrega) },
      { t: 'Próxima troca', v: r => r.data_troca ? `${fmt.data(r.data_troca)}<br><small class="mudo">${r.data_devolucao ? '' : fmt.relativo(r.data_troca)}</small>` : '—' },
      { t: 'Situação', v: r => r.data_devolucao ? `<span class="chip">Devolvido ${fmt.dataCurta(r.data_devolucao)}</span>`
        : r.data_troca && fmt.dias(r.data_troca) < 0 ? '<span class="chip perigo">Troca vencida</span>'
        : r.data_troca && fmt.dias(r.data_troca) <= 15 ? '<span class="chip aviso">Trocar em breve</span>' : '<span class="chip ativo">Em uso</span>' },
    ],
    resumo: l => {
      const uso = l.filter(r => !r.data_devolucao);
      const venc = uso.filter(r => r.data_troca && fmt.dias(r.data_troca) < 0).length;
      return `${uso.length} em uso${venc ? ` · <span class="chip perigo">${venc} troca(s) vencida(s)</span>` : ''}`;
    },
    extrasEdicao: (reg, ficha) => reg.data_devolucao ? [] : [{
      texto: 'Registrar troca', icone: 'transferir', acao: async () => {
        await api.put(`/api/epis/${reg.id}`, { ...reg, data_devolucao: Ref.hoje });
        setTimeout(() => ficha.abrirSub(SUBCFG.epi, null, { item: reg.item, ca: reg.ca, quantidade: reg.quantidade }), 60);
        ficha.renderPainel($('#painel-aba', ficha.v));
      },
    }],
  },

  desenvolvimento: {
    api: 'desenvolvimento', titulo: 'Desenvolvimento', singular: 'registro', icone: 'livro', categoriaAnexo: 'Certificado',
    vazio: 'Nenhum treinamento ou avaliação', vazioDica: 'Treinamentos, cursos, certificações, avaliações de desempenho e feedbacks.',
    campos: () => [
      { n: 'tipo', l: 'Tipo', t: 'combo', w: 4, req: true, livre: true, opcoes: ['Treinamento', 'Curso', 'Certificação', 'Integração', 'Graduação / pós', 'Avaliação de desempenho', 'Feedback', 'PDI'] },
      { n: 'titulo', l: 'Título', w: 8, req: true, ph: 'Ex.: NR-11 — Operação de empilhadeira' },
      { n: 'instituicao', l: 'Instituição / avaliador', w: 4 },
      { n: 'data', l: 'Data', t: 'data', w: 4, padrao: Ref.hoje },
      { n: 'carga_horaria', l: 'Carga horária (h)', t: 'numero', w: 4 },
      { n: 'resultado', l: 'Resultado', t: 'combo', w: 6, livre: true, opcoes: ['Concluído', 'Em andamento', 'Aprovado', 'Reprovado', 'Supera expectativas', 'Atende expectativas', 'Atende parcialmente', 'Abaixo das expectativas'] },
      { n: 'documento_id', l: 'Certificado / avaliação', t: 'arquivo', w: 6, accept: '.pdf,image/*' },
      { n: 'observacoes', l: 'Observações / pontos de desenvolvimento', t: 'area', w: 12 },
    ],
    colunas: [
      { t: 'Data', v: r => `<span class="nowrap">${fmt.data(r.data)}</span>` },
      { t: 'Tipo', v: r => `<span class="chip acento">${esc(r.tipo || '—')}</span>` },
      { t: 'Título', v: r => `<b>${esc(r.titulo)}</b>${r.instituicao ? `<br><small class="mudo">${esc(r.instituicao)}</small>` : ''}` },
      { t: 'Carga', v: r => r.carga_horaria ? `${fmt.num(r.carga_horaria, r.carga_horaria % 1 ? 1 : 0)}h` : '—' },
      { t: 'Resultado', v: r => esc(r.resultado || '—') },
    ],
    resumo: l => {
      const ano = String(new Date().getFullYear());
      const h = l.filter(r => (r.data || '').startsWith(ano)).reduce((s, r) => s + (r.carga_horaria || 0), 0);
      return `${l.length} registro(s) · ${fmt.num(h)}h de capacitação em ${ano}`;
    },
  },
};

/* atalhos de "próxima troca" no EPI */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-troca]');
  if (!a) return;
  e.preventDefault();
  const grade = a.closest('.grade');
  const ent = $('[data-n="data_entrega"] input', grade)?.value || Ref.hoje;
  const inp = $('[data-n="data_troca"] input', grade);
  inp.value = somaDias(ent, Number(a.dataset.troca));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
});

/* ======================================================================== documentos */
const Docs = {
  async painel(painel, ficha) {
    const docs = await api.get(`/api/funcionarios/${ficha.id}/documentos`);
    let cat = this._cat || '';
    const cats = [...new Set(docs.map(d => d.categoria || 'Outros'))].sort();
    if (cat && !cats.includes(cat)) cat = '';
    const desenhar = () => {
      const lista = docs.filter(d => !cat || (d.categoria || 'Outros') === cat);
      painel.innerHTML = `<div class="cartao">
        <div class="sub-topo"><h3>Documentos</h3><div class="resumo">${docs.length} arquivo(s)</div>
          ${cats.length > 1 ? `<div class="filtro-chips"><button data-c="" class="${!cat ? 'on' : ''}">Todos</button>${cats.map(c => `<button data-c="${esc(c)}" class="${c === cat ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>` : ''}
          <button class="btn btn-primario" data-up data-perm="editar">${ic('upload')}Anexar <kbd>N</kbd></button></div>
        <div class="dropzone" id="dropzone" data-perm="editar">${ic('upload')}<div><b>Arraste arquivos aqui</b> ou clique para escolher</div><small>PDF, imagens, Word… até 20 MB cada</small></div>
        <input type="file" id="doc-input" multiple hidden>
        ${lista.length ? `<div class="docs-grade">${lista.map((d, i) => `
          <div class="doc-card" data-i="${docs.indexOf(d)}">${this.icone(d)}<div class="txt"><b title="${esc(d.nome)}">${esc(d.nome || d.nome_original)}</b>
            <small>${esc(d.categoria || 'Outros')} · ${fmt.bytes(d.tamanho)}</small>
            <small>${fmt.data(d.criado_em)}${d.validade ? ` · ${fmt.dias(d.validade) < 0 ? '<span style="color:var(--vermelho)">vencido</span>' : `vence ${fmt.data(d.validade)}`}` : ''}</small></div></div>`).join('')}</div>`
          : `<div class="vazio" style="padding:30px">Nenhum documento${cat ? ' nesta categoria' : ''}.</div>`}
      </div>`;
      const inp = $('#doc-input', painel), dz = $('#dropzone', painel);
      $('[data-up]', painel).onclick = () => inp.click();
      dz.onclick = () => inp.click();
      inp.onchange = () => { if (inp.files.length) this.enviar([...inp.files], ficha); };
      ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('sobre'); }));
      ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('sobre'); }));
      dz.addEventListener('drop', e => { if (e.dataTransfer.files.length) this.enviar([...e.dataTransfer.files], ficha); });
      $$('[data-c]', painel).forEach(b => b.onclick = () => { cat = this._cat = b.dataset.c; desenhar(); });
      $$('.doc-card', painel).forEach(c => c.onclick = () => this.ver(docs[c.dataset.i], ficha));
    };
    desenhar();
  },

  icone(d) {
    const ext = (d.nome_original || '').split('.').pop().toLowerCase();
    const cor = { pdf: '#ef4444', jpg: '#10b981', jpeg: '#10b981', png: '#10b981', webp: '#10b981', doc: '#3b82f6', docx: '#3b82f6', xls: '#16a34a', xlsx: '#16a34a' }[ext] || '#64748b';
    return `<span class="doc-ico" style="background:${cor}">${esc(ext.slice(0, 4).toUpperCase() || 'ARQ')}</span>`;
  },

  adivinharCategoria(nome) {
    const n = norm(nome);
    const regras = [[/\brg\b|cpf|identidade/, 'RG / CPF'], [/cnh|habilita/, 'CNH'], [/ctps|carteira de trabalho/, 'CTPS'], [/comprovante|resid|endereco|conta de (luz|agua)/, 'Comprovante de residência'],
      [/titulo/, 'Título de eleitor'], [/certid|nasciment|casament/, 'Certidão de nascimento/casamento'], [/reservista/, 'Reservista'], [/contrato/, 'Contrato de trabalho'],
      [/aso|admissional|periodico|exame/, 'ASO (exame ocupacional)'], [/atestado/, 'Atestado'], [/advert|suspens/, 'Advertência'], [/epi/, 'Ficha de EPI'],
      [/certificado|curso|treinamento/, 'Certificado'], [/foto|3x4/, 'Foto 3x4']];
    return regras.find(([r]) => r.test(n))?.[1] || 'Outros';
  },

  enviar(arquivos, ficha) {
    const grandes = arquivos.filter(a => a.size > 20 * 1048576);
    if (grandes.length) toast(`${grandes.length} arquivo(s) acima de 20 MB foram ignorados`, 'erro');
    arquivos = arquivos.filter(a => a.size <= 20 * 1048576);
    if (!arquivos.length) return;
    const corpo = document.createElement('div');
    corpo.innerHTML = `<div class="envio-linha mudo pequeno" style="padding-top:0"><span>Nome</span><span>Categoria</span><span>Validade (opcional)</span><span></span></div>`;
    const linhas = arquivos.map(a => {
      const l = document.createElement('div');
      l.className = 'envio-linha';
      l.innerHTML = `<input class="input" value="${esc(a.name.replace(/\.[^.]+$/, ''))}"><div></div><input class="input" type="date"><button class="btn btn-fantasma btn-p btn-icone" title="Remover">${ic('x')}</button>`;
      const combo = new Combo($('div', l), { opcoes: DOC_CATS, livre: true, valor: this.adivinharCategoria(a.name), vazio: false, larguraMin: 240 });
      const it = { a, l, combo };
      $('button', l).onclick = () => { l.remove(); it.removido = true; };
      corpo.append(l);
      return it;
    });
    modal({
      titulo: `Anexar ${arquivos.length} arquivo(s)`, sub: esc(ficha.f.nome), corpo, tam: 'g',
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Enviar', classe: 'btn-primario', icone: 'upload', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          const enviar = linhas.filter(x => !x.removido);
          for (const x of enviar) {
            const fd = new FormData();
            fd.append('arquivo', x.a);
            fd.append('nome', $('input', x.l).value.trim() || x.a.name);
            fd.append('categoria', x.combo.value || 'Outros');
            fd.append('validade', $('input[type=date]', x.l).value);
            await api(`/api/funcionarios/${ficha.id}/documentos`, { method: 'POST', body: fd });
          }
          ficha.f.contagem = (await api.get(`/api/funcionarios/${ficha.id}`)).contagem;
          ficha.renderAbas();
          ficha.renderPainel($('#painel-aba', ficha.v));
          toast(`${enviar.length} documento(s) anexado(s)`);
        },
      }],
    });
  },

  ver(d, ficha) {
    const url = `/api/documentos/${d.id}/arquivo`;
    const mime = d.mime || '';
    const ext = (d.nome_original || '').split('.').pop().toLowerCase();
    let vis;
    if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) vis = `<img src="${url}" alt="">`;
    else if (mime === 'application/pdf' || ext === 'pdf' || mime.startsWith('text/')) vis = `<iframe src="${url}"></iframe>`;
    else vis = `<div class="vazio">${ic('doc')}<h4>Pré-visualização indisponível para este tipo de arquivo</h4><p>Baixe para abrir no programa adequado.</p></div>`;
    const m = modal({
      titulo: d.nome || d.nome_original || 'Documento',
      sub: [d.categoria, d.nome_original, fmt.bytes(d.tamanho), d.criado_em && `enviado em ${fmt.data(d.criado_em)}`, d.validade && `validade ${fmt.data(d.validade)}`].filter(Boolean).map(esc).join(' · '),
      corpo: `<div class="visualizador">${vis}</div>`, tam: 'g', edita: 'editar',
      esquerda: ficha ? [
        { texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
          if (!await confirmar(`Excluir o documento “${esc(d.nome)}”?`, { ok: 'Excluir', perigo: true })) return false;
          await api.del(`/api/documentos/${d.id}`);
          ficha.f.contagem = (await api.get(`/api/funcionarios/${ficha.id}`)).contagem;
          ficha.renderAbas(); ficha.renderPainel($('#painel-aba', ficha.v));
          toast('Documento excluído');
        } },
        { texto: 'Editar dados', icone: 'editar', fecha: false, acao: () => this.editar(d, ficha, m) },
      ] : [],
      botoes: [
        { texto: 'Abrir em nova aba', icone: 'link', fecha: false, sempre: true, acao: () => { window.open(url, '_blank'); } },
        { texto: 'Baixar', classe: 'btn-primario', icone: 'download', fecha: false, sempre: true, acao: () => { location.href = url + '?baixar=1'; } },
      ],
    });
  },

  editar(d, ficha, mPai) {
    const form = montarForm([
      { n: 'nome', l: 'Nome', w: 12, req: true },
      { n: 'categoria', l: 'Categoria', t: 'combo', w: 6, livre: true, opcoes: DOC_CATS },
      { n: 'validade', l: 'Validade', t: 'data', w: 6 },
      { n: 'observacoes', l: 'Observações', t: 'area', w: 12 },
    ], d);
    modal({
      titulo: 'Dados do documento', corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, { texto: 'Salvar', classe: 'btn-primario', primario: true, acao: async () => {
        if (form.validar().length) return false;
        await api.put(`/api/documentos/${d.id}`, form.get());
        mPai.fechar();
        ficha.renderPainel($('#painel-aba', ficha.v));
        toast('Documento atualizado');
      } }],
    });
  },
};
