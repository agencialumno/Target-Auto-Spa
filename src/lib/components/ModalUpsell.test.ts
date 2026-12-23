// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';

vi.mock('$lib/firebase', () => ({ db: {}, auth: {}, storage: {} }));

import { servicos } from '$lib/catalogo.svelte';
import { reserva } from '$lib/reserva.svelte';
import ModalUpsell from './ModalUpsell.svelte';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
const norm = (t: string | null) => (t ?? '').replace(/\s/g, ' ');

beforeEach(() => {
  for (const s of servicos) Object.assign(s, { publicado: true, ativo: true });
  reserva.reiniciar();
  reserva.escolher('eco03'); // Banho Geral, R$ 150
});

const abrir = () => render(ModalUpsell, { aberto: true, onfechar: () => {}, oncontinuar: () => {} });

describe('ModalUpsell: combo que já inclui a lavagem', () => {
  it('mostra a troca, a diferença líquida e "Já inclui a lavagem"', () => {
    abrir();
    const botao = screen.getByRole('button', { name: /Polimento \+ Lavagem Geral/ });
    expect(botao).toHaveTextContent('Já inclui a lavagem');
    expect(botao).toHaveTextContent('Troca Banho Geral por este');
    expect(norm(botao.textContent)).toContain(`+ ${brl(200)}`); // 350 - 150
    expect(screen.getByRole('button', { name: /Continuar · / })).toHaveTextContent(brl(150));
  });

  it('marcar troca o item e o botão Continuar reflete o total correto; desmarcar restaura', async () => {
    abrir();
    const botao = screen.getByRole('button', { name: /Polimento \+ Lavagem Geral/ });
    await fireEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(norm(screen.getByRole('button', { name: /Continuar · / }).textContent)).toContain(brl(350));
    // a sugestão continua na lista (para poder desmarcar) e ainda mostra a troca
    expect(botao).toHaveTextContent('Troca Banho Geral por este');
    expect(reserva.itens.map((s) => s.id)).toEqual(['eco06']);

    await fireEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    expect(norm(screen.getByRole('button', { name: /Continuar · / }).textContent)).toContain(brl(150));
    expect(reserva.itens.map((s) => s.id)).toEqual(['eco03']);
  });

  it('extra comum (sem lavagem) mostra o preço cheio e nenhum aviso de troca', () => {
    reserva.escolher('eco06');
    abrir();
    const botao = screen.getByRole('button', { name: /Polimento de Faróis/ });
    expect(botao).not.toHaveTextContent('Troca');
    expect(botao).not.toHaveTextContent('Já inclui a lavagem');
    expect(norm(botao.textContent)).toContain(`+ ${brl(250)}`);
  });
});
