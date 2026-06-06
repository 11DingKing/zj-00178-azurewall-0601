let appData = null;
let currentRange = 1;
let charts = {};
let carouselTimer = null;
let electricityTimer = null;

const EFFECT_COLORS = {
  excellent: "#66bb6a",
  good: "#42a5f5",
  normal: "#ffa726",
  poor: "#ef5350",
};

document.addEventListener("DOMContentLoaded", () => {
  appData = DataManager.loadData();
  initTimeDisplay();
  initCarousel();
  initRangeSwitch();
  initModal();
  renderAll();
  startElectricityAnimation();
  window.addEventListener("resize", () => {
    Object.values(charts).forEach((c) => c && c.resize());
  });
});

function initTimeDisplay() {
  function update() {
    const now = new Date();
    const dateStr = `${now.getFullYear()}年${String(now.getMonth() + 1).padStart(2, "0")}月${String(now.getDate()).padStart(2, "0")}日 ${["周日", "周一", "周二", "周三", "周四", "周五", "周六"][now.getDay()]}`;
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const el1 = document.getElementById("currentDate");
    const el2 = document.getElementById("currentTime");
    if (el1) el1.textContent = dateStr;
    if (el2) el2.textContent = timeStr;
  }
  update();
  setInterval(update, 1000);
}

function initCarousel() {
  const subs = document.querySelectorAll(".subtitle");
  let idx = 0;
  carouselTimer = setInterval(() => {
    subs[idx].classList.remove("active");
    idx = (idx + 1) % subs.length;
    subs[idx].classList.add("active");
  }, 4000);
}

function initRangeSwitch() {
  document.querySelectorAll(".range-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".range-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentRange = parseInt(btn.dataset.range);
      renderCharts();
    });
  });
}

function initModal() {
  const modal = document.getElementById("detailModal");
  const closeBtn = document.getElementById("modalClose");
  closeBtn.addEventListener("click", () => modal.classList.remove("active"));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.remove("active");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") modal.classList.remove("active");
  });
}

function showShorelineDetail(shoreline) {
  document.getElementById("modalTitle").textContent =
    shoreline.name + " · 修复工程明细";
  const body = document.getElementById("modalBody");
  const scoreClass =
    shoreline.effectScore >= 85
      ? "highlight"
      : shoreline.effectScore >= 70
        ? ""
        : "warn";

  body.innerHTML = `
        <div class="detail-section">
            <div class="detail-section-title">基本信息</div>
            <div class="detail-grid">
                <div class="detail-item">
                    <div class="detail-label">修复成效评级</div>
                    <div class="detail-value ${scoreClass}">${DataManager.EFFECT_TEXT[shoreline.effect]} (${shoreline.effectScore.toFixed(1)}分)</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">修复岸段长度</div>
                    <div class="detail-value">${shoreline.length.toFixed(2)} km</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">补砂方量</div>
                    <div class="detail-value">${shoreline.sandVolume.toFixed(1)} 万 m³</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">植被覆盖率</div>
                    <div class="detail-value highlight">${shoreline.vegetationCoverage.toFixed(1)}%</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">工程总投资</div>
                    <div class="detail-value">${shoreline.investment} 万元</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">开工日期</div>
                    <div class="detail-value">${shoreline.startDate}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">设计单位</div>
                    <div class="detail-value" style="font-size:15px">${shoreline.engineer}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">施工单位</div>
                    <div class="detail-value" style="font-size:15px">${shoreline.contractor}</div>
                </div>
            </div>
        </div>
        <div class="detail-section">
            <div class="detail-section-title">工程进度时间线</div>
            <div class="timeline">
                ${shoreline.timeline
                  .map(
                    (t) => `
                    <div class="timeline-item">
                        <div class="timeline-date">${t.date}</div>
                        <div class="timeline-content">${t.event}</div>
                    </div>
                `,
                  )
                  .join("")}
            </div>
        </div>
    `;
  document.getElementById("detailModal").classList.add("active");
}

function renderAll() {
  renderStats();
  renderMap();
  renderCharts();
}

function renderStats() {
  const totalLen = appData.shorelines.reduce((s, x) => s + x.length, 0);
  animateNumber("totalShoreline", appData.shorelines.length, 0);
  animateNumber("totalLength", totalLen.toFixed(1), 1);
  animateNumber("totalArea", (totalLen * rand(2.5, 3.5)).toFixed(1), 1);
  animateNumber("totalSites", appData.sites.length, 0);
}

function animateNumber(id, target, decimals = 0) {
  const el = document.getElementById(id);
  if (!el) return;
  const end = parseFloat(target);
  const duration = 1200;
  const start = performance.now();
  const from = 0;
  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = from + (end - from) * eased;
    el.textContent = val.toFixed(decimals);
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderCharts() {
  renderShorelineChart();
  renderVegetationChart();
  renderTouristChart();
  renderBusinessChart();
  updateElectricityDisplay();
}

function renderShorelineChart() {
  const el = document.getElementById("shorelineChart");
  if (!el) return;
  if (!charts.shoreline) charts.shoreline = echarts.init(el);
  const trend = currentRange === 1 ? appData.trend1 : appData.trend3;
  const step = Math.max(1, Math.floor(trend.length / 12));
  const xData = trend.filter((_, i) => i % step === 0).map((d) => d.month);
  const lenData = trend.filter((_, i) => i % step === 0).map((d) => d.length);
  const sandData = trend.filter((_, i) => i % step === 0).map((d) => d.sand);

  charts.shoreline.setOption({
    backgroundColor: "transparent",
    grid: { left: 50, right: 55, top: 40, bottom: 30 },
    legend: {
      data: ["累计修复长度(km)", "累计补砂方量(万m³)"],
      textStyle: { color: "#80cbc4", fontSize: 11 },
      top: 5,
      right: 10,
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(0,40,60,0.9)",
      borderColor: "rgba(0,255,200,0.3)",
      textStyle: { color: "#e0f7fa" },
    },
    xAxis: {
      type: "category",
      data: xData,
      axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
      axisLabel: {
        color: "#80cbc4",
        fontSize: 10,
        interval: Math.floor(xData.length / 6),
      },
    },
    yAxis: [
      {
        type: "value",
        name: "km",
        nameTextStyle: { color: "#80cbc4", fontSize: 10 },
        axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
        splitLine: { lineStyle: { color: "rgba(0,255,200,0.08)" } },
        axisLabel: { color: "#80cbc4", fontSize: 10 },
      },
      {
        type: "value",
        name: "万m³",
        nameTextStyle: { color: "#80cbc4", fontSize: 10 },
        axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
        splitLine: { show: false },
        axisLabel: { color: "#80cbc4", fontSize: 10 },
      },
    ],
    series: [
      {
        name: "累计修复长度(km)",
        type: "line",
        data: lenData,
        smooth: true,
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { color: "#00e5cc", width: 2 },
        itemStyle: { color: "#00e5cc" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(0,229,204,0.35)" },
            { offset: 1, color: "rgba(0,229,204,0.02)" },
          ]),
        },
      },
      {
        name: "累计补砂方量(万m³)",
        type: "line",
        yAxisIndex: 1,
        data: sandData,
        smooth: true,
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { color: "#ffb74d", width: 2 },
        itemStyle: { color: "#ffb74d" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(255,183,77,0.3)" },
            { offset: 1, color: "rgba(255,183,77,0.02)" },
          ]),
        },
      },
    ],
  });
}

function renderVegetationChart() {
  const el = document.getElementById("vegetationChart");
  if (!el) return;
  if (!charts.vegetation) charts.vegetation = echarts.init(el);
  const v = appData.vegetation;

  charts.vegetation.setOption({
    backgroundColor: "transparent",
    series: [
      {
        type: "gauge",
        center: ["50%", "58%"],
        radius: "85%",
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max: 100,
        progress: {
          show: true,
          width: 14,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: "#66bb6a" },
              { offset: 0.5, color: "#00e5cc" },
              { offset: 1, color: "#42a5f5" },
            ]),
          },
        },
        axisLine: {
          lineStyle: {
            width: 14,
            color: [[1, "rgba(0,255,200,0.12)"]],
          },
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: {
          length: 8,
          lineStyle: { color: "rgba(0,255,200,0.3)", width: 1 },
        },
        axisLabel: {
          distance: -20,
          color: "#80cbc4",
          fontSize: 10,
        },
        anchor: { show: false },
        title: { show: false },
        detail: {
          valueAnimation: true,
          fontSize: 32,
          fontWeight: "bold",
          offsetCenter: [0, "0%"],
          formatter: "{value}%",
          color: "#ffffff",
        },
        data: [{ value: v.overall, name: "成活率" }],
      },
    ],
    graphic: [
      {
        type: "text",
        left: "center",
        bottom: 18,
        style: {
          text: "目标值: " + v.target + "%",
          fill: "#80cbc4",
          fontSize: 12,
        },
      },
    ],
  });
}

function renderTouristChart() {
  const el = document.getElementById("touristChart");
  if (!el) return;
  if (!charts.tourist) charts.tourist = echarts.init(el);
  const data = appData.tourist;

  charts.tourist.setOption({
    backgroundColor: "transparent",
    grid: { left: 60, right: 20, top: 40, bottom: 35 },
    legend: {
      data: ["最大承载量", "实时在场人数"],
      textStyle: { color: "#80cbc4", fontSize: 11 },
      top: 5,
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(0,40,60,0.9)",
      borderColor: "rgba(0,255,200,0.3)",
      textStyle: { color: "#e0f7fa" },
    },
    xAxis: {
      type: "category",
      data: data.map((d) => d.name.replace("片区", "")),
      axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
      axisLabel: { color: "#80cbc4", fontSize: 11, interval: 0 },
    },
    yAxis: {
      type: "value",
      axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
      splitLine: { lineStyle: { color: "rgba(0,255,200,0.08)" } },
      axisLabel: { color: "#80cbc4", fontSize: 10 },
    },
    series: [
      {
        name: "最大承载量",
        type: "bar",
        data: data.map((d) => d.capacity),
        barWidth: 14,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(66,165,245,0.8)" },
            { offset: 1, color: "rgba(66,165,245,0.2)" },
          ]),
          borderRadius: [3, 3, 0, 0],
        },
      },
      {
        name: "实时在场人数",
        type: "bar",
        data: data.map((d) => d.current),
        barWidth: 14,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(0,229,204,0.9)" },
            { offset: 1, color: "rgba(0,229,204,0.25)" },
          ]),
          borderRadius: [3, 3, 0, 0],
        },
      },
    ],
  });
}

function renderBusinessChart() {
  const el = document.getElementById("businessChart");
  if (!el) return;
  if (!charts.business) charts.business = echarts.init(el);
  const data = currentRange === 1 ? appData.business1 : appData.business3;
  const step = Math.max(1, Math.floor(data.length / 8));
  const filtered = data.filter((_, i) => i % step === 0);

  charts.business.setOption({
    backgroundColor: "transparent",
    grid: { left: 45, right: 20, top: 40, bottom: 35 },
    legend: {
      data: ["民宿", "餐饮", "咖啡", "商铺"],
      textStyle: { color: "#80cbc4", fontSize: 11 },
      top: 5,
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(0,40,60,0.9)",
      borderColor: "rgba(0,255,200,0.3)",
      textStyle: { color: "#e0f7fa" },
    },
    xAxis: {
      type: "category",
      data: filtered.map((d) => d.period),
      axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
      axisLabel: { color: "#80cbc4", fontSize: 10 },
    },
    yAxis: {
      type: "value",
      axisLine: { lineStyle: { color: "rgba(0,255,200,0.3)" } },
      splitLine: { lineStyle: { color: "rgba(0,255,200,0.08)" } },
      axisLabel: { color: "#80cbc4", fontSize: 10 },
    },
    series: [
      {
        name: "民宿",
        type: "bar",
        stack: "total",
        data: filtered.map((d) => d.hotel),
        barWidth: 18,
        itemStyle: { color: "#00e5cc" },
      },
      {
        name: "餐饮",
        type: "bar",
        stack: "total",
        data: filtered.map((d) => d.restaurant),
        itemStyle: { color: "#42a5f5" },
      },
      {
        name: "咖啡",
        type: "bar",
        stack: "total",
        data: filtered.map((d) => d.cafe),
        itemStyle: { color: "#ab47bc" },
      },
      {
        name: "商铺",
        type: "bar",
        stack: "total",
        data: filtered.map((d) => d.shop),
        itemStyle: { color: "#66bb6a" },
      },
    ],
  });
}

function updateElectricityDisplay() {
  const data = currentRange === 1 ? appData.electricity1 : appData.electricity3;
  document.getElementById("electricityGrowth").textContent =
    `本月增长 +${data.monthlyGrowth}%`;
  if (electricityTimer) clearInterval(electricityTimer);
  startElectricityAnimation();
}

function startElectricityAnimation() {
  const data = currentRange === 1 ? appData.electricity1 : appData.electricity3;
  const el = document.getElementById("electricityNumber");
  if (!el) return;
  const target = data.total;
  const duration = 2500;
  const start = performance.now();
  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = (eased * target).toFixed(1);
    if (p < 1) {
      electricityTimer = requestAnimationFrame(frame);
    } else {
      electricityTimer = setInterval(() => {
        const cur = parseFloat(el.textContent);
        el.textContent = (cur + rand(0.05, 0.25)).toFixed(1);
      }, 3500);
    }
  }
  requestAnimationFrame(frame);
}

function renderMap() {
  const el = document.getElementById("islandMap");
  if (!el) return;
  if (charts.map) {
    charts.map.dispose();
    charts.map = null;
  }

  const islandOutline = [];
  const R = 0.38;
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const r =
      R *
      (0.82 +
        Math.sin(t * 3) * 0.06 +
        Math.cos(t * 5) * 0.04 +
        Math.sin(t * 7) * 0.025);
    const x = 0.5 + Math.cos(t) * r;
    const y = 0.5 + Math.sin(t) * r * 0.68;
    islandOutline.push([x * 1000, y * 1000]);
  }
  const islandPath =
    "M" + islandOutline.map((p) => p.join(",")).join(" L") + " Z";

  const innerLake = [];
  for (let i = 0; i <= 36; i++) {
    const t = (i / 36) * Math.PI * 2;
    const r = 0.08 + Math.sin(t * 3) * 0.008;
    const x = 0.45 + Math.cos(t) * r;
    const y = 0.55 + Math.sin(t) * r * 0.7;
    innerLake.push([x * 1000, y * 1000]);
  }
  const lakePath = "M" + innerLake.map((p) => p.join(",")).join(" L") + " Z";

  let shorelinesSvg = "";
  appData.shorelines.forEach((sl) => {
    const cx = sl.cx * 1000;
    const cy = sl.cy * 1000;
    const color = EFFECT_COLORS[sl.effect];
    const shortName = sl.name
      .replace("岸段", "")
      .replace("修复区", "")
      .slice(-5);
    shorelinesSvg += `
      <g class="map-point shoreline-point" data-id="${sl.id}" style="cursor:pointer;">
        <circle cx="${cx}" cy="${cy}" r="18" fill="${color}" opacity="0.2">
          <animate attributeName="r" values="16;26;16" dur="2.5s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.35;0;0.35" dur="2.5s" repeatCount="indefinite"/>
        </circle>
        <circle cx="${cx}" cy="${cy}" r="10" fill="${color}" stroke="#fff" stroke-width="1.5" style="filter: drop-shadow(0 0 6px ${color});"/>
        <text x="${cx}" y="${cy + 32}" text-anchor="middle" fill="#e0f7fa" font-size="16" font-weight="500" style="paint-order: stroke; stroke: rgba(0,20,40,0.9); stroke-width: 3px;">${shortName}</text>
      </g>
    `;
  });

  let sitesSvg = "";
  appData.sites.forEach((s) => {
    const cx = s.cx * 1000;
    const cy = s.cy * 1000;
    const color = EFFECT_COLORS[s.effect];
    const shortName = s.name.slice(0, 4);
    sitesSvg += `
      <g class="map-point site-point">
        <rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" fill="${color}" transform="rotate(45 ${cx} ${cy})" style="filter: drop-shadow(0 0 4px ${color});"/>
        <text x="${cx + 10}" y="${cy + 4}" fill="#b2dfdb" font-size="13">${shortName}</text>
      </g>
    `;
  });

  let tooltipsSvg = "";
  appData.shorelines.concat(appData.sites).forEach((item) => {
    const cx = item.cx * 1000;
    const cy = item.cy * 1000;
    const label =
      "length" in item
        ? `${item.name}<br/>长度: ${item.length}km<br/>成效: ${DataManager.EFFECT_TEXT[item.effect]}`
        : `${item.name}<br/>类型: ${item.type}<br/>成效: ${DataManager.EFFECT_TEXT[item.effect]}`;
    tooltipsSvg += `
      <foreignObject x="${cx + 20}" y="${cy - 70}" width="180" height="80" class="map-tooltip" data-for="${item.id}">
        <div xmlns="http://www.w3.org/1999/xhtml" style="background: rgba(0,40,60,0.95); border: 1px solid rgba(0,255,200,0.4); border-radius: 6px; padding: 8px 12px; color: #e0f7fa; font-size: 12px; line-height: 1.6; pointer-events: none; white-space: nowrap;">
          ${label}
        </div>
      </foreignObject>
    `;
  });

  el.innerHTML = `
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;">
      <defs>
        <radialGradient id="oceanGrad" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stop-color="rgba(0,100,120,0.1)"/>
          <stop offset="100%" stop-color="rgba(0,50,80,0.02)"/>
        </radialGradient>
        <linearGradient id="islandGrad" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stop-color="rgba(76,175,80,0.55)"/>
          <stop offset="40%" stop-color="rgba(46,125,50,0.65)"/>
          <stop offset="100%" stop-color="rgba(0,105,92,0.55)"/>
        </linearGradient>
        <filter id="islandGlow">
          <feGaussianBlur stdDeviation="4" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      <rect x="0" y="0" width="1000" height="1000" fill="url(#oceanGrad)"/>
      <path d="${islandPath}" fill="url(#islandGrad)" stroke="rgba(0,229,204,0.55)" stroke-width="3" filter="url(#islandGlow)"/>
      <path d="${lakePath}" fill="rgba(0,150,180,0.5)" stroke="rgba(0,200,230,0.5)" stroke-width="1.5"/>
      ${shorelinesSvg}
      ${sitesSvg}
    </svg>
  `;

  el.querySelectorAll(".shoreline-point").forEach((node) => {
    node.addEventListener("click", () => {
      const id = node.getAttribute("data-id");
      const sl = appData.shorelines.find((x) => x.id === id);
      if (sl) showShorelineDetail(sl);
    });
    node.addEventListener("mouseenter", () => {
      node.querySelector("circle:nth-child(2)").setAttribute("r", "13");
    });
    node.addEventListener("mouseleave", () => {
      node.querySelector("circle:nth-child(2)").setAttribute("r", "10");
    });
  });
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}
