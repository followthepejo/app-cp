import { html, montar, $, $$, fmt, lerCentavos, mesCurto, mesMedio, mesValido } from '../util.js';
import { aviso, cor, erroEm, janela, linha, ponto, segmentos } from '../ui.js';
import { mensalidades, pagoTotal } from '../regras/planos.js';
import { cobertura } from '../regras/resumo.js';
import { arrecadado, emMaos, pagoFornecedor } from '../regras/fornecedores.js';
import { pagoPelaCaixinha, saldoAtual, liquido } from '../regras/caixinha.js';
import { botaoVersoes, versoes } from './versoes.js';
import { clicou, secao } from './anexos.js';

export const titulo = 'Destinos';
const FORMAS = { contrato: 'Contrato (valor total e parcelas)', caixinha: 'Caixinha (reserva)', avulso: 'Avulso (sem parcelas)' };
let aberto = null;

// Quanto se paga por mês em cada lugar: a mensalidade de agora em destaque e as próximas mudanças.
function mensal(x, hoje) {
  if (x.forma === 'avulso' || !x.plano.length) return false;
  const ms = mensalidades(x, hoje); const nome = x.forma === 'caixinha' ? 'Aporte por mês' : 'Mensalidade';
  if (!ms.length) return linha(nome, 'Parcelas encerradas');
  const cada = (m) => (m.cada === null ? 'partes diferentes' : `${fmt(m.cada)} por pessoa`);
  const [m, ...outras] = ms; const comecou = m.de <= hoje;
  const periodo = (y) => (y.de === y.ate ? `em ${mesMedio(y.de)}` : `de ${mesMedio(y.de)} a ${mesMedio(y.ate)}`);
  return html`<div class="mensal"><div class="lin"><span>${nome}</span><b class="num">${fmt(m.total)}</b></div><p class="sub">${cada(m)}, ${comecou ? `até ${mesMedio(m.ate)}` : periodo(m)}</p>
    ${outras.map((o) => html`<div class="lin sub"><span>Depois, ${periodo(o)}</span><span class="num">${fmt(o.total)}</span></div><p class="sub">${cada(o)}</p>`)}</div>`;
}

export function pintar(el, ctx) {
  const d = ctx.dados; const ativos = d.destinos.filter((x) => !x.arquivado); const arq = d.destinos.filter((x) => x.arquivado);
  const cartao = (x) => {
    const editar = html`<button type="button" class="sec" data-editar-destino="${x.id}">Editar destino</button>`;
    if (x.forma === 'caixinha') return html`<section class="bl"><div class="lin"><h2>${ponto(x)}</h2><b class="num">${fmt(saldoAtual(d, x.id) ?? liquido(d, x.id))}</b></div>${mensal(x, ctx.mes)}${secao(d, x)}<div class="botoes"><button type="button" class="sec" data-caixinha>Abrir a Caixinha</button>${editar}</div></section>`;
    const c = x.forma === 'contrato' ? cobertura(d, x.id) : null; const px = pagoPelaCaixinha(d, x.id);
    const cx = d.destinos.find((y) => y.quitaId === x.id);
    const participantes = d.pessoas.filter((p) => x.participantes.some((y) => y.pessoaId === p.id) || pagoTotal(d, p.id, x.id));
    return html`<section class="bl"><div class="lin"><h2>${ponto(x)}</h2><b class="num">${c ? fmt(x.total) : fmt(arrecadado(d, x.id))}</b></div>
      ${mensal(x, ctx.mes)}
      ${c && html`${segmentos([[cor(x), c.parcelas], [cor(cx), c.caixinha]], x.total, `Arrecadado ${fmt(c.parcelas)}`)}${linha('Arrecadado', c.parcelas)}${c.caixinha > 0 && linha(`Guardado em ${cx.nome}`, c.caixinha - px)}${px > 0 && linha('Pago pela Caixinha', px)}${linha('Falta', c.falta)}`}
      ${linha('Já pago ao fornecedor', pagoFornecedor(d, x.id) + px)}${linha('Ainda com quem paga', emMaos(d, x.id))}
      <button type="button" class="sec" data-abrir="${x.id}" aria-expanded="${String(aberto === x.id)}">${aberto === x.id ? 'Ocultar detalhes' : 'Ver por pessoa e parcelas'}</button>
      ${aberto === x.id && html`<div class="roda"><table><thead><tr><th>Pessoa</th>${c && html`<th>Total a pagar</th>`}<th>Pagou</th>${c && html`<th>Falta</th>`}</tr></thead><tbody>${participantes.map((p) => { const ct = x.participantes.find((y) => y.pessoaId === p.id)?.cota || 0; const g = pagoTotal(d, p.id, x.id); return html`<tr><td>${p.nome}</td>${c && html`<td>${fmt(ct)}</td>`}<td>${fmt(g)}</td>${c && html`<td>${fmt(Math.max(0, ct - g))}</td>`}</tr>`; })}</tbody></table></div>${x.plano.map((p) => linha(p.de === p.ate ? mesCurto(p.de) : `${mesCurto(p.de)} a ${mesCurto(p.ate)}, por mês`, p.valor))}`}
      ${c && aberto !== x.id && x.participantes.length > 0 && html`<p class="sub">Parte de cada um: ${fmt(Math.round(x.participantes.reduce((a, p) => a + p.cota, 0) / x.participantes.length))}</p>`}
      ${secao(d, x)}<div class="botoes">${editar}</div></section>`;
  };
  montar(el, html`${ativos.length === 0 && html`<section class="bl"><h2>Nenhum destino</h2><p class="sub">Crie o primeiro: um contrato, uma caixinha ou um gasto avulso.</p></section>`}${ativos.map(cartao)}<button type="button" class="prim" data-novo>Novo destino</button>${arq.length > 0 && html`<h2 class="secao">Arquivados</h2>${arq.map(cartao)}`}`);
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || clicou(ctx, b)) return;
    if (b.dataset.novo !== undefined) editar(ctx, null);
    if (b.dataset.editarDestino) editar(ctx, b.dataset.editarDestino);
    if (b.dataset.abrir) { aberto = aberto === b.dataset.abrir ? null : b.dataset.abrir; ctx.redesenhar(); }
    if (b.dataset.caixinha !== undefined) ctx.ir('caixinha');
  };
}

function editar(ctx, id) {
  const d = ctx.dados; const x = id ? ctx.loja.reg(id) : null;
  const usadas = d.destinos.map((y) => y.cor); const livre = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => !usadas.includes(n)) || 1;
  const v = structuredClone(x || { nome: '', forma: 'contrato', total: 0, cor: livre, ordem: d.destinos.length, ordemDivisao: Math.max(0, ...d.destinos.map((y) => y.ordemDivisao)) + 1, arquivado: false, participantes: d.pessoas.filter((p) => !p.arquivada).map((p) => ({ pessoaId: p.id, cota: 0 })), plano: [], quitaId: null, quitaMes: null });
  const pessoas = d.pessoas.filter((p) => !p.arquivada || v.participantes.some((y) => y.pessoaId === p.id));
  const cotas = v.participantes.map((p) => p.cota); let igual = !cotas.length || Math.max(...cotas) - Math.min(...cotas) <= 1;
  const usa = () => ctx.dados.lancamentos.some((l) => l.partes.some((p) => p.destinoId === id)) || ['fornecedores', 'saldos', 'retiradas'].some((k) => ctx.dados[k].some((r) => r.destinoId === id));
  const contratos = d.destinos.filter((y) => y.forma === 'contrato' && y.id !== id && !y.arquivado);
  janela(x ? `Editar ${x.nome}` : 'Novo destino', html`<div class="form"><label>Nome<input id="d-nome" autocomplete="off" maxlength="60" value="${v.nome}"></label>
    <label>Forma${!!x && usa() && ' (já tem lançamentos, não muda)'}<select id="d-forma"${!!x && usa() && html` disabled`}>${Object.entries(FORMAS).map(([k, n]) => html`<option value="${k}"${k === v.forma && html` selected`}>${n}</option>`)}</select></label>
    <label data-so="contrato">Valor total<input id="d-total" inputmode="numeric" data-moeda autocomplete="off" value="${v.total ? fmt(v.total) : ''}"></label>
    <div data-so="caixinha" class="form"><label>Quita qual contrato<select id="d-quita"><option value="">Nenhum</option>${contratos.map((c) => html`<option value="${c.id}"${c.id === v.quitaId && html` selected`}>${c.nome}</option>`)}</select></label><label>Em que mês<input id="d-quita-mes" type="month" placeholder="2028-09" value="${v.quitaMes || ''}"></label></div>
    <fieldset><legend>Quem participa</legend>${pessoas.map((p) => html`<div class="parte"><label class="marca"><input type="checkbox" data-part="${p.id}"${v.participantes.some((y) => y.pessoaId === p.id) && html` checked`}> ${p.nome}</label><input data-cota="${p.id}" aria-label="Parte de ${p.nome}" inputmode="numeric" data-moeda autocomplete="off" value="${fmt(v.participantes.find((y) => y.pessoaId === p.id)?.cota || 0)}"></div>`)}<label class="marca" data-so="contrato"><input type="checkbox" id="d-igual"${igual && html` checked`}> Dividir igual entre todos</label></fieldset>
    <fieldset data-nao="avulso"><legend>Parcelas por pessoa</legend><div id="d-plano"></div><button type="button" class="sec" id="d-mais">Adicionar parcela</button></fieldset>
    <label data-so="contrato">Ordem na divisão automática<input id="d-ordem" type="number" min="1" step="1" value="${v.ordemDivisao}"></label>
    <fieldset><legend>Cor</legend><div class="chips cores">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => html`<button type="button" data-cor="${n}" class="c${n}" aria-label="Cor ${n}" aria-pressed="${String(n === v.cor)}"></button>`)}</div></fieldset>
    <p id="erro" role="alert"></p><button type="button" class="prim" id="d-salvar">Salvar</button>
    ${x && html`<div class="botoes"><button type="button" class="sec" id="d-arq">${x.arquivado ? 'Desarquivar' : 'Arquivar'}</button>${botaoVersoes(x)}<button type="button" class="sec perigo" id="d-apagar">Apagar destino</button></div>`}</div>`, (j, fechar) => {
    const q = (s) => $(s, j);
    function linhas() { montar(q('#d-plano'), html`${v.plano.map((p, i) => html`<div class="plano" data-plano="${i}"><label>De<input name="de" type="month" placeholder="2027-01" value="${p.de}"></label><label>Até<input name="ate" type="month" placeholder="2027-12" value="${p.ate}"></label><label>Por mês<input name="valor" inputmode="numeric" data-moeda autocomplete="off" value="${typeof p.valor === 'number' ? fmt(p.valor) : p.valor}"></label><button type="button" class="sec perigo" data-tirar="${i}" aria-label="Tirar parcela">Tirar</button></div>`)}`); }
    const lerLinhas = () => { v.plano = $$('[data-plano]', j).map((l) => ({ de: $('[name=de]', l).value.trim(), ate: $('[name=ate]', l).value.trim(), valor: $('[name=valor]', l).value })); };
    function formas() {
      const fo = q('#d-forma').value; igual = q('#d-igual').checked;
      for (const e of $$('[data-so]', j)) e.hidden = e.dataset.so !== fo;
      for (const e of $$('[data-nao]', j)) e.hidden = e.dataset.nao === fo;
      for (const e of $$('[data-cota]', j)) e.hidden = igual || fo !== 'contrato';
    }
    linhas(); formas();
    q('#d-forma').onchange = formas; q('#d-igual').onchange = formas;
    q('#d-mais').onclick = () => { lerLinhas(); v.plano.push({ de: '', ate: '', valor: '' }); linhas(); };
    q('#d-plano').onclick = (e) => { const b = e.target.closest('[data-tirar]'); if (b) { lerLinhas(); v.plano.splice(Number(b.dataset.tirar), 1); linhas(); } };
    q('.cores').onclick = (e) => { const b = e.target.closest('[data-cor]'); if (b) { v.cor = Number(b.dataset.cor); for (const y of $$('[data-cor]', j)) y.setAttribute('aria-pressed', String(y === b)); } };
    q('#d-salvar').onclick = () => {
      try {
        const nome = q('#d-nome').value.trim(); const forma = q('#d-forma').value;
        if (!nome) throw new Error('Escreva o nome do destino.');
        if (d.destinos.some((y) => y.id !== id && y.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um destino com esse nome.');
        const total = forma === 'contrato' ? lerCentavos(q('#d-total').value) : 0;
        if (forma === 'contrato' && !total) throw new Error('Preencha o valor total. Ex.: 12.345,00');
        const ids = $$('[data-part]', j).filter((c) => c.checked).map((c) => c.dataset.part);
        if (!ids.length) throw new Error('Escolha quem participa.');
        const participantes = ids.map((pessoaId) => {
          const cota = forma !== 'contrato' ? (v.participantes.find((y) => y.pessoaId === pessoaId)?.cota || 1) : q('#d-igual').checked ? Math.round(total / ids.length) : lerCentavos(q(`[data-cota="${pessoaId}"]`).value);
          if (cota === null) throw new Error('Há uma parte que não dá para ler. Ex.: 1.234,56');
          return { pessoaId, cota };
        });
        const soma = participantes.reduce((a, p) => a + p.cota, 0);
        if (forma === 'contrato' && Math.abs(soma - total) > ids.length) throw new Error(`As partes somam ${fmt(soma)}, mas o total é ${fmt(total)}.`);
        if (forma !== 'contrato' && participantes.some((p) => p.cota !== participantes[0].cota)) for (const p of participantes) p.cota = 1;
        lerLinhas();
        const plano = forma === 'avulso' ? [] : v.plano.map((p) => {
          const valor = lerCentavos(p.valor);
          if (!mesValido(p.de) || !mesValido(p.ate) || p.de > p.ate || valor === null) throw new Error('Confira as parcelas: mês inicial, mês final e valor por mês.');
          return { de: p.de, ate: p.ate, valor };
        });
        const qm = q('#d-quita-mes').value.trim();
        if (forma === 'caixinha' && qm && !mesValido(qm)) throw new Error('Confira o mês da quitação. Ex.: 2028-09');
        const quitaId = forma === 'caixinha' ? q('#d-quita').value || null : null;
        const campos = { nome, forma, total, participantes, plano, quitaId, quitaMes: quitaId ? q('#d-quita-mes').value || null : null, cor: v.cor, ordem: v.ordem, ordemDivisao: forma === 'contrato' ? Number(q('#d-ordem').value) || v.ordemDivisao : v.ordemDivisao, arquivado: v.arquivado };
        fechar();
        if (id) ctx.loja.editar(id, campos); else ctx.loja.criar('destino', campos);
        aviso('Destino salvo');
      } catch (x2) { erroEm(j, x2.message); }
    };
    if (!x) return;
    if ($('[data-versoes]', j)) $('[data-versoes]', j).onclick = () => { fechar(); versoes(ctx, id); };
    q('#d-arq').onclick = () => { fechar(); ctx.loja.editar(id, { arquivado: !x.arquivado }); aviso(x.arquivado ? 'Desarquivado' : 'Arquivado', () => ctx.loja.editar(id, { arquivado: x.arquivado })); };
    q('#d-apagar').onclick = () => {
      if (usa()) { erroEm(j, 'Este destino tem lançamentos. Arquive em vez de apagar.'); return; }
      if (ctx.dados.anexos.some((a) => a.destinoId === id)) { erroEm(j, 'Este destino tem arquivos guardados. Arquive em vez de apagar.'); return; }
      fechar(); ctx.loja.apagar(id); aviso('Destino apagado', () => ctx.loja.restaurar(id));
    };
  });
}
