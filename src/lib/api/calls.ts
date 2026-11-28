"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { chatsApi } from "./chats";
import { api } from "./client";
import { PLACEHOLDER_PHOTO } from "./profile";
import { getQueryClient } from "./query-client";
import { qk } from "./query-keys";
import { realtime } from "./realtime";

/* ---------- Types (API guide → "Voice and video calls") ---------- */

export type CallType = "voice" | "video";
export type CallStatus = "ringing" | "active" | "ended" | "declined" | "missed";

export type CallDto = {
  id: string;
  matchId: string;
  type: CallType;
  status: CallStatus;
  answeredAt?: string | null;
  durationSeconds?: number | null;
  [k: string]: unknown;
};

type IceServer = { urls: string | string[]; username?: string; credential?: string };
type SignalType = "offer" | "answer" | "ice-candidate" | "media-state";
type Signal = { callId: string; fromUserId: string; type: SignalType; payload: string };

/* ---------- Endpoints ---------- */

export const callsApi = {
  iceServers: () =>
    api.get<IceServer[]>("/calls/ice-servers", { silent: true }),
  start: (matchId: string, type: CallType) =>
    api.post<CallDto>(`/chats/${matchId}/calls`, { type }),
  get: (id: string) => api.get<CallDto>(`/calls/${id}`, { silent: true }),
  accept: (id: string) => api.put<CallDto>(`/calls/${id}/accept`, {}),
  decline: (id: string) =>
    api.put<CallDto>(`/calls/${id}/decline`, {}, { silent: true }),
  /** Safe to repeat */
  end: (id: string) =>
    api.put<CallDto>(`/calls/${id}/end`, {}, { silent: true }),
};

/* ---------- Call state (one call at a time) ---------- */

export type CallPhase =
  | "calling" // starting (before the server answers)
  | "incoming" // someone is calling me
  | "ringing" // my call is ringing on their side
  | "connecting" // accepted, media negotiating
  | "connected"
  | "ended";

export type Peer = { firstName: string; avatar: string };

export type CallState = {
  callId: string | null;
  matchId: string;
  role: "caller" | "callee";
  type: CallType;
  phase: CallPhase;
  peer: Peer;
  /** Local time the call connected (drives the timer) */
  connectedAt: number | null;
  endLabel: string;
  local: MediaStream | null;
  remote: MediaStream | null;
  muted: boolean;
  camOff: boolean;
  camError: boolean;
  facing: "user" | "environment";
  remoteCamOff: boolean;
};

/** Ended calls shown in the thread for this session (no call-history API) */
export type CallLogEntry = {
  id: string;
  matchId: string;
  type: CallType;
  duration: number;
  missed: boolean;
  createdAt: string;
};

let state: CallState | null = null;
let logs: CallLogEntry[] = [];
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());
const set = (patch: Partial<CallState>) => {
  if (!state) return;
  state = { ...state, ...patch };
  notify();
};

let pc: RTCPeerConnection | null = null;
let pendingIce: RTCIceCandidateInit[] = [];

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export const useCall = () =>
  useSyncExternalStore(subscribe, () => state, () => null);

export const useCallLogs = () =>
  useSyncExternalStore(subscribe, () => logs, () => logs);

/* ---------- Media + WebRTC ---------- */

async function getMedia(type: CallType, facing: "user" | "environment") {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === "video" ? { facingMode: facing } : false,
    });
  } catch {
    // Camera refused/unavailable → fall back to audio only
    if (type === "video") {
      set({ camError: true });
      return navigator.mediaDevices.getUserMedia({ audio: true });
    }
    throw new Error("Allow microphone access to make calls.");
  }
}

async function iceServers(): Promise<RTCIceServer[]> {
  try {
    const list = await getQueryClient().fetchQuery({
      queryKey: qk.calls.iceServers,
      queryFn: callsApi.iceServers,
      staleTime: 60 * 60_000,
    });
    return (list ?? []).map((s) => ({
      urls: s.urls,
      username: s.username,
      credential: s.credential,
    }));
  } catch {
    return [{ urls: "stun:stun.l.google.com:19302" }];
  }
}

function signal(type: SignalType, payload: unknown) {
  const id = state?.callId;
  if (!id) return;
  realtime
    .invoke("SendCallSignal", id, type, JSON.stringify(payload))
    .catch(() => {});
}

async function createPeer() {
  const conn = new RTCPeerConnection({ iceServers: await iceServers() });
  pc = conn;
  pendingIce = [];
  state?.local?.getTracks().forEach((t) => conn.addTrack(t, state!.local!));
  conn.onicecandidate = (e) => e.candidate && signal("ice-candidate", e.candidate);
  conn.ontrack = (e) => {
    const remote = state?.remote ?? new MediaStream();
    if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track);
    // New object so subscribers re-render with the new track
    set({ remote: new MediaStream(remote.getTracks()) });
  };
  conn.onconnectionstatechange = () => {
    if (conn.connectionState === "connected" && state?.phase !== "connected")
      set({ phase: "connected", connectedAt: state?.connectedAt ?? Date.now() });
    if (conn.connectionState === "failed") {
      toast.error("The call connection dropped.");
      hangUp();
    }
  };
  return conn;
}

async function sendOffer() {
  if (!pc) return;
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  signal("offer", offer);
}

async function flushIce() {
  if (!pc?.remoteDescription) return;
  for (const c of pendingIce) await pc.addIceCandidate(c).catch(() => {});
  pendingIce = [];
}

async function onSignal(s: Signal) {
  if (!state || s.callId !== state.callId) return;
  const data = JSON.parse(s.payload || "null");
  if (s.type === "media-state") {
    set({ remoteCamOff: !!data?.camOff });
    return;
  }
  const conn = pc ?? (await createPeer());
  if (s.type === "offer") {
    await conn.setRemoteDescription(data);
    await flushIce();
    const answer = await conn.createAnswer();
    await conn.setLocalDescription(answer);
    signal("answer", answer);
  } else if (s.type === "answer") {
    await conn.setRemoteDescription(data);
    await flushIce();
  } else if (s.type === "ice-candidate" && data) {
    if (conn.remoteDescription) await conn.addIceCandidate(data).catch(() => {});
    else pendingIce.push(data);
  }
}

/* ---------- Lifecycle ---------- */

const END_LABEL: Record<string, string> = {
  declined: "Call declined",
  missed: "No answer",
  ended: "Call ended",
};

function finish(status: CallStatus | "failed" = "ended") {
  if (!state || state.phase === "ended") return;
  const s = state;
  s.local?.getTracks().forEach((t) => t.stop());
  pc?.close();
  pc = null;
  pendingIce = [];
  const duration = s.connectedAt
    ? Math.round((Date.now() - s.connectedAt) / 1000)
    : 0;
  set({ phase: "ended", endLabel: END_LABEL[status] ?? "Call ended" });
  logs = [
    ...logs,
    {
      id: crypto.randomUUID(),
      matchId: s.matchId,
      type: s.type,
      duration,
      missed: !s.connectedAt,
      createdAt: new Date().toISOString(),
    },
  ];
  setTimeout(() => {
    state = null;
    notify();
  }, 900);
}

function onUpdated(c: CallDto) {
  if (!state || c.id !== state.callId) return;
  if (c.status === "active") {
    if (state.phase === "ringing") {
      set({ phase: "connecting" });
      // Caller makes the offer once the callee has accepted
      if (state.role === "caller")
        createPeer().then(sendOffer).catch(() => hangUp());
    }
  } else if (c.status !== "ringing") {
    finish(c.status);
  }
}

async function onIncoming(c: CallDto) {
  // Already on a call – the server reports "busy" to the caller
  if (state) return;
  state = {
    callId: c.id,
    matchId: c.matchId,
    role: "callee",
    type: c.type,
    phase: "incoming",
    peer: { firstName: "Incoming call", avatar: PLACEHOLDER_PHOTO },
    connectedAt: null,
    endLabel: "",
    local: null,
    remote: null,
    muted: false,
    camOff: false,
    camError: false,
    facing: "user",
    remoteCamOff: false,
  };
  notify();
  // Who's calling (the call payload only carries the match)
  const chat = await chatsApi.get(c.matchId).catch(() => null);
  if (chat && state?.callId === c.id)
    set({
      peer: {
        firstName: chat.firstName,
        avatar: chat.primaryPhotoUrl ?? PLACEHOLDER_PHOTO,
      },
    });
}

realtime.on("callIncoming", onIncoming);
realtime.on("callUpdated", onUpdated);
realtime.on("callSignal", (s: Signal) => {
  onSignal(s).catch((e) => console.error("[call] signal failed", e));
});

/* ---------- Actions (used by the call screen / chat header) ---------- */

export async function startCall(matchId: string, type: CallType, peer: Peer) {
  if (state) return;
  state = {
    callId: null,
    matchId,
    role: "caller",
    type,
    phase: "calling",
    peer,
    connectedAt: null,
    endLabel: "",
    local: null,
    remote: null,
    muted: false,
    camOff: false,
    camError: false,
    facing: "user",
    remoteCamOff: false,
  };
  notify();
  try {
    const local = await getMedia(type, "user");
    if (!state) return local.getTracks().forEach((t) => t.stop());
    set({ local });
    const call = await callsApi.start(matchId, type);
    if (!state) {
      callsApi.end(call.id).catch(() => {});
      return;
    }
    set({ callId: call.id, phase: call.status === "active" ? "connecting" : "ringing" });
    if (call.status !== "ringing") onUpdated(call);
  } catch (e) {
    // API errors (e.g. 409 callee_busy) are already toasted
    if (e instanceof Error && !("status" in e)) toast.error(e.message);
    state?.local?.getTracks().forEach((t) => t.stop());
    state = null;
    notify();
  }
}

export async function acceptCall() {
  if (!state || state.phase !== "incoming" || !state.callId) return;
  const id = state.callId;
  set({ phase: "connecting" });
  try {
    const local = await getMedia(state.type, state.facing);
    set({ local });
    await createPeer();
    await callsApi.accept(id);
  } catch (e) {
    if (e instanceof Error && !("status" in e)) toast.error(e.message);
    callsApi.decline(id).catch(() => {});
    finish("ended");
  }
}

export function declineCall() {
  if (state?.callId) callsApi.decline(state.callId).catch(() => {});
  finish("declined");
}

export function hangUp() {
  if (state?.callId) callsApi.end(state.callId).catch(() => {});
  finish("ended");
}

export function toggleMute() {
  if (!state) return;
  const muted = !state.muted;
  state.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  set({ muted });
}

export async function toggleCamera() {
  if (!state) return;
  // Voice call → switch to video: add a camera track and renegotiate
  if (state.type === "voice" || !state.local?.getVideoTracks().length) {
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: state.facing },
      });
      const track = cam.getVideoTracks()[0];
      const local = new MediaStream([
        ...(state.local?.getTracks() ?? []),
        track,
      ]);
      pc?.addTrack(track, local);
      set({ local, type: "video", camOff: false, camError: false });
      signal("media-state", { camOff: false });
      if (pc) await sendOffer();
    } catch {
      set({ camError: true });
    }
    return;
  }
  const camOff = !state.camOff;
  state.local.getVideoTracks().forEach((t) => (t.enabled = !camOff));
  set({ camOff });
  signal("media-state", { camOff });
}

export async function flipCamera() {
  if (!state?.local) return;
  const facing = state.facing === "user" ? "environment" : "user";
  try {
    const cam = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing },
    });
    const track = cam.getVideoTracks()[0];
    const old = state.local.getVideoTracks()[0];
    await pc
      ?.getSenders()
      .find((s) => s.track?.kind === "video")
      ?.replaceTrack(track);
    old?.stop();
    const local = new MediaStream([
      ...state.local.getAudioTracks(),
      track,
    ]);
    set({ local, facing });
  } catch {}
}
