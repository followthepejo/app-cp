// Mostra um contrato ou comprovante dentro do app. PDF: todas as páginas, com o leitor PDF.js (pasta leitor/).
import { html, $, $$ } from '../util.js';
import { baixar, janela } from '../ui.js';
import { mensagemErro } from '../erros.js';
import { extensao } from '../arquivos.js';

const LEITOR = new URL('../../leitor/6.5.438/', import.meta.url).href;
const ZOOMS = [1, 1.5, 2, 3];
let leitor = null;
async function carregarLeitor() {
  try { leitor ??= await import(`${LEITOR}pdf.min.mjs`); } catch { throw new Error('O leitor de PDF não carregou. Confira a internet e tente de novo. Se continuar, use Compartilhar ou baixar.'); }
  leitor.GlobalWorkerOptions.workerSrc = `${LEITOR}pdf.worker.min.mjs`;
  return leitor;
}

export function ver(ctx, a) {
  let fechado = false; const fim = [];
  const d = janela(a.nome, html`<div class="visor-barra"><button type="button" class="sec" data-z="-1" aria-label="Diminuir" disabled>−</button><button type="button" class="sec" data-z="1" aria-label="Aumentar" disabled>+</button><span class="sub" id="v-info" role="status">Abrindo...</span><button type="button" class="sec" id="v-levar" disabled>Compartilhar ou baixar</button></div><p id="erro" role="alert"></p><div class="visor-area" tabindex="0" aria-label="${a.nome}"></div>`);
  d.classList.add('visor');
  d.addEventListener('close', () => { fechado = true; for (const f of fim) f(); });
  const area = $('.visor-area', d); const info = $('#v-info', d);
  let zoom = 0; let aoMudarZoom = () => {};
  const botoes = () => { for (const b of $$('[data-z]', d)) b.disabled = !ZOOMS[zoom + Number(b.dataset.z)]; };
  for (const b of $$('[data-z]', d)) b.onclick = () => { zoom += Number(b.dataset.z); botoes(); aoMudarZoom(ZOOMS[zoom]); };
  (async () => {
    const bytes = await ctx.arquivos.abrir(a.id);
    if (fechado) return;
    const nome = `${a.nome.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80)}.${extensao(a.mime)}`;
    const levar = $('#v-levar', d); levar.disabled = false;
    levar.onclick = async () => {
      const f = new File([bytes], nome, { type: a.mime });
      // no celular, a tela de compartilhar; no PC, baixa
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* a pessoa desistiu */ } } else baixar(nome, bytes, a.mime);
    };
    if (a.mime === 'application/pdf') await pdf(bytes); else await imagem(bytes);
    if (!fechado) botoes();
  })().catch((x) => { if (!fechado) { info.textContent = ''; $('#erro', d).textContent = mensagemErro(x); } });

  async function imagem(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: a.mime })); fim.push(() => URL.revokeObjectURL(url));
    const img = new Image(); img.alt = a.nome; img.src = url;
    try { await img.decode(); } catch { throw new Error('Não consegui mostrar essa imagem. Use Compartilhar ou baixar.'); }
    area.replaceChildren(img); info.textContent = '';
    aoMudarZoom = (z) => { img.style.width = `${z * 100}%`; };
    aoMudarZoom(1);
  }

  async function pdf(bytes) {
    const lib = await carregarLeitor();
    // useWasm desligado: a política de segurança do site não deixa rodar WebAssembly; o leitor usa a versão em JavaScript
    const tarefa = lib.getDocument({ data: bytes.slice(), standardFontDataUrl: `${LEITOR}fontes/`, wasmUrl: `${LEITOR}imagens/`, useWasm: false, enableXfa: false });
    fim.push(() => tarefa.destroy());
    let doc;
    try { doc = await tarefa.promise; } catch (x) {
      if (fechado) return;
      throw new Error(x?.name === 'PasswordException' ? 'Esse PDF tem senha. Use Compartilhar ou baixar para abrir no leitor do aparelho.' : 'Não consegui ler esse PDF. Use Compartilhar ou baixar.');
    }
    if (fechado) return;
    const p1 = (await doc.getPage(1)).getViewport({ scale: 1 });
    let z = 1; let volta = 0;
    const paginas = Array.from({ length: doc.numPages }, (_, i) => {
      const cx = document.createElement('div'); cx.className = 'visor-pagina'; cx.dataset.pagina = String(i + 1); cx.style.aspectRatio = `${p1.width} / ${p1.height}`;
      return { n: i + 1, cx, perto: false, feita: -1, tarefa: null };
    });
    area.replaceChildren(...paginas.map((p) => p.cx));
    const medir = () => { for (const p of paginas) p.cx.style.width = `${z * 100}%`; };
    // desenha só as páginas perto da tela: um contrato longo não esgota a memória do celular
    async function desenhar(p) {
      if (fechado || !p.perto || p.feita === volta) return;
      p.tarefa?.cancel(); const v = p.feita = volta;
      try {
        const pg = await doc.getPage(p.n); const base = pg.getViewport({ scale: 1 });
        p.cx.style.aspectRatio = `${base.width} / ${base.height}`;
        const largura = p.cx.clientWidth; const px = Math.min(largura * Math.min(devicePixelRatio || 1, 2), 3000);
        const vp = pg.getViewport({ scale: px / base.width });
        const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Página ${p.n}`);
        p.tarefa = pg.render({ canvas: c, viewport: vp }); await p.tarefa.promise;
        if (!fechado && p.perto && v === volta) { p.cx.replaceChildren(c); p.cx.dataset.pronta = '1'; }
      } catch (x) { if (x?.name !== 'RenderingCancelledException' && !fechado) { p.feita = -1; p.cx.textContent = `A página ${p.n} não abriu.`; } }
    }
    const olho = new IntersectionObserver((es) => {
      for (const e of es) {
        const p = paginas[Number(e.target.dataset.pagina) - 1]; p.perto = e.isIntersecting;
        if (p.perto) desenhar(p); else { p.tarefa?.cancel(); p.feita = -1; p.cx.replaceChildren(); delete p.cx.dataset.pronta; }
      }
    }, { root: area, rootMargin: '800px' });
    fim.push(() => olho.disconnect());
    aoMudarZoom = (n) => {
      const onde = area.scrollTop / Math.max(1, area.scrollHeight);
      z = n; volta++; medir(); area.scrollTop = onde * area.scrollHeight; for (const p of paginas) desenhar(p);
    };
    medir(); for (const p of paginas) olho.observe(p.cx);
    info.textContent = doc.numPages === 1 ? '1 página' : `${doc.numPages} páginas`;
  }
  return d;
}
