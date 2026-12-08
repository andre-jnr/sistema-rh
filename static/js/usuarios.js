/* Usuários e permissões — só para administradores (superusuários). */

function gerarSenha() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', nums = '23456789';
  const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  let s = '';
  for (let i = 0; i < 6; i++) s += letras[r(letras.length)];
  for (let i = 0; i < 3; i++) s += nums[r(nums.length)];
  return s;
}

const PERMS = [
  { n: 'pode_editar', l: 'Cadastros', opcoes: [{ valor: '0', rotulo: 'Só visualizar' }, { valor: '1', rotulo: 'Visualizar e editar' }],
    dica: 'Funcionários, atestados, documentos, departamentos e cargos' },
  { n: 'ver_salarios', l: 'Salários', opcoes: [{ valor: '0', rotulo: 'Não vê' }, { valor: '1', rotulo: 'Vê salários' }],
    dica: 'Salários, faixas dos cargos, folha e valores de reajuste no histórico' },
  { n: 'gerenciar_filiais', l: 'Filiais', opcoes: [{ valor: '0', rotulo: 'Não cria' }, { valor: '1', rotulo: 'Cria e altera filiais' }],
    dica: 'Criar, editar, desativar e excluir filiais' },
];

const Usuarios = {
  async render(v) {
    if (!Perm.super) { v.innerHTML = `<div class="vazio">${ic('escudo')}<h4>Acesso restrito</h4><p>Só administradores gerenciam usuários.</p></div>`; return; }
    this.v = v;
    this.lista = await api.get('/api/usuarios');
    App.vista = { nome: 'usuarios', novo: () => this.abrir(), recarregar: () => this.recarregar() };
    v.innerHTML = `
      <div class="cabecalho"><div><h1>Usuários e permissões</h1><p>Quem acessa o sistema e o que cada pessoa pode fazer</p></div>
        <div class="acoes"><button class="btn btn-primario" id="u-novo">${ic('mais')}Novo usuário <kbd>N</kbd></button></div></div>
      <div class="cartao"><div class="tabela-wrap"><table class="tabela" id="u-tab"></table></div></div>
      <div class="aviso-caixa info" style="margin-top:14px">${ic('info')}<div>
        <b>Administrador</b> pode tudo, inclusive criar usuários. Para os demais, combine as permissões: um encarregado de loja pode, por exemplo,
        <b>editar</b> cadastros sem <b>ver salários</b>. Sempre que alguém perde uma permissão ou é desativado, é desconectado na hora.</div></div>`;
    $('#u-novo', v).onclick = () => this.abrir();
    this.desenhar();
  },
  async recarregar() { this.lista = await api.get('/api/usuarios'); this.desenhar(); },

  chips(u) {
    if (u.superusuario) return `<span class="chip acento">${ic('escudo')}Administrador</span>`;
    return [
      u.pode_editar ? `<span class="chip ativo">${ic('editar')}Edita</span>` : `<span class="chip">${ic('olho')}Só visualiza</span>`,
      u.ver_salarios ? `<span class="chip info">${ic('dinheiro')}Vê salários</span>` : '',
      u.gerenciar_filiais ? `<span class="chip info">${ic('filial')}Filiais</span>` : '',
    ].join(' ');
  },

  desenhar() {
    const tab = $('#u-tab', this.v);
    tab.innerHTML = `<thead><tr><th>Usuário</th><th>Permissões</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead>
      <tbody>${this.lista.map((u, i) => `<tr data-i="${i}" class="${u.ativo ? '' : 'apagado'}">
        <td><div class="pessoa">${avatar(u.nome)}<div><b>${esc(u.nome)}${u.id === Perm.u.id ? ' <span class="chip">você</span>' : ''}</b><small>${esc(u.login)}</small></div></div></td>
        <td><div style="display:flex;gap:5px;flex-wrap:wrap">${this.chips(u)}</div></td>
        <td>${u.ativo ? '<span class="chip ponto ativo">Ativo</span>' : '<span class="chip ponto desativado">Desativado</span>'}
          ${u.trocar_senha ? `<br><small class="mudo">aguardando troca de senha</small>` : ''}</td>
        <td class="nowrap">${u.ultimo_acesso ? `${fmt.data(u.ultimo_acesso)} <small class="mudo">${u.ultimo_acesso.slice(11, 16)}</small>` : '<span class="mudo">nunca entrou</span>'}</td>
        <td class="acoes-linha"><button class="btn btn-fantasma btn-p btn-icone" data-menu="${i}">${ic('mais3')}</button></td></tr>`).join('')}</tbody>`;
    $$('tbody tr', tab).forEach(tr => tr.onclick = e => { if (!e.target.closest('[data-menu]')) this.abrir(this.lista[tr.dataset.i]); });
    $$('[data-menu]', tab).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const u = this.lista[b.dataset.menu];
      menuPop(b, [
        { texto: 'Editar permissões', icone: 'editar', acao: () => this.abrir(u) },
        { texto: 'Redefinir senha', icone: 'escudo', acao: () => this.redefinir(u) },
        u.id !== Perm.u.id && { texto: u.ativo ? 'Desativar' : 'Reativar', icone: u.ativo ? 'pausa' : 'play', perigo: !!u.ativo, acao: () => this.alternarAtivo(u) },
      ]);
    });
  },

  async alternarAtivo(u) {
    if (u.ativo && !await confirmar(`Desativar <b>${esc(u.nome)}</b>? Ele(a) é desconectado(a) na hora e não consegue mais entrar.`, { ok: 'Desativar', perigo: true })) return;
    try { await api.put(`/api/usuarios/${u.id}`, { ...u, ativo: !u.ativo }); await this.recarregar(); toast(u.ativo ? 'Usuário desativado' : 'Usuário reativado'); }
    catch (e) { falha(e); }
  },

  abrir(u = null) {
    const novo = !u;
    const ehEu = u?.id === Perm.u.id;
    const vals = u ? { ...u, superusuario: u.superusuario ? '1' : '0', ativo: u.ativo ? '1' : '0', ...Object.fromEntries(PERMS.map(p => [p.n, u[p.n] ? '1' : '0'])) }
      : { superusuario: '0', ativo: '1', trocar_senha: '1', pode_editar: '1', ver_salarios: '0', gerenciar_filiais: '0', senha: gerarSenha() };
    let loginEditado = !novo;
    const aplicarSuper = fm => {
      const sup = fm.ctl.superusuario.get() === '1';
      PERMS.forEach(p => {
        if (sup) fm.ctl[p.n].set('1');
        $$('button', fm.ctl[p.n].el).forEach(b => { b.disabled = sup; });
      });
      resumo(fm);
    };
    const resumo = fm => {
      const v = fm.get();
      const sup = v.superusuario === '1';
      const itens = sup ? ['ver e editar tudo', 'ver salários', 'criar filiais', '<b>criar usuários e dar permissões</b>']
        : [v.pode_editar === '1' ? 'ver e <b>editar</b> cadastros' : 'só <b>visualizar</b> cadastros',
          v.ver_salarios === '1' ? '<b>ver salários</b>' : 'não ver salários',
          v.gerenciar_filiais === '1' ? '<b>criar e alterar filiais</b>' : 'não mexer em filiais'];
      fm.ctl.resumo.el.innerHTML = `<div class="aviso-caixa ${sup ? '' : 'info'}">${ic(sup ? 'escudo' : 'info')}<div>${esc(v.nome || 'Este usuário')} vai poder: ${itens.join(' · ')}.</div></div>`;
    };
    const campos = [
      { n: 'nome', l: 'Nome', w: 7, req: true, aoMudar: (v, fm) => { if (!loginEditado) fm.ctl.login.set(sugerirLogin(v || '')); resumo(fm); } },
      { n: 'login', l: 'Login', w: 5, req: true, attrs: { autocapitalize: 'none', spellcheck: false },
        validar: v => v && !/^[a-z0-9._-]{3,40}$/.test(v.toLowerCase()) ? 'Use letras sem acento, números, ponto ou hífen (3 a 40)' : null },
      ...(novo ? [
        { n: 'senha', l: 'Senha provisória', w: 7, req: true, validar: v => v && v.length < 6 ? 'Mínimo de 6 caracteres' : null,
          acao: { icone: 'transferir', titulo: 'Gerar outra', fn: fm => fm.ctl.senha.set(gerarSenha()) }, dica: 'Anote ou copie para passar à pessoa' },
        { n: 'trocar_senha', l: 'No primeiro acesso', t: 'seg', w: 5, opcoes: [{ valor: '1', rotulo: 'Pedir nova senha' }, { valor: '0', rotulo: 'Manter' }] },
      ] : []),
      { t: 'titulo', l: 'Permissões' },
      { n: 'superusuario', l: 'Administrador (superusuário)', t: 'seg', w: 12, opcoes: [{ valor: '0', rotulo: 'Não' }, { valor: '1', rotulo: 'Sim — pode tudo, inclusive gerenciar usuários' }],
        aoMudar: (v, fm) => aplicarSuper(fm), dica: ehEu ? 'Você não pode tirar o seu próprio acesso de administrador.' : '' },
      ...PERMS.map(p => ({ n: p.n, l: p.l, t: 'seg', w: 12, opcoes: p.opcoes, dica: p.dica, aoMudar: (v, fm) => resumo(fm) })),
      { n: 'resumo', t: 'html', w: 12 },
      ...(novo || ehEu ? [] : [{ n: 'ativo', l: 'Situação', t: 'seg', w: 12, opcoes: [{ valor: '1', rotulo: 'Ativo' }, { valor: '0', rotulo: 'Desativado' }] }]),
    ];
    const form = montarForm(campos, vals);
    form.ctl.login.input.addEventListener('input', () => { loginEditado = true; form.ctl.login.input.value = form.ctl.login.input.value.toLowerCase(); });
    if (ehEu) $$('button', form.ctl.superusuario.el).forEach(b => { b.disabled = true; });
    aplicarSuper(form);
    modal({
      titulo: novo ? 'Novo usuário' : `Editar ${u.nome}`, sub: novo ? 'A pessoa entra com o login e a senha provisória abaixo.' : `Login criado por ${esc(u.criado_por || '—')} em ${fmt.data(u.criado_em)}`,
      corpo: form.el, tam: 'm',
      esquerda: novo ? [] : [
        !ehEu && { texto: 'Excluir', classe: 'btn-perigo btn-fantasma', icone: 'lixo', acao: async () => {
          if (!await confirmar(`Excluir o usuário <b>${esc(u.nome)}</b>?`, { ok: 'Excluir', perigo: true, detalhe: 'Se for só para bloquear o acesso, prefira desativar — o nome continua aparecendo no histórico.' })) return false;
          await api.del(`/api/usuarios/${u.id}`); await this.recarregar(); toast('Usuário excluído');
        } },
        { texto: 'Redefinir senha', icone: 'escudo', fecha: false, acao: () => this.redefinir(u) },
      ],
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: novo ? 'Criar usuário' : 'Salvar', classe: 'btn-primario', primario: true, kbd: 'Ctrl Enter',
        acao: async () => {
          if (form.validar().length) return false;
          const d = form.get();
          const corpo = { nome: d.nome, login: d.login.toLowerCase(), superusuario: d.superusuario === '1', ativo: (d.ativo ?? '1') === '1',
            ...Object.fromEntries(PERMS.map(p => [p.n, d[p.n] === '1'])) };
          if (novo) {
            await api.post('/api/usuarios', { ...corpo, senha: d.senha, trocar_senha: d.trocar_senha !== '0' });
            await this.recarregar();
            this.mostrarAcesso(corpo.nome, corpo.login, d.senha);
          } else {
            await api.put(`/api/usuarios/${u.id}`, corpo);
            if (ehEu) { location.reload(); return; }
            await this.recarregar();
            toast('Usuário atualizado');
          }
        },
      }],
    });
  },

  mostrarAcesso(nome, login, senha) {
    const txt = `Acesso ao Sistema de RH\nEndereço: ${location.origin}\nLogin: ${login}\nSenha provisória: ${senha}`;
    modal({
      titulo: 'Usuário criado', tam: 'p',
      corpo: `<p style="margin-top:0">Passe estes dados para <b>${esc(nome)}</b>. A senha não poderá ser vista de novo.</p>
        <pre class="acesso-box">${esc(txt)}</pre>`,
      botoes: [{ texto: 'Copiar', icone: 'copiar', fecha: false, acao: () => { navigator.clipboard?.writeText(txt); toast('Dados de acesso copiados'); } },
        { texto: 'Concluir', classe: 'btn-primario', primario: true }],
    });
  },

  redefinir(u) {
    const form = montarForm([
      { n: 'senha', l: 'Nova senha provisória', w: 12, req: true, padrao: gerarSenha(), validar: v => v && v.length < 6 ? 'Mínimo de 6 caracteres' : null,
        acao: { icone: 'transferir', titulo: 'Gerar outra', fn: fm => fm.ctl.senha.set(gerarSenha()) } },
      { n: 'trocar_senha', l: 'No próximo acesso', t: 'seg', w: 12, padrao: '1', opcoes: [{ valor: '1', rotulo: 'Pedir para trocar' }, { valor: '0', rotulo: 'Manter esta senha' }] },
    ]);
    modal({
      titulo: 'Redefinir senha', sub: `${esc(u.nome)} será desconectado(a) de onde estiver.`, corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, { texto: 'Redefinir', classe: 'btn-primario', primario: true, acao: async () => {
        if (form.validar().length) return false;
        const d = form.get();
        await api.post(`/api/usuarios/${u.id}/senha`, { senha: d.senha, trocar_senha: d.trocar_senha !== '0' });
        await this.recarregar();
        this.mostrarAcesso(u.nome, u.login, d.senha);
      } }],
    });
  },
};
