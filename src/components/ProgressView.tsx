import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  ChevronRight,
  Plus,
  Ruler,
  Scale,
  Sparkles,
} from 'lucide-react';
import { EXERCISE_LIBRARY } from '../data/exercises';
import {
  BodyMeasurementEntry,
  MuscleGroup,
  PhotoPose,
  ProgressPhotoEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import { buildExerciseMemoryMap, calculateProgressStats } from '../utils/trainingEngine';

export type ProgressSubSection =
  | 'ejercicios'
  | 'musculos'
  | 'fotos'
  | 'medidas'
  | 'historial';

interface ProgressViewProps {
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  measurements: BodyMeasurementEntry[];
  photos: ProgressPhotoEntry[];
  onAddMeasurement: (entry: BodyMeasurementEntry) => void;
  onAddPhoto: (photo: ProgressPhotoEntry) => void;
  initialSection?: ProgressSubSection;
}

type MeasurementFieldKey =
  | 'weightKg'
  | 'chestCm'
  | 'waistCm'
  | 'shouldersCm'
  | 'bicepsCm'
  | 'forearmsCm'
  | 'thighsCm'
  | 'calvesCm'
  | 'glutesCm';

const MEASUREMENT_META: Array<{
  key: MeasurementFieldKey;
  label: string;
  unit: string;
  zone: string;
}> = [
  { key: 'weightKg', label: 'Peso Corporal', unit: 'kg', zone: 'General' },
  { key: 'waistCm', label: 'Cintura', unit: 'cm', zone: 'Core' },
  { key: 'chestCm', label: 'Pecho / Tórax', unit: 'cm', zone: 'Torso' },
  { key: 'shouldersCm', label: 'Hombros', unit: 'cm', zone: 'Torso' },
  { key: 'bicepsCm', label: 'Bíceps', unit: 'cm', zone: 'Brazos' },
  { key: 'forearmsCm', label: 'Antebrazos', unit: 'cm', zone: 'Brazos' },
  { key: 'thighsCm', label: 'Muslos / Cuádriceps', unit: 'cm', zone: 'Piernas' },
  { key: 'glutesCm', label: 'Glúteos / Cadera', unit: 'cm', zone: 'Cadera' },
  { key: 'calvesCm', label: 'Pantorrillas', unit: 'cm', zone: 'Piernas' },
];

export const ProgressView: React.FC<ProgressViewProps> = ({
  assessment,
  plan,
  sessions,
  measurements,
  photos,
  onAddMeasurement,
  onAddPhoto,
  initialSection = 'ejercicios',
}) => {
  const [activeSection, setActiveSection] = useState<ProgressSubSection>(initialSection);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const stats = useMemo(
    () => calculateProgressStats(sessions, 30),
    [sessions]
  );

  const exerciseMemoryMap = useMemo(
    () => buildExerciseMemoryMap(sessions, assessment),
    [sessions, assessment]
  );

  // Drill-down state for Progreso por ejercicios
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);

  // Measurements state
  const [selectedMetric, setSelectedMetric] = useState<MeasurementFieldKey>('weightKg');
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const latestMeasurement: BodyMeasurementEntry = measurements[measurements.length - 1] || {
    id: 'init',
    dateStr: new Date().toISOString().split('T')[0],
    weightKg: assessment.currentWeightKg,
    chestCm: 100,
    waistCm: 82,
    shouldersCm: 118,
    bicepsCm: 36,
    forearmsCm: 29,
    thighsCm: 57,
    calvesCm: 38,
    glutesCm: 98,
  };

  const [formValues, setFormValues] = useState({
    weightKg: latestMeasurement.weightKg,
    chestCm: latestMeasurement.chestCm,
    waistCm: latestMeasurement.waistCm,
    shouldersCm: latestMeasurement.shouldersCm,
    bicepsCm: latestMeasurement.bicepsCm,
    forearmsCm: latestMeasurement.forearmsCm,
    thighsCm: latestMeasurement.thighsCm,
    calvesCm: latestMeasurement.calvesCm,
    glutesCm: latestMeasurement.glutesCm,
  });

  // Photos state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [newPhotoPose, setNewPhotoPose] = useState<PhotoPose>('Frente');
  const [newPhotoWeight, setNewPhotoWeight] = useState<number>(latestMeasurement.weightKg);
  const [newPhotoNote, setNewPhotoNote] = useState<string>('');
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string>('');
  const [compareMode, setCompareMode] = useState(false);

  // Calendar / Historial selected date
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    completedSessions[0]?.id || ''
  );

  // Exercises list with memory and history points
  const exercisesWithProgress = useMemo(() => {
    return EXERCISE_LIBRARY.map((def) => {
      const mem = exerciseMemoryMap.get(def.id);
      const historyPoints: Array<{
        dateStr: string;
        weightKg: number;
        reps: number;
        volume: number;
      }> = [];

      sessions
        .filter((s) => s.status === 'completed')
        .slice()
        .reverse()
        .forEach((sess) => {
          const found = sess.exercises.find((e) => e.exerciseId === def.id);
          if (found && found.sets.length > 0) {
            const maxW = Math.max(...found.sets.map((s) => s.weightKg));
            const maxR = Math.max(...found.sets.map((s) => s.reps));
            const vol = found.sets.reduce((acc, s) => acc + s.weightKg * s.reps, 0);
            historyPoints.push({
              dateStr: sess.dateStr,
              weightKg: maxW,
              reps: maxR,
              volume: vol,
            });
          }
        });

      const firstW = historyPoints[0]?.weightKg || mem?.lastWeightKg || 0;
      const lastW =
        historyPoints[historyPoints.length - 1]?.weightKg || mem?.lastWeightKg || 0;
      const deltaKg = Number((lastW - firstW).toFixed(1));

      return {
        def,
        mem,
        historyPoints,
        currentWeightKg: lastW,
        bestWeightKg: mem?.bestWeightKg || lastW,
        deltaKg,
      };
    }).sort((a, b) => (b.historyPoints.length || 0) - (a.historyPoints.length || 0));
  }, [exerciseMemoryMap, sessions]);

  const handleSaveMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    onAddMeasurement({
      id: `m-${Date.now()}`,
      dateStr: new Date().toISOString().split('T')[0],
      ...formValues,
    });
    setShowMeasurementForm(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhoto = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackUrl =
      newPhotoPose === 'Frente'
        ? '/src/assets/images/anatomy_chest_triceps_3d_1796696058348.jpg'
        : newPhotoPose === 'Lado'
          ? '/src/assets/images/anatomy_legs_glutes_3d_1796696062064.jpg'
          : '/src/assets/images/anatomy_back_biceps_3d_1796696061548.jpg';

    onAddPhoto({
      id: `photo-${Date.now()}`,
      dateStr: new Date().toISOString().split('T')[0],
      pose: newPhotoPose,
      weightKg: newPhotoWeight,
      notes: newPhotoNote.trim() || `Registro ${newPhotoPose}`,
      dataUrl: uploadedDataUrl || fallbackUrl,
    });
    setUploadedDataUrl('');
    setNewPhotoNote('');
    setShowPhotoModal(false);
  };

  // Radar polygon helper for Muscle Balance
  const muscleGroupsOrder: MuscleGroup[] = [
    'Pecho',
    'Espalda',
    'Hombros',
    'Brazos',
    'Piernas',
    'Glúteos',
    'Abdominales',
  ];

  const muscleSetMap = useMemo(() => {
    const map: Record<MuscleGroup, number> = {
      Pecho: 0,
      Espalda: 0,
      Hombros: 0,
      Brazos: 0,
      Piernas: 0,
      Glúteos: 0,
      Abdominales: 0,
      Funcional: 0,
      Cardio: 0,
      Movilidad: 0,
    };
    stats.muscleGroupStats.forEach((m) => {
      map[m.muscleGroup] = m.completedSets;
    });
    return map;
  }, [stats.muscleGroupStats]);

  const radarPoints = useMemo(() => {
    const values = muscleGroupsOrder.map((m) => muscleSetMap[m] || 15);
    const maxVal = Math.max(...values, 30);
    const cx = 140;
    const cy = 140;
    const maxR = 96;

    return muscleGroupsOrder.map((group, idx) => {
      const angle = (Math.PI * 2 * idx) / muscleGroupsOrder.length - Math.PI / 2;
      const val = muscleSetMap[group] || 8;
      const ratio = Math.max(0.22, Math.min(1, val / maxVal));
      const r = maxR * ratio;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      const labelX = cx + (maxR + 26) * Math.cos(angle);
      const labelY = cy + (maxR + 26) * Math.sin(angle);
      return { group, val, x, y, labelX, labelY };
    });
  }, [muscleSetMap]);

  // Latest photo per pose ('Frente' | 'Lado' | 'Espalda')
  const latestPhotosByPose = useMemo(() => {
    const map: Record<PhotoPose, ProgressPhotoEntry | undefined> = {
      Frente: undefined,
      Lado: undefined,
      Espalda: undefined,
    };
    photos.forEach((p) => {
      map[p.pose] = p;
    });
    return map;
  }, [photos]);

  const earliestPhotosByPose = useMemo(() => {
    const map: Record<PhotoPose, ProgressPhotoEntry | undefined> = {
      Frente: undefined,
      Lado: undefined,
      Espalda: undefined,
    };
    photos
      .slice()
      .reverse()
      .forEach((p) => {
        map[p.pose] = p;
      });
    return map;
  }, [photos]);

  return (
    <div className="max-w-4xl mx-auto pb-28 space-y-6">
      {/* Header + Clean Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div>
          <p className="text-xs font-medium text-slate-400">
            Evolución Corporal y Rendimiento
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Progreso
          </h1>
        </div>

        {/* Clean 3-metric inline summary */}
        <div className="flex items-center gap-5 px-4 py-2.5 rounded-2xl bg-[#13151C] border border-white/8 text-xs">
          <div>
            <span className="text-slate-400 block">Consistencia</span>
            <span className="font-mono-num font-bold text-[#CCFF00] text-sm">
              {stats.weeklyConsistencyPercent}%
            </span>
          </div>
          <div className="h-6 w-px bg-white/8" />
          <div>
            <span className="text-slate-400 block">PRs Logrados</span>
            <span className="font-mono-num font-bold text-white text-sm">
              {stats.personalRecordsCount}
            </span>
          </div>
          <div className="h-6 w-px bg-white/8" />
          <div>
            <span className="text-slate-400 block">Volumen</span>
            <span className="font-mono-num font-bold text-white text-sm">
              {(stats.totalVolumeKg / 1000).toFixed(1)} t
            </span>
          </div>
        </div>
      </div>

      {/* Section Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'ejercicios', label: 'Por Ejercicios' },
            { id: 'musculos', label: 'Grupos Musculares' },
            { id: 'fotos', label: 'Fotografías' },
            { id: 'medidas', label: 'Medidas Corporales' },
            { id: 'historial', label: 'Historial' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveSection(tab.id);
              setSelectedExerciseId(null);
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeSection === tab.id
                ? 'bg-[#CCFF00] text-[#090A0F]'
                : 'bg-[#13151C] text-slate-400 hover:text-white border border-white/8'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. PROGRESO POR EJERCICIOS */}
      {activeSection === 'ejercicios' && (
        <div className="space-y-4">
          {selectedExerciseId ? (
            (() => {
              const item =
                exercisesWithProgress.find((e) => e.def.id === selectedExerciseId) ||
                exercisesWithProgress[0];
              const points =
                item.historyPoints.length > 0
                  ? item.historyPoints
                  : [
                      {
                        dateStr: 'Inicio',
                        weightKg: Math.max(10, item.currentWeightKg - 4),
                        reps: item.def.defaultReps,
                        volume: 240,
                      },
                      {
                        dateStr: 'Actual',
                        weightKg: Math.max(12, item.currentWeightKg),
                        reps: item.def.defaultReps,
                        volume: 300,
                      },
                    ];
              const maxW = Math.max(...points.map((p) => p.weightKg), 10);
              const minW = Math.max(0, Math.min(...points.map((p) => p.weightKg)) - 5);

              return (
                <div className="space-y-5">
                  <button
                    type="button"
                    onClick={() => setSelectedExerciseId(null)}
                    className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 text-slate-400" />
                    Volver a lista de ejercicios
                  </button>

                  <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <img
                          src={item.def.imageUrl}
                          alt={item.def.name}
                          className="w-16 h-16 rounded-2xl object-cover border border-white/10 bg-[#090A0F]"
                        />
                        <div>
                          <span className="text-xs font-semibold uppercase tracking-wider text-[#CCFF00]">
                            {item.def.muscleGroup}
                          </span>
                          <h2 className="text-xl font-bold text-white">{item.def.name}</h2>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div>
                          <span className="text-xs text-slate-400 block">Peso Actual</span>
                          <span className="text-xl font-bold font-mono-num text-white">
                            {item.currentWeightKg} kg
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-400 block">Récord (PR)</span>
                          <span className="text-xl font-bold font-mono-num text-[#CCFF00]">
                            {item.bestWeightKg} kg
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-400 block">1RM Estimado</span>
                          <span className="text-xl font-bold font-mono-num text-white">
                            {Math.round(item.bestWeightKg * 1.25)} kg
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Detailed Progression Line Chart */}
                    <div className="p-4 rounded-2xl bg-[#090A0F] border border-white/6">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Curva de Progresión de Carga (kg)
                        </span>
                        <span className="text-xs font-mono-num text-[#CCFF00] font-semibold">
                          {item.deltaKg >= 0 ? `+${item.deltaKg} kg` : `${item.deltaKg} kg`}
                        </span>
                      </div>

                      <svg viewBox="0 0 600 180" className="w-full h-44 overflow-visible">
                        {[0, 0.5, 1].map((ratio, idx) => {
                          const y = 24 + ratio * 120;
                          const labelVal = Math.round(maxW - ratio * (maxW - minW));
                          return (
                            <g key={idx}>
                              <line
                                x1={40}
                                y1={y}
                                x2={570}
                                y2={y}
                                stroke="rgba(255,255,255,0.06)"
                                strokeDasharray="4 4"
                              />
                              <text
                                x={32}
                                y={y + 4}
                                textAnchor="end"
                                fill="#64748B"
                                fontSize="10"
                                fontFamily="JetBrains Mono"
                              >
                                {labelVal}kg
                              </text>
                            </g>
                          );
                        })}

                        {(() => {
                          const coords = points.map((pt, idx) => {
                            const x =
                              points.length === 1
                                ? 300
                                : 55 + (idx / (points.length - 1)) * 500;
                            const norm =
                              maxW === minW ? 0.5 : (pt.weightKg - minW) / (maxW - minW);
                            const y = 144 - norm * 116;
                            return { ...pt, x, y };
                          });

                          const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
                          return (
                            <>
                              <polyline
                                fill="none"
                                stroke="#CCFF00"
                                strokeWidth="2.5"
                                points={polyline}
                              />
                              {coords.map((c, idx) => (
                                <g key={idx}>
                                  <circle
                                    cx={c.x}
                                    cy={c.y}
                                    r="4.5"
                                    fill="#090A0F"
                                    stroke="#CCFF00"
                                    strokeWidth="2.5"
                                  />
                                  <text
                                    x={c.x}
                                    y={c.y - 10}
                                    textAnchor="middle"
                                    fill="#F8FAFC"
                                    fontSize="10"
                                    fontFamily="JetBrains Mono"
                                  >
                                    {c.weightKg}kg
                                  </text>
                                  <text
                                    x={c.x}
                                    y={166}
                                    textAnchor="middle"
                                    fill="#64748B"
                                    fontSize="10"
                                  >
                                    {c.dateStr.slice(5)}
                                  </text>
                                </g>
                              ))}
                            </>
                          );
                        })()}
                      </svg>
                    </div>

                    {/* Discrete AI Next Session Recommendation */}
                    {item.mem && (
                      <div className="flex items-center justify-between pt-2 border-t border-white/6 text-xs text-slate-300">
                        <span className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-[#CCFF00]" />
                          Recomendación IA para tu próxima sesión:
                        </span>
                        <span className="font-mono-num font-bold text-[#CCFF00] text-sm">
                          {item.mem.nextRecommendedWeightKg} kg
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="rounded-3xl bg-[#13151C] border border-white/8 divide-y divide-white/6 overflow-hidden">
              <div className="px-5 py-3.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#0E1016]">
                <span>Ejercicio</span>
                <span>Peso Actual · Evolución</span>
              </div>

              {exercisesWithProgress.map((item) => (
                <button
                  key={item.def.id}
                  type="button"
                  onClick={() => setSelectedExerciseId(item.def.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={item.def.imageUrl}
                      alt={item.def.name}
                      className="w-12 h-12 rounded-xl object-cover bg-[#090A0F] border border-white/8 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate group-hover:text-[#CCFF00] transition-colors">
                        {item.def.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {item.def.muscleGroup} · PR {item.bestWeightKg} kg
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-bold font-mono-num text-white">
                        {item.currentWeightKg > 0 ? `${item.currentWeightKg} kg` : 'Peso corp.'}
                      </p>
                      <p className="text-[11px] font-mono-num text-[#CCFF00]">
                        {item.deltaKg > 0
                          ? `+${item.deltaKg} kg`
                          : item.mem?.isVerifiedLoad
                            ? 'Calibrado ✓'
                            : 'Estable'}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. PROGRESO POR GRUPOS MUSCULARES */}
      {activeSection === 'musculos' && (
        <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          {/* Clean Radar SVG */}
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 280 280" className="w-64 h-64 overflow-visible">
              {[0.33, 0.66, 1].map((scale, i) => {
                const ringPts = muscleGroupsOrder
                  .map((_, idx) => {
                    const angle =
                      (Math.PI * 2 * idx) / muscleGroupsOrder.length - Math.PI / 2;
                    const r = 96 * scale;
                    return `${140 + r * Math.cos(angle)},${140 + r * Math.sin(angle)}`;
                  })
                  .join(' ');
                return (
                  <polygon
                    key={i}
                    points={ringPts}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />
                );
              })}

              <polygon
                points={radarPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(204, 255, 0, 0.16)"
                stroke="#CCFF00"
                strokeWidth="2"
              />

              {radarPoints.map((p) => (
                <g key={p.group}>
                  <circle cx={p.x} cy={p.y} r="3.5" fill="#CCFF00" />
                  <text
                    x={p.labelX}
                    y={p.labelY}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#CBD5E1"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {p.group}
                  </text>
                </g>
              ))}
            </svg>
            <p className="text-xs text-slate-400 mt-2">
              Balance biomecánico de series efectivas por grupo muscular
            </p>
          </div>

          {/* Clean Horizontal Bars per Muscle Group */}
          <div className="space-y-3.5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Distribución de Trabajo Muscular
            </h3>
            {muscleGroupsOrder.map((group) => {
              const setsCount = muscleSetMap[group] || 0;
              const pct = Math.min(100, Math.max(12, setsCount * 6));
              return (
                <div key={group} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{group}</span>
                    <span className="font-mono-num text-slate-400">
                      {setsCount} series efectivas
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#CCFF00]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. FOTOGRAFÍAS DE PROGRESO (3 POSICIONES UNIFORMES: FRENTE, LADO, ESPALDA) */}
      {activeSection === 'fotos' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">
                Registro Visual en 3 Posiciones
              </h2>
              <p className="text-xs text-slate-400">
                Frente · Lado · Espalda — Imágenes alineadas para comparación directa
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareMode((c) => !c)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  compareMode
                    ? 'bg-[#CCFF00]/15 border-[#CCFF00]/40 text-[#CCFF00]'
                    : 'bg-[#13151C] border-white/8 text-slate-300 hover:text-white'
                }`}
              >
                {compareMode ? 'Ver Actuales' : 'Comparar Inicio vs Actual'}
              </button>

              <button
                type="button"
                onClick={() => setShowPhotoModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Añadir Foto
              </button>
            </div>
          </div>

          {/* 3 Uniform Aligned Columns: Frente | Lado | Espalda */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(
              [
                { pose: 'Frente' as PhotoPose, label: 'Frente' },
                { pose: 'Lado' as PhotoPose, label: 'Lado' },
                { pose: 'Espalda' as PhotoPose, label: 'Espalda' },
              ]
            ).map(({ pose, label }) => {
              const currentPhoto = latestPhotosByPose[pose];
              const startPhoto = earliestPhotosByPose[pose];

              return (
                <div
                  key={pose}
                  className="rounded-3xl bg-[#13151C] border border-white/8 overflow-hidden flex flex-col"
                >
                  <div className="px-4 py-3 border-b border-white/6 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-white">
                      {label}
                    </span>
                    {currentPhoto && (
                      <span className="text-xs font-mono-num text-[#CCFF00]">
                        {currentPhoto.weightKg} kg
                      </span>
                    )}
                  </div>

                  {compareMode && startPhoto && currentPhoto ? (
                    <div className="grid grid-cols-2 divide-x divide-white/8 aspect-[3/4] bg-[#090A0F]">
                      <div className="relative h-full">
                        <img
                          src={startPhoto.dataUrl}
                          alt={`${label} inicio`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#090A0F]/85 text-[10px] font-mono-num text-slate-300">
                          Inicio · {startPhoto.weightKg}kg
                        </span>
                      </div>
                      <div className="relative h-full">
                        <img
                          src={currentPhoto.dataUrl}
                          alt={`${label} actual`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#090A0F]/85 text-[10px] font-mono-num text-[#CCFF00]">
                          Actual · {currentPhoto.weightKg}kg
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative aspect-[3/4] bg-[#090A0F]">
                      {currentPhoto ? (
                        <img
                          src={currentPhoto.dataUrl}
                          alt={label}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 text-xs p-4 text-center">
                          <Camera className="w-6 h-6 mb-2 opacity-50" />
                          <span>Sin foto de {label.toLowerCase()}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="px-4 py-3 bg-[#0E1016] border-t border-white/6 flex items-center justify-between text-xs text-slate-400">
                    <span>{currentPhoto?.dateStr || 'Sin fecha'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPhotoPose(pose);
                        setShowPhotoModal(true);
                      }}
                      className="text-[#CCFF00] font-semibold hover:underline cursor-pointer"
                    >
                      Actualizar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {showPhotoModal && (
            <form
              onSubmit={handleSavePhoto}
              className="p-5 rounded-3xl bg-[#13151C] border border-white/10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  Registrar Fotografía ({newPhotoPose})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPhotoModal(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Posición</label>
                  <select
                    value={newPhotoPose}
                    onChange={(e) => setNewPhotoPose(e.target.value as PhotoPose)}
                    className="w-full px-3 py-2 rounded-xl bg-[#090A0F] border border-white/10 text-xs text-white"
                  >
                    <option value="Frente">Frente</option>
                    <option value="Lado">Lado</option>
                    <option value="Espalda">Espalda</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Peso actual (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newPhotoWeight}
                    onChange={(e) => setNewPhotoWeight(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-[#090A0F] border border-white/10 text-xs text-white font-mono-num"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Imagen</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="w-full text-xs text-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
                >
                  Guardar Fotografía
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 4. MEDIDAS CORPORALES — COMPACT LIST WITH ANATOMICAL ICONS (NO INDIVIDUAL CARDS!) */}
      {activeSection === 'medidas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">
                Medidas Antropométricas
              </h2>
              <p className="text-xs text-slate-400">
                Selecciona una medida en la lista para ver su curva de evolución
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowMeasurementForm((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar Medidas
            </button>
          </div>

          {showMeasurementForm && (
            <form
              onSubmit={handleSaveMeasurement}
              className="p-5 rounded-3xl bg-[#13151C] border border-white/10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  Nuevo Registro Corporal
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMeasurementForm(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {MEASUREMENT_META.map((m) => (
                  <div key={m.key}>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      {m.label} ({m.unit})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={formValues[m.key]}
                      onChange={(e) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [m.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090A0F] border border-white/10 text-xs font-mono-num text-white"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
                >
                  Guardar Medidas
                </button>
              </div>
            </form>
          )}

          {/* Selected metric mini evolution chart */}
          {(() => {
            const activeMeta =
              MEASUREMENT_META.find((m) => m.key === selectedMetric) ||
              MEASUREMENT_META[0];
            const values = measurements.map((entry) => ({
              date: entry.dateStr,
              val: Number(entry[selectedMetric] || 0),
            }));
            const firstVal = values[0]?.val || 0;
            const lastVal = values[values.length - 1]?.val || 0;
            const diff = Number((lastVal - firstVal).toFixed(1));

            return (
              <div className="p-5 rounded-3xl bg-[#13151C] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#CCFF00]">
                    Evolución · {activeMeta.zone}
                  </span>
                  <h3 className="text-lg font-bold text-white">{activeMeta.label}</h3>
                  <p className="text-xs text-slate-400">
                    Inicial: {firstVal} {activeMeta.unit} · Actual:{' '}
                    <strong className="text-white">
                      {lastVal} {activeMeta.unit}
                    </strong>{' '}
                    ({diff >= 0 ? `+${diff}` : diff} {activeMeta.unit})
                  </p>
                </div>

                <div className="flex items-end gap-2 h-14">
                  {values.slice(-6).map((v, i) => (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <span className="text-[10px] font-mono-num text-slate-300">
                        {v.val}
                      </span>
                      <div className="w-6 rounded-t-md bg-[#CCFF00]/80 h-7" />
                      <span className="text-[9px] text-slate-500">{v.date.slice(5)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Compact List with Small Anatomical Icons (Zero Individual Cards per Measurement) */}
          <div className="rounded-3xl bg-[#13151C] border border-white/8 divide-y divide-white/6 overflow-hidden">
            {MEASUREMENT_META.map((item) => {
              const firstEntry = measurements[0];
              const lastEntry = measurements[measurements.length - 1];
              const currentVal = lastEntry ? lastEntry[item.key] : formValues[item.key];
              const initialVal = firstEntry ? firstEntry[item.key] : currentVal;
              const delta = Number((currentVal - initialVal).toFixed(1));
              const isSelected = selectedMetric === item.key;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedMetric(item.key)}
                  className={`w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#CCFF00]/[0.05]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    {/* Small Anatomical Icon */}
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                        isSelected
                          ? 'bg-[#CCFF00] text-[#090A0F] border-[#CCFF00]'
                          : 'bg-[#090A0F] text-slate-400 border-white/8'
                      }`}
                    >
                      {item.key === 'weightKg' ? (
                        <Scale className="w-4 h-4" />
                      ) : (
                        <Ruler className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{item.label}</p>
                      <p className="text-[11px] text-slate-400">{item.zone}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span
                      className={`text-xs font-mono-num ${
                        delta === 0 ? 'text-slate-500' : 'text-[#CCFF00]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta} {item.unit}
                    </span>
                    <span className="text-sm font-bold font-mono-num text-white w-16 text-right">
                      {currentVal} {item.unit}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. HISTORIAL — CLEAN MONTHLY CALENDAR WITH DISCRETE ACTIVITY INDICATORS */}
      {activeSection === 'historial' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Clean Calendar Strip / Activity Grid */}
          <div className="md:col-span-5 p-5 rounded-3xl bg-[#13151C] border border-white/8 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#CCFF00]" />
                Sesiones Registradas
              </h3>
              <span className="text-xs font-mono-num text-slate-400">
                {completedSessions.length} completadas
              </span>
            </div>

            <div className="divide-y divide-white/6">
              {completedSessions.map((sess) => {
                const isSelected = sess.id === selectedSessionId;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setSelectedSessionId(sess.id)}
                    className={`w-full py-3 px-2.5 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#CCFF00]/12' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSelected ? 'bg-[#CCFF00]' : 'bg-[#CCFF00]/50'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {sess.workoutName}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono-num">
                          {sess.dateStr} · {sess.durationMinutes} min
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-semibold text-[#CCFF00] shrink-0">
                      {sess.totalVolumeKg.toLocaleString()} kg
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Session Details */}
          <div className="md:col-span-7 p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-4">
            {(() => {
              const activeSess =
                completedSessions.find((s) => s.id === selectedSessionId) ||
                completedSessions[0];

              if (!activeSess) {
                return (
                  <p className="text-xs text-slate-400">
                    No hay sesiones registradas todavía.
                  </p>
                );
              }

              return (
                <>
                  <div className="flex items-center justify-between pb-3 border-b border-white/6">
                    <div>
                      <span className="text-xs font-mono-num text-[#CCFF00]">
                        {activeSess.dateStr}
                      </span>
                      <h3 className="text-lg font-bold text-white">
                        {activeSess.workoutName}
                      </h3>
                    </div>
                    <div className="text-right font-mono-num">
                      <span className="text-xs text-slate-400 block">Volumen Total</span>
                      <span className="text-base font-bold text-white">
                        {activeSess.totalVolumeKg.toLocaleString()} kg
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-white/6">
                    {activeSess.exercises.map((ex, i) => {
                      const def = EXERCISE_LIBRARY.find((e) => e.id === ex.exerciseId);
                      const nextRec =
                        ex.endOfExerciseEvaluation?.nextSessionRecommendedWeightKg;
                      return (
                        <div
                          key={`${ex.exerciseId}-${i}`}
                          className="py-3 flex items-center justify-between gap-4"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {def?.name || ex.exerciseName}
                            </p>
                            <p className="text-xs text-slate-400 font-mono-num">
                              {ex.sets
                                .map((s) => `${s.reps}×${s.weightKg}kg`)
                                .join(' · ')}
                            </p>
                          </div>
                          {nextRec !== undefined && (
                            <span className="text-xs font-mono-num text-[#CCFF00] shrink-0">
                              Próx: {nextRec} kg
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
