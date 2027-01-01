"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

interface YtPlayerInstance {
  loadVideoById: (arg: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

interface YtNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YtPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YtPlayerInstance }) => void;
        onError?: (e: { data: number }) => void;
      };
    }
  ) => YtPlayerInstance;
}

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export type PlayerStatus = "idle" | "buffering" | "playing" | "paused";

export interface YoutubePlayerHandle {
  play: () => void;
  pause: () => void;
  setMuted: (muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  seekTo: (seconds: number) => void;
  seekBy: (deltaSeconds: number) => void;
  setScrollOffsetY: (offsetY: number) => void;
}

let ytApiLoadPromise: Promise<YtNamespace> | null = null;

function loadYoutubeIframeApi(): Promise<YtNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("SSR"));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiLoadPromise) return ytApiLoadPromise;

  ytApiLoadPromise = new Promise<YtNamespace>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      if (window.YT) resolve(window.YT);
    };

    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiLoadPromise;
}

interface YoutubeSingletonPlayerProps {
  videoId: string | null;
  isShort: boolean;
  visible: boolean;
  muted: boolean;
  playbackRate: number;
  userPaused: boolean;
  onStatusChange: (status: PlayerStatus, loadedVideoId: string | null) => void;
  onProgress: (currentSec: number, durationSec: number) => void;
  onEmbedError: (videoId: string) => void;
}

export const YoutubeSingletonPlayer = forwardRef<
  YoutubePlayerHandle,
  YoutubeSingletonPlayerProps
>(function YoutubeSingletonPlayer(
  {
    videoId,
    isShort,
    visible,
    muted,
    playbackRate,
    userPaused,
    onStatusChange,
    onProgress,
    onEmbedError,
  },
  ref
) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YtPlayerInstance | null>(null);
  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const currentVideoIdRef = useRef<string | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const mutedRef = useRef(muted);
  const playbackRateRef = useRef(playbackRate);
  const visibleRef = useRef(visible);
  const userPausedRef = useRef(userPaused);
  const pendingVideoIdRef = useRef<string | null>(videoId);
  const onErrorRef = useRef(onEmbedError);
  const onStatusRef = useRef(onStatusChange);
  const onProgressRef = useRef(onProgress);

  const [status, setStatus] = useState<PlayerStatus>("idle");

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);
  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);
  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);
  useEffect(() => {
    onErrorRef.current = onEmbedError;
  }, [onEmbedError]);
  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  // Synchronous imperative methods — called directly inside onClick handlers
  // so iOS WebKit honors user-gesture permissions for playVideo() and unMute()!
  useImperativeHandle(ref, () => ({
    play() {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        if (mutedRef.current) p.mute();
        else p.unMute();
        p.playVideo();
      } catch {
        // ignore
      }
    },
    pause() {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        p.pauseVideo();
      } catch {
        // ignore
      }
    },
    setMuted(nextMuted: boolean) {
      mutedRef.current = nextMuted;
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        if (nextMuted) p.mute();
        else p.unMute();
      } catch {
        // ignore
      }
    },
    setPlaybackRate(rate: number) {
      playbackRateRef.current = rate;
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        p.setPlaybackRate(rate);
      } catch {
        // ignore
      }
    },
    seekTo(seconds: number) {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        const dur = p.getDuration() || 0;
        const clamped = Math.max(0, dur > 0 ? Math.min(dur - 0.5, seconds) : seconds);
        p.seekTo(clamped, true);
        onProgressRef.current(clamped, dur);
      } catch {
        // ignore
      }
    },
    seekBy(deltaSeconds: number) {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        const cur = p.getCurrentTime() || 0;
        const dur = p.getDuration() || 0;
        const next = Math.max(0, dur > 0 ? Math.min(dur - 0.5, cur + deltaSeconds) : cur + deltaSeconds);
        p.seekTo(next, true);
        onProgressRef.current(next, dur);
      } catch {
        // ignore
      }
    },
    setScrollOffsetY(offsetY: number) {
      if (!layerRef.current) return;
      layerRef.current.style.transform = `translate3d(0, ${offsetY}px, 0)`;
    },
  }));

  // Mount ONE persistent YT.Player instance for the entire session
  useEffect(() => {
    const init = async () => {
      try {
        const YT = await loadYoutubeIframeApi();
        if (!mountedRef.current || !hostRef.current || playerRef.current) return;

        const mountEl = document.createElement("div");
        mountEl.style.width = "100%";
        mountEl.style.height = "100%";
        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(mountEl);

        const initialVid = pendingVideoIdRef.current || undefined;

        playerRef.current = new YT.Player(mountEl, {
          videoId: initialVid,
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1,
            mute: mutedRef.current ? 1 : 0,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (!mountedRef.current) return;
              readyRef.current = true;
              const p = e.target;
              if (mutedRef.current) p.mute();
              else p.unMute();

              const targetVid = pendingVideoIdRef.current;
              if (targetVid && visibleRef.current && !userPausedRef.current) {
                currentVideoIdRef.current = targetVid;
                if (targetVid !== initialVid) {
                  p.loadVideoById({ videoId: targetVid, startSeconds: 0 });
                } else {
                  p.playVideo();
                }
              } else {
                p.pauseVideo();
              }
            },
            onStateChange: (e) => {
              if (!mountedRef.current) return;
              if (e.data === 1) {
                loadedVideoIdRef.current = currentVideoIdRef.current;
                setStatus("playing");
                onStatusRef.current("playing", loadedVideoIdRef.current);
                try {
                  e.target.setPlaybackRate(playbackRateRef.current);
                  onProgressRef.current(
                    e.target.getCurrentTime() || 0,
                    e.target.getDuration() || 0
                  );
                } catch {
                  // ignore
                }
              } else if (e.data === 3) {
                setStatus("buffering");
                onStatusRef.current("buffering", loadedVideoIdRef.current);
              } else if (e.data === 2) {
                setStatus("paused");
                onStatusRef.current("paused", loadedVideoIdRef.current);
              } else if (e.data === 0) {
                if (visibleRef.current && !userPausedRef.current) {
                  e.target.seekTo(0, true);
                  e.target.playVideo();
                } else {
                  setStatus("paused");
                  onStatusRef.current("paused", loadedVideoIdRef.current);
                }
              } else {
                setStatus("idle");
                onStatusRef.current("idle", loadedVideoIdRef.current);
              }
            },
            onError: (e) => {
              if (
                (e.data === 100 || e.data === 101 || e.data === 150) &&
                currentVideoIdRef.current
              ) {
                onErrorRef.current(currentVideoIdRef.current);
              }
            },
          },
        });
      } catch {
        // ignore API load error
      }
    };

    if (videoId && !playerRef.current) {
      void init();
    }
  }, [videoId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      readyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, []);

  // Poll progress every 500ms ONLY while actively playing
  useEffect(() => {
    if (!visible || status !== "playing") return;
    const timer = setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        onProgressRef.current(p.getCurrentTime() || 0, p.getDuration() || 0);
      } catch {
        // ignore
      }
    }, 500);
    return () => clearInterval(timer);
  }, [visible, status]);

  // Switch videos cleanly ONLY when videoId or modal visibility actually changes
  useEffect(() => {
    pendingVideoIdRef.current = videoId;
    const player = playerRef.current;
    if (!player || !readyRef.current) return;

    if (!visible || !videoId) {
      try {
        player.pauseVideo();
      } catch {
        // ignore
      }
      return;
    }

    try {
      if (mutedRef.current) player.mute();
      else player.unMute();

      if (currentVideoIdRef.current !== videoId) {
        currentVideoIdRef.current = videoId;
        loadedVideoIdRef.current = null;
        onStatusRef.current("buffering", null);
        onProgressRef.current(0, 0);
        player.loadVideoById({ videoId, startSeconds: 0 });
      } else if (!userPausedRef.current) {
        player.playVideo();
      }
    } catch {
      // ignore
    }
  }, [videoId, visible]);

  const showLayer = visible && Boolean(videoId);

  return (
    <div
      ref={layerRef}
      aria-hidden={!showLayer}
      className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center will-change-transform transition-opacity duration-150 ${
        showLayer ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Placed at z-10 BEHIND the z-20 scroll container so iOS WebKit can NEVER hijack vertical swipes! */}
      <div
        className={`yt-passthrough pointer-events-none relative w-full bg-black ${
          isShort ? "h-full" : "aspect-video"
        }`}
      >
        <div ref={hostRef} className="yt-passthrough pointer-events-none h-full w-full" />
      </div>
    </div>
  );
});
