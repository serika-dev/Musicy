"use client";

import {
  AtSign,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  type LucideIcon,
  Mail,
  Shield,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getProviders, signIn, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Mode = "login" | "register";

export function AuthCard({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasGoogle, setHasGoogle] = useState(false);
  const [isRegistrationAllowed, setIsRegistrationAllowed] = useState<
    boolean | null
  >(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const { status } = useSession();

  const justRegistered = useRef(false);
  useEffect(() => {
    if (status === "authenticated" && !justRegistered.current) router.replace(callbackUrl);
  }, [status, router, callbackUrl]);

  useEffect(() => {
    getProviders().then((providers) => {
      if (providers?.google) setHasGoogle(true);
    });
  }, []);

  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.settings) {
          setIsRegistrationAllowed(true);
          return;
        }
        const sys = data.settings;
        // Prefer the uppercase key (what the admin panel writes).
        // Only fall back to the old lowercase key if the uppercase one is absent.
        const val = sys.ALLOW_REGISTRATION ?? sys.allow_registration ?? "true";
        setIsRegistrationAllowed(val !== "false");
      })
      .catch(() => setIsRegistrationAllowed(true));
  }, []);

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setError("");
    setMode(next);
    // Keep the URL in sync without a full navigation so the switch animates.
    window.history.replaceState(
      null,
      "",
      next === "login" ? "/login" : "/register",
    );
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (result?.error) setError("Invalid email or password");
      else {
        router.push(callbackUrl);
        router.refresh();
      }
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, username, displayName }),
      });
      if (response.ok) {
        // Sign straight in and hand new listeners to onboarding, rather
        // than making them type the same credentials again.
        justRegistered.current = true;
        const result = await signIn("credentials", {
          email,
          password,
          redirect: false,
        });
        if (result?.error) {
          justRegistered.current = false;
          switchMode("login");
          setError("");
        } else {
          router.push("/welcome");
          router.refresh();
        }
      } else {
        const data = await response.json();
        setError(data.message || "Registration failed");
      }
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const registrationClosed =
    mode === "register" && isRegistrationAllowed === false;

  return (
    <AuthShell
      title={mode === "login" ? "Welcome Back" : "Join Musicy"}
      subtitle={mode === "login" ? "Sign in to Musicy" : "Create your Musicy account"}
    >
      {error && (
        <div className="mb-4 animate-scale-in rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-center text-sm text-destructive">
          {error}
        </div>
      )}

      {registrationClosed ? (
        <div className="space-y-6 py-2 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-orange-500/20 bg-orange-500/10">
            <Shield className="h-8 w-8 text-orange-500" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-bold">Registration Closed</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              New user registration is currently disabled by the site
              administrator. Please check back later.
            </p>
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => switchMode("login")}
          >
            Back to sign in
          </Button>
        </div>
      ) : (
        <div key={mode} className="animate-scale-in space-y-4">
          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <Field
                id="login-email"
                icon={Mail}
                autoComplete="username"
                label="Email"
                type="email"
                value={email}
                onChange={setEmail}
              />
              <Field
                id="login-password"
                icon={Lock}
                autoComplete="current-password"
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
              />
              <SubmitButton loading={loading} label="Sign in" />
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <Field
                id="reg-email"
                icon={Mail}
                autoComplete="email"
                label="Email"
                type="email"
                value={email}
                onChange={setEmail}
              />
              <Field
                id="reg-username"
                icon={AtSign}
                autoComplete="username"
                label="Username"
                type="text"
                value={username}
                onChange={setUsername}
              />
              <Field
                id="reg-display"
                icon={User}
                autoComplete="name"
                label="Display name"
                type="text"
                value={displayName}
                onChange={setDisplayName}
              />
              <Field
                id="reg-password"
                icon={Lock}
                autoComplete="new-password"
                label="Password (6 characters or more)"
                type="password"
                value={password}
                onChange={setPassword}
                minLength={6}
              />
              <SubmitButton
                loading={loading}
                disabled={isRegistrationAllowed === null}
                label="Create account"
              />
            </form>
          )}

          {hasGoogle && (
            <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-[#0a0a0c] px-2 text-muted-foreground">
                    or
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="glass"
                className="w-full press"
                onClick={() => signIn("google", { callbackUrl })}
              >
                Continue with Google
              </Button>
            </>
          )}
        </div>
      )}
      {!registrationClosed && (
        <p className="mt-5 text-center text-sm text-gray-300">
          {mode === "login" ? "Need an account?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => switchMode(mode === "login" ? "register" : "login")}
            className="min-h-11 cursor-pointer rounded px-1 font-semibold text-white outline-none hover:text-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            {mode === "login" ? "Sign up" : "Sign in"}
          </button>
        </p>
      )}
      <p className="text-center text-xs text-gray-500">
        By continuing you agree to our{" "}
        <Link href="/terms" className="underline hover:text-gray-300">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-gray-300">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthShell>
  );
}

/** The label doubles as the hint and moves up once there is something typed. */
function Field({
  id,
  label,
  type,
  icon: Icon,
  autoComplete,
  value,
  onChange,
  minLength,
}: {
  id: string;
  label: string;
  type: string;
  icon: LucideIcon;
  autoComplete: string;
  value: string;
  onChange: (v: string) => void;
  minLength?: number;
}) {
  const [revealed, setRevealed] = useState(false);
  const secret = type === "password";
  return (
    <div className="relative">
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-gray-400"
      />
      <input
        id={id}
        type={secret && revealed ? "text" : type}
        placeholder=" "
        autoComplete={autoComplete}
        autoCapitalize={autoComplete === "name" ? "words" : "none"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        minLength={minLength}
        className={cn(
          "peer h-14 w-full rounded-xl border border-[#2f2b3a] bg-[#111114] pb-1.5 pl-12 pt-5 text-base text-white outline-none transition-colors focus:border-violet-400 focus:ring-1 focus:ring-violet-400",
          secret ? "pr-14" : "pr-4",
        )}
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-12 top-2 text-xs text-gray-400 transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-base peer-focus:top-2 peer-focus:text-xs peer-focus:text-violet-300"
      >
        {label}
      </label>
      {secret && (
        <button
          type="button"
          onClick={() => setRevealed((r) => !r)}
          aria-label={revealed ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-lg text-gray-400 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          {revealed ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      )}
    </div>
  );
}

function SubmitButton({
  loading,
  label,
  disabled,
}: {
  loading: boolean;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Button
      type="submit"
      className="press h-12 w-full rounded-xl bg-violet-600 text-base font-semibold text-white shadow-[0_0_20px_rgb(139_92_246/0.25)] hover:bg-violet-500"
      disabled={loading || disabled}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {label === "Sign in" ? "Signing in..." : "Creating account..."}
        </>
      ) : (
        label
      )}
    </Button>
  );
}
