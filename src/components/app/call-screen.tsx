"use client";

import clsx from "clsx";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  acceptCall,
  declineCall,
  flipCamera,
  hangUp,
  toggleCamera,
  toggleMute,
  useCall,
  type CallState,
} from "@/lib/api/calls";
import { startRing } from "@/lib/ringtone";

export type { CallType } from "@/lib/api/calls";

export const formatDuration = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const remote = (src: string) => /^https?:|^blob:/.test(src);

/** Renders the current call (outgoing or incoming) anywhere in the app */
export function CallHost() {
  const call = useCall();
  return call ? <CallScreen call={call} /> : null;
}

/** Full-screen call UI, driven by the call session in lib/api/calls */
function CallScreen({ call }: { call: CallState }) {
  const { phase, peer } = call;
  const [seconds, setSeconds] = useState(0);
  // Speaker on by default; turning it off silences their audio
  const [speaker, setSpeaker] = useState(true);
  const selfRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const primaryBtn = useRef<HTMLButtonElement>(null);

  // Timer from when the media connected
  useEffect(() => {
    if (phase !== "connected" || !call.connectedAt) return;
    const at = call.connectedAt;
    const tick = () => setSeconds(Math.round((Date.now() - at) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, call.connectedAt]);


  // Ringtone while someone calls me, ringback while my call rings
  useEffect(() => {
    if (phase === "incoming") return startRing("incoming");
    if (phase === "ringing") return startRing("outgoing");
  }, [phase]);

  // Focus + lock page scroll + Escape to hang up / decline
  useEffect(() => {
    primaryBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (call.phase === "incoming") declineCall();
      else hangUp();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const status = {
    calling: "Calling…",
    incoming: "Incoming call",
    ringing: "Ringing…",
    connecting: "Connecting…",
    connected: formatDuration(seconds),
    ended: call.endLabel || "Call ended",
  }[phase];

  const isVideo = call.type === "video";
  const hasSelfVideo = !!call.local?.getVideoTracks().length;
  const showSelf = hasSelfVideo && !call.camOff && !call.camError;
  const remoteVideo =
    phase === "connected" &&
    !!call.remote?.getVideoTracks().length &&
    !call.remoteCamOff;
  const incoming = phase === "incoming";

  // Attach streams (also when the <video> elements mount later)
  useEffect(() => {
    if (selfRef.current) selfRef.current.srcObject = call.local;
  }, [call.local, incoming, isVideo]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.srcObject = call.remote;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = call.remote;
  }, [call.remote, remoteVideo]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? "Video" : "Voice"} call with ${peer.firstName}`}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#1a0b12] text-white motion-safe:animate-card-pop"
    >
      {/* Their audio (browsers can't pick earpiece vs loudspeaker, so the
          speaker button turns their audio on/off) */}
      <audio ref={audioRef} autoPlay muted={!speaker} />

      {/* Background: their video, or their photo (blurred) */}
      {remoteVideo ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <Image
          src={peer.avatar}
          alt=""
          fill
          sizes="100vw"
          unoptimized={remote(peer.avatar)}
          className="scale-110 object-cover opacity-40 blur-2xl"
        />
      )}
      <div className="absolute inset-0 bg-linear-to-b from-black/50 via-transparent to-black/70" />

      {/* Header */}
      <div
        className={clsx(
          "relative flex flex-col items-center px-6 pt-[max(3rem,env(safe-area-inset-top))] text-center",
          remoteVideo && "items-start text-left",
        )}
      >
        {!remoteVideo && (
          <span className="relative mb-6 grid place-items-center">
            {phase !== "connected" && phase !== "ended" && (
              <>
                <span className="absolute size-36 rounded-full bg-brand/30 motion-safe:animate-ping" />
                <span className="absolute size-44 rounded-full border border-white/15" />
              </>
            )}
            <Image
              src={peer.avatar}
              alt=""
              width={128}
              height={128}
              unoptimized={remote(peer.avatar)}
              className="relative size-32 rounded-full object-cover ring-4 ring-white/20"
            />
          </span>
        )}
        <h2 className="font-serif text-4xl font-semibold">{peer.firstName}</h2>
        <p className="mt-1 text-sm text-white/80" aria-live="polite">
          {isVideo ? "Video call" : "Voice call"} · {status}
        </p>
        <p className="mt-1 flex items-center gap-1 text-xs text-white/60">
          🔒 End-to-end encrypted
        </p>
      </div>

      {/* Self view */}
      {isVideo && !incoming && (
        <div className="absolute top-[max(3rem,env(safe-area-inset-top))] right-4 h-44 w-28 overflow-hidden rounded-2xl bg-black/60 shadow-lg ring-1 ring-white/20 sm:h-56 sm:w-40">
          <video
            ref={selfRef}
            autoPlay
            playsInline
            muted
            className={clsx(
              "size-full object-cover",
              call.facing === "user" && "-scale-x-100",
              !showSelf && "hidden",
            )}
          />
          {!showSelf && (
            <span className="grid size-full place-items-center px-2 text-center text-xs text-white/70">
              {call.camError ? "Camera unavailable" : "Camera off"}
            </span>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="relative mt-auto px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        {incoming ? (
          <div className="mx-auto flex max-w-md items-center justify-center gap-10 rounded-full bg-black/35 p-3 backdrop-blur-md">
            <button
              type="button"
              aria-label="Decline call"
              onClick={declineCall}
              className="grid size-14 place-items-center rounded-full bg-[#e5484d] transition-colors hover:bg-[#d13438]"
            >
              <PhoneOff className="size-6" aria-hidden />
            </button>
            <button
              ref={primaryBtn}
              type="button"
              aria-label="Accept call"
              onClick={acceptCall}
              className="grid size-14 place-items-center rounded-full bg-success transition-colors hover:bg-[#0fa35e]"
            >
              {isVideo ? (
                <Video className="size-6" aria-hidden />
              ) : (
                <Phone className="size-6" aria-hidden />
              )}
            </button>
          </div>
        ) : (
          <div className="mx-auto flex max-w-md items-center justify-center gap-4 rounded-full bg-black/35 p-3 backdrop-blur-md sm:gap-5">
            <CtrlButton
              label="Speaker"
              pressed={speaker}
              onClick={() => setSpeaker((v) => !v)}
            >
              {speaker ? <Volume2 /> : <VolumeX />}
            </CtrlButton>
            <CtrlButton
              label={hasSelfVideo ? "Camera" : "Switch to video"}
              pressed={hasSelfVideo && !call.camOff}
              onClick={() => {
                if (!hasSelfVideo) setSpeaker(true);
                toggleCamera();
              }}
            >
              {hasSelfVideo && !call.camOff ? <Video /> : <VideoOff />}
            </CtrlButton>
            {hasSelfVideo && (
              <CtrlButton label="Flip camera" onClick={flipCamera}>
                <RefreshCw />
              </CtrlButton>
            )}
            <CtrlButton
              label="Microphone"
              pressed={!call.muted}
              onClick={toggleMute}
            >
              {call.muted ? <MicOff /> : <Mic />}
            </CtrlButton>
            <button
              ref={primaryBtn}
              type="button"
              aria-label="End call"
              onClick={hangUp}
              disabled={phase === "ended"}
              className="grid size-14 place-items-center rounded-full bg-[#e5484d] transition-colors hover:bg-[#d13438] disabled:opacity-60"
            >
              <PhoneOff className="size-6" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function CtrlButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={clsx(
        "grid size-12 place-items-center rounded-full transition-colors [&_svg]:size-5",
        pressed ? "bg-white text-ink" : "bg-white/15 hover:bg-white/25",
      )}
    >
      {children}
    </button>
  );
}
