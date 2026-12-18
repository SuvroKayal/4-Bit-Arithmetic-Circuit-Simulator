export default function StepsList({ steps }) {
  if (!steps || steps.length === 0) {
    return (
      <div className="steps-list">
        <div className="step">
          <span>—</span>
          <p>Waiting for calculation steps...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="steps-list">
      {steps.map((step, index) => (
        <div className="step" key={`${index}-${step}`}>
          <span>{String(index + 1).padStart(2, '0')}</span>
          <p>{step}</p>
        </div>
      ))}
    </div>
  );
}
