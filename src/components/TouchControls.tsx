import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Camera, Car, ChevronUp, Link2, Volume2 } from 'lucide-react';
import type { CameraViewMode, InputState, InteractionKind, VehicleType } from '../types/game';

interface TouchControlsProps {
  inVehicle: boolean;
  activeVehicle: VehicleType | null;
  trolleyAttached: boolean;
  canToggleTrolley: boolean;
  cameraView: CameraViewMode;
  interaction: InteractionKind;
  interactionLabel: string;
  inputRef: React.MutableRefObject<InputState>;
  onInteract: () => void;
  onToggleTrolley: () => void;
  onToggleCameraView: () => void;
  onUnlockAudio: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  inVehicle,
  activeVehicle,
  trolleyAttached,
  canToggleTrolley,
  cameraView,
  interaction,
  interactionLabel,
  inputRef,
  onInteract,
  onToggleTrolley,
  onToggleCameraView,
  onUnlockAudio,
}) => {
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateStick = (clientX: number, clientY: number) => {
    const maxR = 40;
    const dx = clientX - stickCenter.current.x;
    const dy = clientY - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 2 ? Math.cos(angle) * (clamped / maxR) : 0;
    const ny = dist > 2 ? Math.sin(angle) * (clamped / maxR) : 0;

    setKnobOffset({ x: nx * maxR, y: ny * maxR });
    inputRef.current.moveX = nx;
    inputRef.current.moveY = -ny;
    inputRef.current.sprint = clamped > maxR * 0.85;
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
    inputRef.current.sprint = false;
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-5 sm:px-7 sm:pb-7">
      {/* Left Hand Zone: Virtual Joystick (Walking) or Steering Pads (Driving) */}
      <div className="pointer-events-auto">
        {!inVehicle ? (
          <div
            role="application"
            aria-label="Movement joystick"
            onPointerDown={(e) => {
              e.stopPropagation();
              onUnlockAudio();
              const rect = e.currentTarget.getBoundingClientRect();
              stickCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
              stickPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              updateStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              resetStick();
            }}
            onPointerCancel={resetStick}
            className="relative flex h-28 w-28 items-center justify-center rounded-full border border-[#ffe0b2]/25 bg-[#120f0c]/75 touch-none"
          >
            <div className="h-12 w-12 rounded-full border border-[#ffe0b2]/20 bg-[#261f18]/70" />
            <div
              style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
              className="absolute h-12 w-12 rounded-full border border-amber-300/60 bg-amber-500/85 shadow-lg transition-transform duration-75"
            />
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.steer = -1;
              }}
              onPointerUp={() => {
                if (inputRef.current.steer < 0) inputRef.current.steer = 0;
              }}
              onPointerCancel={() => {
                if (inputRef.current.steer < 0) inputRef.current.steer = 0;
              }}
              className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#ffe0b2]/25 bg-[#120f0c]/80 text-[#fbf6ee] active:bg-amber-500 active:text-[#120f0c] touch-none"
            >
              <ArrowLeft className="h-7 w-7" />
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.steer = 1;
              }}
              onPointerUp={() => {
                if (inputRef.current.steer > 0) inputRef.current.steer = 0;
              }}
              onPointerCancel={() => {
                if (inputRef.current.steer > 0) inputRef.current.steer = 0;
              }}
              className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#ffe0b2]/25 bg-[#120f0c]/80 text-[#fbf6ee] active:bg-amber-500 active:text-[#120f0c] touch-none"
            >
              <ArrowRight className="h-7 w-7" />
            </button>
          </div>
        )}
      </div>

      {/* Right Hand Zone: Action / Trolley Hitch / Jump / Pedals */}
      <div className="pointer-events-auto flex items-end gap-3">
        {activeVehicle === 'tractor' && canToggleTrolley && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockAudio();
              onToggleTrolley();
            }}
            className="flex h-14 items-center gap-1.5 rounded-xl border border-sky-400/60 bg-[#12202d]/90 px-3.5 text-xs font-semibold text-sky-100 shadow-lg active:scale-95 whitespace-nowrap shrink-0"
          >
            <Link2 className="h-4 w-4 text-sky-300" />
            <span>{trolleyAttached ? 'Unhitch' : 'Hitch'}</span>
          </button>
        )}

        {interaction && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockAudio();
              onInteract();
            }}
            className="flex h-14 items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500 px-4 text-xs font-semibold text-[#120f0c] shadow-lg active:scale-95 whitespace-nowrap shrink-0"
          >
            <Car className="h-4 w-4" />
            <span>{interactionLabel}</span>
          </button>
        )}

        {!inVehicle ? (
          <button
            type="button"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.stopPropagation();
              onUnlockAudio();
              inputRef.current.jumpPressed = true;
            }}
            className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-[#ffe0b2]/25 bg-[#120f0c]/80 text-[#fbf6ee] active:bg-amber-500 active:text-[#120f0c] touch-none"
          >
            <ChevronUp className="h-6 w-6" />
            <span className="text-[11px] font-medium">Jump</span>
          </button>
        ) : (
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              aria-label="Toggle Cockpit Camera"
              onClick={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                onToggleCameraView();
              }}
              className={`flex h-13 w-13 flex-col items-center justify-center rounded-xl border touch-none ${
                cameraView === 'cockpit'
                  ? 'border-amber-400 bg-amber-500 text-[#120f0c]'
                  : 'border-[#ffe0b2]/25 bg-[#120f0c]/80 text-[#fbf6ee]'
              }`}
            >
              <Camera className="h-4 w-4" />
              <span className="text-[9px] font-semibold">Cam</span>
            </button>

            <button
              type="button"
              aria-label="Horn"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.hornActive = true;
              }}
              onPointerUp={() => {
                inputRef.current.hornActive = false;
              }}
              onPointerCancel={() => {
                inputRef.current.hornActive = false;
              }}
              className="flex h-13 w-13 items-center justify-center rounded-xl border border-[#ffe0b2]/25 bg-[#120f0c]/80 text-[#fbf6ee] active:bg-amber-500 active:text-[#120f0c] touch-none"
            >
              <Volume2 className="h-5 w-5" />
            </button>

            <button
              type="button"
              aria-label="Brake or Reverse"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.brake = 1;
              }}
              onPointerUp={() => {
                inputRef.current.brake = 0;
              }}
              onPointerCancel={() => {
                inputRef.current.brake = 0;
              }}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-rose-400/35 bg-[#1f1311]/85 text-rose-100 active:bg-rose-500 active:text-white touch-none"
            >
              <span className="text-xs font-semibold">Brake</span>
              <span className="text-[10px] text-rose-200/75">Rev</span>
            </button>

            <button
              type="button"
              aria-label="Accelerate"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.throttle = 1;
              }}
              onPointerUp={() => {
                inputRef.current.throttle = 0;
              }}
              onPointerCancel={() => {
                inputRef.current.throttle = 0;
              }}
              className="flex h-22 w-16 flex-col items-center justify-center rounded-xl border border-amber-400/45 bg-[#1d1710]/90 text-amber-300 active:bg-amber-500 active:text-[#120f0c] touch-none"
            >
              <ArrowUp className="h-6 w-6" />
              <span className="text-xs font-semibold">Gas</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
