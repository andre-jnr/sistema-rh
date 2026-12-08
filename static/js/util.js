/* Utilitários compartilhados: DOM, formatação, API, máscaras, modais, toasts. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const digitos = s => String(s ?? '').replace(/\D/g, '');
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const hojeISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const digitando = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.classList?.contains('combo-campo'));

/* ---------------------------------------------------------------- ícones */
const ICONES = {
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  pessoas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  dep: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
  cargo: '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  filial: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  teclado: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  seta: '<path d="m6 9 6 6 6-6"/>',
  voltar: '<path d="m15 18-6-6 6-6"/>',
  dir: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  transferir: '<path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/>',
  subir: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  pausa: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<path d="m6 3 14 9-14 9V3z"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  mais3: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  lixo: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  olho: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  alerta: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  bolo: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3M12 8v3M17 8v3"/><path d="M7 4h.01M12 4h.01M17 4h.01"/>',
  relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  saude: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  aviso: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  livro: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  estrela: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  bandeira: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  mapa: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  telefone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  whats: '<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 10c0 3 2 5 5 5l1-1.5-2-1-1 .7c-1-.4-1.8-1.2-2.2-2.2l.7-1-1-2z"/>',
  banco: '<path d="M3 21h18M4 18h16M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 3l9 5H3z"/>',
  dependentes: '<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 21v-1a6 6 0 0 1 12 0v1"/><path d="M15 21v-1a4 4 0 0 1 6-3.4"/>',
  tempo: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  maleta: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  dinheiro: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  copiar: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  planilha: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8M10 9H8"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  grafico: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx="1"/><rect x="12" y="8" width="3" height="10" rx="1"/><rect x="17" y="5" width="3" height="13" rx="1"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  imagem: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
};
function ic(nome, cls = '') { return `<svg class="ic ${cls}" viewBox="0 0 24 24">${ICONES[nome] || ''}</svg>`; }
function hidratarIcones(raiz = document) { $$('i[data-i]', raiz).forEach(i => { i.outerHTML = ic(i.dataset.i); }); }

/* ---------------------------------------------------------------- formatação */
const fmt = {
  data(iso) { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : iso; },
  dataCurta(iso) { if (!iso) return '—'; const [, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}`; },
  moeda(v) { if (v === null || v === undefined || v === '') return '—'; return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); },
  num(v, c = 0) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }); },
  idade(iso) {
    if (!iso) return null; const n = new Date(iso + 'T12:00:00'), h = new Date();
    let a = h.getFullYear() - n.getFullYear(); const m = h.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && h.getDate() < n.getDate())) a--; return a;
  },
  tempoCasa(iso, ate) {
    if (!iso) return '—';
    const i = new Date(iso + 'T12:00:00'), f = ate ? new Date(ate + 'T12:00:00') : new Date();
    let meses = (f.getFullYear() - i.getFullYear()) * 12 + f.getMonth() - i.getMonth();
    if (f.getDate() < i.getDate()) meses--;
    if (meses < 1) { const d = Math.max(0, Math.round((f - i) / 864e5)); return `${d} dia${d === 1 ? '' : 's'}`; }
    const a = Math.floor(meses / 12), m = meses % 12, p = [];
    if (a) p.push(`${a} ano${a > 1 ? 's' : ''}`); if (m) p.push(`${m} ${m > 1 ? 'meses' : 'mês'}`);
    return p.join(' e ');
  },
  dias(iso) { if (!iso) return null; return Math.round((new Date(iso + 'T12:00:00') - new Date(hojeISO() + 'T12:00:00')) / 864e5); },
  relativo(iso) {
    const d = fmt.dias(iso); if (d === null) return '';
    if (d === 0) return 'hoje'; if (d === 1) return 'amanhã'; if (d === -1) return 'ontem';
    return d > 0 ? `em ${d} dias` : `há ${-d} dias`;
  },
  bytes(n) { if (!n) return ''; if (n < 1024) return n + ' B'; if (n < 1048576) return Math.round(n / 1024) + ' KB'; return (n / 1048576).toFixed(1).replace('.', ',') + ' MB'; },
};

/* ---------------------------------------------------------------- avatar */
const CORES_AVATAR = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#64748b'];
function iniciais(nome) { const p = String(nome || '?').trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
function corDe(txt) { let h = 0; for (const c of String(txt)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CORES_AVATAR[h % CORES_AVATAR.length]; }
const urlFoto = foto => foto ? `/api/fotos/${encodeURIComponent(foto)}` : null;
function avatar(nome, cls = '', foto = null) {
  if (foto) return `<span class="avatar ${cls} com-foto"><img src="${urlFoto(foto)}" alt="" loading="lazy"></span>`;
  return `<span class="avatar ${cls}" style="background:${corDe(nome)}">${esc(iniciais(nome))}</span>`;
}
/* avatar a partir do id, usando a foto que estiver no cadastro */
function avatarDe(id, nome, cls = '') { return avatar(nome, cls, Ref.func(id)?.foto); }
const STATUS_ROT = { ativo: 'Ativo', afastado: 'Afastado', desligado: 'Desligado', desativado: 'Desativado' };
function chipStatus(s) { return `<span class="chip ponto ${s}">${STATUS_ROT[s] || s}</span>`; }

/* ---------------------------------------------------------------- API */
async function api(url, opts = {}) {
  const o = { method: opts.method || 'GET', headers: {} };
  if (opts.body instanceof FormData) o.body = opts.body;
  else if (opts.body !== undefined) { o.body = JSON.stringify(opts.body); o.headers['Content-Type'] = 'application/json'; }
  let r;
  try { r = await fetch(url, o); } catch { throw new Error('Sem conexão com o servidor.'); }
  let dados = null; try { dados = await r.json(); } catch { /* sem corpo */ }
  if (r.status === 401 && !url.startsWith('/api/auth/')) { Login?.expirou?.(); throw new Error(dados?.erro || 'Sessão expirada.'); }
  if (!r.ok) throw new Error(dados?.erro || `Erro ${r.status}`);
  return dados;
}
api.get = u => api(u);
api.post = (u, b) => api(u, { method: 'POST', body: b ?? {} });
api.put = (u, b) => api(u, { method: 'PUT', body: b ?? {} });
api.del = u => api(u, { method: 'DELETE' });

/* ---------------------------------------------------------------- toast */
function toast(msg, tipo = 'ok', { acao, aoAcao, ms = 3200 } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = `${ic(tipo === 'erro' ? 'alerta' : tipo === 'aviso' ? 'info' : 'check')}<span>${esc(msg)}</span>${acao ? `<button>${esc(acao)}</button>` : ''}`;
  $('#toasts').append(el);
  const sair = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 180); };
  if (acao) el.querySelector('button').onclick = () => { aoAcao?.(); sair(); };
  setTimeout(sair, tipo === 'erro' ? 5500 : ms);
}
const falha = e => toast(e?.message || String(e), 'erro');

/* ---------------------------------------------------------------- modal */
const pilhaModais = [];
/* Trava todos os campos de um trecho da tela (usado no modo somente visualização). */
function travarEdicao(el) {
  $$('input, textarea', el).forEach(i => { if (i.type === 'file') i.closest('.fld, div').style.display = 'none'; else { i.readOnly = true; if (i.type === 'date' || i.type === 'color' || i.type === 'range' || i.type === 'checkbox') i.disabled = true; } });
  $$('button:not([data-ver])', el).forEach(b => { b.disabled = true; });
  $$('.combo', el).forEach(c => c.combo?.setDesabilitado(true));
  el.classList.add('travado');
}

/* edita: 'editar' | 'filiais' — sem a permissão, o modal abre só para consulta. */
function modal({ titulo, sub, corpo = '', tam = '', botoes = [], esquerda = [], aoFechar, classe = '', semCab = false, edita = null }) {
  const leitura = edita && !Perm.tem(edita);
  if (leitura) {
    botoes = [...botoes.filter(b => b?.sempre), { texto: 'Fechar', classe: 'btn-fantasma' }];
    esquerda = esquerda.filter(b => b?.sempre);
    sub = `${sub ? sub + ' · ' : ''}<span class="chip">${ic('olho')}Somente visualização</span>`;
  }
  botoes = botoes.filter(Boolean); esquerda = esquerda.filter(Boolean);
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `
    <div class="modal ${tam} ${classe}" role="dialog" aria-modal="true">
      ${semCab ? '' : `<div class="modal-cab"><div style="flex:1"><h2>${esc(titulo)}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
        <button class="btn btn-fantasma btn-p btn-icone" data-fechar title="Fechar (Esc)">${ic('x')}</button></div>`}
      <div class="modal-corpo"></div>
      ${botoes.length || esquerda.length ? '<div class="modal-rodape"><div class="esq"></div></div>' : ''}
    </div>`;
  const corpoEl = $('.modal-corpo', fundo);
  if (semCab) corpoEl.remove();
  else if (typeof corpo === 'string') corpoEl.innerHTML = corpo; else corpoEl.append(corpo);
  const m = { el: fundo, corpo: corpoEl, fechado: false };
  const rod = $('.modal-rodape', fundo);
  const mkBtn = b => {
    const bt = document.createElement('button');
    bt.className = `btn ${b.classe || ''}`;
    bt.innerHTML = `${b.icone ? ic(b.icone) : ''}${esc(b.texto)}${b.kbd ? ` <kbd>${b.kbd}</kbd>` : ''}`;
    if (b.primario) bt.dataset.primario = '1';
    bt.onclick = async () => {
      if (bt.disabled) return;
      bt.disabled = true;
      try { const r = await b.acao?.(m); if (r !== false && b.fecha !== false) m.fechar(); }
      catch (e) { falha(e); }
      finally { bt.disabled = false; }
    };
    return bt;
  };
  esquerda.forEach(b => $('.esq', rod).append(mkBtn(b)));
  botoes.forEach(b => rod.append(mkBtn(b)));
  m.fechar = () => {
    if (m.fechado) return; m.fechado = true;
    fundo.remove(); pilhaModais.splice(pilhaModais.indexOf(m), 1);
    Combo.fecharTodos(); aoFechar?.();
    m.focoAnterior?.focus?.();
  };
  m.primario = () => $('[data-primario]', fundo)?.click();
  m.focoAnterior = document.activeElement;
  fundo.addEventListener('mousedown', e => { if (e.target === fundo) m.fechar(); });
  $$('[data-fechar]', fundo).forEach(b => b.onclick = () => m.fechar());
  document.body.append(fundo);
  pilhaModais.push(m);
  hidratarIcones(fundo);
  if (leitura && !semCab) travarEdicao(corpoEl);
  setTimeout(() => {
    const alvo = $('[autofocus]', fundo) || $('input:not([type=hidden]):not([readonly]), textarea, .combo-campo', corpoEl);
    alvo?.focus();
  }, 30);
  return m;
}
const modalTopo = () => pilhaModais[pilhaModais.length - 1];

function confirmar(msg, { titulo = 'Confirmar', ok = 'Confirmar', perigo = false, detalhe = '' } = {}) {
  return new Promise(res => {
    let resp = false;
    modal({
      titulo, tam: 'p',
      corpo: `<p style="margin:0">${msg}</p>${detalhe ? `<p class="mudo pequeno" style="margin:8px 0 0">${detalhe}</p>` : ''}`,
      botoes: [
        { texto: 'Cancelar', classe: 'btn-fantasma' },
        { texto: ok, classe: perigo ? 'btn-perigo-cheio' : 'btn-primario', primario: true, acao: () => { resp = true; } },
      ],
      aoFechar: () => res(resp),
    });
    setTimeout(() => $('[data-primario]', modalTopo().el)?.focus(), 40);
  });
}

/* menu suspenso de ações (⋯) */
function menuPop(ancora, itens) {
  $$('.menu-pop').forEach(m => m.remove());
  const el = document.createElement('div');
  el.className = 'menu-pop';
  itens.forEach(it => {
    if (it === '-') { el.append(document.createElement('hr')); return; }
    if (!it) return;
    const b = document.createElement('button');
    b.className = it.perigo ? 'perigo' : '';
    b.innerHTML = `${ic(it.icone || 'dir')}<span>${esc(it.texto)}</span>`;
    b.onclick = e => { e.stopPropagation(); el.remove(); it.acao(); };
    el.append(b);
  });
  document.body.append(el);
  const r = ancora.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
  el.style.top = (r.bottom + h + 6 > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
  setTimeout(() => {
    const fechar = e => { if (!el.contains(e.target)) { el.remove(); document.removeEventListener('mousedown', fechar); } };
    document.addEventListener('mousedown', fechar);
  });
}

/* ---------------------------------------------------------------- máscaras */
const MASCARAS = {
  cpf: v => { v = digitos(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); },
  cnpj: v => { v = digitos(v).slice(0, 14); return v.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'); },
  cep: v => { v = digitos(v).slice(0, 8); return v.replace(/(\d{5})(\d)/, '$1-$2'); },
  tel: v => {
    v = digitos(v).slice(0, 11);
    if (v.length <= 2) return v.length ? `(${v}` : '';
    if (v.length <= 6) return `(${v.slice(0, 2)}) ${v.slice(2)}`;
    if (v.length <= 10) return `(${v.slice(0, 2)}) ${v.slice(2, 6)}-${v.slice(6)}`;
    return `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
  },
  cbo: v => { v = digitos(v).slice(0, 6); return v.replace(/(\d{4})(\d)/, '$1-$2'); },
  pis: v => { v = digitos(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{5})(\d)/, '$1.$2.$3').replace(/(\d{5})\.(\d{2})(\d)/, '$1.$2-$3'); },
  uf: v => String(v).replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase(),
};
function aplicarMascara(input, tipo) {
  const f = MASCARAS[tipo]; if (!f) return;
  input.addEventListener('input', () => {
    const fim = input.selectionStart === input.value.length;
    input.value = f(input.value);
    if (fim) input.setSelectionRange(input.value.length, input.value.length);
  });
  if (input.value) input.value = f(input.value);
}
/* dinheiro: digita só números, preenche da direita (centavos) */
function campoMoeda(input) {
  const mostrar = n => n === null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  input.valorNumero = () => { const d = digitos(input.value); return d ? Number(d) / 100 : null; };
  input.definir = v => { input.value = (v === null || v === undefined || v === '') ? '' : mostrar(Number(v)); };
  input.addEventListener('input', () => { const n = input.valorNumero(); input.value = n === null ? '' : mostrar(n); });
}

function cpfValido(cpf) {
  const d = digitos(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (const n of [9, 10]) {
    let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    if ((s * 10) % 11 % 10 !== Number(d[n])) return false;
  }
  return true;
}

/* ---------------------------------------------------------------- nomes parecidos */
function levenshtein(a, b) {
  if (a === b) return 0;
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = v[0]; v[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = v[j];
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return v[b.length];
}
const PALAVRAS_VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o']);
function chaveNome(s) { return norm(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(p => p && !PALAVRAS_VAZIAS.has(p)).join(' '); }
/** Lista itens com nome igual ou parecido (acentos, plural, erro de digitação, um contido no outro). */
function nomesParecidos(nome, lista, ignorarId) {
  const n = chaveNome(nome);
  if (n.length < 3) return [];
  const sing = s => s.split(' ').map(p => p.replace(/(oes|aes|ais|eis|s)$/, '')).join(' ');
  return lista.filter(x => x.id !== ignorarId).map(x => {
    const m = chaveNome(x.nome);
    if (!m) return null;
    if (m === n) return { ...x, grau: 'igual' };
    if (sing(m) === sing(n)) return { ...x, grau: 'parecido' };
    const sim = 1 - levenshtein(n, m) / Math.max(n.length, m.length);
    const contido = Math.min(n.length, m.length) >= 4 && (m.includes(n) || n.includes(m));
    return (sim >= 0.72 || contido) ? { ...x, grau: 'parecido', sim } : null;
  }).filter(Boolean).sort((a, b) => (a.grau === 'igual' ? -1 : 0) - (b.grau === 'igual' ? -1 : 0) || (b.sim || 1) - (a.sim || 1));
}

/* ---------------------------------------------------------------- CSV */
function baixarCSV(nome, colunas, linhas) {
  const q = v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const txt = [colunas.map(c => q(c.t)).join(';'), ...linhas.map(l => colunas.map(c => q(c.v(l))).join(';'))].join('\r\n');
  const blob = new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
