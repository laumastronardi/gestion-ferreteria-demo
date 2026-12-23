// src/test/services/employeesApi.test.js
// Se mockea el cliente
// HTTP y se verifica qué endpoint llama cada función y que los errores de la
// API se propaguen.
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../api/client.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

import { api } from '../../api/client.js'
import { getEmployees, createEmployee, updateEmployee, deleteEmployee } from '../../services/api/employeesApi.js'

describe('employeesApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getEmployees', () => {
    it('pide GET /employees y devuelve la respuesta', async () => {
      const empleados = [
        { id: '1', name: 'Juan Pérez', role: 'Desarrollador' },
        { id: '2', name: 'María García', role: 'Encargado' },
      ]
      api.get.mockResolvedValue(empleados)

      await expect(getEmployees()).resolves.toEqual(empleados)
      expect(api.get).toHaveBeenCalledWith('/employees')
    })

    it('propaga el error de la API', async () => {
      api.get.mockRejectedValue(new Error('Token requerido'))
      await expect(getEmployees()).rejects.toThrow('Token requerido')
    })
  })

  describe('createEmployee', () => {
    it('manda solo name y role en POST /employees', async () => {
      const creado = { id: '3', name: 'Pedro López', role: 'Diseñador' }
      api.post.mockResolvedValue(creado)

      await expect(
        createEmployee({ name: 'Pedro López', role: 'Diseñador', extra: 'no debe viajar' })
      ).resolves.toEqual(creado)
      expect(api.post).toHaveBeenCalledWith('/employees', { name: 'Pedro López', role: 'Diseñador' })
    })

    it('propaga el error de la API', async () => {
      api.post.mockRejectedValue(new Error('Error 500'))
      await expect(createEmployee({ name: 'X', role: 'Y' })).rejects.toThrow('Error 500')
    })
  })

  describe('updateEmployee', () => {
    it('pide PUT /employees/:id con los cambios', async () => {
      const cambios = { name: 'Juan Carlos Pérez', role: 'Senior Developer' }
      api.put.mockResolvedValue({ id: '1', ...cambios })

      await expect(updateEmployee('1', cambios)).resolves.toEqual({ id: '1', ...cambios })
      expect(api.put).toHaveBeenCalledWith('/employees/1', cambios)
    })

    it('propaga el error de la API', async () => {
      api.put.mockRejectedValue(new Error('No encontrado'))
      await expect(updateEmployee('99', { name: 'X' })).rejects.toThrow('No encontrado')
    })
  })

  describe('deleteEmployee', () => {
    it('pide DELETE /employees/:id', async () => {
      api.delete.mockResolvedValue(null)

      await expect(deleteEmployee('1')).resolves.toBeNull()
      expect(api.delete).toHaveBeenCalledWith('/employees/1')
    })

    it('propaga el error de la API', async () => {
      api.delete.mockRejectedValue(new Error('No autorizado'))
      await expect(deleteEmployee('1')).rejects.toThrow('No autorizado')
    })
  })
})
