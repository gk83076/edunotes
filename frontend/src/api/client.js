import { useAuthStore } from '../store/authStore.js';

export const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function resolveApiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return API_BASE ? `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}` : path;
}

function authHeaders(extra = {}) {
  const { accessToken, guestId } = useAuthStore.getState();
  const headers = { ...extra };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (guestId) {
    headers['X-Guest-Id'] = guestId;
  }
  return headers;
}

export async function fetchApiHealth() {
  const res = await fetch(resolveApiUrl('/api/health'));
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

export async function fetchAuthConfig() {
  const res = await fetch(resolveApiUrl('/api/auth/config'));
  if (!res.ok) throw new Error(`Auth config failed (${res.status})`);
  return res.json();
}

export async function signInWithGoogleCredential(credential) {
  const res = await fetch(resolveApiUrl('/api/auth/google'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `Google sign-in failed (${res.status})`);
  }
  return res.json();
}

export async function fetchCurrentUser() {
  const res = await fetch(resolveApiUrl('/api/auth/me'), { headers: authHeaders() });
  if (!res.ok) return null;
  return res.json();
}

export async function fetchHistory() {
  const res = await fetch(resolveApiUrl('/api/history'), { headers: authHeaders() });
  if (!res.ok) throw new Error(`Failed to fetch history (${res.status})`);
  return res.json();
}

export async function deleteHistoryItem(notebookId) {
  const res = await fetch(resolveApiUrl(`/api/history/${encodeURIComponent(notebookId)}`), {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to delete history item (${res.status})`);
  return res.json();
}

export async function fetchNotebookById(notebookId) {
  const res = await fetch(resolveApiUrl(`/api/notebooks/${encodeURIComponent(notebookId)}`), {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load notebook (${res.status})`);
  return res.json();
}

export async function submitQuestion({
  question,
  language = 'en',
  solutionMode = 'detailed',
  modelChoice = 'default',
  files = [],
  generateAudio = true,
}) {
  if (files && files.length > 0) {
    const form = new FormData();
    form.append('question', question || '');
    form.append('language', language);
    form.append('solution_mode', solutionMode);
    form.append('model_choice', modelChoice);
    form.append('generate_audio', String(generateAudio));
    for (const file of files) {
      form.append('files', file);
    }
    const res = await fetch(resolveApiUrl('/api/questions/upload'), {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `Failed to upload question (${res.status})`);
    }
    return res.json();
  }

  const res = await fetch(resolveApiUrl('/api/questions'), {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      question,
      language,
      solution_mode: solutionMode,
      model_choice: modelChoice,
      generate_audio: generateAudio,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Failed to submit question (${res.status})`);
  }
  return res.json();
}

export async function fetchJobStatus(jobId) {
  const res = await fetch(resolveApiUrl(`/api/jobs/${encodeURIComponent(jobId)}`), {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Job status failed (${res.status})`);
  return res.json();
}

export async function pollQuestionJob(
  jobId,
  { onProgress, onPartialReady, intervalMs = 300, timeoutMs = 240000 } = {},
) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const job = await fetchJobStatus(jobId);
    onProgress?.(job);
    if (job.status === 'partial_ready' && job.notebook && onPartialReady) {
      onPartialReady(job);
      return job;
    }
    if (job.status === 'completed') {
      return job;
    }
    if (job.status === 'failed') {
      throw new Error(job.error || 'Notebook generation failed');
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error('Timed out waiting for notebook generation');
}

export async function fetchOrCreateSession(notebookId) {
  const res = await fetch(resolveApiUrl(`/api/notebooks/${encodeURIComponent(notebookId)}/session`), {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Session fetch failed (${res.status})`);
  return res.json();
}

export async function patchSession(sessionId, patch) {
  const res = await fetch(resolveApiUrl(`/api/sessions/${encodeURIComponent(sessionId)}`), {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Session update failed (${res.status})`);
  return res.json();
}

export async function submitFeedback(payload) {
  const res = await fetch(resolveApiUrl('/api/feedback'), {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Feedback failed (${res.status})`);
  }
  return res.json();
}
