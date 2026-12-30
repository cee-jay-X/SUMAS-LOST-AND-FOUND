
import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabaseClient";
import "./ManagementDashboard.css";

type Role = "owner" | "admin" | "staff" | "student";
type Tab = "overview" | "items" | "claims" | "users";

type ItemRecord = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string | null;
  report_type: string | null;
  location: string | null;
  status: string;
  image_url: string | null;
  created_at: string;
};

type ClaimRecord = {
  id: string;
  item_id: string;
  claimant_id: string;
  claim_description: string;
  private_evidence: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type ProfileRecord = {
  id: string;
  full_name: string | null;
  email: string | null;
  matric_number: string | null;
  department: string | null;
  role: Role;
};

type Props = {
  user: User;
  role: Role;
  onSignOut: () => void;
  onViewHome: () => void;
  onViewAsStudent?: () => void;
};

const formatDate = (date: string | null | undefined) => {
  if (!date) return "Not available";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Not available";

  return parsed.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const shortId = (id: string | null | undefined) => {
  return id ? `${id.slice(0, 8)}...` : "Unavailable";
};

const normalise = (value: string | null | undefined) => {
  return (value || "").toLowerCase().trim();
};

const getStatusClass = (status: string) => {
  const value = normalise(status);

  if (["approved", "active", "accepted", "resolved"].includes(value)) {
    return "success";
  }

  if (["pending", "pending_review"].includes(value)) {
    return "warning";
  }

  if (["rejected", "declined", "closed"].includes(value)) {
    return "danger";
  }

  return "neutral";
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`management-status management-status-${getStatusClass(status)}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="management-empty">
      <div className="management-empty-icon">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export default function ManagementDashboard({
  user,
  role,
  onSignOut,
  onViewHome,
  onViewAsStudent,
}: Props) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [selectedItem, setSelectedItem] = useState<ItemRecord | null>(null);
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null);

  const canManage = role === "owner" || role === "admin";
  const isOwner = role === "owner";

  const loadDashboardData = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const itemRequest = supabase
          .from("items")
          .select(
            "id,user_id,title,description,category,report_type,location,status,image_url,created_at"
          )
          .order("created_at", { ascending: false });

        const claimRequest = supabase
          .from("claims")
          .select(
            "id,item_id,claimant_id,claim_description,private_evidence,status,reviewed_by,reviewed_at,created_at"
          )
          .order("created_at", { ascending: false });

        const [itemResult, claimResult] = await Promise.all([
          itemRequest,
          claimRequest,
        ]);

        if (itemResult.error) throw itemResult.error;
        if (claimResult.error) throw claimResult.error;

        setItems((itemResult.data || []) as ItemRecord[]);
        setClaims((claimResult.data || []) as ClaimRecord[]);

        if (canManage) {
          const profileResult = await supabase
            .from("profiles")
            .select(
              "id,full_name,email,matric_number,department,role"
            )
            .order("created_at", { ascending: false });

          if (profileResult.error) throw profileResult.error;

          setProfiles((profileResult.data || []) as ProfileRecord[]);
        } else {
          setProfiles([]);
        }
      } catch (err) {
        console.error("Management dashboard loading error:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load dashboard information."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canManage]
  );

  useEffect(() => {
    let active = true;

    const load = async () => {
      setError("");

      try {
        const [itemResult, claimResult] = await Promise.all([
          supabase
            .from("items")
            .select(
              "id,user_id,title,description,category,report_type,location,status,image_url,created_at"
            )
            .order("created_at", { ascending: false }),

          supabase
            .from("claims")
            .select(
              "id,item_id,claimant_id,claim_description,private_evidence,status,reviewed_by,reviewed_at,created_at"
            )
            .order("created_at", { ascending: false }),
        ]);

        if (itemResult.error) throw itemResult.error;
        if (claimResult.error) throw claimResult.error;

        let profileData: ProfileRecord[] = [];

        if (canManage) {
          const profileResult = await supabase
            .from("profiles")
            .select(
              "id,full_name,email,matric_number,department,role"
            )
            .order("created_at", { ascending: false });

          if (profileResult.error) throw profileResult.error;

          profileData = (profileResult.data || []) as ProfileRecord[];
        }

        if (!active) return;

        setItems((itemResult.data || []) as ItemRecord[]);
        setClaims((claimResult.data || []) as ClaimRecord[]);
        setProfiles(profileData);
      } catch (err) {
        console.error("Management dashboard error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard information."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [canManage]);

  const pendingItems = useMemo(
    () =>
      items.filter((item) =>
        ["pending", "pending_review"].includes(normalise(item.status))
      ),
    [items]
  );

  const pendingClaims = useMemo(
    () =>
      claims.filter(
        (claim) => normalise(claim.status) === "pending"
      ),
    [claims]
  );

  const approvedItems = useMemo(
    () =>
      items.filter(
        (item) => normalise(item.status) === "approved"
      ),
    [items]
  );

  const lostItems = useMemo(
    () =>
      items.filter(
        (item) => normalise(item.report_type) === "lost"
      ),
    [items]
  );

  const foundItems = useMemo(
    () =>
      items.filter(
        (item) => normalise(item.report_type) === "found"
      ),
    [items]
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  const profileMap = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles]
  );

  const filteredItems = useMemo(() => {
    const query = normalise(searchTerm);

    if (!query) return items;

    return items.filter((item) =>
      [
        item.title,
        item.description,
        item.category,
        item.location,
        item.report_type,
        item.status,
      ]
        .map(normalise)
        .some((value) => value.includes(query))
    );
  }, [items, searchTerm]);

  const filteredClaims = useMemo(() => {
    const query = normalise(searchTerm);

    if (!query) return claims;

    return claims.filter((claim) => {
      const item = itemMap.get(claim.item_id);
      const claimant = profileMap.get(claim.claimant_id);

      return [
        claim.claim_description,
        claim.private_evidence,
        claim.status,
        item?.title,
        claimant?.full_name,
        claimant?.email,
        claimant?.matric_number,
      ]
        .map(normalise)
        .some((value) => value.includes(query));
    });
  }, [claims, searchTerm, itemMap, profileMap]);

  const filteredProfiles = useMemo(() => {
    const query = normalise(searchTerm);

    if (!query) return profiles;

    return profiles.filter((profile) =>
      [
        profile.full_name,
        profile.email,
        profile.matric_number,
        profile.department,
        profile.role,
      ]
        .map(normalise)
        .some((value) => value.includes(query))
    );
  }, [profiles, searchTerm]);

  const handleRefresh = async () => {
    await loadDashboardData(true);
    setNotice("Dashboard information refreshed.");
    window.setTimeout(() => setNotice(""), 3000);
  };

  const updateItemStatus = async (
    item: ItemRecord,
    newStatus: "approved" | "rejected"
  ) => {
    if (!canManage) return;

    const action = newStatus === "approved" ? "approve" : "reject";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${item.title}"?`
    );

    if (!confirmed) return;

    setActionLoading(item.id);
    setError("");
    setNotice("");

    try {
      const { error: updateError } = await supabase
        .from("items")
        .update({ status: newStatus })
        .eq("id", item.id);

      if (updateError) throw updateError;

      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: newStatus }
            : entry
        )
      );

      setSelectedItem(null);
      setNotice(`Item successfully ${action}d.`);
    } catch (err) {
      console.error("Item status update error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update item status."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const updateClaimStatus = async (
    claim: ClaimRecord,
    newStatus: "approved" | "rejected"
  ) => {
    if (!canManage) return;

    const action = newStatus === "approved" ? "approve" : "reject";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this claim?`
    );

    if (!confirmed) return;

    setActionLoading(claim.id);
    setError("");
    setNotice("");

    try {
      const { error: updateError } = await supabase
        .from("claims")
        .update({
          status: newStatus,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", claim.id);

      if (updateError) throw updateError;

      setClaims((current) =>
        current.map((entry) =>
          entry.id === claim.id
            ? {
                ...entry,
                status: newStatus,
                reviewed_by: user.id,
                reviewed_at: new Date().toISOString(),
              }
            : entry
        )
      );

      setSelectedClaim(null);
      setNotice(`Claim successfully ${action}d.`);
    } catch (err) {
      console.error("Claim status update error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update claim status."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const changeUserRole = async (
    profile: ProfileRecord,
    newRole: Role
  ) => {
    if (!isOwner) return;

    if (profile.id === user.id) {
      setError("You cannot change your own account role.");
      return;
    }

    if (profile.role === newRole) return;

    const confirmed = window.confirm(
      `Change ${profile.full_name || "this user"}'s role to ${newRole}?`
    );

    if (!confirmed) return;

    setActionLoading(profile.id);
    setError("");
    setNotice("");

    try {
      const { error: rpcError } = await supabase.rpc("set_user_role", {
        target_user_id: profile.id,
        new_role: newRole,
      });

      if (rpcError) throw rpcError;

      setProfiles((current) =>
        current.map((entry) =>
          entry.id === profile.id
            ? { ...entry, role: newRole }
            : entry
        )
      );

      setNotice("User role updated successfully.");
    } catch (err) {
      console.error("Role update error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update user role."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const deleteItem = async (item: ItemRecord) => {
    if (!canManage) return;

    const confirmed = window.confirm(
      `Permanently delete report "${item.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setActionLoading(item.id);
    setError("");
    setNotice("");

    try {
      const { error: deleteError } = await supabase
        .from("items")
        .delete()
        .eq("id", item.id);

      if (deleteError) throw deleteError;

      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setSelectedItem((current) => (current?.id === item.id ? null : current));
      setNotice("Report deleted successfully.");
    } catch (err) {
      console.error("Item delete error:", err);
      setError(
        err instanceof Error ? err.message : "Unable to delete report."
      );
    } finally {
      setActionLoading(null);
    }
  };
  const deleteUser = async (profile: ProfileRecord) => {
    if (!isOwner) return;

    if (profile.id === user.id) {
      setError("You cannot delete your own account.");
      return;
    }

    const label = profile.full_name || profile.email || "this user";
    const confirmed = window.confirm(
      `Permanently delete "${label}"? This removes their account and cannot be undone.`
    );
    if (!confirmed) return;

    setActionLoading(profile.id);
    setError("");
    setNotice("");

    try {
      const { data, error: invokeError } = await supabase.functions.invoke("delete-user", {
        body: { userId: profile.id },
      });

      if (invokeError) throw invokeError;
      if (data && typeof data === "object" && "error" in data && data.error) {
        throw new Error(String(data.error));
      }

      setProfiles((current) => current.filter((entry) => entry.id !== profile.id));
      setNotice("User account deleted successfully.");
    } catch (err) {
      console.error("User delete error:", err);
      setError(
        err instanceof Error ? err.message : "Unable to delete user account."
      );
    } finally {
      setActionLoading(null);
    }
  };
  const changeTab = (tab: Tab) => {
    setActiveTab(tab);
    setSearchTerm("");
    setMobileMenuOpen(false);
    setSelectedItem(null);
    setSelectedClaim(null);
  };

  const renderNavigation = () => (
    <>
      <button
        className={`management-nav-item ${
          activeTab === "overview" ? "active" : ""
        }`}
        onClick={() => changeTab("overview")}
      >
        <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã¢â‚¬Â¹ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â </span>
        Overview
      </button>

      <button
        className={`management-nav-item ${
          activeTab === "items" ? "active" : ""
        }`}
        onClick={() => changeTab("items")}
      >
        <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â£</span>
        Item Reports
        {pendingItems.length > 0 && (
          <span className="management-nav-count">
            {pendingItems.length}
          </span>
        )}
      </button>

      <button
        className={`management-nav-item ${
          activeTab === "claims" ? "active" : ""
        }`}
        onClick={() => changeTab("claims")}
      >
        <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¡</span>
        Claims
        {pendingClaims.length > 0 && (
          <span className="management-nav-count">
            {pendingClaims.length}
          </span>
        )}
      </button>

      {canManage && (
        <button
          className={`management-nav-item ${
            activeTab === "users" ? "active" : ""
          }`}
          onClick={() => changeTab("users")}
        >
          <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â½</span>
          Users
        </button>
      )}
    </>
  );

  return (
    <div className="management-layout">
      {mobileMenuOpen && (
        <button
          className="management-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`management-sidebar ${
          mobileMenuOpen ? "management-sidebar-open" : ""
        }`}
      >
        <div className="management-brand">
          <div className="management-brand-icon">S</div>
          <div>
            <strong>SUMAS</strong>
            <span>MANAGEMENT PORTAL</span>
          </div>
        </div>

        <div className="management-sidebar-label">
          WORKSPACE
        </div>

        <nav className="management-navigation">
          {renderNavigation()}
        </nav>

        <div className="management-sidebar-bottom">
          <div className="management-account-card">
            <div className="management-account-avatar">
              {(user.email?.charAt(0) || "A").toUpperCase()}
            </div>

            <div className="management-account-details">
              <strong>{role.toUpperCase()}</strong>
              <span>{user.email || "Management account"}</span>
            </div>
          </div>

          <button
            className="management-sidebar-action"
            onClick={onViewHome}
          >
            <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡</span>
            Student Homepage
          </button>

          <button
            className="management-sidebar-action management-signout"
            onClick={onSignOut}
          >
            <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Âª</span>
            Sign Out
          </button>
        </div>
      </aside>

      <main className="management-main">
        <header className="management-topbar">
          <div className="management-topbar-left">
            <button
              className="management-menu-toggle"
              onClick={() => setMobileMenuOpen((value) => !value)}
              aria-label="Toggle navigation"
            >
              ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¹Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â°
            </button>

            <div>
              <span className="management-breadcrumb">
                SUMAS / MANAGEMENT
              </span>
              <h2>
                {activeTab === "overview"
                  ? "Overview"
                  : activeTab === "items"
                    ? "Item Reports"
                    : activeTab === "claims"
                      ? "Claims Management"
                      : "User Management"}
              </h2>
            </div>
          </div>

          <div className="management-topbar-actions">
            <div className="management-connection">
              <i />
              <span>Dashboard</span>
            </div>

            <button
              className="management-refresh-button"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <span>{refreshing ? "ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢" : "ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â»"}</span>
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </header>

        <div className="management-content">
          {error && (
            <div className="management-alert management-alert-error">
              <span>!</span>
              <p>{error}</p>
              <button onClick={() => setError("")}>ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â</button>
            </div>
          )}

          {notice && (
            <div className="management-alert management-alert-success">
              <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“</span>
              <p>{notice}</p>
              <button onClick={() => setNotice("")}>ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â</button>
            </div>
          )}

          {loading ? (
            <div className="management-loading">
              <div className="management-spinner" />
              <p>Loading management dashboard...</p>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <>
                  <section className="management-section-heading">
                    <div>
                      <span className="management-eyebrow">
                        CONTROL CENTRE
                      </span>
                      <h1>Welcome back, {role}.</h1>
                      <p>
                        Monitor campus lost and found activities,
                        review submissions and manage platform users.
                      </p>
                    </div>
                  </section>

                  {isOwner && onViewAsStudent && (
                    <section className="management-preview-card">
                      <div className="management-preview-icon">
                        ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â°
                      </div>

                      <div className="management-preview-text">
                        <h3>Student Interface Preview</h3>
                        <p>
                          View the website as a student without
                          changing your owner permissions.
                        </p>
                      </div>

                      <button
                        onClick={onViewAsStudent}
                        className="management-primary-button"
                      >
                        View as Student <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢</span>
                      </button>
                    </section>
                  )}

                  <section className="management-stats-grid">
                    <div className="management-stat-card">
                      <div className="management-stat-top">
                        <span>Total Reports</span>
                        <span className="management-stat-icon blue">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â£</span>
                      </div>
                      <strong>{items.length}</strong>
                      <small>All submitted item reports</small>
                    </div>

                    <div className="management-stat-card">
                      <div className="management-stat-top">
                        <span>Pending Reports</span>
                        <span className="management-stat-icon orange">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â·</span>
                      </div>
                      <strong>{pendingItems.length}</strong>
                      <small>Awaiting management review</small>
                    </div>

                    <div className="management-stat-card">
                      <div className="management-stat-top">
                        <span>Pending Claims</span>
                        <span className="management-stat-icon purple">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¡</span>
                      </div>
                      <strong>{pendingClaims.length}</strong>
                      <small>Awaiting claim verification</small>
                    </div>

                    <div className="management-stat-card">
                      <div className="management-stat-top">
                        <span>Approved Reports</span>
                        <span className="management-stat-icon green">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“</span>
                      </div>
                      <strong>{approvedItems.length}</strong>
                      <small>Approved item reports</small>
                    </div>
                  </section>

                  <section className="management-stats-grid management-secondary-stats">
                    <div className="management-stat-card management-stat-compact">
                      <span>Lost Items</span>
                      <strong>{lostItems.length}</strong>
                    </div>

                    <div className="management-stat-card management-stat-compact">
                      <span>Found Items</span>
                      <strong>{foundItems.length}</strong>
                    </div>

                    {canManage && (
                      <div className="management-stat-card management-stat-compact">
                        <span>Registered Users</span>
                        <strong>{profiles.length}</strong>
                      </div>
                    )}
                  </section>

                  <section className="management-overview-grid">
                    <div className="management-panel">
                      <div className="management-panel-heading">
                        <div>
                          <h2>Recent Item Reports</h2>
                          <p>Latest submissions on the platform</p>
                        </div>

                        <button
                          className="management-text-button"
                          onClick={() => changeTab("items")}
                        >
                          View all ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢
                        </button>
                      </div>

                      {items.length === 0 ? (
                        <EmptyState
                          title="No item reports yet"
                          description="Submitted lost and found reports will appear here."
                        />
                      ) : (
                        <div className="management-recent-list">
                          {items.slice(0, 5).map((item) => (
                            <div
                              className="management-recent-item"
                              key={item.id}
                            >
                              <div className="management-recent-icon">
                                {normalise(item.report_type) === "lost"
                                  ? "ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢"
                                  : "ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“"}
                              </div>

                              <div className="management-recent-details">
                                <strong>{item.title}</strong>
                                <span>
                                  {item.category || "Uncategorised"} ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â·{" "}
                                  {item.location || "Location unavailable"}
                                </span>
                                <small>{formatDate(item.created_at)}</small>
                              </div>

                              <StatusBadge status={item.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="management-panel">
                      <div className="management-panel-heading">
                        <div>
                          <h2>Recent Claims</h2>
                          <p>Latest item ownership claims</p>
                        </div>

                        <button
                          className="management-text-button"
                          onClick={() => changeTab("claims")}
                        >
                          View all ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢
                        </button>
                      </div>

                      {claims.length === 0 ? (
                        <EmptyState
                          title="No claims yet"
                          description="Student claims will appear here."
                        />
                      ) : (
                        <div className="management-recent-list">
                          {claims.slice(0, 5).map((claim) => {
                            const item = itemMap.get(claim.item_id);
                            const claimant = profileMap.get(
                              claim.claimant_id
                            );

                            return (
                              <div
                                className="management-recent-item"
                                key={claim.id}
                              >
                                <div className="management-recent-icon purple">
                                  ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¡
                                </div>

                                <div className="management-recent-details">
                                  <strong>
                                    {item?.title || "Item claim"}
                                  </strong>
                                  <span>
                                    {claimant?.full_name ||
                                      shortId(claim.claimant_id)}
                                  </span>
                                  <small>
                                    {formatDate(claim.created_at)}
                                  </small>
                                </div>

                                <StatusBadge status={claim.status} />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}

              {activeTab === "items" && (
                <section className="management-panel management-full-panel">
                  <div className="management-section-heading">
                    <div>
                      <span className="management-eyebrow">
                        SUBMISSION CONTROL
                      </span>
                      <h1>Item Reports</h1>
                      <p>
                        Review lost and found submissions from students.
                      </p>
                    </div>
                  </div>

                  <div className="management-table-toolbar">
                    <div className="management-search">
                      <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢</span>
                      <input
                        type="search"
                        placeholder="Search title, category, location or status..."
                        value={searchTerm}
                        onChange={(event) =>
                          setSearchTerm(event.target.value)
                        }
                      />
                    </div>

                    <span className="management-result-count">
                      {filteredItems.length} reports
                    </span>
                  </div>

                  {filteredItems.length === 0 ? (
                    <EmptyState
                      title="No matching reports"
                      description="Try another search term or clear your search."
                    />
                  ) : (
                    <div className="management-table-wrapper">
                      <table className="management-table">
                        <thead>
                          <tr>
                            <th>ITEM</th>
                            <th>TYPE</th>
                            <th>LOCATION</th>
                            <th>DATE</th>
                            <th>STATUS</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredItems.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <div className="management-item-cell">
                                  {item.image_url ? (
                                    <img
                                      src={item.image_url}
                                      alt={item.title}
                                    />
                                  ) : (
                                    <div className="management-item-placeholder">
                                      ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â£
                                    </div>
                                  )}

                                  <div>
                                    <strong>{item.title}</strong>
                                    <span>
                                      {item.category || "Uncategorised"}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              <td>
                                <span className="management-type-label">
                                  {item.report_type || "Unknown"}
                                </span>
                              </td>

                              <td>{item.location || "Not specified"}</td>

                              <td>{formatDate(item.created_at)}</td>

                              <td>
                                <StatusBadge status={item.status} />
                              </td>

                              <td>
                                <button
                                  className="management-table-action"
                                  onClick={() => setSelectedItem(item)}
                                >
                                  Review
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {activeTab === "claims" && (
                <section className="management-panel management-full-panel">
                  <div className="management-section-heading">
                    <div>
                      <span className="management-eyebrow">
                        OWNERSHIP VERIFICATION
                      </span>
                      <h1>Claims Management</h1>
                      <p>
                        Examine student claims and verify item ownership.
                      </p>
                    </div>
                  </div>

                  <div className="management-table-toolbar">
                    <div className="management-search">
                      <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢</span>
                      <input
                        type="search"
                        placeholder="Search claimant, item or claim details..."
                        value={searchTerm}
                        onChange={(event) =>
                          setSearchTerm(event.target.value)
                        }
                      />
                    </div>

                    <span className="management-result-count">
                      {filteredClaims.length} claims
                    </span>
                  </div>

                  {filteredClaims.length === 0 ? (
                    <EmptyState
                      title="No matching claims"
                      description="Claims submitted by students will appear here."
                    />
                  ) : (
                    <div className="management-table-wrapper">
                      <table className="management-table">
                        <thead>
                          <tr>
                            <th>ITEM</th>
                            <th>CLAIMANT</th>
                            <th>SUBMITTED</th>
                            <th>STATUS</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredClaims.map((claim) => {
                            const item = itemMap.get(claim.item_id);
                            const claimant = profileMap.get(
                              claim.claimant_id
                            );

                            return (
                              <tr key={claim.id}>
                                <td>
                                  <div className="management-table-primary">
                                    {item?.title || shortId(claim.item_id)}
                                  </div>
                                </td>

                                <td>
                                  <div className="management-user-cell">
                                    <strong>
                                      {claimant?.full_name ||
                                        shortId(claim.claimant_id)}
                                    </strong>
                                    <span>
                                      {claimant?.matric_number ||
                                        claimant?.email ||
                                        "Student"}
                                    </span>
                                  </div>
                                </td>

                                <td>{formatDate(claim.created_at)}</td>

                                <td>
                                  <StatusBadge status={claim.status} />
                                </td>

                                <td>
                                  <button
                                    className="management-table-action"
                                    onClick={() =>
                                      setSelectedClaim(claim)
                                    }
                                  >
                                    Review
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {activeTab === "users" && canManage && (
                <section className="management-panel management-full-panel">
                  <div className="management-section-heading">
                    <div>
                      <span className="management-eyebrow">
                        ACCOUNT CONTROL
                      </span>
                      <h1>User Management</h1>
                      <p>
                        View registered users and manage platform roles.
                      </p>
                    </div>
                  </div>

                  <div className="management-table-toolbar">
                    <div className="management-search">
                      <span>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢</span>
                      <input
                        type="search"
                        placeholder="Search name, email, matric number or role..."
                        value={searchTerm}
                        onChange={(event) =>
                          setSearchTerm(event.target.value)
                        }
                      />
                    </div>

                    <span className="management-result-count">
                      {filteredProfiles.length} users
                    </span>
                  </div>

                  {filteredProfiles.length === 0 ? (
                    <EmptyState
                      title="No matching users"
                      description="Try another search term."
                    />
                  ) : (
                    <div className="management-table-wrapper">
                      <table className="management-table">
                        <thead>
                          <tr>
                            <th>USER</th>
                            <th>MATRIC NUMBER</th>
                            <th>DEPARTMENT</th>
                            <th>ROLE</th>
                            <th>MANAGEMENT</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredProfiles.map((profile) => (
                            <tr key={profile.id}>
                              <td>
                                <div className="management-user-cell">
                                  <strong>
                                    {profile.full_name || "Unnamed user"}
                                  </strong>
                                  <span>
                                    {profile.email || "No email"}
                                  </span>
                                </div>
                              </td>

                              <td>
                                {profile.matric_number || "Not provided"}
                              </td>

                              <td>
                                {profile.department || "Not provided"}
                              </td>

                              <td>
                                <StatusBadge status={profile.role} />
                              </td>

                              <td>
                                {isOwner && profile.id !== user.id ? (
                                  <div className="management-user-actions">
                                    <select
                                      className="management-role-select"
                                      value={profile.role}
                                      disabled={actionLoading === profile.id}
                                      onChange={(event) =>
                                        void changeUserRole(
                                          profile,
                                          event.target.value as Role
                                        )
                                      }
                                    >
                                      <option value="student">Student</option>
                                      <option value="staff">Staff</option>
                                      <option value="admin">Admin</option>
                                      <option value="owner">Owner</option>
                                    </select>
                                    <button
                                      type="button"
                                      className="management-delete-btn"
                                      disabled={actionLoading === profile.id}
                                      onClick={() => void deleteUser(profile)}
                                    >
                                      {actionLoading === profile.id ? "Deleting..." : "Delete"}
                                    </button>
                                  </div>) : (
                                  <span className="management-role-locked">
                                    {profile.id === user.id
                                      ? "Your account"
                                      : "Owner only"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {!isOwner && (
                    <p className="management-permission-note">
                      Only the platform owner can change user roles.
                    </p>
                  )}
                </section>
              )}
            </>
          )}

          <footer className="management-footer">
            <span>SUMAS LOST &amp; FOUND MANAGEMENT SYSTEM</span>
            <span>Designed and developed by Ozoagu Chiemerie James</span>
          </footer>
        </div>
      </main>

      {selectedItem && (
        <div
          className="management-modal-backdrop"
          onClick={() => setSelectedItem(null)}
        >
          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="item-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="management-modal-header">
              <div>
                <span className="management-eyebrow">
                  ITEM REVIEW
                </span>
                <h2 id="item-modal-title">Report Details</h2>
              </div>

              <button
                className="management-modal-close"
                onClick={() => setSelectedItem(null)}
                aria-label="Close item details"
              >
                ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â
              </button>
            </div>

            {selectedItem.image_url && (
              <img
                className="management-modal-image"
                src={selectedItem.image_url}
                alt={selectedItem.title}
              />
            )}

            <div className="management-modal-body">
              <div className="management-detail-heading">
                <h3>{selectedItem.title}</h3>
                <StatusBadge status={selectedItem.status} />
              </div>

              <div className="management-detail-grid">
                <div>
                  <span>Category</span>
                  <strong>
                    {selectedItem.category || "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Report Type</span>
                  <strong>
                    {selectedItem.report_type || "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Location</span>
                  <strong>
                    {selectedItem.location || "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Date Submitted</span>
                  <strong>{formatDate(selectedItem.created_at)}</strong>
                </div>

                <div>
                  <span>Submitted By</span>
                  <strong>{shortId(selectedItem.user_id)}</strong>
                </div>

                <div>
                  <span>Report ID</span>
                  <strong>{shortId(selectedItem.id)}</strong>
                </div>
              </div>

              <div className="management-modal-description">
                <span>Description</span>
                <h3>
                  {selectedItem.description || "No description provided."}
                </h3>
              </div>
            </div>

            <div className="management-modal-actions">
              <button
                className="management-secondary-button"
                onClick={() => setSelectedItem(null)}
              >
                Close
              </button>

              {canManage &&
                ["pending", "pending_review"].includes(
                  normalise(selectedItem.status)
                ) && (
                  <>
                    <button
                      className="management-danger-button"
                      disabled={actionLoading === selectedItem.id}
                      onClick={() =>
                        void updateItemStatus(selectedItem, "rejected")
                      }
                    >
                      Reject
                    </button>

                    <button
                      className="management-primary-button"
                      disabled={actionLoading === selectedItem.id}
                      onClick={() =>
                        void updateItemStatus(selectedItem, "approved")
                      }
                    >
                      {actionLoading === selectedItem.id
                        ? "Processing..."
                        : "Approve"}
                    </button>
                  </>
                )}

                {canManage && (
                  <button
                    type="button"
                    className="management-danger-button"
                    disabled={actionLoading === selectedItem.id}
                    onClick={() => void deleteItem(selectedItem)}
                  >
                    {actionLoading === selectedItem.id
                      ? "Deleting..."
                      : "Delete Report"}
                  </button>
                )}
            </div>
          </section>
        </div>
      )}

      {selectedClaim && (
        <div
          className="management-modal-backdrop"
          onClick={() => setSelectedClaim(null)}
        >
          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="claim-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="management-modal-header">
              <div>
                <span className="management-eyebrow">
                  CLAIM VERIFICATION
                </span>
                <h2 id="claim-modal-title">Claim Details</h2>
              </div>

              <button
                className="management-modal-close"
                onClick={() => setSelectedClaim(null)}
                aria-label="Close claim details"
              >
                ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â
              </button>
            </div>

            <div className="management-modal-body">
              <div className="management-detail-heading">
                <h3>
                  {itemMap.get(selectedClaim.item_id)?.title ||
                    "Item claim"}
                </h3>
                <StatusBadge status={selectedClaim.status} />
              </div>

              <div className="management-detail-grid">
                <div>
                  <span>Claimant</span>
                  <strong>
                    {profileMap.get(selectedClaim.claimant_id)?.full_name ||
                      shortId(selectedClaim.claimant_id)}
                  </strong>
                </div>

                <div>
                  <span>Matric Number</span>
                  <strong>
                    {profileMap.get(selectedClaim.claimant_id)?.matric_number ||
                      "Not available"}
                  </strong>
                </div>

                <div>
                  <span>Claim Submitted</span>
                  <strong>{formatDate(selectedClaim.created_at)}</strong>
                </div>

                <div>
                  <span>Claim ID</span>
                  <strong>{shortId(selectedClaim.id)}</strong>
                </div>
              </div>

              <div className="management-modal-description">
                <span>Claim Description</span>
                <h3>{selectedClaim.claim_description}</h3>
              </div>

              <div className="management-modal-description">
                <span>Private Ownership Evidence</span>
                <h3>
                  {selectedClaim.private_evidence ||
                    "No additional evidence provided."}
                </h3>
              </div>

              <p className="management-security-note">
                Review the submitted information carefully before making
                an ownership decision.
              </p>
            </div>

            <div className="management-modal-actions">
              <button
                className="management-secondary-button"
                onClick={() => setSelectedClaim(null)}
              >
                Close
              </button>

              {canManage &&
                normalise(selectedClaim.status) === "pending" && (
                  <>
                    <button
                      className="management-danger-button"
                      disabled={actionLoading === selectedClaim.id}
                      onClick={() =>
                        void updateClaimStatus(selectedClaim, "rejected")
                      }
                    >
                      Reject Claim
                    </button>

                    <button
                      className="management-primary-button"
                      disabled={actionLoading === selectedClaim.id}
                      onClick={() =>
                        void updateClaimStatus(selectedClaim, "approved")
                      }
                    >
                      {actionLoading === selectedClaim.id
                        ? "Processing..."
                        : "Approve Claim"}
                    </button>
                  </>
                )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
