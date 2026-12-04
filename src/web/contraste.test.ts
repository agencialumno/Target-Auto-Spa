// Contraste WCAG AA dos pares texto/fundo do painel web, com os valores reais de src/app.css.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ler = (f: string) => readFileSync(join(__dirname, f), 'utf8');
const cores = Object.fromEntries([...ler('../app.css').matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const webCss = ler('web.css');
// Dentro da folha, web.css redefine variáveis (ex.: --texto-suave)
const naFolha = Object.fromEntries(
  [...(webCss.match(/^\.folha \{([^}]*)\}/m)?.[1] ?? '').matchAll(/(--[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)/g)].map((m) => [m[1], m[2]])
);

function luz(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function razao(texto: string, fundo: string) {
  const [a, b] = [luz(cores[texto]), luz(cores[fundo])].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const CLAROS = ['--folha', '--card', '--info-fundo', '--destaque-fundo'];
const NA_FOLHA: [string, string][] = [
  ...CLAROS.flatMap((f): [string, string][] => [['--texto', f], ['--texto-suave', f]]),
  ['--teal-700', '--folha'], ['--teal-700', '--info-fundo'], ['--teal-700', '--card'], // links e selo neutro
  ['--ok-texto', '--ok-fundo'], ['--aviso-texto', '--aviso-fundo'], ['--white', '--erro'], // selos e alerta
  ['--erro', '--folha'], ['--erro', '--card'],
  ['--texto-suave-aa', '--card'] // placeholder dos campos do login
];
const NO_ESCURO: [string, string][] = [
  ...['--navy-900', '--navy-700', '--superficie'].flatMap((f): [string, string][] => [
    ['--texto-claro', f], ['--texto-claro-suave', f], ['--silver', f]
  ]),
  ['--navy-900', '--gold-500'], // botão dourado e item ativo do menu
  ['--gold-500', '--navy-900'], ['--gold-500', '--navy-700'],
  ['--erro-vivo', '--superficie'], // erro do login
  ['--white', '--navy-900'], ['--white', '--navy-700']
];

describe('contraste AA do painel web', () => {
  // Todo texto aqui é conferido no limite do texto normal (4,5:1), mesmo quando é grande
  it.each(NA_FOLHA)('folha clara: %s sobre %s', (t, f) => {
    expect(razao(naFolha[t] ?? t, f)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(NO_ESCURO)('fundo escuro/dourado: %s sobre %s', (t, f) => {
    expect(razao(t, f)).toBeGreaterThanOrEqual(4.5);
  });
  // Texto do separador "ou" é --texto-claro-suave sobre --superficie (já na lista acima).
  // Borda não é texto: mínimo de 3:1 para o contorno do campo sobre o card escuro
  it('borda do campo do login se distingue do card', () => {
    expect(razao('--card-borda', '--superficie')).toBeGreaterThanOrEqual(3);
  });
  it('texto do botão do Google sobre branco', () => {
    expect(razao('--texto', '--white')).toBeGreaterThanOrEqual(4.5);
  });
  it('dourado só é cor de texto onde o fundo é escuro (nenhum no CSS próprio do painel)', () => {
    const arquivos = (readdirSync(__dirname, { recursive: true }) as string[]).filter((f) => /\.(svelte|css)$/.test(f));
    for (const f of arquivos) expect(ler(f), f).not.toMatch(/(?<![-\w])color\s*:\s*var\(--gold/);
  });
});
