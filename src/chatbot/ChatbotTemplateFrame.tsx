'use client';
// packages/templates/src/chatbot/ChatbotTemplateFrame.tsx

/**
 * @fileoverview Frame of the chatbot admin templates
 * @description Title, optional description and the admin component, in one section.
 *
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import type { ReactNode } from 'react';

import { Section, Stack, Text } from '@donotdev/components';

/** Props of {@link ChatbotTemplateFrame}. */
export interface ChatbotTemplateFrameProps {
  title: string;
  description?: string;
  children: ReactNode;
}

/**
 * One section: title, optional description, content.
 *
 * @param props - Title, description, content
 * @returns The section
 */
export function ChatbotTemplateFrame({
  title,
  description,
  children,
}: ChatbotTemplateFrameProps) {
  return (
    <Section title={title}>
      <Stack gap="tight">
        {description ? <Text variant="muted">{description}</Text> : null}
        {children}
      </Stack>
    </Section>
  );
}
