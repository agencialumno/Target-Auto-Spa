import { describe, it, expect } from 'vitest';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const python = process.platform === 'win32' ? 'python' : 'python3';
const temPython = (() => {
  try {
    execFileSync(python, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const raiz = join(__dirname, '../..');
const plist = readFileSync(join(raiz, 'src-tauri/PrivacyInfo.xcprivacy'), 'utf8');

describe('manifesto de privacidade do iOS', () => {
  it('sem rastreamento, com os dados declarados em LOJAS.md', () => {
    expect(plist).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    for (const t of ['Name', 'EmailAddress', 'PhoneNumber', 'PhotosorVideos', 'PurchaseHistory', 'OtherUserContent', 'UserID']) {
      expect(plist).toContain(`<string>NSPrivacyCollectedDataType${t}</string>`);
    }
  });
  it('APIs required reason com motivo', () => {
    expect(plist).toContain('NSPrivacyAccessedAPICategoryFileTimestamp');
    expect(plist).toContain('C617.1');
    expect(plist).toContain('CA92.1');
  });
  it('o release do iOS inclui o arquivo e confere o .ipa', () => {
    const w = readFileSync(join(raiz, '.github/workflows/ios-release.yml'), 'utf8');
    expect(w.indexOf('incluir-privacidade-ios.py')).toBeGreaterThan(-1);
    expect(w).toContain('plutil -lint "$APP/PrivacyInfo.xcprivacy"');
  });
  it.runIf(temPython)('o script declara o manifesto no alvo, não no template', () => {
    const dir = mkdtempSync(join(tmpdir(), 'priv-'));
    const lista = ['    sources:', '      - path: Sources'];
    const yml = ['targetTemplates:', '  app:', ...lista, 'targets:', '  app_iOS:', ...lista, ''].join('\n');
    writeFileSync(join(dir, 'project.yml'), yml);
    execFileSync(python, [join(raiz, '.github/scripts/incluir-privacidade-ios.py'), dir], { cwd: raiz });
    const [antes, alvos] = readFileSync(join(dir, 'project.yml'), 'utf8').split('targets:');
    expect(antes).not.toContain('PrivacyInfo');
    expect(alvos).toContain('PrivacyInfo.xcprivacy');
  });
});
