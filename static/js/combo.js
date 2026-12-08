/* Lista suspensa com busca.
 *
 * new Combo(container, { opcoes, valor, placeholder, livre, aoMudar, nome, desabilitado })
 * opcoes: array (ou função que devolve array) de strings ou { valor, rotulo, sub, cor, grupo, busca, desab }.
 * livre: permite usar um texto que não está na lista.
 * Teclado: digite para buscar já com a lista fechada; ↑↓ navegam; Enter escolhe; Esc fecha; Delete limpa.
 */
class Combo {
  static abertos = new Set();
  static fecharTodos() { [...Combo.abertos].forEach(c => c.fechar()); }

  constructor(container, cfg = {}) {
    this.cfg = { placeholder: 'Selecione…', vazio: true, livre: false, opcoes: [], valor: null, larguraMin: 260, ...cfg };
    this.el = container;
    container.classList.add('combo');
    container.innerHTML = `
      <div class="combo-campo" tabindex="0" role="combobox" aria-expanded="false">
        <span class="rot"></span>
        <button type="button" class="limpar" tabindex="-1" title="Limpar">${ic('x')}</button>
        ${ic('seta', 'seta')}
      </div>`;
    container.combo = this;
    this.campo = $('.combo-campo', container);
    this.valor = this.cfg.valor ?? null;
    this.desabilitado = !!this.cfg.desabilitado;

    this.campo.addEventListener('mousedown', e => {
      if (e.target.closest('.limpar')) return;
      e.preventDefault();
      if (this.desabilitado) return;
      this.pop ? this.fechar() : this.abrir();
      this.campo.focus();
    });
    $('.limpar', container).addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); this.definir(null); this.campo.focus(); });
    this.campo.addEventListener('keydown', e => {
      if (this.desabilitado || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) { e.preventDefault(); this.abrir(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && this.cfg.vazio) { e.preventDefault(); this.definir(null); }
      else if (e.key.length === 1) { e.preventDefault(); this.abrir(e.key); }
    });
    this.renderRotulo();
  }

  lista() {
    const ops = typeof this.cfg.opcoes === 'function' ? this.cfg.opcoes() : this.cfg.opcoes;
    return (ops || []).map(o => typeof o === 'object' && o !== null ? o : { valor: o, rotulo: String(o) });
  }
  achar(v) { if (v === null || v === undefined || v === '') return null; return this.lista().find(o => String(o.valor) === String(v)) || null; }
  get value() { return this.valor === '' ? null : this.valor; }
  set value(v) { this.valor = v ?? null; this.renderRotulo(); }
  get opcao() { return this.achar(this.valor); }
  setOpcoes(ops) { this.cfg.opcoes = ops; this.renderRotulo(); if (this.pop) this.renderLista(); }
  setDesabilitado(d) { this.desabilitado = d; this.el.classList.toggle('desabilitado', d); this.campo.tabIndex = d ? -1 : 0; }

  definir(v, disparar = true) {
    const antes = this.valor;
    this.valor = v ?? null;
    this.renderRotulo();
    if (disparar && String(antes ?? '') !== String(this.valor ?? '')) {
      this.cfg.aoMudar?.(this.valor, this.opcao);
      this.el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  renderRotulo() {
    const op = this.achar(this.valor);
    const rot = $('.rot', this.campo);
    let txt = '';
    if (op) txt = (op.cor ? `<span class="dot" style="background:${op.cor};margin-right:7px"></span>` : '') + esc(op.rotuloCurto || op.rotulo);
    else if (this.valor !== null && this.valor !== '' && this.cfg.livre) txt = esc(this.valor);
    rot.innerHTML = txt || esc(this.cfg.placeholder);
    rot.classList.toggle('ph', !txt);
    if (op?.cor) rot.style.display = 'flex', rot.style.alignItems = 'center'; else rot.style.display = '';
    this.el.classList.toggle('tem-valor', !!txt && this.cfg.vazio && !this.desabilitado);
    this.el.classList.toggle('desabilitado', this.desabilitado);
  }

  abrir(textoInicial = '') {
    if (this.pop) return;
    Combo.fecharTodos();
    const pop = document.createElement('div');
    pop.className = 'combo-pop';
    pop.innerHTML = `
      <div class="combo-busca">${ic('busca')}<input type="text" placeholder="Buscar…" autocomplete="off" spellcheck="false"></div>
      <div class="combo-lista" role="listbox"></div>
      <div class="combo-rodape"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> escolher</span><span><kbd>Esc</kbd> fechar</span></div>`;
    document.body.append(pop);
    this.pop = pop;
    this.busca = $('input', pop);
    this.busca.value = textoInicial;
    this.foco = -1;
    Combo.abertos.add(this);
    this.el.classList.add('aberto');
    this.campo.setAttribute('aria-expanded', 'true');
    this.posicionar();
    this.renderLista(true);
    this.busca.focus();

    this.busca.addEventListener('input', () => { this.foco = -1; this.renderLista(); });
    this.busca.addEventListener('keydown', e => {
      const itens = $$('.combo-op:not(.desab)', pop);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        this.foco = Math.max(0, Math.min(itens.length - 1, this.foco + d));
        this.marcarFoco();
      } else if (e.key === 'PageDown' || e.key === 'PageUp') {
        e.preventDefault();
        this.foco = Math.max(0, Math.min(itens.length - 1, this.foco + (e.key === 'PageDown' ? 8 : -8)));
        this.marcarFoco();
      } else if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation();
        const it = itens[this.foco] || (this.busca.value ? itens[0] : null);
        if (it) this.escolher(it); else { this.fechar(); this.campo.focus(); }
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); this.fechar(); this.campo.focus();
      } else if (e.key === 'Tab') {
        const it = itens[this.foco];
        if (it && this.busca.value) this.escolher(it, false); else this.fechar();
        this.campo.focus();
      }
    });
    pop.addEventListener('mousedown', e => e.preventDefault());
    this._fora = e => { if (!pop.contains(e.target) && !this.el.contains(e.target)) this.fechar(); };
    this._rolar = e => { if (!pop.contains(e.target)) this.posicionar(); };
    document.addEventListener('mousedown', this._fora, true);
    window.addEventListener('scroll', this._rolar, true);
    window.addEventListener('resize', this._rolar);
  }

  posicionar() {
    if (!this.pop) return;
    const r = this.campo.getBoundingClientRect();
    const w = Math.max(r.width, this.cfg.larguraMin);
    this.pop.style.width = w + 'px';
    this.pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    const abaixo = innerHeight - r.bottom, acima = r.top;
    if (abaixo < 300 && acima > abaixo) { this.pop.style.top = ''; this.pop.style.bottom = (innerHeight - r.top + 4) + 'px'; }
    else { this.pop.style.bottom = ''; this.pop.style.top = (r.bottom + 4) + 'px'; }
  }

  renderLista(inicial = false) {
    const termo = norm(this.busca.value);
    const partes = termo.split(/\s+/).filter(Boolean);
    let ops = this.lista();
    if (partes.length) {
      ops = ops.filter(o => {
        const alvo = norm(`${o.rotulo} ${o.sub || ''} ${o.busca || ''}`);
        return partes.every(p => alvo.includes(p));
      });
      // quem começa com o termo vem primeiro
      ops.sort((a, b) => (norm(b.rotulo).startsWith(termo) ? 1 : 0) - (norm(a.rotulo).startsWith(termo) ? 1 : 0));
    }
    const html = [];
    if (this.cfg.livre && this.busca.value.trim() && !ops.some(o => norm(o.rotulo) === termo)) {
      html.push(`<div class="combo-op" data-livre="1"><span class="txt"><b>Usar “${esc(this.busca.value.trim())}”</b></span>${ic('mais')}</div>`);
    }
    let grupo = null;
    ops.slice(0, 300).forEach(o => {
      if (o.grupo && o.grupo !== grupo && !partes.length) { grupo = o.grupo; html.push(`<div class="combo-grupo">${esc(grupo)}</div>`); }
      const sel = String(o.valor) === String(this.valor);
      html.push(`<div class="combo-op ${sel ? 'sel' : ''} ${o.desab ? 'desab' : ''}" data-v="${esc(o.valor)}" role="option">
        ${o.avatar ? avatar(o.avatar, '', o.foto).replace('class="avatar', 'style="width:26px;height:26px;font-size:10.5px" class="avatar') : ''}
        ${o.cor ? `<span class="dot" style="background:${o.cor}"></span>` : ''}
        <span class="txt"><b>${this.destacar(o.rotulo, partes[0])}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
        ${ic('check', 'check')}</div>`);
    });
    if (!ops.length && !html.length) html.push(`<div class="combo-vazio">Nada encontrado${termo ? ` para “${esc(this.busca.value)}”` : ''}</div>`);
    if (ops.length > 300) html.push(`<div class="combo-vazio">Mais ${ops.length - 300} itens — refine a busca</div>`);
    const lista = $('.combo-lista', this.pop);
    lista.innerHTML = html.join('');
    $$('.combo-op', lista).forEach(el => {
      el.addEventListener('click', () => { if (!el.classList.contains('desab')) this.escolher(el); });
      el.addEventListener('mousemove', () => { const i = $$('.combo-op:not(.desab)', lista).indexOf(el); if (i !== this.foco) { this.foco = i; this.marcarFoco(false); } });
    });
    if (inicial) {
      const i = $$('.combo-op:not(.desab)', lista).findIndex(e => e.classList.contains('sel'));
      this.foco = i;
    }
    if (partes.length && this.foco < 0) this.foco = 0;
    this.marcarFoco();
  }

  destacar(txt, termo) {
    txt = String(txt ?? '');
    if (!termo) return esc(txt);
    const i = norm(txt).indexOf(termo);
    if (i < 0) return esc(txt);
    return esc(txt.slice(0, i)) + '<mark>' + esc(txt.slice(i, i + termo.length)) + '</mark>' + esc(txt.slice(i + termo.length));
  }

  marcarFoco(rolar = true) {
    const itens = $$('.combo-op:not(.desab)', this.pop);
    itens.forEach((el, i) => el.classList.toggle('foco', i === this.foco));
    if (rolar) itens[this.foco]?.scrollIntoView({ block: 'nearest' });
  }

  escolher(el, focar = true) {
    const v = el.dataset.livre ? this.busca.value.trim() : el.dataset.v;
    const op = this.lista().find(o => String(o.valor) === v);
    this.fechar();
    this.definir(op ? op.valor : v);
    if (focar) this.campo.focus();
  }

  fechar() {
    if (!this.pop) return;
    this.pop.remove(); this.pop = null;
    Combo.abertos.delete(this);
    this.el.classList.remove('aberto');
    this.campo.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', this._fora, true);
    window.removeEventListener('scroll', this._rolar, true);
    window.removeEventListener('resize', this._rolar);
  }

  focar() { this.campo.focus(); }
}
