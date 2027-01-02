<template>
  <div class="tk-year-wrap">
    <div ref="root" class="tk-yearview" @click="closePop">
    <div class="tk-year-grid" :class="{ 'is-lunar': showLunar, 'is-compact': rowH > 0 && rowH < 44 }" :style="gridStyle">
      <!-- 列头：按星期循环（一、二、三…），到当年最长月份最后一天所在星期为止 -->
      <div class="tk-year-head">
        <div class="tk-year-corner">{{ $t('app.navYear', { y: year }) }}</div>
        <div v-for="(h, i) in dayHeaders" :key="'h' + i" class="tk-year-dh" :class="{ weekend: h.weekend }">{{ h.label }}</div>
      </div>
      <!-- 每月一行：月初按星期留空，每个日期格落在对应星期列下 -->
      <div v-for="row in rows" :key="row.m" class="tk-year-row">
        <div class="tk-year-mh" role="button" tabindex="0" v-tooltip="$t('app.viewMonth')"
             @click.stop="gotoMonth(row.m)" @keydown.enter.prevent="gotoMonth(row.m)"
             @keydown.space.prevent="gotoMonth(row.m)">{{ row.label }}</div>
        <div v-for="(c, i) in row.cells" :key="row.m + '-' + (i + 1)" class="tk-year-cell"
             :data-day="c ? c.day : ''"
             :class="{ blank: !c, weekend: dayHeaders[i].weekend, today: c && c.today, 'drop-target': c && ctx.dragOverKey === c.day, sel: c && c.day === activeDay }"
             @click.stop="c && openPop(c, $event)"
             @dragover.prevent="c && onDragOver(c.day, $event)"
             @dragleave="c && onCellDragLeave(c.day)"
             @drop.prevent="c && onDrop(c.day, $event)">
          <template v-if="c">
            <div class="tk-year-cell-top">
              <span class="tk-year-num">{{ c.d }}</span>
              <span v-if="c.holiday" class="tk-year-hb" :class="c.holiday.rest ? 'is-rest' : 'is-work'"
                    v-tooltip="c.holiday.name">{{ c.holiday.rest ? $t('app.rest') : $t('app.work') }}</span>
            </div>
            <div v-if="showLunar" class="tk-year-lunar" :class="{ 'is-fest': !!c.tag }">{{ c.tag || c.lunar }}</div>
            <span v-if="c.total > 0" class="tk-year-cnt" v-tooltip="dayCountTip(c)">{{ cellCountText(c) }}</span>
          </template>
        </div>
      </div>
    </div>

    <!-- 原位待办小窗：锚定在点击的日期格旁，支持勾选、编辑、新增与拖到其他日期改期 -->
    <div v-if="activeDay" ref="pop" class="tk-year-pop" :style="popStyle"
         @click.stop @dragover.prevent @drop.prevent>
      <div class="tk-year-pop-head">
        <div class="tk-year-pop-title">
          <span class="tk-year-pop-date">{{ popDateLabel }}</span>
          <span v-if="popMeta" class="tk-year-pop-meta">{{ popMeta }}</span>
          <span v-if="popHoliday" class="tk-year-hb" :class="popHoliday.rest ? 'is-rest' : 'is-work'"
                v-tooltip="popHoliday.name">{{ popHoliday.rest ? $t('app.rest') : $t('app.work') }}</span>
        </div>
        <div class="tk-year-pop-acts">
          <button class="tk-year-pop-btn" type="button" v-tooltip="$t('app.addDayTask')" @click.stop="ctx.openNew(activeDay)">
            <i class="la la-plus"></i>
          </button>
          <button class="tk-year-pop-btn" type="button" v-tooltip="$t('app.close')" @click.stop="closePop">
            <i class="la la-times"></i>
          </button>
        </div>
      </div>
      <div class="tk-year-pop-body">
        <div v-if="!popTasks.length" class="tk-year-pop-empty">{{ $t('app.noTodos') }}</div>
        <div v-for="t in popTasks" :key="t.guid" class="tk-year-pop-task"
             :class="{ done: t.completed || t.cancelled, dragging: ctx.dragGuid === t.guid }"
             :style="ctx.itemColor(t)" :draggable="true"
             @dragstart="onPopTaskDragStart(t, $event)" @dragend="onPopTaskDragEnd"
             @click.stop="ctx.onTaskClick(t, $event)" @contextmenu.prevent="ctx.openCtx(t, $event)">
          <i class="tk-check" :class="[{ done: t.completed || t.cancelled }, ctx.statusIcon(t)]"
             @click.stop.prevent="ctx.toggle(t)"></i>
          <div class="tk-year-pop-main">
            <div class="tk-year-pop-title-row">
              <span class="tk-year-pop-sum" v-html="ctx.richSummaryNoTags(t)" @click="ctx.onRichClick"></span>
              <span v-for="tag in t.tags || []" :key="tag" class="tk-inline-tag" :style="tagChipStyle(tag)">#{{ tag }}</span>
            </div>
            <span v-if="popTaskMeta(t)" class="tk-year-pop-info">{{ popTaskMeta(t) }}</span>
          </div>
        </div>
      </div>
    </div>
    </div>
    <!-- 右侧待办池：与月/周视图共用，可拖入年视图日期排期，也可把弹窗任务拖回清除日期 -->
    <todo-side-panel :open="ctx.todoPanelOpen" :tasks="ctx.tasks" :checklists="ctx.checklists"
                     :drag-guid="ctx.dragGuid" :drag-task="ctx.dragTask" @toggle-panel="ctx.closeTodoPanel"
                     @open-task="ctx.onTaskClick" @drag-start="ctx.onDragStart" @drag-end="ctx.onDragEnd"
                     @rich-click="ctx.onRichClick" @saved="ctx.onSaved" @error="ctx.setError" />
  </div>
</template>

<script>
// 年视图：12 行（每月一行），列头按星期循环、列数取当年最长月份最后一天所在星期，
// 每月 1 号按星期偏移落位，日期格与星期列严格对齐；格内展示休/班、农历/节气节日与任务数。
// 点击日期格在原位弹出小窗，展示并交互当日待办（可勾选、编辑、新建、拖到其他日期改期）。
// 共享数据与写回方法全部来自父级 ctx（TasksApp），本组件只负责网格计算与浮层定位。
import TodoSidePanel from '../TodoSidePanel.vue';
import { todayKey, weekdayLong, getWeekStart, timeText, spanDateText, tagChipStyle } from '../../composables/tasks-logic.js';

const FALLBACK_MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const FALLBACK_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export default {
  name: 'TaskYearView',
  components: { TodoSidePanel },
  props: {
    ctx: { type: Object, required: true },
    plugin: { type: Object, default: null }
  },
  data() {
    return {
      // 当前弹出小窗的日期键（YYYY-MM-DD）；空串表示未弹出
      activeDay: '',
      // 小窗相对 .tk-yearview 的定位坐标；隐藏态由 computed popStyle 统一接管
      popPos: { left: '-9999px', top: '0px' },
      // 拖拽期间隐藏原位弹窗（配合 DOM 同步操作，避免原生拖拽期间 Vue 更新被推迟）
      popHidden: false,
      // 按面板可用高度动态计算的每月行高（0 表示尚未测量，走 CSS 回退值）
      rowH: 0
    };
  },
  computed: {
    // 列数驱动网格列模板，行高驱动 12 个月行撑满面板高度
    gridStyle() {
      return Object.assign({ '--year-cols': this.cols }, this.rowH > 0 ? { '--year-row-h': this.rowH + 'px' } : {});
    },
    // 隐藏态用 display:none：不占渲染与命中区域，下方日期格可直接接收拖放
    popStyle() {
      return this.popHidden ? { display: 'none' } : this.popPos;
    },
    year() { return this.ctx.year; },
    hideDone() { return !!this.ctx.hideDone; },
    showLunar() { return this.plugin && this.plugin.settings && this.plugin.settings.showLunar !== false; },
    monthLabels() {
      const arr = this.$t('app.monthsShort', { returnObjects: true });
      return Array.isArray(arr) && arr.length === 12 ? arr : FALLBACK_MONTHS;
    },
    // 12 个月各自的天数与月初星期偏移（仅在年份 / 周起始日变化时重算）
    monthSpans() {
      const y = this.year;
      const ws = getWeekStart();
      return Array.from({ length: 12 }, (_, m) => ({
        m: m + 1,
        dim: new Date(y, m + 1, 0).getDate(),
        offset: (new Date(y, m, 1).getDay() - ws + 7) % 7
      }));
    },
    // 列数 = 各月「月初星期偏移 + 当月天数」的最大值：最后一列正好是当年最长月份最后一天的星期
    cols() { return Math.max(...this.monthSpans.map((s) => s.offset + s.dim)); },
    // 列头星期标签：app.weekdaysShort 以周一开头，按 weekStart 旋转后循环到 cols 列
    dayHeaders() {
      const arr = this.$t('app.weekdaysShort', { returnObjects: true });
      const base = Array.isArray(arr) && arr.length === 7 ? arr : FALLBACK_WEEKDAYS;
      const ws = getWeekStart();
      const rot = (ws + 6) % 7;
      return Array.from({ length: this.cols }, (_, i) => {
        const wd = (ws + i) % 7; // 0=周日 … 6=周六
        return { label: base[(rot + i) % 7], weekend: wd === 0 || wd === 6 };
      });
    },
    // 每月一行 cols 格：先按 1 号的星期补齐前置空格，再依次放入 1..月末，末尾补空
    rows() {
      const y = this.year;
      const n = this.cols;
      const out = [];
      for (const span of this.monthSpans) {
        const m = span.m - 1;
        const offset = span.offset;
        const cells = new Array(n).fill(null);
        for (let d = 1; d <= span.dim; d++) {
          const date = new Date(y, m, d);
          const day = todayKey(date);
          // 初一文案形如「腊月 初一」：格子窄，只取农历月名（与小日历一致）
          const rawLunar = this.ctx.lunarDayText(date);
          const lunar = /^\S+月\s+\S+$/.test(rawLunar) ? rawLunar.split(/\s+/)[0] : rawLunar;
          // 统计口径与当前可见任务一致：开启「仅显示待办」时已办不计入，左=已办(完成/取消)，右=可见总数
          const all = this.ctx.tasksOf(day) || [];
          cells[offset + d - 1] = {
            d, day, date,
            today: day === this.ctx.todayKey,
            lunar,
            tag: this.ctx.lunarTagText(date),
            holiday: this.ctx.holidayOf(day),
            done: all.filter((t) => t.completed || t.cancelled).length,
            total: all.length
          };
        }
        out.push({ m: span.m, label: this.monthLabels[m], cells });
      }
      return out;
    },
    popTasks() { return this.activeDay ? (this.ctx.tasksOf(this.activeDay) || []) : []; },
    popDate() { return this.activeDay ? new Date(this.activeDay + 'T00:00:00') : null; },
    popDateLabel() {
      const d = this.popDate;
      return d ? (d.getMonth() + 1) + '/' + d.getDate() + ' ' + weekdayLong(d) : '';
    },
    popMeta() {
      const d = this.popDate;
      if (!d || !this.showLunar) return '';
      return [this.ctx.lunarMonthDayText(d), this.ctx.lunarTagText(d)].filter(Boolean).join(' ');
    },
    popHoliday() { return this.showLunar && this.activeDay ? this.ctx.holidayOf(this.activeDay) : null; }
  },
  watch: {
    year() { this.closePop(); }
  },
  mounted() {
    this.$nextTick(this.measureRows);
    if (typeof ResizeObserver !== 'undefined') {
      this._yearRO = new ResizeObserver(() => this.measureRows());
      this._yearRO.observe(this.$refs.root || this.$el);
    }
    this._onDocClick = (e) => {
      if (!this.activeDay) return;
      const pop = this.$refs.pop;
      if (pop && pop.contains(e.target)) return;
      this.closePop();
    };
    this._onKey = (e) => { if (e.key === 'Escape') this.closePop(); };
    this._onResize = () => this.closePop();
    document.addEventListener('click', this._onDocClick);
    document.addEventListener('keydown', this._onKey);
    window.addEventListener('resize', this._onResize);
  },
  updated() {
    this.$nextTick(this.measureRows);
  },
  beforeUnmount() {
    if (this._yearRO) {
      this._yearRO.disconnect();
      this._yearRO = null;
    }
    document.removeEventListener('click', this._onDocClick);
    document.removeEventListener('keydown', this._onKey);
    window.removeEventListener('resize', this._onResize);
  },
  methods: {
    // 面板高度变化时重算每月行高：扣掉上下避让留白、表头与网格间距/边框，
    // 将剩余高度均分给 12 个月行，尽量贴近窗口高度；仅在数值变化时更新，避免测量循环。
    measureRows() {
      // 必须用内部滚动容器 .tk-yearview（含底部避让 padding），而不是外层 .tk-year-wrap
      const root = this.$refs.root || this.$el;
      if (!root || !root.isConnected) return;
      const style = window.getComputedStyle(root);
      const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const head = root.querySelector('.tk-year-dh');
      const headH = head ? head.getBoundingClientRect().height : 26;
      const chrome = 12 + 2; // 12 条行间距 + 上下 1px 边框
      const available = root.clientHeight - pad - headH - chrome;
      // 向下取整并预留 2px 防子像素溢出；下限压到 28px 以尽量让 12 个月整页显示、不出垂直滚动条
      const h = Math.max(28, Math.min(140, Math.floor((available - 2) / 12)));
      if (Math.abs(h - this.rowH) > 0.5) {
        this.rowH = h;
        this.closePop(); // 行高变化后旧浮层坐标已失效
      }
    },
    tagChipStyle(name) { return tagChipStyle(name); },
    // 任务补充信息：跨日期区间 + 时间段 / 全天；跨日全天已有日期区间，不再重复「全天」
    popTaskMeta(t) {
      const span = spanDateText(t);
      if (span && t.dueAllDay) return span;
      return [span, timeText(t)].filter(Boolean).join(' ');
    },
    // 隐藏已办时只显示待办总数，不显示「已办/」前缀
    cellCountText(c) { return this.hideDone ? String(c.total) : c.done + '/' + c.total; },
    dayCountTip(c) {
      return this.hideDone
        ? (c.total + ' ' + this.$t('common.todo'))
        : this.$t('app.checklistCount', { name: this.$t('common.todo'), done: c.done, total: c.total });
    },
    // 点击左侧月份：切到月视图并定位到该月
    gotoMonth(m) {
      this.ctx.currentMonth = new Date(this.year, m - 1, 1);
      this.ctx.switchView('month');
    },
    // 点击日期格：原位弹出小窗，按格位置计算浮层坐标（1–6 月固定下方，7–12 月固定上方）
    openPop(c, e) { this.showPop(c.day, e && e.currentTarget); },
    showPop(day, cellEl) {
      this.activeDay = day;
      this.popHidden = false;
      // 先置于屏外，定位完成后再移回，避免首帧闪在 (0,0)
      this.popPos = { left: '-9999px', top: '0px' };
      this.$nextTick(() => {
        const pop = this.$refs.pop;
        if (pop) pop.style.display = '';
        this.positionPop(cellEl);
      });
    },
    // 拖拽期间用 display:none 隐藏原位弹窗（在首次 dragover 时执行，避免 dragstart 阶段隐藏中断原生拖拽）
    parkPop(off) {
      this.popHidden = off;
      const pop = this.$refs.pop;
      if (pop) pop.style.display = off ? 'none' : '';
    },
    positionPop(cellEl) {
      const root = this.$refs.root, pop = this.$refs.pop;
      if (!root || !pop || !cellEl || !cellEl.isConnected) return;
      const rr = root.getBoundingClientRect();
      const cr = cellEl.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      const pad = 6;
      const month = Number(String(this.activeDay).split('-')[1]) || 1;
      let left = cr.left - rr.left + root.scrollLeft;
      // 上半年向下弹、下半年向上弹，避免同一月份上下飘忽
      let top = month <= 6
        ? cr.bottom - rr.top + root.scrollTop + pad
        : cr.top - rr.top + root.scrollTop - pr.height - pad;
      // 夹在可视区内，防止小窗被面板边缘裁掉
      const minTop = root.scrollTop + pad;
      const maxTop = root.scrollTop + root.clientHeight - pr.height - pad;
      top = Math.max(minTop, Math.min(top, Math.max(minTop, maxTop)));
      const minLeft = root.scrollLeft + pad;
      const maxLeft = root.scrollLeft + root.clientWidth - pr.width - pad;
      left = Math.max(minLeft, Math.min(left, Math.max(minLeft, maxLeft)));
      this.popPos = { left: left + 'px', top: top + 'px' };
    },
    closePop() { this.activeDay = ''; this.popPos = { left: '-9999px', top: '0px' }; this.popHidden = false; },
    // 从弹窗拖起任务：先显式指定拖拽影像、标记拖拽中；等首次 dragover 再 display:none 隐藏弹窗，
    // 以免在 dragstart 阶段就把拖拽源隐藏导致 Chromium 中断拖拽
    onPopTaskDragStart(t, e) {
      this.ctx.onDragStart(t, e);
      if (e && e.dataTransfer && e.currentTarget && e.dataTransfer.setDragImage) {
        try { e.dataTransfer.setDragImage(e.currentTarget, 20, 10); } catch (err) { /* 忽略 */ }
      }
      this._popDragging = true;
    },
    onPopTaskDragEnd() {
      this.ctx.onDragEnd();
      this._popDragging = false;
      if (!this._dropping) this.parkPop(false); // 取消拖拽时恢复原弹窗
    },
    onDragOver(day, e) {
      if (this._popDragging && !this.popHidden) this.parkPop(true);
      this.ctx.onDragOver(day, e);
    },
    onCellDragLeave(day) { if (this.ctx.dragOverKey === day) this.ctx.onDragLeave(); },
    // 拖到年视图某日：走父级统一写回；成功后展开落点日期的弹窗
    async onDrop(day, e) {
      this._dropping = true;
      const ok = await this.ctx.onDrop(day, e);
      this._dropping = false;
      if (ok) {
        const cell = this.$refs.root && this.$refs.root.querySelector('.tk-year-cell[data-day="' + day + '"]');
        this.showPop(day, cell);
      } else {
        this.parkPop(false);
      }
    }
  }
};
</script>

<!-- 非 scoped：类名统一 tk-year- 前缀，与 tasks-shared.css 一并全局可用 -->
<style>
/* ===== 年视图 ===== */
.tk-year-wrap { display: flex; align-items: stretch; height: 100%; min-height: 0; overflow: hidden; }
.tk-yearview {
  flex: 1 1 auto; min-width: 0; min-height: 0; overflow: auto; position: relative;
  container-type: inline-size;
}
@container taskapp (max-width: 860px) {
  .tk-year-wrap { flex-direction: column; }
  .task-app .tk-side { width: 100%; max-height: 40vh; margin: 0 0 12px; }
}
.tk-year-grid {
  display: grid; grid-template-columns: 52px repeat(var(--year-cols, 37), minmax(30px, 1fr));
  min-width: calc(52px + var(--year-cols, 37) * 30px); gap: 1px; background: var(--line);
  border: 1px solid var(--line); border-radius: 10px; overflow: hidden;
}
.tk-year-head, .tk-year-row { display: contents; }
.tk-year-corner, .tk-year-dh, .tk-year-mh, .tk-year-cell {
  background: var(--panel); min-width: 0; box-sizing: border-box;
}
.tk-year-corner, .tk-year-dh {
  position: sticky; top: 0; z-index: 3; height: 26px;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 700; color: var(--ink-soft);
  font-variant-numeric: tabular-nums;
}
.tk-year-corner { left: 0; z-index: 4; color: var(--ink); }
.tk-year-dh.weekend { background: var(--panel-2); color: var(--c-cancel); }
.tk-year-mh {
  position: sticky; left: 0; z-index: 2;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 700; color: var(--ink);
  cursor: pointer;
  transition: background .12s ease, color .12s ease;
}
.tk-year-mh:hover,
.tk-year-mh:focus-visible {
  background: var(--gold-bg);
  color: var(--gold);
  outline: none;
}
.tk-year-cell {
  position: relative; height: var(--year-row-h, 44px); padding: 3px 3px 2px;
  cursor: pointer; overflow: hidden;
  transition: background .12s ease, box-shadow .12s ease;
}
.tk-year-cell.weekend { background: var(--panel-2); }
/* 月初/月末空白格：保留完整网格线，以斜线条与周末纯色浅底区分 */
.tk-year-cell.blank,
.tk-year-cell.blank.weekend {
  background-color: var(--panel);
  background-image: repeating-linear-gradient(135deg, transparent 0 11px, var(--line) 11px 12px);
  cursor: default;
}
.tk-year-cell:not(.blank):hover { background: var(--gold-bg); }
.tk-year-cell.sel,
.tk-year-cell.drop-target,
.tk-year-cell.today.sel,
.tk-year-cell.today.drop-target { background: var(--gold-bg); box-shadow: inset 0 0 0 2px var(--gold); }
.tk-year-cell.today { box-shadow: inset 0 0 0 1px var(--gold); }
.tk-year-cell-top { display: flex; align-items: center; gap: 2px; min-width: 0; }
.tk-year-num { font-size: 11px; font-weight: 600; color: var(--ink); line-height: 1.1; font-variant-numeric: tabular-nums; }
.tk-year-cell.today .tk-year-num {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 16px; height: 16px; padding: 0 3px; border-radius: 999px;
  background: var(--gold); color: var(--text-on-accent); font-size: 10px; font-weight: 700;
}
/* 休/班徽标：与月视图 / 日程小日历同款（绿休、红班） */
.tk-year-hb {
  flex: none; font-size: 8px; font-weight: 700; line-height: 12px;
  padding: 0 3px; border-radius: 9px; color: var(--text-on-accent);
}
.tk-year-hb.is-rest { background: var(--c-done); }
.tk-year-hb.is-work { background: var(--c-cancel); }
.tk-year-lunar {
  margin-top: 1px; font-size: 9px; line-height: 1.15; color: var(--ink-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.tk-year-lunar.is-fest { color: var(--c-cancel); font-weight: 700; }
.tk-year-cnt {
  position: absolute; right: 2px; bottom: 2px; min-width: 18px; height: 14px;
  padding: 0 3px; box-sizing: border-box; border-radius: 999px;
  background: var(--gold-bg); color: var(--gold);
  font-size: 8.5px; font-weight: 700; line-height: 14px; text-align: center;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
/* 未开农历开关时，给日期数字留出徽标与任务计数空间 */
.tk-year-grid:not(.is-lunar) .tk-year-cell { padding-top: 5px; }
/* 面板较矮时启用紧凑排版：隐藏农历行、收紧内边距与徽标，避免日期与统计数字重叠 */
.tk-year-grid.is-compact .tk-year-cell { padding: 2px 3px; }
.tk-year-grid.is-compact .tk-year-lunar { display: none; }
.tk-year-grid.is-compact .tk-year-num { font-size: 10px; }
.tk-year-grid.is-compact .tk-year-hb { font-size: 7px; line-height: 10px; }
.tk-year-grid.is-compact .tk-year-cnt { bottom: 1px; height: 12px; line-height: 12px; font-size: 8px; }

/* ===== 原位日期待办小窗 ===== */
.tk-year-pop {
  position: absolute; z-index: 30; width: 268px; max-height: 480px;
  display: flex; flex-direction: column; box-sizing: border-box;
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, .22);
  overflow: hidden;
}
.tk-year-pop-head {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 7px 8px 7px 10px; border-bottom: 1px solid var(--line); background: var(--panel-2);
}
.tk-year-pop-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.tk-year-pop-date { font-size: 12px; font-weight: 700; color: var(--ink); }
.tk-year-pop-meta { font-size: 10.5px; color: var(--ink-soft); }
.tk-year-pop-acts { display: inline-flex; gap: 2px; flex: none; }
.tk-year-pop-btn {
  box-sizing: border-box; width: 22px; height: 22px; min-width: 22px; max-width: 22px;
  min-height: 22px; max-height: 22px; padding: 0; border: none; border-radius: 6px;
  background: transparent; color: var(--ink-soft); font-size: 13px; line-height: 1;
  cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
  box-shadow: none;
}
.tk-year-pop-btn:hover { background: var(--gold-bg); color: var(--ink); }
/* 列表最多容纳 10 条（约 10×36 + 间距 + 内边距 ≈ 420px），超出才出现垂直滚动条 */
.tk-year-pop-body { flex: 1 1 auto; min-height: 0; max-height: 440px; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
.tk-year-pop-empty { color: var(--ink-soft); font-size: 12px; text-align: center; padding: 14px 4px; opacity: .75; }
.tk-year-pop-task {
  display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 36px;
  padding: 5px 7px; border-radius: 6px; font-size: 11.5px; line-height: 1.35;
  color: var(--ink); cursor: grab;
  transition: box-shadow .12s ease, opacity .12s ease;
}
.tk-year-pop-task:hover { box-shadow: var(--shadow); }
.tk-year-pop-task.dragging { opacity: .4; cursor: grabbing; }
.tk-year-pop-task.done { color: var(--done-color); opacity: var(--done-opacity); }
.task-app .tk-year-pop-task .tk-check { flex: none; width: 13px; height: 13px; font-size: 15px; line-height: 13px; }
.tk-year-pop-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.tk-year-pop-title-row { display: flex; align-items: center; gap: 3px; min-width: 0; }
.tk-year-pop-sum { flex: 0 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.task-app .tk-year-pop-title-row .tk-inline-tag { flex: none; font-size: 9px; line-height: 1.4; margin: 0; }
.tk-year-pop-info { display: block; font-size: 9.5px; color: var(--ink-soft); opacity: .8; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

@media (prefers-reduced-motion: reduce) {
  .tk-year-cell, .tk-year-pop-task { transition: none !important; }
}
</style>
