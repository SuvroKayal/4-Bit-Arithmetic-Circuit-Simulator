import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.circuits.builder_registry import COMPONENT_REGISTRY  # noqa: E402
from app.circuits.graph_engine import simulate_circuit_graph  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


def test_component_registry_and_builder_endpoint():
    for required in [
        "SWITCH", "CONST_0", "CONST_1", "CLOCK", "PROBE",
        "AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR",
        "HALF_ADDER", "FULL_ADDER", "HALF_SUBTRACTOR", "FULL_SUBTRACTOR",
        "MUX_2TO1", "MUX_4TO1", "DEMUX_1TO2", "DECODER_2TO4", "ENCODER_4TO2", "COMPARATOR_1BIT",
        "SR_LATCH", "SR_FF", "D_FF", "JK_FF", "T_FF",
        "REGISTER_PIPO", "SHIFT_SISO", "SHIFT_SIPO", "SHIFT_PISO",
        "RING_COUNTER", "JOHNSON_COUNTER", "COUNTER_MOD_N",
    ]:
        assert required in COMPONENT_REGISTRY

    res = client.get("/api/circuits/builder/components")
    assert res.status_code == 200
    assert len(res.json()["components"]) == len(COMPONENT_REGISTRY)


def test_combinational_fanout_and_graph_simulate_api():
    nodes = [
        {"id": "a", "type": "SWITCH", "config": {"value": 1}},
        {"id": "b", "type": "SWITCH", "config": {"value": 1}},
        {"id": "xor1", "type": "XOR"},
        {"id": "and1", "type": "AND"},
        {"id": "p_sum", "type": "PROBE", "label": "SUM"},
        {"id": "p_carry", "type": "PROBE", "label": "CARRY"},
    ]
    # Fan-out from switches a & b to both XOR and AND (Half Adder)
    wires = [
        {"id": "w1", "fromNode": "a", "fromPin": "q", "toNode": "xor1", "toPin": "a"},
        {"id": "w2", "fromNode": "b", "fromPin": "q", "toNode": "xor1", "toPin": "b"},
        {"id": "w3", "fromNode": "a", "fromPin": "q", "toNode": "and1", "toPin": "a"},
        {"id": "w4", "fromNode": "b", "fromPin": "q", "toNode": "and1", "toPin": "b"},
        {"id": "w5", "fromNode": "xor1", "fromPin": "y", "toNode": "p_sum", "toPin": "d"},
        {"id": "w6", "fromNode": "and1", "fromPin": "y", "toNode": "p_carry", "toPin": "d"},
    ]
    res = client.post("/api/circuits/graph/simulate", json={"nodes": nodes, "wires": wires})
    assert res.status_code == 200
    body = res.json()
    assert body["valid"] is True
    assert body["probeOutputs"]["p_sum"]["value"] == 0
    assert body["probeOutputs"]["p_carry"]["value"] == 1
    assert len(body["operationTrace"]) == 6


def test_invalid_connections_multiple_drivers_and_cycles_detected():
    # Multiple drivers on same input
    multi = simulate_circuit_graph(
        [{"id": "c0", "type": "CONST_0"}, {"id": "c1", "type": "CONST_1"}, {"id": "n", "type": "NOT"}],
        [
            {"id": "w1", "fromNode": "c0", "fromPin": "q", "toNode": "n", "toPin": "a"},
            {"id": "w2", "fromNode": "c1", "fromPin": "q", "toNode": "n", "toPin": "a"},
        ],
    )
    assert multi["valid"] is False
    assert any("Multiple drivers" in e for e in multi["diagnostics"]["errors"])

    # Combinational cycle detected
    cycle = simulate_circuit_graph(
        [{"id": "g1", "type": "NOT"}, {"id": "g2", "type": "NOT"}],
        [
            {"id": "w1", "fromNode": "g1", "fromPin": "y", "toNode": "g2", "toPin": "a"},
            {"id": "w2", "fromNode": "g2", "fromPin": "y", "toNode": "g1", "toPin": "a"},
        ],
    )
    assert cycle["valid"] is False
    assert any("cycle" in e.lower() for e in cycle["diagnostics"]["errors"])


def test_sequential_flip_flops_counters_and_reset():
    # D Flip-Flop rising edge + async reset + preset
    nodes = [
        {"id": "d", "type": "SWITCH", "config": {"value": 1}},
        {"id": "clk", "type": "CLOCK", "config": {"value": 0}},
        {"id": "rst", "type": "SWITCH", "config": {"value": 0}},
        {"id": "dff", "type": "D_FF"},
    ]
    wires = [
        {"id": "w1", "fromNode": "d", "fromPin": "q", "toNode": "dff", "toPin": "d"},
        {"id": "w2", "fromNode": "clk", "fromPin": "clk", "toNode": "dff", "toPin": "clk"},
        {"id": "w3", "fromNode": "rst", "fromPin": "q", "toNode": "dff", "toPin": "reset"},
    ]
    s1 = simulate_circuit_graph(nodes, wires, {})
    assert s1["nodeOutputs"]["dff"] == {"q": 0, "qbar": 1}

    # Rising edge 0 -> 1 captures D=1
    nodes[1]["config"]["value"] = 1
    s2 = simulate_circuit_graph(nodes, wires, s1["sequentialState"])
    assert s2["nodeOutputs"]["dff"] == {"q": 1, "qbar": 0}

    # Async reset clears Q=0 even while clk=1
    nodes[2]["config"]["value"] = 1
    s3 = simulate_circuit_graph(nodes, wires, s2["sequentialState"])
    assert s3["nodeOutputs"]["dff"] == {"q": 0, "qbar": 1}

    # Mod-4 Counter rollover & terminal count
    c_nodes = [{"id": "clk", "type": "CLOCK", "config": {"value": 0}}, {"id": "cnt", "type": "COUNTER_MOD_N", "config": {"mod": 4}}]
    c_wires = [{"id": "wc", "fromNode": "clk", "fromPin": "clk", "toNode": "cnt", "toPin": "clk"}]
    seq = {}
    counts = []
    for _ in range(5):
        c_nodes[0]["config"]["value"] = 1
        r_hi = simulate_circuit_graph(c_nodes, c_wires, seq)
        counts.append((r_hi["sequentialState"]["cnt"]["count"], r_hi["nodeOutputs"]["cnt"]["tc"]))
        c_nodes[0]["config"]["value"] = 0
        r_lo = simulate_circuit_graph(c_nodes, c_wires, r_hi["sequentialState"])
        seq = r_lo["sequentialState"]
    assert counts == [(1, 0), (2, 0), (3, 1), (0, 0), (1, 0)]

    # SR Latch invalid S=1, R=1 warning
    sr = simulate_circuit_graph(
        [{"id": "s", "type": "CONST_1"}, {"id": "r", "type": "CONST_1"}, {"id": "sr", "type": "SR_LATCH"}],
        [
            {"id": "ws", "fromNode": "s", "fromPin": "q", "toNode": "sr", "toPin": "s"},
            {"id": "wr", "fromNode": "r", "fromPin": "q", "toNode": "sr", "toPin": "r"},
        ],
    )
    assert any("invalid state" in w for w in sr["diagnostics"]["warnings"])
