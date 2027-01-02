<template>
  <span class="tk-lucide"></span>
</template>

<script>
// 通用 Obsidian 内置 lucide 图标渲染器：把 name 属性交给 setIcon 生成 SVG。
// 单独成组件是因为 setIcon 需要操作真实 DOM；根节点唯一，避免多根组件 $el 指向 fragment 锚点。
import { setIcon } from 'obsidian';

export default {
  name: 'LucideIcon',
  props: {
    name: { type: String, required: true }
  },
  mounted() {
    this.renderIcon();
  },
  updated() {
    this.renderIcon();
  },
  methods: {
    renderIcon() {
      const el = this.$el;
      if (!el || !el.dataset || el.dataset.lucide === this.name) return;
      setIcon(el, this.name);
      el.dataset.lucide = this.name;
    }
  }
};
</script>
