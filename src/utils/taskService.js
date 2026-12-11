import { supabase } from '../lib/supabase';

const LOCAL_TASKS_KEY = 'farai_local_tasks_v1';

const getTodayDate = () => new Date().toISOString().split('T')[0];

const readLocalTasks = () => {
  try {
    const raw = localStorage.getItem(LOCAL_TASKS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const writeLocalTasks = (tasks) => {
  try {
    localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
};

const isMissingTableError = (error) => {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('employee_tasks') && (msg.includes('does not exist') || msg.includes('schema cache'))
  );
};

export const fetchEmployeeTasks = async (employeeId) => {
  const { data, error } = await supabase
    .from('employee_tasks')
    .select('*')
    .eq('employee_id', employeeId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      const local = readLocalTasks().filter((t) => t.employee_id === employeeId);
      return { tasks: local, usingLocalFallback: true };
    }
    throw error;
  }

  return { tasks: data || [], usingLocalFallback: false };
};

export const createEmployeeTask = async ({ employeeId, title, description, priority }) => {
  const nowIso = new Date().toISOString();
  const payload = {
    id: crypto.randomUUID(),
    employee_id: employeeId,
    title: title.trim(),
    description: (description || '').trim(),
    priority: priority || 'Medium',
    status: 'pending',
    work_date: getTodayDate(),
    started_at: null,
    completed_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const { data, error } = await supabase
    .from('employee_tasks')
    .insert([payload])
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      const all = readLocalTasks();
      writeLocalTasks([payload, ...all]);
      return { task: payload, usingLocalFallback: true };
    }
    throw error;
  }

  return { task: data, usingLocalFallback: false };
};

export const updateEmployeeTaskStatus = async ({ task, nextStatus }) => {
  const nowIso = new Date().toISOString();
  const updates = {
    status: nextStatus,
    updated_at: nowIso,
    started_at:
      nextStatus === 'in_progress'
        ? task.started_at || nowIso
        : nextStatus === 'pending'
        ? null
        : task.started_at || nowIso,
    completed_at: nextStatus === 'completed' ? nowIso : null,
  };

  const { data, error } = await supabase
    .from('employee_tasks')
    .update(updates)
    .eq('id', task.id)
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      const all = readLocalTasks();
      const updated = { ...task, ...updates };
      writeLocalTasks(all.map((t) => (t.id === task.id ? updated : t)));
      return { task: updated, usingLocalFallback: true };
    }
    throw error;
  }

  return { task: data, usingLocalFallback: false };
};

export const deleteEmployeeTask = async ({ taskId }) => {
  const { error } = await supabase.from('employee_tasks').delete().eq('id', taskId);
  if (error) {
    if (isMissingTableError(error)) {
      const all = readLocalTasks();
      writeLocalTasks(all.filter((t) => t.id !== taskId));
      return { usingLocalFallback: true };
    }
    throw error;
  }
  return { usingLocalFallback: false };
};

export const fetchOrganizationRagDataset = async (user) => {
  let empQuery = supabase.from('employees').select('*');
  if (user?.id) {
    empQuery = empQuery.eq('admin_id', user.id);
  }
  const { data: employees, error: empError } = await empQuery.order('name', { ascending: true });
  if (empError) throw empError;

  const empList = employees || [];
  const empIds = empList.map((e) => e.id);

  let attendance = [];
  if (empIds.length > 0) {
    const since = new Date();
    since.setDate(since.getDate() - 14);
    const { data: attData } = await supabase
      .from('attendance')
      .select('*')
      .in('employee_id', empIds)
      .gte('date', since.toISOString().split('T')[0])
      .order('login_time', { ascending: false });
    attendance = attData || [];
  }

  let tasks = [];
  let tasksTableMissing = false;
  if (empIds.length > 0) {
    const { data: taskData, error: taskError } = await supabase
      .from('employee_tasks')
      .select('*')
      .in('employee_id', empIds)
      .order('created_at', { ascending: false });

    if (taskError) {
      if (isMissingTableError(taskError)) {
        tasksTableMissing = true;
        tasks = readLocalTasks().filter((t) => empIds.includes(t.employee_id));
      } else {
        throw taskError;
      }
    } else {
      tasks = taskData || [];
    }
  }

  return {
    employees: empList,
    attendance,
    tasks,
    tasksTableMissing,
  };
};
