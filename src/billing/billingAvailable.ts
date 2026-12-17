// packages/templates/src/billing/billingAvailable.ts

/**
 * @fileoverview @donotdev/billing availability
 * @description `isBillingModuleAvailable`: true when @donotdev/billing resolved with real exports. Its own module, one import: a hub that imports several names of an optional package and also declares a local keeps the whole import statement (every name) in the first load under Turbopack.
 *
 * @version 0.1.0
 * @since 0.4.3
 * @author AMBROISE PARK Consulting
 */

import { StripeCheckoutButton } from '@donotdev/billing';

/** true when @donotdev/billing resolved with real exports (the stand-in exports undefined). */
export const isBillingModuleAvailable = typeof StripeCheckoutButton === 'function';
