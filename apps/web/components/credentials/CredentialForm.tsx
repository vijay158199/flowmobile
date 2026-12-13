"use client";

import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ApiError, api } from "@/lib/api/client";
import type { CredentialDetail } from "@/lib/api/types";
import { useRegistry } from "@/lib/nodes/registry";
import type { CredentialField } from "@/lib/nodes/types";

const inputCls =
  "min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-text outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/30";

/**
 * Create or edit a credential. Secret fields are sent once and never shown again: when editing,
 * they stay empty and an empty secret keeps the stored value.
 */
export function CredentialFormSheet({
  open,
  onClose,
  onSaved,
  types,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (c: CredentialDetail) => void;
  /** Types the user may choose from (creating). Defaults to every creatable type. */
  types?: string[];
  /** Credential to edit (its type is fixed). */
  editing?: CredentialDetail | null;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : "Add credential"}
    >
      {/* Mounted only while open, so every opening starts from a fresh form. */}
      {open && (
        <FormBody
          onClose={onClose}
          onSaved={onSaved}
          types={types}
          editing={editing}
        />
      )}
    </Sheet>
  );
}

function FormBody({
  onClose,
  onSaved,
  types,
  editing,
}: {
  onClose: () => void;
  onSaved: (c: CredentialDetail) => void;
  types?: string[];
  editing?: CredentialDetail | null;
}) {
  const all = useRegistry((s) => s.registry.credentialTypes);
  const choices = all.filter((t) =>
    editing ? t.type === editing.type : !types || types.includes(t.type),
  );
  const creatable = choices.filter((t) => t.creatable);
  const [type, setType] = useState<string>(
    editing?.type ?? creatable[0]?.type ?? choices[0]?.type ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ct = all.find((t) => t.type === type);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ct) return;
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const data: Record<string, string | number> = {};
    for (const f of ct.fields) {
      const raw = String(form.get(`f_${f.key}`) ?? "");
      if (
        editing &&
        raw === "" &&
        (f.kind === "secret" || f.kind === "secret_text")
      )
        continue; // keep stored
      if (raw === "" && !editing) continue;
      data[f.key] =
        f.kind === "integer" && /^\d+$/.test(raw) ? Number(raw) : raw;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = editing
        ? await api<CredentialDetail>(`/api/credentials/${editing.id}`, {
            method: "PATCH",
            body: JSON.stringify({ name, data }),
          })
        : await api<CredentialDetail>("/api/credentials", {
            method: "POST",
            body: JSON.stringify({ name, type: ct.type, data }),
          });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't save. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const unavailable = choices.filter((t) => !t.creatable);

  return (
    <form
      onSubmit={submit}
      className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto"
      autoComplete="off"
    >
      {!editing && creatable.length > 1 && (
        <Labeled label="Type">
          {(id) => (
            <select
              id={id}
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={inputCls}
            >
              {creatable.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </Labeled>
      )}
      {!ct?.creatable && (
        <p className="text-sm text-muted">
          {unavailable
            .map((t) => `${t.name}: ${t.unavailableReason}`)
            .join(" ")}
        </p>
      )}
      {ct?.creatable && (
        <>
          <Labeled label="Name">
            {(id) => (
              <input
                id={id}
                name="name"
                required
                maxLength={200}
                defaultValue={editing?.name ?? ct.name}
                key={`name-${ct.type}`}
                className={inputCls}
              />
            )}
          </Labeled>
          {ct.fields.map((f) => (
            <CredentialInput
              key={`${ct.type}-${f.key}`}
              field={f}
              editing={editing}
            />
          ))}
          {ct.docsUrl && (
            <a
              href={ct.docsUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="text-sm text-primary underline"
            >
              Where do I find this?
            </a>
          )}
          <p className="text-xs text-muted">
            Encrypted on the server and only used there when a workflow runs. It
            is never shown again, here or anywhere else.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {ct?.creatable && (
        <Button type="submit" loading={busy}>
          {editing ? "Save changes" : "Save credential"}
        </Button>
      )}
    </form>
  );
}

function Labeled({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function CredentialInput({
  field: f,
  editing,
}: {
  field: CredentialField;
  editing?: CredentialDetail | null;
}) {
  const secret = f.kind === "secret" || f.kind === "secret_text";
  const stored = editing?.secrets_set.includes(f.key);
  const current = editing?.public[f.key];
  const hint = [
    f.help,
    secret && stored ? "Saved. Leave empty to keep it." : "",
  ]
    .filter(Boolean)
    .join(" ");
  const required =
    f.required && !(editing && (secret ? stored : current !== undefined));
  const label = `${f.label}${f.required ? "" : " (optional)"}`;
  return (
    <Labeled label={label} hint={hint || undefined}>
      {(id) =>
        f.kind === "select" ? (
          <select
            id={id}
            name={`f_${f.key}`}
            defaultValue={String(current ?? f.default ?? "")}
            className={inputCls}
          >
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : f.kind === "secret_text" ? (
          <textarea
            id={id}
            name={`f_${f.key}`}
            required={required}
            rows={5}
            spellCheck={false}
            placeholder={stored ? "••••••••" : f.placeholder}
            className={`${inputCls} py-3 font-mono text-sm [-webkit-text-security:disc]`}
          />
        ) : (
          <input
            id={id}
            name={`f_${f.key}`}
            type={
              secret ? "password" : f.kind === "integer" ? "number" : "text"
            }
            inputMode={f.kind === "integer" ? "numeric" : undefined}
            required={required}
            autoComplete={secret ? "new-password" : "off"}
            spellCheck={false}
            placeholder={secret && stored ? "••••••••" : f.placeholder}
            defaultValue={
              secret ? undefined : String(current ?? f.default ?? "")
            }
            className={inputCls}
          />
        )
      }
    </Labeled>
  );
}
