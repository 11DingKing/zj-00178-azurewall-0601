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

let currentFilters = {
  themeId: "all",
  areaId: "all",
  shorelineIds: [],
};

let activeHighlight = {
  type: null,
  id: null,
};

let favoriteViews = [];
let currentViewId = null;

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
  favoriteViews = DataManager.loadFavoriteViews();

  const savedState = DataManager.loadUIState();
  if (savedState) {
    currentRange = savedState.range || 1;
    compareA = savedState.compareA || null;
    compareB = savedState.compareB || null;
    if (savedState.filters) {
      currentFilters = { ...currentFilters, ...savedState.filters };
    }
    if (savedState.currentViewId !== undefined) {
      currentViewId = savedState.currentViewId;
    }
  if (savedState.activeHighlight && savedState.activeHighlight.type) {
    activeHighlight = { ...savedState.activeHighlight };
  }
  }

  applyDefaultFavoriteView();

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

  populateAreaFilter();
  initTimeDisplay();
  initCarousel();
  initRangeSwitch();
  initModal();
  initTimeline();
  initAlerts();
  initCompare();
  initGlobalFilters();
  initFavoriteViews();
  initLinkageHighlight();
  updateSnapshot();
  renderAll();
  populateCompareSelects();
  updateCompareSelectionUI();
  updateFavoriteViewSelect();
  updateFilterUI();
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

function applyDefaultFavoriteView() {
  if (currentViewId) {
    const v = favoriteViews.find((x) => x.id === currentViewId);
    if (v) {
      currentFilters = { ...v.filters };
      return;
    }
  }
  const def = favoriteViews.find((v) => v.isDefault);
  if (def) {
    currentFilters = { ...def.filters };
    currentViewId = def.id;
  }
}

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
    filters: currentFilters,
    currentViewId: currentViewId,
    activeHighlight: activeHighlight,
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
  const projectModal = document.getElementById("projectDetailModal");
  const viewsModal = document.getElementById("viewsModal");
  const saveViewModal = document.getElementById("saveViewModal");
  return (
    detailModal.classList.contains("active") ||
    compareModal.classList.contains("active") ||
    projectModal.classList.contains("active") ||
    viewsModal.classList.contains("active") ||
    saveViewModal.classList.contains("active")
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

  document.getElementById("addToCompareBtn").addEventListener("click", () => {
    if (!currentDetailShoreline) return;
    addToCompare(currentDetailShoreline.id);
  });

  document.getElementById("favoriteShorelineBtn").addEventListener("click", () => {
    if (!currentDetailShoreline) return;
    toggleShorelineFavorite(currentDetailShoreline.id);
  });

  const projectModal = document.getElementById("projectDetailModal");
  document.getElementById("projectModalClose").addEventListener("click", () => {
    projectModal.classList.remove("active");
    if (!isAnyModalOpen()) resumeBackgroundActivities();
  });
  projectModal.addEventListener("click", (e) => {
    if (e.target === projectModal) {
      projectModal.classList.remove("active");
      if (!isAnyModalOpen()) resumeBackgroundActivities();
    }
  });
  document.getElementById("projectBackBtn").addEventListener("click", () => {
    projectModal.classList.remove("active");
    modal.classList.add("active");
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

  const viewsModal = document.getElementById("viewsModal");
  document.getElementById("viewsModalClose").addEventListener("click", () => {
    viewsModal.classList.remove("active");
    if (!isAnyModalOpen()) resumeBackgroundActivities();
  });
  viewsModal.addEventListener("click", (e) => {
    if (e.target === viewsModal) {
      viewsModal.classList.remove("active");
      if (!isAnyModalOpen()) resumeBackgroundActivities();
    }
  });

  const saveViewModal = document.getElementById("saveViewModal");
  document.getElementById("saveViewModalClose").addEventListener("click", () => {
    saveViewModal.classList.remove("active");
  });
  saveViewModal.addEventListener("click", (e) => {
    if (e.target === saveViewModal) {
      saveViewModal.classList.remove("active");
    }
  });
  document.getElementById("cancelSaveViewBtn").addEventListener("click", () => {
    saveViewModal.classList.remove("active");
  });
  document.getElementById("confirmSaveViewBtn").addEventListener("click", handleSaveViewConfirm);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const modals = ["detailModal", "compareModal", "projectDetailModal", "viewsModal", "saveViewModal"];
      let wasOpen = false;
      modals.forEach((id) => {
        const m = document.getElementById(id);
        if (m.classList.contains("active")) {
          m.classList.remove("active");
          wasOpen = true;
        }
      });
      if (wasOpen && !isAnyModalOpen()) {
        resumeBackgroundActivities();
      }
    }
  });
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
    currentFilters,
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
  let alerts = currentSnapshot.alerts;

  if (activeHighlight.type === "area" && activeHighlight.id) {
    alerts = alerts.filter((a) => a.areaId === activeHighlight.id);
  } else if (activeHighlight.type === "shoreline" && activeHighlight.id) {
    alerts = alerts.filter((a) => a.targetId === activeHighlight.id);
  }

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
      const highlightClass =
        activeHighlight.id &&
        (activeHighlight.id === a.targetId || activeHighlight.id === a.areaId)
          ? "highlighted-shoreline"
          : "";
      return `
      <div class="alert-item type-${a.type} ${highlightClass}" data-target-type="${a.targetType}" data-target-id="${a.targetId}" data-area-id="${a.areaId}">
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
      setActiveHighlight("area", targetId);
      return;
    }
    return;
  }
  setActiveHighlight("shoreline", targetId);
  focusMapPoint(targetId);
}

function focusMapPoint(id) {
  targetMapPointId = id;
  renderMap();
}

function setActiveHighlight(type, id) {
  if (activeHighlight.type === type && activeHighlight.id === id) {
    activeHighlight = { type: null, id: null };
  } else {
    activeHighlight = { type, id };
  }
  persistUIState();
  renderAll();
  updateHighlightButton();
}

function clearActiveHighlight() {
  activeHighlight = { type: null, id: null };
  persistUIState();
  renderAll();
  updateHighlightButton();
}

function updateHighlightButton() {
  const btn = document.getElementById("clearHighlightBtn");
  if (!btn) return;
  if (activeHighlight.type) {
    btn.classList.remove("hidden");
  } else {
    btn.classList.add("hidden");
  }
}

function initLinkageHighlight() {
  const btn = document.getElementById("clearHighlightBtn");
  if (btn) {
    btn.addEventListener("click", clearActiveHighlight);
  }
}

function getHighlightAreaId() {
  if (activeHighlight.type === "area") return activeHighlight.id;
  if (activeHighlight.type === "shoreline") {
    const sl = appData.shorelines.find((s) => s.id === activeHighlight.id);
    return sl ? sl.areaId : null;
  }
  return null;
}

function showShorelineDetail(shoreline) {
  currentDetailShoreline = shoreline;
  if (!isAnyModalOpen()) pauseBackgroundActivities();
  document.getElementById("modalTitle").textContent =
    shoreline.name + " · 修复工程明细";

  const area = appData.areas.find((a) => a.id === shoreline.areaId);
  const areaName = area ? area.name : "未分配片区";
  const themeTags = shoreline.themes
    .map(
      (t) =>
        `<span class="detail-theme-tag theme-${t}">${DataManager.THEMES.find((x) => x.id === t)?.label || t}</span>`,
    )
    .join("");

  const favBtn = document.getElementById("favoriteShorelineBtn");
  const isFav = currentFilters.shorelineIds.includes(shoreline.id);
  favBtn.textContent = isFav ? "★ 已收藏" : "☆ 收藏";
  favBtn.classList.toggle("favorited", isFav);

  const scoreClass =
    shoreline.effectScore >= 85
      ? "highlight"
      : shoreline.effectScore >= 70
        ? ""
        : "warn";

  const body = document.getElementById("modalBody");
  body.innerHTML = `
        <div class="detail-section">
            <div class="detail-section-title">基本信息（${currentSnapshot.month}）</div>
            <div class="detail-grid">
                <div class="detail-item">
                    <div class="detail-label">修复成效评级</div>
                    <div class="detail-value ${scoreClass}">${DataManager.EFFECT_TEXT[shoreline.effect]} (${shoreline.effectScore.toFixed(1)}分)</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">所属片区</div>
                    <div class="detail-value">${areaName}</div>
                    <div class="detail-theme-tags">${themeTags}</div>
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
                    <div class="detail-label">工程投资</div>
                    <div class="detail-value">${shoreline.investment} 万元</div>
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
        <div class="detail-drill-row">
            <button class="drill-btn" id="drillToProjectBtn">
                <span>📊</span> 查看工程阶段与补砂批次明细
            </button>
        </div>
    `;
  document.getElementById("detailModal").classList.add("active");

  setTimeout(() => {
    const drillBtn = document.getElementById("drillToProjectBtn");
    if (drillBtn) {
      drillBtn.addEventListener("click", () => {
        document.getElementById("detailModal").classList.remove("active");
        showProjectDetail(shoreline);
      });
    }
  }, 30);
}

function showProjectDetail(shoreline) {
  if (!isAnyModalOpen()) pauseBackgroundActivities();
  document.getElementById("projectModalTitle").textContent =
    shoreline.name + " · 工程阶段与补砂批次明细";

  const body = document.getElementById("projectModalBody");
  const stagesHtml = shoreline.stages
    .map((st) => {
      const statusText = { done: "已完成", doing: "进行中", pending: "待启动" }[st.status];
      return `
      <div class="project-stage-item status-${st.status}">
        <div class="stage-header">
          <span class="stage-name">${st.name}</span>
          <span class="stage-status-tag ${st.status}">${statusText}</span>
        </div>
        <div class="stage-meta">
          <span>📅 ${st.startDate} ~ ${st.endDate}</span>
          <span>🏗 ${st.contractor}</span>
          <span>📐 ${st.engineer}</span>
        </div>
        <div class="stage-progress-bar">
          <div class="stage-progress-fill" style="width:${st.progress}%;"></div>
        </div>
        <div class="stage-progress-label">进度：${st.progress.toFixed(1)}%</div>
        <div class="stage-desc">${st.description}</div>
      </div>
    `;
    })
    .join("");

  const totalVolume = shoreline.sandBatches.reduce((s, b) => s + b.volume, 0);
  const batchAvgVolume = shoreline.sandBatches.length > 0 ? totalVolume / shoreline.sandBatches.length : 0;
  const batchQuality1 = shoreline.sandBatches.filter((b) => b.quality === "一级").length;
  const firstDate = shoreline.sandBatches.length > 0 ? shoreline.sandBatches[0].shipDate : "-";
  const lastDate = shoreline.sandBatches.length > 0 ? shoreline.sandBatches[shoreline.sandBatches.length - 1].shipDate : "-";

  const batchesHtml = shoreline.sandBatches
    .map(
      (b) => `
      <tr>
        <td>${b.batchNo}</td>
        <td>${b.shipDate}</td>
        <td>${b.volume.toFixed(2)} 万m³</td>
        <td>${b.vessel}</td>
        <td>${b.source}</td>
        <td><span class="batch-quality-tag ${b.quality === "一级" ? "level1" : "level2"}">${b.quality}</span></td>
        <td>${b.grainSize.toFixed(2)} mm</td>
      </tr>
    `,
    )
    .join("");

  body.innerHTML = `
    <div class="detail-section">
      <div class="section-sub-title">🏗 工程阶段进度</div>
      <div class="project-stage-list">
        ${stagesHtml}
      </div>
    </div>
    <div class="detail-section sand-batches-section">
      <div class="section-sub-title">🏖 补砂批次明细</div>
      <div class="sand-summary">
        <div class="sand-summary-item">
          <div class="sand-summary-label">累计补砂</div>
          <div class="sand-summary-value">${totalVolume.toFixed(2)} 万m³</div>
        </div>
        <div class="sand-summary-item">
          <div class="sand-summary-label">批次数量</div>
          <div class="sand-summary-value">${shoreline.sandBatches.length} 批</div>
        </div>
        <div class="sand-summary-item">
          <div class="sand-summary-label">一级砂占比</div>
          <div class="sand-summary-value">${((batchQuality1 / Math.max(1, shoreline.sandBatches.length)) * 100).toFixed(0)}%</div>
        </div>
        <div class="sand-summary-item">
          <div class="sand-summary-label">补砂周期</div>
          <div class="sand-summary-value" style="font-size:14px;">${firstDate}<br>~ ${lastDate}</div>
        </div>
      </div>
      <table class="batch-table">
        <thead>
          <tr>
            <th>批次</th>
            <th>发运日期</th>
            <th>补砂方量</th>
            <th>运输船舶</th>
            <th>取砂点</th>
            <th>砂质等级</th>
            <th>平均粒径</th>
          </tr>
        </thead>
        <tbody>
          ${batchesHtml}
        </tbody>
      </table>
    </div>
  `;
  document.getElementById("projectDetailModal").classList.add("active");
}

function renderAll() {
  renderStats();
  renderMap();
  renderCharts();
  renderAlerts();
  renderFilterBadges();
  updateHighlightButton();
}

function renderFilterBadges() {
  const badge = document.getElementById("filterActiveBadge");
  if (!badge) return;
  const parts = [];
  if (currentFilters.themeId !== "all") {
    const theme = DataManager.THEMES.find((t) => t.id === currentFilters.themeId);
    if (theme) parts.push(theme.label);
  }
  if (currentFilters.areaId !== "all") {
    const area = appData.areas.find((a) => a.id === currentFilters.areaId);
    if (area) parts.push(area.name);
  }
  if (currentFilters.shorelineIds && currentFilters.shorelineIds.length > 0) {
    parts.push(`收藏${currentFilters.shorelineIds.length}个岸段`);
  }
  if (activeHighlight.type) {
    if (activeHighlight.type === "area") {
      const a = appData.areas.find((x) => x.id === activeHighlight.id);
      if (a) parts.push(`聚焦：${a.name}`);
    } else if (activeHighlight.type === "shoreline") {
      const s = appData.shorelines.find((x) => x.id === activeHighlight.id);
      if (s) parts.push(`聚焦：${s.name}`);
    }
  }
  badge.textContent = parts.length > 0 ? parts.join(" · ") : "";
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

  const highlightAreaId = getHighlightAreaId();
  const vegHint = document.getElementById("vegetationActiveHint");
  if (vegHint) {
    if (highlightAreaId) {
      const data = v.byArea.find((b) => b.areaId === highlightAreaId);
      vegHint.textContent = data ? `已聚焦${data.areaName}：${data.rate}%` : "";
    } else {
      vegHint.textContent = "";
    }
  }

  const displayValue = highlightAreaId
    ? (v.byArea.find((b) => b.areaId === highlightAreaId)?.rate ?? v.overall)
    : v.overall;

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
                color: displayValue >= v.target ? "#66bb6a" : "#ef5350",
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
          color: displayValue >= v.target ? "#ffffff" : "#ff8a80",
        },
        data: [{ value: displayValue, name: "成活率" }],
      },
    ],
    graphic: [
      {
        type: "text",
        left: "center",
        bottom: 18,
        style: {
          text: `目标值: ${v.target}%  |  ${displayValue >= v.target ? "✓ 已达标" : "⚠ 未达标"}  |  点击片区查看`,
          fill: displayValue >= v.target ? "#66bb6a" : "#ef5350",
          fontSize: 11,
        },
      },
    ],
  });

  charts.vegetation.off("click");
  charts.vegetation.on("click", () => {
    showVegetationAreaPicker();
  });
}

function showVegetationAreaPicker() {
  const pickerId = "vegAreaPicker";
  let picker = document.getElementById(pickerId);
  if (picker) {
    picker.remove();
    return;
  }
  const el = document.getElementById("vegetationChart");
  if (!el) return;
  const v = currentSnapshot.vegetation;
  picker = document.createElement("div");
  picker.id = pickerId;
  picker.style.cssText = `
    position:absolute;
    top:8px;
    left:8px;
    right:8px;
    background:rgba(0,30,50,0.96);
    border:1px solid rgba(0,255,200,0.35);
    border-radius:8px;
    padding:10px;
    z-index:10;
    display:flex;
    flex-direction:column;
    gap:6px;
  `;
  const rows = v.byArea
    .map(
      (b) => `
    <div class="veg-area-row" data-area-id="${b.areaId}" style="
      display:flex;align-items:center;justify-content:space-between;
      padding:6px 10px;border-radius:4px;cursor:pointer;
      background:rgba(0,40,60,0.6);border:1px solid rgba(0,255,200,0.15);
      transition:all 0.2s;font-size:12px;color:#e0f7fa;
    " onmouseover="this.style.background='rgba(0,80,100,0.7)';this.style.borderColor='rgba(0,255,200,0.4)'" onmouseout="this.style.background='rgba(0,40,60,0.6)';this.style.borderColor='rgba(0,255,200,0.15)'">
      <span>${b.areaName}（${b.count}段）</span>
      <span style="color:#00e5cc;font-family:'Courier New',monospace;font-weight:bold;">${b.rate}%</span>
    </div>
  `,
    )
    .join("");
  picker.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
      <span style="color:#00e5cc;font-size:12px;font-weight:600;letter-spacing:1px;">选择片区查看</span>
      <span id="vegAreaClose" style="color:#80cbc4;cursor:pointer;font-size:14px;">✕</span>
    </div>
    ${rows}
  `;
  el.style.position = "relative";
  el.appendChild(picker);

  document.getElementById("vegAreaClose").addEventListener("click", () => picker.remove());
  picker.querySelectorAll(".veg-area-row").forEach((row) => {
    row.addEventListener("click", () => {
      const areaId = row.getAttribute("data-area-id");
      setActiveHighlight("area", areaId);
      picker.remove();
    });
  });
}

function renderTouristChart() {
  const el = document.getElementById("touristChart");
  if (!el) return;
  if (!charts.tourist) charts.tourist = echarts.init(el);

  const highlightAreaId = getHighlightAreaId();
  const data = currentSnapshot.allTourist || currentSnapshot.tourist;

  const touristHint = document.getElementById("touristActiveHint");
  if (touristHint) {
    if (highlightAreaId) {
      const a = appData.areas.find((x) => x.id === highlightAreaId);
      touristHint.textContent = a ? `已聚焦${a.name}` : "";
    } else {
      touristHint.textContent = "";
    }
  }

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
        data: data.map((d) => ({
          value: d.capacity,
          itemStyle: {
            opacity: highlightAreaId && d.id !== highlightAreaId ? 0.3 : 1,
          },
        })),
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
        data: data.map((d) => {
          const dimmed = highlightAreaId && d.id !== highlightAreaId;
          return {
            value: d.current,
            itemStyle: {
              ...(dimmed
                ? { opacity: 0.3 }
                : d.capacityUsage > DataManager.TARGET_THRESHOLDS.touristCapacity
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
                    }),
              borderRadius: [3, 3, 0, 0],
            },
          };
        }),
        barWidth: 14,
      },
    ],
  });

  charts.tourist.off("click");
  charts.tourist.on("click", (params) => {
    if (params.componentType === "series") {
      const idx = params.dataIndex;
      const item = data[idx];
      if (item && item.id) {
        setActiveHighlight("area", item.id);
      }
    }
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

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function renderMap() {
  const el = document.getElementById("islandMap");
  if (!el) return;

  const shorelines = currentSnapshot.shorelines;
  const areas = currentSnapshot.areas;
  const sites = appData.sites;

  const highlightAreaId = getHighlightAreaId();
  const highlightShorelineId =
    activeHighlight.type === "shoreline" ? activeHighlight.id : null;

  const mapW = 620;
  const mapH = 480;

  const areaPolygons = {
    area_0:
      "M420,80 L500,60 L560,100 L570,170 L510,200 L440,190 L400,140 Z",
    area_1:
      "M180,260 L260,240 L320,280 L310,360 L250,390 L180,370 L150,310 Z",
    area_2:
      "M60,120 L140,90 L200,120 L190,200 L130,230 L60,200 L40,150 Z",
    area_3:
      "M380,320 L460,290 L520,330 L510,410 L440,440 L370,410 L350,360 Z",
    area_4:
      "M280,60 L360,50 L400,90 L380,160 L310,180 L250,150 L240,100 Z",
  };

  const areaCenters = {
    area_0: { x: 485, y: 130 },
    area_1: { x: 235, y: 315 },
    area_2: { x: 115, y: 155 },
    area_3: { x: 440, y: 365 },
    area_4: { x: 320, y: 110 },
  };

  const slPoints = [
    { x: 490, y: 110 },
    { x: 100, y: 170 },
    { x: 510, y: 150 },
    { x: 260, y: 130 },
    { x: 220, y: 320 },
    { x: 160, y: 340 },
    { x: 450, y: 380 },
    { x: 390, y: 390 },
    { x: 320, y: 90 },
    { x: 280, y: 300 },
  ];

  let areaShapes = "";
  areas.forEach((area) => {
    const d = areaPolygons[area.id] || "";
    const isHighlighted = highlightAreaId === area.id;
    const dimmed = highlightAreaId && highlightAreaId !== area.id;
    const fillColor = isHighlighted
      ? "rgba(255,213,79,0.25)"
      : "rgba(0,229,204,0.08)";
    const strokeColor = isHighlighted
      ? "#ffd54f"
      : "rgba(0,229,204,0.35)";
    const opacity = dimmed ? 0.35 : 1;
    areaShapes += `
      <path class="map-area" d="${d}"
        fill="${fillColor}"
        stroke="${strokeColor}"
        stroke-width="1.5"
        opacity="${opacity}"
        data-area-id="${area.id}"
        style="cursor:pointer;transition:all 0.3s;" />
    `;
    const c = areaCenters[area.id];
    if (c) {
      areaShapes += `
        <text x="${c.x}" y="${c.y}"
          text-anchor="middle"
          fill="${isHighlighted ? "#ffd54f" : "#80cbc4"}"
          font-size="13"
          font-weight="600"
          opacity="${opacity}"
          style="pointer-events:none;letter-spacing:1px;">${area.name}</text>
      `;
    }
  });

  let pointShapes = "";
  shorelines.forEach((sl, i) => {
    const p = slPoints[i % slPoints.length];
    if (!p) return;
    const color = EFFECT_COLORS[sl.effect] || "#00e5cc";
    const isTarget = targetMapPointId === sl.id;
    const isHighlighted = highlightShorelineId === sl.id;
    const inHighlightArea =
      highlightAreaId && sl.areaId === highlightAreaId;
    const dimmed =
      (highlightAreaId && !inHighlightArea) ||
      (highlightShorelineId && !isHighlighted);

    const pulseR = isTarget || isHighlighted ? 18 : 14;
    const r = isTarget || isHighlighted ? 9 : 7;
    const strokeColor = isHighlighted ? "#ffd54f" : color;
    const strokeW = isHighlighted ? 3 : 2;
    const opacity = dimmed ? 0.3 : 1;

    pointShapes += `
      <g class="map-point ${isHighlighted ? "highlighted-shoreline" : ""} ${
      dimmed ? "dimmed" : ""
    } ${inHighlightArea ? "area-highlighted" : ""}"
        data-shoreline-id="${sl.id}"
        style="cursor:pointer;opacity:${opacity};transition:all 0.3s;">
        <circle cx="${p.x}" cy="${p.y}" r="${pulseR}"
          fill="none" stroke="${strokeColor}" stroke-width="1" opacity="0.5">
          <animate attributeName="r" values="${pulseR};${pulseR + 8};${pulseR}"
            dur="2.5s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.6;0;0.6"
            dur="2.5s" repeatCount="indefinite" />
        </circle>
        <circle cx="${p.x}" cy="${p.y}" r="${r}"
          fill="${color}" stroke="${strokeColor}" stroke-width="${strokeW}"
          filter="drop-shadow(0 0 6px ${strokeColor})" />
        <circle cx="${p.x}" cy="${p.y}" r="${r - 3}"
          fill="rgba(255,255,255,0.4)" />
        <text x="${p.x}" y="${p.y + r + 14}"
          text-anchor="middle"
          fill="${isHighlighted ? "#ffd54f" : "#e0f7fa"}"
          font-size="10"
          font-weight="500"
          style="pointer-events:none;text-shadow:0 0 4px rgba(0,0,0,0.8);">${sl.name.slice(-6)}</text>
      </g>
    `;
  });

  let siteShapes = "";
  sites.forEach((site, i) => {
    const sx = 70 + (i * 53) % 500;
    const sy = 60 + ((i * 71) % 380);
    siteShapes += `
      <g class="map-site" style="pointer-events:none;">
        <rect x="${sx - 5}" y="${sy - 5}" width="10" height="10"
          fill="#ffb74d" opacity="0.85"
          transform="rotate(45 ${sx} ${sy})" />
        <text x="${sx}" y="${sy + 16}" text-anchor="middle"
          fill="#ffcc80" font-size="9" opacity="0.8">${site.name.slice(0, 4)}</text>
      </g>
    `;
  });

  el.innerHTML = `
    <svg viewBox="0 0 ${mapW} ${mapH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="mapGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(0,229,204,0.15)" />
          <stop offset="100%" stop-color="rgba(0,229,204,0)" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <ellipse cx="${mapW / 2}" cy="${mapH / 2}" rx="${mapW / 2 - 10}" ry="${
    mapH / 2 - 10
  }" fill="url(#mapGlow)" />
      ${areaShapes}
      ${siteShapes}
      ${pointShapes}
    </svg>
  `;

  const badge = document.getElementById("mapFilterBadge");
  if (badge) {
    const parts = [];
    if (currentFilters.themeId !== "all") {
      const t = DataManager.THEMES.find(
        (x) => x.id === currentFilters.themeId,
      );
      if (t) parts.push(t.label);
    }
    if (currentFilters.areaId !== "all") {
      const a = appData.areas.find((x) => x.id === currentFilters.areaId);
      if (a) parts.push(a.name);
    }
    if (
      currentFilters.shorelineIds &&
      currentFilters.shorelineIds.length > 0
    ) {
      parts.push(`收藏${currentFilters.shorelineIds.length}段`);
    }
    badge.textContent = parts.length > 0 ? parts.join(" · ") : "";
  }

  el.querySelectorAll(".map-area").forEach((node) => {
    node.addEventListener("click", () => {
      const areaId = node.getAttribute("data-area-id");
      setActiveHighlight("area", areaId);
    });
    node.addEventListener("mouseenter", () => {
      node.setAttribute("fill", "rgba(255,213,79,0.2)");
    });
    node.addEventListener("mouseleave", () => {
      const areaId = node.getAttribute("data-area-id");
      const isHl = highlightAreaId === areaId;
      node.setAttribute(
        "fill",
        isHl ? "rgba(255,213,79,0.25)" : "rgba(0,229,204,0.08)",
      );
    });
  });

  el.querySelectorAll(".map-point").forEach((node) => {
    node.addEventListener("click", () => {
      const id = node.getAttribute("data-shoreline-id");
      const sl = appData.shorelines.find((s) => s.id === id);
      if (sl) {
        targetMapPointId = id;
        setActiveHighlight("shoreline", id);
        showShorelineDetail(sl);
      }
    });
  });

  if (targetMapPointId) {
    setTimeout(() => {
      targetMapPointId = null;
    }, 2000);
  }
}

function populateAreaFilter() {
  const sel = document.getElementById("areaFilterSelect");
  if (!sel) return;
  const opts =
    '<option value="all">全部片区</option>' +
    appData.areas
      .map((a) => `<option value="${a.id}">${a.name}</option>`)
      .join("");
  sel.innerHTML = opts;
}

function initGlobalFilters() {
  document.querySelectorAll(".theme-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const theme = chip.getAttribute("data-theme");
      currentFilters.themeId = theme;
      currentViewId = null;
      document
        .querySelectorAll(".theme-chip")
        .forEach((c) => c.classList.toggle("active", c === chip));
      updateSnapshot();
      renderAll();
      persistUIState();
      updateFavoriteViewSelect();
    });
  });

  const areaSel = document.getElementById("areaFilterSelect");
  if (areaSel) {
    areaSel.addEventListener("change", (e) => {
      currentFilters.areaId = e.target.value || "all";
      currentViewId = null;
      updateSnapshot();
      renderAll();
      persistUIState();
      updateFavoriteViewSelect();
    });
  }

  const resetBtn = document.getElementById("resetFilterBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      currentFilters = { themeId: "all", areaId: "all", shorelineIds: [] };
      currentViewId = null;
      clearActiveHighlight();
      updateFilterUI();
      updateSnapshot();
      renderAll();
      persistUIState();
      updateFavoriteViewSelect();
    });
  }
}

function updateFilterUI() {
  document.querySelectorAll(".theme-chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.theme === currentFilters.themeId);
  });
  const areaSel = document.getElementById("areaFilterSelect");
  if (areaSel) areaSel.value = currentFilters.areaId || "all";
}

function toggleShorelineFavorite(shorelineId) {
  const idx = currentFilters.shorelineIds.indexOf(shorelineId);
  if (idx >= 0) {
    currentFilters.shorelineIds.splice(idx, 1);
  } else {
    currentFilters.shorelineIds.push(shorelineId);
  }
  currentViewId = null;
  const favBtn = document.getElementById("favoriteShorelineBtn");
  if (favBtn && currentDetailShoreline) {
    const isFav = currentFilters.shorelineIds.includes(shorelineId);
    favBtn.textContent = isFav ? "★ 已收藏" : "☆ 收藏";
    favBtn.classList.toggle("favorited", isFav);
  }
  updateSnapshot();
  renderAll();
  persistUIState();
  updateFavoriteViewSelect();
}

function initFavoriteViews() {
  const saveBtn = document.getElementById("saveCurrentViewBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      document.getElementById("viewNameInput").value = "";
      document.getElementById("viewDescInput").value = "";
      document.getElementById("defaultViewCheck").checked = false;
      document.getElementById("saveViewModal").classList.add("active");
    });
  }

  const manageBtn = document.getElementById("manageViewsBtn");
  if (manageBtn) {
    manageBtn.addEventListener("click", openViewsModal);
  }

  const viewSel = document.getElementById("favoriteViewSelect");
  if (viewSel) {
    viewSel.addEventListener("change", (e) => {
      const viewId = e.target.value;
      if (!viewId) return;
      const v = favoriteViews.find((x) => x.id === viewId);
      if (v) {
        currentFilters = { ...v.filters };
        currentViewId = viewId;
        updateFilterUI();
        updateSnapshot();
        renderAll();
        persistUIState();
      }
    });
  }
}

function updateFavoriteViewSelect() {
  const sel = document.getElementById("favoriteViewSelect");
  if (!sel) return;
  let html = '<option value="">选择视图</option>';
  favoriteViews.forEach((v) => {
    const selected = v.id === currentViewId ? "selected" : "";
    html += `<option value="${v.id}" ${selected}>${
      v.isDefault ? "★ " : ""
    }${v.name}</option>`;
  });
  sel.innerHTML = html;
}

function handleSaveViewConfirm() {
  const nameInput = document.getElementById("viewNameInput");
  const descInput = document.getElementById("viewDescInput");
  const defaultCheck = document.getElementById("defaultViewCheck");
  const name = (nameInput.value || "").trim();
  if (!name) {
    nameInput.style.borderColor = "#ef5350";
    setTimeout(() => (nameInput.style.borderColor = ""), 1500);
    return;
  }
  const viewId = "view_" + Date.now();
  const newView = {
    id: viewId,
    name: name,
    description: (descInput.value || "").trim(),
    filters: { ...currentFilters },
    isDefault: defaultCheck.checked,
    createdAt: Date.now(),
  };
  if (newView.isDefault) {
    favoriteViews.forEach((v) => (v.isDefault = false));
  }
  favoriteViews.push(newView);
  DataManager.saveFavoriteViews(favoriteViews);
  currentViewId = viewId;
  document.getElementById("saveViewModal").classList.remove("active");
  updateFavoriteViewSelect();
  persistUIState();
}

function openViewsModal() {
  if (!isAnyModalOpen()) pauseBackgroundActivities();
  document.getElementById("viewsModal").classList.add("active");
  renderViewsModal();
}

function renderViewsModal() {
  const body = document.getElementById("viewsModalBody");
  if (!body) return;
  if (favoriteViews.length === 0) {
    body.innerHTML = `
      <div style="text-align:center;padding:40px 20px;color:#80cbc4;">
        <div style="font-size:36px;margin-bottom:12px;">☆</div>
        <div>暂无收藏视图</div>
        <div style="font-size:12px;margin-top:8px;opacity:0.7;">通过顶部"保存当前"按钮创建自定义视图</div>
      </div>
    `;
    return;
  }
  body.innerHTML = favoriteViews
    .map((v) => {
      const themeLabel =
        v.filters.themeId === "all"
          ? "全部主题"
          : DataManager.THEMES.find((t) => t.id === v.filters.themeId)
              ?.label || v.filters.themeId;
      const areaLabel =
        v.filters.areaId === "all"
          ? "全部片区"
          : appData.areas.find((a) => a.id === v.filters.areaId)?.name ||
            v.filters.areaId;
      const shorelinesLabel =
        v.filters.shorelineIds && v.filters.shorelineIds.length > 0
          ? `${v.filters.shorelineIds.length}个收藏岸段`
          : "";
      const filtersDesc = [themeLabel, areaLabel, shorelinesLabel]
        .filter(Boolean)
        .join(" · ");
      const defaultBadge = v.isDefault
        ? '<span class="view-default-badge">默认</span>'
        : "";
      return `
      <div class="view-item ${v.isDefault ? "is-default" : ""}" data-view-id="${v.id}">
        <div class="view-info">
          <div class="view-name">${v.name} ${defaultBadge}</div>
          <div class="view-desc">${v.description || "（无说明）"}</div>
          <div class="view-meta">${filtersDesc}</div>
        </div>
        <div class="view-actions">
          <button class="view-action-btn view-apply" data-view-id="${v.id}">应用</button>
          <button class="view-action-btn view-set-default" data-view-id="${v.id}">${v.isDefault ? "取消默认" : "设默认"}</button>
          <button class="view-action-btn view-delete" data-view-id="${v.id}">删除</button>
        </div>
      </div>
    `;
    })
    .join("");

  body.querySelectorAll(".view-apply").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = btn.getAttribute("data-view-id");
      const v = favoriteViews.find((x) => x.id === vid);
      if (v) {
        currentFilters = { ...v.filters };
        currentViewId = vid;
        updateFilterUI();
        updateSnapshot();
        renderAll();
        persistUIState();
        updateFavoriteViewSelect();
        document.getElementById("viewsModal").classList.remove("active");
        if (!isAnyModalOpen()) resumeBackgroundActivities();
      }
    });
  });

  body.querySelectorAll(".view-set-default").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = btn.getAttribute("data-view-id");
      favoriteViews.forEach((v) => {
        v.isDefault = v.id === vid ? !v.isDefault : false;
      });
      DataManager.saveFavoriteViews(favoriteViews);
      renderViewsModal();
      updateFavoriteViewSelect();
      persistUIState();
    });
  });

  body.querySelectorAll(".view-delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = btn.getAttribute("data-view-id");
      favoriteViews = favoriteViews.filter((v) => v.id !== vid);
      if (currentViewId === vid) currentViewId = null;
      DataManager.saveFavoriteViews(favoriteViews);
      renderViewsModal();
      updateFavoriteViewSelect();
      persistUIState();
    });
  });
}

function startElectricityAnimation() {
  stopElectricityAnimation();
  const data =
    currentRange === 1 ? appData.electricity1 : appData.electricity3;
  const history = data.history;
  const el = document.getElementById("electricityNumber");
  if (!el) return;

  const targetVal = history[currentMonthIdx]?.value || 0;
  const display = parseFloat(el.textContent) || 0;
  const from = Math.min(display, targetVal);
  const to = targetVal;
  const duration = 1200;
  const start = performance.now();

  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    const cur = from + (to - from) * eased;
    el.textContent = cur.toFixed(1);
    if (p < 1) {
      electricityRafId = requestAnimationFrame(frame);
    } else {
      electricityIntervalId = setInterval(() => {
        const jitter = rand(-0.3, 0.3);
        el.textContent = (to + jitter).toFixed(1);
      }, 800);
    }
  }
  electricityRafId = requestAnimationFrame(frame);
}