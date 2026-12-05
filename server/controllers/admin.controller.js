/** Thin HTTP adapters; all business rules live in the administrator services. */
import { adminWrite } from "../services/adminCommon.service.js";
import * as applications from "../services/adminApplications.service.js";
import * as catalog from "../services/adminCatalog.service.js";
import * as reviews from "../services/adminModeration.service.js";
import * as featured from "../services/adminFeatured.service.js";
import * as support from "../services/adminSupport.service.js";
import { analytics, analyticsCsv } from "../services/adminAnalytics.service.js";
import { dashboard } from "../services/adminDashboard.service.js";

const get = (work) => async (req, res) => res.json(await work(req));
const write =
  (work, status = 200) =>
  async (req, res) => {
    const result = await adminWrite(() => work(req));
    if (status === 204) res.status(204).end();
    else res.status(status).json(result);
  };
export const overview = get(() => dashboard());
export const applicationList = get((r) =>
  applications.listApplications(r.valid.query),
);
export const application = get((r) =>
  applications.applicationDetail(r.valid.params.id),
);
export const decision = write((r) =>
  applications.decideApplication(r.user, r.valid.params.id, r.valid.body),
);
export const stores = get((r) => catalog.listStores(r.valid.query));
export const store = get((r) => catalog.storeDetail(r.valid.params.id));
export const createStore = write(
  (r) => catalog.saveStore(r.user, null, r.valid.body),
  201,
);
export const updateStore = write((r) =>
  catalog.saveStore(r.user, r.valid.params.id, r.valid.body),
);
export const storeStatus = write((r) =>
  catalog.setStoreStatus(r.user, r.valid.params.id, r.valid.body),
);
export const deleteStore = write(
  (r) => catalog.removeStore(r.user, r.valid.params.id, r.valid.body),
  204,
);
export const categories = get(() => catalog.listCategories());
export const createCategory = write(
  (r) => catalog.createCategory(r.user, r.valid.body),
  201,
);
export const updateCategory = write((r) =>
  catalog.updateCategory(r.user, r.valid.params.id, r.valid.body),
);
export const deleteCategory = write(
  (r) => catalog.removeCategory(r.user, r.valid.params.id, r.valid.body),
  204,
);
export const reviewList = get((r) => reviews.listReviews(r.valid.query));
export const moderation = write((r) =>
  reviews.moderateReview(r.user, r.valid.params.id, r.valid.body),
);
export const featuredList = get((r) => featured.listFeatured(r.valid.query));
export const featuredChoices = get((r) =>
  featured.featuredOptions(r.valid.query),
);
export const createFeatured = write(
  (r) => featured.scheduleFeatured(r.user, r.valid.body),
  201,
);
export const changeFeatured = write(
  (r) => featured.endFeatured(r.user, r.valid.params.id, r.valid.body),
  204,
);
export const reports = get((r) => analytics(r.valid.query));
export const csv = async (req, res) => {
  const result = await analytics(req.valid.query);
  res
    .type("text/csv")
    .attachment(`dealfinder-analytics-${result.from}-${result.to}.csv`)
    .send(analyticsCsv(result));
};
export const tickets = get((r) => support.listTickets(r.valid.query));
export const ticket = get((r) => support.ticketDetail(r.valid.params.id));
export const reply = write((r) =>
  support.replyTicket(r.user, r.valid.params.id, r.valid.body),
);
export const changeTicket = write((r) =>
  support.ticketStatus(r.user, r.valid.params.id, r.valid.body),
);
