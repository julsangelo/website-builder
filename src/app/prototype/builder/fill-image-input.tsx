import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeBackgroundImage } from "@/lib/builder-fills";
import { decodeImage } from "./preview-image";

export function FillImageUrl({ id, image, label = "Background image URL", onApply, onCancel }: {
  id: string;
  image?: string;
  label?: string;
  onApply: (image: string) => void;
  onCancel: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const errorId = `${id}-error`;

  useEffect(() => {
    active.current = true;
    input.current?.focus();
    return () => { active.current = false; };
  }, []);

  const latestApply = useRef(onApply);
  useLayoutEffect(() => { latestApply.current = onApply; });

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !input.current) return;
    const next = normalizeBackgroundImage(input.current.value.trim());
    if (!next) {
      setError("Enter an HTTP or HTTPS image URL, or a path starting with /.");
      input.current.focus();
      return;
    }
    if (next === image) {
      onCancel();
      return;
    }

    setError("");
    setPending(true);
    try {
      await decodeImage(next.slice(5, -2));
    } catch {
      if (active.current) {
        setPending(false);
        setError("This URL could not be loaded as an image. Check the link and try again.");
        input.current?.focus();
      }
      return;
    }
    if (active.current) latestApply.current(next);
  }

  return (
    <form id={id} className="grid min-w-0 gap-1.5" onSubmit={apply} onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCancel();
      }
    }}>
      <label htmlFor={`${id}-url`} className="text-[11px] font-medium text-zinc-700">{label}</label>
      <Input aria-describedby={error ? errorId : undefined} aria-invalid={!!error || undefined}
        className="min-w-0 bg-zinc-50 text-xs md:text-xs" defaultValue={image?.slice(5, -2) ?? ""}
        id={`${id}-url`} placeholder="https://…" readOnly={pending} ref={input} spellCheck={false}
        type="text" inputMode="url" onChange={() => setError("")} />
      {error && <p className="text-xs text-destructive" id={errorId} role="alert">{error}</p>}
      <div className="flex flex-wrap gap-1">
        <Button size="xs" type="submit" aria-disabled={pending}>{pending ? "Checking image…" : "Apply"}</Button>
        <Button size="xs" type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function FillImage({ image, label, onChange }: { image: string; label?: string; onChange: (image: string) => void }) {
  const formId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const source = image.slice(5, -2);

  function close() {
    setEditing(false);
    trigger.current?.focus();
  }

  return (
    <div className="space-y-1.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" className="size-8 shrink-0 rounded border bg-cover bg-center" style={{ backgroundImage: image }} />
        <Button aria-controls={editing ? formId : undefined} aria-expanded={editing} aria-label="Change image"
          ref={trigger} title={source} className="min-w-0 flex-1 justify-start px-2 text-[11px]" size="sm" type="button" variant="outline"
          onClick={() => setEditing(!editing)}>
          <span className="truncate">{source}</span>
        </Button>
      </div>
      {editing && <FillImageUrl key={image} id={formId} image={image} label={label} onCancel={close} onApply={(next) => {
        close();
        onChange(next);
      }} />}
    </div>
  );
}
