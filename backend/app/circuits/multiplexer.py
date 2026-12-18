def _bit(value: int) -> int:
    return 1 if value else 0


def simulate_mux(inputs: dict) -> dict:
    d0 = _bit(inputs["d0"])
    d1 = _bit(inputs["d1"])
    d2 = _bit(inputs["d2"])
    d3 = _bit(inputs["d3"])
    s0 = _bit(inputs["s0"])
    s1 = _bit(inputs["s1"])
    selected = (s1 * 2) + s0
    d_values = [d0, d1, d2, d3]
    y = d_values[selected]
    return {
        "inputs": {"d0": d0, "d1": d1, "d2": d2, "d3": d3, "s0": s0, "s1": s1},
        "outputs": {"y": y},
        "selected": selected,
        "steps": [
            f"S1S0 = {s1}{s0}",
            f"The selector points to D{selected}.",
            f"Y = D{selected} = {y}.",
        ],
    }


def truth_table_mux() -> list[dict]:
    rows = []
    for d0 in (0, 1):
        for d1 in (0, 1):
            for d2 in (0, 1):
                for d3 in (0, 1):
                    for s0 in (0, 1):
                        for s1 in (0, 1):
                            inp = {"d0": d0, "d1": d1, "d2": d2, "d3": d3, "s0": s0, "s1": s1}
                            rows.append({"input": inp, "output": simulate_mux(inp)["outputs"]})
    return rows
