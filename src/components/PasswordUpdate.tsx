
import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabaseClient";
import "./PasswordUpdate.css";

type PasswordUpdateProps = {
  onComplete: () => void;
};

function PasswordUpdate({ onComplete }: PasswordUpdateProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) throw updateError;

      setSuccess("Your password has been updated successfully.");

      window.setTimeout(() => {
        onComplete();
      }, 1200);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.replace("/");
  };

  return (
    <main className="password-update-page">
      <section className="password-update-card">
        <div className="password-update-logo">S</div>

        <span className="password-update-eyebrow">
          SUMAS CAMPUS COMMUNITY
        </span>

        <h1>Create a new password.</h1>

        <p className="password-update-description">
          Choose a strong password to secure your SUMAS Lost & Found
          account.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="new-password">New password</label>

          <div className="password-update-input-wrap">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your new password"
              autoComplete="new-password"
              minLength={8}
              required
            />

            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <label htmlFor="confirm-password">
            Confirm new password
          </label>

          <input
            id="confirm-password"
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Enter your password again"
            autoComplete="new-password"
            minLength={8}
            required
          />

          <p className="password-update-hint">
            Use at least 8 characters.
          </p>

          {error && (
            <div className="password-update-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="password-update-success" role="status">
              {success}
            </div>
          )}

          <button
            className="password-update-submit"
            type="submit"
            disabled={loading || Boolean(success)}
          >
            {loading
              ? "Updating password..."
              : success
                ? "Password updated"
                : "Save new password"}
          </button>
        </form>

        <button
          className="password-update-back"
          type="button"
          onClick={handleSignOut}
        >
          Cancel and return to sign in
        </button>

        <div className="password-update-footer">
          SECURE ACCOUNT RECOVERY · SUMAS
        </div>
      </section>
    </main>
  );
}

export default PasswordUpdate;
