// packages/templates/src/authAvailable.ts

/**
 * @fileoverview @donotdev/auth availability
 * @description `isAuthModuleAvailable`: true when @donotdev/auth resolved with real exports. Its own module, one import: a hub that imports several names of an optional package and also declares a local keeps the whole import statement (every name) in the first load under Turbopack.
 *
 * @version 0.1.0
 * @since 0.4.3
 * @author AMBROISE PARK Consulting
 */

import { useAuth } from '@donotdev/auth';

/** true when @donotdev/auth resolved with real exports (the stand-in exports undefined). */
export const isAuthModuleAvailable = typeof useAuth === 'function';
