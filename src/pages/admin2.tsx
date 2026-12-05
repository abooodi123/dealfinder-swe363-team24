/** Member 4: categories, moderation, featured schedules, analytics and support (FR16, FR21-FR24). */
import { useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  adminChange,
  adminQuery,
  csvUrl,
  enc,
  useAdminResource,
  type AdminCategory,
  type AdminReview,
  type AdminSlot,
  type AdminStore,
  type AdminTicket,
  type Analytics,
  type Page,
  type TicketDetail,
} from "../lib/adminApi";
import type { Category, Coupon } from "../lib/types";
import { addDaysISO, formatDate, todayISO } from "../lib/format";
import { useDocumentTitle } from "../lib/hooks";
import { Button, Card, Field, Input, Modal, Select, TextArea } from "../ui/kit";
import {
  AdminLoad,
  AdminShell,
  MutationError,
  NoResults,
  Pager,
  Stats,
  StatusBadge,
  useAdminMutation,
} from "../ui/admin";

const ICONS: Category["icon"][] = [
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
export function AdminCategoriesPage() {
  useDocumentTitle("Category management");
  const state = useAdminResource<{ items: AdminCategory[] }>("/categories");
  const [edit, setEdit] = useState<AdminCategory | "new" | null>(null);
  const [remove, setRemove] = useState<AdminCategory | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<Category["icon"]>("Tag");
  const [replacementId, setReplacement] = useState("");
  const change = useAdminMutation();
  const open = (c: AdminCategory | "new") => {
    change.clear();
    setEdit(c);
    setName(c === "new" ? "" : c.name);
    setIcon(c === "new" ? "Tag" : c.icon);
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    void change.run(
      () =>
        adminChange(
          edit === "new" ? "POST" : "PATCH",
          edit === "new" ? "/categories" : `/categories/${enc(edit.id)}`,
          { name, icon },
        ),
      "Category saved",
      () => setEdit(null),
    );
  };
  const del = (e: FormEvent) => {
    e.preventDefault();
    if (remove)
      void change.run(
        () =>
          adminChange(
            "DELETE",
            `/categories/${enc(remove.id)}`,
            replacementId ? { replacementId } : {},
          ),
        "Category deleted",
        () => setRemove(null),
      );
  };
  return (
    <AdminShell
      title="Categories"
      subtitle="Organize public discovery. Reassign stores before deleting a category."
      actions={
        <Button variant="primary" onClick={() => open("new")}>
          Add category
        </Button>
      }
    >
      <MutationError message={!edit && !remove ? change.error : ""} />
      <AdminLoad state={state}>
        {state.data && (
          <Card className="divide-y divide-line">
            {state.data.items.map((c, index) => (
              <div
                className="flex flex-wrap items-center justify-between gap-4 p-5"
                key={c.id}
              >
                <div>
                  <h2 className="font-semibold">{c.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {c.storeCount} stores · {c.icon}
                    {c.hidden ? " · Hidden" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    aria-label={`Move ${c.name} up`}
                    disabled={change.busy || index === 0}
                    onClick={() =>
                      void change.run(
                        () =>
                          adminChange("PATCH", `/categories/${enc(c.id)}`, {
                            direction: "up",
                          }),
                        "Category moved",
                      )
                    }
                  >
                    Up
                  </Button>
                  <Button
                    size="sm"
                    aria-label={`Move ${c.name} down`}
                    disabled={
                      change.busy ||
                      index === (state.data?.items.length ?? 0) - 1
                    }
                    onClick={() =>
                      void change.run(
                        () =>
                          adminChange("PATCH", `/categories/${enc(c.id)}`, {
                            direction: "down",
                          }),
                        "Category moved",
                      )
                    }
                  >
                    Down
                  </Button>
                  <Button size="sm" onClick={() => open(c)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    disabled={change.busy}
                    onClick={() =>
                      void change.run(
                        () =>
                          adminChange("PATCH", `/categories/${enc(c.id)}`, {
                            hidden: !c.hidden,
                          }),
                        "Visibility updated",
                      )
                    }
                  >
                    {c.hidden ? "Show" : "Hide"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      change.clear();
                      setReplacement("");
                      setRemove(c);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </AdminLoad>
      <Modal
        open={Boolean(edit)}
        onClose={() => {
          if (!change.busy) setEdit(null);
        }}
        title={edit === "new" ? "Add category" : "Edit category"}
      >
        <form onSubmit={save} className="space-y-4">
          <MutationError message={change.error} />
          <Field
            label="Category name"
            htmlFor="category-name"
            error={change.errors.name}
          >
            <Input
              id="category-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={30}
              required
            />
          </Field>
          <Field label="Category icon" htmlFor="category-icon">
            <Select
              id="category-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value as Category["icon"])}
            >
              {ICONS.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-3">
            <Button onClick={() => setEdit(null)} disabled={change.busy}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={change.busy}>
              Save category
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={Boolean(remove)}
        onClose={() => {
          if (!change.busy) setRemove(null);
        }}
        title="Delete category"
      >
        <form onSubmit={del} className="space-y-4">
          <p>
            Delete {remove?.name}?{" "}
            {remove?.storeCount
              ? `${remove.storeCount} stores must be moved.`
              : "This category has no stores."}
          </p>
          <MutationError message={change.error} />
          <Field label="Move stores to" htmlFor="replacement-category">
            <Select
              id="replacement-category"
              value={replacementId}
              onChange={(e) => setReplacement(e.target.value)}
              required={Boolean(remove?.storeCount)}
            >
              <option value="">Choose a replacement</option>
              {state.data?.items
                .filter((c) => c.id !== remove?.id)
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-3">
            <Button onClick={() => setRemove(null)} disabled={change.busy}>
              Cancel
            </Button>
            <Button variant="danger" type="submit" loading={change.busy}>
              Delete category
            </Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

export function AdminModerationPage() {
  useDocumentTitle("Review moderation");
  const [status, setStatus] = useState("reported");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const state = useAdminResource<Page<AdminReview>>(
    `/reviews${adminQuery({ status, q, page })}`,
  );
  const [dialog, setDialog] = useState<{
    review: AdminReview;
    action: "hide" | "delete";
  } | null>(null);
  const [reason, setReason] = useState("");
  const change = useAdminMutation();
  const act = (id: string, action: string, extra = {}) =>
    adminChange("POST", `/reviews/${enc(id)}/moderate`, { action, ...extra });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dialog)
      void change.run(
        () =>
          act(
            dialog.review.id,
            dialog.action,
            dialog.action === "hide" ? { reason } : { confirm: true },
          ),
        "Review moderated; rating updated",
        () => setDialog(null),
      );
  };
  return (
    <AdminShell
      title="Review moderation"
      subtitle="Hidden and deleted reviews are excluded from public ratings."
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Field label="Review status" htmlFor="moderation-status">
          <Select
            id="moderation-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="reported">Reported reviews</option>
            <option value="hidden">Hidden reviews</option>
            <option value="all">All reviews</option>
          </Select>
        </Field>
        <Field label="Search reviews" htmlFor="moderation-search">
          <Input
            id="moderation-search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
      </div>
      <MutationError message={!dialog ? change.error : ""} />
      <AdminLoad state={state}>
        {state.data && (
          <>
            {state.data.items.length ? (
              <div className="space-y-4">
                {state.data.items.map((r) => (
                  <Card className="p-5" key={r.id}>
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">
                          {r.userName} · {r.rating}/5 stars
                        </h2>
                        <p className="mt-1 text-sm text-muted">
                          {r.store?.name ?? r.storeId} ·{" "}
                          {formatDate(r.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="my-4 break-words whitespace-pre-wrap">
                      {r.comment}
                    </p>
                    {r.flags.map((f, i) => (
                      <p className="mb-2 text-sm text-muted" key={i}>
                        Report: {f.reason}
                        {f.note ? ` - ${f.note}` : ""}
                      </p>
                    ))}
                    {r.modNote && (
                      <p className="mb-3 text-sm text-muted">
                        Moderation reason: {r.modNote}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {r.status === "hidden" ? (
                        <Button
                          size="sm"
                          disabled={change.busy}
                          onClick={() =>
                            void change.run(
                              () => act(r.id, "restore"),
                              "Review restored; rating updated",
                            )
                          }
                        >
                          Restore
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            disabled={!r.flags.length || change.busy}
                            onClick={() =>
                              void change.run(
                                () => act(r.id, "keep"),
                                "Reports dismissed",
                              )
                            }
                          >
                            Keep it
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              change.clear();
                              setReason("");
                              setDialog({ review: r, action: "hide" });
                            }}
                          >
                            Hide
                          </Button>
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          change.clear();
                          setDialog({ review: r, action: "delete" });
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <NoResults label="No reviews in this view" />
            )}
            <Pager {...state.data} onChange={setPage} />
          </>
        )}
      </AdminLoad>
      <Modal
        open={Boolean(dialog)}
        onClose={() => {
          if (!change.busy) setDialog(null);
        }}
        title={
          dialog?.action === "hide"
            ? "Hide review"
            : "Permanently delete review"
        }
      >
        <form onSubmit={submit}>
          <p className="mb-4">The public store rating will be recalculated.</p>
          <MutationError message={change.error} />
          {dialog?.action === "hide" && (
            <Field
              label="Moderation reason"
              htmlFor="moderation-reason"
              error={change.errors.reason}
            >
              <TextArea
                id="moderation-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={150}
              />
            </Field>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button onClick={() => setDialog(null)} disabled={change.busy}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={change.busy}>
              {dialog?.action === "hide" ? "Hide review" : "Delete review"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

export function AdminFeaturedPage() {
  useDocumentTitle("Featured content");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const state = useAdminResource<Page<AdminSlot>>(
    `/featured${adminQuery({ status, page })}`,
  );
  const [form, setForm] = useState({
    kind: "store",
    location: "home",
    storeId: "",
    couponId: "",
    start: todayISO(),
    end: addDaysISO(todayISO(), 6),
  });
  const [storeSearch, setStoreSearch] = useState("");
  const options = useAdminResource<{ stores: AdminStore[]; coupons: Coupon[] }>(
    `/featured/options${adminQuery({ q: storeSearch, storeId: form.storeId })}`,
    { keepPrevious: true },
  );
  const [remove, setRemove] = useState<AdminSlot | null>(null);
  const change = useAdminMutation();
  const set = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { couponId, ...base } = form;
    void change.run(
      () =>
        adminChange("POST", "/featured", {
          ...base,
          ...(form.kind === "coupon" ? { couponId } : {}),
        }),
      "Feature scheduled",
    );
  };
  return (
    <AdminShell
      title="Featured content"
      subtitle="Each location holds three stores and three coupons at a time. Schedules can span up to 90 days."
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr]">
        <Card className="h-fit p-5">
          <h2 className="mb-4 text-lg font-bold">Schedule a feature</h2>
          <AdminLoad state={options}>
            <form className="space-y-4" onSubmit={submit}>
              <MutationError message={!remove ? change.error : ""} />
              <Field label="Content type" htmlFor="feature-kind">
                <Select
                  id="feature-kind"
                  value={form.kind}
                  onChange={(e) => set("kind", e.target.value)}
                >
                  <option value="store">Store</option>
                  <option value="coupon">Coupon</option>
                </Select>
              </Field>
              <Field label="Placement" htmlFor="feature-location">
                <Select
                  id="feature-location"
                  value={form.location}
                  onChange={(e) => set("location", e.target.value)}
                >
                  <option value="home">Home page</option>
                  <option value="explore">Top of Explore</option>
                </Select>
              </Field>
              <Field label="Find eligible store" htmlFor="feature-search">
                <Input
                  id="feature-search"
                  type="search"
                  value={storeSearch}
                  onChange={(e) => setStoreSearch(e.target.value)}
                  placeholder="Search stores by name"
                />
              </Field>
              <Field
                label="Store"
                htmlFor="feature-store"
                error={change.errors.storeId}
              >
                <Select
                  id="feature-store"
                  value={form.storeId}
                  onChange={(e) => {
                    set("storeId", e.target.value);
                    set("couponId", "");
                  }}
                  required
                >
                  <option value="">Choose a verified active store</option>
                  {options.data?.stores.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {form.kind === "coupon" && (
                <Field
                  label="Coupon"
                  htmlFor="feature-coupon"
                  error={change.errors.couponId}
                >
                  <Select
                    id="feature-coupon"
                    value={form.couponId}
                    onChange={(e) => set("couponId", e.target.value)}
                    required
                  >
                    <option value="">Choose a coupon</option>
                    {options.data?.coupons
                      .filter((c) => c.storeId === form.storeId)
                      .map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.code} · valid through {c.expiresAt}
                        </option>
                      ))}
                  </Select>
                </Field>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Starts" htmlFor="feature-start">
                  <Input
                    id="feature-start"
                    type="date"
                    min={todayISO()}
                    value={form.start}
                    onChange={(e) => set("start", e.target.value)}
                    required
                  />
                </Field>
                <Field label="Ends" htmlFor="feature-end">
                  <Input
                    id="feature-end"
                    type="date"
                    min={form.start}
                    max={addDaysISO(form.start || todayISO(), 89)}
                    value={form.end}
                    onChange={(e) => set("end", e.target.value)}
                    required
                  />
                </Field>
              </div>
              <Button variant="primary" type="submit" loading={change.busy}>
                Schedule feature
              </Button>
            </form>
          </AdminLoad>
        </Card>
        <div>
          <Field label="Schedule status" htmlFor="feature-status">
            <Select
              id="feature-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All schedules</option>
              <option value="running">Showing now</option>
              <option value="scheduled">Scheduled</option>
              <option value="ended">Ended</option>
            </Select>
          </Field>
          <div className="mt-4">
            <AdminLoad state={state}>
              {state.data && (
                <>
                  {state.data.items.length ? (
                    <div className="space-y-3">
                      {state.data.items.map((s) => (
                        <Card className="p-4" key={s.id}>
                          <h2 className="font-semibold">
                            {s.store?.name ?? "Unavailable store"}
                            {s.coupon ? ` · ${s.coupon.code}` : ""}
                          </h2>
                          <p className="mt-1 text-sm text-muted">
                            {s.kind} · {s.location} · {s.start} to {s.end}
                          </p>
                          {(!s.store ||
                            s.store.disabled ||
                            s.store.listing !== "active" ||
                            !s.store.verified ||
                            (s.kind === "coupon" &&
                              (!s.coupon?.active ||
                                s.coupon.expiresAt < todayISO()))) && (
                            <p className="mt-2 text-sm text-bad">
                              Content is unavailable and is not displayed
                              publicly.
                            </p>
                          )}
                          <div className="mt-3 flex gap-2">
                            {s.start <= todayISO() && s.end >= todayISO() && (
                              <Button
                                size="sm"
                                disabled={change.busy}
                                onClick={() =>
                                  void change.run(
                                    () =>
                                      adminChange(
                                        "POST",
                                        `/featured/${enc(s.id)}/action`,
                                        { action: "end" },
                                      ),
                                    "Feature ended",
                                  )
                                }
                              >
                                End now
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                change.clear();
                                setRemove(s);
                              }}
                            >
                              Remove
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <NoResults label="No featured schedules found" />
                  )}
                  <Pager {...state.data} onChange={setPage} />
                </>
              )}
            </AdminLoad>
          </div>
        </div>
      </div>
      <Modal
        open={Boolean(remove)}
        onClose={() => {
          if (!change.busy) setRemove(null);
        }}
        title="Remove featured schedule"
      >
        <p>
          This removes the schedule for {remove?.store?.name ?? "this item"}.
        </p>
        <MutationError message={change.error} />
        <div className="mt-5 flex justify-end gap-3">
          <Button disabled={change.busy} onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={change.busy}
            onClick={() => {
              if (remove)
                void change.run(
                  () =>
                    adminChange("POST", `/featured/${enc(remove.id)}/action`, {
                      action: "remove",
                    }),
                  "Feature removed",
                  () => setRemove(null),
                );
            }}
          >
            Remove schedule
          </Button>
        </div>
      </Modal>
    </AdminShell>
  );
}

export function AdminAnalyticsPage() {
  useDocumentTitle("Administrator analytics");
  const [draft, setDraft] = useState({
    from: addDaysISO(todayISO(), -29),
    to: todayISO(),
    categoryId: "",
    storeId: "",
  });
  const [filters, setFilters] = useState(draft);
  const query = adminQuery(filters);
  const state = useAdminResource<Analytics>(`/analytics${query}`);
  const cats = useAdminResource<{ items: AdminCategory[] }>("/categories");
  const d = state.data;
  const apply = (e: FormEvent) => {
    e.preventDefault();
    setFilters({ ...draft });
  };
  const maximum = Math.max(1, ...(d?.points.map((p) => p.visits) ?? []));
  const chart = d?.points
    .map(
      (p, i) =>
        `${12 + (i * 676) / Math.max(1, d.points.length - 1)},${168 - (p.visits / maximum) * 148}`,
    )
    .join(" ");
  return (
    <AdminShell
      title="Analytics"
      subtitle="Recorded visits to official websites, coupon copies and review activity. Referral visits are not purchases."
      actions={
        <a
          className="inline-flex rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:bg-surface-2"
          href={csvUrl(query)}
          download
        >
          Export CSV
        </a>
      }
    >
      <Card className="mb-6 p-5">
        <form
          onSubmit={apply}
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <Field label="Period" htmlFor="analytics-period">
            <Select
              id="analytics-period"
              defaultValue="30"
              onChange={(e) => {
                if (e.target.value) {
                  const next = {
                    ...draft,
                    from: addDaysISO(todayISO(), 1 - Number(e.target.value)),
                    to: todayISO(),
                  };
                  setDraft(next);
                  setFilters(next);
                }
              }}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="">Custom range</option>
            </Select>
          </Field>
          <Field label="From" htmlFor="analytics-from">
            <Input
              id="analytics-from"
              type="date"
              max={todayISO()}
              value={draft.from}
              onChange={(e) =>
                setDraft((f) => ({ ...f, from: e.target.value }))
              }
              required
            />
          </Field>
          <Field label="To" htmlFor="analytics-to">
            <Input
              id="analytics-to"
              type="date"
              max={todayISO()}
              value={draft.to}
              onChange={(e) => setDraft((f) => ({ ...f, to: e.target.value }))}
              required
            />
          </Field>
          <Field label="Category filter" htmlFor="analytics-category">
            <Select
              id="analytics-category"
              value={draft.categoryId}
              onChange={(e) =>
                setDraft((f) => ({ ...f, categoryId: e.target.value }))
              }
            >
              <option value="">All categories</option>
              {cats.data?.items.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Store ID (optional)" htmlFor="analytics-store">
            <Input
              id="analytics-store"
              placeholder="e.g. urban-nest"
              value={draft.storeId}
              onChange={(e) =>
                setDraft((f) => ({ ...f, storeId: e.target.value }))
              }
            />
          </Field>
          <Button variant="primary" type="submit">
            Apply filters
          </Button>
        </form>
      </Card>
      <AdminLoad state={state}>
        {d && (
          <>
            <Stats
              values={[
                ["Referral visits", d.totals.visits],
                ["Coupon copies", d.totals.couponCopies],
                ["New reviews", d.totals.newReviews],
                ["Stores with visits", d.totals.storesWithVisits],
              ]}
            />
            <Card className="mb-6 p-5">
              <h2 className="text-lg font-bold">Visits over time</h2>
              <p className="mt-1 text-sm text-muted">
                {d.from} to {d.to} · Riyadh calendar days
              </p>
              {d.totals.visits ? (
                <svg
                  className="mt-4 h-auto w-full"
                  viewBox="0 0 700 185"
                  role="img"
                  aria-label={`Daily referral visits from ${d.from} to ${d.to}. A data table follows.`}
                >
                  <line
                    x1="12"
                    y1="168"
                    x2="688"
                    y2="168"
                    stroke="currentColor"
                    opacity="0.2"
                  />
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    points={chart}
                    className="text-brand-text"
                  />
                </svg>
              ) : (
                <p className="my-8 text-muted">No activity recorded.</p>
              )}
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  Show daily data table
                </summary>
                <div className="mt-3 max-h-64 overflow-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Daily referral visits</caption>
                    <thead>
                      <tr>
                        <th className="p-2">Date</th>
                        <th className="p-2">Visits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.points.map((p) => (
                        <tr className="border-t border-line" key={p.day}>
                          <td className="p-2">{p.day}</td>
                          <td className="p-2">{p.visits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </Card>
            <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
              <Card className="overflow-hidden p-5">
                <h2 className="mb-4 text-lg font-bold">
                  Stores ranked by visits
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">
                      Store analytics for the selected filters
                    </caption>
                    <thead>
                      <tr>
                        <th className="p-2">Store</th>
                        <th className="p-2">Visits</th>
                        <th className="p-2">Copies</th>
                        <th className="p-2">Reviews</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.stores.map((s) => (
                        <tr className="border-t border-line" key={s.id}>
                          <td className="p-2">
                            {s.name}
                            <span className="block text-xs text-muted">
                              {s.category}
                            </span>
                          </td>
                          <td className="p-2">{s.visits}</td>
                          <td className="p-2">{s.couponCopies}</td>
                          <td className="p-2">{s.newReviews}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
              <Card className="p-5">
                <h2 className="mb-4 text-lg font-bold">By category</h2>
                {d.categories.map((c) => (
                  <div
                    className="flex justify-between gap-3 border-b border-line py-3 text-sm"
                    key={c.name}
                  >
                    <span>{c.name}</span>
                    <b>{c.visits}</b>
                  </div>
                ))}
              </Card>
            </div>
          </>
        )}
      </AdminLoad>
    </AdminShell>
  );
}

export function AdminSupportPage() {
  const { ticketId } = useParams();
  return ticketId ? (
    <SupportConversation key={ticketId} ticketId={ticketId} />
  ) : (
    <SupportList />
  );
}
function SupportList() {
  useDocumentTitle("Support requests");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const state = useAdminResource<Page<AdminTicket>>(
    `/support${adminQuery({ status, q, page })}`,
  );
  return (
    <AdminShell
      title="Support requests"
      subtitle="Read and answer store owners' requests."
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Field label="Search support requests" htmlFor="support-search">
          <Input
            id="support-search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
        <Field label="Support status" htmlFor="support-status">
          <Select
            id="support-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {["all", "open", "answered", "closed"].map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All requests" : s}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <AdminLoad state={state}>
        {state.data && (
          <>
            {state.data.items.length ? (
              <Card className="divide-y divide-line">
                {state.data.items.map((t) => (
                  <Link
                    className="flex flex-wrap items-center justify-between gap-3 p-5 hover:bg-surface-2"
                    to={`/admin/support/${enc(t.id)}`}
                    key={t.id}
                  >
                    <div>
                      <h2 className="font-semibold">
                        {t.subject}
                        {t.adminUnread ? " · Unread" : ""}
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        {t.ref} · {t.topic} ·{" "}
                        {t.store?.name ?? "General request"}
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                  </Link>
                ))}
              </Card>
            ) : (
              <NoResults label="No support requests found" />
            )}
            <Pager {...state.data} onChange={setPage} />
          </>
        )}
      </AdminLoad>
    </AdminShell>
  );
}
function SupportConversation({ ticketId }: { ticketId: string }) {
  useDocumentTitle("Support conversation");
  const state = useAdminResource<TicketDetail>(`/support/${enc(ticketId)}`);
  const [text, setText] = useState("");
  const change = useAdminMutation();
  const t = state.data?.ticket;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void change.run(
      () => adminChange("POST", `/support/${enc(ticketId)}/messages`, { text }),
      "Reply sent",
      () => setText(""),
    );
  };
  return (
    <AdminShell
      title={t?.subject ?? "Support conversation"}
      subtitle={t ? `${t.ref} · ${t.topic}` : undefined}
      actions={<Button to="/admin/support">Back to requests</Button>}
    >
      <AdminLoad state={state}>
        {t && (
          <div className="mx-auto max-w-3xl space-y-5">
            <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <p className="font-semibold">
                  {state.data?.owner?.name ?? "Store owner"}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {state.data?.owner?.email}
                </p>
                <div className="mt-2">
                  <StatusBadge status={t.status} />
                </div>
              </div>
              <Button
                disabled={change.busy}
                onClick={() =>
                  void change.run(
                    () =>
                      adminChange("PATCH", `/support/${enc(ticketId)}/status`, {
                        status: t.status === "closed" ? "open" : "closed",
                      }),
                    "Request status updated",
                  )
                }
              >
                {t.status === "closed" ? "Reopen request" : "Close request"}
              </Button>
            </Card>
            <Card className="divide-y divide-line">
              {t.messages.map((m, i) => (
                <div key={m.id ?? i} className="p-5">
                  <p className="text-sm font-bold">
                    {m.name} ·{" "}
                    {m.from === "admin" ? "Administrator" : "Store owner"}
                  </p>
                  <p className="mt-2 break-words whitespace-pre-wrap">
                    {m.text}
                  </p>
                  <p className="mt-2 text-xs text-muted">{formatDate(m.at)}</p>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <form onSubmit={submit}>
                <MutationError message={change.error} />
                <Field
                  label="Reply to owner"
                  htmlFor="support-reply"
                  error={change.errors.text}
                >
                  <TextArea
                    id="support-reply"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    required
                    maxLength={2000}
                    rows={4}
                  />
                </Field>
                <p className="mt-2 text-xs text-muted">
                  Sending a reply marks the request as answered, including a
                  previously closed request.
                </p>
                <Button
                  className="mt-4"
                  type="submit"
                  variant="primary"
                  loading={change.busy}
                >
                  Send reply
                </Button>
              </form>
            </Card>
          </div>
        )}
      </AdminLoad>
    </AdminShell>
  );
}
export function AdminSectionPage() {
  return <Navigate to="/admin" replace />;
}
