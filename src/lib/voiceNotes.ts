import { supabase } from "./supabaseClient";

export type VoiceScope = "direct" | "conversations";

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function extensionForMime(mime: string): string {
  if (mime.includes("mp4") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  return "webm";
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export async function uploadVoiceNote(params: {
  scope: VoiceScope;
  threadId: string;
  senderId: string;
  blob: Blob;
  mimeType: string;
}): Promise<{ audioPath: string; mimeType: string }> {
  const ext = extensionForMime(params.mimeType || params.blob.type);
  const fileId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Matches RLS layout: voice-notes/{scope}/{senderId}/{threadId}/{uuid}.{ext}
  const audioPath = `${params.scope}/${params.senderId}/${params.threadId}/${fileId}.${ext}`;
  const normalizedMime = params.mimeType || params.blob.type || "audio/webm";

  const { error } = await supabase.storage
    .from("voice-notes")
    .upload(audioPath, params.blob, {
      contentType: normalizedMime,
      upsert: false,
    });

  if (error) throw error;
  return { audioPath, mimeType: normalizedMime };
}

export async function getVoiceSignedUrl(audioPath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("voice-notes")
    .createSignedUrl(audioPath, 300);

  if (error || !data?.signedUrl) {
    throw error ?? new Error("Unable to create voice note playback URL.");
  }
  return data.signedUrl;
}
