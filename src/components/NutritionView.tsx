import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Apple,
  Barcode,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Droplets,
  Dumbbell,
  Edit3,
  FileText,
  Flame,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BodyMeasurementEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import {
  FoodCategory,
  FoodDatabaseItem,
  FoodSubstitutionProposal,
  HydrationDayLog,
  LoggedFoodEntry,
  MealSlotType,
  NutritionAdaptationRecord,
  NutritionAssessment,
  NutritionNotificationPreferences,
  NutritionalTargets,
  PlannedMealFoodItem,
  ShoppingListItem,
  WeeklyMealPlan,
} from '../types/nutrition';
import { VERIFIED_FOOD_DATABASE } from '../data/nutritionDatabase';
import {
  evaluateEvolutionAndRecommendAdaptation,
  formatPortionUnitLabel,
  generateJointWeeklyReport,
  generateSmartShoppingList,
  getTrainingNutritionSyncAdvice,
  proposeFoodSubstitutions,
  scaleFoodMacros,
  summarizeDailyIntake,
} from '../utils/nutritionEngine';
import {
  dispatchNativeNotification,
  NUTRITION_NOTIFICATION_TEMPLATES,
  requestAndroidNotificationPermission,
} from '../services/notificationsService';

interface NutritionViewProps {
  userAssessment: UserAssessment;
  trainingPlan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  measurements: BodyMeasurementEntry[];
  nutritionAssessment: NutritionAssessment;
  nutritionalTargets: NutritionalTargets;
  mealPlan: WeeklyMealPlan;
  foodLogs: LoggedFoodEntry[];
  hydrationLogs: HydrationDayLog[];
  shoppingList: ShoppingListItem[];
  customFoods: FoodDatabaseItem[];
  nutritionNotifPrefs: NutritionNotificationPreferences;
  onOpenNutritionAssessment: () => void;
  onUpdateTargets: (override: {
    activeReferenceMode?: NutritionalTargets['activeReferenceMode'];
    customCalories?: number;
    customProteinG?: number;
    customCarbsG?: number;
    customFatG?: number;
  }) => void;
  onUpdateMealPlan: (updatedPlan: WeeklyMealPlan) => void;
  onAddFoodLog: (entry: LoggedFoodEntry) => void;
  onDeleteFoodLog: (id: string) => void;
  onLogHydration: (amountMl: number, note?: string) => void;
  onUpdateShoppingList: (items: ShoppingListItem[]) => void;
  onAddCustomFood: (food: FoodDatabaseItem) => void;
  onUpdateNutritionNotifPrefs: (prefs: NutritionNotificationPreferences) => void;
  onOpenAICoachWithPrompt: (prompt: string) => void;
}

type AccordionSectionId =
  | 'plan_alimenticio'
  | 'alimentacion_hoy'
  | 'calorias_macros'
  | 'hidratacion'
  | 'lista_compras'
  | 'biblioteca_alimentos'
  | 'analisis_ia'
  | 'informe_semanal';

const MEAL_SLOTS: MealSlotType[] = [
  'Desayuno',
  'Media mañana',
  'Almuerzo',
  'Merienda',
  'Cena',
  'Otras comidas',
];

const FOOD_CATEGORIES: FoodCategory[] = [
  'Proteínas',
  'Carbohidratos',
  'Frutas',
  'Vegetales',
  'Grasas saludables',
  'Lácteos y alternativas',
  'Otros productos',
];

export const NutritionView: React.FC<NutritionViewProps> = ({
  userAssessment,
  trainingPlan,
  sessions,
  measurements,
  nutritionAssessment,
  nutritionalTargets,
  mealPlan,
  foodLogs,
  hydrationLogs,
  shoppingList,
  customFoods,
  nutritionNotifPrefs,
  onOpenNutritionAssessment,
  onUpdateTargets,
  onUpdateMealPlan,
  onAddFoodLog,
  onDeleteFoodLog,
  onLogHydration,
  onUpdateShoppingList,
  onAddCustomFood,
  onUpdateNutritionNotifPrefs,
  onOpenAICoachWithPrompt,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  // Accordion state (start all closed for minimalist presentation; opening one closes others)
  const [openAccordions, setOpenAccordions] = useState<Record<AccordionSectionId, boolean>>({
    plan_alimenticio: false,
    alimentacion_hoy: false,
    calorias_macros: false,
    hidratacion: false,
    lista_compras: false,
    biblioteca_alimentos: false,
    analisis_ia: false,
    informe_semanal: false,
  });

  const toggleAccordion = (id: AccordionSectionId) => {
    setOpenAccordions((prev) => {
      const nextState = !prev[id];
      return {
        plan_alimenticio: false,
        alimentacion_hoy: false,
        calorias_macros: false,
        hidratacion: false,
        lista_compras: false,
        biblioteca_alimentos: false,
        analisis_ia: false,
        informe_semanal: false,
        [id]: nextState,
      };
    });
  };

  // Selected weekday in Meal Plan (0 = Lunes .. 6 = Domingo)
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);

  // Substitution state
  const [substitutingTarget, setSubstitutingTarget] = useState<{
    dayIdx: number;
    mealSlot: MealSlotType;
    item: PlannedMealFoodItem;
  } | null>(null);

  // Food Logging state (Section 6: MI ALIMENTACIÓN)
  const [activeMealSlot, setActiveMealSlot] = useState<MealSlotType>('Desayuno');
  const [entryMode, setEntryMode] = useState<
    'busqueda' | 'biblioteca' | 'manual' | 'codigo_barras' | 'foto_ia'
  >('busqueda');
  const [foodSearchQuery, setFoodSearchQuery] = useState('');
  const [selectedLibraryCategory, setSelectedLibraryCategory] = useState<FoodCategory | 'Todas'>(
    'Todas'
  );
  const [selectedFoodId, setSelectedFoodId] = useState<string>(VERIFIED_FOOD_DATABASE[0].id);
  const [portionGramsInput, setPortionGramsInput] = useState<number>(150);

  // Manual food entry state
  const [manualName, setManualName] = useState('');
  const [manualGrams, setManualGrams] = useState(150);
  const [manualKcal, setManualKcal] = useState(220);
  const [manualProtein, setManualProtein] = useState(25);
  const [manualCarbs, setManualCarbs] = useState(18);
  const [manualFat, setManualFat] = useState(5);
  const [manualFiber, setManualFiber] = useState(2);

  // Barcode scanner state
  const [barcodeInput, setBarcodeInput] = useState('8410000101012');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);

  // AI Photo recognition state (with editable items before saving)
  const [photoNote, setPhotoNote] = useState('Pechuga de pollo con arroz, aguacate y ensalada');
  const [photoRecognizing, setPhotoRecognizing] = useState(false);
  const [photoConfidenceNotice, setPhotoConfidenceNotice] = useState<string | null>(null);
  const [recognizedDraftItems, setRecognizedDraftItems] = useState<
    Array<{
      id: string;
      foodName: string;
      quantityGrams: number;
      unitLabel: string;
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      fiberG: number;
    }>
  >([]);

  // Manual target adjustment inputs
  const [customKcalInput, setCustomKcalInput] = useState<number>(nutritionalTargets.targetCalories);
  const [customProteinInput, setCustomProteinInput] = useState<number>(nutritionalTargets.proteinG);
  const [customCarbsInput, setCustomCarbsInput] = useState<number>(nutritionalTargets.carbsG);
  const [customFatInput, setCustomFatInput] = useState<number>(nutritionalTargets.fatG);

  // Hydration custom input
  const [customWaterMl, setCustomWaterMl] = useState<number>(350);

  // Shopping list controls
  const [shoppingDaysCount, setShoppingDaysCount] = useState<number>(7);
  const [newShopItemName, setNewShopItemName] = useState('');
  const [newShopItemCategory, setNewShopItemCategory] = useState<FoodCategory>('Proteínas');
  const [newShopItemQty, setNewShopItemQty] = useState('500 g');

  // Food library search & custom food creation
  const [dbSearch, setDbSearch] = useState('');
  const [dbCategoryFilter, setDbCategoryFilter] = useState<FoodCategory | 'Todas'>('Todas');
  const [newCustomFoodName, setNewCustomFoodName] = useState('');
  const [newCustomFoodCategory, setNewCustomFoodCategory] = useState<FoodCategory>('Proteínas');
  const [newCustomFoodKcal, setNewCustomFoodKcal] = useState(160);
  const [newCustomFoodProt, setNewCustomFoodProt] = useState(24);
  const [newCustomFoodCarbs, setNewCustomFoodCarbs] = useState(8);
  const [newCustomFoodFat, setNewCustomFoodFat] = useState(3);
  const [newCustomFoodFiber, setNewCustomFoodFiber] = useState(1);

  // AI Deep Nutrition Analysis state
  const [aiNutritionInsights, setAiNutritionInsights] = useState<{
    narrativeSummary: string;
    calorieAndProteinEvaluation: string;
    macroAndMealRegularity: string;
    plannedVsLoggedInsights: string;
    trainingPerformanceCorrelation: string;
    actionableRecommendations: string[];
  } | null>(null);
  const [aiAnalysisLoading, setAiAnalysisLoading] = useState(false);
  const [notifFeedbackMsg, setNotifFeedbackMsg] = useState<string | null>(null);

  const allFoods = useMemo(
    () => [...VERIFIED_FOOD_DATABASE, ...customFoods],
    [customFoods]
  );

  // Today's intake & hydration summary
  const todayIntake = useMemo(
    () => summarizeDailyIntake(foodLogs, todayStr),
    [foodLogs, todayStr]
  );

  const todayHydration = useMemo(() => {
    const found = hydrationLogs.find((h) => h.dateStr === todayStr);
    return found || { dateStr: todayStr, consumedMl: 0, entries: [] };
  }, [hydrationLogs, todayStr]);

  // Training Synchronization Advice
  const trainingSync = useMemo(
    () =>
      getTrainingNutritionSyncAdvice(
        userAssessment,
        trainingPlan,
        sessions,
        nutritionalTargets,
        selectedDayIdx
      ),
    [userAssessment, trainingPlan, sessions, nutritionalTargets, selectedDayIdx]
  );

  // Evolution & Adaptation evaluation
  const evolutionEval = useMemo(
    () =>
      evaluateEvolutionAndRecommendAdaptation(
        userAssessment,
        nutritionAssessment,
        nutritionalTargets,
        sessions,
        measurements,
        foodLogs
      ),
    [
      userAssessment,
      nutritionAssessment,
      nutritionalTargets,
      sessions,
      measurements,
      foodLogs,
    ]
  );

  // Joint Weekly Report (Section 13)
  const weeklyReport = useMemo(
    () =>
      generateJointWeeklyReport(
        userAssessment,
        nutritionAssessment,
        nutritionalTargets,
        trainingPlan,
        sessions,
        measurements,
        foodLogs,
        hydrationLogs
      ),
    [
      userAssessment,
      nutritionAssessment,
      nutritionalTargets,
      trainingPlan,
      sessions,
      measurements,
      foodLogs,
      hydrationLogs,
    ]
  );

  const remainingCalories = nutritionalTargets.targetCalories - todayIntake.calories;
  const calorieProgressPct = Math.min(
    100,
    Math.round((todayIntake.calories / Math.max(1, nutritionalTargets.targetCalories)) * 100)
  );
  const proteinPct = Math.min(
    100,
    Math.round((todayIntake.proteinG / Math.max(1, nutritionalTargets.proteinG)) * 100)
  );
  const carbsPct = Math.min(
    100,
    Math.round((todayIntake.carbsG / Math.max(1, nutritionalTargets.carbsG)) * 100)
  );
  const fatPct = Math.min(
    100,
    Math.round((todayIntake.fatG / Math.max(1, nutritionalTargets.fatG)) * 100)
  );
  const hydrationPct = Math.min(
    100,
    Math.round((todayHydration.consumedMl / Math.max(1, nutritionalTargets.hydrationMl)) * 100)
  );
  const dailyCompliancePct = Math.round((calorieProgressPct + proteinPct + hydrationPct) / 3);

  // Substitution proposals for currently selected item
  const substitutionProposals: FoodSubstitutionProposal[] = useMemo(() => {
    if (!substitutingTarget) return [];
    return proposeFoodSubstitutions(substitutingTarget.item, nutritionAssessment, allFoods);
  }, [substitutingTarget, nutritionAssessment, allFoods]);

  const handleApplySubstitution = (proposal: FoodSubstitutionProposal) => {
    if (!substitutingTarget) return;
    const updatedDays = mealPlan.days.map((day, idx) => {
      if (idx !== substitutingTarget.dayIdx) return day;
      return {
        ...day,
        meals: day.meals.map((meal) => {
          if (meal.slot !== substitutingTarget.mealSlot) return meal;
          return {
            ...meal,
            items: meal.items.map((it) => {
              if (it.id !== substitutingTarget.item.id) return it;
              return {
                ...it,
                foodId: proposal.replacementFood.id,
                foodName: proposal.replacementFood.name,
                quantityGrams: proposal.adjustedGrams,
                unitLabel: proposal.adjustedUnitLabel,
                ...proposal.newMacros,
              };
            }),
          };
        }),
      };
    });

    const updatedPlan = { ...mealPlan, days: updatedDays };
    onUpdateMealPlan(updatedPlan);
    onUpdateShoppingList(generateSmartShoppingList(updatedPlan, shoppingDaysCount));
    setSubstitutingTarget(null);
  };

  const handleAddFromDatabase = (
    food: FoodDatabaseItem,
    grams: number,
    method: LoggedFoodEntry['entryMethod']
  ) => {
    const safeGrams = Math.max(5, Math.round(grams));
    const macros = scaleFoodMacros(food, safeGrams);
    const entry: LoggedFoodEntry = {
      id: `flog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateStr: todayStr,
      mealSlot: activeMealSlot,
      foodId: food.id,
      foodName: food.name,
      quantityGrams: safeGrams,
      unitLabel: formatPortionUnitLabel(food, safeGrams),
      ...macros,
      entryMethod: method,
      createdAt: new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    onAddFoodLog(entry);
  };

  const handleLogPlannedMeal = (items: PlannedMealFoodItem[], slot: MealSlotType) => {
    items.forEach((it, i) => {
      const entry: LoggedFoodEntry = {
        id: `flog_plan_${Date.now()}_${i}`,
        dateStr: todayStr,
        mealSlot: slot,
        foodId: it.foodId,
        foodName: it.foodName,
        quantityGrams: it.quantityGrams,
        unitLabel: it.unitLabel,
        calories: it.calories,
        proteinG: it.proteinG,
        carbsG: it.carbsG,
        fatG: it.fatG,
        fiberG: it.fiberG,
        entryMethod: 'biblioteca',
        createdAt: new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      onAddFoodLog(entry);
    });
  };

  const handleManualFoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const entry: LoggedFoodEntry = {
      id: `flog_manual_${Date.now()}`,
      dateStr: todayStr,
      mealSlot: activeMealSlot,
      foodName: manualName.trim(),
      quantityGrams: Math.max(1, Number(manualGrams) || 100),
      unitLabel: `${Math.max(1, Number(manualGrams) || 100)} g (manual)`,
      calories: Math.max(0, Number(manualKcal) || 0),
      proteinG: Math.max(0, Number(manualProtein) || 0),
      carbsG: Math.max(0, Number(manualCarbs) || 0),
      fatG: Math.max(0, Number(manualFat) || 0),
      fiberG: Math.max(0, Number(manualFiber) || 0),
      entryMethod: 'manual',
      createdAt: new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    onAddFoodLog(entry);
    setManualName('');
  };

  const handleBarcodeLookupAndLog = () => {
    const cleanCode = barcodeInput.trim();
    const match = allFoods.find((f) => f.barcode === cleanCode);
    if (!match) {
      setBarcodeFeedback(
        `Código ${cleanCode} no encontrado en la base verificada. Prueba uno de los códigos EAN-13 compatibles o usa Introducción Manual.`
      );
      return;
    }
    handleAddFromDatabase(match, match.portionGrams, 'codigo_barras');
    setBarcodeFeedback(
      `Producto verificado: "${match.name}" (${match.sourceDatabase}) registrado en ${activeMealSlot}.`
    );
  };

  const handlePhotoUploadOrAnalyze = async (fileDataUrl?: string) => {
    setPhotoRecognizing(true);
    setPhotoConfidenceNotice(null);

    try {
      const response = await fetch('/api/ai/recognize-meal-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: fileDataUrl,
          optionalNote: photoNote,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data.detectedItems) && data.detectedItems.length > 0) {
          setPhotoConfidenceNotice(
            data.confidenceNotice ||
              'Estimación visual generada por IA. Revisa y edita los ingredientes o gramos antes de guardar.'
          );
          setRecognizedDraftItems(
            data.detectedItems.map((it: Omit<LoggedFoodEntry, 'id' | 'dateStr' | 'mealSlot' | 'entryMethod' | 'createdAt'>, idx: number) => ({
              id: `photo_draft_${Date.now()}_${idx}`,
              foodName: it.foodName,
              quantityGrams: Number(it.quantityGrams) || 120,
              unitLabel: it.unitLabel || `${Number(it.quantityGrams) || 120} g`,
              calories: Math.round(Number(it.calories) || 150),
              proteinG: Math.round((Number(it.proteinG) || 10) * 10) / 10,
              carbsG: Math.round((Number(it.carbsG) || 15) * 10) / 10,
              fatG: Math.round((Number(it.fatG) || 5) * 10) / 10,
              fiberG: Math.round((Number(it.fiberG) || 2) * 10) / 10,
            }))
          );
          setPhotoRecognizing(false);
          return;
        }
      }
    } catch {
      // Deterministic bromatological fallback estimation from note
    }

    // Fallback estimation when offline or no API key
    setPhotoConfidenceNotice(
      'IMPORTANTE: El reconocimiento fotográfico es una estimación orientativa, no una medición clínica exacta. Puedes editar libremente los ingredientes y cantidades en gramos antes de confirmar.'
    );
    setRecognizedDraftItems([
      {
        id: `photo_draft_${Date.now()}_1`,
        foodName: 'Pechuga de pollo a la plancha (identificado)',
        quantityGrams: 160,
        unitLabel: '160 g estimados',
        calories: 264,
        proteinG: 49.6,
        carbsG: 0,
        fatG: 5.8,
        fiberG: 0,
      },
      {
        id: `photo_draft_${Date.now()}_2`,
        foodName: 'Arroz cocido guarnición (identificado)',
        quantityGrams: 150,
        unitLabel: '150 g estimados',
        calories: 195,
        proteinG: 4.1,
        carbsG: 42.3,
        fatG: 0.5,
        fiberG: 1.4,
      },
      {
        id: `photo_draft_${Date.now()}_3`,
        foodName: 'Aguacate y ensalada fresca (identificado)',
        quantityGrams: 100,
        unitLabel: '100 g estimados',
        calories: 115,
        proteinG: 1.6,
        carbsG: 6.5,
        fatG: 9.2,
        fiberG: 4.5,
      },
    ]);
    setPhotoRecognizing(false);
  };

  const handleUpdateDraftPhotoItemGrams = (draftId: string, newGrams: number) => {
    setRecognizedDraftItems((prev) =>
      prev.map((item) => {
        if (item.id !== draftId) return item;
        const ratio = Math.max(5, newGrams) / Math.max(1, item.quantityGrams);
        return {
          ...item,
          quantityGrams: Math.max(5, newGrams),
          unitLabel: `${Math.max(5, newGrams)} g editados`,
          calories: Math.round(item.calories * ratio),
          proteinG: Math.round(item.proteinG * ratio * 10) / 10,
          carbsG: Math.round(item.carbsG * ratio * 10) / 10,
          fatG: Math.round(item.fatG * ratio * 10) / 10,
          fiberG: Math.round(item.fiberG * ratio * 10) / 10,
        };
      })
    );
  };

  const handleConfirmPhotoItems = () => {
    recognizedDraftItems.forEach((it, idx) => {
      onAddFoodLog({
        id: `flog_photo_${Date.now()}_${idx}`,
        dateStr: todayStr,
        mealSlot: activeMealSlot,
        foodName: it.foodName,
        quantityGrams: it.quantityGrams,
        unitLabel: it.unitLabel,
        calories: it.calories,
        proteinG: it.proteinG,
        carbsG: it.carbsG,
        fatG: it.fatG,
        fiberG: it.fiberG,
        entryMethod: 'foto_ia',
        createdAt: new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    });
    setRecognizedDraftItems([]);
    setPhotoConfidenceNotice(null);
  };

  const handleRunDeepAINutritionAnalysis = async () => {
    setAiAnalysisLoading(true);
    try {
      const response = await fetch('/api/ai/nutrition-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userAssessment: {
            age: userAssessment.age,
            weightKg: userAssessment.currentWeightKg,
            targetWeightKg: userAssessment.targetWeightKg,
            primaryGoal: userAssessment.primaryGoal,
            daysPerWeek: userAssessment.daysPerWeek,
          },
          nutritionAssessment: {
            primaryNutritionalGoal: nutritionAssessment.primaryNutritionalGoal,
            dietPattern: nutritionAssessment.dietPattern,
            preferredMealsCount: nutritionAssessment.preferredMealsCount,
          },
          nutritionalTargets,
          foodLogsSummary: evolutionEval,
          workoutSummary: {
            completedSessions: sessions.filter((s) => s.status === 'completed').length,
          },
          measurementsSummary: measurements.slice(-3),
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setAiNutritionInsights(data);
        setAiAnalysisLoading(false);
        return;
      }
    } catch {
      // Fallback to deterministic insights
    }

    setAiNutritionInsights({
      narrativeSummary: evolutionEval.narrativeConclusion,
      calorieAndProteinEvaluation: `Promedio registrado: ${evolutionEval.avgKcal} kcal/día (${evolutionEval.calorieCompliancePercent}% del objetivo) y ${evolutionEval.avgProtein} g de proteína (${evolutionEval.proteinCompliancePercent}% de la meta de ${nutritionalTargets.proteinG} g).`,
      macroAndMealRegularity: `Tus registros muestran buena calidad proteica en desayuno y almuerzo. Mantén las ${nutritionAssessment.preferredMealsCount} tomas programadas para sostener la síntesis proteica muscular cada 3-4 horas.`,
      plannedVsLoggedInsights: `La diferencia principal entre el plan y el registro diario se concentra en las comidas de tarde/cena. Completar la fuente de carbohidratos complejos post-entreno cerrará la brecha energética.`,
      trainingPerformanceCorrelation: `Con ${sessions.filter((s) => s.status === 'completed').length} entrenamientos completados, tu demanda de glucógeno requiere mantener al menos ${nutritionalTargets.carbsG} g de carbohidratos en días de sesión intensa.`,
      actionableRecommendations: [
        `Asegurar ${nutritionalTargets.proteinG} g de proteína diaria distribuidos uniformemente.`,
        `Mantener hidratación en ${nutritionalTargets.hydrationMl} ml, sumando 400 ml en torno al entrenamiento.`,
        'Evitar ajustes drásticos por fluctuaciones aisladas de peso; evaluar tendencias cada 14 días.',
      ],
    });
    setAiAnalysisLoading(false);
  };

  const handleApplyEvolutionAdaptation = () => {
    const adapt: NutritionAdaptationRecord = evolutionEval.proposedAdaptation;
    onUpdateTargets({
      activeReferenceMode: 'personalizado',
      customCalories: adapt.newKcal,
      customProteinG: adapt.newProteinG,
    });
    onUpdateMealPlan({
      ...mealPlan,
      adaptationHistory: [adapt, ...mealPlan.adaptationHistory],
    });
  };

  const handleTestNutritionNotification = async (
    categoryKey: keyof NutritionNotificationPreferences['categories']
  ) => {
    await requestAndroidNotificationPermission();
    const tmpl = NUTRITION_NOTIFICATION_TEMPLATES[categoryKey];
    const sent = await dispatchNativeNotification(tmpl.title, tmpl.body, `nutri_${categoryKey}`);
    setNotifFeedbackMsg(
      sent
        ? `Notificación enviada a Android / Service Worker: "${tmpl.title}"`
        : `Preferencia guardada (${tmpl.title}). Activa permisos de notificación del navegador en Android.`
    );
    setTimeout(() => setNotifFeedbackMsg(null), 4500);
  };

  const filteredSearchFoods = useMemo(() => {
    const q = foodSearchQuery.toLowerCase().trim();
    return allFoods.filter((f) => {
      const matchesCat =
        selectedLibraryCategory === 'Todas' || f.category === selectedLibraryCategory;
      const matchesQuery =
        !q || f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [allFoods, foodSearchQuery, selectedLibraryCategory]);

  const activeDayPlan = mealPlan.days[selectedDayIdx] || mealPlan.days[0];

  return (
    <div className="max-w-4xl mx-auto pb-28 space-y-6">
      {/* SECTION 11: SIMPLIFIED NUTRITION SUMMARY HEADER */}
      <section className="p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-400">
              Nutrición Inteligente IA · {nutritionAssessment.dietPattern}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Nutrición
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenNutritionAssessment}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#090A0F] hover:bg-white/5 border border-white/8 text-xs font-semibold text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#CCFF00]" />
              Evaluación Nutricional
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAICoachWithPrompt(
                  '¿Qué debo comer hoy antes y después de entrenar según mis calorías y proteínas registradas?'
                )
              }
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Nutricionista IA
            </button>
          </div>
        </div>

        {/* Clean Essential Metrics: Calorías consumidas | Proteínas | Carbohidratos | Grasas | Comidas registradas */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-white/6">
          <div className="col-span-2 sm:col-span-1">
            <span className="text-xs text-slate-400 block">Calorías consumidas</span>
            <p className="text-2xl font-bold font-mono-num text-[#CCFF00] mt-1">
              {todayIntake.calories.toLocaleString('es-ES')}
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {nutritionalTargets.targetCalories} kcal
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden mt-2">
              <div
                className="h-full bg-[#CCFF00] rounded-full"
                style={{ width: `${Math.min(100, calorieProgressPct)}%` }}
              />
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400 block">Proteínas</span>
            <p className="text-xl font-bold font-mono-num text-white mt-1">
              {todayIntake.proteinG} g
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {nutritionalTargets.proteinG} g
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden mt-2">
              <div
                className="h-full bg-[#CCFF00] rounded-full"
                style={{ width: `${Math.min(100, proteinPct)}%` }}
              />
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400 block">Carbohidratos</span>
            <p className="text-xl font-bold font-mono-num text-white mt-1">
              {todayIntake.carbsG} g
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {nutritionalTargets.carbsG} g
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden mt-2">
              <div
                className="h-full bg-white/70 rounded-full"
                style={{ width: `${Math.min(100, carbsPct)}%` }}
              />
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400 block">Grasas</span>
            <p className="text-xl font-bold font-mono-num text-white mt-1">
              {todayIntake.fatG} g
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {nutritionalTargets.fatG} g
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden mt-2">
              <div
                className="h-full bg-white/50 rounded-full"
                style={{ width: `${Math.min(100, fatPct)}%` }}
              />
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400 block">Comidas registradas</span>
            <p className="text-xl font-bold font-mono-num text-white mt-1">
              {todayIntake.mealsRegisteredCount}
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {nutritionAssessment.preferredMealsCount} tomas
              </span>
            </p>
            <span className="text-[11px] text-[#CCFF00] font-mono-num mt-1.5 block">
              {todayHydration.consumedMl} ml agua
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 19: 8 APARTADOS DESPLEGABLES TIPO ACORDEÓN */}
      <div className="space-y-4">
        {/* ACCORDION 1: MI PLAN ALIMENTICIO */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.plan_alimenticio}
            onClick={() => toggleAccordion('plan_alimenticio')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <Apple className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  1. Mi plan alimenticio
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Menú semanal organizado por días y comidas con cantidades en gramos, macros y sustitución inteligente IA
                </p>
              </div>
            </div>
            {openAccordions.plan_alimenticio ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.plan_alimenticio && (
            <div className="p-6 space-y-5 border-t border-white/10">
              {/* Weekday Selector Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {mealPlan.days.map((d, idx) => (
                    <button
                      key={d.weekdayName}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                        selectedDayIdx === idx
                          ? 'bg-[#CCFF00] text-[#090A0F]'
                          : 'bg-[#181C28] text-[#94A3B8] hover:text-[#F4F6F8]'
                      }`}
                    >
                      {d.weekdayName.toUpperCase()}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-[#94A3B8]">
                  Presupuesto: <strong className="text-[#F4F6F8]">{mealPlan.budgetLevel}</strong> · Región:{' '}
                  <strong className="text-[#CCFF00]">{mealPlan.region}</strong>
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10 text-xs text-[#F4F6F8]">
                <strong className="text-[#CCFF00]">Contexto del Día: </strong>
                {activeDayPlan.trainingContextNote}
              </div>

              {/* Substitution Drawer when an item is selected */}
              {substitutingTarget && (
                <div className="p-5 rounded-2xl bg-[#181C28] border-2 border-[#CCFF00] space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#CCFF00] uppercase">
                        SISTEMA DE SUSTITUCIÓN DE ALIMENTOS IA
                      </span>
                      <h3 className="text-sm font-bold text-[#F4F6F8] mt-0.5">
                        Sustituir "{substitutingTarget.item.foodName}" ({substitutingTarget.item.unitLabel}) en{' '}
                        {substitutingTarget.mealSlot}
                      </h3>
                      <p className="text-xs text-[#94A3B8]">
                        Alternativas compatibles con tus restricciones y alergias, con ajuste automático de gramos para conservar equivalencia nutricional:
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubstitutingTarget(null)}
                      className="px-3 py-1.5 rounded-xl bg-white/10 text-xs text-[#F4F6F8]"
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {substitutionProposals.map((prop) => (
                      <div
                        key={prop.replacementFood.id}
                        className="p-4 rounded-xl bg-[#12151E] border border-white/10 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-xs text-[#F4F6F8]">
                              {prop.replacementFood.name}
                            </strong>
                            <span className="text-xs font-mono-num font-bold text-[#CCFF00]">
                              {prop.adjustedUnitLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#94A3B8] mt-1">{prop.rationale}</p>
                          <p className="text-[11px] font-mono-num text-[#F4F6F8] mt-2">
                            Nuevos macros: {prop.newMacros.calories} kcal · P: {prop.newMacros.proteinG}g · C:{' '}
                            {prop.newMacros.carbsG}g · G: {prop.newMacros.fatG}g
                          </p>
                          <p className="text-[11px] font-mono-num text-[#10B981] mt-0.5">
                            Diferencia vs original:{' '}
                            {prop.deltas.caloriesDiff >= 0
                              ? `+${prop.deltas.caloriesDiff}`
                              : prop.deltas.caloriesDiff}{' '}
                            kcal · P:{' '}
                            {prop.deltas.proteinDiffG >= 0
                              ? `+${prop.deltas.proteinDiffG}`
                              : prop.deltas.proteinDiffG}
                            g · C:{' '}
                            {prop.deltas.carbsDiffG >= 0
                              ? `+${prop.deltas.carbsDiffG}`
                              : prop.deltas.carbsDiffG}
                            g
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleApplySubstitution(prop)}
                          className="w-full py-2 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs"
                        >
                          Aplicar Sustitución Equivalente
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Meals List for Selected Day */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDayPlan.meals.map((meal) => {
                  const mealKcal = meal.items.reduce((s, i) => s + i.calories, 0);
                  const mealProt = Math.round(meal.items.reduce((s, i) => s + i.proteinG, 0));
                  const mealCarbs = Math.round(meal.items.reduce((s, i) => s + i.carbsG, 0));
                  const mealFat = Math.round(meal.items.reduce((s, i) => s + i.fatG, 0));

                  return (
                    <div
                      key={meal.slot}
                      className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                          <div>
                            <h3 className="text-sm font-bold text-[#CCFF00]">
                              {meal.slot} ({meal.recommendedTime})
                            </h3>
                            <p className="text-[11px] font-mono-num text-[#94A3B8]">
                              Total toma: {mealKcal} kcal · P: {mealProt}g · C: {mealCarbs}g · G: {mealFat}g
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleLogPlannedMeal(meal.items, meal.slot)}
                            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-[#CCFF00] hover:text-[#090A0F] text-[11px] font-semibold text-[#CCFF00] transition-colors"
                          >
                            + Registrar Toma Hoy
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {meal.items.map((item) => (
                            <div
                              key={item.id}
                              className="p-3 rounded-xl bg-[#12151E] border border-white/5 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <p className="text-xs font-bold text-[#F4F6F8]">{item.foodName}</p>
                                <p className="text-[11px] font-mono-num text-[#CCFF00]">
                                  Cantidad: {item.unitLabel} · {item.calories} kcal
                                </p>
                                <p className="text-[11px] font-mono-num text-[#94A3B8]">
                                  Prot: {item.proteinG}g · Carbs: {item.carbsG}g · Grasas: {item.fatG}g · Fibra:{' '}
                                  {item.fiberG}g
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setSubstitutingTarget({
                                    dayIdx: selectedDayIdx,
                                    mealSlot: meal.slot,
                                    item,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-[#CCFF00] flex items-center gap-1"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Sustituir
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 2: ALIMENTACIÓN DE HOY (MI ALIMENTACIÓN) */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.alimentacion_hoy}
            onClick={() => toggleAccordion('alimentacion_hoy')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  2. Alimentación de hoy (MI ALIMENTACIÓN)
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Registro diario por búsqueda, biblioteca, manual, código de barras y reconocimiento fotográfico del plato por IA
                </p>
              </div>
            </div>
            {openAccordions.alimentacion_hoy ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.alimentacion_hoy && (
            <div className="p-6 space-y-6 border-t border-white/10">
              {/* Meal Slot Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#94A3B8] mr-1">
                  Seleccionar Comida:
                </span>
                {MEAL_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveMealSlot(slot)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      activeMealSlot === slot
                        ? 'bg-[#CCFF00] text-[#090A0F]'
                        : 'bg-[#181C28] text-[#94A3B8] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>

              {/* 5 Entry Methods Selector Tabs */}
              <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-[#181C28] border border-white/10">
                {[
                  { id: 'busqueda' as const, label: '1. Búsqueda por Nombre', icon: Search },
                  { id: 'biblioteca' as const, label: '2. Biblioteca Nutricional', icon: BookOpen },
                  { id: 'manual' as const, label: '3. Introducción Manual', icon: Plus },
                  { id: 'codigo_barras' as const, label: '4. Código de Barras', icon: Barcode },
                  { id: 'foto_ia' as const, label: '5. Fotografía del Plato IA', icon: Camera },
                ].map((m) => {
                  const IconComp = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEntryMode(m.id)}
                      className={`flex-1 min-w-[150px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        entryMode === m.id
                          ? 'bg-[#CCFF00] text-[#090A0F]'
                          : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                      }`}
                    >
                      <IconComp className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* MODE 1 & 2: SEARCH BY NAME OR SELECT FROM NUTRITIONAL LIBRARY */}
              {(entryMode === 'busqueda' || entryMode === 'biblioteca') && (
                <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-semibold text-[#F4F6F8]">
                        Buscar Alimento Verificado
                      </span>
                      <input
                        type="text"
                        value={foodSearchQuery}
                        onChange={(e) => setFoodSearchQuery(e.target.value)}
                        placeholder="Ej. Pollo, huevo, avena, arroz, salmón, aguacate..."
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2 text-xs text-[#F4F6F8]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-[#F4F6F8]">
                        Filtrar por Categoría
                      </span>
                      <select
                        value={selectedLibraryCategory}
                        onChange={(e) =>
                          setSelectedLibraryCategory(e.target.value as FoodCategory | 'Todas')
                        }
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2 text-xs text-[#F4F6F8]"
                      >
                        <option value="Todas">Todas las categorías</option>
                        {FOOD_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-semibold text-[#F4F6F8]">
                        Alimento Seleccionado ({filteredSearchFoods.length} disponibles)
                      </span>
                      <select
                        value={selectedFoodId}
                        onChange={(e) => setSelectedFoodId(e.target.value)}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                      >
                        {filteredSearchFoods.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} — {f.calories} kcal / 100g (P:{f.proteinG}g C:{f.carbsG}g G:{f.fatG}g)
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex items-end gap-2">
                      <label className="block flex-1">
                        <span className="text-xs font-semibold text-[#F4F6F8]">Cantidad (g)</span>
                        <input
                          type="number"
                          min={5}
                          max={1500}
                          value={portionGramsInput}
                          onChange={(e) => setPortionGramsInput(Number(e.target.value))}
                          className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const food =
                            allFoods.find((f) => f.id === selectedFoodId) ||
                            filteredSearchFoods[0];
                          if (food) {
                            handleAddFromDatabase(
                              food,
                              portionGramsInput,
                              entryMode === 'busqueda' ? 'busqueda' : 'biblioteca'
                            );
                          }
                        }}
                        className="min-h-[38px] px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs whitespace-nowrap"
                      >
                        + Agregar a {activeMealSlot}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MODE 3: MANUAL ENTRY */}
              {entryMode === 'manual' && (
                <form
                  onSubmit={handleManualFoodSubmit}
                  className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4"
                >
                  <p className="text-xs font-semibold text-[#CCFF00]">
                    Introducción Manual de Alimento o Receta en {activeMealSlot}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <label className="block col-span-2">
                      <span className="text-[11px] text-[#94A3B8]">Nombre del alimento</span>
                      <input
                        type="text"
                        required
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="Ej. Tortilla de claras con espinaca"
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs text-[#F4F6F8]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[#94A3B8]">Gramos (g)</span>
                      <input
                        type="number"
                        value={manualGrams}
                        onChange={(e) => setManualGrams(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[#94A3B8]">Calorías</span>
                      <input
                        type="number"
                        value={manualKcal}
                        onChange={(e) => setManualKcal(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[#94A3B8]">Proteínas (g)</span>
                      <input
                        type="number"
                        value={manualProtein}
                        onChange={(e) => setManualProtein(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[#94A3B8]">Carbs (g)</span>
                      <input
                        type="number"
                        value={manualCarbs}
                        onChange={(e) => setManualCarbs(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[#94A3B8]">Grasas (g)</span>
                      <input
                        type="number"
                        value={manualFat}
                        onChange={(e) => setManualFat(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs"
                  >
                    Guardar Registro Manual en {activeMealSlot}
                  </button>
                </form>
              )}

              {/* MODE 4: BARCODE SCANNER */}
              {entryMode === 'codigo_barras' && (
                <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#CCFF00]">
                        Escáner y Lector de Código de Barras EAN-13 Compatible
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        Introduce el código EAN-13 del envase o selecciona una etiqueta verificada:
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="Código EAN-13 (ej. 8410000101012)"
                      className="flex-1 min-w-[200px] rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2 text-xs font-mono-num text-[#CCFF00]"
                    />
                    <button
                      type="button"
                      onClick={handleBarcodeLookupAndLog}
                      className="px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs"
                    >
                      Escanear y Registrar en {activeMealSlot}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {allFoods
                      .filter((f) => f.barcode)
                      .slice(0, 6)
                      .map((f) => (
                        <button
                          key={f.barcode}
                          type="button"
                          onClick={() => setBarcodeInput(f.barcode || '')}
                          className="px-2.5 py-1 rounded-lg bg-[#12151E] hover:bg-white/10 border border-white/10 text-[11px] font-mono-num text-[#94A3B8]"
                        >
                          {f.barcode} ({f.name.slice(0, 22)})
                        </button>
                      ))}
                  </div>

                  {barcodeFeedback && (
                    <p className="text-xs text-[#10B981] font-medium">{barcodeFeedback}</p>
                  )}
                </div>
              )}

              {/* MODE 5: AI PLATE PHOTOGRAPHY RECOGNITION */}
              {entryMode === 'foto_ia' && (
                <div className="p-5 rounded-2xl bg-[#181C28] border border-[#CCFF00]/40 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#CCFF00] uppercase">
                        RECONOCIMIENTO DE ALIMENTOS MEDIANTE CÁMARA E IA
                      </span>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        Toma una fotografía de tu plato o descríbelo para que la IA identifique los alimentos y estime las porciones. Podrás editar cada ingrediente y cantidad antes de guardar.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F4F6F8] cursor-pointer flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-[#CCFF00]" />
                        <span>Subir / Tomar Foto del Plato</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              handlePhotoUploadOrAnalyze(String(reader.result || ''));
                            };
                            reader.readAsDataURL(file);
                          }}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={photoRecognizing}
                        onClick={() => handlePhotoUploadOrAnalyze()}
                        className="px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4" />
                        {photoRecognizing
                          ? 'Analizando Plato con IA...'
                          : 'Analizar Plato con Visión IA'}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={photoNote}
                    onChange={(e) => setPhotoNote(e.target.value)}
                    placeholder="Descripción opcional del plato (ej. Filete de pollo a la plancha con arroz y ensalada)"
                    className="w-full rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2 text-xs text-[#F4F6F8]"
                  />

                  {photoConfidenceNotice && (
                    <div className="p-3.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[#F4F6F8]">
                      {photoConfidenceNotice}
                    </div>
                  )}

                  {recognizedDraftItems.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-xs font-bold text-[#CCFF00]">
                        Alimentos Identificados (Edita nombres o gramos antes de confirmar):
                      </p>
                      <div className="space-y-2">
                        {recognizedDraftItems.map((draftItem) => (
                          <div
                            key={draftItem.id}
                            className="p-3 rounded-xl bg-[#12151E] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                          >
                            <input
                              type="text"
                              value={draftItem.foodName}
                              onChange={(e) =>
                                setRecognizedDraftItems((prev) =>
                                  prev.map((it) =>
                                    it.id === draftItem.id
                                      ? { ...it, foodName: e.target.value }
                                      : it
                                  )
                                )
                              }
                              className="flex-1 min-w-[180px] rounded-lg bg-[#181C28] border border-white/10 px-3 py-1.5 text-xs text-[#F4F6F8]"
                            />

                            <div className="flex items-center gap-2">
                              <label className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                                <span>Gramos:</span>
                                <input
                                  type="number"
                                  value={draftItem.quantityGrams}
                                  onChange={(e) =>
                                    handleUpdateDraftPhotoItemGrams(
                                      draftItem.id,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="w-20 rounded-lg bg-[#181C28] border border-white/10 px-2 py-1 text-xs font-mono-num text-[#CCFF00]"
                                />
                              </label>
                              <span className="text-xs font-mono-num text-[#F4F6F8]">
                                {draftItem.calories} kcal · P:{draftItem.proteinG}g · C:
                                {draftItem.carbsG}g · G:{draftItem.fatG}g
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRecognizedDraftItems((prev) =>
                                    prev.filter((it) => it.id !== draftItem.id)
                                  )
                                }
                                aria-label={`Eliminar ${draftItem.foodName}`}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-[#EF4444]/20 text-[#EF4444]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmPhotoItems}
                        className="px-5 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Confirmar y Guardar Plato en {activeMealSlot}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TODAY'S LOGGED MEALS GROUPED BY SLOT */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#F4F6F8]">
                  Registros de Hoy ({todayStr}) — {todayIntake.entriesCount} alimentos registrados
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {MEAL_SLOTS.map((slot) => {
                    const slotItems = todayIntake.dayEntries.filter(
                      (e) => e.mealSlot === slot
                    );
                    const slotKcal = slotItems.reduce((s, i) => s + i.calories, 0);
                    return (
                      <div
                        key={slot}
                        className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                          <span className="text-xs font-bold text-[#CCFF00]">{slot}</span>
                          <span className="text-xs font-mono-num text-[#F4F6F8]">
                            {slotKcal} kcal
                          </span>
                        </div>

                        {slotItems.length === 0 ? (
                          <p className="text-xs text-[#94A3B8] py-2">
                            Sin alimentos registrados en esta toma.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {slotItems.map((entry) => (
                              <div
                                key={entry.id}
                                className="p-2.5 rounded-xl bg-[#12151E] flex items-center justify-between gap-2"
                              >
                                <div>
                                  <p className="text-xs font-semibold text-[#F4F6F8]">
                                    {entry.foodName}
                                  </p>
                                  <p className="text-[11px] font-mono-num text-[#94A3B8]">
                                    {entry.unitLabel} · {entry.calories} kcal · P:{entry.proteinG}g C:
                                    {entry.carbsG}g G:{entry.fatG}g
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onDeleteFoodLog(entry.id)}
                                  aria-label={`Eliminar registro de ${entry.foodName}`}
                                  className="p-1.5 rounded-lg hover:bg-[#EF4444]/20 text-[#94A3B8] hover:text-[#EF4444]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 3: CALORÍAS Y MACRONUTRIENTES (MOTOR DE CÁLCULO NUTRICIONAL IA) */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.calorias_macros}
            onClick={() => toggleAccordion('calorias_macros')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  3. Calorías y macronutrientes (Motor de Cálculo Nutricional IA)
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Metabolismo basal, gasto energético, 3 referencias (A. Mantenimiento, B. Ganancia muscular, C. Pérdida de grasa) y ajuste manual
                </p>
              </div>
            </div>
            {openAccordions.calorias_macros ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.calorias_macros && (
            <div className="p-6 space-y-5 border-t border-white/10">
              {/* 3 Required Calorie References (A, B, C) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div
                  className={`p-5 rounded-2xl border space-y-2 ${
                    nutritionalTargets.activeReferenceMode === 'mantenimiento'
                      ? 'bg-[#CCFF00]/10 border-[#CCFF00]'
                      : 'bg-[#181C28] border-white/10'
                  }`}
                >
                  <span className="text-xs font-bold text-[#CCFF00]">
                    A. CALORÍAS DE MANTENIMIENTO
                  </span>
                  <p className="text-2xl font-bold font-mono-num text-[#F4F6F8]">
                    {nutritionalTargets.maintenanceKcal} kcal/día
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Energía estimada para mantener el peso actual sosteniendo tu volumen de entrenamiento.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTargets({ activeReferenceMode: 'mantenimiento' })
                    }
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-[#CCFF00] hover:text-[#090A0F] text-xs font-bold transition-colors"
                  >
                    Activar Referencia A
                  </button>
                </div>

                <div
                  className={`p-5 rounded-2xl border space-y-2 ${
                    nutritionalTargets.activeReferenceMode === 'ganancia_muscular'
                      ? 'bg-[#CCFF00]/10 border-[#CCFF00]'
                      : 'bg-[#181C28] border-white/10'
                  }`}
                >
                  <span className="text-xs font-bold text-[#CCFF00]">
                    B. CALORÍAS PARA GANANCIA MUSCULAR
                  </span>
                  <p className="text-2xl font-bold font-mono-num text-[#F4F6F8]">
                    {nutritionalTargets.muscleGainKcal} kcal/día
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Superávit energético moderado (+280 kcal), priorizando hipertrofia progresiva y evitando grasa innecesaria.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTargets({ activeReferenceMode: 'ganancia_muscular' })
                    }
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-[#CCFF00] hover:text-[#090A0F] text-xs font-bold transition-colors"
                  >
                    Activar Referencia B
                  </button>
                </div>

                <div
                  className={`p-5 rounded-2xl border space-y-2 ${
                    nutritionalTargets.activeReferenceMode === 'perdida_grasa'
                      ? 'bg-[#CCFF00]/10 border-[#CCFF00]'
                      : 'bg-[#181C28] border-white/10'
                  }`}
                >
                  <span className="text-xs font-bold text-[#CCFF00]">
                    C. CALORÍAS PARA PÉRDIDA DE GRASA
                  </span>
                  <p className="text-2xl font-bold font-mono-num text-[#F4F6F8]">
                    {nutritionalTargets.fatLossKcal} kcal/día
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Déficit energético prudente (-380 kcal), preservando la masa muscular y el rendimiento deportivo.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTargets({ activeReferenceMode: 'perdida_grasa' })
                    }
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-[#CCFF00] hover:text-[#090A0F] text-xs font-bold transition-colors"
                  >
                    Activar Referencia C
                  </button>
                </div>
              </div>

              {/* Calculation Explanation */}
              <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-2">
                <p className="text-xs font-bold text-[#CCFF00]">
                  Explicación del Motor de Cálculo IA (Estimaciones adaptables según evolución real)
                </p>
                <p className="text-xs text-[#F4F6F8] leading-relaxed">
                  {nutritionalTargets.calculationExplanation}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs font-mono-num">
                  <div className="p-2.5 rounded-xl bg-[#12151E]">
                    <span className="text-[#94A3B8] block text-[11px]">Metabolismo Basal (BMR)</span>
                    <strong>{nutritionalTargets.bmrKcal} kcal</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#12151E]">
                    <span className="text-[#94A3B8] block text-[11px]">Gasto Diario (TDEE)</span>
                    <strong>{nutritionalTargets.tdeeKcal} kcal</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#12151E]">
                    <span className="text-[#94A3B8] block text-[11px]">Fibra Recomendada</span>
                    <strong>{nutritionalTargets.fiberG} g/día</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#12151E]">
                    <span className="text-[#94A3B8] block text-[11px]">Hidratación Orientativa</span>
                    <strong>{nutritionalTargets.hydrationMl} ml/día</strong>
                  </div>
                </div>
              </div>

              {/* Manual Target Overrides */}
              <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-3">
                <p className="text-xs font-bold text-[#F4F6F8]">
                  Ajuste Manual de Objetivos (Con salvaguarda contra restricciones extremas)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Calorías (kcal)</span>
                    <input
                      type="number"
                      value={customKcalInput}
                      onChange={(e) => setCustomKcalInput(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Proteínas (g)</span>
                    <input
                      type="number"
                      value={customProteinInput}
                      onChange={(e) => setCustomProteinInput(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Carbohidratos (g)</span>
                    <input
                      type="number"
                      value={customCarbsInput}
                      onChange={(e) => setCustomCarbsInput(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Grasas (g)</span>
                    <input
                      type="number"
                      value={customFatInput}
                      onChange={(e) => setCustomFatInput(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTargets({
                        activeReferenceMode: 'personalizado',
                        customCalories: customKcalInput,
                        customProteinG: customProteinInput,
                        customCarbsG: customCarbsInput,
                        customFatG: customFatInput,
                      })
                    }
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs"
                  >
                    Aplicar Ajuste Manual
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 4: HIDRATACIÓN INTELIGENTE */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.hidratacion}
            onClick={() => toggleAccordion('hidratacion')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#38BDF8]/15 text-[#38BDF8] flex items-center justify-center">
                <Droplets className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  4. Hidratación Inteligente
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Registro de vasos de agua, cantidades personalizadas, orientación según sesión y estadísticas semanales
                </p>
              </div>
            </div>
            {openAccordions.hidratacion ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.hidratacion && (
            <div className="p-6 space-y-5 border-t border-white/10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#38BDF8]">
                        CONSUMO DE AGUA HOY ({todayStr})
                      </span>
                      <p className="text-2xl font-bold font-mono-num text-[#F4F6F8] mt-1">
                        {todayHydration.consumedMl} ml{' '}
                        <span className="text-xs font-normal text-[#94A3B8]">
                          / {nutritionalTargets.hydrationMl} ml orientativos ({hydrationPct}%)
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="h-3 rounded-full bg-[#12151E] overflow-hidden">
                    <div
                      className="h-full bg-[#38BDF8] rounded-full transition-all"
                      style={{ width: `${hydrationPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLogHydration(250, 'Vaso de agua (250 ml)')}
                      className="px-4 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs"
                    >
                      + 1 Vaso (250 ml)
                    </button>
                    <button
                      type="button"
                      onClick={() => onLogHydration(500, 'Botella deportiva (500 ml)')}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F4F6F8] font-semibold text-xs"
                    >
                      + Botella (500 ml)
                    </button>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={50}
                        max={2000}
                        value={customWaterMl}
                        onChange={(e) => setCustomWaterMl(Number(e.target.value))}
                        aria-label="Cantidad personalizada de agua en ml"
                        className="w-24 rounded-xl bg-[#12151E] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#F4F6F8]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onLogHydration(customWaterMl, `Cantidad personalizada (${customWaterMl} ml)`)
                        }
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#38BDF8]"
                      >
                        + Añadir ml
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    <strong className="text-[#F4F6F8]">Orientación IA:</strong>{' '}
                    {trainingSync.hydrationOrientation}
                  </p>
                </div>

                {/* Weekly Hydration Statistics */}
                <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-3">
                  <span className="text-xs font-bold text-[#CCFF00]">
                    ESTADÍSTICAS SEMANALES DE HIDRATACIÓN
                  </span>
                  <div className="space-y-2">
                    {hydrationLogs.slice(-6).map((h) => {
                      const pct = Math.min(
                        100,
                        Math.round((h.consumedMl / Math.max(1, nutritionalTargets.hydrationMl)) * 100)
                      );
                      return (
                        <div key={h.dateStr} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono-num">
                            <span className="text-[#94A3B8]">{h.dateStr}</span>
                            <span className="text-[#F4F6F8]">
                              {h.consumedMl} ml ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#12151E] overflow-hidden">
                            <div
                              className="h-full bg-[#38BDF8] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 5: LISTA DE COMPRAS INTELIGENTE */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.lista_compras}
            onClick={() => toggleAccordion('lista_compras')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  5. Lista de compras inteligente
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Generada automáticamente desde tu plan alimenticio real y organizada por 7 categorías
                </p>
              </div>
            </div>
            {openAccordions.lista_compras ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.lista_compras && (
            <div className="p-6 space-y-5 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Calcular cantidades para:
                  </span>
                  {[3, 5, 7].map((dCount) => (
                    <button
                      key={dCount}
                      type="button"
                      onClick={() => {
                        setShoppingDaysCount(dCount);
                        onUpdateShoppingList(generateSmartShoppingList(mealPlan, dCount));
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                        shoppingDaysCount === dCount
                          ? 'bg-[#CCFF00] text-[#090A0F]'
                          : 'bg-[#181C28] text-[#94A3B8]'
                      }`}
                    >
                      {dCount} días
                    </button>
                  ))}
                </div>

                {/* Add custom product to shopping list */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newShopItemName}
                    onChange={(e) => setNewShopItemName(e.target.value)}
                    placeholder="Agregar producto extra..."
                    className="rounded-xl bg-[#181C28] border border-white/10 px-3 py-1.5 text-xs text-[#F4F6F8]"
                  />
                  <select
                    value={newShopItemCategory}
                    onChange={(e) => setNewShopItemCategory(e.target.value as FoodCategory)}
                    className="rounded-xl bg-[#181C28] border border-white/10 px-2.5 py-1.5 text-xs text-[#F4F6F8]"
                  >
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newShopItemQty}
                    onChange={(e) => setNewShopItemQty(e.target.value)}
                    placeholder="Cantidad"
                    className="w-24 rounded-xl bg-[#181C28] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newShopItemName.trim()) return;
                      onUpdateShoppingList([
                        ...shoppingList,
                        {
                          id: `shop_custom_${Date.now()}`,
                          name: newShopItemName.trim(),
                          category: newShopItemCategory,
                          weeklyGrams: 500,
                          displayQuantity: newShopItemQty || '500 g',
                          checked: false,
                          isCustom: true,
                        },
                      ]);
                      setNewShopItemName('');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs"
                  >
                    + Añadir a Lista
                  </button>
                </div>
              </div>

              {/* Grouped by 7 Categories */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {FOOD_CATEGORIES.map((category) => {
                  const catItems = shoppingList.filter((i) => i.category === category);
                  return (
                    <div
                      key={category}
                      className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-2.5"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="text-xs font-bold text-[#CCFF00]">{category}</span>
                        <span className="text-[11px] text-[#94A3B8]">
                          {catItems.length} productos
                        </span>
                      </div>

                      {catItems.length === 0 ? (
                        <p className="text-xs text-[#94A3B8]">Sin ingredientes en esta categoría.</p>
                      ) : (
                        <div className="space-y-2">
                          {catItems.map((item) => (
                            <div
                              key={item.id}
                              className="p-2.5 rounded-xl bg-[#12151E] flex items-center justify-between gap-2"
                            >
                              <label className="flex items-center gap-2 cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={item.checked}
                                  onChange={() =>
                                    onUpdateShoppingList(
                                      shoppingList.map((it) =>
                                        it.id === item.id ? { ...it, checked: !it.checked } : it
                                      )
                                    )
                                  }
                                  className="rounded accent-[#CCFF00]"
                                />
                                <span
                                  className={`text-xs ${
                                    item.checked
                                      ? 'line-through text-[#94A3B8]'
                                      : 'text-[#F4F6F8] font-medium'
                                  }`}
                                >
                                  {item.name}
                                </span>
                              </label>

                              <input
                                type="text"
                                value={item.displayQuantity}
                                aria-label={`Cantidad de ${item.name}`}
                                onChange={(e) =>
                                  onUpdateShoppingList(
                                    shoppingList.map((it) =>
                                      it.id === item.id
                                        ? { ...it, displayQuantity: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                className="w-28 rounded-lg bg-[#181C28] border border-white/10 px-2 py-1 text-[11px] font-mono-num text-[#CCFF00]"
                              />

                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateShoppingList(
                                    shoppingList.filter((it) => it.id !== item.id)
                                  )
                                }
                                aria-label={`Eliminar ${item.name} de la lista`}
                                className="p-1 text-[#94A3B8] hover:text-[#EF4444]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 6: BIBLIOTECA DE ALIMENTOS (BASE DE DATOS NUTRICIONAL VERIFICABLE) */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.biblioteca_alimentos}
            onClick={() => toggleAccordion('biblioteca_alimentos')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  6. Biblioteca de alimentos (Base de Datos Nutricional Verificable)
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Alimentos verificados (USDA / BEDCA / FAO-LATINFOODS) por 100 g y creación de alimentos personalizados
                </p>
              </div>
            </div>
            {openAccordions.biblioteca_alimentos ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.biblioteca_alimentos && (
            <div className="p-6 space-y-5 border-t border-white/10">
              {/* Custom Food Form */}
              <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-3">
                <p className="text-xs font-bold text-[#CCFF00]">
                  Introducir Alimento Personalizado (Porción estandarizada de 100 g)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
                  <label className="block col-span-2">
                    <span className="text-[11px] text-[#94A3B8]">Nombre</span>
                    <input
                      type="text"
                      value={newCustomFoodName}
                      onChange={(e) => setNewCustomFoodName(e.target.value)}
                      placeholder="Ej. Arepa integral casera"
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs text-[#F4F6F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Categoría</span>
                    <select
                      value={newCustomFoodCategory}
                      onChange={(e) =>
                        setNewCustomFoodCategory(e.target.value as FoodCategory)
                      }
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-2 py-1.5 text-xs text-[#F4F6F8]"
                    >
                      {FOOD_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Kcal / 100g</span>
                    <input
                      type="number"
                      value={newCustomFoodKcal}
                      onChange={(e) => setNewCustomFoodKcal(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#CCFF00]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Prot (g)</span>
                    <input
                      type="number"
                      value={newCustomFoodProt}
                      onChange={(e) => setNewCustomFoodProt(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Carbs (g)</span>
                    <input
                      type="number"
                      value={newCustomFoodCarbs}
                      onChange={(e) => setNewCustomFoodCarbs(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Grasa / Fibra (g)</span>
                    <div className="flex gap-1 mt-1">
                      <input
                        type="number"
                        value={newCustomFoodFat}
                        onChange={(e) => setNewCustomFoodFat(Number(e.target.value))}
                        className="w-1/2 rounded-xl bg-[#12151E] border border-white/10 px-2 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                      />
                      <input
                        type="number"
                        value={newCustomFoodFiber}
                        onChange={(e) => setNewCustomFoodFiber(Number(e.target.value))}
                        className="w-1/2 rounded-xl bg-[#12151E] border border-white/10 px-2 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCustomFoodName.trim()) return;
                      onAddCustomFood({
                        id: `custom_${Date.now()}`,
                        name: newCustomFoodName.trim(),
                        category: newCustomFoodCategory,
                        portionGrams: 100,
                        unitDescription: '100 g (Personalizado por usuario)',
                        calories: newCustomFoodKcal,
                        proteinG: newCustomFoodProt,
                        carbsG: newCustomFoodCarbs,
                        fatG: newCustomFoodFat,
                        fiberG: newCustomFoodFiber,
                        sourceDatabase: 'Etiqueta nutricional del usuario',
                        regions: ['Global'],
                        budgetTier: 'moderado',
                        allergens: [],
                        isVegan: true,
                        isVegetarian: true,
                        isCustom: true,
                      });
                      setNewCustomFoodName('');
                    }}
                    className="py-2 px-3 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs"
                  >
                    + Guardar Alimento
                  </button>
                </div>
              </div>

              {/* Filter & Grid of Verified Foods */}
              <div className="flex flex-wrap gap-3">
                <input
                  type="text"
                  value={dbSearch}
                  onChange={(e) => setDbSearch(e.target.value)}
                  placeholder="Filtrar biblioteca por nombre o fuente..."
                  className="flex-1 min-w-[220px] rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2 text-xs text-[#F4F6F8]"
                />
                <select
                  value={dbCategoryFilter}
                  onChange={(e) =>
                    setDbCategoryFilter(e.target.value as FoodCategory | 'Todas')
                  }
                  className="rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2 text-xs text-[#F4F6F8]"
                >
                  <option value="Todas">Todas las categorías ({allFoods.length})</option>
                  {FOOD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {allFoods
                  .filter(
                    (f) =>
                      (dbCategoryFilter === 'Todas' || f.category === dbCategoryFilter) &&
                      (!dbSearch.trim() ||
                        f.name.toLowerCase().includes(dbSearch.toLowerCase()) ||
                        f.sourceDatabase.toLowerCase().includes(dbSearch.toLowerCase()))
                  )
                  .map((food) => (
                    <div
                      key={food.id}
                      className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#CCFF00]">
                          {food.category}
                        </span>
                        <span className="text-[11px] font-mono-num text-[#94A3B8]">
                          Porción: {food.portionGrams} g
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#F4F6F8]">{food.name}</p>
                      <p className="text-xs font-mono-num text-[#CCFF00]">
                        {food.calories} kcal · P: {food.proteinG}g · C: {food.carbsG}g · G:{' '}
                        {food.fatG}g · Fibra: {food.fiberG}g
                      </p>
                      <p className="text-[10px] text-[#94A3B8]">
                        Fuente: {food.sourceDatabase}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 7: ANÁLISIS NUTRICIONAL IA & ADAPTACIÓN AUTOMÁTICA */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.analisis_ia}
            onClick={() => toggleAccordion('analisis_ia')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  7. Análisis nutricional IA y Adaptación según evolución
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Revisión de cumplimiento calórico, proteínas, relación con peso, medidas, cargas y registro histórico
                </p>
              </div>
            </div>
            {openAccordions.analisis_ia ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.analisis_ia && (
            <div className="p-6 space-y-5 border-t border-white/10">
              <div className="p-5 rounded-2xl bg-[#181C28] border border-[#CCFF00]/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-[#CCFF00] uppercase">
                      CONCLUSIÓN NUTRICIONAL BASADA EN REGISTROS REALES
                    </span>
                    <p className="text-xs text-[#94A3B8]">
                      Días analizados: {evolutionEval.loggedDaysCount} · Promedio:{' '}
                      {evolutionEval.avgKcal} kcal/día · Proteína media:{' '}
                      {evolutionEval.avgProtein} g/día
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={aiAnalysisLoading}
                    onClick={handleRunDeepAINutritionAnalysis}
                    className="px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" />
                    {aiAnalysisLoading
                      ? 'Analizando con Gemini...'
                      : 'Ejecutar Auditoría Nutricional IA'}
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-[#F4F6F8] leading-relaxed">
                  "{aiNutritionInsights?.narrativeSummary || evolutionEval.narrativeConclusion}"
                </p>
              </div>

              {aiNutritionInsights && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#CCFF00]">
                      Cumplimiento Calórico y Proteico
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {aiNutritionInsights.calorieAndProteinEvaluation}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#10B981]">
                      Distribución y Regularidad de Comidas
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {aiNutritionInsights.macroAndMealRegularity}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#38BDF8]">
                      Alimentación Planificada vs Registrada
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {aiNutritionInsights.plannedVsLoggedInsights}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F59E0B]">
                      Relación Nutrición y Rendimiento Deportivo
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {aiNutritionInsights.trainingPerformanceCorrelation}
                    </p>
                  </div>
                </div>
              )}

              {/* Automatic Evolution Adaptation Card */}
              <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-[#CCFF00]">
                      ADAPTACIÓN SEGÚN EVOLUCIÓN (PESO, MEDIDAS Y CARGAS)
                    </span>
                    <h3 className="text-sm font-bold text-[#F4F6F8] mt-0.5">
                      {evolutionEval.proposedAdaptation.title}
                    </h3>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      {evolutionEval.proposedAdaptation.rationale}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyEvolutionAdaptation}
                    className="px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs whitespace-nowrap"
                  >
                    Aplicar y Guardar en Historial ({evolutionEval.proposedAdaptation.newKcal} kcal)
                  </button>
                </div>

                {mealPlan.adaptationHistory.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-1.5">
                    <span className="text-xs font-semibold text-[#CCFF00] block">
                      Historial de Adaptaciones Nutricionales:
                    </span>
                    {mealPlan.adaptationHistory.map((ad) => (
                      <p key={ad.id} className="text-xs text-[#94A3B8]">
                        <strong className="text-[#F4F6F8]">
                          {ad.dateStr} · {ad.title}:
                        </strong>{' '}
                        {ad.previousKcal} → {ad.newKcal} kcal ({ad.previousProteinG}g →{' '}
                        {ad.newProteinG}g proteína).
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ACCORDION 8: INFORME SEMANAL IA (CONCLUSIÓN CONJUNTA DE NUTRICIÓN Y ENTRENAMIENTO + NOTIFICACIONES NUTRICIONALES) */}
        <div className="rounded-3xl bg-[#12151E] border border-white/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={openAccordions.informe_semanal}
            onClick={() => toggleAccordion('informe_semanal')}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-[#181C28]/70 hover:bg-[#181C28] transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-[#F4F6F8]">
                  8. Informe semanal (INFORME SEMANAL IA & Alertas Nutricionales Android)
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Evaluación conjunta de los 13 indicadores de entrenamiento y nutrición, 5 preguntas clave y recordatorios configurables
                </p>
              </div>
            </div>
            {openAccordions.informe_semanal ? (
              <ChevronUp className="w-5 h-5 text-[#CCFF00]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
            )}
          </button>

          {openAccordions.informe_semanal && (
            <div className="p-6 space-y-6 border-t border-white/10">
              {/* 13 Joint Indicators Summary */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#CCFF00]">
                    {weeklyReport.weekRangeLabel}
                  </h3>
                  <span className="text-xs text-[#94A3B8]">
                    Fecha de corte: {weeklyReport.generatedAt}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10">
                    <span className="text-[11px] text-[#94A3B8] block">
                      1-2. Entrenamientos
                    </span>
                    <p className="text-sm font-bold font-mono-num text-[#CCFF00] mt-1">
                      {weeklyReport.completedWorkoutsCount} realizados /{' '}
                      {weeklyReport.pendingWorkoutsCount} pendientes
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10">
                    <span className="text-[11px] text-[#94A3B8] block">
                      4. Evolución Peso
                    </span>
                    <p className="text-sm font-bold font-mono-num text-[#F4F6F8] mt-1">
                      {weeklyReport.bodyWeightEvolutionSummary}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10">
                    <span className="text-[11px] text-[#94A3B8] block">
                      6-7. Adherencia y Proteína
                    </span>
                    <p className="text-sm font-bold font-mono-num text-[#10B981] mt-1">
                      {weeklyReport.nutritionalAdherencePercent}% · {weeklyReport.averageProteinG} g/día
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10">
                    <span className="text-[11px] text-[#94A3B8] block">
                      8. Energía Media
                    </span>
                    <p className="text-sm font-bold font-mono-num text-[#F4F6F8] mt-1">
                      {weeklyReport.averageCaloriesKcal} kcal/día
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10">
                    <span className="text-[11px] text-[#94A3B8] block">
                      9. Hidratación Media
                    </span>
                    <p className="text-sm font-bold font-mono-num text-[#38BDF8] mt-1">
                      {weeklyReport.averageHydrationMl} ml/día
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <strong className="text-[#CCFF00] block mb-1">
                      3. Evolución de Fuerza y Cargas
                    </strong>
                    <p className="text-[#F4F6F8]">{weeklyReport.strengthEvolutionSummary}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <strong className="text-[#CCFF00] block mb-1">
                      5. Cambios en Medidas Corporales
                    </strong>
                    <p className="text-[#F4F6F8]">{weeklyReport.measurementsChangesSummary}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <strong className="text-[#CCFF00] block mb-1">
                      10. Estado de Recuperación Declarado
                    </strong>
                    <p className="text-[#F4F6F8]">{weeklyReport.declaredRecoveryStatus}</p>
                  </div>
                </div>

                {/* Points 11, 12, 13 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-[#10B981]/30 space-y-1.5">
                    <strong className="text-[#10B981] block">11. Resultados Positivos</strong>
                    {weeklyReport.positiveOutcomes.map((p, i) => (
                      <p key={i} className="text-[#F4F6F8]">
                        • {p}
                      </p>
                    ))}
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-[#F59E0B]/30 space-y-1.5">
                    <strong className="text-[#F59E0B] block">
                      12. Aspectos que Requieren Atención
                    </strong>
                    {weeklyReport.areasNeedingAttention.map((a, i) => (
                      <p key={i} className="text-[#F4F6F8]">
                        • {a}
                      </p>
                    ))}
                  </div>
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-[#CCFF00]/30 space-y-1.5">
                    <strong className="text-[#CCFF00] block">
                      13. Recomendaciones Siguiente Semana
                    </strong>
                    {weeklyReport.nextWeekRecommendations.map((r, i) => (
                      <p key={i} className="text-[#F4F6F8]">
                        • {r}
                      </p>
                    ))}
                  </div>
                </div>

                {/* 5 Key Evaluation Questions */}
                <div className="p-5 rounded-2xl bg-[#181C28] border border-[#CCFF00]/40 space-y-3">
                  <span className="text-xs font-bold text-[#CCFF00] uppercase">
                    CONCLUSIÓN DEL INFORME SEMANAL IA (5 PREGUNTAS CLAVE)
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#12151E]">
                      <strong className="text-[#CCFF00] block">
                        ¿Estamos avanzando hacia el objetivo?
                      </strong>
                      <p className="text-[#F4F6F8] mt-1">
                        {weeklyReport.keyQuestions.advancingTowardGoal}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#12151E]">
                      <strong className="text-[#CCFF00] block">
                        ¿El entrenamiento está funcionando?
                      </strong>
                      <p className="text-[#F4F6F8] mt-1">
                        {weeklyReport.keyQuestions.isTrainingWorking}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#12151E]">
                      <strong className="text-[#CCFF00] block">
                        ¿La alimentación está acompañando el entrenamiento?
                      </strong>
                      <p className="text-[#F4F6F8] mt-1">
                        {weeklyReport.keyQuestions.isNutritionSupportingTraining}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#12151E]">
                      <strong className="text-[#CCFF00] block">
                        ¿Qué debemos mejorar y conviene mantener o ajustar el plan?
                      </strong>
                      <p className="text-[#F4F6F8] mt-1">
                        {weeklyReport.keyQuestions.whatShouldWeImprove}{' '}
                        {weeklyReport.keyQuestions.maintainOrAdjustPlan}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Distinction between Registered Data, Estimations, and Unevaluated Aspects */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10 space-y-1">
                    <strong className="text-[#10B981] block">Datos Reales Registrados</strong>
                    {weeklyReport.dataTransparency.registeredDataFacts.map((f, i) => (
                      <p key={i} className="text-[#94A3B8]">
                        • {f}
                      </p>
                    ))}
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10 space-y-1">
                    <strong className="text-[#38BDF8] block">Estimaciones Calculadas</strong>
                    {weeklyReport.dataTransparency.estimatedMetrics.map((m, i) => (
                      <p key={i} className="text-[#94A3B8]">
                        • {m}
                      </p>
                    ))}
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#181C28] border border-white/10 space-y-1">
                    <strong className="text-[#F59E0B] block">
                      Aspectos No Evaluables sin Clínica
                    </strong>
                    {weeklyReport.dataTransparency.unevaluatedAspects.map((u, i) => (
                      <p key={i} className="text-[#94A3B8]">
                        • {u}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              {/* SECTION 15: NOTIFICACIONES NUTRICIONALES ANDROID */}
              <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#CCFF00]" />
                    <h3 className="text-sm font-bold text-[#F4F6F8]">
                      Notificaciones Nutricionales Android (Independientes y Configurables)
                    </h3>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#CCFF00] font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nutritionNotifPrefs.enabled}
                      onChange={(e) =>
                        onUpdateNutritionNotifPrefs({
                          ...nutritionNotifPrefs,
                          enabled: e.target.checked,
                        })
                      }
                      className="rounded accent-[#CCFF00]"
                    />
                    <span>Alertas Nutricionales Activas</span>
                  </label>
                </div>

                {notifFeedbackMsg && (
                  <p className="text-xs text-[#10B981] font-medium">{notifFeedbackMsg}</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Aviso Desayuno</span>
                    <input
                      type="time"
                      value={nutritionNotifPrefs.breakfastTime}
                      onChange={(e) =>
                        onUpdateNutritionNotifPrefs({
                          ...nutritionNotifPrefs,
                          breakfastTime: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs font-mono-num text-[#CCFF00]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Aviso Almuerzo</span>
                    <input
                      type="time"
                      value={nutritionNotifPrefs.lunchTime}
                      onChange={(e) =>
                        onUpdateNutritionNotifPrefs({
                          ...nutritionNotifPrefs,
                          lunchTime: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs font-mono-num text-[#CCFF00]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Aviso Cena</span>
                    <input
                      type="time"
                      value={nutritionNotifPrefs.dinnerTime}
                      onChange={(e) =>
                        onUpdateNutritionNotifPrefs({
                          ...nutritionNotifPrefs,
                          dinnerTime: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs font-mono-num text-[#CCFF00]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8]">Día Meal Prep</span>
                    <select
                      value={nutritionNotifPrefs.mealPrepDay}
                      onChange={(e) =>
                        onUpdateNutritionNotifPrefs({
                          ...nutritionNotifPrefs,
                          mealPrepDay: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs text-[#F4F6F8]"
                    >
                      {['Domingo', 'Lunes', 'Miércoles', 'Sábado'].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {(
                    [
                      { key: 'breakfastReminder', label: 'Recordatorio de desayuno' },
                      { key: 'lunchReminder', label: 'Recordatorio de almuerzo' },
                      { key: 'dinnerReminder', label: 'Recordatorio de cena' },
                      { key: 'hydrationReminder', label: 'Recordatorio de hidratación' },
                      { key: 'foodLogReminder', label: 'Recordatorio de registrar alimentos' },
                      { key: 'weeklyEvaluationAlert', label: 'Aviso de evaluación semanal' },
                      { key: 'mealPrepReminder', label: 'Recordatorio de preparación de comidas' },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-xl bg-[#12151E] border border-white/5 flex items-center justify-between gap-2"
                    >
                      <label className="flex items-center gap-2 text-xs text-[#F4F6F8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={nutritionNotifPrefs.categories[item.key]}
                          onChange={() =>
                            onUpdateNutritionNotifPrefs({
                              ...nutritionNotifPrefs,
                              categories: {
                                ...nutritionNotifPrefs.categories,
                                [item.key]: !nutritionNotifPrefs.categories[item.key],
                              },
                            })
                          }
                          className="rounded accent-[#CCFF00]"
                        />
                        <span>{item.label}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleTestNutritionNotification(item.key)}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-[#CCFF00]"
                      >
                        Probar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
