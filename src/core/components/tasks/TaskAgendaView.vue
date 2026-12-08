<template>
  <div class="tk-agendaview">
    <div v-if="!agendaGroups.length" class="tk-ag-none-all">{{ $t('app.noTasks') }}</div>
    <section v-for="g in agendaGroups" :key="g.kind + ':' + g.key"
             class="tk-ag" :data-key="g.key"
             :class="['is-' + g.kind, { 'is-collapsed': ctx.agendaCollapsed[g.kind], 'drop-target': g.kind === 'day' && ctx.dragOverKey === g.key }]"
             @dragover.prevent="g.kind === 'day' ? ctx.onDragOver(g.key, $event) : null"
             @drop.prevent="g.kind === 'day' ? ctx.onDrop(g.key) : null">
      <!-- 所选日期分组不再显示日期信息（日期已在顶栏），只有「已延期」分组保留可折叠标签 -->
      <button v-if="g.kind !== 'day'" type="button" class="tk-ag-side clickable"
              :aria-expanded="!ctx.agendaCollapsed[g.kind]" @click="ctx.toggleAgendaGroup(g.kind)">
        <i class="la la-angle-right tk-ag-lico" :class="{ 'is-open': !ctx.agendaCollapsed[g.kind] }" aria-hidden="true"></i>
        <span class="tk-ag-label" :class="{ 'is-overdue': g.kind === 'overdue' }">{{ g.label }}</span>
        <span v-if="g.kind === 'overdue'" class="tk-ag-count" :aria-label="overdueTotal + ' ' + g.label">{{ overdueTotal }}</span>
      </button>
      <!-- 任务列表：折叠/展开带简单高度动画 -->
      <transition name="tk-ag-fold"
                  @before-enter="foldBeforeEnter" @enter="foldEnter" @after-enter="foldAfterEnter"
                  @before-leave="foldBeforeLeave" @leave="foldLeave" @after-leave="foldAfterLeave">
        <div class="tk-ag-main" :class="{ 'has-postpone': g.kind === 'overdue' }" v-show="!ctx.agendaCollapsed[g.kind]">
          <div v-if="!g.tasks.length" class="tk-ag-none">{{ $t('app.dayEmpty') }}</div>
          <div v-for="t in g.tasks" :key="t.guid" class="tk-ag-row"
               :class="{ done: t.completed || t.cancelled, dragging: ctx.dragGuid === t.guid }"
               draggable="true"
               @dragstart="ctx.onDragStart(t, $event)" @dragend="ctx.onDragEnd" @click="ctx.onTaskClick(t, $event)"
               @contextmenu.prevent="ctx.openCtx(t, $event)">
            <span class="tk-ag-axis">
              <i class="tk-ag-dot" :class="[t.cancelled ? 'la la-minus-circle' : (t.completed ? 'la la-check-circle' : 'la la-circle-o'), { done: t.completed || t.cancelled, cancel: t.cancelled }]"
                 @click.stop.prevent="ctx.toggle(t)" :title="(t.completed || t.cancelled) ? $t('app.markUndone') : $t('app.markDone')"></i>
            </span>
            <div class="tk-ag-card" :style="ctx.agendaCard(t)">
              <span class="tk-ag-sum" :class="{ done: t.completed || t.cancelled, cancel: t.cancelled }" v-html="ctx.richSummaryNoTags(t)" @click="ctx.onRichClick"></span>
              <span v-if="t.scheduledAt" class="tk-sched" v-tooltip="scheduledText(t)">{{ scheduledText(t) }}</span>
              <!-- 时间/全天文案：从左侧列移到任务卡片右侧；逾期任务的「日期\n时间」在此折成一行 -->
              <span class="tk-ag-time">{{ ctx.agendaWhen(t, g.kind) }}</span>
              <!-- 跨日期任务右侧小字：显示开始-结束日期区间（如 10/2-10/7） -->
              <span v-if="ctx.spanRange(t)" class="tk-ag-range">{{ ctx.spanRange(t) }}</span>
            </div>
          </div>
        </div>
      </transition>
      <button v-if="g.kind === 'day'" class="tk-add tk-ag-add" type="button" @click.stop="ctx.openNew(g.key)" v-tooltip="$t('app.addDayTask')"><i class="la la-plus-circle"></i></button>
      <button v-if="g.kind === 'overdue' && !ctx.agendaCollapsed[g.kind]" class="tk-ag-postpone" type="button"
              v-tooltip="$t('app.postponeAllTip')" @click.stop="ctx.openPostpone(g.tasks)">{{ $t('app.postponeAllBtn') }}</button>
    </section>
  </div>
</template>

<script>
// 日程视图：已延期（置顶） + 小日历所选日期（单个分组）。
// 只读父级共享状态/方法（通过 ctx），自身只持有分组计算。
import { scheduledText } from '../../composables/tasks-logic.js';

const pad = (n) => (n < 10 ? '0' + n : '' + n);
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

export default {
  name: 'TaskAgendaView',
  props: {
    ctx: { type: Object, required: true },
    plugin: { type: Object, default: null }
  },
  methods: {
    // ⏳ 计划日期徽标文本（issue #13，仅展示）
    scheduledText(t) { return scheduledText(t); },
    // 折叠/展开动画：用实际内容高度过渡，结束后还原为 auto，避免长列表被固定高度裁切。
    // has-postpone 的 padding-top 也一起过渡，收起时才能真正归零。
    foldBeforeEnter(el) {
      el.dataset.foldPad = getComputedStyle(el).paddingTop;
      el.style.boxSizing = 'border-box';
      el.style.height = '0';
      el.style.paddingTop = '0';
      el.style.opacity = '0';
    },
    foldEnter(el) {
      el.style.paddingTop = el.dataset.foldPad || '';
      el.style.height = el.scrollHeight + 'px';
      el.style.opacity = '1';
    },
    foldAfterEnter(el) {
      el.style.height = '';
      el.style.paddingTop = '';
      el.style.opacity = '';
      el.style.boxSizing = '';
      delete el.dataset.foldPad;
    },
    foldBeforeLeave(el) {
      el.dataset.foldPad = getComputedStyle(el).paddingTop;
      el.style.boxSizing = 'border-box';
      el.style.height = el.scrollHeight + 'px';
      el.style.opacity = '1';
    },
    foldLeave(el) {
      void el.offsetHeight;
      el.style.height = '0';
      el.style.paddingTop = '0';
      el.style.opacity = '0';
    },
    foldAfterLeave(el) {
      el.style.height = '';
      el.style.paddingTop = '';
      el.style.opacity = '';
      el.style.boxSizing = '';
      delete el.dataset.foldPad;
    }
  },
  computed: {
    // 全部逾期任务数：只按截止日 < 今天、未完成/未取消统计；
    // 与分组列表不同，这里不排除已归入所选日期的跨天任务。
    overdueTotal() {
      const today0 = this.ctx.today0Ms;
      let n = 0;
      for (const t of this.ctx.tasks) {
        if (!t.dueAt || t.completed || t.cancelled) continue;
        const end0 = new Date(t.dueAt).setHours(0, 0, 0, 0);
        if (!Number.isNaN(end0) && end0 < today0) n++;
      }
      return n;
    },
    // 右侧分组：已延期（置顶，可折叠/一键顺延） + 小日历所选日期（始终显示）。
    // 所选日期的任务一律进「所选日期」组；已延期组排除该日任务，避免点开没任务或重复显示。
    agendaGroups() {
      const ctx = this.ctx;
      const key = ctx.agendaActiveKey;
      const k0 = new Date(key + 'T00:00:00').getTime();
      const today0 = ctx.today0Ms;
      const overdue = [];
      const selected = [];
      for (const t of ctx.tasks) {
        if (!t.dueAt) continue;
        const sKey = (t.startAt && t.startAt !== t.dueAt) ? ymd(new Date(t.startAt)) : null;
        const eKey = ymd(new Date(t.dueAt));
        const isSpan = !!sKey && sKey < eKey; // 真正跨天（开始日早于结束日）
        const start0 = isSpan ? new Date(t.startAt).setHours(0, 0, 0, 0) : new Date(t.dueAt).setHours(0, 0, 0, 0);
        const end0 = new Date(t.dueAt).setHours(0, 0, 0, 0);
        const inSelected = isSpan ? (k0 >= start0 && k0 <= end0) : (eKey === key);
        if (inSelected) { selected.push(t); continue; }
        if (end0 < today0 && !t.completed && !t.cancelled) overdue.push(t);
      }
      const out = [];
      if (overdue.length) out.push({ kind: 'overdue', key: 'overdue', label: this.$t('app.overdue'), tasks: overdue.sort(ctx.agendaSort) });
      out.push({
        kind: 'day', key,
        tasks: ctx.visibleTasks(selected).slice().sort(ctx.agendaSort)
      });
      return out;
    }
  }
};
</script>

<!-- 非 scoped：日程视图类名 tk- 前缀限定，随 tasks-shared.css 一并全局可用 -->
<style>
/* ===== 日程视图：按日期顺序的纵向议程 ===== */
/* container-type 让内部日期随「面板宽度」响应（与左侧 .tk-ag-nav 的 @container 一致），
   而不是随浏览器主窗口（@media 视口）变化 */
.tk-agendaview { flex: 1 1 auto; min-height: 0; overflow: auto; position: relative; padding-right: 4px; max-width: 800px; margin: 0 auto; container-type: inline-size; }
.tk-ag-none-all { color: var(--ink-soft); padding: 40px; text-align: center; }
/* 分组：左侧日期/标签列 + 右侧任务列表（列表整体居中） */
.tk-ag { position: relative; display: flex; align-items: flex-start; gap: 16px; padding: 10px 0 4px; margin-bottom: 12px; }
.tk-ag.drop-target { border-radius: 12px; box-shadow: 0 0 0 1px var(--gold) inset; }
/* 已过期分组与所选日期分组之间的虚线分割 */
.tk-ag.is-overdue + .tk-ag.is-day { border-top: 1px dashed var(--line); padding-top: 12px; }
/* 「已延期」分组的可折叠标签按钮（所选日期分组不再有日期头） */
.tk-ag-side {
  position: sticky; top: 8px; align-self: flex-start; flex: none; width: 112px;
  display: flex; align-items: center; justify-content: flex-start; gap: 7px; padding: 12px 0 12px 10px;
  margin: 0; border: 0 !important; background: transparent !important;
  box-shadow: none !important; font: inherit; text-align: left;
  appearance: none; -webkit-appearance: none; cursor: pointer;
}

/* 分组标签（已延期）：箭头与文字等高，展开时向下 */
.tk-ag-lico {
  flex: none; width: 18px; height: 18px; display: inline-flex;
  align-items: center; justify-content: center;
  font-size: 16px; line-height: 1; color: var(--ink-soft);
  transition: transform .15s ease;
}
.tk-ag-lico.is-open { transform: rotate(90deg); }
.tk-ag-label { font-size: 13px; font-weight: 700; line-height: 18px; color: var(--ink-soft); }
.tk-ag-label.is-overdue { color: var(--c-cancel); }
/* 全部逾期任务数：标题后的红色圆角徽标 */
.tk-ag-count {
  flex: none; min-width: 18px; height: 18px; box-sizing: border-box;
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0 5px; border-radius: 9px; background: rgba(224, 88, 79, .14);
  color: var(--c-cancel); font-size: 11px; font-weight: 700;
  line-height: 1; font-variant-numeric: tabular-nums;
}
/* 右侧列表：紧贴日期向右铺开（不再整体居中，解决偏右问题） */
.tk-ag-main { position: relative; flex: 1 1 auto; min-width: 0; margin: 0; display: flex; flex-direction: column; }
/* 已过期分组展开后，任务列表顶部下挪，避开右上角绝对定位的「顺延」按钮 */
.tk-ag-main.has-postpone { padding-top: 26px; }
/* 折叠/展开：高度 + 上内边距 + 透明度过渡，结束后由 JS 还原为 auto */
.tk-ag-fold-enter-active, .tk-ag-fold-leave-active {
  transition: height .18s ease, padding-top .18s ease, opacity .18s ease;
  overflow: hidden;
}
/* 加号按钮定位：每日段右上角（外观与显示逻辑统一走全局 .tk-add / .task-app .tk-ag:hover .tk-ag-add） */
.tk-ag-add { position: absolute; top: 4px; right: 0; }
/* 已过期分组：右上角「顺延」按钮（一键把该组已过期任务延期到今天）；样式对齐列表视图 .tk-postpone-link */
.tk-ag-postpone {
  position: absolute; top: 4px; right: 0;
  margin-left: auto; border: none !important; background: rgba(224, 88, 79, .12);
  font: inherit; font-size: 12px; font-weight: 600; color: var(--c-cancel) !important;
  padding: 2px 8px; border-radius: 7px; cursor: pointer;
  box-shadow: none !important; transition: background .15s ease;
}
.tk-ag-postpone:hover { background: rgba(224, 88, 79, .22); }
.tk-ag-none { color: var(--ink-soft); font-size: 12px; padding: 4px 2px 2px; }
.tk-ag-row { display: grid; grid-template-columns: 22px minmax(0, 1fr); align-items: stretch; cursor: pointer; }
/* 时间/全天文案：放在任务卡片右侧，靠右对齐；逾期任务的「日期\n时间」按空格折成一行 */
.tk-ag-time { flex: none; margin-left: auto; text-align: right; font-size: 12px; color: var(--ink-soft); font-variant-numeric: tabular-nums; white-space: nowrap; line-height: 1.3; }
/* 圆点列：不画任务之间的连接线，只保留可点击的完成状态圆点 */
.tk-ag-axis { display: flex; align-items: center; justify-content: center; }
.tk-ag-dot { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: var(--panel); font-size: 20px; line-height: 1; color: var(--ink-soft); cursor: pointer; transition: color .15s ease, transform .12s ease; }
.tk-ag-dot:hover { color: var(--gold); }
.tk-ag-dot:active { transform: scale(.9); }
.tk-ag-dot.done { color: var(--c-done); }
.tk-ag-dot.cancel { color: var(--c-cancel); }
.tk-ag-card { display: flex; align-items: center; gap: 8px; margin: 10px 20px; padding: 20px 10px; border-radius: 10px; border-left: 3px solid var(--ag-bar, var(--line)); min-width: 0; transition: filter .15s ease; }
.tk-ag-card:hover { filter: brightness(.97); }
.tk-ag-sum { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
/* 跨日期任务的日期区间（如 10/2-10/7）：紧跟时间右侧，字体/字号/颜色与时间一致 */
.tk-ag-range { flex: none; padding-left: 8px; font-size: 12px; color: var(--ink-soft); font-variant-numeric: tabular-nums; white-space: nowrap; line-height: 1.3; }
.tk-ag-sum.cancel { text-decoration: line-through; }
/* 已完成 / 已取消：整块卡片（含彩色背景）统一降透明（--done-* 令牌）；
   摘要文字不再单独降透明（原先嵌套叠加 .6*.55 反而过淡），时间已移入卡片但沿用同一令牌 */
.tk-ag-row.done .tk-ag-card { opacity: var(--done-opacity); }
.tk-ag-row.done .tk-ag-time { opacity: var(--done-opacity); }
.tk-ag-row.dragging { opacity: .5; }
/* 视图变窄时：日期信息移到任务列表上方，让列表占满整宽。
   改用 @container（面板宽度）而非 @media（主窗口），使其与左侧日期导航行为一致 */
@container (max-width: 720px) {
  .tk-ag { flex-direction: column; gap: 4px; }
  .tk-ag-side { position: relative; top: 0; align-self: stretch; width: auto; padding: 4px 0 6px; }
  .tk-ag-main { width: 100%; }
}
/* 极窄（≤480px）：进一步收紧任务项之间的间距 */
@container (max-width: 480px) {
  .tk-ag { padding: 6px 0 2px; margin-bottom: 8px; }
  .tk-ag-card { margin: 3px 8px; padding: 10px 8px; }
}
</style>
