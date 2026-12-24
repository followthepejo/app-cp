// Utilidades: dinheiro em centavos inteiros, datas locais e HTML seguro.

const MAPA = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => MAPA[c]);

class Cru { constructor(s) { this.s = s; } toString() { return this.s; } }
export const cru = (s) => new Cru(String(s));
function render(v) {
  if (v instanceof Cru) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === false || v === true || v == null) return '';
  return esc(v);
}
// html`<p>${valor}</p>` escapa os valores; listas são juntadas; cru() passa direto.
export function html(partes, ...vals) {
  let out = partes[0];
  vals.forEach((v, i) => { out += render(v) + partes[i + 1]; });
  return cru(out);
}

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
// Larguras vêm de data-*: a política de segurança do site não aceita estilo dentro do HTML.
export function montar(el, conteudo) {
  el.innerHTML = String(conteudo);
  for (const x of el.querySelectorAll('[data-larg]')) x.style.width = `${x.dataset.larg}%`;
  for (const x of el.querySelectorAll('[data-peso]')) x.style.flex = x.dataset.peso;
}

// "1.234,56", "390", "390,5", "390.00", "R$ 12,30" -> centavos. Qualquer outra coisa -> null.
export function lerCentavos(txt) {
  const s = String(txt ?? '').replace(/R\$|\s/g, '');
  let n;
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+(,\d{1,2})?$/.test(s)) n = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d{2}$/.test(s)) n = s;
  else return null;
  const c = Math.round(Number(n) * 100);
  return Number.isSafeInteger(c) ? c : null;
}
export function fmt(c) {
  const a = Math.abs(c);
  return `${c < 0 ? '-' : ''}${String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, '.')},${String(a % 100).padStart(2, '0')}`;
}

// Digitar dinheiro como em máquina de cartão: 1 -> 0,01; 1234 -> 12,34; 123456 -> 1.234,56.
export function formatarDigitos(txt) {
  const dig = String(txt ?? '').replace(/\D/g, '').slice(0, 11);
  return dig ? fmt(Number(dig)) : '';
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const dd = (n) => String(n).padStart(2, '0');
export const hojeISO = (d = new Date()) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
export const mesDe = (iso) => String(iso).slice(0, 7);
export function somarMes(mes, n) {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return `${String(Math.floor(t / 12)).padStart(4, '0')}-${dd((t % 12) + 1)}`;
}
// Um ano digitado errado (0026, 9202) não vira lançamento perdido num mês que não existe.
const ANO_MIN = 2024; const ANO_MAX = 2035;
export const AVISO_DATA = `Confira a data: o ano precisa estar entre ${ANO_MIN} e ${ANO_MAX}.`;
export const mesValido = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') && Number(m.slice(0, 4)) >= ANO_MIN && Number(m.slice(0, 4)) <= ANO_MAX;
export function dataValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '') || !mesValido(iso.slice(0, 7))) return false;
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}
export const nomeMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
export const mesMedio = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3).toLowerCase()}/${mes.slice(0, 4)}`;
export const mesCurto = (mes) => `${mes.slice(5, 7)}/${mes.slice(2, 4)}`;
export const dataBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export const dataCurta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
export const novoId = () => [...globalThis.crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
