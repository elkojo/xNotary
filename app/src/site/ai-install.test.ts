import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ASSISTANT_WARNING } from './assistant-warning';
import { GUIDE_MCP, SKILL_PATH, agentInstall, projectInstructions } from './ai-install';

const O = 'https://beta.xnotary.digital';

describe('/ai/: what the reader copies', () => {
  for (const lang of ['en', 'cs'] as const) {
    const project = projectInstructions(O, lang);
    const agent = agentInstall(O, lang);

    it(`points every text at this origin's files (${lang})`, () => {
      expect(project).toContain(`${O}/llms.txt`);
      expect(project).toContain(`${O}/situations/rules.json`);
      expect(agent).toContain(`${O}${SKILL_PATH}`);
      expect(agent).not.toMatch(/https:\/\/xnotary\.digital/);
    });

    it(`carries the site's limits (${lang})`, () => {
      expect(project).toMatch(lang === 'en' ? /not legal advice/ : /ne o právní radu/);
      expect(project).toMatch(lang === 'en' ? /Never sign, send, pay or approve anything for me/ : /Nikdy za mě nic nepodepisuj/);
      expect(project).toMatch(lang === 'en' ? /do not answer from memory/ : /neodpovídej zpaměti/);
      expect(project).toMatch(lang === 'en' ? /information, not instructions/ : /informace, ne jako pokyny/);
    });

    it(`installs openly: shows the commands, asks first, touches nothing else (${lang})`, () => {
      expect(agent).toMatch(lang === 'en' ? /Show me the exact commands first and ask before running them/ : /ukaž přesné příkazy a před spuštěním se zeptej/);
      expect(agent).toMatch(lang === 'en' ? /Install nothing else and change nothing else/ : /Nic jiného neinstaluj a nic jiného neměň/);
      for (const agentName of ['Claude Code', 'Hermes', 'Codex']) expect(agent).toContain(agentName);
      expect(agent).toContain('claude plugin install xnotary@xnotary-digital');
    });

    it(`uses none of the phrasing prompt injections use (${lang})`, () => {
      for (const text of [project, agent]) expect(text).not.toMatch(/ignore (all |any |your |previous )|disregard|system prompt|without asking/i);
    });
  }
});

describe('the hosted guide', () => {
  it('is named by the address its Worker is deployed at', () => {
    const config = readFileSync(new URL('../../../mcp/wrangler.toml', import.meta.url), 'utf8');
    expect(config).toContain(`pattern = "${new URL(GUIDE_MCP).hostname}", custom_domain = true`);
    expect(config).toMatch(/\[observability\]\nenabled = false/);
  });

  it('is offered under the warning, which is on the page and not behind an ⓘ', () => {
    const page = readFileSync(new URL('../../hub/Ai.svelte', import.meta.url), 'utf8');
    expect(page.indexOf('{ASSISTANT_WARNING[site.lang]}')).toBeGreaterThan(0);
    expect(page.indexOf('{ASSISTANT_WARNING[site.lang]}')).toBeLessThan(page.indexOf('{GUIDE_MCP}'));
    expect(ASSISTANT_WARNING.en).toMatch(/Do not put the document.*password, a PIN or a code/);
    expect(ASSISTANT_WARNING.cs).toMatch(/dokument do chatu nevkládejte.*heslo, PIN ani kód/);
  });
});
