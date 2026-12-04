// @vitest-environment jsdom
// "Entrar com Apple" só aparece no iOS
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/firebase', () => ({ db: {}, auth: {}, storage: {} }));
vi.mock('$lib/auth.svelte', () => ({ authStore: { carregando: false, usuario: null, perfil: null, erro: '' } }));

import Pagina from './+page.svelte';
import { ehIOS } from '$lib/plataforma';

const aparelho = (userAgent: string, maxTouchPoints = 5) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true });
};
afterEach(() => vi.restoreAllMocks());

describe('botão Entrar com Apple', () => {
  it('Android: só o Google', () => {
    aparelho('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36');
    render(Pagina);
    expect(screen.getByRole('button', { name: 'Google' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apple' })).toBeNull();
  });
  it.each(['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'])('iOS (%s): aparece', (ua) => {
    aparelho(ua);
    render(Pagina);
    expect(screen.getByRole('button', { name: 'Apple' })).toBeInTheDocument();
  });
  it('computador Mac (sem toque) não conta como iOS', () => {
    expect(ehIOS({ userAgent: 'Macintosh', maxTouchPoints: 0 })).toBe(false);
  });
});
