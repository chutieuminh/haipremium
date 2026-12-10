import crypto from "node:crypto";
import { env } from "../config.js";
import { AppError } from "./http.js";

const getEncryptionKey = () => {
  if (!env.inventoryKey)
    throw new AppError("Chưa cấu hình INVENTORY_ENCRYPTION_KEY.", 500);
  if (/^[a-f0-9]{64}$/i.test(env.inventoryKey))
    return Buffer.from(env.inventoryKey, "hex");
  return crypto.createHash("sha256").update(env.inventoryKey).digest();
};

export const encryptSecret = (plainText) => {
  if (plainText === undefined || plainText === null || plainText === "")
    return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
};

export const decryptSecret = (payload) => {
  if (!payload) return null;
  const [ivB64, tagB64, encryptedB64] = String(payload).split(".");
  if (!ivB64 || !tagB64 || !encryptedB64)
    throw new AppError("Dữ liệu mã hóa không hợp lệ.", 500);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
};
