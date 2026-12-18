import type {
  CesspoolRecord,
  ClusterCostBreakdown,
  ClusterStrategy,
  ClusterZone,
  CollectionTech,
  OptimizationSummary,
  OptimizerConfig,
  ParcelFeasibility,
} from '../types/cesspool';
import {
  ANNUAL_OM_ATU,
  ANNUAL_OM_CONVENTIONAL_SEPTIC,
  BASE_ROUTING_TORTUOSITY_FACTOR,
  CLUSTER_SMA_PERMIT_ALLOWANCE,
  DECENTRALIZED_PLANT_FIXED_COST,
  DECENTRALIZED_PLANT_PER_HOME_COST,
  DEFAULT_REAL_DISCOUNT_RATE,
  ENGINEERING_CONTINGENCY_MULTIPLIER,
  GRAVITY_HOOKUP_COST_PER_HOME,
  GRAVITY_PIPE_UNIT_COST_PER_M,
  LIFECYCLE_HORIZON_YEARS,
  SEWER_TIEIN_FIXED_COST,
  SEWER_TIEIN_PER_HOME_FEE,
  SEWER_TRUNK_MIN_LENGTH_M,
  SEWER_TRUNK_TORTUOSITY_FACTOR,
  SEWER_TRUNK_UNIT_COST_PER_M,
  STEP_HOOKUP_COST_PER_HOME,
  STEP_PIPE_UNIT_COST_PER_M,
  countyFromTmk,
} from './costConstants';
import {
  evaluateSingleClusterRobustness,
  getStandaloneReplacementPv,
} from './sensitivity';

const DEG_LAT_METERS = 111320;
const COS_OAHU_LAT = Math.cos((21.41 * Math.PI) / 180);
const DEG_LON_METERS = DEG_LAT_METERS * COS_OAHU_LAT;

export function fastDistanceMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dx = (lon2 - lon1) * DEG_LON_METERS;
  const dy = (lat2 - lat1) * DEG_LAT_METERS;
  return Math.hypot(dx, dy);
}

/**
 * Andrew's Monotone Chain convex hull over [lon, lat] points,
 * padded outward slightly (~30m) so cluster boundaries read cleanly on the map.
 */
function buildBufferedHull(points: [number, number][]): [number, number][] {
  if (points.length === 0) return [];
  const uniq = points
    .slice()
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  let hull: [number, number][];
  if (uniq.length <= 2) {
    hull = uniq;
  } else {
    const lower: [number, number][] = [];
    for (const p of uniq) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper: [number, number][] = [];
    for (let i = uniq.length - 1; i >= 0; i--) {
      const p = uniq[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    hull = lower.concat(upper);
  }

  const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p[1], 0) / hull.length;
  const padLon = 30 / DEG_LON_METERS;
  const padLat = 30 / DEG_LAT_METERS;

  const padded: [number, number][] = hull.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * padLon, y + (dy / len) * padLat];
  });

  if (padded.length > 0) {
    padded.push([padded[0][0], padded[0][1]]);
  }
  return padded;
}

/**
 * Prim's Minimum Spanning Tree over cluster cesspools to estimate
 * realistic street/easement collection pipe network length.
 */
function computeMst(members: CesspoolRecord[]): {
  lengthM: number;
  maxEdgeM: number;
  edges: [[number, number], [number, number]][];
  indexedEdges: Array<[number, number, number]>;
} {
  const n = members.length;
  if (n <= 1) return { lengthM: 0, maxEdgeM: 0, edges: [], indexedEdges: [] };

  const inTree = new Uint8Array(n);
  const minDist = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  minDist[0] = 0;

  let totalLength = 0;
  let maxEdgeM = 0;
  const mstEdges: [[number, number], [number, number]][] = [];
  const indexedEdges: Array<[number, number, number]> = [];

  for (let step = 0; step < n; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!inTree[i] && minDist[i] < best) {
        best = minDist[i];
        u = i;
      }
    }
    if (u === -1) break;
    inTree[u] = 1;

    if (parent[u] !== -1) {
      totalLength += best;
      if (best > maxEdgeM) maxEdgeM = best;
      const p = members[parent[u]];
      const c = members[u];
      mstEdges.push([
        [p.lon, p.lat],
        [c.lon, c.lat],
      ]);
      indexedEdges.push([parent[u], u, best]);
    }

    for (let v = 0; v < n; v++) {
      if (!inTree[v]) {
        const d = fastDistanceMeters(members[u].lon, members[u].lat, members[v].lon, members[v].lat);
        if (d < minDist[v]) {
          minDist[v] = d;
          parent[v] = u;
        }
      }
    }
  }

  // Real street/easement routing is modeled via shared BASE_ROUTING_TORTUOSITY_FACTOR (1.22x Euclidean MST)
  return {
    lengthM: Math.round(totalLength * BASE_ROUTING_TORTUOSITY_FACTOR),
    maxEdgeM: Math.round(maxEdgeM * 10) / 10,
    edges: mstEdges,
    indexedEdges,
  };
}

/**
 * Connectivity-preserving MST edge-cut partitioning.
 *
 * Because `members` is already a connected component under `maxSpacingMeters`,
 * every edge in its Euclidean MST has length <= maxSpacingMeters. Repeatedly
 * cutting the most-balanced tree edge (preferring cuts where both sides satisfy
 * `minSize`, breaking ties by longest edge) guarantees that every emitted
 * sub-cluster remains strictly connected with max MST edge <= maxSpacingMeters.
 */
function splitOversizedComponent(
  members: CesspoolRecord[],
  maxSize: number,
  minSize: number
): CesspoolRecord[][] {
  if (members.length <= maxSize) return [members];

  const n = members.length;
  const { indexedEdges } = computeMst(members);
  const adj: Array<Array<{ to: number; dist: number }>> = Array.from({ length: n }, () => []);
  for (const [u, v, dist] of indexedEdges) {
    adj[u].push({ to: v, dist });
    adj[v].push({ to: u, dist });
  }

  const results: CesspoolRecord[][] = [];
  const queue: number[][] = [Array.from({ length: n }, (_, i) => i)];

  while (queue.length > 0) {
    const nodes = queue.pop()!;
    if (nodes.length < minSize) continue;
    if (nodes.length <= maxSize) {
      results.push(nodes.map((i) => members[i]));
      continue;
    }

    const inSub = new Set<number>(nodes);
    const root = nodes[0];
    const order: number[] = [root];
    const parent = new Map<number, number>([[root, -1]]);
    const parentDist = new Map<number, number>();

    for (let idx = 0; idx < order.length; idx++) {
      const u = order[idx];
      for (const e of adj[u]) {
        if (!inSub.has(e.to) || parent.has(e.to)) continue;
        parent.set(e.to, u);
        parentDist.set(e.to, e.dist);
        order.push(e.to);
      }
    }

    const subSize = new Map<number, number>();
    for (let idx = order.length - 1; idx >= 0; idx--) {
      const u = order[idx];
      let sz = 1;
      for (const e of adj[u]) {
        if (parent.get(e.to) === u) {
          sz += subSize.get(e.to) ?? 0;
        }
      }
      subSize.set(u, sz);
    }

    let bestCutNode = -1;
    let bestBothValid = false;
    let bestMinSide = -1;
    let bestEdgeDist = -1;
    const total = order.length;

    for (let idx = 1; idx < order.length; idx++) {
      const u = order[idx];
      const s1 = subSize.get(u) ?? 1;
      const s2 = total - s1;
      const minSide = Math.min(s1, s2);
      const bothValid = minSide >= minSize;
      const edgeDist = parentDist.get(u) ?? 0;

      const better =
        bestCutNode === -1 ||
        (bothValid && !bestBothValid) ||
        (bothValid === bestBothValid &&
          (minSide > bestMinSide || (minSide === bestMinSide && edgeDist > bestEdgeDist)));

      if (better) {
        bestCutNode = u;
        bestBothValid = bothValid;
        bestMinSide = minSide;
        bestEdgeDist = edgeDist;
      }
    }

    if (bestCutNode === -1) {
      results.push(nodes.map((i) => members[i]));
      continue;
    }

    // Collect subtree rooted at bestCutNode
    const partA: number[] = [bestCutNode];
    const partASet = new Set<number>([bestCutNode]);
    for (let idx = 0; idx < partA.length; idx++) {
      const u = partA[idx];
      for (const e of adj[u]) {
        if (parent.get(e.to) === u && !partASet.has(e.to)) {
          partASet.add(e.to);
          partA.push(e.to);
        }
      }
    }
    const partB = order.filter((u) => !partASet.has(u));

    if (partA.length >= minSize) queue.push(partA);
    if (partB.length >= minSize) queue.push(partB);
  }

  return results;
}

/**
 * Spatial graph optimizer that groups Hawaiʻi cesspools by Ahupuaʻa into ranked
 * neighborhood cluster wastewater systems and real county sewer main extensions.
 */
export function runClusterOptimization(
  cesspools: CesspoolRecord[],
  feasibilityById: Map<string, ParcelFeasibility>,
  config: OptimizerConfig
): OptimizationSummary {
  // 1. Filter candidate cesspools (by priority & Ahupuaʻa)
  const candidates = cesspools.filter((cp) => {
    if (config.priorityFilter === 'p1' && cp.priorityLevel !== 1) return false;
    if (config.priorityFilter === 'p1_p2' && cp.priorityLevel === 3) return false;
    if (config.townFilter !== 'ALL' && cp.ahupuaa !== config.townFilter && cp.town !== config.townFilter) {
      return false;
    }
    return true;
  });

  // 2. Spatial grid hash for fast O(N) neighbor graph construction
  const cellLat = Math.max(config.maxSpacingMeters, 30) / DEG_LAT_METERS;
  const cellLon = Math.max(config.maxSpacingMeters, 30) / DEG_LON_METERS;
  const grid = new Map<string, number[]>();

  for (let i = 0; i < candidates.length; i++) {
    const gx = Math.floor(candidates[i].lon / cellLon);
    const gy = Math.floor(candidates[i].lat / cellLat);
    const key = `${gx}:${gy}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(i);
  }

  const parent = Int32Array.from({ length: candidates.length }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i];
    const gx = Math.floor(a.lon / cellLon);
    const gy = Math.floor(a.lat / cellLat);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const neighbors = grid.get(`${gx + dx}:${gy + dy}`);
        if (!neighbors) continue;
        for (const j of neighbors) {
          if (j <= i) continue;
          const b = candidates[j];
          if (a.town !== b.town) continue;
          if (fastDistanceMeters(a.lon, a.lat, b.lon, b.lat) <= config.maxSpacingMeters) {
            union(i, j);
          }
        }
      }
    }
  }

  const compMap = new Map<number, CesspoolRecord[]>();
  for (let i = 0; i < candidates.length; i++) {
    const root = find(i);
    let arr = compMap.get(root);
    if (!arr) {
      arr = [];
      compMap.set(root, arr);
    }
    arr.push(candidates[i]);
  }

  const rawClusters: CesspoolRecord[][] = [];
  for (const members of compMap.values()) {
    if (members.length < config.minClusterSize) continue;
    const parts = splitOversizedComponent(members, config.maxClusterSize, config.minClusterSize);
    for (const part of parts) {
      if (part.length >= config.minClusterSize) {
        rawClusters.push(part);
      }
    }
  }

  // 3. Evaluate engineering, real sewer-main tie-in cost, and reef impact for each cluster
  const ahuCounter = new Map<string, number>();
  const preliminary: Omit<ClusterZone, 'id' | 'rank' | 'name'>[] = [];

  for (const members of rawClusters) {
    const town = members[0].town;
    // Majority Ahupuaʻa for cluster label
    const ahuFreq = new Map<string, number>();
    for (const m of members) {
      const a = m.ahupuaa || m.town;
      ahuFreq.set(a, (ahuFreq.get(a) || 0) + 1);
    }
    const ahupuaa = [...ahuFreq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || town;
    const count = members.length;

    let p1 = 0, p2 = 0, p3 = 0;
    let tightLots = 0;
    let noFeasibleStandaloneCount = 0;
    let feasibleStandaloneIndividualCost = 0;
    let hypotheticalInfeasibleAtuCost = 0;
    const uniqueTmksInCluster = new Set<string>();
    let slrCount = 0;
    let smaCount = 0;
    let uicAboveCount = 0;
    let sfhaCount = 0;
    let sumLon = 0, sumLat = 0;
    let sumCoast = 0, coastSamples = 0;
    let minElev = Infinity, maxElev = -Infinity;
    let minSewerMainM = Infinity;
    let nearestSewerDia: number | null = null;
    let minWwtp = Infinity;
    let nearestWwtpName: string | null = null;
    let individualTotal = 0;
    let individualLowTotal = 0;
    let individualHighTotal = 0;
    let individualConvMidTotal = 0;
    let individualNonSewerAnnualOmTotal = 0;
    let individualDirectSewerCount = 0;
    let individualReplacementPv3Total = 0;
    let totalEffluentGpd = 0;
    let totalAnnualNitrogenKg = 0;

    for (const m of members) {
      if (m.tmk) uniqueTmksInCluster.add(m.tmk);
      if (m.priorityLevel === 1) p1++;
      else if (m.priorityLevel === 2) p2++;
      else p3++;

      const feas = feasibilityById.get(m.id);
      if (feas) {
        if (feas.requiresEngineeredOrOffsite) tightLots++;
        if (feas.noFeasibleStandalone) {
          noFeasibleStandaloneCount++;
          hypotheticalInfeasibleAtuCost += feas.recommendedIndividual.costMid;
        } else {
          feasibleStandaloneIndividualCost += feas.recommendedIndividual.costMid;
        }
        individualTotal += feas.recommendedIndividual.costMid;
        individualLowTotal += feas.recommendedIndividual.costLow;
        individualHighTotal += feas.recommendedIndividual.costHigh;
        if (feas.recommendedIndividual.type === 'sewer_extension') {
          individualDirectSewerCount++;
        } else {
          individualNonSewerAnnualOmTotal += feas.recommendedIndividual.annualOmCost;
        }
        individualReplacementPv3Total += getStandaloneReplacementPv(
          feas.recommendedIndividual.type,
          DEFAULT_REAL_DISCOUNT_RATE,
          'mid',
          LIFECYCLE_HORIZON_YEARS
        );
        const convOpt = feas.options.find((o) => o.type === 'conventional_septic');
        individualConvMidTotal += convOpt ? convOpt.costMid : 30500;
        totalAnnualNitrogenKg += feas.annualNitrogenKg;
      } else {
        individualTotal += 38000;
        individualLowTotal += 31000;
        individualHighTotal += 45000;
        individualConvMidTotal += 30500;
        individualNonSewerAnnualOmTotal += ANNUAL_OM_ATU;
        individualReplacementPv3Total += getStandaloneReplacementPv(
          'atu',
          DEFAULT_REAL_DISCOUNT_RATE,
          'mid',
          LIFECYCLE_HORIZON_YEARS
        );
        totalAnnualNitrogenKg += (m.nitrogenKgDay || 0.14) * 365;
      }

      if (m.inSlr2030 || m.inSlr2050) slrCount++;
      if (m.inSma) smaCount++;
      if (m.aboveUicLine) uicAboveCount++;
      if (m.inSfha) sfhaCount++;
      sumLon += m.lon;
      sumLat += m.lat;
      if (m.distCoastM != null) {
        sumCoast += m.distCoastM;
        coastSamples++;
      }
      if (m.elevationM != null) {
        if (m.elevationM < minElev) minElev = m.elevationM;
        if (m.elevationM > maxElev) maxElev = m.elevationM;
      }
      if (m.nearestSewerMainM != null && m.nearestSewerMainM < minSewerMainM) {
        minSewerMainM = m.nearestSewerMainM;
        nearestSewerDia = m.nearestSewerDiameterIn;
      }
      if (m.nearestWwtpM != null && m.nearestWwtpM < minWwtp) {
        minWwtp = m.nearestWwtpM;
        nearestWwtpName = m.nearestWwtpName;
      }
      totalEffluentGpd += m.effluentGpd || 600;
    }

    const centroid: [number, number] = [sumLon / count, sumLat / count];
    const avgDistCoastM = coastSamples > 0 ? Math.round(sumCoast / coastSamples) : 999;
    const elevationRangeM =
      Number.isFinite(minElev) && Number.isFinite(maxElev)
        ? Math.round((maxElev - minElev) * 10) / 10
        : 0;

    // Collection pipe network via MST
    const { lengthM: mstPipeLengthM, maxEdgeM: maxMstEdgeM, edges: mstEdges } = computeMst(members);

    // Recommend Gravity vs Low-Pressure STEP
    const collectionTech: CollectionTech =
      elevationRangeM >= 3.5 && elevationRangeM <= 28 && slrCount === 0 && sfhaCount === 0
        ? 'gravity_sewer'
        : 'low_pressure_step';

    // Real Sewer Main Extension vs Decentralized Cluster Plant
    // Uses exact sewer-main distance when available (Oʻahu, Maui, Hawaiʻi County), else WWTP proximity fallback
    const hasRealSewerWithinReach = Number.isFinite(minSewerMainM) && minSewerMainM <= 450;
    const hasWwtpFallback =
      !Number.isFinite(minSewerMainM) && Number.isFinite(minWwtp) && minWwtp <= 1600 && count >= 14;
    const strategy: ClusterStrategy =
      hasRealSewerWithinReach || hasWwtpFallback ? 'sewer_extension' : 'decentralized_cluster';

    const pipeUnitCostPerM =
      collectionTech === 'low_pressure_step' ? STEP_PIPE_UNIT_COST_PER_M : GRAVITY_PIPE_UNIT_COST_PER_M;
    const collectionPipeCost = mstPipeLengthM * pipeUnitCostPerM;
    const perHomeHookup =
      collectionTech === 'low_pressure_step' ? STEP_HOOKUP_COST_PER_HOME : GRAVITY_HOOKUP_COST_PER_HOME;
    const hookupsCost = count * perHomeHookup;
    const smaAllowanceCost = smaCount > 0 ? CLUSTER_SMA_PERMIT_ALLOWANCE : 0;

    let trunkExtensionCost = 0;
    let treatmentOrTieInFixedCost = 0;
    if (strategy === 'sewer_extension') {
      const trunkMeters = Number.isFinite(minSewerMainM)
        ? Math.max(SEWER_TRUNK_MIN_LENGTH_M, Math.round(minSewerMainM * SEWER_TRUNK_TORTUOSITY_FACTOR))
        : Math.min(Math.round(minWwtp * 0.45), 750);
      trunkExtensionCost = trunkMeters * SEWER_TRUNK_UNIT_COST_PER_M;
      treatmentOrTieInFixedCost = SEWER_TIEIN_FIXED_COST + count * SEWER_TIEIN_PER_HOME_FEE;
    } else {
      // Decentralized neighborhood MBR / advanced media treatment plant
      treatmentOrTieInFixedCost =
        DECENTRALIZED_PLANT_FIXED_COST + count * DECENTRALIZED_PLANT_PER_HOME_COST;
    }

    const costBreakdown: ClusterCostBreakdown = {
      collectionPipeCost,
      hookupsCost,
      trunkExtensionCost,
      treatmentOrTieInFixedCost,
      smaAllowanceCost,
      engineeringMultiplier: ENGINEERING_CONTINGENCY_MULTIPLIER,
    };

    const clusterTotalCost = Math.round(
      (collectionPipeCost +
        hookupsCost +
        trunkExtensionCost +
        treatmentOrTieInFixedCost +
        smaAllowanceCost) *
        ENGINEERING_CONTINGENCY_MULTIPLIER
    );

    const clusterCounty = countyFromTmk(members[0].tmk);
    const { robustnessTier, savingScenarioIds, lifecycleSavings3PctUsd } =
      evaluateSingleClusterRobustness({
        breakdown: costBreakdown,
        strategy,
        collectionTech,
        county: clusterCounty,
        parcelCount: count,
        standaloneLowUsd: individualLowTotal,
        standaloneMidUsd: individualTotal,
        standaloneHighUsd: individualHighTotal,
        standaloneConvMidUsd: individualConvMidTotal,
        standaloneNonSewerAnnualOmUsd:
          individualNonSewerAnnualOmTotal ||
          (count - individualDirectSewerCount) * ANNUAL_OM_CONVENTIONAL_SEPTIC,
        standaloneDirectSewerCount: individualDirectSewerCount,
        standaloneReplacementPv3Usd: individualReplacementPv3Total,
      });

    const totalSavings = individualTotal - clusterTotalCost;
    const costPerParcelCluster = Math.round(clusterTotalCost / count);
    const costPerParcelIndividual = Math.round(individualTotal / count);
    const savingsPerParcel = Math.round(totalSavings / count);
    const savingsPct = individualTotal > 0 ? Math.round((totalSavings / individualTotal) * 100) : 0;

    const removalRate = strategy === 'sewer_extension' ? 0.9 : 0.82;
    const annualNitrogenKgDiverted = Math.round(totalAnnualNitrogenKg * removalRate);
    const costPerKgNitrogen10Yr =
      annualNitrogenKgDiverted > 0
        ? Math.round(clusterTotalCost / (annualNitrogenKgDiverted * 10))
        : 999;

    /**
     * Multi-criteria Planner ROI Score (0–100), intentionally decoupled from
     * stress-scenario definitions so changing sensitivity parameters does not
     * perturb base rankings (robustnessTier is exposed as an orthogonal filter):
     * - Base capital savings % : up to 24 pts
     * - Urgency (P1/SLR/UIC)   : up to 37 pts (22 P1 + 11 SLR + 4 Above-UIC)
     * - Tight-lot HAR unlock   : up to 13 pts
     * - 10-yr $/kg N efficiency: up to 16 pts
     * - Project scale          : up to 10 pts
     * - Sewer proximity bonus  : +3 pts (≤120 m)
     */
    const p1Share = p1 / count;
    const tightShare = tightLots / count;
    const slrShare = slrCount / count;
    const savingsScore = Math.max(0, Math.min(24, (savingsPct + 5) * 0.46));
    const urgencyScore = p1Share * 22 + slrShare * 11 + (uicAboveCount / count) * 4;
    const unlockScore = tightShare * 13;
    const efficiencyScore = Math.max(0, Math.min(16, 20 - costPerKgNitrogen10Yr / 8));
    const scaleScore = Math.min(10, Math.log2(Math.max(2, count)) * 1.8);
    const sewerBonus = strategy === 'sewer_extension' && minSewerMainM <= 120 ? 3 : 0;
    const roiScore = Math.max(
      12,
      Math.min(
        98,
        Math.round(
          savingsScore +
            urgencyScore +
            unlockScore +
            efficiencyScore +
            scaleScore +
            sewerBonus
        )
      )
    );

    const rationale: string[] = [];
    if (strategy === 'sewer_extension' && Number.isFinite(minSewerMainM)) {
      const diaText = nearestSewerDia ? `${nearestSewerDia}″ ` : '';
      rationale.push(
        `Just ${Math.round(minSewerMainM)} m (${Math.round(minSewerMainM * 3.28084)} ft) from an active ${diaText}county sewer main—strong tie-in candidate.`
      );
    }
    if (savingsPct > 0) {
      rationale.push(
        `Saves ~${savingsPct}% ($${savingsPerParcel.toLocaleString()}/home) vs. individual upgrades.`
      );
    } else {
      rationale.push(
        'Comparable upfront cost to individual upgrades, with substantially higher nitrogen removal.'
      );
    }
    if (tightLots > 0) {
      rationale.push(
        `Unlocks ${tightLots} constrained lot${tightLots === 1 ? '' : 's'} where conventional septic fails HAR 11-62.`
      );
    }
    if (uicAboveCount > 0) {
      rationale.push(
        `Protects drinking-water aquifer: ${uicAboveCount} parcel${uicAboveCount === 1 ? '' : 's'} sit above the DOH UIC Line.`
      );
    }
    if (slrCount > 0 || sfhaCount > 0) {
      rationale.push(
        `Moves disposal off-lot for ${slrCount} SLR-exposed and ${sfhaCount} FEMA flood-zone parcels.`
      );
    }

    preliminary.push({
      town,
      ahupuaa,
      strategy,
      collectionTech,
      parcelIds: members.map((m) => m.id),
      parcelCount: count,
      uniqueParcelCount: uniqueTmksInCluster.size || count,
      noFeasibleStandaloneCount,
      feasibleStandaloneCount: count - noFeasibleStandaloneCount,
      feasibleStandaloneIndividualCost,
      hypotheticalInfeasibleAtuCost,
      priority1Count: p1,
      priority2Count: p2,
      priority3Count: p3,
      tightLotsUnlocked: tightLots,
      slrExposedCount: slrCount,
      smaParcelCount: smaCount,
      uicAboveCount,
      sfhaCount,
      centroid,
      hull: buildBufferedHull(members.map((m) => [m.lon, m.lat])),
      mstEdges,
      mstPipeLengthM,
      maxMstEdgeM,
      avgDistCoastM,
      minNearestSewerMainM: Number.isFinite(minSewerMainM) ? Math.round(minSewerMainM) : null,
      nearestSewerDiameterIn: nearestSewerDia,
      minNearestWwtpM: Number.isFinite(minWwtp) ? minWwtp : null,
      nearestWwtpName,
      elevationRangeM,
      individualTotalCost: individualTotal,
      clusterTotalCost,
      costBreakdown,
      costPerParcelCluster,
      costPerParcelIndividual,
      totalSavings,
      savingsPerParcel,
      savingsPct,
      lifecycleSavings3PctUsd,
      robustnessTier,
      savingScenarioIds,
      totalEffluentGpd: Math.round(totalEffluentGpd),
      annualNitrogenKgDiverted,
      costPerKgNitrogen10Yr,
      roiScore,
      rationale,
    });
  }

  preliminary.sort((a, b) => b.roiScore - a.roiScore || b.parcelCount - a.parcelCount);

  const clusters: ClusterZone[] = preliminary.map((c, idx) => {
    const num = (ahuCounter.get(c.ahupuaa) || 0) + 1;
    ahuCounter.set(c.ahupuaa, num);
    const labelSuffix = String.fromCharCode(64 + ((num - 1) % 26) + 1);
    return {
      ...c,
      id: `CL-${idx + 1}`,
      rank: idx + 1,
      name: `${c.ahupuaa} Cluster ${labelSuffix}`,
    };
  });

  const parcelToClusterId = new Map<string, string>();
  let clusteredParcels = 0;
  let totalIndividualCostAllClusters = 0;
  let totalClusterCostAllClusters = 0;
  let totalAnnualNitrogenDivertedKg = 0;

  const budgetDollars = config.targetBudgetMillions * 1_000_000;
  let spent = 0;
  let fundedClustersUnderBudget = 0;
  let fundedParcelsUnderBudget = 0;
  let fundedNitrogenDivertedKg = 0;

  for (const cl of clusters) {
    clusteredParcels += cl.parcelCount;
    totalIndividualCostAllClusters += cl.individualTotalCost;
    totalClusterCostAllClusters += cl.clusterTotalCost;
    totalAnnualNitrogenDivertedKg += cl.annualNitrogenKgDiverted;
    for (const pid of cl.parcelIds) {
      parcelToClusterId.set(pid, cl.id);
    }
    if (spent + cl.clusterTotalCost <= budgetDollars) {
      spent += cl.clusterTotalCost;
      fundedClustersUnderBudget++;
      fundedParcelsUnderBudget += cl.parcelCount;
      fundedNitrogenDivertedKg += cl.annualNitrogenKgDiverted;
    }
  }

  return {
    config,
    consideredParcels: candidates.length,
    clusteredParcels,
    individualOnlyParcels: candidates.length - clusteredParcels,
    clusterCount: clusters.length,
    clusters,
    parcelToClusterId,
    totalIndividualCostAllClusters,
    totalClusterCostAllClusters,
    totalSavingsAllClusters: totalIndividualCostAllClusters - totalClusterCostAllClusters,
    totalAnnualNitrogenDivertedKg,
    fundedClustersUnderBudget,
    fundedParcelsUnderBudget,
    fundedNitrogenDivertedKg,
  };
}
