import { useEffect, useRef, useState } from "react";
import {
  formatDuration,
  getSupportedAudioMimeType,
  getVoiceSignedUrl,
} from "../lib/voiceNotes";

export function VoiceNoteRecorder({
  disabled,
  isPreviewMode,
  onSendVoiceNote,
  onPreviewBlocked,
}: {
  disabled?: boolean;
  isPreviewMode: boolean;
  onSendVoiceNote: (payload: {
    blob: Blob;
    durationSeconds: number;
    mimeType: string;
  }) => Promise<void>;
  onPreviewBlocked?: (msg: string) => void;
}) {
  const [isSupported, setIsSupported] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [draftBlob, setDraftBlob] = useState<Blob | null>(null);
  const [draftUrl, setDraftUrl] = useState<string | null>(null);
  const [draftMime, setDraftMime] = useState("audio/webm");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    setIsSupported(ok);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (draftUrl) URL.revokeObjectURL(draftUrl);
    };
  }, [draftUrl]);

  const clearDraft = () => {
    if (draftUrl) URL.revokeObjectURL(draftUrl);
    setDraftUrl(null);
    setDraftBlob(null);
    setElapsed(0);
    elapsedRef.current = 0;
    setError("");
  };

  const startRecording = async () => {
    setError("");
    if (isPreviewMode) {
      onPreviewBlocked?.("Preview mode: voice recording is disabled.");
      return;
    }
    if (!isSupported) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      clearDraft();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const resolvedMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        if (blob.size > 0) {
          setDraftMime(resolvedMime);
          setDraftBlob(blob);
          setDraftUrl(URL.createObjectURL(blob));
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsed(elapsedRef.current);
      }, 1000);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleSend = async () => {
    if (!draftBlob || sending) return;
    if (isPreviewMode) {
      onPreviewBlocked?.("Preview mode: sending voice notes is disabled.");
      return;
    }

    setSending(true);
    setError("");
    try {
      await onSendVoiceNote({
        blob: draftBlob,
        durationSeconds: Math.max(1, elapsedRef.current),
        mimeType: draftMime,
      });
      clearDraft();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload voice note."
      );
    } finally {
      setSending(false);
    }
  };

  if (!isSupported) {
    return <small className="voice-unsupported">Voice notes unsupported</small>;
  }

  if (draftBlob && draftUrl) {
    return (
      <div className="voice-draft-bar">
        <audio controls preload="metadata" src={draftUrl} />
        <span className="voice-duration">{formatDuration(elapsed)}</span>
        <button
          type="button"
          className="student-secondary-button"
          onClick={clearDraft}
          disabled={sending}
        >
          Cancel
        </button>
        <button
          type="button"
          className="student-primary-button"
          onClick={() => void handleSend()}
          disabled={disabled || sending || isPreviewMode}
        >
          {sending ? "Uploading..." : "Send Voice"}
        </button>
        {error && <small className="student-error">{error}</small>}
      </div>
    );
  }

  if (isRecording) {
    return (
      <div className="voice-recording-bar">
        <span className="voice-dot" aria-hidden="true" />
        <span>{formatDuration(elapsed)}</span>
        <button
          type="button"
          className="student-secondary-button"
          onClick={() => {
            chunksRef.current = [];
            stopRecording();
            clearDraft();
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          className="student-primary-button"
          onClick={stopRecording}
        >
          Stop
        </button>
      </div>
    );
  }

  return (
    <div className="voice-trigger-wrap">
      <button
        type="button"
        className="student-secondary-button voice-record-btn"
        disabled={disabled || isPreviewMode}
        onClick={() => void startRecording()}
        aria-label="Record voice note"
      >
        🎤 Voice
      </button>
      {error && <small className="student-error">{error}</small>}
    </div>
  );
}

export function VoiceNotePlayer({
  audioPath,
  durationSeconds,
}: {
  audioPath: string;
  durationSeconds?: number | null;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAudio = async () => {
    if (signedUrl || loading) return;
    setLoading(true);
    setError("");
    try {
      const url = await getVoiceSignedUrl(audioPath);
      setSignedUrl(url);
    } catch {
      setError("Unable to load voice note.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="voice-player">
      {!signedUrl ? (
        <button
          type="button"
          className="student-secondary-button"
          onClick={() => void loadAudio()}
          disabled={loading}
        >
          {loading ? "Loading..." : `▶ Voice note (${formatDuration(durationSeconds)})`}
        </button>
      ) : (
        <>
          <audio controls preload="metadata" src={signedUrl} />
          <small className="voice-duration">{formatDuration(durationSeconds)}</small>
        </>
      )}
      {error && <small className="student-error">{error}</small>}
    </div>
  );
}
