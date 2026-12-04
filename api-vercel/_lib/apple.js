// Revogação do "Sign in with Apple" na exclusão de conta (diretriz 5.1.1(v) da Apple).
// O app reautentica com a Apple e manda o authorizationCode; aqui ele vira um refresh token, que é revogado.
// Configuração (variáveis da Vercel): APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY_BASE64 (arquivo .p8)
// e, opcional, APPLE_CLIENT_ID (padrão: o bundle id do app). Nada disso é registrado em log.
import { createPrivateKey, sign } from 'node:crypto';
import { ErroHttp } from './usuarios.js';

const BASE = 'https://appleid.apple.com';
const BUNDLE_ID = 'br.com.lumno.targetautospa';

export function configApple(env = process.env) {
  const { APPLE_TEAM_ID: equipe, APPLE_KEY_ID: chaveId, APPLE_PRIVATE_KEY_BASE64: p8 } = env;
  if (!equipe || !chaveId || !p8) return null;
  return { equipe, chaveId, p8: Buffer.from(p8, 'base64').toString('utf8'), clientId: env.APPLE_CLIENT_ID || BUNDLE_ID };
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// "client secret" da Apple: JWT ES256 assinado com a chave .p8, válido por 5 minutos
export function clientSecretApple(cfg, agora = new Date()) {
  const iat = Math.floor(agora.getTime() / 1000);
  const corpo = `${b64({ alg: 'ES256', kid: cfg.chaveId })}.${b64({ iss: cfg.equipe, iat, exp: iat + 300, aud: BASE, sub: cfg.clientId })}`;
  const assinatura = sign('sha256', Buffer.from(corpo), { key: createPrivateKey(cfg.p8), dsaEncoding: 'ieee-p1363' });
  return `${corpo}.${assinatura.toString('base64url')}`;
}

export async function revogarApple(cfg, codigo, { fetchImpl = fetch, agora = new Date() } = {}) {
  const falha = () => new ErroHttp(502, 'Não foi possível desvincular a conta da Apple. Tente novamente.');
  const segredo = clientSecretApple(cfg, agora);
  const chamar = async (caminho, campos) => {
    let r;
    try {
      r = await fetchImpl(`${BASE}${caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: cfg.clientId, client_secret: segredo, ...campos }).toString()
      });
    } catch {
      throw falha();
    }
    if (!r.ok) {
      console.error('apple recusou:', caminho, r.status);
      throw falha();
    }
    return r;
  };
  const dados = await (await chamar('/auth/token', { code: codigo, grant_type: 'authorization_code' })).json().catch(() => ({}));
  if (typeof dados.refresh_token !== 'string') throw falha();
  await chamar('/auth/revoke', { token: dados.refresh_token, token_type_hint: 'refresh_token' });
}
