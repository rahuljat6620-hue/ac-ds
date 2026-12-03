import React, { useState } from 'react';
import {
  Camera,
  CloudRain,
  Compass,
  Eye,
  EyeOff,
  Fuel,
  Gamepad2,
  Map as MapIcon,
  MapPin,
  Moon,
  PackageCheck,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ControlVisibility,
  GameMode,
  GraphicsQuality,
  MissionContract,
  RewardEvent,
  TelemetrySnapshot,
  TimeOfDay,
  WeatherMode,
} from '../types/game';

interface GameHudProps {
  hasStarted: boolean;
  mode: GameMode;
  money: number;
  deliveriesCompleted: number;
  mission: MissionContract;
  telemetry: TelemetrySnapshot;
  controlVisibility: ControlVisibility;
  soundEnabled: boolean;
  hudHidden: boolean;
  showTouchOverlay: boolean;
  quality: GraphicsQuality;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  statusToast: string | null;
  rewardBanner: RewardEvent | null;
  contextLost: boolean;
  onStart: (mode: GameMode) => void;
  onChangeMode: (mode: GameMode) => void;
  onCycleControls: () => void;
  onToggleSound: () => void;
  onToggleHud: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeTimeOfDay: (t: TimeOfDay) => void;
  onChangeWeather: (w: WeatherMode) => void;
  onInteract: () => void;
  onToggleTrolley: () => void;
  onToggleCameraView: () => void;
  onOpenMap: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hasStarted,
  mode,
  money,
  deliveriesCompleted,
  mission,
  telemetry,
  controlVisibility,
  soundEnabled,
  hudHidden,
  showTouchOverlay,
  quality,
  timeOfDay,
  weather,
  statusToast,
  rewardBanner,
  contextLost,
  onStart,
  onChangeMode,
  onCycleControls,
  onToggleSound,
  onToggleHud,
  onChangeQuality,
  onChangeTimeOfDay,
  onChangeWeather,
  onInteract,
  onToggleTrolley,
  onToggleCameraView,
  onOpenMap,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const relBearingDeg = ((telemetry.waypointBearingRad - telemetry.playerHeadingRad) * 180) / Math.PI;
  const showWaypoint = mode === 'mission' || telemetry.waypointLabel !== 'Free Roam';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#120f0c]/95 p-6">
          <div className="max-w-md rounded-xl border border-[#ffe0b2]/20 bg-[#1c1611] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-[#fbf6ee]">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-[#c9b9a6]">
              The 3D viewport is recovering its WebGL surface. Please wait a moment or reload the page.
            </p>
          </div>
        </div>
      )}

      {/* Entry Welcome Overlay */}
      {!hasStarted && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#120f0c]/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#ffe0b2]/20 bg-[#17120e]/95 p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-[#c9b9a6]">
              <span>Rajasthan – Haryana Border · 2 KM × 2 KM Open World</span>
              <span className="font-mono-num text-amber-300">Balance ₹{money.toLocaleString('en-IN')}</span>
            </div>

            <h1 className="font-display mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#fbf6ee]">
              APNA INDIA
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#d7c8b6]">
              Explore a realistic 5-zone Indian countryside featuring a sandstone village, irrigated agricultural farms,
              purchasable farmhouses, vehicle showrooms, clothing &amp; modification shops, and live NH-48 highway
              traffic.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#ffe0b2]/12 pt-4 text-xs text-[#c9b9a6]">
              <div>
                <div className="font-semibold text-[#fbf6ee]">Desktop Keys</div>
                <div className="mt-0.5">WASD Move · E Enter/Shop · V Cockpit · M Map · T Hitch · F Horn</div>
              </div>
              <div>
                <div className="font-semibold text-[#fbf6ee]">Touch Screen</div>
                <div className="mt-0.5">Drag screen to look · Virtual stick, pedals &amp; cockpit cam</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onStart('mission')}
                className="flex-1 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-[#120f0c] transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                Start Delivery
              </button>
              <button
                type="button"
                onClick={() => onStart('freeroam')}
                className="rounded-xl border border-[#ffe0b2]/25 bg-[#241c15] px-5 py-3 text-sm font-medium text-[#fbf6ee] transition-colors hover:bg-[#31261d] whitespace-nowrap shrink-0"
              >
                Free Roam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-3 p-3 sm:p-5">
        {!hudHidden ? (
          <div className="pointer-events-auto flex flex-col gap-2 max-w-[56vw] sm:max-w-sm">
            <div className="rounded-xl border border-[#ffe0b2]/16 bg-[#120f0c]/85 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-wide text-[#fbf6ee] whitespace-nowrap">
                  APNA INDIA
                </span>
                <span className="text-[#ffe0b2]/25" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-num text-sm font-bold text-amber-400 whitespace-nowrap">
                  ₹{money.toLocaleString('en-IN')}
                </span>
                <span className="hidden sm:inline text-[#ffe0b2]/25" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline font-mono-num text-xs text-[#c9b9a6] whitespace-nowrap">
                  {deliveriesCompleted} {deliveriesCompleted === 1 ? 'Delivery' : 'Deliveries'}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-1 text-[11px] text-[#d7c8b6] truncate">
                <MapPin className="h-3 w-3 text-amber-400 shrink-0" />
                <span className="truncate">{telemetry.zoneName}</span>
              </div>

              {showWaypoint ? (
                <div className="mt-1.5 border-t border-[#ffe0b2]/10 pt-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-amber-200 truncate">
                      {telemetry.waypointLabel !== 'Free Roam'
                        ? telemetry.waypointLabel
                        : mission.stage === 'to_pickup'
                          ? `Pickup: ${mission.pickupName}`
                          : `Drop-off: ${mission.dropoffName}`}
                    </span>
                    <span className="flex items-center gap-1 font-mono-num text-[#fbf6ee] shrink-0">
                      <Compass
                        className="h-3.5 w-3.5 text-amber-400"
                        style={{ transform: `rotate(${Math.round(relBearingDeg)}deg)` }}
                      />
                      {telemetry.waypointDistanceM}m
                    </span>
                  </div>
                  {mode === 'mission' && telemetry.waypointLabel === (mission.stage === 'to_pickup' ? mission.pickupName : mission.dropoffName) && (
                    <div className="mt-0.5 text-[11px] text-[#c9b9a6] truncate">
                      {mission.stage === 'to_pickup'
                        ? `Load ${mission.cargoLabel} at Gram Mandi`
                        : `Deliver cargo for +₹${mission.reward}`}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-1 border-t border-[#ffe0b2]/10 pt-1 text-[11px] text-[#c9b9a6] truncate">
                  Free Roam · Open Map [M] to visit Showrooms, Farms &amp; Highway
                </div>
              )}
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* Top-Right Compact Utility Controls + Graphics/Weather Drawer */}
        <div className="pointer-events-auto relative flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {!hudHidden && (
              <>
                <div className="flex items-center rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/85 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeMode('mission')}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'mission'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    Mission
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('freeroam')}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'freeroam'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    Free Roam
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenMap}
                  title="2 KM × 2 KM World Map (M)"
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/85 px-2.5 text-xs font-medium text-[#fbf6ee] hover:bg-[#221b15] whitespace-nowrap shrink-0"
                >
                  <MapIcon className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Map</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  title="Graphics, Lighting & Weather"
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settingsOpen
                      ? 'border-amber-400/60 bg-amber-500 text-[#120f0c]'
                      : 'border-[#ffe0b2]/16 bg-[#120f0c]/85 text-[#fbf6ee] hover:bg-[#221b15]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Graphics</span>
                </button>

                <button
                  type="button"
                  onClick={onCycleControls}
                  title="Switch Touch / Keyboard Controls"
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/85 px-2.5 text-xs font-medium text-[#fbf6ee] hover:bg-[#221b15] whitespace-nowrap shrink-0"
                >
                  <Gamepad2 className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">
                    {controlVisibility === 'auto'
                      ? 'Auto'
                      : controlVisibility === 'touch'
                        ? 'Touch'
                        : 'Keys'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/85 text-[#fbf6ee] hover:bg-[#221b15] shrink-0"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-4 w-4 text-amber-400" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-[#c9b9a6]" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onToggleHud();
              }}
              aria-label={hudHidden ? 'Show HUD' : 'Hide HUD'}
              title="Toggle HUD (H)"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/85 text-[#fbf6ee] hover:bg-[#221b15] shrink-0"
            >
              {hudHidden ? (
                <Eye className="h-4 w-4 text-amber-400" />
              ) : (
                <EyeOff className="h-4 w-4 text-[#c9b9a6]" />
              )}
            </button>
          </div>

          {/* Environment & Graphics Settings Panel */}
          {settingsOpen && !hudHidden && (
            <div className="w-76 rounded-xl border border-[#ffe0b2]/20 bg-[#15110d]/95 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] text-[#c9b9a6]">
                <span className="font-semibold text-[#fbf6ee]">Environment &amp; Graphics</span>
                <span className="font-mono-num text-amber-300">{telemetry.fps} FPS</span>
              </div>

              {/* Graphics Quality */}
              <div className="mt-3">
                <div className="text-[11px] text-[#c9b9a6]">Graphics Quality</div>
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-[#201913] p-1">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeQuality(q)}
                      className={`rounded-md py-1 text-[11px] font-medium capitalize transition-colors ${
                        quality === q
                          ? 'bg-amber-500 text-[#120f0c]'
                          : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lighting / Time of Day */}
              <div className="mt-3">
                <div className="text-[11px] text-[#c9b9a6]">Time of Day</div>
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-[#201913] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay('morning')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium ${
                      timeOfDay === 'morning'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <Sunrise className="h-3 w-3" />
                    <span>Morn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay('afternoon')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium ${
                      timeOfDay === 'afternoon'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <Sun className="h-3 w-3" />
                    <span>Day</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay('sunset')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium ${
                      timeOfDay === 'sunset'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <Sunset className="h-3 w-3" />
                    <span>Eve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay('night')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium ${
                      timeOfDay === 'night'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <Moon className="h-3 w-3" />
                    <span>Night</span>
                  </button>
                </div>
              </div>

              {/* Dynamic Weather */}
              <div className="mt-3">
                <div className="text-[11px] text-[#c9b9a6]">Weather &amp; Surface Wetness</div>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-[#201913] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeWeather('clear')}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-[11px] font-medium ${
                      weather === 'clear'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <Sun className="h-3 w-3" />
                    <span>Clear Dry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeWeather('rain')}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-[11px] font-medium ${
                      weather === 'rain'
                        ? 'bg-amber-500 text-[#120f0c]'
                        : 'text-[#c9b9a6] hover:text-[#fbf6ee]'
                    }`}
                  >
                    <CloudRain className="h-3 w-3" />
                    <span>Monsoon Rain</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reward & Status Toasts */}
      <div className="pointer-events-none fixed inset-x-0 top-20 flex flex-col items-center gap-2 px-4">
        {rewardBanner && (
          <div className="rounded-xl border border-emerald-400/40 bg-[#0f2419]/92 px-4 py-2.5 text-center shadow-lg">
            <div className="font-mono-num text-base font-bold text-emerald-300">+₹{rewardBanner.amount}</div>
            <div className="text-xs text-emerald-100">{rewardBanner.title}</div>
          </div>
        )}
        {statusToast && !rewardBanner && (
          <div className="rounded-lg border border-[#ffe0b2]/16 bg-[#120f0c]/88 px-3.5 py-1.5 text-xs text-[#fbf6ee] shadow">
            {statusToast}
          </div>
        )}
      </div>

      {/* Bottom Telemetry & Desktop Prompt */}
      {!hudHidden && hasStarted && (
        <div className="flex flex-col items-center gap-2 pb-4 sm:pb-5 px-4">
          {!showTouchOverlay && (telemetry.interaction || telemetry.canToggleTrolley) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {telemetry.interaction && (
                <button
                  type="button"
                  onClick={onInteract}
                  className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/50 bg-[#17120e]/92 px-4 py-2 text-xs font-semibold text-[#fbf6ee] shadow-lg hover:bg-[#261d16] whitespace-nowrap"
                >
                  <span className="rounded bg-amber-500 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#120f0c]">
                    E
                  </span>
                  <span>{telemetry.interactionLabel}</span>
                </button>
              )}

              {telemetry.activeVehicle === 'tractor' && telemetry.canToggleTrolley && (
                <button
                  type="button"
                  onClick={onToggleTrolley}
                  className="pointer-events-auto flex items-center gap-2 rounded-xl border border-sky-400/45 bg-[#121820]/92 px-3.5 py-2 text-xs font-semibold text-[#fbf6ee] shadow-lg hover:bg-[#1a2531] whitespace-nowrap"
                >
                  <span className="rounded bg-sky-400 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#0e141b]">
                    T
                  </span>
                  <span>{telemetry.trolleyAttached ? 'Detach Trolley' : 'Attach Trolley'}</span>
                </button>
              )}
            </div>
          )}

          {telemetry.inVehicle ? (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 sm:gap-4 rounded-xl border border-[#ffe0b2]/16 bg-[#120f0c]/88 px-4 py-2">
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                {telemetry.activeVehicle === 'tractor' && telemetry.trolleyAttached
                  ? 'Tractor + Trolley'
                  : telemetry.activeVehicleLabel || 'Vehicle'}
              </span>

              <span className="text-[#ffe0b2]/20" aria-hidden="true">
                ·
              </span>

              <div className="flex items-baseline gap-1.5">
                <span className="font-mono-num text-xl font-bold text-[#fbf6ee]">{telemetry.speedKmh}</span>
                <span className="text-[11px] text-[#c9b9a6]">km/h</span>
              </div>

              <span className="text-[#ffe0b2]/20" aria-hidden="true">
                ·
              </span>

              <div className="font-mono-num text-xs font-bold text-amber-400">{telemetry.gear}</div>

              <span className="text-[#ffe0b2]/20" aria-hidden="true">
                ·
              </span>

              <div className="flex items-center gap-2">
                <Fuel className={`h-3.5 w-3.5 ${telemetry.fuel < 20 ? 'text-rose-400' : 'text-amber-400'}`} />
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#2e241b]">
                  <div
                    className={`h-full transition-all ${telemetry.fuel < 20 ? 'bg-rose-500' : 'bg-amber-400'}`}
                    style={{ width: `${telemetry.fuel}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11px] text-[#c9b9a6]">{telemetry.fuel}%</span>
              </div>

              <button
                type="button"
                onClick={onToggleCameraView}
                title="Switch Chase / Interior Cockpit Camera (V)"
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  telemetry.cameraView === 'cockpit'
                    ? 'border-amber-400 bg-amber-500 text-[#120f0c]'
                    : 'border-[#ffe0b2]/20 bg-[#1e1711] text-[#fbf6ee] hover:bg-[#2c2219]'
                }`}
              >
                <Camera className="h-3 w-3" />
                <span>{telemetry.cameraView === 'cockpit' ? 'Cockpit' : 'Cam [V]'}</span>
              </button>

              {telemetry.cargoLoaded && (
                <div className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                  <PackageCheck className="h-3.5 w-3.5" />
                  <span>Cargo Loaded</span>
                </div>
              )}
            </div>
          ) : (
            !showTouchOverlay && (
              <div className="rounded-lg border border-[#ffe0b2]/12 bg-[#120f0c]/75 px-3 py-1 text-[11px] text-[#c9b9a6]">
                WASD Move · Shift Sprint · Space Jump · E Enter/Shop · M World Map · Drag to Orbit
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
