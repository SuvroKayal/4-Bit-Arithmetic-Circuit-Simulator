import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { explainOperationApi } from '../../services/api';
import {
  isVoiceSupported,
  pauseSpeech,
  resumeSpeech,
  speakText,
  stopSpeech,
} from '../../utils/voiceEngine';

export default function InstructorPanel({
  mode,
  lesson,
  result,
  phase,
  stepIndex,
  isPaused,
  voiceEnabled,
  onToggleVoice,
  onPause,
  onResume,
  onReplay,
  onPrev,
  onNext,
  onStop,
}) {
  const [answerInput, setAnswerInput] = useState('');
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [showHint, setShowHint] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('idle');
  const [voiceError, setVoiceError] = useState(null);
  const [aiContent, setAiContent] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const aiAbortRef = useRef(null);

  const totalSteps = lesson?.steps.length || 0;
  const currentStep =
    phase === 'step' && stepIndex >= 0 && stepIndex < totalSteps ? lesson.steps[stepIndex] : null;

  const stepSpeechText =
    phase === 'intro'
      ? lesson?.intro
      : phase === 'summary'
        ? lesson?.summary
        : currentStep?.explanation;

  const activeSpeechText =
    phase === 'step' && aiContent?.explanation ? aiContent.explanation : stepSpeechText;

  useEffect(() => {
    aiAbortRef.current?.abort();
    setAiLoading(false);
    setAnswerInput('');
    setAnswerFeedback(null);
    setShowHint(false);
    setAiContent(null);
    setVoiceError(null);
    return () => {
      aiAbortRef.current?.abort();
    };
  }, [mode, phase, stepIndex, lesson?.circuitId]);

  // Synchronize browser speech synthesis with lesson state using utterance lifecycle events
  useEffect(() => {
    if (!mode || !lesson || !voiceEnabled || !stepSpeechText) {
      stopSpeech();
      setVoiceStatus('idle');
      return undefined;
    }
    if (isPaused) {
      pauseSpeech();
      setVoiceStatus('paused');
      return undefined;
    }

    speakText(stepSpeechText, {
      onStart: () => {
        setVoiceStatus('speaking');
        setVoiceError(null);
      },
      onEnd: () => {
        setVoiceStatus('idle');
        if (mode === 'guided' && phase !== 'summary') {
          onNext();
        }
      },
      onError: (msg) => {
        setVoiceStatus('error');
        setVoiceError(msg);
      },
    });

    return () => {
      stopSpeech();
    };
  }, [mode, lesson?.circuitId, phase, stepIndex, voiceEnabled, stepSpeechText]);

  useEffect(() => {
    if (!voiceEnabled) return;
    if (isPaused) {
      pauseSpeech();
      setVoiceStatus('paused');
    } else if (voiceStatus === 'paused') {
      resumeSpeech();
      setVoiceStatus('speaking');
    }
  }, [isPaused, voiceEnabled]);

  if (!mode) return null;

  if (!lesson) {
    return (
      <section className="instructor-panel" aria-label="LUMEN Instructor">
        <div className="instructor-head">
          <div>
            <span className="panel-kicker">LUMEN Instructor</span>
            <h2>Instructor unavailable offline</h2>
          </div>
          <button type="button" className="reset-button" onClick={onStop}>
            <Square size={14} /> Close
          </button>
        </div>
        <p className="step-empty-note">
          Guided and Interactive Instructor modes require the FastAPI backend operation mapping.
        </p>
      </section>
    );
  }

  const handleRequestAi = async (level = 'standard') => {
    if (!currentStep || !result) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    try {
      const data = await explainOperationApi(
        {
          circuitId: lesson.circuitId,
          circuitName: lesson.circuitName,
          operation: currentStep.operation,
          inputs: result.inputs,
          outputs: result.outputs,
          level,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setAiContent(data);
      }
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      setAiContent({
        explanation: currentStep.explanation,
        hint: currentStep.question.hint,
        followUpQuestion: currentStep.question.prompt,
        source: 'deterministic-fallback',
        provider: 'local',
        fallbackReason: 'Explanation service unreachable; showing deterministic template.',
      });
    } finally {
      if (!controller.signal.aborted) {
        setAiLoading(false);
      }
    }
  };

  const handleReplayVoice = () => {
    if (!activeSpeechText) return;
    speakText(activeSpeechText, {
      onStart: () => {
        setVoiceStatus('speaking');
        setVoiceError(null);
      },
      onEnd: () => setVoiceStatus('idle'),
      onError: (msg) => {
        setVoiceStatus('error');
        setVoiceError(msg);
      },
    });
  };

  const submitInteractiveAnswer = (val) => {
    if (!currentStep) return;
    const normalized = String(val).trim();
    if (!normalized) return;
    const expected = currentStep.question.expectedAnswer;
    const isCorrect = normalized === expected;
    setAnswerFeedback({
      correct: isCorrect,
      message: isCorrect
        ? `Correct! ${currentStep.question.answerExplanation}`
        : `Not quite — expected ${expected}. ${currentStep.question.answerExplanation}`,
    });
  };

  return (
    <section className="instructor-panel" aria-label="LUMEN Instructor">
      <div className="instructor-head">
        <div>
          <span className="panel-kicker">
            LUMEN Instructor • {mode === 'guided' ? 'Guided Mode' : 'Interactive Mode'}
          </span>
          <h2>
            {phase === 'intro'
              ? `Introduction — ${lesson.circuitName}`
              : phase === 'summary'
                ? `Summary — ${lesson.circuitName}`
                : `Operation ${stepIndex + 1} of ${totalSteps}: ${currentStep?.operation.operationId}`}
          </h2>
        </div>

        <div className="step-controls">
          <button
            type="button"
            className={`button button-small ${voiceEnabled ? 'button-primary' : 'button-secondary'}`}
            onClick={onToggleVoice}
            aria-pressed={voiceEnabled}
            disabled={!isVoiceSupported()}
            title={isVoiceSupported() ? 'Toggle voice synthesis' : 'Speech synthesis unsupported'}
          >
            {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {voiceEnabled ? 'Voice On' : 'Voice Off'}
          </button>

          {voiceEnabled && (
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={handleReplayVoice}
            >
              Speak
            </button>
          )}

          {mode === 'guided' && phase !== 'summary' && (
            isPaused ? (
              <button type="button" className="button button-small button-primary" onClick={onResume}>
                <Play size={14} /> Resume
              </button>
            ) : (
              <button type="button" className="button button-small button-secondary" onClick={onPause}>
                <Pause size={14} /> Pause
              </button>
            )
          )}
          <button
            type="button"
            className="button button-small button-secondary"
            onClick={onPrev}
            disabled={phase === 'intro'}
          >
            <ChevronLeft size={14} /> Previous
          </button>
          {mode === 'guided' && (
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={onNext}
              disabled={phase === 'summary'}
            >
              Next <ChevronRight size={14} />
            </button>
          )}
          <button type="button" className="button button-small button-secondary" onClick={onReplay}>
            <RotateCcw size={14} /> Replay
          </button>
          <button
            type="button"
            className="button button-small button-secondary"
            onClick={() => {
              stopSpeech();
              onStop();
            }}
          >
            <Square size={14} /> Stop
          </button>
        </div>
      </div>

      {voiceError && (
        <p className="voice-error-note" role="status">
          Voice notice: {voiceError} You can continue reading below.
        </p>
      )}

      {phase === 'intro' && (
        <div className="instructor-body">
          <p className="instructor-text">{lesson.intro}</p>
          {mode === 'interactive' && (
            <button type="button" className="button button-small button-primary" onClick={onNext}>
              Start First Operation <ChevronRight size={14} />
            </button>
          )}
        </div>
      )}

      {phase === 'step' && currentStep && (
        <div className="instructor-body">
          <div className="step-meta-row mono">
            <span>GATE: {currentStep.operation.gateType}</span>
            <span>SVG: #{currentStep.operation.svgElementId}</span>
            <span>EXPRESSION: {currentStep.operation.expression}</span>
            {voiceEnabled && <span>VOICE: {voiceStatus.toUpperCase()}</span>}
          </div>
          <p className="instructor-text">{currentStep.explanation}</p>

          <div className="ai-explain-bar">
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={() => handleRequestAi('standard')}
              disabled={aiLoading}
            >
              <Sparkles size={14} /> {aiLoading ? 'Explaining...' : 'Explain Operation'}
            </button>
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={() => handleRequestAi('simplified')}
              disabled={aiLoading}
            >
              Simplify Concept
            </button>
          </div>

          {aiContent && (
            <div className="ai-explain-card">
              <div className="ai-explain-meta mono">
                <span>
                  SOURCE: {aiContent.source === 'ai' ? `AI (${aiContent.provider})` : 'DETERMINISTIC FALLBACK'}
                </span>
              </div>
              <p>{aiContent.explanation}</p>
              <p className="ai-followup">
                <strong>Follow-up:</strong> {aiContent.followUpQuestion}
              </p>
            </div>
          )}

          {mode === 'interactive' && (
            <div className="interactive-quiz-box">
              <p className="quiz-prompt">
                <strong>Question:</strong> {currentStep.question.prompt}
              </p>

              <div className="quiz-actions">
                {currentStep.question.answerChoices ? (
                  currentStep.question.answerChoices.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className="button button-small button-secondary"
                      onClick={() => submitInteractiveAnswer(choice)}
                    >
                      {choice}
                    </button>
                  ))
                ) : (
                  <form
                    className="quiz-text-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitInteractiveAnswer(answerInput);
                    }}
                  >
                    <input
                      type="text"
                      value={answerInput}
                      onChange={(e) => setAnswerInput(e.target.value)}
                      placeholder="Enter decimal (0–15)"
                      aria-label="Instructor question answer"
                      className="mono"
                    />
                    <button type="submit" className="button button-small button-primary">
                      Check Answer
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  className="button button-small button-secondary"
                  onClick={() => setShowHint((h) => !h)}
                >
                  <Lightbulb size={14} /> {showHint ? 'Hide Hint' : 'Hint'}
                </button>
              </div>

              {showHint && (
                <div className="challenge-hint">
                  <strong>Hint:</strong> {aiContent?.hint || currentStep.question.hint}
                </div>
              )}

              {answerFeedback && (
                <div
                  className={`prediction-feedback ${answerFeedback.correct ? 'is-match' : 'is-diff'}`}
                  role="status"
                >
                  {answerFeedback.correct ? <CheckCircle2 size={16} /> : <HelpCircle size={16} />}
                  <div>
                    <strong>{answerFeedback.correct ? 'Correct' : 'Review'}</strong>
                    <p>{answerFeedback.message}</p>
                    <button
                      type="button"
                      className="button button-small button-primary continue-btn"
                      onClick={onNext}
                    >
                      Continue <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {phase === 'summary' && (
        <div className="instructor-body">
          <p className="instructor-text">{lesson.summary}</p>
        </div>
      )}
    </section>
  );
}
