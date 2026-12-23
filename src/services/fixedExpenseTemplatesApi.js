import * as apiTemplates from './api/fixedExpenseTemplatesApi.js';

export async function getFixedExpenseTemplates() {
  return apiTemplates.getFixedExpenseTemplates();
}

export async function createFixedExpenseGroup(label) {
  return apiTemplates.createFixedExpenseGroup(label);
}

export async function updateFixedExpenseGroup(id, patch) {
  return apiTemplates.updateFixedExpenseGroup(id, patch);
}

export async function deleteFixedExpenseGroup(id) {
  return apiTemplates.deleteFixedExpenseGroup(id);
}

export async function createFixedExpenseTemplate({ label, category, group_id }) {
  return apiTemplates.createFixedExpenseTemplate({ label, category, group_id });
}

export async function updateFixedExpenseTemplate(id, patch) {
  return apiTemplates.updateFixedExpenseTemplate(id, patch);
}

export async function deleteFixedExpenseTemplate(id) {
  return apiTemplates.deleteFixedExpenseTemplate(id);
}
