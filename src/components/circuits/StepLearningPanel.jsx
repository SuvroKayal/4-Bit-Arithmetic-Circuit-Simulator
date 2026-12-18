import { ChevronLeft, ChevronRight, Footprints, RotateCcw } from 'lucide-react';

function formatSignalMap(obj) {
  if (!obj) return '—';
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function explainOperation(op) {
  if (!op) return '';
  const stageText = op.stage && op.stage.startsWith('stage-')
    ? `In Stage ${op.stage.replace('stage-', '')}, `
    : '';
  switch (op.gateType) {
    case 'MUX':
      return `${stageText}the multiplexer routes the selected channel based on its selector bits: ${op.expression}.`;
    case 'XOR':
      return `${stageText}the XOR gate outputs 1 only when its inputs differ: ${op.expression}.`;
    case 'AND':
      return `${stageText}the AND gate outputs 1 only when all inputs are 1: ${op.expression}.`;
    case 'OR':
      return `${stageText}the OR gate outputs 1 when at least one input is 1: ${op.expression}.`;
    case 'NOT':
      return `${stageText}the NOT inverter flips the input bit: ${op.expression}.`;
    case 'FA':
      return `${stageText}the full-adder cell combines A, B, and incoming carry: ${op.expression}.`;
    case 'FS':
      return `${stageText}the full-subtractor cell subtracts B and incoming borrow from A: ${op.expression}.`;
    default:
      return op.expression;
  }
}

export default function StepLearningPanel({
  operationMap,
  stepIndex,
  onStartOrNext,
  onPrev,
  onReplay,
  onReset,
}) {
  const ops = Array.isArray(operationMap) ? operationMap : [];
  const hasOps = ops.length > 0;
  const activeOp = stepIndex >= 0 && stepIndex < ops.length ? ops[stepIndex] : null;

  return (
    <section className="step-learning-panel" aria-label="Step-by-step gate learning">
      <div className="step-panel-head">
        <div>
          <span className="panel-kicker">Step-by-step gate trace</span>
          <h2>
            {activeOp
              ? `Step ${stepIndex + 1} of ${ops.length} — ${activeOp.gateType} (${activeOp.operationId})`
              : 'Walk through the circuit gate by gate'}
          </h2>
        </div>
        <div className="step-controls">
          <button
            type="button"
            className="button button-small button-primary"
            onClick={onStartOrNext}
            disabled={!hasOps || stepIndex >= ops.length - 1}
          >
            <Footprints size={14} /> {stepIndex < 0 ? 'Step' : 'Next'}
          </button>
          <button
            type="button"
            className="button button-small button-secondary"
            onClick={onPrev}
            disabled={!hasOps || stepIndex <= 0}
          >
            <ChevronLeft size={14} /> Previous
          </button>
          <button
            type="button"
            className="button button-small button-secondary"
            onClick={onReplay}
            disabled={!hasOps}
          >
            Replay
          </button>
          <button
            type="button"
            className="button button-small button-secondary"
            onClick={onReset}
            disabled={stepIndex < 0}
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {!hasOps ? (
        <p className="step-empty-note">
          Step-by-step operation mapping requires the FastAPI backend connection.
        </p>
      ) : activeOp ? (
        <div className="step-active-card">
          <div className="step-meta-row mono">
            <span>STAGE: {activeOp.stage || 'core'}</span>
            <span>GATE: {activeOp.gateType}</span>
            <span>SVG ID: #{activeOp.svgElementId}</span>
          </div>
          <div className="step-signals-grid">
            <div className="step-signal-box">
              <span className="control-label">Input signals</span>
              <strong className="mono">{formatSignalMap(activeOp.inputs)}</strong>
            </div>
            <div className="step-signal-box">
              <span className="control-label">Operation output</span>
              <strong className="mono">{formatSignalMap(activeOp.output)}</strong>
            </div>
          </div>
          <p className="step-explanation">{explainOperation(activeOp)}</p>
        </div>
      ) : (
        <p className="step-empty-note">
          Click <strong>Step</strong> to highlight the first gate and trace signal propagation through the schematic.
        </p>
      )}
    </section>
  );
}
