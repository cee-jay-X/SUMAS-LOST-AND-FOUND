
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import "./App.css";
import AuthModal from "./components/AuthModal";
import StudentDashboard from "./components/StudentDashboard";
import { supabase } from "./lib/supabaseClient";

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
  report_type: string;
  incident_date: string | null;
  created_at: string;
};

type Page = "home" | "dashboard";

const getItemIcon = (category: string) => {
  const value = category.toLowerCase();

  if (value.includes("electronic")) return "📱";
  if (value.includes("identification")) return "🪪";
  if (value.includes("academic")) return "📚";
  if (value.includes("clothing")) return "👕";
  if (value.includes("personal")) return "🎒";
  if (value.includes("accessor")) return "⌚";

  return "📦";
};

const getItemColor = (category: string) => {
  const value = category.toLowerCase();

  if (value.includes("electronic")) return "blue";
  if (value.includes("identification")) return "purple";
  if (value.includes("academic")) return "orange";
  if (value.includes("personal")) return "purple";

  return "blue";
};

const formatDate = (value: string | null) => {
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

function App() {
  // PAGE NAVIGATION
  const [currentPage, setCurrentPage] = useState<Page>("home");

  // PUBLIC WEBSITE STATE
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [menuOpen, setMenuOpen] = useState(false);

  // AUTHENTICATION STATE
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [user, setUser] = useState<User | null>(null);

  // PUBLIC SUPABASE DATA
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState("");
  const [itemsError, setItemsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // OPEN LOGIN OR REGISTRATION
  const openAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthOpen(true);
    setMenuOpen(false);
  };

  const closeMenu = () => {
    setMenuOpen(false);
  };

  // CHECK AUTHENTICATION IN THE BACKGROUND
  // THIS NO LONGER BLOCKS THE PUBLIC HOMEPAGE.
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      const currentUser = session?.user ?? null;

      setUser(currentUser);
      setCurrentPage(currentUser ? "dashboard" : "home");

      if (!currentUser) {
        setAuthOpen(false);
      }
    });

    const checkSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (!mounted) return;

        if (error) {
          console.error("Session error:", error.message);
          return;
        }

        const currentUser = data.session?.user ?? null;

        setUser(currentUser);
        setCurrentPage(currentUser ? "dashboard" : "home");
      } catch (error) {
        console.error("Unable to check authentication:", error);
      }
    };

    checkSession();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // LOAD PUBLIC STATISTICS AND REPORTS SIMULTANEOUSLY
  useEffect(() => {
    let active = true;
    let firstLoad = true;

    const loadDashboard = async () => {
      setStatsError("");
      setItemsError("");

      // Both Supabase requests run at the same time.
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

      // PROCESS STATISTICS
      if (statsResult.error) {
        console.error("Statistics error:", statsResult.error.message);

        setStatsError(statsResult.error.message);
      } else {
        const statsData = statsResult.data;

        const statsRow = Array.isArray(statsData)
          ? statsData[0]
          : statsData;

        if (statsRow) {
          setStats({
            itemsReported: Number(statsRow.items_reported ?? 0),
            itemsRecovered: Number(statsRow.items_recovered ?? 0),
            activeReports: Number(statsRow.active_reports ?? 0),
            communityMembers: Number(statsRow.community_members ?? 0),
          });
        } else {
          setStatsError("No dashboard statistics were returned.");
        }
      }

      // PROCESS PUBLISHED REPORTS
      if (itemsResult.error) {
        console.error("Items error:", itemsResult.error.message);

        setItemsError(itemsResult.error.message);
      } else {
        const rows = (itemsResult.data ?? []) as DatabaseItem[];

        const formattedItems: Item[] = rows.map((row) => {
          const category = row.category || "Other";

          const reportType =
            row.report_type.toLowerCase() === "lost"
              ? "Lost"
              : "Found";

          return {
            id: row.id,
            name: row.title,
            category,
            location: row.location || "Location unavailable",
            date: formatDate(row.incident_date || row.created_at),
            type: reportType,
            icon: getItemIcon(category),
            color: getItemColor(category),
          };
        });

        setItems(formattedItems);
      }

      if (firstLoad) {
        setLoading(false);
        firstLoad = false;
      }
    };

    loadDashboard().catch((error) => {
      if (!active) return;

      console.error("Dashboard loading error:", error);

      setStatsError("Unable to load dashboard statistics.");
      setItemsError("Unable to load reported items.");
      setLoading(false);
    });

    // REFRESH PUBLIC DATA EVERY 30 SECONDS
    const interval = window.setInterval(() => {
      loadDashboard().catch((error) => {
        if (active) {
          console.error("Dashboard refresh error:", error);
        }
      });
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey]);

  // REVEAL ELEMENTS WHEN THEY ENTER THE SCREEN
  useEffect(() => {
    if (currentPage !== "home") return;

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

    return () => observer.disconnect();
  }, [items.length, currentPage]);

  // SEARCH AND FILTER PUBLISHED REPORTS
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
  };

  // OPEN STUDENT DASHBOARD
  const openStudentDashboard = () => {
    setCurrentPage("dashboard");
    setMenuOpen(false);
  };

  // OPEN PUBLIC HOMEPAGE
  const openPublicHomepage = () => {
    setCurrentPage("home");
    setMenuOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // DISPLAY STUDENT DASHBOARD
  if (user && currentPage === "dashboard") {
    return (
      <StudentDashboard
        user={user}
        onSignOut={handleSignOut}
        onViewHome={openPublicHomepage}
      />
    );
  }

  // DISPLAY PUBLIC HOMEPAGE IMMEDIATELY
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
          onClick={() => setMenuOpen(!menuOpen)}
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

        {/* AUTHENTICATION AND STUDENT NAVIGATION */}
        <div className="nav-actions">
          {user ? (
            <>
              <button
                className="login-btn"
                onClick={openStudentDashboard}
              >
                Student Dashboard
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

          {/* HERO VISUAL */}
          <div className="hero-visual" data-reveal="right">
            <div className="visual-glow" />
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />

            <div className="visual-card main-visual-card">
              <div className="visual-card-top">
                <span>SUMAS COMMUNITY</span>
                <span className="live-indicator">
                  ● ONLINE
                </span>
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
              <span className="floating-icon blue-icon">
                ⌕
              </span>

              <div>
                <strong>Smart search</strong>
                <small>Find items faster</small>
              </div>
            </div>
          </div>
        </section>

        {/* LIVE STATISTICS */}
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
                onClick={() => setRefreshKey((key) => key + 1)}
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

          {/* SEARCH AND FILTER */}
          <div className="search-panel">
            <div className="search-input">
              <span>⌕</span>

              <input
                type="search"
                placeholder="Search by item, category or location..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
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

          {/* DATABASE ITEM CARDS */}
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
                  onClick={() => setRefreshKey((key) => key + 1)}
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
                Browse reported belongings and search using
                relevant details.
              </p>
            </div>

            <div className="step-card" data-reveal>
              <span>02</span>
              <div className="step-icon">↗</div>

              <h3>Submit a claim</h3>

              <p>
                Provide identifying information to verify
                ownership.
              </p>
            </div>

            <div className="step-card" data-reveal>
              <span>03</span>
              <div className="step-icon">✓</div>

              <h3>Get reunited</h3>

              <p>
                Once verified, arrange the safe return of
                your belongings.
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
          © 2026 SUMAS Lost & Found Management System.
          All rights reserved.
        </span>
      </footer>

      {/* AUTHENTICATION MODAL */}
      {authOpen && (
        <AuthModal
          initialMode={authMode}
          onClose={() => setAuthOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
