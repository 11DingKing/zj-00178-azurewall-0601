let appData = null;
let currentSnapshot = null;
let currentRange = 1;
let currentMonthIdx = 0;
let charts = {};
let carouselTimer = null;
let carouselPaused = false;
let timeDisplayTimer = null;
let electricityRafId = null;
let electricityIntervalId = null;
let playTimer = null;
let playSpeed = 800;
let isPlaying = false;
let wasPlayingBeforeModal = false;
let isDraggingTimeline = false;
let compareA = null;
let compareB = null;
let currentDetailShoreline = null;
let targetMapPointId = null;
const numberAnimRafs = new Map();

const EFFECT_COLORS = {
  excellent: "#66bb6a",
  good: "#42a5f5",
  normal: "#ffa726",
  poor: "#ef5350",
};

const COMPARE_COLOR_A = "#00e5cc";
const COMPARE_COLOR_B = "#ffb74d";

document.addEventListener("DOMContentLoaded", () => {
  appData = DataManager.loadData();

  const savedState = DataManager.loadUIState();
  if (savedState) {
    currentRange = savedState.range || 1;
    compareA = savedState.compareA || null;
    compareB = savedState.compareB || null;
  }

  document.querySelectorAll(".range-btn").forEach((b) => {
    b.classList.toggle("active", parseInt(b.dataset.range) === currentRange);
  });

  const monthList =
    currentRange === 1 ? appData.monthList1 : appData.monthList3;
  if (savedState && typeof savedState.monthIdx === "number") {
    currentMonthIdx = Math.min(savedState.monthIdx, monthList.length - 1);
  } else {
    currentMonthIdx = monthList.length - 1;
  }

  initTimeDisplay();
  initCarousel();
  initRangeSwitch();
  initModal();
  initTimeline();
  initAlerts();
  initCompare();
  updateSnapshot();
  renderAll();
  populateCompareSelects();
  updateCompareSelectionUI();
  startElectricityAnimation();

  window.addEventListener("resize", () => {
    Object.values(charts).forEach((c) => c && c.resize && c.resize());
  });

  window.addEventListener("beforeunload", cleanupAllResources);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopPlay();
      stopElectricityAnimation();
      if (window.pauseCarousel) window.pauseCarousel();
    } else {
      if (window.resumeCarousel && !isAnyModalOpen()) window.resumeCarousel();
      if (!isAnyModalOpen()) startElectricityAnimation();
    }
  });
});

function cleanupAllResources() {
  stopPlay();
  stopElectricityAnimation();
  if (window.pauseCarousel) window.pauseCarousel();
  if (timeDisplayTimer) {
    clearInterval(timeDisplayTimer);
    timeDisplayTimer = null;
  }
  numberAnimRafs.forEach((rafId) => cancelAnimationFrame(rafId));
  numberAnimRafs.clear();
  Object.keys(charts).forEach((key) => {
    if (charts[key] && charts[key].dispose) {
      charts[key].dispose();
      charts[key] = null;
    }
  });
  charts = {};
}

function persistUIState() {
  DataManager.saveUIState({
    range: currentRange,
    monthIdx: currentMonthIdx,
    compareA: compareA,
    compareB: compareB,
  });
}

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
  if (timeDisplayTimer) clearInterval(timeDisplayTimer);
  timeDisplayTimer = setInterval(update, 1000);
}

function initCarousel() {
  const subs = document.querySelectorAll(".subtitle");
  let idx = 0;
  function start() {
    stop();
    carouselPaused = false;
    carouselTimer = setInterval(() => {
      subs[idx].classList.remove("active");
      idx = (idx + 1) % subs.length;
      subs[idx].classList.add("active");
    }, 4000);
  }
  function stop() {
    if (carouselTimer) {
      clearInterval(carouselTimer);
      carouselTimer = null;
    }
    carouselPaused = true;
  }
  window.pauseCarousel = stop;
  window.resumeCarousel = start;
  start();
}

function initRangeSwitch() {
  document.querySelectorAll(".range-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".range-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentRange = parseInt(btn.dataset.range);
      currentMonthIdx =
        (currentRange === 1 ? appData.monthList1 : appData.monthList3).length -
        1;
      stopPlay();
      buildTimelineTicks();
      updateSnapshot();
      renderAll();
      persistUIState();
    });
  });
}

function pauseBackgroundActivities() {
  wasPlayingBeforeModal = isPlaying;
  if (isPlaying) stopPlay();
  if (window.pauseCarousel) window.pauseCarousel();
}

function resumeBackgroundActivities() {
  if (wasPlayingBeforeModal) {
    wasPlayingBeforeModal = false;
    startPlay();
  }
  if (window.resumeCarousel) window.resumeCarousel();
}

function isAnyModalOpen() {
  const detailModal = document.getElementById("detailModal");
  const compareModal = document.getElementById("compareModal");
  return (
    detailModal.classList.contains("active") ||
    compareModal.classList.contains("active")
  );
}

function initModal() {
  const modal = document.getElementById("detailModal");
  const closeBtn = document.getElementById("modalClose");
  closeBtn.addEventListener("click", () => {
    modal.classList.remove("active");
    if (!isAnyModalOpen()) resumeBackgroundActivities();
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.remove("active");
      if (!isAnyModalOpen()) resumeBackgroundActivities();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const detailOpen = modal.classList.contains("active");
      const compareOpen = document
        .getElementById("compareModal")
        .classList.contains("active");
      modal.classList.remove("active");
      document.getElementById("compareModal").classList.remove("active");
      if (detailOpen || compareOpen) {
        resumeBackgroundActivities();
      }
    }
  });

  document.getElementById("addToCompareBtn").addEventListener("click", () => {
    if (!currentDetailShoreline) return;
    addToCompare(currentDetailShoreline.id);
  });

  const compareModal = document.getElementById("compareModal");
  document.getElementById("compareModalClose").addEventListener("click", () => {
    compareModal.classList.remove("active");
    if (!isAnyModalOpen()) resumeBackgroundActivities();
  });
  compareModal.addEventListener("click", (e) => {
    if (e.target === compareModal) {
      compareModal.classList.remove("active");
      if (!isAnyModalOpen()) resumeBackgroundActivities();
    }
  });

  document
    .getElementById("openCompareBtn")
    .addEventListener("click", openCompareModal);
  document
    .getElementById("compareBtn")
    .addEventListener("click", openCompareModal);
}

function addToCompare(id) {
  if (!compareA) {
    compareA = id;
  } else if (!compareB) {
    compareB = id;
  } else {
    compareA = compareB;
    compareB = id;
  }
  updateCompareSelectionUI();
  persistUIState();
}

function updateCompareSelectionUI() {
  const selA = document.getElementById("compareSelectA");
  const selB = document.getElementById("compareSelectB");
  if (selA) selA.value = compareA || "";
  if (selB) selB.value = compareB || "";
}

function populateCompareSelects() {
  const selA = document.getElementById("compareSelectA");
  const selB = document.getElementById("compareSelectB");
  const options = appData.shorelines
    .map((sl) => `<option value="${sl.id}">${sl.name}</option>`)
    .join("");
  selA.innerHTML = `<option value="">请选择</option>${options}`;
  selB.innerHTML = `<option value="">请选择</option>${options}`;
}

function initCompare() {
  document.getElementById("compareSelectA").addEventListener("change", (e) => {
    compareA = e.target.value || null;
    persistUIState();
  });
  document.getElementById("compareSelectB").addEventListener("change", (e) => {
    compareB = e.target.value || null;
    persistUIState();
  });
}

function openCompareModal() {
  if (!compareA || !compareB) {
    if (!compareA && appData.shorelines[0]) compareA = appData.shorelines[0].id;
    if (!compareB && appData.shorelines[1]) compareB = appData.shorelines[1].id;
    updateCompareSelectionUI();
    persistUIState();
  }
  const a = appData.shorelines.find((s) => s.id === compareA);
  const b = appData.shorelines.find((s) => s.id === compareB);
  if (!a || !b) return;

  if (!isAnyModalOpen()) pauseBackgroundActivities();
  document.getElementById("compareModal").classList.add("active");
  renderCompareInfo(a, b);
  renderCompareCharts(a, b);
}

function renderCompareInfo(a, b) {
  const aLatest = a.monthly[a.monthly.length - 1];
  const bLatest = b.monthly[b.monthly.length - 1];
  const buildCard = (sl, latest, cls) => `
    <div class="compare-info-name">${sl.name}</div>
    <div class="compare-info-metrics">
      <div class="compare-info-metric">
        <div class="compare-info-metric-label">成活率</div>
        <div class="compare-info-metric-value">${latest.survivalRate.toFixed(1)}%</div>
      </div>
      <div class="compare-info-metric">
        <div class="compare-info-metric-label">补砂进度</div>
        <div class="compare-info-metric-value">${latest.sandProgress.toFixed(1)}%</div>
      </div>
      <div class="compare-info-metric">
        <div class="compare-info-metric-label">成效评分</div>
        <div class="compare-info-metric-value">${latest.effectScore.toFixed(1)}</div>
      </div>
      <div class="compare-info-metric">
        <div class="compare-info-metric-label">岸段长度</div>
        <div class="compare-info-metric-value">${sl.length.toFixed(2)}km</div>
      </div>
    </div>
  `;
  document.getElementById("compareInfoA").innerHTML = buildCard(
    a,
    aLatest,
    "a",
  );
  document.getElementById("compareInfoB").innerHTML = buildCard(
    b,
    bLatest,
    "b",
  );
}

function renderCompareCharts(a, b) {
  const months = appData.monthList3;
  const offset = appData.monthList3.length - a.monthly.length;
  const xData = months;
  const step = Math.max(1, Math.floor(xData.length / 10));
  const filteredX = xData.filter((_, i) => i % step === 0);

  function makeChart(id, title, aKey, bKey, unit, colorA, colorB) {
    const el = document.getElementById(id);
    if (!el) return;
    if (charts[id]) charts[id].dispose();
    charts[id] = echarts.init(el);

    const aData = a.monthly.map((m) => m[aKey]);
    const bData = b.monthly.map((m) => m[bKey]);
    const paddedA = Array(offset).fill(null).concat(aData);
    const paddedB = Array(offset).fill(null).concat(bData);
    const filteredA = paddedA.filter((_, i) => i % step === 0);
    const filteredB = paddedB.filter((_, i) => i % step === 0);

    charts[id].setOption({
      backgroundColor: "transparent",
      title: {
        text: title,
        left: "center",
        top: 4,
        textStyle: {
          color: "#e0f7fa",
          fontSize: 13,
          letterSpacing: 1,
          fontWeight: "normal",
        },
      },
      grid: { left: 40, right: 16, top: 36, bottom: 28 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(0,40,60,0.95)",
        borderColor: "rgba(0,255,200,0.3)",
        textStyle: { color: "#e0f7fa", fontSize: 11 },
      },
      legend: {
        data: [a.name.slice(-6), b.name.slice(-6)],
        top: 22,
        textStyle: { color: "#80cbc4", fontSize: 10 },
      },
      xAxis: {
        type: "category",
        data: filteredX,
        axisLine: { lineStyle: { color: "rgba(0,255,200,0.2)" } },
        axisLabel: { color: "#80cbc4", fontSize: 9, interval: "auto" },
      },
      yAxis: {
        type: "value",
        name: unit,
        nameTextStyle: { color: "#80cbc4", fontSize: 9 },
        axisLine: { lineStyle: { color: "rgba(0,255,200,0.2)" } },
        splitLine: { lineStyle: { color: "rgba(0,255,200,0.06)" } },
        axisLabel: { color: "#80cbc4", fontSize: 9 },
      },
      series: [
        {
          name: a.name.slice(-6),
          type: "line",
          data: filteredA,
          smooth: true,
          symbol: "circle",
          symbolSize: 4,
          lineStyle: { color: colorA, width: 2 },
          itemStyle: { color: colorA },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: colorA + "55" },
              { offset: 1, color: colorA + "05" },
            ]),
          },
        },
        {
          name: b.name.slice(-6),
          type: "line",
          data: filteredB,
          smooth: true,
          symbol: "circle",
          symbolSize: 4,
          lineStyle: { color: colorB, width: 2 },
          itemStyle: { color: colorB },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: colorB + "55" },
              { offset: 1, color: colorB + "05" },
            ]),
          },
        },
      ],
    });
  }

  ["compareChartSurvival", "compareChartSand", "compareChartScore"].forEach(
    (k) => {
      if (charts[k] && charts[k].dispose) {
        charts[k].dispose();
        charts[k] = null;
      }
    },
  );

  makeChart(
    "compareChartSurvival",
    "成活率对比曲线",
    "survivalRate",
    "survivalRate",
    "%",
    COMPARE_COLOR_A,
    COMPARE_COLOR_B,
  );
  makeChart(
    "compareChartSand",
    "补砂进度对比曲线",
    "sandProgress",
    "sandProgress",
    "%",
    COMPARE_COLOR_A,
    COMPARE_COLOR_B,
  );
  makeChart(
    "compareChartScore",
    "成效评分对比曲线",
    "effectScore",
    "effectScore",
    "分",
    COMPARE_COLOR_A,
    COMPARE_COLOR_B,
  );
}

function updateSnapshot() {
  currentSnapshot = DataManager.getSnapshotAtMonth(
    appData,
    currentRange,
    currentMonthIdx,
  );
}

function initTimeline() {
  buildTimelineTicks();
  updateTimelineUI();

  const track = document.getElementById("timelineTrack");
  const handle = document.getElementById("timelineHandle");

  function onPointerDown(e) {
    e.preventDefault();
    isDraggingTimeline = true;
    stopPlay();
    onPointerMove(e);
    document.addEventListener("mousemove", onPointerMove);
    document.addEventListener("mouseup", onPointerUp);
    document.addEventListener("touchmove", onPointerMove, { passive: false });
    document.addEventListener("touchend", onPointerUp);
  }

  function onPointerMove(e) {
    if (!isDraggingTimeline) return;
    e.preventDefault && e.preventDefault();
    const rect = track.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    let pct = (clientX - rect.left) / rect.width;
    pct = Math.max(0, Math.min(1, pct));
    const monthList =
      currentRange === 1 ? appData.monthList1 : appData.monthList3;
    const idx = Math.round(pct * (monthList.length - 1));
    if (idx !== currentMonthIdx) {
      currentMonthIdx = idx;
      updateSnapshot();
      renderAll();
      updateTimelineUI();
    }
  }

  function onPointerUp() {
    if (isDraggingTimeline) {
      isDraggingTimeline = false;
      persistUIState();
    }
    document.removeEventListener("mousemove", onPointerMove);
    document.removeEventListener("mouseup", onPointerUp);
    document.removeEventListener("touchmove", onPointerMove);
    document.removeEventListener("touchend", onPointerUp);
  }

  track.addEventListener("mousedown", onPointerDown);
  track.addEventListener("touchstart", onPointerDown, { passive: false });
  handle.addEventListener("mousedown", onPointerDown);
  handle.addEventListener("touchstart", onPointerDown, { passive: false });

  document.getElementById("prevMonthBtn").addEventListener("click", () => {
    stopPlay();
    if (currentMonthIdx > 0) {
      currentMonthIdx--;
      updateSnapshot();
      renderAll();
      updateTimelineUI();
      persistUIState();
    }
  });

  document.getElementById("nextMonthBtn").addEventListener("click", () => {
    stopPlay();
    const monthList =
      currentRange === 1 ? appData.monthList1 : appData.monthList3;
    if (currentMonthIdx < monthList.length - 1) {
      currentMonthIdx++;
      updateSnapshot();
      renderAll();
      updateTimelineUI();
      persistUIState();
    }
  });

  document.getElementById("playBtn").addEventListener("click", togglePlay);

  document.querySelectorAll(".speed-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".speed-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      playSpeed = parseInt(btn.dataset.speed);
      if (isPlaying) {
        stopPlay();
        startPlay();
      }
    });
  });

  document.getElementById("resetTimelineBtn").addEventListener("click", () => {
    stopPlay();
    const monthList =
      currentRange === 1 ? appData.monthList1 : appData.monthList3;
    currentMonthIdx = monthList.length - 1;
    updateSnapshot();
    renderAll();
    updateTimelineUI();
    persistUIState();
  });
}

function buildTimelineTicks() {
  const monthList =
    currentRange === 1 ? appData.monthList1 : appData.monthList3;
  const ticksEl = document.getElementById("timelineTicks");
  let html = "";
  monthList.forEach((m, i) => {
    const pct = (i / (monthList.length - 1)) * 100;
    const [year, mo] = m.split("-");
    const isMajor = mo === "01" || (currentRange === 1 && i % 3 === 0);
    html += `<div class="timeline-tick ${isMajor ? "major" : ""}" style="left:${pct}%;"></div>`;
    if (isMajor) {
      html += `<div class="timeline-tick-label" style="left:${pct}%;">${currentRange === 1 ? m : year}</div>`;
    }
  });
  ticksEl.innerHTML = html;
}

function updateTimelineUI() {
  const monthList =
    currentRange === 1 ? appData.monthList1 : appData.monthList3;
  const pct = (currentMonthIdx / (monthList.length - 1)) * 100;
  const month = monthList[currentMonthIdx];
  document.getElementById("timelineProgress").style.width = pct + "%";
  document.getElementById("timelineHandle").style.left = pct + "%";
  document.getElementById("timelineHandleLabel").textContent = month;
  document.getElementById("timelineCurrentMonth").textContent = month;
}

function togglePlay() {
  if (isPlaying) stopPlay();
  else startPlay();
}

function startPlay() {
  const monthList =
    currentRange === 1 ? appData.monthList1 : appData.monthList3;
  if (currentMonthIdx >= monthList.length - 1) {
    currentMonthIdx = 0;
    updateSnapshot();
    renderAll();
    updateTimelineUI();
  }
  isPlaying = true;
  const btn = document.getElementById("playBtn");
  btn.classList.add("playing");
  btn.textContent = "❚❚";
  playTimer = setInterval(() => {
    if (currentMonthIdx < monthList.length - 1) {
      currentMonthIdx++;
      updateSnapshot();
      renderAll();
      updateTimelineUI();
      persistUIState();
    } else {
      stopPlay();
    }
  }, playSpeed);
}

function stopPlay() {
  isPlaying = false;
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
  }
  const btn = document.getElementById("playBtn");
  if (btn) {
    btn.classList.remove("playing");
    btn.textContent = "▶";
  }
}

function initAlerts() {}

function renderAlerts() {
  const list = document.getElementById("alertList");
  const countBadge = document.getElementById("alertCount");
  const alerts = currentSnapshot.alerts;
  countBadge.textContent = alerts.length;

  if (alerts.length === 0) {
    list.innerHTML = `
      <div class="alert-empty">
        <span class="alert-empty-icon">✓</span>
        当前所有指标均达标
      </div>
    `;
    return;
  }

  list.innerHTML = alerts
    .map((a) => {
      const gapText = a.overloaded
        ? `超载 ${a.gap}${a.unit}`
        : `差 ${a.gap}${a.unit}`;
      const typeText = a.overloaded
        ? "过载预警"
        : a.type === "survival"
          ? "成活率低"
          : "补砂滞后";
      return `
      <div class="alert-item type-${a.type}" data-target-type="${a.targetType}" data-target-id="${a.targetId}">
        <div class="alert-item-header">
          <span class="alert-item-name">${a.name}</span>
          <span class="alert-item-type">${typeText}</span>
        </div>
        <div class="alert-item-metrics">
          <span class="alert-item-value">${a.value.toFixed(1)}${a.unit}</span>
          <span class="alert-item-target">目标 ${a.target}${a.unit}</span>
          <span class="alert-item-gap">${gapText}</span>
        </div>
      </div>
    `;
    })
    .join("");

  list.querySelectorAll(".alert-item").forEach((el) => {
    el.addEventListener("click", () => {
      const targetType = el.getAttribute("data-target-type");
      const targetId = el.getAttribute("data-target-id");
      locateOnMap(targetType, targetId);
    });
  });
}

function locateOnMap(targetType, targetId) {
  if (targetType !== "shoreline") {
    const area = appData.areas.find((a) => a.id === targetId);
    if (area) {
      const parts = area.name.replace("片区", "");
      const sl = appData.shorelines.find((s) => s.name.includes(parts));
      if (sl) return focusMapPoint(sl.id);
    }
    return;
  }
  focusMapPoint(targetId);
}

function focusMapPoint(id) {
  targetMapPointId = id;
  renderMap();
}

function showShorelineDetail(shoreline) {
  currentDetailShoreline = shoreline;
  if (!isAnyModalOpen()) pauseBackgroundActivities();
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
            <div class="detail-section-title">基本信息（${currentSnapshot.month}）</div>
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
                    <div class="detail-label">补砂进度</div>
                    <div class="detail-value ${shoreline.sandProgress >= 70 ? "highlight" : "warn"}">${shoreline.sandProgress.toFixed(1)}%</div>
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
  renderAlerts();
}

function renderStats() {
  const shorelines = currentSnapshot.shorelines;
  const totalLen = shorelines.reduce((s, x) => s + x.length, 0);
  animateNumber("totalShoreline", shorelines.length, 0);
  animateNumber("totalLength", totalLen.toFixed(1), 1);
  animateNumber("totalArea", (totalLen * rand(2.5, 3.5)).toFixed(1), 1);
  animateNumber("totalSites", appData.sites.length, 0);
}

function animateNumber(id, target, decimals = 0) {
  const el = document.getElementById(id);
  if (!el) return;
  if (numberAnimRafs.has(id)) {
    cancelAnimationFrame(numberAnimRafs.get(id));
    numberAnimRafs.delete(id);
  }
  const end = parseFloat(target);
  const duration = 1000;
  const start = performance.now();
  const from = parseFloat(el.textContent) || 0;
  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = from + (end - from) * eased;
    el.textContent = val.toFixed(decimals);
    if (p < 1) {
      numberAnimRafs.set(id, requestAnimationFrame(frame));
    } else {
      numberAnimRafs.delete(id);
    }
  }
  numberAnimRafs.set(id, requestAnimationFrame(frame));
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

  const curMonth = currentSnapshot.month;
  const markIdx = xData.findIndex((m) => m >= curMonth);
  const markLineData =
    markIdx >= 0
      ? [{ xAxis: xData[markIdx] }]
      : [{ xAxis: xData[xData.length - 1] }];

  charts.shoreline.clear();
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
        markLine:
          markIdx >= 0
            ? {
                silent: true,
                symbol: "none",
                lineStyle: { color: "#ffd54f", type: "dashed", width: 2 },
                label: { formatter: curMonth, color: "#ffd54f", fontSize: 10 },
                data: markLineData,
              }
            : undefined,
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
  const v = currentSnapshot.vegetation;

  charts.vegetation.clear();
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
              {
                offset: 0,
                color: v.overall >= v.target ? "#66bb6a" : "#ef5350",
              },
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
          color: v.overall >= v.target ? "#ffffff" : "#ff8a80",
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
          text: `目标值: ${v.target}%  |  ${v.overall >= v.target ? "✓ 已达标" : "⚠ 未达标"}`,
          fill: v.overall >= v.target ? "#66bb6a" : "#ef5350",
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
  const data = currentSnapshot.tourist;

  charts.tourist.clear();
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
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: "#ef5350", type: "dashed", width: 1.5 },
          label: {
            formatter: `承载警戒线 ${DataManager.TARGET_THRESHOLDS.touristCapacity}%`,
            color: "#ef5350",
            fontSize: 10,
            position: "insideEndTop",
          },
          data: [{ yAxis: 0 }],
        },
      },
      {
        name: "实时在场人数",
        type: "bar",
        data: data.map((d) => ({
          value: d.current,
          itemStyle:
            d.capacityUsage > DataManager.TARGET_THRESHOLDS.touristCapacity
              ? {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: "rgba(239,83,80,0.95)" },
                    { offset: 1, color: "rgba(239,83,80,0.3)" },
                  ]),
                }
              : {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: "rgba(0,229,204,0.9)" },
                    { offset: 1, color: "rgba(0,229,204,0.25)" },
                  ]),
                },
          borderRadius: [3, 3, 0, 0],
        })),
        barWidth: 14,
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

  charts.business.clear();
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

function stopElectricityAnimation() {
  if (electricityRafId) {
    cancelAnimationFrame(electricityRafId);
    electricityRafId = null;
  }
  if (electricityIntervalId) {
    clearInterval(electricityIntervalId);
    electricityIntervalId = null;
  }
}

function updateElectricityDisplay() {
  const data = currentSnapshot.electricity;
  const elData =
    currentRange === 1 ? appData.electricity1 : appData.electricity3;
  document.getElementById("electricityGrowth").textContent =
    `本月增长 +${elData.monthlyGrowth}%`;
  stopElectricityAnimation();
  startElectricityAnimation();
}

function startElectricityAnimation() {
  stopElectricityAnimation();
  const data = currentSnapshot.electricity;
  const el = document.getElementById("electricityNumber");
  if (!el || !data) return;
  const target =
    data.cumulative !== undefined ? data.cumulative : data.value * 10;
  const duration = 1500;
  const start = performance.now();
  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = (eased * target).toFixed(1);
    if (p < 1) {
      electricityRafId = requestAnimationFrame(frame);
    } else {
      electricityIntervalId = setInterval(() => {
        const cur = parseFloat(el.textContent);
        el.textContent = (cur + rand(0.05, 0.25)).toFixed(1);
      }, 3500);
    }
  }
  electricityRafId = requestAnimationFrame(frame);
}

function renderMap() {
  const el = document.getElementById("islandMap");
  if (!el) return;
  if (charts.map) {
    charts.map.dispose && charts.map.dispose();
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

  const shorelines = currentSnapshot.shorelines;
  let shorelinesSvg = "";
  shorelines.forEach((sl) => {
    const cx = sl.cx * 1000;
    const cy = sl.cy * 1000;
    const color = EFFECT_COLORS[sl.effect];
    const shortName = sl.name
      .replace("岸段", "")
      .replace("修复区", "")
      .slice(-5);
    const isTarget = targetMapPointId === sl.id;
    const isCompareA = compareA === sl.id;
    const isCompareB = compareB === sl.id;
    const extraClasses = [
      isTarget ? "targeted" : "",
      isCompareA || isCompareB ? "highlighted" : "",
    ]
      .filter(Boolean)
      .join(" ");

    let ringExtra = "";
    if (isCompareA || isCompareB) {
      const ringColor = isCompareA ? COMPARE_COLOR_A : COMPARE_COLOR_B;
      ringExtra = `<circle cx="${cx}" cy="${cy}" r="26" fill="none" stroke="${ringColor}" stroke-width="2.5" stroke-dasharray="4 3" opacity="0.9"><animate attributeName="r" values="22;30;22" dur="2s" repeatCount="indefinite"/></circle>`;
    }

    shorelinesSvg += `
      <g class="map-point shoreline-point ${extraClasses}" data-id="${sl.id}" style="cursor:pointer;">
        ${ringExtra}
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

  if (targetMapPointId) {
    setTimeout(() => {
      targetMapPointId = null;
    }, 4000);
  }

  el.querySelectorAll(".shoreline-point").forEach((node) => {
    node.addEventListener("click", () => {
      const id = node.getAttribute("data-id");
      const sl = currentSnapshot.shorelines.find((x) => x.id === id);
      const orig = appData.shorelines.find((x) => x.id === id);
      if (sl && orig) {
        const merged = { ...orig, ...sl, timeline: orig.timeline };
        showShorelineDetail(merged);
      }
    });
    node.addEventListener("mouseenter", () => {
      const c2 =
        node.querySelector("circle:nth-child(2)") ||
        node.querySelector("circle:nth-child(3)");
      if (c2) c2.setAttribute("r", "13");
    });
    node.addEventListener("mouseleave", () => {
      const c2 =
        node.querySelector("circle:nth-child(2)") ||
        node.querySelector("circle:nth-child(3)");
      if (c2) c2.setAttribute("r", "10");
    });
  });
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}
