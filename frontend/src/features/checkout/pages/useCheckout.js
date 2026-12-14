import { newRequestId } from "../../../shared/utils/requestId";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useStore } from "../StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { useCatalog } from "../../catalog/CatalogContext";
import { invalidateOrderHistory, ordersApi } from "../../../services/api/orders";
import { useRollingNumber } from "../../../shared/utils/tactile3d";

import { useCheckoutCoupon } from "../hooks/useCheckoutCoupon";
import { extractApiError, isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from "../../auth/authValidation";

export function useCheckout() {
  const {
    cart,
    cartTotal,
    syncing,
    syncError,
    refreshRemoteState,
    setCart,
    notify,
  } = useStore();
  const { user } = useAuth();
  const { settings } = useCatalog();
  const navigate = useNavigate();
  const location = useLocation();
  const renewal = location.state?.renewal;
  const renewalMismatch = Boolean(renewal && (String(cart[0]?.packageId) !== String(renewal.packageId) || (renewal.quantity != null && Number(cart[0]?.quantity) !== Number(renewal.quantity))));

  const {
    couponInput, setCouponInput, appliedCode, discount, validCoupon, couponError,
    couponLoading, applyInlineCoupon, clearCoupon,
  } = useCheckoutCoupon({
    initialCoupon: location.state?.couponCode || "",
    cartTotal,
    hasItems: cart.length > 0,
    syncing,
    notify,
  });

  const [order, setOrder] = useState(null);
  const orderCode = new URLSearchParams(location.search).get("order");
  const displayedOrder = order?.orderCode === orderCode ? order : null;
  const [orderError, setOrderError] = useState("");

  useEffect(() => {
    if (!orderCode) {
      setOrder(null);
      return undefined;
    }
    setOrderError("");
    let active = true;
    ordersApi.detail(orderCode)
      .then((p) => {
        if (active) setOrder(p.data);
      })
      .catch((e) => {
        if (active) setOrderError(e.message);
      });
    return () => {
      active = false;
    };
  }, [orderCode]);

  const [submitting, setSubmitting] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [recoveryNotFound, setRecoveryNotFound] = useState(false);
  const submitLock = useRef(false);
  const pendingRef = useRef(null);
  const storageKey = "hp_checkout_pending_" + user?.id;

  const readPending = () => {
    try {
      return (
        JSON.parse(sessionStorage.getItem(storageKey) || "null") ||
        pendingRef.current
      );
    } catch {
      return pendingRef.current;
    }
  };
  const savePending = (value) => {
    pendingRef.current = value;
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore storage error */
    }
  };

  const finishOrder = async (result) => {
    invalidateOrderHistory();
    savePending(null);
    setOrder(result);
    setCart([]);
    navigate("/checkout?order=" + encodeURIComponent(result.orderCode), {
      replace: true,
    });
    notify("Đã ghi nhận đơn hàng " + result.orderCode);
    await refreshRemoteState();
  };

  const recover = async ({ quiet = false } = {}) => {
    const pending = readPending();
    if (!pending?.id) return;
    setRecovering(true);
    setRecoveryNotFound(false);
    try {
      const response = await ordersApi.recover(pending.id);
      await finishOrder(response.data);
    } catch (err) {
      if (err.status === 404) {
        setRecoveryNotFound(true);
        setRecoveryMessage(
          "Chưa tìm thấy đơn của lần gửi trước. Bạn có thể thử lại với cùng lựa chọn.",
        );
        if (!quiet) notify("Chưa tìm thấy đơn, vui lòng kiểm tra lại.", "info");
      } else {
        setRecoveryMessage(
          "Chưa thể xác minh yêu cầu trước. Hãy kiểm tra lại trước khi tạo đơn khác.",
        );
      }
    } finally {
      setRecovering(false);
    }
  };

  useEffect(() => {
    if (user?.id && !orderCode && readPending()) recover({ quiet: true });
  }, [user?.id, orderCode]);

  const [copiedCode, setCopiedCode] = useState(false);
  const [form, setForm] = useState({
    name: user?.fullName || "",
    email: user?.email || "",
    phone: user?.phone || "",
    note: "",
  });
  const finalTotal = Math.max(0, cartTotal - discount);
  const rollingFinalTotal = useRollingNumber(finalTotal, 220);

  const copyOrderCode = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      notify("Đã sao chép mã đơn " + code, "info");
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      notify(
        "Không thể sao chép tự động. Hãy chọn và sao chép mã đơn.",
        "error",
      );
    }
  };

  useEffect(() => {
    if (user) {
      setForm((current) => ({
        ...current,
        name: current.name || user.fullName || "",
        email: current.email || user.email || "",
        phone: current.phone || user.phone || "",
      }));
    }
  }, [user]);

  const toggleQuickNote = (snippet) => {
    setForm((current) => {
      const hasSnippet = current.note.includes(snippet);
      const nextNote = hasSnippet
        ? current.note
            .replace(snippet, "")
            .replace(/\s{2,}/g, " ")
            .trim()
        : [current.note.trim(), snippet].filter(Boolean).join(" ");
      return { ...current, note: nextNote };
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if(settings.orders_enabled==='false'){notify('Cửa hàng đang tạm dừng nhận đơn mới.','error');return;}
    if (
      submitLock.current ||
      submitting ||
      recovering ||
      syncing ||
      syncError ||
      couponLoading ||
      cart.length !== 1 ||
      renewalMismatch ||
      (appliedCode && !validCoupon)
    )
      return;
    const trimmedName = String(form.name || "").trim();
    const normalizedEmail = normalizeEmail(form.email);
    const normalizedPhone = normalizePhone(form.phone);
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      notify("Họ và tên cần có từ 2 đến 120 ký tự.", "error");
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      notify("Email không hợp lệ.", "error");
      return;
    }
    if (!isValidPhone(normalizedPhone)) {
      notify("Số điện thoại không hợp lệ (cần 8–15 chữ số).", "error");
      return;
    }
    const item = cart[0];
    const snapshot = {
      expectedPackageId: Number(item.packageId),
      expectedQuantity: Number(item.quantity),
      expectedUnitPrice: Number(item.price),
      expectedTotal: Math.round(Math.max(0, cartTotal - discount) * 100) / 100,
      ...(renewal && { renewalItemId: renewal.itemId }),
    };
    const fingerprint = JSON.stringify({ ...snapshot, coupon: validCoupon });
    const previous = readPending();
    if (previous && previous.fingerprint !== fingerprint) {
      setRecoveryMessage(
        "Lựa chọn đã thay đổi so với yêu cầu trước. Kiểm tra trạng thái yêu cầu trước khi đặt đơn mới.",
      );
      await recover();
      return;
    }
    const requestId = previous?.id || newRequestId();
    if (!requestId)
      return notify(
        "Trình duyệt không hỗ trợ tạo mã yêu cầu an toàn. Hãy dùng HTTPS hoặc localhost.",
        "error",
      );
    savePending({ id: requestId, fingerprint });
    submitLock.current = true;
    setSubmitting(true);
    try {
      const payload = await ordersApi.create({
          customerName: trimmedName,
          customerEmail: normalizedEmail,
          customerPhone: normalizedPhone,
          note: form.note,
          couponCode: validCoupon,
          requestId,
          ...snapshot,
        });
      await finishOrder(payload.data);
    } catch (error) {
      if ([409, 422].includes(error.status)) {
        savePending(null);
        setRecoveryMessage("");
        await refreshRemoteState();
        notify(`${extractApiError(error)} Vui lòng kiểm tra lại đơn hàng.`, "error");
      } else {
        setRecoveryMessage(
          "Chưa xác nhận được kết quả gửi đơn. Hãy kiểm tra lại hoặc gửi lại cùng yêu cầu.",
        );
        notify(error.message, "error");
        await recover({ quiet: true });
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return {
    cart, cartTotal, syncing, syncError, refreshRemoteState, user, settings, navigate,
    couponInput, setCouponInput, appliedCode, discount, validCoupon, couponError, couponLoading,
    orderCode, displayedOrder, orderError, submitting, recovering, recoveryMessage,
    setRecoveryMessage, recoveryNotFound, savePending, recover, copiedCode, form, setForm,
    rollingFinalTotal, copyOrderCode, toggleQuickNote, applyInlineCoupon, clearCoupon, submit,
    renewal, renewalMismatch,
  };
}
