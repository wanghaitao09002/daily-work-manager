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

  function taskById(taskId) {
    return state.tasks.find((item) => item.id === taskId) || null;
  }

  function predecessorTitles(task) {
    return (task.predecessorIds || []).map((id) => {
      const pred = taskById(id);
      return pred ? pred.title : "";
    }).filter(Boolean);
  }

  function wouldCreateCycle(taskId, predecessorId) {
    if (!taskId || !predecessorId || taskId === predecessorId) return true;
    const seen = new Set();
    const stack = [predecessorId];
    while (stack.length) {
      const current = stack.pop();
      if (current === taskId) return true;
      if (seen.has(current)) continue;
      seen.add(current);
      const task = taskById(current);
      (task && task.predecessorIds ? task.predecessorIds : []).forEach((id) => stack.push(id));
    }
    return false;
  }

  function ensureDetailDrawer() {
    let drawer = document.getElementById("taskDetailDrawer");
    if (drawer) return drawer;
    drawer = document.createElement("aside");
    drawer.id = "taskDetailDrawer";
    drawer.className = "detail-drawer";
    drawer.hidden = true;
    const dockBody = document.getElementById("sideDockBody");
    (dockBody || document.body).appendChild(drawer);
    return drawer;
  }

  function fieldHtml(label, control) {
    return `<div class="field"><label>${label}</label>${control}</div>`;
  }

  function openTaskDetail(taskId) {
    const task = taskById(taskId);
    if (!task) {
      api.showToast("没有找到这项任务");
      return;
    }
    api.normalizeTaskRecord(task);
    api.normalizeTaskDates(task);
    detailTaskId = task.id;
    state.selectedTaskId = task.id;
    state.selectedMemberId = task.memberId;
    document.querySelectorAll("#taskTableWrap tbody tr").forEach((row) => {
      row.classList.toggle("selected-row", row.dataset.taskId === task.id);
    });
    document.querySelectorAll(".reminder-item").forEach((item) => {
      item.classList.toggle("is-active", item.dataset.taskId === task.id);
    });
    const drawer = ensureDetailDrawer();
    const waiting = api.isTaskWaiting(task);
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
    const predecessors = (task.predecessorIds || []).map((id) => {
      const pred = taskById(id);
      if (!pred) return "";
      return `<div class="chip-row"><span>${api.escapeHtml(pred.title)}${pred.status === "done" ? " · 已完成" : " · 未完成"}</span><button class="text-action" type="button" data-remove-pred="${pred.id}">移除</button></div>`;
    }).join("") || `<p class="section-note">还没有前置任务。</p>`;
    const predecessorOptions = liveTasks().filter((item) => item.id !== task.id).map((item) => `<option value="${item.id}">${api.escapeHtml(item.title)}</option>`).join("");
    drawer.hidden = false;
    if (window.DWMDock) window.DWMDock.open("detail");
    drawer.innerHTML = `
      <button class="detail-back" type="button" id="backToReminders">← 返回提醒</button>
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
        ${waiting ? `<span class="status-pill status-todo">等待前置</span>` : ""}
        ${task.blocked ? `<span class="status-pill status-delayed">阻塞</span>` : ""}
        ${task.risk ? `<span class="status-pill status-todo">风险</span>` : ""}
      </div>
      <div class="detail-section">
        <h4>基础信息</h4>
        ${fieldHtml("负责人", `<select id="detailMember">${api.getActiveMembers().map((member) => `<option value="${member.id}" ${member.id === task.memberId ? "selected" : ""}>${api.escapeHtml(member.name)}</option>`).join("")}</select>`)}
        <div class="detail-grid">
          ${fieldHtml("开始", `<input id="detailStart" type="date" value="${api.escapeHtml(task.start || "")}">`)}
          ${fieldHtml("截止", `<input id="detailDue" type="date" value="${api.escapeHtml(task.due || "")}">`)}
        </div>
        <div class="detail-grid">
          ${fieldHtml("状态", `<select id="detailStatus">${Object.keys(api.statusMeta).map((key) => `<option value="${key}" ${api.getEffectiveTaskStatus(task) === key ? "selected" : ""}>${api.statusMeta[key].label}</option>`).join("")}</select>`)}
          ${fieldHtml("进度", `<input id="detailProgress" type="number" min="0" max="100" step="5" value="${Number(task.progress || 0)}">`)}
        </div>
      </div>
      <div class="detail-section">
        <h4>任务说明</h4>
        <textarea id="detailDescription" rows="3">${api.escapeHtml(task.description)}</textarea>
      </div>
      <div class="detail-section">
        <h4>项目、标签与协作</h4>
        ${fieldHtml("所属项目", `<select id="detailProject"><option value="">未分组</option>${(state.projects || []).map((project) => `<option value="${project.id}" ${project.id === task.projectId ? "selected" : ""}>${api.escapeHtml(project.name)}</option>`).join("")}</select>`)}
        ${fieldHtml("标签，用逗号分隔", `<input id="detailTags" value="${api.escapeHtml((task.tags || []).join("，"))}">`)}
        <div class="field"><label>协作人</label>
          <div class="collab-list" id="detailCollaborators">
            ${api.getActiveMembers().map((member) => `
              <label class="checklist-row"><input type="checkbox" value="${member.id}" ${(task.collaboratorIds || []).includes(member.id) ? "checked" : ""}> ${api.escapeHtml(member.name)}</label>
            `).join("")}
          </div>
        </div>
        <label class="checklist-row"><input type="checkbox" id="detailBlocked" ${task.blocked ? "checked" : ""}> 标记为阻塞</label>
        <label class="checklist-row"><input type="checkbox" id="detailRisk" ${task.risk ? "checked" : ""}> 标记为风险</label>
        ${fieldHtml("重复", `<select id="detailRepeat"><option value="none">不重复</option><option value="daily">每天</option><option value="weekly">每周</option><option value="monthly">每月</option></select>`)}
      </div>
      <div class="detail-section">
        <h4>前置任务</h4>
        ${waiting ? `<p class="section-note">前置任务还没完成，当前显示为等待。</p>` : ""}
        ${predecessors}
        <div class="chip-row">
          <select id="detailPredecessorSelect"><option value="">选择前置任务</option>${predecessorOptions}</select>
          <button class="ghost-button compact-button" type="button" id="detailAddPredecessor">添加</button>
        </div>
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
    const returnToReminders = () => {
      drawer.hidden = true;
      if (window.DWMDock) window.DWMDock.open("reminders");
    };
    document.getElementById("closeTaskDetail").onclick = returnToReminders;
    document.getElementById("backToReminders").onclick = returnToReminders;
    document.getElementById("detailSaveButton").onclick = saveTaskDetail;
    document.getElementById("detailEditButton").onclick = () => api.openEditTaskDialog(task.id);
    document.getElementById("detailCopyButton").onclick = () => copyTask(task.id);
    document.getElementById("detailArchiveButton").onclick = () => toggleArchive(task.id);
    document.getElementById("detailAddChecklist").onclick = addChecklistItem;
    document.getElementById("detailAddComment").onclick = addComment;
    document.getElementById("detailAddLink").onclick = addLink;
    document.getElementById("detailAddPredecessor").onclick = addPredecessor;
    drawer.querySelectorAll("[data-remove-pred]").forEach((button) => {
      button.onclick = () => removePredecessor(button.dataset.removePred);
    });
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
    return taskById(detailTaskId);
  }

  function selectedCollaborators() {
    return Array.from(document.querySelectorAll("#detailCollaborators input:checked")).map((input) => input.value);
  }

  function captureDetailDraft(task) {
    if (!task || !document.getElementById("detailDescription")) return;
    task.description = document.getElementById("detailDescription").value.trim();
    task.projectId = document.getElementById("detailProject").value;
    task.tags = document.getElementById("detailTags").value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
    task.collaboratorIds = selectedCollaborators();
    task.blocked = document.getElementById("detailBlocked").checked;
    task.risk = document.getElementById("detailRisk").checked;
    task.repeat = document.getElementById("detailRepeat").value;
  }

  async function saveTaskDetail() {
    const task = currentDetailTask();
    if (!task) return;
    const nextMember = document.getElementById("detailMember").value;
    const nextStart = document.getElementById("detailStart").value;
    const nextDue = document.getElementById("detailDue").value;
    const nextStatus = document.getElementById("detailStatus").value;
    const nextProgress = document.getElementById("detailProgress").value;
    if (!nextStart || !nextDue || nextStart > nextDue) {
      api.showToast("预计完成时间不能早于开始时间");
      return;
    }
    if (task.due !== nextDue) {
      const confirmed = await api.showConfirmDialog("确认修改截止日期？", "将把“" + task.title + "”的截止日期从 " + task.due + " 改为 " + nextDue + "。", "确认改期", false);
      if (!confirmed) return;
      api.logTaskActivity(task, "改期：" + task.due + " → " + nextDue);
    }
    captureDetailDraft(task);
    const statusChanged = task.status !== nextStatus && api.getEffectiveTaskStatus(task) !== nextStatus;
    task.memberId = nextMember;
    task.start = nextStart;
    task.due = nextDue;
    task.progress = Math.max(0, Math.min(100, Number(nextProgress) || 0));
    task.updatedAt = api.TODAY;
    api.logTaskActivity(task, "更新了任务详情");
    api.saveState();
    if (statusChanged) {
      api.updateTaskField(task.id, "status", nextStatus === "delayed" ? "delayed" : nextStatus);
    } else {
      api.render();
    }
    openTaskDetail(task.id);
    api.showToast("任务详情已保存");
  }

  function addPredecessor() {
    const task = currentDetailTask();
    const predecessorId = document.getElementById("detailPredecessorSelect").value;
    if (!task || !predecessorId) return;
    if (wouldCreateCycle(task.id, predecessorId)) {
      api.showToast("不能添加会形成循环的前置任务");
      return;
    }
    captureDetailDraft(task);
    task.predecessorIds = task.predecessorIds || [];
    if (!task.predecessorIds.includes(predecessorId)) {
      task.predecessorIds.push(predecessorId);
      api.logTaskActivity(task, "添加前置任务：" + ((taskById(predecessorId) || {}).title || predecessorId));
    }
    api.saveState();
    api.render();
    openTaskDetail(task.id);
  }

  function removePredecessor(predecessorId) {
    const task = currentDetailTask();
    if (!task) return;
    captureDetailDraft(task);
    task.predecessorIds = (task.predecessorIds || []).filter((id) => id !== predecessorId);
    api.logTaskActivity(task, "移除前置任务");
    api.saveState();
    api.render();
    openTaskDetail(task.id);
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
    const task = taskById(taskId);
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
    const task = taskById(taskId);
    if (!task) return;
    task.archived = !task.archived;
    api.logTaskActivity(task, task.archived ? "归档任务" : "取消归档");
    api.saveState();
    api.render();
    if (!task.archived) openTaskDetail(task.id);
    else {
      document.getElementById("taskDetailDrawer").hidden = true;
      if (window.DWMDock) window.DWMDock.open("reminders");
    }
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

  function ensureBatchBar() {
    let bar = document.getElementById("taskBatchBar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "taskBatchBar";
    bar.className = "batch-bar";
    bar.hidden = true;
    const tools = document.getElementById("taskTools");
    if (tools && tools.parentNode) tools.parentNode.insertBefore(bar, tools.nextSibling);
    return bar;
  }

  function renderBatchBar() {
    const bar = ensureBatchBar();
    if (!selectedTaskIds.size) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    bar.hidden = false;
    bar.innerHTML = `
      <span>已选 ${selectedTaskIds.size} 项</span>
      <button class="ghost-button compact-button" type="button" id="batchDoingButton">标为进行中</button>
      <button class="ghost-button compact-button" type="button" id="batchDoneButton">标为已完成</button>
      <label>转派
        <select id="batchMemberSelect">${api.getActiveMembers().map((member) => `<option value="${member.id}">${api.escapeHtml(member.name)}</option>`).join("")}</select>
      </label>
      <button class="ghost-button compact-button" type="button" id="batchReassignButton">批量转派</button>
      <label>改期
        <input id="batchDueInput" type="date" value="${api.TODAY}">
      </label>
      <button class="ghost-button compact-button" type="button" id="batchDueButton">批量改期</button>
      <button class="ghost-button compact-button" type="button" id="batchArchiveButton">批量归档</button>
    `;
    document.getElementById("batchDoingButton").onclick = () => batchUpdate("doing");
    document.getElementById("batchDoneButton").onclick = () => batchUpdate("done");
    document.getElementById("batchArchiveButton").onclick = batchArchive;
    document.getElementById("batchReassignButton").onclick = batchReassign;
    document.getElementById("batchDueButton").onclick = batchReschedule;
  }

  let moreToolsOpen = false;
  let columnToggleOpen = false;

  function renderTaskTools() {
    const tools = document.getElementById("taskTools");
    if (!tools) return;
    const currentMore = tools.querySelector(".more-tools");
    const currentCols = tools.querySelector(".column-toggle");
    if (currentMore) moreToolsOpen = currentMore.open;
    if (currentCols) columnToggleOpen = currentCols.open;
    tools.innerHTML = `
      <details class="more-tools"${moreToolsOpen ? " open" : ""}>
        <summary>更多</summary>
        <div class="more-tools-body">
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
          <details class="column-toggle"${columnToggleOpen ? " open" : ""}><summary>列显示</summary>
            <label><input type="checkbox" data-col="priority" ${columnVisible("priority") ? "checked" : ""}> 优先级</label>
            <label><input type="checkbox" data-col="start" ${columnVisible("start") ? "checked" : ""}> 开始</label>
            <label><input type="checkbox" data-col="completedAt" ${columnVisible("completedAt") ? "checked" : ""}> 完成日期</label>
            <label><input type="checkbox" data-col="progress" ${columnVisible("progress") ? "checked" : ""}> 进度</label>
          </details>
          <button class="ghost-button compact-button" type="button" id="exportCsvButton">导出 CSV</button>
          <button class="ghost-button compact-button" type="button" id="exportXlsxButton">导出 Excel</button>
          <button class="ghost-button compact-button" type="button" id="importCsvButton">导入 CSV / Excel</button>
          <input id="importCsvInput" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
        </div>
      </details>
      <div class="saved-filter-row" id="savedFilterRow"></div>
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
    document.getElementById("exportXlsxButton").onclick = exportXlsx;
    document.getElementById("importCsvButton").onclick = () => document.getElementById("importCsvInput").click();
    document.getElementById("importCsvInput").onchange = importTasksFile;
    const savedRow = document.getElementById("savedFilterRow");
    savedRow.innerHTML = (state.savedFilters || []).map((item) => `<button class="filter-chip" type="button" data-saved-filter="${item.id}">${api.escapeHtml(item.name)}</button>`).join("");
    savedRow.querySelectorAll("[data-saved-filter]").forEach((button) => {
      button.onclick = () => applySavedFilter(button.dataset.savedFilter);
    });
    bindBatchChecks();
    renderBatchBar();
  }

  function bindBatchChecks() {
    const checks = Array.from(document.querySelectorAll("#taskTableWrap .batch-check"));
    checks.forEach((check) => {
      check.checked = selectedTaskIds.has(check.dataset.batchId);
      check.addEventListener("click", (event) => event.stopPropagation());
      check.addEventListener("change", () => {
        if (check.checked) selectedTaskIds.add(check.dataset.batchId);
        else selectedTaskIds.delete(check.dataset.batchId);
        syncSelectAllState();
        renderBatchBar();
      });
    });
    const selectAll = document.getElementById("selectAllTasks");
    if (selectAll) {
      selectAll.addEventListener("click", (event) => event.stopPropagation());
      selectAll.addEventListener("change", () => {
        checks.forEach((check) => {
          check.checked = selectAll.checked;
          if (selectAll.checked) selectedTaskIds.add(check.dataset.batchId);
          else selectedTaskIds.delete(check.dataset.batchId);
        });
        renderBatchBar();
      });
    }
    syncSelectAllState();
  }

  function syncSelectAllState() {
    const selectAll = document.getElementById("selectAllTasks");
    const checks = Array.from(document.querySelectorAll("#taskTableWrap .batch-check"));
    if (!selectAll) return;
    selectAll.checked = checks.length > 0 && checks.every((check) => check.checked);
    selectAll.indeterminate = checks.some((check) => check.checked) && !selectAll.checked;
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
    const ids = Array.from(selectedTaskIds);
    selectedTaskIds.clear();
    ids.forEach((taskId) => api.updateTaskField(taskId, "status", status));
    api.showToast("已更新所选任务状态");
  }

  function batchArchive() {
    if (!selectedTaskIds.size) {
      api.showToast("请先勾选任务");
      return;
    }
    selectedTaskIds.forEach((taskId) => {
      const task = taskById(taskId);
      if (task) task.archived = true;
    });
    selectedTaskIds.clear();
    api.saveState();
    api.render();
    api.showToast("已归档所选任务");
  }

  function batchReassign() {
    if (!selectedTaskIds.size) {
      api.showToast("请先勾选任务");
      return;
    }
    const memberId = document.getElementById("batchMemberSelect").value;
    const ids = Array.from(selectedTaskIds);
    selectedTaskIds.clear();
    ids.forEach((taskId) => api.updateTaskField(taskId, "memberId", memberId));
    api.showToast("已转派所选任务");
  }

  async function batchReschedule() {
    if (!selectedTaskIds.size) {
      api.showToast("请先勾选任务");
      return;
    }
    const nextDue = document.getElementById("batchDueInput").value;
    if (!nextDue) {
      api.showToast("请选择新的截止日期");
      return;
    }
    const confirmed = await api.showConfirmDialog("确认批量改期？", "将把已选 " + selectedTaskIds.size + " 项任务的截止日期改为 " + nextDue + "。", "确认改期", false);
    if (!confirmed) return;
    const ids = Array.from(selectedTaskIds);
    selectedTaskIds.clear();
    ids.forEach((taskId) => {
      const task = taskById(taskId);
      if (!task) return;
      const oldDue = task.due;
      if (task.start && nextDue < task.start) task.start = nextDue;
      api.updateTaskField(taskId, "due", nextDue);
      const latest = taskById(taskId);
      if (latest) api.logTaskActivity(latest, "批量改期：" + oldDue + " → " + nextDue);
    });
    api.saveState();
    api.render();
    api.showToast("已改期所选任务");
  }

  const EXPORT_HEADERS = ["任务", "员工", "项目", "优先级", "状态", "开始", "截止", "完成日期", "进度", "标签", "描述", "协作人", "阻塞", "风险", "前置任务"];

  function exportRows() {
    const rows = [EXPORT_HEADERS.slice()];
    api.getVisibleTasks().forEach((task) => {
      rows.push([
        task.title,
        memberName(task.memberId),
        projectName(task.projectId),
        api.priorityMeta[task.priority].label,
        api.statusMeta[api.getEffectiveTaskStatus(task)].label,
        task.start || "",
        task.due || "",
        task.completedAt || "",
        String(task.progress || 0),
        (task.tags || []).join("|"),
        task.description || "",
        (task.collaboratorIds || []).map(memberName).join("|"),
        task.blocked ? "是" : "否",
        task.risk ? "是" : "否",
        predecessorTitles(task).join("|")
      ]);
    });
    return rows;
  }

  function downloadBlob(blob, filename) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function exportCsv() {
    const csv = exportRows().map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), "任务清单-" + api.TODAY.replace(/-/g, "") + ".csv");
    api.showToast("CSV 已导出");
  }

  function exportXlsx() {
    if (!window.XLSXLite) {
      api.showToast("Excel 导出组件未加载");
      return;
    }
    downloadBlob(window.XLSXLite.writeXlsx(exportRows(), "任务清单"), "任务清单-" + api.TODAY.replace(/-/g, "") + ".xlsx");
    api.showToast("Excel 已导出");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const source = String(text || "").replace(/^\ufeff/, "");
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (quoted) {
        if (ch === '"' && source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (ch !== "\r") cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((item) => item.some((value) => String(value).trim()));
  }

  function headerIndex(headers, names) {
    return headers.findIndex((header) => names.includes(String(header || "").trim()));
  }

  function priorityFromLabel(label) {
    const text = String(label || "").trim();
    const found = Object.keys(api.priorityMeta).find((key) => key === text || api.priorityMeta[key].label === text);
    return found || "medium";
  }

  function statusFromLabel(label) {
    const text = String(label || "").trim();
    const found = Object.keys(api.statusMeta).find((key) => key === text || api.statusMeta[key].label === text);
    return found || "todo";
  }

  async function importRows(rows) {
    if (!rows.length || rows.length < 2) {
      api.showToast("文件里没有可导入的任务");
      return;
    }
    const confirmed = await api.showConfirmDialog("导入任务？", "将按表格内容新增任务，不会删除现有数据。", "开始导入", false);
    if (!confirmed) return;
    const headers = rows[0].map((item) => String(item || "").trim());
    const hasHeader = headers.includes("任务") || headers.includes("员工");
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const idx = {
      title: hasHeader ? headerIndex(headers, ["任务"]) : 0,
      member: hasHeader ? headerIndex(headers, ["员工"]) : 1,
      project: hasHeader ? headerIndex(headers, ["项目"]) : 2,
      priority: hasHeader ? headerIndex(headers, ["优先级"]) : 3,
      status: hasHeader ? headerIndex(headers, ["状态"]) : 4,
      start: hasHeader ? headerIndex(headers, ["开始"]) : 5,
      due: hasHeader ? headerIndex(headers, ["截止"]) : 6,
      completedAt: hasHeader ? headerIndex(headers, ["完成日期"]) : -1,
      progress: hasHeader ? headerIndex(headers, ["进度"]) : 7,
      tags: hasHeader ? headerIndex(headers, ["标签"]) : 8,
      description: hasHeader ? headerIndex(headers, ["描述"]) : 9,
      collaborators: hasHeader ? headerIndex(headers, ["协作人"]) : 10,
      blocked: hasHeader ? headerIndex(headers, ["阻塞"]) : 11,
      risk: hasHeader ? headerIndex(headers, ["风险"]) : 12,
      predecessors: hasHeader ? headerIndex(headers, ["前置任务"]) : 13
    };
    const created = [];
    dataRows.forEach((values, index) => {
      const title = String(values[idx.title] || "").trim();
      const member = state.members.find((item) => item.name === String(values[idx.member] || "").trim()) || api.getActiveMembers()[0];
      if (!title || !member) return;
      const start = String(values[idx.start] || api.TODAY).trim() || api.TODAY;
      const due = String(values[idx.due] || start).trim() || start;
      const projectLabel = String(values[idx.project] || "").trim();
      const project = (state.projects || []).find((item) => item.name === projectLabel);
      const status = statusFromLabel(values[idx.status]);
      const task = api.normalizeTaskRecord({
        id: "t" + Date.now() + index,
        memberId: member.id,
        title,
        start,
        due,
        priority: priorityFromLabel(values[idx.priority]),
        status,
        progress: Number(values[idx.progress] || 0),
        description: String(values[idx.description] || ""),
        tags: String(values[idx.tags] || "").split("|").map((item) => item.trim()).filter(Boolean),
        projectId: project ? project.id : "",
        collaboratorIds: String(values[idx.collaborators] || "").split("|").map((name) => {
          const found = state.members.find((item) => item.name === name.trim());
          return found ? found.id : "";
        }).filter(Boolean),
        blocked: ["是", "true", "1", "阻塞"].includes(String(values[idx.blocked] || "").trim()),
        risk: ["是", "true", "1", "风险"].includes(String(values[idx.risk] || "").trim()),
        createdAt: api.TODAY,
        updatedAt: api.TODAY,
        checkNote: "",
        completedAt: status === "done" ? (String(values[idx.completedAt] || "").trim() || api.TODAY) : ""
      });
      task._predecessorTitles = String(values[idx.predecessors] || "").split("|").map((item) => item.trim()).filter(Boolean);
      state.tasks.unshift(task);
      created.push(task);
    });
    created.forEach((task) => {
      task.predecessorIds = (task._predecessorTitles || []).map((title) => {
        const found = state.tasks.find((item) => item.title === title && item.id !== task.id);
        return found ? found.id : "";
      }).filter((id) => id && !wouldCreateCycle(task.id, id));
      delete task._predecessorTitles;
    });
    api.saveState();
    api.render();
    api.showToast("已导入 " + created.length + " 项任务");
  }

  function importTasksFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const isXlsx = /\.xlsx$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (isXlsx) {
          if (!window.XLSXLite) throw new Error("Excel 组件未加载");
          const rows = await window.XLSXLite.readXlsx(reader.result);
          await importRows(rows);
        } else {
          await importRows(parseCsv(String(reader.result || "")));
        }
      } catch (error) {
        api.showToast(error.message || "导入失败");
      }
      event.target.value = "";
    };
    if (isXlsx) reader.readAsArrayBuffer(file);
    else reader.readAsText(file, "utf-8");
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
            <strong>${api.isTaskWaiting(task) ? "等待 · " : ""}${api.escapeHtml(task.title)}</strong>
            <div class="kanban-meta">
              <span class="priority-pill ${api.priorityMeta[task.priority].className}">${api.priorityMeta[task.priority].label}</span>
              <span>${Number(task.progress || 0)}%</span>
              ${task.blocked ? `<span class="status-pill status-delayed">阻塞</span>` : ""}
              ${task.risk ? `<span class="status-pill status-todo">风险</span>` : ""}
            </div>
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
      col.addEventListener("drop", async (event) => {
        event.preventDefault();
        const taskId = event.dataTransfer.getData("text/plain");
        const task = taskById(taskId);
        const status = col.dataset.boardStatus;
        if (!task) return;
        const overdue = task.status !== "done" && task.due < api.TODAY;
        if (overdue && status !== "done" && status !== "delayed") {
          const confirmed = await api.showConfirmDialog(
            "这项任务已延期",
            "“" + task.title + "”原截止日期是 " + task.due + "。要改到今天 " + api.TODAY + " 并移到“" + (status === "doing" ? "进行中" : "待开始") + "”吗？确认后会留下改期记录。",
            "确认改期并移动",
            false
          );
          if (!confirmed) {
            api.render();
            return;
          }
          const oldDue = task.due;
          task.due = api.TODAY;
          api.logTaskActivity(task, "改期：" + oldDue + " → " + api.TODAY + "（看板拖动）");
        }
        api.updateTaskField(taskId, "status", status === "delayed" ? "delayed" : status);
      });
    });
  }

  function addDays(dateText, days) {
    const date = new Date(dateText + "T00:00:00");
    date.setDate(date.getDate() + days);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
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
    const tickStep = totalDays > 28 ? 7 : totalDays > 14 ? 2 : 1;
    const ticks = [];
    for (let i = 0; i < totalDays; i += tickStep) ticks.push({ offset: i, label: addDays(min, i).slice(5) });
    const todayOffset = Math.round((new Date(api.TODAY + "T00:00:00") - startDate) / 86400000);
    const todayLeft = todayOffset >= 0 && todayOffset < totalDays ? (todayOffset / totalDays * 100) : null;
    const groupKey = (task) => {
      if (state.listGroup === "member") return memberName(task.memberId);
      if (state.listGroup === "project") return projectName(task.projectId);
      if (state.listGroup === "status") return api.statusMeta[api.getEffectiveTaskStatus(task)].label;
      return "";
    };
    const groupedMap = new Map();
    tasks.forEach((task) => {
      const key = groupKey(task);
      if (!groupedMap.has(key)) groupedMap.set(key, []);
      groupedMap.get(key).push(task);
    });
    const grouped = Array.from(groupedMap.entries()).map(([key, groupTasks]) => ({ key, tasks: groupTasks }));
    const rows = grouped.map((group) => {
      const head = group.key ? `<div class="gantt-group">${api.escapeHtml(group.key)} · ${group.tasks.length}</div>` : "";
      const body = group.tasks.map((task) => {
        const start = api.normalizeTaskDates(task).start || task.due;
        const offset = Math.max(0, Math.round((new Date(start + "T00:00:00") - startDate) / 86400000));
        const span = Math.max(1, Math.round((new Date(task.due + "T00:00:00") - new Date(start + "T00:00:00")) / 86400000) + 1);
        const left = offset / totalDays * 100;
        const width = span / totalDays * 100;
        const status = api.getEffectiveTaskStatus(task);
        return `<div class="gantt-row" data-task-id="${task.id}">
          <div class="gantt-label">
            <button class="task-title-button" type="button">${api.isTaskWaiting(task) ? "等待 · " : ""}${api.escapeHtml(task.title)}</button>
            <span>${api.escapeHtml(memberName(task.memberId))} · ${start} 至 ${task.due}</span>
          </div>
          <div class="gantt-track">
            ${todayLeft == null ? "" : `<i class="gantt-today" style="left:${todayLeft}%"></i>`}
            <div class="gantt-bar ${status === "delayed" ? "is-delayed" : status === "done" ? "is-done" : ""}" style="left:${left}%;width:${width}%;" title="${start} 至 ${task.due}"></div>
          </div>
        </div>`;
      }).join("");
      return head + body;
    }).join("");
    wrap.innerHTML = `<div class="gantt-wrap">
      <div class="gantt-row gantt-head">
        <div class="gantt-label">任务 / 负责人</div>
        <div class="gantt-scale">${ticks.map((tick) => `<span style="left:${tick.offset / totalDays * 100}%">${tick.label}</span>`).join("")}${todayLeft == null ? "" : `<b class="gantt-today-label" style="left:${todayLeft}%">今天</b>`}</div>
      </div>
      ${rows}
    </div>`;
    wrap.querySelectorAll(".gantt-row[data-task-id]").forEach((row) => {
      row.addEventListener("click", () => openTaskDetail(row.dataset.taskId));
    });
  }

  function columnVisible(name) {
    return !Array.isArray(state.visibleColumns) || state.visibleColumns.includes(name);
  }

  function applyColumnVisibility() {
    const map = { priority: 4, start: 5, completedAt: 7, progress: 8 };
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
      const task = taskById(row.dataset.taskId);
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
      header.innerHTML = `<td colspan="10" style="background:#f8fafc;font-weight:700;">${api.escapeHtml(key)} · ${groupRows.length}</td>`;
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
        button.onclick = () => openTemplateDialog(button.dataset.useTemplate);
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
    const task = taskById(state.selectedTaskId);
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

  function ensureTemplateDialog() {
    let backdrop = document.getElementById("templateUseBackdrop");
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.id = "templateUseBackdrop";
    backdrop.className = "modal-backdrop hidden";
    backdrop.style.zIndex = "10000";
    backdrop.innerHTML = `
      <section class="task-dialog" role="dialog" aria-modal="true">
        <div class="task-dialog-head">
          <div><h3>使用模板新建任务</h3><p class="section-note">先选择负责人和截止日期。</p></div>
          <button class="dialog-close" type="button" id="closeTemplateDialog">×</button>
        </div>
        <div class="field"><label for="templateMemberSelect">负责人</label><select id="templateMemberSelect"></select></div>
        <div class="field"><label for="templateDueInput">截止日期</label><input id="templateDueInput" type="date"></div>
        <div class="button-row">
          <button class="primary-button" type="button" id="confirmTemplateButton">创建任务</button>
        </div>
      </section>
    `;
    document.body.appendChild(backdrop);
    document.getElementById("closeTemplateDialog").onclick = () => backdrop.classList.add("hidden");
    return backdrop;
  }

  function openTemplateDialog(templateId) {
    const template = (state.taskTemplates || []).find((item) => item.id === templateId);
    const members = api.getActiveMembers();
    if (!template || !members.length) {
      api.showToast("请先添加可用员工");
      return;
    }
    const backdrop = ensureTemplateDialog();
    const select = document.getElementById("templateMemberSelect");
    select.innerHTML = members.map((member) => `<option value="${member.id}">${api.escapeHtml(member.name)}</option>`).join("");
    document.getElementById("templateDueInput").value = api.TODAY;
    backdrop.classList.remove("hidden");
    document.getElementById("confirmTemplateButton").onclick = () => {
      createTaskFromTemplate(template, select.value, document.getElementById("templateDueInput").value || api.TODAY);
      backdrop.classList.add("hidden");
    };
  }

  function createTaskFromTemplate(template, memberId, due) {
    const task = api.normalizeTaskRecord({
      id: "t" + Date.now(),
      memberId,
      title: template.title,
      description: template.description || "",
      start: due < api.TODAY ? due : api.TODAY,
      due,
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
    });
    if (task.due < task.start) task.start = task.due;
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

  function dockHost() {
    return document.getElementById("sideDockBody") || document.body;
  }

  function ensurePanels() {
    const host = dockHost();
    if (!document.getElementById("globalSearchPanel")) {
      const panel = document.createElement("div");
      panel.id = "globalSearchPanel";
      panel.className = "search-panel";
      panel.hidden = true;
      panel.innerHTML = `<input id="globalSearchInput" placeholder="搜索任务、员工、项目、事件"><div id="globalSearchResults"></div>`;
      host.appendChild(panel);
      document.getElementById("globalSearchInput").addEventListener("input", renderGlobalSearch);
    } else if (host !== document.body && document.getElementById("globalSearchPanel").parentElement !== host) {
      host.appendChild(document.getElementById("globalSearchPanel"));
    }
    if (!document.getElementById("reminderPanel")) {
      const panel = document.createElement("div");
      panel.id = "reminderPanel";
      panel.className = "reminder-panel";
      panel.hidden = true;
      host.appendChild(panel);
    } else if (host !== document.body && document.getElementById("reminderPanel").parentElement !== host) {
      host.appendChild(document.getElementById("reminderPanel"));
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
        if (button.dataset.hitType === "task") openTaskDetail(button.dataset.hitId);
        else document.getElementById("globalSearchPanel").hidden = true;
        if (button.dataset.hitType === "event" && window.showEventDetail) window.showEventDetail(button.dataset.hitId);
        if (button.dataset.hitType === "project") {
          state.activeProjectFilter = button.dataset.hitId;
          api.saveState();
          api.render();
        }
      };
    });
  }

  let reminderFilter = "all";
  let reminderGroupBy = "urgency";
  const reminderCollapsed = {};

  function dayDiff(fromDate, toDate) {
    return Math.round((new Date(toDate + "T00:00:00") - new Date(fromDate + "T00:00:00")) / 86400000);
  }

  function reminderTone(task) {
    if (api.getEffectiveTaskStatus(task) === "delayed") return "delayed";
    if (api.normalizeTaskDates(task).due === api.TODAY && task.status !== "done") return "today";
    if (task.blocked || task.risk) return "risk";
    return "today";
  }

  function reminderBadges(task) {
    const badges = [];
    const due = api.normalizeTaskDates(task).due;
    if (api.getEffectiveTaskStatus(task) === "delayed") {
      badges.push(`<span class="reminder-badge is-delayed">延期 ${Math.max(1, dayDiff(due, api.TODAY))} 天</span>`);
    } else if (due === api.TODAY && task.status !== "done") {
      badges.push(`<span class="reminder-badge is-today">今天到期</span>`);
    }
    if (task.blocked) badges.push(`<span class="reminder-badge is-risk">阻塞</span>`);
    if (task.risk) badges.push(`<span class="reminder-badge is-risk">风险</span>`);
    if (api.isTaskWaiting(task)) badges.push(`<span class="reminder-badge is-wait">等待</span>`);
    return badges.join("");
  }

  function reminderTaskCard(task) {
    const due = api.normalizeTaskDates(task).due;
    const tone = reminderTone(task);
    return `
      <button class="reminder-item reminder-card is-${tone}" type="button" data-task-id="${task.id}">
        <span class="reminder-card-body">
          <span class="reminder-card-top">
            <strong class="reminder-card-title">${api.escapeHtml(task.title)}</strong>
            <span class="reminder-badges">${reminderBadges(task)}</span>
          </span>
          <span class="reminder-card-meta">
            <span class="reminder-owner">${api.escapeHtml(memberName(task.memberId))}</span>
            <span class="reminder-date">${api.escapeHtml(due)}</span>
            <span class="reminder-progress">${Number(task.progress || 0)}%</span>
          </span>
        </span>
      </button>
    `;
  }

  function reminderEventCard(ev) {
    const owners = (ev.memberIds || []).map((id) => memberName(id)).filter(Boolean).join("、") || "未指定";
    return `
      <button class="reminder-item reminder-card is-event" type="button" data-event-id="${ev.id}">
        <span class="reminder-card-body">
          <span class="reminder-card-top">
            <strong class="reminder-card-title">${api.escapeHtml(ev.title)}</strong>
            <span class="reminder-badges"><span class="reminder-badge is-event">今日事件</span></span>
          </span>
          <span class="reminder-card-meta">
            <span class="reminder-owner">${api.escapeHtml(owners)}</span>
            <span class="reminder-date">${api.escapeHtml(ev.date)}${ev.startTime ? " " + api.escapeHtml(ev.startTime) : ""}</span>
          </span>
        </span>
      </button>
    `;
  }

  function reminderGroupHtml(key, title, tone, itemsHtml, count) {
    const collapsed = Boolean(reminderCollapsed[key]);
    return `
      <section class="reminder-group is-${tone}${collapsed ? " is-collapsed" : ""}" data-reminder-group="${api.escapeHtml(key)}">
        <button class="reminder-group-head" type="button" data-toggle-group="${api.escapeHtml(key)}" aria-expanded="${collapsed ? "false" : "true"}">
          <span class="reminder-group-dot"></span>
          <strong>${api.escapeHtml(title)}</strong>
          <span class="reminder-count">${count}</span>
          <span class="reminder-fold">${collapsed ? "展开" : "收起"}</span>
        </button>
        <div class="reminder-group-body"${collapsed ? " hidden" : ""}>${itemsHtml}</div>
      </section>
    `;
  }

  function renderReminderCenter() {
    const panel = document.getElementById("reminderPanel");
    if (!panel) return;
    const dueToday = liveTasks().filter((task) => api.normalizeTaskDates(task).due === api.TODAY && task.status !== "done");
    const delayed = liveTasks().filter((task) => api.getEffectiveTaskStatus(task) === "delayed");
    const blocked = liveTasks().filter((task) => task.status !== "done" && (task.blocked || task.risk));
    const events = state.events.filter((ev) => ev.status === "active" && ev.date === api.TODAY);
    const taskPool = [];
    const seen = new Set();
    delayed.concat(dueToday, blocked).forEach((task) => {
      if (seen.has(task.id)) return;
      seen.add(task.id);
      taskPool.push(task);
    });
    const filteredTasks = taskPool.filter((task) => {
      if (reminderFilter === "delayed") return api.getEffectiveTaskStatus(task) === "delayed";
      if (reminderFilter === "today") return api.normalizeTaskDates(task).due === api.TODAY && task.status !== "done";
      if (reminderFilter === "risk") return Boolean(task.blocked || task.risk);
      if (reminderFilter === "event") return false;
      return true;
    });
    const filteredEvents = reminderFilter === "all" || reminderFilter === "event" ? events : [];
    const stats = [
      ["delayed", "已延期", delayed.length],
      ["today", "今天到期", dueToday.length],
      ["risk", "阻塞风险", blocked.length],
      ["event", "今日事件", events.length]
    ];

    let groupsHtml = "";
    if (reminderGroupBy === "member") {
      const groups = new Map();
      filteredTasks.forEach((task) => {
        const key = memberName(task.memberId);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(task);
      });
      groupsHtml = Array.from(groups.entries()).map(([name, tasks]) => (
        reminderGroupHtml("member-" + name, name, "member", tasks.map(reminderTaskCard).join(""), tasks.length)
      )).join("");
      if (filteredEvents.length) {
        groupsHtml += reminderGroupHtml("events", "今日事件", "event", filteredEvents.map(reminderEventCard).join(""), filteredEvents.length);
      }
    } else {
      const urgency = [
        ["delayed", "已延期", "delayed", filteredTasks.filter((task) => api.getEffectiveTaskStatus(task) === "delayed")],
        ["today", "今天到期", "today", filteredTasks.filter((task) => api.getEffectiveTaskStatus(task) !== "delayed" && api.normalizeTaskDates(task).due === api.TODAY)],
        ["risk", "阻塞或风险", "risk", filteredTasks.filter((task) => api.getEffectiveTaskStatus(task) !== "delayed" && api.normalizeTaskDates(task).due !== api.TODAY && (task.blocked || task.risk))]
      ];
      groupsHtml = urgency
        .filter(([, , , tasks]) => tasks.length)
        .map(([key, title, tone, tasks]) => reminderGroupHtml(key, title, tone, tasks.map(reminderTaskCard).join(""), tasks.length))
        .join("");
      if (filteredEvents.length) {
        groupsHtml += reminderGroupHtml("events", "今日事件", "event", filteredEvents.map(reminderEventCard).join(""), filteredEvents.length);
      }
    }

    panel.innerHTML = `
      <div class="reminder-head">
        <h3>提醒中心</h3>
        <div class="reminder-group-toggle" role="group" aria-label="提醒分组方式">
          <button type="button" data-reminder-group-by="urgency" class="${reminderGroupBy === "urgency" ? "active" : ""}">按紧急度</button>
          <button type="button" data-reminder-group-by="member" class="${reminderGroupBy === "member" ? "active" : ""}">按员工</button>
        </div>
      </div>
      <div class="reminder-stats">
        ${stats.map(([key, label, count]) => `
          <button class="reminder-stat is-${key}${reminderFilter === key ? " active" : ""}" type="button" data-reminder-filter="${key}">
            <span>${label}</span>
            <strong>${count}</strong>
          </button>
        `).join("")}
      </div>
      ${reminderFilter !== "all" ? `<button class="reminder-clear" type="button" data-reminder-filter="all">查看全部提醒</button>` : ""}
      <div class="reminder-groups">
        ${groupsHtml || `<p class="section-note">当前分类下没有提醒。</p>`}
      </div>
    `;
    panel.querySelectorAll("[data-reminder-filter]").forEach((button) => {
      button.onclick = () => {
        const next = button.dataset.reminderFilter;
        reminderFilter = reminderFilter === next ? "all" : next;
        renderReminderCenter();
      };
    });
    panel.querySelectorAll("[data-reminder-group-by]").forEach((button) => {
      button.onclick = () => {
        reminderGroupBy = button.dataset.reminderGroupBy;
        renderReminderCenter();
      };
    });
    panel.querySelectorAll("[data-toggle-group]").forEach((button) => {
      button.onclick = () => {
        const key = button.dataset.toggleGroup;
        reminderCollapsed[key] = !reminderCollapsed[key];
        renderReminderCenter();
      };
    });
    panel.querySelectorAll("[data-task-id]").forEach((button) => {
      button.onclick = () => { openTaskDetail(button.dataset.taskId); };
    });
    panel.querySelectorAll("[data-event-id]").forEach((button) => {
      button.onclick = () => {
        if (window.showEventDetail) window.showEventDetail(button.dataset.eventId);
      };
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
      if (window.DWMDock) window.DWMDock.open("search");
      const panel = document.getElementById("globalSearchPanel");
      panel.hidden = false;
      document.getElementById("globalSearchInput").focus();
      renderGlobalSearch();
    });
    document.getElementById("reminderCenterButton").addEventListener("click", () => {
      ensurePanels();
      if (window.DWMDock) window.DWMDock.open("reminders");
      const panel = document.getElementById("reminderPanel");
      panel.hidden = false;
      renderReminderCenter();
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
    const shell = document.getElementById("shell");
    const dockCollapsed = shell && shell.classList.contains("panel-collapsed");
    if (detailTaskId && document.getElementById("taskDetailDrawer") && !document.getElementById("taskDetailDrawer").hidden && !dockCollapsed) {
      openTaskDetail(detailTaskId);
    } else if (shell && shell.dataset.dockMode === "reminders") {
      renderReminderCenter();
    }
  }

  window.DWMFeatures = { openTaskDetail, afterRender, renderReminderCenter };
  window.showEventDetail = window.showEventDetail;
  ensurePanels();
  bindChrome();
  const shell = document.getElementById("shell");
  if (window.DWMDock && shell && !shell.classList.contains("panel-collapsed")) {
    window.DWMDock.setMode(shell.dataset.dockMode || "reminders");
  }
  afterRender();
})();
