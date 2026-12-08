import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSeedState } from './trainingEngine';
import {
  calculateNutritionalTargets,
  createNutritionDemoSeed,
  generateJointWeeklyReport,
  generateSmartShoppingList,
  generateWeeklyMealPlan,
  proposeFoodSubstitutions,
  summarizeDailyIntake,
} from './nutritionEngine';

test('calculateNutritionalTargets computes BMR, TDEE, and three safe calorie references (A, B, C)', () => {
  const { assessment: userAssessment, plan: trainingPlan } = createDemoSeedState();
  const { assessment: nutritionAssessment } = createNutritionDemoSeed(userAssessment, trainingPlan);

  const targets = calculateNutritionalTargets(userAssessment, nutritionAssessment);

  assert.ok(targets.bmrKcal >= 1500 && targets.bmrKcal <= 2200, 'BMR in expected range');
  assert.equal(targets.maintenanceKcal, targets.tdeeKcal, 'Reference A matches TDEE');
  assert.ok(targets.muscleGainKcal > targets.maintenanceKcal, 'Reference B is moderate surplus');
  assert.ok(targets.fatLossKcal < targets.maintenanceKcal, 'Reference C is prudent deficit');
  assert.ok(targets.fatLossKcal >= 1400, 'Fat loss floor never drops to extreme unsafe deficit');
  assert.ok(targets.proteinG >= 120, 'Protein target supports hypertrophy');
  assert.ok(targets.hydrationMl >= 2000 && targets.hydrationMl <= 3800, 'Hydration is safe');
});

test('generateWeeklyMealPlan respects allergen exclusions and generates 7 synchronized days', () => {
  const { assessment: userAssessment, plan: trainingPlan } = createDemoSeedState();
  const { assessment: baseNutrition } = createNutritionDemoSeed(userAssessment, trainingPlan);

  const restrictedNutrition = {
    ...baseNutrition,
    allergiesAndIntolerances: ['lactosa', 'pescado'],
    dislikedFoods: ['Salmón'],
  };

  const targets = calculateNutritionalTargets(userAssessment, restrictedNutrition);
  const mealPlan = generateWeeklyMealPlan(
    userAssessment,
    restrictedNutrition,
    targets,
    trainingPlan
  );

  assert.equal(mealPlan.days.length, 7, 'Creates 7 daily meal plans (Lunes-Domingo)');
  for (const day of mealPlan.days) {
    assert.ok(day.trainingContextNote.length > 10, 'Each day has training sync context');
    for (const meal of day.meals) {
      for (const item of meal.items) {
        assert.ok(
          !item.foodName.toLowerCase().includes('yogur') &&
            !item.foodName.toLowerCase().includes('pescado') &&
            !item.foodName.toLowerCase().includes('atún'),
          `Excluded allergen should not appear: ${item.foodName}`
        );
      }
    }
  }
});

test('proposeFoodSubstitutions and generateSmartShoppingList calculate accurate quantities', () => {
  const { assessment: userAssessment, plan: trainingPlan, sessions, measurements } =
    createDemoSeedState();
  const seed = createNutritionDemoSeed(userAssessment, trainingPlan);

  const firstItem = seed.mealPlan.days[0].meals[2].items[0]; // Almuerzo protein
  const proposals = proposeFoodSubstitutions(firstItem, seed.assessment);

  assert.ok(proposals.length >= 2, 'Returns multiple valid protein substitutions');
  assert.ok(proposals[0].adjustedGrams >= 15, 'Adjusted portion grams are positive');

  const shoppingList = generateSmartShoppingList(seed.mealPlan, 7);
  assert.ok(shoppingList.length >= 6, 'Aggregates weekly ingredients across categories');

  const todaySummary = summarizeDailyIntake(
    seed.foodLogs,
    new Date().toISOString().slice(0, 10)
  );
  assert.ok(todaySummary.calories > 800, 'Seed logs have realistic calorie total');
  assert.ok(todaySummary.proteinG > 60, 'Seed logs have realistic protein total');

  const report = generateJointWeeklyReport(
    userAssessment,
    seed.assessment,
    seed.targets,
    trainingPlan,
    sessions,
    measurements,
    seed.foodLogs,
    seed.hydrationLogs
  );
  assert.equal(report.completedWorkoutsCount, 6, 'Joint weekly report reflects completed workouts');
  assert.ok(report.keyQuestions.advancingTowardGoal.length > 10, 'Answers 5 key questions');
  assert.ok(report.dataTransparency.registeredDataFacts.length >= 2, 'Separates facts vs estimates');
});
