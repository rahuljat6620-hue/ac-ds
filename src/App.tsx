import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MiniMapModal } from './components/MiniMapModal';
import { ShopModals } from './components/ShopModals';
import { TouchControls } from './components/TouchControls';
import { GameAudioEngine } from './game/audio';
import { ApnaIndiaEngine } from './game/engine';
import type {
  ControlVisibility,
  GameMode,
  GraphicsQuality,
  InputState,
  MiniMapMarker,
  MissionContract,
  PlayerOutfitId,
  PlayerShoeId,
  PropertyListing,
  RewardEvent,
  SaveData,
  ShopCatalogKind,
  TelemetrySnapshot,
  TimeOfDay,
  Vec2,
  VehicleModConfig,
  VehicleType,
  WeatherMode,
} from './types/game';

const STORAGE_KEY = 'apna_india_save_v1';

function loadSaveData(): SaveData {
  const defaults: SaveData = {
    money: 500,
    deliveriesCompleted: 0,
    fuel: 100,
    ownedVehicles: ['pickup', 'tractor'],
    ownedProperties: [],
    ownedOutfits: ['cream_shirt'],
    ownedShoes: ['leather_boots'],
    equippedOutfit: 'cream_shirt',
    equippedShoes: 'leather_boots',
    vehicleMods: {},
    harvestTimers: {},
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        money: typeof parsed.money === 'number' ? parsed.money : defaults.money,
        deliveriesCompleted:
          typeof parsed.deliveriesCompleted === 'number'
            ? parsed.deliveriesCompleted
            : defaults.deliveriesCompleted,
        fuel:
          typeof parsed.fuel === 'number'
            ? Math.max(25, Math.min(100, parsed.fuel))
            : defaults.fuel,
        ownedVehicles:
          Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length > 0
            ? parsed.ownedVehicles
            : defaults.ownedVehicles,
        ownedProperties: Array.isArray(parsed.ownedProperties)
          ? parsed.ownedProperties
          : defaults.ownedProperties,
        ownedOutfits:
          Array.isArray(parsed.ownedOutfits) && parsed.ownedOutfits.length > 0
            ? parsed.ownedOutfits
            : defaults.ownedOutfits,
        ownedShoes:
          Array.isArray(parsed.ownedShoes) && parsed.ownedShoes.length > 0
            ? parsed.ownedShoes
            : defaults.ownedShoes,
        equippedOutfit: parsed.equippedOutfit ?? defaults.equippedOutfit,
        equippedShoes: parsed.equippedShoes ?? defaults.equippedShoes,
        vehicleMods: parsed.vehicleMods ?? defaults.vehicleMods,
        harvestTimers: parsed.harvestTimers ?? defaults.harvestTimers,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return defaults;
}

function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage write errors
  }
}

const INITIAL_MISSION: MissionContract = {
  id: 'mission_1',
  title: 'Deliver Cement & Hardware to Construction Yard',
  cargoLabel: 'Cement & Hardware Crates',
  pickupName: 'Gram Mandi Depot',
  dropoffName: 'Village Construction Yard',
  pickupPos: { x: 11.5, z: -16 },
  dropoffPos: { x: 44.5, z: 7.5 },
  reward: 320,
  stage: 'to_pickup',
};

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  inVehicle: false,
  activeVehicle: null,
  activeVehicleLabel: '',
  trolleyAttached: true,
  canToggleTrolley: false,
  cameraView: 'chase',
  speedKmh: 0,
  fuel: 100,
  gear: 'N',
  cargoLoaded: false,
  nearVehicle: false,
  interaction: null,
  interactionLabel: '',
  activeShopKind: null,
  activePropertyId: null,
  zoneName: 'NH-48 Rajasthan–Haryana Highway',
  waypointLabel: 'Gram Mandi Depot',
  waypointDistanceM: 21,
  waypointBearingRad: 0,
  playerPos: { x: -8.5, z: -12 },
  playerHeadingRad: 0,
  surface: 'dirt',
  fps: 60,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApnaIndiaEngine | null>(null);
  const audioRef = useRef<GameAudioEngine | null>(null);

  const initialSave = useRef<SaveData>(loadSaveData());
  const keysPressed = useRef<Set<string>>(new Set());
  const orbitPointerId = useRef<number | null>(null);
  const lastPointer = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const inputRef = useRef<InputState>({
    moveX: 0,
    moveY: 0,
    throttle: 0,
    brake: 0,
    steer: 0,
    jumpPressed: false,
    sprint: false,
    hornActive: false,
    cameraYawDelta: 0,
    cameraPitchDelta: 0,
  });

  const [hasStarted, setHasStarted] = useState(false);
  const [mode, setMode] = useState<GameMode>('mission');
  const [saveState, setSaveState] = useState<SaveData>(initialSave.current);
  const [mission, setMission] = useState<MissionContract>(INITIAL_MISSION);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    ...INITIAL_TELEMETRY,
    fuel: Math.round(initialSave.current.fuel),
  });
  const [controlVisibility, setControlVisibility] = useState<ControlVisibility>('auto');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hudHidden, setHudHidden] = useState(false);
  const [quality, setQuality] = useState<GraphicsQuality>('high');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('afternoon');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [rewardBanner, setRewardBanner] = useState<RewardEvent | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [activeModal, setActiveModal] = useState<{
    shopKind: ShopCatalogKind;
    propertyId: string | null;
  } | null>(null);
  const [miniMapOpen, setMiniMapOpen] = useState(false);
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [miniMapMarkers, setMiniMapMarkers] = useState<MiniMapMarker[]>([]);
  const [customWaypoint, setCustomWaypoint] = useState<{ label: string; x: number; z: number } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const rewardTimerRef = useRef<number | null>(null);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = Boolean(activeModal || miniMapOpen);

  const commitSaveUpdate = useCallback((updater: (prev: SaveData) => SaveData) => {
    const next = updater(initialSave.current);
    initialSave.current = next;
    setSaveState(next);
    persistSaveData(next);
    return next;
  }, []);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusToast(null), 3200);
  }, []);

  const showReward = useCallback((ev: RewardEvent) => {
    setRewardBanner(ev);
    if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
    rewardTimerRef.current = window.setTimeout(() => setRewardBanner(null), 3400);
  }, []);

  const unlockAudio = useCallback(() => {
    audioRef.current?.unlock();
  }, []);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      setIsTouchDevice(coarse || window.innerWidth < 860);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new GameAudioEngine();
    audioRef.current = audio;

    const engine = new ApnaIndiaEngine(container, inputRef, audio, initialSave.current, {
      onTelemetry: (snap) => setTelemetry(snap),
      onMissionChange: (nextMission) => setMission(nextMission),
      onMoneyChange: (nextMoney, nextDeliveries) => {
        commitSaveUpdate((prev) => ({
          ...prev,
          money: nextMoney,
          deliveriesCompleted: nextDeliveries,
        }));
      },
      onFuelChange: (nextFuel) => {
        commitSaveUpdate((prev) => ({ ...prev, fuel: nextFuel }));
      },
      onReward: showReward,
      onStatusToast: showToast,
      onContextLost: (lost) => setContextLost(lost),
      onOpenShop: (shopKind, propertyId) => {
        keysPressed.current.clear();
        inputRef.current.throttle = 0;
        inputRef.current.brake = 0;
        inputRef.current.steer = 0;
        inputRef.current.moveX = 0;
        inputRef.current.moveY = 0;
        setActiveModal({ shopKind, propertyId });
      },
    });
    engineRef.current = engine;
    setProperties(engine.getProperties());
    setMiniMapMarkers(engine.getMiniMapMarkers());

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [commitSaveUpdate, showReward, showToast]);

  useEffect(() => {
    const syncKeys = () => {
      const keys = keysPressed.current;
      const forward = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
      const backward = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
      const left = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
      const right = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;

      inputRef.current.moveY = forward - backward;
      inputRef.current.moveX = right - left;
      inputRef.current.throttle = forward;
      inputRef.current.brake = backward || (keys.has('Space') ? 1 : 0);
      inputRef.current.steer = right - left;
      inputRef.current.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      inputRef.current.hornActive = keys.has('KeyF');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      audioRef.current?.unlock();

      if (e.code === 'Escape') {
        setActiveModal(null);
        setMiniMapOpen(false);
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        setActiveModal(null);
        setMiniMapOpen((prev) => !prev);
        return;
      }

      if (modalOpenRef.current) {
        return;
      }

      if (e.code === 'KeyH') {
        setHudHidden((prev) => !prev);
        return;
      }
      if (e.code === 'KeyV' && !e.repeat) {
        engineRef.current?.toggleCameraView();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        engineRef.current?.triggerPrimaryInteraction();
        return;
      }
      if (e.code === 'KeyT' && !e.repeat) {
        engineRef.current?.toggleTrolleyHitch();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        inputRef.current.jumpPressed = true;
      }
      keysPressed.current.add(e.code);
      syncKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
      syncKeys();
    };

    const onBlur = () => {
      keysPressed.current.clear();
      syncKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleStart = (chosenMode: GameMode) => {
    unlockAudio();
    setMode(chosenMode);
    setHasStarted(true);
    engineRef.current?.setActive(true);
    engineRef.current?.setMode(chosenMode);
  };

  const handleChangeMode = (nextMode: GameMode) => {
    unlockAudio();
    setMode(nextMode);
    engineRef.current?.setMode(nextMode);
  };

  const handleCycleControls = () => {
    setControlVisibility((prev) => (prev === 'auto' ? 'touch' : prev === 'touch' ? 'keyboard' : 'auto'));
  };

  const handleToggleSound = () => {
    unlockAudio();
    setSoundEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(!next);
      return next;
    });
  };

  const handleChangeQuality = (q: GraphicsQuality) => {
    setQuality(q);
    engineRef.current?.setQuality(q);
  };

  const handleChangeTimeOfDay = (t: TimeOfDay) => {
    setTimeOfDay(t);
    engineRef.current?.setTimeOfDay(t);
  };

  const handleChangeWeather = (w: WeatherMode) => {
    setWeather(w);
    engineRef.current?.setWeather(w);
  };

  // Shop / Garage / Property Handlers
  const handleBuyOrSummonVehicle = (type: VehicleType, price: number, label: string) => {
    const alreadyOwned = saveState.ownedVehicles.includes(type);
    if (!alreadyOwned) {
      if (saveState.money < price) {
        showToast(`Need ₹${price.toLocaleString('en-IN')} to buy ${label}.`);
        return;
      }
      const next = commitSaveUpdate((prev) => ({
        ...prev,
        money: prev.money - price,
        ownedVehicles: [...prev.ownedVehicles, type],
      }));
      engineRef.current?.syncEconomy(next.money, next.fuel);
      audioRef.current?.playRewardChime();
      showToast(`Purchased ${label}!`);
    }
    engineRef.current?.summonVehicleNearPlayer(type);
    setActiveModal(null);
  };

  const handleBuyOrEquipOutfit = (id: PlayerOutfitId, price: number, label: string) => {
    const owned = saveState.ownedOutfits.includes(id);
    if (!owned && saveState.money < price) {
      showToast(`Need ₹${price} for ${label}.`);
      return;
    }
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: owned ? prev.money : prev.money - price,
      ownedOutfits: owned ? prev.ownedOutfits : [...prev.ownedOutfits, id],
      equippedOutfit: id,
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    engineRef.current?.setPlayerAppearance(next.equippedOutfit, next.equippedShoes);
    audioRef.current?.playCrateLoad();
    showToast(`Now wearing ${label}.`);
  };

  const handleBuyOrEquipShoes = (id: PlayerShoeId, price: number, label: string) => {
    const owned = saveState.ownedShoes.includes(id);
    if (!owned && saveState.money < price) {
      showToast(`Need ₹${price} for ${label}.`);
      return;
    }
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: owned ? prev.money : prev.money - price,
      ownedShoes: owned ? prev.ownedShoes : [...prev.ownedShoes, id],
      equippedShoes: id,
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    engineRef.current?.setPlayerAppearance(next.equippedOutfit, next.equippedShoes);
    audioRef.current?.playCrateLoad();
    showToast(`Equipped ${label}.`);
  };

  const handleBuyGroceryItem = (itemId: 'chai_samosa' | 'ration_crate' | 'diesel_can', price: number) => {
    if (saveState.money < price) {
      showToast(`Need ₹${price}.`);
      return;
    }
    const fuelGain = itemId === 'diesel_can' ? 35 : 0;
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: prev.money - price,
      fuel: Math.min(100, prev.fuel + fuelGain),
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    if (itemId === 'diesel_can') {
      audioRef.current?.playRefuel();
      showToast('Added +35% diesel from emergency jerrycan!');
    } else if (itemId === 'chai_samosa') {
      audioRef.current?.playCrateLoad();
      showToast('Enjoyed hot Masala Chai & Samosa!');
    } else {
      audioRef.current?.playCrateLoad();
      showToast('Monthly Atta & Spice ration pack loaded.');
    }
  };

  const handleApplyVehicleMod = (
    type: VehicleType,
    nextMod: VehicleModConfig,
    cost: number,
    summary: string,
  ) => {
    if (saveState.money < cost) {
      showToast(`Need ₹${cost} for this modification.`);
      return;
    }
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: prev.money - cost,
      vehicleMods: { ...prev.vehicleMods, [type]: nextMod },
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    engineRef.current?.setVehicleMods(type, nextMod);
    audioRef.current?.playCrateLoad();
    showToast(summary);
  };

  const handleBuyProperty = (prop: PropertyListing) => {
    if (saveState.money < prop.price) {
      showToast(`Need ₹${prop.price.toLocaleString('en-IN')} to purchase ${prop.title}.`);
      return;
    }
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: prev.money - prop.price,
      ownedProperties: [...prev.ownedProperties, prop.id],
      harvestTimers: { ...prev.harvestTimers, [prop.id]: Date.now() },
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    audioRef.current?.playRewardChime();
    showReward({ amount: 0, title: `Purchased ${prop.title}`, timestamp: Date.now() });
    showToast(`Deed registered! You now own ${prop.title}.`);
  };

  const handleHarvestProperty = (prop: PropertyListing) => {
    const next = commitSaveUpdate((prev) => ({
      ...prev,
      money: prev.money + prop.harvestReward,
      harvestTimers: { ...prev.harvestTimers, [prop.id]: Date.now() },
    }));
    engineRef.current?.syncEconomy(next.money, next.fuel);
    audioRef.current?.playRewardChime();
    showReward({
      amount: prop.harvestReward,
      title: `Harvested ${prop.title}`,
      timestamp: Date.now(),
    });
  };

  const handleSummonToGarage = (prop: PropertyListing) => {
    if (!prop.garageSpawn) return;
    const preferredVehicle =
      telemetry.activeVehicle ?? saveState.ownedVehicles[saveState.ownedVehicles.length - 1] ?? 'pickup';
    engineRef.current?.summonVehicleNearPlayer(preferredVehicle, prop.garageSpawn);
    setActiveModal(null);
  };

  const showTouchOverlay =
    hasStarted &&
    !hudHidden &&
    !activeModal &&
    !miniMapOpen &&
    (controlVisibility === 'touch' || (controlVisibility === 'auto' && isTouchDevice));

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#120f0c]">
      <div
        ref={mountRef}
        className="h-full w-full touch-none"
        onPointerDown={(e) => {
          unlockAudio();
          orbitPointerId.current = e.pointerId;
          lastPointer.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (orbitPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastPointer.current.x;
          const dy = e.clientY - lastPointer.current.y;
          lastPointer.current = { x: e.clientX, y: e.clientY };
          inputRef.current.cameraYawDelta += dx * 0.0065;
          inputRef.current.cameraPitchDelta += dy * 0.0045;
        }}
        onPointerUp={(e) => {
          if (orbitPointerId.current === e.pointerId) {
            orbitPointerId.current = null;
          }
        }}
        onPointerCancel={() => {
          orbitPointerId.current = null;
        }}
      />

      <GameHud
        hasStarted={hasStarted}
        mode={mode}
        money={saveState.money}
        deliveriesCompleted={saveState.deliveriesCompleted}
        mission={mission}
        telemetry={telemetry}
        controlVisibility={controlVisibility}
        soundEnabled={soundEnabled}
        hudHidden={hudHidden}
        showTouchOverlay={showTouchOverlay}
        quality={quality}
        timeOfDay={timeOfDay}
        weather={weather}
        statusToast={statusToast}
        rewardBanner={rewardBanner}
        contextLost={contextLost}
        onStart={handleStart}
        onChangeMode={handleChangeMode}
        onCycleControls={handleCycleControls}
        onToggleSound={handleToggleSound}
        onToggleHud={() => setHudHidden((prev) => !prev)}
        onChangeQuality={handleChangeQuality}
        onChangeTimeOfDay={handleChangeTimeOfDay}
        onChangeWeather={handleChangeWeather}
        onInteract={() => engineRef.current?.triggerPrimaryInteraction()}
        onToggleTrolley={() => engineRef.current?.toggleTrolleyHitch()}
        onToggleCameraView={() => engineRef.current?.toggleCameraView()}
        onOpenMap={() => setMiniMapOpen(true)}
      />

      {showTouchOverlay && (
        <TouchControls
          inVehicle={telemetry.inVehicle}
          activeVehicle={telemetry.activeVehicle}
          trolleyAttached={telemetry.trolleyAttached}
          canToggleTrolley={telemetry.canToggleTrolley}
          cameraView={telemetry.cameraView}
          interaction={telemetry.interaction}
          interactionLabel={telemetry.interactionLabel}
          inputRef={inputRef}
          onInteract={() => engineRef.current?.triggerPrimaryInteraction()}
          onToggleTrolley={() => engineRef.current?.toggleTrolleyHitch()}
          onToggleCameraView={() => engineRef.current?.toggleCameraView()}
          onUnlockAudio={unlockAudio}
        />
      )}

      {activeModal && (
        <ShopModals
          shopKind={activeModal.shopKind}
          propertyId={activeModal.propertyId}
          money={saveState.money}
          fuel={telemetry.fuel}
          ownedVehicles={saveState.ownedVehicles}
          ownedProperties={saveState.ownedProperties}
          ownedOutfits={saveState.ownedOutfits}
          ownedShoes={saveState.ownedShoes}
          equippedOutfit={saveState.equippedOutfit}
          equippedShoes={saveState.equippedShoes}
          vehicleMods={saveState.vehicleMods}
          harvestTimers={saveState.harvestTimers}
          properties={properties}
          onClose={() => setActiveModal(null)}
          onBuyOrSummonVehicle={handleBuyOrSummonVehicle}
          onBuyOrEquipOutfit={handleBuyOrEquipOutfit}
          onBuyOrEquipShoes={handleBuyOrEquipShoes}
          onBuyGroceryItem={handleBuyGroceryItem}
          onApplyVehicleMod={handleApplyVehicleMod}
          onBuyProperty={handleBuyProperty}
          onHarvestProperty={handleHarvestProperty}
          onSummonToGarage={handleSummonToGarage}
        />
      )}

      {miniMapOpen && (
        <MiniMapModal
          playerPos={telemetry.playerPos}
          playerHeadingRad={telemetry.playerHeadingRad}
          zoneName={telemetry.zoneName}
          mission={mission}
          markers={miniMapMarkers}
          properties={properties}
          ownedProperties={saveState.ownedProperties}
          customWaypoint={customWaypoint}
          onSetWaypoint={(wp) => {
            setCustomWaypoint(wp);
            engineRef.current?.setCustomWaypoint(wp);
          }}
          onFastTravel={(pos: Vec2, label: string) => engineRef.current?.fastTravelTo(pos, label)}
          onClose={() => setMiniMapOpen(false)}
        />
      )}
    </main>
  );
}
