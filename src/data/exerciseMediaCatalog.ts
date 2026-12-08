import { ExerciseDefinition } from '../types/fitness';

export type AnatomyZoneId =
  | 'pectoral_clavicular'
  | 'pectoral_esternal'
  | 'serrato'
  | 'deltoide_anterior'
  | 'deltoide_lateral'
  | 'deltoide_posterior'
  | 'biceps'
  | 'braquial_antebrazo'
  | 'triceps'
  | 'dorsal_ancho'
  | 'trapecio_romboides'
  | 'erector_espinal'
  | 'recto_abdominal'
  | 'oblicuos'
  | 'cuadriceps'
  | 'isquiosurales'
  | 'gluteo_mayor'
  | 'gluteo_medio'
  | 'aductores'
  | 'flexores_cadera'
  | 'gemelos';

export type ExerciseMediaType = 'video_mp4' | 'video_webm' | 'gif' | 'static_fallback';

export interface ExerciseAnatomyMapping {
  primaryZones: AnatomyZoneId[];
  secondaryZones: AnatomyZoneId[];
  preferredView: 'front' | 'back' | 'both';
}

export interface ExerciseMediaAsset {
  exerciseId: string;
  resourceId: string;
  mediaType: ExerciseMediaType;
  mediaUrl: string | null;
  sourceName: 'wger.de' | 'Wikimedia Commons' | 'Local Anatomical Fallback';
  sourceExerciseTitle: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  verifiedForMovement: boolean;
  streamingOnly: boolean;
  anatomy: ExerciseAnatomyMapping;
}

/**
 * Curated, 1-to-1 verified animated demonstration catalog.
 * Every animated entry maps uniquely to its exact exercise variant and biomechanical movement.
 * Zero generic reuse across distinct exercises.
 * Exercises without a verified open-licensed animated video/GIF keep `verifiedForMovement: false`
 * and render their verified static anatomical image cleanly without fabricating animations.
 */
export const EXERCISE_MEDIA_CATALOG: Record<string, ExerciseMediaAsset> = {
  'press-banca-inclinado-mancuernas': {
    exerciseId: 'press-banca-inclinado-mancuernas',
    resourceId: 'wger-537-incline-db-press',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/537/e8987644-a057-43e4-a404-b9794dfe23ad.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Incline Bench Press - Dumbbell',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['pectoral_clavicular'],
      secondaryZones: ['deltoide_anterior', 'triceps', 'serrato'],
      preferredView: 'both',
    },
  },
  'press-banca-plano-barra': {
    exerciseId: 'press-banca-plano-barra',
    resourceId: 'wger-73-flat-barbell-bench',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/73/cfb72002-898f-443a-a124-a0bce8a2e6ad.MP4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Bench Press (Barbell)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['pectoral_esternal', 'pectoral_clavicular'],
      secondaryZones: ['triceps', 'deltoide_anterior'],
      preferredView: 'both',
    },
  },
  'flexiones-biomecanicas-pecho': {
    exerciseId: 'flexiones-biomecanicas-pecho',
    resourceId: 'commons-liegestuetz02-pushup',
    mediaType: 'gif',
    mediaUrl: 'https://upload.wikimedia.org/wikipedia/commons/b/b8/Liegestuetz02_ani_fcm.gif',
    sourceName: 'Wikimedia Commons',
    sourceExerciseTitle: 'Liegestuetz02 ani fcm (Push-ups)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Frank C. Müller / Wikimedia Commons (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['pectoral_esternal', 'serrato'],
      secondaryZones: ['triceps', 'deltoide_anterior', 'recto_abdominal'],
      preferredView: 'both',
    },
  },
  'jalon-al-pecho-polea': {
    exerciseId: 'jalon-al-pecho-polea',
    resourceId: 'wger-355-lat-pulldown',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/355/f4e760e3-bc34-4aa1-a1b4-650a07338377.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Lat Pull Down (Straight Back)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['dorsal_ancho'],
      secondaryZones: ['biceps', 'trapecio_romboides'],
      preferredView: 'both',
    },
  },
  'remo-con-barra-inclinado': {
    exerciseId: 'remo-con-barra-inclinado',
    resourceId: 'wger-83-bent-over-row',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/83/3719fa1a-33f3-44f8-a521-44f26731f7cf.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Bent Over Rowing (Barbell)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['dorsal_ancho', 'trapecio_romboides'],
      secondaryZones: ['deltoide_posterior', 'biceps', 'erector_espinal'],
      preferredView: 'both',
    },
  },
  'press-militar-mancuernas': {
    exerciseId: 'press-militar-mancuernas',
    resourceId: 'wger-567-db-shoulder-press',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/567/ba7c85db-40f6-4dde-87f2-c44bc4ff2616.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Shoulder Press, Dumbbells',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['deltoide_anterior', 'deltoide_lateral'],
      secondaryZones: ['triceps', 'trapecio_romboides', 'serrato'],
      preferredView: 'both',
    },
  },
  'elevaciones-laterales-mancuernas': {
    exerciseId: 'elevaciones-laterales-mancuernas',
    resourceId: 'wger-348-lateral-raises',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/348/db747ec0-6f38-4735-a0e4-5e5048a7536c.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Lateral Raises',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['deltoide_lateral'],
      secondaryZones: ['trapecio_romboides', 'deltoide_anterior'],
      preferredView: 'both',
    },
  },
  'curl-biceps-barra-mancuernas': {
    exerciseId: 'curl-biceps-barra-mancuernas',
    resourceId: 'wger-92-db-biceps-curl',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/92/4b2bd6aa-6104-48c1-a7db-4a333dc2aff0.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Biceps Curls With Dumbbell',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['biceps'],
      secondaryZones: ['braquial_antebrazo'],
      preferredView: 'front',
    },
  },
  'extension-triceps-polea-cuerda': {
    exerciseId: 'extension-triceps-polea-cuerda',
    resourceId: 'wger-1900-tricep-rope-pushdown',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/1900/f7a3e1ae-0cc7-4988-a82e-58e7a5a8e215.MP4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Tricep Rope Pushdowns',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['triceps'],
      secondaryZones: ['braquial_antebrazo'],
      preferredView: 'back',
    },
  },
  'sentadilla-trasera-barra': {
    exerciseId: 'sentadilla-trasera-barra',
    resourceId: 'wger-615-barbell-squat',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/615/341081aa-218d-4011-8e71-fe3ffde3a20e.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Squats (Barbell)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['cuadriceps', 'gluteo_mayor'],
      secondaryZones: ['isquiosurales', 'aductores', 'erector_espinal', 'recto_abdominal'],
      preferredView: 'both',
    },
  },
  'peso-muerto-rumano': {
    exerciseId: 'peso-muerto-rumano',
    resourceId: 'wger-507-romanian-deadlift',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/507/b683ff23-5eb7-4631-bd82-12ca7cd61165.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Romanian Deadlift',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['isquiosurales', 'gluteo_mayor'],
      secondaryZones: ['erector_espinal', 'dorsal_ancho', 'trapecio_romboides'],
      preferredView: 'back',
    },
  },
  'sentadilla-bulgara-mancuernas': {
    exerciseId: 'sentadilla-bulgara-mancuernas',
    resourceId: 'wger-1706-bulgarian-split-squat',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/1706/b49070e3-e460-4ad5-be17-fbcaa13ba6e9.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Bulgarian Squat with Dumbbells',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['cuadriceps', 'gluteo_mayor'],
      secondaryZones: ['gluteo_medio', 'isquiosurales'],
      preferredView: 'both',
    },
  },
  'hip-thrust-barra-banco': {
    exerciseId: 'hip-thrust-barra-banco',
    resourceId: 'wger-294-hip-thrust',
    mediaType: 'video_mp4',
    mediaUrl: 'https://wger.de/media/exercise-video/294/77b99a16-da82-4236-8f1c-54d51e8b9d57.mp4',
    sourceName: 'wger.de',
    sourceExerciseTitle: 'Hip Thrust (Barbell)',
    licenseName: 'CC-BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText: 'Goulart / wger.de (CC-BY-SA 4.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['gluteo_mayor', 'gluteo_medio'],
      secondaryZones: ['isquiosurales', 'aductores'],
      preferredView: 'back',
    },
  },
  'puente-gluteos-suelo': {
    exerciseId: 'puente-gluteos-suelo',
    resourceId: 'fallback-glute-bridge-static',
    mediaType: 'static_fallback',
    mediaUrl: null,
    sourceName: 'Local Anatomical Fallback',
    sourceExerciseTitle: 'Glute Bridge (Floor)',
    licenseName: 'App Asset',
    licenseUrl: '',
    attributionText: 'Imagen anatómica local (demostración animada pendiente de recurso verificado)',
    verifiedForMovement: false,
    streamingOnly: false,
    anatomy: {
      primaryZones: ['gluteo_mayor'],
      secondaryZones: ['isquiosurales', 'recto_abdominal'],
      preferredView: 'back',
    },
  },
  'elevacion-piernas-abdomen': {
    exerciseId: 'elevacion-piernas-abdomen',
    resourceId: 'commons-fitnessscape-leg-raises',
    mediaType: 'video_webm',
    mediaUrl:
      'https://upload.wikimedia.org/wikipedia/commons/b/bf/Leg_raises_-_exercise_demonstration_video.webm',
    sourceName: 'Wikimedia Commons',
    sourceExerciseTitle: 'Leg raises - exercise demonstration video',
    licenseName: 'CC-BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    attributionText: 'FitnessScape / Wikimedia Commons (CC-BY 3.0)',
    verifiedForMovement: true,
    streamingOnly: true,
    anatomy: {
      primaryZones: ['recto_abdominal', 'oblicuos'],
      secondaryZones: ['flexores_cadera'],
      preferredView: 'front',
    },
  },
  'plancha-isometrica-core': {
    exerciseId: 'plancha-isometrica-core',
    resourceId: 'fallback-plank-core-static',
    mediaType: 'static_fallback',
    mediaUrl: null,
    sourceName: 'Local Anatomical Fallback',
    sourceExerciseTitle: 'RKC Plank',
    licenseName: 'App Asset',
    licenseUrl: '',
    attributionText: 'Imagen anatómica local (demostración animada pendiente de recurso verificado)',
    verifiedForMovement: false,
    streamingOnly: false,
    anatomy: {
      primaryZones: ['recto_abdominal', 'oblicuos'],
      secondaryZones: ['gluteo_mayor', 'serrato'],
      preferredView: 'both',
    },
  },
};

import { EXPANDED_MEDIA_CATALOG } from './exercisesExpanded';

export const VERIFIED_MEDIA_CATALOG: Record<string, ExerciseMediaAsset> = {
  ...EXERCISE_MEDIA_CATALOG,
  ...EXPANDED_MEDIA_CATALOG,
};

export function getExerciseMediaAsset(exercise: ExerciseDefinition): ExerciseMediaAsset {
  return (
    VERIFIED_MEDIA_CATALOG[exercise.id] || {
      exerciseId: exercise.id,
      resourceId: `fallback-${exercise.id}`,
      mediaType: 'static_fallback',
      mediaUrl: null,
      sourceName: 'Local Anatomical Fallback',
      sourceExerciseTitle: exercise.name,
      licenseName: 'App Asset',
      licenseUrl: '',
      attributionText: 'Imagen anatómica local',
      verifiedForMovement: false,
      streamingOnly: false,
      anatomy: {
        primaryZones: ['recto_abdominal'],
        secondaryZones: [],
        preferredView: 'front',
      },
    }
  );
}
