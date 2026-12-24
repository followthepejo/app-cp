// Lançar: um valor só, dividido sozinho entre os destinos.
import { html, montar, $, $$, fmt, lerCentavos, mesDe, mesMedio, nomeMes, somarMes, dataValida, AVISO_DATA } from '../util.js';
import { aviso, chips, janela, ponto } from '../ui.js';
import { dividir, mesCheio } from '../regras/divisao.js';
import { atrasos, participa } from '../regras/planos.js';

export const titulo = 'Lançar';
const branco = (ctx) => ({ quem: ctx.lig.pessoaId, valor: '', data: ctx.hoje, dia: ctx.hoje, mesRef: null, modo: '', manual: null, obs: '' });
let rascunho = null; let pedido = null;

export function pintar(el, ctx) {
  rascunho ??= branco(ctx);
  // "Lançar para Fulano" vale uma vez; e o rascunho não fica com a data de ontem
  if (ctx.params?.quem && ctx.params !== pedido) { pedido = ctx.params; rascunho.quem = ctx.params.quem; rascunho.manual = null; }
  if (rascunho.data === rascunho.dia && rascunho.dia !== ctx.hoje) rascunho.data = rascunho.dia = ctx.hoje;
  formulario(el, ctx, rascunho, {
    titulo: ctx.lateral,
    aoSalvar(campos) {
      const r = ctx.loja.criar('lancamento', { ...campos, origem: '' });
      rascunho = { ...branco(ctx), quem: campos.pessoaId };
      aviso(`Salvo: ${ctx.nome(campos.pessoaId)}, ${fmt(campos.total)}`, () => ctx.loja.apagar(r.id));
      if (ctx.lateral) pintar(el, ctx); else ctx.ir('inicio');
    },
  });
}
export function atualizar(el) { el.atualizarForm?.(); }

const doRegistro = (l) => ({ quem: l.pessoaId, valor: fmt(l.total), data: l.data, mesRef: l.mesRef, modo: '', manual: Object.fromEntries(l.partes.map((p) => [p.destinoId, p.valor])), obs: l.obs || '' });
export function editar(ctx, id) {
  const l = ctx.loja.reg(id);
  janela('Editar lançamento', '', (d, fechar) => formulario($('.corpo', d), ctx, doRegistro(l), { id, aoSalvar(c) { fechar(); ctx.loja.editar(id, c); aviso('Alterado'); } }));
}
export function duplicar(ctx, id) {
  const l = ctx.loja.reg(id);
  janela('Novo lançamento', '', (d, fechar) => formulario($('.corpo', d), ctx, { ...doRegistro(l), data: ctx.hoje, mesRef: null }, { aoSalvar(c) { fechar(); ctx.loja.criar('lancamento', { ...c, origem: '' }); aviso('Salvo'); } }));
}

function formulario(el, ctx, r, { id = null, titulo: comTitulo = false, aoSalvar }) {
  const pessoas = ctx.dados.pessoas.filter((p) => !p.arquivada || p.id === r.quem);
  let ultimoMes = r.mesRef || mesDe(r.data);
  const mesAtual = () => { if (r.mesRef) ultimoMes = r.mesRef; else if (dataValida(r.data)) ultimoMes = mesDe(r.data); return ultimoMes; };
  const meses = [...new Set([mesAtual(), ...Array.from({ length: 19 }, (_, i) => somarMes(mesAtual(), i - 6))])].sort();
  const opcoes = ctx.dados.destinos.filter((d) => !d.arquivado);
  montar(el, html`${comTitulo && html`<h2 class="lado-titulo">Lançar</h2>`}<div class="form">
    ${chips(pessoas.map((p) => [p.id, p.nome]), r.quem, 'quem')}
    <label>Quanto enviou<input class="grande" id="valor" inputmode="numeric" data-moeda autocomplete="off" placeholder="0,00" value="${r.valor}"></label>
    <div class="duas"><label>Data<input type="date" id="data" value="${r.data}"></label>
      <label>Mês de referência<select id="mesRef">${meses.map((m) => html`<option value="${m}"${m === mesAtual() && html` selected`}>${mesMedio(m)}</option>`)}</select></label></div>
    <label>Para onde<select id="modo"><option value="">Dividir entre os destinos</option>${opcoes.map((d) => html`<option value="${d.id}"${d.id === r.modo && html` selected`}>Só ${d.nome}</option>`)}</select></label>
    <div id="partes" class="bl"></div><div id="abertos"></div>
    <label>Observação<input id="obs" autocomplete="off" maxlength="200" value="${r.obs}"></label>
    <button type="button" class="prim" id="salvar">Salvar</button>${!id && html`<button type="button" class="sec" id="cheio">Mês cheio</button>`}</div>`);
  const q = (s) => $(s, el);

  const total = () => lerCentavos(r.valor);
  function partes() {
    const t = total() ?? 0;
    if (r.modo) return { [r.modo]: t };
    if (r.manual) return r.manual;
    return Object.fromEntries(dividir(ctx.dados, r.quem, mesAtual(), t, id).map((p) => [p.destinoId, p.valor]));
  }
  function visiveis(ps) {
    if (r.modo) return ctx.dados.destinos.filter((d) => d.id === r.modo);
    return ctx.dados.destinos.filter((d) => ps[d.id] || (!d.arquivado && participa(d, r.quem))).sort((a, b) => a.ordemDivisao - b.ordemDivisao);
  }
  function pintaPartes() {
    const ps = partes();
    montar(q('#partes'), html`<h3>Para onde vai</h3>${visiveis(ps).map((d) => html`<label class="parte">${ponto(d)}<input data-parte="${d.id}" inputmode="numeric" data-moeda autocomplete="off" value="${fmt(ps[d.id] || 0)}"${!!r.modo && html` readonly`}></label>`)}<p id="conta" class="avs"></p><button type="button" class="sec" id="redividir">Dividir de novo</button>`);
    q('#redividir').onclick = () => { r.manual = null; pintaPartes(); };
    const at = atrasos(ctx.dados, r.quem, mesAtual()); const ms = [...new Set(at.map((a) => a.mes))];
    montar(q('#abertos'), ms.length ? html`<p class="avs">Em aberto: ${ms.slice(0, 6).map((m, i) => html`${i > 0 && ', '}${nomeMes(m)}`)}${ms.length > 6 && ` e mais ${ms.length - 6}`}. Se for pagamento de um desses meses, troque o mês de referência.</p>` : '');
    conferir();
  }
  function conferir() {
    const t = total(); let soma = 0; let invalida = false;
    for (const i of $$('[data-parte]', el)) { const v = i.value.trim() === '' ? 0 : lerCentavos(i.value); if (v === null) invalida = true; else soma += v; }
    const msg = r.valor.trim() && t === null ? 'Escreva o valor assim: 390,00' : invalida ? 'Há um valor da divisão que não dá para ler.' : t && soma !== t ? `${soma < t ? 'Faltam' : 'Sobram'} ${fmt(Math.abs(t - soma))} na divisão.` : r.data && !dataValida(r.data) ? AVISO_DATA : t && !r.data ? 'Escolha a data.' : '';
    q('#conta').textContent = msg; q('#conta').hidden = !msg;
    q('#salvar').disabled = !t || soma !== t || invalida || !r.quem || !dataValida(r.data);
    q('#redividir').hidden = !r.manual;
  }
  // O que está na tela é o que vale.
  const lerPartes = () => Object.fromEntries($$('[data-parte]', el).map((i) => [i.dataset.parte, lerCentavos(i.value) ?? 0]));
  // Uma divisão feita à mão (ou de um lançamento já salvo) não é refeita sozinha: só com "Dividir de novo".
  function mudouTotal() {
    const t = total(); const usados = r.manual ? Object.entries(r.manual).filter(([, v]) => v > 0) : [];
    if (t && usados.length === 1) r.manual = { [usados[0][0]]: t };
    pintaPartes();
  }

  el.onclick = (e) => {
    const b = e.target.closest('[data-quem]');
    if (!b) return;
    r.quem = b.dataset.quem; for (const x of $$('[data-quem]', el)) x.setAttribute('aria-pressed', String(x === b));
    pintaPartes();
  };
  el.oninput = (e) => {
    const t = e.target;
    if (t.id === 'valor') { r.valor = t.value; mudouTotal(); }
    if (t.id === 'obs') r.obs = t.value;
    if (t.dataset.parte) conferir();
  };
  el.onchange = (e) => {
    const t = e.target;
    if (t.id === 'data') {
      r.data = t.value;
      if (!dataValida(r.data)) conferir();
      else if (r.mesRef || id) conferir();
      else { const m = mesDe(t.value); if (![...q('#mesRef').options].some((o) => o.value === m)) q('#mesRef').append(new Option(mesMedio(m), m)); q('#mesRef').value = m; pintaPartes(); }
    }
    if (t.id === 'mesRef') { r.mesRef = t.value; pintaPartes(); }
    if (t.id === 'modo') { r.modo = t.value; r.manual = null; pintaPartes(); }
    if (t.dataset.parte) { r.manual = lerPartes(); conferir(); }
  };
  q('#salvar').onclick = () => {
    const ps = Object.entries(lerPartes()).filter(([, v]) => v > 0).map(([destinoId, valor]) => ({ destinoId, valor }));
    const t = total();
    conferir();
    if (q('#salvar').disabled || !t || ps.reduce((a, p) => a + p.valor, 0) !== t) return;
    aoSalvar({ pessoaId: r.quem, data: r.data, mesRef: mesAtual(), total: t, partes: ps, obs: r.obs.trim() });
  };
  if (q('#cheio')) q('#cheio').onclick = () => { r.modo = ''; q('#modo').value = ''; r.valor = fmt(mesCheio(ctx.dados, r.quem, mesAtual())); q('#valor').value = r.valor; r.manual = null; pintaPartes(); };
  // novidade do outro aparelho: não mexe se a pessoa está preenchendo
  el.atualizarForm = () => { if (!el.contains(document.activeElement) || !document.activeElement.matches('input, select')) pintaPartes(); };
  pintaPartes();
}
