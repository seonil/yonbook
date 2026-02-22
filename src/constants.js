export const STORAGE_KEY = "review-archive-v1";

export const moodMap = {
  great: { label: "좋음", emoji: "😄" },
  good: { label: "괜찮음", emoji: "🙂" },
  neutral: { label: "보통", emoji: "😐" },
  sad: { label: "아쉬움", emoji: "😢" },
};

export const statusMap = {
  wishlist: "위시리스트",
  in_progress: "진행중",
  completed: "완료",
  paused: "중단",
};

export const weekNames = ["일", "월", "화", "수", "목", "금", "토"];

export const fallbackCover =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#e8dcc5"/><stop offset="1" stop-color="#d6ece8"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" text-anchor="middle" fill="#5f6c7b" font-size="24" font-family="Arial">No Cover</text></svg>'
  );
