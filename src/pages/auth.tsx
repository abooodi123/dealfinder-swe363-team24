/**
 * Authentication pages - Member 2 (Authentication and Shopper Features).
 * Wireframes: W01-1 to W01-7. Requirements: FR01, FR09.
 *
 * Every form calls the Express API (/api/auth/...). There is no email service, so the
 * activation and reset links returned by the API are shown in a "Prototype" box.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CircleCheck, KeyRound, LogIn, MailCheck, TriangleAlert, UserPlus } from "lucide-react";
import type { User } from "../lib/types";
import { homeFor, login, useCurrentUser } from "../lib/store";
import { api, ApiError } from "../lib/api";
import { DEMO_ACCOUNTS } from "../lib/seed";
import { cn, isStrongPassword, isValidEmail, passwordChecks } from "../lib/format";
import { useDocumentTitle } from "../lib/hooks";
import { Alert, Button, Card, Checkbox, Field, Input, Spinner, useToast } from "../ui/kit";

/* ============================== Helpers ============================= */

/** Wait a little so loading states are visible, like a real network request. */
export const wait = (ms = 600) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Only follow `?next=` when it is a page inside this app (never another website). */
function safeNext(next: string | null, user: User): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return homeFor(user.role);
  if (next.startsWith("/portal") && user.role !== "owner") return homeFor(user.role);
  if (next.startsWith("/admin") && user.role !== "admin") return homeFor(user.role);
  if (/^\/(login|signup|forgot-password|activate)/.test(next)) return homeFor(user.role);
  return next;
}

/** The server's error message, or a general one for network problems. */
const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

/** Narrow centered card used by every authentication page. */
function AuthCard({ title, subtitle, icon, children, footer }: { title: string; subtitle?: ReactNode; icon?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-md items-center px-4 py-10 sm:py-14">
      <Card className="w-full p-6 shadow-xl shadow-black/5 sm:p-8">
        {icon && <div className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text [&>svg]:size-6">{icon}</div>}
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 border-t border-line pt-5 text-center text-sm text-muted">{footer}</div>}
      </Card>
    </div>
  );
}

/** Box that stands in for an email the prototype cannot send. */
function PrototypeMail({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 rounded-xl border border-dashed border-warn/50 bg-warn-soft px-4 py-3 text-sm text-warn">
      <p className="font-semibold">Prototype: no real email is sent</p>
      <div className="mt-2 text-fg">{children}</div>
    </div>
  );
}

/* =============================== Log in ============================= */

type LoginProblem = { kind: "error"; text: string } | { kind: "inactive"; email: string; link?: string };

/** W01-4, W01-5: email + password, clear errors, then back to `?next=` or the role's home. */
export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const user = useCurrentUser();
  const next = params.get("next");
  const reason = params.get("reason");

  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<LoginProblem | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in (for example after pressing Back): go straight on.
  useEffect(() => {
    if (user && !busy) navigate(safeNext(next, user), { replace: true });
  }, [user, busy, next, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: typeof errors = {};
    if (!email.trim()) found.email = "Enter your email address.";
    else if (!isValidEmail(email)) found.email = "Enter a valid email address, like name@example.com.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    setProblem(null);
    if (found.email || found.password) return;

    setBusy(true);
    const result = await login(email, password);
    if (result.ok) {
      toast({ title: `Welcome back, ${result.user.name.split(" ")[0]}` });
      navigate(safeNext(next, result.user), { replace: true });
      setBusy(false);
      return;
    }
    setBusy(false);
    setPassword("");
    // Correct password but not activated: the server sends a new activation link.
    if (result.code === "ACCOUNT_NOT_ACTIVATED") setProblem({ kind: "inactive", email: email.trim(), link: result.activationLink });
    else setProblem({ kind: "error", text: result.error });
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setErrors({});
    setProblem(null);
  };

  const signupQuery = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to save stores, write reviews or manage your store."
      icon={<LogIn />}
      footer={
        <>
          New to DealFinder?{" "}
          <Link to={`/signup${signupQuery}`} className="font-semibold whitespace-nowrap text-brand-text hover:underline">
            Create an account
          </Link>
          <span className="mx-2" aria-hidden>
            &middot;
          </span>
          <Link to="/signup/owner" className="font-semibold whitespace-nowrap text-brand-text hover:underline">
            Register a store
          </Link>
        </>
      }
    >
      {reason === "login" && !problem && (
        <Alert className="mb-5">Log in to continue. We will bring you back to the page you were on.</Alert>
      )}
      {reason === "activated" && !problem && (
        <Alert tone="ok" className="mb-5">
          Your account is active. Log in to get started.
        </Alert>
      )}
      {reason === "reset" && !problem && (
        <Alert tone="ok" className="mb-5">
          Your password was changed. Log in with the new password.
        </Alert>
      )}
      {problem?.kind === "error" && (
        <Alert tone="bad" title="We could not log you in" className="mb-5">
          {problem.text}
        </Alert>
      )}
      {problem?.kind === "inactive" && (
        <Alert tone="warn" title="Your account is not active yet" className="mb-5">
          We sent a new activation link to <strong>{problem.email}</strong>. Open it, then log in.
          {problem.link && (
            <PrototypeMail>
              The activation email contains this link:{" "}
              <Link to={problem.link} className="font-semibold text-brand-text underline">
                Activate my account
              </Link>
            </PrototypeMail>
          )}
        </Alert>
      )}

      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" htmlFor="login-email" error={errors.email}>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            invalid={!!errors.email}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            disabled={busy}
          />
        </Field>
        <Field label="Password" htmlFor="login-password" error={errors.password}>
          <PasswordInput id="login-password" autoComplete="current-password" value={password} onChange={setPassword} invalid={!!errors.password} disabled={busy} />
        </Field>
        <div className="flex justify-end">
          <Link to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="text-sm font-semibold text-brand-text hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>

      <details className="mt-6 rounded-xl border border-dashed border-line-strong p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Prototype: demo accounts</summary>
        <ul className="mt-3 space-y-2">
          {[
            ...Object.values(DEMO_ACCOUNTS).map((a) => [a.label, a.email, a.password] as const),
            ["Not activated yet", "pending@example.com", "Shopper#2026"] as const,
            ["Suspended", "blocked@example.com", "Shopper#2026"] as const,
          ].map(([label, demoEmail, demoPassword]) => (
            <li key={demoEmail} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-medium">{label}</span>
                <span className="block truncate font-mono text-xs text-subtle">{demoEmail}</span>
              </span>
              <Button size="sm" variant="soft" onClick={() => fillDemo(demoEmail, demoPassword)}>
                Fill in
              </Button>
            </li>
          ))}
        </ul>
      </details>
    </AuthCard>
  );
}

/** Password field with a Show / Hide button. */
export function PasswordInput({
  id,
  value,
  onChange,
  invalid,
  disabled,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        disabled={disabled}
        className="pr-16"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-3 hover:text-fg"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

/* ============================== Sign up ============================= */

/** Live checklist of the password rules (turns green as each rule is met). */
export function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="mt-1 grid gap-1 text-xs sm:grid-cols-2" aria-label="Password rules">
      {passwordChecks(value).map((rule) => (
        <li key={rule.label} className={cn("flex items-center gap-1.5", rule.ok ? "text-ok" : "text-subtle")}>
          <CircleCheck className={cn("size-3.5 shrink-0", !rule.ok && "opacity-40")} aria-hidden />
          {rule.label}
          <span className="sr-only">{rule.ok ? "(met)" : "(not met yet)"}</span>
        </li>
      ))}
    </ul>
  );
}

/** 9 to 15 digits; spaces, dashes, brackets and a leading + are allowed. */
export const isValidPhone = (phone: string): boolean => /^\+?[\d\s()-]+$/.test(phone.trim()) && /^\d{9,15}$/.test(phone.replace(/\D/g, ""));

interface SignUpValues {
  name: string;
  email: string;
  businessName: string;
  phone: string;
  password: string;
  confirm: string;
  terms: boolean;
}

/** Returns one message per invalid field (empty object = everything is valid). */
function validateSignUp(v: SignUpValues, owner: boolean): Partial<Record<keyof SignUpValues, string>> {
  const e: Partial<Record<keyof SignUpValues, string>> = {};
  if (!v.name.trim()) e.name = "Enter your full name.";
  else if (v.name.trim().length < 2) e.name = "Use at least 2 characters.";
  if (!v.email.trim()) e.email = "Enter your email address.";
  else if (!isValidEmail(v.email)) e.email = "Enter a valid email address, like name@example.com.";
  if (owner) {
    if (v.businessName.trim().length < 2) e.businessName = "Enter your business name.";
    if (!v.phone.trim()) e.phone = "Enter a phone number.";
    else if (!isValidPhone(v.phone)) e.phone = "Use 9 to 15 digits, for example +966 50 123 4567.";
  }
  if (!v.password) e.password = "Choose a password.";
  else if (!isStrongPassword(v.password)) e.password = "Choose a stronger password: every rule below must be met.";
  if (!v.confirm) e.confirm = "Type the password again.";
  else if (v.confirm !== v.password) e.confirm = "The two passwords do not match.";
  if (!v.terms) e.terms = "Please accept the Terms of Use to continue.";
  return e;
}

/** Shown after sign up: the account exists but must be activated from the email link. */
function CheckYourEmail({ email, link }: { email: string; link: string }) {
  return (
    <AuthCard title="Check your email" icon={<MailCheck />} subtitle={<>We sent an activation link to <strong className="text-fg">{email}</strong>. Open it to activate your account, then log in.</>}>
      <p className="text-sm text-muted">The link works for 24 hours. Lost it? Just log in and we will send a new one.</p>
      <Button className="mt-4" variant="ghost" to={`/login?email=${encodeURIComponent(email)}`}>
        Go to log in
      </Button>
      <PrototypeMail>
        The activation email contains this link:{" "}
        <Link to={link} className="font-semibold text-brand-text underline">
          Activate my account
        </Link>
      </PrototypeMail>
    </AuthCard>
  );
}

/** W01-1, W01-2 (shopper) and W01-7 (store owner, FR09). */
function SignUpForm({ owner }: { owner: boolean }) {
  const navigate = useNavigate();
  const user = useCurrentUser();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [v, setV] = useState<SignUpValues>({ name: "", email: "", businessName: "", phone: "", password: "", confirm: "", terms: false });
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpValues, string>>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ email: string; link: string } | null>(null);
  const [serverError, setServerError] = useState("");

  // Signed-in users do not need a new account.
  useEffect(() => {
    if (user && !done) navigate(homeFor(user.role), { replace: true });
  }, [user, done, navigate]);

  const set = (key: keyof SignUpValues) => (value: string) => setV((s) => ({ ...s, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found = validateSignUp(v, owner);
    setErrors(found);
    if (Object.keys(found).length) {
      // Move keyboard focus to the first field with a problem.
      window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    setServerError("");
    try {
      const { user: created, activationLink } = await api.post<{ user: User; activationLink: string }>("/auth/register", {
        name: v.name,
        email: v.email,
        password: v.password,
        role: owner ? "owner" : "shopper",
        ...(owner ? { businessName: v.businessName, phone: v.phone } : {}),
        acceptTerms: v.terms,
      });
      setDone({ email: created.email, link: activationLink });
    } catch (err) {
      // Show the server's field errors (e.g. "email already used") next to the inputs.
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN") setErrors({ email: "An account with this email already exists. Log in or reset your password instead." });
      else if (err instanceof ApiError && err.code === "VALIDATION_ERROR") setErrors(err.fieldErrors());
      else setServerError(messageOf(err));
    }
    setBusy(false);
  };

  if (done) return <CheckYourEmail email={done.email} link={done.link} />;

  const loginQuery = next ? `?next=${encodeURIComponent(next)}` : "";
  const field = (key: keyof SignUpValues) => ({ invalid: !!errors[key], "aria-describedby": errors[key] ? `su-${key}-error` : undefined, disabled: busy });

  return (
    <AuthCard
      title={owner ? "Register as a store owner" : "Create your account"}
      icon={owner ? <KeyRound /> : <UserPlus />}
      subtitle={
        owner
          ? "Manage your store's listing, coupons and replies to reviews."
          : "Save your favorite stores and share honest reviews. It takes a minute."
      }
      footer={
        <>
          Already have an account?{" "}
          <Link to={`/login${loginQuery}`} className="font-semibold whitespace-nowrap text-brand-text hover:underline">
            Log in
          </Link>
          <span className="mx-2" aria-hidden>
            &middot;
          </span>
          <Link to={owner ? "/signup" : "/signup/owner"} className="font-semibold whitespace-nowrap text-brand-text hover:underline">
            {owner ? "I am a shopper" : "I own a store"}
          </Link>
        </>
      }
    >
      {owner && (
        <Alert className="mb-5" title="Your store is not published automatically">
          After activating this account you submit your store (or claim an existing listing). Our team checks the ownership evidence before it goes live.
        </Alert>
      )}
      {serverError && (
        <Alert tone="bad" className="mb-5">
          {serverError}
        </Alert>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" htmlFor="su-name" required error={errors.name}>
          <Input id="su-name" autoComplete="name" maxLength={60} value={v.name} onChange={(e) => set("name")(e.target.value)} {...field("name")} />
        </Field>
        <Field label="Email" htmlFor="su-email" required error={errors.email} hint="We send a link here to activate your account.">
          <Input id="su-email" type="email" autoComplete="email" placeholder="you@example.com" value={v.email} onChange={(e) => set("email")(e.target.value)} {...field("email")} />
        </Field>
        {owner && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" htmlFor="su-businessName" required error={errors.businessName}>
              <Input id="su-businessName" autoComplete="organization" maxLength={80} value={v.businessName} onChange={(e) => set("businessName")(e.target.value)} {...field("businessName")} />
            </Field>
            <Field label="Phone" htmlFor="su-phone" required error={errors.phone} hint="Used by our team to verify your store.">
              <Input id="su-phone" type="tel" autoComplete="tel" placeholder="+966 50 123 4567" value={v.phone} onChange={(e) => set("phone")(e.target.value)} {...field("phone")} />
            </Field>
          </div>
        )}
        <Field label="Password" htmlFor="su-password" required error={errors.password}>
          <PasswordInput id="su-password" autoComplete="new-password" value={v.password} onChange={set("password")} invalid={!!errors.password} disabled={busy} />
          <PasswordRules value={v.password} />
        </Field>
        <Field label="Confirm password" htmlFor="su-confirm" required error={errors.confirm}>
          <PasswordInput id="su-confirm" autoComplete="new-password" value={v.confirm} onChange={set("confirm")} invalid={!!errors.confirm} disabled={busy} />
        </Field>
        <div>
          <Checkbox id="su-terms" checked={v.terms} onChange={(terms) => setV((s) => ({ ...s, terms }))} label="I agree to the Terms of Use and the Privacy Policy." />
          {errors.terms && (
            <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-sm text-bad">
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              {errors.terms}
            </p>
          )}
        </div>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? "Creating account…" : owner ? "Create store owner account" : "Create account"}
        </Button>
      </form>
    </AuthCard>
  );
}

export const SignUpPage = () => <SignUpForm owner={false} />;
export const OwnerSignUpPage = () => <SignUpForm owner />;

/* ========================= Forgot / reset password ======================== */

/** W01-6: ask for the email; the page with `?token=` shows the new password form. */
export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  return token ? <ResetPasswordForm token={token} /> : <ForgotPasswordForm initialEmail={params.get("email") ?? ""} />;
}

function ForgotPasswordForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ email: string; link: string | null } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!isValidEmail(email)) return setError("Enter a valid email address, like name@example.com.");
    setError("");
    setBusy(true);
    try {
      const { resetLink } = await api.post<{ resetLink: string | null }>("/auth/forgot-password", { email });
      setSent({ email: email.trim(), link: resetLink });
    } catch (err) {
      setError(messageOf(err));
    }
    setBusy(false);
  };

  if (sent) {
    // Same message whether or not the account exists, so the page does not reveal who has an account.
    return (
      <AuthCard
        title="Check your email"
        icon={<MailCheck />}
        subtitle={<>If an account uses <strong className="text-fg">{sent.email}</strong>, we sent it a link to choose a new password. The link works for 30 minutes.</>}
        footer={
          <Link to="/login" className="font-semibold text-brand-text hover:underline">
            Back to log in
          </Link>
        }
      >
        {sent.link && (
          <PrototypeMail>
            The reset email contains this link:{" "}
            <Link to={sent.link} className="font-semibold text-brand-text underline">
              Choose a new password
            </Link>
          </PrototypeMail>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      icon={<KeyRound />}
      subtitle="Enter the email address you signed up with. We will send you a link to choose a new password."
      footer={
        <Link to="/login" className="font-semibold text-brand-text hover:underline">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" htmlFor="fp-email" error={error}>
          <Input id="fp-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!error} disabled={busy} />
        </Field>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? "Sending…" : "Send reset link"}
        </Button>
      </form>
    </AuthCard>
  );
}

/** Shown when an activation or reset link is unknown, used or expired. */
function InvalidLink({ again }: { again: string }) {
  return (
    <AuthCard title="This link is not valid" icon={<TriangleAlert />} subtitle="It may be incomplete, already used or expired.">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="primary" to={again}>
          Get a new link
        </Button>
        <Button to="/login">Back to log in</Button>
      </div>
    </AuthCard>
  );
}

function ResetPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);

  if (invalid) return <InvalidLink again="/forgot-password" />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: typeof errors = {};
    if (!isStrongPassword(password)) found.password = "Choose a stronger password: every rule below must be met.";
    if (confirm !== password) found.confirm = "The two passwords do not match.";
    setErrors(found);
    if (found.password || found.confirm) return;
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { token, password });
      navigate("/login?reason=reset", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_TOKEN") setInvalid(true);
      else setErrors({ password: messageOf(err) });
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Choose a new password" icon={<KeyRound />} subtitle="Pick something you have not used on DealFinder before.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="New password" htmlFor="rp-password" error={errors.password}>
          <PasswordInput id="rp-password" autoComplete="new-password" value={password} onChange={setPassword} invalid={!!errors.password} disabled={busy} />
          <PasswordRules value={password} />
        </Field>
        <Field label="Confirm new password" htmlFor="rp-confirm" error={errors.confirm}>
          <PasswordInput id="rp-confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} invalid={!!errors.confirm} disabled={busy} />
        </Field>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </AuthCard>
  );
}

/* ============================ Activation ============================ */

/** W01-3: the page the activation link opens. */
export function ActivatePage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"checking" | "done" | "invalid">("checking");
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return; // a link works once: do not send it twice (React StrictMode runs effects twice)
    sent.current = true;
    api
      .post("/auth/activate", { token })
      .then(() => setState("done"))
      .catch(() => setState("invalid"));
  }, [token]);

  if (state === "invalid") return <InvalidLink again="/login" />;
  if (state === "checking") {
    return (
      <AuthCard title="Activating your account…" icon={<Spinner label="Checking your link" />}>
        <p className="text-sm text-muted">This only takes a moment.</p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Your account is active" icon={<CircleCheck />} subtitle="Thanks for confirming your email. You can log in now.">
      <Button variant="primary" to="/login?reason=activated">
        Log in
      </Button>
    </AuthCard>
  );
}
