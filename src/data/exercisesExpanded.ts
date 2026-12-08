import { materializeCatalogEntries } from './catalog/catalogHelper';
import { CHEST_AND_BACK_ENTRIES } from './catalog/chestBackCatalog';
import { SHOULDERS_AND_ARMS_ENTRIES } from './catalog/shouldersArmsCatalog';
import { LEGS_AND_GLUTES_ENTRIES } from './catalog/legsGlutesCatalog';
import { CORE_FUNCTIONAL_CARDIO_ENTRIES } from './catalog/coreFunctionalCardioCatalog';

export const ALL_EXPANDED_RAW_ENTRIES = [
  ...CHEST_AND_BACK_ENTRIES,
  ...SHOULDERS_AND_ARMS_ENTRIES,
  ...LEGS_AND_GLUTES_ENTRIES,
  ...CORE_FUNCTIONAL_CARDIO_ENTRIES,
];

const materialized = materializeCatalogEntries(ALL_EXPANDED_RAW_ENTRIES);

export const EXPANDED_EXERCISE_DEFINITIONS = materialized.exercises;
export const EXPANDED_MEDIA_CATALOG = materialized.mediaMap;
