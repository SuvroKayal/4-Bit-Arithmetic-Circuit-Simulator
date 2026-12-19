from collections import defaultdict, deque
from typing import Any

from app.circuits.builder_registry import COMPONENT_REGISTRY


def _bit(val: Any) -> int:
    return 1 if val in (1, True, "1") else 0


def _eval_combinational(node_type: str, inp: dict[str, int]) -> dict[str, int]:
    if node_type == "CONST_0":
        return {"q": 0}
    if node_type == "CONST_1":
        return {"q": 1}
    if node_type == "AND":
        return {"y": inp["a"] & inp["b"]}
    if node_type == "OR":
        return {"y": inp["a"] | inp["b"]}
    if node_type == "NOT":
        return {"y": 1 - inp["a"]}
    if node_type == "NAND":
        return {"y": 1 - (inp["a"] & inp["b"])}
    if node_type == "NOR":
        return {"y": 1 - (inp["a"] | inp["b"])}
    if node_type == "XOR":
        return {"y": inp["a"] ^ inp["b"]}
    if node_type == "XNOR":
        return {"y": 1 - (inp["a"] ^ inp["b"])}
    if node_type == "HALF_ADDER":
        return {"sum": inp["a"] ^ inp["b"], "cout": inp["a"] & inp["b"]}
    if node_type == "FULL_ADDER":
        s = inp["a"] ^ inp["b"] ^ inp["cin"]
        c = (inp["a"] & inp["b"]) | (inp["a"] & inp["cin"]) | (inp["b"] & inp["cin"])
        return {"sum": s, "cout": c}
    if node_type == "HALF_SUBTRACTOR":
        return {"diff": inp["a"] ^ inp["b"], "bout": (1 - inp["a"]) & inp["b"]}
    if node_type == "FULL_SUBTRACTOR":
        d = inp["a"] ^ inp["b"] ^ inp["bin"]
        b = ((1 - inp["a"]) & inp["b"]) | ((1 - inp["a"]) & inp["bin"]) | (inp["b"] & inp["bin"])
        return {"diff": d, "bout": b}
    if node_type == "MUX_2TO1":
        return {"y": inp["d1"] if inp["sel"] else inp["d0"]}
    if node_type == "MUX_4TO1":
        sel = (inp["s1"] << 1) | inp["s0"]
        return {"y": inp[f"d{sel}"]}
    if node_type == "DEMUX_1TO2":
        return {"y0": inp["d"] if inp["sel"] == 0 else 0, "y1": inp["d"] if inp["sel"] == 1 else 0}
    if node_type == "DECODER_2TO4":
        idx = (inp["a1"] << 1) | inp["a0"]
        return {f"y{i}": (1 if i == idx else 0) for i in range(4)}
    if node_type == "ENCODER_4TO2":
        if inp["d3"]:
            return {"y1": 1, "y0": 1, "valid": 1}
        if inp["d2"]:
            return {"y1": 1, "y0": 0, "valid": 1}
        if inp["d1"]:
            return {"y1": 0, "y0": 1, "valid": 1}
        if inp["d0"]:
            return {"y1": 0, "y0": 0, "valid": 1}
        return {"y1": 0, "y0": 0, "valid": 0}
    if node_type == "COMPARATOR_1BIT":
        a, b = inp["a"], inp["b"]
        return {"lt": 1 if a < b else 0, "eq": 1 if a == b else 0, "gt": 1 if a > b else 0}
    return {}


def _eval_sequential(
    node_id: str,
    node_type: str,
    inp: dict[str, int],
    prev_state: dict[str, Any],
    config: dict[str, Any],
    warnings: list[str],
) -> tuple[dict[str, int], dict[str, Any]]:
    state = dict(prev_state or {})
    clk = inp.get("clk", 0)
    prev_clk = _bit(state.get("prev_clk", 0))
    rising = prev_clk == 0 and clk == 1
    preset = inp.get("preset", 0)
    reset = inp.get("reset", 0)

    if node_type == "SR_LATCH":
        s, r = inp["s"], inp["r"]
        q = _bit(state.get("q", 0))
        if s == 1 and r == 1:
            warnings.append(f"SR_LATCH '{node_id}': invalid state S=1, R=1.")
            state["invalid"] = True
            return {"q": 0, "qbar": 0}, {**state, "q": 0}
        state["invalid"] = False
        if s == 1:
            q = 1
        elif r == 1:
            q = 0
        state["q"] = q
        return {"q": q, "qbar": 1 - q}, state

    if node_type in ("SR_FF", "D_FF", "JK_FF", "T_FF"):
        q = _bit(state.get("q", 0))
        state["invalid"] = False
        if preset == 1 and reset == 1:
            warnings.append(f"{node_type} '{node_id}': simultaneous preset=1 and reset=1.")
            state["invalid"] = True
        elif preset == 1:
            q = 1
        elif reset == 1:
            q = 0
        elif rising:
            if node_type == "D_FF":
                q = inp["d"]
            elif node_type == "T_FF":
                if inp["t"]:
                    q = 1 - q
            elif node_type == "JK_FF":
                j, k = inp["j"], inp["k"]
                if j == 1 and k == 1:
                    q = 1 - q
                elif j == 1:
                    q = 1
                elif k == 1:
                    q = 0
            elif node_type == "SR_FF":
                s, r = inp["s"], inp["r"]
                if s == 1 and r == 1:
                    warnings.append(f"SR_FF '{node_id}': invalid clocked input S=1, R=1.")
                    state["invalid"] = True
                elif s == 1:
                    q = 1
                elif r == 1:
                    q = 0
        state["q"] = q
        state["prev_clk"] = clk
        return {"q": q, "qbar": 1 - q}, state

    if node_type == "REGISTER_PIPO":
        bits = list(state.get("bits") or [0, 0, 0, 0])
        if reset == 1:
            bits = [0, 0, 0, 0]
        elif rising:
            bits = [inp["d0"], inp["d1"], inp["d2"], inp["d3"]]
        state["bits"] = bits
        state["prev_clk"] = clk
        return {f"q{i}": bits[i] for i in range(4)}, state

    if node_type in ("SHIFT_SISO", "SHIFT_SIPO"):
        bits = list(state.get("bits") or [0, 0, 0, 0])
        if reset == 1:
            bits = [0, 0, 0, 0]
        elif rising:
            bits = [inp["sin"], bits[0], bits[1], bits[2]]
        state["bits"] = bits
        state["prev_clk"] = clk
        if node_type == "SHIFT_SISO":
            return {"sout": bits[3]}, state
        return {f"q{i}": bits[i] for i in range(4)}, state

    if node_type == "SHIFT_PISO":
        bits = list(state.get("bits") or [0, 0, 0, 0])
        if reset == 1:
            bits = [0, 0, 0, 0]
        elif rising:
            if inp.get("load", 0) == 1:
                bits = [inp["d0"], inp["d1"], inp["d2"], inp["d3"]]
            else:
                bits = [0, bits[0], bits[1], bits[2]]
        state["bits"] = bits
        state["prev_clk"] = clk
        return {"sout": bits[3]}, state

    if node_type == "RING_COUNTER":
        bits = list(state.get("bits") or [1, 0, 0, 0])
        if reset == 1:
            bits = [1, 0, 0, 0]
        elif rising:
            bits = [bits[3], bits[0], bits[1], bits[2]]
        state["bits"] = bits
        state["prev_clk"] = clk
        return {f"q{i}": bits[i] for i in range(4)}, state

    if node_type == "JOHNSON_COUNTER":
        bits = list(state.get("bits") or [0, 0, 0, 0])
        if reset == 1:
            bits = [0, 0, 0, 0]
        elif rising:
            bits = [1 - bits[3], bits[0], bits[1], bits[2]]
        state["bits"] = bits
        state["prev_clk"] = clk
        return {f"q{i}": bits[i] for i in range(4)}, state

    if node_type == "COUNTER_MOD_N":
        mod = max(2, min(16, int((config or {}).get("mod", 10))))
        count = int(state.get("count", 0)) % mod
        if reset == 1:
            count = 0
        elif rising:
            count = (count + 1) % mod
        state["count"] = count
        state["prev_clk"] = clk
        outputs = {f"q{i}": (count >> i) & 1 for i in range(4)}
        outputs["tc"] = 1 if count == mod - 1 else 0
        return outputs, state

    return {}, state


def _get_current_seq_outputs(node_type: str, state: dict[str, Any], config: dict[str, Any]) -> dict[str, int]:
    if node_type in ("SR_LATCH", "SR_FF", "D_FF", "JK_FF", "T_FF"):
        q = _bit(state.get("q", 0))
        return {"q": q, "qbar": 1 - q}
    if node_type in ("REGISTER_PIPO", "SHIFT_SIPO", "RING_COUNTER", "JOHNSON_COUNTER"):
        default = [1, 0, 0, 0] if node_type == "RING_COUNTER" else [0, 0, 0, 0]
        bits = list(state.get("bits") or default)
        return {f"q{i}": bits[i] for i in range(4)}
    if node_type in ("SHIFT_SISO", "SHIFT_PISO"):
        bits = list(state.get("bits") or [0, 0, 0, 0])
        return {"sout": bits[3]}
    if node_type == "COUNTER_MOD_N":
        mod = max(2, min(16, int((config or {}).get("mod", 10))))
        count = int(state.get("count", 0)) % mod
        out = {f"q{i}": (count >> i) & 1 for i in range(4)}
        out["tc"] = 1 if count == mod - 1 else 0
        return out
    return {}


def simulate_circuit_graph(
    nodes: list[dict[str, Any]],
    wires: list[dict[str, Any]],
    sequential_state: dict[str, dict[str, Any]] | None = None,
    *,
    reset_sequential: bool = False,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    seq_state_in = {} if reset_sequential else dict(sequential_state or {})

    node_by_id: dict[str, dict[str, Any]] = {}
    for node in nodes:
        nid = str(node.get("id", "")).strip()
        ntype = str(node.get("type", "")).strip()
        if not nid or ntype not in COMPONENT_REGISTRY:
            errors.append(f"Unsupported or invalid node '{nid}' ({ntype}).")
            continue
        node_by_id[nid] = node

    # Validate wires & detect multiple drivers on a single input pin
    valid_wires: list[dict[str, Any]] = []
    driver_for_input: dict[tuple[str, str], tuple[str, str, str]] = {}
    for wire in wires:
        wid = str(wire.get("id", ""))
        from_node = str(wire.get("fromNode", ""))
        from_pin = str(wire.get("fromPin", ""))
        to_node = str(wire.get("toNode", ""))
        to_pin = str(wire.get("toPin", ""))

        src = node_by_id.get(from_node)
        dst = node_by_id.get(to_node)
        if not src or not dst:
            errors.append(f"Wire '{wid}' references missing node.")
            continue
        src_spec = COMPONENT_REGISTRY[src["type"]]
        dst_spec = COMPONENT_REGISTRY[dst["type"]]
        if from_pin not in src_spec["outputs"] or to_pin not in dst_spec["inputs"]:
            errors.append(f"Wire '{wid}' has invalid terminal direction ({from_node}.{from_pin} -> {to_node}.{to_pin}).")
            continue
        if (to_node, to_pin) in driver_for_input:
            errors.append(f"Multiple drivers connected to input {to_node}.{to_pin}.")
            continue
        driver_for_input[(to_node, to_pin)] = (wid, from_node, from_pin)
        valid_wires.append(wire)

    # Check unconnected inputs (warn cleanly; default unconnected pins to 0)
    for nid, node in node_by_id.items():
        spec = COMPONENT_REGISTRY[node["type"]]
        for pin in spec["inputs"]:
            if (nid, pin) not in driver_for_input:
                warnings.append(f"Unconnected input {nid}.{pin} defaults to 0.")

    if errors:
        return {
            "valid": False,
            "nodeOutputs": {},
            "wireStates": {},
            "probeOutputs": {},
            "sequentialState": seq_state_in,
            "operationTrace": [],
            "diagnostics": {"errors": errors, "warnings": warnings},
        }

    # Build combinational DAG (sequential nodes act as state boundaries)
    comb_ids = [nid for nid, n in node_by_id.items() if not COMPONENT_REGISTRY[n["type"]]["sequential"]]
    in_degree: dict[str, int] = {nid: 0 for nid in comb_ids}
    adj: dict[str, list[str]] = defaultdict(list)

    for (to_node, _to_pin), (_wid, from_node, _from_pin) in driver_for_input.items():
        if to_node in in_degree and from_node in in_degree:
            adj[from_node].append(to_node)
            in_degree[to_node] += 1

    queue = deque([nid for nid, deg in in_degree.items() if deg == 0])
    topo_order: list[str] = []
    while queue:
        curr = queue.popleft()
        topo_order.append(curr)
        for nxt in adj[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    if len(topo_order) != len(comb_ids):
        errors.append("Combinational cycle detected. Break feedback loops with a clocked sequential element.")
        return {
            "valid": False,
            "nodeOutputs": {},
            "wireStates": {},
            "probeOutputs": {},
            "sequentialState": seq_state_in,
            "operationTrace": [],
            "diagnostics": {"errors": errors, "warnings": warnings},
        }

    node_outputs: dict[str, dict[str, int]] = {}
    new_seq_state: dict[str, dict[str, Any]] = {}
    trace: list[dict[str, Any]] = []

    # Seed sequential nodes with their previous state outputs so downstream combinational logic sees them
    for nid, node in node_by_id.items():
        spec = COMPONENT_REGISTRY[node["type"]]
        if spec["sequential"]:
            node_outputs[nid] = _get_current_seq_outputs(
                node["type"], seq_state_in.get(nid, {}), node.get("config") or {}
            )

    # Phase 1: Evaluate combinational & input nodes in topological order
    for nid in topo_order:
        node = node_by_id[nid]
        ntype = node["type"]
        cfg = node.get("config") or {}
        if ntype == "SWITCH":
            out = {"q": _bit(cfg.get("value", 0))}
            inp = {}
        elif ntype == "CLOCK":
            out = {"clk": _bit(cfg.get("value", 0))}
            inp = {}
        elif ntype == "PROBE":
            drv = driver_for_input.get((nid, "d"))
            val = node_outputs.get(drv[1], {}).get(drv[2], 0) if drv else 0
            inp = {"d": val}
            out = {}
        else:
            spec = COMPONENT_REGISTRY[ntype]
            inp = {}
            for pin in spec["inputs"]:
                drv = driver_for_input.get((nid, pin))
                inp[pin] = node_outputs.get(drv[1], {}).get(drv[2], 0) if drv else 0
            out = _eval_combinational(ntype, inp)
        node_outputs[nid] = out
        trace.append({"nodeId": nid, "type": ntype, "inputs": inp, "outputs": out})

    # Phase 2: Evaluate sequential components on current inputs / clock edges
    for nid, node in node_by_id.items():
        spec = COMPONENT_REGISTRY[node["type"]]
        if not spec["sequential"]:
            continue
        inp = {}
        for pin in spec["inputs"]:
            drv = driver_for_input.get((nid, pin))
            inp[pin] = node_outputs.get(drv[1], {}).get(drv[2], 0) if drv else 0
        out, updated_state = _eval_sequential(
            nid,
            node["type"],
            inp,
            seq_state_in.get(nid, {}),
            node.get("config") or {},
            warnings,
        )
        node_outputs[nid] = out
        new_seq_state[nid] = updated_state
        trace.append({"nodeId": nid, "type": node["type"], "inputs": inp, "outputs": out, "sequential": True})

    # Re-evaluate downstream combinational probes/gates if any sequential output changed
    for nid in topo_order:
        node = node_by_id[nid]
        ntype = node["type"]
        if ntype in ("SWITCH", "CLOCK", "CONST_0", "CONST_1"):
            continue
        if ntype == "PROBE":
            drv = driver_for_input.get((nid, "d"))
            val = node_outputs.get(drv[1], {}).get(drv[2], 0) if drv else 0
            node_outputs[nid] = {"value": val}
        else:
            spec = COMPONENT_REGISTRY[ntype]
            inp = {}
            for pin in spec["inputs"]:
                drv = driver_for_input.get((nid, pin))
                inp[pin] = node_outputs.get(drv[1], {}).get(drv[2], 0) if drv else 0
            node_outputs[nid] = _eval_combinational(ntype, inp)

    wire_states = {
        str(w["id"]): node_outputs.get(str(w["fromNode"]), {}).get(str(w["fromPin"]), 0)
        for w in valid_wires
    }
    probe_outputs = {
        nid: {
            "label": node.get("label") or nid,
            "value": node_outputs.get(nid, {}).get("value", 0),
        }
        for nid, node in node_by_id.items()
        if node["type"] == "PROBE"
    }

    return {
        "valid": True,
        "nodeOutputs": node_outputs,
        "wireStates": wire_states,
        "probeOutputs": probe_outputs,
        "sequentialState": new_seq_state,
        "operationTrace": trace,
        "diagnostics": {"errors": errors, "warnings": warnings},
    }
