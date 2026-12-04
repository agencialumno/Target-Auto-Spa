// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import '@testing-library/jest-dom/vitest';

vi.mock('$app/state', () => ({ page: { url: new URL('http://x/privacidade') } }));

import Privacidade from './routes/privacidade/+page.svelte';
import Termos from './routes/termos/+page.svelte';
import Suporte from './routes/suporte/+page.svelte';

describe('páginas públicas', () => {
  it.each([
    ['Política de Privacidade', Privacidade],
    ['Termos de Uso', Termos],
    ['Suporte', Suporte]
  ])('%s: título, links entre elas e contato', (titulo, Pagina) => {
    render(Pagina);
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument();
    for (const href of ['/privacidade', '/termos', '/suporte']) expect(document.querySelector(`nav a[href="${href}"]`)).not.toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).not.toBeNull();
    expect(document.title).toBe(`${titulo} · Target Auto Spa`);
  });
  it('ficam fora do portão de admin (só /admin passa pela Entrada)', () => {
    for (const r of ['privacidade', 'termos', 'suporte']) expect(existsSync(join(__dirname, 'routes', r, '+layout.svelte'))).toBe(false);
    expect(readFileSync(join(__dirname, 'routes/+layout.svelte'), 'utf8')).not.toContain('Entrada');
  });
});
