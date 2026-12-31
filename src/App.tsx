
import {
  lazy,
  Suspense,
  useEffect,
  useState,
} from "react";
import type { User } from "@supabase/supabase-js";

import "./App.css";
import { supabase } from "./lib/supabaseClient";

// LAZY-LOADED COMPONENTS
const AuthModal = lazy(() => import("./components/AuthModal"));

const StudentDashboard = lazy(
  () => import("./components/StudentDashboard")
);

const ManagementDashboard = lazy(
  () => import("./components/ManagementDashboard")
);

const PasswordUpdate = lazy(
  () => import("./components/PasswordUpdate")
);

// TYPES
type Role = "owner" | "admin" | "staff" | "student";

type Item = {
  id: string;
  name: string;
  category: string;
  location: string;
  date: string;
  type: "Lost" | "Found";
  icon: string;
  color: string;
};

type DashboardStats = {
  itemsReported: number;
  itemsRecovered: number;
  activeReports: number;
  communityMembers: number;
};

type DatabaseItem = {
  id: string;
  title: string;
  category: string | null;
  location: string | null;
  report_type: string | null;
  incident_date: string | null;
  created_at: string;
};

type Page = "home" | "dashboard";

type DatabaseStats = {
  items_reported?: number | string | null;
  items_recovered?: number | string | null;
  active_reports?: number | string | null;
  community_members?: number | string | null;
};

// SIGNUP VERIFICATION URL DETECTION
const isSignupVerifiedUrl = (): boolean => {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.substring(1));
  return (
    searchParams.get("verified") === "signup" ||
    searchParams.get("type") === "signup" ||
    hashParams.get("type") === "signup"
  );
};

// PASSWORD RECOVERY URL DETECTION
const isPasswordRecoveryUrl = (): boolean => {
  const searchParams = new URLSearchParams(
    window.location.search
  );

  const hashParams = new URLSearchParams(
    window.location.hash.substring(1)
  );

  return (
    searchParams.get("flow") === "recovery" ||
    searchParams.get("type") === "recovery" ||
    hashParams.get("type") === "recovery"
  );
};

// LOADING SCREEN
function DashboardLoading() {
  return (
    <div className="role-loading-screen">
      <div className="role-loading-content">
        <div className="role-loading-icon">S</div>
        <h2>Loading your dashboard</h2>
        <p>Preparing your SUMAS workspace...</p>
        <div className="role-loading-bar" />
      </div>
    </div>
  );
}

// ITEM CATEGORY ICONS
const getItemIcon = (category: string): string => {
  const value = category.toLowerCase();

  if (value.includes("electronic")) return "📱";
  if (value.includes("identification")) return "🪪";
  if (value.includes("academic")) return "📚";
  if (value.includes("clothing")) return "👕";
  if (value.includes("personal")) return "🎒";
  if (value.includes("accessor")) return "⌚";

  return "📦";
};

// ITEM CATEGORY COLORS
const getItemColor = (category: string): string => {
  const value = category.toLowerCase();

  if (value.includes("electronic")) return "blue";
  if (value.includes("identification")) return "purple";
  if (value.includes("academic")) return "orange";
  if (value.includes("personal")) return "purple";

  return "blue";
};

// DATE FORMATTING
const formatDate = (value: string | null): string => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

// MAIN APPLICATION
function App() {
  const [currentPage, setCurrentPage] = useState<Page>("home");

  // HOMEPAGE
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [menuOpen, setMenuOpen] = useState(false);

  // AUTHENTICATION
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [user, setUser] = useState<User | null>(null);

  // PASSWORD RECOVERY
  // Detect the recovery URL immediately, before normal session routing.
  const [passwordRecovery, setPasswordRecovery] = useState(
    () => isPasswordRecoveryUrl()
  );
  const [signupVerified, setSignupVerified] = useState<boolean>(() => isSignupVerifiedUrl());

  // ACCOUNT ROLE
  const [profileRole, setProfileRole] = useState<Role | null>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleError, setRoleError] = useState("");

  // OWNER PREVIEW MODE
  const [studentPreview, setStudentPreview] = useState(false);

  // PUBLIC DASHBOARD DATA
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  const [statsError, setStatsError] = useState("");
  const [itemsError, setItemsError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // OPEN AUTHENTICATION MODAL
  const openAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthOpen(true);
    setMenuOpen(false);
  };

  const closeMenu = () => {
    setMenuOpen(false);
  };

  // OWNER: ENTER STUDENT PREVIEW
  const enterStudentPreview = () => {
    if (profileRole !== "owner" || !user) return;

    setStudentPreview(true);
    setCurrentPage("dashboard");
    setMenuOpen(false);
  };

  // OWNER: RETURN TO MANAGEMENT DASHBOARD
  const returnToManagement = () => {
    if (profileRole !== "owner" || !user) return;

    setStudentPreview(false);
    setCurrentPage("dashboard");
    setMenuOpen(false);
  };

  // AUTHENTICATION SESSION AND RECOVERY HANDLING
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      const currentUser = session?.user ?? null;

      // PASSWORD RECOVERY EVENT
      // This must take priority over normal dashboard routing.
      if (event === "PASSWORD_RECOVERY") {
        setUser(currentUser);
        setPasswordRecovery(true);
        setAuthOpen(false);
        setStudentPreview(false);
        setProfileRole(null);
        setRoleError("");
        setRoleLoading(false);

        return;
      }

      // RECOVERY URL DETECTION
      // Do not allow INITIAL_SESSION or SIGNED_IN to
      // redirect a recovery user into the dashboard.
      if (isPasswordRecoveryUrl()) {
        setUser(currentUser);
        setPasswordRecovery(true);
        setAuthOpen(false);
        setStudentPreview(false);
        setProfileRole(null);
        setRoleError("");
        setRoleLoading(false);

        return;
      }

      // USER SIGNED OUT
      if (isSignupVerifiedUrl()) {
        setSignupVerified(true);
      }

      if (event === "SIGNED_OUT") {
        setPasswordRecovery(false);
        setAuthOpen(false);
        setStudentPreview(false);
        setProfileRole(null);
        setRoleError("");
      }

      // NORMAL AUTHENTICATION
      setUser(currentUser);

      if (event !== "INITIAL_SESSION") {
        setCurrentPage(currentUser ? "dashboard" : "home");
      }

      // RESET ROLE WHEN AUTHENTICATION CHANGES
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        setProfileRole(null);
        setRoleError("");
        setStudentPreview(false);
      }

      setRoleLoading(Boolean(currentUser));

      if (!currentUser) {
        setProfileRole(null);
        setRoleError("");
        setAuthOpen(false);
      }
    });

    // CHECK EXISTING SESSION
    const checkSession = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) {
        console.error("Session error:", error.message);
        return;
      }

      const currentUser = data.session?.user ?? null;

      setUser(currentUser);

      // RECOVERY MUST ALWAYS WIN OVER NORMAL SESSION RESTORATION.
      if (isPasswordRecoveryUrl()) {
        setPasswordRecovery(true);
        setAuthOpen(false);
        setStudentPreview(false);
        setProfileRole(null);
        setRoleLoading(false);

        return;
      }

      setCurrentPage(currentUser ? "dashboard" : "home");
      setRoleLoading(Boolean(currentUser));
    };

    void checkSession().catch((error: unknown) => {
      console.error("Unable to check authentication:", error);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // LOAD ACCOUNT ROLE
  useEffect(() => {
    // NEVER LOAD DASHBOARD PERMISSIONS DURING PASSWORD RECOVERY.
    if (!user || passwordRecovery) return;

    let active = true;

    const loadRole = async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (!active) return;

        if (error) {
          console.error("Role lookup failed:", error.message);

          setRoleError(
            "Unable to verify your account permissions."
          );

          setRoleLoading(false);
          return;
        }

        const allowedRoles: Role[] = [
          "owner",
          "admin",
          "staff",
          "student",
        ];

        const role = data?.role as Role | undefined;

        /* === MAINTENANCE MODE GUARD === */
        if (role && role !== "owner") {
          const { data: settings } = await supabase
            .from("app_settings")
            .select("maintenance_mode, maintenance_message")
            .eq("id", "global")
            .maybeSingle();

          if (settings?.maintenance_mode) {
            await supabase.auth.signOut();
            if (!active) return;
            setProfileRole(null);
            setRoleError(
              settings.maintenance_message ||
                "System maintenance is in progress. All non-owner accounts are temporarily suspended."
            );
            setRoleLoading(false);
            return;
          }
        }

        if (!role || !allowedRoles.includes(role)) {
          setRoleError(
            "Your account does not have a valid assigned role. Please contact the system Owner."
          );

          setRoleLoading(false);
          return;
        }

        setProfileRole(role);
        setRoleError("");
        setRoleLoading(false);
      } catch (error) {
        if (!active) return;

        console.error("Role loading error:", error);

        setRoleError(
          "An unexpected error occurred while verifying your account."
        );

        setRoleLoading(false);
      }
    };

    void loadRole();

    return () => {
      active = false;
    };
  }, [user, passwordRecovery]);

  // LOAD PUBLIC STATISTICS AND RECENT REPORTS
  useEffect(() => {
    let active = true;
    let firstLoad = true;

    const loadDashboard = async () => {
      try {
        setStatsError("");
        setItemsError("");

        const [statsResult, itemsResult] = await Promise.all([
          supabase.rpc("get_public_dashboard_stats"),

          supabase
            .from("items")
            .select(
              "id, title, category, location, report_type, incident_date, created_at"
            )
            .eq("status", "published")
            .order("created_at", { ascending: false })
            .limit(6),
        ]);

        if (!active) return;

        // STATISTICS
        if (statsResult.error) {
          console.error(
            "Statistics error:",
            statsResult.error.message
          );

          setStatsError(statsResult.error.message);
        } else {
          const statsData = statsResult.data;

          const statsRow = (
            Array.isArray(statsData)
              ? statsData[0]
              : statsData
          ) as DatabaseStats | null;

          if (statsRow) {
            setStats({
              itemsReported: Number(
                statsRow.items_reported ?? 0
              ),
              itemsRecovered: Number(
                statsRow.items_recovered ?? 0
              ),
              activeReports: Number(
                statsRow.active_reports ?? 0
              ),
              communityMembers: Number(
                statsRow.community_members ?? 0
              ),
            });
          } else {
            setStatsError(
              "No dashboard statistics were returned."
            );
          }
        }

        // RECENT ITEMS
        if (itemsResult.error) {
          console.error(
            "Items error:",
            itemsResult.error.message
          );

          setItemsError(itemsResult.error.message);
        } else {
          const rows = (itemsResult.data ?? []) as DatabaseItem[];

          const formattedItems: Item[] = rows.map((row) => {
            const category = row.category || "Other";

            return {
              id: row.id,
              name: row.title,
              category,
              location: row.location || "Location unavailable",
              date: formatDate(
                row.incident_date || row.created_at
              ),
              type:
                (row.report_type ?? "").toLowerCase() === "lost"
                  ? "Lost"
                  : "Found",
              icon: getItemIcon(category),
              color: getItemColor(category),
            };
          });

          setItems(formattedItems);
        }
      } catch (error) {
        if (!active) return;

        console.error("Dashboard loading error:", error);

        setStatsError(
          "Unable to load dashboard statistics."
        );

        setItemsError("Unable to load reported items.");
      } finally {
        if (active && firstLoad) {
          setLoading(false);
          firstLoad = false;
        }
      }
    };

    void loadDashboard();

    const interval = window.setInterval(() => {
      void loadDashboard();
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey]);

  // HOMEPAGE REVEAL ANIMATIONS
  useEffect(() => {
    if (currentPage !== "home" || passwordRecovery) return;

    const elements = document.querySelectorAll("[data-reveal]");

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      elements.forEach((element) => {
        element.classList.add("is-visible");
      });

      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -35px 0px",
      }
    );

    elements.forEach((element) => {
      if (!element.classList.contains("is-visible")) {
        observer.observe(element);
      }
    });

    return () => {
      observer.disconnect();
    };
  }, [items.length, currentPage, passwordRecovery]);

  // SEARCH AND FILTER
  const filteredItems = items.filter((item) => {
    const query = search.toLowerCase().trim();

    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      item.location.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    const matchesFilter =
      filter === "All" || item.type === filter;

    return matchesSearch && matchesFilter;
  });

  // SIGN OUT
  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error.message);
      alert("Unable to log out. Please try again.");
      return;
    }

    setMenuOpen(false);
    setAuthOpen(false);
    setCurrentPage("home");
    setUser(null);
    setProfileRole(null);
    setRoleLoading(false);
    setRoleError("");
    setStudentPreview(false);
    setPasswordRecovery(false);
  };

  // OPEN DASHBOARD
  const openDashboard = () => {
    setStudentPreview(false);
    setCurrentPage("dashboard");
    setMenuOpen(false);
  };

  // RETURN TO PUBLIC HOMEPAGE
  const openPublicHomepage = () => {
    setStudentPreview(false);
    setCurrentPage("home");
    setMenuOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // COMPLETE PASSWORD RECOVERY
  const completePasswordRecovery = () => {
    // Remove recovery markers and temporary tokens from the URL.
    const cleanUrl = new URL(window.location.href);

    cleanUrl.searchParams.delete("flow");
    cleanUrl.searchParams.delete("type");
    cleanUrl.hash = "";

    window.history.replaceState(
      {},
      document.title,
      cleanUrl.pathname + cleanUrl.search
    );

    setPasswordRecovery(false);
    setStudentPreview(false);
    setProfileRole(null);
    setRoleError("");
    setRoleLoading(Boolean(user));
    setCurrentPage(user ? "dashboard" : "home");
  };

  // PASSWORD RECOVERY SCREEN
  // This check must remain before normal dashboard rendering.
  if (passwordRecovery) {
    return (
      <Suspense fallback={<DashboardLoading />}>
        <PasswordUpdate
          onComplete={completePasswordRecovery}
        />
      </Suspense>
    );
  }

  if (signupVerified && !passwordRecovery) {
    return (
      <main className="password-update-page">
        <section className="password-update-card">
          <div className="password-update-logo">S</div>
          <span className="password-update-eyebrow">SUMAS CAMPUS COMMUNITY</span>
          <h1>You have registered.</h1>
          <p className="password-update-description">
            Your email address is verified and your SUMAS Lost &amp; Found account is ready.
          </p>
          <button
            className="password-update-submit"
            type="button"
            onClick={() => {
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete("verified");
              cleanUrl.searchParams.delete("type");
              cleanUrl.hash = "";
              window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search);
              setSignupVerified(false);
              setCurrentPage("home");
              setAuthMode("login");
              setAuthOpen(true);
            }}
          >
            Continue to Sign In
          </button>
        </section>
      </main>
    );
  }
  // ACCOUNT ROLE VERIFICATION SCREEN
  if (user && currentPage === "dashboard") {
    if (roleLoading) {
      return (
        <div className="role-loading-screen">
          <div className="role-loading-content">
            <div className="role-loading-icon">S</div>
            <h2>Verifying your account</h2>
            <p>Checking your SUMAS access permissions...</p>
            <div className="role-loading-bar" />
          </div>
        </div>
      );
    }

    if (roleError || !profileRole) {
      return (
        <div className="role-loading-screen">
          <div className="role-loading-content">
            <h2>Account verification failed</h2>

            <p>
              {roleError ||
                "Your account role could not be verified."}
            </p>

            <button onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </div>
      );
    }

    // STUDENT DASHBOARD OR OWNER STUDENT PREVIEW
    if (
      profileRole === "student" ||
      (profileRole === "owner" && studentPreview)
    ) {
      return (
        <Suspense fallback={<DashboardLoading />}>
          <StudentDashboard
            user={user}
            onSignOut={handleSignOut}
            onViewHome={openPublicHomepage}
            isPreviewMode={
              profileRole === "owner" && studentPreview
            }
            onReturnToAdmin={
              profileRole === "owner"
                ? returnToManagement
                : undefined
            }
          />
        </Suspense>
      );
    }

    // MANAGEMENT DASHBOARD
    return (
      <Suspense fallback={<DashboardLoading />}>
        <ManagementDashboard
          user={user}
          role={profileRole}
          onSignOut={handleSignOut}
          onViewHome={openPublicHomepage}
          onViewAsStudent={
            profileRole === "owner"
              ? enterStudentPreview
              : undefined
          }
        />
      </Suspense>
    );
  }

  // PUBLIC HOMEPAGE
  return (
    <div className="app">
      {/* NAVIGATION */}
      <header className="navbar">
        <a
          className="brand"
          href="#home"
          onClick={closeMenu}
        >
          <div className="brand-icon">S</div>

          <div>
            <div className="brand-name">
              SUMAS<span>.</span>
            </div>

            <div className="brand-subtitle">
              LOST & FOUND
            </div>
          </div>
        </a>

        <button
          className="mobile-menu-btn"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((previous) => !previous)}
        >
          {menuOpen ? "✕" : "☰"}
        </button>

        <nav
          className={`nav-links ${menuOpen ? "menu-open" : ""}`}
        >
          <a
            className="active"
            href="#home"
            onClick={closeMenu}
          >
            Home
          </a>

          <a href="#browse" onClick={closeMenu}>
            Browse Items
          </a>

          <a href="#how-it-works" onClick={closeMenu}>
            How It Works
          </a>
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <button
                className="login-btn"
                onClick={openDashboard}
              >
                Open Dashboard
              </button>

              <button
                className="signup-btn"
                onClick={handleSignOut}
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <button
                className="login-btn"
                onClick={() => openAuth("login")}
              >
                Log In
              </button>

              <button
                className="signup-btn"
                onClick={() => openAuth("signup")}
              >
                Get Started ↗
              </button>
            </>
          )}
        </div>
      </header>

      <main>
        {/* HERO SECTION */}
        <section className="hero" id="home">
          <div className="hero-content" data-reveal="left">
            <div className="eyebrow">
              <span className="status-dot" />
              SUMAS CAMPUS COMMUNITY
            </div>

            <h1>
              Lost something?
              <br />
              <span>Let's find it.</span>
            </h1>

            <p className="hero-description">
              A smarter way to reconnect students with their
              lost belongings. Search reported items or help
              someone find what they've lost.
            </p>

            <div className="hero-actions">
              <button
                className="primary-btn"
                onClick={() => openAuth("login")}
              >
                + Report Lost Item
              </button>

              <button
                className="secondary-btn"
                onClick={() => openAuth("login")}
              >
                Report Found Item ↗
              </button>
            </div>

            <div className="hero-trust">
              <div className="avatar-stack">
                <span>S</span>
                <span>U</span>
                <span>M</span>
                <span>+</span>
              </div>

              <p>
                <strong>Campus community</strong>
                <br />
                Working together to reunite belongings.
              </p>
            </div>
          </div>

          <div className="hero-visual" data-reveal="right">
            <div className="visual-glow" />
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />

            <div className="visual-card main-visual-card">
              <div className="visual-card-top">
                <span>SUMAS COMMUNITY</span>
                <span className="live-indicator">● ONLINE</span>
              </div>

              <div className="visual-object-scene">
                <div className="object-3d backpack">🎒</div>
                <div className="object-3d smartphone">📱</div>
                <div className="object-3d keys">🔑</div>
                <div className="object-3d book">📚</div>
              </div>

              <h3>Belongings reunited.</h3>
              <p>One community. One connection.</p>

              <div className="visual-card-bottom">
                <span>LOST & FOUND</span>
                <span>SUMAS</span>
              </div>
            </div>

            <div className="floating-card floating-top">
              <span className="floating-icon">✓</span>

              <div>
                <strong>Secure reporting</strong>
                <small>Campus item management</small>
              </div>
            </div>

            <div className="floating-card floating-bottom">
              <span className="floating-icon blue-icon">⌕</span>

              <div>
                <strong>Smart search</strong>
                <small>Find items faster</small>
              </div>
            </div>
          </div>
        </section>

        {/* PUBLIC STATISTICS */}
        <section className="stats-section">
          <div className="stat" data-reveal>
            <span className="stat-icon">⌕</span>

            <div>
              <h2>
                {stats
                  ? stats.itemsReported.toLocaleString()
                  : loading
                    ? "..."
                    : "—"}
              </h2>

              <p>Items reported</p>
            </div>
          </div>

          <div className="stat" data-reveal>
            <span className="stat-icon">✓</span>

            <div>
              <h2>
                {stats
                  ? stats.itemsRecovered.toLocaleString()
                  : loading
                    ? "..."
                    : "—"}
              </h2>

              <p>Items recovered</p>
            </div>
          </div>

          <div className="stat" data-reveal>
            <span className="stat-icon">◎</span>

            <div>
              <h2>
                {stats
                  ? stats.activeReports.toLocaleString()
                  : loading
                    ? "..."
                    : "—"}
              </h2>

              <p>Active reports</p>
            </div>
          </div>

          <div className="stat" data-reveal>
            <span className="stat-icon">♧</span>

            <div>
              <h2>
                {stats
                  ? stats.communityMembers.toLocaleString()
                  : loading
                    ? "..."
                    : "—"}
              </h2>

              <p>Community members</p>
            </div>
          </div>

          {statsError && (
            <div className="empty-state">
              <p>Statistics could not be loaded.</p>

              <button
                className="secondary-btn"
                onClick={() =>
                  setRefreshKey((key) => key + 1)
                }
              >
                Try again
              </button>
            </div>
          )}
        </section>

        {/* BROWSE ITEMS */}
        <section
          className="browse-section"
          id="browse"
          data-reveal
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                THE COMMUNITY BOARD
              </div>

              <h2>
                Explore reported items<span>.</span>
              </h2>

              <p>
                Browse belongings recently reported around campus.
              </p>
            </div>

            <button
              className="view-all-btn"
              onClick={() => {
                setSearch("");
                setFilter("All");
              }}
            >
              View all items ↗
            </button>
          </div>

          <div className="search-panel">
            <div className="search-input">
              <span>⌕</span>

              <input
                type="search"
                placeholder="Search by item, category or location..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search reported items"
              />
            </div>

            <div className="filter-buttons">
              {["All", "Lost", "Found"].map((option) => (
                <button
                  key={option}
                  className={
                    filter === option
                      ? "filter active-filter"
                      : "filter"
                  }
                  onClick={() => setFilter(option)}
                  aria-pressed={filter === option}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="items-grid">
            {loading ? (
              <div className="empty-state">
                <span>⌕</span>
                <h3>Loading campus reports...</h3>
                <p>Connecting to the SUMAS database.</p>
              </div>
            ) : itemsError ? (
              <div className="empty-state">
                <span>!</span>
                <h3>Unable to load reports</h3>
                <p>{itemsError}</p>

                <button
                  className="secondary-btn"
                  onClick={() =>
                    setRefreshKey((key) => key + 1)
                  }
                >
                  Try again
                </button>
              </div>
            ) : filteredItems.length > 0 ? (
              filteredItems.map((item) => (
                <article
                  className="item-card"
                  key={item.id}
                  data-reveal
                >
                  <div className={`item-image ${item.color}`}>
                    <span className="item-emoji">
                      {item.icon}
                    </span>

                    <span
                      className={`item-type ${item.type.toLowerCase()}`}
                    >
                      {item.type}
                    </span>
                  </div>

                  <div className="item-details">
                    <span className="item-category">
                      {item.category}
                    </span>

                    <h3>{item.name}</h3>

                    <p>⌖ {item.location}</p>

                    <div className="item-footer">
                      <span>{item.date}</span>

                      <button
                        aria-label={`Sign in to view ${item.name}`}
                        onClick={() => openAuth("login")}
                      >
                        ↗
                      </button>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <span>⌕</span>

                <h3>
                  {items.length === 0
                    ? "No published reports yet"
                    : "No matching items"}
                </h3>

                <p>
                  {items.length === 0
                    ? "Published campus reports will appear here when they become available."
                    : "Try another search term or change your filter."}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section
          className="how-section"
          id="how-it-works"
          data-reveal
        >
          <div className="eyebrow">
            SIMPLE. SECURE. COMMUNITY-DRIVEN.
          </div>

          <h2>
            Getting your belongings back
            <br />
            is three steps away.
          </h2>

          <div className="steps-grid">
            <div className="step-card" data-reveal>
              <span>01</span>
              <div className="step-icon">⌕</div>

              <h3>Search</h3>

              <p>
                Browse reported belongings and search using relevant
                details.
              </p>
            </div>

            <div className="step-card" data-reveal>
              <span>02</span>
              <div className="step-icon">↗</div>

              <h3>Submit a claim</h3>

              <p>
                Provide identifying information to verify ownership.
              </p>
            </div>

            <div className="step-card" data-reveal>
              <span>03</span>
              <div className="step-icon">✓</div>

              <h3>Get reunited</h3>

              <p>
                Once verified, arrange the safe return of your
                belongings.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="footer">
        <a className="brand" href="#home">
          <div className="brand-icon">S</div>

          <div>
            <div className="brand-name">
              SUMAS<span>.</span>
            </div>

            <div className="brand-subtitle">
              LOST & FOUND
            </div>
          </div>
        </a>

        <p>Reuniting people with what matters.</p>

        <div className="footer-developer">
          <span className="footer-credit-label">
            DESIGNED AND DEVELOPED BY
          </span>

          <br />

          <strong>OZOAGU CHIEMERIE JAMES</strong>

          <br />

          <span className="footer-role">
            Software Developer
          </span>
        </div>

        <span className="footer-copyright">
          © 2026 SUMAS Lost & Found Management System. All rights
          reserved.
        </span>
      </footer>

      {/* AUTHENTICATION MODAL */}
      {authOpen && (
        <Suspense fallback={null}>
          <AuthModal
            initialMode={authMode}
            onClose={() => setAuthOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
