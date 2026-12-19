import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { assessAnswerApi, graphExplainApi, speakTextApi } from '../../services/api';
import {
  isVoiceSupported,
  pauseAudio,
  pauseSpeech,
  playAudioBlob,
  resumeAudio,
  resumeSpeech,
  segmentTextForSpeech,
  speakText,
  stopAudio,
  stopSpeech,
} from '../../utils/voiceEngine';

export default function BuilderInstructorPanel({
  circuitName,
  graph,
  seqState,
  simResult,
  simulationVersion,
  onActiveStepNodeChange,
}) {
  const [mode, setMode] = useState('live'); // 'live' | 'step'
  const [stepIndex, setStepIndex] = useState(0);
  const [stepPaused, setStepPaused] = useState(false);
  const [level, setLevel] = useState('standard'); // 'standard' | 'simplified' | 'technical'
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Interactive Assessment state
  const [studentAnswer, setStudentAnswer] = useState('');
  const [assessment, setAssessment] = useState(null);
  const [assessLoading, setAssessLoading] = useState(false);

  // Audio playback state (manual Listen, Pause/Resume, Stop, fallback)
  const [audioState, setAudioState] = useState('idle');
  const [audioMode, setAudioMode] = useState(null);
  const [audioMessage, setAudioMessage] = useState(null);

  const latestVersionRef = useRef(simulationVersion);
  const abortRef = useRef(null);
  const audioAbortRef = useRef(null);
  const ttsSupported = isVoiceSupported();

  latestVersionRef.current = simulationVersion;

  const trace = simResult?.operationTrace || [];

  const stopAllAudio = () => {
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    stopAudio();
    stopSpeech();
    setAudioState('idle');
    setAudioMode(null);
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopAllAudio();
    };
  }, []);

  useEffect(() => {
    if (mode === 'step' && trace.length > 0) {
      const clamped = Math.min(stepIndex, trace.length - 1);
      onActiveStepNodeChange?.(trace[clamped]?.nodeId || null);
    } else {
      onActiveStepNodeChange?.(null);
    }
  }, [mode, stepIndex, trace, onActiveStepNodeChange]);

  const requestExplanation = async ({
    targetMode = mode,
    targetStep = stepIndex,
    targetLevel = level,
    customQuestion = undefined,
    appendToHistory = false,
  } = {}) => {
    const reqVersion = latestVersionRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    try {
      const res = await graphExplainApi(
        {
          simulationVersion: reqVersion,
          circuitName,
          mode: targetMode,
          stepIndex: targetMode === 'step' ? targetStep : undefined,
          level: targetLevel,
          nodes: graph.nodes,
          wires: graph.wires,
          sequentialState: seqState,
          question: customQuestion || undefined,
          history: history.slice(-6),
        },
        controller.signal
      );

      // Stale-response protection: never overwrite newer circuit state
      if (controller.signal.aborted || res.simulationVersion !== latestVersionRef.current) {
        return;
      }

      setAiResult(res);
      if (appendToHistory && customQuestion) {
        setHistory((prev) =>
          [...prev, { role: 'student', text: customQuestion }, { role: 'tutor', text: res.explanation }].slice(-6)
        );
      }
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      if (reqVersion !== latestVersionRef.current) return;

      const active = targetMode === 'step' ? trace[Math.min(targetStep, Math.max(0, trace.length - 1))] : trace[trace.length - 1];
      setAiResult({
        simulationVersion: reqVersion,
        valid: simResult?.valid ?? true,
        activeStep: active || null,
        explanation: active
          ? `${active.type} (${active.nodeId}) evaluated ${JSON.stringify(active.inputs)} to ${JSON.stringify(active.outputs)}.`
          : 'Simulation updated. Add components and wires to inspect signal flow.',
        hint: 'Check each input pin and follow active high (1) wires.',
        followUpQuestion: 'What happens if you toggle one input switch?',
        source: 'deterministic-fallback',
        provider: 'local',
      });
    } finally {
      if (!controller.signal.aborted && reqVersion === latestVersionRef.current) {
        setLoading(false);
      }
    }
  };

  // Debounced Automatic Live Explanation synchronized to simulationVersion
  useEffect(() => {
    if (mode !== 'live' || stepPaused) return undefined;
    const timer = setTimeout(() => {
      requestExplanation({ targetMode: 'live', targetLevel: level });
    }, 450);
    return () => clearTimeout(timer);
  }, [simulationVersion, mode, level, stepPaused]);

  const handleStepModeStart = () => {
    setMode('step');
    setStepIndex(0);
    setStepPaused(false);
    requestExplanation({ targetMode: 'step', targetStep: 0, targetLevel: level });
  };

  const handleStepMove = (delta) => {
    if (trace.length === 0) return;
    const nextIdx = Math.max(0, Math.min(trace.length - 1, stepIndex + delta));
    setStepIndex(nextIdx);
    requestExplanation({ targetMode: 'step', targetStep: nextIdx, targetLevel: level });
  };

  const handleCheckAssessment = async (e) => {
    e.preventDefault();
    if (!studentAnswer.trim()) return;
    setAssessLoading(true);
    try {
      const res = await assessAnswerApi({
        circuitId: 'custom-builder',
        conceptKey: aiResult?.activeStep?.nodeId || 'custom-output',
        questionType: 'prediction',
        studentAnswer: studentAnswer.trim(),
        nodes: graph.nodes,
        wires: graph.wires,
        sequentialState: seqState,
      });
      setAssessment(res);
    } catch {
      const firstProbe = Object.values(simResult?.probeOutputs || {})[0];
      const expected = String(firstProbe?.value ?? 0);
      const isCorrect = studentAnswer.trim() === expected;
      setAssessment({
        isCorrect,
        expectedAnswer: expected,
        explanation: isCorrect
          ? `Verified: deterministic output is ${expected}.`
          : `Incorrect. Deterministic simulation produced ${expected}, not ${studentAnswer.trim()}.`,
        hint: 'Trace the input values through each gate in the operation trace.',
      });
    } finally {
      setAssessLoading(false);
    }
  };

  const handleListen = async () => {
    if (!aiResult?.explanation || audioState === 'loading') return;
    stopAllAudio();
    setAudioMessage(null);
    const spoken = `${aiResult.explanation} ${aiResult.hint ? `Hint: ${aiResult.hint}` : ''}`.trim();
    const chunks = segmentTextForSpeech(spoken, 900);
    if (!chunks.length) return;

    const controller = new AbortController();
    audioAbortRef.current = controller;
    setAudioState('loading');

    const playBlobAsync = (blob) =>
      new Promise((resolve, reject) => {
        playAudioBlob(blob, {
          onStart: () => setAudioState('playing'),
          onPause: () => setAudioState('paused'),
          onResume: () => setAudioState('playing'),
          onEnd: () => resolve(),
          onError: (msg) => reject(new Error(msg || 'Playback failed.')),
        });
      });

    try {
      for (const chunk of chunks) {
        if (controller.signal.aborted) return;
        const payload = await speakTextApi({ text: chunk }, controller.signal);
        if (controller.signal.aborted) return;
        setAudioMode('external');
        await playBlobAsync(payload.blob);
      }
      if (!controller.signal.aborted) {
        setAudioState('idle');
        setAudioMode(null);
      }
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      if (ttsSupported) {
        setAudioMode('browser');
        setAudioMessage('External expressive TTS unavailable; using browser voice fallback.');
        speakText(spoken, {
          onStart: () => setAudioState('playing'),
          onEnd: () => {
            setAudioState('idle');
            setAudioMode(null);
          },
          onError: () => setAudioState('error'),
        });
      } else {
        setAudioState('error');
        setAudioMessage(err?.message || 'Audio unavailable.');
      }
    }
  };

  return (
    <section className="dashboard-panel" aria-label="AI Circuit Instructor">
      <div className="dashboard-panel-head" style={{ flexWrap: 'wrap' }}>
        <span className="panel-kicker">
          <Sparkles size={15} /> Adaptive AI Instructor • {mode === 'live' ? `Live v${simulationVersion}` : `Step ${Math.min(stepIndex + 1, Math.max(1, trace.length))} of ${Math.max(1, trace.length)}`}
        </span>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {mode === 'live' ? (
            <button type="button" className="button button-small button-secondary" onClick={handleStepModeStart}>
              <Play size={13} /> Step Mode
            </button>
          ) : (
            <>
              <button type="button" className="button button-small button-secondary" onClick={() => handleStepMove(-1)} disabled={stepIndex === 0}>
                <ChevronLeft size={13} /> Prev
              </button>
              <button type="button" className="button button-small button-secondary" onClick={() => handleStepMove(1)} disabled={stepIndex >= trace.length - 1}>
                Next <ChevronRight size={13} />
              </button>
              <button type="button" className="button button-small button-secondary" onClick={() => setStepPaused((p) => !p)}>
                {stepPaused ? <Play size={13} /> : <Pause size={13} />} {stepPaused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" className="button button-small button-secondary" onClick={handleStepModeStart}>
                <RotateCcw size={13} /> Restart
              </button>
              <button type="button" className="button button-small button-primary" onClick={() => setMode('live')}>
                Live Mode
              </button>
            </>
          )}
        </div>
      </div>

      {/* Depth / Quick Explanation Actions */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`button button-small ${level === 'simplified' ? 'button-primary' : 'button-secondary'}`}
          onClick={() => {
            setLevel('simplified');
            requestExplanation({ targetLevel: 'simplified' });
          }}
        >
          Simpler Explanation
        </button>
        <button
          type="button"
          className={`button button-small ${level === 'technical' ? 'button-primary' : 'button-secondary'}`}
          onClick={() => {
            setLevel('technical');
            requestExplanation({ targetLevel: 'technical' });
          }}
        >
          Deeper Technical
        </button>
        <button
          type="button"
          className="button button-small button-secondary"
          onClick={() =>
            requestExplanation({
              customQuestion: 'Why did the active signal and output change here?',
              appendToHistory: true,
            })
          }
        >
          Why Signal Changed
        </button>
        <button
          type="button"
          className="button button-small button-secondary"
          onClick={() =>
            requestExplanation({
              customQuestion: 'Why might this output look wrong or differ from expectation?',
              appendToHistory: true,
            })
          }
        >
          Why Output Wrong?
        </button>
      </div>

      {/* Explanation Body */}
      <div className="ai-explain-card">
        <div className="ai-explain-meta mono">
          {loading ? 'ANALYZING VERIFIED TRACE…' : `${(aiResult?.provider || 'deterministic').toUpperCase()} • v${aiResult?.simulationVersion || simulationVersion}`}
        </div>
        <p style={{ marginTop: '8px' }}>
          {aiResult?.explanation || 'Interact with the circuit to receive a verified explanation.'}
        </p>
        {aiResult?.hint && (
          <p className="ai-followup">
            <strong>Hint:</strong> {aiResult.hint}
          </p>
        )}
        {aiResult?.followUpQuestion && (
          <p className="ai-followup">
            <strong>Check:</strong> {aiResult.followUpQuestion}
          </p>
        )}
        {aiResult?.misconceptionNote && (
          <p className="voice-error-note" style={{ marginTop: '6px' }}>
            {aiResult.misconceptionNote}
          </p>
        )}

        {/* Voice Playback Controls (Manual, Never Auto-Plays) */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap' }}>
          {audioState === 'idle' || audioState === 'error' ? (
            <button type="button" className="button button-small button-secondary" onClick={handleListen} disabled={!aiResult?.explanation}>
              <Volume2 size={14} /> Listen
            </button>
          ) : (
            <>
              {(audioState === 'playing' || audioState === 'paused') && (
                <button
                  type="button"
                  className="button button-small button-secondary"
                  onClick={() => {
                    if (audioState === 'playing') {
                      if (audioMode === 'external') pauseAudio();
                      else pauseSpeech();
                      setAudioState('paused');
                    } else {
                      if (audioMode === 'external') resumeAudio();
                      else resumeSpeech();
                      setAudioState('playing');
                    }
                  }}
                >
                  {audioState === 'paused' ? 'Resume Voice' : 'Pause Voice'}
                </button>
              )}
              <button type="button" className="button button-small button-secondary" onClick={stopAllAudio}>
                <VolumeX size={14} /> Stop Voice
              </button>
            </>
          )}
          {audioState === 'loading' && <span className="mono">Generating audio…</span>}
          {audioMessage && <span className="ai-explain-meta">{audioMessage}</span>}
        </div>
      </div>

      {/* Follow-up Question & Quick Assessment */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!question.trim()) return;
            const q = question.trim();
            setQuestion('');
            requestExplanation({ customQuestion: q, appendToHistory: true });
          }}
          style={{ display: 'flex', gap: '8px' }}
        >
          <input
            type="text"
            className="builder-name-input"
            style={{ flex: 1, minWidth: 0 }}
            placeholder="Ask a follow-up question..."
            aria-label="Follow-up question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button type="submit" className="button button-small button-primary">
            Ask
          </button>
        </form>

        <form onSubmit={handleCheckAssessment} style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            className="builder-name-input"
            style={{ flex: 1, minWidth: 0 }}
            placeholder="Predict probe output (0 or 1)..."
            aria-label="Predict probe output"
            value={studentAnswer}
            onChange={(e) => setStudentAnswer(e.target.value)}
          />
          <button type="submit" className="button button-small button-secondary" disabled={assessLoading}>
            Check Answer
          </button>
        </form>
      </div>

      {assessment && (
        <div className={`status-banner ${assessment.isCorrect ? '' : 'is-error'}`} role="status">
          <span>
            {assessment.explanation} {assessment.inferredMisconception || ''}
          </span>
        </div>
      )}
    </section>
  );
}
