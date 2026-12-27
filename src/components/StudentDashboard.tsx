
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabaseClient";
import "./StudentDashboard.css";

type Section =
  | "Overview"
  | "My Reports"
  | "My Claims"
  | "Notifications"
  | "My Profile";

type Profile = {
  full_name: string | null;
  email: string | null;
  matric_number: string | null;
  department: string | null;
};

type Report = {
  id: string;
  title: string;
  category: string | null;
  report_type: string;
  status: string;
  created_at: string;
};

type Claim = {
  id: string;
  item_id: string;
  status: string;
  created_at: string;
};

type Notification = {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

type FoundItem = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  location: string;
  incident_date: string;
  image_url: string | null;
  created_at: string;
};

type DashboardData = {
  reports: number;
  claims: number;
  recovered: number;
  unread: number;
};

type Props = {
  user: User;
  onSignOut: () => void;
  onViewHome: () => void;
};

const navigation: { label: Section; icon: string }[] = [
  { label: "Overview", icon: "⌂" },
  { label: "My Reports", icon: "▤" },
  { label: "My Claims", icon: "◇" },
  { label: "Notifications", icon: "♧" },
  { label: "My Profile", icon: "◉" },
];

const categories = [
  "Electronics",
  "Phones",
  "Laptops",
  "Documents",
  "Books",
  "Clothing",
  "Bags",
  "Jewellery",
  "Keys",
  "Accessories",
  "Other",
];

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const readableStatus = (value: string) =>
  value.replaceAll("_", " ");

function StudentDashboard({
  user,
  onSignOut,
  onViewHome,
}: Props) {
  const [section, setSection] = useState<Section>("Overview");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);

  const [stats, setStats] = useState<DashboardData>({
    reports: 0,
    claims: 0,
    recovered: 0,
    unread: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportType, setReportType] = useState<"lost" | "found">("lost");
  const [reportTitle, setReportTitle] = useState("");
  const [reportCategory, setReportCategory] = useState("Electronics");
  const [reportDescription, setReportDescription] = useState("");
  const [reportLocation, setReportLocation] = useState("");
  const [reportDate, setReportDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [reportImage, setReportImage] = useState<File | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportMessage, setReportMessage] = useState("");

  const [searchText, setSearchText] = useState("");
  const [searchCategory, setSearchCategory] = useState("All");
  const [searchLocation, setSearchLocation] = useState("");
  const [selectedItem, setSelectedItem] = useState<FoundItem | null>(null);
  const [claimDescription, setClaimDescription] = useState("");
  const [claimEvidence, setClaimEvidence] = useState("");
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");

  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsError, setItemsError] = useState("");

  const displayName =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "Student";

  useEffect(() => {
    let active = true;

    const loadStudentData = async () => {
      setLoading(true);
      setError("");

      try {
        const [
          profileResult,
          reportsResult,
          claimsResult,
          notificationsResult,
        ] = await Promise.all([
          supabase
            .from("profiles")
            .select("full_name, email, matric_number, department")
            .eq("id", user.id)
            .maybeSingle(),

          supabase
            .from("items")
            .select("id, title, category, report_type, status, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),

          supabase
            .from("claims")
            .select("id, item_id, status, created_at")
            .eq("claimant_id", user.id)
            .order("created_at", { ascending: false }),

          supabase
            .from("notifications")
            .select("id, title, message, is_read, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);

        if (profileResult.error) throw profileResult.error;
        if (reportsResult.error) throw reportsResult.error;
        if (claimsResult.error) throw claimsResult.error;
        if (notificationsResult.error) throw notificationsResult.error;

        if (!active) return;

        const studentReports = (reportsResult.data ?? []) as Report[];
        const studentClaims = (claimsResult.data ?? []) as Claim[];
        const studentNotifications =
          (notificationsResult.data ?? []) as Notification[];

        setProfile(profileResult.data as Profile | null);
        setReports(studentReports);
        setClaims(studentClaims);
        setNotifications(studentNotifications);

        setStats({
          reports: studentReports.length,
          claims: studentClaims.length,
          recovered: studentReports.filter(
            (item) => item.status === "returned"
          ).length,
          unread: studentNotifications.filter(
            (item) => !item.is_read
          ).length,
        });
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your dashboard."
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    loadStudentData();

    return () => {
      active = false;
    };
  }, [user.id, refreshKey]);

  useEffect(() => {
    if (section !== "My Claims") return;

    let active = true;

    const loadFoundItems = async () => {
      setItemsLoading(true);
      setItemsError("");

      const { data, error: queryError } = await supabase
        .from("items")
        .select(
          "id, title, description, category, location, incident_date, image_url, created_at"
        )
        .eq("report_type", "found")
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (queryError) {
        setItemsError(queryError.message);
        setFoundItems([]);
      } else {
        setFoundItems((data ?? []) as FoundItem[]);
      }

      setItemsLoading(false);
    };

    loadFoundItems();

    return () => {
      active = false;
    };
  }, [section, refreshKey]);

  const filteredItems = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    const location = searchLocation.trim().toLowerCase();

    return foundItems.filter((item) => {
      const matchesSearch =
        !search ||
        item.title.toLowerCase().includes(search) ||
        (item.description ?? "").toLowerCase().includes(search) ||
        item.location.toLowerCase().includes(search);

      const matchesCategory =
        searchCategory === "All" ||
        item.category === searchCategory;

      const matchesLocation =
        !location || item.location.toLowerCase().includes(location);

      return matchesSearch && matchesCategory && matchesLocation;
    });
  }, [foundItems, searchText, searchCategory, searchLocation]);

  const openSection = (nextSection: Section) => {
    setSection(nextSection);
    setSelectedItem(null);
    setClaimMessage("");
  };

  const resetReportForm = () => {
    setReportTitle("");
    setReportCategory("Electronics");
    setReportDescription("");
    setReportLocation("");
    setReportDate(new Date().toISOString().slice(0, 10));
    setReportImage(null);
    setReportMessage("");
    setShowReportForm(false);
  };

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReportSubmitting(true);
    setReportMessage("");

    try {
      let imageUrl: string | null = null;

      if (reportImage) {
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(reportImage.type)) {
          throw new Error("Please upload a JPG, PNG or WEBP image.");
        }

        if (reportImage.size > 5 * 1024 * 1024) {
          throw new Error("Your image must be smaller than 5 MB.");
        }

        const extension = reportImage.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${user.id}/${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("item-images")
          .upload(filePath, reportImage, {
            cacheControl: "3600",
            upsert: false,
            contentType: reportImage.type,
          });

        if (uploadError) throw uploadError;

        const { data: publicImage } = supabase.storage
          .from("item-images")
          .getPublicUrl(filePath);

        imageUrl = publicImage.publicUrl;
      }

      const { error: insertError } = await supabase.from("items").insert({
        user_id: user.id,
        title: reportTitle.trim(),
        description: reportDescription.trim(),
        category: reportCategory,
        location: reportLocation.trim(),
        report_type: reportType,
        incident_date: reportDate,
        image_url: imageUrl,
        status: "pending_review",
      });

      if (insertError) throw insertError;

      setReportMessage(
        "Your report has been submitted and is awaiting administrator review."
      );
      resetReportForm();
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setReportMessage(
        err instanceof Error ? err.message : "Unable to submit your report."
      );
    } finally {
      setReportSubmitting(false);
    }
  };

  const submitClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedItem) return;

    setClaimSubmitting(true);
    setClaimMessage("");

    try {
      const { error: insertError } = await supabase.from("claims").insert({
        item_id: selectedItem.id,
        claimant_id: user.id,
        claim_description: claimDescription.trim(),
        private_evidence: claimEvidence.trim(),
        status: "pending",
      });

      if (insertError) throw insertError;

      setClaimMessage("Your claim has been submitted for review.");
      setClaimDescription("");
      setClaimEvidence("");
      setSelectedItem(null);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setClaimMessage(
        err instanceof Error ? err.message : "Unable to submit your claim."
      );
    } finally {
      setClaimSubmitting(false);
    }
  };

  const renderOverview = () => (
    <>
      <div className="student-welcome">
        <div>
          <span className="student-eyebrow">STUDENT PORTAL / OVERVIEW</span>
          <h1>
            Welcome back, <span>{displayName.split(" ")[0]}.</span>
          </h1>
          <p>Here's what's happening with your campus reports.</p>
        </div>

        <div className="student-date">
          <span>YOUR CAMPUS ACCOUNT</span>
          <strong>● ACTIVE</strong>
        </div>
      </div>

      <div className="student-quick-actions">
        <button onClick={() => openSection("My Reports")}>
          <span>＋</span>
          <div>
            <strong>My Reports</strong>
            <small>Create and manage lost or found reports</small>
          </div>
          <span className="action-arrow">↗</span>
        </button>

        <button onClick={() => openSection("My Claims")}>
          <span>◇</span>
          <div>
            <strong>Find an Item</strong>
            <small>Search found properties and make a claim</small>
          </div>
          <span className="action-arrow">↗</span>
        </button>

        <button onClick={() => openSection("Notifications")}>
          <span>♧</span>
          <div>
            <strong>Notifications</strong>
            <small>View your latest updates</small>
          </div>
          <span className="action-arrow">↗</span>
        </button>
      </div>

      <div className="student-stats-grid">
        <article className="student-stat-card">
          <span className="student-stat-icon">▤</span>
          <p>Total reports</p>
          <h2>{stats.reports}</h2>
          <small>Your submitted items</small>
        </article>

        <article className="student-stat-card">
          <span className="student-stat-icon purple">◇</span>
          <p>My claims</p>
          <h2>{stats.claims}</h2>
          <small>Ownership requests</small>
        </article>

        <article className="student-stat-card">
          <span className="student-stat-icon cyan">✓</span>
          <p>Recovered items</p>
          <h2>{stats.recovered}</h2>
          <small>Reports marked returned</small>
        </article>

        <article className="student-stat-card">
          <span className="student-stat-icon orange">♧</span>
          <p>Unread updates</p>
          <h2>{stats.unread}</h2>
          <small>Notifications waiting</small>
        </article>
      </div>

      <div className="student-content-card">
        <div className="student-card-heading">
          <div>
            <span className="student-eyebrow">YOUR ACTIVITY</span>
            <h2>Recent reports</h2>
          </div>
          <button onClick={() => openSection("My Reports")}>View all ↗</button>
        </div>

        {reports.length === 0 ? (
          <div className="student-empty">
            <span>▤</span>
            <h3>No reports yet</h3>
            <p>Your submitted lost and found reports will appear here.</p>
            <button className="student-primary-button" onClick={() => openSection("My Reports")}>
              Create your first report
            </button>
          </div>
        ) : (
          <div className="student-record-list">
            {reports.slice(0, 5).map((report) => (
              <div className="student-record" key={report.id}>
                <div className="record-icon">▤</div>
                <div className="record-main">
                  <strong>{report.title}</strong>
                  <small>
                    {report.category || "Other"} · {formatDate(report.created_at)}
                  </small>
                </div>
                <span className={`record-status ${report.status}`}>
                  {readableStatus(report.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const renderReports = () => (
    <div className="student-content-card">
      <div className="student-card-heading">
        <div>
          <span className="student-eyebrow">YOUR SUBMISSIONS</span>
          <h2>My Reports</h2>
          <p>Report a lost item or something you've found on campus.</p>
        </div>

        <button
          className="student-primary-button"
          onClick={() => {
            setShowReportForm((value) => !value);
            setReportMessage("");
          }}
        >
          {showReportForm ? "Close form" : "+ Create New Report"}
        </button>
      </div>

      {reportMessage && (
        <div className="student-feedback" role="status">
          {reportMessage}
        </div>
      )}

      {showReportForm && (
        <form className="student-form" onSubmit={submitReport}>
          <div className="student-form-heading">
            <h3>Submit an item report</h3>
            <p>Provide accurate details to help the owner identify the item.</p>
          </div>

          <div className="student-form-field">
            <label>What are you reporting?</label>
            <div className="student-choice-row">
              <button
                type="button"
                className={reportType === "lost" ? "student-choice active" : "student-choice"}
                onClick={() => setReportType("lost")}
              >
                I lost an item
              </button>
              <button
                type="button"
                className={reportType === "found" ? "student-choice active" : "student-choice"}
                onClick={() => setReportType("found")}
              >
                I found an item
              </button>
            </div>
          </div>

          <div className="student-form-grid">
            <div className="student-form-field">
              <label htmlFor="report-title">Item name</label>
              <input
                id="report-title"
                value={reportTitle}
                onChange={(event) => setReportTitle(event.target.value)}
                placeholder="e.g. Black Samsung phone"
                maxLength={120}
                required
              />
            </div>

            <div className="student-form-field">
              <label htmlFor="report-category">Category</label>
              <select
                id="report-category"
                value={reportCategory}
                onChange={(event) => setReportCategory(event.target.value)}
                required
              >
                {categories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </div>

            <div className="student-form-field">
              <label htmlFor="report-location">
                {reportType === "lost" ? "Where did you lose it?" : "Where did you find it?"}
              </label>
              <input
                id="report-location"
                value={reportLocation}
                onChange={(event) => setReportLocation(event.target.value)}
                placeholder="e.g. Library, lecture hall, hostel"
                maxLength={180}
                required
              />
            </div>

            <div className="student-form-field">
              <label htmlFor="report-date">Date of incident</label>
              <input
                id="report-date"
                type="date"
                value={reportDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setReportDate(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="student-form-field">
            <label htmlFor="report-description">Detailed description</label>
            <textarea
              id="report-description"
              value={reportDescription}
              onChange={(event) => setReportDescription(event.target.value)}
              placeholder="Describe the item's colour, brand, appearance and any identifying features. Avoid publishing secret details that only the owner should know."
              rows={5}
              maxLength={2000}
              required
            />
          </div>

          <div className="student-form-field">
            <label htmlFor="report-image">Item photograph (optional)</label>
            <input
              id="report-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => setReportImage(event.target.files?.[0] ?? null)}
            />
            <small>JPG, PNG or WEBP. Maximum file size: 5 MB.</small>
          </div>

          <button
            className="student-primary-button"
            type="submit"
            disabled={reportSubmitting}
          >
            {reportSubmitting ? "Submitting report..." : "Submit Report"}
          </button>
        </form>
      )}

      <div className="student-list-heading">
        <h3>Your submitted reports</h3>
        <span className="student-count">{reports.length} reports</span>
      </div>

      {reports.length === 0 ? (
        <div className="student-empty">
          <span>▤</span>
          <h3>No reports found</h3>
          <p>Your submitted reports will appear here.</p>
        </div>
      ) : (
        <div className="student-record-list">
          {reports.map((report) => (
            <div className="student-record" key={report.id}>
              <div className="record-icon">▤</div>
              <div className="record-main">
                <strong>{report.title}</strong>
                <small>
                  {report.report_type.toUpperCase()} · {report.category || "Other"} · {formatDate(report.created_at)}
                </small>
              </div>
              <span className={`record-status ${report.status}`}>
                {readableStatus(report.status)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderClaims = () => (
    <div className="student-content-card">
      <div className="student-card-heading">
        <div>
          <span className="student-eyebrow">PROPERTY SEARCH & OWNERSHIP</span>
          <h2>Find an Item</h2>
          <p>Search published found-item reports and submit a claim if an item belongs to you.</p>
        </div>
        <span className="student-count">{filteredItems.length} results</span>
      </div>

      {claimMessage && (
        <div className="student-feedback" role="status">
          {claimMessage}
        </div>
      )}

      {selectedItem ? (
        <div className="student-claim-panel">
          <button
            type="button"
            className="student-text-button"
            onClick={() => setSelectedItem(null)}
          >
            ← Back to search results
          </button>

          <div className="student-item-detail">
            {selectedItem.image_url && (
              <img src={selectedItem.image_url} alt={selectedItem.title} />
            )}
            <div>
              <span className="student-eyebrow">FOUND PROPERTY</span>
              <h3>{selectedItem.title}</h3>
              <p>{selectedItem.description || "No additional description provided."}</p>
              <small>
                {selectedItem.category || "Other"} · {selectedItem.location} · Found {formatDate(selectedItem.incident_date)}
              </small>
            </div>
          </div>

          <form className="student-form" onSubmit={submitClaim}>
            <div className="student-form-heading">
              <h3>Claim this property</h3>
              <p>Explain why you believe this item belongs to you. Your evidence is private and should not be shared in the public listing.</p>
            </div>

            <div className="student-form-field">
              <label htmlFor="claim-description">Why is this your item?</label>
              <textarea
                id="claim-description"
                value={claimDescription}
                onChange={(event) => setClaimDescription(event.target.value)}
                placeholder="Explain when and where you lost it, and any details that help establish ownership."
                rows={4}
                maxLength={2000}
                required
              />
            </div>

            <div className="student-form-field">
              <label htmlFor="claim-evidence">Private ownership evidence</label>
              <textarea
                id="claim-evidence"
                value={claimEvidence}
                onChange={(event) => setClaimEvidence(event.target.value)}
                placeholder="Provide identifying details that are not visible in the public listing. Do not enter passwords or bank details."
                rows={3}
                maxLength={2000}
                required
              />
              <small>This information is intended for authorized claim reviewers.</small>
            </div>

            <button className="student-primary-button" type="submit" disabled={claimSubmitting}>
              {claimSubmitting ? "Submitting claim..." : "Submit Ownership Claim"}
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="student-search-panel">
            <div className="student-form-field">
              <label htmlFor="item-search">Search items</label>
              <input
                id="item-search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search item name, description or location..."
              />
            </div>

            <div className="student-form-grid">
              <div className="student-form-field">
                <label htmlFor="search-category">Category</label>
                <select
                  id="search-category"
                  value={searchCategory}
                  onChange={(event) => setSearchCategory(event.target.value)}
                >
                  <option value="All">All categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>

              <div className="student-form-field">
                <label htmlFor="search-location">Location</label>
                <input
                  id="search-location"
                  value={searchLocation}
                  onChange={(event) => setSearchLocation(event.target.value)}
                  placeholder="Filter by campus location"
                />
              </div>
            </div>
          </div>

          {itemsLoading ? (
            <div className="student-empty">
              <div className="student-loader" />
              <p>Searching found items...</p>
            </div>
          ) : itemsError ? (
            <div className="student-feedback error">
              Could not load found items: {itemsError}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="student-empty">
              <span>⌕</span>
              <h3>No matching found items</h3>
              <p>Try a different search term or check again later.</p>
            </div>
          ) : (
            <div className="student-found-grid">
              {filteredItems.map((item) => (
                <article className="student-found-card" key={item.id}>
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.title} />
                  ) : (
                    <div className="student-found-placeholder">◇</div>
                  )}

                  <div className="student-found-content">
                    <span className="student-found-category">
                      {item.category || "Other"}
                    </span>
                    <h3>{item.title}</h3>
                    <p>{item.description || "No description provided."}</p>
                    <small>Location: {item.location}</small>
                    <small>Found: {formatDate(item.incident_date)}</small>
                    <button
                      className="student-primary-button"
                      onClick={() => {
                        setSelectedItem(item);
                        setClaimMessage("");
                      }}
                    >
                      View & Claim Item
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <div className="student-list-heading">
        <h3>Your submitted claims</h3>
        <span className="student-count">{claims.length} claims</span>
      </div>

      {claims.length === 0 ? (
        <div className="student-empty">
          <span>◇</span>
          <h3>No claims submitted</h3>
          <p>Your ownership claims and their review statuses will appear here.</p>
        </div>
      ) : (
        <div className="student-record-list">
          {claims.map((claim) => (
            <div className="student-record" key={claim.id}>
              <div className="record-icon">◇</div>
              <div className="record-main">
                <strong>Ownership claim</strong>
                <small>
                  Submitted {formatDate(claim.created_at)} · Item ID: {claim.item_id.slice(0, 8)}
                </small>
              </div>
              <span className={`record-status ${claim.status}`}>
                {readableStatus(claim.status)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderNotifications = () => (
    <div className="student-content-card">
      <div className="student-card-heading">
        <div>
          <span className="student-eyebrow">CAMPUS UPDATES</span>
          <h2>Notifications</h2>
          <p>Messages and updates related to your account.</p>
        </div>
        <span className="student-count">{stats.unread} unread</span>
      </div>

      {notifications.length === 0 ? (
        <div className="student-empty">
          <span>♧</span>
          <h3>You're all caught up</h3>
          <p>New notifications will appear here.</p>
        </div>
      ) : (
        <div className="student-record-list">
          {notifications.map((notification) => (
            <div className="student-record" key={notification.id}>
              <div className="record-icon">♧</div>
              <div className="record-main">
                <strong>{notification.title}</strong>
                <small>{notification.message}</small>
                <small>{formatDate(notification.created_at)}</small>
              </div>
              <span className={`record-status ${notification.is_read ? "read" : "unread"}`}>
                {notification.is_read ? "Read" : "New"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderProfile = () => (
    <div className="student-content-card">
      <div className="student-card-heading">
        <div>
          <span className="student-eyebrow">ACCOUNT INFORMATION</span>
          <h2>My Profile</h2>
          <p>Your registered SUMAS account details.</p>
        </div>
      </div>

      <div className="student-profile">
        <div className="student-profile-avatar">
          {displayName.charAt(0).toUpperCase()}
        </div>
        <div>
          <h3>{displayName}</h3>
          <p>{profile?.email || user.email}</p>
        </div>
      </div>

      <div className="student-profile-grid">
        <div>
          <small>FULL NAME</small>
          <strong>{profile?.full_name || displayName}</strong>
        </div>
        <div>
          <small>EMAIL ADDRESS</small>
          <strong>{profile?.email || user.email || "Not available"}</strong>
        </div>
        <div>
          <small>MATRIC NUMBER</small>
          <strong>{profile?.matric_number || "Not provided"}</strong>
        </div>
        <div>
          <small>DEPARTMENT</small>
          <strong>{profile?.department || "Not provided"}</strong>
        </div>
      </div>
    </div>
  );

  return (
    <div className="student-dashboard">
      <aside className="student-sidebar">
        <a className="student-brand" href="#student-home">
          <span className="student-brand-icon">S</span>
          <span>
            <strong>SUMAS<span>.</span></strong>
            <small>STUDENT PORTAL</small>
          </span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="student-navigation">
          {navigation.map((item) => (
            <button
              key={item.label}
              className={section === item.label ? "student-nav-item selected" : "student-nav-item"}
              onClick={() => openSection(item.label)}
            >
              <span className="student-nav-icon">{item.icon}</span>
              {item.label}
              {item.label === "Notifications" && stats.unread > 0 && (
                <span className="notification-badge">{stats.unread}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="sidebar-avatar">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{displayName}</strong>
              <small>Student account</small>
            </div>
          </div>

          <button className="student-logout" onClick={onSignOut}>
            <span>↪</span> Log Out
          </button>
        </div>
      </aside>

      <main className="student-main" id="student-home">
        <header className="student-topbar">
          <div>
            <span>SUMAS LOST & FOUND</span>
            <small> / STUDENT PORTAL</small>
          </div>

          <div className="student-topbar-user">
            <button
              type="button"
              className="student-home-button"
              onClick={onViewHome}
            >
              ↗ Public Homepage
            </button>
            <span className="online-dot" />
            <span>{displayName}</span>
          </div>
        </header>

        <div className="student-page-content">
          {loading ? (
            <div className="student-loading">
              <div className="student-loader" />
              <p>Loading your student dashboard...</p>
            </div>
          ) : error ? (
            <div className="student-error">
              <h2>We couldn't load your dashboard.</h2>
              <p>{error}</p>
              <button onClick={() => setRefreshKey((value) => value + 1)}>
                Try again
              </button>
            </div>
          ) : (
            <>
              {section === "Overview" && renderOverview()}
              {section === "My Reports" && renderReports()}
              {section === "My Claims" && renderClaims()}
              {section === "Notifications" && renderNotifications()}
              {section === "My Profile" && renderProfile()}
            </>
          )}
        </div>

        <footer className="student-dashboard-footer">
          <span>SUMAS LOST & FOUND MANAGEMENT SYSTEM</span>
          <span>DESIGNED AND DEVELOPED BY OZOAGU CHIEMERIE JAMES</span>
        </footer>
      </main>
    </div>
  );
}

export default StudentDashboard;
