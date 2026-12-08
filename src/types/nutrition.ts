export type MealSlotType =
  | 'Desayuno'
  | 'Media mañana'
  | 'Almuerzo'
  | 'Merienda'
  | 'Cena'
  | 'Otras comidas';

export type FoodCategory =
  | 'Proteínas'
  | 'Carbohidratos'
  | 'Frutas'
  | 'Vegetales'
  | 'Grasas saludables'
  | 'Lácteos y alternativas'
  | 'Otros productos';

export type DailyActivityLevel =
  | 'sedentario'
  | 'ligero'
  | 'moderado'
  | 'activo'
  | 'muy_activo';

export type DietPattern =
  | 'Omnívora equilibrada'
  | 'Vegetariana'
  | 'Vegana'
  | 'Sin lactosa'
  | 'Sin gluten'
  | 'Mediterránea / Regional';

export interface FoodDatabaseItem {
  id: string;
  name: string;
  category: FoodCategory;
  portionGrams: number;
  unitDescription: string; // e.g., '100 g cocido' o '2 unidades (120 g)'
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sourceDatabase: string; // e.g., 'USDA FoodData Central / BEDCA'
  regions: string[]; // e.g., ['Global', 'España', 'México', 'Argentina', 'Colombia', 'Chile']
  budgetTier: 'económico' | 'moderado' | 'amplio';
  allergens: string[]; // e.g., ['lactosa', 'huevo', 'frutos_secos', 'pescado', 'gluten', 'soja']
  isVegan: boolean;
  isVegetarian: boolean;
  barcode?: string;
  isCustom?: boolean;
}

export interface NutritionAssessment {
  // Additional fields complementing UserAssessment
  dailyActivityLevel: DailyActivityLevel;
  dietaryHabits: string;
  preferredMealsCount: 3 | 4 | 5 | 6;
  mealSchedule: {
    breakfastTime: string;
    lunchTime: string;
    dinnerTime: string;
  };
  nutritionalGoals: string[];
  primaryNutritionalGoal: string;
  favoriteFoods: string[];
  dislikedFoods: string[];
  dietPattern: DietPattern;
  allergiesAndIntolerances: string[];
  dietaryRestrictions: string;
  budgetLevel: 'económico' | 'moderado' | 'amplio';
  countryOrRegion: string;
  safetyScreening: {
    hasMedicalConditionAffectingDiet: boolean;
    hasClinicalPrescribedRestriction: boolean;
    hasEatingDisorderHistory: boolean;
    isPregnantOrLactating: boolean;
    medicalConditionNotes: string;
  };
  completedAt: string;
}

export interface NutritionalTargets {
  bmrKcal: number;
  tdeeKcal: number;
  maintenanceKcal: number;
  muscleGainKcal: number;
  fatLossKcal: number;
  targetCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  hydrationMl: number;
  activeReferenceMode: 'mantenimiento' | 'ganancia_muscular' | 'perdida_grasa' | 'personalizado';
  calculationExplanation: string;
  safetyWarning: string | null;
}

export interface PlannedMealFoodItem {
  id: string;
  foodId: string;
  foodName: string;
  category: FoodCategory;
  quantityGrams: number;
  unitLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface PlannedMealSlot {
  slot: MealSlotType;
  recommendedTime: string;
  items: PlannedMealFoodItem[];
}

export interface DailyMealPlan {
  dayNumber: number;
  weekdayName: string;
  trainingContextNote: string;
  meals: PlannedMealSlot[];
}

export interface NutritionAdaptationRecord {
  id: string;
  dateStr: string;
  title: string;
  rationale: string;
  previousKcal: number;
  newKcal: number;
  previousProteinG: number;
  newProteinG: number;
}

export interface WeeklyMealPlan {
  id: string;
  planName: string;
  createdAt: string;
  region: string;
  budgetLevel: string;
  days: DailyMealPlan[];
  adaptationHistory: NutritionAdaptationRecord[];
}

export interface LoggedFoodEntry {
  id: string;
  dateStr: string; // YYYY-MM-DD
  mealSlot: MealSlotType;
  foodId?: string;
  foodName: string;
  quantityGrams: number;
  unitLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  entryMethod: 'biblioteca' | 'busqueda' | 'manual' | 'codigo_barras' | 'foto_ia';
  createdAt: string;
}

export interface HydrationDayLog {
  dateStr: string; // YYYY-MM-DD
  consumedMl: number;
  entries: Array<{
    id: string;
    timeStr: string;
    amountMl: number;
    note?: string;
  }>;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  category: FoodCategory;
  weeklyGrams: number;
  displayQuantity: string;
  checked: boolean;
  isCustom?: boolean;
}

export interface FoodSubstitutionProposal {
  originalItem: PlannedMealFoodItem;
  replacementFood: FoodDatabaseItem;
  adjustedGrams: number;
  adjustedUnitLabel: string;
  newMacros: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  deltas: {
    caloriesDiff: number;
    proteinDiffG: number;
    carbsDiffG: number;
    fatDiffG: number;
  };
  rationale: string;
}

export interface NutritionNotificationPreferences {
  enabled: boolean;
  frequency: 'diaria' | 'dias_entrenamiento' | 'personalizada';
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
  hydrationIntervalHours: number;
  mealPrepDay: string;
  categories: {
    breakfastReminder: boolean;
    lunchReminder: boolean;
    dinnerReminder: boolean;
    hydrationReminder: boolean;
    foodLogReminder: boolean;
    weeklyEvaluationAlert: boolean;
    mealPrepReminder: boolean;
  };
}

export interface JointWeeklyReport {
  generatedAt: string;
  weekRangeLabel: string;
  // 13 Required points
  completedWorkoutsCount: number;
  pendingWorkoutsCount: number;
  strengthEvolutionSummary: string;
  bodyWeightEvolutionSummary: string;
  measurementsChangesSummary: string;
  nutritionalAdherencePercent: number;
  averageProteinG: number;
  averageCaloriesKcal: number;
  averageHydrationMl: number;
  declaredRecoveryStatus: string;
  positiveOutcomes: string[];
  areasNeedingAttention: string[];
  nextWeekRecommendations: string[];
  // 5 Required conclusion questions
  keyQuestions: {
    advancingTowardGoal: string;
    isTrainingWorking: string;
    isNutritionSupportingTraining: string;
    whatShouldWeImprove: string;
    maintainOrAdjustPlan: string;
  };
  // Distinction between registered data, estimations, and unevaluated aspects
  dataTransparency: {
    registeredDataFacts: string[];
    estimatedMetrics: string[];
    unevaluatedAspects: string[];
  };
}
