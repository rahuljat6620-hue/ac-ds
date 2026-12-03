import React, { useMemo, useState } from 'react';
import { Compass, MapPin, Navigation, X } from 'lucide-react';
import type { MiniMapMarker, MissionContract, PropertyListing, Vec2 } from '../types/game';

interface MiniMapModalProps {
  playerPos: Vec2;
  playerHeadingRad: number;
  zoneName: string;
  mission: MissionContract;
  markers: MiniMapMarker[];
  properties: PropertyListing[];
  ownedProperties: string[];
  customWaypoint: { label: string; x: number; z: number } | null;
  onSetWaypoint: (target: { label: string; x: number; z: number } | null) => void;
  onFastTravel: (pos: Vec2, label: string) => void;
  onClose: () => void;
}

const WORLD_SPAN = 1800; // -900 .. +900 mapped inside 560x560 SVG

function toSvg(v: number): number {
  return ((v + WORLD_SPAN / 2) / WORLD_SPAN) * 560;
}

const CATEGORY_COLOR: Record<MiniMapMarker['category'], string> = {
  village: '#fbbf24',
  showroom: '#c084fc',
  highway: '#38bdf8',
  farm: '#84cc16',
  farmhouse: '#34d399',
};

export const MiniMapModal: React.FC<MiniMapModalProps> = ({
  playerPos,
  playerHeadingRad,
  zoneName,
  mission,
  markers,
  properties,
  ownedProperties,
  customWaypoint,
  onSetWaypoint,
  onFastTravel,
  onClose,
}) => {
  const [selected, setSelected] = useState<{ label: string; x: number; z: number; sub?: string } | null>(null);

  const px = toSvg(playerPos.x);
  const pz = toSvg(playerPos.z);
  const headingDeg = (-playerHeadingRad * 180) / Math.PI;

  const selectedDistM = useMemo(() => {
    if (!selected) return 0;
    return Math.round(Math.hypot(selected.x - playerPos.x, selected.z - playerPos.z));
  }, [selected, playerPos]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#0d0a08]/78 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#ffe0b2]/25 bg-[#15110d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#ffe0b2]/14 bg-[#1c1611] px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#fbf6ee]">
              Rajasthan – Haryana Border Map (2 KM × 2 KM)
            </h2>
            <p className="text-xs text-[#c9b9a6]">
              Zone: <span className="text-amber-300">{zoneName}</span> · Coords ({Math.round(playerPos.x)}m,{' '}
              {Math.round(playerPos.z)}m)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ffe0b2]/20 bg-[#261d16] text-[#fbf6ee] hover:bg-[#33271e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-4 overflow-y-auto p-4">
          {/* Interactive Map Canvas */}
          <div className="relative overflow-hidden rounded-xl border border-[#ffe0b2]/18 bg-[#231d14]">
            <svg viewBox="0 0 560 560" className="w-full h-auto block select-none">
              {/* Desert / Farmland Backdrop */}
              <rect x="0" y="0" width="560" height="560" fill="#2d261b" />
              {/* Aravalli Outer Hills Shading */}
              <rect x="0" y="0" width="560" height="44" fill="#3a2f22" opacity="0.7" />
              <rect x="0" y="516" width="560" height="44" fill="#3a2f22" opacity="0.7" />

              {/* Zone 2 West & East Agricultural Fields */}
              <rect
                x={toSvg(-640)}
                y={toSvg(-170)}
                width={toSvg(-285) - toSvg(-640)}
                height={toSvg(170) - toSvg(-170)}
                fill="#364622"
                stroke="#4d642f"
                strokeWidth="1"
              />
              <rect
                x={toSvg(285)}
                y={toSvg(-170)}
                width={toSvg(655) - toSvg(285)}
                height={toSvg(170) - toSvg(-170)}
                fill="#444620"
                stroke="#6b6e2d"
                strokeWidth="1"
              />

              {/* Village Residential & Market Districts */}
              <rect
                x={toSvg(-250)}
                y={toSvg(-130)}
                width={toSvg(-14) - toSvg(-250)}
                height={toSvg(130) - toSvg(-130)}
                fill="#453728"
                stroke="#7a6045"
                strokeWidth="1"
              />
              <rect
                x={toSvg(72)}
                y={toSvg(-110)}
                width={toSvg(215) - toSvg(72)}
                height={toSvg(110) - toSvg(-110)}
                fill="#3b3634"
                stroke="#6e645e"
                strokeWidth="1"
              />

              {/* Irrigation Canals */}
              <line x1={toSvg(-456)} y1={toSvg(-220)} x2={toSvg(-456)} y2={toSvg(220)} stroke="#2563eb" strokeWidth="3.5" />
              <line x1={toSvg(465)} y1={toSvg(-220)} x2={toSvg(465)} y2={toSvg(220)} stroke="#2563eb" strokeWidth="3.5" />

              {/* Roads */}
              <line x1={toSvg(-740)} y1={toSvg(-180)} x2={toSvg(740)} y2={toSvg(-180)} stroke="#8b7355" strokeWidth="2.5" />
              <line x1={toSvg(-740)} y1={toSvg(180)} x2={toSvg(740)} y2={toSvg(180)} stroke="#8b7355" strokeWidth="2.5" />
              <line x1={toSvg(-840)} y1={toSvg(0)} x2={toSvg(840)} y2={toSvg(0)} stroke="#6b7280" strokeWidth="4" />
              <line x1={toSvg(0)} y1="8" x2={toSvg(0)} y2="552" stroke="#9ca3af" strokeWidth="5.5" />
              <line
                x1={toSvg(0)}
                y1="8"
                x2={toSvg(0)}
                y2="552"
                stroke="#f59e0b"
                strokeWidth="1"
                strokeDasharray="6 6"
              />

              {/* Zone Labels */}
              <text x={toSvg(-130)} y={toSvg(-105)} fill="#e5d5be" fontSize="9" textAnchor="middle" fontWeight="600">
                MAIN VILLAGE
              </text>
              <text x={toSvg(142)} y={toSvg(-88)} fill="#e9d5ff" fontSize="9" textAnchor="middle" fontWeight="600">
                SHOWROOMS &amp; MARKET
              </text>
              <text x={toSvg(-460)} y={toSvg(-188)} fill="#bef264" fontSize="9" textAnchor="middle" fontWeight="600">
                WEST FARMS
              </text>
              <text x={toSvg(470)} y={toSvg(-188)} fill="#fde047" fontSize="9" textAnchor="middle" fontWeight="600">
                EAST FARMS
              </text>
              <text x={toSvg(0) + 10} y={toSvg(-320)} fill="#bae6fd" fontSize="9" fontWeight="600">
                NH-48 HIGHWAY
              </text>

              {/* Mission Target */}
              {mission && (
                <circle
                  cx={toSvg(mission.stage === 'to_pickup' ? mission.pickupPos.x : mission.dropoffPos.x)}
                  cy={toSvg(mission.stage === 'to_pickup' ? mission.pickupPos.z : mission.dropoffPos.z)}
                  r="8"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.2"
                />
              )}

              {/* Custom Waypoint */}
              {customWaypoint && (
                <circle
                  cx={toSvg(customWaypoint.x)}
                  cy={toSvg(customWaypoint.z)}
                  r="7"
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="2.2"
                />
              )}

              {/* Interactive Landmark Markers */}
              {markers.map((m) => (
                <g
                  key={m.id}
                  onClick={() => setSelected({ label: m.label, x: m.x, z: m.z, sub: m.category })}
                  className="cursor-pointer"
                >
                  <circle
                    cx={toSvg(m.x)}
                    cy={toSvg(m.z)}
                    r="5.5"
                    fill={CATEGORY_COLOR[m.category]}
                    stroke="#120f0c"
                    strokeWidth="1.5"
                  />
                </g>
              ))}

              {/* Purchasable Property Markers */}
              {properties.map((p) => {
                const isOwned = ownedProperties.includes(p.id);
                return (
                  <g
                    key={p.id}
                    onClick={() =>
                      setSelected({
                        label: p.title,
                        x: p.x,
                        z: p.z,
                        sub: isOwned ? 'Owned Property' : `For Sale ₹${p.price.toLocaleString('en-IN')}`,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <rect
                      x={toSvg(p.x) - 4}
                      y={toSvg(p.z) - 4}
                      width="8"
                      height="8"
                      rx="1.5"
                      fill={isOwned ? '#10b981' : '#f97316'}
                      stroke="#120f0c"
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}

              {/* Player Arrow */}
              <g transform={`translate(${px}, ${pz}) rotate(${headingDeg})`}>
                <polygon points="0,-9 6,7 0,3 -6,7" fill="#ffffff" stroke="#f59e0b" strokeWidth="1.8" />
              </g>
            </svg>
          </div>

          {/* Landmark Directory & Quick Travel */}
          <div className="flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#fbf6ee]">Quick Landmarks</div>
              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {markers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelected({ label: m.label, x: m.x, z: m.z, sub: m.category })}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                      selected?.label === m.label
                        ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                        : 'border-[#ffe0b2]/12 bg-[#1d1711] text-[#d7c8b6] hover:bg-[#271f17]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_COLOR[m.category] }}
                      />
                      <span className="truncate">{m.label}</span>
                    </span>
                    <span className="font-mono-num text-[10px] text-[#a59481] shrink-0 ml-1">
                      {Math.round(Math.hypot(m.x - playerPos.x, m.z - playerPos.z))}m
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {selected ? (
              <div className="rounded-xl border border-amber-400/30 bg-[#1e1711] p-3 space-y-2.5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#fbf6ee]">
                    <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">{selected.label}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#c9b9a6] capitalize">
                    {selected.sub} · {selectedDistM}m away
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetWaypoint({ label: selected.label, x: selected.x, z: selected.z })}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#2a2016] py-1.5 text-xs font-semibold text-amber-200 hover:bg-[#382a1d]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>Set GPS Pin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onFastTravel({ x: selected.x, z: selected.z + 4 }, selected.label);
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-1.5 text-xs font-semibold text-[#120f0c] hover:bg-amber-400"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Travel Here</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#ffe0b2]/12 bg-[#1c1610] p-3 text-[11px] text-[#c9b9a6]">
                Click any dot on the map or landmark in the list to set a GPS pin or travel there directly.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
