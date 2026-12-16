// Google Drive por link: baixa um arquivo compartilhado como "Qualquer pessoa com o link".
// Só fala com endereços do Google montados a partir do ID (nunca com o link colado em si).
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED = /^(?:[a-z0-9-]+\.)*(?:google\.com|googleusercontent\.com)$/i;

const EXPORTS = {
  document: { format: 'docx', ext: 'docx' },
  spreadsheets: { format: 'xlsx', ext: 'xlsx' },
  presentation: { format: 'pptx', ext: 'pptx' },
  drawings: { format: 'pdf', ext: 'pdf' }
};

/** Entende links do Drive, Documentos, Planilhas e Apresentações. */
export function parseDriveLink(input) {
  const text = String(input || '').trim();
  let url;
  try { url = new URL(text); } catch { throw fail('Cole o link do arquivo no Google Drive.'); }
  if (!/(^|\.)google\.com$/i.test(url.hostname)) throw fail('O link precisa ser do Google Drive (drive.google.com ou docs.google.com).');
  if (/\/folders\//.test(url.pathname)) throw fail('Links de pasta não podem ser baixados assim. Abra a pasta e copie o link de cada arquivo, ou use “Escolher do Google Drive”.');
  const doc = url.pathname.match(/^\/(document|spreadsheets|presentation|drawings)\/d\/([\w-]{10,})/);
  if (doc) return { id: doc[2], kind: doc[1] };
  const file = url.pathname.match(/\/file\/d\/([\w-]{10,})/) || [null, url.searchParams.get('id')];
  if (file[1] && /^[\w-]{10,}$/.test(file[1])) return { id: file[1], kind: 'file' };
  throw fail('Não reconheci o link. Use “Compartilhar → Copiar link” no Google Drive.');
}

async function safeFetch(start) {
  let url = start;
  for (let hop = 0; hop < 6; hop += 1) {
    const host = new URL(url).hostname;
    if (!ALLOWED.test(host)) throw fail('O Google redirecionou para um endereço inesperado.');
    const response = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'Cazia' }, signal: AbortSignal.timeout(60000) });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) { url = new URL(response.headers.get('location'), url).href; continue; }
    return response;
  }
  throw fail('Redirecionamentos demais.');
}

const filenameOf = response => {
  const cd = response.headers.get('content-disposition') || '';
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* segue */ } }
  return cd.match(/filename="?([^";]+)"?/i)?.[1] || '';
};

/** Baixa o arquivo. Devolve { name, type, buffer }. */
export async function downloadDriveLink(input) {
  const { id, kind } = parseDriveLink(input);
  const exp = EXPORTS[kind];
  const start = exp
    ? `https://docs.google.com/${kind}/d/${id}/export?format=${exp.format}`
    : `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
  const response = await safeFetch(start);
  const type = (response.headers.get('content-type') || '').split(';')[0];
  if (response.status === 404) throw fail('Arquivo não encontrado.', 404);
  if (!response.ok || type === 'text/html') {
    throw fail('Não consegui baixar: o arquivo precisa estar compartilhado como “Qualquer pessoa com o link”. Para arquivos privados, use “Escolher do Google Drive”.', 403);
  }
  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_BYTES) throw fail('O arquivo passa de 50 MB.');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw fail('O arquivo passa de 50 MB.');
  let name = filenameOf(response) || `arquivo-do-drive${exp ? `.${exp.ext}` : ''}`;
  if (exp && !name.toLowerCase().endsWith(`.${exp.ext}`)) name += `.${exp.ext}`;
  return { name: name.replace(/[/\\]/g, '_').slice(0, 150), type: type || 'application/octet-stream', buffer };
}
