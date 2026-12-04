import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
});
