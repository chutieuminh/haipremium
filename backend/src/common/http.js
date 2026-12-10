export class AppError extends Error {
  constructor(message, statusCode = 400, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const success = (
  res,
  data = null,
  message = "Thao tác thành công",
  status = 200,
  pagination,
) => {
  const payload = { success: true, message, data };
  if (pagination) payload.pagination = pagination;
  return res.status(status).json(payload);
};
