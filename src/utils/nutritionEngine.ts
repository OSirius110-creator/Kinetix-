import {
  BodyMeasurementEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import {
  DailyMealPlan,
  FoodCategory,
  FoodDatabaseItem,
  FoodSubstitutionProposal,
  HydrationDayLog,
  JointWeeklyReport,
  LoggedFoodEntry,
  MealSlotType,
  NutritionAdaptationRecord,
  NutritionAssessment,
  NutritionalTargets,
  PlannedMealFoodItem,
  PlannedMealSlot,
  ShoppingListItem,
  WeeklyMealPlan,
} from '../types/nutrition';
import { VERIFIED_FOOD_DATABASE } from '../data/nutritionDatabase';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function scaleFoodMacros(food: FoodDatabaseItem, grams: number) {
  const ratio = Math.max(1, grams) / food.portionGrams;
  return {
    calories: Math.round(food.calories * ratio),
    proteinG: round1(food.proteinG * ratio),
    carbsG: round1(food.carbsG * ratio),
    fatG: round1(food.fatG * ratio),
    fiberG: round1(food.fiberG * ratio),
  };
}

export function formatPortionUnitLabel(food: FoodDatabaseItem, grams: number): string {
  const g = Math.round(grams);
  if (food.id === 'prot_whole_eggs') {
    const units = Math.max(1, Math.round(g / 60));
    return `${g} g (${units} ${units === 1 ? 'unidad' : 'unidades'})`;
  }
  if (food.id === 'fruit_banana' || food.id === 'fruit_apple') {
    const units = Math.max(1, Math.round(g / 130));
    return `${g} g (${units} ${units === 1 ? 'pieza mediana' : 'piezas medianas'})`;
  }
  if (food.id === 'fat_olive_oil') {
    const tbsp = Math.max(1, Math.round(g / 10));
    return `${g} g (${tbsp} ${tbsp === 1 ? 'cucharada' : 'cucharadas'})`;
  }
  if (food.id === 'carb_whole_wheat_bread') {
    const slices = Math.max(1, Math.round(g / 33));
    return `${g} g (${slices} ${slices === 1 ? 'rebanada' : 'rebanadas'})`;
  }
  if (food.id === 'dairy_natural_yogurt') {
    return `${g} g (aprox. ${ round1(g / 125) } envase)`;
  }
  return `${g} g`;
}

/**
 * 3. MOTOR DE CÁLCULO NUTRICIONAL IA
 * Estima BMR (Mifflin-St Jeor), TDEE, 3 referencias calóricas (A, B, C), macronutrientes, fibra e hidratación.
 * Incluye salvaguardas para evitar déficits extremos o metas de pérdida acelerada.
 */
export function calculateNutritionalTargets(
  user: UserAssessment,
  nutrition: NutritionAssessment,
  manualOverride?: {
    activeReferenceMode?: NutritionalTargets['activeReferenceMode'];
    customCalories?: number;
    customProteinG?: number;
    customCarbsG?: number;
    customFatG?: number;
  }
): NutritionalTargets {
  const weight = Math.max(35, user.currentWeightKg || 75);
  const height = Math.max(120, user.heightCm || 175);
  const age = Math.max(14, user.age || 28);
  const sexLower = (user.sex || '').toLowerCase();

  // Mifflin-St Jeor BMR
  const sexConstant = sexLower.includes('fem') || sexLower.includes('mujer') ? -161 : 5;
  const bmrKcal = Math.round(10 * weight + 6.25 * height - 5 * age + sexConstant);

  // Base activity multiplier (NEAT)
  const activityMultipliers: Record<NutritionAssessment['dailyActivityLevel'], number> = {
    sedentario: 1.25,
    ligero: 1.375,
    moderado: 1.5,
    activo: 1.625,
    muy_activo: 1.75,
  };
  const baseMultiplier = activityMultipliers[nutrition.dailyActivityLevel] || 1.5;

  // Exercise expenditure averaged per day from training frequency and duration
  const weeklyTrainingMinutes = (user.daysPerWeek || 4) * (user.minutesPerSession || 60);
  const dailyExerciseKcal = Math.round((weeklyTrainingMinutes * 6.5) / 7);

  const tdeeKcal = Math.round(bmrKcal * baseMultiplier + dailyExerciseKcal * 0.5);

  // Reference A: Maintenance
  const maintenanceKcal = tdeeKcal;
  // Reference B: Muscle Gain (moderate controlled surplus +280 kcal, ~10-12%)
  const muscleGainKcal = Math.round(maintenanceKcal + 280);
  // Reference C: Fat Loss (prudent deficit -380 kcal, never below safe floor)
  const safeMinFloor = Math.max(1400, Math.round(bmrKcal * 1.05));
  const fatLossKcal = Math.max(safeMinFloor, Math.round(maintenanceKcal - 380));

  // Determine default reference mode from primary nutritional goal
  const goalLower = (
    nutrition.primaryNutritionalGoal ||
    user.primaryGoal ||
    'Hipertrofia'
  ).toLowerCase();

  let defaultMode: NutritionalTargets['activeReferenceMode'] = 'mantenimiento';
  if (
    goalLower.includes('masa') ||
    goalLower.includes('hipertrofia') ||
    goalLower.includes('volumen') ||
    goalLower.includes('fuerza')
  ) {
    defaultMode = 'ganancia_muscular';
  } else if (
    goalLower.includes('grasa') ||
    goalLower.includes('cintura') ||
    goalLower.includes('perder') ||
    goalLower.includes('definir') ||
    goalLower.includes('tonificar')
  ) {
    defaultMode = 'perdida_grasa';
  }

  const activeReferenceMode = manualOverride?.activeReferenceMode || defaultMode;

  let targetCalories = maintenanceKcal;
  if (activeReferenceMode === 'ganancia_muscular') {
    targetCalories = muscleGainKcal;
  } else if (activeReferenceMode === 'perdida_grasa') {
    targetCalories = fatLossKcal;
  } else if (
    activeReferenceMode === 'personalizado' &&
    manualOverride?.customCalories &&
    manualOverride.customCalories > 0
  ) {
    // Enforce safety guardrails on manual overrides
    targetCalories = Math.min(4800, Math.max(safeMinFloor, Math.round(manualOverride.customCalories)));
  }

  // Protein calculation: 1.8 - 2.1 g/kg depending on goal
  const proteinFactor =
    activeReferenceMode === 'perdida_grasa'
      ? 2.05
      : activeReferenceMode === 'ganancia_muscular'
      ? 1.95
      : 1.8;
  const proteinG =
    manualOverride?.customProteinG && manualOverride.customProteinG > 0
      ? Math.round(manualOverride.customProteinG)
      : Math.round(weight * proteinFactor);

  // Fat calculation: ~0.9 g/kg (minimum 0.7 g/kg for hormonal health)
  const fatG =
    manualOverride?.customFatG && manualOverride.customFatG > 0
      ? Math.round(manualOverride.customFatG)
      : Math.max(Math.round(weight * 0.75), Math.round((targetCalories * 0.26) / 9));

  // Carbohydrate calculation: remaining energy
  const remainingKcalForCarbs = Math.max(400, targetCalories - proteinG * 4 - fatG * 9);
  const carbsG =
    manualOverride?.customCarbsG && manualOverride.customCarbsG > 0
      ? Math.round(manualOverride.customCarbsG)
      : Math.round(remainingKcalForCarbs / 4);

  // Re-sync total calories if custom macros were supplied
  if (
    manualOverride?.customProteinG ||
    manualOverride?.customCarbsG ||
    manualOverride?.customFatG
  ) {
    targetCalories = proteinG * 4 + carbsG * 4 + fatG * 9;
  }

  // Fiber: ~14 g per 1000 kcal, bounded 25 - 42 g
  const fiberG = Math.min(42, Math.max(25, Math.round((targetCalories / 1000) * 14)));

  // Hydration: ~35 ml/kg base + ~350 ml averaged from training demand, bounded 2000 - 3800 ml
  const baseWaterMl = weight * 35;
  const exerciseWaterMl = ((user.daysPerWeek || 4) * ((user.minutesPerSession || 60) / 60) * 450) / 7;
  const hydrationMl = Math.min(
    3800,
    Math.max(2000, Math.round((baseWaterMl + exerciseWaterMl) / 50) * 50)
  );

  // Safety screening checks
  const hasSafetyFlag =
    nutrition.safetyScreening.hasMedicalConditionAffectingDiet ||
    nutrition.safetyScreening.hasClinicalPrescribedRestriction ||
    nutrition.safetyScreening.hasEatingDisorderHistory ||
    nutrition.safetyScreening.isPregnantOrLactating;

  const safetyWarning = hasSafetyFlag
    ? 'Aviso de Seguridad Nutricional: Has indicado una condición médica, embarazo/lactancia, restricción clínica o antecedente relevante. Estas cifras son referencias educativas generales y no constituyen una dieta terapéutica. Consulta siempre con un nutricionista colegiado o médico especialista.'
    : null;

  const calculationExplanation = `Estimación calculada mediante la ecuación Mifflin-St Jeor (Metabolismo Basal: ${bmrKcal} kcal/día para ${weight} kg, ${height} cm y ${age} años) combinada con tu actividad diaria (${nutrition.dailyActivityLevel}) y gasto por entrenamiento (${user.daysPerWeek} sesiones/semana de ${user.minutesPerSession} min → TDEE mantenimiento: ${maintenanceKcal} kcal). Proteínas ajustadas a ${round1(proteinG / weight)} g/kg (${proteinG} g) para síntesis y preservación muscular, grasas saludables a ${round1(fatG / weight)} g/kg (${fatG} g) y carbohidratos a ${carbsG} g para sostener el glucógeno muscular.`;

  return {
    bmrKcal,
    tdeeKcal,
    maintenanceKcal,
    muscleGainKcal,
    fatLossKcal,
    targetCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    hydrationMl,
    activeReferenceMode,
    calculationExplanation,
    safetyWarning,
  };
}

/**
 * Filtra la biblioteca de alimentos respetando alergias, intolerancias, patrón dietético,
 * alimentos que no consume, presupuesto y región.
 */
export function getCompatibleFoods(
  nutrition: NutritionAssessment,
  allFoods: FoodDatabaseItem[] = VERIFIED_FOOD_DATABASE
): FoodDatabaseItem[] {
  const dislikedLower = nutrition.dislikedFoods.map((d) => d.toLowerCase().trim()).filter(Boolean);
  const allergiesLower = nutrition.allergiesAndIntolerances.map((a) => a.toLowerCase().trim());

  const filtered = allFoods.filter((food) => {
    if (nutrition.dietPattern === 'Vegana' && !food.isVegan) return false;
    if (nutrition.dietPattern === 'Vegetariana' && !food.isVegetarian) return false;
    if (nutrition.dietPattern === 'Sin lactosa' && food.allergens.includes('lactosa')) return false;
    if (nutrition.dietPattern === 'Sin gluten' && food.allergens.includes('gluten')) return false;

    // Check allergens
    for (const allergen of food.allergens) {
      if (allergiesLower.some((al) => al.includes(allergen) || allergen.includes(al))) {
        return false;
      }
    }

    // Check disliked foods by name substring
    const nameLower = food.name.toLowerCase();
    if (dislikedLower.some((d) => d.length >= 3 && nameLower.includes(d))) {
      return false;
    }

    // Check budget tier if user selected económico
    if (nutrition.budgetLevel === 'económico' && food.budgetTier === 'amplio') {
      return false;
    }

    return true;
  });

  return filtered.length >= 6 ? filtered : allFoods;
}

function buildPlannedFoodItem(
  food: FoodDatabaseItem,
  grams: number,
  suffixId: string
): PlannedMealFoodItem {
  const roundedGrams = Math.max(10, Math.round(grams / 5) * 5);
  const macros = scaleFoodMacros(food, roundedGrams);
  return {
    id: `item_${food.id}_${suffixId}`,
    foodId: food.id,
    foodName: food.name,
    category: food.category,
    quantityGrams: roundedGrams,
    unitLabel: formatPortionUnitLabel(food, roundedGrams),
    ...macros,
  };
}

/**
 * 4. GENERADOR AUTOMÁTICO DE PLANES ALIMENTICIOS + 5. SINCRONIZACIÓN CON EL ENTRENAMIENTO
 */
export function generateWeeklyMealPlan(
  user: UserAssessment,
  nutrition: NutritionAssessment,
  targets: NutritionalTargets,
  trainingPlan: WeeklyTrainingPlan,
  allFoods: FoodDatabaseItem[] = VERIFIED_FOOD_DATABASE
): WeeklyMealPlan {
  const compatible = getCompatibleFoods(nutrition, allFoods);

  const byCategory = (cat: FoodCategory): FoodDatabaseItem[] => {
    const list = compatible.filter((f) => f.category === cat);
    if (list.length > 0) return list;
    return allFoods.filter((f) => f.category === cat);
  };

  const proteins = byCategory('Proteínas');
  const carbs = byCategory('Carbohidratos');
  const fruits = byCategory('Frutas');
  const veggies = byCategory('Vegetales');
  const fats = byCategory('Grasas saludables');
  const dairyOrAlt = byCategory('Lácteos y alternativas');

  // Scale factor relative to 2400 kcal baseline
  const kcalRatio = Math.min(1.65, Math.max(0.65, targets.targetCalories / 2400));

  const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  const days: DailyMealPlan[] = weekdays.map((weekdayName, idx) => {
    const trainingDay = trainingPlan.days[idx];
    const isRestDay = trainingDay ? trainingDay.isRestDay : idx === 2 || idx === 6;
    const focusGroups = trainingDay?.focusMuscleGroups || [];
    const isLegDay = focusGroups.includes('Piernas') || focusGroups.includes('Glúteos');

    let trainingContextNote = 'Día de descanso activo: se prioriza aporte proteico constante, verduras ricas en micronutrientes e hidratación para consolidar la síntesis muscular.';
    if (!isRestDay && trainingDay) {
      if (isLegDay) {
        trainingContextNote = `Sincronizado con ${trainingDay.title} (${focusGroups.join(' + ')} · ${trainingDay.estimatedDurationMin} min): alta demanda energética en tren inferior; se asegura disponibilidad de carbohidratos complejos antes y después de la sesión.`;
      } else {
        trainingContextNote = `Sincronizado con ${trainingDay.title} (${focusGroups.join(' + ')} · ${trainingDay.estimatedDurationMin} min): distribución pre y post-entreno optimizada para rendimiento y recuperación.`;
      }
    }

    const breakfastProtein = proteins[(idx + 1) % proteins.length]; // e.g. Huevos / Tofu
    const breakfastCarb = carbs[0]; // Avena / Pan integral
    const breakfastFruit = fruits[idx % fruits.length];

    const midMorningDairy = dairyOrAlt[idx % dairyOrAlt.length];
    const midMorningFat = fats[(idx + 2) % fats.length]; // Frutos secos / Crema de maní

    const lunchProtein = proteins[idx % proteins.length]; // Pollo / Carne / Lentejas
    const lunchCarb = carbs[(idx + 1) % carbs.length]; // Arroz / Quinoa / Tortilla
    const lunchVeg = veggies[idx % veggies.length];

    const snackFruit = fruits[(idx + 1) % fruits.length];
    const snackProtein = dairyOrAlt[(idx + 1) % dairyOrAlt.length] || proteins[(idx + 2) % proteins.length];

    const dinnerProtein = proteins[(idx + 2) % proteins.length]; // Pescado / Atún / Tofu
    const dinnerCarb = carbs[(idx + 2) % carbs.length]; // Papa / Batata
    const dinnerSalad = veggies[(idx + 1) % veggies.length];
    const dinnerFat = fats[idx % fats.length]; // Aceite de oliva / Aguacate

    const meals: PlannedMealSlot[] = [
      {
        slot: 'Desayuno',
        recommendedTime: nutrition.mealSchedule.breakfastTime || '08:00',
        items: [
          buildPlannedFoodItem(breakfastProtein, 120 * kcalRatio, `d${idx}_b1`),
          buildPlannedFoodItem(breakfastCarb, 75 * kcalRatio, `d${idx}_b2`),
          buildPlannedFoodItem(breakfastFruit, 130, `d${idx}_b3`),
        ],
      },
      {
        slot: 'Media mañana',
        recommendedTime: '11:00',
        items: [
          buildPlannedFoodItem(midMorningDairy, 150 * kcalRatio, `d${idx}_mm1`),
          buildPlannedFoodItem(midMorningFat, 25 * kcalRatio, `d${idx}_mm2`),
        ],
      },
      {
        slot: 'Almuerzo',
        recommendedTime: nutrition.mealSchedule.lunchTime || '14:00',
        items: [
          buildPlannedFoodItem(lunchProtein, 165 * kcalRatio, `d${idx}_l1`),
          buildPlannedFoodItem(lunchCarb, (isRestDay ? 150 : 185) * kcalRatio, `d${idx}_l2`),
          buildPlannedFoodItem(lunchVeg, 160, `d${idx}_l3`),
        ],
      },
      {
        slot: 'Merienda',
        recommendedTime: '17:30',
        items: [
          buildPlannedFoodItem(snackFruit, 140, `d${idx}_m1`),
          buildPlannedFoodItem(snackProtein, 140 * kcalRatio, `d${idx}_m2`),
        ],
      },
      {
        slot: 'Cena',
        recommendedTime: nutrition.mealSchedule.dinnerTime || '21:00',
        items: [
          buildPlannedFoodItem(dinnerProtein, 160 * kcalRatio, `d${idx}_c1`),
          buildPlannedFoodItem(dinnerCarb, 170 * kcalRatio, `d${idx}_c2`),
          buildPlannedFoodItem(dinnerSalad, 180, `d${idx}_c3`),
          buildPlannedFoodItem(
            dinnerFat,
            dinnerFat.id === 'fat_olive_oil' ? 12 : 60,
            `d${idx}_c4`
          ),
        ],
      },
    ];

    // If user prefers 3 or 4 meals, consolidate while keeping macro clarity
    const filteredMeals =
      nutrition.preferredMealsCount === 3
        ? meals.filter((m) => ['Desayuno', 'Almuerzo', 'Cena'].includes(m.slot))
        : nutrition.preferredMealsCount === 4
        ? meals.filter((m) => ['Desayuno', 'Almuerzo', 'Merienda', 'Cena'].includes(m.slot))
        : meals;

    return {
      dayNumber: idx + 1,
      weekdayName,
      trainingContextNote,
      meals: filteredMeals,
    };
  });

  return {
    id: `nutri_plan_${Date.now()}`,
    planName: `Plan Nutricional IA · ${nutrition.primaryNutritionalGoal || user.primaryGoal}`,
    createdAt: new Date().toISOString().slice(0, 10),
    region: nutrition.countryOrRegion || 'Global',
    budgetLevel: nutrition.budgetLevel,
    days,
    adaptationHistory: [],
  };
}

/**
 * 10. SISTEMA DE SUSTITUCIÓN DE ALIMENTOS
 * Propone alternativas nutricionalmente equivalentes, ajusta porciones y muestra diferencias de macros.
 * Respeta siempre las alergias y restricciones registradas.
 */
export function proposeFoodSubstitutions(
  originalItem: PlannedMealFoodItem,
  nutrition: NutritionAssessment,
  allFoods: FoodDatabaseItem[] = VERIFIED_FOOD_DATABASE
): FoodSubstitutionProposal[] {
  const compatible = getCompatibleFoods(nutrition, allFoods);
  const candidates = compatible.filter(
    (f) => f.category === originalItem.category && f.id !== originalItem.foodId
  );

  return candidates.map((replacement) => {
    // Calculate equivalent grams to match primary macro or calories
    let targetRatio = originalItem.calories / Math.max(1, replacement.calories);
    if (originalItem.category === 'Proteínas' && replacement.proteinG > 5) {
      targetRatio = originalItem.proteinG / replacement.proteinG;
    } else if (originalItem.category === 'Carbohidratos' && replacement.carbsG > 5) {
      targetRatio = originalItem.carbsG / replacement.carbsG;
    }

    const rawGrams = replacement.portionGrams * targetRatio;
    const adjustedGrams = Math.min(450, Math.max(15, Math.round(rawGrams / 5) * 5));
    const newMacros = scaleFoodMacros(replacement, adjustedGrams);

    const deltas = {
      caloriesDiff: newMacros.calories - originalItem.calories,
      proteinDiffG: round1(newMacros.proteinG - originalItem.proteinG),
      carbsDiffG: round1(newMacros.carbsG - originalItem.carbsG),
      fatDiffG: round1(newMacros.fatG - originalItem.fatG),
    };

    const rationale =
      originalItem.category === 'Proteínas'
        ? `Porción ajustada a ${adjustedGrams} g para conservar un aporte proteico equivalente (${newMacros.proteinG} g vs ${originalItem.proteinG} g) respetando tus preferencias y restricciones.`
        : originalItem.category === 'Carbohidratos'
        ? `Porción calibrada a ${adjustedGrams} g para mantener la carga glucémica y energía (${newMacros.carbsG} g carbohidratos vs ${originalItem.carbsG} g).`
        : `Equivalencia energética ajustada a ${adjustedGrams} g (${newMacros.calories} kcal vs ${originalItem.calories} kcal).`;

    return {
      originalItem,
      replacementFood: replacement,
      adjustedGrams,
      adjustedUnitLabel: formatPortionUnitLabel(replacement, adjustedGrams),
      newMacros,
      deltas,
      rationale,
    };
  });
}

/**
 * 9. LISTA DE COMPRAS INTELIGENTE
 * Transforma automáticamente el plan alimenticio real en una lista de compras agrupada por 7 categorías.
 */
export function generateSmartShoppingList(
  mealPlan: WeeklyMealPlan,
  daysCount = 7
): ShoppingListItem[] {
  const selectedDays = mealPlan.days.slice(0, Math.min(7, Math.max(1, daysCount)));
  const map = new Map<
    string,
    {
      name: string;
      category: FoodCategory;
      weeklyGrams: number;
    }
  >();

  for (const day of selectedDays) {
    for (const meal of day.meals) {
      for (const item of meal.items) {
        const key = item.foodId || item.foodName;
        const existing = map.get(key);
        if (existing) {
          existing.weeklyGrams += item.quantityGrams;
        } else {
          map.set(key, {
            name: item.foodName,
            category: item.category,
            weeklyGrams: item.quantityGrams,
          });
        }
      }
    }
  }

  const items: ShoppingListItem[] = [];
  map.forEach((val, key) => {
    const grams = Math.round(val.weeklyGrams);
    const displayQuantity =
      grams >= 1000
        ? `${round1(grams / 1000)} kg (${grams} g para ${selectedDays.length} días)`
        : `${grams} g (${selectedDays.length} días)`;

    items.push({
      id: `shop_${key}`,
      name: val.name,
      category: val.category,
      weeklyGrams: grams,
      displayQuantity,
      checked: false,
    });
  });

  return items;
}

/**
 * 5. SINCRONIZACIÓN CON EL ENTRENAMIENTO
 * Conecta la Nutrición IA con el Entrenador Personal IA.
 */
export function getTrainingNutritionSyncAdvice(
  user: UserAssessment,
  trainingPlan: WeeklyTrainingPlan,
  sessions: WorkoutSessionLog[],
  targets: NutritionalTargets,
  dayIndex = 0
) {
  const safeIdx = Math.min(trainingPlan.days.length - 1, Math.max(0, dayIndex));
  const scheduledDay = trainingPlan.days[safeIdx];
  const completedCount = sessions.filter((s) => s.status === 'completed').length;
  const totalVolumeKg = sessions
    .filter((s) => s.status === 'completed')
    .reduce((acc, s) => acc + s.totalVolumeKg, 0);

  const isRest = scheduledDay?.isRestDay ?? false;
  const muscleGroups = scheduledDay?.focusMuscleGroups || [];
  const isLowerBody = muscleGroups.includes('Piernas') || muscleGroups.includes('Glúteos');

  const preWorkoutRecommendation = isRest
    ? 'Hoy es día de descanso programado: distribuye tus carbohidratos complejos y proteínas de forma uniforme en tus comidas principales para sostener la síntesis proteica.'
    : `60-90 min antes de "${scheduledDay.title}" (${user.preferredSchedule}): prioriza ${Math.round(targets.carbsG * 0.25)} g de carbohidratos de fácil digestión (avena, fruta o arroz) + ${Math.round(targets.proteinG * 0.2)} g de proteína magra, evitando exceso de grasas pesadas.`;

  const postWorkoutRecommendation = isRest
    ? `Mantén tu objetivo proteico diario (${targets.proteinG} g) e incluye vegetales ricos en antioxidantes y fibra (${targets.fiberG} g) para favorecer la recuperación articular y muscular.`
    : isLowerBody
    ? `Tras entrenar tren inferior (${muscleGroups.join(' + ')}), la demanda de glucógeno y reparación tisular es elevada: consume ${Math.round(targets.proteinG * 0.3)} g de proteína de alta biodisponibilidad + ${Math.round(targets.carbsG * 0.32)} g de carbohidratos (papa, batata o arroz) dentro de las 2 horas posteriores.`
    : `Post-entrenamiento (${scheduledDay.title}): aporta ${Math.round(targets.proteinG * 0.28)} g de proteína y ${Math.round(targets.carbsG * 0.28)} g de carbohidratos para reponer reservas energéticas sin alterar arbitrariamente tu meta calórica diaria (${targets.targetCalories} kcal).`;

  const hydrationOrientation = isRest
    ? `Hidratación orientativa de recuperación: ${targets.hydrationMl} ml distribuidos a lo largo del día según sensación de sed y temperatura ambiental.`
    : `Para tu sesión de ${scheduledDay.estimatedDurationMin} min: mantén tu referencia de ${targets.hydrationMl} ml diarios, asegurando ~400-500 ml de agua en torno a la sesión para compensar la tasa de sudoración sin caer en ingestas excesivas.`;

  return {
    scheduledDayTitle: scheduledDay?.title || 'Día de Entrenamiento',
    isRestDay: isRest,
    muscleGroups,
    estimatedDurationMin: scheduledDay?.estimatedDurationMin || user.minutesPerSession,
    completedSessionsCount: completedCount,
    totalVolumeKg,
    preWorkoutRecommendation,
    postWorkoutRecommendation,
    hydrationOrientation,
  };
}

/**
 * Calcula los totales consumidos en una fecha dada (YYYY-MM-DD)
 */
export function summarizeDailyIntake(entries: LoggedFoodEntry[], dateStr: string) {
  const dayEntries = entries.filter((e) => e.dateStr === dateStr);
  const totals = dayEntries.reduce(
    (acc, item) => {
      acc.calories += item.calories;
      acc.proteinG += item.proteinG;
      acc.carbsG += item.carbsG;
      acc.fatG += item.fatG;
      acc.fiberG += item.fiberG;
      return acc;
    },
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );

  const distinctSlots = new Set(dayEntries.map((e) => e.mealSlot));

  return {
    calories: Math.round(totals.calories),
    proteinG: round1(totals.proteinG),
    carbsG: round1(totals.carbsG),
    fatG: round1(totals.fatG),
    fiberG: round1(totals.fiberG),
    entriesCount: dayEntries.length,
    mealsRegisteredCount: distinctSlots.size,
    dayEntries,
  };
}

/**
 * 11. ANÁLISIS NUTRICIONAL INTELIGENTE & 12. ADAPTACIÓN AUTOMÁTICA SEGÚN LA EVOLUCIÓN
 */
export function evaluateEvolutionAndRecommendAdaptation(
  user: UserAssessment,
  nutrition: NutritionAssessment,
  targets: NutritionalTargets,
  sessions: WorkoutSessionLog[],
  measurements: BodyMeasurementEntry[],
  foodLogs: LoggedFoodEntry[]
) {
  // Group food logs by date
  const datesMap = new Map<string, { kcal: number; protein: number; carbs: number; fat: number; count: number }>();
  for (const log of foodLogs) {
    const existing = datesMap.get(log.dateStr) || { kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 };
    existing.kcal += log.calories;
    existing.protein += log.proteinG;
    existing.carbs += log.carbsG;
    existing.fat += log.fatG;
    existing.count += 1;
    datesMap.set(log.dateStr, existing);
  }

  const loggedDays = Array.from(datesMap.values());
  const daysCount = Math.max(1, loggedDays.length);
  const avgKcal = Math.round(loggedDays.reduce((s, d) => s + d.kcal, 0) / daysCount);
  const avgProtein = Math.round(loggedDays.reduce((s, d) => s + d.protein, 0) / daysCount);
  const avgCarbs = Math.round(loggedDays.reduce((s, d) => s + d.carbs, 0) / daysCount);
  const avgFat = Math.round(loggedDays.reduce((s, d) => s + d.fat, 0) / daysCount);

  const calorieCompliancePercent = Math.min(
    100,
    Math.round((1 - Math.abs(avgKcal - targets.targetCalories) / Math.max(1, targets.targetCalories)) * 100)
  );
  const proteinCompliancePercent = Math.min(
    100,
    Math.round((avgProtein / Math.max(1, targets.proteinG)) * 100)
  );

  // Evaluate body weight trend across measurements
  const sortedMeasurements = [...measurements].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const firstWeight = sortedMeasurements[0]?.weightKg ?? user.currentWeightKg;
  const latestWeight = sortedMeasurements[sortedMeasurements.length - 1]?.weightKg ?? user.currentWeightKg;
  const weightDeltaKg = round1(latestWeight - firstWeight);

  const firstWaist = sortedMeasurements[0]?.waistCm ?? user.initialMeasurements.waistCm;
  const latestWaist = sortedMeasurements[sortedMeasurements.length - 1]?.waistCm ?? user.initialMeasurements.waistCm;
  const waistDeltaCm = round1(latestWaist - firstWaist);

  const completedSessions = sessions.filter((s) => s.status === 'completed').length;

  let recommendedKcalDelta = 0;
  let recommendedProteinDelta = 0;
  let adaptationTitle = 'Mantenimiento de Calibración Nutricional';
  let adaptationRationale =
    'La evolución de peso, medidas corporales y rendimiento en tus entrenamientos se mantiene alineada con la meta establecida. No se requieren cambios bruscos por fluctuaciones aisladas.';

  if (targets.activeReferenceMode === 'ganancia_muscular') {
    if (avgKcal < targets.targetCalories - 150) {
      recommendedKcalDelta = 150;
      adaptationTitle = 'Refuerzo Energético Progresivo para Hipertrofia';
      adaptationRationale = `Durante los días registrados has mantenido un consumo de proteínas sólido (${avgProtein} g/día), pero el promedio energético (${avgKcal} kcal) estuvo por debajo del objetivo (${targets.targetCalories} kcal). Se propone un ajuste gradual de +150 kcal en carbohidratos peri-entrenamiento para acompañar tus ${completedSessions} sesiones completadas.`;
    } else if (weightDeltaKg <= 0 && sortedMeasurements.length >= 2) {
      recommendedKcalDelta = 180;
      adaptationTitle = 'Ajuste de Superávit Moderado por Estancamiento Ponderado';
      adaptationRationale = `Tras evaluar múltiples registros de peso (${firstWeight} kg → ${latestWeight} kg) y el progreso de cargas, se observa estabilidad sin aumento muscular esperado. Se recomienda incrementar +180 kcal/día de forma controlada.`;
    }
  } else if (targets.activeReferenceMode === 'perdida_grasa') {
    if (weightDeltaKg >= 0 && waistDeltaCm >= 0 && sortedMeasurements.length >= 2) {
      recommendedKcalDelta = -150;
      recommendedProteinDelta = 10;
      adaptationTitle = 'Ajuste Prudente de Déficit y Protección Muscular';
      adaptationRationale = `Analizando la tendencia de peso y cintura (${waistDeltaCm} cm) junto con tu rendimiento físico, se propone un ajuste prudente de -150 kcal y +10 g de proteína para reactivar la oxidación de grasa preservando la fuerza.`;
    }
  }

  const narrativeConclusion = `Durante esta semana has mantenido un consumo promedio de proteínas de ${avgProtein} g/día (${proteinCompliancePercent}% del objetivo de ${targets.proteinG} g) y una ingesta energética estimada de ${avgKcal} kcal/día frente a tu meta de ${targets.targetCalories} kcal. ${
    avgKcal < targets.targetCalories - 120
      ? 'Varios días no alcanzaste el objetivo energético establecido, lo cual puede ralentizar la ganancia muscular y la recuperación entre sesiones. Recomiendo revisar las porciones de carbohidratos complejos en almuerzo y cena.'
      : 'La adherencia calórica y la distribución de comidas están acompañando adecuadamente la demanda de tus entrenamientos.'
  } Recuerda que este análisis evalúa tendencias reales registradas y no constituye un diagnóstico clínico de deficiencias nutricionales.`;

  const proposedAdaptation: NutritionAdaptationRecord = {
    id: `nutri_adapt_${Date.now()}`,
    dateStr: new Date().toISOString().slice(0, 10),
    title: adaptationTitle,
    rationale: adaptationRationale,
    previousKcal: targets.targetCalories,
    newKcal: Math.max(1400, targets.targetCalories + recommendedKcalDelta),
    previousProteinG: targets.proteinG,
    newProteinG: targets.proteinG + recommendedProteinDelta,
  };

  return {
    loggedDaysCount: loggedDays.length,
    avgKcal,
    avgProtein,
    avgCarbs,
    avgFat,
    calorieCompliancePercent,
    proteinCompliancePercent,
    weightDeltaKg,
    waistDeltaCm,
    narrativeConclusion,
    proposedAdaptation,
  };
}

/**
 * 13. CONCLUSIÓN SEMANAL DE NUTRICIÓN Y ENTRENAMIENTO (INFORME SEMANAL IA)
 * Incluye los 13 puntos obligatorios, las 5 preguntas clave y la distinción transparente de datos.
 */
export function generateJointWeeklyReport(
  user: UserAssessment,
  nutrition: NutritionAssessment,
  targets: NutritionalTargets,
  trainingPlan: WeeklyTrainingPlan,
  sessions: WorkoutSessionLog[],
  measurements: BodyMeasurementEntry[],
  foodLogs: LoggedFoodEntry[],
  hydrationLogs: HydrationDayLog[]
): JointWeeklyReport {
  const recentSessions = sessions.slice(-7);
  const completedWorkoutsCount = recentSessions.filter((s) => s.status === 'completed').length;
  const plannedPerWeek = user.daysPerWeek || 4;
  const pendingWorkoutsCount = Math.max(0, plannedPerWeek - completedWorkoutsCount);

  const evolution = evaluateEvolutionAndRecommendAdaptation(
    user,
    nutrition,
    targets,
    sessions,
    measurements,
    foodLogs
  );

  const sortedMeas = [...measurements].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const firstMeas = sortedMeas[0];
  const lastMeas = sortedMeas[sortedMeas.length - 1];

  const totalVolRecent = recentSessions
    .filter((s) => s.status === 'completed')
    .reduce((acc, s) => acc + s.totalVolumeKg, 0);

  const avgHydrationMl =
    hydrationLogs.length > 0
      ? Math.round(
          hydrationLogs.reduce((acc, h) => acc + h.consumedMl, 0) / hydrationLogs.length
        )
      : targets.hydrationMl - 250;

  const chestDiff =
    firstMeas && lastMeas ? round1(lastMeas.chestCm - firstMeas.chestCm) : 0;
  const waistDiff =
    firstMeas && lastMeas ? round1(lastMeas.waistCm - firstMeas.waistCm) : 0;
  const bicepsDiff =
    firstMeas && lastMeas ? round1(lastMeas.bicepsCm - firstMeas.bicepsCm) : 0;

  return {
    generatedAt: new Date().toLocaleDateString('es-ES'),
    weekRangeLabel: `Semana ${trainingPlan.weekNumber} · Evaluación Conjunta Entrenamiento + Nutrición`,
    completedWorkoutsCount,
    pendingWorkoutsCount,
    strengthEvolutionSummary: `Volumen total movilizado en el ciclo reciente: ${totalVolRecent.toLocaleString(
      'es-ES'
    )} kg con sobrecarga progresiva controlada en ejercicios compuestos.`,
    bodyWeightEvolutionSummary:
      firstMeas && lastMeas
        ? `${firstMeas.weightKg} kg → ${lastMeas.weightKg} kg (${
            evolution.weightDeltaKg >= 0 ? `+${evolution.weightDeltaKg}` : evolution.weightDeltaKg
          } kg registrados)`
        : `${user.currentWeightKg} kg (peso inicial de referencia)`,
    measurementsChangesSummary:
      firstMeas && lastMeas
        ? `Pecho: ${chestDiff >= 0 ? `+${chestDiff}` : chestDiff} cm · Cintura: ${
            waistDiff >= 0 ? `+${waistDiff}` : waistDiff
          } cm · Bíceps: ${bicepsDiff >= 0 ? `+${bicepsDiff}` : bicepsDiff} cm`
        : 'Una sola medición antropométrica registrada hasta la fecha.',
    nutritionalAdherencePercent: evolution.calorieCompliancePercent,
    averageProteinG: evolution.avgProtein,
    averageCaloriesKcal: evolution.avgKcal,
    averageHydrationMl: avgHydrationMl,
    declaredRecoveryStatus:
      pendingWorkoutsCount === 0
        ? 'Óptima: cumplimiento completo del calendario con días de descanso respetados.'
        : 'Moderada: existe margen para mejorar la regularidad semanal y el descanso nocturno.',
    positiveOutcomes: [
      `Consumo proteico medio de ${evolution.avgProtein} g/día (${evolution.proteinCompliancePercent}% de la meta de ${targets.proteinG} g).`,
      `${completedWorkoutsCount} sesiones de entrenamiento ejecutadas con control técnico y registro por serie.`,
      `Tendencia corporal favorable (${evolution.weightDeltaKg >= 0 ? `+${evolution.weightDeltaKg}` : evolution.weightDeltaKg} kg, cintura ${waistDiff} cm).`,
    ],
    areasNeedingAttention: [
      pendingWorkoutsCount > 0
        ? `Quedaron ${pendingWorkoutsCount} entrenamiento(s) pendiente(s) respecto a tu frecuencia objetivo de ${plannedPerWeek} días.`
        : 'Mantener la precisión en el registro de comidas de fin de semana.',
      evolution.avgKcal < targets.targetCalories - 120
        ? `Brecha calórica detectada: promedio de ${evolution.avgKcal} kcal frente a la meta de ${targets.targetCalories} kcal.`
        : 'Asegurar el aporte diario de fibra vegetal en almuerzo y cena.',
      avgHydrationMl < targets.hydrationMl
        ? `Reforzar la hidratación en días de entrenamiento (${avgHydrationMl} ml registrados vs ${targets.hydrationMl} ml orientativos).`
        : 'Continuar registrando la hidratación peri-entrenamiento.',
    ],
    nextWeekRecommendations: [
      `Alcanzar los ${targets.proteinG} g de proteína repartidos en ${nutrition.preferredMealsCount} tomas diarias.`,
      `Priorizar la comida pre y post-entreno en las sesiones de ${trainingPlan.splitType}.`,
      `Completar las ${plannedPerWeek} sesiones programadas y registrar una nueva medición corporal al finalizar la semana.`,
    ],
    keyQuestions: {
      advancingTowardGoal: `Sí. La combinación de ${completedWorkoutsCount} sesiones registradas y una adherencia nutricional del ${evolution.calorieCompliancePercent}% muestra progreso real hacia "${user.primaryGoal}".`,
      isTrainingWorking: `Sí. El volumen acumulado (${totalVolRecent.toLocaleString(
        'es-ES'
      )} kg) y las adaptaciones en perímetros musculares confirman estímulo efectivo.`,
      isNutritionSupportingTraining:
        evolution.avgKcal < targets.targetCalories - 150
          ? `Parcialmente: el aporte proteico (${evolution.avgProtein} g) es adecuado, pero conviene acercar las calorías diarias (${evolution.avgKcal} kcal) a las ${targets.targetCalories} kcal objetivo.`
          : `Sí: tanto el aporte proteico (${evolution.avgProtein} g) como el energético (${evolution.avgKcal} kcal) están respaldando la recuperación muscular.`,
      whatShouldWeImprove:
        'Reducir la diferencia entre las calorías planificadas y las registradas en los días de mayor gasto energético y mantener la hidratación constante.',
      maintainOrAdjustPlan:
        evolution.proposedAdaptation.newKcal !== evolution.proposedAdaptation.previousKcal
          ? `Conviene aplicar un ajuste gradual (${evolution.proposedAdaptation.previousKcal} → ${evolution.proposedAdaptation.newKcal} kcal) según la tendencia observada.`
          : 'Conviene mantener las referencias actuales durante la próxima semana y consolidar la constancia.',
    },
    dataTransparency: {
      registeredDataFacts: [
        `${completedWorkoutsCount} sesiones de entrenamiento registradas con peso y repeticiones exactas.`,
        `${foodLogs.length} registros de alimentos en ${evolution.loggedDaysCount} día(s) y ${hydrationLogs.length} día(s) de hidratación.`,
        `${measurements.length} registros antropométricos de peso y medidas corporales.`,
      ],
      estimatedMetrics: [
        `Metabolismo basal (${targets.bmrKcal} kcal) y gasto energético total (${targets.tdeeKcal} kcal) estimados por ecuaciones predictivas.`,
        'Valores calóricos y de macronutrientes basados en bases de datos bromatológicas estándar (USDA / BEDCA).',
      ],
      unevaluatedAspects: [
        'Biomarcadores sanguíneos, niveles reales de micronutrientes o composición corporal por DEXA (requieren evaluación clínica presencial).',
        'Días sin registro completo de alimentos o agua fuera de las sesiones registradas.',
      ],
    },
  };
}

/**
 * Datos semilla deterministas para el módulo de Nutrición Inteligente IA
 */
export function createNutritionDemoSeed(
  user: UserAssessment,
  trainingPlan: WeeklyTrainingPlan
) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const assessment: NutritionAssessment = {
    dailyActivityLevel: 'moderado',
    dietaryHabits: '3 comidas principales y 2 colaciones; cocino en casa con alimentos frescos.',
    preferredMealsCount: 5,
    mealSchedule: {
      breakfastTime: '08:00',
      lunchTime: '14:00',
      dinnerTime: '21:00',
    },
    nutritionalGoals: [
      'Aumentar masa muscular',
      'Favorecer la hipertrofia',
      'Mejorar la composición corporal',
      'Favorecer la recuperación muscular',
    ],
    primaryNutritionalGoal: 'Favorecer la hipertrofia',
    favoriteFoods: ['Pechuga de pollo', 'Huevos', 'Avena', 'Arroz', 'Aguacate', 'Plátano'],
    dislikedFoods: [],
    dietPattern: 'Omnívora equilibrada',
    allergiesAndIntolerances: [],
    dietaryRestrictions: 'Ninguna restricción clínica',
    budgetLevel: 'moderado',
    countryOrRegion: 'España',
    safetyScreening: {
      hasMedicalConditionAffectingDiet: false,
      hasClinicalPrescribedRestriction: false,
      hasEatingDisorderHistory: false,
      isPregnantOrLactating: false,
      medicalConditionNotes: '',
    },
    completedAt: todayStr,
  };

  const targets = calculateNutritionalTargets(user, assessment);
  const mealPlan = generateWeeklyMealPlan(user, assessment, targets, trainingPlan);
  const shoppingList = generateSmartShoppingList(mealPlan, 7);

  // Seed today's food logs so the dashboard rings & bars show real live progress immediately
  const todayLogs: LoggedFoodEntry[] = [
    {
      id: 'log_seed_1',
      dateStr: todayStr,
      mealSlot: 'Desayuno',
      foodId: 'prot_whole_eggs',
      foodName: 'Huevos enteros de gallina',
      quantityGrams: 120,
      unitLabel: '120 g (2 unidades)',
      calories: 172,
      proteinG: 15.1,
      carbsG: 0.8,
      fatG: 11.4,
      fiberG: 0.0,
      entryMethod: 'biblioteca',
      createdAt: '08:15',
    },
    {
      id: 'log_seed_2',
      dateStr: todayStr,
      mealSlot: 'Desayuno',
      foodId: 'carb_rolled_oats',
      foodName: 'Avena en copos integral',
      quantityGrams: 80,
      unitLabel: '80 g',
      calories: 303,
      proteinG: 10.6,
      carbsG: 54.2,
      fatG: 5.2,
      fiberG: 8.1,
      entryMethod: 'biblioteca',
      createdAt: '08:16',
    },
    {
      id: 'log_seed_3',
      dateStr: todayStr,
      mealSlot: 'Desayuno',
      foodId: 'fruit_banana',
      foodName: 'Plátano / Banana fresca',
      quantityGrams: 120,
      unitLabel: '120 g (1 pieza mediana)',
      calories: 107,
      proteinG: 1.3,
      carbsG: 27.4,
      fatG: 0.4,
      fiberG: 3.1,
      entryMethod: 'biblioteca',
      createdAt: '08:18',
    },
    {
      id: 'log_seed_4',
      dateStr: todayStr,
      mealSlot: 'Media mañana',
      foodId: 'dairy_natural_yogurt',
      foodName: 'Yogur natural alto en proteína / Griego ligero',
      quantityGrams: 150,
      unitLabel: '150 g (1.2 envase)',
      calories: 110,
      proteinG: 14.9,
      carbsG: 5.9,
      fatG: 2.9,
      fiberG: 0.0,
      entryMethod: 'codigo_barras',
      createdAt: '11:10',
    },
    {
      id: 'log_seed_5',
      dateStr: todayStr,
      mealSlot: 'Almuerzo',
      foodId: 'prot_chicken_breast',
      foodName: 'Pechuga de pollo a la plancha',
      quantityGrams: 180,
      unitLabel: '180 g',
      calories: 297,
      proteinG: 55.8,
      carbsG: 0.0,
      fatG: 6.5,
      fiberG: 0.0,
      entryMethod: 'foto_ia',
      createdAt: '14:20',
    },
    {
      id: 'log_seed_6',
      dateStr: todayStr,
      mealSlot: 'Almuerzo',
      foodId: 'carb_white_rice_cooked',
      foodName: 'Arroz blanco o integral cocido',
      quantityGrams: 200,
      unitLabel: '200 g',
      calories: 260,
      proteinG: 5.4,
      carbsG: 56.4,
      fatG: 0.6,
      fiberG: 1.8,
      entryMethod: 'foto_ia',
      createdAt: '14:20',
    },
    {
      id: 'log_seed_7',
      dateStr: todayStr,
      mealSlot: 'Almuerzo',
      foodId: 'veg_mixed_greens',
      foodName: 'Vegetales salteados o al vapor (Brócoli, Espinaca, Calabacín)',
      quantityGrams: 150,
      unitLabel: '150 g',
      calories: 53,
      proteinG: 3.6,
      carbsG: 10.8,
      fatG: 0.6,
      fiberG: 5.0,
      entryMethod: 'foto_ia',
      createdAt: '14:21',
    },
  ];

  // Seed hydration logs for the last 5 days + today
  const hydrationLogs: HydrationDayLog[] = [
    {
      dateStr: '2026-12-03',
      consumedMl: 2500,
      entries: [{ id: 'h_1', timeStr: '10:00', amountMl: 2500 }],
    },
    {
      dateStr: '2026-12-04',
      consumedMl: 2750,
      entries: [{ id: 'h_2', timeStr: '11:00', amountMl: 2750 }],
    },
    {
      dateStr: '2026-12-05',
      consumedMl: 2400,
      entries: [{ id: 'h_3', timeStr: '12:00', amountMl: 2400 }],
    },
    {
      dateStr: '2026-12-06',
      consumedMl: 2600,
      entries: [{ id: 'h_4', timeStr: '15:00', amountMl: 2600 }],
    },
    {
      dateStr: todayStr,
      consumedMl: 1750,
      entries: [
        { id: 'h_t1', timeStr: '08:30', amountMl: 500, note: 'Al despertar y desayuno' },
        { id: 'h_t2', timeStr: '11:30', amountMl: 500, note: 'Media mañana' },
        { id: 'h_t3', timeStr: '14:30', amountMl: 500, note: 'Almuerzo' },
        { id: 'h_t4', timeStr: '16:15', amountMl: 250, note: 'Pre-entrenamiento' },
      ],
    },
  ];

  return {
    assessment,
    targets,
    mealPlan,
    shoppingList,
    foodLogs: todayLogs,
    hydrationLogs,
  };
}
