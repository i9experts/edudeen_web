import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { subtitleHtmlLang, subtitleShortLabel } from '@/utils/subtitles';
import { MousePointer2 } from 'lucide-react';
import { externalVideoEmbed } from '@/utils/externalVideo';
import { useLanguage } from '@/contexts/languageCtx';
import type { LessonSubtitle } from '@/api/services/classroom';
import { parseCues } from '@/utils/subtitles';
import { createPlayTracker } from '@/utils/playTracker';
import { PlaybackSpeed, usePlaybackRate } from './PlaybackSpeed';

const IDLE_MS = 60_000;
/** A jump bigger than this between two time reports is a seek, not normal playback. */
const SEEK_TOLERANCE = 2;

type Ctl = { play: () => void; pause: () => void; seek: (t: number) => void };

/**
 * Plays a lesson video: an uploaded file (signed URL) or an allow-listed
 * YouTube / Vimeo link in a sandboxed iframe. Unknown links render nothing.
 *
 * Course-player mode (`guard`): the learner cannot skip ahead of what they have
 * watched (`lockSeek`), `onFinished` fires when the video ends, and after one
 * minute without any mouse/keyboard/touch activity the video pauses behind a
 * blurred full-page notice and resumes from the same spot on the next movement.
 * Mouse movement INSIDE a YouTube/Vimeo frame is invisible to the page, so for
 * those the pointer being over the frame counts as activity.
 */
export function LessonVideo({ file, videoUrl, title, autoPlay, guard, lockSeek, onFinished, onPlayed, subtitles }: {
  file?: { url: string } | null;
  videoUrl?: string | null;
  title: string;
  autoPlay?: boolean;
  guard?: boolean;
  lockSeek?: boolean;
  /** Fires when the lesson counts as watched (server-confirmed 90% when `onPlayed` is given, else when the video ends). */
  onFinished?: () => void;
  /** Reports really-played seconds; resolves true once the server counts >= 90%. */
  onPlayed?: (playedSeconds: number, durationSeconds: number | null) => Promise<boolean>;
  /** Timed Urdu / English subtitles: shown through the video's own captions (CC) button. */
  subtitles?: LessonSubtitle[];
}) {
  const embed = externalVideoEmbed(videoUrl);
  const { lang: appLang } = useLanguage();
  // One WebVTT blob per timed subtitle (plain-text transcripts have no timings, so they only appear under the video).
  // data: URLs need no cleanup (a blob URL would be revoked by React StrictMode's effect replay).
  const tracks = useMemo(() => (subtitles ?? [])
    .filter(s => s.kind !== 'text' && parseCues(s.content).length > 0)
    .map(s => ({ lang: s.lang, label: subtitleShortLabel(s.lang), src: `data:text/vtt;charset=utf-8,${encodeURIComponent(s.content)}` })), [subtitles]);
  const defaultLang = (tracks.find(t => t.lang === appLang) ?? tracks[0])?.lang;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = usePlaybackRate();
  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = rate; }, [rate, file?.url]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const ctl = useRef<Ctl | null>(null);
  const playing = useRef(false);
  const maxT = useRef(0);
  const lastActive = useRef(Date.now());
  const overFrame = useRef(false);
  const [idle, setIdle] = useState(false);
  const idleRef = useRef(false);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const lockRef = useRef(!!lockSeek);
  lockRef.current = !!lockSeek;
  const playedRef = useRef(onPlayed);
  playedRef.current = onPlayed;
  const tracker = useRef<ReturnType<typeof createPlayTracker> | null>(null);
  if (!tracker.current) {
    tracker.current = createPlayTracker({
      report: (s, d) => (playedRef.current ? playedRef.current(s, d) : Promise.resolve(false)),
      onEnough: () => finishedRef.current?.(),
    });
  }

  // One place for "the player says it is at time t".
  const reportTime = useCallback((t: number, dur?: number | null) => {
    if (!Number.isFinite(t)) return;
    if (lockRef.current && t > maxT.current + SEEK_TOLERANCE) { ctl.current?.seek(maxT.current); return; }
    if (t > maxT.current) maxT.current = t;
    if (playedRef.current) tracker.current?.tick(t, dur);
  }, []);

  const finish = useCallback(() => { playing.current = false; if (playedRef.current) tracker.current?.end(); else finishedRef.current?.(); }, []);

  // Native <video> controller + guards.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    ctl.current = { play: () => { void v.play().catch(() => undefined); }, pause: () => v.pause(), seek: t => { v.currentTime = t; } };
    const onTime = () => { if (!v.seeking) reportTime(v.currentTime, v.duration); };
    const onSeeking = () => { tracker.current?.seeked(); if (lockRef.current && v.currentTime > maxT.current + 0.75) v.currentTime = maxT.current; };
    const onPlay = () => { playing.current = true; };
    const onPause = () => { playing.current = false; };
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('seeking', onSeeking);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', finish);
    return () => {
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('seeking', onSeeking);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('ended', finish);
      ctl.current = null;
    };
  }, [file?.url, reportTime, finish]);

  // YouTube / Vimeo controller over postMessage.
  const provider = embed?.provider;
  useEffect(() => {
    const frame = frameRef.current;
    if (!provider || !frame) return;
    const origin = provider === 'youtube' ? 'https://www.youtube-nocookie.com' : 'https://player.vimeo.com';
    const send = (msg: unknown) => frame.contentWindow?.postMessage(JSON.stringify(msg), origin);
    if (provider === 'youtube') {
      const cmd = (func: string, args: unknown[] = []) => send({ event: 'command', func, args });
      ctl.current = { play: () => cmd('playVideo'), pause: () => cmd('pauseVideo'), seek: t => cmd('seekTo', [t, true]) };
    } else {
      ctl.current = { play: () => send({ method: 'play' }), pause: () => send({ method: 'pause' }), seek: t => send({ method: 'setCurrentTime', value: t }) };
    }
    const handshake = () => {
      if (provider === 'youtube') send({ event: 'listening', id: 1, channel: 'widget' });
      else ['play', 'pause', 'finish', 'timeupdate', 'seeked'].forEach(value => send({ method: 'addEventListener', value }));
    };
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.contentWindow) return;
      let d: any = e.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
      if (!d || typeof d !== 'object') return;
      if (provider === 'youtube') {
        if (d.event === 'onReady') handshake();
        const info = d.info;
        if (d.event === 'infoDelivery' && info) {
          if (typeof info.currentTime === 'number') reportTime(info.currentTime, typeof info.duration === 'number' ? info.duration : undefined);
          if (typeof info.playerState === 'number') {
            if (info.playerState === 0) finish();
            else playing.current = info.playerState === 1;
          }
        }
        if (d.event === 'onStateChange') {
          if (d.info === 0) finish();
          else playing.current = d.info === 1;
        }
      } else {
        if (d.event === 'timeupdate') reportTime(Number(d.data?.seconds), Number(d.data?.duration));
        else if (d.event === 'seeked') reportTime(Number(d.data?.seconds));
        else if (d.event === 'play') playing.current = true;
        else if (d.event === 'pause') playing.current = false;
        else if (d.event === 'finish') finish();
      }
    };
    window.addEventListener('message', onMsg);
    frame.addEventListener('load', handshake);
    handshake();
    return () => { window.removeEventListener('message', onMsg); frame.removeEventListener('load', handshake); ctl.current = null; };
  }, [provider, embed?.embedUrl, reportTime, finish]);

  // Attention check: one minute with no activity pauses; any activity resumes.
  useEffect(() => {
    if (!guard) return;
    const wake = () => {
      lastActive.current = Date.now();
      if (idleRef.current) {
        idleRef.current = false;
        setIdle(false);
        ctl.current?.play();
      }
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'touchmove', 'wheel', 'scroll', 'pointerdown'] as const;
    events.forEach(n => window.addEventListener(n, wake, { passive: true }));
    const timer = window.setInterval(() => {
      if (overFrame.current) lastActive.current = Date.now();
      if (idleRef.current || !playing.current || document.hidden) return;
      if (Date.now() - lastActive.current >= IDLE_MS) {
        ctl.current?.pause();
        playing.current = false;
        idleRef.current = true;
        setIdle(true);
      }
    }, 2000);
    return () => { events.forEach(n => window.removeEventListener(n, wake)); window.clearInterval(timer); };
  }, [guard]);

  const idleNotice = guard && idle ? (
    <div role="alertdialog" aria-live="assertive" aria-label="Are you still there?"
      className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/40 backdrop-blur-md">
      <div className="max-w-[360px] w-full rounded-2xl bg-white p-6 text-center shadow-xl">
        <MousePointer2 size={28} className="mx-auto text-brand-royal mb-3" />
        <p className="m-0 text-[16px] font-bold text-carbon">Are you still there?</p>
        <p className="m-0 mt-1.5 text-[13.5px] text-slate">The video was paused because we saw no activity for a minute. Move your mouse or tap the screen to continue from where you stopped.</p>
      </div>
    </div>
  ) : null;

  if (embed) {
    const src = provider === 'youtube'
      ? `${embed.embedUrl}${embed.embedUrl.includes('?') ? '&' : '?'}enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}${lockSeek ? '&disablekb=1' : ''}`
      : embed.embedUrl;
    return (
      <>
        <div className="w-full aspect-video rounded-lg overflow-hidden bg-black"
          onMouseEnter={() => { overFrame.current = true; }} onMouseLeave={() => { overFrame.current = false; }}>
          <iframe
            ref={frameRef}
            src={src} title={title} className="w-full h-full border-0"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen referrerPolicy="strict-origin-when-cross-origin" loading="lazy"
          />
        </div>
        {idleNotice}
      </>
    );
  }
  if (file?.url) {
    return (
      <>
        <video ref={videoRef} src={file.url} controls autoPlay={autoPlay} controlsList="nodownload" className="w-full rounded-lg bg-black aspect-video"
          onLoadedMetadata={e => { e.currentTarget.playbackRate = rate; }}>
          {tracks.map(t => <track key={t.lang} kind="subtitles" src={t.src} srcLang={subtitleHtmlLang(t.lang)} label={t.label} default={t.lang === defaultLang} />)}
        </video>
        <PlaybackSpeed rate={rate} onChange={setRate} />
        {idleNotice}
      </>
    );
  }
  return null;
}
