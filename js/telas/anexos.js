// Contratos e comprovantes dentro de cada destino.
import { html, $, mesMedio, nomeMes, somarMes, novoId } from '../util.js';
import { aviso, erroEm, janela } from '../ui.js';
import { mensagemErro } from '../erros.js';
import { limitesMeses } from '../regras/planos.js';
import { preparar, tamanho } from '../arquivos.js';
import { ver } from './visor.js';

const TIPOS = { contrato: 'Contrato', comprovante: 'Comprovante', outro: 'Outro' };
const POUCOS = 4;
const todos = new Set(); // destinos com a lista inteira à mostra

export const anexosDe = (d, destinoId) => {
  const ordem = Object.keys(TIPOS);
  return d.anexos.filter((a) => a.destinoId === destinoId)
    .sort((a, b) => ordem.indexOf(a.categoria) - ordem.indexOf(b.categoria) || (b.mesRef || '').localeCompare(a.mesRef || '') || b.criadoEm - a.criadoEm);
};
export function secao(d, x) {
  const as = anexosDe(d, x.id); const lista = todos.has(x.id) ? as : as.slice(0, POUCOS);
  return html`<div class="anexos"><h3>Contratos e comprovantes</h3>${as.length === 0 && html`<p class="sub">Nenhum arquivo guardado.</p>`}
    ${lista.map((a) => html`<div class="lin item"><button type="button" class="anexo" data-ver-anexo="${a.id}"><span>${a.nome}</span><small class="sub">${[TIPOS[a.categoria], a.mesRef && mesMedio(a.mesRef), a.mime === 'application/pdf' ? 'PDF' : 'Imagem', tamanho(a.tamanho)].filter(Boolean).join(', ')}</small></button><button type="button" class="sec" data-editar-anexo="${a.id}" aria-label="Editar ${a.nome}">Editar</button></div>`)}
    <div class="botoes"><button type="button" class="sec" data-novo-anexo="${x.id}">Adicionar arquivo</button>${as.length > POUCOS && html`<button type="button" class="sec" data-todos-anexos="${x.id}">${todos.has(x.id) ? 'Mostrar menos' : `Mostrar todos (${as.length})`}</button>`}</div></div>`;
}
// Trata os cliques da seção; devolve true se o clique era daqui.
export function clicou(ctx, b) {
  const x = b.dataset;
  if (x.verAnexo) ver(ctx, ctx.loja.reg(x.verAnexo));
  else if (x.novoAnexo) formulario(ctx, x.novoAnexo, null);
  else if (x.editarAnexo) formulario(ctx, ctx.loja.reg(x.editarAnexo).destinoId, x.editarAnexo);
  else if (x.todosAnexos) { if (!todos.delete(x.todosAnexos)) todos.add(x.todosAnexos); ctx.redesenhar(); } else return false;
  return true;
}

// Arrastar (do WhatsApp Web, de uma pasta) ou colar: o arquivo cai no mesmo campo de "Escolher arquivo".
function receber(j, q) {
  const campo = q('#x-arquivo');
  const interessa = (dt) => !!dt && [...dt.types].some((t) => t === 'Files' || t === 'text/uri-list');
  const usar = (arquivos, semNada) => {
    if (campo.disabled) return; // já está enviando
    erroEm(j, '');
    if (arquivos.length > 1) { erroEm(j, 'Coloque um arquivo de cada vez.'); return; }
    if (!arquivos.length) { erroEm(j, semNada); return; }
    const dt = new DataTransfer(); dt.items.add(arquivos[0]); campo.files = dt.files;
    q('#x-status').textContent = 'Arquivo pronto. Agora é só guardar.';
  };
  campo.onchange = () => { erroEm(j, ''); q('#x-status').textContent = ''; };
  const marcar = (sim) => j.classList.toggle('soltar', sim);
  j.addEventListener('dragover', (e) => { if (!interessa(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = campo.disabled ? 'none' : 'copy'; marcar(!campo.disabled); });
  j.addEventListener('dragleave', (e) => { if (!j.contains(e.relatedTarget)) marcar(false); });
  j.addEventListener('drop', (e) => {
    marcar(false); if (!interessa(e.dataTransfer)) return;
    e.preventDefault(); // sem isto o navegador sairia do app para abrir a foto
    usar([...e.dataTransfer.files], 'A foto não veio junto. Clique nela com o botão direito, escolha Copiar imagem e cole aqui com Ctrl+V.');
  });
  // no iPhone não há Ctrl+V: o botão lê a imagem copiada (o aparelho pede para confirmar em "Colar")
  if (q('#x-colar')) q('#x-colar').onclick = async () => {
    try {
      const itens = await navigator.clipboard.read(); const fs = [];
      for (const i of itens) { const t = i.types.find((x) => x.startsWith('image/')); if (t) { const b = await i.getType(t); fs.push(new File([b], `imagem-colada.${t === 'image/jpeg' ? 'jpg' : 'png'}`, { type: t })); } }
      if (j.isConnected) usar(fs, 'Não achei uma imagem copiada. Copie a foto e tente de novo.');
    } catch { if (j.isConnected) erroEm(j, 'Não consegui colar. Copie a foto de novo, toque aqui e confirme em Colar. Se preferir, use Escolher arquivo.'); }
  };
  const colar = (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); usar(fs); } };
  document.addEventListener('paste', colar);
  j.addEventListener('close', () => document.removeEventListener('paste', colar));
}

function formulario(ctx, destinoId, id) {
  const a = id ? ctx.loja.reg(id) : { categoria: 'comprovante', nome: '', mesRef: ctx.mes };
  const { de, ate } = limitesMeses(ctx.dados, ctx.mes); const meses = [];
  for (let m = ate; m >= de; m = somarMes(m, -1)) meses.push(m);
  const mesAtual = a.mesRef || ctx.mes;
  janela(id ? 'Editar arquivo' : `Adicionar arquivo: ${ctx.destino(destinoId).nome}`, html`<div class="form">
    ${!id && html`<label>Imagem ou PDF (até 15 MB)<input id="x-arquivo" type="file" accept="image/*,application/pdf,.pdf"></label>${!!navigator.clipboard?.read && html`<button type="button" class="sec" id="x-colar">Colar imagem copiada</button>`}<p class="sub so-pc">Também dá para arrastar a foto para esta janela ou colar com Ctrl+V.</p>`}
    <label>O que é<select id="x-tipo">${Object.entries(TIPOS).map(([k, n]) => html`<option value="${k}"${k === a.categoria && html` selected`}>${n}</option>`)}</select></label>
    <label id="x-rot-mes">Mês do pagamento<select id="x-mes">${meses.map((m) => html`<option value="${m}"${m === mesAtual && html` selected`}>${nomeMes(m)}</option>`)}</select></label>
    <label>Nome (opcional)<input id="x-nome" autocomplete="off" maxlength="80" value="${a.nome}"></label>
    <p id="erro" role="alert"></p><p class="sub" id="x-status" role="status"></p><button type="button" class="prim" id="x-salvar">${id ? 'Salvar' : 'Guardar arquivo'}</button>
    ${id && html`<button type="button" class="sec perigo" id="x-apagar">Apagar arquivo</button>`}</div>`, (j, fechar) => {
    const q = (s) => $(s, j);
    const tipo = () => { q('#x-rot-mes').hidden = q('#x-tipo').value !== 'comprovante'; };
    q('#x-tipo').onchange = tipo; tipo();
    const campos = () => {
      const categoria = q('#x-tipo').value; const mesRef = categoria === 'comprovante' ? q('#x-mes').value : null;
      return { categoria, mesRef, nome: q('#x-nome').value.trim() || (mesRef ? `Comprovante de ${mesMedio(mesRef)}` : categoria === 'contrato' ? 'Contrato' : 'Arquivo') };
    };
    if (id) q('#x-apagar').onclick = () => { fechar(); ctx.loja.apagar(id); aviso('Arquivo apagado. Fica 180 dias na Lixeira.', () => ctx.loja.restaurar(id)); };
    else receber(j, q);
    // o arquivo sobe primeiro; só depois o registro aparece para os outros aparelhos
    const novo = novoId();
    q('#x-salvar').onclick = async () => {
      erroEm(j, '');
      if (id) { const c = campos(); fechar(); ctx.loja.editar(id, c); aviso('Alterado'); return; }
      const f = q('#x-arquivo').files[0];
      if (!f) { erroEm(j, 'Escolha a imagem ou o PDF.'); return; }
      const c = campos(); const travar = (sim) => { for (const e of j.querySelectorAll('.corpo input, .corpo select, .corpo button')) e.disabled = sim; };
      travar(true); q('#x-status').textContent = 'Preparando...';
      try {
        const p = await preparar(f);
        q('#x-status').textContent = `Enviando ${tamanho(p.bytes.length)}. Deixe o app aberto.`;
        await ctx.arquivos.guardar(novo, p.bytes);
        ctx.loja.criar('anexo', { id: novo, destinoId, ...c, mime: p.mime, tamanho: p.bytes.length });
        fechar(); aviso('Arquivo guardado');
      } catch (x) { if (!j.isConnected) { aviso(mensagemErro(x)); return; } travar(false); q('#x-status').textContent = ''; erroEm(j, mensagemErro(x)); }
    };
  });
}
