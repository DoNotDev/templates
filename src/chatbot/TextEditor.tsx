'use client';
// packages/templates/src/chatbot/TextEditor.tsx

/**
 * @fileoverview One text key in every language: its default, its overrides, edited in the draft
 * @description Reads the key's row (`botTexts` with its exact `key`, through the admin function:
 * `useAIAdmin`) and shows, per language: the default (app, else framework, else the code's
 * description), the draft's override in a field (empty: the default applies), the published
 * override when it differs. « Save to draft » merges the changed languages into the draft
 * (`useBotConsole().save` `textEdits`); « Reset to default » removes one language's override.
 * The fields are uncontrolled, read at the press only, and start again from the draft as saved
 * whenever the row read again holds other draft values. Used by the texts grid's detail and the
 * script's panel. Only the languages the app shows (its i18n languages, `i18n.only`) are listed;
 * the bot's others stay stored, never edited here.
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useRef, useState } from 'react';

import {
  Alert,
  Badge,
  Button,
  Label,
  Skeleton,
  Stack,
  Text,
  Textarea,
} from '@donotdev/components';
import { getLanguageRouting, useTranslation } from '@donotdev/core';
import type { BotTextsPage, CapabilityIssue, TextEdit } from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import { ConsoleRefusal, useAIAdmin, useBotConsole } from './BotConsole';
import { shownLanguages } from './consoleModel';

/** Rows of a text field. */
const FIELD_ROWS = 3;

/** Props of {@link TextEditor}. */
export interface TextEditorProps {
  /** The text key. */
  textKey: string;
}

/**
 * One text key's default and overrides in every language, edited in the draft. Renders inside
 * a `BotConsoleProvider`.
 *
 * @param props - The text key
 * @returns The editor
 */
export function TextEditor({ textKey }: TextEditorProps) {
  const { t } = useTranslation('ai');
  const { save } = useBotConsole();
  const read = useAIAdmin<BotTextsPage>('botTexts', { key: textKey });
  const fields = useRef(new Map<string, HTMLTextAreaElement>());
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);
  const [saved, setSaved] = useState(false);

  if (read.isLoading) return <Skeleton lines={3} />;
  if (!read.data) {
    return (
      <CrudLoadError
        error={read.error}
        entity={t('chatbotAdmin.console.sections.texts')}
        onRetry={() => read.refetch()}
      />
    );
  }
  const row = read.data.texts[0];
  if (!row) return <Text variant="muted">{t('chatbotAdmin.console.texts.unknownKey')}</Text>;

  const send = async (edits: readonly TextEdit[]) => {
    if (edits.length === 0) return;
    setSaving(true);
    setSaved(false);
    setIssues([]);
    try {
      await save({ textEdits: [...edits] });
      setSaved(true);
    } catch (error) {
      setIssues(
        error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]
      );
    } finally {
      setSaving(false);
    }
  };

  // the languages the app shows: the bot's others stay stored, untouched
  const shown = shownLanguages(
    row.values.map((value) => value.language),
    getLanguageRouting().languages
  );
  const values = row.values.filter((value) => shown.includes(value.language));

  const changed = (): TextEdit[] =>
    values.flatMap((value) => {
      const text = fields.current.get(value.language)?.value ?? value.draft ?? '';
      return text === (value.draft ?? '') ? [] : [{ key: row.key, language: value.language, text: text || null }];
    });

  return (
    <Stack gap="large">
      <Stack direction="row" align="center" gap="tight" wrap="wrap">
        <Text as="code" level="small">
          {row.key}
        </Text>
        {row.orphan ? <Badge variant="destructive">{t('chatbotAdmin.console.texts.orphan')}</Badge> : null}
      </Stack>
      {/* keyed by the draft's values: the fields show the draft as last saved */}
      <Stack key={JSON.stringify(values.map((value) => [value.language, value.draft]))} gap="large">
        {values.map((value) => {
          const id = `chatbot-text-${row.key}-${value.language}`;
          const fallback = value.default ?? row.code;
          return (
            <Stack key={value.language} gap="tight">
              <Stack direction="row" justify="between" align="center" gap="tight" wrap="wrap">
                <Stack direction="row" align="center" gap="tight">
                  <Label htmlFor={id}>{value.language.toUpperCase()}</Label>
                  {value.draft !== null ? (
                    <Badge variant="primary">{t('chatbotAdmin.console.texts.overridden')}</Badge>
                  ) : null}
                  {value.draft !== value.published ? (
                    <Badge variant="warning">{t('chatbotAdmin.console.texts.unpublished')}</Badge>
                  ) : null}
                </Stack>
                {value.draft !== null ? (
                  <Button
                    variant="link"
                    disabled={saving}
                    onClick={() => void send([{ key: row.key, language: value.language, text: null }])}
                  >
                    {t('chatbotAdmin.console.texts.reset')}
                  </Button>
                ) : null}
              </Stack>
              <Text variant="muted" level="small">
                {fallback === null
                  ? t('chatbotAdmin.console.texts.noDefault')
                  : t('chatbotAdmin.console.texts.defaultIs', { text: fallback })}
              </Text>
              <Textarea
                id={id}
                ref={(element) => {
                  if (element) fields.current.set(value.language, element);
                  else fields.current.delete(value.language);
                }}
                rows={FIELD_ROWS}
                defaultValue={value.draft ?? ''}
                placeholder={fallback ?? ''}
              />
              {value.published !== null && value.published !== value.draft ? (
                <Text variant="muted" level="small">
                  {t('chatbotAdmin.console.texts.publishedIs', { text: value.published })}
                </Text>
              ) : null}
            </Stack>
          );
        })}
      </Stack>
      {issues.length > 0 ? (
        <Alert
          variant="error"
          title={t('chatbotAdmin.console.saveRefused')}
          description={issues.map((issue) => issue.message).join('\n')}
        />
      ) : null}
      {saved ? <Alert variant="success" title={t('chatbotAdmin.console.saved')} /> : null}
      <Stack direction="row" gap="tight">
        <Button intent="save" variant="primary" loading={saving} onClick={() => void send(changed())}>
          {t('chatbotAdmin.console.saveDraft')}
        </Button>
      </Stack>
    </Stack>
  );
}
