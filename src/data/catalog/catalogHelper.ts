import {
  ExerciseDefinition,
  ExerciseEquipmentCategoryTag,
  ExerciseMovementType,
  ExperienceLevel,
  MovementPattern,
  MuscleGroup,
} from '../../types/fitness';
import type { AnatomyZoneId, ExerciseMediaAsset, ExerciseMediaType } from '../exerciseMediaCatalog';

export interface CompactCatalogEntry {
  id: string;
  name: string;
  internationalName: string;
  alternativeNames?: string[];
  muscleGroup: MuscleGroup;
  subGroup: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipmentRequired: string[];
  equipmentTypeTag: ExerciseEquipmentCategoryTag;
  movementType: ExerciseMovementType;
  movementPattern: MovementPattern;
  difficulty: ExperienceLevel;
  isUnilateral?: boolean;
  executionTrajectory: string;
  startingPosition: string;
  steps: [string, string, string];
  breathingPattern: string;
  commonMistake: string;
  technicalTip: string;
  variants: string[];
  beginnerAlternatives: string[];
  equivalentExerciseIds: string[];
  defaultSets: number;
  defaultReps: number;
  baseWeightFactor: number;
  defaultRestSeconds: number;
  contraindicatedFor: string[];
  // Verified animated demonstration metadata
  resourceId: string;
  mediaType: Exclude<ExerciseMediaType, 'static_fallback'>;
  mediaUrl: string;
  sourceName: 'wger.de' | 'Wikimedia Commons';
  sourceTitle: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  primaryZones: AnatomyZoneId[];
  secondaryZones: AnatomyZoneId[];
  preferredView: 'front' | 'back' | 'both';
}

const DEFAULT_IMAGES: Record<MuscleGroup, string> = {
  Pecho: '/src/assets/images/anatomy_chest_triceps_3d_1796696058348.jpg',
  Hombros: '/src/assets/images/anatomy_chest_triceps_3d_1796696058348.jpg',
  Espalda: '/src/assets/images/anatomy_back_biceps_3d_1796696061548.jpg',
  Brazos: '/src/assets/images/anatomy_back_biceps_3d_1796696061548.jpg',
  Piernas: '/src/assets/images/anatomy_legs_glutes_3d_1796696062064.jpg',
  Glúteos: '/src/assets/images/anatomy_legs_glutes_3d_1796696062064.jpg',
  Abdominales: '/src/assets/images/anatomy_core_abs_3d_1796696063149.jpg',
  Funcional: '/src/assets/images/anatomy_legs_glutes_3d_1796696062064.jpg',
  Cardio: '/src/assets/images/anatomy_core_abs_3d_1796696063149.jpg',
  Movilidad: '/src/assets/images/anatomy_core_abs_3d_1796696063149.jpg',
};

export function materializeCatalogEntries(entries: CompactCatalogEntry[]): {
  exercises: ExerciseDefinition[];
  mediaMap: Record<string, ExerciseMediaAsset>;
} {
  const exercises: ExerciseDefinition[] = [];
  const mediaMap: Record<string, ExerciseMediaAsset> = {};

  for (const item of entries) {
    exercises.push({
      id: item.id,
      name: item.name,
      internationalName: item.internationalName,
      alternativeNames: item.alternativeNames ?? [item.internationalName],
      muscleGroup: item.muscleGroup,
      subGroup: item.subGroup,
      primaryMuscles: item.primaryMuscles,
      secondaryMuscles: item.secondaryMuscles,
      equipmentRequired: item.equipmentRequired,
      equipmentTypeTag: item.equipmentTypeTag,
      movementType: item.movementType,
      movementPattern: item.movementPattern,
      difficulty: item.difficulty,
      isUnilateral: Boolean(item.isUnilateral),
      executionTrajectory: item.executionTrajectory,
      imageUrl: DEFAULT_IMAGES[item.muscleGroup],
      animationKey: 'expanded_catalog',
      startingPosition: item.startingPosition,
      stepByStepExecution: item.steps,
      breathingPattern: item.breathingPattern,
      commonMistakes: [item.commonMistake],
      technicalTips: [item.technicalTip],
      variants: item.variants,
      beginnerAlternatives: item.beginnerAlternatives,
      equivalentExerciseIds: item.equivalentExerciseIds,
      defaultSets: item.defaultSets,
      defaultReps: item.defaultReps,
      baseWeightFactor: item.baseWeightFactor,
      defaultRestSeconds: item.defaultRestSeconds,
      contraindicatedFor: item.contraindicatedFor,
    });

    mediaMap[item.id] = {
      exerciseId: item.id,
      resourceId: item.resourceId,
      mediaType: item.mediaType,
      mediaUrl: item.mediaUrl,
      sourceName: item.sourceName,
      sourceExerciseTitle: item.sourceTitle,
      licenseName: item.licenseName,
      licenseUrl: item.licenseUrl,
      attributionText: item.attributionText,
      verifiedForMovement: true,
      streamingOnly: true,
      anatomy: {
        primaryZones: item.primaryZones,
        secondaryZones: item.secondaryZones,
        preferredView: item.preferredView,
      },
    };
  }

  return { exercises, mediaMap };
}
