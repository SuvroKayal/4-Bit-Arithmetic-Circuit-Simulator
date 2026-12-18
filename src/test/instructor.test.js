import { describe, expect, it } from 'vitest';
import { getCircuit } from '../data';
import { createLessonPlan } from '../utils/instructorOrchestrator';

const SAMPLE_SIMS = {
  'mux-4to1': {
    inputs: { d0: 1, d1: 0, d2: 1, d3: 0, s0: 0, s1: 1 },
    outputs: { y: 1 },
    selected: 2,
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'mux-select',
        stage: 'core',
        gateType: 'MUX',
        svgElementId: 'mux-4to1-core',
        wireIds: ['wire-s1', 'wire-s0', 'wire-d2', 'wire-y'],
        inputs: { s1: 1, s0: 0, d2: 1 },
        output: { y: 1, selected: 2 },
        dependsOn: [],
        expression: 'S1S0=10 → Y = D2 = 1',
      },
    ],
  },
  'full-adder': {
    inputs: { a: 1, b: 1, cin: 0 },
    outputs: { sum: 0, cout: 1 },
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'fa-xor1',
        stage: 'core',
        gateType: 'XOR',
        svgElementId: 'fa-xor1',
        wireIds: ['wire-a-xor1', 'wire-b-xor1'],
        inputs: { a: 1, b: 1 },
        output: { xor1: 0 },
        dependsOn: [],
        expression: 'A ⊕ B = 1 ⊕ 1 = 0',
      },
    ],
  },
  'adder-4bit': {
    inputs: { a: 9, b: 6, cin: 0 },
    outputs: { sum: 15, cout: 0 },
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'fa0-sum',
        stage: 'stage-0',
        gateType: 'FA',
        svgElementId: 'adder4-fa-0',
        wireIds: ['wire-a-0', 'wire-b-0', 'wire-cin', 'wire-sum-0'],
        inputs: { a: 1, b: 0, carryIn: 0, xor1: 1 },
        output: { sum: 1 },
        dependsOn: [],
        expression: 'Stage 0: 1 ⊕ 0 ⊕ 0 = 1',
      },
    ],
  },
  'full-subtractor': {
    inputs: { a: 0, b: 1, bin: 0 },
    outputs: { difference: 1, bout: 1 },
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'fs-not1',
        stage: 'core',
        gateType: 'NOT',
        svgElementId: 'fs-not1',
        wireIds: ['wire-a-not1', 'wire-not1-and1'],
        inputs: { a: 0 },
        output: { notA: 1 },
        dependsOn: [],
        expression: '~A = ~0 = 1',
      },
    ],
  },
  'subtractor-4bit': {
    inputs: { a: 3, b: 8 },
    outputs: { difference: 11, borrow: 1 },
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'fs0-diff',
        stage: 'stage-0',
        gateType: 'FS',
        svgElementId: 'sub4-fs-0',
        wireIds: ['wire-a-0', 'wire-b-0', 'wire-bin', 'wire-diff-0'],
        inputs: { a: 1, b: 0, borrowIn: 0, xor1: 1 },
        output: { difference: 1 },
        dependsOn: [],
        expression: 'Stage 0: 1 ⊕ 0 ⊕ 0 = 1',
      },
    ],
  },
  'arithmetic-unit': {
    inputs: { a: 9, b: 6, operation: 'sub' },
    outputs: { result: 3, flag: 0, flagLabel: 'borrow / underflow' },
    modeCode: '01',
    operationMap: [
      {
        stepIndex: 0,
        operationId: 'alu-mux-b',
        stage: 'control',
        gateType: 'MUX',
        svgElementId: 'alu-mux-b',
        wireIds: ['wire-sel-bus', 'wire-b-bus', 'wire-sel-muxb', 'wire-y-bus'],
        inputs: { b: 6, s1: 0, s0: 1, operation: 'sub' },
        output: { yBus: 9 },
        dependsOn: [],
        expression: 'Operand-B MUX (S1S0=01): Y[3:0] = 1001',
      },
    ],
  },
};

describe('Phase E: LUMEN Instructor Orchestrator', () => {
  it('builds deterministic intro, steps, questions, and summary for all six circuits', () => {
    for (const [circuitId, sim] of Object.entries(SAMPLE_SIMS)) {
      const circuit = getCircuit(circuitId);
      const lesson = createLessonPlan(circuit, sim);
      expect(lesson).not.toBeNull();
      expect(lesson.intro.length).toBeGreaterThan(20);
      expect(lesson.summary.length).toBeGreaterThan(15);
      expect(lesson.steps).toHaveLength(sim.operationMap.length);
      expect(lesson.steps[0].question.expectedAnswer).toBeDefined();
      expect(lesson.steps[0].operation.svgElementId).toBe(sim.operationMap[0].svgElementId);
    }
  });

  it('returns null gracefully when operationMap is absent (offline fallback)', () => {
    const circuit = getCircuit('full-adder');
    expect(createLessonPlan(circuit, { inputs: { a: 1, b: 1, cin: 0 }, outputs: { sum: 0, cout: 1 } })).toBeNull();
  });
});
