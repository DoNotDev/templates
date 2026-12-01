'use client';
// packages/templates/src/chatbot/ChatbotUnavailable.tsx

/**
 * @fileoverview What a chatbot template shows without @donotdev/ai
 * @description The framework's disabled-feature notice (as the billing templates), translated.
 *
 * @version 0.1.0
 * @since 0.3.6
 * @author AMBROISE PARK Consulting
 */

import { useTranslation } from '@donotdev/core';
import { FeatureDisabled } from '@donotdev/ui';

/**
 * Disabled-feature notice of the chatbot admin templates (`@donotdev/ai` not installed).
 *
 * @returns The notice
 */
export function ChatbotUnavailable() {
  const { t } = useTranslation('ai');
  return (
    <FeatureDisabled
      featureName={t('chatbotAdmin.unavailable.feature')}
      description={t('chatbotAdmin.unavailable.description')}
    />
  );
}
