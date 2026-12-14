import { createPublicKey } from "node:crypto";
import jwt from "jsonwebtoken";
import { AppError } from "../../common/http.js";
import {
  isValidEmailAddress,
  normalizeEmailAddress,
} from "../../services/validation.js";

const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const FORCE_REFRESH_COOLDOWN_MS = 30_000;

let cache = { keys: new Map(), expires: 0, fetchedAt: 0 };
let pending;

async function googleKeys(forceRefresh = false) {
  const now = Date.now();
  const canForce =
    forceRefresh && now - cache.fetchedAt >= FORCE_REFRESH_COOLDOWN_MS;
  if (!canForce && now < cache.expires && cache.keys.size > 0)
    return cache.keys;
  if (!pending) {
    pending = (async () => {
      const response = await fetch(KEYS_URL, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error("Google key endpoint unavailable");
      const { keys } = await response.json();
      const valid = new Map(
        (Array.isArray(keys) ? keys : [])
          .filter(
            (k) => k.kty === "RSA" && k.alg === "RS256" && k.use === "sig",
          )
          .map((k) => [k.kid, createPublicKey({ key: k, format: "jwk" })]),
      );
      const seconds = Number(
        response.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ||
          60,
      );
      const fetchedAt = Date.now();
      cache = {
        keys: valid,
        fetchedAt,
        expires: fetchedAt + Math.min(Math.max(seconds, 30), 3600) * 1000,
      };
      return valid;
    })().finally(() => {
      pending = undefined;
    });
  }
  return pending;
}

function resolveGoogleDisplayName(rawName, email) {
  const cleaned =
    typeof rawName === "string" ? rawName.trim().slice(0, 120) : "";
  if (cleaned.length >= 2) return cleaned;
  const localPart =
    String(email || "")
      .split("@")[0]
      ?.trim()
      .slice(0, 120) || "";
  if (localPart.length >= 2) return localPart;
  return "Google User";
}

export async function verifyGoogleIdToken(
  credential,
  clientId,
  getKeys = googleKeys,
) {
  if (!clientId)
    throw new AppError("Đăng nhập Google chưa được cấu hình.", 503);
  const invalid = () =>
    new AppError(
      "Phiên xác thực Google đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.",
      401,
      [
        {
          field: "credential",
          message:
            "Phiên xác thực Google đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.",
        },
      ],
    );
  if (typeof credential !== "string" || credential.length > 8192)
    throw invalid();

  let decoded;
  try {
    decoded = jwt.decode(credential, { complete: true });
  } catch {
    throw invalid();
  }
  if (
    !decoded ||
    decoded.header?.alg !== "RS256" ||
    typeof decoded.header?.kid !== "string"
  )
    throw invalid();

  let keys;
  try {
    keys = await getKeys(false);
  } catch {
    throw new AppError("Không thể kết nối Google. Vui lòng thử lại.", 503);
  }

  let key = keys.get(decoded.header.kid);
  // If key is missing from cache, retry once with a forced JWKS refresh to survive Google key rotation.
  if (!key) {
    try {
      const refreshed = await getKeys(true);
      key = refreshed.get(decoded.header.kid);
    } catch {
      throw new AppError("Không thể kết nối Google. Vui lòng thử lại.", 503);
    }
  }
  if (!key) throw invalid();

  let claims;
  try {
    claims = jwt.verify(credential, key, {
      algorithms: ["RS256"],
      audience: clientId,
      issuer: ISSUERS,
    });
  } catch {
    throw invalid();
  }

  if (
    !claims ||
    typeof claims !== "object" ||
    claims.aud !== clientId ||
    (claims.azp && claims.azp !== clientId) ||
    !Number.isFinite(claims.exp) ||
    !Number.isFinite(claims.iat) ||
    claims.iat > Date.now() / 1000 + 60 ||
    typeof claims.sub !== "string" ||
    !/^[A-Za-z0-9_-]{1,255}$/.test(claims.sub) ||
    claims.email_verified !== true ||
    !isValidEmailAddress(claims.email)
  ) {
    throw invalid();
  }

  const email = normalizeEmailAddress(claims.email);
  return {
    sub: claims.sub,
    email,
    fullName: resolveGoogleDisplayName(claims.name, email),
  };
}
