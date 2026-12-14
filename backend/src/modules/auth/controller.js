import { getIntegrationSettings } from "../../services/integrationSettings.js";
import { consumeAdminOtp, otpError } from "./adminTotp.js";
import { randomBytes } from "node:crypto";
import { verifyGoogleIdToken } from "./google.service.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env, sequelize } from "../../config.js";
import { Cart, PasswordResetToken, RefreshToken, User } from "../../models.js";
import { audit } from "../../common/audit.js";
import { AppError, success } from "../../common/http.js";
import {
  clearRefreshCookie,
  hashToken,
  setRefreshCookie,
} from "../../common/tokens.js";
import { safeUser } from "../../common/serializers.js";
import {
  isValidPhoneNumber,
  isWithinBcryptLimit,
  normalizeEmailAddress,
  normalizePhoneNumber,
} from "../../services/validation.js";
import { createSession, rotateSession } from "./session.service.js";
import { assertUniquePhone } from "./phone.service.js";
import { getSystemControls } from "../../services/systemControls.js";
import { sendAccountCode } from "./passwordReset.controller.js";

// Precomputed cost-12 bcrypt hash used when email does not exist to prevent timing enumeration.
const DUMMY_PASSWORD_HASH =
  "$2b$12$8Pzn0PGcfYVgScqHrLOyg.AR6Gn6a6LWj9W6BLCR43E/suULHmV9.";

const sendSession = (res, session, message, status = 200) => {
  res.set("Cache-Control", "no-store");
  setRefreshCookie(res, session.refreshToken, session.maxAgeMs);
  return success(
    res,
    { user: safeUser(session.user), accessToken: session.accessToken },
    message,
    status,
  );
};

export const register = async (req, res) => {
  const controls = await getSystemControls();
  if (controls.registrationLocked) {
    throw new AppError(
      "Hệ thống tạm thời khóa đăng ký tài khoản mới. Vui lòng thử lại sau.",
      503,
    );
  }
  if (!env.resendApiKey || !env.passwordResetEmailFrom) {
    throw new AppError(
      "Tạm thời chưa thể gửi mã xác minh. Vui lòng thử lại sau.",
      503,
    );
  }
  res.set("Cache-Control", "no-store");
  success(
    res,
    null,
    "Nếu email khả dụng, bạn sẽ nhận được mã xác minh ngay sau đây.",
    202,
  );
  sendAccountCode(normalizeEmailAddress(req.body.email), {
    registration: true,
  });
};

export const login = async (req, res) => {
  const email = normalizeEmailAddress(req.body.email);
  const password = req.body.password;

  if (typeof password !== "string" || !isWithinBcryptLimit(password)) {
    await bcrypt.compare("invalid-password", DUMMY_PASSWORD_HASH);
    throw new AppError("Email hoặc mật khẩu không chính xác.", 401);
  }

  // Read user and verify bcrypt outside any DB transaction/row lock to avoid holding locks during CPU work.
  const candidate = await User.findOne({ where: { email } });
  const hashToCheck = candidate?.passwordHash || DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(password, hashToCheck);

  if (!candidate || !passwordMatches) {
    await audit(
      { ip: req.ip, user: candidate || null },
      "AUTH_LOGIN_FAILED",
      "User",
      candidate?.id || null,
      { email },
    );
    throw new AppError("Email hoặc mật khẩu không chính xác.", 401);
  }

  if (candidate.status !== "active") {
    await audit(
      { ip: req.ip, user: candidate },
      "AUTH_LOGIN_BLOCKED",
      "User",
      candidate.id,
    );
    throw new AppError("Tài khoản đã bị khóa.", 403);
  }

  const session = await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(candidate.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (
      !user ||
      user.registrationPending ||
      user.passwordHash !== candidate.passwordHash
    ) {
      throw new AppError("Email hoặc mật khẩu không chính xác.", 401);
    }
    if (user.status !== "active") {
      throw new AppError("Tài khoản đã bị khóa.", 403);
    }
    if (user.role === "admin") {
      const outcome = await consumeAdminOtp(
        user.id,
        req.body.otpCode,
        transaction,
      );
      if (outcome !== "ok") return { otpError: outcome };
    }
    return createSession(user, transaction);
  });
  if (session.otpError) {
    if (session.otpError === "required") req.awaitingAdminOtp = true;
    else
      await audit(
        { ip: req.ip, user: candidate },
        "AUTH_ADMIN_2FA_FAILED",
        "User",
        candidate.id,
      );
    throw otpError(session.otpError);
  }

  await audit(
    { ip: req.ip, user: session.user },
    "AUTH_LOGIN",
    "User",
    session.user.id,
  );
  return sendSession(res, session, "Đăng nhập thành công.");
};

export const refreshSession = async (req, res) => {
  const token = req.cookies.hp_refresh;
  if (!token) throw new AppError("Không tìm thấy phiên đăng nhập.", 401);

  let payload;
  try {
    payload = jwt.verify(token, env.jwtRefreshSecret);
  } catch {
    clearRefreshCookie(res);
    throw new AppError("Phiên đăng nhập đã hết hạn.", 401);
  }

  if (payload.type !== "refresh") {
    clearRefreshCookie(res);
    throw new AppError("Phiên đăng nhập không hợp lệ.", 401);
  }

  const result = await sequelize.transaction(async (transaction) => {
    // Lock the user before the session, consistently with password changes.
    const user = await User.findByPk(payload.sub, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!user || user.status !== "active" || user.registrationPending) {
      return { error: new AppError("Tài khoản không khả dụng.", 401) };
    }

    const record = await RefreshToken.findOne({
      where: { tokenHash: hashToken(token), userId: user.id, revokedAt: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!record) {
      if (payload.sid) {
        const current = await RefreshToken.findOne({
          where: { id: payload.sid, userId: user.id, revokedAt: null },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (
          current?.previousTokenHash === hashToken(token) &&
          current.rotatedAt &&
          Date.now() - current.rotatedAt.getTime() < 12_000
        ) {
          return { conflict: true };
        }
      }
      // If a valid signed refresh token with sid no longer matches tokenHash, revoke its session family (reuse protection).
      if (payload.sid) {
        await RefreshToken.update(
          { revokedAt: new Date() },
          {
            where: { id: payload.sid, userId: user.id, revokedAt: null },
            transaction,
          },
        );
      }
      return {
        error: new AppError("Phiên đăng nhập không còn hiệu lực.", 401),
        reused: Boolean(payload.sid),
      };
    }

    if (record.expiresAt < new Date()) {
      record.revokedAt = new Date();
      await record.save({ transaction });
      return {
        error: new AppError("Phiên đăng nhập không còn hiệu lực.", 401),
      };
    }

    return { session: await rotateSession(user, record, transaction) };
  });

  if (result.conflict)
    throw new AppError("Phiên đang được làm mới. Vui lòng thử lại.", 409);
  if (result.error) {
    clearRefreshCookie(res);
    if (result.reused) {
      await audit(
        { ip: req.ip, user: { id: payload.sub } },
        "AUTH_REFRESH_REUSE_DETECTED",
        "User",
        payload.sub,
        { sid: payload.sid },
      );
    }
    throw result.error;
  }

  return sendSession(
    res,
    result.session,
    "Làm mới phiên đăng nhập thành công.",
  );
};

export const logout = async (req, res) => {
  let actorUserId = null;
  let revoked = false;

  const token = req.cookies.hp_refresh;
  if (token) {
    let payload;
    try {
      payload = jwt.verify(token, env.jwtRefreshSecret);
    } catch {
      /* invalid cookie */
    }
    if (payload?.type === "refresh") {
      actorUserId = payload.sub;
      const where = payload.sid
        ? { id: payload.sid, userId: payload.sub, revokedAt: null }
        : { tokenHash: hashToken(token), revokedAt: null };
      await RefreshToken.update({ revokedAt: new Date() }, { where });
      revoked = true;
    }
  }

  // Fallback to Bearer access token if refresh cookie was not sent.
  if (!revoked) {
    const header = req.headers.authorization || "";
    const [scheme, bearer] = header.split(" ");
    if (scheme === "Bearer" && bearer) {
      let accessPayload;
      try {
        accessPayload = jwt.verify(bearer, env.jwtAccessSecret);
      } catch {
        /* invalid bearer */
      }
      if (accessPayload?.type === "access" && accessPayload.sid) {
        actorUserId = accessPayload.sub;
        await RefreshToken.update(
          { revokedAt: new Date() },
          {
            where: {
              id: accessPayload.sid,
              userId: accessPayload.sub,
              revokedAt: null,
            },
          },
        );
      }
    }
  }

  clearRefreshCookie(res);
  if (actorUserId) {
    await audit(
      { ip: req.ip, user: { id: actorUserId } },
      "AUTH_LOGOUT",
      "User",
      actorUserId,
    );
  }
  return success(res, null, "Đã đăng xuất.");
};

export const getCurrentUser = async (req, res) =>
  success(res, safeUser(req.user));

export const updateProfile = async (req, res) => {
  const nextFullName =
    req.body.fullName !== undefined
      ? String(req.body.fullName).trim()
      : undefined;
  const hasPhoneInput = req.body.phone !== undefined;
  const normalizedPhone = hasPhoneInput
    ? normalizePhoneNumber(req.body.phone)
    : undefined;

  if (
    hasPhoneInput &&
    !normalizedPhone &&
    req.user.role === "customer" &&
    req.user.phone
  ) {
    throw new AppError("Vui lòng nhập số điện thoại.", 422);
  }
  if (normalizedPhone) {
    await assertUniquePhone(normalizedPhone, { excludeUserId: req.user.id });
  }

  const updated = await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(req.user.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!user || user.status !== "active") {
      throw new AppError("Tài khoản không khả dụng.", 401);
    }
    if (normalizedPhone) {
      await assertUniquePhone(normalizedPhone, {
        excludeUserId: user.id,
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
    }
    if (nextFullName !== undefined) user.fullName = nextFullName;
    if (hasPhoneInput) user.phone = normalizedPhone || null;
    await user.save({ transaction });
    return user;
  });

  req.user = updated;
  await audit(req, "AUTH_PROFILE_UPDATED", "User", updated.id);
  return success(res, safeUser(updated), "Cập nhật thông tin thành công.");
};

export const changePassword = async (req, res) => {
  const { currentPassword, googleCredential, newPassword, confirmPassword } =
    req.body;
  if (!isWithinBcryptLimit(newPassword) || newPassword.length < 8) {
    throw new AppError("Mật khẩu vượt quá giới hạn cho phép.", 422);
  }
  if (confirmPassword !== undefined && confirmPassword !== newPassword) {
    throw new AppError("Mật khẩu mới nhập lại không khớp.", 422);
  }

  let verifiedGoogleSub = null;
  if (googleCredential) {
    if (!req.user.googleSubject || req.user.role !== "customer") {
      throw new AppError("Tài khoản này chưa liên kết Google.", 422);
    }
    const profile = await verifyGoogleIdToken(
      googleCredential,
      env.googleClientId,
    );
    if (profile.sub !== req.user.googleSubject) {
      throw new AppError(
        "Tài khoản Google xác thực không khớp với tài khoản hiện tại.",
        403,
      );
    }
    verifiedGoogleSub = profile.sub;
  } else {
    if (newPassword === currentPassword) {
      throw new AppError("Mật khẩu mới phải khác mật khẩu hiện tại.", 422);
    }
    const currentValid =
      typeof currentPassword === "string" &&
      isWithinBcryptLimit(currentPassword) &&
      (await bcrypt.compare(currentPassword, req.user.passwordHash));
    if (!currentValid)
      throw new AppError("Mật khẩu hiện tại không chính xác.", 422);
  }

  const nextHash = await bcrypt.hash(newPassword, 12);
  await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(req.user.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!user || user.status !== "active") {
      throw new AppError("Tài khoản không khả dụng.", 401);
    }
    if (verifiedGoogleSub) {
      if (user.googleSubject !== verifiedGoogleSub) {
        throw new AppError(
          "Liên kết Google đã thay đổi. Vui lòng thử lại.",
          409,
        );
      }
    } else if (user.passwordHash !== req.user.passwordHash) {
      throw new AppError("Mật khẩu hiện tại không chính xác.", 422);
    }
    user.passwordHash = nextHash;
    await user.save({ transaction });
    const changedAt = new Date();
    await PasswordResetToken.update(
      { usedAt: changedAt },
      { where: { userId: user.id, usedAt: null }, transaction },
    );
    await RefreshToken.update(
      { revokedAt: changedAt },
      { where: { userId: user.id, revokedAt: null }, transaction },
    );
  });

  clearRefreshCookie(res);
  await audit(
    req,
    "AUTH_PASSWORD_CHANGED",
    "User",
    req.user.id,
    verifiedGoogleSub ? { via: "google" } : undefined,
  );
  return success(res, null, "Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
};

const loginGoogleInternal = async (req, res) => {
  // JSON only: prevents cross-site HTML form login CSRF.
  if (!req.is("application/json"))
    throw new AppError("Yêu cầu không hợp lệ.", 415);
  const { credential, password, phone } = req.body;
  const { google } = await getIntegrationSettings();
  if (!google.login) throw new AppError("Đăng nhập Google đang tạm dừng.", 503);
  const profile = await verifyGoogleIdToken(credential, env.googleClientId);
  res.set("Cache-Control", "no-store");
  const linked = await User.findOne({ where: { googleSubject: profile.sub } });
  const candidate =
    linked || (await User.findOne({ where: { email: profile.email } }));
  if (candidate?.registrationPending) {
    throw new AppError(
      "Vui lòng mở email xác minh để hoàn tất đăng ký trước khi liên kết Google.",
      409,
    );
  }
  if (candidate && candidate.status !== "active") {
    req.googleFailureAudited = true;
    await audit(
      { ip: req.ip, user: candidate },
      "AUTH_GOOGLE_BLOCKED",
      "User",
      candidate.id,
      { reason: "status_blocked" },
    );
    throw new AppError("Tài khoản đã bị khóa.", 403);
  }
  if (candidate && candidate.role !== "customer") {
    req.googleFailureAudited = true;
    await audit(
      { ip: req.ip, user: candidate },
      "AUTH_GOOGLE_BLOCKED",
      "User",
      candidate.id,
      { reason: "non_customer_role" },
    );
    throw new AppError("Tài khoản không hỗ trợ đăng nhập Google.", 403);
  }
  if (candidate?.googleSubject && candidate.googleSubject !== profile.sub) {
    throw new AppError(
      "Email đã được liên kết với tài khoản Google khác.",
      409,
    );
  }
  const isLinking = Boolean(candidate && !linked);
  if (isLinking) {
    if (!password) return success(res, { next: "link", email: profile.email });
    if (
      !isWithinBcryptLimit(password) ||
      !(await bcrypt.compare(password, candidate.passwordHash))
    ) {
      req.googleFailureAudited = true;
      await audit(
        { ip: req.ip, user: candidate },
        "AUTH_GOOGLE_LINK_FAILED",
        "User",
        candidate.id,
      );
      throw new AppError("Mật khẩu tài khoản hiện tại không chính xác.", 401);
    }
  }
  const normalized = normalizePhoneNumber(phone);
  if (!candidate) {
    if (!google.registration)
      throw new AppError("Đăng ký Google đang tạm dừng.", 503);
    const controls = await getSystemControls();
    if (controls.registrationLocked) {
      throw new AppError(
        "Hệ thống tạm thời khóa đăng ký tài khoản mới. Vui lòng thử lại sau.",
        503,
      );
    }
    if (phone === undefined) {
      return success(res, { next: "register", email: profile.email });
    }
    if (!isValidPhoneNumber(normalized)) {
      throw new AppError("Số điện thoại không hợp lệ (cần 8–15 chữ số).", 422);
    }
    await assertUniquePhone(normalized);
  }
  const newHash = candidate
    ? null
    : await bcrypt.hash(randomBytes(32).toString("hex"), 12);
  let session;
  try {
    session = await sequelize.transaction(async (transaction) => {
      if (candidate) {
        const user = await User.findByPk(candidate.id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (
          !user ||
          user.status !== "active" ||
          user.role !== "customer" ||
          (linked
            ? user.googleSubject !== profile.sub
            : user.email !== candidate.email ||
              user.passwordHash !== candidate.passwordHash ||
              (user.googleSubject && user.googleSubject !== profile.sub))
        ) {
          throw new AppError("Tài khoản đã thay đổi. Vui lòng thử lại.", 409);
        }
        if (!user.googleSubject) {
          user.googleSubject = profile.sub;
          await user.save({ transaction });
        }
        return createSession(user, transaction);
      }
      await assertUniquePhone(normalized, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const user = await User.create(
        {
          fullName: profile.fullName,
          email: profile.email,
          phone: normalized,
          googleSubject: profile.sub,
          passwordHash: newHash,
          role: "customer",
        },
        { transaction },
      );
      await Cart.create({ userId: user.id }, { transaction });
      return createSession(user, transaction);
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw new AppError(
        "Tài khoản đã được tạo hoặc liên kết. Vui lòng thử lại.",
        409,
      );
    }
    throw error;
  }
  const auditAction = !candidate
    ? "AUTH_GOOGLE_REGISTER"
    : isLinking
      ? "AUTH_GOOGLE_LINK"
      : "AUTH_GOOGLE_LOGIN";
  await audit(
    { ip: req.ip, user: session.user },
    auditAction,
    "User",
    session.user.id,
  );
  return sendSession(
    res,
    session,
    isLinking
      ? "Liên kết và đăng nhập Google thành công."
      : "Đăng nhập Google thành công.",
    candidate ? 200 : 201,
  );
};

export const loginGoogle = async (req, res) => {
  try {
    return await loginGoogleInternal(req, res);
  } catch (error) {
    if (!req.googleFailureAudited)
      await audit({ ip: req.ip }, "AUTH_GOOGLE_FAILED", "User", null, {
        statusCode: error.statusCode || 500,
      });
    throw error;
  }
};
