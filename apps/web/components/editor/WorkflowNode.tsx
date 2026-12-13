"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo, useMemo } from "react";

import { CATEGORY_COLORS, useRegistry } from "@/lib/nodes/registry";
import { validateNode } from "@/lib/nodes/validate";
import type { FlowNode } from "@/lib/workflow/convert";

/** Pretty label for a named output handle: "case1" -> "Case 1". */
function handleLabel(h: string) {
  return h.replace(/(\d+)$/, " $1").replace(/^./, (c) => c.toUpperCase());
}

/**
 * One node on the canvas. Purely presentational: it renders the workflow node it is given and its
 * connection handles. All editing goes through the editor's actions.
 */
function WorkflowNodeView({ data, selected }: NodeProps<FlowNode>) {
  const wf = data.wf;
  const spec = useRegistry((s) => s.registry.byType[wf.type]);
  const issues = useMemo(
    () => (spec ? validateNode(spec, wf.parameters, wf.credentials).length : 0),
    [spec, wf.parameters, wf.credentials],
  );
  const color = spec ? CATEGORY_COLORS[spec.category] : "#6b7280";
  const inputs = spec?.inputs ?? ["main"];
  const outputs = spec?.outputs ?? ["main"];
  const named = outputs.length > 1 || (outputs[0] !== undefined && outputs[0] !== "main");

  return (
    <div
      data-node-name={wf.name}
      className={`fm-node relative flex w-[220px] items-stretch rounded-2xl border bg-surface shadow-sm transition-shadow ${
        selected ? "border-primary ring-2 ring-primary/40" : "border-border"
      } ${wf.disabled ? "opacity-55" : ""}`}
    >
      <span aria-hidden className="w-1.5 shrink-0 rounded-l-2xl" style={{ background: color }} />
      <div className="min-w-0 flex-1 px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{wf.name}</span>
          {issues > 0 && !wf.disabled && (
            <span
              className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
              title={`${issues} ${issues === 1 ? "setting needs" : "settings need"} attention`}
              aria-label={`${issues} ${issues === 1 ? "issue" : "issues"}`}
              data-testid="node-issues"
            >
              {issues}
            </span>
          )}
          {wf.disabled && (
            <span className="shrink-0 rounded-full bg-surface-2 px-1.5 text-[10px] font-semibold uppercase text-muted">Off</span>
          )}
        </div>
        <div className="truncate text-xs text-muted">{spec ? spec.name : wf.type}</div>
        {named && (
          <div className="mt-1 flex flex-col items-end">
            {outputs.map((h) => (
              <span key={h} className="text-[11px] leading-7 text-muted">
                {handleLabel(h)}
              </span>
            ))}
          </div>
        )}
      </div>

      {inputs.map((h) => (
        <Handle key={h} id={h} type="target" position={Position.Left} className="fm-handle" aria-label={`${wf.name} input`} />
      ))}
      {outputs.map((h, i) => (
        <Handle
          key={h}
          id={h}
          type="source"
          position={Position.Right}
          className="fm-handle"
          aria-label={`${wf.name} output ${handleLabel(h)}`}
          // Named outputs line up with their 28px label rows (far enough apart to tap); a single
          // output sits mid-height.
          style={named ? { top: "auto", bottom: 10 + (outputs.length - 1 - i) * 28 } : undefined}
        />
      ))}
    </div>
  );
}

export const WorkflowNode = memo(WorkflowNodeView);
export const nodeTypes = { workflow: WorkflowNode };
