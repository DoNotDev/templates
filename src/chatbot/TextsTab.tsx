'use client';

/**
 * @fileoverview The Edit page's Texts tab: every wording of the bot
 * @description The text keys (`botTexts` of the admin function, a page at a time) in one language:
 * what the bot says, the bot's own text marked, else the default. A row opens the key in every
 * language ({@link TextEditor}), saved in the draft. The filters, the page and the open key are the
 * URL's (`EDIT_QUERY`).
 *
 * @version 0.5.3
 * @since 0.5.3
 * @author AMBROISE PARK Consulting
 */

import {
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
import type { TableColumn } from '@donotdev/components';
import { debounce, getLanguageRouting, useTranslation } from '@donotdev/core';
import type { BotTextRow, BotTextsPage } from '@donotdev/core';
import { CrudLoadError, useQueryParams } from '@donotdev/ui';

import { useAIAdmin, useBotCapabilityList } from './BotConsole';
import {
  EDIT_QUERY,
  TEXT_SHOWS,
  textFiltersOf,
  textsQuery,
} from './consoleModel';
import { TextEditor } from './TextEditor';

/** Wait after the last keystroke before searching, in ms. */
const SEARCH_DELAY = 300;

/** Runs the last search typed once the typing stops. */
const searchLater = debounce((search: () => void) => search(), SEARCH_DELAY);

/** The capability filter's « any » option (a select value cannot be empty). */
const ANY = '*';

/**
 * Every wording of the bot, edited in the draft.
 *
 * @returns The tab
 */
export function TextsTab() {
  const { t, language: uiLanguage } = useTranslation(['ai', 'dndev']);
  const { query, setQueries } = useQueryParams();
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const { languages } = getLanguageRouting();
  const filters = textFiltersOf((name) => query.get(name), uiLanguage);
  const after = query.get(EDIT_QUERY.after);
  const openKey = query.get(EDIT_QUERY.text);
  const page = useAIAdmin<BotTextsPage>(
    'botTexts',
    textsQuery(filters, after),
    { keepPrevious: true }
  );

  /** A filter changed: from the first page again. */
  const filter = (name: string, value: string | null) =>
    setQueries(
      { [name]: value, [EDIT_QUERY.after]: null },
      { replace: true, preserveScroll: true }
    );

  if (page.isLoading) return <Spinner overlay />;
  if (!page.data) {
    return (
      <CrudLoadError
        error={page.error}
        entity={t('chatbotAdmin.console.tabs.texts')}
        onRetry={() => page.refetch()}
      />
    );
  }
  const { texts, lastVisible } = page.data;
  const titleOf = (name: string) =>
    capabilities.find((cap) => cap.name === name)?.title ?? name;

  const columns: TableColumn<BotTextRow>[] = [
    {
      key: 'text',
      title: t('chatbotAdmin.console.texts.columns.text'),
      sortable: false,
      sticky: true,
      lines: 2,
      minWidth: '16rem',
      render: (_value, row) => {
        const value = row.values.find(
          (candidate) => candidate.language === filters.language
        );
        const fallback = value?.default ?? row.code;
        if (value?.draft) return value.draft;
        return (
          <Text as="span" variant={fallback === null ? 'warning' : undefined}>
            {fallback ?? t('chatbotAdmin.console.texts.missing')}
          </Text>
        );
      },
    },
    {
      key: 'overridden',
      title: t('chatbotAdmin.console.inbox.state'),
      sortable: false,
      render: (_value, row) =>
        row.orphan ? (
          <Badge variant="destructive">
            {t('chatbotAdmin.console.texts.orphan')}
          </Badge>
        ) : row.values.some((value) => value.draft !== value.published) ? (
          <Badge variant="warning">
            {t('chatbotAdmin.console.texts.unpublished')}
          </Badge>
        ) : row.overridden ? (
          <Badge variant="primary">
            {t('chatbotAdmin.console.texts.overridden')}
          </Badge>
        ) : null,
    },
    {
      key: 'capability',
      title: t('chatbotAdmin.console.texts.columns.usedBy'),
      sortable: false,
      hideOnPhone: true,
      render: (_value, row) =>
        row.capability === null
          ? t('chatbotAdmin.console.none')
          : titleOf(row.capability),
    },
    {
      key: 'key',
      title: t('chatbotAdmin.console.texts.columns.key'),
      sortable: false,
      hideOnPhone: true,
      render: (_value, row) => (
        <Text as="code" level="small" variant="muted">
          {row.key}
        </Text>
      ),
    },
  ];

  return (
    <Stack gap="medium">
      <DataTable<BotTextRow>
        data={texts}
        columns={columns}
        getRowId={(row) => row.key}
        pagination={false}
        searchable={false}
        emptyState={t('chatbotAdmin.console.texts.empty')}
        onRowOpen={(row) =>
          setQueries({ [EDIT_QUERY.text]: row.key }, { preserveScroll: true })
        }
        openLabel={t('chatbotAdmin.console.open')}
        toolbarStart={
          <Stack direction="row" gap="tight" align="end" wrap="wrap">
            <Input
              type="search"
              aria-label={t('chatbotAdmin.console.texts.search')}
              placeholder={t('chatbotAdmin.console.texts.search')}
              defaultValue={filters.search}
              onChange={(event) => {
                const search = event.currentTarget.value;
                searchLater(() => filter(EDIT_QUERY.search, search || null));
              }}
            />
            {languages.length > 1 ? (
              <Select
                label={t('chatbotAdmin.console.texts.language')}
                value={filters.language}
                onValueChange={(value) => filter(EDIT_QUERY.language, value)}
                options={languages.map((l) => ({
                  value: l,
                  label: l.toUpperCase(),
                }))}
              />
            ) : null}
            <Select
              label={t('chatbotAdmin.console.texts.show')}
              value={filters.show}
              onValueChange={(value) => filter(EDIT_QUERY.show, value)}
              options={TEXT_SHOWS.map((show) => ({
                value: show,
                label: t(`chatbotAdmin.console.texts.filters.${show}`, {
                  language: filters.language.toUpperCase(),
                }),
              }))}
            />
            {capabilities.length > 0 ? (
              <Select
                label={t('chatbotAdmin.console.texts.columns.usedBy')}
                value={filters.capability || ANY}
                onValueChange={(value) =>
                  filter(EDIT_QUERY.capability, value === ANY ? null : value)
                }
                options={[
                  {
                    value: ANY,
                    label: t(
                      'chatbotAdmin.console.texts.filters.anyCapability'
                    ),
                  },
                  ...capabilities.map((cap) => ({
                    value: cap.name,
                    label: cap.title,
                  })),
                ]}
              />
            ) : null}
          </Stack>
        }
      />
      {after !== null || lastVisible !== null ? (
        <Stack direction="row" gap="tight">
          {after !== null ? (
            <Button
              variant="outline"
              onClick={() => setQueries({ [EDIT_QUERY.after]: null })}
            >
              {t('chatbotAdmin.console.texts.first')}
            </Button>
          ) : null}
          {lastVisible !== null ? (
            <Button
              variant="outline"
              loading={page.isPlaceholderData}
              onClick={() => setQueries({ [EDIT_QUERY.after]: lastVisible })}
            >
              {t('dndev:pagination.next')}
            </Button>
          ) : null}
        </Stack>
      ) : null}
      {openKey ? (
        <Sheet
          open
          onOpenChange={(next) =>
            next
              ? undefined
              : setQueries(
                  { [EDIT_QUERY.text]: null },
                  { preserveScroll: true }
                )
          }
          title={t('chatbotAdmin.console.tabs.texts')}
        >
          <TextEditor key={openKey} textKey={openKey} />
        </Sheet>
      ) : null}
    </Stack>
  );
}
