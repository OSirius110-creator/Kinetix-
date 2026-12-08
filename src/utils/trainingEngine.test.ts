import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyIntelligentPlanAdaptation,
  buildExerciseMemoryMap,
  calculateProgressStats,
  createDemoSeedState,
  evaluateCompletedSet,
  evaluateFinishedExercise,
  evaluateSafetyFlags,
  generatePersonalizedPlan,
  getExerciseEquipmentSpec,
} from './trainingEngine';
import { EXERCISE_LIBRARY } from '../data/exercises';

test('evaluateSafetyFlags identifies acute joint and lumbar contraindications', () => {
  const { assessment } = createDemoSeedState();
  const modified = {
    ...assessment,
    injuries: ['Hernia lumbar L5-S1'],
    safetyQuestions: {
      ...assessment.safetyQuestions,
      hasAcuteJointPain: true,
    },
  };
  const flags = evaluateSafetyFlags(modified);
  assert.equal(flags.hasRedFlags, true);
  assert.ok(flags.contraindicatedKeywords.includes('lumbar'));
  assert.ok(flags.warningMessage && flags.warningMessage.includes('AVISO BIOMECÁNICO'));
});

test('generatePersonalizedPlan builds exact training days, differentiates equipment units, and marks verified vs estimated loads', () => {
  const { assessment, sessions } = createDemoSeedState();
  const plan = generatePersonalizedPlan(assessment, sessions);
  const trainingDays = plan.days.filter((d) => !d.isRestDay);
  const restDays = plan.days.filter((d) => d.isRestDay);

  assert.equal(plan.days.length, 7);
  assert.equal(trainingDays.length, 4);
  assert.equal(restDays.length, 3);

  const inclinePress = trainingDays[0].exercises.find(
    (e) => e.exerciseId === 'press-banca-inclinado-mancuernas'
  );
  assert.ok(inclinePress);
  assert.equal(inclinePress.calibrationStatus, 'carga_verificada');
  assert.equal(inclinePress.weightUnitType, 'mancuerna_por_brazo');
  assert.equal(inclinePress.recommendedWeightKg, 30); // progressed +2.5 kg from 27.5 kg verified
  assert.ok(inclinePress.formattedWeightText?.includes('por mancuerna'));
});

test('getExerciseEquipmentSpec distinguishes dumbbells per arm, total barbell, cable stack, and bodyweight', () => {
  const dbEx = EXERCISE_LIBRARY.find((e) => e.id === 'press-banca-inclinado-mancuernas')!;
  const barEx = EXERCISE_LIBRARY.find((e) => e.id === 'sentadilla-trasera-barra')!;
  const stackEx = EXERCISE_LIBRARY.find((e) => e.id === 'jalon-al-pecho-polea')!;
  const bwEx = EXERCISE_LIBRARY.find((e) => e.baseWeightFactor === 0)!;

  assert.equal(getExerciseEquipmentSpec(dbEx).weightUnitType, 'mancuerna_por_brazo');
  assert.equal(getExerciseEquipmentSpec(barEx).weightUnitType, 'barra_total');
  assert.equal(getExerciseEquipmentSpec(stackEx).weightUnitType, 'torre_placas');
  assert.equal(getExerciseEquipmentSpec(bwEx).weightUnitType, 'peso_corporal_lastrado');
});

test('evaluateCompletedSet accurately classifies Caso A, Caso B, Caso C, and Caso D (pain stop)', () => {
  const casoA = evaluateCompletedSet({
    setNumber: 1,
    reps: 10,
    weightKg: 20,
    targetReps: 10,
    targetWeightKg: 20,
    rir: 4,
    rpe: 6,
    difficulty: 'facil',
    equipmentIncrementKg: 2.5,
  });
  assert.equal(casoA.caseType, 'A');
  assert.equal(casoA.suggestedNextWeightKg, 22.5);

  const casoB = evaluateCompletedSet({
    setNumber: 2,
    reps: 10,
    weightKg: 22.5,
    targetReps: 10,
    targetWeightKg: 22.5,
    rir: 2,
    rpe: 8,
    difficulty: 'esperada',
    equipmentIncrementKg: 2.5,
  });
  assert.equal(casoB.caseType, 'B');
  assert.equal(casoB.suggestedNextWeightKg, 22.5);

  const casoC = evaluateCompletedSet({
    setNumber: 3,
    reps: 6,
    weightKg: 30,
    targetReps: 10,
    targetWeightKg: 30,
    rir: 0,
    rpe: 10,
    difficulty: 'fallo',
    equipmentIncrementKg: 2.5,
  });
  assert.equal(casoC.caseType, 'C');
  assert.ok(casoC.suggestedNextWeightKg < 30);

  const casoD = evaluateCompletedSet({
    setNumber: 1,
    reps: 8,
    weightKg: 25,
    targetReps: 10,
    targetWeightKg: 25,
    hasPain: true,
    painNote: 'Pinchazo en hombro anterior',
    equipmentIncrementKg: 2.5,
  });
  assert.equal(casoD.caseType, 'D');
  assert.equal(casoD.requiresStopOrSubstitution, true);
});

test('buildExerciseMemoryMap and evaluateFinishedExercise track progression, stagnation, and next session loads', () => {
  const { assessment, sessions, plan } = createDemoSeedState();
  const memoryMap = buildExerciseMemoryMap(sessions, assessment, 1.0);

  const inclineMem = memoryMap.get('press-banca-inclinado-mancuernas')!;
  assert.equal(inclineMem.isVerifiedLoad, true);
  assert.equal(inclineMem.initialWeightKg, 22.5);
  assert.equal(inclineMem.lastWeightKg, 27.5);
  assert.equal(inclineMem.bestWeightKg, 27.5);
  assert.equal(inclineMem.loadIncreaseKg, 5);
  assert.equal(inclineMem.trend, 'progresando');
  assert.equal(inclineMem.nextRecommendedWeightKg, 30);

  const latMem = memoryMap.get('jalon-al-pecho-polea')!;
  assert.equal(latMem.isVerifiedLoad, true);
  assert.equal(latMem.trend, 'estancado');

  const targetItem = plan.days.find((d) => !d.isRestDay)!.exercises[0];
  const endEval = evaluateFinishedExercise(
    {
      exerciseId: targetItem.exerciseId,
      exerciseName: 'Press de banca inclinado con mancuernas',
      muscleGroup: 'Pecho',
      restSeconds: 90,
      sets: [
        { setNumber: 1, reps: 10, weightKg: 30, completed: true, rir: 2, rpe: 8 },
        { setNumber: 2, reps: 10, weightKg: 30, completed: true, rir: 2, rpe: 8 },
        { setNumber: 3, reps: 10, weightKg: 30, completed: true, rir: 2, rpe: 8 },
      ],
    },
    targetItem
  );
  assert.equal(endEval.nextSessionRecommendedWeightKg, 32.5);
});

test('calculateProgressStats computes real volume, PRs, and detects push/pull imbalances', () => {
  const { sessions } = createDemoSeedState();
  const stats = calculateProgressStats(sessions, 30);

  assert.equal(stats.completedWorkouts, 6);
  assert.equal(stats.skippedWorkouts, 1);
  assert.ok(stats.totalVolumeKg > 8000);

  const inclineBench = stats.exerciseStats.find(
    (e) => e.exerciseId === 'press-banca-inclinado-mancuernas'
  );
  assert.ok(inclineBench);
  assert.equal(inclineBench.bestWeightKg, 27.5);
  assert.equal(inclineBench.sessionsCount, 3);
  assert.ok(stats.imbalanceAlerts.length >= 1);
});

test('applyIntelligentPlanAdaptation blocks load increases when fatigue or pain is reported', () => {
  const { plan } = createDemoSeedState();
  const firstExBefore = plan.days.find((d) => !d.isRestDay)!.exercises[0];

  const adaptedWithFatigue = applyIntelligentPlanAdaptation(
    plan,
    {
      adaptationTitle: 'Intento de subida en fatiga',
      rationale: 'Prueba de protección biomecánica',
      loadDeltaPercent: 10,
      volumeDeltaSets: 2,
      restDeltaSeconds: 30,
      focusMuscleGroup: 'Pecho',
    },
    true // hasReportedFatigueOrPain = true
  );

  const firstExAfter = adaptedWithFatigue.days.find((d) => !d.isRestDay)!.exercises[0];
  assert.equal(firstExAfter.recommendedWeightKg, firstExBefore.recommendedWeightKg);
  assert.equal(firstExAfter.targetSets, firstExBefore.targetSets);
  assert.ok(firstExAfter.restSeconds > firstExBefore.restSeconds);
  assert.equal(adaptedWithFatigue.adaptationHistory.length, 1);
});

test('getExerciseEquipmentSpec identifies kettlebells, multipower, and cardio/mobility cleanly', () => {
  const kb = EXERCISE_LIBRARY.find((e) => e.equipmentTypeTag === 'kettlebell')!;
  const mp = EXERCISE_LIBRARY.find((e) => e.equipmentTypeTag === 'multipower')!;
  const cardio = EXERCISE_LIBRARY.find((e) => e.muscleGroup === 'Cardio')!;

  assert.equal(getExerciseEquipmentSpec(kb).shortUnitBadge, 'Kettlebell');
  assert.equal(getExerciseEquipmentSpec(mp).shortUnitBadge, 'Multipower');
  assert.equal(getExerciseEquipmentSpec(cardio).equipmentIncrementKg, 0);
  assert.equal(getExerciseEquipmentSpec(cardio).shortUnitBadge, 'Cardio / Tiempo');
});

test('generatePersonalizedPlan balances multiple muscle groups per session without repeating exercises across the week', () => {
  const { assessment, sessions } = createDemoSeedState();
  const plan = generatePersonalizedPlan(assessment, sessions);
  const trainingDays = plan.days.filter((d) => !d.isRestDay);

  const day1Groups = new Set(
    trainingDays[0].exercises.map((item) => EXERCISE_LIBRARY.find((e) => e.id === item.exerciseId)!.muscleGroup)
  );
  assert.ok(day1Groups.size >= 2, 'Day 1 should cover multiple focus groups rather than only chest');

  const allExerciseIds = trainingDays.flatMap((d) => d.exercises.map((e) => e.exerciseId));
  assert.equal(
    new Set(allExerciseIds).size,
    allExerciseIds.length,
    'Expanded catalog should avoid repeating identical exercises across days in the same week'
  );
});

