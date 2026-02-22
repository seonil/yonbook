import { fallbackCover, moodMap, statusMap } from "./constants.js";
import { getUI } from "./dom.js";
import { renderArchiveStats, renderCards } from "./render/archive.js";
import {
  renderCalendar,
  renderCompletionAnalytics,
  renderDayDetail,
  renderInsightStats,
} from "./render/insights.js";
import {
  findCoverByTitle,
  lookupBookByIsbn,
  searchBooks,
  searchMovies,
} from "./services/lookup.js";
import {
  addFocusMinutes,
  addReview,
  deleteItem,
  getItemById,
  getItemReviews,
  getStore,
  persistStore,
  upsertItem,
} from "./state/store.js";
import {
  clampNumber,
  escapeAttr,
  escapeHtml,
  firstDayOfMonth,
  formatDate,
  formatDateTime,
  isoDate,
  normalizeIsbn,
} from "./utils.js";

const ui = getUI();
const state = {
  activeTab: "archive",
  calendarAnchor: firstDayOfMonth(new Date()),
  selectedDateKey: "",
  selectedInsightYear: "all",
  selectedInsightMonth: "all",
  lookupLoading: false,
  scanRunning: false,
  scanFramePending: false,
  scanStream: null,
  scanRafId: null,
  scanMode: "",
  zxingReader: null,
  zxingControls: null,
  scanAuxRafId: null,
  scanCanvas: null,
  scanCtx: null,
  scanLastDetectAt: 0,
  scanLastHintAt: 0,
  focusTimerLeftSec: 0,
  focusTimerInterval: null,
};

bindEvents();
render();

function bindEvents() {
  on(ui.openItemModalBtn, "click", openTypePickerModal);
  on(ui.pickBookBtn, "click", () => openItemModal("", "book"));
  on(ui.pickMovieBtn, "click", () => openItemModal("", "movie"));

  [ui.filterType, ui.filterStatus, ui.searchInput, ui.filterGenre]
    .filter(Boolean)
    .forEach((el) => on(el, "input", renderCardsView));
  [ui.insightYear, ui.insightMonth]
    .filter(Boolean)
    .forEach((el) => on(el, "change", onChangeInsightFilter));

  on(ui.itemForm, "submit", onSubmitItem);
  on(ui.reviewForm, "submit", onSubmitReview);
  on(ui.deleteItemBtn, "click", onDeleteItem);
  on(ui.lookupBtn, "click", onLookupSearch);
  on(ui.coverLookupBtn, "click", onCoverLookup);
  on(ui.isbnLookupBtn, "click", onIsbnLookup);
  on(ui.generateTemplateBtn, "click", onGenerateTemplate);
  on(ui.startFocusBtn, "click", onStartFocusTimer);
  on(ui.stopFocusBtn, "click", onStopFocusTimer);
  on(ui.startScanBtn, "click", startBarcodeScan);
  on(ui.stopScanBtn, "click", stopBarcodeScan);
  on(ui.barcodeImageInput, "change", onBarcodeImageSelected);
  on(ui.itemType, "change", onChangeItemType);
  on(ui.lookupInput, "keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onLookupSearch();
    }
  });
  on(ui.isbnInput, "keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onIsbnLookup();
    }
  });

  on(ui.tabArchive, "click", () => setActiveTab("archive"));
  on(ui.tabInsights, "click", () => setActiveTab("insights"));
  on(ui.prevMonthBtn, "click", () => shiftCalendarMonth(-1));
  on(ui.nextMonthBtn, "click", () => shiftCalendarMonth(1));

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
  });

  [ui.itemStatus, ui.itemProgress].filter(Boolean).forEach((el) => on(el, "input", syncStatusProgress));

  [ui.typePickerModal, ui.itemModal, ui.detailModal].filter(Boolean).forEach((modal) => {
    on(modal, "click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });
}

function render() {
  const store = getStore();
  renderArchiveStats(ui, store.items);
  renderCardsView();

  if (state.activeTab === "insights") {
    renderInsightsView();
  }
}

function renderCardsView() {
  const store = getStore();
  renderCards({
    ui,
    items: store.items,
    filterType: ui.filterType?.value || "all",
    filterStatus: ui.filterStatus?.value || "all",
    filterGenre: ui.filterGenre?.value?.trim().toLowerCase() || "",
    searchQuery: ui.searchInput?.value?.trim().toLowerCase() || "",
    getItemReviews,
    onOpenDetail: openDetailModal,
  });
}

function renderInsightsView() {
  const store = getStore();
  renderCompletionAnalytics(ui, {
    items: store.items,
    selectedYear: state.selectedInsightYear,
    selectedMonth: state.selectedInsightMonth,
  });
  ui.insightYear.value = state.selectedInsightYear;
  ui.insightMonth.value = state.selectedInsightMonth;
  if (!ui.insightYear.value) {
    state.selectedInsightYear = "all";
    ui.insightYear.value = "all";
  }

  renderInsightStats(ui, { items: store.items, reviews: store.reviews });

  renderCalendar({
    ui,
    items: store.items,
    reviews: store.reviews,
    calendarAnchor: state.calendarAnchor,
    selectedDateKey: state.selectedDateKey,
    onSelectDate: (key) => {
      state.selectedDateKey = key;
      renderInsightsView();
    },
  });

  renderDayDetail(ui, {
    items: store.items,
    reviews: store.reviews,
    dateKey: state.selectedDateKey,
  });
}

function onChangeInsightFilter() {
  state.selectedInsightYear = ui.insightYear.value;
  state.selectedInsightMonth = ui.insightMonth.value;
  renderInsightsView();
}

function setActiveTab(tab) {
  state.activeTab = tab;
  const isArchive = tab === "archive";

  ui.tabArchive.classList.toggle("active", isArchive);
  ui.tabInsights.classList.toggle("active", !isArchive);
  ui.archiveView.classList.toggle("hidden", !isArchive);
  ui.insightView.classList.toggle("hidden", isArchive);

  if (!isArchive) renderInsightsView();
}

function shiftCalendarMonth(delta) {
  state.calendarAnchor = new Date(
    state.calendarAnchor.getFullYear(),
    state.calendarAnchor.getMonth() + delta,
    1
  );
  renderInsightsView();
}

function openTypePickerModal() {
  ui.typePickerModal?.classList.remove("hidden");
}

function openItemModal(itemId = "", preferredType = "") {
  closeModal("typePickerModal");
  ui.itemForm?.reset();
  if (ui.itemId) ui.itemId.value = "";
  if (ui.lookupInput) ui.lookupInput.value = "";
  if (ui.isbnInput) ui.isbnInput.value = "";
  setCoverStatus("제목 기준으로 자동 검색할 수 있습니다.");
  setScanStatus("대기 중");
  if (ui.lookupResults) {
    ui.lookupResults.innerHTML = "";
    ui.lookupResults.classList.add("hidden");
  }
  ui.deleteItemBtn?.classList.add("hidden");
  if (ui.itemModalTitle) ui.itemModalTitle.textContent = "작품 추가";
  if (ui.itemStartedAt) ui.itemStartedAt.value = isoDate(new Date());
  if (ui.itemProgress) ui.itemProgress.value = 0;
  if (ui.itemStatus) ui.itemStatus.value = "in_progress";
  if (ui.itemType) ui.itemType.value = preferredType || "book";
  if (ui.itemModalTitle) {
    ui.itemModalTitle.textContent =
      preferredType === "movie" ? "영화 추가" : preferredType === "book" ? "책 추가" : "작품 추가";
  }
  if (ui.itemReminderAt) ui.itemReminderAt.value = "";

  if (itemId) {
    const item = getItemById(itemId);
    if (!item) return;

    if (ui.itemModalTitle) ui.itemModalTitle.textContent = "작품 수정";
    if (ui.itemId) ui.itemId.value = item.id;
    if (ui.itemType) ui.itemType.value = item.type;
    if (ui.itemTitle) ui.itemTitle.value = item.title;
    if (ui.itemCoverUrl) ui.itemCoverUrl.value = item.coverUrl || "";
    if (ui.isbnInput) ui.isbnInput.value = item.isbn || "";
    if (ui.itemGenres) ui.itemGenres.value = (item.genres || []).join(", ");
    if (ui.itemStatus) ui.itemStatus.value = item.status;
    if (ui.itemProgress) ui.itemProgress.value = Number(item.progress);
    if (ui.itemStartedAt) ui.itemStartedAt.value = item.startedAt || "";
    if (ui.itemReminderAt) ui.itemReminderAt.value = item.reminderAt || "";
    if (ui.itemFinishedAt) ui.itemFinishedAt.value = item.finishedAt || "";
    ui.deleteItemBtn?.classList.remove("hidden");
  }

  onChangeItemType();
  ui.itemModal?.classList.remove("hidden");
}

async function onLookupSearch() {
  const query = ui.lookupInput.value.trim();
  if (!query || state.lookupLoading) return;

  state.lookupLoading = true;
  ui.lookupBtn.disabled = true;
  ui.lookupBtn.textContent = "검색중";
  ui.lookupResults.classList.remove("hidden");
  ui.lookupResults.innerHTML = "<p>검색 중...</p>";

  try {
    const results = ui.itemType.value === "book" ? await searchBooks(query) : await searchMovies(query);
    renderLookupResults(results);
  } catch (err) {
    ui.lookupResults.innerHTML = `<p>검색 실패: ${escapeHtml(err.message || "오류")}</p>`;
  } finally {
    state.lookupLoading = false;
    ui.lookupBtn.disabled = false;
    ui.lookupBtn.textContent = "검색";
  }
}

async function onCoverLookup() {
  const type = ui.itemType.value;
  const title = ui.itemTitle.value.trim();
  if (!title) {
    setCoverStatus("제목을 먼저 입력해 주세요.");
    return;
  }

  if (ui.coverLookupBtn) ui.coverLookupBtn.disabled = true;
  setCoverStatus("커버 자동 검색 중...");
  try {
    const coverUrl = await findCoverByTitle({ type, title });
    if (coverUrl) {
      ui.itemCoverUrl.value = coverUrl;
      setCoverStatus("커버 자동 입력 완료.");
    } else {
      setCoverStatus("자동으로 찾지 못했습니다. 제목을 더 구체적으로 입력해 보세요.");
    }
  } catch (err) {
    setCoverStatus(`커버 검색 실패: ${err.message || "오류"}`);
  } finally {
    if (ui.coverLookupBtn) ui.coverLookupBtn.disabled = false;
  }
}

function renderLookupResults(results) {
  if (!results.length) {
    ui.lookupResults.innerHTML = "<p>검색 결과가 없습니다.</p>";
    return;
  }

  ui.lookupResults.innerHTML = "";
  results.forEach((row) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lookup-item";
    btn.innerHTML = `
      <img src="${escapeAttr(row.coverUrl || fallbackCover)}" alt="후보 표지" onerror="this.src='${fallbackCover}'" />
      <span><strong>${escapeHtml(row.title)}</strong><br /><small>${escapeHtml(row.subtitle)}</small></span>
    `;

    btn.addEventListener("click", () => {
      ui.itemTitle.value = row.title;
      ui.itemCoverUrl.value = row.coverUrl || "";
      ui.lookupResults.classList.add("hidden");
      ui.lookupResults.innerHTML = "";
    });

    ui.lookupResults.appendChild(btn);
  });
}

function openDetailModal(itemId) {
  const item = getItemById(itemId);
  if (!item) return;

  const reviews = getItemReviews(itemId);
  ui.reviewItemId.value = item.id;
  ui.detailTitle.textContent = item.title;

  ui.detailBody.innerHTML = `
    <div class="detail-head">
      <img class="detail-cover" src="${escapeAttr(item.coverUrl || fallbackCover)}" alt="${escapeAttr(item.title)} 표지" onerror="this.src='${fallbackCover}'" />
      <div>
        <div class="badges">
          <span class="badge">${item.type === "book" ? "책" : "영화"}</span>
          <span class="badge status-${item.status}">${statusMap[item.status]}</span>
        </div>
        <p><strong>진행률:</strong> ${Number(item.progress)}%</p>
        <p><strong>ISBN:</strong> ${item.isbn ? escapeHtml(item.isbn) : "-"}</p>
        <p><strong>장르:</strong> ${(item.genres || []).length ? escapeHtml(item.genres.join(", ")) : "-"}</p>
        <p><strong>시작일:</strong> ${formatDate(item.startedAt)}</p>
        <p><strong>리마인더:</strong> ${item.reminderAt ? formatDate(item.reminderAt) : "-"}</p>
        <p><strong>누적 집중:</strong> ${Number(item.focusMinutes || 0)}분</p>
        <p><strong>완료일:</strong> ${item.finishedAt ? formatDate(item.finishedAt) : "-"}</p>
        <p><strong>최근 업데이트:</strong> ${formatDateTime(item.updatedAt)}</p>
        <div class="form-actions">
          <button type="button" class="btn" id="editItemBtn">작품 수정</button>
        </div>
      </div>
    </div>
    <div class="timeline">
      <strong>감상 타임라인</strong>
      ${renderTimeline(item, reviews)}
    </div>
    <div class="review-list">
      ${reviews
        .map(
          (r) => `
        <article class="review-item">
          <strong>★${"★".repeat(Math.max(1, Math.min(5, Number(r.rating || 0))))} · ${moodMap[r.mood].emoji} ${moodMap[r.mood].label} · ${formatDateTime(r.createdAt)}</strong>
          ${r.highlight ? `<p><em>“${escapeHtml(r.highlight)}”</em></p>` : ""}
          ${
            r.spoiler
              ? `<details><summary>스포일러 보기</summary><p>${escapeHtml(r.comment)}</p></details>`
              : `<p>${escapeHtml(r.comment)}</p>`
          }
        </article>
      `
        )
        .join("") || "<p>아직 감상 기록이 없습니다.</p>"}
    </div>
  `;

  document.getElementById("editItemBtn").addEventListener("click", () => {
    closeModal("detailModal");
    openItemModal(item.id);
  });

  ui.detailModal.classList.remove("hidden");
  resetFocusTimerUI(item);
}

function renderTimeline(item, reviews) {
  const lines = [`시작: ${formatDate(item.startedAt)}`];

  const middle = reviews.slice(0, 3).map((r) => {
    return `${formatDate(r.createdAt)} ${moodMap[r.mood].emoji} ${moodMap[r.mood].label}`;
  });

  lines.push(...middle);
  if (item.finishedAt) lines.push(`완료: ${formatDate(item.finishedAt)}`);

  return lines.map((line) => `<span>• ${escapeHtml(line)}</span>`).join("");
}

async function onSubmitItem(e) {
  e.preventDefault();

  const id = ui.itemId.value;
  const progress = clampNumber(ui.itemProgress.value, 0, 100);
  let status = ui.itemStatus.value;
  let finishedAt = ui.itemFinishedAt.value;

  if (progress === 100 && status !== "completed") status = "completed";
  if (status === "completed" && !finishedAt) finishedAt = isoDate(new Date());
  if (status !== "completed") finishedAt = "";

  const payload = {
    type: ui.itemType.value,
    title: ui.itemTitle.value.trim(),
    coverUrl: ui.itemCoverUrl.value.trim(),
    isbn: normalizeIsbn(ui.isbnInput.value),
    genres: parseGenres(ui.itemGenres.value),
    reminderAt: ui.itemReminderAt?.value || "",
    focusMinutes: Number(getItemById(id)?.focusMinutes || 0),
    status,
    progress,
    startedAt: ui.itemStartedAt.value,
    finishedAt,
    updatedAt: new Date().toISOString(),
  };

  if (!payload.title || !payload.startedAt) return;

  if (!payload.coverUrl) {
    setCoverStatus("저장 전 커버 자동 검색 중...");
    try {
      const autoCover = await findCoverByTitle({
        type: payload.type,
        title: payload.title,
      });
      if (autoCover) {
        payload.coverUrl = autoCover;
        ui.itemCoverUrl.value = autoCover;
        setCoverStatus("커버 자동 입력 후 저장했습니다.");
      } else {
        setCoverStatus("커버를 찾지 못해 기본 커버로 저장합니다.");
      }
    } catch (_) {
      setCoverStatus("커버 자동 검색에 실패해 기본 커버로 저장합니다.");
    }
  }

  upsertItem(id, payload);
  persistStore();
  render();
  closeModal("itemModal");
}

function onSubmitReview(e) {
  e.preventDefault();

  const itemId = ui.reviewItemId.value;
  const comment = ui.reviewComment.value.trim();
  const mood = ui.reviewMood.value;
  const rating = Number(ui.reviewRating?.value || 3);
  const highlight = (ui.reviewHighlight?.value || "").trim();
  const spoiler = Boolean(ui.reviewSpoiler?.checked);

  if (!itemId || !comment) return;

  addReview({ itemId, mood, comment, rating, highlight, spoiler });
  persistStore();

  ui.reviewForm.reset();
  openDetailModal(itemId);
  render();
}

function onDeleteItem() {
  const id = ui.itemId.value;
  if (!id) return;

  if (!window.confirm("이 작품과 감상 기록을 모두 삭제할까요?")) return;

  deleteItem(id);
  persistStore();
  render();
  closeModal("itemModal");
  closeModal("detailModal");
}

function syncStatusProgress() {
  const progress = clampNumber(ui.itemProgress.value, 0, 100);

  if (progress === 100) {
    ui.itemStatus.value = "completed";
    if (!ui.itemFinishedAt.value) ui.itemFinishedAt.value = isoDate(new Date());
    return;
  }

  if (ui.itemStatus.value === "completed") {
    ui.itemStatus.value = "in_progress";
    ui.itemFinishedAt.value = "";
  }
}

function closeModal(id) {
  if (id === "itemModal") stopBarcodeScan();
  if (id === "detailModal") onStopFocusTimer();
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

function parseGenres(input) {
  return String(input || "")
    .split(",")
    .map((g) => g.trim())
    .filter(Boolean);
}

function onChangeItemType() {
  const isBook = ui.itemType?.value === "book";
  if (ui.barcodeSection) ui.barcodeSection.classList.toggle("hidden", !isBook);
  if (!isBook) {
    stopBarcodeScan();
    setScanStatus("책 타입에서만 사용 가능합니다.");
  } else if (!state.scanRunning) {
    setScanStatus("대기 중");
  }
}

async function onIsbnLookup() {
  if (ui.itemType?.value !== "book") {
    setScanStatus("ISBN 조회는 책 타입에서만 가능합니다.");
    return;
  }

  const isbn = normalizeIsbn(ui.isbnInput?.value);
  if (!isbn) {
    setScanStatus("ISBN(10자리/13자리)을 입력해 주세요.");
    return;
  }

  setScanStatus("ISBN으로 책 정보를 조회 중...");
  try {
    const result = await lookupBookByIsbn(isbn);
    const applied = applyBookLookupResult(result);
    if (applied.titleRejected) {
      const finalTitle = ui.itemTitle?.value?.trim() || "";
      setScanStatus(
        finalTitle
          ? `등록 완료(제목 보호 적용): ${finalTitle}`
          : "로마자 변환 의심 제목을 차단했습니다. 제목을 직접 입력해 주세요."
      );
    } else {
      setScanStatus(`등록 완료: ${ui.itemTitle?.value?.trim() || result.title || "제목 없음"}`);
    }
  } catch (err) {
    setScanStatus(`조회 실패: ${err.message || "오류"}`);
  }
}

async function startBarcodeScan() {
  if (ui.itemType?.value !== "book") {
    setScanStatus("책 타입에서만 스캔할 수 있습니다.");
    return;
  }
  if (state.scanRunning) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    setScanStatus("이 브라우저는 카메라를 지원하지 않습니다.");
    return;
  }
  if (!window.isSecureContext) {
    setScanStatus("카메라 스캔은 HTTPS 또는 localhost에서만 동작합니다.");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    });

    state.scanRunning = true;
    state.scanStream = stream;
    prepareScanCanvas();
    await applyTrackOptimizations(stream);
    if (ui.scanVideo) {
      ui.scanVideo.srcObject = stream;
      ui.scanVideo.classList.remove("hidden");
      await ui.scanVideo.play();
    }

    if ("BarcodeDetector" in window) {
      const supported = await BarcodeDetector.getSupportedFormats();
      const targetFormats = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"].filter((f) =>
        supported.includes(f)
      );

      if (targetFormats.length) {
        state.scanMode = "native";
        setScanStatus("스캔 중... (native) 바코드를 화면 중앙에 크게 맞춰주세요.");
        startNativeScanLoop(targetFormats);
        return;
      }
    }

    state.scanMode = "zxing";
    setScanStatus("스캔 중... (fallback) 바코드를 화면 중앙에 크게 맞춰주세요.");
    await startZxingLoop();
    startHeuristicLoopForZxing();
  } catch (err) {
    stopBarcodeScan();
    setScanStatus(`카메라 시작 실패: ${err.message || "오류"} (사진 업로드 사용 가능)`);
  }
}

function stopBarcodeScan() {
  state.scanRunning = false;
  state.scanFramePending = false;
  if (state.scanRafId) {
    cancelAnimationFrame(state.scanRafId);
    state.scanRafId = null;
  }
  if (state.scanAuxRafId) {
    cancelAnimationFrame(state.scanAuxRafId);
    state.scanAuxRafId = null;
  }
  if (state.scanStream) {
    state.scanStream.getTracks().forEach((track) => track.stop());
    state.scanStream = null;
  }
  if (state.zxingControls) {
    state.zxingControls.stop();
    state.zxingControls = null;
  }
  if (state.zxingReader) {
    state.zxingReader = null;
  }
  state.scanMode = "";
  state.scanCanvas = null;
  state.scanCtx = null;
  state.scanLastDetectAt = 0;
  state.scanLastHintAt = 0;
  if (ui.scanVideo) {
    ui.scanVideo.pause();
    ui.scanVideo.srcObject = null;
    ui.scanVideo.classList.add("hidden");
  }
}

function startNativeScanLoop(targetFormats) {
  const detector = new BarcodeDetector({ formats: targetFormats });

  const scanLoop = async () => {
    if (!state.scanRunning) return;
    const hint = analyzeBarcodeLikelihood();
    updateScanHint(hint, "native");

    const now = Date.now();
    if (!state.scanFramePending && now - state.scanLastDetectAt > 110) {
      state.scanFramePending = true;
      state.scanLastDetectAt = now;
      try {
        const barcodesVideo = await detector.detect(ui.scanVideo);
        const firstVideo = Array.isArray(barcodesVideo) ? barcodesVideo[0] : null;
        if (firstVideo?.rawValue) {
          await handleBarcodeDetected(firstVideo.rawValue);
          return;
        }

        if (hint.looksLike && state.scanCanvas) {
          const barcodesCanvas = await detector.detect(state.scanCanvas);
          const firstCanvas = Array.isArray(barcodesCanvas) ? barcodesCanvas[0] : null;
          if (firstCanvas?.rawValue) {
            await handleBarcodeDetected(firstCanvas.rawValue);
            return;
          }
        }
      } catch (_) {
        // detect 실패 프레임은 무시하고 다음 프레임으로 진행
      } finally {
        state.scanFramePending = false;
      }
    }
    state.scanRafId = requestAnimationFrame(scanLoop);
  };

  state.scanRafId = requestAnimationFrame(scanLoop);
}

async function startZxingLoop() {
  const { BrowserMultiFormatReader } = await import("@zxing/browser");
  const reader = new BrowserMultiFormatReader();
  state.zxingReader = reader;

  state.zxingControls = await reader.decodeFromVideoDevice(undefined, ui.scanVideo, async (result, error) => {
    if (result) {
      await handleBarcodeDetected(result.getText());
      return;
    }
    if (error && error.name !== "NotFoundException") {
      setScanStatus("스캔 중... 카메라 각도/거리 조절 중 (fallback)");
    }
  });
}

function startHeuristicLoopForZxing() {
  const loop = () => {
    if (!state.scanRunning || state.scanMode !== "zxing") return;
    const hint = analyzeBarcodeLikelihood();
    updateScanHint(hint, "zxing");
    tryDecodeCanvasWithZxing(hint);
    state.scanAuxRafId = requestAnimationFrame(loop);
  };

  state.scanAuxRafId = requestAnimationFrame(loop);
}

async function handleBarcodeDetected(raw) {
  const isbn = normalizeIsbn(raw);
  if (!isbn) return;
  if (ui.isbnInput) ui.isbnInput.value = isbn;
  setScanStatus(`바코드 인식: ${isbn} (조회 중...)`);
  stopBarcodeScan();
  await onIsbnLookup();
}

function prepareScanCanvas() {
  if (!state.scanCanvas) {
    state.scanCanvas = document.createElement("canvas");
    state.scanCanvas.width = 640;
    state.scanCanvas.height = 360;
    state.scanCtx = state.scanCanvas.getContext("2d", { willReadFrequently: true });
  }
}

async function applyTrackOptimizations(stream) {
  const [track] = stream.getVideoTracks();
  if (!track || !track.getCapabilities || !track.applyConstraints) return;
  try {
    const caps = track.getCapabilities();
    const advanced = [];
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
      advanced.push({ focusMode: "continuous" });
    }
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) {
      advanced.push({ exposureMode: "continuous" });
    }
    if (caps.zoom && typeof caps.zoom.max === "number") {
      advanced.push({ zoom: Math.min(2, caps.zoom.max) });
    }
    if (advanced.length) {
      await track.applyConstraints({ advanced });
    }
  } catch (_) {
    // 일부 브라우저는 제약 적용을 지원하지 않음
  }
}

function analyzeBarcodeLikelihood() {
  if (!state.scanCtx || !state.scanCanvas) {
    return { looksLike: false, confidence: 0, stripeScore: 0, contrast: 0 };
  }
  if (!ui.scanVideo?.videoWidth || !ui.scanVideo?.videoHeight) {
    return { looksLike: false, confidence: 0, stripeScore: 0, contrast: 0 };
  }

  const vw = ui.scanVideo.videoWidth;
  const vh = ui.scanVideo.videoHeight;
  const sx = Math.floor(vw * 0.18);
  const sy = Math.floor(vh * 0.3);
  const sw = Math.floor(vw * 0.64);
  const sh = Math.floor(vh * 0.4);

  state.scanCtx.drawImage(ui.scanVideo, sx, sy, sw, sh, 0, 0, state.scanCanvas.width, state.scanCanvas.height);

  const image = state.scanCtx.getImageData(0, 0, state.scanCanvas.width, state.scanCanvas.height);
  const data = image.data;
  const w = state.scanCanvas.width;
  const h = state.scanCanvas.height;
  const step = 2;

  let mean = 0;
  let count = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const gray = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      mean += gray;
      count += 1;
    }
  }
  mean = count ? mean / count : 0;

  let variance = 0;
  let gx = 0;
  let gy = 0;
  for (let y = step; y < h; y += step) {
    for (let x = step; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const leftIdx = (y * w + (x - step)) * 4;
      const upIdx = ((y - step) * w + x) * 4;

      const g = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const gl = 0.299 * data[leftIdx] + 0.587 * data[leftIdx + 1] + 0.114 * data[leftIdx + 2];
      const gu = 0.299 * data[upIdx] + 0.587 * data[upIdx + 1] + 0.114 * data[upIdx + 2];

      variance += (g - mean) * (g - mean);
      gx += Math.abs(g - gl);
      gy += Math.abs(g - gu);
    }
  }

  const contrast = Math.sqrt(variance / Math.max(1, count));
  const stripeScore = gx / Math.max(1, gy);
  const confidence = Math.max(0, Math.min(99, Math.round((stripeScore - 1.1) * 38 + (contrast - 18) * 1.6)));
  const looksLike = stripeScore > 1.45 && contrast > 22;

  return { looksLike, confidence, stripeScore, contrast };
}

function updateScanHint(hint, mode) {
  const now = Date.now();
  if (now - state.scanLastHintAt < 350) return;
  state.scanLastHintAt = now;

  if (hint.looksLike) {
    setScanStatus(`바코드 패턴 감지됨(${hint.confidence}%) - 인식 시도 강화 중 (${mode})`);
  } else {
    setScanStatus(`스캔 중... 바코드를 중앙 60% 영역에 크게 맞춰주세요 (${mode})`);
  }
}

function tryDecodeCanvasWithZxing(hint) {
  if (!hint.looksLike) return;
  if (!state.zxingReader || !state.scanCanvas || state.scanFramePending) return;

  state.scanFramePending = true;
  try {
    const result = state.zxingReader.decodeFromCanvas(state.scanCanvas);
    const text = result?.getText?.() || "";
    if (text) {
      void handleBarcodeDetected(text);
    }
  } catch (_) {
    // 프레임 디코드 실패는 정상 케이스
  } finally {
    state.scanFramePending = false;
  }
}

async function onBarcodeImageSelected(e) {
  if (ui.itemType?.value !== "book") {
    setScanStatus("책 타입에서만 바코드 인식이 가능합니다.");
    return;
  }

  const file = e.target.files?.[0];
  if (!file) return;

  setScanStatus("이미지에서 바코드 인식 중...");
  try {
    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    const reader = new BrowserMultiFormatReader();
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      await handleBarcodeDetected(result?.getText?.() || "");
      if (!normalizeIsbn(ui.isbnInput?.value)) {
        setScanStatus("바코드는 인식됐지만 ISBN 형식이 아닙니다.");
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    setScanStatus(`이미지 인식 실패: ${err.message || "바코드를 찾지 못함"}`);
  } finally {
    if (ui.barcodeImageInput) ui.barcodeImageInput.value = "";
  }
}

function applyBookLookupResult(result) {
  let titleRejected = false;
  if (result.title && ui.itemTitle) {
    if (shouldOverrideTitle(ui.itemTitle.value, result.title)) {
      ui.itemTitle.value = result.title;
    } else {
      titleRejected = true;
    }
  }
  if (result.coverUrl && ui.itemCoverUrl) ui.itemCoverUrl.value = result.coverUrl;
  if (result.isbn && ui.isbnInput) ui.isbnInput.value = result.isbn;
  if (Array.isArray(result.genres) && result.genres.length && ui.itemGenres) {
    ui.itemGenres.value = dedupeGenres([...parseGenres(ui.itemGenres.value), ...result.genres]).join(", ");
  }
  return { titleRejected };
}

function dedupeGenres(genres) {
  const seen = new Set();
  return genres
    .map((g) => String(g).trim())
    .filter(Boolean)
    .filter((g) => {
      const key = g.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function shouldOverrideTitle(currentTitle, newTitle) {
  const cur = String(currentTitle || "").trim();
  const next = String(newTitle || "").trim();
  if (!next) return false;
  if (looksLikeKoreanRomanization(next) && !hasHangul(next)) return false;
  if (!cur) return true;

  const curHasHangul = hasHangul(cur);
  const nextHasHangul = hasHangul(next);

  if (curHasHangul && !nextHasHangul) return false;
  if (!curHasHangul && nextHasHangul) return true;
  return true;
}

function hasHangul(text) {
  return /[가-힣]/.test(String(text || ""));
}

function looksLikeKoreanRomanization(text) {
  const t = String(text || "");
  if (!t) return false;
  return /[ŭŏŬŎ]/.test(t) || /[a-z]{2,}\s+[a-z]{1,2}['’][a-z]/i.test(t);
}

function on(el, eventName, handler) {
  if (!el) return;
  el.addEventListener(eventName, handler);
}

function onGenerateTemplate() {
  const itemId = ui.reviewItemId?.value;
  const item = itemId ? getItemById(itemId) : null;
  if (!item || !ui.reviewComment) return;

  const statusText = statusMap[item.status] || "진행중";
  const template = [
    `왜 이 작품을 선택했는가: `,
    `가장 인상 깊었던 점: `,
    `아쉬웠던 점: `,
    `지금 내 상태와 연결된 생각: `,
    `한 줄 평: `,
    `[메모] 상태=${statusText}, 진행률=${item.progress}%`,
  ].join("\n");

  ui.reviewComment.value = template;
  if (ui.reviewHighlight && !ui.reviewHighlight.value) {
    ui.reviewHighlight.value = "기억하고 싶은 한 줄/장면";
  }
}

function onStartFocusTimer() {
  const itemId = ui.reviewItemId?.value;
  if (!itemId) return;
  if (state.focusTimerInterval) return;

  const mins = Math.max(1, Math.min(180, Number(ui.focusMinutesInput?.value || 25)));
  state.focusTimerLeftSec = mins * 60;
  updateFocusTimerDisplay();

  state.focusTimerInterval = setInterval(() => {
    state.focusTimerLeftSec -= 1;
    updateFocusTimerDisplay();
    if (state.focusTimerLeftSec <= 0) {
      clearInterval(state.focusTimerInterval);
      state.focusTimerInterval = null;
      addFocusMinutes(itemId, mins);
      persistStore();
      const item = getItemById(itemId);
      resetFocusTimerUI(item);
    }
  }, 1000);
}

function onStopFocusTimer() {
  if (state.focusTimerInterval) {
    clearInterval(state.focusTimerInterval);
    state.focusTimerInterval = null;
  }
  state.focusTimerLeftSec = 0;
  const itemId = ui.reviewItemId?.value;
  const item = itemId ? getItemById(itemId) : null;
  resetFocusTimerUI(item);
}

function updateFocusTimerDisplay() {
  if (!ui.focusTimerDisplay) return;
  const sec = Math.max(0, state.focusTimerLeftSec);
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  ui.focusTimerDisplay.textContent = `${mm}:${ss}`;
}

function resetFocusTimerUI(item) {
  if (ui.focusTimerDisplay) {
    const mins = Math.max(1, Math.min(180, Number(ui.focusMinutesInput?.value || 25)));
    ui.focusTimerDisplay.textContent = `${String(mins).padStart(2, "0")}:00`;
  }
  if (ui.focusSummary) {
    ui.focusSummary.textContent = `누적 집중 시간: ${Number(item?.focusMinutes || 0)}분`;
  }
}

function setScanStatus(text) {
  if (!ui.scanStatus) return;
  ui.scanStatus.textContent = text;
}

function setCoverStatus(text) {
  if (!ui.coverLookupStatus) return;
  ui.coverLookupStatus.textContent = text;
}
