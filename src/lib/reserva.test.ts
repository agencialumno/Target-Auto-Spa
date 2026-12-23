import { describe, it, expect, beforeEach } from 'vitest';
import { reserva } from './reserva.svelte';
import { servicosBase } from './catalogo-base';
// Mesma lista de api-vercel/_lib/lavagem.js (o teste da API fixa o mesmo valor)
const IDS_COM_LAVAGEM = ['eco01', 'eco02', 'eco03', 'eco04', 'eco05', 'eco06', 'eco07', 'eco09', 'eco10'];

const ids = () => reserva.itens.map((s) => s.id);

beforeEach(() => reserva.reiniciar());

describe('reserva: no máximo um item que inclua lavagem', () => {
  it('Banho Geral + combo sugerido => só o combo, R$ 190 e 90 min', () => {
    reserva.escolher('eco03');
    reserva.alternarExtra('eco04');
    expect(ids()).toEqual(['eco04']);
    expect(reserva.principalId).toBe('eco04');
    expect(reserva.total).toBe(190);
    expect(reserva.subtotal).toBe(190);
    expect(reserva.duracaoTotal).toBe(90);
    expect(reserva.slotTotal).toBe(105);
    expect(reserva.avulso).toBe(false);
  });

  it('desmarcar o combo restaura o Banho Geral', () => {
    reserva.escolher('eco03');
    reserva.alternarExtra('eco04');
    reserva.alternarExtra('eco04');
    expect(ids()).toEqual(['eco03']);
    expect(reserva.principalId).toBe('eco03');
    expect(reserva.total).toBe(150);
    expect(reserva.duracaoTotal).toBe(60);
    expect(reserva.substituicao).toBeNull();
  });

  it('combo -> combo superior (eco04 -> eco06) mantém só o último e desmarcar volta ao eco04', () => {
    reserva.escolher('eco04');
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco06']);
    expect(reserva.total).toBe(350);
    expect(reserva.duracaoTotal).toBe(180);
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco04']);
  });

  it('troca encadeada eco03 -> eco04 -> eco06 desfaz direto para o eco03', () => {
    reserva.escolher('eco03');
    reserva.alternarExtra('eco04');
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco06']);
    expect(reserva.principalOriginalId).toBe('eco03');
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco03']);
  });

  it('extras sem lavagem (faróis) são preservados na troca e ao desfazer', () => {
    reserva.escolher('eco03');
    reserva.alternarExtra('eco08');
    reserva.alternarExtra('eco04');
    expect(ids()).toEqual(['eco04', 'eco08']);
    expect(reserva.total).toBe(440);
    expect(reserva.duracaoTotal).toBe(150);
    reserva.alternarExtra('eco04');
    expect(ids()).toEqual(['eco03', 'eco08']);
  });

  it('principal sem lavagem + dois extras com lavagem: mantém no máximo um', () => {
    reserva.escolher('eco08');
    reserva.alternarExtra('eco04');
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco08', 'eco06']);
    expect(ids().filter((i) => ['eco04', 'eco06'].includes(i))).toHaveLength(1);
    expect(reserva.total).toBe(600);
    reserva.alternarExtra('eco06');
    expect(ids()).toEqual(['eco08', 'eco04']);
  });

  it('extra comum liga e desliga normalmente; total = soma exata em centavos', () => {
    reserva.escolher('eco04');
    reserva.alternarExtra('eco08');
    expect(reserva.total).toBe(440);
    reserva.alternarExtra('eco08');
    expect(ids()).toEqual(['eco04']);
  });

  it('escolher outro principal zera extras e a substituição', () => {
    reserva.escolher('eco03');
    reserva.alternarExtra('eco04');
    reserva.escolher('eco02');
    expect(ids()).toEqual(['eco02']);
    expect(reserva.extras).toEqual([]);
    expect(reserva.substituicao).toBeNull();
  });

  it('insulfilm (avulso) não é afetado', () => {
    reserva.escolher('eco24');
    expect(reserva.avulso).toBe(true);
    expect(ids()).toEqual(['eco24']);
    expect(reserva.substituicao).toBeNull();
  });

  it('diferença líquida e conflito', () => {
    reserva.escolher('eco03');
    expect(reserva.conflitoDe('eco04')?.id).toBe('eco03');
    expect(reserva.diferencaCentavos('eco04')).toBe(4000);
    expect(reserva.conflitoDe('eco08')).toBeUndefined();
    expect(reserva.diferencaCentavos('eco08')).toBe(25000);
  });
});

describe('catálogo: incluiLavagem', () => {
  it('todo item com "Lavagem" em inclui tem incluiLavagem true, e vice-versa', () => {
    for (const s of servicosBase) {
      const texto = s.inclui.some((i) => /lavagem/i.test(i));
      expect(s.incluiLavagem, s.id).toBe(texto);
    }
  });

  it('a lista padrão do servidor espelha o catálogo', () => {
    expect(servicosBase.filter((s) => s.incluiLavagem).map((s) => s.id).sort()).toEqual([...IDS_COM_LAVAGEM].sort());
  });
});
