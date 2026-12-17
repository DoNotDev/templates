// packages/templates/src/authImports.ts

/**
 * @fileoverview Safe import hub for @donotdev/auth in templates
 * @description Single module-level NAMED import (never a namespace: it keeps the whole
 * package in every first load). When auth is not installed, the bundler resolves it to a
 * module whose names are `undefined` (`config/utils/optionalStandIns.js`). This is immutable:
 * the decision is made once at module load.
 *
 * Components import from here instead of directly from '@donotdev/auth'.
 *
 * @see packages/ui/src/utils/useAuthSafe.ts — same pattern
 * @version 0.1.0
 * @since 0.0.18
 * @author AMBROISE PARK Consulting
 */

import {
  ConfirmDeleteDialog,
  MultipleAuthProviders,
  ReauthDialog,
  useAuth,
  useDeleteAccount,
} from '@donotdev/auth';

export { isAuthModuleAvailable } from './authAvailable';

// --- Hooks ---
export { useAuth, useDeleteAccount };

// --- Components ---
export { MultipleAuthProviders, ConfirmDeleteDialog, ReauthDialog };
