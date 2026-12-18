export default function OutputSummary({ circuit, result }) {
  if (!result) {
    return (
      <div className="output-summary">
        {circuit.outputLabels.map((label) => (
          <div className="output-chip" key={label}>
            <span>{label}</span>
            <strong>—</strong>
          </div>
        ))}
      </div>
    );
  }

  const outputs = result.outputs;
  const fields = circuit.outputLabels.map((label, index) => {
    const keys =
      circuit.id === 'mux-4to1'
        ? ['y']
        : circuit.id === 'full-adder'
          ? ['sum', 'cout']
          : circuit.id === 'full-subtractor'
            ? ['difference', 'bout']
            : circuit.id === 'adder-4bit'
              ? ['sum', 'cout']
              : circuit.id === 'subtractor-4bit'
                ? ['difference', 'borrow']
                : ['result', 'flag'];
    return { label, value: outputs[keys[index]] };
  });

  return (
    <div className="output-summary">
      {fields.map((field) => (
        <div className="output-chip" key={field.label}>
          <span>{field.label}</span>
          <strong>
            {typeof field.value === 'number' &&
            ['Sum', 'Diff', 'Result'].includes(field.label) &&
            circuit.id !== 'full-adder' &&
            circuit.id !== 'full-subtractor'
              ? field.value.toString(2).padStart(4, '0')
              : field.value}
          </strong>
        </div>
      ))}
    </div>
  );
}
