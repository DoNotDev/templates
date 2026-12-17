'use client';
// packages/templates/src/chatbot/ChatbotTextsSection.tsx

/**
 * @fileoverview The console's texts: every bot and API wording, its default and its override
 * @description A translation grid (Crowdin, Intercom Messenger texts) over `botTexts`: one row per
 * text key, in the language picked: its key (« Not published » while the draft's override differs
 * from the published one), the capability using it, the fallback language's text as reference,
 * and its text: the draft's override, else the default greyed (app, else framework, else the
 * code's description). The text is edited in place, from the override or the default, or pasted
 * from a spreadsheet; emptied, the default applies. Search (key and texts), filters: overridden,
 * missing in the language, used by a capability (from the URL's `capability` when another section
 * links here). Read through the
 * admin function (`useAIAdmin`), one query per page: « Previous » / « Next » walk the server's
 * cursors; a filter change keeps the rows on screen while the new ones load; one overlay spinner
 * until the first page is in. Unsaved edits (every page's) wait in the bottom bar: « Save to
 * draft » merges them into the draft (`useBotConsole().save` `textEdits`), as `EntityList` saves
 * its grid; « Publish » (the draft bar) applies the draft. A row opens the key in
 * every language (`TextEditor`). Only the languages the app shows (its i18n languages,
 * `i18n.only`) are offered, the reference among them; one language: no picker. The bot's other
 * languages stay stored, untouched.
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useEffect, useRef, useState } from 'react';

import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  Select,
  Sheet,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import type { TableColumn, TablePendingChanges } from '@donotdev/components';
import { getLanguageRouting, useTranslation } from '@donotdev/core';
import type { BotTextsPage, CapabilityIssue } from '@donotdev/core';
import { CrudLoadError, useSearchParams } from '@donotdev/ui';

import { ConsoleHeading, ConsoleRefusal, useAIAdmin, useBotCapabilityList, useBotConsole } from './BotConsole';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';
import { pendingTextEdits, shownLanguages, textRowId, textsQuery } from './consoleModel';
import type { TextFilters } from './consoleModel';
import { TextEditor } from './TextEditor';

/** Wait after the last keystroke before searching, in ms. */
const SEARCH_DELAY = 300;

/** The capability filter's « any » option (a select value cannot be empty). */
const ANY = '*';

/** The grid's « show » choices. */
const SHOWS: readonly TextFilters['show'][] = ['all', 'overridden', 'missing'];

/** URL parameters another section opens the texts with. */
const QUERY = { capability: 'capability', search: 'q' } as const;

/** A grid row: one key in the grid's language. */
interface GridRow {
  id: string;
  key: string;
  capability: string | null;
  orphan: boolean;
  reference: string | null;
  /** What the cell edits: the draft's override, else the default. */
  text: string | null;
  default: string | null;
  code: string | null;
  draft: string | null;
  published: string | null;
}

/**
 * Every text key with its default and overrides, edited in the draft. In
 * `ChatbotConsoleTemplate`, or alone on an admin page.
 *
 * @param props - The bot and the `ai` function when alone
 * @returns The section
 */
export function ChatbotTextsSection({ bot, functionName }: ChatbotSectionProps) {
  return (
    <ConsoleScope bot={bot} functionName={functionName}>
      <Texts />
    </ConsoleScope>
  );
}

function Texts() {
  const { t, language: uiLanguage } = useTranslation('ai');
  const { t: tDndev } = useTranslation('dndev');
  const { save } = useBotConsole();
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const query = useSearchParams();

  const [filters, setFilters] = useState<Omit<TextFilters, 'language'>>(() => ({
    search: query.get(QUERY.search) ?? '',
    show: 'all',
    capability: query.get(QUERY.capability) ?? '',
  }));
  const [chosenLanguage, setChosenLanguage] = useState<string | null>(null);
  // the languages the rows hold: the fallback first (kept when a filter leaves no row)
  const [languages, setLanguages] = useState<readonly string[]>([]);
  // the cursors of the pages before the one shown, for the query they page (another: page 1)
  const [paging, setPaging] = useState<{ query: string; cursors: readonly string[] }>({ query: '', cursors: [] });
  const [pending, setPending] = useState<TablePendingChanges>({});
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const fallback = languages[0] ?? null;
  // the languages the app shows: the bot's others stay stored, never offered
  const shown = shownLanguages(languages, getLanguageRouting().languages);
  const language = chosenLanguage ?? (shown.includes(uiLanguage) ? uiLanguage : (shown[0] ?? uiLanguage));
  const current: TextFilters = { ...filters, language };
  const pagedQuery = JSON.stringify(textsQuery(current));
  const cursors = paging.query === pagedQuery ? paging.cursors : [];
  const page = useAIAdmin<BotTextsPage>('botTexts', textsQuery(current, cursors.at(-1) ?? null), {
    keepPrevious: true,
  });

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const held = page.data?.texts[0]?.values.map((value) => value.language);
  if (held && held.join() !== languages.join()) setLanguages(held);

  if (page.isLoading) return <Spinner overlay />;

  const heading = (
    <ConsoleHeading
      title={t('chatbotAdmin.console.sections.texts')}
      description={t('chatbotAdmin.console.descriptions.texts')}
    />
  );
  if (!page.data) {
    return (
      <Stack gap="large">
        {heading}
        <CrudLoadError
          error={page.error}
          entity={t('chatbotAdmin.console.sections.texts')}
          onRetry={() => page.refetch()}
        />
      </Stack>
    );
  }
  const { texts, hasMore, lastVisible } = page.data;

  const titleOf = (name: string | null) =>
    name === null ? null : (capabilities.find((cap) => cap.name === name)?.title ?? name);

  const data: GridRow[] = texts.map((row) => {
    const value = row.values.find((v) => v.language === language);
    const reference = row.values.find((v) => v.language === fallback);
    return {
      id: textRowId(language, row.key),
      key: row.key,
      capability: row.capability,
      orphan: row.orphan,
      reference: reference ? (reference.draft ?? reference.default ?? row.code) : null,
      text: value?.draft ?? value?.default ?? null,
      default: value?.default ?? null,
      code: row.code,
      draft: value?.draft ?? null,
      published: value?.published ?? null,
    };
  });

  const muted = (text: string | null) =>
    text === null ? (
      <Text as="span" variant="muted">
        {t('chatbotAdmin.console.none')}
      </Text>
    ) : (
      text
    );

  const columns: TableColumn<GridRow>[] = [
    {
      key: 'key',
      title: t('chatbotAdmin.console.texts.columns.key'),
      dataIndex: 'key',
      sticky: true,
      minWidth: '14rem',
      render: (_value, row) => (
        <Stack direction="row" align="center" gap="tight" nowrap>
          <Text as="code" level="small">
            {row.key}
          </Text>
          {row.orphan ? <Badge variant="destructive">{t('chatbotAdmin.console.texts.orphan')}</Badge> : null}
          {row.draft !== row.published ? (
            <Badge variant="outline">{t('chatbotAdmin.console.texts.unpublished')}</Badge>
          ) : null}
        </Stack>
      ),
    },
    {
      key: 'capability',
      title: t('chatbotAdmin.console.texts.columns.usedBy'),
      dataIndex: 'capability',
      hideOnPhone: true,
      render: (_value, row) => muted(titleOf(row.capability)),
    },
    ...(fallback !== null && language !== fallback && shown.includes(fallback)
      ? [
          {
            key: 'reference',
            title: t('chatbotAdmin.console.texts.columns.reference', { language: fallback.toUpperCase() }),
            dataIndex: 'reference' as const,
            lines: 2 as const,
            hideOnPhone: true,
            render: (_value: unknown, row: GridRow) => muted(row.reference),
          },
        ]
      : []),
    {
      key: 'text',
      title: t('chatbotAdmin.console.texts.columns.text'),
      dataIndex: 'text',
      lines: 2,
      edit: { type: 'text' },
      // the override; none: the default, greyed
      render: (value, row) =>
        typeof value === 'string' && value !== '' && (row.draft !== null || value !== row.default) ? (
          value
        ) : (
          <Text as="span" variant={row.default === null && row.code === null ? 'warning' : 'muted'}>
            {row.default ?? row.code ?? t('chatbotAdmin.console.texts.missing')}
          </Text>
        ),
    },
  ];

  const edits = pendingTextEdits(pending);

  const saveEdits = async () => {
    setSaving(true);
    setIssues([]);
    try {
      await save({ textEdits: edits });
      setPending({});
    } catch (error) {
      setIssues(
        error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]
      );
    } finally {
      setSaving(false);
    }
  };

  const filtersBar = (
    <Stack direction="row" gap="tight" align="center" wrap="wrap">
      <Input
        type="search"
        aria-label={t('chatbotAdmin.console.texts.search')}
        placeholder={t('chatbotAdmin.console.texts.search')}
        defaultValue={filters.search}
        onChange={(event) => {
          const search = event.currentTarget.value;
          clearTimeout(searchTimer.current);
          searchTimer.current = setTimeout(() => setFilters((f) => ({ ...f, search })), SEARCH_DELAY);
        }}
      />
      {shown.length > 1 ? (
        <Select
          label={t('chatbotAdmin.console.texts.language')}
          value={language}
          onValueChange={setChosenLanguage}
          options={shown.map((l) => ({ value: l, label: l.toUpperCase() }))}
        />
      ) : null}
      <Select
        label={t('chatbotAdmin.console.texts.show')}
        value={filters.show}
        onValueChange={(value) => {
          const show = SHOWS.find((choice) => choice === value);
          if (show) setFilters((f) => ({ ...f, show }));
        }}
        options={SHOWS.map((show) => ({
          value: show,
          label: t(`chatbotAdmin.console.texts.filters.${show}`, { language: language.toUpperCase() }),
        }))}
      />
      {capabilities.length > 0 ? (
        <Select
          label={t('chatbotAdmin.console.texts.columns.usedBy')}
          value={filters.capability || ANY}
          onValueChange={(value) => setFilters((f) => ({ ...f, capability: value === ANY ? '' : value }))}
          options={[
            { value: ANY, label: t('chatbotAdmin.console.texts.filters.anyCapability') },
            ...capabilities.map((cap) => ({ value: cap.name, label: cap.title })),
          ]}
        />
      ) : null}
    </Stack>
  );

  return (
    <Stack gap="large">
      {heading}
      {issues.length > 0 ? (
        <Alert
          variant="error"
          title={t('chatbotAdmin.console.saveRefused')}
          description={issues.map((issue) => issue.message).join('\n')}
        />
      ) : null}
      <DataTable<GridRow>
        data={data}
        columns={columns}
        getRowId={(row) => row.id}
        pagination={false}
        searchable={false}
        toolbarStart={filtersBar}
        emptyState={t('chatbotAdmin.console.texts.empty')}
        onRowOpen={(row) => setOpenKey(row.key)}
        openLabel={t('chatbotAdmin.console.open')}
        editable
        pendingChanges={pending}
        onPendingChange={setPending}
        {...(edits.length > 0 && {
          actionBarContent: (
            <Stack direction="row" align="center" gap="tight" wrap="wrap">
              <Text level="small">{t('chatbotAdmin.console.texts.pending', { count: edits.length })}</Text>
              <Button variant="outline" intent="cancel" disabled={saving} onClick={() => setPending({})}>
                {t('chatbotAdmin.console.discard')}
              </Button>
              <Button variant="primary" intent="save" loading={saving} onClick={() => void saveEdits()}>
                {t('chatbotAdmin.console.saveDraft')}
              </Button>
            </Stack>
          ),
        })}
      />
      {cursors.length > 0 || hasMore ? (
        <Stack direction="row" gap="tight">
          <Button
            variant="outline"
            disabled={cursors.length === 0 || page.isPlaceholderData}
            onClick={() => setPaging({ query: pagedQuery, cursors: cursors.slice(0, -1) })}
          >
            {tDndev('pagination.previous')}
          </Button>
          <Button
            variant="outline"
            loading={page.isPlaceholderData}
            disabled={lastVisible === null}
            onClick={() => {
              if (lastVisible !== null) setPaging({ query: pagedQuery, cursors: [...cursors, lastVisible] });
            }}
          >
            {tDndev('pagination.next')}
          </Button>
        </Stack>
      ) : null}
      {openKey !== null ? (
        <Sheet open onOpenChange={(next) => (next ? undefined : setOpenKey(null))} title={openKey}>
          <TextEditor textKey={openKey} />
        </Sheet>
      ) : null}
    </Stack>
  );
}
