import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as empresa from './empresa';

const RAIZ = join(__dirname, '..');

describe('dados da empresa', () => {
  it('as URLs públicas saem de um único domínio em https', () => {
    for (const u of [empresa.URL_PRIVACIDADE, empresa.URL_TERMOS, empresa.URL_SUPORTE]) {
      expect(u.startsWith(`${empresa.URL_SITE_PUBLICO}/`)).toBe(true);
    }
    expect(empresa.URL_SITE_PUBLICO).toMatch(/^https:\/\//);
  });

  // Só na release (CI_RELEASE=true): no dia a dia os campos podem estar em branco
  it.runIf(process.env.CI_RELEASE === 'true')('release: nenhum "[PREENCHER]" no que vai para a build', () => {
    const pendentes = (readdirSync(RAIZ, { recursive: true }) as string[])
      .filter((f) => /\.(ts|svelte|html)$/.test(f) && !/\.test\.ts$/.test(f))
      .filter((f) => /['">]\[PREENCHER\]/.test(readFileSync(join(RAIZ, f), 'utf8')));
    expect(pendentes).toEqual([]);
  });
});
