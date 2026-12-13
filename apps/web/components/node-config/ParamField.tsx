"use client";

import { useId, useState } from "react";

import { Icon } from "@/components/ui/icons";
import { isVisible } from "@/lib/nodes/validate";
import type { Param } from "@/lib/nodes/types";

type Values = Record<string, unknown>;

export const inputCls =
  "w-full rounded-xl border bg-surface px-3 text-base text-text outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-60";
const border = (err?: string) => (err ? "border-danger" : "border-border");

/** One form field for a node parameter, chosen by its kind. Collections render their rows recursively. */
export function ParamField({
  param: p,
  value,
  onChange,
  errors,
  path,
  disabled,
}: {
  param: Param;
  value: unknown;
  onChange: (v: unknown) => void;
  /** Error messages by path, e.g. "parameters.conditions[0].value". */
  errors: Record<string, string>;
  path: string;
  disabled?: boolean;
}) {
  const id = useId();
  const err = errors[path];
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [p.help ? hintId : null, err ? errId : null].filter(Boolean).join(" ") || undefined;
  const a11y = { id, "aria-invalid": err ? true : undefined, "aria-describedby": describedBy, disabled };

  let control: React.ReactNode;
  switch (p.kind) {
    case "boolean":
      return (
        <div className="flex items-center justify-between gap-3 py-1" data-param={p.key}>
          <span className="min-w-0">
            <span id={`${id}-l`} className="block text-sm font-medium">
              {p.label}
            </span>
            {p.help && (
              <span id={hintId} className="block text-xs text-muted">
                {p.help}
              </span>
            )}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={value === true}
            aria-labelledby={`${id}-l`}
            disabled={disabled}
            onClick={() => onChange(!(value === true))}
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${value === true ? "bg-primary" : "bg-border"}`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${value === true ? "left-7" : "left-1"}`}
            />
          </button>
        </div>
      );
    case "select":
      control = (
        <select
          {...a11y}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value || undefined)}
          className={`${inputCls} min-h-12 ${border(err)}`}
        >
          {(!p.required || value === undefined) && <option value="">{p.required ? "Choose…" : "None"}</option>}
          {p.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case "multiselect": {
      const list = Array.isArray(value) ? (value as string[]) : [];
      control = (
        <div role="group" aria-labelledby={`${id}-l`} aria-describedby={describedBy} className="flex flex-wrap gap-2">
          {p.options.map((o) => {
            const on = list.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={disabled}
                onClick={() => onChange(on ? list.filter((x) => x !== o.value) : [...list, o.value])}
                className={`min-h-10 rounded-full border px-3 text-sm ${on ? "border-primary bg-primary text-primary-contrast" : "border-border bg-surface"}`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      );
      break;
    }
    case "number":
    case "integer":
      control = <NumberInput param={p} value={value} onChange={onChange} a11y={a11y} err={err} />;
      break;
    case "text":
    case "code":
      control = (
        <textarea
          {...a11y}
          value={typeof value === "string" ? value : ""}
          placeholder={p.placeholder}
          rows={p.kind === "code" ? 6 : 4}
          spellCheck={p.kind !== "code"}
          onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)}
          className={`${inputCls} py-2.5 ${p.kind === "code" ? "font-mono text-sm" : ""} ${border(err)}`}
        />
      );
      break;
    case "json":
      control = <JsonInput value={value} onChange={onChange} a11y={a11y} err={err} placeholder={p.placeholder} />;
      break;
    case "list":
      control = (
        <RowList
          label={p.label}
          rows={Array.isArray(value) ? (value as string[]) : []}
          blank=""
          disabled={disabled}
          onChange={(rows) => onChange(rows.length ? rows : undefined)}
          render={(row, set, i) => (
            <input
              aria-label={`${p.label} ${i + 1}`}
              value={row}
              placeholder={p.placeholder}
              disabled={disabled}
              onChange={(e) => set(e.target.value)}
              className={`${inputCls} min-h-11 ${border(errors[`${path}[${i}]`])}`}
            />
          )}
        />
      );
      break;
    case "keyvalue":
      control = (
        <RowList
          label={p.label}
          rows={Array.isArray(value) ? (value as { key: string; value: string }[]) : []}
          blank={{ key: "", value: "" }}
          disabled={disabled}
          onChange={(rows) => onChange(rows.length ? rows : undefined)}
          render={(row, set, i) => (
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
              <input
                aria-label={`${p.label} ${i + 1} name`}
                value={row.key}
                placeholder="Name"
                disabled={disabled}
                onChange={(e) => set({ ...row, key: e.target.value })}
                className={`${inputCls} min-h-11 ${border(errors[`${path}[${i}].key`])}`}
              />
              <input
                aria-label={`${p.label} ${i + 1} value`}
                value={row.value}
                placeholder="Value"
                disabled={disabled}
                onChange={(e) => set({ ...row, value: e.target.value })}
                className={`${inputCls} min-h-11 border-border`}
              />
            </div>
          )}
          rowError={(i) => errors[`${path}[${i}].key`]}
        />
      );
      break;
    case "collection":
      control = (
        <RowList
          label={p.label}
          itemLabel={p.label.replace(/s$/, "")}
          rows={Array.isArray(value) ? (value as Values[]) : []}
          blank={Object.fromEntries(p.fields.filter((f) => f.default != null).map((f) => [f.key, f.default]))}
          max={p.maxItems}
          disabled={disabled}
          card
          onChange={(rows) => onChange(rows.length ? rows : undefined)}
          render={(row, set, i) => (
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              {p.fields
                .filter((f) => isVisible(f.showIf, row, p.fields))
                .map((f) => (
                  <ParamField
                    key={f.key}
                    param={f}
                    value={row[f.key]}
                    onChange={(v) => set(withValue(row, f.key, v))}
                    errors={errors}
                    path={`${path}[${i}].${f.key}`}
                    disabled={disabled}
                  />
                ))}
            </div>
          )}
        />
      );
      break;
    default:
      control = (
        <>
          <input
            {...a11y}
            type="text"
            value={typeof value === "string" ? value : ""}
            placeholder={p.placeholder}
            list={p.options.length ? `${id}-opts` : undefined}
            maxLength={p.maxLength ? p.maxLength + 100 : undefined}
            spellCheck={false}
            autoCapitalize="off"
            onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)}
            className={`${inputCls} min-h-12 ${border(err)}`}
          />
          {p.options.length > 0 && (
            <datalist id={`${id}-opts`}>
              {p.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </datalist>
          )}
        </>
      );
  }

  const isGroup = p.kind === "multiselect" || p.kind === "list" || p.kind === "keyvalue" || p.kind === "collection";
  return (
    <div className="flex flex-col gap-1.5" data-param={p.key}>
      {isGroup ? (
        <span id={`${id}-l`} className="text-sm font-medium">
          {p.label}
          {p.required && <span className="text-danger"> *</span>}
        </span>
      ) : (
        <label htmlFor={id} className="text-sm font-medium">
          {p.label}
          {p.required && <span className="text-danger"> *</span>}
        </label>
      )}
      {control}
      {err && (
        <p id={errId} className="flex items-center gap-1 text-xs font-medium text-danger" data-testid="field-error">
          <Icon name="alert" size={14} />
          {err}
        </p>
      )}
      {p.help && (
        <p id={hintId} className="text-xs text-muted">
          {p.help}
        </p>
      )}
    </div>
  );
}

/** Set or clear one key without leaving `undefined` entries in the saved JSON. */
export function withValue(values: Values, key: string, v: unknown): Values {
  const next = { ...values };
  if (v === undefined) delete next[key];
  else next[key] = v;
  return next;
}

function NumberInput({
  param: p,
  value,
  onChange,
  a11y,
  err,
}: {
  param: Param;
  value: unknown;
  onChange: (v: unknown) => void;
  a11y: Record<string, unknown>;
  err?: string;
}) {
  // Text input so expressions ({{ ... }}) and partial input ("1.") are possible; numbers are stored
  // as numbers, anything else as text (and flagged by validation).
  const [text, setText] = useState(value === undefined || value === null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    // The value changed from outside (undo, reset): show it.
    setSeen(value);
    setText(value === undefined || value === null ? "" : String(value));
  }
  return (
    <input
      {...a11y}
      type="text"
      inputMode={p.kind === "integer" ? "numeric" : "decimal"}
      value={text}
      placeholder={p.placeholder || (p.min != null && p.max != null ? `${p.min} to ${p.max}` : "")}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        const trimmed = t.trim();
        const v = trimmed === "" ? undefined : /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : t;
        setSeen(v);
        onChange(v);
      }}
      className={`${inputCls} min-h-12 ${border(err)}`}
    />
  );
}

function JsonInput({
  value,
  onChange,
  a11y,
  err,
  placeholder,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
  a11y: Record<string, unknown> & { id: string };
  err?: string;
  placeholder: string;
}) {
  const show = (v: unknown) => (v === undefined ? "" : JSON.stringify(v, null, 2));
  const [text, setText] = useState(show(value));
  const [parseError, setParseError] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(show(value));
    setParseError(null);
  }
  return (
    <>
      <textarea
        {...a11y}
        value={text}
        rows={5}
        spellCheck={false}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          if (!t.trim()) {
            setParseError(null);
            setSeen(undefined);
            return onChange(undefined);
          }
          try {
            const v = JSON.parse(t);
            setParseError(null);
            setSeen(v);
            onChange(v);
          } catch {
            // Keep the last valid value saved; say why this one isn't used.
            setParseError("Not valid JSON yet. The last valid value is kept.");
          }
        }}
        className={`${inputCls} py-2.5 font-mono text-sm ${border(err ?? parseError ?? undefined)}`}
      />
      {parseError && <p className="text-xs font-medium text-warning">{parseError}</p>}
    </>
  );
}

function RowList<T>({
  label,
  itemLabel,
  rows,
  blank,
  onChange,
  render,
  rowError,
  max,
  disabled,
  card,
}: {
  label: string;
  itemLabel?: string;
  rows: T[];
  blank: T;
  onChange: (rows: T[]) => void;
  render: (row: T, set: (v: T) => void, i: number) => React.ReactNode;
  rowError?: (i: number) => string | undefined;
  max?: number;
  disabled?: boolean;
  card?: boolean;
}) {
  const name = itemLabel ?? label;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div
          key={i}
          className={`flex items-start gap-2 ${card ? "rounded-2xl border border-border bg-surface-2/60 p-3" : ""}`}
          data-row={i}
        >
          {card && <span className="sr-only">{`${name} ${i + 1}`}</span>}
          {render(row, (v) => onChange(rows.map((r, j) => (j === i ? v : r))), i)}
          {!disabled && (
            <button
              type="button"
              aria-label={`Remove ${name.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"
            >
              <Icon name="trash" size={18} />
            </button>
          )}
          {rowError?.(i) && <span className="sr-only">{rowError(i)}</span>}
        </div>
      ))}
      {!disabled && (max == null || rows.length < max) && (
        <button
          type="button"
          onClick={() => onChange([...rows, structuredClone(blank)])}
          className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-dashed border-border text-sm font-medium text-primary hover:bg-surface-2"
        >
          <Icon name="plus" size={18} />
          Add {name.toLowerCase()}
        </button>
      )}
    </div>
  );
}
