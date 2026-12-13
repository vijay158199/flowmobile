"use client";

import { useId, useState } from "react";

import { CredentialFormSheet } from "@/components/credentials/CredentialForm";
import { Icon } from "@/components/ui/icons";
import type { Credential, Page } from "@/lib/api/types";
import { useApi } from "@/lib/api/useApi";
import { useRegistry } from "@/lib/nodes/registry";
import type { CredentialSlot } from "@/lib/nodes/types";

import { inputCls } from "./ParamField";

/**
 * Choose which saved credential a node uses, or add one without leaving the node. Only the
 * credential's id is stored in the workflow; the secret stays on the server.
 */
export function CredentialPicker({
  slot,
  value,
  onChange,
  error,
  disabled,
}: {
  slot: CredentialSlot;
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const types = useRegistry((s) => s.registry.credentialTypeById);
  const slotTypes = slot.types.map((t) => types[t]).filter(Boolean);
  const creatable = slotTypes.filter((t) => t.creatable);
  const { data, error: loadError, reload } = useApi<Page<Credential>>(
    `/api/credentials?limit=200&type=${encodeURIComponent(slot.types.join(","))}`,
  );
  const [adding, setAdding] = useState(false);
  const items = data?.items ?? [];
  const missing = value && data && !items.some((c) => c.id === value);

  return (
    <div className="flex flex-col gap-1.5" data-credential={slot.key}>
      <label htmlFor={id} className="text-sm font-medium">
        {slot.label}
        {slot.required && <span className="text-danger"> *</span>}
      </label>
      <div className="flex gap-2">
        <select
          id={id}
          value={value ?? ""}
          disabled={disabled || (!data && !value)}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value || undefined)}
          className={`${inputCls} min-h-12 min-w-0 flex-1 ${error ? "border-danger" : "border-border"}`}
        >
          <option value="">{data ? (items.length ? "Choose a credential…" : "None saved yet") : "Loading…"}</option>
          {items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({types[c.type]?.name ?? c.type})
            </option>
          ))}
          {value && !items.some((c) => c.id === value) && (
            <option value={value}>{data ? "Deleted credential" : "Saved credential"}</option>
          )}
        </select>
        {!disabled && creatable.length > 0 && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-label={`Add ${slot.label.toLowerCase()}`}
            className="flex min-h-12 shrink-0 items-center gap-1 rounded-xl border border-border bg-surface-2 px-3 text-sm font-semibold"
          >
            <Icon name="plus" size={18} />
            New
          </button>
        )}
      </div>
      {error && (
        <p className="flex items-center gap-1 text-xs font-medium text-danger" data-testid="field-error">
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
      {missing && <p className="text-xs text-danger">The chosen credential was deleted. Choose another.</p>}
      {loadError && (
        <p className="text-xs text-muted">
          {loadError.status === 0 ? "Saved credentials load when you're back online." : loadError.message}{" "}
          <button type="button" onClick={reload} className="font-semibold text-primary underline">
            Retry
          </button>
        </p>
      )}
      {creatable.length === 0 && slotTypes.length > 0 && (
        <p className="text-xs text-muted">{slotTypes.map((t) => t.unavailableReason).join(" ")}</p>
      )}
      <CredentialFormSheet
        open={adding}
        types={slot.types}
        onClose={() => setAdding(false)}
        onSaved={(c) => {
          reload();
          onChange(c.id);
        }}
      />
    </div>
  );
}
