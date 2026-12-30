(function () {
  const api = window.DWM;
  if (!api) return;

  const state = api.state;
  let selectedTaskIds = new Set();
  let detailTaskId = null;

  function liveTasks() {
    return api.getLiveTasks();
  }

  function projectName(projectId) {
    const project = (state.projects || []).find((item) => item.id === projectId);
    return project ? project.name : "未分组";
  }

  function memberName(memberId) {
    const member = api.getMemberById(memberId);
    return member ? member.name : "未分配";
  }

  function ensureDetailDrawer() {
    let drawer = document.getElementById("taskDetailDrawer");
    if (drawer) return drawer;
    drawer = document.createElement("aside");
    drawer.id = "taskDetailDrawer";
    drawer.className = "detail-drawer";
    drawer.hidden = true;
    document.body.appendChild(drawer);
    return drawer;
  }

  function openTaskDetail(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) {
      api.showToast("没有找到这项任务");
      return;
    }
    api.normalizeTaskRecord(task);
    detailTaskId = task.id;
    state.selectedTaskId = task.id;
    state.selectedMemberId = task.memberId;
    const drawer = ensureDetailDrawer();
    const checklist = task.checklist.map((item) => `
      <label class="checklist-row">
        <input type="checkbox" data-check-item="${item.id}" ${item.done ? "checked" : ""}>
        <span>${api.escapeHtml(item.text)}</span>
      </label>
    `).join("") || `<p class="section-note">还没有检查项。</p>`;
    const comments = task.comments.map((item) => `
      <div class="comment-item"><strong>${api.escapeHtml(item.author || "跟进")}</strong><span>${api.escapeHtml(item.text)}</span></div>
    `).join("") || `<p class="section-note">还没有跟进记录。</p>`;
    const activity = task.activity.map((item) => `
      <div class="activity-item"><span>${api.escapeHtml((item.at || "").replace("T", " ").slice(0, 16))}</span><span>${api.escapeHtml(item.text)}</span></div>
    `).join("") || `<p class="section-note">还没有操作记录。</p>`;
    const links = task.links.map((item) => `
      <div class="link-item"><a href="${api.escapeHtml(item.url)}" target="_blank" rel="noopener">${api.escapeHtml(item.title || item.url)}</a></div>
    `).join("") || `<p class="section-note">还没有附件链接。</p>`;
    drawer.hidden = false;
    drawer.innerHTML = `
      <div class="side-top">
        <div>
          <h2>${api.escapeHtml(task.title)}</h2>
          <p class="side-note">${api.escapeHtml(memberName(task.memberId))} · ${api.escapeHtml(projectName(task.projectId))}</p>
        </div>
        <button class="close-button" type="button" id="closeTaskDetail">×</button>
      </div>
      <div class="chip-row">
        <span class="status-pill ${api.statusMeta[api.getEffectiveTaskStatus(task)].className}">${api.statusMeta[api.getEffectiveTaskStatus(task)].label}</span>
        <span class="priority-pill ${api.priorityMeta[task.priority].className}">${api.priorityMeta[task.priority].label}</span>
        ${task.blocked ? `<span class="status-pill status-delayed">阻塞</span>` : ""}
        ${task.risk ? `<span class="status-pill status-todo">风险</span>` : ""}
      </div>
      <div class="detail-section">
        <h4>任务说明</h4>
        <textarea id="detailDescription" rows="3">${api.escapeHtml(task.description)}</textarea>
      </div>
      <div class="detail-section">
        <h4>项目、标签与协作</h4>
        <div class="field"><label>所属项目</label><select id="detailProject"><option value="">未分组</option>${(state.projects || []).map((project) => `<option value="${project.id}" ${project.id === task.projectId ? "selected" : ""}>${api.escapeHtml(project.name)}</option>`).join("")}</select></div>
        <div class="field"><label>标签，用逗号分隔</label><input id="detailTags" value="${api.escapeHtml((task.tags || []).join("，"))}"></div>
        <div class="field"><label>协作人</label><select id="detailCollaborators" multiple size="4">${api.getActiveMembers().map((member) => `<option value="${member.id}" ${(task.collaboratorIds || []).includes(member.id) ? "selected" : ""}>${api.escapeHtml(member.name)}</option>`).join("")}</select></div>
        <label class="checklist-row"><input type="checkbox" id="detailBlocked" ${task.blocked ? "checked" : ""}> 标记为阻塞</label>
        <label class="checklist-row"><input type="checkbox" id="detailRisk" ${task.risk ? "checked" : ""}> 标记为风险</label>
        <div class="field"><label>重复</label><select id="detailRepeat"><option value="none">不重复</option><option value="daily">每天</option><option value="weekly">每周</option><option value="monthly">每月</option></select></div>
      </div>
      <div class="detail-section">
        <h4>检查清单</h4>
        ${checklist}
        <div class="chip-row"><input id="detailChecklistInput" placeholder="新增检查项"><button class="ghost-button compact-button" type="button" id="detailAddChecklist">添加</button></div>
      </div>
      <div class="detail-section">
        <h4>跟进评论</h4>
        ${comments}
        <textarea id="detailCommentInput" rows="2" placeholder="记录跟进情况"></textarea>
        <button class="ghost-button compact-button" type="button" id="detailAddComment">添加跟进</button>
      </div>
      <div class="detail-section">
        <h4>附件链接</h4>
        ${links}
        <div class="field"><input id="detailLinkTitle" placeholder="链接名称"></div>
        <div class="chip-row"><input id="detailLinkUrl" placeholder="https://"><button class="ghost-button compact-button" type="button" id="detailAddLink">添加链接</button></div>
      </div>
      <div class="detail-section">
        <h4>检查记录</h4>
        <p class="section-note">${api.escapeHtml(task.checkNote || "还没有检查记录。")}</p>
      </div>
      <div class="detail-section">
        <h4>操作记录</h4>
        ${activity}
      </div>
      <div class="button-row">
        <button class="primary-button" type="button" id="detailSaveButton">保存详情</button>
        <button class="ghost-button" type="button" id="detailEditButton">编辑基础信息</button>
        <button class="ghost-button" type="button" id="detailCopyButton">复制任务</button>
        <button class="ghost-button" type="button" id="detailArchiveButton">${task.archived ? "取消归档" : "归档任务"}</button>
      </div>
    `;
    document.getElementById("detailRepeat").value = task.repeat || "none";
    document.getElementById("closeTaskDetail").onclick = () => { drawer.hidden = true; };
    document.getElementById("detailSaveButton").onclick = saveTaskDetail;
    document.getElementById("detailEditButton").onclick = () => api.openEditTaskDialog(task.id);
    document.getElementById("detailCopyButton").onclick = () => copyTask(task.id);
    document.getElementById("detailArchiveButton").onclick = () => toggleArchive(task.id);
    document.getElementById("detailAddChecklist").onclick = addChecklistItem;
    document.getElementById("detailAddComment").onclick = addComment;
    document.getElementById("detailAddLink").onclick = addLink;
    drawer.querySelectorAll("[data-check-item]").forEach((input) => {
      input.addEventListener("change", () => {
        const item = task.checklist.find((entry) => entry.id === input.dataset.checkItem);
        if (!item) return;
        item.done = input.checked;
        api.logTaskActivity(task, (item.done ? "完成检查项：" : "重开检查项：") + item.text);
        api.saveState();
        openTaskDetail(task.id);
      });
    });
  }

  function currentDetailTask() {
    return state.tasks.find((item) => item.id === detailTaskId) || null;
  }

  function captureDetailDraft(task) {
    if (!task || !document.getElementById("detailDescription")) return;
    task.description = document.getElementById("detailDescription").value.trim();
    task.projectId = document.getElementById("detailProject").value;
    task.tags = document.getElementById("detailTags").value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
    task.collaboratorIds = Array.from(document.getElementById("detailCollaborators").selectedOptions).map((option) => option.value);
    task.blocked = document.getElementById("detailBlocked").checked;
    task.risk = document.getElementById("detailRisk").checked;
    task.repeat = document.getElementById("detailRepeat").value;
  }

  function saveTaskDetail() {
    const task = currentDetailTask();
    if (!task) return;
    captureDetailDraft(task);
    task.description = document.getElementById("detailDescription").value.trim();
    task.projectId = document.getElementById("detailProject").value;
    task.tags = document.getElementById("detailTags").value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
    task.collaboratorIds = Array.from(document.getElementById("detailCollaborators").selectedOptions).map((option) => option.value);
    task.blocked = document.getElementById("detailBlocked").checked;
    task.risk = document.getElementById("detailRisk").checked;
    task.repeat = document.getElementById("detailRepeat").value;
    task.updatedAt = api.TODAY;
    api.logTaskActivity(task, "更新了任务详情");
    api.saveState();
    api.render();
    openTaskDetail(task.id);
    api.showToast("任务详情已保存");
  }

  function addChecklistItem() {
    const task = currentDetailTask();
    const text = document.getElementById("detailChecklistInput").value.trim();
    if (!task || !text) return;
    captureDetailDraft(task);
    task.checklist.push({ id: "c" + Date.now(), text, done: false });
    api.logTaskActivity(task, "新增检查项：" + text);
    api.saveState();
    openTaskDetail(task.id);
  }

  function addComment() {
    const task = currentDetailTask();
    const text = document.getElementById("detailCommentInput").value.trim();
    if (!task || !text) return;
    captureDetailDraft(task);
    task.comments.unshift({ id: "m" + Date.now(), text, author: "管理者", createdAt: new Date().toISOString() });
    api.logTaskActivity(task, "添加跟进：" + text);
    api.saveState();
    openTaskDetail(task.id);
  }

  function addLink() {
    const task = currentDetailTask();
    const title = document.getElementById("detailLinkTitle").value.trim();
    const url = document.getElementById("detailLinkUrl").value.trim();
    if (!task || !url) {
      api.showToast("请填写链接地址");
      return;
    }
    captureDetailDraft(task);
    task.links.push({ id: "l" + Date.now(), title: title || url, url });
    api.logTaskActivity(task, "添加附件链接：" + (title || url));
    api.saveState();
    openTaskDetail(task.id);
  }

  function copyTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    const copy = api.normalizeTaskRecord(JSON.parse(JSON.stringify(task)));
    copy.id = "t" + Date.now();
    copy.title = task.title + "（副本）";
    copy.status = "todo";
    copy.progress = 0;
    copy.completedAt = "";
    copy.archived = false;
    copy.createdAt = api.TODAY;
    copy.updatedAt = api.TODAY;
    copy.activity = [];
    api.logTaskActivity(copy, "由任务“" + task.title + "”复制");
    state.tasks.unshift(copy);
    api.saveState();
    api.render();
    openTaskDetail(copy.id);
    api.showToast("已复制任务");
  }

  function toggleArchive(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    task.archived = !task.archived;
    api.logTaskActivity(task, task.archived ? "归档任务" : "取消归档");
    api.saveState();
    api.render();
    if (!task.archived) openTaskDetail(task.id);
    else document.getElementById("taskDetailDrawer").hidden = true;
    api.showToast(task.archived ? "任务已归档" : "任务已取消归档");
  }

  function renderProjectFilter() {
    const select = document.getElementById("projectFilter");
    if (!select) return;
    const current = state.activeProjectFilter || "all";
    select.innerHTML = `<option value="all">全部项目</option><option value="none">未分组</option>` +
      (state.projects || []).map((project) => `<option value="${project.id}">${api.escapeHtml(project.name)}</option>`).join("");
    select.value = ["all", "none"].includes(current) || (state.projects || []).some((project) => project.id === current) ? current : "all";
    state.activeProjectFilter = select.value;
  }

  function renderTaskTools() {
    const tools = document.getElementById("taskTools");
    if (!tools) return;
    tools.innerHTML = `
      <label>排序
        <select id="listSortSelect">
          <option value="due">按截止日期</option>
          <option value="priority">按优先级</option>
          <option value="progress">按进度</option>
          <option value="member">按员工</option>
        </select>
      </label>
      <label>分组
        <select id="listGroupSelect">
          <option value="none">不分组</option>
          <option value="member">按员工</option>
          <option value="project">按项目</option>
          <option value="status">按状态</option>
        </select>
      </label>
      <button class="ghost-button compact-button" type="button" id="saveFilterButton">保存当前筛选</button>
      <button class="ghost-button compact-button" type="button" id="toggleArchivedButton">${state.showArchived ? "隐藏已归档" : "显示已归档"}</button>
      <details class="column-toggle"><summary>列显示</summary>
        <label><input type="checkbox" data-col="priority" ${columnVisible("priority") ? "checked" : ""}> 优先级</label>
        <label><input type="checkbox" data-col="start" ${columnVisible("start") ? "checked" : ""}> 开始</label>
        <label><input type="checkbox" data-col="completedAt" ${columnVisible("completedAt") ? "checked" : ""}> 完成日期</label>
        <label><input type="checkbox" data-col="progress" ${columnVisible("progress") ? "checked" : ""}> 进度</label>
      </details>
      <button class="ghost-button compact-button" type="button" id="exportCsvButton">导出 CSV</button>
      <button class="ghost-button compact-button" type="button" id="importCsvButton">导入 CSV</button>
      <input id="importCsvInput" type="file" accept=".csv,text/csv" hidden>
      <div class="saved-filter-row" id="savedFilterRow"></div>
      <div class="batch-bar">
        <span>已选 ${selectedTaskIds.size} 项</span>
        <button class="ghost-button compact-button" type="button" id="batchDoingButton">标为进行中</button>
        <button class="ghost-button compact-button" type="button" id="batchDoneButton">标为已完成</button>
        <button class="ghost-button compact-button" type="button" id="batchArchiveButton">批量归档</button>
      </div>
    `;
    document.getElementById("listSortSelect").value = state.listSort || "due";
    document.getElementById("listGroupSelect").value = state.listGroup || "none";
    document.getElementById("listSortSelect").onchange = () => { state.listSort = document.getElementById("listSortSelect").value; api.saveState(); api.render(); };
    document.getElementById("listGroupSelect").onchange = () => { state.listGroup = document.getElementById("listGroupSelect").value; api.saveState(); api.render(); };
    document.getElementById("saveFilterButton").onclick = saveCurrentFilter;
    document.getElementById("toggleArchivedButton").onclick = () => { state.showArchived = !state.showArchived; api.saveState(); api.render(); };
    tools.querySelectorAll("[data-col]").forEach((input) => {
      input.onchange = () => {
        const col = input.dataset.col;
        const current = new Set(state.visibleColumns || []);
        if (input.checked) current.add(col);
        else current.delete(col);
        state.visibleColumns = Array.from(current);
        api.saveState();
        applyColumnVisibility();
      };
    });
    document.getElementById("exportCsvButton").onclick = exportCsv;
    document.getElementById("importCsvButton").onclick = () => document.getElementById("importCsvInput").click();
    document.getElementById("importCsvInput").onchange = importCsv;
    document.getElementById("batchDoingButton").onclick = () => batchUpdate("doing");
    document.getElementById("batchDoneButton").onclick = () => batchUpdate("done");
    document.getElementById("batchArchiveButton").onclick = batchArchive;
    const savedRow = document.getElementById("savedFilterRow");
    savedRow.innerHTML = (state.savedFilters || []).map((item) => `<button class="filter-chip" type="button" data-saved-filter="${item.id}">${api.escapeHtml(item.name)}</button>`).join("");
    savedRow.querySelectorAll("[data-saved-filter]").forEach((button) => {
      button.onclick = () => applySavedFilter(button.dataset.savedFilter);
    });
    bindBatchChecks();
  }

  function bindBatchChecks() {
    document.querySelectorAll("#taskTableWrap tbody tr").forEach((row) => {
      const firstCell = row.querySelector("td");
      if (!firstCell || firstCell.querySelector(".batch-check")) return;
      const check = document.createElement("input");
      check.className = "batch-check";
      check.type = "checkbox";
      check.dataset.batchId = row.dataset.taskId;
      check.checked = selectedTaskIds.has(row.dataset.taskId);
      check.addEventListener("click", (event) => event.stopPropagation());
      check.addEventListener("change", () => {
        if (check.checked) selectedTaskIds.add(row.dataset.taskId);
        else selectedTaskIds.delete(row.dataset.taskId);
        const label = document.querySelector(".batch-bar span");
        if (label) label.textContent = "已选 " + selectedTaskIds.size + " 项";
      });
      firstCell.insertBefore(check, firstCell.firstChild);
    });
  }

  function saveCurrentFilter() {
    const name = window.prompt("给这个筛选起个名字", "我的筛选");
    if (!name) return;
    state.savedFilters = state.savedFilters || [];
    state.savedFilters.push({
      id: "f" + Date.now(),
      name: name.trim(),
      taskSearch: state.taskSearch,
      dueFilter: state.dueFilter,
      activeStatusFilters: [...state.activeStatusFilters],
      activeMemberFilter: state.activeMemberFilter,
      activeProjectFilter: state.activeProjectFilter,
      startDateFilter: state.startDateFilter
    });
    api.saveState();
    api.render();
    api.showToast("筛选已保存");
  }

  function applySavedFilter(filterId) {
    const item = (state.savedFilters || []).find((entry) => entry.id === filterId);
    if (!item) return;
    state.taskSearch = item.taskSearch || "";
    state.dueFilter = item.dueFilter || "all";
    state.activeStatusFilters = Array.isArray(item.activeStatusFilters) ? item.activeStatusFilters : state.activeStatusFilters;
    state.activeMemberFilter = item.activeMemberFilter || "all";
    state.activeProjectFilter = item.activeProjectFilter || "all";
    state.startDateFilter = item.startDateFilter || "all";
    api.saveState();
    api.render();
  }

  function batchUpdate(status) {
    if (!selectedTaskIds.size) {
      api.showToast("请先勾选任务");
      return;
    }
    selectedTaskIds.forEach((taskId) => api.updateTaskField(taskId, "status", status));
    selectedTaskIds.clear();
  }

  function batchArchive() {
    if (!selectedTaskIds.size) {
      api.showToast("请先勾选任务");
      return;
    }
    selectedTaskIds.forEach((taskId) => {
      const task = state.tasks.find((item) => item.id === taskId);
      if (task) task.archived = true;
    });
    selectedTaskIds.clear();
    api.saveState();
    api.render();
    api.showToast("已归档所选任务");
  }

  function exportCsv() {
    const rows = [["任务", "员工", "项目", "优先级", "状态", "开始", "截止", "进度", "标签", "描述"]];
    api.getVisibleTasks().forEach((task) => {
      rows.push([
        task.title,
        memberName(task.memberId),
        projectName(task.projectId),
        api.priorityMeta[task.priority].label,
        api.statusMeta[api.getEffectiveTaskStatus(task)].label,
        task.start || "",
        task.due || "",
        String(task.progress || 0),
        (task.tags || []).join("|"),
        task.description || ""
      ]);
    });
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "任务清单-" + api.TODAY.replace(/-/g, "") + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
    api.showToast("CSV 已导出");
  }

  function importCsv(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || "").replace(/^\ufeff/, "");
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) {
        api.showToast("CSV 里没有可导入的任务");
        return;
      }
      const confirmed = await api.showConfirmDialog("导入 CSV 任务？", "将按表格内容新增任务，不会删除现有数据。", "开始导入", false);
      if (!confirmed) return;
      let created = 0;
      lines.slice(1).forEach((line) => {
        const cols = line.match(/("([^"]|"")*"|[^,]+)/g) || [];
        const values = cols.map((cell) => cell.replace(/^"|"$/g, "").replace(/""/g, '"'));
        const title = (values[0] || "").trim();
        const member = state.members.find((item) => item.name === (values[1] || "").trim()) || api.getActiveMembers()[0];
        if (!title || !member) return;
        const start = values[5] || api.TODAY;
        const due = values[6] || start;
        const task = {
          id: "t" + Date.now() + created,
          memberId: member.id,
          title,
          start,
          due,
          priority: "medium",
          status: "todo",
          progress: Number(values[7] || 0),
          description: values[9] || "",
          tags: (values[8] || "").split("|").filter(Boolean),
          createdAt: api.TODAY,
          updatedAt: api.TODAY,
          checkNote: "",
          completedAt: ""
        };
        api.normalizeTaskRecord(task);
        state.tasks.unshift(task);
        created += 1;
      });
      api.saveState();
      api.render();
      api.showToast("已导入 " + created + " 项任务");
      event.target.value = "";
    };
    reader.readAsText(file, "utf-8");
  }

  function boardColumnOf(task) {
    if (task.status === "done") return "done";
    if (api.getEffectiveTaskStatus(task) === "delayed") return "delayed";
    return task.status === "doing" ? "doing" : "todo";
  }

  function renderBoard() {
    const wrap = document.getElementById("taskBoardWrap");
    if (!wrap) return;
    const columns = [
      ["todo", "待开始"],
      ["doing", "进行中"],
      ["delayed", "已延期"],
      ["done", "已完成"]
    ];
    const tasks = api.getVisibleTasks();
    wrap.innerHTML = `<div class="kanban-board">${columns.map(([status, label]) => `
      <section class="kanban-col" data-board-status="${status}">
        <h4>${label} · ${tasks.filter((task) => boardColumnOf(task) === status).length}</h4>
        ${tasks.filter((task) => boardColumnOf(task) === status).map((task) => `
          <article class="kanban-card" draggable="true" data-task-id="${task.id}">
            <strong>${api.escapeHtml(task.title)}</strong>
            <span>${api.escapeHtml(memberName(task.memberId))} · 截止 ${task.due}${api.getEffectiveTaskStatus(task) === "delayed" ? " · 已延期" : ""}</span>
          </article>
        `).join("")}
      </section>
    `).join("")}</div>`;
    wrap.querySelectorAll(".kanban-card").forEach((card) => {
      card.addEventListener("dragstart", (event) => event.dataTransfer.setData("text/plain", card.dataset.taskId));
      card.addEventListener("click", () => openTaskDetail(card.dataset.taskId));
    });
    wrap.querySelectorAll(".kanban-col").forEach((col) => {
      col.addEventListener("dragover", (event) => event.preventDefault());
      col.addEventListener("drop", (event) => {
        event.preventDefault();
        const taskId = event.dataTransfer.getData("text/plain");
        const task = state.tasks.find((item) => item.id === taskId);
        const status = col.dataset.boardStatus;
        if (task && status !== "done" && task.due < api.TODAY && status !== "delayed") {
          task.due = api.TODAY;
        }
        api.updateTaskField(taskId, "status", status === "delayed" ? "delayed" : status);
      });
    });
  }

  function renderGantt() {
    const wrap = document.getElementById("taskGanttWrap");
    if (!wrap) return;
    const tasks = api.getVisibleTasks();
    if (!tasks.length) {
      wrap.innerHTML = `<div class="empty-card"><strong>当前没有可显示的任务</strong></div>`;
      return;
    }
    const starts = tasks.map((task) => api.normalizeTaskDates(task).start || task.due);
    const ends = tasks.map((task) => task.due);
    const min = starts.concat(ends).sort()[0];
    const max = starts.concat(ends).sort().slice(-1)[0];
    const startDate = new Date(min + "T00:00:00");
    const endDate = new Date(max + "T00:00:00");
    const totalDays = Math.max(1, Math.round((endDate - startDate) / 86400000) + 1);
    wrap.innerHTML = `<div class="gantt-wrap">${tasks.map((task) => {
      const start = api.normalizeTaskDates(task).start || task.due;
      const offset = Math.max(0, Math.round((new Date(start + "T00:00:00") - startDate) / 86400000));
      const span = Math.max(1, Math.round((new Date(task.due + "T00:00:00") - new Date(start + "T00:00:00")) / 86400000) + 1);
      const left = offset / totalDays * 100;
      const width = span / totalDays * 100;
      const status = api.getEffectiveTaskStatus(task);
      return `<div class="gantt-row" data-task-id="${task.id}">
        <button class="task-title-button" type="button">${api.escapeHtml(task.title)}</button>
        <div class="gantt-track"><div class="gantt-bar ${status === "delayed" ? "is-delayed" : status === "done" ? "is-done" : ""}" style="left:${left}%;width:${width}%;"></div></div>
      </div>`;
    }).join("")}</div>`;
    wrap.querySelectorAll(".gantt-row").forEach((row) => {
      row.addEventListener("click", () => openTaskDetail(row.dataset.taskId));
    });
  }

  function columnVisible(name) {
    return !Array.isArray(state.visibleColumns) || state.visibleColumns.includes(name);
  }

  function applyColumnVisibility() {
    const map = { priority: 3, start: 4, completedAt: 6, progress: 7 };
    Object.entries(map).forEach(([name, index]) => {
      document.querySelectorAll(`#taskTableWrap th:nth-child(${index}), #taskTableWrap td:nth-child(${index})`).forEach((cell) => {
        cell.style.display = columnVisible(name) ? "" : "none";
      });
    });
  }

  function applyListGrouping() {
    if ((state.taskView || "list") !== "list" || !state.listGroup || state.listGroup === "none") return;
    const tbody = document.querySelector("#taskTableWrap tbody");
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll("tr"));
    const groups = new Map();
    rows.forEach((row) => {
      const task = state.tasks.find((item) => item.id === row.dataset.taskId);
      if (!task) return;
      const key = state.listGroup === "member" ? memberName(task.memberId)
        : state.listGroup === "project" ? projectName(task.projectId)
        : api.statusMeta[api.getEffectiveTaskStatus(task)].label;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    });
    tbody.innerHTML = "";
    groups.forEach((groupRows, key) => {
      const header = document.createElement("tr");
      header.innerHTML = `<td colspan="9" style="background:#f8fafc;font-weight:700;">${api.escapeHtml(key)} · ${groupRows.length}</td>`;
      tbody.appendChild(header);
      groupRows.forEach((row) => tbody.appendChild(row));
    });
  }

  function applyTaskView() {
    const view = state.taskView || "list";
    document.querySelectorAll("[data-task-view]").forEach((button) => {
      button.classList.toggle("active", button.dataset.taskView === view);
    });
    const table = document.getElementById("taskTableWrap");
    const board = document.getElementById("taskBoardWrap");
    const gantt = document.getElementById("taskGanttWrap");
    if (table) table.hidden = view !== "list";
    if (board) board.hidden = view !== "board";
    if (gantt) gantt.hidden = view !== "gantt";
    if (view === "board") renderBoard();
    if (view === "gantt") renderGantt();
  }

  function renderManageExtras() {
    const panel = document.getElementById("sidePanel");
    if (!panel || document.getElementById("manageExtras")) return;
    const section = document.createElement("section");
    section.id = "manageExtras";
    section.className = "panel form-card manage-extra";
    section.innerHTML = `
      <div class="panel-header"><div><h3>项目与模板</h3><p class="panel-subtitle">项目用于给任务分组。模板可反复用来新建任务。</p></div></div>
      <div class="field"><label for="projectNameInput">新项目名称</label><input id="projectNameInput" placeholder="例如：叉车终端量产"></div>
      <button class="primary-button" type="button" id="addProjectButton">添加项目</button>
      <div id="projectList" class="detail-section"></div>
      <div class="field"><label for="templateNameInput">模板名称</label><input id="templateNameInput" placeholder="例如：现场验收"></div>
      <button class="ghost-button" type="button" id="saveTemplateButton">把当前选中任务存为模板</button>
      <div id="templateList" class="detail-section"></div>
      <div class="panel-header"><div><h3>成员编辑</h3></div></div>
      <div class="field"><label for="editMemberSelect">选择员工</label><select id="editMemberSelect"></select></div>
      <div class="field"><label for="editMemberName">姓名</label><input id="editMemberName"></div>
      <div class="field"><label for="editMemberRole">岗位</label><input id="editMemberRole"></div>
      <div class="button-row">
        <button class="ghost-button" type="button" id="saveMemberButton">保存员工信息</button>
        <button class="ghost-button" type="button" id="toggleMemberActiveButton">停用或恢复</button>
      </div>
      <div class="panel-header"><div><h3>回收站</h3><p class="panel-subtitle">删除的任务、员工和事件会先放到这里。</p></div></div>
      <div id="trashList"></div>
      <div class="button-row">
        <button class="ghost-button" type="button" id="teamWeeklyButton">生成团队周报</button>
      </div>
    `;
    panel.insertBefore(section, panel.children[1]);
    document.getElementById("addProjectButton").onclick = addProject;
    document.getElementById("saveTemplateButton").onclick = saveTemplate;
    document.getElementById("saveMemberButton").onclick = saveMemberEdit;
    document.getElementById("toggleMemberActiveButton").onclick = toggleMemberActive;
    document.getElementById("editMemberSelect").onchange = fillMemberEdit;
    document.getElementById("teamWeeklyButton").onclick = generateTeamWeeklyReport;
  }

  function refreshManageExtras() {
    renderManageExtras();
    const projectList = document.getElementById("projectList");
    if (projectList) {
      projectList.innerHTML = (state.projects || []).map((project) => `
        <div class="chip-row"><span>${api.escapeHtml(project.name)}</span><button class="text-action" type="button" data-delete-project="${project.id}">删除</button></div>
      `).join("") || `<p class="section-note">还没有项目。</p>`;
      projectList.querySelectorAll("[data-delete-project]").forEach((button) => {
        button.onclick = () => deleteProject(button.dataset.deleteProject);
      });
    }
    const templateList = document.getElementById("templateList");
    if (templateList) {
      templateList.innerHTML = (state.taskTemplates || []).map((item) => `
        <div class="chip-row"><span>${api.escapeHtml(item.name)}</span><button class="text-action" type="button" data-use-template="${item.id}">使用</button></div>
      `).join("") || `<p class="section-note">还没有模板。</p>`;
      templateList.querySelectorAll("[data-use-template]").forEach((button) => {
        button.onclick = () => useTemplate(button.dataset.useTemplate);
      });
    }
    const memberSelect = document.getElementById("editMemberSelect");
    if (memberSelect) {
      memberSelect.innerHTML = state.members.map((member) => `<option value="${member.id}">${api.escapeHtml(member.name)}${member.active === false ? "（已停用）" : ""}</option>`).join("");
      fillMemberEdit();
    }
    const trashList = document.getElementById("trashList");
    if (trashList) {
      const items = []
        .concat((state.trashTasks || []).map((task) => ({ type: "task", id: task.id, title: "任务：" + task.title })))
        .concat((state.trashMembers || []).map((member) => ({ type: "member", id: member.id, title: "员工：" + member.name })))
        .concat((state.trashEvents || []).map((ev) => ({ type: "event", id: ev.id, title: "事件：" + ev.title })));
      trashList.innerHTML = items.map((item) => `
        <div class="chip-row"><span>${api.escapeHtml(item.title)}</span><button class="text-action" type="button" data-restore-type="${item.type}" data-restore-id="${item.id}">恢复</button></div>
      `).join("") || `<p class="section-note">回收站是空的。</p>`;
      trashList.querySelectorAll("[data-restore-id]").forEach((button) => {
        button.onclick = () => restoreTrash(button.dataset.restoreType, button.dataset.restoreId);
      });
    }
  }

  function addProject() {
    const name = document.getElementById("projectNameInput").value.trim();
    if (!name) {
      api.showToast("请填写项目名称");
      return;
    }
    state.projects.push({ id: "p" + Date.now(), name });
    document.getElementById("projectNameInput").value = "";
    api.saveState();
    api.render();
    api.showToast("已添加项目：" + name);
  }

  async function deleteProject(projectId) {
    const project = (state.projects || []).find((item) => item.id === projectId);
    if (!project) return;
    const confirmed = await api.showConfirmDialog("删除这个项目？", "任务会保留，但不再归属该项目。", "删除项目", true);
    if (!confirmed) return;
    state.projects = state.projects.filter((item) => item.id !== projectId);
    state.tasks.forEach((task) => { if (task.projectId === projectId) task.projectId = ""; });
    api.saveState();
    api.render();
  }

  function saveTemplate() {
    const task = state.tasks.find((item) => item.id === state.selectedTaskId);
    const name = document.getElementById("templateNameInput").value.trim() || (task ? task.title : "");
    if (!task || !name) {
      api.showToast("请先选中一项任务，并填写模板名称");
      return;
    }
    state.taskTemplates.push({
      id: "tpl" + Date.now(),
      name,
      title: task.title,
      description: task.description || "",
      priority: task.priority,
      tags: [...(task.tags || [])],
      checklist: JSON.parse(JSON.stringify(task.checklist || [])),
      projectId: task.projectId || ""
    });
    api.saveState();
    refreshManageExtras();
    api.showToast("模板已保存");
  }

  function useTemplate(templateId) {
    const template = (state.taskTemplates || []).find((item) => item.id === templateId);
    const member = api.getActiveMembers()[0];
    if (!template || !member) {
      api.showToast("请先添加可用员工");
      return;
    }
    const task = {
      id: "t" + Date.now(),
      memberId: member.id,
      title: template.title,
      description: template.description || "",
      start: api.TODAY,
      due: api.TODAY,
      priority: template.priority || "medium",
      status: "todo",
      progress: 0,
      tags: [...(template.tags || [])],
      checklist: JSON.parse(JSON.stringify(template.checklist || [])),
      projectId: template.projectId || "",
      createdAt: api.TODAY,
      updatedAt: api.TODAY,
      checkNote: "",
      completedAt: ""
    };
    api.normalizeTaskRecord(task);
    api.logTaskActivity(task, "由模板“" + template.name + "”创建");
    state.tasks.unshift(task);
    api.saveState();
    api.render();
    openTaskDetail(task.id);
  }

  function fillMemberEdit() {
    const member = api.getMemberById(document.getElementById("editMemberSelect").value);
    if (!member) return;
    document.getElementById("editMemberName").value = member.name || "";
    document.getElementById("editMemberRole").value = member.role || "";
  }

  function saveMemberEdit() {
    const member = api.getMemberById(document.getElementById("editMemberSelect").value);
    if (!member) return;
    const name = document.getElementById("editMemberName").value.trim();
    if (!name) {
      api.showToast("姓名不能为空");
      return;
    }
    member.name = name;
    member.role = document.getElementById("editMemberRole").value.trim();
    api.saveState();
    api.render();
    api.showToast("员工信息已保存");
  }

  function toggleMemberActive() {
    const member = api.getMemberById(document.getElementById("editMemberSelect").value);
    if (!member) return;
    member.active = member.active === false;
    api.saveState();
    api.render();
    api.showToast(member.active ? "员工已恢复" : "员工已停用，不再出现在默认分工中");
  }

  function restoreTrash(type, id) {
    if (type === "task") {
      const task = (state.trashTasks || []).find((item) => item.id === id);
      if (!task) return;
      task.deleted = false;
      state.tasks.unshift(task);
      state.trashTasks = state.trashTasks.filter((item) => item.id !== id);
    } else if (type === "member") {
      const member = (state.trashMembers || []).find((item) => item.id === id);
      if (!member) return;
      state.members.push(member);
      state.trashMembers = state.trashMembers.filter((item) => item.id !== id);
    } else if (type === "event") {
      const ev = (state.trashEvents || []).find((item) => item.id === id);
      if (!ev) return;
      state.events.push(ev);
      state.trashEvents = state.trashEvents.filter((item) => item.id !== id);
    }
    api.saveState();
    api.render();
    if (state.currentView === "events") api.renderEventsView();
    api.showToast("已从回收站恢复");
  }

  function generateTeamWeeklyReport() {
    const live = liveTasks();
    const done = live.filter((task) => task.status === "done");
    const delayed = live.filter((task) => api.getEffectiveTaskStatus(task) === "delayed");
    const onTime = done.filter((task) => !task.completedAt || task.completedAt <= task.due).length;
    const lines = [
      "【团队周报】",
      "日期：" + api.TODAY,
      "任务总数：" + live.length,
      "已完成：" + done.length,
      "已延期：" + delayed.length,
      "按时完成率：" + (done.length ? Math.round(onTime / done.length * 100) : 0) + "%",
      "",
      "成员负荷："
    ];
    state.members.forEach((member) => {
      const tasks = live.filter((task) => task.memberId === member.id);
      lines.push(" - " + member.name + "：未完成 " + tasks.filter((task) => task.status !== "done").length + " 项，进度 " + (tasks.length ? Math.round(tasks.reduce((sum, task) => sum + Number(task.progress || 0), 0) / tasks.length) : 0) + "%");
    });
    lines.push("", "延期任务：");
    if (delayed.length) delayed.forEach((task) => lines.push(" - " + task.title + " / " + memberName(task.memberId) + " / 截止 " + task.due));
    else lines.push(" - 无");
    state.reportTitle = "团队周报";
    state.reportText = lines.join("\n");
    api.saveState();
    api.render();
    api.showToast("已生成团队周报，可在管理面板查看");
  }

  function ensurePanels() {
    if (!document.getElementById("globalSearchPanel")) {
      const panel = document.createElement("div");
      panel.id = "globalSearchPanel";
      panel.className = "search-panel";
      panel.hidden = true;
      panel.innerHTML = `<input id="globalSearchInput" placeholder="搜索任务、员工、项目、事件"><div id="globalSearchResults"></div>`;
      document.body.appendChild(panel);
      document.getElementById("globalSearchInput").addEventListener("input", renderGlobalSearch);
    }
    if (!document.getElementById("reminderPanel")) {
      const panel = document.createElement("div");
      panel.id = "reminderPanel";
      panel.className = "reminder-panel";
      panel.hidden = true;
      document.body.appendChild(panel);
    }
  }

  function renderGlobalSearch() {
    const keyword = document.getElementById("globalSearchInput").value.trim().toLowerCase();
    const box = document.getElementById("globalSearchResults");
    if (!keyword) {
      box.innerHTML = `<p class="section-note">输入关键字后开始搜索。</p>`;
      return;
    }
    const hits = [];
    liveTasks().forEach((task) => {
      const hay = [task.title, task.description, ...(task.tags || [])].join(" ").toLowerCase();
      if (hay.includes(keyword)) hits.push({ type: "task", id: task.id, title: "任务：" + task.title });
    });
    state.members.forEach((member) => {
      if ((member.name + " " + (member.role || "")).toLowerCase().includes(keyword)) hits.push({ type: "member", id: member.id, title: "员工：" + member.name });
    });
    (state.projects || []).forEach((project) => {
      if (project.name.toLowerCase().includes(keyword)) hits.push({ type: "project", id: project.id, title: "项目：" + project.name });
    });
    state.events.forEach((ev) => {
      if ((ev.title + " " + (ev.note || "")).toLowerCase().includes(keyword)) hits.push({ type: "event", id: ev.id, title: "事件：" + ev.title });
    });
    box.innerHTML = hits.slice(0, 20).map((hit) => `<button class="search-hit" type="button" data-hit-type="${hit.type}" data-hit-id="${hit.id}">${api.escapeHtml(hit.title)}</button>`).join("") || `<p class="section-note">没有匹配结果。</p>`;
    box.querySelectorAll(".search-hit").forEach((button) => {
      button.onclick = () => {
        document.getElementById("globalSearchPanel").hidden = true;
        if (button.dataset.hitType === "task") openTaskDetail(button.dataset.hitId);
        if (button.dataset.hitType === "event" && window.showEventDetail) window.showEventDetail(button.dataset.hitId);
        if (button.dataset.hitType === "project") {
          state.activeProjectFilter = button.dataset.hitId;
          api.saveState();
          api.render();
        }
      };
    });
  }

  function renderReminderCenter() {
    const panel = document.getElementById("reminderPanel");
    const dueToday = liveTasks().filter((task) => api.normalizeTaskDates(task).due === api.TODAY && task.status !== "done");
    const delayed = liveTasks().filter((task) => api.getEffectiveTaskStatus(task) === "delayed");
    const blocked = liveTasks().filter((task) => task.blocked || task.risk);
    const events = state.events.filter((ev) => ev.status === "active" && ev.date === api.TODAY);
    panel.innerHTML = `
      <h3>提醒中心</h3>
      <p class="section-note">今天到期 ${dueToday.length} · 已延期 ${delayed.length} · 阻塞或风险 ${blocked.length} · 今日事件 ${events.length}</p>
      ${dueToday.concat(delayed).slice(0, 8).map((task) => `<button class="reminder-item" type="button" data-task-id="${task.id}">${api.escapeHtml(task.title)} · ${task.due}</button>`).join("")}
      ${events.map((ev) => `<button class="reminder-item" type="button" data-event-id="${ev.id}">事件：${api.escapeHtml(ev.title)}</button>`).join("")}
    `;
    panel.querySelectorAll("[data-task-id]").forEach((button) => {
      button.onclick = () => { panel.hidden = true; openTaskDetail(button.dataset.taskId); };
    });
  }

  function bindChrome() {
    document.querySelectorAll("[data-task-view]").forEach((button) => {
      button.addEventListener("click", () => {
        state.taskView = button.dataset.taskView;
        api.saveState();
        applyTaskView();
      });
    });
    const projectFilter = document.getElementById("projectFilter");
    if (projectFilter) {
      projectFilter.addEventListener("change", () => {
        state.activeProjectFilter = projectFilter.value;
        api.saveState();
        api.render();
      });
    }
    document.getElementById("globalSearchButton").addEventListener("click", () => {
      ensurePanels();
      const panel = document.getElementById("globalSearchPanel");
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        document.getElementById("globalSearchInput").focus();
        renderGlobalSearch();
      }
    });
    document.getElementById("reminderCenterButton").addEventListener("click", () => {
      ensurePanels();
      const panel = document.getElementById("reminderPanel");
      panel.hidden = !panel.hidden;
      if (!panel.hidden) renderReminderCenter();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        event.preventDefault();
        document.getElementById("globalSearchButton").click();
      }
      if ((event.key === "n" || event.key === "N") && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        document.getElementById("boardAddTaskButton").click();
      }
    });
  }

  function afterRender() {
    renderProjectFilter();
    renderTaskTools();
    applyListGrouping();
    applyColumnVisibility();
    applyTaskView();
    refreshManageExtras();
    if (detailTaskId && document.getElementById("taskDetailDrawer") && !document.getElementById("taskDetailDrawer").hidden) {
      openTaskDetail(detailTaskId);
    }
  }

  window.DWMFeatures = { openTaskDetail, afterRender };
  window.showEventDetail = window.showEventDetail;
  ensurePanels();
  bindChrome();
  afterRender();
})();
