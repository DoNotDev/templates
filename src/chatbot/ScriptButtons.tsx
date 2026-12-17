'use client';
// packages/templates/src/chatbot/ScriptButtons.tsx

/**
 * @fileoverview The buttons of a welcome variant, of the scope or of a guided entry, edited
 * @description The list shown (a welcome variant's or the scope's: the draft's replacement, else
 * the code's; an entry's: its own): each button's label, where it leads, a broken target flagged;
 * up / down to reorder, remove; « Add a button » picks a target among the app's capabilities the
 * chat offers (`botCapabilities`, API-only ones left out: `api`) and its guided entries (a `faq`
 * button opening that entry). « Save buttons » writes the list: a welcome variant's or the
 * scope's in the draft (`useBotConsole().save` `welcomeEdit` / `scope`; « Use the code's
 * buttons » removes the draft's replacement), an editor entry's at once (its `ai_faq_entries`
 * row through the generated CRUD: an update of `actions` only, with the row's `updatedAt`, so an
 * answer another admin edits meanwhile is not lost and a list saved over a newer one is refused;
 * entries have no draft), then `botScript` is read again. A label keeps its text key: its
 * wording is edited in Texts.
 *
 * @version 0.1.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Alert, Badge, Button, List, Select, Stack, Text } from '@donotdev/components';
import { FAQ_CAPABILITY, useTranslation } from '@donotdev/core';
import type {
  Action,
  BotScript,
  BrokenTarget,
  CapabilityIssue,
  LayeredButtons,
  ScriptButton,
  ScriptEntry,
} from '@donotdev/core';
import { CrudLoadError } from '@donotdev/ui';

import { useCrud, useCrudList } from '../crud/crudImports';
import { aiFaqEntryEntity } from './aiImports';
import { ConsoleRefusal, useBotCapabilityList, useBotConsole, useConsoleInvalidate } from './BotConsole';
import { buttonsChanged, draftButtons, entriesByKey, moveItem, toAction } from './consoleModel';

/** Whose buttons: a welcome variant's or the scope's (in the draft, with their layers), or an editor entry's. */
export type ButtonsOwner =
  | { kind: 'welcome'; id: string; layered: LayeredButtons }
  | { kind: 'scope'; layered: LayeredButtons }
  | { kind: 'entry'; entry: ScriptEntry };

/** The buttons an owner shows now. */
function ownerButtons(owner: ButtonsOwner): ScriptButton[] {
  return owner.kind === 'entry' ? owner.entry.buttons : draftButtons(owner.layered);
}

/**
 * The editor's key for an owner's buttons: it starts again from the list shown when that list
 * changes (a save, another admin's edit read again).
 *
 * @param owner - Whose buttons
 * @returns The key
 */
export function buttonsKey(owner: ButtonsOwner): string {
  return JSON.stringify(ownerButtons(owner).map(toAction));
}

/** A button in the editor: what the draft stores, and how it reads. */
interface EditedButton {
  action: Action;
  label: string;
  broken: BrokenTarget | null;
}

/** A target offered by « Add a button ». */
interface Target {
  value: string;
  label: string;
  action: Action;
}

/** Props of {@link ScriptButtons}. */
export interface ScriptButtonsProps {
  /** Whose buttons, with them. Key the editor with {@link buttonsKey}. */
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
function DraftButtons({ owner, script }: { owner: Exclude<ButtonsOwner, { kind: 'entry' }>; script: BotScript }) {
  const { save } = useBotConsole();
  /** The draft's edit of the list (null: the code's). */
  const saveList = (list: Action[] | null) =>
    save(owner.kind === 'scope' ? { scope: list } : { welcomeEdit: { id: owner.id, actions: list } });
  return (
    <ButtonsEditor
      owner={owner}
      script={script}
      onSave={saveList}
      {...(owner.layered.draft ? { onUseCode: () => saveList(null) } : {})}
    />
  );
}

/**
 * An editor entry's buttons: its `ai_faq_entries` row's `actions`, updated alone with the row's
 * `updatedAt` (a list saved over a newer row is refused, the row read again), then the script.
 */
function EntryButtons({ owner, script }: { owner: Extract<ButtonsOwner, { kind: 'entry' }>; script: BotScript }) {
  const { t } = useTranslation('ai');
  const { t: tCrud } = useTranslation('crud');
  const { bot } = useBotConsole();
  const { entry } = owner;
  const rows = useCrudList(aiFaqEntryEntity, {
    queryOptions: {
      where: [
        { field: 'bot', operator: '==', value: bot },
        { field: 'language', operator: '==', value: entry.language },
        { field: 'key', operator: '==', value: entry.key },
      ],
    },
    pagination: 'client',
  });
  const { bulk } = useCrud(aiFaqEntryEntity);
  const invalidate = useConsoleInvalidate();

  if (rows.error) {
    return <CrudLoadError error={rows.error} entity={t('chatbotAdmin.console.script.entries')} onRetry={rows.refresh} />;
  }

  const saveList = async (actions: Action[]) => {
    const row = rows.items[0];
    if (!row) throw new Error(`[templates] No ai_faq_entries row for ${entry.language}/${entry.key}`);
    const version = row.updatedAt;
    const result = await bulk({
      updates: [
        { id: row.id, patch: { actions }, ...(typeof version === 'string' ? { expectedUpdatedAt: version } : {}) },
      ],
    });
    const failure = result.failed[0];
    if (failure) {
      // a newer row: read again, the admin redoes the edit on it
      await rows.refresh();
      throw new ConsoleRefusal([{ path: 'actions', message: failure.i18nKey ? tCrud(failure.i18nKey) : failure.error }]);
    }
    await invalidate();
  };
  return <ButtonsEditor owner={owner} script={script} onSave={saveList} reading={rows.loading} />;
}

/** The list edited: reorder, remove, add; « Save buttons » hands it to `onSave`. */
function ButtonsEditor({
  owner,
  script,
  onSave,
  onUseCode,
  reading = false,
}: ScriptButtonsProps & {
  /** Saves the list. */
  onSave: (actions: Action[]) => Promise<void>;
  /** Removes the draft's replacement (a welcome variant's or the scope's list the draft replaces). */
  onUseCode?: () => Promise<void>;
  /** What the save writes on is still being read. */
  reading?: boolean;
}) {
  const { t, language } = useTranslation('ai');
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const layered = owner.kind === 'entry' ? null : owner.layered;
  const initial: EditedButton[] = ownerButtons(owner).map((button) => ({
    action: toAction(button),
    label: button.label ?? button.title ?? button.name,
    broken: button.broken,
  }));
  const [buttons, setButtons] = useState<EditedButton[]>(initial);
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<readonly CapabilityIssue[]>([]);

  const entries = entriesByKey(script.entries, language);
  const targets: Target[] = [
    ...capabilities
      // a button is the chat's: an API-only capability is never one
      .filter((cap) => cap.name !== FAQ_CAPABILITY && !cap.api)
      .map((cap) => ({ value: `c:${cap.name}`, label: cap.title, action: { name: cap.name } })),
    ...[...entries.values()].map(({ entry }) => ({
      value: `e:${entry.key}`,
      label: t('chatbotAdmin.console.script.entryTarget', { question: entry.question }),
      action: { name: FAQ_CAPABILITY, arguments: { entry: entry.key } },
    })),
  ];

  const leadsTo = (action: Action) => {
    const entry = action.name === FAQ_CAPABILITY ? action.arguments?.entry : undefined;
    if (typeof entry === 'string')
      return t('chatbotAdmin.console.script.entryTarget', {
        question: entries.get(entry)?.entry.question ?? entry,
      });
    return capabilities.find((cap) => cap.name === action.name)?.title ?? action.name;
  };

  const dirty = JSON.stringify(buttons.map((b) => b.action)) !== JSON.stringify(initial.map((b) => b.action));

  const write = async (work: () => Promise<void>) => {
    setSaving(true);
    setIssues([]);
    try {
      await work();
    } catch (error) {
      setIssues(
        error instanceof ConsoleRefusal ? error.issues : [{ message: t('chatbotAdmin.console.saveFailed') }]
      );
    } finally {
      setSaving(false);
    }
  };

  const saveList = () => write(() => onSave(buttons.map((b) => b.action)));

  return (
    <Stack gap="medium">
      {layered ? (
        <Stack direction="row" align="center" gap="tight" wrap="wrap">
          <Badge variant={layered.draft ? 'primary' : 'muted'}>
            {layered.draft ? t('chatbotAdmin.console.script.layer.draft') : t('chatbotAdmin.console.script.layer.code')}
          </Badge>
          {buttonsChanged(layered) ? (
            <Badge variant="warning">{t('chatbotAdmin.console.texts.unpublished')}</Badge>
          ) : null}
        </Stack>
      ) : (
        <Text variant="muted" level="small">
          {t('chatbotAdmin.console.script.entryLive')}
        </Text>
      )}
      {buttons.length === 0 ? (
        <Text variant="muted">{t('chatbotAdmin.console.script.noButtons')}</Text>
      ) : (
        <List
          ordered
          density="dense"
          items={buttons.map((button, index) => (
            <Stack
              key={`${index}:${button.action.name}`}
              direction="row"
              justify="between"
              align="center"
              gap="tight"
              wrap="wrap"
            >
              <Stack gap="none">
                <Stack direction="row" align="center" gap="tight" wrap="wrap">
                  <Text weight="medium">{button.label}</Text>
                  {button.broken ? (
                    <Badge variant="destructive">{t(`chatbotAdmin.console.script.broken.${button.broken}`)}</Badge>
                  ) : null}
                </Stack>
                <Text variant="muted" level="small">
                  {t('chatbotAdmin.console.script.leadsTo', { target: leadsTo(button.action) })}
                </Text>
              </Stack>
              <Stack direction="row" gap="none">
                <Button
                  variant="ghost"
                  icon={ArrowUp}
                  aria-label={t('chatbotAdmin.console.script.up', { label: button.label })}
                  disabled={index === 0 || saving}
                  onClick={() => setButtons(moveItem(buttons, index, index - 1))}
                />
                <Button
                  variant="ghost"
                  icon={ArrowDown}
                  aria-label={t('chatbotAdmin.console.script.down', { label: button.label })}
                  disabled={index === buttons.length - 1 || saving}
                  onClick={() => setButtons(moveItem(buttons, index, index + 1))}
                />
                <Button
                  variant="ghost"
                  icon={Trash2}
                  aria-label={t('chatbotAdmin.console.script.remove', { label: button.label })}
                  disabled={saving}
                  onClick={() => setButtons(buttons.filter((_, other) => other !== index))}
                />
              </Stack>
            </Stack>
          ))}
        />
      )}
      {targets.length > 0 ? (
        <Select
          label={t('chatbotAdmin.console.script.add')}
          // no value: each pick adds a button and the select shows its label again
          value=""
          onValueChange={(value) => {
            const target = targets.find((candidate) => candidate.value === value);
            if (target) setButtons([...buttons, { action: target.action, label: target.label, broken: null }]);
          }}
          options={targets.map(({ value, label }) => ({ value, label }))}
        />
      ) : null}
      {issues.length > 0 ? (
        <Alert
          variant="error"
          title={t('chatbotAdmin.console.saveRefused')}
          description={issues.map((issue) => issue.message).join('\n')}
        />
      ) : null}
      <Stack direction="row" gap="tight" wrap="wrap">
        <Button
          intent="save"
          variant="primary"
          loading={saving || reading}
          disabled={!dirty}
          onClick={() => void saveList()}
        >
          {t('chatbotAdmin.console.script.save')}
        </Button>
        {dirty ? (
          <Button variant="outline" intent="cancel" disabled={saving} onClick={() => setButtons(initial)}>
            {t('chatbotAdmin.console.discard')}
          </Button>
        ) : null}
        {onUseCode ? (
          <Button variant="ghost" disabled={saving} onClick={() => void write(onUseCode)}>
            {t('chatbotAdmin.console.script.useCode')}
          </Button>
        ) : null}
      </Stack>
    </Stack>
  );
}
