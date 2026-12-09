<template>
  <transition name="tk-side">
    <aside v-if="open" class="tk-side" :class="{ 'side-anim': animating, 'drop-active': dropActive }"
           @dragenter.prevent @dragover.prevent="mode !== 'overdue' && onPanelDragOver"
           @dragleave="mode !== 'overdue' && onPanelDragLeave" @drop.prevent="mode !== 'overdue' && onDropToPool">
      <div class="tk-side-h" :class="{ 'is-overdue': mode === 'overdue' }">
        <i class="la tk-pool-ic" :class="mode === 'overdue' ? 'la-exclamation-circle' : 'la-inbox'"></i>
        <span class="tk-side-h-label">{{ mode === 'overdue' ? $t('app.overdue') : $t('app.todoPool') }}</span>
        <span class="cnt">{{ totalCount }}</span>
        <button v-if="mode === 'overdue'" class="tk-side-postpone" type="button"
                v-tooltip="$t('app.postponeAllTip')" @click.stop="$emit('postpone-all')">{{ $t('app.postponeAllBtn') }}</button>
        <button class="tk-side-close" type="button" :title="$t('app.collapseTodo')" @click="$emit('toggle-panel')"><i class="la la-times"></i></button>
      </div>
      <div class="tk-side-sub">{{ mode === 'overdue' ? $t('app.overdueDragHint') : $t('app.todoPoolSource') }}</div>

      <div class="tk-side-body">
        <div v-if="!hasAny" class="tk-side-empty">{{ $t('app.noTodos') }}</div>

        <!-- 普通待办池：独立事项分组（标题可折叠）；逾期模式：直接平铺，不显示分组标题 -->
        <section v-if="poolTasks.length" class="tk-side-sec" :class="{ 'is-overdue-list': mode === 'overdue' }">
          <div v-if="mode !== 'overdue'" class="tk-side-sec-h" @click="toggleCollapse('__standalone')">
            <i class="la la-chevron-right tk-sec-caret" :class="{ open: !isCollapsed('__standalone') }"></i>
            <i class="la la-sticky-note tk-sec-ic"></i>
            <span class="tk-side-sec-title">{{ $t('app.standalone') }}</span>
            <span class="cnt">{{ poolTasks.length }}</span>
          </div>
          <div v-show="mode === 'overdue' || !isCollapsed('__standalone')" class="tk-side-list">
            <div v-for="t in poolTasks" :key="t.guid" class="tk-side-item"
                 :class="{ dragging: dragGuid === t.guid, 'is-overdue': mode === 'overdue' }"
                 v-tooltip="dragTooltip(t)" draggable="true"
                 @dragstart="$emit('drag-start', t, $event)"
                 @dragend="$emit('drag-end')"
                 @click="$emit('open-task', t, $event)">
              <i class="tk-check" :class="[{ done: t.completed }, statusIcon(t)]" ></i>
              <template v-if="mode === 'overdue'">
                <div class="tk-side-item-left">
                  <span class="tk-side-sum" v-html="richSummaryNoTags(t)" @click="$emit('rich-click', $event)"></span>
                  <span v-if="taskTags(t).length" class="tk-side-tags">
                    <span v-for="tag in taskTags(t)" :key="tag" class="tk-tag" :style="tagChipStyle(tag)">#{{ tag }}</span>
                  </span>
                </div>
                <div v-if="t.dueAt" class="tk-side-item-right">
                  <span class="tk-side-date">{{ dateText(t) }}</span>
                  <span v-if="timeText(t)" class="tk-side-time">{{ timeText(t) }}</span>
                </div>
              </template>
              <template v-else>
                <span class="tk-side-sum" v-html="richSummary(t)" @click="$emit('rich-click', $event)"></span>
              </template>
            </div>
          </div>
        </section>

        <!-- 清单文件：按文件名成块（含待办数量，可折叠），文件内再按 ### 标题分组（含每组数量，可折叠） -->
        <section v-for="f in clFiles" :key="f.key" class="tk-side-sec">
          <div class="tk-side-sec-h" @click="toggleCollapse(f.key)">
            <i class="la la-chevron-right tk-sec-caret" :class="{ open: !isCollapsed(f.key) }"></i>
            <i class="la la-file-text-o tk-file-ic"></i>
            <span class="tk-side-sec-title">{{ f.name }}</span>
            <span class="cnt">{{ f.total }}</span>
          </div>
          <div v-show="!isCollapsed(f.key)">
            <div v-for="g in f.groups" :key="g.id" class="tk-side-group">
              <div class="tk-side-g-h" @click="toggleCollapse(gk(f, g))">
                <i class="la la-chevron-right tk-sec-caret" :class="{ open: !isCollapsed(gk(f, g)) }"></i>
                <span>{{ g.title || $t('app.ungrouped') }}</span>
                <span class="cnt">{{ g.tasks.length }}</span>
              </div>
              <div v-show="!isCollapsed(gk(f, g))" class="tk-side-list">
                <div v-for="t in g.tasks" :key="t.guid" class="tk-side-item"
                     :class="{ dragging: dragGuid === t.guid }"
                     v-tooltip="dragTooltip(t)" draggable="true"
                     @dragstart="$emit('drag-start', t, $event)"
                     @dragend="$emit('drag-end')"
                     @click="$emit('open-task', t, $event)">
                  <i class="tk-check" :class="[{ done: t.completed }, statusIcon(t)]" ></i>
                  <span class="tk-side-sum" v-html="richSummary(t)" @click="$emit('rich-click', $event)"></span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </aside>
  </transition>
</template>

<script>
// 待办侧栏（周/日视图与月视图共用）：待办池。
// 仅展示【无日期】待办（含清单），去掉了原来的「所有待办（含日期）」分页：
//   - 「独立事项」：来自收件箱文件、未归入任何清单的无日期待办；标题右侧「?」悬停显示来源说明；
//   - 清单文件：每个清单按文件名成块（含待办数量），文件内再按 ### 标题分组（含每组数量）。
// 每一类（独立事项 / 清单文件 / 分组）标题可点击折叠；折叠状态仅本次视图存活（切换视图会重置）。
// 任务池与清单列表由父级经 props 下发；勾选 / 打开 / 拖拽等交互经事件交还父级。
import {
  statusIcon, renderInlineHtml, plainInline, richSummaryNoTags,
  splitSummary, tagChipStyle, dateText, timeText
} from '../composables/tasks-logic.js';
import { Tasks } from '../composables/useTasks.js';

export default {
  name: 'TodoSidePanel',
  props: {
    // 是否展开（父级 todoPanelOpen 控制整块面板的开合）
    open: { type: Boolean, default: false },
    // 全部任务池（父级 load 后下发；不含清单内无日期任务）
    tasks: { type: Array, default: () => [] },
    // 清单列表（用于读取各清单内的无日期任务）
    checklists: { type: Array, default: () => [] },
    // 正在拖拽的任务 guid（高亮用）
    dragGuid: { type: String, default: '' },
    // 正在拖拽的任务对象（落点清日期用）
    dragTask: { type: Object, default: null },
    // pool=无日期待办池；overdue=直接展示传入的已过期任务（日程视图页面内嵌待办池）
    mode: { type: String, default: 'pool' }
  },
  emits: ['toggle-panel', 'open-task', 'drag-start', 'drag-end', 'rich-click', 'saved', 'error', 'postpone-all'],
  // 注册进宿主的侧栏注册表：任务落盘后宿主经 refreshIfVisible 广播刷新缓存。
  // 本组件实例分布在 WeekDayView / TaskMonthView 内，父级 $refs 直达不可靠，故走 provide/inject。
  // plugin 由根 vueApp provide，用于读取收件箱文件路径（独立事项来源说明）。
  inject: ['registerTodoPanel', 'unregisterTodoPanel', 'plugin'],
  data() {
    return {
      // 各清单文件：{ key, name, total, groups:[{ id, title, tasks }] }（仅含无日期待办）
      clFiles: [],
      clLoaded: false,            // 清单无日期任务是否已加载（仅首次懒加载）
      // 入场动画标记（一次性，700ms 后摘掉）
      animating: false,
      // 折叠的类别 key 列表（独立事项 '__standalone'、清单文件 f.key、分组 f.key::g.id）
      collapsedKeys: [],
      // 拖拽悬停于待办池（放置即清除日期）时的高亮标记
      dropActive: false
    };
  },
  computed: {
    // 独立事项：任务池内无日期、未完成且未取消的项（即收件箱文件中的待办）；
    // 仅显示顶层任务，排除子任务（子任务 indent > 0，随父任务一起管理）
    poolTasks() {
      if (this.mode === 'overdue') return this.tasks.filter((t) => !t.completed && !t.cancelled);
      return this.tasks.filter((t) => !t.dueAt && !t.completed && !t.cancelled && !(t.indent > 0));
    },
    // 是否还有任何待办（控制空态显隐）
    hasAny() {
      return this.poolTasks.length > 0 || this.clFiles.length > 0;
    },
    // 待办池总计数（独立事项 + 各清单文件之和）
    totalCount() {
      const cl = this.clFiles.reduce((s, f) => s + f.total, 0);
      return this.poolTasks.length + cl;
    },
    // 收件箱文件路径（用于「独立事项」来源说明）
    inboxPath() {
      const p = this.plugin && this.plugin.settings && this.plugin.settings.inboxFile;
      return p || 'DadaTodoList.md';
    }
  },
  mounted() {
    if (this.registerTodoPanel) this.registerTodoPanel(this);
  },
  watch: {
    // 面板展开时播放入场动画，并懒加载清单无日期任务。
    // immediate：视图切换（周↔日经 :key 重建、月视图换容器）会重挂载本组件，
    // 若挂载时面板已处于展开状态，open 不会发生变化，必须在初始时也触发一次加载，
    // 否则重挂载后无日期列表为空
    open: {
      immediate: true,
      handler(open) {
        clearTimeout(this._animTimer);
        if (!open) { this.animating = false; return; }
        this.animating = true;
        this._animTimer = setTimeout(() => { this.animating = false; }, 700);
        this.loadClNoDate();
      }
    }
  },
  beforeUnmount() {
    clearTimeout(this._animTimer);
    if (this.unregisterTodoPanel) this.unregisterTodoPanel(this);
  },
  methods: {
    // 某类别是否折叠
    isCollapsed(key) { return this.collapsedKeys.indexOf(key) !== -1; },
    // 切换某类别折叠状态
    toggleCollapse(key) {
      const i = this.collapsedKeys.indexOf(key);
      if (i === -1) this.collapsedKeys.push(key);
      else this.collapsedKeys.splice(i, 1);
    },
    // 分组稳定 key（文件 key + 分组 id）
    gk(f, g) { return f.key + '::' + g.id; },
    byDue(a, b) { return (a.dueAt || Infinity) - (b.dueAt || Infinity); },
    // 首次懒加载清单无日期任务（按清单文件 → ### 标题 分组，仅保留无日期待办）
    loadClNoDate() {
      if (this.mode === 'overdue') { this.clLoaded = true; this.clFiles = []; return; }
      if (this.clLoaded) return;
      this.clLoaded = true;
      this.readClNoDate();
    },
    // 重新读取清单无日期任务（任务改期 / 完成后调用，刷新缓存避免滞留）
    async refreshClNoDate() { await this.readClNoDate(); },
    // 面板可见或已加载过缓存时刷新（供宿主在任务落盘后广播调用）
    refreshIfVisible() {
      if (this.mode === 'overdue') return;
      if (this.open) this.refreshClNoDate();
      else if (this.clLoaded) this.refreshClNoDate();
    },
    async readClNoDate() {
      try {
        const lists = this.checklists.length ? this.checklists : await Tasks.loadChecklists();
        const files = [];
        for (const c of lists) {
          const r = await Tasks.loadChecklistGroups(c.key);
          const groups = (r.groups || [])
            .map((g) => ({
              id: g.title || '__ungrouped',
              title: g.title,
              tasks: g.tasks.filter((t) => !t.dueAt && !t.completed && !t.cancelled && !(t.indent > 0))
            }))
            .filter((g) => g.tasks.length);
          const total = groups.reduce((s, g) => s + g.tasks.length, 0);
          if (total) files.push({ key: c.key, name: r.name || c.name, total, groups });
        }
        this.clFiles = files;
      } catch (e) { /* 加载失败不影响其余功能 */ }
    },
    // Obsidian tooltip：只显示任务标题，不拼接拖拽提示
    dragTooltip(t) { return plainInline(t && t.summary); },
    // 逾期列表：标题/标签分行，日期/时间分行；模板不能直接访问模块导入，故在此转一层
    richSummaryNoTags(t) { return richSummaryNoTags(t); },
    taskTags(t) { return splitSummary(t && t.summary).tags || []; },
    tagChipStyle(name) { return tagChipStyle(name); },
    dateText(t) { return dateText(t); },
    timeText(t) { return timeText(t); },
    // 标题渲染：把 [文本](链接) 与 #标签 解析为可点击链接 / 样式化标签
    richSummary(t) {
      return renderInlineHtml(t && t.summary);
    },
    statusIcon(t) { return statusIcon(t); },
    // 拖拽悬停待办池：标记高亮并允许放置
    onPanelDragOver(e) {
      this.dropActive = true;
      if (e && e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    },
    // 离开待办池（且不是进入其子元素）时取消高亮
    onPanelDragLeave(e) {
      if (!e || !e.currentTarget || !e.relatedTarget || !e.currentTarget.contains(e.relatedTarget)) {
        this.dropActive = false;
      }
    },
    // 把任务拖回待办池：清除其日期（含跨日起始锚点 startAt），使其回到无日期池。
    // 任务对象优先用父级下发的 dragTask；若因 prop 传递滞后等原因取不到，
    // 则从拖拽数据里取 guid 兜底（updateTask 为 patch 模式，仅需 guid 即可清除）。
    async onDropToPool(e) {
      let t = this.dragTask;
      if ((!t || !t.guid) && e && e.dataTransfer) {
        const guid = e.dataTransfer.getData('text/plain');
        if (guid) t = { guid };
      }
      this.dropActive = false;
      this.$emit('drag-end');
      if (!t || !t.guid) return;
      try {
        await Tasks.updateTask(t.guid, {
          dueAt: null, dueAllDay: false, dueEndAt: null, startAt: null
        });
        this.$emit('saved');
      } catch (err) {
        this.$emit('error', this.$t('app.clearDateFail') + (err && err.message || err));
      }
    }
  }
};
</script>
