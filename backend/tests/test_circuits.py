from app.circuits.adder_4bit import simulate_adder_4bit, truth_table_adder_4bit
from app.circuits.arithmetic_unit import simulate_arithmetic_unit, truth_table_arithmetic_unit
from app.circuits.full_adder import full_adder_cell, simulate_full_adder, truth_table_full_adder
from app.circuits.full_subtractor import (
    full_subtractor_cell,
    simulate_full_subtractor,
    truth_table_full_subtractor,
)
from app.circuits.multiplexer import simulate_mux, truth_table_mux
from app.circuits.subtractor_4bit import simulate_subtractor_4bit, truth_table_subtractor_4bit


def test_mux_all_64_combinations():
    rows = truth_table_mux()
    assert len(rows) == 64
    for row in rows:
        inp = row["input"]
        sel = (inp["s1"] << 1) | inp["s0"]
        assert row["output"]["y"] == inp[f"d{sel}"]
        assert simulate_mux(inp)["selected"] == sel


def test_full_adder_all_8_combinations():
    rows = truth_table_full_adder()
    assert len(rows) == 8
    for row in rows:
        inp = row["input"]
        total = inp["a"] + inp["b"] + inp["cin"]
        expected = {"sum": total & 1, "cout": 1 if total >= 2 else 0}
        assert row["output"] == expected
        assert full_adder_cell(inp["a"], inp["b"], inp["cin"]) == expected
        assert simulate_full_adder(inp)["outputs"] == expected


def test_adder_4bit_all_512_combinations():
    rows = truth_table_adder_4bit()
    assert len(rows) == 512
    for row in rows:
        inp = row["input"]
        total = inp["a"] + inp["b"] + inp["cin"]
        expected = {"sum": total & 15, "cout": 1 if total > 15 else 0}
        assert row["output"] == expected
        sim = simulate_adder_4bit(inp)
        assert sim["outputs"] == expected
        assert len(sim["stages"]) == 4


def test_full_subtractor_all_8_combinations():
    rows = truth_table_full_subtractor()
    assert len(rows) == 8
    for row in rows:
        inp = row["input"]
        diff = inp["a"] - inp["b"] - inp["bin"]
        expected = {"difference": diff % 2, "bout": 1 if diff < 0 else 0}
        assert row["output"] == expected
        assert full_subtractor_cell(inp["a"], inp["b"], inp["bin"]) == expected
        assert simulate_full_subtractor(inp)["outputs"] == expected


def test_subtractor_4bit_all_256_combinations_and_edge_cases():
    rows = truth_table_subtractor_4bit()
    assert len(rows) == 256
    for row in rows:
        inp = row["input"]
        diff = inp["a"] - inp["b"]
        expected_diff = diff % 16
        expected_borrow = 1 if diff < 0 else 0
        assert row["output"] == {
            "difference": expected_diff,
            "borrow": expected_borrow,
            "underflow": bool(expected_borrow),
            "twosComplement": expected_diff,
        }

    assert simulate_subtractor_4bit({"a": 0, "b": 0})["outputs"] == {
        "difference": 0,
        "borrow": 0,
        "underflow": False,
        "twosComplement": 0,
    }
    assert simulate_subtractor_4bit({"a": 0, "b": 1})["outputs"] == {
        "difference": 15,
        "borrow": 1,
        "underflow": True,
        "twosComplement": 15,
    }
    assert simulate_subtractor_4bit({"a": 15, "b": 0})["outputs"] == {
        "difference": 15,
        "borrow": 0,
        "underflow": False,
        "twosComplement": 15,
    }
    assert simulate_subtractor_4bit({"a": 15, "b": 15})["outputs"] == {
        "difference": 0,
        "borrow": 0,
        "underflow": False,
        "twosComplement": 0,
    }
    assert simulate_subtractor_4bit({"a": 8, "b": 3})["outputs"] == {
        "difference": 5,
        "borrow": 0,
        "underflow": False,
        "twosComplement": 5,
    }
    res_3_8 = simulate_subtractor_4bit({"a": 3, "b": 8})
    assert res_3_8["outputs"] == {
        "difference": 11,
        "borrow": 1,
        "underflow": True,
        "twosComplement": 11,
    }
    assert [s["borrowOut"] for s in res_3_8["stages"]] == [0, 0, 0, 1]


def test_arithmetic_unit_operations_and_twos_complement_subtraction():
    for a in range(16):
        for b in range(16):
            add_res = simulate_arithmetic_unit({"a": a, "b": b, "operation": "add"})
            assert add_res["outputs"]["result"] == (a + b) & 15
            assert add_res["outputs"]["flag"] == (1 if a + b > 15 else 0)

            sub_res = simulate_arithmetic_unit({"a": a, "b": b, "operation": "sub"})
            assert sub_res["outputs"]["result"] == (a + ((~b) & 15) + 1) & 15
            assert sub_res["outputs"]["flag"] == (1 if a < b else 0)
            assert any("A + NOT(B) + 1" in step for step in sub_res["steps"])

        inc_res = simulate_arithmetic_unit({"a": a, "b": 0, "operation": "inc"})
        assert inc_res["outputs"]["result"] == (a + 1) & 15
        assert inc_res["outputs"]["flag"] == (1 if a == 15 else 0)

        dec_res = simulate_arithmetic_unit({"a": a, "b": 0, "operation": "dec"})
        assert dec_res["outputs"]["result"] == (a + 15) & 15
        assert dec_res["outputs"]["flag"] == (1 if a == 0 else 0)

    rows = truth_table_arithmetic_unit()
    assert len(rows) == 1024
    seen = set()
    for row in rows:
        inp = row["input"]
        out = row["output"]
        a, b, op = inp["a"], inp["b"], inp["operation"]
        seen.add((a, b, op))
        if op == "add":
            assert out["result"] == (a + b) & 15
            assert out["flag"] == (1 if a + b > 15 else 0)
        elif op == "sub":
            assert out["result"] == (a - b) & 15
            assert out["flag"] == (1 if a < b else 0)
        elif op == "inc":
            assert out["result"] == (a + 1) & 15
            assert out["flag"] == (1 if a == 15 else 0)
        else:
            assert out["result"] == (a - 1) & 15
            assert out["flag"] == (1 if a == 0 else 0)
    assert len(seen) == 1024
