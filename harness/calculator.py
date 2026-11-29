"""Bounded real arithmetic on caller-supplied data. This module is session independent."""
import ast
import math
import operator
import re


MAX_VALUES = 256
MAX_LENGTH = 512
MAX_NODES = 128

OPERATORS = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.Pow: math.pow,
}
UNARY = {
    "abs": abs, "sqrt": math.sqrt, "exp": math.exp, "ln": math.log,
    "log10": math.log10, "sin": math.sin, "cos": math.cos, "tan": math.tan,
    "asin": math.asin, "acos": math.acos, "atan": math.atan, "round": round,
}
SERIES = {
    "sum": math.fsum, "mean": lambda xs: math.fsum(xs) / len(xs),
    "min": min, "max": max,
}
VECTOR_SCHEMA = {
    "type": "array", "items": {"type": "number"}, "minItems": 1, "maxItems": MAX_VALUES,
}
TOOL = {
    "name": "calculate",
    "description": (
        "Calculate one real expression on your own numbers. Use + - * / ^, parentheses, "
        "scientific notation, pi, " + ", ".join(UNARY) + ", atan2(y,x) (radians). "
        "Optional x and y are numeric columns. Arithmetic is elementwise. "
        "sum/mean/min/max reduce a column. diff/mid give adjacent differences/midpoints. "
        "Returns a number or column."
    ),
    "inputSchema": {
        "type": "object", "required": ["expression"], "additionalProperties": False,
        "properties": {
            "expression": {"type": "string", "minLength": 1, "maxLength": MAX_LENGTH},
            "x": VECTOR_SCHEMA, "y": VECTOR_SCHEMA,
        },
    },
    "annotations": {"readOnlyHint": True, "openWorldHint": False, "idempotentHint": True},
}


def number(value):
    if type(value) not in (float, int):
        raise ValueError("Expected a finite real number")
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Expected a finite real number")
    return value


def elementwise(function, *args):
    columns = [arg for arg in args if isinstance(arg, list)]
    if not columns:
        return number(function(*args))
    size = len(columns[0])
    if any(len(column) != size for column in columns):
        raise ValueError("Columns must have the same length")
    return [number(function(*(v[i] if isinstance(v, list) else v for v in args))) for i in range(size)]


def evaluate(node, bindings):
    if isinstance(node, ast.Constant):
        return number(node.value)
    if isinstance(node, ast.Name) and node.id in bindings:
        return bindings[node.id]
    if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.UAdd, ast.USub):
        value = evaluate(node.operand, bindings)
        return value if isinstance(node.op, ast.UAdd) else elementwise(operator.neg, value)
    if isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
        return elementwise(OPERATORS[type(node.op)], evaluate(node.left, bindings),
                           evaluate(node.right, bindings))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        name = node.func.id
        if name == "atan2" and len(node.args) == 2:
            return elementwise(math.atan2, *(evaluate(arg, bindings) for arg in node.args))
        if len(node.args) == 1 and (name in UNARY or name in SERIES or name in ("diff", "mid")):
            value = evaluate(node.args[0], bindings)
            if name in UNARY:
                return elementwise(UNARY[name], value)
            if not isinstance(value, list):
                raise ValueError("Expected a numeric column")
            if name in SERIES:
                return number(SERIES[name](value))
            if len(value) < 2:
                raise ValueError("Adjacent operations need at least two values")
            if name == "diff":
                return [number(b - a) for a, b in zip(value, value[1:])]
            return [number(a * 0.5 + b * 0.5) for a, b in zip(value, value[1:])]
    raise ValueError("Unsupported expression or missing column")


def calculate(args):
    if not isinstance(args, dict) or "expression" not in args or args.keys() - {"expression", "x", "y"}:
        raise ValueError("Expected expression and optional numeric columns x and y")
    expr = args["expression"]
    if not isinstance(expr, str) or not 1 <= len(expr) <= MAX_LENGTH:
        raise ValueError("Expression must be 1 to 512 characters")
    if not re.fullmatch(r"[a-zA-Z0-9.,+*/^() \t-]+", expr):
        raise ValueError("Unsupported expression")
    bindings = {"pi": math.pi}
    try:
        for key in ("x", "y"):
            if key in args:
                values = args[key]
                if not isinstance(values, list) or not 1 <= len(values) <= MAX_VALUES:
                    raise ValueError("A column must contain 1 to 256 numbers")
                bindings[key] = [number(v) for v in values]
        # Parse syntax only. Operations above dispatch exclusively to fixed numeric functions.
        tree = ast.parse(expr.strip().replace("^", "**"), mode="eval")
        if sum(1 for _ in ast.walk(tree)) > MAX_NODES:
            raise ValueError("Expression is too complex")
        return evaluate(tree.body, bindings)
    except (SyntaxError, RecursionError):
        raise ValueError("Invalid expression") from None
    except (ArithmeticError, ValueError) as error:
        # Numeric library failures have no task context. Keep protocol errors predictable.
        if isinstance(error, ArithmeticError) or str(error) == "math domain error":
            raise ValueError("Result outside the finite real domain") from None
        raise
