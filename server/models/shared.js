/**
 * Options shared by every schema, so all collections send the same JSON shape
 * to the front end (see utils/toClient.js).
 */
import { toClient } from "../utils/toClient.js";
import { isDayString } from "../utils/dates.js";

/**
 * @param {string[]} [hiddenFields] fields never sent to the browser (e.g. passwordHash)
 */
export function schemaOptions(hiddenFields = []) {
  return {
    versionKey: false,
    id: false,
    toJSON: {
      transform(_doc, ret) {
        const out = toClient(ret);
        for (const f of hiddenFields) delete out[f];
        return out;
      },
    },
  };
}

/** Schema type for a calendar day stored as "YYYY-MM-DD". */
export const dayString = (extra = {}) => ({
  type: String,
  validate: { validator: (v) => v == null || isDayString(v), message: "Use a date written as YYYY-MM-DD." },
  ...extra,
});

export const ROLES = ["shopper", "owner", "admin"];
export const APPROVAL_STATUSES = ["pending", "needs_changes", "approved", "rejected"];
export const LISTING_STATUSES = ["active", "hidden", "closed"];
export const CATEGORY_ICONS = [
  "Cpu",
  "Shirt",
  "House",
  "Sparkles",
  "Trophy",
  "Gamepad2",
  "ShoppingBasket",
  "BookOpen",
  "Car",
  "Baby",
  "PawPrint",
  "Gift",
  "Tag",
];
