/** Store categories (FR02). Owner: Member 1. Managed by administrators (Member 4, FR21). */
import mongoose from "mongoose";
import { CATEGORY_ICONS, schemaOptions } from "./shared.js";
import { slugify } from "../utils/ids.js";

const categorySchema = new mongoose.Schema(
  {
    _id: { type: String, default: function () { return slugify(this.name); } },
    name: { type: String, required: true, trim: true, maxlength: 30 },
    icon: { type: String, enum: CATEGORY_ICONS, default: "Tag" },
    /** Hidden categories are not shown to shoppers. */
    hidden: { type: Boolean, default: false },
    /** Administrator display order; older rows fall back to createdAt. */
    order: { type: Number, default: 0 },
  },
  { ...schemaOptions(), timestamps: true },
);

// Category names are unique, ignoring upper/lower case ("Electronics" = "electronics").
categorySchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export const Category = mongoose.model("Category", categorySchema);
