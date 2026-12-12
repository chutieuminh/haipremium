import { API_URL } from './config.js';
import { parseResponse } from './response.js';
import { getAccessToken, getSessionVersion, publishSession, refreshAccessToken } from './session.js';

export { assetUrl } from './assets.js';
export {
  getAccessToken, invalidateSession, publishSession, refreshAccessToken,
  setAccessToken, subscribeSession, updateSessionUser, withAuthLock,
} from './session.js';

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
  const version = getSessionVersion();
  const requestHeaders = {
    Accept: responseType === "blob" ? "*/*" : "application/json",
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
  const sentToken = getAccessToken();
  if (auth && sentToken) requestHeaders.Authorization = `Bearer ${sentToken}`;

  try {
    const response = await fetch(`${API_URL}${path}`, {
      signal: signal ? (AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : signal) : AbortSignal.timeout(15000),
      credentials: "include",
      headers: requestHeaders,
      body: requestBody,
      ...rest,
    });
    if (auth && version !== getSessionVersion())
      throw new Error("Phiên đăng nhập đã thay đổi.");
    if (response.status === 401 && auth && retry) {
      try {
        if (!getAccessToken() || getAccessToken() === sentToken)
          await refreshAccessToken();
      } catch (err) {
        if (err.status === 401 && version === getSessionVersion()) {
          publishSession(null, true);
        }
        throw err;
      }
      if (version !== getSessionVersion())
        throw new Error("Phiên đăng nhập đã thay đổi.");
      return request(path, { ...options, retry: false });
    }
    if (responseType === "blob" && response.ok) {
      const blob = await response.blob();
      if (auth && version !== getSessionVersion())
        throw new Error("Phiên đăng nhập đã thay đổi.");
      return blob;
    }
    return await parseResponse(response);
  } catch (error) {
    const isCredentialError =
      Array.isArray(error?.errors) &&
      error.errors.some((item) => item?.field === "credential");
    if (error.status === 401 && auth && !retry && !isCredentialError && version === getSessionVersion()) {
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
