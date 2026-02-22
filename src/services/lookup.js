import { fallbackCover } from "../constants.js";
import { normalizeIsbn } from "../utils.js";

const TMDB_API_KEY = "5e0f8b39a2f0718b77172707cc842c41";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p/w500";

export async function searchBooks(query) {
  const q = String(query || "").trim();
  if (!q) return [];

  const expandedQueries = expandBookQueries(q).slice(0, 3);
  const jobs = expandedQueries.flatMap((term) => [
    fetchOpenLibraryBooks(term, "title"),
    fetchOpenLibraryBooks(term, "q"),
    fetchGoogleBooksByTitle(term),
  ]);

  const settled = await Promise.allSettled(jobs);
  const merged = settled
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value);

  const deduped = dedupeBookRows(merged);
  if (deduped.length) return deduped.slice(0, 12);

  throw new Error("도서 검색 결과가 없습니다.");
}

export async function searchMovies(query) {
  const q = String(query || "").trim();
  if (!q) return [];

  const results = await fetchTmdbMovies(q);
  if (results.length) return results.slice(0, 12);

  throw new Error("영화 검색 결과가 없습니다.");
}

export async function lookupBookByIsbn(isbnRaw) {
  const isbn = normalizeIsbn(isbnRaw);
  if (!isbn) throw new Error("ISBN 형식이 올바르지 않습니다.");

  const [fromOpenLibrary, fromGoogle, fromGoogleKo] = await Promise.all([
    lookupFromOpenLibrary(isbn),
    lookupFromGoogleBooks(isbn, ""),
    lookupFromGoogleBooks(isbn, "ko"),
  ]);

  const candidates = [fromOpenLibrary, fromGoogle, fromGoogleKo].filter(Boolean);
  if (!candidates.length) throw new Error("책 정보를 찾지 못했습니다.");

  const picked = pickBestBookCandidate(candidates);
  if (!picked) throw new Error("책 정보를 찾지 못했습니다.");
  return picked;
}

export async function findCoverByTitle({ type, title }) {
  const q = String(title || "").trim();
  if (!q) return "";

  if (type === "book") {
    const bookCover = await findBookCover(q);
    if (bookCover) return bookCover;
  }

  if (type === "movie") {
    const movieCover = await findMovieCover(q);
    if (movieCover) return movieCover;
  }

  return "";
}

async function lookupFromOpenLibrary(isbn) {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(
    isbn
  )}&format=json&jscmd=data`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const key = `ISBN:${isbn}`;
  const book = data?.[key];
  if (!book) return null;

  return {
    title: book.title || "",
    subtitle: Array.isArray(book.authors) ? book.authors.map((a) => a?.name).filter(Boolean).join(", ") : "",
    coverUrl:
      book?.cover?.large ||
      book?.cover?.medium ||
      `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-L.jpg`,
    genres: Array.isArray(book.subjects) ? book.subjects.map((s) => s?.name).filter(Boolean).slice(0, 5) : [],
    isbn,
    source: "openlibrary",
  };
}

async function lookupFromGoogleBooks(isbn, langRestrict = "") {
  const extra = langRestrict ? `&langRestrict=${encodeURIComponent(langRestrict)}` : "";
  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(
    isbn
  )}&maxResults=3${extra}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const item = Array.isArray(data?.items) ? data.items[0] : null;
  const volume = item?.volumeInfo;
  if (!volume) return null;

  const thumb = volume?.imageLinks?.thumbnail || volume?.imageLinks?.smallThumbnail || "";

  return {
    title: volume.title || "",
    subtitle: Array.isArray(volume.authors) ? volume.authors.join(", ") : "",
    coverUrl: thumb ? thumb.replace("http://", "https://") : fallbackCover,
    genres: Array.isArray(volume.categories) ? volume.categories : [],
    isbn,
    source: `google${langRestrict ? `-${langRestrict}` : ""}`,
  };
}

async function findBookCover(title) {
  try {
    const open = await fetch(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=5`
    );
    if (open.ok) {
      const data = await open.json();
      const doc = (data.docs || []).find((d) => d.cover_i);
      if (doc?.cover_i) return `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
    }
  } catch (_) {
    // ignore
  }

  try {
    const google = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(title)}&maxResults=5`
    );
    if (google.ok) {
      const data = await google.json();
      const volume = (data.items || [])
        .map((item) => item?.volumeInfo)
        .find((v) => v?.imageLinks?.thumbnail || v?.imageLinks?.smallThumbnail);
      const thumb = volume?.imageLinks?.thumbnail || volume?.imageLinks?.smallThumbnail || "";
      if (thumb) return thumb.replace("http://", "https://");
    }
  } catch (_) {
    // ignore
  }

  return "";
}

async function findMovieCover(title) {
  try {
    const rows = await fetchTmdbMovies(title);
    const rowWithCover = rows.find((row) => row.coverUrl && row.coverUrl !== fallbackCover);
    if (rowWithCover) return rowWithCover.coverUrl;
  } catch (_) {
    // ignore
  }
  return "";
}

async function fetchTmdbMovies(query) {
  const url = `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&language=ko-KR&page=1`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();

    return (data.results || []).map((m) => {
      const year = m.release_date ? m.release_date.slice(0, 4) : "";
      const poster = m.poster_path ? `${TMDB_IMG_BASE}${m.poster_path}` : fallbackCover;
      return {
        title: m.title || m.original_title || "제목 없음",
        subtitle: year ? `${year}` : "",
        coverUrl: poster,
        genres: [],
      };
    });
  } catch (_) {
    return [];
  }
}

async function fetchOpenLibraryBooks(term, mode) {
  const base = "https://openlibrary.org/search.json";
  const url =
    mode === "title"
      ? `${base}?title=${encodeURIComponent(term)}&limit=10`
      : `${base}?q=${encodeURIComponent(term)}&limit=10`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.docs || []).slice(0, 10).map((doc) => {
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
  } catch (_) {
    return [];
  }
}

async function fetchGoogleBooksByTitle(term) {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
    `intitle:${term}`
  )}&maxResults=10`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.items || []).map((item) => {
      const volume = item?.volumeInfo || {};
      const thumb = volume?.imageLinks?.thumbnail || volume?.imageLinks?.smallThumbnail || "";
      return {
        title: volume.title || "제목 없음",
        subtitle: Array.isArray(volume.authors) ? volume.authors.join(", ") : "작가 정보 없음",
        coverUrl: thumb ? thumb.replace("http://", "https://") : fallbackCover,
      };
    });
  } catch (_) {
    return [];
  }
}

function dedupeBookRows(rows) {
  const seen = new Set();
  return rows
    .map((row) => ({
      title: String(row?.title || "").trim(),
      subtitle: String(row?.subtitle || "").trim(),
      coverUrl: String(row?.coverUrl || "").trim() || fallbackCover,
    }))
    .filter((row) => row.title)
    .filter((row) => {
      const key = `${normalizeText(row.title)}|${normalizeText(row.subtitle)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => scoreBookRow(b) - scoreBookRow(a));
}

function scoreBookRow(row) {
  let score = 0;
  if (row.coverUrl && row.coverUrl !== fallbackCover) score += 2;
  if (row.subtitle && row.subtitle !== "작가 정보 없음") score += 1;
  if (row.title.length > 1) score += 1;
  return score;
}

function expandBookQueries(query) {
  const q = query.trim();
  const noSpaces = q.replace(/\s+/g, " ");
  const compact = q.replace(/\s+/g, "");
  const alias = getBookAlias(q);

  return [...new Set([q, noSpaces, compact, alias].filter(Boolean))];
}

function getBookAlias(query) {
  const map = {
    싯다르타: "Siddhartha",
    어린왕자: "The Little Prince",
    데미안: "Demian",
    연금술사: "The Alchemist",
  };
  return map[query] || "";
}

function normalizeText(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9가-힣]/g, "");
}

function pickBestBookCandidate(candidates) {
  const deduped = dedupeBookCandidates(candidates);
  if (!deduped.length) return null;
  return deduped.sort((a, b) => scoreBookCandidate(b) - scoreBookCandidate(a))[0];
}

function dedupeBookCandidates(candidates) {
  const seen = new Set();
  return candidates
    .map((c) => ({
      title: String(c?.title || "").trim(),
      subtitle: String(c?.subtitle || "").trim(),
      coverUrl: String(c?.coverUrl || "").trim() || fallbackCover,
      genres: Array.isArray(c?.genres) ? c.genres : [],
      isbn: String(c?.isbn || "").trim(),
      source: String(c?.source || "").trim(),
    }))
    .filter((c) => c.title)
    .filter((c) => {
      const key = `${normalizeText(c.title)}|${c.isbn}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function scoreBookCandidate(c) {
  let score = 0;
  if (hasHangul(c.title)) score += 20;
  if (c.source.includes("ko")) score += 8;
  if (c.coverUrl && c.coverUrl !== fallbackCover) score += 4;
  if (c.subtitle) score += 2;
  if (looksLikeKoreanRomanization(c.title) && !hasHangul(c.title)) score -= 10;
  if (c.source.startsWith("openlibrary")) score += 1;
  return score;
}

function hasHangul(text) {
  return /[가-힣]/.test(String(text || ""));
}

function looksLikeKoreanRomanization(text) {
  const t = String(text || "");
  if (!t) return false;
  // e.g. Mal ŭi p'umkyŏk
  if (/[ŭŏŬŎ]/.test(t)) return true;
  if (/[a-z]{2,}\s+[a-z]{1,2}['’][a-z]/i.test(t)) return true;
  return false;
}
