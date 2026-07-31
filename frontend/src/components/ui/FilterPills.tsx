interface Option<T extends string> {
  value: T | "";
  label: string;
}

export function FilterPills<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Option<T>[];
  value: T | "";
  onChange: (value: T | "") => void;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {label && (
        <span className="mr-1 text-xs font-semibold uppercase text-navy/40">
          {label}
        </span>
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value || "todos"}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              active
                ? "bg-navy text-cream"
                : "bg-white text-navy/70 hover:bg-navy/10"
            }`}
            aria-pressed={active}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
