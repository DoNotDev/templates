/**
 * @fileoverview MarkdownViewer server markup
 * @description Markdown renders as sanitized React elements: code blocks through the
 * framework Code, links through the framework Link (hash-only links native), images
 * lazy, GFM task lists and footnotes kept, raw HTML sanitized.
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@donotdev/components', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@donotdev/components')>()),
  Code: (p: { language?: string; children: string }) =>
    createElement('pre', { 'data-code': p.language }, p.children),
}));

vi.mock('@donotdev/ui', () => ({
  Link: (p: { path: string; children?: unknown }) =>
    createElement('a', { 'data-link': p.path }, p.children as never),
}));

const { MarkdownViewer } = await import('../components/MarkdownViewer');

const render = (content: string) =>
  renderToStaticMarkup(createElement(MarkdownViewer, { content }));

describe('MarkdownViewer', () => {
  it('renders code blocks with the framework Code and their language', () => {
    expect(render('```ts\nconst a = 1;\n```')).toBe(
      '<div class="prose"><pre data-code="ts">const a = 1;</pre>\n</div>'
    );
  });

  it('renders a code block without language as text', () => {
    expect(render('```\nplain\n```')).toContain(
      '<pre data-code="text">plain</pre>'
    );
  });

  it('renders links with the framework Link, hash-only links natively', () => {
    expect(render('[faq](/faq) [top](#top)')).toBe(
      '<div class="prose"><p><a data-link="/faq">faq</a> <a href="#top">top</a></p>\n</div>'
    );
  });

  it('renders a link whose URL was removed as a native link without href', () => {
    expect(render('[x](javascript:alert(1))')).toBe(
      '<div class="prose"><p><a>x</a></p>\n</div>'
    );
  });

  it('renders images lazily, fitted to the column', () => {
    expect(render('![alt](https://ok.example/a.png)')).toBe(
      '<div class="prose"><p><img src="https://ok.example/a.png" loading="lazy" decoding="async" alt="alt" style="max-width:100%;height:auto"/></p>\n</div>'
    );
  });

  it('keeps GFM task lists', () => {
    const out = render('- [x] done\n- [ ] todo');
    expect(out).toContain('<input disabled="" type="checkbox" checked=""/> done');
    expect(out).toContain('<input disabled="" type="checkbox"/> todo');
  });

  it('keeps footnotes linked to their prefixed targets', () => {
    const out = render('Hello[^1]\n\n[^1]: Note.');
    expect(out).toContain('href="#user-content-footnote-1"');
    expect(out).toContain('<li id="user-content-footnote-1">');
    expect(out).toContain('href="#user-content-footnote-ref-1"');
  });

  it('sanitizes raw HTML', () => {
    expect(
      render(
        '<span style="color:red" onclick="x()">a</span><script>alert(1)</script><style>p{}</style>'
      )
    ).toBe('<div class="prose"><p><span>a</span></p>\n</div>');
  });
});
