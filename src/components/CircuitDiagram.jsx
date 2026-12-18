import { useState } from 'react';
import Mux4to1Diagram from './circuits/diagrams/Mux4to1Diagram';
import FullAdderDiagram from './circuits/diagrams/FullAdderDiagram';
import Adder4BitDiagram from './circuits/diagrams/Adder4BitDiagram';
import FullSubtractorDiagram from './circuits/diagrams/FullSubtractorDiagram';
import Subtractor4BitDiagram from './circuits/diagrams/Subtractor4BitDiagram';
import ArithmeticUnitDiagram from './circuits/diagrams/ArithmeticUnitDiagram';

export default function CircuitDiagram({
  circuit,
  result,
  highlightedOperation = null,
  onToggleBit,
  onToggleNibbleBit,
  onCycleOperation,
}) {
  const [inspectText, setInspectText] = useState(null);

  const highlightCss = highlightedOperation
    ? `
      #${highlightedOperation.svgElementId} .svg-gate-body,
      #${highlightedOperation.svgElementId}.svg-gate-body {
        stroke: var(--accent) !important;
        stroke-width: 3px !important;
        filter: drop-shadow(0 0 8px var(--accent-glow));
      }
      ${(highlightedOperation.wireIds || [])
        .map(
          (wId) => `
        #${wId} .svg-wire {
          stroke: var(--accent) !important;
          stroke-width: 3.4px !important;
          opacity: 1 !important;
          filter: drop-shadow(0 0 6px var(--accent-glow));
        }
      `
        )
        .join('\n')}
    `
    : '';

  return (
    <div
      className={['diagram-card', `diagram-${circuit.id}`].filter(Boolean).join(' ')}
      data-highlighted-gate={highlightedOperation?.svgElementId || ''}
    >
      {highlightCss && <style>{highlightCss}</style>}
      <div className="diagram-label">
        <span className="mono">INTERACTIVE SCHEMATIC — {circuit.name.toUpperCase()}</span>
        <span className="mono">1 = ELECTRIC LIME • 0 = MUTED</span>
      </div>
      <div className="diagram-viewport" role="region" aria-label={`${circuit.name} interactive schematic`}>
        {circuit.id === 'mux-4to1' && (
          <Mux4to1Diagram result={result} onInspect={setInspectText} onToggleBit={onToggleBit} />
        )}
        {circuit.id === 'full-adder' && (
          <FullAdderDiagram result={result} onInspect={setInspectText} onToggleBit={onToggleBit} />
        )}
        {circuit.id === 'adder-4bit' && (
          <Adder4BitDiagram
            result={result}
            onInspect={setInspectText}
            onToggleBit={onToggleBit}
            onToggleNibbleBit={onToggleNibbleBit}
          />
        )}
        {circuit.id === 'full-subtractor' && (
          <FullSubtractorDiagram
            result={result}
            onInspect={setInspectText}
            onToggleBit={onToggleBit}
          />
        )}
        {circuit.id === 'subtractor-4bit' && (
          <Subtractor4BitDiagram
            result={result}
            onInspect={setInspectText}
            onToggleNibbleBit={onToggleNibbleBit}
          />
        )}
        {circuit.id === 'arithmetic-unit' && (
          <ArithmeticUnitDiagram
            result={result}
            onInspect={setInspectText}
            onToggleNibbleBit={onToggleNibbleBit}
            onCycleOperation={onCycleOperation}
          />
        )}
      </div>
      <div className="diagram-inspector" role="status" aria-live="polite">
        <span>
          <strong>SIGNAL INSPECTOR:</strong>{' '}
          {highlightedOperation
            ? `Step ${highlightedOperation.stepIndex + 1}: ${highlightedOperation.expression}`
            : inspectText || 'Click any input or selector node on the schematic to toggle 0/1, or hover gates to inspect.'}
        </span>
      </div>
    </div>
  );
}
