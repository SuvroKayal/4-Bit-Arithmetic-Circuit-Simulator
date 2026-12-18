from app.circuits.full_adder import full_adder_gates


def simulate_adder_4bit(inputs: dict) -> dict:
    a = int(inputs["a"]) & 15
    b = int(inputs["b"]) & 15
    cin = 1 if inputs["cin"] else 0

    carry = cin
    stages = []
    for i in range(4):
        a_bit = (a >> i) & 1
        b_bit = (b >> i) & 1
        gates = full_adder_gates(a_bit, b_bit, carry)
        stages.append(
            {
                "bit": i,
                "a": a_bit,
                "b": b_bit,
                "carryIn": carry,
                "sum": gates["sum"],
                "carryOut": gates["cout"],
                "gates": gates,
            }
        )
        carry = gates["cout"]

    result = (a + b + cin) & 15
    steps = [
        f"{a:04b} + {b:04b} + Cin {cin}",
        *[
            f"Stage {s['bit']}: {s['a']} + {s['b']} + carry {s['carryIn']} → sum {s['sum']}, carry {s['carryOut']}"
            for s in stages
        ],
        f"Result = {result:04b} with final carry {carry}.",
    ]
    return {
        "inputs": {"a": a, "b": b, "cin": cin},
        "outputs": {"sum": result, "cout": carry},
        "stages": stages,
        "steps": steps,
    }


def truth_table_adder_4bit() -> list[dict]:
    rows = []
    for cin in (0, 1):
        for a in range(16):
            for b in range(16):
                inp = {"a": a, "b": b, "cin": cin}
                rows.append({"input": inp, "output": simulate_adder_4bit(inp)["outputs"]})
    return rows
