const STORAGE_KEY = "review-archive-v1";

const moodMap = {
  great: { label: "좋음", emoji: "😄" },
  good: { label: "괜찮음", emoji: "🙂" },
  neutral: { label: "보통", emoji: "😐" },
  sad: { label: "아쉬움", emoji: "😢" },
};

const statusMap = {
  in_progress: "진행중",
  completed: "완료",
  paused: "중단",
};

const weekNames = ["일", "월", "화", "수", "목", "금", "토"];

const fallbackCover =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#e8dcc5"/><stop offset="1" stop-color="#d6ece8"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" text-anchor="middle" fill="#5f6c7b" font-size="24" font-family="Arial">No Cover</text></svg>'
  );

const ui = {
  stats: document.getElementById("stats"),
  cards: document.getElementById("cards"),
  emptyState: document.getElementById("emptyState"),
  filterType: document.getElementById("filterType"),
  filterStatus: document.getElementById("filterStatus"),
  searchInput: document.getElementById("searchInput"),
  tabArchive: document.getElementById("tabArchive"),
  tabInsights: document.getElementById("tabInsights"),
  archiveView: document.getElementById("archiveView"),
  insightView: document.getElementById("insightView"),
  insightStats: document.getElementById("insightStats"),
  calendarTitle: document.getElementById("calendarTitle"),
  calendarGrid: document.getElementById("calendarGrid"),
  prevMonthBtn: document.getElementById("prevMonthBtn"),
  nextMonthBtn: document.getElementById("nextMonthBtn"),
  itemModal: document.getElementById("itemModal"),
  detailModal: document.getElementById("detailModal"),
  openItemModalBtn: document.getElementById("openItemModalBtn"),
  deleteItemBtn: document.getElementById("deleteItemBtn"),
  itemModalTitle: document.getElementById("itemModalTitle"),
  itemForm: document.getElementById("itemForm"),
  itemId: document.getElementById("itemId"),
  itemType: document.getElementById("itemType"),
  itemTitle: document.getElementById("itemTitle"),
  itemCoverUrl: document.getElementById("itemCoverUrl"),
  itemStatus: document.getElementById("itemStatus"),
  itemProgress: document.getElementById("itemProgress"),
  itemStartedAt: document.getElementById("itemStartedAt"),
  itemFinishedAt: document.getElementById("itemFinishedAt"),
  lookupInput: document.getElementById("lookupInput"),
  lookupBtn: document.getElementById("lookupBtn"),
  lookupResults: document.getElementById("lookupResults"),
  detailTitle: document.getElementById("detailTitle"),
  detailBody: document.getElementById("detailBody"),
  reviewForm: document.getElementById("reviewForm"),
  reviewItemId: document.getElementById("reviewItemId"),
  reviewMood: document.getElementById("reviewMood"),
  reviewComment: document.getElementById("reviewComment"),
};

const state = {
  activeTab: "archive",
  calendarAnchor: firstDayOfMonth(new Date()),
  lookupLoading: false,
};

let store = loadStore();

bindEvents();
render();

function bindEvents() {
  ui.openItemModalBtn.addEventListener("click", () => openItemModal());

  [ui.filterType, ui.filterStatus, ui.searchInput].forEach((el) => {
    el.addEventListener("input", renderCards);
  });

  ui.itemForm.addEventListener("submit", onSubmitItem);
  ui.reviewForm.addEventListener("submit", onSubmitReview);
  ui.deleteItemBtn.addEventListener("click", onDeleteItem);
  ui.lookupBtn.addEventListener("click", onLookupSearch);
  ui.lookupInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onLookupSearch();
    }
  });

  ui.tabArchive.addEventListener("click", () => setActiveTab("archive"));
  ui.tabInsights.addEventListener("click", () => setActiveTab("insights"));
  ui.prevMonthBtn.addEventListener("click", () => shiftCalendarMonth(-1));
  ui.nextMonthBtn.addEventListener("click", () => shiftCalendarMonth(1));

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
  });

  [ui.itemStatus, ui.itemProgress].forEach((el) => {
    el.addEventListener("input", syncStatusProgress);
  });

  [ui.itemModal, ui.detailModal].forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });
}

function setActiveTab(tab) {
  state.activeTab = tab;
  const isArchive = tab === "archive";

  ui.tabArchive.classList.toggle("active", isArchive);
  ui.tabInsights.classList.toggle("active", !isArchive);
  ui.archiveView.classList.toggle("hidden", !isArchive);
  ui.insightView.classList.toggle("hidden", isArchive);

  if (!isArchive) {
    renderInsights();
  }
}

function shiftCalendarMonth(delta) {
  state.calendarAnchor = new Date(
    state.calendarAnchor.getFullYear(),
    state.calendarAnchor.getMonth() + delta,
    1
  );
  renderCalendar();
}

function loadStore() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    };
  }

  const now = isoDate(new Date());
  const demoItems = [
    {
      id: crypto.randomUUID(),
      type: "book",
      title: "아주 작은 습관의 힘",
      coverUrl: "",
      status: "in_progress",
      progress: 45,
      startedAt: now,
      finishedAt: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: crypto.randomUUID(),
      type: "movie",
      title: "인터스텔라",
      coverUrl: "",
      status: "completed",
      progress: 100,
      startedAt: now,
      finishedAt: now,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  const demoReviews = [
    {
      id: crypto.randomUUID(),
      itemId: demoItems[1].id,
      mood: "great",
      comment: "세계관과 음악의 조합이 강렬했다.",
      createdAt: new Date().toISOString(),
    },
  ];

  return { items: demoItems, reviews: demoReviews };
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function render() {
  renderStats();
  renderCards();
  if (state.activeTab === "insights") {
    renderInsights();
  }
}

function renderStats() {
  const items = store.items;
  const inProgress = items.filter((i) => i.status === "in_progress").length;
  const completed = items.filter((i) => i.status === "completed").length;
  const paused = items.filter((i) => i.status === "paused").length;
  const avgProgress = items.length
    ? Math.round(items.reduce((sum, i) => sum + Number(i.progress || 0), 0) / items.length)
    : 0;

  ui.stats.innerHTML = `
    <article class="stat-card"><span class="stat-label">전체 작품</span><span class="stat-value">${items.length}</span></article>
    <article class="stat-card"><span class="stat-label">진행중</span><span class="stat-value">${inProgress}</span></article>
    <article class="stat-card"><span class="stat-label">완료</span><span class="stat-value">${completed}</span></article>
    <article class="stat-card"><span class="stat-label">중단</span><span class="stat-value">${paused}</span></article>
    <article class="stat-card"><span class="stat-label">평균 진행률</span><span class="stat-value">${avgProgress}%</span></article>
  `;
}

function renderCards() {
  const type = ui.filterType.value;
  const status = ui.filterStatus.value;
  const q = ui.searchInput.value.trim().toLowerCase();

  const filtered = store.items
    .filter((item) => (type === "all" ? true : item.type === type))
    .filter((item) => (status === "all" ? true : item.status === status))
    .filter((item) => item.title.toLowerCase().includes(q))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  ui.emptyState.classList.toggle("hidden", filtered.length > 0);
  ui.cards.innerHTML = "";

  filtered.forEach((item) => {
    const latestReview = getItemReviews(item.id)[0];
    const moodText = latestReview
      ? `${moodMap[latestReview.mood].emoji} ${moodMap[latestReview.mood].label}`
      : "기분 기록 없음";

    const article = document.createElement("article");
    article.className = "card";
    article.innerHTML = `
      <img class="cover" src="${escapeAttr(item.coverUrl || fallbackCover)}" alt="${escapeAttr(item.title)} 표지" onerror="this.src='${fallbackCover}'" />
      <div class="card-body">
        <div class="badges">
          <span class="badge">${item.type === "book" ? "책" : "영화"}</span>
          <span class="badge status-${item.status}">${statusMap[item.status]}</span>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <div class="progress-wrap">
          <div class="progress"><span style="width:${Number(item.progress)}%"></span></div>
        </div>
        <div class="meta">
          <span>진행률 ${Number(item.progress)}%</span>
          <span>시작 ${formatDate(item.startedAt)}</span>
          <span>완료 ${item.finishedAt ? formatDate(item.finishedAt) : "-"}</span>
          <span>${moodText}</span>
        </div>
      </div>
    `;
    article.addEventListener("click", () => openDetailModal(item.id));
    ui.cards.appendChild(article);
  });
}

function renderInsights() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const completedThisMonth = store.items.filter((item) => {
    if (!item.finishedAt) return false;
    const d = new Date(item.finishedAt);
    return d >= monthStart && d <= monthEnd;
  }).length;

  const moodCounts = { great: 0, good: 0, neutral: 0, sad: 0 };
  store.reviews.forEach((r) => {
    if (moodCounts[r.mood] !== undefined) moodCounts[r.mood] += 1;
  });

  const mostMoodKey = Object.keys(moodCounts).sort((a, b) => moodCounts[b] - moodCounts[a])[0];
  const mostMood = moodCounts[mostMoodKey] > 0 ? `${moodMap[mostMoodKey].emoji} ${moodMap[mostMoodKey].label}` : "-";

  const avgDuration = calcAvgDurationDays();

  ui.insightStats.innerHTML = `
    <article class="stat-card"><span class="stat-label">이번달 완료</span><span class="stat-value">${completedThisMonth}</span></article>
    <article class="stat-card"><span class="stat-label">전체 감상 기록</span><span class="stat-value">${store.reviews.length}</span></article>
    <article class="stat-card"><span class="stat-label">가장 많은 기분</span><span class="stat-value">${mostMood}</span></article>
    <article class="stat-card"><span class="stat-label">평균 완주일</span><span class="stat-value">${avgDuration ? `${avgDuration}일` : "-"}</span></article>
  `;

  renderCalendar();
}

function renderCalendar() {
  const anchor = state.calendarAnchor;
  ui.calendarTitle.textContent = `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월 기록`;

  const grid = [];
  weekNames.forEach((d) => grid.push(`<div class="weekday">${d}</div>`));

  const firstVisible = new Date(anchor);
  firstVisible.setDate(1 - firstVisible.getDay());

  const eventByDay = buildEventByDayMap();

  for (let i = 0; i < 42; i += 1) {
    const d = new Date(firstVisible);
    d.setDate(firstVisible.getDate() + i);
    const key = isoDate(d);
    const inMonth = d.getMonth() === anchor.getMonth();
    const events = eventByDay.get(key) || { start: 0, finish: 0, review: 0 };
    const titleBits = [];
    if (events.start) titleBits.push(`시작 ${events.start}`);
    if (events.finish) titleBits.push(`완료 ${events.finish}`);
    if (events.review) titleBits.push(`감상 ${events.review}`);

    grid.push(`
      <div class="calendar-cell ${inMonth ? "" : "is-dim"}" title="${titleBits.join(" / ")}">
        <div class="day-num">${d.getDate()}</div>
        <div class="event-dots">
          ${events.start ? '<span class="dot start-dot"></span>' : ""}
          ${events.finish ? '<span class="dot finish-dot"></span>' : ""}
          ${events.review ? '<span class="dot review-dot"></span>' : ""}
        </div>
      </div>
    `);
  }

  ui.calendarGrid.innerHTML = grid.join("");
}

function buildEventByDayMap() {
  const map = new Map();

  function bump(dateStr, type) {
    if (!dateStr) return;
    const key = isoDate(new Date(dateStr));
    const entry = map.get(key) || { start: 0, finish: 0, review: 0 };
    entry[type] += 1;
    map.set(key, entry);
  }

  store.items.forEach((item) => {
    bump(item.startedAt, "start");
    bump(item.finishedAt, "finish");
  });

  store.reviews.forEach((review) => {
    bump(review.createdAt, "review");
  });

  return map;
}

function calcAvgDurationDays() {
  const days = store.items
    .filter((item) => item.startedAt && item.finishedAt)
    .map((item) => {
      const start = new Date(item.startedAt);
      const finish = new Date(item.finishedAt);
      const diff = finish - start;
      return Math.max(1, Math.round(diff / (1000 * 60 * 60 * 24)));
    })
    .filter((v) => Number.isFinite(v));

  if (!days.length) return 0;
  return Math.round(days.reduce((a, b) => a + b, 0) / days.length);
}

function openItemModal(itemId = "") {
  ui.itemForm.reset();
  ui.itemId.value = "";
  ui.lookupInput.value = "";
  ui.lookupResults.innerHTML = "";
  ui.lookupResults.classList.add("hidden");
  ui.deleteItemBtn.classList.add("hidden");
  ui.itemModalTitle.textContent = "작품 추가";
  ui.itemStartedAt.value = isoDate(new Date());
  ui.itemProgress.value = 0;
  ui.itemStatus.value = "in_progress";

  if (itemId) {
    const item = store.items.find((i) => i.id === itemId);
    if (!item) return;
    ui.itemModalTitle.textContent = "작품 수정";
    ui.itemId.value = item.id;
    ui.itemType.value = item.type;
    ui.itemTitle.value = item.title;
    ui.itemCoverUrl.value = item.coverUrl || "";
    ui.itemStatus.value = item.status;
    ui.itemProgress.value = Number(item.progress);
    ui.itemStartedAt.value = item.startedAt || "";
    ui.itemFinishedAt.value = item.finishedAt || "";
    ui.deleteItemBtn.classList.remove("hidden");
  }

  ui.itemModal.classList.remove("hidden");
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
    const type = ui.itemType.value;
    const results = type === "book" ? await searchBooks(query) : await searchMovies(query);
    renderLookupResults(results);
  } catch (err) {
    ui.lookupResults.innerHTML = `<p>검색 실패: ${escapeHtml(err.message || "오류")}</p>`;
  } finally {
    state.lookupLoading = false;
    ui.lookupBtn.disabled = false;
    ui.lookupBtn.textContent = "검색";
  }
}

async function searchBooks(query) {
  const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(query)}&limit=8`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("도서 검색 응답 오류");
  const data = await res.json();
  return (data.docs || []).slice(0, 8).map((doc) => {
    const author = Array.isArray(doc.author_name) ? doc.author_name[0] : "작가 정보 없음";
    const cover = doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : fallbackCover;
    return {
      title: doc.title || "제목 없음",
      subtitle: author,
      coverUrl: cover,
    };
  });
}

async function searchMovies(query) {
  const url = `https://ko.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    `${query} 영화`
  )}&gsrlimit=8&prop=pageimages|description&piprop=thumbnail&pithumbsize=300&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("영화 검색 응답 오류");
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  return pages.slice(0, 8).map((p) => ({
    title: p.title || "제목 없음",
    subtitle: p.description || "영화 관련 문서",
    coverUrl: p?.thumbnail?.source || fallbackCover,
  }));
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
  const item = store.items.find((i) => i.id === itemId);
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
        <p><strong>시작일:</strong> ${formatDate(item.startedAt)}</p>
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
          <strong>${moodMap[r.mood].emoji} ${moodMap[r.mood].label} · ${formatDateTime(r.createdAt)}</strong>
          <p>${escapeHtml(r.comment)}</p>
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
}

function renderTimeline(item, reviews) {
  const lines = [`시작: ${formatDate(item.startedAt)}`];

  const middle = reviews.slice(0, 3).map((r) => {
    return `${formatDate(r.createdAt)} ${moodMap[r.mood].emoji} ${moodMap[r.mood].label}`;
  });

  lines.push(...middle);

  if (item.finishedAt) {
    lines.push(`완료: ${formatDate(item.finishedAt)}`);
  }

  return lines.map((line) => `<span>• ${escapeHtml(line)}</span>`).join("");
}

function onSubmitItem(e) {
  e.preventDefault();

  const id = ui.itemId.value;
  const progress = clampNumber(ui.itemProgress.value, 0, 100);
  let status = ui.itemStatus.value;
  let finishedAt = ui.itemFinishedAt.value;

  if (progress === 100 && status !== "completed") {
    status = "completed";
  }

  if (status === "completed" && !finishedAt) {
    finishedAt = isoDate(new Date());
  }

  if (status !== "completed") {
    finishedAt = "";
  }

  const payload = {
    type: ui.itemType.value,
    title: ui.itemTitle.value.trim(),
    coverUrl: ui.itemCoverUrl.value.trim(),
    status,
    progress,
    startedAt: ui.itemStartedAt.value,
    finishedAt,
    updatedAt: new Date().toISOString(),
  };

  if (!payload.title || !payload.startedAt) return;

  if (id) {
    store.items = store.items.map((item) =>
      item.id === id ? { ...item, ...payload } : item
    );
  } else {
    store.items.push({
      id: crypto.randomUUID(),
      ...payload,
      createdAt: new Date().toISOString(),
    });
  }

  persist();
  render();
  closeModal("itemModal");
}

function onSubmitReview(e) {
  e.preventDefault();
  const itemId = ui.reviewItemId.value;
  const comment = ui.reviewComment.value.trim();
  const mood = ui.reviewMood.value;

  if (!itemId || !comment) return;

  store.reviews.push({
    id: crypto.randomUUID(),
    itemId,
    mood,
    comment,
    createdAt: new Date().toISOString(),
  });

  store.items = store.items.map((item) =>
    item.id === itemId ? { ...item, updatedAt: new Date().toISOString() } : item
  );

  persist();
  ui.reviewForm.reset();
  openDetailModal(itemId);
  render();
}

function onDeleteItem() {
  const id = ui.itemId.value;
  if (!id) return;

  const ok = window.confirm("이 작품과 감상 기록을 모두 삭제할까요?");
  if (!ok) return;

  store.items = store.items.filter((i) => i.id !== id);
  store.reviews = store.reviews.filter((r) => r.itemId !== id);
  persist();
  render();
  closeModal("itemModal");
  closeModal("detailModal");
}

function syncStatusProgress() {
  const progress = clampNumber(ui.itemProgress.value, 0, 100);
  if (progress === 100) {
    ui.itemStatus.value = "completed";
    if (!ui.itemFinishedAt.value) {
      ui.itemFinishedAt.value = isoDate(new Date());
    }
  } else if (ui.itemStatus.value === "completed") {
    ui.itemStatus.value = "in_progress";
    ui.itemFinishedAt.value = "";
  }
}

function getItemReviews(itemId) {
  return store.reviews
    .filter((r) => r.itemId === itemId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function clampNumber(value, min, max) {
  const num = Number(value);
  if (Number.isNaN(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function formatDate(isoLike) {
  if (!isoLike) return "-";
  const d = new Date(isoLike);
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function formatDateTime(isoLike) {
  if (!isoLike) return "-";
  const d = new Date(isoLike);
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function firstDayOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#96;");
}
