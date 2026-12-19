/**
 * The inputs a gas form is made of.
 *
 * One renderer per schema field type. Nothing here decides what to ask — that
 * is schema.js, copied from the app — so adding a field to a certificate is a
 * line of data rather than a block of JSX, and the coverage test can see it.
 */

export function Section({ title, children }) {
  return (
    <section style={{ marginTop: 22 }}>
      <h3
        className="gp-title"
        style={{
          fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em',
          opacity: 0.65, margin: '0 0 10px',
        }}
      >
        {title}
      </h3>
      <div style={{ display: 'grid', gap: 12 }}>{children}</div>
    </section>
  );
}

export function TextField({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <label style={{ display: 'block' }}>
      <span className="gp-label">{label}</span>
      <input
        className="gp-input"
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function NotesField({ label, value, onChange, placeholder }) {
  return (
    <label style={{ display: 'block' }}>
      <span className="gp-label">{label}</span>
      <textarea
        className="gp-input"
        rows={3}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{ resize: 'vertical', minHeight: 72 }}
      />
    </label>
  );
}

export function SelectField({ label, value, options, onChange, placeholder = 'Choose…' }) {
  return (
    <label style={{ display: 'block' }}>
      <span className="gp-label">{label}</span>
      <select className="gp-input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

/**
 * Yes / No / N/A, as buttons rather than a dropdown.
 *
 * These are the bulk of a certificate and an engineer answers dozens in a row.
 * A select would mean a click, a scan and a second click each time; three
 * buttons is one click, and the answers stay readable at a glance when you
 * scroll back to check what you put.
 *
 * Blank is a real state and stays visible — an unanswered safety question must
 * not look the same as "N/A".
 */
export function ChoiceField({ label, value, options, onChange }) {
  return (
    <div>
      <span className="gp-label">{label}</span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {options.map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              type="button"
              className="gp-btn"
              aria-pressed={active}
              onClick={() => onChange(active ? '' : option)}
              style={{
                flex: '1 1 0',
                minWidth: 72,
                padding: '7px 10px',
                fontWeight: active ? 700 : 500,
                background: active ? 'var(--gp-accent)' : 'transparent',
                color: active ? '#fff' : 'inherit',
                borderColor: active ? 'var(--gp-accent)' : undefined,
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A reading with a unit beside it — heat input in kW/h or Btu/h. */
export function MeasureField({ label, value, unit, units, onChange, onUnitChange }) {
  return (
    <div>
      <span className="gp-label">{label}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="gp-input"
          value={value ?? ''}
          placeholder="Value"
          onChange={(e) => onChange(e.target.value)}
          style={{ flex: 1 }}
        />
        <select
          className="gp-input"
          value={unit ?? units[0]}
          onChange={(e) => onUnitChange(e.target.value)}
          style={{ width: 110 }}
        >
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
    </div>
  );
}

/**
 * Flue gas analyser readings, each with its own N/A.
 *
 * The app puts an N/A toggle beside CO, CO₂ and Ratio on the CP12 and the
 * service record (and deliberately not on commissioning or installation,
 * where a reading is always expected). Pressing it writes the literal "N/A"
 * and greys the box; pressing again clears it back to empty, which is the
 * difference between "measured as not applicable" and "not filled in yet".
 *
 * Typed by hand here. The app can pull these off a TPI analyser over
 * Bluetooth; a browser cannot, which is the one place this screen is
 * deliberately less capable than the phone.
 */
export function FgaField({ label, value, onChange, showNA = true }) {
  const reading = value ?? { co: '', co2: '', ratio: '' };
  const set = (key, v) => onChange({ ...reading, [key]: v });
  const toggleNA = (key) => set(key, reading[key] === 'N/A' ? '' : 'N/A');

  const parts = [
    ['co', 'CO ppm'],
    ['co2', 'CO\u2082 %'],
    ['ratio', 'Ratio'],
  ];

  return (
    <div>
      <span className="gp-label">{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {parts.map(([key, placeholder]) => {
          const na = reading[key] === 'N/A';
          return (
            <div key={key} style={{ display: 'flex', gap: 4 }}>
              <input
                className="gp-input"
                value={na ? '' : (reading[key] ?? '')}
                placeholder={na ? 'N/A' : placeholder}
                disabled={na}
                inputMode="decimal"
                onChange={(e) => set(key, e.target.value)}
                style={{ flex: 1, minWidth: 0, opacity: na ? 0.55 : 1 }}
              />
              {showNA && (
                <button
                  type="button"
                  className="gp-btn"
                  aria-pressed={na}
                  title={`Mark ${placeholder} as not applicable`}
                  onClick={() => toggleNA(key)}
                  style={{
                    padding: '0 8px', fontSize: 11, fontWeight: 700, lineHeight: 1,
                    background: na ? 'var(--gp-accent)' : 'transparent',
                    color: na ? '#fff' : 'inherit',
                    borderColor: na ? 'var(--gp-accent)' : undefined,
                  }}
                >
                  N/A
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Render one schema field against a value object. */
export function Field({ field, values, onChange }) {
  const set = (value) => onChange(field.key, value);

  switch (field.type) {
    case 'choice':
      return <ChoiceField label={field.label} value={values[field.key]}
                          options={field.options} onChange={set} />;
    case 'select':
      return <SelectField label={field.label} value={values[field.key]}
                          options={field.options} onChange={set} />;
    case 'notes':
      return <NotesField label={field.label} value={values[field.key]}
                         placeholder={field.placeholder} onChange={set} />;
    case 'date':
      return <TextField label={field.label} value={values[field.key]} type="date" onChange={set} />;
    case 'fga':
      return <FgaField label={field.label} value={values[field.key]}
                       showNA={field.showNA !== false} onChange={set} />;
    case 'measure':
      return (
        <MeasureField
          label={field.label}
          value={values[field.key]}
          unit={values[field.unitKey]}
          units={field.units}
          onChange={set}
          onUnitChange={(u) => onChange(field.unitKey, u)}
        />
      );
    default:
      return <TextField label={field.label} value={values[field.key]}
                        placeholder={field.placeholder} onChange={set} />;
  }
}

/** A list of schema fields. */
export function Fields({ fields, values, onChange }) {
  return fields.map((field) => (
    <Field key={field.key} field={field} values={values} onChange={onChange} />
  ));
}
