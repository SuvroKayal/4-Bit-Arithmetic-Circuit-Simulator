import { BookOpen, Hammer, Table2 } from 'lucide-react';
import TruthTable from './TruthTable';
import ChallengesPanel from './ChallengesPanel';

export default function CircuitLearningTabs({
  circuit,
  inputs,
  activeTab,
  onSelectTab,
  onSelectRow,
  onCheckChallenge,
}) {
  return (
    <section className="aside-card simulator-tabs-section" aria-label="Learning resources">
      <div className="lab-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'theory'}
          className={activeTab === 'theory' ? 'active' : ''}
          onClick={() => onSelectTab('theory')}
        >
          <BookOpen size={15} /> Theory
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'truth-table'}
          className={activeTab === 'truth-table' ? 'active' : ''}
          onClick={() => onSelectTab('truth-table')}
        >
          <Table2 size={15} /> Truth Table
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'challenges'}
          className={activeTab === 'challenges' ? 'active' : ''}
          onClick={() => onSelectTab('challenges')}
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
            onSelectRow={onSelectRow}
          />
        </div>
      )}

      {activeTab === 'challenges' && (
        <div className="tab-panel" role="tabpanel">
          <ChallengesPanel
            circuitId={circuit.id}
            onCheckChallenge={onCheckChallenge}
          />
        </div>
      )}
    </section>
  );
}
