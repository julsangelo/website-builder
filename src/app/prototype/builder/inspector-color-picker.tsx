export function ColorPicker({ id, label, value, swatch = value, onChange }: {
  id: string;
  label: string;
  value: string | undefined;
  swatch?: string;
  onChange: (value: string) => void;
}) {
  const hex = /^#[\da-f]{6}$/i.test(value ?? "") ? value : "#000000";
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative size-7 shrink-0 rounded border bg-[conic-gradient(#e4e4e7_25%,white_0_50%,#e4e4e7_0_75%,white_0)] bg-[length:8px_8px] focus-within:ring-2 focus-within:ring-ring">
        <div className="absolute inset-0 rounded-[inherit]" style={{ backgroundColor: swatch }} />
        <input
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          id={id}
          aria-label={label}
          onInput={(event) => onChange(event.currentTarget.value)}
          title={label}
          type="color"
          value={hex}
        />
      </div>
      <span className="min-w-0 truncate text-xs text-zinc-600" title={value}>
        {value?.toLowerCase() === "transparent" ? "Transparent" : value ?? "Default color"}
      </span>
    </div>
  );
}
