'use client';
// packages/templates/src/chatbot/ChatbotConsoleTemplate.tsx

/**
 * @fileoverview The bot console: one admin page, its sections on a side list
 * @description The bot's admin as one console (Intercom Fin, Zendesk; decision
 * `docs/decisions/2026-12-13-ai-admin-console.html` D1): the draft bar on top (what the draft
 * changes, « Publish »), then a side list of the sections and the open one beside it. The page
 * guards admins; the admin function and the `ai_*` entities' access check every read and write
 * (the console reads the bot's rows through their generated CRUD, the rest through the admin
 * function: `BotConsole.tsx`). Until the bot's settings and capabilities are read, one overlay
 * spinner, then the whole frame. Sections: Overview (KPIs and
 * their trend, unanswered questions, top actions), Inbox (conversations as the visitor saw them,
 * their reports and approvals), Script (welcome, scope buttons, guided entries), Texts (every
 * wording, default and override), Capabilities (on, off, approval), Test (the real widget as a
 * persona, on the draft or the published settings, beside each turn's debug; its own chunk),
 * History (published versions, what each changes, restore into the draft). The open section
 * is in the URL (`?section=`); on a phone the side list is a select above the section. The
 * console is one assembly of the standalone sections (`ChatbotOverviewSection`...): an app that
 * gives each its own page (`paths` linking them) uses those instead. Needs `@donotdev/ai`;
 * without it the disabled-feature notice.
 *
 * @version 0.2.0
 * @since 0.5.0
 * @author AMBROISE PARK Consulting
 */

import { Blocks, FlaskConical, History, Inbox, LayoutDashboard, Languages, Workflow } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

import {
  Grid,
  GridArea,
  NavigationMenu,
  Section,
  Select,
  Spinner,
  Stack,
  Text,
} from '@donotdev/components';
import type { ResponsiveTemplate } from '@donotdev/components';
import { useBreakpoint, useTranslation } from '@donotdev/core';
import { CrudLoadError, Link, useLocation, useNavigate, useSearchParams } from '@donotdev/ui';

import type { AIConsoleEntities } from './aiImports';
import { BotConsoleProvider, ConsoleNavProvider, consoleGo, useBotCapabilityList, useBotConsole } from './BotConsole';
import { ChatbotCapabilitiesSection } from './ChatbotCapabilitiesSection';
import { ChatbotHistorySection } from './ChatbotHistorySection';
import { ChatbotInboxSection } from './ChatbotInboxSection';
import { ChatbotOverviewSection } from './ChatbotOverviewSection';
import { ChatbotScriptSection } from './ChatbotScriptSection';
import { ChatbotTestSection } from './ChatbotTestSection';
import { ChatbotTextsSection } from './ChatbotTextsSection';
import { CHATBOT_CONSOLE_SECTIONS, openSection, shownSections } from './consoleModel';
import type { ChatbotConsoleSection } from './consoleModel';
import { DraftBar } from './DraftBar';

/** URL query naming the open section. */
const SECTION_QUERY = 'section';

/** Side list and section (phone: stacked; then the list in a fixed column). */
const CONSOLE_COLS: ResponsiveTemplate = [
  'minmax(0, 1fr)',
  '12rem minmax(0, 1fr)',
  '13rem minmax(0, 1fr)',
  '14rem minmax(0, 1fr)',
];
const CONSOLE_AREAS: ResponsiveTemplate = ['"nav" "main"', '"nav main"', '"nav main"', '"nav main"'];

/** Each section's icon on the side list. */
const SECTION_ICONS: Readonly<Record<ChatbotConsoleSection, LucideIcon>> = {
  overview: LayoutDashboard,
  inbox: Inbox,
  script: Workflow,
  texts: Languages,
  capabilities: Blocks,
  test: FlaskConical,
  history: History,
};

/** Each section's component. */
const SECTION_VIEWS: Readonly<Record<ChatbotConsoleSection, ComponentType>> = {
  overview: ChatbotOverviewSection,
  inbox: ChatbotInboxSection,
  script: ChatbotScriptSection,
  texts: ChatbotTextsSection,
  capabilities: ChatbotCapabilitiesSection,
  test: ChatbotTestSection,
  history: ChatbotHistorySection,
};

/** Props of {@link ChatbotConsoleTemplate}. */
export interface ChatbotConsoleTemplateProps {
  /** The bot (`AIDefinition.bot`): the console reads and edits its `ai_*` rows. */
  bot: string;
  /** The sections, in their order on the side list. Default: {@link CHATBOT_CONSOLE_SECTIONS}. */
  sections?: readonly ChatbotConsoleSection[];
  /** The deployed `ai` function. Default: `AI_ROUTE.FUNCTION`. */
  functionName?: string;
  /**
   * The `ai_*` entities. Default: the framework's own (one bot, the app's admins). An app with one
   * bot per tenant gives its `tenantAIEntities`: the console then calls that tenant's functions
   * (`ai/<bot>`, `ai-admin/<bot>`) and the tenant's members may use it on their own bot.
   */
  entities?: AIConsoleEntities;
}

/**
 * The bot's admin console, for an admin page (the page guards admins; the server checks every
 * call anyway). The app's navigation names the page: the console has no title of its own.
 *
 * @example
 * ```tsx
 * // src/pages/AssistantPage.tsx
 * import type { PageMeta } from '@donotdev/core';
 * import { ChatbotConsoleTemplate } from '@donotdev/templates';
 * import { PageContainer } from '@donotdev/ui';
 *
 * export const meta: PageMeta = { auth: { required: true, role: 'admin' } };
 *
 * export default function AssistantPage() {
 *   return (
 *     <PageContainer variant="full">
 *       <ChatbotConsoleTemplate bot="shop" />
 *     </PageContainer>
 *   );
 * }
 * ```
 *
 * @example
 * ```tsx
 * // one bot per tenant: the open tenant's (its members, or the app's admins)
 * <ChatbotConsoleTemplate bot={tenantId} entities={tenantEntities} />
 * ```
 *
 * @param props - Bot, sections, function name, entities
 * @returns The page's Section
 */
export function ChatbotConsoleTemplate({
  bot,
  sections = CHATBOT_CONSOLE_SECTIONS,
  functionName,
  entities,
}: ChatbotConsoleTemplateProps) {
  return (
    <BotConsoleProvider bot={bot} functionName={functionName} entities={entities}>
      <Console sections={sections} />
    </BotConsoleProvider>
  );
}

function Console({ sections }: { sections: readonly ChatbotConsoleSection[] }) {
  const { t } = useTranslation('ai');
  const query = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const phone = useBreakpoint('isMobile');
  const { loading } = useBotConsole();
  const capabilities = useBotCapabilityList();

  // the page's first data: the settings (the draft bar) and the capabilities (the sections shown)
  if (loading || capabilities.isLoading) return <Spinner overlay />;
  if (capabilities.error) {
    return (
      <CrudLoadError
        error={capabilities.error}
        entity={t('chatbotAdmin.console.sections.capabilities')}
        onRetry={() => capabilities.refetch()}
      />
    );
  }
  const shown = shownSections(sections, capabilities.data?.canTest === true);
  const open = openSection(query.get(SECTION_QUERY), shown);
  if (open === null) {
    return (
      <Section textAlign="start">
        <Text variant="muted">{t('chatbotAdmin.console.empty')}</Text>
      </Section>
    );
  }

  // a section's own parameters (inbox tab, texts filters) do not follow to another section
  const href = (section: ChatbotConsoleSection, params: Readonly<Record<string, string>> = {}) =>
    `${pathname}?${new URLSearchParams({ [SECTION_QUERY]: section, ...params }).toString()}`;
  const go = consoleGo(href, navigate);
  const View = SECTION_VIEWS[open];

  return (
    <ConsoleNavProvider value={go}>
      <Section textAlign="start">
        <Stack gap="large">
          <DraftBar />
          <Grid cols={CONSOLE_COLS} areas={CONSOLE_AREAS} gap="large" align="start">
            <GridArea name="nav" overflow="visible">
              {phone ? (
                <Select
                  label={t('chatbotAdmin.console.nav')}
                  value={open}
                  onValueChange={(value) => {
                    const section = shown.find((candidate) => candidate === value);
                    if (section) go(section);
                  }}
                  options={shown.map((section) => ({
                    value: section,
                    label: t(`chatbotAdmin.console.sections.${section}`),
                  }))}
                />
              ) : (
                <NavigationMenu
                  vertical
                  display="full"
                  aria-label={t('chatbotAdmin.console.nav')}
                  LinkComponent={Link}
                  items={shown.map((section) => {
                    const Icon = SECTION_ICONS[section];
                    return {
                      label: t(`chatbotAdmin.console.sections.${section}`),
                      path: href(section),
                      icon: <Icon size={16} aria-hidden />,
                      active: section === open,
                    };
                  })}
                />
              )}
            </GridArea>
            <GridArea name="main" overflow="visible">
              {/* keyed: a section opens fresh (its own reads, its own state) */}
              <View key={open} />
            </GridArea>
          </Grid>
        </Stack>
      </Section>
    </ConsoleNavProvider>
  );
}
