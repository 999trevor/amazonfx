function parseInteger(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function parseLimitOffset(query, { defaultLimit = 20, maxLimit = 50, maxOffset = 100000 } = {}) {
  const limit = parseInteger(query.limit, defaultLimit);
  const offset = parseInteger(query.offset, 0);
  if (!limit || limit > maxLimit) {
    return { error: `Limit must be an integer between 1 and ${maxLimit}.` };
  }
  if (offset === null || offset > maxOffset) {
    return { error: `Offset must be an integer between 0 and ${maxOffset}.` };
  }
  return { limit, offset };
}

export function parsePageLimit(query, { defaultLimit = 50, maxLimit = 100, maxPage = 10001 } = {}) {
  const page = parseInteger(query.page, 1);
  const limit = parseInteger(query.limit, defaultLimit);
  if (!page || page > maxPage) {
    return { error: `Page must be an integer between 1 and ${maxPage}.` };
  }
  if (!limit || limit > maxLimit) {
    return { error: `Limit must be an integer between 1 and ${maxLimit}.` };
  }
  return { page, limit, offset: (page - 1) * limit };
}
