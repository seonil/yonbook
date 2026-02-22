import { fallbackCover, moodMap, statusMap } from "../constants.js";
import { escapeAttr, escapeHtml, formatDate } from "../utils.js";

export function renderArchiveStats(ui, items) {
  const wishlist = items.filter((i) => i.status === "wishlist").length;
  const inProgress = items.filter((i) => i.status === "in_progress").length;
  const completed = items.filter((i) => i.status === "completed").length;
  const paused = items.filter((i) => i.status === "paused").length;
  const avgProgress = items.length
    ? Math.round(items.reduce((sum, i) => sum + Number(i.progress || 0), 0) / items.length)
    : 0;

  ui.stats.innerHTML = `
    <article class="stat-card"><span class="stat-label">전체 작품</span><span class="stat-value">${items.length}</span></article>
    <article class="stat-card"><span class="stat-label">위시리스트</span><span class="stat-value">${wishlist}</span></article>
    <article class="stat-card"><span class="stat-label">진행중</span><span class="stat-value">${inProgress}</span></article>
    <article class="stat-card"><span class="stat-label">완료</span><span class="stat-value">${completed}</span></article>
    <article class="stat-card"><span class="stat-label">중단</span><span class="stat-value">${paused}</span></article>
    <article class="stat-card"><span class="stat-label">평균 진행률</span><span class="stat-value">${avgProgress}%</span></article>
  `;
}

export function renderCards({
  ui,
  items,
  filterType,
  filterStatus,
  filterGenre,
  searchQuery,
  getItemReviews,
  onOpenDetail,
}) {
  const filtered = items
    .filter((item) => (filterType === "all" ? true : item.type === filterType))
    .filter((item) => (filterStatus === "all" ? true : item.status === filterStatus))
    .filter((item) => item.title.toLowerCase().includes(searchQuery))
    .filter((item) => {
      if (!filterGenre) return true;
      const haystack = (item.genres || []).join(" ").toLowerCase();
      return haystack.includes(filterGenre);
    })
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
          ${(item.genres || [])
            .slice(0, 2)
            .map((genre) => `<span class="badge">${escapeHtml(genre)}</span>`)
            .join("")}
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <div class="progress-wrap">
          <div class="progress"><span style="width:${Number(item.progress)}%"></span></div>
        </div>
        <div class="meta">
          <span>진행률 ${Number(item.progress)}%</span>
          <span>시작 ${formatDate(item.startedAt)}</span>
          <span>완료 ${item.finishedAt ? formatDate(item.finishedAt) : "-"}</span>
          <span>리마인더 ${item.reminderAt ? formatDate(item.reminderAt) : "-"}</span>
          <span>${moodText}</span>
        </div>
      </div>
    `;

    article.addEventListener("click", () => onOpenDetail(item.id));
    ui.cards.appendChild(article);
  });
}
