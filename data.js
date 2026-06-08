const STORAGE_KEY = "island_restoration_data_v1";
const UI_STATE_KEY = "island_restoration_ui_state_v1";
const FAVORITE_VIEWS_KEY = "island_restoration_favorite_views_v1";

const TARGET_THRESHOLDS = {
  survivalRate: 85,
  sandProgress: 70,
  touristCapacity: 80,
};

const THEMES = [
  { id: "shoreline", label: "岸线修复", color: "#00e5cc" },
  { id: "vegetation", label: "植被恢复", color: "#66bb6a" },
  { id: "tourism", label: "文旅产业", color: "#ffb74d" },
  { id: "greenenergy", label: "绿色能源", color: "#ab47bc" },
];

const STAGE_NAMES = [
  "前期勘测设计",
  "岸线地形整治",
  "沙滩补砂工程",
  "生态护岸施工",
  "植被种植工程",
  "监测系统布设",
  "竣工验收交付",
];

const SHORELINE_NAMES = [
  "下大陈南沙滩岸段",
  "上大陈乌沙头岸段",
  "甲午岩黄金岸段",
  "浪通门砾石岸段",
  "帽羽沙滩修复区",
  "高梨头滨海湿地",
  "屏风山海岸带",
  "大龙岭生态廊道",
  "凤尾山观景岸线",
  "象头岙亲水岸段",
];

const SITE_NAMES = [
  "甲午岩景区",
  "一江山岛纪念馆",
  "浪通门灯塔",
  "乌沙头海滨浴场",
  "凤尾山观景台",
  "下大陈渔港",
  "帽羽沙度假区",
  "屏风山炮台",
  "大陈岛青年志愿垦荒纪念馆",
  "黄鱼养殖基地",
];

const AREA_NAMES = [
  "甲午岩片区",
  "下大陈片区",
  "上大陈片区",
  "凤尾山片区",
  "浪通门片区",
];

const EFFECT_LEVELS = ["excellent", "good", "normal", "poor"];
const EFFECT_TEXT = {
  excellent: "优",
  good: "良",
  normal: "一般",
  poor: "待改善",
};

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function pickN(arr, n) {
  const copy = [...arr];
  const result = [];
  for (let i = 0; i < n && copy.length > 0; i++) {
    const idx = randInt(0, copy.length - 1);
    result.push(copy.splice(idx, 1)[0]);
  }
  return result;
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatMonth(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function generateMonthList(years) {
  const months = years * 12;
  const list = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push(formatMonth(d));
  }
  return list;
}

function getEffectFromScore(score) {
  if (score >= 85) return "excellent";
  if (score >= 70) return "good";
  if (score >= 55) return "normal";
  return "poor";
}

function generateShorelineMonthly(months, startIdx, baseScore) {
  const series = [];
  let survival = baseScore * 0.4;
  let sandProgress = rand(5, 20);
  for (let i = 0; i < months; i++) {
    const isStarted = i >= startIdx;
    if (isStarted) {
      survival = Math.min(
        99,
        survival + rand(0.8, 2.8) + (Math.random() < 0.08 ? -rand(1, 3) : 0),
      );
      sandProgress = Math.min(100, sandProgress + rand(1.5, 4.5));
    }
    const effectScore = survival * 0.5 + sandProgress * 0.3 + rand(5, 15);
    series.push({
      survivalRate: parseFloat(survival.toFixed(1)),
      sandProgress: parseFloat(sandProgress.toFixed(1)),
      effectScore: parseFloat(
        Math.min(99, Math.max(30, effectScore)).toFixed(1),
      ),
      effect: getEffectFromScore(Math.min(99, Math.max(30, effectScore))),
    });
  }
  return series;
}

function generateAreaMonthly(months) {
  const series = [];
  for (let i = 0; i < months; i++) {
    series.push({
      capacityUsage: parseFloat(rand(35, 95).toFixed(1)),
    });
  }
  return series;
}

function generateStages(startDate) {
  const stageCount = randInt(4, 6);
  const stages = [];
  let curDate = new Date(startDate);
  for (let i = 0; i < stageCount; i++) {
    const durationDays = randInt(25, 65);
    const startStage = new Date(curDate);
    curDate = new Date(curDate.getTime() + durationDays * 86400000);
    const endStage = new Date(curDate);
    const progress = i < stageCount - 1 ? 100 : parseFloat(rand(30, 98).toFixed(1));
    stages.push({
      id: "stage_" + i,
      name: STAGE_NAMES[Math.min(i, STAGE_NAMES.length - 1)],
      startDate: formatDate(startStage),
      endDate: formatDate(endStage),
      progress: progress,
      status: progress >= 100 ? "done" : progress >= 50 ? "doing" : "pending",
      contractor: pick([
        "大陈岛建设集团",
        "台州市海洋工程公司",
        "浙江围海建设",
        "东海基础工程有限公司",
      ]),
      engineer: pick([
        "浙江省海洋科学院",
        "中交上海航道局",
        "东海海洋工程研究院",
      ]),
      description: [
        "采用生态修复技术，最大程度保护原有海洋生态环境",
        "严格按照国家海洋工程施工规范执行",
        "引入国际先进的岸线整治工艺",
        "结合本地海洋环境特点定制化施工方案",
      ][randInt(0, 3)],
    });
  }
  return stages;
}

function generateSandBatches(startDate, totalVolume) {
  const batchCount = randInt(3, 7);
  const batches = [];
  let remainingVolume = totalVolume;
  let curDate = new Date(startDate);
  curDate = new Date(curDate.getTime() + randInt(10, 30) * 86400000);
  for (let i = 0; i < batchCount; i++) {
    const isLast = i === batchCount - 1;
    const volume = isLast
      ? parseFloat(remainingVolume.toFixed(2))
      : parseFloat(rand(totalVolume * 0.1, totalVolume * 0.3).toFixed(2));
    remainingVolume -= volume;
    const shipDate = new Date(curDate);
    curDate = new Date(curDate.getTime() + randInt(5, 15) * 86400000);
    batches.push({
      id: "batch_" + i,
      batchNo: `第${i + 1}批次`,
      shipDate: formatDate(shipDate),
      volume: volume,
      vessel: pick([
        "浙海工001号",
        "东海疏浚18号",
        "远洋砂驳206",
        "台航挖砂03",
        "大陈运砂07",
      ]),
      source: pick([
        "台州湾指定采砂区",
        "东海深海取砂点A",
        "温州近海采砂许可区",
        "外海合规采砂点B",
      ]),
      quality: pick(["一级", "一级", "一级", "二级"]),
      grainSize: parseFloat(rand(0.2, 0.8).toFixed(2)),
    });
  }
  return batches;
}

function assignAreaToShoreline(idx) {
  const areaIdxs = [0, 1, 0, 4, 1, 2, 3, 2, 3, 1];
  return "area_" + areaIdxs[idx % areaIdxs.length];
}

function assignThemesToShoreline(idx) {
  const themeSets = [
    ["shoreline", "vegetation"],
    ["shoreline", "tourism"],
    ["shoreline", "vegetation", "tourism"],
    ["shoreline"],
    ["shoreline", "tourism"],
    ["vegetation", "tourism"],
    ["shoreline", "vegetation", "greenenergy"],
    ["vegetation", "tourism"],
    ["tourism", "greenenergy"],
    ["shoreline", "tourism"],
  ];
  return themeSets[idx % themeSets.length];
}

function generateShorelines(months) {
  const shorelines = [];
  for (let i = 0; i < SHORELINE_NAMES.length; i++) {
    const length = rand(0.8, 3.2);
    const angle = (i / SHORELINE_NAMES.length) * Math.PI * 2 + rand(-0.2, 0.2);
    const radius = rand(0.28, 0.42);
    const cx = 0.5 + Math.cos(angle) * radius;
    const cy = 0.5 + Math.sin(angle) * radius * 0.75;
    const baseScore = rand(60, 95);
    const startIdx = randInt(0, Math.floor(months * 0.5));
    const monthly = generateShorelineMonthly(months, startIdx, baseScore);
    const latest = monthly[monthly.length - 1];
    const sandVolume = rand(2, 18);
    const startDate = new Date(2023, randInt(0, 8), randInt(1, 28));
    const stages = generateStages(startDate);
    const sandBatches = generateSandBatches(startDate, sandVolume);
    const timeline = [];
    let curDate = new Date(startDate);
    stages.forEach((st) => {
      timeline.push({
        date: st.startDate,
        event: st.name + "启动",
      });
      if (st.progress >= 100) {
        timeline.push({
          date: st.endDate,
          event: st.name + "完成",
        });
      }
    });

    shorelines.push({
      id: "sl_" + i,
      name: SHORELINE_NAMES[i],
      areaId: assignAreaToShoreline(i),
      themes: assignThemesToShoreline(i),
      length: parseFloat(length.toFixed(2)),
      sandVolume: parseFloat(sandVolume.toFixed(1)),
      effect: latest.effect,
      effectScore: latest.effectScore,
      vegetationCoverage: latest.survivalRate,
      investment: randInt(800, 3500),
      startDate: formatDate(startDate),
      timeline: timeline,
      stages: stages,
      sandBatches: sandBatches,
      engineer: pick([
        "浙江省海洋科学院",
        "中交上海航道局",
        "东海海洋工程研究院",
      ]),
      contractor: pick([
        "大陈岛建设集团",
        "台州市海洋工程公司",
        "浙江围海建设",
      ]),
      cx: cx,
      cy: cy,
      points: generateShorelinePoints(cx, cy),
      monthly: monthly,
    });
  }
  return shorelines;
}

function generateShorelinePoints(cx, cy) {
  const points = [];
  const n = randInt(6, 10);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const offset = rand(-0.015, 0.015);
    const angle = (i / n) * Math.PI * 2;
    const r = 0.04 + offset;
    points.push([
      (cx + Math.cos(angle) * r) * 100,
      (cy + Math.sin(angle) * r * 0.7) * 100,
    ]);
  }
  return points;
}

function generateSites() {
  const sites = [];
  for (let i = 0; i < SITE_NAMES.length; i++) {
    const angle = (i / SITE_NAMES.length) * Math.PI * 2 + rand(-0.3, 0.3);
    const radius = rand(0.15, 0.35);
    sites.push({
      id: "st_" + i,
      name: SITE_NAMES[i],
      type: pick(["景区", "浴场", "文化", "观景台", "渔业"]),
      effect: EFFECT_LEVELS[randInt(0, 3)],
      cx: 0.5 + Math.cos(angle) * radius,
      cy: 0.5 + Math.sin(angle) * radius * 0.75,
    });
  }
  return sites;
}

function generateAreas(months) {
  const areas = [];
  for (let i = 0; i < AREA_NAMES.length; i++) {
    areas.push({
      id: "area_" + i,
      name: AREA_NAMES[i],
      capacity: randInt(800, 3500),
      monthly: generateAreaMonthly(months),
    });
  }
  return areas;
}

function generateShorelineTrend(years, shorelines, monthList) {
  const data = [];
  let cumLength = 0;
  let cumSand = 0;
  for (let i = 0; i < monthList.length; i++) {
    const monthlyLength = rand(0.3, 1.8);
    const monthlySand = rand(1.5, 8.5);
    cumLength += monthlyLength;
    cumSand += monthlySand;
    data.push({
      month: monthList[i],
      length: parseFloat(cumLength.toFixed(2)),
      sand: parseFloat(cumSand.toFixed(1)),
      monthlyLength: parseFloat(monthlyLength.toFixed(2)),
      monthlySand: parseFloat(monthlySand.toFixed(1)),
    });
  }
  return data;
}

function generateVegetationData(shorelines, areas, monthIdx) {
  const rates = shorelines.map(
    (s) => s.monthly[Math.min(monthIdx, s.monthly.length - 1)].survivalRate,
  );
  const overall = rates.reduce((a, b) => a + b, 0) / rates.length;
  const byArea = areas.map((area) => {
    const areaShorelines = shorelines.filter((s) => s.areaId === area.id);
    if (areaShorelines.length === 0) {
      return {
        areaId: area.id,
        areaName: area.name,
        rate: parseFloat(rand(75, 95).toFixed(1)),
        count: 0,
      };
    }
    const areaRates = areaShorelines.map(
      (s) => s.monthly[Math.min(monthIdx, s.monthly.length - 1)].survivalRate,
    );
    return {
      areaId: area.id,
      areaName: area.name,
      rate: parseFloat(
        (areaRates.reduce((a, b) => a + b, 0) / areaRates.length).toFixed(1),
      ),
      count: areaShorelines.length,
    };
  });
  return {
    overall: parseFloat(overall.toFixed(1)),
    forest: parseFloat(rand(85, 96).toFixed(1)),
    shrub: parseFloat(rand(82, 93).toFixed(1)),
    grass: parseFloat(rand(88, 97).toFixed(1)),
    wetland: parseFloat(rand(80, 92).toFixed(1)),
    target: TARGET_THRESHOLDS.survivalRate,
    byArea: byArea,
  };
}

function generateTouristData(areas, monthIdx) {
  return areas.map((area) => {
    const m = area.monthly[Math.min(monthIdx, area.monthly.length - 1)];
    return {
      id: area.id,
      name: area.name,
      capacity: area.capacity,
      current: Math.floor(area.capacity * (m.capacityUsage / 100)),
      capacityUsage: m.capacityUsage,
    };
  });
}

function generateBusinessData(years, monthList) {
  const result = [];
  const map = {};
  monthList.forEach((m) => {
    const [y, mo] = m.split("-");
    const q = Math.ceil(parseInt(mo) / 3);
    const key = `${y}Q${q}`;
    if (!map[key]) {
      map[key] = { period: key, hotel: 0, restaurant: 0, cafe: 0, shop: 0 };
      result.push(map[key]);
    }
    map[key].hotel += randInt(1, 4);
    map[key].restaurant += randInt(1, 5);
    map[key].cafe += randInt(0, 3);
    map[key].shop += randInt(1, 3);
  });
  return result;
}

function generateElectricityData(monthList) {
  let cumulative = 0;
  const monthly = [];
  for (let i = 0; i < monthList.length; i++) {
    const val = rand(80, 260);
    cumulative += val;
    monthly.push({
      month: monthList[i],
      value: parseFloat(val.toFixed(1)),
      cumulative: parseFloat(cumulative.toFixed(1)),
    });
  }
  return {
    total: parseFloat(cumulative.toFixed(1)),
    monthlyGrowth: parseFloat(rand(8, 18).toFixed(1)),
    history: monthly,
  };
}

function generateAlerts(shorelines, areas, monthIdx) {
  const alerts = [];
  shorelines.forEach((sl) => {
    const m = sl.monthly[Math.min(monthIdx, sl.monthly.length - 1)];
    if (m.survivalRate < TARGET_THRESHOLDS.survivalRate) {
      alerts.push({
        id: sl.id + "_survival",
        type: "survival",
        targetId: sl.id,
        targetType: "shoreline",
        areaId: sl.areaId,
        name: sl.name,
        metric: "植被成活率",
        value: m.survivalRate,
        target: TARGET_THRESHOLDS.survivalRate,
        unit: "%",
        gap: parseFloat(
          (TARGET_THRESHOLDS.survivalRate - m.survivalRate).toFixed(1),
        ),
      });
    }
    if (m.sandProgress < TARGET_THRESHOLDS.sandProgress) {
      alerts.push({
        id: sl.id + "_sand",
        type: "sand",
        targetId: sl.id,
        targetType: "shoreline",
        areaId: sl.areaId,
        name: sl.name,
        metric: "补砂进度",
        value: m.sandProgress,
        target: TARGET_THRESHOLDS.sandProgress,
        unit: "%",
        gap: parseFloat(
          (TARGET_THRESHOLDS.sandProgress - m.sandProgress).toFixed(1),
        ),
      });
    }
  });
  areas.forEach((area) => {
    const m = area.monthly[Math.min(monthIdx, area.monthly.length - 1)];
    if (m.capacityUsage > TARGET_THRESHOLDS.touristCapacity) {
      alerts.push({
        id: area.id + "_capacity",
        type: "capacity",
        targetId: area.id,
        targetType: "area",
        areaId: area.id,
        name: area.name,
        metric: "客流承载率",
        value: m.capacityUsage,
        target: TARGET_THRESHOLDS.touristCapacity,
        unit: "%",
        gap: parseFloat(
          (m.capacityUsage - TARGET_THRESHOLDS.touristCapacity).toFixed(1),
        ),
        overloaded: true,
      });
    }
  });
  return alerts.sort((a, b) => b.gap - a.gap);
}

function generateDemoData() {
  const monthList3 = generateMonthList(3);
  const monthList1 = monthList3.slice(-12);
  const shorelines = generateShorelines(monthList3.length);
  const areas = generateAreas(monthList3.length);
  return {
    createdAt: Date.now(),
    monthList1: monthList1,
    monthList3: monthList3,
    shorelines: shorelines,
    sites: generateSites(),
    areas: areas,
    trend1: generateShorelineTrend(1, shorelines, monthList1),
    trend3: generateShorelineTrend(3, shorelines, monthList3),
    business1: generateBusinessData(1, monthList1),
    business3: generateBusinessData(3, monthList3),
    electricity1: generateElectricityData(monthList1),
    electricity3: generateElectricityData(monthList3),
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.shorelines && parsed.sites) {
        parsed.shorelines = parsed.shorelines.map((sl, idx) => {
          const startDate = sl.startDate
            ? new Date(sl.startDate)
            : new Date(2023, randInt(0, 8), randInt(1, 28));
          return {
            ...sl,
            areaId: sl.areaId || assignAreaToShoreline(idx),
            themes: sl.themes || assignThemesToShoreline(idx),
            stages: sl.stages || generateStages(startDate),
            sandBatches: sl.sandBatches || generateSandBatches(startDate, sl.sandVolume || rand(2, 18)),
            engineer: sl.engineer || pick(["浙江省海洋科学院", "中交上海航道局", "东海海洋工程研究院"]),
            contractor: sl.contractor || pick(["浙江海洋工程有限公司", "华东建设集团", "东海修复工程公司"]),
          };
        });
        if (!parsed.areas && parsed.shorelines.length > 0) {
          parsed.areas = AREA_NAMES.map((name, idx) => ({
            id: "area_" + idx,
            name: name,
            capacity: randInt(800, 3000),
            monthly: [],
          }));
          const monthCount = parsed.monthList3 ? parsed.monthList3.length : 36;
          parsed.areas.forEach((area) => {
            area.monthly = [];
            for (let i = 0; i < monthCount; i++) {
              area.monthly.push({ capacityUsage: rand(55, 95) });
            }
          });
        }
        return parsed;
      }
    }
  } catch (e) {
    console.warn("Failed to load data, regenerating...", e);
  }
  const demo = generateDemoData();
  saveData(demo);
  return demo;
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Save data failed:", e);
  }
}

function loadFavoriteViews() {
  try {
    const raw = localStorage.getItem(FAVORITE_VIEWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn("Failed to load favorite views", e);
  }
  return [];
}

function saveFavoriteViews(views) {
  try {
    localStorage.setItem(FAVORITE_VIEWS_KEY, JSON.stringify(views));
  } catch (e) {
    console.error("Save favorite views failed:", e);
  }
}

function resetData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(UI_STATE_KEY);
  localStorage.removeItem(FAVORITE_VIEWS_KEY);
  return loadData();
}

function isUIStateValid(state) {
  if (!state || typeof state !== "object") return false;
  if (state.range !== undefined && state.range !== 1 && state.range !== 3)
    return false;
  if (
    state.monthIdx !== undefined &&
    (typeof state.monthIdx !== "number" || state.monthIdx < 0)
  )
    return false;
  return true;
}

function loadUIState() {
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isUIStateValid(parsed)) return parsed;
      console.warn("Cached UI state invalid, discarding...");
    }
  } catch (e) {
    console.warn("Failed to load UI state", e);
  }
  return null;
}

function saveUIState(state) {
  try {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Save UI state failed:", e);
  }
}

function getSnapshotAtMonth(data, range, monthIdx, filters = {}) {
  const monthList = range === 1 ? data.monthList1 : data.monthList3;
  const offset =
    range === 1 ? data.monthList3.length - data.monthList1.length : 0;
  const realIdx = offset + monthIdx;

  let shorelines = data.shorelines.map((sl, idx) => {
    const m = sl.monthly[Math.min(realIdx, sl.monthly.length - 1)];
    return {
      ...sl,
      effect: m.effect,
      effectScore: m.effectScore,
      vegetationCoverage: m.survivalRate,
      sandProgress: m.sandProgress,
      survivalRate: m.survivalRate,
      themes: sl.themes || assignThemesToShoreline(idx),
      areaId: sl.areaId || assignAreaToShoreline(idx),
    };
  });

  if (filters.themeId && filters.themeId !== "all") {
    shorelines = shorelines.filter(
      (sl) => sl.themes && sl.themes.includes(filters.themeId),
    );
  }
  if (filters.areaId && filters.areaId !== "all") {
    shorelines = shorelines.filter((sl) => sl.areaId === filters.areaId);
  }
  if (filters.shorelineIds && Array.isArray(filters.shorelineIds) && filters.shorelineIds.length > 0) {
    shorelines = shorelines.filter((sl) => filters.shorelineIds.includes(sl.id));
  }

  const visibleAreaIds = shorelines.map((s) => s.areaId);
  let areas = data.areas;
  if (filters.areaId && filters.areaId !== "all") {
    areas = areas.filter((a) => a.id === filters.areaId);
  } else if (filters.shorelineIds && Array.isArray(filters.shorelineIds) && filters.shorelineIds.length > 0) {
    areas = areas.filter((a) => visibleAreaIds.includes(a.id));
  }

  return {
    month: monthList[monthIdx],
    monthIdx: monthIdx,
    realIdx: realIdx,
    shorelines: shorelines,
    areas: areas,
    allAreas: data.areas,
    allShorelines: data.shorelines,
    vegetation: generateVegetationData(data.shorelines, data.areas, realIdx),
    tourist: generateTouristData(areas, realIdx),
    allTourist: generateTouristData(data.areas, realIdx),
    alerts: generateAlerts(data.shorelines, data.areas, realIdx),
    electricity: (range === 1 ? data.electricity1 : data.electricity3).history[
      monthIdx
    ],
    filters: filters,
  };
}

window.DataManager = {
  loadData,
  saveData,
  resetData,
  generateDemoData,
  loadUIState,
  saveUIState,
  loadFavoriteViews,
  saveFavoriteViews,
  getSnapshotAtMonth,
  generateAlerts,
  TARGET_THRESHOLDS,
  EFFECT_TEXT,
  EFFECT_LEVELS,
  THEMES,
  STAGE_NAMES,
};
