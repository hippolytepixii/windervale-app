import React, { useState, useEffect, useRef, useMemo } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import * as topojson from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { api } from '../../services/api';
import { Profile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { resolveProfileCountryCoords } from '../../utils/countryGeo';
import { MonogramSeal } from '../common/MonogramSeal';
import { SafetyActionModal } from '../common/SafetyActionModal';
import {
  X,
  UserPlus,
  Check,
  Clock,
  ShieldAlert,
  Plus,
  Minus,
  RotateCcw,
  Crosshair,
} from 'lucide-react';

interface HumanMapProps {
  onOpenProfile: (userId: string) => void;
}

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 500;

// Map normalized country display names to world-atlas TopoJSON properties.name
const TOPO_NAME_ALIASES: Record<string, string> = {
  'united states': 'United States of America',
  'dr congo': 'Dem. Rep. Congo',
  'czech republic': 'Czechia',
  'bosnia and herzegovina': 'Bosnia and Herz.',
  'dominican republic': 'Dominican Rep.',
  'ivory coast': "Côte d'Ivoire",
  'south korea': 'South Korea',
  'north korea': 'North Korea',
  'north macedonia': 'Macedonia',
};

function matchesTopoCountry(topoName: string | undefined, countryName: string): boolean {
  if (!topoName || !countryName) return false;
  const t = topoName.toLowerCase().trim();
  const c = countryName.toLowerCase().trim();
  if (t === c) return true;
  const alias = TOPO_NAME_ALIASES[c];
  if (alias && t === alias.toLowerCase()) return true;
  return false;
}

function formatShortCountryLabel(countryName: string): string {
  const lc = countryName.toLowerCase().trim();
  if (lc === 'united states' || lc === 'united states of america') return 'USA';
  if (lc === 'united kingdom') return 'UK';
  if (lc === 'united arab emirates') return 'UAE';
  if (lc === 'south korea') return 'S. KOREA';
  if (lc === 'new zealand') return 'NZ';
  if (lc === 'south africa') return 'S. AFRICA';
  return countryName.toUpperCase();
}

export const HumanMap: React.FC<HumanMapProps> = ({ onOpenProfile }) => {
  const { user, profile } = useAuth();
  const [creatives, setCreatives] = useState<Profile[]>([]);
  const [selectedCreative, setSelectedCreative] = useState<Profile | null>(null);
  const [hoveredCreativeId, setHoveredCreativeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Connection dispatch & status (100% preserved)
  const [existingConnections, setExistingConnections] = useState<
    Record<string, 'pending' | 'accepted' | 'declined'>
  >({});
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectMessage, setConnectMessage] = useState('');
  const [connectSuccess, setConnectSuccess] = useState(false);
  const [sendingConnect, setSendingConnect] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());
  const [safetyCreative, setSafetyCreative] = useState<Profile | null>(null);

  // Vector SVG pan & zoom state
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragDistance, setDragDistance] = useState(0);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    loadCreatives();
    loadConnections();
  }, []);

  const loadConnections = async () => {
    try {
      const data = await api.getConnections();
      const map: Record<string, 'pending' | 'accepted' | 'declined'> = {};
      (data.connections || []).forEach((c: any) => {
        const partnerId = c.requester_id === user?.id ? c.recipient_id : c.requester_id;
        map[partnerId] = c.status;
      });
      setExistingConnections(map);
    } catch (err) {
      console.error(err);
    }
  };

  const loadCreatives = async () => {
    setLoading(true);
    try {
      const data = await api.getCreatives();
      // Server strictly returns verified craft matches (peer, complementary, inquiry)
      setCreatives(data.creatives || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Precompute crisp Natural Earth coastline path & country features once
  const { projection, coastlinePath, countryFeatures } = useMemo(() => {
    const atlas: any = countriesAtlas;
    const allGeometries: any[] = atlas.objects.countries.geometries || [];
    // Omit Antarctica (ISO numeric '010') to match the clean balanced world silhouette
    const nonAntarcticaGeoms = allGeometries.filter((g) => g.id !== '010');

    const mergedLand: any = topojson.merge(atlas, nonAntarcticaGeoms);
    const countriesFc: any = topojson.feature(atlas, {
      type: 'GeometryCollection',
      geometries: nonAntarcticaGeoms,
    } as any);

    const proj = geoNaturalEarth1().fitExtent(
      [
        [28, 22],
        [VIEW_WIDTH - 28, VIEW_HEIGHT - 22],
      ],
      mergedLand
    );

    const pathGen = geoPath(proj);
    const mergedOutlinePath = pathGen(mergedLand) || '';

    const features = (countriesFc.features || []).map((f: any) => ({
      id: f.id,
      name: f.properties?.name || '',
      d: pathGen(f) || '',
    }));

    return {
      projection: proj,
      coastlinePath: mergedOutlinePath,
      countryFeatures: features,
    };
  }, []);

  // Resolve YOUR country coordinates strictly by country
  const myGeo = useMemo(() => {
    const resolved = resolveProfileCountryCoords(
      profile?.country,
      profile?.location,
      profile?.latitude,
      profile?.longitude
    );
    const projected = projection([resolved.lng, resolved.lat]) || [VIEW_WIDTH / 2, VIEW_HEIGHT / 2];
    return {
      ...resolved,
      x: projected[0],
      y: projected[1],
    };
  }, [profile, projection]);

  // Resolve every matched creative's dot strictly by country with gentle per-country dispersion
  const plottedCreatives = useMemo(() => {
    // Group creatives by resolved country name so dots in the same country never stack invisibly
    const byCountryCount = new Map<string, number>();
    const resolvedList = creatives.map((c) => {
      const geo = resolveProfileCountryCoords(c.country, c.location, c.latitude, c.longitude);
      const key = geo.countryName.toLowerCase();
      const idxInCountry = byCountryCount.get(key) || 0;
      byCountryCount.set(key, idxInCountry + 1);
      return { creative: c, geo, idxInCountry, key };
    });

    const myCountryKey = myGeo.countryName.toLowerCase();

    return resolvedList.map(({ creative, geo, idxInCountry, key }) => {
      const base = projection([geo.lng, geo.lat]) || [VIEW_WIDTH / 2, VIEW_HEIGHT / 2];
      const totalInCountry = byCountryCount.get(key) || 1;
      const sharesWithMe = key === myCountryKey;

      let x = base[0];
      let y = base[1];

      if (sharesWithMe) {
        // Place neatly in a small ring around YOU inside the same country
        const angle = (idxInCountry / Math.max(1, totalInCountry)) * Math.PI * 2 + 0.55;
        const radius = 14 + Math.floor(idxInCountry / 6) * 10;
        x = base[0] + Math.cos(angle) * radius;
        y = base[1] + Math.sin(angle) * radius;
      } else if (totalInCountry > 1) {
        // Disperse slightly around the country visual center so every dot stays on that country
        const angle = (idxInCountry / totalInCountry) * Math.PI * 2 - Math.PI / 4;
        const radius = 8 + Math.floor(idxInCountry / 6) * 8;
        x = base[0] + Math.cos(angle) * radius;
        y = base[1] + Math.sin(angle) * radius;
      }

      return {
        creative,
        countryName: geo.countryName,
        shortCountry: formatShortCountryLabel(geo.countryName),
        x,
        y,
      };
    });
  }, [creatives, myGeo.countryName, projection]);

  // Active highlighted country (hovered or selected creative's country)
  const activeCountryName = useMemo(() => {
    if (hoveredCreativeId) {
      const found = plottedCreatives.find((p) => p.creative.user_id === hoveredCreativeId);
      if (found) return found.countryName;
    }
    if (selectedCreative) {
      const found = plottedCreatives.find((p) => p.creative.user_id === selectedCreative.user_id);
      if (found) return found.countryName;
    }
    return null;
  }, [hoveredCreativeId, selectedCreative, plottedCreatives]);

  // Distinct countries represented in matches
  const matchedCountriesCount = useMemo(() => {
    const s = new Set(plottedCreatives.map((p) => p.countryName.toLowerCase()));
    return s.size;
  }, [plottedCreatives]);

  // Smooth pan / zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-interactive="true"]')) return;
    setIsDragging(true);
    setDragDistance(0);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setDragDistance((d) => d + Math.hypot(e.movementX, e.movementY));
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom((z) => {
      const next = Math.min(4.5, Math.max(0.85, Number((z * factor).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const resetWorldView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const focusOnPoint = (svgX: number, svgY: number, targetZoom = 2.2) => {
    const el = svgContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Map viewBox ratio inside container (preserveAspectRatio="xMidYMid meet")
    const scaleBase = Math.min(rect.width / VIEW_WIDTH, rect.height / VIEW_HEIGHT);
    const dx = (VIEW_WIDTH / 2 - svgX) * scaleBase * targetZoom;
    const dy = (VIEW_HEIGHT / 2 - svgY) * scaleBase * targetZoom;
    setZoom(targetZoom);
    setPan({ x: dx, y: dy });
  };

  const resetToMe = () => {
    focusOnPoint(myGeo.x, myGeo.y, 2.0);
  };

  const selectedIndex = selectedCreative
    ? creatives.findIndex((c) => c.user_id === selectedCreative.user_id)
    : -1;

  const counterLabel =
    creatives.length > 0
      ? `${String(selectedIndex >= 0 ? selectedIndex + 1 : 0).padStart(2, '0')} / ${String(
          creatives.length
        ).padStart(2, '0')}`
      : '00 / 00';

  const hoveredPlot = hoveredCreativeId
    ? plottedCreatives.find((p) => p.creative.user_id === hoveredCreativeId) || null
    : null;

  // Build gentle curved connection arc path between two SVG points
  const buildArcPath = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const lift = Math.min(68, dist * 0.2);
    return `M ${x1} ${y1} Q ${mx} ${my - lift} ${x2} ${y2}`;
  };

  // Render the candidate dossier content (100% preserved process & fields)
  const renderDossierCard = (creative: Profile) => {
    const connStatus =
      existingConnections[creative.user_id] ||
      (sentRequestIds.has(creative.user_id) ? 'pending' : null);

    const displayCountry = resolveProfileCountryCoords(
      creative.country,
      creative.location,
      creative.latitude,
      creative.longitude
    ).countryName;

    const locationLine = creative.location
      ? creative.location.toLowerCase().includes(displayCountry.toLowerCase())
        ? creative.location
        : `${creative.location}, ${displayCountry}`
      : displayCountry;

    return (
      <div className="space-y-4">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2 border-b-[2px] border-black pb-3">
          <div className="flex items-start gap-3">
            {creative.avatar_url && creative.avatar_public !== 0 ? (
              <div className="w-12 h-12 border-[2px] border-black bg-black shrink-0 overflow-hidden">
                <img
                  src={creative.avatar_url}
                  alt={creative.display_name}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <MonogramSeal
                name={creative.display_name}
                disciplines={creative.disciplines}
                size="md"
              />
            )}
            <div>
              <h3 className="font-fun font-bold text-xl text-black leading-tight">
                {creative.display_name}
              </h3>
              <p className="font-mono text-xs text-black/70">
                {locationLine} &middot; {creative.disciplines?.join(', ')}
              </p>
            </div>
          </div>
          <button
            onClick={() => setSelectedCreative(null)}
            aria-label="Close dossier"
            className="p-1 border-[1.5px] border-black hover:bg-black hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Verified Craft & Need Compatibility Banner */}
        <div className="p-3.5 bg-black text-white border-[2px] border-black flex items-center justify-between">
          <div>
            <span className="font-mono text-[9px] uppercase tracking-wider text-white/70 font-bold block">
              CRAFT &amp; NEED COMPATIBILITY
            </span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-mono font-black text-xl text-white">
                {(creative as any).match_percentage || 0}%
              </span>
              <span className="font-mono text-[10px] text-white/80 uppercase font-bold">
                &middot; {creative.match_badge || 'CRAFT ALLY'}
              </span>
            </div>
          </div>
          <span className="font-mono text-[10px] text-black font-bold px-2.5 py-1 bg-white border border-black uppercase">
            {creative.synergy_label || 'Direct Alignment'}
          </span>
        </div>

        {/* DETERMINISTIC MATCHING CRITERIA */}
        <div className="border-[2px] border-black bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-black/20 pb-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-black">
              COMPATIBILITY BREAKDOWN (NON-AI)
            </span>
            <span className="font-mono text-[10px] text-black font-bold">
              {(creative as any).match_percentage || 0}% TOTAL
            </span>
          </div>
          <div className="space-y-2">
            {((creative as any).match_reasons || []).map((reason: any, idx: number) => (
              <div
                key={idx}
                className="border-b border-black/10 pb-1.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] font-bold uppercase text-black">
                    ✓ {reason.category}
                  </span>
                  {reason.score && (
                    <span className="font-mono text-[9px] font-bold text-black bg-black/5 px-1.5 py-0.5 border border-black/20">
                      {reason.score}
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] text-black/85 mt-1 leading-normal">
                  {reason.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Bio */}
        <p className="font-mono text-xs text-black leading-relaxed">
          &ldquo;{creative.bio || 'Independent practitioner operating on Windervale.'}&rdquo;
        </p>

        {/* Offerings & Seeking */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
          {creative.offerings && (
            <div className="p-2 border-[1.5px] border-black bg-[#fbf6f0]">
              <span className="font-bold text-[9px] uppercase text-black block mb-0.5">
                CAN OFFER:
              </span>
              <p className="font-mono text-xs text-black">{creative.offerings}</p>
            </div>
          )}
          {creative.collaboration_interests && (
            <div className="p-2 border-[1.5px] border-black bg-white">
              <span className="font-bold text-[9px] uppercase text-black block mb-0.5">
                SEEKING:
              </span>
              <p className="font-mono text-xs text-black">{creative.collaboration_interests}</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t-[2px] border-black">
          <button
            onClick={() => onOpenProfile(creative.user_id)}
            className="py-2.5 px-3 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-black hover:text-white transition-colors text-center cursor-pointer"
          >
            View Profile &rarr;
          </button>
          {connStatus === 'accepted' ? (
            <button
              disabled
              className="py-2.5 px-3 bg-[#fbf6f0] text-black border-[2px] border-black font-mono text-xs font-bold uppercase text-center cursor-default flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>FRIENDS</span>
            </button>
          ) : connStatus === 'pending' ? (
            <button
              disabled
              className="py-2.5 px-3 bg-black text-white border-[2px] border-black font-mono text-xs font-bold uppercase text-center cursor-default flex items-center justify-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 stroke-[2] text-white" />
              <span>REQUEST PENDING</span>
            </button>
          ) : (
            <button
              onClick={() => setConnectModalOpen(true)}
              className="py-2.5 px-3 bg-black hover:bg-white hover:text-black text-white border-[2px] border-black font-mono text-xs font-bold uppercase text-center flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 stroke-[2]" />
              <span>REQUEST FRIEND</span>
            </button>
          )}
        </div>

        {/* Safety & Moderation Trigger */}
        <div className="flex items-center justify-end pt-1">
          <button
            onClick={() => setSafetyCreative(creative)}
            className="text-[10px] font-mono text-black/50 hover:text-black flex items-center gap-1 cursor-pointer transition-colors"
            title="Report or block this practitioner"
          >
            <ShieldAlert className="w-3 h-3" />
            <span>REPORT OR BLOCK</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="relative w-full h-full flex-1 flex flex-col md:flex-row bg-[#f6f5f1] select-none overflow-hidden">
      {/* LEFT / MAIN MINIMALIST WORLD MAP COLUMN */}
      <div className="relative flex-1 flex flex-col h-full overflow-hidden p-2.5 sm:p-4 lg:p-5">
        {/* Minimal Editorial Gallery Card matching the clean ink-outline reference */}
        <div className="relative flex-1 flex flex-col bg-white border border-black/15 rounded-xl overflow-hidden shadow-[0_2px_18px_rgba(0,0,0,0.04)]">
          {/* Minimal Top Header Strip (INDEPENDENT CREATIVE NETWORK  |  01 / 06) */}
          <div className="px-4 sm:px-6 py-3 bg-[#f7f6f2] border-b border-black/10 flex items-center justify-between gap-3 z-20 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-sans text-[11px] sm:text-xs font-medium tracking-[0.14em] text-[#1a1a1a] uppercase truncate">
                INDEPENDENT CREATIVE NETWORK
              </span>
              {matchedCountriesCount > 0 && (
                <span className="hidden sm:inline-block font-mono text-[10px] text-black/45 tracking-wider uppercase">
                  &middot; {matchedCountriesCount}{' '}
                  {matchedCountriesCount === 1 ? 'COUNTRY' : 'COUNTRIES'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-3 font-mono text-[10px] text-black/55">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-black inline-block" />
                  <span>YOU ({formatShortCountryLabel(myGeo.countryName)})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#722F37] inline-block" />
                  <span>MATCHES</span>
                </span>
              </span>
              <span className="font-mono text-xs text-black/55 tracking-widest font-medium">
                {counterLabel}
              </span>
            </div>
          </div>

          {/* Empty State Overlay when no matches */}
          {creatives.length === 0 && !loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-none">
              <div className="bg-white/95 backdrop-blur-xs border border-black/20 rounded-lg px-6 py-5 max-w-xs text-center space-y-1.5 pointer-events-auto shadow-sm">
                <span className="font-mono text-[9px] text-black/50 font-bold tracking-widest uppercase block">
                  {myGeo.countryName}
                </span>
                <h2 className="font-fun font-bold text-xl text-black lowercase">
                  the map is quiet
                </h2>
                <p className="font-mono text-[11px] text-black/70 leading-relaxed">
                  No other approved practitioners currently match your craft disciplines or active
                  inquiries.
                </p>
              </div>
            </div>
          )}

          {/* Pure White Minimalist Vector World Map Canvas */}
          <div
            ref={svgContainerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleWheel}
            className="flex-1 w-full h-full relative bg-white overflow-hidden cursor-grab active:cursor-grabbing flex items-center justify-center"
          >
            <svg
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full block touch-none"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
                transition: isDragging ? 'none' : 'transform 180ms ease-out',
              }}
            >
              {/* 1. Subtle Country Highlight Layer (only illuminates active hovered/selected country) */}
              {activeCountryName &&
                countryFeatures
                  .filter((f: any) => matchesTopoCountry(f.name, activeCountryName))
                  .map((f: any) => (
                    <path
                      key={`hl-${f.id}`}
                      d={f.d}
                      fill="rgba(114, 47, 55, 0.11)"
                      stroke="rgba(114, 47, 55, 0.4)"
                      strokeWidth={0.75 / zoom}
                      strokeLinejoin="round"
                    />
                  ))}

              {/* 2. Crisp Fine Black-Line Continents & Islands Outline (Zero clutter, matches reference) */}
              <path
                d={coastlinePath}
                fill="none"
                stroke="#1c1c1c"
                strokeWidth={0.9 / zoom}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* 3. Delicate Curved Connection Arcs from YOUR Country to Matched Countries */}
              <g pointerEvents="none">
                {plottedCreatives.map(({ creative, x, y }) => {
                  const isActive =
                    selectedCreative?.user_id === creative.user_id ||
                    hoveredCreativeId === creative.user_id;
                  const arcD = buildArcPath(myGeo.x, myGeo.y, x, y);
                  return (
                    <path
                      key={`arc-${creative.user_id}`}
                      d={arcD}
                      fill="none"
                      stroke={isActive ? '#722F37' : 'rgba(26, 26, 26, 0.16)'}
                      strokeWidth={(isActive ? 1.4 : 0.8) / zoom}
                      strokeDasharray={isActive ? undefined : `${2.5 / zoom} ${3.5 / zoom}`}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>

              {/* 4. YOU Marker on YOUR Country */}
              <g
                data-map-interactive="true"
                onClick={() => resetToMe()}
                className="cursor-pointer"
              >
                {/* Soft pulsing halo */}
                <circle
                  cx={myGeo.x}
                  cy={myGeo.y}
                  r={9 / zoom}
                  fill="none"
                  stroke="#000000"
                  strokeOpacity={0.22}
                  strokeWidth={1 / zoom}
                >
                  <animate
                    attributeName="r"
                    values={`${6 / zoom};${12 / zoom};${6 / zoom}`}
                    dur="2.8s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values="0.35;0.05;0.35"
                    dur="2.8s"
                    repeatCount="indefinite"
                  />
                </circle>
                {/* Crisp solid black dot with clean white halo */}
                <circle
                  cx={myGeo.x}
                  cy={myGeo.y}
                  r={4.5 / zoom}
                  fill="#000000"
                  stroke="#ffffff"
                  strokeWidth={1.6 / zoom}
                />
                {/* Minimal country label */}
                <text
                  x={myGeo.x}
                  y={myGeo.y - 8 / zoom}
                  textAnchor="middle"
                  fill="#000000"
                  stroke="#ffffff"
                  strokeWidth={3 / zoom}
                  paintOrder="stroke"
                  style={{
                    fontFamily: '"Space Mono", monospace',
                    fontSize: `${8 / zoom}px`,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                  }}
                >
                  YOU &middot; {formatShortCountryLabel(myGeo.countryName)}
                </text>
              </g>

              {/* 5. Matched Creative Country Dots */}
              {plottedCreatives.map(({ creative, shortCountry, x, y }) => {
                const isSelected = selectedCreative?.user_id === creative.user_id;
                const isHovered = hoveredCreativeId === creative.user_id;
                const isActive = isSelected || isHovered;
                const pct = (creative as any).match_percentage || 0;

                return (
                  <g
                    key={`node-${creative.user_id}`}
                    data-map-interactive="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (dragDistance > 8) return;
                      setSelectedCreative(creative);
                    }}
                    onMouseEnter={() => setHoveredCreativeId(creative.user_id)}
                    onMouseLeave={() => setHoveredCreativeId(null)}
                    className="cursor-pointer"
                  >
                    {/* Invisible generous hit area for effortless clicking */}
                    <circle cx={x} cy={y} r={14 / zoom} fill="transparent" />

                    {/* Outer pulse ring for selected or hovered dot */}
                    {isActive && (
                      <circle
                        cx={x}
                        cy={y}
                        r={10 / zoom}
                        fill="rgba(114, 47, 55, 0.14)"
                        stroke="#722F37"
                        strokeWidth={1 / zoom}
                      />
                    )}

                    {/* Subtle idle pulse ring */}
                    {!isActive && (
                      <circle
                        cx={x}
                        cy={y}
                        r={7.5 / zoom}
                        fill="none"
                        stroke="#722F37"
                        strokeOpacity={0.28}
                        strokeWidth={0.85 / zoom}
                      />
                    )}

                    {/* Core Dot (Wine-red accent with clean white outline) */}
                    <circle
                      cx={x}
                      cy={y}
                      r={(isActive ? 5.5 : 4.2) / zoom}
                      fill={isSelected ? '#000000' : '#722F37'}
                      stroke="#ffffff"
                      strokeWidth={1.6 / zoom}
                    />

                    {/* Crisp minimal Country & Match % label right on the country */}
                    <text
                      x={x}
                      y={y + 13 / zoom}
                      textAnchor="middle"
                      fill={isActive ? '#722F37' : '#1a1a1a'}
                      stroke="#ffffff"
                      strokeWidth={3 / zoom}
                      paintOrder="stroke"
                      style={{
                        fontFamily: '"Space Mono", monospace',
                        fontSize: `${(isActive ? 8.5 : 7.5) / zoom}px`,
                        fontWeight: 700,
                        letterSpacing: '0.04em',
                      }}
                    >
                      {shortCountry} &middot; {pct}%
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Minimal Hover Floating Tooltip (non-intrusive, editorial) */}
            {hoveredPlot && (
              <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-black text-white px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-2 font-mono text-[10px] tracking-wide whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#e8a2aa] inline-block" />
                <span className="font-bold">{hoveredPlot.creative.display_name}</span>
                <span className="text-white/50">&middot;</span>
                <span className="uppercase">{hoveredPlot.countryName}</span>
                <span className="text-white/50">&middot;</span>
                <span>{(hoveredPlot.creative as any).match_percentage || 0}% MATCH</span>
              </div>
            )}

            {/* Minimal Circular Black Controls at Bottom Center (matching the screenshot's circular button) */}
            <div
              data-map-interactive="true"
              className="absolute bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2"
            >
              <button
                onClick={resetWorldView}
                aria-label="Reset full world view"
                title="Full World View"
                className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#722F37] flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={resetToMe}
                aria-label="Center on your country"
                title={`Center on ${myGeo.countryName}`}
                className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#722F37] flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoom((z) => Math.min(4.5, Number((z + 0.35).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom In"
                className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#722F37] flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(0.85, Number((z - 0.35).toFixed(2)));
                    if (next <= 1) setPan({ x: 0, y: 0 });
                    return next;
                  })
                }
                aria-label="Zoom out"
                title="Zoom Out"
                className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#722F37] flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile-Only Matched Peers Quick Strip (when dossier is closed on mobile) */}
        {!selectedCreative && creatives.length > 0 && (
          <div className="md:hidden absolute left-4 right-4 bottom-4 z-20 flex gap-2 overflow-x-auto pb-1 scrollbar-none pointer-events-auto">
            {plottedCreatives.map(({ creative, shortCountry }, idx) => (
              <button
                key={creative.user_id || idx}
                onClick={() => setSelectedCreative(creative)}
                className="shrink-0 px-3 py-2 bg-[#fbf6f0] hover:bg-white text-black border-[2px] border-black flex items-center gap-2 cursor-pointer transition-colors shadow-none"
              >
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-black text-white border border-black">
                  {(creative as any).match_percentage || 0}%
                </span>
                <span className="font-fun font-bold text-xs">{creative.display_name}</span>
                <span className="font-mono text-[9px] text-[#722F37] font-bold uppercase">
                  &middot; {shortCountry}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Mobile-Only Bottom Drawer (when dossier is open on mobile) */}
        {selectedCreative && (
          <div className="md:hidden absolute bottom-2 left-2 right-2 z-30 bg-[#fbf6f0] border-[2.5px] border-black p-5 max-h-[75vh] overflow-y-auto">
            {renderDossierCard(selectedCreative)}
          </div>
        )}
      </div>

      {/* RIGHT SIDEBAR (Desktop Only): Persistent Dossier & Matched Peers Roster */}
      <div className="hidden md:flex flex-col w-80 lg:w-96 bg-[#fbf6f0] border-l-[2.5px] border-black overflow-y-auto h-full p-4 sm:p-5 shrink-0">
        {selectedCreative ? (
          <div>
            <div className="font-mono text-[10px] font-bold text-black uppercase tracking-widest pb-2 border-b-[2px] border-black mb-4 flex items-center justify-between">
              <span>SELECTED PRACTITIONER</span>
              <button
                onClick={() => setSelectedCreative(null)}
                className="text-xs hover:underline cursor-pointer"
              >
                &larr; View All Matches
              </button>
            </div>
            {renderDossierCard(selectedCreative)}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border-b-[2px] border-black pb-3">
              <span className="font-mono text-[9px] uppercase tracking-widest text-black font-black block">
                PRACTITIONER DIRECTORY
              </span>
              <h2 className="font-fun font-bold text-xl text-black lowercase leading-tight mt-0.5">
                matched craft peers
              </h2>
              <p className="font-mono text-xs text-black/75 mt-1">
                Approved practitioners matching your craft disciplines and studio production needs.
              </p>
            </div>

            {creatives.length === 0 ? (
              <div className="p-6 text-center border-[2px] border-black bg-white space-y-2">
                <p className="font-mono text-xs text-black/70">
                  No other approved practitioners match your craft disciplines or active inquiries
                  at this coordinate.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {plottedCreatives.map(({ creative: c, countryName, x, y }) => (
                  <div
                    key={c.user_id}
                    onClick={() => {
                      setSelectedCreative(c);
                      focusOnPoint(x, y, 1.8);
                    }}
                    onMouseEnter={() => setHoveredCreativeId(c.user_id)}
                    onMouseLeave={() => setHoveredCreativeId(null)}
                    className="p-3 bg-white border-[2px] border-black hover:bg-black/5 cursor-pointer transition-colors space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <MonogramSeal name={c.display_name} disciplines={c.disciplines} size="sm" />
                        <div>
                          <h4 className="font-fun font-bold text-sm text-black leading-tight">
                            {c.display_name}
                          </h4>
                          <span className="font-mono text-[10px] text-black/60">
                            {c.location &&
                            !c.location.toLowerCase().includes(countryName.toLowerCase())
                              ? `${c.location}, ${countryName}`
                              : countryName}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-black text-white border border-black">
                          {(c as any).match_percentage || 0}%
                        </span>
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 bg-black text-white border border-black uppercase tracking-wider">
                          {c.match_badge || 'CRAFT ALLY'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-black/10 text-xs">
                      <span className="font-mono text-[9px] uppercase text-black font-bold">
                        {c.disciplines?.[0] || 'Craft'}
                      </span>
                      <span className="font-mono text-[10px] text-black font-bold uppercase hover:underline">
                        Inspect Dossier &rarr;
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Friend Request Dispatch Modal (100% preserved) */}
      {connectModalOpen && selectedCreative && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#fbf6f0] border-[2.5px] border-black p-6 space-y-4">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <span className="font-mono text-[10px] uppercase text-black font-bold tracking-widest flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
                REQUEST FRIEND
              </span>
              <button
                onClick={() => setConnectModalOpen(false)}
                className="p-1 border border-black hover:bg-black hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h4 className="font-fun font-bold text-lg text-black lowercase leading-tight">
              connect with {selectedCreative.display_name}
            </h4>
            <p className="font-mono text-xs text-black/80 leading-relaxed">
              Send a craft-aligned friend request ({profile?.disciplines?.[0] || 'Creative'} &times;{' '}
              {selectedCreative.disciplines?.[0] || 'Creative'}).
            </p>

            {connectError && (
              <div className="p-2.5 bg-black text-white border border-black font-mono text-[10px]">
                {connectError}
              </div>
            )}

            {connectSuccess ? (
              <div className="py-6 text-center space-y-2">
                <span className="w-8 h-8 bg-black text-white border-[2px] border-black flex items-center justify-center mx-auto text-base font-bold">
                  ✓
                </span>
                <p className="font-fun font-bold text-base text-black">Friend Request Sent</p>
                <p className="font-mono text-xs text-black/75">
                  Your invitation has been transmitted to {selectedCreative.display_name}.
                </p>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selectedCreative || !connectMessage.trim()) return;
                  setSendingConnect(true);
                  setConnectError(null);
                  try {
                    await api.sendConnection(selectedCreative.user_id, connectMessage.trim());
                    setSentRequestIds((prev) => new Set(prev).add(selectedCreative.user_id));
                    setExistingConnections((prev) => ({
                      ...prev,
                      [selectedCreative.user_id]: 'pending',
                    }));
                    setConnectSuccess(true);
                    setTimeout(() => {
                      setConnectSuccess(false);
                      setConnectModalOpen(false);
                      setConnectMessage('');
                    }, 1400);
                  } catch (err: any) {
                    setConnectError(err.message || 'Failed to send friend request');
                  } finally {
                    setSendingConnect(false);
                  }
                }}
                className="space-y-4"
              >
                <textarea
                  required
                  rows={3}
                  value={connectMessage}
                  onChange={(e) => setConnectMessage(e.target.value)}
                  placeholder={`e.g. I admire your work in ${selectedCreative.disciplines?.[0] || 'your craft'} and would love to connect as friends and collaborate.`}
                  className="w-full bg-white border-[2px] border-black p-3 font-mono text-xs text-black focus:outline-none transition-colors resize-none placeholder:text-black/40"
                />

                <div className="flex items-center justify-between pt-2 border-t-[2px] border-black">
                  <button
                    type="button"
                    onClick={() => setConnectModalOpen(false)}
                    className="font-mono text-xs text-black/60 hover:text-black cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sendingConnect || !connectMessage.trim()}
                    className="py-2 px-4 bg-black hover:bg-white hover:text-black border-[2px] border-black text-white font-mono text-xs uppercase font-bold disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    {sendingConnect ? 'Sending...' : 'SEND FRIEND REQUEST \u2192'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Safety & Moderation Action Modal (100% preserved) */}
      {safetyCreative && (
        <SafetyActionModal
          targetUserId={safetyCreative.user_id}
          targetUserName={safetyCreative.display_name}
          isOpen={!!safetyCreative}
          onClose={() => setSafetyCreative(null)}
          onBlocked={() => {
            setSafetyCreative(null);
            setSelectedCreative(null);
            api
              .getCreatives()
              .then((res) => setCreatives(res.creatives || []))
              .catch(console.error);
          }}
        />
      )}
    </div>
  );
};
