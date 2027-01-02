const { z } = require("zod");
const { dayOf } = require("../utils/dates");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const text = (max = 200) => z.string().trim().min(1, "Required").max(max);
const optionalText = (max = 200) => z.string().trim().max(max).optional();
const money = z.coerce
  .number()
  .finite()
  .min(0)
  .max(100000000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most two decimal places");
const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());
const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long")
  .regex(/[A-Za-z]/, "Password needs at least one letter")
  .regex(/\d/, "Password needs at least one number");
const phone = z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number");
const date = z.coerce.date({ error: "Enter a valid date" });
/** The day money moved: not in the future, and not a mistyped year. */
const entryDate = date
  .refine((d) => dayOf(d) <= dayOf(), "The date cannot be in the future")
  .refine((d) => d.getUTCFullYear() >= 2000, "Check the year");
/** For amounts where 0 means something: a blank field must not be read as 0. */
const filled = (schema) => z.preprocess((v) => (v === "" || v === null || typeof v === "boolean" ? undefined : v), schema);

const paging = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(100).optional(),
};

/** Parses body/query/params; unknown keys are dropped, which blocks mass assignment. */
const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of ["params", "query", "body"]) {
    if (!schemas[part]) continue;
    const shape = schemas[part] instanceof z.ZodType ? schemas[part] : z.object(schemas[part]);
    const result = shape.safeParse(req[part] ?? {});
    if (!result.success) return next(result.error);
    req.valid[part] = result.data;
    if (part === "body") req.body = result.data;
  }
  next();
};

const idParam = validate({ params: { id: objectId } });

module.exports = { z, validate, idParam, objectId, text, optionalText, money, bool, email, password, phone, date, entryDate, filled, paging };
