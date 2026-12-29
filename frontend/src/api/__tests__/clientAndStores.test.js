import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchHistory,
  pollQuestionJob,
  resolveApiUrl,
  submitFeedback,
  submitQuestion,
} from '../client.js';
import { useAuthStore } from '../../store/authStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';

describe('API client and Zustand stores', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().signOut();
    usePlaybackStore.getState().resetPlayback();
  });

  it('injects guest and bearer headers and sends JSON vs multipart uploads properly', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ job_id: 'job_1', status: 'queued' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    useAuthStore.getState().setSession({
      accessToken: 'tok_abc',
      user: { user_id: 'u1', email: 'student@example.com', name: 'Student' },
    });

    await submitQuestion({ question: 'Solve x+y=1', language: 'hinglish', generateAudio: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url1, opts1] = fetchMock.mock.calls[0];
    expect(url1).toBe(resolveApiUrl('/api/questions'));
    expect(opts1.headers.Authorization).toBe('Bearer tok_abc');
    expect(JSON.parse(opts1.body).language).toBe('hinglish');

    // Multipart upload with attached file
    const fakeFile = new Blob(['x+y=1'], { type: 'text/plain' });
    await submitQuestion({ question: 'Check attachment', files: [fakeFile] });
    const [url2, opts2] = fetchMock.mock.calls[1];
    expect(url2).toBe(resolveApiUrl('/api/questions/upload'));
    expect(opts2.body).toBeInstanceOf(FormData);
  });

  it('submits feedback payload and polls question jobs until completed', async () => {
    let pollCount = 0;
    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith('/api/feedback')) {
        return {
          ok: true,
          json: async () => ({ feedback_id: 'fb_1', saved: true, telegram_delivered: true, status_message: 'Sent!' }),
        };
      }
      if (url.includes('/api/jobs/job_9')) {
        pollCount += 1;
        return {
          ok: true,
          json: async () =>
            pollCount < 2
              ? { job_id: 'job_9', status: 'planning', progress_pct: 40 }
              : { job_id: 'job_9', status: 'completed', progress_pct: 100, notebook: { notebook_id: 'nb_9' } },
        };
      }
      return { ok: true, json: async () => [] };
    });
    vi.stubGlobal('fetch', fetchMock);

    const fb = await submitFeedback({ category: 'bug', rating: 5, message: 'Awesome notebook!' });
    expect(fb.telegram_delivered).toBe(true);

    const progressUpdates = [];
    const job = await pollQuestionJob('job_9', {
      intervalMs: 1,
      onProgress: (j) => progressUpdates.push(j.status),
    });
    expect(job.status).toBe('completed');
    expect(progressUpdates).toEqual(['planning', 'completed']);

    const hist = await fetchHistory();
    expect(hist).toEqual([]);
  });

  it('manages playbackStore visibility and speed transitions cleanly', () => {
    const store = usePlaybackStore.getState();
    expect(store.controlsVisible).toBe(true);
    store.toggleControlsVisible();
    expect(usePlaybackStore.getState().controlsVisible).toBe(false);
    store.setPlaybackRate(0.5);
    expect(usePlaybackStore.getState().playbackRate).toBe(0.5);
  });
});
