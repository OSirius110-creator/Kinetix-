import { EXERCISE_LIBRARY } from '../data/exercises';
import { VERIFIED_MEDIA_CATALOG } from '../data/exerciseMediaCatalog';
import {
  ExerciseDefinition,
  ExerciseEquipmentCategoryTag,
  ExerciseMovementType,
  ExperienceLevel,
  MovementPattern,
  MuscleGroup,
  UserAssessment,
} from '../types/fitness';

export interface CatalogFilterOptions {
  muscleGroup?: MuscleGroup | 'Todos';
  muscleGroups?: MuscleGroup[];
  subGroup?: string;
  query?: string;
  equipmentTypeTags?: ExerciseEquipmentCategoryTag[];
  movementType?: ExerciseMovementType;
  movementPattern?: MovementPattern;
  difficulty?: ExperienceLevel;
  isUnilateral?: boolean;
  requiresVerifiedMedia?: boolean;
  contraindicatedKeywords?: string[];
  excludedIds?: string[];
  assessment?: Pick<UserAssessment, 'equipmentCategory' | 'availableEquipment' | 'excludedExercisesText'>;
}

export function normalizeSearchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function matchesCatalogSearch(ex: ExerciseDefinition, rawQuery: string): boolean {
  const q = normalizeSearchText(rawQuery);
  if (!q) return true;

  const haystack = [
    ex.name,
    ex.internationalName || '',
    ...(ex.alternativeNames || []),
    ex.muscleGroup,
    ex.subGroup || '',
    ...ex.primaryMuscles,
    ...ex.secondaryMuscles,
    ...ex.equipmentRequired,
  ]
    .map(normalizeSearchText)
    .join(' ');

  return q.split(/\s+/).every((token) => haystack.includes(token));
}

export function inferEquipmentTypeTag(ex: ExerciseDefinition): ExerciseEquipmentCategoryTag {
  if (ex.equipmentTypeTag) return ex.equipmentTypeTag;
  const idLower = ex.id.toLowerCase();
  const nameLower = ex.name.toLowerCase();
  const eqLower = ex.equipmentRequired.join(' ').toLowerCase();

  if (ex.muscleGroup === 'Cardio' || ex.muscleGroup === 'Movilidad') {
    return 'cardio_funcional';
  }
  if (eqLower.includes('kettlebell') || nameLower.includes('kettlebell')) {
    return 'kettlebell';
  }
  if (idLower.includes('polea') || nameLower.includes('polea') || eqLower.includes('polea')) {
    return 'polea';
  }
  if (idLower.includes('multipower') || nameLower.includes('multipower') || nameLower.includes('smith')) {
    return 'multipower';
  }
  if (
    nameLower.includes('máquina') ||
    nameLower.includes('maquina') ||
    nameLower.includes('prensa') ||
    eqLower.includes('máquinas')
  ) {
    return 'maquina';
  }
  if (ex.baseWeightFactor === 0 || idLower.includes('flexiones') || idLower.includes('plancha')) {
    return 'peso_corporal';
  }
  return 'peso_libre';
}

export function isExerciseCompatibleWithEquipment(
  ex: ExerciseDefinition,
  assessment: Pick<UserAssessment, 'equipmentCategory' | 'availableEquipment'>
): boolean {
  const tag = inferEquipmentTypeTag(ex);
  const eqListLower = ex.equipmentRequired.map((s) => normalizeSearchText(s));
  const availLower = (assessment.availableEquipment || []).map((s) => normalizeSearchText(s));

  if (assessment.equipmentCategory === 'Peso corporal') {
    return (
      tag === 'peso_corporal' ||
      eqListLower.includes('peso corporal') ||
      (tag === 'cardio_funcional' && eqListLower.includes('peso corporal'))
    );
  }

  if (assessment.equipmentCategory === 'Entrenamiento en casa') {
    if (tag === 'maquina' || tag === 'polea' || tag === 'multipower') {
      return availLower.some((a) => a.includes('maquina') || a.includes('polea') || a.includes('gimnasio'));
    }
    return (
      tag === 'peso_corporal' ||
      eqListLower.includes('entrenamiento en casa') ||
      eqListLower.includes('peso corporal') ||
      eqListLower.some((req) => availLower.some((av) => av.includes(req) || req.includes(av)))
    );
  }

  if (assessment.equipmentCategory === 'Gimnasio básico') {
    // Basic gyms typically include dumbbells, barbells, benches, pull-up/dip stations, plus machines/cables if listed
    if (tag === 'multipower' || tag === 'maquina') {
      const hasMachines =
        availLower.length === 0 ||
        availLower.some(
          (a) => a.includes('maquina') || a.includes('polea') || a.includes('gimnasio')
        );
      return hasMachines || eqListLower.includes('gimnasio basico');
    }
    return true;
  }

  // Gimnasio completo supports all gym equipment
  return true;
}

export function filterCatalogExercises(
  options: CatalogFilterOptions,
  source: ExerciseDefinition[] = EXERCISE_LIBRARY
): ExerciseDefinition[] {
  const contraindicated = (options.contraindicatedKeywords || []).map(normalizeSearchText);
  const excludedSet = new Set(options.excludedIds || []);
  const excludedText = normalizeSearchText(options.assessment?.excludedExercisesText || '');

  return source.filter((ex) => {
    if (excludedSet.has(ex.id)) return false;

    if (options.muscleGroup && options.muscleGroup !== 'Todos') {
      if (ex.muscleGroup !== options.muscleGroup) return false;
    }

    if (options.muscleGroups && options.muscleGroups.length > 0) {
      if (!options.muscleGroups.includes(ex.muscleGroup)) return false;
    }

    if (options.subGroup) {
      if (normalizeSearchText(ex.subGroup || '') !== normalizeSearchText(options.subGroup)) {
        return false;
      }
    }

    if (options.equipmentTypeTags && options.equipmentTypeTags.length > 0) {
      const tag = inferEquipmentTypeTag(ex);
      if (!options.equipmentTypeTags.includes(tag)) return false;
    }

    if (options.movementType && ex.movementType !== options.movementType) {
      return false;
    }

    if (options.movementPattern && ex.movementPattern !== options.movementPattern) {
      return false;
    }

    if (options.difficulty && ex.difficulty && ex.difficulty !== options.difficulty) {
      return false;
    }

    if (typeof options.isUnilateral === 'boolean' && Boolean(ex.isUnilateral) !== options.isUnilateral) {
      return false;
    }

    if (options.requiresVerifiedMedia) {
      const media = VERIFIED_MEDIA_CATALOG[ex.id];
      if (!media || !media.verifiedForMovement || !media.mediaUrl) return false;
    }

    if (
      excludedText &&
      excludedText.length > 2 &&
      normalizeSearchText(ex.name).includes(excludedText)
    ) {
      return false;
    }

    if (contraindicated.length > 0) {
      const hitsContra = ex.contraindicatedFor.some((c) =>
        contraindicated.includes(normalizeSearchText(c))
      );
      if (hitsContra) return false;
    }

    if (options.assessment) {
      if (!isExerciseCompatibleWithEquipment(ex, options.assessment)) {
        return false;
      }
    }

    if (options.query && !matchesCatalogSearch(ex, options.query)) {
      return false;
    }

    return true;
  });
}
