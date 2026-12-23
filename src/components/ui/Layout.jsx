import React from 'react';

export function Card({ 
  children, 
  title, 
  className = '',
  headerActions,
  ...props 
}) {
  const cardClasses = `bg-gray-800 text-gray-100 shadow-md rounded-lg ${className}`;

  return (
    <div className={cardClasses} {...props}>
      {title && (
        <div className="p-6 pb-0 flex justify-between items-center">
          <h2 className="text-xl font-bold">{title}</h2>
          {headerActions && (
            <div className="flex gap-2">
              {headerActions}
            </div>
          )}
        </div>
      )}
      <div className="p-6">
        {children}
      </div>
    </div>
  );
}

export function LoadingSpinner({ size = 'md', className = '' }) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12'
  };

  return (
    <div className={`animate-spin rounded-full border-b-2 border-gray-100 ${sizeClasses[size]} ${className}`}></div>
  );
}

export function ErrorMessage({ message, className = '' }) {
  if (!message) return null;

  return (
    <div className={`bg-red-900/50 border border-red-500 text-red-200 px-4 py-3 rounded ${className}`}>
      {message}
    </div>
  );
}
