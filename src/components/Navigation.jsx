import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  UsersIcon,
  BanknotesIcon,
  UserIcon,
  DocumentTextIcon,
  BriefcaseIcon,
  ChartBarIcon,
  ArrowPathIcon,
  ClipboardDocumentListIcon,
  DocumentDuplicateIcon,
  BuildingOfficeIcon,
  ChartPieIcon,
  CurrencyDollarIcon,
  ReceiptPercentIcon,
  Cog6ToothIcon,
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  NavigationButton,
  AdminNavigationButton,
  NavigationDropdown,
  LogoutButton,
  MobileNavigationButton,
  MobileNavigationDropdown,
  MobileAdminNavigationButton
} from './ui/NavigationButton';
import { APP_CONFIG } from '../constants';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../constants/roles';

export default function Navigation() {
  const location = useLocation();
  const { isAuthenticated, canPerform, logout, userProfile, user } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [mobileOpenDropdown, setMobileOpenDropdown] = useState(null);
  
  if (!isAuthenticated()) {
    return null;
  }

  const handleLogout = async () => {
    const result = await logout();
    if (result.success) {
      window.location.href = '/';
    }
  };

  const userName = userProfile?.full_name || user?.email?.split('@')[0] || 'Usuario';
  const userRole = userProfile?.role || 'empleado';

    const navigationStructure = [
    {
      label: 'Empleados',
      icon: UsersIcon,
      isDropdown: true,
      items: [
        {
          path: '/salary',
          label: 'Sueldos',
          permission: PERMISSIONS.SALARY_VIEW,
          icon: BanknotesIcon
        },
        {
          path: '/employees',
          label: 'Gestión de empleados',
          permission: PERMISSIONS.EMPLOYEES_VIEW,
          icon: UserIcon
        }
      ]
    },
    {
      label: 'Recibos',
      icon: DocumentTextIcon,
      path: '/receipts',
      permission: PERMISSIONS.SALARY_VIEW
    },
    {
      label: 'Ventas',
      icon: BriefcaseIcon,
      isDropdown: true,
      items: [
        {
          path: '/daily-sales',
          label: 'Ventas Diarias',
          permission: PERMISSIONS.SALES_VIEW,
          icon: ChartBarIcon
        },
        {
          path: '/clover-sync',
          label: 'Sincronización Clover',
          permission: PERMISSIONS.SALES_VIEW,
          icon: ArrowPathIcon
        }
      ]
    },
    {
      label: 'Compras',
      icon: ClipboardDocumentListIcon,
      isDropdown: true,
      items: [
        {
          path: '/supplier-invoices',
          label: 'Facturas',
          permission: PERMISSIONS.SUPPLIERS_VIEW,
          icon: DocumentDuplicateIcon
        },
        {
          path: '/suppliers',
          label: 'Proveedores',
          permission: PERMISSIONS.SUPPLIERS_VIEW,
          icon: BuildingOfficeIcon
        }
      ]
    },
    {
      label: 'Análisis',
      icon: ChartPieIcon,
      isDropdown: true,
      items: [
        {
          path: '/stats',
          label: 'Dashboard',
          permission: PERMISSIONS.STATS_VIEW,
          icon: ChartBarIcon
        },
        {
          path: '/fixed-expenses',
          label: 'Gastos Fijos',
          permission: PERMISSIONS.STATS_VIEW,
          icon: CurrencyDollarIcon
        }
      ]
    },
    {
      // Grupo propio en vez de partir el listado entre Ventas y Compras: los
      // comprobantes emitidos y recibidos se contestan con una sola pregunta
      // ("¿está al día la sincronización?") y dejan lugar a lo fiscal que
      // venga después.
      label: 'Fiscal',
      icon: ReceiptPercentIcon,
      isDropdown: true,
      items: [
        {
          path: '/comprobantes',
          label: 'Comprobantes AFIP',
          permission: PERMISSIONS.FISCAL_VIEW,
          icon: ReceiptPercentIcon
        },
        {
          path: '/arca-sync',
          label: 'Sincronización AFIP',
          permission: PERMISSIONS.FISCAL_VIEW,
          icon: ArrowPathIcon
        }
      ]
    }
  ];

  // Verificar si algún elemento del dropdown está activo
  const isDropdownActive = (items) => {
    return items.some(item => canPerform(item.permission) && location.pathname === item.path);
  };

  // Manejar hover en dropdowns
  const handleDropdownEnter = (index) => {
    setOpenDropdown(index);
  };

  const handleDropdownLeave = () => {
    setOpenDropdown(null);
  };

  // Manejar clicks en dropdowns móviles
  const handleMobileDropdownToggle = (index) => {
    setMobileOpenDropdown(mobileOpenDropdown === index ? null : index);
  };

  return (
    <nav className="bg-gray-800 p-4 text-gray-100 no-print shadow-lg">
      <div className="w-full">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <img src="/logo.svg" alt="Logo" className="w-8 h-8" />
            <h1 className="text-xl font-bold">{APP_CONFIG.name}</h1>
          </div>
          <div className="hidden md:flex items-center space-x-4">
            <div className="flex items-center space-x-nav-gap">
              {navigationStructure.map((item, index) => {
                if (!item.isDropdown) {
                  if (!canPerform(item.permission)) return null;
                  
                  return (
                    <NavigationButton
                      key={item.path}
                      to={item.path}
                      icon={item.icon}
                      label={item.label}
                      isActive={location.pathname === item.path}
                    />
                  );
                }

                const allowedDropdownItems = item.items.filter(subItem => canPerform(subItem.permission));
                if (allowedDropdownItems.length === 0) return null;

                if (allowedDropdownItems.length === 1) {
                  const singleItem = allowedDropdownItems[0];
                  return (
                    <NavigationButton
                      key={singleItem.path}
                      to={singleItem.path}
                      icon={item.icon}
                      label={item.label}
                      isActive={location.pathname === singleItem.path}
                    />
                  );
                }

                const isActive = isDropdownActive(item.items);

                return (
                  <NavigationDropdown
                    key={index}
                    icon={item.icon}
                    label={item.label}
                    items={allowedDropdownItems}
                    isOpen={openDropdown === index}
                    onToggle={{
                      onEnter: () => handleDropdownEnter(index),
                      onLeave: handleDropdownLeave
                    }}
                    isActive={isActive}
                  />
                );
              })}
              
              {canPerform('admin:users') && (
                <AdminNavigationButton
                  to="/admin"
                  icon={Cog6ToothIcon}
                  label="Admin"
                />
              )}
            </div>

            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-sm font-medium">{userName}</div>
                <div className="text-xs text-gray-400 capitalize">{userRole}</div>
              </div>
              <LogoutButton
                onClick={handleLogout}
                icon={ArrowRightOnRectangleIcon}
                label="Salir"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={isMenuOpen}
            className="md:hidden p-2 rounded text-gray-300 hover:text-white hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800"
          >
            {isMenuOpen ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
          </button>
        </div>

        <div className={`mt-4 ${isMenuOpen ? 'block' : 'hidden'} md:hidden`}>
          <div className="flex flex-col space-y-1">
            {navigationStructure.map((item, index) => {
              if (!item.isDropdown) {
                if (!canPerform(item.permission)) return null;
                
                return (
                  <MobileNavigationButton
                    key={item.path}
                    to={item.path}
                    icon={item.icon}
                    label={item.label}
                    isActive={location.pathname === item.path}
                  />
                );
              }

              const allowedDropdownItems = item.items.filter(subItem => canPerform(subItem.permission));
              if (allowedDropdownItems.length === 0) return null;

              if (allowedDropdownItems.length === 1) {
                const singleItem = allowedDropdownItems[0];
                return (
                  <MobileNavigationButton
                    key={singleItem.path}
                    to={singleItem.path}
                    icon={item.icon}
                    label={item.label}
                    isActive={location.pathname === singleItem.path}
                  />
                );
              }

              const isActive = isDropdownActive(item.items);
              const itemsWithActiveState = allowedDropdownItems.map(subItem => ({
                ...subItem,
                isActive: location.pathname === subItem.path
              }));

              return (
                <MobileNavigationDropdown
                  key={index}
                  icon={item.icon}
                  label={item.label}
                  items={itemsWithActiveState}
                  isOpen={mobileOpenDropdown === index}
                  onToggle={() => handleMobileDropdownToggle(index)}
                  isActive={isActive}
                />
              );
            })}
            
            {canPerform('admin:users') && (
              <MobileAdminNavigationButton
                to="/admin"
                icon={Cog6ToothIcon}
                label="Admin"
                isActive={location.pathname.startsWith('/admin')}
              />
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-gray-700">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{userName}</div>
                <div className="text-xs text-gray-400 capitalize">{userRole}</div>
              </div>
              <LogoutButton
                onClick={handleLogout}
                icon={ArrowRightOnRectangleIcon}
                label="Salir"
                className="!px-nav-x-sm !py-nav-y-sm !text-sm"
              />
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
