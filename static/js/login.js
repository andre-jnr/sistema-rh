/* Login, configuração do primeiro administrador, troca de senha e sessão expirada. */

const Perm = {
  u: null,
  definir(u) {
    this.u = u;
    const b = document.body.classList;
    b.toggle('p-editar', this.editar); b.toggle('p-salarios', this.salarios);
    b.toggle('p-filiais', this.filiais); b.toggle('p-super', this.super);
  },
  get editar() { return !!this.u?.pode_editar; },
  get salarios() { return !!this.u?.ver_salarios; },
  get filiais() { return !!this.u?.gerenciar_filiais; },
  get super() { return !!this.u?.superusuario; },
  tem(k) { return { editar: this.editar, salarios: this.salarios, filiais: this.filiais, super: this.super }[k] ?? false; },
  perfil(u = this.u) {
    if (!u) return '';
    if (u.superusuario) return 'Administrador';
    const extras = [u.ver_salarios && 'salários', u.gerenciar_filiais && 'filiais'].filter(Boolean);
    return (u.pode_editar ? 'Edição' : 'Visualização') + (extras.length ? ` · ${extras.join(', ')}` : '');
  },
};

const Login = {
  ativo: false,

  tela(html) {
    $('.login-tela')?.remove();
    const el = document.createElement('div');
    el.className = 'login-tela';
    el.innerHTML = `
      <div class="login-lado">
        <div class="marca"><div class="marca-logo"><svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#fff"/><circle cx="16" cy="12" r="5" fill="currentColor"/><path d="M7 26c1.5-5 5-7 9-7s7.5 2 9 7" fill="currentColor"/></svg></div>
          <div><strong>Pessoas</strong><small>Sistema de RH</small></div></div>
        <div class="login-frase"><h2>Todo o RH da empresa em um só lugar.</h2>
          <ul><li>${ic('pessoas')}Cadastro completo de funcionários por filial</li><li>${ic('transferir')}Transferências, promoções e afastamentos com histórico</li>
          <li>${ic('grafico')}Atestados com dashboard para decisão</li><li>${ic('escudo')}Acesso controlado por permissões</li></ul></div>
        <small class="login-rodape">Uso interno</small>
      </div>
      <div class="login-form-lado"><form class="login-cartao" novalidate>${html}</form></div>`;
    document.body.append(el);
    document.body.classList.add('sem-sessao');
    this.ativo = true;
    hidratarIcones(el);
    $$('[data-olho]', el).forEach(b => b.onclick = () => {
      const i = b.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password';
      b.innerHTML = ic(i.type === 'password' ? 'olho' : 'x'); b.title = i.type === 'password' ? 'Mostrar senha' : 'Esconder senha';
    });
    setTimeout(() => $('input:not([type=checkbox])', el)?.focus(), 30);
    return el;
  },
  campoSenha(id, rot, auto = 'current-password') {
    return `<label class="fld w-12"><span class="rotulo">${rot}</span><div class="senha-campo"><input type="password" id="${id}" autocomplete="${auto}" required>
      <button type="button" class="btn btn-fantasma btn-p btn-icone" data-olho tabindex="-1" title="Mostrar senha">${ic('olho')}</button></div></label>`;
  },
  erro(el, msg) { const e = $('.login-erro', el); e.textContent = msg || ''; e.style.display = msg ? 'flex' : 'none'; if (msg) e.prepend(document.createRange().createContextualFragment(ic('alerta'))); },
  async enviar(el, fn) {
    const bt = $('button[type=submit]', el);
    bt.disabled = true; this.erro(el, '');
    try { await fn(); } catch (e) { this.erro(el, e.message); } finally { bt.disabled = false; }
  },

  mostrar(aviso = '') {
    const el = this.tela(`
      <h1>Entrar</h1><p class="mudo">Use o login e a senha fornecidos pelo administrador.</p>
      ${aviso ? `<div class="aviso-caixa info" style="margin-bottom:14px">${ic('info')}<div>${esc(aviso)}</div></div>` : ''}
      <div class="login-erro"></div>
      <div class="grade">
        <label class="fld w-12"><span class="rotulo">Login</span><input id="l-login" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(localStorage.getItem('rh.ultimoLogin') || '')}"></label>
        ${this.campoSenha('l-senha', 'Senha')}
        <label class="check w-12"><input type="checkbox" id="l-lembrar" ${localStorage.getItem('rh.lembrar') === '0' ? '' : 'checked'}> Manter conectado neste computador</label>
      </div>
      <button type="submit" class="btn btn-primario login-btn">Entrar</button>
      <p class="login-ajuda">Esqueceu a senha? Peça a um administrador do sistema para redefinir.</p>`);
    if ($('#l-login', el).value) setTimeout(() => $('#l-senha', el).focus(), 40);
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const login = $('#l-login', el).value.trim(), senha = $('#l-senha', el).value, lembrar = $('#l-lembrar', el).checked;
      if (!login || !senha) { this.erro(el, 'Informe o login e a senha.'); return; }
      this.enviar(el, async () => {
        const r = await api.post('/api/auth/login', { login, senha, lembrar });
        localStorage.setItem('rh.ultimoLogin', login);
        localStorage.setItem('rh.lembrar', lembrar ? '1' : '0');
        // sessão expirada e o mesmo usuário entrou de novo: continua de onde parou, sem perder o que estava na tela
        if (this.reentrada && this.reentrada === r.usuario.id && !r.usuario.trocar_senha) {
          el.remove(); document.body.classList.remove('sem-sessao'); this.ativo = false; this.reentrada = null;
          toast('Sessão renovada'); return;
        }
        location.reload();
      });
    };
  },

  primeiroAcesso() {
    const el = this.tela(`
      <h1>Configurar o sistema</h1><p class="mudo">Ainda não há usuários. Crie o primeiro <b>administrador</b> — ele poderá cadastrar os demais usuários e definir as permissões de cada um.</p>
      <div class="login-erro"></div>
      <div class="grade">
        <label class="fld w-12"><span class="rotulo">Seu nome</span><input id="p-nome" autocomplete="name" required></label>
        <label class="fld w-12"><span class="rotulo">Login</span><input id="p-login" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="ex.: maria.souza"></label>
        ${this.campoSenha('p-senha', 'Senha (mínimo 6 caracteres)', 'new-password')}
        ${this.campoSenha('p-senha2', 'Repita a senha', 'new-password')}
      </div>
      <button type="submit" class="btn btn-primario login-btn">Criar administrador e entrar</button>`);
    const nome = $('#p-nome', el), login = $('#p-login', el);
    let editado = false;
    login.oninput = () => { editado = true; };
    nome.oninput = () => { if (!editado) login.value = sugerirLogin(nome.value); };
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const d = { nome: nome.value.trim(), login: login.value.trim(), senha: $('#p-senha', el).value };
      if (!d.nome || !d.login) return this.erro(el, 'Informe nome e login.');
      if (d.senha.length < 6) return this.erro(el, 'A senha precisa ter pelo menos 6 caracteres.');
      if (d.senha !== $('#p-senha2', el).value) return this.erro(el, 'As senhas não conferem.');
      this.enviar(el, async () => { await api.post('/api/auth/primeiro', d); location.reload(); });
    };
  },

  trocaObrigatoria(u) {
    const el = this.tela(`
      <h1>Defina sua senha</h1><p class="mudo">Olá, <b>${esc(u.nome.split(' ')[0])}</b>. Por segurança, troque a senha provisória antes de continuar.</p>
      <div class="login-erro"></div>
      <div class="grade">${this.campoSenha('t-atual', 'Senha provisória')}${this.campoSenha('t-nova', 'Nova senha (mínimo 6 caracteres)', 'new-password')}${this.campoSenha('t-nova2', 'Repita a nova senha', 'new-password')}</div>
      <button type="submit" class="btn btn-primario login-btn">Salvar e entrar</button>
      <button type="button" class="btn btn-fantasma login-btn" id="t-sair">Sair</button>`);
    $('#t-sair', el).onclick = () => this.sair();
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const atual = $('#t-atual', el).value, nova = $('#t-nova', el).value;
      if (nova.length < 6) return this.erro(el, 'A nova senha precisa ter pelo menos 6 caracteres.');
      if (nova !== $('#t-nova2', el).value) return this.erro(el, 'As senhas não conferem.');
      this.enviar(el, async () => { await api.post('/api/auth/senha', { atual, nova }); location.reload(); });
    };
  },

  expirou() {
    if (this.ativo) return;
    this.reentrada = Perm.u?.id || null;
    Combo.fecharTodos();
    [...pilhaModais].forEach(m => m.fechar());
    this.mostrar('Sua sessão expirou. Entre novamente — o que estava na tela continua aqui.');
  },

  async sair() {
    if (App.vista?.sujo?.() && !await confirmar('Há alterações não salvas. Sair mesmo assim?', { ok: 'Sair', perigo: true })) return;
    if (App.vista) App.vista.sujo = () => false;
    await api.post('/api/auth/sair').catch(() => {});
    location.hash = '';
    location.reload();
  },

  trocarSenha() {
    const form = montarForm([
      { n: 'atual', l: 'Senha atual', w: 12, req: true, t: 'senha', attrs: { autocomplete: 'current-password' } },
      { n: 'nova', l: 'Nova senha', w: 6, req: true, t: 'senha', attrs: { autocomplete: 'new-password' }, validar: v => v && v.length < 6 ? 'Mínimo de 6 caracteres' : null },
      { n: 'nova2', l: 'Repita a nova senha', w: 6, req: true, t: 'senha', attrs: { autocomplete: 'new-password' }, validar: (v, vals) => v !== vals.nova ? 'As senhas não conferem' : null },
    ]);
    modal({
      titulo: 'Alterar minha senha', sub: 'Outros computadores conectados com o seu usuário serão desconectados.', corpo: form.el,
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, { texto: 'Alterar senha', classe: 'btn-primario', primario: true, acao: async () => {
        if (form.validar().length) return false;
        const d = form.get();
        await api.post('/api/auth/senha', { atual: d.atual, nova: d.nova });
        toast('Senha alterada');
      } }],
    });
  },

  renderUsuario() {
    const u = Perm.u, el = $('#usuario-bloco');
    if (!u || !el) return;
    el.innerHTML = `${avatar(u.nome)}<div class="txt"><b>${esc(u.nome)}</b><small>${Perm.perfil()}</small></div>${ic('mais3')}`;
    el.onclick = () => menuPop(el, [
      { texto: 'Alterar minha senha', icone: 'escudo', acao: () => this.trocarSenha() },
      Perm.super && { texto: 'Usuários e permissões', icone: 'pessoas', acao: () => { location.hash = '#/usuarios'; } },
      '-',
      { texto: 'Sair', icone: 'sair', perigo: true, acao: () => this.sair() },
    ]);
  },
};

function sugerirLogin(nome) {
  const p = norm(nome).replace(/[^a-z ]/g, '').split(/\s+/).filter(x => x && !PALAVRAS_VAZIAS.has(x));
  if (!p.length) return '';
  return p.length === 1 ? p[0] : `${p[0]}.${p[p.length - 1]}`;
}
