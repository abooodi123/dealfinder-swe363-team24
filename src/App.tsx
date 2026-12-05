/**
 * All application routes.
 *
 * Team agreement: coordinate before editing this file. When you build a screen,
 * replace the placeholder component in YOUR page file and add any extra routes
 * in your own section below, so merges stay small.
 *
 *   Member 1  Public UI        src/pages/public.tsx
 *   Member 2  Auth + shopper   src/pages/auth.tsx, src/pages/shopper.tsx
 *   Member 3  Owner portal     src/pages/owner.tsx, ownerParts.tsx, ownerTools.tsx
 *   Member 4  Admin + system   src/pages/admin.tsx, admin2.tsx, system.tsx
 */
import { lazy, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { Role } from "./lib/types";
import { useCurrentUser } from "./lib/store";
import { AppLayout } from "./ui/layout";

// Member 1 - public pages: part of the main bundle, so Home, Explore and store pages open fast.
import { ExplorePage, HomePage, NotFoundPage, StoreDetailsPage } from "./pages/public";
// Member 4 - Access denied is used by the role guard below.
import { AccessDeniedPage } from "./pages/system";

/**
 * Loads a page only when someone opens it (code splitting), so visitors of the public pages
 * do not download the owner and administrator portals. If a file is missing because a new
 * version was deployed while the tab was open, the page reloads once to get the new files.
 */
function lazyPage<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M & string) {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem("dealfinder.reloadedForUpdate");
      return { default: module[name] as ComponentType };
    } catch (error) {
      if (!sessionStorage.getItem("dealfinder.reloadedForUpdate")) {
        sessionStorage.setItem("dealfinder.reloadedForUpdate", "1");
        window.location.reload();
      }
      throw error;
    }
  });
}

const auth = () => import("./pages/auth");
const shopper = () => import("./pages/shopper");
const owner = () => import("./pages/owner");
const ownerParts = () => import("./pages/ownerParts");
const ownerTools = () => import("./pages/ownerTools");
const admin = () => import("./pages/admin");
const admin2 = () => import("./pages/admin2");
const system = () => import("./pages/system");

// Member 2 - authentication and shopper
const LoginPage = lazyPage(auth, "LoginPage");
const SignUpPage = lazyPage(auth, "SignUpPage");
const OwnerSignUpPage = lazyPage(auth, "OwnerSignUpPage");
const ForgotPasswordPage = lazyPage(auth, "ForgotPasswordPage");
const ActivatePage = lazyPage(auth, "ActivatePage");
const FavoritesPage = lazyPage(shopper, "FavoritesPage");
const ProfilePage = lazyPage(shopper, "ProfilePage");
const WriteReviewPage = lazyPage(shopper, "WriteReviewPage");
// Member 3 - store owner portal
const OwnerDashboardPage = lazyPage(owner, "OwnerDashboardPage");
const ManageStorePage = lazyPage(owner, "ManageStorePage");
const OwnerPortalPage = lazyPage(owner, "OwnerPortalPage");
const AddStorePage = lazyPage(ownerParts, "AddStorePage");
const ApplicationDetailPage = lazyPage(ownerParts, "ApplicationDetailPage");
const ApplicationsPage = lazyPage(ownerParts, "ApplicationsPage");
const ClaimStorePage = lazyPage(ownerParts, "ClaimStorePage");
const AnalyticsPage = lazyPage(ownerTools, "AnalyticsPage");
const CouponsPage = lazyPage(ownerTools, "CouponsPage");
const NewTicketPage = lazyPage(ownerTools, "NewTicketPage");
const ReviewsPage = lazyPage(ownerTools, "ReviewsPage");
const SupportPage = lazyPage(ownerTools, "SupportPage");
const TicketPage = lazyPage(ownerTools, "TicketPage");
// Member 4 - administrator and system pages
const AdminApplicationPage = lazyPage(admin, "AdminApplicationPage");
const AdminCatalogPage = lazyPage(admin, "AdminCatalogPage");
const AdminDashboardPage = lazyPage(admin, "AdminDashboardPage");
const AdminQueuePage = lazyPage(admin, "AdminQueuePage");
const AdminStoreFormPage = lazyPage(admin, "AdminStoreFormPage");
const AdminAnalyticsPage = lazyPage(admin2, "AdminAnalyticsPage");
const AdminCategoriesPage = lazyPage(admin2, "AdminCategoriesPage");
const AdminFeaturedPage = lazyPage(admin2, "AdminFeaturedPage");
const AdminModerationPage = lazyPage(admin2, "AdminModerationPage");
const AdminSectionPage = lazyPage(admin2, "AdminSectionPage");
const AdminSupportPage = lazyPage(admin2, "AdminSupportPage");
const GuidePage = lazyPage(system, "GuidePage");

/**
 * Protects a route by role (NFR security: role-based access control).
 * Guests are sent to Log in and brought back afterwards; signed-in users
 * with the wrong role see Access denied.
 */
export function RequireRole({ role, children }: { role: Role | "any"; children: ReactNode }) {
  const user = useCurrentUser();
  const location = useLocation();
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}&reason=login`} replace />;
  }
  if (role !== "any" && user.role !== role) return <AccessDeniedPage need={role} />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {/* ---------- Member 1: public pages (FR02-FR05, FR08) ---------- */}
        <Route index element={<HomePage />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="stores/:storeId" element={<StoreDetailsPage />} />

        {/* ---------- Member 2: authentication (FR01, FR09) ---------- */}
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignUpPage />} />
        <Route path="signup/owner" element={<OwnerSignUpPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="activate" element={<ActivatePage />} />

        {/* ---------- Member 2: shopper features (FR01, FR06, FR07) ---------- */}
        <Route path="favorites" element={<RequireRole role="shopper"><FavoritesPage /></RequireRole>} />
        <Route path="profile" element={<RequireRole role="any"><ProfilePage /></RequireRole>} />
        <Route path="stores/:storeId/review" element={<RequireRole role="shopper"><WriteReviewPage /></RequireRole>} />

        {/* ---------- Member 3: store owner portal (FR09-FR16) ---------- */}
        <Route path="portal" element={<RequireRole role="owner"><OwnerDashboardPage /></RequireRole>} />
        <Route path="portal/stores/new" element={<RequireRole role="owner"><AddStorePage /></RequireRole>} />
        <Route path="portal/stores/:storeId" element={<RequireRole role="owner"><ManageStorePage /></RequireRole>} />
        <Route path="portal/claim/:storeId" element={<RequireRole role="owner"><ClaimStorePage /></RequireRole>} />
        <Route path="portal/applications" element={<RequireRole role="owner"><ApplicationsPage /></RequireRole>} />
        <Route path="portal/applications/:appId" element={<RequireRole role="owner"><ApplicationDetailPage /></RequireRole>} />
        <Route path="portal/coupons" element={<RequireRole role="owner"><CouponsPage /></RequireRole>} />
        <Route path="portal/reviews" element={<RequireRole role="owner"><ReviewsPage /></RequireRole>} />
        <Route path="portal/analytics" element={<RequireRole role="owner"><AnalyticsPage /></RequireRole>} />
        <Route path="portal/support" element={<RequireRole role="owner"><SupportPage /></RequireRole>} />
        <Route path="portal/support/new" element={<RequireRole role="owner"><NewTicketPage /></RequireRole>} />
        <Route path="portal/support/:ticketId" element={<RequireRole role="owner"><TicketPage /></RequireRole>} />
        <Route path="portal/*" element={<RequireRole role="owner"><OwnerPortalPage /></RequireRole>} />

        {/* ---------- Member 4: administrator portal (FR17-FR24) ---------- */}
        <Route path="admin" element={<RequireRole role="admin"><AdminDashboardPage /></RequireRole>} />
        <Route path="admin/queue" element={<RequireRole role="admin"><AdminQueuePage /></RequireRole>} />
        <Route path="admin/queue/:appId" element={<RequireRole role="admin"><AdminApplicationPage /></RequireRole>} />
        <Route path="admin/catalog" element={<RequireRole role="admin"><AdminCatalogPage /></RequireRole>} />
        <Route path="admin/catalog/new" element={<RequireRole role="admin"><AdminStoreFormPage /></RequireRole>} />
        <Route path="admin/catalog/:storeId" element={<RequireRole role="admin"><AdminStoreFormPage /></RequireRole>} />
        <Route path="admin/categories" element={<RequireRole role="admin"><AdminCategoriesPage /></RequireRole>} />
        <Route path="admin/moderation" element={<RequireRole role="admin"><AdminModerationPage /></RequireRole>} />
        <Route path="admin/featured" element={<RequireRole role="admin"><AdminFeaturedPage /></RequireRole>} />
        <Route path="admin/analytics" element={<RequireRole role="admin"><AdminAnalyticsPage /></RequireRole>} />
        <Route path="admin/support" element={<RequireRole role="admin"><AdminSupportPage /></RequireRole>} />
        <Route path="admin/support/:ticketId" element={<RequireRole role="admin"><AdminSupportPage /></RequireRole>} />
        <Route path="admin/*" element={<RequireRole role="admin"><AdminSectionPage /></RequireRole>} />

        {/* ---------- Member 4: system pages ---------- */}
        <Route path="guide" element={<GuidePage />} />

        {/* ---------- Member 1: 404 ---------- */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
