'use client';

/**
 * @fileoverview One conversation of the bot, as the visitor saw it, and what is done about it
 * @description Its `ai_turns` rows drawn by the widget's own message view (`ChatTranscript` of
 * `@donotdev/ai`, its own chunk), in a sheet on the end side ({@link ConversationSheet}). Under an
 * answer rated 👎 and under a question the bot did not understand: « Fix » (a new
 * `ai_faq_entries` row prefilled with the visitor's words, live once saved; `?fix=` in the URL; only
 * where a question was typed, for a caller who may change the bot's words) and
 * under such a question « Done » (`unansweredHandled`). Then its reports ({@link ReportCard}: the reply by mail when the
 * app configured `reportReply`, or marked replied) and its requests waiting for approval
 * ({@link ApprovalCard}). One report on an app's own page: {@link ChatbotReport}.
 *
 * @version 0.5.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { Check } from 'lucide-react';
import { Suspense, useId, useRef } from 'react';

import {
  ActionButton,
  Alert,
  Badge,
  Button,
  Card,
  DescriptionList,
  JsonViewer,
  Label,
  Sheet,
  Spinner,
  Stack,
  Text,
  Textarea,
} from '@donotdev/components';
import { AI_LIMITS, formatDate, useTranslation } from '@donotdev/core';
import type {
  ApprovalSettled,
  InferEntityRow,
  ReportReplied,
  UnansweredHandledInput,
  UnansweredHandledResult,
} from '@donotdev/core';
import {
  CrudLoadError,
  EntityFormRenderer,
  useAuthSafe,
  useCrudDocSafe,
  useCrudListSafe,
  useCrudSafe,
  useQueryParams,
} from '@donotdev/ui';

import { ChatTranscript } from './aiImports';
import type { AIConsoleEntities } from './aiImports';
import {
  ConsoleWriteError,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleInvalidate,
  useConsoleTarget,
} from './BotConsole';
import {
  ANSWER_FIELDS,
  conversationCards,
  INBOX_QUERY,
  reasonTitle,
  transcriptTurns,
} from './consoleModel';
import { formatValue } from '../crud/crudImports';

/** A capability's title by name (its name when the app has no such capability). */
type TitleOf = (name: string | null) => string;

/**
 * The capability titles of the app, as the admin reads them.
 *
 * @returns The title lookup
 */
export function useTitleOf(): TitleOf {
  const capabilities = useBotCapabilityList();
  return (name) =>
    name
      ? (capabilities.data?.capabilities.find((cap) => cap.name === name)
          ?.title ?? name)
      : '';
}

/**
 * A conversation in a sheet on the end side: the transcript, its reports and the requests
 * waiting for approval. Closing it (or the back button) returns to the page it opened over.
 *
 * @param props - The conversation, closing
 * @returns The sheet
 */
export function ConversationSheet({
  contextId,
  onClose,
}: {
  contextId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation('ai');
  return (
    <Sheet
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={t('capability.conversation.title')}
    >
      <ConversationPane key={contextId} contextId={contextId} />
    </Sheet>
  );
}

/** A conversation's account: its e-mail, « signed in » when it is not known; nothing for a guest. */
export function Account({ accountId }: { accountId: unknown }) {
  const { t } = useTranslation('ai');
  const { byId, status } = useAuthSafe('users');
  if (typeof accountId !== 'string') return null;
  const email = byId(accountId)?.email;
  if (email) return <Text as="span">{email}</Text>;
  return status === 'loading' ? null : (
    <Badge variant="muted">{t('chatbotAdmin.console.inbox.signedIn')}</Badge>
  );
}

/** A question to teach the assistant the answer of: what the visitor said, its language. */
interface Lesson {
  text: string;
  language: string | null;
}

/**
 * Marks a question the bot did not understand handled (`unansweredHandled`): out of the
 * unanswered ones.
 *
 * @returns The write
 */
function useUnansweredHandled() {
  const { aiTurnEntity } = useConsoleTarget().entities;
  return useAIAdminWrite<UnansweredHandledInput, UnansweredHandledResult>(
    'unansweredHandled',
    [aiTurnEntity.collection]
  );
}

/**
 * The bot's requests waiting for approval, newest first; one expired since is the server's to refuse.
 *
 * @param contextId - Only those of this conversation; absent: every one
 * @returns The list (`waiting`, `loading`, `error`, `refresh`)
 */
function useWaitingTasks(contextId?: string) {
  const { bot } = useBotConsole();
  const { aiTaskEntity } = useConsoleTarget().entities;
  const tasks = useCrudListSafe(aiTaskEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        ...(contextId
          ? [{ field: 'contextId', operator: '==', value: contextId } as const]
          : []),
        { field: 'taskStatus', operator: '==', value: 'working' },
      ],
      orderBy: [{ field: 'createdAt', direction: 'desc' }],
    },
    pagination: 'client',
    clientSort: null,
  });
  return {
    waiting: tasks.items.filter(
      (task) => Date.parse(String(task.expiresAt)) > Date.now()
    ),
    loading: tasks.loading,
    error: tasks.error,
    refresh: tasks.refresh,
  };
}

/**
 * Every request waiting for approval, above the conversations; nothing when there is none.
 *
 * @returns The requests, each with its conversation
 */
export function Approvals() {
  const { t } = useTranslation('ai');
  const titleOf = useTitleOf();
  const { setQueries } = useQueryParams();
  const approvals = useWaitingTasks();
  if (approvals.error) {
    return (
      <CrudLoadError
        error={approvals.error}
        entity={t('capability.approvals.title')}
        onRetry={approvals.refresh}
      />
    );
  }
  if (approvals.waiting.length === 0) return null;
  return (
    <Stack gap="tight">
      <Text as="h3" level="h5" weight="semibold">
        {t('chatbotAdmin.console.inbox.waiting', {
          count: approvals.waiting.length,
        })}
      </Text>
      {approvals.waiting.map((task) => (
        <ApprovalCard
          key={task.id}
          task={task}
          title={titleOf(task.capability)}
          onOpen={() =>
            setQueries(
              { [INBOX_QUERY.conversation]: String(task.contextId) },
              { preserveScroll: true }
            )
          }
        />
      ))}
    </Stack>
  );
}

/**
 * Teaches the assistant an answer: a new `ai_faq_entries` row (the CRUD's create form), prefilled
 * with the visitor's question in its language, for this console's bot. Live once saved.
 *
 * @param props - The question, the sheet's title, closing, what follows a save
 * @returns The sheet
 */
function LessonSheet({
  lesson,
  title,
  onClose,
  onSaved,
}: {
  lesson: Lesson;
  title: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { bot } = useBotConsole();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  return (
    <Sheet
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={title}
      description={lesson.text}
    >
      <EntityFormRenderer
        entity={aiFaqEntryEntity}
        operation="create"
        formId="chatbot-lesson"
        defaultValues={{
          bot,
          question: lesson.text,
          ...(lesson.language ? { language: lesson.language } : {}),
        }}
        fields={ANSWER_FIELDS}
        successPath={null}
        stickyActions={false}
        hideVisibilityInfo
        onCancel={onClose}
        onSaved={() => {
          onClose();
          onSaved();
        }}
      />
    </Sheet>
  );
}

/** One conversation: the transcript, its reports, its requests waiting. */
function ConversationPane({ contextId }: { contextId: string }) {
  const { t, language } = useTranslation('ai');
  const { bot, editsWords } = useBotConsole();
  const capabilities = useBotCapabilityList();
  const titleOf = useTitleOf();
  const handled = useUnansweredHandled();
  const { aiReportEntity, aiTurnEntity } = useConsoleTarget().entities;
  const turns = useCrudListSafe(aiTurnEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'contextId', operator: '==', value: contextId },
      ],
      orderBy: [{ field: 'seq', direction: 'asc' }],
    },
    pagination: 'client',
    clientSort: null,
  });
  const reports = useCrudListSafe(aiReportEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'contextId', operator: '==', value: contextId },
      ],
      orderBy: [{ field: 'createdAt', direction: 'asc' }],
    },
    pagination: 'client',
    clientSort: null,
  });
  const approvals = useWaitingTasks(contextId);
  const { query, setQueries } = useQueryParams();

  if (turns.error) {
    return (
      <CrudLoadError
        error={turns.error}
        entity={t('capability.conversation.title')}
        onRetry={turns.refresh}
      />
    );
  }
  if (
    turns.loading ||
    reports.loading ||
    approvals.loading ||
    capabilities.isLoading
  )
    return <Spinner overlay />;

  const rows = turns.items;
  const transcript = transcriptTurns(rows);
  const cardOf = conversationCards(capabilities.data?.capabilities ?? []);
  const first = transcript[0];
  const accountId = rows.find(
    (row) => typeof row.createdById === 'string'
  )?.createdById;
  /** The question a turn left without an answer, as `unansweredHandled` takes it; null: none, or handled. */
  const unansweredOf = (
    row: (typeof rows)[number]
  ): UnansweredHandledInput | null =>
    row.outcome === 'offtopic' &&
    row.handled !== true &&
    typeof row.text === 'string' &&
    typeof row.language === 'string'
      ? { text: row.text, language: row.language }
      : null;
  const fixing = rows.find((row) => row.id === query.get(INBOX_QUERY.fix));
  const fix = (turnId: string | null) =>
    setQueries({ [INBOX_QUERY.fix]: turnId }, { preserveScroll: true });

  return (
    <Stack gap="medium">
      {accountId ? (
        <DescriptionList
          items={[
            {
              label: t(
                'capability.conversations.output.conversations.fields.sub.title'
              ),
              value: <Account accountId={accountId} />,
            },
          ]}
        />
      ) : null}
      {first ? (
        <Text variant="muted" level="small">
          {t('chatbotAdmin.console.inbox.startedAt', {
            date: formatDate(first.at, language, 'datetime'),
          })}
        </Text>
      ) : null}
      <Suspense fallback={<Spinner overlay />}>
        <ChatTranscript
          turns={transcript}
          cardOf={cardOf}
          after={({ message, rating }) => {
            const row = rows.find((candidate) => candidate.seq === message.seq);
            if (!row || (rating !== 'down' && row.outcome !== 'offtopic'))
              return null;
            const unanswered = unansweredOf(row);
            return (
              <Stack direction="row" justify="start" gap="tight">
                {row.text && editsWords ? (
                  <Button
                    variant="link"
                    intent="edit"
                    onClick={() => fix(row.id)}
                  >
                    {t('chatbotAdmin.console.review.fix')}
                  </Button>
                ) : null}
                {unanswered === null ? null : (
                  <ActionButton
                    variant="link"
                    icon={Check}
                    action={() => handled.mutateAsync(unanswered)}
                  >
                    {t('chatbotAdmin.console.review.done')}
                  </ActionButton>
                )}
              </Stack>
            );
          }}
        />
      </Suspense>
      <ConsoleWriteError error={handled.error} />
      {reports.error ? (
        <CrudLoadError
          error={reports.error}
          entity={t('capability.reports.title')}
          onRetry={reports.refresh}
        />
      ) : reports.items.length > 0 ? (
        <Stack gap="tight">
          <Text as="h4" level="h6" weight="semibold">
            {t('capability.conversation.output.reports.title')}
          </Text>
          {reports.items.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </Stack>
      ) : null}
      {approvals.error ? (
        <CrudLoadError
          error={approvals.error}
          entity={t('capability.approvals.title')}
          onRetry={approvals.refresh}
        />
      ) : approvals.waiting.length > 0 ? (
        <Stack gap="tight">
          <Text as="h4" level="h6" weight="semibold">
            {t('capability.approvals.title')}
          </Text>
          {approvals.waiting.map((task) => (
            <ApprovalCard
              key={task.id}
              task={task}
              title={titleOf(task.capability)}
            />
          ))}
        </Stack>
      ) : null}
      {editsWords && fixing && typeof fixing.text === 'string' ? (
        <LessonSheet
          lesson={{
            text: fixing.text,
            language:
              typeof fixing.language === 'string' ? fixing.language : null,
          }}
          title={t('chatbotAdmin.console.review.fix')}
          onClose={() => fix(null)}
          onSaved={() => {
            const unanswered = unansweredOf(fixing);
            if (unanswered) handled.mutate(unanswered);
          }}
        />
      ) : null}
    </Stack>
  );
}

/** An `ai_reports` row, as its CRUD reads it. */
type ReportItem = InferEntityRow<AIConsoleEntities['aiReportEntity']>;

/** Props of {@link ChatbotReport}. */
export interface ChatbotReportProps {
  /** The report (`ai_reports` id). */
  reportId: string;
}

/**
 * One report outside the console, on the app's own record of it (its after-sales claim): what was
 * sent, its photos, and the reply, as the Inbox shows it. Admins only (the entity's access). A
 * report that is gone shows nothing.
 *
 * @param props - The report's id
 * @returns The report's card
 */
export function ChatbotReport({ reportId }: ChatbotReportProps) {
  const { t } = useTranslation('ai');
  const { aiReportEntity } = useConsoleTarget().entities;
  const report = useCrudDocSafe(aiReportEntity, reportId);
  if (report.error) {
    return (
      <CrudLoadError
        error={report.error}
        entity={t('capability.reports.title')}
        onRetry={report.refresh}
      />
    );
  }
  if (report.loading) return <Spinner />;
  return report.data ? <ReportCard report={report.data} /> : null;
}

/**
 * A report: what was sent, and the reply (sent, or its field when the app configured
 * `reportReply`). An open one can be marked replied, for a reply sent another way.
 *
 * @param props - The report
 * @returns The card
 */
function ReportCard({ report }: { report: ReportItem }) {
  const { t, language } = useTranslation('ai');
  const bot = useBotCapabilityList().data;
  const canReply = bot?.canReply === true;
  const { aiReportEntity } = useConsoleTarget().entities;
  const reply = useAIAdminWrite<
    { reportId: string; text: string },
    ReportReplied
  >('reportReply', [aiReportEntity.collection]);
  const { update } = useCrudSafe(aiReportEntity);
  const invalidate = useConsoleInvalidate();
  const field = useRef<HTMLTextAreaElement>(null);
  const replyId = useId();
  const fields = 'capability.reports.output.reports.fields';
  const status = report.reportStatus === 'open' ? 'open' : 'replied';

  const send = () => {
    const text = field.current?.value.trim();
    if (text) reply.mutate({ reportId: report.id, text });
    else field.current?.focus();
  };

  return (
    <Card>
      <Stack gap="tight">
        <Stack direction="row" align="center" gap="tight" wrap="wrap">
          <Badge variant="outline">
            {t(`${fields}.kind.options.${report.kind}`)}
          </Badge>
          <Badge variant={status === 'open' ? 'warning' : 'success'}>
            {t(`${fields}.status.options.${status}`)}
          </Badge>
          <Text variant="muted" level="small">
            {formatDate(
              typeof report.createdAt === 'string' ? report.createdAt : null,
              language,
              'datetime'
            )}
          </Text>
        </Stack>
        <Text>{report.text}</Text>
        <DescriptionList
          orientation="rows"
          items={[
            ...(report.reason
              ? [
                  {
                    label: t('capability.report.field.reason'),
                    value: reasonTitle(bot?.capabilities ?? [], report.reason),
                  },
                ]
              : []),
            ...(report.email
              ? [{ label: t(`${fields}.email.title`), value: report.email }]
              : []),
            ...(report.purchase
              ? [
                  {
                    label: t(`${fields}.purchase.title`),
                    value: report.purchaseTitle ?? report.purchase,
                  },
                ]
              : []),
            ...(report.items
              ? [
                  {
                    label: t('capability.report.field.items'),
                    value: report.items.split('\n').join(', '),
                  },
                ]
              : []),
            ...(report.page
              ? [{ label: t(`${fields}.page.title`), value: report.page }]
              : []),
            ...(report.appVersion
              ? [
                  {
                    label: t(`${fields}.appVersion.title`),
                    value: report.appVersion,
                  },
                ]
              : []),
            ...(report.photos?.length
              ? [
                  {
                    label: t('capability.report.field.photos'),
                    value: formatValue(
                      report.photos,
                      aiReportEntity.fields.photos,
                      t
                    ),
                  },
                ]
              : []),
          ]}
        />
        {report.reply ? (
          <Alert
            variant="success"
            title={
              report.repliedAt
                ? t('chatbotAdmin.console.inbox.repliedAt', {
                    date: formatDate(report.repliedAt, language, 'datetime'),
                  })
                : t(`${fields}.reply.title`)
            }
            description={report.reply}
          />
        ) : null}
        {status === 'open' && canReply ? (
          <Stack gap="tight">
            <Label htmlFor={replyId}>
              {t('capability.reportReply.input.text.title')}
            </Label>
            <Textarea
              id={replyId}
              ref={field}
              rows={3}
              maxLength={AI_LIMITS.REPORT_TEXT_MAX}
            />
            <ConsoleWriteError error={reply.error} />
          </Stack>
        ) : null}
        <Stack direction="row" justify="end" gap="tight" wrap="wrap">
          {status === 'open' ? (
            <ActionButton
              variant="outline"
              icon={Check}
              action={async () => {
                await update(report.id, { reportStatus: 'replied' });
                await invalidate();
              }}
            >
              {t('chatbotAdmin.console.inbox.markReplied')}
            </ActionButton>
          ) : null}
          {status === 'open' && canReply ? (
            <Button variant="primary" loading={reply.isPending} onClick={send}>
              {t('chatbotAdmin.console.inbox.send')}
            </Button>
          ) : null}
        </Stack>
      </Stack>
    </Card>
  );
}

/** An `ai_tasks` row, as its CRUD reads it. */
type TaskItem = InferEntityRow<AIConsoleEntities['aiTaskEntity']>;

/**
 * A request waiting for approval: what will run, approve or refuse.
 *
 * @param props - The task, its capability's title, opening its conversation (outside of it)
 * @returns The card
 */
function ApprovalCard({
  task,
  title,
  onOpen,
}: {
  task: TaskItem;
  /** The capability's title. */
  title: string;
  onOpen?: () => void;
}) {
  const { t, language } = useTranslation('ai');
  const { aiTaskEntity } = useConsoleTarget().entities;
  const approve = useAIAdminWrite<{ taskId: string }, ApprovalSettled>(
    'approve',
    [aiTaskEntity.collection]
  );
  const refuse = useAIAdminWrite<{ taskId: string }, ApprovalSettled>(
    'refuse',
    [aiTaskEntity.collection]
  );

  return (
    <Card>
      <Stack gap="tight">
        <Stack
          direction="row"
          justify="between"
          align="center"
          gap="tight"
          wrap="wrap"
        >
          <Stack gap="none">
            <Text weight="semibold">{title}</Text>
            <Text variant="muted" level="small">
              {t('chatbotAdmin.console.inbox.requested', {
                date: formatDate(
                  typeof task.createdAt === 'string' ? task.createdAt : null,
                  language,
                  'datetime'
                ),
                expires: formatDate(task.expiresAt, language, 'datetime'),
              })}
            </Text>
          </Stack>
          <Stack direction="row" gap="tight" wrap="wrap">
            {onOpen ? (
              <Button variant="link" onClick={onOpen}>
                {t('chatbotAdmin.console.overview.openConversation')}
              </Button>
            ) : null}
            <ActionButton
              variant="outline"
              intent="cancel"
              confirmTitle={t('capability.refuse.title')}
              confirmText={t('chatbotAdmin.console.inbox.refuseConfirm', {
                action: title,
              })}
              confirmLabel={t('capability.refuse.title')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={() => refuse.mutateAsync({ taskId: task.id })}
            >
              {t('capability.refuse.title')}
            </ActionButton>
            <ActionButton
              variant="primary"
              confirmTitle={t('capability.approve.title')}
              confirmText={t('chatbotAdmin.console.inbox.approveConfirm', {
                action: title,
              })}
              confirmLabel={t('capability.approve.title')}
              cancelLabel={t('chatbotAdmin.console.cancel')}
              action={() => approve.mutateAsync({ taskId: task.id })}
            >
              {t('capability.approve.title')}
            </ActionButton>
          </Stack>
        </Stack>
        <JsonViewer data={task.input} defaultDepth={1} />
        <ConsoleWriteError error={approve.error ?? refuse.error} />
      </Stack>
    </Card>
  );
}
