import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { filterCatalogExercises, matchesCatalogSearch } from './exerciseCatalogFilter';
import {
  applyTargetedSlotSubstitution,
  createDefaultExercisePreferenceState,
  getSlotDecisionKey,
  recommendSubstituteExercises,
  recordAcceptedExercise,
  SUBSTITUTION_REASON_OPTIONS,
} from './substitutionEngine';
import { createDemoSeedState, generatePersonalizedPlan } from './trainingEngine';

test('Catalog multi-dimensional search and filter finds exercises by Spanish/international names, equipment, and movement patterns', () => {
  const latMatches = EXERCISE_LIBRARY.filter((ex) => matchesCatalogSearch(ex, 'face pull'));
  assert.ok(latMatches.length >= 1);

  const kbMatches = filterCatalogExercises({ equipmentTypeTags: ['kettlebell'] });
  assert.ok(kbMatches.length >= 5);

  const cardioMatches = filterCatalogExercises({ muscleGroup: 'Cardio', requiresVerifiedMedia: true });
  assert.ok(cardioMatches.length >= 5);
});

test('recommendSubstituteExercises returns verified equivalents across all 6 substitution reasons', () => {
  assert.equal(SUBSTITUTION_REASON_OPTIONS.length, 6);

  const { assessment, sessions } = createDemoSeedState();
  const bench = EXERCISE_LIBRARY.find((e) => e.id === 'press-banca-plano-barra')!;
  const machineChest =
    EXERCISE_LIBRARY.find(
      (e) => e.muscleGroup === 'Pecho' && e.equipmentTypeTag === 'maquina'
    ) || bench;

  for (const opt of SUBSTITUTION_REASON_OPTIONS) {
    const cands = recommendSubstituteExercises({
      currentExercise: opt.id === 'sin_maquina' ? machineChest : bench,
      assessment,
      reason: opt.id,
      sessions,
      limit: 5,
    });
    assert.ok(cands.length >= 2, `Expected candidates for reason ${opt.id}`);
    for (const c of cands) {
      assert.equal(c.hasVerifiedMedia, true);
      assert.notEqual(c.exercise.id, opt.id === 'sin_maquina' ? machineChest.id : bench.id);
      if (opt.id === 'sin_maquina') {
        assert.notEqual(c.exercise.equipmentTypeTag, 'maquina');
        assert.notEqual(c.exercise.equipmentTypeTag, 'multipower');
      }
    }
  }
});

test('applyTargetedSlotSubstitution updates ONLY the targeted day/slot without altering other days, slots, or session history', () => {
  const { assessment, sessions, plan } = createDemoSeedState();
  const initialPrefs = createDefaultExercisePreferenceState();

  const trainingDays = plan.days.filter((d) => !d.isRestDay);
  const targetDay = trainingDays[0];
  const otherDay = trainingDays[1];
  const untouchedSlot0 = targetDay.exercises[0];
  const slotToReplaceIdx = 1;
  const oldEx = EXERCISE_LIBRARY.find(
    (e) => e.id === targetDay.exercises[slotToReplaceIdx].exerciseId
  )!;

  const acceptedPrefs = recordAcceptedExercise(
    initialPrefs,
    targetDay.id,
    0,
    untouchedSlot0.exerciseId
  );
  assert.equal(
    acceptedPrefs.planSlotDecisions[getSlotDecisionKey(targetDay.id, 0)],
    'aceptado'
  );

  const candidates = recommendSubstituteExercises({
    currentExercise: oldEx,
    assessment,
    preferences: acceptedPrefs,
    reason: 'incomodo_o_dolor',
    sessions,
    slotPrescribedItem: targetDay.exercises[slotToReplaceIdx],
    excludeIds: targetDay.exercises.map((e) => e.exerciseId),
  });
  assert.ok(candidates.length >= 1);

  const replacement = candidates[0].exercise;
  const sessionsSnapshotBefore = JSON.stringify(sessions);
  const otherDaySnapshotBefore = JSON.stringify(otherDay);

  const { updatedPlan, updatedPreferences } = applyTargetedSlotSubstitution({
    plan,
    dayId: targetDay.id,
    slotIndex: slotToReplaceIdx,
    replacementExercise: replacement,
    reason: 'incomodo_o_dolor',
    assessment,
    preferences: acceptedPrefs,
    sessions,
  });

  const updatedTargetDay = updatedPlan.days.find((d) => d.id === targetDay.id)!;
  const updatedOtherDay = updatedPlan.days.find((d) => d.id === otherDay.id)!;

  // Targeted slot replaced cleanly
  assert.equal(updatedTargetDay.exercises[slotToReplaceIdx].exerciseId, replacement.id);
  // Neighboring slot in same day untouched
  assert.deepEqual(updatedTargetDay.exercises[0], untouchedSlot0);
  // Other day completely untouched
  assert.equal(JSON.stringify(updatedOtherDay), otherDaySnapshotBefore);
  // Session history untouched
  assert.equal(JSON.stringify(sessions), sessionsSnapshotBefore);

  // Preferences learned & history recorded
  assert.ok(updatedPreferences.temporaryDiscomfortIds.includes(oldEx.id));
  assert.ok(updatedPreferences.acceptedExerciseIds.includes(replacement.id));
  assert.equal(updatedPreferences.substitutionHistory.length, 1);
  assert.equal(updatedPreferences.substitutionHistory[0].fromExerciseId, oldEx.id);
  assert.equal(updatedPreferences.substitutionHistory[0].toExerciseId, replacement.id);
});

test('generatePersonalizedPlan learns from rejected and accepted exercise preferences', () => {
  const { assessment, sessions } = createDemoSeedState();
  const basePlan = generatePersonalizedPlan(assessment, sessions);
  const targetDay = basePlan.days.find((d) => !d.isRestDay)!;
  const rejectedId = targetDay.exercises[1].exerciseId;

  const prefs = {
    ...createDefaultExercisePreferenceState(),
    rejectedExerciseIds: [rejectedId],
  };

  const regenerated = generatePersonalizedPlan(assessment, sessions, 1.0, prefs);
  const regeneratedIds = regenerated.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
  assert.equal(regeneratedIds.includes(rejectedId), false);
});
