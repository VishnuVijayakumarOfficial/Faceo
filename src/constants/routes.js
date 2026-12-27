export const ROUTES = {
  HOME: '/',
  ADMIN: {
    LOGIN: '/admin/login',
    DASHBOARD: '/admin/dashboard',
    EMPLOYEES: '/admin/dashboard/employees',
    TASKS: '/admin/dashboard/tasks',
    ATTENDANCE: '/admin/dashboard/attendance',
    ASSISTANT: '/admin/dashboard/assistant',
    WORKSPACE: '/admin/dashboard/workspace',
  },
  EMPLOYEE: {
    LOGIN: '/employee/login',
    ATTENDANCE: '/employee/attendance',
    DASHBOARD: '/employee/dashboard',
    REPORTS: '/employee/reports',
  },
};

export const TABLE_PAGE_SIZES = [10, 20, 50];
export const DEFAULT_PAGE_SIZE = 10;
