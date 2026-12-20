import { supabase } from '../lib/supabase';

const LOCAL_TASKS_KEY = 'farai_local_tasks_v1';
const LOCAL_TASK_META_KEY = 'farai_task_meta_v1';

const getTodayDate = () => new Date().toISOString().split('T')[0];

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
};

const readLocalTasks = () => readJson(LOCAL_TASKS_KEY, []);
const writeLocalTasks = (tasks) => writeJson(LOCAL_TASKS_KEY, tasks);

const readTaskMeta = () => readJson(LOCAL_TASK_META_KEY, {});
const writeTaskMeta = (meta) => writeJson(LOCAL_TASK_META_KEY, meta);

const saveMeta = (taskId, patch) => {
  if (!taskId) return;
  const meta = readTaskMeta();
  meta[taskId] = { ...(meta[taskId] || {}), ...patch };
  writeTaskMeta(meta);
};

const mergeTaskMeta = (task) => {
  const meta = readTaskMeta()[task.id] || {};
  return {
    ...task,
    completion_comment: task.completion_comment ?? meta.completion_comment ?? '',
    assigned_by: task.assigned_by ?? meta.assigned_by ?? 'Admin',
    due_date: task.due_date ?? meta.due_date ?? null,
  };
};

const isMissingTableError = (error) => {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('employee_tasks') && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
};

const isMissingColumnError = (error) => {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return error.code === '42703' || error.code === 'PGRST204' || msg.includes('column');
};

export const fetchEmployeeTasks = async (employeeId) => {
  const { data, error } = await supabase
    .from('employee_tasks')
    .select('*')
    .eq('employee_id', employeeId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      const local = readLocalTasks()
        .filter((t) => t.employee_id === employeeId)
        .map(mergeTaskMeta);
      return { tasks: local, usingLocalFallback: true };
    }
    throw error;
  }

  return { tasks: (data || []).map(mergeTaskMeta), usingLocalFallback: false };
};

export const fetchAllAdminTasks = async (employeeIds = []) => {
  if (!employeeIds.length) {
    return { tasks: [], usingLocalFallback: false };
  }

  const { data, error } = await supabase
    .from('employee_tasks')
    .select('*')
    .in('employee_id', employeeIds)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      const local = readLocalTasks()
        .filter((t) => employeeIds.includes(t.employee_id))
        .map(mergeTaskMeta);
      return { tasks: local, usingLocalFallback: true };
    }
    throw error;
  }

  return { tasks: (data || []).map(mergeTaskMeta), usingLocalFallback: false };
};

export const createEmployeeTask = async ({
  employeeId,
  title,
  description,
  priority,
  dueDate = null,
  assignedBy = 'Admin',
}) => {
  const nowIso = new Date().toISOString();
  const basePayload = {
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

  const extendedPayload = {
    ...basePayload,
    due_date: dueDate || null,
    assigned_by: assignedBy || 'Admin',
    completion_comment: null,
  };

  // Always cache extra metadata locally so it works even if optional DB columns don't exist yet
  saveMeta(basePayload.id, {
    due_date: dueDate || null,
    assigned_by: assignedBy || 'Admin',
    completion_comment: '',
  });

  const { data, error } = await supabase
    .from('employee_tasks')
    .insert([extendedPayload])
    .select()
    .single();

  if (error) {
    if (isMissingColumnError(error)) {
      const retry = await supabase
        .from('employee_tasks')
        .insert([basePayload])
        .select()
        .single();
      if (!retry.error) {
        return { task: mergeTaskMeta(retry.data), usingLocalFallback: false };
      }
      if (isMissingTableError(retry.error)) {
        const all = readLocalTasks();
        writeLocalTasks([extendedPayload, ...all]);
        return { task: mergeTaskMeta(extendedPayload), usingLocalFallback: true };
      }
      throw retry.error;
    }

    if (isMissingTableError(error)) {
      const all = readLocalTasks();
      writeLocalTasks([extendedPayload, ...all]);
      return { task: mergeTaskMeta(extendedPayload), usingLocalFallback: true };
    }
    throw error;
  }

  return { task: mergeTaskMeta(data), usingLocalFallback: false };
};

export const updateEmployeeTaskStatus = async ({
  task,
  nextStatus,
  completionComment = null,
  completedAt = null,
}) => {
  const nowIso = new Date().toISOString();
  const baseUpdates = {
    status: nextStatus,
    updated_at: nowIso,
    started_at:
      nextStatus === 'in_progress'
        ? task.started_at || nowIso
        : nextStatus === 'pending'
        ? null
        : task.started_at || nowIso,
    completed_at: nextStatus === 'completed' ? (completedAt || nowIso) : null,
  };

  const extendedUpdates = { ...baseUpdates };
  if (completionComment !== null) {
    const cleanComment = completionComment.trim();
    extendedUpdates.completion_comment = cleanComment;
    saveMeta(task.id, { completion_comment: cleanComment });
  } else if (nextStatus !== 'completed') {
    extendedUpdates.completion_comment = null;
    saveMeta(task.id, { completion_comment: '' });
  }

  const { data, error } = await supabase
    .from('employee_tasks')
    .update(extendedUpdates)
    .eq('id', task.id)
    .select()
    .single();

  if (error) {
    if (isMissingColumnError(error)) {
      const retry = await supabase
        .from('employee_tasks')
        .update(baseUpdates)
        .eq('id', task.id)
        .select()
        .single();
      if (!retry.error) {
        return { task: mergeTaskMeta(retry.data), usingLocalFallback: false };
      }
      if (isMissingTableError(retry.error)) {
        const all = readLocalTasks();
        const updated = { ...task, ...extendedUpdates };
        writeLocalTasks(all.map((t) => (t.id === task.id ? updated : t)));
        return { task: mergeTaskMeta(updated), usingLocalFallback: true };
      }
      throw retry.error;
    }

    if (isMissingTableError(error)) {
      const all = readLocalTasks();
      const updated = { ...task, ...extendedUpdates };
      writeLocalTasks(all.map((t) => (t.id === task.id ? updated : t)));
      return { task: mergeTaskMeta(updated), usingLocalFallback: true };
    }
    throw error;
  }

  return { task: mergeTaskMeta(data), usingLocalFallback: false };
};

export const completeEmployeeTaskWithComment = async ({ task, comment, completedAt = null }) => {
  return updateEmployeeTaskStatus({
    task,
    nextStatus: 'completed',
    completionComment: comment,
    completedAt,
  });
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
        tasks = readLocalTasks()
          .filter((t) => empIds.includes(t.employee_id))
          .map(mergeTaskMeta);
      } else {
        throw taskError;
      }
    } else {
      tasks = (taskData || []).map(mergeTaskMeta);
    }
  }

  return {
    employees: empList,
    attendance,
    tasks,
    tasksTableMissing,
  };
};
