// Catálogo de serviços MCP prontos para ligar. Os dados ficam em mcpCatalog.json, adaptados do
// projeto nanobot (HKUDS/nanobot, licença MIT; veja LICENCAS-DE-TERCEIROS.md) e traduzidos.
import fs from 'node:fs';

export const CATALOG = JSON.parse(fs.readFileSync(new URL('./mcpCatalog.json', import.meta.url), 'utf8'));
const byId = new Map(CATALOG.map(s => [s.id, s]));
export const findService = id => byId.get(String(id || '')) || null;

export const CATEGORIES = [
  ['productivity', 'Produtividade'], ['meetings', 'Reuniões'], ['email', 'E-mail'], ['web', 'Internet e navegador'], ['research', 'Pesquisa'], ['docs', 'Documentação técnica'],
  ['design', 'Design'], ['media', 'Imagem, vídeo e áudio'], ['publishing', 'Sites e publicação'], ['marketing', 'Marketing'], ['crm', 'Clientes e vendas'], ['analytics', 'Análise de dados'],
  ['database', 'Bancos de dados'], ['finance', 'Finanças'], ['business', 'Empresa'], ['code', 'Programação'], ['cloud', 'Nuvem e domínios'], ['life', 'Compras, viagem e treino']
].map(([id, name]) => ({ id, name }));

/** O que a tela precisa para montar o catálogo. */
export const catalogForUi = () => CATALOG.map(s => ({
  id: s.id, name: s.name, category: s.category, description: s.description, note: s.note || '', docs: s.docs, color: s.color, type: s.type,
  access: s.auth === 'oauth' ? 'oauth' : (s.fields || []).some(f => !f.optional) ? 'key' : 'open', ownClient: Boolean(s.ownClient),
  runner: s.type === 'stdio' ? s.command : '', local: /^http:\/\/127\./.test(s.url || ''),
  fields: (s.fields || []).map(({ name, label, optional, secret, placeholder }) => ({ name, label, optional: Boolean(optional), secret: Boolean(secret), placeholder: placeholder || '' }))
}));
