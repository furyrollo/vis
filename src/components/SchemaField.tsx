import type { SettingDescriptor } from '../types/project';

interface SchemaFieldProps {
  descriptor: SettingDescriptor;
  value: number | string | boolean;
  onChange: (value: number | string | boolean) => void;
}

export function SchemaField({ descriptor, value, onChange }: SchemaFieldProps) {
  if (descriptor.type === 'boolean') {
    return (
      <label className="field-row field-toggle">
        <span className="field-label">{descriptor.label}</span>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
      </label>
    );
  }

  if (descriptor.type === 'color') {
    return (
      <label className="field-row">
        <span className="field-label">{descriptor.label}</span>
        <div className="color-input-wrap">
          <input
            type="color"
            value={String(value || '#38bdf8')}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            type="text"
            className="text-input compact mono"
            value={String(value || '#38bdf8')}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </label>
    );
  }

  if (descriptor.type === 'select') {
    return (
      <label className="field-stack">
        <span className="field-label">{descriptor.label}</span>
        <select
          className="select-input"
          value={String(value)}
          onChange={(e) => {
            const opt = descriptor.options?.find((o) => String(o.value) === e.target.value);
            onChange(opt ? opt.value : e.target.value);
          }}
        >
          {descriptor.options?.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const numVal = Number(value ?? descriptor.defaultValue ?? 0);
  const min = descriptor.min ?? 0;
  const max = descriptor.max ?? 100;
  const step = descriptor.step ?? 1;

  return (
    <div className="field-stack">
      <div className="field-header">
        <span className="field-label">{descriptor.label}</span>
        <span className="field-value mono">
          {Number.isInteger(step) ? Math.round(numVal) : numVal.toFixed(step < 0.05 ? 2 : 1)}
          {descriptor.unit ?? ''}
        </span>
      </div>
      <div className="slider-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={numVal}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          type="number"
          className="number-input compact"
          min={min}
          max={max}
          step={step}
          value={numVal}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) onChange(parsed);
          }}
        />
      </div>
    </div>
  );
}
