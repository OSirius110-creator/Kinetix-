import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Send,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  BodyMeasurementEntry,
  DefinitiveAIAnalysis,
  ProgressPhotoEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import {
  NutritionAssessment,
  NutritionalTargets,
} from '../types/nutrition';
import { calculateProgressStats } from '../utils/trainingEngine';

interface AICoachModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'analysis' | 'chat';
  initialPrompt?: string;
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  measurements: BodyMeasurementEntry[];
  photos: ProgressPhotoEntry[];
  nutritionAssessment?: NutritionAssessment;
  nutritionalTargets?: NutritionalTargets;
  todayNutritionSummary?: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    hydrationMl: number;
  };
  onApplyPlanAdaptation: (
    adaptation: DefinitiveAIAnalysis['proposedPlanAdaptation'],
    hasFatigueOrPain: boolean
  ) => void;
}

const SUGGESTED_QUESTIONS = [
  '¿Qué debo comer después de entrenar?',
  '¿Cuántas proteínas llevo hoy?',
  '¿Qué puedo desayunar para ganar masa muscular?',
  '¿Qué alimentos puedo utilizar para sustituir el pollo?',
  '¿Estoy consumiendo suficientes calorías?',
  '¿Qué puedo comer antes de entrenar?',
  '¿Cómo puedo organizar mi alimentación esta semana?',
  '¿Qué entrenamiento me corresponde hoy?',
  '¿Debo aumentar el peso?',
];

export const AICoachModal: React.FC<AICoachModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'analysis',
  initialPrompt,
  assessment,
  plan,
  sessions,
  measurements,
  photos,
  nutritionAssessment,
  nutritionalTargets,
  todayNutritionSummary,
  onApplyPlanAdaptation,
}) => {
  const [activeTab, setActiveTab] = useState<'analysis' | 'chat'>(initialTab);
  const [analysis, setAnalysis] = useState<DefinitiveAIAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [fatigueNotes, setFatigueNotes] = useState('');
  const [hasFatigueToggle, setHasFatigueToggle] = useState(false);
  const [adaptationAppliedMsg, setAdaptationAppliedMsg] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: `Hola ${assessment.name}. Soy tu Entrenador Personal y Nutricionista Deportivo IA. Tengo sincronizados tu plan de entrenamiento (${plan.planName}), tus ${sessions.filter((s) => s.status === 'completed').length} sesiones completadas, tus objetivos nutricionales (${nutritionalTargets?.targetCalories || 2650} kcal · ${nutritionalTargets?.proteinG || 156} g proteína) y tu ingesta de hoy (${todayNutritionSummary?.calories || 0} kcal · ${todayNutritionSummary?.proteinG || 0} g proteína). ¿En qué te ayudo hoy?`,
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    if (initialPrompt) {
      setActiveTab('chat');
      setChatInput(initialPrompt);
    }
  }, [initialPrompt]);

  if (!isOpen) return null;

  const stats30 = calculateProgressStats(sessions, 30, undefined, assessment.daysPerWeek);

  const runDefinitiveAnalysis = async () => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    setAdaptationAppliedMsg(null);

    try {
      const response = await fetch('/api/ai/definitive-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assessment: {
            name: assessment.name,
            age: assessment.age,
            currentWeightKg: assessment.currentWeightKg,
            targetWeightKg: assessment.targetWeightKg,
            experienceLevel: assessment.experienceLevel,
            primaryGoal: assessment.primaryGoal,
            daysPerWeek: assessment.daysPerWeek,
            injuries: assessment.injuries,
            physicalDiscomforts: assessment.physicalDiscomforts,
          },
          activePlan: {
            planName: plan.planName,
            splitType: plan.splitType,
            weekNumber: plan.weekNumber,
          },
          workoutHistory: sessions.slice(-10).map((s) => ({
            date: s.dateStr,
            name: s.workoutName,
            status: s.status,
            volumeKg: s.totalVolumeKg,
            sets: s.completedSetsCount,
          })),
          muscleVolumeMap: stats30.muscleGroupStats,
          measurementsHistory: measurements,
          authorizedPhotosCount: photos.length,
          fatigueOrPainNotes: hasFatigueToggle
            ? `Fatiga o molestia activa reportada: ${fatigueNotes || 'Requiere descarga preventiva'}`
            : fatigueNotes,
          nutritionContext: {
            primaryNutritionalGoal: nutritionAssessment?.primaryNutritionalGoal,
            dietPattern: nutritionAssessment?.dietPattern,
            targets: nutritionalTargets,
            todayLogged: todayNutritionSummary,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo completar el Análisis Definitivo IA');
      }

      setAnalysis({
        generatedAt: new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        ...data,
      });
    } catch (err: unknown) {
      setAnalysisError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleSendChatMessage = async (questionText?: string) => {
    const textToSend = (questionText ?? chatInput).trim();
    if (!textToSend || chatLoading) return;

    const updatedHistory = [...chatMessages, { role: 'user' as const, text: textToSend }];
    setChatMessages(updatedHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const nextTrainingDay = plan.days.find((d) => !d.isRestDay) || plan.days[0];
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: updatedHistory,
          athleteContext: {
            profile: {
              name: assessment.name,
              age: assessment.age,
              weightKg: assessment.currentWeightKg,
              targetWeightKg: assessment.targetWeightKg,
              experience: assessment.experienceLevel,
              primaryGoal: assessment.primaryGoal,
              discomforts: assessment.physicalDiscomforts,
            },
            nutritionProfile: {
              primaryNutritionalGoal: nutritionAssessment?.primaryNutritionalGoal,
              dietPattern: nutritionAssessment?.dietPattern,
              allergies: nutritionAssessment?.allergiesAndIntolerances,
              dailyTargets: nutritionalTargets,
              todayConsumed: todayNutritionSummary,
            },
            todayRecommendedWorkout: nextTrainingDay,
            progressLast30Days: {
              completedWorkouts: stats30.completedWorkouts,
              skippedWorkouts: stats30.skippedWorkouts,
              totalVolumeKg: stats30.totalVolumeKg,
              consistencyPercent: stats30.weeklyConsistencyPercent,
              underworkedMuscles: stats30.underworkedMuscles,
              imbalanceAlerts: stats30.imbalanceAlerts,
              topExercises: stats30.exerciseStats.slice(0, 5),
            },
            latestBodyMeasurements: measurements[measurements.length - 1],
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Error al consultar al Entrenador IA');
      }

      setChatMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch {
      // Deterministic contextual answer using real training + nutrition profile if offline
      const protConsumed = todayNutritionSummary?.proteinG ?? 0;
      const protTarget = nutritionalTargets?.proteinG ?? 150;
      const kcalConsumed = todayNutritionSummary?.calories ?? 0;
      const kcalTarget = nutritionalTargets?.targetCalories ?? 2500;
      const fallbackReply = `Según tus registros reales de hoy, llevas ${protConsumed} g de proteína de tu objetivo diario de ${protTarget} g (${Math.max(0, Math.round(protTarget - protConsumed))} g restantes) y ${kcalConsumed} kcal de ${kcalTarget} kcal. Para acompañar tu sesión programada del plan "${plan.planName}", te recomiendo distribuir los gramos restantes en una comida post-entreno con proteína magra (pechuga de pollo, pescado blanco, huevos o tofu) y carbohidratos complejos (arroz, papa/batata o avena).`;
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: fallbackReply,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-coach-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[#12151E] border border-[#CCFF00]/40 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0D1017] border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#CCFF00] text-[#090A0F] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#CCFF00]">
                MOTOR CENTRAL DE INTELIGENCIA ARTIFICIAL
              </p>
              <h2
                id="ai-coach-modal-title"
                className="text-xl font-bold font-display text-[#F4F6F8]"
              >
                Entrenador Personal IA & Análisis Definitivo
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#181C28] border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('analysis')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'analysis'
                    ? 'bg-[#CCFF00] text-[#090A0F]'
                    : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                }`}
              >
                Análisis Definitivo IA
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'chat'
                    ? 'bg-[#CCFF00] text-[#090A0F]'
                    : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                }`}
              >
                Entrenador Conversacional
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar asistente IA"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-[#F4F6F8]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* MODULE 9: ANÁLISIS DEFINITIVO IA TAB */}
        {activeTab === 'analysis' && (
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#F4F6F8]">
                    Auditoría Integral de Rendimiento, Volumen y Recuperación
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Cruza evaluación inicial, {stats30.completedWorkouts} sesiones completadas, {stats30.skippedWorkouts} omitidas, evolución de cargas y medidas corporales.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={analysisLoading}
                  onClick={runDefinitiveAnalysis}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-50 text-[#090A0F] font-bold text-xs flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  {analysisLoading ? 'Procesando Datos Reales...' : 'Ejecutar Análisis Definitivo IA'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10">
                <label className="flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasFatigueToggle}
                    onChange={(e) => setHasFatigueToggle(e.target.checked)}
                    className="rounded accent-[#CCFF00]"
                  />
                  <span>Reportar fatiga acumulada, dolor articular o sueño insuficiente</span>
                </label>

                <input
                  type="text"
                  placeholder="Nota opcional para la IA (ej. fatiga lumbar o buena energía)"
                  value={fatigueNotes}
                  onChange={(e) => setFatigueNotes(e.target.value)}
                  className="flex-1 min-w-[220px] rounded-xl bg-[#12151E] border border-white/10 px-3 py-1.5 text-xs text-[#F4F6F8]"
                />
              </div>
            </div>

            {analysisError && (
              <div className="p-4 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#F4F6F8] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                <span>{analysisError}</span>
              </div>
            )}

            {analysis ? (
              <div className="space-y-5">
                {/* Executive Narrative Conclusion */}
                <div className="p-5 rounded-2xl bg-[#CCFF00]/10 border border-[#CCFF00]/40 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#CCFF00] font-semibold">
                    <span>CONCLUSIÓN EJECUTIVA ACCIONABLE</span>
                    <span>Generado a las {analysis.generatedAt}</span>
                  </div>
                  <p className="text-sm text-[#F4F6F8] leading-relaxed">
                    "{analysis.executiveSummary}"
                  </p>
                </div>

                {/* 9 Diagnostic Pillars Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#10B981]">01. Qué está funcionando</p>
                    <p className="text-xs text-[#F4F6F8] mt-1 leading-relaxed">
                      {analysis.workingWell}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F59E0B]">02. Qué necesita corrección</p>
                    <p className="text-xs text-[#F4F6F8] mt-1 leading-relaxed">
                      {analysis.notWorking}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#CCFF00]">
                      03. Músculos en Progresión Activa
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {analysis.progressingMuscles.join(' · ')}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F59E0B]">
                      04. Músculos que requieren más atención
                    </p>
                    <p className="text-xs text-[#F4F6F8] mt-1">
                      {analysis.laggingMuscles.join(' · ')}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F4F6F8]">05. Análisis de Estancamiento</p>
                    <p className="text-xs text-[#94A3B8] mt-1">{analysis.stagnationStatus}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F4F6F8]">
                      06. Frecuencia Semanal de Entrenamiento
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-1">{analysis.frequencyAssessment}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F4F6F8]">
                      07. Ajuste de Volumen de Trabajo
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-1">{analysis.volumeAdjustment}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                    <p className="text-xs font-bold text-[#F4F6F8]">08. Estado de Recuperación</p>
                    <p className="text-xs text-[#94A3B8] mt-1">{analysis.recoveryAssessment}</p>
                  </div>
                </div>

                {/* 09. Concrete Modifications & Automatic Plan Adaptation */}
                <div className="p-5 rounded-2xl bg-[#181C28] border border-[#CCFF00]/40 space-y-4">
                  <div>
                    <p className="text-xs font-bold text-[#CCFF00]">
                      09. Modificaciones Recomendadas y Adaptación Automática del Plan
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-[#F4F6F8]">
                      {analysis.recommendedChanges.map((change, i) => (
                        <li key={i}>• {change}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-[#12151E] border border-white/10 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#F4F6F8]">
                        Propuesta: {analysis.proposedPlanAdaptation.adaptationTitle}
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        {analysis.proposedPlanAdaptation.rationale}
                      </p>
                      <p className="text-[11px] font-mono-num text-[#CCFF00]">
                        Ajuste carga: {analysis.proposedPlanAdaptation.loadDeltaPercent}% · Series:{' '}
                        {analysis.proposedPlanAdaptation.volumeDeltaSets >= 0
                          ? `+${analysis.proposedPlanAdaptation.volumeDeltaSets}`
                          : analysis.proposedPlanAdaptation.volumeDeltaSets}{' '}
                        · Descanso: {analysis.proposedPlanAdaptation.restDeltaSeconds}s · Foco:{' '}
                        {analysis.proposedPlanAdaptation.focusMuscleGroup}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onApplyPlanAdaptation(
                          analysis.proposedPlanAdaptation,
                          hasFatigueToggle
                        );
                        setAdaptationAppliedMsg(
                          'Plan actualizado y registrado en el historial de adaptaciones.'
                        );
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <TrendingUp className="w-4 h-4" />
                      Aplicar Adaptación al Plan Activo
                    </button>
                  </div>

                  {adaptationAppliedMsg && (
                    <p className="text-xs text-[#10B981] flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      {adaptationAppliedMsg}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-[#181C28]/60 border border-white/10 text-center space-y-2">
                <p className="text-sm font-semibold text-[#F4F6F8]">
                  Listo para generar tu diagnóstico biomecánico en tiempo real
                </p>
                <p className="text-xs text-[#94A3B8] max-w-xl mx-auto">
                  Pulsa "Ejecutar Análisis Definitivo IA" arriba para que Gemini procese tus series reales, balance de grupos musculares ({stats30.totalVolumeKg.toLocaleString('es-ES')} kg levantados) y medidas antropométricas.
                </p>
              </div>
            )}
          </div>
        )}

        {/* MODULE 13: CONVERSATIONAL AI TRAINER TAB */}
        {activeTab === 'chat' && (
          <div className="flex flex-col flex-1 min-h-[440px] overflow-hidden">
            {/* Suggested Questions Bar */}
            <div className="px-6 py-3 bg-[#181C28] border-b border-white/10 flex items-center gap-2 overflow-x-auto">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendChatMessage(q)}
                  className="px-3 py-1.5 rounded-xl bg-[#12151E] hover:bg-white/10 border border-white/10 text-xs text-[#CCFF00] whitespace-nowrap shrink-0 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Messages Feed */}
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-[#CCFF00] text-[#090A0F] font-medium'
                        : 'bg-[#181C28] text-[#F4F6F8] border border-white/10'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="text-xs text-[#CCFF00] font-medium">
                  El Entrenador IA está analizando tu perfil e historial...
                </div>
              )}
            </div>

            {/* Chat Input Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChatMessage();
              }}
              className="p-4 bg-[#0D1017] border-t border-white/10 flex items-center gap-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Pregunta sobre tu rutina de hoy, técnica, pesos, descanso o sustituciones..."
                className="flex-1 rounded-xl bg-[#181C28] border border-white/10 px-4 py-2.5 text-sm text-[#F4F6F8] focus:outline-none focus:border-[#CCFF00]"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-40 text-[#090A0F] font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                Consultar
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
