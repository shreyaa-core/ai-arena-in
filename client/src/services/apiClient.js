function readCookie(name) {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

let renewing = null;

/** A login lasts 15 minutes and is renewed with a cookie that lasts longer. */
function renewLogin() {
  renewing ??= apiRequest("/api/auth/refresh", { method: "POST" })
    .then(() => true, () => false)
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

export async function apiRequest(path, options = {}) {
  try {
    return await send(path, options);
  } catch (err) {
    const canRenew = err.status === 401 && !options.token && readCookie("ai_arena_csrf");
    const signsIn = /^\/api\/auth\/(login|register|refresh|logout)$/.test(path);
    if (!canRenew || signsIn || !(await renewLogin())) throw err;
    return send(path, options);
  }
}

async function send(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method !== "GET") {
    const csrf = readCookie("ai_arena_csrf");
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  const res = await fetch(path, {
    method,
    headers,
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) => apiRequest("/api/auth/register", { method: "POST", body: payload }),
  login: (payload) => apiRequest("/api/auth/login", { method: "POST", body: payload }),
  logout: () => apiRequest("/api/auth/logout", { method: "POST" }),
  me: () => apiRequest("/api/auth/me"),
  updateMe: (payload) => apiRequest("/api/auth/me", { method: "PATCH", body: payload }),
  requestChallenge: (payload) => apiRequest("/api/challenges/request", { method: "POST", body: payload }),
  submitChallenge: (payload) => apiRequest("/api/challenges/submit", { method: "POST", body: payload }),
  consumeUnlock: (payload) => apiRequest("/api/challenges/consume-unlock", { method: "POST", body: payload }),
  gameState: () => apiRequest("/api/game/state"),
  equipmentCatalog: () => apiRequest("/api/game/equipment"),
  saveLoadout: (payload) => apiRequest("/api/game/loadout", { method: "POST", body: payload }),
  completeMatch: (payload) => apiRequest("/api/game/matches/complete", { method: "POST", body: payload }),
  cityPass: () => apiRequest("/api/city/pass", { method: "POST" }),
  buyItem: (payload) => apiRequest("/api/game/shop/buy", { method: "POST", body: payload }),
  claimDaily: () => apiRequest("/api/game/daily-bonus", { method: "POST" }),
  leaderboard: () => apiRequest("/api/game/leaderboard"),
};
