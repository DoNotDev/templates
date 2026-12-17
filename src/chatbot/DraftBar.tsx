'use client';
// packages/templates/src/chatbot/DraftBar.tsx

/**
 * @fileoverview The console's draft bar: what the draft changes, « Publish », the refusals
 * @description One card above the sections: whether the draft differs from the published
 * settings (counted by part: texts, capabilities, approvals, welcome buttons, scope buttons,
 * retention), when the settings were last published, and « Publish » (`botSettingsPublish`,
 * confirmed first). A refused publish lists the server's reasons (a text key no layer defines,
 * a welcome text over its limit, manual approval without an approval step, an unknown welcome
 * variant, a button leading nowhere), each opening its section when the bar is in the console.
 * « Publish » asks for the version's note first (« What changed? », required, at most
 * `AI_LIMITS.VERSION_NOTE_MAX` characters): the history lists it with the date. The settings are
 * the console's `ai_bots` row (read once, `BotConsoleProvider`); publishing is the admin function's.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useId, useRef, useState } from 'react';

import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  Label,
  List,
  Stack,
  Text,
  Textarea,
} from '@donotdev/components';
import { AI_LIMITS, formatDate, useTranslation } from '@donotdev/core';
import type { CapabilityIssue } from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import { ConsoleRefusal, useBotConsole } from './BotConsole';
import { draftDiff, issueSection } from './consoleModel';
import type { ChatbotConsoleSection, DraftDiff } from './consoleModel';

/** Props of {@link DraftBar}. */
export interface DraftBarProps {
  /** Opens the section of a refusal (in the console); absent: the refusals are text only. */
  onIssue?: (section: ChatbotConsoleSection) => void;
}

/** The parts of a diff shown, in order, with their count. */
function diffParts(diff: DraftDiff): { part: string; count: number }[] {
  return [
    { part: 'texts', count: diff.texts },
    { part: 'capabilities', count: diff.capabilities },
    { part: 'approval', count: diff.approval },
    { part: 'welcome', count: diff.welcome },
    { part: 'scope', count: diff.scope ? 1 : 0 },
    { part: 'retention', count: diff.retention ? 1 : 0 },
  ].filter(({ count }) => count > 0);
}

/**
 * The draft against the published settings, with « Publish ». Renders inside a
 * `BotConsoleProvider`; nothing until the settings are read (the console shows its loading).
 *
 * @param props - The refusals' section links
 * @returns The bar, or null
 */
export function DraftBar({ onIssue }: DraftBarProps) {
  const { t, language } = useTranslation('ai');
  const { settings, error, refresh, publish } = useBotConsole();
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);
  const [published, setPublished] = useState(false);
  /** The note dialog: closed, open, or sending. */
  const [asking, setAsking] = useState<'closed' | 'open' | 'sending'>('closed');
  const [noteMissing, setNoteMissing] = useState(false);
  const [publishFailed, setPublishFailed] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const noteId = useId();

  if (error) return <CrudLoadError error={error} entity={t('chatbotAdmin.console.draft.settings')} onRetry={refresh} />;
  if (!settings) return null;

  const diff = draftDiff(settings.draft, settings.published);
  const parts = diffParts(diff);
  const pending = diff.total > 0 || settings.published === null;

  /** Publishes with the note typed (required): the server's refusals go under the bar. */
  const send = async () => {
    const field = noteRef.current;
    if (!field) return;
    const note = field.value.trim();
    if (note === '') {
      setNoteMissing(true);
      field.focus();
      return;
    }
    setAsking('sending');
    setPublished(false);
    setPublishFailed(false);
    try {
      await publish(note);
      setIssues([]);
      setPublished(true);
    } catch (error) {
      // a refusal lists its reasons; anything else (network, server) says so: the draft is kept
      setIssues(error instanceof ConsoleRefusal ? error.issues : []);
      setPublishFailed(!(error instanceof ConsoleRefusal));
    }
    setAsking('closed');
  };

  return (
    <Card>
      <Stack gap="medium">
        <Stack direction="row" justify="between" align="center" gap="medium" wrap="wrap">
          <Stack gap="tight">
            <Stack direction="row" align="center" gap="tight" wrap="wrap">
              <Badge variant={pending ? 'warning' : 'success'}>
                {pending ? t('chatbotAdmin.console.draft.pending') : t('chatbotAdmin.console.draft.live')}
              </Badge>
              <Text weight="medium">
                {parts.length > 0
                  ? parts.map(({ part, count }) => t(`chatbotAdmin.console.draft.parts.${part}`, { count })).join(' · ')
                  : t('chatbotAdmin.console.draft.clean')}
              </Text>
            </Stack>
            <Text variant="muted" level="small">
              {settings.publishedAt
                ? t('chatbotAdmin.console.draft.publishedAt', {
                    date: formatDate(settings.publishedAt, language, 'datetime'),
                  })
                : t('chatbotAdmin.console.draft.neverPublished')}
            </Text>
          </Stack>
          <Button
            intent="publish"
            variant="primary"
            disabled={!pending}
            onClick={() => {
              setNoteMissing(false);
              setAsking('open');
            }}
          >
            {t('chatbotAdmin.console.draft.publish')}
          </Button>
        </Stack>
        {issues.length > 0 ? (
          <Alert
            variant="error"
            title={t('chatbotAdmin.console.draft.refused')}
            description={
              <List
                density="dense"
                items={issues.map((issue, index) => {
                  const section = issueSection(issue.path);
                  return (
                    <Stack key={`${issue.path ?? ''}:${index}`} direction="row" align="center" gap="tight" wrap="wrap">
                      <Text as="span" level="small">
                        {issue.message}
                      </Text>
                      {section && onIssue ? (
                        <Button variant="link" onClick={() => onIssue(section)}>
                          {t(`chatbotAdmin.console.sections.${section}`)}
                        </Button>
                      ) : null}
                    </Stack>
                  );
                })}
              />
            }
          />
        ) : null}
        {published ? <Alert variant="success" title={t('chatbotAdmin.console.draft.published')} /> : null}
        {publishFailed ? <Alert variant="error" title={t('chatbotAdmin.console.draft.publishFailed')} /> : null}
      </Stack>
      <Dialog
        open={asking !== 'closed'}
        onOpenChange={(open) => {
          if (!open && asking !== 'sending') setAsking('closed');
        }}
        title={t('chatbotAdmin.console.draft.confirmTitle')}
        description={t('chatbotAdmin.console.draft.confirmText')}
        footer={
          <Stack direction="row" justify="end" gap="tight" wrap="wrap">
            <Button variant="ghost" intent="cancel" disabled={asking === 'sending'} onClick={() => setAsking('closed')}>
              {t('chatbotAdmin.console.cancel')}
            </Button>
            <Button intent="publish" variant="primary" loading={asking === 'sending'} onClick={() => void send()}>
              {asking === 'sending' ? t('chatbotAdmin.console.draft.publishing') : t('chatbotAdmin.console.draft.publish')}
            </Button>
          </Stack>
        }
      >
        <Stack gap="tight">
          <Label htmlFor={noteId}>{t('chatbotAdmin.console.draft.note')}</Label>
          <Textarea
            id={noteId}
            ref={noteRef}
            rows={3}
            required
            maxLength={AI_LIMITS.VERSION_NOTE_MAX}
            placeholder={t('chatbotAdmin.console.draft.notePlaceholder')}
            aria-invalid={noteMissing}
            onInput={() => setNoteMissing(false)}
          />
          <Text variant={noteMissing ? 'destructive' : 'muted'} level="caption">
            {noteMissing
              ? t('chatbotAdmin.console.draft.noteMissing')
              : t('chatbotAdmin.console.draft.noteHint', { max: AI_LIMITS.VERSION_NOTE_MAX })}
          </Text>
        </Stack>
      </Dialog>
    </Card>
  );
}
