/**
 * Coordinates smooth programmatic scrolling to notebook pages while honoring
 * manual student scrolling. Scrolling within the active page never interrupts
 * playback; only staying away on a different page for 3 seconds pauses autoplay.
 */

export const AWAY_PAUSE_DELAY_MS = 3000;

export function scrollIntoViewAsync(element, options = { behavior: 'smooth', block: 'start' }) {
  if (!element) return Promise.resolve();
  const result = element.scrollIntoView(options);

  if (result instanceof Promise) {
    return result;
  }

  return new Promise((resolve) => {
    let timeoutId;
    const finish = () => {
      clearTimeout(timeoutId);
      window.removeEventListener('scrollend', finish);
      window.removeEventListener('scroll', onScroll);
      resolve();
    };
    const onScroll = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(finish, 120);
    };
    window.addEventListener('scrollend', finish, { once: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    timeoutId = setTimeout(finish, 150);
  });
}

export class NotebookEngine {
  constructor({ onManualScrollPause, onPageEntered } = {}) {
    this.onManualScrollPause = onManualScrollPause;
    this.onPageEntered = onPageEntered;
    this.pageRefs = new Map();
    this.activePageIndex = 0;
    this.isProgrammaticScroll = false;
    this.programmaticCooldownTimer = null;
    this.awayPauseTimer = null;
    this.currentScrollToken = 0;
  }

  registerPageRef(pageIndex, el) {
    if (el) {
      this.pageRefs.set(pageIndex, el);
    } else {
      this.pageRefs.delete(pageIndex);
    }
  }

  setActivePageIndex(pageIndex) {
    this.activePageIndex = pageIndex;
    this._clearAwayTimer();
  }

  cancelAwayPauseTimer() {
    this._clearAwayTimer();
  }

  async scrollToPage(pageIndex, { instant = false } = {}) {
    this.activePageIndex = pageIndex;
    this._clearAwayTimer();

    const el = this.pageRefs.get(pageIndex);
    if (!el) return;

    const token = ++this.currentScrollToken;
    this.isProgrammaticScroll = true;
    clearTimeout(this.programmaticCooldownTimer);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isHorizontalViewport =
      typeof window !== 'undefined' && window.innerWidth >= 640;

    await scrollIntoViewAsync(el, {
      behavior: instant || prefersReduced ? 'auto' : 'smooth',
      block: isHorizontalViewport ? 'nearest' : 'start',
      inline: isHorizontalViewport ? 'center' : 'nearest',
    });

    if (token !== this.currentScrollToken) return;

    // Small cooldown so trailing inertia scroll events aren't mistaken for manual scroll
    this.programmaticCooldownTimer = setTimeout(() => {
      this.isProgrammaticScroll = false;
    }, 180);

    this.onPageEntered?.(pageIndex);
  }

  /**
   * Determines which notebook page currently occupies the largest visible area
   * in the viewport. Returns null if layout bounds are unavailable.
   */
  getMostVisiblePageIndex() {
    if (typeof window === 'undefined' || this.pageRefs.size === 0) {
      return null;
    }

    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (vw <= 0 || vh <= 0) return null;

    let bestIndex = null;
    let bestArea = 0;

    for (const [idx, el] of this.pageRefs.entries()) {
      if (!el?.getBoundingClientRect) continue;
      const r = el.getBoundingClientRect();
      const overlapW = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      const overlapH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const area = overlapW * overlapH;
      if (area > bestArea) {
        bestArea = area;
        bestIndex = idx;
      }
    }

    return bestIndex;
  }

  /**
   * Called on viewport/container scroll. Never interrupts when staying on the same
   * active page; only pauses if the user stays on another page for 3 full seconds.
   */
  handleViewportScroll = (isPlaying) => {
    if (!isPlaying || this.isProgrammaticScroll) {
      this._clearAwayTimer();
      return;
    }

    const visibleIdx = this.getMostVisiblePageIndex();
    if (visibleIdx === null || visibleIdx === this.activePageIndex) {
      // User is still looking at the active page: cancel any countdown
      this._clearAwayTimer();
      return;
    }

    if (!this.awayPauseTimer) {
      this.awayPauseTimer = setTimeout(() => {
        this.awayPauseTimer = null;
        const stillVisibleIdx = this.getMostVisiblePageIndex();
        if (
          !this.isProgrammaticScroll &&
          stillVisibleIdx !== null &&
          stillVisibleIdx !== this.activePageIndex
        ) {
          this.onManualScrollPause?.();
        }
      }, AWAY_PAUSE_DELAY_MS);
    }
  };

  _clearAwayTimer() {
    if (this.awayPauseTimer) {
      clearTimeout(this.awayPauseTimer);
      this.awayPauseTimer = null;
    }
  }

  destroy() {
    clearTimeout(this.programmaticCooldownTimer);
    this._clearAwayTimer();
    this.pageRefs.clear();
  }
}
