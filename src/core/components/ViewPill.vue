<template>
  <!-- 底部悬浮视图切换胶囊（horizontal 菜单样式，保持原逻辑不变）。
       仍用 .tk-viewpill 包裹：该层为 position:absolute / height:0 / pointer-events:none，
       仅承载固定的底部胶囊模块，逻辑不受影响。 -->
  <div class="tk-viewpill" v-if="!vertical">
    <!-- 模块一：横向（展开态，居中胶囊） -->
    <transition name="tk-pill">
      <div class="tk-module-h tk-capsule" v-if="!collapsed" key="h">
        <div class="tk-module-h-items">
          <button class="tk-viewpill-item tk-viewpill-search" type="button"
                  v-tooltip="{ text: $t('app.search'), placement: 'top' }" @click="$emit('open-search')">
            <lucide-icon class="vp-ico" name="search"></lucide-icon>
          </button>
          <button v-for="v in flatItems" :key="v.key" type="button" draggable="true"
                  class="tk-viewpill-item" :class="{ on: view === v.key, 'menu-drag-over': menuDragOverKey === v.key }"
                  v-tooltip="{ text: $t(v.labelKey), placement: 'top' }"
                  @click="$emit('switch-view', v.key)"
                  @dragstart="onMenuDragStart(v.key, $event)" @dragover="onMenuDragOver(v.key, $event)"
                  @dragleave="onMenuDragLeave(v.key)" @drop="onMenuDrop(v.key, $event)" @dragend="onMenuDragEnd">
            <lucide-icon class="vp-ico" :name="v.icon"></lucide-icon><span class="vp-label">{{ $t(v.labelKey) }}</span>
          </button>
          <span class="tk-pill-sep"></span>
          <button class="tk-viewpill-item tk-viewpill-settings" type="button"
                  v-tooltip="{ text: $t('app.settings'), placement: 'top' }" @click="openSettings">
            <lucide-icon class="vp-ico" name="settings"></lucide-icon><span class="vp-label">{{ $t('app.settings') }}</span>
          </button>
        </div>
        <button class="tk-viewpill-toggle" type="button"
                v-tooltip="{ text: $t('app.collapseViews'), placement: 'top' }" @click="toggleCollapsed">
          <lucide-icon class="vp-ico" name="chevrons-left-right"></lucide-icon>
        </button>
      </div>
    </transition>

    <!-- 模块二：竖向（折叠态，右下角圆钮 + hover 竖排列表） -->
    <transition name="tk-pill-v">
      <div class="tk-module-v" v-if="collapsed" key="v">
        <div class="tk-module-v-pill tk-capsule">
          <button class="tk-viewpill-toggle" type="button"
                  v-tooltip="{ text: $t('app.expandViews'), placement: 'left' }" @click="toggleCollapsed">
            <lucide-icon class="vp-ico" name="chevrons-left-right"></lucide-icon>
          </button>
        </div>
        <div class="tk-pill-v">
          <div class="tk-pill-v-inner">
            <button class="tk-viewpill-item tk-viewpill-search" type="button"
                    v-tooltip="{ text: $t('app.search'), placement: 'left' }" @click="$emit('open-search')">
              <lucide-icon class="vp-ico" name="search"></lucide-icon>
            </button>
            <button v-for="v in flatItems" :key="v.key" type="button" draggable="true"
                    class="tk-viewpill-item" :class="{ on: view === v.key, 'menu-drag-over': menuDragOverKey === v.key }"
                    v-tooltip="{ text: $t(v.labelKey), placement: 'left' }"
                    @click="$emit('switch-view', v.key)"
                    @dragstart="onMenuDragStart(v.key, $event)" @dragover="onMenuDragOver(v.key, $event)"
                    @dragleave="onMenuDragLeave(v.key)" @drop="onMenuDrop(v.key, $event)" @dragend="onMenuDragEnd">
              <lucide-icon class="vp-ico" :name="v.icon"></lucide-icon><span class="vp-label">{{ $t(v.labelKey) }}</span>
            </button>
            <button class="tk-viewpill-item tk-viewpill-settings" type="button"
                    v-tooltip="{ text: $t('app.settings'), placement: 'left' }" @click="openSettings">
              <lucide-icon class="vp-ico" name="settings"></lucide-icon><span class="vp-label">{{ $t('app.settings') }}</span>
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>

  <!-- 左侧固定「可展开/收起」竖向菜单（vertical 菜单样式；基础版与 Pro 共用，体验一致）。
       关键：必须直接作为 .task-app 的子节点，脱离 .tk-viewpill（其 height:0 会让内部
       absolute 轨道塌缩为 0 高度而不可见）。.task-app 为 position:relative 全高，
       故 top:0;bottom:0 才能铺满左侧；收起=仅图标竖栏，展开=图标+文字面板。 -->
  <div v-else class="tk-pro-rail" :class="{ collapsed: railCollapsed }">
    <div class="tk-pro-rail-items">
      <button class="tk-pro-rail-item tk-viewpill-search" type="button"
              v-tooltip="{ text: $t('app.search'), placement: 'right' }"
              @click="$emit('open-search')">
        <lucide-icon class="vp-ico" name="search"></lucide-icon>
      </button>
      <template v-for="(g, gi) in groups" :key="gi">
        <div v-if="gi > 0" class="tk-pro-rail-sep"></div>
        <div v-if="g.label" class="tk-pro-rail-group-h">{{ $t(g.label) }}</div>
        <button v-for="v in g.items" :key="v.key" type="button" draggable="true"
                class="tk-pro-rail-item" :class="{ on: view === v.key, 'menu-drag-over': menuDragOverKey === v.key }"
                v-tooltip="railCollapsed ? { text: $t(v.labelKey), placement: 'right' } : null"
                @click="$emit('switch-view', v.key)"
                @dragstart="onMenuDragStart(v.key, $event)" @dragover="onMenuDragOver(v.key, $event)"
                @dragleave="onMenuDragLeave(v.key)" @drop="onMenuDrop(v.key, $event)" @dragend="onMenuDragEnd">
          <lucide-icon class="vp-ico" :name="v.icon"></lucide-icon>
          <span class="vp-label">{{ $t(v.labelKey) }}</span>
        </button>
      </template>
    </div>
    <!-- 折叠 / 展开：位于设置上方，与设置按钮同款样式；整组动作按钮置底，与上方导航以分隔线隔开 -->
    <button class="tk-pro-rail-item tk-pro-rail-toggle" type="button"
            v-tooltip="railCollapsed ? { text: $t('app.expandViews'), placement: 'right' } : null"
            @click="$emit('update:rail-collapsed', !railCollapsed)">
      <lucide-icon class="vp-ico" name="chevrons-left-right"></lucide-icon>
      <span class="vp-label">{{ $t('app.collapseViews') }}</span>
    </button>
    <!-- 设置：左侧导航最下方，点击打开插件设置页（基础版 / Pro 共用） -->
    <button class="tk-pro-rail-item tk-pro-rail-settings" type="button"
            v-tooltip="railCollapsed ? { text: $t('app.settings'), placement: 'right' } : null"
            @click="openSettings">
      <lucide-icon class="vp-ico" name="settings"></lucide-icon>
      <span class="vp-label">{{ $t('app.settings') }}</span>
    </button>
  </div>

  <!-- 窄面板（面板宽 ≤480px，含手机）：全宽底部 tab 栏。
       与上面两种菜单并列渲染，纯 CSS 按容器宽度切换显隐；不受 vertical 设置限制。 -->
  <div class="tk-bottomtabs">
    <button class="tk-btab" type="button" @click="$emit('open-search')">
      <lucide-icon class="vp-ico" name="search"></lucide-icon><span>{{ $t('app.search') }}</span>
    </button>
    <button v-for="v in flatItems" :key="v.key" type="button"
            class="tk-btab" :class="{ 'on': view === v.key }"
            @click="$emit('switch-view', v.key)">
      <lucide-icon class="vp-ico" :name="v.icon"></lucide-icon><span>{{ $t(v.labelKey) }}</span>
    </button>
    <button class="tk-btab" type="button" @click="openSettings">
      <lucide-icon class="vp-ico" name="settings"></lucide-icon><span>{{ $t('app.settings') }}</span>
    </button>
  </div>
</template>

<script>
// 底部悬浮视图切换胶囊：从 TaskTopBar 的下拉抽离为独立组件，平铺全部视图。
// 宽度响应由父容器（.task-app）的 container-type 提供，见 tasks-shared.css 的 @container 规则。
import LucideIcon from './LucideIcon.vue';
import { VIEW_MENU_ITEMS } from '../composables/viewMenu.js';

export default {
  name: 'ViewPill',
  components: { LucideIcon },
  props: {
    // 当前视图 key：four / day / month / agenda / cl / all
    view: { type: String, required: true },
    // 是否竖向菜单模式：true 时渲染左侧固定菜单（取代底部胶囊）；由设置项 menuStyle 控制
    vertical: { type: Boolean, default: false },
    // 左侧菜单折叠态（由父组件持有并持久化）：true=收起(仅图标)，false=展开(图标+文字)
    railCollapsed: { type: Boolean, default: true },
    // 插件实例：用于打开本插件设置页（由父组件 TasksApp 传入，确保 this.plugin 可用）
    plugin: { type: Object, default: null },
    // 菜单视图项（已按设置排序并过滤隐藏）：ViewPill 只负责渲染与拖拽，顺序/显隐由设置决定；
    // 缺省（未传或为空）回退为全部视图按默认顺序
    menuItems: { type: Array, default: null }
  },
  emits: ['switch-view', 'update:rail-collapsed', 'reorder-menu', 'open-search'],
  data() {
    return {
      // 内部折叠态（竖向菜单收起 / 展开）
      collapsed: this.loadCollapsed(),
      // 菜单拖拽排序的临时状态：正在拖拽的视图 key / 拖拽悬停目标 key
      dragMenuKey: '',
      menuDragOverKey: ''
    };
  },
  created() {
    this.collapsed = this.loadCollapsed();
  },
  computed: {
    // 菜单视图项：优先用设置传入的 menuItems（已排序 + 已过滤隐藏），否则回退全部视图默认顺序
    resolvedItems() {
      return (Array.isArray(this.menuItems) && this.menuItems.length) ? this.menuItems : VIEW_MENU_ITEMS;
    },
    // 视图分组：基础视图恒为一组（label 为 null 不渲染分组头）；供左侧竖向菜单遍历，
    // 横向胶囊 / 折叠列表由 flatItems 扁平排布。
    groups() {
      return [{ label: null, items: this.resolvedItems }];
    },
    // 横向胶囊 / 竖向折叠列表沿用扁平排布（分组头在窄行内容易拥挤）；仅左侧竖栏渲染分组头
    flatItems() {
      const out = [];
      for (const g of this.groups) for (const it of (g.items || [])) out.push(it);
      return out;
    }
  },
  methods: {
    loadCollapsed() {
      try { return window.localStorage.getItem('tk-viewpill-collapsed') === '1'; }
      catch (e) { return false; }
    },
    saveCollapsed(v) {
      try { window.localStorage.setItem('tk-viewpill-collapsed', v ? '1' : '0'); }
      catch (e) { /* 忽略存储不可用时异常 */ }
    },
    // 点击收起/展开：翻转后立即落盘，不依赖 watch
    toggleCollapsed() {
      this.collapsed = !this.collapsed;
      this.saveCollapsed(this.collapsed);
    },
    // ===== 菜单拖拽排序：拖起某视图 → 悬停到另一视图上 → 松手即调序 =====
    // 顺序变更不在本组件内修改，统一上抛 reorder-menu(dragKey, overKey)，由父组件写设置并持久化
    onMenuDragStart(key, e) {
      this.dragMenuKey = key;
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', key); } catch (err) { /* 忽略 */ }
      }
    },
    onMenuDragOver(key, e) {
      if (!this.dragMenuKey || this.dragMenuKey === key) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      this.menuDragOverKey = key;
    },
    onMenuDragLeave(key) {
      if (this.menuDragOverKey === key) this.menuDragOverKey = '';
    },
    onMenuDrop(key, e) {
      e.preventDefault();
      const drag = this.dragMenuKey || (e.dataTransfer && e.dataTransfer.getData('text/plain')) || '';
      this.dragMenuKey = '';
      this.menuDragOverKey = '';
      if (drag && drag !== key) this.$emit('reorder-menu', drag, key);
    },
    onMenuDragEnd() {
      this.dragMenuKey = '';
      this.menuDragOverKey = '';
    },
    // 打开本插件的设置页：先 open() 打开设置面板（任何 Obsidian 版本都支持），
    // 再尽力 openTabById 直接定位到本插件 Tab；个别旧版本无该方法则忽略，仍停在设置首页。
    // id 取 manifest.id（即 dada-todo-list）
    openSettings() {
      const plugin = this.plugin;
      const app = plugin && plugin.app;
      const s = app && app.setting;
      const id = plugin && plugin.manifest && plugin.manifest.id;
      if (!s) return;
      try { s.open(); } catch (e) { /* 忽略 */ }
      try { if (typeof s.openTabById === 'function') s.openTabById(id); } catch (e) { /* 忽略 */ }
    }
  }
};
</script>

<style scoped>
/* ===== 容器：仅作定位上下文，自身不渲染样式 ===== */
.tk-viewpill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 0;
  z-index: 20;
  pointer-events: none;
}

/* ===== 胶囊外壳：横向模块与竖向钮外壳共用的半透明毛玻璃胶囊（圆角 + 阴影 + 内边距） ===== */
.tk-capsule {
  display: inline-flex;
  align-items: center;
  padding: 6px 8px;
  background: var(--panel);            /* 兜底：不支持 color-mix 时回退为实色 */
  background: var(--tk-pill-bg);
  border-radius: 999px;
  box-shadow: var(--tk-pill-shadow);
  backdrop-filter: blur(10px) saturate(2);
  -webkit-backdrop-filter: blur(10px) saturate(2);
  pointer-events: auto;
}

/* ===== 模块一：横向（展开态，居中胶囊） ===== */
.tk-module-h {
  position: absolute;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  transform-origin: right center;
  gap: 2px;
}
/* 横向模块离开 / 进入：以右侧圆钮为锚点缩成圆 + 右移 + 渐隐（仅横向）。
   关键 transform-origin:right，使收缩朝右、而非对称朝中间收。 */
.tk-pill-enter-active,
.tk-pill-leave-active,
.tk-pill-v-enter-active,
.tk-pill-v-leave-active {
  transition: opacity .3s ease, transform .32s cubic-bezier(.4, 0, .2, 1);
}
/* 过渡期间关闭毛玻璃：backdrop-filter 需逐帧重新采样背景，叠加 transform 会明显掉帧；
   动画结束后自动恢复原有模糊外观（.tk-capsule 上的规则）。 */
.tk-pill-enter-active,
.tk-pill-leave-active,
.tk-pill-v-enter-active .tk-capsule,
.tk-pill-v-leave-active .tk-capsule {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
.tk-pill-leave-to,
.tk-pill-enter-from {
  opacity: 0;
  transform: translateX(calc(-50% + 30px)) scale(.1);
}
/* 竖向模块进入 / 离开：进入时从左往右滑入（起点在左侧 30px 处）+ 渐显；
   离开时反向滑出 + 渐隐。竖向模块无 translateX 基线，故直接以 0 为终点。 */
.tk-pill-v-enter-from,
.tk-pill-v-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}
/* 视图按钮包裹层（仅结构区分，无特殊动画；收缩交由上方模块整体 scale） */
.tk-module-h-items {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

/* ===== 模块二：竖向（折叠态，右下角圆钮 + hover 竖排列表） =====
   收起钮与列表为两个独立面板（各自背景/阴影），不再融合成一个面板。 */
.tk-module-v {
  position: absolute;
  bottom: 32px;
  right: 16px;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-end;
  pointer-events: auto;
}
/* 收起钮外壳：复用 .tk-capsule 白胶囊；仅额外居中（钮本身透明、由外壳提供白色填充），
   保证横竖两个切换钮的外观/尺寸一致。 */
.tk-module-v-pill { justify-content: center; }

/* 竖排菜单：hover 时仅用 opacity + transform 展开。
   原先动画 grid-template-rows / max-width 会逐帧触发布局，叠加毛玻璃重绘导致明显卡顿；
   现在只走合成层动画，面板在隐藏时占位不影响底部圆钮（容器 bottom 锚定）。 */
.tk-pill-v {
  display: block;
  width: max-content;
  max-width: 1000px;
  opacity: 0;
  transform: translateY(8px) scale(.96);
  transform-origin: bottom right;
  overflow: hidden;
  pointer-events: none;
  margin-bottom: 6px;            /* 与下方圆钮面板留间隙，显出「分开」 */
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: var(--tk-pill-shadow);
  will-change: opacity, transform;
  transition: opacity .18s ease, transform .22s cubic-bezier(.4, 0, .2, 1);
}
.tk-pill-v-inner {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  min-height: 0;
  overflow: hidden;
  padding: 6px;
}
.tk-pill-v .tk-viewpill-item { justify-content: center; width: 100%; padding: 8px 12px; }
.tk-module-v:hover .tk-pill-v {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

/* ===== 切换项 / 按钮 通用 ===== */
.tk-viewpill-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: none;
  background: transparent;
  color: var(--text-normal);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 14px;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: none;
  white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.vp-ico { display: inline-flex; align-items: center; justify-content: center; font-size: 16px; flex: none; }
.vp-ico :deep(svg) { width: 1em; height: 1em; }
.tk-viewpill-item .vp-ico { width: 18px; height: 18px; }
.tk-viewpill-toggle .vp-ico { width: 18px; height: 18px; }
/* 底部菜单仅展示图标：名称由 Obsidian 自带 tooltip 在 hover 时显示；左侧竖栏不受此规则影响 */
.tk-viewpill .vp-label { display: none; }
/* 底部菜单图标按钮锁成正圆：主题给 button 的 padding/min-width 会把固定尺寸撑成椭圆，
   必须 padding:0 + box-sizing:border-box + min/max 宽高全套锁死（折叠竖排列表同款）。 */
.tk-viewpill .tk-viewpill-item {
  box-sizing: border-box;
  width: 34px; height: 34px;
  min-width: 34px; max-width: 34px; min-height: 34px; max-height: 34px;
  padding: 0;
  gap: 0;
  justify-content: center;
  border-radius: 50%;
}
.tk-viewpill-item:not(.on):hover { background: var(--gold-bg); color: var(--ink); }
/* 当前视图：淡金底 + 金字（弱化实心金块的突兀感，仅以颜色/字重区分，不抢眼） */
.tk-viewpill-item.on { background: var(--gold-bg); color: var(--gold); font-weight: 700; }
/* 拖拽排序：悬停目标项描一圈金虚线，提示松手落点 */
.tk-viewpill-item.menu-drag-over { box-shadow: inset 0 0 0 2px var(--gold); }

/* 收起 / 展开按钮（两模块各一枚，图标方向不同） */
.tk-viewpill-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 34px;
  height: 34px;
  min-width: 34px; max-width: 34px; min-height: 34px; max-height: 34px;
  padding: 0;
  border-radius: 50%;
  flex: none;
  border: none;
  background: transparent;
  color: var(--text-normal);
  cursor: pointer;
  transition: background .15s ease, color .15s ease;
}
.tk-viewpill-toggle:hover { background: var(--gold-bg); color: var(--ink); }

@media (prefers-reduced-motion: reduce) {
  .tk-module-h, .tk-pill-v, .tk-viewpill-item, .tk-viewpill-toggle,
  .tk-pill-enter-active, .tk-pill-leave-active,
  .tk-pill-v-enter-active, .tk-pill-v-leave-active { transition: none !important; }
}

/* ===== 左侧固定竖向菜单（vertical 菜单样式，可展开/收起） ===== */
/* 固定在视图左缘，整高竖栏；收起态仅图标、展开态图标+文字。
   宽度与 TasksApp 的 .task-app 左内边距同速动画，保证内容不被遮挡 */
.tk-pro-rail {
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 44px;                 /* 收起态：仅图标竖栏 */
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 12px 0;
  background: var(--panel-2);
  border-right: 1px solid var(--line);
  z-index: 15;
  overflow: hidden;
  transition: width .28s cubic-bezier(.4, 0, .2, 1);
}
.tk-pro-rail:not(.collapsed) { width: 124px; }   /* 展开态：图标 + 文字面板（加宽以容纳中英文标签，避免裁剪/错位） */
/* 底部「折叠」按钮：复用 .tk-pro-rail-item 样式（与设置按钮同款：图标+文字、hover 金底、圆角 9px）；
   顶部加分隔线 + 间距，与上方导航隔开，整组动作按钮（折叠+设置）置于底部 */
.tk-pro-rail-toggle { flex: none; margin-top: 10px; border-top: 1px solid var(--line); }
.tk-pro-rail-items {
  flex: 1 1 auto; min-height: 0;
  display: flex; flex-direction: column; gap: 4px;
  padding: 0 6px; justify-content: flex-start;
}
/* 左侧竖栏分组标题（无标签则不出）；收起态隐藏文字标题 */
.tk-pro-rail-group-h {
  font-size: 10.5px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase;
  color: var(--text-faint); padding: 12px 12px 4px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; flex: none;
}
.tk-pro-rail.collapsed .tk-pro-rail-group-h { display: none; }
/* 折叠态：文字标题隐藏后，用横线分隔每个分组（首个分组前不画）；展开态标题已作分隔，故隐藏 */
.tk-pro-rail-sep { display: none; }
.tk-pro-rail.collapsed .tk-pro-rail-sep {
  display: block; height: 0; border-top: 1px solid var(--line);
  margin: 6px 10px; flex: none;
}
.tk-pro-rail-item {
  display: inline-flex; align-items: center; gap: 10px;
  width: 100%; box-sizing: border-box;
  border: none; background: transparent; color: var(--text-normal);
  font-family: inherit; font-size: 13px; font-weight: 600;
  padding: 9px 10px; border-radius: 9px; cursor: pointer;
  box-shadow: none; white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.tk-pro-rail-item .vp-ico { font-size: 18px; width: 22px; height: 22px; }
/* 标签单行显示、超长省略号收缩：避免中英文长度不一导致换行→图标垂直错位 */
.tk-pro-rail-item .vp-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 收起态：居中仅图标，隐藏文字 */
.tk-pro-rail.collapsed .tk-pro-rail-item { justify-content: center; padding: 9px 0; }
.tk-pro-rail.collapsed .vp-label { display: none; }
.tk-pro-rail-item:not(.on):hover { background: var(--gold-bg); color: var(--ink); }
.tk-pro-rail-item.on { background: var(--gold-bg); color: var(--gold); font-weight: 700; }
/* 拖拽排序：悬停目标项描一圈金虚线，提示松手落点 */
.tk-pro-rail-item.menu-drag-over { box-shadow: inset 0 0 0 2px var(--gold); }
/* 设置按钮：底部动作组最下方；分隔线已上移到折叠按钮，此处仅保留与折叠按钮的间距 */
.tk-pro-rail-settings { margin-top: 8px; border-radius: 0; }
.tk-pro-rail.collapsed .tk-pro-rail-settings { margin-top: 8px; }

/* 搜索入口：仅图标，三处菜单布局统一居中（不参与视图拖拽排序） */
.tk-viewpill-search { justify-content: center; gap: 0; }

/* 横向胶囊中设置按钮与视图项之间的竖向分隔线 */
.tk-pill-sep { width: 1px; align-self: stretch; background: var(--line); margin: 6px 4px; flex: none; }

/* ===== 窄面板底部 tab 栏 =====
   默认隐藏；仅当面板宽 ≤480px（手机必然命中）时显示，并隐藏所有菜单样式
   （横向胶囊 / 圆钮 / 左侧竖栏）。宽面板下原菜单逻辑完全不变。 */
.tk-bottomtabs { display: none; }

@container taskapp (max-width: 480px) {
  /* 隐藏原有全部菜单形态，统一用底部 tab */
  .tk-viewpill,
  .tk-pro-rail { display: none !important; }

  .tk-bottomtabs {
    display: flex;
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 6; /* 高于视图内容，低于 Obsidian 原生菜单 / 搜索浮层 */
    box-sizing: border-box;
    height: 64px;
    padding: 5px 2px calc(5px + env(safe-area-inset-bottom, 0px));
    /* 与宽面板胶囊共用 --tk-pill-bg 毛玻璃令牌（定义在 .task-app） */
    background: var(--panel);
    background: var(--tk-pill-bg);
    backdrop-filter: blur(10px) saturate(2);
    -webkit-backdrop-filter: blur(10px) saturate(2);
    border-top: 1px solid var(--line);
    box-shadow: var(--tk-tab-shadow);
  }
  .tk-btab {
    flex: 1 1 0;
    min-width: 0;
    /* 锁死高度：主题常给 button 注入 height/min-height/padding/line-height，
       会把双行 flex 压扁；height:100% 撑满栏高，min/max 防theme 覆盖，border-box 防 padding 溢出 */
    box-sizing: border-box;
    height: 100%;
    min-height: 0;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--ink-soft);
    font: inherit;
    font-size: 11px;
    line-height: 1.15;
    cursor: pointer;
    box-shadow: none;
    /* 不在 button 层裁剪：主题压扁时 overflow:hidden 会切掉图标顶部/文字底部 */
    overflow: visible;
  }
  .tk-btab .vp-ico {
    flex: none;
    font-size: 18px;
    line-height: 1;
    width: 18px;
    height: 18px;
  }
  .tk-btab > span:not(.vp-ico) {
    flex: none;
    max-width: 100%;
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tk-btab.on { color: var(--gold); font-weight: 700; }
  .tk-btab:active { opacity: .7; }
}
</style>
