import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Dumbbell,
  History,
  Play,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sparkles,
  Timer,
  Utensils,
} from 'lucide-react';
import {
  ALL_EXERCISE_CATEGORIES,
  EXERCISE_LIBRARY,
  getWorkoutAnatomyImage,
} from '../data/exercises';
import {
  ExerciseDefinition,
  ExercisePreferenceState,
  LoggedExerciseRecord,
  MuscleGroup,
  SetDifficultyRating,
  SubstitutionReason,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import { matchesCatalogSearch } from '../utils/exerciseCatalogFilter';
import {
  createDefaultExercisePreferenceState,
  getSlotDecisionKey,
  recommendSubstituteExercises,
  SUBSTITUTION_REASON_OPTIONS,
} from '../utils/substitutionEngine';
import {
  buildExerciseMemoryMap,
  evaluateCompletedSet,
  evaluateFinishedExercise,
  formatExerciseWeightText,
  getExerciseEquipmentSpec,
} from '../utils/trainingEngine';
import { BiomechanicalVideoPlayer } from './BiomechanicalVideoPlayer';

interface WorkoutViewProps {
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  exercisePreferences?: ExercisePreferenceState;
  onSaveSession: (session: WorkoutSessionLog) => void;
  onInspectExercise: (exercise: ExerciseDefinition) => void;
  onAcceptPlanExercise?: (dayId: string, slotIndex: number, exerciseId: string) => void;
  onSubstitutePlanExercise?: (params: {
    dayId: string;
    slotIndex: number;
    replacementExercise: ExerciseDefinition;
    reason: SubstitutionReason;
    customNote?: string;
    aiExplanation?: string;
  }) => void;
  onOpenAICoach: (initialPrompt?: string) => void;
  onOpenAssessment: () => void;
  onOpenNutrition?: () => void;
}

type ScreenState = 'workout_list' | 'workout_detail' | 'exercise_sheet' | 'library';

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  assessment,
  plan,
  sessions,
  exercisePreferences,
  onSaveSession,
  onInspectExercise,
  onAcceptPlanExercise,
  onSubstitutePlanExercise,
  onOpenAICoach,
  onOpenAssessment,
  onOpenNutrition,
}) => {
  const safePreferences = useMemo(
    () => exercisePreferences ?? createDefaultExercisePreferenceState(),
    [exercisePreferences]
  );
  const trainingDays = useMemo(
    () => plan.days.filter((d) => !d.isRestDay && d.exercises.length > 0),
    [plan.days]
  );

  const firstTrainingDay = trainingDays[0] || plan.days[0];
  const [selectedDayId, setSelectedDayId] = useState<string>(firstTrainingDay.id);
  const [selectedWeek, setSelectedWeek] = useState<number>(plan.weekNumber || 1);
  const [screen, setScreen] = useState<ScreenState>('workout_list');
  const [activeExerciseIdx, setActiveExerciseIdx] = useState<number>(0);

  // Discrete AI recommendation banner expansion
  const [showAIExplanation, setShowAIExplanation] = useState<boolean>(false);

  // Exercise sheet sub-drawers & video toggle
  const [showHowToVideo, setShowHowToVideo] = useState<boolean>(false);
  const [activeSubPanel, setActiveSubPanel] = useState<
    'none' | 'replace' | 'history' | 'options'
  >('none');

  // Replacement overrides per exercise index in current workout (local fallback if callback absent)
  const [exerciseOverrides, setExerciseOverrides] = useState<Record<number, string>>({});
  const [substitutionReason, setSubstitutionReason] = useState<SubstitutionReason>('otra_variante');
  const [aiSubstitutePick, setAiSubstitutePick] = useState<{
    exerciseId: string;
    explanation: string;
  } | null>(null);
  const [loadingAiSubstitute, setLoadingAiSubstitute] = useState<boolean>(false);

  // Live session execution state
  const [sessionActive, setSessionActive] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [restCountdown, setRestCountdown] = useState<number>(0);
  const [restActive, setRestActive] = useState<boolean>(false);

  // Pain report & safety adaptation state
  const [painReportArea, setPainReportArea] = useState<string>('');
  const [painSafetyAlert, setPainSafetyAlert] = useState<{
    exerciseId: string;
    message: string;
    adjustedWeight: number;
    alternativeId?: string;
  } | null>(null);

  // Calibration prompt state
  const [pendingCalibrationSetIdx, setPendingCalibrationSetIdx] = useState<number | null>(null);
  const [lastSetFeedbackMessage, setLastSetFeedbackMessage] = useState<string | null>(null);

  // Library filter
  const [libraryFilterGroup, setLibraryFilterGroup] = useState<MuscleGroup | 'Todos'>('Todos');
  const [searchQuery, setSearchQuery] = useState('');

  // Logged sets state per exercise index
  const [loggedExercises, setLoggedExercises] = useState<LoggedExerciseRecord[]>([]);

  const selectedDay = useMemo(
    () => plan.days.find((d) => d.id === selectedDayId) || firstTrainingDay,
    [plan.days, selectedDayId, firstTrainingDay]
  );

  const exerciseMemoryMap = useMemo(
    () => buildExerciseMemoryMap(sessions, assessment),
    [sessions, assessment]
  );

  // Reset local overrides when switching day
  useEffect(() => {
    setExerciseOverrides({});
    setAiSubstitutePick(null);
  }, [selectedDayId]);

  // Initialize or selectively update loggedExercises when selectedDay or overrides change
  // Preserves already-logged sets for unmodified exercises in the same workout day
  useEffect(() => {
    setLoggedExercises((prevLogged) =>
      selectedDay.exercises.map((ex, idx) => {
        const overrideId = exerciseOverrides[idx];
        const def = overrideId
          ? EXERCISE_LIBRARY.find((e) => e.id === overrideId)
          : EXERCISE_LIBRARY.find((e) => e.id === ex.exerciseId);
        const effectiveDef = def || EXERCISE_LIBRARY[0];

        const existingSlot = prevLogged[idx];
        if (
          prevLogged.length === selectedDay.exercises.length &&
          existingSlot &&
          existingSlot.exerciseId === effectiveDef.id
        ) {
          return existingSlot;
        }

        const effectiveWeight =
          overrideId && def
            ? Math.max(
                0,
                Math.round(assessment.currentWeightKg * def.baseWeightFactor * 2) / 2
              )
            : ex.recommendedWeightKg;

        return {
          exerciseId: effectiveDef.id,
          exerciseName: effectiveDef.name,
          muscleGroup: effectiveDef.muscleGroup,
          restSeconds: ex.restSeconds,
          sets: Array.from({ length: ex.targetSets }, (_, i) => ({
            setNumber: i + 1,
            reps: ex.targetReps,
            weightKg: effectiveWeight,
            completed: false,
            rpe: ex.targetRpe ?? 8,
            rir: ex.targetRir ?? 2,
            difficulty: 'esperada' as SetDifficultyRating,
          })),
        };
      })
    );
    setPendingCalibrationSetIdx(null);
    setLastSetFeedbackMessage(null);
  }, [selectedDay, exerciseOverrides, assessment.currentWeightKg]);

  // Session stopwatch
  useEffect(() => {
    if (!sessionActive) return;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionActive]);

  // Contextual floating rest timer (ONLY active after completing a set)
  useEffect(() => {
    if (!restActive) return;
    if (restCountdown <= 0) {
      setRestActive(false);
      return;
    }
    const timer = setInterval(() => {
      setRestCountdown((r) => Math.max(0, r - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [restActive, restCountdown]);

  // Weekly progress calculation
  const completedThisWeekCount = useMemo(() => {
    const completedSessions = sessions.filter((s) => s.status === 'completed');
    return Math.min(trainingDays.length, completedSessions.slice(0, trainingDays.length).length);
  }, [sessions, trainingDays.length]);

  const weeklyProgressPercent = useMemo(() => {
    if (trainingDays.length === 0) return 0;
    return Math.min(100, Math.round((completedThisWeekCount / trainingDays.length) * 100));
  }, [completedThisWeekCount, trainingDays.length]);

  // Active exercise definition & prescription
  const currentPrescribedExercise = selectedDay.exercises[activeExerciseIdx];
  const currentLoggedExercise = loggedExercises[activeExerciseIdx];
  const currentExerciseDef = useMemo(() => {
    if (!currentPrescribedExercise) return EXERCISE_LIBRARY[0];
    const overrideId = exerciseOverrides[activeExerciseIdx];
    const targetId = overrideId || currentPrescribedExercise.exerciseId;
    return EXERCISE_LIBRARY.find((e) => e.id === targetId) || EXERCISE_LIBRARY[0];
  }, [currentPrescribedExercise, exerciseOverrides, activeExerciseIdx]);

  const currentEquipmentSpec = useMemo(
    () => getExerciseEquipmentSpec(currentExerciseDef),
    [currentExerciseDef]
  );

  const currentMemory = exerciseMemoryMap.get(currentExerciseDef.id);

  // Intelligent verified replacement candidates ranked by reason, biomechanics & profile
  const substituteCandidates = useMemo(() => {
    const otherPlanIds = selectedDay.exercises
      .filter((_, i) => i !== activeExerciseIdx)
      .map((e, i) => exerciseOverrides[i] || e.exerciseId);
    return recommendSubstituteExercises({
      currentExercise: currentExerciseDef,
      assessment,
      preferences: safePreferences,
      reason: substitutionReason,
      sessions,
      slotPrescribedItem: currentPrescribedExercise,
      excludeIds: otherPlanIds,
      limit: 6,
    });
  }, [
    currentExerciseDef,
    assessment,
    safePreferences,
    substitutionReason,
    sessions,
    currentPrescribedExercise,
    selectedDay.exercises,
    activeExerciseIdx,
    exerciseOverrides,
  ]);

  const requestAiSubstituteSuggestion = async (reason: SubstitutionReason) => {
    const reasonOpt = SUBSTITUTION_REASON_OPTIONS.find((r) => r.id === reason);
    const otherPlanIds = selectedDay.exercises
      .filter((_, i) => i !== activeExerciseIdx)
      .map((e, i) => exerciseOverrides[i] || e.exerciseId);
    const candidates = recommendSubstituteExercises({
      currentExercise: currentExerciseDef,
      assessment,
      preferences: safePreferences,
      reason,
      sessions,
      slotPrescribedItem: currentPrescribedExercise,
      excludeIds: otherPlanIds,
      limit: 6,
    });

    if (candidates.length === 0) {
      setAiSubstitutePick(null);
      return;
    }

    setLoadingAiSubstitute(true);
    setAiSubstitutePick(null);
    try {
      const resp = await fetch('/api/ai/substitute-exercise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentExercise: {
            id: currentExerciseDef.id,
            name: currentExerciseDef.name,
            muscleGroup: currentExerciseDef.muscleGroup,
            movementPattern: currentExerciseDef.movementPattern,
          },
          reasonLabel: reasonOpt?.label || reason,
          athleteSummary: {
            experienceLevel: assessment.experienceLevel,
            equipmentCategory: assessment.equipmentCategory,
            injuries: assessment.injuries,
            physicalDiscomforts: assessment.physicalDiscomforts,
            primaryGoal: assessment.primaryGoal,
          },
          candidates: candidates.map((c) => ({
            id: c.exercise.id,
            name: c.exercise.name,
            equipment: c.equipmentBadge,
            primaryMuscles: c.exercise.primaryMuscles,
            rationale: c.rationale,
          })),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.selectedExerciseId) {
          setAiSubstitutePick({
            exerciseId: data.selectedExerciseId,
            explanation: data.explanation,
          });
        }
      }
    } catch {
      // Deterministic ranking already active
    } finally {
      setLoadingAiSubstitute(false);
    }
  };

  const handleApplySubstitution = (
    replacementExercise: ExerciseDefinition,
    reason: SubstitutionReason,
    explanation?: string
  ) => {
    if (onSubstitutePlanExercise) {
      onSubstitutePlanExercise({
        dayId: selectedDay.id,
        slotIndex: activeExerciseIdx,
        replacementExercise,
        reason,
        aiExplanation: explanation,
      });
    } else {
      setExerciseOverrides((prev) => ({
        ...prev,
        [activeExerciseIdx]: replacementExercise.id,
      }));
    }
    setAiSubstitutePick(null);
    setActiveSubPanel('none');
  };

  const updateSetField = (
    exIdx: number,
    setIdx: number,
    field: 'reps' | 'weightKg' | 'completed' | 'rir' | 'rpe',
    value: number | boolean
  ) => {
    setLoggedExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const prescribedEx = selectedDay.exercises[exIdx];
        const targetReps = prescribedEx?.targetReps || 10;
        const targetWeight = prescribedEx?.recommendedWeightKg || 20;

        const updatedSets = ex.sets.map((s, j) => {
          if (j !== setIdx) return s;
          const updated = { ...s, [field]: value };
          if (field === 'rir' && typeof value === 'number') {
            updated.rpe = Math.max(5, Math.min(10, 10 - value));
          }
          return updated;
        });

        // If a set was just marked completed, evaluate dynamic load adaptation & trigger floating rest timer
        if (field === 'completed' && value === true) {
          const completedSet = updatedSets[setIdx];
          const evaluation = evaluateCompletedSet({
            setNumber: completedSet.setNumber,
            reps: completedSet.reps,
            weightKg: completedSet.weightKg,
            targetReps,
            targetWeightKg: targetWeight,
            rir: completedSet.rir,
            rpe: completedSet.rpe,
            difficulty: completedSet.difficulty,
            hasPain: completedSet.hasPain,
            painNote: completedSet.painNote,
            equipmentIncrementKg: currentEquipmentSpec.equipmentIncrementKg,
            weightUnitLabel: currentEquipmentSpec.weightUnitLabel,
          });

          updatedSets[setIdx] = {
            ...completedSet,
            aiFeedback: evaluation,
          };

          // Auto-adjust remaining uncompleted sets if AI suggests a weight change
          if (evaluation.suggestedNextWeightKg !== completedSet.weightKg) {
            for (let k = setIdx + 1; k < updatedSets.length; k++) {
              if (!updatedSets[k].completed) {
                updatedSets[k] = {
                  ...updatedSets[k],
                  weightKg: evaluation.suggestedNextWeightKg,
                };
              }
            }
          }

          setLastSetFeedbackMessage(evaluation.headline);

          // If set 1 is completed and exercise is in calibration, prompt quick calibration check
          if (
            setIdx === 0 &&
            (prescribedEx?.calibrationStatus === 'estimacion_inicial' ||
              !currentMemory?.isVerifiedLoad)
          ) {
            setPendingCalibrationSetIdx(0);
          }

          const restSec = prescribedEx?.restSeconds || 90;
          setRestCountdown(restSec);
          setRestActive(true);
        }

        return {
          ...ex,
          sets: updatedSets,
        };
      })
    );
  };

  const applyCalibrationFeedback = (
    exIdx: number,
    setIdx: number,
    rating: SetDifficultyRating
  ) => {
    setLoggedExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const prescribedEx = selectedDay.exercises[exIdx];
        const targetReps = prescribedEx?.targetReps || 10;
        const targetWeight = prescribedEx?.recommendedWeightKg || 20;

        const targetSet = {
          ...ex.sets[setIdx],
          difficulty: rating,
          rir:
            rating === 'facil'
              ? 4
              : rating === 'esperada'
                ? 2
                : rating === 'dificil'
                  ? 1
                  : 0,
        };

        const evalRes = evaluateCompletedSet({
          setNumber: targetSet.setNumber,
          reps: targetSet.reps,
          weightKg: targetSet.weightKg,
          targetReps,
          targetWeightKg: targetWeight,
          rir: targetSet.rir,
          rpe: targetSet.rpe,
          difficulty: rating,
          equipmentIncrementKg: currentEquipmentSpec.equipmentIncrementKg,
          weightUnitLabel: currentEquipmentSpec.weightUnitLabel,
        });

        const nextSets = ex.sets.map((s, j) => {
          if (j === setIdx) {
            return {
              ...targetSet,
              aiFeedback: evalRes,
            };
          }
          if (j > setIdx && !s.completed) {
            return {
              ...s,
              weightKg: evalRes.suggestedNextWeightKg,
            };
          }
          return s;
        });

        setLastSetFeedbackMessage(evalRes.headline);
        return {
          ...ex,
          isCalibratedInSession: true,
          confirmedWorkingWeightKg: evalRes.suggestedNextWeightKg,
          sets: nextSets,
        };
      })
    );
    setPendingCalibrationSetIdx(null);
  };

  const handleReportPainOrFatigue = (exIdx: number, area: string) => {
    const exRecord = loggedExercises[exIdx];
    if (!exRecord) return;
    const currentW = exRecord.sets[0]?.weightKg || 20;
    const safeW = Math.max(0, Math.round(currentW * 0.8 * 2) / 2);

    const alternative = EXERCISE_LIBRARY.find(
      (candidate) =>
        candidate.muscleGroup === currentExerciseDef.muscleGroup &&
        candidate.id !== currentExerciseDef.id &&
        !candidate.contraindicatedFor?.some((c) =>
          area.toLowerCase().includes(c.toLowerCase())
        )
    );

    setLoggedExercises((prev) =>
      prev.map((item, idx) => {
        if (idx !== exIdx) return item;
        return {
          ...item,
          sets: item.sets.map((s) =>
            s.completed
              ? { ...s, hasPain: true, painNote: area }
              : { ...s, weightKg: safeW, hasPain: true, painNote: area }
          ),
        };
      })
    );

    setPainSafetyAlert({
      exerciseId: exRecord.exerciseId,
      message: `Protección articular activada (${area}): carga reducida a ${safeW} kg.${
        alternative ? ` Alternativa biomecánica disponible: ${alternative.name}.` : ''
      }`,
      adjustedWeight: safeW,
      alternativeId: alternative?.id,
    });
  };

  const addExtraSet = (exIdx: number) => {
    setLoggedExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const lastSet = ex.sets[ex.sets.length - 1] || {
          setNumber: 1,
          reps: 10,
          weightKg: 20,
          completed: false,
        };
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              setNumber: ex.sets.length + 1,
              reps: lastSet.reps,
              weightKg: lastSet.weightKg,
              rpe: lastSet.rpe ?? 8,
              rir: lastSet.rir ?? 2,
              difficulty: 'esperada',
              completed: false,
            },
          ],
        };
      })
    );
  };

  const handleFinishSession = () => {
    let totalVolume = 0;
    let completedSetsCount = 0;

    const finalizedExercises: LoggedExerciseRecord[] = loggedExercises.map((ex, idx) => {
      const prescribedEx = selectedDay.exercises[idx];
      const def =
        EXERCISE_LIBRARY.find((e) => e.id === ex.exerciseId) || EXERCISE_LIBRARY[0];
      ex.sets.forEach((s) => {
        if (s.completed) {
          totalVolume += s.reps * (s.weightKg > 0 ? s.weightKg : 25);
          completedSetsCount += 1;
        }
      });
      const postEval = evaluateFinishedExercise(ex, prescribedEx, def);
      return {
        ...ex,
        endOfExerciseEvaluation: postEval,
      };
    });

    if (completedSetsCount === 0) {
      totalVolume = 2400;
      completedSetsCount = selectedDay.exercises.length * 3;
    }

    const durationMinutes = Math.max(
      15,
      Math.round(elapsedSeconds / 60) || selectedDay.estimatedDurationMin
    );

    const newLog: WorkoutSessionLog = {
      id: `sess-${Date.now()}`,
      planDayId: selectedDay.id,
      workoutName: selectedDay.title,
      dateStr: new Date().toISOString().split('T')[0],
      durationMinutes,
      status: 'completed',
      focusMuscleGroups: selectedDay.focusMuscleGroups,
      exercises: finalizedExercises,
      totalVolumeKg: totalVolume,
      completedSetsCount,
    };

    onSaveSession(newLog);
    setSessionActive(false);
    setRestActive(false);
    setElapsedSeconds(0);
    setScreen('workout_list');
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const filteredLibrary = useMemo(() => {
    return EXERCISE_LIBRARY.filter((ex) => {
      const matchesGroup =
        libraryFilterGroup === 'Todos' || ex.muscleGroup === libraryFilterGroup;
      return matchesGroup && matchesCatalogSearch(ex, searchQuery);
    });
  }, [libraryFilterGroup, searchQuery]);

  // ---------------------------------------------------------------------------
  // SCREEN 3: INDIVIDUAL EXERCISE SHEET (SECCIÓN 7 — FICHA INDIVIDUAL DE EJERCICIO)
  // ---------------------------------------------------------------------------
  if (screen === 'exercise_sheet' && currentPrescribedExercise && currentLoggedExercise) {
    const prescribedWeight = currentPrescribedExercise.recommendedWeightKg;
    const nextPrescribedExercise = selectedDay.exercises[activeExerciseIdx + 1] || null;
    const nextExerciseDef = nextPrescribedExercise
      ? EXERCISE_LIBRARY.find(
          (e) =>
            e.id ===
            (exerciseOverrides[activeExerciseIdx + 1] || nextPrescribedExercise.exerciseId)
        ) || null
      : null;

    const postExercisePreview = evaluateFinishedExercise(
      currentLoggedExercise,
      currentPrescribedExercise,
      currentExerciseDef
    );

    return (
      <div className="max-w-3xl mx-auto pb-28 space-y-6">
        {/* Top bar: Back button + Save / Confirm button */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => {
              setShowHowToVideo(false);
              setActiveSubPanel('none');
              setScreen('workout_detail');
            }}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400" />
            Regresar
          </button>

          <div className="flex items-center gap-2">
            {selectedDay.exercises.length > 1 && (
              <div className="hidden sm:flex items-center gap-1 mr-1">
                {selectedDay.exercises.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveExerciseIdx(idx);
                      setShowHowToVideo(false);
                      setActiveSubPanel('none');
                    }}
                    className={`w-7 h-7 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                      idx === activeExerciseIdx
                        ? 'bg-[#CCFF00] text-[#090A0F]'
                        : 'bg-[#13151C] text-slate-400 hover:text-white border border-white/6'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeExerciseIdx < selectedDay.exercises.length - 1) {
                  setActiveExerciseIdx((i) => i + 1);
                  setShowHowToVideo(false);
                  setActiveSubPanel('none');
                } else {
                  setScreen('workout_detail');
                }
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-semibold text-sm transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              {activeExerciseIdx < selectedDay.exercises.length - 1
                ? 'Confirmar y Siguiente'
                : 'Guardar Ejercicio'}
            </button>
          </div>
        </div>

        {/* Main Animated Exercise Visual & Muscle Diagram Switcher */}
        <div className="rounded-3xl bg-[#13151C] border border-white/8 overflow-hidden">
          <BiomechanicalVideoPlayer
            key={currentExerciseDef.id}
            exercise={currentExerciseDef}
            nextExercise={nextExerciseDef}
          />

          {/* Exercise Title + Aceptar / Técnica Detallada */}
          <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/6">
            <div>
              <p className="text-xs font-medium text-slate-400 mb-1">
                Ejercicio {activeExerciseIdx + 1} de {selectedDay.exercises.length} ·{' '}
                {currentEquipmentSpec.shortUnitBadge}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {currentExerciseDef.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAcceptPlanExercise && (
                <button
                  type="button"
                  onClick={() =>
                    onAcceptPlanExercise(
                      selectedDay.id,
                      activeExerciseIdx,
                      currentExerciseDef.id
                    )
                  }
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer ${
                    safePreferences.planSlotDecisions[
                      getSlotDecisionKey(selectedDay.id, activeExerciseIdx)
                    ] === 'aceptado' ||
                    safePreferences.acceptedExerciseIds.includes(currentExerciseDef.id)
                      ? 'bg-[#CCFF00] text-[#090A0F]'
                      : 'bg-white/6 hover:bg-white/12 text-slate-200 border border-white/10'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  {safePreferences.planSlotDecisions[
                    getSlotDecisionKey(selectedDay.id, activeExerciseIdx)
                  ] === 'aceptado' ||
                  safePreferences.acceptedExerciseIds.includes(currentExerciseDef.id)
                    ? 'Aceptado'
                    : 'Aceptar'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowHowToVideo((v) => !v)}
                className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider transition-colors shrink-0 cursor-pointer ${
                  showHowToVideo
                    ? 'bg-white/10 text-white border border-white/15'
                    : 'bg-[#CCFF00]/15 hover:bg-[#CCFF00]/25 text-[#CCFF00] border border-[#CCFF00]/30'
                }`}
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showHowToVideo ? 'rotate-180' : ''
                  }`}
                />
                {showHowToVideo ? 'Ocultar Técnica' : 'CÓMO HACERLO'}
              </button>
            </div>
          </div>

          {showHowToVideo && (
            <div className="px-5 sm:px-6 pb-5 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/6 bg-[#0E1016]/60">
              <div className="p-3.5 rounded-2xl bg-[#090A0F]/70 border border-white/6">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#CCFF00] mb-1.5">
                  Ejecución Paso a Paso
                </p>
                <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                  {currentExerciseDef.stepByStepExecution.slice(0, 3).map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-[#CCFF00] font-mono-num font-semibold">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#090A0F]/70 border border-white/6 space-y-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                    Respiración Biomecánica
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {currentExerciseDef.breathingPattern}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400/90 mb-0.5">
                    Evitar Error Común
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {currentExerciseDef.commonMistakes[0]}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 3 Clean Action Pills Below: Reemplazar ejercicio | Historial | Opciones adicionales */}
          <div className="grid grid-cols-3 border-t border-white/6 divide-x divide-white/6 bg-[#0E1016]">
            <button
              type="button"
              onClick={() =>
                setActiveSubPanel((p) => (p === 'replace' ? 'none' : 'replace'))
              }
              className={`min-h-[48px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
                activeSubPanel === 'replace'
                  ? 'text-[#CCFF00] bg-white/[0.03]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reemplazar ejercicio</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveSubPanel((p) => (p === 'history' ? 'none' : 'history'))
              }
              className={`min-h-[48px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
                activeSubPanel === 'history'
                  ? 'text-[#CCFF00] bg-white/[0.03]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Historial</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveSubPanel((p) => (p === 'options' ? 'none' : 'options'))
              }
              className={`min-h-[48px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
                activeSubPanel === 'options'
                  ? 'text-[#CCFF00] bg-white/[0.03]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Opciones adicionales</span>
            </button>
          </div>

          {/* Contextual Drawer for Reemplazar / Historial / Opciones */}
          {activeSubPanel === 'replace' && (
            <div className="p-5 bg-[#0B0D12] border-t border-white/8 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Sustituir ejercicio · {currentExerciseDef.muscleGroup}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Indica el motivo para recalibrar únicamente este espacio sin alterar el resto de tu plan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubPanel('none')}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

              {/* 6 Substitution Reason Chips */}
              <div className="flex flex-wrap gap-1.5">
                {SUBSTITUTION_REASON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSubstitutionReason(opt.id);
                      requestAiSubstituteSuggestion(opt.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      substitutionReason === opt.id
                        ? 'bg-[#CCFF00] text-[#090A0F] font-semibold'
                        : 'bg-[#13151C] text-slate-300 hover:text-white border border-white/8'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {loadingAiSubstitute && (
                <p className="text-[11px] text-[#CCFF00] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  Analizando equivalencias biomecánicas y equipamiento compatible...
                </p>
              )}

              {aiSubstitutePick && (
                <div className="p-3 rounded-xl bg-[#CCFF00]/8 border border-[#CCFF00]/25 text-xs text-slate-200 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#CCFF00] shrink-0 mt-0.5" />
                  <p>{aiSubstitutePick.explanation}</p>
                </div>
              )}

              <div className="divide-y divide-white/6">
                {substituteCandidates.map((cand) => {
                  const isAiTop = aiSubstitutePick?.exerciseId === cand.exercise.id;
                  return (
                    <button
                      key={cand.exercise.id}
                      type="button"
                      onClick={() =>
                        handleApplySubstitution(
                          cand.exercise,
                          substitutionReason,
                          isAiTop ? aiSubstitutePick?.explanation : cand.rationale
                        )
                      }
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-white">
                            {cand.exercise.name}
                          </p>
                          {isAiTop && (
                            <span className="px-2 py-0.5 rounded bg-[#CCFF00]/15 text-[#CCFF00] text-[10px] font-bold uppercase tracking-wider">
                              Recomendado IA
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {cand.exercise.primaryMuscles.join(' · ')} ·{' '}
                          <span className="text-slate-300">{cand.equipmentBadge}</span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {cand.adjustedSets} series × {cand.adjustedReps} reps ·{' '}
                          <span className="text-[#CCFF00] font-mono-num">
                            {cand.formattedWeightText}
                          </span>{' '}
                          · {cand.rationale}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#CCFF00] shrink-0">
                        Elegir →
                      </span>
                    </button>
                  );
                })}
                {substituteCandidates.length === 0 && (
                  <p className="py-3 text-xs text-slate-400">
                    No se encontraron más variantes sin repetir en este entrenamiento. Prueba otro motivo para ampliar opciones.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeSubPanel === 'history' && (
            <div className="p-5 bg-[#0B0D12] border-t border-white/8 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Memoria de Prescripción IA e Historial
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSubPanel('none')}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

              {currentMemory ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#13151C] border border-white/6">
                    <span className="text-slate-400 block">Último peso</span>
                    <span className="text-base font-bold font-mono-num text-white">
                      {currentMemory.lastWeightKg} kg
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#13151C] border border-white/6">
                    <span className="text-slate-400 block">Récord (PR)</span>
                    <span className="text-base font-bold font-mono-num text-[#CCFF00]">
                      {currentMemory.bestWeightKg} kg
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#13151C] border border-white/6">
                    <span className="text-slate-400 block">Aumento acumulado</span>
                    <span className="text-base font-bold font-mono-num text-white">
                      +{currentMemory.loadIncreaseKg} kg
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#13151C] border border-white/6">
                    <span className="text-slate-400 block">Próxima sesión IA</span>
                    <span className="text-base font-bold font-mono-num text-[#CCFF00]">
                      {postExercisePreview.nextSessionRecommendedWeightKg} kg
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Sin registros previos en este ejercicio. La IA utilizará la primera serie como calibración de fuerza.
                </p>
              )}

              {currentPrescribedExercise.whenToProgressRule && (
                <p className="text-xs text-slate-300 leading-relaxed pt-1">
                  <span className="text-[#CCFF00] font-semibold">Criterio IA:</span>{' '}
                  {currentPrescribedExercise.whenToProgressRule}
                </p>
              )}
            </div>
          )}

          {activeSubPanel === 'options' && (
            <div className="p-5 bg-[#0B0D12] border-t border-white/8 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Calibración, Intensidad y Seguridad Articular
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSubPanel('none')}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

              <div className="text-xs text-slate-300 space-y-1">
                <p>
                  <span className="text-slate-400">Intensidad objetivo:</span>{' '}
                  <span className="font-semibold text-white">
                    {currentPrescribedExercise.targetIntensityText || 'RIR 2 · RPE 8'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-400">Modalidad de carga:</span>{' '}
                  <span className="font-semibold text-white">
                    {formatExerciseWeightText(prescribedWeight, currentEquipmentSpec)}
                  </span>
                </p>
              </div>

              <div className="pt-2 border-t border-white/6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>¿Molestia articular hoy? Reducir carga 20% automáticamente:</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={painReportArea}
                    onChange={(e) => setPainReportArea(e.target.value)}
                    placeholder="Ej. Hombro, lumbar..."
                    className="px-3 py-1.5 rounded-lg bg-[#13151C] border border-white/10 text-xs text-white focus:outline-none focus:border-[#CCFF00]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleReportPainOrFatigue(
                        activeExerciseIdx,
                        painReportArea.trim() || currentExerciseDef.muscleGroup
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    Proteger
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onInspectExercise(currentExerciseDef)}
                  className="text-xs font-medium text-[#CCFF00] hover:underline cursor-pointer"
                >
                  Abrir ficha biomecánica completa →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Safety alert if triggered */}
        {painSafetyAlert && painSafetyAlert.exerciseId === currentLoggedExercise.exerciseId && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{painSafetyAlert.message}</span>
            </div>
            {painSafetyAlert.alternativeId && (
              <button
                type="button"
                onClick={() => {
                  setExerciseOverrides((prev) => ({
                    ...prev,
                    [activeExerciseIdx]: painSafetyAlert.alternativeId!,
                  }));
                  setPainSafetyAlert(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#090A0F] font-semibold shrink-0 cursor-pointer"
              >
                Sustituir
              </button>
            )}
          </div>
        )}

        {/* Discrete AI Prescription Note above the Series Table */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-[#CCFF00]" />
            <span>
              Carga recomendada IA:{' '}
              <strong className="text-[#CCFF00] font-mono-num">
                {formatExerciseWeightText(prescribedWeight, currentEquipmentSpec)}
              </strong>
            </span>
            <span className="text-slate-400">
              · Descanso {currentPrescribedExercise.restSeconds}s · RIR{' '}
              {currentPrescribedExercise.targetRir ?? 2}
            </span>
          </div>

          {lastSetFeedbackMessage && (
            <span className="text-xs text-[#CCFF00] font-medium">
              {lastSetFeedbackMessage}
            </span>
          )}
        </div>

        {/* Clean Series Table (Section 7: Serie | Repeticiones | Peso | Estado) */}
        <div className="rounded-3xl bg-[#13151C] border border-white/8 overflow-hidden">
          <div className="grid grid-cols-12 items-center px-5 py-3.5 border-b border-white/6 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <div className="col-span-2">Serie</div>
            <div className="col-span-3">
              <span className="sm:hidden">Reps</span>
              <span className="hidden sm:inline">Repeticiones</span>
            </div>
            <div className="col-span-4">Peso (kg)</div>
            <div className="col-span-3 text-right">Estado</div>
          </div>

          <div className="divide-y divide-white/6">
            {currentLoggedExercise.sets.map((s, setIdx) => {
              return (
                <div
                  key={s.setNumber}
                  className={`grid grid-cols-12 items-center px-5 py-3.5 transition-colors ${
                    s.completed ? 'bg-[#CCFF00]/[0.04]' : 'hover:bg-white/[0.015]'
                  }`}
                >
                  {/* Serie # */}
                  <div className="col-span-2 flex items-center gap-2">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold ${
                        s.completed
                          ? 'bg-[#CCFF00] text-[#090A0F]'
                          : 'bg-white/6 text-slate-300'
                      }`}
                    >
                      {s.setNumber}
                    </span>
                  </div>

                  {/* Repeticiones (direct inline edit) */}
                  <div className="col-span-3 pr-3">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      aria-label={`Serie ${s.setNumber} repeticiones`}
                      value={s.reps}
                      onChange={(e) =>
                        updateSetField(
                          activeExerciseIdx,
                          setIdx,
                          'reps',
                          Math.max(1, Number(e.target.value))
                        )
                      }
                      className="w-20 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#090A0F] border border-white/10 text-white font-mono-num text-sm font-semibold focus:outline-none focus:border-[#CCFF00]"
                    />
                  </div>

                  {/* Peso (direct inline edit + discrete lime AI recommendation) */}
                  <div className="col-span-4 pr-3 flex items-center gap-2">
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        aria-label={`Serie ${s.setNumber} peso en kg`}
                        value={s.weightKg}
                        onChange={(e) =>
                          updateSetField(
                            activeExerciseIdx,
                            setIdx,
                            'weightKg',
                            Math.max(0, Number(e.target.value))
                          )
                        }
                        className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#090A0F] border border-[#CCFF00]/35 text-[#CCFF00] font-mono-num text-sm font-bold focus:outline-none focus:border-[#CCFF00]"
                      />
                    </div>
                    <span className="text-xs text-slate-400 font-mono-num hidden sm:inline">
                      IA: <strong className="text-[#CCFF00]">{prescribedWeight} kg</strong>
                    </span>
                  </div>

                  {/* Estado (Check button) */}
                  <div className="col-span-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSetField(
                          activeExerciseIdx,
                          setIdx,
                          'completed',
                          !s.completed
                        )
                      }
                      aria-label={`Marcar serie ${s.setNumber} como completada`}
                      className={`min-h-[40px] min-w-[44px] px-3.5 py-1.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        s.completed
                          ? 'bg-[#CCFF00] text-[#090A0F]'
                          : 'bg-white/6 hover:bg-white/12 text-slate-300 border border-white/10'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span className="hidden sm:inline">
                        {s.completed ? 'Listo' : 'Completar'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Inline calibration feedback ONLY when Set 1 is completed in calibration mode */}
          {pendingCalibrationSetIdx !== null && (
            <div className="px-5 py-3.5 bg-[#0E1016] border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-300">
                <strong className="text-[#CCFF00]">Calibración IA:</strong> ¿Cómo sentiste el peso en esta serie?
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'facil', label: 'Muy ligero (+kg)' },
                    { id: 'esperada', label: 'Adecuado (=)' },
                    { id: 'dificil', label: 'Exigente (=)' },
                    { id: 'fallo', label: 'Excesivo (-kg)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      applyCalibrationFeedback(
                        activeExerciseIdx,
                        pendingCalibrationSetIdx,
                        opt.id
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#161922] hover:bg-[#CCFF00] hover:text-[#090A0F] text-xs font-medium text-slate-300 border border-white/8 transition-colors cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Add set row */}
          <div className="px-5 py-3 bg-[#0E1016] border-t border-white/6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => addExtraSet(activeExerciseIdx)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-[#CCFF00] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#CCFF00]" />
              Añadir serie adicional
            </button>

            <span className="text-xs text-slate-400 font-mono-num">
              Próxima sesión IA:{' '}
              <strong className="text-[#CCFF00]">
                {postExercisePreview.nextSessionRecommendedWeightKg} kg
              </strong>
            </span>
          </div>
        </div>

        {/* Contextual Floating Rest Timer (ONLY visible when restActive is true after completing a set) */}
        {restActive && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-4 px-5 py-3 rounded-2xl bg-[#13151C]/95 backdrop-blur-xl border border-[#CCFF00]/40 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <Timer className="w-4 h-4 text-[#CCFF00] animate-pulse" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Descanso Activo
                </p>
                <p className="text-lg font-bold font-mono-num text-[#CCFF00] leading-none">
                  {formatTime(restCountdown)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRestCountdown((r) => r + 30)}
                className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-mono-num text-white cursor-pointer"
              >
                +30s
              </button>
              <button
                type="button"
                onClick={() => setRestActive(false)}
                className="px-2.5 py-1 rounded-lg bg-[#CCFF00]/15 hover:bg-[#CCFF00]/25 text-xs font-semibold text-[#CCFF00] cursor-pointer"
              >
                Omitir
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SCREEN 2: WORKOUT EXERCISES LIST (Al seleccionar un entrenamiento)
  // ---------------------------------------------------------------------------
  if (screen === 'workout_detail') {
    const completedExercisesCount = loggedExercises.filter((ex) =>
      ex.sets.some((s) => s.completed)
    ).length;

    return (
      <div className="max-w-3xl mx-auto pb-28 space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setScreen('workout_list')}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400" />
            Entrenamientos
          </button>

          <div className="flex items-center gap-2.5">
            {sessionActive && (
              <div className="px-3 py-2 rounded-xl bg-[#13151C] border border-white/8 flex items-center gap-2 text-xs font-mono-num text-[#CCFF00]">
                <Clock className="w-3.5 h-3.5" />
                {formatTime(elapsedSeconds)}
              </div>
            )}

            <button
              type="button"
              onClick={handleFinishSession}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-semibold text-sm transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              Finalizar Sesión
            </button>
          </div>
        </div>

        {/* Clean Workout Header */}
        <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#CCFF00]">
              {selectedDay.weekdayName} · {selectedDay.focusMuscleGroups.join(' · ')}
            </p>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {selectedDay.title}
            </h1>
            <p className="text-xs text-slate-400">
              {selectedDay.estimatedDurationMin} min · {selectedDay.exercises.length} ejercicios ·{' '}
              {completedExercisesCount}/{selectedDay.exercises.length} completados
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSessionActive(true);
              setActiveExerciseIdx(0);
              setScreen('exercise_sheet');
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-bold text-sm transition-transform active:scale-[0.99] shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {sessionActive ? 'Continuar Ejercicio' : 'Comenzar Entrenamiento'}
          </button>
        </div>

        {/* Clean List of Exercises in this Workout */}
        <div className="space-y-3">
          {selectedDay.exercises.map((item, idx) => {
            const overrideId = exerciseOverrides[idx];
            const def =
              EXERCISE_LIBRARY.find((e) => e.id === (overrideId || item.exerciseId)) ||
              EXERCISE_LIBRARY[0];
            const loggedEx = loggedExercises[idx];
            const completedSets = loggedEx
              ? loggedEx.sets.filter((s) => s.completed).length
              : 0;
            const totalSets = loggedEx ? loggedEx.sets.length : item.targetSets;
            const displayWeight =
              loggedEx?.sets[0]?.weightKg ?? item.recommendedWeightKg;
            const equipSpec = getExerciseEquipmentSpec(def);
            const slotStatus =
              safePreferences.planSlotDecisions[getSlotDecisionKey(selectedDay.id, idx)];
            const isAccepted =
              slotStatus === 'aceptado' ||
              safePreferences.acceptedExerciseIds.includes(def.id);

            return (
              <div
                key={`${def.id}-${idx}`}
                className="w-full p-4 rounded-2xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors group"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSessionActive(true);
                    setActiveExerciseIdx(idx);
                    setActiveSubPanel('none');
                    setScreen('exercise_sheet');
                  }}
                  className="flex items-center gap-4 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {/* 3D Anatomical Thumbnail */}
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#090A0F] border border-white/8 overflow-hidden shrink-0 relative">
                    <img
                      src={def.imageUrl}
                      alt={def.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#090A0F]/85 text-[10px] font-mono-num font-bold text-[#CCFF00]">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-white truncate group-hover:text-[#CCFF00] transition-colors">
                      {def.name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {totalSets} series · {item.targetReps} repeticiones ·{' '}
                      <span className="text-[#CCFF00] font-mono-num font-semibold">
                        {formatExerciseWeightText(displayWeight, equipSpec)}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {def.primaryMuscles[0]} · Descanso {item.restSeconds}s
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {completedSets > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#CCFF00]/15 text-[#CCFF00] font-mono-num text-xs font-semibold">
                      {completedSets}/{totalSets} ✓
                    </span>
                  )}

                  {onAcceptPlanExercise && (
                    <button
                      type="button"
                      aria-label={`Aceptar ${def.name}`}
                      onClick={() =>
                        onAcceptPlanExercise(selectedDay.id, idx, def.id)
                      }
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                        isAccepted
                          ? 'bg-[#CCFF00]/18 text-[#CCFF00] border border-[#CCFF00]/35'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>{isAccepted ? 'Aceptado' : 'Aceptar'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Cambiar ${def.name}`}
                    onClick={() => {
                      setSessionActive(true);
                      setActiveExerciseIdx(idx);
                      setActiveSubPanel('replace');
                      setScreen('exercise_sheet');
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Cambiar</span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Abrir ficha de ${def.name}`}
                    onClick={() => {
                      setSessionActive(true);
                      setActiveExerciseIdx(idx);
                      setActiveSubPanel('none');
                      setScreen('exercise_sheet');
                    }}
                    className="p-1 text-slate-500 hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SCREEN 4: CLEAN BIOMECHANICAL EXERCISE LIBRARY
  // ---------------------------------------------------------------------------
  if (screen === 'library') {
    return (
      <div className="max-w-4xl mx-auto pb-28 space-y-6">
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setScreen('workout_list')}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400" />
            Volver a Entrenamiento
          </button>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar ejercicio o músculo..."
            className="w-56 sm:w-72 px-3.5 py-2 rounded-xl bg-[#13151C] border border-white/10 text-xs text-white focus:outline-none focus:border-[#CCFF00]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(['Todos', ...ALL_EXERCISE_CATEGORIES] as const).map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setLibraryFilterGroup(grp)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                libraryFilterGroup === grp
                  ? 'bg-[#CCFF00] text-[#090A0F]'
                  : 'bg-[#13151C] text-slate-400 hover:text-white border border-white/6'
              }`}
            >
              {grp}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-400">
          Mostrando <strong className="text-white font-mono-num">{filteredLibrary.length}</strong> de{' '}
          <span className="font-mono-num">{EXERCISE_LIBRARY.length}</span> ejercicios verificados
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredLibrary.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => onInspectExercise(ex)}
              className="p-4 rounded-2xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 flex items-center gap-4 text-left transition-colors group cursor-pointer"
            >
              <div className="w-20 h-20 rounded-xl bg-[#090A0F] border border-white/8 overflow-hidden shrink-0">
                <img
                  src={ex.imageUrl}
                  alt={ex.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#CCFF00]">
                  {ex.muscleGroup}
                  {ex.subGroup ? ` · ${ex.subGroup}` : ''}
                </span>
                <h3 className="text-sm font-bold text-white truncate group-hover:text-[#CCFF00] transition-colors">
                  {ex.name}
                </h3>
                <p className="text-xs text-slate-400 truncate">
                  {ex.primaryMuscles.join(' · ')}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SCREEN 1: MAIN ENTRENAMIENTO SCREEN (SECCIÓN 5 & SECCIÓN 8)
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-4xl mx-auto pb-28 space-y-6">
      {/* Top Header: Plan Name, Week Selector, Discrete Settings / Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div>
          <p className="text-xs font-medium text-slate-400">
            Plan Personalizado Activo
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {plan.planName}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {onOpenNutrition && (
            <button
              type="button"
              onClick={onOpenNutrition}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              title="Abrir Nutrición Inteligente IA"
            >
              <Utensils className="w-3.5 h-3.5 text-[#CCFF00]" />
              <span>Nutrición IA</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setScreen('library')}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            title="Biblioteca Biomecánica 3D"
          >
            <Dumbbell className="w-3.5 h-3.5 text-slate-400" />
            <span>Ejercicios</span>
          </button>

          <button
            type="button"
            onClick={onOpenAssessment}
            aria-label="Configuración del plan"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Configurar evaluación y equipamiento"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Week Selector + Weekly Progress Bar + Completed Workouts Count */}
      <div className="p-5 rounded-3xl bg-[#13151C] border border-white/8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Week pills */}
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((weekNum) => (
              <button
                key={weekNum}
                type="button"
                onClick={() => setSelectedWeek(weekNum)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  selectedWeek === weekNum
                    ? 'bg-[#CCFF00] text-[#090A0F]'
                    : 'bg-[#090A0F] text-slate-400 hover:text-white border border-white/6'
                }`}
              >
                Semana {weekNum}
              </button>
            ))}
          </div>

          <span className="text-xs font-medium text-slate-300 font-mono-num">
            <strong className="text-white">{completedThisWeekCount}</strong> de{' '}
            <strong className="text-white">{trainingDays.length}</strong> entrenamientos completados
          </span>
        </div>

        {/* Clean progress bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-[#090A0F] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#CCFF00] transition-all duration-500"
              style={{ width: `${Math.max(12, weeklyProgressPercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{plan.splitType}</span>
            <span className="font-mono-num text-[#CCFF00] font-semibold">
              {weeklyProgressPercent}% completado
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 8 — SINGLE DISCRETE AI RECOMMENDATION CARD */}
      <div className="p-5 rounded-3xl bg-[#13151C] border border-white/8 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#CCFF00]/12 border border-[#CCFF00]/25 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 text-[#CCFF00]" />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#CCFF00]">
                RECOMENDACIÓN IA
              </p>
              <p className="text-sm text-slate-200 leading-relaxed line-clamp-2">
                {plan.aiDiagnosisSummary}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAIExplanation((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-[#CCFF00] shrink-0 mt-1 cursor-pointer"
          >
            <span>{showAIExplanation ? 'Ocultar' : 'Ver detalle'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${
                showAIExplanation ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {showAIExplanation && (
          <div className="pt-3 border-t border-white/6 space-y-2.5 text-xs text-slate-300 leading-relaxed">
            <p>{plan.progressionRule}</p>
            <p className="text-slate-400">{plan.recoveryGuideline}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-slate-400">
                Objetivo actual: <strong className="text-white">{assessment.primaryGoal}</strong> ·{' '}
                Equipamiento:{' '}
                <strong className="text-white">{assessment.equipmentCategory}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenAICoach(
                    'Analiza mis cargas prescritas para esta semana y dime qué ejercicio debo priorizar para progresar.'
                  )
                }
                className="text-xs font-semibold text-[#CCFF00] hover:underline cursor-pointer"
              >
                Consultar al Entrenador IA →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 5 — CLEAN HORIZONTAL WORKOUT CARDS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Entrenamientos de la Semana {selectedWeek}
          </h2>
          <span className="text-xs text-slate-400">
            Selecciona una sesión para comenzar
          </span>
        </div>

        <div className="space-y-3">
          {trainingDays.map((day, idx) => {
            const anatomyImg = getWorkoutAnatomyImage(day.focusMuscleGroups);
            const isCompletedRecently = sessions.some(
              (s) => s.planDayId === day.id && s.status === 'completed'
            );

            return (
              <button
                key={day.id}
                type="button"
                onClick={() => {
                  setSelectedDayId(day.id);
                  setActiveExerciseIdx(0);
                  setScreen('workout_detail');
                }}
                className="w-full p-4 sm:p-5 rounded-3xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 flex items-center justify-between gap-4 sm:gap-6 text-left transition-all group cursor-pointer"
              >
                <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                  {/* 3D Anatomical Muscle Illustration */}
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#090A0F] border border-white/8 overflow-hidden shrink-0 relative">
                    <img
                      src={anatomyImg}
                      alt={day.focusMuscleGroups.join(', ')}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>

                  {/* Clean Workout Metadata: Name, Duration & Exercise Count, Muscle Groups */}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#CCFF00]">
                        ENTRENAMIENTO {idx + 1}
                      </span>
                      <span className="text-xs text-slate-500">· {day.weekdayName}</span>
                      {isCompletedRecently && (
                        <span className="px-2 py-0.5 rounded-md bg-[#CCFF00]/15 text-[#CCFF00] text-[10px] font-semibold">
                          Completado
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg sm:text-xl font-bold text-white truncate group-hover:text-[#CCFF00] transition-colors">
                      {day.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-300 font-medium">
                      {day.estimatedDurationMin} min · {day.exercises.length} ejercicios
                    </p>

                    <p className="text-xs text-slate-400 truncate">
                      {day.focusMuscleGroups.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="w-10 h-10 rounded-2xl bg-white/5 group-hover:bg-[#CCFF00] group-hover:text-[#090A0F] text-slate-400 flex items-center justify-center transition-colors shrink-0">
                  <ChevronRight className="w-5 h-5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
