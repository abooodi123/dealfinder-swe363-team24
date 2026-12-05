/** Shared presentation for the live administrator portal (Member 4). */
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  EmptyState,
  PageHeader,
  Skeleton,
  useToast,
} from "./kit";
import { ApiError, type ApiState } from "../lib/api";
import { useAdminResource, type Dashboard } from "../lib/adminApi";
import type { Application, Store } from "../lib/types";
import { cn } from "../lib/format";

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const path = useLocation().pathname;
  const badges = useAdminResource<Dashboard>("/dashboard");
  const nav = [
    ["/admin", "Overview", 0],
    ["/admin/queue", "Submissions", badges.data?.counts.pending],
    ["/admin/catalog", "Catalog", 0],
    ["/admin/categories", "Categories", 0],
    ["/admin/moderation", "Moderation", badges.data?.counts.reported],
    ["/admin/featured", "Featured", 0],
    ["/admin/analytics", "Analytics", 0],
    ["/admin/support", "Support", badges.data?.counts.support],
  ] as const;
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader
        eyebrow="Administration"
        title={title}
        subtitle={subtitle}
        actions={actions}
      />
      <nav aria-label="Administration" className="mt-6 overflow-x-auto">
        <ul className="flex min-w-max gap-1 border-b border-line">
          {nav.map(([to, label, count]) => (
            <li key={to}>
              <Link
                to={to}
                aria-current={
                  (to === "/admin" ? path === to : path.startsWith(to))
                    ? "page"
                    : undefined
                }
                className={cn(
                  "inline-flex gap-2 border-b-2 px-3 py-3 text-sm font-semibold",
                  (to === "/admin" ? path === to : path.startsWith(to))
                    ? "border-brand-text text-brand-text"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {label}
                {Boolean(count) && <Badge tone="warn">{count}</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-6 min-w-0">{children}</div>
    </Container>
  );
}
export function AdminLoad<T>({
  state,
  children,
}: {
  state: ApiState<T>;
  children: ReactNode;
}) {
  if (state.error)
    return (
      <Alert tone="bad" title="Could not load this page">
        <p>{state.error.message}</p>
        <Button className="mt-3" onClick={state.reload}>
          Try again
        </Button>
      </Alert>
    );
  if (!state.data)
    return (
      <Card
        className="space-y-5 p-6"
        aria-busy="true"
        aria-label="Loading administrator data"
      >
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-12 w-full" />
        ))}
      </Card>
    );
  return (
    <div aria-busy={state.loading}>
      {state.loading && (
        <p className="mb-3 text-sm text-muted" role="status">
          Refreshing…
        </p>
      )}
      {children}
    </div>
  );
}
export function Pager({
  page,
  pages,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-muted">
        {total} result{total === 1 ? "" : "s"} · Page {page} of{" "}
        {Math.max(1, pages)}
      </span>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
export function Stats({ values }: { values: Array<[string, number]> }) {
  return (
    <div
      className={cn(
        "mb-6 grid grid-cols-2 gap-3",
        values.length === 6 ? "lg:grid-cols-3" : "lg:grid-cols-4",
      )}
    >
      {values.map(([label, count]) => (
        <Card key={label} className="p-4">
          <p className="text-sm text-muted">{label}</p>
          <p className="mt-2 text-2xl font-bold">{count.toLocaleString()}</p>
        </Card>
      ))}
    </div>
  );
}
export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      tone={
        status === "approved" || status === "active" || status === "answered"
          ? "ok"
          : status === "rejected" || status === "disabled"
            ? "bad"
            : status === "pending" || status === "needs_changes"
              ? "warn"
              : "neutral"
      }
    >
      {status.replaceAll("_", " ")}
    </Badge>
  );
}
export const ApplicationStatusBadge = ({
  status,
}: {
  status: Application["status"];
}) => <StatusBadge status={status} />;
export const storeState = (s: Store) =>
  s.disabled ? "disabled" : s.approval !== "approved" ? s.approval : s.listing;
export const StoreStateBadge = ({ store }: { store: Store }) => (
  <StatusBadge status={storeState(store)} />
);
export function NoResults({ label = "No results found" }: { label?: string }) {
  return (
    <EmptyState title={label}>
      Try another filter or clear your search.
    </EmptyState>
  );
}
export function useAdminMutation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toast = useToast();
  async function run(
    work: () => Promise<unknown>,
    message = "Changes saved",
    after?: () => void,
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setErrors({});
    try {
      await work();
      toast({ tone: "ok", title: message });
      after?.();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
      if (e instanceof ApiError) setErrors(e.fieldErrors());
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    error,
    errors,
    run,
    clear: () => {
      setError("");
      setErrors({});
    },
  };
}
export function MutationError({ message }: { message: string }) {
  return message ? (
    <div className="my-4">
      <Alert tone="bad" title="Action not completed">
        {message}
      </Alert>
    </div>
  ) : null;
}
