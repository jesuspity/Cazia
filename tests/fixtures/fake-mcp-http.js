// Servidor MCP por HTTP com entrada OAuth, só para testes (roda neste computador, sem serviço real).
import http from 'node:http';
import crypto from 'node:crypto';

export async function startFakeService({ tools, oauth = true, sse = false, key = '', keyHeader = 'authorization', issParam = false, registration = true, resourceOrigin = '', issuer = '', hangInitialized = false } = {}) {
  const state = { calls: [], registered: [], codes: new Map(), access: new Set(), refresh: new Map(), refreshes: 0, sessions: new Set(), open: new Set(), headers: [] };
  const list = tools || [
    { name: 'search-pages', description: 'Procura páginas', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } },
    { name: 'create-page', description: 'Cria uma página', inputSchema: { type: 'object', properties: { title: { type: 'string' } } } }
  ];
  const issue = () => { const a = crypto.randomUUID(); const r = crypto.randomUUID(); state.access.add(a); state.refresh.set(r, true); return { access_token: a, refresh_token: r, token_type: 'Bearer', expires_in: 3600 }; };
  const server = http.createServer(async (req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const url = new URL(req.url, base);
    let body = ''; for await (const c of req) body += c;
    const json = (status, data, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(data)); };
    if (oauth && url.pathname.startsWith('/.well-known/oauth-protected-resource')) return json(200, { resource: `${resourceOrigin || base}/mcp`, authorization_servers: [base], scopes_supported: ['ler', 'escrever'] });
    if (oauth && url.pathname === '/.well-known/oauth-authorization-server') return json(200, { issuer: issuer || base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, ...(registration ? { registration_endpoint: `${base}/register` } : {}), code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['ler', 'escrever', 'offline_access'], authorization_response_iss_parameter_supported: issParam });
    if (url.pathname === '/register') { const data = JSON.parse(body); state.registered.push(data); return json(201, { client_id: `cliente-${state.registered.length}`, ...data }); }
    if (url.pathname === '/token') {
      const p = new URLSearchParams(body);
      if (p.get('grant_type') === 'authorization_code') {
        const saved = state.codes.get(p.get('code')); state.codes.delete(p.get('code'));
        const challenge = crypto.createHash('sha256').update(p.get('code_verifier') || '').digest('base64url');
        if (!saved || saved.challenge !== challenge || saved.redirect !== p.get('redirect_uri') || p.get('resource') !== `${base}/mcp`) return json(400, { error: 'invalid_grant' });
        return json(200, issue());
      }
      state.refreshes += 1;
      if (!state.refresh.delete(p.get('refresh_token'))) return json(400, { error: 'invalid_grant' });
      return json(200, issue());
    }
    if (url.pathname !== '/mcp') return json(404, {});
    state.headers.push(req.headers);
    if (req.method === 'DELETE') { state.sessions.delete(req.headers['mcp-session-id']); res.writeHead(200); return res.end(); }
    if (req.method === 'GET') { res.writeHead(405); return res.end(); }
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (oauth && !state.access.has(token)) return json(401, {}, { 'WWW-Authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"` });
    if (key && req.headers[keyHeader] !== key && url.searchParams.get('chave') !== key) return json(401, {});
    const m = JSON.parse(body);
    if (m.id === undefined && hangInitialized) return undefined; // nunca responde ao aviso
    if (m.id === undefined) { res.writeHead(202); return res.end(); }
    const headers = {};
    if (m.method === 'initialize') { const id = crypto.randomUUID(); state.sessions.add(id); headers['Mcp-Session-Id'] = id; } else if (!state.sessions.has(req.headers['mcp-session-id'])) return json(404, { error: { message: 'sessão desconhecida' } });
    let result = {};
    if (m.method === 'initialize') result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'falso', version: '1' } };
    if (m.method === 'tools/list') result = { tools: list };
    if (m.method === 'tools/call') { state.calls.push(m.params); result = m.params.name === 'quebra' ? { isError: true, content: [{ type: 'text', text: 'não deu certo' }] } : { content: [{ type: 'text', text: `feito ${m.params.name} ${JSON.stringify(m.params.arguments)}` }] }; }
    const reply = { jsonrpc: '2.0', id: m.id, result };
    if (!sse) return json(200, reply, headers);
    // Fluxo que fica aberto depois da resposta, como fazem alguns serviços.
    res.writeHead(200, { 'Content-Type': 'text/event-stream', ...headers });
    const text = `event: message\r\ndata: ${JSON.stringify(reply)}\r\n\r\n`;
    res.write(': oi\r\n\r\n'); res.write(text.slice(0, 20)); setTimeout(() => res.write(text.slice(20)), 5);
    state.open.add(res); res.on('close', () => state.open.delete(res));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    state, base, url: `${base}/mcp`,
    /** Faz o papel da pessoa clicando em "Autorizar" no navegador. */
    approve(loginUrl) { const u = new URL(loginUrl); const code = crypto.randomUUID(); state.codes.set(code, { challenge: u.searchParams.get('code_challenge'), redirect: u.searchParams.get('redirect_uri') }); return { code, state: u.searchParams.get('state'), params: u.searchParams }; },
    expireAll() { state.access.clear(); },
    stop: () => new Promise(r => { for (const res of state.open) res.destroy(); server.closeAllConnections(); server.close(r); })
  };
}
