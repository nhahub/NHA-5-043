const BASE_URL = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;

let accessToken = null;
let refreshing = null;
let onSessionExpired = () => {};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const setAccessToken = (token) => {
  accessToken = token;
};

export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

export function refreshAccessToken() {
  if (!refreshing) {
    refreshing = fetch(`${BASE_URL}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => (res.ok ? (await res.json()).data.token : null))
      .catch(() => null)
      .then((token) => {
        accessToken = token;
        refreshing = null;
        return token;
      });
  }
  return refreshing;
}

async function send(path, { method = "GET", body, query } = {}) {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }

  const isForm = body instanceof FormData;
  const headers = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

  try {
    return await fetch(url, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
}

export async function request(path, options = {}) {
  let res = await send(path, options);

  if (res.status === 401 && accessToken && !path.startsWith("/auth/")) {
    const token = await refreshAccessToken();
    if (!token) {
      onSessionExpired();
      throw new ApiError("Your session has expired. Please sign in again.", 401);
    }
    res = await send(path, options);
  }

  if (res.status === 204) return null;

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = json?.error?.message || "Something went wrong. Please try again.";
    throw new ApiError(message, res.status);
  }
  return options.withMeta ? { data: json.data, meta: json.meta } : json.data;
}

export async function getAllPages(path, pick, query = {}) {
  const items = [];
  let page = 1;
  let totalPages;
  do {
    const { data, meta } = await request(path, { query: { ...query, page, limit: 50 }, withMeta: true });
    items.push(...pick(data));
    totalPages = meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return items;
}

export const api = {
  request,
  get: (path, query) => request(path, { query }),
  post: (path, body) => request(path, { method: "POST", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  delete: (path, body) => request(path, { method: "DELETE", body }),
};
