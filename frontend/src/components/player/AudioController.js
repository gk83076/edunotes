import { usePlaybackStore } from '../../store/playbackStore.js';

function resolveAudioSrc(url) {
  if (!url) return '';
  if (url.startsWith('/storage/')) {
    const base = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
    return base ? `${base}${url}` : url;
  }
  if (url.startsWith('/demo-audio/')) {
    const assetBase = (import.meta.env?.VITE_BASE_PATH || import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
    return assetBase && assetBase !== '' ? `${assetBase}${url}` : url;
  }
  return url;
}

/**
 * Manages segmented Kokoro af_bella (24 kHz) audio playback using a single persistent
 * HTMLAudioElement (preserving browser user-gesture autoplay unlock across all 13+ segments)
 * paired with in-memory Blob preloading for glitch-free transitions.
 */
export class AudioController {
  constructor() {
    this.segments = [];
    this.segmentMap = new Map();
    this.blobUrlCache = new Map(); // segmentId -> objectURL
    this.pendingFetches = new Map(); // segmentId -> Promise<string|null>
    this.failedSegments = new Set();
    this.currentSegmentId = null;
    this.segmentEnded = false;
    this.isPlaying = false;
    this.playbackRate = 1;

    this.player = typeof Audio !== 'undefined' ? new Audio() : null;
    if (this.player) {
      this.player.preload = 'auto';
      this.player.addEventListener('ended', this._handleEnded);
      this.player.addEventListener('error', this._handleError);
    }
  }

  loadSegments(segments = []) {
    this.destroy();
    this.segments = segments.map((s) => ({
      ...s,
      audioUrl: s.audioUrl ? resolveAudioSrc(s.audioUrl) : null,
    }));
    this.segmentMap = new Map(this.segments.map((s) => [s.segmentId, s]));

    const firstWithAudio = segments.find((s) => Boolean(s.audioUrl));
    if (firstWithAudio) {
      // Preload first segment into player immediately and fetch upcoming WAV blobs
      this._prefetchSegmentBlob(firstWithAudio);
      this._preloadNextSegments(firstWithAudio.segmentId, 3);
      if (this.player) {
        this.player.src = firstWithAudio.audioUrl;
        this.player.load?.();
      }
    }

    usePlaybackStore.getState().setAudioState({
      audioMode: firstWithAudio ? 'kokoro' : 'timer',
      audioNotice: firstWithAudio
        ? null
        : 'Visual timer mode (no audio narration attached to this draft)',
    });
  }

  /**
   * Returns the authoritative timeline timestamp in ms when audio is actively playing,
   * or null during silent gaps / loading / timer fallback so AnimationEngine drives time smoothly.
   */
  getTimelineMs() {
    if (!this.isPlaying || !this.player || !this.currentSegmentId) {
      return null;
    }
    const seg = this.segmentMap.get(this.currentSegmentId);
    if (!seg) return null;

    if (this.segmentEnded || this.player.ended) {
      return null;
    }
    if (this.player.paused || this.player.readyState < 2) {
      return null;
    }

    // Clamp just shy of seg.endMs while audio is still speaking so the last syllable isn't clipped
    const audioPos = seg.startMs + this.player.currentTime * 1000;
    return Math.min(seg.endMs - 1, Math.max(seg.startMs, audioPos));
  }

  playFromTimelineMs(timelineMs, playbackRate = 1) {
    this.playbackRate = playbackRate;
    this.isPlaying = true;
    const seg = this._findSegmentAt(timelineMs);
    if (!seg) {
      this._pausePlayer();
      return;
    }
    this._playSegmentAtOffset(seg, Math.max(0, timelineMs - seg.startMs), playbackRate);
  }

  ensureSegmentPlaying(segmentId, timelineMs, playbackRate = 1) {
    if (!this.isPlaying) return;
    if (this.currentSegmentId === segmentId && !this.segmentEnded && this.player && !this.player.paused) {
      return;
    }
    const seg = this.segmentMap.get(segmentId);
    if (!seg) return;
    this._playSegmentAtOffset(seg, Math.max(0, timelineMs - seg.startMs), playbackRate);
  }

  seekTimelineMs(timelineMs) {
    const seg = this._findSegmentAt(timelineMs);
    if (!seg || !seg.audioUrl || this.failedSegments.has(seg.segmentId) || !this.player) {
      this._pausePlayer();
      return;
    }
    this.currentSegmentId = seg.segmentId;
    this.segmentEnded = false;
    const targetSrc = this.blobUrlCache.get(seg.segmentId) || seg.audioUrl;
    if (this._resolvedSrc() !== targetSrc) {
      this.player.src = targetSrc;
    }
    const offsetSec = Math.max(0, (timelineMs - seg.startMs) / 1000);
    try {
      if (this.player.readyState >= 1) {
        this.player.currentTime = offsetSec;
      }
    } catch {
      // Ignore seek before metadata loaded
    }
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    if (this.player) {
      this.player.playbackRate = rate;
    }
  }

  pause() {
    this.isPlaying = false;
    if (this.player && !this.player.paused) {
      this.player.pause();
    }
  }

  destroy() {
    this.pause();
    this._pausePlayer();
    if (this.player) {
      this.player.removeAttribute('src');
      this.player.load?.();
    }
    for (const blobUrl of this.blobUrlCache.values()) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.blobUrlCache.clear();
    this.pendingFetches.clear();
    this.failedSegments.clear();
    this.currentSegmentId = null;
    this.segmentEnded = false;
  }

  _handleEnded = () => {
    this.segmentEnded = true;
  };

  _handleError = () => {
    if (!this.currentSegmentId) return;
    this.failedSegments.add(this.currentSegmentId);
    this._pausePlayer();
    usePlaybackStore.getState().setAudioState({
      audioMode: 'timer',
      audioNotice: 'Audio unavailable for this segment; continuing with visual pacing.',
    });
  };

  _resolvedSrc() {
    return this.player?.getAttribute?.('src') || this.player?.src || '';
  }

  _findSegmentAt(timelineMs) {
    return this.segments.find((s) => timelineMs >= s.startMs && timelineMs < s.endMs) || null;
  }

  _pausePlayer() {
    if (this.player && !this.player.paused) {
      this.player.pause();
    }
    this.currentSegmentId = null;
    this.segmentEnded = false;
  }

  _playSegmentAtOffset(seg, offsetMs, playbackRate) {
    if (!this.player || !seg.audioUrl || this.failedSegments.has(seg.segmentId)) {
      this._pausePlayer();
      return;
    }

    const isSameSegment = this.currentSegmentId === seg.segmentId;
    this.currentSegmentId = seg.segmentId;
    this.segmentEnded = false;

    const targetSrc = this.blobUrlCache.get(seg.segmentId) || seg.audioUrl;
    if (!isSameSegment || this._resolvedSrc() !== targetSrc) {
      this.player.src = targetSrc;
    }
    const safeRate = Math.max(0.5, Math.min(2.0, Number(playbackRate) || 1));
    this.playbackRate = safeRate;
    this.player.playbackRate = safeRate;

    const targetSec = Math.max(0, offsetMs / 1000);
    const applySeek = () => {
      if (this.currentSegmentId !== seg.segmentId || !this.player) return;
      this.player.playbackRate = this.playbackRate;
      try {
        if (Math.abs((this.player.currentTime || 0) - targetSec) > 0.12) {
          this.player.currentTime = targetSec;
        }
      } catch {
        // Ignore if not seekable yet
      }
    };

    if (this.player.readyState >= 1) {
      applySeek();
    } else {
      this.player.addEventListener('loadedmetadata', applySeek, { once: true });
    }

    // Play immediately on the single persistent player so gesture unlock carries across all segments
    const playPromise = this.player.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        if (!this.isPlaying || this.currentSegmentId !== seg.segmentId) return;
        if (err?.name === 'AbortError') return;

        if (err?.name === 'NotAllowedError') {
          usePlaybackStore.getState().setAudioState({
            audioMode: 'timer',
            audioNotice: 'Click Play again to allow audio narration in your browser.',
          });
        }
        this._pausePlayer();
      });
    }

    usePlaybackStore.getState().setAudioState({
      audioMode: 'kokoro',
      audioNotice: null,
    });
    this._preloadNextSegments(seg.segmentId, 3);
  }

  _preloadNextSegments(currentSegmentId, count = 2) {
    const idx = this.segments.findIndex((s) => s.segmentId === currentSegmentId);
    if (idx < 0) return;
    for (let offset = 1; offset <= count; offset += 1) {
      const next = this.segments[idx + offset];
      if (next?.audioUrl) {
        this._prefetchSegmentBlob(next);
      }
    }
  }

  _prefetchSegmentBlob(seg) {
    if (
      typeof fetch === 'undefined' ||
      typeof URL?.createObjectURL !== 'function' ||
      !seg.audioUrl ||
      this.blobUrlCache.has(seg.segmentId) ||
      this.pendingFetches.has(seg.segmentId)
    ) {
      return;
    }

    const p = fetch(seg.audioUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const objUrl = URL.createObjectURL(blob);
        this.blobUrlCache.set(seg.segmentId, objUrl);
        return objUrl;
      })
      .catch(() => null)
      .finally(() => {
        this.pendingFetches.delete(seg.segmentId);
      });

    this.pendingFetches.set(seg.segmentId, p);
  }
}
