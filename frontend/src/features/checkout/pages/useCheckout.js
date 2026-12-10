import { newRequestId } from "../../../shared/utils/requestId";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useStore } from "../StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { useCatalog } from "../../catalog/CatalogContext";
import { ordersApi } from "../../../services/api/orders";


import { useRollingNumber } from "../../../shared/utils/tactile3d";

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

  const initialCoupon = location.state?.couponCode || "";
  const [couponInput, setCouponInput] = useState(initialCoupon);
  const [appliedCode, setAppliedCode] = useState(initialCoupon);
  const [discount, setDiscount] = useState(0);
  const [validCoupon, setValidCoupon] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(Boolean(initialCoupon));

  useEffect(() => {
    let active = true;
    setDiscount(0);
    setValidCoupon("");
    setCouponError("");
    if (!appliedCode || syncing || !cart.length) {
      setCouponLoading(false);
      return undefined;
    }
    setCouponLoading(true);
    ordersApi.validateCoupon({ code: appliedCode, subtotal: cartTotal })
      .then((p) => {
        if (active) {
          setDiscount(Number(p.data.discountAmount));
          setValidCoupon(p.data.coupon.code);
          setCouponError("");
        }
      })
      .catch((e) => {
        if (active) {
          setCouponError(e.message || "Mã ưu đãi không hợp lệ.");
          notify(e.message, "error");
        }
      })
      .finally(() => {
        if (active) setCouponLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appliedCode, cartTotal, syncing]);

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

  const applyInlineCoupon = () => {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setAppliedCode("");
      setDiscount(0);
      setValidCoupon("");
      setCouponError("");
      return;
    }
    setAppliedCode(trimmed);
  };

  const clearCoupon = () => {
    setCouponInput("");
    setAppliedCode("");
    setDiscount(0);
    setValidCoupon("");
    setCouponError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (
      submitLock.current ||
      submitting ||
      recovering ||
      syncing ||
      couponLoading ||
      cart.length !== 1 ||
      (appliedCode && !validCoupon)
    )
      return;
    const item = cart[0];
    const snapshot = {
      expectedPackageId: Number(item.packageId),
      expectedQuantity: Number(item.quantity),
      expectedUnitPrice: Number(item.price),
      expectedTotal: Math.round(Math.max(0, cartTotal - discount) * 100) / 100,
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
          customerName: form.name,
          customerEmail: form.email,
          customerPhone: form.phone,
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
        notify(error.message + " Vui lòng kiểm tra lại đơn hàng.", "error");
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

  
  return { cart, cartTotal, syncing, syncError, refreshRemoteState, user, settings, navigate, couponInput, setCouponInput, appliedCode, discount, validCoupon, couponError, couponLoading, orderCode, displayedOrder, orderError, submitting, recovering, recoveryMessage, setRecoveryMessage, recoveryNotFound, savePending, recover, copiedCode, form, setForm, rollingFinalTotal, copyOrderCode, toggleQuickNote, applyInlineCoupon, clearCoupon, submit };
}
