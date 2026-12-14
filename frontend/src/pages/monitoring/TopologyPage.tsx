import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Flame,
  Gauge,
  PauseCircle,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge, type UnifiedStatus } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { formatFlow, formatPressure, formatTemp } from '@core/engine/analytics.ts';

type NodeKind = 'well' | 'manifold' | 'equipment' | 'metering';

interface TopologyNodeSummary {
  id: string;
  kind: NodeKind;
  tag: string;
  name: string;
  installation: string;
  stage: string;
  status: UnifiedStatus;
  primaryPressureBar: number;
  secondaryPressureBar?: number;
  tempC: number;
  flowOrLoad: string;
  detailLine: string;
  routeTarget: string;
  routeLabel: string;
}

export function TopologyPage() {
  const {
    wells,
    equipment,
    alarms,
    selectedInstallation,
    totalOilBopd,
    totalGasMmscmd,
    avgManifoldBar,
    units,
  } = useTelemetry();

  const [showPressure, setShowPressure] = useState(true);
  const [showTemp, setShowTemp] = useState(true);
  const [highlightFaults, setHighlightFaults] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('p304');

  const unitById = useMemo(() => {
    const map = new Map(equipment.map((u) => [u.id, u]));
    return map;
  }, [equipment]);

  const nodes = useMemo<TopologyNodeSummary[]>(() => {
    const wellNodes: TopologyNodeSummary[] = wells.map((w) => ({
      id: w.id,
      kind: 'well',
      tag: w.id,
      name: w.name,
      installation: w.installation,
      stage: `Wellhead (${w.liftType})`,
      status: w.status,
      primaryPressureBar: w.whpBar,
      secondaryPressureBar: w.chpBar,
      tempC: w.tempC,
      flowOrLoad: `${formatFlow(w.oilBopd, units.flow)} · Choke ${w.chokePct}%`,
      detailLine: `Gas ${w.gasMmscfd.toFixed(2)} MMSCFD · Water ${w.waterBwpd} BWPD · Down ${w.downHrs.toFixed(1)} hrs`,
      routeTarget: w.id === 'MH-14' ? '/equipment?unit=mh14-esp' : '/wells',
      routeLabel: w.id === 'MH-14' ? 'Inspect MH-14 ESP' : 'Open Wells & Lift Ledger',
    }));

    const hasCritical = equipment.some((e) => e.status === 'CRITICAL');
    const hasWarn = equipment.some((e) => e.status === 'WARNING') || wells.some((w) => w.status === 'Warning');

    const manifoldNode: TopologyNodeSummary = {
      id: 'manifold',
      kind: 'manifold',
      tag: 'HDR-CLST-01',
      name: 'Cluster Production Gathering Manifold',
      installation: selectedInstallation === 'All Assets' ? 'BH-N4 + GGS Mehsana-02' : selectedInstallation,
      stage: 'Gathering Header',
      status: hasWarn ? 'WARNING' : 'RUNNING',
      primaryPressureBar: avgManifoldBar,
      tempC: 67.4,
      flowOrLoad: `${wells.filter((w) => w.status !== 'Shut-In').length}/${wells.length} Wells Online`,
      detailLine: `Aggregated trunkline pressure ${formatPressure(avgManifoldBar, units.pressure)} across active producing headers.`,
      routeTarget: '/dashboard',
      routeLabel: 'View Cluster Dashboard',
    };

    const equipmentNodes: TopologyNodeSummary[] = equipment.map((u) => ({
      id: u.id,
      kind: 'equipment',
      tag: u.tag,
      name: u.name,
      installation: u.installation,
      stage: u.type,
      status: u.status,
      primaryPressureBar: u.dischargePBar,
      secondaryPressureBar: u.suctionPBar,
      tempC: u.tempC,
      flowOrLoad: `${u.loadPct}% Load · ${u.rpm > 0 ? `${u.rpm} RPM` : u.valveState}`,
      detailLine: u.note,
      routeTarget: `/equipment?unit=${u.id}`,
      routeLabel: 'Inspect Unit Diagnostics',
    }));

    const meteringNode: TopologyNodeSummary = {
      id: 'metering',
      kind: 'metering',
      tag: 'LACT-EXP-01',
      name: 'Custody Transfer Metering Skid',
      installation: 'Trunk Export Terminal',
      stage: 'Custody Allocation',
      status: hasCritical ? 'WARNING' : 'RUNNING',
      primaryPressureBar: Number((avgManifoldBar * 0.68).toFixed(1)),
      tempC: 62.5,
      flowOrLoad: `${formatFlow(totalOilBopd, units.flow)} · ${totalGasMmscmd.toFixed(2)} MMSCMD`,
      detailLine: hasCritical
        ? 'Export flow clamped partially due to GGS2-PUMP-P304 ESD-304 interlock trip.'
        : 'All custody fiscal meters balanced within +/-0.25% volumetric tolerance.',
      routeTarget: '/analytics',
      routeLabel: 'Open Production Analytics',
    };

    return [...wellNodes, manifoldNode, ...equipmentNodes, meteringNode];
  }, [wells, equipment, selectedInstallation, avgManifoldBar, totalOilBopd, totalGasMmscmd, units]);

  const activeNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  const activeAlarmsForNode = useMemo(() => {
    if (!activeNode) return [];
    return alarms.filter(
      (a) =>
        a.tag.toLowerCase().includes(activeNode.id.toLowerCase()) ||
        a.tag.toLowerCase() === activeNode.tag.toLowerCase() ||
        a.asset.toLowerCase().includes(activeNode.tag.toLowerCase())
    );
  }, [alarms, activeNode]);

  const isFaultStatus = (status: UnifiedStatus) =>
    status === 'CRITICAL' || status === 'WARNING' || status === 'Warning' || status === 'Shut-In';

  const statusStroke = (status: UnifiedStatus) => {
    if (!highlightFaults) return 'var(--ongc-border-strong)';
    if (status === 'CRITICAL') return 'var(--ongc-status-crit)';
    if (status === 'WARNING' || status === 'Warning') return 'var(--ongc-status-warn)';
    if (status === 'Shut-In' || status === 'STANDBY') return 'var(--ongc-dim)';
    return 'var(--ongc-status-ok)';
  };

  const k201 = unitById.get('k201');
  const p304 = unitById.get('p304');
  const v102 = unitById.get('v102');
  const h101 = unitById.get('h101');
  const wi08 = unitById.get('wi08');

  const wellSlots = wells.slice(0, 6);

  return (
    <ConsoleLayout
      eyebrow="FACILITY PROCESS TOPOLOGY"
      title="End-to-End Gathering, Processing & Export Flow"
      subtitle="Interactive asset schematic from individual ONGC wellheads through separation, heating, compression, export pumping, and custody metering."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={showPressure}
            onClick={() => setShowPressure((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer"
            style={{
              backgroundColor: showPressure ? 'var(--ongc-coral-soft)' : 'transparent',
              borderColor: showPressure ? 'var(--ongc-coral)' : 'var(--ongc-border-strong)',
              color: showPressure ? 'var(--ongc-coral)' : 'var(--ongc-ink)',
            }}
          >
            <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
            Pressure Layer
          </button>
          <button
            type="button"
            aria-pressed={showTemp}
            onClick={() => setShowTemp((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer"
            style={{
              backgroundColor: showTemp ? 'var(--ongc-coral-soft)' : 'transparent',
              borderColor: showTemp ? 'var(--ongc-coral)' : 'var(--ongc-border-strong)',
              color: showTemp ? 'var(--ongc-coral)' : 'var(--ongc-ink)',
            }}
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Temperature Layer
          </button>
          <button
            type="button"
            aria-pressed={highlightFaults}
            onClick={() => setHighlightFaults((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer"
            style={{
              backgroundColor: highlightFaults ? 'var(--ongc-coral-soft)' : 'transparent',
              borderColor: highlightFaults ? 'var(--ongc-coral)' : 'var(--ongc-border-strong)',
              color: highlightFaults ? 'var(--ongc-coral)' : 'var(--ongc-ink)',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Fault Paths
          </button>
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--ongc-border)] bg-[var(--ongc-card)] px-2 py-1">
            <button
              type="button"
              aria-label="Zoom out schematic"
              onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 rounded-full hover:bg-[var(--ongc-card-elevated)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="font-mono text-xs px-1.5 tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              aria-label="Zoom in schematic"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 rounded-full hover:bg-[var(--ongc-card-elevated)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setZoom(1)}
              className="p-1.5 rounded-full hover:bg-[var(--ongc-card-elevated)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      }
    >
      {/* Quick Keyboard Accessible Node Selector Bar */}
      <RevealBlock dir="up" delayMs={0}>
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Topology asset quick selection"
        >
        <span className="text-xs font-mono text-[var(--ongc-muted)] mr-1">
          Node:
        </span>
        {nodes.map((node) => {
          const active = node.id === selectedNodeId;
          const fault = isFaultStatus(node.status);
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setSelectedNodeId(node.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono border transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--ongc-cream)' : 'transparent',
                color: active ? 'var(--ongc-cream-ink)' : 'var(--ongc-ink)',
                borderColor: active
                  ? 'var(--ongc-cream)'
                  : fault && highlightFaults
                    ? statusStroke(node.status)
                    : 'var(--ongc-border)',
              }}
            >
              {node.status === 'CRITICAL' ? (
                <AlertTriangle className="w-3 h-3 text-[var(--ongc-status-crit)]" aria-hidden="true" />
              ) : node.status === 'WARNING' || node.status === 'Warning' ? (
                <AlertTriangle className="w-3 h-3 text-[var(--ongc-status-warn)]" aria-hidden="true" />
              ) : node.status === 'STANDBY' || node.status === 'Shut-In' ? (
                <PauseCircle className="w-3 h-3 text-[var(--ongc-muted)]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3 h-3 text-[var(--ongc-status-ok)]" aria-hidden="true" />
              )}
              <span>{node.id.toUpperCase()}</span>
            </button>
          );
        })}
        </div>
      </RevealBlock>

      {/* Main Schematic + Node Telemetry Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <RevealBlock dir="left" delayMs={60} className="xl:col-span-8">
          <div
            role="region"
            tabIndex={0}
            aria-label="ONGC gathering and process topology diagram"
            className="ongc-panel p-5 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ongc-coral)]"
          >
          <div style={{ width: `${Math.round(zoom * 100)}%`, minWidth: '860px' }}>
            <svg
              viewBox="0 0 1120 560"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Process flow from wellheads to manifold, separator, heater, compressor, pump, and metering skid"
            >
              {/* Stage Headers */}
              <text x="30" y="26" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                1. WELLHEADS
              </text>
              <text x="275" y="26" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                2. MANIFOLD
              </text>
              <text x="470" y="26" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                3. SEPARATION & HEAT
              </text>
              <text x="705" y="26" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                4. COMPRESSION & EXPORT
              </text>
              <text x="945" y="26" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                5. METERING
              </text>

              {/* Pipelines: Wells -> Manifold */}
              {wellSlots.map((w, idx) => {
                const yWell = 64 + idx * 80;
                const stroke = statusStroke(w.status);
                const dashed = w.status === 'Shut-In' ? '5 4' : undefined;
                return (
                  <path
                    key={`pipe-${w.id}`}
                    d={`M 210 ${yWell + 26} C 245 ${yWell + 26}, 245 270, 275 270`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={selectedNodeId === w.id ? 3 : 2}
                    strokeDasharray={dashed}
                    opacity={w.status === 'Shut-In' ? 0.55 : 0.88}
                  />
                );
              })}

              {/* Manifold -> Separator V-102 & Heater H-101 */}
              <path
                d="M 415 245 L 470 165"
                fill="none"
                stroke={statusStroke(v102?.status ?? 'RUNNING')}
                strokeWidth="2.5"
              />
              <path
                d="M 415 295 L 470 365"
                fill="none"
                stroke={statusStroke(h101?.status ?? 'RUNNING')}
                strokeWidth="2.5"
              />

              {/* Separator V-102 -> K-201 & WI-08 */}
              <path
                d="M 650 145 L 705 110"
                fill="none"
                stroke={statusStroke(k201?.status ?? 'WARNING')}
                strokeWidth="2.5"
              />
              <path
                d="M 650 185 L 705 425"
                fill="none"
                stroke={statusStroke(wi08?.status ?? 'STANDBY')}
                strokeDasharray="6 4"
                strokeWidth="2"
              />

              {/* Separator & Heater -> Export Pump P-304 */}
              <path
                d="M 650 165 L 705 265"
                fill="none"
                stroke={statusStroke(p304?.status ?? 'CRITICAL')}
                strokeWidth="2.5"
              />
              <path
                d="M 650 365 L 705 275"
                fill="none"
                stroke={statusStroke(p304?.status ?? 'CRITICAL')}
                strokeWidth="2.5"
              />

              {/* K-201 & P-304 -> Custody Metering LACT-01 */}
              <path
                d="M 885 110 C 920 110, 920 235, 945 235"
                fill="none"
                stroke={statusStroke(k201?.status ?? 'WARNING')}
                strokeWidth="2.5"
              />
              <path
                d="M 885 265 L 945 265"
                fill="none"
                stroke={statusStroke(p304?.status ?? 'CRITICAL')}
                strokeWidth="3"
                strokeDasharray={p304?.status === 'CRITICAL' ? '6 4' : undefined}
              />

              {/* Stage 1 Nodes: Wellheads */}
              {wellSlots.map((w, idx) => {
                const y = 46 + idx * 80;
                const active = selectedNodeId === w.id;
                const stroke = active ? 'var(--ongc-cream)' : statusStroke(w.status);
                return (
                  <g
                    key={w.id}
                    onClick={() => setSelectedNodeId(w.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x="24"
                      y={y}
                      width="186"
                      height="64"
                      rx="12"
                      fill={active ? 'var(--ongc-card-elevated)' : 'var(--ongc-bg-soft)'}
                      stroke={stroke}
                      strokeWidth={active ? 2.5 : 1.5}
                    />
                    <text
                      x="36"
                      y={y + 21}
                      fill="var(--ongc-ink)"
                      fontSize="13"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {w.id} ({w.status === 'Flowing' ? 'OK' : w.status.toUpperCase()})
                    </text>
                    <text x="36" y={y + 39} fill="var(--ongc-muted)" fontSize="12">
                      {showPressure ? `${formatPressure(w.whpBar, units.pressure)}` : w.liftType}
                      {showTemp ? ` · ${formatTemp(w.tempC, units.temp)}` : ''}
                    </text>
                    <text x="36" y={y + 55} fill="var(--ongc-dim)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                      {formatFlow(w.oilBopd, units.flow)}
                    </text>
                  </g>
                );
              })}

              {/* Stage 2 Node: Gathering Manifold */}
              <g onClick={() => setSelectedNodeId('manifold')} style={{ cursor: 'pointer' }}>
                <rect
                  x="275"
                  y="214"
                  width="140"
                  height="112"
                  rx="16"
                  fill={selectedNodeId === 'manifold' ? 'var(--ongc-card-elevated)' : 'var(--ongc-bg-soft)'}
                  stroke={selectedNodeId === 'manifold' ? 'var(--ongc-cream)' : 'var(--ongc-coral)'}
                  strokeWidth={selectedNodeId === 'manifold' ? 2.5 : 1.8}
                />
                <text
                  x="289"
                  y="240"
                  fill="var(--ongc-coral)"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  HDR-CLST-01
                </text>
                <text x="289" y="260" fill="var(--ongc-ink)" fontSize="13" fontWeight="600">
                  Gathering
                </text>
                <text x="289" y="276" fill="var(--ongc-ink)" fontSize="13" fontWeight="600">
                  Manifold
                </text>
                {showPressure && (
                  <text x="289" y="300" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                    {formatPressure(avgManifoldBar, units.pressure)}
                  </text>
                )}
              </g>

              {/* Stage 3 Nodes: V-102 & H-101 */}
              {[
                { unit: v102, x: 470, y: 112, label: '3-Phase Separator' },
                { unit: h101, x: 470, y: 312, label: 'Heater Treater' },
              ].map(({ unit, x, y, label }) => {
                if (!unit) return null;
                const active = selectedNodeId === unit.id;
                return (
                  <g key={unit.id} onClick={() => setSelectedNodeId(unit.id)} style={{ cursor: 'pointer' }}>
                    <rect
                      x={x}
                      y={y}
                      width="180"
                      height="96"
                      rx="14"
                      fill={active ? 'var(--ongc-card-elevated)' : 'var(--ongc-bg-soft)'}
                      stroke={active ? 'var(--ongc-cream)' : statusStroke(unit.status)}
                      strokeWidth={active ? 2.5 : 1.8}
                    />
                    <text
                      x={x + 14}
                      y={y + 24}
                      fill="var(--ongc-ink)"
                      fontSize="13"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {unit.id.toUpperCase()} · {unit.status}
                    </text>
                    <text x={x + 14} y={y + 44} fill="var(--ongc-muted)" fontSize="12">
                      {label}
                    </text>
                    {showPressure && (
                      <text x={x + 14} y={y + 64} fill="var(--ongc-ink)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        P: {formatPressure(unit.dischargePBar, units.pressure)}
                      </text>
                    )}
                    {showTemp && (
                      <text x={x + 14} y={y + 82} fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        T: {formatTemp(unit.tempC, units.temp)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Stage 4 Nodes: K-201, P-304, WI-08 */}
              {[
                { unit: k201, x: 705, y: 58, label: 'Gas Compressor' },
                { unit: p304, x: 705, y: 214, label: 'Export Pump' },
                { unit: wi08, x: 705, y: 374, label: 'Water Injection' },
              ].map(({ unit, x, y, label }) => {
                if (!unit) return null;
                const active = selectedNodeId === unit.id;
                return (
                  <g key={unit.id} onClick={() => setSelectedNodeId(unit.id)} style={{ cursor: 'pointer' }}>
                    <rect
                      x={x}
                      y={y}
                      width="180"
                      height="100"
                      rx="14"
                      fill={active ? 'var(--ongc-card-elevated)' : 'var(--ongc-bg-soft)'}
                      stroke={active ? 'var(--ongc-cream)' : statusStroke(unit.status)}
                      strokeWidth={active ? 2.5 : 2}
                    />
                    <text
                      x={x + 14}
                      y={y + 24}
                      fill={
                        unit.status === 'CRITICAL'
                          ? 'var(--ongc-status-crit)'
                          : unit.status === 'WARNING'
                            ? 'var(--ongc-status-warn)'
                            : 'var(--ongc-ink)'
                      }
                      fontSize="13"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {unit.id.toUpperCase()} · {unit.status}
                    </text>
                    <text x={x + 14} y={y + 44} fill="var(--ongc-muted)" fontSize="12">
                      {label}
                    </text>
                    {showPressure && (
                      <text x={x + 14} y={y + 64} fill="var(--ongc-ink)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        Out: {formatPressure(unit.dischargePBar, units.pressure)}
                      </text>
                    )}
                    {showTemp && (
                      <text x={x + 14} y={y + 82} fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                        Temp: {formatTemp(unit.tempC, units.temp)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Stage 5 Node: Custody Metering Skid */}
              <g onClick={() => setSelectedNodeId('metering')} style={{ cursor: 'pointer' }}>
                <rect
                  x="945"
                  y="194"
                  width="154"
                  height="122"
                  rx="16"
                  fill={selectedNodeId === 'metering' ? 'var(--ongc-card-elevated)' : 'var(--ongc-bg-soft)'}
                  stroke={selectedNodeId === 'metering' ? 'var(--ongc-cream)' : 'var(--ongc-coral)'}
                  strokeWidth={selectedNodeId === 'metering' ? 2.5 : 1.8}
                />
                <text
                  x="958"
                  y="220"
                  fill="var(--ongc-coral)"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  LACT-EXP-01
                </text>
                <text x="958" y="242" fill="var(--ongc-ink)" fontSize="13" fontWeight="600">
                  Custody Skid
                </text>
                <text x="958" y="266" fill="var(--ongc-ink)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                  {formatFlow(totalOilBopd, units.flow)}
                </text>
                <text x="958" y="286" fill="var(--ongc-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                  {totalGasMmscmd.toFixed(2)} MMSCMD
                </text>
              </g>
            </svg>
          </div>
          <p className="text-xs text-[var(--ongc-muted)] mt-3">
            Click any node in the flow schematic or selector pills above to inspect live parameters and open its diagnostic console.
          </p>
          </div>
        </RevealBlock>

        {/* Node Quick-Telemetry Drawer (Minimal divided layout, zero nested card clutter) */}
        <RevealBlock dir="right" delayMs={120} className="xl:col-span-4">
          <aside
            aria-label="Selected topology node details"
            className="ongc-panel p-6 space-y-5"
          >
          {activeNode && (
            <>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--ongc-border)]">
                <div>
                  <span className="font-mono text-xs text-[var(--ongc-coral)] tracking-wider">
                    {activeNode.tag}
                  </span>
                  <h2 className="text-xl font-semibold mt-1">{activeNode.name}</h2>
                  <p className="text-xs text-[var(--ongc-muted)] mt-0.5">
                    {activeNode.installation} · {activeNode.stage}
                  </p>
                </div>
                <StatusBadge status={activeNode.status} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[var(--ongc-muted)]">Primary Pressure</div>
                  <div className="font-mono text-lg font-semibold mt-1 tabular-nums">
                    {formatPressure(activeNode.primaryPressureBar, units.pressure)}
                  </div>
                  {activeNode.secondaryPressureBar !== undefined && (
                    <div className="text-xs text-[var(--ongc-dim)] mt-0.5 font-mono">
                      Inlet/CHP: {formatPressure(activeNode.secondaryPressureBar, units.pressure)}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs text-[var(--ongc-muted)]">Operating Temp</div>
                  <div className="font-mono text-lg font-semibold mt-1 tabular-nums">
                    {formatTemp(activeNode.tempC, units.temp)}
                  </div>
                  <div className="text-xs text-[var(--ongc-dim)] mt-0.5 font-mono">
                    {activeNode.kind === 'equipment' ? 'Sensor verified' : 'Stream estimate'}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--ongc-border)] space-y-1.5">
                <div className="text-xs font-mono text-[var(--ongc-dim)]">
                  Flow &amp; Operational State
                </div>
                <div className="text-sm font-medium font-mono">{activeNode.flowOrLoad}</div>
                <p className="text-xs text-[var(--ongc-muted)] leading-relaxed">{activeNode.detailLine}</p>
              </div>

              <div className="pt-4 border-t border-[var(--ongc-border)] space-y-2">
                <div className="text-xs font-mono text-[var(--ongc-dim)]">
                  Linked Alarms ({activeAlarmsForNode.length})
                </div>
                {activeAlarmsForNode.length === 0 ? (
                  <p className="text-xs text-[var(--ongc-muted)]">
                    No active alarms tagged to {activeNode.tag}.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--ongc-border)]">
                    {activeAlarmsForNode.slice(0, 3).map((al) => (
                      <div key={al.id} className="py-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold">{al.parameter}</span>
                          <StatusBadge status={al.severity} />
                        </div>
                        <div className="text-[var(--ongc-muted)] font-mono">
                          Reading: {al.readingDisplay} (Limit {al.limitDisplay})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to={activeNode.routeTarget}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold transition-colors"
                  style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                >
                  {activeNode.routeLabel}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/alarms"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-bg-soft)]"
                >
                  Open Alarm Console
                </Link>
              </div>
            </>
          )}
          </aside>
        </RevealBlock>
      </div>
    </ConsoleLayout>
  );
}
