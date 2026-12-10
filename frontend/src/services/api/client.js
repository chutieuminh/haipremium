const API_URL = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "");
const productLogoAliases = {
  "adobe.png": "/logo/adobe-logo.jpg",
  "autodesk.png": "/logo/autodesk-logo.jpg",
  "canva.png": "/logo/canva-logo.jpg",
  "capcut.png": "/logo/capcut-logo.jpg",
  "chatgpt.png": "/logo/chatgpt-logo.jpg",
  "gemini.png": "/logo/gemini-logo.jpg",
  "meitu.png": "/logo/meitu-logo.jpg",
  "microsoft-365.png": "/logo/microsoft365-logo.jpg",
};
// Recognize original uploaded filenames for the catalog artwork bundled with the frontend.
const uploadedProductLogoAliases = {
  "020334cc-4a9b-4d10-a417-98cda9013e7c.jpg": "/logo/adobe-logo.jpg",
  "029a976f-7f84-4cca-aff8-918432354706.jpg": "/logo/microsoft365-logo.jpg",
  "38265795-ed9e-48f4-ab89-eff22efb96aa.jpg": "/logo/capcut-logo.jpg",
  "69396ad9-81cd-4dcf-bd08-0aa30d01ced9.jpg": "/logo/canva-logo.jpg",
  "819b695c-0c20-4408-a6fd-d5d3d0ce57a5.jpg": "/logo/meitu-logo.jpg",
  "ac5c909f-3104-4260-bfe3-3f03bb558593.jpg": "/logo/gemini-logo.jpg",
  "aedde6f9-1583-4393-9b9b-2642c5923678.jpg": "/logo/chatgpt-logo.jpg",
  "e0f09438-e82d-424b-8a9d-92dadb16a999.jpg": "/logo/autodesk-logo.jpg",
  "69cbaee9-10f0-4d5d-97e1-94f62ca2ff65.png": "/logo/bundle-logo.png",
  "c5177924-3690-44da-803e-c032c79ae7e9.png": "/logo/bundle-logo.png",
};
let accessToken = null;
let refreshPromise = null;
let sessionVersion = 0;
let sessionData = null;
const listeners = new Set();
const channel =
  typeof window !== "undefined" &&
  typeof window.BroadcastChannel !== "undefined"
    ? new window.BroadcastChannel("hp-auth-session-v3")
    : null;
const emitSession = (payload) => listeners.forEach((fn) => fn(payload));
export const subscribeSession = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const withAuthLock = (action) =>
  typeof navigator !== "undefined" && navigator.locks?.request
    ? navigator.locks.request("hp-auth-session-v3", action)
    : action();
export function publishSession(payload, reset = false) {
  if (reset) invalidateSession();
  sessionData = payload;
  setAccessToken(payload?.accessToken);
  emitSession(payload);
  channel?.postMessage({ payload, reset });
}
if (channel)
  channel.onmessage = ({ data }) => {
    if (!data || !Object.hasOwn(data, "payload")) return;
    const payload = data.payload;
    const changed =
      data.reset ||
      (sessionData?.user?.id != null &&
        payload?.user?.id !== sessionData.user.id);
    if (changed) invalidateSession();
    sessionData = payload;
    setAccessToken(payload?.accessToken);
    emitSession(payload);
  };
export const invalidateSession = () => {
  sessionVersion++;
  accessToken = null;
  refreshPromise = null;
  sessionData = null;
};

export const setAccessToken = (token) => {
  accessToken = token || null;
};
export const getAccessToken = () => accessToken;

const parseResponse = async (response) => {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : null;
  if (!response.ok) {
    const error = new Error(
      payload?.message || `Yêu cầu thất bại (${response.status}).`,
    );
    error.status = response.status;
    error.errors = payload?.errors || [];
    throw error;
  }
  return payload;
};

export const refreshAccessToken = async () => {
  if (!refreshPromise) {
    const version = sessionVersion;
    const originalToken = accessToken;
    const pending = Promise.resolve(
      withAuthLock(async () => {
        if (version !== sessionVersion)
          throw new Error("Phiên đăng nhập đã thay đổi.");
        // A different tab may have refreshed while this tab was waiting for the lock.
        if (accessToken && accessToken !== originalToken && sessionData)
          return sessionData;
        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        const payload = await parseResponse(response);
        if (version !== sessionVersion)
          throw new Error("Phiên đăng nhập đã thay đổi.");
        publishSession(payload.data);
        return payload.data;
      }),
    ).finally(() => {
      if (refreshPromise === pending) refreshPromise = null;
    });
    refreshPromise = pending;
  }
  return refreshPromise;
};

const request = async (path, options = {}) => {
  const {
    auth = false,
    retry = true,
    body,
    headers = {},
    responseType,
    signal,
    ...rest
  } = options;
  const version = sessionVersion;
  const requestHeaders = {
    Accept: responseType === "blob" ? "image/*" : "application/json",
    ...headers,
  };
  let requestBody = body;
  if (
    body !== undefined &&
    !(body instanceof FormData) &&
    typeof body !== "string"
  ) {
    requestHeaders["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }
  const sentToken = accessToken;
  if (auth && sentToken) requestHeaders.Authorization = `Bearer ${sentToken}`;

  try {
    const response = await fetch(`${API_URL}${path}`, {
      signal: signal ? (AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : signal) : AbortSignal.timeout(15000),
      credentials: "include",
      headers: requestHeaders,
      body: requestBody,
      ...rest,
    });
    if (auth && version !== sessionVersion)
      throw new Error("Phiên đăng nhập đã thay đổi.");
    if (response.status === 401 && auth && retry) {
      try {
        if (!accessToken || accessToken === sentToken)
          await refreshAccessToken();
      } catch (err) {
        if (err.status === 401 && version === sessionVersion) {
          publishSession(null, true);
        }
        throw err;
      }
      if (version !== sessionVersion)
        throw new Error("Phiên đăng nhập đã thay đổi.");
      return request(path, { ...options, retry: false });
    }
    if (responseType === "blob" && response.ok) {
      const blob = await response.blob();
      if (auth && version !== sessionVersion)
        throw new Error("Phiên đăng nhập đã thay đổi.");
      return blob;
    }
    return await parseResponse(response);
  } catch (error) {
    if (error.status === 401 && auth && !retry && version === sessionVersion) {
      publishSession(null, true);
    }
    if (error.name === "TimeoutError" || error.name === "AbortError")
      throw new Error("Máy chủ phản hồi quá lâu. Vui lòng kiểm tra lại.");
    if (error instanceof TypeError)
      throw new Error("Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.");
    throw error;
  }
};

const pendingPublicGets = new Map();
function get(path, options = {}) {
  if (Object.keys(options).length || !/^\/(products(?:\?|\/|$)|settings\/public$)/.test(path)) {
    return request(path, { ...options, method: "GET" });
  }
  if (pendingPublicGets.has(path)) return pendingPublicGets.get(path);
  const promise = request(path, { method: 'GET' }).finally(() => pendingPublicGets.delete(path));
  pendingPublicGets.set(path, promise);
  return promise;
}
export const api = {
  get,
  post: (path, body, options = {}) =>
    request(path, { ...options, method: "POST", body }),
  put: (path, body, options = {}) =>
    request(path, { ...options, method: "PUT", body }),
  patch: (path, body, options = {}) =>
    request(path, { ...options, method: "PATCH", body }),
  delete: (path, options = {}) =>
    request(path, { ...options, method: "DELETE" }),
};

export async function getAllPages(path, options = {}) {
  const separator = path.includes("?") ? "&" : "?";
  const first = await api.get(path + separator + "page=1", options);
  const items = [...first.data];
  for (let page = 2; page <= (first.pagination?.totalPages || 1); page++) {
    const next = await api.get(path + separator + "page=" + page, options);
    items.push(...next.data);
  }
  return { ...first, data: items };
}

export const assetUrl = (path) => {
  if (!path) return "";
  const uploadedLogo = path.match(/(?:^|\/)uploads\/products\/([^/?#]+)(?:[?#].*)?$/i);
  if (uploadedLogo && Object.hasOwn(uploadedProductLogoAliases, uploadedLogo[1])) return uploadedProductLogoAliases[uploadedLogo[1]];
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/assets/logos/")) {
    const filename = path.split("/").pop();
    if (productLogoAliases[filename]) return productLogoAliases[filename];
    // Retired catalog art is now represented by the brand icon.
    return "/assets/brand-icon.svg";
  }
  if (path === "/assets/brand-logo.svg") return "/assets/brand-icon.svg";
  if (path.startsWith("/assets/") || path.startsWith("/logo/")) return path;
  const origin = API_URL.replace(/\/api\/v1\/?$/, "");
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
};
