import React from 'react';

export const Button = React.forwardRef(({ 
  variant = 'primary', 
  size = 'md', 
  children, 
  onClick, 
  disabled = false,
  type = 'button',
  className = '',
  ...props 
}, ref) => {
  const baseClasses = 'font-medium rounded transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-opacity-50';
  
  const variantClasses = {
    primary: 'bg-brand-700 text-white hover:bg-brand-600 focus:ring-brand-500',
    secondary: 'bg-gray-600 text-white hover:bg-gray-700 focus:ring-gray-500',
    success: 'bg-green-600 text-white hover:bg-green-700 focus:ring-green-500',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500',
    outline: 'border border-gray-400 text-gray-100 hover:bg-gray-700'
  };

  const sizeClasses = {
    sm: 'px-3 py-1 text-sm',
    md: 'px-4 py-2',
    lg: 'px-6 py-3 text-lg'
  };

  const disabledClasses = disabled 
    ? 'opacity-50 cursor-not-allowed' 
    : '';

  const buttonClasses = `
    ${baseClasses} 
    ${variantClasses[variant] || variantClasses.primary} 
    ${sizeClasses[size]} 
    ${disabledClasses} 
    ${className}
  `.trim();

  return (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={buttonClasses}
      {...props}
    >
      {children}
    </button>
  );
});

Button.displayName = 'Button';

export function IconButton({ 
  icon, 
  onClick, 
  variant = 'secondary',
  size = 'sm',
  className = '',
  ...props 
}) {
  return (
    <Button
      variant={variant}
      size={size}
      onClick={onClick}
      className={`rounded-full p-2 ${className}`}
      {...props}
    >
      {icon}
    </Button>
  );
}
