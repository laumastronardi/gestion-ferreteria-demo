import React from 'react';

export const inputClass =
  'w-full border border-gray-600 p-2 rounded bg-gray-700 text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 aria-[invalid=true]:border-red-400';

/**
 * Envoltorio de campo con label y error accesible. El hijo recibe
 * `aria-invalid` y `aria-describedby` vía render prop para que el lector de
 * pantalla anuncie el error junto al campo.
 */
export function Field({ id, label, required = false, error, hint, children, as = 'div' }) {
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const Wrapper = as;
  const labelEl =
    as === 'fieldset' ? (
      <legend className="block font-semibold mb-1">
        {label} {required && <span className="text-red-400" aria-hidden="true">*</span>}
      </legend>
    ) : (
      <label className="block font-semibold mb-1" htmlFor={id}>
        {label} {required && <span className="text-red-400" aria-hidden="true">*</span>}
      </label>
    );

  return (
    <Wrapper className={as === 'fieldset' ? 'border-0 p-0 m-0 min-w-0' : undefined}>
      {labelEl}
      {children({ 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && <p id={hintId} className="text-sm text-gray-400 mt-1">{hint}</p>}
      {error && (
        <p id={errorId} className="text-sm text-red-300 mt-1">
          {error}
        </p>
      )}
    </Wrapper>
  );
}
