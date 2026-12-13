"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Icon } from "@/components/ui/icons";
import { CATEGORY_COLORS, CATEGORY_LABELS, useRegistry } from "@/lib/nodes/registry";
import { issuesByPath, isVisible, validateNode, visibleSlots } from "@/lib/nodes/validate";
import type { WfNode } from "@/lib/workflow/types";

import { CredentialPicker } from "./CredentialPicker";
import { ParamField, inputCls, withValue } from "./ParamField";

type Tab = "parameters" | "settings";

/**
 * Full-screen settings page for one node (a side panel on wide screens), generated entirely from
 * the node type's parameter schema. Changes apply to the canvas as you type and are autosaved
 * with the workflow; errors are shown inline, with the same rules the server uses.
 */
export function NodeConfigPanel({
  node,
  otherNames,
  readOnly,
  onChange,
  onClose,
}: {
  node: WfNode;
  /** Names of the other nodes (names must be unique). */
  otherNames: string[];
  readOnly: boolean;
  onChange: (next: WfNode) => void;
  onClose: () => void;
}) {
  const spec = useRegistry((s) => s.registry.byType[node.type]);
  const [tab, setTab] = useState<Tab>("parameters");
  const params = useMemo(() => node.parameters ?? {}, [node.parameters]);
  const creds = useMemo(() => node.credentials ?? {}, [node.credentials]);
  const issues = useMemo(() => (spec ? validateNode(spec, params, creds) : []), [spec, params, creds]);
  const errors = useMemo(() => issuesByPath(issues), [issues]);
  const ref = useRef<HTMLDivElement>(null);

  // Android back button / Escape closes the page instead of leaving the editor.
  useEffect(() => {
    history.pushState({ fmNodeConfig: true }, "");
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    ref.current?.focus();
    return () => window.removeEventListener("popstate", onPop);
  }, [onClose]);
  const close = () => {
    if ((history.state as { fmNodeConfig?: boolean } | null)?.fmNodeConfig) history.back();
    else onClose();
  };

  const [nameDraft, setNameDraft] = useState(node.name);
  const nameError = !nameDraft.trim()
    ? "Enter a name"
    : otherNames.some((n) => n.toLowerCase() === nameDraft.trim().toLowerCase())
      ? "Another node already has that name"
      : nameDraft.length > 120
        ? "At most 120 characters"
        : null;

  const set = (patch: Partial<WfNode>) => onChange({ ...node, ...patch });

  const slots = spec ? visibleSlots(spec, params) : [];
  const fields = spec ? spec.parameters.filter((p) => isVisible(p.showIf, params, spec.parameters)) : [];
  const hasError = (spec?.outputs ?? []).includes("error");

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-label={`${node.name} settings`}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      className="fixed inset-0 z-30 flex animate-fade-in flex-col bg-bg outline-none md:inset-y-0 md:left-auto md:right-0 md:w-[min(480px,100vw)] md:border-l md:border-border md:shadow-2xl"
    >
      <header className="flex items-center gap-1 border-b border-border bg-surface px-1 pb-1 pt-[calc(env(safe-area-inset-top)+0.25rem)]">
        <button
          type="button"
          onClick={close}
          aria-label="Close settings"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2"
        >
          <Icon name="back" />
        </button>
        <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: spec ? CATEGORY_COLORS[spec.category] : "#888" }} />
        <div className="min-w-0 flex-1 px-1">
          <h2 className="truncate text-base font-semibold leading-tight">{node.name}</h2>
          <p className="truncate text-xs text-muted">
            {spec ? `${spec.name} · ${CATEGORY_LABELS[spec.category]}` : node.type}
          </p>
        </div>
        <span
          className={`mr-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${issues.length ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}
          data-testid="config-status"
        >
          {issues.length ? `${issues.length} to fix` : "Ready"}
        </span>
        <button
          type="button"
          onClick={close}
          className="mr-1 min-h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-semibold text-primary-contrast"
        >
          Done
        </button>
      </header>

      <div role="tablist" aria-label="Node settings" className="flex border-b border-border bg-surface px-2">
        {(["parameters", "settings"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-12 flex-1 border-b-2 text-sm font-semibold ${tab === t ? "border-primary text-primary" : "border-transparent text-muted"}`}
          >
            {t === "parameters" ? "Parameters" : "Node settings"}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex max-w-xl flex-col gap-5 p-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          {!spec && (
            <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
              This app doesn&apos;t know the node type &ldquo;{node.type}&rdquo;. Its settings are kept as they are.
            </p>
          )}
          {spec && tab === "parameters" && (
            <>
              <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
                {spec.description} This node runs from Phase {spec.phase}; you can set it up now.
                {fields.some((f) => f.expressions && ["string", "text"].includes(f.kind)) &&
                  " Text fields accept {{ expressions }} that read data from earlier nodes when the workflow runs."}
              </p>
              {slots.map((slot) => (
                <CredentialPicker
                  key={slot.key}
                  slot={slot}
                  value={creds[slot.key]}
                  error={errors[`credentials.${slot.key}`]}
                  disabled={readOnly}
                  onChange={(id) => {
                    const next = { ...creds };
                    if (id) next[slot.key] = id;
                    else delete next[slot.key];
                    set({ credentials: next });
                  }}
                />
              ))}
              {fields.length === 0 && <p className="text-sm text-muted">This node has no parameters.</p>}
              {fields.map((p) => (
                <ParamField
                  key={p.key}
                  param={p}
                  value={params[p.key]}
                  errors={errors}
                  path={`parameters.${p.key}`}
                  disabled={readOnly}
                  onChange={(v) => set({ parameters: withValue(params, p.key, v) })}
                />
              ))}
            </>
          )}

          {tab === "settings" && (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="node-name" className="text-sm font-medium">
                  Name
                </label>
                <input
                  id="node-name"
                  value={nameDraft}
                  disabled={readOnly}
                  maxLength={140}
                  aria-invalid={nameError ? true : undefined}
                  onChange={(e) => {
                    setNameDraft(e.target.value);
                    const v = e.target.value.trim();
                    if (v && v.length <= 120 && !otherNames.some((n) => n.toLowerCase() === v.toLowerCase())) set({ name: v });
                  }}
                  className={`${inputCls} min-h-12 ${nameError ? "border-danger" : "border-border"}`}
                />
                {nameError && <p className="text-xs font-medium text-danger">{nameError}. The node keeps its last valid name.</p>}
                <p className="text-xs text-muted">Other nodes refer to this one by name in expressions.</p>
              </div>

              <SettingRow label="Disabled" help="A disabled node is skipped and passes its input straight through.">
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!node.disabled}
                  aria-label="Disabled"
                  disabled={readOnly}
                  onClick={() => set({ disabled: !node.disabled })}
                  className={`relative h-8 w-14 shrink-0 rounded-full transition ${node.disabled ? "bg-primary" : "bg-border"}`}
                >
                  <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${node.disabled ? "left-7" : "left-1"}`} />
                </button>
              </SettingRow>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="node-onerror" className="text-sm font-medium">
                  If this node fails
                </label>
                <select
                  id="node-onerror"
                  value={node.onError ?? "stop"}
                  disabled={readOnly}
                  onChange={(e) => set({ onError: e.target.value as WfNode["onError"] })}
                  className={`${inputCls} min-h-12 border-border`}
                >
                  <option value="stop">Stop the run</option>
                  <option value="continue">Continue with the next node</option>
                  {hasError && <option value="route">Send to the Error output</option>}
                </select>
              </div>

              <NumberSetting
                id="node-attempts"
                label="Attempts"
                help="1 means no retries. Retries wait longer each time (exponential backoff)."
                min={1}
                max={10}
                value={node.retry?.maxAttempts ?? 1}
                disabled={readOnly}
                onChange={(n) =>
                  set({ retry: n && n > 1 ? { maxAttempts: n, backoff: node.retry?.backoff ?? "exponential", baseMs: node.retry?.baseMs ?? 1000 } : null })
                }
              />
              {(node.retry?.maxAttempts ?? 1) > 1 && (
                <NumberSetting
                  id="node-backoff"
                  label="First retry after (ms)"
                  min={0}
                  max={600000}
                  value={node.retry?.baseMs ?? 1000}
                  disabled={readOnly}
                  onChange={(n) => node.retry && set({ retry: { ...node.retry, baseMs: n ?? 1000 } })}
                />
              )}
              <NumberSetting
                id="node-timeout"
                label="Timeout (seconds)"
                help="Leave empty for the workflow's default."
                min={1}
                max={3600}
                value={node.timeoutSeconds ?? undefined}
                disabled={readOnly}
                onChange={(n) => set({ timeoutSeconds: n ?? null })}
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="node-notes" className="text-sm font-medium">
                  Notes
                </label>
                <textarea
                  id="node-notes"
                  rows={3}
                  maxLength={2000}
                  value={node.notes ?? ""}
                  disabled={readOnly}
                  onChange={(e) => set({ notes: e.target.value || undefined })}
                  className={`${inputCls} border-border py-2.5`}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {help && <span className="block text-xs text-muted">{help}</span>}
      </span>
      {children}
    </div>
  );
}

/** Whole-number setting that only commits values inside [min, max]. */
function NumberSetting({
  id,
  label,
  help,
  min,
  max,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  help?: string;
  min: number;
  max: number;
  value: number | undefined;
  disabled?: boolean;
  onChange: (n: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const n = Number(text);
  const err = text.trim() !== "" && (!/^\d+$/.test(text.trim()) || n < min || n > max) ? `Enter a whole number from ${min} to ${max}` : null;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        disabled={disabled}
        aria-invalid={err ? true : undefined}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const v = Number(t.trim());
          if (t.trim() === "") onChange(undefined);
          else if (/^\d+$/.test(t.trim()) && v >= min && v <= max) onChange(v);
        }}
        className={`${inputCls} min-h-12 ${err ? "border-danger" : "border-border"}`}
      />
      {err && <p className="text-xs font-medium text-danger">{err}</p>}
      {help && <p className="text-xs text-muted">{help}</p>}
    </div>
  );
}
