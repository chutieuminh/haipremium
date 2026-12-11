const secretFields = new Set([
  'password',
  'confirmPassword',
  'currentPassword',
  'newPassword',
  'superAdminPassword',
  'backupPassword',
  'activationCode',
  'recoveryInfo',
  'credential',
  'googleCredential',
]);

function sanitize(value, key = '') {
  if (secretFields.has(key)) return value;
  if (typeof value === 'string') {
    return value.replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/javascript:/gi, '');
  }
  if (Array.isArray(value)) return value.map((item) => sanitize(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, child]) => [childKey, sanitize(child, childKey)]),
    );
  }
  return value;
}

export function sanitizeRequestBody(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = sanitize(req.body);
  }
  next();
}

export function addServerTiming(req, res, next) {
  if (req.path.startsWith('/auth')) return next();
  const start = process.hrtime.bigint();
  const json = res.json.bind(res);
  res.json = (body) => {
    const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
    res.set('Server-Timing', `app;dur=${elapsed.toFixed(1)}`);
    return json(body);
  };
  next();
}
