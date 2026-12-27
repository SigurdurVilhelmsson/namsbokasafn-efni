/**
 * §C307 IR-23: the menu's guide link leads to the guide's page in Ritstjóri ([USER] 2026-12-27, instead of the file on
 * GitHub), and each guide describes the menu line and the light/dark switch, which is on "Um mig".
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(path.join(repo, p), 'utf-8');
/** A guide's section on "Um mig": from its heading to the next one. */
const aboutMe = (guide) => /^### (?:Um mig|Profile)\n([\s\S]*?)^### /m.exec(read(guide))?.[1] ?? '';

describe('"Leiðbeiningar" in the menu', () => {
  it('leads to a page of Ritstjóri', () => {
    const [, href] =
      /<a href="([^"]+)"[^>]*id="nav-guide"/.exec(read('server/public/js/layout.js')) ?? [];
    expect(href).toBe('/guide');
    expect(read('server/routes/views.js')).toContain(`router.get('${href}',`);
  });

  it.each([
    ['docs/editor-guide/README.is.md', '- **Leiðbeiningar** — Þessar leiðbeiningar'],
    ['docs/editor-guide/README.md', '- **Leiðbeiningar** (Guide) — This guide'],
  ])('%s lists it', (guide, line) => {
    expect(read(guide)).toContain(line);
  });
});

describe('the light/dark switch', () => {
  it.each(['docs/editor-guide/README.is.md', 'docs/editor-guide/README.md'])(
    '%s says where it is on "Um mig", by the names the page shows',
    (guide) => {
      expect(read('server/views/profile.html')).toContain('<h2 id="profile-look-title">Útlit</h2>');
      const theme = read('server/public/js/theme.js');
      const section = aboutMe(guide);
      expect(section).toContain('**Útlit**');
      for (const name of ['Skipta í ljóst útlit', 'Skipta í dökkt útlit']) {
        expect(theme).toContain(`'${name}'`);
        expect(section).toContain(name);
      }
    }
  );
});
