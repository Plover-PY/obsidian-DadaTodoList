<template>
  <transition name="tk-undo">
    <div v-if="action" class="tk-undo-toast" :class="[kindClass, { 'is-vertical-menu': verticalMenu }]"
         role="status" aria-live="polite"
         @mouseenter="pauseTimer" @mouseleave="resumeTimer">
      <i class="la tk-undo-ico" :class="iconClass"></i>
      <span class="tk-undo-msg">{{ message }}</span>
      <button type="button" class="tk-undo-btn" :disabled="busy" @click="onUndo">
        {{ $t('app.undoBtn') }}
      </button>
      <button type="button" class="tk-undo-close" :title="$t('common.close')" @click="dismiss">
        <i class="la la-times"></i>
      </button>
      <div class="tk-undo-track">
        <div class="tk-undo-bar" :style="barStyle"></div>
      </div>
    </div>
  </transition>
</template>

<script>
import { plainInline } from '../composables/tasks-logic.js';

const UNDO_DURATION_MS = 6000;

export default {
  name: 'UndoToast',
  props: {
    action: { type: Object, default: null },
    verticalMenu: { type: Boolean, default: false }
  },
  emits: ['undo', 'dismiss'],
  data() {
    return {
      busy: false,
      remainingMs: UNDO_DURATION_MS,
      startedAt: 0,
      paused: false,
      barWidth: '100%',
      barTransition: 'none'
    };
  },
  computed: {
    kindClass() {
      if (!this.action) return '';
      return 'is-' + (this.action.kind || 'done');
    },
    iconClass() {
      const k = this.action && this.action.kind;
      if (k === 'delete') return 'la-trash';
      if (k === 'cancel') return 'la-ban';
      return 'la-check-circle';
    },
    displayName() {
      const raw = plainInline(this.action && this.action.summary || '');
      const clean = String(raw || '').replace(/\s+/g, ' ').trim() || this.$t('editor.thatTask');
      return clean.length > 22 ? clean.slice(0, 22) + '…' : clean;
    },
    message() {
      const k = this.action && this.action.kind;
      const key = k === 'delete' ? 'app.undoDeleted' : k === 'cancel' ? 'app.undoCancelled' : 'app.undoCompleted';
      return this.$t(key, { name: this.displayName });
    },
    barStyle() {
      return { width: this.barWidth, transition: this.barTransition };
    }
  },
  watch: {
    action: {
      immediate: true,
      handler(val) {
        this.clearTimer();
        this.busy = false;
        if (val) this.startTimer(UNDO_DURATION_MS);
      }
    }
  },
  beforeUnmount() {
    this.clearTimer();
  },
  methods: {
    clearTimer() {
      if (this._timer) {
        clearTimeout(this._timer);
        this._timer = null;
      }
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = null;
      }
    },
    startTimer(ms) {
      this.clearTimer();
      this.remainingMs = Math.max(200, ms);
      this.startedAt = Date.now();
      this.paused = false;
      const pct = Math.max(0, Math.min(100, (this.remainingMs / UNDO_DURATION_MS) * 100));
      this.barTransition = 'none';
      this.barWidth = pct + '%';
      this._raf = requestAnimationFrame(() => {
        this._raf = requestAnimationFrame(() => {
          this.barTransition = `width ${this.remainingMs}ms linear`;
          this.barWidth = '0%';
        });
      });
      this._timer = setTimeout(() => {
        this._timer = null;
        this.$emit('dismiss');
      }, this.remainingMs);
    },
    pauseTimer() {
      if (this.paused || !this._timer || this.busy) return;
      this.clearTimer();
      this.paused = true;
      const elapsed = Date.now() - this.startedAt;
      this.remainingMs = Math.max(300, this.remainingMs - elapsed);
      const pct = Math.max(0, Math.min(100, (this.remainingMs / UNDO_DURATION_MS) * 100));
      this.barTransition = 'none';
      this.barWidth = pct + '%';
    },
    resumeTimer() {
      if (!this.paused || !this.action || this.busy) return;
      this.startTimer(this.remainingMs);
    },
    dismiss() {
      this.clearTimer();
      this.$emit('dismiss');
    },
    onUndo() {
      if (!this.action || this.busy) return;
      this.busy = true;
      this.clearTimer();
      this.$emit('undo', this.action);
    }
  }
};
</script>

<style scoped>
.tk-undo-toast {
  position: absolute;
  left: 50%;
  bottom: 88px;
  transform: translateX(-50%);
  z-index: 25;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: min(440px, calc(100% - 24px));
  padding: 9px 10px 11px 14px;
  border-radius: 14px;
  background: var(--panel);
  background: color-mix(in srgb, var(--panel) 92%, transparent);
  border: 1px solid var(--line);
  box-shadow: 0 10px 28px rgba(0, 0, 0, .16);
  backdrop-filter: blur(14px) saturate(1.6);
  -webkit-backdrop-filter: blur(14px) saturate(1.6);
  color: var(--ink);
  font-size: 13px;
  overflow: hidden;
  pointer-events: auto;
}
/* 左侧竖向菜单样式下底部无横向胶囊，贴底即可 */
.tk-undo-toast.is-vertical-menu { bottom: 24px; }
/* 手机端抬升至底部胶囊上方，避免与底部导航重叠 */
:global(body.is-phone) .tk-undo-toast {
  bottom: 126px;
  max-width: calc(100% - 20px);
}
.tk-undo-ico { flex: none; font-size: 17px; line-height: 1; }
.tk-undo-toast.is-done .tk-undo-ico { color: var(--c-done); }
.tk-undo-toast.is-delete .tk-undo-ico { color: var(--c-cancel); }
.tk-undo-toast.is-cancel .tk-undo-ico { color: var(--gold); }
.tk-undo-msg {
  flex: 1 1 auto; min-width: 0;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  font-weight: 500; color: var(--ink);
}
.tk-undo-btn {
  flex: none;
  height: 28px; min-height: 28px; padding: 0 12px;
  border: none; border-radius: 8px;
  background: var(--gold-bg); color: var(--gold);
  font: inherit; font-size: 12.5px; font-weight: 700;
  cursor: pointer; box-shadow: none;
  transition: filter .14s ease, transform .12s ease;
}
.tk-undo-btn:hover:not(:disabled) { filter: brightness(1.06); }
.tk-undo-btn:active:not(:disabled) { transform: scale(.96); }
.tk-undo-btn:disabled { opacity: .5; cursor: default; }
.tk-undo-close {
  flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; padding: 0;
  border: none; border-radius: 6px;
  background: transparent; color: var(--ink-soft);
  font-size: 14px; cursor: pointer; box-shadow: none;
  transition: background .14s ease, color .14s ease;
}
.tk-undo-close:hover { background: var(--hover); color: var(--ink); }
.tk-undo-track {
  position: absolute; left: 0; right: 0; bottom: 0;
  height: 2.5px; background: var(--line); opacity: .75;
}
.tk-undo-bar { height: 100%; background: var(--gold); }
.tk-undo-toast.is-done .tk-undo-bar { background: var(--c-done); }
.tk-undo-toast.is-delete .tk-undo-bar { background: var(--c-cancel); }

.tk-undo-enter-active, .tk-undo-leave-active {
  transition: opacity .18s ease, transform .2s cubic-bezier(.22, 1, .36, 1);
}
.tk-undo-enter-from, .tk-undo-leave-to {
  opacity: 0; transform: translate(-50%, 10px) scale(.97);
}
@media (prefers-reduced-motion: reduce) {
  .tk-undo-enter-active, .tk-undo-leave-active, .tk-undo-bar { transition: none !important; }
}
</style>
