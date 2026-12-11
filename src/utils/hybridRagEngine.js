/**
 * Hybrid RAG Engine (Structured Relational Retrieval + BM25 Lexical/Semantic Retrieval)
 *
 * Combines:
 * 1. Structured Query Routing & Aggregation over live employees, attendance, and task records
 *    (eliminates counting/filtering hallucinations).
 * 2. BM25 + Fuzzy N-gram Document Retrieval over indexed employee & task chunks
 *    (handles natural-language queries about what employees are working on and when tasks completed).
 */

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for',
  'with', 'how', 'many', 'who', 'what', 'when', 'which', 'show', 'me', 'tell', 'give', 'about',
  'all', 'list', 'check', 'based', 'data', 'their', 'they', 'currently', 'right', 'now', 'do',
  'does', 'did', 'has', 'have', 'had', 'any', 'can', 'you', 'please', 'get', 'find', 'status',
]);

const tokenize = (text) => {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length > 1 && !STOP_WORDS.has(tok));
};

const formatTime = (isoString) => {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDateTime = (isoString) => {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} at ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
};

const STATUS_LABEL = {
  pending: 'To Do',
  in_progress: 'Working On',
  completed: 'Completed',
};

export const buildRagKnowledgeBase = ({ employees = [], attendance = [], tasks = [] }) => {
  const today = new Date().toISOString().split('T')[0];
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toISOString().split('T')[0];

  const employeeMap = new Map();
  employees.forEach((emp) => employeeMap.set(emp.id, emp));

  // Group attendance by employee_id and date
  const attendanceByEmpDate = new Map();
  attendance.forEach((att) => {
    attendanceByEmpDate.set(`${att.employee_id}::${att.date}`, att);
  });

  // Group tasks by employee_id
  const tasksByEmp = new Map();
  tasks.forEach((t) => {
    if (!tasksByEmp.has(t.employee_id)) tasksByEmp.set(t.employee_id, []);
    tasksByEmp.get(t.employee_id).push(t);
  });

  const employeeSnapshots = employees.map((emp) => {
    const todayAtt = attendanceByEmpDate.get(`${emp.id}::${today}`) || null;
    const yesterdayAtt = attendanceByEmpDate.get(`${emp.id}::${yesterday}`) || null;
    const empTasks = tasksByEmp.get(emp.id) || [];
    const activeTasks = empTasks.filter((t) => t.status === 'in_progress');
    const completedTasks = empTasks.filter((t) => t.status === 'completed');
    const pendingTasks = empTasks.filter((t) => t.status === 'pending');

    const isPresentToday = todayAtt?.status === 'Present';
    const isActivelyWorking = isPresentToday || activeTasks.length > 0;

    return {
      employee: emp,
      todayAtt,
      yesterdayAtt,
      isPresentToday,
      isActivelyWorking,
      empTasks,
      activeTasks,
      completedTasks,
      pendingTasks,
    };
  });

  // Build searchable chunks for BM25 Semantic Retrieval
  const documents = [];

  employeeSnapshots.forEach((snap) => {
    const { employee: emp, todayAtt, activeTasks, completedTasks, pendingTasks, isPresentToday } = snap;
    const attText = isPresentToday
      ? `Present today, checked in at ${formatTime(todayAtt.login_time)} via Face ID`
      : 'Absent or not checked in today';

    const docText = [
      emp.name,
      emp.employee_id,
      emp.department || 'General',
      emp.designation || 'Employee',
      attText,
      `Active tasks: ${activeTasks.map((t) => t.title).join(', ') || 'None'}`,
      `Completed tasks: ${completedTasks.map((t) => `${t.title} (${formatTime(t.completed_at)})`).join(', ') || 'None'}`,
      `Pending tasks: ${pendingTasks.map((t) => t.title).join(', ') || 'None'}`,
    ].join(' | ');

    documents.push({
      id: `emp-${emp.id}`,
      type: 'employee_attendance',
      title: `${emp.name} (${emp.department || 'General'})`,
      subtitle: attText,
      employeeId: emp.id,
      date: today,
      text: docText,
      tokens: tokenize(docText),
      raw: snap,
    });
  });

  tasks.forEach((task) => {
    const emp = employeeMap.get(task.employee_id);
    const empName = emp?.name || 'Unknown Employee';
    const dept = emp?.department || 'General';
    const statusLabel = STATUS_LABEL[task.status] || task.status;
    const timingInfo =
      task.status === 'completed'
        ? `Completed ${formatDateTime(task.completed_at)}`
        : task.status === 'in_progress'
        ? `Working on since ${formatTime(task.started_at)}`
        : 'Pending in to-do list';

    const docText = `${empName} ${emp?.employee_id || ''} ${dept} task ${task.title} ${task.description || ''} priority ${task.priority || 'Medium'} status ${statusLabel} ${timingInfo} date ${task.work_date || ''}`;

    documents.push({
      id: `task-${task.id}`,
      type: 'task',
      title: task.title,
      subtitle: `${empName} • ${statusLabel} • ${timingInfo}`,
      employeeId: task.employee_id,
      date: task.work_date || today,
      text: docText,
      tokens: tokenize(docText),
      raw: { task, employee: emp },
    });
  });

  // Compute IDF across documents
  const docCount = Math.max(1, documents.length);
  const avgDocLen =
    documents.reduce((acc, d) => acc + d.tokens.length, 0) / docCount || 1;
  const df = new Map();

  documents.forEach((doc) => {
    const unique = new Set(doc.tokens);
    unique.forEach((tok) => {
      df.set(tok, (df.get(tok) || 0) + 1);
    });
  });

  const idf = new Map();
  df.forEach((freq, tok) => {
    idf.set(tok, Math.log(1 + (docCount - freq + 0.5) / (freq + 0.5)));
  });

  return {
    today,
    yesterday,
    employees,
    attendance,
    tasks,
    employeeSnapshots,
    documents,
    idf,
    avgDocLen,
    indexedAt: new Date().toISOString(),
  };
};

const scoreBm25Documents = (query, kb, topK = 6) => {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];

  const k1 = 1.5;
  const b = 0.75;

  const scored = kb.documents.map((doc) => {
    const tfMap = new Map();
    doc.tokens.forEach((t) => tfMap.set(t, (tfMap.get(t) || 0) + 1));

    let score = 0;
    qTokens.forEach((qt) => {
      // Exact BM25 term match
      const exactTf = tfMap.get(qt) || 0;
      if (exactTf > 0) {
        const termIdf = kb.idf.get(qt) || 1;
        const denom = exactTf + k1 * (1 - b + (b * doc.tokens.length) / kb.avgDocLen);
        score += termIdf * ((exactTf * (k1 + 1)) / denom);
      } else {
        // Fuzzy prefix / substring boost for natural phrasing
        for (const [docTok, tf] of tfMap.entries()) {
          if (docTok.includes(qt) || (qt.length >= 4 && qt.includes(docTok))) {
            score += 0.45 * Math.min(tf, 2);
            break;
          }
        }
      }
    });

    return { doc, score };
  });

  const maxScore = Math.max(...scored.map((s) => s.score), 0.0001);
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s) => ({
      ...s.doc,
      relevance: Math.min(0.99, Number((s.score / maxScore).toFixed(2))),
    }));
};

const detectIntentAndEntities = (question, kb) => {
  const q = question.toLowerCase();

  // Date scope
  let targetDate = kb.today;
  let dateLabel = 'today';
  if (q.includes('yesterday')) {
    targetDate = kb.yesterday;
    dateLabel = 'yesterday';
  }
  const isoMatch = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    targetDate = isoMatch[1];
    dateLabel = isoMatch[1];
  }

  // Department filter
  const departments = Array.from(
    new Set(kb.employees.map((e) => e.department).filter(Boolean))
  );
  const matchedDept = departments.find((d) => q.includes(d.toLowerCase())) || null;

  // Employee lookup
  const matchedEmployee =
    kb.employeeSnapshots.find(
      (s) =>
        q.includes(s.employee.name.toLowerCase()) ||
        s.employee.name
          .toLowerCase()
          .split(' ')
          .some((part) => part.length > 2 && q.includes(part)) ||
        (s.employee.employee_id && q.includes(s.employee.employee_id.toLowerCase()))
    ) || null;

  // Intent classification
  let intent = 'summary';
  if (matchedEmployee) {
    intent = 'employee_lookup';
  } else if (
    (q.includes('complete') || q.includes('finished') || q.includes('done') || q.includes('when')) &&
    (q.includes('task') || q.includes('todo') || q.includes('to-do') || q.includes('work'))
  ) {
    intent = 'task_completed';
  } else if (
    q.includes('working on') ||
    q.includes('tasks') ||
    q.includes('to-do') ||
    q.includes('todo') ||
    q.includes('in progress')
  ) {
    intent = 'task_progress';
  } else if (
    q.includes('how many') ||
    q.includes('working') ||
    q.includes('present') ||
    q.includes('absent') ||
    q.includes('checked in') ||
    q.includes('attendance')
  ) {
    intent = 'attendance_working';
  } else if (matchedDept) {
    intent = 'department_summary';
  }

  return { intent, targetDate, dateLabel, matchedDept, matchedEmployee };
};

export const runHybridRagQuery = (question, kb) => {
  const t0 = performance.now();
  const { intent, targetDate, dateLabel, matchedDept, matchedEmployee } =
    detectIntentAndEntities(question, kb);

  const semanticHits = scoreBm25Documents(question, kb, 6);

  // Apply structured department filter if present
  const scopedSnapshots = matchedDept
    ? kb.employeeSnapshots.filter(
        (s) => (s.employee.department || '').toLowerCase() === matchedDept.toLowerCase()
      )
    : kb.employeeSnapshots;

  // Compute attendance for targetDate
  const attMapForDate = new Map();
  kb.attendance
    .filter((a) => a.date === targetDate)
    .forEach((a) => attMapForDate.set(a.employee_id, a));

  const presentList = [];
  const absentList = [];
  const workingOnTasksList = [];

  scopedSnapshots.forEach((snap) => {
    const att = attMapForDate.get(snap.employee.id);
    if (att && att.status === 'Present') {
      presentList.push({ snap, att });
    } else {
      absentList.push(snap);
    }
    if (snap.activeTasks.length > 0) {
      workingOnTasksList.push(snap);
    }
  });

  const activeSet = new Set([
    ...presentList.map((p) => p.snap.employee.id),
    ...workingOnTasksList.map((w) => w.employee.id),
  ]);

  const allScopedTasks = scopedSnapshots.flatMap((s) =>
    s.empTasks.map((t) => ({ ...t, employee: s.employee }))
  );
  const completedTasks = allScopedTasks.filter((t) => t.status === 'completed');
  const inProgressTasks = allScopedTasks.filter((t) => t.status === 'in_progress');
  const pendingTasks = allScopedTasks.filter((t) => t.status === 'pending');

  const lines = [];
  const citations = [];

  if (intent === 'employee_lookup' && matchedEmployee) {
    const emp = matchedEmployee.employee;
    const att = attMapForDate.get(emp.id);
    lines.push(
      `**${emp.name}** (${emp.designation || 'Employee'} • ${emp.department || 'General'} • #${emp.employee_id})`
    );
    lines.push(
      att?.status === 'Present'
        ? `• **Attendance (${dateLabel}):** Present — checked in at **${formatTime(att.login_time)}** via Face ID.`
        : `• **Attendance (${dateLabel}):** Not checked in yet.`
    );

    if (matchedEmployee.activeTasks.length > 0) {
      lines.push(`\n**Currently Working On (${matchedEmployee.activeTasks.length}):**`);
      matchedEmployee.activeTasks.forEach((t) => {
        lines.push(`• ${t.title} *(started ${formatTime(t.started_at)}, ${t.priority} priority)*`);
      });
    } else {
      lines.push(`\n• **Currently Working On:** No active in-progress tasks.`);
    }

    if (matchedEmployee.completedTasks.length > 0) {
      lines.push(`\n**Completed Tasks (${matchedEmployee.completedTasks.length}):**`);
      matchedEmployee.completedTasks.forEach((t) => {
        lines.push(`• ${t.title} — completed **${formatDateTime(t.completed_at)}**`);
      });
    }

    if (matchedEmployee.pendingTasks.length > 0) {
      lines.push(`\n**To-Do Queue (${matchedEmployee.pendingTasks.length}):**`);
      matchedEmployee.pendingTasks.forEach((t) => {
        lines.push(`• ${t.title} *(${t.priority})*`);
      });
    }
  } else if (intent === 'task_completed') {
    if (completedTasks.length === 0) {
      lines.push(`No tasks have been marked as **Completed** ${matchedDept ? `in **${matchedDept}** ` : ''}yet.`);
      if (inProgressTasks.length > 0) {
        lines.push(`\nHowever, **${inProgressTasks.length}** task(s) are currently **In Progress**:`);
        inProgressTasks.slice(0, 5).forEach((t) => {
          lines.push(`• **${t.employee.name}**: ${t.title} *(started ${formatTime(t.started_at)})*`);
        });
      }
    } else {
      lines.push(
        `**${completedTasks.length} task(s)** completed${matchedDept ? ` in **${matchedDept}**` : ''}:`
      );
      completedTasks.forEach((t) => {
        lines.push(
          `• **${t.title}** — by **${t.employee.name}** (${t.employee.department || 'General'}) • Completed **${formatDateTime(
            t.completed_at
          )}**`
        );
      });
    }
  } else if (intent === 'task_progress') {
    lines.push(
      `**Active Workforce & Task Status${matchedDept ? ` (${matchedDept})` : ''}:**`
    );
    lines.push(
      `• **${presentList.length} / ${scopedSnapshots.length}** employees checked in (${dateLabel}), and **${workingOnTasksList.length}** currently have active tasks in progress.`
    );

    if (inProgressTasks.length > 0) {
      lines.push(`\n**Tasks Being Worked On (${inProgressTasks.length}):**`);
      inProgressTasks.forEach((t) => {
        lines.push(
          `• **${t.employee.name}** (${t.employee.department || 'General'}): ${t.title} *(started ${formatTime(t.started_at)})*`
        );
      });
    } else {
      lines.push(`\nNo tasks are currently marked as **Working On**.`);
    }

    if (completedTasks.length > 0) {
      lines.push(`\n**Recently Completed (${completedTasks.length}):**`);
      completedTasks.slice(0, 4).forEach((t) => {
        lines.push(`• **${t.employee.name}**: ${t.title} *(completed ${formatDateTime(t.completed_at)})*`);
      });
    }
  } else {
    // attendance_working, department_summary, or general summary
    const deptSuffix = matchedDept ? ` in **${matchedDept}**` : '';
    lines.push(
      `**${activeSet.size} of ${scopedSnapshots.length} employees** are actively working ${dateLabel}${deptSuffix} (**${presentList.length}** checked in via Face ID, **${workingOnTasksList.length}** actively working on tasks).`
    );

    if (presentList.length > 0) {
      lines.push(`\n**Checked In (${presentList.length}):**`);
      presentList.forEach(({ snap, att }) => {
        const activeTitles = snap.activeTasks.map((t) => t.title).join(', ');
        const completedCount = snap.completedTasks.length;
        lines.push(
          `• **${snap.employee.name}** (${snap.employee.department || 'General'}) — in at **${formatTime(
            att.login_time
          )}**${activeTitles ? ` • Working on: *${activeTitles}*` : ''}${
            completedCount > 0 ? ` • ${completedCount} done` : ''
          }`
        );
      });
    }

    if (absentList.length > 0) {
      lines.push(`\n**Not Checked In (${absentList.length}):**`);
      absentList.forEach((snap) => {
        lines.push(
          `• **${snap.employee.name}** (${snap.employee.department || 'General'})${
            snap.pendingTasks.length > 0 ? ` — ${snap.pendingTasks.length} pending to-do(s)` : ''
          }`
        );
      });
    }
  }

  // Merge top semantic matches into citations (deduped)
  const seenIds = new Set();
  semanticHits.forEach((hit) => {
    if (!seenIds.has(hit.id)) {
      seenIds.add(hit.id);
      citations.push({
        id: hit.id,
        type: hit.type,
        title: hit.title,
        subtitle: hit.subtitle,
        relevance: hit.relevance,
      });
    }
  });

  // Fallback citation if query was purely numeric ("how many...") with few lexical hits
  if (citations.length === 0) {
    kb.documents.slice(0, 4).forEach((doc) => {
      citations.push({
        id: doc.id,
        type: doc.type,
        title: doc.title,
        subtitle: doc.subtitle,
        relevance: 0.75,
      });
    });
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    answer: lines.join('\n'),
    metrics: [
      { label: 'Working / Active', value: `${activeSet.size}/${scopedSnapshots.length}` },
      { label: `Present (${dateLabel})`, value: String(presentList.length) },
      { label: 'In-Progress Tasks', value: String(inProgressTasks.length) },
      { label: 'Completed Tasks', value: String(completedTasks.length) },
      { label: 'To-Do Queue', value: String(pendingTasks.length) },
    ],
    citations: citations.slice(0, 5),
    trace: {
      ragType: 'Hybrid RAG (Structured Relational + BM25 Semantic)',
      intent,
      dateScope: targetDate,
      departmentScope: matchedDept || 'All Departments',
      indexedDocuments: kb.documents.length,
      semanticMatches: semanticHits.length,
      latencyMs,
    },
  };
};
