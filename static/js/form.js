/* Monta formulários a partir de uma lista de campos.
 *
 * Campo: { n: nome, l: rótulo, t: tipo, w: largura (1–12, padrão 4), req, ph, dica, dicaFn(valores, form),
 *          opcoes, livre, ro, acao: { texto, icone, fn }, validar(valor, valores), aoMudar(valor, form), attrs }
 * Tipos: texto, email, data, numero, area, combo, seg, moeda, cpf, cnpj, cep, tel, cbo, pis, uf, cor, arquivo,
 *        fixo (somente leitura com botão de ação), titulo (separador), html (conteúdo livre).
 */
const CORES_DEP = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#14b8a6', '#0ea5e9', '#3b82f6', '#64748b'];

function montarForm(campos, valores = {}, opcoes = {}) {
  const el = document.createElement('div');
  el.className = 'grade';
  const ctl = {};
  const form = { el, ctl, campos, valoresIniciais: { ...valores } };

  for (const c of campos) {
    if (c.t === 'titulo') { el.insertAdjacentHTML('beforeend', `<div class="secao-titulo">${esc(c.l)}</div>`); continue; }
    if (c.t === 'html') { const d = document.createElement('div'); d.className = `w-${c.w || 12}`; d.innerHTML = c.html || ''; if (c.n) d.dataset.n = c.n; el.append(d); if (c.n) ctl[c.n] = { el: d, c, get: () => undefined, set() {} }; continue; }
    const semLabel = ['combo', 'seg', 'cor', 'fixo', 'arquivo'].includes(c.t);
    const wrap = document.createElement(semLabel ? 'div' : 'label');
    wrap.className = `fld w-${c.w || 4}`;
    wrap.dataset.n = c.n;
    if (c.t === 'combo') wrap.addEventListener('click', e => { if (e.target.classList.contains('rotulo')) cx?.focar?.(); });
    wrap.innerHTML = `<span class="rotulo">${esc(c.l || '')}${c.req ? '<span class="req">*</span>' : ''}</span>`;
    const v0 = valores[c.n] ?? c.padrao ?? null;
    let cx;
    switch (c.t) {
      case 'combo': {
        const div = document.createElement('div');
        wrap.append(div);
        const combo = new Combo(div, { opcoes: c.opcoes, valor: v0, livre: c.livre, placeholder: c.ph || 'Selecione…', vazio: c.vazio !== false, desabilitado: c.ro,
          aoMudar: v => c.aoMudar?.(v, form) });
        cx = { combo, get: () => combo.value, set: v => { combo.value = v; }, focar: () => combo.focar() };
        break;
      }
      case 'seg': {
        const div = document.createElement('div');
        div.className = 'seg';
        let atual = v0;
        const ops = (typeof c.opcoes === 'function' ? c.opcoes() : c.opcoes).map(o => typeof o === 'object' ? o : { valor: o, rotulo: o });
        div.innerHTML = ops.map(o => `<button type="button" data-v="${esc(o.valor)}">${esc(o.rotulo)}</button>`).join('');
        const marcar = () => $$('button', div).forEach(b => b.classList.toggle('on', b.dataset.v === String(atual ?? '')));
        $$('button', div).forEach(b => b.onclick = () => {
          atual = (c.alternar && atual === b.dataset.v) ? null : b.dataset.v;
          marcar(); c.aoMudar?.(atual, form); div.dispatchEvent(new Event('change', { bubbles: true }));
        });
        marcar();
        wrap.append(div);
        cx = { get: () => atual, set: v => { atual = v ?? null; marcar(); }, focar: () => $('button', div)?.focus() };
        break;
      }
      case 'cor': {
        const div = document.createElement('div');
        div.className = 'cores';
        let atual = v0 || CORES_DEP[0];
        div.innerHTML = CORES_DEP.map(cor => `<button type="button" class="cor-op" data-c="${cor}" style="background:${cor}" title="${cor}"></button>`).join('')
          + `<input type="color" title="Outra cor">`;
        const inp = $('input', div);
        const marcar = () => { $$('.cor-op', div).forEach(b => b.classList.toggle('on', b.dataset.c.toLowerCase() === atual.toLowerCase())); inp.value = atual; };
        $$('.cor-op', div).forEach(b => b.onclick = () => { atual = b.dataset.c; marcar(); div.dispatchEvent(new Event('change', { bubbles: true })); });
        inp.oninput = () => { atual = inp.value; marcar(); };
        marcar();
        wrap.append(div);
        cx = { get: () => atual, set: v => { atual = v || CORES_DEP[0]; marcar(); } };
        break;
      }
      case 'area': {
        const ta = document.createElement('textarea');
        ta.name = c.n; ta.value = v0 ?? ''; if (c.ph) ta.placeholder = c.ph; if (c.linhas) ta.rows = c.linhas;
        wrap.append(ta);
        cx = { input: ta, get: () => ta.value.trim() || null, set: v => { ta.value = v ?? ''; }, focar: () => ta.focus() };
        break;
      }
      case 'fixo': {
        const div = document.createElement('div');
        div.className = 'valor-fixo';
        const exibir = v => (c.exibir ? c.exibir(v, valores) : esc(v ?? '—'));
        div.innerHTML = `<span>${exibir(v0)}</span>`;
        if (c.acao) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'btn btn-p btn-fantasma';
          b.innerHTML = `${c.acao.icone ? ic(c.acao.icone) : ''}${esc(c.acao.texto)}`;
          b.onclick = e => { e.preventDefault(); c.acao.fn(); };
          div.append(b);
        }
        wrap.append(div);
        let atual = v0;
        cx = { get: () => atual, set: v => { atual = v; $('span', div).innerHTML = exibir(v); }, fixo: true };
        break;
      }
      case 'arquivo': {
        const div = document.createElement('div');
        let docId = valores.documento_id || null, nomeDoc = valores.documento_nome || null, arq = null;
        const render = () => {
          div.innerHTML = '';
          if (docId && !arq) {
            div.innerHTML = `<div class="valor-fixo"><span>${ic('doc')} ${esc(nomeDoc || 'Anexo')}</span>
              <button type="button" class="btn btn-p btn-fantasma" data-ver>${ic('olho')}Ver</button>
              <button type="button" class="btn btn-p btn-fantasma" data-rem title="Remover vínculo">${ic('x')}</button></div>`;
            $('[data-ver]', div).onclick = () => Docs.ver({ id: docId, nome_original: nomeDoc, mime: valores.documento_mime });
            $('[data-rem]', div).onclick = () => { docId = null; render(); };
          } else {
            div.innerHTML = `<input type="file" ${c.accept ? `accept="${c.accept}"` : ''} class="input" style="padding:6px">`;
            const inp = $('input', div);
            inp.onchange = () => { arq = inp.files[0] || null; };
          }
        };
        render();
        wrap.append(div);
        cx = { get: () => docId, arquivo: () => arq, set() {} };
        break;
      }
      default: {
        const inp = document.createElement('input');
        inp.name = c.n; inp.autocomplete = 'off';
        if (c.ph) inp.placeholder = c.ph;
        if (c.ro) inp.readOnly = true;
        Object.assign(inp, c.attrs || {});
        const tipos = { email: 'email', data: 'date', numero: 'number', senha: 'password' };
        inp.type = tipos[c.t] || 'text';
        if (c.t === 'numero') inp.step = c.passo || 'any';
        if (['cpf', 'cnpj', 'cep', 'tel', 'cbo', 'pis', 'moeda'].includes(c.t)) inp.inputMode = 'numeric';
        if (c.t === 'moeda') {
          campoMoeda(inp); inp.definir(v0); inp.placeholder = c.ph || '0,00';
          cx = { input: inp, get: () => inp.valorNumero(), set: v => inp.definir(v), focar: () => inp.focus() };
        } else {
          inp.value = v0 ?? '';
          if (MASCARAS[c.t]) aplicarMascara(inp, c.t);
          cx = {
            input: inp,
            get: () => { const v = inp.value.trim(); if (c.t === 'numero') return v === '' ? null : Number(v); return v || null; },
            set: v => { inp.value = v ?? ''; if (MASCARAS[c.t] && inp.value) inp.value = MASCARAS[c.t](inp.value); },
            focar: () => inp.focus(),
          };
        }
        if (c.acao) {
          const linha = document.createElement('div');
          linha.className = 'campo-com-acao';
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'btn'; b.title = c.acao.titulo || '';
          b.innerHTML = `${c.acao.icone ? ic(c.acao.icone) : ''}${esc(c.acao.texto || '')}`;
          b.onclick = e => { e.preventDefault(); c.acao.fn(form); };
          linha.append(inp, b);
          wrap.append(linha);
        } else wrap.append(inp);
        if (c.aoMudar) inp.addEventListener(c.t === 'data' ? 'change' : 'input', () => c.aoMudar(cx.get(), form));
        if (c.aoSair) inp.addEventListener('blur', () => c.aoSair(cx.get(), form));
      }
    }
    if (c.dica || c.dicaFn) wrap.insertAdjacentHTML('beforeend', `<span class="dica">${c.dica || ''}</span>`);
    cx.el = wrap; cx.c = c;
    ctl[c.n] = cx;
    el.append(wrap);
  }

  form.get = () => {
    const o = {};
    for (const [n, cx] of Object.entries(ctl)) { const v = cx.get(); if (v !== undefined) o[n] = v; }
    return o;
  };
  form.set = vals => { for (const [n, v] of Object.entries(vals)) ctl[n]?.set(v); form.atualizarDicas(); };
  form.focar = n => { const cx = ctl[n]; if (!cx) return; cx.focar ? cx.focar() : cx.input?.focus(); cx.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  form.atualizarDicas = () => {
    const vals = form.get();
    for (const cx of Object.values(ctl)) {
      if (!cx.c?.dicaFn) continue;
      const r = cx.c.dicaFn(vals, form);
      const d = $('.dica', cx.el);
      if (!d) continue;
      if (r && typeof r === 'object') { d.innerHTML = r.html ?? esc(r.txt); d.className = `dica ${r.tipo || ''}`; }
      else { d.innerHTML = r || cx.c.dica || ''; d.className = 'dica'; }
    }
  };
  form.validar = () => {
    const vals = form.get();
    const erros = [];
    for (const [n, cx] of Object.entries(ctl)) {
      const c = cx.c; if (!c || cx.fixo) continue;
      const v = vals[n];
      let msg = null;
      if (c.req && (v === null || v === undefined || v === '')) msg = 'Campo obrigatório';
      else if (v && c.t === 'cpf' && !cpfValido(v)) msg = 'CPF inválido';
      else if (v && c.t === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) msg = 'E-mail inválido';
      else if (c.validar) msg = c.validar(v, vals) || null;
      $('.msg-erro', cx.el)?.remove();
      cx.el.classList.toggle('invalido', !!msg);
      if (msg) { cx.el.insertAdjacentHTML('beforeend', `<span class="msg-erro">${esc(msg)}</span>`); erros.push({ n, msg, cx }); }
    }
    if (erros.length) form.focar(erros[0].n);
    return erros;
  };
  const limparErro = e => { const f = e.target.closest('.fld'); if (f?.classList.contains('invalido')) { f.classList.remove('invalido'); $('.msg-erro', f)?.remove(); } };
  el.addEventListener('input', e => { limparErro(e); form.atualizarDicas(); opcoes.aoMudar?.(); });
  el.addEventListener('change', e => { limparErro(e); form.atualizarDicas(); opcoes.aoMudar?.(); });
  setTimeout(form.atualizarDicas);
  return form;
}

/* Envia os arquivos escolhidos nos campos "arquivo" e devolve os valores com documento_id. */
async function enviarAnexosDoForm(form, funcionarioId, categoria) {
  const vals = form.get();
  for (const [n, cx] of Object.entries(form.ctl)) {
    if (cx.c?.t !== 'arquivo') continue;
    const arq = cx.arquivo();
    if (!arq) continue;
    const fd = new FormData();
    fd.append('arquivo', arq);
    fd.append('categoria', categoria);
    fd.append('nome', `${categoria} — ${arq.name}`);
    const r = await api(`/api/funcionarios/${funcionarioId}/documentos`, { method: 'POST', body: fd });
    vals[n] = r.id;
  }
  return vals;
}

/* Aviso de nome igual/parecido, usado em departamentos e cargos. */
function avisoParecidos(alvo, nome, lista, ignorarId, oQue) {
  const p = nomesParecidos(nome, lista, ignorarId);
  if (!p.length) { alvo.innerHTML = ''; return p; }
  const igual = p.some(x => x.grau === 'igual');
  alvo.innerHTML = `<div class="aviso-caixa ${igual ? 'perigo' : ''}">${ic('alerta')}<div>
    <b>${igual ? `Já existe ${oQue} com esse nome` : `Existe ${oQue} com nome parecido`}</b> — ${oQue === 'um cargo' ? 'cargos' : 'departamentos'} valem para todas as filiais; confira se não é o mesmo:
    <ul>${p.slice(0, 4).map(x => `<li>${esc(x.nome)}${x.sigla ? ` (${esc(x.sigla)})` : ''}${x.codigo ? ` · ${esc(x.codigo)}` : ''}${x.status === 'desativado' ? ' — <i>desativado</i>' : ''}</li>`).join('')}</ul></div></div>`;
  return p;
}
