// Same segmented control the header tabs use: reads as a mode switch, which is
// what scale modes and autopilot direction both are. `stretch` splits the full
// width evenly, for narrow side panels.
export default function Segmented({ options, value, onChange, stretch = false, className = '' }) {
  return (
    <div
      role="radiogroup"
      className={`${stretch ? 'flex' : 'inline-flex'} gap-1 rounded-md bg-secondary p-1 ${className}`}
    >
      {options.map(({ value: option, label, icon: Icon, disabled, title }) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          disabled={disabled}
          title={title}
          onClick={() => onChange(option)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-3 py-1 text-[13px]
            font-medium transition-colors disabled:pointer-events-none disabled:opacity-40
            ${stretch ? 'flex-1 px-2' : ''}
            ${option === value
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'}`}
        >
          {Icon && <Icon size={14} weight={option === value ? 'bold' : 'regular'} />}
          {label}
        </button>
      ))}
    </div>
  );
}
