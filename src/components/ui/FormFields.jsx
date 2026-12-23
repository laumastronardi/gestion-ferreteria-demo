import React from 'react';

export function FormField({ 
  label, 
  id, 
  type = "text", 
  value, 
  onChange, 
  placeholder,
  className = "",
  required = false,
  helpText,
  ...props 
}) {
  const baseClasses = "w-full border p-2 rounded bg-gray-700 text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400";
  const fieldClasses = `${baseClasses} ${className}`;

  return (
    <div>
      <label className="block font-semibold mb-1" htmlFor={id}>
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={fieldClasses}
        required={required}
        {...props}
      />
      {helpText && (
        <p className="text-sm text-gray-400 mt-1">{helpText}</p>
      )}
    </div>
  );
}

export function SelectField({ 
  label, 
  id, 
  value, 
  onChange, 
  options, 
  placeholder,
  className = "",
  required = false,
  ...props 
}) {
  const baseClasses = "w-full border p-2 rounded bg-gray-700 text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400";
  const fieldClasses = `${baseClasses} ${className}`;

  return (
    <div>
      <label className="block font-semibold mb-1" htmlFor={id}>
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <select
        id={id}
        value={value}
        onChange={onChange}
        className={fieldClasses}
        required={required}
        {...props}
      >
        {placeholder && (
          <option value="">
            {placeholder}
          </option>
        )}
        {options.map((option, index) => {
          // Si el option es un string, usarlo directamente
          if (typeof option === 'string') {
            return (
              <option key={index} value={option}>
                {option}
              </option>
            );
          }
          // Si es un objeto con value y label
          return (
            <option key={option.value || index} value={option.value}>
              {option.label}
            </option>
          );
        })}
      </select>
    </div>
  );
}

export function TextAreaField({ 
  label, 
  id, 
  value, 
  onChange, 
  placeholder,
  rows = 4,
  className = "",
  required = false,
  ...props 
}) {
  const baseClasses = "w-full border p-2 rounded bg-gray-700 text-gray-100 resize-vertical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400";
  const fieldClasses = `${baseClasses} ${className}`;

  return (
    <div>
      <label className="block font-semibold mb-1" htmlFor={id}>
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        className={fieldClasses}
        required={required}
        {...props}
      />
    </div>
  );
}
