// Contratos e comprovantes: prepara o arquivo, criptografa com a chave dos dados e guarda no repositório privado.
export const LIMITE = 15 * 1024 * 1024;
const LADO_MAX = 2600; const SEM_MEXER = 1.5 * 1024 * 1024;
const MARCA = new TextEncoder().encode('ACPARQ1\n');
const sub = () => globalThis.crypto.subtle;
// o identificador vai junto na conferência: um arquivo não pode ser trocado pelo outro
const aad = (id) => new TextEncoder().encode(`ACPARQ1:${id}`);

export async function selarArquivo(chave, id, bytes) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await sub().encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, chave, bytes));
  const r = new Uint8Array(MARCA.length + 12 + c.length);
  r.set(MARCA); r.set(iv, MARCA.length); r.set(c, MARCA.length + 12);
  return r;
}
export async function abrirArquivo(chave, id, selado) {
  const m = MARCA.length;
  if (selado.length < m + 28 || MARCA.some((b, i) => selado[i] !== b)) throw new Error('Esse arquivo da nuvem não está no formato do app.');
  try {
    return new Uint8Array(await sub().decrypt({ name: 'AES-GCM', iv: selado.subarray(m, m + 12), additionalData: aad(id) }, chave, selado.subarray(m + 12)));
  } catch { throw new Error('Não consegui abrir esse arquivo: ele foi alterado na nuvem ou é de outra chave.'); }
}

// O tipo vem do conteúdo, não do nome do arquivo.
export function tipoDe(b) {
  const txt = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (txt(0, 1024).includes('%PDF-')) return 'application/pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && txt(1, 3) === 'PNG') return 'image/png';
  if (txt(0, 4) === 'RIFF' && txt(8, 4) === 'WEBP') return 'image/webp';
  if (txt(4, 4) === 'ftyp' && /hei|hev|mif1|msf1/.test(txt(8, 4))) return 'image/heic';
  return null;
}
export const extensao = (mime) => ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[mime] || 'bin';
export const tamanho = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// PDF entra como está. Foto grande (ou HEIC, que o PC não mostra) vira JPG de até 2600 pontos: continua legível.
export async function preparar(arquivo) {
  if (arquivo.size > 60 * 1024 * 1024) throw new Error('Esse arquivo é grande demais. O limite é 15 MB.');
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!bytes.length) throw new Error('Esse arquivo está vazio.');
  const mime = tipoDe(bytes);
  if (!mime) throw new Error('Só dá para guardar imagem (foto ou print) ou PDF.');
  let pronto = { bytes, mime };
  if (mime === 'image/heic' || (mime !== 'application/pdf' && bytes.length > SEM_MEXER)) pronto = await reduzir(bytes, mime);
  if (pronto.bytes.length > LIMITE) throw new Error(`Esse arquivo tem ${tamanho(pronto.bytes.length)}. O limite é 15 MB.`);
  return pronto;
}
async function reduzir(bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error(mime === 'image/heic' ? 'Este aparelho não abre fotos HEIC do iPhone. Guarde pelo próprio iPhone ou salve a foto em JPG.' : 'Não consegui abrir essa imagem.'); }
    const e = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.88); });
    if (!b) throw new Error('Não consegui preparar essa imagem.');
    return { bytes: new Uint8Array(await b.arrayBuffer()), mime: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
