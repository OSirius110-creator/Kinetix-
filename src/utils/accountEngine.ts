import {
  BodyMeasurementEntry,
  ExercisePreferenceState,
  NotificationPreferences,
  ProgressPhotoEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import { createDefaultExercisePreferenceState } from './substitutionEngine';
import {
  FoodDatabaseItem,
  HydrationDayLog,
  LoggedFoodEntry,
  NutritionAssessment,
  NutritionNotificationPreferences,
  NutritionalTargets,
  ShoppingListItem,
  WeeklyMealPlan,
} from '../types/nutrition';
import { generatePersonalizedPlan } from './trainingEngine';
import {
  calculateNutritionalTargets,
  generateSmartShoppingList,
  generateWeeklyMealPlan,
} from './nutritionEngine';

export const AFFECTED_ACCOUNT_DATA_CATEGORIES: string[] = [
  'Datos personales',
  'Perfil físico',
  'Peso y altura registrados',
  'Objetivos',
  'Planes de entrenamiento',
  'Historial de ejercicios',
  'Pesos y repeticiones',
  'Fotografías de progreso',
  'Medidas corporales',
  'Historial nutricional',
  'Preferencias',
  'Configuraciones',
  'Información personalizada de la IA',
];

export const ACCOUNT_BASE_STORAGE_KEYS = {
  ACTIVE_ACCOUNT: 'kinetix_active_account_meta_v1',
  HAS_COMPLETED_ASSESSMENT: 'kinetix_has_completed_assessment_v1',
  ASSESSMENT: 'kinetix_assessment_v1',
  PLAN: 'kinetix_plan_v1',
  SESSIONS: 'kinetix_sessions_v1',
  MEASUREMENTS: 'kinetix_measurements_v1',
  PHOTOS: 'kinetix_photos_v1',
  NOTIFICATIONS: 'kinetix_notifications_v1',
  AVATAR: 'kinetix_avatar_v1',
  NUTRITION_ASSESSMENT: 'kinetix_nutrition_assessment_v1',
  NUTRITION_TARGETS: 'kinetix_nutrition_targets_v1',
  MEAL_PLAN: 'kinetix_meal_plan_v1',
  FOOD_LOGS: 'kinetix_food_logs_v1',
  HYDRATION_LOGS: 'kinetix_hydration_logs_v1',
  SHOPPING_LIST: 'kinetix_shopping_list_v1',
  CUSTOM_FOODS: 'kinetix_custom_foods_v1',
  NUTRITION_NOTIFICATIONS: 'kinetix_nutrition_notifications_v1',
  EXERCISE_PREFERENCES: 'kinetix_exercise_preferences_v1',
} as const;

export interface ActiveAccountMeta {
  userId: string;
  name: string;
  email: string;
  authMethod: 'email_password' | 'google' | 'local';
  createdAt: string;
}

export interface RegistrationInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface BlankAccountState {
  userId: string;
  name: string;
  email: string;
  hasCompletedOnboarding: boolean;
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  measurements: BodyMeasurementEntry[];
  photos: ProgressPhotoEntry[];
  notificationPrefs: NotificationPreferences;
  avatarUrl: string;
  nutritionAssessment: NutritionAssessment;
  nutritionalTargets: NutritionalTargets;
  mealPlan: WeeklyMealPlan;
  foodLogs: LoggedFoodEntry[];
  hydrationLogs: HydrationDayLog[];
  shoppingList: ShoppingListItem[];
  customFoods: FoodDatabaseItem[];
  nutritionNotifPrefs: NutritionNotificationPreferences;
  exercisePreferences: ExercisePreferenceState;
}

const DEFAULT_BLANK_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: false,
  permissionStatus: 'default',
  trainingTime: '18:30',
  notificationDays: ['Lunes', 'Martes', 'Jueves', 'Viernes'],
  frequency: 'dias_entrenamiento',
  categories: {
    workoutReminder: true,
    nextSessionAlert: true,
    restDayReminder: true,
    pendingSessionAlert: true,
    measurementsReminder: true,
    progressPhotoReminder: true,
    weeklySummary: true,
    motivationalMessages: true,
    goalReachedAlerts: true,
  },
};

const DEFAULT_BLANK_NUTRITION_NOTIF_PREFS: NutritionNotificationPreferences = {
  enabled: false,
  frequency: 'diaria',
  breakfastTime: '08:00',
  lunchTime: '14:00',
  dinnerTime: '20:30',
  hydrationIntervalHours: 2,
  mealPrepDay: 'Domingo',
  categories: {
    breakfastReminder: true,
    lunchReminder: true,
    dinnerReminder: true,
    hydrationReminder: true,
    foodLogReminder: true,
    weeklyEvaluationAlert: true,
    mealPrepReminder: true,
  },
};

export function validateRegistrationInput(input: RegistrationInput): ValidationResult {
  const trimmedName = (input.name ?? '').trim();
  const trimmedEmail = (input.email ?? '').trim().toLowerCase();
  const password = input.password ?? '';
  const confirmPassword = input.confirmPassword ?? '';

  if (trimmedName.length < 2) {
    return { valid: false, error: 'Ingresa tu nombre completo (mínimo 2 caracteres).' };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmedEmail)) {
    return { valid: false, error: 'Ingresa una dirección de correo electrónico válida.' };
  }

  if (password.length < 8) {
    return { valid: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
  }

  if (password !== confirmPassword) {
    return { valid: false, error: 'La confirmación de contraseña no coincide.' };
  }

  return { valid: true };
}

export function validateDeletionVerification(params: {
  authMethod: 'email_password' | 'google' | 'local';
  passwordInput: string;
  confirmationPhrase: string;
}): ValidationResult {
  const normalizedPhrase = (params.confirmationPhrase ?? '').trim().toUpperCase();
  if (normalizedPhrase !== 'ELIMINAR') {
    return {
      valid: false,
      error: 'Escribe la palabra ELIMINAR para confirmar la eliminación definitiva.',
    };
  }

  if (params.authMethod === 'email_password' && (params.passwordInput ?? '').length < 1) {
    return {
      valid: false,
      error: 'Ingresa tu contraseña actual para verificar tu identidad.',
    };
  }

  return { valid: true };
}

export function createBlankAccountState(
  userId: string,
  name: string,
  email: string
): BlankAccountState {
  const cleanName = name.trim() || 'Nuevo Atleta';
  const todayStr = new Date().toISOString().slice(0, 10);

  const blankAssessment: UserAssessment = {
    name: cleanName,
    age: 28,
    sex: 'Prefiero no especificar',
    heightCm: 175,
    currentWeightKg: 74,
    targetWeightKg: 74,
    experienceLevel: 'principiante',
    monthsWithoutTraining: 0,
    currentFitnessLevel: 'moderado',
    initialMeasurements: {
      chestCm: 96,
      waistCm: 80,
      shouldersCm: 112,
      bicepsCm: 33,
      forearmsCm: 27,
      thighsCm: 54,
      calvesCm: 37,
      glutesCm: 96,
    },
    selectedGoals: ['Mejorar condición física general'],
    primaryGoal: 'Mejorar condición física general',
    daysPerWeek: 3,
    minutesPerSession: 45,
    preferredSchedule: 'tarde',
    restDays: ['Miércoles', 'Sábado', 'Domingo'],
    equipmentCategory: 'Gimnasio completo',
    availableEquipment: [
      'Mancuernas',
      'Barra olímpica',
      'Banco ajustable',
      'Poleas y máquinas',
    ],
    injuries: [],
    physicalDiscomforts: '',
    movementLimitations: '',
    excludedExercisesText: '',
    personalPreferences: '',
    safetyQuestions: {
      hasCardiovascularCondition: false,
      hasAcuteJointPain: false,
      hasRecentSurgery: false,
      medicalClearanceConfirmed: true,
    },
    completedAt: todayStr,
  };

  // Generate fresh initial plan with 0 prior sessions (no imported history)
  const blankSessions: WorkoutSessionLog[] = [];
  const blankPlan = generatePersonalizedPlan(blankAssessment, blankSessions);

  const blankNutritionAssessment: NutritionAssessment = {
    dailyActivityLevel: 'moderado',
    dietaryHabits: 'Alimentación general equilibrada',
    preferredMealsCount: 4,
    mealSchedule: {
      breakfastTime: '08:00',
      lunchTime: '14:00',
      dinnerTime: '20:30',
    },
    nutritionalGoals: ['Mejorar energía y rendimiento deportivo'],
    primaryNutritionalGoal: 'Mejorar energía y rendimiento deportivo',
    favoriteFoods: [],
    dislikedFoods: [],
    dietPattern: 'Omnívora equilibrada',
    allergiesAndIntolerances: [],
    dietaryRestrictions: '',
    budgetLevel: 'moderado',
    countryOrRegion: 'Global',
    safetyScreening: {
      hasMedicalConditionAffectingDiet: false,
      hasClinicalPrescribedRestriction: false,
      hasEatingDisorderHistory: false,
      isPregnantOrLactating: false,
      medicalConditionNotes: '',
    },
    completedAt: todayStr,
  };

  const blankTargets = calculateNutritionalTargets(blankAssessment, blankNutritionAssessment);
  const blankMealPlan = generateWeeklyMealPlan(
    blankAssessment,
    blankNutritionAssessment,
    blankTargets,
    blankPlan
  );
  const blankShoppingList = generateSmartShoppingList(blankMealPlan, 7);

  return {
    userId,
    name: cleanName,
    email: email.trim().toLowerCase(),
    hasCompletedOnboarding: false,
    assessment: blankAssessment,
    plan: blankPlan,
    sessions: [],
    measurements: [],
    photos: [],
    notificationPrefs: {
      ...DEFAULT_BLANK_NOTIFICATION_PREFS,
      categories: { ...DEFAULT_BLANK_NOTIFICATION_PREFS.categories },
    },
    avatarUrl: '/src/assets/images/athlete_avatar_profile_1796687331746.jpg',
    nutritionAssessment: blankNutritionAssessment,
    nutritionalTargets: blankTargets,
    mealPlan: blankMealPlan,
    foodLogs: [],
    hydrationLogs: [],
    shoppingList: blankShoppingList,
    customFoods: [],
    nutritionNotifPrefs: {
      ...DEFAULT_BLANK_NUTRITION_NOTIF_PREFS,
      categories: { ...DEFAULT_BLANK_NUTRITION_NOTIF_PREFS.categories },
    },
    exercisePreferences: createDefaultExercisePreferenceState(),
  };
}

export function getAccountScopedStorageKey(baseKey: string, userId?: string | null): string {
  if (!userId || userId === 'default_local') {
    return baseKey;
  }
  return `${baseKey}__${userId}`;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  length?: number;
}

export function purgeAccountStorageKeys(
  storage: StorageLike,
  userId?: string | null
): string[] {
  const removedKeys: string[] = [];
  const baseValues = Object.values(ACCOUNT_BASE_STORAGE_KEYS);

  for (const baseKey of baseValues) {
    if (storage.getItem(baseKey) !== null) {
      storage.removeItem(baseKey);
      removedKeys.push(baseKey);
    }
    if (userId) {
      const scoped = getAccountScopedStorageKey(baseKey, userId);
      if (storage.getItem(scoped) !== null) {
        storage.removeItem(scoped);
        removedKeys.push(scoped);
      }
    }
  }

  // Also scan for any residual keys prefixed with `kinetix_` for that userId
  if (typeof storage.length === 'number' && typeof storage.key === 'function') {
    const extraKeys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k) continue;
      if (
        (userId && k.endsWith(`__${userId}`)) ||
        (!userId && k.startsWith('kinetix_'))
      ) {
        extraKeys.push(k);
      }
    }
    for (const k of extraKeys) {
      storage.removeItem(k);
      if (!removedKeys.includes(k)) {
        removedKeys.push(k);
      }
    }
  }

  return removedKeys;
}
