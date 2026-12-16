<template>
  <div class="tk-agendaview">
    <div v-if="!dayGroups.length" class="tk-ag-none-all">{{ $t('app.noTasks') }}</div>
    <section v-for="g in dayGroups" :key="g.key"
             :ref="el => setDayRef(g.key, el)"
             class="tk-ag is-day" :data-key="g.key"
             :class="{ 'is-collapsed': ctx.agendaCollapsed.day, 'drop-target': ctx.dragOverKey === g.key, sel: g.key === ctx.agendaActiveKey }"
             @dragover.prevent="ctx.onDragOver(g.key, $event)"
             @drop.prevent="ctx.onDrop(g.key, $event)">
      <!-- 宽屏按周展示时，每日任务上方的日期分隔（含农历月日与节日/节气） -->
      <div v-if="g.showHead" class="tk-ag-dayhead">
        {{ g.label }}<span v-if="g.key === ctx.todayKey" class="tk-today-dot">{{ $t('app.todayMark') }}</span>
      </div>
      <!-- 日期分组任务列表：折叠/展开带简单高度动画 -->
      <transition name="tk-ag-fold"
                  @before-enter="foldBeforeEnter" @enter="foldEnter" @after-enter="foldAfterEnter"
                  @before-leave="foldBeforeLeave" @leave="foldLeave" @after-leave="foldAfterLeave">
        <div class="tk-ag-main" v-show="!ctx.agendaCollapsed.day">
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
              <span class="tk-ag-time">{{ ctx.agendaWhen(t, 'day') }}</span>
              <span v-if="ctx.spanRange(t)" class="tk-ag-range">{{ ctx.spanRange(t) }}</span>
            </div>
          </div>
        </div>
      </transition>
    </section>
  </div>
</template>

<script>
// 日程视图：已延期（置顶） + 小日历所选日期（单个分组）。
// 只读父级共享状态/方法（通过 ctx），自身只持有分组计算。
import { scheduledText, weekdayLong } from '../../composables/tasks-logic.js';

const pad = (n) => (n < 10 ? '0' + n : '' + n);
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function weekStartOf(date, ws) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() - ws + 7) % 7));
  return d;
}

export default {
  name: 'TaskAgendaView',
  props: {
    ctx: { type: Object, required: true },
    plugin: { type: Object, default: null }
  },
  emits: ['update:overdue-tasks'],
  data() { return { dayEls: {} }; },
  mounted() { this.$nextTick(this.scrollToSelectedDay); },
  watch: {
    'ctx.agendaActiveKey'() { this.$nextTick(this.scrollToSelectedDay); },
    // 逾期任务只供给顶栏入口与父级内嵌待办池，不再在议程列表里占位
    overdueTasks: {
      immediate: true,
      handler(tasks) { this.$emit('update:overdue-tasks', tasks); }
    }
  },
  methods: {
    // ⏳ 计划日期徽标文本（issue #13，仅展示）
    scheduledText(t) { return scheduledText(t); },
    setDayRef(key, el) {
      if (el) this.dayEls[key] = el;
      else delete this.dayEls[key];
    },
    // 保持周内自然顺序（周一 → 周日），只把视口定位到所选日期那一组。
    scrollToSelectedDay() {
      const root = this.$el;
      const el = root && this.dayEls[this.ctx.agendaActiveKey];
      if (!root || !el) return;
      const top = Math.max(0, el.offsetTop);
      if (typeof root.scrollTo === 'function') root.scrollTo({ top, behavior: 'smooth' });
      else root.scrollTop = top;
    },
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
    // 议程列表只渲染日期分组；逾期组仅作为顶栏入口与页面内嵌待办池的数据源
    dayGroups() { return this.agendaGroups.filter((g) => g.kind === 'day'); },
    overdueTasks() {
      const g = this.agendaGroups.find((item) => item.kind === 'overdue');
      return g ? g.tasks : [];
    },
    // 全部分组：已延期（数据源） + 日期分组。
    // 按所选日期所在周拆成 7 天，每天带日期/农历/节日头；宽窄屏口径一致。
    // 跨日期任务会在其覆盖的每一天各出现一次；落在本周内的任务不再进已延期组。
    agendaGroups() {
      const ctx = this.ctx;
      const key = ctx.agendaActiveKey;
      const today0 = ctx.today0Ms;
      // 宽窄屏都按所选日期所在周列出任务；窄屏只是日历压成一周，列表口径保持一致。
      const weekView = true;
      let dayKeys = [key];
      if (weekView) {
        const ws = typeof ctx.agendaWeekStart === 'number' ? ctx.agendaWeekStart : 1;
        const start = weekStartOf(new Date(key + 'T00:00:00'), ws);
        dayKeys = [];
        for (let i = 0; i < 7; i++) {
          const d = new Date(start.getTime());
          d.setDate(d.getDate() + i);
          dayKeys.push(ymd(d));
        }
      }
      const daySet = new Set(dayKeys);
      const byDay = new Map(dayKeys.map((k) => [k, []]));
      const overdue = [];
      for (const t of ctx.tasks) {
        if (!t.dueAt) continue;
        const sKey = (t.startAt && t.startAt !== t.dueAt) ? ymd(new Date(t.startAt)) : null;
        const eKey = ymd(new Date(t.dueAt));
        const isSpan = !!sKey && sKey < eKey; // 真正跨天（开始日早于结束日）
        const start0 = isSpan ? new Date(t.startAt).setHours(0, 0, 0, 0) : new Date(t.dueAt).setHours(0, 0, 0, 0);
        const end0 = new Date(t.dueAt).setHours(0, 0, 0, 0);
        let inRange = false;
        if (isSpan) {
          const cur = new Date(start0);
          while (cur.getTime() <= end0) {
            const k = ymd(cur);
            if (daySet.has(k)) { byDay.get(k).push(t); inRange = true; }
            cur.setDate(cur.getDate() + 1);
          }
        } else if (daySet.has(eKey)) {
          byDay.get(eKey).push(t);
          inRange = true;
        }
        if (!inRange && end0 < today0 && !t.completed && !t.cancelled) overdue.push(t);
      }
      const out = [];
      if (overdue.length) out.push({ kind: 'overdue', key: 'overdue', label: this.$t('app.overdue'), tasks: overdue.sort(ctx.agendaSort) });
      for (const k of dayKeys) {
        const tasks = ctx.visibleTasks(byDay.get(k) || []).slice().sort(ctx.agendaSort);
        if (weekView && !tasks.length) continue; // 空日不占一截，只显示有任务的日期
        const g = { kind: 'day', key: k, tasks };
        if (weekView) {
          const d = new Date(k + 'T00:00:00');
          const lunar = [ctx.lunarMonthDayText(d), ctx.lunarTagText(d)].filter(Boolean).join(' ');
          g.showHead = true;
          g.label = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + weekdayLong(d) + (lunar ? ' ' + lunar : '');
        }
        out.push(g);
      }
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
.tk-agendaview { flex: 1 1 auto; min-height: 0; overflow: auto; position: relative; padding-right: 4px; padding-bottom: 100px; max-width: 800px; margin: 0 auto; container-type: inline-size; }
.tk-ag-none-all { color: var(--ink-soft); padding: 40px; text-align: center; }
/* 分组：左侧日期/标签列 + 右侧任务列表（列表整体居中） */
.tk-ag { position: relative; display: flex; align-items: flex-start; gap: 16px; padding: 10px 0 4px; margin-bottom: 12px; }
/* 日期分组改为纵向堆叠：日期头在待办上方，不再与列表左右并排 */
.tk-ag.is-day { display: block; }
.tk-ag.is-day .tk-ag-main { width: 100%; }
.tk-ag.drop-target { border-radius: 12px; box-shadow: 0 0 0 1px var(--gold) inset; }
/* 宽屏按周展示：每日任务上方的日期分隔头 */
.tk-ag-dayhead { padding: 6px 8px; margin-bottom: 4px; border-radius: 8px; background: var(--panel); font-size: 13px; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }
/* 今日分组徽标与日期文案的间距（外观见共享 .tk-today-dot） */
.tk-ag-dayhead .tk-today-dot { margin-left: 6px; }
.tk-ag.is-day.sel .tk-ag-dayhead { color: var(--gold); }
/* 右侧列表：紧贴日期向右铺开（不再整体居中，解决偏右问题） */
.tk-ag-main { position: relative; flex: 1 1 auto; min-width: 0; margin: 0; display: flex; flex-direction: column; }
/* 折叠/展开：高度 + 上内边距 + 透明度过渡，结束后由 JS 还原为 auto */
.tk-ag-fold-enter-active, .tk-ag-fold-leave-active {
  transition: height .18s ease, padding-top .18s ease, opacity .18s ease;
  overflow: hidden;
}
.tk-ag-none { color: var(--ink-soft); font-size: 12px; padding: 4px 2px 2px; }
.tk-ag-row { display: grid; grid-template-columns: 22px minmax(0, 1fr); align-items: stretch; cursor: pointer; }
/* 时间/全天文案：放在任务卡片右侧，靠右对齐 */
.tk-ag-time { flex: none; margin-left: auto; text-align: right; font-size: 12px; color: var(--ink-soft); font-variant-numeric: tabular-nums; white-space: nowrap; line-height: 1.3; }
/* 圆点列：不画任务之间的连接线，只保留可点击的完成状态圆点 */
.tk-ag-axis { display: flex; align-items: center; justify-content: center; }
.tk-ag-dot { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: var(--panel); font-size: 20px; line-height: 1; color: var(--ink-soft); cursor: pointer; transition: color .15s ease, transform .12s ease; }
.tk-ag-dot:hover { color: var(--gold); }
.tk-ag-dot:active { transform: scale(.9); }
.tk-ag-dot.done { color: var(--c-done); }
.tk-ag-dot.cancel { color: var(--c-cancel); }
.tk-ag-card { display: flex; align-items: center; gap: 8px; margin: 3px 8px; padding: 10px 8px; border-radius: 10px; border-left: 3px solid var(--ag-bar, var(--line)); min-width: 0; transition: filter .15s ease; }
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
  .tk-ag-main { width: 100%; }
}
/* 极窄（≤480px）：进一步收紧任务项之间的间距 */
@container (max-width: 480px) {
  .tk-ag { padding: 6px 0 2px; margin-bottom: 8px; }
  .tk-ag-dayhead { padding: 4px 6px; font-size: 12px; }
}

body.is-phone .tk-agendaview { padding-bottom: 136px; }
</style>
