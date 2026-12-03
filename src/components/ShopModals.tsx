import React, { useState } from 'react';
import {
  Car,
  Check,
  Fuel,
  Home,
  Paintbrush,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tractor,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type {
  PlayerOutfitId,
  PlayerShoeId,
  PropertyListing,
  RimStyle,
  ShopCatalogKind,
  VehicleModConfig,
  VehicleType,
} from '../types/game';

export interface ShopModalsProps {
  shopKind: ShopCatalogKind;
  propertyId: string | null;
  money: number;
  fuel: number;
  ownedVehicles: VehicleType[];
  ownedProperties: string[];
  ownedOutfits: PlayerOutfitId[];
  ownedShoes: PlayerShoeId[];
  equippedOutfit: PlayerOutfitId;
  equippedShoes: PlayerShoeId;
  vehicleMods: Partial<Record<VehicleType, VehicleModConfig>>;
  harvestTimers: Record<string, number>;
  properties: PropertyListing[];
  onClose: () => void;
  onBuyOrSummonVehicle: (type: VehicleType, price: number, label: string) => void;
  onBuyOrEquipOutfit: (id: PlayerOutfitId, price: number, label: string) => void;
  onBuyOrEquipShoes: (id: PlayerShoeId, price: number, label: string) => void;
  onBuyGroceryItem: (itemId: 'chai_samosa' | 'ration_crate' | 'diesel_can', price: number) => void;
  onApplyVehicleMod: (type: VehicleType, nextMod: VehicleModConfig, cost: number, summary: string) => void;
  onBuyProperty: (prop: PropertyListing) => void;
  onHarvestProperty: (prop: PropertyListing) => void;
  onSummonToGarage: (prop: PropertyListing) => void;
}

const VEHICLE_CATALOG: Array<{
  type: VehicleType;
  label: string;
  subtitle: string;
  price: number;
  shop: 'car_showroom' | 'tractor_showroom' | 'pickup_showroom';
  specs: string;
}> = [
  {
    type: 'hatchback',
    label: 'Desi Swift Hatchback',
    subtitle: 'Shekhawat Motors · Compact Indian City & Highway Car',
    price: 6500,
    shop: 'car_showroom',
    specs: 'Top 135 km/h · RHD Cockpit · Agile Handling',
  },
  {
    type: 'suv',
    label: 'Thar-Safari 4x4 SUV',
    subtitle: 'Shekhawat Motors · All-Terrain Desert & Highway SUV',
    price: 14000,
    shop: 'car_showroom',
    specs: 'Top 122 km/h · High Clearance · Strong Mud Grip',
  },
  {
    type: 'tractor',
    label: 'Mahindra 265 DI Tractor',
    subtitle: 'Mahindra Tractor Agency · Heavy Agricultural Powerhouse',
    price: 0,
    shop: 'tractor_showroom',
    specs: 'Dual Trolley Hitch · High Torque · Zero Field Slip',
  },
  {
    type: 'pickup',
    label: 'RJ-14 Bolero Pickup',
    subtitle: 'Bharat Commercial Motors · Painted Folk-Art Utility Pickup',
    price: 0,
    shop: 'pickup_showroom',
    specs: 'Top 95 km/h · Cargo Bed · Village & Highway Workhorse',
  },
  {
    type: 'cargo_truck',
    label: 'Bharat 1613 Highway Truck',
    subtitle: 'Bharat Commercial Motors · 6-Tyre Heavy Freight Carrier',
    price: 18500,
    shop: 'pickup_showroom',
    specs: 'Top 86 km/h · High Cargo Capacity · Dual-Tone Horn',
  },
];

const OUTFIT_CATALOG: Array<{
  id: PlayerOutfitId;
  label: string;
  desc: string;
  price: number;
  swatch: string;
}> = [
  {
    id: 'cream_shirt',
    label: 'Cream Rolled-Cuff Shirt',
    desc: 'Classic breathable cotton village shirt & dark trousers',
    price: 0,
    swatch: '#f2d9a8',
  },
  {
    id: 'sky_kurta',
    label: 'Sky Cotton Kurta Pajama',
    desc: 'Traditional textured sky-blue kurta & crisp white pajama',
    price: 400,
    swatch: '#6cb5d2',
  },
  {
    id: 'mint_kurta',
    label: 'Mint Festive Kurta',
    desc: 'Buttoned mint-green collared kurta & earthy khaki trousers',
    price: 450,
    swatch: '#99cbb0',
  },
  {
    id: 'desert_jacket',
    label: 'Highway Denim & Leather Vest',
    desc: 'Rugged Slate shirt, dark jeans & tan leather driver vest',
    price: 950,
    swatch: '#6b4423',
  },
  {
    id: 'royal_vest',
    label: 'Rajputana Safa & Bandhgala',
    desc: 'Maroon Nehru jacket, ivory kurta & golden Rajasthani safa',
    price: 1200,
    swatch: '#7c2d12',
  },
];

const SHOE_CATALOG: Array<{
  id: PlayerShoeId;
  label: string;
  desc: string;
  price: number;
  swatch: string;
}> = [
  {
    id: 'leather_boots',
    label: 'Brown Farm Leather Boots',
    desc: 'Tough everyday rural leather boots for dirt & fields',
    price: 0,
    swatch: '#4a3222',
  },
  {
    id: 'rajasthani_mojari',
    label: 'Jaipur Golden Mojari',
    desc: 'Handcrafted curled-toe ethnic juttis with gold trim',
    price: 550,
    swatch: '#b45309',
  },
  {
    id: 'sports_sneakers',
    label: 'Highway Runner Sneakers',
    desc: 'Lightweight cushioned sole sneakers with white midsole',
    price: 700,
    swatch: '#1e293b',
  },
];

const PAINT_SWATCHES: Array<{ name: string; hex: number; css: string }> = [
  { name: 'Pearl White', hex: 0xf4f1e8, css: '#f4f1e8' },
  { name: 'Rajasthani Crimson', hex: 0xb91c1c, css: '#b91c1c' },
  { name: 'Saffron Gold', hex: 0xd97706, css: '#d97706' },
  { name: 'Midnight Slate', hex: 0x1e293b, css: '#1e293b' },
  { name: 'Royal Blue', hex: 0x1d4ed8, css: '#1d4ed8' },
  { name: 'Forest Green', hex: 0x15803d, css: '#15803d' },
];

const VEHICLE_LABELS: Record<VehicleType, string> = {
  pickup: 'RJ-14 Pickup',
  tractor: 'Mahindra Tractor',
  hatchback: 'Desi Swift Car',
  suv: 'Thar-Safari SUV',
  cargo_truck: 'Bharat 1613 Truck',
};

function defaultModFor(type: VehicleType): VehicleModConfig {
  if (type === 'tractor') return { paintHex: 0xd11e18, rimStyle: 'steel', bullbar: false, performanceStage: 1 };
  if (type === 'hatchback') return { paintHex: 0xd97706, rimStyle: 'alloy', bullbar: false, performanceStage: 1 };
  if (type === 'suv') return { paintHex: 0x1e293b, rimStyle: 'alloy', bullbar: true, performanceStage: 1 };
  if (type === 'cargo_truck') return { paintHex: 0xc2410c, rimStyle: 'steel', bullbar: true, performanceStage: 1 };
  return { paintHex: 0xf4f1e8, rimStyle: 'steel', bullbar: true, performanceStage: 1 };
}

export const ShopModals: React.FC<ShopModalsProps> = ({
  shopKind,
  propertyId,
  money,
  fuel,
  ownedVehicles,
  ownedProperties,
  ownedOutfits,
  ownedShoes,
  equippedOutfit,
  equippedShoes,
  vehicleMods,
  harvestTimers,
  properties,
  onClose,
  onBuyOrSummonVehicle,
  onBuyOrEquipOutfit,
  onBuyOrEquipShoes,
  onBuyGroceryItem,
  onApplyVehicleMod,
  onBuyProperty,
  onHarvestProperty,
  onSummonToGarage,
}) => {
  const [selectedGarageVehicle, setSelectedGarageVehicle] = useState<VehicleType>(ownedVehicles[0] ?? 'pickup');
  const currentMod = vehicleMods[selectedGarageVehicle] ?? defaultModFor(selectedGarageVehicle);
  const activeProperty = propertyId ? properties.find((p) => p.id === propertyId) ?? null : null;

  const titleMap: Record<ShopCatalogKind, { title: string; subtitle: string }> = {
    car_showroom: {
      title: 'Shekhawat Motors Car Showroom',
      subtitle: 'Inspect & buy Hatchbacks and 4x4 SUVs with full RHD cockpit interiors',
    },
    tractor_showroom: {
      title: 'Mahindra Tractor & Trolley Agency',
      subtitle: 'Agricultural tractors, hydraulic hitches & field haulage equipment',
    },
    pickup_showroom: {
      title: 'Bharat Commercial Dealership',
      subtitle: 'Commercial pickups & heavy 6-tyre highway cargo trucks',
    },
    clothing_shop: {
      title: 'Rajputana Vastralayam',
      subtitle: 'Buy & wear traditional kurtas, shirts, jackets & Rajasthani safas',
    },
    shoe_shop: {
      title: 'Jaipur Mojari & Footwear',
      subtitle: 'Authentic ethnic mojaris, farm leather boots & highway sneakers',
    },
    grocery_shop: {
      title: 'Village Kirana & Highway Mart',
      subtitle: 'Hot chai snacks, household rations & emergency diesel cans',
    },
    mod_garage: {
      title: 'Ustad Modification Garage',
      subtitle: 'Custom paint jobs, alloy/gold rims, chrome bullbars & Stage-2 turbo tuning',
    },
    property_deed: {
      title: activeProperty ? activeProperty.title : 'Land & Farmhouse Registry',
      subtitle: activeProperty ? activeProperty.subtitle : 'Purchase farmland & farmhouse estates across Rajasthan–Haryana',
    },
  };

  const hdr = titleMap[shopKind];

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#0d0a08]/75 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#ffe0b2]/25 bg-[#16110d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#ffe0b2]/14 bg-[#1d1611] px-5 py-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#fbf6ee]">{hdr.title}</h2>
            <p className="mt-0.5 text-xs text-[#c9b9a6]">{hdr.subtitle}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-300">
              ₹{money.toLocaleString('en-IN')}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ffe0b2]/20 bg-[#261d16] text-[#fbf6ee] hover:bg-[#33271e]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-3">
          {(shopKind === 'car_showroom' || shopKind === 'tractor_showroom' || shopKind === 'pickup_showroom') &&
            VEHICLE_CATALOG.filter((v) => v.shop === shopKind).map((item) => {
              const owned = ownedVehicles.includes(item.type);
              const canAfford = money >= item.price;
              const Icon = item.type === 'tractor' ? Tractor : item.type === 'cargo_truck' ? Truck : Car;
              return (
                <div
                  key={item.type}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#fbf6ee]">{item.label}</span>
                        {owned && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            OWNED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#c9b9a6]">{item.subtitle}</div>
                      <div className="mt-1 text-[11px] text-amber-200/80">{item.specs}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onBuyOrSummonVehicle(item.type, item.price, item.label)}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      owned
                        ? 'bg-emerald-500 text-[#0c1a12] hover:bg-emerald-400'
                        : canAfford
                          ? 'bg-amber-500 text-[#120f0c] hover:bg-amber-400'
                          : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                    }`}
                  >
                    {owned ? 'Summon Nearby' : `Buy ₹${item.price.toLocaleString('en-IN')}`}
                  </button>
                </div>
              );
            })}

          {shopKind === 'clothing_shop' &&
            OUTFIT_CATALOG.map((item) => {
              const owned = ownedOutfits.includes(item.id);
              const equipped = equippedOutfit === item.id;
              const canAfford = money >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 shrink-0"
                      style={{ backgroundColor: item.swatch }}
                    >
                      <Shirt className="h-5 w-5 text-[#17120e]" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-[#fbf6ee]">{item.label}</div>
                      <div className="text-[11px] text-[#c9b9a6]">{item.desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onBuyOrEquipOutfit(item.id, item.price, item.label)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-[#31261d] text-[#fbf6ee] hover:bg-[#3f3125]'
                          : canAfford
                            ? 'bg-amber-500 text-[#120f0c] hover:bg-amber-400'
                            : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                    }`}
                  >
                    {equipped ? 'Equipped' : owned ? 'Wear Outfit' : `Buy ₹${item.price}`}
                  </button>
                </div>
              );
            })}

          {shopKind === 'shoe_shop' &&
            SHOE_CATALOG.map((item) => {
              const owned = ownedShoes.includes(item.id);
              const equipped = equippedShoes === item.id;
              const canAfford = money >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-xl border border-white/20 shrink-0"
                      style={{ backgroundColor: item.swatch }}
                    />
                    <div>
                      <div className="font-semibold text-sm text-[#fbf6ee]">{item.label}</div>
                      <div className="text-[11px] text-[#c9b9a6]">{item.desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onBuyOrEquipShoes(item.id, item.price, item.label)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-[#31261d] text-[#fbf6ee] hover:bg-[#3f3125]'
                          : canAfford
                            ? 'bg-amber-500 text-[#120f0c] hover:bg-amber-400'
                            : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                    }`}
                  >
                    {equipped ? 'Wearing' : owned ? 'Equip' : `Buy ₹${item.price}`}
                  </button>
                </div>
              );
            })}

          {shopKind === 'grocery_shop' && (
            <div className="space-y-3">
              {[
                {
                  id: 'chai_samosa' as const,
                  title: 'Masala Chai & Hot Samosa',
                  desc: 'Fresh roadside snack & village energy boost',
                  price: 40,
                  icon: ShoppingBag,
                },
                {
                  id: 'ration_crate' as const,
                  title: 'Monthly Atta & Spice Ration Pack',
                  desc: 'Stock up pantry supplies for your village home',
                  price: 120,
                  icon: ShoppingBag,
                },
                {
                  id: 'diesel_can' as const,
                  title: '10L Emergency Diesel Jerrycan',
                  desc: `Refills +35% diesel instantly (Current: ${Math.round(fuel)}%)`,
                  price: 80,
                  icon: Fuel,
                },
              ].map((g) => {
                const Icon = g.icon;
                const canAfford = money >= g.price;
                return (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-[#fbf6ee]">{g.title}</div>
                        <div className="text-[11px] text-[#c9b9a6]">{g.desc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyGroceryItem(g.id, g.price)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        canAfford
                          ? 'bg-amber-500 text-[#120f0c] hover:bg-amber-400'
                          : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                      }`}
                    >
                      Buy ₹{g.price}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {shopKind === 'mod_garage' && (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-[#c9b9a6]">Select Owned Vehicle to Customize</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ownedVehicles.map((vt) => (
                    <button
                      key={vt}
                      type="button"
                      onClick={() => setSelectedGarageVehicle(vt)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedGarageVehicle === vt
                          ? 'border-amber-400 bg-amber-500 text-[#120f0c]'
                          : 'border-[#ffe0b2]/15 bg-[#201812] text-[#fbf6ee] hover:bg-[#2c2219]'
                      }`}
                    >
                      {VEHICLE_LABELS[vt]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paint Color */}
              <div className="rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#fbf6ee]">
                    <Paintbrush className="h-3.5 w-3.5 text-amber-400" />
                    Body Paint Spray (₹300)
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => {
                    const active = currentMod.paintHex === sw.hex;
                    return (
                      <button
                        key={sw.name}
                        type="button"
                        disabled={!active && money < 300}
                        onClick={() =>
                          onApplyVehicleMod(
                            selectedGarageVehicle,
                            { ...currentMod, paintHex: sw.hex },
                            active ? 0 : 300,
                            `${VEHICLE_LABELS[selectedGarageVehicle]} repainted ${sw.name}`,
                          )
                        }
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                          active
                            ? 'border-amber-400 bg-[#2f2419] text-amber-200'
                            : 'border-[#ffe0b2]/15 bg-[#17110d] text-[#d7c8b6] hover:bg-[#261d16] disabled:opacity-45'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: sw.css }}
                        />
                        <span>{sw.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Wheel Rims */}
              <div className="rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5">
                <div className="text-xs font-semibold text-[#fbf6ee]">Rim &amp; Alloy Finish (₹400)</div>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(['steel', 'alloy', 'gold', 'crimson'] as RimStyle[]).map((rim) => {
                    const active = currentMod.rimStyle === rim;
                    return (
                      <button
                        key={rim}
                        type="button"
                        disabled={!active && money < 400}
                        onClick={() =>
                          onApplyVehicleMod(
                            selectedGarageVehicle,
                            { ...currentMod, rimStyle: rim },
                            active ? 0 : 400,
                            `${VEHICLE_LABELS[selectedGarageVehicle]} fitted with ${rim} rims`,
                          )
                        }
                        className={`rounded-lg border py-2 text-xs font-semibold capitalize ${
                          active
                            ? 'border-amber-400 bg-amber-500 text-[#120f0c]'
                            : 'border-[#ffe0b2]/15 bg-[#17110d] text-[#fbf6ee] hover:bg-[#261d16] disabled:opacity-45'
                        }`}
                      >
                        {rim}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bullbar & Stage 2 Tune */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={money < 600}
                  onClick={() =>
                    onApplyVehicleMod(
                      selectedGarageVehicle,
                      { ...currentMod, bullbar: !currentMod.bullbar },
                      600,
                      `${VEHICLE_LABELS[selectedGarageVehicle]} bullbar ${!currentMod.bullbar ? 'installed' : 'removed'}`,
                    )
                  }
                  className="flex items-center justify-between rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5 text-left hover:bg-[#281e16] disabled:opacity-45"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbf6ee]">
                      <Wrench className="h-3.5 w-3.5 text-amber-400" />
                      <span>Front Bullbar</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#c9b9a6]">
                      {currentMod.bullbar ? 'Installed · Click to remove' : 'Install chrome guard'}
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-amber-300">₹600</span>
                </button>

                <button
                  type="button"
                  disabled={currentMod.performanceStage === 2 || money < 1500}
                  onClick={() =>
                    onApplyVehicleMod(
                      selectedGarageVehicle,
                      { ...currentMod, performanceStage: 2 },
                      1500,
                      `${VEHICLE_LABELS[selectedGarageVehicle]} Stage-2 Turbo tuned (+18% power)!`,
                    )
                  }
                  className="flex items-center justify-between rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-3.5 text-left hover:bg-[#281e16] disabled:opacity-55"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbf6ee]">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Stage-2 Turbo Tune</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#c9b9a6]">
                      {currentMod.performanceStage === 2 ? 'Already Stage-2 Tuned' : '+18% torque & top speed'}
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-emerald-300">
                    {currentMod.performanceStage === 2 ? <Check className="h-4 w-4" /> : '₹1,500'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {shopKind === 'property_deed' && activeProperty && (
            <div className="space-y-4">
              {(() => {
                const owned = ownedProperties.includes(activeProperty.id);
                const lastHarvest = harvestTimers[activeProperty.id] ?? 0;
                const cooldownLeftSec = Math.max(0, Math.ceil((lastHarvest + 45_000 - Date.now()) / 1000));
                const canAfford = money >= activeProperty.price;

                return (
                  <div className="rounded-xl border border-[#ffe0b2]/15 bg-[#201812] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0">
                          <Home className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-base text-[#fbf6ee]">{activeProperty.title}</span>
                            {owned && (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                OWNED DEED
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#c9b9a6]">{activeProperty.subtitle}</p>
                        </div>
                      </div>
                      <span className="font-mono-num text-sm font-bold text-amber-300 shrink-0">
                        ₹{activeProperty.price.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#17110d] p-3 text-xs">
                      <div>
                        <div className="text-[#c9b9a6]">Type</div>
                        <div className="font-semibold capitalize text-[#fbf6ee]">{activeProperty.kind}</div>
                      </div>
                      <div>
                        <div className="text-[#c9b9a6]">Periodic Yield</div>
                        <div className="font-mono-num font-semibold text-emerald-300">
                          +₹{activeProperty.harvestReward.toLocaleString('en-IN')} / 45s
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {!owned ? (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyProperty(activeProperty)}
                          className={`flex-1 rounded-xl py-2.5 text-xs font-semibold ${
                            canAfford
                              ? 'bg-emerald-500 text-[#0c1a12] hover:bg-emerald-400'
                              : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                          }`}
                        >
                          Purchase Property Deed (₹{activeProperty.price.toLocaleString('en-IN')})
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={cooldownLeftSec > 0}
                            onClick={() => onHarvestProperty(activeProperty)}
                            className={`flex-1 rounded-xl py-2.5 text-xs font-semibold ${
                              cooldownLeftSec === 0
                                ? 'bg-amber-500 text-[#120f0c] hover:bg-amber-400'
                                : 'cursor-not-allowed bg-[#2e241c] text-[#8a7a69]'
                            }`}
                          >
                            {cooldownLeftSec > 0
                              ? `Yield Ready in ${cooldownLeftSec}s`
                              : `Collect Harvest (+₹${activeProperty.harvestReward.toLocaleString('en-IN')})`}
                          </button>
                          {activeProperty.garageSpawn && (
                            <button
                              type="button"
                              onClick={() => onSummonToGarage(activeProperty)}
                              className="rounded-xl border border-amber-400/40 bg-[#261d16] px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-[#34281e]"
                            >
                              Summon Vehicle Here
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
