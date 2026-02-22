import { STORAGE_KEY } from "../constants.js";
import { isoDate, normalizeIsbn } from "../utils.js";

let store = loadStore();

export function getStore() {
  return store;
}

export function persistStore() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function getItemById(itemId) {
  return store.items.find((i) => i.id === itemId);
}

export function getItemReviews(itemId) {
  return store.reviews
    .filter((r) => r.itemId === itemId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function upsertItem(id, payload) {
  const normalizedPayload = {
    ...payload,
    isbn: normalizeIsbn(payload.isbn),
    genres: normalizeGenres(payload.genres),
    focusMinutes: Number(payload.focusMinutes || 0),
    reminderAt: payload.reminderAt || "",
  };

  if (id) {
    store.items = store.items.map((item) =>
      item.id === id ? { ...item, ...normalizedPayload } : item
    );
    return;
  }

  store.items.push({
    id: crypto.randomUUID(),
    ...normalizedPayload,
    createdAt: new Date().toISOString(),
  });
}

export function addReview({ itemId, mood, comment, rating, highlight, spoiler }) {
  store.reviews.push({
    id: crypto.randomUUID(),
    itemId,
    mood,
    comment,
    rating: Number(rating || 3),
    highlight: highlight || "",
    spoiler: Boolean(spoiler),
    createdAt: new Date().toISOString(),
  });

  store.items = store.items.map((item) =>
    item.id === itemId ? { ...item, updatedAt: new Date().toISOString() } : item
  );
}

export function addFocusMinutes(itemId, minutes) {
  const add = Math.max(0, Math.round(Number(minutes) || 0));
  if (!add) return;
  store.items = store.items.map((item) =>
    item.id === itemId
      ? {
          ...item,
          focusMinutes: Number(item.focusMinutes || 0) + add,
          updatedAt: new Date().toISOString(),
        }
      : item
  );
}

export function deleteItem(itemId) {
  store.items = store.items.filter((i) => i.id !== itemId);
  store.reviews = store.reviews.filter((r) => r.itemId !== itemId);
}

function loadStore() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item) => ({
            ...item,
            isbn: normalizeIsbn(item.isbn),
            genres: normalizeGenres(item.genres),
            focusMinutes: Number(item.focusMinutes || 0),
            reminderAt: item.reminderAt || "",
          }))
        : [],
      reviews: Array.isArray(parsed.reviews)
        ? parsed.reviews.map((review) => ({
            ...review,
            rating: Number(review.rating || 3),
            highlight: review.highlight || "",
            spoiler: Boolean(review.spoiler),
          }))
        : [],
    };
  }

  const now = isoDate(new Date());
  const demoItems = [
    {
      id: crypto.randomUUID(),
      type: "book",
      title: "아주 작은 습관의 힘",
      coverUrl: "",
      genres: ["자기계발"],
      focusMinutes: 0,
      reminderAt: "",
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
      genres: ["SF"],
      focusMinutes: 40,
      reminderAt: "",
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
      rating: 5,
      highlight: "우리는 답을 찾을 것이다. 언제나 그래왔듯이.",
      spoiler: false,
      createdAt: new Date().toISOString(),
    },
  ];

  return { items: demoItems, reviews: demoReviews };
}

function normalizeGenres(genres) {
  if (Array.isArray(genres)) {
    return genres.map((g) => String(g).trim()).filter(Boolean);
  }
  if (typeof genres === "string") {
    return genres
      .split(",")
      .map((g) => g.trim())
      .filter(Boolean);
  }
  return [];
}
