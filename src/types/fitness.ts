export type MuscleGroup =
  | 'Pecho'
  | 'Espalda'
  | 'Hombros'
  | 'Brazos'
  | 'Piernas'
  | 'Glúteos'
  | 'Abdominales'
  | 'Funcional'
  | 'Cardio'
  | 'Movilidad';

export type ExperienceLevel = 'principiante' | 'intermedio' | 'avanzado';

export type MovementPattern =
  | 'empuje_horizontal'
  | 'empuje_vertical'
  | 'traccion_horizontal'
  | 'traccion_vertical'
  | 'bisagra_cadera'
  | 'dominante_rodilla'
  | 'unilateral_pierna'
  | 'abduccion_aduccion_cadera'
  | 'aislamiento_biceps'
  | 'aislamiento_triceps'
  | 'aislamiento_hombro'
  | 'flexion_pantorrilla'
  | 'anti_extension_core'
  | 'flexion_core'
  | 'acondicionamiento'
  | 'movilidad_estabilidad';

export type ExerciseMovementType =
  | 'compuesto'
  | 'aislamiento'
  | 'funcional'
  | 'cardio'
  | 'movilidad';

export type ExerciseEquipmentCategoryTag =
  | 'maquina'
  | 'polea'
  | 'peso_libre'
  | 'kettlebell'
  | 'multipower'
  | 'peso_corporal'
  | 'cardio_funcional';

export type BiomechanicalAnimationKey =
  | 'incline_dumbbell_press'
  | 'flat_barbell_bench'
  | 'pushup_biomech'
  | 'lat_pulldown'
  | 'barbell_row'
  | 'overhead_shoulder_press'
  | 'lateral_raise'
  | 'bicep_curl'
  | 'tricep_pushdown'
  | 'barbell_squat'
  | 'romanian_deadlift'
  | 'bulgarian_split_squat'
  | 'hip_thrust'
  | 'glute_bridge'
  | 'hanging_leg_raise'
  | 'plank_core'
  | 'expanded_catalog';

export interface ExerciseDefinition {
  id: string;
  name: string;
  alternativeNames?: string[];
  internationalName?: string;
  muscleGroup: MuscleGroup;
  subGroup?: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipmentRequired: string[];
  equipmentTypeTag?: ExerciseEquipmentCategoryTag;
  movementType?: ExerciseMovementType;
  movementPattern?: MovementPattern;
  difficulty?: ExperienceLevel;
  isUnilateral?: boolean;
  executionTrajectory?: string;
  imageUrl: string;
  animationKey: BiomechanicalAnimationKey;
  startingPosition: string;
  stepByStepExecution: string[];
  breathingPattern: string;
  commonMistakes: string[];
  technicalTips: string[];
  variants: string[];
  beginnerAlternatives: string[];
  equivalentExerciseIds?: string[];
  defaultSets: number;
  defaultReps: number;
  baseWeightFactor: number; // multiplier of body weight for orientative initial load
  defaultRestSeconds: number;
  contraindicatedFor: string[]; // e.g., ['hombro', 'lumbar', 'rodilla', 'muñeca']
}

export type ExerciseDecisionStatus = 'pendiente' | 'aceptado' | 'sustituido';

export type SubstitutionReason =
  | 'no_me_gusta'
  | 'sin_maquina'
  | 'muy_dificil'
  | 'incomodo_o_dolor'
  | 'otra_variante'
  | 'mas_variedad';

export interface SubstitutionHistoryEntry {
  id: string;
  dateStr: string;
  dayId: string;
  fromExerciseId: string;
  fromExerciseName: string;
  toExerciseId: string;
  toExerciseName: string;
  reason: SubstitutionReason;
  note?: string;
  setsAdjusted?: boolean;
}

export interface ExercisePreferenceState {
  acceptedExerciseIds: string[];
  rejectedExerciseIds: string[];
  avoidedExerciseIds: string[];
  temporaryDiscomfortIds: string[];
  preferredEquipmentTags: string[];
  planSlotDecisions: Record<string, ExerciseDecisionStatus>; // key: `${dayId}::${slotIndex}`
  substitutionHistory: SubstitutionHistoryEntry[];
}

export interface BodyMeasurements {
  chestCm: number;
  waistCm: number;
  shouldersCm: number;
  bicepsCm: number;
  forearmsCm: number;
  thighsCm: number;
  calvesCm: number;
  glutesCm: number;
}

export interface BodyMeasurementEntry extends BodyMeasurements {
  id: string;
  dateStr: string;
  weightKg: number;
}

export interface UserAssessment {
  name: string;
  age: number;
  sex: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  experienceLevel: ExperienceLevel;
  monthsWithoutTraining: number;
  currentFitnessLevel: 'bajo' | 'moderado' | 'alto' | 'atletico';
  initialMeasurements: BodyMeasurements;
  selectedGoals: string[];
  primaryGoal: string;
  daysPerWeek: number;
  minutesPerSession: number;
  preferredSchedule: 'mañana' | 'tarde' | 'noche';
  restDays: string[];
  equipmentCategory: 'Gimnasio completo' | 'Gimnasio básico' | 'Entrenamiento en casa' | 'Peso corporal';
  availableEquipment: string[];
  injuries: string[];
  physicalDiscomforts: string;
  movementLimitations: string;
  excludedExercisesText: string;
  personalPreferences: string;
  safetyQuestions: {
    hasCardiovascularCondition: boolean;
    hasAcuteJointPain: boolean;
    hasRecentSurgery: boolean;
    medicalClearanceConfirmed: boolean;
  };
  completedAt: string;
}

export type EquipmentLoadUnitType =
  | 'mancuerna_por_brazo'
  | 'barra_total'
  | 'torre_placas'
  | 'peso_corporal_lastrado';

export type CalibrationStatus = 'estimacion_inicial' | 'carga_verificada';

export interface PlannedExerciseItem {
  exerciseId: string;
  targetSets: number;
  targetReps: number;
  recommendedWeightKg: number;
  restSeconds: number;
  progressionNote: string;
  weightUnitType?: EquipmentLoadUnitType;
  weightUnitLabel?: string; // e.g., 'por mancuerna (por brazo)', 'totales (incluye barra de 20 kg)', 'en torre de placas'
  formattedWeightText?: string; // e.g., '27.5 kg por mancuerna'
  calibrationStatus?: CalibrationStatus;
  targetIntensityText?: string; // e.g., 'RIR 2 · RPE 8 (Esfuerzo óptimo)'
  targetRir?: number;
  targetRpe?: number;
  equipmentIncrementKg?: number;
  prescriptionRationale?: string;
  whenToProgressRule?: string;
}

export interface WorkoutDayPlan {
  id: string;
  dayNumber: number;
  weekdayName: string;
  isRestDay: boolean;
  title: string;
  focusMuscleGroups: MuscleGroup[];
  estimatedDurationMin: number;
  exercises: PlannedExerciseItem[];
}

export interface PlanAdaptationRecord {
  id: string;
  dateStr: string;
  title: string;
  rationale: string;
  loadDeltaPercent: number;
  volumeDeltaSets: number;
  restDeltaSeconds: number;
  focusMuscleGroup: string;
}

export interface WeeklyTrainingPlan {
  id: string;
  planName: string;
  createdAt: string;
  splitType: string;
  weekNumber: number;
  aiDiagnosisSummary: string;
  safetyAlertMessage: string | null;
  progressionRule: string;
  recoveryGuideline: string;
  days: WorkoutDayPlan[];
  adaptationHistory: PlanAdaptationRecord[];
}

export type SetDifficultyRating = 'facil' | 'esperada' | 'dificil' | 'fallo';

export interface SetAIAnalysisResult {
  caseType: 'A' | 'B' | 'C' | 'D';
  headline: string;
  recommendation: string;
  suggestedNextWeightKg: number;
  requiresStopOrSubstitution: boolean;
}

export interface LoggedSet {
  setNumber: number;
  reps: number;
  weightKg: number;
  completed: boolean;
  rpe?: number;
  rir?: number;
  difficulty?: SetDifficultyRating;
  hasPain?: boolean;
  painNote?: string;
  isWarmupCalibration?: boolean;
  aiFeedback?: SetAIAnalysisResult;
}

export interface EndOfExerciseAIEvaluation {
  performanceStatus: 'superado' | 'esperado' | 'inferior' | 'detenido_por_dolor';
  headline: string;
  summary: string;
  loadModificationAdvice: string;
  nextSessionRecommendedWeightKg: number;
  nextSessionFormattedLoad: string;
  nextSessionPrescriptionText: string;
}

export interface LoggedExerciseRecord {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  restSeconds: number;
  sets: LoggedSet[];
  confirmedWorkingWeightKg?: number;
  isCalibratedInSession?: boolean;
  endOfExerciseEvaluation?: EndOfExerciseAIEvaluation;
}

export interface ExerciseMemoryRecord {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  weightUnitType: EquipmentLoadUnitType;
  weightUnitLabel: string;
  equipmentIncrementKg: number;
  isVerifiedLoad: boolean;
  sessionsCount: number;
  initialWeightKg: number;
  lastWeightKg: number;
  bestWeightKg: number;
  loadIncreaseKg: number;
  loadIncreasePercent: number;
  lastCompletedRepsSummary: string;
  bestPerformanceSummary: string;
  totalReps: number;
  totalVolumeKg: number;
  lastDeclaredRpe: number;
  lastDeclaredRir: number;
  lastExecutedDate: string;
  trend: 'progresando' | 'estable' | 'estancado' | 'calibrando';
  nextRecommendedWeightKg: number;
  nextFormattedWeightText: string;
  nextPrescriptionRationale: string;
  loadHistory: Array<{
    dateStr: string;
    maxWeightKg: number;
    volumeKg: number;
    avgReps: number;
    avgRir: number;
    avgRpe: number;
  }>;
}

export interface WorkoutSessionLog {
  id: string;
  planDayId: string;
  workoutName: string;
  dateStr: string;
  durationMinutes: number;
  status: 'completed' | 'skipped';
  focusMuscleGroups: MuscleGroup[];
  exercises: LoggedExerciseRecord[];
  totalVolumeKg: number;
  completedSetsCount: number;
  notes?: string;
}

export type PhotoPose = 'Frente' | 'Lado' | 'Espalda';

export interface ProgressPhotoEntry {
  id: string;
  dateStr: string;
  pose: PhotoPose;
  dataUrl: string;
  weightKg: number;
  notes: string;
}

export interface NotificationPreferences {
  enabled: boolean;
  permissionStatus: 'default' | 'granted' | 'denied';
  trainingTime: string; // HH:MM
  notificationDays: string[];
  frequency: 'diaria' | 'dias_entrenamiento' | 'semanal';
  categories: {
    workoutReminder: boolean;
    nextSessionAlert: boolean;
    restDayReminder: boolean;
    pendingSessionAlert: boolean;
    measurementsReminder: boolean;
    progressPhotoReminder: boolean;
    weeklySummary: boolean;
    motivationalMessages: boolean;
    goalReachedAlerts: boolean;
  };
}

export interface DefinitiveAIAnalysis {
  generatedAt: string;
  executiveSummary: string;
  workingWell: string;
  notWorking: string;
  progressingMuscles: string[];
  laggingMuscles: string[];
  stagnationStatus: string;
  frequencyAssessment: string;
  volumeAdjustment: string;
  recoveryAssessment: string;
  recommendedChanges: string[];
  proposedPlanAdaptation: {
    adaptationTitle: string;
    rationale: string;
    loadDeltaPercent: number;
    volumeDeltaSets: number;
    restDeltaSeconds: number;
    focusMuscleGroup: string;
  };
}
