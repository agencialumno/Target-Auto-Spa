// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';

const m = vi.hoisted(() => ({ api: vi.fn(), reautenticar: vi.fn(), sair: vi.fn(), goto: vi.fn(), metodo: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: m.goto }));
vi.mock('$lib/api', () => ({ chamarApi: m.api }));
vi.mock('$lib/auth.svelte', () => ({ authStore: { reautenticar: m.reautenticar, sair: m.sair, metodoReautenticacao: m.metodo } }));
vi.mock('$lib/reserva.svelte', () => ({ reserva: { reiniciar: vi.fn() } }));

import ExcluirConta from './ExcluirConta.svelte';

beforeEach(() => {
  vi.clearAllMocks();
  m.metodo.mockReturnValue('senha');
  m.reautenticar.mockResolvedValue({});
  m.api.mockResolvedValue({ ok: true });
  m.sair.mockResolvedValue(undefined);
});

const abrir = async () => {
  render(ExcluirConta);
  await fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
  await fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
};
const botao = () => screen.getByRole('button', { name: 'Excluir definitivamente' });

describe('excluir minha conta', () => {
  it('duas etapas: só libera com EXCLUIR e a senha; reautentica antes de chamar o servidor', async () => {
    await abrir();
    expect(botao()).toBeDisabled();
    await fireEvent.input(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: 'excluir' } });
    expect(botao()).toBeDisabled();
    await fireEvent.input(screen.getByLabelText('Sua senha'), { target: { value: 's3nha' } });
    await fireEvent.click(botao());
    await waitFor(() => expect(m.goto).toHaveBeenCalledWith('/', { replaceState: true }));
    expect(m.reautenticar).toHaveBeenCalledWith('s3nha');
    expect(m.api).toHaveBeenCalledWith('excluir', { confirmacao: 'EXCLUIR' }, 'conta');
    expect(m.sair).toHaveBeenCalled();
  });

  it('Apple: sem campo de senha e envia o código', async () => {
    m.metodo.mockReturnValue('apple');
    m.reautenticar.mockResolvedValue({ appleCode: 'cod' });
    await abrir();
    expect(screen.queryByLabelText('Sua senha')).toBeNull();
    await fireEvent.input(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: 'EXCLUIR' } });
    await fireEvent.click(botao());
    await waitFor(() => expect(m.api).toHaveBeenCalledWith('excluir', { confirmacao: 'EXCLUIR', appleCode: 'cod' }, 'conta'));
  });

  it('erro do servidor: mostra a mensagem e não sai', async () => {
    m.api.mockRejectedValue(new Error('Contas da equipe não podem ser excluídas pelo aplicativo.'));
    await abrir();
    await fireEvent.input(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: 'EXCLUIR' } });
    await fireEvent.input(screen.getByLabelText('Sua senha'), { target: { value: 'x' } });
    await fireEvent.click(botao());
    expect(await screen.findByRole('alert')).toHaveTextContent('Contas da equipe');
    expect(m.sair).not.toHaveBeenCalled();
  });
});
