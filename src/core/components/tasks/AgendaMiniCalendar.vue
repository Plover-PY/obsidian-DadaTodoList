<template>
  <div class="tk-mini-cal" @dragleave="onCalDragLeave">
    <div class="tk-mc-head">
      <span class="tk-mc-yr">{{ headLabel }}</span>
      <div class="tk-mc-nav">
        <button type="button" class="tk-mc-btn ico" :aria-label="weekMode ? $t('app.prevWeekTitle') : $t('app.prevMonthTitle')"
                v-tooltip="weekMode ? $t('app.prevWeekTitle') : $t('app.prevMonthTitle')" @click="prev"><i class="la la-angle-left"></i></button>
        <button type="button" class="tk-mc-btn" @click="goToday">{{ $t('app.todayBadge') }}</button>
        <button type="button" class="tk-mc-btn ico" :aria-label="weekMode ? $t('app.nextWeekTitle') : $t('app.nextMonthTitle')"
                v-tooltip="weekMode ? $t('app.nextWeekTitle') : $t('app.nextMonthTitle')" @click="next"><i class="la la-angle-right"></i></button>
      </div>
    </div>
    <div class="tk-mc-week"><span v-for="(w, i) in weekLabels" :key="i">{{ w }}</span></div>
    <div class="tk-mc-grid">
      <div v-for="(row, ri) in weekRows" :key="'row' + ri" class="tk-mc-row" :class="{ 'is-current': row.current }">
        <div v-for="(c, i) in row.cells" :key="ri + '-' + i" class="tk-mc-cell"
             :class="{ empty: !c, sel: c && c.iso === value, today: c && c.iso === todayKey, 'has-tasks': c && c.count > 0, 'has-hb': c && !!c.holiday, 'drop-target': c && dragOverKey === c.iso }"
             @click="c && selectDay(c.iso)"
             @dragover.prevent="c && onCellDragOver(c.iso, $event)"
             @drop.prevent="c && onCellDrop(c.iso, $event)">
          <template v-if="c">
            <span class="tk-mc-num">{{ c.day }}</span>
            <span v-if="c.count > 0" class="tk-mc-dot"></span>
            <template v-if="showLunar">
              <span class="tk-mc-lunar" :class="{ 'is-fest': !!c.tag }" v-tooltip="c.tag || c.lunar">{{ c.tag || c.lunar }}</span>
              <span v-if="c.holiday" class="tk-mc-hb" :class="c.holiday.rest ? 'is-rest' : 'is-work'" v-tooltip="c.holiday.name">{{ c.holiday.rest ? $t('app.rest') : $t('app.work') }}</span>
            </template>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
// 日程视图左侧小日历：父组件持选中日期（value），本组件只管展示月份与发出 select。
// 外观参考 myLife-Plugin/src/components/LunarCalendar.vue，但使用 DadaTodo 的令牌与 tasks-logic 函数。
import { lunarDayText, lunarTagText, holidayOf, getWeekStart } from '../../composables/tasks-logic.js';

const pad = (n) => (n < 10 ? '0' + n : '' + n);
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseYmd(v) {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return p ? new Date(Number(p[1]), Number(p[2]) - 1, Number(p[3])) : null;
}
// 取某日期所在周的起始日（本地零点），ws 为周起始列 0=周日 … 6=周六
function weekStartOf(date, ws) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() - ws + 7) % 7));
  return d;
}

export default {
  name: 'AgendaMiniCalendar',
  props: {
    value: { type: String, default: '' },          // 选中日期 YYYY-MM-DD
    todayKey: { type: String, default: '' },       // 父组件跨零点刷新的今日 ymd
    markedDates: { type: Map, default: () => new Map() }, // ymd -> 任务数
    showLunar: { type: Boolean, default: true },   // 农历/节气 + 休/班总开关
    weekStart: { type: Number, default: null },    // 0=周日 … 6=周六；null 时取全局设置
    weekMode: { type: Boolean, default: false },   // 窄面板：只显示当前周 7 天
    dragOverKey: { type: String, default: '' }     // 拖拽悬停的日期（由父级 ctx 下发）
  },
  emits: ['select', 'monthchange', 'drag-over', 'drag-leave', 'drop'],
  data() {
    const init = parseYmd(this.value) || new Date();
    const ws0 = this.weekStart == null ? getWeekStart() : this.weekStart;
    return {
      cur: { year: init.getFullYear(), month: init.getMonth() + 1 },
      anchor: weekStartOf(init, ws0) // 周模式下的当前周起始日
    };
  },
  computed: {
    ws() { return this.weekStart == null ? getWeekStart() : this.weekStart; },
    headLabel() {
      if (!this.weekMode) return this.$t('app.monthLabel', { y: this.cur.year, m: this.cur.month });
      const a = this.anchor;
      const b = new Date(a.getTime()); b.setDate(b.getDate() + 6);
      const f = (d) => (d.getMonth() + 1) + '/' + d.getDate();
      return a.getFullYear() !== b.getFullYear()
        ? a.getFullYear() + '.' + f(a) + ' – ' + b.getFullYear() + '.' + f(b)
        : f(a) + ' – ' + f(b);
    },
    weekLabels() {
      const arr = this.$t('app.weekdaysShort', { returnObjects: true });
      const a = Array.isArray(arr) && arr.length === 7 ? arr : ['一', '二', '三', '四', '五', '六', '日'];
      const rot = (this.ws + 6) % 7; // app.weekdaysShort 以「一」开头，旋转到用户设置的起始列
      return Array.from({ length: 7 }, (_, i) => a[(rot + i) % 7]);
    },
    cells() {
      // 当前周以「所选日期」所在周为准；宽屏月历据此加底纹，窄屏本身只显示这一周。
      const anchor = parseYmd(this.value) || new Date();
      const wsStart = weekStartOf(anchor, this.ws);
      const wsEnd = new Date(wsStart.getTime());
      wsEnd.setDate(wsEnd.getDate() + 6);
      if (this.weekMode) {
        const out = [];
        for (let i = 0; i < 7; i++) {
          const d = new Date(this.anchor.getTime());
          d.setDate(d.getDate() + i);
          out.push(this.buildCell(d, wsStart, wsEnd));
        }
        return out;
      }
      const { year, month } = this.cur;
      const first = new Date(year, month - 1, 1);
      const lead = (first.getDay() - this.ws + 7) % 7;
      const days = new Date(year, month, 0).getDate();
      const out = [];
      for (let i = 0; i < lead; i++) out.push(null);
      for (let d = 1; d <= days; d++) out.push(this.buildCell(new Date(year, month - 1, d), wsStart, wsEnd));
      while (out.length % 7) out.push(null);
      return out;
    },
    // 按整行渲染，宽屏当前周的底纹才能连续，而不是每个格子各一块。
    weekRows() {
      const out = [];
      for (let i = 0; i < this.cells.length; i += 7) {
        const row = this.cells.slice(i, i + 7);
        out.push({ cells: row, current: !this.weekMode && row.some((c) => c && c.inWeek) });
      }
      return out;
    }
  },
  watch: {
    value(v) {
      const dt = parseYmd(v);
      if (!dt) return;
      if (this.weekMode) {
        const s = weekStartOf(dt, this.ws);
        if (s.getTime() !== this.anchor.getTime()) this.anchor = s;
        return;
      }
      if (dt.getFullYear() !== this.cur.year || dt.getMonth() + 1 !== this.cur.month) {
        this.cur = { year: dt.getFullYear(), month: dt.getMonth() + 1 };
      }
    },
    weekMode(on) {
      const init = parseYmd(this.value) || new Date();
      if (on) this.anchor = weekStartOf(init, this.ws);
      else this.cur = { year: init.getFullYear(), month: init.getMonth() + 1 };
    },
    ws() {
      const init = parseYmd(this.value) || new Date();
      this.anchor = weekStartOf(init, this.ws);
    }
  },
  methods: {
    buildCell(date, wsStart, wsEnd) {
      const iso = ymd(date);
      const inWeek = !!(wsStart && wsEnd && date >= wsStart && date <= wsEnd);
      const rawLunar = this.showLunar ? lunarDayText(date) : '';
      // 初一文案形如「腊月 初一」「闰九月 初一」：只显示农历月，不显示「初一」
      const lunar = /^\S+月\s+\S+$/.test(rawLunar) ? rawLunar.split(/\s+/)[0] : rawLunar;
      return {
        iso,
        day: date.getDate(),
        inWeek,
        count: this.markedDates.get(iso) || 0,
        lunar,
        tag: this.showLunar ? lunarTagText(date) : '',
        holiday: this.showLunar ? holidayOf(iso) : null
      };
    },
    selectDay(iso) { this.$emit('select', iso); },
    // 拖拽落日：只负责透传，真正的写回交给父级 onDrop（无日期任务默认落为全天）
    onCellDragOver(iso, e) {
      if (e && e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      this.$emit('drag-over', iso);
    },
    onCellDrop(iso, e) { this.$emit('drop', iso, e); },
    onCalDragLeave(e) {
      if (!e || !e.currentTarget || !e.relatedTarget || !e.currentTarget.contains(e.relatedTarget)) {
        this.$emit('drag-leave');
      }
    },
    prev() {
      if (this.weekMode) {
        const d = new Date(this.anchor.getTime());
        d.setDate(d.getDate() - 7);
        this.anchor = d;
      } else {
        if (this.cur.month === 1) { this.cur.month = 12; this.cur.year--; }
        else this.cur.month--;
      }
      this.emitMonth();
    },
    next() {
      if (this.weekMode) {
        const d = new Date(this.anchor.getTime());
        d.setDate(d.getDate() + 7);
        this.anchor = d;
      } else {
        if (this.cur.month === 12) { this.cur.month = 1; this.cur.year++; }
        else this.cur.month++;
      }
      this.emitMonth();
    },
    goToday() {
      const t = new Date();
      this.cur = { year: t.getFullYear(), month: t.getMonth() + 1 };
      this.anchor = weekStartOf(t, this.ws);
      this.$emit('select', ymd(t));
    },
    emitMonth() {
      const d = this.weekMode ? this.anchor : new Date(this.cur.year, this.cur.month - 1, 1);
      this.$emit('monthchange', d.getFullYear() + '-' + pad(d.getMonth() + 1));
    }
  }
};
</script>

<style scoped>
.tk-mini-cal { width: 100%; }
.tk-mc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; flex-wrap: nowrap; }
.tk-mc-yr { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 800; color: var(--ink); font-variant-numeric: tabular-nums; }
.tk-mc-nav { display: inline-flex; gap: 2px; padding: 2px; background: var(--background-modifier-hover); border: 1px solid var(--line); border-radius: 8px; flex: none; }
.tk-mc-btn { border: none !important; box-shadow: none !important; background: transparent; color: var(--ink-soft); font: inherit; font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 6px; cursor: pointer; transition: background .15s ease, color .15s ease; }
.tk-mc-btn:hover { color: var(--ink); background: var(--background-modifier-hover); }
.tk-mc-btn.ico { padding: 3px 6px; }
.tk-mc-btn.ico .la { font-size: 14px; }
.tk-mc-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin-bottom: 4px; }
.tk-mc-grid { display: flex; flex-direction: column; gap: 3px; }
.tk-mc-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; border-radius: 8px; }
.tk-mc-week span { text-align: center; font-size: 11px; color: var(--ink-soft); }
/* 默认边框透明（保留占位与选中态边框），今天的高亮由 .today 的 inset 描边承担 */
.tk-mc-cell { position: relative; min-width: 0; min-height: 50px; padding: 4px 2px; border: 1px solid transparent; border-radius: 8px; background: var(--panel); cursor: pointer; text-align: center; overflow: hidden; transition: background .15s ease, border-color .15s ease; }
.tk-mc-cell:hover { background: var(--background-modifier-hover); }
/* 空日期占位格：不可点击，不显示 hover 与手型光标 */
.tk-mc-cell.empty { background: transparent; cursor: default; }
.tk-mc-cell.empty:hover { background: transparent; }
/* 宽屏月历：所选日期所在周整行加淡色底纹，格子透明让底纹连续 */
.tk-mc-row.is-current { background: var(--gold-bg); }
.tk-mc-row.is-current .tk-mc-cell:not(.sel):not(.drop-target) { background: transparent; }
.tk-mc-row.is-current .tk-mc-cell:not(.empty):not(.sel):not(.drop-target):hover { background: var(--background-modifier-hover); }
.tk-mc-num { font-size: 13px; font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
/* 右上角有休/班角标时，日期数字略左移，避免与角标重叠 */
.tk-mc-cell.has-hb .tk-mc-num { padding-right: 10px; }
.tk-mc-dot { display: block; width: 4px; height: 4px; margin: 2px auto 0; border-radius: 50%; background: var(--gold); }
.tk-mc-lunar { display: block; margin-top: 1px; font-size: 9px; line-height: 1.1; color: var(--ink-soft); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tk-mc-lunar.is-fest { color: var(--c-cancel); font-weight: 700; }
.tk-mc-hb { position: absolute; top: 2px; right: 2px; padding: 0 2px; border-radius: 9px; font-size: 8px; font-weight: 700; line-height: 12px; color: var(--text-on-accent); }
.tk-mc-hb.is-rest { background: var(--c-done); }
.tk-mc-hb.is-work { background: var(--c-cancel); }
.tk-mc-cell.today { box-shadow: 0 0 0 1px var(--gold) inset; }
/* 拖拽悬停日期：金色描边提示可落点 */
.tk-mc-cell.drop-target { background: var(--gold-bg); box-shadow: 0 0 0 2px var(--gold) inset; }
.tk-mc-cell.sel { background: var(--gold); border-color: var(--gold); }
.tk-mc-cell.sel .tk-mc-num, .tk-mc-cell.sel .tk-mc-lunar { color: var(--text-on-accent); }
.tk-mc-cell.sel .tk-mc-dot { background: var(--text-on-accent); }
/* 月历容器变窄：只压缩格子尺寸，农历/休班与任务圆点都保留 */
@container (max-width: 250px) {
  .tk-mc-cell { min-height: 38px; padding: 3px 1px; }
  .tk-mc-num { font-size: 12px; }
}
</style>
