import { getCurrentDateArgentina } from '../utils/dateTime';

export const SALARY_CONSTANTS = {
  WEEKEND_MULTIPLIER: 2,
  WEEKEND_BASE_HOURS: 5,
  SUNDAY_MULTIPLIER: 2,
  SUNDAY_BASE_HOURS: 5,
  HOLIDAY_BASE_HOURS: 5
};

export const DEFAULT_FORM_STATE = {
  employeeName: '',
  month: 'Enero',
  year: getCurrentDateArgentina().getFullYear(),
  hoursWorked: '',
  overtimeHours: 0,
  sundayHours: 0,
  holidayHours: 0,
  advances: 0,
  comments: ''
};
