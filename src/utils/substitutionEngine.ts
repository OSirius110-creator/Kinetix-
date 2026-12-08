import { EXERCISE_LIBRARY } from '../data/exercises';
import { VERIFIED_MEDIA_CATALOG } from '../data/exerciseMediaCatalog';
import {
  ExerciseDefinition,
  ExercisePreferenceState,
  PlannedExerciseItem,
  SubstitutionHistoryEntry,
  SubstitutionReason,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import {
  inferEquipmentTypeTag,
  isExerciseCompatibleWithEquipment,
  normalizeSearchText,
} from './exerciseCatalogFilter';
import {
  buildExerciseMemoryMap,
  calculateOrientativeWeight,
  evaluateSafetyFlags,
  formatExerciseWeightText,
  getExerciseEquipmentSpec,
} from './trainingEngine';

export interface SubstitutionReasonOption {
  id: SubstitutionReason;
  label: string;
  shortHint: string;
}

export const SUBSTITUTION_REASON_OPTIONS: SubstitutionReasonOption[] = [
  {
    id: 'no_me_gusta',
    label: 'No me gusta el ejercicio',
    shortHint: 'Equivalente directo para los mismos músculos con otro estímulo',
  },
  {
    id: 'sin_maquina',
    label: 'No tengo esa máquina',
    shortHint: 'Alternativa con peso libre, polea, mancuernas o peso corporal',
  },
  {
    id: 'muy_dificil',
    label: 'Es demasiado difícil',
    shortHint: 'Variante más accesible y guiada con ajuste de carga/volumen',
  },
  {
    id: 'incomodo_o_dolor',
    label: 'Me resulta incómodo o me genera dolor',
    shortHint: 'Opción articular más amigable evitando el patrón de sobrecarga',
  },
  {
    id: 'otra_variante',
    label: 'Prefiero otra variante',
    shortHint: 'Mismo patrón de movimiento con distinto agarre o ángulo',
  },
  {
    id: 'mas_variedad',
    label: 'Quiero más variedad en mi rutina',
    shortHint: 'Estímulo fresco compatible con el enfoque de la sesión',
  },
];

export interface SubstituteCandidate {
  exercise: ExerciseDefinition;
  score: number;
  rationale: string;
  equipmentBadge: string;
  recommendedWeightKg: number;
  formattedWeightText: string;
  adjustedSets: number;
  adjustedReps: number;
  adjustedRestSeconds: number;
  hasVerifiedMedia: boolean;
}

export function createDefaultExercisePreferenceState(): ExercisePreferenceState {
  return {
    acceptedExerciseIds: [],
    rejectedExerciseIds: [],
    avoidedExerciseIds: [],
    temporaryDiscomfortIds: [],
    preferredEquipmentTags: [],
    planSlotDecisions: {},
    substitutionHistory: [],
  };
}

export function getSlotDecisionKey(dayId: string, slotIndex: number): string {
  return `${dayId}::${slotIndex}`;
}

export function recordAcceptedExercise(
  preferences: ExercisePreferenceState,
  dayId: string,
  slotIndex: number,
  exerciseId: string
): ExercisePreferenceState {
  const key = getSlotDecisionKey(dayId, slotIndex);
  const nextAccepted = preferences.acceptedExerciseIds.includes(exerciseId)
    ? preferences.acceptedExerciseIds
    : [...preferences.acceptedExerciseIds, exerciseId];

  // If the user explicitly accepts it now, remove any stale temporary/avoided block on it
  const nextRejected = preferences.rejectedExerciseIds.filter((id) => id !== exerciseId);
  const nextAvoided = preferences.avoidedExerciseIds.filter((id) => id !== exerciseId);
  const nextDiscomfort = preferences.temporaryDiscomfortIds.filter((id) => id !== exerciseId);

  return {
    ...preferences,
    acceptedExerciseIds: nextAccepted,
    rejectedExerciseIds: nextRejected,
    avoidedExerciseIds: nextAvoided,
    temporaryDiscomfortIds: nextDiscomfort,
    planSlotDecisions: {
      ...preferences.planSlotDecisions,
      [key]: 'aceptado',
    },
  };
}

function getMuscleOverlapCount(a: string[], b: string[]): number {
  const setB = new Set(b.map(normalizeSearchText));
  let matches = 0;
  for (const item of a) {
    const norm = normalizeSearchText(item);
    for (const candidate of setB) {
      if (candidate.includes(norm) || norm.includes(candidate)) {
        matches += 1;
        break;
      }
    }
  }
  return matches;
}

export function recommendSubstituteExercises(params: {
  currentExercise: ExerciseDefinition;
  assessment: UserAssessment;
  preferences?: ExercisePreferenceState;
  reason: SubstitutionReason;
  sessions?: WorkoutSessionLog[];
  slotPrescribedItem?: PlannedExerciseItem;
  excludeIds?: string[];
  limit?: number;
}): SubstituteCandidate[] {
  const {
    currentExercise,
    assessment,
    preferences = createDefaultExercisePreferenceState(),
    reason,
    sessions = [],
    slotPrescribedItem,
    excludeIds = [],
    limit = 6,
  } = params;

  const safety = evaluateSafetyFlags(assessment);
  const memoryMap = buildExerciseMemoryMap(sessions, assessment, 1.0);
  const currentTag = inferEquipmentTypeTag(currentExercise);
  const excludedSet = new Set([currentExercise.id, ...excludeIds]);
  const rejectedSet = new Set(preferences.rejectedExerciseIds);
  const avoidedSet = new Set(preferences.avoidedExerciseIds);
  const discomfortSet = new Set(preferences.temporaryDiscomfortIds);
  const acceptedSet = new Set(preferences.acceptedExerciseIds);

  const scored: SubstituteCandidate[] = [];

  for (const candidate of EXERCISE_LIBRARY) {
    if (excludedSet.has(candidate.id)) continue;

    const candidateMedia = VERIFIED_MEDIA_CATALOG[candidate.id];
    const hasVerifiedMedia = Boolean(candidateMedia?.verifiedForMovement && candidateMedia?.mediaUrl);

    // Enforce verified animation strictly for newly recommended substitutions unless fallback needed
    if (!hasVerifiedMedia) continue;

    // Contraindications check
    if (
      candidate.contraindicatedFor.some((c) =>
        safety.contraindicatedKeywords.includes(c.toLowerCase())
      )
    ) {
      continue;
    }

    // Check equipment compatibility with user's profile
    if (!isExerciseCompatibleWithEquipment(candidate, assessment)) {
      continue;
    }

    const candidateTag = inferEquipmentTypeTag(candidate);

    // Reason-specific hard constraints
    if (reason === 'sin_maquina') {
      if (candidateTag === currentTag && (currentTag === 'maquina' || currentTag === 'multipower')) {
        continue;
      }
      if (
        (currentTag === 'maquina' || currentTag === 'polea' || currentTag === 'multipower') &&
        (candidateTag === 'maquina' || candidateTag === 'multipower')
      ) {
        continue;
      }
    }

    if (reason === 'incomodo_o_dolor') {
      // Avoid compounds known for axial/shoulder/joint shear when switching away from discomfort
      const isHeavyFreeBarbell =
        candidateTag === 'peso_libre' &&
        candidate.equipmentRequired.some((eq) => normalizeSearchText(eq).includes('barra'));
      const sharesSameStressfulPattern =
        isHeavyFreeBarbell &&
        currentTag === 'peso_libre' &&
        candidate.movementPattern === currentExercise.movementPattern;
      if (sharesSameStressfulPattern && !candidate.isUnilateral) {
        continue;
      }
    }

    // Must share at least primary muscle group OR movement pattern OR explicit equivalence
    const isExplicitEquivalent = Boolean(
      currentExercise.equivalentExerciseIds?.includes(candidate.id)
    );
    const sameMuscleGroup = candidate.muscleGroup === currentExercise.muscleGroup;
    const samePattern =
      Boolean(currentExercise.movementPattern) &&
      candidate.movementPattern === currentExercise.movementPattern;
    const primaryOverlap = getMuscleOverlapCount(
      currentExercise.primaryMuscles,
      candidate.primaryMuscles
    );
    const crossSecondaryOverlap =
      getMuscleOverlapCount(currentExercise.primaryMuscles, candidate.secondaryMuscles) +
      getMuscleOverlapCount(currentExercise.secondaryMuscles, candidate.primaryMuscles);

    if (!isExplicitEquivalent && !sameMuscleGroup && !samePattern && primaryOverlap === 0) {
      continue;
    }

    let score = 0;
    const rationaleParts: string[] = [];

    if (isExplicitEquivalent) {
      score += 55;
      rationaleParts.push('Equivalencia biomecánica directa');
    }
    if (samePattern) {
      score += 40;
      if (!isExplicitEquivalent) rationaleParts.push('Mismo patrón de movimiento');
    }
    if (sameMuscleGroup) {
      score += 24;
    }
    if (primaryOverlap > 0) {
      score += primaryOverlap * 16;
      rationaleParts.push(
        `Trabaja ${candidate.primaryMuscles[0].toLowerCase()}`
      );
    } else if (crossSecondaryOverlap > 0) {
      score += crossSecondaryOverlap * 6;
    }

    // Reason-specific scoring & tailored rationale
    if (reason === 'sin_maquina') {
      if (candidateTag === 'peso_libre' || candidateTag === 'kettlebell' || candidateTag === 'peso_corporal') {
        score += 25;
        rationaleParts.push('Ejecutable sin esa máquina');
      } else if (candidateTag === 'polea') {
        score += 12;
      }
    } else if (reason === 'muy_dificil') {
      if (candidate.difficulty === 'principiante') {
        score += 32;
        rationaleParts.push('Menor exigencia técnica y progresión gradual');
      } else if (candidateTag === 'maquina' || candidateTag === 'polea') {
        score += 22;
        rationaleParts.push('Trayectoria estable guiada');
      } else if (candidate.difficulty === 'avanzado') {
        score -= 35;
      }
    } else if (reason === 'incomodo_o_dolor') {
      if (candidateTag === 'polea' || candidateTag === 'maquina' || candidate.isUnilateral) {
        score += 26;
        rationaleParts.push('Menor estrés articular y control estable');
      }
      if (candidate.contraindicatedFor.length === 0) {
        score += 14;
      }
    } else if (reason === 'otra_variante' || reason === 'mas_variedad') {
      if (candidateTag !== currentTag) {
        score += 18;
        rationaleParts.push('Nuevo estímulo y trayectoria');
      }
      if (candidate.subGroup && candidate.subGroup !== currentExercise.subGroup) {
        score += 8;
      }
    }

    // Preference memory adjustments
    if (acceptedSet.has(candidate.id)) score += 16;
    if (discomfortSet.has(candidate.id)) score -= 90;
    if (rejectedSet.has(candidate.id)) score -= 70;
    if (avoidedSet.has(candidate.id)) score -= 45;

    const spec = getExerciseEquipmentSpec(candidate);
    const mem = memoryMap.get(candidate.id);
    const recommendedWeightKg = mem?.isVerifiedLoad
      ? mem.nextRecommendedWeightKg
      : calculateOrientativeWeight(candidate, assessment);

    const baseSets = slotPrescribedItem?.targetSets ?? candidate.defaultSets;
    const baseReps = slotPrescribedItem?.targetReps ?? candidate.defaultReps;
    const baseRest = slotPrescribedItem?.restSeconds ?? candidate.defaultRestSeconds;

    let adjustedSets = baseSets;
    let adjustedReps = candidate.defaultReps || baseReps;
    let adjustedRestSeconds = Math.max(45, candidate.defaultRestSeconds || baseRest);

    if (reason === 'muy_dificil') {
      adjustedSets = Math.max(2, baseSets - 1);
      adjustedReps = Math.min(12, Math.max(8, candidate.defaultReps));
      adjustedRestSeconds = Math.max(baseRest, 90);
    } else if (reason === 'incomodo_o_dolor') {
      adjustedReps = Math.max(10, candidate.defaultReps);
      adjustedRestSeconds = Math.max(baseRest, 75);
    }

    scored.push({
      exercise: candidate,
      score,
      rationale:
        rationaleParts.slice(0, 2).join(' · ') ||
        `Alternativa compatible para ${candidate.muscleGroup}`,
      equipmentBadge: spec.shortUnitBadge,
      recommendedWeightKg,
      formattedWeightText: formatExerciseWeightText(recommendedWeightKg, spec),
      adjustedSets,
      adjustedReps,
      adjustedRestSeconds,
      hasVerifiedMedia,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function applyTargetedSlotSubstitution(params: {
  plan: WeeklyTrainingPlan;
  dayId: string;
  slotIndex: number;
  replacementExercise: ExerciseDefinition;
  reason: SubstitutionReason;
  assessment: UserAssessment;
  preferences: ExercisePreferenceState;
  sessions?: WorkoutSessionLog[];
  customNote?: string;
  aiExplanation?: string;
}): {
  updatedPlan: WeeklyTrainingPlan;
  updatedPreferences: ExercisePreferenceState;
  substitutedItem: PlannedExerciseItem;
} {
  const {
    plan,
    dayId,
    slotIndex,
    replacementExercise,
    reason,
    assessment,
    preferences,
    sessions = [],
    customNote,
    aiExplanation,
  } = params;

  const targetDay = plan.days.find((d) => d.id === dayId);
  const existingSlot = targetDay?.exercises[slotIndex];
  const oldExerciseId = existingSlot?.exerciseId || '';
  const oldDef = EXERCISE_LIBRARY.find((e) => e.id === oldExerciseId);

  const memoryMap = buildExerciseMemoryMap(sessions, assessment, 1.0);
  const spec = getExerciseEquipmentSpec(replacementExercise);
  const mem = memoryMap.get(replacementExercise.id);
  const recommendedWeightKg = mem?.isVerifiedLoad
    ? mem.nextRecommendedWeightKg
    : calculateOrientativeWeight(replacementExercise, assessment);
  const formattedWeightText = formatExerciseWeightText(recommendedWeightKg, spec);

  const baseSets = existingSlot?.targetSets ?? replacementExercise.defaultSets;
  const baseReps = existingSlot?.targetReps ?? replacementExercise.defaultReps;
  const baseRest = existingSlot?.restSeconds ?? replacementExercise.defaultRestSeconds;

  const targetSets =
    reason === 'muy_dificil' ? Math.max(2, baseSets - 1) : baseSets;
  const targetReps =
    reason === 'muy_dificil'
      ? Math.min(12, Math.max(8, replacementExercise.defaultReps || baseReps))
      : reason === 'incomodo_o_dolor'
        ? Math.max(10, replacementExercise.defaultReps || baseReps)
        : replacementExercise.muscleGroup === 'Cardio' || replacementExercise.muscleGroup === 'Movilidad'
          ? replacementExercise.defaultReps
          : baseReps;
  const restSeconds =
    reason === 'muy_dificil'
      ? Math.max(baseRest, 90)
      : Math.max(45, replacementExercise.defaultRestSeconds || baseRest);

  const targetRir =
    reason === 'incomodo_o_dolor' || reason === 'muy_dificil'
      ? 3
      : existingSlot?.targetRir ?? 2;
  const targetRpe =
    reason === 'incomodo_o_dolor' || reason === 'muy_dificil'
      ? 7.5
      : existingSlot?.targetRpe ?? 8.0;

  const whenToProgressRule =
    spec.weightUnitType === 'peso_corporal_lastrado'
      ? spec.equipmentIncrementKg > 0
        ? `Aumenta +2 repeticiones o añade +${spec.equipmentIncrementKg} kg de lastre cuando completes ${targetSets} series × ${targetReps} reps con control técnico.`
        : `Mantén ejecución fluida durante las ${targetSets} series × ${targetReps} reps.`
      : `Incrementa +${spec.equipmentIncrementKg} kg (${spec.weightUnitLabel}) cuando completes ${targetSets} series × ${targetReps} reps con RIR ${targetRir}.`;

  const reasonLabel =
    SUBSTITUTION_REASON_OPTIONS.find((r) => r.id === reason)?.label || 'Sustitución personalizada';

  const substitutedItem: PlannedExerciseItem = {
    exerciseId: replacementExercise.id,
    targetSets,
    targetReps,
    recommendedWeightKg,
    restSeconds,
    weightUnitType: spec.weightUnitType,
    weightUnitLabel: spec.weightUnitLabel,
    formattedWeightText,
    calibrationStatus: mem?.isVerifiedLoad ? 'carga_verificada' : 'estimacion_inicial',
    targetIntensityText:
      existingSlot?.targetIntensityText || `RIR ${targetRir} · RPE ${targetRpe}`,
    targetRir,
    targetRpe,
    equipmentIncrementKg: spec.equipmentIncrementKg,
    prescriptionRationale:
      aiExplanation ||
      mem?.nextPrescriptionRationale ||
      `Sustitución inteligente (${reasonLabel}): carga ajustada a ${formattedWeightText}.`,
    whenToProgressRule,
    progressionNote: `Sustituido (${reasonLabel}): ${whenToProgressRule}`,
  };

  // Mutate ONLY the targeted day and targeted slotIndex cleanly
  const updatedDays = plan.days.map((day) => {
    if (day.id !== dayId) return day;
    const updatedExercises = day.exercises.map((item, idx) =>
      idx === slotIndex ? substitutedItem : item
    );
    return {
      ...day,
      exercises: updatedExercises,
    };
  });

  const updatedPlan: WeeklyTrainingPlan = {
    ...plan,
    days: updatedDays,
  };

  const slotKey = getSlotDecisionKey(dayId, slotIndex);
  const nextAccepted = preferences.acceptedExerciseIds.filter((id) => id !== oldExerciseId);
  const nextRejected =
    reason === 'no_me_gusta' && oldExerciseId && !preferences.rejectedExerciseIds.includes(oldExerciseId)
      ? [...preferences.rejectedExerciseIds, oldExerciseId]
      : preferences.rejectedExerciseIds;
  const nextAvoided =
    (reason === 'sin_maquina' || reason === 'muy_dificil' || reason === 'otra_variante') &&
    oldExerciseId &&
    !preferences.avoidedExerciseIds.includes(oldExerciseId)
      ? [...preferences.avoidedExerciseIds, oldExerciseId]
      : preferences.avoidedExerciseIds;
  const nextDiscomfort =
    reason === 'incomodo_o_dolor' &&
    oldExerciseId &&
    !preferences.temporaryDiscomfortIds.includes(oldExerciseId)
      ? [...preferences.temporaryDiscomfortIds, oldExerciseId]
      : preferences.temporaryDiscomfortIds;

  const historyEntry: SubstitutionHistoryEntry = {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dateStr: new Date().toISOString().slice(0, 10),
    dayId,
    fromExerciseId: oldExerciseId,
    fromExerciseName: oldDef?.name || oldExerciseId,
    toExerciseId: replacementExercise.id,
    toExerciseName: replacementExercise.name,
    reason,
    note: customNote,
    setsAdjusted: targetSets !== baseSets || targetReps !== baseReps,
  };

  const updatedPreferences: ExercisePreferenceState = {
    ...preferences,
    acceptedExerciseIds: nextAccepted.includes(replacementExercise.id)
      ? nextAccepted
      : [...nextAccepted, replacementExercise.id],
    rejectedExerciseIds: nextRejected,
    avoidedExerciseIds: nextAvoided,
    temporaryDiscomfortIds: nextDiscomfort,
    planSlotDecisions: {
      ...preferences.planSlotDecisions,
      [slotKey]: 'sustituido',
    },
    substitutionHistory: [historyEntry, ...preferences.substitutionHistory].slice(0, 50),
  };

  return {
    updatedPlan,
    updatedPreferences,
    substitutedItem,
  };
}
