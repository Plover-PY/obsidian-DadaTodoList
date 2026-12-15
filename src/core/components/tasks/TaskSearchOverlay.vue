<template>
  <!-- Teleport 到 body：浮层要覆盖整个 Obsidian 窗口，而非只占插件面板；
       .task-app 的 container-type 会让内部的 fixed 相对容器，必须脱离它。 -->
  <Teleport to="body">
  <div class="tk-sr-mask" @click.self="$emit('close')">
    <div ref="panel" class="tk-sr-panel" :style="panelStyle" role="dialog" aria-modal="true" aria-labelledby="tk-sr-title">
      <!-- 用隐藏标题提供无障碍名称：Obsidian 会把 aria-label 当作全局 hover tooltip（默认在下方），
           面板上直接写 aria-label 会让 hover 搜索框也弹出「搜索任务」提示。 -->
      <span id="tk-sr-title" class="tk-sr-sr-only">{{ $t('app.searchTasks') }}</span>
      <div ref="head" class="tk-sr-head">
        <i class="la la-search tk-sr-head-ico"></i>
        <input ref="input" v-model="query" class="tk-sr-input" type="text"
               :placeholder="$t('app.searchPlaceholder')" autocomplete="off" spellcheck="false" />
        <button class="tk-sr-close" type="button" v-tooltip="$t('app.close')" @click="$emit('close')">
          <i class="la la-times"></i>
        </button>
      </div>

      <div ref="results" class="tk-sr-results">
        <!-- 空状态提示与结果行统一渲染；面板按列表实测高度平滑伸缩，行本身不做进出动画 -->
        <div ref="list" class="tk-sr-list">
          <div v-for="item in displayItems" :key="item.key"
               :class="item.kind === 'hint' ? 'tk-sr-hint'
                    : (item.kind === 'header' ? 'tk-sr-group-h'
                    : ['tk-sr-row', { done: item.task.completed || item.task.cancelled, 'is-pending': isPending(item.task) }])">
            <template v-if="item.kind === 'hint'">{{ $t(item.labelKey) }}</template>
            <template v-else-if="item.kind === 'header'">{{ $t(item.labelKey) }}</template>
            <template v-else>
              <button class="tk-sr-check" type="button"
                      :class="[displayIcon(item.task), { 'is-pending': isPending(item.task) }]"
                      v-tooltip="displayDone(item.task) ? $t('app.markUndone') : $t('app.markDone')"
                      @click="requestToggle(item.task)"></button>
              <div class="tk-sr-main">
                <div class="tk-sr-title" v-html="item.titleHtml" @click="onRichClick"></div>
                <div v-if="item.descHtml" class="tk-sr-desc" v-html="item.descHtml"></div>
                <div class="tk-sr-meta">
                  <span v-if="when(item.task)" class="tk-sr-when">{{ when(item.task) }}</span>
                  <span v-for="tag in item.tags" :key="tag.name" class="tk-sr-tag" :style="tagChipStyle(tag.name)" v-html="tag.html"></span>
                </div>
              </div>
              <button class="tk-sr-open" type="button" v-tooltip="$t('app.ctxOpenFile')"
                      @click="$emit('open-file', item.task)">
                <i class="la la-external-link-alt"></i>
              </button>
            </template>
          </div>
        </div>
      </div>

      <div v-if="results.length" ref="foot" class="tk-sr-foot">
        <span>{{ $t('app.searchCount', { n: results.length }) }}</span>
        <span v-if="truncated" class="tk-sr-limit">{{ $t('app.searchLimit', { n: MAX }) }}</span>
      </div>
    </div>
  </div>
  </Teleport>
</template>

<script>
// 任务搜索浮层：不打开新页面，直接在插件面板内居中悬浮。
// 数据由父级 TasksApp 的 tasks 全量任务池传入；完成切换与打开文件均上抛，由父级统一处理。
import {
  splitSummary, statusIcon, dateText, timeText, richSummaryNoTags, tagChipStyle
} from '../../composables/tasks-logic.js';
import { handleInlineLinkClick } from '../../utils/openWikilink.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  ));
}
function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default {
  name: 'TaskSearchOverlay',
  props: {
    tasks: { type: Array, default: () => [] },
    plugin: { type: Object, default: null }
  },
  emits: ['close', 'toggle', 'open-file'],
  data() {
    return {
      query: '', MAX: 100,
      // 面板实测高度：auto 无法做 CSS 过渡，按内容量出像素高度后再过渡
      panelHeight: null,
      // 完成动画的过渡态：guid -> 目标完成态。此期间行仍留在原分组，图标先变、播放动画后延时上抛 toggle
      pendingToggles: {},
      _toggleTimers: []
    };
  },
  computed: {
    // 匹配标题 / 子描述 / 标签（标题与标签从 summary 现场解析，剥离 Markdown），
    // 大小写不敏感的子串匹配；结果行同步展示子描述，便于看清命中原因。
    allMatches() {
      const q = this.query.trim().toLowerCase();
      if (!q) return [];
      const list = (this.tasks || []).filter((t) => {
        if (!t) return false;
        const { title, tags } = splitSummary(t.summary);
        const fields = [title, t.description, ...tags];
        return fields.some((v) => String(v == null ? '' : v).toLowerCase().includes(q));
      });
      // 未完成在前，组内按到期时间升序；无日期排最后
      const rank = (t) => (t.completed || t.cancelled ? 1 : 0);
      return list.sort((a, b) => {
        const r = rank(a) - rank(b);
        if (r) return r;
        if (!a.dueAt && !b.dueAt) return 0;
        if (!a.dueAt) return 1;
        if (!b.dueAt) return -1;
        return Number(a.dueAt) - Number(b.dueAt);
      });
    },
    results() { return this.allMatches.slice(0, this.MAX); },
    truncated() { return this.allMatches.length > this.MAX; },
    // 预生成高亮后的展示内容：标题走 DOM 文本节点替换，保留原有行内链接；描述/标签为纯文本。
    rows() {
      const q = this.query.trim();
      if (!q) return [];
      return this.results.map((t) => ({
        task: t,
        titleHtml: this.markInline(richSummaryNoTags(t), q),
        descHtml: this.markText(this.descOf(t), q),
        tags: this.tagsOf(t).map((name) => ({ name, html: this.markText('#' + name, q) }))
      }));
    },
    // 按完成状态分组：已取消并入「已完成 / 已取消」组；组内沿用 allMatches 的到期时间排序
    groups() {
      const todo = [], done = [];
      for (const row of this.rows) {
        (row.task.completed || row.task.cancelled ? done : todo).push(row);
      }
      return [
        { key: 'todo', labelKey: 'app.searchGroupTodo', rows: todo },
        { key: 'done', labelKey: 'app.searchGroupDone', rows: done }
      ];
    },
    // 扁平化成列表子项：分组标题 + 行，key 稳定，完成切换后行能稳定留在原位置再归组
    flatRows() {
      const out = [];
      for (const g of this.groups) {
        if (!g.rows.length) continue;
        out.push({ key: 'h-' + g.key, kind: 'header', labelKey: g.labelKey });
        g.rows.forEach((r, i) => {
          const t = r.task || {};
          const id = t.guid || t.path || (t.file && t.file.path) || g.key + '-' + i;
          out.push(Object.assign({ kind: 'row', key: 'row-' + id }, r));
        });
      }
      return out;
    },
    // 空状态提示与结果行统一渲染；面板高度会按列表实测高度平滑伸缩
    displayItems() {
      if (!this.query.trim()) {
        return [{ key: 'hint-empty', kind: 'hint', labelKey: 'app.searchHint' }];
      }
      if (!this.rows.length) {
        return [{ key: 'hint-noresult', kind: 'hint', labelKey: 'app.searchNoResult' }];
      }
      return this.flatRows;
    },
    panelStyle() {
      return this.panelHeight == null ? {} : { height: this.panelHeight + 'px' };
    }
  },
  watch: {
    // 输入/删除文字导致空提示与结果行互换后，下一次 DOM 更新完立即重新量面板高度
    displayItems() { this.$nextTick(this.updatePanelHeight); }
  },
  mounted() {
    window.addEventListener('keydown', this.onKeydown);
    window.addEventListener('resize', this.updatePanelHeight);
    this.$nextTick(() => {
      if (this.$refs.input) this.$refs.input.focus();
      this.updatePanelHeight();
    });
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown);
    window.removeEventListener('resize', this.updatePanelHeight);
    for (const id of this._toggleTimers) clearTimeout(id);
    this._toggleTimers = [];
  },
  methods: {
    statusIcon(t) { return statusIcon(t); },
    richSummaryNoTags(t) { return richSummaryNoTags(t); },
    tagChipStyle(tag) { return tagChipStyle(tag); },
    isPending(t) { return !!(t && this.pendingToggles[t.guid] !== undefined); },
    // 动画期间用「目标完成态」显示图标与 tooltip（行本身先留在原位）
    displayDone(t) {
      const p = t && this.pendingToggles[t.guid];
      return p === undefined ? !!(t && (t.completed || t.cancelled)) : !!p;
    },
    displayIcon(t) {
      if (this.isPending(t)) return this.pendingToggles[t.guid] ? 'la la-check-circle-o' : 'la la-circle-o';
      return statusIcon(t);
    },
    // 完成按钮：先切图标 + 播放弹跳动画 → 停留 0.5s → 再上抛 toggle 让行移动到另一分组
    requestToggle(t) {
      if (!t || this.isPending(t)) return;
      const target = !(t.completed || t.cancelled);
      this.pendingToggles = Object.assign({}, this.pendingToggles, { [t.guid]: target });
      const id = setTimeout(() => {
        this.$emit('toggle', t);
        // 父级写盘是异步的：再延后一点清过渡态，避免写盘完成前图标短暂跳回旧状态
        const clearId = setTimeout(() => {
          const next = Object.assign({}, this.pendingToggles);
          delete next[t.guid];
          this.pendingToggles = next;
          this._toggleTimers = this._toggleTimers.filter((x) => x !== clearId);
        }, 400);
        this._toggleTimers.push(clearId);
        this._toggleTimers = this._toggleTimers.filter((x) => x !== id);
      }, 500);
      this._toggleTimers.push(id);
    },
    // 纯文本字段：转义后把命中片段包进 <mark>
    markText(text, q) {
      const raw = String(text == null ? '' : text);
      if (!q) return escapeHtml(raw);
      const re = new RegExp(escapeRegExp(q), 'gi');
      let out = '', last = 0, m;
      while ((m = re.exec(raw)) !== null) {
        out += escapeHtml(raw.slice(last, m.index)) + '<mark class="tk-sr-hit">' + escapeHtml(m[0]) + '</mark>';
        last = m.index + m[0].length;
        if (!m[0]) re.lastIndex++;
      }
      return out + escapeHtml(raw.slice(last));
    },
    // 标题是带链接的 HTML：只遍历文本节点替换，避免破坏 <a> 等标签结构与点击行为
    markInline(html, q) {
      const src = String(html == null ? '' : html);
      if (!q) return src;
      const tpl = document.createElement('template');
      tpl.innerHTML = src;
      const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
      const texts = [];
      while (walker.nextNode()) texts.push(walker.currentNode);
      for (const node of texts) {
        const raw = node.nodeValue || '';
        if (raw.toLowerCase().indexOf(q.toLowerCase()) < 0) continue;
        const frag = document.createDocumentFragment();
        const re = new RegExp(escapeRegExp(q), 'gi');
        let last = 0, m;
        while ((m = re.exec(raw)) !== null) {
          if (m.index > last) frag.appendChild(document.createTextNode(raw.slice(last, m.index)));
          const mark = document.createElement('mark');
          mark.className = 'tk-sr-hit';
          mark.textContent = m[0];
          frag.appendChild(mark);
          last = m.index + m[0].length;
          if (!m[0]) re.lastIndex++;
        }
        if (last < raw.length) frag.appendChild(document.createTextNode(raw.slice(last)));
        node.parentNode.replaceChild(frag, node);
      }
      return tpl.innerHTML;
    },
    descOf(t) { return t ? String(t.description || '').trim() : ''; },
    tagsOf(t) { return t ? splitSummary(t.summary).tags : []; },
    when(t) {
      if (!t || !t.dueAt) return '';
      const d = dateText(t);
      if (!t.dueAllDay) {
        const tm = timeText(t);
        if (tm) return d + ' ' + tm;
      }
      return d;
    },
    onRichClick(e) { handleInlineLinkClick(e, this.plugin); },
    // 量出「头部 + 列表实际内容 + 结果区上下内边距 + 底部 + 面板边框」，封顶到与 CSS max-height 一致。
    // 不能量 results.scrollHeight：它包含结果区当前可视高度，内容变少时会把旧面板高度算进去，导致收缩不回去。
    updatePanelHeight() {
      const head = this.$refs.head;
      const results = this.$refs.results;
      const list = this.$refs.list;
      if (!head || !results || !list) return;
      const foot = this.$refs.foot;
      const style = window.getComputedStyle(results);
      const padV = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const max = Math.min(560, window.innerHeight * 0.72);
      const natural = head.offsetHeight + list.offsetHeight + padV + (foot ? foot.offsetHeight : 0) + 2;
      this.panelHeight = Math.min(natural, max);
    },
    onKeydown(e) { if (e.key === 'Escape') this.$emit('close'); }
  }
};
</script>

<style scoped>
/* 遮罩：Teleport 到 body 后 fixed 铺满整个 Obsidian 窗口并居中面板，背景虚化 */
.tk-sr-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  /* 固定在窗口靠上：面板向下展开，高度变化不会把搜索框往上顶 */
  align-items: flex-start;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: rgba(0, 0, 0, .32);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.tk-sr-panel {
  width: min(620px, 100%);
  box-sizing: border-box;
  margin-top: min(14vh, 120px);   /* 搜索框固定从窗口上方这一位置展开 */
  max-height: min(560px, 72vh);
  /* 高度用 JS 量出的像素值驱动，空提示 ↔ 结果行切换时面板不再瞬跳 */
  transition: height .26s cubic-bezier(.2, .8, .2, 1);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, .35);
}
/* 视觉隐藏但保留给辅助技术读取；不用 aria-label，避免 Obsidian 把它当 hover tooltip */
.tk-sr-sr-only {
  position: absolute;
  width: 1px; height: 1px;
  padding: 0; margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.tk-sr-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
}
.tk-sr-head-ico { flex: none; color: var(--text-faint); font-size: 16px; }
.tk-sr-input {
  flex: 1 1 auto;
  min-width: 0;
  box-sizing: border-box;
  border: none;
  box-shadow: none;
  outline: none;
  background: transparent;
  color: var(--text-normal);
  font: inherit;
  font-size: 14px;
  padding: 6px 0;
}
.tk-sr-input:focus { outline: none; box-shadow: none; }
.tk-sr-input::placeholder { color: var(--text-faint); }

/* 图标按钮锁死尺寸，避免主题给 button 的 min-width/padding 把圆钮撑变形 */
.tk-sr-close, .tk-sr-check, .tk-sr-open {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  box-sizing: border-box;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 7px;
  box-shadow: none;
  transition: background .15s ease, color .15s ease;
}
.tk-sr-close {
  width: 30px; height: 30px; min-width: 30px; max-width: 30px; min-height: 30px; max-height: 30px;
  color: var(--text-faint); font-size: 15px;
}
.tk-sr-close:hover { background: var(--background-modifier-hover); color: var(--text-normal); }
.tk-sr-check {
  width: 22px; height: 22px; min-width: 22px; max-width: 22px; min-height: 22px; max-height: 22px;
  color: var(--text-faint); font-size: 17px; line-height: 1;
}
.tk-sr-check:hover { background: var(--background-modifier-hover); color: var(--text-normal); }
/* 完成动画：图标先切成目标态，弹跳一下，再停留 0.5s 由列表移动到另一分组 */
.tk-sr-check.is-pending { animation: tk-sr-check-pop .42s cubic-bezier(.34, 1.56, .64, 1); }
@keyframes tk-sr-check-pop {
  0% { transform: scale(1); }
  40% { transform: scale(1.45); }
  70% { transform: scale(.88); }
  100% { transform: scale(1); }
}
.tk-sr-check.la-check-circle-o { color: var(--text-success); }
.tk-sr-check.la-minus-circle { color: var(--text-error); }
.tk-sr-open {
  width: 28px; height: 28px; min-width: 28px; max-width: 28px; min-height: 28px; max-height: 28px;
  color: var(--text-faint); font-size: 14px;
}
.tk-sr-open:hover { background: var(--background-modifier-hover); color: var(--interactive-accent); }

.tk-sr-results { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 6px; }
.tk-sr-hint { color: var(--text-faint); font-size: 13px; text-align: center; padding: 24px 8px; }
.tk-sr-group-h {
  flex: none;
  padding: 8px 8px 4px;
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .4px;
}
.tk-sr-group-h:not(:first-child) { margin-top: 6px; }
.tk-sr-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 6px;
  border-radius: 8px;
  transition: background .12s ease;
}
.tk-sr-row:hover { background: var(--background-modifier-hover); }
.tk-sr-row.is-pending { background: var(--gold-bg); }
.tk-sr-row.done { color: var(--done-color); opacity: var(--done-opacity); }
.tk-sr-main { flex: 1 1 auto; min-width: 0; }
.tk-sr-title { font-size: 13.5px; line-height: 1.45; overflow-wrap: anywhere; }
/* 命中关键词：v-html 插入的节点不带 scoped 属性，必须用 :deep 穿透；
   同时清掉 <mark> 浏览器默认的黄色底色，改用主题强调色 + 加粗标注 */
:deep(.tk-sr-hit) {
  background: transparent;
  color: var(--interactive-accent);
  font-weight: 700;
}
.tk-sr-desc {
  margin-top: 2px;
  color: var(--text-faint);
  font-size: 12px;
  line-height: 1.45;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.tk-sr-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-faint);
}
.tk-sr-tag { padding: 0 6px; border-radius: 6px; background: var(--background-modifier-hover); }
.tk-sr-foot {
  flex: none;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 12px;
  border-top: 1px solid var(--line);
  font-size: 11px;
  color: var(--text-faint);
}
@media (prefers-reduced-motion: reduce) {
  .tk-sr-panel, .tk-sr-close, .tk-sr-check, .tk-sr-open, .tk-sr-row { transition: none !important; }
  .tk-sr-check.is-pending { animation: none !important; }
}
</style>
