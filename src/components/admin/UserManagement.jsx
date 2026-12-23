import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Layout';
import { USER_ROLES } from '../../constants/roles';
import { getAllUsers, updateUserRole, deleteUser, updateUserPassword } from '../../services/usersApi';
import { formatDateDisplay } from '../../utils/dateTime';

export default function UserManagement() {
  const { register, canPerform, userProfile } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('list'); // 'list' o 'create'
  const [users, setUsers] = useState([]);
  const [editingUser, setEditingUser] = useState(null);
  const [tempRole, setTempRole] = useState(''); // Rol temporal para el dropdown
  const [passwordUser, setPasswordUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    role: USER_ROLES.EMPLEADO
  });

  // Verificar que el usuario sea admin
  if (!canPerform('admin:users')) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-red-500 mb-4">Acceso Denegado</h2>
        <p className="text-gray-400">No tienes permisos para gestionar usuarios.</p>
      </div>
    );
  }

  // Cargar usuarios al montar el componente
  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    const result = await getAllUsers();
    if (result.success) {
      setUsers(result.data);
    } else {
      setError('Error al cargar usuarios: ' + result.error);
    }
  };

  const handleStartEdit = (userId, currentRole) => {
    setEditingUser(userId);
    setTempRole(currentRole);
  };

  const handleCancelEdit = () => {
    setEditingUser(null);
    setTempRole('');
  };

  const handleRoleChange = async (userId, newRole) => {
    setIsLoading(true);
    setError('');
    setMessage('');

    try {
      const result = await updateUserRole(userId, newRole);
      if (result.success) {
        setMessage(`Rol actualizado exitosamente.`);
        await loadUsers();
        setEditingUser(null);
        setTempRole('');
      } else {
        setError('Error al actualizar el rol: ' + result.error);
      }
    } catch (err) {
      setError('Error inesperado al actualizar el rol.');
      console.error('Error actualizando rol:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!window.confirm('¿Estás seguro de que quieres eliminar este usuario?')) {
      return;
    }

    setIsLoading(true);
    setError('');
    
    try {
      const result = await deleteUser(userId);
      if (result.success) {
        setMessage('Usuario eliminado exitosamente.');
        await loadUsers();
      } else {
        setError('Error al eliminar el usuario: ' + result.error);
      }
    } catch (err) {
      setError('Error inesperado al eliminar el usuario.');
      console.error('Error eliminando usuario:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenPasswordModal = (user) => {
    setPasswordUser(user);
    setNewPassword('');
    setConfirmPassword('');
    setError('');
  };

  const handleClosePasswordModal = () => {
    setPasswordUser(null);
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!passwordUser) return;
    if (newPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    setIsLoading(true);
    setError('');
    setMessage('');

    try {
      const result = await updateUserPassword(passwordUser.id, newPassword);
      if (result.success) {
        setError('');
        setMessage(`Contraseña de ${passwordUser.email} actualizada correctamente.`);
        handleClosePasswordModal();
        await loadUsers();
      } else {
        setError(result.error || 'Error al cambiar la contraseña');
      }
    } catch (err) {
      setError('Error inesperado al cambiar la contraseña.');
      console.error('Error cambiando contraseña:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setMessage('');

    try {
      const result = await register(
        formData.email,
        formData.password,
        formData.fullName,
        formData.role
      );

      if (result.success) {
        setMessage(`Usuario ${formData.email} creado exitosamente.`);
        setFormData({
          email: '',
          password: '',
          fullName: '',
          role: USER_ROLES.EMPLEADO
        });
        await loadUsers();
        setActiveTab('list'); // Cambiar a la lista después de crear
      } else {
        setError(result.error || 'Error al crear el usuario.');
      }
    } catch (err) {
      setError('Error inesperado al crear el usuario.');
      console.error('Error creando usuario:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-100 mb-2">
          Gestión de Usuarios
        </h1>
        <p className="text-gray-400">
          Panel de administración para gestionar usuarios del sistema
        </p>
      </div>

      {/* Pestañas */}
      <Card className="p-6">
        <div className="flex space-x-1 mb-6 bg-gray-700 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('list')}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'list'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:text-white hover:bg-gray-600'
            }`}
          >
            Lista de Usuarios
          </button>
          <button
            onClick={() => setActiveTab('create')}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'create'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:text-white hover:bg-gray-600'
            }`}
          >
            Crear Usuario
          </button>
        </div>

        {/* Mensajes */}
        {message && (
          <div className="mb-4 p-4 bg-green-900/50 border border-green-500 rounded text-green-300">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-900/50 border border-red-500 rounded text-red-300">
            {error}
          </div>
        )}

        {/* Lista de usuarios */}
        {activeTab === 'list' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-semibold text-gray-100">
                Usuarios Registrados
              </h2>
              <Button
                onClick={() => loadUsers()}
                className="bg-gray-600 hover:bg-gray-700 text-white"
              >
                🔄 Actualizar
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-700">
                <thead className="bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Usuario
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Rol
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Fecha Registro
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-gray-900 divide-y divide-gray-700">
                  {users.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-800">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <div className="h-10 w-10 rounded-full bg-gray-600 flex items-center justify-center">
                              <span className="text-sm font-medium text-gray-300">
                                {user.full_name?.charAt(0) || user.email?.charAt(0) || '?'}
                              </span>
                            </div>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-100">
                              {user.full_name || 'Sin nombre'}
                            </div>
                            <div className="text-sm text-gray-400">
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {editingUser === user.id ? (
                          <div className="flex items-center space-x-2">
                            <select
                              value={tempRole}
                              onChange={(e) => setTempRole(e.target.value)}
                              disabled={isLoading}
                              className="bg-gray-700 border border-gray-600 rounded text-gray-100 text-sm"
                            >
                              <option value={USER_ROLES.EMPLEADO}>Empleado</option>
                              <option value={USER_ROLES.ADMIN}>Administrador</option>
                            </select>
                            <Button
                              onClick={() => handleRoleChange(user.id, tempRole)}
                              disabled={isLoading || tempRole === user.role}
                              className="bg-green-600 hover:bg-green-700 text-white text-xs px-2 py-1"
                            >
                              ✓
                            </Button>
                          </div>
                        ) : (
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            user.role === 'admin' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
                          }`}>
                            {user.role === 'admin' ? 'Administrador' : 'Empleado'}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-400">
                        {formatDateDisplay(new Date(user.created_at))}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm space-x-2">
                        {editingUser === user.id ? (
                          <Button
                            onClick={handleCancelEdit}
                            className="bg-gray-600 hover:bg-gray-700 text-white text-xs"
                          >
                            Cancelar
                          </Button>
                        ) : (
                          <>
                            <Button
                              onClick={() => handleStartEdit(user.id, user.role)}
                              disabled={isLoading || user.id === userProfile?.id}
                              className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                            >
                              Editar Rol
                            </Button>
                            <Button
                              onClick={() => handleOpenPasswordModal(user)}
                              disabled={isLoading || user.id === userProfile?.id}
                              className="bg-amber-600 hover:bg-amber-700 text-white text-xs"
                            >
                              Contraseña
                            </Button>
                            <Button
                              onClick={() => handleDeleteUser(user.id)}
                              disabled={isLoading || user.id === userProfile?.id}
                              className="bg-red-600 hover:bg-red-700 text-white text-xs"
                            >
                              Eliminar
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {users.length === 0 && (
              <div className="text-center py-8">
                <p className="text-gray-400">No hay usuarios registrados.</p>
              </div>
            )}
          </div>
        )}

        {/* Formulario de creación */}
        {activeTab === 'create' && (
          <div className="max-w-2xl mx-auto">
            <h2 className="text-xl font-semibold text-gray-100 mb-6">
              Crear Nuevo Usuario
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-300 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  required
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="usuario@empresa.com"
                />
              </div>

              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-gray-300 mb-1">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  id="fullName"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleInputChange}
                  required
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Juan Pérez"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-300 mb-1">
                  Contraseña *
                </label>
                <input
                  type="password"
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Mínimo 6 caracteres"
                />
              </div>

              <div>
                <label htmlFor="role" className="block text-sm font-medium text-gray-300 mb-1">
                  Rol *
                </label>
                <select
                  id="role"
                  name="role"
                  value={formData.role}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value={USER_ROLES.EMPLEADO}>Empleado</option>
                  <option value={USER_ROLES.ADMIN}>Administrador</option>
                </select>
              </div>

              <div className="pt-4">
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Creando usuario...
                    </div>
                  ) : (
                    'Crear Usuario'
                  )}
                </Button>
              </div>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-600">
              <h3 className="text-lg font-medium text-gray-300 mb-3">Información</h3>
              <ul className="text-sm text-gray-400 space-y-1">
                <li>• Los usuarios pueden acceder inmediatamente sin confirmación de email</li>
                <li>• Solo los administradores pueden crear nuevos usuarios</li>
                <li>• <strong>Administrador:</strong> Acceso completo a todas las secciones del sistema</li>
                <li>• <strong>Empleado:</strong> Acceso limitado según configuración específica</li>
                <li>• Las contraseñas deben tener al menos 6 caracteres</li>
                <li>• Los administradores pueden cambiar la contraseña de cualquier usuario</li>
              </ul>
            </div>
          </div>
        )}
      </Card>

      {/* Modal cambiar contraseña */}
      {passwordUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md border border-gray-600">
            <h3 className="text-lg font-semibold text-gray-100 mb-4">
              Cambiar contraseña de {passwordUser.full_name || passwordUser.email}
            </h3>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {error && passwordUser && (
                <div className="p-3 bg-red-900/50 border border-red-500 rounded text-red-300 text-sm">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Nueva contraseña *</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Mínimo 6 caracteres"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Confirmar contraseña *</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={6}
                  required
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Repetir contraseña"
                  autoComplete="new-password"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <Button
                  type="button"
                  onClick={handleClosePasswordModal}
                  className="bg-gray-600 hover:bg-gray-700 text-white"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {isLoading ? 'Guardando...' : 'Cambiar contraseña'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}