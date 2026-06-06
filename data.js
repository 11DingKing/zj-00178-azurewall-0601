const STORAGE_KEY = "island_restoration_data_v1";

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

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function generateShorelines() {
  const shorelines = [];
  for (let i = 0; i < SHORELINE_NAMES.length; i++) {
    const length = rand(0.8, 3.2);
    const angle = (i / SHORELINE_NAMES.length) * Math.PI * 2 + rand(-0.2, 0.2);
    const radius = rand(0.28, 0.42);
    const cx = 0.5 + Math.cos(angle) * radius;
    const cy = 0.5 + Math.sin(angle) * radius * 0.75;
    const effect = EFFECT_LEVELS[randInt(0, 3)];
    const sandVolume = rand(2, 18);
    const startDate = new Date(2023, randInt(0, 8), randInt(1, 28));
    const stages = randInt(2, 4);
    const timeline = [];
    let curDate = new Date(startDate);
    for (let s = 0; s < stages; s++) {
      const days = randInt(20, 60);
      curDate = new Date(curDate.getTime() + days * 86400000);
      timeline.push({
        date: formatDate(curDate),
        event: [
          "岸线地形勘测完成",
          "沙滩补砂工程启动",
          "生态护岸施工",
          "植被种植工程",
          "监测系统布设",
          "竣工验收",
        ][Math.min(s, 5)],
      });
    }

    shorelines.push({
      id: "sl_" + i,
      name: SHORELINE_NAMES[i],
      length: parseFloat(length.toFixed(2)),
      sandVolume: parseFloat(sandVolume.toFixed(1)),
      effect: effect,
      effectScore:
        effect === "excellent"
          ? rand(90, 98)
          : effect === "good"
            ? rand(75, 89)
            : effect === "normal"
              ? rand(60, 74)
              : rand(40, 59),
      vegetationCoverage: parseFloat(rand(65, 96).toFixed(1)),
      investment: randInt(800, 3500),
      startDate: formatDate(startDate),
      timeline: timeline,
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

function generateShorelineTrend(years) {
  const months = years * 12;
  const data = [];
  let cumLength = 0;
  let cumSand = 0;
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthlyLength = rand(0.3, 1.8);
    const monthlySand = rand(1.5, 8.5);
    cumLength += monthlyLength;
    cumSand += monthlySand;
    data.push({
      month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      length: parseFloat(cumLength.toFixed(2)),
      sand: parseFloat(cumSand.toFixed(1)),
      monthlyLength: parseFloat(monthlyLength.toFixed(2)),
      monthlySand: parseFloat(monthlySand.toFixed(1)),
    });
  }
  return data;
}

function generateVegetationData() {
  return {
    overall: parseFloat(rand(88, 95).toFixed(1)),
    forest: parseFloat(rand(85, 96).toFixed(1)),
    shrub: parseFloat(rand(82, 93).toFixed(1)),
    grass: parseFloat(rand(88, 97).toFixed(1)),
    wetland: parseFloat(rand(80, 92).toFixed(1)),
    target: 90,
  };
}

function generateTouristData() {
  const data = [];
  for (const area of AREA_NAMES) {
    const capacity = randInt(800, 3500);
    data.push({
      name: area,
      capacity: capacity,
      current: Math.floor(capacity * rand(0.35, 0.92)),
    });
  }
  return data;
}

function generateBusinessData(years) {
  const now = new Date();
  const result = [];
  for (let y = years - 1; y >= 0; y--) {
    const year = now.getFullYear() - y;
    for (let q = 1; q <= 4; q++) {
      result.push({
        period: `${year}Q${q}`,
        hotel: randInt(2, 12),
        restaurant: randInt(3, 18),
        cafe: randInt(1, 8),
        shop: randInt(2, 10),
      });
    }
  }
  return result;
}

function generateElectricityData(years) {
  const months = years * 12;
  let cumulative = 0;
  const monthly = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = rand(80, 260);
    cumulative += val;
    monthly.push({
      month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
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

function generateDemoData() {
  return {
    createdAt: Date.now(),
    shorelines: generateShorelines(),
    sites: generateSites(),
    vegetation: generateVegetationData(),
    trend1: generateShorelineTrend(1),
    trend3: generateShorelineTrend(3),
    tourist: generateTouristData(),
    business1: generateBusinessData(1),
    business3: generateBusinessData(3),
    electricity1: generateElectricityData(1),
    electricity3: generateElectricityData(3),
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.shorelines && parsed.sites) {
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

function resetData() {
  localStorage.removeItem(STORAGE_KEY);
  return loadData();
}

window.DataManager = {
  loadData,
  saveData,
  resetData,
  generateDemoData,
  EFFECT_TEXT,
  EFFECT_LEVELS,
};
