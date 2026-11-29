import { useId, useState, type FormEvent, type ReactNode } from 'react';
import {
  DEFAULT_PLATFORM_FEE_PCT,
  createEventSchema,
  formatIdr,
  splitRevenue,
  type EventMode,
} from '@finishroll/shared';
import { TextAreaField, TextField } from '@/components/Field';
import { todayIso } from '@/lib/format';

export type EventFormValues = {
  name: string;
  date: string;
  city: string;
  mode: EventMode;
  pricePerPhoto: string;
  bundlePrice: string;
  photographerSharePct: string;
  description: string;
};

/** The validated event fields, with concrete numbers (what the API receives). */
export type EventPayload = {
  name: string;
  date: string;
  city: string;
  mode: EventMode;
  pricePerPhoto: number;
  bundlePrice: number;
  photographerSharePct: number;
};

export type EventFormErrors = Partial<Record<keyof EventFormValues, string>>;

export function emptyEventForm(): EventFormValues {
  return {
    name: '',
    date: todayIso(),
    city: '',
    mode: 'sell',
    pricePerPhoto: '25000',
    bundlePrice: '75000',
    photographerSharePct: '70',
    description: '',
  };
}

const MESSAGES: Record<string, string> = {
  name: 'Use 3 to 120 characters for the event name.',
  date: 'Pick the date of the event.',
  city: 'Enter the city, at least 2 characters.',
  mode: 'Choose selling photos or free downloads.',
  pricePerPhoto: 'Enter a price per photo from Rp 0 to Rp 10.000.000, digits only.',
  bundlePrice: 'Enter a bundle price from Rp 0 to Rp 10.000.000, digits only.',
  photographerSharePct: 'Enter a photographer share from 0 to 100 percent.',
};

const digits = (v: string) => v.replace(/[^\d]/g, '');

/** Check the form with the API's own schema, with friendlier messages. */
export function validateEventForm(
  values: EventFormValues,
): { ok: true; data: EventPayload } | { ok: false; errors: EventFormErrors } {
  const parsed = createEventSchema.safeParse({
    name: values.name,
    date: values.date,
    city: values.city,
    mode: values.mode,
    pricePerPhoto: digits(values.pricePerPhoto) || '0',
    bundlePrice: digits(values.bundlePrice) || '0',
    photographerSharePct: digits(values.photographerSharePct) || '0',
  });
  if (!parsed.success) {
    const errors: EventFormErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === 'string' && key in MESSAGES && !(key in errors)) {
        errors[key as keyof EventFormValues] = MESSAGES[key];
      }
    }
    return { ok: false, errors };
  }
  if (values.description.length > 600) {
    return { ok: false, errors: { description: 'Keep the description to 600 characters.' } };
  }
  const d = parsed.data;
  return {
    ok: true,
    data: {
      name: d.name,
      date: d.date,
      city: d.city,
      mode: d.mode ?? values.mode,
      pricePerPhoto: Number(d.pricePerPhoto),
      bundlePrice: Number(d.bundlePrice),
      photographerSharePct: Number(d.photographerSharePct),
    },
  };
}

export function EventFields({
  values,
  errors,
  onChange,
  withDescription = false,
}: {
  values: EventFormValues;
  errors: EventFormErrors;
  onChange: (values: EventFormValues) => void;
  withDescription?: boolean;
}) {
  const modeName = useId();
  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) =>
    onChange({ ...values, [key]: value });
  const sell = values.mode === 'sell';
  const bundle = Number(digits(values.bundlePrice)) || 0;
  const share = Math.min(100, Number(digits(values.photographerSharePct)) || 0);
  const split = splitRevenue({
    gross: bundle,
    platformFeePct: DEFAULT_PLATFORM_FEE_PCT,
    photographerSharePct: share,
    photographers: ['x'],
  });
  const shooter = split.find((l) => l.party === 'photographer')?.amount ?? 0;
  const organizer = split.find((l) => l.party === 'organizer')?.amount ?? 0;

  return (
    <div className="form-grid">
      <TextField
        fieldClassName="span-2"
        label="Event name"
        value={values.name}
        onChange={(e) => set('name', e.target.value)}
        error={errors.name}
        placeholder="e.g. Kemayoran Fun Run 5K"
        maxLength={120}
        required
        data-autofocus
      />
      <TextField
        label="Date"
        type="date"
        value={values.date}
        onChange={(e) => set('date', e.target.value)}
        error={errors.date}
        required
      />
      <TextField
        label="City"
        value={values.city}
        onChange={(e) => set('city', e.target.value)}
        error={errors.city}
        placeholder="e.g. Jakarta"
        autoComplete="address-level2"
        maxLength={80}
        required
      />
      <fieldset className="span-2 m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="field__label mb-2">Gallery type</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice
            name={modeName}
            checked={sell}
            onChange={() => set('mode', 'sell')}
            title="Sell photos"
            desc='Runners buy single photos or the "All my photos" bundle.'
          />
          <Choice
            name={modeName}
            checked={!sell}
            onChange={() => set('mode', 'free')}
            title="Free downloads"
            desc="Every runner downloads full resolution for free."
          />
        </div>
      </fieldset>
      {sell ? (
        <>
          <TextField
            label="Price per photo (Rp)"
            inputMode="numeric"
            value={values.pricePerPhoto}
            onChange={(e) => set('pricePerPhoto', digits(e.target.value))}
            error={errors.pricePerPhoto}
            hint={formatIdr(Number(digits(values.pricePerPhoto)) || 0)}
          />
          <TextField
            label='"All my photos" bundle price (Rp)'
            inputMode="numeric"
            value={values.bundlePrice}
            onChange={(e) => set('bundlePrice', digits(e.target.value))}
            error={errors.bundlePrice}
            hint={formatIdr(bundle)}
          />
          <TextField
            label="Photographer share (%)"
            inputMode="numeric"
            value={values.photographerSharePct}
            onChange={(e) => set('photographerSharePct', digits(e.target.value).slice(0, 3))}
            error={errors.photographerSharePct}
            hint="Of each sale, after the platform fee."
          />
          <div className="field">
            <span className="field__label">One bundle, split</span>
            <p className="field__hint">
              Platform {formatIdr(bundle - shooter - organizer)} · photographer {formatIdr(shooter)} · organizer{' '}
              {formatIdr(organizer)}
            </p>
          </div>
        </>
      ) : null}
      {withDescription ? (
        <TextAreaField
          fieldClassName="span-2"
          label="Description"
          aside={`${values.description.length}/600`}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
          maxLength={600}
          rows={4}
          hint="Optional. Shown on the public gallery."
        />
      ) : null}
    </div>
  );
}

function Choice({
  name,
  checked,
  onChange,
  title,
  desc,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  desc: ReactNode;
}) {
  return (
    <label className="choice">
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <span>
        <span className="choice__title">{title}</span>
        <span className="choice__desc">{desc}</span>
      </span>
    </label>
  );
}

export function useEventForm(initial: EventFormValues) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<EventFormErrors>({});
  function check(event?: FormEvent) {
    event?.preventDefault();
    const result = validateEventForm(values);
    setErrors(result.ok ? {} : result.errors);
    return result;
  }
  return { values, setValues, errors, setErrors, check };
}
