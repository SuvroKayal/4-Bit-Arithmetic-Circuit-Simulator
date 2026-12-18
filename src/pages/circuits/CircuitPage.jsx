import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronRight,
  GraduationCap,
  Hammer,
  RotateCcw,
  Table2,
} from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import NotFoundPage from '../workspace/NotFoundPage';
import CircuitDiagram from '../../components/CircuitDiagram';
import InputControls from '../../components/circuits/InputControls';
import PredictionResultStrip from '../../components/circuits/PredictionResultStrip';
import StepLearningPanel from '../../components/circuits/StepLearningPanel';
import TruthTable from '../../components/circuits/TruthTable';
import ChallengesPanel from '../../components/circuits/ChallengesPanel';
import InstructorPanel from '../../components/circuits/InstructorPanel';
import { circuits, getCircuit } from '../../data';
import { defaultInputs, engineMap } from '../../circuitEngine';
import { simulateCircuitApi, validateCircuitInputs } from '../../services/api';
import { buildCircuitSearchParams, parseCircuitSearchParams } from '../../utils/circuitUrlParams';
import { markCircuitVisited } from '../../utils/progressStore';
import { createLessonPlan } from '../../utils/instructorOrchestrator';

const OPS = ['add', 'sub', 'inc', 'dec'];

function comparePrediction(circuit, prediction, result) {
  if (!result?.outputs) return null;
  const o = result.outputs;
  const specs =
    circuit.id === 'mux-4to1'
      ? [{ key: 'y', label: 'Y', actual: String(o.y) }]
      : circuit.id === 'full-adder'
        ? [
            { key: 'sum', label: 'Sum', actual: String(o.sum) },
            { key: 'cout', label: 'Cout', actual: String(o.cout) },
          ]
        : circuit.id === 'adder-4bit'
          ? [
              { key: 'sum', label: 'Sum[3:0]', actual: o.sum.toString(2).padStart(4, '0') },
              { key: 'cout', label: 'Cout', actual: String(o.cout) },
            ]
          : circuit.id === 'full-subtractor'
            ? [
                { key: 'difference', label: 'Diff', actual: String(o.difference) },
                { key: 'bout', label: 'Bout', actual: String(o.bout) },
              ]
            : circuit.id === 'subtractor-4bit'
              ? [
                  { key: 'difference', label: 'Diff[3:0]', actual: o.difference.toString(2).padStart(4, '0') },
                  { key: 'borrow', label: 'Borrow', actual: String(o.borrow) },
                ]
              : [
                  { key: 'result', label: 'Result[3:0]', actual: o.result.toString(2).padStart(4, '0') },
                  {
                    key: 'flag',
                    label: o.flagLabel === 'borrow / underflow' ? 'Borrow' : 'Carry',
                    actual: String(o.flag),
                  },
                ];

  const provided = specs.filter((s) => (prediction[s.key] ?? '').trim() !== '');
  if (provided.length === 0) return null;

  const isFourBitCircuit = ['adder-4bit', 'subtractor-4bit', 'arithmetic-unit'].includes(circuit.id);
  const mismatches = provided.filter((s) => {
    const isFourBitField =
      isFourBitCircuit && (s.key === 'sum' || s.key === 'difference' || s.key === 'result');
    const exp = isFourBitField ? prediction[s.key].padStart(4, '0') : prediction[s.key];
    return exp !== s.actual;
  });

  if (mismatches.length === 0) {
    return {
      matched: true,
      headline: 'Prediction matched!',
      explanation: `Your expected ${provided.map((p) => `${p.label} = ${p.actual}`).join(' and ')} matches the circuit output.`,
    };
  }

  const diffText = mismatches
    .map((m) => `expected ${m.label} = ${prediction[m.key]}, actual ${m.label} = ${m.actual}`)
    .join('; ');

  return {
    matched: false,
    headline: 'Close — let’s trace why',
    explanation: `You ${diffText}. Use the Step button below to follow how each gate arrived at the actual output.`,
  };
}

export default function CircuitPage() {
  const { circuitId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const circuit = getCircuit(circuitId);

  const initialParsed = circuit ? parseCircuitSearchParams(circuit.id, searchParams) : { inputs: null, error: null };

  const [inputs, setInputs] = useState(() =>
    initialParsed.inputs || { ...(defaultInputs[circuitId] || defaultInputs['mux-4to1']) }
  );
  const [urlError, setUrlError] = useState(() => initialParsed.error);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => initialParsed.error);
  const [prediction, setPrediction] = useState({});
  const [predictionStatus, setPredictionStatus] = useState(null);
  const [stepIndex, setStepIndex] = useState(-1);
  const [activeTab, setActiveTab] = useState('theory');
  const [instructorMode, setInstructorMode] = useState(null);
  const [instructorPhase, setInstructorPhase] = useState('intro');
  const [instructorStepIndex, setInstructorStepIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  useEffect(() => {
    if (!circuit) return;
    markCircuitVisited(circuit.id);
    setResult(null);
    setPrediction({});
    setPredictionStatus(null);
    setStepIndex(-1);
    setActiveTab('theory');
    setInstructorMode(null);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  }, [circuit?.id]);

  // Sync URLSearchParams -> inputs (supports initial shareable links & browser back/forward)
  const searchKey = searchParams.toString();
  useEffect(() => {
    if (!circuit) return;
    const parsed = parseCircuitSearchParams(circuit.id, searchParams);
    if (parsed.error) {
      setUrlError(parsed.error);
      setError(parsed.error);
      setResult(null);
      return;
    }
    setUrlError(null);
    setInputs((prev) => {
      const same = Object.keys(parsed.inputs).every((k) => prev[k] === parsed.inputs[k]);
      return same ? prev : parsed.inputs;
    });
  }, [circuit?.id, searchKey]);

  const applyInputs = useCallback(
    (updater) => {
      if (!circuit) return;
      const next = typeof updater === 'function' ? updater(inputs) : updater;
      setInputs(next);
      setUrlError(null);
      const nextParams = buildCircuitSearchParams(circuit.id, next);
      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams);
      }
    },
    [circuit?.id, inputs, searchParams, setSearchParams]
  );

  const executeSimulation = useCallback(
    async (targetInputs, signal, shouldCompare = false) => {
      if (!circuit) return;
      const validationError = validateCircuitInputs(circuit.id, targetInputs);
      if (validationError) {
        setError(validationError);
        setResult(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await simulateCircuitApi(circuit.id, targetInputs, signal);
        if (!signal?.aborted) {
          setResult(data);
          setLoading(false);
          if (shouldCompare) {
            setPredictionStatus(comparePrediction(circuit, prediction, data));
          }
        }
        return data;
      } catch (err) {
        if (signal?.aborted || err.name === 'AbortError') return null;
        setLoading(false);
        if (err.status) {
          setError(err.message);
          setResult(null);
          return null;
        } else {
          setError('Backend simulation service is unavailable. Showing local offline fallback.');
          const fallback = engineMap[circuit.id](targetInputs);
          setResult(fallback);
          if (shouldCompare) {
            setPredictionStatus(comparePrediction(circuit, prediction, fallback));
          }
          return fallback;
        }
      }
    },
    [circuit, prediction]
  );

  // Keep SVG schematic synced whenever valid inputs or circuit change
  useEffect(() => {
    if (!circuit || urlError) return undefined;
    const controller = new AbortController();
    setPredictionStatus(null);
    setStepIndex(-1);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
    executeSimulation(inputs, controller.signal, false);
    return () => controller.abort();
  }, [circuit?.id, inputs, urlError]);

  if (!circuit) {
    return (
      <WorkspaceLayout>
        <NotFoundPage />
      </WorkspaceLayout>
    );
  }

  const index = circuits.findIndex((item) => item.id === circuit.id);
  const prev = circuits[(index + circuits.length - 1) % circuits.length];
  const next = circuits[(index + 1) % circuits.length];
  const resetAll = () => {
    applyInputs({ ...defaultInputs[circuit.id] });
    setPrediction({});
    setPredictionStatus(null);
    setStepIndex(-1);
  };

  const handleToggleBit = (key) => {
    applyInputs((current) => ({ ...current, [key]: current[key] ? 0 : 1 }));
  };

  const handleToggleNibbleBit = (key, bitPos) => {
    applyInputs((current) => ({ ...current, [key]: (current[key] ?? 0) ^ (1 << bitPos) }));
  };

  const handleCycleOperation = () => {
    applyInputs((current) => {
      const nextIdx = (OPS.indexOf(current.operation || 'add') + 1) % OPS.length;
      return { ...current, operation: OPS[nextIdx] };
    });
  };

  const operationMap = result?.operationMap || [];
  const lesson = useMemo(() => createLessonPlan(circuit, result), [circuit, result]);

  const startInstructor = (mode) => {
    setStepIndex(-1);
    setInstructorMode(mode);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  };

  const stopInstructor = () => {
    setInstructorMode(null);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  };

  const advanceInstructor = useCallback(() => {
    if (!lesson) return;
    if (instructorPhase === 'intro') {
      setInstructorPhase('step');
      setInstructorStepIndex(0);
    } else if (instructorPhase === 'step') {
      if (instructorStepIndex + 1 < lesson.steps.length) {
        setInstructorStepIndex((i) => i + 1);
      } else {
        setInstructorPhase('summary');
      }
    }
  }, [lesson, instructorPhase, instructorStepIndex]);

  const prevInstructor = useCallback(() => {
    if (instructorPhase === 'summary' && lesson) {
      setInstructorPhase('step');
      setInstructorStepIndex(Math.max(0, lesson.steps.length - 1));
    } else if (instructorPhase === 'step') {
      if (instructorStepIndex > 0) {
        setInstructorStepIndex((i) => i - 1);
      } else {
        setInstructorPhase('intro');
      }
    }
  }, [lesson, instructorPhase, instructorStepIndex]);

  const replayInstructor = () => {
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  };

  useEffect(() => {
    if (
      instructorMode !== 'guided' ||
      isPaused ||
      instructorPhase === 'summary' ||
      !lesson ||
      voiceEnabled
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      advanceInstructor();
    }, 2600);
    return () => clearTimeout(timer);
  }, [instructorMode, isPaused, instructorPhase, instructorStepIndex, lesson, voiceEnabled, advanceInstructor]);

  const highlightedOperation =
    instructorMode && instructorPhase === 'step' && lesson?.steps[instructorStepIndex]
      ? lesson.steps[instructorStepIndex].operation
      : stepIndex >= 0 && stepIndex < operationMap.length
        ? operationMap[stepIndex]
        : null;

  return (
    <WorkspaceLayout>
      <main className="simulator-page">
        <div className="simulator-breadcrumb">
          <Link to="/app/circuits">Circuit library</Link>
          <ChevronRight size={14} />
          <span>{circuit.name}</span>
        </div>

        {/* 1. Circuit Title & One-Line Purpose */}
        <header className="simulator-heading">
          <div>
            <span className="eyebrow">{circuit.category}</span>
            <h1>{circuit.name}</h1>
            <p>{circuit.description}</p>
          </div>
          <div className="simulator-nav">
            <button
              type="button"
              onClick={() => navigate(`/app/circuit/${prev.id}`)}
              aria-label="Previous circuit"
            >
              ←
            </button>
            <span>{String(index + 1).padStart(2, '0')} / 06</span>
            <button
              type="button"
              onClick={() => navigate(`/app/circuit/${next.id}`)}
              aria-label="Next circuit"
            >
              →
            </button>
          </div>
        </header>

        {/* LUMEN Instructor Entry Bar */}
        <section className="instructor-entry-bar" aria-label="LUMEN Instructor launcher">
          <div className="instructor-entry-copy">
            <GraduationCap size={18} />
            <span>
              <strong>LUMEN Instructor</strong> — Walk through every gate step-by-step or test yourself interactively.
            </span>
          </div>
          <div className="instructor-entry-actions">
            <button
              type="button"
              className={`button button-small ${instructorMode === 'guided' ? 'button-primary' : 'button-secondary'}`}
              onClick={() => startInstructor('guided')}
            >
              Guided Mode
            </button>
            <button
              type="button"
              className={`button button-small ${instructorMode === 'interactive' ? 'button-primary' : 'button-secondary'}`}
              onClick={() => startInstructor('interactive')}
            >
              Interactive Mode
            </button>
          </div>
        </section>

        <InstructorPanel
          mode={instructorMode}
          lesson={lesson}
          result={result}
          phase={instructorPhase}
          stepIndex={instructorStepIndex}
          isPaused={isPaused}
          voiceEnabled={voiceEnabled}
          onToggleVoice={() => setVoiceEnabled((v) => !v)}
          onPause={() => setIsPaused(true)}
          onResume={() => setIsPaused(false)}
          onReplay={replayInstructor}
          onPrev={prevInstructor}
          onNext={advanceInstructor}
          onStop={stopInstructor}
        />

        {error && (
          <div className="status-banner is-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* 2. Input Controls */}
        <section className="sim-panel sim-controls-bar" aria-label="Circuit inputs">
          <div className="sim-panel-head">
            <div>
              <span className="panel-kicker">Inputs</span>
              <h2>Set input signals</h2>
            </div>
            <button type="button" className="reset-button" onClick={resetAll}>
              <RotateCcw size={15} /> Reset
            </button>
          </div>
          <InputControls circuit={circuit} inputs={inputs} setInputs={applyInputs} />
          <div className="example-row">
            <span className="control-label">Presets</span>
            {circuit.examples.map((ex) => (
              <button
                type="button"
                key={ex.label}
                onClick={() => applyInputs({ ...ex.values })}
              >
                {ex.label} <ArrowRight size={14} />
              </button>
            ))}
          </div>
        </section>

        {/* 3. Interactive Circuit Schematic (Visual Centre) */}
        <section className="simulator-stage-hero" aria-label="Interactive circuit schematic">
          <CircuitDiagram
            circuit={circuit}
            result={result}
            highlightedOperation={highlightedOperation}
            onToggleBit={handleToggleBit}
            onToggleNibbleBit={handleToggleNibbleBit}
            onCycleOperation={handleCycleOperation}
          />
        </section>

        {/* 4. Prediction and Result Strip */}
        <PredictionResultStrip
          circuit={circuit}
          result={result}
          prediction={prediction}
          setPrediction={setPrediction}
          predictionStatus={predictionStatus}
          loading={loading}
          onRunCircuit={() => executeSimulation(inputs, undefined, true)}
        />

        {/* 5. Step-by-Step Learning Controls */}
        <StepLearningPanel
          operationMap={operationMap}
          stepIndex={stepIndex}
          onStartOrNext={() =>
            setStepIndex((i) => (i < 0 ? 0 : Math.min(operationMap.length - 1, i + 1)))
          }
          onPrev={() => setStepIndex((i) => Math.max(0, i - 1))}
          onReplay={() => setStepIndex(0)}
          onReset={() => setStepIndex(-1)}
        />

        {/* 6. Tabs: Theory | Truth Table | Challenges */}
        <section className="aside-card simulator-tabs-section" aria-label="Learning resources">
          <div className="lab-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'theory'}
              className={activeTab === 'theory' ? 'active' : ''}
              onClick={() => setActiveTab('theory')}
            >
              <BookOpen size={15} /> Theory
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'truth-table'}
              className={activeTab === 'truth-table' ? 'active' : ''}
              onClick={() => setActiveTab('truth-table')}
            >
              <Table2 size={15} /> Truth Table
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'challenges'}
              className={activeTab === 'challenges' ? 'active' : ''}
              onClick={() => setActiveTab('challenges')}
            >
              <Hammer size={15} /> Challenges
            </button>
          </div>

          {activeTab === 'theory' && (
            <div className="tab-panel" role="tabpanel">
              <h3>Working Principle</h3>
              <p>{circuit.principle}</p>
              <div className="rule-box">
                <span className="mono">BOOLEAN / ARITHMETIC RULE</span>
                <strong>{circuit.rule}</strong>
              </div>
              <p className="aside-why">{circuit.why}</p>
            </div>
          )}

          {activeTab === 'truth-table' && (
            <div className="tab-panel" role="tabpanel">
              <TruthTable
                circuit={circuit}
                currentInputs={inputs}
                onSelectRow={(rowInput) => applyInputs({ ...rowInput })}
              />
            </div>
          )}

          {activeTab === 'challenges' && (
            <div className="tab-panel" role="tabpanel">
              <ChallengesPanel
                circuitId={circuit.id}
                onCheckChallenge={() => executeSimulation(inputs, undefined, false)}
              />
            </div>
          )}
        </section>
      </main>
    </WorkspaceLayout>
  );
}
