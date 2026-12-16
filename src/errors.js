export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function invalid(message) {
  return httpError(400, message);
}
