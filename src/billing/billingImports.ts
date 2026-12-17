// packages/templates/src/billing/billingImports.ts

/**
 * @fileoverview Safe import hub for @donotdev/billing in templates
 * @description Single module-level NAMED import (never a namespace: it keeps the whole
 * package in every first load). When billing is not installed, the bundler resolves it to a
 * module whose names are `undefined` (`config/utils/optionalStandIns.js`). This is immutable:
 * the decision is made once at module load.
 *
 * Components import from here instead of directly from '@donotdev/billing'.
 * Type-only imports (`import type`) can still go directly to '@donotdev/billing'.
 *
 * @see packages/templates/src/authImports.ts — same pattern
 * @see packages/templates/src/crud/crudImports.ts — same pattern
 * @version 0.1.0
 * @since 0.0.18
 * @author AMBROISE PARK Consulting
 */

import {
  ProductCard,
  SecurityNotice,
  StripeCheckoutButton,
  SubscriptionManager,
} from '@donotdev/billing';

export { isBillingModuleAvailable } from './billingAvailable';

// --- Components ---
export {
  StripeCheckoutButton,
  ProductCard,
  SubscriptionManager,
  SecurityNotice,
};
