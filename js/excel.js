// Gera um .xlsx sem biblioteca: um zip (sem compressão) com as planilhas em XML.
import { somarMes, dataBR } from './util.js';
import { devido, falta, pago, participa } from './regras/planos.js';
import { porPessoa } from './regras/resumo.js';
import { mesAMes } from './regras/caixinha.js';

const xml = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const coluna = (n) => { let s = ''; for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s; return s; };
const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFICIO = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

let tabela;
function crc32(b) {
  tabela ??= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let c = 0xffffffff;
  for (const x of b) c = tabela[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(arquivos) {
  const te = new TextEncoder(); const partes = []; const indice = []; let pos = 0;
  const cab = (tam, campos) => { const b = new Uint8Array(tam); const v = new DataView(b.buffer); for (const [o, n, x] of campos) { if (n === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); } return b; };
  for (const [nome, texto] of arquivos) {
    const n = te.encode(nome); const d = te.encode(texto); const crc = crc32(d);
    partes.push(cab(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x0800], [12, 2, 0x21], [14, 4, crc], [18, 4, d.length], [22, 4, d.length], [26, 2, n.length]]), n, d);
    indice.push(cab(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x0800], [14, 2, 0x21], [16, 4, crc], [20, 4, d.length], [24, 4, d.length], [28, 2, n.length], [42, 4, pos]]), n);
    pos += 30 + n.length + d.length;
  }
  const tam = indice.reduce((a, b) => a + b.length, 0);
  const tudo = [...partes, ...indice, cab(22, [[0, 4, 0x06054b50], [8, 2, arquivos.length], [10, 2, arquivos.length], [12, 4, tam], [16, 4, pos]])];
  const r = new Uint8Array(tudo.reduce((a, b) => a + b.length, 0)); let o = 0;
  for (const b of tudo) { r.set(b, o); o += b.length; }
  return r;
}

// abas: [{ nome, linhas: [[...]] }]. Número vira número (2 casas); o resto vira texto (nunca fórmula).
export function gerarXlsx(lista) {
  const planilha = (linhas) => `${CAB}<worksheet xmlns="${NS}"><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="60" width="17" customWidth="1"/></cols><sheetData>${linhas.map((l, i) => `<row r="${i + 1}">${l.map((v, c) => {
    if (v === null || v === undefined || v === '') return '';
    const r = `${coluna(c)}${i + 1}`;
    return typeof v === 'number' ? `<c r="${r}" s="1"><v>${v}</v></c>` : `<c r="${r}" t="inlineStr"${i === 0 ? ' s="2"' : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  return zip([
    ['[Content_Types].xml', `${CAB}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lista.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${CAB}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${OFICIO}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${CAB}<workbook xmlns="${NS}" xmlns:r="${OFICIO}"><sheets>${lista.map((a, i) => `<sheet name="${xml(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${CAB}<Relationships xmlns="${RELS}">${lista.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${OFICIO}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lista.length + 1}" Type="${OFICIO}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${CAB}<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...lista.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, planilha(a.linhas)]),
  ]);
}

const r$ = (c) => c / 100;
export function abas(d) {
  const nome = (id) => d.pessoas.find((p) => p.id === id)?.nome || ''; const dest = (id) => d.destinos.find((x) => x.id === id)?.nome || '';
  const pp = porPessoa(d); const coluna1 = d.destinos;
  const resumo = [['Pessoa', ...coluna1.map((x) => x.nome), 'Total'], ...pp.map((p) => [nome(p.pessoaId), ...coluna1.map((x) => r$(p.porDestino[x.id] || 0)), r$(p.total)]),
    ['Total', ...coluna1.map((x) => r$(pp.reduce((a, p) => a + (p.porDestino[x.id] || 0), 0))), r$(pp.reduce((a, p) => a + p.total, 0))]];
  const ls = [...d.lancamentos].sort((a, b) => a.data.localeCompare(b.data));
  const lancamentos = [['Quem', 'Para onde', 'Valor', 'Data', 'Mês de referência', 'Observação', 'Origem'], ...ls.flatMap((l) => l.partes.map((p) => [nome(l.pessoaId), dest(p.destinoId), r$(p.valor), dataBR(l.data), l.mesRef, l.obs || '', l.origem || 'app']))];
  const planos = d.destinos.filter((x) => x.forma === 'contrato'); const limites = planos.flatMap((x) => x.plano.flatMap((p) => [p.de, p.ate])).concat(ls.map((l) => l.mesRef)).sort();
  const meses = [['Mês', 'Pessoa', 'Destino', 'Valor a pagar', 'Valor pago', 'Restante']];
  if (limites.length) for (let m = limites[0]; m <= limites[limites.length - 1]; m = somarMes(m, 1)) for (const p of d.pessoas) for (const x of planos) { const de = participa(x, p.id) ? devido(x, p.id, m) : 0; const pg = pago(d, p.id, x.id, m); if (de || pg) meses.push([m, p.nome, x.nome, r$(de), r$(pg), r$(falta(d, p.id, x, m))]); }
  const cxs = d.destinos.filter((x) => x.forma === 'caixinha');
  const caixinha = [['Caixinha', 'Mês', ...d.pessoas.map((p) => p.nome), 'Total no mês', 'Retirado', 'Acumulado', 'Saldo informado', 'Rendimento até o mês'],
    ...cxs.flatMap((x) => mesAMes(d, x.id).reverse().map((m) => [x.nome, m.mes, ...d.pessoas.map((p) => r$(m.porPessoa[p.id] || 0)), r$(m.colocado), r$(m.retirado), r$(m.acumulado), m.saldo === null ? '' : r$(m.saldo), m.rendimento === null ? '' : r$(m.rendimento)]))];
  const fornecedores = [['Destino', 'Mês de referência', 'Valor', 'Data', 'Como', 'Situação'], ...[...d.fornecedores].sort((a, b) => a.data.localeCompare(b.data)).map((f) => [dest(f.destinoId), f.mesRef, r$(f.valor), dataBR(f.data), f.meio === 'caixinha' ? 'Pela caixinha' : 'Arrecadado', f.aConferir ? 'A conferir' : ''])];
  return [['Resumo', resumo], ['Lançamentos', lancamentos], ['Meses', meses], ['Caixinha', caixinha], ['Fornecedores', fornecedores]].map(([n, linhas]) => ({ nome: n, linhas }));
}
