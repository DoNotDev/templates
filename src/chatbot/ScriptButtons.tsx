'use client';

/**
 * @fileoverview The buttons of a welcome variant, of the scope or of a guided entry, edited
 * @description The list shown (a welcome variant's or the scope's: the draft's replacement, else
 * the code's; an entry's: its own): each button's label, where it leads, a broken target flagged;
 * up / down to reorder, remove; « Add a button » picks a target among the app's capabilities the
 * chat offers as buttons (`botCapabilities`, `startedBy`) and its guided entries (a `faq`
 * button opening that entry). Each change saves the new list: a welcome variant's or the scope's
 * in the draft (`useBotConsole().save` `welcomeEdit` / `scope`; « Use the code's buttons »
 * removes the draft's replacement), an editor entry's live (its `ai_faq_entries` row through the
 * generated CRUD: an update of `actions` only, with the row's `updatedAt`, so an answer somebody
 * edits meanwhile is not lost and a list saved over a newer one is refused), then `botScript` is
 * read again. The list shown is always the saved one. A label keeps its text key: its wording is
 * edited by the button's `TextEditor`.
 *
 * @version 0.5.3
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';

import { Badge, Button, List, Select, Stack, Text } from '@donotdev/components';
import { FAQ_CAPABILITY, useMutation, useTranslation } from '@donotdev/core';
import type {
  Action,
  BotScript,
  LayeredButtons,
  ScriptButton,
  ScriptEntry,
} from '@donotdev/core';
import { CrudLoadError, useCrudListSafe, useCrudSafe } from '@donotdev/ui';

import {
  ConsoleRefusal,
  ConsoleWriteError,
  useBotCapabilityList,
  useBotConsole,
  useConsoleInvalidate,
  useConsoleTarget,
} from './BotConsole';
import {
  buttonsChanged,
  draftButtons,
  entriesByKey,
  moveItem,
  toAction,
} from './consoleModel';

/** Whose buttons: a welcome variant's or the scope's (in the draft, with their layers), or an editor entry's. */
export type ButtonsOwner =
  | { kind: 'welcome'; id: string; layered: LayeredButtons }
  | { kind: 'scope'; layered: LayeredButtons }
  | { kind: 'entry'; entry: ScriptEntry };

/** The buttons an owner shows now. */
function ownerButtons(owner: ButtonsOwner): ScriptButton[] {
  return owner.kind === 'entry'
    ? owner.entry.buttons
    : draftButtons(owner.layered);
}

/** A target offered by « Add a button ». */
interface Target {
  value: string;
  label: string;
  action: Action;
}

/** Props of {@link ScriptButtons}. */
export interface ScriptButtonsProps {
  /** Whose buttons, with them. */
  owner: ButtonsOwner;
  /** The script (entries for the targets). */
  script: BotScript;
}

/**
 * A welcome variant's, the scope's or an editor entry's buttons, edited. Renders inside a
 * `BotConsoleProvider`.
 *
 * @param props - Owner and its buttons, the script
 * @returns The editor
 */
export function ScriptButtons({ owner, script }: ScriptButtonsProps) {
  return owner.kind === 'entry' ? (
    <EntryButtons owner={owner} script={script} />
  ) : (
    <DraftButtons owner={owner} script={script} />
  );
}

/** A welcome variant's or the scope's buttons: saved in the draft. */
function DraftButtons({
  owner,
  script,
}: {
  owner: Exclude<ButtonsOwner, { kind: 'entry' }>;
  script: BotScript;
}) {
  const { save } = useBotConsole();
  /** The draft's edit of the list (null: the code's). */
  const saveList = (list: Action[] | null) =>
    save(
      owner.kind === 'scope'
        ? { scope: list }
        : { welcomeEdit: { id: owner.id, actions: list } }
    );
  return (
    <ButtonsEditor
      owner={owner}
      script={script}
      onSave={saveList}
      replaced={owner.layered.draft !== null}
    />
  );
}

/**
 * An editor entry's buttons: its `ai_faq_entries` row's `actions`, updated alone with the row's
 * `updatedAt` (a list saved over a newer row is refused, the row read again), then the script.
 */
function EntryButtons({
  owner,
  script,
}: {
  owner: Extract<ButtonsOwner, { kind: 'entry' }>;
  script: BotScript;
}) {
  const { t } = useTranslation('ai');
  const { t: tCrud } = useTranslation('crud');
  const { bot } = useBotConsole();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const { entry } = owner;
  const rows = useCrudListSafe(aiFaqEntryEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'language', operator: '==', value: entry.language },
        { field: 'key', operator: '==', value: entry.key },
      ],
    },
    pagination: 'client',
  });
  const { bulk } = useCrudSafe(aiFaqEntryEntity);
  const invalidate = useConsoleInvalidate();

  if (rows.error) {
    return (
      <CrudLoadError
        error={rows.error}
        entity={t('chatbotAdmin.console.script.entries')}
        onRetry={rows.refresh}
      />
    );
  }

  const saveList = async (actions: Action[] | null) => {
    const row = rows.items[0];
    if (!row)
      throw new Error(
        `[templates] No ai_faq_entries row for ${entry.language}/${entry.key}`
      );
    const version = row.updatedAt;
    const result = await bulk({
      updates: [
        {
          id: row.id,
          patch: { actions: actions ?? [] },
          ...(typeof version === 'string'
            ? { expectedUpdatedAt: version }
            : {}),
        },
      ],
    });
    const failure = result.failed[0];
    if (failure) {
      await rows.refresh();
      throw new ConsoleRefusal([
        {
          path: 'actions',
          message: failure.i18nKey ? tCrud(failure.i18nKey) : failure.error,
        },
      ]);
    }
    await invalidate();
  };
  return (
    <ButtonsEditor
      owner={owner}
      script={script}
      onSave={saveList}
      reading={rows.loading}
    />
  );
}

/** The list edited: reorder, remove, add; each press hands the new list to `onSave`. */
function ButtonsEditor({
  owner,
  script,
  onSave,
  replaced = false,
  reading = false,
}: ScriptButtonsProps & {
  /** Saves the list; null: the code's. */
  onSave: (actions: Action[] | null) => Promise<void>;
  /** The draft replaces the code's list: « Use the code's buttons » is offered. */
  replaced?: boolean;
  /** What the save writes on is still being read. */
  reading?: boolean;
}) {
  const { t, language } = useTranslation('ai');
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const write = useMutation({ mutationFn: onSave });
  const busy = write.isPending || reading;
  const layered = owner.kind === 'entry' ? null : owner.layered;
  const buttons = ownerButtons(owner);
  const actions = buttons.map(toAction);

  const entries = entriesByKey(script.entries, language);
  const targets: Target[] = [
    ...capabilities
      .filter(
        (cap) => cap.name !== FAQ_CAPABILITY && cap.startedBy.includes('button')
      )
      .map((cap) => ({
        value: `c:${cap.name}`,
        label: cap.title,
        action: { name: cap.name },
      })),
    ...[...entries.values()].map(({ entry }) => ({
      value: `e:${entry.key}`,
      label: t('chatbotAdmin.console.script.entryTarget', {
        question: entry.question,
      }),
      action: { name: FAQ_CAPABILITY, arguments: { entry: entry.key } },
    })),
  ];

  const leadsTo = (action: Action) => {
    const entry =
      action.name === FAQ_CAPABILITY ? action.arguments?.entry : undefined;
    if (typeof entry === 'string')
      return t('chatbotAdmin.console.script.entryTarget', {
        question: entries.get(entry)?.entry.question ?? entry,
      });
    return (
      capabilities.find((cap) => cap.name === action.name)?.title ?? action.name
    );
  };

  return (
    <Stack gap="medium">
      {layered ? (
        <Stack direction="row" align="center" gap="tight" wrap="wrap">
          <Badge variant={layered.draft ? 'primary' : 'muted'}>
            {layered.draft
              ? t('chatbotAdmin.console.script.layer.draft')
              : t('chatbotAdmin.console.script.layer.code')}
          </Badge>
          {buttonsChanged(layered) ? (
            <Badge variant="warning">
              {t('chatbotAdmin.console.script.unpublished')}
            </Badge>
          ) : null}
        </Stack>
      ) : (
        <Text variant="muted" level="small">
          {t('chatbotAdmin.console.script.entryLive')}
        </Text>
      )}
      {buttons.length === 0 ? (
        <Text variant="muted">
          {t('chatbotAdmin.console.script.noButtons')}
        </Text>
      ) : (
        <List
          ordered
          density="dense"
          items={buttons.map((button, index) => {
            const label = button.label ?? button.title ?? button.name;
            return (
              <Stack
                key={`${index}:${button.name}`}
                direction="row"
                justify="between"
                align="center"
                gap="tight"
                wrap="wrap"
              >
                <Stack gap="none">
                  <Stack direction="row" align="center" gap="tight" wrap="wrap">
                    <Text weight="medium">{label}</Text>
                    {button.broken ? (
                      <Badge variant="destructive">
                        {t(
                          `chatbotAdmin.console.script.broken.${button.broken}`
                        )}
                      </Badge>
                    ) : null}
                  </Stack>
                  <Text variant="muted" level="small">
                    {t('chatbotAdmin.console.script.leadsTo', {
                      target: leadsTo(toAction(button)),
                    })}
                  </Text>
                </Stack>
                <Stack direction="row" gap="none">
                  <Button
                    variant="ghost"
                    icon={ArrowUp}
                    aria-label={t('chatbotAdmin.console.script.up', { label })}
                    disabled={index === 0 || busy}
                    onClick={() =>
                      write.mutate(moveItem(actions, index, index - 1))
                    }
                  />
                  <Button
                    variant="ghost"
                    icon={ArrowDown}
                    aria-label={t('chatbotAdmin.console.script.down', {
                      label,
                    })}
                    disabled={index === buttons.length - 1 || busy}
                    onClick={() =>
                      write.mutate(moveItem(actions, index, index + 1))
                    }
                  />
                  <Button
                    variant="ghost"
                    icon={Trash2}
                    aria-label={t('chatbotAdmin.console.script.remove', {
                      label,
                    })}
                    disabled={busy}
                    onClick={() =>
                      write.mutate(
                        actions.filter((_, other) => other !== index)
                      )
                    }
                  />
                </Stack>
              </Stack>
            );
          })}
        />
      )}
      {targets.length > 0 ? (
        <Select
          label={t('chatbotAdmin.console.script.add')}
          value=""
          disabled={busy}
          onValueChange={(value) => {
            const target = targets.find(
              (candidate) => candidate.value === value
            );
            if (target) write.mutate([...actions, target.action]);
          }}
          options={targets.map(({ value, label }) => ({ value, label }))}
        />
      ) : null}
      <ConsoleWriteError error={write.error} />
      {replaced ? (
        <Stack direction="row">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => write.mutate(null)}
          >
            {t('chatbotAdmin.console.script.useCode')}
          </Button>
        </Stack>
      ) : null}
    </Stack>
  );
}
