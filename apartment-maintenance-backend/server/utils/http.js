class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const badRequest = (m, code) => new HttpError(400, m, code);
const forbidden = (m = "You do not have permission to do that") => new HttpError(403, m);
const notFound = (what = "Record") => new HttpError(404, `${what} not found`);
const conflict = (m) => new HttpError(409, m);

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const searchRegex = (s) => new RegExp(escapeRegex(s), "i");

/** Runs a paginated query and returns { items, total, page, pages }. */
const paginate = async (Model, filter, query, { sort = { createdAt: -1 }, populate = [] } = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const [items, total] = await Promise.all([
    Model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate(populate),
    Model.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};

module.exports = { HttpError, badRequest, forbidden, notFound, conflict, escapeRegex, searchRegex, paginate };
