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

/**
 * Call diagnostics ("[call] …" lines). Silent on the live site unless turned
 * on in the browser console with:
 *   localStorage.setItem("afterfive:debug-calls", "1")   (then reload)
 * Always on while developing locally.
 */
const debugOn = () => {
  if (process.env.NODE_ENV !== "production") return true;
  try {
    return localStorage.getItem("afterfive:debug-calls") === "1";
  } catch {
    return false;
  }
};
const debug = {
  info: (...args: unknown[]) => debugOn() && console.info(...args),
  warn: (...args: unknown[]) => debugOn() && console.warn(...args),
};

/* ---------- Endpoints ---------- */

export const callsApi = {
  iceServers: () =>
    api.get<IceServer[]>("/calls/ice-servers", { silent: true }),
  start: (matchId: string, type: CallType) =>
    api.post<CallDto>(`/chats/${matchId}/calls`, { type }, { silent: true }),
  get: (id: string) => api.get<CallDto>(`/calls/${id}`, { silent: true }),
  accept: (id: string) =>
    api.put<CallDto>(`/calls/${id}/accept`, {}, { silent: true }),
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
/** Our offer/answer has gone out → later candidates are sent one by one */
let descriptionSent = false;
/** One ICE restart per call before giving up */
let restarted = false;
let failTimer: ReturnType<typeof setTimeout> | undefined;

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

/** Public STUN, always added so calls work even if the API list is empty */
const PUBLIC_STUN: RTCIceServer = {
  urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"],
};

/** The response shape isn't documented: accept a list or { iceServers } */
function toIceServers(raw: unknown): RTCIceServer[] {
  const r = raw as { iceServers?: unknown; servers?: unknown } | null;
  const list = Array.isArray(raw) ? raw : (r?.iceServers ?? r?.servers);
  if (!Array.isArray(list)) return [];
  return list.flatMap((x: Record<string, unknown>) => {
    const urls = (x?.urls ?? x?.url ?? x?.uris) as string | string[] | undefined;
    if (!urls || (Array.isArray(urls) && !urls.length)) return [];
    const credential = (x.credential ?? x.password) as string | undefined;
    return [
      {
        urls,
        ...(x.username ? { username: x.username as string } : {}),
        ...(credential ? { credential } : {}),
      },
    ];
  });
}

async function iceServers(): Promise<RTCIceServer[]> {
  let servers: RTCIceServer[] = [];
  try {
    servers = toIceServers(
      await getQueryClient().fetchQuery({
        queryKey: qk.calls.iceServers,
        queryFn: callsApi.iceServers,
        staleTime: 60 * 60_000,
      }),
    );
  } catch {}
  const urls = servers.flatMap((s) => [s.urls].flat());
  // No credentials in the log – just what kind of servers we got
  debug.info(
    `[call] ICE servers from API: ${urls.filter((u) => u.startsWith("stun")).length} STUN, ` +
      `${urls.filter((u) => u.startsWith("turn")).length} TURN`,
  );
  if (!urls.some((u) => u.startsWith("turn")))
    debug.warn(
      "[call] No TURN server – calls between different networks (e.g. mobile data) may not connect.",
    );
  return [...servers, PUBLIC_STUN];
}

/** Payloads we sent – ignored if the server echoes them back to us */
const sent = new Set<string>();

/** "2 host, 1 srflx, 1 relay" – which kinds of network routes an SDP offers */
function routes(sdp: string | undefined) {
  const n = (t: string) => (sdp?.match(new RegExp(`typ ${t}`, "g")) ?? []).length;
  return `${n("host")} host, ${n("srflx")} srflx, ${n("relay")} relay`;
}

function signal(type: SignalType, payload: unknown) {
  const id = state?.callId;
  if (!id) return;
  const json = JSON.stringify(payload);
  sent.add(json);
  const sdp = (payload as { sdp?: string })?.sdp;
  debug.info(`[call] → ${type}`, sdp ? `(${routes(sdp)})` : "");
  if (json.length > 16_000)
    debug.warn(`[call] ${type} is ${json.length} chars (limit 16 KB)`);
  realtime
    .invoke("SendCallSignal", id, type, json)
    .catch((e) => debug.warn(`[call] couldn't send ${type}`, e));
}

/** Wait (briefly) until the browser has found its network candidates */
function gathered(conn: RTCPeerConnection, ms = 3000) {
  if (conn.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(t);
      conn.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => conn.iceGatheringState === "complete" && done();
    const t = setTimeout(done, ms);
    conn.addEventListener("icegatheringstatechange", check);
  });
}

/**
 * Send our offer/answer with the candidates already inside it, instead of
 * one hub message per candidate (fewer messages to lose or rate-limit).
 */
async function sendDescription(conn: RTCPeerConnection, type: "offer" | "answer") {
  await gathered(conn);
  if (pc !== conn || !conn.localDescription) return;
  descriptionSent = true;
  signal(type, conn.localDescription);
}

/** Connection failed: the caller retries once with fresh routes, then give up */
function recover(conn: RTCPeerConnection) {
  if (state?.role === "caller" && !restarted) {
    restarted = true;
    debug.info("[call] connection failed – restarting ICE");
    sendOffer({ iceRestart: true }).catch(() => {});
  }
  clearTimeout(failTimer);
  failTimer = setTimeout(() => {
    if (pc !== conn || conn.connectionState === "connected") return;
    toast.error("Couldn’t connect the call. Check your connection and try again.");
    hangUp();
  }, 15_000);
}

async function createPeer() {
  const conn = new RTCPeerConnection({ iceServers: await iceServers() });
  pc = conn;
  pendingIce = [];
  descriptionSent = false;
  restarted = false;
  clearTimeout(failTimer);
  state?.local?.getTracks().forEach((t) => conn.addTrack(t, state!.local!));
  // Candidates found before the offer/answer goes out travel inside it
  conn.onicecandidate = (e) => {
    if (e.candidate && descriptionSent) signal("ice-candidate", e.candidate);
  };
  conn.ontrack = (e) => {
    const remote = state?.remote ?? new MediaStream();
    if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track);
    // New object so subscribers re-render with the new track
    set({ remote: new MediaStream(remote.getTracks()) });
  };
  conn.oniceconnectionstatechange = () =>
    debug.info("[call] ICE:", conn.iceConnectionState);
  conn.onconnectionstatechange = () => {
    if (pc !== conn) return;
    const s = conn.connectionState;
    debug.info("[call] connection:", s);
    if (s === "connected") {
      clearTimeout(failTimer);
      if (state?.phase !== "connected")
        set({ phase: "connected", connectedAt: state?.connectedAt ?? Date.now() });
    } else if (s === "failed") {
      recover(conn);
    }
  };
  return conn;
}

async function sendOffer(options?: RTCOfferOptions) {
  const conn = pc;
  if (!conn) return;
  await conn.setLocalDescription(await conn.createOffer(options));
  await sendDescription(conn, "offer");
}

async function flushIce() {
  if (!pc?.remoteDescription) return;
  for (const c of pendingIce) await pc.addIceCandidate(c).catch(() => {});
  pendingIce = [];
}

async function onSignal(s: Signal) {
  if (!state || s.callId !== state.callId) return;
  const raw = s.payload as unknown;
  if (typeof raw === "string" && sent.has(raw)) return; // our own, echoed
  const data = typeof raw === "string" ? JSON.parse(raw || "null") : raw;
  debug.info(
    `[call] ← ${s.type}`,
    data?.sdp ? `(${routes(data.sdp)})` : "",
  );
  if (s.type === "media-state") {
    set({ remoteCamOff: !!data?.camOff });
    return;
  }
  const conn = pc ?? (await createPeer());
  if (s.type === "offer") {
    // Our own offer is still waiting for an answer → not for us
    if (conn.signalingState === "have-local-offer" && state.role === "caller")
      return;
    await conn.setRemoteDescription(data);
    await flushIce();
    await conn.setLocalDescription(await conn.createAnswer());
    await sendDescription(conn, "answer");
  } else if (s.type === "answer") {
    if (conn.signalingState !== "have-local-offer") return;
    await conn.setRemoteDescription(data);
    await flushIce();
  } else if (s.type === "ice-candidate" && data) {
    for (const c of [data].flat() as RTCIceCandidateInit[]) {
      if (conn.remoteDescription) await conn.addIceCandidate(c).catch(() => {});
      else pendingIce.push(c);
    }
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
  sent.clear();
  clearTimeout(failTimer);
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

function onUpdated(dto: CallDto) {
  if (!state || dto.id !== state.callId) return;
  // Tolerate "Active" etc.
  const c = { ...dto, status: String(dto.status).toLowerCase() as CallStatus };
  debug.info("[call] status:", c.status);
  if (c.status === "active") {
    if (state.phase === "ringing") {
      set({ phase: "connecting" });
      // Caller makes the offer once the callee has accepted
      if (state.role === "caller")
        createPeer().then(() => sendOffer()).catch(() => hangUp());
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

/**
 * Opened from an incoming-call push: the realtime `callIncoming` event fired
 * before this tab was listening, so load the call and ring if it still is.
 */
export async function resumeIncomingCall(callId: string) {
  if (state?.callId === callId) return;
  const dto = await callsApi.get(callId).catch(() => null);
  if (!dto) return;
  const status = String(dto.status).toLowerCase();
  if (status === "ringing") await onIncoming(dto);
  else toast("That call has ended.");
}

realtime.on("callIncoming", onIncoming);
realtime.on("callUpdated", onUpdated);
realtime.on("callSignal", (s: Signal) => {
  onSignal(s).catch((e) => debug.warn("[call] signal failed", e));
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
    // e.g. 409 callee_busy, or no microphone access
    if (e instanceof Error) toast.error(e.message);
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
    if (e instanceof Error) toast.error(e.message);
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
