'use client';
// packages/templates/src/chatbot/ChatbotScriptSection.tsx

/**
 * @fileoverview The console's script: the bot's paths as an outline, each step edited beside it
 * @description An outline, not a canvas (Intercom Procedures), of `botScript`: each welcome
 * variant (who gets it), the scope, then every guided entry; under each, the buttons the draft
 * shows, and under a button opening an entry, that entry and its buttons (`TreeView`, keyboard
 * navigable). The checks come first (a button leading nowhere, an
 * override of a welcome variant the code no longer has), each opening its step. A selected step
 * opens beside the outline, in view while the outline scrolls (a sheet below laptop width): its text in every language (`TextEditor`,
 * edits in the draft's texts), and its buttons (`ScriptButtons`): a welcome variant's or the
 * scope's saved in the draft (`welcomeEdit` / `scope`), an editor entry's at once (its
 * `ai_faq_entries` row); an entry of the app's code or of the site's crawl shows who changes it.
 * `botScript` is read through the admin function (`useAIAdmin`): one overlay spinner until it is
 * in, then the whole section; read again after any console write. The guided entries' own list
 * closes the section: the `ai_faq_entries` rows of the bot through their generated CRUD
 * (`EntityList`: add, edit in place, delete; a row opens its form in a sheet), with « Refresh
 * from the site » (`faqSync`) when the app configured it. Only the languages the app shows (its
 * i18n languages, `i18n.only`): the outline, the checks and the guided entries' list leave the
 * entries in other languages behind the scenes (`scriptInLanguages`).
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import {
  BookOpen,
  CircleQuestionMark,
  LayoutGrid,
  ListChecks,
  MessageSquare,
  MousePointerClick,
  PanelTop,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import {
  Alert,
  Badge,
  Button,
  Card,
  Collapsible,
  DescriptionList,
  Grid,
  List,
  Separator,
  Sheet,
  Spinner,
  Stack,
  Text,
  TreeView,
} from '@donotdev/components';
import type { ResponsiveTemplate, TreeNode } from '@donotdev/components';
import { FAQ_CAPABILITY, getLanguageRouting, useBreakpoint, useTranslation } from '@donotdev/core';
import type { BotScript, FaqSynced, ScriptButton, ScriptEntry } from '@donotdev/core';
import { CrudLoadError, EntityFormRenderer, EntityList } from '@donotdev/ui';

import { useCrudDoc } from '../crud/crudImports';
import {
  ConsoleHeading,
  ConsoleRefusal,
  useAIAdmin,
  useAIAdminWrite,
  useBotCapabilityList,
  useBotConsole,
  useConsoleInvalidate,
  useConsoleTarget,
} from './BotConsole';
import { ConsoleScope } from './ConsoleScope';
import type { ChatbotSectionProps } from './ConsoleScope';
import {
  brokenButtonNode,
  buttonsChanged,
  indexTree,
  SCRIPT_NODE,
  scriptNodeNeedsFix,
  scriptInLanguages,
  scriptTree,
} from './consoleModel';
import type { ScriptNode } from './consoleModel';
import { buttonsKey, ScriptButtons } from './ScriptButtons';
import type { ButtonsOwner } from './ScriptButtons';
import { TextEditor } from './TextEditor';

/** Outline and step side by side from laptop width (2 : 3), stacked below. */
const SPLIT_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  'minmax(0, 1fr)',
  'minmax(0, 2fr) minmax(0, 3fr)',
  'minmax(0, 2fr) minmax(0, 3fr)',
];

/**
 * The step beside the outline stays in view while the outline scrolls (as a listing's side
 * panel): sticky under the top of the page's scroll area, never taller than the screen (its own
 * scroll when the step is long).
 */
const STEP_PANEL_STYLE = {
  position: 'sticky',
  insetBlockStart: 'var(--gap-lg)',
  alignSelf: 'start',
  maxBlockSize: 'calc(100dvh - var(--header-height) - 2 * var(--gap-lg))',
  overflowY: 'auto',
} as const;

/**
 * The bot's paths, edited in the draft. In `ChatbotConsoleTemplate`, or alone on an admin page.
 *
 * @param props - When alone: the bot, the `ai` function, the entities, the sections' pages
 * @returns The section
 */
export function ChatbotScriptSection(props: ChatbotSectionProps) {
  return (
    <ConsoleScope {...props}>
      <Script />
    </ConsoleScope>
  );
}

/** The translator the outline's pure helpers take. */
type Translate = (key: string, options?: Record<string, unknown>) => string;

/** `t` of the `ai` namespace, as a plain function for the helpers. */
function useTranslate(): { t: Translate; language: string } {
  const { t, language } = useTranslation('ai');
  return { t: (key, options) => t(key, options), language };
}

function Script() {
  const { t, language } = useTranslate();
  const { bot } = useBotConsole();
  const { aiBotEntity, aiFaqEntryEntity } = useConsoleTarget().entities;
  const invalidate = useConsoleInvalidate();
  const wide = useBreakpoint('isLaptopOrDesktop');
  const read = useAIAdmin<BotScript>('botScript');
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string> | null>(null);
  const [openEntry, setOpenEntry] = useState<string | null>(null);

  if (read.isLoading) return <Spinner overlay />;
  // the entries in the languages the app shows: the others stay behind the scenes
  const appLanguages = getLanguageRouting().languages;
  const script = read.data && scriptInLanguages(read.data, appLanguages);
  const heading = (
    <ConsoleHeading
      title={t('chatbotAdmin.console.sections.script')}
      description={t('chatbotAdmin.console.descriptions.script')}
      actions={
        <Button
          variant="outline"
          intent="reload"
          loading={read.isFetching}
          // the script, the draft and the guided entries, read again
          onClick={() => void invalidate([aiBotEntity.collection, aiFaqEntryEntity.collection])}
        >
          {t('chatbotAdmin.console.refresh')}
        </Button>
      }
    />
  );
  if (!script) {
    return (
      <Stack gap="large">
        {heading}
        <CrudLoadError
          error={read.error}
          entity={t('chatbotAdmin.console.sections.script')}
          onRetry={() => read.refetch()}
        />
      </Stack>
    );
  }

  const roots = scriptTree(script, language);
  const index = indexTree(roots);
  // the roots open at first; then what the admin opened or closed
  const open = expanded ?? new Set(roots.map((root) => root.id));
  const node = selected === null ? null : (index.get(selected)?.node ?? null);
  const personas = new Map(script.personas.map((persona) => [persona.id, persona.label]));

  const show = (id: string | null) => {
    if (id === null) return;
    setExpanded(new Set([...open, ...(index.get(id)?.ancestors ?? [])]));
    setSelected(id);
  };

  const detail = node ? (
    <StepDetail
      node={node}
      script={script}
      personas={personas}
      nodeOf={(id) => index.get(id)?.node ?? null}
      onSelect={show}
    />
  ) : (
    <Text variant="muted">{t('chatbotAdmin.console.script.select')}</Text>
  );

  return (
    <Stack gap="large">
      {heading}
      <Checks script={script} onShow={show} />
      <Grid cols={SPLIT_COLS} gap="large" align="start">
        <Card title={t('chatbotAdmin.console.script.outline')}>
          <TreeView
            aria-label={t('chatbotAdmin.console.script.outline')}
            nodes={roots.map((root) => treeNode(root, t, personas))}
            selected={selected ? [selected] : []}
            onSelect={(_selected, picked) => setSelected(picked.id)}
            expanded={open}
            onExpand={(next) => setExpanded(next)}
            showLines
          />
        </Card>
        {wide ? <Card style={STEP_PANEL_STYLE}>{detail}</Card> : null}
      </Grid>
      {!wide && node ? (
        <Sheet open onOpenChange={(next) => (next ? undefined : setSelected(null))} title={stepTitle(node, t)}>
          {detail}
        </Sheet>
      ) : null}
      <Stack gap="medium">
        <Separator />
        <ConsoleHeading
          title={t('chatbotAdmin.console.script.entries')}
          description={t('chatbotAdmin.console.script.entriesHint')}
          actions={<SiteFaqSync />}
        />
        <EntityList
          entity={aiFaqEntryEntity}
          queryOptions={{
            where: [
              { field: 'bot', operator: '==', value: bot },
              { field: 'language', operator: 'in', value: appLanguages },
            ],
          }}
          onClick={setOpenEntry}
        />
      </Stack>
      {openEntry !== null ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : setOpenEntry(null))}
          title={t('chatbotAdmin.console.script.entries')}
        >
          <EntryForm id={openEntry} onDone={() => setOpenEntry(null)} />
        </Sheet>
      ) : null}
    </Stack>
  );
}

/**
 * « Refresh from the site »: the site's FAQ crawl (`faqSync`) into the bot's crawled entries,
 * offered only when the app configured it (`botCapabilities`' `canSyncFaq`); its done text or
 * its refusal under it. The entries' list and the script are read again after it.
 */
function SiteFaqSync() {
  const { t } = useTranslation('ai');
  const canSyncFaq = useBotCapabilityList().data?.canSyncFaq === true;
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const sync = useAIAdminWrite<Record<string, never>, FaqSynced>('faqSync', [aiFaqEntryEntity.collection]);
  if (!canSyncFaq) return null;
  return (
    <Stack gap="tight" align="end">
      <Button variant="outline" intent="reload" loading={sync.isPending} onClick={() => sync.mutate({})}>
        {t('capability.faqSync.title')}
      </Button>
      {sync.isSuccess ? <Alert variant="success" title={t('capability.faqSync.done')} /> : null}
      {sync.error ? (
        <Alert
          variant="error"
          title={
            sync.error instanceof ConsoleRefusal
              ? sync.error.issues.map((issue) => issue.message).join('\n')
              : t('chatbotAdmin.console.saveFailed')
          }
        />
      ) : null}
    </Stack>
  );
}

/**
 * A guided entry's form (its `ai_faq_entries` row, the CRUD's edit form): saved, the sheet
 * closes and the script is read again.
 */
function EntryForm({ id, onDone }: { id: string; onDone: () => void }) {
  const { t } = useTranslation('ai');
  const invalidate = useConsoleInvalidate();
  const { aiFaqEntryEntity } = useConsoleTarget().entities;
  const row = useCrudDoc(aiFaqEntryEntity, id);
  if (row.loading) return <Spinner overlay />;
  if (row.error || !row.data) {
    return (
      <CrudLoadError
        error={row.error ?? new Error(`[templates] No ai_faq_entries row ${id}`)}
        entity={t('chatbotAdmin.console.script.entries')}
        onRetry={row.refresh}
      />
    );
  }
  return (
    <EntityFormRenderer
      entity={aiFaqEntryEntity}
      operation="edit"
      instanceKey={id}
      defaultValues={row.data}
      successPath={null}
      onCancel={onDone}
      onSaved={() => {
        onDone();
        void invalidate();
      }}
      stickyActions={false}
    />
  );
}

/** A step's title: the welcome variant, the scope, the cards, a table's card, the entries, a button's label, an entry's question. */
function stepTitle(node: ScriptNode, t: Translate): string {
  switch (node.kind) {
    case 'welcome':
      return t('chatbotAdmin.console.script.welcome', { id: node.variant.id });
    case 'scope':
      return t('chatbotAdmin.console.script.scope');
    case 'cards':
      return t('chatbotAdmin.console.script.cards');
    case 'card':
      return node.card.title;
    case 'entries':
      return t('chatbotAdmin.console.script.entries');
    case 'button':
      return node.button.label ?? node.button.name;
    case 'entry':
      return node.entry.question;
  }
}

/** The outline node of a script node: icon (a warning when it or a step under it needs fixing), title, badges. */
function treeNode(node: ScriptNode, t: Translate, personas: ReadonlyMap<string, string>): TreeNode {
  const badges: string[] = [];
  let icon = MousePointerClick;
  let hint: string | null = null;
  switch (node.kind) {
    case 'welcome':
      icon = MessageSquare;
      hint = node.variant.audiences.map((id) => personas.get(id) ?? id).join(', ') || null;
      if (buttonsChanged(node.variant)) badges.push(t('chatbotAdmin.console.texts.unpublished'));
      break;
    case 'scope':
      icon = ListChecks;
      break;
    case 'cards':
      icon = LayoutGrid;
      break;
    case 'card':
      icon = PanelTop;
      hint = String(node.children.length);
      break;
    case 'entries':
      icon = BookOpen;
      hint = String(node.children.length);
      break;
    case 'button':
      if (node.button.broken) badges.push(t(`chatbotAdmin.console.script.broken.${node.button.broken}`));
      break;
    case 'entry':
      icon = CircleQuestionMark;
      if (node.repeated) hint = t('chatbotAdmin.console.script.repeated');
      break;
  }
  return {
    id: node.id,
    // a step to fix, or a branch holding one: the same warning, so a collapsed branch says where to go
    icon: scriptNodeNeedsFix(node) ? TriangleAlert : icon,
    label: (
      <Stack as="span" direction="row" align="center" gap="tight" wrap="wrap">
        <Text as="span">{stepTitle(node, t)}</Text>
        {hint ? (
          <Text as="span" variant="muted" level="small">
            {hint}
          </Text>
        ) : null}
        {badges.map((badge) => (
          <Badge key={badge} as="span" variant="warning">
            {badge}
          </Badge>
        ))}
      </Stack>
    ),
    ...(node.children ? { children: node.children.map((child) => treeNode(child, t, personas)) } : {}),
  };
}

/** The script's checks: one line with the count, the problems opening on click, each opening its step; a draft override of an unknown welcome, removable. */
function Checks({ script, onShow }: { script: BotScript; onShow: (id: string | null) => void }) {
  const { t, language } = useTranslation('ai');
  const { save } = useBotConsole();
  const [saveFailed, setSaveFailed] = useState(false);
  const { brokenButtons, unknownWelcome } = script.checks;
  const problems = brokenButtons.length + unknownWelcome.length;
  if (problems === 0) {
    return <Alert variant="success" title={t('chatbotAdmin.console.script.checks.clean')} />;
  }
  const showButton = (id: string | null) =>
    id === null ? null : (
      <Button variant="link" onClick={() => onShow(id)}>
        {t('chatbotAdmin.console.script.checks.show')}
      </Button>
    );
  const line = (key: string, text: string, action: ReactNode) => (
    <Stack key={key} direction="row" align="center" gap="tight" wrap="wrap">
      <Text as="span" level="small">
        {text}
      </Text>
      {action}
    </Stack>
  );
  return (
    <Alert
      variant="warning"
      description={
        <Collapsible
          showIcon
          iconStyle="chevron"
          trigger={
            <Text as="span" level="small" weight="semibold">
              {t('chatbotAdmin.console.script.checks.count', { count: problems })}
            </Text>
          }
        >
          <List
            density="dense"
            items={[
              ...brokenButtons.map((broken) =>
                line(
                  `broken:${broken.at}`,
                  t(`chatbotAdmin.console.script.checks.broken.${broken.broken}`, {
                    name: broken.name,
                    entry: broken.entry ?? '',
                    at: broken.at,
                  }),
                  showButton(brokenButtonNode(script, broken, language))
                )
              ),
              ...unknownWelcome.map((unknown) =>
                line(
                  `unknown:${unknown.layer}:${unknown.id}`,
                  t(`chatbotAdmin.console.script.checks.unknownWelcome.${unknown.layer}`, { id: unknown.id }),
                  unknown.layer === 'draft' ? (
                    <Button
                      variant="link"
                      onClick={() => {
                        setSaveFailed(false);
                        save({ welcomeEdit: { id: unknown.id, actions: null } }).catch(() => setSaveFailed(true));
                      }}
                    >
                      {t('chatbotAdmin.console.script.checks.removeOverride')}
                    </Button>
                  ) : null
                )
              ),
              ...(saveFailed
                ? [
                    <Text key="saveFailed" as="span" level="small" variant="destructive">
                      {t('chatbotAdmin.console.saveFailed')}
                    </Text>,
                  ]
                : []),
            ]}
          />
        </Collapsible>
      }
    />
  );
}

/** A small heading inside the step panel. */
function StepHeading({ children }: { children: string }) {
  return (
    <Text as="h4" level="h6" weight="semibold">
      {children}
    </Text>
  );
}

/** Persona chips: those a step is for, those it may be for. */
function PersonaChips({ ids, labels, maybe }: { ids: readonly string[]; labels: ReadonlyMap<string, string>; maybe?: boolean }) {
  return (
    <Stack direction="row" gap="tight" wrap="wrap">
      {ids.map((id) => (
        <Badge key={id} as="span" variant={maybe ? 'outline' : 'secondary'}>
          {labels.get(id) ?? id}
        </Badge>
      ))}
    </Stack>
  );
}

/** An entry's buttons: edited when an editor wrote it, else listed with who changes them. */
function EntryButtons({ entry, script }: { entry: ScriptEntry; script: BotScript }) {
  const { t } = useTranslation('ai');
  if (entry.editable) {
    const owner: ButtonsOwner = { kind: 'entry', entry };
    return <ScriptButtons key={buttonsKey(owner)} owner={owner} script={script} />;
  }
  return (
    <Stack gap="medium">
      {entry.buttons.length === 0 ? (
        <Text variant="muted">{t('chatbotAdmin.console.script.noButtons')}</Text>
      ) : (
        <List
          ordered
          density="dense"
          items={entry.buttons.map((button: ScriptButton, index) => (
            <Stack key={`${index}:${button.name}`} direction="row" align="center" gap="tight" wrap="wrap">
              <Text as="span">{button.label ?? button.name}</Text>
              {button.broken ? (
                <Badge as="span" variant="destructive">
                  {t(`chatbotAdmin.console.script.broken.${button.broken}`)}
                </Badge>
              ) : null}
            </Stack>
          ))}
        />
      )}
      <Text variant="muted" level="small">
        {t(`chatbotAdmin.console.script.entryEdit.${entry.feeder}`)}
      </Text>
    </Stack>
  );
}

/** The selected step: what it is, its text, its buttons. */
function StepDetail({
  node,
  script,
  personas,
  nodeOf,
  onSelect,
}: {
  node: ScriptNode;
  script: BotScript;
  personas: ReadonlyMap<string, string>;
  /** An outline node by id. */
  nodeOf: (id: string) => ScriptNode | null;
  onSelect: (id: string | null) => void;
}) {
  const { t } = useTranslate();
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const title = (
    <Text as="h3" level="h5" weight="semibold">
      {stepTitle(node, t)}
    </Text>
  );

  switch (node.kind) {
    case 'welcome': {
      const { variant } = node;
      const everyone = t('chatbotAdmin.console.everyone');
      return (
        <Stack gap="large">
          {title}
          <DescriptionList
            orientation="rows"
            items={[
              {
                label: t('chatbotAdmin.console.script.when'),
                value: variant.when ? (
                  <Text as="code" level="small">
                    {variant.when}
                  </Text>
                ) : (
                  everyone
                ),
              },
              {
                label: t('chatbotAdmin.console.script.audiences'),
                value:
                  variant.audiences.length > 0 ? (
                    <PersonaChips ids={variant.audiences} labels={personas} />
                  ) : (
                    t('chatbotAdmin.console.none')
                  ),
              },
              ...(variant.undecided.length > 0
                ? [
                    {
                      label: t('chatbotAdmin.console.script.undecided'),
                      value: <PersonaChips ids={variant.undecided} labels={personas} maybe />,
                    },
                  ]
                : []),
            ]}
          />
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.message')}</StepHeading>
          <TextEditor textKey={variant.text} />
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.buttons')}</StepHeading>
          <ScriptButtons
            key={buttonsKey({ kind: 'welcome', id: variant.id, layered: variant })}
            owner={{ kind: 'welcome', id: variant.id, layered: variant }}
            script={script}
          />
        </Stack>
      );
    }
    case 'scope':
      return (
        <Stack gap="large">
          {title}
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.script.scopeHint')}
          </Text>
          <ScriptButtons
            key={buttonsKey({ kind: 'scope', layered: script.scope })}
            owner={{ kind: 'scope', layered: script.scope }}
            script={script}
          />
        </Stack>
      );
    case 'cards':
      return (
        <Stack gap="medium">
          {title}
          <Text variant="muted">{t('chatbotAdmin.console.script.cardsHint')}</Text>
        </Stack>
      );
    case 'card': {
      const { card } = node;
      return (
        <Stack gap="large">
          {title}
          <DescriptionList
            orientation="rows"
            items={[
              {
                label: t('chatbotAdmin.console.script.table'),
                value: (
                  <Text as="code" level="small">
                    {card.table}
                  </Text>
                ),
              },
            ]}
          />
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.buttons')}</StepHeading>
          <List
            ordered
            density="dense"
            items={card.buttons.map((button, index) => (
              <Stack key={`${index}:${button.name}`} direction="row" align="center" gap="tight" wrap="wrap">
                <Text as="span">{button.label ?? button.name}</Text>
                <Text as="span" variant="muted" level="small">
                  {Object.entries(button.fields)
                    .map(([argument, field]) => t('chatbotAdmin.console.script.cardField', { argument, field }))
                    .join(', ')}
                </Text>
                {button.broken ? (
                  <Badge as="span" variant="destructive">
                    {t(`chatbotAdmin.console.script.broken.${button.broken}`)}
                  </Badge>
                ) : null}
              </Stack>
            ))}
          />
          <Text variant="muted" level="small">
            {t('chatbotAdmin.console.script.cardEdit')}
          </Text>
        </Stack>
      );
    }
    case 'entries':
      return (
        <Stack gap="medium">
          {title}
          <Text variant="muted">{t('chatbotAdmin.console.script.entriesHint')}</Text>
        </Stack>
      );
    case 'button': {
      const { button } = node;
      // the list holding it: a welcome variant's, the scope's, a table's card (code only), an entry's (edited when an editor wrote it)
      const holder = nodeOf(node.owner);
      const readOnlyEntry = holder?.kind === 'entry' && !holder.entry.editable ? holder.entry : null;
      return (
        <Stack gap="large">
          {title}
          <DescriptionList
            orientation="rows"
            items={[
              {
                label: t('chatbotAdmin.console.script.target'),
                value:
                  button.name === FAQ_CAPABILITY && button.entry !== null
                    ? t('chatbotAdmin.console.script.entryTarget', {
                        question:
                          script.entries.find((entry) => entry.key === button.entry)?.question ?? button.entry,
                      })
                    : (capabilities.find((cap) => cap.name === button.name)?.title ?? button.name),
              },
              ...(button.broken
                ? [
                    {
                      label: t('chatbotAdmin.console.script.problem'),
                      value: (
                        <Badge as="span" variant="destructive">
                          {t(`chatbotAdmin.console.script.broken.${button.broken}`)}
                        </Badge>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {holder?.kind === 'card' ? (
            <Text variant="muted" level="small">
              {t('chatbotAdmin.console.script.cardEdit')}
            </Text>
          ) : readOnlyEntry ? (
            <Text variant="muted" level="small">
              {t(`chatbotAdmin.console.script.entryEdit.${readOnlyEntry.feeder}`)}
            </Text>
          ) : (
            <Stack direction="row">
              <Button variant="outline" onClick={() => onSelect(node.owner)}>
                {t('chatbotAdmin.console.script.editList')}
              </Button>
            </Stack>
          )}
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.label')}</StepHeading>
          {/* a button without its own label key shows its target's title */}
          <TextEditor textKey={button.title ?? `capability.${button.name}.title`} />
        </Stack>
      );
    }
    case 'entry': {
      const { entry } = node;
      return (
        <Stack gap="large">
          {title}
          <DescriptionList
            orientation="rows"
            items={[
              {
                label: t('chatbotAdmin.console.script.key'),
                value: (
                  <Text as="code" level="small">
                    {entry.key}
                  </Text>
                ),
              },
              {
                label: t('chatbotAdmin.console.script.source'),
                value: t(`chatbotAdmin.console.script.sources.${entry.feeder}`),
              },
              { label: t('chatbotAdmin.console.script.languages'), value: node.languages.map((l) => l.toUpperCase()).join(', ') },
            ]}
          />
          {node.repeated ? (
            <Stack direction="row">
              <Button variant="outline" onClick={() => onSelect(SCRIPT_NODE.entry(entry.key))}>
                {t('chatbotAdmin.console.script.openEntry')}
              </Button>
            </Stack>
          ) : null}
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.buttons')}</StepHeading>
          <EntryButtons entry={entry} script={script} />
        </Stack>
      );
    }
  }
}
