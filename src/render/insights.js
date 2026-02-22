import { moodMap, weekNames } from "../constants.js";
import { escapeHtml, formatDate, isoDate } from "../utils.js";

export function renderCompletionAnalytics(ui, { items, selectedYear, selectedMonth }) {
  const years = getCompletionYears(items);
  renderYearOptions(ui, years, selectedYear);

  const completed = items.filter((item) => item.status === "completed" && item.finishedAt);
  const filtered = completed.filter((item) => {
    const d = new Date(item.finishedAt);
    const yearMatch = selectedYear === "all" ? true : d.getFullYear() === Number(selectedYear);
    const monthMatch = selectedMonth === "all" ? true : d.getMonth() + 1 === Number(selectedMonth);
    return yearMatch && monthMatch;
  });

  const bookCount = filtered.filter((item) => item.type === "book").length;
  const movieCount = filtered.filter((item) => item.type === "movie").length;
  const totalCount = filtered.length;

  ui.completionStats.innerHTML = `
    <article class="stat-card"><span class="stat-label">완료 작품(필터)</span><span class="stat-value">${totalCount}</span></article>
    <article class="stat-card"><span class="stat-label">완료한 책</span><span class="stat-value">${bookCount}</span></article>
    <article class="stat-card"><span class="stat-label">완료한 영화</span><span class="stat-value">${movieCount}</span></article>
  `;

  renderMonthlyBreakdown(ui, completed, selectedYear);
  renderGenreBreakdown(ui, filtered);
  renderCompletionTrend(ui, completed, selectedYear);
}

export function renderInsightStats(ui, { items, reviews }) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const completedThisMonth = items.filter((item) => {
    if (!item.finishedAt) return false;
    const d = new Date(item.finishedAt);
    return d >= monthStart && d <= monthEnd;
  }).length;

  const moodCounts = getMoodCounts(reviews);
  const moodKeys = Object.keys(moodCounts);
  const mostMoodKey = moodKeys.sort((a, b) => moodCounts[b] - moodCounts[a])[0];
  const mostMood = moodCounts[mostMoodKey] > 0 ? `${moodMap[mostMoodKey].emoji} ${moodMap[mostMoodKey].label}` : "-";

  const avgDuration = calcAvgDurationDays(items);

  ui.insightStats.innerHTML = `
    <article class="stat-card"><span class="stat-label">이번달 완료</span><span class="stat-value">${completedThisMonth}</span></article>
    <article class="stat-card"><span class="stat-label">전체 감상 기록</span><span class="stat-value">${reviews.length}</span></article>
    <article class="stat-card"><span class="stat-label">가장 많은 기분</span><span class="stat-value">${mostMood}</span></article>
    <article class="stat-card"><span class="stat-label">평균 완주일</span><span class="stat-value">${avgDuration ? `${avgDuration}일` : "-"}</span></article>
  `;

  renderMoodChart(ui, moodCounts);
}

export function renderMoodChart(ui, moodCounts) {
  const total = Object.values(moodCounts).reduce((a, b) => a + b, 0);
  const rows = Object.entries(moodMap).map(([key, meta]) => {
    const count = moodCounts[key] || 0;
    const pct = total ? Math.round((count / total) * 100) : 0;

    return `
      <div class="mood-row">
        <span>${meta.emoji} ${meta.label}</span>
        <div class="mood-track"><div class="mood-fill" style="width:${pct}%"></div></div>
        <strong>${count}</strong>
      </div>
    `;
  });

  ui.moodChart.innerHTML = rows.join("") || "<p>감상 데이터가 없습니다.</p>";
}

export function renderCalendar({ ui, items, reviews, calendarAnchor, selectedDateKey, onSelectDate }) {
  ui.calendarTitle.textContent = `${calendarAnchor.getFullYear()}년 ${calendarAnchor.getMonth() + 1}월 기록`;

  const grid = [];
  weekNames.forEach((d) => grid.push(`<div class="weekday">${d}</div>`));

  const firstVisible = new Date(calendarAnchor);
  firstVisible.setDate(1 - firstVisible.getDay());

  const eventByDay = buildEventByDayMap(items, reviews);

  for (let i = 0; i < 42; i += 1) {
    const d = new Date(firstVisible);
    d.setDate(firstVisible.getDate() + i);
    const key = isoDate(d);
    const inMonth = d.getMonth() === calendarAnchor.getMonth();
    const events = eventByDay.get(key) || { start: 0, finish: 0, review: 0 };
    const titleBits = [];
    if (events.start) titleBits.push(`시작 ${events.start}`);
    if (events.finish) titleBits.push(`완료 ${events.finish}`);
    if (events.review) titleBits.push(`감상 ${events.review}`);

    grid.push(`
      <button type="button" data-date-key="${key}" class="calendar-cell ${inMonth ? "" : "is-dim"} ${selectedDateKey === key ? "is-selected" : ""}" title="${titleBits.join(" / ")}">
        <div class="day-num">${d.getDate()}</div>
        <div class="event-dots">
          ${events.start ? '<span class="dot start-dot"></span>' : ""}
          ${events.finish ? '<span class="dot finish-dot"></span>' : ""}
          ${events.review ? '<span class="dot review-dot"></span>' : ""}
        </div>
      </button>
    `);
  }

  ui.calendarGrid.innerHTML = grid.join("");
  ui.calendarGrid.querySelectorAll("[data-date-key]").forEach((cell) => {
    cell.addEventListener("click", () => onSelectDate(cell.getAttribute("data-date-key")));
  });
}

export function renderDayDetail(ui, { items, reviews, dateKey }) {
  if (!dateKey) {
    ui.dayDetail.innerHTML = "<h3>날짜를 선택하면 상세가 표시됩니다.</h3>";
    return;
  }

  const starts = items
    .filter((item) => item.startedAt && isoDate(new Date(item.startedAt)) === dateKey)
    .map((item) => `시작 · ${item.type === "book" ? "책" : "영화"} · ${escapeHtml(item.title)}`);

  const finishes = items
    .filter((item) => item.finishedAt && isoDate(new Date(item.finishedAt)) === dateKey)
    .map((item) => `완료 · ${item.type === "book" ? "책" : "영화"} · ${escapeHtml(item.title)}`);

  const reviewLines = reviews
    .filter((review) => isoDate(new Date(review.createdAt)) === dateKey)
    .map((review) => {
      const meta = moodMap[review.mood] || { emoji: "", label: "" };
      return `감상 · ${meta.emoji} ${meta.label} · ${escapeHtml(review.comment)}`;
    });

  const all = [...starts, ...finishes, ...reviewLines];
  if (!all.length) {
    ui.dayDetail.innerHTML = `<h3>${formatDate(dateKey)} 기록 없음</h3>`;
    return;
  }

  ui.dayDetail.innerHTML = `
    <h3>${formatDate(dateKey)} 상세</h3>
    <ul>${all.map((line) => `<li>${line}</li>`).join("")}</ul>
  `;
}

function buildEventByDayMap(items, reviews) {
  const map = new Map();

  function bump(dateStr, type) {
    if (!dateStr) return;
    const key = isoDate(new Date(dateStr));
    const entry = map.get(key) || { start: 0, finish: 0, review: 0 };
    entry[type] += 1;
    map.set(key, entry);
  }

  items.forEach((item) => {
    bump(item.startedAt, "start");
    bump(item.finishedAt, "finish");
  });

  reviews.forEach((review) => {
    bump(review.createdAt, "review");
  });

  return map;
}

function calcAvgDurationDays(items) {
  const days = items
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

function getMoodCounts(reviews) {
  const counts = { great: 0, good: 0, neutral: 0, sad: 0 };
  reviews.forEach((review) => {
    if (counts[review.mood] !== undefined) counts[review.mood] += 1;
  });
  return counts;
}

function getCompletionYears(items) {
  const years = new Set();
  items.forEach((item) => {
    if (!item.finishedAt) return;
    years.add(new Date(item.finishedAt).getFullYear());
  });
  return [...years].sort((a, b) => b - a);
}

function renderYearOptions(ui, years, selectedYear) {
  const current = String(new Date().getFullYear());
  const defaultYears = years.length ? years : [Number(current)];
  const options = [`<option value="all">전체</option>`]
    .concat(
      defaultYears.map((year) => {
        const value = String(year);
        const selected = selectedYear === value ? "selected" : "";
        return `<option value="${value}" ${selected}>${value}년</option>`;
      })
    )
    .join("");

  ui.insightYear.innerHTML = options;
}

function renderMonthlyBreakdown(ui, completedItems, selectedYear) {
  if (selectedYear === "all") {
    ui.monthlyBreakdown.innerHTML = "<p>월별 상세는 특정 연도를 선택하면 표시됩니다.</p>";
    return;
  }

  const year = Number(selectedYear);
  const monthly = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    books: 0,
    movies: 0,
  }));

  completedItems.forEach((item) => {
    const d = new Date(item.finishedAt);
    if (d.getFullYear() !== year) return;
    const bucket = monthly[d.getMonth()];
    if (item.type === "book") bucket.books += 1;
    if (item.type === "movie") bucket.movies += 1;
  });

  ui.monthlyBreakdown.innerHTML = `
    <h3>${year}년 월별 완료</h3>
    <div class="month-grid">
      ${monthly
        .map(
          (m) => `
        <article class="month-card">
          <strong>${m.month}월</strong>
          <span>책 ${m.books}</span>
          <span>영화 ${m.movies}</span>
        </article>
      `
        )
        .join("")}
    </div>
  `;
}

function renderGenreBreakdown(ui, completedItems) {
  const counts = new Map();
  completedItems.forEach((item) => {
    const genres = Array.isArray(item.genres) && item.genres.length ? item.genres : ["미분류"];
    genres.forEach((genre) => {
      const key = String(genre).trim() || "미분류";
      counts.set(key, (counts.get(key) || 0) + 1);
    });
  });

  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  if (!entries.length) {
    ui.genreBreakdown.innerHTML = "<p>완료 데이터가 없어 장르 비율을 계산할 수 없습니다.</p>";
    return;
  }

  ui.genreBreakdown.innerHTML = entries
    .map(([genre, count]) => {
      const pct = total ? Math.round((count / total) * 100) : 0;
      return `
        <div class="ratio-row">
          <span class="ratio-label">${escapeHtml(genre)}</span>
          <div class="ratio-track"><span class="ratio-fill" style="width:${pct}%"></span></div>
          <strong>${count}</strong>
        </div>
      `;
    })
    .join("");
}

function renderCompletionTrend(ui, completedItems, selectedYear) {
  const year = selectedYear === "all" ? new Date().getFullYear() : Number(selectedYear);
  const buckets = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    book: 0,
    movie: 0,
  }));

  completedItems.forEach((item) => {
    const d = new Date(item.finishedAt);
    if (d.getFullYear() !== year) return;
    const bucket = buckets[d.getMonth()];
    if (item.type === "book") bucket.book += 1;
    if (item.type === "movie") bucket.movie += 1;
  });

  const maxVal = Math.max(1, ...buckets.map((b) => b.book + b.movie));
  ui.completionTrend.innerHTML = `
    <p class="trend-caption">${year}년 기준</p>
    <div class="trend-bars">
      ${buckets
        .map((b) => {
          const total = b.book + b.movie;
          const height = Math.round((total / maxVal) * 92);
          return `
            <div class="trend-col" title="${b.month}월 · 책 ${b.book} / 영화 ${b.movie}">
              <div class="stack" style="height:${Math.max(8, height)}px">
                <span class="book-seg" style="height:${total ? (b.book / total) * 100 : 0}%"></span>
                <span class="movie-seg" style="height:${total ? (b.movie / total) * 100 : 0}%"></span>
              </div>
              <small>${b.month}</small>
            </div>
          `;
        })
        .join("")}
    </div>
    <p class="trend-legend"><span class="book-dot"></span>책 <span class="movie-dot"></span>영화</p>
  `;
}
