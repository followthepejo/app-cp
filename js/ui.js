// Peças de tela usadas em vários lugares.
import { html, montar, $, $$, fmt, formatarDigitos, lerCentavos } from './util.js';

export const cor = (d) => `c${((d?.cor || 1) - 1) % 8 + 1}`;
export const ponto = (d) => html`<span class="pt ${cor(d)}">${d ? d.nome : 'Destino apagado'}</span>`;
export const legenda = (destinos) => html`<div class="legenda">${destinos.map(ponto)}</div>`;
export const chips = (lista, atual, attr) => html`<div class="chips">${lista.map(([v, n]) => html`<button type="button" data-${attr}="${v}" aria-pressed="${String(v === atual)}">${n}</button>`)}</div>`;
export const linha = (rot, val, classe = '') => html`<div class="lin ${classe}"><span>${rot}</span><b class="num">${typeof val === 'number' ? fmt(val) : val}</b></div>`;
export const porcento = (a, b) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
export const segmentos = (partes, total, dica = '') => html`<div class="seg" role="img" aria-label="${dica}" title="${dica}">${partes.map(([c, v]) => v > 0 && html`<i class="${c}" data-larg="${porcento(v, total).toFixed(3)}"></i>`)}<i class="vazio"></i></div>`;

let tempo;
export function aviso(texto, desfazer = null) {
  let el = $('#aviso');
  if (!el) { el = document.createElement('div'); el.id = 'aviso'; el.setAttribute('role', 'status'); document.body.append(el); }
  montar(el, html`<span>${texto}</span>${desfazer && html`<button type="button">Desfazer</button>`}`);
  el.className = 'on';
  if (desfazer) $('button', el).onclick = () => { el.className = ''; desfazer(); };
  clearTimeout(tempo); tempo = setTimeout(() => { el.className = ''; }, desfazer ? 8000 : 3500);
}

// Janela de formulário. aoMontar(dialog, fechar) liga os botões.
export function janela(titulo, conteudo, aoMontar) {
  const d = document.createElement('dialog');
  montar(d, html`<header><h2>${titulo}</h2><button type="button" class="sec" data-fechar>Fechar</button></header><div class="corpo">${conteudo}</div>`);
  document.body.append(d);
  const fechar = () => { d.close(); d.remove(); };
  d.addEventListener('close', () => d.remove());
  $('[data-fechar]', d).onclick = fechar;
  d.showModal();
  aoMontar?.(d, fechar);
  return d;
}
export function confirmar(titulo, texto, acao) {
  return new Promise((ok) => {
    let r = false;
    const d = janela(titulo, html`<p>${texto}</p><button type="button" class="prim perigo" data-sim>${acao}</button>`, (x, fechar) => { $('[data-sim]', x).onclick = () => { r = true; fechar(); }; });
    d.addEventListener('close', () => ok(r));
  });
}
export const erroEm = (el, msg) => { const e = $('#erro', el) || $('#erro'); if (e) e.textContent = msg; };
export async function ocupado(botao, fn) {
  botao.disabled = true;
  try { return await fn(); } finally { if (botao.isConnected) botao.disabled = false; }
}
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); aviso('Copiado'); } catch { aviso('Não deu para copiar. Selecione o texto e copie.'); }
}
export function baixar(nome, dados, tipo) {
  const u = URL.createObjectURL(new Blob([dados], { type: tipo }));
  const a = document.createElement('a'); a.href = u; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export { $, $$ };

// Teclado do PIN (igual ao do Controle Financeiro): 6 pontinhos e teclas redondas.
// O número entra quando o dedo encosta (pointerdown): no iPhone o clique chega atrasado e toques rápidos se perdem.
// aoCompletar(pin) devolve false quando o PIN não serviu: os pontinhos tremem.
const APAGAR = html`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11v12H9l-6-6z"/><path d="M13 10l4 4M17 10l-4 4"/></svg>`;
export function tecladoPin(alvo, aoCompletar) {
  let pin = ''; let preso = false;
  montar(alvo, html`<div class="pin-pontos" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(() => html`<i></i>`)}</div>
    <div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<button type="button" data-n="${n}">${n}</button>`)}<span></span><button type="button" data-n="0">0</button><button type="button" data-n="x" aria-label="Apagar">${APAGAR}</button></div>`);
  const pontos = () => { $$('.pin-pontos i', alvo).forEach((p, i) => p.classList.toggle('cheio', i < pin.length)); alvo.dataset.digitado = String(pin.length); };
  const teclado = $('.teclado', alvo);
  teclado.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) return;
    e.preventDefault();
    digitar(b.dataset.n);
    const r = b.getBoundingClientRect(); const tam = Math.max(r.width, r.height);
    const o = document.createElement('span'); o.className = 'onda';
    Object.assign(o.style, { width: `${tam}px`, height: `${tam}px`, left: `${e.clientX - r.left - tam / 2}px`, top: `${e.clientY - r.top - tam / 2}px` });
    b.append(o); setTimeout(() => o.remove(), 520);
  });
  // clique só vale do teclado físico ou leitor de tela (detail 0): o toque já entrou no pointerdown
  teclado.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b && e.detail === 0) digitar(b.dataset.n); });
  // no PC dá para digitar os números direto
  const tecla = (e) => {
    if (!alvo.isConnected) { document.removeEventListener('keydown', tecla); return; }
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); digitar(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); digitar('x'); }
  };
  document.addEventListener('keydown', tecla);
  async function digitar(n) {
    if (preso) return;
    if (n === 'x') pin = pin.slice(0, -1); else if (pin.length < 6) pin += n;
    navigator.vibrate?.(8);
    pontos();
    if (pin.length < 6) return;
    preso = true; let errou = false;
    try { errou = (await aoCompletar(pin)) === false; } finally {
      preso = false; pin = '';
      if (alvo.isConnected) {
        pontos();
        if (errou) { const pp = $('.pin-pontos', alvo); pp.classList.remove('errou'); void pp.offsetWidth; pp.classList.add('errou'); navigator.vibrate?.([30, 40, 30]); }
      }
    }
  }
  pontos();
}

// Campos de dinheiro (data-moeda), como no Controle Financeiro: digita só números e o ponto e a vírgula aparecem.
export function ligarMoeda() {
  const campo = (e) => (e.target.matches?.('input[data-moeda]') ? e.target : null);
  // captura: formata antes de a tela ler o campo
  document.addEventListener('input', (e) => {
    const el = campo(e);
    if (!el) return;
    const colado = e.inputType === 'insertFromPaste' ? lerCentavos(el.value) : null; // colar "390" é 390,00
    const novo = colado === null ? formatarDigitos(el.value) : fmt(colado);
    el.value = novo === '0,00' && /^delete/.test(e.inputType || '') ? '' : novo; // apagando até o fim, o campo fica vazio
  }, true);
  document.addEventListener('focusin', (e) => {
    const el = campo(e);
    if (!el) return;
    el.dataset.valorInicial = el.value; el.dataset.mudou = '';
    setTimeout(() => { if (document.activeElement === el) el.select(); }, 0);
  });
  // No iPhone, quando o campo é reformatado durante a digitação, o "change" às vezes não vem ao sair: dispara aqui.
  document.addEventListener('change', (e) => { const el = campo(e); if (el) el.dataset.mudou = '1'; }, true);
  document.addEventListener('focusout', (e) => {
    const el = campo(e);
    if (!el || el.dataset.valorInicial === undefined) return;
    const falta = el.value !== el.dataset.valorInicial && !el.dataset.mudou;
    delete el.dataset.valorInicial;
    if (falta) el.dispatchEvent(new Event('change', { bubbles: true }));
  }, true);
}
