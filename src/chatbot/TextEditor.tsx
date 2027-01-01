'use client';

/**
 * @fileoverview One text of the bot in every language: its default and the bot's own, saved in the draft
 * @description Reads the key's row (`botTexts` with its exact `key`) and shows, per language the app
 * shows, the default, the draft's own text in a field (empty: the default applies) and the
 * published one when it differs. « Save » writes
 * the changed languages in the draft (`useBotConsole().save`); « Back to default » removes one language's
 * text. The fields are uncontrolled, read at the press only, and start again from the texts as
 * saved whenever they change. Used by the Texts tab and the Buttons tab (a welcome's message, a
 * button's label).
 *
 * @version 0.5.3
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { useRef } from 'react';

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
import {
  getLanguageRouting,
  useMutation,
  useTranslation,
} from '@donotdev/core';
import type { BotTextsPage, TextEdit } from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import { ConsoleWriteError, useAIAdmin, useBotConsole } from './BotConsole';
import { shownLanguages } from './consoleModel';

/** Rows of a text field. */
const FIELD_ROWS = 3;

/** Props of {@link TextEditor}. */
export interface TextEditorProps {
  /** The text key. */
  textKey: string;
}

/**
 * One text key's default and the bot's own text in every language. Renders inside a
 * `BotConsoleProvider`; key it with the text key.
 *
 * @param props - The text key
 * @returns The editor
 */
export function TextEditor({ textKey }: TextEditorProps) {
  const { t } = useTranslation('ai');
  const { save: saveDraft } = useBotConsole();
  const read = useAIAdmin<BotTextsPage>('botTexts', { key: textKey });
  const save = useMutation({
    mutationFn: (textEdits: TextEdit[]) => saveDraft({ textEdits }),
  });
  const fields = useRef(new Map<string, HTMLTextAreaElement>());

  if (read.isLoading) return <Skeleton lines={3} />;
  if (!read.data) {
    return (
      <CrudLoadError
        error={read.error}
        entity={t('chatbotAdmin.console.tabs.texts')}
        onRetry={() => read.refetch()}
      />
    );
  }
  const row = read.data.texts[0];
  if (!row)
    return (
      <Text variant="muted">{t('chatbotAdmin.console.texts.unknownKey')}</Text>
    );

  const shown = shownLanguages(
    row.values.map((value) => value.language),
    getLanguageRouting().languages
  );
  const values = row.values.filter((value) => shown.includes(value.language));

  const saveChanged = () => {
    const edits = values.flatMap((value): TextEdit[] => {
      const text =
        fields.current.get(value.language)?.value ?? value.draft ?? '';
      return text === (value.draft ?? '')
        ? []
        : [{ key: row.key, language: value.language, text: text || null }];
    });
    if (edits.length > 0) save.mutate(edits);
  };

  return (
    <Stack gap="large">
      <Stack direction="row" align="center" gap="tight" wrap="wrap">
        <Text as="code" level="small" variant="muted">
          {row.key}
        </Text>
        {row.orphan ? (
          <Badge variant="destructive">
            {t('chatbotAdmin.console.texts.orphan')}
          </Badge>
        ) : null}
      </Stack>
      <Stack
        key={JSON.stringify(
          values.map((value) => [value.language, value.draft])
        )}
        gap="large"
      >
        {values.map((value) => {
          const id = `chatbot-text-${row.key}-${value.language}`;
          const fallback = value.default ?? row.code;
          return (
            <Stack key={value.language} gap="tight">
              <Stack
                direction="row"
                justify="between"
                align="center"
                gap="tight"
                wrap="wrap"
              >
                <Stack direction="row" align="center" gap="tight">
                  <Label htmlFor={id}>{value.language.toUpperCase()}</Label>
                  {value.draft !== null ? (
                    <Badge variant="primary">
                      {t('chatbotAdmin.console.texts.overridden')}
                    </Badge>
                  ) : null}
                  {value.draft !== value.published ? (
                    <Badge variant="warning">
                      {t('chatbotAdmin.console.texts.unpublished')}
                    </Badge>
                  ) : null}
                </Stack>
                {value.draft !== null ? (
                  <Button
                    variant="link"
                    disabled={save.isPending}
                    onClick={() =>
                      save.mutate([
                        { key: row.key, language: value.language, text: null },
                      ])
                    }
                  >
                    {t('chatbotAdmin.console.texts.reset')}
                  </Button>
                ) : null}
              </Stack>
              <Text variant="muted" level="small">
                {fallback === null
                  ? t('chatbotAdmin.console.texts.noDefault')
                  : t('chatbotAdmin.console.texts.defaultIs', {
                      text: fallback,
                    })}
              </Text>
              {value.published !== null && value.draft !== value.published ? (
                <Text variant="muted" level="small">
                  {t('chatbotAdmin.console.texts.publishedIs', {
                    text: value.published,
                  })}
                </Text>
              ) : null}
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
            </Stack>
          );
        })}
      </Stack>
      <ConsoleWriteError error={save.error} />
      {save.isSuccess ? (
        <Alert variant="success" title={t('chatbotAdmin.console.saved')} />
      ) : null}
      <Stack direction="row" gap="tight">
        <Button
          intent="save"
          variant="primary"
          loading={save.isPending}
          onClick={saveChanged}
        >
          {t('chatbotAdmin.console.save')}
        </Button>
      </Stack>
    </Stack>
  );
}
