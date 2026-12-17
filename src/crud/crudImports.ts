// packages/templates/src/crud/crudImports.ts

/**
 * @fileoverview Safe import hub for @donotdev/crud in templates
 * @description Single import of crud, by name: the bundler keeps only what is used (a
 * namespace import kept the whole crud barrel, field editors included, in every first load).
 * When crud is not installed, the framework resolves it to a stand-in exporting these names
 * as `undefined` (Vite: `config/utils/optionalStandIns.js`, kept in step by `optionalStandIns.test.ts`;
 * Next: `empty.cjs`). The decision is made once at module load.
 *
 * Components import from here instead of directly from '@donotdev/crud'.
 * Type-only imports (`import type`) can still go directly to '@donotdev/crud'.
 *
 * @see packages/ui/src/crud/crudImports.ts — same pattern
 * @version 0.1.0
 * @since 0.0.18
 * @author AMBROISE PARK Consulting
 */

import {
  useCrud,
  useCrudDoc,
  useCrudList,
  useCrudCardList,
  useCrudFilters,
  useCrudPageSize,
  useEntityForm,
  useEntityFavorites,
  useRelatedItems,
  EntityFilters,
  FormFieldRenderer,
  translateFieldLabel,
  translateLabel,
  formatValue,
  matchesFilter,
  getCrudService,
  useReport,
} from '@donotdev/crud';

export { isCrudModuleAvailable } from './crudAvailable';

// --- Hooks ---
export {
  useCrud,
  useCrudDoc,
  useCrudList,
  useCrudCardList,
  useCrudFilters,
  useCrudPageSize,
  useEntityForm,
  useEntityFavorites,
  useRelatedItems,
  useReport,
};

// --- Service ---
export { getCrudService };

// --- Components ---
export { EntityFilters, FormFieldRenderer };

// --- Utils ---
export { translateFieldLabel, translateLabel, formatValue, matchesFilter };
