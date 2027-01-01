'use client';

/**
 * @fileoverview The Edit page's Answers tab: the questions the bot answers, and what it says
 * @description The bot's `ai_faq_entries` (CRUD) in the languages the app shows, live once saved.
 * A row or « New answer » opens the entity's form in a sheet, the open one in the URL
 * (`EDIT_QUERY.answer`). « Refresh from the site » runs the FAQ crawl when the app configured it.
 *
 * @version 0.5.3
 * @since 0.5.3
 * @author AMBROISE PARK Consulting
 */

import {
  ActionButton,
  Alert,
  Button,
  Sheet,
  Spinner,
  Stack,
} from '@donotdev/components';
import { getLanguageRouting, useTranslation } from '@donotdev/core';
import type { FaqSynced } from '@donotdev/core';
import {
  CrudLoadError,
  EntityFormRenderer,
  EntityList,
  useCrudDocSafe,
  useCrudSafe,
  useQueryParams,
} from '@donotdev/ui';

import {
  ConsoleWriteError,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleInvalidate,
  useConsoleTarget,
} from './BotConsole';
import { ANSWER_FIELDS, EDIT_QUERY, NEW_ANSWER } from './consoleModel';

/**
 * The questions the bot answers and their answers, live at once.
 *
 * @returns The tab
 */
export function AnswersTab() {
  const { t } = useTranslation('ai');
  const { bot } = useBotConsole();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const { query, setQueries } = useQueryParams();
  const openId = query.get(EDIT_QUERY.answer);
  const show = (id: string | null) =>
    setQueries({ [EDIT_QUERY.answer]: id }, { preserveScroll: true });
  return (
    <Stack gap="medium">
      <EntityList
        entity={aiFaqEntryEntity}
        queryOptions={{
          where: [
            { field: 'bot', operator: '==', value: bot },
            {
              field: 'language',
              operator: 'in',
              value: getLanguageRouting().languages,
            },
          ],
        }}
        editable={false}
        onClick={show}
        actions={
          <>
            <SiteFaqSync />
            <Button
              variant="primary"
              intent="add"
              onClick={() => show(NEW_ANSWER)}
            >
              {t('chatbotAdmin.console.answers.new')}
            </Button>
          </>
        }
      />
      {openId ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : show(null))}
          title={t(
            `chatbotAdmin.console.answers.${openId === NEW_ANSWER ? 'new' : 'edit'}`
          )}
        >
          {openId === NEW_ANSWER ? (
            <NewEntry onDone={() => show(null)} />
          ) : (
            <EntryForm key={openId} id={openId} onDone={() => show(null)} />
          )}
        </Sheet>
      ) : null}
    </Stack>
  );
}

/**
 * « Refresh from the site »: the site's FAQ crawl (`faqSync`) into the bot's crawled entries,
 * offered only when the app configured it (`botCapabilities`' `canSyncFaq`); its done text or its
 * refusal beside it. The entries and the buttons are read again after it.
 */
function SiteFaqSync() {
  const { t } = useTranslation('ai');
  const canSyncFaq = useBotCapabilityList().data?.canSyncFaq === true;
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const sync = useAIAdminWrite<Record<string, never>, FaqSynced>('faqSync', [
    aiFaqEntryEntity.collection,
  ]);
  if (!canSyncFaq) return null;
  return (
    <>
      <Button
        variant="outline"
        intent="reload"
        loading={sync.isPending}
        onClick={() => sync.mutate({})}
      >
        {t('capability.faqSync.title')}
      </Button>
      {sync.isSuccess ? (
        <Alert variant="success" title={t('capability.faqSync.done')} />
      ) : null}
      <ConsoleWriteError error={sync.error} />
    </>
  );
}

/** A new answer's form (the bot is the console's: held by the form, not shown). */
function NewEntry({ onDone }: { onDone: () => void }) {
  const { language } = useTranslation('ai');
  const { bot } = useBotConsole();
  const invalidate = useConsoleInvalidate();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  return (
    <EntityFormRenderer
      entity={aiFaqEntryEntity}
      operation="create"
      formId="chatbot-answer"
      defaultValues={{ bot, language }}
      fields={ANSWER_FIELDS}
      successPath={null}
      stickyActions={false}
      hideVisibilityInfo
      onCancel={onDone}
      onSaved={() => {
        onDone();
        void invalidate();
      }}
    />
  );
}

/** An answer's form (its `ai_faq_entries` row), and « Delete » for one written here. */
function EntryForm({ id, onDone }: { id: string; onDone: () => void }) {
  const { t } = useTranslation(['ai', 'crud']);
  const invalidate = useConsoleInvalidate();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const row = useCrudDocSafe(aiFaqEntryEntity, id);
  const { delete: remove } = useCrudSafe(aiFaqEntryEntity);
  if (row.loading) return <Spinner overlay />;
  if (row.error || !row.data) {
    return (
      <CrudLoadError
        error={
          row.error ?? new Error(`[templates] No ai_faq_entries row ${id}`)
        }
        entity={t('chatbotAdmin.console.tabs.answers')}
        onRetry={row.refresh}
      />
    );
  }
  const done = () => {
    onDone();
    void invalidate();
  };
  return (
    <Stack gap="large">
      <EntityFormRenderer
        entity={aiFaqEntryEntity}
        operation="edit"
        instanceKey={id}
        defaultValues={row.data}
        fields={ANSWER_FIELDS}
        successPath={null}
        stickyActions={false}
        hideVisibilityInfo
        onCancel={onDone}
        onSaved={done}
      />
      {row.data.feeder === 'crawl' ? null : (
        <Stack direction="row">
          <ActionButton
            variant="outline"
            intent="delete"
            confirmTitle={t('chatbotAdmin.console.answers.deleteTitle')}
            confirmText={t('chatbotAdmin.console.answers.deleteText')}
            confirmLabel={t('crud:actions.delete')}
            cancelLabel={t('chatbotAdmin.console.cancel')}
            action={() => remove(id)}
            onSuccess={done}
          >
            {t('crud:actions.delete')}
          </ActionButton>
        </Stack>
      )}
    </Stack>
  );
}
