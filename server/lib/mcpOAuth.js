// Entrada pelo navegador (OAuth 2.1 com PKCE) para servidores MCP remotos: descobre o servidor de login,
// registra a Cazia como aplicativo, troca o código por um token e renova o token quando ele vence.
// Segue a especificação de autorização do MCP (RFC 9728, 8414, 7591, 8707, 9207).
// Este arquivo não guarda nada: quem grava os tokens é o connectors.js.
import crypto from 'node:crypto';
import { assertPublicUrl } from './web.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const TIMEOUT = 20_000;
const MAX_BODY = 512 * 1024;
const LOOPBACK_HOST = /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/i;

/** Só https; http é aceito apenas neste computador (servidores MCP locais, como o do Figma). */
export function checkServerUrl(raw) {
  let url;
  try { url = new URL(String(raw || '').trim()); } catch { throw fail('Endereço inválido.'); }
  if (url.username || url.password) throw fail('O endereço não pode ter usuário e senha.');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK_HOST.test(url.hostname))) throw fail('O endereço precisa começar com https://');
  return url;
}

/** Endereços vindos dos metadados do serviço: nunca podem apontar para a rede interna (a não ser que o próprio servidor seja local). */
async function guard(raw, local) {
  const url = checkServerUrl(raw);
  if (local && LOOPBACK_HOST.test(url.hostname)) return url;
  if (url.protocol !== 'https:') throw fail('O endereço de login do serviço não é seguro (https).');
  await assertPublicUrl(url.toString());
  return url;
}

async function request(raw, options = {}, { local = false } = {}) {
  let url = await guard(raw, local);
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    const location = response.headers.get('location');
    // Só pedidos de leitura seguem redirecionamento: segredos nunca vão para outro endereço.
    if (response.status >= 300 && response.status < 400 && location && (options.method || 'GET') === 'GET') { url = await guard(new URL(location, url).toString(), local); continue; }
    return response;
  }
  throw fail('Redirecionamentos demais.');
}

async function readJson(response) {
  const text = (await response.text()).slice(0, MAX_BODY);
  try { return JSON.parse(text); } catch { return null; }
}
async function getJson(url, ctx) {
  try {
    const response = await request(url, { headers: { Accept: 'application/json', 'MCP-Protocol-Version': '2025-06-18' } }, ctx);
    if (!response.ok) { await response.body?.cancel().catch(() => {}); return null; }
    const data = await readJson(response);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

/** Lê um parâmetro do cabeçalho WWW-Authenticate. */
export function challengeParam(header, name) {
  const match = new RegExp(`(?:^|[\\s,])${name}=(?:"([^"]*)"|([^\\s,]+))`, 'i').exec(String(header || ''));
  return match ? match[1] ?? match[2] : '';
}

const wellKnown = (raw, name) => {
  const url = new URL(raw);
  const tail = url.pathname.replace(/\/+$/, '');
  return [...new Set([...(tail ? [`${url.origin}/.well-known/${name}${tail}`] : []), `${url.origin}/.well-known/${name}`])];
};
const sameUrl = (a, b) => String(a || '').replace(/\/+$/, '') === String(b || '').replace(/\/+$/, '');

/** Descobre onde entrar: servidor de autorização, endereços de login e de token e permissões pedidas. */
export async function discover(serverUrl) {
  const server = checkServerUrl(serverUrl);
  const local = LOOPBACK_HOST.test(server.hostname);
  const ctx = { local };
  // 1) O servidor responde 401 dizendo onde estão os metadados.
  let challenge = '';
  try {
    const response = await request(server.toString(), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'cazia', version: '1.0.0' } } })
    }, ctx);
    challenge = response.status === 401 || response.status === 403 ? response.headers.get('www-authenticate') || '' : '';
    await response.body?.cancel().catch(() => {});
  } catch (error) {
    if (error.status) throw error;
    throw fail(`Não consegui falar com ${server.host}. Confira a internet e o endereço.`, 502);
  }
  const hinted = challengeParam(challenge, 'resource_metadata');
  let resource = null;
  for (const url of [...(hinted ? [hinted] : []), ...wellKnown(server.toString(), 'oauth-protected-resource')]) {
    resource = await getJson(url, ctx);
    if (resource) break;
  }
  // O recurso precisa ser este servidor: evita que um servidor peça um token que vale para outro.
  if (resource?.resource) {
    let declared;
    try { declared = new URL(resource.resource); } catch { throw fail('O serviço informou um endereço de recurso inválido.', 502); }
    if (declared.origin !== server.origin) throw fail('O serviço informou o endereço de outro servidor. Por segurança, não continuei.', 502);
  }
  const listed = (Array.isArray(resource?.authorization_servers) ? resource.authorization_servers : []).filter(s => typeof s === 'string');
  // 2) Metadados do servidor de autorização.
  let meta = null;
  let issuer = '';
  for (const candidate of listed.length ? listed.slice(0, 3) : [server.origin]) {
    let base;
    try { base = (await guard(candidate, local)).toString(); } catch { continue; }
    const tail = new URL(base).pathname.replace(/\/+$/, '');
    const urls = [...wellKnown(base, 'oauth-authorization-server'), ...wellKnown(base, 'openid-configuration'), ...(tail ? [`${new URL(base).origin}${tail}/.well-known/openid-configuration`] : [])];
    for (const url of urls) {
      const found = await getJson(url, ctx);
      if (!found?.authorization_endpoint || !found?.token_endpoint) continue;
      // Quem responde tem de se identificar com o mesmo endereço em que foi achado (RFC 8414): sem isso, um serviço
      // mal-intencionado poderia se passar por outro e receber o código de entrada dele.
      if (found.issuer && !sameUrl(found.issuer, candidate)) throw fail('O serviço de login se identificou com o endereço de outro. Por segurança, não continuei.', 502);
      meta = found; issuer = candidate; break;
    }
    if (meta) break;
  }
  if (!meta) {
    if (listed.length) throw fail('O serviço não informou como entrar (metadados de login ausentes).', 502);
    // Servidores antigos: caminhos padrão na raiz do próprio servidor.
    if (!challenge) throw fail('Este servidor não oferece entrada pelo navegador.', 502);
    issuer = server.origin;
    meta = { authorization_endpoint: `${server.origin}/authorize`, token_endpoint: `${server.origin}/token`, registration_endpoint: `${server.origin}/register`, guessed: true };
  }
  for (const key of ['authorization_endpoint', 'token_endpoint', 'registration_endpoint']) if (meta[key]) await guard(meta[key], local);
  if (Array.isArray(meta.code_challenge_methods_supported) && !meta.code_challenge_methods_supported.includes('S256')) throw fail('O serviço não aceita o método de segurança exigido (PKCE S256).', 502);
  const scopes = challengeParam(challenge, 'scope') || (Array.isArray(resource?.scopes_supported) ? resource.scopes_supported.join(' ') : '');
  return {
    local, issuer,
    resource: String(resource?.resource || server.toString()),
    authorizationEndpoint: meta.authorization_endpoint, tokenEndpoint: meta.token_endpoint, registrationEndpoint: meta.registration_endpoint || '',
    authMethods: Array.isArray(meta.token_endpoint_auth_methods_supported) ? meta.token_endpoint_auth_methods_supported : [],
    issParam: meta.authorization_response_iss_parameter_supported === true,
    scope: withOffline(scopes, meta.scopes_supported)
  };
}
/** Pede também o acesso prolongado quando o serviço oferece, para não precisar entrar de novo a cada hora. */
function withOffline(scopes, supported) {
  const list = scopes.split(/\s+/).filter(Boolean);
  if (list.length && Array.isArray(supported) && supported.includes('offline_access') && !list.includes('offline_access')) list.push('offline_access');
  return list.join(' ');
}

export const clientMethod = (methods, hasSecret) => {
  if (!hasSecret) return 'none';
  if (methods.includes('client_secret_basic') && !methods.includes('client_secret_post')) return 'client_secret_basic';
  return methods.includes('client_secret_post') || methods.length ? 'client_secret_post' : 'client_secret_basic';
};

/** Registra a Cazia no serviço (registro dinâmico). Devolve { clientId, clientSecret, method }. */
export async function registerClient(meta, redirectUri) {
  if (!meta.registrationEndpoint) throw Object.assign(fail('Este serviço exige um aplicativo próprio: crie um no site dele e informe o Client ID (e o Client Secret, se houver) nas opções do conector.'), { needsClient: true });
  const wanted = !meta.authMethods.length || meta.authMethods.includes('none') ? 'none' : clientMethod(meta.authMethods, true);
  const response = await request(meta.registrationEndpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ client_name: 'Cazia', redirect_uris: [redirectUri], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: wanted, ...(meta.scope ? { scope: meta.scope } : {}) })
  }, meta);
  const data = await readJson(response);
  if (!response.ok || !data?.client_id) {
    const reason = data?.error_description || data?.error || `resposta ${response.status}`;
    throw Object.assign(fail(`O serviço não aceitou registrar a Cazia (${String(reason).slice(0, 200)}). Alguns exigem um aplicativo próprio: informe o Client ID nas opções do conector.`, 502), { needsClient: true });
  }
  return { clientId: String(data.client_id), clientSecret: data.client_secret ? String(data.client_secret) : '', method: data.token_endpoint_auth_method || clientMethod(meta.authMethods, Boolean(data.client_secret)) };
}

const b64url = buffer => buffer.toString('base64url');

/** Monta o endereço de login e o que precisa ser lembrado até a volta. */
export function startAuthorization(meta, client, redirectUri) {
  const verifier = b64url(crypto.randomBytes(48));
  const state = b64url(crypto.randomBytes(32));
  const url = new URL(meta.authorizationEndpoint);
  const set = (k, v) => url.searchParams.set(k, v);
  set('response_type', 'code'); set('client_id', client.clientId); set('redirect_uri', redirectUri); set('state', state);
  set('code_challenge', b64url(crypto.createHash('sha256').update(verifier).digest())); set('code_challenge_method', 'S256');
  set('resource', meta.resource);
  if (meta.scope) set('scope', meta.scope);
  // O Google só devolve o token de renovação com estes dois parâmetros.
  if (/(^|\.)accounts\.google\.com$/.test(url.hostname)) { set('access_type', 'offline'); set('prompt', 'consent'); url.searchParams.delete('resource'); }
  return { url: url.toString(), state, verifier };
}

async function tokenRequest(meta, client, params) {
  const body = new URLSearchParams(params);
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  if (client.clientSecret && client.method === 'client_secret_basic') headers.Authorization = `Basic ${Buffer.from(`${encodeURIComponent(client.clientId)}:${encodeURIComponent(client.clientSecret)}`).toString('base64')}`;
  else { body.set('client_id', client.clientId); if (client.clientSecret) body.set('client_secret', client.clientSecret); }
  const response = await request(meta.tokenEndpoint, { method: 'POST', headers, body }, meta);
  const data = await readJson(response);
  if (!response.ok || !data?.access_token) {
    const code = String(data?.error || '');
    throw Object.assign(fail(`O serviço recusou a entrada (${String(data?.error_description || code || `resposta ${response.status}`).slice(0, 200)}).`, 502), { oauthError: code || (response.status === 400 || response.status === 401 ? 'invalid_grant' : '') });
  }
  if (data.token_type && !/^bearer$/i.test(data.token_type)) throw fail('O serviço devolveu um tipo de token que a Cazia não usa.', 502);
  const seconds = Number(data.expires_in);
  return { accessToken: String(data.access_token), refreshToken: data.refresh_token ? String(data.refresh_token) : '', expiresAt: Number.isFinite(seconds) && seconds > 0 ? Date.now() + seconds * 1000 : 0 };
}
const resourceParam = meta => (/(^|\.)googleapis\.com$/.test(new URL(meta.tokenEndpoint).hostname) ? {} : { resource: meta.resource });

export const exchangeCode = (meta, client, { code, verifier, redirectUri }) => tokenRequest(meta, client, { grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier, ...resourceParam(meta) });

export async function refreshTokens(meta, client, refreshToken) {
  const next = await tokenRequest(meta, client, { grant_type: 'refresh_token', refresh_token: refreshToken, ...resourceParam(meta) });
  return { ...next, refreshToken: next.refreshToken || refreshToken };
}
