import React, { useEffect, useState } from 'react';
import { fetchJobStatus } from './api/client.js';
import { FeedbackModal } from './components/feedback/FeedbackModal.jsx';
import { getDemoNotebook, SAMPLE_NOTEBOOK } from './data/sampleNotebook.js';
import { Home } from './pages/Home.jsx';
import { Intro } from './pages/Intro.jsx';
import { LearningSession } from './pages/LearningSession.jsx';
import { Legal } from './pages/Legal.jsx';

export default function App() {
  const [activeNotebook, setActiveNotebook] = useState(SAMPLE_NOTEBOOK);
  const [isBackendSession, setIsBackendSession] = useState(false);
  const [pendingJobId, setPendingJobId] = useState(null);
  const [screen, setScreen] = useState('intro'); // 'intro' | 'home' | 'session' | 'legal'
  const [legalSection, setLegalSection] = useState('privacy');
  const [feedbackState, setFeedbackState] = useState({
    open: false,
    pageContext: 'intro',
    notebookId: null,
    questionPreview: null,
  });

  useEffect(() => {
    if (!pendingJobId) return undefined;
    let active = true;
    const pollRemaining = async () => {
      while (active) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!active) break;
        try {
          const job = await fetchJobStatus(pendingJobId);
          if (!active) break;
          if (job.status === 'completed' && job.notebook) {
            setActiveNotebook(job.notebook);
            setPendingJobId(null);
            break;
          }
          if (job.status === 'failed') {
            setPendingJobId(null);
            break;
          }
        } catch {
          // Retry on transient network hiccup
        }
      }
    };
    pollRemaining();
    return () => {
      active = false;
    };
  }, [pendingJobId]);
  const openFeedback = ({
    pageContext = screen,
    notebookId = null,
    questionPreview = null,
  } = {}) => {
    setFeedbackState({ open: true, pageContext, notebookId, questionPreview });
  };

  const navigate = (nextScreen) => {
    setScreen(nextScreen);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleOpenDemo = ({ language = 'en' } = {}) => {
    setActiveNotebook(getDemoNotebook(language));
    setIsBackendSession(false);
    navigate('session');
  };

  const handleOpenLegal = (section = 'privacy') => {
    setLegalSection(section);
    navigate('legal');
  };

  return (
    <>
      {screen === 'intro' && (
        <Intro
          onGetStarted={() => navigate('home')}
          onStartDemo={() => handleOpenDemo({ language: 'en' })}
          onOpenLegal={handleOpenLegal}
          onOpenFeedback={() => openFeedback({ pageContext: 'intro' })}
        />
      )}

      {screen === 'legal' && (
        <Legal
          activeSection={legalSection}
          onSelectSection={setLegalSection}
          onBackIntro={() => navigate('intro')}
          onGetStarted={() => navigate('home')}
        />
      )}

      {screen === 'home' && (
        <Home
          onOpenIntro={() => navigate('intro')}
          onOpenFeedback={() => openFeedback({ pageContext: 'home' })}
          onNotebookReady={(notebook, jobId = null) => {
            setActiveNotebook(notebook);
            setIsBackendSession(true);
            setPendingJobId(jobId);
            navigate('session');
          }}
          onStartOfflineDemo={handleOpenDemo}
        />
      )}

      {screen === 'session' && (
        <LearningSession
          notebookData={activeNotebook}
          isBackendSession={isBackendSession}
          onBackHome={() => navigate('home')}
          onOpenFeedback={() =>
            openFeedback({
              pageContext: 'session',
              notebookId: activeNotebook?.notebook_id || null,
              questionPreview: activeNotebook?.question || null,
            })
          }
        />
      )}

      <FeedbackModal
        isOpen={feedbackState.open}
        onClose={() => setFeedbackState((s) => ({ ...s, open: false }))}
        pageContext={feedbackState.pageContext}
        notebookId={feedbackState.notebookId}
        questionPreview={feedbackState.questionPreview}
      />
    </>
  );
}
