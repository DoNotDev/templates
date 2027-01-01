'use client';

/**
 * @fileoverview The Edit page's Buttons tab: the bot's paths as an outline, each step edited beside it
 * @description An outline, not a canvas (Intercom Procedures), of `botScript`: each welcome
 * variant (who gets it), the scope, then every guided entry; under each, its buttons, and under a
 * button opening an entry, that entry and its buttons (`TreeView`, keyboard navigable). The
 * selected step is the URL's (`EDIT_QUERY.step`) and opens beside the outline, in view while the
 * outline scrolls (a sheet below laptop width). Everybody here changes the words: a
 * welcome's message, a button's label (`TextEditor`, in the draft); who may change the wording only
 * does so on the script visitors get (`publishedScript`). Who sets the bot up works on the
 * draft's: they also see the checks (a button leading nowhere, an override
 * of a welcome variant the code no longer has) and change the lists and where buttons lead
 * (`ScriptButtons`). Only the languages the app shows (its i18n languages, `i18n.only`): the
 * outline and the checks leave the entries in other languages behind the scenes
 * (`scriptInLanguages`).
 *
 * @version 0.5.3
 * @since 0.5.3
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
import {
  FAQ_CAPABILITY,
  getLanguageRouting,
  useBreakpoint,
  useMutation,
  useTranslation,
} from '@donotdev/core';
import type { BotScript, ScriptButton } from '@donotdev/core';
import { CrudLoadError, useQueryParams } from '@donotdev/ui';

import {
  ConsoleWriteError,
  useAIAdmin,
  useBotCapabilityList,
  useBotConsole,
} from './BotConsole';
import {
  brokenButtonNode,
  buttonsChanged,
  draftButtons,
  EDIT_QUERY,
  indexTree,
  publishedScript,
  SCRIPT_NODE,
  scriptNodeNeedsFix,
  scriptInLanguages,
  scriptTree,
} from './consoleModel';
import type { ScriptNode } from './consoleModel';
import { ScriptButtons } from './ScriptButtons';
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

/** The translator the outline's pure helpers take. */
type Translate = (key: string, options?: Record<string, unknown>) => string;

/** `t` of the `ai` namespace, as a plain function for the helpers. */
function useTranslate(): { t: Translate; language: string } {
  const { t, language } = useTranslation('ai');
  return { t: (key, options) => t(key, options), language };
}

/**
 * The bot's paths: their words, and their buttons too for who sets the bot up.
 *
 * @returns The tab
 */
export function ButtonsTab() {
  const { t, language } = useTranslate();
  const { setsUp } = useBotConsole();
  const wide = useBreakpoint('isLaptopOrDesktop');
  const { query, setQueries } = useQueryParams();
  const read = useAIAdmin<BotScript>('botScript');

  if (read.isLoading) return <Spinner overlay />;
  if (!read.data) {
    return (
      <CrudLoadError
        error={read.error}
        entity={t('chatbotAdmin.console.tabs.buttons')}
        onRetry={() => read.refetch()}
      />
    );
  }
  const shown = scriptInLanguages(read.data, getLanguageRouting().languages);
  const script = setsUp ? shown : publishedScript(shown);
  const roots = scriptTree(script, language);
  const index = indexTree(roots);
  const selected = query.get(EDIT_QUERY.step);
  const step = selected === null ? undefined : index.get(selected);
  const personas = new Map(
    script.personas.map((persona) => [persona.id, persona.label])
  );
  const show = (id: string | null) =>
    setQueries({ [EDIT_QUERY.step]: id }, { preserveScroll: true });

  const detail = step ? (
    <StepDetail
      node={step.node}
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
      {setsUp ? <Checks script={script} onShow={show} /> : null}
      <Grid cols={SPLIT_COLS} gap="large" align="start">
        <Card title={t('chatbotAdmin.console.script.outline')}>
          <TreeView
            key={step?.ancestors.join() ?? ''}
            aria-label={t('chatbotAdmin.console.script.outline')}
            nodes={roots.map((root) => treeNode(root, t, personas, setsUp))}
            selected={selected ? [selected] : []}
            onSelect={(_selected, picked) => show(picked.id)}
            defaultExpanded={[
              ...roots.map((root) => root.id),
              ...(step?.ancestors ?? []),
            ]}
            showLines
          />
        </Card>
        {wide ? <Card style={STEP_PANEL_STYLE}>{detail}</Card> : null}
      </Grid>
      {!wide && step ? (
        <Sheet
          open
          onOpenChange={(next) => (next ? undefined : show(null))}
          title={stepTitle(step.node, t)}
        >
          {detail}
        </Sheet>
      ) : null}
    </Stack>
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
function treeNode(
  node: ScriptNode,
  t: Translate,
  personas: ReadonlyMap<string, string>,
  /** Who sets the bot up: what is to fix or to publish is marked. */
  setsUp: boolean
): TreeNode {
  const badges: string[] = [];
  let icon = MousePointerClick;
  let hint: string | null = null;
  switch (node.kind) {
    case 'welcome':
      icon = MessageSquare;
      hint =
        node.variant.audiences.map((id) => personas.get(id) ?? id).join(', ') ||
        null;
      if (setsUp && buttonsChanged(node.variant))
        badges.push(t('chatbotAdmin.console.script.unpublished'));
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
      if (setsUp && node.button.broken)
        badges.push(
          t(`chatbotAdmin.console.script.broken.${node.button.broken}`)
        );
      break;
    case 'entry':
      icon = CircleQuestionMark;
      if (node.repeated) hint = t('chatbotAdmin.console.script.repeated');
      break;
  }
  return {
    id: node.id,
    icon: setsUp && scriptNodeNeedsFix(node) ? TriangleAlert : icon,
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
    ...(node.children
      ? {
          children: node.children.map((child) =>
            treeNode(child, t, personas, setsUp)
          ),
        }
      : {}),
  };
}

/** The script's checks: one line with the count, the problems opening on click, each opening its step; a draft override of an unknown welcome, removable. */
function Checks({
  script,
  onShow,
}: {
  script: BotScript;
  onShow: (id: string | null) => void;
}) {
  const { t, language } = useTranslation('ai');
  const { save } = useBotConsole();
  const removeOverride = useMutation({
    mutationFn: (id: string) => save({ welcomeEdit: { id, actions: null } }),
  });
  const { brokenButtons, unknownWelcome } = script.checks;
  const problems = brokenButtons.length + unknownWelcome.length;
  if (problems === 0) {
    return (
      <Alert
        variant="success"
        title={t('chatbotAdmin.console.script.checks.clean')}
      />
    );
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
              {t('chatbotAdmin.console.script.checks.count', {
                count: problems,
              })}
            </Text>
          }
        >
          <List
            density="dense"
            items={[
              ...brokenButtons.map((broken) =>
                line(
                  `broken:${broken.at}`,
                  t(
                    `chatbotAdmin.console.script.checks.broken.${broken.broken}`,
                    {
                      name: broken.name,
                      entry: broken.entry ?? '',
                      at: broken.at,
                    }
                  ),
                  showButton(brokenButtonNode(script, broken, language))
                )
              ),
              ...unknownWelcome.map((unknown) =>
                line(
                  `unknown:${unknown.layer}:${unknown.id}`,
                  t(
                    `chatbotAdmin.console.script.checks.unknownWelcome.${unknown.layer}`,
                    { id: unknown.id }
                  ),
                  unknown.layer === 'draft' ? (
                    <Button
                      variant="link"
                      disabled={removeOverride.isPending}
                      onClick={() => removeOverride.mutate(unknown.id)}
                    >
                      {t('chatbotAdmin.console.script.checks.removeOverride')}
                    </Button>
                  ) : null
                )
              ),
            ]}
          />
          <ConsoleWriteError error={removeOverride.error} />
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
function PersonaChips({
  ids,
  labels,
  maybe,
}: {
  ids: readonly string[];
  labels: ReadonlyMap<string, string>;
  maybe?: boolean;
}) {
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

/** A list of buttons nobody edits here, and who changes it. */
function ButtonList({
  buttons,
  hint,
}: {
  buttons: readonly ScriptButton[];
  hint?: string;
}) {
  const { t } = useTranslation('ai');
  const { setsUp } = useBotConsole();
  return (
    <Stack gap="medium">
      {buttons.length === 0 ? (
        <Text variant="muted">
          {t('chatbotAdmin.console.script.noButtons')}
        </Text>
      ) : (
        <List
          ordered
          density="dense"
          items={buttons.map((button, index) => (
            <Stack
              key={`${index}:${button.name}`}
              direction="row"
              align="center"
              gap="tight"
              wrap="wrap"
            >
              <Text as="span">{button.label ?? button.name}</Text>
              {setsUp && button.broken ? (
                <Badge as="span" variant="destructive">
                  {t(`chatbotAdmin.console.script.broken.${button.broken}`)}
                </Badge>
              ) : null}
            </Stack>
          ))}
        />
      )}
      {setsUp && hint ? (
        <Text variant="muted" level="small">
          {hint}
        </Text>
      ) : null}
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
  const { setsUp } = useBotConsole();
  const capabilities = useBotCapabilityList().data?.capabilities ?? [];
  const title = (
    <Text as="h3" level="h5" weight="semibold">
      {stepTitle(node, t)}
    </Text>
  );

  switch (node.kind) {
    case 'welcome': {
      const { variant } = node;
      return (
        <Stack gap="large">
          {title}
          <DescriptionList
            orientation="rows"
            items={[
              ...(setsUp
                ? [
                    {
                      label: t('chatbotAdmin.console.script.when'),
                      value: variant.when ? (
                        <Text as="code" level="small">
                          {variant.when}
                        </Text>
                      ) : (
                        t('chatbotAdmin.console.everyone')
                      ),
                    },
                  ]
                : []),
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
                      value: (
                        <PersonaChips
                          ids={variant.undecided}
                          labels={personas}
                          maybe
                        />
                      ),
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
          {setsUp ? (
            <ScriptButtons
              key={node.id}
              owner={{ kind: 'welcome', id: variant.id, layered: variant }}
              script={script}
            />
          ) : (
            <ButtonList buttons={draftButtons(variant)} />
          )}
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
          {setsUp ? (
            <ScriptButtons
              key={node.id}
              owner={{ kind: 'scope', layered: script.scope }}
              script={script}
            />
          ) : (
            <ButtonList buttons={draftButtons(script.scope)} />
          )}
        </Stack>
      );
    case 'cards':
      return (
        <Stack gap="medium">
          {title}
          <Text variant="muted">
            {t('chatbotAdmin.console.script.cardsHint')}
          </Text>
        </Stack>
      );
    case 'card': {
      const { card } = node;
      return (
        <Stack gap="large">
          {title}
          {setsUp ? (
            <DescriptionList
              orientation="rows"
              items={[
                {
                  label: t('chatbotAdmin.console.script.table'),
                  value: card.table,
                },
                ...card.buttons.flatMap((button) =>
                  Object.keys(button.fields).length === 0
                    ? []
                    : [
                        {
                          label: button.label ?? button.name,
                          value: Object.entries(button.fields)
                            .map(([argument, field]) =>
                              t('chatbotAdmin.console.script.cardField', {
                                argument,
                                field,
                              })
                            )
                            .join(', '),
                        },
                      ]
                ),
              ]}
            />
          ) : null}
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.buttons')}</StepHeading>
          <ButtonList
            buttons={card.buttons}
            hint={t('chatbotAdmin.console.script.cardEdit')}
          />
        </Stack>
      );
    }
    case 'entries':
      return (
        <Stack gap="medium">
          {title}
          <Text variant="muted">
            {t('chatbotAdmin.console.script.entriesHint')}
          </Text>
        </Stack>
      );
    case 'button': {
      const { button } = node;
      const holder = nodeOf(node.owner);
      const readOnlyEntry =
        holder?.kind === 'entry' && !holder.entry.editable
          ? holder.entry
          : null;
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
                          script.entries.find(
                            (entry) => entry.key === button.entry
                          )?.question ?? button.entry,
                      })
                    : (capabilities.find((cap) => cap.name === button.name)
                        ?.title ?? button.name),
              },
              ...(setsUp && button.broken
                ? [
                    {
                      label: t('chatbotAdmin.console.script.problem'),
                      value: (
                        <Badge as="span" variant="destructive">
                          {t(
                            `chatbotAdmin.console.script.broken.${button.broken}`
                          )}
                        </Badge>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {!setsUp ? null : holder?.kind === 'card' ? (
            <Text variant="muted" level="small">
              {t('chatbotAdmin.console.script.cardEdit')}
            </Text>
          ) : readOnlyEntry ? (
            <Text variant="muted" level="small">
              {t(
                `chatbotAdmin.console.script.entryEdit.${readOnlyEntry.feeder}`
              )}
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
          <TextEditor
            textKey={button.title ?? `capability.${button.name}.title`}
          />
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
              ...(setsUp
                ? [
                    {
                      label: t('chatbotAdmin.console.script.key'),
                      value: entry.key,
                    },
                    {
                      label: t('chatbotAdmin.console.script.source'),
                      value: t(
                        `chatbotAdmin.console.script.sources.${entry.feeder}`
                      ),
                    },
                  ]
                : []),
              {
                label: t('chatbotAdmin.console.script.languages'),
                value: node.languages.map((l) => l.toUpperCase()).join(', '),
              },
            ]}
          />
          {node.repeated ? (
            <Stack direction="row">
              <Button
                variant="outline"
                onClick={() => onSelect(SCRIPT_NODE.entry(entry.key))}
              >
                {t('chatbotAdmin.console.script.openEntry')}
              </Button>
            </Stack>
          ) : null}
          <Separator />
          <StepHeading>{t('chatbotAdmin.console.script.buttons')}</StepHeading>
          {setsUp && entry.editable ? (
            <ScriptButtons
              key={node.id}
              owner={{ kind: 'entry', entry }}
              script={script}
            />
          ) : (
            <ButtonList
              buttons={entry.buttons}
              {...(entry.editable
                ? {}
                : {
                    hint: t(
                      `chatbotAdmin.console.script.entryEdit.${entry.feeder}`
                    ),
                  })}
            />
          )}
        </Stack>
      );
    }
  }
}
