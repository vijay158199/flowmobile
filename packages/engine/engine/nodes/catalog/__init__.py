"""All node types, grouped by category. Each module exposes NODES: list[NodeSpec]."""

from . import ai, data, integrations, logic, output, triggers

ALL = [*triggers.NODES, *ai.NODES, *data.NODES, *logic.NODES, *integrations.NODES, *output.NODES]
