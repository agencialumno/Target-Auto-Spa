// @vitest-environment jsdom
// Login do painel web por e-mail/senha, pelo portão de admin. O Google fica desligado por padrão
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { createRawSnippet, flushSync } from 'svelte';
import '@testing-library/jest-dom/vitest';

const m = vi.hoisted(() => ({ sair: vi.fn(), google: vi.fn(), recuperar: vi.fn(), temPerfil: vi.fn(), entrar: vi.fn() }));
vi.mock('$lib/firebase', () => ({ db: {}, auth: {}, storage: {} }));
vi.mock('$lib/auth.svelte', async () => ({ authStore: (await import('./auth-falso.svelte')).falso }));
vi.mock('$lib/web/auth-web', () => ({ entrarComGoogleWeb: m.google, sairWeb: m.sair }));
vi.mock('./login-web', () => ({ enviarRecuperacao: m.recuperar, temPerfil: m.temPerfil }));

import { falso } from './auth-falso.svelte';
import { MENSAGEM_NEGADO } from '$lib/web/acesso-admin';
import Entrada from './Entrada.svelte';

const filho = createRawSnippet(() => ({ render: () => '<p>CONTEUDO-ADMIN</p>' }));
const GENERICA = 'E-mail ou senha incorretos.';

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(falso, { carregando: false, usuario: null, perfil: null, entrar: m.entrar });
  m.temPerfil.mockResolvedValue(true);
});

const digitar = async (email: string, senha: string) => {
  await fireEvent.input(screen.getByLabelText('E-mail'), { target: { value: email } });
  await fireEvent.input(screen.getByLabelText('Senha'), { target: { value: senha } });
};
const enviar = () => fireEvent.submit(screen.getByLabelText('E-mail').closest('form')!);

// Como o authStore real: o usuário aparece primeiro, o perfil chega depois
function loginCom(role: string) {
  m.entrar.mockImplementation(async () => {
    falso.usuario = { uid: 'u1', email: 'a@x.com' };
    flushSync();
    await new Promise((r) => setTimeout(r, 10));
    falso.perfil = { role };
  });
}

describe('login por e-mail e senha', () => {
  it('admin entra, mesmo com o perfil chegando depois do usuário', async () => {
    loginCom('admin');
    render(Entrada, { children: filho });
    await digitar(' a@x.com ', 'segredo');
    await enviar();
    expect(await screen.findByText('CONTEUDO-ADMIN')).toBeInTheDocument();
    expect(m.entrar).toHaveBeenCalledWith('a@x.com', 'segredo');
    expect(m.sair).not.toHaveBeenCalled();
  });

  it('não-admin: acesso negado e desconectado', async () => {
    loginCom('cliente');
    render(Entrada, { children: filho });
    await digitar('a@x.com', 'segredo');
    await enviar();
    await waitFor(() => expect(m.sair).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toHaveTextContent(MENSAGEM_NEGADO);
    expect(screen.queryByText('CONTEUDO-ADMIN')).not.toBeInTheDocument();
  });

  it('conta sem documento de perfil: negado', async () => {
    m.temPerfil.mockResolvedValue(false);
    falso.usuario = { uid: 'u2', email: 'b@x.com' };
    render(Entrada, { children: filho });
    await waitFor(() => expect(m.sair).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toHaveTextContent(MENSAGEM_NEGADO);
  });

  it.each(['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential', 'auth/user-disabled'])(
    '%s: mensagem genérica',
    async (code) => {
      m.entrar.mockRejectedValue({ code });
      render(Entrada, { children: filho });
      await digitar('a@x.com', 'errada');
      await enviar();
      expect(await screen.findByRole('alert')).toHaveTextContent(GENERICA);
    }
  );

  it('campos vazios ou e-mail inválido não chamam o login', async () => {
    render(Entrada, { children: filho });
    await enviar();
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o e-mail.');
    await digitar('torto', 'x');
    await enviar();
    expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido.');
    await digitar('a@x.com', '');
    await enviar();
    expect(screen.getByRole('alert')).toHaveTextContent('Informe a senha.');
    expect(m.entrar).not.toHaveBeenCalled();
  });

  it('durante a tentativa: botões desabilitados e sem envio duplo', async () => {
    m.entrar.mockReturnValue(new Promise(() => {}));
    render(Entrada, { children: filho });
    await digitar('a@x.com', 'x');
    await enviar();
    await enviar();
    expect(screen.getByRole('button', { name: 'Aguarde...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Esqueci minha senha' })).toBeDisabled();
    expect(m.entrar).toHaveBeenCalledTimes(1);
  });

  it('com o Google religado: ocupado nele também desabilita o botão Entrar', async () => {
    vi.stubEnv('VITE_LOGIN_GOOGLE', 'true');
    m.google.mockReturnValue(new Promise(() => {}));
    render(Entrada, { children: filho });
    await fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(screen.getByRole('button', { name: 'Aguarde...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled();
  });

  it('botão olho mostra e oculta a senha', async () => {
    render(Entrada, { children: filho });
    const olho = screen.getByRole('button', { name: 'Mostrar senha' });
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
    await fireEvent.click(olho);
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
    expect(olho).toHaveAttribute('aria-pressed', 'true');
  });

  it.each([null, 'auth/user-not-found'])('esqueci a senha (%s): resposta sempre genérica', async (code) => {
    if (code) m.recuperar.mockRejectedValue({ code });
    else m.recuperar.mockResolvedValue(undefined);
    render(Entrada, { children: filho });
    await digitar('a@x.com', '');
    await fireEvent.click(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Se o e-mail estiver cadastrado, enviamos as instruções.');
    expect(m.recuperar).toHaveBeenCalledWith('a@x.com');
  });
});
