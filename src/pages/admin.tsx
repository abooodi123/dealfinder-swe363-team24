/** Member 4: administrator pages backed by Express/MongoDB (FR17-FR20). */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus, RefreshCw } from "lucide-react";
import {
  adminChange,
  adminQuery,
  enc,
  useAdminResource,
  type AdminApplication,
  type AdminCategory,
  type AdminStore,
  type ApplicationDetail,
  type Dashboard,
  type Page,
  type StoreDetail,
} from "../lib/adminApi";
import { useDocumentTitle } from "../lib/hooks";
import { formatDate, timeAgo } from "../lib/format";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Modal,
  Select,
  TextArea,
} from "../ui/kit";
import {
  AdminLoad,
  AdminShell,
  ApplicationStatusBadge,
  MutationError,
  NoResults,
  Pager,
  Stats,
  StoreStateBadge,
  useAdminMutation,
} from "../ui/admin";
export {
  AdminShell,
  ApplicationStatusBadge,
  StoreStateBadge,
  storeState,
} from "../ui/admin";

export function AdminDashboardPage() {
  useDocumentTitle("Administrator overview");
  const state = useAdminResource<Dashboard>("/dashboard");
  const d = state.data;
  return (
    <AdminShell
      title="Administrator overview"
      subtitle="Live applications, moderation, support and recent administrator decisions."
      actions={
        <Button onClick={state.reload} icon={<RefreshCw className="size-4" />}>
          Refresh
        </Button>
      }
    >
      <AdminLoad state={state}>
        {d && (
          <>
            <Stats
              values={[
                ["Waiting submissions", d.counts.pending],
                ["Reported reviews", d.counts.reported],
                ["Unread support", d.counts.support],
                ["Live stores", d.counts.liveStores],
                ["Referral visits (30 days)", d.counts.visits30],
                ["Featured today", d.counts.featured],
              ]}
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <h2 className="text-lg font-bold">Needs a decision</h2>
                <div className="mt-4 divide-y divide-line">
                  {d.applications.map((a) => (
                    <Link
                      className="block py-3 hover:text-brand-text"
                      key={a.id}
                      to={`/admin/queue/${enc(a.id)}`}
                    >
                      <span className="font-semibold">{a.ref}</span> ·{" "}
                      {a.type === "claim" ? "Ownership claim" : "New store"}
                      <p className="mt-1 text-sm text-muted">
                        Submitted {timeAgo(a.submittedAt)}
                      </p>
                    </Link>
                  ))}
                  {d.tickets.map((t) => (
                    <Link
                      key={t.id}
                      to={`/admin/support/${enc(t.id)}`}
                      className="block py-3 hover:text-brand-text"
                    >
                      <span className="font-semibold">{t.ref}</span> ·{" "}
                      {t.subject}
                    </Link>
                  ))}
                  {!d.applications.length && !d.tickets.length && (
                    <p className="py-4 text-muted">
                      No submissions or support requests waiting.
                    </p>
                  )}
                </div>
                <Button to="/admin/moderation" className="mt-4">
                  Review reported content
                </Button>
              </Card>
              <Card className="p-5">
                <h2 className="text-lg font-bold">Recent activity</h2>
                <ol className="mt-4 divide-y divide-line">
                  {d.log.map((log) => (
                    <li className="py-3" key={log.id}>
                      <p className="text-sm">{log.text}</p>
                      <p className="mt-1 text-xs text-muted">
                        {log.actor} · {timeAgo(log.at)}
                      </p>
                    </li>
                  ))}
                </ol>
                {!d.log.length && (
                  <p className="mt-4 text-muted">
                    No administrator activity recorded.
                  </p>
                )}
              </Card>
            </div>
          </>
        )}
      </AdminLoad>
    </AdminShell>
  );
}

export function AdminQueuePage() {
  useDocumentTitle("Submission queue");
  const [status, setStatus] = useState("pending");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const state = useAdminResource<Page<AdminApplication>>(
    `/applications${adminQuery({ status, type, q, page })}`,
  );
  return (
    <AdminShell
      title="Submission queue"
      subtitle="Review new stores and ownership claims. Oldest submissions appear first."
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Field label="Search submissions" htmlFor="queue-search">
          <Input
            id="queue-search"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Store name or APP reference"
          />
        </Field>
        <Field label="Application status" htmlFor="queue-status">
          <Select
            id="queue-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="pending">Waiting for review</option>
            <option value="needs_changes">Waiting for owner</option>
            <option value="decided">Decided</option>
            <option value="all">All applications</option>
          </Select>
        </Field>
        <Field label="Application type" htmlFor="queue-type">
          <Select
            id="queue-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All types</option>
            <option value="new">New stores</option>
            <option value="claim">Ownership claims</option>
          </Select>
        </Field>
      </div>
      <AdminLoad state={state}>
        {state.data && (
          <>
            {!state.data.items.length ? (
              <NoResults label="No applications found" />
            ) : (
              <Card className="divide-y divide-line">
                {state.data.items.map((a) => (
                  <Link
                    key={a.id}
                    to={`/admin/queue/${enc(a.id)}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-5 hover:bg-surface-2"
                  >
                    <div>
                      <p className="font-semibold">
                        {a.store?.name ?? "Unavailable store"}
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {a.ref} ·{" "}
                        {a.type === "claim" ? "Ownership claim" : "New store"}
                        {Boolean(a.competingCount) && " · Competing claim"}
                      </p>
                    </div>
                    <ApplicationStatusBadge status={a.status} />
                  </Link>
                ))}
              </Card>
            )}
            <Pager {...state.data} onChange={setPage} />
          </>
        )}
      </AdminLoad>
    </AdminShell>
  );
}

export function AdminApplicationPage() {
  const { appId = "" } = useParams();
  useDocumentTitle("Review application");
  const state = useAdminResource<ApplicationDetail>(
    `/applications/${enc(appId)}`,
  );
  const [action, setAction] = useState<
    "approve" | "reject" | "request_changes" | null
  >(null);
  const [reason, setReason] = useState("");
  const [items, setItems] = useState("");
  const change = useAdminMutation();
  const d = state.data;
  function decide(e: FormEvent) {
    e.preventDefault();
    if (!action) return;
    const body =
      action === "reject"
        ? { action, reason }
        : action === "request_changes"
          ? {
              action,
              items: items
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean),
            }
          : { action };
    void change.run(
      () => adminChange("POST", `/applications/${enc(appId)}/decision`, body),
      "Decision saved",
      () => setAction(null),
    );
  }
  return (
    <AdminShell
      title={d ? `Review ${d.application.ref}` : "Review application"}
      subtitle="Inspect the store, applicant and ownership evidence before making a decision."
      actions={<Button to="/admin/queue">Back to submissions</Button>}
    >
      <AdminLoad state={state}>
        {d && (
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-5">
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <h2 className="text-xl font-bold">
                    {d.store?.name ?? "Store unavailable"}
                  </h2>
                  <ApplicationStatusBadge status={d.application.status} />
                </div>
                <p>{d.store?.description}</p>
                {d.store && (
                  <>
                    <a
                      className="break-all text-brand-text underline"
                      href={d.store.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {d.store.websiteUrl}
                    </a>
                    <p className="text-sm text-muted">
                      Price level: {"$".repeat(d.store.priceLevel)} ·{" "}
                      {d.application.type === "claim"
                        ? "Ownership claim"
                        : "New store"}
                    </p>
                  </>
                )}
                <p className="text-sm">
                  Applicant: <b>{d.owner?.name ?? "Unavailable account"}</b> ·{" "}
                  {d.owner?.email}
                </p>
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="text-lg font-bold">Proof of ownership</h2>
                <p>Method: {d.application.evidence.method}</p>
                {d.application.evidence.regNumber && (
                  <p>Registration number: {d.application.evidence.regNumber}</p>
                )}
                {d.application.evidence.fileId ? (
                  <a
                    className="text-brand-text underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`${(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")}/api/evidence/${enc(d.application.evidence.fileId)}`}
                  >
                    Download{" "}
                    {d.application.evidence.fileName || "ownership evidence"}
                  </a>
                ) : d.application.evidence.fileName ? (
                  <Alert tone="warn" title="Imported evidence reference">
                    {d.application.evidence.fileName}: this demo application has
                    no uploaded file. Ask the owner to upload current evidence
                    if needed.
                  </Alert>
                ) : null}
                {d.application.evidence.method === "dns" && (
                  <p>
                    DNS verification:{" "}
                    {d.application.evidence.dnsVerified
                      ? "Verified"
                      : "Not verified"}
                  </p>
                )}
                {d.application.evidence.method === "email" && (
                  <p>
                    Business email:{" "}
                    {d.application.evidence.emailVerified || "Not supplied"}
                  </p>
                )}
                {d.application.evidence.notes && (
                  <p>{d.application.evidence.notes}</p>
                )}
              </Card>
              {d.competitors.length > 0 && (
                <Alert tone="warn" title="Competing ownership claims">
                  <p>Approving this claim closes the competing claims.</p>
                  {d.competitors.map((a) => (
                    <Link
                      className="mr-4 inline-block underline"
                      to={`/admin/queue/${enc(a.id)}`}
                      key={a.id}
                    >
                      {a.ref}
                    </Link>
                  ))}
                </Alert>
              )}
              <Card className="p-5">
                <h2 className="mb-3 text-lg font-bold">Application history</h2>
                <ol className="space-y-4">
                  {d.application.history.map((h, i) => (
                    <li key={i} className="border-l-2 border-line pl-3">
                      <p className="text-sm">{h.text}</p>
                      <p className="mt-1 text-xs text-muted">
                        {h.actor} · {formatDate(h.at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
            <Card className="h-fit space-y-4 p-5">
              <h2 className="text-lg font-bold">Decision</h2>
              {d.application.status === "pending" ? (
                <>
                  <Button
                    className="w-full"
                    variant="primary"
                    onClick={() => {
                      change.clear();
                      setAction("approve");
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    className="w-full"
                    onClick={() => {
                      change.clear();
                      setAction("request_changes");
                    }}
                  >
                    Request changes
                  </Button>
                  <Button
                    className="w-full"
                    variant="danger"
                    onClick={() => {
                      change.clear();
                      setAction("reject");
                    }}
                  >
                    Reject
                  </Button>
                </>
              ) : (
                <p className="text-muted">
                  A decision has already been recorded. The owner can read the
                  feedback in My Applications.
                </p>
              )}
              {d.application.rejectionReason && (
                <p className="text-sm">
                  Reason: {d.application.rejectionReason}
                </p>
              )}
              {d.application.feedback.map((f) => (
                <p key={f.id} className="text-sm">
                  - {f.text}
                </p>
              ))}
            </Card>
          </div>
        )}
      </AdminLoad>
      <Modal
        open={action !== null}
        onClose={() => {
          if (!change.busy) setAction(null);
        }}
        title={
          action === "approve"
            ? "Approve this application?"
            : action === "reject"
              ? "Reject application"
              : "Request corrections"
        }
        description="The owner will receive your decision and feedback."
      >
        <form onSubmit={decide}>
          <MutationError message={change.error} />
          {action === "approve" && (
            <p className="mb-5">
              This publishes the new store or assigns the claimed listing to
              this owner.
            </p>
          )}
          {action === "reject" && (
            <Field
              label="Rejection reason"
              htmlFor="reject-reason"
              error={change.errors.reason}
            >
              <TextArea
                id="reject-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={500}
                rows={4}
              />
            </Field>
          )}
          {action === "request_changes" && (
            <Field
              label="Changes required (one per line)"
              htmlFor="change-items"
              error={change.errors.items}
            >
              <TextArea
                id="change-items"
                value={items}
                onChange={(e) => setItems(e.target.value)}
                required
                rows={5}
              />
            </Field>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button onClick={() => setAction(null)} disabled={change.busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={action === "reject" ? "danger" : "primary"}
              loading={change.busy}
            >
              {action === "approve"
                ? "Confirm approval"
                : action === "reject"
                  ? "Confirm rejection"
                  : "Send changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

export function AdminCatalogPage() {
  useDocumentTitle("Store catalog");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const state = useAdminResource<Page<AdminStore>>(
    `/stores${adminQuery({ q, status, categoryId, page })}`,
  );
  const categories = useAdminResource<{ items: AdminCategory[] }>(
    "/categories",
  );
  const [dialog, setDialog] = useState<{
    store: AdminStore;
    action: "disable" | "delete";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const change = useAdminMutation();
  const open = (store: AdminStore, action: "disable" | "delete") => {
    change.clear();
    setReason("");
    setConfirmName("");
    setDialog({ store, action });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!dialog) return;
    const { store, action } = dialog;
    void change.run(
      () =>
        action === "delete"
          ? adminChange("DELETE", `/stores/${enc(store.id)}`, { confirmName })
          : adminChange("POST", `/stores/${enc(store.id)}/status`, {
              action,
              reason,
            }),
      action === "delete" ? "Store deleted" : "Store disabled",
      () => setDialog(null),
    );
  };
  return (
    <AdminShell
      title="Store catalog"
      subtitle="Manage every listing, including hidden, closed and disabled stores."
      actions={
        <Button
          variant="primary"
          to="/admin/catalog/new"
          icon={<Plus className="size-4" />}
        >
          Add a store
        </Button>
      }
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Field label="Search stores" htmlFor="catalog-search">
          <Input
            id="catalog-search"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
        <Field label="Store status" htmlFor="catalog-status">
          <Select
            id="catalog-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {["all", "active", "hidden", "closed", "disabled", "pending"].map(
              (x) => (
                <option key={x} value={x}>
                  {x === "all" ? "All statuses" : x}
                </option>
              ),
            )}
          </Select>
        </Field>
        <Field label="Category" htmlFor="catalog-category">
          <Select
            id="catalog-category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {categories.data?.items.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <MutationError message={!dialog ? change.error : ""} />
      <AdminLoad state={state}>
        {state.data && (
          <>
            {!state.data.items.length ? (
              <NoResults label="No stores found" />
            ) : (
              <Card className="divide-y divide-line">
                {state.data.items.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div className="min-w-0">
                      <h2 className="font-bold">{s.name}</h2>
                      <p className="mt-1 break-all text-sm text-muted">
                        {s.websiteUrl}
                      </p>
                      <div className="mt-2">
                        <StoreStateBadge store={s} />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" to={`/admin/catalog/${enc(s.id)}`}>
                        Edit
                      </Button>
                      {s.disabled ? (
                        <Button
                          size="sm"
                          disabled={change.busy}
                          onClick={() =>
                            void change.run(
                              () =>
                                adminChange(
                                  "POST",
                                  `/stores/${enc(s.id)}/status`,
                                  { action: "restore" },
                                ),
                              "Store restored",
                            )
                          }
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => open(s, "disable")}>
                          Disable
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => open(s, "delete")}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </Card>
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
          dialog?.action === "delete"
            ? "Permanently delete store"
            : "Disable store"
        }
      >
        <form onSubmit={submit}>
          <p className="mb-4">{dialog?.store.name}</p>
          <MutationError message={change.error} />
          {dialog?.action === "delete" ? (
            <>
              <p className="mb-4 text-sm text-muted">
                This permanently removes the listing, reviews, coupons,
                applications, favorites and featured schedules. Support
                conversations are retained.
              </p>
              <Field label="Type the exact store name" htmlFor="delete-confirm">
                <Input
                  id="delete-confirm"
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  autoComplete="off"
                  required
                />
              </Field>
            </>
          ) : (
            <Field label="Reason for disabling" htmlFor="disable-reason">
              <TextArea
                id="disable-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={500}
              />
            </Field>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button disabled={change.busy} onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={change.busy}
              disabled={
                dialog?.action === "delete" && confirmName !== dialog.store.name
              }
            >
              {dialog?.action === "delete" ? "Delete forever" : "Disable store"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

type StoreValues = {
  name: string;
  websiteUrl: string;
  description: string;
  categoryId: string;
  priceLevel: number;
  keywords: string;
  ownerEmail: string;
  contactEmail: string;
  verified: boolean;
};
const defaults: StoreValues = {
  name: "",
  websiteUrl: "https://",
  description: "",
  categoryId: "",
  priceLevel: 2,
  keywords: "",
  ownerEmail: "",
  contactEmail: "",
  verified: true,
};
export function AdminStoreFormPage() {
  const { storeId } = useParams();
  return <StoreForm key={storeId ?? "new"} storeId={storeId} />;
}
function StoreForm({ storeId }: { storeId?: string }) {
  useDocumentTitle(storeId ? "Edit store" : "Add store");
  const state = useAdminResource<StoreDetail>(
    storeId ? `/stores/${enc(storeId)}` : null,
  );
  const categories = useAdminResource<{ items: AdminCategory[] }>(
    "/categories",
  );
  const [form, setForm] = useState<StoreValues>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const navigate = useNavigate();
  const change = useAdminMutation();
  useEffect(() => {
    if (state.data && !loaded) {
      const s = state.data.store;
      setForm({
        name: s.name,
        websiteUrl: s.websiteUrl,
        description: s.description,
        categoryId: s.categoryId,
        priceLevel: s.priceLevel,
        keywords: s.keywords.join(", "),
        ownerEmail: state.data.owner?.email ?? "",
        contactEmail: s.contactEmail ?? "",
        verified: s.verified,
      });
      setLoaded(true);
    }
  }, [state.data, loaded]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    const guard = (e: MouseEvent) => {
      if (!dirty || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0)
        return;
      const link = (e.target as Element).closest("a[href]");
      if (
        link &&
        link.getAttribute("target") !== "_blank" &&
        !window.confirm("Discard your unsaved store changes?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty]);
  const set = <K extends keyof StoreValues>(key: K, value: StoreValues[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = {
      ...form,
      keywords: [
        ...new Set(
          form.keywords
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      ],
    };
    void change.run(
      () =>
        adminChange(
          storeId ? "PATCH" : "POST",
          storeId ? `/stores/${enc(storeId)}` : "/stores",
          input,
        ),
      "Store saved",
      () => {
        setDirty(false);
        navigate("/admin/catalog");
      },
    );
  };
  const fields: Array<
    [
      keyof Pick<
        StoreValues,
        "name" | "websiteUrl" | "ownerEmail" | "contactEmail" | "keywords"
      >,
      string,
      string,
    ]
  > = [
    ["name", "Store name", "text"],
    ["websiteUrl", "Official website", "url"],
    ["ownerEmail", "Owner account email (optional)", "email"],
    ["contactEmail", "Contact email (optional)", "email"],
    ["keywords", "Keywords (comma separated, up to 8)", "text"],
  ];
  return (
    <AdminShell
      title={storeId ? "Edit store" : "Add a verified store"}
      subtitle="Validate the official website and owner account before publishing."
      actions={<Button to="/admin/catalog">Back to catalog</Button>}
    >
      {!storeId || loaded ? (
        <Card className="mx-auto max-w-3xl p-5 sm:p-7">
          <form onSubmit={submit} className="space-y-5">
            <MutationError message={change.error} />
            {fields.map(([key, label, type]) => (
              <Field
                key={key}
                label={label}
                htmlFor={`store-${key}`}
                error={change.errors[key]}
              >
                <Input
                  id={`store-${key}`}
                  type={type}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  required={key === "name" || key === "websiteUrl"}
                  maxLength={key === "name" ? 80 : 300}
                />
              </Field>
            ))}
            <Field
              label="Description"
              htmlFor="store-description"
              error={change.errors.description}
            >
              <TextArea
                id="store-description"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                maxLength={300}
                required
                rows={4}
              />
              <p className="mt-1 text-xs text-muted">
                {form.description.length}/300 characters
              </p>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Category"
                htmlFor="store-categoryId"
                error={change.errors.categoryId}
              >
                <Select
                  id="store-categoryId"
                  value={form.categoryId}
                  onChange={(e) => set("categoryId", e.target.value)}
                  required
                >
                  <option value="">Choose a category</option>
                  {categories.data?.items.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                      {c.hidden ? " (hidden)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Price level" htmlFor="store-priceLevel">
                <Select
                  id="store-priceLevel"
                  value={form.priceLevel}
                  onChange={(e) => set("priceLevel", Number(e.target.value))}
                >
                  <option value={1}>$ - Low</option>
                  <option value={2}>$$ - Medium</option>
                  <option value={3}>$$$ - High</option>
                </Select>
              </Field>
            </div>
            <Checkbox
              label="Verified store"
              checked={form.verified}
              onChange={(checked) => set("verified", checked)}
            />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="primary" loading={change.busy}>
                {storeId ? "Save changes" : "Create store"}
              </Button>
              <Button to="/admin/catalog" disabled={change.busy}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <AdminLoad state={state}>{null}</AdminLoad>
      )}
    </AdminShell>
  );
}
