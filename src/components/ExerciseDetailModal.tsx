import React from 'react';
import { AlertTriangle, CheckCircle2, Wind, X } from 'lucide-react';
import { ExerciseDefinition } from '../types/fitness';
import { BiomechanicalVideoPlayer } from './BiomechanicalVideoPlayer';

interface ExerciseDetailModalProps {
  exercise: ExerciseDefinition | null;
  onClose: () => void;
}

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({ exercise, onClose }) => {
  if (!exercise) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[#12151E] border border-white/10 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[#0D1017] border-b border-white/10 shrink-0">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span className="text-[#CCFF00] font-semibold">{exercise.muscleGroup}</span>
              <span aria-hidden="true">·</span>
              <span>Ficha Biomecánica Verificada</span>
            </div>
            <h2
              id="exercise-modal-title"
              className="text-xl sm:text-2xl font-bold font-display tracking-tight text-[#F4F6F8] mt-0.5"
            >
              {exercise.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha del ejercicio"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-[#F4F6F8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Integrated Real Exercise Demonstration & Muscle Map */}
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#090A0F]">
            <BiomechanicalVideoPlayer key={exercise.id} exercise={exercise} />
          </div>

          {/* Anatomical Muscle Targets & Equipment */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
              <p className="text-xs font-semibold text-[#CCFF00] mb-1">Músculos Principales</p>
              <p className="text-sm text-[#F4F6F8]">{exercise.primaryMuscles.join(' · ')}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
              <p className="text-xs font-semibold text-[#10B981] mb-1">Músculos Secundarios</p>
              <p className="text-sm text-[#F4F6F8]">
                {exercise.secondaryMuscles.length > 0
                  ? exercise.secondaryMuscles.join(' · ')
                  : 'Estabilizadores profundos'}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
              <p className="text-xs font-semibold text-[#94A3B8] mb-1">Parámetros Base</p>
              <p className="text-sm font-mono-num text-[#F4F6F8]">
                {exercise.defaultSets} series · {exercise.defaultReps} reps ·{' '}
                {exercise.defaultRestSeconds}s descanso
              </p>
            </div>
          </div>

          {/* Starting Position & Breathing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#F4F6F8] mb-2">Posición Inicial</h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{exercise.startingPosition}</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#F4F6F8] mb-2 flex items-center gap-2">
                <Wind className="w-4 h-4 text-[#CCFF00]" />
                Respiración Correcta
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{exercise.breathingPattern}</p>
            </div>
          </div>

          {/* Step by step Execution */}
          <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
            <h3 className="text-sm font-semibold text-[#F4F6F8] mb-3">
              Ejecución Paso a Paso
            </h3>
            <ol className="space-y-2.5">
              {exercise.stepByStepExecution.map((step, index) => (
                <li key={index} className="flex items-start gap-3 text-sm text-[#F4F6F8]">
                  <span className="font-mono-num text-xs font-bold text-[#CCFF00] mt-0.5">
                    0{index + 1}.
                  </span>
                  <span className="leading-relaxed text-[#94A3B8]">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Common Mistakes & Technical Recommendations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#F59E0B] mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Errores Frecuentes a Evitar
              </h3>
              <ul className="space-y-2 text-sm text-[#94A3B8]">
                {exercise.commonMistakes.map((err, i) => (
                  <li key={i} className="leading-relaxed">
                    • {err}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#10B981] mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Recomendaciones Técnicas
              </h3>
              <ul className="space-y-2 text-sm text-[#94A3B8]">
                {exercise.technicalTips.map((tip, i) => (
                  <li key={i} className="leading-relaxed">
                    • {tip}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Variants & Beginner Alternatives */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#F4F6F8] mb-2">Variantes del Ejercicio</h3>
              <p className="text-sm text-[#94A3B8]">{exercise.variants.join(' · ')}</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10">
              <h3 className="text-sm font-semibold text-[#F4F6F8] mb-2">
                Alternativas para Principiantes
              </h3>
              <p className="text-sm text-[#94A3B8]">{exercise.beginnerAlternatives.join(' · ')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
