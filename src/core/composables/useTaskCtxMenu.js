import { Menu } from 'obsidian';
import { Tasks } from './useTasks.js';

/* ============================================================
   任务块右键菜单：使用 Obsidian 原生 Menu（主题一致 + 自带定位/关闭/键盘导航）。
   日 / 周 / 月 / 日程 / 清单 五个视图共用同一套逻辑，整个应用同一时刻只可能有一个菜单。
   各视图只需在任务块上 @contextmenu.prevent="openCtxMenu(t, e, opts)"。
   ============================================================ */

// 外部注入的钩子（由 TasksApp 在 created 时设置一次）
let _i18n = (k) => k;
let _openTask = async () => {};
let _openEdit = async () => {};   // 编辑任务钩子（由 TasksApp 封装打开 TaskEditorModal）
let _reportError = () => {};
let _deleteTask = async () => {};   // 删除任务钩子（由 TasksApp 封装确认弹窗 + API + 重载）

export function setCtxI18n(fn) { _i18n = fn; }
export function setCtxOpenTask(fn) { _openTask = fn; }
export function setCtxEdit(fn) { _openEdit = fn; }
export function setCtxError(fn) { _reportError = fn; }
export function setCtxDelete(fn) { _deleteTask = fn; }

// 任务状态归一：todo（未完成）/ done（已完成）/ cancelled（已取消）
export function statusOf(t) {
  if (!t) return 'todo';
  if (t.cancelled) return 'cancelled';
  if (t.completed) return 'done';
  return 'todo';
}

// Obsidian 内置图标（Lucide），与原生菜单外观一致
const ICONS = {
  edit: 'pencil',
  done: 'circle-check',
  todo: 'rotate-ccw',
  cancelled: 'ban',
  delete: 'trash-2',
  openFile: 'external-link'
};

// 菜单可选项：跳过任务当前状态，仅给出可切换到的另两种状态（固定顺序：未完成 → 完成 → 取消）
function statusOpts(t) {
  const s = statusOf(t);
  return [
    { status: 'todo', label: _i18n('app.ctxMarkTodo'), icon: ICONS.todo },
    { status: 'done', label: _i18n('app.ctxMarkDone'), icon: ICONS.done },
    { status: 'cancelled', label: _i18n('app.ctxMarkCancel'), icon: ICONS.cancelled }
  ].filter((o) => o.status !== s);
}

// 应用所选状态：写文件 + 就地更新本地字段（任务对象是各视图 this.tasks 的同一引用，
// 直接改 t.completed / t.cancelled 即可触发重排与重渲染），并回调视图做额外同步。
async function applyCtxStatus(t, opt, afterApply) {
  if (!t || statusOf(t) === opt.status) return;
  try {
    await Tasks.setChecklistStatus(t.guid, opt.status);
    t.completed = opt.status === 'done';
    t.cancelled = opt.status === 'cancelled';
    t.completedAt = t.completed ? (t.completedAt || Date.now()) : null;
    t.cancelledAt = t.cancelled ? (t.cancelledAt || Date.now()) : null;
    if (afterApply) afterApply(t);
  } catch (e) {
    _reportError((_i18n('app.opFail')) + ((e && e.message) || e));
  }
}

// 「删除任务」：交给宿主（TasksApp）做「确认弹窗 + API 删除 + 视图重载」，
// 再回调发起视图（如清单视图重载分组）做本地数据同步
async function deleteCtxTask(t, afterDelete) {
  if (!t) return;
  try {
    await _deleteTask(t);
    if (afterDelete) afterDelete(t.guid);
  } catch (e) {
    _reportError((_i18n('app.opFail')) + ((e && e.message) || e));
  }
}

// 在光标处打开 Obsidian 原生菜单（阻止浏览器原生菜单由调用处的 .prevent 负责）。
// 菜单的关闭（点外部 / Esc / 键盘选择）全部由 Obsidian 接管，无需手动监听。
export function openCtxMenu(task, e, opts = {}) {
  if (!task) return;
  const afterApply = (opts && opts.onAfterApply) || null;
  const afterDelete = (opts && opts.onAfterDelete) || null;
  const menu = new Menu();

  menu.addItem((item) => {
    item.setTitle(_i18n('app.ctxEdit'))
      .setIcon(ICONS.edit)
      .onClick(() => _openEdit(task));
  });
  menu.addSeparator();

  for (const opt of statusOpts(task)) {
    menu.addItem((item) => {
      item.setTitle(opt.label).setIcon(opt.icon)
        .onClick(() => applyCtxStatus(task, opt, afterApply));
    });
  }
  menu.addSeparator();

  menu.addItem((item) => {
    item.setTitle(_i18n('app.ctxDeleteTask'))
      .setIcon(ICONS.delete)
      .setWarning(true)   // 危险项：标题 + 图标变红（跟随主题 .is-warning）
      .onClick(() => deleteCtxTask(task, afterDelete));
  });
  menu.addSeparator();

  menu.addItem((item) => {
    item.setTitle(_i18n('app.ctxOpenFile'))
      .setIcon(ICONS.openFile)
      .onClick(() => _openTask(task));
  });

  menu.showAtMouseEvent(e);
}
