import React, { createContext, useContext, useRef, useState } from "react";
import Button from "./Button";
import Modal from "./Modal";

/**
 * Promise-based replacements for window.confirm / window.prompt, rendered as in-app modals.
 *
 *   const dialog = useDialog();
 *   if (!(await dialog.confirm({ title: "Delete project?", danger: true }))) return;
 *   const message = await dialog.prompt({ title: "Apply", label: "Message", multiline: true });
 *   if (message === null) return; // cancelled
 */

interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for destructive actions */
  danger?: boolean;
}

interface PromptOptions extends ConfirmOptions {
  label: string;
  placeholder?: string;
  defaultValue?: string;
  multiline?: boolean;
  type?: "text" | "number" | "url";
  /** Hint under the field */
  hint?: string;
  required?: boolean;
}

interface DialogApi {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Resolves to the entered text, or null when cancelled */
  prompt: (options: PromptOptions) => Promise<string | null>;
}

type Pending =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (v: string | null) => void };

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error("useDialog must be used inside <DialogProvider>");
  return api;
}

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [value, setValue] = useState("");
  const pendingRef = useRef<Pending | null>(null);

  const open = (p: Pending) => {
    // A new dialog cancels one still open.
    settle(null);
    pendingRef.current = p;
    setValue(p.kind === "prompt" ? (p.options.defaultValue ?? "") : "");
    setPending(p);
  };

  const settle = (result: string | boolean | null) => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    if (p.kind === "confirm") p.resolve(result === true);
    else p.resolve(typeof result === "string" ? result : null);
    setPending(null);
  };

  // `open`/`settle` only touch refs and state setters, so the first render's API stays valid.
  const api = useRef<DialogApi>({
    confirm: (options) => new Promise<boolean>((resolve) => open({ kind: "confirm", options, resolve })),
    prompt: (options) => new Promise<string | null>((resolve) => open({ kind: "prompt", options, resolve })),
  }).current;

  const o = pending?.options;
  const isPrompt = pending?.kind === "prompt";
  const p = isPrompt ? (o as PromptOptions) : null;
  const blocked = !!p?.required && value.trim() === "";
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (blocked) return;
    settle(isPrompt ? value.trim() : true);
  };

  return (
    <DialogContext.Provider value={api}>
      {children}
      <Modal
        open={!!pending}
        title={o?.title ?? ""}
        onClose={() => settle(null)}
        size="md"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => settle(null)}>
              {o?.cancelLabel ?? "Cancel"}
            </Button>
            <Button
              type="submit"
              form="dialog-form"
              variant={o?.danger ? "danger" : "primary"}
              disabled={blocked}
            >
              {o?.confirmLabel ?? (isPrompt ? "Save" : "Confirm")}
            </Button>
          </>
        }
      >
        <form id="dialog-form" onSubmit={submit}>
          {o?.message && <div className="mb-3">{o.message}</div>}
          {p && (
            <div>
              <label htmlFor="dialog-field">{p.label}</label>
              {p.multiline ? (
                <textarea
                  id="dialog-field"
                  rows={4}
                  value={value}
                  placeholder={p.placeholder}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                  }}
                />
              ) : (
                <input
                  id="dialog-field"
                  type={p.type ?? "text"}
                  inputMode={p.type === "number" ? "numeric" : undefined}
                  value={value}
                  placeholder={p.placeholder}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
              {p.hint && <p className="muted mt-1 mb-0 text-xs">{p.hint}</p>}
            </div>
          )}
        </form>
      </Modal>
    </DialogContext.Provider>
  );
}
