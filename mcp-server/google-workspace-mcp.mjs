/**
 * FARAI Google Workspace MCP Server
 * Implements Model Context Protocol (JSON-RPC 2.0) over stdio and optional HTTP bridge (--http).
 *
 * Environment variables (optional for live Google API calls):
 *   GOOGLE_ACCESS_TOKEN      - Google OAuth2 access token (Calendar & Tasks scopes)
 *   VITE_SUPABASE_URL        - Supabase project URL (for workforce attendance tool)
 *   VITE_SUPABASE_ANON_KEY   - Supabase anon/publishable key
 *   MCP_HTTP_PORT            - HTTP bridge port (default: 4100)
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

// Load .env from project root if present
const loadEnvFile = () => {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // Ignore .env load errors
  }
};

loadEnvFile();

const SERVER_INFO = {
  name: 'farai-google-workspace-mcp',
  version: '1.0.0',
};

const PROTOCOL_VERSION = '2024-11-05';

// In-memory store for reminders created during MCP session when GOOGLE_ACCESS_TOKEN is absent
const sessionReminders = [];

const buildGoogleCalendarLink = ({ title, description, startIso, endIso, location }) => {
  const fmt = (iso) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || 'FARAI Team Sync',
    details: description || 'Scheduled via FARAI Workforce Portal',
  });
  if (startIso && endIso) {
    params.set('dates', `${fmt(startIso)}/${fmt(endIso)}`);
  }
  if (location) params.set('location', location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

const TOOLS = [
  {
    name: 'schedule_google_meet_calendar',
    description:
      'Create a Google Calendar event with a Google Meet link (live via Google Calendar API when GOOGLE_ACCESS_TOKEN is set, or returns a Google Calendar template URL).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Meeting title' },
        description: { type: 'string', description: 'Agenda or description' },
        startIso: { type: 'string', description: 'Start ISO timestamp' },
        endIso: { type: 'string', description: 'End ISO timestamp' },
        attendees: {
          type: 'array',
          items: { type: 'string' },
          description: 'Attendee email addresses',
        },
        accessToken: {
          type: 'string',
          description: 'Optional user-supplied Google OAuth2 token overriding GOOGLE_ACCESS_TOKEN',
        },
      },
      required: ['title', 'startIso', 'endIso'],
    },
  },
  {
    name: 'create_reminder',
    description:
      'Create a reminder in Google Tasks (when GOOGLE_ACCESS_TOKEN is provided) or return a structured reminder entry.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Reminder title' },
        notes: { type: 'string', description: 'Reminder notes' },
        dueIso: { type: 'string', description: 'Due ISO timestamp' },
        role: { type: 'string', enum: ['manager', 'employee'] },
        accessToken: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_reminders',
    description: 'List active reminders from Google Tasks or the active MCP session.',
    inputSchema: {
      type: 'object',
      properties: {
        accessToken: { type: 'string' },
      },
    },
  },
  {
    name: 'get_workforce_attendance',
    description:
      'Fetch live employee count and today attendance records from Supabase for Google Chat / MCP queries.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD (defaults to today)' },
      },
    },
  },
];

const executeTool = async (name, args = {}) => {
  if (name === 'schedule_google_meet_calendar') {
    const token = args.accessToken || process.env.GOOGLE_ACCESS_TOKEN;
    const calendarUrl = buildGoogleCalendarLink(args);

    if (!token) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'calendar_template_fallback',
              message:
                'GOOGLE_ACCESS_TOKEN is not configured on the MCP server. Generated a Google Calendar scheduling URL instead.',
              calendarUrl,
              meetLink: null,
            }),
          },
        ],
      };
    }

    const eventBody = {
      summary: args.title,
      description: args.description || 'Scheduled via FARAI MCP',
      start: { dateTime: args.startIso },
      end: { dateTime: args.endIso },
      attendees: (args.attendees || []).filter(Boolean).map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: `farai-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    };

    const res = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'live_google_api_error',
              status: res.status,
              error: data.error?.message || 'Google Calendar API request failed',
              calendarUrl,
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            mode: 'live_google_api',
            eventId: data.id,
            htmlLink: data.htmlLink || calendarUrl,
            meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.[0]?.uri || null,
          }),
        },
      ],
    };
  }

  if (name === 'create_reminder') {
    const token = args.accessToken || process.env.GOOGLE_ACCESS_TOKEN;
    if (!token) {
      const item = {
        id: `rem-${Date.now()}`,
        title: args.title,
        notes: args.notes || '',
        dueIso: args.dueIso || null,
        role: args.role || 'employee',
        createdAt: new Date().toISOString(),
      };
      sessionReminders.unshift(item);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'session_fallback',
              message:
                'GOOGLE_ACCESS_TOKEN not configured; reminder saved to MCP session store.',
              reminder: item,
            }),
          },
        ],
      };
    }

    const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: args.title,
        notes: args.notes || '',
        due: args.dueIso ? new Date(args.dueIso).toISOString() : undefined,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'live_google_api_error',
              error: data.error?.message || 'Google Tasks API request failed',
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            mode: 'live_google_tasks',
            reminder: data,
          }),
        },
      ],
    };
  }

  if (name === 'list_reminders') {
    const token = args.accessToken || process.env.GOOGLE_ACCESS_TOKEN;
    if (!token) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'session_fallback',
              reminders: sessionReminders,
            }),
          },
        ],
      };
    }

    const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              mode: 'live_google_api_error',
              error: data.error?.message || 'Failed to list Google Tasks',
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            mode: 'live_google_tasks',
            reminders: data.items || [],
          }),
        },
      ],
    };
  }

  if (name === 'get_workforce_attendance') {
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
    const date = args.date || new Date().toISOString().split('T')[0];

    if (!supabaseUrl || !supabaseKey) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY missing in environment.',
            }),
          },
        ],
      };
    }

    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    };

    const [empRes, attRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/employees?select=id,name,department,employee_id`, { headers }),
      fetch(`${supabaseUrl}/rest/v1/attendance?date=eq.${date}&select=employee_id,status,login_time`, { headers }),
    ]);

    const employees = empRes.ok ? await empRes.json() : [];
    const attendance = attRes.ok ? await attRes.json() : [];

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            date,
            totalEmployees: employees.length,
            presentCount: attendance.filter((a) => a.status === 'Present').length,
            employees,
            attendance,
          }),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool: ${name}` }) }],
  };
};

const handleJsonRpc = async (msg) => {
  const { id, method, params } = msg;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === 'notifications/initialized') {
    return null;
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === 'tools/call') {
    const result = await executeTool(params?.name, params?.arguments || {});
    return {
      jsonrpc: '2.0',
      id,
      result,
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
};

const isHttpMode = process.argv.includes('--http');

if (isHttpMode) {
  const port = Number(process.env.MCP_HTTP_PORT || 4100);
  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, server: SERVER_INFO, tools: TOOLS.map((t) => t.name) }));
      return;
    }

    if (req.method === 'POST' && req.url === '/mcp') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const response = await handleJsonRpc(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(response || { jsonrpc: '2.0', id: parsed.id, result: {} }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: null,
              error: { code: -32700, message: err.message },
            })
          );
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  });

  server.listen(port, () => {
    console.log(`FARAI Google Workspace MCP HTTP bridge listening on http://localhost:${port}/mcp`);
  });
} else {
  // Standard MCP stdio transport
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    try {
      const msg = JSON.parse(line);
      const response = await handleJsonRpc(msg);
      if (response) {
        process.stdout.write(JSON.stringify(response) + '\n');
      }
    } catch (err) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err.message },
        }) + '\n'
      );
    }
  });
}
