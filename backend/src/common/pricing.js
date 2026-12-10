export const calculateCoupon = (coupon, subtotal) => {
  const total = Number(subtotal);
  if (!coupon) return 0;
  let discount =
    coupon.discountType === "PERCENTAGE"
      ? total * (Number(coupon.discountValue) / 100)
      : Number(coupon.discountValue);
  if (Number(coupon.maximumDiscount) > 0)
    discount = Math.min(discount, Number(coupon.maximumDiscount));
  return Math.max(0, Math.min(total, Math.round(discount)));
};
