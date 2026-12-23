import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDownIcon } from '@heroicons/react/24/outline';

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800';

// Componente para botón simple de navegación
export const NavigationButton = ({
  to,
  icon: Icon,
  label,
  isActive,
  className = ''
}) => {
  const location = useLocation();
  const active = isActive !== undefined ? isActive : location.pathname === to;

  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`px-nav-x py-nav-y rounded-lg text-sm font-medium transition-colors duration-200 flex items-center space-x-2 group ${FOCUS_RING} ${
        active
          ? 'bg-brand-700 text-white'
          : 'text-gray-300 hover:text-white hover:bg-gray-700'
      } ${className}`}
    >
      <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
      <span>{label}</span>
    </Link>
  );
};

// Componente para botón de Admin (color púrpura)
export const AdminNavigationButton = ({
  to,
  icon: Icon,
  label,
  isActive,
  className = ''
}) => {
  const location = useLocation();
  const active = isActive !== undefined ? isActive : location.pathname.startsWith(to);

  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`px-nav-x py-nav-y rounded-lg text-sm font-medium transition-colors duration-200 flex items-center space-x-2 group ${FOCUS_RING} ${
        active
          ? 'bg-purple-600 text-white'
          : 'text-gray-300 hover:text-white hover:bg-gray-700'
      } ${className}`}
    >
      <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
      <span>{label}</span>
    </Link>
  );
};

// Componente para dropdown de navegación
export const NavigationDropdown = ({
  icon: Icon,
  label,
  items,
  isOpen,
  onToggle,
  isActive,
  className = ''
}) => {
  const location = useLocation();

  const handleBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      onToggle.onLeave();
    }
  };

  return (
    <div className="relative">
      <div
        onMouseEnter={onToggle.onEnter}
        onMouseLeave={onToggle.onLeave}
        onFocus={onToggle.onEnter}
        onBlur={handleBlur}
      >
        <button
          type="button"
          aria-haspopup="true"
          aria-expanded={isOpen}
          className={`px-nav-x py-nav-y text-sm font-medium transition-colors duration-200 flex items-center space-x-2 group ${FOCUS_RING} ${
            isOpen
              ? 'rounded-t-lg rounded-b-none'
              : 'rounded-lg'
          } ${
            isActive
              ? 'bg-brand-700 text-white'
              : 'text-gray-300 hover:text-white hover:bg-gray-700'
          } ${className}`}
        >
          <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
          <span>{label}</span>
          <ChevronDownIcon className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {isOpen && (
          <div className="absolute top-full left-0 bg-gray-800 z-50 min-w-56 rounded-b-lg rounded-tr-lg border border-gray-700">
            {items.map((item, index) => (
              <NavigationDropdownItem
                key={item.path}
                to={item.path}
                icon={item.icon}
                label={item.label}
                isFirst={index === 0}
                isLast={index === items.length - 1}
                isActive={location.pathname === item.path}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Componente para items del dropdown
export const NavigationDropdownItem = ({
  to,
  icon: Icon,
  label,
  isFirst,
  isLast,
  isActive,
  className = ''
}) => {
  return (
    <Link
      to={to}
      aria-current={isActive ? 'page' : undefined}
      className={`block px-4 py-3 text-sm transition-colors duration-150 flex items-center space-x-3 group ${FOCUS_RING} ${
        isFirst ? 'rounded-tr-lg' : ''
      } ${
        isLast ? 'rounded-b-lg' : ''
      } ${
        isActive
          ? 'bg-brand-700 text-white'
          : 'text-gray-300 hover:bg-gray-700 hover:text-white'
      } ${className}`}
    >
      <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
      <span>{label}</span>
    </Link>
  );
};

// Componente para botón de logout
export const LogoutButton = ({
  onClick,
  icon: Icon,
  label = 'Salir',
  className = ''
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-nav-x py-nav-y rounded-lg text-sm font-medium transition-colors duration-200 group bg-red-600 hover:bg-red-700 text-white ${FOCUS_RING} ${className}`}
    >
      <span className="flex items-center space-x-2">
        <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
        <span>{label}</span>
      </span>
    </button>
  );
};

// Componentes para navegación móvil
export const MobileNavigationButton = ({
  to,
  icon: Icon,
  label,
  isActive,
  className = ''
}) => {
  return (
    <Link
      to={to}
      aria-current={isActive ? 'page' : undefined}
      className={`px-nav-x-sm py-nav-y-sm rounded text-sm font-medium transition-colors flex items-center space-x-2 ${FOCUS_RING} ${
        isActive
          ? 'bg-brand-700 text-white'
          : 'text-gray-300 hover:bg-gray-700 hover:text-white'
      } ${className}`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </Link>
  );
};

export const MobileNavigationDropdown = ({
  icon: Icon,
  label,
  items,
  isOpen,
  onToggle,
  isActive,
  className = ''
}) => {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className={`w-full px-nav-x-sm py-nav-y-sm text-sm font-medium transition-colors flex items-center justify-between ${FOCUS_RING} ${
          isOpen
            ? 'rounded-t rounded-b-none'
            : 'rounded'
        } ${
          isActive
            ? 'bg-brand-700 text-white'
            : 'text-gray-300 hover:bg-gray-700 hover:text-white'
        } ${className}`}
      >
        <div className="flex items-center space-x-2">
          <Icon className="w-5 h-5" />
          <span>{label}</span>
        </div>
        <ChevronDownIcon className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="ml-4 bg-gray-700 rounded-b-md rounded-tr-md">
          {items.map((item, index) => (
            <MobileNavigationDropdownItem
              key={item.path}
              to={item.path}
              icon={item.icon}
              label={item.label}
              isFirst={index === 0}
              isLast={index === items.length - 1}
              isActive={item.isActive}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const MobileNavigationDropdownItem = ({
  to,
  icon: Icon,
  label,
  isFirst,
  isLast,
  isActive,
  className = ''
}) => {
  return (
    <Link
      to={to}
      aria-current={isActive ? 'page' : undefined}
      className={`block px-nav-x-sm py-nav-y-sm text-sm transition-colors flex items-center space-x-2 ${FOCUS_RING} ${
        isFirst ? 'rounded-tr-md' : ''
      } ${
        isLast ? 'rounded-b-md' : ''
      } ${
        isActive
          ? 'bg-brand-700 text-white'
          : 'text-gray-300 hover:bg-gray-600 hover:text-white'
      } ${className}`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </Link>
  );
};

export const MobileAdminNavigationButton = ({
  to,
  icon: Icon,
  label,
  isActive,
  className = ''
}) => {
  return (
    <Link
      to={to}
      aria-current={isActive ? 'page' : undefined}
      className={`px-nav-x-sm py-nav-y-sm rounded text-sm font-medium transition-colors flex items-center space-x-2 ${FOCUS_RING} ${
        isActive
          ? 'bg-purple-600 text-white'
          : 'text-gray-300 hover:bg-gray-700 hover:text-white'
      } ${className}`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </Link>
  );
};
