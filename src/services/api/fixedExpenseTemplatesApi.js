import { api } from '../../api/client.js';

export async function getFixedExpenseTemplates() {
  try {
    const res = await api.get('/fixed-expense-templates');
    return { data: res.data || { groups: [], templates: [] }, error: null };
  } catch (e) {
    return { data: { groups: [], templates: [] }, error: e.message };
  }
}

export async function createFixedExpenseGroup(label) {
  try {
    const res = await api.post('/fixed-expense-templates/groups', { label });
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function updateFixedExpenseGroup(id, patch) {
  try {
    const res = await api.put(`/fixed-expense-templates/groups/${id}`, patch);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteFixedExpenseGroup(id) {
  try {
    await api.delete(`/fixed-expense-templates/groups/${id}`);
    return { error: null };
  } catch (e) {
    return { error: e.message };
  }
}

export async function createFixedExpenseTemplate(data) {
  try {
    const res = await api.post('/fixed-expense-templates', data);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function updateFixedExpenseTemplate(id, patch) {
  try {
    const res = await api.put(`/fixed-expense-templates/${id}`, patch);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteFixedExpenseTemplate(id) {
  try {
    await api.delete(`/fixed-expense-templates/${id}`);
    return { error: null };
  } catch (e) {
    return { error: e.message };
  }
}
