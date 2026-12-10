import { useEffect, useState } from 'react';
import { ordersApi } from '../../../services/api/orders';

export function useCheckoutCoupon({ initialCoupon, cartTotal, hasItems, syncing, notify }) {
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
    if (!appliedCode || syncing || !hasItems) {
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

  return {
    couponInput, setCouponInput, appliedCode, discount, validCoupon, couponError,
    couponLoading, applyInlineCoupon, clearCoupon,
  };
}
