// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.jsx';

describe('Intro, Legal, Home Workspace, and Telegram Feedback UI', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/api/health')) {
          return { ok: true, json: async () => ({ status: 'ok', narration_ready: true }) };
        }
        if (String(url).includes('/api/auth/config')) {
          return { ok: true, json: async () => ({ google_enabled: false, google_client_id: '' }) };
        }
        if (String(url).includes('/api/history')) {
          return { ok: true, json: async () => [] };
        }
        if (String(url).includes('/api/feedback')) {
          return {
            ok: true,
            json: async () => ({
              feedback_id: 'fb_ui_1',
              saved: true,
              telegram_delivered: true,
              status_message: 'Thank you! Your feedback has been sent directly to the creator.',
            }),
          };
        }
        return { ok: true, json: async () => ({}) };
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders Intro page without leaking model tags and navigates across Legal & Workspace', async () => {
    const { container } = render(<App />);

    expect(
      screen.getByText(/Like a real mathematics teacher sitting beside you/i),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Get started for free/i }).length).toBeGreaterThanOrEqual(2);

    // Ensure underlying model tags are never exposed to end users
    const bodyLower = container.textContent.toLowerCase();
    for (const modelTag of ['gemini', 'helium', 'bulbul', 'sarvam', 'kokoro']) {
      expect(bodyLower).not.toContain(modelTag);
    }

    // Legal footer links navigate cleanly to Privacy Policy & Terms of Service
    fireEvent.click(screen.getByRole('link', { name: /Privacy Policy/i }));
    expect(screen.getByRole('heading', { name: /Privacy Policy/i })).toBeInTheDocument();
    expect(screen.getByText(/No Sale of Personal Data/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Terms of Service/i }));
    expect(screen.getByRole('heading', { name: /Terms of Service/i })).toBeInTheDocument();

    // Get started for free opens the question workspace Home screen
    fireEvent.click(screen.getByRole('button', { name: /Get started for free/i }));
    await waitFor(() => {
      expect(screen.getByText(/What math problem shall we solve today\?/i)).toBeInTheDocument();
    });
    expect(container.textContent.toLowerCase()).not.toContain('bulbul');

    // Hinglish toggle & starter prompt populate workspace composer
    fireEvent.click(screen.getByRole('button', { name: 'Hinglish' }));
    fireEvent.click(screen.getByText(/Tangent to a Parabola/i));
    const textarea = screen.getByPlaceholderText(/Ask any math question/i);
    expect(textarea.value).toMatch(/parabola/i);
  });

  it('opens FeedbackModal, submits rating + message, and confirms Telegram delivery', async () => {
    render(<App />);

    // Open Feedback modal from Intro header button
    fireEvent.click(screen.getAllByRole('button', { name: /Feedback/i })[0]);
    expect(screen.getByRole('dialog', { name: /Send product feedback/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Rate 4 out of 5 stars/i }));
    fireEvent.click(screen.getByRole('button', { name: /Bug Report/i }));
    fireEvent.change(
      screen.getByPlaceholderText(/Tell us what helped/i),
      { target: { value: 'The hand pointer and Hinglish narration feel very clear!' } },
    );

    fireEvent.click(screen.getByRole('button', { name: /Send Feedback/i }));

    await waitFor(() => {
      expect(screen.getByText(/Feedback received!/i)).toBeInTheDocument();
    });
  });
});
