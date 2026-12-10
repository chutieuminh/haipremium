export const parseResponse = async (response) => {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : null;
  if (!response.ok) {
    const error = new Error(
      payload?.message || `Yêu cầu thất bại (${response.status}).`,
    );
    error.status = response.status;
    error.errors = payload?.errors || [];
    throw error;
  }
  return payload;
};
