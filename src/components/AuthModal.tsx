import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabaseClient";
import "./AuthModal.css";

type AuthMode = "login" | "signup" | "forgot";

type AuthModalProps = {
  onClose: () => void;
  initialMode: "login" | "signup";
};

const MATRIC_REGEX = /^SUMAS\/\d{4}\/\d{4}$/;

function normalizeMatricNumber(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function validateMatricNumber(value: string): string {
  const normalized = normalizeMatricNumber(value);
  if (!normalized) {
    return "Matric number is required.";
  }
  if (!normalized.startsWith("SUMAS/")) {
    return "Matric number must start with SUMAS/ (format: SUMAS/YEAR/1234).";
  }
  if (!MATRIC_REGEX.test(normalized)) {
    return "Invalid matric number format. Use SUMAS/YEAR/1234 (e.g. SUMAS/2025/1234).";
  }
  return "";
}

function AuthModal({ onClose, initialMode }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [matricNumber, setMatricNumber] = useState("");
  const [matricError, setMatricError] = useState("");
  const [department, setDepartment] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setMessage("");

    if (mode === "signup") {
      const normalizedMatric = normalizeMatricNumber(matricNumber);
      const validationMsg = validateMatricNumber(normalizedMatric);
      setMatricNumber(normalizedMatric);
      if (validationMsg) {
        setMatricError(validationMsg);
        setError(validationMsg);
        document.getElementById("auth-matric")?.focus();
        return;
      }
      setMatricError("");
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        const normalizedMatric = normalizeMatricNumber(matricNumber);

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/?verified=signup`,
            data: {
              full_name: fullName.trim(),
              matric_number: normalizedMatric,
              department: department.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          onClose();
        } else {
          setMessage(
            "Registration successful. Please check your email and click the confirmation link to activate your account."
          );
        }
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        onClose();
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/?flow=recovery`,
          }
        );

        if (error) throw error;

        setMessage(
          "If an account exists for this email, a password reset link will be sent. Please check your inbox."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="auth-close"
          type="button"
          onClick={onClose}
          aria-label="Close authentication"
        >
          ×
        </button>

        <div className="auth-brand-icon">S</div>

        <div className="auth-eyebrow">SUMAS CAMPUS COMMUNITY</div>

        <h2 id="auth-title">
          {mode === "login" && "Welcome back."}
          {mode === "signup" && "Create your account."}
          {mode === "forgot" && "Reset your password."}
        </h2>

        <p className="auth-subtitle">
          {mode === "login" && "Sign in to access your campus account."}
          {mode === "signup" && "Join the SUMAS Lost & Found community."}
          {mode === "forgot" && "Enter your email to receive a reset link."}
        </p>

        <form onSubmit={handleSubmit} noValidate={mode === "signup"}>
          {mode === "signup" && (
            <>
              <label htmlFor="auth-fullname">Full name</label>
              <input
                id="auth-fullname"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                required
              />

              <label htmlFor="auth-matric">Matric number</label>
              <input
                id="auth-matric"
                type="text"
                placeholder="SUMAS/2025/1234"
                value={matricNumber}
                aria-invalid={Boolean(matricError)}
                style={
                  matricError
                    ? {
                        borderColor: "#dc2626",
                        boxShadow: "0 0 0 2px rgba(220, 38, 38, 0.2)",
                        backgroundColor: "rgba(220, 38, 38, 0.06)",
                      }
                    : undefined
                }
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setMatricNumber(next);
                  if (matricError) {
                    setMatricError(validateMatricNumber(next));
                  }
                }}
                onBlur={() => setMatricError(validateMatricNumber(matricNumber))}
                required
              />
              {matricError && (
                <div
                  role="alert"
                  style={{
                    color: "#dc2626",
                    fontSize: "0.82rem",
                    marginTop: "0.3rem",
                    marginBottom: "0.5rem",
                  }}
                >
                  {matricError}
                </div>
              )}

              <label htmlFor="auth-department">Department</label>
              <input
                id="auth-department"
                type="text"
                placeholder="Enter your department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
              />
            </>
          )}

          <label htmlFor="auth-email">Email address</label>
          <input
            id="auth-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          {mode !== "forgot" && (
            <>
              <label htmlFor="auth-password">Password</label>

              <div className="auth-password-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  className="auth-show-password"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </>
          )}

          {mode === "login" && (
            <button
              type="button"
              className="auth-forgot"
              onClick={() => {
                setMode("forgot");
                setError("");
                setMessage("");
              }}
            >
              Forgot password?
            </button>
          )}

          {error && <div className="auth-error">{error}</div>}
          {message && <div className="auth-message">{message}</div>}

          <button
            className="auth-submit"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Sign In"
                : mode === "signup"
                  ? "Create Account"
                  : "Send Reset Link"}
          </button>
        </form>

        <div className="auth-switch">
          {mode === "login" && (
            <>
              Don't have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                  setMessage("");
                  setMatricError("");
                }}
              >
                Create one
              </button>
            </>
          )}

          {mode === "signup" && (
            <>
              Already registered?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                  setMessage("");
                  setMatricError("");
                }}
              >
                Sign in
              </button>
            </>
          )}

          {mode === "forgot" && (
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setMessage("");
              }}
            >
              Back to sign in
            </button>
          )}
        </div>

        <div className="auth-security">
          SECURE CAMPUS ACCOUNT · SUMAS
        </div>
      </section>
    </div>
  );
}

export default AuthModal;