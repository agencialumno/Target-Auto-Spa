// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';

const m = vi.hoisted(() => ({
  auth: { perfil: { role: 'admin' } as { role: string } | null },
  cancelar: vi.fn(),
  agendamentos: [] as any[]
}));

vi.mock('$lib/firebase', () => ({ db: {}, auth: {}, storage: {} }));
vi.mock('$lib/auth.svelte', () => ({ authStore: m.auth }));
vi.mock('$lib/app.svelte', () => ({
  app: {
    cancelar: m.cancelar,
    get agendamentos() {
      return m.agendamentos;
    },
    funcionarios: [],
    funcionariosPara: () => []
  },
  ordemStatus: ['agendado', 'em_andamento', 'finalizado'],
  rotuloStatus: { agendado: 'Agendado', em_andamento: 'Em atendimento', finalizado: 'Finalizado', cancelado: 'Cancelado' }
}));
vi.mock('./Checklist360.svelte', () => ({ default: () => {} })); // fora do foco deste teste

import CancelarAgendamento from './CancelarAgendamento.svelte';
import DetalheOperacao from './DetalheOperacao.svelte';
import { podeCancelar, AVISO_PAGO } from '$lib/agendamentos';

const ag = (extra: Record<string, unknown> = {}) =>
  ({
    id: 'a1',
    status: 'agendado',
    itens: [{ servicoId: 's', nome: 'Banho', precoCentavos: 5000 }],
    total: 5000,
    data: '2030-06-10',
    hora: '09:00',
    clienteNome: 'Ana',
    veiculo: { modelo: 'Gol', placa: 'ABC1D23' },
    pagamento: null,
    ...extra
  }) as any;

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.perfil = { role: 'admin' };
  m.cancelar.mockResolvedValue({ pago: false });
});

describe('podeCancelar (papel x status)', () => {
  it.each([
    ['admin', 'agendado', true],
    ['admin', 'em_andamento', true],
    ['admin', 'finalizado', false],
    ['admin', 'cancelado', false],
    ['gerente', 'agendado', true],
    ['gerente', 'em_andamento', true],
    ['gerente', 'finalizado', false],
    ['cliente', 'agendado', true],
    ['cliente', 'em_andamento', false],
    ['funcionario', 'agendado', false],
    [undefined, 'agendado', false]
  ])('%s com %s => %s', (papel, status, esperado) => {
    expect(podeCancelar({ status } as any, papel as string)).toBe(esperado);
  });
});

describe('botão e confirmação', () => {
  it('aparece para admin e gerente com o status em aberto; some em concluído, cancelado e para funcionário', () => {
    for (const [papel, status, vê] of [
      ['admin', 'agendado', true],
      ['gerente', 'em_andamento', true],
      ['admin', 'finalizado', false],
      ['gerente', 'cancelado', false],
      ['funcionario', 'agendado', false]
    ] as const) {
      m.auth.perfil = { role: papel };
      const { unmount } = render(CancelarAgendamento, { ag: ag({ status }) });
      expect(!!screen.queryByRole('button', { name: 'Cancelar agendamento' })).toBe(vê);
      unmount();
    }
  });

  it('pede confirmação, só chama a API ao confirmar e envia o motivo', async () => {
    render(CancelarAgendamento, { ag: ag() });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }));
    expect(m.cancelar).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await fireEvent.input(screen.getByRole('textbox'), { target: { value: 'cliente pediu' } });
    await fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar agendamento' }).at(-1)!);
    await waitFor(() => expect(m.cancelar).toHaveBeenCalledWith('a1', 'cliente pediu'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('"Voltar" fecha sem cancelar; o motivo é limitado a 200 caracteres', async () => {
    render(CancelarAgendamento, { ag: ag() });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }));
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '200');
    await fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(m.cancelar).not.toHaveBeenCalled();
  });

  it('pago: avisa antes de confirmar e mostra o aviso devolvido pelo servidor depois', async () => {
    m.cancelar.mockResolvedValue({ pago: true, aviso: AVISO_PAGO });
    render(CancelarAgendamento, { ag: ag({ pagamento: { status: 'pago' } }) });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Agendamento pago: faça o reembolso manualmente no Asaas.');
    await fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar agendamento' }).at(-1)!);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(AVISO_PAGO));
  });

  it('não pago: sem aviso de reembolso', async () => {
    render(CancelarAgendamento, { ag: ag({ pagamento: { status: 'pendente' } }) });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }));
    expect(screen.queryByText(/reembolso/i)).not.toBeInTheDocument();
  });

  it('erro do servidor aparece na caixa e ela continua aberta', async () => {
    m.cancelar.mockRejectedValue(new Error('Este agendamento já foi concluído e não pode ser cancelado.'));
    render(CancelarAgendamento, { ag: ag() });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }));
    await fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar agendamento' }).at(-1)!);
    expect(await screen.findByRole('alert')).toHaveTextContent('já foi concluído');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('detalhe do agendamento (admin e gerente)', () => {
  it('mostra o botão só quando a tela permite cancelar (funcionário não passa a opção)', () => {
    m.agendamentos = [ag()];
    const { unmount } = render(DetalheOperacao, { id: 'a1', voltar: '/x', cancelavel: true });
    expect(screen.getByRole('button', { name: 'Cancelar agendamento' })).toBeInTheDocument();
    unmount();
    render(DetalheOperacao, { id: 'a1', voltar: '/x' });
    expect(screen.queryByRole('button', { name: 'Cancelar agendamento' })).not.toBeInTheDocument();
  });

  it('agendamento concluído ou cancelado não mostra o botão', () => {
    for (const status of ['finalizado', 'cancelado']) {
      m.agendamentos = [ag({ status })];
      const { unmount } = render(DetalheOperacao, { id: 'a1', voltar: '/x', cancelavel: true });
      expect(screen.queryByRole('button', { name: 'Cancelar agendamento' })).not.toBeInTheDocument();
      unmount();
    }
  });
});
