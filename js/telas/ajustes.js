import { html, montar, $, fmt, dataBR } from '../util.js';
import { aviso, baixar, copiar, erroEm, janela, ocupado } from '../ui.js';
import { mensagemErro } from '../erros.js';
import { botaoVersoes, versoes } from './versoes.js';
import { gerarCodigo, avisoChave } from '../sync/ligacao.js';
import { RepoGitHub, ErroAcesso } from '../sync/github.js';
import { pinFraco } from '../cofre-local.js';
import { abas, gerarXlsx } from '../excel.js';
import { abrirBackup, criarBackup } from '../backup.js';
import { DIAS_LIXEIRA } from '../sync/mesclar.js';

export const titulo = 'Ajustes';
const NOMES = { pessoa: 'Pessoa', destino: 'Destino', lancamento: 'Lançamento', fornecedor: 'Pagamento', saldo: 'Saldo', retirada: 'Retirada', anotacao: 'Anotação', anexo: 'Arquivo' };
let nota = '';

export function pintar(el, ctx) {
  const d = ctx.dados; const lix = ctx.loja.lixeira().filter((r) => NOMES[r.tipo]); const dias = avisoChave(ctx.lig.venceEm, ctx.hoje);
  const escolha = (campo, rot) => html`<label>${rot}<select data-resp="${campo}"><option value="">Ninguém</option>${d.pessoas.map((p) => html`<option value="${p.id}"${p.id === d.config[campo] && html` selected`}>${p.nome}</option>`)}</select></label>`;
  montar(el, html`
    <section class="bl"><h2>Aparelhos e nuvem</h2><p class="sub">Você está como ${ctx.nome(ctx.lig.pessoaId)}. Os dados ficam em ${ctx.lig.dono}/${ctx.lig.repo}, criptografados.</p>${ctx.erroSinc && html`<p class="avs">${ctx.erroSinc}</p>`}${dias !== null && html`<p class="avs">${dias < 0 ? 'A chave do GitHub venceu.' : `A chave do GitHub vence em ${dias} dias.`}</p>`}
      <div class="botoes"><button type="button" class="sec" id="ligar-aparelho">Ligar outro aparelho</button><button type="button" class="sec" data-a="chave">Trocar chave do GitHub</button><button type="button" class="sec" data-a="pin">Trocar PIN</button></div></section>
    <section class="bl"><h2>Tema</h2><div class="botoes"><button type="button" class="sec" data-tema="escuro">Escuro</button><button type="button" class="sec" data-tema="claro">Claro</button></div></section>
    <section class="bl" id="pessoas"><h2>Pessoas</h2>${d.pessoas.map((p) => html`<div class="lin item"><span>${p.nome}${p.arquivada && html` <small class="sub">arquivada</small>`}</span>${botaoVersoes(p)}<button type="button" class="sec" data-editar-pessoa="${p.id}">Editar</button></div>`)}<button type="button" class="sec" data-a="pessoa">Nova pessoa</button>
      <div class="duas">${escolha('responsavelFornecedorId', 'Quem paga os fornecedores')}${escolha('responsavelCaixinhaId', 'Quem cuida da caixinha')}</div></section>
    <section class="bl"><h2>Anotações</h2><div class="form" data-livre><label>Nova anotação<input id="nota" autocomplete="off" maxlength="300" value="${nota}"></label><button type="button" class="sec" data-a="nota">Adicionar</button></div><div id="notas">${[...d.anotacoes].sort((a, b) => (b.data || '').localeCompare(a.data || '') || b.criadoEm - a.criadoEm).map((n) => html`<div class="lin item"><span>${n.texto}<small class="sub">${dataBR(n.data)}</small></span><span class="botoes"><button type="button" class="sec" data-editar-nota="${n.id}">Editar</button>${botaoVersoes(n)}<button type="button" class="sec perigo" data-apagar-nota="${n.id}">Apagar</button></span></div>`)}</div></section>
    <section class="bl"><h2>Seus dados</h2><div class="botoes"><button type="button" class="sec" data-a="excel">Exportar para Excel</button><button type="button" class="sec" data-a="copia">Fazer cópia de segurança</button><button type="button" class="sec" data-a="restaurar">Restaurar cópia</button></div></section>
    <section class="bl" id="lixeira"><h2>Lixeira</h2><p class="sub">O que foi apagado fica aqui por ${DIAS_LIXEIRA} dias.</p>${lix.slice(0, 50).map((r) => html`<div class="lin item"><span>${NOMES[r.tipo]}: ${r.nome || r.texto || r.motivo || [r.pessoaId && ctx.nome(r.pessoaId), fmt(r.total ?? r.valor ?? 0)].filter(Boolean).join(', ')}<small class="sub">apagado por ${ctx.nome(r.alteradoPor)}</small></span><button type="button" class="sec" data-restaurar="${r.id}">Restaurar</button></div>`)}${lix.length === 0 && html`<p class="sub">Vazia.</p>`}</section>`);
  el.oninput = (e) => { if (e.target.id === 'nota') nota = e.target.value; };
  el.onchange = (e) => {
    const c = e.target.dataset.resp;
    if (!c) return;
    if (ctx.loja.reg('config')) ctx.loja.editar('config', { [c]: e.target.value || null }); else ctx.loja.criar('config', { id: 'config', [c]: e.target.value || null });
    aviso('Salvo');
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const x = b.dataset;
    if (b.id === 'ligar-aparelho') ligarAparelho(ctx);
    if (x.tema) ctx.tema(x.tema);
    if (x.editarPessoa) pessoa(ctx, x.editarPessoa);
    if (x.restaurar) { ctx.loja.restaurar(x.restaurar); aviso('Restaurado'); }
    if (x.versoes) versoes(ctx, x.versoes);
    if (x.editarNota) editarNota(ctx, x.editarNota);
    if (x.apagarNota) { ctx.loja.apagar(x.apagarNota); aviso('Anotação apagada', () => ctx.loja.restaurar(x.apagarNota)); }
    const acoes = { chave: trocarChave, pin: trocarPin, pessoa: () => pessoa(ctx, null), copia, restaurar };
    if (x.a === 'nota') { const t = nota.trim(); if (t) { nota = ''; ctx.loja.criar('anotacao', { texto: t, data: ctx.hoje }); } } else if (x.a === 'excel') baixar(`app-cp-${ctx.hoje}.xlsx`, gerarXlsx(abas(d)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else if (x.a) acoes[x.a](ctx);
  };
}

// Dez PINs errados apagam este aparelho: a sessão aberta também precisa acabar.
async function falhou(ctx, j, x) { if (!(await ctx.cofre.temLigacao())) location.reload(); else erroEm(j, mensagemErro(x)); }

function ligarAparelho(ctx) {
  const eu = ctx.lig.pessoaId;
  janela('Ligar outro aparelho', html`<div class="form"><label>De quem é o aparelho?<select id="lig-pessoa">${ctx.dados.pessoas.filter((p) => !p.arquivada).map((p) => html`<option value="${p.id}"${p.id === eu && html` selected`}>${p.nome}</option>`)}</select></label>
    <div id="lig-outra" class="form"><p class="sub">Use a chave do GitHub criada para essa pessoa. Se for o seu aparelho, deixe em branco para usar a mesma.</p><label>Chave de acesso<input id="lig-token" type="text" class="segredo" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label><label>Vence em (em branco se não vence)<input id="lig-vence" type="date"></label></div>
    <p id="erro" role="alert"></p><button type="button" class="prim" id="lig-gerar">Gerar código</button><div id="lig-saida" class="form"></div></div>`, (j) => {
    $('#lig-gerar', j).onclick = (e) => ocupado(e.currentTarget, async () => {
      erroEm(j, '');
      try {
        const pessoaId = $('#lig-pessoa', j).value; const token = $('#lig-token', j).value.trim();
        if (pessoaId !== eu && !token) throw new Error('Para o aparelho de outra pessoa, use a chave criada para ela.');
        const lig = { ...ctx.lig, pessoaId, ...(token ? { token, venceEm: $('#lig-vence', j).value } : {}) };
        if (token) await chaveNova(lig); else await new RepoGitHub(lig).testar();
        const { codigo, senha } = await gerarCodigo(lig);
        montar($('#lig-saida', j), html`<label>Código<textarea id="lig-codigo" rows="4" readonly>${codigo}</textarea></label><button type="button" class="sec" data-c="codigo">Copiar código</button><p>Senha temporária: <b id="lig-senha">${senha}</b></p><p class="avs">Mande o código e a senha por caminhos diferentes (ex.: o código por mensagem e a senha por ligação) e apague as mensagens depois.</p>`);
        $('[data-c]', j).onclick = () => copiar(codigo);
      } catch (x) { await falhou(ctx, j, x); }
    });
  });
}
// Uma chave colada agora: se não servir, diz isso (e não que a chave deste aparelho venceu).
async function chaveNova(lig) {
  const repo = new RepoGitHub(lig);
  try { await repo.testar(); } catch (x) { if (x instanceof ErroAcesso && x.motivo === 'chave') throw new Error('Essa chave não funciona: confira se colou a chave inteira (começa com github_pat_) e se ela não foi apagada no GitHub.'); throw x; }
  return repo;
}
function trocarChave(ctx) {
  janela('Trocar chave do GitHub', html`<div class="form"><label>Seu PIN<input id="t-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><label>Chave nova<input id="t-token" type="text" class="segredo" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label><label>Vence em (em branco se não vence)<input id="t-vence" type="date"></label><p id="erro" role="alert"></p><button type="button" class="prim" id="t-salvar">Trocar chave</button></div>`, (j, fechar) => {
    $('#t-salvar', j).onclick = (e) => ocupado(e.currentTarget, async () => {
      erroEm(j, '');
      try {
        const token = $('#t-token', j).value.trim(); const vence = $('#t-vence', j).value;
        if (!token) throw new Error('Cole a chave nova.');
        const repo = await chaveNova({ ...ctx.lig, token }); await repo.listar();
        const lig = await ctx.cofre.trocarToken($('#t-pin', j).value, token, vence);
        fechar(); aviso('Chave trocada'); await ctx.usarLigacao(lig);
      } catch (x) { await falhou(ctx, j, x); }
    });
  });
}
function trocarPin(ctx) {
  const campo = (id, r) => html`<label>${r}<input id="${id}" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>`;
  janela('Trocar PIN', html`<div class="form">${campo('n-atual', 'PIN atual')}${campo('n-novo', 'PIN novo (6 números)')}${campo('n-novo2', 'Repita o PIN novo')}<p class="sub">Muda só neste aparelho.</p><p id="erro" role="alert"></p><button type="button" class="prim" id="n-salvar">Trocar PIN</button></div>`, (j, fechar) => {
    $('#n-salvar', j).onclick = (e) => ocupado(e.currentTarget, async () => {
      try {
        const [a, n, n2] = ['n-atual', 'n-novo', 'n-novo2'].map((i) => $(`#${i}`, j).value);
        if (pinFraco(n)) throw new Error('Esse PIN é muito fácil. Use 6 números sem sequência nem repetição.');
        if (n !== n2) throw new Error('Os dois PINs novos precisam ser iguais.');
        await ctx.cofre.trocarPin(a, n); fechar(); aviso('PIN trocado');
      } catch (x) { await falhou(ctx, j, x); }
    });
  });
}
function pessoa(ctx, id) {
  const p = id ? ctx.loja.reg(id) : { nome: '', arquivada: false };
  janela(id ? `Editar ${p.nome}` : 'Nova pessoa', html`<div class="form"><label>Nome<input id="p-nome" autocomplete="off" maxlength="40" value="${p.nome}"></label><p id="erro" role="alert"></p><button type="button" class="prim" id="p-salvar">Salvar</button>${id && html`<div class="botoes"><button type="button" class="sec" id="p-arq">${p.arquivada ? 'Desarquivar' : 'Arquivar'}</button><button type="button" class="sec perigo" id="p-apagar">Apagar pessoa</button></div>`}${!id && html`<p class="sub">Depois, inclua a pessoa nos destinos de que ela participa.</p>`}</div>`, (j, fechar) => {
    $('#p-salvar', j).onclick = () => {
      const nome = $('#p-nome', j).value.trim();
      if (!nome) { erroEm(j, 'Escreva o nome.'); return; }
      if (ctx.dados.pessoas.some((y) => y.id !== id && y.nome.toLowerCase() === nome.toLowerCase())) { erroEm(j, 'Já existe uma pessoa com esse nome.'); return; }
      fechar();
      if (id) ctx.loja.editar(id, { nome }); else ctx.loja.criar('pessoa', { nome, ordem: ctx.dados.pessoas.length, arquivada: false });
    };
    if (!id) return;
    $('#p-arq', j).onclick = () => { fechar(); ctx.loja.editar(id, { arquivada: !p.arquivada }); aviso(p.arquivada ? 'Desarquivada' : 'Arquivada'); };
    $('#p-apagar', j).onclick = () => {
      if (ctx.dados.lancamentos.some((l) => l.pessoaId === id)) { erroEm(j, 'Esta pessoa tem lançamentos. Arquive em vez de apagar.'); return; }
      if (id === ctx.lig.pessoaId || ctx.dados.destinos.some((x) => x.participantes.some((y) => y.pessoaId === id))) { erroEm(j, id === ctx.lig.pessoaId ? 'Este aparelho está ligado como esta pessoa.' : 'Tire esta pessoa dos destinos antes de apagar.'); return; }
      fechar(); ctx.loja.apagar(id); aviso('Pessoa apagada', () => ctx.loja.restaurar(id));
    };
  });
}
function editarNota(ctx, id) {
  const n = ctx.loja.reg(id);
  janela('Editar anotação', html`<div class="form"><label>Anotação<input id="a-texto" autocomplete="off" maxlength="300" value="${n.texto}"></label><p id="erro" role="alert"></p><button type="button" class="prim" id="a-salvar">Salvar</button></div>`, (j, fechar) => {
    $('#a-salvar', j).onclick = () => { const t = $('#a-texto', j).value.trim(); if (!t) { erroEm(j, 'Escreva a anotação.'); return; } fechar(); ctx.loja.editar(id, { texto: t }); };
  });
}
function copia(ctx) {
  janela('Fazer cópia de segurança', html`<div class="form"><label>Senha da cópia<input id="b-senha" type="password" autocomplete="new-password"></label><p class="sub">Sem essa senha não dá para abrir a cópia. Use pelo menos 8 caracteres.</p><p class="sub">Os contratos e comprovantes não entram na cópia: eles ficam na nuvem.</p><p id="erro" role="alert"></p><button type="button" class="prim" id="b-salvar">Salvar cópia</button></div>`, (j, fechar) => {
    $('#b-salvar', j).onclick = (e) => ocupado(e.currentTarget, async () => {
      const s = $('#b-senha', j).value;
      if (s.length < 8) { erroEm(j, 'Use pelo menos 8 caracteres.'); return; }
      baixar(`copia-app-cp-${ctx.hoje}.json`, await criarBackup(ctx.loja.copia(), s), 'application/json'); fechar();
    });
  });
}
function restaurar(ctx) {
  janela('Restaurar cópia', html`<div class="form"><p class="sub">Traz de volta o que falta. O que foi alterado depois da cópia não é desfeito.</p><label>Arquivo<input id="r-arquivo" type="file" accept=".json"></label><label>Senha da cópia<input id="r-senha" type="password" autocomplete="off"></label><p id="erro" role="alert"></p><button type="button" class="prim" id="r-salvar">Restaurar</button></div>`, (j, fechar) => {
    $('#r-salvar', j).onclick = (e) => ocupado(e.currentTarget, async () => {
      erroEm(j, '');
      try {
        const a = $('#r-arquivo', j).files[0];
        if (!a) throw new Error('Escolha o arquivo da cópia.');
        const m = await abrirBackup(await a.text(), $('#r-senha', j).value);
        fechar(); ctx.loja.juntar(m); aviso('Cópia restaurada');
      } catch (x) { await falhou(ctx, j, x); }
    });
  });
}
