import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Copy,
  FolderOpen,
  Move,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import WorkspaceLayout from '../../layouts/WorkspaceLayout';
import BuilderInstructorPanel from '../../components/builder/BuilderInstructorPanel';
import { useAuth } from '../../context/AuthContext';
import {
  deleteSavedCircuitApi,
  listSavedCircuitsApi,
  saveCustomCircuitApi,
} from '../../services/api';
import { COMPONENT_CATEGORIES, COMPONENT_REGISTRY } from '../../simulator/componentRegistry';
import { simulateCircuitGraph } from '../../simulator/graphEngine';

const LOCAL_SAVED_KEY = 'lumen-builder-saved-circuits';

function createInitialGraph() {
  return {
    nodes: [
      { id: 'sw_a', type: 'SWITCH', label: 'A', x: 90, y: 120, rotation: 0, config: { value: 1 } },
      { id: 'sw_b', type: 'SWITCH', label: 'B', x: 90, y: 230, rotation: 0, config: { value: 0 } },
      { id: 'gate_1', type: 'XOR', label: 'XOR1', x: 310, y: 170, rotation: 0, config: {} },
      { id: 'led_y', type: 'PROBE', label: 'Y', x: 540, y: 175, rotation: 0, config: {} },
    ],
    wires: [
      { id: 'w1', fromNode: 'sw_a', fromPin: 'q', toNode: 'gate_1', toPin: 'a' },
      { id: 'w2', fromNode: 'sw_b', fromPin: 'q', toNode: 'gate_1', toPin: 'b' },
      { id: 'w3', fromNode: 'gate_1', fromPin: 'y', toNode: 'led_y', toPin: 'd' },
    ],
  };
}

function getNodeDimensions(spec) {
  const pinRows = Math.max(spec.inputs.length, spec.outputs.length, 1);
  return { width: 126, height: Math.max(58, 28 + pinRows * 22) };
}

function getPinPosition(node, pinName, direction) {
  const spec = COMPONENT_REGISTRY[node.type];
  const { width, height } = getNodeDimensions(spec);
  const pins = direction === 'input' ? spec.inputs : spec.outputs;
  const idx = pins.indexOf(pinName);
  const step = height / (pins.length + 1);
  const lx = direction === 'input' ? 0 : width;
  const ly = step * (idx + 1);
  return { x: node.x + lx, y: node.y + ly };
}

export default function CircuitBuilderPage() {
  const { user } = useAuth();
  const [circuitName, setCircuitName] = useState('Untitled Logic Circuit');
  const [activeSavedId, setActiveSavedId] = useState(null);
  const [history, setHistory] = useState(() => ({
    past: [],
    present: createInitialGraph(),
    future: [],
  }));
  const [seqState, setSeqState] = useState({});
  const [selectedNodeId, setSelectedNodeId] = useState('gate_1');
  const [selectedWireId, setSelectedWireId] = useState(null);
  const [pendingWire, setPendingWire] = useState(null);
  const [wireError, setWireError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [saveDrawerOpen, setSaveDrawerOpen] = useState(false);
  const [savedList, setSavedList] = useState([]);
  const [statusMessage, setStatusMessage] = useState(null);
  const [simulationVersion, setSimulationVersion] = useState(1);
  const [activeStepNodeId, setActiveStepNodeId] = useState(null);
  const dragRef = useRef(null);

  const graph = history.present;

  const commitGraph = (nextGraph) => {
    setHistory((prev) => ({
      past: [...prev.past.slice(-24), prev.present],
      present: nextGraph,
      future: [],
    }));
    setSimulationVersion((v) => v + 1);
  };

  const undo = () => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  };

  const redo = () => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  };

  const simResult = useMemo(
    () => simulateCircuitGraph(graph.nodes, graph.wires, seqState, false),
    [graph.nodes, graph.wires, seqState]
  );

  useEffect(() => {
    if (simResult.valid) {
      setSeqState(simResult.sequentialState);
    }
  }, [graph.nodes, graph.wires]);

  const addNode = (type, x = 220, y = 140) => {
    const spec = COMPONENT_REGISTRY[type];
    if (!spec) return;
    const id = `${type.toLowerCase()}_${Date.now().toString(36).slice(-4)}_${graph.nodes.length + 1}`;
    const nextNode = {
      id,
      type,
      label: spec.label.split(' ')[0],
      x: Math.round(x),
      y: Math.round(y),
      rotation: 0,
      config: { ...(spec.defaultConfig || {}) },
    };
    commitGraph({ ...graph, nodes: [...graph.nodes, nextNode] });
    setSelectedNodeId(id);
    setSelectedWireId(null);
    setWireError(null);
  };

  const toggleInputNode = (nodeId) => {
    const nextNodes = graph.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const nextVal = n.config?.value === 1 ? 0 : 1;
      return { ...n, config: { ...(n.config || {}), value: nextVal } };
    });
    const nextGraph = { ...graph, nodes: nextNodes };
    const nextSim = simulateCircuitGraph(nextGraph.nodes, nextGraph.wires, seqState, false);
    if (nextSim.valid) setSeqState(nextSim.sequentialState);
    commitGraph(nextGraph);
  };

  const deleteSelected = () => {
    if (selectedWireId) {
      commitGraph({ ...graph, wires: graph.wires.filter((w) => w.id !== selectedWireId) });
      setSelectedWireId(null);
      return;
    }
    if (selectedNodeId) {
      commitGraph({
        nodes: graph.nodes.filter((n) => n.id !== selectedNodeId),
        wires: graph.wires.filter((w) => w.fromNode !== selectedNodeId && w.toNode !== selectedNodeId),
      });
      setSelectedNodeId(null);
    }
  };

  const duplicateSelected = () => {
    const node = graph.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    const id = `${node.type.toLowerCase()}_${Date.now().toString(36).slice(-4)}`;
    const copy = { ...node, id, x: node.x + 36, y: node.y + 36, config: { ...(node.config || {}) } };
    commitGraph({ ...graph, nodes: [...graph.nodes, copy] });
    setSelectedNodeId(id);
  };

  const rotateSelected = () => {
    if (!selectedNodeId) return;
    commitGraph({
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === selectedNodeId ? { ...n, rotation: ((n.rotation || 0) + 90) % 360 } : n
      ),
    });
  };

  const handleOutputPinClick = (nodeId, pinName) => {
    setWireError(null);
    setPendingWire({ fromNode: nodeId, fromPin: pinName });
  };

  const handleInputPinClick = (nodeId, pinName) => {
    if (!pendingWire) {
      setWireError('Start a wire from an output terminal first.');
      return;
    }
    if (pendingWire.fromNode === nodeId) {
      setWireError('Cannot wire a component directly to itself on the same step.');
      setPendingWire(null);
      return;
    }
    const alreadyDriven = graph.wires.some((w) => w.toNode === nodeId && w.toPin === pinName);
    if (alreadyDriven) {
      setWireError(`Input ${nodeId}.${pinName} already has a driver. Delete the existing wire first.`);
      setPendingWire(null);
      return;
    }
    const newWire = {
      id: `w_${Date.now().toString(36).slice(-4)}_${graph.wires.length + 1}`,
      fromNode: pendingWire.fromNode,
      fromPin: pendingWire.fromPin,
      toNode: nodeId,
      toPin: pinName,
    };
    commitGraph({ ...graph, wires: [...graph.wires, newWire] });
    setPendingWire(null);
    setWireError(null);
  };

  const handleClockPulse = () => {
    const clocks = graph.nodes.filter((n) => n.type === 'CLOCK');
    if (clocks.length === 0) {
      setStatusMessage('Add a Clock component to step sequential logic.');
      return;
    }
    // Pulse 0 -> 1 -> 0 cleanly so rising-edge flip-flops/counters advance one cycle
    const highNodes = graph.nodes.map((n) => (n.type === 'CLOCK' ? { ...n, config: { ...n.config, value: 1 } } : n));
    const midSim = simulateCircuitGraph(highNodes, graph.wires, seqState, false);
    const lowNodes = graph.nodes.map((n) => (n.type === 'CLOCK' ? { ...n, config: { ...n.config, value: 0 } } : n));
    const endSim = simulateCircuitGraph(lowNodes, graph.wires, midSim.sequentialState, false);
    setSeqState(endSim.sequentialState);
    commitGraph({ ...graph, nodes: lowNodes });
    setStatusMessage('Clock pulse completed (rising edge evaluated).');
  };

  const handleResetSimulation = () => {
    setSeqState({});
    setStatusMessage('Sequential state reset to initial values.');
  };

  const handleClearCircuit = () => {
    commitGraph({ nodes: [], wires: [] });
    setSeqState({});
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingWire(null);
    setWireError(null);
  };

  const loadLocalSaved = () => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_SAVED_KEY) || '[]');
    } catch {
      return [];
    }
  };

  const handleSaveCircuit = async () => {
    setWireError(null);
    const trimmedName = circuitName.trim() || 'Untitled Logic Circuit';
    if (user) {
      try {
        const saved = await saveCustomCircuitApi({
          circuitId: activeSavedId || undefined,
          name: trimmedName,
          nodes: graph.nodes,
          wires: graph.wires,
        });
        setActiveSavedId(saved.saved_circuit_id || saved.id);
        setStatusMessage(`Saved "${trimmedName}" to your account.`);
        return;
      } catch {
        // Fall through to local fallback notice if backend unreachable
      }
    }
    const existing = loadLocalSaved();
    const id = activeSavedId || `local_${Date.now().toString(36)}`;
    const entry = {
      id,
      name: trimmedName,
      nodes: graph.nodes,
      wires: graph.wires,
      updatedAt: new Date().toISOString(),
    };
    const next = [entry, ...existing.filter((item) => item.id !== id)].slice(0, 20);
    localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(next));
    setActiveSavedId(id);
    setStatusMessage(`Saved "${trimmedName}" locally in browser storage.`);
  };

  const handleOpenLoadDrawer = async () => {
    setSaveDrawerOpen((v) => !v);
    if (user) {
      try {
        const res = await listSavedCircuitsApi();
        setSavedList(res.circuits || []);
        return;
      } catch {
        // Fall back to local saved list
      }
    }
    setSavedList(loadLocalSaved());
  };

  const handleLoadSaved = (item) => {
    setWireError(null);
    setCircuitName(item.name || 'Saved Circuit');
    setActiveSavedId(item.saved_circuit_id || item.id);
    commitGraph({ nodes: item.nodes || [], wires: item.wires || [] });
    setSeqState({});
    setSaveDrawerOpen(false);
    setStatusMessage(`Loaded "${item.name}".`);
  };

  const handleDeleteSaved = async (itemId) => {
    if (user && !String(itemId).startsWith('local_')) {
      try {
        await deleteSavedCircuitApi(itemId);
      } catch {
        // Ignore
      }
    } else {
      const next = loadLocalSaved().filter((item) => item.id !== itemId);
      localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(next));
    }
    setSavedList((prev) => prev.filter((item) => (item.saved_circuit_id || item.id) !== itemId));
  };

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) || null;

  return (
    <WorkspaceLayout>
      <main className="workspace-content builder-page">
        <div className="workspace-title-row">
          <div>
            <span className="eyebrow">Free-Form Simulator</span>
            <h1>Digital Circuit Builder</h1>
          </div>
          <span className="library-count mono">
            {simResult.valid ? 'SIMULATION VALID' : 'SIMULATION ERROR'}
          </span>
        </div>

        {/* Workspace Toolbar */}
        <div className="builder-toolbar" role="toolbar" aria-label="Circuit builder controls">
          <div className="builder-toolbar-group">
            <input
              type="text"
              className="builder-name-input"
              value={circuitName}
              onChange={(e) => setCircuitName(e.target.value)}
              aria-label="Circuit name"
            />
            <button type="button" className="button button-small button-primary" onClick={handleSaveCircuit}>
              <Save size={14} /> Save
            </button>
            <button type="button" className="button button-small button-secondary" onClick={handleOpenLoadDrawer}>
              <FolderOpen size={14} /> Load
            </button>
          </div>

          <div className="builder-toolbar-group">
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={undo}
              disabled={history.past.length === 0}
              aria-label="Undo"
            >
              <Undo2 size={14} /> Undo
            </button>
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={redo}
              disabled={history.future.length === 0}
              aria-label="Redo"
            >
              <Redo2 size={14} /> Redo
            </button>
            <button type="button" className="button button-small button-secondary" onClick={handleClockPulse}>
              <Play size={14} /> Step Clock
            </button>
            <button type="button" className="button button-small button-secondary" onClick={handleResetSimulation}>
              <RotateCcw size={14} /> Reset Sim
            </button>
            <button type="button" className="button button-small button-secondary" onClick={handleClearCircuit}>
              <Trash2 size={14} /> Clear
            </button>
          </div>

          <div className="builder-toolbar-group">
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              aria-label="Zoom out"
            >
              <ZoomOut size={14} />
            </button>
            <span className="mono">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
              aria-label="Zoom in"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              className="button button-small button-secondary"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset view"
            >
              <Move size={14} /> Reset View
            </button>
          </div>
        </div>

        {(wireError || statusMessage) && (
          <div className={`status-banner ${wireError ? 'is-error' : ''}`} role="status">
            <AlertCircle size={16} />
            <span>{wireError || statusMessage}</span>
          </div>
        )}

        {saveDrawerOpen && (
          <section className="builder-saved-drawer" aria-label="Saved circuits">
            <div className="dashboard-panel-head" style={{ marginBottom: '10px' }}>
              <strong>Saved Circuits ({savedList.length})</strong>
              <button type="button" className="button button-small button-secondary" onClick={() => setSaveDrawerOpen(false)}>
                Close
              </button>
            </div>
            {savedList.length === 0 ? (
              <p className="dashboard-empty-note">No saved circuits yet. Click Save to store your current circuit.</p>
            ) : (
              <ul className="dashboard-list">
                {savedList.map((item) => {
                  const id = item.saved_circuit_id || item.id;
                  return (
                    <li key={id} className="dashboard-list-item">
                      <div>
                        <strong>{item.name}</strong>
                        <span>{(item.nodes || []).length} components • {(item.wires || []).length} wires</span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" className="button button-small button-primary" onClick={() => handleLoadSaved(item)}>
                          Open
                        </button>
                        <button type="button" className="button button-small button-secondary" onClick={() => handleDeleteSaved(id)} aria-label={`Delete ${item.name}`}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <div className="builder-workspace-grid">
          {/* Component Palette */}
          <aside className="builder-palette" aria-label="Component library">
            <span className="panel-kicker">Components</span>
            {COMPONENT_CATEGORIES.map((cat) => (
              <div key={cat.id} className="builder-palette-cat">
                <span className="sidebar-label" style={{ padding: 0, margin: '4px 0' }}>{cat.label}</span>
                {Object.values(COMPONENT_REGISTRY)
                  .filter((c) => c.category === cat.id)
                  .map((comp) => (
                    <button
                      key={comp.type}
                      type="button"
                      className="builder-palette-item"
                      draggable
                      onDragStart={(e) => e.dataTransfer?.setData('application/lumen-component', comp.type)}
                      onClick={() => addNode(comp.type, 160 + (graph.nodes.length % 4) * 60, 100 + (graph.nodes.length % 5) * 55)}
                    >
                      <span>{comp.label}</span>
                      <Plus size={14} />
                    </button>
                  ))}
              </div>
            ))}
          </aside>

          {/* Blackboard Canvas */}
          <section
            className="builder-canvas-wrap"
            aria-label="Circuit builder canvas"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const type = e.dataTransfer?.getData('application/lumen-component');
              if (!type) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - rect.left - pan.x) / zoom;
              const y = (e.clientY - rect.top - 40 - pan.y) / zoom;
              addNode(type, x, y);
            }}
          >
            <div className="builder-canvas-hud mono">
              <span>
                {pendingWire
                  ? `WIRING FROM ${pendingWire.fromNode}.${pendingWire.fromPin} → CLICK AN INPUT TERMINAL`
                  : 'CLICK OUTPUT PIN → INPUT PIN TO WIRE • CLICK SWITCH TO TOGGLE'}
              </span>
              {(selectedNodeId || selectedWireId) && (
                <button type="button" className="button button-small button-secondary" onClick={deleteSelected}>
                  <Trash2 size={13} /> Delete Selected
                </button>
              )}
            </div>

            <svg
              className="builder-svg"
              viewBox="0 0 820 560"
              onMouseMove={(e) => {
                if (!dragRef.current) return;
                const dx = (e.clientX - dragRef.current.startX) / zoom;
                const dy = (e.clientY - dragRef.current.startY) / zoom;
                if (dragRef.current.mode === 'node') {
                  const targetId = dragRef.current.nodeId;
                  setHistory((prev) => ({
                    ...prev,
                    present: {
                      ...prev.present,
                      nodes: prev.present.nodes.map((n) =>
                        n.id === targetId
                          ? { ...n, x: Math.round(dragRef.current.origX + dx), y: Math.round(dragRef.current.origY + dy) }
                          : n
                      ),
                    },
                  }));
                }
              }}
              onMouseUp={() => {
                dragRef.current = null;
              }}
            >
              <defs>
                <marker id="builder-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
                </marker>
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Wires */}
                {graph.wires.map((wire) => {
                  const src = graph.nodes.find((n) => n.id === wire.fromNode);
                  const dst = graph.nodes.find((n) => n.id === wire.toNode);
                  if (!src || !dst) return null;
                  const p1 = getPinPosition(src, wire.fromPin, 'output');
                  const p2 = getPinPosition(dst, wire.toPin, 'input');
                  const mx = (p1.x + p2.x) / 2;
                  const d = `M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}`;
                  const isHigh = simResult.wireStates?.[wire.id] === 1;
                  const isSelected = selectedWireId === wire.id;
                  return (
                    <path
                      key={wire.id}
                      d={d}
                      data-wire-id={wire.id}
                      className={`builder-wire ${isHigh ? 'is-high' : ''} ${isSelected ? 'is-selected' : ''}`}
                      markerEnd="url(#builder-arrow)"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWireId(wire.id);
                        setSelectedNodeId(null);
                      }}
                    />
                  );
                })}

                {/* Component Nodes */}
                {graph.nodes.map((node) => {
                  const spec = COMPONENT_REGISTRY[node.type];
                  if (!spec) return null;
                  const { width, height } = getNodeDimensions(spec);
                  const isSelected = selectedNodeId === node.id || activeStepNodeId === node.id;
                  const outMap = simResult.nodeOutputs?.[node.id] || {};
                  const isSwitch = node.type === 'SWITCH' || node.type === 'CLOCK';
                  const probeVal = node.type === 'PROBE' ? outMap.value ?? 0 : null;

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      className={`builder-node ${isSelected ? 'is-selected' : ''}`}
                      onMouseDown={(e) => {
                        if (e.target.closest('[data-pin]')) return;
                        setSelectedNodeId(node.id);
                        setSelectedWireId(null);
                        dragRef.current = {
                          mode: 'node',
                          nodeId: node.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: node.x,
                          origY: node.y,
                        };
                      }}
                    >
                      <rect x={node.x} y={node.y} width={width} height={height} className="builder-node-body" />
                      <text x={node.x + width / 2} y={node.y + 18} textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="700">
                        {node.label || spec.label}
                      </text>
                      <text x={node.x + width / 2} y={node.y + 32} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="monospace">
                        {node.type}
                      </text>

                      {isSwitch && (
                        <g
                          style={{ cursor: 'pointer' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleInputNode(node.id);
                          }}
                        >
                          <rect
                            x={node.x + width / 2 - 22}
                            y={node.y + height - 24}
                            width={44}
                            height={18}
                            rx={3}
                            fill={node.config?.value === 1 ? 'var(--accent)' : 'var(--bg-secondary)'}
                            stroke="var(--border-strong)"
                          />
                          <text
                            x={node.x + width / 2}
                            y={node.y + height - 11}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill={node.config?.value === 1 ? 'var(--accent-ink)' : 'var(--text-primary)'}
                          >
                            {node.config?.value === 1 ? '1 (HI)' : '0 (LO)'}
                          </text>
                        </g>
                      )}

                      {node.type === 'PROBE' && (
                        <g>
                          <circle
                            cx={node.x + width / 2}
                            cy={node.y + height - 15}
                            r={9}
                            fill={probeVal === 1 ? 'var(--accent)' : 'var(--bg-secondary)'}
                            stroke="var(--border-strong)"
                          />
                          <text
                            x={node.x + width / 2}
                            y={node.y + height - 11}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="700"
                            fill={probeVal === 1 ? 'var(--accent-ink)' : 'var(--text-primary)'}
                          >
                            {probeVal}
                          </text>
                        </g>
                      )}

                      {/* Input Pins */}
                      {spec.inputs.map((pin) => {
                        const pos = getPinPosition(node, pin, 'input');
                        return (
                          <g key={`in-${pin}`} data-pin="input">
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={6}
                              className="builder-pin"
                              aria-label={`Input ${node.id}.${pin}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInputPinClick(node.id, pin);
                              }}
                            />
                            <text x={pos.x + 10} y={pos.y + 4} fontSize="10" fill="var(--text-secondary)" fontFamily="monospace">
                              {pin}
                            </text>
                          </g>
                        );
                      })}

                      {/* Output Pins */}
                      {spec.outputs.map((pin) => {
                        const pos = getPinPosition(node, pin, 'output');
                        const isHigh = outMap[pin] === 1;
                        const isPending = pendingWire?.fromNode === node.id && pendingWire?.fromPin === pin;
                        return (
                          <g key={`out-${pin}`} data-pin="output">
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={6}
                              className={`builder-pin ${isHigh ? 'is-high' : ''} ${isPending ? 'is-pending' : ''}`}
                              aria-label={`Output ${node.id}.${pin}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOutputPinClick(node.id, pin);
                              }}
                            />
                            <text x={pos.x - 10} y={pos.y + 4} textAnchor="end" fontSize="10" fill="var(--text-secondary)" fontFamily="monospace">
                              {pin}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            </svg>
          </section>

          {/* Right Inspector */}
          <aside className="builder-inspector" aria-label="Circuit inspector">
            <div>
              <span className="panel-kicker">Selected Component</span>
              {selectedNode ? (
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="text"
                    className="builder-name-input"
                    style={{ minWidth: 'unset', width: '100%' }}
                    value={selectedNode.label || ''}
                    aria-label="Selected component label"
                    onChange={(e) =>
                      commitGraph({
                        ...graph,
                        nodes: graph.nodes.map((n) => (n.id === selectedNode.id ? { ...n, label: e.target.value } : n)),
                      })
                    }
                  />
                  <div className="mono" style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    {selectedNode.type} • Rot {selectedNode.rotation || 0}°
                  </div>
                  {(selectedNode.type === 'SWITCH' || selectedNode.type === 'CLOCK') && (
                    <button type="button" className="button button-small button-primary" onClick={() => toggleInputNode(selectedNode.id)}>
                      Toggle ({selectedNode.config?.value === 1 ? '1 → 0' : '0 → 1'})
                    </button>
                  )}
                  {selectedNode.type === 'COUNTER_MOD_N' && (
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '14px' }}>
                      <span>Modulus (2–16):</span>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        value={selectedNode.config?.mod || 10}
                        onChange={(e) => {
                          const mod = Math.max(2, Math.min(16, Number(e.target.value) || 10));
                          commitGraph({
                            ...graph,
                            nodes: graph.nodes.map((n) =>
                              n.id === selectedNode.id ? { ...n, config: { ...(n.config || {}), mod } } : n
                            ),
                          });
                        }}
                        style={{ width: '64px', padding: '4px 6px' }}
                      />
                    </label>
                  )}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button type="button" className="button button-small button-secondary" onClick={rotateSelected}>
                      <RotateCw size={13} /> Rotate
                    </button>
                    <button type="button" className="button button-small button-secondary" onClick={duplicateSelected}>
                      <Copy size={13} /> Duplicate
                    </button>
                    <button type="button" className="button button-small button-secondary" onClick={deleteSelected}>
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>
              ) : (
                <p className="dashboard-empty-note" style={{ marginTop: '6px' }}>
                  Click any component or wire on the canvas to inspect or edit it.
                </p>
              )}
            </div>

            <div>
              <span className="panel-kicker">Probe Outputs</span>
              {Object.keys(simResult.probeOutputs || {}).length === 0 ? (
                <p className="dashboard-empty-note" style={{ marginTop: '6px' }}>Add an Output LED to observe results.</p>
              ) : (
                <ul className="dashboard-list" style={{ marginTop: '8px' }}>
                  {Object.entries(simResult.probeOutputs).map(([id, info]) => (
                    <li key={id} className="dashboard-list-item">
                      <strong>{info.label}</strong>
                      <span className="mono">{info.value === 1 ? '1 (HIGH)' : '0 (LOW)'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <span className="panel-kicker">Diagnostics</span>
              {simResult.diagnostics.errors.map((err, i) => (
                <p key={`e-${i}`} className="voice-error-note" style={{ marginTop: '6px' }}>{err}</p>
              ))}
              {simResult.diagnostics.warnings.slice(0, 4).map((w, i) => (
                <p key={`w-${i}`} className="dashboard-empty-note" style={{ marginTop: '4px', fontSize: '13.5px' }}>{w}</p>
              ))}
              {simResult.diagnostics.errors.length === 0 && simResult.diagnostics.warnings.length === 0 && (
                <p className="dashboard-empty-note" style={{ marginTop: '6px' }}>All terminals connected and valid.</p>
              )}
            </div>

            <div>
              <span className="panel-kicker">Operation Trace ({simResult.operationTrace.length})</span>
              <ul className="dashboard-list" style={{ marginTop: '8px' }}>
                {simResult.operationTrace.slice(0, 8).map((step) => (
                  <li key={step.nodeId} className="dashboard-list-item">
                    <div>
                      <strong>{step.nodeId} ({step.type})</strong>
                      <span className="mono">{JSON.stringify(step.outputs)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>

        <BuilderInstructorPanel
          circuitName={circuitName}
          graph={graph}
          seqState={seqState}
          simResult={simResult}
          simulationVersion={simulationVersion}
          onActiveStepNodeChange={setActiveStepNodeId}
        />
      </main>
    </WorkspaceLayout>
  );
}
