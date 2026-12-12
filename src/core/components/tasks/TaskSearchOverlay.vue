<template>
  <!-- Teleport 到 body：浮层要覆盖整个 Obsidian 窗口，而非只占插件面板；
       .task-app 的 container-type 会让内部的 fixed 相对容器，必须脱离它。 -->
  <Teleport to="body">
  <div class="tk-sr-mask" @click.self="$emit('close')">
    <div class="tk-sr-panel" role="dialog" aria-modal="true" aria-labelledby="tk-sr-title">
      <!-- 用隐藏标题提供无障碍名称：Obsidian 会把 aria-label 当作全局 hover tooltip（默认在下方），
           面板上直接写 aria-label 会让 hover 搜索框也弹出「搜索任务」提示。 -->
      <span id="tk-sr-title" class="tk-sr-sr-only">{{ $t('app.searchTasks') }}</span>
      <div class="tk-sr-head">
        <i class="la la-search tk-sr-head-ico"></i>
        <input ref="input" v-model="query" class="tk-sr-input" type="text"
               :placeholder="$t('app.searchPlaceholder')" autocomplete="off" spellcheck="false" />
        <button class="tk-sr-close" type="button" v-tooltip="$t('app.close')" @click="$emit('close')">
          <i class="la la-times"></i>
        </button>
      </div>

      <div class="tk-sr-results">
        <div v-if="!query.trim()" class="tk-sr-hint">{{ $t('app.searchHint') }}</div>
        <template v-else>
          <div v-if="!rows.length" class="tk-sr-hint">{{ $t('app.searchNoResult') }}</div>
          <template v-for="group in groups" :key="group.key">
            <div v-if="group.rows.length" class="tk-sr-group-h">{{ $t(group.labelKey) }}</div>
            <transition-group v-if="group.rows.length" name="tk-sr" tag="div" class="tk-sr-list" appear>
              <div v-for="row in group.rows" :key="row.task.guid" class="tk-sr-row" :class="{ done: row.task.completed || row.task.cancelled }">
                <button class="tk-sr-check" :class="statusIcon(row.task)" type="button"
                        v-tooltip="row.task.completed ? $t('app.markUndone') : $t('app.markDone')"
                        @click="$emit('toggle', row.task)"></button>
                <div class="tk-sr-main">
                  <div class="tk-sr-title" v-html="row.titleHtml" @click="onRichClick"></div>
                  <div v-if="row.descHtml" class="tk-sr-desc" v-html="row.descHtml"></div>
                  <div class="tk-sr-meta">
                    <span v-if="when(row.task)" class="tk-sr-when">{{ when(row.task) }}</span>
                    <span v-for="tag in row.tags" :key="tag.name" class="tk-sr-tag" :style="tagChipStyle(tag.name)" v-html="tag.html"></span>
                  </div>
                </div>
                <button class="tk-sr-open" type="button" v-tooltip="$t('app.ctxOpenFile')"
                        @click="$emit('open-file', row.task)">
                  <i class="la la-external-link-alt"></i>
                </button>
              </div>
            </transition-group>
          </template>
        </template>
      </div>

      <div v-if="results.length" class="tk-sr-foot">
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
    return { query: '', MAX: 100 };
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
    }
  },
  mounted() {
    window.addEventListener('keydown', this.onKeydown);
    this.$nextTick(() => { if (this.$refs.input) this.$refs.input.focus(); });
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown);
  },
  methods: {
    statusIcon(t) { return statusIcon(t); },
    richSummaryNoTags(t) { return richSummaryNoTags(t); },
    tagChipStyle(tag) { return tagChipStyle(tag); },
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
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: rgba(0, 0, 0, .32);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.tk-sr-panel {
  width: min(620px, 100%);
  max-height: min(560px, 86%);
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
.tk-sr-row.done { color: var(--done-color); opacity: var(--done-opacity); }
/* 结果列表过渡：新增行淡入上滑、顺序变化平滑移动；离开只淡出，避免列表高度跳动。
   必须放在 .tk-sr-row 之后：两者同为单类选择器，其 transition 会覆盖这里的设置。 */
.tk-sr-enter-active { transition: opacity .22s ease, transform .22s cubic-bezier(.2, .8, .2, 1); }
.tk-sr-leave-active { transition: opacity .15s ease; }
.tk-sr-move { transition: transform .22s cubic-bezier(.2, .8, .2, 1); }
.tk-sr-enter-from { opacity: 0; transform: translateY(8px); }
.tk-sr-leave-to { opacity: 0; }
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
  .tk-sr-close, .tk-sr-check, .tk-sr-open, .tk-sr-row,
  .tk-sr-enter-active, .tk-sr-leave-active, .tk-sr-move { transition: none !important; }
}
</style>
