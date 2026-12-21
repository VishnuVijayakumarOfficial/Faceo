import { supabase } from '../lib/supabase';

const MCP_CONFIG_KEY = 'farai_mcp_config_v1';
const MCP_TOKEN_SESSION_KEY = 'farai_google_oauth_token';
const LOCAL_WORKSPACE_ITEMS_KEY = 'farai_workspace_items_v1';
const LOCAL_WORKSPACE_META_KEY = 'farai_workspace_meta_v1';

const readWorkspaceMeta = () => {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const writeWorkspaceMeta = (meta) => {
  try {
    localStorage.setItem(LOCAL_WORKSPACE_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }
};

const saveWorkspaceMeta = (id, patch) => {
  if (!id) return;
  const meta = readWorkspaceMeta();
  meta[id] = { ...(meta[id] || {}), ...patch };
  writeWorkspaceMeta(meta);
};

const mergeWorkspaceMeta = (item) => {
  const meta = readWorkspaceMeta()[item.id] || {};
  return {
    ...item,
    invited_employee_ids: Array.isArray(item.invited_employee_ids)
      ? item.invited_employee_ids
      : Array.isArray(meta.invited_employee_ids)
      ? meta.invited_employee_ids
      : [],
    invited_names: Array.isArray(item.invited_names)
      ? item.invited_names
      : Array.isArray(meta.invited_names)
      ? meta.invited_names
      : [],
  };
};

const isMissingColumnError = (error) => {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return error.code === '42703' || error.code === 'PGRST204' || msg.includes('column');
};

export const getMcpConfig = () => {
  try {
    const raw = localStorage.getItem(MCP_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      mcpEndpoint: parsed.mcpEndpoint || 'http://localhost:4100/mcp',
      googleAccessToken: sessionStorage.getItem(MCP_TOKEN_SESSION_KEY) || '',
    };
  } catch {
    return {
      mcpEndpoint: 'http://localhost:4100/mcp',
      googleAccessToken: '',
    };
  }
};

export const saveMcpConfig = ({ mcpEndpoint, googleAccessToken }) => {
  localStorage.setItem(
    MCP_CONFIG_KEY,
    JSON.stringify({
      mcpEndpoint: (mcpEndpoint || 'http://localhost:4100/mcp').trim(),
    })
  );
  if (googleAccessToken !== undefined) {
    if (googleAccessToken.trim()) {
      sessionStorage.setItem(MCP_TOKEN_SESSION_KEY, googleAccessToken.trim());
    } else {
      sessionStorage.removeItem(MCP_TOKEN_SESSION_KEY);
    }
  }
};

export const buildGoogleCalendarTemplateUrl = ({
  title,
  description,
  startIso,
  endIso,
  location,
  attendees = [],
}) => {
  const fmt = (iso) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || 'FAIRAI Team Sync',
    details: description || 'Scheduled via FARAI Google Workspace MCP Hub',
  });
  if (startIso && endIso) {
    params.set('dates', `${fmt(startIso)}/${fmt(endIso)}`);
  }
  if (location) params.set('location', location);
  if (Array.isArray(attendees) && attendees.length > 0) {
    params.set('add', attendees.filter(Boolean).join(','));
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

export const checkMcpConnection = async (endpoint) => {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: crypto.randomUUID(),
        method: 'tools/list',
        params: {},
      }),
    });
    if (!res.ok) return { connected: false, tools: [] };
    const data = await res.json();
    const tools = data?.result?.tools || [];
    return { connected: tools.length > 0, tools };
  } catch {
    return { connected: false, tools: [] };
  }
};

export const callMcpTool = async (endpoint, toolName, args) => {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  });
  if (!res.ok) {
    throw new Error(`MCP HTTP error (${res.status})`);
  }
  const rpc = await res.json();
  if (rpc.error) throw new Error(rpc.error.message);

  const textPayload = rpc.result?.content?.[0]?.text;
  const parsed = textPayload ? JSON.parse(textPayload) : {};
  if (rpc.result?.isError) {
    throw new Error(parsed.error || 'MCP tool returned an error');
  }
  return parsed;
};

const readLocalItems = () => {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_ITEMS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const writeLocalItems = (items) => {
  try {
    localStorage.setItem(LOCAL_WORKSPACE_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
};

const isMissingWorkspaceTable = (error) => {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('workspace_events') && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
};

export const fetchWorkspaceItems = async ({ role, employeeId }) => {
  const { data, error } = await supabase
    .from('workspace_events')
    .select('*')
    .order('created_at', { ascending: false });

  let items;
  let tableMissing = false;

  if (error) {
    if (isMissingWorkspaceTable(error)) {
      tableMissing = true;
      items = readLocalItems();
    } else {
      throw error;
    }
  } else {
    items = data || [];
  }

  const merged = items.map(mergeWorkspaceMeta);

  const scoped =
    role === 'admin'
      ? merged
      : merged.filter((item) => {
          if (item.audience === 'all') return true;
          if (item.employee_id === employeeId) return true;
          if (
            Array.isArray(item.invited_employee_ids) &&
            employeeId &&
            item.invited_employee_ids.includes(employeeId)
          ) {
            return true;
          }
          return false;
        });

  return { items: scoped, tableMissing };
};

const persistWorkspaceItem = async (item) => {
  const { invited_employee_ids, invited_names, ...baseItem } = item;

  saveWorkspaceMeta(item.id, {
    invited_employee_ids: Array.isArray(invited_employee_ids) ? invited_employee_ids : [],
    invited_names: Array.isArray(invited_names) ? invited_names : [],
  });

  const { data, error } = await supabase
    .from('workspace_events')
    .insert([item])
    .select()
    .single();

  if (error) {
    if (isMissingColumnError(error)) {
      const retry = await supabase
        .from('workspace_events')
        .insert([baseItem])
        .select()
        .single();
      if (!retry.error) {
        return { saved: mergeWorkspaceMeta(retry.data), tableMissing: false };
      }
      if (isMissingWorkspaceTable(retry.error)) {
        const all = readLocalItems();
        writeLocalItems([item, ...all]);
        return { saved: mergeWorkspaceMeta(item), tableMissing: true };
      }
      throw retry.error;
    }

    if (isMissingWorkspaceTable(error)) {
      const all = readLocalItems();
      writeLocalItems([item, ...all]);
      return { saved: mergeWorkspaceMeta(item), tableMissing: true };
    }
    throw error;
  }
  return { saved: mergeWorkspaceMeta(data), tableMissing: false };
};

export const scheduleMeetingWithMcp = async ({
  title,
  description,
  startIso,
  endIso,
  attendees,
  audience,
  employeeId,
  invitedEmployeeIds = [],
  invitedNames = [],
  customMeetUrl = '',
  createdByName,
  mcpConfig,
}) => {
  const cleanCustomMeet = (customMeetUrl || '').trim();
  const calendarFallbackUrl = buildGoogleCalendarTemplateUrl({
    title,
    description,
    startIso,
    endIso,
    location: cleanCustomMeet || undefined,
    attendees,
  });

  let mcpResult = null;
  let deliveryMode = 'calendar_template_link';

  try {
    const health = await checkMcpConnection(mcpConfig.mcpEndpoint);
    if (health.connected) {
      mcpResult = await callMcpTool(mcpConfig.mcpEndpoint, 'schedule_google_meet_calendar', {
        title,
        description,
        startIso,
        endIso,
        attendees,
        accessToken: mcpConfig.googleAccessToken || undefined,
      });
      deliveryMode = mcpResult.mode || 'mcp_bridge';
    }
  } catch (err) {
    console.warn('MCP schedule fallback:', err.message);
  }

  const finalCalendarUrl = mcpResult?.htmlLink || mcpResult?.calendarUrl || calendarFallbackUrl;
  // Never generate fake random Meet codes — only store a real Google Meet URL
  // returned by MCP (live Google Calendar API) or saved by the admin from Calendar.
  const finalMeetUrl = cleanCustomMeet || mcpResult?.meetLink || null;

  const record = {
    id: crypto.randomUUID(),
    item_type: 'meeting',
    title: title.trim(),
    description: (description || '').trim(),
    start_time: startIso,
    end_time: endIso,
    calendar_url: finalCalendarUrl,
    meet_url: finalMeetUrl,
    audience: audience || (invitedEmployeeIds.length > 0 ? 'selected' : 'all'),
    employee_id: audience === 'selected' ? invitedEmployeeIds[0] || null : employeeId || null,
    invited_employee_ids: invitedEmployeeIds,
    invited_names: invitedNames,
    created_by: createdByName || 'Admin',
    status: 'scheduled',
    delivery_mode: deliveryMode,
    created_at: new Date().toISOString(),
  };

  const { saved, tableMissing } = await persistWorkspaceItem(record);

  return { item: saved, tableMissing, deliveryMode };
};

export const createReminderWithMcp = async ({
  title,
  description,
  dueIso,
  audience,
  employeeId,
  createdByName,
  mcpConfig,
}) => {
  let deliveryMode = 'workspace_local';

  try {
    const health = await checkMcpConnection(mcpConfig.mcpEndpoint);
    if (health.connected) {
      const res = await callMcpTool(mcpConfig.mcpEndpoint, 'create_reminder', {
        title,
        notes: description,
        dueIso,
        role: audience === 'all' ? 'manager' : 'employee',
        accessToken: mcpConfig.googleAccessToken || undefined,
      });
      deliveryMode = res.mode || 'mcp_bridge';
    }
  } catch (err) {
    console.warn('MCP reminder fallback:', err.message);
  }

  const record = {
    id: crypto.randomUUID(),
    item_type: 'reminder',
    title: title.trim(),
    description: (description || '').trim(),
    start_time: dueIso || new Date().toISOString(),
    end_time: null,
    calendar_url: null,
    meet_url: null,
    audience: audience || 'employee',
    employee_id: employeeId || null,
    created_by: createdByName || 'User',
    status: 'pending',
    delivery_mode: deliveryMode,
    created_at: new Date().toISOString(),
  };

  const { saved, tableMissing } = await persistWorkspaceItem(record);

  return { item: saved, tableMissing, deliveryMode };
};

export const toggleWorkspaceReminder = async (item) => {
  const nextStatus = item.status === 'completed' ? 'pending' : 'completed';
  const { data, error } = await supabase
    .from('workspace_events')
    .update({ status: nextStatus })
    .eq('id', item.id)
    .select()
    .single();

  if (error) {
    if (isMissingWorkspaceTable(error)) {
      const all = readLocalItems();
      const updated = { ...item, status: nextStatus };
      writeLocalItems(all.map((i) => (i.id === item.id ? updated : i)));
      return updated;
    }
    throw error;
  }
  return data;
};

export const updateMeetingMeetUrl = async (meetingId, meetUrl) => {
  const cleanUrl = (meetUrl || '').trim();
  const { data, error } = await supabase
    .from('workspace_events')
    .update({ meet_url: cleanUrl || null })
    .eq('id', meetingId)
    .select()
    .single();

  if (error) {
    if (isMissingWorkspaceTable(error)) {
      const all = readLocalItems();
      const updatedList = all.map((i) => (i.id === meetingId ? { ...i, meet_url: cleanUrl || null } : i));
      writeLocalItems(updatedList);
      const found = updatedList.find((i) => i.id === meetingId);
      return mergeWorkspaceMeta(found || { id: meetingId, meet_url: cleanUrl || null });
    }
    throw error;
  }
  return mergeWorkspaceMeta(data);
};

export const removeWorkspaceItem = async (itemId) => {
  const { error } = await supabase.from('workspace_events').delete().eq('id', itemId);
  if (error) {
    if (isMissingWorkspaceTable(error)) {
      const all = readLocalItems();
      writeLocalItems(all.filter((i) => i.id !== itemId));
      return;
    }
    throw error;
  }
};
