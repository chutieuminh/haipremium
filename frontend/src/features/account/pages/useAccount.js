import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";


import { useStore } from "../../checkout/StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { extractApiError, isValidPhone, normalizePhone, utf8ByteLength } from "../../auth/authValidation";
import { useCatalog } from "../../catalog/CatalogContext";
import { api } from "../../../services/api/client";
import { useCustomerOrders } from "../../orders/useCustomerOrders";
import { ZALO_CONTACT_URL, safeContact } from "../../../shared/constants/contact";

import { buildUserServices } from "../../services/serviceRecords";
import { useServiceClock } from "../../services/useServiceClock";

import { TAB_LABELS } from "../accountTabs";

const resolveAccountTab = (rawTab) => {
  const key = rawTab === "password" ? "profile" : rawTab;
  return key && Object.hasOwn(TAB_LABELS, key) ? TAB_LABELS[key] : TAB_LABELS.overview;
};

export function useAccount() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [active, setActive] = useState(() => resolveAccountTab(searchParams.get("tab")));
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({ fullName: "", phone: "" });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    googleCredential: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPwd, setShowPwd] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const { notify } = useStore();
  const { user, updateProfile, logout, openAuthModal } = useAuth();
  const { orders, loading, loadError, loadOrders } = useCustomerOrders(user?.id);
  const { settings, products } = useCatalog();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setActive(resolveAccountTab(searchParams.get("tab")));
  }, [searchParams]);

  useEffect(() => {
    if (active !== TAB_LABELS.profile) {
      setPasswordForm((prev) => (prev.googleCredential || prev.currentPassword
        ? { ...prev, currentPassword: "", googleCredential: "" }
        : prev));
    }
  }, [active]);

  const selectAccountTab = (label) => {
    setActive(label);
    const key = Object.entries(TAB_LABELS).find(
      ([, value]) => value === label,
    )?.[0];
    setSearchParams(key && key !== "overview" ? { tab: key } : {});
  };

  useEffect(() => {
    setProfile({ fullName: user?.fullName || "", phone: user?.phone || "" });
  }, [user?.id, user?.fullName, user?.phone]);

  const completedOrders = useMemo(
    () => orders.filter((order) => order.orderStatus === "completed"),
    [orders],
  );
  const totalSpent = useMemo(
    () => completedOrders.reduce((sum, order) => sum + Number(order.total), 0),
    [completedOrders],
  );
  const now = useServiceClock();
  const services = useMemo(
    () => buildUserServices(orders, products, now, Number(settings?.expiry_warning_days) || 7),
    [orders, products, now, settings?.expiry_warning_days],
  );
  const activeServicesCount = useMemo(
    () =>
      services.filter((s) => s.state === "active" || s.state === "expiring")
        .length,
    [services],
  );
  const urgentRenewCount = useMemo(
    () =>
      services.filter((s) => s.state === "expiring" || s.state === "expired")
        .length,
    [services],
  );
  const zaloUrl = settings?.zalo_enabled === "false" ? null : safeContact(settings?.zalo_url, ZALO_CONTACT_URL);

  const profileCompletion = useMemo(() => {
    let score = 0;
    if ((profile.fullName || "").trim().length >= 2) score += 35;
    if ((user?.email || "").trim()) score += 35;
    if ((profile.phone || "").trim().length >= 8) score += 30;
    return score;
  }, [profile.fullName, profile.phone, user?.email]);

  const profileDirty =
    (profile.fullName || "").trim() !== (user?.fullName || "").trim() ||
    (profile.phone || "").trim() !== (user?.phone || "").trim();

  const saveProfile = async (event) => {
    event.preventDefault();
    if (saving || !profileDirty) return;
    const normalizedProfile = {
      fullName: profile.fullName.trim(),
      phone: normalizePhone(profile.phone),
    };
    if (
      normalizedProfile.fullName.length < 2 ||
      normalizedProfile.fullName.length > 120
    ) {
      notify("Họ tên cần có từ 2 đến 120 ký tự.", "error");
      return;
    }
    if (normalizedProfile.phone && !isValidPhone(normalizedProfile.phone)) {
      notify("Số điện thoại không hợp lệ (cần 8–15 chữ số).", "error");
      return;
    }
    setSaving(true);
    try {
      const updatedUser = await updateProfile(normalizedProfile);
      setProfile({
        fullName: updatedUser.fullName || "",
        phone: updatedUser.phone || "",
      });
      notify("Cập nhật thông tin cá nhân thành công.");
    } catch (error) {
      notify(extractApiError(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const useGoogleVerify = Boolean(passwordForm.googleCredential);
    if (!useGoogleVerify && !passwordForm.currentPassword) {
      notify("Vui lòng nhập mật khẩu hiện tại.", "error");
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      notify("Mật khẩu mới phải có ít nhất 8 ký tự.", "error");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      notify("Mật khẩu mới nhập lại không khớp.", "error");
      return;
    }
    if (!useGoogleVerify && passwordForm.newPassword === passwordForm.currentPassword) {
      notify("Mật khẩu mới phải khác mật khẩu hiện tại.", "error");
      return;
    }
    if (utf8ByteLength(passwordForm.newPassword) > 72) {
      notify("Mật khẩu mới vượt quá giới hạn 72 byte.", "error");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const payloadBody = useGoogleVerify
        ? {
          googleCredential: passwordForm.googleCredential,
          newPassword: passwordForm.newPassword,
          confirmPassword: passwordForm.confirmPassword,
        }
        : {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
          confirmPassword: passwordForm.confirmPassword,
        };
      await api.put("/auth/change-password", payloadBody, { auth: true });
      notify("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
      navigate("/", { replace: true });
      await logout({ remote: false });
      openAuthModal({ tab: "login" });
    } catch (error) {
      if (
        [401, 403].includes(error?.status) ||
        (Array.isArray(error?.errors) && error.errors.some((item) => item?.field === "credential"))
      ) {
        setPasswordForm((prev) => ({ ...prev, googleCredential: "" }));
      }
      notify(extractApiError(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const needsOrders = active === TAB_LABELS.overview;
  return {
    active, orders, loading, loadError, saving, profile, setProfile,
    passwordForm, setPasswordForm, showPwd, setShowPwd,
    notify, user, selectAccountTab, loadOrders,
    completedOrders, totalSpent, services, activeServicesCount,
    urgentRenewCount, zaloUrl, profileCompletion, profileDirty, saveProfile, changePassword, needsOrders,
  };
}
