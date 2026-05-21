// Canvas roundRect polyfill for older browsers
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    this.beginPath;
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.arcTo(x + w, y, x + w, y + r, r);
    this.lineTo(x + w, y + h - r);
    this.arcTo(x + w, y + h, x + w - r, y + h, r);
    this.lineTo(x + r, y + h);
    this.arcTo(x, y + h, x, y + h - r, r);
    this.lineTo(x, y + r);
    this.arcTo(x, y, x + r, y, r);
    this.closePath;
    return this;
  };
}
('use strict');

// ═══ MPG-CONFIRMED SIZING CONSTANTS ══════════════════════════

// ── XPU library (source: dc_sizing_calculator_V2.html) ────────────────────
const XPUS = [
  {
    id: 'VR200',
    label: 'NVIDIA VR200 NVL72',
    it: 72,
    itKanso: null,
    variant: 'vr',
    kw: '190/230',
    rw: '23.6"',
    conf: true,
    kanso: false,
  },
  {
    id: 'GB300',
    label: 'NVIDIA GB300 NVL72',
    it: 45,
    itKanso: null,
    variant: 'vr',
    kw: '135/155',
    rw: '23.6"',
    conf: false,
    kanso: false,
  },
  {
    id: 'TPU_V7',
    label: 'Google TPU V7 (Ironwood)',
    it: 80,
    itKanso: 60,
    variant: 'tpu',
    kw: '83',
    rw: '54"',
    conf: true,
    kanso: true,
  },
  {
    id: 'TPU_V8',
    label: 'Google TPU V8',
    it: 77,
    itKanso: 62,
    variant: 'tpu',
    kw: '45-50',
    rw: '28"',
    conf: false,
    kanso: true,
  },
  {
    id: 'MTIA',
    label: 'Meta MTIA (400/450/500)',
    it: 35,
    itKanso: null,
    variant: 'tpu',
    kw: '86-122',
    rw: '~24"',
    conf: false,
    kanso: false,
  },
];

// ── Building geometry (pitch-aware, per dc_sizing_calculator_V2) ────────────
// Baseline parameters — editable via DC Parameters dialog (stored in S.bldgOvr)
const BLDG_DEF = {
  mt: {
    pitch: 25,
    depth: 162,
    hallW: 74,
    coreVR: 225,
    coreTPU: 275,
    longSbk: 150,
    shortSbk: 57,
    ringRoad: 30,
    mechYard: 50,
  },
  ks: {
    pitch: 25,
    depth: 329.75,
    serviceBlock: 135,
    dh1: 379,
    dhn: 329,
    ringRoad: 34,
    mydDepth: 178,
    internalRoad: 30,
    eydN: 47.5,
    eydS: 100,
    parkingW: 75,
    eShortSbk: 26,
  },
};
// ════════════════════════════════════════════════════════════════════
// Acreage cache — pixel-counting ops are expensive, only recompute on change
// ════════════════════════════════════════════════════════════════════
let _acCache = { buildable: null, cutFill: null, stamp: '' };
function _acStamp() {
  const envPts = S.envelope ? S.envelope.length : 0;
  const layerHash = (S.layers || []).reduce(
    (s, l) => s + (l.visible ? (l.polys || []).length : 0),
    0,
  );
  return (S.scale || 0) + '_' + envPts + '_' + layerHash;
}
function cachedBuildableAc() {
  const st = _acStamp();
  if (st !== _acCache.stamp) {
    _acCache.buildable = null;
    _acCache.cutFill = null;
    _acCache.stamp = st;
  }
  if (_acCache.buildable === null && typeof _calcBuildableAcreage === 'function')
    _acCache.buildable = _calcBuildableAcreage();
  return _acCache.buildable;
}
function cachedCutFillAc() {
  const st = _acStamp();
  if (st !== _acCache.stamp) {
    _acCache.buildable = null;
    _acCache.cutFill = null;
    _acCache.stamp = st;
  }
  if (_acCache.cutFill === null && typeof _calcCutFillAcreage === 'function')
    _acCache.cutFill = _calcCutFillAcreage();
  return _acCache.cutFill;
}
function invalidateAcreageCache() {
  _acCache.stamp = '';
}

// Equipment defaults (cooling + generators)
const EQ_DEF = {
  mt: {
    hacRows: { v: 32, u: 'rows/hall', lbl: 'HAC rows / hall' },
    cduPerRow: { v: 4, u: 'CDU/row', lbl: 'CDU count / row', hint: 'N+1 redundancy' },
    chillerNom: { v: 2.11, u: 'MW', lbl: 'Chiller nominal' },
    chillerDer: { v: 1.9, u: 'MW', lbl: 'Chiller derated', hint: 'ASHRAE 0.4% DB' },
    genCount: { v: 2, u: 'units', lbl: 'Generator count', hint: 'per BOD' },
    genKW: { v: 1000, u: 'kW', lbl: 'Gen capacity / unit', hint: '480V' },
    genRuntime: { v: 24, u: 'hr', lbl: 'Runtime at full load', hint: 'per BOD' },
    genTank: { v: 2000, u: 'gal', lbl: 'Tank / generator', hint: 'sub-base belly tank' },
  },
  ks: {
    hacRowsDH1: { v: 14, u: 'rows/hall', lbl: 'HAC rows — DH1' },
    hacRowsDHn: { v: 12, u: 'rows/hall', lbl: 'HAC rows — DH2+' },
    cduPerRow: { v: 3, u: 'CDU/row', lbl: 'CDU count / row' },
    chillerNom: { v: 2.0, u: 'MW', lbl: 'Chiller nominal' },
    chillerDer: { v: 1.86, u: 'MW', lbl: 'Chiller derated', hint: '~ASHRAE 0.4% DB' },
    genCount: { v: 2, u: 'units', lbl: 'Generator count', hint: 'Kanso BOD' },
    genKW: { v: 1000, u: 'kW', lbl: 'Generator capacity / unit', hint: '480V' },
    genRuntime: { v: 24, u: 'hr', lbl: 'Runtime at full load' },
    genTank: { v: null, u: 'gal', lbl: 'Tank / generator', hint: 'confirm Kanso BOD' },
  },
};
function bldgGet(tmpl, key) {
  const t = tmpl === 'Kanso' ? 'ks' : 'mt';
  return S.bldgOvr?.[t]?.[key] ?? BLDG_DEF[t][key];
}
function eqGet(tmpl, key) {
  const t = tmpl === 'Kanso' ? 'ks' : 'mt';
  const d = EQ_DEF[t]?.[key];
  return S.eqOvr?.[t]?.[key] ?? d?.v ?? null;
}

// Legacy aliases for backward compat with rendering code
const MT_GEOM = {
  get tpu() {
    const p = bldgGet('Model T', 'pitch') || 25;
    return { hallZone: 17 * p + 2, coreBlock: 11 * p };
  },
  get vr() {
    const p = bldgGet('Model T', 'pitch') || 25;
    return { hallZone: 18 * p + 2, coreBlock: 9 * p };
  },
};
const KANSO = {
  get svc() {
    return bldgGet('Kanso', 'serviceBlock') || 135;
  },
  get dh1() {
    return bldgGet('Kanso', 'dh1') || 379;
  },
  get dh2() {
    return bldgGet('Kanso', 'dhn') || 329;
  },
};

// ── COST ASSUMPTIONS ──────────────────────────────────────────────────────
// Unit costs per grossMW (USD). Replace with historical actuals when available.
// Sources: placeholder — awaiting client historical construction/diligence data.
// All figures in $000s per MW gross capacity unless noted.
const COST_ASSUMPTIONS = {
  _note: 'DRAFT — PLACEHOLDER UNIT COSTS. Awaiting client historical data.',
  _asOf: '2025 USD',
  // ── HARD COSTS (per MW gross) ─────────────────────────────────
  hard: {
    civil: {
      label: 'Civil & Site Work',
      sub: 'Grading, drainage, paving, utilities, retention pond, access roads',
      perMW: 2500, // $2.5M/MW — varies heavily by site conditions
      unit: '$/MW',
    },
    structural: {
      label: 'Building Shell & Structure',
      sub: 'Foundation, tilt-up walls, roof, loading docks — per Model T / Kanso typology',
      perMW: 1800,
      unit: '$/MW',
    },
    electrical_hv: {
      label: 'High Voltage Electrical',
      sub: 'Utility POI, substation (138–345 kV), switchgear, transformers, protection relaying',
      perMW: 1200,
      unit: '$/MW',
    },
    electrical_mv: {
      label: 'MV Distribution & UPS',
      sub: 'MV switchgear, unit substations, UPS modules, static bypass, PDU bus',
      perMW: 2200,
      unit: '$/MW',
    },
    mechanical: {
      label: 'Mechanical & Cooling',
      sub: 'Chillers, cooling towers, CRAHs, piping, chemical treatment, HVAC',
      perMW: 1500,
      unit: '$/MW',
    },
    generators: {
      label: 'Emergency Generation & Fuel',
      sub: 'Diesel gensets, day tanks, bulk AST, paralleling switchgear, load bank testing',
      perMW: 700,
      unit: '$/MW',
    },
    fire_security: {
      label: 'Fire Suppression & Security',
      sub: 'Pre-action sprinkler, VESDA, clean agent (IT rooms), access control, CCTV, bollards',
      perMW: 250,
      unit: '$/MW',
    },
    telecom_os: {
      label: 'Low Voltage & Outside Plant',
      sub: 'Fiber backbone, OSP conduit, dark fiber, in-building cabling infrastructure',
      perMW: 150,
      unit: '$/MW',
    },
    landscaping_misc: {
      label: 'Landscaping & Site Misc.',
      sub: 'Erosion control, seeding, signage, site furniture, flagging, final clean',
      perMW: 80,
      unit: '$/MW',
    },
  },
  // ── SOFT COSTS (per MW gross) ─────────────────────────────────
  soft: {
    ae_design: {
      label: 'Architecture & Engineering',
      sub: 'Schematic design through construction documents + construction administration; MEP, civil, structural',
      perMW: 600,
      unit: '$/MW',
    },
    owners_rep: {
      label: "Owner's Rep / Program Mgmt",
      sub: 'Program management, scheduling, cost control, RFI/submittal management',
      perMW: 250,
      unit: '$/MW',
    },
    permitting: {
      label: 'Permitting & Regulatory',
      sub: 'Building permits, grading, electrical, stormwater NPDES, wetland 404, air permit, fees',
      perMW: 120,
      unit: '$/MW',
    },
    commissioning: {
      label: 'Testing & Commissioning',
      sub: 'Cx agent, NETA testing, integrated systems test, generator load bank, acceptance testing',
      perMW: 180,
      unit: '$/MW',
    },
    legal_title: {
      label: 'Legal, Title & Closing',
      sub: 'Transaction counsel, title insurance, deed recordation, easement drafting, HOA/CC&R review',
      pct_of_land: 0.03, // 3% of land cost
      perMW: 0, // calculated separately
      unit: '% of land',
    },
    insurance: {
      label: "Builder's Risk & OCIP Insurance",
      sub: 'Wrap-up OCIP during construction; FM Global coordination if required',
      pct_of_hard: 0.012, // 1.2% of total hard cost
      perMW: 0,
      unit: '% of hard',
    },
    geotech_survey: {
      label: 'Geotech, Survey & Environmental',
      sub: 'Borings, lab testing, ALTA survey, Phase I ESA (included under diligence), wetland delineation, cultural resource',
      perMW: 60,
      unit: '$/MW',
    },
    ff_e: {
      label: 'FF&E / Data Hall Buildout',
      sub: 'Raised floor or slab prep, cable management, overhead busway rough-in, white space lighting',
      perMW: 100,
      unit: '$/MW',
    },
  },
  // ── DILIGENCE COSTS (lump sum + per-MW, pre-construction) ────
  diligence: {
    phase1_esa: { label: 'Phase I ESA', lump: 25, unit: '$K lump' },
    phase2_esa: {
      label: 'Phase II ESA (if triggered)',
      lump: 80,
      unit: '$K lump',
      conditional: true,
    },
    geotech: { label: 'Geotechnical Investigation', lump: 60, unit: '$K lump' },
    alta_survey: { label: 'ALTA / Boundary Survey', lump: 35, unit: '$K lump' },
    wetland_del: { label: 'Wetland Delineation & JD', lump: 30, unit: '$K lump' },
    traffic_study: { label: 'Traffic Impact Study', lump: 40, unit: '$K lump' },
    utility_study: { label: 'Utility Feasibility Study', lump: 45, unit: '$K lump' },
    cultural_res: { label: 'Cultural Resource Survey (Phase 1 Arch)', lump: 35, unit: '$K lump' },
    zoning_legal: { label: 'Zoning & Entitlement Counsel', lump: 75, unit: '$K lump' },
    site_planning: { label: 'Conceptual Site Planning / Test Fits', lump: 50, unit: '$K lump' },
    travel_misc: { label: 'Travel, Reimbursables & Misc.', lump: 30, unit: '$K lump' },
  },
  // ── LAND (placeholder — site-specific) ──────────────────────
  land: {
    perAcre: 150000, // $/acre — highly site-specific; replace with actual
    closingPct: 0.02, // closing costs as % of land purchase price
  },
  // ── CONTINGENCY ─────────────────────────────────────────────
  contingency: {
    design: 0.1, // 10% design contingency on hard costs
    construction: 0.05, // 5% construction contingency
    soft: 0.08, // 8% on soft costs
  },
  // ── DEVELOPER / OVERHEAD ─────────────────────────────────────
  devFee: 0.04, // 4% of (hard + soft) subtotal
  // ── EARTHWORK & MASS GRADING ─────────────────────────────────
  // All unit rates below are site-specific. Replace with historical actuals.
  earthwork: {
    // Fill parameters
    fillDepthFt: 3.0, // avg fill depth (ft) — replace with geotech/survey
    shrinkageFactor: 1.15, // 1.15 = 15% shrinkage; compacted CY > bank CY
    siteExpansionFactor: 1.25, // site area grossed up 25% for access roads, stormwater, laydown

    // Unit costs ($/CY in-place)
    massGrading_CY: null, // TBD — cut/fill movement on-site (no import); typical $2–5/CY
    fillMaterial_CY: null, // TBD — borrow material cost only; typical $5–15/CY at source
    haul_CY: null, // TBD — haul per CY (depends on haul distance); typical $6–12/CY
    spreadCompact_CY: 4.0, // spread, compact, moisture condition; ~$3–5/CY validated
    erosionControl_AC: null, // TBD — SWPPP BMP per disturbed acre; typical $2,000–5,000/ac
    retentionPonds: null, // TBD — lump sum per pond; typical $50,000–150,000 per pond
    // Blended all-in placeholder until line items are known
    blendedAllIn_CY: 25.0, // $25/CY delivered+compacted placeholder (validated mid-range)

    // Haul logistics
    truckCapacity_CY: 15, // tri-axle fleet average, ≤80,000 lb GVW
    loadsPerTruckPerDay: 10, // 1 load/hr × ~10 hr effective haul window
    truckFleetSize: 25, // assumed simultaneous trucks on site
    // Working hours: 7AM–6PM M–F + 7AM–2PM Sat = ~57 hrs/week (~10.4 working days/2-wk sprint)
    workingHrsMF: 11, // hrs/day Mon–Fri
    workingHrsSat: 7, // hrs/day Saturday
    // Note: Sunday/nights prohibited by local noise ordinance in virtually all jurisdictions
    // After-hours variance: possible but expensive ($5,000–15,000 in permit fees + community notice)
  },
};

// ── REVIT_PEN: Architectural pen colors per constraint type ──────────────
// Used by layer loop inline stroke and _rConstraintBorder for technical drawing style
const REVIT_PEN = {
  project_boundary: '#0A0A0A',
  setback: '#F59E0B',
  flood_floodway: '#1E3A5F',
  flood_ae: '#2563EB',
  flood_a: '#3B82F6',
  flood_x500: '#93C5FD',
  flood_ve: '#DC2626',
  floodplain: '#3B82F6',
  line_500kv: '#DC2626',
  line_345kv: '#DC2626',
  line_230kv: '#B91C1C',
  line_138kv: '#EF4444',
  line_115kv: '#F87171',
  line_69kv: '#FCA5A5',
  line_dist: '#FDBA74',
  corridor: '#F97316',
  gas_hp: '#B45309',
  gas_ip: '#D97706',
  gas_lp: '#F59E0B',
  pipeline_gas: '#D97706',
  water_trans: '#0369A1',
  water_dist: '#0284C7',
  sewer_force: '#7C3AED',
  pipeline_water: '#0369A1',
  wetland_jd: '#059669',
  wetland_pjd: '#065F46',
  wetland_nwi: '#10B981',
  wetland_nonjd: '#6EE7B7',
  wetland_stream: '#0E7490',
  wetland: '#059669',
  road_row: '#78350F',
  railroad: '#1F2937',
  railroad_abandon: '#6B7280',
  easement: '#7C3AED',
  well_buf: '#0369A1',
  cemetery_buf: '#374151',
  tower_buf: '#6B7280',
  archaeological: '#92400E',
  other: '#374151',
  contour: '#6A5010',
};

// ── HATCH: Fill pattern definitions per constraint type ──────────────────
// Each entry: {p: pattern name, s: line spacing (canvas px), a: opacity}
// _hatch() uses these to fill polygons with Revit-style hatching
const HATCH = {
  flood_floodway: { p: 'diagonal_fw', s: 12, a: 0.35 },
  flood_ae: { p: 'diagonal_fw', s: 14, a: 0.25 },
  flood_a: { p: 'diagonal_fw', s: 16, a: 0.2 },
  flood_x500: { p: 'horizontal', s: 18, a: 0.15 },
  flood_ve: { p: 'crosshatch', s: 10, a: 0.3 },
  floodplain: { p: 'diagonal_fw', s: 16, a: 0.2 },
  wetland_jd: { p: 'diagonal_bk', s: 10, a: 0.35 },
  wetland_pjd: { p: 'diagonal_bk', s: 10, a: 0.4 },
  wetland_nwi: { p: 'stipple', s: 8, a: 0.3 },
  wetland_nonjd: { p: 'diagonal_bk', s: 12, a: 0.25 },
  wetland_stream: { p: 'wavy', s: 10, a: 0.35 },
  wetland: { p: 'diagonal_bk', s: 10, a: 0.3 },
  gas_hp: { p: 'diagonal_fw', s: 12, a: 0.25 },
  gas_ip: { p: 'diagonal_fw', s: 14, a: 0.2 },
  gas_lp: { p: 'diagonal_fw', s: 16, a: 0.2 },
  pipeline_gas: { p: 'diagonal_fw', s: 12, a: 0.2 },
  road_row: { p: 'horizontal', s: 16, a: 0.2 },
  easement: { p: 'diagonal_fw', s: 14, a: 0.15 },
  setback: { p: 'diagonal_fw', s: 18, a: 0.12 },
  archaeological: { p: 'stipple', s: 10, a: 0.3 },
};

const SB = {
  'Model T': {
    get ls() {
      return bldgGet('Model T', 'longSbk');
    },
    get ss() {
      return bldgGet('Model T', 'shortSbk');
    },
    get rr() {
      return bldgGet('Model T', 'ringRoad');
    },
    get my() {
      return bldgGet('Model T', 'mechYard');
    },
  },
  Kanso: {
    get ls() {
      return bldgGet('Kanso', 'eydN');
    }, // N-side: elec yard
    get ss() {
      return bldgGet('Kanso', 'parkingW');
    }, // W-side: parking only (rr added separately)
    get rr() {
      return bldgGet('Kanso', 'ringRoad') || 34;
    }, // ring road (was 0 — BUG FIX)
    get my() {
      return bldgGet('Kanso', 'mydDepth') + bldgGet('Kanso', 'internalRoad');
    }, // mech+internal road
  },
};
const MAXH = 4,
  DEF_PUE = 1.25,
  DEF_OS = 1.0;
const PH_COLS = [
  '#0EA5FF',
  '#00D964',
  '#FFB700',
  '#B366FF',
  '#FF4433',
  '#00D4FF',
  '#FF8C00',
  '#00E5AA',
];

// MPG Section 5: Substation footprints by voltage x buildings served
// AIS: air-insulated, full open-bus yard + transformer pad + control building
// Dimensions from greenfield campus substation practice at hyperscale sites.
// Larger at higher voltages due to phase-to-phase and phase-to-ground air clearances.
// MPG V1.1 Section 5: 3 voltage classes × 3 building configs
// 115-138 kV class shares footprints (same transformer/switchgear scale)
// Values are ~approximate from MPG Table; BAAH adds ~20%, Ring Bus reduces ~15%
const SUB_FP_AIS = {
  115: { 1: { w: 400, h: 400 }, 2: { w: 600, h: 500 }, 3: { w: 800, h: 600 } }, // same as 138 kV class
  138: { 1: { w: 400, h: 400 }, 2: { w: 600, h: 500 }, 3: { w: 800, h: 600 } },
  230: { 1: { w: 500, h: 450 }, 2: { w: 700, h: 550 }, 3: { w: 900, h: 650 } },
  345: { 1: { w: 600, h: 500 }, 2: { w: 800, h: 600 }, 3: { w: 1000, h: 700 } },
};

// GIS: SF6 gas-insulated — HV switchgear compressed ~10× vs air clearances.
// Transformers are the same size but the HV yard shrinks dramatically.
// Overall footprint ≈ 20% of equivalent AIS (√0.20 ≈ 0.45× each linear dimension).
// Based on ABB/Siemens GIS at these voltages for 100–400 MVA campus applications.
// Advantage beyond footprint: indoor installation possible, lower civil grading requirement,
// reduced EMF zone, better seismic performance, quieter — relevant for constrained sites.
// GIS: ~45% of AIS per linear dimension (~20% area) per ABB/Siemens data at these voltages
const SUB_FP_GIS = {
  115: { 1: { w: 180, h: 180 }, 2: { w: 270, h: 220 }, 3: { w: 360, h: 270 } }, // same as 138 kV class
  138: { 1: { w: 180, h: 180 }, 2: { w: 270, h: 220 }, 3: { w: 360, h: 270 } },
  230: { 1: { w: 225, h: 200 }, 2: { w: 315, h: 245 }, 3: { w: 405, h: 295 } },
  345: { 1: { w: 270, h: 225 }, 2: { w: 360, h: 270 }, 3: { w: 455, h: 315 } },
};

// Backward compat alias (callers not yet topology-aware still get AIS)
const SUB_FP = SUB_FP_AIS;

// Returns correct footprint given voltage string, topology ('AIS'|'GIS'), building count
// Applies HV bus topology modifier per MPG V1.1 Section 5 (BAAH=largest, Ring Bus=smallest)
const HV_TOPO_FACTOR = { BAAH: 1.2, MTM: 1.0, RING: 0.85, DBUS: 0.95, SBUS: null }; // SBUS not permitted
function getSubFP(voltage, topology, n) {
  const tbl = topology === 'GIS' ? SUB_FP_GIS : SUB_FP_AIS;
  const vt = tbl[String(voltage)] || tbl['230'];
  const base = vt[Math.min(Math.max(n, 1), 3)];
  // Apply HV bus topology modifier if set in UI
  const hvTopo =
    typeof document !== 'undefined'
      ? document.getElementById('sub-hv-topo')?.value || 'MTM'
      : 'MTM';
  const f = HV_TOPO_FACTOR[hvTopo] ?? 1.0;
  return f === 1.0
    ? base
    : { w: Math.round((base.w * f) / 10) * 10, h: Math.round((base.h * f) / 10) * 10 };
}

// MPG Section 5: Substation grouping table (max 3 DCs per sub)
const SUB_GROUPS = {
  1: [1],
  2: [2],
  3: [3],
  4: [2, 2],
  5: [2, 3],
  6: [3, 3],
  7: [3, 2, 2],
  8: [3, 3, 2],
  9: [3, 3, 3],
};
function getSubGroups(n) {
  if (SUB_GROUPS[n]) return SUB_GROUPS[n];
  // >9: extend with 3-building subs
  const g = [];
  let rem = n;
  while (rem >= 3) {
    g.push(3);
    rem -= 3;
  }
  if (rem > 0) g.push(rem);
  return g;
}

// MPG §5/§6 MV ductbank thresholds -- engineering basis:
// Voltage drop limit 3% (IEEE 141). Neher-McGrath for thermal. Economic break-even vs. satellite sub.
// Base values at ρ=90, 3-4 circuits, 13.8 kV. Scale by √(90/ρ) × circuitFactor × voltageFactor.
// 13.8 kV base: precast 800 ft / CIP 3000 ft / sat-sub 7500 ft (covers typical 500-5000 ft campus runs)
// 34.5 kV: ~2× (lower current → lower thermal → less derating; VD limit ~2× as well)
const BASE_PRECAST_FT = 800,
  BASE_CIP_FT = 3000,
  BASE_SAT_FT = 7500;
let MV_PRECAST_FT = 800,
  MV_CIP_FT = 3000,
  MV_THRESHOLD_FT = 7500;
const CIRCUIT_DERATE = { 1: 1.0, 3: 0.9, 5: 0.8, 7: 0.65, 10: 0.55 };

function updateMVThresholds() {
  const rho = parseFloat(document.getElementById('mv-rho')?.value) || 90;
  const circuits = parseInt(document.getElementById('mv-circuits')?.value) || 3;
  const voltage = parseFloat(document.getElementById('mv-voltage')?.value) || 13.8;
  const rhoFactor = Math.sqrt(90 / rho);
  const circuitFactor = CIRCUIT_DERATE[circuits] || 0.9;
  const voltageFactor = voltage >= 34 ? 2.0 : voltage >= 22 ? 1.4 : 1.0;
  const scale = rhoFactor * circuitFactor * voltageFactor;
  MV_PRECAST_FT = Math.round(BASE_PRECAST_FT * scale);
  MV_CIP_FT = Math.round(BASE_CIP_FT * scale);
  MV_THRESHOLD_FT = Math.round(BASE_SAT_FT * scale);
  const el = document.getElementById('mv-thresh-preview');
  if (el) {
    el.innerHTML =
      `<span style="color:var(--grn)">&#9632; &le;${MV_PRECAST_FT.toLocaleString()} ft</span> Precast ductbank + FTB<br>` +
      `<span style="color:var(--ylw)">&#9632; &le;${MV_CIP_FT.toLocaleString()} ft</span> CIP ductbank, thermal analysis<br>` +
      `<span style="color:var(--red)">&#9632; &gt;${MV_THRESHOLD_FT.toLocaleString()} ft</span> Satellite substation recommended<br>` +
      `<span style="color:var(--txt2);font-size:9px">ρ=${rho}(×${rhoFactor.toFixed(2)}) · ${circuits}+ ckts(×${circuitFactor}) · ${voltage}kV(×${voltageFactor}) → scale ×${scale.toFixed(2)}</span>`;
  }
  if (S.mvRoutes.length) draw();
}

// MPG design levers per constraint type when MV ductbank must cross
// MV engineering levers: constraint type → recommended mitigation for MV duct bank crossing
// Updated with specific above-grade and avoidance options per MPG §3/§6
const MV_CONSTRAINT_LEVERS = {
  // GAS PIPELINES — aerial trestle is the primary avoidance lever for blast radius
  gas_hp:
    'PRIMARY LEVER: Aerial trestle (above-grade cable tray on steel support structure) routes MV entirely above ground through and beyond the blast radius — eliminates all buried conduit within the MAOP-defined exclusion zone. Zero ground disturbance within blast radius. Coordinate structural trestle design with civil EOR. If aerial is infeasible: steel casing, 12 in min vertical clearance from pipeline crown, operator excavation permit (49 CFR §192.614), 30-day advance notice required.',
  gas_ip:
    'PRIMARY LEVER: Aerial trestle above blast radius (100 ft from CL). Above-grade cable tray eliminates ground disturbance requirement. Preferred for ASME B31.8 Class 1/2 locations. If buried crossing required: steel conduit, 12 in min vertical clearance, concrete encasement within 25 ft of pipeline CL, written operator consent, 811 call 72 hours prior.',
  gas_lp:
    'Aerial trestle preferred at crossing — eliminates excavation within setback zone. If buried: PVC conduit in steel casing, 12 in min clearance from pipeline crown, operator notification per 49 CFR §192.614. Lower complexity than HP but same procedural requirements.',
  pipeline_gas:
    'PRIMARY LEVER: Aerial trestle to route MV above and clear of pipeline blast radius — no buried conduit within setback. If underground required: confirm MAOP first, then apply pressure-class-specific lever (see HP/IP/LP above). Default: steel conduit in steel casing, 12 in min vertical clearance, 30-day operator advance notice.',
  // WETLANDS
  wetland:
    'Horizontal Directional Drilling (HDD) routes duct bank below Ordinary High Water Mark — qualifies for NWP 57 (utility crossing, <0.1 ac, <300 LF) with 45-day PCN. Avoids Section 404 Individual Permit. Profile HDD from upland to upland; entry/exit pits outside wetland boundary. No open-cut trenching in jurisdictional wetland without Individual Permit.',
  wetland: {
    name: 'Wetland Delineation / Section 404',
    min: 6,
    max: 18,
    phase1: true,
    agency: 'USACE',
    note: 'Generic wetland — confirm JD status before 404 application. Full permit: 6-18 months individual, 3-6 months NWP if qualifying.',
  },
  wetland: {
    name: 'Wetland (Generic) / Section 404',
    min: 6,
    max: 18,
    phase1: true,
    agency: 'USACE',
    note: 'Generic wetland flag — confirm JD type. Full IP: 6-18 mo; NWP: 3-6 mo.',
  },
  wetland_jd:
    'HDD under wetland boundary (NWP 57). If HDD is infeasible, open trench may qualify under NWP 39/57 if impact area <0.5 ac — compensatory mitigation required. Individual Permit if thresholds exceeded (12-18 months). Coordinate crossing design with USACE early.',
  wetland_pjd:
    'Treat as jurisdictional; use HDD per above. File Nationwide Permit 57 Pre-Construction Notification before any work.',
  wetland_nwi:
    'NWI is not a jurisdictional determination. Obtain Approved Jurisdictional Determination before routing MV. Then apply HDD/NWP 57 approach if confirmed jurisdictional.',
  wetland_nonjd:
    'HDD preferred even for non-jurisdictional — avoids state-program triggers in many states. Confirm state wetland program with Civil EOR before routing.',
  wetland_stream:
    'HDD from upland to upland, with crossing depth ≥4 ft below stream invert. Ordinary High Water Mark defines Section 404 boundary. NWP 12 or NWP 57 depending on purpose. Hydraulic modeling required if bore within 100 ft of active channel.',
  // FLOOD
  floodplain:
    'Set ductbank invert ≥2 ft above 100-yr BFE, or full concrete encasement with watertight joints. If in FEMA AE zone: obtain CLOMR before grading in floodway. Design ductbank to float-up resistance (ballast concrete if below BFE). Use PVC-jacketed cable rated for submersion.',
  flood_ae:
    'Route MV above BFE where possible. If below BFE: reinforced concrete ductbank, watertight joints, thermoplastic conduit rated for submersion. CLOMR required before any fill in floodway. FFE of MV pullboxes must be ≥BFE + 1 ft.',
  flood_floodway:
    'No buried conduit in FEMA Floodway without Floodway Encroachment Permit (FEMA). Route MV laterally outside floodway boundary if at all possible. If crossing required: seek CLOMR waiver from FEMA local floodplain administrator — 12-18 months.',
  // TRANSMISSION LINES
  corridor:
    'Obtain transmission line ROW crossing permit from utility operator. MV must cross at 90° to minimize EMF exposure time. Shielded cable required within EMF setback zone. Maintain NESC Table 234-1 separation from overhead conductors. Steel conduit, concrete encased within ROW.',
  line_500kv:
    'Cross at perpendicular (90°) to minimize exposure length. Shielded MV cable; steel conduit encased in concrete within ROW. Crossing permit from transmission operator — 60-120 day lead.',
  line_345kv: 'Cross at 90°; shielded cable; steel conduit in ROW; operator crossing permit.',
  line_230kv: 'Cross at 90°; shielded cable; steel conduit in ROW; operator crossing permit.',
  line_138kv:
    'Cross at 90°; operator crossing permit; steel conduit if open cut, bore if required by operator.',
  line_115kv:
    'Cross at 90°; operator crossing permit; steel conduit if open cut, bore if required by operator.',
  line_69kv: 'Cross at 90° where possible. Standard crossing permit from utility.',
  line_dist: 'Coordinate crossing with distribution utility. Lower complexity than transmission.',
  // ROADS / RAIL
  road_row:
    'Jack-and-bore or horizontal auger boring under traveled way — no open-cut under active pavement. Steel casing sized for conduit bundle + grout fill. Encroachment permit from road authority (MUTCD compliance). Traffic control plan required. Avoid nighttime restriction periods.',
  railroad:
    'Class 1 Railroad or short-line PUC crossing permit (6-12 month lead time). Steel casing 4 ft min below base of rail, sized for full conduit bundle. Flagging and insurance required during construction within 25 ft of active track. Submit crossing application with alignment drawings to railroad engineering department at start of design.',
  railroad_abandon:
    'Research easement holder and status. Bore preferred even for abandoned ROW. Title search required before construction.',
  // OTHER CONSTRAINTS
  easement:
    'Record MV utility crossing easement with grantor prior to construction. Joint-trench acceptable if easement language permits. Obtain subordination agreement if senior lien exists.',
  setback:
    'Confirm MV ductbank route is within licensed easement footprint. Record utility easement with county if not already in title chain.',
  cemetery_buf:
    'Bore under buffer zone; no open-cut within 50 ft of boundary without written AHJ approval and SHPO coordination.',
  well_buf:
    'Relocate MV alignment outside well buffer. If crossing is unavoidable, obtain wellhead authority permit from state health department. Plastic conduit only within buffer (no metal that could corrode and contaminate).',
  tower_buf:
    'Coordinate with tower owner for underground utility crossing permit. Document cable separation from guy wires and tower base.',
  water_trans:
    'Min 18 in vertical clearance from water main crown; concrete-encased crossing. Joint-use agreement with water authority. Horizontal clearance ≥5 ft from parallel mains.',
  water_dist:
    'Min 18 in vertical clearance; concrete-encased at crossing point. Notify water authority before excavation within 5 ft of distribution main.',
  pipeline_water:
    'Concrete-encased crossing, 18 in min vertical clearance. Coordinate with utility owner for bore or joint-trench permit.',
  sewer_force:
    'Maintain 12 in min vertical clearance from force main. Encasement at crossing. Coordinate with municipality — risk of blowout at fittings requires care during installation.',
  archaeological:
    'No ground disturbance until Phase I survey complete and SHPO concurrence received. Route MV around known resource boundaries if possible. If crossing required: cultural resources monitoring during open-cut.',
  contour:
    'Concrete-encased ductbank at all slope breaks and re-grading zones. Verify NEC 300.5 minimum cover is maintained after final grading. Design for future re-grading at staging areas and equipment pads.',
  other:
    'Identify constraint owner; obtain applicable permit, crossing agreement, or easement; document in project record. Engage Civil EOR for site-specific routing recommendation.',
};

// Check which constraint layers an MV route crosses; return [{name,type,lever}]
function mvConstraintCrossings(segs, hw) {
  const hits = [];
  const seen = new Set();
  for (const [x1, y1, x2, y2] of segs) {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) continue;
    const sr = segRect(x1, y1, x2, y2, hw);
    for (const ly of S.layers) {
      if (!ly.visible || seen.has(ly.id)) continue;
      let hit = false;
      if (ly.type === 'contour') {
        for (const cl of ly.centerlines || [])
          if (polylineCrossesRect(cl, sr.x, sr.y, sr.w, sr.h)) {
            hit = true;
            break;
          }
      } else {
        for (const poly of ly.polys)
          if (rectPolyHit(sr.x, sr.y, sr.w, sr.h, poly)) {
            hit = true;
            break;
          }
      }
      if (hit) {
        seen.add(ly.id);
        hits.push({
          name: ly.name,
          type: ly.type,
          lever: MV_CONSTRAINT_LEVERS[ly.type] || MV_CONSTRAINT_LEVERS.other,
        });
      }
    }
  }
  return hits;
}

const TYPES = {
  // ── FEMA Flood Hazard Areas ────────────────────────────────────
  flood_floodway: { label: 'FEMA Floodway', color: '#0EA5E9', dm: 'polygon' }, // Conveyance zone — most restrictive, no fill allowed
  flood_ae: { label: 'FEMA Zone AE (100-yr / BFE defined)', color: '#38BDF8', dm: 'polygon' }, // Regulated, BFE defined, CLOMR required for fill
  flood_a: { label: 'FEMA Zone A (100-yr / no BFE)', color: '#7DD3FC', dm: 'polygon' }, // 100-yr, BFE must be determined by EOR
  flood_x500: { label: 'FEMA Zone X Shaded (500-yr)', color: '#BAE6FD', dm: 'polygon' }, // Moderate hazard — FM Global requires 500-yr compliance
  flood_ve: { label: 'FEMA Zone VE (Coastal / Wave Action)', color: '#075985', dm: 'polygon' }, // Coastal V-zone — wave action + BFE, most restrictive coastal
  floodplain: { label: 'Floodplain (unmapped / unknown)', color: '#45B7D1', dm: 'polygon' }, // Generic when FEMA zone unknown
  // ── Transmission Lines — EMF setback governs ──────────────────
  line_500kv: {
    label: '500 kV Transmission Line',
    color: '#EF4444',
    dm: 'corridor',
    setbackFt: 250,
  }, // 250 ft MPG setback
  line_345kv: {
    label: '345 kV Transmission Line',
    color: '#F97316',
    dm: 'corridor',
    setbackFt: 200,
  }, // 200 ft MPG setback
  line_230kv: {
    label: '230 kV Transmission Line',
    color: '#F59E0B',
    dm: 'corridor',
    setbackFt: 150,
  }, // 150 ft MPG setback
  line_138kv: {
    label: '138 kV Transmission Line',
    color: '#EAB308',
    dm: 'corridor',
    setbackFt: 100,
  }, // 100 ft MPG setback
  line_115kv: {
    label: '115 kV Transmission Line',
    color: '#D97706',
    dm: 'corridor',
    setbackFt: 100,
  }, // 100 ft MPG setback
  line_69kv: { label: '69 kV Transmission Line', color: '#B45309', dm: 'corridor', setbackFt: 50 }, // 50 ft MPG setback
  line_dist: {
    label: 'Distribution Line (< 69 kV)',
    color: '#92400E',
    dm: 'corridor',
    setbackFt: 25,
  }, // 25 ft typical
  corridor: {
    label: 'Transmission Corridor (kV unknown)',
    color: '#F7DC6F',
    dm: 'corridor',
    setbackFt: 150,
  }, // Default 150 ft when voltage unknown
  // ── Gas Pipelines — blast radius by MAOP ──────────────────────
  gas_hp: {
    label: 'Gas Pipeline — High Pressure (> 250 PSI)',
    color: '#DC2626',
    dm: 'corridor',
    setbackFt: 300,
  }, // Site-specific blast radius study required
  gas_ip: {
    label: 'Gas Pipeline — Intermediate (60–250 PSI)',
    color: '#F87171',
    dm: 'corridor',
    setbackFt: 100,
  }, // 100 ft ASME B31.8
  gas_lp: {
    label: 'Gas Pipeline — Low Pressure (< 60 PSI)',
    color: '#FCA5A5',
    dm: 'corridor',
    setbackFt: 50,
  }, // 50 ft ASME B31.8
  pipeline_gas: {
    label: 'Gas Pipeline (pressure unknown)',
    color: '#E8A838',
    dm: 'corridor',
    setbackFt: 100,
  }, // Default 100 ft when MAOP unknown
  // ── Water & Sewer ─────────────────────────────────────────────
  water_trans: {
    label: 'Water Transmission Main (> 24 in)',
    color: '#22D3EE',
    dm: 'corridor',
    setbackFt: 50,
  }, // Large main — separation agreement
  water_dist: {
    label: 'Water Distribution Main (≤ 24 in)',
    color: '#67E8F9',
    dm: 'corridor',
    setbackFt: 20,
  }, // Standard separation
  sewer_force: {
    label: 'Force Main / Pressurized Sewer',
    color: '#A5F3FC',
    dm: 'corridor',
    setbackFt: 25,
  }, // Pressurized — risk of blowout
  pipeline_water: {
    label: 'Water/Sewer (size unknown)',
    color: '#4FC3F7',
    dm: 'corridor',
    setbackFt: 25,
  },
  // ── Wetlands & Waters ─────────────────────────────────────────
  wetland_jd: { label: 'Jurisdictional Wetland — Approved JD', color: '#059669', dm: 'polygon' }, // USACE Approved JD — Section 404/401 confirmed
  wetland_pjd: {
    label: 'Jurisdictional Wetland — Preliminary JD',
    color: '#10B981',
    dm: 'polygon',
  }, // Prelim JD — treat as jurisdictional, not binding on Corps
  wetland_nwi: { label: 'NWI Mapped Wetland — JD Needed', color: '#6EE7B7', dm: 'polygon' }, // USFWS NWI; JD required before design; assume jurisdictional
  wetland_nonjd: { label: 'Non-Jurisdictional Wetland', color: '#A7F3D0', dm: 'polygon' }, // USACE determined NOT regulated under Sec 404; check state law
  wetland_stream: {
    label: 'Stream / Creek Buffer (jurisdictional)',
    color: '#34D399',
    dm: 'corridor',
    setbackFt: 100,
  }, // Ordinary High Water Mark + riparian buffer
  wetland: { label: 'Wetland (classification unknown)', color: '#4ECDC4', dm: 'polygon' }, // Treat as jurisdictional until JD confirms otherwise
  // ── Roads & Rail ──────────────────────────────────────────────
  road_row: { label: 'Road / Highway ROW', color: '#D4A853', dm: 'corridor', setbackFt: 50 },
  railroad: { label: 'Active Railroad', color: '#78350F', dm: 'corridor', setbackFt: 50 },
  railroad_abandon: {
    label: 'Abandoned Railroad (Easement)',
    color: '#8B7355',
    dm: 'corridor',
    setbackFt: 25,
  },
  // ── Easements & Setbacks ──────────────────────────────────────
  easement: { label: 'Utility / Access Easement', color: '#FF6B35', dm: 'corridor' },
  setback: { label: 'Regulatory Setback', color: '#BB8FCE', dm: 'polygon' },
  // ── Point Buffers ─────────────────────────────────────────────
  well_buf: { label: 'Potable Well Setback', color: '#E8516A', dm: 'point_buffer' },
  cemetery_buf: { label: 'Cemetery / Burial Ground', color: '#A8D8A8', dm: 'point_buffer' },
  tower_buf: { label: 'Tower / Antenna Setback', color: '#F78166', dm: 'point_buffer' },
  // ── Cultural / Environmental ──────────────────────────────────
  archaeological: {
    label: 'Archaeological / Cultural Resources Area',
    color: '#C084FC',
    dm: 'polygon',
  },
  // ── Boundaries ───────────────────────────────────────────────
  project_boundary: { label: 'Property Line', color: '#7CFC00', dm: 'polygon' },
  // ── Topo / Drawing ───────────────────────────────────────────
  contour: { label: 'Contour Lines', color: '#8B6914', dm: 'polyline' },
  dimension: { label: 'Dimension', color: '#222222', dm: 'dimension' },
  other: { label: 'Other Constraint', color: '#AAB8C2', dm: 'polygon' },
  // ── KMZ / KML imports ────────────────────────────────────────
  imported_kmz:      { label: 'KMZ Import (polygon)', color: '#7C3AED', dm: 'polygon' },
  imported_kmz_line: { label: 'KMZ Import (line)',    color: '#F59E0B', dm: 'corridor' },
};

// Keyword-based type normalization: maps common legend text fragments → TYPES key
// Used to correct AI responses that don't exactly match our type list
const TYPE_KEYWORDS = [
  // Flood (specific first)
  { keys: ['floodway', 'regulatory floodway', 'zone floodway'], type: 'flood_floodway' },
  {
    keys: ['zone ve', 'v zone', 'coastal v', 'coastal high hazard', 'wave action'],
    type: 'flood_ve',
  },
  { keys: ['zone ae', '100.year', '100 year', '1% annual', 'sfha', 'bfe'], type: 'flood_ae' },
  { keys: ['zone a ', 'zone a,', 'unmapped flood', 'zone a ('], type: 'flood_a' },
  {
    keys: ['zone x', '500.year', '500 year', '0.2%', 'shaded x', 'moderate flood'],
    type: 'flood_x500',
  },
  { keys: ['flood', 'floodplain'], type: 'floodplain' },
  // Transmission lines (specific voltage first)
  { keys: ['500kv', '500 kv', '500-kv', '500 kilovolt'], type: 'line_500kv' },
  { keys: ['345kv', '345 kv', '345-kv', '345 kilovolt'], type: 'line_345kv' },
  { keys: ['230kv', '230 kv', '230-kv', '230 kilovolt'], type: 'line_230kv' },
  { keys: ['138kv', '138 kv', '138-kv', '138 kilovolt'], type: 'line_138kv' },
  { keys: ['115kv', '115 kv', '115-kv', '115 kilovolt'], type: 'line_115kv' },
  { keys: ['69kv', '69 kv', '69-kv', '69 kilovolt'], type: 'line_69kv' },
  { keys: ['distribut', '12kv', '25kv', '34kv', '4kv', '13kv'], type: 'line_dist' },
  {
    keys: [
      'transmiss line',
      'transmiss corridor',
      'overhead power',
      'overhead electric',
      'power line',
      'hv line',
      'high voltage',
    ],
    type: 'corridor',
  },
  // Gas pipelines (specific pressure first)
  {
    keys: [
      'high pressure gas',
      'hp gas',
      'high psi',
      'hpf gas',
      '>250 psi',
      '250 psi gas',
      'major pipeline',
      'interstate gas',
    ],
    type: 'gas_hp',
  },
  {
    keys: ['intermediate pressure', '60-250 psi', 'ip gas', 'medium pressure gas'],
    type: 'gas_ip',
  },
  { keys: ['low pressure gas', '<60 psi', 'lp gas', 'gas distribution'], type: 'gas_lp' },
  {
    keys: ['gas', 'natural gas', 'blast radius', 'gas line', 'gas pipeline', 'gas main'],
    type: 'pipeline_gas',
  },
  // Water & sewer
  {
    keys: ['transmission main', 'large water main', 'water transmission', '>24 inch'],
    type: 'water_trans',
  },
  { keys: ['force main', 'pressurized sewer', 'sanitary force'], type: 'sewer_force' },
  {
    keys: ['water line', 'water main', 'water pipe', 'waterline', 'sewer', 'water utility'],
    type: 'pipeline_water',
  },
  // Wetlands (specific first)
  {
    keys: [
      'approved jd',
      'confirmed jurisdictional',
      'usace jd',
      'corps jd',
      'section 404 wetland',
    ],
    type: 'wetland_jd',
  },
  { keys: ['preliminary jd', 'prelim jd', 'pjd', 'potential jurisdiction'], type: 'wetland_pjd' },
  {
    keys: [
      'non-jurisdictional',
      'nonjd',
      'not jurisdictional',
      'non jurisdictional',
      'isolated wetland',
      'prior converted',
    ],
    type: 'wetland_nonjd',
  },
  {
    keys: ['nwi', 'national wetland inventory', 'potential wetland', 'nwi mapped'],
    type: 'wetland_nwi',
  },
  {
    keys: ['stream buff', 'creek buff', 'riparian', 'stream corridor', 'creek corridor'],
    type: 'wetland_stream',
  },
  { keys: ['wetland', 'swamp', 'marsh', 'slough'], type: 'wetland_jd' }, // default to JD for drawn wetlands
  // Roads, rail
  {
    keys: ['abandoned rail', 'inactive rail', 'former rail', 'rail trail'],
    type: 'railroad_abandon',
  },
  { keys: ['railroad', 'rail road', 'railway', 'train', 'rail line'], type: 'railroad' },
  {
    keys: ['road row', 'road right', 'highway', 'street', 'pavement', 'road r/w'],
    type: 'road_row',
  },
  // Cultural
  {
    keys: ['archaeolog', 'cultural resource', 'shpo', 'historic site', 'section 106'],
    type: 'archaeological',
  },
  // Other
  { keys: ['easement', 'access ease', 'utility ease', 'drainage ease'], type: 'easement' },
  { keys: ['setback', 'buffer zone', 'building setback'], type: 'setback' },
  {
    keys: [
      'site boundary',
      'project boundary',
      'study area',
      'limits of study',
      'property boundary',
      'proposed site',
    ],
    type: 'project_boundary',
  },
  { keys: ['well', 'water well', 'potable'], type: 'well_buf' },
  { keys: ['cemetery', 'graveyard', 'burial'], type: 'cemetery_buf' },
  { keys: ['tower', 'cell tower', 'comm tower', 'communication tower'], type: 'tower_buf' },
];

// Normalize an AI-returned type string to a valid TYPES key
function normalizeType(aiType, name) {
  if (aiType && aiType in TYPES) return aiType;
  // Try keyword match against the layer name (most reliable signal)
  const haystack = (name || '').toLowerCase();
  for (const { keys, type } of TYPE_KEYWORDS) {
    if (keys.some((k) => haystack.includes(k))) return type;
  }
  // Try keyword match against the AI type string itself
  if (aiType) {
    const t = aiType.toLowerCase();
    for (const { keys, type } of TYPE_KEYWORDS) {
      if (keys.some((k) => t.includes(k))) return type;
    }
  }
  return 'other';
}
const ENV_COLOR = '#000000';
const SUB_COLOR = '#374151'; // dark gray substations
const FILL_ALPHA = 0.28;
const SNAP_PX = 14;
// Consistent canvas font face and helper
const _FF = 'system-ui,-apple-system,Helvetica,Arial,sans-serif';
const _font = (sz, bold) => `${bold ? 'bold ' : ''}${Math.round(sz)}px ${_FF}`;
let LID = 0,
  PID = 0;

// ── Schedule Database ─────────────────────────────────────────────────────
// Derived from Fluidstack IMS templates (Kanso Rev1, Model T Rev4, NTP=04-May-26)
// All durations in working days from NTP. Best = IMS baseline. Conservative = slip scenarios.
// Critical path driver: Model T → HV XFMR lead time + Customer LOI
//                       Kanso  → Building Permit + Busway lead time
const SCHEDULE_DB = {
  'Model T': {
    rfsWD_best: 422,
    rfsWD_cons: 470,
    critPathNote:
      'PROC-SUB-1000 HV XFMR LT (240 WD, TF=0) — order by Day 31 or RFS slips day-for-day. PERM-1070 Building Permits near-critical (TF=57).',
    milestones: [
      // ── Program ──────────────────────────────────────────────────────────
      {
        id: 'ntp',
        p6id: 'MS-1000',
        label: 'Project Start',
        dur_wd: 0,
        wd_b: 0,
        wd_c: 0,
        track: 'prog',
        critical: true,
      },
      // ── Design – Civil ───────────────────────────────────────────────────
      {
        id: 'civil_ko',
        p6id: 'DES-2000',
        label: 'Civil AE Firm Kick Off Meeting',
        dur_wd: 2,
        wd_b: 16,
        wd_c: 16,
        track: 'des',
        critical: false,
        note: 'TF=49',
      },
      {
        id: 'civil_mp',
        p6id: 'DES-2010',
        label: 'Localized Civil Design - Master Plan',
        dur_wd: 12,
        wd_b: 28,
        wd_c: 30,
        track: 'des',
        critical: false,
      },
      {
        id: 'civil_30',
        p6id: 'DES-2020',
        label: 'Localized Civil Design - 30%',
        dur_wd: 24,
        wd_b: 51,
        wd_c: 55,
        track: 'des',
        critical: false,
      },
      {
        id: 'civil_60',
        p6id: 'DES-2030',
        label: 'Localized Civil Design - 60%',
        dur_wd: 24,
        wd_b: 67,
        wd_c: 73,
        track: 'des',
        critical: false,
      },
      {
        id: 'civil_ifp',
        p6id: 'DES-2050',
        label: 'Localized Civil Design - IFP',
        dur_wd: 24,
        wd_b: 85,
        wd_c: 93,
        track: 'des',
        critical: false,
      },
      {
        id: 'civil_ifc',
        p6id: 'DES-2060',
        label: 'Localized Civil Design - IFC',
        dur_wd: 12,
        wd_b: 104,
        wd_c: 116,
        track: 'des',
        critical: false,
      },
      // ── Design – Building ─────────────────────────────────────────────────
      {
        id: 'bldg_ko',
        p6id: 'DES-3000',
        label: 'Building AE Kick Off Meeting',
        dur_wd: 2,
        wd_b: 27,
        wd_c: 27,
        track: 'des',
        critical: false,
        note: 'TF=85',
      },
      {
        id: 'bldg_60',
        p6id: 'DES-3010',
        label: 'Localized Building Design - 60%',
        dur_wd: 18,
        wd_b: 72,
        wd_c: 80,
        track: 'des',
        critical: false,
      },
      {
        id: 'bldg_90',
        p6id: 'DES-3020',
        label: 'Localized Building Design - 90%',
        dur_wd: 24,
        wd_b: 92,
        wd_c: 103,
        track: 'des',
        critical: false,
      },
      {
        id: 'bldg_ifp',
        p6id: 'DES-3030',
        label: 'Localized Building Design - IFP',
        dur_wd: 18,
        wd_b: 102,
        wd_c: 115,
        track: 'des',
        critical: false,
      },
      {
        id: 'bldg_ifc',
        p6id: 'DES-3040',
        label: 'Localized Building Design - IFC',
        dur_wd: 12,
        wd_b: 109,
        wd_c: 122,
        track: 'des',
        critical: false,
        note: 'IFC gates PERM-1070 submission. TF=49.',
      },
      // ── Procurement – LLE ────────────────────────────────────────────────
      {
        id: 'lle_hvx',
        p6id: 'PROC-SUB-1000',
        label: 'SUB - HV XFMR LT ⚠',
        dur_wd: 240,
        wd_b: 31,
        wd_c: 31,
        track: 'lle',
        critical: true,
        note: 'TF=0. Order at procurement release or RFS slips day-for-day.',
      },
      {
        id: 'lle_stl',
        p6id: 'PROC-2000',
        label: 'Steel LT',
        dur_wd: 72,
        wd_b: 89,
        wd_c: 89,
        track: 'lle',
        critical: false,
        note: 'TF=93',
      },
      // ── Site Permitting ───────────────────────────────────────────────────
      {
        id: 'perm_te',
        p6id: 'PERM-1020',
        label: 'T&E Survey',
        dur_wd: 12,
        wd_b: 22,
        wd_c: 22,
        track: 'perm',
        critical: false,
        note: 'TF=108. Complete before clearing.',
      },
      {
        id: 'perm_wet',
        p6id: 'PERM-1000',
        label: 'Wetland Permits (USACE 404)',
        dur_wd: 48,
        wd_b: 60,
        wd_c: 90,
        track: 'perm',
        critical: false,
        note: 'NWP pathway assumed. Individual 404 = 12-18 months. TF=134.',
      },
      {
        id: 'perm_clr',
        p6id: 'PERM-1040',
        label: 'Clearing Permit',
        dur_wd: 24,
        wd_b: 46,
        wd_c: 58,
        track: 'perm',
        critical: false,
        note: 'TF=108',
      },
      {
        id: 'perm_npdes',
        p6id: 'PERM-1050',
        label: 'Land Disturbance Permit',
        dur_wd: 72,
        wd_b: 123,
        wd_c: 144,
        track: 'perm',
        critical: false,
        note: 'TF=54 — near-critical for site mobilization.',
      },
      {
        id: 'perm_tv',
        p6id: '—',
        label: 'Title V Air Permit ⚠',
        dur_wd: 400,
        wd_b: 360,
        wd_c: 440,
        track: 'perm',
        critical: false,
        note: 'Not in IMS baseline. 18-24 mo lead. Confirm gen count vs 250 TPY NOx major source threshold. Submit at or before NTP.',
      },
      {
        id: 'perm_sub',
        p6id: 'PERM-1030',
        label: 'Substation Permitting',
        dur_wd: 72,
        wd_b: 133,
        wd_c: 157,
        track: 'perm',
        critical: false,
        note: 'TF=42',
      },
      {
        id: 'perm_fnd',
        p6id: 'PERM-1060',
        label: 'Foundation Permits',
        dur_wd: 72,
        wd_b: 136,
        wd_c: 162,
        track: 'perm',
        critical: false,
        note: 'TF=65',
      },
      {
        id: 'perm_ba',
        p6id: 'PERM-1070',
        label: 'Building Permits ⚠',
        dur_wd: 72,
        wd_b: 178,
        wd_c: 214,
        track: 'perm',
        critical: false,
        note: '72 WD best / 108 WD conservative. TF=57 — near-critical.',
        permitRange: true,
      },
      // ── Construction ─────────────────────────────────────────────────────
      {
        id: 'fnd',
        p6id: 'MS-1130',
        label: 'Foundation Start',
        dur_wd: 0,
        wd_b: 132,
        wd_c: 155,
        track: 'bldg',
        critical: false,
      },
      {
        id: 'fnd_done',
        p6id: 'LOE-1040',
        label: 'Foundation',
        dur_wd: 44,
        wd_b: 154,
        wd_c: 177,
        track: 'bldg',
        critical: false,
      },
      {
        id: 'stl',
        p6id: 'MS-1160',
        label: 'Steel Erection Complete',
        dur_wd: 0,
        wd_b: 173,
        wd_c: 196,
        track: 'bldg',
        critical: false,
      },
      {
        id: 'wtight',
        p6id: 'MS-1170',
        label: 'Building Weathertight',
        dur_wd: 0,
        wd_b: 191,
        wd_c: 218,
        track: 'bldg',
        critical: false,
      },
      // ── Substation ───────────────────────────────────────────────────────
      {
        id: 'sub_cx',
        p6id: 'SUB-1000',
        label: 'Substation Buildout and CX',
        dur_wd: 150,
        wd_b: 297,
        wd_c: 345,
        track: 'sub',
        critical: true,
        note: 'TF=0. Energization = finish date.',
      },
      // ── Customer ─────────────────────────────────────────────────────────
      {
        id: 'efa',
        p6id: 'FS-2010',
        label: 'DH 1 - 2.0 Early Floor Access',
        dur_wd: 0,
        wd_b: 206,
        wd_c: 242,
        track: 'cust',
        critical: false,
        note: 'TF=48',
      },
      {
        id: 'flracc',
        p6id: 'FS-3010',
        label: 'DH 1 - 3.0 Floor Access',
        dur_wd: 0,
        wd_b: 293,
        wd_c: 329,
        track: 'cust',
        critical: false,
        note: 'TF=15',
      },
      {
        id: 'facrdy',
        p6id: 'FS-4010',
        label: 'DH 1 - 4.0 Facility Ready',
        dur_wd: 0,
        wd_b: 312,
        wd_c: 348,
        track: 'cx',
        critical: false,
        note: 'TF=18',
      },
      // ── Cx ───────────────────────────────────────────────────────────────
      {
        id: 'cx',
        p6id: 'LOE-1070',
        label: 'CX (DH 3 & 4)',
        dur_wd: 104,
        wd_b: 352,
        wd_c: 388,
        track: 'cx',
        critical: true,
        note: 'CX-3300/4300 L3→L5. TF=0.',
      },
      // ── RFS ──────────────────────────────────────────────────────────────
      {
        id: 'rfs',
        p6id: 'FS-5011',
        label: 'DH 1 - POD 1 Ready',
        dur_wd: 0,
        wd_b: 399,
        wd_c: 435,
        track: 'rfs',
        critical: false,
        note: 'TF=27',
      },
      {
        id: 'rfs_full',
        p6id: 'FS-5000',
        label: '5.0 Ready For Services',
        dur_wd: 0,
        wd_b: 422,
        wd_c: 470,
        track: 'rfs',
        critical: true,
      },
    ],
  },
  Kanso: {
    rfsWD_best: 469,
    rfsWD_cons: 505,
    critPathNote:
      'PERM-1070 Building Permits (TF=0) CRITICAL PATH. PROC-E-1080 Busway LT (180 WD, TF=0) must also be ordered by Day 89. PERM-1050 Land Disturbance TF=12 — near-critical.',
    milestones: [
      // ── Program ──────────────────────────────────────────────────────────
      {
        id: 'ntp',
        p6id: 'MS-1000',
        label: 'Project Start',
        dur_wd: 0,
        wd_b: 0,
        wd_c: 0,
        track: 'prog',
        critical: true,
      },
      // ── Design – Civil ───────────────────────────────────────────────────
      {
        id: 'civil_ko',
        p6id: 'DES-2000',
        label: 'Civil AE Firm Kick Off Meeting',
        dur_wd: 2,
        wd_b: 16,
        wd_c: 16,
        track: 'des',
        critical: true,
        note: 'TF=0 — critical path.',
      },
      {
        id: 'civil_mp',
        p6id: 'DES-2010',
        label: 'Localized Civil Design - Master Plan',
        dur_wd: 12,
        wd_b: 28,
        wd_c: 30,
        track: 'des',
        critical: true,
      },
      {
        id: 'civil_30',
        p6id: 'DES-2020',
        label: 'Localized Civil Design - 30%',
        dur_wd: 24,
        wd_b: 50,
        wd_c: 54,
        track: 'des',
        critical: true,
      },
      {
        id: 'civil_60',
        p6id: 'DES-2030',
        label: 'Localized Civil Design - 60%',
        dur_wd: 24,
        wd_b: 66,
        wd_c: 72,
        track: 'des',
        critical: false,
        note: 'TF=60',
      },
      {
        id: 'civil_ifp',
        p6id: 'DES-2050',
        label: 'Localized Civil Design - IFP',
        dur_wd: 24,
        wd_b: 83,
        wd_c: 92,
        track: 'des',
        critical: false,
      },
      {
        id: 'civil_ifc',
        p6id: 'DES-2060',
        label: 'Localized Civil Design - IFC',
        dur_wd: 12,
        wd_b: 102,
        wd_c: 113,
        track: 'des',
        critical: false,
      },
      // ── Design – Building ─────────────────────────────────────────────────
      {
        id: 'bldg_ko',
        p6id: 'DES-3000',
        label: 'Building AE Kick Off Meeting',
        dur_wd: 2,
        wd_b: 19,
        wd_c: 19,
        track: 'des',
        critical: false,
        note: 'TF=48',
      },
      {
        id: 'bldg_60',
        p6id: 'DES-3010',
        label: 'Localized Building Design - 60%',
        dur_wd: 24,
        wd_b: 70,
        wd_c: 78,
        track: 'des',
        critical: true,
        note: 'TF=0 — feeds PERM-1070.',
      },
      {
        id: 'bldg_90',
        p6id: 'DES-3020',
        label: 'Localized Building Design - 90%',
        dur_wd: 24,
        wd_b: 90,
        wd_c: 101,
        track: 'des',
        critical: true,
      },
      {
        id: 'bldg_ifp',
        p6id: 'DES-3030',
        label: 'Localized Building Design - IFP',
        dur_wd: 24,
        wd_b: 108,
        wd_c: 121,
        track: 'des',
        critical: true,
      },
      {
        id: 'bldg_ifc',
        p6id: 'DES-3040',
        label: 'Localized Building Design - IFC',
        dur_wd: 12,
        wd_b: 121,
        wd_c: 136,
        track: 'des',
        critical: true,
        note: 'IFC → PERM-1070 submit. TF=0.',
      },
      // ── Procurement – LLE ────────────────────────────────────────────────
      {
        id: 'lle_bwy',
        p6id: 'PROC-E-1080',
        label: 'Busway LT ⚠',
        dur_wd: 180,
        wd_b: 89,
        wd_c: 89,
        track: 'lle',
        critical: true,
        note: 'TF=0 — CRITICAL PATH LLE. 180 WD = 36w. Must order by Day 89 from NTP.',
      },
      {
        id: 'lle_stl',
        p6id: 'PROC-2000',
        label: 'Steel LT',
        dur_wd: 72,
        wd_b: 89,
        wd_c: 89,
        track: 'lle',
        critical: false,
        note: 'TF=23',
      },
      {
        id: 'lle_cdu',
        p6id: 'PROC-E-1180',
        label: 'UPS CDU (In-Row) LT',
        dur_wd: 120,
        wd_b: 140,
        wd_c: 140,
        track: 'lle',
        critical: true,
        note: 'TF=0. Supplier: Delta (24w confirmed).',
      },
      {
        id: 'lle_gen',
        p6id: '—',
        label: 'Generator LT',
        dur_wd: 175,
        wd_b: 85,
        wd_c: 95,
        track: 'lle',
        critical: false,
        note: '35w — Cummins. Not tracked in Kanso IMS. PO Need-By ~Sep 23.',
      },
      {
        id: 'lle_mvs',
        p6id: 'PROC-E-1020',
        label: 'MV Switchgear LT',
        dur_wd: 170,
        wd_b: 85,
        wd_c: 95,
        track: 'lle',
        critical: false,
        note: '34w — Forgent. TF=65.',
      },
      {
        id: 'lle_chl',
        p6id: 'PROC-M-1000',
        label: 'Air Cooled Chiller LT',
        dur_wd: 160,
        wd_b: 70,
        wd_c: 82,
        track: 'lle',
        critical: false,
        note: '32w — Smardt. TF=45.',
      },
      {
        id: 'lle_fw',
        p6id: 'PROC-M-1010',
        label: 'Fan Wall LT',
        dur_wd: 160,
        wd_b: 89,
        wd_c: 100,
        track: 'lle',
        critical: false,
        note: '32w — JCI. TF=15.',
      },
      // ── Site Permitting ───────────────────────────────────────────────────
      {
        id: 'perm_te',
        p6id: 'PERM-1030',
        label: 'T&E Survey',
        dur_wd: 12,
        wd_b: 22,
        wd_c: 22,
        track: 'perm',
        critical: false,
        note: 'TF=66',
      },
      {
        id: 'perm_wet',
        p6id: 'PERM-1000',
        label: 'Wetland Permits (USACE 404)',
        dur_wd: 48,
        wd_b: 60,
        wd_c: 90,
        track: 'perm',
        critical: false,
        note: 'NWP pathway assumed. TF=92.',
      },
      {
        id: 'perm_clr',
        p6id: 'PERM-1040',
        label: 'Clearing Permit',
        dur_wd: 24,
        wd_b: 46,
        wd_c: 58,
        track: 'perm',
        critical: false,
        note: 'TF=66',
      },
      {
        id: 'perm_npdes',
        p6id: 'PERM-1050',
        label: 'Land Disturbance Permit',
        dur_wd: 72,
        wd_b: 123,
        wd_c: 150,
        track: 'perm',
        critical: true,
        note: 'TF=12 — NEAR-CRITICAL. Any slip >12 WD becomes critical path.',
      },
      {
        id: 'perm_tv',
        p6id: '—',
        label: 'Title V Air Permit ⚠',
        dur_wd: 400,
        wd_b: 360,
        wd_c: 440,
        track: 'perm',
        critical: false,
        note: 'Not in IMS baseline. Kanso uses air-cooled chillers — confirm gen count vs threshold.',
      },
      {
        id: 'perm_sub',
        p6id: 'PERM-1020',
        label: 'Substation Permitting',
        dur_wd: 72,
        wd_b: 133,
        wd_c: 157,
        track: 'perm',
        critical: false,
        note: 'TF=69',
      },
      {
        id: 'perm_fnd',
        p6id: 'PERM-1060',
        label: 'Foundation Permits',
        dur_wd: 72,
        wd_b: 134,
        wd_c: 164,
        track: 'perm',
        critical: false,
        note: 'TF=30',
      },
      {
        id: 'perm_ba',
        p6id: 'PERM-1070',
        label: 'Building Permits ⚠',
        dur_wd: 72,
        wd_b: 186,
        wd_c: 222,
        track: 'perm',
        critical: true,
        note: '72 WD best / 108 WD conservative. TF=0 — CRITICAL PATH.',
        permitRange: true,
      },
      // ── Construction ─────────────────────────────────────────────────────
      {
        id: 'fnd',
        p6id: 'MS-1130',
        label: 'Foundation Start',
        dur_wd: 0,
        wd_b: 132,
        wd_c: 168,
        track: 'bldg',
        critical: true,
      },
      {
        id: 'fnd_done',
        p6id: 'LOE-1040',
        label: 'Foundation',
        dur_wd: 40,
        wd_b: 152,
        wd_c: 188,
        track: 'bldg',
        critical: true,
      },
      {
        id: 'stl',
        p6id: 'MS-1160',
        label: 'Steel Erection Complete',
        dur_wd: 0,
        wd_b: 173,
        wd_c: 209,
        track: 'bldg',
        critical: true,
      },
      {
        id: 'wtight',
        p6id: 'MS-1170',
        label: 'Building Weathertight',
        dur_wd: 0,
        wd_b: 191,
        wd_c: 227,
        track: 'bldg',
        critical: true,
      },
      // ── Substation ───────────────────────────────────────────────────────
      {
        id: 'sub_cx',
        p6id: 'SUB-1000',
        label: 'Substation Buildout and CX',
        dur_wd: 150,
        wd_b: 283,
        wd_c: 319,
        track: 'sub',
        critical: false,
        note: 'TF=27 — near-critical.',
      },
      // ── Customer ─────────────────────────────────────────────────────────
      {
        id: 'efa',
        p6id: 'FS-2010',
        label: 'DH 1 - 2.0 Early Floor Access',
        dur_wd: 0,
        wd_b: 271,
        wd_c: 307,
        track: 'cust',
        critical: false,
        note: 'TF=35',
      },
      {
        id: 'flracc',
        p6id: 'FS-3010',
        label: 'DH 1 - 3.0 Floor Access',
        dur_wd: 0,
        wd_b: 307,
        wd_c: 343,
        track: 'cust',
        critical: false,
        note: 'TF=24',
      },
      {
        id: 'facrdy',
        p6id: 'FS-4010',
        label: 'DH 1 - 4.0 Facility Ready',
        dur_wd: 0,
        wd_b: 360,
        wd_c: 396,
        track: 'cx',
        critical: false,
        note: 'TF=45',
      },
      // ── Cx ───────────────────────────────────────────────────────────────
      {
        id: 'cx',
        p6id: 'LOE-1070',
        label: 'CX (DH 4)',
        dur_wd: 146,
        wd_b: 408,
        wd_c: 444,
        track: 'cx',
        critical: true,
        note: 'CX-4300/4400/4500 L3→L5. TF=0.',
      },
      // ── RFS ──────────────────────────────────────────────────────────────
      {
        id: 'rfs',
        p6id: 'FS-5011',
        label: 'DH 1 - POD 1 Ready',
        dur_wd: 0,
        wd_b: 408,
        wd_c: 444,
        track: 'rfs',
        critical: false,
        note: 'TF=54',
      },
      {
        id: 'rfs_full',
        p6id: 'FS-5000',
        label: '5.0 Ready For Services',
        dur_wd: 0,
        wd_b: 469,
        wd_c: 505,
        track: 'rfs',
        critical: true,
      },
    ],
  },
};

// Derive construction sequence mode for a phase from placed buildings
function _getConstrMode(ph, placed) {
  const mode = ph.constructionMode || 'auto';
  if (mode !== 'auto') return mode;
  const bldgs = placed.filter((p) => p.phaseId === ph.id);
  if (bldgs.length <= 1) return 'single';
  const tmpls = [...new Set(bldgs.map((b) => b.template || 'Model T'))];
  return tmpls.length > 1 || bldgs.length > 2 ? 'staggered' : 'concurrent';
}

// Add working-day date math helpers
function _addWD(date, wd) {
  // Add working days to a Date object (Mon-Fri, no holidays)
  let d = new Date(date);
  let added = 0;
  while (added < wd) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d;
}
function _wdBetween(a, b) {
  // Count working days between two Date objects
  let d = new Date(a);
  let count = 0;
  const end = new Date(b);
  while (d < end) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) count++;
  }
  return count;
}
function _fmtDate(d) {
  if (!d) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
}

function _buildScheduleSection(ntpDate, rfsDate, template) {
  if (!template || !SCHEDULE_DB[template])
    return '<p style="font-size:9px;color:#9CA3AF">No schedule data: ' + template + '</p>';
  const db = SCHEDULE_DB[template];
  const ntp = ntpDate ? new Date(ntpDate) : new Date();
  const rfs = rfsDate ? new Date(rfsDate) : null;
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const wks = (d) => (d ? Math.round(d / 5) + 'w' : '—');
  const rfsBest = _addWD(ntp, db.rfsWD_best);
  const rfsCons = _addWD(ntp, db.rfsWD_cons);
  let html = '';
  if (rfs) {
    const bOK = rfsBest <= rfs,
      cOK = rfsCons <= rfs;
    const bDays = Math.round((rfs - rfsBest) / 86400000);
    const cDays = Math.round((rfs - rfsCons) / 86400000);
    const badge = (ok, days) =>
      `<span style="font-size:8px;font-weight:700;padding:2px 7px;border-radius:2px;background:${ok ? '#DCFCE7' : '#FEE2E2'};color:${ok ? '#15803D' : '#DC2626'}">${ok ? '✓ On time (+' + Math.abs(days) + 'd buffer)' : '✗ Misses by ' + Math.abs(days) + 'd'}</span>`;
    html += `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:3px;margin-bottom:10px;font-size:9px">
      <span style="font-weight:700;color:#374151">vs RFS ${_fmtDate(rfs)}</span>
      <span>Best: ${_fmtDate(rfsBest)} ${badge(bOK, bDays)}</span>
      <span>Conservative: ${_fmtDate(rfsCons)} ${badge(cOK, cDays)}</span>
    </div>`;
  }
  const trkMeta = {
    prog: { col: '#6B7280', label: 'Program' },
    des: { col: '#0369A1', label: 'Design & AE' },
    lle: { col: '#B45309', label: 'Procurement — LLE' },
    perm: { col: '#7C3AED', label: 'Permitting' },
    bldg: { col: '#2563EB', label: 'Construction' },
    sub: { col: '#0891B2', label: 'Substation' },
    cust: { col: '#16A34A', label: 'Customer Milestones' },
    cx: { col: '#C2410C', label: 'Commissioning' },
    rfs: { col: '#111827', label: 'Ready for Service' },
  };
  let lastTrack = '';
  html += `<table style="width:100%;border-collapse:collapse;font-size:9px">
    <thead><tr style="border-bottom:1.5px solid #E5E7EB">
      <th style="text-align:left;padding:4px 4px 4px 0;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:13%">Activity ID</th>
      <th style="text-align:left;padding:4px 6px;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:34%">Activity Name</th>
      <th style="text-align:right;padding:4px 4px;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:6%">Dur.</th>
      <th style="text-align:right;padding:4px 6px;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:15%">Best Case</th>
      <th style="text-align:right;padding:4px 6px;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:16%">Conservative</th>
      <th style="text-align:center;padding:4px 0;font-size:7px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;width:16%">vs RFS</th>
    </tr></thead><tbody>`;
  for (const m of db.milestones) {
    if (m.track !== lastTrack) {
      const tm = trkMeta[m.track] || { col: '#374151', label: m.track };
      html += `<tr><td colspan="6" style="padding:8px 0 3px;font-size:7.5px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:${tm.col};border-bottom:1px solid ${tm.col}33">${tm.label}</td></tr>`;
      lastTrack = m.track;
    }
    const dB = _addWD(ntp, m.wd_b);
    const dC = _addWD(ntp, m.wd_c);
    const same = m.wd_b === m.wd_c;
    const bOK = rfs ? dB <= rfs : null;
    const cOK = rfs ? dC <= rfs : null;
    const col = (trkMeta[m.track] || { col: '#374151' }).col;
    const vs = rfs
      ? `${bOK ? '<span style="color:#16A34A">✓</span>' : '<span style="color:#DC2626">✗</span>'} / ${cOK ? '<span style="color:#16A34A">✓</span>' : '<span style="color:#DC2626">✗</span>'}`
      : '-';
    const noteLine = m.note
      ? `<div style="font-size:7px;color:#9CA3AF;margin-top:1px">${esc(m.note)}</div>`
      : '';
    const durWks = m.dur_wd ? wks(m.dur_wd) : '—';
    html += `<tr style="border-bottom:1px solid #F3F4F6">
      <td style="padding:4px 4px 4px 0;vertical-align:top;font-family:monospace;font-size:8px;color:#6B7280;white-space:nowrap">${esc(m.p6id || '')}</td>
      <td style="padding:4px 6px;vertical-align:top"><span style="color:${col};margin-right:3px;font-size:9px">${m.critical ? '●' : '○'}</span><span style="font-weight:${m.critical ? 700 : 400};color:${m.critical ? '#111' : '#374151'}">${esc(m.label)}</span>${noteLine}</td>
      <td style="text-align:right;padding:4px 4px;vertical-align:top;font-size:8.5px;font-variant-numeric:tabular-nums;color:#6B7280;white-space:nowrap">${durWks}</td>
      <td style="text-align:right;padding:4px 6px;font-variant-numeric:tabular-nums;font-weight:${m.critical ? 600 : 400};vertical-align:top;white-space:nowrap">${_fmtDate(dB)}</td>
      <td style="text-align:right;padding:4px 6px;font-variant-numeric:tabular-nums;color:${same ? '#9CA3AF' : '#374151'};vertical-align:top;white-space:nowrap">${same ? '—' : _fmtDate(dC)}</td>
      <td style="text-align:center;padding:4px 0;vertical-align:top">${vs}</td>
    </tr>`;
  }
  html += `</tbody></table>`;
  html += `<div style="margin-top:5px;font-size:7.5px;color:#9CA3AF">● critical path &nbsp;○ float &nbsp;&nbsp;Dur. = activity original duration (WD÷5) &nbsp;Best = IMS baseline &nbsp;Conservative = +50% permits / +20% critical LLE</div>`;
  html += `<div style="font-size:7.5px;color:#9CA3AF;margin-top:2px">${esc(db.critPathNote)}</div>`;
  return html;
}

// ═══ UNDO / REDO ═════════════════════════════════════════════
// Snapshots of the geometric/config state (not viewport or image).
// Push before any destructive action; Cmd/Ctrl+Z undoes, Cmd/Ctrl+Y redoes.
const _UNDO_KEYS = [
  'placements',
  'substations',
  'mvRoutes',
  'ponds',
  'laydowns',
  'layers',
  'envelope',
  'envelopeConstraintExclusions',
  'phases',
  'poi',
  'calibPts',
  'scale',
  'calibFt',
  'contourLines',
  'elevPts',
  'ffeOverride',
  'showDevArea',
  'dims',
  'siteHazards',
  'entrances',
  'siteName',
  'windDirDeg',
  'placeSetbackFt',
  'mvWidthFt',
  'windRosePos',
  'showWindRose',
  'siteCode',
];
const _undoStack = [],
  _redoStack = [],
  _MAX_HIST = 60;

function _snapshot() {
  const snap = {};
  for (const k of _UNDO_KEYS) snap[k] = JSON.parse(JSON.stringify(S[k] ?? null));
  return snap;
}
function pushUndo() {
  _undoStack.push(_snapshot());
  if (_undoStack.length > _MAX_HIST) _undoStack.shift();
  _redoStack.length = 0;
  if (typeof _proj_scheduleAutoSave === 'function') _proj_scheduleAutoSave();
}
function _applySnap(snap) {
  for (const k of _UNDO_KEYS) S[k] = snap[k] ?? S[k];
  S.selBldgIdx = null;
  S.selSubIdx = null;
  S.selPolyInfo = null;
  S.dragPolyVtx = null;
  // Rebuild topo grid if elevation data changed
  const _hasContours = _allContourLines.length > 0;
  if (S.elevPts.length > 0 || _hasContours) buildTopoGrid();
  else {
    _topoGrid = null;
    _topoCvs = null;
    _floodCvs = null;
  }

  // Image drag-drop: listen on both carea and canvas, with visual feedback
  (function () {
    function hasFiles(e) {
      try {
        return (
          e.dataTransfer.types &&
          (e.dataTransfer.types.includes('Files') ||
            e.dataTransfer.types.includes('application/x-moz-file'))
        );
      } catch (_) {
        return true;
      }
    }
    function onDragOver(e) {
      if (hasFiles(e)) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('carea').style.outline = '2px dashed var(--acc)';
      }
    }
    function onDragLeave(e) {
      document.getElementById('carea').style.outline = '';
    }
    function onDrop(e) {
      document.getElementById('carea').style.outline = '';
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && f.type.startsWith('image/')) {
        e.preventDefault();
        e.stopPropagation();
        const inp = document.getElementById('img-up');
        try {
          const dt = new DataTransfer();
          dt.items.add(f);
          inp.files = dt.files;
        } catch (_) {}
        loadImg(inp);
      }
    }
    [document.getElementById('carea'), document.getElementById('cv')].forEach((el) => {
      if (!el) return;
      el.addEventListener('dragover', onDragOver);
      el.addEventListener('dragleave', onDragLeave);
      el.addEventListener('drop', onDrop);
    });
  });
  _syncUploadLabel(); // ═══ PROJECT MANAGER ════════════════════════════════════════════

  const _PROJ_KEY = 'fsp_projects'; // localStorage key for project list
  const _AUTOSAVE_KEY = 'fsp_autosave'; // auto-save slot
  let _autoSaveTimer = null;

  // ── Serialise / deserialise ───────────────────────────────────────
  function _proj_serialise() {
    // Deep-clone state (excluding live DOM/canvas objects)
    const snap = {};
    for (const k of Object.keys(S)) {
      if (k === 'img' || k === 'imgData') continue; // handle separately
      try {
        snap[k] = JSON.parse(JSON.stringify(S[k] ?? null));
      } catch (e) {
        snap[k] = null;
      }
    }
    // Capture image as base64 via offscreen canvas (max 1800px wide to keep file size sane)
    if (S.img) {
      try {
        const MAX = 1800;
        const sc = Math.min(1, MAX / Math.max(S.imgW, S.imgH, 1));
        const oc = document.createElement('canvas');
        oc.width = Math.round(S.imgW * sc);
        oc.height = Math.round(S.imgH * sc);
        const ox = oc.getContext('2d');
        ox.drawImage(S.img, 0, 0, oc.width, oc.height);
        snap.imgData = oc.toDataURL('image/jpeg', 0.82);
        snap._imgScale = sc; // store so we can reconstruct original scale
      } catch (e) {
        snap.imgData = null;
      }
    }
    return snap;
  }

  function _proj_deserialise(snap, onDone) {
    // Restore all plain state fields
    for (const k of Object.keys(snap)) {
      if (k === 'imgData' || k === '_imgScale' || k === 'img') continue;
      S[k] = snap[k] ?? S[k];
    }
    // Restore image
    if (snap.imgData) {
      const img = new Image();
      img.onload = () => {
        S.img = img;
        // If image was downscaled at save time, adjust scale back
        if (snap._imgScale && snap._imgScale < 1 && S.scale) {
          S.scale = S.scale; // scale is stored in world coords, not pixels — no adjustment needed
        }
        S.imgW = img.naturalWidth;
        S.imgH = img.naturalHeight;
        S.imgData = snap.imgData;
        hideDropZone();
        _proj_refreshUI();
        if (onDone) onDone;
      };
      img.onerror = () => {
        _proj_refreshUI();
        if (onDone) onDone;
      };
      img.src = snap.imgData;
    } else {
      S.img = null;
      S.imgData = null;
      _proj_refreshUI();
      setTimeout(() => {
        try {
          draw();
        } catch (e) {}
      }, 50);
      if (onDone) onDone;
    }
  }

  function _proj_refreshUI() {
    resize();
    renderLayers();
    renderPhaseList();
    updateCalibUI();
    updateEnvUI();
    updateSubPreview();
    updateResults();
    renderDCList();
    renderEntranceList();
    initHazardUI();
    updateDashboard();
    _syncProjectNameDisplay();
    const _sci = document.getElementById('site-code-input');
    if (_sci) _sci.value = S.siteCode || '';
    const _snp = document.getElementById('dc-name-preview');
    if (_snp) {
      const _sc = (S.siteCode || 'TUL').padEnd(3, 'X').slice(0, 3);
      _snp.textContent = `${_sc}101, ${_sc}102…`;
    }
    draw();
  }

  // ── Storage helpers ───────────────────────────────────────────────
  function _proj_list() {
    try {
      return JSON.parse(localStorage.getItem(_PROJ_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }
  function _proj_listSet(list) {
    try {
      localStorage.setItem(_PROJ_KEY, JSON.stringify(list));
    } catch (e) {
      alert('Could not save — localStorage may be full. Try exporting as .fsp file instead.');
    }
  }

  function _proj_thumb() {
    // 120×80 thumbnail of current canvas
    try {
      const oc = document.createElement('canvas');
      oc.width = 120;
      oc.height = 80;
      const ox = oc.getContext('2d');
      const ar = cv.width / cv.height;
      const tw = 120,
        th = Math.round(120 / ar);
      ox.fillStyle = '#f8f8f8';
      ox.fillRect(0, 0, 120, 80);
      ox.drawImage(cv, 0, 0, cv.width, cv.height, 0, (80 - th) / 2, tw, th);
      return oc.toDataURL('image/jpeg', 0.5);
    } catch (e) {
      return null;
    }
  }

  // ── Auto-save ─────────────────────────────────────────────────────
  function _proj_scheduleAutoSave() {
    clearTimeout(_autoSaveTimer);
    _autoSaveTimer = setTimeout(() => {
      try {
        const snap = _proj_serialise();
        snap._autoSaved = true;
        snap._autoSaveTime = Date.now();
        localStorage.setItem(_AUTOSAVE_KEY, JSON.stringify(snap));
      } catch (e) {}
    }, 8000); // 8s debounce after last change
  }

  // ── CRUD ──────────────────────────────────────────────────────────
  function _proj_save() {
    const name =
      (document.getElementById('proj-name-input')?.value || '').trim ||
      S.siteName ||
      'Untitled Project';
    S.siteName = name;
    const list = _proj_list();
    const snap = _proj_serialise();
    snap.name = name;
    snap.thumb = _proj_thumb();
    snap.savedAt = Date.now();
    snap._v = 1;

    if (S.projectId) {
      const idx = list.findIndex((p) => p.id === S.projectId);
      if (idx >= 0) {
        list[idx] = { ...snap, id: S.projectId };
      } else {
        S.projectId = `proj_${Date.now()}`;
        list.unshift({ ...snap, id: S.projectId });
      }
    } else {
      S.projectId = `proj_${Date.now()}`;
      list.unshift({ ...snap, id: S.projectId });
    }
    // Keep max 20 projects in localStorage
    if (list.length > 20) list.splice(20);
    _proj_listSet(list);
    _syncProjectNameDisplay();
    _proj_renderList();
    _flashBanner(`✓ Saved "${name}"`, 'vis');
  }

  function _proj_saveAs() {
    const name = prompt('Project name:', (S.siteName || 'Untitled Project') + ' (copy)');
    if (!name) return;
    S.siteName = name;
    S.projectId = null; // force new slot
    document.getElementById('proj-name-input').value = name;
    _proj_save();
  }

  function _proj_new() {
    if (!confirm('Start a new project? Unsaved changes will be lost.')) return;
    // Reset state
    const freshKeys = [
      'layers',
      'envelope',
      'envelopeConstraintExclusions',
      'phases',
      'placements',
      'substations',
      'mvRoutes',
      'ponds',
      'laydowns',
      'elevPts',
      'contourLines',
      'dims',
      'siteHazards',
      'entrances',
      'ffeOverride',
      'scale',
      'calibPts',
      'calibFt',
      'poi',
      'siteName',
      'projectId',
      'windDirDeg',
      'activeFloodScenario',
      'floodBFE_100',
      'floodBFE_500',
      'envWIP',
      'imgData',
    ];
    freshKeys.forEach((k) => {
      if (Array.isArray(S[k])) S[k] = [];
      else if (typeof S[k] === 'object' && S[k] !== null) S[k] = {};
      else S[k] = null;
    });
    S.scale = null;
    S.zoom = 1;
    S.panX = 0;
    S.panY = 0;
    S.img = null;
    S.imgW = 0;
    S.imgH = 0;
    S.siteName = '';
    S.projectId = null;
    S.fmGlobal = 'tbd';
    S.placeSetbackFt = 0;
    S.mvWidthFt = 50;
    S.siteHazards = { rc: 'II', sc: 'Default' };
    document.getElementById('proj-name-input').value = '';
    closeDlg('dlg-projects');
    _proj_refreshUI();
    _flashBanner('New project — upload a site image or start drawing', 'vis');
  }

  function _proj_load(id) {
    const list = _proj_list();
    const entry = list.find((p) => p.id === id);
    if (!entry) {
      alert('Project not found.');
      return;
    }
    if (!confirm(`Load "${entry.name}"? Unsaved changes to the current project will be lost.`))
      return;
    try {
      S.projectId = id;
      _proj_deserialise(entry, () => {
        S.projectId = id;
        _flashBanner(`✓ Loaded "${entry.name}"`, 'vis');
        closeDlg('dlg-projects');
      });
    } catch (err) {
      console.error('Project load error:', err);
      alert('Load failed: ' + err.message);
    }
  }

  function _proj_delete(id) {
    const list = _proj_list();
    const entry = list.find((p) => p.id === id);
    if (!entry) return;
    if (!confirm(`Delete "${entry.name}"? This cannot be undone.`)) return;
    _proj_listSet(list.filter((p) => p.id !== id));
    if (S.projectId === id) S.projectId = null;
    _proj_renderList();
  }

  // ── Export / Import ───────────────────────────────────────────────
  function _proj_export() {
    const snap = _proj_serialise();
    const name = (S.siteName || 'fluidstack-project').replace(/[^a-z0-9\-_]/gi, '_');
    snap.name = S.siteName || 'Untitled Project';
    snap.exportedAt = Date.now();
    snap._v = 1;
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name + '.fsp';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    _flashBanner(`✓ Exported "${snap.name}.fsp" — share this file with your team`, 'vis');
  }

  function _proj_import(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const snap = JSON.parse(e.target.result);
        if (!snap._v) throw new Error('Not a valid .fsp file');
        const name = snap.name || file.name.replace('.fsp', '');
        if (!confirm(`Import "${name}"? This will replace the current canvas.`)) return;
        S.siteName = name;
        S.projectId = null; // treat as new project
        document.getElementById('proj-name-input').value = name;
        _proj_deserialise(snap, () => {
          _flashBanner(`✓ Imported "${name}" — save it to keep it in your browser`, 'vis');
          closeDlg('dlg-projects');
        });
      } catch (err) {
        alert('Could not import: ' + err.message);
      }
    };
    reader.readAsText(file);
    input.value = ''; // reset so same file can be re-selected
  }

  // ── UI ────────────────────────────────────────────────────────────
  function openProjectManager() {
    document.getElementById('proj-name-input').value = S.siteName || '';
    _proj_renderList();
    showDlg('dlg-projects');
  }

  function _proj_renderList() {
    const el = document.getElementById('proj-list');
    if (!el) return;
    const list = _proj_list();
    if (!list.length) {
      el.innerHTML =
        '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:11px">No saved projects yet — click Save to save the current canvas.</div>';
      return;
    }
    el.innerHTML = list
      .map((p) => {
        const d = new Date(p.savedAt || p.exportedAt || 0);
        const ts = d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        const isCurrent = p.id === S.projectId;
        return `<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:5px;
      margin-bottom:4px;background:${isCurrent ? 'rgba(var(--acc-rgb,37,99,235),0.07)' : 'var(--bg2)'};
      border:1px solid ${isCurrent ? 'var(--acc)' : 'var(--bdr)'}">
      ${p.thumb ? `<img src="${p.thumb}" style="width:60px;height:40px;object-fit:cover;border-radius:3px;border:1px solid var(--bdr);flex-shrink:0">` : '<div style="width:60px;height:40px;background:var(--bg3);border-radius:3px;flex-shrink:0"></div>'}
      <div style="flex:1;min-width:0">
        <div style="font-size:11px;font-weight:700;color:${isCurrent ? 'var(--acc)' : 'var(--txt)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name || 'Untitled')}${isCurrent ? ' <span style="font-size:9px;color:var(--acc);font-weight:400">(current)</span>' : ''}</div>
        <div style="font-size:9px;color:var(--txt2)">${ts} · ${p.phases?.length || 0} phase${(p.phases?.length || 0) !== 1 ? 's' : ''} · ${p.placements?.length || 0} DCs</div>
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0">
        ${!isCurrent ? `<button class="btn" style="font-size:9px;padding:3px 8px" onclick="_proj_load('${p.id}')">Load</button>` : ''}
        <button class="btn danger" style="font-size:9px;padding:3px 8px" onclick="_proj_delete('${p.id}')">&#215;</button>
      </div>
    </div>`;
      })
      .join('');
  }

  function _syncProjectNameDisplay() {
    const el = document.getElementById('project-name-display');
    if (el) el.textContent = S.siteName || 'Untitled Project';
    // Also update the modal input if it's open
    const inp = document.getElementById('proj-name-input');
    if (inp && document.getElementById('dlg-projects')?.classList.contains('vis'))
      inp.value = S.siteName || '';
  }

  // ── Auto-save wiring ──────────────────────────────────────────────
  // Patch pushUndo to also schedule auto-save
  // pushUndo extended for auto-save (merged — no monkey-patch needed)

  // ── Restore auto-save on load ─────────────────────────────────────
  function _proj_checkAutoSave() {
    try {
      const raw = localStorage.getItem(_AUTOSAVE_KEY);
      if (!raw) return;
      const snap = JSON.parse(raw);
      if (!snap._autoSaveTime) return;
      const ago = Math.round((Date.now() - snap._autoSaveTime) / 1000 / 60);
      if (ago > 60 * 24 * 7) return; // older than a week, ignore
      const label = snap.name || 'a previous session';
      const agoStr = ago < 60 ? `${ago} min ago` : `${Math.round(ago / 60)} hr ago`;
      if (confirm(`Restore auto-saved project "${label}" (${agoStr})?`)) {
        S.siteName = snap.name || '';
        S.projectId = snap.projectId || null;
        document.getElementById('proj-name-input').value = S.siteName;
        _proj_deserialise(snap, () => {
          _flashBanner(`✓ Restored auto-save from ${agoStr}`, 'vis');
        });
      }
    } catch (e) {}
  }

  // Sync site code input on init
  setTimeout(() => {
    const sci = document.getElementById('site-code-input');
    if (sci) sci.value = S.siteCode || '';
  }, 200);
  renderLayers();
  renderPhaseList();
  updateCalibUI();
  updateResults();
  draw();
  renderContourList();
}
function undo() {
  if (!_undoStack.length) return;
  _redoStack.push(_snapshot());
  _applySnap(_undoStack.pop());
}
function redo() {
  if (!_redoStack.length) return;
  _undoStack.push(_snapshot());
  _applySnap(_redoStack.pop());
}

// ═══ STATE ═══════════════════════════════════════════════════

const S = {
  zoom: 1,
  panX: 0,
  panY: 0,
  worldAngle: 0,
  img: null,
  imgW: 0,
  imgH: 0,
  scale: null,
  calibPts: [],
  calibFt: null,
  mode: 'select',
  drawMode: 'polygon',
  activeLayerId: null,
  selLayerId: null,
  curPoly: [],
  curPt: null,
  pendingLine: [],
  mouseW: { x: 0, y: 0 },
  snapEnabled: true,
  snapPt: null,
  calibSnap: false, // edge-snap state
  layers: [],
  envelope: null,
  envWIP: [],
  dims: [],
  dimWIP: null,
  showDims: true,
  spaceDown: false,
  shiftDown: false,
  isPanning: false,
  panAnchor: null,
  // DC placements
  phases: [],
  placements: [],
  selBldgIdx: null,
  // Substations
  substations: [],
  selSubIdx: null,
  poi: null,
  // MV duct bank routes (MPG §5/§6)
  mvRoutes: [],
  mvWidthFt: 50,
  // Laydown vertex editing
  dragLaydownVtx: null,
  hovLaydownVtx: null, // {ldIdx, vtxIdx}
  // Constraint polygon vertex editing
  editLayerId: null, // layer currently being vertex-edited
  selPolyInfo: null, // {polyIdx, isCL} -- selected shape within edit layer
  dragPolyVtx: null, // {polyIdx, isCL, vtxIdx} -- vertex being dragged
  hovPolyVtx: null, // same shape -- vertex under cursor
  // Supporting infrastructure (MPG §7/§8)
  ponds: [], // [{id,x,y,pw,ph,acFt,lFt,wFt,conflict,cReasons}]
  // Lock flags (L key toggles; locked elements survive auto-place and can't be dragged)
  // Applied to individual items via item.locked = true
  laydowns: [], // [{id,phaseId,phLabel,vertices,acFt,conflict,cReasons}] -- phasing plan elements
  // Topography
  elevPts: [], // [{id,x,y,elev}] spot elevation points
  contourLines: [], // [{id,elev,pts:[{x,y}]}] drawn contour polylines
  showTopo: false,
  ffeOverride: {}, // {placementId: ffe_ft} user-set finished floor elevations
  // Natural Hazards — Flood
  activeFloodScenario: 'none', // 'none'|'100yr'|'500yr'
  floodBFE_100: null,
  floodBFE_500: null,
  floodFreeboard: 2,
  fmGlobal: 'tbd', // 'yes'|'no'|'tbd' — FM Global involvement (required for insured sites)
  fireWaterStrategy: null, // 'loop'|'per-dc' — fire water strategy
  // Unified drag
  drag: null, // {type:'dc'|'sub', idx, offX, offY}
  // Envelope vertex editing
  dragEnvVtx: null,
  hovEnvVtx: null,
  // Site conditions (MPG §3/§4)
  windDirDeg: null, // prevailing wind FROM direction
  windRosePos: null, // {x,y} world coords; null = top-right auto position
  showWindRose: true, // visibility toggle in degrees (0=N, 90=E, 180=S, 270=W)
  placeSetbackFt: 0, //  security setback from property line (0 = off; set to 120 for FM Global)
  editPhId: null,
  projectId: null, // unique id for this project save slot
  docSuggestions: [], // [{id,type,priority,title,evidence,source,currentValue,suggestedValue,actionType,actionData,status}]
  imgData: null, // base64 image data for project save/restore
  // Image display
  imgBW: false,
  imgOpacity: 1,
  imgVisible: true,
  // Site info
  siteName: '',
  siteCode: '',
  rfsDate: '',
  ntpDate: '',
  rfsDate: '',
  ntpDate: '', // 3-letter airport/site code e.g. TUL, IND, HRL
  bldgOvr: { mt: {}, ks: {} },
  _dcParamTmpl: 'mt', // building parameter overrides
  eqOvr: { mt: {}, ks: {} }, // equipment parameter overrides
  siteHazards: { rc: 'II', sc: 'Default' },
  zoningProfile: null,
  _zoningLoading: false,
  geoRef: null, // {a:{lat,lon,wx,wy}, b:{lat,lon,wx,wy}} — geo-reference for KMZ import
  // Entrance markers
  entrances: [],
  // Dev area
  envelopeConstraintExclusions: [],
  showDevArea: true,
  // Align guides (drawn during drag)
  alignGuides: [],
  // Misc
  selElevIdx: null,
  _pendingContour: null,
  _pendingLayerSpec: null,
};
let aiPending = [];

// ═══ CANVAS ══════════════════════════════════════════════════

const carea = document.getElementById('carea');
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
// DPR support: canvas backing store = physical pixels so it's sharp on all displays.
// All pan/zoom/world coords stay in CSS pixels; we scale the ctx at draw time.
let _dpr = window.devicePixelRatio || 1;
function resize() {
  _dpr = window.devicePixelRatio || 1;
  const w = carea.clientWidth,
    h = carea.clientHeight;
  cv.width = Math.round(w * _dpr);
  cv.height = Math.round(h * _dpr);
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  draw();
}
window.addEventListener('resize', resize);
// s2w/cxy work in CSS pixels throughout; _dpr factored into draw transform only
const s2w = (sx, sy) => {
  // Screen pixel → world coords, accounting for worldAngle rotation around canvas center
  const wx0 = (sx - S.panX) / S.zoom,
    wy0 = (sy - S.panY) / S.zoom;
  if (!S.worldAngle) return { x: wx0, y: wy0 };
  const W = cv.clientWidth,
    H = cv.clientHeight;
  const pcx = (W / 2 - S.panX) / S.zoom,
    pcy = (H / 2 - S.panY) / S.zoom;
  const ang = (S.worldAngle * Math.PI) / 180;
  const cos = Math.cos(-ang),
    sin = Math.sin(-ang);
  const dx = wx0 - pcx,
    dy = wy0 - pcy;
  return { x: pcx + cos * dx - sin * dy, y: pcy + sin * dx + cos * dy };
};
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function cxy(e) {
  const r = cv.getBoundingClientRect();
  return { sx: e.clientX - r.left, sy: e.clientY - r.top };
}

// ═══ SIZING ══════════════════════════════════════════════════

// Returns IT MW/hall for a given XPU + template combo (Kanso has different density)
function getIT(xpuId, template) {
  const x = XPUS.find((v) => v.id === xpuId) || XPUS[2];
  return template === 'Kanso' && x.itKanso != null ? x.itKanso : x.it;
}

function getDims(xpuId, template, nHalls) {
  if (!nHalls) return { dcW: null, dcL: null, hallZones: null, block: null };
  if (template === 'Kanso') {
    const svc = bldgGet('Kanso', 'serviceBlock') || 135;
    const dh1 = bldgGet('Kanso', 'dh1') || 379;
    const dhn = bldgGet('Kanso', 'dhn') || 329;
    const hallZones = dh1 + Math.max(0, nHalls - 1) * dhn;
    return {
      dcW: bldgGet('Kanso', 'depth') || 329.75,
      dcL: svc + hallZones,
      hallZones,
      block: svc,
      blockLabel: 'service',
    };
  }
  const p = bldgGet('Model T', 'pitch') || 25;
  const xpu = XPUS.find((x) => x.id === xpuId) || XPUS[0];
  const isVR = xpu.variant === 'vr';
  const hallZone = (isVR ? 18 : 17) * p + 2;
  const block = (isVR ? 9 : 11) * p;
  const dcW = bldgGet('Model T', 'depth') || 162;
  return {
    dcW,
    dcL: nHalls * hallZone + block,
    hallZones: nHalls * hallZone,
    block,
    blockLabel: 'core',
  };
}
function getSiteDims(dims, sb, template) {
  if (template === 'Kanso' && dims.dcL) {
    // Kanso E-W: ringRoad + parking(W side) + DC + eShortSbk + ringRoad
    const rr = bldgGet('Kanso', 'ringRoad') || 34;
    const park = bldgGet('Kanso', 'parkingW') || 75;
    const eSbk = bldgGet('Kanso', 'eShortSbk') || 26;
    // Kanso N-S: ringRoad + mechYard + internalRoad + eydN + DC + eydS + ringRoad
    const myd = bldgGet('Kanso', 'mydDepth') || 178;
    const ir = bldgGet('Kanso', 'internalRoad') || 30;
    const eydN = bldgGet('Kanso', 'eydN') || 47.5;
    const eydS = bldgGet('Kanso', 'eydS') || 100;
    return { sw: 2 * rr + myd + ir + eydN + dims.dcW + eydS, sl: rr + park + dims.dcL + eSbk + rr };
  }
  if (!sb) return { sw: dims.dcW || 0, sl: dims.dcL || 0 }; // guard: unknown template
  return {
    sw: dims.dcW + 2 * (sb.ls + sb.rr + sb.my),
    sl: dims.dcL ? dims.dcL + 2 * (sb.ss + sb.rr) : null,
  };
}

// Formula from dc_sizing_calculator_V2: itLoad = (grossMW / pue) * oversub
// oversub=1.0 is standard AI training. oversub>1 = more halls committed per gross MW.
function calcTranche(grossMW, pue, osub, itPerHall) {
  const itLoad = (grossMW / pue) * osub;
  // ceil: always build enough halls to meet or exceed the gross MW target.
  // Stranding only occurs from explicit dcCountOverride / maxDH overrides.
  const halls = itPerHall > 0 ? Math.max(1, Math.ceil(itLoad / itPerHall)) : 1;
  return { itLoad, halls };
}

// Returns per-DC hall counts using balanced distribution from calculator:
// 5 halls, 2 DCs -> DC1=3halls, DC2=2halls (not both 2.5)
function phaseCalc(ph) {
  if (!ph) return { nDCs: 0, dcList: [], grossMW: 0 };
  const it = getIT(ph.xpuId, ph.template);
  // Default osub to 1 if not set — prevents NaN halls on new phases
  const osub = ph.osub != null && ph.osub > 0 ? ph.osub : 1;
  const { itLoad, halls } = calcTranche(ph.grossMW, ph.pue, osub, it);
  const maxDH = ph.maxDH && ph.maxDH >= 1 && ph.maxDH <= 4 ? ph.maxDH : MAXH;
  const nDCs =
    ph.dcCountOverride && ph.dcCountOverride >= 1 ? ph.dcCountOverride : Math.ceil(halls / maxDH);
  const base = Math.floor(halls / nDCs);
  const extra = halls % nDCs;
  const sb = SB[ph.template];
  const dcOvrs = ph.dcOvrs || [];
  const dcList = [];
  for (let i = 0; i < nDCs; i++) {
    const ovr = dcOvrs[i] || {};
    // Per-DC XPU override
    const dcXpuId = ovr.xpuOvr || ph.xpuId;
    const dcIt = getIT(dcXpuId, ph.template);
    const dcPue = ovr.pueOvr || ph.pue;
    const dcOsub = ovr.osubOvr || ph.osub;
    // Hall count: hallsOvr > mwOvr-derived > auto
    let rawDH = Math.max(1, i < extra ? base + 1 : base);
    rawDH = Math.min(rawDH, maxDH);
    let dh = rawDH;
    if (ovr.hallsOvr != null) dh = Math.max(1, Math.min(4, ovr.hallsOvr));
    else if (ovr.mwOvr != null) dh = Math.max(1, Math.floor(ovr.mwOvr / (dcPue * dcIt)));
    const dims = getDims(dcXpuId, ph.template, dh);
    const site = getSiteDims(dims, sb, ph.template);
    const grossMWDC = Math.round(dh * dcIt * dcPue);
    const itMWDC = Math.round(dh * dcIt);
    // Site code label: siteCode+sequential 101... (global across all phases)
    const sc = (S.siteCode || '').trim();
    // Count DCs in phases before this one (using phaseCalc would be recursive, so count via dcCountOverride)
    const phIdx = S.phases ? S.phases.indexOf(ph) : -1;
    const priorDCs =
      phIdx > 0
        ? (S.phases || []).slice(0, phIdx).reduce((s, p) => {
            const n =
              p.dcCountOverride ||
              Math.ceil(
                Math.max(
                  1,
                  Math.round(((p.grossMW / p.pue) * p.osub) / (getIT(p.xpuId, p.template) || 1)),
                ) / Math.max(1, p.maxDH || 4),
              );
            return s + n;
          }, 0)
        : 0;
    const seqNum = 101 + priorDCs + dcList.length;
    const label = sc
      ? `${sc}${String(seqNum).padStart(3, '0')}`
      : `DC-${String(seqNum).padStart(3, '0')}`;
    dcList.push({
      dcNum: i + 1,
      dh,
      grossMW: grossMWDC,
      itMW: itMWDC,
      dims,
      site,
      sb,
      pue: dcPue,
      osub: dcOsub,
      xpuId: dcXpuId,
      mwOvr: ovr.mwOvr,
      hallsOvr: ovr.hallsOvr,
      pueOvr: ovr.pueOvr,
      osubOvr: ovr.osubOvr,
      xpuOvr: ovr.xpuOvr,
      label,
    });
  }
  const deliveredMW = dcList.reduce((s, d) => s + d.grossMW, 0);
  const deliveredIT = dcList.reduce((s, d) => s + d.itMW, 0);
  const deliveredHalls = dcList.reduce((s, d) => s + d.dh, 0);
  const strandedMW = Math.max(0, Math.round(ph.grossMW - deliveredMW));
  const strandedHalls = Math.max(0, halls - deliveredHalls);
  return {
    itLoad,
    halls,
    nDCs,
    dcList,
    deliveredMW,
    deliveredIT,
    deliveredHalls,
    strandedMW,
    strandedHalls,
  };
}

// True if two axis-aligned rectangles physically intersect (touching edges = no overlap)
function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// ═══ MPG §4: PLACEMENT VALIDATION ════════════════════════════

// Point-to-segment distance
function ptSegDist(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

// Minimum distance from rectangle corners to the nearest polygon edge.
// Used for property-line setback check.
// Encroachment depth in feet: how far the deepest corner of the building has
// penetrated inside a polygon. Returns 0 if no corner is inside.
function buildingEncroachFt(bx, by, bw, bh, poly) {
  if (!S.scale) return 0;
  const corners = [
    { x: bx, y: by },
    { x: bx + bw, y: by },
    { x: bx + bw, y: by + bh },
    { x: bx, y: by + bh },
  ];
  let maxDepth = 0;
  for (const c of corners) {
    if (!ptInPoly(c, poly)) continue;
    let minEdgeDist = Infinity;
    for (let i = 0; i < poly.length; i++) {
      minEdgeDist = Math.min(minEdgeDist, ptSegDist(c, poly[i], poly[(i + 1) % poly.length]));
    }
    maxDepth = Math.max(maxDepth, minEdgeDist);
  }
  return maxDepth / S.scale;
}

function minCornerToPolyDist(x, y, pw, ph, poly) {
  const corners = [
    { x, y },
    { x: x + pw, y },
    { x: x + pw, y: y + ph },
    { x, y: y + ph },
  ];
  let minD = Infinity;
  for (const c of corners) {
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      minD = Math.min(minD, ptSegDist(c, poly[i], poly[j]));
    }
  }
  return minD;
}

// Does a polyline (array of points) cross or touch a rectangle?
// Used for contour line terrain scoring.
function polylineCrossesRect(pts, x, y, w, h) {
  if (!pts || pts.length < 2) return false;
  const c = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  const re = [
    [c[0], c[1]],
    [c[1], c[2]],
    [c[2], c[3]],
    [c[3], c[0]],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1];
    for (const [e1, e2] of re) if (segsX(a, b, e1, e2)) return true;
    if (a.x >= x && a.x <= x + w && a.y >= y && a.y <= y + h) return true;
  }
  return false;
}

// ── Polygon-intersection area (Sutherland-Hodgman) ──────────
// Used to compute exact overlap acres between a building rectangle and constraint polygons.

function _isLeft(ax, ay, bx, by, px, py) {
  return (bx - ax) * (py - ay) - (by - ay) * (px - ax) >= 0;
}
function _lineInt(p1, p2, p3, p4) {
  const d1x = p2.x - p1.x,
    d1y = p2.y - p1.y,
    d2x = p4.x - p3.x,
    d2y = p4.y - p3.y;
  const d = d1x * d2y - d1y * d2x;
  if (Math.abs(d) < 1e-10) return { ...p1 };
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / d;
  return { x: p1.x + t * d1x, y: p1.y + t * d1y };
}
// Clips 'subject' polygon against 'clipRect' (convex, CCW in screen coords).
function suthHodgClip(subject, clipRect) {
  let out = [...subject];
  for (let i = 0; i < clipRect.length; i++) {
    if (!out.length) return [];
    const inp = [...out];
    out = [];
    const a = clipRect[i],
      b = clipRect[(i + 1) % clipRect.length];
    for (let j = 0; j < inp.length; j++) {
      const curr = inp[j],
        prev = inp[(j - 1 + inp.length) % inp.length];
      const cIn = _isLeft(a.x, a.y, b.x, b.y, curr.x, curr.y);
      const pIn = _isLeft(a.x, a.y, b.x, b.y, prev.x, prev.y);
      if (cIn) {
        if (!pIn) out.push(_lineInt(prev, curr, a, b));
        out.push(curr);
      } else if (pIn) out.push(_lineInt(prev, curr, a, b));
    }
  }
  return out;
}
// Returns intersection area of a rectangle with a polygon, in acres.
// Fast path: returns 0 immediately if rectPolyHit fails.
function rectPolyIntersectAcres(rx, ry, rw, rh, poly) {
  if (!S.scale || !poly || poly.length < 3) return 0;
  if (!rectPolyHit(rx, ry, rw, rh, poly)) return 0;
  const rect = [
    { x: rx, y: ry },
    { x: rx + rw, y: ry },
    { x: rx + rw, y: ry + rh },
    { x: rx, y: ry + rh },
  ];
  const clipped = suthHodgClip(poly, rect);
  if (clipped.length < 3) return 0;
  return polyArea(clipped) / (S.scale * S.scale * 43560);
}

// ── Constraint scoring (MPG §3 priority order) ───────────────
// Score = weighted sum of overlap acres. Priority multipliers:
//   Gas 500 ft proximity: ×3 (highest -- MPG: no structure over pipeline)
//   Wetland / floodplain direct overlap: ×2
//   Other constraint direct overlap: ×1
//   Contour crossings: ×0.01 (flatter terrain preferred, but low weight)
// Lower score = better position. Score 0 = fully clean site.

// MPG Appendix C permit types and durations by constraint category.
// Used to tell the engineer exactly what permit path a building position triggers.
const MPG_PERMIT = {
  // FEMA flood zones
  flood_floodway: {
    trigger: 'CLOMR + FEMA Floodway Permit',
    phase1block: true,
    lever:
      'Layout shift out of floodway is the only practical lever. No fill in floodway without no-rise certification. Site redesign almost always required.',
    detail:
      'Most restrictive FEMA zone. No fill or structures permitted in floodway per 44 CFR §60.3. CLOMR required before any grading — 9-18 months. Site redesign almost always required to avoid.',
  },
  flood_ae: {
    trigger: 'CLOMR / LOMA (Section 404 if wetland)',
    phase1block: true,
    lever:
      'CLOMR with balanced cut/fill for compensatory storage (no net rise). Raise FFE to BFE + 2 ft min (3 ft if FM Global). Set finished floor of MV pullboxes above BFE + 1 ft. Initiate CLOMR at start of Phase 1 design.',
    detail:
      'BFE defined — FFE must equal BFE + 2 ft min (3 ft if FM Global). CLOMR required if fill raises BFE. Compensatory storage (no net rise) required. Start CLOMR immediately — 6-12 months.',
  },
  flood_a: {
    trigger: 'CLOMR + Hydrologic Study',
    phase1block: true,
    detail:
      'BFE not defined — licensed EOR must determine BFE before FFE can be set. CLOMR likely required. 9-18 months if study + CLOMR needed. Phase 1 risk.',
  },
  flood_x500: {
    trigger: 'FM Global DS 1-40 Compliance',
    phase1block: false,
    detail:
      'IBC only requires 100-yr compliance, but FM Global mandates 500-yr BFE + freeboard. Obtain 500-yr BFE from USGS or licensed study. FFE = 500-yr BFE + 3 ft freeboard.',
  },
  flood_ve: {
    trigger: 'CLOMR + Coastal Construction Permit',
    phase1block: true,
    detail:
      'Coastal V-zone with wave action. IBC and ASCE 24 require elevated construction on open foundation. Break-away walls below BFE. Almost never viable for data center use.',
  },
  floodplain: {
    trigger: 'CLOMR',
    phase1block: true,
    detail:
      'FEMA flood zone unknown — confirm zone from FIRM panel. If AE/Floodway: CLOMR required. FFE = BFE + 2-3 ft freeboard. Keep off Phase 1 critical path.',
  },
  // Transmission lines by voltage
  line_500kv: {
    trigger: 'EMF Setback — 250 ft (500 kV)',
    phase1block: false,
    detail:
      '250 ft EMF setback from conductor centerline. Undergrounding a 500 kV line is cost-prohibitive — layout must avoid. Coordinate with utility operator for exact conductor position.',
  },
  line_345kv: {
    trigger: 'EMF Setback — 200 ft (345 kV)',
    phase1block: false,
    lever:
      'Maintain 200 ft layout setback (preferred). If infeasible: transmission line relocation agreement with utility (12-24 months), or underground (feasible at 345 kV, ~$3-6M/mile). MV crossing: 90° crossing with shielded cable, operator permit.',
    detail:
      '200 ft EMF setback from conductor centerline. Undergrounding possible but expensive — evaluate reroute first. Transmission line relocation agreement with utility: 12-24 months.',
  },
  line_230kv: {
    trigger: 'EMF Setback — 150 ft (230 kV)',
    phase1block: false,
    detail:
      '150 ft EMF setback. Undergrounding at 230 kV is feasible but costly ($2-5M/mile). Evaluate reroute vs undergrounding vs layout shift.',
  },
  line_138kv: {
    trigger: 'EMF Setback — 100 ft (138 kV)',
    phase1block: false,
    lever:
      'Maintain 100 ft setback via layout shift. If relocation required: operator agreement (~$1-3M/mile underground, or negotiate aerial relocation). MV crossing at 90° with operator permit.',
    detail:
      '100 ft EMF setback. Undergrounding at 138 kV is common for urban/suburban sites ($1-3M/mile). Include in Phase 1 diligence if layout requires it.',
  },
  line_115kv: {
    trigger: 'EMF Setback — 100 ft (115 kV)',
    phase1block: false,
    detail:
      '100 ft EMF setback. Similar to 138 kV. Undergrounding feasible. Confirm actual conductor sag with utility operator.',
  },
  line_69kv: {
    trigger: 'EMF Setback — 50 ft (69 kV)',
    phase1block: false,
    detail:
      '50 ft EMF setback. Often manageable with layout adjustment. Undergrounding at 69 kV is routine in urban areas ($500K-1.5M/mile).',
  },
  line_dist: {
    trigger: 'Distribution Line Clearance',
    phase1block: false,
    detail:
      '25 ft minimum clearance from distribution lines (<69 kV). Relocation by utility company — typically 60-90 days and lower cost than transmission relocation.',
  },
  corridor: {
    trigger: 'EMF / Transmission ROW',
    phase1block: false,
    detail:
      'EMF setback unknown — identify voltage from utility or county GIS. Default 150 ft setback applies until voltage confirmed.',
  },
  // Gas pipelines by pressure
  gas_hp: {
    trigger: 'ASME B31.8 Blast Radius — site-specific study required',
    phase1block: true,
    lever:
      'Layout shift away from blast radius (preferred). If MV must cross: aerial trestle above blast zone. Buried DC siting: hard block — no occupied structure, BESS, or generator within blast radius per .',
    detail:
      'MAOP >250 PSI. Blast radius must be calculated by qualified pipeline engineer per ASME B31.8 and PHMSA §192. Hard block — no occupied structure, BESS, or generator within blast radius. Confirm MAOP and pipeline diameter with operator ASAP.',
  },
  gas_ip: {
    trigger: 'ASME B31.8 — 100 ft setback (60-250 PSI)',
    phase1block: true,
    lever:
      'Shift layout to maintain 100 ft setback. MV crossing: aerial trestle preferred; otherwise steel-cased bore with written operator consent. No parallel MV within blast radius.',
    detail:
      '100 ft setback from centerline for all occupied structures. Hard block. Operator excavation notice (811) required within 25 ft. No parallel underground MV within blast radius — use aerial riser.',
  },
  gas_lp: {
    trigger: 'ASME B31.8 — 50 ft setback (<60 PSI)',
    phase1block: true,
    lever:
      'Maintain 50 ft setback. MV crossing: aerial trestle or steel-cased bore with operator permit. Lower risk than HP/IP but same procedural requirements.',
    detail:
      '50 ft setback from centerline. Lower pressure but still a hard block. Operator permission required before any excavation. Confirm pressure classification with utility operator.',
  },
  pipeline_gas: {
    trigger: 'Gas Pipeline — MAOP unknown, use 100 ft default',
    phase1block: true,
    lever:
      'Determine MAOP immediately from pipeline operator. Primary MV lever: aerial trestle above and clear of blast radius. Confirm pressure class before finalizing any MV routing.',
    detail:
      'MAOP unknown — apply 100 ft default setback. Confirm actual MAOP with pipeline operator immediately. Hard block in all cases.',
  },
  // Water & sewer
  water_trans: {
    trigger: 'Transmission Main Separation Agreement',
    phase1block: false,
    detail:
      '>24 in main: utility agreement required. Min 50 ft from building foundation. HDD for any road or pad crossing. Engineer-of-record coordination with water authority.',
  },
  water_dist: {
    trigger: 'Distribution Main Separation',
    phase1block: false,
    detail:
      'Standard 20 ft separation from building. Cased bore or HDD at crossings. Confirm tap location and service point with utility.',
  },
  sewer_force: {
    trigger: 'Force Main Separation (pressurized)',
    phase1block: false,
    detail:
      'Pressurized sewer — 25 ft separation. Risk of blowout at fittings. Encasement required at crossings. Coordinate with municipality before any grading.',
  },
  pipeline_water: {
    trigger: 'Water/Sewer Separation',
    phase1block: false,
    detail:
      'Utility separation agreement required. HDD or cased bore at crossings. Confirm size and pressure with utility.',
  },
  // Wetlands
  wetland_jd: {
    trigger: 'Section 404/401 — Approved JD confirmed',
    phase1block: true,
    lever:
      'Avoid all impact (layout shift). If avoidance infeasible: NWP 39/57 for impacts <0.5 ac and <300 LF (60-90 days). Compensatory mitigation via USACE-approved mitigation bank. MV: HDD under wetland boundary.',
    detail:
      'USACE Approved JD confirms Corps jurisdiction. NWP 39/57 if impact <0.5 ac and <300 LF — 60-90 days. Individual Permit if larger — 12-18 months. Mitigation banking required. Phase 1 must be on upland. Approved JD is binding on Corps for 5 years.',
  },
  wetland_pjd: {
    trigger: 'Section 404/401 — Preliminary JD (treat as jurisdictional)',
    phase1block: true,
    detail:
      'Preliminary JD: Corps acknowledges potential jurisdiction but waives right to make definitive determination. Treat as jurisdictional for planning — avoidance preferred. Applicant takes on risk. Upgrade to Approved JD before permit application.',
  },
  wetland_nwi: {
    trigger: 'Section 404/401 — JD Required (NWI is NOT a JD)',
    phase1block: true,
    lever:
      'Get Approved JD before any design commitment. Do not route MV or site buildings in NWI-mapped areas until JD confirms or denies jurisdiction.',
    detail:
      'NWI (USFWS National Wetland Inventory) maps potential wetlands via aerial imagery — it is NOT a jurisdictional determination. A field delineation and USACE JD is required before design. Until JD is complete, treat as jurisdictional. Budget 60-120 days for field delineation + Approved JD. On Phase 1 critical path.',
  },
  wetland_nonjd: {
    trigger: 'State Wetland Regulation (no federal Section 404)',
    phase1block: false,
    detail:
      'USACE has determined this wetland is NOT subject to Section 404. However, many states have independent wetland programs (e.g., NJ NJDEP, NY DEC, CA RWQCB) that may regulate non-jurisdictional wetlands. Confirm state program applicability with Civil EOR. Generally not a Phase 1 federal blocker but verify state law.',
  },
  wetland_stream: {
    trigger: 'Section 404/401 + Ordinary High Water Mark + State Buffer',
    phase1block: true,
    detail:
      'Streams with ordinary high water mark are jurisdictional Waters of the US. Section 404 applies for any in-channel work or impact below OHWM. Riparian buffer setback is typically 50-200 ft depending on state — state ordinance often more restrictive than federal. No grading within buffer without permit.',
  },
  wetland: {
    trigger: 'Section 404/401 — type and jurisdiction unconfirmed',
    phase1block: true,
    lever:
      'Avoidance preferred. Field delineation first. If impacts unavoidable: NWP 39 (structures) or NWP 57 (MV/utilities). Compensatory mitigation via mitigation bank. MV: HDD below Ordinary High Water Mark.',
    detail:
      'Treat as jurisdictional until confirmed otherwise by USACE JD. Field delineation by licensed wetland biologist required. NWP: 60-90 days | Individual Permit: 12-18 months if impacts exceed NWP thresholds.',
  },
  // Roads & Rail
  road_row: {
    trigger: 'DOT / ROW Access Permit',
    phase1block: false,
    detail:
      'Driveway permit from DOT or county — 30-90 days. TIS if >100 peak-hour trips. Turn lane, signal, or decel lane may be required. Utility crossing under road requires cased bore.',
  },
  railroad: {
    trigger: 'Railroad Operator Agreement',
    phase1block: false,
    lever:
      'MV crossing: apply for Class 1 or short-line PUC crossing permit (6-12 months). Steel casing 4 ft below base of rail. Submit crossing application with construction drawings at start of design — do not wait for NTP. Insurance and flagging required for any construction within 25 ft.',
    detail:
      'Active railroad: operator agreement 90-180 days. Flagging and insurance during construction within 50 ft. Vibration isolation for buildings within 200 ft of active main line.',
  },
  railroad_abandon: {
    trigger: 'Abandoned Rail Easement',
    phase1block: false,
    detail:
      'Confirm easement status and holder. Rails-to-trails conversion may limit grading. Title search required. Lower complexity than active railroad but easement must be addressed.',
  },
  // Other
  easement: {
    trigger: 'Easement Holder Consent',
    phase1block: false,
    detail:
      'Written consent from holder before grading. Record encroachment agreement and title insurance. No-build zone unless holder agrees. Deed restriction review required.',
  },
  setback: {
    trigger: 'Regulatory Setback',
    phase1block: false,
    detail:
      'AHJ compliance required. Confirm whether regulatory (enforceable) or voluntary. Variance process if relief needed — 60-120 days.',
  },
  well_buf: {
    trigger: 'Well Setback',
    phase1block: false,
    detail:
      'State-specific setback, typically 100-200 ft for potable wells. May require decommissioning of abandoned wells (Phase 1 ESA scope item).',
  },
  tower_buf: {
    trigger: 'Tower / FAA Setback',
    phase1block: false,
    detail:
      'FAA Part 77 analysis if within 3 miles of airport. Guyed tower collapse zone = 100% of tower height in all directions.',
  },
  cemetery_buf: {
    trigger: 'Section 106 NHPA',
    phase1block: false,
    detail:
      'Section 106 review if federal nexus — 30 days to 18 months. Phase I archaeological survey likely required. Avoidance is the only practical path.',
  },
  archaeological: {
    trigger: 'Section 106 NHPA / SHPO Coordination',
    phase1block: true,
    lever:
      'Phase I survey before any ground disturbance. If resources found: Phase II evaluation, possible Phase III mitigation. Route MV and buildings to avoid documented resource boundaries. No substitution for field survey.',
    detail:
      'Phase I archaeological survey required before any ground disturbance. If resources identified: Phase II evaluation, possibly Phase III mitigation — 6-24+ months. Federal nexus triggers Section 106. State may require SHPO concurrence.',
  },
  other: {
    trigger: 'Constraint',
    phase1block: false,
    detail:
      'Review constraint with Civil EOR before finalizing layout. Confirm regulatory status and permit trigger with local AHJ.',
  },
};
// Per-type impact summary: cost, schedule delta, design lever, insurance note
// Used in results panel constraint cards and report sections
const CONSTRAINT_IMPACT = {
  flood_floodway: {
    cost: 'Site redesign or rejection — $2M–$10M+ scope change if layout must avoid floodway',
    schedule: '9–18 mo for CLOMR + floodway permit; hard Phase 1 block',
    design:
      'FFE above BFE + compensatory storage; shift entire building pad outside floodway boundary',
    insurance:
      'FM Global DS 1-40 requires 500-yr BFE + 3 ft freeboard; floodway often makes FM Global coverage uninsurable without layout change',
  },
  flood_ae: {
    cost: '$200K–$800K for CLOMR study, compensatory storage earthwork, and elevated MEP',
    schedule: '6–12 mo for CLOMR; initiate at SD kickoff — cannot ground-break until issued',
    design:
      'FFE = BFE + 2 ft (3 ft with FM Global). MV pullboxes above BFE + 1 ft. CLOMR balances cut/fill.',
    insurance:
      'FM Global 500-yr compliance required. BFE + 3 ft freeboard minimum. Flood-proofing of ground-floor electrical required.',
  },
  flood_a: {
    cost: '$300K–$1M including hydrologic study to establish BFE before CLOMR can be filed',
    schedule: '9–18 mo; BFE study must precede CLOMR — two sequential permits',
    design: 'EOR must determine BFE before FFE can be set; do not design FFE until study complete',
    insurance: 'Cannot meet FM Global DS 1-40 until BFE is established by licensed study',
  },
  flood_x500: {
    cost: 'Minimal direct permit cost; FFE uplift adds $50K–$200K in slab and grade',
    schedule: 'No permit required; design to 500-yr BFE immediately available from USGS/FEMA',
    design:
      'IBC requires 100-yr compliance only; FM Global mandates 500-yr. Set FFE = 500-yr BFE + 3 ft.',
    insurance: 'FM Global DS 1-40 applies even without regulatory requirement. 500-yr BFE governs.',
  },
  floodplain: {
    cost: '$150K–$500K depending on FEMA zone determination and required earthwork',
    schedule: '60–90 days to confirm FEMA zone from FIRM; CLOMR if in regulated zone',
    design: 'Confirm FEMA zone before committing FFE; treat as AE until FIRM review complete',
    insurance: 'FM Global involvement depends on confirmed zone; treat as AE for planning',
  },
  line_500kv: {
    cost: '$0 direct; 250 ft setback may eliminate 3–5 ac of usable pad area',
    schedule: 'No permit; setback is dimensional. Utility coordination for crossing: 3–6 mo',
    design:
      '250 ft EMF setback from centerline. Generator sets, BESS cannot be placed within setback.',
    insurance:
      'FM Global DS 7-81: high-voltage overhead lines are an exposure — document clearance',
  },
  line_345kv: {
    cost: '$0 direct; 200 ft setback impacts site layout. Undergrounding: $5M–$15M/mile if needed',
    schedule: 'No permit for setback compliance. Reroute/undergrounding: 18–36 mo with utility',
    design: '200 ft setback. MV ductbank cannot parallel 345kV line within setback zone.',
    insurance: 'FM Global documents overhead transmission as an exposure requiring justification',
  },
  line_230kv: {
    cost: '150 ft setback',
    schedule: 'Standard utility coordination',
    design: '150 ft setback; orient DC long axis perpendicular to line',
    insurance: 'FM Global exposure documentation required',
  },
  line_138kv: {
    cost: '100 ft setback',
    schedule: 'Standard',
    design: '100 ft setback',
    insurance: 'Document clearance',
  },
  line_115kv: {
    cost: '100 ft setback',
    schedule: 'Standard',
    design: '100 ft setback',
    insurance: 'Document clearance',
  },
  line_69kv: {
    cost: '50 ft setback',
    schedule: 'Standard',
    design: '50 ft setback',
    insurance: 'Low FM risk',
  },
  line_dist: {
    cost: '25 ft setback',
    schedule: 'Standard',
    design: '25 ft typical',
    insurance: 'Low FM risk',
  },
  corridor: {
    cost: 'Utility coordination $50K–$200K; MV ductbank avoidance re-routing cost',
    schedule: '3–6 mo for utility coordination and easement confirmation',
    design:
      'Confirm voltage before applying setback. Orient buildings to minimize crossing length.',
    insurance: 'Document overhead line clearance per FM Global DS 7-81',
  },
  gas_hp: {
    cost: 'Blast radius study $30K–$80K; no-build zone eliminates buildable area',
    schedule:
      '30–60 days for pipeline operator data; study 60–90 days; hard block if within radius',
    design:
      'No occupied structure, BESS, or generator within blast radius. Calculate PIR using ASME B31.8.',
    insurance:
      'FM Global DS 7-98: high-pressure gas pipelines require documented setback justification. Coverage may be conditioned on blast radius clearance.',
  },
  gas_ip: {
    cost: '100 ft setback; pipeline crossing HDD $150K–$400K',
    schedule: '30–60 days for pipeline operator confirmation; crossing permit 60–90 days',
    design: '100 ft ASME B31.8 setback. HDD crossing if MV ductbank must cross.',
    insurance: 'FM Global review required for pipelines within 200 ft of buildings',
  },
  gas_lp: {
    cost: '50 ft setback',
    schedule: 'Standard coordination',
    design: '50 ft setback',
    insurance: 'Lower FM risk; document clearance',
  },
  pipeline_gas: {
    cost: '100 ft default setback; blast radius study if MAOP unknown',
    schedule: '60–90 days to confirm MAOP with operator; study if MAOP not available',
    design: 'Treat as high-pressure until MAOP confirmed. No buildings within 100 ft minimum.',
    insurance: 'FM Global requires documented setback from any gas pipeline within 200 ft',
  },
  water_trans: {
    cost: '$30K–$100K for separation agreement; tie-in fee if utility extension required',
    schedule: '30–60 days for utility coordination; separation agreement 60–90 days',
    design: '50 ft setback from transmission main. Coordinate with utility on fire water supply.',
    insurance: 'FM Global fire water supply must be verified independently of domestic main',
  },
  water_dist: {
    cost: '20 ft separation',
    schedule: '30 days coordination',
    design: '20 ft separation per AWWA',
    insurance: 'Confirm fire flow capacity',
  },
  sewer_force: {
    cost: '25 ft setback; bypass pumping if disrupted',
    schedule: '30–60 days',
    design: '25 ft setback; no buildings over force main',
    insurance: 'Spill risk documented',
  },
  pipeline_water: {
    cost: '25 ft typical',
    schedule: '30 days',
    design: '25 ft minimum separation',
    insurance: 'Verify fire flow availability',
  },
  wetland_jd: {
    cost: 'Section 404 permit $25K–$75K; mitigation banking $50K–$300K+ per acre of impact',
    schedule: 'Phase 1 critical path. NWP: 60–90 days. Individual Permit: 12–18 months.',
    design:
      'Avoid footprint entirely if possible. Phase 1 must be on upland. JD is binding 5 years.',
    insurance: 'FM Global: wetland areas within 50 ft of building require drainage documentation',
  },
  wetland_pjd: {
    cost: '$15K–$40K for Approved JD upgrade before any permit filing; then same as wetland_jd',
    schedule:
      '60–90 days for Approved JD; then permit timeline begins. Phase 1 risk if on PJD-only parcel.',
    design: 'Upgrade to Approved JD before any design commitment within or adjacent to wetland.',
    insurance: 'Same as approved JD once confirmed jurisdictional',
  },
  wetland_nwi: {
    cost: '$10K–$25K for field delineation + JD; then permit cost if jurisdictional',
    schedule: '60–120 days delineation + JD; Phase 1 risk if field work not started immediately',
    design:
      'Commission field delineation on Day 1 of Phase 1. NWI is screening only, not regulatory.',
    insurance: 'FM Global drainage documentation required regardless of jurisdictional status',
  },
  wetland: {
    cost: '$10K–$75K depending on JD outcome; budget for worst-case jurisdictional path',
    schedule: '60–120 days for field work + JD; treat as Phase 1 critical path',
    design: 'Treat as jurisdictional until confirmed otherwise. No permanent fill before JD.',
    insurance: 'FM Global drainage documentation required',
  },
  wetland_nonjd: {
    cost: 'Minimal — state program review only',
    schedule: '30–60 days state review',
    design: 'No federal 404 required; confirm state program',
    insurance: 'Low FM risk; document drainage',
  },
  wetland_stream: {
    cost: '$50K–$200K for stream crossing permit + in-lieu fee; Section 404/401 + CLOMR if in floodplain',
    schedule: '3–12 months; Phase 1 critical path if crossing required for access or MV',
    design: '100 ft riparian buffer from OHWM. Culvert crossings require Army Corps NWP or IP.',
    insurance: 'FM Global: site drainage to stream requires documented stormwater management',
  },
  road_row: {
    cost: 'Access permit $5K–$30K; traffic impact study $25K–$75K',
    schedule: '30–90 days; TIS may require signals or turn lanes — 6–12 mo for VDOT/TXDOT approval',
    design: '50 ft setback from ROW. Access driveway must be permitted. Confirm sight distance.',
    insurance: 'Low FM risk; access documentation',
  },
  railroad: {
    cost: 'Crossing permit $10K–$50K; flagging $500–$2,000/day during construction near tracks',
    schedule: '60–180 days for railroad crossing permit; railroad owns timeline — plan 6 months',
    design: '50 ft setback. Grade crossing if MV ductbank must cross — budget flagging and permit.',
    insurance: 'FM Global: railroad proximity within 100 ft documented as occupancy exposure',
  },
  easement: {
    cost: 'Encroachment agreement $5K–$25K; buildings cannot be placed over most easements',
    schedule: '30–60 days for easement holder review and recorded agreement',
    design:
      'No permanent structures over utility easements. Roads and grading generally permitted with consent.',
    insurance:
      'Title insurance required; easement limits FM Global coverage if structure encroaches',
  },
  setback: {
    cost: 'Variable — limits buildable pad area, may require DC layout reconfiguration',
    schedule: 'No permit required; compliance is dimensional',
    design:
      'Verify source of setback (zoning, recorded plat, developer agreement). Apply to all structures.',
    insurance:
      'FM Global perimeter security: 120 ft from PL to mechanical/electrical yards minimum',
  },
  well_buf: {
    cost: 'Varies by jurisdiction; design cost to avoid footprint',
    schedule: 'No permit if avoided; state program approval if within setback',
    design:
      'Well setback distance varies by state (50–300 ft). Check drinking water protection zone.',
    insurance: 'FM Global: potable water supply within 300 ft documented as exposure',
  },
  cemetery_buf: {
    cost: 'Avoidance; cultural resources study $15K–$40K if uncertain',
    schedule: '60–120 days for cultural resources survey if required',
    design: 'Avoid footprint; consult SHPO if within 100 ft',
    insurance: 'Low FM risk',
  },
  tower_buf: {
    cost: 'Avoidance',
    schedule: 'FAA 7460 aeronautical study if within 6 mi of airport',
    design: 'FAA height restrictions apply; coordinate before site selection',
    insurance: 'Low FM risk',
  },
  archaeological: {
    cost: 'Phase I/II/III archaeological survey $20K–$200K; National Register consultation if applicable',
    schedule:
      'Phase I: 30–60 days. Phase II: 60–120 days. Section 106: 90+ days if listed/eligible.',
    design:
      'Avoid National Register-listed or eligible areas. SHPO coordination required in federal nexus.',
    insurance: 'Low FM risk; state permit may be required for ground disturbance',
  },
  other: {
    cost: 'Varies',
    schedule: 'Varies',
    design: 'Consult with Civil EOR',
    insurance: 'Document for FM Global review',
  },
};

// Returns human-readable constraint details with permit context for a given building footprint.
// Phase 1 items that are hard-blocked are flagged with a critical marker.
function getConstraintDetails(x, y, pw, ph) {
  if (!S.scale) return [];
  const details = [];
  let contourX = 0;
  for (const ly of S.layers) {
    if (!ly.visible) continue;
    if (ly.type === 'project_boundary') continue; // property line is a boundary, not a constraint
    if (ly.type === 'contour') {
      for (const cl of ly.centerlines || []) if (polylineCrossesRect(cl, x, y, pw, ph)) contourX++;
      continue;
    }
    const meta = MPG_PERMIT[ly.type] || MPG_PERMIT.other;
    const tag = meta.phase1block ? '[PHASE 1 BLOCKER] ' : '';
    for (const poly of ly.polys) {
      const ac = rectPolyIntersectAcres(x, y, pw, ph, poly);
      if (ac >= 0.001) {
        details.push(
          `${tag}${ac.toFixed(2)} ac overlap: ${ly.name} -- ${meta.trigger} (${meta.detail})`,
        );
      }
    }
  }
  if (contourX > 0)
    details.push(
      `${contourX} contour line${contourX > 1 ? 's' : ''} crossed -- grading required, evaluate cut/fill`,
    );
  return details;
}

// avoidFederal=true: Phase 1 hard-blocks federal permit triggers (wetland, floodplain) per MPG §2:
// "Phase 1 infrastructure shall be positioned to avoid federal permit triggers wherever the site allows."
// avoidFederal=false: Phase 2+ allows overlap -- scored, permit path flagged.
const DC_SEP_FT = 100;
// dcGeom optional: {lOff,sOff,dcW,dcL} -- makes gas blast radius check apply to DC building only
function isPlacementValid(x, y, pw, ph, placed, avoidFederal = false, dcGeom = null) {
  if (!S.scale) return true;
  const sep = DC_SEP_FT * S.scale;

  // Property line: hard outer boundary — nothing may be outside it
  if (!rectInsidePropLine(x, y, pw, ph)) return false;
  // Dev area already embodies the 120 ft setback.
  // Constraint exclusions are checked below and via the constraint loop.
  if (S.envelope && S.envelope.length >= 3) {
    if (!rectFullyInsidePoly(x, y, pw, ph, S.envelope)) return false;
    // Also reject if overlapping any stored constraint exclusion polygon
    if (S.envelopeConstraintExclusions?.length) {
      for (const { poly } of S.envelopeConstraintExclusions) {
        if (rectPolyIntersectAcres(x, y, pw, ph, poly) > 0) return false;
      }
    }
  } else if (S.scale && getPropLinePoly?.length >= 3) {
    const _sb = S.placeSetbackFt || 0;
    if (_sb > 0 && minCornerToPropLine(x, y, pw, ph) < _sb * S.scale) return false;
  }

  // DC building rect for gas blast radius check (Task 4)
  const [gx, gy, gw, gh] = dcGeom
    ? [x + dcGeom.lOff, y + dcGeom.sOff, dcGeom.dcW, dcGeom.dcL]
    : [x, y, pw, ph];

  for (const ly of S.layers) {
    if (!ly.visible) continue;
    const meta = MPG_PERMIT[ly.type] || MPG_PERMIT.other;
    const isGasPipe = ly.type === 'pipeline_gas';
    const isWaterPipe = ly.type === 'pipeline_water';
    // Types where the DC BUILDING (inner rect) must not overlap -- not just the full site
    const buildingHardBlock = isGasPipe || ly.type === 'easement' || ly.type === 'setback';
    for (const poly of ly.polys) {
      if (buildingHardBlock) {
        // Check DC building rect only (yards/ring road may be inside easement/blast radius)
        if (rectPolyHit(gx, gy, gw, gh, poly)) return false;
      } else if (isWaterPipe || (avoidFederal && meta.phase1block)) {
        if (rectPolyHit(x, y, pw, ph, poly)) return false;
      }
    }
  }

  for (const o of placed) {
    const gapH = Math.max(0, o.x - (x + pw), x - (o.x + o.pw));
    const gapV = Math.max(0, o.y - (y + ph), y - (o.y + o.ph));
    if (gapH === 0 && gapV === 0) return false;
    const xR = x < o.x + o.pw && x + pw > o.x,
      yR = y < o.y + o.ph && y + ph > o.y;
    if (gapH > 0 && gapH < sep && yR) return false;
    if (gapV > 0 && gapV < sep && xR) return false;
  }

  for (const sub of S.substations) {
    if (rectsOverlap(x, y, pw, ph, sub.x, sub.y, sub.pw, sub.ph)) return false;
  }
  return true;
}

function constraintScore(x, y, pw, ph) {
  if (!S.scale) return 0;
  let score = 0;
  for (const ly of S.layers) {
    if (!ly.visible) continue;
    if (ly.type === 'contour') {
      for (const cl of ly.centerlines || [])
        if (polylineCrossesRect(cl, x, y, pw, ph)) score += 0.01;
      continue;
    }
    const isWF = ly.type === 'wetland' || ly.type === 'floodplain';
    for (const poly of ly.polys) {
      const ac = rectPolyIntersectAcres(x, y, pw, ph, poly);
      if (ac > 0) score += isWF ? ac * 2 : ac * 1; // gas direct overlap already hard-blocked in isPlacementValid
    }
  }
  // MPG §5: prefer positions within 2,500 ft of POI to minimize MV duct bank runs.
  // Small nudge only -- does not override constraint avoidance.
  if (S.poi && S.scale) {
    const distFt = Math.hypot(x + pw / 2 - S.poi.x, y + ph / 2 - S.poi.y) / S.scale;
    if (distFt > MV_THRESHOLD_FT) score += (distFt - MV_THRESHOLD_FT) / 5000;
  }
  return score;
}

// Full-bounds scored scan with phase-awareness.
// Uses adaptive step size: whichever is LARGER of 25 ft precision or the step that caps
// total positions at ~4000. This prevents UI lockup on large sites.
function findBestPos(pw, ph, bounds, placed, avoidFederal = false, dcGeom = null) {
  if (!S.scale || !bounds || bounds.w <= 0 || bounds.h <= 0) return null;

  const precisionStep = 25 * S.scale;
  const capStep = Math.sqrt((bounds.w * bounds.h) / 4000);
  const STEP = Math.max(precisionStep, capStep, 2);
  if (!isFinite(STEP) || STEP <= 0) return null;

  let best = null,
    bestScore = Infinity;

  const maxCols = Math.ceil(bounds.w / STEP) + 1;
  const maxRows = Math.ceil(bounds.h / STEP) + 1;

  // Pre-cache envelope polygon for fast rejection
  const _envPoly = S.envelope && S.envelope.length >= 3 ? S.envelope : null;
  for (let r = 0; r < maxRows; r++) {
    const cy = bounds.y + r * STEP;
    if (cy + ph > bounds.y + bounds.h) break;
    for (let c = 0; c < maxCols; c++) {
      const cx = bounds.x + c * STEP;
      if (cx + pw > bounds.x + bounds.w) break;
      // Fast polygon pre-filter: all 4 corners must be inside the envelope
      if (_envPoly) {
        if (!ptInPoly({ x: cx, y: cy }, _envPoly)) continue;
        if (!ptInPoly({ x: cx + pw, y: cy }, _envPoly)) continue;
        if (!ptInPoly({ x: cx + pw, y: cy + ph }, _envPoly)) continue;
        if (!ptInPoly({ x: cx, y: cy + ph }, _envPoly)) continue;
      }
      if (!isPlacementValid(cx, cy, pw, ph, placed, avoidFederal, dcGeom)) continue;
      const sc = constraintScore(cx, cy, pw, ph);
      if (sc < bestScore) {
        bestScore = sc;
        best = { x: cx, y: cy };
      }
      if (sc === 0) return best;
    }
  }
  return best;
}

function ptInPoly(pt, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y,
      xj = poly[j].x,
      yj = poly[j].y;
    if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function cross2(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}
function segsX(a, b, c, d) {
  const d1 = cross2(c, d, a),
    d2 = cross2(c, d, b),
    d3 = cross2(a, b, c),
    d4 = cross2(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function rectPolyHit(rx, ry, rw, rh, poly) {
  if (poly.length < 3) return false;
  const c = [
    { x: rx, y: ry },
    { x: rx + rw, y: ry },
    { x: rx + rw, y: ry + rh },
    { x: rx, y: ry + rh },
  ];
  for (const v of c) if (ptInPoly(v, poly)) return true;
  for (const v of poly) if (v.x >= rx && v.x <= rx + rw && v.y >= ry && v.y <= ry + rh) return true;
  const ed = [
    [c[0], c[1]],
    [c[1], c[2]],
    [c[2], c[3]],
    [c[3], c[0]],
  ];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    for (const [a, b] of ed) if (segsX(a, b, poly[i], poly[j])) return true;
  }
  return false;
}

// Strict containment: rectangle must be fully inside the polygon with no edges clipping out.
// Corner-only checks fail for concave (non-convex) envelopes -- a building can have all
// 4 corners inside but its edges still cross a concave section. This checks both.

// Returns the first property line polygon that fully contains the rect, or null
function getPropLinePoly() {
  for (const ly of S.layers) {
    if (ly.type === 'project_boundary' && ly.visible) {
      for (const poly of ly.polys) if (poly.length >= 3) return poly;
    }
  }
  return null;
}

// True if rect (x,y,w,h) is fully inside the property line (all 4 corners inside)
function rectInsidePropLine(x, y, w, h) {
  const propPolys = S.layers
    .filter((l) => l.type === 'project_boundary' && l.visible)
    .flatMap((l) => l.polys.filter((p) => p.length >= 3));
  if (!propPolys.length) return true; // no property line drawn = no constraint
  // 2px inset tolerance so buildings that touch the boundary edge still register as inside
  const TOL = 2;
  const corners = [
    { x: x + TOL, y: y + TOL },
    { x: x + w - TOL, y: y + TOL },
    { x: x + w - TOL, y: y + h - TOL },
    { x: x + TOL, y: y + h - TOL },
  ];
  // Inside ANY property line polygon is sufficient
  return propPolys.some((poly) => corners.every((c) => ptInPoly(c, poly)));
}

// Distance from rect corners to nearest property line edge
function minCornerToPropLine(x, y, w, h) {
  const propPolys = S.layers
    .filter((l) => l.type === 'project_boundary' && l.visible)
    .flatMap((l) => l.polys.filter((p) => p.length >= 3));
  if (!propPolys.length) return Infinity;
  const corners = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  let minD = Infinity;
  for (const poly of propPolys)
    for (const pt of corners)
      for (let i = 0; i < poly.length; i++)
        minD = Math.min(minD, ptSegDist(pt, poly[i], poly[(i + 1) % poly.length]));
  return minD;
}
function rectFullyInsidePoly(x, y, w, h, poly) {
  if (!poly || poly.length < 3) return true;
  const c = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  if (!c.every((v) => ptInPoly(v, poly))) return false;
  // No polygon edge may cross any rectangle edge
  const re = [
    [c[0], c[1]],
    [c[1], c[2]],
    [c[2], c[3]],
    [c[3], c[0]],
  ];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    for (const [a, b] of re) if (segsX(a, b, poly[i], poly[j])) return false;
  }
  return true;
}
function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(a) / 2;
}
function bBox(poly) {
  const xs = poly.map((p) => p.x),
    ys = poly.map((p) => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}
function bufferPolyline(pts, halfPx) {
  if (pts.length < 2) return [];
  const n = pts.length,
    sn = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x,
      dy = pts[i + 1].y - pts[i].y,
      len = Math.hypot(dx, dy) || 0.001;
    sn.push({ x: -dy / len, y: dx / len });
  }
  const L = [],
    R = [];
  for (let i = 0; i < n; i++) {
    let nx,
      ny,
      sc = halfPx;
    if (i === 0) {
      nx = sn[0].x;
      ny = sn[0].y;
    } else if (i === n - 1) {
      nx = sn[n - 2].x;
      ny = sn[n - 2].y;
    } else {
      const mx = sn[i - 1].x + sn[i].x,
        my = sn[i - 1].y + sn[i].y,
        ml = Math.hypot(mx, my);
      if (ml < 0.01) {
        nx = sn[i - 1].x;
        ny = sn[i - 1].y;
      } else {
        nx = mx / ml;
        ny = my / ml;
        const dot = nx * sn[i - 1].x + ny * sn[i - 1].y;
        sc = dot > 0.1 ? Math.min(halfPx / dot, halfPx * 5) : halfPx * 2;
      }
    }
    L.push({ x: pts[i].x + nx * sc, y: pts[i].y + ny * sc });
    R.push({ x: pts[i].x - nx * sc, y: pts[i].y - ny * sc });
  }
  return [...L, ...R.reverse()];
}
function circlePolygon(cx, cy, r, n = 48) {
  return Array.from({ length: n }, (_, i) => ({
    x: cx + Math.cos((2 * Math.PI * i) / n) * r,
    y: cy + Math.sin((2 * Math.PI * i) / n) * r,
  }));
}

// ═══ RENDERING ═══════════════════════════════════════════════

function hexRGB(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ═══ SMART SNAP — Sobel edge detection on image ══════════════
// Samples a small window of the uploaded image near the cursor,
// runs a Sobel gradient, and snaps draw clicks to the nearest
// strong edge / corner point. Entirely client-side, <1ms per frame.

let _snapCvs = null; // reusable offscreen canvas for image sampling

function updateSnap(wx, wy) {
  S.snapPt = null;
  if (!S.snapEnabled) return;
  const inSnapMode =
    S.mode === 'draw()' || S.mode === 'calib' || S.mode === 'envelope' || S.mode === 'contour';
  if (!inSnapMode) return;

  // ── Image edge/corner snap (Sobel + Harris) — requires loaded image ──
  if (S.img) {
    const ipx = Math.round(wx),
      ipy = Math.round(wy);
    if (ipx >= 1 && ipy >= 1 && ipx < S.imgW - 1 && ipy < S.imgH - 1) {
      const r = Math.max(12, Math.min(50, Math.round(40 / S.zoom))); // wider search radius
      const x0 = Math.max(1, ipx - r),
        y0 = Math.max(1, ipy - r);
      const x1 = Math.min(S.imgW - 2, ipx + r),
        y1 = Math.min(S.imgH - 2, ipy + r);
      const w = x1 - x0 + 1,
        h = y1 - y0 + 1;
      if (w >= 3 && h >= 3) {
        if (!_snapCvs) _snapCvs = document.createElement('canvas');
        _snapCvs.width = w;
        _snapCvs.height = h;
        const sc = _snapCvs.getContext('2d');
        sc.drawImage(S.img, x0, y0, w, h, 0, 0, w, h);
        const rgba = sc.getImageData(0, 0, w, h).data;
        const gs = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++)
          gs[i] = rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114;
        let bestScore = 0,
          bx = ipx,
          by = ipy;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const gx =
              -gs[(y - 1) * w + (x - 1)] +
              gs[(y - 1) * w + (x + 1)] -
              2 * gs[y * w + (x - 1)] +
              2 * gs[y * w + (x + 1)] -
              gs[(y + 1) * w + (x - 1)] +
              gs[(y + 1) * w + (x + 1)];
            const gy =
              -gs[(y - 1) * w + (x - 1)] -
              2 * gs[(y - 1) * w + x] -
              gs[(y - 1) * w + (x + 1)] +
              gs[(y + 1) * w + (x - 1)] +
              2 * gs[(y + 1) * w + x] +
              gs[(y + 1) * w + (x + 1)];
            const mag = Math.sqrt(gx * gx + gy * gy);
            const harris =
              gx * gx * gy * gy -
              gx * gy * (gx * gy) -
              0.04 * (gx * gx + gy * gy) * (gx * gx + gy * gy);
            const dx = x0 + x - ipx,
              dy = y0 + y - ipy;
            const prox = Math.max(0.15, 1 - Math.sqrt(dx * dx + dy * dy) / (r + 1));
            const score = (mag + Math.max(0, harris * 0.002)) * prox;
            if (score > bestScore) {
              bestScore = score;
              bx = x0 + x;
              by = y0 + y;
            }
          }
        }
        if (bestScore > 2) S.snapPt = { x: bx, y: by }; // lowered threshold
      }
    }
  }

  // ── Building geometry snap (corners, centerlines) ─────────────
  if (S.placements.length) {
    const snapR = SNAP_PX / S.zoom;
    let bestGeo = null,
      bestGeoD = snapR;
    for (const pl of S.placements) {
      const cx = pl.x + pl.pw / 2,
        cy = pl.y + pl.ph / 2;
      const pts = [
        { x: pl.x, y: pl.y },
        { x: pl.x + pl.pw, y: pl.y },
        { x: pl.x + pl.pw, y: pl.y + pl.ph },
        { x: pl.x, y: pl.y + pl.ph },
        { x: cx, y: pl.y },
        { x: cx, y: pl.y + pl.ph },
        { x: pl.x, y: cy },
        { x: pl.x + pl.pw, y: cy },
        { x: cx, y: cy },
      ];
      for (const p of pts) {
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d < bestGeoD) {
          bestGeoD = d;
          bestGeo = { x: p.x, y: p.y, geo: true };
        }
      }
      const axR = snapR * 0.6;
      if (Math.abs(wx - cx) < axR && !bestGeo) {
        bestGeo = { x: cx, y: wy, geo: true, axis: 'v' };
        bestGeoD = Math.abs(wx - cx);
      }
      if (Math.abs(wy - cy) < axR && !bestGeo) {
        bestGeo = { x: wx, y: cy, geo: true, axis: 'h' };
        bestGeoD = Math.abs(wy - cy);
      }
    }
    if (bestGeo) S.snapPt = bestGeo;
  }

  // ── Constraint layer vertex snap (draw(), envelope AND calib) ──────
  // Wider snap radius for project_boundary — envelope and calibration
  // almost always want to align to the property line.
  if (S.layers.length) {
    const snapR = SNAP_PX / S.zoom;
    let bestVtx = null,
      bestVtxD = snapR;
    const sorted = [...S.layers].sort(
      (a, b) => (a.type === 'project_boundary' ? 0 : 1) - (b.type === 'project_boundary' ? 0 : 1),
    );
    for (const ly of sorted) {
      if (!ly.visible) continue;
      const isPB = ly.type === 'project_boundary';
      const thisSnapR = isPB ? snapR * 1.4 : snapR;
      for (const poly of ly.polys) {
        for (let i = 0; i < poly.length; i++) {
          const v = poly[i];
          const d = Math.hypot(v.x - wx, v.y - wy);
          if (d < thisSnapR && d < bestVtxD) {
            bestVtxD = d;
            bestVtx = { x: v.x, y: v.y, geo: true, boundary: isPB };
          }
          const next = poly[(i + 1) % poly.length];
          const mx = (v.x + next.x) / 2,
            my = (v.y + next.y) / 2;
          const dm = Math.hypot(mx - wx, my - wy);
          if (dm < thisSnapR && dm < bestVtxD) {
            bestVtxD = dm;
            bestVtx = { x: mx, y: my, geo: true, boundary: isPB };
          }
        }
      }
    }
    if (bestVtx) S.snapPt = bestVtx;
  }
}

// Apply shift-key orthogonal lock after snap — called after updateSnap in mousemove
function _applyShiftOrtho() {
  if (!S.shiftDown) return;
  if (!((S.mode === 'draw()' || S.mode === 'envelope') && S.curPoly.length > 0)) return;
  const last = S.curPoly[S.curPoly.length - 1];
  const raw = S.snapPt || S.mouseW;
  const dx = raw.x - last.x,
    dy = raw.y - last.y;
  const ang = Math.atan2(dy, dx);
  // Snap to 45° increments (0°, 45°, 90°, 135°, etc.)
  const snapped = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
  const len = Math.hypot(dx, dy);
  S.snapPt = {
    x: last.x + Math.cos(snapped) * len,
    y: last.y + Math.sin(snapped) * len,
    ortho: true,
  };
}
// Faint centerline guides across canvas when geo-snapping to a building
function rCenterlineGuides(iz) {
  if (!S.snapPt?.geo || !S.placements.length) return;
  const W = cv.width / (_dpr || 1),
    H = cv.height / (_dpr || 1);
  ctx.setLineDash([4 * iz, 3 * iz]);
  ctx.lineWidth = iz;
  for (const pl of S.placements) {
    const cx = pl.x + pl.pw / 2,
      cy = pl.y + pl.ph / 2;
    const d = Math.hypot(cx - S.snapPt.x, cy - S.snapPt.y);
    if (d > Math.max(pl.pw, pl.ph) * 1.5) continue;
    ctx.strokeStyle = 'rgba(0,229,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(W, cy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

// RAF-throttled draw(): at most one pending frame at a time.
// if(_rafId) return is the correct pattern -- a frame is already queued and will render
// the current state (JS is single-threaded so state mutations before the RAF fires are visible).
// cancelAnimationFrame + reschedule is WRONG: high-frequency events cancel frames faster
// than they fire, starving _doDraw entirely.
let _rafId = null;
function draw() {
  if (_rafId) return;
  _rafId = requestAnimationFrame(() => {
    _rafId = null;
    _doDraw();
  });
}

function _doDraw() {
  if (!ctx || !cv.width || !cv.height) return;
  // Keep drop zone hidden whenever canvas has any content
  const _hasContent =
    S.img ||
    S.layers.some((l) => (l.polys && l.polys.length) || (l.centerlines && l.centerlines.length)) ||
    S.placements.length ||
    S.substations.length ||
    S.envelope;
  const _dz = document.getElementById('img-drop-zone');
  if (_dz) _dz.style.display = _hasContent ? 'none' : '';
  const W = cv.width / (_dpr || 1),
    H = cv.height / (_dpr || 1); // CSS pixel dimensions
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.scale(_dpr || 1, _dpr || 1); // map CSS-pixel coords → physical pixels
  // iz: function-scope so it's available throughout _doDraw
  const iz = Math.min(1 / S.zoom, 3);
  try {
    ctx.translate(S.panX, S.panY);
    ctx.scale(S.zoom, S.zoom);
    if (!S.img) {
      ctx.fillStyle = '#1C2333';
      const vx0 = Math.max(0, Math.floor(-S.panX / S.zoom / 40) * 40);
      const vy0 = Math.max(0, Math.floor(-S.panY / S.zoom / 40) * 40);
      const vx1 = Math.min(6000, vx0 + Math.ceil(W / S.zoom) + 40);
      const vy1 = Math.min(6000, vy0 + Math.ceil(H / S.zoom) + 40);
      if (S.zoom > 0.12) {
        for (let gx = vx0; gx < vx1; gx += 40)
          for (let gy = vy0; gy < vy1; gy += 40) {
            ctx.beginPath();
            ctx.arc(gx, gy, 0.8 * iz, 0, Math.PI * 2);
            ctx.fill();
          }
      }
      // Upload prompt — drawn in CSS-pixel space, centered on visible viewport
      ctx.save();
      ctx.resetTransform();
      ctx.scale(_dpr || 1, _dpr || 1); // now we're in CSS-pixel space
      const pcx = W / 2,
        pcy = H / 2;
      const bw = 300,
        bh = 150,
        br = 10,
        pad = 12;
      const bx = pcx - bw / 2,
        by = pcy - bh / 2;
      // Store hit box for click detection
      S._uploadHitBox = { x: bx, y: by, w: bw, h: bh };
      // Background
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, br);
      ctx.fill();
      // Dashed inner border
      ctx.strokeStyle = '#CCCCCC';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.roundRect(bx + pad, by + pad, bw - pad * 2, bh - pad * 2, br - 4);
      ctx.stroke();
      ctx.setLineDash([]);
      // Icon
      ctx.font = '28px sans-serif';
      ctx.fillStyle = '#CCCCCC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('📷', pcx, pcy - 26);
      // Primary
      ctx.font = '600 13px Inter,-apple-system,sans-serif';
      ctx.fillStyle = '#333';
      ctx.fillText('Drop site image here', pcx, pcy + 4);
      // Secondary
      ctx.font = '11px Inter,-apple-system,sans-serif';
      ctx.fillStyle = '#999';
      ctx.fillText('or click to upload  ·  JPG / PNG / WebP', pcx, pcy + 22);
      ctx.restore();
    }
    if (S.img && S.imgVisible !== false) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = typeof S.imgOpacity === 'number' ? S.imgOpacity : 1;
      if (S.imgBW) ctx.filter = 'grayscale(1)';
      ctx.drawImage(S.img, 0, 0);
      ctx.restore();
    }

    // Grid rotation: apply AFTER image so background stays true north
    if (S.worldAngle) {
      const _pcx = (W / 2 - S.panX) / S.zoom,
        _pcy = (H / 2 - S.panY) / S.zoom;
      ctx.translate(_pcx, _pcy);
      ctx.rotate((S.worldAngle * Math.PI) / 180);
      ctx.translate(-_pcx, -_pcy);
    }

    rMVRoutes(iz); // MV routes drawn under all structures
    rTopoOverlay(iz);
    rContourLines(iz);
    rAlignGuides();
    rEntrances(iz);
    rDims(iz); // slope map + elevation spots (under buildings)
    rFloodOverlay(iz); // FEMA flood inundation zone overlay
    // ── Layer rendering: background (boundary/setback) first, constraints on top ──
    const _BG_TYPES = new Set(['project_boundary', 'setback', 'easement']);
    // Three-pass: locked layers first (bottom), then bg layers, then fg constraints
    for (const _pass of ['locked', true, false]) {
      for (const ly of S.layers) {
        if (!ly.visible) continue;
        const _isBg = _BG_TYPES.has(ly.type);
        const _isLocked = !!ly.locked;
        if (_pass === 'locked' && !_isLocked) continue; // locked-pass: only locked layers
        if (_pass !== 'locked' && _isLocked) continue; // other passes: skip locked (already drawn)
        if (_pass === true && !_isBg) continue; // bg pass draws bg types
        if (_pass === false && _isBg) continue; // fg pass draws non-bg types
        const col = ly.color || TYPES[ly.type]?.color || '#888';
        if (ly.type === 'contour') {
          for (const cl of ly.centerlines || []) rContourLine(cl, col, ly.name);
        } else {
          const pen = REVIT_PEN[ly.type] || ly.color || '#444';
          const h = HATCH[ly.type];
          for (const poly of ly.polys) {
            if (ly.type === 'project_boundary') continue; // drawn after rBuildings()
            // Setback: dashed boundary line only — no fill, no hatch
            if (ly.type === 'setback') {
              const sbPen = ly.color || REVIT_PEN.setback || '#F59E0B';
              ctx.save();
              ctx.beginPath();
              poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
              ctx.closePath();
              ctx.strokeStyle = sbPen;
              ctx.lineWidth = 1.5 * iz;
              ctx.setLineDash([8 * iz, 5 * iz]);
              ctx.stroke();
              ctx.restore();
              continue;
            }
            // Revit-style: hatch fill + thin muted border, no solid color fill
            _hatch(poly, pen, h, iz);
            ctx.save();
            ctx.beginPath();
            poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.closePath();
            ctx.strokeStyle = ly.id === S.activeLayerId ? '#3B82F6' : pen;
            ctx.lineWidth = (ly.id === S.activeLayerId ? 2 : 1.5) * iz;
            ctx.setLineDash([]);
            ctx.stroke();
            ctx.restore();
            // Border — project_boundary already drawn above, skip double-render
            if (ly.type !== 'project_boundary') _rConstraintBorder(poly, col, ly.type, iz);
          }
          for (const cl of ly.centerlines || []) rCenterline(cl, col);
        }
      }
    } // end _pass loop

    if (S.envelope) rEnv(S.envelope, true);
    if (S.envWIP.length > 0) {
      rEnv(S.envWIP, false);
      rPolyLive(S.envWIP, S.mouseW, ENV_COLOR);
    }

    if (S.mode === 'draw()') {
      const col = TYPES[getActiveType()]?.color || '#aaa';
      if (S.drawMode === 'polygon' && S.curPoly.length > 0) rPolyLive(S.curPoly, S.mouseW, col);
      if (S.drawMode === 'corridor' && S.curPoly.length > 0) rCorrLive(S.curPoly, S.mouseW, col);
      if (S.drawMode === 'polyline' && S.curPoly.length > 0)
        rPolylineLive(S.curPoly, S.mouseW, col);
      if (S.drawMode === 'point_buffer' && S.curPt) rPtLive(S.curPt, col);
    }

    // ── Constraint layer vertex edit handles ──────────────────────
    if (S.editLayerId) {
      const ly = S.layers.find((l) => l.id === S.editLayerId);
      if (ly) {
        const HSIZE = 7 * iz,
          HR = 8 * iz; // handle square half-size, hit radius
        const col = ly.color || '#3FB950';
        const [r, g, b] = hexRGB(col === '#3FB950' ? col : col);
        // Polygons
        ly.polys.forEach((poly, pi) => {
          const isSel = S.selPolyInfo && !S.selPolyInfo.isCL && S.selPolyInfo.polyIdx === pi;
          if (isSel) {
            ctx.beginPath();
            poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.closePath();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5 * iz;
            ctx.stroke();
          }
          poly.forEach((p, vi) => {
            const isHov =
              S.hovPolyVtx &&
              !S.hovPolyVtx.isCL &&
              S.hovPolyVtx.polyIdx === pi &&
              S.hovPolyVtx.vtxIdx === vi;
            ctx.fillStyle = isHov ? '#ffffff' : col;
            ctx.strokeStyle = 'rgba(0,0,0,0.6)';
            ctx.lineWidth = iz;
            ctx.fillRect(p.x - HSIZE, p.y - HSIZE, HSIZE * 2, HSIZE * 2);
            ctx.strokeRect(p.x - HSIZE, p.y - HSIZE, HSIZE * 2, HSIZE * 2);
          });
        });
        // Centerlines
        (ly.centerlines || []).forEach((cl, ci) => {
          const isSel = S.selPolyInfo && S.selPolyInfo.isCL && S.selPolyInfo.polyIdx === ci;
          if (isSel && cl.length >= 2) {
            ctx.beginPath();
            cl.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5 * iz;
            ctx.setLineDash([]);
            ctx.stroke();
          }
          cl.forEach((p, vi) => {
            const isHov =
              S.hovPolyVtx &&
              S.hovPolyVtx.isCL &&
              S.hovPolyVtx.polyIdx === ci &&
              S.hovPolyVtx.vtxIdx === vi;
            ctx.fillStyle = isHov ? '#ffffff' : '#39C5BB';
            ctx.strokeStyle = 'rgba(0,0,0,0.6)';
            ctx.lineWidth = iz;
            ctx.fillRect(p.x - HSIZE, p.y - HSIZE, HSIZE * 2, HSIZE * 2);
            ctx.strokeRect(p.x - HSIZE, p.y - HSIZE, HSIZE * 2, HSIZE * 2);
          });
        });
        // HUD banner (screen-space)
        ctx.save();
        ctx.setTransform(_dpr || 1, 0, 0, _dpr || 1, 0, 0);
        const cw = cv.width / (_dpr || 1);
        ctx.fillStyle = 'rgba(10,20,10,0.82)';
        ctx.fillRect(0, 0, cw, 20);
        ctx.font = _font(11, true);
        ctx.fillStyle = '#3FB950';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `▶ EDITING: ${ly.name}  |  drag vertex  ·  click shape + Del = delete shape  ·  Esc = done`,
          8,
          10,
        );
        ctx.restore();
      }
    }

    // ── Snap point indicator ──────────────────────────────────
    rCenterlineGuides(iz);
    if (S.snapPt && (S.mode === 'draw()' || S.mode === 'calib')) {
      const { x, y } = S.snapPt;
      const sr = 9 * iz;
      if (S.snapPt.geo) {
        // Geometric snap: green for property boundary, cyan for building geometry
        const snapCol = S.snapPt.boundary ? '#16A34A' : '#00E5FF';
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 3 * iz;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x, y - sr);
        ctx.lineTo(x + sr, y);
        ctx.lineTo(x, y + sr);
        ctx.lineTo(x - sr, y);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = snapCol;
        ctx.lineWidth = 1.8 * iz;
        ctx.beginPath();
        ctx.moveTo(x, y - sr);
        ctx.lineTo(x + sr, y);
        ctx.lineTo(x, y + sr);
        ctx.lineTo(x - sr, y);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 2.5 * iz;
        ctx.beginPath();
        ctx.moveTo(x - sr * 2.2, y);
        ctx.lineTo(x + sr * 2.2, y);
        ctx.moveTo(x, y - sr * 2.2);
        ctx.lineTo(x, y + sr * 2.2);
        ctx.stroke();
        ctx.strokeStyle = snapCol.replace(')', ',0.85)').replace('rgb', 'rgba');
        ctx.lineWidth = 1.2 * iz;
        ctx.setLineDash([3 * iz, 2 * iz]);
        ctx.beginPath();
        ctx.moveTo(x - sr * 2.2, y);
        ctx.lineTo(x + sr * 2.2, y);
        ctx.moveTo(x, y - sr * 2.2);
        ctx.lineTo(x, y + sr * 2.2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 2 * iz, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Image edge snap: gold crosshair (original)
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 3.5 * iz;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(x, y, sr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2 * iz;
        ctx.beginPath();
        ctx.arc(x, y, sr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 3 * iz;
        ctx.beginPath();
        ctx.moveTo(x - sr * 2, y);
        ctx.lineTo(x + sr * 2, y);
        ctx.moveTo(x, y - sr * 2);
        ctx.lineTo(x, y + sr * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 1.5 * iz;
        ctx.beginPath();
        ctx.moveTo(x - sr * 2, y);
        ctx.lineTo(x + sr * 2, y);
        ctx.moveTo(x, y - sr * 2);
        ctx.lineTo(x, y + sr * 2);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 2 * iz, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ── Buildings, infrastructure, setbacks (above constraint layers) ──
    rBuildings(iz);
    rPropertyLine(iz);
    rDimensions(iz);
    rFloodBadges(iz);
    rSubstations(iz);
    rPonds(iz);
    rLaydowns(iz);
    rPropertySetback(iz);
    updateHUD();
    rPOI(iz);
    rCalib(iz);
    rWindArrow(iz);
  } finally {
    ctx.restore();
  }
  // Screen-space overlays — run after ctx.restore(), canvas is at DPR-only scale
  if (S.scale) rScaleBar();
  rRulers();
  // ORTHO lock badge — screen-space overlay, intentionally outside world transform
  if (S.shiftDown && (S.mode === 'draw()' || S.mode === 'envelope') && S.curPoly.length > 0) {
    const _W = cv.width / (_dpr || 1),
      _H = cv.height / (_dpr || 1);
    ctx.save();
    ctx.resetTransform();
    ctx.scale(_dpr || 1, _dpr || 1);
    const _bw = 90,
      _bh = 18,
      _bx = _W / 2 - 45,
      _by = _H - 58;
    ctx.fillStyle = 'rgba(37,99,235,0.90)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(_bx, _by, _bw, _bh, 4);
    else ctx.rect(_bx, _by, _bw, _bh);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 9px Inter,system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ORTHO LOCK  ⇧', _W / 2, _by + _bh / 2);
    ctx.restore();
  }
}
function rBuildings(iz) {
  if (!S.scale || !S.placements.length) return;
  for (let i = 0; i < S.placements.length; i++) {
    const pl = S.placements[i];
    const isSel = S.selBldgIdx === i;
    const [r, g, b] = hexRGB(pl.color);
    const isConf = pl.conflict;
    const sb = SB[pl.template] || SB['Model T'];
    if (!S.scale) {
      // No scale: simple fill + border only
      ctx.fillStyle = '#FAFAFA';
      ctx.fillRect(pl.x, pl.y, pl.pw, pl.ph);
      ctx.strokeStyle = isConf ? '#990000' : '#1A1A1A';
      ctx.lineWidth = 1.5 * iz;
      ctx.strokeRect(pl.x, pl.y, pl.pw, pl.ph);
      ctx.font = _font(Math.max(8, 10 * iz), true);
      ctx.fillStyle = isConf ? '#DC2626' : '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pl.label, pl.x + pl.pw / 2, pl.y + pl.ph / 2);
      if (isSel) {
        ctx.strokeStyle = '#1D4ED8';
        ctx.lineWidth = 2 * iz;
        ctx.setLineDash([6 * iz, 3 * iz]);
        ctx.strokeRect(pl.x - 4 * iz, pl.y - 4 * iz, pl.pw + 8 * iz, pl.ph + 8 * iz);
        ctx.setLineDash([]);
      }
      continue;
    }

    const rrPx = sb.rr * S.scale,
      myPx = sb.my * S.scale;
    // Determine which side has the equipment yards (long sides)
    // H orientation: lOff is big (long sides are left/right in X)
    // V orientation: sOff is big (long sides are top/bottom in Y)
    // isH=true → portrait (yards on L/R, halls N-S); false → landscape (yards T/B, halls E-W)
    const isH = !pl.orientation || pl.orientation === 'v';
    const bigOff = isH ? pl.lOff : pl.sOff; // equipment yard total offset (long sides)
    const genW_or_H = bigOff - rrPx - myPx; // generator/elec yard dimension
    const dcX = pl.x + pl.lOff,
      dcY = pl.y + pl.sOff;

    // 1. Site envelope — off-white plan sheet
    ctx.fillStyle = 'rgba(248,248,245,0.88)';
    ctx.fillRect(pl.x, pl.y, pl.pw, pl.ph);

    // 1b. Phase-color identification stripe — top left corner (like Revit phase header)
    if (!isConf) {
      const stripeH = Math.max(3, 5 * iz);
      const stripeW = Math.max(40 * iz, pl.pw * 0.15);
      ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.fillRect(pl.x, pl.y, stripeW, stripeH);
    }

    // 2. Ring road — light fill + inner boundary line (plan convention)
    ctx.fillStyle = 'rgba(220,220,215,0.50)';
    ctx.fillRect(pl.x, pl.y, pl.pw, rrPx); // top band
    ctx.fillRect(pl.x, pl.y + pl.ph - rrPx, pl.pw, rrPx); // bottom band
    ctx.fillRect(pl.x, pl.y + rrPx, rrPx, pl.ph - 2 * rrPx); // left band
    ctx.fillRect(pl.x + pl.pw - rrPx, pl.y + rrPx, rrPx, pl.ph - 2 * rrPx); // right band
    // Inner ring road edge — thin black line (Revit: medium weight)
    ctx.strokeStyle = 'rgba(60,60,60,0.55)';
    ctx.lineWidth = 0.7 * iz;
    ctx.setLineDash([]);
    ctx.strokeRect(pl.x + rrPx, pl.y + rrPx, pl.pw - 2 * rrPx, pl.ph - 2 * rrPx);
    if (rrPx > 18 * iz) {
      const lfs = Math.max(5, 6 * iz);
      ctx.font = _font(lfs, false);
      ctx.fillStyle = 'rgba(80,80,80,0.5)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RING RD', pl.x + pl.pw / 2, pl.y + rrPx / 2);
    }

    // 3. Equipment yard zones on long sides
    // Yards run alongside the DC BUILDING ONLY (not corner-to-corner of site)
    // Kanso has no external mech/gen yards (cooling is roof-mounted, elec at service end)
    const genCol = 'rgba(235,228,205,0.55)'; // warm grey-tan — ELEC. YARD
    const mechCol = 'rgba(210,205,200,0.45)';
    const isKanso = pl.template === 'Kanso';
    // For Kanso: no elec/mech yard labels; long-side zones are access/setback only
    const yardLabel = isKanso ? '' : 'ELEC';
    if (isH) {
      // Long sides are LEFT and RIGHT (X direction)
      // Yards are bounded to DC building height: y from dcY to dcY+dcL
      if (genW_or_H > 0) {
        ctx.fillStyle = genCol;
        ctx.fillRect(pl.x + rrPx, dcY, genW_or_H, pl.dcL); // left yard alongside DC only
        ctx.fillRect(pl.x + pl.pw - rrPx - genW_or_H, dcY, genW_or_H, pl.dcL); // right yard
      }
      if (myPx > 0) {
        ctx.fillStyle = mechCol;
        ctx.fillRect(pl.x + bigOff - myPx, dcY, myPx, pl.dcL);
        ctx.fillRect(pl.x + pl.lOff + pl.dcW, dcY, myPx, pl.dcL);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = iz;
      if (genW_or_H > 0 && myPx > 0) {
        ctx.beginPath();
        ctx.moveTo(pl.x + bigOff - myPx, dcY);
        ctx.lineTo(pl.x + bigOff - myPx, dcY + pl.dcL);
        ctx.moveTo(pl.x + pl.lOff + pl.dcW + myPx, dcY);
        ctx.lineTo(pl.x + pl.lOff + pl.dcW + myPx, dcY + pl.dcL);
        ctx.stroke();
      }
      const zy = dcY + pl.dcL / 2;
      const lfs = Math.max(7, 8 * iz);
      ctx.font = _font(lfs, false);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (yardLabel && genW_or_H > 32 * iz) {
        ctx.fillStyle = '#444';
        ctx.fillText(yardLabel, pl.x + rrPx + genW_or_H / 2, zy);
      }
      if (myPx > 32 * iz) {
        ctx.fillStyle = '#444';
        ctx.fillText('MECH', pl.x + bigOff - myPx / 2, zy);
      }
    } else {
      // Long sides are TOP and BOTTOM (Y direction)
      // Yards bounded to DC building width: x from dcX to dcX+dcW
      if (genW_or_H > 0) {
        ctx.fillStyle = genCol;
        ctx.fillRect(dcX, pl.y + rrPx, pl.dcW, genW_or_H); // top yard alongside DC
        ctx.fillRect(dcX, pl.y + pl.ph - rrPx - genW_or_H, pl.dcW, genW_or_H); // bottom yard
      }
      if (myPx > 0) {
        ctx.fillStyle = mechCol;
        ctx.fillRect(dcX, pl.y + bigOff - myPx, pl.dcW, myPx);
        ctx.fillRect(dcX, pl.y + pl.sOff + pl.dcL, pl.dcW, myPx);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = iz;
      if (genW_or_H > 0 && myPx > 0) {
        ctx.beginPath();
        ctx.moveTo(dcX, pl.y + bigOff - myPx);
        ctx.lineTo(dcX + pl.dcW, pl.y + bigOff - myPx);
        ctx.moveTo(dcX, pl.y + pl.sOff + pl.dcL + myPx);
        ctx.lineTo(dcX + pl.dcW, pl.y + pl.sOff + pl.dcL + myPx);
        ctx.stroke();
      }
      const zx = dcX + pl.dcW / 2;
      const lfs = Math.max(7, 8 * iz);
      ctx.font = _font(lfs, false);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (yardLabel && genW_or_H > 32 * iz) {
        ctx.fillStyle = '#444';
        ctx.fillText(yardLabel, zx, pl.y + rrPx + genW_or_H / 2);
      }
      if (myPx > 32 * iz) {
        ctx.fillStyle = '#444';
        ctx.fillText('MECH', zx, pl.y + bigOff - myPx / 2);
      }
    }

    // 4. DC building fill — gray with hall/core distinction
    {
      const isKsTmpl4 = pl.template === 'Kanso';
      if (isConf) {
        // Diagonal hatch for conflict indication (plan convention)
        ctx.fillStyle = 'rgba(200,60,60,0.06)';
        ctx.fillRect(dcX, dcY, pl.dcW, pl.dcL);
      } else {
        // XPU variant for core size
        const ph4 = S.phases.find((p) => p.id === pl.phaseId) || {};
        const xpu4 = XPUS.find((x) => x.id === ph4.xpuId) || XPUS[2];
        const longPx = isH ? pl.dcL : pl.dcW,
          shortPx = isH ? pl.dcW : pl.dcL;

        // Helper: fill a strip along the long axis
        const strip = (pos, len, style) => {
          ctx.fillStyle = style;
          const L = Math.max(0, Math.min(len, longPx - pos));
          if (L <= 0) return;
          if (isH) ctx.fillRect(dcX, dcY + pos, shortPx, L);
          else ctx.fillRect(dcX + pos, dcY, L, shortPx);
        };

        if (isKsTmpl4) {
          // Kanso zones: SVC | DH-1 | DH-2+
          const svcPx = (bldgGet('Kanso', 'serviceBlock') || 135) * S.scale;
          const dh1Px = (bldgGet('Kanso', 'dh1') || 379) * S.scale;
          const dhnPx = (bldgGet('Kanso', 'dhn') || 329) * S.scale;
          // Service block — purple-gray tint
          strip(0, svcPx, 'rgba(248,248,248,0.92)');
          // DH-1
          strip(svcPx, dh1Px, 'rgba(252,252,252,0.95)');
          // DH-2+
          let pos = svcPx + dh1Px;
          for (let h = 1; h < pl.dh; h++) {
            strip(pos, dhnPx, h % 2 === 0 ? 'rgba(252,252,252,0.95)' : 'rgba(248,250,248,0.95)');
            pos += dhnPx;
          }
        } else {
          // Model T: [A-halls][CORE][B-halls]
          const isVR4 = xpu4.variant === 'vr';
          const coreFt = bldgGet('Model T', isVR4 ? 'coreVR' : 'coreTPU') || (isVR4 ? 225 : 275);
          const corePx = coreFt * S.scale;
          const nH = Math.max(1, pl.dh);
          const hallPx = Math.max(1, (longPx - corePx) / nH);
          const halfA = Math.floor(nH / 2);
          // A-side halls
          for (let h = 0; h < halfA; h++) strip(h * hallPx, hallPx, 'rgba(252,252,252,0.95)');
          // Middle hall if odd
          if (nH % 2 === 1) strip(halfA * hallPx, hallPx, 'rgba(252,252,252,0.95)');
          // Core block — darker/bluer gray
          const corePos = halfA * hallPx + (nH % 2 === 1 ? hallPx : 0);
          strip(corePos, corePx, 'rgba(234,238,240,0.95)');
          // B-side halls
          const bStart = corePos + corePx;
          for (let h = 0; h < halfA; h++)
            strip(bStart + h * hallPx, hallPx, 'rgba(252,252,252,0.95)');
        }
      }
      // Hall zone dividers — correctly placed at actual zone boundaries
      {
        const nH = pl.dh || 1;
        const longPx2 = isH ? pl.dcL : pl.dcW,
          shortPx2 = isH ? pl.dcW : pl.dcL;
        const ph4b = S.phases.find((p) => p.id === pl.phaseId) || {};
        const xpu4b = XPUS.find((x) => x.id === ph4b.xpuId) || XPUS[2];
        const isKsTmpl = pl.template === 'Kanso';
        const isVRb = xpu4b.variant === 'vr';
        ctx.save();
        ctx.strokeStyle = 'rgba(80,80,80,0.30)';
        ctx.lineWidth = 0.5 * iz;
        ctx.setLineDash([4 * iz, 4 * iz]);
        const drawDiv = (pos) => {
          ctx.beginPath();
          if (isH) {
            ctx.moveTo(dcX, dcY + pos);
            ctx.lineTo(dcX + shortPx2, dcY + pos);
          } else {
            ctx.moveTo(dcX + pos, dcY);
            ctx.lineTo(dcX + pos, dcY + shortPx2);
          }
          ctx.stroke();
        };
        if (isKsTmpl) {
          // Kanso: SVC | DH-1 | DH-2 | ...
          const svcPx2 = (bldgGet('Kanso', 'serviceBlock') || 135) * S.scale;
          const dh1Px2 = (bldgGet('Kanso', 'dh1') || 379) * S.scale;
          const dhnPx2 = (bldgGet('Kanso', 'dhn') || 329) * S.scale;
          drawDiv(svcPx2);
          let pos2 = svcPx2 + dh1Px2;
          for (let h2 = 1; h2 < nH; h2++) {
            drawDiv(pos2);
            pos2 += dhnPx2;
          }
        } else {
          // Model T: [A-halls] [CORE] [B-halls]
          // Dividers at actual zone boundaries, NOT uniform nH splits
          const coreFtb = bldgGet('Model T', isVRb ? 'coreVR' : 'coreTPU') || (isVRb ? 225 : 275);
          const corePxb = coreFtb * S.scale;
          const hallPxb = Math.max(1, (longPx2 - corePxb) / nH);
          const halfAb = Math.floor(nH / 2);
          // A-side internal dividers
          for (let h = 1; h < halfAb; h++) drawDiv(h * hallPxb);
          // A / Core boundary
          const corePosb = halfAb * hallPxb + (nH % 2 === 1 ? hallPxb : 0);
          if (halfAb > 0) drawDiv(corePosb);
          // Core / B boundary
          const bStartb = corePosb + corePxb;
          if (halfAb > 0) drawDiv(bStartb);
          // B-side internal dividers
          for (let h = 1; h < halfAb; h++) drawDiv(bStartb + h * hallPxb);
          // If odd total, draw single middle hall boundaries
          if (nH % 2 === 1 && nH > 1) {
            if (halfAb === 0) drawDiv(hallPxb); // 1-hall edge case handled above
          }
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 4b. DC building body outline — heavier inner line
    ctx.strokeStyle = isConf ? '#880000' : 'rgba(30,30,30,0.80)';
    ctx.lineWidth = 1.5 * iz;
    ctx.setLineDash([]);
    ctx.strokeRect(dcX, dcY, pl.dcW, pl.dcL);

    // 5. Site border — black ink (Revit medium weight); dashed on conflict
    ctx.strokeStyle = isConf ? '#990000' : isSel ? '#1D4ED8' : '#1A1A1A';
    ctx.lineWidth = (isSel ? 2.5 : 1.8) * iz;
    if (isConf) ctx.setLineDash([8 * iz, 4 * iz]);
    ctx.strokeRect(pl.x, pl.y, pl.pw, pl.ph);
    ctx.setLineDash([]);
    // DC building border — solid
    ctx.strokeStyle = isConf ? 'rgba(220,50,50,0.7)' : 'rgba(0,0,0,0.70)';
    ctx.lineWidth = 1.5 * iz;
    ctx.strokeRect(dcX, dcY, pl.dcW, pl.dcL);
    // Ring road inner boundary
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = iz;
    ctx.strokeRect(pl.x + rrPx, pl.y + rrPx, pl.pw - 2 * rrPx, pl.ph - 2 * rrPx);

    // Delineation lines — hall/core zone boundaries
    if (S.scale && !isConf) {
      const isKsTmpl = pl.template === 'Kanso';
      const longPx5 = isH ? pl.dcL : pl.dcW,
        shortPx5 = isH ? pl.dcW : pl.dcL;
      const line = (pos, heavy) => {
        if (pos <= 0 || pos >= longPx5) return;
        ctx.strokeStyle = heavy ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.28)';
        ctx.lineWidth = (heavy ? 1.5 : 0.8) * iz;
        ctx.beginPath();
        if (isH) {
          ctx.moveTo(dcX, dcY + pos);
          ctx.lineTo(dcX + shortPx5, dcY + pos);
        } else {
          ctx.moveTo(dcX + pos, dcY);
          ctx.lineTo(dcX + pos, dcY + shortPx5);
        }
        ctx.stroke();
      };

      if (isKsTmpl) {
        const svcPx = (bldgGet('Kanso', 'serviceBlock') || 135) * S.scale;
        const dh1Px = (bldgGet('Kanso', 'dh1') || 379) * S.scale;
        const dhnPx = (bldgGet('Kanso', 'dhn') || 329) * S.scale;
        line(svcPx, true); // SVC → DH-1 boundary (heavy)
        if (pl.dh > 1) line(svcPx + dh1Px, true); // DH-1 → DH-2 (heavy)
        for (let h = 2; h < pl.dh; h++) line(svcPx + dh1Px + (h - 1) * dhnPx, false); // DH-n boundaries
        // SVC label
        if (svcPx > 20 * iz) {
          ctx.fillStyle = 'rgba(80,60,110,0.70)';
          ctx.font = _font(Math.max(7, 8 * iz), true);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const lx = isH ? dcX + shortPx5 / 2 : dcX + svcPx / 2;
          const ly = isH ? dcY + svcPx / 2 : dcY + shortPx5 / 2;
          if (svcPx > 22 * iz) ctx.fillText('SVC', lx, ly);
        }
      } else {
        const ph5 = S.phases.find((p) => p.id === pl.phaseId) || {};
        const xpu5 = XPUS.find((x) => x.id === ph5.xpuId) || XPUS[2];
        const isVR5 = xpu5.variant === 'vr';
        const coreFt5 = bldgGet('Model T', isVR5 ? 'coreVR' : 'coreTPU') || (isVR5 ? 225 : 275);
        const corePx5 = coreFt5 * S.scale;
        const nH5 = Math.max(1, pl.dh);
        const hallPx5 = Math.max(1, (longPx5 - corePx5) / nH5);
        const halfA5 = Math.floor(nH5 / 2);
        const corePos5 = halfA5 * hallPx5 + (nH5 % 2 === 1 ? hallPx5 : 0);
        // Hall-to-hall dividers (light)
        for (let h = 1; h < halfA5; h++) line(h * hallPx5, false);
        // Hall-core boundaries (heavy)
        line(corePos5, true);
        line(corePos5 + corePx5, true);
        // B-side hall dividers (light)
        for (let h = 1; h < halfA5; h++) line(corePos5 + corePx5 + h * hallPx5, false);
        // CORE label if room
        if (corePx5 > 20 * iz) {
          ctx.fillStyle = 'rgba(50,55,100,0.65)';
          ctx.font = _font(Math.max(7, 8 * iz), true);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const lx = isH ? dcX + shortPx5 / 2 : dcX + corePos5 + corePx5 / 2;
          const ly = isH ? dcY + corePos5 + corePx5 / 2 : dcY + shortPx5 / 2;
          if (corePx5 > 24 * iz) ctx.fillText('CORE', lx, ly);
        }
      }
      ctx.setLineDash([]);
    }

    // 6. DC label + phase name inside the building rect
    const dcCx = dcX + pl.dcW / 2,
      dcCy = dcY + pl.dcL / 2;
    const dcPxH = pl.dcL;
    const fs = Math.max(7, Math.min(12 * iz, 14));
    const lh = fs * 1.25;
    const phRef = S.phases.find((p) => p.id === pl.phaseId) || {};
    const xpuName = phRef.xpuId || '';
    const phaseName = phRef.label || phRef.name || '';
    const itStr = pl.itLoadDC != null ? `${pl.itLoadDC.toFixed(0)} MW IT` : '';
    const dhStr = `${pl.dh} DH · ${xpuName}`;
    const dimStr = `${pl.dcWFt}×${pl.dcLFt} ft`;
    const worldLH = lh / S.zoom;
    const linesAvail = Math.floor(dcPxH / (worldLH + 1));
    const lines = [];
    if (linesAvail >= 1)
      lines.push({ t: pl.label, bold: true, col: isConf ? '#DC2626' : '#111111' });
    if (linesAvail >= 2)
      lines.push({ t: phaseName, bold: false, col: 'rgba(60,60,60,0.65)', sz: fs * 0.85 }); // phase: muted annotation
    if (linesAvail >= 3) lines.push({ t: dhStr, bold: false, col: 'rgba(0,0,0,0.68)' });
    if (linesAvail >= 4) lines.push({ t: itStr, bold: false, col: 'rgba(0,0,0,0.60)' });
    const svcp = pl.svc || 0;
    const hasRoom = dcPxH > worldLH * 6 && svcp < dcPxH * 0.15;
    if (linesAvail >= 5 && hasRoom) lines.push({ t: dimStr, bold: false, col: 'rgba(0,0,0,0.45)' });

    const totalH = (lines.length - 1) * lh;
    let ly = dcCy - totalH / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ln of lines) {
      const lsz = ln.sz || fs;
      ctx.font = _font(lsz, ln.bold);
      if (ln.t) {
        ctx.fillStyle = ln.col;
        ctx.fillText(ln.t, dcCx, ly);
      }
      ly += lh;
    }

    // 7a. Security setback warning ring (amber dashed, 120ft boundary too close)
    if (pl.sbWarnings && pl.sbWarnings.length && S.scale) {
      const off = 120 * S.scale;
      ctx.strokeStyle = 'rgba(240,180,0,0.85)';
      ctx.lineWidth = 2 * iz;
      ctx.setLineDash([8 * iz, 5 * iz]);
      ctx.strokeRect(pl.x - off, pl.y - off, pl.pw + 2 * off, pl.ph + 2 * off);
      ctx.setLineDash([]);
      // Label
      const wfs = Math.max(7, 9 * iz);
      ctx.font = _font(wfs, true);
      ctx.fillStyle = '#F0B400';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('< 120ft SETBACK', pl.x + pl.pw / 2, pl.y - off - 4 * iz);
    }

    // 7. Selection handle + lock badge
    if (pl.locked) {
      // Lock badge: small icon in top-left corner of site footprint
      const bs = Math.max(10, 12 * iz);
      ctx.fillStyle = 'rgba(6,9,15,0.80)';
      ctx.fillRect(pl.x + 2 * iz, pl.y + 2 * iz, bs, bs);
      ctx.font = _font(Math.max(7, 9 * iz), false);
      ctx.fillStyle = '#FFD700';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', pl.x + 2 * iz + bs / 2, pl.y + 2 * iz + bs / 2);
    }
    if (isSel) {
      ctx.strokeStyle = pl.color;
      ctx.lineWidth = 2 * iz;
      ctx.setLineDash([6 * iz, 3 * iz]);
      ctx.strokeRect(pl.x - 5 * iz, pl.y - 5 * iz, pl.pw + 10 * iz, pl.ph + 10 * iz);
      ctx.setLineDash([]);
      const hx = pl.x + pl.pw + 5 * iz,
        hy = pl.y - 5 * iz,
        hr = 9 * iz;
      ctx.beginPath();
      ctx.arc(hx, hy, hr, Math.PI * 0.1, Math.PI * 1.5);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 * iz;
      ctx.stroke();
      ctx.font = _font(Math.max(7, 9 * iz), true);
      ctx.fillStyle = 'rgba(6,9,15,0.75)';
      ctx.fillRect(pl.x + 2 * iz, pl.y + 2 * iz, 22 * iz, 12 * iz);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(pl.orientation === 'v' ? '↕ V' : '↔ H', pl.x + 4 * iz, pl.y + 3 * iz);
    }
  }
}

// ─── Dimension callouts between adjacent DC buildings ─────────
// Shows gap in feet between nearest edges of adjacent buildings.
function rDimensions(iz) {
  if (!S.scale || S.placements.length < 2) return;
  const GAP_SHOW = 400 * S.scale; // only show if gap ≤400 ft on screen
  const MIN_PX = 6 * iz; // minimum arrow length to draw();
  const pls = S.placements;

  for (let i = 0; i < pls.length; i++) {
    for (let j = i + 1; j < pls.length; j++) {
      const a = pls[i],
        b = pls[j];
      // Horizontal gap: buildings side by side (overlapping in Y)
      const yOverlap = Math.max(0, Math.min(a.y + a.ph, b.y + b.ph) - Math.max(a.y, b.y));
      if (yOverlap > a.ph * 0.3) {
        const left = a.x + a.pw < b.x ? { l: a, r: b } : b.x + b.pw < a.x ? { l: b, r: a } : null;
        if (left) {
          const gapPx = left.r.x - (left.l.x + left.l.pw);
          if (gapPx > 0 && gapPx <= GAP_SHOW) {
            const gapFt = Math.round(gapPx / S.scale);
            const midY = Math.max(left.l.y, left.r.y) + Math.min(left.l.ph, left.r.ph) * 0.5;
            const x0 = left.l.x + left.l.pw,
              x1 = left.r.x,
              mx = (x0 + x1) / 2,
              my = midY;
            // Tick marks
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = iz;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(x0, my - 8 * iz);
            ctx.lineTo(x0, my + 8 * iz);
            ctx.moveTo(x1, my - 8 * iz);
            ctx.lineTo(x1, my + 8 * iz);
            ctx.stroke();
            // Arrow line
            ctx.beginPath();
            ctx.moveTo(x0 + 3 * iz, my);
            ctx.lineTo(x1 - 3 * iz, my);
            ctx.stroke();
            // Label
            const fs = Math.max(8, 9 * iz);
            ctx.font = _font(fs, true);
            ctx.fillStyle = '#111111';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`${gapFt} ft`, mx, my - 2 * iz);
            // (strokeText removed — no duplication)
          }
        }
      }
      // Vertical gap: buildings stacked (overlapping in X)
      const xOverlap = Math.max(0, Math.min(a.x + a.pw, b.x + b.pw) - Math.max(a.x, b.x));
      if (xOverlap > a.pw * 0.3) {
        const top =
          a.y + a.ph < b.y ? { t: a, bot: b } : b.y + b.ph < a.y ? { t: b, bot: a } : null;
        if (top) {
          const gapPx = top.bot.y - (top.t.y + top.t.ph);
          if (gapPx > 0 && gapPx <= GAP_SHOW) {
            const gapFt = Math.round(gapPx / S.scale);
            const midX = Math.max(top.t.x, top.bot.x) + Math.min(top.t.pw, top.bot.pw) * 0.5;
            const y0 = top.t.y + top.t.ph,
              y1 = top.bot.y,
              mx = midX + 20 * iz,
              my = (y0 + y1) / 2;
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = iz;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(mx - 8 * iz, y0);
            ctx.lineTo(mx + 8 * iz, y0);
            ctx.moveTo(mx - 8 * iz, y1);
            ctx.lineTo(mx + 8 * iz, y1);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(mx, y0 + 3 * iz);
            ctx.lineTo(mx, y1 - 3 * iz);
            ctx.stroke();
            const fs = Math.max(8, 9 * iz);
            ctx.font = _font(fs, true);
            ctx.save();
            ctx.translate(mx + 3 * iz, my);
            ctx.rotate(-Math.PI / 2);
            ctx.fillStyle = '#333333';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${gapFt} ft`, 0, 0);
            ctx.restore();
          }
        }
      }
    }
  }
}

function rSubstations(iz) {
  if (!S.scale || !S.substations.length) return;
  for (let i = 0; i < S.substations.length; i++) {
    const sub = S.substations[i];
    const isSel = S.selSubIdx === i;
    const [r, g, b] = [55, 65, 81];
    const isConf = sub.conflict;
    const { x, y, pw, ph } = sub;

    // Hatch fill
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, pw, ph);
    ctx.clip();
    // White fill + diagonal cross-hatch (Revit electrical equipment convention)
    ctx.fillStyle = 'rgba(252,252,250,0.92)';
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.55)`;
    ctx.lineWidth = Math.max(0.4, 0.5 * iz);
    const sp = 16 * iz;
    for (let hx = x - ph; hx < x + pw + ph; hx += sp) {
      ctx.beginPath();
      ctx.moveTo(hx, y);
      ctx.lineTo(hx + ph, y + ph);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx + ph, y);
      ctx.lineTo(hx, y + ph);
      ctx.stroke();
    }
    ctx.restore();

    // Security setback warning ring
    if (sub.sbWarnings && sub.sbWarnings.length && S.scale) {
      const off = 120 * S.scale;
      ctx.strokeStyle = 'rgba(240,180,0,0.85)';
      ctx.lineWidth = 2 * iz;
      ctx.setLineDash([8 * iz, 5 * iz]);
      ctx.strokeRect(x - off, y - off, pw + 2 * off, ph + 2 * off);
      ctx.setLineDash([]);
    }

    // MV reach circle (2500 ft threshold reference)
    if (S.scale && !isConf) {
      const threshPx = MV_THRESHOLD_FT * S.scale;
      const subCx = x + pw / 2,
        subCy = y + ph / 2;
      ctx.beginPath();
      ctx.arc(subCx, subCy, threshPx, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${r},${g},${b},0.12)`;
      ctx.lineWidth = iz;
      ctx.setLineDash([4 * iz, 6 * iz]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Lock badge
    if (sub.locked) {
      const bs = Math.max(10, 12 * iz);
      ctx.fillStyle = 'rgba(6,9,15,0.80)';
      ctx.fillRect(x + 2 * iz, y + 2 * iz, bs, bs);
      ctx.font = _font(Math.max(7, 9 * iz), false);
      ctx.fillStyle = '#FFD700';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', x + 2 * iz + bs / 2, y + 2 * iz + bs / 2);
    }

    // Border
    ctx.strokeStyle = isConf ? '#F85149' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = (isSel ? 4 : 3) * iz;
    if (isConf) ctx.setLineDash([8 * iz, 4 * iz]);
    ctx.strokeRect(x, y, pw, ph);
    ctx.setLineDash([]);
    // Colored inner border
    ctx.strokeStyle = isConf ? '#F85149' : `rgba(${r},${g},${b},0.9)`;
    ctx.lineWidth = iz;
    ctx.strokeRect(x + 2 * iz, y + 2 * iz, pw - 4 * iz, ph - 4 * iz);

    // Label
    const cx2 = x + pw / 2,
      cy2 = y + ph / 2;
    const fs = Math.max(9, 13 * iz);
    const drawSubTxt = (txt, tx, ty, f) => {
      ctx.font = f || _font(fs, true);
      ctx.fillText(txt, tx, ty);
    };
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawSubTxt(sub.label, cx2, cy2 - fs * 0.7);
    ctx.fillStyle = '#333333';
    drawSubTxt(
      `${sub.voltage}kV / ${sub.buildingCount}-bldg`,
      cx2,
      cy2 + fs * 0.3,
      _font(Math.max(8, 10 * iz), false),
    );
    if (S.scale) {
      ctx.fillStyle = '#555555';
      drawSubTxt(
        `${sub.topology || 'AIS'} · ${sub.wFt}×${sub.hFt} ft`,
        cx2,
        cy2 + fs * 1.3,
        _font(Math.max(7, 9 * iz), false),
      );
    }

    if (isSel) {
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 2 * iz;
      ctx.setLineDash([6 * iz, 3 * iz]);
      ctx.strokeRect(x - 5 * iz, y - 5 * iz, pw + 10 * iz, ph + 10 * iz);
      ctx.setLineDash([]);
    }
  }
}

function deletePond(id) {
  pushUndo();
  S.ponds = S.ponds.filter((p) => p.id !== id);
  S._pondDelBtns = [];
  _recheckAllConflicts();
  updateResults();
  draw();
}
function rPonds(iz) {
  S._pondDelBtns = [];
  if (!S.scale || !S.ponds.length) return;
  for (let i = 0; i < S.ponds.length; i++) {
    const p = S.ponds[i];
    const isConf = p.conflict;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, p.y, p.pw, p.ph);
    ctx.clip();
    ctx.fillStyle = 'rgba(147,197,253,0.42)';
    ctx.fillRect(p.x, p.y, p.pw, p.ph);
    // Wave hatch
    ctx.strokeStyle = 'rgba(96,165,250,0.60)';
    ctx.lineWidth = iz;
    const ws = 18 * iz;
    for (let wy = p.y + ws / 2; wy < p.y + p.ph; wy += ws) {
      ctx.beginPath();
      for (let wx = p.x; wx <= p.x + p.pw; wx += 4 * iz) {
        const dy = Math.sin(((wx - p.x) / ws) * Math.PI * 2) * 3 * iz;
        wx === p.x ? ctx.moveTo(wx, wy + dy) : ctx.lineTo(wx, wy + dy);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = isConf ? '#DC2626' : 'rgba(37,99,235,0.85)';
    ctx.lineWidth = 2 * iz;
    if (isConf) ctx.setLineDash([8 * iz, 4 * iz]);
    ctx.strokeRect(p.x, p.y, p.pw, p.ph);
    ctx.setLineDash([]);
    // Corner resize handles
    const hr = 5 * iz;
    const corners = [
      { x: p.x, y: p.y },
      { x: p.x + p.pw, y: p.y },
      { x: p.x + p.pw, y: p.y + p.ph },
      { x: p.x, y: p.y + p.ph },
    ];
    for (const v of corners) {
      ctx.beginPath();
      ctx.arc(v.x, v.y, hr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(37,99,235,0.85)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = iz;
      ctx.stroke();
    }
    // Delta badge if manually resized
    if (p.requiredAcFt != null && Math.abs(p.acFt - p.requiredAcFt) > 0.01) {
      const delta = p.acFt - p.requiredAcFt;
      const sign = delta > 0 ? '+' : '';
      const badgeTxt = `${sign}${delta.toFixed(2)} ac vs required`;
      const fs2 = Math.max(7, 8 * iz);
      ctx.font = _font(fs2, true);
      ctx.fillStyle = delta > 0 ? '#16A34A' : '#DC2626';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(badgeTxt, p.x + p.pw / 2, p.y - 3 * iz);
    }
    const cx = p.x + p.pw / 2,
      cy = p.y + p.ph / 2;
    const fs = Math.max(9, 11 * iz);
    ctx.font = _font(fs, true);
    ctx.fillStyle = isConf ? '#DC2626' : '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POND', cx, cy - fs * 0.8);
    ctx.font = _font(Math.max(7, 9 * iz), true);
    ctx.fillStyle = '#111111';
    ctx.fillText(`${p.acFt.toFixed(2)} ac`, cx, cy + fs * 0.8);
  }
}

function rPOI(iz) {
  if (!S.poi) return;
  const { x, y } = S.poi;
  const r = 10 * iz;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(232,168,56,0.2)';
  ctx.fill();
  ctx.strokeStyle = SUB_COLOR;
  ctx.lineWidth = 2 * iz;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 1.4, y);
  ctx.lineTo(x + r * 1.4, y);
  ctx.moveTo(x, y - r * 1.4);
  ctx.lineTo(x, y + r * 1.4);
  ctx.strokeStyle = SUB_COLOR;
  ctx.lineWidth = 1.5 * iz;
  ctx.stroke();
  ctx.font = _font(Math.max(8, 10 * iz), true);
  ctx.fillStyle = SUB_COLOR;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('POI', x, y - r - 3 * iz);
}

function rWindArrow(iz) {
  if (S.windDirDeg == null || !S.showWindRose) return;
  if (!S.envelope && !S.img) return;

  // Position: user-dragged or auto top-right of site
  let cx, cy;
  if (S.windRosePos) {
    cx = S.windRosePos.x;
    cy = S.windRosePos.y;
  } else {
    const bb = S.envelope
      ? bBox(S.envelope)
      : S.img
        ? { x: 0, y: 0, w: S.imgW, h: S.imgH }
        : { x: 0, y: 0, w: 3000 / S.zoom, h: 2000 / S.zoom };
    cx = bb.x + bb.w - 80 * iz;
    cy = bb.y + 80 * iz;
  }

  const R = 38 * iz; // ring radius
  const PAD = 14 * iz; // card padding beyond ring

  // ── Card background (white, minimal border) ───────────────────
  ctx.save();
  const cardX = cx - R - PAD,
    cardY = cy - R - PAD;
  const cardW = (R + PAD) * 2,
    cardH = (R + PAD) * 2 + 18 * iz; // extra for label below
  // Shadow
  ctx.shadowColor = 'rgba(0,0,0,0.10)';
  ctx.shadowBlur = 8 * iz;
  ctx.shadowOffsetY = 2 * iz;
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 4 * iz);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // Border
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = iz * 0.8;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 4 * iz);
  ctx.stroke();

  // ── Outer ring (thin, light) ───────────────────────────────────
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.10)';
  ctx.lineWidth = iz;
  ctx.stroke();

  // ── 8 minor tick marks ────────────────────────────────────────
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = iz;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const inner = i % 2 === 0 ? R * 0.84 : R * 0.88;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
    ctx.stroke();
  }

  // ── Cardinal labels (N E S W) ────────────────────────────────
  const cardinals = [
    { a: 0, l: 'N', bold: true },
    { a: 90, l: 'E', bold: false },
    { a: 180, l: 'S', bold: false },
    { a: 270, l: 'W', bold: false },
  ];
  for (const { a, l, bold } of cardinals) {
    const ra = (a * Math.PI) / 180;
    const lx = cx + Math.sin(ra) * (R * 0.62),
      ly = cy - Math.cos(ra) * (R * 0.62);
    ctx.font = _font(Math.max(6, 7.5 * iz), bold);
    ctx.fillStyle = bold ? '#0F172A' : 'rgba(0,0,0,0.45)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(l, lx, ly);
  }

  // ── Wind direction arrow (FROM direction = arrow points TOWARD origin) ──
  const wr = (S.windDirDeg * Math.PI) / 180;
  const arrowLen = R * 0.72;
  // Tail (upwind origin)
  const tx = cx + Math.sin(wr) * arrowLen,
    ty = cy - Math.cos(wr) * arrowLen;
  // Head (downwind)
  const hx = cx - Math.sin(wr) * arrowLen * 0.5,
    hy = cy + Math.cos(wr) * arrowLen * 0.5;

  // Arrow shaft — thick, accent blue
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(hx, hy);
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2.5 * iz;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Arrowhead
  const hs = 6 * iz;
  const px = Math.cos(wr),
    py = Math.sin(wr);
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx + Math.sin(wr) * hs * 1.8 - px * hs, hy - Math.cos(wr) * hs * 1.8 - py * hs);
  ctx.lineTo(hx + Math.sin(wr) * hs * 1.8 + px * hs, hy - Math.cos(wr) * hs * 1.8 + py * hs);
  ctx.closePath();
  ctx.fillStyle = '#2563EB';
  ctx.fill();

  // North indicator dot (ring centre)
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5 * iz, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();

  // ── Direction label below card ────────────────────────────────
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const dirLabel = dirs[Math.round(S.windDirDeg / 22.5) % 16] || '';
  ctx.font = _font(Math.max(6, 7 * iz), true);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${S.windDirDeg}° ${dirLabel}`, cx, cy + R + PAD * 0.3);

  // ── Drag cursor indicator (when user has moved it) ───────────────
  if (S.windRosePos) {
    ctx.strokeStyle = 'rgba(37,99,235,0.25)';
    ctx.lineWidth = iz;
    ctx.setLineDash([2 * iz, 3 * iz]);
    ctx.beginPath();
    ctx.rect(cardX - iz, cardY - iz, cardW + 2 * iz, cardH + 2 * iz);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function rCalib(iz) {
  if (!S.calibPts.length && !S.calibSnap) return;
  const HANDLE = 10 * iz;

  // Line between points
  if (S.calibPts.length === 2) {
    const [a, b] = S.calibPts;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(255,215,0,0.8)';
    ctx.lineWidth = 2 * iz;
    ctx.setLineDash([8 * iz, 4 * iz]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (S.scale && S.calibFt) {
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      const fs = Math.max(9, 11 * iz);
      ctx.font = _font(fs, true);
      ctx.fillStyle = '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${S.calibFt} ft`, mx, my - 10 * iz);
    }
  }

  // If 1 point set and Shift held, draw axis-lock preview line
  if (S.calibPts.length === 1 && S.shiftDown && S.calibSnap) {
    const a = S.calibPts[0];
    const mw = S.mouseW;
    const dx = Math.abs(mw.x - a.x),
      dy = Math.abs(mw.y - a.y);
    const ex = dx >= dy ? mw.x : a.x,
      ey = dx >= dy ? a.y : mw.y;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(59,130,246,0.6)';
    ctx.lineWidth = 1.5 * iz;
    ctx.setLineDash([6 * iz, 3 * iz]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = _font(Math.max(7, 9 * iz), false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#3B82F6';
    ctx.fillText(dx >= dy ? 'H-LOCK' : 'V-LOCK', (a.x + ex) / 2, (a.y + ey) / 2 - 4 * iz);
  }

  // Draggable handle circles
  S.calibPts.forEach((pt, i) => {
    const isDragging = S.drag?.type === 'calib' && S.drag.idx === i;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, HANDLE, 0, Math.PI * 2);
    ctx.fillStyle = isDragging ? '#FFF176' : '#FFD700';
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2 * iz;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pt.x - HANDLE * 0.5, pt.y);
    ctx.lineTo(pt.x + HANDLE * 0.5, pt.y);
    ctx.moveTo(pt.x, pt.y - HANDLE * 0.5);
    ctx.lineTo(pt.x, pt.y + HANDLE * 0.5);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 1.5 * iz;
    ctx.stroke();
    ctx.font = _font(Math.max(7, 9 * iz), true);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(i + 1, pt.x, pt.y + HANDLE * 0.9);
  });

  // ── Loupe overlay (screen-space) ─────────────────────────────────
  if (S.calibSnap && S.img && S.mode === 'calib') {
    const dpr = _dpr || 1;
    // Compute snapped cursor position (axis-lock preview)
    let wx = S.mouseW.x,
      wy = S.mouseW.y;
    if (S.calibPts.length === 1 && S.shiftDown) {
      const a = S.calibPts[0];
      const dx = Math.abs(wx - a.x),
        dy = Math.abs(wy - a.y);
      if (dx >= dy) wy = a.y;
      else wx = a.x;
    }
    // Screen position of (snapped) cursor
    const sx = wx * S.zoom + S.panX,
      sy = wy * S.zoom + S.panY;
    const LOUPE_R = 72,
      ZOOM_F = 4;
    const lx = sx + 96,
      ly = sy - 96; // loupe center (offset top-right)
    // Keep loupe inside canvas
    const W = cv.width / dpr,
      H = cv.height / dpr;
    const clx = Math.min(W - LOUPE_R - 4, Math.max(LOUPE_R + 4, lx));
    const cly = Math.min(H - LOUPE_R - 4, Math.max(LOUPE_R + 4, ly));

    ctx.save();
    ctx.resetTransform();
    ctx.scale(dpr, dpr);

    // Clip circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(clx, cly, LOUPE_R, 0, Math.PI * 2);
    ctx.clip();
    // White background
    ctx.fillStyle = '#FAFAFA';
    ctx.fillRect(clx - LOUPE_R, cly - LOUPE_R, LOUPE_R * 2, LOUPE_R * 2);
    // Magnified image
    const srcW = (LOUPE_R * 2) / ZOOM_F;
    const srcX = wx - srcW / 2,
      srcY = wy - srcW / 2;
    if (srcX >= 0 && srcY >= 0 && srcX + srcW <= S.imgW && srcY + srcW <= S.imgH) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        S.img,
        srcX,
        srcY,
        srcW,
        srcW,
        clx - LOUPE_R,
        cly - LOUPE_R,
        LOUPE_R * 2,
        LOUPE_R * 2,
      );
    }
    ctx.restore(); // pop clip

    // Loupe border
    ctx.beginPath();
    ctx.arc(clx, cly, LOUPE_R, 0, Math.PI * 2);
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Fine crosshair at loupe center
    const CH = LOUPE_R * 0.32;
    ctx.strokeStyle = 'rgba(239,68,68,0.9)';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(clx - CH, cly);
    ctx.lineTo(clx - 4, cly);
    ctx.moveTo(clx + 4, cly);
    ctx.lineTo(clx + CH, cly);
    ctx.moveTo(clx, cly - CH);
    ctx.lineTo(clx, cly - 4);
    ctx.moveTo(clx, cly + 4);
    ctx.lineTo(clx, cly + CH);
    ctx.stroke();
    // Center dot
    ctx.beginPath();
    ctx.arc(clx, cly, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239,68,68,0.9)';
    ctx.fill();

    // Point label (pt 1 or pt 2)
    const ptLabel = `PT ${S.calibPts.length + 1}`;
    ctx.font = '700 8px ' + _FF;
    ctx.fillStyle = '#1D4ED8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(ptLabel, clx, cly - LOUPE_R - 3);

    // Connector line from cursor to loupe
    ctx.strokeStyle = 'rgba(29,78,216,0.35)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(clx, cly);
    ctx.stroke();
    ctx.setLineDash([]);

    // Axis-lock label under loupe if active
    if (S.calibPts.length === 1 && S.shiftDown) {
      const a = S.calibPts[0];
      const dx = Math.abs(S.mouseW.x - a.x),
        dy = Math.abs(S.mouseW.y - a.y);
      const lockLabel = dx >= dy ? 'H-LOCK' : 'V-LOCK';
      ctx.font = '700 7.5px ' + _FF;
      ctx.fillStyle = '#3B82F6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(lockLabel, clx, cly + LOUPE_R + 3);
    }

    ctx.restore(); // pop resetTransform/scale
  }
}
function _revitPen(type, col) {
  return REVIT_PEN[type] || (col ? col.replace('#', '') : '444444');
}

function drawHatch(poly, col, pattern, spacingW, alpha) {
  if (!poly || poly.length < 3) return;
  const iz = 1 / S.zoom;
  const [r, g, b] = hexRGB(col);
  const sp = spacingW * iz;
  const xs = poly.map((p) => p.x),
    ys = poly.map((p) => p.y);
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    x1 = Math.max(...xs),
    y1 = Math.max(...ys);
  const dn = Math.hypot(x1 - x0, y1 - y0) + sp * 2;
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;

  ctx.save();
  ctx.beginPath();
  poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = `rgba(${r},${g},${b},${alpha || 0.55})`;
  ctx.lineWidth = iz;
  ctx.setLineDash([]);

  const lines = (angle) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (let t = -dn; t <= dn; t += sp) {
      ctx.beginPath();
      ctx.moveTo(t, -dn);
      ctx.lineTo(t, dn);
      ctx.stroke();
    }
    ctx.restore();
  };
  if (pattern === 'diagonal_fw') lines(Math.PI / 4);
  else if (pattern === 'diagonal_bk') lines(-Math.PI / 4);
  else if (pattern === 'crosshatch') {
    lines(Math.PI / 4);
    lines(-Math.PI / 4);
  } else if (pattern === 'horizontal') lines(0);
  else if (pattern === 'vertical') lines(Math.PI / 2);
  else if (pattern === 'stipple') {
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha || 0.6})`;
    for (let y = y0; y < y1 + sp; y += sp)
      for (let x = x0; x < x1 + sp; x += sp) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5 * iz, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  ctx.restore();
}

// Constraint boundary line renderer: dashed lines only, no fill/hatch
// project_boundary uses classic dash-dot-dot; others use simple dash
function _rConstraintBorder(poly, col, type, iz) {
  // Border is now drawn inline in layer loop for non-PB types.
  // This function handles types that need special treatment.
  if (!poly || poly.length < 2) return;
  ctx.save();
  ctx.beginPath();
  poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  const pen = REVIT_PEN[type] || col || '#444';
  if (type === 'project_boundary') {
    // Surveyor P.L. dash-dot-dot — maximum weight
    ctx.strokeStyle = '#0A0A0A';
    ctx.lineWidth = 2 * iz;
    ctx.setLineDash([14 * iz, 4 * iz, 3 * iz, 4 * iz, 3 * iz, 4 * iz]);
  } else if (type === 'setback') {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1 * iz;
    ctx.setLineDash([4 * iz, 4 * iz]);
  } else if (type && type.startsWith('wetland')) {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.5 * iz;
    ctx.setLineDash([]);
  } else if (type && (type.startsWith('flood') || type === 'floodplain')) {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.2 * iz;
    ctx.setLineDash([6 * iz, 3 * iz]);
  } else if (type && (type.startsWith('line_') || type === 'corridor')) {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.5 * iz;
    ctx.setLineDash([10 * iz, 3 * iz, 2 * iz, 3 * iz]);
  } else if (type && (type.startsWith('gas_') || type === 'pipeline_gas')) {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.5 * iz;
    ctx.setLineDash([8 * iz, 3 * iz]);
  } else if (
    type &&
    (type.startsWith('water_') || type.startsWith('sewer') || type === 'pipeline_water')
  ) {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.2 * iz;
    ctx.setLineDash([10 * iz, 3 * iz]);
  } else if (type === 'road_row' || type === 'railroad' || type === 'railroad_abandon') {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.2 * iz;
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = pen;
    ctx.lineWidth = 1.2 * iz;
    ctx.setLineDash([6 * iz, 3 * iz]);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
// Draws Revit-style hatching inside a polygon using clip+lines.
// pts: polygon vertices; penCol: ink color; h: HATCH entry; iz: inverse zoom.
function _hatch(pts, penCol, h, iz) {
  if (!h || !pts || pts.length < 3) return;
  const sp = Math.max(3, h.s * iz); // spacing in canvas px; 3px floor prevents overdraw
  const bb = bBox(pts);
  const diag = Math.hypot(bb.w, bb.h) + sp * 4;
  const cx = bb.x + bb.w / 2,
    cy = bb.y + bb.h / 2;
  ctx.save();
  // Clip to polygon
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = penCol;
  ctx.lineWidth = Math.max(0.35, 0.45 * iz);
  ctx.setLineDash([]);

  function drawLines(angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad),
      sin = Math.sin(rad);
    const n = Math.ceil(diag / sp) + 2;
    ctx.beginPath();
    for (let i = -n; i <= n; i++) {
      const ox = cx - sin * i * sp,
        oy = cy + cos * i * sp;
      ctx.moveTo(ox - cos * diag, oy - sin * diag);
      ctx.lineTo(ox + cos * diag, oy + sin * diag);
    }
    ctx.stroke();
  }

  switch (h.p) {
    case 'diagonal_fw':
      drawLines(45);
      break;
    case 'diagonal_bk':
      drawLines(135);
      break;
    case 'horizontal':
      drawLines(0);
      break;
    case 'vertical':
      drawLines(90);
      break;
    case 'crosshatch':
      drawLines(45);
      drawLines(135);
      break;
    case 'tri':
      drawLines(45);
      drawLines(90);
      break; // 2-angle for pipelines
    case 'stipple': {
      const r = Math.max(0.6, 0.9 * iz);
      ctx.fillStyle = penCol;
      for (let xi = bb.x; xi < bb.x + bb.w + sp; xi += sp) {
        for (let yi = bb.y; yi < bb.y + bb.h + sp; yi += sp) {
          ctx.beginPath();
          ctx.arc(xi, yi, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'wavy': {
      // Sinusoidal lines — water/wetland convention
      const amp = sp * 0.38,
        freq = sp * 0.9;
      ctx.lineWidth = Math.max(0.35, 0.5 * iz);
      for (let y = bb.y - sp; y < bb.y + bb.h + sp; y += sp) {
        ctx.beginPath();
        for (let x = bb.x - sp; x <= bb.x + bb.w + sp; x += 2) {
          const wy = y + amp * Math.sin(((x - bb.x) * 2 * Math.PI) / freq);
          x === bb.x - sp ? ctx.moveTo(x, wy) : ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      break;
    }
    case 'brick': {
      // Staggered horizontal bars — road/rail convention
      const bh = sp * 0.55,
        gap = sp * 0.18;
      ctx.lineWidth = Math.max(0.4, 0.55 * iz);
      for (let row = 0, y = bb.y - sp; y < bb.y + bb.h + sp; y += sp, row++) {
        const offset = row % 2 === 0 ? 0 : sp * 1.1;
        for (let x = bb.x - sp + offset; x < bb.x + bb.w + sp; x += sp * 2.2) {
          ctx.beginPath();
          ctx.rect(x, y - bh / 2, sp * 1.8, bh);
          ctx.stroke();
        }
      }
      break;
    }
    case 'chevron': {
      // Zigzag / chevron — easement / utility direction
      const h2 = sp * 0.55;
      ctx.lineWidth = Math.max(0.35, 0.5 * iz);
      for (let row = 0, y = bb.y - sp; y < bb.y + bb.h + sp * 2; y += sp, row++) {
        ctx.beginPath();
        for (let x = bb.x - sp; x < bb.x + bb.w + sp; x += sp) {
          const base = y + (row % 2 === 0 ? 0 : sp / 2);
          ctx.moveTo(x, base);
          ctx.lineTo(x + sp / 2, base - h2);
          ctx.lineTo(x + sp, base);
        }
        ctx.stroke();
      }
      break;
    }
    case 'hex': {
      // Hexagonal grid — archaeological / cultural resources convention
      const R = sp * 0.58,
        hr = (R * Math.sqrt(3)) / 2;
      const dx = R * 1.5,
        dy = hr * 2;
      ctx.lineWidth = Math.max(0.3, 0.45 * iz);
      for (let row = 0, gy = bb.y - dy; gy < bb.y + bb.h + dy; gy += dy, row++) {
        for (let gx = bb.x - dx + (row % 2 === 0 ? 0 : R * 0.75); gx < bb.x + bb.w + dx; gx += dx) {
          ctx.beginPath();
          for (let a = 0; a < 6; a++) {
            const ax = gx + R * Math.cos(Math.PI / 6 + (a * Math.PI) / 3);
            const ay = gy + R * Math.sin(Math.PI / 6 + (a * Math.PI) / 3);
            a === 0 ? ctx.moveTo(ax, ay) : ctx.lineTo(ax, ay);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      break;
    }
    default:
      drawLines(45);
  }
  ctx.restore();
}

function rPoly(pts, col, isActive, fillAlpha) {
  // Legacy entry point — no fill, thin border, vertex dots
  if (pts.length < 2) return;
  const iz = 1 / S.zoom;
  const [r, g, b] = hexRGB(col);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = isActive ? '#fff' : col;
  ctx.lineWidth = (isActive ? 2 : 1.5) * iz;
  ctx.stroke();
  for (const v of pts) {
    ctx.beginPath();
    ctx.arc(v.x, v.y, 3 * iz, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${r},${g},${b},0.9)`;
    ctx.fill;
  }
}

// Thick solid elevation contour line with label. No polygon buffer -- single survey line.
function rContourLine(pts, col, label) {
  if (!pts || pts.length < 2) return;
  const iz = 1 / S.zoom;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  // Standard topo: sepia-brown, thin (0.35mm equiv for intermediate, 0.5mm for index)
  const isIndex = label && !/^Contour Line/.test(label);
  ctx.strokeStyle = REVIT_PEN.contour || '#6A5010';
  ctx.lineWidth = (isIndex ? 1.5 : 0.8) * iz;
  ctx.setLineDash([]);
  ctx.stroke();
  // Elevation label at midpoint (only if layer was renamed from default)
  const isDefault = /^Contour Line/.test(label);
  if (label && !isDefault && pts.length >= 2) {
    const mi = Math.floor(pts.length / 2);
    const p = pts[mi];
    const fs = Math.max(9, 10 * iz);
    ctx.font = _font(fs, true);
    const tw = ctx.measureText(label).width + 8 * iz;
    ctx.fillStyle = 'rgba(6,9,15,0.8)';
    ctx.fillRect(p.x - tw / 2, p.y - fs / 2 - 2 * iz, tw, fs + 4 * iz);
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y);
  }
}

// Live preview for polyline (contour) draw mode -- no closing line back to start
function rPolylineLive(pts, mouse, col) {
  const iz = 1 / S.zoom;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2 * iz;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.strokeStyle = col + '80';
  ctx.lineWidth = 2 * iz;
  ctx.setLineDash([5 * iz, 4 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const p of pts) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 * iz, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }
}
function rCenterline(pts, col) {
  if (pts.length < 2) return;
  const iz = 1 / S.zoom;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = col + '50';
  ctx.lineWidth = iz;
  ctx.setLineDash([4 * iz, 4 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);
}
// Inward polygon offset — miter join at each vertex
// Returns offset polygon (may self-intersect for large offsets on concave shapes)
function offsetPolyInward(poly, distPx) {
  if (poly.length < 3) return [];
  // Determine winding: positive area = CCW in screen coords (y flipped = CW visual)
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    area += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  // In canvas coords (Y-down): area>0 means visually CLOCKWISE.
  // Inward normal for a CW polygon needs sign=-1.
  const cw = area > 0;
  const sign = cw ? -1 : 1; // -1 for CW (typical user-drawn polygon), +1 for CCW
  const n = poly.length;
  const result = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n],
      curr = poly[i],
      next = poly[(i + 1) % n];
    const e1 = { x: curr.x - prev.x, y: curr.y - prev.y };
    const e2 = { x: next.x - curr.x, y: next.y - curr.y };
    const l1 = Math.hypot(e1.x, e1.y),
      l2 = Math.hypot(e2.x, e2.y);
    if (l1 < 0.1 || l2 < 0.1) {
      result.push({ ...curr });
      continue;
    }
    // Inward normal of each edge
    const n1 = { x: (sign * e1.y) / l1, y: (-sign * e1.x) / l1 };
    const n2 = { x: (sign * e2.y) / l2, y: (-sign * e2.x) / l2 };
    // Bisector
    const bx = n1.x + n2.x,
      by = n1.y + n2.y,
      bl = Math.hypot(bx, by);
    if (bl < 0.01) {
      result.push({ x: curr.x + n1.x * distPx, y: curr.y + n1.y * distPx });
      continue;
    }
    const dot = (bx / bl) * n1.x + (by / bl) * n1.y;
    const sc = Math.abs(dot) > 0.1 ? distPx / dot : distPx * 3; // cap miter
    result.push({
      x: curr.x + (bx / bl) * Math.min(Math.abs(sc), distPx * 4) * Math.sign(sc),
      y: curr.y + (by / bl) * Math.min(Math.abs(sc), distPx * 4) * Math.sign(sc),
    });
  }
  return result;
}

// Draw dashed inward setback lines from project_boundary layers
// Variable-offset inward polygon. edgeDistsPx: array of per-edge inward distances (px),
// cycled if shorter than poly.length.
// Offset a polygon inward with per-edge distances.
// edgeDists: array of {ft} one per edge, indexed 0...n-1.
// Edges are numbered 0...n-1 in polygon vertex order.
function offsetPolyPerEdge(poly, edgeDistsPx) {
  if (poly.length < 3) return [];
  const n = poly.length;
  // Determine winding (same as offsetPolyInward)
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  const cw = area > 0;
  const sign = cw ? -1 : 1;
  // For each edge i→(i+1), compute the offset edge line
  // Edge direction vector, inward normal, offset line as {px,py,dx,dy}
  const edges = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i],
      b = poly[(i + 1) % n];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) {
      edges.push(null);
      continue;
    }
    const nx = (sign * dy) / len,
      ny = (-sign * dx) / len; // inward normal
    const d = edgeDistsPx[i % edgeDistsPx.length] || 0;
    // Offset line: passes through (a + d*normal), direction (dx,dy)
    const ox = a.x + d * nx,
      oy = a.y + d * ny;
    edges.push({ ox, oy, dx, dy, len });
  }
  // Find vertex positions: intersection of adjacent offset edge lines
  const result = [];
  for (let i = 0; i < n; i++) {
    const e1 = edges[(i - 1 + n) % n],
      e2 = edges[i];
    if (!e1 || !e2) {
      result.push({ x: poly[i].x, y: poly[i].y });
      continue;
    }
    // Intersect two lines: e1 from (e1.ox,e1.oy) dir (e1.dx,e1.dy)
    //                      e2 from (e2.ox,e2.oy) dir (e2.dx,e2.dy)
    const denom = e1.dx * e2.dy - e1.dy * e2.dx;
    if (Math.abs(denom) < 1e-8) {
      // Parallel — use midpoint fallback
      result.push({ x: (e1.ox + e2.ox) / 2, y: (e1.oy + e2.oy) / 2 });
      continue;
    }
    const t = ((e2.ox - e1.ox) * e2.dy - (e2.oy - e1.oy) * e2.dx) / denom;
    result.push({ x: e1.ox + t * e1.dx, y: e1.oy + t * e1.dy });
  }
  return result;
}

// Get the compass direction label for a polygon edge
function _edgeCompass(a, b) {
  const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  // Outward normal direction for CW polygon in screen coords (Y-down)
  // rotate edge direction CCW by 90° to get outward normal
  const normAng = (ang - 90 + 360) % 360;
  // normAng=270 → North, 0 → East, 90 → South, 180 → West
  if (normAng >= 225 && normAng < 315) return 'N';
  if (normAng >= 315 || normAng < 45) return 'E';
  if (normAng >= 45 && normAng < 135) return 'S';
  return 'W'; // normAng in [135,225) = West
}

// Create a zoning setback layer from the selected property_boundary polygon
// offsets: {N:ft, S:ft, E:ft, W:ft}
function createZoningSetback(layerId, offsets) {
  if (!S.scale) return alert('Set the scale first (calibrate tool).');
  const ly = S.layers.find((l) => l.id === layerId);
  if (!ly || ly.type !== 'project_boundary' || !ly.polys.length) return;
  const poly = ly.polys[0];
  if (poly.length < 3) return;
  // Build per-edge distance array
  const edgeDistsPx = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const dir = _edgeCompass(a, b);
    const ft = parseFloat(offsets[dir]) || 0;
    edgeDistsPx.push(ft * S.scale);
  }
  const newPoly = offsetPolyPerEdge(poly, edgeDistsPx);
  if (newPoly.length < 3) return alert('Offset result degenerate — check setback values.');
  pushUndo();
  const id = `ly_${++LID}`;
  S.layers.push({
    id,
    type: 'setback',
    name: 'Zoning Setback',
    visible: true,
    locked: false,
    polys: [newPoly],
    centerlines: [],
    color: TYPES.setback?.color || '#F59E0B',
  });
  S.selLayerId = id;
  renderLayers();
  draw();
  // Update dashboard
  updateDashboard();
}

function offsetPolyVariable(poly, edgeDistsPx) {
  if (poly.length < 3) return [];
  const n = poly.length;
  const getDist = (i) => edgeDistsPx[i % edgeDistsPx.length] || 0;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  // Canvas Y-down: CW polygon has positive shoelace area.
  // Inward normal = LEFT of edge = (-dy,dx)/len → sign=+1 for positive area.
  const sign = area > 0 ? 1 : -1;
  const offLines = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i],
      b = poly[(i + 1) % n];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    if (len < 0.001) {
      offLines.push(null);
      continue;
    }
    const nx = sign * (-dy / len),
      ny = sign * (dx / len);
    const d = getDist(i);
    offLines.push({ ax: a.x + d * nx, ay: a.y + d * ny, bx: b.x + d * nx, by: b.y + d * ny });
  }
  const result = [];
  for (let i = 0; i < n; i++) {
    const L1 = offLines[(i - 1 + n) % n],
      L2 = offLines[i];
    if (!L1 || !L2) {
      result.push(null);
      continue;
    }
    const dx1 = L1.bx - L1.ax,
      dy1 = L1.by - L1.ay;
    const dx2 = L2.bx - L2.ax,
      dy2 = L2.by - L2.ay;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 0.001) {
      result.push({ x: (L1.bx + L2.ax) / 2, y: (L1.by + L2.ay) / 2 });
      continue;
    }
    const t = ((L2.ax - L1.ax) * dy2 - (L2.ay - L1.ay) * dx2) / denom;
    result.push({ x: L1.ax + t * dx1, y: L1.ay + t * dy1 });
  }
  return result.filter((p) => p !== null);
}

// Open the per-edge zoning setback dialog for the selected property boundary layer
function openZoningSetbackDlg() {
  const ly = S.layers.find((l) => l.id === S.selLayerId && l.type === 'project_boundary');
  if (!ly || !ly.polys.length) {
    alert('Select a Property Line layer first.');
    return;
  }
  const poly = ly.polys[0];
  const n = poly.length;
  const container = document.getElementById('zsetback-edges');
  if (!container) return;
  const dirLabel = (a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    // Rotate vector by worldAngle to get true cardinal direction
    const wa = ((S.worldAngle || 0) * Math.PI) / 180;
    const rdx = dx * Math.cos(-wa) - dy * Math.sin(-wa);
    const rdy = dx * Math.sin(-wa) + dy * Math.cos(-wa);
    const ang = (Math.atan2(rdy, rdx) * 180) / Math.PI;
    if (ang >= -45 && ang < 45) return 'East';
    if (ang >= 45 && ang < 135) return 'South';
    if (ang < -45 && ang >= -135) return 'North';
    return 'West';
  };

  container.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const a = poly[i],
      b = poly[(i + 1) % n];
    const ftLen = S.scale ? Math.hypot(b.x - a.x, b.y - a.y) / S.scale : 0;
    const dir = dirLabel(a, b);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px';
    row.innerHTML =
      '<div style="flex:1;font-size:9px;color:#374151">Edge ' +
      (i + 1) +
      ' <span style="color:#6B7280">(~' +
      dir +
      ', ' +
      ftLen.toFixed(0) +
      ' ft)</span></div>' +
      '<input type="number" id="zsb-e-' +
      i +
      '" value="' +
      (S._zsbEdge && S._zsbEdge[i] != null ? S._zsbEdge[i] : 50) +
      '" min="0" max="999" step="5" style="width:62px;font-size:9px;border:1px solid #DDD;border-radius:3px;padding:2px 4px"> ft';
    container.appendChild(row);
  }
  S._zsbLayerId = ly.id;
  S._zsbPolyIdx = 0;
  document.getElementById('dlg-zsetback').style.display = 'block';
}

function applyZoningSetback() {
  const ly = S.layers.find((l) => l.id === S._zsbLayerId);
  if (!ly || !ly.polys.length) return;
  const poly = ly.polys[S._zsbPolyIdx || 0];
  const n = poly.length;
  if (!S.scale) {
    alert('Calibrate scale first.');
    return;
  }
  const dists = [];
  S._zsbEdge = [];
  for (let i = 0; i < n; i++) {
    const inp = document.getElementById('zsb-e-' + i);
    const ft = inp ? parseFloat(inp.value) || 0 : 50;
    S._zsbEdge[i] = ft;
    dists.push(ft * S.scale);
  }
  const offsetPoly = offsetPolyVariable(poly, dists);
  if (offsetPoly.length < 3) {
    alert('Offset polygon collapsed — try smaller setback values.');
    return;
  }
  pushUndo();
  const id = 'ly_' + ++LID;
  S.layers.push({
    id,
    type: 'setback',
    name: 'Zoning Setback (' + ly.name + ')',
    visible: true,
    locked: false,
    polys: [offsetPoly],
    centerlines: [],
    color: '#F59E0B',
  });
  closeDlg('dlg-zsetback');
  renderLayers();
  draw();
}

function rPropertyLine(iz) {
  // Architectural property line — drawn after buildings so always on top
  if (!S.layers) return;
  for (const ly of S.layers) {
    if (ly.type !== 'project_boundary' || !ly.visible) continue;
    for (const poly of ly.polys) {
      if (!poly || poly.length < 3) continue;
      ctx.save();
      const plColor = '#1A1A1A';
      ctx.strokeStyle = plColor;
      ctx.lineWidth = 2 * iz;
      ctx.lineJoin = 'miter';
      ctx.setLineDash([18 * iz, 5 * iz, 4 * iz, 5 * iz, 4 * iz, 5 * iz]);
      ctx.beginPath();
      poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      // "P.L." labels along each edge at midpoint
      ctx.font = `600 ${Math.max(6, 7 * iz)}px Courier,monospace`;
      ctx.fillStyle = plColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 80 * iz) continue;
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(-12 * iz, -5 * iz, 24 * iz, 10 * iz);
        ctx.fillStyle = plColor;
        ctx.fillText('P.L.', 0, 0);
        ctx.restore();
      }
      // Cross markers at vertices (surveyor monument style)
      const cs = 5 * iz;
      for (const v of poly) {
        ctx.beginPath();
        ctx.moveTo(v.x - cs, v.y);
        ctx.lineTo(v.x + cs, v.y);
        ctx.moveTo(v.x, v.y - cs);
        ctx.lineTo(v.x, v.y + cs);
        ctx.strokeStyle = plColor;
        ctx.lineWidth = 1.5 * iz;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(v.x, v.y, 2 * iz, 0, Math.PI * 2);
        ctx.fillStyle = plColor;
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
function rPropertySetback(iz) {
  if (!S.scale || !S.layers.length) return;
  const setbackFt = S.placeSetbackFt || 0;
  if (setbackFt <= 0) return;
  const setbackPx = setbackFt * S.scale;
  for (const ly of S.layers) {
    if (ly.type !== 'project_boundary' || !ly.visible) continue;
    for (const poly of ly.polys) {
      const offset = offsetPolyInward(poly, setbackPx);
      if (offset.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      offset.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      // Revit-style: thin dashed black setback line, no fill
      ctx.strokeStyle = 'rgba(80,50,20,0.70)';
      ctx.lineWidth = iz;
      ctx.setLineDash([5 * iz, 3 * iz, 1.5 * iz, 3 * iz]); // thin dash-dot
      ctx.stroke();
      ctx.setLineDash([]);
      // Compact annotation at midpoint of one edge
      if (S.scale) {
        const cx = offset.reduce((s, p) => s + p.x, 0) / offset.length;
        const cy = offset.reduce((s, p) => s + p.y, 0) / offset.length;
        const fs = Math.max(6, 7 * iz);
        ctx.font = _font(fs, false);
        const lbl = `${setbackFt}′ SETBACK`;
        ctx.fillStyle = 'rgba(80,50,20,0.80)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, cx, cy);
      }
      ctx.restore();
    }
  }
}

function rEnv(pts, closed) {
  if (pts.length < 2) return;
  const iz = 1 / S.zoom;

  if (closed && pts.length >= 3) {
    // Build a clipping path that fills envelope then cuts out constraint polygons
    const excl = S.envelopeConstraintExclusions || [];
    if (excl.length) {
      // Use an offscreen layer so compositing doesn't bleed onto rest of canvas
      ctx.save();
      // Clip to envelope bounding box to constrain composite operations
      const eb = bBox(pts);
      ctx.beginPath();
      ctx.rect(eb.x - 2, eb.y - 2, eb.w + 4, eb.h + 4);
      ctx.clip();

      // (no fill — buildable area shown via calculation only)

      // Cut out constraint polygons using even-odd fill (subtractive)
      ctx.globalCompositeOperation = 'destination-out';
      for (const { poly } of excl) {
        ctx.beginPath();
        poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();

      // Re-draw hatched overlay on constraint exclusion zones to show "excluded" clearly
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.clip();
      for (const { poly } of excl) {
        ctx.beginPath();
        poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(220,38,38,0.07)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,38,38,0.30)';
        ctx.lineWidth = iz;
        ctx.setLineDash([4 * iz, 4 * iz]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    } else {
      // (no fill)
    }
  }

  // Envelope boundary line: thick dashed green with label
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
  ctx.strokeStyle = 'rgba(100,100,100,0.55)';
  ctx.lineWidth = 1.2 * iz;
  ctx.setLineDash([10 * iz, 8 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Corner square handles
  if (closed) {
    const sq = 4 * iz;
    for (const v of pts) {
      ctx.fillStyle = 'rgba(80,80,80,0.7)';
      ctx.fillRect(v.x - sq / 2, v.y - sq / 2, sq, sq);
    }
  }

  // Vertex handles
  const isEditable = closed && pts === S.envelope;
  for (let i = 0; i < pts.length; i++) {
    const v = pts[i];
    const isHov = isEditable && S.hovEnvVtx === i;
    const isDrag = isEditable && S.dragEnvVtx?.idx === i;
    const r2 = (isHov || isDrag ? 9 : 5) * iz;
    ctx.beginPath();
    ctx.arc(v.x, v.y, r2, 0, Math.PI * 2);
    ctx.fillStyle = isHov || isDrag ? '#1D4ED8' : 'rgba(0,0,0,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 1.5 * iz;
    ctx.stroke();
  }
}
function rPolyLive(pts, mouse, col) {
  const iz = 1 / S.zoom;
  const [r, g, b] = hexRGB(col);
  // Draw filled poly if 2+ points
  if (pts.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(mouse.x, mouse.y);
    ctx.closePath();
    ctx.fillStyle = `rgba(${r},${g},${b},0.10)`;
    ctx.fill();
    // Solid outline for placed segments
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
    ctx.lineWidth = 1.8 * iz;
    ctx.setLineDash([]);
    ctx.stroke();
  }
  // Dashed rubber-band from last point to mouse
  ctx.beginPath();
  ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.strokeStyle = `rgba(${r},${g},${b},0.6)`;
  ctx.lineWidth = 1.3 * iz;
  ctx.setLineDash([4 * iz, 3 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Only show start vertex (to close) + last vertex (to know where you clicked)
  const showVtx = [0, pts.length - 1];
  showVtx.forEach((i) => {
    if (i < 0 || i >= pts.length) return;
    const p = pts[i];
    const isStart = i === 0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (isStart ? 6 : 4) * iz, 0, Math.PI * 2);
    ctx.fillStyle = isStart ? '#ffffff' : col;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5 * iz;
    ctx.stroke();
  });
  // Snap ring around start point when close enough to close
  if (pts.length >= 3 && dist(mouse, pts[0]) < SNAP_PX / S.zoom) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, SNAP_PX / S.zoom, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2 * iz;
    ctx.stroke();
  }
}
function rCorrLive(pts, mouse, col) {
  const iz = 1 / S.zoom;
  const [r, g, b] = hexRGB(col);
  const all = [...pts, { ...mouse }];
  const hpx = S.scale ? 100 * S.scale : 30 / S.zoom;
  const buf = bufferPolyline(all, hpx);
  if (buf.length > 0) {
    ctx.beginPath();
    ctx.moveTo(buf[0].x, buf[0].y);
    for (let i = 1; i < buf.length; i++) ctx.lineTo(buf[i].x, buf[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(${r},${g},${b},0.1)`;
    ctx.fill();
    ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.lineWidth = iz;
    ctx.stroke;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2 * iz;
  ctx.setLineDash([6 * iz, 4 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const v of pts) {
    ctx.beginPath();
    ctx.arc(v.x, v.y, 4 * iz, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill;
  }
}
function rPtLive(pt, col) {
  const iz = 1 / S.zoom;
  const [r, g, b] = hexRGB(col);
  const rr = S.scale ? 100 * S.scale : 40 / S.zoom;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${r},${g},${b},0.15)`;
  ctx.fill();
  ctx.strokeStyle = `rgba(${r},${g},${b},0.6)`;
  ctx.lineWidth = 1.5 * iz;
  ctx.setLineDash([6 * iz, 4 * iz]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 6 * iz, 0, Math.PI * 2);
  ctx.fillStyle = col;
  ctx.fill;
}

function rScaleBar() {
  if (S._suppressScaleBar) return;
  const pxft = S.scale * S.zoom;
  const tgts = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000, 2000, 5000];
  let nf = tgts[0];
  for (const v of tgts) {
    if (v * pxft >= 60 && v * pxft <= 140) {
      nf = v;
      break;
    }
    if (v * pxft < 60) nf = v;
  }
  const W = cv.width / (_dpr || 1),
    H = cv.height / (_dpr || 1);
  const bw = nf * pxft;
  const bx = Math.round((W - bw) / 2); // horizontally centered
  const by = H - 14; // 14px from bottom
  ctx.save();
  ctx.scale(_dpr || 1, _dpr || 1); // screen-space
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(bx - 8, by - 22, bw + 16, 26);
  ctx.strokeStyle = '#CCCCCC';
  ctx.lineWidth = 0.5;
  ctx.strokeRect(bx - 8, by - 22, bw + 16, 26);
  ctx.strokeStyle = '#444';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + bw, by);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx, by - 5);
  ctx.lineTo(bx, by + 1);
  ctx.moveTo(bx + bw, by - 5);
  ctx.lineTo(bx + bw, by + 1);
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.font = _font(9.5, false);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(nf >= 5280 ? `${(nf / 5280).toFixed(2)} mi` : `${nf} ft`, bx + bw / 2, by - 7);
  ctx.restore();
}

function rRulers() {
  const dpr = _dpr || 1;
  const W = cv.width / dpr,
    H = cv.height / dpr;
  const RH = 22; // ruler strip thickness in CSS px

  const hasFt = !!S.scale;
  const toUnit = (px) => (hasFt ? px / S.scale : px);
  const feetPerScreenPx = hasFt ? 1 / (S.zoom * S.scale) : 1 / S.zoom;
  const raw = 80 * feetPerScreenPx;
  const TICKS = hasFt
    ? [1, 2, 5, 10, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000, 10000]
    : [10, 25, 50, 100, 200, 500, 1000, 2000, 5000];
  const interval = TICKS.find((t) => t >= raw) || TICKS[TICKS.length - 1];
  const toScreen = (v) => (hasFt ? v * S.scale * S.zoom + S.panX : v * S.zoom + S.panX);
  const toScreenY = (v) => (hasFt ? v * S.scale * S.zoom + S.panY : v * S.zoom + S.panY);

  ctx.save();
  ctx.scale(dpr, dpr); // screen-space: runs after world transform is restored

  // ── 1. Backgrounds — full-width/full-height, no clip ──────────
  ctx.fillStyle = '#F2F2F2';
  ctx.fillRect(0, 0, W, RH); // top strip — full canvas width
  ctx.fillRect(0, 0, RH, H); // left strip — full canvas height
  ctx.fillStyle = '#E4E4E4';
  ctx.fillRect(0, 0, RH, RH); // corner square

  // ── 2. Separator lines — outside any clip ──────────────────────
  ctx.strokeStyle = '#CCCCCC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(RH, RH);
  ctx.lineTo(W, RH); // bottom edge of top strip
  ctx.moveTo(RH, RH);
  ctx.lineTo(RH, H); // right edge of left strip
  ctx.stroke();

  // ── 3. Corner label ─────────────────────────────────────────────
  ctx.fillStyle = '#999';
  ctx.font = `7px ${_FF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hasFt ? 'ft' : 'px', RH / 2, RH / 2);

  // ── 4. X-axis ticks (clipped to top strip) ──────────────────────
  ctx.save();
  ctx.beginPath();
  ctx.rect(RH, 0, W - RH, RH);
  ctx.clip();
  const worldPerScreenPx = 1 / S.zoom;
  const ftX0 = (RH - S.panX) * worldPerScreenPx;
  const startX = Math.ceil(toUnit(ftX0) / interval) * interval;
  ctx.fillStyle = '#555';
  ctx.font = `9px ${_FF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let v = startX; toScreen(v) < W + interval * S.scale * S.zoom + 1; v += interval) {
    const sx = toScreen(v);
    if (sx < RH - 1 || sx > W + 1) continue;
    ctx.strokeStyle = '#BBBBBB';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, RH - 6);
    ctx.lineTo(sx, RH);
    ctx.stroke();
    ctx.fillText(v >= 5280 && hasFt ? `${(v / 5280).toFixed(1)}mi` : `${Math.round(v)}`, sx, 2);
  }
  ctx.restore();

  // ── 5. Y-axis ticks (clipped to left strip) ──────────────────────
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, RH, RH, H - RH);
  ctx.clip();
  const ftY0 = (RH - S.panY) * worldPerScreenPx;
  const startY = Math.ceil(toUnit(ftY0) / interval) * interval;
  ctx.fillStyle = '#555';
  ctx.font = `9px ${_FF}`;
  for (let v = startY; toScreenY(v) < H + interval * S.scale * S.zoom + 1; v += interval) {
    const sy = toScreenY(v);
    if (sy < RH - 1 || sy > H + 1) continue;
    ctx.strokeStyle = '#BBBBBB';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(RH - 6, sy);
    ctx.lineTo(RH, sy);
    ctx.stroke();
    ctx.save();
    ctx.translate(2, sy);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#555';
    ctx.font = `9px ${_FF}`;
    ctx.fillText(v >= 5280 && hasFt ? `${(v / 5280).toFixed(1)}mi` : `${Math.round(v)}`, 0, 0);
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
}

function updateHUD() {
  const { x, y } = S.mouseW;
  document.getElementById('hud-l').textContent = S.scale
    ? `${(x / S.scale).toFixed(1)} ft, ${(y / S.scale).toFixed(1)} ft`
    : `${Math.round(x)} px, ${Math.round(y)} px`;
  const el = document.getElementById('hud-r');
  const snapMode =
    S.mode === 'draw()' || S.mode === 'calib' || S.mode === 'envelope' || S.mode === 'topo';
  const snapStr = snapMode ? (S.snapEnabled ? (S.snapPt ? ' SNAP✦' : 'SNAP') : 'snap off') : '';
  if (S.scale) {
    el.textContent = `${S.scale.toFixed(4)} px/ft  |  ${Math.round(S.zoom * 100)}%${snapStr ? ' · ' + snapStr : ''}`;
    el.className = 'set';
  } else {
    el.textContent = `scale: not set  |  ${Math.round(S.zoom * 100)}%${snapStr ? ' · ' + snapStr : ''}`;
    el.className = '';
  }
}

// ═══ EVENTS ══════════════════════════════════════════════════

cv.addEventListener('mousedown', (e) => {
  try {
    // Compute world coords immediately so w is available everywhere in this handler
    const { sx: _msx, sy: _msy } = cxy(e);
    const w = s2w(_msx, _msy);
    // If no image and user clicks inside the upload box, open file picker
    if (!S.img && S._uploadHitBox) {
      const hb = S._uploadHitBox;
      if (_msx >= hb.x && _msx <= hb.x + hb.w && _msy >= hb.y && _msy <= hb.y + hb.h) {
        document.getElementById('img-up').click();
        return;
      }
    }

    if (e.button === 1 || (e.button === 0 && S.spaceDown)) {
      S.isPanning = true;
      S.panAnchor = { sx: e.clientX, sy: e.clientY, px: S.panX, py: S.panY };
      cv.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;

    // Entrance placement mode
    if (S.mode === 'entrance') {
      placeEntrance(w);
      e.preventDefault();
      return;
    }

    // Check dim text click first
    if (S.mode === 'select' || S.mode === 'dim') {
      const _dHit = dimEditHitTest(w.x, w.y);
      if (_dHit) {
        const sr = cv.getBoundingClientRect();
        dimEditOpen(_dHit, e.clientX - sr.left, e.clientY - sr.top);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (S.mode === 'calib') {
      handleCalibClick(w);
      return;
    }

    // ── Blank-canvas click = exit any non-drawing mode ────────────
    // If not in a drawing/special mode and clicked on empty canvas, go to select
    if (
      e.button === 0 &&
      S.mode !== 'select' &&
      S.mode !== 'draw()' &&
      S.mode !== 'envelope' &&
      S.mode !== 'contour' &&
      S.mode !== 'dim' &&
      S.mode !== 'calib' &&
      S.mode !== 'entrance'
    ) {
      // A "special" mode was active — blank click exits it
      const exitModes = ['measure'];
      if (exitModes.includes(S.mode)) {
        setMode('select');
        renderLayers();
        draw();
        return;
      }
    }

    if (S.mode === 'draw()') {
      handleDrawClick(w);
      return;
    }
    if (S.mode === 'envelope') {
      handleEnvClick(w);
      return;
    }
    if (S.mode === 'contour') {
      handleContourClick(w);
      return;
    }
    if (S.mode === 'dim') {
      handleDimClick(w);
      return;
    }
    if (S.mode === 'topo') {
      handleTopoClick(w);
      return;
    }
    if (S.mode === 'poi') {
      S.poi = { ...w };
      setMode('select');
      updatePOIUI();
      updateSubPreview();
      draw();
      return;
    }
    if (S.mode === 'select') {
      // ── Calibration marker drag (always available in select mode if markers exist) ─
      if (S.calibPts.length) {
        const HANDLE = 12 / S.zoom;
        for (let i = 0; i < S.calibPts.length; i++) {
          if (dist(w, S.calibPts[i]) < HANDLE) {
            pushUndo();
            S.drag = { type: 'calib', idx: i };
            cv.style.cursor = 'move';
            draw();
            return;
          }
        }
      }
      // ── Constraint layer vertex edit ──────────────────────────────
      // Constraint click-to-edit: moved below buildings so buildings take priority
      if (S.editLayerId) {
        const ly = S.layers.find((l) => l.id === S.editLayerId);
        if (ly) {
          const w = s2w(cxy(e).sx, cxy(e).sy);
          const HR = 10 / S.zoom;
          for (let ci = 0; ci < (ly.centerlines || []).length; ci++) {
            for (let vi = 0; vi < ly.centerlines[ci].length; vi++) {
              if (dist(w, ly.centerlines[ci][vi]) < HR) {
                pushUndo();
                S.dragPolyVtx = { polyIdx: ci, isCL: true, vtxIdx: vi };
                S.selPolyInfo = { polyIdx: ci, isCL: true };
                cv.style.cursor = 'move';
                draw();
                return;
              }
            }
          }
          for (let pi = 0; pi < ly.polys.length; pi++) {
            for (let vi = 0; vi < ly.polys[pi].length; vi++) {
              if (dist(w, ly.polys[pi][vi]) < HR) {
                pushUndo();
                S.dragPolyVtx = { polyIdx: pi, isCL: false, vtxIdx: vi };
                S.selPolyInfo = { polyIdx: pi, isCL: false };
                cv.style.cursor = 'move';
                draw();
                return;
              }
            }
          }
          for (let pi = 0; pi < ly.polys.length; pi++) {
            if (ptInPoly(w, ly.polys[pi])) {
              S.selPolyInfo = { polyIdx: pi, isCL: false };
              draw();
              return;
            }
          }
          S.selPolyInfo = null;
          draw();
          return;
        }
      }
      // Task 3: check envelope vertices first (highest priority in select mode)
      if (S.envelope) {
        const HANDLE = 12 / S.zoom;
        for (let i = 0; i < S.envelope.length; i++) {
          if (dist(w, S.envelope[i]) < HANDLE) {
            pushUndo();
            S.dragEnvVtx = { idx: i };
            cv.style.cursor = 'move';
            draw();
            return;
          }
        }
      }
      // ── Pond delete button ──────────────────────────────────────
      if (S._pondDelBtns) {
        for (const btn of S._pondDelBtns) {
          if (_msx >= btn.x && _msx <= btn.x + btn.w && _msy >= btn.y && _msy <= btn.y + btn.h) {
            deletePond(btn.id);
            return;
          }
        }
      }
      // ── Spot elevations: click to select, drag to move ──────────
      if (S.elevPts && S.elevPts.length) {
        const HIT = 12 / S.zoom;
        for (let i = 0; i < S.elevPts.length; i++) {
          const ep = S.elevPts[i];
          if (Math.hypot(w.x - ep.x, w.y - ep.y) < HIT) {
            S.selElevIdx = i;
            pushUndo();
            S.drag = { type: 'elev', idx: i, offX: w.x - ep.x, offY: w.y - ep.y };
            cv.style.cursor = 'move';
            renderElevList();
            draw();
            return;
          }
        }
      }
      // ── Wind rose: drag to reposition (click anywhere on card) ──────
      if (S.windDirDeg != null && S.showWindRose) {
        // Card bounds based on current position
        // Compute current center (same logic as rWindArrow)
        let _wrCx, _wrCy;
        if (S.windRosePos) {
          _wrCx = S.windRosePos.x;
          _wrCy = S.windRosePos.y;
        } else if (S.envelope && S.envelope.length >= 3) {
          const _wbb = bBox(S.envelope);
          const _iz2 = Math.min(1 / S.zoom, 3);
          _wrCx = _wbb.x + _wbb.w - 80 * _iz2;
          _wrCy = _wbb.y + 80 * _iz2;
        } else if (S.img) {
          _wrCx = S.imgW * 0.92;
          _wrCy = S.imgH * 0.08;
        }
        const _wrIz = Math.min(1 / S.zoom, 3);
        const WR_R = 38 * _wrIz;
        if (
          _wrCx != null &&
          Math.abs(w.x - _wrCx) < WR_R * 1.5 &&
          Math.abs(w.y - _wrCy) < WR_R * 1.5
        ) {
          if (!S.windRosePos) S.windRosePos = { x: _wrCx, y: _wrCy };
          S.drag = { type: 'windrose', offX: w.x - _wrCx, offY: w.y - _wrCy };
          cv.style.cursor = 'move';
          draw();
          return;
        }
      }
      // Check substations
      for (let i = S.substations.length - 1; i >= 0; i--) {
        const sub = S.substations[i];
        if (w.x >= sub.x && w.x <= sub.x + sub.pw && w.y >= sub.y && w.y <= sub.y + sub.ph) {
          S.selSubIdx = i;
          S.selBldgIdx = null;
          if (!sub.locked) {
            pushUndo();
            S.drag = { type: 'sub', idx: i, offX: w.x - sub.x, offY: w.y - sub.y };
            cv.style.cursor = 'move';
          }
          draw();
          return;
        }
      }
      // Check ponds
      for (let i = S.ponds.length - 1; i >= 0; i--) {
        const p = S.ponds[i];
        // Check corner resize handles first
        const _hr2 = 8 / S.zoom;
        const _corners2 = [
          { c: 'nw', x: p.x, y: p.y },
          { c: 'ne', x: p.x + p.pw, y: p.y },
          { c: 'se', x: p.x + p.pw, y: p.y + p.ph },
          { c: 'sw', x: p.x, y: p.y + p.ph },
        ];
        let _resHit2 = null;
        for (const v of _corners2)
          if (Math.hypot(w.x - v.x, w.y - v.y) < _hr2) {
            _resHit2 = v;
            break;
          }
        if (_resHit2) {
          pushUndo();
          S.drag = {
            type: 'pond-resize',
            idx: i,
            corner: _resHit2.c,
            origX: p.x,
            origY: p.y,
            origPW: p.pw,
            origPH: p.ph,
            origAc: p.acFt,
            mX: w.x,
            mY: w.y,
          };
          cv.style.cursor = 'nwse-resize';
          draw();
          return;
        }
        if (w.x >= p.x && w.x <= p.x + p.pw && w.y >= p.y && w.y <= p.y + p.ph) {
          pushUndo();
          S.drag = { type: 'pond', idx: i, offX: w.x - p.x, offY: w.y - p.y };
          cv.style.cursor = 'move';
          draw();
          return;
        }
      }
      // Check laydowns (vertex handles first, then body drag)
      for (let li = S.laydowns.length - 1; li >= 0; li--) {
        const ld = S.laydowns[li];
        // Check vertex handles
        const HANDLE = 12 / S.zoom;
        for (let vi = 0; vi < ld.vertices.length; vi++) {
          if (dist(w, ld.vertices[vi]) < HANDLE) {
            pushUndo();
            S.dragLaydownVtx = { ldIdx: li, vtxIdx: vi };
            cv.style.cursor = 'move';
            draw();
            return;
          }
        }
        // Check body (polygon hit) for whole-polygon drag
        if (ptInPoly(w, ld.vertices)) {
          S.drag = {
            type: 'laydown',
            idx: li,
            offX: w.x - ld.vertices[0].x,
            offY: w.y - ld.vertices[0].y,
          };
          cv.style.cursor = 'move';
          draw();
          return;
        }
      }
      // Check DC buildings
      for (let i = S.placements.length - 1; i >= 0; i--) {
        const pl = S.placements[i];
        if (w.x >= pl.x && w.x <= pl.x + pl.pw && w.y >= pl.y && w.y <= pl.y + pl.ph) {
          S.selBldgIdx = i;
          S.selSubIdx = null;
          if (!pl.locked) {
            pushUndo();
            S.drag = { type: 'dc', idx: i, offX: w.x - pl.x, offY: w.y - pl.y };
            cv.style.cursor = 'move';
          }
          draw();
          return;
        }
      }
      // Check constraint polygons for selection (locked layers skipped — can't select)
      for (const ly of [...S.layers].reverse()) {
        if (!ly.visible || ly.locked) continue;
        for (const poly of ly.polys) {
          if (ptInPoly(w, poly)) {
            S.selLayerId = ly.id;
            // Click-to-edit for non-BG, non-contour, non-dimension layers
            const _bgSet = new Set(['project_boundary', 'setback', 'easement']);
            if (
              !S.editLayerId &&
              !_bgSet.has(ly.type) &&
              ly.type !== 'contour' &&
              ly.type !== 'dimension'
            ) {
              S.editLayerId = ly.id;
              S.selPolyInfo = null;
              S.dragPolyVtx = null;
              S.hovPolyVtx = null;
              renderLayers();
              renderLayerEditProps();
              switchRTab('layers');
              draw();
              return;
            }
            renderLayers();
            switchRTab('layers');
            draw();
            return;
          }
        }
      }
      // Blank canvas: clear all selection and exit edit mode
      S.selBldgIdx = null;
      S.selSubIdx = null;
      S.selLayerId = null;
      if (S.editLayerId) {
        S.editLayerId = null;
        S.selPolyInfo = null;
        S.dragPolyVtx = null;
        S.hovPolyVtx = null;
        cv.style.cursor = 'default';
        renderLayers();
      }
      draw();
    }
  } catch (err) {
    console.error('Canvas mousedown error:', err);
  }
});

cv.addEventListener('mousemove', (e) => {
  S.shiftDown = e.shiftKey;
  const { sx, sy } = cxy(e);
  S.mouseW = s2w(sx, sy);
  // Calib loupe: redraw on every move when snap enabled
  if (S.mode === 'calib' && S.calibSnap) {
    draw();
    return;
  }
  // Edge snap: find nearest strong edge/corner in image under cursor
  updateSnap(S.mouseW.x, S.mouseW.y);
  _applyShiftOrtho();
  // snap helper available throughout the entire handler
  const snap = (v) => {
    if (!S.scale) return v;
    const g = 10 * S.scale;
    return Math.round(v / g) * g;
  };
  if (S.isPanning) {
    S.panX = S.panAnchor.px + (e.clientX - S.panAnchor.sx);
    S.panY = S.panAnchor.py + (e.clientY - S.panAnchor.sy);
  }

  // Task 3: envelope vertex drag
  if (S.dragEnvVtx !== null && S.envelope) {
    S.envelope[S.dragEnvVtx.idx] = { ...S.mouseW };
    // Re-check all DC conflicts since envelope changed
    S.placements.forEach((pl, i) =>
      checkBldgConflicts(
        pl,
        S.placements.filter((_, j) => j !== i),
      ),
    );
    updateResults();
    draw();
    return;
  }

  if (S.drag) {
    if (S.drag.type === 'dc') {
      const pl = S.placements[S.drag.idx];
      const _r1 = { x: snap(S.mouseW.x - S.drag.offX), y: snap(S.mouseW.y - S.drag.offY) },
        _a1 = _snapAlign(_r1.x, _r1.y, pl.pw, pl.ph, S.drag.idx, 'dc');
      const nx = _a1.x,
        ny = _a1.y;
      const otherDCs = S.placements.filter((_, i) => i !== S.drag.idx);
      let blocked =
        !rectInsidePropLine(nx, ny, pl.pw, pl.ph) || // hard: stay inside property line
        otherDCs.some((o) => rectsOverlap(nx, ny, pl.pw, pl.ph, o.x, o.y, o.pw, o.ph)) ||
        S.substations.some((sub) =>
          rectsOverlap(nx, ny, pl.pw, pl.ph, sub.x, sub.y, sub.pw, sub.ph),
        );
      // Hard-block building rect from blast radius / easements during drag (unless overridden)
      if (!blocked && !pl.gasOverride && S.scale) {
        const bx = nx + pl.lOff,
          by = ny + pl.sOff,
          bw = pl.dcW,
          bh = pl.dcL;
        blocked = S.layers.some(
          (ly) =>
            ly.visible &&
            (ly.type === 'pipeline_gas' || ly.type === 'easement' || ly.type === 'setback') &&
            ly.polys.some((poly) => buildingEncroachFt(bx, by, bw, bh, poly) >= 0.5),
        );
      }
      if (!blocked) {
        pl.x = nx;
        pl.y = ny;
      }
      checkBldgConflicts(pl, otherDCs);
      if (S.mvRoutes.length) computeMVRoutes();
      updateResults();
      draw();
      return;
    } else if (S.drag.type === 'sub') {
      const sub = S.substations[S.drag.idx];
      const _r2 = { x: snap(S.mouseW.x - S.drag.offX), y: snap(S.mouseW.y - S.drag.offY) },
        _a2 = _snapAlign(_r2.x, _r2.y, sub.pw, sub.ph, S.drag.idx, 'sub');
      const nx = _a2.x,
        ny = _a2.y;
      const otherSubs = S.substations.filter((_, i) => i !== S.drag.idx);
      const blocked =
        !rectInsidePropLine(nx, ny, sub.pw, sub.ph) || // hard: stay inside property line
        S.placements.some((pl) => rectsOverlap(nx, ny, sub.pw, sub.ph, pl.x, pl.y, pl.pw, pl.ph)) ||
        otherSubs.some((o) => rectsOverlap(nx, ny, sub.pw, sub.ph, o.x, o.y, o.pw, o.ph));
      if (!blocked) {
        sub.x = nx;
        sub.y = ny;
      }
      checkSubConflicts(sub);
      if (S.mvRoutes.length) computeMVRoutes();
      updateResults();
      draw();
      return;
    } else if (S.drag.type === 'windrose') {
      S.windRosePos = { x: S.mouseW.x - S.drag.offX, y: S.mouseW.y - S.drag.offY };
      draw();
      return;
    } else if (S.drag.type === 'elev') {
      const ep = S.elevPts[S.drag.idx];
      if (ep) {
        ep.x = snap(S.mouseW.x - S.drag.offX);
        ep.y = snap(S.mouseW.y - S.drag.offY);
      }
      buildTopoGrid();
      renderElevList();
      draw();
      return;
    } else if (S.drag.type === 'pond-resize') {
      const p = S.ponds[S.drag.idx];
      const dx = S.mouseW.x - S.drag.mX,
        dy = S.mouseW.y - S.drag.mY;
      const minPx = 20 * S.scale || 20;
      let nx = S.drag.origX,
        ny = S.drag.origY,
        nw = S.drag.origPW,
        nh = S.drag.origPH;
      if (S.drag.corner === 'se') {
        nw = Math.max(minPx, S.drag.origPW + dx);
        nh = Math.max(minPx, S.drag.origPH + dy);
      } else if (S.drag.corner === 'sw') {
        nw = Math.max(minPx, S.drag.origPW - dx);
        nx = S.drag.origX + S.drag.origPW - nw;
        nh = Math.max(minPx, S.drag.origPH + dy);
      } else if (S.drag.corner === 'ne') {
        nw = Math.max(minPx, S.drag.origPW + dx);
        nh = Math.max(minPx, S.drag.origPH - dy);
        ny = S.drag.origY + S.drag.origPH - nh;
      } else if (S.drag.corner === 'nw') {
        nw = Math.max(minPx, S.drag.origPW - dx);
        nx = S.drag.origX + S.drag.origPW - nw;
        nh = Math.max(minPx, S.drag.origPH - dy);
        ny = S.drag.origY + S.drag.origPH - nh;
      }
      p.x = nx;
      p.y = ny;
      p.pw = nw;
      p.ph = nh;
      if (S.scale) p.acFt = (nw * nh) / (S.scale * S.scale * 43560);
      draw();
      return;
    } else if (S.drag.type === 'pond') {
      const p = S.ponds[S.drag.idx];
      const _r3 = { x: snap(S.mouseW.x - S.drag.offX), y: snap(S.mouseW.y - S.drag.offY) },
        _a3 = _snapAlign(_r3.x, _r3.y, p.pw, p.ph, S.drag.idx, 'pond');
      p.x = _a3.x;
      p.y = _a3.y;
      // Re-check pond conflicts during drag (MV, utilities, DCs)
      p.conflict = false;
      p.cReasons = [];
      for (const pl of S.placements) {
        if (rectsOverlap(p.x, p.y, p.pw, p.ph, pl.x, pl.y, pl.pw, pl.ph)) {
          p.conflict = true;
          p.cReasons.push(`Overlaps ${pl.label}`);
        }
      }
      for (const sub of S.substations) {
        if (rectsOverlap(p.x, p.y, p.pw, p.ph, sub.x, sub.y, sub.pw, sub.ph)) {
          p.conflict = true;
          p.cReasons.push(`Overlaps ${sub.label}`);
        }
      }
      if (_rectOverlapsMVRoutes(p.x, p.y, p.pw, p.ph)) {
        p.conflict = true;
        p.cReasons.push('Overlaps MV corridor');
      }
      const _uc = _rectOverlapsUtilityLayers(p.x, p.y, p.pw, p.ph);
      if (_uc) {
        p.conflict = true;
        p.cReasons.push(`Overlaps: ${_uc}`);
      }
      updateResults();
      draw();
      return;
    } else if (S.drag.type === 'laydown') {
      const ld = S.laydowns[S.drag.idx];
      const nx = snap(S.mouseW.x - S.drag.offX),
        ny = snap(S.mouseW.y - S.drag.offY);
      // Move all vertices by the delta from anchor vertex
      const dx = nx - ld.vertices[0].x,
        dy = ny - ld.vertices[0].y;
      if (dx || dy)
        for (const v of ld.vertices) {
          v.x += dx;
          v.y += dy;
        }
      _checkLaydownConflict(ld);
      updateResults();
      draw();
      return;
    }
  }

  // ── Calibration marker drag ───────────────────────────────────
  if (S.drag?.type === 'calib') {
    S.calibPts[S.drag.idx] = { x: S.mouseW.x, y: S.mouseW.y };
    // Recompute scale live from moved markers
    if (S.calibPts.length === 2 && S.calibFt) {
      const d = dist(S.calibPts[0], S.calibPts[1]);
      if (d > 2) {
        S.scale = d / S.calibFt;
        document.getElementById('manual-scale').value = S.scale.toFixed(5);
        updateCalibUI();
      }
    }
    draw();
    return;
  }
  // ── Constraint vertex drag ────────────────────────────────────
  if (S.dragPolyVtx) {
    const ly = S.layers.find((l) => l.id === S.editLayerId);
    if (ly) {
      const { polyIdx, isCL, vtxIdx } = S.dragPolyVtx;
      if (isCL) {
        ly.centerlines[polyIdx][vtxIdx] = { x: S.mouseW.x, y: S.mouseW.y };
        const cl = ly.centerlines[polyIdx];
        if (cl.length >= 2) {
          const hp = S.scale ? 100 * S.scale : 20;
          const buf = bufferPolyline(cl, hp);
          if (buf.length > 2) ly.polys[polyIdx] = buf;
        }
      } else {
        ly.polys[polyIdx][vtxIdx] = { x: S.mouseW.x, y: S.mouseW.y };
      }
    }
    draw();
    return;
  }

  // Task 3: Laydown vertex drag
  if (S.dragLaydownVtx !== null) {
    const { ldIdx, vtxIdx } = S.dragLaydownVtx;
    const ld = S.laydowns[ldIdx];
    if (ld) {
      ld.vertices[vtxIdx] = { x: snap(S.mouseW.x), y: snap(S.mouseW.y) };
      _checkLaydownConflict(ld);
      updateResults();
    }
    draw();
    return;
  }

  if (S.mode === 'select' && !S.drag && !S.dragEnvVtx && !S.dragPolyVtx) {
    // Constraint layer vertex hover
    if (S.editLayerId) {
      const ly = S.layers.find((l) => l.id === S.editLayerId);
      S.hovPolyVtx = null;
      if (ly) {
        const HR = 10 / S.zoom;
        for (let ci = 0; ci < (ly.centerlines || []).length; ci++) {
          for (let vi = 0; vi < ly.centerlines[ci].length; vi++) {
            if (dist(S.mouseW, ly.centerlines[ci][vi]) < HR) {
              S.hovPolyVtx = { polyIdx: ci, isCL: true, vtxIdx: vi };
              cv.style.cursor = 'move';
              draw();
              return;
            }
          }
        }
        for (let pi = 0; pi < ly.polys.length; pi++) {
          for (let vi = 0; vi < ly.polys[pi].length; vi++) {
            if (dist(S.mouseW, ly.polys[pi][vi]) < HR) {
              S.hovPolyVtx = { polyIdx: pi, isCL: false, vtxIdx: vi };
              cv.style.cursor = 'move';
              draw();
              return;
            }
          }
        }
        for (const poly of ly.polys) {
          if (ptInPoly(S.mouseW, poly)) {
            cv.style.cursor = 'pointer';
            draw();
            return;
          }
        }
        cv.style.cursor = 'crosshair';
        draw();
        return;
      }
    }
    // Task 3: envelope vertex hover
    S.hovEnvVtx = null;
    if (S.envelope) {
      const HANDLE = 12 / S.zoom;
      for (let i = 0; i < S.envelope.length; i++) {
        if (dist(S.mouseW, S.envelope[i]) < HANDLE) {
          S.hovEnvVtx = i;
          cv.style.cursor = 'move';
          draw();
          return;
        }
      }
    }
    let onEl = false;
    for (const sub of S.substations)
      if (
        S.mouseW.x >= sub.x &&
        S.mouseW.x <= sub.x + sub.pw &&
        S.mouseW.y >= sub.y &&
        S.mouseW.y <= sub.y + sub.ph
      ) {
        onEl = true;
        break;
      }
    if (!onEl)
      for (const pl of S.placements)
        if (
          S.mouseW.x >= pl.x &&
          S.mouseW.x <= pl.x + pl.pw &&
          S.mouseW.y >= pl.y &&
          S.mouseW.y <= pl.y + pl.ph
        ) {
          onEl = true;
          break;
        }
    cv.style.cursor = onEl ? 'pointer' : S.spaceDown ? 'grab' : 'default';
  } else if (!S.drag && !S.dragEnvVtx) {
    cv.style.cursor =
      S.spaceDown || S.isPanning
        ? S.isPanning
          ? 'grabbing'
          : 'grab'
        : S.mode === 'select'
          ? 'default'
          : 'crosshair';
  }
  draw();
});

cv.addEventListener('mouseup', () => {
  if (S.dragPolyVtx) {
    S.dragPolyVtx = null;
    draw();
  }
  if (S.dragLaydownVtx !== null) {
    S.dragLaydownVtx = null;
    draw();
  }
  if (S.dragEnvVtx !== null) {
    S.dragEnvVtx = null;
    updateEnvUI();
    draw();
  }
  if (S.drag) S.drag = null;
  S.isPanning = false;
});

cv.addEventListener('dblclick', (e) => {
  const { sx: _ddsx, sy: _ddsy } = cxy(e);
  const _ddw = s2w(_ddsx, _ddsy);
  // Double-click a placed DC building → open quick edit popup
  if (S.mode === 'select') {
    for (let i = 0; i < S.placements.length; i++) {
      const pl = S.placements[i];
      if (_ddw.x >= pl.x && _ddw.x <= pl.x + pl.pw && _ddw.y >= pl.y && _ddw.y <= pl.y + pl.ph) {
        S.selBldgIdx = i;
        openBldgEditPopup(i, _ddsx, _ddsy);
        e.preventDefault();
        return;
      }
    }
    // Double-click a constraint polygon → enter vertex edit mode
    for (const ly of S.layers) {
      if (
        !ly.visible ||
        ly.type === 'contour' ||
        ly.type === 'dimension' ||
        ly.locked ||
        _BG_TYPES?.has(ly.type)
      )
        continue;
      for (const poly of ly.polys) {
        if (ptInPoly({ x: _ddw.x, y: _ddw.y }, poly)) {
          if (ly.locked) {
            return;
          } // locked layer
          S.editLayerId = ly.id;
          S.selLayerId = ly.id;
          S.selPolyInfo = null;
          S.dragPolyVtx = null;
          S.hovPolyVtx = null;
          renderLayers();
          renderLayerEditProps();
          switchRTab('layers');
          draw();
          e.preventDefault();
          return;
        }
      }
    }
  }
  // Double-click a spot elevation → prompt to edit value
  if (S.mode === 'select' && S.elevPts.length) {
    const HIT = 12 / S.zoom;
    for (let i = 0; i < S.elevPts.length; i++) {
      const ep = S.elevPts[i];
      if (Math.hypot(_ddw.x - ep.x, _ddw.y - ep.y) < HIT) {
        const v = prompt(`Elevation for point ${i + 1} (ft):`, ep.elev);
        if (v !== null) {
          const n = parseFloat(v);
          if (!isNaN(n)) {
            pushUndo();
            ep.elev = n;
            buildTopoGrid();
            renderElevList();
            draw();
          }
        }
        e.preventDefault();
        return;
      }
    }
    // Double-click a contour layer centerline → edit elevation
    for (const ly of S.layers) {
      if (ly.type !== 'contour' || !ly.visible) continue;
      for (const cl of ly.centerlines || []) {
        for (const pt of cl) {
          if (Math.hypot(_ddw.x - pt.x, _ddw.y - pt.y) < HIT * 2) {
            editContourElev(ly.id, ly.elev || 0);
            e.preventDefault();
            return;
          }
        }
      }
    }
  }
  if (S.mode === 'contour' && S.curPoly.length >= 2) {
    finishContourLine();
    return;
  }
  if (S.mode === 'draw()') {
    if (S.drawMode === 'polygon' && S.curPoly.length >= 3) closePoly();
    if (S.drawMode === 'corridor' && S.curPoly.length >= 2) finishCorridor();
    if (S.drawMode === 'polyline' && S.curPoly.length >= 2) finishPolyline();
  }
  if (S.mode === 'envelope' && S.envWIP.length >= 3) closeEnvPoly();
  // Double-click in select mode on empty canvas = zoom fit
  if (S.mode === 'select' && e.button === 0) zoomFit();
});

// Middle-click single = pan (existing); double middle-click = zoom fit
let _lastMidClick = 0;
cv.addEventListener(
  'mousedown',
  (e) => {
    if (e.button === 1) {
      const now = Date.now();
      if (now - _lastMidClick < 400) {
        zoomFit();
        e.preventDefault();
        return;
      }
      _lastMidClick = now;
    }
  },
  { capture: true },
);

cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const { sx, sy } = cxy(e);
    const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nz = Math.min(40, Math.max(0.04, S.zoom * f));
    const sc = nz / S.zoom;
    S.panX = sx - sc * (sx - S.panX);
    S.panY = sy - sc * (sy - S.panY);
    S.zoom = nz;
    draw();
  },
  { passive: false },
);

cv.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  // Draw mode: finish shape on right-click
  if (S.mode === 'draw()') {
    if (S.drawMode === 'polygon' && S.curPoly.length >= 3) closePoly();
    else if (S.drawMode === 'corridor' && S.curPoly.length >= 2) finishCorridor();
    else cancelDraw();
    return;
  }
  if (S.mode === 'contour' && S.curPoly.length >= 2) {
    finishContourLine();
    return;
  }
  if (S.mode === 'envelope' && S.envWIP.length >= 3) {
    closeEnvPoly();
    return;
  }
  if (S.mode === 'select') {
    const w = S.mouseW;
    // Right-click DC → select + navigate to phase params
    for (let i = S.placements.length - 1; i >= 0; i--) {
      const pl = S.placements[i];
      if (w.x >= pl.x && w.x <= pl.x + pl.pw && w.y >= pl.y && w.y <= pl.y + pl.ph) {
        S.selBldgIdx = i;
        S.selSubIdx = null;
        draw();
        // Scroll left panel to that phase card
        const el = document.getElementById('ph-' + pl.phaseId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.style.borderColor = 'var(--acc)';
          setTimeout(() => (el.style.borderColor = ''), 800);
        }
        return;
      }
    }
    // Right-click substation → select + scroll to substations section
    for (let i = S.substations.length - 1; i >= 0; i--) {
      const sub = S.substations[i];
      if (w.x >= sub.x && w.x <= sub.x + sub.pw && w.y >= sub.y && w.y <= sub.y + sub.ph) {
        S.selSubIdx = i;
        S.selBldgIdx = null;
        draw();
        document
          .querySelector('[onclick="autoPlaceSubstations()"]')
          ?.closest('.psec-body')
          ?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    // Right-click constraint → select layer + open layers panel + enter edit mode
    for (const ly of [...S.layers].reverse()) {
      if (!ly.visible) continue;
      for (const poly of ly.polys) {
        if (ptInPoly(w, poly)) {
          S.selLayerId = ly.id;
          S.editLayerId = ly.id;
          S.selPolyInfo = null;
          S.dragPolyVtx = null;
          renderLayers();
          renderLayerEditProps();
          switchRTab('layers');
          draw();
          setTimeout(() => {
            const el = document.querySelector(`.ly-item[data-lid="${ly.id}"]`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
          return;
        }
      }
    }
  }
});

document.addEventListener('keydown', (e) => {
  S.shiftDown = e.shiftKey; // Track shift regardless of focus
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  // Undo / Redo: Cmd+Z / Ctrl+Z  and  Cmd+Y / Ctrl+Y / Cmd+Shift+Z
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
    return;
  }
  if (
    (e.metaKey || e.ctrlKey) &&
    (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
  ) {
    e.preventDefault();
    redo;
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    S.spaceDown = true;
  }
  if (e.key === 'Escape') {
    // Close help modal if open
    const hm = document.getElementById('help-modal');
    if (hm && hm.style.display !== 'none') {
      hideHelp;
      return;
    }
    if (S.mode === 'entrance') {
      setMode('select');
      cv.style.cursor = 'default';
      document.getElementById('btn-entrance-main')?.classList.remove('on');
      document.getElementById('btn-entrance-sec')?.classList.remove('on');
      draw();
      return;
    }
    if (S.mode === 'contour' || document.getElementById('dlg-contour')?.style.display !== 'none') {
      cancelContourDlg();
      setMode('select');
      const cb = document.getElementById('btn-contour-mode');
      if (cb) cb.classList.remove('on');
      draw();
      return;
    }
    cancelDraw();
    S.editLayerId = null;
    S.selPolyInfo = null;
    S.dragPolyVtx = null;
    const tb = document.getElementById('btn-topo-mode');
    if (tb) tb.classList.remove('on');
    closeCalibPopover();
    draw();
    return;
  }
  if (e.key === 'Enter') {
    if (S.mode === 'contour' && S.curPoly.length >= 2) {
      finishContourLine();
      return;
    }
    if (S.mode === 'draw()') {
      if (S.drawMode === 'polygon' && S.curPoly.length >= 3) closePoly();
      if (S.drawMode === 'corridor' && S.curPoly.length >= 2) finishCorridor();
      if (S.drawMode === 'polyline' && S.curPoly.length >= 2) finishPolyline();
    }
    if (S.mode === 'envelope' && S.envWIP.length >= 3) closeEnvPoly();
  }
  // Arrow keys: nudge selected DC or substation (1ft normal, 10ft with Shift)
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    if (S.selBldgIdx === null && S.selSubIdx === null) return;
    const step = S.scale ? (e.shiftKey ? 10 : 1) * S.scale : e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (S.selBldgIdx !== null) {
      const pl = S.placements[S.selBldgIdx];
      if (!pl.locked) {
        pushUndo();
        pl.x += dx;
        pl.y += dy;
        checkBldgConflicts(
          pl,
          S.placements.filter((_, j) => j !== S.selBldgIdx),
        );
        updateResults();
        draw();
      }
    } else if (S.selSubIdx !== null) {
      const sub = S.substations[S.selSubIdx];
      if (!sub.locked) {
        pushUndo();
        sub.x += dx;
        sub.y += dy;
        checkSubConflicts(sub);
        updateResults();
        draw();
      }
    }
    return;
  }
  // Toggle edge snap
  if (e.key === 's' || e.key === 'S') {
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      S.snapEnabled = !S.snapEnabled;
      if (!S.snapEnabled) S.snapPt = null;
      draw();
    }
    return;
  }
  // Exit constraint edit mode
  if (e.key === 'Escape' && S.editLayerId) {
    S.editLayerId = null;
    S.selPolyInfo = null;
    S.dragPolyVtx = null;
    S.hovPolyVtx = null;
    renderLayers();
    draw();
    return;
  }
  // Delete selected constraint shape
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.editLayerId && S.selPolyInfo) {
    pushUndo();
    const ly = S.layers.find((l) => l.id === S.editLayerId);
    if (ly) {
      const { polyIdx, isCL } = S.selPolyInfo;
      if (isCL) {
        ly.centerlines.splice(polyIdx, 1);
        ly.polys.splice(polyIdx, 1);
      } else ly.polys.splice(polyIdx, 1);
      S.selPolyInfo = null;
      renderLayers();
      draw();
      return;
    }
  }
  if (e.key === 'l' || e.key === 'L') {
    pushUndo();
    if (S.selBldgIdx !== null) {
      const pl = S.placements[S.selBldgIdx];
      pl.locked = !pl.locked;
      draw();
    } else if (S.selSubIdx !== null) {
      const sub = S.substations[S.selSubIdx];
      sub.locked = !sub.locked;
      draw();
    }
    return;
  }
  if (e.key === 'o' || e.key === 'O') {
    pushUndo();
    if (S.selBldgIdx !== null) {
      const pl = S.placements[S.selBldgIdx];
      pl.gasOverride = !pl.gasOverride;
      checkBldgConflicts(
        pl,
        S.placements.filter((_, i) => i !== S.selBldgIdx),
      );
      updateResults();
      draw();
    }
    return;
  }
  if (e.key === 'r' || e.key === 'R') {
    pushUndo();
    if (S.selBldgIdx !== null) {
      rotateDC(S.selBldgIdx);
      return;
    }
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (S.selSubIdx !== null) {
      S.substations.splice(S.selSubIdx, 1);
      S.selSubIdx = null;
      updateResults();
      draw();
      return;
    }
    if (S.selBldgIdx !== null) {
      S.placements.splice(S.selBldgIdx, 1);
      S.selBldgIdx = null;
      updateResults();
      draw();
      return;
    }
    removeLastPoly();
  }
});
document.addEventListener('keyup', (e) => {
  S.shiftDown = e.shiftKey;
  if (e.code === 'Space') {
    S.spaceDown = false;
    if (!S.isPanning) cv.style.cursor = 'default';
  }
});

function applyWindPreset(v) {
  if (!v) return;
  const deg = parseFloat(v);
  S.windDirDeg = deg;
  document.getElementById('wind-dir').value = deg;
  document.getElementById('wind-preset').value = '';
  updateWindUI;
  draw();
}

// ═══ SITE HAZARDS ═══════════════════════════════════════════════

function initHazardUI() {
  if (!S.siteHazards) S.siteHazards = {};
  // Restore any previously saved hazard values from S.siteHazards
  const h = S.siteHazards || {};
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el && v != null) el.value = v;
  };
  set('hz-rc', h.rc);
  set('hz-sc', h.sc);
  set('hz-wind', h.wind);
  set('hz-snow', h.snow);
  set('hz-tornado', h.tornado);
  set('hz-ice', h.ice);
  const hailEl = document.getElementById('hz-hail');
  if (hailEl && h.hail) hailEl.value = h.hail;
  const freezeEl = document.getElementById('hz-freeze');
  if (freezeEl && h.freeze) freezeEl.value = h.freeze;
  if (h.seismic) _renderSeismicResult(h.seismic);
  updateHzImplications();
}

async function fetchSiteHazards() {
  const lat = parseFloat(document.getElementById('hz-lat')?.value);
  const lon = parseFloat(document.getElementById('hz-lon')?.value);
  if (isNaN(lat) || isNaN(lon)) {
    alert('Enter latitude and longitude in the Site section first.');
    return;
  }
  const rc = document.getElementById('hz-rc')?.value || 'II';
  const sc = document.getElementById('hz-sc')?.value || 'Default';
  const btn = document.querySelector('[onclick="fetchSiteHazards()"]');
  if (btn) {
    btn.textContent = '⟳ Fetching…';
    btn.disabled = true;
  }
  const el = document.getElementById('hz-seismic-result');
  if (el) el.innerHTML = '<span style="color:var(--txt2)">Fetching USGS ASCE 7-22 data…</span>';
  if (!S.siteHazards) S.siteHazards = {};

  // ── 1. USGS ASCE 7-22 seismic ────────────────────────────────
  // ASCE7-22 requires siteClass — 'Default' maps to 'C' (USGS uses max of B/C/D internally)
  // Response format: { request:{}, data:{sds, sd1, pga, sdc, ...} }
  try {
    const scParamVal = sc === 'Default' || !sc ? 'C' : sc; // always pass siteClass
    let data = null,
      fetchErr = '';

    // Attempt 1: USGS ASCE7-22 primary
    try {
      const url = `https://earthquake.usgs.gov/ws/designmaps/asce7-22.json?latitude=${lat}&longitude=${lon}&riskCategory=${rc}&siteClass=${scParamVal}&title=Site`;
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) throw new Error(`USGS ${resp.status} ${resp.statusText}`);
      data = await resp.json();
    } catch (e1) {
      fetchErr = e1.message;
    }

    // Attempt 2: USGS ASCE7-16 fallback (broader dataset, same field names)
    if (!data) {
      try {
        const url2 = `https://earthquake.usgs.gov/ws/designmaps/asce7-16.json?latitude=${lat}&longitude=${lon}&riskCategory=${rc}&siteClass=${scParamVal}&title=Site`;
        const resp2 = await fetch(url2, { mode: 'cors' });
        if (!resp2.ok) throw new Error(`USGS-16 ${resp2.status}`);
        data = await resp2.json();
      } catch (e2) {
        fetchErr += ' | ' + e2.message;
      }
    }

    if (!data)
      throw new Error(
        `Seismic fetch failed (${fetchErr}). Check coordinates and try again, or use the ASCE Hazard Tool link below.`,
      );

    // ASCE7-22: data lives at data.data; ASCE7-16: data.response.data
    const out = data.data || data.response?.data || {};
    if (!out || (!out.sds && !out.Sds))
      throw new Error(
        `No seismic data for this location (lat:${lat} lon:${lon}). Verify coordinates are within the US.`,
      );

    const result = {
      sds: parseFloat(out.sds || out.Sds || 0).toFixed(3),
      sd1: parseFloat(out.sd1 || out.Sd1 || 0).toFixed(3),
      pga: parseFloat(out.pga || out.PGA || out.pgam || 0).toFixed(3),
      sdc: out.seismicDesignCategory || out.sdc || '—',
      vs30: out.vs30 || '—',
      rc,
      sc: scParamVal,
      lat,
      lon,
    };
    if (out.windSpeed || out.vult) result.windSpeed = Math.round(out.windSpeed || out.vult || 0);
    if (out.groundSnowLoad || out.pg)
      result.snowLoad = Math.round(out.groundSnowLoad || out.pg || 0);
    S.siteHazards.seismic = result;
    _renderSeismicResult(result);
  } catch (seisErr) {
    if (el)
      el.innerHTML = `<span style="color:var(--red)">Seismic fetch failed: ${seisErr.message}</span>`;
  }

  // ── 2. ATC Hazards API for wind + snow + ice ──────────────────
  // hazards.atcouncil.org provides ASCE 7-22 wind/snow/ice via public API
  try {
    const atcUrl = `https://hazards.atcouncil.org/api/wind?lat=${lat}&lng=${lon}&riskCategory=${rc}&edition=asce7-22`;
    const atcResp = await fetch(atcUrl, { mode: 'cors' });
    if (atcResp.ok) {
      const atcData = await atcResp.json();
      const d = atcData.data || atcData || {};
      const windMph = Math.round(d.windSpeed || d.vult || d.wind || 0);
      const snowPsf = Math.round(d.groundSnowLoad || d.pg || d.snow || 0);
      const icein = parseFloat(d.iceThickness || d.t || 0).toFixed(2);
      if (windMph) {
        // Pre-fill the manual wind input
        const wEl = document.getElementById('hz-wind');
        if (wEl && !wEl.value) wEl.value = windMph;
        S.siteHazards.wind = windMph;
        const snowEl = document.getElementById('hz-snow');
        if (snowEl && !snowEl.value && snowPsf) snowEl.value = snowPsf;
        if (snowPsf) S.siteHazards.snow = snowPsf;
        const iceEl = document.getElementById('hz-ice');
        if (iceEl && !iceEl.value && parseFloat(icein)) iceEl.value = icein;
        updateHzImplications();
        // Show wind success note in seismic result
        const wNote = document.getElementById('hz-seismic-result');
        if (wNote) {
          const existing = wNote.innerHTML;
          wNote.innerHTML =
            existing +
            `<div style="margin-top:6px;font-size:8.5px;color:var(--grn)">
            ✓ Wind: ${windMph} mph${snowPsf ? ' · Snow: ' + snowPsf + ' psf' : ''}${parseFloat(icein) ? ` · Ice: ${icein} in` : ''}
            <span style="color:var(--txt2)">(ASCE 7-22 — also available at gis.asce.org/beta-7-22)</span></div>`;
        }
      }
    }
  } catch (windErr) {
    // ATC API may block CORS in some browsers — that's OK, user can enter manually
    console.info('ATC wind API not available (CORS?):', windErr.message);
    const wNote = document.getElementById('hz-seismic-result');
    if (wNote && !wNote.querySelector('.wind-note')) {
      wNote.innerHTML +=
        '<div class="wind-note" style="margin-top:6px;font-size:8.5px;color:var(--txt2)">Wind/snow: browser CORS blocked ATC API — ' +
        '<span style="text-decoration:underline;cursor:pointer;color:var(--acc)" ' +
        `onclick="_openLink('https://hazards.atcouncil.org/#wind?lat=${lat}&lng=${lon}&title=Site')">open ATC Hazards Tool</span> to get values, then enter above.</div>`;
    }
  }

  // ── USGS 3DEP point elevation (existing ground at site centroid) ─────────
  try {
    if (lat && lon && !S.siteElevFt) {
      const _eResp = await fetch(
        `https://epqs.nationalmap.gov/v1/json?x=${lon}&y=${lat}&wkid=4326&units=Feet&includeDate=false`,
        { mode: 'cors', signal: AbortSignal.timeout(6000) },
      );
      if (_eResp.ok) {
        const _eData = await _eResp.json();
        const _eVal = parseFloat(_eData.value);
        if (!isNaN(_eVal) && _eVal > -500 && _eVal < 15000) {
          S.siteElevFt = Math.round(_eVal * 10) / 10;
          const _ed = document.getElementById('hz-elev-display');
          if (_ed) _ed.textContent = S.siteElevFt.toFixed(1) + ' ft ASL (USGS 3DEP)';
        }
      }
    }
  } catch (e) {
    /* elevation lookup is best-effort — silent on timeout or CORS */
  }

  if (btn) {
    btn.textContent = '⚡ Fetch USGS + Wind (ASCE 7-22)';
    btn.disabled = false;
  }
}
function _renderSeismicResult(r) {
  const el = document.getElementById('hz-seismic-result');
  if (!el) return;
  const sdc = r.sdc || r.designCategory || '—';
  const sdcColor = sdc >= 'D' ? 'var(--red)' : sdc === 'C' ? 'var(--ylw)' : 'var(--grn)';
  el.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-bottom:6px">
      <div style="background:var(--bg2);border:1px solid var(--bdr);border-radius:3px;padding:4px 6px;text-align:center">
        <div style="font-size:13px;font-weight:700;color:var(--txt)">${r.sds}</div>
        <div style="font-size:7.5px;color:var(--txt2);text-transform:uppercase">S<sub>DS</sub></div>
      </div>
      <div style="background:var(--bg2);border:1px solid var(--bdr);border-radius:3px;padding:4px 6px;text-align:center">
        <div style="font-size:13px;font-weight:700;color:var(--txt)">${r.sd1}</div>
        <div style="font-size:7.5px;color:var(--txt2);text-transform:uppercase">S<sub>D1</sub></div>
      </div>
      <div style="background:var(--bg2);border:1px solid ${sdcColor}33;border-radius:3px;padding:4px 6px;text-align:center">
        <div style="font-size:13px;font-weight:700;color:${sdcColor}">${sdc}</div>
        <div style="font-size:7.5px;color:var(--txt2);text-transform:uppercase">SDC</div>
      </div>
    </div>
    <div style="font-size:8.5px;color:var(--txt2);line-height:1.6">${sdcImplication(sdc, r.rc || 'II')}</div>`;
}

function sdcImplication(sdc, rc) {
  const imp = {
    A: 'SDC A — minimal seismic design requirements. Standard structural detailing.',
    B: 'SDC B — low seismic risk. Basic seismic load combinations in structural design.',
    C: 'SDC C — moderate seismic risk. Intermediate detailing for concrete/steel; review equipment anchorage.',
    D: 'SDC D — high seismic risk. Special moment frames or shear walls required. Equipment anchorage and generator/UPS base isolation warranted.',
    E: 'SDC E — very high seismic risk (RC I/II near fault). Full seismic isolation system evaluation recommended.',
    F: 'SDC F — extreme seismic risk (RC III/IV near fault). Engage specialty structural engineer early.',
  };
  return (
    imp[sdc] ||
    (sdc === '—'
      ? 'Fetch USGS data above to determine Seismic Design Category.'
      : 'No implication data for SDC ' + sdc + '.')
  );
}

function updateHzImplications() {
  if (!S.siteHazards) S.siteHazards = {};
  const h = S.siteHazards;
  h.wind = parseFloat(document.getElementById('hz-wind')?.value) || null;
  h.snow = parseFloat(document.getElementById('hz-snow')?.value) || null;
  h.tornado = parseFloat(document.getElementById('hz-tornado')?.value) || null;
  h.hail = document.getElementById('hz-hail')?.value || null;
  h.freeze = document.getElementById('hz-freeze')?.value || null;
  h.ice = parseFloat(document.getElementById('hz-ice')?.value) || null;

  const lines = [];
  if (h.wind) {
    if (h.wind >= 130)
      lines.push(
        `⚡ Wind ${h.wind} mph — ASCE 7 Category D exposure likely. Review roof uplift, wall cladding, and generator exhaust stack design for high-wind detailing.`,
      );
    else if (h.wind >= 110)
      lines.push(
        `Wind ${h.wind} mph — review roof-to-wall connections and cladding attachment details.`,
      );
    else lines.push(`Wind ${h.wind} mph — standard design envelope applies.`);
  }
  if (h.snow) {
    if (h.snow >= 40)
      lines.push(
        `Snow ${h.snow} psf — elevated roof live load. Structural engineer must confirm roof framing for combined snow + drift loads.`,
      );
    else if (h.snow >= 20)
      lines.push(`Snow ${h.snow} psf — include drift accumulation at parapets and canopies.`);
  }
  if (h.tornado) {
    lines.push(
      `Tornado ${h.tornado} mph — evaluate shelter/refuge area per IBC §423. Data center control rooms may qualify. Confirm with AHJ.`,
    );
  }
  if (h.hail) {
    const fmNote =
      h.hail === 'fm4' || h.hail === 'fm5'
        ? ` FM Global requires SH hail-rated roof assembly (DS 1-34).`
        : '';
    lines.push(`Hail zone ${h.hail.toUpperCase()} — specify hail-rated roofing.${fmNote}`);
  }
  if (h.freeze) {
    lines.push(
      `Freeze zone ${h.freeze} — insulate buried utilities and provide freeze protection for cooling towers and fire water mains.`,
    );
  }
  if (h.ice) {
    lines.push(
      `Ice load ${h.ice} in — apply radial ice load to transmission structures and rooftop equipment per ASCE 7 Chapter 10.`,
    );
  }

  const el = document.getElementById('hz-implications');
  if (el)
    el.innerHTML = lines.length
      ? lines
          .map(
            (l) =>
              `<div style="margin-bottom:4px;padding:4px 7px;background:var(--bg2);border-radius:3px;border-left:3px solid var(--ylw)">${l}</div>`,
          )
          .join('')
      : '<span style="color:var(--txt2);font-size:9px">Enter values above to see design implications.</span>';
}

function _openLink(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
function openASCEHazardTool() {
  const lat = parseFloat(document.getElementById('hz-lat')?.value) || null;
  const lon = parseFloat(document.getElementById('hz-lon')?.value) || null;
  // gis.asce.org/beta-7-22 does not support URL deep links — it's a locked SPA.
  // Best UX: copy coordinates to clipboard so user can paste into the ASCE search box.
  if (lat && lon) {
    const coordStr = `${lat}, ${lon}`;
    navigator.clipboard?.writeText(coordStr).catch(() => {});
    _flashBanner(
      `Coordinates ${coordStr} copied — paste into the ASCE search box and press Enter`,
      'vis',
      5000,
    );
  }
  _openLink('https://gis.asce.org/beta-7-22/');
}
function openFMNatHaz() {
  const lat = document.getElementById('hz-lat')?.value || '';
  const lon = document.getElementById('hz-lon')?.value || '';
  // FM Global NatHaz Toolkit — user specified map URL
  // If coords set, open with location; otherwise open general entry
  const base = 'https://www.fm.com/Resources/nathaz-toolkit/flood-map';
  _openLink(base);
}
function openFEMAMSC() {
  _openLink('https://msc.fema.gov/portal/home');
}

function updateWindUI() {
  const d = document.getElementById('wind-dot'),
    t = document.getElementById('wind-txt');
  if (S.windDirDeg != null) {
    const rad = (S.windDirDeg * Math.PI) / 180;
    const dir =
      Math.abs(Math.cos(rad)) > Math.abs(Math.sin(rad)) ? 'V orientation' : 'H orientation';
    const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(S.windDirDeg / 45) % 8;
    d.className = 'sdot ylw';
    t.className = 'stxt';
    t.style.color = '#D29922';
    t.textContent = `From ${compass[idx]} (${S.windDirDeg}°) → ${dir}`;
  } else {
    d.className = 'sdot dim';
    t.className = 'stxt';
    t.style.color = '';
    t.textContent = 'No wind direction set';
  }
}

// ═══ MODE ════════════════════════════════════════════════════

function setMode(m, dm) {
  S.mode = m;
  if (dm) S.drawMode = dm;
  if (m !== 'draw()' && m !== 'contour') {
    S.curPoly = [];
    S.curPt = null;
  }
  if (m !== 'envelope') S.envWIP = [];
  if (m === 'calib') S.calibPts = [];
  // Clear drag state on ANY mode switch — prevents stale drags
  if (m !== 'select') {
    S.drag = null;
    S.dragEnvVtx = null;
    S.dragPolyVtx = null;
    S.dragLaydownVtx = null;
  }
  // Exit constraint vertex edit mode unless explicitly entering it
  if (m !== 'select') {
    S.editLayerId = null;
    S.selPolyInfo = null;
    cv.style.cursor = 'default';
  }
  document.getElementById('btn-sel').classList.toggle('on', m === 'select');
  const bdim = document.getElementById('btn-dim');
  if (bdim) bdim.classList.toggle('on', m === 'dim');
  document.getElementById('btn-calib').classList.toggle('on', m === 'calib');
  const bd = document.getElementById('btn-draw()');
  if (bd) bd.classList.toggle('on', m === 'draw()');
  document.getElementById('btn-env').classList.toggle('on', m === 'envelope');
  document.getElementById('btn-poi').classList.toggle('on', m === 'poi');
  const b = document.getElementById('mode-banner');
  const map = {
    calib: ['calib', 'CALIBRATE: click 2 points'],
    draw_poly: ['vis', 'POLYGON: click vertices, double-click or Enter to close'],
    draw_corr: ['corr', 'CORRIDOR: click vertices, Enter or right-click to finish'],
    draw_pt: ['pt', 'POINT BUFFER: click one point'],
    envelope: ['env', 'DEVELOPABLE AREA: click vertices — double-click or Enter to close'],
    poi: ['poi', 'POI: click to place Point of Interconnection'],
    topo: ['vis', 'TOPO: click to place spot elevation — elevation prompt will appear'],
    contour_draw: [
      'vis',
      'CONTOUR: click vertices on the map — double-click or Enter to finish the line',
    ],
  };
  const k =
    m === 'calib'
      ? 'calib'
      : m === 'envelope'
        ? 'envelope'
        : m === 'poi'
          ? 'poi'
          : m === 'topo'
            ? 'topo'
            : m === 'contour'
              ? 'contour_draw'
              : m === 'draw()'
                ? S.drawMode === 'corridor'
                  ? 'draw_corr'
                  : S.drawMode === 'point_buffer'
                    ? 'draw_pt'
                    : 'draw_poly'
                : null;
  if (k) {
    b.className = map[k][0];
    b.textContent = map[k][1];
  } else b.className = '';
  if (m === 'calib') S.calibPts = [];
  draw();
}

let _bannerTimer = null;
function _flashBanner(msg, cls = 'vis', ms = 1600) {
  const b = document.getElementById('mode-banner');
  if (_bannerTimer) clearTimeout(_bannerTimer);
  b.className = 'vis ' + cls;
  b.textContent = msg;
  _bannerTimer = setTimeout(() => {
    // Revert to current draw mode banner (if still in draw mode)
    if (S.mode === 'draw()') {
      const dm = S.drawMode;
      const cls2 = dm === 'corridor' ? 'corr' : dm === 'point_buffer' ? 'pt' : 'vis';
      const txt2 =
        dm === 'corridor'
          ? 'CORRIDOR: click vertices · Enter or Esc to finish'
          : dm === 'point_buffer'
            ? 'POINT BUFFER: click one point'
            : 'POLYGON: click vertices · double-click or Enter to close';
      b.className = cls2;
      b.textContent = txt2;
    } else {
      b.className = '';
    }
    _bannerTimer = null;
  }, ms);
}

// ═══ CALIBRATION ═════════════════════════════════════════════

function handleCalibClick(w) {
  if (S.calibPts.length >= 2) S.calibPts = [];
  let pt = S.snapPt ? { ...S.snapPt } : { ...w };
  // Axis lock: if placing second point and Shift held and snap on
  if (S.calibPts.length === 1 && S.shiftDown && S.calibSnap) {
    const a = S.calibPts[0];
    const dx = Math.abs(pt.x - a.x),
      dy = Math.abs(pt.y - a.y);
    pt = dx >= dy ? { x: pt.x, y: a.y } : { x: a.x, y: pt.y }; // H or V lock
  }
  S.calibPts.push(pt);
  if (S.calibPts.length === 2) {
    document.getElementById('calib-sub').textContent =
      `Two points set (${dist(S.calibPts[0], S.calibPts[1]).toFixed(1)} px). Enter real-world distance in feet.`;
    document.getElementById('calib-dist').value = '';
    showDlg('dlg-calib');
    setTimeout(() => document.getElementById('calib-dist').focus(), 50);
  }
  draw();
}
function confirmCalib() {
  const ft = parseFloat(document.getElementById('calib-dist').value);
  if (!ft || ft <= 0) {
    document.getElementById('calib-dist').focus();
    return;
  }
  S.scale = dist(S.calibPts[0], S.calibPts[1]) / ft;
  S.calibFt = ft;
  closeDlg('dlg-calib');
  if (typeof _autoComputeEnvelope === 'function') _autoComputeEnvelope();
  document.getElementById('manual-scale').value = S.scale.toFixed(5);
  updateCalibUI();
  setMode('select');
}
function cancelCalib() {
  closeDlg('dlg-calib');
  S.calibPts = [];
  setMode('select');
}
function rescaleElements(oldScale, newScale) {
  if (!oldScale || !newScale || Math.abs(oldScale - newScale) < 0.000001) return;
  const r = newScale / oldScale;
  // Buildings: rescale pixel dimensions, positions stay (image px coords)
  for (const pl of S.placements) {
    pl.pw *= r;
    pl.ph *= r;
    if (pl.lOff != null) pl.lOff *= r;
    if (pl.sOff != null) pl.sOff *= r;
    if (pl.dcW != null) pl.dcW *= r;
    if (pl.dcL != null) pl.dcL *= r;
  }
  // Substations
  for (const sub of S.substations) {
    sub.pw *= r;
    sub.ph *= r;
  }
  // Ponds: rescale px size, recalculate acreage
  for (const p of S.ponds) {
    p.pw *= r;
    p.ph *= r;
    p.acFt = (p.pw * p.ph) / (newScale * newScale * 43560);
    if (p.requiredAcFt != null) p.requiredAcFt = p.requiredAcFt * r * r;
  }
  // Laydowns
  for (const ld of S.laydowns) {
    ld.pw *= r;
    ld.ph *= r;
  }
  // MV routes contain absolute pixel coords — recompute
  if (S.mvRoutes.length) computeMVRoutes();
  // Rebuild topo grid (uses scale for slope calculations)
  if (S.elevPts.length > 0 || (S.contourLines && S.contourLines.length > 0)) buildTopoGrid();

  updateResults();
}

function applyCalibFt(v) {
  const ft = parseFloat(v);
  if (!ft || ft <= 0) return;
  S.calibFt = ft;
  if (S.calibPts.length === 2) {
    const d = dist(S.calibPts[0], S.calibPts[1]);
    if (d > 2) {
      const oldScale = S.scale;
      S.scale = d / ft;
      document.getElementById('manual-scale').value = S.scale.toFixed(5);
      rescaleElements(oldScale, S.scale);
    }
  }
  updateCalibUI();
}
function applyManualScale(v) {
  const f = parseFloat(v);
  if (!(f > 0)) return;
  const oldScale = S.scale;
  S.scale = f;
  rescaleElements(oldScale, S.scale);
  updateCalibUI();
  draw();
}
function updateCalibUI() {
  const d = document.getElementById('calib-dot'),
    t = document.getElementById('calib-txt');
  const inp = document.getElementById('manual-scale');
  const ftInp = document.getElementById('calib-ft-edit');
  const eq = document.getElementById('scale-equiv');
  if (S.calibFt && ftInp && document.activeElement !== ftInp) ftInp.value = S.calibFt;
  if (S.scale) {
    d.className = 'sdot ok';
    t.className = 'stxt ok';
    t.textContent = `${S.scale.toFixed(5)} px/ft`;
    if (inp && document.activeElement !== inp) inp.value = S.scale.toFixed(5);
    if (eq) {
      const ftpp = (1 / S.scale).toFixed(2);
      const i150 = Math.round(150 / S.scale),
        i300 = Math.round(300 / S.scale);
      const sw = S.imgW ? Math.round(S.imgW / S.scale) : '--',
        sh = S.imgH ? Math.round(S.imgH / S.scale) : '--';
      eq.innerHTML = `1 px = ${ftpp} ft &nbsp;&middot;&nbsp; 1&rdquo; = ${i150} ft <span style="opacity:.6">(150dpi)</span> / ${i300} ft <span style="opacity:.6">(300dpi)</span><br>Image = ${sw} &times; ${sh} ft at this scale`;
    }
  } else {
    d.className = 'sdot dim';
    t.className = 'stxt';
    t.textContent = 'Not calibrated';
    if (inp) inp.value = '';
    if (eq) eq.textContent = '';
  }
  updateEnvUI();
  renderPhaseList();
  updateSubPreview();
}

// ═══ DRAW ════════════════════════════════════════════════════

function getActiveType() {
  return S.layers.find((l) => l.id === S.activeLayerId)?.type || null;
}
function startDrawFromSpec(type) {
  // Called from constraint library "Draw" buttons — set dropdown then start draw();
  const sel = document.getElementById('typesel');
  if (sel) {
    sel.value = type;
  }
  startDraw();
}
function startDraw() {
  const inp = document.getElementById('corr-width');
  if (inp) inp.value = '';
  const type = document.getElementById('typesel').value;
  if (!type) return;
  const dm = TYPES[type]?.dm || 'polygon';
  // Lazy: don't create the layer until the first vertex is placed
  const existingCount = S.layers.filter((l) => l.type === type).length;
  S._pendingLayerSpec = {
    type,
    dm,
    color: TYPES[type].color,
    name: `${TYPES[type].label} ${existingCount + 1}`,
  };
  S.activeLayerId = null;
  S.curPoly = [];
  S.curPt = null;
  setMode('draw()', dm);
  // No renderLayers() — nothing to show yet
}
function _materializeLayer() {
  // Create the pending layer on first vertex — called lazily from draw handlers
  if (S._pendingLayerSpec && !S.activeLayerId) {
    const id = `ly_${++LID}`;
    const sp = S._pendingLayerSpec;
    S.layers.push({
      id,
      type: sp.type,
      name: sp.name,
      visible: true,
      locked: false,
      polys: [],
      centerlines: [],
      color: sp.color,
    });
    S.activeLayerId = id;
    S.selLayerId = id;
    S._pendingLayerSpec = null;
    renderLayers();
  }
}
function handleDrawClick(w) {
  _materializeLayer(); // create layer on first vertex, not before
  const pt = S.snapPt ? { ...S.snapPt } : { ...w };
  if (S.drawMode === 'polygon') {
    if (S.curPoly.length >= 3 && dist(pt, S.curPoly[0]) < SNAP_PX / S.zoom) {
      closePoly();
      return;
    }
    S.curPoly.push(pt);
    draw();
  } else if (S.drawMode === 'corridor' || S.drawMode === 'polyline') {
    S.curPoly.push(pt);
    draw();
  } else if (S.drawMode === 'point_buffer') {
    S.curPt = { ...w };
    showDlg('dlg-pt');
    document.getElementById('pt-radius').value = '';
    setTimeout(() => document.getElementById('pt-radius').focus(), 50);
    draw();
  }
}

function _recheckAllConflicts() {
  S.placements.forEach((pl, i) =>
    checkBldgConflicts(
      pl,
      S.placements.filter((_, j) => j !== i),
    ),
  );
  S.substations.forEach((sub) => checkSubConflicts(sub));
  updateResults();
}
function closePoly() {
  if (S.curPoly.length < 3) {
    cancelDraw();
    return;
  }
  pushUndo();
  const ly = S.layers.find((l) => l.id === S.activeLayerId);
  if (ly) {
    ly.polys.push([...S.curPoly]);
    S.curPoly = [];
    if (ly.type === 'project_boundary' && typeof _autoComputeEnvelope === 'function')
      _autoComputeEnvelope();
    renderLayers();
    // After committing a polygon, set up a pending spec for the next one (lazy)
    if (TYPES[ly.type]?.dm === 'polygon') {
      const nextCount = S.layers.filter((l) => l.type === ly.type).length + 1;
      S._pendingLayerSpec = {
        type: ly.type,
        dm: 'polygon',
        color: ly.color,
        name: `${TYPES[ly.type].label} ${nextCount}`,
      };
      S.activeLayerId = null;
    }
  }
  _recheckAllConflicts();
  _flashBanner('✓ Shape added — click to start next', 'vis');
  draw();
}
function finishPolyline() {
  if (S.curPoly.length < 2) {
    cancelDraw();
    return;
  }
  const ly = S.layers.find((l) => l.id === S.activeLayerId);
  if (ly) {
    ly.centerlines.push([...S.curPoly]);
    S.curPoly = [];
    renderLayers();
  }
  _recheckAllConflicts();
  draw();
  setMode('select');
}
// Pre-fill corridor dialog with type-aware defaults
function _corrDialogForType(type) {
  // Build hint from MPG_PERMIT and TYPES.setbackFt
  const mpg = MPG_PERMIT[type] || MPG_PERMIT.other;
  const sbFt = (TYPES[type]?.setbackFt || 100) * 2; // convert half-width to total
  const d = {
    ft: sbFt,
    hint: `${TYPES[type]?.label || type}: ${mpg.trigger}. Total setback width = ${sbFt} ft (${sbFt / 2} ft each side from centerline). ${mpg.detail.split('.')[0]}.`,
  };
  const inp = document.getElementById('corr-width');
  if (inp && !inp.value) inp.value = d.ft;
  const sub = document.getElementById('corr-sub');
  if (sub) sub.textContent = d.hint;
}

function finishCorridor() {
  // Pre-fill dialog with type-aware default
  const ly = S.layers.find((l) => l.id === S.activeLayerId);
  if (ly) _corrDialogForType(ly.type);
  if (S.curPoly.length < 2) {
    cancelDraw();
    return;
  }
  S.pendingLine = [...S.curPoly];
  S.curPoly = [];
  document.getElementById('corr-sub').textContent =
    `${S.pendingLine.length}-vertex centerline.${S.scale ? '' : ' Scale not set.'}`;
  document.getElementById('corr-width').value = '';
  showDlg('dlg-corr');
  setTimeout(() => document.getElementById('corr-width').focus(), 50);
  draw();
}
function confirmCorridor() {
  pushUndo();
  const ft = parseFloat(document.getElementById('corr-width').value);
  if (!ft || ft <= 0) {
    document.getElementById('corr-width').focus();
    return;
  }
  const halfPx = S.scale ? (ft / 2) * S.scale : ft / 2;
  const poly = bufferPolyline(S.pendingLine, halfPx);
  const ly = S.layers.find((l) => l.id === S.activeLayerId);
  if (ly && poly.length > 0) {
    ly.corridorHalfFt = ft / 2;
    ly.polys.push(poly);
    ly.centerlines.push([...S.pendingLine]);
    renderLayers();
  }
  S.pendingLine = [];
  closeDlg('dlg-corr');
  _flashBanner('✓ Corridor added — click to start next', 'corr');
  // Auto-create next corridor layer of same type
  const curLy2 = S.layers.find((l) => l.id === S.activeLayerId);
  if (curLy2) {
    const nid2 = `ly_${++LID}`;
    S.layers.push({
      id: nid2,
      type: curLy2.type,
      name: `${TYPES[curLy2.type].label} ${LID}`,
      visible: true,
      locked: false,
      polys: [],
      centerlines: [],
      corridorHalfFt: curLy2.corridorHalfFt,
      color: curLy2.color,
    });
    S.activeLayerId = nid2;
    S.selLayerId = nid2;
    renderLayers();
  }
  _recheckAllConflicts();
  draw();
}
function cancelCorridor() {
  S.pendingLine = [];
  closeDlg('dlg-corr');
  draw();
}
function confirmPtBuf() {
  pushUndo();
  const ft = parseFloat(document.getElementById('pt-radius').value);
  if (!ft || ft <= 0) {
    document.getElementById('pt-radius').focus();
    return;
  }
  if (!S.curPt) {
    closeDlg('dlg-pt');
    return;
  }
  const ly = S.layers.find((l) => l.id === S.activeLayerId);
  if (ly) {
    ly.radiusFt = ft;
    if (!ly.centers) ly.centers = [];
    ly.centers.push({ x: S.curPt.x, y: S.curPt.y });
    ly.polys.push(circlePolygon(S.curPt.x, S.curPt.y, S.scale ? ft * S.scale : ft));
    renderLayers();
  }
  S.curPt = null;
  closeDlg('dlg-pt');
  _flashBanner('✓ Buffer added — click to place next', 'pt');
  _recheckAllConflicts();
  draw();
}
function cancelPtBuf() {
  S.curPt = null;
  closeDlg('dlg-pt');
  draw();
}
function cancelDraw() {
  S._pendingLayerSpec = null; // discard any unmaterialized pending layer
  // Also remove the active layer if it's empty (user entered draw mode, never clicked)
  if (S.activeLayerId) {
    const ly = S.layers.find((l) => l.id === S.activeLayerId);
    if (ly && !ly.polys.length && !ly.centerlines.length) {
      invalidateAcreageCache();
      S.layers = S.layers.filter((l) => l.id !== S.activeLayerId);
      S.activeLayerId = null;
      renderLayers();
    }
  }
  S.curPoly = [];
  S.curPt = null;
  S.pendingLine = [];
  S.calibPts = [];
  S.envWIP = [];
  setMode('select');
}
function removeLastPoly() {
  const ly = S.layers.find((l) => l.id === S.selLayerId);
  if (ly && ly.polys.length > 0) {
    ly.polys.pop();
    if (ly.centerlines?.length) ly.centerlines.pop();
    renderLayers();
    draw();
  }
}

// ═══ ENVELOPE ════════════════════════════════════════════════

// ═══ DIMENSION TOOL ══════════════════════════════════════════════
function toggleDimMode() {
  if (S.mode === 'dim') {
    setMode('select');
  } else {
    S.dimWIP = null;
    setMode('dim');
  }
  document.getElementById('btn-dim').classList.toggle('on', S.mode === 'dim');
}
function handleDimClick(w) {
  const pt = S.snapPt ? { ...S.snapPt } : w;
  if (!S.dimWIP) {
    // First point
    S.dimWIP = { ...pt };
    _flashBanner('MEASURE: click second point', 'vis');
  } else {
    // Second point — commit dimension
    pushUndo();
    const id = 'dim_' + Date.now();
    S.dims.push({ id, p1: { ...S.dimWIP }, p2: { ...pt } });
    S.dimWIP = null;
    setMode('dim'); // stay in dim mode for multi-measurement
    renderLayers();
    draw();
  }
}
function clearDims() {
  pushUndo();
  S.dims = [];
  S.dimWIP = null;
  renderLayers();
  draw();
}
function deleteDim(id) {
  pushUndo();
  S.dims = S.dims.filter((d) => d.id !== id);
  renderLayers();
  draw();
}

// Draw all dimension annotations — architectural style
// Extension lines, oblique tick marks, text above line (no pill)
function rDims(iz) {
  if (!S.showDims || !S.scale) return;
  ctx.save();
  const allDims = [...S.dims];
  if (S.mode === 'dim' && S.dimWIP && S.mouseW)
    allDims.push({ id: '_wip', p1: S.dimWIP, p2: S.mouseW, wip: true });

  for (const d of allDims) {
    const { p1, p2, wip } = d;
    const dx = p2.x - p1.x,
      dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;

    const ft = S.scale ? len / S.scale : 0;
    const label = ft >= 5280 ? (ft / 5280).toFixed(2) + ' mi' : Math.round(ft) + "'";
    const ux = dx / len,
      uy = dy / len; // unit along dimension
    const nx = -uy,
      ny = ux; // normal (perpendicular, left of direction)

    // Dimension line offset from measured points
    const off = 18 * iz;
    const lx1 = p1.x + nx * off,
      ly1 = p1.y + ny * off;
    const lx2 = p2.x + nx * off,
      ly2 = p2.y + ny * off;

    const col = wip ? 'rgba(80,100,200,0.7)' : '#1a1a1a';
    const lw = 0.75 * iz;
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.setLineDash(wip ? [4 * iz, 3 * iz] : []);

    // Extension lines: start 2px from measured point, overshoot 4px past dim line
    const gap = 2 * iz,
      over = 4 * iz;
    ctx.beginPath();
    ctx.moveTo(p1.x + nx * gap, p1.y + ny * gap);
    ctx.lineTo(lx1 + nx * over, ly1 + ny * over);
    ctx.moveTo(p2.x + nx * gap, p2.y + ny * gap);
    ctx.lineTo(lx2 + nx * over, ly2 + ny * over);
    ctx.stroke();

    // Dimension line (full, will be interrupted by text below)
    const fs = Math.max(8, 9 * iz);
    ctx.font = _font(fs, false);
    const tw = ctx.measureText(label).width;
    const textGap = tw / 2 + 4 * iz; // half-gap around text in dim line
    const mx = (lx1 + lx2) / 2,
      my = (ly1 + ly2) / 2;
    const angle = Math.atan2(ly2 - ly1, lx2 - lx1);
    // Draw dim line in two segments leaving a gap for the text
    ctx.beginPath();
    ctx.moveTo(lx1, ly1);
    ctx.lineTo(mx - ux * textGap, my - uy * textGap);
    ctx.moveTo(mx + ux * textGap, my + uy * textGap);
    ctx.lineTo(lx2, ly2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Oblique tick marks at each end — 45° slash across dim line
    // Tick: short line from (lx ± tick_half * perpendicular_to_dim_at_45)
    const tk = 5 * iz; // half-tick length
    // Tick direction: 45° between dim direction and normal = (ux+nx, uy+ny) normalised
    const tkLen = Math.hypot(1, 1);
    const tkX = (ux + nx) / tkLen,
      tkY = (uy + ny) / tkLen;
    ctx.lineWidth = 1.2 * iz;
    ctx.beginPath();
    ctx.moveTo(lx1 - tkX * tk, ly1 - tkY * tk);
    ctx.lineTo(lx1 + tkX * tk, ly1 + tkY * tk);
    ctx.moveTo(lx2 - tkX * tk, ly2 - tkY * tk);
    ctx.lineTo(lx2 + tkX * tk, ly2 + tkY * tk);
    ctx.stroke();

    // Text above the dimension line (offset toward normal direction)
    const textLift = 4 * iz; // distance above dim line
    ctx.save();
    ctx.translate(mx + nx * textLift, my + ny * textLift);
    const ang = ((((angle * 180) / Math.PI) % 360) + 360) % 360;
    if (ang > 90 && ang < 270) ctx.rotate(angle + Math.PI);
    else ctx.rotate(angle);
    // Subtle white halo behind text
    ctx.lineWidth = 2.5 * iz;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.font = _font(fs, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = wip ? 'rgba(60,80,200,0.85)' : '#111';
    ctx.fillText(label, 0, 0);
    // Store screen rect for click detection (feature 3)
    if (!wip) {
      const ang2 = ((((angle * 180) / Math.PI) % 360) + 360) % 360;
      const flip = ang2 > 90 && ang2 < 270;
      const cosa = Math.cos(flip ? angle + Math.PI : angle);
      const sina = Math.sin(flip ? angle + Math.PI : angle);
      const wx = mx + nx * textLift,
        wy = my + ny * textLift;
      d._txtX = wx;
      d._txtY = wy;
      d._txtW = tw + 6 * iz;
      d._txtH = fs + 2 * iz;
      d._angle = flip ? angle + Math.PI : angle;
    }
    ctx.restore();

    // Delete handle (small ×)
    if (!wip) {
      ctx.beginPath();
      ctx.arc(lx2 + nx * 6 * iz, ly2 + ny * 6 * iz, 4.5 * iz, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220,38,38,0.65)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.8 * iz;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ── Alignment snap guides ─────────────────────────────────────────────
const ALIGN_THRESH = 7; // px in screen space — snap when dragged edge/center within this

// ── Dimension text click → editable inline input ─────────────────

let _dimEditId = null; // id of dim being edited

function dimEditHitTest(wx, wy) {
  if (!S.dims || !S.dims.length) return null;
  for (const d of S.dims) {
    if (!d._txtX) continue;
    // Rotate click point into the text's local frame
    const cosa = Math.cos(-d._angle),
      sina = Math.sin(-d._angle);
    const rx = (wx - d._txtX) * cosa - (wy - d._txtY) * sina;
    const ry = (wx - d._txtX) * sina + (wy - d._txtY) * cosa;
    if (Math.abs(rx) < d._txtW / 2 + 2 && ry > -d._txtH - 4 && ry < 4) return d;
  }
  return null;
}

function dimEditOpen(d, screenX, screenY) {
  _dimEditId = d.id;
  const ft = S.scale ? Math.round(Math.hypot(d.p2.x - d.p1.x, d.p2.y - d.p1.y) / S.scale) : 0;
  const inp = document.getElementById('dim-edit-input');
  const ov = document.getElementById('dim-edit-overlay');
  inp.value = ft;
  ov.style.left = screenX - 45 + 'px';
  ov.style.top = screenY - 20 + 'px';
  ov.style.display = 'block';
  setTimeout(() => {
    inp.focus();
    inp.select();
  }, 30);
}

function dimEditKey(e) {
  if (e.key === 'Enter') {
    dimEditCommit;
    e.preventDefault();
  } else if (e.key === 'Escape') {
    dimEditCancel();
  }
}

function dimEditCommit() {
  const inp = document.getElementById('dim-edit-input');
  const newFt = parseFloat(inp.value);
  if (!isNaN(newFt) && newFt > 0 && S.scale && _dimEditId) {
    const d = S.dims.find((x) => x.id === _dimEditId);
    if (d) {
      const newPx = newFt * S.scale;
      // Direction vector of the dimension
      const dx = d.p2.x - d.p1.x,
        dy = d.p2.y - d.p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) {
        dimEditCancel();
        return;
      }
      const ux = dx / len,
        uy = dy / len;
      // Move p2 to be newPx from p1 along same direction
      const newP2 = { x: d.p1.x + ux * newPx, y: d.p1.y + uy * newPx };
      // Find a block whose center is near p2 — that's the block to move
      const nearBlock = _findNearBlock(d.p2);
      if (nearBlock) {
        pushUndo();
        const delta = { x: newP2.x - d.p2.x, y: newP2.y - d.p2.y };
        nearBlock.x += delta.x;
        nearBlock.y += delta.y;
        d.p2 = { ...newP2 };
        checkBldgConflicts &&
          S.placements.forEach((pl) =>
            checkBldgConflicts(
              pl,
              S.placements.filter((p) => p !== pl),
            ),
          );
        if (S.mvRoutes.length) computeMVRoutes();
        updateResults();
      } else {
        // No block found — just resize the dimension annotation
        pushUndo();
        d.p2 = { ...newP2 };
      }
      draw();
    }
  }
  dimEditCancel();
}

function dimEditCancel() {
  document.getElementById('dim-edit-overlay').style.display = 'none';
  _dimEditId = null;
}

function _findNearBlock(pt) {
  const TOL = 30; // px tolerance
  for (const pl of S.placements) {
    const cx = pl.x + pl.pw / 2,
      cy = pl.y + pl.ph / 2;
    if (
      Math.hypot(cx - pt.x, cy - pt.y) < TOL ||
      (pt.x > pl.x - TOL &&
        pt.x < pl.x + pl.pw + TOL &&
        pt.y > pl.y - TOL &&
        pt.y < pl.y + pl.ph + TOL)
    )
      return pl;
  }
  for (const sub of S.substations) {
    const cx = sub.x + sub.pw / 2,
      cy = sub.y + sub.ph / 2;
    if (
      Math.hypot(cx - pt.x, cy - pt.y) < TOL ||
      (pt.x > sub.x - TOL &&
        pt.x < sub.x + sub.pw + TOL &&
        pt.y > sub.y - TOL &&
        pt.y < sub.y + sub.ph + TOL)
    )
      return sub;
  }
  for (const p of S.ponds) {
    if (Math.hypot(p.x + p.pw / 2 - pt.x, p.y + p.ph / 2 - pt.y) < TOL) return p;
  }
  return null;
}

// ── State auto-detection from coordinates ────────────────────────
// Bounding boxes for all 48 contiguous US states + AK/HI.
// Where boxes overlap (common near borders), closest centroid wins.
const _STATE_BOUNDS = {
  AL: { b: [30.14, 84.89, 35.01, 88.47], cx: 86.8, cy: 32.8 },
  AK: { b: [54.0, 130.0, 71.5, 180.0], cx: 153.0, cy: 64.0 },
  AZ: { b: [31.33, 109.05, 37.0, 114.82], cx: 111.9, cy: 34.3 },
  AR: { b: [33.0, 89.64, 36.5, 94.62], cx: 92.4, cy: 34.8 },
  CA: { b: [32.53, 114.13, 42.01, 124.41], cx: 119.4, cy: 37.2 },
  CO: { b: [37.0, 102.04, 41.0, 109.05], cx: 105.5, cy: 39.0 },
  CT: { b: [41.0, 71.78, 42.05, 73.73], cx: 72.7, cy: 41.6 },
  DE: { b: [38.45, 74.98, 39.84, 75.79], cx: 75.5, cy: 39.1 },
  FL: { b: [24.52, 80.03, 31.0, 87.63], cx: 81.5, cy: 28.1 },
  GA: { b: [30.36, 80.84, 35.0, 85.61], cx: 83.4, cy: 32.7 },
  HI: { b: [18.92, 154.81, 22.24, 160.25], cx: 157.5, cy: 20.5 },
  ID: { b: [42.0, 111.04, 49.0, 117.24], cx: 114.5, cy: 45.5 },
  IL: { b: [36.97, 87.49, 42.51, 91.51], cx: 89.2, cy: 40.1 },
  IN: { b: [37.77, 84.78, 41.76, 88.1], cx: 86.3, cy: 39.8 },
  IA: { b: [40.38, 90.14, 43.5, 96.64], cx: 93.5, cy: 42.1 },
  KS: { b: [37.0, 94.6, 40.0, 102.05], cx: 98.4, cy: 38.5 },
  KY: { b: [36.5, 81.96, 39.15, 89.57], cx: 85.3, cy: 37.8 },
  LA: { b: [28.93, 88.82, 33.02, 94.04], cx: 92.0, cy: 31.0 },
  ME: { b: [43.06, 66.95, 47.46, 71.08], cx: 69.2, cy: 45.3 },
  MD: { b: [37.91, 75.05, 39.72, 79.49], cx: 77.0, cy: 39.0 },
  MA: { b: [41.24, 69.93, 42.89, 73.53], cx: 71.5, cy: 42.4 },
  MI: { b: [41.7, 82.41, 48.31, 90.42], cx: 85.4, cy: 44.3 },
  MN: { b: [43.5, 89.49, 49.38, 97.24], cx: 94.3, cy: 46.4 },
  MS: { b: [30.17, 88.1, 35.01, 91.65], cx: 89.7, cy: 32.7 },
  MO: { b: [36.0, 89.1, 40.61, 95.77], cx: 92.5, cy: 38.4 },
  MT: { b: [44.36, 104.04, 49.0, 116.05], cx: 109.6, cy: 46.9 },
  NE: { b: [40.0, 95.31, 43.0, 104.05], cx: 99.9, cy: 41.5 },
  NV: { b: [35.0, 114.04, 42.0, 120.0], cx: 116.7, cy: 39.3 },
  NH: { b: [42.7, 70.61, 45.31, 72.56], cx: 71.6, cy: 43.7 },
  NJ: { b: [38.93, 73.9, 41.36, 75.56], cx: 74.5, cy: 40.1 },
  NM: { b: [31.33, 103.0, 37.0, 109.05], cx: 106.1, cy: 34.4 },
  NY: { b: [40.5, 71.86, 45.01, 79.76], cx: 75.1, cy: 42.9 },
  NC: { b: [33.84, 75.46, 36.59, 84.32], cx: 79.4, cy: 35.5 },
  ND: { b: [45.94, 96.56, 49.0, 104.05], cx: 100.5, cy: 47.5 },
  OH: { b: [38.4, 80.52, 42.32, 84.82], cx: 82.8, cy: 40.4 },
  OK: { b: [33.62, 94.43, 37.0, 103.0], cx: 97.5, cy: 35.6 },
  OR: { b: [41.99, 116.46, 46.24, 124.57], cx: 120.5, cy: 44.0 },
  PA: { b: [39.72, 74.69, 42.27, 80.52], cx: 77.2, cy: 41.2 },
  RI: { b: [41.15, 71.13, 42.02, 71.91], cx: 71.5, cy: 41.7 },
  SC: { b: [32.04, 78.54, 35.22, 83.35], cx: 81.0, cy: 33.8 },
  SD: { b: [42.48, 96.44, 45.94, 104.06], cx: 100.3, cy: 44.4 },
  TN: { b: [35.0, 81.65, 36.68, 90.31], cx: 86.3, cy: 35.9 },
  TX: { b: [25.84, 93.51, 36.5, 106.65], cx: 99.3, cy: 31.5 },
  UT: { b: [37.0, 109.04, 42.0, 114.05], cx: 111.5, cy: 39.5 },
  VT: { b: [42.73, 71.5, 45.02, 73.44], cx: 72.7, cy: 44.0 },
  VA: { b: [36.54, 75.24, 39.47, 83.68], cx: 79.5, cy: 37.9 },
  WA: { b: [45.54, 116.92, 49.0, 124.77], cx: 120.5, cy: 47.5 },
  WV: { b: [37.2, 77.72, 40.64, 82.64], cx: 80.5, cy: 38.9 },
  WI: { b: [42.49, 86.25, 47.08, 92.89], cx: 89.6, cy: 44.8 },
  WY: { b: [41.0, 104.05, 45.0, 111.05], cx: 107.6, cy: 43.0 },
};

// Detect US state from decimal degrees.
// Where bboxes overlap, pick the state whose centroid is closest.
function _detectState(lat, lon) {
  lon = Math.abs(lon); // stored as negative for west but bounds are positive
  const candidates = [];
  for (const [st, d] of Object.entries(_STATE_BOUNDS)) {
    const [minLat, minLon, maxLat, maxLon] = d.b;
    if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon)
      candidates.push({ st, dist: Math.hypot(lat - d.cy, lon - d.cx) });
  }
  if (!candidates.length) return '';
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0].st;
}

function onCoordsInput() {
  if (!S.siteHazards) S.siteHazards = {};
  const lat = parseFloat(document.getElementById('hz-lat')?.value);
  const lon = parseFloat(document.getElementById('hz-lon')?.value);
  if (!S.siteHazards) S.siteHazards = {};
  S.siteHazards.lat = isNaN(lat) ? undefined : lat;
  S.siteHazards.lon = isNaN(lon) ? undefined : lon;
  if (!isNaN(lat) && !isNaN(lon)) {
    const st = _detectState(lat, lon);
    if (st && !S.siteHazards._stateOverride) {
      S.siteHazards.state = st;
      _updateStatePill(st);
    }
  }
  updateDashboard();
}

function onStateOverride(val) {
  if (!S.siteHazards) S.siteHazards = {};
  if (val) {
    S.siteHazards.state = val;
    S.siteHazards._stateOverride = true;
  } else {
    S.siteHazards._stateOverride = false;
    // Re-detect from coords
    const lat = parseFloat(document.getElementById('hz-lat')?.value);
    const lon = parseFloat(document.getElementById('hz-lon')?.value);
    if (!isNaN(lat) && !isNaN(lon)) S.siteHazards.state = _detectState(lat, lon);
  }
  _updateStatePill(S.siteHazards.state || '—');
  updateDashboard();
}

function _updateStatePill(st) {
  if (!st) st = '—';
  const d = document.getElementById('site-state-display');
  const p = document.getElementById('dash-state-pill');
  const val = st || '—';
  const hasState = st && st !== '—';
  if (d) {
    d.textContent = val;
    d.style.color = hasState ? 'var(--txt)' : 'var(--txt2)';
    d.style.borderColor = hasState ? 'var(--acc)' : 'var(--bdr)';
  }
  if (p) {
    p.textContent = hasState ? st : 'no state';
    p.style.color = hasState ? 'var(--acc)' : 'var(--txt2)';
  }
}

function _snapAlign(nx, ny, pw, ph, skipIdx, skipType) {
  S.alignGuides = [];
  const THRESH = ALIGN_THRESH / S.zoom;
  let sx = nx,
    sy = ny;
  const rects = [];
  S.placements.forEach((pl, i) => {
    if (skipType === 'dc' && i === skipIdx) return;
    rects.push({ x: pl.x, y: pl.y, w: pl.pw, h: pl.ph });
  });
  S.substations.forEach((sub, i) => {
    if (skipType === 'sub' && i === skipIdx) return;
    rects.push({ x: sub.x, y: sub.y, w: sub.pw, h: sub.ph });
  });
  S.ponds.forEach((p, i) => {
    if (skipType === 'pond' && i === skipIdx) return;
    rects.push({ x: p.x, y: p.y, w: p.pw, h: p.ph });
  });
  const myCX = nx + pw / 2,
    myCY = ny + ph / 2,
    myR = nx + pw,
    myB = ny + ph;
  for (const r of rects) {
    const oCX = r.x + r.w / 2,
      oCY = r.y + r.h / 2,
      oR = r.x + r.w,
      oB = r.y + r.h;
    // Vertical guides
    const vC = [
      { mv: nx, ov: r.x, snap: r.x, gx: r.x, ctr: false },
      { mv: nx, ov: oR, snap: oR, gx: oR, ctr: false },
      { mv: myCX, ov: oCX, snap: oCX - pw / 2, gx: oCX, ctr: true },
      { mv: myR, ov: r.x, snap: r.x - pw, gx: r.x, ctr: false },
      { mv: myR, ov: oR, snap: oR - pw, gx: oR, ctr: false },
    ];
    for (const v of vC) {
      if (Math.abs(v.mv - v.ov) < THRESH) {
        sx = v.snap;
        S.alignGuides.push({ axis: 'v', pos: v.gx, color: v.ctr ? '#06B6D4' : '#818CF8' });
        break;
      }
    }
    // Horizontal guides
    const hC = [
      { mv: ny, ov: r.y, snap: r.y, gy: r.y, ctr: false },
      { mv: ny, ov: oB, snap: oB, gy: oB, ctr: false },
      { mv: myCY, ov: oCY, snap: oCY - ph / 2, gy: oCY, ctr: true },
      { mv: myB, ov: r.y, snap: r.y - ph, gy: r.y, ctr: false },
      { mv: myB, ov: oB, snap: oB - ph, gy: oB, ctr: false },
    ];
    for (const h of hC) {
      if (Math.abs(h.mv - h.ov) < THRESH) {
        sy = h.snap;
        S.alignGuides.push({ axis: 'h', pos: h.gy, color: h.ctr ? '#06B6D4' : '#818CF8' });
        break;
      }
    }
  }
  return { x: sx, y: sy };
}

function rAlignGuides() {
  if (!S.alignGuides || !S.alignGuides.length) return;
  ctx.save();
  ctx.setLineDash([5 / S.zoom, 4 / S.zoom]);
  for (const g of S.alignGuides) {
    ctx.strokeStyle = g.color + 'cc';
    ctx.lineWidth = 1 / S.zoom;
    ctx.beginPath();
    if (g.axis === 'v') {
      ctx.moveTo(g.pos, -99999);
      ctx.lineTo(g.pos, 99999);
    } else {
      ctx.moveTo(-99999, g.pos);
      ctx.lineTo(99999, g.pos);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}
// ═══ AUTO-GENERATE DEVELOPABLE AREA ══════════════════════════
// Computes inward offset of Property Line polygon at the security
// setback distance, then sets it as the Developable Area (envelope).

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMPGLevers(type) {
  const L = {
    wetland_jd:
      'Approved JD — avoidance first. NWP 39/57 if <0.5 ac, <300 LF (60-90 days). Individual Permit if larger (12-18 months). Mitigation banking for credits. Phase 1 must be on upland. Approved JD binding on Corps for 5 years.',
    wetland_pjd:
      'Preliminary JD — treat as jurisdictional. Upgrade to Approved JD before permit application. Avoidance strongly preferred — applicant bears risk without Approved JD. Same permit path as wetland_jd once JD confirmed.',
    wetland_nwi:
      'NWI is NOT a jurisdictional determination. Field delineation + USACE Approved JD required before design. Budget 60-120 days. On Phase 1 critical path. If JD confirms jurisdiction: NWP 39/57 (<0.5 ac) or Individual Permit (larger). If non-jurisdictional: check state program.',
    wetland_nonjd:
      'No federal Section 404 required. Check state wetland program (NJ, NY, CA, WA, etc. have independent programs). Confirm with Civil EOR. Generally lower risk than jurisdictional but verify state law before assuming no constraint.',
    wetland:
      'Treat as jurisdictional until JD confirms otherwise. Field delineation required. NWP 39/57 for small impacts (60-90 days). Individual Permit for larger (12-18 months). Phase 1 must be on upland.',
    floodplain:
      'FFE = BFE + 2 ft min (3 ft if FM Global DS 1-40). CLOMR before building permit. Compensatory storage required (FEMA no net rise). FM Global: 500-yr governs. Phase 1 on highest ground.',
    easement:
      'Written consent from holder before grading. Record encroachment agreement and title insurance. Buildings cannot be placed over most utility easements. Deed restriction review required.',
    corridor:
      'EMF setback: 50 ft (69 kV) / 100 ft (138 kV) / 150 ft (230 kV) / 200 ft (345 kV). Non-negotiable. Undergrounding or reroute — initiate utility negotiations in Phase 1.',
    pipeline_gas:
      'Hard block — no occupied structure over pipeline (ASME B31.8). Blast radius: 50 ft (<60 PSI) / 100 ft (60-250 PSI) / site-specific (>250 PSI). Confirm MAOP with operator.',
    pipeline_water: 'Utility separation agreement required. HDD or cased bore at all crossings.',
    road_row:
      'DOT driveway permit — 30-90 days. TIS likely if >100 peak-hour trips. Sight distance analysis required.',
    railroad:
      'Railroad operator agreement — 90-180 days. Flagging during construction within 50 ft of track.',
    well_buf:
      'Confirm setback with state environmental agency (typically 100-200 ft). Decommission abandoned wells — Phase 1 ESA scope item.',
    cemetery_buf:
      'Section 106 NHPA review if federal nexus. Phase I archaeological survey likely required. Avoidance only.',
    tower_buf:
      'Confirm setback with property owner and AHJ. FAA Part 77 if within 3 miles of airport.',
    setback:
      'Confirm whether regulatory or voluntary. AHJ variance if relief needed — 60-120 days.',
    other: 'Review with Civil EOR. Confirm regulatory status and permit trigger with local AHJ.',
  };
  return L[type] || L.other;
}

// ═══ ENTRANCE MARKERS ════════════════════════════════════════════

const ENTRANCE_COLORS = { main: '#16A34A', secondary: '#F59E0B' };

function startMarkEntrance(type) {
  pushUndo();
  setMode('entrance');
  S._entranceType = type;
  document.getElementById('btn-entrance-main')?.classList.toggle('on', type === 'main');
  document.getElementById('btn-entrance-sec')?.classList.toggle('on', type === 'secondary');
  _flashBanner(
    `Click on or near the property line to mark the ${type === 'main' ? 'main' : 'secondary'} entrance`,
    'vis',
  );
}

function placeEntrance(w) {
  // Snap click to nearest point on property line
  const poly = getPropLinePoly();
  let best = null,
    bestDist = Infinity;
  if (poly && poly.length >= 2) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const pt = _nearestOnSegment(w, a, b);
      const d = Math.hypot(pt.x - w.x, pt.y - w.y);
      if (d < bestDist) {
        bestDist = d;
        best = { ...pt, edgeI: i };
      }
    }
    // Inbound direction = perpendicular pointing inward (toward centroid)
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
    const inX = cx - best.x,
      inY = cy - best.y;
    const mag = Math.hypot(inX, inY) || 1;
    best.inDirX = inX / mag;
    best.inDirY = inY / mag;
  } else {
    // No property line — just place at click with no snap
    best = { x: w.x, y: w.y, inDirX: 0, inDirY: -1 };
  }
  best.type = S._entranceType || 'main';
  best.id = 'ent_' + Date.now();

  if (!S.entrances) S.entrances = [];
  S.entrances = S.entrances.filter((e) => e.type !== best.type);
  S.entrances.push(best);

  setMode('select');
  document.getElementById('btn-entrance-main')?.classList.remove('on');
  document.getElementById('btn-entrance-sec')?.classList.remove('on');
  renderEntranceList();
  draw();
}

function _nearestOnSegment(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function clearEntrances() {
  pushUndo();
  S.entrances = [];
  renderEntranceList();
  draw();
}

function renderEntranceList() {
  const el = document.getElementById('entrance-list');
  if (!el) return;
  if (!S.entrances) S.entrances = [];
  const ents = S.entrances;
  if (!ents.length) {
    el.innerHTML = '<span style="color:var(--txt2);font-style:italic">No entrances marked</span>';
    return;
  }
  el.innerHTML = ents
    .map(
      (e) => `
    <div style="display:flex;align-items:center;gap:5px">
      <span style="color:${ENTRANCE_COLORS[e.type] || '#888'};font-size:14px">&#9658;</span>
      <span style="font-weight:700;color:${ENTRANCE_COLORS[e.type] || '#888'}">${e.type === 'main' ? 'Main' : 'Secondary'}</span>
      <span style="color:var(--txt2)">${S.scale ? Math.round((e.x / S.scale) * 10) / 10 + ', ' + Math.round((e.y / S.scale) * 10) / 10 + ' ft' : ''}</span>
      <button class="ico danger" style="margin-left:auto;font-size:9px" onclick="S.entrances=S.entrances.filter(e=>e.id!=='${e.id}');renderEntranceList();draw()">&#215;</button>
    </div>`,
    )
    .join('');
}

// Draw entrance markers on canvas
function rEntrances(iz) {
  const ents = S.entrances || [];
  if (!ents.length) return;
  ents.forEach((e) => {
    const col = ENTRANCE_COLORS[e.type] || '#16A34A';
    const r = 10 * iz;
    // Circle at boundary point
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
    ctx.fillStyle = col + '33';
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2 * iz;
    ctx.stroke();
    // Arrow pointing inward
    const aLen = 22 * iz;
    const ax = e.x + e.inDirX * aLen,
      ay = e.y + e.inDirY * aLen;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(ax, ay);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5 * iz;
    ctx.stroke();
    // Arrowhead
    const hSize = 6 * iz;
    const angle = Math.atan2(e.inDirY, e.inDirX);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - Math.cos(angle - 0.4) * hSize, ay - Math.sin(angle - 0.4) * hSize);
    ctx.lineTo(ax - Math.cos(angle + 0.4) * hSize, ay - Math.sin(angle + 0.4) * hSize);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    // Label
    const label = e.type === 'main' ? 'MAIN' : 'SEC';
    const fs = Math.max(7, 8 * iz);
    ctx.font = `700 ${fs}px var(--mono,monospace)`;
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lx = e.x - e.inDirX * r * 1.8,
      ly = e.y - e.inDirY * r * 1.8;
    ctx.fillText(label, lx, ly);
  });
}

// ═══ MASTER PLACE ════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// ZONING & REGULATORY PROFILE
// Reverse geocode → ArcGIS zoning query → municipal code setback/noise parse
// ═══════════════════════════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════════════════════
// ── Regulatory Panel — Setback helpers ───────────────────────────────
// ══════════════════════════════════════════════════════════════════════

/** Populate setback inputs from S.zoningProfile after a successful zoning fetch */
function _populateSetbackInputs() {
  const zp = S.zoningProfile;
  if (!zp || !zp.setbacks) return;
  const sb = zp.setbacks;
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el && val != null) {
      el.value = val;
    }
  };
  set('sb-front', sb.front_ft);
  set('sb-side', sb.side_ft);
  set('sb-rear', sb.rear_ft);
  set('sb-gen', sb.generator_from_property_ft);
  set('sb-height', sb.max_height_ft);
  set('sb-landscape', sb.landscape_buffer_ft);

  // Update S state
  S._sbFront = sb.front_ft || 50;
  S._sbSide = sb.side_ft || 20;
  S._sbRear = sb.rear_ft || 30;
  S._sbGen = sb.generator_from_property_ft || 60;
  S._sbHeight = sb.max_height_ft || 65;
  S._sbLandscape = sb.landscape_buffer_ft || 15;
  if (typeof _autoComputeEnvelope === 'function') _autoComputeEnvelope();

  // Show/hide unincorporated note
  const uninc = document.getElementById('reg-uninc-note');
  if (uninc) {
    const city = (zp.jurisdiction?.city || '').trim();
    const isUninc =
      !city ||
      city.toLowerCase().includes('unincorporated') ||
      city.toLowerCase().includes('county');
    uninc.style.display = isUninc ? 'block' : 'none';
  }

  // Populate noise/acoustic fields
  if (zp.noise) {
    const _no = zp.noise;
    const _setN = (id, val) => {
      const el = document.getElementById(id);
      if (el && val != null) el.value = val;
    };
    _setN('noise-day', _no.daytime_dBA);
    _setN('noise-night', _no.nighttime_dBA);
    _setN('noise-const-wkd', _no.construction_hours_weekday);
    _setN('noise-const-sat', _no.construction_hours_saturday);
    _setN('noise-const-sun', _no.construction_hours_sunday);
    _setN('noise-gen-test', _no.generator_testing_max_hrs_month);
    if (_no.measurement_location) {
      const _sel = document.getElementById('noise-measure-loc');
      if (_sel) _sel.value = _no.measurement_location;
    }
    S._noiseDayDBA = _no.daytime_dBA || 65;
    S._noiseNightDBA = _no.nighttime_dBA || 55;
    S._noiseConstWkd = _no.construction_hours_weekday || '7AM–6PM';
    S._noiseConstSat = _no.construction_hours_saturday || '8AM–2PM';
    S._noiseConstSun = _no.construction_hours_sunday || 'Prohibited';
    S._noiseGenTest = _no.generator_testing_max_hrs_month || 4;
    S._noiseMeasureLoc = _no.measurement_location || 'property line';
  }

  // Show zoning summary
  const sumDiv = document.getElementById('reg-zoning-summary');
  const detDiv = document.getElementById('reg-zoning-detail');
  if (sumDiv && detDiv && zp.zoning) {
    const dcStatus =
      {
        permitted_by_right: 'Permitted by right',
        conditional_use: 'Conditional Use Permit required',
        special_use_permit: 'Special Use Permit required',
        not_permitted: 'Not permitted — rezoning required',
        unknown: 'Status unconfirmed',
      }[zp.dc_use?.status || 'unknown'] || 'Status unconfirmed';
    detDiv.innerHTML =
      `<b>${zp.zoning.code || '?'}</b> — ${zp.zoning.description || ''}` +
      `<br>DC use: <b>${dcStatus}</b>` +
      (zp.dc_use?.notes ? `<br><span style="color:var(--txt2)">${zp.dc_use.notes}</span>` : '') +
      (zp.jurisdiction
        ? `<br>${[zp.jurisdiction.city, zp.jurisdiction.county, zp.jurisdiction.state].filter(Boolean).join(', ')}`
        : '');
    sumDiv.style.display = 'block';
  }
}

/**
 * Polygon inward offset using edge-normal method.
 * All coordinates in canvas pixels. offsetPx = uniform inset distance.
 * Returns offset polygon or null if degenerate.
 */
function _offsetPolygon(pts, offsetPx) {
  const n = pts.length;
  if (n < 3) return null;
  // Compute inward normals for each edge
  const normals = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.001) {
      normals.push({ x: 0, y: 0 });
      continue;
    }
    // Right-hand inward normal (assumes CCW winding; flip if CW)
    normals.push({ x: dy / len, y: -dx / len });
  }
  // Detect winding: positive area = CCW
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    area += a.x * b.y - b.x * a.y;
  }
  const windSign = area > 0 ? -1 : 1; // canvas Y-down: CW polygon has positive area; inward needs negative sign
  // Offset each edge
  const edges = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const nx = normals[i].x * windSign,
      ny = normals[i].y * windSign;
    edges.push({
      x1: a.x + nx * offsetPx,
      y1: a.y + ny * offsetPx,
      x2: b.x + nx * offsetPx,
      y2: b.y + ny * offsetPx,
    });
  }
  // Intersect adjacent offset edges → new vertices
  const result = [];
  for (let i = 0; i < n; i++) {
    const e1 = edges[(i + n - 1) % n],
      e2 = edges[i];
    const dx1 = e1.x2 - e1.x1,
      dy1 = e1.y2 - e1.y1;
    const dx2 = e2.x2 - e2.x1,
      dy2 = e2.y2 - e2.y1;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 0.0001) {
      result.push({ x: e2.x1, y: e2.y1 });
      continue;
    }
    const t = ((e2.x1 - e1.x1) * dy2 - (e2.y1 - e1.y1) * dx2) / denom;
    result.push({ x: e1.x1 + dx1 * t, y: e1.y1 + dy1 * t });
  }
  return result;
}

/** Apply setback lines to canvas from project_boundary layers */
function applySetbacksToCanvas() {
  const front = parseFloat(document.getElementById('sb-front')?.value) || 50;
  const side = parseFloat(document.getElementById('sb-side')?.value) || 20;
  const rear = parseFloat(document.getElementById('sb-rear')?.value) || 30;
  // Use minimum of front/side/rear as uniform offset (visual approximation)
  // A full directional implementation requires knowing which edge faces the road
  const sbFt = Math.min(front, side, rear);
  const sbPx = sbFt * (S.scale || 0.5);

  const pbLayers = S.layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys?.length,
  );
  if (!pbLayers.length) {
    const note = document.getElementById('sb-apply-note');
    if (note) {
      note.style.display = 'block';
      note.style.background = '#FEF2F2';
      note.style.borderColor = '#FECACA';
      note.style.color = '#DC2626';
      note.textContent =
        'No Property Line layer found. Draw a project_boundary layer first, then apply setbacks.';
    }
    return;
  }

  // Remove existing auto-setback layer
  S.layers = S.layers.filter((l) => l._autoSetback !== true);

  const polys = [];
  for (const layer of pbLayers) {
    for (const poly of layer.polys) {
      if (!poly || poly.length < 3) continue;
      const offset = _offsetPolygon(poly, sbPx);
      if (offset && offset.length >= 3) polys.push(offset);
    }
  }

  if (!polys.length) {
    const note = document.getElementById('sb-apply-note');
    if (note) {
      note.style.display = 'block';
      note.textContent = 'Could not compute setback polygon — check property line geometry.';
    }
    return;
  }

  pushUndo();
  S.layers.push({
    id: 'auto_setback_' + Date.now(),
    type: 'setback',
    name: `Regulatory Setback (${sbFt} ft min)`,
    visible: true,
    locked: false,
    polys,
    centerlines: [],
    color: '#BB8FCE',
    _autoSetback: true,
  });

  const note = document.getElementById('sb-apply-note');
  if (note) {
    note.style.display = 'block';
    note.style.background = '#F0FDF4';
    note.style.borderColor = '#BBF7D0';
    note.style.color = '#15803D';
    note.textContent =
      'Setback layer applied (' +
      sbFt +
      ' ft uniform min). For asymmetric front/side/rear setbacks, draw a custom Regulatory Setback polygon layer.';
  }
  _autoComputeEnvelope();
  invalidateAcreageCache();
  draw();
  updateResults();
}

function removeAutoSetback() {
  const before = S.layers.length;
  S.layers = S.layers.filter((l) => l._autoSetback !== true);
  if (S.layers.length < before) {
    const note = document.getElementById('sb-apply-note');
    if (note) {
      note.style.display = 'block';
      note.style.background = '#F9FAFB';
      note.style.borderColor = '#E5E7EB';
      note.style.color = '#6B7280';
      note.textContent = 'Setback overlay removed.';
    }
    draw();
    updateResults();
  }
}

async function fetchZoningProfile() {
  const lat = parseFloat(document.getElementById('hz-lat')?.value);
  const lon = parseFloat(document.getElementById('hz-lon')?.value);
  if (isNaN(lat) || isNaN(lon)) {
    alert('Enter latitude and longitude in the Site section first.');
    return;
  }
  const key = document.getElementById('api-key').value.trim();
  if (!key) {
    alert('Enter your Anthropic API key in AI Settings to use zoning research.');
    return;
  }

  const resEl = document.getElementById('hz-zoning-result');
  const btn = document.getElementById('btn-zoning');
  const _setStatus = (msg) => {
    if (resEl) resEl.innerHTML = `<span style="color:#7C3AED">${msg}</span>`;
  };

  btn && (btn.disabled = true);
  S._zoningLoading = true;
  _setStatus('⏳ Reverse geocoding…');

  try {
    // ── STEP 1: Nominatim reverse geocode ──────────────────────────────
    let geoData = null;
    try {
      const gr = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=14&addressdetails=1`,
        { headers: { 'User-Agent': 'FluidstackSitePlanner/1.0 (fluidstack.io)' } },
      );
      geoData = await gr.json();
    } catch (e) {
      console.warn('Nominatim failed', e);
    }

    const addr = geoData?.address || {};
    const city = addr.city || addr.town || addr.village || addr.hamlet || '';
    const county = addr.county || '';
    const state = addr.state || '';
    const stateCode = addr.state_code || addr['ISO3166-2-lvl4']?.split('-')[1] || '';
    const country = addr.country_code?.toUpperCase() || 'US';
    const postcode = addr.postcode || '';

    // ── STEP 2: FCC Census API → county FIPS ───────────────────────────
    let fips = '',
      countyFIPS = '',
      stateFIPS = '';
    try {
      const fr = await fetch(
        `https://geo.fcc.gov/api/census/block/find?latitude=${lat}&longitude=${lon}&format=json`,
      );
      const fd = await fr.json();
      fips = fd?.Block?.FIPS || '';
      countyFIPS = fd?.County?.FIPS || '';
      stateFIPS = fd?.State?.FIPS || '';
      if (!county && fd?.County?.name) addr.county = fd.County.name;
    } catch (e) {
      console.warn('FCC API failed', e);
    }

    const jurisdiction = city || county || state || 'Unknown jurisdiction';
    const jurisdictionFull =
      `${city ? city + ', ' : ''}${county ? county + ', ' : ''}${state} ${postcode}`.trim();

    _setStatus(`🔍 Researching zoning for ${jurisdictionFull}…`);

    // ── STEP 3: Claude API with web_search ─────────────────────────────
    // Build a comprehensive prompt for DC-specific zoning research
    const prompt = `You are a land use research specialist. Research the zoning regulations for the following location and return structured JSON.

LOCATION: ${jurisdictionFull}
COORDINATES: ${lat.toFixed(5)}, ${lon.toFixed(5)}
COUNTY FIPS: ${countyFIPS || 'unknown'}
STATE: ${state} (${stateCode})

INSTRUCTIONS:
1. Use web_search to find the official zoning map or GIS portal for this jurisdiction (try county GIS, city GIS, ArcGIS Online). Search for the specific parcel at these coordinates.
2. Identify the current zoning classification at these coordinates.
3. Use web_search to find the municipal/county zoning code (Municode, American Legal, etc).
4. Extract data center requirements specifically. Note: data centers may be classified as "data centers", "computer processing facilities", "technology park", "utility", "heavy industrial", or similar.
5. Extract setback requirements for the applicable zone.
6. Extract noise ordinance limits (search for "[city/county] noise ordinance" or "[city/county] municipal code noise").

CRITICAL: Return ONLY valid JSON in this exact schema (no markdown, no explanation, no backticks):
{
  "jurisdiction": {
    "city": "",
    "county": "",
    "state": "",
    "stateCode": "",
    "country": "US"
  },
  "parcel": {
    "address": "",
    "zoning_source_url": ""
  },
  "zoning": {
    "code": "",
    "description": "",
    "category": "",
    "overlay": "",
    "source_url": "",
    "confidence": "high|medium|low"
  },
  "dc_use": {
    "status": "permitted_by_right|conditional_use|special_use_permit|not_permitted|unknown",
    "dc_classification": "",
    "notes": "",
    "sup_notes": ""
  },
  "setbacks": {
    "front_ft": null,
    "side_ft": null,
    "rear_ft": null,
    "from_residential_ft": null,
    "generator_from_property_ft": null,
    "cooling_tower_from_property_ft": null,
    "max_height_ft": null,
    "min_lot_area_acres": null,
    "landscape_buffer_ft": null,
    "source_url": "",
    "notes": ""
  },
  "noise": {
    "daytime_dBA": null,
    "nighttime_dBA": null,
    "daytime_hours": "",
    "nighttime_hours": "",
    "construction_hours_weekday": "",
    "construction_hours_saturday": "",
    "construction_hours_sunday": "",
    "generator_testing_max_hrs_month": null,
    "measurement_location": "",
    "source_url": "",
    "notes": ""
  },
  "development_notes": [],
  "confidence_overall": "high|medium|low",
  "research_warnings": [],
  "disclaimer": "Conceptual research only — verify with local land use attorney before site acquisition."
}

Use null for unknown numeric values. Use empty string for unknown text values. Fill in as much as you can find.`;

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'interleaved-thinking-2025-05-14',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4000,
        tools: [{ type: 'web_search_20250305', name: 'web_search' }],
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const data = await resp.json();

    if (data.error) {
      throw new Error(data.error.message || JSON.stringify(data.error));
    }

    // Extract JSON from the response (last text block)
    const textBlocks = data.content.filter((b) => b.type === 'text');
    const raw = textBlocks.map((b) => b.text).join('');
    let profile = null;
    try {
      // Strip any accidental markdown fences
      const clean = raw.replace(/```json|```/g, '').trim();
      profile = JSON.parse(clean);
    } catch (e) {
      // Try to extract JSON from within the text
      const m = raw.match(/\{[\s\S]*\}/);
      if (m)
        try {
          profile = JSON.parse(m[0]);
        } catch (e2) {}
    }

    if (!profile) {
      throw new Error('Could not parse zoning research response');
    }

    // Augment with coordinates and raw geo data
    profile._lat = lat;
    profile._lon = lon;
    profile._fips = countyFIPS;
    profile._nominatim = geoData;
    profile._fetchedAt = new Date().toISOString();

    S.zoningProfile = profile;
    _populateSetbackInputs();
    S.siteHazards = S.siteHazards || {};
    S.siteHazards.lat = lat;
    S.siteHazards.lon = lon;

    renderZoningPanel(profile);
    _setStatus('');
  } catch (e) {
    _setStatus(`⚠ Zoning research failed: ${e.message}`);
    console.error('fetchZoningProfile error', e);
  } finally {
    btn && (btn.disabled = false);
    S._zoningLoading = false;
  }
}

function renderZoningPanel(p) {
  if (!p) return;
  const el = document.getElementById('hz-zoning-result');
  if (!el) return;

  const DC_STATUS_COLORS = {
    permitted_by_right: '#059669',
    conditional_use: '#D97706',
    special_use_permit: '#7C3AED',
    not_permitted: '#DC2626',
    unknown: '#64748B',
  };
  const DC_STATUS_LABELS = {
    permitted_by_right: 'Permitted By Right ✓',
    conditional_use: 'Conditional Use (CUP)',
    special_use_permit: 'Special Use Permit (SUP)',
    not_permitted: 'Not Permitted ✗',
    unknown: 'Status Unknown',
  };
  const CONF_COLORS = { high: '#059669', medium: '#D97706', low: '#DC2626' };

  const zoneConf = p.zoning?.confidence || 'low';
  const dcStatus = p.dc_use?.status || 'unknown';
  const dcColor = DC_STATUS_COLORS[dcStatus] || '#64748B';
  const dcLabel = DC_STATUS_LABELS[dcStatus] || dcStatus;
  const confOverall = p.confidence_overall || 'low';

  // Setback helper
  const sbRow = (label, val, unit = 'ft') =>
    val != null
      ? `<tr><td style="padding:2px 0;color:#475569">${label}</td><td style="text-align:right;font-weight:600;color:#1E293B">${val} ${unit}</td></tr>`
      : '';
  const noiseRow = (label, val, unit = '') =>
    val != null
      ? `<tr><td style="padding:2px 0;color:#475569">${label}</td><td style="text-align:right;font-weight:600;color:#1E293B">${val}${unit}</td></tr>`
      : '';

  // Build source link helper
  const srcLink = (url, label) =>
    url
      ? `<a href="${url}" target="_blank" rel="noopener" style="font-size:8px;color:#7C3AED;text-decoration:underline">${label || 'source'}</a>`
      : '';

  el.innerHTML = `
    <div style="background:#F5F3FF;border:1px solid #DDD6FE;border-radius:5px;padding:9px 10px;font-family:inherit;font-size:9px">

      <!-- Header: Zone code + confidence + DC status -->
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:7px;flex-wrap:wrap">
        <span style="background:#4C1D95;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:3px;letter-spacing:.04em">${esc(p.zoning?.code || '—')}</span>
        <span style="font-size:9.5px;color:#3730A3;font-weight:600">${esc(p.zoning?.description || '')}</span>
        <span style="margin-left:auto;background:${dcColor}22;color:${dcColor};font-size:8.5px;font-weight:700;padding:2px 7px;border-radius:3px;border:1px solid ${dcColor}44">${dcLabel}</span>
      </div>

      <!-- Jurisdiction -->
      <div style="font-size:8.5px;color:#6D28D9;margin-bottom:6px">
        📍 ${esc(p.jurisdiction?.city ? p.jurisdiction.city + ', ' : '')}${esc(p.jurisdiction?.county ? p.jurisdiction.county + ', ' : '')}${esc(p.jurisdiction?.state || '')}
        ${srcLink(p.parcel?.zoning_source_url, 'zoning map')}
      </div>

      ${
        p.dc_use?.dc_classification
          ? `<div style="background:#EDE9FE;border-radius:3px;padding:4px 8px;font-size:8.5px;color:#4C1D95;margin-bottom:6px">
        <b>DC classification:</b> ${esc(p.dc_use.dc_classification)}
      </div>`
          : ''
      }

      ${p.dc_use?.notes ? `<div style="font-size:8.5px;color:#475569;margin-bottom:6px">${esc(p.dc_use.notes)}</div>` : ''}

      <!-- Two-column: Setbacks | Noise -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">

        <!-- Setbacks -->
        <div>
          <div style="font-size:7.5px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:3px">Setbacks ${srcLink(p.setbacks?.source_url, 'code §')}</div>
          <table style="width:100%;border-collapse:collapse;font-size:8.5px">
            ${sbRow('Front', p.setbacks?.front_ft)}
            ${sbRow('Side', p.setbacks?.side_ft)}
            ${sbRow('Rear', p.setbacks?.rear_ft)}
            ${sbRow('From residential', p.setbacks?.from_residential_ft)}
            ${sbRow('Generator equip.', p.setbacks?.generator_from_property_ft)}
            ${sbRow('Cooling tower', p.setbacks?.cooling_tower_from_property_ft)}
            ${sbRow('Max height', p.setbacks?.max_height_ft)}
            ${sbRow('Landscape buffer', p.setbacks?.landscape_buffer_ft)}
            ${p.setbacks?.min_lot_area_acres ? `<tr><td style="padding:2px 0;color:#475569">Min lot area</td><td style="text-align:right;font-weight:600;color:#1E293B">${p.setbacks.min_lot_area_acres} ac</td></tr>` : ''}
            ${!p.setbacks?.front_ft && !p.setbacks?.side_ft ? `<tr><td colspan="2" style="color:#92400E;font-size:8px">Setbacks not found — verify in municipal code</td></tr>` : ''}
          </table>
          ${p.setbacks?.notes ? `<div style="font-size:7.5px;color:#64748B;margin-top:3px;font-style:italic">${esc(p.setbacks.notes)}</div>` : ''}
        </div>

        <!-- Noise Ordinance -->
        <div>
          <div style="font-size:7.5px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:3px">Noise Ordinance ${srcLink(p.noise?.source_url, 'code §')}</div>
          <table style="width:100%;border-collapse:collapse;font-size:8.5px">
            ${noiseRow('Daytime limit', p.noise?.daytime_dBA, ' dBA')}
            ${noiseRow('Nighttime limit', p.noise?.nighttime_dBA, ' dBA')}
            ${p.noise?.daytime_hours ? `<tr><td style="padding:2px 0;color:#475569">Daytime hours</td><td style="text-align:right;font-weight:600;color:#1E293B;font-size:8px">${esc(p.noise.daytime_hours)}</td></tr>` : ''}
            ${p.noise?.construction_hours_weekday ? `<tr><td style="padding:2px 0;color:#475569">Const. M–F</td><td style="text-align:right;font-weight:600;color:#1E293B;font-size:8px">${esc(p.noise.construction_hours_weekday)}</td></tr>` : ''}
            ${p.noise?.construction_hours_saturday ? `<tr><td style="padding:2px 0;color:#475569">Const. Sat</td><td style="text-align:right;font-weight:600;color:#1E293B;font-size:8px">${esc(p.noise.construction_hours_saturday)}</td></tr>` : ''}
            ${p.noise?.construction_hours_sunday ? `<tr><td style="padding:2px 0;color:#475569">Const. Sun</td><td style="text-align:right;font-weight:600;color:#1E293B;font-size:8px">${esc(p.noise.construction_hours_sunday)}</td></tr>` : ''}
            ${noiseRow('Gen. testing max', p.noise?.generator_testing_max_hrs_month, ' hrs/mo')}
            ${!p.noise?.daytime_dBA && !p.noise?.construction_hours_weekday ? `<tr><td colspan="2" style="color:#92400E;font-size:8px">Noise ordinance not found — verify in municipal code</td></tr>` : ''}
          </table>
          ${p.noise?.notes ? `<div style="font-size:7.5px;color:#64748B;margin-top:3px;font-style:italic">${esc(p.noise.notes)}</div>` : ''}
        </div>
      </div>

      ${
        p.development_notes?.length
          ? `
        <div style="font-size:7.5px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:3px">Development Notes</div>
        <ul style="margin:0 0 6px;padding-left:14px;font-size:8px;color:#475569;line-height:1.7">
          ${p.development_notes.map((n) => `<li>${esc(n)}</li>`).join('')}
        </ul>`
          : ''
      }

      ${
        p.research_warnings?.length
          ? `
        <div style="background:#FEF9C3;border:1px solid #FDE68A;border-radius:3px;padding:4px 8px;font-size:8px;color:#92400E;margin-bottom:6px">
          ⚠ ${p.research_warnings.join(' · ')}
        </div>`
          : ''
      }

      <!-- Footer: confidence + disclaimer + apply button -->
      <div style="display:flex;align-items:center;gap:6px;border-top:1px solid #DDD6FE;padding-top:6px;margin-top:2px;flex-wrap:wrap">
        <span style="font-size:7.5px;color:${CONF_COLORS[confOverall] || '#64748B'};font-weight:700">
          Confidence: ${confOverall.toUpperCase()}
        </span>
        <span style="font-size:7.5px;color:#94A3B8;flex:1">
          ${esc(p.disclaimer || 'Verify with local counsel before acquisition')}
        </span>
        ${
          p.setbacks?.front_ft || p.setbacks?.side_ft
            ? `
        <button onclick="applyZoningSetbacks()" class="btn"
          style="font-size:8px;padding:2px 8px;background:#EDE9FE;border-color:#A78BFA;color:#4C1D95">
          Apply setbacks to model
        </button>`
            : ''
        }
      </div>
    </div>`;
}

function applyZoningSetbacks() {
  const p = S.zoningProfile;
  if (!p?.setbacks) return;
  const sb = p.setbacks;
  // Map to BLDG_DEF setbacks if known
  // These override the current BLDG_DEF values
  let applied = [];
  if (sb.front_ft != null || sb.rear_ft != null) {
    // long setback = max of front/rear
    const ls = Math.max(sb.front_ft || 0, sb.rear_ft || 0, sb.from_residential_ft || 0);
    if (ls > 0 && ls !== bldgGet('Model T', 'longSbk')) {
      BLDG_DEF.mt.longSbk = ls;
      applied.push('MT long setback → ' + ls + "'");
    }
  }
  if (sb.side_ft != null) {
    const ss = sb.side_ft;
    if (ss > 0 && ss !== bldgGet('Model T', 'shortSbk')) {
      BLDG_DEF.mt.shortSbk = ss;
      applied.push('MT short setback → ' + ss + "'");
    }
  }
  if (applied.length) {
    alert(
      'Applied to Model T:\n' +
        applied.join('\n') +
        '\n\nRe-run Auto-Place to see updated site dimensions.',
    );
    updateResults();
  } else {
    alert('No setback values were different from current defaults. No changes made.');
  }
}

async function masterPlace() {
  const status = document.getElementById('master-place-status');
  const btn = document.getElementById('btn-master-place');
  status.innerHTML = '';

  // ── Prerequisite checks ───────────────────────────────────────
  const errors = [],
    warnings = [];
  const poly = getPropLinePoly();
  if (!poly || poly.length < 3)
    errors.push('⚡ Property line required — draw it in the Site Setup toolbar (Boundary button).');
  if (!S.phases || !S.phases.length)
    errors.push('⚡ No phases configured — add at least one phase first.');
  if (!S.scale) errors.push('⚡ Scale not calibrated — calibrate the image first.');
  if (!(S.entrances || []).length)
    warnings.push(
      '⚠ No entrances marked — placement will use best-guess orientation. Mark entrances in the Site panel for accurate layout.',
    );
  if (!S.envelope || S.envelope.length < 3)
    warnings.push('⚠ No developable area defined — auto-generating from property line now.');

  if (errors.length) {
    status.innerHTML = errors.map((e) => `<div style="color:var(--red)">${e}</div>`).join('');
    return;
  }
  if (warnings.length) {
    status.innerHTML = warnings.map((w) => `<div style="color:var(--ylw)">${w}</div>`).join('');
  }

  btn.disabled = true;
  btn.textContent = 'Placing…';
  await new Promise((r) => setTimeout(r, 30)); // let UI update

  pushUndo();

  // ── Auto-gen dev area if missing ──────────────────────────────
  if (!S.envelope || S.envelope.length < 3) autoGenDevArea();
  if (!S.envelope || S.envelope.length < 3) {
    status.innerHTML +=
      '<div style="color:var(--red)">⚡ Could not generate developable area — check property line.</div>';
    btn.disabled = false;
    btn.textContent = '▶▶ MASTER PLACE';
    return;
  }

  // ── Determine site geometry ───────────────────────────────────
  // Bounding box of developable area
  const envPts = S.envelope || [];
  if (envPts.length < 3) {
    status.innerHTML =
      '<div style="color:var(--red)">⚡ No developable area — generate Site Area first.</div>';
    btn.disabled = false;
    btn.textContent = '▶▶ MASTER PLACE';
    return;
  }
  const envMinX = Math.min(...envPts.map((p) => p.x)),
    envMaxX = Math.max(...envPts.map((p) => p.x));
  const envMinY = Math.min(...envPts.map((p) => p.y)),
    envMaxY = Math.max(...envPts.map((p) => p.y));
  const envW = envMaxX - envMinX,
    envH = envMaxY - envMinY;
  const envCX = (envMinX + envMaxX) / 2,
    envCY = (envMinY + envMaxY) / 2;

  // Determine "utility side" from main entrance, or default to left edge
  const mainEnt = (S.entrances || []).find((e) => e.type === 'main');
  const secEnt = (S.entrances || []).find((e) => e.type === 'secondary');

  // Entry inbound vector (pointing into site) — used to orient placement
  let inX = 1,
    inY = 0; // default: enter from left, push right
  if (mainEnt) {
    inX = mainEnt.inDirX;
    inY = mainEnt.inDirY;
  }

  // The "front" of the site is near the entrance; DCs go toward the back.
  // We'll place elements along an axis from entrance toward site center.
  const setbackPx = S.placeSetbackFt * S.scale;
  const gapPx = 20 * S.scale; // 20 ft gap between buildings

  // ── Clear existing placements ─────────────────────────────────
  S.placements = [];
  S.substations = [];
  S.ponds = [];
  S.laydowns = [];
  S.mvRoutes = [];

  // ── Place substations near utility/entrance side ──────────────
  let subPlaced = 0;
  S.phases.forEach((ph) => {
    // One substation per phase, near entrance
    const existingSubs = S.substations.filter((s) => s.phaseId === ph.id);
    if (existingSubs.length) return;
    const _topo = document.getElementById('sub-topology')?.value || 'AIS';
    const _volt = document.getElementById('sub-voltage')?.value || '230';
    const _fpM = getSubFP(_volt, _topo, 1);
    const subW = _fpM.w * S.scale,
      subH = _fpM.h * S.scale;
    // Prefer the entry edge side
    let sx, sy;
    if (mainEnt) {
      // Place near the entrance point, inset by setback + a gap
      const distIn = setbackPx + subH / 2 + gapPx;
      sx = mainEnt.x + mainEnt.inDirX * distIn - subW / 2;
      sy = mainEnt.y + mainEnt.inDirY * distIn - subH / 2;
    } else {
      // Default: top-left of dev area with setback
      sx = envMinX + setbackPx;
      sy = envMinY + setbackPx;
    }
    // Clamp into envelope
    sx = Math.max(envMinX + gapPx, Math.min(envMaxX - subW - gapPx, sx));
    sy = Math.max(envMinY + gapPx, Math.min(envMaxY - subH - gapPx, sy));
    if (rectFullyInsidePoly && !rectFullyInsidePoly(sx, sy, subW, subH, S.envelope)) {
      // Fallback: use envelope centroid vicinity
      sx = envCX - subW / 2;
      sy = envMinY + setbackPx;
    }
    S.substations.push({
      id: `sub_${++window._LID || 1}`,
      phaseId: ph.id,
      label: `SUB-${S.substations.length + 1}`,
      x: sx,
      y: sy,
      pw: subW,
      ph: subH,
      voltage: ph.voltage || 115,
      topology: ph.topology || 'AIS',
      wFt: ph.oSubW || 60,
      hFt: ph.oSubH || 60,
      buildingCount: 0,
      servesDCLabels: [],
      locked: false,
    });
    subPlaced++;
  });

  // ── Place DCs using existing autoPlace logic per phase ────────
  // Temporarily reuse autoPlace but we already have dev area set
  // Call the existing autoPlace function which respects S.envelope + constraints
  autoPlace();

  // ── Place stormwater ponds at corners away from entrance ──────
  if (S.phases.length) {
    const totalMW = S.phases.reduce((s, p) => s + p.grossMW, 0);
    const pondAc = Math.max(2, Math.round(totalMW * 0.04)); // ~4% of gross area rule-of-thumb
    // Pick corner farthest from main entrance
    const corners = [
      { x: envMinX + setbackPx * 2, y: envMinY + setbackPx * 2 },
      { x: envMaxX - setbackPx * 2, y: envMinY + setbackPx * 2 },
      { x: envMinX + setbackPx * 2, y: envMaxY - setbackPx * 2 },
      { x: envMaxX - setbackPx * 2, y: envMaxY - setbackPx * 2 },
    ];
    let bestCorner = corners[0],
      bestDist = -1;
    const ref = mainEnt || { x: envCX, y: envMinY };
    corners.forEach((cor) => {
      const d = Math.hypot(cor.x - ref.x, cor.y - ref.y);
      if (d > bestDist) {
        bestDist = d;
        bestCorner = cor;
      }
    });
    const pondPx = Math.sqrt(pondAc * 43560) * S.scale;
    S.ponds.push({
      id: `pond_${++window._LID || 1}`,
      label: 'Stormwater Pond 1',
      x: bestCorner.x,
      y: bestCorner.y,
      pw: pondPx * 1.3,
      ph: pondPx * 0.7,
      acFt: pondAc,
    });
  }

  // ── Place laydown near secondary entrance or opposite end ──────
  const ldRef = secEnt || {
    x: mainEnt ? mainEnt.x + mainEnt.inDirX * envW * 0.1 : envMinX,
    y: mainEnt ? mainEnt.y + mainEnt.inDirY * envW * 0.1 : envMaxY,
  };
  const ldAc = Math.max(2, Math.round(S.phases.reduce((s, p) => s + p.grossMW, 0) * 0.1));
  const ldPx = Math.sqrt(ldAc * 43560) * S.scale;
  const ldX = Math.max(
    envMinX + setbackPx,
    Math.min(envMaxX - ldPx - setbackPx, ldRef.x - ldPx / 2),
  );
  const ldY = Math.max(
    envMinY + setbackPx,
    Math.min(envMaxY - ldPx - setbackPx, ldRef.y - ldPx / 2),
  );
  S.laydowns.push({
    id: `ld_${++window._LID || 1}`,
    label: 'Laydown',
    vertices: [
      { x: ldX, y: ldY },
      { x: ldX + ldPx, y: ldY },
      { x: ldX + ldPx, y: ldY + ldPx / 1.5 },
      { x: ldX, y: ldY + ldPx / 1.5 },
    ],
    acFt: ldAc,
    _userSet: false,
  });

  // ── Compute MV routes ─────────────────────────────────────────
  if (S.placements.length && S.substations.length) computeMVRoutes();

  // ── Finalize ──────────────────────────────────────────────────
  const nDC = S.placements.length,
    nSub = S.substations.length;
  status.innerHTML = `<div style="color:var(--grn)">✓ Placed ${nDC} DC${nDC !== 1 ? 's' : ''}, ${nSub} substation${nSub !== 1 ? 's' : ''}, ${S.ponds.length} pond, ${S.laydowns.length} laydown.${S.mvRoutes.length ? ' MV routes computed.' : ''}</div>`;

  updateResults();
  draw();
  btn.disabled = false;
  btn.textContent = '▶▶ MASTER PLACE';
}

function _commitDevArea() {
  const inp = document.getElementById('devarea-setback-input');
  const val = parseFloat(inp?.value) || 0;
  S._devAreaSetbackFt = val;
  // Also sync S.placeSetbackFt so placement validation uses the same value
  if (val > 0) S.placeSetbackFt = val;
  autoGenDevArea();
  closeDevAreaPopover();
}
function _syncOffsetBtns() {
  const dir = S._offsetDir || 'in';
  const bi = document.getElementById('btn-offset-in');
  const bo = document.getElementById('btn-offset-out');
  if (bi) {
    bi.className = 'btn ' + (dir === 'in' ? 'primary' : '');
    bi.style.fontWeight = dir === 'in' ? '700' : '400';
  }
  if (bo) {
    bo.className = 'btn ' + (dir === 'out' ? 'primary' : '');
    bo.style.fontWeight = dir === 'out' ? '700' : '400';
  }
}
function autoGenDevArea() {
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  const pbLayers = S.layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
  );
  if (!pbLayers.length) {
    alert('Draw a Property Line constraint layer first (pick from the constraint dropdown).');
    return;
  }

  // Use the largest property line polygon
  let bestPoly = null,
    bestArea = 0;
  for (const ly of pbLayers) {
    for (const poly of ly.polys) {
      const a = Math.abs(
        poly.reduce((s, p, i, arr) => {
          const n = arr[(i + 1) % arr.length];
          return s + p.x * n.y - n.x * p.y;
        }, 0) / 2,
      );
      if (a > bestArea) {
        bestArea = a;
        bestPoly = poly;
      }
    }
  }
  if (!bestPoly || bestPoly.length < 3) {
    alert('Property Line polygon must have at least 3 vertices.');
    return;
  }

  // Use configured regulatory setbacks (min of front/side/rear) rather than old manual input
  const _autoSbFt = Math.min(
    S._sbFront || parseFloat(document.getElementById('sb-front')?.value) || 0,
    S._sbSide || parseFloat(document.getElementById('sb-side')?.value) || 0,
    S._sbRear || parseFloat(document.getElementById('sb-rear')?.value) || 0,
  );
  const setbackFt = _autoSbFt > 0 ? _autoSbFt : (S._devAreaSetbackFt ?? 0);
  const setbackPx = setbackFt * S.scale;
  const outward = false; // always inward for regulatory setbacks

  // 0 setback → envelope matches property line exactly
  let offset;
  if (setbackPx === 0) {
    offset = [...bestPoly];
  } else {
    offset = offsetPolyInward(bestPoly, outward ? -setbackPx : setbackPx);
    if (!offset || offset.length < 3) {
      alert('Offset failed — setback distance may be too large for this polygon.');
      return;
    }
  }

  pushUndo();
  S.envelope = [...offset];
  // Collect constraint polygons inside the envelope (for visual holes + placement exclusion)
  S.envelopeConstraintExclusions = [];
  if (S.layers?.length) {
    const SKIP_TYPES = new Set(['project_boundary', 'contour', 'dimension']);
    for (const ly of S.layers) {
      if (!ly.visible || SKIP_TYPES.has(ly.type)) continue;
      for (const poly of ly.polys) {
        if (poly.length < 3) continue;
        // Include if polygon overlaps with envelope
        const centroid = {
          x: poly.reduce((s, p) => s + p.x, 0) / poly.length,
          y: poly.reduce((s, p) => s + p.y, 0) / poly.length,
        };
        if (ptInPoly(centroid, offset) || poly.some((pt) => ptInPoly(pt, offset))) {
          S.envelopeConstraintExclusions.push({ poly, type: ly.type, name: ly.name });
        }
      }
    }
  }
  S.envWIP = [];
  if (S.mode === 'envelope') setMode('select');

  const grossAc =
    Math.abs(
      offset.reduce((s, p, i, arr) => {
        const n = arr[(i + 1) % arr.length];
        return s + p.x * n.y - n.x * p.y;
      }, 0) / 2,
    ) /
    (S.scale * S.scale * 43560);
  const propAc = bestArea / (S.scale * S.scale * 43560);
  const dir = outward ? 'outward' : 'inward';
  const nHoles = S.envelopeConstraintExclusions.length;

  // Trigger downstream re-checks — constraint polygons may now be excluded from dev area
  setTimeout(_recheckAllConflicts, 10);

  updateEnvUI();
  const el = document.getElementById('dev-area-preview');
  if (el) {
    el.innerHTML =
      (setbackFt === 0
        ? `<b>${grossAc.toFixed(1)} ac</b> — aligned with property line`
        : `<b>${grossAc.toFixed(1)} ac</b> — ${setbackFt} ft ${dir} from ${propAc.toFixed(1)} ac parcel`) +
      (nHoles
        ? `<br><span style="font-size:8.5px;color:var(--txt2)">${nHoles} constraint zone${nHoles !== 1 ? 's' : ''} excluded (shown as holes)</span>`
        : '');
  }

  draw();
  updateDevAreaStatus();
  _flashBanner(
    `✓ Dev Area: ${grossAc.toFixed(1)} ac (${setbackFt > 0 ? setbackFt + ' ft ' + dir : 'aligned with P.L.'})`,
    'env',
  );
}

// Pixel-count net developable acreage: fill envelope, mask out constraints
// Compute buildable acreage: property boundary area minus all constraint layer areas
// Uses pixel-counting compositing on an offscreen canvas for arbitrary polygon shapes.

// ════════════════════════════════════════════════════════════════════
// Auto-compute S.envelope from property boundary + configured setbacks
// Called whenever property line or setbacks change.
// Replaces the manual "Buildable Area" draw tool.
// ════════════════════════════════════════════════════════════════════
function _autoComputeEnvelope() {
  const pbLayers = S.layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys?.length,
  );
  if (!pbLayers.length || !S.scale) {
    S.envelope = null;
    return;
  }
  // Collect all boundary polygons
  const polys = pbLayers.flatMap((l) => l.polys).filter((p) => p.length >= 3);
  if (!polys.length) {
    S.envelope = null;
    return;
  }
  // Setback offset in pixels: use minimum of front/side/rear
  const sbFt = Math.min(
    S._sbFront || parseFloat(document.getElementById('sb-front')?.value) || 0,
    S._sbSide || parseFloat(document.getElementById('sb-side')?.value) || 0,
    S._sbRear || parseFloat(document.getElementById('sb-rear')?.value) || 0,
  );
  const sbPx = Math.max(0, sbFt * S.scale);
  // Build offset polygon for each boundary
  let best = null,
    bestArea = 0;
  for (const poly of polys) {
    const off = sbPx > 0 ? _offsetPolygon(poly, sbPx) || poly : poly;
    if (!off || off.length < 3) continue;
    const area = Math.abs(
      off.reduce((s, p, i, a) => {
        const n = a[(i + 1) % a.length];
        return s + p.x * n.y - n.x * p.y;
      }, 0) / 2,
    );
    if (area > bestArea) {
      bestArea = area;
      best = off;
    }
  }
  S.envelope = best || null;
  // Rebuild constraint exclusions inside envelope
  S.envelopeConstraintExclusions = [];
  if (S.envelope && S.layers?.length) {
    const SKIP = new Set(['project_boundary', 'setback', 'easement', 'contour', 'dimension']);
    for (const ly of S.layers) {
      if (!ly.visible || SKIP.has(ly.type)) continue;
      for (const poly of ly.polys || []) {
        const centroid = {
          x: poly.reduce((s, p) => s + p.x, 0) / poly.length,
          y: poly.reduce((s, p) => s + p.y, 0) / poly.length,
        };
        if (ptInPoly(centroid, S.envelope))
          S.envelopeConstraintExclusions.push({ poly, type: ly.type, name: ly.name });
      }
    }
  }
  updateEnvUI();
}

// Cut/fill analysis area = property line area minus constraint areas
// (uses raw property boundary, not setback envelope)
function _calcCutFillAcreage() {
  if (!S.scale) return null;
  const pbLayers = S.layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys?.length,
  );
  if (!pbLayers.length) return null;
  const envPolys = pbLayers.flatMap((l) => l.polys).filter((p) => p.length >= 3);
  if (!envPolys.length) return null;
  const excludeTypes = new Set([
    'project_boundary',
    'setback',
    'easement',
    'contour',
    'dimension',
    'mep_easement',
  ]);
  const constPolys = S.layers
    .filter((l) => l.visible && !excludeTypes.has(l.type))
    .flatMap((l) => l.polys || []);
  let totalAc = 0;
  for (const envPoly of envPolys) {
    if (envPoly.length < 3) continue;
    if (!constPolys.length) {
      const g =
        Math.abs(
          envPoly.reduce((s, p, i, ar) => {
            const n = ar[(i + 1) % ar.length];
            return s + (p.x * n.y - n.x * p.y);
          }, 0) / 2,
        ) /
        (S.scale * S.scale * 43560);
      totalAc += g;
      continue;
    }
    const SCALE = 0.1;
    const eb = bBox(envPoly);
    const cw = Math.ceil(eb.w * SCALE) + 2,
      ch = Math.ceil(eb.h * SCALE) + 2;
    if (cw < 2 || ch < 2) continue;
    const tmp = document.createElement('canvas');
    tmp.width = cw;
    tmp.height = ch;
    const tc = tmp.getContext('2d');
    tc.fillStyle = '#fff';
    tc.beginPath();
    envPoly.forEach((p, i) =>
      i
        ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
        : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
    );
    tc.closePath();
    tc.fill();
    for (const cp of constPolys) {
      if (!cp.length) continue;
      tc.fillStyle = '#000';
      tc.beginPath();
      cp.forEach((p, i) =>
        i
          ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
          : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
      );
      tc.closePath();
      tc.fill();
    }
    const px = tc.getImageData(0, 0, cw, ch).data;
    let white = 0;
    for (let j = 0; j < px.length; j += 4) if (px[j] > 128) white++;
    const netFrac = white / (cw * ch);
    const grossAc =
      Math.abs(
        envPoly.reduce((s, p, i, arr) => {
          const n = arr[(i + 1) % arr.length];
          return s + (p.x * n.y - n.x * p.y);
        }, 0) / 2,
      ) /
      (S.scale * S.scale * 43560);
    totalAc += grossAc * netFrac;
  }
  return totalAc >= 0 ? totalAc : null;
}

function _calcBuildableAcreage() {
  // Buildable area = area within setbacks (S.envelope) minus constraints.
  // If no envelope yet, fall back to raw property boundary.
  if (!S.scale) return null;
  // Use the auto-computed setback envelope if available
  let envPolys;
  if (S.envelope && S.envelope.length >= 3) {
    envPolys = [S.envelope];
  } else {
    const pbLayers = S.layers.filter(
      (l) => l.type === 'project_boundary' && l.visible && l.polys.length,
    );
    if (!pbLayers.length) return null;
    envPolys = pbLayers.flatMap((l) => l.polys);
  }
  if (!envPolys.length) return null;
  // All constraint layer polys (visible, non-boundary, non-contour, non-dimension)
  const excludeTypes = new Set(['project_boundary', 'contour', 'dimension', 'mep_easement']);
  const constPolys = S.layers
    .filter((l) => l.visible && !excludeTypes.has(l.type))
    .flatMap((l) => l.polys);
  // If no visible constraints, return gross area directly
  let totalBuildableAc = 0;
  if (!constPolys.length) {
    for (const envPoly of envPolys) {
      if (envPoly.length < 3) continue;
      const g =
        Math.abs(
          envPoly.reduce((s, p, i, ar) => {
            const n = ar[(i + 1) % ar.length];
            return s + (p.x * n.y - n.x * p.y);
          }, 0) / 2,
        ) /
        (S.scale * S.scale * 43560);
      totalBuildableAc += g;
    }
    return totalBuildableAc > 0 ? totalBuildableAc : null;
  }
  for (const envPoly of envPolys) {
    if (envPoly.length < 3) continue;
    const SCALE = 0.1;
    const eb = bBox(envPoly);
    const cw = Math.ceil(eb.w * SCALE) + 2,
      ch = Math.ceil(eb.h * SCALE) + 2;
    if (cw < 2 || ch < 2) continue;
    const tmp = document.createElement('canvas');
    tmp.width = cw;
    tmp.height = ch;
    const tc = tmp.getContext('2d');
    // Fill property boundary
    tc.fillStyle = '#fff';
    tc.beginPath();
    envPoly.forEach((p, i) =>
      i
        ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
        : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
    );
    tc.closePath();
    tc.fill();
    // Subtract constraint polygons
    tc.globalCompositeOperation = 'destination-out';
    tc.fillStyle = '#000';
    for (const cp of constPolys) {
      const overlap = cp.some(
        (p) => p.x >= eb.x && p.x <= eb.x + eb.w && p.y >= eb.y && p.y <= eb.y + eb.h,
      );
      if (!overlap) continue;
      tc.beginPath();
      cp.forEach((p, i) =>
        i
          ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
          : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
      );
      tc.closePath();
      tc.fill();
    }
    const data = tc.getImageData(0, 0, cw, ch).data;
    let filled = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 128) filled++;
    const netFrac = cw * ch > 0 ? filled / (cw * ch) : 1;
    const grossAc =
      Math.abs(
        envPoly.reduce((s, p, i, arr) => {
          const n = arr[(i + 1) % arr.length];
          return s + (p.x * n.y - n.x * p.y);
        }, 0) / 2,
      ) /
      (S.scale * S.scale * 43560);
    totalBuildableAc += grossAc * netFrac;
  }
  // Return null only if no property boundary polys were processed
  return totalBuildableAc >= 0 ? totalBuildableAc : null;
}

function _calcNetDevAcreage(envPoly, constraintPolys) {
  if (!S.scale) return 0;
  const SCALE = 0.1; // sample at 10% resolution
  const eb = bBox(envPoly);
  const cw = Math.ceil(eb.w * SCALE),
    ch = Math.ceil(eb.h * SCALE);
  if (cw < 2 || ch < 2) return 0;
  const tmp = document.createElement('canvas');
  tmp.width = cw;
  tmp.height = ch;
  const tc = tmp.getContext('2d');

  // Fill envelope
  tc.fillStyle = '#fff';
  tc.beginPath;
  envPoly.forEach((p, i) =>
    i
      ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
      : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
  );
  tc.closePath;
  tc.fill;

  // Cut out constraint polygons
  tc.globalCompositeOperation = 'destination-out';
  tc.fillStyle = '#000';
  for (const { poly } of constraintPolys) {
    tc.beginPath;
    poly.forEach((p, i) =>
      i
        ? tc.lineTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE)
        : tc.moveTo((p.x - eb.x) * SCALE, (p.y - eb.y) * SCALE),
    );
    tc.closePath;
    tc.fill;
  }

  // Count filled pixels
  const data = tc.getImageData(0, 0, cw, ch).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) filled++;
  const totalPx = cw * ch;
  const netFraction = totalPx > 0 ? filled / totalPx : 1;

  // Scale back to acreage
  const grossAc =
    Math.abs(
      envPoly.reduce((s, p, i, arr) => {
        const n = arr[(i + 1) % arr.length];
        return s + p.x * n.y - n.x * p.y;
      }, 0) / 2,
    ) /
    (S.scale * S.scale * 43560);
  return grossAc * netFraction;
}

// Update dev-area-preview when env exists
function updateDevAreaPreview() {
  const el = document.getElementById('dev-area-preview');
  if (!el) return;
  const hasPB = S.layers.some(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
  );
  if (!hasPB) {
    el.textContent = 'Draw a Property Line constraint layer first.';
    return;
  }
  if (!S.scale) {
    el.textContent = 'Calibrate scale first.';
    return;
  }
  if (!S.envelope || S.envelope.length < 3) {
    el.innerHTML = 'Click <b>Auto-Generate</b> in the Dev Area toolbar button, or draw manually.';
    return;
  }
  const areaPx2 = Math.abs(
    S.envelope.reduce((s, p, i, arr) => {
      const n = arr[(i + 1) % arr.length];
      return s + p.x * n.y - n.x * p.y;
    }, 0) / 2,
  );
  const areaAc = areaPx2 / (S.scale * S.scale * 43560);
  el.textContent = `Developable Area: ${areaAc.toFixed(1)} ac`;
}

function toggleDevAreaPopover() {
  setTimeout(() => {
    const i = document.getElementById('devarea-setback-input');
    if (i && document.getElementById('devarea-popover').style.display === 'block') {
      i.select;
    }
  }, 80);
  const p = document.getElementById('devarea-popover');
  if (!p) return;
  const open = p.style.display !== 'none';
  closeCalibPopover();
  closeAIPopover;
  closePropLinePopover();
  p.style.display = open ? 'none' : 'block';
  if (!open) updateDevAreaStatus();
}
function closeDevAreaPopover() {
  const p = document.getElementById('devarea-popover');
  if (p) p.style.display = 'none';
}
function startDrawDevArea() {
  S.envWIP = [];
  setMode('envelope');
  // Clear auto-gen exclusions since user is drawing manually
  S.envelopeConstraintExclusions = [];
}
function updateDevAreaStatus() {
  const el = document.getElementById('devarea-status');
  if (!el) return;
  if (!S.envelope || S.envelope.length < 3) {
    const hasPB = S.layers.some(
      (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
    );
    el.textContent = hasPB
      ? 'No dev area yet. Auto-generate from your property line and constraints, or draw manually.'
      : 'Draw a Property Line first, then auto-generate.';
    return;
  }
  const areaPx2 = Math.abs(
    S.envelope.reduce((s, p, i, arr) => {
      const n = arr[(i + 1) % arr.length];
      return s + p.x * n.y - n.x * p.y;
    }, 0) / 2,
  );
  const grossAc = S.scale ? areaPx2 / (S.scale * S.scale * 43560) : 0;
  const nExcl = (S.envelopeConstraintExclusions || []).length;
  if (!S.scale) {
    el.textContent = `Dev area drawn (calibrate scale for acreage).`;
    return;
  }
  const netAc = nExcl ? _calcNetDevAcreage(S.envelope, S.envelopeConstraintExclusions) : grossAc;
  el.innerHTML = `<b>${netAc.toFixed(1)} ac net</b>${nExcl ? ` (${grossAc.toFixed(1)} ac gross, ${nExcl} constraint${nExcl !== 1 ? 's' : ''} excluded)` : ` gross developable`}`;
}
// Close on outside click
document.addEventListener(
  'click',
  (e) => {
    const pop = document.getElementById('devarea-popover');
    const btn = document.getElementById('btn-env');
    if (
      pop &&
      btn &&
      !pop.closest('div').contains(e.target) &&
      !btn.closest('div').contains(e.target)
    )
      pop.style.display = 'none';
  },
  { capture: true },
);

function togglePropLinePopover() {
  const p = document.getElementById('propline-popover');
  if (!p) return;
  const open = p.style.display !== 'none';
  // Close other popovers
  closeCalibPopover();
  closeAIPopover;
  p.style.display = open ? 'none' : 'block';
  if (!open) updatePropLineStatus;
}
function closePropLinePopover() {
  const p = document.getElementById('propline-popover');
  if (p) p.style.display = 'none';
}
function startPropLineDrawing() {
  // Create a new property_boundary layer and immediately enter draw mode
  const nid = `ly_${++LID}`;
  const nPB = S.layers.filter((l) => l.type === 'project_boundary').length + 1;
  S.layers.push({
    id: nid,
    type: 'project_boundary',
    name: `Property Line ${nPB}`,
    visible: true,
    locked: false,
    polys: [],
    centerlines: [],
    color: TYPES.project_boundary.color,
  });
  S.activeLayerId = nid;
  S.selLayerId = nid;
  setMode('draw()', 'polygon');
  renderLayers();
  closePropLinePopover();
  _flashBanner('PROPERTY LINE: click vertices — double-click or Enter to close', 'env');
}
function updatePropLineStatus() {
  const el = document.getElementById('propline-status');
  if (!el) return;
  const pbs = S.layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
  );
  if (!pbs.length) {
    el.textContent = 'No property line drawn yet.';
    return;
  }
  const totalPoly = pbs.reduce((s, l) => s + l.polys.length, 0);
  let areaStr = '';
  if (S.scale) {
    let totalAc = 0;
    for (const ly of pbs)
      for (const poly of ly.polys) {
        const a = Math.abs(
          poly.reduce((s, p, i, arr) => {
            const n = arr[(i + 1) % arr.length];
            return s + p.x * n.y - n.x * p.y;
          }, 0) / 2,
        );
        totalAc += a / (S.scale * S.scale * 43560);
      }
    areaStr = ` — ${totalAc.toFixed(1)} ac`;
  }
  el.textContent = `${totalPoly} polygon${totalPoly !== 1 ? 's' : ''} drawn${areaStr}.`;
}
// Close propline popover on outside click
document.addEventListener(
  'click',
  (e) => {
    const pop = document.getElementById('propline-popover');
    const btn = document.getElementById('btn-propline');
    if (pop && btn && !pop.contains(e.target) && !btn.closest('div').contains(e.target))
      pop.style.display = 'none';
  },
  { capture: true },
);

function handleEnvClick(w) {
  const pt = S.snapPt ? { ...S.snapPt } : { ...w };
  if (S.envWIP.length >= 3 && dist(pt, S.envWIP[0]) < SNAP_PX / S.zoom) {
    closeEnvPoly();
    return;
  }
  S.envWIP.push(pt);
  draw();
}
function closeEnvPoly() {
  S.envelopeConstraintExclusions = [];
  if (S.envWIP.length < 3) {
    cancelDraw();
    return;
  }
  pushUndo();
  S.envelope = [...S.envWIP];
  S.envWIP = [];
  setMode('select');
  updateEnvUI();
  draw();
}
function clearEnvelope() {
  pushUndo();
  S.envelope = null;
  S.envelopeConstraintExclusions = [];
  S.envWIP = [];
  if (S.mode === 'envelope') setMode('select');
  updateEnvUI();
  renderLayers();
  draw();
}
function updateEnvUI() {
  updateDevAreaPreview;
  const d = document.getElementById('env-dot'),
    t = document.getElementById('env-txt');
  if (S.envelope && S.envelope.length >= 3) {
    d.className = 'sdot ok';
    t.style.color = ENV_COLOR;
    let a = '';
    if (S.scale) {
      const ac = polyArea(S.envelope) / (S.scale * S.scale) / 43560;
      a = ` (${ac.toFixed(2)} ac)`;
    }
    t.textContent = `Dev Area: ${S.envelope.length} pts${a}`;
  } else {
    d.className = 'sdot dim';
    t.style.color = '';
    t.textContent = 'No envelope defined';
  }
}

// ═══ POI ═════════════════════════════════════════════════════

function togglePOI() {
  if (S.mode === 'poi') setMode('select');
  else setMode('poi');
}
function updatePOIUI() {
  const d = document.getElementById('poi-dot'),
    t = document.getElementById('poi-txt');
  if (S.poi) {
    d.className = 'sdot ora';
    t.className = 'stxt ora';
    t.textContent = S.scale
      ? `POI at ${(S.poi.x / S.scale).toFixed(0)}, ${(S.poi.y / S.scale).toFixed(0)} ft`
      : 'POI set';
  } else {
    d.className = 'sdot dim';
    t.className = 'stxt';
    t.textContent = 'No POI set (substations placed near DCs)';
  }
}

// ═══ PHASES ══════════════════════════════════════════════════

// Dialog cancel aliases
function cancelPhaseEdit() {
  cancelPhaseDialog();
}
function cancelContourElev() {
  // Discard the pending contour and close
  if (S._pendingContour) {
    const ly = S.layers.find((l) => l.id === S.activeLayerId);
    if (ly && ly.centerlines) ly.centerlines.pop();
    if (ly && ly.polys) ly.polys.pop();
    S._pendingContour = null;
  }
  closeDlg('dlg-contour');
  draw();
}
function cancelPhaseDialog() {
  // If the phase was just created (never confirmed), remove it
  const ph = S.phases.find((p) => p.id === S.editPhId);
  if (ph && ph._new) {
    S.phases = S.phases.filter((p) => p.id !== S.editPhId);
    renderPhaseList();
    updateSubPreview();
  }
  closeDlg('dlg-phase');
}
function addPhase() {
  // Create draft phase and open config dialog — only committed on confirm
  const idx = S.phases.length;
  const draft = {
    id: `ph_${++PID}`,
    label: `Phase ${idx + 1}`,
    grossMW: 200,
    xpuId: 'TPU_V7',
    template: 'Model T',
    pue: DEF_PUE,
    osub: DEF_OS,
    color: PH_COLS[idx % PH_COLS.length],
    constructionMode: 'auto',
    _new: true,
  };
  S.phases.push(draft);
  openEditPhase(draft.id);
}
function openEditPhase(id) {
  const ph = S.phases.find((p) => p.id === id);
  if (!ph) return;
  S.editPhId = id;
  // Temp override store — committed on Apply
  S._phEditOvrs = [...(ph.dcOvrs || [])];
  document.getElementById('ep-label').value = ph.label || '';
  document.getElementById('ep-color').value = ph.color || '#0EA5FF';
  document.getElementById('ep-mw').value = ph.grossMW || '';
  document.getElementById('ep-pue').value = ph.pue || 1.25;
  document.getElementById('ep-osub').value = ph.osub || 1.0;
  document.getElementById('ep-maxdh').value = ph.maxDH || '';
  document.getElementById('ep-ndcs').value = ph.dcCountOverride || '';
  document.getElementById('ep-tmpl').value = ph.template || 'Model T';
  const xSel = document.getElementById('ep-xpu');
  xSel.innerHTML = XPUS.map(
    (x) =>
      `<option value="${x.id}"${x.id === ph.xpuId ? ' selected' : ''}>${x.label}${x.conf ? '' : ' ⚡est'}</option>`,
  ).join('');
  updateTmplOpts(ph.template);
  document.getElementById('ep-del-btn').style.display = S.phases.length > 1 ? '' : 'none';
  const _epT = document.getElementById('ep-target');
  if (_epT) _epT.value = ph.targetDate || '';
  const _epCM = document.getElementById('ep-constr');
  if (_epCM) _epCM.value = ph.constructionMode || 'auto';
  updatePhasePreview();
  showDlg('dlg-phase');
}

function _epGetPh() {
  // Build a temp phase object from dialog state for preview
  const pue = parseFloat(document.getElementById('ep-pue')?.value) || 1.25;
  const osub = parseFloat(document.getElementById('ep-osub')?.value) || 1.0;
  const mw = parseFloat(document.getElementById('ep-mw')?.value) || 0;
  const xpuId = document.getElementById('ep-xpu')?.value || 'TPU_V7';
  const template = document.getElementById('ep-tmpl')?.value || 'Model T';
  const maxDH = parseInt(document.getElementById('ep-maxdh')?.value) || null;
  const dcCountOverride = parseInt(document.getElementById('ep-ndcs')?.value) || null;
  return {
    id: S.editPhId,
    label: '',
    color: '#888',
    grossMW: mw,
    xpuId,
    template,
    pue,
    osub,
    maxDH: maxDH || 4,
    dcCountOverride,
    dcOvrs: S._phEditOvrs || [],
  };
}

function updatePhasePreview() {
  const ph = _epGetPh();
  // Update template buttons
  const mt = document.getElementById('ep-tmpl-mt'),
    ks = document.getElementById('ep-tmpl-ks');
  const tmpl = ph.template;
  if (mt) {
    mt.style.borderColor = tmpl === 'Model T' ? '#2563EB' : 'var(--bdr)';
    mt.style.color = tmpl === 'Model T' ? '#2563EB' : 'inherit';
    mt.style.background = tmpl === 'Model T' ? '#EFF6FF' : '';
  }
  if (ks) {
    ks.style.borderColor = tmpl === 'Kanso' ? '#7C3AED' : 'var(--bdr)';
    ks.style.color = tmpl === 'Kanso' ? '#7C3AED' : 'inherit';
    ks.style.background = tmpl === 'Kanso' ? '#F5F3FF' : '';
  }
  // Kanso XPU restriction
  const xSel = document.getElementById('ep-xpu');
  if (xSel && tmpl === 'Kanso') {
    for (const opt of xSel.options) {
      const x = XPUS.find((v) => v.id === opt.value);
      opt.disabled = x && !x.kanso;
    }
  }
  // Render DC table
  const tableEl = document.getElementById('ep-dc-table');
  if (!tableEl) return;
  if (!ph.grossMW) {
    tableEl.innerHTML =
      '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:11px">Enter gross MW to see data center breakdown</div>';
    document.getElementById('ep-phase-summary').textContent = '';
    return;
  }
  let r;
  try {
    r = phaseCalc(ph);
  } catch (e) {
    tableEl.innerHTML =
      '<div style="padding:12px;color:#DC2626;font-size:11px">Calc error: ' + e.message + '</div>';
    return;
  }
  const { nDCs, dcList, itLoad, halls, deliveredMW, strandedMW } = r;
  // Summary
  const sc = (S.siteCode || '').trim || 'DC';
  document.getElementById('ep-phase-summary').textContent =
    `${nDCs} DCs · ${halls} halls · ${itLoad.toFixed(0)} MW IT`;
  // Footer
  const foot = document.getElementById('ep-footer-summary');
  if (foot)
    foot.innerHTML = `<span>Campus: <b>${deliveredMW} MW gross</b> / ${itLoad.toFixed(0)} MW IT · ${halls} halls · ${nDCs} DCs${strandedMW > 0 ? ` · <span style="color:#DC2626">${strandedMW} MW stranded</span>` : ''}</span>`;
  // Build DC table
  const xpuOptions = XPUS.map(
    (x) =>
      `<option value="${x.id}">${x.label.replace('Google ', '').replace('NVIDIA ', '').replace(' (Ironwood)', '')}</option>`,
  ).join('');
  const FT = (v) => (v ? `${Math.round(v)}'` : '—');
  const rows = dcList
    .map((dc, i) => {
      const ovr = S._phEditOvrs?.[i] || {};
      const isKanso = ph.template === 'Kanso';
      const siteWFt = isKanso ? dc.site.sw : dc.site.sw;
      const siteLFt = isKanso ? dc.site.sl : dc.site.sl;
      const _strandedMWdc =
        ovr.mwOvr || ovr.hallsOvr ? Math.round((ovr.mwOvr || dc.grossMW) - dc.grossMW) : 0;
      const strandedHTML =
        _strandedMWdc > 5
          ? `<div style="font-size:9px;color:#DC2626;font-weight:600">${_strandedMWdc} MW stranded</div>`
          : '';
      return `<div style="display:grid;grid-template-columns:80px 1fr 85px 70px 60px 58px 58px 80px 80px;border-bottom:1px solid var(--bdr);align-items:center">
      <div style="padding:8px 10px;font-weight:700;font-size:11px;color:#2563EB">${esc(dc.label || 'DC ' + (i + 1))}</div>
      <div style="padding:4px 8px">
        <select style="font-size:10px;padding:2px 4px;width:100%;border-color:${ovr.xpuOvr ? '#F59E0B' : 'var(--bdr)'}"
          onchange="if(!S._phEditOvrs)S._phEditOvrs=[];if(!S._phEditOvrs[${i}])S._phEditOvrs[${i}]={};S._phEditOvrs[${i}].xpuOvr=this.value||null;updatePhasePreview()">
          ${XPUS.map((x) => `<option value="${x.id}"${(ovr.xpuOvr || ph.xpuId) === x.id ? ' selected' : ''}>${x.label}</option>`).join('')}
        </select>
      </div>
      <div style="padding:4px 8px">
        <input type="number" value="${ovr.mwOvr ?? dc.grossMW}" placeholder="${dc.grossMW}" step="50"
          style="width:100%;text-align:right;font-size:11px;border-color:${ovr.mwOvr ? '#F59E0B' : 'var(--bdr)'}"
          onchange="if(!S._phEditOvrs)S._phEditOvrs=[];if(!S._phEditOvrs[${i}])S._phEditOvrs[${i}]={};const v=parseFloat(this.value);S._phEditOvrs[${i}].mwOvr=isNaN(v)||Math.abs(v-${dc.grossMW})<0.5?null:v;updatePhasePreview()">
        <div style="font-size:8.5px;color:var(--txt2);text-align:right">${dc.itMW} MW IT</div>
        ${strandedHTML}
      </div>
      <div style="padding:8px 8px;text-align:right;font-size:11px;color:#555">${dc.itMW} MW</div>
      <div style="padding:4px 8px">
        <input type="number" value="${ovr.pueOvr ?? ''}" placeholder="${ph.pue}" step="0.01" min="1.0" max="2.5"
          style="width:100%;text-align:right;font-size:11px;border-color:${ovr.pueOvr ? '#2563EB' : 'var(--bdr)'}"
          onchange="if(!S._phEditOvrs)S._phEditOvrs=[];if(!S._phEditOvrs[${i}])S._phEditOvrs[${i}]={};const v=parseFloat(this.value);S._phEditOvrs[${i}].pueOvr=isNaN(v)||!this.value?null:v;updatePhasePreview()">
      </div>
      <div style="padding:4px 8px">
        <div style="display:flex;align-items:center;gap:2px">
          <input type="number" value="${ovr.hallsOvr ?? ''}" placeholder="${dc.dh}" min="1" max="4"
            style="width:100%;text-align:right;font-size:11px;border-color:${ovr.hallsOvr ? '#F59E0B' : 'var(--bdr)'}"
            onchange="if(!S._phEditOvrs)S._phEditOvrs=[];if(!S._phEditOvrs[${i}])S._phEditOvrs[${i}]={};const v=parseInt(this.value);S._phEditOvrs[${i}].hallsOvr=isNaN(v)||!this.value?null:Math.max(1,Math.min(4,v));updatePhasePreview()">
          ${dc.dh === 4 ? '<span style="font-size:8px;color:#92400E;background:#FEF3C7;padding:1px 3px;border-radius:2px">⌈4⌉</span>' : ''}
        </div>
      </div>
      <div style="padding:8px 8px;text-align:right;font-size:11px;color:${isKanso ? '#7C3AED' : '#2563EB'}">${FT(dc.dims.dcW)}</div>
      <div style="padding:8px 8px;text-align:right;font-size:11px;color:${isKanso ? '#7C3AED' : '#2563EB'}">
        <div>${FT(dc.dims.dcL)}</div>
        <div style="font-size:8.5px;color:var(--txt2)">${dc.dims.hallZones ? FT(dc.dims.hallZones) + ' halls' : ''}</div>
      </div>
      <div style="padding:8px 8px;text-align:right;font-size:10px;color:#555">
        <div>${FT(siteWFt)} W</div>
        <div>${FT(siteLFt)} L</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;padding:5px 10px;background:#F0FDF4;border-bottom:1px solid #DCFCE7;flex-wrap:wrap;gap:10px">
      <span style="font-size:8px;font-weight:700;color:#16A34A;letter-spacing:1.5px;padding:1px 5px;border:1px solid #BBF7D0;border-radius:3px;background:#fff">TESTFIT</span>
      ${[
        ['Bldg Width', FT(dc.dims.dcW)],
        ['Bldg Length', FT(dc.dims.dcL)],
        ['Data Halls', String(dc.dh)],
        ['IT MW/Hall', dc.dh > 0 ? String(Math.round(dc.itMW / dc.dh)) + ' MW' : '—'],
        ['Site Width', FT(siteWFt)],
        ['Site Length', FT(siteLFt)],
        ['Rack kW', (XPUS.find((v) => v.id === (ovr.xpuOvr || ph.xpuId)) || {}).kw || '—'],
        ['Row Width', (XPUS.find((v) => v.id === (ovr.xpuOvr || ph.xpuId)) || {}).rw || '—'],
      ]
        .map(function (pair) {
          return (
            '<span style="display:flex;flex-direction:column"><span style="font-size:7.5px;color:#9CA3AF;font-weight:600;letter-spacing:.4px">' +
            pair[0] +
            '</span><span style="font-size:11px;color:#111;font-weight:500">' +
            pair[1] +
            '</span></span>'
          );
        })
        .join('')}
    </div>`;
    })
    .join('');

  tableEl.innerHTML = `
    <div style="display:grid;grid-template-columns:80px 1fr 85px 70px 60px 58px 58px 80px 80px;padding:5px 10px;background:var(--bg2);border-bottom:1px solid var(--bdr)">
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2)">BUILDING</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2)">XPU PLATFORM</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2);text-align:right">GROSS MW</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2);text-align:right">IT MW</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2);text-align:right">PUE</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2);text-align:right">HALLS</div>
      <div style="font-size:8.5px;font-weight:700;color:#2563EB;text-align:right">BLDG W</div>
      <div style="font-size:8.5px;font-weight:700;color:#2563EB;text-align:right">BLDG L</div>
      <div style="font-size:8.5px;font-weight:700;color:var(--txt2);text-align:right">SITE W×L</div>
    </div>
    ${rows}
    ${strandedMW > 0 ? `<div style="padding:8px 14px;background:#FEF2F2;border-top:1px solid var(--bdr);font-size:10px;color:#DC2626;font-weight:600">⚡ ${strandedMW} MW stranded — increase DC count or total MW to resolve</div>` : ''}
  `;
}
function updateTmplOpts(presel) {
  const xpuId = document.getElementById('ep-xpu').value;
  const xpu = XPUS.find((x) => x.id === xpuId) || XPUS[2];
  const tSel = document.getElementById('ep-tmpl');
  const cur = presel || tSel.value;
  // Use kanso flag instead of templates array
  const avail = ['Model T', ...(xpu.kanso ? ['Kanso'] : [])];
  tSel.innerHTML = avail
    .map(
      (t) =>
        `<option value="${t}"${t === cur ? ' selected' : ''}>${t}${t === 'Kanso' && xpu.itKanso ? ` (${xpu.itKanso} MW/hall)` : t === 'Model T' ? ` (${xpu.it} MW/hall)` : ''}</option>`,
    )
    .join('');
  // If current template isn't available for this XPU, reset to Model T
  if (!avail.includes(tSel.value)) tSel.value = 'Model T';
  updatePhasePreview();
}
function updatePhaseCardPreview() {
  const el = document.getElementById('ep-preview');
  try {
    const mdhOvr = parseInt(document.getElementById('ep-maxdh').value) || null;
    const ndcOvr = parseInt(document.getElementById('ep-ndcs').value) || null;
    const tmp = {
      xpuId: document.getElementById('ep-xpu').value,
      template: document.getElementById('ep-tmpl').value,
      grossMW: parseFloat(document.getElementById('ep-mw').value) || 200,
      pue: parseFloat(document.getElementById('ep-pue').value) || DEF_PUE,
      osub: parseFloat(document.getElementById('ep-osub').value) || DEF_OS,
      maxDH: mdhOvr,
      dcCountOverride: ndcOvr,
    };
    const { itLoad, halls, nDCs, dcList, deliveredMW, strandedMW, strandedHalls } = phaseCalc(tmp);
    const it = getIT(tmp.xpuId, tmp.template);
    const hallCounts = [...new Set(dcList.map((d) => d.dh))].sort((a, b) => b - a);
    const hallSummary =
      hallCounts.length === 1
        ? `${hallCounts[0]} DH x${nDCs}`
        : dcList.map((d) => d.dh).join('+') + ' DH';
    const d0 = dcList[0];
    const acEa = S.scale
      ? ((d0.site.sw * d0.site.sl) / (S.scale * S.scale) / 43560).toFixed(2)
      : null;
    const strandedBadge =
      strandedMW > 0
        ? `<div style="margin-top:5px;padding:5px 8px;background:rgba(220,38,38,0.10);border:1px solid rgba(220,38,38,0.30);border-radius:3px;color:#DC2626;font-size:9px;font-weight:700">
        ⚡ ${strandedMW} MW stranded (${strandedHalls} hall${strandedHalls !== 1 ? 's' : ''} undelivered) — increase DC count or relax hall limit</div>`
        : '';
    el.innerHTML = `<span style="color:var(--txt2)">DCs:</span> <b style="color:var(--acc)">${nDCs}</b>
      &nbsp;<span style="color:var(--txt2)">Halls:</span> <b>${hallSummary}</b>
      &nbsp;<span style="color:var(--txt2)">IT:</span> <b>${itLoad.toFixed(0)} MW</b>
      &nbsp;<span style="color:var(--txt2)">Delivered:</span> <b>${deliveredMW} MW gross</b><br>
      <span style="color:var(--txt2)">DC (max):</span> ${d0.dims.dcW}&times;${d0.dims.dcL} ft
      &nbsp;<span style="color:var(--txt2)">Site:</span> ${d0.site.sw}&times;${d0.site.sl} ft${acEa ? ` &nbsp;<span style="color:var(--txt2)">${acEa} ac</span>` : ''}
      ${strandedBadge}`;
  } catch (e) {
    el.innerHTML = '<span style="color:var(--txt2)">Enter valid parameters</span>';
  }
}
function confirmPhase() {
  const ph = S.phases.find((p) => p.id === S.editPhId);
  if (!ph) return;
  const _tdEl2 = document.getElementById('ep-target');
  if (_tdEl2) ph.targetDate = _tdEl2.value;
  const _cmEl = document.getElementById('ep-constr');
  if (_cmEl) ph.constructionMode = _cmEl.value;
  ph.label = document.getElementById('ep-label').value.trim() || ph.label;
  ph.grossMW = parseFloat(document.getElementById('ep-mw').value) || ph.grossMW;
  ph.xpuId = document.getElementById('ep-xpu').value || ph.xpuId;
  ph.template = document.getElementById('ep-tmpl').value || ph.template;
  ph.pue = parseFloat(document.getElementById('ep-pue').value) || DEF_PUE;
  ph.osub = parseFloat(document.getElementById('ep-osub').value) || DEF_OS;
  ph.color = document.getElementById('ep-color').value;
  ph.dcOvrs = S._phEditOvrs || [];
  const mdhVal = parseInt(document.getElementById('ep-maxdh').value);
  ph.maxDH = mdhVal >= 1 && mdhVal <= 4 ? mdhVal : null;
  const ndcVal = parseInt(document.getElementById('ep-ndcs').value);
  ph.dcCountOverride = ndcVal >= 1 ? ndcVal : null;
  // If this was a brand-new phase with no buildings, clean up _new flag
  const phFinal = S.phases.find((p) => p.id === S.editPhId);
  if (phFinal) delete phFinal._new;
  closeDlg('dlg-phase');

  // If buildings are already placed for this phase, sync sizes in-place (don't reset positions)
  const hasPlaced = S.placements.some((p) => p.phaseId === ph.id);
  if (hasPlaced) {
    syncPhaseSizes(ph.id);
    // Update substation served-DC labels to reflect any renamed/removed DCs
    for (const sub of S.substations) {
      sub.servesDCLabels = sub.servesDCLabels.filter((lbl) =>
        S.placements.some((p) => p.label === lbl),
      );
      checkSubConflicts(sub);
    }
  } else {
    updateResults();
  }
  // Auto-update substations and MV when phase params change
  if (S.substations.length) _syncSubstationsToPhases();
  if (S.mvRoutes.length) computeMVRoutes();
  renderPhaseList();
  updateSubPreview();
  draw();
}
function deletePhase() {
  S.phases = S.phases.filter((p) => p.id !== S.editPhId);
  S.placements = S.placements.filter((pl) => pl.phaseId !== S.editPhId);
  closeDlg('dlg-phase');
  renderPhaseList();
  updateSubPreview();
  updateResults();
  draw();
}
function renderPhaseList() {
  const el = document.getElementById('phase-list');
  if (!S.phases.length) {
    el.innerHTML = '<div class="empty-state">No phases.</div>';
    return;
  }
  el.innerHTML = '';
  for (const ph of S.phases) {
    try {
      const { itLoad, halls, nDCs, dcList, strandedMW, strandedHalls, deliveredMW } = phaseCalc(ph);
      const hallCounts = [...new Set(dcList.map((d) => d.dh))].sort((a, b) => b - a);
      const hallSummary =
        hallCounts.length === 1
          ? `${hallCounts[0]} DH x${nDCs}`
          : dcList.map((d) => d.dh).join('+') + ' DH';
      const d0 = dcList[0];
      const div = document.createElement('div');
      div.className = 'ph-card';
      div.id = 'ph-' + ph.id;
      div.onclick = () => openEditPhase(ph.id);
      div.innerHTML = `<div class="ph-hdr"><div class="ph-dot" style="background:${ph.color}"></div><div class="ph-title">${esc(ph.label)}</div><span class="ph-tag">${ph.grossMW} MW</span><span class="ph-tag">${XPUS.find((x) => x.id === ph.xpuId)?.id || ph.xpuId}</span>
    ${S.placements.some((p) => p.phaseId === ph.id) ? `<button class="ph-sync" onclick="event.stopPropagation();syncPhaseSizes('${ph.id}')" style="background:rgba(88,166,255,.15);border:1px solid var(--acc);border-radius:3px;color:var(--acc);cursor:pointer;font-family:var(--mono);font-size:8.5px;font-weight:700;letter-spacing:.06em;padding:2px 6px;text-transform:uppercase;">Sync</button>` : ''}
    </div>
    <div class="ph-grid">
      <div class="ph-stat"><div class="ph-sl">DCs</div><div class="ph-sv hi">${nDCs}</div></div>
      <div class="ph-stat"><div class="ph-sl">Halls</div><div class="ph-sv">${hallSummary}</div></div>
      <div class="ph-stat"><div class="ph-sl">IT Load</div><div class="ph-sv">${itLoad.toFixed(0)} MW</div></div>
      <div class="ph-stat"><div class="ph-sl">Template</div><div class="ph-sv">${ph.template}</div></div>
      <div class="ph-stat"><div class="ph-sl">DC (max)</div><div class="ph-sv sm">${d0?.dims?.dcW ?? '—'}&times;${d0?.dims?.dcL ?? '—'} ft</div></div>
      <div class="ph-stat"><div class="ph-sl">Site (max)</div><div class="ph-sv sm">${d0?.site?.sw ?? '—'}&times;${d0?.site?.sl ?? '—'} ft</div></div>
      ${strandedMW > 0 ? `<div class="ph-stat" style="grid-column:1/-1"><div style="padding:3px 6px;background:rgba(220,38,38,0.10);border:1px solid rgba(220,38,38,0.30);border-radius:3px;color:#DC2626;font-size:9px;font-weight:700;width:100%">⚡ ${strandedMW} MW stranded — ${strandedHalls} hall${strandedHalls !== 1 ? 's' : ''} undelivered</div></div>` : ''}
    </div>`;
      el.appendChild(div);
    } catch (e) {
      console.warn('renderPhaseList error:', ph?.label, e);
    }
  }
}

// ═══ SUBSTATIONS (MPG Section 5) ══════════════════════════════

function updateSubPreview() {
  const el = document.getElementById('sub-preview');
  const totalDCs = S.phases.reduce((s, ph) => s + phaseCalc(ph).nDCs, 0);
  if (!totalDCs) {
    el.textContent = 'Configure phases first';
    return;
  }
  const voltage = document.getElementById('sub-voltage').value;
  const topology = document.getElementById('sub-topology').value;
  const isGIS = topology === 'GIS';
  const groups = getSubGroups(totalDCs);
  const lines = groups.map((n, i) => {
    const fp = getSubFP(voltage, topology, n);
    const acEa = S.scale ? ((fp.w * fp.h) / (S.scale * S.scale) / 43560).toFixed(2) : '--';
    return `<span style="color:var(--txt2)">SUB-${i + 1}:</span> ${n}-bldg &bull; ${fp.w}&times;${fp.h} ft &bull; ${acEa} ac`;
  });
  const gisNote = isGIS
    ? `<span style="color:var(--grn);font-size:8.5px">&nbsp;&#8595;~80% vs AIS &mdash; indoor possible; lower civil, EMF, seismic exposure</span>`
    : `<span style="color:var(--txt2);font-size:8.5px">&nbsp;Standard yard; lower capex; direct utility interface</span>`;
  el.innerHTML = `<b style="color:var(--sub)">${groups.length} substation${groups.length > 1 ? 's' : ''}</b> for ${totalDCs} DCs &bull; ${voltage} kV / ${topology}${gisNote}<br>${lines.join('<br>')}`;
}

function checkSubConflicts(sub) {
  if (!sub) return;
  sub.conflict = false;
  sub.cReasons = [];
  // Hard: sub must be inside property line (not envelope — subs are intentionally near the fence)
  const _propPoly = getPropLinePoly();
  if (_propPoly && _propPoly.length >= 3) {
    if (!rectFullyInsidePoly(sub.x, sub.y, sub.pw, sub.ph, _propPoly)) {
      sub.conflict = true;
      sub.cReasons.push('Outside property line');
    }
  }
  const _SKIP_SUB = new Set(['project_boundary', 'contour', 'dimension']);
  for (const ly of S.layers) {
    if (!ly.visible || _SKIP_SUB.has(ly.type)) continue; // skip boundary/drawing layers
    for (const poly of ly.polys) {
      // Use area intersection — not edge hit — to avoid false positive when sub is inside boundary
      if (rectPolyIntersectAcres(sub.x, sub.y, sub.pw, sub.ph, poly) > 0.001) {
        sub.conflict = true;
        sub.cReasons.push(`Overlaps: ${ly.name}`);
      }
    }
  }
  // Hard: sub must not overlap any DC
  for (const pl of S.placements) {
    if (rectsOverlap(sub.x, sub.y, sub.pw, sub.ph, pl.x, pl.y, pl.pw, pl.ph)) {
      sub.conflict = true;
      sub.cReasons.push(`Overlaps DC: ${pl.label}`);
    }
  }
  // Security setback: 120 ft from project_boundary (MPG §3)
  if (S.scale) {
    const sbPx = 120 * S.scale;
    sub.sbWarnings = sub.sbWarnings || [];
    sub.sbWarnings.length = 0;
    for (const ly of S.layers) {
      if (ly.type !== 'project_boundary' || !ly.visible) continue;
      for (const poly of ly.polys) {
        const corners = [
          { x: sub.x, y: sub.y },
          { x: sub.x + sub.pw, y: sub.y },
          { x: sub.x + sub.pw, y: sub.y + sub.ph },
          { x: sub.x, y: sub.y + sub.ph },
        ];
        let minD = Infinity;
        for (const pt of corners)
          for (let i = 0; i < poly.length; i++)
            minD = Math.min(minD, ptSegDist(pt, poly[i], poly[(i + 1) % poly.length]));
        if (minD < sbPx)
          sub.sbWarnings.push(
            `${Math.round(minD / S.scale)} ft from "${ly.name}" (min 120 ft setback)`,
          );
      }
    }
  }

  // Hard: sub must not overlap any other sub
  for (const other of S.substations) {
    if (other === sub) continue;
    if (rectsOverlap(sub.x, sub.y, sub.pw, sub.ph, other.x, other.y, other.pw, other.ph)) {
      sub.conflict = true;
      sub.cReasons.push(`Overlaps substation ${other.label}`);
    }
  }
}

// ═══ MV DUCT BANK ROUTING (MPG §5/§6) ════════════════════════
// Routes use orthogonal (rectilinear) paths. All routes from the same sub share
// a common trunk segment toward the DC cluster centroid, then branch individually.
// Tries H-first vs V-first based on constraint score; 45° turn used as last resort.

// Returns the center of the face of 'rect' that is nearest to target point
function nearestEdgePt(rx, ry, rw, rh, tx, ty) {
  const cx = rx + rw / 2,
    cy = ry + rh / 2;
  const dx = tx - cx,
    dy = ty - cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? { x: rx + rw, y: cy } : { x: rx, y: cy };
  } else {
    return dy > 0 ? { x: cx, y: ry + rh } : { x: cx, y: ry };
  }
}

// Expand a segment [x1,y1→x2,y2] to a rectangle by half-width hw on each side
function segRect(x1, y1, x2, y2, hw) {
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
    const lx = Math.min(x1, x2),
      rx = Math.max(x1, x2);
    return { x: lx, y: y1 - hw, w: rx - lx, h: 2 * hw };
  } else {
    const ty = Math.min(y1, y2),
      by = Math.max(y1, y2);
    return { x: x1 - hw, y: ty, w: 2 * hw, h: by - ty };
  }
}

// Does any segment in the path hit a placed DC (excluding the destination DC idx)?
function pathHitsDCs(segs, hw, excludeIdx) {
  for (const [x1, y1, x2, y2] of segs) {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) continue;
    const r = segRect(x1, y1, x2, y2, hw);
    for (let i = 0; i < S.placements.length; i++) {
      if (i === excludeIdx) continue;
      const pl = S.placements[i];
      if (rectsOverlap(r.x, r.y, r.w, r.h, pl.x, pl.y, pl.pw, pl.ph)) return true;
    }
    for (const sub of S.substations) {
      if (rectsOverlap(r.x, r.y, r.w, r.h, sub.x, sub.y, sub.pw, sub.ph)) return true;
    }
  }
  return false;
}

// Constraint score for a path (lower = avoids more constraints)
function scoreSegs(segs, hw) {
  let sc = 0;
  for (const [x1, y1, x2, y2] of segs) {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) continue;
    const r = segRect(x1, y1, x2, y2, hw);
    for (const ly of S.layers) {
      if (!ly.visible) continue;
      for (const poly of ly.polys) sc += rectPolyIntersectAcres(r.x, r.y, r.w, r.h, poly);
    }
  }
  return sc;
}

// Returns total length of a segment list
function pathLen(segs) {
  return segs.reduce((s, [x1, y1, x2, y2]) => s + Math.hypot(x2 - x1, y2 - y1), 0);
}

// Check if a path overlaps already-placed route segments
function pathHitsPrior(segs, hw, prior) {
  for (const [x1, y1, x2, y2] of segs) {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) continue;
    const r = segRect(x1, y1, x2, y2, hw);
    for (const [px1, py1, px2, py2] of prior) {
      if (Math.hypot(px2 - px1, py2 - py1) < 1) continue;
      const pr = segRect(px1, py1, px2, py2, hw);
      if (rectsOverlap(r.x, r.y, r.w, r.h, pr.x, pr.y, pr.w, pr.h)) return true;
    }
  }
  return false;
}

// Generate candidate paths: direct L-shapes plus go-around variants for each obstacle
function mvCandidates(ex, ey, entX, entY, hw, excludeIdx) {
  const pad = hw * 2 + 4;
  const filter = (s) => s.filter((seg) => Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) > 1);
  // 2-turn L-shapes
  const mkH = () =>
    filter([
      [ex, ey, entX, ey],
      [entX, ey, entX, entY],
    ]);
  const mkV = () =>
    filter([
      [ex, ey, ex, entY],
      [ex, entY, entX, entY],
    ]);
  // 3-turn Z-shapes (detour in Y)
  const mk3H = (wy) =>
    filter([
      [ex, ey, ex, wy],
      [ex, wy, entX, wy],
      [entX, wy, entX, entY],
    ]);
  // 3-turn Z-shapes (detour in X)
  const mk3V = (wx) =>
    filter([
      [ex, ey, wx, ey],
      [wx, ey, wx, entY],
      [wx, entY, entX, entY],
    ]);
  // 5-turn routes: two Z-shapes chained — can navigate around multiple DCs
  const mk5 = (wy1, wx2) =>
    filter([
      [ex, ey, ex, wy1],
      [ex, wy1, wx2, wy1],
      [wx2, wy1, wx2, entY],
      [wx2, entY, entX, entY],
      [entX, entY, entX, entY],
    ]);
  const mk5b = (wx1, wy2) =>
    filter([
      [ex, ey, wx1, ey],
      [wx1, ey, wx1, wy2],
      [wx1, wy2, entX, wy2],
      [entX, wy2, entX, entY],
      [entX, entY, entX, entY],
    ]);

  const structs = [...S.placements.filter((_, i) => i !== excludeIdx), ...S.substations];
  const cands = [mkH(), mkV()];

  // Per-structure detour edges
  for (const s of structs) {
    const { x, y } = s;
    const w = s.pw,
      h = s.ph;
    cands.push(mk3H(y - pad), mk3H(y + h + pad), mk3V(x - pad), mk3V(x + w + pad));
  }

  // Global bounding box of ALL blocking DCs — routes that clear the entire cluster
  if (structs.length) {
    let gx0 = Infinity,
      gy0 = Infinity,
      gx1 = -Infinity,
      gy1 = -Infinity;
    for (const s of structs) {
      gx0 = Math.min(gx0, s.x - pad);
      gy0 = Math.min(gy0, s.y - pad);
      gx1 = Math.max(gx1, s.x + s.pw + pad);
      gy1 = Math.max(gy1, s.y + s.ph + pad);
    }
    // Route fully above / below / left / right of all DCs
    cands.push(mk3H(gy0), mk3H(gy1), mk3V(gx0), mk3V(gx1));
    // Also try 5-segment combinations for complex clusters
    cands.push(mk5(gy0, gx0), mk5(gy0, gx1), mk5(gy1, gx0), mk5(gy1, gx1));
    cands.push(mk5b(gx0, gy0), mk5b(gx0, gy1), mk5b(gx1, gy0), mk5b(gx1, gy1));
  }
  return cands;
}

function faceExitPt(sub, face, cross) {
  if (face === 'right') return { x: sub.x + sub.pw, y: cross };
  if (face === 'left') return { x: sub.x, y: cross };
  if (face === 'bottom') return { x: cross, y: sub.y + sub.ph };
  return { x: cross, y: sub.y };
}

// ═══ SHARED-TRUNK MV ROUTING ═══════════════════════════════════
// All routes from a sub share a common trunk face and run SIDE BY SIDE.
// A-paths occupy lanes 0...N-1 (one side of trunk).
// B-paths occupy lanes N..2N-1 (other side of trunk).
// Routes fan out from the trunk to individual DCs at their branch points.
// Obstacle-avoidance candidates used when direct path is blocked.
function computeMVRoutes() {
  if (!S.scale || !S.substations.length) return; // Silent: called during drag
  S.mvRoutes = [];
  const hw = (S.mvWidthFt / 2) * S.scale;
  const laneW = hw * 2 + 2; // center-to-center between adjacent lanes

  for (const sub of S.substations) {
    const subCx = sub.x + sub.pw / 2,
      subCy = sub.y + sub.ph / 2;
    const dcs = sub.servesDCLabels
      .map((l) => S.placements.find((p) => p.label === l))
      .filter(Boolean);
    if (!dcs.length) continue;
    const N = dcs.length;
    const nLanes = N * 2; // A-lanes + B-lanes

    // Trunk direction: face of sub closest to DC cluster centroid
    const clCx = dcs.reduce((s, dc) => s + dc.x + dc.pw / 2, 0) / N;
    const clCy = dcs.reduce((s, dc) => s + dc.y + dc.ph / 2, 0) / N;
    const dx = clCx - subCx,
      dy = clCy - subCy;
    const trunkH = Math.abs(dx) >= Math.abs(dy);
    const trunkFace = trunkH ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';

    // Sort DCs by distance along trunk axis (closest first)
    const sorted = [...dcs].sort((a, b) => {
      const ta = trunkH ? Math.abs(a.x + a.pw / 2 - subCx) : Math.abs(a.y + a.ph / 2 - subCy);
      const tb = trunkH ? Math.abs(b.x + b.pw / 2 - subCx) : Math.abs(b.y + b.ph / 2 - subCy);
      return ta - tb;
    });

    // Lane assignment: closest DC (earliest branch point) → BOTTOM trunk (highest laneIdx)
    // This ensures every route only turns through lanes that have already cleared, no crossings.
    // For DC sorted[i]: reverse-index ri = N-1-i
    // A (left branch) → ri*2+1 (odd), B (right branch) → ri*2 (even)
    const assignments = [];
    sorted.forEach((dc, i) => {
      const ri = N - 1 - i; // reverse: closest DC → bottom-most lane pair
      assignments.push({ dc, leg: 'A', laneIdx: ri * 2 + 1 }); // A: bottom of pair, left branch
      assignments.push({ dc, leg: 'B', laneIdx: ri * 2 }); // B: top of pair, right branch
    });

    // Bank of all placed segments to avoid inter-route overlap
    const bank = [];

    for (const { dc, leg, laneIdx } of assignments) {
      const dcIdx = S.placements.indexOf(dc);
      // Lane offset perpendicular to trunk direction, centered on corridor
      const laneOff = (laneIdx - (nLanes - 1) / 2) * laneW;

      // Exit point on trunk face at this lane's cross-axis position
      let cross;
      if (trunkH) cross = Math.max(sub.y + hw, Math.min(sub.y + sub.ph - hw, subCy + laneOff));
      else cross = Math.max(sub.x + hw, Math.min(sub.x + sub.pw - hw, subCx + laneOff));
      const ep = faceExitPt(sub, trunkFace, cross);

      // DC entry: nearest face of DC to this exit point
      const entry = nearestEdgePt(dc.x, dc.y, dc.pw, dc.ph, ep.x, ep.y);

      // Preferred path: trunk segment (maintains lane offset) then branch to DC
      // Trunk H → go horizontal first (maintaining Y lane offset), then V
      // Trunk V → go vertical first (maintaining X lane offset), then H
      // Branch offset: PAIR-RELATIVE — A always enters left side of DC face,
      // B always enters right side. Consistent regardless of total DC count.
      // This prevents clamping convergence for 3+ DCs with large laneIdx values.
      // Trunk separation (ABAB) is handled by laneOff on the horizontal/vertical trunk.
      const pairSide = leg === 'A' ? -0.5 : 0.5;
      const branchOff = pairSide * laneW;
      let dcEntry;
      if (trunkH) {
        // H trunk → vertical branches → separate each in X across the DC face
        const ex = Math.max(dc.x + hw + 1, Math.min(dc.x + dc.pw - hw - 1, entry.x + branchOff));
        // Also spread Y entry point so routes connect at different spots on DC face
        const ey = Math.max(dc.y + hw + 1, Math.min(dc.y + dc.ph - hw - 1, entry.y));
        dcEntry = { x: ex, y: ey };
      } else {
        // V trunk → horizontal branches → separate each in Y across the DC face
        const ey = Math.max(dc.y + hw + 1, Math.min(dc.y + dc.ph - hw - 1, entry.y + branchOff));
        const ex = Math.max(dc.x + hw + 1, Math.min(dc.x + dc.pw - hw - 1, entry.x));
        dcEntry = { x: ex, y: ey };
      }
      const mkTrunk = () =>
        trunkH
          ? [
              [ep.x, ep.y, dcEntry.x, ep.y],
              [dcEntry.x, ep.y, dcEntry.x, dcEntry.y],
            ]
          : [
              [ep.x, ep.y, ep.x, dcEntry.y],
              [ep.x, dcEntry.y, dcEntry.x, dcEntry.y],
            ];

      const preferred = mkTrunk().filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > 1);
      let segs = preferred;

      // ALWAYS try to find a route that avoids going under other DCs.
      // Only fall back to the direct trunk path if absolutely no go-around exists.
      const prefHits = pathHitsDCs(preferred, hw, dcIdx);
      if (prefHits) {
        // Direct path is blocked — find best go-around
        const cands = mvCandidates(ep.x, ep.y, dcEntry.x, dcEntry.y, hw, dcIdx);
        const clear = cands.filter(
          (p) => !pathHitsDCs(p, hw, dcIdx) && !pathHitsPrior(p, hw, bank),
        );
        const clearAny = cands.filter((p) => !pathHitsDCs(p, hw, dcIdx));
        segs = clear.length
          ? clear.sort((a, b) => pathLen(a) - pathLen(b))[0]
          : clearAny.length
            ? clearAny.sort((a, b) => pathLen(a) - pathLen(b))[0]
            : preferred;
      } else {
        // Direct path is geometrically clear, but still check against the candidate pool:
        // prefer a clean candidate that also avoids prior routes if it isn't much longer
        const cands = mvCandidates(ep.x, ep.y, dcEntry.x, dcEntry.y, hw, dcIdx);
        const clean = cands.filter(
          (p) => !pathHitsDCs(p, hw, dcIdx) && !pathHitsPrior(p, hw, bank),
        );
        if (clean.length) {
          const best = clean.sort((a, b) => pathLen(a) - pathLen(b))[0];
          // Only use the detour if it's within 40% longer than the direct path — avoids absurd routes
          if (pathLen(best) < pathLen(preferred) * 1.4) segs = best;
        }
      }

      segs.forEach((s) => bank.push(s));
      const conflict = pathHitsDCs(segs, hw, dcIdx);
      const crossings = mvConstraintCrossings(segs, hw);
      S.mvRoutes.push({
        subId: sub.id,
        dcLabel: dc.label,
        segs,
        hw,
        widthFt: S.mvWidthFt,
        leg,
        laneIdx,
        conflict,
        crossings,
      });
    }
  }
  draw();
}

function setFMGlobal(val) {
  S.fmGlobal = val;
  const triggers = document.getElementById('fm-triggers');
  const none = document.getElementById('fm-none');
  if (triggers) triggers.style.display = val === 'yes' ? 'block' : 'none';
  if (none) none.style.display = val === 'no' ? 'block' : 'none';
  // DS 1-40: FM Global requires 500-yr flood — switch scenario automatically
  if (val === 'yes') {
    const sel = document.getElementById('flood-scenario');
    if (sel && sel.value === '100yr') {
      sel.value = '500yr';
      setFloodScenario('500yr');
    }
  }
  // FM Global loop note
  const loopFm = document.getElementById('fw-loop-fm');
  if (loopFm) loopFm.style.display = val === 'yes' ? 'block' : 'none';
  updateResults();
  draw();
}

function initFMGlobalUI() {
  const sel = document.getElementById('fm-global');
  if (sel) sel.value = S.fmGlobal || 'tbd';
  setFMGlobal(S.fmGlobal || 'tbd');
}
function setFireWater(strategy) {
  pushUndo();
  S.fireWaterStrategy = strategy;
  // Visual: highlight selected card
  const loop = document.getElementById('fw-loop');
  const perdc = document.getElementById('fw-perdc');
  if (loop) {
    loop.style.borderColor = strategy === 'loop' ? '#16A34A' : 'var(--bdr)';
    loop.style.background = strategy === 'loop' ? 'rgba(22,163,74,0.06)' : '';
    const loopDot = document.getElementById('fw-loop-dot');
    if (loopDot) loopDot.style.background = strategy === 'loop' ? '#16A34A' : '';
    if (loopDot) loopDot.style.borderColor = strategy === 'loop' ? '#16A34A' : 'var(--bdr)';
  }
  if (perdc) {
    perdc.style.borderColor = strategy === 'per-dc' ? '#1D4ED8' : 'var(--bdr)';
    perdc.style.background = strategy === 'per-dc' ? 'rgba(29,78,216,0.06)' : '';
    const perdcDot = document.getElementById('fw-perdc-dot');
    if (perdcDot) perdcDot.style.background = strategy === 'per-dc' ? '#1D4ED8' : '';
    if (perdcDot) perdcDot.style.borderColor = strategy === 'per-dc' ? '#1D4ED8' : 'var(--bdr)';
  }
  updateResults();
  draw();
}

// Sync substation parameters (template, served DCs) after phase changes
function _syncSubstationsToPhases() {
  const voltage = document.getElementById('sub-voltage')?.value || '230';
  const topology = document.getElementById('sub-topology')?.value || 'AIS';
  for (const sub of S.substations) {
    sub.servesDCLabels = (sub.servesDCLabels || []).filter((lbl) =>
      S.placements.some((p) => p.label === lbl),
    );
    sub.buildingCount = Math.max(1, sub.servesDCLabels.length);
    _resizeSubInPlace(sub, voltage, topology);
    checkSubConflicts(sub);
  }
  if (S.substations.length && S.mvRoutes.length) computeMVRoutes();
  updateResults();
}

// Resize a single sub in place (center-anchored), apply new voltage/topology
function _resizeSubInPlace(sub, voltage, topology) {
  if (!S.scale) return;
  const fp = getSubFP(
    voltage || sub.voltage || '230',
    topology || sub.topology || 'AIS',
    sub.buildingCount || 1,
  );
  const cx = sub.x + sub.pw / 2,
    cy = sub.y + sub.ph / 2;
  sub.wFt = fp.w;
  sub.hFt = fp.h;
  sub.pw = fp.w * S.scale;
  sub.ph = fp.h * S.scale;
  sub.x = cx - sub.pw / 2;
  sub.y = cy - sub.ph / 2;
  sub.voltage = voltage || sub.voltage;
  sub.topology = topology || sub.topology;
}

// Called when voltage or topology dropdown changes
function onSubParamsChange() {
  updateSubPreview();
  if (!S.substations.length) {
    draw();
    return;
  }
  const voltage = document.getElementById('sub-voltage').value;
  const topology = document.getElementById('sub-topology').value;
  for (const sub of S.substations) {
    _resizeSubInPlace(sub, voltage, topology);
    checkSubConflicts(sub);
  }
  if (S.mvRoutes.length) computeMVRoutes();
  updateResults();
  draw();
}
function clearMVRoutes() {
  pushUndo();
  S.mvRoutes = [];
  draw();
}

function rMVRoutes(iz) {
  if (!S.mvRoutes.length) return;
  const hw = S.mvWidthFt && S.scale ? (S.mvWidthFt / 2) * S.scale : 20 * iz;

  // Render each route as a continuous thick path — smooth 90° joins (lineJoin miter)
  // This eliminates the gap/overlap artifact that rect-per-segment creates at corners.
  for (const route of S.mvRoutes) {
    if (!route.segs || !route.segs.length) continue;
    const legCol = route.leg === 'B' ? '#DC2626' : '#1D4ED8'; // A=blue, B=red
    const col = route.conflict ? '#F85149' : legCol;
    const [r, g, b] = hexRGB(col);
    const rHW = route.hw || hw;

    // Extract waypoints: start of first seg + end of each seg
    const wpts = [];
    if (route.segs.length) {
      wpts.push({ x: route.segs[0][0], y: route.segs[0][1] });
    }
    for (const [, , x2, y2] of route.segs) wpts.push({ x: x2, y: y2 });

    if (wpts.length >= 2) {
      // Render as explicit filled rectangles — eliminates ALL join/miter artifacts at 90° turns
      // Each segment drawn as a filled rect; corner squares fill the gap between segments
      const hw = rHW; // exact half-width, no reduction
      ctx.fillStyle = `rgba(${r},${g},${b},0.38)`;
      for (let wi = 0; wi < wpts.length - 1; wi++) {
        const ax = wpts[wi].x,
          ay = wpts[wi].y,
          bx = wpts[wi + 1].x,
          by = wpts[wi + 1].y;
        if (Math.abs(ay - by) < 0.5) {
          // horizontal
          ctx.fillRect(Math.min(ax, bx), ay - hw, Math.abs(bx - ax), hw * 2);
        } else {
          // vertical
          ctx.fillRect(ax - hw, Math.min(ay, by), hw * 2, Math.abs(by - ay));
        }
        // Corner fill at segment endpoint (except last point)
        if (wi < wpts.length - 2) ctx.fillRect(bx - hw, by - hw, hw * 2, hw * 2);
      }
      // Border outline: thin stroke on each segment
      ctx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.lineWidth = iz * 0.8;
      for (let wi = 0; wi < wpts.length - 1; wi++) {
        const ax = wpts[wi].x,
          ay = wpts[wi].y,
          bx = wpts[wi + 1].x,
          by = wpts[wi + 1].y;
        if (Math.abs(ay - by) < 0.5)
          ctx.strokeRect(Math.min(ax, bx), ay - hw, Math.abs(bx - ax), hw * 2);
        else ctx.strokeRect(ax - hw, Math.min(ay, by), hw * 2, Math.abs(by - ay));
        if (wi < wpts.length - 2) ctx.strokeRect(bx - hw, by - hw, hw * 2, hw * 2);
      }
      // Centerline dashes
      ctx.beginPath();
      ctx.moveTo(wpts[0].x, wpts[0].y);
      for (let wi = 1; wi < wpts.length; wi++) ctx.lineTo(wpts[wi].x, wpts[wi].y);
      ctx.strokeStyle = col;
      ctx.lineWidth = iz;
      ctx.setLineDash([6 * iz, 4 * iz]);
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Ring MV loop around each served DC
  const servedLabels = new Set(S.mvRoutes.map((r) => r.dcLabel));
  let _mvLabelN = 0;
  for (const dcLabel of servedLabels) {
    const dc = S.placements.find((p) => p.label === dcLabel);
    if (!dc) continue;
    const pad = hw * 1.5;
    const lx = dc.x - pad,
      ly = dc.y - pad,
      lw = dc.pw + 2 * pad,
      lh = dc.ph + 2 * pad;
    ctx.strokeStyle = 'rgba(232,168,56,0.55)';
    ctx.lineWidth = hw * 2;
    ctx.lineJoin = 'miter';
    ctx.setLineDash([6 * iz, 4 * iz]);
    ctx.strokeRect(lx, ly, lw, lh);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(232,168,56,0.35)';
    ctx.lineWidth = 1.5 * iz;
    ctx.strokeRect(lx, ly, lw, lh);
  }

  // Distance + tier + leg label on longest segment
  if (S.scale) {
    for (const route of S.mvRoutes) {
      if (!route.segs || !route.segs.length) continue;
      const totalFt = Math.round(pathLen(route.segs) / S.scale);
      const lc = route.leg === 'B' ? '#DC2626' : '#1D4ED8';
      const legCol = route.conflict ? '#F85149' : lc;
      const tier =
        totalFt <= MV_PRECAST_FT
          ? 'PRECAST'
          : totalFt <= MV_CIP_FT
            ? 'CIP'
            : totalFt <= MV_THRESHOLD_FT
              ? 'CIP+'
              : 'SAT';
      let longest = route.segs[0],
        longestLen = 0;
      for (const seg of route.segs) {
        const l = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
        if (l > longestLen) {
          longestLen = l;
          longest = seg;
        }
      }
      const [x1, y1, x2, y2] = longest;
      const mx = (x1 + x2) / 2,
        my = (y1 + y2) / 2;
      ctx.font = _font(Math.max(7, 9 * iz), true);
      const lbl = `${route.leg || ''} ${totalFt.toLocaleString()} ft  ${tier}`;
      const lw = ctx.measureText(lbl).width + 8 * iz;
      // Stagger to reduce overlap between A/B routes on same segment
      const _off = (_mvLabelN++ % 2) * 18 * iz;
      const lblY = my + _off;
      // Background pill aligned with text position
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      ctx.strokeStyle = legCol;
      ctx.lineWidth = iz;
      ctx.beginPath();
      const r4 = 4 * iz;
      ctx.roundRect(mx - lw / 2, lblY - 5.5 * iz, lw, 11 * iz, r4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, mx, lblY);
    }
  }
  // eslint-disable-next-line no-unused-vars
  void 0; // _mvLabelN declared in enclosing scope below
}

function autoPlaceSubstations() {
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  pushUndo();
  if (!S.placements.length) {
    alert('Auto-place data centers first (: substation placed relative to DC positions).');
    return;
  }
  S.substations = S.substations.filter((s) => s.locked);
  S.selSubIdx = null;
  const voltage = document.getElementById('sub-voltage').value;
  const topology = document.getElementById('sub-topology').value;
  const allDCs = S.placements;
  const groups = getSubGroups(allDCs.length);
  const GAP_PX = 200 * S.scale; // 200ft clearance between DC cluster and substation

  let dcOffset = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    const n = groups[gi];
    const servedDCs = allDCs.slice(dcOffset, dcOffset + n);
    dcOffset += n;
    const fp = getSubFP(voltage, topology, n);
    const wPx = fp.w * S.scale,
      hPx = fp.h * S.scale;

    // Centroid of served DCs
    const cxAvg = servedDCs.reduce((s, dc) => s + dc.x + dc.pw / 2, 0) / servedDCs.length;
    const cyAvg = servedDCs.reduce((s, dc) => s + dc.y + dc.ph / 2, 0) / servedDCs.length;

    let subX, subY;
    if (S.poi) {
      // MPG §5: substation anchored to POI -- place adjacent to POI, not midfield
      // Find which direction the DC cluster is (so sub sits between POI and DCs)
      const dx = cxAvg - S.poi.x,
        dy = cyAvg - S.poi.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len,
        uy = dy / len;
      // Place sub at POI, offset slightly toward DCs so it doesn't sit on the POI marker
      subX = S.poi.x + ux * GAP_PX - wPx / 2;
      subY = S.poi.y + uy * GAP_PX - hPx / 2;
    } else {
      // Default: place to the right of the served DC group
      const rightmost = Math.max(...servedDCs.map((dc) => dc.x + dc.pw));
      const topDC = Math.min(...servedDCs.map((dc) => dc.y));
      const botDC = Math.max(...servedDCs.map((dc) => dc.y + dc.ph));
      subX = rightmost + GAP_PX;
      subY = (topDC + botDC) / 2 - hPx / 2;
    }

    const servedLabels = servedDCs.map((dc) => dc.label);

    // Scan for a position that doesn't overlap any DC or previously placed sub.
    // Try the preferred hint first; if blocked, scan the full bounds.
    function subPosValid(sx, sy) {
      // Must be inside buildable envelope with setback
      if (S.envelope && S.envelope.length >= 3) {
        if (!rectFullyInsidePoly(sx, sy, wPx, hPx, S.envelope)) return false;
        if (
          S.placeSetbackFt > 0 &&
          S.scale &&
          minCornerToPolyDist(sx, sy, wPx, hPx, S.envelope) < S.placeSetbackFt * S.scale
        )
          return false;
      }
      for (const pl of allDCs)
        if (rectsOverlap(sx, sy, wPx, hPx, pl.x, pl.y, pl.pw, pl.ph)) return false;
      for (let k = 0; k < S.substations.length; k++)
        if (
          rectsOverlap(
            sx,
            sy,
            wPx,
            hPx,
            S.substations[k].x,
            S.substations[k].y,
            S.substations[k].pw,
            S.substations[k].ph,
          )
        )
          return false;
      return true;
    }

    let finalX = subX,
      finalY = subY;
    if (!subPosValid(subX, subY)) {
      // Scan bounds for a clear spot
      const b =
        S.envelope && S.envelope.length >= 3
          ? bBox(S.envelope)
          : S.img
            ? { x: 0, y: 0, w: S.imgW, h: S.imgH }
            : { x: 0, y: 0, w: Math.round(5000 * S.scale), h: Math.round(3000 * S.scale) };
      const STEP = S.scale ? 25 * S.scale : 10;
      let found = false;
      outer: for (let sy2 = b.y; sy2 + hPx <= b.y + b.h; sy2 += STEP) {
        for (let sx2 = b.x; sx2 + wPx <= b.x + b.w; sx2 += STEP) {
          if (subPosValid(sx2, sy2)) {
            finalX = sx2;
            finalY = sy2;
            found = true;
            break outer;
          }
        }
      }
      if (!found) {
        finalX = subX;
        finalY = subY;
      } // place anyway, will show as conflict
    }

    const sub = {
      id: `sub_${gi + 1}`,
      label: `SUB-${gi + 1}`,
      voltage,
      topology,
      buildingCount: Math.min(n, 3),
      servesDCLabels: servedLabels,
      x: finalX,
      y: finalY,
      pw: wPx,
      ph: hPx,
      wFt: fp.w,
      hFt: fp.h,
      conflict: false,
      cReasons: [],
    };
    checkSubConflicts(sub);
    S.substations.push(sub);
  }
  updateResults();
  switchRTab('results');
  draw();
}

function clearSubstations() {
  pushUndo();
  S.substations = [];
  S.selSubIdx = null;
  updateResults();
  draw();
}

// ═══ AUTO-PLACE DC (MPG Section 4) ════════════════════════════

function checkBldgConflicts(pl, others) {
  pl.conflict = false;
  pl.cReasons = [];
  if (!pl.cDetails) pl.cDetails = [];
  pl.cDetails.length = 0;
  const sep = S.scale ? DC_SEP_FT * S.scale : 0;

  // Envelope containment -- full check, not corners only
  if (S.envelope && S.envelope.length >= 3) {
    if (!rectFullyInsidePoly(pl.x, pl.y, pl.pw, pl.ph, S.envelope)) {
      pl.conflict = true;
      pl.cReasons.push('Outside buildable envelope');
    }
  }

  // Task 4: Gas pipeline blast radius checks against DC BUILDING (not full site footprint).
  // The yards and ring road may be inside the blast radius; only the building itself is hard-blocked.
  // gasOverride flag allows a manual bypass per DC.
  const bx = pl.x + pl.lOff,
    by = pl.y + pl.sOff,
    bw = pl.dcW,
    bh = pl.dcL; // DC building inner rect
  for (const ly of S.layers) {
    // Skip non-constraint layer types — these are boundaries/drawing aids, not hazards
    if (!ly.visible) continue;
    if (ly.type === 'project_boundary' || ly.type === 'contour' || ly.type === 'dimension')
      continue;
    const meta = MPG_PERMIT[ly.type] || MPG_PERMIT.other; // define before use
    const isGasBlast = ly.type === 'pipeline_gas';
    const isBuildingBlock = isGasBlast || ly.type === 'easement' || ly.type === 'setback';
    for (const poly of ly.polys) {
      if (isBuildingBlock) {
        const depthFt = buildingEncroachFt(bx, by, bw, bh, poly);
        if (depthFt >= 0.5) {
          const tag =
            ly.type === 'pipeline_gas'
              ? 'GAS BLAST RADIUS'
              : ly.type.toUpperCase().replace(/_/g, ' ');
          if (!pl.constraintOverride && !pl.gasOverride) {
            pl.conflict = true;
            pl.cReasons.push(`[${tag}] DC building ${Math.round(depthFt)} ft inside: ${ly.name}`);
          } else {
            pl.cReasons.push(
              `[OVERRIDE ACTIVE] DC building ${Math.round(depthFt)} ft inside ${ly.name}`,
            );
          }
        }
      } else {
        const ac = rectPolyIntersectAcres(pl.x, pl.y, pl.pw, pl.ph, poly);
        if (ac >= 0.001) {
          pl.conflict = true;
          pl.cReasons.push(`${ac.toFixed(2)} ac site footprint overlap: ${ly.name}`);
          if (!pl.cDetails.find((d) => d.name === ly.name))
            pl.cDetails.push({
              type: ly.type,
              name: ly.name,
              acreage: ac.toFixed(2),
              meta,
              phase1: meta.phase1block,
            });
        }
      }
    }
    // Contour crossings handled separately above the loop
  }

  // Property line containment: building must be fully inside
  if (!rectInsidePropLine(pl.x, pl.y, pl.pw, pl.ph)) {
    pl.conflict = true;
    pl.cReasons.push('Outside property line — building must be fully within the parcel boundary');
  }
  // Security setback: 120 ft from project_boundary (MPG §3 perimeter security)
  if (S.scale) {
    const SB_FT = S.placeSetbackFt || 0,
      sbPx = SB_FT * S.scale;
    pl.sbWarnings = [];
    for (const ly of S.layers) {
      if (ly.type !== 'project_boundary' || !ly.visible) continue;
      for (const poly of ly.polys) {
        // Min distance from any building corner to any boundary edge
        const corners = [
          { x: pl.x, y: pl.y },
          { x: pl.x + pl.pw, y: pl.y },
          { x: pl.x + pl.pw, y: pl.y + pl.ph },
          { x: pl.x, y: pl.y + pl.ph },
        ];
        let minD = Infinity;
        for (const pt of corners)
          for (let i = 0; i < poly.length; i++)
            minD = Math.min(minD, ptSegDist(pt, poly[i], poly[(i + 1) % poly.length]));
        if (minD < sbPx) {
          // Approximate mech/elec yard distance = outer footprint + ring road
          const approxYardDist = Math.round(minD / S.scale);
          const rrFt = Math.round((pl.sOff || 0) / S.scale); // ring road approx
          pl.sbWarnings.push(
            `Mech/elec yard ${approxYardDist} ft from "${ly.name}" — minimum ${SB_FT} ft security standoff required (/TVRA)`,
          );
        }
      }
    }
  }

  // Building separation (100 ft + overlap)
  for (const o of others) {
    const gapH = Math.max(0, o.x - (pl.x + pl.pw), pl.x - (o.x + o.pw));
    const gapV = Math.max(0, o.y - (pl.y + pl.ph), pl.y - (o.y + o.ph));
    if (gapH === 0 && gapV === 0) {
      pl.conflict = true;
      pl.cReasons.push(`Overlaps ${o.label}`);
      continue;
    }
    if (sep > 0) {
      const xRange = pl.x < o.x + o.pw && pl.x + pl.pw > o.x;
      const yRange = pl.y < o.y + o.ph && pl.y + pl.ph > o.y;
      if (gapH > 0 && gapH < sep && yRange) {
        pl.conflict = true;
        pl.cReasons.push(`<${DC_SEP_FT} ft from ${o.label} (${Math.round(gapH / S.scale)} ft)`);
      }
      if (gapV > 0 && gapV < sep && xRange) {
        pl.conflict = true;
        pl.cReasons.push(`<${DC_SEP_FT} ft from ${o.label} (${Math.round(gapV / S.scale)} ft)`);
      }
    }
  }

  // Hard check: DC must not overlap any substation
  for (const sub of S.substations) {
    if (rectsOverlap(pl.x, pl.y, pl.pw, pl.ph, sub.x, sub.y, sub.pw, sub.ph)) {
      pl.conflict = true;
      pl.cReasons.push(`Overlaps substation ${sub.label}`);
    }
  }
}

// ═══ PONDS (MPG §7) ══════════════════════════════════════════

// Net site area in acres (envelope if defined, else image bounds)
function netSiteAcres() {
  if (!S.scale) return null;
  if (S.envelope && S.envelope.length >= 3) {
    return polyArea(S.envelope) / (S.scale * S.scale * 43560);
  }
  if (S.img) return (S.imgW * S.imgH) / (S.scale * S.scale * 43560);
  return null;
}

function updatePondPreview() {
  const el = document.getElementById('pond-preview');
  if (!el) return;
  const pct = parseFloat(document.getElementById('pond-pct')?.value) || 5;
  const n = parseInt(document.getElementById('pond-n')?.value) || 1;
  if (!S.scale) {
    el.textContent = 'Set scale calibration first';
    return;
  }
  const ac = netSiteAcres();
  if (!ac) {
    el.textContent = 'Set scale and envelope first';
    return;
  }
  const totalAc = (ac * pct) / 100;
  const eachAc = totalAc / n;
  const pondFt2 = eachAc * 43560;
  const W = Math.round(Math.sqrt(pondFt2 / 1.5));
  const L = Math.round(W * 1.5);
  el.innerHTML = `Site: <b style="color:var(--acc)">${ac.toFixed(1)} ac</b> &rarr; Total pond: <b style="color:#45B7D1">${totalAc.toFixed(2)} ac</b><br>${n} pond${n > 1 ? 's' : ''} &times; ${eachAc.toFixed(2)} ac each &bull; ${L}&times;${W} ft (1.5:1)<br><span style="color:var(--txt2);font-size:9px">MPG design levers: retaining wall, hydrodynamic separator, underground detention</span>`;
}

function autoPlacePonds() {
  pushUndo();
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  S.ponds = [];
  const pct = parseFloat(document.getElementById('pond-pct').value) || 5;
  const nPonds = parseInt(document.getElementById('pond-n').value) || 1;
  const ac = netSiteAcres();
  if (!ac) {
    alert('Define envelope or load image first.');
    return;
  }

  const totalAc = (ac * pct) / 100;
  const eachAc = totalAc / nPonds;
  const pondFt2 = eachAc * 43560;
  const wFt = Math.round(Math.sqrt(pondFt2 / 1.5));
  const lFt = Math.round(wFt * 1.5);
  const pw = lFt * S.scale,
    ph = wFt * S.scale;

  const bounds =
    S.envelope && S.envelope.length >= 3
      ? bBox(S.envelope)
      : S.img
        ? { x: 0, y: 0, w: S.imgW, h: S.imgH }
        : { x: 0, y: 0, w: Math.round(5000 * S.scale), h: Math.round(3000 * S.scale) };

  for (let p = 0; p < nPonds; p++) {
    const placedSoFar = [
      ...S.placements,
      ...S.substations,
      ...S.ponds.map((pd) => ({ x: pd.x, y: pd.y, pw: pd.pw, ph: pd.ph })),
    ];
    const pos = findBestPos(pw, ph, bounds, placedSoFar, false);
    const px = pos ? pos.x : bounds.x + p * (pw + 50 * S.scale),
      py = pos ? pos.y : bounds.y;

    const pond = {
      id: `pond_${p + 1}`,
      x: px,
      y: py,
      pw,
      ph,
      acFt: eachAc,
      requiredAcFt: eachAc,
      lFt,
      wFt,
      conflict: false,
      cReasons: [],
    };
    for (const pl of S.placements) {
      if (rectsOverlap(px, py, pw, ph, pl.x, pl.y, pl.pw, pl.ph)) {
        pond.conflict = true;
        pond.cReasons.push(`Overlaps ${pl.label}`);
      }
    }
    for (const sub of S.substations) {
      if (rectsOverlap(px, py, pw, ph, sub.x, sub.y, sub.pw, sub.ph)) {
        pond.conflict = true;
        pond.cReasons.push(`Overlaps ${sub.label}`);
      }
    }
    S.ponds.push(pond);
  }
  updateResults();
  draw();
}

function clearPonds() {
  S.ponds = [];
  updateResults();
  draw();
}

// ═══ LAYDOWN (MPG §8) ════════════════════════════════════════

function updateLaydownPreview() {
  const el = document.getElementById('laydown-preview');
  // Auto-suggest based on phase MW: 0.1 ac/MW (30ac/300MW rule of thumb)
  if (S.phases.length) {
    const avgMW = S.phases.reduce((s, ph) => s + ph.grossMW, 0) / S.phases.length;
    const suggested = Math.max(2, Math.round(avgMW * 0.1 * 2) / 2); // round to 0.5
    const inp = document.getElementById('laydown-ac');
    if (inp && !inp._userSet) inp.value = suggested;
  }
  const acEa = parseFloat(document.getElementById('laydown-ac').value) || 10;
  if (!S.phases.length) {
    el.textContent = 'Configure phases first';
    return;
  }
  const n = S.phases.length;
  if (!S.scale) {
    el.innerHTML = `${n} phase${n > 1 ? 's' : ''} &times; ${acEa} ac = <b>${(n * acEa).toFixed(1)} ac total</b> (MPG: 1.5-2 ac/phase min)`;
    return;
  }
  const wFt = Math.round(Math.sqrt((acEa * 43560) / 1.5));
  const lFt = Math.round(wFt * 1.5);
  el.innerHTML = `${n} phase${n > 1 ? 's' : ''} &times; ${acEa} ac = <b style="color:var(--ylw)">${(n * acEa).toFixed(1)} ac total</b><br>${lFt}&times;${wFt} ft per compound<br><span style="color:var(--txt2);font-size:9px">Phasing plan element -- not permanent</span>`;
}

function autoPlaceLaydown() {
  pushUndo();
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  if (!S.phases.length) {
    alert('Add at least one phase first.');
    return;
  }
  S.laydowns = [];
  const acEa = parseFloat(document.getElementById('laydown-ac').value) || 5;
  const nZonesPerPhase = Math.max(1, parseInt(document.getElementById('laydown-n').value) || 1);
  const wFt = Math.round(Math.sqrt((acEa * 43560) / 1.5));
  const lFt = Math.round(wFt * 1.5);
  const pw = lFt * S.scale,
    ph = wFt * S.scale;
  const bounds =
    S.envelope && S.envelope.length >= 3
      ? bBox(S.envelope)
      : S.img
        ? { x: 0, y: 0, w: S.imgW, h: S.imgH }
        : { x: 0, y: 0, w: Math.round(5000 * S.scale), h: Math.round(3000 * S.scale) };
  let globalN = 0;
  for (const phase of S.phases) {
    for (let z = 0; z < nZonesPerPhase; z++) {
      globalN++;
      const blocked = [
        ...S.placements,
        ...S.substations,
        ...S.ponds,
        ...S.laydowns.map((ld) => ({
          x: Math.min(...ld.vertices.map((v) => v.x)),
          y: Math.min(...ld.vertices.map((v) => v.y)),
          pw: Math.max(...ld.vertices.map((v) => v.x)) - Math.min(...ld.vertices.map((v) => v.x)),
          ph: Math.max(...ld.vertices.map((v) => v.y)) - Math.min(...ld.vertices.map((v) => v.y)),
        })),
      ];
      const pos = findBestPos(pw, ph, bounds, blocked, false);
      let px = pos ? pos.x : bounds.x + (globalN - 1) * (pw + 50 * S.scale),
        py = pos ? pos.y : bounds.y;
      if (
        S.envelope &&
        S.envelope.length >= 3 &&
        !rectFullyInsidePoly(px, py, pw, ph, S.envelope)
      ) {
        for (let attempt = 0; attempt < 30; attempt++) {
          const cx = bounds.x + Math.random * (bounds.w - pw);
          const cy = bounds.y + Math.random * (bounds.h - ph);
          if (rectFullyInsidePoly(cx, cy, pw, ph, S.envelope)) {
            px = cx;
            py = cy;
            break;
          }
        }
      }
      const vertices = [
        { x: px, y: py },
        { x: px + pw, y: py },
        { x: px + pw, y: py + ph },
        { x: px, y: py + ph },
      ];
      const ld = {
        id: `laydown_${globalN}`,
        phaseId: phase.id,
        phLabel: phase.label,
        zoneNum: z + 1,
        vertices,
        acFt: acEa,
        lFt,
        wFt,
        conflict: false,
        cReasons: [],
      };
      S.laydowns.push(ld);
      _checkLaydownConflict(ld);
    }
  }
  updateResults();
  draw();
}

// Returns true if rect (x,y,pw,ph) overlaps any MV route segment corridor
function _rectOverlapsMVRoutes(x, y, pw, ph) {
  for (const route of S.mvRoutes) {
    if (!route.segs || !route.segs.length) continue;
    const hw2 = (route.hw || (S.mvWidthFt / 2) * S.scale || 10) * 1.1;
    for (const [x1, y1, x2, y2] of route.segs) {
      // Build a rectangle around this segment
      const minX = Math.min(x1, x2) - hw2,
        maxX = Math.max(x1, x2) + hw2;
      const minY = Math.min(y1, y2) - hw2,
        maxY = Math.max(y1, y2) + hw2;
      // AABB overlap
      if (x < maxX && x + pw > minX && y < maxY && y + ph > minY) return true;
    }
  }
  return false;
}

// Check utility constraint layer overlaps for a rect
function _rectOverlapsUtilityLayers(x, y, pw, ph) {
  const UTILITY_TYPES = new Set([
    'line_500kv',
    'line_345kv',
    'line_230kv',
    'line_138kv',
    'line_115kv',
    'line_69kv',
    'line_dist',
    'corridor',
    'gas_hp',
    'gas_ip',
    'gas_lp',
    'pipeline_gas',
    'water_trans',
    'water_dist',
    'sewer_force',
    'pipeline_water',
    'railroad',
    'road_row',
    'easement',
  ]);
  for (const ly of S.layers) {
    if (!ly.visible || !UTILITY_TYPES.has(ly.type)) continue;
    for (const poly of ly.polys) {
      if (rectPolyIntersectAcres(x, y, pw, ph, poly) > 0.001) return ly.name;
    }
  }
  return null;
}
function _checkLaydownConflict(ld) {
  ld.conflict = false;
  ld.cReasons = [];
  // Laydown must stay inside property line
  const propPolys = S.layers
    .filter((l) => l.type === 'project_boundary' && l.visible)
    .flatMap((l) => l.polys.filter((p) => p.length >= 3));
  if (propPolys.length && !propPolys.some((poly) => ld.vertices.every((v) => ptInPoly(v, poly)))) {
    ld.conflict = true;
    ld.cReasons.push('Outside property line — laydown must be within the parcel boundary');
  }
  const bb = _ldBBox(ld);
  for (const pl of S.placements) {
    if (rectPolyHit(pl.x, pl.y, pl.pw, pl.ph, ld.vertices)) {
      ld.conflict = true;
      ld.cReasons.push(`On DC pad ${pl.label} --  violation`);
    }
  }
  for (const sub of S.substations) {
    if (rectPolyHit(sub.x, sub.y, sub.pw, sub.ph, ld.vertices)) {
      ld.conflict = true;
      ld.cReasons.push(`On substation ${sub.label} --  violation`);
    }
  }
}

function _ldBBox(ld) {
  const xs = ld.vertices.map((v) => v.x),
    ys = ld.vertices.map((v) => v.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}

function clearLaydown() {
  S.laydowns = [];
  updateResults();
  draw();
}

function rLaydowns(iz) {
  if (!S.scale || !S.laydowns.length) return;
  for (let li = 0; li < S.laydowns.length; li++) {
    const ld = S.laydowns[li];
    const isConf = ld.conflict;
    const pts = ld.vertices;
    if (pts.length < 3) continue;
    // Cross-hatch fill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = 'rgba(245,235,210,0.50)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,150,100,0.55)';
    ctx.lineWidth = iz;
    const bb = _ldBBox(ld);
    const sp = 16 * iz;
    for (let hx = bb.x - bb.h; hx < bb.x + bb.w + bb.h; hx += sp) {
      ctx.beginPath();
      ctx.moveTo(hx, bb.y);
      ctx.lineTo(hx + bb.h, bb.y + bb.h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx + bb.h, bb.y);
      ctx.lineTo(hx, bb.y + bb.h);
      ctx.stroke();
    }
    ctx.restore();
    // Border (heavy dashed = phasing plan/temporary)
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = isConf ? '#DC2626' : 'rgba(120,90,40,0.85)';
    ctx.lineWidth = 2 * iz;
    ctx.setLineDash([12 * iz, 6 * iz]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Label
    const cx = pts.reduce((s, v) => s + v.x, 0) / pts.length,
      cy = pts.reduce((s, v) => s + v.y, 0) / pts.length;
    ctx.font = _font(Math.max(7, 9 * iz), true);
    ctx.fillStyle = isConf ? '#DC2626' : '#333333';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TEMP LAYDOWN', cx, cy - 8 * iz);

    ctx.fillText('TEMP LAYDOWN', cx, cy - 8 * iz);
    ctx.font = _font(Math.max(7, 9 * iz), false);
    ctx.fillStyle = '#555555';
    ctx.fillText(ld.phLabel, cx, cy + 4 * iz);

    const acNow = S.scale ? polyArea(pts) / (S.scale * S.scale * 43560) : ld.acFt;
    ctx.fillStyle = '#555555';
    ctx.fillText(`${acNow.toFixed(2)} ac`, cx, cy + 15 * iz);

    // Editable vertex handles
    for (let vi = 0; vi < pts.length; vi++) {
      const v = pts[vi];
      const isHov = S.hovLaydownVtx?.ldIdx === li && S.hovLaydownVtx?.vtxIdx === vi;
      const isDrag = S.dragLaydownVtx?.ldIdx === li && S.dragLaydownVtx?.vtxIdx === vi;
      ctx.beginPath();
      ctx.arc(v.x, v.y, (isHov || isDrag ? 9 : 5) * iz, 0, Math.PI * 2);
      ctx.fillStyle = isHov || isDrag ? '#1D4ED8' : 'rgba(120,90,40,0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,90,40,0.8)';
      ctx.lineWidth = 1.5 * iz;
      ctx.stroke();
    }
  }
}

function autoPlace() {
  // Pre-flight checks -- these run synchronously so alerts show immediately
  if (!S.scale) {
    alert('Set scale calibration first (Scale Calibration section).');
    return;
  }
  if (!S.phases || !S.phases.length) {
    alert('Add at least one phase in Phases & Power.');
    return;
  }

  const btn = document.getElementById('btn-autoplace');
  if (btn) {
    btn.textContent = 'Placing…';
    btn.disabled = true;
  }

  // Defer by one frame so the "Placing…" label renders before computation blocks the thread
  setTimeout(() => {
    try {
      _runAutoPlace();
    } catch (err) {
      console.error('autoPlace error:', err);
      alert('Auto-place failed: ' + err.message + '\n\nCheck browser console (F12) for details.');
    } finally {
      if (btn) {
        btn.textContent = 'Auto-Place Data Centers';
        btn.disabled = false;
      }
    }
  }, 30);
}

function _runAutoPlace() {
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  // Require a developable area — auto-generate aligned with property line if missing
  if (!S.envelope || S.envelope.length < 3) {
    const hasPropLine = S.layers.some(
      (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
    );
    if (!hasPropLine) {
      alert(
        'Draw a Property Line first (Boundary button in the toolbar), then define a Site Area.',
      );
      return;
    }
    S._devAreaSetbackFt = 0; // align with property line by default
    autoGenDevArea();
    if (!S.envelope || S.envelope.length < 3) {
      alert('Could not generate developable area — check the property line polygon.');
      return;
    }
  }
  pushUndo();
  S.placements = S.placements.filter((pl) => pl.locked);
  S.selBldgIdx = null;

  const scanDir = document.getElementById('place-dir').value || 'h';
  let bldgOri = scanDir;
  if (S.windDirDeg != null) {
    const rad = (S.windDirDeg * Math.PI) / 180;
    // Wind more E-W → landscape (h); wind more N-S → portrait (v)
    bldgOri = Math.abs(Math.cos(rad)) > Math.abs(Math.sin(rad)) ? 'h' : 'v';
  }

  const _envPoly = S.envelope && S.envelope.length >= 3 ? S.envelope : null;
  let bounds;
  if (_envPoly) bounds = bBox(_envPoly);
  else if (S.img) bounds = { x: 0, y: 0, w: S.imgW, h: S.imgH };
  else bounds = { x: 0, y: 0, w: Math.round(5000 * S.scale), h: Math.round(3000 * S.scale) };

  const isPhase1Id = S.phases[0]?.id;

  // Track placement outcomes for summary
  const placed = [],
    skipped = [];

  for (const ph of S.phases) {
    if (!ph) continue;
    let _pc;
    try {
      _pc = phaseCalc(ph);
    } catch (e) {
      console.warn('phaseCalc error:', ph, e);
      continue;
    }
    const { dcList } = _pc;
    const isPhase1 = ph.id === isPhase1Id;

    for (let i = 0; i < dcList.length; i++) {
      const dc = dcList[i];
      let pw, ph_px, lOff, sOff, sWFt, sLFt, dWFt, dLFt;
      // 'h' = landscape (wide, halls E-W); 'v' = portrait (tall, halls N-S)
      if (bldgOri === 'h') {
        // Landscape: long dim horizontal, small setbacks on left/right, big setbacks top/bottom
        pw = dc.site.sl * S.scale;
        ph_px = dc.site.sw * S.scale;
        lOff = (dc.sb.ss + dc.sb.rr) * S.scale;
        sOff = (dc.sb.ls + dc.sb.rr + dc.sb.my) * S.scale;
        sWFt = dc.site.sl;
        sLFt = dc.site.sw;
        dWFt = dc.dims.dcL;
        dLFt = dc.dims.dcW;
      } else {
        // Portrait: long dim vertical, big setbacks on left/right, small setbacks top/bottom
        pw = dc.site.sw * S.scale;
        ph_px = dc.site.sl * S.scale;
        lOff = (dc.sb.ls + dc.sb.rr + dc.sb.my) * S.scale;
        sOff = (dc.sb.ss + dc.sb.rr) * S.scale;
        sWFt = dc.site.sw;
        sLFt = dc.site.sl;
        dWFt = dc.dims.dcW;
        dLFt = dc.dims.dcL;
      }

      // Global sequential number across all phases: Phase 1 DC0 = 101, Phase 1 DC1 = 102, etc.
      const _globalDcNum = S.placements.filter((p) => !p.locked).length + 1;
      const _sc = (S.siteCode || '').trim();
      const dcLabel = _sc
        ? `${_sc}${String(100 + placed.length + 1).slice(-3)}`
        : `DC-${String(100 + placed.length + 1).slice(-3)}`;
      const dcGeom = { lOff, sOff, dcW: dWFt * S.scale, dcL: dLFt * S.scale };
      let pos = null,
        conflict = false,
        cReasons = [];

      if (isPhase1) {
        pos = findBestPos(pw, ph_px, bounds, S.placements, true, dcGeom);
        if (!pos) {
          pos = findBestPos(pw, ph_px, bounds, S.placements, false, dcGeom);
          if (pos) {
            conflict = true;
            cReasons.push(
              'Phase 1 footprint triggers federal permit — no clean area available. Per MPG Appendix C: reposition or present alternative configurations with schedule and cost implications to Fluidstack project lead before proceeding.',
            );
          }
        }
      } else {
        pos = findBestPos(pw, ph_px, bounds, S.placements, false, dcGeom);
      }

      if (!pos) {
        // No valid position — skip this DC entirely, do NOT place at fallback
        // Diagnose why for the summary message
        const envTooSmall = bounds.w < pw || bounds.h < ph_px;
        const siteWFt = Math.round(pw / S.scale),
          siteLFt = Math.round(ph_px / S.scale);
        let reason;
        if (envTooSmall) {
          reason = `Building footprint (${siteWFt}×${siteLFt} ft) exceeds available envelope dimensions`;
        } else {
          // Check if constraints are the likely cause
          const hardLayers = S.layers.filter(
            (l) =>
              l.visible &&
              l.polys.length &&
              ['wetland', 'floodplain', 'pipeline_gas', 'railroad', 'well_buf'].includes(l.type),
          );
          if (hardLayers.length) {
            reason =
              `Envelope fully blocked — likely by ${hardLayers.map((l) => l.name).join(', ')}. ` +
              `Building requires ${siteWFt}×${siteLFt} ft of clear space`;
          } else {
            reason = `No valid position found — envelope too small for remaining ${siteWFt}×${siteLFt} ft footprint after previous buildings were placed`;
          }
        }
        skipped.push({ label: dcLabel, reason });
        continue; // do not add to placements
      }

      // Final safety check: ensure pos is actually inside buildable area
      if (_envPoly && !rectFullyInsidePoly(pos.x, pos.y, pw, ph_px, _envPoly)) {
        skipped.push({
          label: dcLabel,
          reason: 'Footprint could not be placed fully inside buildable area',
        });
        continue;
      }
      const details = getConstraintDetails(pos.x, pos.y, pw, ph_px);
      if (details.length > 0) {
        conflict = true;
        cReasons.push(...details);
      }

      const pl = {
        phaseId: ph.id,
        dcNum: i + 1,
        x: pos.x,
        y: pos.y,
        pw,
        ph: ph_px,
        dcW: dWFt * S.scale,
        dcL: dLFt * S.scale,
        lOff,
        sOff,
        label: dcLabel,
        color: ph.color,
        template: ph.template,
        orientation: bldgOri,
        siteWFt: sWFt,
        siteLFt: sLFt,
        dcWFt: dWFt,
        dcLFt: dLFt,
        id: `dc_${++LID}`,
        dh: dc.dh,
        itLoadDC: dc.itMW,
        grossMWDC: dc.grossMW,
        constraintOverride: false,
        gasOverride: false,
        conflict,
        cReasons,
        cDetails: [],
      };
      S.placements.push(pl);
      placed.push(dcLabel);
    }
  }

  // Placement summary
  const totalNeeded = placed.length + skipped.length;
  if (skipped.length > 0) {
    // Show a clear, dismissable alert panel
    const skipLines = skipped.map((s) => `• ${s.label}: ${s.reason}`).join('\n');
    const msg =
      `${placed.length} of ${totalNeeded} Data Center${totalNeeded !== 1 ? 's' : ''} placed.\n\n` +
      `${skipped.length} could not fit:\n${skipLines}\n\n` +
      `Options: reduce Data Hall count per phase, draw a larger developable area, or clear conflicting constraints.`;
    // Show after draw so the placed buildings are visible first
    setTimeout(() => alert(msg), 120);
  } else if (placed.length > 0) {
    _flashBanner(
      `${placed.length} Data Center${placed.length !== 1 ? 's' : ''} placed`,
      'vis',
      2000,
    );
  }

  try {
    renderFFEInputs();
  } catch (e) {
    console.warn('renderFFEInputs error:', e);
  }
  try {
    updateResults();
  } catch (e) {
    console.warn('updateResults error:', e);
  }
  switchRTab('results');
  if (S.substations.length && !S.substations.some((s) => s.locked)) {
    S.substations = [];
    document.getElementById('sub-preview').textContent =
      'Data Centers placed. Run Auto-Place Substations.';
  }
  try {
    draw();
  } catch (e) {
    console.warn('draw error:', e);
  }
}

function clearPlacements() {
  pushUndo();
  S.placements = [];
  renderFFEInputs();
  S.substations = [];
  S.selBldgIdx = null;
  S.selSubIdx = null;
  updateResults();
  draw();
}

// Rotate selected DC 90° in-place (pivots around building center).
// Swaps all footprint-dependent properties so DC dimensions stay correct.
function rotateDC(idx) {
  const pl = S.placements[idx];
  if (!pl) return;
  const cx = pl.x + pl.pw / 2,
    cy = pl.y + pl.ph / 2;
  // Swap site footprint
  [pl.pw, pl.ph] = [pl.ph, pl.pw];
  // Swap DC inner rect
  [pl.dcW, pl.dcL] = [pl.dcL, pl.dcW];
  // Swap setback offsets
  [pl.lOff, pl.sOff] = [pl.sOff, pl.lOff];
  // Swap ft labels
  [pl.siteWFt, pl.siteLFt] = [pl.siteLFt, pl.siteWFt];
  [pl.dcWFt, pl.dcLFt] = [pl.dcLFt, pl.dcWFt];
  // Toggle orientation tag
  pl.orientation = pl.orientation === 'v' ? 'h' : 'v';
  // Re-center
  pl.x = cx - pl.pw / 2;
  pl.y = cy - pl.ph / 2;
  checkBldgConflicts(
    pl,
    S.placements.filter((_, i) => i !== idx),
  );
  updateResults();
  draw();
}

// Task 2: Update building footprints in-place after a phase config change.
// Keeps current positions -- only recalculates dimensions.
// If DC count increases, new buildings are placed at the first available scan position.
// If DC count decreases, excess buildings are removed from the end.
function syncPhaseSizes(phId) {
  const ph = S.phases.find((p) => p.id === phId);
  if (!ph) return;
  const { dcList } = phaseCalc(ph);
  const existing = S.placements.filter((p) => p.phaseId === phId);
  const others = S.placements.filter((p) => p.phaseId !== phId);

  // Update / resize existing buildings
  const keep = Math.min(existing.length, dcList.length);
  for (let i = 0; i < keep; i++) {
    const pl = existing[i];
    const dc = dcList[i];
    const sb = dc.sb;
    if (!pl.cDetails) pl.cDetails = [];
    const cx = pl.x + pl.pw / 2;
    const cy = pl.y + pl.ph / 2;
    const newPw = dc.site.sw * S.scale;
    const newPh = dc.site.sl * S.scale;
    pl.x = cx - newPw / 2;
    pl.y = cy - newPh / 2;
    pl.pw = newPw;
    pl.ph = newPh;
    pl.dcW = dc.dims.dcW * S.scale;
    pl.dcL = dc.dims.dcL * S.scale;
    pl.lOff = (sb.ls + sb.rr + sb.my) * S.scale;
    pl.sOff = (sb.ss + sb.rr) * S.scale;
    pl.dh = dc.dh;
    pl.itLoadDC = dc.itMW;
    pl.grossMWDC = dc.grossMW;
    pl.siteWFt = dc.site.sw;
    pl.siteLFt = dc.site.sl;
    pl.dcWFt = dc.dims.dcW;
    pl.dcLFt = dc.dims.dcL;
    pl.template = ph.template;
    pl.color = ph.color;
  }

  // Remove excess if DC count dropped
  if (dcList.length < existing.length) {
    S.placements = S.placements.filter(
      (p) =>
        p.phaseId !== phId ||
        dcList.findIndex((_, i) => p.label === `${ph.label}-DC${String(i + 1).padStart(2, '0')}`) >=
          0,
    );
  }

  // Add new buildings if DC count increased
  if (dcList.length > existing.length) {
    const bounds =
      S.envelope && S.envelope.length >= 3
        ? bBox(S.envelope)
        : S.img
          ? { x: 0, y: 0, w: S.imgW, h: S.imgH }
          : { x: 0, y: 0, w: Math.round(5000 * S.scale), h: Math.round(3000 * S.scale) };
    for (let i = existing.length; i < dcList.length; i++) {
      const dc = dcList[i];
      const sb = dc.sb;
      const pw = dc.site.sw * S.scale;
      const ph_px = dc.site.sl * S.scale;
      const allPlaced = [...others, ...S.placements.filter((p) => p.phaseId === phId)];
      const pos = findValidPos(pw, ph_px, bounds, allPlaced, bounds.x, bounds.y, 'h');
      const { x, y } = pos || { x: bounds.x, y: bounds.y };
      const pl = {
        id: `dc_${++LID}`,
        phaseId: ph.id,
        dcNum: i + 1,
        x,
        y,
        pw,
        ph: ph_px,
        dcW: dc.dims.dcW * S.scale,
        dcL: dc.dims.dcL * S.scale,
        lOff: (sb.ls + sb.rr + sb.my) * S.scale,
        sOff: (sb.ss + sb.rr) * S.scale,
        label: `${ph.label}-DC${String(i + 1).padStart(2, '0')}`,
        color: ph.color,
        template: ph.template,
        siteWFt: dc.site.sw,
        siteLFt: dc.site.sl,
        dcWFt: dc.dims.dcW,
        dcLFt: dc.dims.dcL,
        dh: dc.dh,
        itLoadDC: dc.itMW,
        grossMWDC: dc.grossMW,
        conflict: false,
        cReasons: [],
        cDetails: [],
      };
      S.placements.push(pl);
    }
  }

  // Re-check conflicts for all buildings of this phase
  const updated = S.placements.filter((p) => p.phaseId === phId);
  updated.forEach((pl) =>
    checkBldgConflicts(
      pl,
      S.placements.filter((p) => p !== pl),
    ),
  );
  updateResults();
  draw();
}

// ═══ RESULTS ═════════════════════════════════════════════════

// ═══ DATA CENTERS PANEL ══════════════════════════════════════════

function renderDCList() {
  const el = document.getElementById('dc-list-panel');
  if (!el) return;
  const placed = S.placements || [];

  if (!placed.length) {
    el.innerHTML =
      '<div style="font-size:9px;color:var(--txt2);padding:8px 0;text-align:center">No data centers placed yet.<br>Configure phases and click Auto-Place.</div>';
    return;
  }

  // Group by phase
  const byPhase = {};
  placed.forEach((pl) => {
    const ph = S.phases.find((p) => p.id === pl.phaseId);
    const key = ph?.id || 'unassigned';
    if (!byPhase[key]) byPhase[key] = { phase: ph, dcs: [] };
    byPhase[key].dcs.push(pl);
  });

  let html = '';
  for (const { phase, dcs } of Object.values(byPhase)) {
    const phName = phase?.label || phase?.name || 'Unassigned';
    const phColor = phase?.color || '#888';
    html += `<div style="font-size:8px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;
      color:${phColor};padding:6px 0 3px;border-top:1px solid var(--bdr);margin-top:2px">${esc(phName)}</div>`;
    dcs.forEach((pl) => {
      const conflicts = (pl.cDetails || []).filter((d) => !d.overridden);
      const p1 = conflicts.filter((d) => d.phase1);
      const dimStr = S.scale
        ? `${Math.round(pl.siteWFt || pl.pw / S.scale)}×${Math.round(pl.siteLFt || pl.ph / S.scale)} ft`
        : '—';
      const statusColor = p1.length ? 'var(--red)' : conflicts.length ? 'var(--ylw)' : 'var(--grn)';
      const statusIcon = p1.length ? '⚡' : conflicts.length ? '⚠' : '✓';

      html += `<div onclick="openDCDetail('${pl.id}')"
        style="display:flex;align-items:center;gap:8px;padding:7px 8px;margin-bottom:3px;
        background:var(--bg2);border:1px solid var(--bdr);border-radius:4px;cursor:pointer;
        transition:border-color .12s" onmouseenter="this.style.borderColor='var(--acc)'"
        onmouseleave="this.style.borderColor='var(--bdr)'">
        <div style="width:8px;height:8px;border-radius:2px;background:${phColor};flex-shrink:0"></div>
        <div style="flex:1;min-width:0">
          <div style="font-size:10px;font-weight:700;color:var(--txt)">${esc(pl.label)}</div>
          <div style="font-size:8.5px;color:var(--txt2)">${dimStr}</div>
        </div>
        <div style="font-size:9px;font-weight:700;color:${statusColor};flex-shrink:0">${statusIcon}</div>
        <div style="font-size:9px;color:var(--txt2);flex-shrink:0">›</div>
      </div>`;
    });
  }

  el.innerHTML = html;
}

function openDCDetail(id) {
  const pl = S.placements.find((p) => p.id === id);
  if (!pl) return;
  const ph = S.phases.find((p) => p.id === pl.phaseId);
  S._activeDCDetailTmpl = pl.template || 'Model T'; // track template for params button
  const conflicts = (pl.cDetails || []).filter((d) => !d.overridden);
  const p1 = conflicts.filter((d) => d.phase1);

  document.getElementById('dc-dlg-title').textContent = pl.label;
  document.getElementById('dc-dlg-phase').textContent = ph ? ph.label || ph.name : '';

  const dimW = Math.round(pl.siteWFt || pl.pw / S.scale || 0);
  const dimL = Math.round(pl.siteLFt || pl.ph / S.scale || 0);
  const acreage = S.scale ? (pl.pw * pl.ph) / (S.scale * S.scale * 43560) : null;
  const ffe = effectiveFFE?.(pl);
  const stats = [
    dimW ? { v: `${dimW}×${dimL} ft`, l: 'Footprint' } : null,
    acreage ? { v: acreage.toFixed(2) + ' ac', l: 'Acres' } : null,
    ffe != null ? { v: ffe.toFixed(1) + ' ft', l: 'FFE' } : null,
    { v: ph?.grossMW ? ph.grossMW + ' MW' : '—', l: 'Phase MW' },
    conflicts.length
      ? {
          v: conflicts.length + (p1.length ? ' (' + p1.length + ' P1)' : ''),
          l: 'Conflicts',
          warn: p1.length > 0,
        }
      : { v: 'Clear', l: 'Conflicts', ok: true },
  ].filter(Boolean);

  document.getElementById('dc-dlg-stats').innerHTML = stats
    .map(
      (s) => `
    <div style="background:${s.warn ? '#FEF2F2' : s.ok ? '#F0FDF4' : 'var(--bg2)'};border:1px solid ${s.warn ? '#FECACA' : s.ok ? '#BBF7D0' : 'var(--bdr)'};
      border-radius:4px;padding:5px 9px;min-width:60px">
      <div style="font-size:13px;font-weight:700;color:${s.warn ? '#DC2626' : s.ok ? '#16A34A' : 'var(--txt)'}">${esc(String(s.v))}</div>
      <div style="font-size:8px;color:${s.warn ? '#DC2626' : s.ok ? '#16A34A' : 'var(--txt2)'};text-transform:uppercase;letter-spacing:.06em">${esc(s.l)}</div>
    </div>`,
    )
    .join('');

  showDlg('dlg-dc-detail');
}

function updateResults() {
  // Sentinel: write immediately before anything else — if this doesn't show, el is null or fn not called
  const el = document.getElementById('results-content');
  if (!el) return;
  el.innerHTML = '<p style="font-size:9px;padding:4px">Loading…</p>';
  if (!S.phases) S.phases = [];
  if (!S.placements) S.placements = [];
  try {
    updateDashboard();
  } catch (e) {
    console.warn('dashboard error:', e);
  }
  try {
    renderDCList();
  } catch (e) {
    console.warn('DCList error:', e);
  }
  const empty = document.getElementById('results-empty');
  if (empty) empty.style.display = 'none';

  // ── Always render a summary card from raw S state ──────────────────────
  const _pl = S.placements || [];
  const _ph = S.phases || [];
  const _sb = S.substations || [];
  if (!_pl.length && !_sb.length) {
    el.innerHTML =
      '<p style="font-size:9px;color:var(--txt2);padding:8px 0">No buildings placed yet.</p>';
    if (empty) empty.style.display = 'none';
    return;
  }
  // Build header card from raw placements — always works even if phaseCalc fails
  const _conflicted = _pl.filter((p) => p.conflict).length;
  const _totalMW = _ph.reduce((s, p) => s + (p.grossMW || 0), 0);
  let html =
    '<div class="res-section"><div class="res-hdr"><div class="res-dot" style="background:var(--acc)"></div>' +
    '<div class="res-label">Campus Summary</div></div><table class="res-table">';
  html += `<tr><td class="muted">Buildings</td><td class="v">${_pl.length}</td></tr>`;
  if (_sb.length)
    html += `<tr><td class="muted">Substations</td><td class="v">${_sb.length}</td></tr>`;
  if (_totalMW) html += `<tr><td class="muted">Gross MW</td><td class="v">${_totalMW} MW</td></tr>`;
  if (_conflicted)
    html += `<tr><td class="muted" style="color:var(--red)">&#9888; Conflicts</td><td class="v" style="color:var(--red)">${_conflicted} building${_conflicted !== 1 ? 's' : ''}</td></tr>`;
  else if (_pl.length)
    html += `<tr><td class="muted" style="color:var(--grn)">&#10003; Conflicts</td><td class="v" style="color:var(--grn)">None detected</td></tr>`;
  // Per-building conflict summary
  for (const pl of _pl) {
    const _dot = pl.conflict
      ? '<span style="color:var(--red)">&#9888;</span>'
      : '<span style="color:var(--grn)">&#10003;</span>';
    const _detail =
      pl.conflict && pl.cReasons.length
        ? ` — ${pl.cReasons[0].substring(0, 60)}${pl.cReasons[0].length > 60 ? '…' : ''}`
        : pl.conflict
          ? ' — conflict (no reasons recorded)'
          : '';
    html += `<tr><td class="muted">${esc(pl.label)}</td><td class="v" style="font-size:8.5px">${_dot}${_detail}</td></tr>`;
  }
  html += '</table></div>';

  const allConflicts = [];
  let totalAcDC = 0;

  // Site boundary vars
  const _pbLayers = S.layers
    ? S.layers.filter((l) => l.type === 'project_boundary' && l.visible && l.polys.length)
    : [];
  let _buildableAc = null;
  try {
    _buildableAc = cachedBuildableAc();
  } catch (e) {
    console.warn('buildableAc error:', e);
  }
  const _grossAc =
    _pbLayers.length && S.scale
      ? _pbLayers
          .flatMap((l) => l.polys)
          .reduce(
            (s, poly) =>
              s +
              Math.abs(
                poly.reduce((a, p, i, ar) => {
                  const n = ar[(i + 1) % ar.length];
                  return a + (p.x * n.y - n.x * p.y);
                }, 0) / 2,
              ) /
                (S.scale * S.scale * 43560),
            0,
          )
      : null;

  // DC phase summaries
  // Site overview card (property line + buildable)
  if (_pbLayers.length || _buildableAc || _grossAc) {
    html += `<div class="res-section"><div class="res-hdr"><div class="res-dot" style="background:#22C55E"></div><div class="res-label">Site Boundary &amp; Buildable Area</div></div>
    <table class="res-table">
      ${_grossAc ? `<tr><td class="muted">Gross Parcel Area</td><td class="v">${_grossAc.toFixed(2)} ac</td></tr>` : ''}
      ${_buildableAc ? `<tr><td class="muted">Buildable Area <span class="muted" style="font-size:8px">(within setbacks, excl. constraints)</span></td><td class="v">${(_buildableAc || 0).toFixed(2)} ac</td></tr>` : ''}
      ${_grossAc && _buildableAc ? `<tr><td class="muted">Constraint Coverage</td><td class="v">${((1 - _buildableAc / _grossAc) * 100).toFixed(1)}%</td></tr>` : ''}
      ${!S.scale ? `<tr><td colspan="2" style="color:var(--ylw);font-size:8px">&#9888; Set scale to compute acreage</td></tr>` : ''}
    </table></div>`;
  }

  for (const ph of S.phases) {
    try {
      const placed = S.placements.filter((p) => p.phaseId === ph.id);
      if (!placed.length) continue;
      const { itLoad, halls, nDCs, dcList } = phaseCalc(ph);
      // Total acres = sum of each placed building's actual footprint
      let phaseAc = 0;
      if (S.scale)
        placed.forEach((pl) => {
          phaseAc += ((pl.siteWFt || 0) * (pl.siteLFt || 0)) / 43560;
        });
      totalAcDC += phaseAc;
      const conflicts = placed.filter((p) => p.conflict).length;
      if (conflicts)
        allConflicts.push(
          ...placed
            .filter((p) => p.conflict)
            .flatMap((p) => p.cReasons.map((r) => ({ label: p.label, r, type: 'dc' }))),
        );
      placed.forEach((p) =>
        (p.sbWarnings || []).forEach((w) =>
          allConflicts.push({ label: p.label, r: w, type: 'setback' }),
        ),
      );
      // Per-DC breakdown for results (show if halls vary)
      const hallCounts = [...new Set(dcList.map((d) => d.dh))].sort((a, b) => b - a);
      const hallSummary =
        hallCounts.length === 1
          ? `${hallCounts[0]} halls x${nDCs}`
          : dcList.map((d) => d.dh).join('+') + ' halls';
      const d0 = dcList[0];
      html += `<div id="res-phases"></div>`;
      html += `<div class="res-section" id="res-conflicts"><div class="res-hdr"><div class="res-dot" style="background:${ph.color}"></div><div class="res-label">${esc(ph.label)}</div>${conflicts ? `<span style="color:var(--red);font-size:9px;margin-left:auto">${conflicts} CONFLICT${conflicts > 1 ? 'S' : ''}</span>` : ''}</div>
    <table class="res-table">
      <tr><td class="muted">Gross MW</td><td class="v">${ph.grossMW} MW</td></tr>
      <tr><td class="muted">IT Load</td><td class="v">${itLoad.toFixed(1)} MW</td></tr>
      <tr><td class="muted">XPU / Template</td><td class="v" style="font-size:9px">${XPUS.find((x) => x.id === ph.xpuId)?.id || ph.xpuId} / ${ph.template}</td></tr>
      <tr><td class="muted">DCs placed</td><td class="v">${placed.length} of ${nDCs}</td></tr>
      <tr><td class="muted">Hall distribution</td><td class="v">${hallSummary}</td></tr>
      <tr><td class="muted">DC footprint (max)</td><td class="v" style="font-size:9px">${d0?.dims ? d0.dims.dcW + 'x' + d0.dims.dcL + ' ft' : '--'}</td></tr>
      <tr><td class="muted">Site footprint (max)</td><td class="v" style="font-size:9px">${d0?.site ? d0.site.sw + 'x' + d0.site.sl + ' ft' : '--'}</td></tr>
      <tr><td class="muted">Total phase acres</td><td class="v">${S.scale ? phaseAc.toFixed(2) : '--'}</td></tr>
    </table></div>`;
    } catch (e) {
      console.warn('results phase error:', ph?.label, e);
    }
  }

  // Substation summaries (MPG §5)
  if (S.substations.length) {
    html += `<div id="res-subs" class="divider"></div>`;
    let totalAcSub = 0;
    for (const sub of S.substations) {
      const conflicts = sub.conflict ? 1 : 0;
      if (conflicts)
        allConflicts.push({ label: sub.label, r: sub.cReasons[0] || 'conflict', type: 'sub' });
      (sub.sbWarnings || []).forEach((w) =>
        allConflicts.push({ label: sub.label, r: w, type: 'setback' }),
      );
      const acSub = S.scale ? (sub.wFt * sub.hFt) / (S.scale * S.scale) / 43560 : 0;
      totalAcSub += acSub;

      // MV summary + collapsible per-DC detail
      let mvSummaryRows = '',
        mvTotalAFt = 0,
        mvTotalBFt = 0,
        mvDCCount = 0;
      if (S.mvRoutes.length && S.scale) {
        const subRoutes = S.mvRoutes.filter((r) => r.subId === sub.id);
        const dcLabels = [...new Set(subRoutes.map((r) => r.dcLabel))];
        mvDCCount = dcLabels.length;
        dcLabels.forEach((lbl) => {
          const legs = subRoutes.filter((r) => r.dcLabel === lbl);
          const aRoute = legs.find((r) => r.leg === 'A'),
            bRoute = legs.find((r) => r.leg === 'B');
          const aFt = aRoute ? Math.round(pathLen(aRoute.segs) / S.scale) : 0;
          const bFt = bRoute ? Math.round(pathLen(bRoute.segs) / S.scale) : 0;
          mvTotalAFt += aFt;
          mvTotalBFt += bFt;
          const aTier =
            aFt <= MV_PRECAST_FT
              ? 'PRECAST'
              : aFt <= MV_CIP_FT
                ? 'CIP'
                : aFt <= MV_THRESHOLD_FT
                  ? 'CIP+'
                  : 'SAT';
          const bTier =
            bFt <= MV_PRECAST_FT
              ? 'PRECAST'
              : bFt <= MV_CIP_FT
                ? 'CIP'
                : bFt <= MV_THRESHOLD_FT
                  ? 'CIP+'
                  : 'SAT';
          const aCol =
            aFt <= MV_PRECAST_FT
              ? 'var(--grn)'
              : aFt <= MV_CIP_FT
                ? 'var(--ylw)'
                : aFt <= MV_THRESHOLD_FT
                  ? '#E8683A'
                  : 'var(--red)';
          const bCol =
            bFt <= MV_PRECAST_FT
              ? '#DC2626'
              : bFt <= MV_CIP_FT
                ? 'var(--ylw)'
                : bFt <= MV_THRESHOLD_FT
                  ? '#E8683A'
                  : 'var(--red)';
          if (aFt > MV_THRESHOLD_FT)
            allConflicts.push({
              label: sub.label,
              r: `MV-A to ${lbl} ${aFt.toLocaleString()} ft → satellite sub`,
              type: 'mv',
            });
          if (bFt > MV_THRESHOLD_FT)
            allConflicts.push({
              label: sub.label,
              r: `MV-B to ${lbl} ${bFt.toLocaleString()} ft → satellite sub`,
              type: 'mv',
            });
          // Build collapsible detail for this DC
          const uid = `mvd-${sub.id}-${lbl.replace(/[^a-z0-9]/gi, '_')}`;
          const crossRows = legs
            .flatMap((rt) =>
              (rt.crossings || []).map((cx) => {
                allConflicts.push({
                  label: `${lbl} MV-${rt.leg}`,
                  r: `Crosses ${cx.name}: ${cx.lever.split('(')[0].trim()}`,
                  type: 'mv-crossing',
                });
                return `<div style="padding:3px 0 3px 10px;color:var(--ylw);font-size:9px">&#9888; MV-${rt.leg} crosses <b>${esc(cx.name)}</b><div style="padding:1px 0 2px 10px;color:var(--txt2);font-size:8.5px;line-height:1.4">${esc(cx.lever)}</div></div>`;
              }),
            )
            .join('');
          // Levers for long runs
          const aLever =
            aFt > MV_THRESHOLD_FT
              ? `<div style="padding:2px 0 2px 10px;font-size:8.5px;color:#E8683A;line-height:1.4">&#10149; Satellite substation at midpoint reduces run to ~${Math.round(aFt / 2).toLocaleString()} ft — evaluate vs. HV cable cost</div>`
              : aFt > MV_CIP_FT
                ? `<div style="padding:2px 0 2px 10px;font-size:8.5px;color:var(--ylw);line-height:1.4">&#10149; CIP+ range — evaluate satellite sub threshold</div>`
                : '';
          const bLever =
            bFt > MV_THRESHOLD_FT
              ? `<div style="padding:2px 0 2px 10px;font-size:8.5px;color:#E8683A;line-height:1.4">&#10149; Satellite substation at midpoint reduces run to ~${Math.round(bFt / 2).toLocaleString()} ft</div>`
              : bFt > MV_CIP_FT
                ? `<div style="padding:2px 0 2px 10px;font-size:8.5px;color:var(--ylw);line-height:1.4">&#10149; CIP+ range — evaluate satellite sub threshold</div>`
                : '';
          // Levers for constraint crossings — show outside collapsed row
          const inlineLevers = legs
            .flatMap((rt) =>
              (rt.crossings || []).map(
                (cx) =>
                  `<div style="padding:2px 0 2px 10px;font-size:8.5px;color:var(--ylw);line-height:1.4">&#9888; MV-${rt.leg} &times; ${esc(cx.name)}: ${esc(cx.lever)}</div>`,
              ),
            )
            .join('');
          mvSummaryRows += `<tr>
            <td class="muted" style="font-weight:700">${esc(lbl)}</td>
            <td class="vs" style="font-size:9px">
              <div><span style="color:#1D4ED8;font-weight:700">A</span> ${aFt.toLocaleString()} ft <span style="color:${aCol}">${aTier}</span></div>
              <div><span style="color:#DC2626;font-weight:700">B</span> ${bFt.toLocaleString()} ft <span style="color:${bCol}">${bTier}</span></div>
            </td>
          </tr>
          ${aLever || bLever || inlineLevers ? `<tr><td colspan="2" style="padding:0 4px 6px 4px">${aLever}${bLever}${inlineLevers}</td></tr>` : ''}`;
        });
      } else if (S.scale) {
        const subCx = sub.x + sub.pw / 2,
          subCy = sub.y + sub.ph / 2;
        mvSummaryRows = sub.servesDCLabels
          .map((lbl) => {
            const dc = S.placements.find((p) => p.label === lbl);
            if (!dc) return '';
            const distFt = Math.round(
              Math.hypot(dc.x + dc.pw / 2 - subCx, dc.y + dc.ph / 2 - subCy) / S.scale,
            );
            const over = distFt > MV_THRESHOLD_FT;
            if (over)
              allConflicts.push({ label: sub.label, r: `MV to ${lbl} ${distFt} ft`, type: 'mv' });
            return `<tr><td class="muted">${esc(lbl)}</td><td class="vs" style="color:${over ? 'var(--red)' : 'var(--txt)'}">${distFt.toLocaleString()} ft${over ? ' ⚠' : ''}</td></tr>`;
          })
          .join('');
      }
      const mvTotalRow =
        S.mvRoutes.length && S.scale && mvDCCount
          ? `<tr><td class="muted" style="font-weight:700">MV Total</td><td class="vs" style="font-size:9px">
          <span style="color:#1D4ED8">A ${mvTotalAFt.toLocaleString()} ft</span> &nbsp;
          <span style="color:#DC2626">B ${mvTotalBFt.toLocaleString()} ft</span> &nbsp;· ${mvDCCount} DC${mvDCCount !== 1 ? 's' : ''}
         </td></tr><tr><td colspan="2" style="font-size:8.5px;color:var(--txt2);padding:1px 4px 4px 4px">Click a row to expand detail</td></tr>`
          : '';

      html += `<div class="res-section"><div class="res-hdr"><div class="res-dot" style="background:${SUB_COLOR}"></div><div class="res-label" style="color:var(--sub)">${esc(sub.label)}</div>${conflicts ? `<span style="color:var(--red);font-size:9px;margin-left:auto">CONFLICT</span>` : ''}</div>
      <table class="res-table">
        <tr><td class="muted">Equipment</td><td class="vs">${sub.voltage} kV ${sub.topology || 'AIS'}${sub.topology === 'GIS' ? ' <span style="color:#16A34A;font-size:9px">(~80% footprint reduction vs AIS)</span>' : ''}</td></tr>
        <tr><td class="muted">Buildings served</td><td class="vs">${sub.buildingCount}</td></tr>
        <tr><td class="muted">Footprint</td><td class="vs">${sub.wFt}x${sub.hFt} ft</td></tr>
        <tr><td class="muted">Acres</td><td class="vs">${S.scale ? acSub.toFixed(2) : '--'}</td></tr>
        <tr><td class="muted">Serves DCs</td><td class="vs" style="font-size:9px">${sub.servesDCLabels.join(', ')}</td></tr>
        ${mvTotalRow}${mvSummaryRows}
      </table></div>`;
    }

    // Cut/Fill summary
    if (S.scale && S.placements.length && !_topoGrid) {
      html += `<div class="divider"></div>
      <div class="res-section"><div class="res-hdr"><div class="res-label" style="color:var(--acc)">&#9964; Cut / Fill Estimate</div></div>
      <p style="font-size:9px;color:var(--txt2);padding:4px 0">Add spot elevations or draw contour lines in <b>Topography &amp; Grading</b> to enable cut/fill estimates in cubic yards.</p></div>`;
    }
    if (_topoGrid && S.scale && S.placements.length) {
      const { cut: sCut, fill: sFill, pond: sPond } = _getSlopeRatios();
      const allCF = S.placements
        .map((pl) => {
          const cf = calcCutFill(pl);
          if (!cf) return null;
          return {
            label: pl.label,
            ffe: cf.ffe,
            cut: cf.cutCY,
            fill: cf.fillCY,
            padCut: cf.padCutCY,
            padFill: cf.padFillCY,
            collarCut: cf.collarCutCY,
            collarFill: cf.collarFillCY,
            avgCut: cf.avgCutFt,
            avgFill: cf.avgFillFt,
          };
        })
        .filter(Boolean);
      // Also compute cut/fill for substations
      const allSubCF = S.substations
        .map((sub) => {
          const cf = calcCutFill({ x: sub.x, y: sub.y, pw: sub.pw, ph: sub.ph, _ffe: null });
          if (!cf) return null;
          return {
            label: sub.label,
            ffe: cf.ffe,
            cut: cf.cutCY,
            fill: cf.fillCY,
            padCut: cf.padCutCY,
            padFill: cf.padFillCY,
            collarCut: cf.collarCutCY,
            collarFill: cf.collarFillCY,
          };
        })
        .filter(Boolean);
      const combined = [...allCF, ...allSubCF];
      if (combined.length) {
        const totCut = combined.reduce((s, r) => s + r.cut, 0);
        const totFill = combined.reduce((s, r) => s + r.fill, 0);
        const totPadCut = combined.reduce((s, r) => s + (r.padCut || 0), 0);
        const totPadFill = combined.reduce((s, r) => s + (r.padFill || 0), 0);
        const totCollarCut = combined.reduce((s, r) => s + (r.collarCut || 0), 0);
        const totCollarFill = combined.reduce((s, r) => s + (r.collarFill || 0), 0);
        const pondDepth = parseFloat(document.getElementById('pond-depth')?.value) || 6;
        const pondCutCY = S.ponds.reduce((s, p) => s + pondExcavCY(p, pondDepth), 0);
        const net = totCut + pondCutCY - totFill;
        const nContour = _allContourLines.length;
        html += `<div class="divider"></div>
        <div class="res-section"><div class="res-hdr"><div class="res-label" style="color:var(--acc)">&#9964; Cut / Fill Estimate</div></div>
        <p style="font-size:8.5px;color:var(--txt2);padding:0 0 5px 0">
          ${S.elevPts.length} spot elev${S.elevPts.length !== 1 ? 's' : ''} + ${nContour} contour${nContour !== 1 ? 's' : ''} &nbsp;·&nbsp;
          Pad: ${sCut}:1 cut / ${sFill}:1 fill &nbsp;·&nbsp; Pond: ${sPond}:1 inner &nbsp;·&nbsp;
          Includes slope collar outside pad footprint
        </p>
        <table class="res-table">
          <tr>
            <td class="muted" style="font-weight:700">Total Cut</td>
            <td class="v">${totCut.toLocaleString()} cy</td>
            <td class="vs" style="font-size:8px;color:var(--txt2)">${totPadCut.toLocaleString()} pad + ${totCollarCut.toLocaleString()} collar</td>
          </tr>
          <tr>
            <td class="muted" style="font-weight:700">Total Fill</td>
            <td class="v">${totFill.toLocaleString()} cy</td>
            <td class="vs" style="font-size:8px;color:var(--txt2)">${totPadFill.toLocaleString()} pad + ${totCollarFill.toLocaleString()} collar</td>
          </tr>
          ${
            pondCutCY > 0
              ? `<tr>
            <td class="muted" style="font-weight:700">Pond Excavation</td>
            <td class="v" style="color:var(--grn)">+${pondCutCY.toLocaleString()} cy</td>
            <td class="vs" style="font-size:8px;color:var(--txt2)">${sPond}:1 inner · prismatoid</td>
          </tr>`
              : ''
          }
          <tr>
            <td class="muted" style="font-weight:700">Net ${net >= 0 ? 'Cut Surplus' : 'Fill Deficit'}</td>
            <td class="v" style="font-weight:700;color:${net >= 0 ? 'var(--grn)' : 'var(--red)'}">${Math.abs(net).toLocaleString()} cy</td>
            <td class="vs" style="font-size:8px;color:var(--txt2)">${net >= 0 ? 'export' : 'import'}</td>
          </tr>
        </table>
        <table class="res-table" style="margin-top:5px">
          <tr>
            <td class="muted" style="font-weight:700">Element</td>
            <td class="muted">FFE (ft)</td>
            <td class="muted">Avg Δ (ft)</td>
            <td class="muted">Cut cy</td>
            <td class="muted">Fill cy</td>
          </tr>
          ${combined
            .map(
              (r) => `<tr>
            <td class="muted">${esc(r.label)}</td>
            <td class="vs">${r.ffe != null ? r.ffe.toFixed(1) : '—'}</td>
            <td class="vs" style="font-size:8px">${r.avgCut ? '-' + r.avgCut + ' / ' : '+'}${r.avgFill || '0'} ft</td>
            <td class="vs">${r.cut.toLocaleString()}</td>
            <td class="vs">${r.fill.toLocaleString()}</td>
          </tr>`,
            )
            .join('')}
        </table>
        <p style="font-size:8px;color:var(--txt2);margin-top:4px;line-height:1.5">
          Collar = trapezoidal prism formula around pad perimeter at ${sFill}:1 fill / ${sCut}:1 cut &nbsp;·&nbsp;
          Adjust slope ratios in Topography &amp; Grading if retaining walls reduce collar.
          Confirm with licensed civil EOR before earthwork budget.
        </p>
        </div>`;
      }
    }

    // Pond Excavation — standalone, always visible when ponds placed
    if (S.scale && S.ponds.length) {
      const pdD = parseFloat(document.getElementById('pond-depth')?.value) || 6;
      const totalPAc = S.ponds.reduce((s, p) => s + p.acFt, 0);
      const totalPCY = S.ponds.reduce((s, p) => s + pondExcavCY(p, pdD), 0);
      const pondRows =
        S.ponds.length > 1
          ? S.ponds
              .map((p) => {
                const cy = pondExcavCY(p, pdD);
                const Z = 3,
                  tL = p.lFt || 1,
                  tW = p.wFt || 1;
                const bL = Math.max(0, tL - 6 * pdD),
                  bW = Math.max(0, tW - 6 * pdD);
                return `<tr><td class="muted" style="font-size:8.5px">${esc(p.id)} (${p.acFt.toFixed(2)} ac)</td><td class="vs" style="font-size:8.5px">${tL}×${tW} / ${bL}×${bW} ft</td><td class="vs" style="font-size:8.5px">${cy.toLocaleString()} cy</td></tr>`;
              })
              .join('')
          : '';
      html += `<div class="divider"></div>
      <div class="res-section">
        <div class="res-hdr"><div class="res-label" style="color:var(--acc)">&#9646; Pond Excavation Estimate</div></div>
        <p style="font-size:9px;color:var(--txt2);padding:0 0 5px">
          3:1 side slopes &middot; prismatoid formula &middot; ${pdD} ft avg depth.
          Wet retention: 3-4 ft permanent pool + 2-4 ft detention = <b>6 ft typical</b> (NRCS TR-55).
          At 3:1 slopes, bottom dims = top &minus; 6D per side.
        </p>
        <table class="res-table">
          <tr><td class="muted">Total pond area</td><td class="v">${totalPAc.toFixed(2)} ac</td></tr>
          <tr><td class="muted">Avg depth</td><td class="v">${pdD} ft &middot; 3:1 side slopes</td></tr>
          <tr><td class="muted" style="font-weight:700;color:var(--grn)">Total excavation</td><td class="v" style="color:var(--grn);font-weight:700">${totalPCY.toLocaleString()} cy</td></tr>
        </table>
        ${
          pondRows
            ? `<table class="res-table" style="margin-top:5px">
          <tr><td class="muted">Pond</td><td class="muted">Top / Bottom (ft)</td><td class="muted">cy</td></tr>
          ${pondRows}</table>`
            : ''
        }
        <p style="font-size:8.5px;color:var(--txt2);margin-top:4px">
          Pond cut is a credit against fill — clay subgrades may not be usable as structural fill (confirm with geotech).
          Adjust depth in Infrastructure section.
        </p>
      </div>`;
    }

    // Campus total
    if (S.scale) {
      const totalAc =
        totalAcDC +
        (S.scale
          ? S.substations.reduce(
              (s, sub) => s + (sub.wFt * sub.hFt) / (S.scale * S.scale) / 43560,
              0,
            )
          : 0);
      html += `<div class="divider"></div><table class="res-table"><tr><td class="muted" style="font-weight:700">Total campus footprint</td><td class="v">${totalAc.toFixed(2)} ac</td></tr></table>`;
    }
  }

  // Warnings per MPG
  // ── Cut/Fill Estimate (MPG §4 / contour crossings) ─────────────────────────
  // For each DC and substation, count contour line crossings and estimate cut/fill volume.
  // Requires contour layers to be labeled with elevation (rename layer to e.g. "520").
  const contourLayers = S.layers.filter(
    (l) => l.visible && l.type === 'contour' && l.centerlines?.length > 0,
  );
  if (contourLayers.length >= 2 && S.scale) {
    // Sort contour layers by elevation (layer name → number)
    const elevLayers = contourLayers
      .map((l) => ({ ly: l, elev: parseFloat(l.name) }))
      .filter((e) => !isNaN(e.elev))
      .sort((a, b) => a.elev - b.elev);

    if (elevLayers.length >= 2) {
      const interval = elevLayers[1].elev - elevLayers[0].elev; // typical contour interval
      const ftPerPx = S.scale ? 1 / S.scale : 1;
      let cfHtml =
        '<div class="res-section"><div class="res-hdr" style="color:var(--acc)">Cut/Fill Estimate</div>';
      cfHtml += `<div style="color:var(--txt2);font-size:9px;padding:0 0 5px 8px">Contour interval: ${interval} ft. Based on ${elevLayers.length} labeled elevation lines.<br>Method: avg-end-area per contour bay.</div>`;
      cfHtml += '<table class="res-table">';

      const allStructs = [
        ...S.placements.map((pl) => ({ label: pl.label, x: pl.x, y: pl.y, w: pl.pw, h: pl.ph })),
        ...S.substations.map((s) => ({ label: s.label, x: s.x, y: s.y, w: s.pw, h: s.ph })),
      ];

      for (const st of allStructs) {
        // Count how many contour lines from each elevation layer cross this rect
        let crossings = 0;
        for (const { ly } of elevLayers) {
          for (const cl of ly.centerlines) {
            if (polylineCrossesRect(cl, st.x, st.y, st.w, st.h)) crossings++;
          }
        }
        if (crossings === 0) continue;
        // Area in sq ft
        const areaFt2 = st.w * st.h * (ftPerPx * ftPerPx);
        // Avg-end-area: each contour bay contributes ~(interval * areaFt2) / 27 CY
        // This is a rough estimate -- actual grading design needed
        const cutFillCY = Math.round((crossings * interval * areaFt2) / 2 / 27);
        cfHtml += `<tr><td class="muted">${st.label}</td><td class="vs">${crossings} contours &rarr; ~${cutFillCY.toLocaleString()} CY</td></tr>`;
      }
      cfHtml += '</table>';
      cfHtml +=
        '<div style="color:var(--txt2);font-size:9px;padding:3px 8px 0">Label contour layers with elevation values (rename in Layers panel) to enable this estimate. Result is order-of-magnitude only.</div>';
      cfHtml += '</div>';
      html += cfHtml;
    }
  } else if (contourLayers.length > 0 && S.scale) {
    // Contour layers exist but not labeled
    html += `<div class="res-section"><div class="res-hdr" style="color:var(--acc)">Cut/Fill</div><div style="color:var(--txt2);font-size:9px;padding:4px 8px">Rename contour layers to elevation values (e.g. "520", "530") in the Layers panel to enable cut/fill estimates in cubic yards.</div></div>`;
  }

  // Pond and laydown conflicts
  for (const p of S.ponds) {
    if (p.conflict)
      for (const r of p.cReasons) allConflicts.push({ label: 'POND', r, type: 'pond' });
  }
  for (const ld of S.laydowns) {
    if (ld.conflict)
      for (const r of ld.cReasons)
        allConflicts.push({ label: `LAYDOWN ${ld.phLabel}`, r, type: 'laydown' });
  }

  const dcConf = allConflicts.filter((c) => c.type === 'dc');
  const subConf = allConflicts.filter((c) => c.type === 'sub');
  const mvConf = allConflicts.filter((c) => c.type === 'mv');
  const sbWarn = allConflicts.filter((c) => c.type === 'setback');

  // Always show setback status — critical MPG §3 requirement
  const hasPB = S.layers.some(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
  );
  if (S.placements.length || S.substations.length) {
    html += `<div class="divider"></div>`;
    if (!hasPB) {
      html += `<div class="res-section" id="res-setbacks"><div class="res-hdr"><div class="res-label" style="color:var(--ylw)">&#9888;  Security Setback — 120 ft</div></div>
      <p style="font-size:9px;color:var(--txt2);padding:4px 0">No <b>Project Boundary</b> layer drawn — cannot verify the 120 ft setback from property line to mechanical/electrical yards.<br><br>
      Draw a <b>Property Line</b> constraint layer (pick from the dropdown) tracing the parcel boundary to enable this check.
      The 120 ft setback (TVRA-driven) is measured from the property line to the outer edge of the chiller/gen yard — not the DC building face.</p></div>`;
    } else if (sbWarn.length) {
      html += `<div class="res-section"><div class="res-hdr"><div class="res-label" style="color:#F0B400">⚠  Security Setback Violations</div></div>`;
      html += `<p style="font-size:9px;color:var(--txt2);padding:0 0 4px">120 ft minimum from property line to mechanical/electrical yards (chiller yard, gen yard).  / TVRA requirement. Measured from outer site footprint edge to property line.</p>`;
      for (const c of sbWarn)
        html += `<div class="warn-item" style="border-color:#F0B40033;color:#F0B400"><b>${esc(c.label)}:</b> ${esc(c.r)}</div>`;
      html += `</div>`;
    } else {
      html += `<div class="res-section"><div class="res-hdr"><div class="res-label" style="color:var(--grn)">&#10003;  Security Setback — 120 ft</div></div>
      <p style="font-size:9px;color:var(--txt2);padding:4px 0">All placements clear the 120 ft security setback from project boundary to outer mechanical/electrical yard edge.</p></div>`;
    }
  }
  if (allConflicts.length) {
    html += `<div class="warn-section">`;
    if (sbWarn.length) {
      /* already shown above */
    }
    if (dcConf.length) {
      html += `<div class="res-hdr"><div class="res-dot" style="background:#DC2626"></div><div class="res-label">DC Constraint Conflicts (${dcConf.length})</div></div>`;
      // Group by building label
      const byLabel = {};
      for (const c of dcConf) {
        if (!byLabel[c.label]) byLabel[c.label] = [];
        byLabel[c.label].push(c);
      }
      for (const [lbl, reasons] of Object.entries(byLabel)) {
        const pl = S.placements.find((p) => p.label === lbl);
        html += `<div class="warn-item" style="padding:0"><div style="padding:4px 8px;font-weight:700;border-bottom:1px solid rgba(220,38,38,0.15)">${esc(lbl)}</div>`;
        // Basic conflict reasons
        for (const c of reasons)
          html += `<div style="padding:3px 8px 3px 14px;font-size:9px">&#8594; ${esc(c.r)}</div>`;
        // MPG levers from cDetails
        if (pl && pl.cDetails && pl.cDetails.length) {
          const seen = new Set();
          for (const d of pl.cDetails) {
            if (seen.has(d.name)) continue;
            seen.add(d.name);
            const mpg = d.meta;
            const phaseFlag = d.phase1
              ? `<span style="color:var(--red);font-weight:700">⚡ PHASE 1 CRITICAL PATH</span><br>`
              : '';
            const overrideFlag = d.overridden
              ? `<span style="color:var(--ylw)">⚠ Override active — G key</span><br>`
              : '';
            const imp = CONSTRAINT_IMPACT[d.type] || {};
            html += `<div style="margin:4px 8px 4px 12px;padding:5px 8px;background:rgba(220,38,38,0.06);border-left:2px solid var(--red);border-radius:0 3px 3px 0;font-size:8.5px;line-height:1.75">
              ${phaseFlag}${overrideFlag}
              <b>Trigger:</b> ${esc(mpg.trigger)}<br>
              <b>Design lever:</b> ${getMPGLevers(d.type)}<br>
              ${imp.cost ? `<span style="color:#92400E"><b>Cost exposure:</b> ${esc(imp.cost)}</span><br>` : ''}
              ${imp.schedule ? `<span style="color:#1E40AF"><b>Schedule:</b> ${esc(imp.schedule)}</span><br>` : ''}
              ${imp.insurance ? `<span style="color:#065F46"><b>FM Global / Insurance:</b> ${esc(imp.insurance)}</span><br>` : ''}
            </div>`;
          }
        }
        html += `</div>`;
      }
    }
    if (subConf.length) {
      html += `<div class="res-hdr"><div class="res-dot" style="background:#F59E0B"></div><div class="res-label">Substation Conflicts</div></div>`;
      for (const c of subConf)
        html += `<div class="warn-item"><b>${esc(c.label)}:</b> ${esc(c.r)}</div>`;
    }
    if (mvConf.length) {
      html += `<div class="res-hdr"><div class="res-dot" style="background:#7C3AED"></div><div class="res-label">MV Distance Flags</div></div>`;
      for (const c of mvConf)
        html += `<div class="info-item"><b>${esc(c.label)}:</b> ${esc(c.r)}<br><span style="color:var(--txt2)">Design Lever: HV satellite substations</span></div>`;
    }
    html += `</div>`;
  }

  // Show constraints that are mapped but NOT causing impacts — affirm permit-free
  const constraintLayersAll = (S.layers || []).filter(
    (l) =>
      l.visible &&
      l.type !== 'project_boundary' &&
      l.type !== 'contour' &&
      l.type !== 'dimension' &&
      (l.polys || []).length > 0,
  );
  if (constraintLayersAll.length) {
    const _impactedIds = _impactedConstraintTypes();
    const clearLayers = constraintLayersAll.filter((l) => !_impactedIds.has(l.id));
    if (clearLayers.length) {
      html += `<div class="res-section" style="border-top:1px solid var(--bdr);margin-top:8px">
        <div class="res-hdr"><div class="res-label" style="color:var(--grn)">&#10003; Mapped, Not Crossed — No Permit Required</div></div>
        ${clearLayers
          .map(
            (
              l,
            ) => `<div style="display:flex;align-items:center;gap:6px;padding:3px 0;font-size:9px;color:var(--txt2)">
          <span style="width:8px;height:8px;border-radius:2px;flex-shrink:0;background:${l.color || TYPES[l.type]?.color || '#888'}"></span>
          <span>${esc(l.name)}</span>
          <span style="color:var(--grn);margin-left:auto">no impact</span>
        </div>`,
          )
          .join('')}
        <p style="font-size:8.5px;color:var(--txt2);margin-top:5px;line-height:1.5">These constraints are mapped on the site but no placed element crosses or overlaps them. No permit process is triggered as long as the current layout holds.</p>
      </div>`;
    }
  }
  // ── Generator Noise Buffer check ─────────────────────────────────────────
  if (S.placements.length > 0) {
    const _phases = S.phases || [];
    let _totalGens = 0,
      _genKW = 0;
    for (const ph of _phases) {
      const phPlaced = S.placements.filter((p) => p.phaseId === ph.id);
      for (const pl of phPlaced) {
        const tmpl = pl.template || 'Model T';
        const halls = pl.halls || 4;
        const genPerHall = eqGet(tmpl, 'genCount') || 2;
        const kw = eqGet(tmpl, 'genKW') || 1000;
        _totalGens += halls * genPerHall;
        _genKW = kw; // use last value (all same template typically)
      }
    }
    if (_totalGens > 0) {
      const _dayLim = S._noiseDayDBA || 65;
      const _ngtLim = S._noiseNightDBA || 55;
      const _sbGen = S._sbGen || parseFloat(document.getElementById('sb-gen')?.value) || 60;
      const _enc = S._genEnclosure || 'open';
      const _day = calcGenNoiseBuf(_totalGens, _genKW, _dayLim, _enc);
      const _ngt = calcGenNoiseBuf(_totalGens, _genKW, _ngtLim, _enc);
      const _worst = Math.max(_day.bufFt, _ngt.bufFt);
      const _excDay = _sbGen < _day.bufFt;
      const _excNgt = _sbGen < _ngt.bufFt;
      const _anyVio = _excDay || _excNgt;
      const _color = _anyVio ? 'var(--red)' : 'var(--grn)';
      const _icon = _anyVio ? '&#9888;' : '&#10003;';
      html += `<div class="res-section" style="border-top:1px solid var(--bdr);margin-top:8px">
        <div class="res-hdr">
          <div class="res-label" style="color:${_color}">${_icon} Generator Noise Buffer (${_totalGens} units)</div>
        </div>
        <table class="res-table" style="margin-top:4px">
          <tr>
            <td class="muted">Source level</td>
            <td class="v">${_day.singleDBA} dB(A) / unit</td>
            <td class="vs">${_enc === 'attenuated' ? 'Attenuated encl.' : _enc === 'super_silent' ? 'Super-silent encl.' : 'Open / steel encl.'} @ 7 m</td>
          </tr>
          <tr>
            <td class="muted">Fleet combined</td>
            <td class="v">${_day.fleetDBA} dB(A)</td>
            <td class="vs">${_totalGens} gen${_totalGens !== 1 ? 's' : ''} @ 7 m</td>
          </tr>
          <tr>
            <td class="muted" style="color:${_excDay ? 'var(--red)' : 'var(--txt2)'}">Buffer — day (${_dayLim} dBA)</td>
            <td class="v" style="color:${_excDay ? 'var(--red)' : 'var(--grn)'}">${_day.bufFt} ft</td>
            <td class="vs" style="color:${_excDay ? 'var(--red)' : 'var(--txt2)'}">${_excDay ? 'Gen setback ' + Math.round(_sbGen) + 'ft < required' : 'Clears @ ' + Math.round(_sbGen) + 'ft configured setback'}</td>
          </tr>
          <tr>
            <td class="muted" style="color:${_excNgt ? 'var(--red)' : 'var(--txt2)'}">Buffer — night (${_ngtLim} dBA)</td>
            <td class="v" style="color:${_excNgt ? 'var(--red)' : 'var(--grn)'}">${_ngt.bufFt} ft</td>
            <td class="vs" style="color:${_excNgt ? 'var(--red)' : 'var(--txt2)'}">${_excNgt ? 'Gen setback ' + Math.round(_sbGen) + 'ft < required' : 'Clears @ ' + Math.round(_sbGen) + 'ft configured setback'}</td>
          </tr>
        </table>
        <p style="font-size:7.5px;color:var(--txt2);margin-top:4px;line-height:1.5">
          Free-field point-source approximation (inverse-square law). Reflective surfaces add +3–6 dB. Many jurisdictions exempt emergency/standby generators from nighttime limits when runtime &lt;200 hrs/yr — confirm with local AHJ. Acoustical engineer review required for permitting.
          ${_anyVio ? '<br><b style="color:var(--red)">Action: increase generator setback or specify acoustically attenuated enclosures.</b>' : ''}
        </p>
      </div>`;
    }
  }

  // Fallback: if html is still empty but placements exist, show minimal content
  if (!html && S.placements.length) {
    const _ph = S.phases.find((p) => S.placements.some((pl) => pl.phaseId === p.id));
    html =
      '<div class="res-section"><div class="res-hdr"><div class="res-dot" style="background:var(--acc)"></div>' +
      '<div class="res-label">' +
      S.placements.length +
      ' building' +
      (S.placements.length !== 1 ? 's' : '') +
      ' placed</div></div>' +
      '<table class="res-table"><tr><td class="muted">Buildings</td><td class="v">' +
      S.placements.map((p) => p.label || 'DC').join(', ') +
      '</td></tr>' +
      (_ph
        ? '<tr><td class="muted">Phase</td><td class="v">' + (_ph.label || 'Phase 1') + '</td></tr>'
        : '') +
      '</table></div>';
  }
  // Direct render — guaranteed summary card first, detail below
  el.innerHTML = html;
}
function renderLayers() {
  const el = document.getElementById('layer-list');
  el.innerHTML = '';
  // Wind Rose layer row
  if (S.windDirDeg != null) {
    const dirs = [
      'N',
      'NNE',
      'NE',
      'ENE',
      'E',
      'ESE',
      'SE',
      'SSE',
      'S',
      'SSW',
      'SW',
      'WSW',
      'W',
      'WNW',
      'NW',
      'NNW',
    ];
    const dirLabel = dirs[Math.round(S.windDirDeg / 22.5) % 16] || '';
    const row = document.createElement('div');
    row.className = 'ly-item';
    row.style.cssText = 'background:rgba(37,99,235,0.05)';
    row.innerHTML = `<div class="ly-sw" style="background:#2563EB"></div>
      <div class="ly-info">
        <div class="ly-name">Wind Rose</div>
        <div class="ly-meta">${S.windDirDeg}&deg; from ${dirLabel} &bull; drag on canvas to reposition</div>
      </div>
      <button class="ico${S.showWindRose ? '' : ' dim'}" title="Toggle visibility"
        onclick="event.stopPropagation();S.showWindRose=!S.showWindRose;renderLayers();draw()">&#128065;</button>
      <button class="ico" title="Reset position to top-right"
        onclick="event.stopPropagation();S.windRosePos=null;draw()" style="font-size:9px">&#8634;</button>`;
    el.appendChild(row);
  }
  // Synthetic "Developable Area" toggle row
  if (S.envelope && S.envelope.length >= 3) {
    const areaPx2 = S.scale
      ? Math.abs(
          S.envelope.reduce((s, p, i, arr) => {
            const n = arr[(i + 1) % arr.length];
            return s + p.x * n.y - n.x * p.y;
          }, 0) / 2,
        )
      : 0;
    const grossAc = S.scale ? areaPx2 / (S.scale * S.scale * 43560) : 0;
    const nExcl = (S.envelopeConstraintExclusions || []).length;
    const netAc = nExcl ? _calcNetDevAcreage(S.envelope, S.envelopeConstraintExclusions) : grossAc;
    const acStr = S.scale ? ` — ${netAc.toFixed(1)} ac net` : '';
    const row = document.createElement('div');
    row.className = 'ly-item';
    row.style.cssText = 'background:rgba(20,160,80,0.06)';
    row.innerHTML = `<div class="ly-sw" style="background:#14A050"></div>
      <div class="ly-info">
        <div class="ly-name">Developable Area</div>
        <div class="ly-meta">envelope${acStr}${nExcl ? ` &bull; ${nExcl} excl.` : ''}</div>
      </div>
      <button class="ico${S.showDevArea ? '' : ' dim'}" title="Toggle visibility"
        onclick="event.stopPropagation();S.showDevArea=!S.showDevArea;renderLayers();draw()">&#128065;</button>
      <button class="ico danger" title="Clear dev area"
        onclick="event.stopPropagation();if(confirm('Clear developable area?')){clearEnvelope;}">&#215;</button>`;
    el.appendChild(row);
  }
  // Synthetic "Dimensions" toggle row
  if (S.dims && S.dims.length > 0) {
    const nD = S.dims.length;
    const row = document.createElement('div');
    row.className = 'ly-item';
    row.style.cssText = 'background:rgba(30,30,30,0.04)';
    row.innerHTML = `<div class="ly-sw" style="background:#333"></div>
      <div class="ly-info">
        <div class="ly-name">Dimensions</div>
        <div class="ly-meta">${nD} measurement${nD !== 1 ? 's' : ''}</div>
      </div>
      <button class="ico${S.showDims ? '' : ' dim'}" title="Toggle visibility"
        onclick="event.stopPropagation();S.showDims=!S.showDims;renderLayers();draw()">&#128065;</button>
      <button class="ico danger" title="Clear all dimensions"
        onclick="event.stopPropagation();if(confirm('Clear all dimensions?')){clearDims;}">&#215;</button>`;
    el.appendChild(row);
  }
  // Contour rows are now real layers — shown in main layer loop below
  if (!S.layers.length) {
    if (!(S.contourLines && S.contourLines.length))
      el.innerHTML = '<div class="empty-state">No constraint layers yet.</div>';
    return;
  }
  for (const ly of [...S.layers].reverse()) {
    const col = ly.color || TYPES[ly.type]?.color || '#888';
    const dm = TYPES[ly.type]?.dm || 'polygon';
    const dmL = { polygon: 'poly', corridor: 'corr', point_buffer: 'pt' }[dm] || 'poly';
    const dmC = { polygon: 'poly', corridor: 'corr', point_buffer: 'pt' }[dm] || 'poly';
    const isD = ly.id === S.activeLayerId && S.mode === 'draw()';
    const isE = ly.id === S.editLayerId;
    const nShapes = ly.polys.length + (ly.centerlines || []).length;
    const item = document.createElement('div');
    item.className = `ly-item${ly.id === S.selLayerId ? ' sel' : ''}${isD ? ' drawing' : ''}${isE ? ' editing' : ''}${ly.locked ? ' locked' : ''}`;
    item.dataset.lid = ly.id;
    item.draggable = true;
    item.ondragstart = (e) => {
      e.dataTransfer.setData('lid', ly.id);
      e.dataTransfer.effectAllowed = 'move';
      item.style.opacity = '0.5';
    };
    item.ondragend = () => {
      item.style.opacity = '';
      document.querySelectorAll('.ly-item').forEach((el) => el.classList.remove('drag-over'));
    };
    item.ondragover = (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      item.classList.add('drag-over');
    };
    item.ondragleave = () => item.classList.remove('drag-over');
    item.ondrop = (e) => {
      e.preventDefault();
      item.classList.remove('drag-over');
      _lyDrop(e.dataTransfer.getData('lid'), ly.id);
    };
    item.onclick = () => {
      S.selLayerId = ly.id;
      renderLayers();
    };
    item.innerHTML = `<div class="ly-sw" style="background:${col}"></div><div class="ly-info"><div class="ly-name" id="lname-${ly.id}" ondblclick="startRename(event,'${ly.id}')">${esc(ly.name)}</div><div class="ly-meta">${esc(TYPES[ly.type]?.label || ly.type)}&bull;${nShapes}<span class="dm-badge ${dmC}">${dmL}</span>${isE ? '<span style="color:var(--grn);font-weight:700;margin-left:4px">EDITING</span>' : ''}</div></div>
    <button class="ico${ly.visible ? '' : ' dim'}" title="Toggle visibility" onclick="event.stopPropagation();toggleVis('${ly.id}')">&#128065;</button>
    <button class="ico${isE ? ' active' : ''}" title="Edit vertices (drag handles)" style="color:${isE ? 'var(--grn)' : col}" onclick="event.stopPropagation();editLayer('${ly.id}')">&#9650;</button>
    <button class="ico" style="color:${col}" title="Add new shape" onclick="event.stopPropagation();activateDraw('${ly.id}')">&#9998;</button>
    <button class="ico${ly.locked ? ' active' : ''}" title="${ly.locked ? 'Unlock layer' : 'Lock layer — prevents edits'}" 
      onclick="event.stopPropagation();toggleLayerLock('${ly.id}')" style="color:${ly.locked ? '#B45309' : 'var(--txt2)'}" >&#128274;</button>
    <button class="ico danger" title="Delete layer" onclick="event.stopPropagation();${ly.locked ? "alert('Unlock layer before deleting')" : "deleteLayer('" + ly.id + "')"}" style="opacity:${ly.locked ? 0.35 : 1}">&#215;</button>`;
    el.appendChild(item);
    if (ly.type === 'project_boundary') {
      const sbRow = document.createElement('div');
      sbRow.style.cssText = 'padding:2px 6px 4px;border-top:1px solid var(--bdr)';
      sbRow.innerHTML =
        '<button class="btn" style="width:100%;font-size:8px;padding:2px 4px;background:rgba(245,158,11,0.08);border-color:#F59E0B;color:#92400E" onclick="S.selLayerId=\'' +
        ly.id +
        '\';openZoningSetbackDlg()">&#9645; Create Zoning Setback Layer&hellip;</button>';
      el.appendChild(sbRow);
    }
  }
}

function editLayer(id) {
  if (S.editLayerId === id) {
    S.editLayerId = null;
    S.selPolyInfo = null;
    S.dragPolyVtx = null;
    S.hovPolyVtx = null;
    cv.style.cursor = 'default';
    renderLayers();
    renderLayerEditProps();
    draw();
    return;
  }
  if (S.mode === 'draw()') cancelDraw();
  S.editLayerId = id;
  S.selLayerId = id;
  S.selPolyInfo = null;
  S.dragPolyVtx = null;
  S.hovPolyVtx = null;
  setMode('select');
  renderLayers();
  renderLayerEditProps();
  cv.style.cursor = 'crosshair';
  _flashBanner('EDIT MODE — drag vertex handles · Esc to exit', 'vis');
  draw();
}

function renderLayerEditProps() {
  const el = document.getElementById('layer-edit-props');
  if (!el) return;
  if (!S.editLayerId) {
    el.style.display = 'none';
    return;
  }
  const ly = S.layers.find((l) => l.id === S.editLayerId);
  if (!ly) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  const dm = TYPES[ly.type]?.dm || 'polygon';
  const isCorridor = dm === 'corridor' || dm === 'polyline';
  const isPoint = dm === 'point_buffer';
  const typeMeta = TYPES[ly.type];

  let html = `
  <div style="font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;
    color:var(--grn);margin-bottom:8px">✏ Editing: ${esc(ly.name || ly.type)}</div>

  <div class="field" style="margin-bottom:8px">
    <label class="flabel">Layer Name</label>
    <input type="text" id="ep-layname" value="${esc(ly.name)}"
      style="font-size:11px"
      oninput="const l=S.layers.find(x=>x.id==='${ly.id}');if(l){l.name=this.value;renderLayers();}">
  </div>

  <div style="font-size:8.5px;color:var(--txt2);margin-bottom:8px;padding:4px 7px;background:var(--bg2);border-radius:3px">
    <b>${typeMeta?.label || ly.type}</b>
    ${typeMeta?.setbackFt ? ` · ${typeMeta.setbackFt} ft setback` : ''}
    · <span style="text-transform:uppercase;font-size:8px;letter-spacing:.08em">${dm}</span>
  </div>`;

  if (ly.type === 'contour') {
    html += `<label class="flabel">Contour Elevation (ft)</label>
    <div class="frow" style="gap:6px;margin-bottom:8px">
      <input id="ep-contour-elev" type="number" value="${ly.elev || 0}" step="1"
        style="flex:1;font-size:11px;padding:3px 6px">
      <button class="btn primary" style="padding:3px 8px;font-size:10px"
        onclick="const v=parseFloat(document.getElementById('ep-contour-elev').value);const l=S.layers.find(x=>x.id==='${ly.id}');if(l&&!isNaN(v)){pushUndo();l.elev=v;buildTopoGrid();renderLayerEditProps();draw();}">Apply</button>
    </div>`;
  }
  if (isCorridor) {
    const hw = ly.corridorHalfFt || 100;
    html += `<label class="flabel">Corridor Half-Width (ft)</label>
    <div class="frow" style="gap:6px;margin-bottom:8px">
      <input id="ep-hw" type="number" value="${hw}" min="1" max="5000"
        style="flex:1;font-size:11px;padding:3px 6px">
      <button class="btn primary" style="padding:3px 8px;font-size:10px"
        onclick="setLayerCorridorWidth('${ly.id}',parseFloat(document.getElementById('ep-hw').value)||100)">Apply</button>
    </div>`;
  }
  if (isPoint) {
    const rf = ly.radiusFt || 500;
    html += `<label class="flabel">Buffer Radius (ft)</label>
    <div class="frow" style="gap:6px;margin-bottom:8px">
      <input id="ep-r" type="number" value="${rf}" min="1" max="99999"
        style="flex:1;font-size:11px;padding:3px 6px">
      <button class="btn primary" style="padding:3px 8px;font-size:10px"
        onclick="setLayerRadius('${ly.id}',parseFloat(document.getElementById('ep-r').value)||500)">Apply</button>
    </div>`;
  }

  const nPoly = ly.polys.length,
    nCL = (ly.centerlines || []).length;
  html += `
  <div style="font-size:9px;color:var(--txt2);margin-bottom:8px">
    ${nPoly} polygon${nPoly !== 1 ? 's' : ''}&nbsp;${nCL ? `· ${nCL} centerline${nCL !== 1 ? 's' : ''}` : ''} in this layer
  </div>

  <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px">
    <button class="btn" style="flex:1;font-size:9px" onclick="activateDraw('${ly.id}')">+ Add Shape</button>
    <button class="btn danger" style="flex:0 0 auto;font-size:9px"
      onclick="_deleteSelectedShape('${ly.id}')">&#215; Del Shape</button>
  </div>

  <div style="font-size:8.5px;color:var(--txt2);margin-bottom:8px;line-height:1.5">
    Drag vertex handles on canvas to move them.<br>
    Select a shape then Del to remove it.
  </div>

  <div style="display:flex;gap:4px">
    <button class="btn primary" style="flex:1;font-size:10px" onclick="editLayer('${ly.id}')">Done (Esc)</button>
    <button class="btn danger" style="flex:0 0 auto;font-size:9px"
      onclick="_deleteEntireLayer('${ly.id}')" title="Delete entire layer">&#128465;</button>
  </div>
  ${
    ly.type === 'project_boundary' && ly.polys.length
      ? `
  <div style="margin-top:12px;border-top:1px solid var(--bdr);padding-top:10px">
    <div style="font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--txt2);margin-bottom:8px">Create Zoning Setback</div>
    <div style="font-size:8.5px;color:var(--txt2);margin-bottom:8px">Enter offset distance per side (ft). Different values per edge — uses edge compass direction. Generates a new Setback layer.</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px">
      <div><label class="flabel">North</label><input type="number" id="sbk-N" value="50" min="0" step="5" style="font-size:11px"><span style="font-size:9px"> ft</span></div>
      <div><label class="flabel">South</label><input type="number" id="sbk-S" value="50" min="0" step="5" style="font-size:11px"><span style="font-size:9px"> ft</span></div>
      <div><label class="flabel">East</label><input type="number" id="sbk-E" value="50" min="0" step="5" style="font-size:11px"><span style="font-size:9px"> ft</span></div>
      <div><label class="flabel">West</label><input type="number" id="sbk-W" value="50" min="0" step="5" style="font-size:11px"><span style="font-size:9px"> ft</span></div>
    </div>
    <button class="btn primary" style="width:100%;font-size:9px" onclick="createZoningSetback('${ly.id}',{N:+document.getElementById('sbk-N').value,S:+document.getElementById('sbk-S').value,E:+document.getElementById('sbk-E').value,W:+document.getElementById('sbk-W').value})">&#10010; Generate Setback Layer</button>
  </div>`
      : ''
  }`;

  el.innerHTML = html;
}

function _deleteSelectedShape(layerId) {
  const ly = S.layers.find((l) => l.id === layerId);
  if (!ly || !S.selPolyInfo) return;
  pushUndo();
  const { polyIdx, isCL } = S.selPolyInfo;
  if (isCL) {
    ly.centerlines.splice(polyIdx, 1);
    ly.polys.splice(polyIdx, 1);
  } else {
    ly.polys.splice(polyIdx, 1);
  }
  S.selPolyInfo = null;
  renderLayerEditProps();
  _recheckAllConflicts();
  draw();
}

function _deleteEntireLayer(id) {
  if (!confirm('Delete this entire constraint layer and all its shapes?')) return;
  pushUndo();
  S.layers = S.layers.filter((l) => l.id !== id);
  S.editLayerId = null;
  S.selLayerId = null;
  S.selPolyInfo = null;
  cv.style.cursor = 'default';
  renderLayers();
  _recheckAllConflicts();
  draw();
}

function setLayerCorridorWidth(id, halfFt) {
  const ly = S.layers.find((l) => l.id === id);
  if (!ly) return;
  if (!S.scale) {
    alert('Set scale calibration first -- pixel buffer depends on scale.');
    return;
  }
  ly.corridorHalfFt = halfFt;
  const halfPx = halfFt * S.scale;
  ly.polys = [];
  for (const cl of ly.centerlines || []) {
    if (cl.length >= 2) {
      const buf = bufferPolyline(cl, halfPx);
      if (buf.length > 2) ly.polys.push(buf);
    }
  }
  renderLayerEditProps();
  draw();
}

function setLayerRadius(id, radiusFt) {
  const ly = S.layers.find((l) => l.id === id);
  if (!ly) return;
  if (!S.scale) {
    alert('Set scale calibration first.');
    return;
  }
  ly.radiusFt = radiusFt;
  const r = radiusFt * S.scale;
  if (ly.centers && ly.centers.length) {
    ly.polys = ly.centers.map((c) => circlePolygon(c.x, c.y, r));
  } else {
    // fallback: use centroid of existing polygons
    ly.polys = ly.polys.map((poly) => {
      const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
      const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
      return circlePolygon(cx, cy, r);
    });
  }
  renderLayerEditProps();
  draw();
}

// Returns a Set of constraint layer IDs that are actually crossed or overlapped
// by any placed building, substation, MV route, or laydown.
// Used to gate permit trigger display — a mapped-but-not-crossed constraint
// does NOT trigger the permit process.
function _impactedConstraintTypes() {
  const impacted = new Set(); // of layer ids
  const SKIP = new Set(['project_boundary', 'contour', 'dimension']);

  // Check all placed buildings
  for (const pl of S.placements) {
    for (const d of pl.cDetails || []) {
      // cDetails was populated from layer overlaps — find the layer
      const ly = S.layers.find((l) => l.name === d.name && l.type === d.type);
      if (ly) impacted.add(ly.id);
    }
  }

  // Check substations
  for (const sub of S.substations) {
    for (const ly of S.layers) {
      if (SKIP.has(ly.type) || !ly.visible) continue;
      for (const poly of ly.polys) {
        if (rectPolyIntersectAcres(sub.x, sub.y, sub.pw, sub.ph, poly) > 0.001) {
          impacted.add(ly.id);
        }
      }
    }
  }

  // Check MV routes
  for (const route of S.mvRoutes) {
    for (const cx of route.crossings || []) {
      const ly = S.layers.find((l) => l.name === cx.name);
      if (ly) impacted.add(ly.id);
    }
  }

  // Check laydowns
  for (const ld of S.laydowns) {
    const ldPoly = ld.vertices || [];
    if (ldPoly.length < 3) continue;
    for (const ly of S.layers) {
      if (SKIP.has(ly.type) || !ly.visible) continue;
      for (const poly of ly.polys) {
        // Simple bounding box overlap for laydown
        const ldMinX = Math.min(...ldPoly.map((p) => p.x)),
          ldMaxX = Math.max(...ldPoly.map((p) => p.x));
        const ldMinY = Math.min(...ldPoly.map((p) => p.y)),
          ldMaxY = Math.max(...ldPoly.map((p) => p.y));
        const bMinX = Math.min(...poly.map((p) => p.x)),
          bMaxX = Math.max(...poly.map((p) => p.x));
        const bMinY = Math.min(...poly.map((p) => p.y)),
          bMaxY = Math.max(...poly.map((p) => p.y));
        if (ldMaxX >= bMinX && ldMinX <= bMaxX && ldMaxY >= bMinY && ldMinY <= bMaxY)
          impacted.add(ly.id);
      }
    }
  }

  return impacted;
}
function purgeEmptyLayers() {
  const empty = S.layers.filter(
    (ly) => (ly.polys || []).length === 0 && (ly.centerlines || []).length === 0,
  );
  if (!empty.length) {
    alert('No empty layers to purge.');
    return;
  }
  if (
    !confirm(
      `Delete ${empty.length} empty layer${empty.length !== 1 ? 's' : ''}?\n\n` +
        empty.map((l) => ` · ${l.name || l.type}`).join('\n'),
    )
  )
    return;
  pushUndo();
  const ids = new Set(empty.map((l) => l.id));
  S.layers = S.layers.filter((l) => !ids.has(l.id));
  if (ids.has(S.editLayerId)) S.editLayerId = null;
  if (ids.has(S.selLayerId)) S.selLayerId = null;
  if (ids.has(S.activeLayerId)) S.activeLayerId = null;
  renderLayers();
  _recheckAllConflicts();
  draw();
  _flashBanner(`✓ Purged ${empty.length} empty layer${empty.length !== 1 ? 's' : ''}`, 'vis');
}
function toggleLayerLock(id) {
  const ly = S.layers.find((l) => l.id === id);
  if (!ly) return;
  ly.locked = !ly.locked;
  // If we were in edit mode for this layer, exit
  if (ly.locked && S.editLayerId === id) {
    S.editLayerId = null;
    S.selPolyInfo = null;
    S.dragPolyVtx = null;
    S.hovPolyVtx = null;
    cv.style.cursor = 'default';
  }
  renderLayers();
  draw();
}

// Drag-to-reorder layers
function _lyDrop(draggedId, targetId) {
  if (!draggedId || draggedId === targetId) return;
  const fromIdx = S.layers.findIndex((l) => l.id === draggedId);
  const toIdx = S.layers.findIndex((l) => l.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return;
  pushUndo();
  const [moved] = S.layers.splice(fromIdx, 1);
  S.layers.splice(toIdx, 0, moved);
  renderLayers();
  draw();
}

function toggleVis(id) {
  const ly = S.layers.find((l) => l.id === id);
  if (ly) {
    ly.visible = !ly.visible;
    renderLayers();
    draw();
  }
}
function activateDraw(id) {
  const ly = S.layers.find((l) => l.id === id);
  if (ly && ly.locked) {
    alert('Layer is locked — unlock it to add shapes.');
    return;
  }
  if (!ly) return;
  const dm = TYPES[ly.type]?.dm || 'polygon';
  S.activeLayerId = id;
  S.selLayerId = id;
  S.curPoly = [];
  S.curPt = null;
  setMode('draw()', dm);
  renderLayers();
}
function deleteLayer(id) {
  S.layers = S.layers.filter((l) => l.id !== id);
  if (S.activeLayerId === id) {
    S.activeLayerId = null;
    if (S.mode === 'draw()') cancelDraw;
  }
  if (S.selLayerId === id) S.selLayerId = null;
  renderLayers();
  draw();
}
function startRename(e, id) {
  e.stopPropagation();
  const ly = S.layers.find((l) => l.id === id);
  if (!ly) return;
  const el = document.getElementById(`lname-${id}`);
  if (!el) return;
  const inp = document.createElement('input');
  inp.className = 'ly-name-edit';
  inp.value = ly.name;
  inp.onclick = (ev) => ev.stopPropagation();
  const commit = () => {
    ly.name = inp.value.trim || ly.name;
    renderLayers();
  };
  inp.onblur = commit;
  inp.onkeydown = (ev) => {
    if (ev.key === 'Enter' || ev.key === 'Escape') commit;
  };
  el.replaceWith(inp);
  inp.focus();
  inp.select();
}

// Toggle a results panel accordion section
function toggleResAcc(hdr) {
  const body = hdr.nextElementSibling;
  if (!body) return;
  const isOpen = hdr.classList.contains('open');
  hdr.classList.toggle('open', !isOpen);
  if (body.classList) body.classList.toggle('open', !isOpen);
}

function scrollResultsSection(id) {
  if (!id) return;
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const _rnEl = document.getElementById('results-nav');
  if (_rnEl) _rnEl.value = '';
}
function switchRTab(t) {
  document.getElementById('tab-layers').classList.toggle('on', t === 'layers');
  document.getElementById('tab-results').classList.toggle('on', t === 'results');
  document.getElementById('pane-layers').classList.toggle('on', t === 'layers');
  document.getElementById('pane-results').classList.toggle('on', t === 'results');
  if (t === 'results') {
    try {
      updateResults();
    } catch (e) {
      document.getElementById('results-content').innerHTML =
        '<pre style="color:red;font-size:9px;white-space:pre-wrap">updateResults error:\n' +
        e.stack +
        '</pre>';
    }
  }
}

// ── Auto-calibrate from scale bar ─────────────────────────────
// Sends the drawing to Claude with a focused prompt asking it to locate
// the graphical scale bar, return the pixel coords of both endpoints
// and the labeled distance in feet. Computes S.scale directly.
// Falls back gracefully when only a text scale is present.
async function autoCalibrate() {
  if (!S.img) {
    alert('Upload a site image first.');
    return;
  }
  const key = document.getElementById('api-key').value.trim();
  if (!key) {
    alert('Enter your Anthropic API key in AI Settings.');
    return;
  }

  const btn = document.getElementById('btn-autocalib');
  const statEl = document.getElementById('autocalib-stat');
  const dotEl = document.getElementById('autocalib-dot');
  const txtEl = document.getElementById('autocalib-txt');
  btn.textContent = 'Reading scale…';
  btn.disabled = true;
  statEl.style.display = 'flex';
  dotEl.className = 'sdot ylw';
  txtEl.textContent = 'Scanning for scale bar…';

  try {
    // Scale to 1200px + adaptive quality (aerial images don't compress well)
    const _apiMax = 1200;
    const _sc = Math.min(1, _apiMax / Math.max(S.imgW, S.imgH));
    const _aw = Math.round(S.imgW * _sc),
      _ah = Math.round(S.imgH * _sc);
    const tmp = Object.assign(document.createElement('canvas'), { width: _aw, height: _ah });
    const _tc = tmp.getContext('2d');
    _tc.imageSmoothingEnabled = true;
    _tc.imageSmoothingQuality = 'high';
    _tc.drawImage(S.img, 0, 0, _aw, _ah);
    const _MAX_B64 = 6_500_000;
    let b64 = tmp.toDataURL('image/jpeg', 0.8).split(',')[1];
    if (b64.length > _MAX_B64) b64 = tmp.toDataURL('image/jpeg', 0.65).split(',')[1];

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              {
                type: 'text',
                text: `This is an engineering drawing (${S.imgW}×${S.imgH} pixels).

Find the scale information. Return ONLY valid JSON, no markdown, no explanation.

Priority 1 — Graphical scale bar (a horizontal bar with tick marks and distance labels like "0 --- 300 --- 600 ft"):
{"found":true,"x1":PX,"y1":PX,"x2":PX,"y2":PX,"feet":FEET,"label":"exact label text"}
x1,y1 = pixel coords of the ZERO/LEFT end of the bar
x2,y2 = pixel coords of the far RIGHT end (last labeled distance)
feet = the number the right end represents

Priority 2 — If there is BOTH a text scale label AND a graphic bar, use the graphic bar (priority 1 above).

Priority 3 — Text scale only (e.g. "1 inch = 300 ft", "1:3600", "Scale: 1\"=200'"), AND you can find the graphic bar's pixel width:
{"found":true,"x1":PX,"y1":PX,"x2":PX,"y2":PX,"feet":FEET,"label":"exact text","fromTextScale":true}

Priority 4 — Text scale only, cannot find a graphic bar to measure:
{"found":false,"textScale":"exact text","inchesPerFoot":RATIO}
inchesPerFoot = 1/300 for "1 inch = 300 ft", 1/200 for "1:200", etc. Return null if ambiguous.

Priority 5 — No scale found: {"found":false}`,
              },
            ],
          },
        ],
      }),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`${resp.status}: ${err.error?.message || resp.statusText}`);
    }
    const data = await resp.json();
    const raw = data.content.find((b) => b.type === 'text')?.text || '{}';
    function extractJSONObj(txt) {
      for (let si = 0; si < txt.length; si++) {
        if (txt[si] !== '{') continue;
        let depth = 0,
          inStr = false,
          esc = false;
        for (let j = si; j < txt.length; j++) {
          const ch = txt[j];
          if (esc) {
            esc = false;
            continue;
          }
          if (ch === '\\' && inStr) {
            esc = true;
            continue;
          }
          if (ch === '"') {
            inStr = !inStr;
            continue;
          }
          if (inStr) continue;
          if (ch === '{' || ch === '[') depth++;
          else if (ch === '}' || ch === ']') {
            depth--;
            if (depth === 0) return txt.slice(si, j + 1);
          }
        }
      }
      return '{}';
    }
    const result = JSON.parse(extractJSONObj(raw));

    if (result.found) {
      const barPx = Math.hypot(result.x2 - result.x1, result.y2 - result.y1);
      if (barPx < 5 || !result.feet || result.feet <= 0)
        throw new Error('Scale bar too small or distance missing');
      // Pixel coords from Claude are at scaled resolution; convert back to original image pixels
      S.scale = barPx / _sc / result.feet;
      S.calibFt = result.feet;
      S.calibPts = [
        { x: result.x1 / _sc, y: result.y1 / _sc },
        { x: result.x2 / _sc, y: result.y2 / _sc },
      ];
      document.getElementById('manual-scale').value = S.scale.toFixed(5);
      updateCalibUI();
      dotEl.className = 'sdot ok';
      txtEl.style.color = 'var(--grn)';
      const src = result.fromTextScale ? '(from text scale + bar measurement)' : '';
      txtEl.textContent = `✓ ${result.label || result.feet + ' ft'} ${src}→ ${S.scale.toFixed(4)} px/ft`;
    } else if (result.textScale) {
      dotEl.className = 'sdot ylw';
      txtEl.style.color = 'var(--ylw)';
      if (result.inchesPerFoot) {
        // Can compute if we know screen DPI -- engineering drawings typically scanned at 150-300 DPI.
        // Show hint so user can confirm or override.
        const dpi96 = result.inchesPerFoot * 96; // screen DPI
        const dpi150 = result.inchesPerFoot * 150; // low-res scan
        const dpi300 = result.inchesPerFoot * 300; // high-res scan
        txtEl.textContent = `Text scale: "${result.textScale}". Estimated px/ft: ${dpi150.toFixed(3)} (150dpi) / ${dpi300.toFixed(3)} (300dpi). Enter in Manual Override below and click Set.`;
        document.getElementById('manual-scale').value = dpi150.toFixed(4);
      } else {
        txtEl.textContent = `Text scale: "${result.textScale}" — use Calibrate to click the scale bar endpoints manually.`;
      }
    } else {
      dotEl.className = 'sdot dim';
      txtEl.style.color = 'var(--txt2)';
      txtEl.textContent = 'No scale bar detected — use Calibrate to set manually.';
    }
    draw();
  } catch (err) {
    dotEl.className = 'sdot';
    dotEl.style.background = 'var(--red)';
    txtEl.style.color = 'var(--red)';
    txtEl.textContent = 'Failed: ' + err.message;
  } finally {
    btn.textContent = '✨ Auto-Read Scale Bar';
    btn.disabled = false;
  }
}

async function aiParse() {
  if (!S.img) {
    alert('Upload a site image first.');
    return;
  }
  const key = document.getElementById('api-key').value.trim();
  if (!key) {
    alert('Enter your Anthropic API key in AI Settings.');
    return;
  }
  const btn = document.getElementById('btn-ai');
  btn.classList.add('spin');
  btn.textContent = 'Reading legend..';
  try {
    // Scale image down for API (5MB limit)
    const API_MAX = 1200;
    const apiSc = Math.min(1, API_MAX / Math.max(S.imgW, S.imgH));
    const AW = Math.round(S.imgW * apiSc),
      AH = Math.round(S.imgH * apiSc);
    const tmp = Object.assign(document.createElement('canvas'), { width: AW, height: AH });
    const tc = tmp.getContext('2d');
    tc.imageSmoothingEnabled = true;
    tc.imageSmoothingQuality = 'high';
    tc.drawImage(S.img, 0, 0, AW, AH);
    const MAX_B64 = 6_500_000;
    let b64 = tmp.toDataURL('image/jpeg', 0.8).split(',')[1];
    if (b64.length > MAX_B64) b64 = tmp.toDataURL('image/jpeg', 0.65).split(',')[1];

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-opus-4-5',
        max_tokens: 2000,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              {
                type: 'text',
                text: `This is a site constraints map for data center development.

Read the LEGEND/KEY box in this image. Return one entry per legend item.
Return ONLY a valid JSON array. No preamble, no explanation, no markdown.

[
  {
    "name": "exact text from legend",
    "type": "<use type guide below — pick closest match>",
    "color": "#hexcolor — match the exact color/line style shown in the legend",
    "drawMode": "polygon|corridor|point_buffer|polyline",
    "description": "one sentence describing this constraint, include any buffer/setback distance in the label",
    "corridorHalfFt": <half-width feet — only for corridor types, parse from label: '300ft Blast Radius'=150, '200ft buffer'=100>,
    "radiusFt": <radius feet — only for point_buffer types, parse from label>
  }
]

TYPE GUIDE — classification matters: wrong type = wrong permit trigger and wrong MPG design lever.
Pick the single best match. When in doubt, prefer more specific (pipeline_gas over other).

  flood_floodway = FEMA Regulatory Floodway (most restrictive — no fill)
  flood_ae       = FEMA Zone AE / 100-year flood with BFE defined
  flood_a        = FEMA Zone A / 100-year flood, no BFE defined
  flood_x500     = FEMA Zone X Shaded / 500-year / moderate flood hazard
  flood_ve       = FEMA Zone VE / coastal high hazard / wave action
  floodplain     = Floodplain, flood zone unknown
  line_500kv     = 500 kV transmission line
  line_345kv     = 345 kV transmission line
  line_230kv     = 230 kV transmission line
  line_138kv     = 138 kV transmission line
  line_115kv     = 115 kV transmission line
  line_69kv      = 69 kV transmission line
  line_dist      = Distribution line (< 69 kV)
  corridor       = Transmission corridor, voltage unknown
  gas_hp         = High pressure gas pipeline (> 250 PSI / interstate / MAOP callout)
  gas_ip         = Intermediate pressure gas (60–250 PSI)
  gas_lp         = Low pressure gas (< 60 PSI / distribution)
  pipeline_gas   = Gas pipeline, pressure unknown
  water_trans    = Water transmission main (> 24 inch diameter)
  water_dist     = Water distribution main (≤ 24 inch)
  sewer_force    = Force main / pressurized sewer
  pipeline_water = Water or sewer, size unknown
  wetland_jd     = Confirmed jurisdictional wetland — Approved JD by USACE, Section 404 confirmed
  wetland_pjd    = Preliminary JD / potential jurisdiction — Corps acknowledges but not binding
  wetland_nwi    = NWI mapped wetland — JD NOT yet done; assume jurisdictional until confirmed
  wetland_nonjd  = Non-jurisdictional wetland — USACE determined NOT regulated under Sec 404
  wetland_stream = Stream or creek corridor, ordinary high water mark, riparian buffer
  wetland        = Wetland with no JD status indicated — treat as jurisdictional
  road_row       = Road or highway right-of-way
  railroad       = Active railroad
  railroad_abandon = Abandoned railroad / rail trail
  easement       = Easement (utility, access, drainage)
  setback        = Regulatory or building setback
  well_buf       = Well setback / wellhead protection
  cemetery_buf   = Cemetery or burial ground
  tower_buf      = Tower or antenna setback
  archaeological = Archaeological or cultural resources area, Section 106
  project_boundary = Site/property/parcel boundary
  other          = Anything else not fitting above
  

DRAWMODE GUIDE:
  polygon      = filled/hatched areas (wetland, floodplain, boundaries, easements)
  corridor     = linear features with a corridor width (pipelines, transmission, roads)
  point_buffer = discrete point features with a circular buffer (wells, towers)
  polyline     = unfilled lines (contours, boundary lines shown as dashed lines)

One entry per legend item. No geometry, no coordinates.`,
              },
            ],
          },
        ],
      }),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`${resp.status}: ${err.error?.message || resp.statusText}`);
    }
    const data = await resp.json();
    const raw = data.content.find((b) => b.type === 'text')?.text || '[]';
    function extractJSONArray(txt) {
      for (let si = 0; si < txt.length; si++) {
        if (txt[si] !== '[') continue;
        const after = txt.slice(si + 1).replace(/^\s+/, '');
        if (after && !/^[\{\["0-9\-tfn\[\]]/.test(after)) continue;
        let depth = 0,
          inStr = false,
          esc = false;
        for (let j = si; j < txt.length; j++) {
          const ch = txt[j];
          if (esc) {
            esc = false;
            continue;
          }
          if (ch === '\\' && inStr) {
            esc = true;
            continue;
          }
          if (ch === '"') {
            inStr = !inStr;
            continue;
          }
          if (inStr) continue;
          if (ch === '[' || ch === '{') depth++;
          else if (ch === ']' || ch === '}') {
            depth--;
            if (depth === 0) return txt.slice(si, j + 1);
          }
        }
      }
      return '[]';
    }
    aiPending = JSON.parse(extractJSONArray(raw));

    const el = document.getElementById('ai-items');
    el.innerHTML = aiPending
      .map((item, i) => {
        const resolvedType = normalizeType(item.type, item.name);
        const def = TYPES[resolvedType];
        const col = item.color && /^#[0-9a-fA-F]{3,6}$/.test(item.color) ? item.color : def.color;
        const dm = item.drawMode || def.dm || 'polygon';
        const mpg = MPG_PERMIT[resolvedType] || MPG_PERMIT.other;
        const phase1Badge = mpg.phase1block
          ? '<span style="color:var(--red);font-size:8px;font-weight:700"> ⚡P1</span>'
          : '';
        const dmL =
          {
            polygon: 'polygon',
            corridor: 'corridor',
            point_buffer: 'pt buffer',
            polyline: 'polyline',
          }[dm] || dm;
        const wNote =
          dm === 'corridor' && item.corridorHalfFt
            ? ` · ±${item.corridorHalfFt}ft`
            : dm === 'point_buffer' && item.radiusFt
              ? ` · r=${item.radiusFt}ft`
              : '';
        const typeChanged =
          item.type && item.type !== resolvedType
            ? `<span style="color:var(--ylw);font-size:9px"> (was: ${esc(item.type)})</span>`
            : '';
        return `<div class="ai-item"><input type="checkbox" id="ai-chk-${i}" checked>
        <div class="ai-sw" style="background:${col}"></div>
        <div class="ai-info">
          <div class="ai-name">${esc(item.name || def.label)}</div>
          <div class="ai-desc">${esc(item.description || '')}${wNote ? `<span style="color:var(--txt2)"> ${esc(wNote)}</span>` : ''}</div>
          <div class="ai-dm">&#9654; <b style="color:var(--txt)">${def.label}</b> · ${dmL}${typeChanged}</div>
        </div></div>`;
      })
      .join('');
    document.getElementById('ai-sub').textContent =
      `${aiPending.length} layer${aiPending.length !== 1 ? 's' : ''} from legend — confirm to create empty layers, then draw each constraint manually.`;
    showDlg('dlg-ai');
  } catch (err) {
    alert('AI parse failed: ' + err.message);
  } finally {
    btn.classList.remove('spin');
    btn.innerHTML = '&#10024; AI Parse';
  }
}
function confirmAI() {
  pushUndo();
  aiPending.forEach((item, i) => {
    if (!document.getElementById(`ai-chk-${i}`)?.checked) return;
    const type = normalizeType(item.type, item.name);
    const def = TYPES[type];
    // Use AI color if provided and looks like a hex color, otherwise use TYPES default
    const aiColor = item.color && /^#[0-9a-fA-F]{3,6}$/.test(item.color) ? item.color : null;
    const color = aiColor || def.color;
    const layer = {
      id: `ly_${++LID}`,
      type,
      name: item.name || def.label,
      visible: true,
      locked: false,
      polys: [],
      centerlines: [],
      color,
    };
    if (item.corridorHalfFt) layer.corridorHalfFt = item.corridorHalfFt;
    if (item.radiusFt) layer.radiusFt = item.radiusFt;
    S.layers.push(layer);
  });
  closeDlg('dlg-ai');
  renderLayers();
  switchRTab('layers');
  if (S.layers.length) activateDraw(S.layers[S.layers.length - 1].id);
}

// ─── FAQ popup ───────────────────────────────────────────────
// ── Quick building parameter popup ──────────────────────────────
function openBldgEditPopup(idx, sx, sy) {
  const pl = S.placements[idx];
  if (!pl) return;
  const prev = document.getElementById('bldg-edit-popup');
  if (prev) prev.remove();
  const pop = document.createElement('div');
  pop.id = 'bldg-edit-popup';
  pop.style.cssText = `position:fixed;z-index:600;background:var(--bg1);border:1.5px solid var(--acc);border-radius:7px;
    box-shadow:0 8px 32px rgba(0,0,0,0.28);padding:12px 14px;width:260px;font-family:var(--mono,'DM Mono',monospace)`;
  const W = 270,
    H = 360,
    pad = 12;
  pop.style.left = Math.min(sx + pad, window.innerWidth - W - pad) + 'px';
  pop.style.top = Math.min(sy + pad, window.innerHeight - H - pad) + 'px';

  const phases = S.phases || [];
  const phaseOpts = phases
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === pl.phaseId ? 'selected' : ''}>${esc(p.label)}</option>`,
    )
    .join('');
  const tmplOpts = ['Model T', 'Kanso']
    .map((t) => `<option value="${t}" ${pl.template === t ? 'selected' : ''}>${t}</option>`)
    .join('');
  const dh = pl.dh || 4;
  const hallOpts = [1, 2, 3, 4, 6, 8]
    .map(
      (n) =>
        `<option value="${n}" ${dh === n ? 'selected' : ''}>${n} hall${n !== 1 ? 's' : ''}</option>`,
    )
    .join('');

  // Live dimension preview
  const curDims = `${pl.siteWFt || '?'} × ${pl.siteLFt || '?'} ft site / ${pl.dcWFt || '?'} × ${pl.dcLFt || '?'} ft DC`;

  pop.innerHTML = `
    <div style="font-size:10px;font-weight:700;color:var(--acc);margin-bottom:10px;letter-spacing:.05em;display:flex;align-items:center;justify-content:space-between">
      <span>&#9998; ${esc(pl.label)}</span>
      <button onclick="document.getElementById('bldg-edit-popup')?.remove()"
        style="background:none;border:none;cursor:pointer;font-size:14px;color:var(--txt2);line-height:1;padding:0 2px">&#215;</button>
    </div>
    <div style="display:grid;gap:7px;font-size:9px">
      <label style="display:grid;gap:2px">Label
        <input id="bep-label" value="${esc(pl.label)}"
          style="padding:3px 6px;border:1px solid var(--bdr);border-radius:3px;font-size:9px;background:var(--bg2);color:var(--txt)">
      </label>
      <label style="display:grid;gap:2px">Phase
        <select id="bep-phase" style="padding:3px 6px;border:1px solid var(--bdr);border-radius:3px;font-size:9px;background:var(--bg2);color:var(--txt)">${phaseOpts}</select>
      </label>
      <div style="border-top:1px solid var(--bdr);margin:2px 0"></div>
      <label style="display:grid;gap:2px">Template
        <select id="bep-template" style="padding:3px 6px;border:1px solid var(--bdr);border-radius:3px;font-size:9px;background:var(--bg2);color:var(--txt)"
          onchange="_bepUpdateDims(${idx})">${tmplOpts}</select>
      </label>
      <label style="display:grid;gap:2px">Data halls
        <select id="bep-halls" style="padding:3px 6px;border:1px solid var(--bdr);border-radius:3px;font-size:9px;background:var(--bg2);color:var(--txt)"
          onchange="_bepUpdateDims(${idx})">${hallOpts}</select>
      </label>
      <div id="bep-dims-preview" style="font-size:8px;color:var(--txt2);background:var(--bg2);padding:4px 6px;border-radius:3px;line-height:1.5">${curDims}</div>
      <div style="border-top:1px solid var(--bdr);margin:2px 0"></div>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" id="bep-locked" ${pl.locked ? 'checked' : ''}>
        Lock position
      </label>
      <div style="display:flex;gap:6px;margin-top:2px">
        <button onclick="_bldgEditApply(${idx})"
          style="flex:1;padding:5px 8px;background:var(--acc);color:#fff;border:none;border-radius:3px;cursor:pointer;font-size:9px;font-weight:600">Apply</button>
        <button onclick="document.getElementById('bldg-edit-popup')?.remove()"
          style="padding:5px 10px;border:1px solid var(--bdr);background:var(--bg2);border-radius:3px;cursor:pointer;font-size:9px;color:var(--txt)">Cancel</button>
      </div>
    </div>`;
  document.body.appendChild(pop);
  // Close on Escape key
  function _popEsc(e) {
    if (e.key === 'Escape') {
      pop.remove();
      document.removeEventListener('keydown', _popEsc);
      document.removeEventListener('mousedown', _popMd, true);
    }
  }
  // Close on click outside
  function _popMd(ev) {
    if (!pop.contains(ev.target)) {
      pop.remove();
      document.removeEventListener('keydown', _popEsc);
      document.removeEventListener('mousedown', _popMd, true);
    }
  }
  setTimeout(() => {
    document.addEventListener('keydown', _popEsc);
    document.addEventListener('mousedown', _popMd, true);
  }, 80);
}

/** Live dimension preview when template/halls changes in the popup */
function _bepUpdateDims(idx) {
  const pl = S.placements[idx];
  if (!pl) return;
  const tmpl = document.getElementById('bep-template')?.value || pl.template || 'Model T';
  const dh = parseInt(document.getElementById('bep-halls')?.value) || pl.dh || 4;
  const dims = getDims(pl.xpuId || 'TPU_V7', tmpl, dh);
  const sb = SB[tmpl] || SB['Model T'];
  const site = getSiteDims(dims, sb, tmpl);
  const prev = document.getElementById('bep-dims-preview');
  if (prev && dims && site) {
    prev.textContent = `${Math.round(site.sw)}×${Math.round(site.sl)} ft site / ${Math.round(dims.dcW)}×${Math.round(dims.dcL)} ft DC`;
  }
}

function _bldgEditApply(idx) {
  const pl = S.placements[idx];
  if (!pl) return;
  pushUndo();
  const newLabel = document.getElementById('bep-label')?.value.trim();
  if (newLabel) pl.label = newLabel;
  const newPhase = document.getElementById('bep-phase')?.value;
  if (newPhase) pl.phaseId = newPhase;
  const newTmpl = document.getElementById('bep-template')?.value;
  const newDH = parseInt(document.getElementById('bep-halls')?.value);
  const tmplChanged = newTmpl && newTmpl !== pl.template;
  const dhChanged = newDH && newDH !== pl.dh;
  if (tmplChanged || dhChanged) {
    const tmpl = newTmpl || pl.template || 'Model T';
    const dh = newDH || pl.dh || 4;
    const dims = getDims(pl.xpuId || 'TPU_V7', tmpl, dh);
    const sb = SB[tmpl] || SB['Model T'];
    const site = getSiteDims(dims, sb, tmpl);
    if (dims && site) {
      const cx = pl.x + pl.pw / 2,
        cy = pl.y + pl.ph / 2;
      const newPw = site.sw * S.scale,
        newPh = site.sl * S.scale;
      pl.x = cx - newPw / 2;
      pl.y = cy - newPh / 2;
      pl.pw = newPw;
      pl.ph = newPh;
      pl.dcW = dims.dcW * S.scale;
      pl.dcL = dims.dcL * S.scale;
      pl.lOff = (sb.ls + sb.rr + sb.my) * S.scale;
      pl.sOff = (sb.ss + sb.rr) * S.scale;
      pl.dh = dh;
      pl.siteWFt = site.sw;
      pl.siteLFt = site.sl;
      pl.dcWFt = dims.dcW;
      pl.dcLFt = dims.dcL;
      pl.template = tmpl;
    }
  }
  pl.locked = document.getElementById('bep-locked')?.checked || false;
  document.getElementById('bldg-edit-popup')?.remove();
  if (typeof updateConflicts === 'function') updateConflicts();
  updateResults();
  draw();
}

function showFAQ(id) {
  const dlg = document.getElementById('faq-dialog');
  if (!dlg) return;
  // Show the requested section, hide others
  dlg.querySelectorAll('[id^="faq-"]').forEach((d) => (d.style.display = 'none'));
  const target = document.getElementById('faq-' + id);
  if (target) target.style.display = 'block';
  // Update title
  const title = dlg.querySelector('#faq-dialog-title');
  if (title) title.textContent = target?.querySelector('h4')?.textContent || 'Help';
  // Open as modal
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else {
    dlg.style.cssText =
      'display:block!important;position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:9998';
  }
}
function hideFAQ() {
  const dlg = document.getElementById('faq-dialog');
  if (!dlg) return;
  if (typeof dlg.close === 'function') dlg.close();
  else dlg.style.display = 'none';
}

// ─── Help modal ──────────────────────────────────────────────
function showHelp() {
  const m = document.getElementById('help-modal');
  if (m) {
    m.style.display = 'flex';
  }
}
function hideHelp() {
  const m = document.getElementById('help-modal');
  if (m) m.style.display = 'none';
}

// ─── AI popover ──────────────────────────────────────────────
function toggleAIPopover() {
  const p = document.getElementById('ai-popover');
  if (!p) return;
  p.style.display = p.style.display === 'none' ? 'block' : 'none';
  if (p.style.display === 'block') {
    // Sync key from main hidden input
    const key = document.getElementById('api-key').value;
    const pop = document.getElementById('api-key-pop');
    if (pop) pop.value = key;
  }
}
function closeAIPopover() {
  const p = document.getElementById('ai-popover');
  if (p) p.style.display = 'none';
}
function syncAIKey(v) {
  const main = document.getElementById('api-key');
  if (main && main.value !== v) main.value = v;
  saveKey(v);
  // Also update popover status
  const dot = document.getElementById('key-dot-pop');
  const txt = document.getElementById('key-txt-pop');
  if (v && v.startsWith('sk-')) {
    if (dot) dot.className = 'sdot ok';
    if (txt) {
      txt.className = 'stxt ok';
      txt.textContent = v.slice(0, 12) + '..';
    }
  } else if (v) {
    if (dot) dot.className = 'sdot ylw';
    if (txt) {
      txt.className = 'stxt';
      txt.textContent = 'Key format looks wrong';
    }
  } else {
    if (dot) dot.className = 'sdot dim';
    if (txt) {
      txt.className = 'stxt';
      txt.textContent = 'No key set';
    }
  }
}
// Close AI popover when clicking outside
document.addEventListener(
  'click',
  (e) => {
    const pop = document.getElementById('ai-popover');
    const btn = document.getElementById('btn-ai');
    if (pop && btn && !pop.contains(e.target) && !btn.closest('div').contains(e.target))
      pop.style.display = 'none';
  },
  { capture: true },
);

function toggleKeyPopover() {
  const p = document.getElementById('key-popover');
  if (!p) return;
  const vis = p.style.display === 'block';
  p.style.display = vis ? 'none' : 'block';
  if (!vis) setTimeout(() => document.getElementById('api-key')?.focus(), 50);
}
// Close key popover on outside click
document.addEventListener('mousedown', (e) => {
  const p = document.getElementById('key-popover'),
    b = document.getElementById('btn-apikey');
  if (
    p &&
    p.style.display === 'block' &&
    !p.contains(e.target) &&
    e.target !== b &&
    !b?.contains(e.target)
  )
    p.style.display = 'none';
});
// Sync the two key-dot elements
function _syncKeyDots(valid) {
  ['key-dot', 'key-dot-pop'].forEach((id) => {
    const d = document.getElementById(id);
    if (d) {
      d.className = 'sdot ' + (valid ? 'on' : 'dim');
    }
  });
}

function saveKey(v) {
  v = v.trim();
  try {
    localStorage.setItem('fs_api_key', v);
  } catch (e) {}
  const d = document.getElementById('key-dot'),
    t = document.getElementById('key-txt');
  if (v && v.startsWith('sk-')) {
    d.className = 'sdot ok';
    t.className = 'stxt ok';
    t.textContent = v.slice(0, 12) + '..';
  } else if (v) {
    d.className = 'sdot ylw';
    t.className = 'stxt';
    t.textContent = 'Key format looks wrong';
  } else {
    d.className = 'sdot dim';
    t.className = 'stxt';
    t.textContent = 'No key set';
  }
}

function toggleCalibPopover() {
  const p = document.getElementById('calib-popover');
  if (!p) return;
  p.style.display = p.style.display === 'none' ? 'block' : 'none';
}
function closeCalibPopover() {
  const p = document.getElementById('calib-popover');
  if (p) p.style.display = 'none';
}
// Close popover when clicking outside
document.addEventListener(
  'click',
  (e) => {
    const pop = document.getElementById('calib-popover');
    const btn = document.getElementById('btn-calib');
    if (pop && btn && !pop.contains(e.target) && !btn.contains(e.target))
      pop.style.display = 'none';
  },
  { capture: true },
);
function toggleImgVis() {
  S.imgVisible = !S.imgVisible;
  document.getElementById('btn-img-vis').textContent = S.imgVisible ? 'Hide Image' : 'Show Image';
  draw();
}
function toggleImgBW() {
  S.imgBW = !S.imgBW;
  const btn = document.getElementById('btn-img-bw');
  btn.style.background = S.imgBW ? 'var(--acc)' : '';
  btn.style.color = S.imgBW ? '#fff' : '';
  draw();
}

function initImgDropZone() {
  const dz = document.getElementById('img-drop-zone');
  if (!dz) return;
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.style.background = '#F0F4FF';
  });
  dz.addEventListener('dragleave', () => {
    dz.style.background = '#FFFFFF';
  });
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.style.background = '#FFFFFF';
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) {
      const inp = document.getElementById('img-up');
      const dt = new DataTransfer();
      dt.items.add(f);
      inp.files = dt.files;
      loadImg(inp);
    }
  });
}

// Update upload label based on whether an image is loaded
function _syncUploadLabel() {
  const lbl = document.getElementById('lbl-upload');
  if (!lbl) return;
  lbl.textContent = S.img ? 'Replace' : 'Upload image';
  lbl.style.fontWeight = S.img ? '400' : '700';
  lbl.style.color = S.img ? '#555' : '#2563EB';
}
function hideDropZone() {
  const dz = document.getElementById('img-drop-zone');
  if (dz) dz.style.display = 'none';
}

function loadKey() {
  try {
    const k = localStorage.getItem('fs_api_key') || '';
    if (k) {
      const h = document.getElementById('api-key');
      if (h) h.value = k;
      saveKey(k);
    }
  } catch (e) {}
}

// ═══ PROJECT DOCUMENTS + CONSTRAINT LIBRARY ══════════════════
// Default values are research-based industry standards. PDF/TXT uploads
// refine these with project-specific data via Claude API extraction.

const DEFAULT_CONSTRAINTS = [
  // Transmission corridors — NERC, FERC, NESC; ROW varies by voltage class
  {
    name: 'Transmission Line — 115kV',
    type: 'corridor',
    corridorHalfFt: 50,
    note: '75-100 ft total ROW; 50 ft half-width typical (NERC FAC-001)',
    ref: 'NERC / utility tariff',
  },
  {
    name: 'Transmission Line — 230kV',
    type: 'corridor',
    corridorHalfFt: 75,
    note: '100-150 ft total ROW; 75 ft half-width; verify with utility',
    ref: 'FERC Order 888',
  },
  {
    name: 'Transmission Line — 345kV',
    type: 'corridor',
    corridorHalfFt: 100,
    note: '150-200 ft total ROW; 100 ft half-width; EMF zone extends further',
    ref: 'FERC / NESC Table 232',
  },
  {
    name: 'Transmission Line — 500kV',
    type: 'corridor',
    corridorHalfFt: 125,
    note: '200-250 ft ROW; additional EMF buffer recommended for occupied bldgs',
    ref: 'NERC / utility-specific',
  },
  // Gas pipelines — 49 CFR Part 192 (PHMSA); blast radius per ASME B31.8
  {
    name: 'Gas Pipeline — High Pressure (>275 psi)',
    type: 'pipeline_gas',
    corridorHalfFt: 330,
    note: '660 ft blast radius from centerline (PHMSA Class 1, 20" pipe @ 600psi); consult 49 CFR §192.903 HCA analysis',
    ref: '49 CFR Part 192 / ASME B31.8',
  },
  {
    name: 'Gas Pipeline — Medium Pressure (60-275 psi)',
    type: 'pipeline_gas',
    corridorHalfFt: 150,
    note: '300 ft blast radius typical; 50 ft easement each side; verify MAOP and pipe diameter',
    ref: '49 CFR §192.614',
  },
  {
    name: 'Gas Pipeline — Low Pressure (<60 psi)',
    type: 'pipeline_gas',
    corridorHalfFt: 50,
    note: '100 ft setback; 25 ft minimum easement; confirm with operator',
    ref: '49 CFR Part 192',
  },
  // Water / sewer — AWWA, local utility standards
  {
    name: 'Water Main — 12" to 24"',
    type: 'pipeline_water',
    corridorHalfFt: 25,
    note: '20-50 ft total easement; 25 ft half-width; no structures within 10 ft',
    ref: 'AWWA M11 / local utility',
  },
  {
    name: 'Water Main — >24"',
    type: 'pipeline_water',
    corridorHalfFt: 50,
    note: '50-100 ft total easement; transmission mains require larger buffer',
    ref: 'AWWA / utility tariff',
  },
  {
    name: 'Sewer / Force Main',
    type: 'pipeline_water',
    corridorHalfFt: 15,
    note: '15-30 ft each side; 10 ft min separation from structures',
    ref: '10-States Standards',
  },
  // Transportation ROW — AASHTO, FHWA
  {
    name: 'Interstate / US Highway ROW',
    type: 'road_row',
    corridorHalfFt: 150,
    note: '250-300 ft federal minimum; access control fence at ROW edge',
    ref: 'FHWA / 23 CFR 625',
  },
  {
    name: 'State Highway ROW',
    type: 'road_row',
    corridorHalfFt: 75,
    note: '100-150 ft typical; varies by state DOT; encroachment permit required',
    ref: 'AASHTO / state DOT',
  },
  {
    name: 'County / Local Road ROW',
    type: 'road_row',
    corridorHalfFt: 33,
    note: '50-66 ft total; confirm with county GIS; no structures in ROW',
    ref: 'Local ordinance',
  },
  // Railroad — AAR, FRA, state PUC
  {
    name: 'Class I Railroad',
    type: 'railroad',
    corridorHalfFt: 75,
    note: '100-150 ft ROW; 50 ft min setback from track CL; 6-12 mo crossing permit',
    ref: '49 CFR Part 213 / AAR',
  },
  {
    name: 'Short Line Railroad',
    type: 'railroad',
    corridorHalfFt: 50,
    note: '50-100 ft ROW; verify with state PUC; noise & vibration analysis needed',
    ref: 'FRA / state PUC',
  },
  // Point buffers — EPA, state regulations
  {
    name: 'Drinking Water Well',
    type: 'well_buf',
    radiusFt: 200,
    note: '200 ft min setback (many states); some require 300-500 ft for industrial use',
    ref: 'EPA SDWA / state regs',
  },
  {
    name: 'Monitoring Well',
    type: 'well_buf',
    radiusFt: 50,
    note: '50 ft buffer; coordinate with environmental consultant',
    ref: 'State environmental regs',
  },
  {
    name: 'Cemetery',
    type: 'cemetery_buf',
    radiusFt: 100,
    note: '100-200 ft typical; legal restrictions on disturbing within boundary',
    ref: 'State burial regs',
  },
  {
    name: 'Communication Tower (fall zone)',
    type: 'tower_buf',
    radiusFt: 150,
    note: 'Tower height + 10 ft or 1.5× height; confirm with tower owner',
    ref: 'FAA/FCC tower records',
  },
];

let _docFiles = [],
  _docConstraints = [];
// _docFiles: raw File objects (legacy compat)
// S.docSuggestions: suggestion objects persisted in state

// ── File management ──────────────────────────────────────────────────────────
function docFilesSelected(files) {
  _docFiles = [..._docFiles, ...Array.from(files)];
  renderDocFileList();
}

function renderDocFileList() {
  // Legacy alias — now renders via renderProjDocList
  renderProjDocList();
}

function renderProjDocList() {
  const el = document.getElementById('pdoc-list');
  if (!el) return;
  const analyzeBtn = document.getElementById('btn-doc-analyze');
  if (!_docFiles.length) {
    el.innerHTML = '';
    if (analyzeBtn) analyzeBtn.style.display = 'none';
    return;
  }
  const icons = {
    pdf: '&#128196;',
    txt: '&#128196;',
    csv: '&#128196;',
    png: '&#128444;',
    jpg: '&#128444;',
    jpeg: '&#128444;',
    webp: '&#128444;',
  };
  el.innerHTML =
    `<div style="margin-bottom:6px">` +
    _docFiles
      .map((f, i) => {
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        const icon = icons[ext] || '&#128196;';
        const sz =
          f.size > 1024 * 1024
            ? (f.size / 1024 / 1024).toFixed(1) + ' MB'
            : (f.size / 1024).toFixed(0) + ' KB';
        return `<div style="display:flex;align-items:center;gap:6px;padding:4px 6px;
        background:var(--bg2);border:1px solid var(--bdr);border-radius:3px;margin-bottom:3px">
        <span style="font-size:13px">${icon}</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:9px;font-weight:600;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</div>
          <div style="font-size:8px;color:var(--txt2)">${sz} &middot; ${ext.toUpperCase()}</div>
        </div>
        <button style="background:none;border:none;color:var(--red);cursor:pointer;font-size:14px;line-height:1;padding:2px"
          onclick="_docFiles.splice(${i},1);renderProjDocList()" title="Remove">&#215;</button>
      </div>`;
      })
      .join('') +
    '</div>';
  if (analyzeBtn) {
    analyzeBtn.style.display = 'block';
    analyzeBtn.textContent = '✨  Analyze & Suggest Corrections';
    analyzeBtn.disabled = false;
  }
  // Show existing suggestions if any
  renderDocSuggestions();
}

// ── Build project context for Claude ────────────────────────────────────────
function buildProjectContext() {
  const ctx = {
    siteName: S.siteName || null,
    siteCode: S.siteCode || null,
    state: S.siteHazards?.state || null,
    lat: S.siteHazards?.lat || null,
    lon: S.siteHazards?.lon || null,
    scalePxPerFt: S.scale || null,
    placeSetbackFt: S.placeSetbackFt || null,
    layers: (S.layers || []).map((l) => ({
      id: l.id,
      type: l.type,
      name: l.name,
      corridorHalfFt: l.corridorHalfFt || null,
      radiusFt: l.radiusFt || null,
      polyCount: (l.polys || []).length,
      clCount: (l.centerlines || []).length,
    })),
    phases: (S.phases || []).map((ph, i) => ({
      idx: i,
      id: ph.id,
      label: ph.label,
      grossMW: ph.grossMW,
      xpuId: ph.xpuId,
      template: ph.template,
      nDCs: ph.nDCs,
      pue: ph.pue,
    })),
    placements: (S.placements || []).map((p) => ({
      label: p.label,
      template: p.template,
      halls: p.halls,
      widthFt: S.scale ? Math.round(p.pw / S.scale) : null,
      lengthFt: S.scale ? Math.round(p.ph / S.scale) : null,
    })),
    substations: (S.substations || []).map((s) => ({ voltage: s.voltage, wFt: s.wFt, hFt: s.hFt })),
    totalGrossMW: (S.phases || []).reduce((s, p) => s + (p.grossMW || 0), 0),
  };
  return JSON.stringify(ctx, null, 2);
}

// ── Main analysis function ───────────────────────────────────────────────────
async function analyzeProjectDocs() {
  const key = document.getElementById('api-key')?.value?.trim();
  if (!key) {
    alert('Enter your Anthropic API key in AI Settings first.');
    return;
  }
  if (!_docFiles.length) {
    alert('Upload at least one project document first.');
    return;
  }

  const btn = document.getElementById('btn-doc-analyze');
  const status = document.getElementById('pdoc-status');
  btn.textContent = 'Analyzing…';
  btn.disabled = true;
  status.style.display = 'block';
  status.textContent = 'Reading documents…';

  try {
    // Build content blocks
    const contentBlocks = [];

    // Add each file
    for (const f of _docFiles) {
      const name = f.name;
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (ext === 'pdf') {
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result.split(',')[1]);
          r.onerror = rej;
          r.readAsDataURL(f);
        });
        contentBlocks.push({ type: 'text', text: `[Document: ${name}]` });
        contentBlocks.push({
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: b64 },
        });
      } else if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result.split(',')[1]);
          r.onerror = rej;
          r.readAsDataURL(f);
        });
        const mt =
          ext === 'jpg' || ext === 'jpeg'
            ? 'image/jpeg'
            : ext === 'png'
              ? 'image/png'
              : ext === 'webp'
                ? 'image/webp'
                : 'image/gif';
        contentBlocks.push({ type: 'text', text: `[Image: ${name}]` });
        contentBlocks.push({
          type: 'image',
          source: { type: 'base64', media_type: mt, data: b64 },
        });
      } else {
        // txt/csv — read as text
        const txt = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsText(f);
        });
        contentBlocks.push({ type: 'text', text: `[File: ${name}]\n${txt.slice(0, 20000)}` });
      }
    }

    status.textContent = 'Sending to AI…';

    // Build the analysis prompt
    const projectCtx = buildProjectContext();
    contentBlocks.push({
      type: 'text',
      text: `
==== CURRENT PROJECT CONFIGURATION ====
${projectCtx}
====================================

You are an expert data center site planner AI analyzing project documents for Fluidstack, a hyperscale AI data center developer. You have deep expertise in civil engineering, environmental due diligence, land use, permitting, and data center infrastructure.

Your task: read the uploaded project documents and identify SPECIFIC corrections or additions needed to the current project configuration shown above.

Return ONLY a valid JSON array. No preamble, no markdown, no explanation outside the JSON.

Each suggestion object must have exactly these fields:
{
  "id": "s1",  (sequential, s1, s2, s3..)
  "type": one of: "constraint_setback" | "constraint_add" | "constraint_type" | "phase_parameter" | "site_parameter" | "permit_note" | "general_note",
  "priority": "high" | "medium" | "low",
  "title": "Short one-line description of the correction",
  "evidence": "Direct quote or specific reference from the document that supports this",
  "source": "Document filename and page/section/exhibit number",
  "currentValue": "What the tool currently shows (write null if this is a new addition)",
  "suggestedValue": "What it should be based on the documents",
  "actionType": one of: "update_layer_corridor" | "update_layer_radius" | "update_layer_type" | "add_layer" | "update_phase_mw" | "update_site_setback" | "none",
  "actionData": {}  (action-specific data, see below)
}

actionData schemas by actionType:
- update_layer_corridor: {"layerNamePattern": "partial layer name to match", "halfFt": 50}
- update_layer_radius: {"layerNamePattern": "partial name", "radiusFt": 300}
- update_layer_type: {"layerNamePattern": "partial name", "newType": "transmission_line"}
- add_layer: {"name": "New Easement Name", "type": "corridor", "halfFt": 50}
- update_phase_mw: {"phaseIdx": 0, "grossMW": 1200}
- update_site_setback: {"setbackFt": 100}
- none: {}

Prioritize corrections to:
1. (HIGH) Easement/setback widths that differ from what is mapped (e.g., "transmission line easement is actually 100 ft not 20 ft")
2. (HIGH) MW capacity corrections from interconnection studies, LOIs, or grid studies
3. (HIGH) Missing critical constraints not yet drawn (transmission lines, gas pipelines, waterways)
4. (MEDIUM) Constraint type misclassifications (something drawn as "other" that is actually a specific type)
5. (MEDIUM) Permit timeline corrections from permit matrices
6. (LOW) General notes about site conditions, environmental findings, or flagged risks

Only include suggestions that are directly supported by specific language in the documents. Confidence must be high enough to act on. Do not invent suggestions.

If the documents provide no information relevant to the current configuration, return an empty array: []
`,
    });

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4000,
        messages: [{ role: 'user', content: contentBlocks }],
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`${resp.status}: ${err.error?.message || resp.statusText}`);
    }
    const data = await resp.json();
    const raw = data.content.find((b) => b.type === 'text')?.text || '[]';

    // Extract JSON array from response
    function extractJSON(txt) {
      let start = txt.indexOf('[');
      if (start < 0) return '[]';
      let depth = 0,
        inStr = false,
        esc2 = false;
      for (let i = start; i < txt.length; i++) {
        const ch = txt[i];
        if (esc2) {
          esc2 = false;
          continue;
        }
        if (ch === '\\' && inStr) {
          esc2 = true;
          continue;
        }
        if (ch === '"') {
          inStr = !inStr;
          continue;
        }
        if (inStr) continue;
        if (ch === '[' || ch === '{') depth++;
        else if (ch === ']' || ch === '}') {
          depth--;
          if (depth === 0) return txt.slice(start, i + 1);
        }
      }
      return '[]';
    }

    let suggestions = [];
    try {
      suggestions = JSON.parse(extractJSON(raw));
    } catch (e) {
      console.warn('parse fail:', e, raw.slice(0, 200));
      suggestions = [];
    }

    // Validate and clean
    suggestions = suggestions
      .filter((s) => s && s.id && s.title)
      .map((s) => ({ ...s, status: 'pending' }));

    S.docSuggestions = suggestions;
    status.textContent = suggestions.length
      ? `Found ${suggestions.length} suggestion${suggestions.length !== 1 ? 's' : ''}. Review below.`
      : 'No specific corrections identified. Documents may not contain data that conflicts with current configuration.';

    renderDocSuggestions();
    document.getElementById('doc-drop').classList.toggle('loaded', suggestions.length > 0);
  } catch (err) {
    status.textContent = 'Analysis failed: ' + err.message;
    console.error('analyzeProjectDocs error:', err);
  } finally {
    btn.textContent = '✨  Analyze & Suggest Corrections';
    btn.disabled = false;
  }
}

// ── Render suggestion cards ──────────────────────────────────────────────────
function renderDocSuggestions() {
  const el = document.getElementById('pdoc-suggestions');
  if (!el) return;
  const sugs = S.docSuggestions || [];
  if (!sugs.length) {
    el.innerHTML = '';
    return;
  }

  const pending = sugs.filter((s) => s.status === 'pending');
  const accepted = sugs.filter((s) => s.status === 'accepted');
  const dismissed = sugs.filter((s) => s.status === 'dismissed');

  const priColor = { high: '#DC2626', medium: '#D97706', low: '#2563EB' };
  const typeIcon = {
    constraint_setback: '&#8596;',
    constraint_add: '&#43;',
    constraint_type: '&#9998;',
    phase_parameter: '&#9889;',
    site_parameter: '&#9881;',
    permit_note: '&#128196;',
    general_note: '&#9432;',
  };

  const renderCard = (s) => {
    const done = s.status !== 'pending';
    const dimmed = s.status === 'dismissed';
    return `<div style="border:1px solid ${done ? (s.status === 'accepted' ? '#22C55E' : '#DDD') : 'var(--bdr)'};
      border-radius:5px;padding:8px;margin-bottom:6px;
      background:${s.status === 'accepted' ? 'rgba(34,197,94,0.05)' : s.status === 'dismissed' ? 'var(--bg2)' : 'var(--bg1)'};
      opacity:${dimmed ? 0.45 : 1}">
      <div style="display:flex;align-items:flex-start;gap:6px;margin-bottom:5px">
        <span style="background:${priColor[s.priority] || '#888'};color:#fff;border-radius:2px;
          font-size:7px;font-weight:700;letter-spacing:.06em;padding:2px 5px;flex-shrink:0;margin-top:1px">
          ${(s.priority || '').toUpperCase()}</span>
        <div style="font-size:9.5px;font-weight:700;color:var(--txt);line-height:1.3;flex:1">
          ${typeIcon[s.type] || ''} ${esc(s.title)}</div>
        ${done ? `<span style="font-size:10px">${s.status === 'accepted' ? '&#10003;' : '&#215;'}</span>` : ''}
      </div>
      <div style="font-size:8px;color:var(--txt2);margin-bottom:4px;font-style:italic;line-height:1.4">
        "${esc(s.evidence || '')}"</div>
      <div style="font-size:8px;color:var(--txt2);margin-bottom:5px">
        &#128196; ${esc(s.source || '')}</div>
      ${
        s.currentValue
          ? `<div style="display:flex;align-items:baseline;gap:4px;font-size:8px;margin-bottom:5px">
        <span style="color:var(--red);text-decoration:line-through">${esc(s.currentValue)}</span>
        <span style="color:var(--txt2)">&#8594;</span>
        <span style="color:var(--grn);font-weight:700">${esc(s.suggestedValue || '')}</span>
      </div>`
          : `<div style="font-size:8px;color:var(--grn);font-weight:700;margin-bottom:5px">
        + ${esc(s.suggestedValue || '')}</div>`
      }
      ${
        !done && s.actionType !== 'none'
          ? `<div style="display:flex;gap:5px">
        <button class="btn primary" style="flex:1;font-size:8px;padding:3px 6px"
          onclick="applySuggestion('${s.id}')">&#10003; Apply</button>
        <button class="btn" style="flex:0 0 auto;font-size:8px;padding:3px 6px"
          onclick="dismissSuggestion('${s.id}')">Dismiss</button>
      </div>`
          : !done
            ? `<div style="display:flex;gap:5px">
        <button class="btn" style="flex:1;font-size:8px;padding:3px 6px;color:var(--txt2)"
          onclick="dismissSuggestion('${s.id}')">Dismiss</button>
      </div>`
            : ''
      }
    </div>`;
  };

  let html = '';
  if (pending.length) {
    html += `<div style="font-size:8px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;
      color:var(--txt2);margin-bottom:6px">${pending.length} Pending</div>`;
    html += pending.map(renderCard).join('');
  }
  if (accepted.length) {
    html += `<div style="font-size:8px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;
      color:var(--grn);margin:8px 0 4px">${accepted.length} Applied</div>`;
    html += accepted.map(renderCard).join('');
  }
  if (dismissed.length) {
    html += `<details style="margin-top:6px">
      <summary style="font-size:8px;color:var(--txt2);cursor:pointer">${dismissed.length} dismissed</summary>
      <div style="margin-top:4px">${dismissed.map(renderCard).join('')}</div>
    </details>`;
  }
  el.innerHTML = html;
}

// ── Apply a suggestion ───────────────────────────────────────────────────────
function applySuggestion(id) {
  const s = S.docSuggestions.find((x) => x.id === id);
  if (!s || s.status !== 'pending') return;
  const ad = s.actionData || {};
  let applied = false;

  switch (s.actionType) {
    case 'update_layer_corridor': {
      const pat = (ad.layerNamePattern || '').toLowerCase();
      const ly = S.layers.find((l) => l.name.toLowerCase().includes(pat) || l.type.includes(pat));
      if (!ly) {
        alert(`No layer matching "${ad.layerNamePattern}" found. Draw the constraint layer first.`);
        return;
      }
      pushUndo();
      ly.corridorHalfFt = ad.halfFt;
      if (S.scale && ly.centerlines?.length) {
        ly.polys = [];
        for (const cl of ly.centerlines) {
          if (cl.length >= 2) ly.polys.push(bufferPolyline(cl, ad.halfFt * S.scale));
        }
      }
      applied = true;
      break;
    }

    case 'update_layer_radius': {
      const pat = (ad.layerNamePattern || '').toLowerCase();
      const ly = S.layers.find((l) => l.name.toLowerCase().includes(pat));
      if (!ly) {
        alert(`No layer matching "${ad.layerNamePattern}" found.`);
        return;
      }
      pushUndo();
      ly.radiusFt = ad.radiusFt;
      if (S.scale && (ly.centers || ly.polys).length) {
        const centers =
          ly.centers ||
          ly.polys.map((p) => ({
            x: p.reduce((s, v) => s + v.x, 0) / p.length,
            y: p.reduce((s, v) => s + v.y, 0) / p.length,
          }));
        ly.polys = centers.map((c) => circlePolygon(c.x, c.y, ad.radiusFt * S.scale));
      }
      applied = true;
      break;
    }

    case 'update_layer_type': {
      const pat = (ad.layerNamePattern || '').toLowerCase();
      const ly = S.layers.find((l) => l.name.toLowerCase().includes(pat));
      if (!ly) {
        alert(`No layer matching "${ad.layerNamePattern}" found.`);
        return;
      }
      pushUndo();
      ly.type = ad.newType;
      ly.color = TYPES[ad.newType]?.color || ly.color;
      applied = true;
      break;
    }

    case 'add_layer': {
      pushUndo();
      const id2 = 'ly_' + ++LID;
      S.layers.push({
        id: id2,
        type: ad.type || 'other',
        name: ad.name || 'New Constraint',
        visible: true,
        locked: false,
        polys: [],
        centerlines: [],
        color: TYPES[ad.type]?.color || '#888',
        corridorHalfFt: ad.halfFt || null,
      });
      applied = true;
      alert(`Layer "${ad.name}" added. Draw its geometry using the Constraint Layers section.`);
      break;
    }

    case 'update_phase_mw': {
      const idx = ad.phaseIdx ?? 0;
      const ph = S.phases[idx];
      if (!ph) {
        alert('Phase not found.');
        return;
      }
      pushUndo();
      ph.grossMW = ad.grossMW;
      applied = true;
      break;
    }

    case 'update_site_setback': {
      pushUndo();
      S.placeSetbackFt = ad.setbackFt;
      const inp = document.getElementById('place-setback');
      if (inp) inp.value = ad.setbackFt;
      applied = true;
      break;
    }

    default:
      // none or unknown — just mark as accepted (informational)
      applied = true;
  }

  if (applied) {
    s.status = 'accepted';
    renderDocSuggestions();
    renderLayers();
    _recheckAllConflicts();
    updateResults();
    draw();
  }
}

function dismissSuggestion(id) {
  const s = S.docSuggestions.find((x) => x.id === id);
  if (s) s.status = 'dismissed';
  renderDocSuggestions();
}

// Keep legacy renderConstraintLibrary noop for compat
function renderConstraintLibrary() {
  const el = document.getElementById('constraint-library');
  if (!el) return;
  // Only show AI-extracted constraints from uploaded documents
  if (!_docConstraints || !_docConstraints.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML =
    `<div style="font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--txt2);margin:8px 0 6px">AI-Extracted from Document</div>` +
    _docConstraints
      .map((c) => {
        const meta = TYPES[c.type] || {};
        const col = c.color || meta.color || '#888';
        return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bg3);cursor:pointer"
        onclick="S._pendingLayerSpec={type:'${c.type}',name:'${esc(c.name || meta.label || c.type)}',setback:${c.setbackFt || meta.setbackFt || 0}};startDrawFromSpec('${c.type}')">
        <span style="width:8px;height:8px;border-radius:1px;background:${col};flex-shrink:0"></span>
        <div style="flex:1;min-width:0">
          <div style="font-size:10px;font-weight:600;color:var(--txt)">${esc(c.name || meta.label || c.type)}</div>
          ${c.setbackFt ? `<div style="font-size:8.5px;color:var(--txt2)">${c.setbackFt} ft setback</div>` : ''}
        </div>
        <button class="btn primary" style="font-size:8.5px;padding:2px 7px;flex-shrink:0">Draw</button>
      </div>`;
      })
      .join('');
}

// Drag and drop wiring (init at page load)
function initDocDrop() {
  const dz = document.getElementById('doc-drop');
  if (!dz) return;
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('over');
    const files = e.dataTransfer.files;
    if (files.length) docFilesSelected(files);
  });
}

async function analyzeDocConstraints() {
  const key = document.getElementById('api-key').value.trim();
  if (!key) {
    alert('Enter your Anthropic API key in AI Settings.');
    return;
  }
  if (!_docFiles.length) {
    alert('Upload at least one file first.');
    return;
  }
  const btn = document.getElementById('btn-doc-analyze');
  btn.textContent = 'Analyzing…';
  btn.disabled = true;
  try {
    // Build content blocks from files
    const contentBlocks = [];
    for (const f of _docFiles) {
      if (f.type === 'application/pdf' || f.name.endsWith('.pdf')) {
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result.split(',')[1]);
          r.onerror = rej;
          r.readAsDataURL(f);
        });
        contentBlocks.push({
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: b64 },
        });
      } else {
        const txt = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsText(f);
        });
        contentBlocks.push({
          type: 'text',
          text: `--- FILE: ${f.name} ---\n${txt.slice(0, 12000)}`,
        });
      }
    }
    contentBlocks.push({
      type: 'text',
      text: `You are helping configure a data center site planning tool. Analyze these project documents and extract ALL constraint easements, setbacks, buffer zones, and blast radii mentioned.

Return ONLY a valid JSON array. No preamble, no explanation.

[
  {
    "name": "exact constraint name from document",
    "type": "corridor|pipeline_gas|pipeline_water|road_row|railroad|well_buf|cemetery_buf|tower_buf|wetland|floodplain|easement|setback|other",
    "corridorHalfFt": <number, half of total corridor width — for linear features>,
    "radiusFt": <number, radius — for point buffers only>,
    "totalWidthFt": <number, full easement width if stated>,
    "note": "brief description including source reference in document",
    "ref": "section/exhibit/page reference",
    "confidence": "high|medium|low"
  }
]

Focus on:
- Transmission line ROW widths and easement descriptions
- Pipeline easement widths, operating pressure, blast radius calculations
- Road or rail ROW widths
- Well or tower setback distances
- Any distances labeled as setback, buffer, easement, or clearance
- Wetland delineation buffer widths

If a document mentions a blast radius directly, use it. If it mentions MAOP and pipe diameter, calculate blast radius using the Potential Impact Radius formula: PIR = 0.69 × √(pressure_psi × diameter_inches²) for Class 1 locations.`,
    });

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-opus-4-5',
        max_tokens: 3000,
        messages: [{ role: 'user', content: contentBlocks }],
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`${resp.status}: ${err.error?.message || resp.statusText}`);
    }
    const data = await resp.json();
    const raw = data.content.find((b) => b.type === 'text')?.text || '[]';
    function extractArr(txt) {
      for (let si = 0; si < txt.length; si++) {
        if (txt[si] !== '[') continue;
        const after = txt.slice(si + 1).replace(/^\s+/, '');
        if (after && !/^[\{\["0-9\-tfn\[\]]/.test(after)) continue;
        let d = 0,
          inS = false,
          esc = false;
        for (let j = si; j < txt.length; j++) {
          const ch = txt[j];
          if (esc) {
            esc = false;
            continue;
          }
          if (ch === '\\' && inS) {
            esc = true;
            continue;
          }
          if (ch === '"') {
            inS = !inS;
            continue;
          }
          if (inS) continue;
          if (ch === '[' || ch === '{') d++;
          else if (ch === ']' || ch === '}') {
            d--;
            if (d === 0) return txt.slice(si, j + 1);
          }
        }
        break;
      }
      return '[]';
    }
    _docConstraints = JSON.parse(extractArr(raw));
    document.getElementById('doc-drop').classList.add('loaded');
    renderConstraintLibrary();
  } catch (err) {
    alert('Analysis failed: ' + err.message);
  } finally {
    btn.textContent = '&#10024; Extract Constraint Values';
    btn.disabled = false;
  }
}

function renderConstraintLibrary() {
  const el = document.getElementById('constraint-library');
  if (!el) return;
  // Only show AI-extracted constraints from uploaded documents (not the full default catalog —
  // the Add Constraint dropdown already covers all types).
  if (!_docConstraints || !_docConstraints.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML =
    `<div style="font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--txt2);margin:8px 0 6px">AI-Extracted from Document</div>` +
    _docConstraints
      .map((c) => {
        const meta = TYPES[c.type] || {};
        const col = c.color || meta.color || '#888';
        return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bg3);cursor:pointer"
        onclick="S._pendingLayerSpec={type:'${c.type}',name:'${esc(c.name || meta.label || c.type)}',setback:${c.setbackFt || meta.setbackFt || 0}};startDrawFromSpec('${c.type}')">
        <span style="width:8px;height:8px;border-radius:1px;background:${col};flex-shrink:0"></span>
        <div style="flex:1;min-width:0">
          <div style="font-size:10px;font-weight:600;color:var(--txt)">${esc(c.name || meta.label || c.type)}</div>
          ${c.setbackFt ? `<div style="font-size:8.5px;color:var(--txt2)">${c.setbackFt} ft setback</div>` : ''}
        </div>
        <button class="btn primary" style="font-size:8.5px;padding:2px 7px;flex-shrink:0">Draw</button>
      </div>`;
      })
      .join('');
}

function applyDocConstraint(idx) {
  const all = [
    ..._docConstraints,
    ...DEFAULT_CONSTRAINTS.filter((d) => !_docConstraints.some((dc) => dc.type === d.type)),
  ];
  const c = all[idx];
  if (!c) return;
  // Find existing layer of same type, or create new
  let ly = S.layers.find((l) => l.type === c.type && !l._ezApplied);
  if (!ly) {
    pushUndo();
    ly = {
      id: `ly_${++LID}`,
      type: c.type,
      name: c.name,
      visible: true,
      polys: [],
      centerlines: [],
      color: TYPES[c.type]?.color || '#888',
      _ezApplied: true,
    };
    if (c.corridorHalfFt) ly.corridorHalfFt = c.corridorHalfFt;
    if (c.radiusFt) ly.radiusFt = c.radiusFt;
    S.layers.push(ly);
    renderLayers();
    switchRTab('layers');
    _flashBanner(`Layer "${c.name}" created — start drawing`, 'vis');
  } else {
    pushUndo();
    ly.name = c.name;
    if (c.corridorHalfFt) {
      ly.corridorHalfFt = c.corridorHalfFt;
      setLayerCorridorWidth(ly.id, c.corridorHalfFt);
    }
    if (c.radiusFt) {
      ly.radiusFt = c.radiusFt;
      setLayerRadius(ly.id, c.radiusFt);
    }
    renderLayers();
    renderLayerEditProps();
    _flashBanner(`"${ly.name}" updated`, 'vis');
  }
  draw();
}

function editDocConstraintWidth(idx) {
  const all = [
    ..._docConstraints,
    ...DEFAULT_CONSTRAINTS.filter((d) => !_docConstraints.some((dc) => dc.type === d.type)),
  ];
  const c = all[idx];
  if (!c) return;
  const field = c.corridorHalfFt ? 'corridorHalfFt' : 'radiusFt';
  const cur = c[field] || 0;
  const v = prompt(
    `Edit ${field === 'corridorHalfFt' ? 'corridor half-width' : 'buffer radius'} for "${c.name}" (ft):`,
    cur,
  );
  const n = parseFloat(v);
  if (!n || n <= 0) return;
  all[idx][field] = n;
  renderConstraintLibrary();
}

// ═══ NATURAL HAZARDS — FEMA FLOOD ════════════════════════════
// BFE inputs drive a minimum required FFE for all DC placements.
// effectiveFFE() = max(terrain-based auto FFE, flood-required FFE).
// calcCutFill uses effectiveFFE so flood fill volume is automatically reflected.

let _floodCvs = null; // offscreen canvas — inundation zone overlay

// The BFE in use for the active scenario
function activeBFE() {
  if (S.activeFloodScenario === '100yr') return S.floodBFE_100;
  if (S.activeFloodScenario === '500yr') return S.floodBFE_500;
  return null;
}

// Minimum required FFE from flood constraint alone (BFE + freeboard)
function floodMinFFE() {
  const bfe = activeBFE();
  if (bfe == null) return null;
  return bfe + (S.floodFreeboard ?? 2);
}

// Effective FFE for a placed building: highest of terrain auto-FFE, flood minimum, user override
function effectiveFFE(pl) {
  if (!pl) return null;
  const userFFE = (S.ffeOverride || {})[pl.id];
  if (userFFE != null) return userFFE; // user has manually set it — respect that
  const terrainFFE = _autoFFE(pl); // lowest terrain elevation at pad (no auto-freeboard — enter BFE + freeboard above)
  const minFlood = floodMinFFE();
  if (terrainFFE == null && minFlood == null) return null;
  if (terrainFFE == null) return minFlood;
  if (minFlood == null) return terrainFFE;
  return Math.max(terrainFFE, minFlood);
}

function setFloodScenario(val) {
  S.activeFloodScenario = val;
  document.getElementById('flood-inputs').style.display = val === 'none' ? 'none' : 'block';
  const fmNote = document.getElementById('fm-flood-note');
  if (fmNote) fmNote.style.display = S.fmGlobal === 'yes' && val === '100yr' ? 'block' : 'none';
  onFloodChange();
}

function onFloodChange() {
  if (!S.siteHazards) S.siteHazards = {};
  _rebuildFloodCanvas();
  updateFloodSummary();
  renderFFEInputs();
  updateResults();
  draw();
}

function _rebuildFloodCanvas() {
  _floodCvs = null;
  const bfe = activeBFE();
  if (!_topoGrid || bfe == null) return;
  const g = _topoGrid;
  _floodCvs = document.createElement('canvas');
  _floodCvs.width = g.w;
  _floodCvs.height = g.h;
  const tc = _floodCvs.getContext('2d');
  const id = tc.createImageData(g.w, g.h);
  for (let i = 0; i < g.w * g.h; i++) {
    if (g.elevs[i] < bfe) {
      id.data[i * 4] = 100;
      id.data[i * 4 + 1] = 140;
      id.data[i * 4 + 2] = 200;
      id.data[i * 4 + 3] = 70; // soft slate blue
    }
  }
  tc.putImageData(id, 0, 0);
}

function rFloodOverlay(iz) {
  const showOverlay = document.getElementById('chk-flood-overlay')?.checked;
  if (!showOverlay) return;
  if (!_topoGrid) {
    // No elevation data — show a banner instead
    const W = cv.width / (_dpr || 1),
      H = cv.height / (_dpr || 1);
    ctx.save();
    ctx.font = _font(Math.max(8, 10 * iz), true);
    ctx.fillStyle = 'rgba(100,130,180,0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Add spot elevations (Topography & Grading) to show flood inundation',
      W / 2,
      H / 2,
    );
    ctx.restore();
    return;
  }
  if (!_floodCvs) _rebuildFloodCanvas();
  if (!_floodCvs) return;
  const g = _topoGrid;
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.drawImage(_floodCvs, g.x0, g.y0, g.w * g.dx, g.h * g.dx);
  ctx.restore();
  // BFE label
  const bfe = activeBFE();
  if (bfe != null) {
    const label = `BFE ${bfe} ft (${S.activeFloodScenario === '100yr' ? '100-yr' : '500-yr'})`;
    ctx.font = _font(Math.max(8, 10 * iz), true);
    ctx.fillStyle = 'rgba(80,110,160,0.90)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, 12 * iz, 12 * iz);
  }
}

// Badge on each building showing FFE vs BFE compliance
function rFloodBadges(iz) {
  const bfe = activeBFE();
  if (!S.placements.length) return;
  for (const pl of S.placements) {
    const ffe = effectiveFFE(pl);
    if (ffe == null) continue;
    // Position under the DC building rect (inner footprint), not outer site footprint
    const dcX = pl.x + (pl.lOff || 0),
      dcY = pl.y + (pl.sOff || 0);
    const cx = dcX + pl.dcW / 2,
      cy = dcY + pl.dcL;
    const delta = bfe != null ? ffe - bfe : null;
    const ok = delta == null || delta >= (S.floodFreeboard ?? 2);
    const label =
      bfe != null
        ? `FFE ${ffe.toFixed(1)} ft (${delta >= 0 ? '+' : ''}${delta?.toFixed(1)} ft vs BFE)`
        : `FFE ${ffe.toFixed(1)} ft`;
    const fs = Math.max(7, 8.5 * iz);
    ctx.font = _font(fs, true);
    ctx.fillStyle = ok ? '#16A34A' : '#DC2626';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, cx, cy + 9 * iz);
  }
}

function updateFloodSummary() {
  const el = document.getElementById('flood-summary');
  if (!el) return;
  const bfe = activeBFE();
  const minFFE = floodMinFFE();
  if (!bfe || !minFFE) {
    el.innerHTML = 'Enter the BFE value above to see required FFE.';
    return;
  }
  const freeboard = S.floodFreeboard ?? 2;
  const scenario = S.activeFloodScenario === '100yr' ? '100-Year' : '500-Year';
  let lines = [
    `<b>${scenario} BFE:</b> ${bfe} ft AMSL`,
    `<b>Required FFE (BFE + ${freeboard} ft freeboard):</b> ${minFFE.toFixed(1)} ft AMSL`,
  ];
  if (S.placements.length && _topoGrid) {
    const compRows = S.placements.map((pl) => {
      const ffe = effectiveFFE(pl) ?? 0;
      const delta = ffe - bfe;
      const ok = delta >= freeboard - 0.01;
      return `${ok ? '✓' : '✗'} ${pl.label}: FFE ${ffe.toFixed(1)} ft (${delta >= 0 ? '+' : ''}${delta.toFixed(1)} ft vs BFE)`;
    });
    lines.push('<b>Building compliance:</b>');
    lines.push(...compRows);
  } else if (S.placements.length) {
    lines.push(
      '<span style="color:var(--txt2)">Add elevation points in Topography &amp; Grading to enable per-building FFE calculation.</span>',
    );
  }
  el.innerHTML = lines.join('<br>');
}

// ═══ TOPOGRAPHY & GRADING ════════════════════════════════════
// Sparse elevation points → IDW interpolation → slope grid → cut/fill per building
// User places spot elevations manually or via AI image reading.
// All additive; no existing logic changed.

const TOPO_RES = 80; // grid cells along longer axis
let _topoGrid = null; // {x0,y0,dx,w,h,elevs,slopes}
let _topoCvs = null; // offscreen canvas — rendered slope map

// Inverse-distance-weighting elevation at (x,y) from S.elevPts

// ═══ CONTOUR LINE DRAWING ════════════════════════════════════════
function _getOrPendContourLayer() {
  // Find existing contour layer, or set up pending one for lazy creation
  const existing = S.layers.find((l) => l.type === 'contour' && l.visible);
  if (existing) {
    S.activeLayerId = existing.id;
    S.selLayerId = existing.id;
    S._pendingLayerSpec = null;
    return;
  }
  // No existing layer — set pending so first vertex creates it
  S._pendingLayerSpec = {
    type: 'contour',
    dm: 'polyline',
    color: '#8B6914',
    name: 'Contour Lines',
  };
  S.activeLayerId = null;
}

function toggleContourMode() {
  if (S.mode === 'contour') {
    cancelContourDlg();
    setMode('select');
    document.getElementById('btn-contour-mode').classList.remove('on');
  } else {
    _getOrPendContourLayer();
    setMode('contour');
    document.getElementById('btn-contour-mode').classList.add('on');
    document.getElementById('btn-topo-mode').classList.remove('on');
    S.curPoly = [];
    S._pendingContour = null;
    _flashBanner(
      'CONTOUR: click vertices on the map — double-click or Enter to finish the line',
      'vis',
    );
  }
}

function handleContourClick(w) {
  const pt = S.snapPt ? { ...S.snapPt } : { ...w };
  S.curPoly.push(pt);
  const n = S.curPoly.length;
  _flashBanner(`CONTOUR: ${n} point${n !== 1 ? 's' : ''} — double-click or Enter to finish`, 'vis');
  draw();
}

function finishContourLine() {
  if (!S.curPoly || S.curPoly.length < 2) {
    S.curPoly = [];
    draw();
    return;
  }
  // Store the drawn line and pop the elevation dialog
  S._pendingContour = [...S.curPoly];
  S.curPoly = [];
  draw(); // show committed dots
  showDlg('dlg-contour');
  const inp = document.getElementById('contour-elev-dlg');
  if (inp) {
    // Pre-fill with last used elevation as a hint
    if (S._lastContourElev != null) inp.value = S._lastContourElev;
    else inp.value = '';
    setTimeout(() => {
      inp.focus();
      inp.select();
    }, 80);
  }
}

function commitContourDlg() {
  const inp = document.getElementById('contour-elev-dlg');
  const elev = parseFloat(inp?.value);
  if (isNaN(elev)) {
    if (inp) {
      inp.focus();
      inp.style.borderColor = 'var(--red)';
    }
    return;
  }
  if (inp) inp.style.borderColor = '';
  pushUndo();
  // Materialize contour layer if pending
  if (S._pendingLayerSpec) _materializeLayer();
  // Find or create contour layer
  let cly =
    S.layers.find((l) => l.id === S.activeLayerId && l.type === 'contour') ||
    S.layers.find((l) => l.type === 'contour');
  if (!cly) {
    const id = `ly_${++LID}`;
    cly = {
      id,
      type: 'contour',
      name: 'Contour Lines',
      visible: true,
      polys: [],
      centerlines: [],
      color: '#8B6914',
    };
    S.layers.push(cly);
    S.activeLayerId = id;
    S.selLayerId = id;
  }
  // Store the contour centerline with elevation as a property
  const cl = [...S._pendingContour];
  cl.elev = elev; // elevation stored on the array itself
  cl.id = `ctr_${++LID}`;
  cly.centerlines.push(cl);
  S._pendingContour = null;
  S._lastContourElev = elev;
  renderContourList();
  buildTopoGrid();
  renderLayers();
  closeDlg('dlg-contour');
  S.curPoly = [];
  draw();
  _flashBanner(`✓ ${elev} ft contour committed — draw next line`, 'vis');
}

function cancelContourDlg() {
  S._pendingContour = null;
  S.curPoly = [];
  closeDlg('dlg-contour');
  draw();
}

function clearContours() {
  pushUndo();
  S.contourLines = [];
  // Also clear all contour layers
  for (const ly of S.layers) if (ly.type === 'contour') ly.centerlines = [];
  renderContourList();
  buildTopoGrid();
  renderLayers();
  draw();
}

function renderContourList() {
  renderLayers(); // keep layers panel in sync
  const el = document.getElementById('contour-list');
  if (!el) return;
  if (!S.contourLines || !S.contourLines.length) {
    el.innerHTML = '';
    return;
  }
  // Sort by elevation
  const sorted = [...S.contourLines].sort((a, b) => a.elev - b.elev);
  el.innerHTML =
    '<div style="font-size:8.5px;color:var(--txt2);margin-bottom:3px">Drawn contours:</div>' +
    sorted
      .map(
        (cl) =>
          `<div style="display:flex;align-items:center;gap:6px;padding:2px 0;border-bottom:1px solid var(--bdr)">
        <div style="width:16px;height:2px;background:#A67C52;flex-shrink:0"></div>
        <span style="flex:1;font-size:9px" id="cl-lbl-${cl.id}">${cl.elev} ft (${cl.pts.length} pts)</span>
        <button style="border:none;background:none;cursor:pointer;color:var(--acc);font-size:10px;padding:0 3px" 
          title="Edit elevation" onclick="editContourElev('${cl.id}','${cl.elev}')">&#9998;</button>
        <button style="border:none;background:none;cursor:pointer;color:var(--txt2);font-size:10px" 
          onclick="deleteContour('${cl.id}')">&#215;</button>
      </div>`,
      )
      .join('');
}

function editContourElev(id, currentElev) {
  const newElev = parseFloat(prompt('New elevation (ft):', currentElev));
  if (isNaN(newElev)) return;
  pushUndo();
  // Find in layer centerlines
  for (const ly of S.layers)
    for (const cl of ly.centerlines || [])
      if (cl.id === id) {
        cl.elev = newElev;
        break;
      }
  // Also update legacy S.contourLines if present
  const lcl = (S.contourLines || []).find((c) => c.id === id);
  if (lcl) lcl.elev = newElev;
  renderContourList();
  buildTopoGrid();
  draw();
}

function deleteContour(id) {
  pushUndo();
  S.contourLines = (S.contourLines || []).filter((c) => c.id !== id);
  renderContourList();
  buildTopoGrid();
  draw();
}

// Sample dense points along contour polylines for IDW

// Unified contour accessor — reads from 'contour' type layers
// Returns [{id, elev, pts:[{x,y}]}] compatible with old S.contourLines format
function _allContourLines() {
  const result = [];
  for (const ly of S.layers) {
    if (ly.type !== 'contour' || !ly.visible) continue;
    for (const cl of ly.centerlines || []) {
      if (cl.elev == null) continue;
      // Centerline is [{x,y},...] with .elev and .id properties
      result.push({ id: cl.id || `cl_${Math.random}`, elev: cl.elev, pts: cl, _ly: ly.id });
    }
  }
  return result;
}
function _contourSamplePts() {
  const contours = _allContourLines();
  if (!contours.length) return [];
  const samples = [];
  const SAMPLE_INTERVAL = 15; // world pixels between samples
  for (const cl of contours) {
    const pts = cl.pts;
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(2, Math.ceil(d / SAMPLE_INTERVAL));
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, elev: cl.elev });
      }
    }
  }
  return samples;
}

// Draw contour lines on canvas
function rContourLines(iz) {
  if (!S.scale) return;
  // Contour visibility is controlled per-layer (ly.visible)
  ctx.save();

  // ── In-progress line (always drawn when in contour mode) ──────
  if (S.mode === 'contour' && S.curPoly && S.curPoly.length >= 1) {
    ctx.beginPath();
    ctx.moveTo(S.curPoly[0].x, S.curPoly[0].y);
    for (let i = 1; i < S.curPoly.length; i++) ctx.lineTo(S.curPoly[i].x, S.curPoly[i].y);
    if (S.mouseW) ctx.lineTo(S.mouseW.x, S.mouseW.y);
    ctx.strokeStyle = 'rgba(180,100,10,0.75)';
    ctx.lineWidth = Math.max(1.5, 2 * iz);
    ctx.setLineDash([6 * iz, 3 * iz]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
    // Vertex dots
    for (const p of S.curPoly) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 * iz, 0, Math.PI * 2);
      ctx.fillStyle = '#8B5E0A';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = iz;
      ctx.stroke();
    }
  }

  // ── Committed contour lines from layers ──────────────────────────
  const _allCL = _allContourLines();
  if (_allCL.length) {
    const sorted = [..._allCL].sort((a, b) => a.elev - b.elev);
    for (const cl of sorted) {
      const pts = cl.pts;
      if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = '#8B5E0A';
      ctx.lineWidth = Math.max(1.5, 2 * iz);
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      // Elevation label at midpoint
      const mid = pts[Math.floor(pts.length / 2)];
      const fs = Math.max(7, 8 * iz);
      ctx.font = _font(fs, true);
      ctx.fillStyle = '#333333';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${cl.elev}'`, mid.x, mid.y - 3 * iz);
    }
  }

  ctx.restore();
}

function _idwElev(x, y) {
  // Combine spot elevation points AND contour line sample points
  const spotPts = S.elevPts || [];
  const ctrPts = _contourSamplePts();
  const pts = [...spotPts, ...ctrPts];
  if (!pts.length) return 0;
  let ws = 0,
    vs = 0;
  for (const p of pts) {
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < 0.1) return p.elev;
    const w = 1 / d2;
    ws += w;
    vs += w * p.elev;
  }
  return ws ? vs / ws : 0;
}

function buildTopoGrid() {
  _topoGrid = null;
  _topoCvs = null;
  const pts = S.elevPts;
  const hasCtr = S.contourLines && S.contourLines.length >= 1;
  if ((!pts || pts.length < 1) && !hasCtr) {
    updateTopoUI;
    updateResults();
    draw();
    return;
  }
  // Bounds: image extents if available, else pts bbox
  let x0, y0, x1, y1;
  if (S.imgW && S.imgH) {
    x0 = 0;
    y0 = 0;
    x1 = S.imgW;
    y1 = S.imgH;
  } else {
    const pad = 80;
    x0 = Math.min(...pts.map((p) => p.x)) - pad;
    y0 = Math.min(...pts.map((p) => p.y)) - pad;
    x1 = Math.max(...pts.map((p) => p.x)) + pad;
    y1 = Math.max(...pts.map((p) => p.y)) + pad;
  }
  const span = Math.max(x1 - x0, y1 - y0);
  const dx = span / TOPO_RES;
  const w = Math.ceil((x1 - x0) / dx) + 1,
    h = Math.ceil((y1 - y0) / dx) + 1;
  const elevs = new Float32Array(w * h),
    slopes = new Float32Array(w * h);
  // Interpolate elevations
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) elevs[j * w + i] = _idwElev(x0 + i * dx, y0 + j * dx);
  // Slope % = gradient magnitude in ft/ft × 100
  const sc = S.scale || 1;
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const dzx = ((elevs[j * w + (i + 1)] - elevs[j * w + (i - 1)]) * sc) / (2 * dx);
      const dzy = ((elevs[(j + 1) * w + i] - elevs[(j - 1) * w + i]) * sc) / (2 * dx);
      slopes[j * w + i] = Math.sqrt(dzx ** 2 + dzy ** 2) * 100;
    }
  _topoGrid = { x0, y0, dx, w, h, elevs, slopes };
  // Render slope map to offscreen canvas
  _topoCvs = document.createElement('canvas');
  _topoCvs.width = w;
  _topoCvs.height = h;
  const tc = _topoCvs.getContext('2d');
  const id = tc.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const s = slopes[i];
    let r, g, b, a;
    if (s < 3) {
      r = 168;
      g = 200;
      b = 168;
      a = 50;
    } // soft sage
    else if (s < 8) {
      r = 215;
      g = 195;
      b = 148;
      a = 65;
    } // warm cream-amber
    else if (s < 15) {
      r = 200;
      g = 150;
      b = 120;
      a = 80;
    } // muted terracotta
    else {
      r = 185;
      g = 115;
      b = 110;
      a = 100;
    } // dusty rose-red
    id.data[i * 4] = r;
    id.data[i * 4 + 1] = g;
    id.data[i * 4 + 2] = b;
    id.data[i * 4 + 3] = a;
  }
  tc.putImageData(id, 0, 0);
  updateTopoUI;
  _rebuildFloodCanvas();
  renderFFEInputs();
  updateResults();
  draw();
}

function rTopoOverlay(iz) {
  if (!S.scale || (!S.showTopo && !S.elevPts.length && !S.contourLines.length)) return;
  // Slope color map (if overlay enabled)
  if (S.showTopo && _topoCvs && _topoGrid) {
    const g = _topoGrid;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(_topoCvs, g.x0, g.y0, g.w * g.dx, g.h * g.dx);
    ctx.restore();
  }
  // Always show elevation spot markers when they exist
  if (!S.elevPts || !S.elevPts.length) return;
  for (let i = 0; i < S.elevPts.length; i++) {
    const p = S.elevPts[i];
    const isSel = S.selElevIdx === i;
    // Outer selection ring
    if (isSel) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9 * iz, 0, Math.PI * 2);
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 1.5 * iz;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5 * iz, 0, Math.PI * 2);
    ctx.fillStyle = isSel ? '#2563EB' : 'rgba(0,0,0,0.78)';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5 * iz;
    ctx.stroke();
    // Elevation label
    const fs = Math.max(7, 9 * iz);
    ctx.font = _font(fs, true);
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${p.elev}'`, p.x + 7 * iz, p.y - 4 * iz);
  }
}

// Auto FFE: lowest terrain elevation at building pad + 2ft freeboard
function _autoFFE(pl) {
  if (!_topoGrid) return null;
  const g = _topoGrid;
  let minE = Infinity;
  for (let j = 0; j < g.h; j++) {
    const cy = g.y0 + (j + 0.5) * g.dx;
    if (cy < pl.y || cy > pl.y + pl.ph) continue;
    for (let i = 0; i < g.w; i++) {
      const cx = g.x0 + (i + 0.5) * g.dx;
      if (cx < pl.x || cx > pl.x + pl.pw) continue;
      if (g.elevs[j * g.w + i] < minE) minE = g.elevs[j * g.w + i];
    }
  }
  // Return lowest terrain elevation at the building pad — no hardcoded freeboard.
  // FFE is determined by BFE + user-specified freeboard in the flood scenario,
  // or entered manually. We don't assume a freeboard here.
  return isFinite(minE) ? Math.round(minE * 10) / 10 : null;
}

// Cut/fill volumes for a placed DC building

// Pond excavation volume — prismatoid formula with configurable inner side slopes.
// NRCS CPS 378 standard: 3:1 H:V inner slope; 4:1 acceptable for vegetated embankments.
// V = D/6 × (A_top + 4·A_mid + A_bot)   [prismatoid rule]
// Also adds outer embankment fill collar (same slope ratio, 4-sided around top perimeter).
function pondExcavCY(p, depthFt) {
  const Z = _getSlopeRatios().pond; // configurable inner slope (default 3:1)
  const topArea = p.acFt * 43560;
  const topL = p.lFt || Math.sqrt(topArea * 1.5);
  const topW = p.wFt || topArea / topL;
  const botL = Math.max(0, topL - 2 * Z * depthFt);
  const botW = Math.max(0, topW - 2 * Z * depthFt);
  const botArea = botL * botW;
  const midArea = ((topL + botL) / 2) * ((topW + botW) / 2);
  const volCF = (depthFt / 6) * (topArea + 4 * midArea + botArea);
  return Math.round(volCF / 27);
}
// ── Cut/Fill with grading slope collars ─────────────────────────
// Pad footprint volume (from topo grid) + collar volume from 2:1 cut / 3:1 fill slopes.
// Collar formula (rectangular pad W×L at average depth H, slope ratio s H:V):
//   Side volumes: s × H² × (W + L)   [four trapezoidal prisms, one per side pair]
//   Corner volumes: (2/3) × s² × H³  [four pyramidal corners]
// Source: IBC Appendix J / standard civil grading practice.
function _getSlopeRatios() {
  const sc = parseFloat(document.getElementById('slope-cut')?.value) || 2;
  const sf = parseFloat(document.getElementById('slope-fill')?.value) || 3;
  const sp = parseFloat(document.getElementById('slope-pond')?.value) || 3;
  return { cut: Math.max(1, sc), fill: Math.max(1.5, sf), pond: Math.max(2, sp) };
}

function _slopeCollarCY(avgDepthFt, padWFt, padLFt, slopeRatio) {
  if (avgDepthFt <= 0 || !padWFt || !padLFt) return 0;
  const H = avgDepthFt,
    W = padWFt,
    L = padLFt,
    s = slopeRatio;
  const sides = s * H * H * (W + L); // CF: two pairs of trapezoidal prisms
  const corners = (2 / 3) * s * s * H * H * H; // CF: four pyramidal corners
  return Math.round((sides + corners) / 27); // CY
}

function calcCutFill(pl) {
  if (!_topoGrid || !S.scale) return null;
  const g = _topoGrid;
  const ffe = effectiveFFE(pl);
  if (ffe === null) return null;

  const { cut: sCut, fill: sFill } = _getSlopeRatios();
  const cellFt = g.dx / S.scale;
  const cellSqFt = cellFt * cellFt;

  let cutCF = 0,
    fillCF = 0;
  for (let j = 0; j < g.h; j++) {
    const cy = g.y0 + (j + 0.5) * g.dx;
    if (cy < pl.y || cy > pl.y + pl.ph) continue;
    for (let i = 0; i < g.w; i++) {
      const cx = g.x0 + (i + 0.5) * g.dx;
      if (cx < pl.x || cx > pl.x + pl.pw) continue;
      const diff = g.elevs[j * g.w + i] - ffe;
      if (diff > 0) cutCF += diff * cellSqFt;
      else fillCF += -diff * cellSqFt;
    }
  }

  // Pad dimensions in feet
  const padW = pl.pw / S.scale,
    padL = pl.ph / S.scale;
  const padAreaSF = padW * padL;

  // Average depths across the pad (used for collar calc)
  const avgCutFt = padAreaSF > 0 ? cutCF / padAreaSF : 0;
  const avgFillFt = padAreaSF > 0 ? fillCF / padAreaSF : 0;

  // Pad volumes
  const padCutCY = Math.round(cutCF / 27);
  const padFillCY = Math.round(fillCF / 27);

  // Slope collar volumes
  const collarCutCY = _slopeCollarCY(avgCutFt, padW, padL, sCut);
  const collarFillCY = _slopeCollarCY(avgFillFt, padW, padL, sFill);

  return {
    cutCY: padCutCY + collarCutCY,
    fillCY: padFillCY + collarFillCY,
    padCutCY,
    padFillCY,
    collarCutCY,
    collarFillCY,
    avgCutFt: Math.round(avgCutFt * 10) / 10,
    avgFillFt: Math.round(avgFillFt * 10) / 10,
    ffe,
  };
}

// Topo mode: click places spot elevation
function toggleTopoMode() {
  if (S.mode === 'topo') {
    setMode('select');
  } else {
    setMode('topo');
  }
  document.getElementById('btn-topo-mode').classList.toggle('on', S.mode === 'topo');
}
function handleTopoClick(w) {
  if (!S.scale) {
    alert('Set scale calibration before placing spot elevations.');
    return;
  }
  const v = prompt(
    'Elevation (ft) — use consistent datum throughout.\nAMSL (feet above sea level) works well. Relative elevations also work if all points use the same reference.',
  );
  if (v === null) return;
  const elev = parseFloat(v);
  if (isNaN(elev)) {
    alert('Enter a number.');
    return;
  }
  pushUndo();
  S.elevPts.push({ id: `ep_${++LID}`, x: w.x, y: w.y, elev });
  buildTopoGrid();
  renderElevList();
  draw();
}

function renderFFEInputs() {
  const el = document.getElementById('ffe-inputs');
  if (!el) return;
  if (!S.placements.length) {
    el.innerHTML = '<div class="empty-state">No Data Centers placed yet.</div>';
    return;
  }
  // Flood FFE note
  const _floodFFE = floodMinFFE();
  const _floodNote =
    _floodFFE != null
      ? `<div style="font-size:8.5px;color:#2563EB;padding:4px 0 6px;line-height:1.4">Flood min FFE: <b>${_floodFFE.toFixed(1)} ft AMSL</b> (BFE ${activeBFE()} ft + ${S.floodFreeboard ?? 2} ft freeboard) — overrides terrain where controlling</div>`
      : '';

  el.innerHTML = S.placements
    .map((pl) => {
      const override = (S.ffeOverride || {})[pl.id];
      const auto = _autoFFE(pl);
      const flood = floodMinFFE();
      const effective = effectiveFFE(pl);
      const source =
        override != null ? 'override' : flood != null && flood >= (auto ?? 0) ? 'flood' : 'terrain';
      const sourceLabel =
        source === 'override' ? 'manual' : source === 'flood' ? 'flood minimum' : 'terrain auto';
      return `<div style="padding:5px 0;border-bottom:1px solid var(--bg3)">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
        <span style="font-size:10px;font-weight:700;flex:1">${esc(pl.label)}</span>
        <span style="font-size:8.5px;color:var(--txt2)">${sourceLabel}</span>
      </div>
      <div style="display:flex;align-items:center;gap:5px">
        <input type="number" placeholder="${effective != null ? effective.toFixed(1) : 'Enter ft AMSL'}"
          value="${override != null ? override : ''}"
          style="width:90px;font-size:9px;padding:3px 6px"
          oninput="if(!S.ffeOverride)S.ffeOverride={};const v=parseFloat(this.value);S.ffeOverride['${pl.id}']=isNaN(v)?undefined:v;buildTopoGrid();renderFFEInputs()">
        <span style="font-size:9px;color:var(--txt2)">ft AMSL</span>
        ${
          override != null
            ? `<button style="background:none;border:none;color:var(--txt2);cursor:pointer;font-size:9px;padding:0 3px" 
          onclick="delete S.ffeOverride['${pl.id}'];buildTopoGrid();renderFFEInputs()" title="Clear override">↺</button>`
            : ''
        }
      </div>
      ${effective != null ? `<div style="font-size:8.5px;color:var(--txt2);margin-top:2px">Effective FFE: ${effective.toFixed(1)} ft</div>` : ''}
    </div>`;
    })
    .join('');
}
function renderElevList() {
  const el = document.getElementById('elev-list');
  if (!el) return;
  if (!S.elevPts.length) {
    el.innerHTML = '<div class="empty-state">No elevation points yet.</div>';
    return;
  }
  el.innerHTML = S.elevPts
    .map(
      (p, i) => `
    <div style="display:flex;align-items:center;gap:5px;padding:3px 0;border-bottom:1px solid var(--bg3);
      background:${i === S.selElevIdx ? 'rgba(37,99,235,0.07)' : 'transparent'};border-radius:3px">
      <span style="font-size:9px;color:var(--txt2);min-width:10px">${i + 1}</span>
      <input type="number" value="${p.elev}" style="width:60px;font-size:9px;padding:2px 5px"
        onchange="S.elevPts[${i}].elev=parseFloat(this.value)||0;buildTopoGrid()">
      <span style="font-size:9px;color:var(--txt2);flex:1">ft</span>
      <button style="background:none;border:none;color:var(--red);cursor:pointer;font-size:12px;line-height:1;padding:0 3px"
        onclick="pushUndo();S.elevPts.splice(${i},1);buildTopoGrid();renderElevList()">×</button>
    </div>`,
    )
    .join('');
}

function updateTopoUI() {
  const el = document.getElementById('topo-status');
  if (!el) return;
  const n = (S.elevPts || []).length;
  el.textContent =
    n < 2
      ? `${n} pt${n !== 1 ? 's' : ''} — need 2+`
      : _topoGrid
        ? `${n} pts · slope ready`
        : `${n} pts · building…`;
}

function clearTopoPoints() {
  if (!confirm('Clear all elevation points?')) return;
  pushUndo();
  S.elevPts = [];
  _topoGrid = null;
  _topoCvs = null;
  updateTopoUI;
  renderElevList();
  updateResults();
  draw();
}

// AI reads elevation labels from the site image
async function aiReadElevations() {
  const key = document.getElementById('api-key').value.trim();
  if (!key) {
    alert('Enter Anthropic API key in AI Settings.');
    return;
  }
  if (!S.img) {
    alert('Upload a site image first.');
    return;
  }
  const btn = document.getElementById('btn-ai-elev');
  btn.textContent = 'Reading…';
  btn.disabled = true;
  try {
    const MAX = 1200,
      sc = Math.min(1, MAX / Math.max(S.imgW, S.imgH));
    const aw = Math.round(S.imgW * sc),
      ah = Math.round(S.imgH * sc);
    const tc = document.createElement('canvas');
    tc.width = aw;
    tc.height = ah;
    const tx = tc.getContext('2d');
    tx.drawImage(S.img, 0, 0, aw, ah);
    // Grid overlay
    tx.strokeStyle = 'rgba(255,0,255,0.4)';
    tx.lineWidth = 1;
    tx.font = 'bold 9px Arial';
    tx.fillStyle = 'rgba(255,0,255,0.65)';
    for (let i = 0; i <= 10; i++) {
      const x = Math.round((i * aw) / 10);
      tx.beginPath;
      tx.moveTo(x, 0);
      tx.lineTo(x, ah);
      tx.stroke;
      tx.fillText(i, x + 2, 9);
    }
    for (let j = 0; j <= 10; j++) {
      const y = Math.round((j * ah) / 10);
      tx.beginPath;
      tx.moveTo(0, y);
      tx.lineTo(aw, y);
      tx.stroke;
      tx.fillText(j, 2, y + 9);
    }
    const b64 = tc.toDataURL('image/jpeg', 0.82).split(',')[1];
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-opus-4-6',
        max_tokens: 2500,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              {
                type: 'text',
                text: `This is a site plan or topographic survey drawing. A magenta grid (0–10 on each axis, left-to-right and top-to-bottom) has been overlaid.

STEP 1 — Find the contour lines. Contour lines are thin, regularly-spaced curved lines that form closed or nearly-closed shapes following the terrain. They are usually brown, tan, or grey. Index contours (every 5th line) are often slightly thicker. Do NOT confuse property lines, roads, or setback lines with contour lines — contour lines are irregular curves, not straight lines.

STEP 2 — Read the elevation labels. Elevation numbers are printed directly on the contour lines themselves (the line visually passes through the number, or the number sits right on top of the line) or immediately beside them. The numbers are always oriented to read uphill. They are usually small — 6–10pt type — and match the color of the contour line.

STEP 3 — Also record spot elevations: a number near a + symbol, × symbol, or small triangle marker.

Rules:
- Read the ACTUAL values exactly as printed — do not assume any elevation range.
- Contour interval is usually 1, 2, 5, or 10 feet. Adjacent labeled contours should differ by the interval.
- For each elevation, estimate its grid position on the magenta overlay (gx 0-10, gy 0-10).
- Only include numbers you can actually see. Do not fabricate.

Return ONLY a JSON array. No preamble, no markdown.
[{"gx":3.2,"gy":4.1,"elev":155,"conf":"high","type":"contour"},{"gx":5.0,"gy":2.8,"elev":160,"conf":"medium","type":"spot"}]

conf = "high" (clearly legible) | "medium" (partially readable) | "low" (estimated).
type = "contour" (on a contour line) | "spot" (spot elevation marker).`,
              },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) throw new Error(`${resp.status} ${await resp.text().catch(() => '')}`);
    const data = await resp.json();
    const raw = data.content?.find((b) => b.type === 'text')?.text || '[]';
    // Robust JSON extraction
    function xArr(t) {
      for (let i = 0; i < t.length; i++) {
        if (t[i] !== '[') continue;
        let d = 0,
          s = false,
          e = false;
        for (let j = i; j < t.length; j++) {
          const c = t[j];
          if (e) {
            e = false;
            continue;
          }
          if (c === '\\' && s) {
            e = true;
            continue;
          }
          if (c === '"') {
            s = !s;
            continue;
          }
          if (s) continue;
          if (c === '[' || c === '{') d++;
          else if (c === ']' || c === '}') {
            d--;
            if (!d) return t.slice(i, j + 1);
          }
        }
        break;
      }
      return '[]';
    }
    const pts = JSON.parse(xArr(raw)).filter(
      (p) => p.conf !== 'low' && typeof p.elev === 'number' && p.elev,
    );
    if (!pts.length) {
      alert(
        'No elevation labels found. The image may not have readable contour numbers, or try a higher-resolution scan.',
      );
      return;
    }
    pushUndo();
    let added = 0;
    for (const p of pts) {
      const cx = (p.gx / 10) * S.imgW,
        cy = (p.gy / 10) * S.imgH;
      if (S.elevPts.some((e) => Math.hypot(e.x - cx, e.y - cy) < 25)) continue;
      S.elevPts.push({ id: `ep_ai_${++LID}`, x: cx, y: cy, elev: p.elev });
      added++;
    }
    buildTopoGrid();
    renderElevList();
    _flashBanner(`${added} elevation point${added !== 1 ? 's' : ''} added from image`, 'vis');
  } catch (err) {
    alert('AI elevation read failed: ' + err.message);
  } finally {
    btn.textContent = 'Read Image (AI)';
    btn.disabled = false;
  }
}

// ═══ IMAGE / ZOOM / EXPORT ═══════════════════════════════════

function zoomDelta(f) {
  const cx = cv.width / (_dpr || 1) / 2,
    cy = cv.height / (_dpr || 1) / 2;
  const nz = Math.min(40, Math.max(0.04, S.zoom * f));
  const sc = nz / S.zoom;
  S.panX = cx - sc * (cx - S.panX);
  S.panY = cy - sc * (cy - S.panY);
  S.zoom = nz;
  draw();
}
function loadImg(input) {
  const f = input.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => {
    S.img = img;
    S.imgW = img.naturalWidth;
    S.imgH = img.naturalHeight;
    URL.revokeObjectURL(url);
    resize();
    zoomFit();
    hideDropZone();
    _syncUploadLabel();
    const tb = document.getElementById('img-toolbar');
    if (tb) tb.style.display = 'flex';
    // Auto-calibrate if API key is already set
    const k = document.getElementById('api-key').value.trim();
    if (k && k.startsWith('sk-')) setTimeout(() => autoCalibrate, 300);
  };
  img.onerror = () => alert('Failed to load image.');
  img.src = url;
}

function zoomFit() {
  const w = carea.clientWidth || Math.round(cv.width / (_dpr || 1));
  const h = carea.clientHeight || Math.round(cv.height / (_dpr || 1));
  if (Math.round(cv.width) !== Math.round(w * (_dpr || 1))) {
    cv.width = Math.round(w * (_dpr || 1));
    cv.height = Math.round(h * (_dpr || 1));
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
  }
  if (!S.img) {
    S.zoom = 1;
    S.panX = 30;
    S.panY = 30;
    draw();
    return;
  }
  const m = 60;
  S.zoom = Math.min((w - m * 2) / S.imgW, (h - m * 2) / S.imgH);
  S.panX = (w - S.imgW * S.zoom) / 2;
  S.panY = (h - S.imgH * S.zoom) / 2;
  draw();
}

// ═══ PDF REPORT GENERATOR ════════════════════════════════════════

// Returns a human-readable architectural/civil scale string for report printing
// Determines the best-fit standard scale based on px/ft ratio and assumed 7" wide print
function _getArchScale(scale) {
  if (!scale) return '';
  // Standard civil scales (1 inch = X feet)
  const civScales = [10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 240, 300, 400, 500];
  // Report image is ~840px wide (letter page - margins at 96dpi ~ 840px)
  const printWidthPx = 840;
  // If parcel exists, use its extent; else use image width
  let worldWidthFt = 0;
  if (S.envelope && S.envelope.length >= 3) {
    const bb = bBox(S.envelope);
    worldWidthFt = bb.w / scale;
  } else if (S.img) {
    worldWidthFt = S.imgW / scale;
  }
  if (!worldWidthFt) return '';
  // At what scale does the world width fit in 840px at 96dpi?
  // printWidthPx = worldWidthFt / inchesPerFoot * 96
  // best scale S: worldWidthFt/S * 96 ≈ printWidthPx → S = worldWidthFt*96/printWidthPx
  const idealScale = (worldWidthFt * 96) / printWidthPx;
  // Find nearest standard civil scale
  const best = civScales.reduce((prev, curr) =>
    Math.abs(curr - idealScale) < Math.abs(prev - idealScale) ? curr : prev,
  );
  return `1" = ${best}'-0"`;
}
// ═══════════════════════════════════════════════════════════════
// REPORT OPTIONS — section picker before export
// ═══════════════════════════════════════════════════════════════

const RPT_SECTIONS = [
  {
    key: 'exec_summary',
    label: 'Executive Summary',
    desc: 'Narrative assessment + recommended actions',
    slow: false,
  },
  {
    key: 'site_overview',
    label: '01 · Site Overview',
    desc: 'Plan image, legend, site dimensions',
    slow: false,
  },
  {
    key: 'program',
    label: '02 · Program & Site Evolution',
    desc: 'Phase/building tables, plan views with narrative, design drivers',
    slow: true,
  },
  {
    key: 'infrastructure',
    label: '03 · Power & Infra',
    desc: 'Substations + MV duct bank routing',
    slow: false,
  },
  {
    key: 'regulatory',
    label: '04 · Regulatory & Permitting',
    desc: 'Zoning, constraints, narratives, permit timeline',
    slow: false,
  },
  {
    key: 'hazards',
    label: '04a · Hazards & Insurance',
    desc: 'ASCE 7-22 parameters + insurance triggers',
    slow: false,
  },
  {
    key: 'financial',
    label: '05 · Financial',
    desc: 'Cost breakdown: site, substation, DCs, soft costs',
    slow: false,
  },
  {
    key: 'schedule',
    label: '06 · Schedule',
    desc: 'Project schedule (TBD — awaiting Translate schedules)',
    slow: false,
  },
  {
    key: 'risk_register',
    label: '07 · Risk Register',
    desc: 'Phase-level risk items + mitigation actions',
    slow: false,
  },
];

// Default: all sections on
let _rptSelected = new Set(RPT_SECTIONS.map((s) => s.key));

function openReportOptions() {
  const list = document.getElementById('rpt-section-list');
  if (!list) return;

  list.innerHTML = RPT_SECTIONS.map(
    (s) => `
    <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid ${_rptSelected.has(s.key) ? '#3B82F6' : '#E5E7EB'};border-radius:5px;cursor:pointer;background:${_rptSelected.has(s.key) ? '#EFF6FF' : '#fff'};transition:all 0.1s" id="rpt-lbl-${s.key}">
      <input type="checkbox" id="rpt-cb-${s.key}" value="${s.key}" ${_rptSelected.has(s.key) ? 'checked' : ''} onchange="rptToggle('${s.key}')" style="margin-top:1px;flex-shrink:0;accent-color:#3B82F6">
      <div>
        <div style="font-size:9.5px;font-weight:600;color:#111827">${s.label}${s.slow ? ' <span style="font-size:7.5px;background:#FEF3C7;color:#92400E;padding:1px 4px;border-radius:2px">⏱ slow</span>' : ''}</div>
        <div style="font-size:8px;color:#6B7280;margin-top:1px">${s.desc}</div>
      </div>
    </label>`,
  ).join('');

  _rptUpdateCount();
  const dlg = document.getElementById('dlg-report-opts');
  if (dlg) {
    dlg.showModal();
  }
}

function rptToggle(key) {
  _rptSelected.has(key) ? _rptSelected.delete(key) : _rptSelected.add(key);
  const lbl = document.getElementById('rpt-lbl-' + key);
  if (lbl) {
    lbl.style.borderColor = _rptSelected.has(key) ? '#3B82F6' : '#E5E7EB';
    lbl.style.background = _rptSelected.has(key) ? '#EFF6FF' : '#fff';
  }
  _rptUpdateCount();
}

function rptSelAll(on) {
  RPT_SECTIONS.forEach((s) => {
    if (on) _rptSelected.add(s.key);
    else _rptSelected.delete(s.key);
    const cb = document.getElementById('rpt-cb-' + s.key);
    if (cb) cb.checked = on;
    const lbl = document.getElementById('rpt-lbl-' + s.key);
    if (lbl) {
      lbl.style.borderColor = on ? '#3B82F6' : '#E5E7EB';
      lbl.style.background = on ? '#EFF6FF' : '#fff';
    }
  });
  _rptUpdateCount();
}

function rptSelPreset(preset) {
  // 'quick' = everything except slow canvas sections
  const quickKeys = new Set(RPT_SECTIONS.filter((s) => !s.slow).map((s) => s.key));
  RPT_SECTIONS.forEach((s) => {
    const on = preset === 'quick' ? quickKeys.has(s.key) : true;
    if (on) _rptSelected.add(s.key);
    else _rptSelected.delete(s.key);
    const cb = document.getElementById('rpt-cb-' + s.key);
    if (cb) cb.checked = on;
    const lbl = document.getElementById('rpt-lbl-' + s.key);
    if (lbl) {
      lbl.style.borderColor = on ? '#3B82F6' : '#E5E7EB';
      lbl.style.background = on ? '#EFF6FF' : '#fff';
    }
  });
  _rptUpdateCount();
}

function _rptUpdateCount() {
  const el = document.getElementById('rpt-sel-count');
  if (el) el.textContent = _rptSelected.size + ' of ' + RPT_SECTIONS.length + ' sections selected';
}

function _rptToast(msg) {
  let t = document.getElementById('rpt-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'rpt-toast';
    Object.assign(t.style, {
      position: 'fixed',
      bottom: '22px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: '#1A1A2E',
      color: '#fff',
      padding: '9px 20px',
      borderRadius: '6px',
      fontSize: '11px',
      fontFamily: 'inherit',
      fontWeight: '600',
      letterSpacing: '.06em',
      zIndex: '9999',
      boxShadow: '0 4px 20px rgba(0,0,0,.35)',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity .15s',
    });
    document.body.appendChild(t);
  }
  if (msg) {
    t.textContent = msg;
    t.style.opacity = '1';
  } else {
    t.style.opacity = '0';
  }
}
function rptGenerate() {
  if (!_rptSelected.size) {
    alert('Select at least one section.');
    return;
  }
  const _d = document.getElementById('dlg-report-opts');
  const _btn = _d ? _d.querySelector('button[onclick="rptGenerate()"]') : null;
  if (_btn) {
    _btn.disabled = true;
    _btn.textContent = '⏳ Generating…';
  }
  if (_d) _d.close();
  _rptToast('Building report — this takes a few seconds…');
  generateReport(_rptSelected)
    .catch((e) => alert('Report error: ' + e.message))
    .finally(() => {
      _rptToast(null);
      if (_btn) {
        _btn.disabled = false;
        _btn.textContent = '▶ Generate Report';
      }
    });
}

function _filterReportHTML(html, sel) {
  const ALL_KEYS = [
    'exec_summary',
    'site_overview',
    'program',
    'infrastructure',
    'regulatory',
    'hazards',
    'financial',
    'schedule',
    'risk_register',
  ];
  let out = html;
  ALL_KEYS.forEach((key) => {
    if (!sel.has(key)) {
      const re = new RegExp(
        '<!--\\s*rpt:' + key + '\\s*-->[\\s\\S]*?<!--\\s*/rpt:' + key + '\\s*-->',
        'g',
      );
      out = out.replace(re, '');
    }
  });
  return out;
}

async function generateReport(_sel) {
  const sel = _sel instanceof Set ? _sel : new Set(RPT_SECTIONS.map((s) => s.key));
  if (!S.phases.length && !S.placements.length) {
    alert('No data to report — configure phases and place buildings first.');
    return;
  }

  // ── Canvas snapshot: capture current view as-is (no re-render to avoid freeze) ──
  // The canvas already shows the full site plan; just capture it directly.
  await new Promise((r) => setTimeout(r, 20)); // yield — let dialog close + repaint
  // Canvas snapshot: only if user opted in (unchecked by default to avoid freeze)
  let snap = null;
  const _snapRequested = document.getElementById('rpt-include-snap')?.checked || false;
  if (_snapRequested && typeof cv !== 'undefined' && cv.toDataURL && cv.width > 0) {
    await new Promise((r) => setTimeout(r, 50)); // extra yield before encode
    try {
      const _dpr2 = typeof _dpr !== 'undefined' ? _dpr || 1 : 1;
      const _cw = cv.width / _dpr2,
        _ch = cv.height / _dpr2;
      const _maxW = 1400;
      const _sc = Math.min(1, _maxW / _cw);
      if (_sc < 1) {
        const _oc = document.createElement('canvas');
        _oc.width = Math.round(_cw * _sc);
        _oc.height = Math.round(_ch * _sc);
        _oc.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, _oc.width, _oc.height);
        snap = _oc.toDataURL('image/jpeg', 0.75);
      } else {
        snap = cv.toDataURL('image/jpeg', 0.75);
      }
    } catch (e) {
      console.warn('snap error:', e);
    }
  }

  // ── Phase plan data: built from JS state, no canvas render per phase ──────────
  const _phaseViews = [];
  for (let _pi = 0; _pi < S.phases.length; _pi++) {
    const _ph = S.phases[_pi];
    const _pr = phaseCalc(_ph) || {};
    const _pls = S.placements.filter((p) => p.phaseId === _ph.id);
    _phaseViews.push({
      label: _ph.label || 'P' + (_pi + 1),
      color: _ph.color || '#3B82F6',
      grossMW: _ph.grossMW || 0,
      itMW: Math.round(_pr.itLoad || 0),
      nDCs: _pr.nDCs || 0,
      halls: _pr.halls || 0,
      cumGrossMW: S.phases.slice(0, _pi + 1).reduce((a, p) => a + (p.grossMW || 0), 0),
      cumDCs: _pls.length,
      phaseIdx: _pi,
      totalPhases: S.phases.length,
      dataUrl: null, // no per-phase canvas snapshot — avoids freeze
      buildings: _pls.map((pl) => ({
        label: pl.label,
        template: pl.template,
        halls: pl.dh || 4,
        siteW: pl.siteWFt,
        siteL: pl.siteLFt,
        grossMW: pl.grossMWDC || 0,
      })),
    });
  }

  // ── Gather ────────────────────────────────────────────────────
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const hz = S.siteHazards || {};
  const phases = S.phases || [];
  const placed = S.placements || [];
  const subs = S.substations || [];
  const layers = (S.layers || []).filter((l) => l.type !== 'contour' && l.type !== 'dimension');
  const mvRoutes = S.mvRoutes || [];
  const ponds = S.ponds || [];

  const totalGrossMW = phases.reduce((s, ph) => s + ph.grossMW, 0);
  const constraintLayers = layers.filter((l) => l.polys.length && l.type !== 'project_boundary');
  const propBoundary = layers.find((l) => l.type === 'project_boundary');
  const parcelAc =
    propBoundary && S.scale
      ? propBoundary.polys.reduce(
          (s, poly) =>
            s +
            Math.abs(
              poly.reduce((a, p, i, arr) => {
                const n = arr[(i + 1) % arr.length];
                return a + p.x * n.y - n.x * p.y;
              }, 0) / 2,
            ) /
              (S.scale * S.scale * 43560),
          0,
        )
      : null;
  // Buildable area: use pixel-counting calc if property boundary layers exist
  const _pbLayersR = layers.filter(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length,
  );
  await new Promise((r) => setTimeout(r, 0)); // yield before acreage calc
  const _bldAcR = cachedBuildableAc();
  const _cfAcRcache = cachedCutFillAc();
  const _grossParcelAcR =
    _pbLayersR.length && S.scale
      ? _pbLayersR
          .flatMap((l) => l.polys)
          .reduce(
            (s, poly) =>
              s +
              Math.abs(
                poly.reduce((a, p, i, ar) => {
                  const n = ar[(i + 1) % ar.length];
                  return a + (p.x * n.y - n.x * p.y);
                }, 0) / 2,
              ) /
                (S.scale * S.scale * 43560),
            0,
          )
      : null;
  const devAc =
    _bldAcR ||
    _grossParcelAcR ||
    (S.scale && S.envelope?.length >= 3
      ? Math.abs(
          S.envelope.reduce((s, p, i, arr) => {
            const n = arr[(i + 1) % arr.length];
            return s + p.x * n.y - n.x * p.y;
          }, 0) / 2,
        ) /
        (S.scale * S.scale * 43560)
      : null);

  const allConflicts = [];
  placed.forEach((pl) =>
    (pl.cDetails || []).forEach((d) => {
      if (!d.overridden) allConflicts.push({ dc: pl.label, ...d });
    }),
  );
  const phase1Blocks = allConflicts.filter((d) => d.phase1);
  const sbViolations = placed.filter((pl) => (pl.sbWarnings || []).length > 0);
  const _impacted = _impactedConstraintTypes();
  const crossedImpacted = constraintLayers.filter(
    (l) =>
      _impacted.has(l.id) &&
      l.type !== 'project_boundary' &&
      l.type !== 'contour' &&
      l.type !== 'dimension',
  );

  // MV summary
  const mvByDC = {};
  mvRoutes.forEach((r) => {
    const k = r.dcLabel;
    if (!mvByDC[k]) mvByDC[k] = { A: 0, B: 0, crossings: [] };
    const ft = S.scale ? Math.round(pathLen(r.segs) / S.scale) : 0;
    mvByDC[k][r.leg] = ft;
    (r.crossings || []).forEach((cx) => mvByDC[k].crossings.push({ leg: r.leg, ...cx }));
  });

  // Risk score
  const riskScore = phase1Blocks.length * 3 + allConflicts.length + sbViolations.length;
  const risk =
    riskScore === 0
      ? { label: 'Low', col: '#16A34A' }
      : riskScore < 4
        ? { label: 'Medium', col: '#B45309' }
        : { label: 'High', col: '#DC2626' };

  // Flood FFE
  const bfeVal = activeBFE();
  const floodFFE = bfeVal != null ? bfeVal + (S.floodFreeboard ?? 2) : null;

  // ── CSS ───────────────────────────────────────────────────────

  // ── Pre-computed ganttItems for permit schedule ──────────────────
  const ganttItems = (() => {
    const items = [];
    const state = (S.siteHazards && S.siteHazards.state) || '';
    const cxImpacted = crossedImpacted; // from earlier in function

    // Base permits (always required)
    var bpKeys = ['stormwater', 'building', 'air', 'air_rice', 'air_nsps', 'ast'];
    bpKeys.forEach(function (k) {
      const pt = BASE_PERMITS[k];
      if (!pt) return;
      items.push({
        name: pt.name,
        min: pt.min,
        max: pt.max,
        phase1: !!pt.phase1,
        agency: 'Federal/State',
        cat: 'base',
        note: pt.note || '',
      });
    });

    // Constraint-based permits
    cxImpacted.forEach(function (ly) {
      const pt = PERMIT_TIMES[ly.type];
      if (!pt) return;
      items.push({
        name: esc(pt.name),
        min: pt.min,
        max: pt.max,
        phase1: !!pt.phase1,
        agency: pt.agency || 'USACE/State',
        cat: 'constraint',
        note: pt.note || '',
      });
    });

    // State-specific permits
    var _stateCodeMap = {
      Indiana: 'IN',
      Oklahoma: 'OK',
      Texas: 'TX',
      Alabama: 'AL',
      Virginia: 'VA',
      'New York': 'NY',
      Mississippi: 'MS',
      Nevada: 'NV',
      Washington: 'WA',
      Oregon: 'OR',
      Georgia: 'GA',
      'North Carolina': 'NC',
      Florida: 'FL',
      Arizona: 'AZ',
      Colorado: 'CO',
      Ohio: 'OH',
      Illinois: 'IL',
      Pennsylvania: 'PA',
      Michigan: 'MI',
      Wisconsin: 'WI',
      Minnesota: 'MN',
      Iowa: 'IA',
      Missouri: 'MO',
      Nebraska: 'NE',
      Kansas: 'KS',
      Tennessee: 'TN',
      Kentucky: 'KY',
      'South Carolina': 'SC',
      Arkansas: 'AR',
      Louisiana: 'LA',
    };
    var _stateCode = _stateCodeMap[state] || state.slice(0, 2).toUpperCase();
    var stateKeys = Object.keys(PERMIT_TIMES).filter(function (k) {
      return k.startsWith('_' + _stateCode + '_');
    });
    stateKeys.forEach(function (k) {
      const pt = PERMIT_TIMES[k];
      if (!pt) return;
      // Only add if relevant to crossed constraints
      const isWetland = cxImpacted.some(function (l) {
        return l.type.startsWith('wetland');
      });
      const isFlood = cxImpacted.some(function (l) {
        return l.type.startsWith('flood');
      });
      if (k.includes('_wetland') && !isWetland) return;
      if (k.includes('_flood') && !isFlood) return;
      if (k.includes('_stormwater')) return; // base already covered
      items.push({
        name: esc(pt.name),
        min: pt.min,
        max: pt.max,
        phase1: !!pt.phase1,
        agency: pt.agency || state + ' State Agency',
        cat: 'state',
        note: pt.note || '',
      });
    });

    // Generator air permit — use generator calc
    const genCalc = calcGenEmissions(phases);
    if (genCalc) {
      const isLargeSource = genCalc.noxTPY_t2 > GEN_AIR.majorSourceNNSR;
      const airPt = {
        name:
          'Air Quality / NSR — ' +
          genCalc.totalGen +
          ' generators (' +
          genCalc.totalHP.toLocaleString() +
          ' HP total)',
        min: isLargeSource ? 6 : 2,
        max: isLargeSource ? 18 : 9,
        phase1: true,
        agency: 'State Air Agency / EPA',
        cat: 'air',
        note: isLargeSource
          ? 'CAUTION: Generator fleet may approach or exceed major source NSR thresholds. Engage air quality consultant before permit application.'
          : 'Minor source air permit likely required. RICE NESHAP and NSPS Subpart IIII apply to all engines.',
      };
      items.push(airPt);
      if (state === 'Virginia') {
        items.push({
          name: 'Virginia DEQ Air Permit (mNSR) — data center specific',
          min: 3,
          max: 9,
          phase1: true,
          agency: 'Virginia DEQ',
          cat: 'state',
          note: 'VA caps emergency generators at 500 hrs/year total. 5-year aggregation window for phases. Northern Virginia (Loudoun/Prince William): approaching serious NAA, 50 TPY NOx threshold may apply. Engage VA DEQ pre-application meeting early.',
        });
      }
      // SPCC / AST
      const tankGal = genCalc.totalGen * (eqGet('Model T', 'genTank') || 2000);
      if (tankGal >= 660) {
        items.push({
          name:
            'SPCC Plan + State AST Registration (' + Math.round(tankGal / 1000) + 'k gal total)',
          min: 1,
          max: 3,
          phase1: false,
          agency: 'EPA + State',
          cat: 'base',
          note: 'SPCC plan required if total AST capacity ≥1,320 gal. PE-certified. State AST registration required in most states (threshold varies 110-660 gal). Secondary containment 110% of largest single tank.',
        });
      }
    }

    // Unknown state — add a research action item
    const coveredStateKeys = Object.keys(PERMIT_TIMES)
      .filter(function (k) {
        return k.startsWith('_');
      })
      .map(function (k) {
        return k.split('_')[1];
      });
    const stateIsCovered =
      !state ||
      coveredStateKeys.some(function (a) {
        return a === _stateCode;
      });
    if (!stateIsCovered) {
      items.push({
        name: 'State-Specific Permits — Research Required',
        min: 1,
        max: 12,
        phase1: true,
        agency: state + ' State Agency',
        cat: 'state',
        note: 'This state does not yet have pre-populated permit data in the tool. Before publishing a report for this site, research: (1) State 401 Water Quality Certification process and timeline, (2) State stormwater construction permit (equivalent of NPDES CGP), (3) State air permit for generators, (4) Any state-specific wetland programs beyond federal Section 404. Coordinate with your EOR to identify additional state-specific requirements.',
      });
    }
    return items;
  })();

  // ── Executive-level constraint context (for report section 04) ───────────────
  const CONSTRAINT_CONTEXT = {
    flood_floodway: {
      bg: 'A FEMA regulatory floodway is the channel of a watercourse and the adjacent land areas that must remain free of encroachment in order to discharge the base flood without cumulatively increasing the water surface elevation. It is the most restrictive flood zone designation and is federally regulated under 44 CFR §60.3.',
      consequence:
        'No fill, grading, or structures are permitted in a regulatory floodway without a CLOMR (Conditional Letter of Map Revision) and a no-rise certification from a licensed engineer. Violating this restriction exposes the project to FEMA enforcement, potential loan denial for federally-backed financing, and mandatory flood insurance disqualification.',
    },
    flood_ae: {
      bg: 'FEMA Zone AE is the 100-year floodplain with a defined Base Flood Elevation (BFE). It covers areas with a 1% annual chance of flooding. Development is permitted but strictly regulated under the National Flood Insurance Program (NFIP) and local floodplain ordinances.',
      consequence:
        'Finished floor elevation must be at least BFE + 2 ft per IBC, or BFE + 3 ft if FM Global insured. Fill placed in Zone AE must compensate for displaced flood storage (compensatory storage requirement). A CLOMR is typically required before construction begins — this runs 6–12 months and must be initiated at or before site close.',
    },
    flood_a: {
      bg: 'FEMA Zone A is the 100-year floodplain without a defined BFE. A licensed engineer must determine the BFE through a hydrologic and hydraulic (H&H) study before the finished floor elevation can be set.',
      consequence:
        'This introduces a 3–6 month study lead time before design can begin. A CLOMR is almost always required. Combined with the study, total timeline is 9–18 months — one of the most common Phase 1 schedule killers on greenfield campuses.',
    },
    wetland_jd: {
      bg: 'A USACE Approved Jurisdictional Determination (JD) has confirmed that this wetland is subject to federal jurisdiction under Section 404 of the Clean Water Act. The JD is legally binding on the Corps for 5 years. Any fill or grading that impacts jurisdictional wetlands requires a Section 404 permit from the Army Corps of Engineers and a Section 401 Water Quality Certification from the state.',
      consequence:
        'Wetland impacts cannot be unilaterally avoided after an Approved JD — even partial impacts require a Nationwide Permit (NWP 39 or NWP 57 for infrastructure) or an Individual Permit. Unauthorized impacts create criminal liability under the Clean Water Act (33 U.S.C. §1319). If impacts cannot be avoided, compensatory mitigation through a USACE-approved mitigation bank is required. For Phase 1 planning, any buildings, roads, or MV routes within or adjacent to jurisdictional wetlands must be evaluated immediately.',
    },
    wetland_nwi: {
      bg: 'The USFWS National Wetland Inventory (NWI) has flagged this area as a potential wetland based on aerial imagery and historical data. NWI is a screening tool — it is NOT a jurisdictional determination and does not carry regulatory authority. Many NWI-mapped areas are ultimately found to be non-jurisdictional after a field delineation.',
      consequence:
        'Until a licensed wetland biologist completes a field delineation and USACE issues an Approved JD, this area must be treated as jurisdictional for planning purposes. Designing buildings or MV routes through this area before a JD is completed carries schedule risk: if the JD confirms jurisdiction, the design must be revised. Field delineation + Approved JD typically takes 60–120 days after field work is initiated.',
    },
    wetland: {
      bg: 'A potential wetland has been identified in this area. The classification and federal jurisdictional status have not yet been confirmed by a licensed biologist or the Army Corps of Engineers.',
      consequence:
        'Treat as jurisdictional until confirmed otherwise. Commission a field delineation and USACE JD before finalizing any layout, MV routing, or construction documents in or near this area. This is a Phase 1 critical path item.',
    },
    gas_hp: {
      bg: 'A high-pressure natural gas pipeline (MAOP > 250 PSI) runs through or adjacent to the site. The blast radius of a high-pressure gas pipeline failure can extend hundreds of feet from the centerline depending on diameter, pressure, and product. PHMSA §192 regulates pipeline safety and establishes setbacks for structures in close proximity.',
      consequence:
        'No occupied structure, BESS, or generator can be placed within the calculated blast radius. This is a HARD block — not subject to variance or mitigation. The blast radius must be calculated by a qualified pipeline engineer using ASME B31.8 methods. Coordinate with the pipeline operator immediately to confirm MAOP, diameter, and operating pressure, as the blast radius calculation depends on these parameters.',
    },
    gas_ip: {
      bg: 'An intermediate-pressure gas pipeline (MAOP 60–250 PSI) runs through or adjacent to the site. A 100-foot minimum setback from the centerline applies per .',
      consequence:
        'No occupied structure, BESS, or generator is permitted within 100 ft of the pipeline centerline. All MV crossings require either an aerial trestle (preferred) or a steel-cased bore with written pipeline operator consent. An 811 excavation notice is required for any work within 25 ft.',
    },
    line_345kv: {
      bg: 'A 345 kV high-voltage transmission line runs through or adjacent to this site. A 200-foot EMF setback from the conductor centerline is required per .',
      consequence:
        'Buildings, BESS, and occupied structures must maintain the 200-ft setback from the conductor centerline. If the layout requires crossing or paralleling the transmission line, a crossing agreement with the utility operator is required (12–24 months). Undergrounding at 345 kV is technically feasible at approximately $3–6M per mile. Relocation of aerial transmission lines requires utility board approval and a separate ITC (infrastructure transfer and crossing) agreement.',
    },
    line_138kv: {
      bg: 'A 138 kV high-voltage transmission line runs through or adjacent to this site. A 100-foot EMF setback from the conductor centerline applies per .',
      consequence:
        'The 100-ft setback applies to all buildings and equipment pads. MV crossings require a utility operator crossing permit. Undergrounding at 138 kV is routine in suburban environments at $1–3M per mile. If relocation is needed to accommodate the layout, initiate the agreement with the utility operator at the start of site selection — these take 12–18 months.',
    },
    railroad: {
      bg: 'An active railroad runs through or adjacent to the site. Rail crossings and construction near active rail require an agreement with the railroad operator and coordination with the relevant state Public Utilities Commission (PUC).',
      consequence:
        'No construction is permitted within 25 ft of an active rail centerline without flagging and railroad operator insurance. Any grade crossing for roads or MV ductbank requires a Class 1 railroad or short-line PUC crossing permit — allow 6–12 months. Vibration isolation measures are required for buildings within 200 ft of active main line tracks.',
    },
    wetland_stream: {
      bg: 'A stream with an identified Ordinary High Water Mark (OHWM) is present on or adjacent to the site. Streams with an OHWM are jurisdictional Waters of the U.S. under Section 404 of the Clean Water Act. Additional state riparian buffer requirements may also apply.',
      consequence:
        'No grading, fill, or structures are permitted below the OHWM without a Section 404 permit. State riparian buffers typically extend 50–200 ft from the OHWM depending on the state — Virginia requires 100-ft RPA buffers in Chesapeake Bay localities, Indiana requires 75 ft on certain streams. Any MV crossing must use HDD from upland to upland at least 4 ft below the stream invert.',
    },
    archaeological: {
      bg: 'An archaeological or cultural resources survey has identified this area as having potential for significant archaeological resources. Federal law (NHPA Section 106) and many state laws require evaluation and protection of eligible archaeological sites before construction.',
      consequence:
        'No ground disturbance is permitted until a Phase I archaeological survey is complete and the State Historic Preservation Office (SHPO) has issued a finding. If resources are found, Phase II evaluation is required, and potentially Phase III mitigation — this can add 6–24 months to the schedule. There is no engineering workaround for confirmed significant resources; avoidance or mitigation are the only options.',
    },
    easement: {
      bg: 'A recorded easement — utility, access, drainage, or other — encumbers this portion of the site. Easement holders have legal rights that typically restrict or prohibit development within the easement area.',
      consequence:
        "No grading, structures, or buried utilities are permitted within the easement footprint without written consent from the easement holder. Coordinate with the title company and review the exact easement language. Some easements permit limited development with the holder's written consent; others are absolute restrictions.",
    },
  };

  const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Inter',system-ui,sans-serif;font-size:10px;color:#111827;background:#fff;-webkit-font-smoothing:antialiased;line-height:1.6}
    .page{max-width:860px;margin:0 auto;padding:44px 40px}
    @media print{.page{padding:20px 24px}.no-print{display:none!important}@page{margin:.4in;size:letter}}

    /* ── TYPE SCALE (4 tiers: 24 › 12 › 10 › 7.5) ── */
    .t-display{font-size:24px;font-weight:700;letter-spacing:-.4px;line-height:1.15}
    .t-section{font-size:12px;font-weight:700;color:#111827}
    .t-body{font-size:10px;line-height:1.65;color:#374151}
    .t-caption{font-size:7.5px;color:#6B7280}
    .t-label{font-size:7.5px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:#9CA3AF}
    .t-mono{font-family:'SF Mono','Fira Mono','Courier New',monospace;font-variant-numeric:tabular-nums}

    /* ── COVER ── */
    .cov{padding:30px 0 24px;border-bottom:2.5px solid #111827;margin-bottom:28px}
    .cov-brand{font-size:7.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#9CA3AF;margin-bottom:10px}
    .cov-meta{display:flex;flex-wrap:wrap;gap:0;margin-top:16px;border-top:1px solid #E5E7EB;padding-top:14px}
    .cov-kv{padding-right:20px;margin-right:20px;border-right:1px solid #E5E7EB}
    .cov-kv:last-child{border-right:none}
    .cov-kv .k{font-size:7.5px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:#9CA3AF;margin-bottom:3px}
    .cov-kv .v{font-size:12px;font-weight:600;color:#111827}
    .verdict{display:inline-flex;align-items:center;gap:5px;font-size:8px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;padding:3px 10px;border-radius:2px;border:1.5px solid;margin-left:10px;vertical-align:middle}
    .verdict-low{color:#15803D;border-color:#15803D;background:#F0FDF4}
    .verdict-med{color:#92400E;border-color:#D97706;background:#FFFBEB}
    .verdict-hi{color:#DC2626;border-color:#DC2626;background:#FFF5F5}

    /* ── SECTIONS ── */
    .sec{margin-bottom:26px}
    .sec-head{display:flex;align-items:baseline;gap:8px;border-bottom:1.5px solid #111827;padding-bottom:5px;margin-bottom:14px}
    .sec-n{font-size:7.5px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9CA3AF;white-space:nowrap}
    .sec-t{font-size:12px;font-weight:700;color:#111827}
    .subsec{font-size:8px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#6B7280;margin:14px 0 6px;border-bottom:1px solid #F3F4F6;padding-bottom:4px}

    /* ── KV CARDS ── */
    .kv-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:7px;margin-bottom:14px}
    .kvc{background:#F9FAFB;border:1px solid #E5E7EB;border-radius:3px;padding:8px 10px}
    .kvc.hi{background:#FFF5F5;border-color:#FECACA}
    .kvc.ok{background:#F0FDF4;border-color:#BBF7D0}
    .kvc.warn{background:#FFFBEB;border-color:#FDE68A}
    .kvc .k{font-size:7.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9CA3AF;margin-bottom:4px}
    .kvc .v{font-size:16px;font-weight:600;color:#111827;line-height:1.1}
    .kvc .u{font-size:8px;color:#6B7280;font-weight:400}

    /* ── SITE PLAN IMAGE ── */
    .plan-wrap{border:1px solid #E5E7EB;border-radius:3px;overflow:hidden;background:#F8FAFC;margin-bottom:8px}
    .plan-img{width:100%;max-height:460px;object-fit:contain;object-position:center;display:block}
    .plan-leg{display:flex;flex-wrap:wrap;gap:4px 12px;padding:7px 10px;border-top:1px solid #F3F4F6;background:#FAFAFA}
    .leg-i{display:flex;align-items:center;gap:4px}
    .leg-dot{width:8px;height:8px;border-radius:1px;flex-shrink:0}

    /* ── TABLES ── */
    table{width:100%;border-collapse:collapse;font-size:9.5px}
    th{font-size:7.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF;padding:5px 10px 5px 0;border-bottom:1.5px solid #E5E7EB;text-align:left;white-space:nowrap}
    td{padding:6px 10px 6px 0;border-bottom:1px solid #F3F4F6;color:#374151;vertical-align:top}
    tr:last-child td{border-bottom:none}
    td.b{font-weight:700;color:#111827}
    td.r{text-align:right;font-variant-numeric:tabular-nums}
    td.xs{font-size:8px;color:#6B7280}
    .tbl{border:1px solid #E5E7EB;border-radius:3px;overflow:hidden;margin-bottom:12px}
    .tbl table{margin:0}
    .tbl th{padding-left:10px;background:#FAFAFA}
    .tbl td{padding-left:10px}
    .tbl tr:last-child td{border-bottom:none}
    .ph-dot{width:7px;height:7px;border-radius:1px;display:inline-block;vertical-align:middle;margin-right:4px;flex-shrink:0}

    /* ── BADGES ── */
    .bd{font-size:7px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;padding:2px 5px;border-radius:2px;display:inline-block;white-space:nowrap}
    .bd-r{background:#FEE2E2;color:#DC2626}
    .bd-nb{background:#F3F4F6;color:#6B7280}.bd-g{background:#DCFCE7;color:#15803D}
    .bd-a{background:#FEF3C7;color:#92400E}.bd-b{background:#DBEAFE;color:#1D4ED8}
    .bd-gr{background:#F3F4F6;color:#4B5563}.bd-p1{background:#DC2626;color:#fff}
    .bd-nb{background:#DCFCE7;color:#15803D}

    /* ── CALLOUTS ── */
    .co{border-left:3px solid;padding:8px 12px;border-radius:0 3px 3px 0;font-size:9.5px;margin-bottom:12px;line-height:1.55}
    .co.ok{border-color:#16A34A;background:#F0FDF4}
    .co.warn{border-color:#DC2626;background:#FFF8F8}
    .co.info{border-color:#2563EB;background:#EFF6FF}
    .co.amber{border-color:#D97706;background:#FFFBEB}

    /* ── HAZARD CARDS ── */
    .haz-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:7px;margin:10px 0}
    .haz-c{border:1px solid #E5E7EB;border-radius:3px;padding:8px 10px}
    .haz-c.alert{border-color:#FCA5A5;background:#FFF5F5}
    .haz-k{font-size:7.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9CA3AF;margin-bottom:3px}
    .haz-v{font-size:11px;font-weight:700;color:#111827;line-height:1.2}
    .haz-s{font-size:7.5px;color:#6B7280;margin-top:1px}

    /* ── GANTT ── */
    .gt{border:1px solid #E5E7EB;border-radius:3px;overflow:hidden}
    .gt-head{display:grid;grid-template-columns:170px 1fr 64px;align-items:center;padding:5px 10px;background:#FAFAFA;border-bottom:1.5px solid #E5E7EB}
    .gt-head span{font-size:7.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#9CA3AF}
    .gt-row{display:grid;grid-template-columns:170px 1fr 64px;align-items:center;padding:5px 10px;border-bottom:1px solid #F3F4F6;gap:8px}
    .gt-row:last-child{border-bottom:none}
    .gt-row.p1{background:#FFF8F8}
    .gt-name{font-size:8px;font-weight:500;color:#374151;line-height:1.3}
    .gt-lbl{font-size:7.5px;color:#9CA3AF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .gt-track{position:relative;height:8px;background:#F3F4F6;border-radius:2px;overflow:hidden}
    .gt-bar{position:absolute;top:0;left:0;height:100%;border-radius:2px}
    .gt-bar.p1{background:rgba(252,165,165,1)}
    .gt-bar.std{background:rgba(252,211,77,1)}
    .gt-bar.base{background:rgba(147,197,253,1)}
    .gt-bar.bg{opacity:.35}
    .gt-dur{font-size:8px;font-weight:600;color:#6B7280;text-align:right;font-variant-numeric:tabular-nums}
    .gt-axis{display:flex;justify-content:space-between;padding:3px 10px 3px 178px;background:#FAFAFA;border-top:1px solid #F3F4F6}
    .gt-axis span{font-size:7px;color:#9CA3AF}

    /* ── MV TIERS ── */
    .mv-pc{color:#15803D;font-weight:600}.mv-cip{color:#1D4ED8;font-weight:600}
    .mv-cipx{color:#D97706;font-weight:600}.mv-sat{color:#DC2626;font-weight:700}

    .pb{page-break-before:always}
    .rpt-foot{border-top:1px solid #E5E7EB;padding-top:10px;margin-top:28px;display:flex;justify-content:space-between;font-size:7.5px;color:#9CA3AF}
  
    /* ── Hazard KV cards (Section 04) ─────────────────────── */
    .kv-card{background:#F9FAFB;border:1px solid #E5E7EB;border-radius:4px;padding:8px 10px;min-width:120px}
    .kv-card .k{font-size:7px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9CA3AF;margin-bottom:2px}
    .kv-card .v{font-size:13px;font-weight:600;color:#111827}
    .kv-card .note{font-size:8px;color:#6B7280;margin-top:2px}
    /* ── Permit Gantt bars ─────────────────────────────────── */
    .gbar{display:flex;align-items:center;gap:6px;margin-bottom:4px}
    .gbar-label{font-size:8.5px;color:#374151;width:180px;flex-shrink:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .gbar-track{flex:1;background:#F3F4F6;border-radius:3px;height:10px;position:relative}
    .gbar-fill{height:100%;border-radius:3px}
    .gbar-p1{background:#EF4444}
    .gbar-ph{background:#3B82F6}
    .gbar-std{background:#6B7280}
    .gbar-env{background:#10B981}
    .gbar-dur{font-size:7.5px;color:#6B7280;width:55px;flex-shrink:0;text-align:right}
    /* ── Status colors ─────────────────────────────────────── */
    .grn{color:#16A34A}
    .red{color:#DC2626}
    .note{font-size:8px;color:#6B7280}`;

  // ── Risk register ─────────────────────────────────────────────
  const riskItems = [];
  phase1Blocks.forEach((d) =>
    riskItems.push({
      sev: 'Phase 1',
      color: '#DC2626',
      title: `${d.dc}: ${d.name}`,
      detail: d.meta?.trigger || 'Permit trigger',
      path: d.meta?.detail || '',
    }),
  );
  allConflicts
    .filter((d) => !d.phase1)
    .forEach((d) =>
      riskItems.push({
        sev: 'Warning',
        color: '#B45309',
        title: `${d.dc}: ${d.name}`,
        detail: d.meta?.trigger || 'Constraint conflict',
        path: d.meta?.detail || '',
      }),
    );
  sbViolations.forEach((pl) =>
    (pl.sbWarnings || []).forEach((w) =>
      riskItems.push({
        sev: 'SB',
        color: '#B45309',
        title: `${pl.label}: Security Setback`,
        detail: w,
        path: ' — 120 ft from property line to mech/elec yard',
      }),
    ),
  );

  // Generator air quality risk items
  const _genCalc = calcGenEmissions(phases);
  if (_genCalc) {
    const _state = (S.siteHazards && S.siteHazards.state) || '';
    const _airPath =
      'File state construction air permit before breaking ground. RICE NESHAP (40 CFR 63 Subpart ZZZZ) and NSPS Subpart IIII apply to all stationary CI engines. Engage air quality consultant ≥90 days before permit application.';
    if (_genCalc.isMajorT2) {
      riskItems.push({
        sev: 'Phase 1',
        color: '#DC2626',
        title: 'Air Quality: Generator fleet may trigger major source NSR/PSD',
        detail: `${_genCalc.totalGen} generators × ${Math.round(_genCalc.totalKW / 1000)} MW = ${_genCalc.totalHP.toLocaleString()} HP total. At Tier 2 emissions and 100 hrs/year: ~${_genCalc.noxTPY_t2.toFixed(0)} TPY NOx — may exceed NSR thresholds in nonattainment areas. Tier 4 certification significantly reduces emissions (${_genCalc.noxTPY_t4.toFixed(2)} TPY at Tier 4).`,
        path:
          'Engage environmental consultant immediately. Confirm attainment status. Specify Tier 4 Final engines in procurement — this is the single highest-impact mitigation. Major source NSR: 6–18 months.' +
          _airPath,
      });
    } else {
      riskItems.push({
        sev: 'Warning',
        color: '#B45309',
        title: `Air Quality: ${_genCalc.totalGen} generators require state air permit`,
        detail: `${_genCalc.totalGen} generators @ ${_genCalc.totalKW / 1000} MW total (${_genCalc.totalHP.toLocaleString()} HP). Estimated NOx at Tier 4: ${_genCalc.noxTPY_t4.toFixed(2)} TPY. RICE NESHAP and NSPS Subpart IIII apply. Minor source air permit expected.`,
        path: _airPath,
      });
    }
    if (_state === 'Virginia') {
      riskItems.push({
        sev: 'Warning',
        color: '#B45309',
        title: 'Virginia DEQ: Generator-specific air permitting constraints',
        detail:
          'VA DEQ caps emergency generator operation at 500 hrs/year total. Northern Virginia data center clusters face enhanced scrutiny. 5-year phase aggregation window applies under mNSR (Article 6). Schedule a DEQ pre-application meeting before submitting. DEQ guidance memo APG-578 (Sept 2025) governs scheduled outage emergency classification.',
        path: 'Retain a VA-licensed environmental engineer for DEQ pre-application meeting. Review DEQ Clarification 2025-01 and 2025-02 for emergency engine definition.',
      });
    }
    // SPCC / AST risk
    const _tankGal = _genCalc.totalGen * (eqGet('Model T', 'genTank') || 2000);
    if (_tankGal >= 1320) {
      riskItems.push({
        sev: 'Warning',
        color: '#B45309',
        title: `Fuel Storage: SPCC Plan Required (est. ${Math.round(_tankGal / 1000)}k gal)`,
        detail: `${_genCalc.totalGen} generators × ${eqGet('Model T', 'genTank') || 2000} gal/unit = ~${Math.round(_tankGal).toLocaleString()} gallons total diesel storage. Above 1,320 gal aggregate AST threshold for federal SPCC requirement (40 CFR Part 112).`,
        path: 'Retain a PE to prepare SPCC plan. Register all ASTs with state environmental agency. Provide 110% secondary containment for largest single tank. Design drip pans and spill containment at each generator pad.',
      });
    }
  }

  // ── Hazards summary ───────────────────────────────────────────
  const hazardRows = [];
  const seismic = hz.seismic;
  if (seismic) {
    hazardRows.push(
      `<tr><td class="bold">Seismic (ASCE 7-22)</td><td>SDS=${seismic.sds}, SD1=${seismic.sd1}, PGA=${seismic.pga}</td><td><span class="badge ${seismic.sdc >= 'D' ? 'badge-red' : seismic.sdc === 'C' ? 'badge-ylw' : 'badge-grn'}">SDC ${seismic.sdc}</span></td></tr>`,
    );
  }
  if (hz.wind) {
    hazardRows.push(
      `<tr><td class="bold">Wind (ASCE 7-22)</td><td>V<sub>ult</sub> = ${hz.wind} mph</td><td><span class="badge badge-gray">${hz.wind >= 160 ? 'Extreme' : hz.wind >= 130 ? 'High' : 'Moderate'}</span></td></tr>`,
    );
  }
  if (bfeVal != null) {
    hazardRows.push(
      `<tr><td class="bold">Flood</td><td>BFE ${bfeVal} ft + ${S.floodFreeboard ?? 2} ft freeboard = <strong>FFE min ${floodFFE?.toFixed(1)} ft</strong></td><td><span class="badge ${S.activeFloodScenario === '100yr' ? 'badge-ylw' : 'badge-red'}">${S.activeFloodScenario}</span></td></tr>`,
    );
  }
  if (hz.snow) {
    hazardRows.push(
      `<tr><td class="bold">Snow</td><td>Pg = ${hz.snow} psf</td><td><span class="badge badge-gray">${hz.snow >= 50 ? 'Heavy' : hz.snow >= 25 ? 'Moderate' : 'Light'}</span></td></tr>`,
    );
  }

  // ── BUILD HTML ────────────────────────────────────────────────
  // Helpers
  function timingFromDetail(detail) {
    const m = detail.match(
      /(\d+[-\u2013]\d+\s*(?:months?|days?|weeks?)|\d+\s*(?:months?|days?|weeks?))/i,
    );
    return m ? m[0].replace(/\u2013/g, '-') : '—';
  }
  function agencyFromType(type) {
    const map = {
      flood_floodway: 'FEMA',
      flood_ae: 'FEMA / Army Corps',
      flood_a: 'FEMA',
      flood_x500: 'FM Global',
      flood_ve: 'FEMA / State',
      floodplain: 'FEMA',
      wetland_jd: 'Army Corps (USACE)',
      wetland_pjd: 'Army Corps (USACE)',
      wetland_nwi: 'Army Corps (USACE)',
      wetland_nonjd: 'State Environmental Agency',
      wetland_stream: 'Army Corps (USACE)',
      wetland: 'Army Corps (USACE)',
      gas_hp: 'PHMSA / State PUC',
      gas_ip: 'PHMSA / State PUC',
      gas_lp: 'PHMSA / State PUC',
      pipeline_gas: 'PHMSA / State PUC',
      line_500kv: 'Utility Operator',
      line_345kv: 'Utility Operator',
      line_230kv: 'Utility Operator',
      line_138kv: 'Utility Operator',
      line_115kv: 'Utility Operator',
      line_69kv: 'Utility Operator',
      line_dist: 'Utility Operator',
      road_row: 'State DOT / County',
      railroad: 'Railroad Operator',
      railroad_abandon: 'Title / Easement Holder',
      easement: 'Easement Holder',
      setback: 'Local AHJ',
      archaeological: 'SHPO / ACHP',
      cemetery_buf: 'SHPO / ACHP',
      water_trans: 'Water Authority',
      water_dist: 'Water Authority',
      sewer_force: 'Municipality',
      pipeline_water: 'Utility',
      tower_buf: 'FAA',
      well_buf: 'State Health Department',
      other: 'AHJ / Civil Engineer of Record',
    };
    return map[type] || 'Confirm with AHJ';
  }
  const clearedLayers = constraintLayers.filter((l) => !_impacted.has(l.id));
  const p1BlockingLayers = crossedImpacted.filter(
    (l) => (MPG_PERMIT[l.type] || MPG_PERMIT.other).phase1block,
  );
  const totalMVFt = S.scale
    ? mvRoutes.reduce(
        (s, r) =>
          s +
          (r.segs
            ? r.segs.reduce((a, [x1, y1, x2, y2]) => a + Math.hypot(x2 - x1, y2 - y1), 0)
            : 0),
        0,
      ) / S.scale
    : 0;
  const cfResults = placed.map((pl) => calcCutFill(pl)).filter(Boolean);
  const totCut = cfResults.reduce((s, r) => s + r.cutCY, 0);
  const totFill = cfResults.reduce((s, r) => s + r.fillCY, 0);
  const netCF = totCut - totFill;

  // ── Pre-computed narrative strings (avoids nested template literals) ─────
  // MV narrative paragraph
  const _mvNarr = (() => {
    if (!Object.keys(mvByDC).length) return '';
    const mvTotal = S.scale
      ? mvRoutes.reduce(
          (s, r) =>
            s +
            (r.segs
              ? r.segs.reduce((a, [x1, y1, x2, y2]) => a + Math.hypot(x2 - x1, y2 - y1), 0)
              : 0),
          0,
        ) / S.scale
      : 0;
    const satBld = Object.entries(mvByDC)
      .filter(([, v]) => v.A > MV_THRESHOLD_FT || v.B > MV_THRESHOLD_FT)
      .map(([k]) => k);
    const cipXBld = Object.entries(mvByDC)
      .filter(
        ([, v]) =>
          (v.A > MV_CIP_FT && v.A <= MV_THRESHOLD_FT) ||
          (v.B > MV_CIP_FT && v.B <= MV_THRESHOLD_FT),
      )
      .map(([k]) => k);
    const cxBld = [
      ...new Set(mvRoutes.filter((r) => (r.crossings || []).length > 0).map((r) => r.dcLabel)),
    ];
    const subVolt = subs.map((s) => s.voltage + ' kV').join(' and ');
    let s = '<p class="t-body" style="margin-bottom:10px">';
    if (mvTotal > 0)
      s +=
        'The duct bank totals approximately ' +
        (mvTotal / 1000).toFixed(1) +
        ' kft of underground conduit, routed in a redundant ABAB configuration from the ' +
        (subVolt || 'substation') +
        ' to ' +
        Object.keys(mvByDC).length +
        ' building' +
        (Object.keys(mvByDC).length !== 1 ? 's' : '') +
        '. ';
    if (satBld.length)
      s +=
        '<strong>' +
        satBld.join(' and ') +
        ' exceed' +
        (satBld.length === 1 ? 's' : '') +
        ' the practical maximum run length and should be served by a satellite substation — extending a CIP run to that distance costs more and creates a weaker redundancy architecture than a dedicated satellite unit.</strong> ';
    else if (cipXBld.length)
      s +=
        cipXBld.join(' and ') +
        ' ' +
        (cipXBld.length === 1 ? 'is' : 'are') +
        ' in the CIP-Extended range. That adds cost and construction duration relative to a standard precast run — flag this in the Phase budget. ';
    else
      s +=
        'All runs land in the precast or standard CIP range, which is the most cost-predictable tier and requires no special civil scope beyond the standard ductbank package. ';
    if (cxBld.length)
      s +=
        'Runs to ' +
        cxBld.join(' and ') +
        ' cross mapped constraints; the engineering approach for each is shown in the table. ';
    s += '</p>';
    return s;
  })();

  // Executive summary narrative
  const _execNarr = (() => {
    const st = S.siteHazards && S.siteHazards.state ? ' in ' + S.siteHazards.state : '';
    const siteDesc = parcelAc
      ? parcelAc.toFixed(0) +
        '-acre' +
        (devAc && devAc < parcelAc * 0.85 ? ' (' + devAc.toFixed(0) + ' ac developable)' : '')
      : null;
    const xpuNames = [
      ...new Set(
        phases.map(function (p) {
          var x = XPUS.find(function (x) {
            return x.id === p.xpuId;
          });
          return x ? x.label : p.xpuId;
        }),
      ),
    ].filter(Boolean);
    const tmplNames = [
      ...new Set(
        placed
          .map(function (p) {
            return p.template;
          })
          .filter(Boolean),
      ),
    ];
    // Para 1 — program overview
    var s = '';
    s += '<p style="margin-bottom:12px;line-height:1.75">';
    s +=
      'This report covers a ' +
      (totalGrossMW ? totalGrossMW + ' MW gross' : 'campus') +
      ' development' +
      st;
    s += phases.length > 1 ? ', organized across ' + phases.length + ' phases' : '';
    s += placed.length
      ? ' with ' +
        placed.length +
        ' data center building' +
        (placed.length !== 1 ? 's' : '') +
        ' sited'
      : '';
    s += siteDesc ? ' on a ' + siteDesc + ' site.' : '.';
    if (xpuNames.length)
      s +=
        ' The campus targets ' +
        xpuNames.join(' and ') +
        ' compute, housed in ' +
        (tmplNames.join(' and ') || 'standard') +
        ' building templates.';
    if (cfResults.length)
      s +=
        ' Grading totals approximately ' +
        Math.abs(netCF).toLocaleString() +
        ' cubic yards net ' +
        (netCF >= 0 ? 'export' : 'import') +
        (floodFFE
          ? ' — finished floor is flood-controlled at ' + floodFFE.toFixed(1) + ' ft AMSL'
          : '') +
        '.';
    s += '</p>';
    // Para 2 — constraints
    s += '<p style="margin-bottom:12px;line-height:1.75">';
    if (crossedImpacted.length) {
      if (p1BlockingLayers.length) {
        var p1names = p1BlockingLayers.map(function (l) {
          return esc((TYPES[l.type] && TYPES[l.type].label) || l.type);
        });
        s +=
          'The layout as drawn crosses ' +
          crossedImpacted.length +
          ' mapped constraint' +
          (crossedImpacted.length !== 1 ? 's' : '') +
          ', and ' +
          (p1BlockingLayers.length === 1 ? 'one of them sits' : 'two of them sit') +
          ' squarely on the Phase 1 critical path: ' +
          p1names.join(' and ') +
          '. ';
        var firstP1 = p1BlockingLayers[0];
        var mpgU = MPG_PERMIT[firstP1.type] || MPG_PERMIT.other;
        s +=
          'For ' +
          esc(firstP1.name) +
          ', the required action is ' +
          esc(mpgU.trigger) +
          ' — this needs to start before or concurrent with site close. A delay here cascades directly into Phase 1 groundbreaking and is the most common source of greenfield schedule slippage. ';
        var nonP1c = crossedImpacted.filter(function (l) {
          return !(MPG_PERMIT[l.type] || MPG_PERMIT.other).phase1block;
        });
        if (nonP1c.length)
          s +=
            'The remaining ' +
            nonP1c.length +
            ' constraint' +
            (nonP1c.length !== 1 ? 's are' : ' is') +
            ' non-blocking for Phase 1 but still require permit coordination before construction.';
      } else {
        s +=
          'The layout crosses ' +
          crossedImpacted.length +
          ' mapped constraint' +
          (crossedImpacted.length !== 1 ? 's' : '');
        s += ', but none fall on the Phase 1 critical path in the current configuration. ';
        s +=
          'Permit coordination should still begin during Phase 1 design development — waiting until Notice to Proceed is a common and avoidable cause of schedule delay. ';
      }
    } else {
      s +=
        'The current layout is clear of all mapped constraints, which is a strong starting position. ';
      s +=
        'That said, no map layer set is a substitute for field work — a licensed surveyor, wetland biologist, and Phase I ESA should all be completed before committing to a close date.';
    }
    s += '</p>';
    // Para 3 — infrastructure if present
    var mvTotal = S.scale
      ? mvRoutes.reduce(function (s, r) {
          return (
            s +
            (r.segs
              ? r.segs.reduce(function (a, seg) {
                  return a + Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
                }, 0)
              : 0)
          );
        }, 0) / S.scale
      : 0;
    if (subs.length || mvTotal > 0) {
      s += '<p style="margin-bottom:12px;line-height:1.75">';
      if (subs.length)
        s +=
          'Power delivery runs through ' +
          (subs.length === 1 ? 'a single' : 'multiple') +
          ' on-site ' +
          (subs.length === 1
            ? subs[0].voltage + ' kV'
            : subs
                .map(function (sub) {
                  return sub.voltage + ' kV';
                })
                .join(' and ')) +
          ' substation' +
          (subs.length !== 1 ? 's' : '') +
          '. ';
      if (mvTotal > 0) {
        var satAny = Object.values(mvByDC).some(function (v) {
          return v.A > MV_THRESHOLD_FT || v.B > MV_THRESHOLD_FT;
        });
        s +=
          'The medium-voltage network runs approximately ' +
          (mvTotal / 1000).toFixed(1) +
          ' kft in a redundant ABAB configuration. ';
        if (satAny)
          s +=
            '<strong>At least one building is beyond the satellite threshold — a satellite substation for that building should be evaluated before design begins.</strong> ';
      }
      s += '</p>';
    }
    // Para 4 — hazards
    var hz2 = S.siteHazards || {};
    var hazNotes = [];
    if (hz2.seismic && hz2.seismic.sdc >= 'D')
      hazNotes.push(
        'Seismic Design Category ' + hz2.seismic.sdc + ' (special structural detailing required)',
      );
    if (hz2.wind && hz2.wind >= 130)
      hazNotes.push(hz2.wind + ' mph design wind (extreme wind detailing required)');
    if (bfeVal != null)
      hazNotes.push(
        'flood Base Flood Elevation ' +
          bfeVal +
          ' ft (min floor ' +
          floodFFE.toFixed(1) +
          ' ft AMSL)',
      );
    if (hz2.hail === 'VSH')
      hazNotes.push(
        'FM Global Very Severe Hail zone (IMP roof requires Class 1 hail rating — confirm in RoofNav before procurement)',
      );
    if (hazNotes.length) {
      s += '<p style="margin-bottom:12px;line-height:1.75">';
      s +=
        'On the structural and hazard side, note ' +
        (hazNotes.length === 1
          ? hazNotes[0]
          : hazNotes.slice(0, -1).join(', ') + ', and ' + hazNotes.slice(-1)[0]);
      s +=
        '. These are hard design requirements — make sure your structural EOR has these parameters before beginning member sizing.';
      s += '</p>';
    }
    // Para 5 — recommended next steps
    var nextActions = [];
    if (p1BlockingLayers.length)
      nextActions.push(
        'initiate permitting for ' +
          p1BlockingLayers
            .map(function (l) {
              return esc((TYPES[l.type] && TYPES[l.type].label) || l.type);
            })
            .join(' and ') +
          ' within 30 days of site control',
      );
    if (!S.scale) nextActions.push('calibrate the map scale to unlock dimensional calculations');
    if (!S.siteHazards || !S.siteHazards.seismic)
      nextActions.push('run the USGS seismic fetch to load ASCE 7-22 design parameters');
    if (!placed.length)
      nextActions.push(
        'place data center buildings to activate constraint detection and MV routing',
      );
    if (!nextActions.length)
      nextActions.push(
        'complete field verification — survey, wetland delineation, and Phase I ESA — before committing to a close date',
      );
    s += '<p style="line-height:1.75"><strong>Recommended next steps: </strong>' + nextActions[0];
    for (var ni = 1; ni < nextActions.length; ni++)
      s += ni === nextActions.length - 1 ? ' and ' + nextActions[ni] : '; ' + nextActions[ni];
    s += '.</p>';
    return s;
  })();

  await new Promise((r) => setTimeout(r, 20)); // yield before HTML template — give browser a frame
  let html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${esc(S.siteName || 'Site Report')} — Fluidstack</title>
  <style>${CSS}</style></head><body><div class="page">

  <!-- COVER -->
  <div class="cov">
    <div class="cov-brand">Fluidstack — Pre-Design Site Diligence</div>
    <div>
      <span class="t-display">${esc(S.siteName || 'Site Plan Report')}</span>
      <span class="verdict ${riskScore === 0 ? 'verdict-low' : riskScore < 4 ? 'verdict-med' : 'verdict-hi'}">${risk.label} Risk</span>
    </div>
    <div class="t-body" style="color:#6B7280;margin-top:4px">Pre-Design Constraint Analysis &amp; Campus Master Plan</div>
    <div class="cov-meta">
      <div class="cov-kv"><div class="k">Date</div><div class="v">${today}</div></div>
      ${S.siteCode ? `<div class="cov-kv"><div class="k">Site Code</div><div class="v">${esc(S.siteCode)}</div></div>` : ''}
      ${hz.lat ? `<div class="cov-kv"><div class="k">Coordinates</div><div class="v">${hz.lat}°N ${Math.abs(hz.lon || 0).toFixed(4)}°W</div></div>` : ''}
      ${totalGrossMW ? `<div class="cov-kv"><div class="k">Campus Capacity</div><div class="v">${totalGrossMW} MW</div></div>` : ''}
      ${parcelAc ? `<div class="cov-kv"><div class="k">Parcel</div><div class="v">${parcelAc.toFixed(1)} ac</div></div>` : ''}
      ${phases.length ? `<div class="cov-kv"><div class="k">Phases / DCs</div><div class="v">${phases.length} / ${placed.length}</div></div>` : ''}
      ${totalGrossMW ? `<div class="cov-kv"><div class="k">Est. Capital</div><div class="v">~$${(totalGrossMW * 11).toLocaleString()}M</div><div class="note" style="font-size:7.5px;color:#9CA3AF">$11M/MW benchmark</div></div>` : ''}
      <div class="cov-kv"><div class="k">Constraints Crossed</div><div class="v" style="color:${crossedImpacted.length ? (p1BlockingLayers.length ? '#DC2626' : '#D97706') : '#15803D'}">${crossedImpacted.length > 0 ? crossedImpacted.length + ' (' + p1BlockingLayers.length + ' Phase 1)' : 'Clear'}</div></div>
    </div>
    ${
      p1BlockingLayers.length
        ? `<div class="co warn" style="margin-top:14px;margin-bottom:0">${p1BlockingLayers.length} Phase 1 critical-path constraint${p1BlockingLayers.length !== 1 ? 's' : ''}: <strong>${p1BlockingLayers.map((l) => esc(TYPES[l.type]?.label || l.type)).join(', ')}</strong> — initiate permitting before site close.</div>`
        : crossedImpacted.length
          ? `<div class="co amber" style="margin-top:14px;margin-bottom:0">${crossedImpacted.length} constraint${crossedImpacted.length !== 1 ? 's' : ''} crossed — none on Phase 1 critical path. Begin permit coordination during Phase 1 DD.</div>`
          : `<div class="co ok" style="margin-top:14px;margin-bottom:0">No mapped constraints crossed in current layout. Low regulatory risk pending field verification.</div>`
    }
  </div>

  <!-- rpt:exec_summary --><!-- EXECUTIVE SUMMARY — connected prose narrative -->
  <div class="sec" style="margin-bottom:28px">
    <div class="sec-head"><div class="sec-n">Executive Summary</div><div class="sec-t">Assessment &amp; Recommended Actions</div></div>
    <div class="t-body">${_execNarr}
  </div>

  <!-- /rpt:exec_summary -->

  <!-- rpt:site_overview --><!-- 01 SITE OVERVIEW -->
  <div class="sec">
    <div class="sec-head"><div class="sec-n">01</div><div class="sec-t">Site Overview</div></div>
    ${snap ? `<div class="plan-wrap"><img class="plan-img" src="${snap}" alt="Site plan"></div>` : ''}
    ${(() => {
      const used = (S.layers || []).filter(
        (l) => l.visible && (l.polys || []).length && l.type !== 'contour',
      );
      if (!used.length) return '';
      return `<div class="plan-leg">${used
        .map((l) => {
          const col = l.color || TYPES[l.type]?.color || '#888';
          const hit = _impacted.has(l.id);
          return `<span class="leg-i"><span class="leg-dot" style="background:${col};opacity:${hit ? 1 : 0.5}"></span><span class="t-caption" style="color:${hit ? '#374151' : '#9CA3AF'}">${esc(l.name)}${!hit ? ' (clear)' : ''}</span></span>`;
        })
        .join('')}</div>`;
    })()}
    <div class="kv-row" style="margin-top:10px">
      ${parcelAc ? `<div class="kvc"><div class="k">Parcel Area</div><div class="v">${parcelAc.toFixed(1)}<span class="u"> ac</span></div></div>` : ''}
      ${devAc ? `<div class="kvc"><div class="k">Developable</div><div class="v">${devAc.toFixed(1)}<span class="u"> ac</span></div></div>` : ''}
      ${S.scale ? `<div class="kvc"><div class="k">Map Scale</div><div class="v" style="font-size:12px">${_getArchScale(S.scale)}</div></div>` : ''}
      ${cfResults.length ? `<div class="kvc ${netCF > 0 ? 'warn' : 'ok'}"><div class="k">Net Grading</div><div class="v">${Math.abs(netCF).toLocaleString()}<span class="u"> CY ${netCF >= 0 ? 'export' : 'import'}</span></div></div>` : ''}
      ${floodFFE != null ? `<div class="kvc info"><div class="k">Min Flood FFE</div><div class="v" style="font-size:12px;color:#1D4ED8">${floodFFE.toFixed(1)}<span class="u"> ft AMSL</span></div></div>` : ''}
    </div>
    ${(() => {
      // ── Grading & Site Development narrative ──────────────────────────────
      // Only render if scale is set and buildings are placed
      if (!S.scale || !placed.length) return '';
      const _shrink = 1.15;
      const TRUCK_CAP = 15,
        LOADS_PER_DAY = 10,
        FLEET = 25;
      const _ewPondDepth = parseFloat(document.getElementById('pond-depth')?.value) || 6;
      const { fill: _sFill } = _getSlopeRatios();

      // Determine fill depth and source
      const _existElev = S.siteElevFt || null;
      const _proposedFFE =
        S.floodBFE && S.activeFloodScenario ? S.floodBFE + (S.floodFreeboard || 2) : null;
      const _computedFillDepth =
        _existElev && _proposedFFE ? Math.max(0, _proposedFFE - _existElev) : null;
      const _uiFillDepth = parseFloat(document.getElementById('ew-fill-depth')?.value) || 3;
      const _fillDepth = _computedFillDepth ?? _uiFillDepth;

      // Volumes
      const _hasTopo = totCut > 0 || totFill > 0;
      let _fillBankCY = 0,
        _onsiteCutCY = 0;
      if (_hasTopo) {
        _onsiteCutCY = Math.round(totCut);
        _fillBankCY = Math.round(totFill * _shrink);
      } else {
        const _cfAcR = cachedCutFillAc();
        const _totalAc = placed.reduce((s, pl) => s + (pl.siteWFt * pl.siteLFt) / 43560, 0);
        const _baseAc = _cfAcR && _cfAcR > 0 ? _cfAcR : _totalAc * 1.25;
        _fillBankCY = Math.round(((_baseAc * 43560 * _fillDepth) / 27) * _shrink);
      }
      const _pondBankCY = Math.round(
        (S.ponds || []).reduce((s, p) => s + pondExcavCY(p, _ewPondDepth), 0),
      );
      const _totalOnsiteCY = _onsiteCutCY + _pondBankCY;
      const _importBankCY = Math.max(0, _fillBankCY - _totalOnsiteCY);
      const _exportCY = Math.max(0, _totalOnsiteCY - _fillBankCY);
      const _netQty = _importBankCY > 0 ? _importBankCY : _exportCY;
      const _isImport = _importBankCY > 0;
      const _haulDays = _isImport
        ? Math.ceil(_importBankCY / (TRUCK_CAP * LOADS_PER_DAY * FLEET))
        : 0;
      const _flag50k = _netQty > 50000;

      // Narrative sentences
      const _padCount = placed.length;
      const _totalSiteAc = placed.reduce((s, pl) => s + (pl.siteWFt * pl.siteLFt) / 43560, 0);

      let _gradesrc = '';
      if (_computedFillDepth != null)
        _gradesrc = `Existing grade ${_existElev.toFixed(1)}&nbsp;ft&nbsp;ASL (USGS 3DEP). Proposed FFE ${_proposedFFE.toFixed(1)}&nbsp;ft&nbsp;ASL — fill depth ${_fillDepth.toFixed(1)}&nbsp;ft governs.`;
      else if (_hasTopo)
        _gradesrc =
          'Cut and fill derived from topographic grid. Fill depth varies; average established from topo interpolation.';
      else
        _gradesrc = `Fill depth ${_fillDepth.toFixed(1)}&nbsp;ft is a planning placeholder — replace with surveyed existing grade vs. proposed FFE before grading package issue.`;

      const _volLine = _hasTopo
        ? `Topo grid indicates approximately ${Math.round(totCut).toLocaleString()}&nbsp;CY cut and ${Math.round(totFill).toLocaleString()}&nbsp;CY fill (compact). Applied shrinkage factor ${_shrink}&times; yields ${_fillBankCY.toLocaleString()}&nbsp;bank&nbsp;CY gross fill requirement.`
        : `Estimated gross fill: ${_fillBankCY.toLocaleString()}&nbsp;bank&nbsp;CY (${_totalSiteAc.toFixed(1)}&nbsp;ac graded area &times; ${_fillDepth.toFixed(1)}&nbsp;ft &times; ${_shrink}&times; shrinkage).`;

      let _balanceLine = '';
      if (_pondBankCY > 0)
        _balanceLine += `Pond excavation provides ${_pondBankCY.toLocaleString()}&nbsp;CY onsite material credit. `;
      if (_onsiteCutCY > 0)
        _balanceLine += `Onsite grading cut contributes ${_onsiteCutCY.toLocaleString()}&nbsp;CY reusable fill. `;
      if (_isImport)
        _balanceLine += `Net earthwork balance: <strong>${_importBankCY.toLocaleString()}&nbsp;bank&nbsp;CY offsite import required.</strong>`;
      else if (_exportCY > 0)
        _balanceLine += `Net earthwork balance: <strong>${_exportCY.toLocaleString()}&nbsp;CY surplus available for export or beneficial reuse.</strong>`;
      else _balanceLine += 'Site earthwork self-balances with onsite material.';

      const _haulLine =
        _isImport && _haulDays > 0
          ? `At a ${FLEET}-truck fleet (${TRUCK_CAP}&nbsp;CY/truck, ${LOADS_PER_DAY}&nbsp;loads/day), import haul duration is approximately ${_haulDays}&nbsp;working days (~${(_haulDays / 5).toFixed(1)}&nbsp;weeks). Confirm borrow source within 10&nbsp;mi. Haul route permit required if public roads used.`
          : '';

      const _flagLine = _flag50k
        ? '<div class="co amber" style="margin-top:8px"><strong>MPG §3 flag:</strong> Net earthwork volume exceeds 50,000&nbsp;CY — flag to Fluidstack project lead before master plan issue. Material sourcing, haul route permitting, and schedule impacts shall be assessed in parallel with design.</div>'
        : '';

      const _floodLine =
        bfeVal != null && _computedFillDepth != null
          ? `Fill placed in the FEMA flood zone to achieve FFE ${_proposedFFE.toFixed(1)}&nbsp;ft requires compensatory storage (no net rise per CLOMR). Coordinate fill volume with H&H engineer before grading plan issue.`
          : bfeVal != null
            ? 'FEMA flood zone present. Confirm compensatory storage requirement with H&H engineer before grading plan issue. CLOMR timeline: 6–12 months.'
            : '';

      return (
        '<div class="subsec" style="margin-top:14px">Grading &amp; Site Development — Design Criteria</div>' +
        '<p class="t-body" style="margin-bottom:8px">' +
        _gradesrc +
        '</p>' +
        '<p class="t-body" style="margin-bottom:8px">' +
        _volLine +
        '</p>' +
        (_balanceLine
          ? '<p class="t-body" style="margin-bottom:8px">' + _balanceLine + '</p>'
          : '') +
        (_haulLine ? '<p class="t-body" style="margin-bottom:8px">' + _haulLine + '</p>' : '') +
        (_floodLine ? '<p class="t-body" style="margin-bottom:8px">' + _floodLine + '</p>' : '') +
        _flagLine +
        '<p class="t-caption" style="color:#9CA3AF;margin-top:6px">Order-of-magnitude (AACE Class 5, ±30–40%). Commission a geotechnical and civil grading study before master plan issue. Haul fleet and schedule are planning assumptions; confirm with GC at procurement.</p>'
      );
    })()}
  </div>

  <!-- /rpt:site_overview -->

  <!-- rpt:program --><!-- 02 PROGRAM -->
  <div class="sec">
    <div class="sec-head"><div class="sec-n">02</div><div class="sec-t">Program &amp; Site Evolution</div></div>
    <div class="subsec">Campus Phases</div>
    <div class="tbl"><table>
      <thead><tr><th>Phase</th><th>Gross</th><th>IT Load</th><th>XPU Type</th><th>PUE</th><th>DCs Placed / Planned</th><th>Status</th></tr></thead>
      <tbody>${phases
        .map((ph) => {
          const dcList = placed.filter((p) => p.phaseId === ph.id);
          const pc = phaseCalc(ph);
          const xpu = XPUS.find((x) => x.id === ph.xpuId);
          const conf = dcList.filter((p) => p.conflict).length;
          return `<tr>
          <td class="b"><span class="ph-dot" style="background:${ph.color}"></span>${esc((ph.label || ph.name || 'Phase').replace(/^P(\d+)$/, 'Phase $1'))}</td>
          <td>${ph.grossMW} MW</td>
          <td>${pc.itLoad != null ? pc.itLoad.toFixed(1) + ' MW IT' : '—'}</td>
          <td class="xs">${xpu ? esc(xpu.label) : esc(ph.xpuId || '—')}</td>
          <td class="r">${ph.pue || '1.25'}</td>
          <td>${dcList.length} placed / ${pc.nDCs} planned</td>
          <td>${conf ? `<span class="bd bd-r">${conf} conflict${conf !== 1 ? 's' : ''}</span>` : '<span class="bd bd-g">Clear</span>'}</td>
        </tr>`;
        })
        .join('')}
      </tbody>
    </table></div>
    ${
      placed.length
        ? `
    <div class="subsec">Data Center Buildings</div>
    <div class="tbl"><table>
      <thead><tr><th>Building</th><th>Phase</th><th>Template</th><th>Halls</th><th>IT Load</th><th>XPU Type</th><th>Floor Elev.</th><th>Flags</th></tr></thead>
      <tbody>${placed
        .map((pl) => {
          const ph = phases.find((p) => p.id === pl.phaseId);
          const ffe = effectiveFFE(pl);
          const fd = ffe != null && floodFFE != null && floodFFE >= ffe;
          const conf = pl.conflict ? '<span class="bd bd-r">Conflict</span>' : '';
          const sb = (pl.sbWarnings || []).length ? '<span class="bd bd-a">Setback</span>' : '';
          return `<tr>
          <td class="b">${esc(pl.label)}</td>
          <td><span class="ph-dot" style="background:${ph?.color || '#888'}"></span><span class="xs">${esc(ph?.label || '—')}</span></td>
          <td class="xs">${esc(pl.template || 'Model T')}</td>
          <td>${pl.dh || '—'}</td>
          <td>${pl.itLoadDC != null ? pl.itLoadDC.toFixed(0) + ' MW' : '—'}</td>
          <td class="xs">${(() => {
            const _ph = phases.find((p) => p.id === pl.phaseId);
            const _xid = pl.xpuId || _ph?.xpuId;
            const _x = XPUS.find((x) => x.id === _xid);
            return _x ? esc(_x.label) : esc(_xid || '—');
          })()}</td>
          <td class="xs">${ffe != null ? ffe.toFixed(1) + ' ft' : '—'}</td>
          <td>${conf}${conf && sb ? ' ' : ''} ${sb}</td>
        </tr>`;
        })
        .join('')}
      </tbody>
    </table></div>`
        : ''
    }
  </div>

  <!-- /rpt:program -->

  // ── Construction Sequence (separate html concat to avoid nested backtick) ─
  if(S.phases.length){
    const _mL={single:'Single Building',concurrent:'Concurrent',staggered:'Staggered',sequential:'Sequential'};
    const _mC={single:'#E5E7EB',concurrent:'#DCFCE7',staggered:'#FEF3C7',sequential:'#FEE2E2'};
    const _mT={single:'#374151',concurrent:'#15803D',staggered:'#92400E',sequential:'#DC2626'};
    const _mN={
      single:'Single building — no sequencing decision needed.',
      concurrent:'Foundations start same week per IMS DH1/2 baseline. ~1.8× peak trade density. Coordinate laydown and crane zones.',
      staggered:'Buildings offset 3–6 wks (mixed templates or 3+ buildings). Rolling starts reduce peak labor ~25–35%.',
      sequential:'Building 2 starts after Building 1 is weathertight. Lowest peak; adds 8–16 wks to phase completion.'
    };
    const _cRows=S.phases.map(ph=>{
      const m=_getConstrMode(ph,placed);
      const b=placed.filter(p=>p.phaseId===ph.id);
      const tl=[...new Set(b.map(x=>x.template||'Model T'))];
      const col=_mC[m]||'#F3F4F6'; const tc=_mT[m]||'#374151';
      return '<tr style="border-bottom:1px solid #F3F4F6">'
        +'<td style="padding:4px 6px 4px 0"><span class="ph-dot" style="background:'+ph.color+'"></span><strong>'+esc(ph.label)+'</strong></td>'
        +'<td style="padding:4px 6px;font-size:8.5px">'+b.length+' bldg'+(b.length!==1?'s':'')
          +'<div style="font-size:7.5px;color:#9CA3AF">'+esc(tl.join(' + '))+'</div></td>'
        +'<td style="padding:4px 6px"><span style="font-size:8px;font-weight:700;padding:2px 7px;border-radius:2px;background:'+col+';color:'+tc+'">'+(_mL[m]||m)+'</span></td>'
        +'<td style="padding:4px 6px;font-size:8.5px;line-height:1.5;color:#374151">'+(_mN[m]||'')+'</td>'
        +'</tr>';
    }).join('');
    if(_cRows){
      html+='<div class="subsec" style="margin-top:4px">Construction Sequence</div>';
      html+='<div class="tbl"><table><thead><tr>'
        +'<th style="width:14%">Phase</th><th style="width:16%">Buildings</th>'
        +'<th style="width:15%">Mode</th><th>Implication</th>'
        +'</tr></thead><tbody>'+_cRows+'</tbody></table></div>';
      html+='<div style="font-size:7.5px;color:#9CA3AF;margin-bottom:10px">Derived from building count + template mix per phase. Override via phase settings (Construction dropdown). Concurrent = same-template pair, foundations same week per IMS DH1/2 baseline.</div>';
    }
  }


  <!-- rpt:infrastructure --><!-- 03 POWER & INFRASTRUCTURE -->
  ${
    subs.length || mvRoutes.length
      ? `<div class="sec">
    <div class="sec-head"><div class="sec-n">03</div><div class="sec-t">Power &amp; Infrastructure</div></div>
    ${
      subs.length
        ? `<div class="subsec">Substations</div>
    <div class="tbl"><table>
      <thead><tr><th>Substation</th><th>Voltage / Config</th><th>Buildings Served</th><th>Footprint</th><th>Status</th></tr></thead>
      <tbody>${subs
        .map((sub) => {
          const fp = S.scale
            ? Math.round(sub.pw / S.scale) + '×' + Math.round(sub.ph / S.scale) + ' ft'
            : '—';
          return `<tr>
          <td class="b">${esc(sub.label)}</td>
          <td>${sub.voltage} kV — ${sub.buildingCount}-bldg ${sub.topology}</td>
          <td class="xs">${(sub.servesDCLabels || []).join(', ') || '—'}</td>
          <td class="xs">${fp}</td>
          <td>${sub.conflict ? '<span class="bd bd-r">Conflict</span>' : '<span class="bd bd-g">Clear</span>'}</td>
        </tr>`;
        })
        .join('')}
      </tbody>
    </table></div>`
        : ''
    }
    ${
      Object.keys(mvByDC).length
        ? `<div class="subsec">Medium-Voltage Duct Bank — Route Summary</div>
    ${_mvNarr}
    <div class="tbl"><table>
      <thead><tr><th>Building</th><th>A-Side</th><th>B-Side</th><th>Constraint Crossings</th></tr></thead>
      <tbody>${Object.entries(mvByDC)
        .map(([lbl, v]) => {
          const tier = (ft) =>
            ft <= MV_PRECAST_FT
              ? 'Precast'
              : ft <= MV_CIP_FT
                ? 'CIP'
                : ft <= MV_THRESHOLD_FT
                  ? 'CIP+'
                  : 'Satellite Req.';
          const cls = (ft) =>
            ft <= MV_PRECAST_FT
              ? 'mv-pc'
              : ft <= MV_CIP_FT
                ? 'mv-cip'
                : ft <= MV_THRESHOLD_FT
                  ? 'mv-cipx'
                  : 'mv-sat';
          const cxHtml = v.crossings
            .map(
              (cx) =>
                `<div class="t-caption">${esc(cx.name)} — ${esc((cx.lever || '').split('.')[0].trim())}</div>`,
            )
            .join('');
          return `<tr>
          <td class="b">${esc(lbl)}</td>
          <td><span class="${cls(v.A)}">${v.A.toLocaleString()} ft</span> <span class="t-caption">${tier(v.A)}</span></td>
          <td><span class="${cls(v.B)}">${v.B.toLocaleString()} ft</span> <span class="t-caption">${tier(v.B)}</span></td>
          <td class="xs">${cxHtml || 'None'}</td>
        </tr>`;
        })
        .join('')}
      </tbody>
    </table></div>`
        : ''
    }
  </div>`
      : ''
  }  

  <!-- /rpt:infrastructure -->

  <!-- rpt:regulatory --><!-- 04 REGULATORY & ENVIRONMENTAL -->
  <div class="sec">
    <div class="sec-head"><div class="sec-n">04</div><div class="sec-t">Regulatory &amp; Permitting</div></div>
    ${(() => {
      const zp = S.zoningProfile;
      if (!zp) return '';
      const DC_STATUS_BG = {
        permitted_by_right: '#ECFDF5',
        conditional_use: '#FFFBEB',
        special_use_permit: '#F5F3FF',
        not_permitted: '#FEF2F2',
        unknown: '#F8FAFC',
      };
      const DC_STATUS_COL = {
        permitted_by_right: '#059669',
        conditional_use: '#D97706',
        special_use_permit: '#7C3AED',
        not_permitted: '#DC2626',
        unknown: '#64748B',
      };
      const DC_STATUS_LABELS = {
        permitted_by_right: 'Permitted By Right',
        conditional_use: 'Conditional Use Permit Required',
        special_use_permit: 'Special Use Permit Required',
        not_permitted: 'Not Permitted',
        unknown: 'Permit Status Unknown',
      };
      const dcStat = zp.dc_use?.status || 'unknown';
      const srcLink = (url, lbl) =>
        url ? ` <a href="${url}" style="color:#7C3AED;font-size:8px">[${lbl || 'source'}]</a>` : '';
      const sbRow = (l, v, u = 'ft') =>
        v != null
          ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">${l}</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9">${v} ${u}</td></tr>`
          : '';
      const noRow = (l, v, u = '') =>
        v != null
          ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">${l}</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9">${v}${u}</td></tr>`
          : '';
      return `
      <div style="border:1.5px solid #A78BFA;border-radius:6px;overflow:hidden;margin-bottom:16px">
        <!-- Header -->
        <div style="background:#4C1D95;padding:8px 12px;display:flex;align-items:center;gap:8px">
          <span style="color:#fff;font-size:10px;font-weight:700;letter-spacing:.05em">ZONING PROFILE</span>
          <span style="background:#fff;color:#4C1D95;font-size:11px;font-weight:700;padding:1px 10px;border-radius:3px">${esc(zp.zoning?.code || '—')}</span>
          <span style="color:#DDD6FE;font-size:9.5px">${esc(zp.zoning?.description || '')}</span>
          <span style="margin-left:auto;background:${DC_STATUS_BG[dcStat]};color:${DC_STATUS_COL[dcStat]};font-size:9px;font-weight:700;padding:2px 10px;border-radius:3px">${DC_STATUS_LABELS[dcStat]}</span>
        </div>
        <!-- Body -->
        <div style="padding:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
          <!-- Col 1: Jurisdiction + DC use -->
          <div>
            <div style="font-size:8px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:5px">Jurisdiction</div>
            <div style="font-size:9.5px;font-weight:600;color:#1E293B">${esc(zp.jurisdiction?.city || '')}${zp.jurisdiction?.city ? ', ' : ' '}${esc(zp.jurisdiction?.county || '')}${zp.jurisdiction?.county ? ', ' : ' '}${esc(zp.jurisdiction?.state || '')}</div>
            ${zp.parcel?.address ? `<div style="font-size:8.5px;color:#64748B;margin-top:2px">${esc(zp.parcel.address)}</div>` : ''}
            ${zp.parcel?.zoning_source_url ? `<div style="margin-top:4px">${srcLink(zp.parcel.zoning_source_url, 'zoning map')}</div>` : ''}
            ${zp.dc_use?.dc_classification ? `<div style="background:#EDE9FE;border-radius:3px;padding:4px 8px;font-size:8px;color:#4C1D95;margin-top:6px"><b>DC use classified as:</b> ${esc(zp.dc_use.dc_classification)}</div>` : ''}
            ${zp.dc_use?.notes ? `<div style="font-size:8px;color:#475569;margin-top:5px;line-height:1.5">${esc(zp.dc_use.notes)}</div>` : ''}
            ${zp.dc_use?.sup_notes ? `<div style="font-size:8px;color:#92400E;background:#FEF3C7;border-radius:3px;padding:3px 6px;margin-top:5px">${esc(zp.dc_use.sup_notes)}</div>` : ''}
          </div>
          <!-- Col 2: Setbacks -->
          <div>
            <div style="font-size:8px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:5px">Dimensional Standards${srcLink(zp.setbacks?.source_url, '§')}</div>
            <table style="width:100%;border-collapse:collapse;font-size:9px">
              ${sbRow('Front setback', zp.setbacks?.front_ft)}
              ${sbRow('Side setback', zp.setbacks?.side_ft)}
              ${sbRow('Rear setback', zp.setbacks?.rear_ft)}
              ${sbRow('From residential', zp.setbacks?.from_residential_ft)}
              ${sbRow('Generator equip.', zp.setbacks?.generator_from_property_ft)}
              ${sbRow('Cooling tower', zp.setbacks?.cooling_tower_from_property_ft)}
              ${sbRow('Max building height', zp.setbacks?.max_height_ft)}
              ${sbRow('Landscape buffer', zp.setbacks?.landscape_buffer_ft)}
              ${zp.setbacks?.min_lot_area_acres ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Min lot area</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9">${zp.setbacks.min_lot_area_acres} ac</td></tr>` : ''}
              ${!zp.setbacks?.front_ft && !zp.setbacks?.side_ft ? `<tr><td colspan="2" style="padding:3px 8px;color:#92400E;font-size:8px;font-style:italic">Setbacks not found — verify with municipal code</td></tr>` : ''}
            </table>
            ${zp.setbacks?.notes ? `<div style="font-size:7.5px;color:#64748B;margin-top:4px;font-style:italic">${esc(zp.setbacks.notes)}</div>` : ''}
          </div>
          <!-- Col 3: Noise -->
          <div>
            <div style="font-size:8px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:5px">Noise Ordinance${srcLink(zp.noise?.source_url, '§')}</div>
            <table style="width:100%;border-collapse:collapse;font-size:9px">
              ${noRow('Daytime limit', zp.noise?.daytime_dBA, ' dBA')}
              ${noRow('Nighttime limit', zp.noise?.nighttime_dBA, ' dBA')}
              ${zp.noise?.daytime_hours ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Daytime hours</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9;font-size:8.5px">${esc(zp.noise.daytime_hours)}</td></tr>` : ''}
              ${zp.noise?.construction_hours_weekday ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Const. M–F</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9;font-size:8.5px">${esc(zp.noise.construction_hours_weekday)}</td></tr>` : ''}
              ${zp.noise?.construction_hours_saturday ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Const. Sat</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9;font-size:8.5px">${esc(zp.noise.construction_hours_saturday)}</td></tr>` : ''}
              ${zp.noise?.construction_hours_sunday ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Const. Sun</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9;font-size:8.5px">${esc(zp.noise.construction_hours_sunday)}</td></tr>` : ''}
              ${noRow('Gen. testing max', zp.noise?.generator_testing_max_hrs_month, ' hrs/mo')}
              ${zp.noise?.measurement_location ? `<tr><td style="padding:3px 8px;border-bottom:1px solid #F1F5F9">Measured at</td><td style="padding:3px 8px;text-align:right;font-weight:600;border-bottom:1px solid #F1F5F9;font-size:8.5px">${esc(zp.noise.measurement_location)}</td></tr>` : ''}
              ${!zp.noise?.daytime_dBA && !zp.noise?.construction_hours_weekday ? `<tr><td colspan="2" style="padding:3px 8px;color:#92400E;font-size:8px;font-style:italic">Noise ordinance not found — verify with municipal code</td></tr>` : ''}
            </table>
            ${zp.noise?.notes ? `<div style="font-size:7.5px;color:#64748B;margin-top:4px;font-style:italic">${esc(zp.noise.notes)}</div>` : ''}
          </div>
        </div>
        ${
          zp.development_notes?.length
            ? `
        <div style="background:#F5F3FF;padding:8px 12px;border-top:1px solid #DDD6FE">
          <div style="font-size:8px;font-weight:700;color:#7C3AED;letter-spacing:.07em;text-transform:uppercase;margin-bottom:4px">Development Notes</div>
          <ul style="margin:0;padding-left:16px;font-size:8.5px;color:#374151;line-height:1.7">
            ${zp.development_notes.map((n) => `<li>${esc(n)}</li>`).join('')}
          </ul>
        </div>`
            : ''
        }
        ${
          zp.research_warnings?.length
            ? `
        <div style="background:#FEF9C3;padding:6px 12px;border-top:1px solid #FDE68A;font-size:8px;color:#92400E">
          Note: ${zp.research_warnings.join(' · ')}
        </div>`
            : ''
        }
        <div style="padding:5px 12px;border-top:1px solid #EDE9FE;font-size:7.5px;color:#94A3B8;font-style:italic">
          Confidence: <b style="color:${zp.confidence_overall === 'high' ? '#059669' : zp.confidence_overall === 'medium' ? '#D97706' : '#DC2626'}">${(zp.confidence_overall || 'low').toUpperCase()}</b> · ${esc(zp.disclaimer || 'Verify with local land use counsel before acquisition')} · Researched: ${zp._fetchedAt ? new Date(zp._fetchedAt).toLocaleDateString() : ''}
        </div>
      </div>`;
    })()}
    ${
      crossedImpacted.length
        ? (() => {
            const p1count = crossedImpacted.filter(
              (l) => (MPG_PERMIT[l.type] || MPG_PERMIT.other).phase1block,
            ).length;
            const stateNote =
              S.siteHazards && S.siteHazards.state
                ? ' The site is in ' +
                  esc(S.siteHazards.state) +
                  ', which adds state-layer permitting on top of federal requirements — see Section 05 for state-specific timelines.'
                : '';
            const intro =
              p1count > 0
                ? '<p class="t-body" style="margin-bottom:10px;color:#B45309"><b>' +
                  p1count +
                  ' of the ' +
                  crossedImpacted.length +
                  ' mapped constraint' +
                  (crossedImpacted.length !== 1 ? 's are' : ' is') +
                  ' on the Phase 1 critical path.</b> These permit actions must begin at or before site control — they cannot be compressed once design starts.' +
                  stateNote +
                  '</p>'
                : '<p class="t-body" style="margin-bottom:10px">' +
                  crossedImpacted.length +
                  ' constraint' +
                  (crossedImpacted.length !== 1 ? 's intersect' : 'intersects') +
                  ' the current layout, none on the Phase 1 critical path. Permit coordination should start during Phase 1 design development — waiting until NTP is a reliable way to slip schedule.' +
                  stateNote +
                  '</p>';
            const rows = crossedImpacted
              .map(function (l) {
                const mpg = MPG_PERMIT[l.type] || MPG_PERMIT.other;
                const isP1 = mpg.phase1block;
                const lever =
                  mpg.lever ||
                  mpg.detail ||
                  'Coordinate with Civil EOR and applicable regulatory agencies before finalizing layout or construction.';
                const imp2 =
                  typeof CONSTRAINT_IMPACT !== 'undefined' ? CONSTRAINT_IMPACT[l.type] || {} : {};
                return (
                  '<tr>' +
                  '<td><b>' +
                  esc(l.name) +
                  '</b><br><span style="font-size:8px;color:#6B7280">' +
                  esc((TYPES[l.type] && TYPES[l.type].label) || l.type) +
                  '</span></td>' +
                  '<td style="font-size:9px">' +
                  esc(mpg.trigger) +
                  '</td>' +
                  '<td style="font-size:9px">' +
                  esc(lever) +
                  '</td>' +
                  '<td style="font-size:8.5px;color:#7C2D12">' +
                  (imp2.cost ? esc(imp2.cost) : '—') +
                  '</td>' +
                  '<td style="font-size:8.5px;color:#1E3A5F">' +
                  (imp2.schedule ? esc(imp2.schedule) : '—') +
                  '</td>' +
                  '<td style="text-align:center">' +
                  (isP1
                    ? '<span class="bd bd-r">Phase 1 Blocker</span>'
                    : '<span class="bd bd-nb">Non-blocking</span>') +
                  '</td>' +
                  '</tr>'
                );
              })
              .join('');
            return (
              intro +
              '<div class="tbl" style="overflow-x:auto"><table style="min-width:700px"><thead><tr><th style="width:16%">Constraint</th><th style="width:16%">Permit Trigger</th><th>Engineering Lever</th><th style="width:18%;font-size:8px">Cost Exposure</th><th style="width:16%;font-size:8px">Schedule</th><th style="width:11%;text-align:center">Phase 1?</th></tr></thead><tbody>' +
              rows +
              '</tbody></table></div>'
            );
          })()
        : `<p class="t-body" style="color:#16A34A">No mapped constraints intersect the current layout. Field verification — survey, wetland delineation, Phase I ESA — is still required before committing to a close date.</p>`
    }
    
    ${(() => {
      const zp = S.zoningProfile;
      if (!zp || !zp.zoning || !zp.dc_use) return '';
      const dcStat = zp.dc_use.status || 'unknown';
      const statusTxt = {
        permitted_by_right:
          'permits data centers by right in this zone — no discretionary entitlement required before applying for building permits',
        conditional_use:
          'requires a Conditional Use Permit (CUP) before building permits can be issued — this is a discretionary approval with a public hearing',
        special_use_permit:
          'requires a Special Use Permit (SUP), a discretionary approval that typically requires a planning commission hearing and findings of compatibility',
        not_permitted:
          'does not permit data center use — a rezoning or text amendment would be required before development can proceed',
        unknown:
          'permit status is unconfirmed and must be verified with the local planning department before site control',
      };
      const dcNote = statusTxt[dcStat] || 'requires verification with the local AHJ';
      const noiseNote =
        zp.noise && zp.noise.construction_hours_weekday
          ? ' Construction hours are restricted to ' +
            esc(zp.noise.construction_hours_weekday) +
            ' weekdays' +
            (zp.noise.construction_hours_saturday
              ? ' and ' + esc(zp.noise.construction_hours_saturday) + ' Saturdays'
              : '') +
            '.'
          : '';
      const confColor =
        zp.confidence_overall === 'high'
          ? '#059669'
          : zp.confidence_overall === 'medium'
            ? '#D97706'
            : '#DC2626';
      const genCUP =
        zp.dc_use && zp.dc_use.notes
          ? '<br><span style="font-size:8.5px;color:#374151">' + esc(zp.dc_use.notes) + '</span>'
          : '';
      return (
        '<div class="co info" style="margin-bottom:12px"><strong>' +
        esc(zp.zoning.code || '?') +
        ' — ' +
        esc(zp.jurisdiction?.city || '') +
        (zp.jurisdiction?.state ? ', ' + esc(zp.jurisdiction.state) : '') +
        ': </strong>' +
        'The ' +
        esc(zp.zoning.code) +
        ' designation ' +
        dcNote +
        '.' +
        genCUP +
        noiseNote +
        ' <span style="font-size:8px;color:' +
        confColor +
        '">Confidence: ' +
        (zp.confidence_overall || 'low').toUpperCase() +
        '</span></div>'
      );
    })()}
    ${(() => {
      const hz2 = S.siteHazards || {};
      const state = hz2.state || '';
      if (!state && !crossedImpacted.length) return '';
      const stateNotes = {
        TX: 'Texas adds TCEQ stormwater (TPDES CGP) and a state 401 WQC on any Section 404 actions — three parallel federal/state permit tracks.',
        OK: 'Oklahoma ODEQ OKR10 stormwater NOI required at least 14 days before land disturbance. No pre-filing meeting required for 404/401.',
        IN: 'Indiana requires a 30-day IDEM pre-filing conference before the 401 WQC application — confirm this timing with civil counsel before site control.',
        VA: 'Virginia adds a mandatory VWP (Virginia Water Protection Permit) independent of federal Section 404, plus VESCP E&S plan approval before grading can start.',
        MS: 'Mississippi MDEQ stormwater NOI processing runs 90+ days. Submit before any design activities that could affect the permit window.',
        NY: 'New York adds SEQR environmental review and NYSDEC permit tracks; NYISO interconnection is the longest-lead item in New York.',
        NV: 'Nevada water rights must be secured before design is started — first action on any Nevada site.',
        AL: 'Alabama requires a Rain Event Action Plan (REAP) for sites over 10 acres under the ADEM NPDES Construction General Permit.',
      };
      const note = stateNotes[state];
      if (!note) return '';
      return (
        '<p class="t-body" style="margin:0 0 12px;line-height:1.65"><strong>' +
        esc(state) +
        ' note: </strong>' +
        note +
        '</p>'
      );
    })()}
    <div class="subsec" style="margin-top:16px">Permit Timeline</div>
    ${(() => {
      const gantt = ganttItems;
      if (!gantt.length)
        return '<p class="t-body" style="color:var(--txt2)">No permit items identified — place constraints and configure site hazards to populate this schedule.</p>';
      const maxMo = Math.max(...gantt.map((g) => g.max), 6);
      const toX = (mo) => ((mo / maxMo) * 100).toFixed(1);
      return (
        '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:9px"><thead><tr><th style="width:28%;text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Permit / Action</th><th style="width:12%;text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Agency</th><th style="text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Timeline (months)</th></tr></thead><tbody>' +
        gantt
          .map((g) => {
            const barCls = g.phase1 ? 'gbar-p1' : 'gbar-std';
            const badge = g.phase1
              ? '<span class="bd bd-r" style="font-size:7px;padding:1px 4px">Phase 1</span>'
              : '';
            return (
              '<tr><td style="padding:3px 6px;font-weight:600">' +
              esc(g.name) +
              badge +
              '</td>' +
              '<td style="padding:3px 6px;color:var(--txt2)">' +
              esc(g.agency || '') +
              '</td>' +
              '<td style="padding:3px 6px"><div style="position:relative;height:14px;background:var(--bg2);border-radius:3px;overflow:hidden">' +
              '<div class="' +
              barCls +
              '" style="position:absolute;left:' +
              toX(g.min) +
              '%;width:' +
              toX(g.max - g.min) +
              '%;height:100%;border-radius:2px;opacity:0.85"></div>' +
              '<span style="position:absolute;right:4px;top:50%;transform:translateY(-50%);font-size:7.5px;color:var(--txt2)">' +
              g.min +
              '–' +
              g.max +
              ' mo</span>' +
              '</div></td></tr>' +
              (g.note
                ? '<tr><td colspan="3" style="padding:0 6px 4px 24px;font-size:7.5px;color:#6B7280;font-style:italic">' +
                  esc(g.note) +
                  '</td></tr>'
                : '')
            );
          })
          .join('') +
        '</tbody></table></div>'
      );
    })()}
  </div>

  <!-- /rpt:regulatory -->

  <!-- rpt:hazards --><!-- 04b SITE HAZARDS & INSURANCE PARAMETERS -->
  ${(() => {
    const hz2 = S.siteHazards || {};
    const seismic = hz2.seismic || {};
    const hasAny =
      hz2.wind || seismic.sds || hz2.snow || hz2.hail || bfeVal != null || hz2.fmGlobal;
    if (!hasAny) return '';

    // ── Design parameter rows ────────────────────────────────────
    const sdcColor = seismic.sdc >= 'D' ? '#DC2626' : seismic.sdc === 'C' ? '#D97706' : '#15803D';
    const windColor = hz2.wind >= 160 ? '#DC2626' : hz2.wind >= 130 ? '#D97706' : '#374151';
    const designRows = [];
    if (seismic.sds) {
      designRows.push({
        param: 'Seismic SDC ' + esc(seismic.sdc || '?'),
        values: 'SDS=' + seismic.sds + ' · SD1=' + seismic.sd1 + ' · PGA=' + seismic.pga + ' g',
        standard: 'ASCE 7-22 Risk Cat ' + (hz2.rc || 'II'),
        flag:
          seismic.sdc >= 'D'
            ? '<span class="bd bd-r">High Seismic</span>'
            : seismic.sdc === 'C'
              ? '<span class="bd bd-a">Moderate</span>'
              : '<span class="bd bd-g">Low</span>',
        insurance:
          'SDC D/E/F → enhanced structural peer review required; seismic risk pool; may trigger separate seismic endorsement on builders risk',
        mitigation:
          seismic.sdc >= 'D'
            ? 'Special moment frame or shear wall system (SMRF/SRCW). Structural EOR must be SEOR-certified in state. Generator pads and equipment curbs require seismic anchorage calcs. Engage geotech for site-specific site class verification (default Dχ if not measured).'
            : 'Standard structural detailing per ASCE 7-22 SDC B/C. Verify site class with geotech — default Site Class D is conservative; Site Class C may reduce demands.',
      });
    }
    if (hz2.wind) {
      designRows.push({
        param: 'Design Wind V<sub>ult</sub>',
        values: hz2.wind + ' mph',
        standard: 'ASCE 7-22 MRI 700-yr',
        flag:
          hz2.wind >= 160
            ? '<span class="bd bd-r">Extreme Wind</span>'
            : hz2.wind >= 130
              ? '<span class="bd bd-a">High Wind</span>'
              : '<span class="bd bd-g">Moderate</span>',
        insurance:
          hz2.wind >= 130
            ? 'High-wind zone: FM Global DS 1-28 (wind/hail) applies. Enhanced cladding spec required. Potential wind premium surcharge on property policy.'
            : 'Standard wind coverage. Confirm FM Global compliance if applicable.',
        mitigation:
          hz2.wind >= 160
            ? 'Enhanced cladding and roofing specification required (ASTM E1592, +/-6 psf min uplift test). Roof edge metal per FM 1-49. Canopy/overhang geometry restrictions. Coordinate with FM Global before cladding procurement.'
            : hz2.wind >= 130
              ? 'Cladding must meet enhanced pressure requirements. Roof fastening per FM 1-29. Consider impact-resistant glazing at ground level.'
              : 'Standard ASCE 7-22 compliance. Verify component and cladding pressures with structural EOR.',
      });
    }
    if (hz2.snow) {
      designRows.push({
        param: 'Ground Snow P<sub>g</sub>',
        values: hz2.snow + ' psf',
        standard: 'ASCE 7-22 §7',
        flag:
          hz2.snow >= 50
            ? '<span class="bd bd-a">Heavy Snow</span>'
            : hz2.snow >= 25
              ? '<span class="bd bd-a">Moderate</span>'
              : '<span class="bd bd-g">Light</span>',
        insurance:
          'Snow load affects roof spec and potential business interruption in severe winters.',
        mitigation:
          hz2.snow >= 50
            ? 'Balanced + unbalanced + drift loading governs. Heated roof or snow retention system may be required at equipment access areas. Structural EOR to evaluate HVAC curb drift accumulation.'
            : 'Standard balanced/unbalanced analysis per ASCE 7-22. Confirm roof slope and drainage to prevent ponding.',
      });
    }
    if (hz2.hail) {
      const isVSH = hz2.hail === 'VSH' || hz2.hail === 'MSH';
      designRows.push({
        param: 'FM Hail Zone',
        values: esc(
          hz2.hail === 'VSH'
            ? 'Very Severe Hail (VSH)'
            : hz2.hail === 'MSH'
              ? 'Moderate-Severe Hail (MSH)'
              : hz2.hail === 'SH'
                ? 'Severe Hail (SH)'
                : hz2.hail,
        ),
        standard: 'FM Global DS 1-40',
        flag: isVSH ? '<span class="bd bd-r">VSH/MSH</span>' : '<span class="bd bd-g">SH</span>',
        insurance:
          'VSH/MSH: FM Global requires Class 1 hail-rated IMP roof system. Rooftop equipment requires wind/hail-rated curb and equipment covers. Non-compliant roofs may void FM coverage or trigger significant premium loading.',
        mitigation:
          'Run roof system through RoofNav (fmglobal.com/roofnav) before procurement — not all IMP systems qualify in VSH zones. Specify factory-mutual approved fasteners. Equipment on roof requires site-specific approval from FM Global field engineer before installation.',
      });
    }
    if (bfeVal != null) {
      const fmFFE = hz2.fmGlobal === 'yes' ? bfeVal + 3 : bfeVal + 2;
      designRows.push({
        param: 'Flood / Min FFE',
        values:
          'BFE ' +
          bfeVal +
          ' ft → Min FFE ' +
          (floodFFE ? floodFFE.toFixed(1) : fmFFE.toFixed(1)) +
          ' ft AMSL',
        standard:
          hz2.fmGlobal === 'yes' ? 'FM Global DS 1-40: BFE+3 ft' : 'IBC / ASCE 24: BFE+2 ft',
        flag:
          S.activeFloodScenario === '100yr'
            ? '<span class="bd bd-a">Zone AE</span>'
            : '<span class="bd bd-r">Zone VE/AO</span>',
        insurance:
          'Flood zone: NFIP/private flood insurance required post-construction. Builders risk requires flood rider (not included in standard policy). FM Global DS 1-40 applies if applicable. Zone VE/Coastal: wind-driven rain endorsement strongly recommended.',
        mitigation:
          'Confirm FFE is achievable without prohibitive fill quantities (check cut/fill section). CLOMR required if fill raises BFE — coordinate with FEMA before grading. All mechanical, electrical, and generator equipment must be at or above FFE. Coordinate FM Global DS 1-40 FFE with structural EOR before design freeze.',
      });
    }
    if (hz2.fmGlobal === 'yes') {
      designRows.push({
        param: 'FM Global (DS 1-40)',
        values: 'FM Global insured — DS 1-40 applies',
        standard: 'FM Global Data Sheet 1-40',
        flag: '<span class="bd bd-b">FM Global</span>',
        insurance:
          'All construction, testing, and commissioning activities must meet DS 1-40 requirements. FM engineer site visit required before roof installation and again at substantial completion. Non-compliance can void property insurance coverage.',
        mitigation:
          'Engage FM Global field engineer at schematic design (not at construction). Provide: site plan, roof system cut sheets, generator fuel system layout, fire protection hydraulic calcs. Allow 4–6 weeks for FM review of roof system — do not procure IMP before FM approval.',
      });
    }

    if (!designRows.length) return '';

    const rows = designRows
      .map(
        (r, i) =>
          '<tr style="background:' +
          (i % 2 ? '#F8FAFC' : '#fff') +
          ';border-bottom:1px solid #E2E8F0">' +
          '<td style="padding:6px 10px;font-weight:600;color:#111827;vertical-align:top;white-space:nowrap">' +
          r.param +
          '</td>' +
          '<td style="padding:6px 10px;font-size:9.5px;color:#374151;vertical-align:top;font-variant-numeric:tabular-nums">' +
          r.values +
          '</td>' +
          '<td style="padding:6px 10px;font-size:8.5px;color:#6B7280;vertical-align:top">' +
          r.standard +
          '</td>' +
          '<td style="padding:6px 10px;vertical-align:top">' +
          r.flag +
          '</td>' +
          '<td style="padding:6px 10px;font-size:8.5px;color:#374151;vertical-align:top;line-height:1.45">' +
          r.insurance +
          '</td>' +
          '<td style="padding:6px 10px;font-size:8.5px;color:#374151;vertical-align:top;line-height:1.45">' +
          r.mitigation +
          '</td>' +
          '</tr>',
      )
      .join('');

    return (
      '<div class="sec">' +
      '<div class="sec-head">' +
      '<div class="sec-n">04a</div>' +
      '<div class="sec-t">Structural Hazards &amp; Insurance Parameters</div>' +
      '</div>' +
      '<p class="t-body" style="margin-bottom:12px">Design parameters derived from ASCE 7-22 USGS hazard data. Insurance implications and mitigation actions are based on FM Global Data Sheet 1-40, IBC requirements, and standard US property insurance practice for hyperscale data centers.</p>' +
      '<div style="overflow-x:auto">' +
      '<table style="min-width:900px;border:1px solid #E2E8F0;border-radius:4px;overflow:hidden">' +
      '<thead>' +
      '<tr style="background:#F9FAFB;border-bottom:1.5px solid #E2E8F0">' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:14%">HAZARD PARAMETER</th>' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:12%">MEASURED VALUE</th>' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:10%">CODE / STANDARD</th>' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:8%">SEVERITY</th>' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:28%">INSURANCE TRIGGER &amp; IMPACT</th>' +
      '<th style="padding:5px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left;width:28%">DESIGN &amp; PROCUREMENT MITIGATION</th>' +
      '</tr>' +
      '</thead>' +
      '<tbody>' +
      rows +
      '</tbody>' +
      '</table>' +
      '</div>' +
      '<div style="margin-top:8px;padding:6px 10px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:4px;font-size:7.5px;color:#9CA3AF;line-height:1.5">' +
      'Insurance implications are directional and based on typical US property/builders risk practice. Confirm requirements with your insurance broker and FM Global field engineer before design freeze. Parameters sourced from USGS ASCE 7-22 Hazard Tool.' +
      '</div>' +
      '</div>'
    );
  })()}

<!-- /rpt:hazards -->

  <!-- permit schedule moved to section 04 regulatory -->
  ${(() => {
    const gantt = ganttItems;
    if (!gantt.length)
      return '<p class="t-body" style="color:var(--txt2)">No permit items identified — place constraints and configure site hazards to populate this schedule.</p>';
    const maxMo = Math.max(...gantt.map((g) => g.max), 6);
    const toX = (mo) => ((mo / maxMo) * 100).toFixed(1);
    return (
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:9px"><thead><tr><th style="width:28%;text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Permit / Action</th><th style="width:12%;text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Agency</th><th style="text-align:left;padding:3px 6px;border-bottom:1px solid var(--bdr)">Timeline (months)</th></tr></thead><tbody>' +
      gantt
        .map((g) => {
          const barCls = g.phase1 ? 'gbar-p1' : 'gbar-std';
          const badge = g.phase1
            ? '<span class="bd bd-r" style="font-size:7px;padding:1px 4px">Phase 1</span>'
            : '';
          return (
            '<tr><td style="padding:3px 6px;font-weight:600">' +
            esc(g.name) +
            badge +
            '</td>' +
            '<td style="padding:3px 6px;color:var(--txt2)">' +
            esc(g.agency || '') +
            '</td>' +
            '<td style="padding:3px 6px"><div style="position:relative;height:14px;background:var(--bg2);border-radius:3px;overflow:hidden">' +
            '<div class="' +
            barCls +
            '" style="position:absolute;left:' +
            toX(g.min) +
            '%;width:' +
            toX(g.max - g.min) +
            '%;height:100%;border-radius:2px;opacity:0.85"></div>' +
            '<span style="position:absolute;right:4px;top:50%;transform:translateY(-50%);font-size:7.5px;color:var(--txt2)">' +
            g.min +
            '–' +
            g.max +
            ' mo</span>' +
            '</div></td></tr>' +
            (g.note
              ? '<tr><td colspan="3" style="padding:0 6px 4px 24px;font-size:7.5px;color:#6B7280;font-style:italic">' +
                esc(g.note) +
                '</td></tr>'
              : '')
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  })()}
  <!-- /rpt:permit_schedule -->

    </div><!-- /page -->`;

  // ── MPG Design Decisions section ─────────────────────────────────────────
  const mpgDecisions = [];
  // FM Global involvement affects multiple constraint thresholds
  if (S.fmGlobal === 'yes') {
    mpgDecisions.push({
      cat: 'Insurance',
      desc: 'FM Global DS 1-40 applies. FFE requirement: BFE + 3 ft (vs IBC minimum 2 ft). Fire water: closed-loop preferred. All fuel/hazardous material storage locations require FM review.',
      lever:
        'Coordinate FFE with FM Global before CLOMR filing. Confirm DS 1-40 storm threshold for site state.',
    });
  }
  // Transmission line setbacks in effect
  const txLayers = S.layers.filter(
    (l) =>
      l.type &&
      (l.type.startsWith('line_') || l.type === 'corridor') &&
      l.visible &&
      l.polys.length,
  );
  if (txLayers.length) {
    const kVs = txLayers.map((l) => TYPES[l.type]?.label || l.type).join(', ');
    mpgDecisions.push({
      cat: 'EMF Setback',
      desc:
        'Transmission line setbacks applied: ' +
        kVs +
        '. Generator sets, BESS, and occupied structures excluded from setback envelope.',
      lever:
        'Orient DC long axis perpendicular to line where possible to minimize setback impact on pad width. MV ductbank must avoid paralleling line within setback zone.',
    });
  }
  // Gas pipeline blastzone
  const gasLayers = S.layers.filter(
    (l) =>
      l.type &&
      (l.type.startsWith('gas_') || l.type === 'pipeline_gas') &&
      l.visible &&
      l.polys.length,
  );
  if (gasLayers.length) {
    mpgDecisions.push({
      cat: 'Gas Blast Radius',
      desc: 'High-pressure gas pipeline identified. No-build zone enforced per ASME B31.8. Blast radius requires site-specific calculation by qualified pipeline engineer.',
      lever:
        'Confirm MAOP and pipe diameter with pipeline operator in Phase 1. Aerial trestle MV crossing preferred over buried if ductbank must cross.',
    });
  }
  // Wetland avoidance
  const wetLayers = S.layers.filter(
    (l) => l.type && l.type.startsWith('wetland') && l.visible && l.polys.length,
  );
  if (wetLayers.length) {
    mpgDecisions.push({
      cat: 'Wetland Avoidance',
      desc: 'Jurisdictional or potential wetlands identified. Phase 1 footprint must be on upland. All MV routes and laydown areas must avoid wetland polygons.',
      lever:
        'Commission field delineation and USACE Approved JD before committing Phase 1 layout. NWP 39/57 for small impacts; Individual Permit for larger.',
    });
  }
  // Floodplain FFE
  const floodLayers = S.layers.filter(
    (l) => l.type && l.type.startsWith('flood') && l.visible && l.polys.length,
  );
  if (floodLayers.length) {
    const reqFFE =
      S.fmGlobal === 'yes' ? 'BFE + 3 ft (FM Global DS 1-40)' : 'BFE + 2 ft (IBC ASCE 24)';
    mpgDecisions.push({
      cat: 'FFE / CLOMR',
      desc:
        'FEMA-regulated flood zone(s) mapped on site. Finished floor elevation requirement: ' +
        reqFFE +
        '. CLOMR required before grading permits if any fill raises BFE.',
      lever:
        'Initiate CLOMR at Phase 1 kickoff — 6–12 month typical duration. Balance cut/fill to achieve compensatory storage (no net rise). Coordinate BFE with FM Global before design freeze.',
    });
  }
  if (mpgDecisions.length && sel.has('program')) {
    html +=
      '<div class="subsec" style="margin-top:20px">Site Layout Decisions</div>' +
      '<p class="t-body" style="margin-bottom:10px">The following site-specific factors directly influenced placement decisions, finished floor elevation, and infrastructure routing.</p>' +
      mpgDecisions
        .map(
          (d) =>
            '<div style="margin-bottom:12px;padding:10px 12px;border-left:3px solid var(--acc);background:#F9FAFB;border-radius:0 4px 4px 0">' +
            '<div style="font-size:9px;font-weight:700;color:var(--acc);letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px">' +
            esc(d.cat) +
            '</div>' +
            '<p class="t-body" style="margin:0 0 6px">' +
            esc(d.desc) +
            '</p>' +
            '<p class="t-body" style="margin:0;color:#374151"><b>Lever:</b> ' +
            esc(d.lever) +
            '</p>' +
            '</div>',
        )
        .join('');
  }

  // ══════════════════════════════════════════════════════════════════════
  // SECTION 07 — SEQUENTIAL PHASE PLAN VIEWS (canvas snapshots)
  // ══════════════════════════════════════════════════════════════════════
  if (_phaseViews.length) {
    html += '<div class="subsec">Phase-by-Phase Site Evolution</div>';

    _phaseViews.forEach((pv, i) => {
      const isFirst = i === 0,
        isLast = i === _phaseViews.length - 1;
      const prevMW = i > 0 ? _phaseViews[i - 1].cumGrossMW : 0;
      const deltaMW = pv.grossMW;
      const deltaDCs = i > 0 ? pv.cumDCs - _phaseViews[i - 1].cumDCs : pv.cumDCs;

      // Per-phase data
      const phObj = phases.find((ph) => ph.label === pv.label || ph.id === pv.phaseId) || {};
      const phDCs = placed.filter((pl) => pl.phaseId === phObj.id);
      const phConflicts = phDCs.flatMap((pl) =>
        (pl.cDetails || []).map((d) => ({ ...d, bldg: pl.label })),
      );
      const phSubLabels = [
        ...new Set(
          phDCs.flatMap((pl) =>
            (S.substations || [])
              .filter((sub) => (sub.servesDCLabels || []).includes(pl.label))
              .map((sub) => sub.label),
          ),
        ),
      ];
      const phRoutes = mvRoutes.filter((r) => phDCs.some((pl) => pl.label === r.dcLabel));
      const phCF = phDCs.map((pl) => calcCutFill(pl)).filter(Boolean);
      const phNetCF = phCF.reduce((s, r) => s + r.cutCY - r.fillCY, 0);
      const templates = [...new Set(phDCs.map((pl) => pl.template).filter(Boolean))];
      const hallCounts = [...new Set(phDCs.map((pl) => pl.dh || pl.halls).filter(Boolean))];

      // ── Build narrative ──────────────────────────────────────────────
      const narrative = (() => {
        let parts = [];
        // Placement sentence
        if (phDCs.length) {
          const tmplStr = templates.length === 1 ? templates[0] : 'mixed template';
          const hallStr = hallCounts.length === 1 ? hallCounts[0] + '-hall' : 'variable';
          parts.push(
            esc(pv.label) +
              ' adds ' +
              deltaDCs +
              ' ' +
              hallStr +
              ' ' +
              esc(tmplStr) +
              ' building' +
              (deltaDCs !== 1 ? 's' : '') +
              ' to the campus' +
              (isFirst
                ? ', establishing the initial ' + deltaMW + ' MW footprint'
                : ', expanding the campus to ' + pv.cumGrossMW + ' MW gross') +
              '. ',
          );
        }
        // Constraint interactions
        if (phConflicts.length) {
          const p1c = phConflicts.filter(
            (d) => (MPG_PERMIT[d.type] || MPG_PERMIT.other)?.phase1block,
          );
          const nonP1c = phConflicts.filter(
            (d) => !(MPG_PERMIT[d.type] || MPG_PERMIT.other)?.phase1block,
          );
          if (p1c.length) {
            parts.push(
              '<strong>' +
                p1c.length +
                ' Phase 1 critical-path constraint' +
                (p1c.length !== 1 ? 's' : '') +
                ' affect' +
                (p1c.length === 1 ? 's' : '') +
                ' this phase</strong> — ' +
                p1c.map((d) => esc(d.name || d.type) + ' at ' + esc(d.bldg)).join(', ') +
                '. Permit actions must begin at or before site control. ',
            );
          } else if (nonP1c.length) {
            parts.push(
              nonP1c.length +
                ' non-blocking constraint' +
                (nonP1c.length !== 1 ? 's intersect' : ' intersects') +
                " this phase's footprint (" +
                nonP1c.map((d) => esc(d.name || d.type)).join(', ') +
                ') — permit coordination required before construction. ',
            );
          }
        } else if (phDCs.length) {
          parts.push(
            "No mapped constraints intersect this phase's buildings in the current layout. ",
          );
        }
        // MV routing
        if (phRoutes.length && S.scale) {
          const maxFt = Math.max(
            ...phRoutes.map((r) =>
              r.segs
                ? r.segs.reduce((a, [x1, y1, x2, y2]) => a + Math.hypot(x2 - x1, y2 - y1), 0) /
                  S.scale
                : 0,
            ),
          );
          const tier =
            maxFt <= MV_PRECAST_FT
              ? 'standard precast'
              : maxFt <= MV_CIP_FT
                ? 'CIP'
                : 'CIP-extended';
          parts.push(
            'Medium-voltage routing lands in the ' +
              tier +
              ' range (max run ~' +
              Math.round(maxFt).toLocaleString() +
              ' ft). ',
          );
        }
        // Substation
        if (phSubLabels.length) {
          parts.push('Power delivery via ' + phSubLabels.join(' and ') + '. ');
        }
        // Earthwork
        if (phCF.length) {
          const absNet = Math.abs(phNetCF);
          if (absNet > 500) {
            parts.push(
              'Grading for this phase: ~' +
                absNet.toLocaleString() +
                ' CY net ' +
                (phNetCF >= 0 ? 'export' : 'import') +
                '. ',
            );
          }
        }
        // Setback warnings
        const sbWarns = phDCs.flatMap((pl) =>
          (pl.sbWarnings || []).map((w) => ({ bldg: pl.label, warn: w })),
        );
        if (sbWarns.length) {
          parts.push(
            '<span style="color:#D97706"><strong>Setback warning on ' +
              sbWarns.map((w) => esc(w.bldg)).join(', ') +
              '</strong> — review security setback compliance before finalising site plan.</span> ',
          );
        }
        if (!parts.length)
          parts.push(
            'Phase ' +
              esc(pv.label) +
              ': ' +
              deltaMW +
              ' MW, ' +
              deltaDCs +
              ' building' +
              (deltaDCs !== 1 ? 's' : '') +
              '. ',
          );
        return (
          '<p class="t-body" style="margin:0 0 6px;line-height:1.65">' + parts.join('') + '</p>'
        );
      })();

      // ── Phase section header ─────────────────────────────────────────
      html += `<div style="margin:${isFirst ? '16' : '20'}px 0 0">
        <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:${pv.color}18;border-left:4px solid ${pv.color};border-bottom:1px solid #E2E8F0;border-radius:4px 4px 0 0">
          <div style="background:${pv.color};color:#fff;font-size:9px;font-weight:700;padding:3px 8px;border-radius:3px;letter-spacing:.05em">${esc(pv.label)}</div>
          <div style="font-size:11px;font-weight:600;color:#1E293B">Site Plan — Cumulative through ${esc(pv.label)}</div>
          <div style="margin-left:auto;display:flex;align-items:center;gap:12px">
            <span style="font-size:9px;color:#475569">This phase: <b style="color:${pv.color}">+${deltaMW} MW · +${deltaDCs} DC${deltaDCs !== 1 ? 's' : ''}</b></span>
            <span style="font-size:9px;color:#475569">Campus total: <b style="color:#1E293B">${pv.cumGrossMW} MW · ${pv.cumDCs} DCs</b></span>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 2fr;gap:0;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 4px 4px;overflow:hidden">
          <!-- Narrative column -->
          <div style="padding:12px 14px;background:#FAFAFA;border-right:1px solid #E2E8F0">
            <div class="subsec" style="margin-top:0">Phase Rationale</div>
            ${narrative}
            <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:4px">
              ${phDCs
                .slice(0, 6)
                .map(
                  (
                    pl,
                  ) => `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:3px;padding:5px 8px">
                <div style="font-size:7.5px;font-weight:700;color:#9CA3AF;letter-spacing:.08em;text-transform:uppercase">${esc(pl.label)}</div>
                <div style="font-size:9px;font-weight:600;color:#111827">${esc(pl.template || '—')} · ${pl.dh || pl.halls || '—'}-hall</div>
                ${pl.conflict ? '<div style="font-size:7.5px;color:#DC2626;margin-top:1px">Conflict</div>' : ''}
              </div>`,
                )
                .join('')}
            </div>
          </div>
          <!-- Phase buildings summary (replaces canvas snapshot — no freeze) -->
          <div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:4px;padding:8px 10px;font-size:8.5px">
            <div style="font-size:8px;font-weight:700;color:#9CA3AF;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px">Buildings — ${esc(pv.label)}</div>
            ${
              (pv.buildings || []).length
                ? pv.buildings
                    .map(
                      (b) => `
              <div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid #F3F4F6">
                <span style="font-weight:600;color:#111">${esc(b.label)}</span>
                <span style="color:#6B7280">${b.halls}H · ${b.template === 'Kanso' ? 'KS' : 'MT'} · ${b.siteW ? Math.round(b.siteW) : 0}×${b.siteL ? Math.round(b.siteL) : 0} ft</span>
              </div>`,
                    )
                    .join('')
                : `<div style="color:#9CA3AF;font-style:italic">No buildings placed</div>`
            }
            <div style="margin-top:6px;display:flex;gap:12px;font-size:8px;color:#374151;font-weight:600">
              <span>${pv.cumDCs} DC${pv.cumDCs !== 1 ? 's' : ''} cumulative</span>
              <span>${pv.cumGrossMW} MW gross</span>
            </div>
          </div>

        </div>

        <!-- Stat strip -->
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:1px;background:#E2E8F0;margin-bottom:${isLast ? 0 : 2}px">
          ${[
            ['Gross MW', '' + deltaMW + ' MW'],
            ['IT Load', '' + pv.itMW + ' MW IT'],
            ['Data Halls', '' + pv.halls],
            ['DCs (Cumul.)', '' + pv.cumDCs],
            ['Campus MW', '' + pv.cumGrossMW + ' MW'],
          ]
            .map(
              ([l, v]) => `<div style="background:#F8FAFC;padding:5px 10px;text-align:center">
            <div style="font-size:7px;font-weight:700;color:#94A3B8;letter-spacing:.05em;text-transform:uppercase;margin-bottom:2px">${l}</div>
            <div style="font-size:11px;font-weight:600;color:#1E293B">${v}</div>
          </div>`,
            )
            .join('')}
        </div>
      </div>`;
    });
  }

  // ══════════════════════════════════════════════════════════════════════
  // EXHIBIT F — CONCEPTUAL FINANCIAL FORECAST
  // ══════════════════════════════════════════════════════════════════════
  await new Promise((r) => setTimeout(r, 16)); // yield before financial — full frame
  if (sel.has('financial')) {
    html += '<!-- rpt:financial -->';
    (() => {
      const CA = COST_ASSUMPTIONS;
      const fmt = (n, dec = 0) =>
        n == null || isNaN(n)
          ? '—'
          : '$' +
            (n / 1000).toLocaleString('en-US', {
              minimumFractionDigits: dec,
              maximumFractionDigits: dec,
            }) +
            'K';
      const fmtM = (n, dec = 1) =>
        n == null || isNaN(n)
          ? '—'
          : '$' +
            (n / 1000000).toLocaleString('en-US', {
              minimumFractionDigits: dec,
              maximumFractionDigits: dec,
            }) +
            'M';
      const pct = (n) => (n == null || isNaN(n) ? '—' : (n * 100).toFixed(1) + '%');
      const num = (n, dec = 0) =>
        n == null || isNaN(n)
          ? '—'
          : n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      // Auto-switch K/M based on magnitude
      const fmtAuto = (n) =>
        n == null || isNaN(n)
          ? '—'
          : n >= 500000
            ? '$' + (n / 1000000).toFixed(1) + 'M'
            : n >= 1000
              ? '$' + Math.round(n / 1000) + 'K'
              : '$' + Math.round(n);

      // ── Phase summaries ──────────────────────────────────────────────
      const phCalcs = placed.map((pl) => {
        const ph = S.phases.find((p) => p.id === pl.phaseId) || { grossMW: 0 };
        const r = phaseCalc(ph) || {};
        return {
          ...pl,
          ph,
          r,
          grossMW: ph.grossMW || 0,
          itMW: r.itLoad || 0,
          halls: r.halls || 0,
          nDCs: r.nDCs || 0,
        };
      });
      const totalGrossMW = phCalcs.reduce((a, p) => a + p.grossMW, 0);
      const totalItMW = phCalcs.reduce((a, p) => a + p.itMW, 0);
      const totalHalls = phCalcs.reduce((a, p) => a + p.halls, 0);

      // Site area from placements
      const totalSiteAcres = placed.reduce(
        (a, pl) => a + ((pl.siteWFt * pl.siteLFt) / 43560 || 0),
        0,
      );

      // Land cost (site-specific placeholder)
      const landCost = totalSiteAcres > 0 ? totalSiteAcres * CA.land.perAcre : null;
      const landClosing = landCost ? landCost * CA.land.closingPct : 0;

      // Hard costs
      let hardTotal = 0;
      const hardRows = Object.entries(CA.hard).map(([k, v]) => {
        const cost = v.perMW * totalGrossMW;
        hardTotal += cost;
        return { ...v, cost, perMW: v.perMW, key: k };
      });

      // Contingency on hard
      const hardDesignCtg = hardTotal * CA.contingency.design;
      const hardConstCtg = hardTotal * CA.contingency.construction;
      const hardWithCtg = hardTotal + hardDesignCtg + hardConstCtg;

      // Soft costs
      let softTotal = 0;
      const softRows = Object.entries(CA.soft).map(([k, v]) => {
        let cost = v.perMW * totalGrossMW;
        if (v.pct_of_hard) cost = hardTotal * v.pct_of_hard;
        if (v.pct_of_land && landCost) cost = landCost * v.pct_of_land;
        softTotal += cost;
        return { ...v, cost, key: k };
      });
      const softCtg = softTotal * CA.contingency.soft;
      const softWithCtg = softTotal + softCtg;

      // Diligence costs
      let diligenceTotal = 0;
      const dilRows = Object.entries(CA.diligence).map(([k, v]) => {
        const cost = v.lump * 1000;
        diligenceTotal += cost;
        return { ...v, cost, key: k };
      });

      // Developer fee
      const devFee = (hardWithCtg + softWithCtg) * CA.devFee;

      // Grand totals
      const subtotalExLand = hardWithCtg + softWithCtg + diligenceTotal + devFee;
      // Cost bucket definitions — must be in JS scope, before any html template literals
      const SITE_KEYS = ['civil', 'landscaping_misc'];
      const SUB_KEYS = ['electrical_hv'];
      const DC_KEYS = [
        'structural',
        'electrical_mv',
        'mechanical',
        'generators',
        'fire_security',
        'telecom_os',
      ];
      const bRows = (keys) => keys.map((k) => hardRows.find((r) => r.key === k)).filter(Boolean);
      const bSub = (keys) => bRows(keys).reduce((s, r) => s + r.cost, 0);
      const siteBktCost = bSub(SITE_KEYS),
        subBktCost = bSub(SUB_KEYS),
        dcBktCost = bSub(DC_KEYS);

      const bTable = (lbl, keys, acc) => {
        const rs = bRows(keys)
          .map((r, i) =>
            hRow(r.label, r.sub, r.cost, r.perMW, null, false, i % 2 ? '#F9FAFB' : '#fff'),
          )
          .join('');
        const s = bSub(keys);
        return (
          '<div style="margin-bottom:14px;border:1px solid #E2E8F0;border-left:3px solid ' +
          acc +
          ';border-radius:0 4px 4px 0;overflow:hidden">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px;background:#F8FAFC;border-bottom:1.5px solid #E2E8F0">' +
          '<span style="font-size:10px;font-weight:700;color:#111827">' +
          lbl +
          '</span>' +
          '<span style="font-size:8px;color:#6B7280">' +
          fmtAuto(s) +
          (totalGrossMW > 0
            ? ' &nbsp;&middot;&nbsp; $' + Math.round(s / totalGrossMW / 1000) + 'K/MW'
            : '') +
          '</span>' +
          '</div>' +
          '<table style="width:100%;border-collapse:collapse;font-family:inherit">' +
          '<tr style="background:#F9FAFB;border-bottom:1px solid #E2E8F0">' +
          '<th style="padding:4px 10px;text-align:left;font-size:7.5px;color:#9CA3AF;font-weight:700;width:22%">CATEGORY</th>' +
          '<th style="padding:4px 8px;font-size:7.5px;color:#9CA3AF;font-weight:700;width:48%">SCOPE</th>' +
          '<th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right;width:16%">EST. COST</th>' +
          '<th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right;width:14%">UNIT RATE</th>' +
          '</tr>' +
          rs +
          '</table>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 10px;background:#F1F5F9;border-top:1.5px solid #E2E8F0">' +
          '<span style="font-size:8.5px;font-weight:700;color:#374151">Subtotal</span>' +
          '<span style="font-size:9px;font-weight:700;color:#111827">' +
          fmtAuto(s) +
          (totalGrossMW > 0
            ? ' &nbsp;&middot;&nbsp; $' + Math.round(s / totalGrossMW / 1000) + 'K/MW'
            : '') +
          '</span>' +
          '</div>' +
          '</div>'
        );
      };

      const sumRow = (lbl, cost, bg, col) =>
        '<tr style="background:' +
        bg +
        ';border-bottom:1px solid #E5E7EB">' +
        '<td style="padding:6px 10px;font-size:10px;font-weight:600;color:' +
        col +
        '">' +
        lbl +
        '</td>' +
        '<td style="padding:6px 10px;font-size:10px;font-weight:600;color:' +
        col +
        ';text-align:right">' +
        fmtAuto(cost) +
        '</td>' +
        '<td style="padding:6px 10px;font-size:9px;color:' +
        col +
        ';text-align:right">' +
        (totalGrossMW > 0 ? '$' + Math.round(cost / totalGrossMW / 1000) + 'K' : '&mdash;') +
        '</td>' +
        '<td style="padding:6px 10px;font-size:9px;color:' +
        col +
        ';text-align:right">' +
        (hardTotal > 0 && cost <= hardTotal
          ? Math.round((cost / hardTotal) * 100) + '%'
          : '&mdash;') +
        '</td>' +
        '</tr>';

      const grandTotal = (landCost || 0) + landClosing + subtotalExLand;
      const costPerGrossMW = totalGrossMW > 0 ? grandTotal / totalGrossMW : 0;
      const costPerItMW = totalItMW > 0 ? grandTotal / totalItMW : 0;

      const secBg = '#0F172A';
      const accentBlue = '#3B82F6';
      const accentGreen = '#10B981';
      const accentAmber = '#F59E0B';
      const accentRed = '#EF4444';

      // ── Row helper ───────────────────────────────────────────────
      const hRow = (label, sub, cost, perMW, accent, bold, shade) => `
      <tr style="background:${shade || '#fff'};border-bottom:1px solid #F1F5F9">
        <td style="padding:6px 10px 5px;font-size:10px;font-weight:${bold ? 700 : 500};color:${accent || '#1E293B'}">${label}</td>
        <td style="padding:6px 8px 5px;font-size:8.5px;color:#64748B;line-height:1.35">${sub || ''}</td>
        <td style="padding:6px 10px 5px;font-size:10px;font-weight:${bold ? 700 : 500};color:${accent || '#1E293B'};text-align:right;white-space:nowrap">${fmtAuto(cost)}</td>
        <td style="padding:6px 10px 5px;font-size:9px;color:#64748B;text-align:right;white-space:nowrap">${perMW != null ? '$' + Math.round(perMW / 1000) + 'K/MW' : ''}</td>
      </tr>`;
      const ctgRow = (label, cost, shade) => `
      <tr style="background:${shade || '#FFFBEB'};border-bottom:1px solid #FEF3C7">
        <td style="padding:5px 10px;font-size:9.5px;font-style:italic;color:#92400E" colspan="2">${label}</td>
        <td style="padding:5px 10px;font-size:9.5px;font-style:italic;color:#92400E;text-align:right">${fmtAuto(cost)}</td>
        <td style="padding:5px 10px;font-size:9px;color:#B45309;text-align:right">${totalGrossMW > 0 ? '$' + Math.round(cost / totalGrossMW / 1000) + 'K/MW' : ''}</td>
      </tr>`;
      const totRow = (label, cost, accent, bg) => `
      <tr style="background:${bg || '#EFF6FF'};border-top:2px solid ${accent || accentBlue};border-bottom:2px solid ${accent || accentBlue}">
        <td style="padding:8px 10px;font-size:11px;font-weight:700;color:${accent || accentBlue}" colspan="2">${label}</td>
        <td style="padding:8px 10px;font-size:11px;font-weight:700;color:${accent || accentBlue};text-align:right">${fmtAuto(cost)}</td>
        <td style="padding:8px 10px;font-size:9.5px;font-weight:600;color:${accent || accentBlue};text-align:right">${totalGrossMW > 0 ? '$' + Math.round(cost / totalGrossMW / 1000) + 'K/MW' : ''}</td>
      </tr>`;

      // Phase summary rows
      const phaseRows = phCalcs.length
        ? phCalcs
            .map(
              (p, i) => `
      <tr style="border-bottom:1px solid #E2E8F0;background:${i % 2 ? '#F8FAFC' : '#fff'}">
        <td style="padding:5px 10px;font-size:10px;font-weight:600;color:#1E293B">${esc(p.ph.label || 'P' + (i + 1))}</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569">${esc(p.ph.template || '—')}</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569;text-align:right">${p.grossMW || 0} MW</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569;text-align:right">${Math.round(p.itMW) || 0} MW IT</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569;text-align:right">${p.nDCs || 0} DCs</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569;text-align:right">${p.halls || 0} halls</td>
        <td style="padding:5px 8px;font-size:9.5px;color:#475569;text-align:right">${p.siteWFt && p.siteLFt ? ((p.siteWFt * p.siteLFt) / 43560).toFixed(1) + ' ac' : '—'}</td>
        <td style="padding:5px 10px;font-size:9.5px;font-weight:600;color:${accentBlue};text-align:right">${p.grossMW ? fmtAuto((p.grossMW * (hardWithCtg + softWithCtg + devFee)) / totalGrossMW) : '—'}</td>
      </tr>`,
            )
            .join('')
        : `<tr><td colspan="8" style="padding:12px;text-align:center;color:#94A3B8">No phases placed</td></tr>`;

      html += `
    <!-- rpt:financial -->
    <div class="sec-head"><div class="sec-n">05</div><div class="sec-t">Conceptual Financial Forecast</div></div>
    <div style="background:#FFFBEB;border:1.5px dashed #F59E0B;border-radius:6px;padding:10px 14px;margin:0 0 16px;display:flex;align-items:flex-start;gap:8px">
      <span style="font-size:15px;flex-shrink:0">!</span>
      <div>
        <div style="font-size:9.5px;font-weight:700;color:#92400E;letter-spacing:.05em">DRAFT — CONCEPTUAL ESTIMATE &nbsp;|&nbsp; PLACEHOLDER UNIT COSTS</div>
        <div style="font-size:8.5px;color:#B45309;margin-top:2px;line-height:1.5">Unit costs are internal placeholders (2025 USD). Awaiting client historical construction, engineering, and diligence data to calibrate. Do not use for investment decisions. Accuracy: order-of-magnitude (±30–40%).</div>
      </div>
    </div>

    <!-- Financial narrative -->
    <p class="t-body" style="margin:0 0 12px;line-height:1.7"><strong>Cost Basis:</strong> Costs are organized into three hard-cost buckets reflecting the three major construction contracts: <em>Site, Civil &amp; Infrastructure</em> (earthwork, roads, drainage, OSP); <em>Substation &amp; High Voltage</em> (transformer, switchgear, protection relaying, substation civil); and <em>Data Centers</em> (shell, MEP, emergency generation, MV distribution within buildings). This mirrors Fluidstack's standard procurement split and allows each contract package to be benchmarked and tracked independently. Soft costs, diligence, developer fee, and land follow. MV duct bank infrastructure (inter-building duct bank runs) is included in the Site bucket at the $/MW rate — Section 03 shows the computed run lengths and tier classification for this site.</p>

    <!-- Project summary -->
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:16px">
      ${[
        ['Total Gross MW', totalGrossMW + ' MW', '#3B82F6'],
        ['Total IT MW', Math.round(totalItMW) + ' MW IT', '#8B5CF6'],
        ['Data Halls', totalHalls + ' halls', '#0891B2'],
        ['Buildings', placed.length + ' DCs', '#059669'],
        ['Site Area', totalSiteAcres > 0 ? totalSiteAcres.toFixed(1) + ' ac' : '—', '#D97706'],
        [
          '$/Gross MW',
          costPerGrossMW > 0 ? '$' + Math.round(costPerGrossMW / 1000) + 'K/MW' : '—',
          '#DC2626',
        ],
      ]
        .map(
          ([lbl, val, col]) => `
        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:5px;padding:8px 10px;text-align:center">
          <div style="font-size:8px;font-weight:700;color:#94A3B8;letter-spacing:.06em;text-transform:uppercase;margin-bottom:3px">${lbl}</div>
          <div style="font-size:13px;font-weight:700;color:${col}">${val}</div>
        </div>`,
        )
        .join('')}
    </div>

    

    <!-- Soft costs -->
    <div style="margin-bottom:14px;border:1px solid #E2E8F0;border-left:3px solid #059669;border-radius:0 4px 4px 0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px;background:#F8FAFC;border-bottom:1.5px solid #E2E8F0"><span style="font-size:10px;font-weight:700;color:#111827">Soft Costs — Engineering, Management &amp; Fees</span></div>
      <table style="width:100%;border-collapse:collapse;font-family:inherit;border:1px solid #E2E8F0;border-top:none">
        <tr style="background:#F9FAFB;border-bottom:1px solid #E2E8F0">
          <th style="padding:4px 10px;text-align:left;font-size:7.5px;color:#9CA3AF;font-weight:700;width:22%">CATEGORY</th>
          <th style="padding:4px 8px;font-size:8.5px;color:#059669;font-weight:700;width:48%">Scope</th>
          <th style="padding:5px 10px;font-size:8.5px;color:#059669;font-weight:700;text-align:right;width:16%">Est. Cost</th>
          <th style="padding:5px 10px;font-size:8.5px;color:#059669;font-weight:700;text-align:right;width:14%">Unit Rate</th>
        </tr>
        ${softRows
          .map((r, i) =>
            hRow(
              r.label,
              r.sub,
              r.cost,
              r.pct_of_hard ? null : r.pct_of_land ? null : r.perMW,
              '#059669',
              false,
              i % 2 ? '#F8FAFC' : '#fff',
            ),
          )
          .join('')}
        ${ctgRow('Soft Cost Contingency (' + pct(CA.contingency.soft) + ')', softCtg, '#F0FDF4')}
        ${totRow('Soft Cost Subtotal (with contingency)', softWithCtg, null, '#F9FAFB')}
      </table>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 10px;background:#F1F5F9;border-top:1.5px solid #E2E8F0">
        <span style="font-size:8.5px;font-weight:700;color:#374151">Soft Costs Subtotal (with contingency)</span>
        <span style="font-size:9px;font-weight:700;color:#111827">${fmtAuto(softWithCtg)}${totalGrossMW > 0 ? ' &nbsp;·&nbsp; $' + Math.round(softWithCtg / totalGrossMW / 1000) + 'K/MW' : ''}</span>
      </div>
    </div>

    <!-- Diligence costs -->
    <div style="margin-bottom:16px">
      <div style="font-size:8.5px;font-weight:700;color:#64748B;letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;background:#FEF3C7;border:1px solid #FDE68A;border-radius:4px 4px 0 0">Diligence &amp; Pre-Development Costs</div>
      <table style="width:100%;border-collapse:collapse;font-family:inherit;border:1px solid #FDE68A;border-top:none">
        <tr style="background:#FFFBEB;border-bottom:1px solid #FDE68A">
          <th style="padding:5px 10px;text-align:left;font-size:8.5px;color:#D97706;font-weight:700;width:35%">Study / Activity</th>
          <th style="padding:5px 10px;font-size:8.5px;color:#D97706;font-weight:700;text-align:right;width:20%">Est. Cost</th>
          <th style="padding:5px 10px;font-size:8.5px;color:#D97706;font-weight:700;text-align:right;width:20%">Basis</th>
          <th style="padding:5px 10px;font-size:8.5px;color:#D97706;font-weight:700;width:25%">Notes</th>
        </tr>
        ${dilRows
          .map(
            (r, i) => `
          <tr style="background:${i % 2 ? '#F8FAFC' : '#fff'};border-bottom:1px solid #FEF9C3">
            <td style="padding:5px 10px;font-size:10px;color:#1E293B${r.conditional ? ';font-style:italic' : ''}">
              ${r.label}${r.conditional ? ' <span style="font-size:8px;background:#FEF3C7;color:#D97706;padding:1px 4px;border-radius:2px">conditional</span>' : ''}
            </td>
            <td style="padding:5px 10px;font-size:10px;color:#1E293B;text-align:right">${fmt(r.cost)}</td>
            <td style="padding:5px 10px;font-size:8.5px;color:#64748B;text-align:right">Lump sum</td>
            <td style="padding:5px 10px;font-size:8.5px;color:#64748B"></td>
          </tr>`,
          )
          .join('')}
        <tr style="background:#FFFBEB;border-top:2px solid ${accentAmber}">
          <td style="padding:6px 10px;font-size:10px;font-weight:700;color:${accentAmber}">Diligence Subtotal</td>
          <td style="padding:6px 10px;font-size:10px;font-weight:700;color:${accentAmber};text-align:right">${fmt(diligenceTotal)}</td>
          <td colspan="2" style="padding:6px 10px;font-size:8.5px;color:#92400E">Includes one conditional item</td>
        </tr>
      </table>
    </div>

    <!-- Land (placeholder) -->
    <div style="margin-bottom:16px">
      <div style="font-size:8.5px;font-weight:700;color:#64748B;letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;background:#F1F5F9;border:1px solid #E2E8F0;border-radius:4px 4px 0 0">Land Acquisition (Site-Specific Placeholder)</div>
      <table style="width:100%;border-collapse:collapse;font-family:inherit;border:1px solid #E2E8F0;border-top:none">
        ${hRow('Land Purchase', `${totalSiteAcres > 0 ? totalSiteAcres.toFixed(1) + ' ac' : '—'} @ $${(CA.land.perAcre / 1000).toFixed(0)}K/ac placeholder — replace with actual LOI/appraisal`, landCost, null, '#64748B', false, '#F8FAFC')}
        ${hRow('Closing Costs', `Title insurance, transfer tax, recording fees (${pct(CA.land.closingPct)} of purchase)`, landClosing, null, '#64748B', false, '#fff')}
      </table>
    </div>

    <div style="margin-bottom:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px;background:#F8FAFC;border-bottom:1.5px solid #E2E8F0"><span style="font-size:10px;font-weight:700;color:#111827">Cost Summary</span><span style="font-size:8px;color:#6B7280">All contract packages</span></div>
      <table style="border:1px solid #E2E8F0;border-top:none">
        <tr style="background:#F9FAFB;border-bottom:1px solid #E2E8F0">
          <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;width:35%">PACKAGE</th>
          <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right;width:22%">SUBTOTAL</th>
          <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right;width:18%">$/GROSS MW</th>
          <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right;width:25%">% OF HARD</th>
        </tr>
        ${sumRow('Site, Civil &amp; Infrastructure', siteBktCost, '#F0F9FF', '#0369A1')}
        ${sumRow('Substation &amp; High Voltage', subBktCost, '#F5F3FF', '#7C3AED')}
        ${sumRow('Data Centers — Shell, MEP &amp; E&amp;G', dcBktCost, '#EFF6FF', '#1D4ED8')}
        ${sumRow('Soft Costs (with contingency)', softWithCtg, '#ECFDF5', '#059669')}
        <tr style="background:#1E293B;border-top:1.5px solid #334155">
          <td style="padding:7px 10px;font-size:10px;font-weight:700;color:#F8FAFC" colspan="2">Total Project Cost (ex-land)</td>
          <td style="padding:7px 10px;font-size:10px;font-weight:700;color:#93C5FD;text-align:right">${fmtAuto(subtotalExLand)}</td>
          <td style="padding:8px 10px;font-size:9.5px;color:#94A3B8;text-align:right">${costPerGrossMW > 0 ? '$' + Math.round(costPerGrossMW / 1000) + 'K/MW' : ''}&nbsp;±30–40%</td>
        </tr>
      </table>
    </div>

    <!-- Grand total -->
    <div style="margin-bottom:24px">
      <table style="width:100%;border-collapse:collapse;font-family:inherit;border:2px solid #1E293B;border-radius:6px">
        ${totRow('Hard Cost Subtotal', hardWithCtg, accentBlue, '#EFF6FF')}
        ${totRow('Soft Cost Subtotal', softWithCtg, accentGreen, '#ECFDF5')}
        <tr style="background:#FFFBEB;border-bottom:1px solid #FDE68A">
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:${accentAmber}" colspan="2">Diligence &amp; Pre-Development</td>
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:${accentAmber};text-align:right">${fmt(diligenceTotal)}</td>
          <td></td>
        </tr>
        <tr style="background:#FEF2F2;border-bottom:1px solid #FECACA">
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:${accentRed}" colspan="2">Developer Fee (${pct(CA.devFee)} of hard+soft)</td>
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:${accentRed};text-align:right">${fmtAuto(devFee)}</td>
          <td style="padding:6px 10px;font-size:9px;color:${accentRed};text-align:right">${totalGrossMW > 0 ? '$' + Math.round(devFee / totalGrossMW / 1000) + 'K/MW' : ''}</td>
        </tr>
        <tr style="background:#F8FAFC;border-bottom:1px solid #CBD5E1">
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:#475569" colspan="2">Land Acquisition (Placeholder)</td>
          <td style="padding:6px 10px;font-size:10px;font-weight:600;color:#475569;text-align:right">${landCost ? fmtAuto((landCost || 0) + landClosing) : '— (site-specific)'}</td>
          <td></td>
        </tr>
        <tr style="background:#0F172A;border-top:2px solid #0F172A">
          <td style="padding:10px 10px;font-size:11px;font-weight:700;color:#F8FAFC" colspan="2">TOTAL PROJECT COST (CONCEPTUAL)</td>
          <td style="padding:10px 10px;font-size:13px;font-weight:700;color:#60A5FA;text-align:right">${grandTotal > 0 ? fmtAuto(grandTotal) : '—'}</td>
          <td style="padding:10px 10px;font-size:10px;font-weight:600;color:#94A3B8;text-align:right">${costPerGrossMW > 0 ? '$' + Math.round(costPerGrossMW / 1000) + 'K/gross MW' : ''}</td>
        </tr>
        <tr style="background:#1E293B">
          <td style="padding:6px 10px;font-size:9px;color:#94A3B8" colspan="2">IT capital cost per MW (ex-land)</td>
          <td style="padding:6px 10px;font-size:9px;color:#94A3B8;text-align:right">${costPerItMW > 0 ? '$' + Math.round(costPerItMW / 1000) + 'K/IT MW' : ''}</td>
          <td style="padding:6px 10px;font-size:9px;color:#94A3B8;text-align:right">±30–40% accuracy</td>
        </tr>
      </table>
    </div>

    <!-- Assumptions footnotes -->
    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;padding:12px 14px;font-size:8px;color:#64748B;line-height:1.7;margin-bottom:16px">
      <div style="font-weight:700;color:#1E293B;margin-bottom:4px;font-size:8.5px">ASSUMPTIONS &amp; LIMITATIONS</div>
      <ol style="margin:0;padding-left:16px">
        <li>Unit costs are internal placeholders (2025 USD). Client historical construction cost data will supersede these rates when provided.</li>
        <li>Hard costs use a $/MW gross basis applied uniformly across templates; Model T and Kanso have different structural, civil, and MEP cost profiles. Template-specific rates to be applied when historical data available.</li>
        <li>Soft costs exclude FF&amp;E and tenant improvement costs beyond white space preparation. IT capital cost (servers, networking, storage) excluded.</li>
        <li>Land cost is based on a placeholder rate of $${(CA.land.perAcre / 1000).toFixed(0)}K/acre. Replace with current market appraisal, LOI, or executed PSA value.</li>
        <li>Diligence costs represent average market rates for site studies; actual scope driven by specific site constraints (wetlands, contamination, cultural resources).</li>
        <li>Financing, carry, and interest costs are excluded. Construction loan origination fees, interest reserve, and equity returns not reflected.</li>
        <li>Site-specific items excluded: utility extension / offsite infrastructure contributions, road impact fees, school impact fees, transmission line relocation.</li>
        <li>This exhibit is for conceptual planning purposes only (AACE Class 5, ±30–40%). Do not use as basis for binding commitments, loan underwriting, or investor representations without independent validation by a qualified cost estimator.</li>
      </ol>
    </div>
    `;
    })();

    // ── Earthwork sub-exhibit ────────────────────────────────────────────────
    if (placed.length > 0) {
      const _ewPondDepth = parseFloat(document.getElementById('pond-depth')?.value) || 6;
      const { fill: _sFill, pond: _sPond } = _getSlopeRatios();
      const _shrink = 1.15; // bank CY → borrow CY conversion (1 bank CY fills 1/shrink compact CY)

      // ── Source of fill/cut numbers ──────────────────────────────────────
      // All quantities expressed in BANK CY throughout for apples-to-apples balance.
      // Bank CY = in-ground volume before excavation.
      // To place 1 compact CY of fill you need 1.15 bank CY from borrow.

      const _hasTopo = totCut > 0 || totFill > 0;
      let _fillBankCY = 0;
      let _onsiteCutCY = 0;
      let _ewNote = '';
      let _fillNote = '';

      const _existElev = S.siteElevFt || null;
      const _proposedFFE =
        S.floodBFE && S.activeFloodScenario ? S.floodBFE + (S.floodFreeboard || 2) : null;
      const _computedFillDepth =
        _existElev && _proposedFFE ? Math.max(0, _proposedFFE - _existElev) : null;
      const _uiFillDepth = parseFloat(document.getElementById('ew-fill-depth')?.value) || 3;
      const _fillDepth = _computedFillDepth ?? _uiFillDepth;

      if (_hasTopo) {
        _onsiteCutCY = Math.round(totCut);
        _fillBankCY = Math.round(totFill * _shrink);
        _ewNote = 'Cut and fill from topo grid. Onsite cut reused as fill before importing.';
        _fillNote = `Topo grid · ${_sFill}:1 fill slope · ×${_shrink} shrinkage to bank CY`;
      } else {
        // Area = property line minus constraints; fall back to building footprints if no boundary drawn
        const _cfAcR = cachedCutFillAc();
        let _baseAc, _areaSource;
        if (_cfAcR && _cfAcR > 0) {
          _baseAc = _cfAcR;
          _areaSource = 'Property line minus constraints';
        } else {
          // Fallback: placed building site footprints × 1.25 infrastructure grossup
          const _totalAc = placed.reduce((s, pl) => s + (pl.siteWFt * pl.siteLFt) / 43560, 0);
          _baseAc = _totalAc * 1.25;
          _areaSource = `${_baseAc.toFixed(1)} gross ac (building footprints × 1.25 — no property line drawn)`;
        }
        const _compactCY = (_baseAc * 43560 * _fillDepth) / 27;
        _fillBankCY = Math.round(_compactCY * _shrink);
        _onsiteCutCY = 0;
        _ewNote =
          _computedFillDepth != null
            ? `Fill depth ${_fillDepth.toFixed(1)} ft from existing grade ${_existElev.toFixed(1)} ft ASL (USGS 3DEP) to proposed FFE ${_proposedFFE.toFixed(1)} ft ASL.`
            : `Fill depth ${_fillDepth.toFixed(1)} ft is a placeholder — replace with surveyed grade vs. proposed FFE.`;
        _fillNote = `${_baseAc.toFixed(1)} ac (${_areaSource}) × ${_fillDepth.toFixed(1)} ft × ×${_shrink} shrinkage`;
      }

      // ── Pond excavation → reused as fill ───────────────────────────────
      const _pondBankCY = Math.round(S.ponds.reduce((s, p) => s + pondExcavCY(p, _ewPondDepth), 0));
      // Total onsite material available (grading cuts + pond excavation)
      const _totalOnsiteCY = _onsiteCutCY + _pondBankCY;
      // Offsite import needed (bank CY)
      const _importBankCY = Math.max(0, _fillBankCY - _totalOnsiteCY);
      // Surplus cut to export
      const _exportCY = Math.max(0, _totalOnsiteCY - _fillBankCY);
      const _netLabel =
        _importBankCY > 0 ? 'Net offsite import required' : 'Net onsite surplus (export)';
      const _netQty = _importBankCY > 0 ? _importBankCY : _exportCY;
      const _netColor = _importBankCY > 0 ? '#DC2626' : '#059669';

      // Haul schedule (import only, 25-truck fleet)
      const TRUCK_CAP = 15,
        LOADS_PER_DAY = 10,
        FLEET = 25;
      const _fleetCY = TRUCK_CAP * LOADS_PER_DAY * FLEET; // 3,750 CY/day
      const _haulDays = _importBankCY > 0 ? Math.ceil(_importBankCY / _fleetCY) : 0;
      const _haulWks = (_haulDays / 5).toFixed(1);

      html += `<div style="margin-top:20px;border:1px solid #E2E8F0;border-left:3px solid #64748B;border-radius:0 4px 4px 0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px;background:#F8FAFC;border-bottom:1.5px solid #E2E8F0">
        <span style="font-size:10px;font-weight:700;color:#111827">Earthwork — Cut/Fill Balance</span>
        <span style="font-size:8px;font-weight:700;padding:2px 8px;border-radius:3px;background:${_importBankCY > 0 ? '#FEF2F2' : '#DCFCE7'};color:${_netColor}">${_importBankCY > 0 ? 'Import' : 'Export'}: ${_netQty.toLocaleString()} bank CY</span>
      </div>
      <div style="padding:10px 12px">
        ${
          _computedFillDepth != null
            ? `<p class="t-caption" style="margin-bottom:8px;color:#059669">
            Existing grade: <strong>${_existElev.toFixed(1)} ft ASL</strong> (USGS 3DEP) &nbsp;&middot;&nbsp;
            Proposed FFE: <strong>${_proposedFFE.toFixed(1)} ft ASL</strong> &nbsp;&middot;&nbsp;
            Required fill depth: <strong>${_fillDepth.toFixed(1)} ft</strong>
          </p>`
            : `<p class="t-caption" style="margin-bottom:8px;color:#D97706"><b>DRAFT —</b> ${_ewNote}</p>`
        }
        <table style="width:100%;border-collapse:collapse;font-family:inherit">
          <colgroup><col style="width:44%"><col style="width:20%"><col style="width:36%"></colgroup>
          <tr style="background:#F9FAFB;border-bottom:1px solid #E2E8F0">
            <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left">ITEM</th>
            <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:right">BANK CY</th>
            <th style="padding:4px 10px;font-size:7.5px;color:#9CA3AF;font-weight:700;text-align:left">BASIS</th>
          </tr>
          <tr style="border-bottom:1px solid #F1F5F9">
            <td style="padding:5px 10px;font-size:9px;font-weight:600">Gross fill required</td>
            <td style="padding:5px 10px;font-size:9px;text-align:right;font-variant-numeric:tabular-nums">${_fillBankCY.toLocaleString()}</td>
            <td style="padding:5px 10px;font-size:8px;color:#6B7280">${_fillNote}</td>
          </tr>
          ${
            _onsiteCutCY > 0
              ? `
          <tr style="border-bottom:1px solid #F1F5F9;background:#F0FDF4">
            <td style="padding:5px 10px;font-size:9px;color:#059669">&nbsp;&nbsp;Less: onsite grading cut (used for fill)</td>
            <td style="padding:5px 10px;font-size:9px;text-align:right;color:#059669;font-variant-numeric:tabular-nums">−${_onsiteCutCY.toLocaleString()}</td>
            <td style="padding:5px 10px;font-size:8px;color:#6B7280">Topo grid cut reused onsite</td>
          </tr>`
              : ''
          }
          ${
            _pondBankCY > 0
              ? `
          <tr style="border-bottom:1px solid #F1F5F9;background:#F0FDF4">
            <td style="padding:5px 10px;font-size:9px;color:#059669">&nbsp;&nbsp;Less: pond excavation used for fill</td>
            <td style="padding:5px 10px;font-size:9px;text-align:right;color:#059669;font-variant-numeric:tabular-nums">−${_pondBankCY.toLocaleString()}</td>
            <td style="padding:5px 10px;font-size:8px;color:#6B7280">${_ewPondDepth} ft depth · ${_sPond}:1 inner slope · prismatoid</td>
          </tr>`
              : ''
          }
          <tr style="background:#F8FAFC;border-top:1.5px solid #E2E8F0;border-bottom:1.5px solid #E2E8F0">
            <td style="padding:6px 10px;font-size:10px;font-weight:700;color:${_netColor}">${_netLabel}</td>
            <td style="padding:6px 10px;font-size:10px;font-weight:700;text-align:right;color:${_netColor};font-variant-numeric:tabular-nums">${_netQty.toLocaleString()}</td>
            <td style="padding:6px 10px;font-size:8px;color:#6B7280">${_importBankCY > 0 ? 'Verify borrow pit within 10 mi of site' : 'Available for beneficial reuse or offsite export'}</td>
          </tr>
          ${
            _importBankCY > 0 && _haulDays > 0
              ? `
          <tr>
            <td style="padding:5px 10px;font-size:9px;color:#6B7280">Est. haul duration (${FLEET}-truck fleet)</td>
            <td style="padding:5px 10px;font-size:9px;text-align:right;color:#6B7280;font-variant-numeric:tabular-nums">${_haulDays} days (~${_haulWks} wks)</td>
            <td style="padding:5px 10px;font-size:8px;color:#6B7280">${TRUCK_CAP} CY/truck · ${LOADS_PER_DAY} loads/day · 7AM–6PM M–F · 7AM–2PM Sat</td>
          </tr>`
              : ''
          }
        </table>
        ${_computedFillDepth == null && _hasTopo ? `<p class="t-caption" style="margin-top:6px;color:#6B7280">${_ewNote}</p>` : ''}
      </div>
    </div>`;
    }

    html += '<!-- /rpt:financial -->';
  }

  // ── Section 06 — Schedule (TBD placeholder) ──────────────────────────────────
  await new Promise((r) => setTimeout(r, 0)); // yield before schedule
  if (sel.has('schedule')) {
    html += '<!-- rpt:schedule -->';
    (() => {
      const _ntp = S.ntpDate || new Date().toISOString().split('T')[0];
      const _rfs = S.rfsDate || null;
      const _tmplMap = {};
      S.placements.forEach((p) => {
        const t = p.template || 'Model T';
        _tmplMap[t] = (_tmplMap[t] || 0) + 1;
      });
      const _tmpl =
        Object.entries(_tmplMap).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        S.phases[0]?.template ||
        'Model T';
      const _ntpD = new Date(_ntp);
      html += `<div class="sec"><div class="sec-head"><div class="sec-n">06</div><div class="sec-t">Project Schedule — ${esc(_tmpl)}</div></div>`;
      html += `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px;font-size:9px;color:#6B7280">`;
      html += `<span>NTP: <strong style="color:#111">${_fmtDate(_ntpD)}</strong>${S.ntpDate ? '' : ' <em>(today — override in Site panel)</em>'}</span>`;
      if (_rfs)
        html += `<span>RFS target: <strong style="color:#111">${_fmtDate(new Date(_rfs))}</strong></span>`;
      else
        html += `<span style="color:#B45309"><em>Set RFS target in Site panel to see schedule vs target</em></span>`;
      html += '</div>';
      const _withTarget = S.phases.filter((p) => p.targetDate);
      if (_withTarget.length) {
        _withTarget.forEach((ph) => {
          const phT = ph.template || _tmpl;
          html += `<div style="font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#6B7280;margin:12px 0 4px;border-bottom:1px solid #F3F4F6;padding-bottom:3px">${esc(ph.label)} — ${esc(phT)}</div>`;
          html += _buildScheduleSection(_ntp, ph.targetDate, phT);
        });
      } else {
        html += _buildScheduleSection(_ntp, _rfs, _tmpl);
      }
      html += '</div>';
    })();
  }

  // ── Section 07 — Risk Register (last, so ordering is correct) ───────────────
  await new Promise((r) => setTimeout(r, 0)); // yield before risk register
  if (sel.has('risk_register') && riskItems.length) {
    html += '<!-- rpt:risk_register -->';
    html += `<div class="sec">
    <div class="sec-head"><div class="sec-n">07</div><div class="sec-t">Risk Register</div></div>
    <p class="t-body" style="margin-bottom:10px">Phase-level risks requiring active tracking or early action. Phase 1 items are on the groundbreaking critical path and cannot be deferred. Risk items are derived from mapped constraints, setback violations, generator fleet analysis (RICE NESHAP / NSR thresholds), and fuel storage calculations (SPCC).</p>
    <div class="tbl"><table>
      <thead><tr>
        <th style="width:8%">Sev.</th><th style="width:25%">Risk Item</th>
        <th style="width:32%">Detail</th><th>Mitigation / Action</th>
      </tr></thead>
      <tbody>${riskItems
        .map(
          (r) =>
            '<tr>' +
            '<td><span class="bd" style="background:' +
            r.color +
            '22;color:' +
            r.color +
            '">' +
            esc(r.sev.replace(/^P(\d+)$/, 'Phase $1')) +
            '</span></td>' +
            '<td class="b">' +
            esc(r.title) +
            '</td>' +
            '<td style="font-size:8.5px">' +
            esc(r.detail) +
            '</td>' +
            '<td class="xs">' +
            esc(r.path || 'Coordinate with Civil EOR and AHJ before finalizing layout.') +
            '</td>' +
            '</tr>',
        )
        .join('')}</tbody>
    </table></div>
  </div>`;
    html += '<!-- /rpt:risk_register -->';
  } else if (sel.has('risk_register')) {
    html +=
      '<!-- rpt:risk_register --><div class="sec"><div class="sec-head"><div class="sec-n">07</div><div class="sec-t">Risk Register</div></div><p class="t-body" style="color:#16A34A">No risk items identified in the current layout — low constraint exposure. Continue field verification.</p></div><!-- /rpt:risk_register -->';
  }

  html += '\n</div><!-- /page --></body></html>';
  await new Promise((r) => setTimeout(r, 0)); // yield before filter + open
  const _rH = _filterReportHTML(html, sel);
  // Blob URL fallback: works with popup blockers and file:// protocol
  let _w = null;
  try {
    _w = window.open('', '_blank');
  } catch (e) {}
  if (_w && _w.document && _w.document.write) {
    _w.document.write(_rH);
    _w.document.close();
  } else {
    const _b = new Blob([_rH], { type: 'text/html' });
    const _u = URL.createObjectURL(_b);
    const _a = document.createElement('a');
    _a.href = _u;
    _a.target = '_blank';
    _a.rel = 'noopener';
    document.body.appendChild(_a);
    _a.click();
    setTimeout(() => {
      document.body.removeChild(_a);
      URL.revokeObjectURL(_u);
    }, 2000);
  }
}

// ═══ PROJECT DASHBOARD ═══════════════════════════════════════════

// Permit timeline data keyed to constraint types
// min/max months to building permit if this constraint requires permitting
const PERMIT_TIMES = {
  wetland: {
    name: 'Wetland (Generic) / Section 404',
    min: 6,
    max: 18,
    phase1: true,
    agency: 'USACE',
    note: 'Generic wetland flag. Confirm JD type before 404 application. Full IP: 6-18 mo; NWP 3-6 mo.',
  },
  flood_floodway: {
    name: 'CLOMR + Floodway Permit',
    min: 9,
    max: 18,
    phase1: true,
    note: 'Floodway fill prohibited — likely fatal to layout',
  },
  flood_ae: {
    name: 'CLOMR',
    min: 6,
    max: 12,
    phase1: true,
    note: 'FFE = BFE + freeboard. Start CLOMR immediately.',
  },
  flood_a: {
    name: 'CLOMR + Hydro Study',
    min: 9,
    max: 18,
    phase1: true,
    note: 'BFE must be determined by EOR before FFE can be set.',
  },
  flood_x500: {
    name: '500-yr BFE Study',
    min: 1,
    max: 3,
    phase1: false,
    note: 'FM Global DS 1-40 — obtain 500-yr BFE, not a blocker if Phase 1 is on upland.',
  },
  flood_ve: {
    name: 'Coastal Construction',
    min: 12,
    max: 24,
    phase1: true,
    note: 'V-zone almost never viable for DC use.',
  },
  wetland_jd: {
    name: 'Section 404/401',
    min: 2,
    max: 18,
    phase1: true,
    note: 'NWP 39/57 if <0.5 ac (60–90 days); IP if larger (12–18 mo).',
  },
  wetland_pjd: {
    name: '404/401 (Prelim JD)',
    min: 3,
    max: 18,
    phase1: true,
    note: 'Upgrade to Approved JD before permit application.',
  },
  wetland_nwi: {
    name: 'JD + Section 404/401',
    min: 4,
    max: 21,
    phase1: true,
    note: 'JD first (60–120 days), then 404 permit path.',
  },
  wetland_stream: {
    name: 'Section 404 + Buffer',
    min: 2,
    max: 12,
    phase1: true,
    note: 'State buffer may be more restrictive than federal.',
  },
  gas_hp: {
    name: 'ASME Blast Radius Study',
    min: 3,
    max: 9,
    phase1: true,
    note: 'Site-specific study required before any design. Hard block.',
  },
  gas_ip: {
    name: 'Gas Pipeline Clearance',
    min: 1,
    max: 3,
    phase1: true,
    note: '100 ft setback hard block, operator coordination required.',
  },
  gas_lp: {
    name: 'Gas Pipeline Clearance',
    min: 1,
    max: 2,
    phase1: true,
    note: '50 ft setback hard block.',
  },
  archaeological: {
    name: 'Section 106 / SHPO',
    min: 3,
    max: 24,
    phase1: true,
    note: 'Phase I survey before any ground disturbance.',
  },
  line_345kv: {
    name: 'Transmission Relocation',
    min: 12,
    max: 24,
    phase1: false,
    note: 'Layout must clear 200 ft EMF setback. Relocation: 12–24 mo.',
  },
  line_230kv: {
    name: 'Transmission Relocation',
    min: 6,
    max: 18,
    phase1: false,
    note: '150 ft EMF setback. Undergrounding feasible.',
  },
  railroad: {
    name: 'Railroad Agreement',
    min: 3,
    max: 9,
    phase1: false,
    note: 'Active railroad: operator agreement 90–180 days.',
  },
  // State-specific add-ons (applied when state known)
  _IN_wetland: {
    name: 'IDEM Pre-Filing (30d) + 401 WQC',
    min: 4,
    max: 9,
    phase1: true,
    note: 'Indiana: 30-day pre-filing meeting required BEFORE 401 application.',
  },
  _IN_flood: {
    name: 'IDNR Flood Control Act',
    min: 3,
    max: 6,
    phase1: true,
    note: 'Separate from FEMA — three independent permit tracks for floodway.',
  },
  _MS_stormwater: {
    name: 'MDEQ Stormwater GP (90d)',
    min: 3,
    max: 4,
    phase1: false,
    note: 'Mississippi slowest stormwater NOI in portfolio — submit 90+ days early.',
  },
  _NY_seqr: {
    name: 'SEQR + OPRHP Review',
    min: 3,
    max: 12,
    phase1: false,
    note: 'OPRHP triggered by NYSDEC permits even without federal nexus.',
  },
  _NY_bcp: {
    name: 'NY BCP (if brownfield)',
    min: 18,
    max: 60,
    phase1: true,
    note: 'Tonawanda: BCP COC gates Certificate of Occupancy.',
  },
  _NY_nyiso: {
    name: 'NYISO Interconnection',
    min: 12,
    max: 36,
    phase1: true,
    note: 'Longest-lead in NY portfolio — file before site plan.',
  },
  _NV_water: {
    name: 'NDWR Water Rights',
    min: 6,
    max: 24,
    phase1: true,
    note: 'Prior appropriation — first action before design in Nevada.',
  },
  // Oklahoma
  _OK_stormwater: {
    name: 'ODEQ OKR10 Construction Stormwater',
    min: 0,
    max: 1,
    phase1: false,
    note: 'NOI ≥14 days before construction. If Tulsa/OKC: additional city MS4 plan required alongside state NOI.',
  },
  _OK_wetland: {
    name: 'ODEQ 401 WQC + USACE Tulsa District 404',
    min: 2,
    max: 12,
    phase1: true,
    note: 'Oklahoma has no pre-filing requirement (unlike Indiana). USACE Tulsa District for 404. ODEQ 401 runs concurrent. <3 ac: BMP checklist may satisfy. >3 ac: full 401 review.',
  },
  // Texas
  _TX_stormwater: {
    name: 'TCEQ CGP Stormwater (TPDES)',
    min: 0,
    max: 1,
    phase1: false,
    note: 'TPDES Construction General Permit — NOI 7 days before. If near CAFO/impaired water: additional conditions may apply.',
  },
  _TX_wetland: {
    name: 'TCEQ 401 WQC (tiered) + USACE Fort Worth/Galveston District',
    min: 1,
    max: 9,
    phase1: true,
    note: 'TX tiered 401: <3 ac → BMP checklist only (30-45 days). 3-10 ac → Tier 2 individual review (3-6 mo). >10 ac → Tier 3 full review (6-9 mo). GLO coastal zone consistency required if within coastal boundary (South TX).',
  },
  _TX_flood: {
    name: 'TCEQ + TWDB Floodplain Coordination',
    min: 3,
    max: 9,
    phase1: true,
    note: 'CLOMR coordinated through TWDB and local FPA. Some South Texas flood zones require independent LOMR study. Harlingen: Cameron County FPA coordination required before any grading.',
  },
  // Alabama
  _AL_stormwater: {
    name: 'ADEM NPDES CGP (ALG870000)',
    min: 0,
    max: 1,
    phase1: false,
    note: 'ADEM Construction General Permit — NOI ≥14 days before land disturbance. Alabama requires a Rain Event Action Plan (REAP) for sites >10 acres.',
  },
  _AL_wetland: {
    name: 'ADEM 401 WQC + USACE Mobile District 404',
    min: 2,
    max: 12,
    phase1: true,
    note: 'ADEM is the 401 authority in Alabama. USACE Mobile District handles 404. Warrior-Tombigbee waterway sites: additional coordination with Mobile District Navigation Branch. Alabama Scenic Rivers Act may add buffer restrictions near designated rivers.',
  },
  // Virginia
  _VA_vwp: {
    name: 'Virginia Water Protection Permit (VWP)',
    min: 3,
    max: 18,
    phase1: true,
    note: 'VWP is a STATE permit SEPARATE from federal Section 404 — required for ANY impact to state waters or wetlands, even if USACE issues a NWP. VDEQ administers. Typically 3-6 months for NWP-equivalent impacts, up to 18 months for individual review. This is a hard additional layer beyond federal.',
  },
  _VA_esc: {
    name: 'Virginia E&S Control Plan (VESCP) + Stormwater (VSMA)',
    min: 1,
    max: 2,
    phase1: false,
    note: 'Any land disturbance >10,000 sq ft requires E&S plan approval from local program authority BEFORE grading permit. VSMA permit required if ≥1 acre. Both are required in addition to federal NPDES. Plan ahead — local VSMP authority review adds 4-8 weeks.',
  },
};

// ── Generator air quality permit thresholds (EPA RICE NESHAP + NSR) ──────────
// Sources: EPA 40 CFR Part 63 Subpart ZZZZ (RICE NESHAP), 40 CFR Part 60 Subpart IIII (NSPS),
//          NSR regulations 40 CFR 51.165/52.21, Title V 40 CFR Part 70
// Emission factors (Tier 4 Final CI, >560 kW, g/kW-hr): NOx=0.14, PM=0.04, CO=3.5
// Tier 2 (older generators, g/kW-hr): NOx=5.0, PM=0.2, CO=3.5
// Emergency engines: 100 hrs/year max testing (federal). Virginia: 500 hrs total cap.
// Major source NSR threshold (attainment/PSD area): 250 TPY any single pollutant
// Major source NSR threshold (serious ozone nonattainment): 50 TPY NOx
// Minor source: below major threshold but requires state construction/operating permit
// Title V operating permit: same thresholds as major NSR
// RICE NESHAP applies to all stationary RICE at major and area sources of HAP
// Emergency engines >500 HP at major HAP sources: subject to ZZZZ management practices
const GEN_AIR = {
  // NOx Tier 4 Final (g/kW-hr) for CI engines >560 kW (most campus generators)
  noxTier4: 0.14,
  pmTier4: 0.04,
  coTier4: 3.5,
  // Tier 2 (pre-2011 engines, still common on older campuses)
  noxTier2: 5.0,
  pmTier2: 0.2,
  coTier2: 3.5,
  // Federal emergency operation limits (hours/year)
  testHrsFederal: 100, // 100 hrs/year maintenance+testing (emergency generators)
  testHrsVA: 500, // Virginia DEQ total cap (incl. emergencies) per Clarification 2025-01
  // Major source thresholds (tons/year)
  majorSourcePSD: 250, // attainment/PSD area
  majorSourceNNSR: 100, // nonattainment area
  majorSourceSeriousOzone: 50, // serious ozone NAA
  titleVThreshold: 100, // Title V operating permit trigger
  // Minor source construction permit typically required by states for any diesel engine
  minorSourceHP: 25, // state air permit trigger (25+ HP diesel in most states)
  // AST (Above-Ground Storage Tank) typical permit threshold
  astTriggerGal: 660, // EPA SPCC: >= 1,320 gal aggregate AST triggers SPCC plan
  // RICE NESHAP (40 CFR 63 Subpart ZZZZ) — applies to ALL stationary RICE
  neshapHP: 500, // >500 HP at major HAP sources: specific management practices
};

// Calculate estimated generator air emissions for a set of phases
function calcGenEmissions(phases) {
  if (!phases || !phases.length) return null;
  let totalGen = 0,
    totalKW = 0;
  for (const ph of phases) {
    const placed = S.placements.filter((p) => p.phaseId === ph.id);
    for (const pl of placed) {
      const tmpl = pl.template || 'Model T';
      const halls = pl.halls || ph.halls || 4;
      const genPerHall = eqGet(tmpl, 'genCount') || 2;
      const genKWEach = eqGet(tmpl, 'genKW') || 1000;
      totalGen += halls * genPerHall;
      totalKW += halls * genPerHall * genKWEach;
    }
  }
  if (!totalGen) return null;
  const totalHP = Math.round(totalKW * 1.341);
  // Estimate annual NOx at Tier 4 and 100 hrs/year testing
  const noxTPY_t4 = (totalKW * GEN_AIR.testHrsFederal * GEN_AIR.noxTier4) / 1e9;
  const noxTPY_t2 = (totalKW * GEN_AIR.testHrsFederal * GEN_AIR.noxTier2) / 1e9;
  // At 500 hrs (e.g. Virginia max)
  const noxTPY_t4_500 = (totalKW * 500 * GEN_AIR.noxTier4) / 1e9;
  return {
    totalGen,
    totalKW,
    totalHP,
    noxTPY_t4,
    noxTPY_t2,
    noxTPY_t4_500,
    isMajorT2: noxTPY_t2 > GEN_AIR.majorSourceNNSR,
    approachesMajor: noxTPY_t4_500 > 50,
    needsNESHAP: totalHP > GEN_AIR.neshapHP,
  };
}
// ══════════════════════════════════════════════════════════════════════
// ── Generator Noise Buffer Calculator ────────────────────────────────
// Formula: free-field inverse-square law (point source approximation)
//   L(d) = L_ref - 20·log10(d / d_ref)
//   Fleet: L_fleet = L_single + 10·log10(N)  [incoherent sum]
//   Required buffer: d_req = d_ref × 10^((L_fleet - L_limit) / 20)
//
// Source levels at d_ref = 7 m (23 ft) — standard measurement distance:
//   Open / steel weatherproof enclosure (typical DC): ~85 dB(A)  [GEN_NOISE_OPEN]
//   Acoustically attenuated enclosure:               ~75 dB(A)  [GEN_NOISE_ATTD]
//   Super-silent enclosure:                          ~65 dB(A)  [GEN_NOISE_SSLT]
// ══════════════════════════════════════════════════════════════════════
const GEN_NOISE_REF_M = 7; // measurement reference distance (meters)
const GEN_NOISE_REF_FT = 22.97; // 7 m in feet
const GEN_NOISE_OPEN = 85; // dB(A) @ 7 m — open / standard steel enclosure
const GEN_NOISE_ATTD = 75; // dB(A) @ 7 m — acoustically attenuated
const GEN_NOISE_SSLT = 65; // dB(A) @ 7 m — super-silent

/**
 * Calculate required noise buffer distance from nearest generator to property line.
 * @param {number} nGens  — total number of generators in the mechanical yard
 * @param {number} genKW  — capacity per generator (kW); affects source level linearly (log)
 * @param {number} limitDBA — zoning noise limit at property line (dBA)
 * @param {string} enclosure — 'open' | 'attenuated' | 'super_silent'
 * @returns {{ bufFt, bufM, singleDBA, fleetDBA, nGens, limitDBA, enclosure, note }}
 */
function calcGenNoiseBuf(nGens, genKW, limitDBA, enclosure) {
  enclosure = enclosure || 'open';
  const src =
    enclosure === 'attenuated'
      ? GEN_NOISE_ATTD
      : enclosure === 'super_silent'
        ? GEN_NOISE_SSLT
        : GEN_NOISE_OPEN;
  // Scale source level for generator size: 85 dB(A) base = 1,000 kW (1 MW)
  // Every doubling of power ~ +3 dB (energy scales with power, roughly)
  const sizeAdj = genKW > 0 ? (10 * Math.log10(genKW / 1000)) / 2 : 0; // half-dB per doubling, conservative
  const singleDBA = src + sizeAdj;
  const fleetDBA = nGens > 1 ? singleDBA + 10 * Math.log10(nGens) : singleDBA;
  const excessDB = fleetDBA - limitDBA;
  const bufM = GEN_NOISE_REF_M * Math.pow(10, excessDB / 20);
  const bufFt = bufM * 3.2808;
  const note =
    excessDB <= 0
      ? 'Fleet at 7 m already meets limit — no setback required by noise alone.'
      : `${nGens} gen${nGens !== 1 ? 's' : ''} @ ${Math.round(singleDBA)} dB(A) each → fleet ${Math.round(fleetDBA)} dB(A) combined @ 7 m`;
  return {
    bufFt: Math.max(0, Math.round(bufFt)),
    bufM: Math.max(0, Math.round(bufM * 10) / 10),
    singleDBA: Math.round(singleDBA),
    fleetDBA: Math.round(fleetDBA),
    nGens,
    limitDBA,
    enclosure,
    note,
  };
}

// Always-required base permits (added to timeline regardless of constraints)
const BASE_PERMITS = {
  stormwater: {
    name: 'Construction Stormwater (CSGP/NPDES)',
    min: 0,
    max: 1,
    note: '48 hr (IN) to 90 days (MS) depending on state.',
  },
  air: {
    name: 'State Construction Air Permit (generators)',
    min: 2,
    max: 9,
    note: 'Required in virtually all states for diesel engines >25 HP. Trigger = any on-site combustion source. Timeline: 60-90 days (minor source) to 6-9 months (major source NSR/PSD). Title V operating permit triggered if PTE >100 TPY any criteria pollutant.',
  },
  air_rice: {
    name: 'EPA RICE NESHAP (40 CFR 63 Subpart ZZZZ)',
    min: 0,
    max: 1,
    note: 'Required for ALL stationary reciprocating engines. Emergency CI engines >500 HP at major HAP sources: management practices apply. File initial notification with EPA. No separate permit process — compliance built into construction permit.',
  },
  air_nsps: {
    name: 'EPA NSPS Subpart IIII (CI engines)',
    min: 0,
    max: 1,
    note: 'Applies to all new CI stationary engines manufactured after 2006. Tier 4 Final certification required for >560 kW engines after 2015. Confirm Tier 4 certification on engine data plate at delivery.',
  },
  ast: {
    name: 'Above-Ground Storage Tank (AST) / SPCC',
    min: 1,
    max: 3,
    note: 'Diesel fuel storage: SPCC plan required if total onsite AST capacity ≥1,320 gal. State AST registration required in most states (trigger: ≥110 gal). Secondary containment (110% of largest tank) required per 40 CFR Part 112.',
  },
  building: {
    name: 'Building Permit',
    min: 1,
    max: 3,
    note: 'After all site permits complete. Runs concurrent where possible.',
  },
};

function updateDashboard() {
  const phases = S.phases || [];
  const placed = S.placements || [];
  const subs = S.substations || [];
  const hz = S.siteHazards || {};

  // ── MW accounting ────────────────────────────────────────
  const grossMW = phases.reduce((s, p) => s + p.grossMW, 0);
  let itMW = 0,
    deliveredMW = 0,
    strandedMW = 0;
  phases.forEach((ph) => {
    try {
      const r = phaseCalc(ph);
      itMW += r.deliveredIT || 0;
      deliveredMW += r.deliveredMW || 0;
      strandedMW += r.strandedMW || 0;
    } catch (e) {}
  });

  // ── Placement progress ──────────────────────────────────
  let plannedDCs = 0;
  phases.forEach((ph) => {
    try {
      plannedDCs += phaseCalc(ph).nDCs || 0;
    } catch (e) {}
  });
  const placedDCs = placed.length;

  // ── Templates in use ────────────────────────────────────
  const tmpls = [...new Set(phases.map((p) => p.template).filter(Boolean))];

  // ── Conflicts ───────────────────────────────────────────
  const allConflicts = [];
  placed.forEach((pl) =>
    (pl.cDetails || []).forEach((d) => {
      if (!d.overridden) allConflicts.push(d);
    }),
  );
  const p1Blocks = allConflicts.filter((d) => d.phase1).length;
  const nonP1 = allConflicts.filter((d) => !d.phase1).length;

  // ── Completeness tracking ────────────────────────────────
  // Site completeness
  const hasScale = !!S.scale;
  const hasEnvelope = !!(S.envelope && S.envelope.length >= 3);
  const hasPropLine = S.layers.some(
    (l) => l.type === 'project_boundary' && l.visible && l.polys.length > 0,
  );
  const siteScore = [hasScale, hasEnvelope, hasPropLine].filter(Boolean).length;

  // DC completeness (placed vs needed)
  const dcScore = plannedDCs > 0 ? placedDCs : null;

  // Hazard completeness
  const hazFields = [
    hz.wind,
    hz.snow,
    hz.seismic,
    hz.hail,
    hz.freeze,
    activeBFE() != null ? 'flood' : null,
  ];
  const hazSet = hazFields.filter(Boolean).length;
  const hazTotal = 6;

  // Substation completeness
  const hasSubs = subs.length > 0;
  const hasMV = (S.mvRoutes || []).length > 0;

  // ── Build KPI lines ──────────────────────────────────────
  const set = (id, html, isHtml = false) => {
    const el = document.getElementById(id);
    if (el) {
      if (isHtml) el.innerHTML = html;
      else el.textContent = html;
      el.style.display = html ? '' : 'none';
    }
  };

  // Site name
  set('kpi-name', S.siteName || '');

  // MW line: Gross · IT · Stranded
  const mwParts = [];
  if (grossMW) mwParts.push(`${grossMW} MW gross`);
  if (itMW > 0) mwParts.push(`${Math.round(itMW)} MW IT`);
  if (strandedMW > 0) mwParts.push(`⚡${Math.round(strandedMW)} MW stranded`);
  if (mwParts.length) {
    const mwHtml =
      `<span style="font-size:11px;font-weight:700;color:#1D4ED8">${grossMW}</span><span style="font-size:8.5px;color:#6B7280"> MW gross</span>` +
      (itMW > 0
        ? `<span style="color:#9CA3AF">  ·  </span><span style="color:#374151">${Math.round(itMW)} MW IT</span>`
        : '') +
      (strandedMW > 0
        ? `<span style="color:#9CA3AF">  ·  </span><span style="color:#DC2626;font-size:8px">&#9889; ${Math.round(strandedMW)} stranded</span>`
        : '');
    set('kpi-mw', mwHtml, true);
  } else {
    set('kpi-mw', '');
  }
  // Generator summary KPI
  const _genSumCalc = typeof calcGenEmissions === 'function' ? calcGenEmissions(phases) : null;
  if (_genSumCalc && _genSumCalc.totalGen > 0) {
    set(
      'kpi-generators',
      _genSumCalc.totalGen +
        ' generators | ' +
        (_genSumCalc.totalHP / 1000).toFixed(1) +
        'k HP | Air permit required',
    );
    var _gspan = document.getElementById('kpi-generators');
    if (_gspan) {
      _gspan.style.display = 'inline';
    }
  } else {
    set('kpi-generators', '');
    el = document.getElementById('kpi-generators');
    if (el) el.style.display = 'none';
  }

  // Program line: DCs · Phases · Templates
  const progParts = [];
  if (plannedDCs > 0) progParts.push(`${placedDCs}/${plannedDCs} DC${plannedDCs !== 1 ? 's' : ''}`);
  if (phases.length) progParts.push(`${phases.length} Phase${phases.length !== 1 ? 's' : ''}`);
  if (tmpls.length) progParts.push(tmpls.join('+'));
  if (progParts.length) {
    const progHtml = progParts
      .map(
        (p, i) =>
          (i ? '<span style="color:#D1D5DB"> · </span>' : '') +
          `<span style="color:#374151">${p}</span>`,
      )
      .join('');
    set('kpi-prog', progHtml, true);
  } else {
    set('kpi-prog', '');
  }

  // Infrastructure line: subs · MV
  const infraParts = [];
  if (hasSubs) infraParts.push(`${subs.length} Sub${subs.length !== 1 ? 's' : ''}`);
  if (hasMV) {
    const mvFt =
      S.scale && S.mvRoutes?.length
        ? Math.round(S.mvRoutes.reduce((s, r) => s + pathLen(r.segs || []), 0) / S.scale)
        : 0;
    if (mvFt > 0) infraParts.push(`MV ${(mvFt / 1000).toFixed(1)} kft`);
  }
  if ((S.ponds || []).length)
    infraParts.push(`${S.ponds.length} Pond${S.ponds.length !== 1 ? 's' : ''}`);
  const devAc = cachedBuildableAc();
  const envAc = devAc; // use same cached value
  if (devAc != null) infraParts.push(`Buildable: ${devAc.toFixed(1)} ac (net)`);
  else if (envAc != null) infraParts.push(`Dev envelope: ${envAc.toFixed(1)} ac`);
  if (S.siteHazards?.state) infraParts.push(S.siteHazards.state);
  if (infraParts.length) {
    const infraHtml = infraParts
      .map(
        (p, i) =>
          (i ? '<span style="color:#D1D5DB"> · </span>' : '') +
          `<span style="color:#6B7280">${p}</span>`,
      )
      .join('');
    set('kpi-infra', infraHtml, true);
  } else {
    set('kpi-infra', '');
  }

  // Warnings
  const warns = [];
  if (p1Blocks) warns.push(`⚡ ${p1Blocks} P1 blocker${p1Blocks !== 1 ? 's' : ''}`);
  if (strandedMW > 10) warns.push(`${Math.round(strandedMW)} MW stranded`);
  if (nonP1 > 0 && !p1Blocks) warns.push(`${nonP1} constraint${nonP1 !== 1 ? 's' : ''} crossed`);
  set('kpi-warn', warns.join('  ·  '));

  // Completeness (missing data indicator)
  const cmplParts = [];
  cmplParts.push(`Site ${siteScore}/3`);
  if (dcScore !== null) cmplParts.push(`DC ${placedDCs}/${plannedDCs}`);
  cmplParts.push(`Hazards ${hazSet}/${hazTotal}`);
  if (!hasSubs && placedDCs > 0) cmplParts.push('No subs');
  if (!hasMV && hasSubs) cmplParts.push('MV not routed');
  if (cmplParts.length) {
    const cmplHtml = cmplParts
      .map(
        (p, i) =>
          (i ? '<span style="color:#D1D5DB"> · </span>' : '') +
          `<span style="color:#059669;font-size:8px">${p}</span>`,
      )
      .join('');
    set('kpi-cmpl', cmplHtml, true);
  } else {
    set('kpi-cmpl', '');
  }

  // Hazard snapshot
  const hazParts = [];
  if (hz.seismic?.sdc) hazParts.push(`SDC ${hz.seismic.sdc}`);
  if (hz.wind) hazParts.push(`${hz.wind} mph wind`);
  if (activeBFE() != null) hazParts.push(`BFE ${activeBFE()} ft`);
  if (hz.hail) hazParts.push(`${hz.hail} hail`);
  const ffeEl = placed.length ? placed.map((pl) => effectiveFFE(pl)).filter((v) => v != null) : [];
  if (ffeEl.length) hazParts.push(`FFE ${Math.max(...ffeEl).toFixed(0)} ft`);
  set('kpi-haz', hazParts.join('  ·  '));

  _updateStatePill(S.siteHazards?.state || '');
}

function exportPNG() {
  if (!cv.width || !cv.height) {
    alert('Nothing to export yet.');
    return;
  }
  const W = S.imgW || cv.width,
    H = S.imgH || cv.height;
  const ec = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ex = ec.getContext('2d');
  ex.fillStyle = '#06090F';
  ex.fillRect(0, 0, W, H);
  if (S.img) ex.drawImage(S.img, 0, 0);
  for (const pl of S.placements) {
    const [r, g, b] = hexRGB(pl.color);
    ex.fillStyle = `rgba(${r},${g},${b},0.2)`;
    ex.fillRect(pl.x, pl.y, pl.pw, pl.ph);
    ex.strokeStyle = pl.conflict ? '#F85149' : pl.color;
    ex.lineWidth = 2;
    ex.strokeRect(pl.x, pl.y, pl.pw, pl.ph);
    ex.strokeStyle = pl.color + '80';
    ex.lineWidth = 1.5;
    ex.strokeRect(pl.x + pl.lOff, pl.y + pl.sOff, pl.dcW, pl.dcL);
    ex.font = 'bold 14px system-ui,-apple-system,Helvetica,Arial,sans-serif';
    ex.fillStyle = pl.color;
    ex.textAlign = 'center';
    ex.textBaseline = 'middle';
    ex.fillText(pl.label, pl.x + pl.pw / 2, pl.y + pl.ph / 2);
  }
  for (const sub of S.substations) {
    const [r, g, b] = hexRGB(SUB_COLOR);
    ex.fillStyle = `rgba(${r},${g},${b},0.15)`;
    ex.fillRect(sub.x, sub.y, sub.pw, sub.ph);
    ex.strokeStyle = SUB_COLOR;
    ex.lineWidth = 2.5;
    ex.strokeRect(sub.x, sub.y, sub.pw, sub.ph);
    ex.font = 'bold 14px system-ui,-apple-system,Helvetica,Arial,sans-serif';
    ex.fillStyle = SUB_COLOR;
    ex.textAlign = 'center';
    ex.textBaseline = 'middle';
    ex.fillText(sub.label, sub.x + sub.pw / 2, sub.y + sub.ph / 2 - 10);
    ex.font = '11px system-ui,-apple-system,Helvetica,Arial,sans-serif';
    ex.fillText(
      `${sub.voltage}kV/${sub.buildingCount}-bldg`,
      sub.x + sub.pw / 2,
      sub.y + sub.ph / 2 + 8,
    );
  }
  for (const ly of S.layers) {
    if (!ly.visible) continue;
    const col = ly.color || TYPES[ly.type]?.color || '#888';
    const [r, g, b] = hexRGB(col);
    for (const poly of ly.polys) {
      if (poly.length < 3) continue;
      ex.beginPath;
      ex.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ex.lineTo(poly[i].x, poly[i].y);
      ex.closePath;
      ex.fillStyle = `rgba(${r},${g},${b},${FILL_ALPHA})`;
      ex.fill;
      ex.strokeStyle = col;
      ex.lineWidth = 1.5;
      ex.stroke;
    }
  }
  if (S.envelope && S.envelope.length >= 3) {
    const [r, g, b] = hexRGB(ENV_COLOR);
    ex.beginPath;
    ex.moveTo(S.envelope[0].x, S.envelope[0].y);
    for (let i = 1; i < S.envelope.length; i++) ex.lineTo(S.envelope[i].x, S.envelope[i].y);
    ex.closePath;
    ex.fillStyle = `rgba(${r},${g},${b},0.07)`;
    ex.fill;
    ex.strokeStyle = ENV_COLOR;
    ex.lineWidth = 2.5;
    ex.setLineDash([12, 7]);
    ex.stroke;
    ex.setLineDash([]);
  }
  const a = document.createElement('a');
  a.download = `site-plan-${new Date().toISOString().slice(0, 10)}.png`;
  a.href = ec.toDataURL('image/png');
  a.click();
}

// ═══ UTILS ═══════════════════════════════════════════════════

function showDlg(id) {
  document.getElementById(id).classList.add('vis');
}
function closeDlg(id) {
  document.getElementById(id).classList.remove('vis');
}

// Close dialogs when clicking the backdrop (not the inner .dlg box)
// Maps dlg-bg id → function to call on backdrop click (cancel, not save)
const _DLG_CANCEL = {
  'dlg-projects': () => closeDlg('dlg-projects'),
  'dlg-calib': () => cancelCalib,
  'dlg-phase': () => cancelPhaseEdit,
  'dlg-contour': () => cancelContourElev,
  'dlg-corr': () => cancelCorridor,
  'dlg-pt': () => {
    closeDlg('dlg-pt');
    S.curPt = null;
    draw();
  },
  'dlg-dc-detail': () => closeDlg('dlg-dc-detail'),
  'dlg-ai': () => closeDlg('dlg-ai'),
};
document.addEventListener('mousedown', (e) => {
  if (!e.target.classList.contains('dlg-bg')) return;
  const id = e.target.id;
  if (_DLG_CANCEL[id]) _DLG_CANCEL[id];
  else closeDlg(id);
  e.stopPropagation();
});

function toggleSec(hdr) {
  hdr.classList.toggle('closed');
  hdr.nextElementSibling.classList.toggle('hide');
}

// ═══ INIT ════════════════════════════════════════════════════

(function () {
  const sel = document.getElementById('typesel');
  const groups = {
    '── FEMA Flood Hazard ──': [
      'flood_floodway',
      'flood_ae',
      'flood_a',
      'flood_x500',
      'flood_ve',
      'floodplain',
    ],
    '── Transmission Lines ──': [
      'line_500kv',
      'line_345kv',
      'line_230kv',
      'line_138kv',
      'line_115kv',
      'line_69kv',
      'line_dist',
      'corridor',
    ],
    '── Gas Pipelines ──': ['gas_hp', 'gas_ip', 'gas_lp', 'pipeline_gas'],
    '── Water & Sewer ──': ['water_trans', 'water_dist', 'sewer_force', 'pipeline_water'],
    '── Wetlands & Waters ──': [
      'wetland_jd',
      'wetland_pjd',
      'wetland_nwi',
      'wetland_nonjd',
      'wetland_stream',
      'wetland',
    ],
    '── Roads & Rail ──': ['road_row', 'railroad', 'railroad_abandon'],
    '── Easements & Setbacks ──': ['easement', 'setback'],
    '── Point Buffers ──': ['well_buf', 'cemetery_buf', 'tower_buf'],
    '── Cultural / Environmental ──': ['archaeological'],
    '── Boundaries ──': ['project_boundary'],
    '── Other ──': ['other'],
  };
  for (const [g, keys] of Object.entries(groups)) {
    const og = document.createElement('optgroup');
    og.label = g;
    keys.forEach((k) => {
      if (!TYPES[k]) return;
      const o = document.createElement('option');
      o.value = k;
      o.textContent = TYPES[k].label;
      og.appendChild(o);
    });
    sel.appendChild(og);
  }
  ['ep-mw', 'ep-pue', 'ep-osub'].forEach((id) =>
    document.getElementById(id)?.addEventListener('input', updatePhasePreview),
  );
  document.getElementById('ep-tmpl')?.addEventListener('change', updatePhasePreview);
})();

setMode('select');
renderLayers();
renderPhaseList();
try {
  updateCalibUI();
  updateEnvUI();
  updateDevAreaPreview;
  updatePOIUI();
  initHazardUI();
  updateDashboard();
  renderPhaseList();
  renderDCList();
  renderEntranceList();
  updateSubPreview();
  updatePondPreview;
  updateLaydownPreview;
  updateMVThresholds;
  loadKey;
  resize();
  renderConstraintLibrary();
  initDocDrop();
  // Project manager keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      _proj_save();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
      e.preventDefault();
      openProjectManager;
    }
  });
  // Check for auto-saved session after a short delay
  setTimeout(() => {
    if (typeof _proj_checkAutoSave === 'function') _proj_checkAutoSave;
  }, 800);
  _syncProjectNameDisplay();
  initImgDropZone();
  renderElevList();
  updateTopoUI;
  updateFloodSummary();
  renderFFEInputs();
  initFMGlobalUI();
} catch (_e_boot) {
  if (typeof console !== 'undefined') console.warn('Bootstrap partial:', _e_boot.message);
}

function openDCParams() {
  if (!S._dcParamTmpl) S._dcParamTmpl = 'mt';
  renderDCParamsDlg();
  showDlg('dlg-dc-params');
}

function _mkBldgField(tv, key, baseline, label, disabled, hint) {
  const ovr = S.bldgOvr?.[tv] || {};
  const cur = disabled ? baseline : ovr[key] != null ? ovr[key] : baseline;
  const isO = !disabled && ovr[key] != null;
  const tc = tv === 'ks' ? '#7C3AED' : '#2563EB';
  const resetBtn = isO
    ? `<button onclick="_dcPrmReset('${tv}','${key}')" title="Reset to ${baseline}" style="font-size:9px;color:var(--txt2);background:none;border:none;cursor:pointer;padding:1px 4px;border-radius:2px;line-height:1">↺</button>`
    : '<span style="width:22px;display:inline-block"></span>';
  const row = disabled ? 'opacity:0.38;pointer-events:none' : '';
  const inputBg = isO ? (tv === 'ks' ? '#F5F3FF' : '#EFF6FF') : 'var(--bg)';
  return `<div style="display:grid;grid-template-columns:1fr 60px 88px;align-items:center;padding:7px 16px;border-bottom:1px solid var(--bdr);gap:10px;${row}">
    <div>
      <div style="font-size:11px;font-weight:500;color:var(--txt);line-height:1.3">${label}${disabled ? ' <span style="font-size:8px;color:var(--txt2);font-weight:400">N/A</span>' : ''}</div>
      ${hint ? `<div style="font-size:8.5px;color:var(--txt2);margin-top:1px;line-height:1.3">${hint}</div>` : ''}
    </div>
    <div style="text-align:right;font-family:var(--mono);font-size:10px;color:var(--txt2);padding-right:4px">${baseline}</div>
    <div style="display:flex;align-items:center;gap:3px;justify-content:flex-end">
      <input type="number" value="${cur}" ${disabled ? 'disabled' : ''} step="any"
        style="width:60px;text-align:right;font-size:11px;font-family:var(--mono);padding:3px 7px;border:1px solid ${isO ? tc : 'var(--bdr)'};border-radius:3px;color:${isO ? tc : 'var(--txt)'};background:${inputBg};outline:none"
        ${disabled ? '' : `onchange="_dcPrmChange('${tv}','${key}',this.value,${baseline})"`}>
      ${resetBtn}
    </div>
  </div>`;
}
function _mkEqField(tv, key) {
  const d = EQ_DEF[tv]?.[key];
  if (!d) return '';
  const eqOvr = S.eqOvr?.[tv] || {};
  const cur = eqOvr[key] != null ? eqOvr[key] : d.v;
  const isO = eqOvr[key] != null;
  const tc = tv === 'ks' ? '#7C3AED' : '#2563EB';
  const resetBtn = isO
    ? `<button onclick="_eqPrmReset('${tv}','${key}')" title="Reset to ${d.v} ${d.u}" style="font-size:9px;color:var(--txt2);background:none;border:none;cursor:pointer;padding:1px 3px;border-radius:2px">↺</button>`
    : '<span style="width:22px;display:inline-block"></span>';
  const inputBg = isO ? (tv === 'ks' ? '#F5F3FF' : '#EFF6FF') : 'var(--bg)';
  return `<div style="display:grid;grid-template-columns:1fr 60px 88px;align-items:center;padding:7px 16px;border-bottom:1px solid var(--bdr);gap:10px">
    <div>
      <div style="font-size:11px;font-weight:500;color:var(--txt);line-height:1.3">${d.lbl}</div>
      ${d.hint ? `<div style="font-size:8.5px;color:var(--txt2);margin-top:1px">${d.hint}</div>` : ''}
    </div>
    <div style="text-align:right;font-family:var(--mono);font-size:10px;color:var(--txt2);padding-right:4px">${d.v != null ? d.v + ' ' + d.u : 'TBD'}</div>
    <div style="display:flex;align-items:center;gap:3px;justify-content:flex-end">
      <input type="number" value="${cur ?? ''}" placeholder="${d.v ?? ''}" step="any"
        style="width:60px;text-align:right;font-size:11px;font-family:var(--mono);padding:3px 7px;border:1px solid ${isO ? tc : 'var(--bdr)'};border-radius:3px;color:${isO ? tc : 'var(--txt)'};background:${inputBg};outline:none;transition:border-color .15s"
        onfocus="this.style.borderColor='${tc}'"
        onblur="this.style.borderColor='${isO ? tc : 'var(--bdr)'}'"
        onchange="_eqPrmChange('${tv}','${key}',this.value)">
      ${resetBtn}
    </div></div>`;
}

function _renderDCParamsFormulas(tv) {
  const isKs = tv === 'ks';
  const fEl = document.getElementById('dcprm-formulas');
  const xEl = document.getElementById('dcprm-xpu-table');
  const p = bldgGet(isKs ? 'Kanso' : 'Model T', 'pitch') || 25;
  const rows = [];
  if (!isKs) {
    const hTPU = 17 * p + 2,
      hVR = 18 * p + 2,
      cTPU = 11 * p,
      cVR = 9 * p;
    const ls = bldgGet('Model T', 'longSbk') || 150;
    const ss = bldgGet('Model T', 'shortSbk');
    const rr = bldgGet('Model T', 'ringRoad'),
      my = bldgGet('Model T', 'mechYard');
    const dep = bldgGet('Model T', 'depth') || 162;
    rows.push(['Hall zone (TPU / MTIA)', '17 × ' + p + ' + 2 = ' + hTPU + ' ft']);
    rows.push(['Hall zone (VR200 / GB300)', '18 × ' + p + ' + 2 = ' + hVR + ' ft']);
    rows.push(['Core block (TPU / MTIA)', '11 × ' + p + ' = ' + cTPU + ' ft']);
    rows.push(['Core block (VR200 / GB300)', '9 × ' + p + ' = ' + cVR + ' ft']);

    rows.push([
      'Site width',
      '2×(' + ls + '+' + rr + '+' + my + ') + ' + dep + ' = ' + (2 * (ls + rr + my) + dep) + ' ft',
    ]);
    rows.push(['DC length (N halls, TPU)', 'N × ' + hTPU + ' + ' + cTPU + ' ft']);
    rows.push([
      'Site length (N halls, TPU)',
      'N × ' + hTPU + ' + ' + cTPU + ' + 2×(' + ss + '+' + rr + ') ft',
    ]);
  } else {
    const svc = bldgGet('Kanso', 'serviceBlock') || 135;
    const dh1 = bldgGet('Kanso', 'dh1') || 379,
      dhn = bldgGet('Kanso', 'dhn') || 329;
    const rr = bldgGet('Kanso', 'ringRoad') || 34;
    const myd = bldgGet('Kanso', 'mydDepth') || 178,
      ir = bldgGet('Kanso', 'internalRoad') || 30;
    const eydN = bldgGet('Kanso', 'eydN') || 47.5,
      eydS = bldgGet('Kanso', 'eydS') || 100;
    const dep = bldgGet('Kanso', 'depth') || 329.75;
    rows.push(['Data Hall 1 zone', dh1r + ' × ' + p + ' + ' + dh1b + ' = ' + dh1 + ' ft']);
    rows.push(['Data Hall 2+ zone', dhnr + ' × ' + p + ' + ' + dhnb + ' = ' + dhn + ' ft']);
    rows.push(['DC length (N halls)', svc + ' + ' + dh1 + ' + (N-1) × ' + dhn + ' ft']);
    rows.push([
      'Site width (N-S)',
      '2×' +
        rr +
        ' + ' +
        myd +
        ' + ' +
        ir +
        ' + ' +
        eydN +
        ' + ' +
        dep +
        ' + ' +
        eydS +
        ' = ' +
        Math.round(2 * rr + myd + ir + eydN + dep + eydS) +
        ' ft',
    ]);
  }
  if (fEl)
    fEl.innerHTML = rows
      .map(function (r) {
        return (
          '<div style="display:grid;grid-template-columns:230px 1fr;gap:8px;border-bottom:1px solid var(--bdr);padding:4px 0"><span style="color:var(--txt2);font-size:10px">' +
          r[0] +
          '</span><span style="font-family:var(--mono);font-size:10px;font-weight:600">' +
          r[1] +
          '</span></div>'
        );
      })
      .join('');
  // XPU table — simple, no nested quotes
  if (xEl) {
    var html = '<table style="width:100%;border-collapse:collapse">';
    html += '<thead><tr style="background:var(--bg2);border-bottom:2px solid var(--bdr)">';
    html +=
      '<th style="padding:5px 10px;text-align:left;font-size:8.5px;color:var(--txt2);font-weight:700">Platform</th>';
    html +=
      '<th style="padding:5px 10px;text-align:right;font-size:8.5px;color:var(--txt2);font-weight:700">IT MW/Hall (Model T)</th>';
    html +=
      '<th style="padding:5px 10px;text-align:right;font-size:8.5px;color:var(--txt2);font-weight:700">IT MW/Hall (Kanso)</th>';
    html +=
      '<th style="padding:5px 10px;text-align:right;font-size:8.5px;color:var(--txt2);font-weight:700">Rack kW</th>';
    html +=
      '<th style="padding:5px 10px;text-align:right;font-size:8.5px;color:var(--txt2);font-weight:700">Row Width</th>';
    html +=
      '<th style="padding:5px 10px;text-align:center;font-size:8.5px;color:var(--txt2);font-weight:700">Status</th>';
    html += '</tr></thead><tbody>';
    XPUS.forEach(function (x, i) {
      var bg = i % 2 === 0 ? '' : 'style="background:var(--bg2)"';
      var xpuOvr = (S.bldgOvr && S.bldgOvr.xpu && S.bldgOvr.xpu[x.id]) || {};
      var itOvr = xpuOvr.it;
      var itKOvr = xpuOvr.itKanso;
      var col = x.kanso ? '#7C3AED' : '#2563EB';
      var itStyle =
        'width:62px;text-align:right;font-size:10px;font-family:var(--mono);border:1px solid ' +
        (itOvr != null ? '#F59E0B' : 'var(--bdr)') +
        ';border-radius:3px;padding:2px 6px;' +
        (itOvr != null ? 'color:#D97706;background:#FFFBEB' : '');
      var itKStyle =
        'width:62px;text-align:right;font-size:10px;font-family:var(--mono);border:1px solid ' +
        (itKOvr != null ? '#F59E0B' : 'var(--bdr)') +
        ';border-radius:3px;padding:2px 6px;' +
        (itKOvr != null ? 'color:#D97706;background:#FFFBEB' : '');
      html += '<tr ' + bg + '>';
      html +=
        '<td style="padding:6px 10px;font-weight:600;font-size:10px;color:' +
        col +
        '">' +
        esc(x.label) +
        '</td>';
      html +=
        '<td style="padding:4px 10px;text-align:right"><input type="number" value="' +
        (itOvr != null ? itOvr : x.it) +
        '" step="1" min="1" data-xpuid="' +
        x.id +
        '" data-field="it" data-baseline="' +
        x.it +
        '" style="' +
        itStyle +
        '" class="xpu-ovr-input"></td>';
      html +=
        '<td style="padding:4px 10px;text-align:right">' +
        (x.kanso
          ? '<input type="number" value="' +
            (itKOvr != null ? itKOvr : x.itKanso) +
            '" step="1" min="1" data-xpuid="' +
            x.id +
            '" data-field="itKanso" data-baseline="' +
            x.itKanso +
            '" style="' +
            itKStyle +
            '" class="xpu-ovr-input">'
          : '<span style="color:var(--txt2);font-size:9px">—</span>') +
        '</td>';
      html +=
        '<td style="padding:6px 10px;text-align:right;color:var(--txt2);font-size:10px">' +
        x.kw +
        ' kW</td>';
      html +=
        '<td style="padding:6px 10px;text-align:right;color:var(--txt2);font-size:10px">' +
        x.rw +
        '</td>';
      html +=
        '<td style="padding:6px 10px;text-align:center">' +
        (x.conf
          ? '<span style="color:#16A34A;font-size:13px">✓</span>'
          : '<span style="font-size:9px;color:#F59E0B;font-weight:700">TBD</span>') +
        '</td>';
      html += '</tr>';
    });
    html += '</tbody></table>';
    xEl.innerHTML = html;
    // Wire inputs
    xEl.querySelectorAll('.xpu-ovr-input').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var id = this.dataset.xpuid,
          field = this.dataset.field,
          baseline = parseFloat(this.dataset.baseline);
        if (!S.bldgOvr) S.bldgOvr = {};
        if (!S.bldgOvr.xpu) S.bldgOvr.xpu = {};
        if (!S.bldgOvr.xpu[id]) S.bldgOvr.xpu[id] = {};
        var v = parseFloat(this.value);
        if (isNaN(v) || v === baseline) delete S.bldgOvr.xpu[id][field];
        else S.bldgOvr.xpu[id][field] = v;
        _renderDCParamsFormulas(S._dcParamTmpl || 'mt');
      });
    });
  }
}

function openDCParamsDialog(tmpl) {
  S._dcParamTmpl = tmpl || 'mt';
  renderDCParamsDlg();
  showDlg('dlg-dc-params');
}
function makePlanSite(tv) {
  const isKs = tv === 'ks';
  const G = (k) => bldgGet(isKs ? 'Kanso' : 'Model T', k);
  const STR = '#111827',
    TXT = '#374151',
    GREY = '#6B7280',
    WHITE = '#FFFFFF';
  const MF = '"DM Mono","Courier New",monospace',
    SF = '"DM Sans",system-ui,sans-serif';
  const tc = isKs ? '#7C3AED' : '#1D4ED8';
  const F = {
    hall: '#DBEAFE',
    hallK: '#EDE9FE',
    core: '#E0E7FF',
    svc: '#F3E8FF',
    myd: '#FEF9C3',
    eyd: '#FEF9C3',
    ring: '#F1F5F9',
    park: '#DCFCE7',
  };

  // Helpers
  const s = [];
  const push = (t) => s.push(t);
  const rct = (x, y, w, h, fill, stroke, sw) =>
    push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="${stroke || STR}" stroke-width="${sw || 0.8}"/>`,
    );
  const lab = (x, y, t, sz, bold, col, anch) =>
    push(
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anch || 'middle'}" font-family="${SF}" font-size="${sz}" font-weight="${bold ? '700' : '400'}" fill="${col || TXT}">${t}</text>`,
    );
  const mon = (x, y, t, sz, col, anch) =>
    push(
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anch || 'middle'}" font-family="${MF}" font-size="${sz || 9}" font-weight="700" fill="${col || STR}">${t}</text>`,
    );
  // Horizontal dimension
  const hdim = (x1, x2, y, lbl, col) => {
    const mid = (x1 + x2) / 2,
      c2 = col || tc,
      tw = lbl.length * 5.2 + 6;
    push(
      `<line x1="${x1.toFixed(1)}" y1="${(y - 3).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(y + 3).toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<line x1="${x2.toFixed(1)}" y1="${(y - 3).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${(y + 3).toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<line x1="${x1.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<rect x="${(mid - tw / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="${tw.toFixed(1)}" height="12" fill="${WHITE}" opacity="0.92"/>`,
    );
    push(
      `<text x="${mid.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-family="${MF}" font-size="8.5" font-weight="700" fill="${c2}">${lbl}</text>`,
    );
  };
  // Vertical dimension
  const vdim = (x, y1, y2, lbl, col) => {
    const mid = (y1 + y2) / 2,
      c2 = col || tc,
      tw = lbl.length * 5.2 + 6;
    push(
      `<line x1="${(x - 3).toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x + 3).toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<line x1="${(x - 3).toFixed(1)}" y1="${y2.toFixed(1)}" x2="${(x + 3).toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<line x1="${x.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c2}" stroke-width="0.7"/>`,
    );
    push(
      `<rect x="${(x - 6).toFixed(1)}" y="${(mid - tw / 2).toFixed(1)}" width="12" height="${tw.toFixed(1)}" fill="${WHITE}" opacity="0.92"/>`,
    );
    push(
      `<text x="${x.toFixed(1)}" y="${mid.toFixed(1)}" text-anchor="middle" font-family="${MF}" font-size="8.5" font-weight="700" fill="${c2}" transform="rotate(-90 ${x.toFixed(1)} ${mid.toFixed(1)})">${lbl}</text>`,
    );
  };
  const ft = (v) => Math.round(v) + "'";

  const PAD = 18,
    SVG_W = 820;

  if (!isKs) {
    // ── MODEL T ──────────────────────────────────────────────────
    const p = G('pitch') || 25,
      dep = G('depth') || 162;
    const ls = G('longSbk') || 150,
      ss = G('shortSbk') || 57;
    const rr = G('ringRoad') || 30,
      my = G('mydDepth') || 50;
    const nH = 4;
    const hz = 17 * p + 2,
      cb = 11 * p; // TPU variant
    const dcL = nH * hz + cb;
    const siteL = dcL + 2 * (ss + rr);
    const siteW = dep + 2 * (ls + rr + my);
    // N-S layout: MECH(my) | RING(rr) | ELEC YARD(ls) | BLDG(dep) | ELEC YARD(ls) | RING(rr) | MECH(my)
    const bldgY = my + rr + ls; // N face of building from site top

    const sc = (SVG_W - PAD * 2) / siteL;
    const DIMY = Math.round(siteW * sc) + PAD + 44;
    const SVG_H = DIMY + 8;
    const ox = PAD,
      oy = PAD;
    const sx = (v) => ox + v * sc,
      sy = (v) => oy + v * sc;

    push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}">`,
    );
    push(`<rect width="${SVG_W}" height="${SVG_H}" fill="#F8FAFC"/>`);
    push(
      `<text x="${SVG_W / 2}" y="13" text-anchor="middle" font-family="${SF}" font-size="10" font-weight="700" fill="${tc}">MODEL T — 4-HALL PLAN (TPU · PITCH ${p} FT)</text>`,
    );

    // Mech yards N+S (amber)
    rct(sx(0), sy(0), siteL * sc, my * sc, F.myd, '#D97706', 0.5);
    rct(sx(0), sy(siteW - my), siteL * sc, my * sc, F.myd, '#D97706', 0.5);
    // Ring road N+S (gray)
    rct(sx(0), sy(my), siteL * sc, rr * sc, F.ring, '#94A3B8', 0.4);
    rct(sx(0), sy(siteW - my - rr), siteL * sc, rr * sc, F.ring, '#94A3B8', 0.4);
    // Electrical yard N+S (yellow) — longSbk = 150 ft
    rct(sx(0), sy(my + rr), siteL * sc, ls * sc, F.eyd, '#D97706', 0.5);
    rct(sx(0), sy(siteW - my - rr - ls), siteL * sc, ls * sc, F.eyd, '#D97706', 0.5);
    // Building band background
    rct(sx(0), sy(bldgY), siteL * sc, dep * sc, '#FFFFFF', '#374151', 0.5);
    // Short setback E+W (within building band)
    rct(sx(0), sy(bldgY), (ss + rr) * sc, dep * sc, F.ring, '#94A3B8', 0.4);
    rct(sx(siteL - ss - rr), sy(bldgY), (ss + rr) * sc, dep * sc, F.ring, '#94A3B8', 0.4);

    // Data halls — A-side left of core, B-side right of core
    const hColors = ['#BFDBFE', '#93C5FD', '#93C5FD', '#BFDBFE'];
    const halfH = Math.floor(nH / 2);
    // A-side halls (left of core)
    for (let i = 0; i < halfH; i++) {
      const hx = ss + rr + i * hz;
      rct(sx(hx), sy(bldgY), hz * sc, dep * sc, hColors[i], '#2563EB', 0.8);
      const cx = sx(hx + hz / 2),
        cy = sy(bldgY + dep / 2);
      lab(cx, cy - 5, `DH-A${i + 1}`, 9, true, '#1E40AF');
      mon(cx, cy + 7, ft(hz), 7.5, '#2563EB');
    }
    // Core block
    const cx0 = ss + rr + halfH * hz;
    rct(sx(cx0), sy(bldgY), cb * sc, dep * sc, F.core, '#4F46E5', 1);
    lab(sx(cx0 + cb / 2), sy(bldgY + dep / 2) - 5, 'CORE', 9, true, '#3730A3');
    mon(sx(cx0 + cb / 2), sy(bldgY + dep / 2) + 7, ft(cb), 7.5, '#4F46E5');
    // B-side halls (right of core)
    const bx0 = cx0 + cb;
    for (let i = 0; i < halfH; i++) {
      const hx = bx0 + i * hz;
      rct(sx(hx), sy(bldgY), hz * sc, dep * sc, hColors[halfH + i], '#2563EB', 0.8);
      const cx = sx(hx + hz / 2),
        cy = sy(bldgY + dep / 2);
      lab(cx, cy - 5, `DH-B${i + 1}`, 9, true, '#1E40AF');
      mon(cx, cy + 7, ft(hz), 7.5, '#2563EB');
    }

    // Zone labels
    lab(sx(siteL / 2), sy(my / 2), 'MECH YARD', 7.5, true, '#92400E');
    lab(sx(siteL / 2), sy(siteW - my / 2), 'MECH YARD', 7.5, true, '#92400E');
    const lsPx = ls * sc;
    if (lsPx > 12) {
      lab(sx(siteL / 2), sy(my + rr + ls / 2), 'ELEC. YARD', 7, true, '#B45309');
      lab(sx(siteL / 2), sy(siteW - my - rr - ls / 2), 'ELEC. YARD', 7, true, '#B45309');
    }

    // Site boundary
    rct(sx(0), sy(0), siteL * sc, siteW * sc, 'none', STR, 1.4);

    // Dimension lines
    const d1y = siteW + 6,
      d2y = siteW + 18;
    hdim(
      sx(ss + rr),
      sx(ss + rr + dcL),
      sy(d1y),
      `DC: ${ft(dcL)}  (${halfH}×${ft(hz)}+CORE ${ft(cb)}+${halfH}×${ft(hz)})`,
      tc,
    );
    hdim(sx(0), sx(siteL), sy(d2y), `Site Length: ${ft(siteL)}`, STR);

    const d3x = siteL + 6,
      d4x = siteL + 18;
    vdim(sx(d3x), sy(0), sy(siteW), `Site W: ${ft(siteW)}`, '#B45309');
    vdim(sx(d4x), sy(bldgY), sy(bldgY + dep), `Bldg: ${ft(dep)}`, tc);

    push('</svg>');
  } else {
    // ── KANSO ─────────────────────────────────────────────────────
    const dep = G('depth') || 329.75;
    const svc = G('serviceBlock') || 135;
    const dh1 = G('dh1') || 379;
    const dhn = G('dhn') || 329;
    const rr = G('ringRoad') || 34,
      myd = G('mydDepth') || 178;
    const ir = G('internalRoad') || 30,
      eydN = G('eydN') || 47.5;
    const eydS = G('eydS') || 100,
      park = G('parkingW') || 75;
    const eSbk = G('eShortSbk') || 26;
    // dh1 and dhn now stored directly
    const nH = 4;
    const dcL = svc + dh1 + (nH - 1) * dhn;
    const siteL = 2 * rr + park + dcL + eSbk;
    const siteW = Math.round(2 * rr + myd + ir + eydN + dep + eydS);

    const sc = (SVG_W - PAD * 2) / siteL;
    const DIMY = Math.round(siteW * sc) + PAD + 44;
    const SVG_H = DIMY + 8;
    const ox = PAD,
      oy = PAD;
    const sx = (v) => ox + v * sc,
      sy = (v) => oy + v * sc;

    // Y zones (N→S)
    const rrN0 = 0,
      rrN1 = rr,
      mydN0 = rr,
      mydN1 = rr + myd,
      irN0 = rr + myd,
      irN1 = rr + myd + ir;
    const eydN0 = rr + myd + ir,
      eydN1 = eydN0 + eydN;
    const bld0 = eydN1,
      bld1 = bld0 + dep;
    const eydS0 = bld1,
      eydS1 = bld1 + eydS;
    const rrS0 = eydS1,
      rrS1 = rrS0 + rr;
    // X zones (W→E)
    const rrW0 = 0,
      rrW1 = rr,
      pk0 = rr,
      pk1 = rr + park;
    const dc0 = rr + park,
      dc1 = dc0 + dcL;
    const eSbk0 = dc1,
      eSbk1 = dc1 + eSbk;
    const rrE0 = siteL - rr,
      rrE1 = siteL;

    push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}">`,
    );
    push(`<rect width="${SVG_W}" height="${SVG_H}" fill="#F8FAFC"/>`);
    const p = G('pitch') || 25;
    push(
      `<text x="${SVG_W / 2}" y="13" text-anchor="middle" font-family="${SF}" font-size="10" font-weight="700" fill="${tc}">KANSO — 4-HALL PLAN (${nH} HALLS · PITCH ${p} FT)</text>`,
    );

    // Full-width bands (N-S)
    rct(sx(0), sy(rrN0), siteL * sc, rr * sc, F.ring, '#94A3B8', 0.4); // ring N
    rct(sx(rrW1), sy(mydN0), (siteL - 2 * rr) * sc, myd * sc, F.myd, '#D97706', 0.5); // mech yard
    rct(sx(rrW1), sy(irN0), (siteL - 2 * rr) * sc, ir * sc, F.ring, '#94A3B8', 0.4); // internal road
    rct(sx(dc0), sy(eydN0), dcL * sc, eydN * sc, F.eyd, '#059669', 0.4); // elec yard N
    rct(sx(dc0), sy(eydS0), dcL * sc, eydS * sc, F.eyd, '#059669', 0.4); // elec yard S
    rct(sx(0), sy(rrS0), siteL * sc, rr * sc, F.ring, '#94A3B8', 0.4); // ring S
    // E/W bands in building zone
    rct(sx(0), sy(bld0), rr * sc, dep * sc, F.ring, '#94A3B8', 0.4); // ring W
    rct(sx(rrE0), sy(bld0), rr * sc, dep * sc, F.ring, '#94A3B8', 0.4); // ring E
    rct(sx(pk0), sy(bld0), park * sc, dep * sc, F.park, '#059669', 0.5); // parking
    rct(sx(eSbk0), sy(bld0), eSbk * sc, dep * sc, F.ring, '#94A3B8', 0.4); // E setback

    // Service block
    rct(sx(dc0), sy(bld0), svc * sc, dep * sc, F.svc, '#9333EA', 0.9);
    lab(sx(dc0 + svc / 2), sy(bld0 + dep / 2) - 5, 'SVC', 9, true, '#6B21A8');
    mon(sx(dc0 + svc / 2), sy(bld0 + dep / 2) + 7, ft(svc), 7.5, '#7C3AED');

    // Data halls
    const hK = ['#DDD6FE', '#C4B5FD', '#C4B5FD', '#DDD6FE'];
    const hx0 = dc0 + svc;
    for (let i = 0; i < nH; i++) {
      const hx = hx0 + (i === 0 ? 0 : dh1 + (i - 1) * dhn);
      const hw = i === 0 ? dh1 : dhn;
      rct(sx(hx), sy(bld0), hw * sc, dep * sc, hK[i], '#7C3AED', 0.8);
      lab(sx(hx + hw / 2), sy(bld0 + dep / 2) - 5, `DH-${i + 1}`, 9, true, '#5B21B6');
      mon(sx(hx + hw / 2), sy(bld0 + dep / 2) + 7, ft(hw), 7.5, '#7C3AED');
    }

    // Zone labels — centered vertically in each zone
    lab(sx(siteL / 2), sy(mydN0 + myd / 2), 'MECH YARD', 7.5, true, '#92400E');
    lab(sx(dc0 + dcL / 2), sy(eydN0 + eydN / 2), 'ELEC YARD N', 7.5, true, '#065F46');
    lab(sx(dc0 + dcL / 2), sy(eydS0 + eydS / 2), 'ELEC YARD S', 7.5, true, '#065F46');
    lab(sx(pk0 + park / 2), sy(bld0 + dep / 2), 'PKG', 7.5, true, '#065F46');

    // Site boundary
    rct(sx(0), sy(0), siteL * sc, siteW * sc, 'none', STR, 1.4);

    // Dimension lines
    const d1y = siteW + 6,
      d2y = siteW + 18;
    hdim(sx(dc0), sx(dc1), sy(d1y), `DC: ${ft(dcL)}`, tc);
    hdim(sx(0), sx(siteL), sy(d2y), `Site: ${ft(siteL)}`, STR);
    const d3x = siteL + 6,
      d4x = siteL + 18;
    vdim(sx(d3x), sy(0), sy(siteW), `Site W: ${ft(siteW)}`, '#B45309');
    vdim(sx(d4x), sy(bld0), sy(bld1), `Bldg: ${ft(dep)}`, tc);

    push('</svg>');
  }
  return s.join('');
}

function renderDCParamsDlg() {
  const tv = S._dcParamTmpl || 'mt';
  const isKs = tv === 'ks';
  const el = document.getElementById('dcprm-content');
  if (!el) return;
  const mtb = document.getElementById('dcprm-mt-btn'),
    ksb = document.getElementById('dcprm-ks-btn');
  if (mtb) {
    mtb.style.borderColor = tv === 'mt' ? '#2563EB' : 'var(--bdr)';
    mtb.style.background = tv === 'mt' ? '#EFF6FF' : '';
    mtb.style.color = tv === 'mt' ? '#2563EB' : '';
  }
  if (ksb) {
    ksb.style.borderColor = tv === 'ks' ? '#7C3AED' : 'var(--bdr)';
    ksb.style.background = tv === 'ks' ? '#F5F3FF' : '';
    ksb.style.color = tv === 'ks' ? '#7C3AED' : '';
  }
  // Flat parameter list — all parameters visible for both templates.
  // Parameters that don't apply to the active template are disabled (38% opacity).
  const MT = (k, lbl, hint) => _mkBldgField('mt', k, BLDG_DEF.mt[k], lbl, isKs, hint);
  const KS = (k, lbl, hint) => _mkBldgField('ks', k, BLDG_DEF.ks[k], lbl, !isKs, hint);
  const fields = [
    // ── Always active ─────────────────────────────────────────
    _mkBldgField(
      tv,
      'pitch',
      BLDG_DEF[tv].pitch,
      'Bay pitch',
      false,
      'ft — drives all hall zone and core block dimensions',
    ),
    _mkBldgField(
      tv,
      'depth',
      BLDG_DEF[tv].depth,
      'Building depth (N-S)',
      false,
      'ft — overall building footprint short axis',
    ),
    _mkBldgField(
      tv,
      'ringRoad',
      BLDG_DEF[tv].ringRoad,
      'Ring road width',
      false,
      'ft — perimeter fire access road',
    ),
    // ── Model T only ──────────────────────────────────────────
    MT('mechYard', 'Mechanical yard depth', '(Model T) ft — chillers, outside ring road'),
    MT('hallW', 'Hall width — each side', '(Model T) ft — 2 × hallW + spine = building depth'),
    MT('coreTPU', 'Core block — TPU / MTIA', '(Model T) ft — 11 × pitch at default pitch 25'),
    MT('coreVR', 'Core block — VR200 / GB300', '(Model T) ft — 9 × pitch at default pitch 25'),
    MT(
      'longSbk',
      'Electrical yard depth (bldg to ring road)',
      '(Model T) ft — generators + switchgear, N + S',
    ),
    MT('shortSbk', 'Short setback — ends', '(Model T) ft — E + W fire access'),
    // ── Kanso only ────────────────────────────────────────────
    KS('serviceBlock', 'Service block length', '(Kanso) ft — fixed, not bay-driven'),
    KS('dh1', 'Data hall 1 zone length', '(Kanso) ft — 14 × pitch + 29'),
    KS('dhn', 'Data hall 2+ zone length (each)', '(Kanso) ft — 12 × pitch + 29'),
    KS('mydDepth', 'Mechanical yard depth N (chiller gantry)', '(Kanso) ft'),
    KS('eydN', 'Electrical yard — N side', '(Kanso) ft — building face to loop road'),
    KS('eydS', 'Electrical yard — S side', '(Kanso) ft — building face to S ring road'),
    KS('internalRoad', 'Internal loop road', '(Kanso) ft — between mech yard and electrical yard'),
    KS('parkingW', 'Parking lot — W end', '(Kanso) ft — adjacent to service block'),
    KS('eShortSbk', 'Short setback — E end', '(Kanso) ft — building to E ring road'),
  ].join('');
  const eqFields = Object.keys(EQ_DEF[tv] || {})
    .map((k) => _mkEqField(tv, k))
    .join('');
  // Generate diagram
  let diagSVG = '';
  try {
    diagSVG = makePlanSite(tv);
  } catch (e) {
    diagSVG =
      '<div style="padding:12px;color:var(--txt2);font-size:10px">Diagram unavailable</div>';
  }
  el.innerHTML = `
    <div style="background:var(--bg2);padding:14px;border-bottom:1px solid var(--bdr);overflow-x:auto">
      <div style="font-size:9px;font-weight:700;color:${isKs ? '#7C3AED' : '#2563EB'};letter-spacing:.8px;margin-bottom:8px">${isKs ? 'KANSO' : 'MODEL T'} — BUILDING PLAN &amp; SITE BOUNDARY</div>
      <div id="dcprm-diagram" style="overflow-x:auto;min-height:200px"></div>
    </div>
    <div style="padding:6px 16px;font-size:9px;font-weight:700;color:var(--txt2);letter-spacing:.06em;background:var(--bg2);border-bottom:1px solid var(--bdr)">BUILDING &amp; SITE PARAMETERS</div>
    <div style="display:grid;grid-template-columns:1fr 60px 88px;gap:10px;padding:5px 16px;background:var(--bg2);border-bottom:1px solid var(--bdr)"><span style="font-size:8px;font-weight:700;color:var(--txt2);letter-spacing:.08em;text-transform:uppercase">PARAMETER</span><span style="font-size:8px;font-weight:700;color:var(--txt2);letter-spacing:.08em;text-align:right;text-transform:uppercase">BASELINE</span><span style="font-size:8px;font-weight:700;color:var(--txt2);letter-spacing:.08em;text-align:right;text-transform:uppercase;padding-right:22px">OVERRIDE</span></div>
    ${fields}
    <div style="padding:6px 16px 4px;font-size:8px;font-weight:700;color:var(--txt2);letter-spacing:.08em;text-transform:uppercase;background:var(--bg2);border-top:2px solid var(--bdr);border-bottom:1px solid var(--bdr)">EQUIPMENT</div>
    ${eqFields}
    <div id="dcprm-formulas" style="display:none;padding:10px 16px;font-size:10px;line-height:1.8;border-bottom:1px solid var(--bdr)"></div>
    <div style="padding:6px 16px;font-size:9px;font-weight:700;color:var(--txt2);letter-spacing:.06em;background:var(--bg2);border-bottom:1px solid var(--bdr);border-top:2px solid var(--bdr)">XPU PARAMETERS — IT DENSITY (OVERRIDABLE)</div>
    <div id="dcprm-xpu-table" style="padding:10px 14px"></div>

`;
  _renderDCParamsFormulas(tv);
  // Render diagram after DOM is updated
  try {
    const diag = document.getElementById('dcprm-diagram');
    if (diag) diag.innerHTML = makePlanSite(tv);
  } catch (e) {}
}
function _dcPrmChange(tv, key, val, baseline) {
  if (!S.bldgOvr) S.bldgOvr = { mt: {}, ks: {} };
  if (!S.bldgOvr[tv]) S.bldgOvr[tv] = {};
  const v = parseFloat(val);
  if (!isNaN(v) && String(v) !== String(baseline)) S.bldgOvr[tv][key] = v;
  else delete S.bldgOvr[tv][key];
  renderDCParamsDlg();
}
function _eqPrmChange(tv, key, val) {
  if (!S.eqOvr) S.eqOvr = { mt: {}, ks: {} };
  if (!S.eqOvr[tv]) S.eqOvr[tv] = {};
  const v = parseFloat(val);
  if (!isNaN(v)) S.eqOvr[tv][key] = v;
  else delete S.eqOvr[tv][key];
}
function _dcPrmReset(tv, key) {
  if (S.bldgOvr?.[tv]) delete S.bldgOvr[tv][key];
  renderDCParamsDlg();
}
function _eqPrmReset(tv, key) {
  if (S.eqOvr?.[tv]) delete S.eqOvr[tv][key];
  renderDCParamsDlg();
}
function resetDCParams() {
  const tv = S._dcParamTmpl || 'mt';
  if (S.bldgOvr) S.bldgOvr[tv] = {};
  if (S.eqOvr) S.eqOvr[tv] = {};
  renderDCParamsDlg();
}
function saveDCParams() {
  _flashBanner('DC parameters saved', 'info');
  closeDlg('dlg-dc-params');
  renderPhaseList();
  draw();
}

// ── Report dialog opener — global so onclick and listeners can both use it ──
function openReportDialog() {
  var d = document.getElementById('dlg-report-opts');
  if (!d) {
    alert('Report dialog element not found. Please reload.');
    return;
  }
  if (typeof d.showModal === 'function') {
    d.showModal();
  } else {
    d.style.cssText =
      'display:flex!important;position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:rgba(0,0,0,0.55);align-items:center;justify-content:center';
  }
  if (typeof openReportOptions === 'function') openReportOptions();
}
// Wire button via addEventListener on load
document.addEventListener('DOMContentLoaded', function () {
  var btn = document.getElementById('btn-report-open');
  if (btn) btn.addEventListener('click', openReportDialog);
});

// ═══════════════════════════════════════════════════════════════════════════
// KMZ / KML IMPORT
// ═══════════════════════════════════════════════════════════════════════════
// Architecture:
//   KMZ is a zipped KML. We unzip with DecompressionStream (Chromium 80+) via
//   a manual ZIP parser, then parse the KML XML, then convert lat/lon → canvas
//   world-pixels using a geo-reference (two anchor points).
//
//   Geo-reference options (in priority order):
//     1. S.geoRef — two {lat,lon,wx,wy} anchor points set via the geo-ref dialog.
//     2. S.calibPts + S.calibPts geoLat/geoLon if user entered them.
//     3. Bounding-box auto-fit: if no ref, fit the KML extents to the canvas image bounds.
//
//   Polygons → constraint layers (type = 'imported_kmz', color from Placemark style or fallback).
//   Lines     → corridor layers.
//   Points    → ignored for now (no point type in the layer model).
// ═══════════════════════════════════════════════════════════════════════════

// ── Geo-reference state (added lazily to S) ──────────────────────────────
// S.geoRef = { a: {lat,lon,wx,wy}, b: {lat,lon,wx,wy} } | null

// ── Entry point ──────────────────────────────────────────────────────────
async function importKMZFile(input) {
  const file = input.files[0];
  if (!file) return;
  // Reset the input so the same file can be re-imported
  input.value = '';

  try {
    _flashBanner('Reading KMZ…', 'info');
    let kmlText;
    const name = file.name.toLowerCase();
    if (name.endsWith('.kmz')) {
      kmlText = await _readKMZToKML(file);
    } else {
      kmlText = await file.text();
    }
    const placemarks = _parseKML(kmlText);
    if (!placemarks.length) {
      _flashBanner('No polygons or lines found in file', 'warn');
      return;
    }
    // If no geo-reference, open the dialog first
    if (!_hasGeoRef()) {
      _flashBanner('Set geo-reference points first', 'warn');
      openGeoRefDialog(() => _importPlacemarks(placemarks, file.name));
      return;
    }
    _importPlacemarks(placemarks, file.name);
  } catch (err) {
    console.error('KMZ import error', err);
    _flashBanner('KMZ import failed: ' + err.message, 'warn');
  }
}

// ── Unzip KMZ → doc.kml text ─────────────────────────────────────────────
async function _readKMZToKML(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  // Parse ZIP local file headers to find doc.kml (or first .kml entry)
  let kmlText = null;
  let pos = 0;
  while (pos < bytes.length - 4) {
    // Local file header signature: 0x04034b50
    if (bytes[pos] === 0x50 && bytes[pos+1] === 0x4b && bytes[pos+2] === 0x03 && bytes[pos+3] === 0x04) {
      const compression  = bytes[pos+8]  | (bytes[pos+9]  << 8);
      const compSize     = bytes[pos+18] | (bytes[pos+19] << 8) | (bytes[pos+20] << 16) | (bytes[pos+21] << 24);
      const uncompSize   = bytes[pos+22] | (bytes[pos+23] << 8) | (bytes[pos+24] << 16) | (bytes[pos+25] << 24);
      const fnLen        = bytes[pos+26] | (bytes[pos+27] << 8);
      const extraLen     = bytes[pos+28] | (bytes[pos+29] << 8);
      const fnBytes      = bytes.slice(pos+30, pos+30+fnLen);
      const fname        = new TextDecoder().decode(fnBytes);
      const dataStart    = pos + 30 + fnLen + extraLen;
      const compData     = bytes.slice(dataStart, dataStart + compSize);

      if (fname.toLowerCase().endsWith('.kml')) {
        if (compression === 0) {
          // Stored (no compression)
          kmlText = new TextDecoder('utf-8').decode(compData);
        } else if (compression === 8) {
          // DEFLATE
          const ds = new DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          const reader = ds.readable.getReader();
          writer.write(compData);
          writer.close();
          const chunks = [];
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
          }
          const total = chunks.reduce((s, c) => s + c.length, 0);
          const out = new Uint8Array(total);
          let off = 0;
          for (const c of chunks) { out.set(c, off); off += c.length; }
          kmlText = new TextDecoder('utf-8').decode(out);
        }
        // Prefer doc.kml; otherwise take the first .kml found
        if (fname.toLowerCase() === 'doc.kml') break;
      }
      pos = dataStart + compSize;
    } else {
      pos++;
    }
  }
  if (!kmlText) throw new Error('No .kml entry found inside KMZ');
  return kmlText;
}

// ── KML parser → [{name, type, coords[], style}] ─────────────────────────
function _parseKML(kmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(kmlText, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('KML XML parse error');

  // Build a style map: id → {color, fill, outline}
  const styleMap = {};
  doc.querySelectorAll('Style').forEach(s => {
    const id = s.id || s.getAttribute('id') || '';
    const polyStyle = s.querySelector('PolyStyle');
    const lineStyle = s.querySelector('LineStyle');
    let color = null;
    if (polyStyle) {
      const c = polyStyle.querySelector('color')?.textContent;
      if (c) color = _kmlColorToHex(c);
    }
    if (!color && lineStyle) {
      const c = lineStyle.querySelector('color')?.textContent;
      if (c) color = _kmlColorToHex(c);
    }
    if (id) styleMap['#' + id] = color;
  });

  const placemarks = [];
  doc.querySelectorAll('Placemark').forEach(pm => {
    const name = pm.querySelector('name')?.textContent?.trim() || 'Imported';
    // Resolve style
    const styleUrl = pm.querySelector('styleUrl')?.textContent?.trim();
    const resolvedColor = styleUrl ? (styleMap[styleUrl] || null) : null;

    // Polygons
    pm.querySelectorAll('Polygon').forEach(poly => {
      const outerRing = poly.querySelector('outerBoundaryIs coordinates, outerBoundaryIs > LinearRing > coordinates');
      if (!outerRing) return;
      const coords = _parseCoordString(outerRing.textContent);
      if (coords.length >= 3) placemarks.push({ name, geomType: 'polygon', coords, color: resolvedColor });
    });

    // LineStrings
    pm.querySelectorAll('LineString').forEach(ls => {
      const coordEl = ls.querySelector('coordinates');
      if (!coordEl) return;
      const coords = _parseCoordString(coordEl.textContent);
      if (coords.length >= 2) placemarks.push({ name, geomType: 'line', coords, color: resolvedColor });
    });

    // MultiGeometry — recurse through children
    pm.querySelectorAll('MultiGeometry Polygon').forEach(poly => {
      const outerRing = poly.querySelector('outerBoundaryIs coordinates, outerBoundaryIs > LinearRing > coordinates');
      if (!outerRing) return;
      const coords = _parseCoordString(outerRing.textContent);
      if (coords.length >= 3) placemarks.push({ name, geomType: 'polygon', coords, color: resolvedColor });
    });
  });

  return placemarks;
}

function _parseCoordString(str) {
  return str.trim().split(/\s+/).map(t => {
    const [lon, lat] = t.split(',').map(Number);
    return isNaN(lat) || isNaN(lon) ? null : { lat, lon };
  }).filter(Boolean);
}

// KML color is AABBGGRR hex → CSS #RRGGBB
function _kmlColorToHex(kmlColor) {
  const c = kmlColor.replace(/[^0-9a-fA-F]/g, '');
  if (c.length !== 8) return null;
  const r = c.slice(6, 8);
  const g = c.slice(4, 6);
  const b = c.slice(2, 4);
  return `#${r}${g}${b}`;
}

// ── Coordinate projection: lat/lon → canvas world pixels ─────────────────
function _hasGeoRef() {
  return !!(S.geoRef && S.geoRef.a && S.geoRef.b);
}

// Project using two anchor points (affine: scale + translate, no rotation for simplicity)
function _latLonToWorld(lat, lon) {
  if (!_hasGeoRef()) return null;
  const { a, b } = S.geoRef;
  // Web Mercator projection to intermediate XY, then affine map to canvas pixels
  const mx = (coord) => coord.lon * (Math.PI / 180);
  const my = (coord) => Math.log(Math.tan(Math.PI / 4 + coord.lat * (Math.PI / 180) / 2));

  const ax = mx(a), ay = my(a);
  const bx = mx(b), by = my(b);
  const px = mx({ lat, lon }), py = my({ lat, lon });

  // Bilinear from two points
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) return null;

  // Interpolation weights
  let t, s;
  if (Math.abs(dx) > Math.abs(dy)) {
    t = (px - ax) / dx;
    s = Math.abs(dy) > 1e-12 ? (py - ay) / dy : t;
  } else {
    s = (py - ay) / dy;
    t = Math.abs(dx) > 1e-12 ? (px - ax) / dx : s;
  }
  const wx = a.wx + t * (b.wx - a.wx);
  const wy = a.wy + t * (b.wy - a.wy);
  return { x: wx, y: wy };
}

// Auto-fit: if no geo-ref, stretch KML bounding box to image bounds
function _autoGeoRef(placemarks) {
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  placemarks.forEach(pm => pm.coords.forEach(c => {
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lon < minLon) minLon = c.lon;
    if (c.lon > maxLon) maxLon = c.lon;
  }));
  if (!isFinite(minLat)) return false;

  // Map KML extents to image pixel extents
  const W = S.imgW || 2000, H = S.imgH || 1500;
  S.geoRef = {
    a: { lat: maxLat, lon: minLon, wx: 0,     wy: 0 },
    b: { lat: minLat, lon: maxLon, wx: W,      wy: H },
  };
  return true;
}

// ── Create layers from parsed placemarks ─────────────────────────────────
function _importPlacemarks(placemarks, fileName) {
  if (!_hasGeoRef()) {
    // Last resort: auto-fit
    if (!_autoGeoRef(placemarks)) {
      _flashBanner('Cannot project: no geo-reference set', 'warn');
      return;
    }
  }

  pushUndo();
  let imported = 0, skipped = 0;

  placemarks.forEach(pm => {
    const worldPts = pm.coords.map(c => _latLonToWorld(c.lat, c.lon)).filter(Boolean);
    if (worldPts.length < (pm.geomType === 'line' ? 2 : 3)) { skipped++; return; }

    const id = `ly_${++LID}`;
    const fallbackColor = pm.geomType === 'line' ? '#F59E0B' : '#7C3AED';
    const color = pm.color || fallbackColor;
    const layerType = pm.geomType === 'line' ? 'imported_kmz_line' : 'imported_kmz';

    if (pm.geomType === 'line') {
      S.layers.push({
        id, type: layerType, name: pm.name,
        visible: true, locked: false,
        polys: [], centerlines: [worldPts], color,
        _kmzSource: fileName,
      });
    } else {
      S.layers.push({
        id, type: layerType, name: pm.name,
        visible: true, locked: false,
        polys: [worldPts], centerlines: [], color,
        _kmzSource: fileName,
      });
    }
    imported++;
  });

  renderLayers();
  draw();
  updateDashboard();

  const msg = skipped
    ? `Imported ${imported} layers from KMZ (${skipped} skipped — too few points)`
    : `Imported ${imported} layers from KMZ`;
  _flashBanner(msg, 'info');
}

// ── Geo-reference dialog ─────────────────────────────────────────────────
// Opens a dialog to let the user enter lat/lon for two canvas points.
// If calibPts exist they're offered as the two reference points.
// callback() is called after the ref is confirmed.

function openGeoRefDialog(callback) {
  let dlg = document.getElementById('dlg-georef');
  if (dlg) dlg.remove();

  const hasCal = S.calibPts && S.calibPts.length === 2;
  const ptAHint = hasCal
    ? `Canvas calib point A (${Math.round(S.calibPts[0].x)}, ${Math.round(S.calibPts[0].y)})`
    : 'Point A — top-left corner of image (0, 0)';
  const ptBHint = hasCal
    ? `Canvas calib point B (${Math.round(S.calibPts[1].x)}, ${Math.round(S.calibPts[1].y)})`
    : 'Point B — bottom-right corner of image';

  const wxA = hasCal ? S.calibPts[0].x : 0;
  const wyA = hasCal ? S.calibPts[0].y : 0;
  const wxB = hasCal ? S.calibPts[1].x : (S.imgW || 2000);
  const wyB = hasCal ? S.calibPts[1].y : (S.imgH || 1500);

  // Pre-fill from existing geoRef if set
  const prevA = S.geoRef?.a;
  const prevB = S.geoRef?.b;

  dlg = document.createElement('div');
  dlg.id = 'dlg-georef';
  dlg.style.cssText = `
    position:fixed;z-index:600;top:50%;left:50%;transform:translate(-50%,-50%);
    background:#fff;border:1px solid #DCDCDC;border-radius:8px;
    box-shadow:0 8px 32px rgba(0,0,0,0.22);padding:18px 20px;width:380px;
    font-family:var(--mono,'Inter',sans-serif);font-size:10px;`;
  dlg.innerHTML = `
    <div style="font-weight:700;font-size:12px;margin-bottom:6px;color:#111">&#127759; Geo-Reference Canvas</div>
    <p style="font-size:9px;color:#6B7280;margin-bottom:14px;line-height:1.6">
      Enter the real-world lat/lon for two known canvas points so KMZ coordinates
      can be projected onto the canvas. Use the same two points you calibrated the scale with,
      or any two identifiable locations visible on both the image and the KMZ.
    </p>

    <div style="background:#F8F8F8;border:1px solid #E5E7EB;border-radius:5px;padding:10px 12px;margin-bottom:10px">
      <div style="font-size:9px;font-weight:700;color:#374151;margin-bottom:6px">&#9312; ${ptAHint}</div>
      <div style="display:flex;gap:8px">
        <div style="flex:1">
          <div style="font-size:8px;color:#9CA3AF;margin-bottom:3px;text-transform:uppercase;letter-spacing:.06em">Latitude</div>
          <input id="georef-a-lat" type="number" step="0.000001" placeholder="e.g. 36.1540"
            value="${prevA ? prevA.lat : ''}"
            style="width:100%;font-size:10px;padding:4px 7px;border:1px solid #D1D5DB;border-radius:3px;outline:none;font-family:inherit">
        </div>
        <div style="flex:1">
          <div style="font-size:8px;color:#9CA3AF;margin-bottom:3px;text-transform:uppercase;letter-spacing:.06em">Longitude</div>
          <input id="georef-a-lon" type="number" step="0.000001" placeholder="e.g. -96.0100"
            value="${prevA ? prevA.lon : ''}"
            style="width:100%;font-size:10px;padding:4px 7px;border:1px solid #D1D5DB;border-radius:3px;outline:none;font-family:inherit">
        </div>
      </div>
    </div>

    <div style="background:#F8F8F8;border:1px solid #E5E7EB;border-radius:5px;padding:10px 12px;margin-bottom:16px">
      <div style="font-size:9px;font-weight:700;color:#374151;margin-bottom:6px">&#9313; ${ptBHint}</div>
      <div style="display:flex;gap:8px">
        <div style="flex:1">
          <div style="font-size:8px;color:#9CA3AF;margin-bottom:3px;text-transform:uppercase;letter-spacing:.06em">Latitude</div>
          <input id="georef-b-lat" type="number" step="0.000001" placeholder="e.g. 36.1440"
            value="${prevB ? prevB.lat : ''}"
            style="width:100%;font-size:10px;padding:4px 7px;border:1px solid #D1D5DB;border-radius:3px;outline:none;font-family:inherit">
        </div>
        <div style="flex:1">
          <div style="font-size:8px;color:#9CA3AF;margin-bottom:3px;text-transform:uppercase;letter-spacing:.06em">Longitude</div>
          <input id="georef-b-lon" type="number" step="0.000001" placeholder="e.g. -95.9950"
            value="${prevB ? prevB.lon : ''}"
            style="width:100%;font-size:10px;padding:4px 7px;border:1px solid #D1D5DB;border-radius:3px;outline:none;font-family:inherit">
        </div>
      </div>
    </div>

    <div style="font-size:8.5px;color:#9CA3AF;margin-bottom:12px;line-height:1.5">
      &#128161; Tip: open the KMZ in Google Earth, right-click a known point and copy coordinates.
      For best accuracy pick two points as far apart as possible.
    </div>

    <div style="display:flex;gap:8px">
      <button onclick="_confirmGeoRef(${wxA},${wyA},${wxB},${wyB})" 
        style="flex:1;padding:7px;background:#1A1A2E;color:#fff;border:none;border-radius:4px;
        cursor:pointer;font-size:10px;font-weight:600;font-family:inherit">
        &#10003; Set Reference &amp; Import
      </button>
      <button onclick="document.getElementById('dlg-georef').remove()"
        style="padding:7px 14px;background:#fff;border:1px solid #D1D5DB;border-radius:4px;
        cursor:pointer;font-size:10px;font-family:inherit">
        Cancel
      </button>
    </div>`;
  document.body.appendChild(dlg);
  // Store callback for confirm button
  dlg._callback = callback;
}

function _confirmGeoRef(wxA, wyA, wxB, wyB) {
  const aLat = parseFloat(document.getElementById('georef-a-lat').value);
  const aLon = parseFloat(document.getElementById('georef-a-lon').value);
  const bLat = parseFloat(document.getElementById('georef-b-lat').value);
  const bLon = parseFloat(document.getElementById('georef-b-lon').value);

  if ([aLat, aLon, bLat, bLon].some(isNaN)) {
    alert('Please enter valid lat/lon for both reference points.');
    return;
  }
  if (aLat === bLat && aLon === bLon) {
    alert('The two reference points must be different locations.');
    return;
  }

  S.geoRef = {
    a: { lat: aLat, lon: aLon, wx: wxA, wy: wyA },
    b: { lat: bLat, lon: bLon, wx: wxB, wy: wyB },
  };

  const dlg = document.getElementById('dlg-georef');
  const cb = dlg?._callback;
  if (dlg) dlg.remove();
  if (cb) cb();
}

