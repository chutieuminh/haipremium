import { API_URL } from './config.js';
import { parseResponse } from './response.js';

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
  channel?.postMessage({ type: "session", payload, reset });
}
export function updateSessionUser(user) {
  if (!user) return;
  sessionData = sessionData
    ? { ...sessionData, user }
    : { user, accessToken };
  emitSession(sessionData);
  channel?.postMessage({ type: "user", user });
}
if (channel)
  channel.onmessage = ({ data }) => {
    if (!data) return;
    if (data.type === "user" && data.user) {
      if (sessionData?.user?.id != null && data.user.id !== sessionData.user.id) return;
      sessionData = sessionData ? { ...sessionData, user: data.user } : { user: data.user, accessToken };
      emitSession(sessionData);
      return;
    }
    if (!Object.hasOwn(data, "payload")) return;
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
export const getSessionVersion = () => sessionVersion;

export const refreshAccessToken = async () => {
  if (!refreshPromise) {
    const version = sessionVersion;
    const originalToken = accessToken;
    const waitStart = Date.now();
    const pending = Promise.resolve(
      withAuthLock(async () => {
        if (Date.now() - waitStart > 10 && channel) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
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
