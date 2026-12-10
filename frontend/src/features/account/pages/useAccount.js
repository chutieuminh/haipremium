import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";


import { useStore } from "../../checkout/StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { useCatalog } from "../../catalog/CatalogContext";
import { api } from "../../../services/api/client";
import { ordersApi } from "../../../services/api/orders";
import { supportApi } from "../../../services/api/support";
import { ZALO_CONTACT_URL, safeContact } from "../../../shared/constants/contact";

import { buildUserServices } from "../accountServices";

const TAB_LABELS = {
  overview: "Tổng quan",
  profile: "Thông tin cá nhân",
  services: "Quản lý dịch vụ",
  renew: "Gia hạn dịch vụ",
  support: "Yêu cầu hỗ trợ",
};

export function useAccount() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [active, setActive] = useState(
    () => TAB_LABELS[searchParams.get("tab") === "password" ? "profile" : searchParams.get("tab")] || TAB_LABELS.overview,
  );
  const [orders, setOrders] = useState([]);
  const [supportRequests, setSupportRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const orderRequest = useRef(0);
  const supportRequest = useRef(0);
  const [loadError, setLoadError] = useState("");
  const [supportError, setSupportError] = useState("");
  const [supportLoading, setSupportLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({ fullName: "", phone: "" });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPwd, setShowPwd] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [supportForm, setSupportForm] = useState({
    subject: "",
    message: "",
    orderId: "",
  });
  const [focusedRenewKey, setFocusedRenewKey] = useState("");

  const { notify, addToCart, syncing } = useStore();
  const { user, updateProfile, logout, openAuthModal } = useAuth();
  const { settings, products } = useCatalog();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setActive(TAB_LABELS[searchParams.get("tab") === "password" ? "profile" : searchParams.get("tab")] || TAB_LABELS.overview);
  }, [searchParams]);

  const selectAccountTab = (label) => {
    setActive(label);
    const key = Object.entries(TAB_LABELS).find(
      ([, value]) => value === label,
    )?.[0];
    setSearchParams(key && key !== "overview" ? { tab: key } : {});
  };

  const loadOrders = async ({ refresh = false } = {}) => {
    const id = ++orderRequest.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError("");
    try {
      const result = await ordersApi.history();
      if (id === orderRequest.current) setOrders(result.data);
    } catch (error) {
      if (id === orderRequest.current) setLoadError(error.message);
    } finally {
      if (id === orderRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const loadSupport = async () => {
    const id = ++supportRequest.current;
    setSupportLoading(true);
    setSupportError("");
    try {
      const result = await supportApi.list();
      if (id === supportRequest.current) setSupportRequests(result.data);
    } catch (error) {
      if (id === supportRequest.current) setSupportError(error.message);
    } finally {
      if (id === supportRequest.current) setSupportLoading(false);
    }
  };

  const loadAccount = () => {
    loadOrders();
    loadSupport();
  };

  const requestOrderSupport = (order) => {
    setSupportForm({
      orderId: String(order.id),
      subject: "Hỗ trợ đơn " + order.orderCode,
      message: "",
    });
    selectAccountTab(TAB_LABELS.support);
  };

  const handleRenewFromService = (service) => {
    setFocusedRenewKey(service.key);
    selectAccountTab(TAB_LABELS.renew);
  };

  useEffect(() => {
    setOrders([]);
    setSupportRequests([]);
    setSupportForm({ subject: "", message: "", orderId: "" });
    setProfile({ fullName: user?.fullName || "", phone: user?.phone || "" });
    if (user?.id) loadAccount();
    return () => {
      orderRequest.current += 1;
      supportRequest.current += 1;
    };
  }, [user?.id]);

  useEffect(() => {
    const order = location.state?.supportOrder;
    if (searchParams.get("tab") === "support" && order?.id && order?.orderCode) {
      setSupportForm({ orderId: String(order.id), subject: "Hỗ trợ đơn " + order.orderCode, message: "" });
    }
  }, [location.key, user?.id]);

  const completedOrders = useMemo(
    () => orders.filter((order) => order.orderStatus === "completed"),
    [orders],
  );
  const totalSpent = useMemo(
    () => completedOrders.reduce((sum, order) => sum + Number(order.total), 0),
    [completedOrders],
  );
  const services = useMemo(
    () => buildUserServices(orders, products),
    [orders, products],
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
  const openSupportCount = useMemo(
    () =>
      supportRequests.filter((req) =>
        ["open", "pending", "in_progress", "processing"].includes(
          String(req.status || "").toLowerCase(),
        ),
      ).length,
    [supportRequests],
  );

  const zaloUrl = safeContact(settings?.zalo_url, ZALO_CONTACT_URL);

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
      phone: profile.phone.trim(),
    };
    if (
      normalizedProfile.fullName.length < 2 ||
      normalizedProfile.fullName.length > 120
    ) {
      notify("Họ tên cần có từ 2 đến 120 ký tự.", "error");
      return;
    }
    if (
      normalizedProfile.phone &&
      (normalizedProfile.phone.length < 8 ||
        normalizedProfile.phone.length > 30)
    ) {
      notify("Số điện thoại cần có từ 8 đến 30 ký tự.", "error");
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
      notify(error.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      notify("Mật khẩu mới nhập lại không khớp.", "error");
      return;
    }
    if (passwordForm.newPassword === passwordForm.currentPassword) {
      notify("Mật khẩu mới phải khác mật khẩu hiện tại.", "error");
      return;
    }
    if (new window.TextEncoder().encode(passwordForm.newPassword).length > 72) {
      notify("Mật khẩu mới vượt quá giới hạn 72 byte.", "error");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await api.put(
        "/auth/change-password",
        {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        },
        { auth: true },
      );
      notify("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
      await logout({ remote: false });
      navigate("/");
      openAuthModal({ tab: "login" });
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const sendSupport = async (event, images = []) => {
    event.preventDefault();
    if (saving) return false;
    const submittedForm = {
      subject: supportForm.subject.trim(),
      message: supportForm.message.trim(),
      orderId: supportForm.orderId,
    };
    if (
      submittedForm.subject.length < 3 ||
      submittedForm.subject.length > 190 ||
      submittedForm.message.length < 10 ||
      submittedForm.message.length > 5000
    ) {
      notify("Vui lòng kiểm tra tiêu đề và nội dung yêu cầu hỗ trợ.", "error");
      return false;
    }
    setSaving(true);
    try {
      const body = new FormData();
      body.append("subject", submittedForm.subject);
      body.append("message", submittedForm.message);
      if (submittedForm.orderId) body.append("orderId", submittedForm.orderId);
      images.forEach((file) => body.append("images", file));
      const payload = await supportApi.create(body, AbortSignal.timeout(60000));
      setSupportRequests((current) => [payload.data, ...current]);
      setSupportForm((current) =>
        current.subject === supportForm.subject &&
        current.message === supportForm.message &&
        current.orderId === supportForm.orderId
          ? { subject: "", message: "", orderId: "" }
          : current,
      );
      notify(payload.message);
      return true;
    } catch (error) {
      notify(error.message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const needsOrders = [
    TAB_LABELS.overview,
    TAB_LABELS.services,
    TAB_LABELS.renew,
  ].includes(active);
  const activeError =
    active === TAB_LABELS.support ? supportError : needsOrders ? loadError : "";

  
  return { searchParams, active, orders, supportRequests, setSupportRequests, loading, refreshing, loadError, supportLoading, saving, profile, setProfile, passwordForm, setPasswordForm, showPwd, setShowPwd, supportForm, setSupportForm, focusedRenewKey, notify, addToCart, syncing, user, products, selectAccountTab, loadOrders, loadSupport, requestOrderSupport, handleRenewFromService, completedOrders, totalSpent, services, activeServicesCount, urgentRenewCount, openSupportCount, zaloUrl, profileCompletion, profileDirty, saveProfile, changePassword, sendSupport, needsOrders, activeError };
}
