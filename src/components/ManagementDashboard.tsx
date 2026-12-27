
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabaseClient";
import "./ManagementDashboard.css";

type Role = "owner" | "admin" | "staff" | "student";

type Props = {
  user: User;
  role: Role;
  onSignOut: () => void;
  onViewHome: () => void;
};

type ItemRecord = {
  id: string;
  title: string;
  report_type: string;
  category: string;
  location: string;
  status: string;
  created_at: string;
};

type ClaimRecord = {
  id: string;
  item_id: string;
  claimant_id: string;
  claim_description: string;
  status: string;
  created_at: string;
};

type ProfileRecord = {
  id: string;
  full_name: string;
  email: string | null;
  matric_number: string | null;
  department: string | null;
  role: Role;
};

function ManagementDashboard({
  user,
  role,
  onSignOut,
  onViewHome,
}: Props) {
  const [activeTab, setActiveTab] = useState("overview");
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const canManage = role === "owner" || role === "admin";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    if (role === "staff") {
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, department, role")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        setError(profileError.message);
      } else if (!data) {
        setError("Your staff profile could not be found.");
      }

      setLoading(false);
      return;
    }

    const requests = await Promise.all([
      supabase
        .from("items")
        .select("id, title, report_type, category, location, status, created_at")
        .order("created_at", { ascending: false })
        .limit(200),

      supabase
        .from("claims")
        .select("id, item_id, claimant_id, claim_description, status, created_at")
        .order("created_at", { ascending: false })
        .limit(200),

      supabase
        .from("profiles")
        .select("id, full_name, email, matric_number, department, role")
        .order("created_at", { ascending: false })
        .limit(300),
    ]);

    const [itemsResult, claimsResult, profilesResult] = requests;

    if (itemsResult.error) {
      setError(`Items: ${itemsResult.error.message}`);
    } else {
      setItems((itemsResult.data ?? []) as ItemRecord[]);
    }

    if (claimsResult.error) {
      setError((previous) =>
        previous
          ? `${previous} | Claims: ${claimsResult.error.message}`
          : `Claims: ${claimsResult.error.message}`
      );
    } else {
      setClaims((claimsResult.data ?? []) as ClaimRecord[]);
    }

    if (profilesResult.error) {
      setError((previous) =>
        previous
          ? `${previous} | Profiles: ${profilesResult.error.message}`
          : `Profiles: ${profilesResult.error.message}`
      );
    } else {
      setProfiles((profilesResult.data ?? []) as ProfileRecord[]);
    }

    setLoading(false);
  }, [role, user.id]);
useEffect(() => {
  let active = true;

  const run = async () => {
    if (!active) return;
    await loadData();
  };

  void run();

  return () => {
    active = false;
  };
}, [loadData, refreshKey]);
  const updateItemStatus = async (
    itemId: string,
    status: string
  ) => {
    setWorkingId(itemId);

    const { error } = await supabase
      .from("items")
      .update({ status })
      .eq("id", itemId);

    if (error) {
      alert(`Unable to update item: ${error.message}`);
    } else {
      await loadData();
    }

    setWorkingId("");
  };

  const reviewClaim = async (
    claimId: string,
    status: "approved" | "rejected"
  ) => {
    setWorkingId(claimId);

    const { error } = await supabase
      .from("claims")
      .update({
        status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", claimId);

    if (error) {
      alert(`Unable to review claim: ${error.message}`);
    } else {
      await loadData();
    }

    setWorkingId("");
  };

  const changeUserRole = async (
    targetUserId: string,
    newRole: "admin" | "staff" | "student"
  ) => {
    if (role !== "owner") return;

    const confirmed = window.confirm(
      `Change this account's role to ${newRole.toUpperCase()}?`
    );

    if (!confirmed) return;

    setWorkingId(targetUserId);

    const { error } = await supabase.rpc("set_user_role", {
      target_user_id: targetUserId,
      new_role: newRole,
    });

    if (error) {
      alert(`Role update failed: ${error.message}`);
    } else {
      alert("Account role updated successfully.");
      await loadData();
    }

    setWorkingId("");
  };

  const pendingItems = items.filter(
    (item) => item.status === "pending_review"
  );

  const pendingClaims = claims.filter(
    (claim) => claim.status === "pending"
  );

  const displayName =
    profiles.find((profile) => profile.id === user.id)?.full_name ||
    user.email?.split("@")[0] ||
    "Management User";

  const title =
    role === "owner"
      ? "Owner Control Center"
      : role === "admin"
        ? "Administration"
        : "Staff Workspace";

  return (
    <div className="management-app">
      <aside className="management-sidebar">
        <div className="management-brand">
          <div className="management-logo">S</div>
          <div>
            <strong>SUMAS<span>.</span></strong>
            <small>LOST & FOUND</small>
          </div>
        </div>

        <div className="management-user">
          <div className="management-avatar">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{displayName}</strong>
            <span>{role.toUpperCase()}</span>
          </div>
        </div>

        <nav className="management-nav">
          <p className="management-nav-label">WORKSPACE</p>

          <button
            className={activeTab === "overview" ? "selected" : ""}
            onClick={() => setActiveTab("overview")}
          >
            <span>◫</span> Overview
          </button>

          {canManage && (
            <>
              <button
                className={activeTab === "items" ? "selected" : ""}
                onClick={() => setActiveTab("items")}
              >
                <span>▣</span> Item Reports
                {pendingItems.length > 0 && (
                  <small>{pendingItems.length}</small>
                )}
              </button>

              <button
                className={activeTab === "claims" ? "selected" : ""}
                onClick={() => setActiveTab("claims")}
              >
                <span>✓</span> Claims
                {pendingClaims.length > 0 && (
                  <small>{pendingClaims.length}</small>
                )}
              </button>
            </>
          )}

          {role === "owner" && (
            <button
              className={activeTab === "users" ? "selected" : ""}
              onClick={() => setActiveTab("users")}
            >
              <span>♙</span> User Management
            </button>
          )}

          <p className="management-nav-label management-nav-bottom">
            GENERAL
          </p>

          <button onClick={onViewHome}>
            <span>⌂</span> Public Website
          </button>

          <button onClick={() => setRefreshKey((value) => value + 1)}>
            <span>↻</span> Refresh Data
          </button>
        </nav>

        <button className="management-logout" onClick={onSignOut}>
          ↗ Sign Out
        </button>
      </aside>

      <main className="management-main">
        <header className="management-header">
          <div>
            <p>SUMAS LOST & FOUND / MANAGEMENT</p>
            <h1>{title}</h1>
          </div>

          <div className="management-header-right">
            <span className="management-online-dot" />
            System connected
          </div>
        </header>

        {error && (
          <div className="management-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="management-empty">
            <div className="management-spinner" />
            <p>Loading management data...</p>
          </div>
        ) : (
          <>
            {activeTab === "overview" && (
              <>
                {role === "staff" ? (
                  <section className="management-welcome">
                    <span className="management-kicker">STAFF ACCESS</span>
                    <h2>Welcome to your workspace.</h2>
                    <p>
                      Your account has restricted Staff access.
                      Specific responsibilities must be assigned before
                      management actions become available.
                    </p>
                    <div className="management-notice">
                      You do not have permission to moderate reports,
                      approve claims or change account roles.
                    </div>
                  </section>
                ) : (
                  <>
                    <section className="management-welcome">
                      <span className="management-kicker">
                        SYSTEM OVERVIEW
                      </span>
                      <h2>Welcome back, {displayName}.</h2>
                      <p>
                        Monitor campus reports, review claims and manage
                        Lost & Found activity.
                      </p>
                    </section>

                    <section className="management-stats">
                      <article>
                        <span>Total Reports</span>
                        <strong>{items.length}</strong>
                        <small>Recorded item reports</small>
                      </article>

                      <article>
                        <span>Awaiting Review</span>
                        <strong>{pendingItems.length}</strong>
                        <small>Reports pending moderation</small>
                      </article>

                      <article>
                        <span>Pending Claims</span>
                        <strong>{pendingClaims.length}</strong>
                        <small>Claims awaiting decisions</small>
                      </article>

                      {role === "owner" && (
                        <article>
                          <span>Registered Users</span>
                          <strong>{profiles.length}</strong>
                          <small>Profiles currently visible</small>
                        </article>
                      )}
                    </section>

                    <section className="management-panel">
                      <div className="management-panel-heading">
                        <div>
                          <span className="management-kicker">
                            RECENT ACTIVITY
                          </span>
                          <h2>Latest item reports</h2>
                        </div>
                        <button onClick={() => setActiveTab("items")}>
                          View reports →
                        </button>
                      </div>

                      {items.slice(0, 5).map((item) => (
                        <div className="management-record" key={item.id}>
                          <div>
                            <strong>{item.title}</strong>
                            <span>
                              {item.report_type} · {item.category} · {item.location}
                            </span>
                          </div>
                          <span className={`management-status ${item.status}`}>
                            {item.status.replaceAll("_", " ")}
                          </span>
                        </div>
                      ))}

                      {items.length === 0 && (
                        <p className="management-muted">
                          No item reports are available.
                        </p>
                      )}
                    </section>
                  </>
                )}
              </>
            )}

            {activeTab === "items" && canManage && (
              <section className="management-panel">
                <div className="management-panel-heading">
                  <div>
                    <span className="management-kicker">MODERATION</span>
                    <h2>Item reports</h2>
                  </div>
                  <span>{items.length} reports</span>
                </div>

                {items.map((item) => (
                  <div className="management-record management-record-wide" key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <span>
                        {item.report_type} · {item.category} · {item.location}
                      </span>
                      <span>
                        Submitted {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="management-record-actions">
                      <span className={`management-status ${item.status}`}>
                        {item.status.replaceAll("_", " ")}
                      </span>

                      <select
                        value={item.status}
                        disabled={workingId === item.id}
                        onChange={(event) =>
                          updateItemStatus(item.id, event.target.value)
                        }
                        aria-label={`Change status for ${item.title}`}
                      >
                        <option value="pending_review">Pending review</option>
                        <option value="published">Published</option>
                        <option value="claim_pending">Claim pending</option>
                        <option value="returned">Returned</option>
                        <option value="closed">Closed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                  </div>
                ))}

                {items.length === 0 && (
                  <p className="management-muted">No reports found.</p>
                )}
              </section>
            )}

            {activeTab === "claims" && canManage && (
              <section className="management-panel">
                <div className="management-panel-heading">
                  <div>
                    <span className="management-kicker">CLAIM REVIEW</span>
                    <h2>Submitted claims</h2>
                  </div>
                  <span>{claims.length} claims</span>
                </div>

                {claims.map((claim) => (
                  <div className="management-record management-record-wide" key={claim.id}>
                    <div>
                      <strong>Claim {claim.id.slice(0, 8)}</strong>
                      <span>Item ID: {claim.item_id}</span>
                      <span>Claimant ID: {claim.claimant_id}</span>
                      <p>{claim.claim_description}</p>
                    </div>

                    <div className="management-record-actions">
                      <span className={`management-status ${claim.status}`}>
                        {claim.status}
                      </span>

                      {claim.status === "pending" && (
                        <>
                          <button
                            disabled={workingId === claim.id}
                            onClick={() => reviewClaim(claim.id, "approved")}
                          >
                            Approve
                          </button>
                          <button
                            className="management-reject"
                            disabled={workingId === claim.id}
                            onClick={() => reviewClaim(claim.id, "rejected")}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}

                {claims.length === 0 && (
                  <p className="management-muted">No claims found.</p>
                )}
              </section>
            )}

            {activeTab === "users" && role === "owner" && (
              <section className="management-panel">
                <div className="management-panel-heading">
                  <div>
                    <span className="management-kicker">OWNER CONTROL</span>
                    <h2>User management</h2>
                  </div>
                  <span>{profiles.length} profiles</span>
                </div>

                <div className="management-owner-warning">
                  You can appoint Admins and Staff or return accounts to
                  Student access. The Owner account cannot be reassigned here.
                </div>

                {profiles.map((profile) => (
                  <div className="management-record management-record-wide" key={profile.id}>
                    <div>
                      <strong>{profile.full_name || "Unnamed account"}</strong>
                      <span>{profile.email || "No email"}</span>
                      <span>
                        {profile.matric_number || "No matric number"} ·{" "}
                        {profile.department || "No department"}
                      </span>
                      <span className="management-user-id">
                        ID: {profile.id}
                      </span>
                    </div>

                    <div className="management-record-actions">
                      {profile.role === "owner" ? (
                        <span className="management-status owner">
                          OWNER
                        </span>
                      ) : (
                        <select
                          value={profile.role}
                          disabled={workingId === profile.id}
                          onChange={(event) =>
                            changeUserRole(
                              profile.id,
                              event.target.value as "admin" | "staff" | "student"
                            )
                          }
                          aria-label={`Change role for ${profile.full_name}`}
                        >
                          <option value="student">Student</option>
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    </div>
                  </div>
                ))}

                {profiles.length === 0 && (
                  <p className="management-muted">
                    No profiles are available.
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default ManagementDashboard;
