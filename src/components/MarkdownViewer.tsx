'use client';
// packages/templates/src/components/MarkdownViewer.tsx

/**
 * @fileoverview MarkdownViewer component
 * @description SSR-safe markdown rendering with framework components
 *
 * Uses marked + marked-footnote (GFM footnotes) for markdown → HTML, then
 * `renderSafeHtml` from `@donotdev/components` for HTML → React elements (same
 * elements on the server and in the browser). Renders in place of HTML elements:
 * - Code blocks → framework Code component (Shiki syntax highlighting)
 * - Links → framework Link (internal / external) or native `<a>` (hash-only, e.g. footnotes)
 * - Images → native `<img>` (lazy loading and async decoding from the sanitizer)
 *
 * **Security:** the HTML is sanitized on its tree against GitHub's schema
 * (`renderSafeHtml` defaults): raw HTML in markdown keeps safe markup and GFM task-list
 * checkboxes; scripts, styles (tags and `style` attributes), forms, embeds, event
 * handlers and `javascript:` / `data:` URLs are removed.
 *
 * @version 0.2.0
 * @since 0.0.1
 * @author AMBROISE PARK Consulting
 */

import { marked } from 'marked';
import markedFootnote from 'marked-footnote';
import { Children, isValidElement, memo, useMemo } from 'react';
import type {
  ComponentProps,
  ComponentType,
  ReactElement,
  ReactNode,
} from 'react';

import { Code, cn, renderSafeHtml } from '@donotdev/components';
import type { SafeHtmlComponents } from '@donotdev/components';
import { Link } from '@donotdev/ui';

marked.use(markedFootnote());

/** Props for the MarkdownViewer component. */
export interface MarkdownViewerProps {
  /** Raw markdown content */
  content?: string;
  /** Additional CSS classes */
  className?: string;
}

/** Props of a rendered `<code>` element. */
interface CodeElementProps {
  className?: string;
  children?: ReactNode;
}

/** Images never overflow the column. */
const IMAGE_STYLE = { maxWidth: '100%', height: 'auto' } as const;

/** Text of rendered children. */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }
  return Children.toArray(node).map(textOf).join('');
}

/** `<pre><code class="language-x">` → framework Code; any other `<pre>` stays. */
function MarkdownPre({ children, ...props }: ComponentProps<'pre'>) {
  const code = Children.toArray(children).find(
    (child): child is ReactElement<CodeElementProps> =>
      isValidElement(child) && child.type === 'code'
  );
  if (!code) return <pre {...props}>{children}</pre>;
  const language =
    /language-(\w+)/.exec(code.props.className ?? '')?.[1] ?? 'text';
  return (
    <Code language={language}>
      {textOf(code.props.children).replace(/\n$/, '')}
    </Code>
  );
}

/**
 * Links → framework Link (routes / external). Hash-only = native `<a>` (footnote refs;
 * Link uses navigate()); so is a link whose URL the sanitizer removed (no `href`).
 */
function MarkdownLink({ href, children, ...props }: ComponentProps<'a'>) {
  if (!href || href.startsWith('#')) {
    return (
      <a {...props} href={href}>
        {children}
      </a>
    );
  }
  return <Link path={href}>{children}</Link>;
}

/** Images: the sanitized attributes (lazy, async decoding), fitted to the column. */
function MarkdownImage({ alt, ...props }: ComponentProps<'img'>) {
  return <img {...props} alt={alt} style={IMAGE_STYLE} />;
}

const MARKDOWN_COMPONENTS: SafeHtmlComponents = {
  a: MarkdownLink,
  img: MarkdownImage,
  pre: MarkdownPre,
};

/**
 * MarkdownViewer - SSR-safe markdown rendering with framework components
 *
 * Intercepts:
 * - Code blocks → framework Code component (Shiki syntax highlighting)
 * - Links → framework Link (internal / external) or native `<a>` (hash-only)
 * - Images → `<img>` with `loading="lazy"` and `decoding="async"`, fitted to the column
 *
 * All other elements render as default HTML with CSS prose styling.
 *
 * @version 0.1.0
 */
const MarkdownViewerBase: ComponentType<MarkdownViewerProps> = ({
  content,
  className,
}) => {
  const rendered = useMemo(() => {
    if (!content) return null;

    const html = marked.parse(content, {
      async: false,
      gfm: true,
      breaks: true,
    }) as string;

    return renderSafeHtml(html, { components: MARKDOWN_COMPONENTS });
  }, [content]);

  if (!rendered) return null;

  return <div className={cn('prose', className)}>{rendered}</div>;
};

export const MarkdownViewer = memo(MarkdownViewerBase);
