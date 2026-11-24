// Peças de tela usadas em vários lugares.
import { html, montar, $, $$, fmt } from './util.js';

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
