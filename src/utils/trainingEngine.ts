import { EXERCISE_LIBRARY, ALL_MUSCLE_GROUPS } from '../data/exercises';
import { VERIFIED_MEDIA_CATALOG } from '../data/exerciseMediaCatalog';
import { filterCatalogExercises } from './exerciseCatalogFilter';
import {
  BodyMeasurementEntry,
  CalibrationStatus,
  DefinitiveAIAnalysis,
  EndOfExerciseAIEvaluation,
  EquipmentLoadUnitType,
  ExerciseDefinition,
  ExerciseMemoryRecord,
  ExercisePreferenceState,
  LoggedExerciseRecord,
  LoggedSet,
  MuscleGroup,
  PlanAdaptationRecord,
  PlannedExerciseItem,
  ProgressPhotoEntry,
  SetAIAnalysisResult,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutDayPlan,
  WorkoutSessionLog,
} from '../types/fitness';

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export interface ExerciseEquipmentSpec {
  weightUnitType: EquipmentLoadUnitType;
  weightUnitLabel: string;
  shortUnitBadge: string;
  equipmentIncrementKg: number;
  minStartingWeightKg: number;
}

export function getExerciseEquipmentSpec(
  exercise: Pick<
    ExerciseDefinition,
    'id' | 'name' | 'equipmentRequired' | 'baseWeightFactor' | 'equipmentTypeTag' | 'muscleGroup'
  >
): ExerciseEquipmentSpec {
  const idLower = exercise.id.toLowerCase();
  const nameLower = exercise.name.toLowerCase();
  const inferredTag = exercise.equipmentTypeTag;

  if (exercise.muscleGroup === 'Cardio' || exercise.muscleGroup === 'Movilidad') {
    return {
      weightUnitType: 'peso_corporal_lastrado',
      weightUnitLabel:
        exercise.muscleGroup === 'Cardio'
          ? 'ritmo cardiovascular / peso corporal'
          : 'control articular / sin carga externa',
      shortUnitBadge: exercise.muscleGroup === 'Cardio' ? 'Cardio / Tiempo' : 'Movilidad',
      equipmentIncrementKg: 0,
      minStartingWeightKg: 0,
    };
  }

  if (
    exercise.baseWeightFactor === 0 ||
    inferredTag === 'peso_corporal' ||
    idLower.includes('flexiones') ||
    idLower.includes('plancha') ||
    idLower.includes('puente-gluteos') ||
    idLower.includes('elevacion-piernas')
  ) {
    return {
      weightUnitType: 'peso_corporal_lastrado',
      weightUnitLabel: 'peso corporal (o lastre adicional)',
      shortUnitBadge: 'Peso corporal / Lastre',
      equipmentIncrementKg: 2.5,
      minStartingWeightKg: 0,
    };
  }

  if (inferredTag === 'kettlebell' || nameLower.includes('kettlebell')) {
    return {
      weightUnitType: 'mancuerna_por_brazo',
      weightUnitLabel: 'por kettlebell (pesa rusa)',
      shortUnitBadge: 'Kettlebell',
      equipmentIncrementKg: 2,
      minStartingWeightKg: 8,
    };
  }

  if (
    inferredTag === 'polea' ||
    inferredTag === 'maquina' ||
    idLower.includes('polea') ||
    nameLower.includes('polea') ||
    nameLower.includes('máquina') ||
    nameLower.includes('prensa')
  ) {
    const isHeavyStack =
      idLower.includes('jalon') ||
      nameLower.includes('prensa') ||
      nameLower.includes('hack') ||
      nameLower.includes('remo') ||
      nameLower.includes('belt squat');
    return {
      weightUnitType: 'torre_placas',
      weightUnitLabel: 'en torre de placas (resistencia de polea/máquina)',
      shortUnitBadge: inferredTag === 'polea' || idLower.includes('polea') ? 'Polea / Placas' : 'Torre de placas',
      equipmentIncrementKg: isHeavyStack ? 5 : 2.5,
      minStartingWeightKg: isHeavyStack ? 20 : 10,
    };
  }

  if (
    inferredTag === 'multipower' ||
    nameLower.includes('multipower') ||
    nameLower.includes('smith')
  ) {
    return {
      weightUnitType: 'barra_total',
      weightUnitLabel: 'en Multipower / máquina Smith',
      shortUnitBadge: 'Multipower',
      equipmentIncrementKg: 2.5,
      minStartingWeightKg: 15,
    };
  }

  if (
    idLower.includes('mancuerna') ||
    nameLower.includes('mancuerna') ||
    idLower.includes('curl-biceps') ||
    idLower.includes('zancada-bulgara')
  ) {
    const isSmallIsolation =
      idLower.includes('elevaciones-laterales') ||
      idLower.includes('curl-biceps') ||
      nameLower.includes('elevaciones') ||
      nameLower.includes('pájaros') ||
      nameLower.includes('curl');
    return {
      weightUnitType: 'mancuerna_por_brazo',
      weightUnitLabel: 'por mancuerna (por brazo)',
      shortUnitBadge: 'Por mancuerna',
      equipmentIncrementKg: isSmallIsolation ? 1 : 2.5,
      minStartingWeightKg: isSmallIsolation ? 4 : 8,
    };
  }

  return {
    weightUnitType: 'barra_total',
    weightUnitLabel: 'totales (incluye barra olímpica de 20 kg)',
    shortUnitBadge: 'Peso total barra',
    equipmentIncrementKg: 2.5,
    minStartingWeightKg: 20,
  };
}

export function snapWeightToIncrement(
  rawWeightKg: number,
  incrementKg: number,
  minWeightKg = 0
): number {
  if (rawWeightKg <= 0 && minWeightKg === 0) return 0;
  const safeIncrement = incrementKg > 0 ? incrementKg : 2.5;
  const snapped = Math.round(rawWeightKg / safeIncrement) * safeIncrement;
  return Number(Math.max(minWeightKg, snapped).toFixed(1));
}

export function formatExerciseWeightText(
  weightKg: number,
  spec: Pick<ExerciseEquipmentSpec, 'weightUnitType' | 'weightUnitLabel' | 'shortUnitBadge'>
): string {
  if (spec.weightUnitType === 'peso_corporal_lastrado') {
    return weightKg > 0
      ? `Peso corporal + ${weightKg} kg de lastre`
      : 'Peso corporal controlado';
  }
  return `${weightKg} kg ${spec.weightUnitLabel}`;
}

export function evaluateSafetyFlags(assessment: UserAssessment): {
  hasRedFlags: boolean;
  warningMessage: string | null;
  contraindicatedKeywords: string[];
} {
  const flags: string[] = [];
  const contraindicatedKeywords: string[] = [];

  if (assessment.safetyQuestions.hasCardiovascularCondition) {
    flags.push('condición cardiovascular o respiratoria reportada');
  }
  if (assessment.safetyQuestions.hasAcuteJointPain) {
    flags.push('dolor articular agudo');
  }
  if (assessment.safetyQuestions.hasRecentSurgery) {
    flags.push('cirugía reciente');
  }

  const allInjuryText = [
    ...assessment.injuries,
    assessment.physicalDiscomforts,
    assessment.movementLimitations,
  ]
    .join(' ')
    .toLowerCase();

  if (
    allInjuryText.includes('hombro agudo') ||
    allInjuryText.includes('lesión de hombro') ||
    allInjuryText.includes('manguito')
  ) {
    contraindicatedKeywords.push('hombro agudo');
  }
  if (allInjuryText.includes('lumbar') || allInjuryText.includes('espalda baja') || allInjuryText.includes('hernia')) {
    contraindicatedKeywords.push('lumbar');
  }
  if (allInjuryText.includes('rodilla') || allInjuryText.includes('menisco') || allInjuryText.includes('ligamento')) {
    contraindicatedKeywords.push('rodilla aguda');
  }
  if (allInjuryText.includes('muñeca') || allInjuryText.includes('tunel carpiano')) {
    contraindicatedKeywords.push('muñeca');
  }
  if (allInjuryText.includes('codo') || allInjuryText.includes('epicondilitis')) {
    contraindicatedKeywords.push('codo');
  }

  const hasRedFlags = flags.length > 0 || contraindicatedKeywords.length > 0;
  const warningMessage = hasRedFlags
    ? `AVISO BIOMECÁNICO Y DE SEGURIDAD: Se han detectado limitaciones (${[...flags, ...contraindicatedKeywords].join(', ')}). El programa ha filtrado automáticamente ejercicios de alto impacto articular y ajustado las cargas iniciales. Si existe dolor agudo o limitación clínica importante, se recomienda evaluación médica o fisioterapéutica profesional antes de progresar cargas.`
    : null;

  return {
    hasRedFlags,
    warningMessage,
    contraindicatedKeywords,
  };
}

export function calculateOrientativeWeight(
  exercise: ExerciseDefinition,
  assessment: UserAssessment
): number {
  const spec = getExerciseEquipmentSpec(exercise);
  if (exercise.baseWeightFactor === 0 || spec.weightUnitType === 'peso_corporal_lastrado') {
    return 0;
  }

  const expMultiplier =
    assessment.experienceLevel === 'principiante'
      ? 0.65
      : assessment.experienceLevel === 'intermedio'
      ? 1.0
      : 1.25;

  const inactivityPenalty =
    assessment.monthsWithoutTraining >= 6
      ? 0.75
      : assessment.monthsWithoutTraining >= 2
      ? 0.88
      : 1.0;

  const fitnessAdjust =
    assessment.currentFitnessLevel === 'bajo'
      ? 0.88
      : assessment.currentFitnessLevel === 'alto' || assessment.currentFitnessLevel === 'atletico'
      ? 1.08
      : 1.0;

  // Conservative calibration factor (0.92) for unverified initial loads
  const rawWeight =
    assessment.currentWeightKg *
    exercise.baseWeightFactor *
    expMultiplier *
    inactivityPenalty *
    fitnessAdjust *
    0.95;

  return snapWeightToIncrement(rawWeight, spec.equipmentIncrementKg, spec.minStartingWeightKg);
}

export function evaluateCompletedSet(params: {
  setNumber: number;
  reps: number;
  weightKg: number;
  targetReps: number;
  targetWeightKg: number;
  rir?: number;
  rpe?: number;
  difficulty?: 'facil' | 'esperada' | 'dificil' | 'fallo';
  hasPain?: boolean;
  painNote?: string;
  equipmentIncrementKg?: number;
  weightUnitLabel?: string;
}): SetAIAnalysisResult {
  const increment = params.equipmentIncrementKg || 2.5;
  const unitLabel = params.weightUnitLabel || 'kg';
  const rir = params.rir ?? (params.difficulty === 'facil' ? 4 : params.difficulty === 'dificil' ? 1 : params.difficulty === 'fallo' ? 0 : 2);
  const rpe = params.rpe ?? Math.max(5, Math.min(10, 10 - rir));

  // Caso D: Usuario reporta molestia o dolor
  if (params.hasPain) {
    const safeReduced = Math.max(0, snapWeightToIncrement(params.weightKg - increment, increment, 0));
    return {
      caseType: 'D',
      headline: 'Caso D · Alerta biomecánica: Dolor o molestia reportada',
      recommendation: `Se detiene cualquier recomendación de incremento. No fuerces el rango articular ni busques el fallo. Utiliza el botón "Sustituir ejercicio" por una alternativa biomecánica segura${params.painNote ? ` (${params.painNote})` : ''}. Si el dolor persiste, solicita valoración médica o fisioterapéutica.`,
      suggestedNextWeightKg: safeReduced,
      requiresStopOrSubstitution: true,
    };
  }

  // Caso C: No logra completar las repeticiones previstas o llega al fallo involuntario
  if (params.reps < params.targetReps || params.difficulty === 'fallo' || (params.difficulty === 'dificil' && rir === 0 && rpe >= 9.5)) {
    const reducedLoad =
      params.weightKg > 0
        ? Math.max(
            increment,
            snapWeightToIncrement(params.weightKg * 0.92, increment, 0)
          )
        : 0;
    const effectiveNext =
      reducedLoad === params.weightKg && params.weightKg > increment
        ? Number((params.weightKg - increment).toFixed(1))
        : reducedLoad;
    return {
      caseType: 'C',
      headline: `Caso C · Carga exigente (${params.reps}/${params.targetReps} reps · RIR ${rir})`,
      recommendation: `No se alcanzó el objetivo de ${params.targetReps} repeticiones con reserva técnica suficiente. Te recomiendo ajustar la carga a ${effectiveNext} kg (${unitLabel}, -5% a -10%) o ampliar el descanso +30 s en la siguiente serie para mantener una ejecución limpia.`,
      suggestedNextWeightKg: effectiveNext,
      requiresStopOrSubstitution: false,
    };
  }

  // Caso A: Completa todas las repeticiones con facilidad (RIR >= 4 o dificultad fácil)
  if (
    params.reps >= params.targetReps &&
    (params.difficulty === 'facil' || rir >= 4 || rpe <= 6.5)
  ) {
    const increasedLoad = Number((params.weightKg + increment).toFixed(1));
    return {
      caseType: 'A',
      headline: `Caso A · Capacidad superior detectada (RIR ${rir} · RPE ${rpe})`,
      recommendation: `Completaste ${params.reps} repeticiones con amplia reserva de fuerza. La carga actual (${params.weightKg} kg) está por debajo de tu umbral óptimo de estímulo. Si tu técnica es estricta, puedes calibrar a ${increasedLoad} kg (+${increment} kg ${unitLabel}) en la siguiente serie o sesión.`,
      suggestedNextWeightKg: increasedLoad,
      requiresStopOrSubstitution: false,
    };
  }

  // Caso B: Completa las repeticiones con dificultad adecuada (RIR 1-3, RPE 7.5-9)
  return {
    caseType: 'B',
    headline: `Caso B · Estímulo óptimo calibrado (RIR ${rir} · RPE ${rpe})`,
    recommendation: `Rendimiento exacto en zona de hipertrofia/fuerza (${params.reps} repeticiones con esfuerzo efectivo). Mantén ${params.weightKg} kg (${unitLabel}) en las series restantes y consolida este nivel antes del próximo incremento.`,
    suggestedNextWeightKg: params.weightKg,
    requiresStopOrSubstitution: false,
  };
}

export function evaluateFinishedExercise(
  loggedExercise: LoggedExerciseRecord,
  targetItem: PlannedExerciseItem,
  exerciseDef?: ExerciseDefinition
): EndOfExerciseAIEvaluation {
  const spec = exerciseDef
    ? getExerciseEquipmentSpec(exerciseDef)
    : {
        weightUnitType: targetItem.weightUnitType || 'barra_total',
        weightUnitLabel: targetItem.weightUnitLabel || 'totales',
        shortUnitBadge: 'Carga',
        equipmentIncrementKg: targetItem.equipmentIncrementKg || 2.5,
        minStartingWeightKg: 0,
      };

  const completedSets = loggedExercise.sets.filter((s) => s.completed);
  const anyPain = completedSets.some((s) => s.hasPain);
  const maxWeightUsed =
    completedSets.length > 0
      ? Math.max(...completedSets.map((s) => s.weightKg))
      : targetItem.recommendedWeightKg;

  if (anyPain) {
    const safeNext = Math.max(0, Number((maxWeightUsed - spec.equipmentIncrementKg).toFixed(1)));
    const formattedLoad = formatExerciseWeightText(safeNext, spec);
    return {
      performanceStatus: 'detenido_por_dolor',
      headline: 'Protección articular activada · Progresión en pausa',
      summary: `Reportaste molestia o dolor durante la ejecución de ${loggedExercise.exerciseName}. La IA ha bloqueado cualquier incremento de peso para proteger tus estructuras articulares.`,
      loadModificationAdvice: 'No incrementar carga. Priorizar variante biomecánica indolora o reducir carga en la siguiente sesión.',
      nextSessionRecommendedWeightKg: safeNext,
      nextSessionFormattedLoad: formattedLoad,
      nextSessionPrescriptionText: `${targetItem.targetSets} series × ${targetItem.targetReps} reps · ${formattedLoad} (o variante sustituta sin dolor)`,
    };
  }

  const allMetTargetReps =
    completedSets.length >= targetItem.targetSets &&
    completedSets.every((s) => s.reps >= targetItem.targetReps);

  const avgRir =
    completedSets.length > 0
      ? completedSets.reduce((sum, s) => sum + (s.rir ?? 2), 0) / completedSets.length
      : 2;

  const avgRpe =
    completedSets.length > 0
      ? completedSets.reduce((sum, s) => sum + (s.rpe ?? 8), 0) / completedSets.length
      : 8;

  if (allMetTargetReps && avgRir >= 2 && avgRpe <= 8.5) {
    const nextW = Number((maxWeightUsed + spec.equipmentIncrementKg).toFixed(1));
    const formattedLoad = formatExerciseWeightText(nextW, spec);
    return {
      performanceStatus: avgRir >= 3 ? 'superado' : 'esperado',
      headline:
        avgRir >= 3
          ? 'Rendimiento superior al objetivo · Listo para progresar carga'
          : 'Objetivo de series y repeticiones completado con control técnico',
      summary: `Completaste las ${completedSets.length} series prescritas alcanzando ${targetItem.targetReps}+ repeticiones con RIR medio ${avgRir.toFixed(1)} (RPE ${avgRpe.toFixed(1)}). Tu capacidad neuromuscular ha asimilado la carga de ${maxWeightUsed} kg.`,
      loadModificationAdvice: `Incrementar +${spec.equipmentIncrementKg} kg (${spec.weightUnitLabel}) en la próxima sesión.`,
      nextSessionRecommendedWeightKg: nextW,
      nextSessionFormattedLoad: formattedLoad,
      nextSessionPrescriptionText: `${targetItem.targetSets} series × ${targetItem.targetReps} reps · ${formattedLoad} · ${targetItem.restSeconds} s descanso`,
    };
  }

  if (!allMetTargetReps && completedSets.some((s) => s.reps < targetItem.targetReps - 1)) {
    const reducedW =
      maxWeightUsed > spec.equipmentIncrementKg
        ? snapWeightToIncrement(maxWeightUsed * 0.93, spec.equipmentIncrementKg, spec.minStartingWeightKg)
        : maxWeightUsed;
    const formattedLoad = formatExerciseWeightText(reducedW, spec);
    return {
      performanceStatus: 'inferior',
      headline: 'Rendimiento por debajo del rango objetivo · Ajuste de consolidación',
      summary: `Algunas series quedaron por debajo de las ${targetItem.targetReps} repeticiones previstas (RIR medio ${avgRir.toFixed(1)}). Para evitar fatiga neural excesiva y mantener buena técnica, ajustaremos la carga.`,
      loadModificationAdvice:
        reducedW < maxWeightUsed
          ? `Reducir carga a ${reducedW} kg (-${Number((maxWeightUsed - reducedW).toFixed(1))} kg) para completar todas las repeticiones con técnica estricta.`
          : `Mantener ${maxWeightUsed} kg en la próxima sesión hasta completar todas las repeticiones previstas.`,
      nextSessionRecommendedWeightKg: reducedW,
      nextSessionFormattedLoad: formattedLoad,
      nextSessionPrescriptionText: `${targetItem.targetSets} series × ${targetItem.targetReps} reps · ${formattedLoad} · ${targetItem.restSeconds} s descanso`,
    };
  }

  const formattedLoad = formatExerciseWeightText(maxWeightUsed, spec);
  return {
    performanceStatus: 'esperado',
    headline: 'Rendimiento sólido · Consolidación de carga actual',
    summary: `Completaste el trabajo efectivo con ${maxWeightUsed} kg (RIR medio ${avgRir.toFixed(1)} · RPE ${avgRpe.toFixed(1)}). Consolidar esta carga una sesión más garantizará estabilidad tendinosa y control excéntrico antes de subir peso.`,
    loadModificationAdvice: `Mantener ${maxWeightUsed} kg (${spec.weightUnitLabel}) y buscar completar todas las series con RIR 2.`,
    nextSessionRecommendedWeightKg: maxWeightUsed,
    nextSessionFormattedLoad: formattedLoad,
    nextSessionPrescriptionText: `${targetItem.targetSets} series × ${targetItem.targetReps} reps · ${formattedLoad} · ${targetItem.restSeconds} s descanso`,
  };
}

export function buildExerciseMemoryMap(
  sessions: WorkoutSessionLog[],
  assessment: UserAssessment,
  nutritionEnergyRatio = 1.0
): Map<string, ExerciseMemoryRecord> {
  const memoryMap = new Map<string, ExerciseMemoryRecord>();
  const completedSessions = [...sessions]
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  // Initialize from EXERCISE_LIBRARY so every exercise has either calibrated or estimated memory
  for (const exDef of EXERCISE_LIBRARY) {
    const spec = getExerciseEquipmentSpec(exDef);
    const orientativeW = calculateOrientativeWeight(exDef, assessment);
    const formattedInit = formatExerciseWeightText(orientativeW, spec);

    memoryMap.set(exDef.id, {
      exerciseId: exDef.id,
      exerciseName: exDef.name,
      muscleGroup: exDef.muscleGroup,
      weightUnitType: spec.weightUnitType,
      weightUnitLabel: spec.weightUnitLabel,
      equipmentIncrementKg: spec.equipmentIncrementKg,
      isVerifiedLoad: false,
      sessionsCount: 0,
      initialWeightKg: orientativeW,
      lastWeightKg: orientativeW,
      bestWeightKg: 0,
      loadIncreaseKg: 0,
      loadIncreasePercent: 0,
      lastCompletedRepsSummary: 'Sin sesiones registradas (pendiente de calibración)',
      bestPerformanceSummary: 'Pendiente de primera serie verificada',
      totalReps: 0,
      totalVolumeKg: 0,
      lastDeclaredRpe: 7.5,
      lastDeclaredRir: 2.5,
      lastExecutedDate: 'No ejecutado aún',
      trend: 'calibrando',
      nextRecommendedWeightKg: orientativeW,
      nextFormattedWeightText: formattedInit,
      nextPrescriptionRationale: `Carga inicial estimada de forma conservadora (${formattedInit}) según tu perfil (${assessment.currentWeightKg} kg, nivel ${assessment.experienceLevel}). Realiza una serie de aproximación y calibra con RIR 2-3.`,
      loadHistory: [],
    });
  }

  for (const session of completedSessions) {
    for (const loggedEx of session.exercises) {
      const completedSets = loggedEx.sets.filter((st) => st.completed);
      if (completedSets.length === 0) continue;

      const exDef = EXERCISE_LIBRARY.find((e) => e.id === loggedEx.exerciseId);
      const spec = exDef
        ? getExerciseEquipmentSpec(exDef)
        : {
            weightUnitType: 'barra_total' as EquipmentLoadUnitType,
            weightUnitLabel: 'totales',
            shortUnitBadge: 'Carga',
            equipmentIncrementKg: 2.5,
            minStartingWeightKg: 0,
          };

      const maxW = Math.max(...completedSets.map((st) => st.weightKg));
      const exReps = completedSets.reduce((sum, st) => sum + st.reps, 0);
      const avgReps = Math.round(exReps / completedSets.length);
      const exVolume = completedSets.reduce(
        (sum, st) => sum + st.reps * Math.max(1, st.weightKg),
        0
      );
      const avgRir =
        completedSets.reduce((sum, st) => sum + (st.rir ?? 2), 0) / completedSets.length;
      const avgRpe =
        completedSets.reduce((sum, st) => sum + (st.rpe ?? 8), 0) / completedSets.length;
      const anyPain = completedSets.some((st) => st.hasPain);
      const repsListStr = completedSets.map((st) => st.reps).join(', ');

      const existing = memoryMap.get(loggedEx.exerciseId);
      const isFirstRealSession = !existing || !existing.isVerifiedLoad;

      const initialW = isFirstRealSession ? maxW : existing.initialWeightKg;
      const bestW = isFirstRealSession ? maxW : Math.max(existing.bestWeightKg, maxW);
      const totalSessions = isFirstRealSession ? 1 : existing.sessionsCount + 1;
      const totalReps = isFirstRealSession ? exReps : existing.totalReps + exReps;
      const totalVol = isFirstRealSession ? exVolume : existing.totalVolumeKg + exVolume;

      const loadHistory = isFirstRealSession
        ? [
            {
              dateStr: session.dateStr,
              maxWeightKg: maxW,
              volumeKg: exVolume,
              avgReps,
              avgRir: Number(avgRir.toFixed(1)),
              avgRpe: Number(avgRpe.toFixed(1)),
            },
          ]
        : [
            ...existing.loadHistory,
            {
              dateStr: session.dateStr,
              maxWeightKg: maxW,
              volumeKg: exVolume,
              avgReps,
              avgRir: Number(avgRir.toFixed(1)),
              avgRpe: Number(avgRpe.toFixed(1)),
            },
          ];

      const loadIncreaseKg = Number((maxW - initialW).toFixed(1));
      const loadIncreasePercent =
        initialW > 0 ? Math.round(((maxW - initialW) / initialW) * 100) : 0;

      // Determine trend across recent history
      let trend: ExerciseMemoryRecord['trend'] = 'estable';
      if (loadHistory.length >= 2) {
        const lastEntry = loadHistory[loadHistory.length - 1];
        const prevEntry = loadHistory[loadHistory.length - 2];
        if (lastEntry.maxWeightKg > prevEntry.maxWeightKg || (lastEntry.maxWeightKg === prevEntry.maxWeightKg && lastEntry.avgReps > prevEntry.avgReps)) {
          trend = 'progresando';
        } else if (
          loadHistory.length >= 2 &&
          lastEntry.maxWeightKg <= prevEntry.maxWeightKg &&
          lastEntry.avgReps <= prevEntry.avgReps
        ) {
          trend = 'estancado';
        }
      }

      // Calculate intelligent next recommended weight
      const defaultTargetReps = exDef?.defaultReps || 10;
      const metAllTargetReps = completedSets.every((st) => st.reps >= Math.max(6, defaultTargetReps - 2));
      let nextW = maxW;
      let rationale = '';

      if (anyPain) {
        nextW = Math.max(0, Number((maxW - spec.equipmentIncrementKg).toFixed(1)));
        rationale = `Precaución articular: se registró molestia en la última sesión (${session.dateStr}). Se reduce carga a ${nextW} kg y se prioriza ejecución sin dolor.`;
      } else if (nutritionEnergyRatio < 0.72) {
        nextW = maxW;
        rationale = `Carga verificada consolidada en ${maxW} kg (${spec.weightUnitLabel}). Como la ingesta energética actual es moderada/baja, mantenemos el peso para evitar fatiga excesiva.`;
      } else if (metAllTargetReps && avgRir >= 2 && avgRpe <= 8.5 && maxW > 0) {
        nextW = Number((maxW + spec.equipmentIncrementKg).toFixed(1));
        rationale = `Progresión inteligente activada (+${spec.equipmentIncrementKg} kg): en tu última sesión (${session.dateStr}) completaste ${completedSets.length} series (${repsListStr} reps) con ${maxW} kg y RIR ${avgRir.toFixed(1)}.`;
      } else if (avgRir < 1 || avgRpe >= 9.5) {
        nextW = maxW;
        rationale = `Consolidación neuromuscular: en la sesión del ${session.dateStr} levantaste ${maxW} kg cerca del límite (RPE ${avgRpe.toFixed(1)}). Mantén ${maxW} kg hasta dominar todas las series con RIR 2.`;
      } else {
        nextW = maxW;
        rationale = `Basado en tu historial verificado (${maxW} kg × ${repsListStr} reps el ${session.dateStr}). Completa todas las series previstas con RIR 2 para desbloquear +${spec.equipmentIncrementKg} kg.`;
      }

      const bestPerfSummary =
        bestW > 0
          ? `${bestW} kg ${spec.weightUnitLabel} (${avgReps} reps medias)`
          : `Peso corporal × ${avgReps} reps`;

      memoryMap.set(loggedEx.exerciseId, {
        exerciseId: loggedEx.exerciseId,
        exerciseName: loggedEx.exerciseName,
        muscleGroup: loggedEx.muscleGroup,
        weightUnitType: spec.weightUnitType,
        weightUnitLabel: spec.weightUnitLabel,
        equipmentIncrementKg: spec.equipmentIncrementKg,
        isVerifiedLoad: true,
        sessionsCount: totalSessions,
        initialWeightKg: initialW,
        lastWeightKg: maxW,
        bestWeightKg: bestW,
        loadIncreaseKg,
        loadIncreasePercent,
        lastCompletedRepsSummary: `${completedSets.length} series (${repsListStr} reps) con ${maxW} kg`,
        bestPerformanceSummary: bestPerfSummary,
        totalReps,
        totalVolumeKg: Math.round(totalVol),
        lastDeclaredRpe: Number(avgRpe.toFixed(1)),
        lastDeclaredRir: Number(avgRir.toFixed(1)),
        lastExecutedDate: session.dateStr,
        trend,
        nextRecommendedWeightKg: nextW,
        nextFormattedWeightText: formatExerciseWeightText(nextW, spec),
        nextPrescriptionRationale: rationale,
        loadHistory,
      });
    }
  }

  return memoryMap;
}

export function filterCompatibleExercises(
  muscleGroups: MuscleGroup[],
  assessment: UserAssessment,
  contraindicatedKeywords: string[],
  preferences?: ExercisePreferenceState
): ExerciseDefinition[] {
  const blockedIds = preferences
    ? [
        ...preferences.rejectedExerciseIds,
        ...preferences.avoidedExerciseIds,
        ...preferences.temporaryDiscomfortIds,
      ]
    : [];

  const matching = filterCatalogExercises({
    muscleGroups,
    assessment,
    contraindicatedKeywords,
    excludedIds: blockedIds,
  });

  if (matching.length > 0) return matching;

  // Soft fallback allowing avoided IDs if user's equipment/safety filters are narrow
  const withoutBlocks = filterCatalogExercises({
    muscleGroups,
    assessment,
    contraindicatedKeywords,
  });
  if (withoutBlocks.length > 0) return withoutBlocks;

  return EXERCISE_LIBRARY.filter((ex) => muscleGroups.includes(ex.muscleGroup));
}

function selectBalancedSessionExercises(
  availablePool: ExerciseDefinition[],
  focusGroups: MuscleGroup[],
  count: number,
  usedIdsThisWeek: Set<string>,
  memoryMap: Map<string, ExerciseMemoryRecord>,
  preferences?: ExercisePreferenceState
): ExerciseDefinition[] {
  const acceptedSet = new Set(preferences?.acceptedExerciseIds || []);
  const rejectedSet = new Set([
    ...(preferences?.rejectedExerciseIds || []),
    ...(preferences?.avoidedExerciseIds || []),
    ...(preferences?.temporaryDiscomfortIds || []),
  ]);

  const scoreCandidate = (ex: ExerciseDefinition): number => {
    let score = 0;
    const media = VERIFIED_MEDIA_CATALOG[ex.id];
    if (media?.verifiedForMovement) score += 20;
    if (acceptedSet.has(ex.id)) score += 35;
    if (memoryMap.get(ex.id)?.isVerifiedLoad) score += 25;
    if (ex.movementType === 'compuesto' || !ex.movementType) score += 8;
    if (!usedIdsThisWeek.has(ex.id)) score += 120;
    if (rejectedSet.has(ex.id)) score -= 200;
    return score;
  };

  const chosen: ExerciseDefinition[] = [];
  const chosenIds = new Set<string>();

  // Guarantee coverage across each focus muscle group in the template
  for (const fg of focusGroups) {
    if (chosen.length >= count) break;
    const candidates = availablePool
      .filter((ex) => ex.muscleGroup === fg && !chosenIds.has(ex.id))
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
    if (candidates[0]) {
      chosen.push(candidates[0]);
      chosenIds.add(candidates[0].id);
      usedIdsThisWeek.add(candidates[0].id);
    }
  }

  // Fill remaining slots with highest-scoring non-duplicate exercises across the focus pool
  const remaining = availablePool
    .filter((ex) => !chosenIds.has(ex.id))
    .sort((a, b) => scoreCandidate(b) - scoreCandidate(a));

  for (const ex of remaining) {
    if (chosen.length >= count) break;
    chosen.push(ex);
    chosenIds.add(ex.id);
    usedIdsThisWeek.add(ex.id);
  }

  return chosen;
}

export function generatePersonalizedPlan(
  assessment: UserAssessment,
  sessions: WorkoutSessionLog[] = [],
  nutritionEnergyRatio = 1.0,
  preferences?: ExercisePreferenceState
): WeeklyTrainingPlan {
  const safety = evaluateSafetyFlags(assessment);
  const memoryMap = buildExerciseMemoryMap(sessions, assessment, nutritionEnergyRatio);
  const daysCount = Math.min(6, Math.max(2, assessment.daysPerWeek || 4));

  const goalLower = (assessment.primaryGoal || '').toLowerCase();
  const isEnduranceOrFatLoss =
    goalLower.includes('resistencia') ||
    goalLower.includes('grasa') ||
    goalLower.includes('cintura') ||
    goalLower.includes('tonificar') ||
    goalLower.includes('condicion') ||
    goalLower.includes('general');

  // Determine optimal split architecture based on days available & primary goal
  let splitTemplates: Array<{ title: string; focus: MuscleGroup[] }> = [];
  let splitType = 'Distribución Personalizada IA';

  if (daysCount <= 3) {
    splitType = 'Empuje / Tracción / Pierna y Core (3 Días)';
    splitTemplates = [
      { title: 'Entrenamiento 1: Pecho, hombros y tríceps', focus: ['Pecho', 'Hombros', 'Brazos'] },
      { title: 'Entrenamiento 2: Espalda, bíceps y core', focus: ['Espalda', 'Brazos', 'Abdominales'] },
      {
        title: isEnduranceOrFatLoss
          ? 'Entrenamiento 3: Piernas, glúteos y acondicionamiento'
          : 'Entrenamiento 3: Piernas y glúteos',
        focus: isEnduranceOrFatLoss ? ['Piernas', 'Glúteos', 'Funcional', 'Cardio'] : ['Piernas', 'Glúteos', 'Abdominales'],
      },
    ];
  } else if (daysCount === 4) {
    splitType = 'Torso / Pierna / Empuje / Tracción (4 Días)';
    splitTemplates = [
      { title: 'Entrenamiento 1: Pecho, hombros y tríceps', focus: ['Pecho', 'Hombros', 'Brazos'] },
      { title: 'Entrenamiento 2: Espalda y bíceps', focus: ['Espalda', 'Brazos', 'Hombros'] },
      { title: 'Entrenamiento 3: Piernas y glúteos', focus: ['Piernas', 'Glúteos', 'Abdominales'] },
      {
        title: isEnduranceOrFatLoss
          ? 'Entrenamiento 4: Torso metabólico, funcional y abdomen'
          : 'Entrenamiento 4: Torso, hombro y abdomen',
        focus: isEnduranceOrFatLoss
          ? ['Pecho', 'Espalda', 'Funcional', 'Abdominales']
          : ['Pecho', 'Espalda', 'Hombros', 'Abdominales'],
      },
    ];
  } else {
    splitType = 'Hipertrofia Especializada 5 Días (PPL + Torso/Pierna)';
    splitTemplates = [
      { title: 'Entrenamiento 1: Pecho, hombros y tríceps', focus: ['Pecho', 'Hombros', 'Brazos'] },
      { title: 'Entrenamiento 2: Espalda y bíceps', focus: ['Espalda', 'Brazos'] },
      { title: 'Entrenamiento 3: Piernas y glúteos', focus: ['Piernas', 'Glúteos'] },
      { title: 'Entrenamiento 4: Pecho, espalda y brazos', focus: ['Pecho', 'Espalda', 'Brazos'] },
      {
        title: 'Entrenamiento 5: Piernas, abdomen y funcional',
        focus: ['Piernas', 'Glúteos', 'Abdominales', 'Funcional'],
      },
    ];
    if (daysCount === 6) {
      splitTemplates.push({
        title: 'Entrenamiento 6: Hombros, core y acondicionamiento',
        focus: ['Hombros', 'Brazos', 'Abdominales', 'Cardio'],
      });
    }
  }

  // Rep & Rest calibration according to primary goal (Section 9)
  const isStrength = goalLower.includes('fuerza');

  const targetRepsModifier = isStrength ? -2 : isEnduranceOrFatLoss ? 3 : 0;
  const restModifier = isStrength ? 30 : isEnduranceOrFatLoss ? -15 : 0;
  const targetRir = isStrength ? 2 : isEnduranceOrFatLoss ? 3 : 2;
  const targetRpe = isStrength ? 8.5 : isEnduranceOrFatLoss ? 7.5 : 8.0;
  const intensityLabel = isStrength
    ? `Alta · RIR ${targetRir} (RPE ${targetRpe} — Enfoque Fuerza)`
    : isEnduranceOrFatLoss
    ? `Moderada-Alta · RIR ${targetRir - 1}-${targetRir} (RPE ${targetRpe} — Densidad Metabólica)`
    : `Óptima Hipertrofia · RIR ${targetRir} (RPE ${targetRpe} — 2 reps en reserva)`;

  const exercisesPerSession =
    assessment.minutesPerSession >= 75 ? 5 : assessment.minutesPerSession >= 60 ? 4 : 3;

  // Map across the 7 days of the week respecting preferred rest days
  const days: WorkoutDayPlan[] = [];
  const usedIdsThisWeek = new Set<string>();
  let trainingIndex = 0;

  for (let i = 0; i < 7; i++) {
    const weekdayName = WEEKDAYS[i];
    const userRequestedRest = assessment.restDays.includes(weekdayName);
    const shouldTrain =
      !userRequestedRest && trainingIndex < splitTemplates.length && trainingIndex < daysCount;

    if (!shouldTrain) {
      days.push({
        id: `day-${i + 1}`,
        dayNumber: i + 1,
        weekdayName,
        isRestDay: true,
        title: 'Día de Descanso y Recuperación Activa',
        focusMuscleGroups: [],
        estimatedDurationMin: 0,
        exercises: [],
      });
    } else {
      const template = splitTemplates[trainingIndex];
      trainingIndex++;

      const availablePool = filterCompatibleExercises(
        template.focus,
        assessment,
        safety.contraindicatedKeywords,
        preferences
      );

      const selectedExercises = selectBalancedSessionExercises(
        availablePool,
        template.focus,
        exercisesPerSession,
        usedIdsThisWeek,
        memoryMap,
        preferences
      );

      const plannedExercises: PlannedExerciseItem[] = selectedExercises.map((ex) => {
        const spec = getExerciseEquipmentSpec(ex);
        const mem = memoryMap.get(ex.id);
        const sets =
          assessment.experienceLevel === 'principiante'
            ? Math.max(2, ex.defaultSets - 1)
            : ex.defaultSets;
        const reps =
          ex.muscleGroup === 'Cardio' || ex.muscleGroup === 'Movilidad'
            ? ex.defaultReps
            : Math.max(5, ex.defaultReps + targetRepsModifier);
        const restSeconds = Math.max(30, ex.defaultRestSeconds + restModifier);

        const recommendedWeightKg = mem
          ? mem.nextRecommendedWeightKg
          : calculateOrientativeWeight(ex, assessment);
        const calibrationStatus: CalibrationStatus =
          mem && mem.isVerifiedLoad ? 'carga_verificada' : 'estimacion_inicial';
        const formattedWeightText = formatExerciseWeightText(recommendedWeightKg, spec);
        const whenToProgressRule =
          spec.weightUnitType === 'peso_corporal_lastrado'
            ? spec.equipmentIncrementKg > 0
              ? `Aumenta +2 repeticiones o añade +${spec.equipmentIncrementKg} kg de lastre cuando completes las ${sets} series de ${reps} reps con RIR 2.`
              : `Progresa manteniendo técnica fluida durante las ${sets} series × ${reps} reps/s.`
            : `Incrementa +${spec.equipmentIncrementKg} kg (${spec.weightUnitLabel}) en la siguiente sesión solo cuando completes las ${sets} series × ${reps} reps con RIR ${targetRir} y técnica limpia.`;

        return {
          exerciseId: ex.id,
          targetSets: sets,
          targetReps: reps,
          recommendedWeightKg,
          restSeconds,
          weightUnitType: spec.weightUnitType,
          weightUnitLabel: spec.weightUnitLabel,
          formattedWeightText,
          calibrationStatus,
          targetIntensityText: intensityLabel,
          targetRir,
          targetRpe,
          equipmentIncrementKg: spec.equipmentIncrementKg,
          prescriptionRationale:
            mem?.nextPrescriptionRationale ||
            `Carga inicial estimada (${formattedWeightText}) para calibrar fuerza con seguridad.`,
          whenToProgressRule,
          progressionNote: whenToProgressRule,
        };
      });

      days.push({
        id: `day-${i + 1}`,
        dayNumber: i + 1,
        weekdayName,
        isRestDay: false,
        title: template.title,
        focusMuscleGroups: template.focus,
        estimatedDurationMin: assessment.minutesPerSession,
        exercises: plannedExercises,
      });
    }
  }

  return {
    id: `plan-${Date.now()}`,
    planName: `Programa IA: ${assessment.primaryGoal} (${daysCount} días/sem)`,
    createdAt: new Date().toISOString().slice(0, 10),
    splitType,
    weekNumber: 1,
    aiDiagnosisSummary: `Evaluación procesada para ${assessment.name} (${assessment.age} años, ${assessment.currentWeightKg} kg, nivel ${assessment.experienceLevel}). Objetivo prioritario: ${assessment.primaryGoal}. Se ha diseñado una estructura de ${daysCount} sesiones semanales de ${assessment.minutesPerSession} min adaptada a ${assessment.equipmentCategory}, con prescripción individualizada de cargas por ejercicio, diferenciación de equipamiento y control RIR/RPE.`,
    safetyAlertMessage: safety.warningMessage,
    progressionRule:
      'Progresión gradual inteligente: solo aumenta carga (+1 a +2,5 kg según mancuerna/barra/máquina) cuando completes todas las series y repeticiones prescritas manteniendo RIR 2 (2 repeticiones en reserva) y técnica estricta.',
    recoveryGuideline:
      'Garantiza 48 horas de recuperación entre sesiones que involucren el mismo grupo muscular primario y prioriza 7-8 horas de sueño.',
    days,
    adaptationHistory: [],
  };
}

export interface ExerciseProgressStat {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  sessionsCount: number;
  lastWeightKg: number;
  bestWeightKg: number; // Personal Record
  totalReps: number;
  totalVolumeKg: number;
  loadHistory: Array<{ dateStr: string; maxWeightKg: number; volumeKg: number }>;
}

export interface MuscleGroupStat {
  muscleGroup: MuscleGroup;
  totalVolumeKg: number;
  completedSets: number;
  radarScore: number; // 0 to 100 normalized
  status: 'optimo' | 'en_progreso' | 'rezagado';
}

export interface OverallProgressStats {
  completedWorkouts: number;
  skippedWorkouts: number;
  totalMinutes: number;
  totalVolumeKg: number;
  weeklyConsistencyPercent: number;
  goalsReachedCount: number;
  personalRecordsCount: number;
  exerciseStats: ExerciseProgressStat[];
  muscleGroupStats: MuscleGroupStat[];
  underworkedMuscles: MuscleGroup[];
  imbalanceAlerts: string[];
}

export function calculateProgressStats(
  sessions: WorkoutSessionLog[],
  periodDays: number | 'custom',
  customRange?: { startDate: string; endDate: string },
  targetDaysPerWeek = 4
): OverallProgressStats {
  const now = new Date();
  const filtered = sessions.filter((s) => {
    if (periodDays === 'custom' && customRange?.startDate && customRange?.endDate) {
      return s.dateStr >= customRange.startDate && s.dateStr <= customRange.endDate;
    }
    const days = typeof periodDays === 'number' ? periodDays : 30;
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return s.dateStr >= cutoff;
  });

  const completedSessions = filtered.filter((s) => s.status === 'completed');
  const skippedSessions = filtered.filter((s) => s.status === 'skipped');

  const totalMinutes = completedSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const totalVolumeKg = completedSessions.reduce((acc, s) => acc + s.totalVolumeKg, 0);

  const exerciseMap = new Map<string, ExerciseProgressStat>();
  const muscleVolumeMap = new Map<MuscleGroup, { volume: number; sets: number }>();

  for (const m of ALL_MUSCLE_GROUPS) {
    muscleVolumeMap.set(m, { volume: 0, sets: 0 });
  }

  // Sort completed chronologically
  const sortedCompleted = [...completedSessions].sort((a, b) =>
    a.dateStr.localeCompare(b.dateStr)
  );

  for (const session of sortedCompleted) {
    for (const ex of session.exercises) {
      const completedSets = ex.sets.filter((st) => st.completed);
      if (completedSets.length === 0) continue;

      const exVolume = completedSets.reduce(
        (sum, st) => sum + st.reps * Math.max(1, st.weightKg),
        0
      );
      const exReps = completedSets.reduce((sum, st) => sum + st.reps, 0);
      const maxW = Math.max(...completedSets.map((st) => st.weightKg));

      const mStat = muscleVolumeMap.get(ex.muscleGroup) || { volume: 0, sets: 0 };
      mStat.volume += exVolume;
      mStat.sets += completedSets.length;
      muscleVolumeMap.set(ex.muscleGroup, mStat);

      const existing = exerciseMap.get(ex.exerciseId);
      if (!existing) {
        exerciseMap.set(ex.exerciseId, {
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          muscleGroup: ex.muscleGroup,
          sessionsCount: 1,
          lastWeightKg: maxW,
          bestWeightKg: maxW,
          totalReps: exReps,
          totalVolumeKg: exVolume,
          loadHistory: [{ dateStr: session.dateStr, maxWeightKg: maxW, volumeKg: exVolume }],
        });
      } else {
        existing.sessionsCount += 1;
        existing.lastWeightKg = maxW;
        existing.bestWeightKg = Math.max(existing.bestWeightKg, maxW);
        existing.totalReps += exReps;
        existing.totalVolumeKg += exVolume;
        existing.loadHistory.push({
          dateStr: session.dateStr,
          maxWeightKg: maxW,
          volumeKg: exVolume,
        });
      }
    }
  }

  const maxSetsAcrossMuscles = Math.max(
    1,
    ...Array.from(muscleVolumeMap.values()).map((v) => v.sets)
  );

  const muscleGroupStats: MuscleGroupStat[] = ALL_MUSCLE_GROUPS.map((mg) => {
    const data = muscleVolumeMap.get(mg) || { volume: 0, sets: 0 };
    const radarScore =
      completedSessions.length === 0
        ? 0
        : Math.min(100, Math.round((data.sets / maxSetsAcrossMuscles) * 100));
    const status: MuscleGroupStat['status'] =
      radarScore >= 65 ? 'optimo' : radarScore >= 35 ? 'en_progreso' : 'rezagado';

    return {
      muscleGroup: mg,
      totalVolumeKg: Math.round(data.volume),
      completedSets: data.sets,
      radarScore,
      status,
    };
  });

  const underworkedMuscles = muscleGroupStats
    .filter((m) => m.status === 'rezagado')
    .map((m) => m.muscleGroup);

  const imbalanceAlerts: string[] = [];
  const chestSets = muscleVolumeMap.get('Pecho')?.sets || 0;
  const backSets = muscleVolumeMap.get('Espalda')?.sets || 0;
  if (chestSets > backSets * 1.4 && chestSets >= 4) {
    imbalanceAlerts.push(
      `Desequilibrio Empuje/Tracción: El volumen de Pecho (${chestSets} series) supera significativamente al de Espalda (${backSets} series). Incrementa tracciones horizontales y verticales.`
    );
  }
  const legSets = (muscleVolumeMap.get('Piernas')?.sets || 0) + (muscleVolumeMap.get('Glúteos')?.sets || 0);
  const upperSets = chestSets + backSets + (muscleVolumeMap.get('Hombros')?.sets || 0);
  if (upperSets > legSets * 2.5 && upperSets >= 8) {
    imbalanceAlerts.push(
      `Desequilibrio Tren Superior/Inferior: El tren inferior acumula menos del 30% del volumen total de series.`
    );
  }

  const effectiveDaysWindow = typeof periodDays === 'number' ? periodDays : 30;
  const expectedSessions = Math.max(1, Math.round((effectiveDaysWindow / 7) * targetDaysPerWeek));
  const weeklyConsistencyPercent = Math.min(
    100,
    Math.round((completedSessions.length / expectedSessions) * 100)
  );

  const exerciseStats = Array.from(exerciseMap.values()).sort(
    (a, b) => b.totalVolumeKg - a.totalVolumeKg
  );

  const personalRecordsCount = exerciseStats.filter((e) => e.bestWeightKg > 0).length;
  const goalsReachedCount =
    (weeklyConsistencyPercent >= 75 ? 1 : 0) +
    (completedSessions.length >= 4 ? 1 : 0) +
    (personalRecordsCount >= 3 ? 1 : 0) +
    (underworkedMuscles.length <= 2 ? 1 : 0);

  return {
    completedWorkouts: completedSessions.length,
    skippedWorkouts: skippedSessions.length,
    totalMinutes,
    totalVolumeKg: Math.round(totalVolumeKg),
    weeklyConsistencyPercent,
    goalsReachedCount,
    personalRecordsCount,
    exerciseStats,
    muscleGroupStats,
    underworkedMuscles,
    imbalanceAlerts,
  };
}

export function applyIntelligentPlanAdaptation(
  currentPlan: WeeklyTrainingPlan,
  adaptation: DefinitiveAIAnalysis['proposedPlanAdaptation'],
  hasReportedFatigueOrPain = false
): WeeklyTrainingPlan {
  // Guardrail: never increase load or volume indiscriminately if fatigue/pain is reported
  const safeLoadDelta = hasReportedFatigueOrPain
    ? Math.min(0, adaptation.loadDeltaPercent)
    : Math.max(-20, Math.min(10, adaptation.loadDeltaPercent));

  const safeVolumeDelta = hasReportedFatigueOrPain
    ? Math.min(0, adaptation.volumeDeltaSets)
    : Math.max(-2, Math.min(2, adaptation.volumeDeltaSets));

  const safeRestDelta = hasReportedFatigueOrPain
    ? Math.max(15, adaptation.restDeltaSeconds)
    : adaptation.restDeltaSeconds;

  const updatedDays = currentPlan.days.map((day) => {
    if (day.isRestDay) return day;

    const updatedExercises = day.exercises.map((ex) => {
      const def = EXERCISE_LIBRARY.find((e) => e.id === ex.exerciseId);
      const isTargetMuscle =
        !adaptation.focusMuscleGroup ||
        adaptation.focusMuscleGroup === 'Todos' ||
        def?.muscleGroup.toLowerCase() === adaptation.focusMuscleGroup.toLowerCase();

      const rawNewWeight =
        ex.recommendedWeightKg > 0
          ? ex.recommendedWeightKg * (1 + safeLoadDelta / 100)
          : 0;
      const newWeight =
        rawNewWeight > 0 ? Math.max(2.5, Math.round(rawNewWeight * 2) / 2) : 0;

      const newSets = isTargetMuscle
        ? Math.max(2, Math.min(6, ex.targetSets + safeVolumeDelta))
        : ex.targetSets;

      const newRest = Math.max(45, Math.min(240, ex.restSeconds + safeRestDelta));

      return {
        ...ex,
        recommendedWeightKg: newWeight,
        targetSets: newSets,
        restSeconds: newRest,
        progressionNote: `Ajustado por IA (${new Date().toISOString().slice(0, 10)}): ${adaptation.adaptationTitle}`,
      };
    });

    return {
      ...day,
      exercises: updatedExercises,
    };
  });

  const record: PlanAdaptationRecord = {
    id: `adapt-${Date.now()}`,
    dateStr: new Date().toISOString().slice(0, 10),
    title: adaptation.adaptationTitle,
    rationale: hasReportedFatigueOrPain
      ? `${adaptation.rationale} (Protección activa por fatiga/molestia: sin incrementos agresivos de carga).`
      : adaptation.rationale,
    loadDeltaPercent: safeLoadDelta,
    volumeDeltaSets: safeVolumeDelta,
    restDeltaSeconds: safeRestDelta,
    focusMuscleGroup: adaptation.focusMuscleGroup,
  };

  return {
    ...currentPlan,
    weekNumber: currentPlan.weekNumber + 1,
    days: updatedDays,
    adaptationHistory: [record, ...currentPlan.adaptationHistory],
  };
}

export function createDemoSeedState(): {
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  measurements: BodyMeasurementEntry[];
  photos: ProgressPhotoEntry[];
} {
  const today = new Date();
  const isoDaysAgo = (d: number) =>
    new Date(today.getTime() - d * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const assessment: UserAssessment = {
    name: 'Carlos Mendoza',
    age: 29,
    sex: 'Masculino',
    heightCm: 178,
    currentWeightKg: 78.5,
    targetWeightKg: 82.0,
    experienceLevel: 'intermedio',
    monthsWithoutTraining: 0,
    currentFitnessLevel: 'moderado',
    initialMeasurements: {
      chestCm: 102.0,
      waistCm: 81.5,
      shouldersCm: 121.0,
      bicepsCm: 37.5,
      forearmsCm: 30.0,
      thighsCm: 58.0,
      calvesCm: 38.5,
      glutesCm: 97.0,
    },
    selectedGoals: [
      'Hipertrofia',
      'Aumentar masa muscular',
      'Desarrollar fuerza',
      'Mejorar composición corporal',
    ],
    primaryGoal: 'Hipertrofia y aumento de masa muscular',
    daysPerWeek: 4,
    minutesPerSession: 60,
    preferredSchedule: 'tarde',
    restDays: ['Miércoles', 'Sábado', 'Domingo'],
    equipmentCategory: 'Gimnasio completo',
    availableEquipment: [
      'Gimnasio completo',
      'Mancuernas',
      'Barras y discos',
      'Máquinas',
      'Bandas elásticas',
    ],
    injuries: [],
    physicalDiscomforts: 'Ligera tensión ocasional en hombro derecho tras press pesado',
    movementLimitations: 'Ninguna limitación articular',
    excludedExercisesText: '',
    personalPreferences: 'Priorizar control excéntrico y equilibrio torso-pierna',
    safetyQuestions: {
      hasCardiovascularCondition: false,
      hasAcuteJointPain: false,
      hasRecentSurgery: false,
      medicalClearanceConfirmed: true,
    },
    completedAt: isoDaysAgo(28),
  };

  const sessions: WorkoutSessionLog[] = [
    {
      id: 'sess-1',
      planDayId: 'day-1',
      workoutName: 'Entrenamiento 1: Pecho, hombros y tríceps',
      dateStr: isoDaysAgo(21),
      durationMinutes: 55,
      status: 'completed',
      focusMuscleGroups: ['Pecho', 'Hombros', 'Brazos'],
      exercises: [
        {
          exerciseId: 'press-banca-inclinado-mancuernas',
          exerciseName: 'Press de banca inclinado con mancuernas',
          muscleGroup: 'Pecho',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 22.5, completed: true, rir: 3, rpe: 7.5 },
            { setNumber: 2, reps: 8, weightKg: 22.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 22.5, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'press-militar-mancuernas',
          exerciseName: 'Press de hombros sentado con mancuernas',
          muscleGroup: 'Hombros',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 17.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 10, weightKg: 17.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 9, weightKg: 17.5, completed: true, rir: 1, rpe: 9 },
          ],
        },
        {
          exerciseId: 'extension-triceps-polea-cuerda',
          exerciseName: 'Extensión de tríceps en polea alta o banda',
          muscleGroup: 'Brazos',
          restSeconds: 60,
          sets: [
            { setNumber: 1, reps: 12, weightKg: 20, completed: true, rir: 3, rpe: 7.5 },
            { setNumber: 2, reps: 12, weightKg: 20, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 12, weightKg: 20, completed: true, rir: 2, rpe: 8 },
          ],
        },
      ],
      totalVolumeKg: 540 + 507.5 + 720,
      completedSetsCount: 9,
    },
    {
      id: 'sess-2',
      planDayId: 'day-2',
      workoutName: 'Entrenamiento 2: Espalda y bíceps',
      dateStr: isoDaysAgo(19),
      durationMinutes: 58,
      status: 'completed',
      focusMuscleGroups: ['Espalda', 'Brazos'],
      exercises: [
        {
          exerciseId: 'jalon-al-pecho-polea',
          exerciseName: 'Jalón al pecho en polea alta con agarre prono',
          muscleGroup: 'Espalda',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 55, completed: true, rir: 1, rpe: 9 },
            { setNumber: 2, reps: 10, weightKg: 55, completed: true, rir: 1, rpe: 9 },
            { setNumber: 3, reps: 9, weightKg: 55, completed: true, rir: 0, rpe: 9.5 },
          ],
        },
        {
          exerciseId: 'curl-biceps-barra-mancuernas',
          exerciseName: 'Curl de bíceps con supinación controlada',
          muscleGroup: 'Brazos',
          restSeconds: 60,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 14, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 10, weightKg: 14, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 10, weightKg: 14, completed: true, rir: 1, rpe: 9 },
          ],
        },
      ],
      totalVolumeKg: 1650 + 420,
      completedSetsCount: 6,
    },
    {
      id: 'sess-3',
      planDayId: 'day-4',
      workoutName: 'Entrenamiento 3: Piernas y glúteos',
      dateStr: isoDaysAgo(15),
      durationMinutes: 64,
      status: 'completed',
      focusMuscleGroups: ['Piernas', 'Glúteos'],
      exercises: [
        {
          exerciseId: 'sentadilla-trasera-barra',
          exerciseName: 'Sentadilla libre con barra (Back Squat)',
          muscleGroup: 'Piernas',
          restSeconds: 120,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 80, completed: true, rir: 3, rpe: 7.5 },
            { setNumber: 2, reps: 8, weightKg: 82.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 85, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'hip-thrust-barra-banco',
          exerciseName: 'Hip Thrust (Empuje de cadera en banco)',
          muscleGroup: 'Glúteos',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 90, completed: true, rir: 3, rpe: 7.5 },
            { setNumber: 2, reps: 10, weightKg: 95, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 10, weightKg: 95, completed: true, rir: 2, rpe: 8 },
          ],
        },
      ],
      totalVolumeKg: 1980 + 2800,
      completedSetsCount: 6,
    },
    {
      id: 'sess-4',
      planDayId: 'day-1',
      workoutName: 'Entrenamiento 1: Pecho, hombros y tríceps',
      dateStr: isoDaysAgo(10),
      durationMinutes: 58,
      status: 'completed',
      focusMuscleGroups: ['Pecho', 'Hombros', 'Brazos'],
      exercises: [
        {
          exerciseId: 'press-banca-inclinado-mancuernas',
          exerciseName: 'Press de banca inclinado con mancuernas',
          muscleGroup: 'Pecho',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 25, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 8, weightKg: 25, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 25, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'press-banca-plano-barra',
          exerciseName: 'Press de banca plano con barra',
          muscleGroup: 'Pecho',
          restSeconds: 120,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 65, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 8, weightKg: 67.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 67.5, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'elevaciones-laterales-mancuernas',
          exerciseName: 'Elevaciones laterales estrictas con mancuernas',
          muscleGroup: 'Hombros',
          restSeconds: 60,
          sets: [
            { setNumber: 1, reps: 12, weightKg: 10, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 12, weightKg: 10, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 12, weightKg: 10, completed: true, rir: 2, rpe: 8 },
          ],
        },
      ],
      totalVolumeKg: 600 + 1600 + 360,
      completedSetsCount: 9,
    },
    {
      id: 'sess-5',
      planDayId: 'day-2',
      workoutName: 'Entrenamiento 2: Espalda y bíceps',
      dateStr: isoDaysAgo(7),
      durationMinutes: 0,
      status: 'skipped',
      focusMuscleGroups: ['Espalda', 'Brazos'],
      exercises: [],
      totalVolumeKg: 0,
      completedSetsCount: 0,
      notes: 'Viaje de trabajo — sesión reprogramada',
    },
    {
      id: 'sess-6',
      planDayId: 'day-4',
      workoutName: 'Entrenamiento 3: Piernas, glúteos y dorsal',
      dateStr: isoDaysAgo(4),
      durationMinutes: 62,
      status: 'completed',
      focusMuscleGroups: ['Piernas', 'Glúteos', 'Abdominales', 'Espalda'],
      exercises: [
        {
          exerciseId: 'sentadilla-trasera-barra',
          exerciseName: 'Sentadilla libre con barra (Back Squat)',
          muscleGroup: 'Piernas',
          restSeconds: 120,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 85, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 8, weightKg: 87.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 90, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'peso-muerto-rumano',
          exerciseName: 'Peso muerto rumano (RDL) para cadena posterior',
          muscleGroup: 'Piernas',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 75, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 10, weightKg: 75, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 10, weightKg: 75, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'jalon-al-pecho-polea',
          exerciseName: 'Jalón al pecho en polea alta con agarre prono',
          muscleGroup: 'Espalda',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 9, weightKg: 55, completed: true, rir: 1, rpe: 9 },
            { setNumber: 2, reps: 9, weightKg: 55, completed: true, rir: 0, rpe: 9.5 },
          ],
        },
        {
          exerciseId: 'elevacion-piernas-abdomen',
          exerciseName: 'Elevación de piernas / rodillas con retroversión pélvica',
          muscleGroup: 'Abdominales',
          restSeconds: 60,
          sets: [
            { setNumber: 1, reps: 12, weightKg: 5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 12, weightKg: 5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 12, weightKg: 5, completed: true, rir: 2, rpe: 8 },
          ],
        },
      ],
      totalVolumeKg: 2100 + 2250 + 990 + 180,
      completedSetsCount: 11,
    },
    {
      id: 'sess-7',
      planDayId: 'day-1',
      workoutName: 'Entrenamiento 1: Pecho, hombros y tríceps',
      dateStr: isoDaysAgo(1),
      durationMinutes: 60,
      status: 'completed',
      focusMuscleGroups: ['Pecho', 'Hombros', 'Brazos'],
      exercises: [
        {
          exerciseId: 'press-banca-inclinado-mancuernas',
          exerciseName: 'Press de banca inclinado con mancuernas',
          muscleGroup: 'Pecho',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 8, weightKg: 27.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 8, weightKg: 27.5, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 8, weightKg: 27.5, completed: true, rir: 2, rpe: 8 },
          ],
        },
        {
          exerciseId: 'press-militar-mancuernas',
          exerciseName: 'Press de hombros sentado con mancuernas',
          muscleGroup: 'Hombros',
          restSeconds: 90,
          sets: [
            { setNumber: 1, reps: 10, weightKg: 20, completed: true, rir: 2, rpe: 8 },
            { setNumber: 2, reps: 10, weightKg: 20, completed: true, rir: 2, rpe: 8 },
            { setNumber: 3, reps: 10, weightKg: 20, completed: true, rir: 2, rpe: 8 },
          ],
        },
      ],
      totalVolumeKg: 660 + 600,
      completedSetsCount: 6,
    },
  ];

  const plan = generatePersonalizedPlan(assessment, sessions);

  const measurements: BodyMeasurementEntry[] = [
    {
      id: 'meas-1',
      dateStr: isoDaysAgo(28),
      weightKg: 77.2,
      chestCm: 100.5,
      waistCm: 83.0,
      shouldersCm: 119.5,
      bicepsCm: 36.8,
      forearmsCm: 29.5,
      thighsCm: 56.8,
      calvesCm: 38.2,
      glutesCm: 96.0,
    },
    {
      id: 'meas-2',
      dateStr: isoDaysAgo(14),
      weightKg: 77.9,
      chestCm: 101.4,
      waistCm: 82.1,
      shouldersCm: 120.3,
      bicepsCm: 37.2,
      forearmsCm: 29.8,
      thighsCm: 57.5,
      calvesCm: 38.4,
      glutesCm: 96.5,
    },
    {
      id: 'meas-3',
      dateStr: isoDaysAgo(1),
      weightKg: 78.5,
      chestCm: 102.0,
      waistCm: 81.5,
      shouldersCm: 121.0,
      bicepsCm: 37.5,
      forearmsCm: 30.0,
      thighsCm: 58.0,
      calvesCm: 38.5,
      glutesCm: 97.0,
    },
  ];

  const photos: ProgressPhotoEntry[] = [
    {
      id: 'photo-1',
      dateStr: isoDaysAgo(28),
      pose: 'Frente',
      dataUrl: '/src/assets/images/hero_athletic_trainer_1796687326980.jpg',
      weightKg: 77.2,
      notes: 'Inicio Mesociclo 1 — Base de hipertrofia',
    },
    {
      id: 'photo-2',
      dateStr: isoDaysAgo(1),
      pose: 'Frente',
      dataUrl: '/src/assets/images/exercise_bench_press_1796687328265.jpg',
      weightKg: 78.5,
      notes: 'Semana 4 — Mayor densidad pectoral y deltoides (+1,5 cm pecho, -1,5 cm cintura)',
    },
    {
      id: 'photo-3',
      dateStr: isoDaysAgo(1),
      pose: 'Espalda',
      dataUrl: '/src/assets/images/exercise_lat_pulldown_1796687329358.jpg',
      weightKg: 78.5,
      notes: 'Control de amplitud dorsal',
    },
  ];

  return { assessment, plan, sessions, measurements, photos };
}
