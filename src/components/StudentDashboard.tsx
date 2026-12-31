
import { useEffect, useMemo, useRef, useState, startTransition } from "react";
    
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabaseClient";
import "./StudentDashboard.css";
import { VoiceNotePlayer, VoiceNoteRecorder } from "./VoiceNoteControls";
import { uploadVoiceNote } from "../lib/voiceNotes";

type Section =
  | "Overview"
  | "Browse"
  | "My Reports"
  | "My Claims"
  | "Messages"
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
  category: string;
  report_type: string;
  status: string;
  created_at: string;
  location: string | null;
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
  description: string;
  category: string;
  location: string;
  incident_date: string | null;
  image_url: string | null;
  created_at: string;
};

type MatchItem = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  report_type: "lost" | "found";
  location: string | null;
  image_url: string | null;
  created_at: string;
};

type Conversation = {
  id: string;
  lost_item_id: string;
  found_item_id: string;
  requester_id: string;
  recipient_id: string;
  status: "pending" | "active" | "rejected" | "closed";
  created_at: string;
  updated_at: string;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  message_type?: "text" | "voice";
  audio_path?: string | null;
  audio_duration_seconds?: number | null;
  audio_mime_type?: string | null;
  created_at: string;
  read_at: string | null;
};

type Friendship = {
  id: string;
  user_low_id: string;
  user_high_id: string;
  requested_by: string;
  status: "pending" | "accepted" | "declined" | "removed" | "blocked";
  blocked_by: string | null;
  created_at: string;
  updated_at: string;
};

type DirectMessage = {
  id: string;
  friendship_id: string;
  sender_id: string;
  body: string;
  message_type?: "text" | "voice";
  audio_path?: string | null;
  audio_duration_seconds?: number | null;
  audio_mime_type?: string | null;
  created_at: string;
  read_at: string | null;
};

type PublicItem = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  report_type: "lost" | "found";
  location: string | null;
  image_url: string | null;
  created_at: string;
};

type Props = {
  user: User;
  onSignOut: () => void;
  onViewHome: () => void;
  isPreviewMode?: boolean;
  onReturnToAdmin?: () => void;
};

const sections: Section[] = [
  "Overview",
  "Browse",
  "My Reports",
  "My Claims",
  "Messages",
  "Notifications",
  "My Profile",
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

const formatDate = (value?: string | null) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusLabel = (status: string) =>
  status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();

const getMatchScore = (first: MatchItem, second: MatchItem) => {
  if (first.report_type === second.report_type) return 0;
  if (first.user_id === second.user_id) return 0;

  let score = 0;

  if (normalize(first.category) === normalize(second.category)) {
    score += 3;
  }

  const firstWords = new Set(
    normalize(`${first.title} ${first.description}`)
      .split(/\s+/)
      .filter((word) => word.length > 2)
  );

  const secondWords = normalize(`${second.title} ${second.description}`)
    .split(/\s+/)
    .filter((word) => word.length > 2);

  const overlap = secondWords.filter((word) => firstWords.has(word)).length;
  return score + Math.min(overlap, 6);
};

/* =========================================================
   FRIENDSHIP AND PRIVATE CHAT HUB
========================================================= */

function FriendshipHub({
  user,
  isPreviewMode,
  targetUserId,
  targetTopic: _targetTopic,
  onConsumeTargetUser,
}: {
  user: User;
  isPreviewMode: boolean;
  targetUserId?: string | null;
  targetTopic?: string | null;
  onConsumeTargetUser?: () => void;
}) {
  const [tab, setTab] = useState<"Discover" | "Requests" | "Friends" | "Chats">(
    "Discover"
  );

  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [publicItems, setPublicItems] = useState<PublicItem[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [selectedFriendshipId, setSelectedFriendshipId] = useState<string | null>(
    null
  );

  const [search, setSearch] = useState("");
  const [chatText, setChatText] = useState("");
  const [loading, setLoading] = useState(true);
  const hubLoading = loading;
  const [chatLoading, setChatLoading] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [hubError, setHubError] = useState("");
  const [hubFeedback, setHubFeedback] = useState("");

  const getOtherUserId = (friendship: Friendship) =>
    friendship.user_low_id === user.id
      ? friendship.user_high_id
      : friendship.user_low_id;

  const getName = (id: string) => names[id] || "SUMAS Student";

  const selectedFriendship =
    friendships.find((friendship) => friendship.id === selectedFriendshipId) ??
    null;

  const selectedOtherUser = selectedFriendship
    ? getOtherUserId(selectedFriendship)
    : null;

  const loadHub = async () => {
    const [friendshipResult, itemsResult] = await Promise.all([
      supabase
        .from("friendships")
        .select(
          "id, user_low_id, user_high_id, requested_by, status, blocked_by, created_at, updated_at"
        )
        .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`)
        .order("updated_at", { ascending: false }),
      supabase
        .from("items")
        .select(
          "id, user_id, title, description, category, report_type, location, image_url, created_at"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (friendshipResult.error) throw friendshipResult.error;
    if (itemsResult.error) throw itemsResult.error;

    const friendshipRows = (friendshipResult.data ?? []) as Friendship[];
    const itemRows = (itemsResult.data ?? []) as PublicItem[];

    setFriendships(friendshipRows);
    setPublicItems(itemRows);

    const ids = new Set<string>();
    friendshipRows.forEach((friendship) => ids.add(getOtherUserId(friendship)));
    itemRows.forEach((item) => {
      if (item.user_id !== user.id) ids.add(item.user_id);
    });
    ids.delete(user.id);

    if (ids.size > 0) {
      const { data: profileRows, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", Array.from(ids));

      if (!profileError && profileRows) {
        const nameMap: Record<string, string> = {};
        profileRows.forEach((profile) => {
          nameMap[profile.id] = profile.full_name || "SUMAS Student";
        });
        setNames((previous) => ({ ...previous, ...nameMap }));
      }
    }
  };






  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        await loadHub();
        if (active) setHubError("");
      } catch (err) {
        if (active) {
          setHubError(
            err instanceof Error
              ? err.message
              : "Unable to load student community."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    const refresh = window.setInterval(() => {
      if (active) void load();
    }, 15000);

    return () => {
      active = false;
      window.clearInterval(refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  useEffect(() => {
    if (!selectedFriendshipId) return;

    let active = true;

    const refreshMessages = async () => {
      try {
        const { data, error } = await supabase
          .from("direct_messages")
          .select(
            "id, friendship_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
          )
          .eq("friendship_id", selectedFriendshipId)
          .order("created_at", { ascending: true });

        if (!active) return;

        if (error) {
          setHubError(error.message);
        } else {
          setDirectMessages((data ?? []) as DirectMessage[]);
        }
      } catch (err) {
        if (active) {
          setHubError(
            err instanceof Error ? err.message : "Unable to load chat messages."
          );
        }
      } finally {
        if (active) setChatLoading(false);
      }
    };

    void refreshMessages();

    const channel = supabase
      .channel(`direct-messages-${selectedFriendshipId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `friendship_id=eq.${selectedFriendshipId}`,
        },
        (payload) => {
          if (!active) return;
          const incoming = payload.new as DirectMessage;
          setDirectMessages((previous) =>
            previous.some((m) => m.id === incoming.id)
              ? previous
              : [...previous, incoming]
          );
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [selectedFriendshipId]);

  useEffect(() => {
    if (!targetUserId || hubLoading || isPreviewMode || targetUserId === user.id) return;

    const low = user.id < targetUserId ? user.id : targetUserId;
    const high = user.id < targetUserId ? targetUserId : user.id;
    const existing = friendships.find(
      (f) => f.user_low_id === low && f.user_high_id === high
    );

    if (existing) {
      if (existing.status === "accepted") {
        openChat(existing.id);
        setHubFeedback("Opened chat with the student who posted this report.");
      } else if (existing.status === "pending") {
        setTab("Requests");
        setHubFeedback(
          existing.requested_by === user.id
            ? "Friend request already pending with this student."
            : "This student already sent you a request - accept it to chat."
        );
      } else if (existing.status === "blocked") {
        setHubError("Cannot message this student while a block is active.");
      }
      onConsumeTargetUser?.();
      return;
    }

    void (async () => {
      await sendFriendRequest(targetUserId);
      onConsumeTargetUser?.();
    })();
  }, [targetUserId, hubLoading, isPreviewMode, user.id, friendships, onConsumeTargetUser]);

  const sendFriendRequest = async (otherUserId: string) => {
    if (isPreviewMode || otherUserId === user.id) return;

    setWorkingId(otherUserId);
    setHubError("");
    setHubFeedback("");

    try {
      const low = user.id < otherUserId ? user.id : otherUserId;
      const high = user.id < otherUserId ? otherUserId : user.id;

      const existing = friendships.find(
        (friendship) =>
          friendship.user_low_id === low && friendship.user_high_id === high
      );

      if (existing) {
        if (existing.status === "blocked") {
          throw new Error(
            "This student cannot receive a request while the block is active."
          );
        }
        if (existing.status === "pending") {
          throw new Error(
            existing.requested_by === user.id
              ? "You have already sent this friend request."
              : "This student has already sent you a friend request."
          );
        }
        if (existing.status === "accepted") {
          throw new Error("You are already friends.");
        }

        const { error } = await supabase
          .from("friendships")
          .update({
            status: "pending",
            requested_by: user.id,
            blocked_by: null,
          })
          .eq("id", existing.id);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("friendships").insert({
          user_low_id: low,
          user_high_id: high,
          requested_by: user.id,
          status: "pending",
          blocked_by: null,
        });

        if (error) throw error;
      }

      setHubFeedback("Friend request sent.");
      await loadHub();
    } catch (err) {
      setHubError(
        err instanceof Error ? err.message : "Unable to send friend request."
      );
    } finally {
      setWorkingId(null);
    }
  };

  const updateFriendship = async (
    friendship: Friendship,
    status: "accepted" | "declined" | "removed" | "blocked"
  ) => {
    if (isPreviewMode) return;

    setWorkingId(friendship.id);
    setHubError("");
    setHubFeedback("");

    try {
      const { error } = await supabase
        .from("friendships")
        .update({
          status,
          blocked_by: status === "blocked" ? user.id : null,
        })
        .eq("id", friendship.id);

      if (error) throw error;

      if (selectedFriendshipId === friendship.id && status !== "accepted") {
        setDirectMessages([]);
        setChatText("");
      }

      const feedbackMessages: Record<string, string> = {
        accepted: "Friend request accepted. You are now connected.",
        declined: "Friend request declined.",
        removed: "Friendship removed. Previous chat history is preserved.",
        blocked: "Student blocked. They cannot message or request you.",
      };

      setHubFeedback(feedbackMessages[status]);
      await loadHub();
    } catch (err) {
      setHubError(
        err instanceof Error ? err.message : "Unable to update friendship."
      );
    } finally {
      setWorkingId(null);
    }
  };

  const sendDirectMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      isPreviewMode ||
      !selectedFriendship ||
      selectedFriendship.status !== "accepted" ||
      !chatText.trim()
    ) {
      return;
    }

    setWorkingId(selectedFriendship.id);
    setHubError("");

    try {
      const { data, error } = await supabase
        .from("direct_messages")
        .insert({
          friendship_id: selectedFriendship.id,
          sender_id: user.id,
          body: chatText.trim(),
        })
        .select(
          "id, friendship_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
        )
        .single();

      if (error) throw error;

      setDirectMessages((previous) =>
        previous.some((m) => m.id === data.id)
          ? previous
          : [...previous, data as DirectMessage]
      );
      setChatText("");
    } catch (err) {
      setHubError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setWorkingId(null);
    }
  };

  const sendDirectVoiceNote = async (payload: {
    blob: Blob;
    durationSeconds: number;
    mimeType: string;
  }) => {
    if (
      isPreviewMode ||
      !selectedFriendship ||
      selectedFriendship.status !== "accepted"
    ) {
      return;
    }

    setWorkingId(selectedFriendship.id);
    setHubError("");

    try {
      const { audioPath, mimeType } = await uploadVoiceNote({
        scope: "direct",
        threadId: selectedFriendship.id,
        senderId: user.id,
        blob: payload.blob,
        mimeType: payload.mimeType,
      });

      const { data, error } = await supabase
        .from("direct_messages")
        .insert({
          friendship_id: selectedFriendship.id,
          sender_id: user.id,
          body: "Voice note",
          message_type: "voice",
          audio_path: audioPath,
          audio_duration_seconds: payload.durationSeconds,
          audio_mime_type: mimeType,
        })
        .select(
          "id, friendship_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
        )
        .single();

      if (error) throw error;

      setDirectMessages((previous) =>
        previous.some((m) => m.id === data.id)
          ? previous
          : [...previous, data as DirectMessage]
      );
    } catch (err) {
      setHubError(
        err instanceof Error ? err.message : "Unable to send voice note."
      );
      throw err;
    } finally {
      setWorkingId(null);
    }
  };

  const discoverItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return publicItems.filter((item) => {
      if (item.user_id === user.id) return false;
      if (!term) return true;
      return [
        item.title,
        item.description,
        item.category,
        item.location || "",
        names[item.user_id] || "SUMAS Student",
      ].some((value) => value.toLowerCase().includes(term));
    });
  }, [publicItems, search, user.id, names]);

  const incomingRequests = friendships.filter(
    (f) => f.status === "pending" && f.requested_by !== user.id
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === "pending" && f.requested_by === user.id
  );
  const acceptedFriends = friendships.filter((f) => f.status === "accepted");
  const chatFriendships = friendships.filter(
    (f) =>
      f.status === "accepted" ||
      f.status === "removed" ||
      f.status === "blocked"
  );

  const openChat = (friendshipId: string) => {
    setDirectMessages([]);
    setChatLoading(true);
    setSelectedFriendshipId(friendshipId);
    setTab("Chats");
  };

  const renderFriendActions = (otherUserId: string) => {
    const low = user.id < otherUserId ? user.id : otherUserId;
    const high = user.id < otherUserId ? otherUserId : user.id;
    const friendship = friendships.find(
      (entry) => entry.user_low_id === low && entry.user_high_id === high
    );

    if (!friendship) {
      return (
        <button
          type="button"
          className="student-primary-button"
          disabled={isPreviewMode || workingId === otherUserId}
          onClick={() => void sendFriendRequest(otherUserId)}
        >
          {workingId === otherUserId ? "Sending..." : "+ Add Friend"}
        </button>
      );
    }

    if (friendship.status === "accepted") {
      return (
        <button
          type="button"
          className="student-secondary-button"
          onClick={() => openChat(friendship.id)}
        >
          Open Chat
        </button>
      );
    }

    if (friendship.status === "pending") {
      return (
        <span className="student-hub-status">
          {friendship.requested_by === user.id
            ? "Request sent"
            : "Request received"}
        </span>
      );
    }

    if (friendship.status === "blocked") {
      return (
        <span className="student-hub-status">
          {friendship.blocked_by === user.id
            ? "You blocked this student"
            : "Unavailable"}
        </span>
      );
    }

    return (
      <button
        type="button"
        className="student-primary-button"
        disabled={isPreviewMode || workingId === otherUserId}
        onClick={() => void sendFriendRequest(otherUserId)}
      >
        + Add Friend
      </button>
    );
  };

  return (
    <section className="student-content-card student-hub">
      <div className="student-card-heading">
        <div>
          <h2>Student Community</h2>
          <p>
            Connect with other SUMAS students and chat privately after accepting
            a friend request.
          </p>
        </div>
      </div>

      <div className="student-hub-tabs">
        {(["Discover", "Requests", "Friends", "Chats"] as const).map(
          (value) => (
            <button
              type="button"
              key={value}
              className={`student-hub-tab ${tab === value ? "active" : ""}`}
              onClick={() => startTransition(() => setTab(value))}
            >
              {value}
              {value === "Requests" && incomingRequests.length > 0 && (
                <span>{incomingRequests.length}</span>
              )}
            </button>
          )
        )}
      </div>

      {hubError && <div className="student-error">{hubError}</div>}
      {hubFeedback && <div className="student-feedback">{hubFeedback}</div>}

      {loading ? (
        <div className="student-loader">Loading student community...</div>
      ) : (
        <>
          {tab === "Discover" && (
            <>
              <input
                className="student-hub-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reports, categories or locations..."
              />

              {discoverItems.length === 0 ? (
                <div className="student-empty">
                  <h3>No public reports found</h3>
                  <p>Published student reports will appear here.</p>
                </div>
              ) : (
                <div className="student-community-grid">
                  {discoverItems.map((item) => (
                    <article className="student-community-card" key={item.id}>
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.title} />
                      ) : (
                        <div className="student-community-placeholder">ITEM</div>
                      )}

                      <div className="student-community-body">
                        <span className="student-found-category">
                          {item.report_type.toUpperCase()} &middot; {item.category}
                        </span>
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                        <small>
                          Location: {item.location || "Location not provided"}
                        </small>
                        <small>Posted {formatDate(item.created_at)}</small>
                        <div className="student-community-owner">
                          <span className="student-chat-avatar">S</span>
                          <span>{getName(item.user_id)}</span>
                        </div>
                        {renderFriendActions(item.user_id)}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === "Requests" && (
            <div className="student-hub-content">
              <h3>Incoming requests</h3>
              {incomingRequests.length === 0 ? (
                <div className="student-empty">
                  <p>No incoming friend requests.</p>
                </div>
              ) : (
                incomingRequests.map((friendship) => {
                  const otherId = getOtherUserId(friendship);
                  return (
                    <div className="student-hub-row" key={friendship.id}>
                      <div>
                        <strong>{getName(otherId)}</strong>
                        <small>Wants to connect with you</small>
                      </div>
                      <div className="student-hub-actions">
                        <button
                          type="button"
                          className="student-primary-button"
                          disabled={
                            isPreviewMode || workingId === friendship.id
                          }
                          onClick={() =>
                            void updateFriendship(friendship, "accepted")
                          }
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="student-secondary-button"
                          disabled={
                            isPreviewMode || workingId === friendship.id
                          }
                          onClick={() =>
                            void updateFriendship(friendship, "declined")
                          }
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              <h3>Sent requests</h3>
              {outgoingRequests.length === 0 ? (
                <p className="student-hub-muted">No outgoing requests.</p>
              ) : (
                outgoingRequests.map((friendship) => (
                  <div className="student-hub-row" key={friendship.id}>
                    <div>
                      <strong>{getName(getOtherUserId(friendship))}</strong>
                      <small>Waiting for acceptance</small>
                    </div>
                    <span className="student-hub-status">Pending</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "Friends" && (
            <div className="student-hub-content">
              {acceptedFriends.length === 0 ? (
                <div className="student-empty">
                  <h3>No friends yet</h3>
                  <p>Find students in Discover and send a friend request.</p>
                </div>
              ) : (
                acceptedFriends.map((friendship) => {
                  const otherId = getOtherUserId(friendship);
                  return (
                    <div className="student-hub-row" key={friendship.id}>
                      <div>
                        <strong>{getName(otherId)}</strong>
                        <small>Connected SUMAS student</small>
                      </div>
                      <div className="student-hub-actions">
                        <button
                          type="button"
                          className="student-primary-button"
                          onClick={() => openChat(friendship.id)}
                        >
                          Message
                        </button>
                        <button
                          type="button"
                          className="student-secondary-button"
                          disabled={
                            isPreviewMode || workingId === friendship.id
                          }
                          onClick={() =>
                            void updateFriendship(friendship, "removed")
                          }
                        >
                          Unfriend
                        </button>
                        <button
                          type="button"
                          className="student-danger-button"
                          disabled={
                            isPreviewMode || workingId === friendship.id
                          }
                          onClick={() =>
                            void updateFriendship(friendship, "blocked")
                          }
                        >
                          Block
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              <h3>Blocked students</h3>
              {friendships
                .filter(
                  (f) => f.status === "blocked" && f.blocked_by === user.id
                )
                .map((friendship) => (
                  <div className="student-hub-row" key={friendship.id}>
                    <div>
                      <strong>{getName(getOtherUserId(friendship))}</strong>
                      <small>Blocked by you</small>
                    </div>
                    <button
                      type="button"
                      className="student-secondary-button"
                      disabled={isPreviewMode || workingId === friendship.id}
                      onClick={() =>
                        void updateFriendship(friendship, "removed")
                      }
                    >
                      Unblock
                    </button>
                  </div>
                ))}
            </div>
          )}

          {tab === "Chats" && (
            <div className="student-hub-chat">
              <div className="student-hub-chat-list">
                {chatFriendships.length === 0 ? (
                  <div className="student-empty">
                    <p>Accept a friend request to start chatting.</p>
                  </div>
                ) : (
                  chatFriendships.map((friendship) => (
                    <button
                      type="button"
                      key={friendship.id}
                      className={`student-hub-chat-person ${
                        selectedFriendshipId === friendship.id ? "active" : ""
                      }`}
                      onClick={() => {
                        setDirectMessages([]);
                        setChatLoading(true);
                        setSelectedFriendshipId(friendship.id);
                      }}
                    >
                      <span className="student-chat-avatar">S</span>
                      <span>
                        <strong>{getName(getOtherUserId(friendship))}</strong>
                        <small>
                          {friendship.status === "accepted"
                            ? "Open private conversation"
                            : "Previous conversation"}
                        </small>
                      </span>
                    </button>
                  ))
                )}
              </div>

              <div className="student-hub-chat-window">
                {!selectedFriendship ? (
                  <div className="student-chat-placeholder">
                    <h3>Select a friend</h3>
                    <p>Your private conversation will appear here.</p>
                  </div>
                ) : (
                  <>
                    <div className="student-chat-header">
                      <div>
                        <strong>{getName(selectedOtherUser || "")}</strong>
                        <small>Private student conversation</small>
                      </div>
                      <span className="student-hub-status">
                        {selectedFriendship.status === "accepted"
                          ? "Connected"
                          : "Inactive"}
                      </span>
                    </div>

                    <div className="student-chat-messages">
                      {chatLoading ? (
                        <div className="student-loader">Loading messages...</div>
                      ) : directMessages.length === 0 ? (
                        <div className="student-chat-placeholder">
                          <h3>
                            {selectedFriendship.status === "accepted"
                              ? "Start the conversation"
                              : "No previous messages"}
                          </h3>
                          <p>
                            {selectedFriendship.status === "accepted"
                              ? "Send your first private message."
                              : "This conversation is no longer active."}
                          </p>
                        </div>
                      ) : (
                        directMessages.map((message) => (
                          <div
                            key={message.id}
                            className={`student-chat-bubble ${
                              message.sender_id === user.id ? "sent" : "received"
                            }`}
                          >
                            {message.message_type === "voice" &&
                            message.audio_path ? (
                              <VoiceNotePlayer
                                audioPath={message.audio_path}
                                durationSeconds={message.audio_duration_seconds}
                              />
                            ) : (
                              <p>{message.body}</p>
                            )}
                            <small>{formatTime(message.created_at)}</small>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedFriendship.status === "accepted" ? (
                      <form
                        className="student-chat-compose"
                        onSubmit={sendDirectMessage}
                      >
                        <textarea
                          value={chatText}
                          onChange={(event) => setChatText(event.target.value)}
                          placeholder="Write a private message..."
                          rows={2}
                          maxLength={4000}
                          disabled={isPreviewMode || Boolean(workingId)}
                        />
                        <button
                          type="submit"
                          className="student-primary-button"
                          disabled={
                            isPreviewMode ||
                            Boolean(workingId) ||
                            !chatText.trim()
                          }
                        >
                          {workingId === selectedFriendship.id
                            ? "Sending..."
                            : "Send"}
                        </button>
                      </form>
                    ) : (
                      <div className="student-chat-notice">
                        This friendship is no longer active. Previous messages
                        are preserved, but new messages cannot be sent.
                      </div>
                    )}

                    <div className="student-hub-chat-controls">
                      {selectedFriendship.status === "accepted" && (
                        <>
                          <VoiceNoteRecorder
                            disabled={workingId === selectedFriendship.id}
                            isPreviewMode={isPreviewMode}
                            onSendVoiceNote={sendDirectVoiceNote}
                            onPreviewBlocked={(msg) => setHubError(msg)}
                          />
                          <button
                            type="button"
                            className="student-secondary-button"
                            disabled={
                              isPreviewMode || workingId === selectedFriendship.id
                            }
                            onClick={() =>
                              void updateFriendship(selectedFriendship, "removed")
                            }
                          >
                            Unfriend
                          </button>
                          <button
                            type="button"
                            className="student-danger-button"
                            disabled={
                              isPreviewMode || workingId === selectedFriendship.id
                            }
                            onClick={() =>
                              void updateFriendship(selectedFriendship, "blocked")
                            }
                          >
                            Block student
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {isPreviewMode && (
        <p className="student-feedback">
          Preview mode: friendship and messaging actions are disabled.
        </p>
      )}
    </section>
  );
}

/* =========================================================
   MAIN STUDENT DASHBOARD
========================================================= */

function StudentDashboard({
  user,
  onSignOut,
  onViewHome,
  isPreviewMode = false,
  onReturnToAdmin,
}: Props) {
  const [activeSection, setActiveSection] = useState<Section>("Overview");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingMessageUserId, setPendingMessageUserId] = useState<string | null>(null);
  const [pendingMessageTopic, setPendingMessageTopic] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [claimStatusFilter, setClaimStatusFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");
  const [browseCategory, setBrowseCategory] = useState<string>("All");
  void claimStatusFilter;
  const claimedItemIds = useMemo(() => new Set(claims.map((c) => c.item_id)), [claims]);
  void claimedItemIds;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [foundLoading, setFoundLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [reportTitle, setReportTitle] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportCategory, setReportCategory] = useState("Electronics");
  const [reportType, setReportType] = useState<"lost" | "found">("lost");
  const [reportLocation, setReportLocation] = useState("");
  const [incidentDate, setIncidentDate] = useState("");
  const [reportImage, setReportImage] = useState<File | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const [selectedItem, setSelectedItem] = useState<FoundItem | null>(null);
  const [claimDescription, setClaimDescription] = useState("");
  const [claimEvidence, setClaimEvidence] = useState("");
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [showClaimForm, setShowClaimForm] = useState(false);

  const [matchItems, setMatchItems] = useState<MatchItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [messageText, setMessageText] = useState("");
  const [messageLoading, setMessageLoading] = useState(false);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [requestingConversation, setRequestingConversation] = useState<
    string | null
  >(null);

  const selectedConversation =
    conversations.find((c) => c.id === selectedConversationId) ?? null;

  const itemMap = useMemo(
    () => new Map(matchItems.map((item) => [item.id, item])),
    [matchItems]
  );

  const fishCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = fishCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!fishCanvasRef.current) return;
      width = fishCanvasRef.current.width = window.innerWidth;
      height = fishCanvasRef.current.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);

    const fishes = Array.from({ length: 7 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: 0.35 + (i % 4) * 0.22,
      angle: Math.random() * Math.PI * 2,
      targetAngle: Math.random() * Math.PI * 2,
      speed: 0.45 + Math.random() * 0.55,
      size: 14 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      turnTimer: 90 + Math.random() * 180,
    }));

    const drawFish = (f: (typeof fishes)[number]) => {
      const scale = 0.65 + f.z * 0.65;
      const alpha = 0.14 + f.z * 0.18;
      const tailSwing = Math.sin(f.phase) * 0.42;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.scale(scale, scale);

      ctx.save();
      ctx.translate(-f.size * 0.9, 0);
      ctx.rotate(tailSwing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-f.size * 0.65, -f.size * 0.42);
      ctx.lineTo(-f.size * 0.45, 0);
      ctx.lineTo(-f.size * 0.65, f.size * 0.42);
      ctx.closePath();
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.85})`;
      ctx.fill();
      ctx.restore();

      const grad = ctx.createLinearGradient(-f.size, -f.size * 0.4, f.size, f.size * 0.4);
      grad.addColorStop(0, `rgba(29, 78, 216, ${alpha * 0.7})`);
      grad.addColorStop(0.55, `rgba(56, 189, 248, ${alpha})`);
      grad.addColorStop(1, `rgba(224, 242, 254, ${alpha * 1.15})`);

      ctx.beginPath();
      ctx.moveTo(f.size * 1.15, 0);
      ctx.quadraticCurveTo(f.size * 0.25, -f.size * 0.55, -f.size * 0.95, 0);
      ctx.quadraticCurveTo(f.size * 0.25, f.size * 0.55, f.size * 1.15, 0);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.restore();
    };

    let running = false;

    const tick = () => {
      if (document.hidden) {
        running = false;
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (const f of fishes) {
        if (!reducedMotion) {
          f.turnTimer -= 1;
          if (f.turnTimer <= 0) {
            f.targetAngle += (Math.random() - 0.5) * Math.PI * 1.35;
            f.turnTimer = 80 + Math.random() * 200;
          }

          let diff = f.targetAngle - f.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          f.angle += diff * 0.025;

          f.x += Math.cos(f.angle) * f.speed * (0.7 + f.z * 0.5);
          f.y += Math.sin(f.angle) * f.speed * (0.7 + f.z * 0.5);
          f.phase += 0.14 + f.z * 0.06;

          const pad = 60;
          if (f.x < -pad) f.x = width + pad;
          if (f.x > width + pad) f.x = -pad;
          if (f.y < -pad) f.y = height + pad;
          if (f.y > height + pad) f.y = -pad;
        }
        drawFish(f);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => { return;
      if (running || document.hidden) return;
      running = true;
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        running = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        onResize();
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    startLoop();

    return () => {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    let active = true;

    const loadStudentData = async () => {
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
            .select(
              "id, title, category, report_type, status, created_at, location"
            )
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

        if (!active) return;
        if (profileResult.error) throw profileResult.error;
        if (reportsResult.error) throw reportsResult.error;
        if (claimsResult.error) throw claimsResult.error;
        if (notificationsResult.error) throw notificationsResult.error;

        setProfile(profileResult.data);
        setReports((reportsResult.data ?? []) as Report[]);
        setClaims((claimsResult.data ?? []) as Claim[]);
        setNotifications((notificationsResult.data ?? []) as Notification[]);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load your dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadStudentData();
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    if (activeSection !== "My Claims") return;
    let active = true;

    const loadFoundItems = async () => {
      const { data, error: fetchError } = await supabase
        .from("items")
        .select(
          "id, title, description, category, location, incident_date, image_url, created_at"
        )
        .eq("report_type", "found")
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setFoundItems((data ?? []) as FoundItem[]);
      }
      setFoundLoading(false);
    };

    void loadFoundItems();
    return () => {
      active = false;
    };
  }, [activeSection]);

  useEffect(() => {
    if (activeSection !== "Messages") return;
    let active = true;

    const loadMessagingData = async () => {
      try {
        const [itemsResult, conversationsResult] = await Promise.all([
          supabase
            .from("items")
            .select(
              "id, user_id, title, description, category, report_type, location, image_url, created_at"
            )
            .eq("status", "published"),
          supabase
            .from("conversations")
            .select(
              "id, lost_item_id, found_item_id, requester_id, recipient_id, status, created_at, updated_at"
            )
            .or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`)
            .order("updated_at", { ascending: false }),
        ]);

        if (!active) return;
        if (itemsResult.error) throw itemsResult.error;
        if (conversationsResult.error) throw conversationsResult.error;

        setMatchItems((itemsResult.data ?? []) as MatchItem[]);
        setConversations((conversationsResult.data ?? []) as Conversation[]);

        if (
          selectedConversationId &&
          !(conversationsResult.data ?? []).some(
            (c) => c.id === selectedConversationId
          )
        ) {
          setSelectedConversationId(null);
          setMessages([]);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load your messages."
          );
        }
      } finally {
        if (active) setConversationLoading(false);
      }
    };

    void loadMessagingData();

    const channel = supabase
      .channel(`conversations-list-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => {
          if (active) void loadMessagingData();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, user.id, selectedConversationId]);

  useEffect(() => {
    if (!selectedConversationId || activeSection !== "Messages") return;
    let active = true;

    const refreshMessages = async () => {
      const { data, error: fetchError } = await supabase
        .from("messages")
        .select(
          "id, conversation_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
        )
        .eq("conversation_id", selectedConversationId)
        .order("created_at", { ascending: true });

      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setMessages((data ?? []) as Message[]);
      }
      setMessageLoading(false);
    };

    void refreshMessages();

    const channel = supabase
      .channel(`conversation-messages-${selectedConversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${selectedConversationId}`,
        },
        (payload) => {
          if (!active) return;
          const newMessage = payload.new as Message;
          setMessages((previous) =>
            previous.some((m) => m.id === newMessage.id)
              ? previous
              : [...previous, newMessage]
          );
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [selectedConversationId, activeSection]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const recoveredCount = reports.filter(
    (r) =>
      r.status === "recovered" ||
      r.status === "resolved" ||
      r.status === "returned"
  ).length;

  const filteredFoundItems = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    if (!search) return foundItems;
    return foundItems.filter((item) =>
      [item.title, item.description, item.category, item.location].some(
        (value) => value?.toLowerCase().includes(search)
      )
    );
  }, [foundItems, searchTerm]);

  const possibleMatches = useMemo(() => {
    const ownItems = matchItems.filter((item) => item.user_id === user.id);
    const otherItems = matchItems.filter((item) => item.user_id !== user.id);

    const results: {
      ownItem: MatchItem;
      otherItem: MatchItem;
      score: number;
      lostItemId: string;
      foundItemId: string;
    }[] = [];

    for (const ownItem of ownItems) {
      for (const otherItem of otherItems) {
        const score = getMatchScore(ownItem, otherItem);
        if (score < 3) continue;

        const lostItem = ownItem.report_type === "lost" ? ownItem : otherItem;
        const foundItem = ownItem.report_type === "found" ? ownItem : otherItem;

        const alreadyExists = conversations.some(
          (c) =>
            c.lost_item_id === lostItem.id && c.found_item_id === foundItem.id
        );

        if (!alreadyExists) {
          results.push({
            ownItem,
            otherItem,
            score,
            lostItemId: lostItem.id,
            foundItemId: foundItem.id,
          });
        }
      }
    }

    return results.sort((a, b) => b.score - a.score).slice(0, 12);
  }, [matchItems, user.id, conversations]);

  const resetReportFields = () => {
    setReportTitle("");
    setReportDescription("");
    setReportCategory("Electronics");
    setReportType("lost");
    setReportLocation("");
    setIncidentDate("");
    setReportImage(null);
  };

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPreviewMode) {
      setFeedback("Report submission is disabled in Student Preview.");
      return;
    }
    if (
      !reportTitle.trim() ||
      !reportDescription.trim() ||
      !reportLocation.trim()
    ) {
      setFeedback("Please complete all required fields.");
      return;
    }
    if (reportImage && reportImage.size > 5 * 1024 * 1024) {
      setFeedback("Your image must be smaller than 5 MB.");
      return;
    }

    setReportSubmitting(true);
    setFeedback("");
    setError("");

    try {
      let imageUrl: string | null = null;
      if (reportImage) {
        const extension = reportImage.name.split(".").pop()?.toLowerCase();
        if (!["jpg", "jpeg", "png", "webp"].includes(extension ?? "")) {
          throw new Error("Only JPG, PNG, and WEBP images are allowed.");
        }
        const filePath = `${user.id}/${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("item-images")
          .upload(filePath, reportImage, {
            cacheControl: "3600",
            upsert: false,
          });
        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from("item-images")
          .getPublicUrl(filePath);
        imageUrl = publicUrlData.publicUrl;
      }

      const { data, error: insertError } = await supabase
        .from("items")
        .insert({
          user_id: user.id,
          title: reportTitle.trim(),
          description: reportDescription.trim(),
          category: reportCategory,
          report_type: reportType,
          location: reportLocation.trim(),
          incident_date: incidentDate || null,
          image_url: imageUrl,
          status: "published",
        })
        .select(
          "id, title, category, report_type, status, created_at, location"
        )
        .single();

      if (insertError) throw insertError;

      setReports((previous) => [data as Report, ...previous]);
      resetReportFields();
      setFeedback("Your report has been submitted successfully.");
      setActiveSection("My Reports");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Unable to submit your report."
      );
    } finally {
      setReportSubmitting(false);
    }
  };

  const submitClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPreviewMode) {
      setFeedback("Claim submission is disabled in Student Preview.");
      return;
    }
    if (!selectedItem || !claimDescription.trim()) {
      setFeedback("Please describe why this item belongs to you.");
      return;
    }

    setClaimSubmitting(true);
    setFeedback("");
    setError("");

    try {
      const { data, error: insertError } = await supabase
        .from("claims")
        .insert({
          item_id: selectedItem.id,
          claimant_id: user.id,
          claim_description: claimDescription.trim(),
          private_evidence: claimEvidence.trim() || null,
          status: "pending",
        })
        .select("id, item_id, status, created_at")
        .single();

      if (insertError) throw insertError;

      setClaims((previous) => [data as Claim, ...previous]);
      setSelectedItem(null);
      setShowClaimForm(false);
      setClaimDescription("");
      setClaimEvidence("");
      setFeedback("Your claim has been submitted successfully.");
      setActiveSection("My Claims");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Unable to submit your claim."
      );
    } finally {
      setClaimSubmitting(false);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    if (isPreviewMode) return;
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", user.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setNotifications((previous) =>
      previous.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );
  };

  const requestConversation = async (match: {
    lostItemId: string;
    foundItemId: string;
    otherUserId: string;
  }) => {
    if (isPreviewMode) return;
    const key = match.lostItemId + match.foundItemId;
    setRequestingConversation(key);
    setError("");
    setFeedback("");

    try {
      const { data: existing, error: existingError } = await supabase
        .from("conversations")
        .select(
          "id, lost_item_id, found_item_id, requester_id, recipient_id, status, created_at, updated_at"
        )
        .eq("lost_item_id", match.lostItemId)
        .eq("found_item_id", match.foundItemId)
        .maybeSingle();

      if (existingError) throw existingError;

      if (existing) {
        setConversations((previous) => [
          existing as Conversation,
          ...previous.filter((c) => c.id !== existing.id),
        ]);
        setMessages([]);
        setMessageLoading(true);
        setSelectedConversationId(existing.id);
        setFeedback("This conversation already exists.");
        return;
      }

      const { data, error: insertError } = await supabase
        .from("conversations")
        .insert({
          lost_item_id: match.lostItemId,
          found_item_id: match.foundItemId,
          requester_id: user.id,
          recipient_id: match.otherUserId,
          status: "pending",
        })
        .select(
          "id, lost_item_id, found_item_id, requester_id, recipient_id, status, created_at, updated_at"
        )
        .single();

      if (insertError) throw insertError;

      const newConversation = data as Conversation;
      setConversations((previous) => [newConversation, ...previous]);
      setMessages([]);
      setMessageLoading(true);
      setSelectedConversationId(newConversation.id);
      setFeedback("Conversation request sent.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send the conversation request."
      );
    } finally {
      setRequestingConversation(null);
    }
  };

  const updateConversationStatus = async (
    conversation: Conversation,
    status: "active" | "rejected" | "closed"
  ) => {
    if (isPreviewMode) return;
    setError("");
    setFeedback("");

    const { data, error: updateError } = await supabase
      .from("conversations")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", conversation.id)
      .select(
        "id, lost_item_id, found_item_id, requester_id, recipient_id, status, created_at, updated_at"
      )
      .single();

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setConversations((previous) =>
      previous.map((c) => (c.id === conversation.id ? (data as Conversation) : c))
    );
    setFeedback(
      status === "active"
        ? "Conversation accepted. You can now exchange messages."
        : status === "rejected"
          ? "Conversation request rejected."
          : "Conversation closed."
    );
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      isPreviewMode ||
      !selectedConversation ||
      selectedConversation.status !== "active" ||
      !messageText.trim()
    ) {
      return;
    }

    setSendingMessage(true);
    setError("");

    try {
      const { data, error: insertError } = await supabase
        .from("messages")
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: user.id,
          body: messageText.trim(),
        })
        .select(
          "id, conversation_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
        )
        .single();

      if (insertError) throw insertError;

      setMessages((previous) =>
        previous.some((m) => m.id === data.id)
          ? previous
          : [...previous, data as Message]
      );
      setMessageText("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send your message."
      );
    } finally {
      setSendingMessage(false);
    }
  };

  const sendItemVoiceNote = async (payload: {
    blob: Blob;
    durationSeconds: number;
    mimeType: string;
  }) => {
    if (
      isPreviewMode ||
      !selectedConversation ||
      selectedConversation.status !== "active"
    ) {
      return;
    }

    setSendingMessage(true);
    setError("");

    try {
      const { audioPath, mimeType } = await uploadVoiceNote({
        scope: "conversations",
        threadId: selectedConversation.id,
        senderId: user.id,
        blob: payload.blob,
        mimeType: payload.mimeType,
      });

      const { data, error: insertError } = await supabase
        .from("messages")
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: user.id,
          body: "Voice note",
          message_type: "voice",
          audio_path: audioPath,
          audio_duration_seconds: payload.durationSeconds,
          audio_mime_type: mimeType,
        })
        .select(
          "id, conversation_id, sender_id, body, message_type, audio_path, audio_duration_seconds, audio_mime_type, created_at, read_at"
        )
        .single();

      if (insertError) throw insertError;

      setMessages((previous) =>
        previous.some((m) => m.id === data.id)
          ? previous
          : [...previous, data as Message]
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send your voice note."
      );
      throw err;
    } finally {
      setSendingMessage(false);
    }
  };

  const renderReportForm = () => (
    <form className="student-form" onSubmit={submitReport}>
      <div className="student-form-heading">
        <div>
          <h3>Submit an item report</h3>
          <p>Provide accurate information to help locate the item.</p>
        </div>
      </div>

      <div className="student-choice-row">
        <button
          type="button"
          className={`student-choice ${reportType === "lost" ? "active" : ""}`}
          onClick={() => setReportType("lost")}
        >
          I lost an item
        </button>
        <button
          type="button"
          className={`student-choice ${reportType === "found" ? "active" : ""}`}
          onClick={() => setReportType("found")}
        >
          I found an item
        </button>
      </div>

      <div className="student-form-grid">
        <label className="student-form-field">
          Item name *
          <input
            value={reportTitle}
            onChange={(event) => setReportTitle(event.target.value)}
            placeholder="e.g. Black HP laptop"
            required
            disabled={isPreviewMode}
          />
        </label>

        <label className="student-form-field">
          Category *
          <select
            value={reportCategory}
            onChange={(event) => setReportCategory(event.target.value)}
            disabled={isPreviewMode}
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className="student-form-field">
          Location *
          <input
            value={reportLocation}
            onChange={(event) => setReportLocation(event.target.value)}
            placeholder="Where was it lost or found?"
            required
            disabled={isPreviewMode}
          />
        </label>

        <label className="student-form-field">
          Date
          <input
            type="date"
            value={incidentDate}
            onChange={(event) => setIncidentDate(event.target.value)}
            disabled={isPreviewMode}
          />
        </label>
      </div>

      <label className="student-form-field">
        Description *
        <textarea
          value={reportDescription}
          onChange={(event) => setReportDescription(event.target.value)}
          placeholder="Describe the item, including identifying features..."
          rows={4}
          required
          disabled={isPreviewMode}
        />
      </label>

      <label className="student-form-field">
        Item photograph (optional)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setReportImage(event.target.files?.[0] ?? null)}
          disabled={isPreviewMode}
        />
        <small>JPG, PNG or WEBP. Maximum size: 5 MB.</small>
      </label>

      {isPreviewMode && (
        <p className="student-feedback">
          Preview mode: report submissions are disabled.
        </p>
      )}

      <button
        className="student-primary-button"
        type="submit"
        disabled={isPreviewMode || reportSubmitting}
      >
        {reportSubmitting ? "Submitting..." : "Submit report"}
      </button>
    </form>
  );

  const renderOverview = () => (
    <>
      <div className="student-welcome">
        <div>
          <span className="student-eyebrow">STUDENT PORTAL</span>
          <h1>Welcome, {profile?.full_name?.split(" ")[0] || "Student"}</h1>
          <p>Browse the campus feed, track reports, and manage claims.</p>
        </div>
        <div className="student-date">{formatDate(new Date().toISOString())}</div>
      </div>

      <div className="student-quick-actions">
        <button
          className="student-primary-button"
          onClick={() => startTransition(() => setActiveSection("Browse"))}
        >
          Browse feed <span className="action-arrow">&rarr;</span>
        </button>
        <button
          className="student-secondary-button"
          onClick={() => startTransition(() => setActiveSection("My Reports"))}
        >
          My reports ({reports.length}) <span className="action-arrow">&rarr;</span>
        </button>
        <button
          className="student-secondary-button"
          onClick={() => startTransition(() => { setClaimStatusFilter("all"); setActiveSection("My Claims"); })}
        >
          My claims ({claims.length}) <span className="action-arrow">&rarr;</span>
        </button>
        <button
          className="student-secondary-button"
          onClick={() => startTransition(() => setActiveSection("Messages"))}
        >
          Messages <span className="action-arrow">&rarr;</span>
        </button>
      </div>

      <div className="student-stats-grid">
        <div className="student-stat-card"><strong>{reports.length}</strong><span>Reports</span></div>
        <div className="student-stat-card"><strong>{claims.length}</strong><span>Claims</span></div>
        <div className="student-stat-card"><strong>{recoveredCount}</strong><span>Resolved</span></div>
        <div className="student-stat-card"><strong>{unreadCount}</strong><span>Unread</span></div>
      </div>

      <section className="student-content-card">
        <div className="student-card-heading">
          <div>
            <h2>Recent found items</h2>
            <p>Latest published items across campus.</p>
          </div>
          <button
            className="student-text-button"
            onClick={() => startTransition(() => setActiveSection("Browse"))}
          >
            Open feed
          </button>
        </div>
        {foundItems.length === 0 ? (
          <div className="student-empty">
            <h3>No reports yet</h3>
            <p>Published reports appear here.</p>
          </div>
        ) : (
          <div className="student-record-list">
            {foundItems.slice(0, 5).map((item) => (
              <div className="student-record" key={item.id}>
                <div className="record-icon">F</div>
                <div className="record-main">
                  <strong>{item.title}</strong>
                  <span>{item.category} · {item.location} · {formatDate(item.created_at)}</span>
                </div>
                <span className="record-status status-published">
                  {claimedItemIds.has(item.id) ? "Claimed" : "Available"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );

  const renderBrowse = () => {
    const q = searchTerm.trim().toLowerCase();
    const items = foundItems.filter((it) => {
      const catOk = browseCategory === "All" || it.category === browseCategory;
      const qOk = !q || [it.title, it.category, it.location, it.description || ""].join(" ").toLowerCase().includes(q);
      return catOk && qOk;
    });
    return (
      <>
        <div className="student-welcome">
          <div>
            <span className="student-eyebrow">CAMPUS FEED</span>
            <h1>Browse Found Items</h1>
            <p>Filter published finds by category and claim without duplicates.</p>
          </div>
          <div className="student-date">{items.length} shown</div>
        </div>

        <div className="student-search-panel">
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by item, category, or location..."
            aria-label="Browse found items"
          />
        </div>

        <div className="student-quick-actions">
          {["All", ...categories.slice(0, 6)].map((c) => (
            <button
              key={c}
              type="button"
              className={browseCategory === c ? "student-primary-button" : "student-secondary-button"}
              onClick={() => setBrowseCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {foundLoading ? (
          <div className="student-loader">Loading feed...</div>
        ) : items.length === 0 ? (
          <div className="student-empty">
            <h3>No matching items</h3>
            <p>Try another keyword or category.</p>
          </div>
        ) : (
          <div className="student-found-grid">
            {items.map((item) => {
              const claimed = claimedItemIds.has(item.id);
              return (
                <article className="student-found-card" key={item.id}>
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.title} />
                  ) : (
                    <div className="student-found-placeholder">ITEM</div>
                  )}
                  <div className="student-found-content">
                    <span className="student-found-category">{item.category}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <span>Location: {item.location}</span>
                    <small>Reported {formatDate(item.created_at)}</small>
                    <button
                      type="button"
                      className="student-primary-button"
                      disabled={claimed}
                      onClick={() => {
                        setSelectedItem(item);
                        setShowClaimForm(true);
                        setFeedback("");
                      }}
                    >
                      {claimed ? "Already claimed" : "Claim this item"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </>
    );
  };


  const renderReports = () => (
    <>
      <div className="student-welcome">
        <div>
          <span className="student-eyebrow">YOUR ACTIVITY</span>
          <h1>My Reports</h1>
          <p>Submit and track items you have lost or found.</p>
        </div>
      </div>

      {renderReportForm()}

      <section className="student-content-card">
        <div className="student-card-heading">
          <h2>Report history</h2>
          <span className="student-count">{reports.length} reports</span>
        </div>

        {reports.length === 0 ? (
          <div className="student-empty">
            <h3>No reports found</h3>
            <p>Your report history will appear here.</p>
          </div>
        ) : (
          <div className="student-record-list">
            {reports.map((report) => (
              <div className="student-record" key={report.id}>
                <div className="record-icon">R</div>
                <div className="record-main">
                  <strong>{report.title}</strong>
                  <span>
                    {report.category} &middot; {report.report_type} &middot;{" "}
                    {formatDate(report.created_at)}
                  </span>
                  {report.location && <small>{report.location}</small>}
                </div>
                <span className={`record-status status-${report.status}`}>
                  {statusLabel(report.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );

  const renderClaims = () => {
    const rows = claims.map((c) => {
      const raw = (c.status || "pending").toLowerCase();
      return { c, bucket: raw === "declined" ? "rejected" : raw };
    });
    const shown = claimStatusFilter === "all" ? rows : rows.filter((r) => r.bucket === claimStatusFilter);
    const avail = filteredFoundItems.filter((i) => !claimedItemIds.has(i.id));

    return (
      <>
        <div className="student-welcome">
          <div>
            <span className="student-eyebrow">RECOVERY CENTRE</span>
            <h1>My Claims</h1>
            <p>Submitted claims with status filters and available items without duplicates.</p>
          </div>
          <div className="student-date">{claims.length} submitted · {avail.length} available</div>
        </div>

        <section className="student-content-card">
          <div className="student-card-heading">
            <div>
              <h2>Submitted claims</h2>
              <p>Filter by review status.</p>
            </div>
          </div>
          <div className="student-quick-actions">
            {(["all", "pending", "accepted", "rejected"] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={claimStatusFilter === st ? "student-primary-button" : "student-secondary-button"}
                onClick={() => setClaimStatusFilter(st)}
              >
                {st === "all" ? `All (${claims.length})` : statusLabel(st)}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div className="student-empty">
              <h3>No claims in filter</h3>
              <p>Switch status chips or claim an item below.</p>
            </div>
          ) : (
            <div className="student-record-list">
              {shown.map(({ c, bucket }) => {
                const m = foundItems.find((i) => i.id === c.item_id);
                return (
                  <div className="student-record" key={c.id}>
                    <div className="record-icon">C</div>
                    <div className="record-main">
                      <strong>{m?.title || `Item #${c.item_id.slice(0, 8)}`}</strong>
                      <span>{(c as { reason?: string; description?: string }).reason || (c as { description?: string }).description || "Ownership claim"} · {formatDate(c.created_at)}</span>
                    </div>
                    <span className={`record-status status-${bucket}`}>{statusLabel(bucket)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="student-content-card">
          <div className="student-card-heading">
            <div>
              <h2>Available to claim</h2>
              <p>Search found items ({filteredFoundItems.length - avail.length} already claimed).</p>
            </div>
          </div>
          <div className="student-search-panel">
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search found items..."
              aria-label="Search found items"
            />
          </div>
          {foundLoading ? (
            <div className="student-loader">Loading...</div>
          ) : filteredFoundItems.length === 0 ? (
            <div className="student-empty">
              <h3>No matches</h3>
              <p>Try another search.</p>
            </div>
          ) : (
            <div className="student-found-grid">
              {filteredFoundItems.map((item) => {
                const isClaimed = claimedItemIds.has(item.id);
                return (
                  <article className="student-found-card" key={item.id}>
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.title} />
                    ) : (
                      <div className="student-found-placeholder">ITEM</div>
                    )}
                    <div className="student-found-content">
                      <span className="student-found-category">{item.category}</span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      <span>Location: {item.location}</span>
                      <small>Reported {formatDate(item.created_at)}</small>
                      <button
                        type="button"
                        className="student-primary-button"
                        disabled={isClaimed}
                        onClick={() => {
                          setSelectedItem(item);
                          setShowClaimForm(true);
                          setFeedback("");
                        }}
                      >
                        {isClaimed ? "Already claimed" : "Claim this item"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {showClaimForm && selectedItem && (
          <div className="student-modal-backdrop">
            <form className="student-claim-panel" onSubmit={submitClaim}>
              <div className="student-card-heading">
                <div>
                  <h2>Claim item</h2>
                  <p>{selectedItem.title}</p>
                </div>
                <button
                  type="button"
                  className="student-text-button"
                  onClick={() => {
                    setShowClaimForm(false);
                    setSelectedItem(null);
                  }}
                >
                  Close
                </button>
              </div>
              <label className="student-form-field">
                Why does this item belong to you? *
                <textarea
                  rows={4}
                  value={claimDescription}
                  onChange={(e) => setClaimDescription(e.target.value)}
                  required
                  disabled={isPreviewMode}
                />
              </label>
              <button type="submit" className="student-primary-button" disabled={isPreviewMode || claimSubmitting}>
                {claimSubmitting ? "Submitting..." : "Submit claim"}
              </button>
            </form>
          </div>
        )}
      </>
    );
  };


  const renderMessages = () => {
    const getItem = (id: string) => itemMap.get(id);

    const getConversationTitle = (conversation: Conversation) => {
      const lostItem = getItem(conversation.lost_item_id);
      const foundItem = getItem(conversation.found_item_id);
      return lostItem?.title || foundItem?.title || "Item conversation";
    };

    const getConversationSubtitle = (conversation: Conversation) => {
      const lostItem = getItem(conversation.lost_item_id);
      const foundItem = getItem(conversation.found_item_id);
      return `${lostItem?.title || "Lost item"} &middot; ${foundItem?.title || "Found item"}`;
    };

    return (
      <>
        <div className="student-welcome">
          <div>
            <span className="student-eyebrow">STUDENT COMMUNICATION</span>
            <h1>Messages &amp; Community</h1>
            <p>
              Connect with students, manage friend requests and discuss possible
              lost-and-found matches.
            </p>
          </div>
        </div>

        <FriendshipHub user={user} isPreviewMode={isPreviewMode} targetUserId={pendingMessageUserId} targetTopic={pendingMessageTopic} onConsumeTargetUser={() => { setPendingMessageUserId(null); setPendingMessageTopic(null); }} />

        <section className="student-content-card student-chat-section">
          <div className="student-card-heading">
            <div>
              <h2>Possible item matches</h2>
              <p>
                Suggestions based on your published reports and other students'
                reports.
              </p>
            </div>
            <span className="student-count">
              {possibleMatches.length} suggestions
            </span>
          </div>

          {conversationLoading ? (
            <div className="student-loader">Checking possible matches...</div>
          ) : possibleMatches.length === 0 ? (
            <div className="student-empty">
              <h3>No possible matches found</h3>
              <p>
                When a published report resembles another student's report, it
                may appear here.
              </p>
            </div>
          ) : (
            <div className="student-match-grid">
              {possibleMatches.map((match) => {
                const matchKey = match.lostItemId + match.foundItemId;
                return (
                  <article className="student-match-card" key={matchKey}>
                    <div className="student-match-label">POSSIBLE MATCH</div>
                    <h3>{match.otherItem.title}</h3>
                    <p>{match.otherItem.description}</p>
                    <div className="student-match-details">
                      <span>
                        <strong>Category:</strong> {match.otherItem.category}
                      </span>
                      <span>
                        <strong>Location:</strong>{" "}
                        {match.otherItem.location || "Not provided"}
                      </span>
                      <span>
                        <strong>Report type:</strong> {match.otherItem.report_type}
                      </span>
                    </div>
                    <p className="student-match-disclaimer">
                      A suggested match is not proof of ownership. Verify
                      identifying details before arranging collection.
                    </p>
                    <button
                      type="button"
                      className="student-primary-button"
                      disabled={
                        isPreviewMode || requestingConversation === matchKey
                      }
                      onClick={() =>
                        void requestConversation({
                          lostItemId: match.lostItemId,
                          foundItemId: match.foundItemId,
                          otherUserId: match.otherItem.user_id,
                        })
                      }
                    >
                      {requestingConversation === matchKey
                        ? "Sending request..."
                        : "Request item conversation"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="student-content-card student-chat-section">
          <div className="student-card-heading">
            <div>
              <h2>Item conversations</h2>
              <p>Existing conversations connected to specific reports.</p>
            </div>
            <span className="student-count">
              {conversations.length} conversations
            </span>
          </div>

          {conversations.length === 0 ? (
            <div className="student-empty">
              <h3>No item conversations yet</h3>
              <p>Request a conversation from a possible item match.</p>
            </div>
          ) : (
            <div className="student-conversation-layout">
              <div className="student-conversation-list">
                {conversations.map((conversation) => (
                  <button
                    type="button"
                    className={`student-conversation-item ${
                      selectedConversationId === conversation.id ? "active" : ""
                    }`}
                    key={conversation.id}
                    onClick={() => {
                      setMessages([]);
                      setMessageLoading(true);
                      setSelectedConversationId(conversation.id);
                    }}
                  >
                    <span className="student-chat-avatar">M</span>
                    <span className="student-conversation-info">
                      <strong>{getConversationTitle(conversation)}</strong>
                      <small>{getConversationSubtitle(conversation)}</small>
                      <span
                        className={`student-chat-status status-${conversation.status}`}
                      >
                        {statusLabel(conversation.status)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="student-chat-window">
                {!selectedConversation ? (
                  <div className="student-chat-placeholder">
                    <h3>Select a conversation</h3>
                    <p>Your private messages will appear here.</p>
                  </div>
                ) : (
                  <>
                    <div className="student-chat-header">
                      <div>
                        <strong>{getConversationTitle(selectedConversation)}</strong>
                        <small>
                          {getConversationSubtitle(selectedConversation)}
                        </small>
                      </div>
                      <span
                        className={`student-chat-status status-${selectedConversation.status}`}
                      >
                        {statusLabel(selectedConversation.status)}
                      </span>
                    </div>

                    <div className="student-chat-context">
                      <span>
                        Other participant:{" "}
                        {selectedConversation.requester_id === user.id
                          ? "Item owner"
                          : "Requesting student"}
                      </span>
                      <span>
                        This conversation is private to its participants.
                      </span>
                    </div>

                    {selectedConversation.status === "pending" && (
                      <div className="student-request-panel">
                        {selectedConversation.recipient_id === user.id ? (
                          <>
                            <strong>Conversation request received</strong>
                            <p>
                              Another student wants to discuss a possible match
                              with you.
                            </p>
                            <div className="student-request-actions">
                              <button
                                type="button"
                                className="student-primary-button"
                                disabled={isPreviewMode}
                                onClick={() =>
                                  void updateConversationStatus(
                                    selectedConversation,
                                    "active"
                                  )
                                }
                              >
                                Accept request
                              </button>
                              <button
                                type="button"
                                className="student-secondary-button"
                                disabled={isPreviewMode}
                                onClick={() =>
                                  void updateConversationStatus(
                                    selectedConversation,
                                    "rejected"
                                  )
                                }
                              >
                                Reject
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <strong>Request sent</strong>
                            <p>
                              Waiting for the other student to accept your
                              conversation request.
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    {selectedConversation.status === "rejected" && (
                      <div className="student-chat-notice">
                        This conversation request was rejected.
                      </div>
                    )}

                    {selectedConversation.status === "closed" && (
                      <div className="student-chat-notice">
                        This conversation has been closed.
                      </div>
                    )}

                    <div className="student-chat-messages">
                      {messageLoading ? (
                        <div className="student-loader">Loading messages...</div>
                      ) : messages.length === 0 ? (
                        <div className="student-chat-placeholder">
                          <h3>No messages yet</h3>
                          <p>
                            Once the request is accepted, you can start chatting
                            here.
                          </p>
                        </div>
                      ) : (
                        messages.map((message) => (
                          <div
                            key={message.id}
                            className={`student-chat-bubble ${
                              message.sender_id === user.id ? "sent" : "received"
                            }`}
                          >
                            {message.message_type === "voice" &&
                            message.audio_path ? (
                              <VoiceNotePlayer
                                audioPath={message.audio_path}
                                durationSeconds={message.audio_duration_seconds}
                              />
                            ) : (
                              <p>{message.body}</p>
                            )}
                            <small>{formatTime(message.created_at)}</small>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedConversation.status === "active" && (
                      <>
                        <form
                          className="student-chat-compose"
                          onSubmit={sendMessage}
                        >
                          <textarea
                            value={messageText}
                            onChange={(event) =>
                              setMessageText(event.target.value)
                            }
                            placeholder="Write a message..."
                            rows={2}
                            maxLength={4000}
                            disabled={isPreviewMode || sendingMessage}
                          />
                          <button
                            type="submit"
                            className="student-primary-button"
                            disabled={
                              isPreviewMode ||
                              sendingMessage ||
                              !messageText.trim()
                            }
                          >
                            {sendingMessage ? "Sending..." : "Send"}
                          </button>
                        </form>
                        <VoiceNoteRecorder
                          disabled={sendingMessage}
                          isPreviewMode={isPreviewMode}
                          onSendVoiceNote={sendItemVoiceNote}
                          onPreviewBlocked={(msg) => setError(msg)}
                        />
                        <button
                          type="button"
                          className="student-close-conversation"
                          disabled={isPreviewMode}
                          onClick={() =>
                            void updateConversationStatus(
                              selectedConversation,
                              "closed"
                            )
                          }
                        >
                          Close conversation
                        </button>
                      </>
                    )}

                    {isPreviewMode && (
                      <p className="student-feedback">
                        Preview mode: messaging actions are disabled.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </>
    );
  };

  const renderNotifications = () => (
    <>
      <div className="student-welcome">
        <div>
          <span className="student-eyebrow">UPDATES</span>
          <h1>Notifications</h1>
          <p>Updates about your reports and claims.</p>
        </div>
      </div>

      <section className="student-content-card">
        {notifications.length === 0 ? (
          <div className="student-empty">
            <h3>No notifications</h3>
            <p>New updates will appear here.</p>
          </div>
        ) : (
          <div className="student-record-list">
            {notifications.map((notification) => (
              <div
                className={`student-record ${
                  notification.is_read ? "" : "notification-unread"
                }`}
                key={notification.id}
              >
                <div className="record-icon">N</div>
                <div className="record-main">
                  <strong>{notification.title}</strong>
                  <span>{notification.message}</span>
                  <small>{formatDate(notification.created_at)}</small>
                </div>
                {!notification.is_read && (
                  <button
                    type="button"
                    className="student-text-button"
                    onClick={() => void markNotificationRead(notification.id)}
                    disabled={isPreviewMode}
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );

  const renderProfile = () => (
    <>
      <div className="student-welcome">
        <div>
          <span className="student-eyebrow">ACCOUNT</span>
          <h1>My Profile</h1>
          <p>Your student account information.</p>
        </div>
      </div>

      <section className="student-content-card student-profile">
        <div className="student-profile-avatar">
          {(profile?.full_name || user.email || "S").charAt(0).toUpperCase()}
        </div>
        <h2>{profile?.full_name || "Student"}</h2>
        <p>{profile?.email || user.email}</p>

        <div className="student-profile-grid">
          <div>
            <span>Full name</span>
            <strong>{profile?.full_name || "Not provided"}</strong>
          </div>
          <div>
            <span>Email address</span>
            <strong>{profile?.email || user.email || "Not provided"}</strong>
          </div>
          <div>
            <span>Matric number</span>
            <strong>{profile?.matric_number || "Not provided"}</strong>
          </div>
          <div>
            <span>Department</span>
            <strong>{profile?.department || "Not provided"}</strong>
          </div>
        </div>
      </section>
    </>
  );

  return (
    <div className={`student-dashboard ${drawerOpen ? "drawer-open" : ""}`}>
      
      <div
        className="student-sidebar-backdrop"
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      <aside className="student-sidebar" aria-label="Student navigation">
        <div className="student-sidebar-top">
          <div className="student-brand">
            <div className="student-brand-icon">S</div>
            <div>
              <strong>SUMAS</strong>
              <span>Lost &amp; Found</span>
            </div>
          </div>

          <button
            type="button"
            className="student-drawer-close"
            aria-label="Close navigation menu"
            onClick={() => setDrawerOpen(false)}
          >
            &times;
          </button>
        </div>

        <span className="sidebar-label">STUDENT MENU</span>

        <nav className="student-navigation">
          {sections.map((section) => (
            <button
              type="button"
              key={section}
              className={`student-nav-item ${
                activeSection === section ? "active" : ""
              }`}
              onClick={() => {
                setActiveSection(section);
                setDrawerOpen(false);
                setFeedback("");
                setError("");
              }}
            >
              <span>{section}</span>
              {section === "Notifications" && unreadCount > 0 && (
                <span className="notification-badge">{unreadCount}</span>
              )}
              {section === "Messages" &&
                conversations.some(
                  (c) => c.status === "pending" && c.recipient_id === user.id
                ) && <span className="notification-badge">!</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="student-home-button"
            onClick={() => {
              setDrawerOpen(false);
              onViewHome();
            }}
          >
&larr; Public homepage
          </button>

          <div className="sidebar-user">
            <div className="sidebar-avatar">
              {(profile?.full_name || user.email || "S")
                .charAt(0)
                .toUpperCase()}
            </div>
            <div>
              <strong>{profile?.full_name || "Student account"}</strong>
              <span>{user.email}</span>
            </div>
          </div>

          <button
            type="button"
            className="student-logout"
            onClick={() => {
              setDrawerOpen(false);
              onSignOut();
            }}
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="student-main">
        {isPreviewMode && (
          <div className="student-preview-banner" role="region" aria-label="Student preview notice">
            <div className="student-preview-copy">
              <strong>Student Preview Mode</strong>
              <span>
                Viewing as a student. Submissions and messaging are disabled.
              </span>
            </div>
            <button
              type="button"
              className="student-preview-return"
              onClick={onReturnToAdmin}
            >
&larr; Return to Admin
            </button>
          </div>
        )}

        <header className="student-topbar">
          <div className="student-topbar-left">
            <button
              type="button"
              className="student-menu-toggle"
              aria-label="Toggle navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              Menu
            </button>
            <span className="online-dot" />
            <span>Student Portal</span>
          </div>
          <div className="student-topbar-user">
            {profile?.full_name || user.email}
          </div>
        </header>

        <main className="student-page-content">
          {loading ? (
            <div className="student-loading">Loading your dashboard...</div>
          ) : (
            <>
              {error && <div className="student-error">{error}</div>}
              {feedback && <div className="student-feedback">{feedback}</div>}
              <div key={activeSection} className="student-section-enter">

              {activeSection === "Overview" && renderOverview()}
              {activeSection === "Browse" && renderBrowse()}
              {activeSection === "My Reports" && renderReports()}
              {activeSection === "My Claims" && renderClaims()}
              {activeSection === "Messages" && renderMessages()}
              {activeSection === "Notifications" && renderNotifications()}
              {activeSection === "My Profile" && renderProfile()}
              </div>
            </>
          )}

          <footer className="student-dashboard-footer">
            SUMAS Lost &amp; Found &middot; Student Portal
          </footer>
        </main>
      </div>
    </div>
  );
}

export default StudentDashboard;