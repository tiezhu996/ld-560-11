<template>
  <section class="dashboard ec">
    <header class="page-head">
      <h1>异常事件中心</h1>
      <div class="head-actions">
        <select v-model="exportFormat">
          <option value="csv">导出 CSV</option>
          <option value="json">导出 JSON</option>
        </select>
        <button @click="doExport">导出现筛选</button>
        <button @click="doExportAll">导出全部</button>
      </div>
    </header>

    <div class="page-grid four stats-row">
      <div class="data-card"><p>事件总数</p><strong>{{ ec.stats.total }}</strong><small>四类告警汇总</small></div>
      <div class="data-card"><p>未处理</p><strong class="critical">{{ ec.stats.unprocessed }}</strong><small>需即时响应</small></div>
      <div class="data-card"><p>已确认</p><strong class="warning">{{ ec.stats.acknowledged }}</strong><small>处理中</small></div>
      <div class="data-card"><p>已解决</p><strong class="ok">{{ ec.stats.resolved }}</strong><small>闭环完成</small></div>
    </div>

    <div class="panel filter-panel">
      <div class="filter-row">
        <label>来源</label>
        <div class="segmented">
          <button v-for="s in sources" :key="s" :class="{active: isSourceActive(s)}" @click="toggleSource(s)">
            {{ sourceLabels[s] }} <em>{{ ec.stats.bySource[s] }}</em>
          </button>
        </div>
      </div>
      <div class="filter-row">
        <label>级别</label>
        <div class="segmented">
          <button v-for="lv in levels" :key="lv" :class="{active: isLevelActive(lv)}" @click="toggleLevel(lv)">
            {{ levelLabels[lv] }}
          </button>
        </div>
      </div>
      <div class="filter-row">
        <label>状态</label>
        <div class="segmented">
          <button v-for="st in statuses" :key="st" :class="{active: isStatusActive(st)}" @click="toggleStatus(st)">
            {{ statusLabels[st] }}
          </button>
        </div>
      </div>
      <div class="filter-row inputs">
        <input v-model="kw" placeholder="搜索标题/内容/来源ID" @input="onKw" />
        <input type="datetime-local" v-model="startTime" @change="onTime" />
        <span>—</span>
        <input type="datetime-local" v-model="endTime" @change="onTime" />
        <button class="ghost" @click="ec.resetFilter(); kw=''; startTime=''; endTime=''">重置</button>
      </div>
    </div>

    <div class="panel batch-panel" v-if="ec.selectedIds.size > 0">
      <span>已选 <b>{{ ec.selectedIds.size }}</b> 项</span>
      <button @click="ec.batchAcknowledge(selectedArr); ec.clearSelection()">批量确认</button>
      <button @click="ec.batchResolve(selectedArr); ec.clearSelection()">批量解决</button>
      <button class="ghost" @click="ec.clearSelection()">取消选择</button>
    </div>

    <div class="panel table-panel">
      <div class="table-head">
        <label><input type="checkbox" :checked="allVisibleSelected" @change="onToggleAll" /></label>
        <span class="col-lv">级别</span>
        <span class="col-src">来源</span>
        <span class="col-title">标题 / 内容</span>
        <span class="col-metric">指标</span>
        <span class="col-st">状态</span>
        <span class="col-time">时间</span>
        <span class="col-ops">操作</span>
      </div>
      <div v-if="ec.paged.length === 0" class="empty">
        <p>暂无符合条件的异常事件</p>
      </div>
      <div v-for="e in ec.paged" :key="e.id" class="table-row" :class="`row-${e.level}`">
        <label><input type="checkbox" :checked="ec.selectedIds.has(e.id)" @change="ec.toggleSelect(e.id)" /></label>
        <span class="col-lv"><i :class="`lv lv-${e.level}`">{{ levelLabels[e.level] }}</i></span>
        <span class="col-src"><i :class="`src src-${e.source}`">{{ sourceLabels[e.source] }}</i></span>
        <span class="col-title">
          <h3>{{ e.title }}</h3>
          <p>{{ e.message }}</p>
          <small>来源ID：{{ e.sourceId }}{{ e.remark ? ` · 备注：${e.remark}` : '' }}</small>
        </span>
        <span class="col-metric">
          <b v-if="e.metricName">{{ e.metricName }}</b>
          <em v-if="e.metricValue != null">{{ formatMetric(e) }}</em>
        </span>
        <span class="col-st"><i :class="`st st-${e.status}`">{{ statusLabels[e.status] }}</i></span>
        <span class="col-time"><small>{{ formatTime(e.time) }}</small></span>
        <span class="col-ops">
          <button v-if="e.status === 'UNPROCESSED'" @click="openModal('ack', e)">确认</button>
          <button v-if="e.status !== 'RESOLVED'" class="ghost" @click="openModal('res', e)">解决</button>
        </span>
      </div>

      <div class="pager">
        <button class="ghost" @click="ec.setPage(1)" :disabled="ec.page === 1">首页</button>
        <button class="ghost" @click="ec.setPage(ec.page - 1)" :disabled="ec.page === 1">上一页</button>
        <span>第 <b>{{ ec.page }}</b> / {{ ec.totalPages }} 页，共 {{ ec.filtered.length }} 条</span>
        <button class="ghost" @click="ec.setPage(ec.page + 1)" :disabled="ec.page >= ec.totalPages">下一页</button>
        <button class="ghost" @click="ec.setPage(ec.totalPages)" :disabled="ec.page >= ec.totalPages">末页</button>
      </div>
    </div>

    <div v-if="modal.open" class="modal-mask" @click.self="modal.open = false">
      <div class="modal">
        <h2>{{ modal.mode === 'ack' ? '确认异常事件' : '标记已解决' }}</h2>
        <p class="modal-title">{{ modal.event?.title }}</p>
        <p class="modal-msg">{{ modal.event?.message }}</p>
        <textarea v-model="modal.remark" placeholder="请输入处理备注（可选）" rows="3"></textarea>
        <div class="modal-ops">
          <button class="ghost" @click="modal.open = false">取消</button>
          <button @click="commitModal">{{ modal.mode === 'ack' ? '确认' : '解决' }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useEventCenterStore } from '@/stores/eventCenterStore';
import { useEventAggregator } from '@/hooks/useEventAggregator';
import { useWebSocket } from '@/hooks/useWebSocket';
import {
  AlertLevel, AlertSource, AlertStatus,
  alertLevelLabels, alertSourceLabels, alertStatusLabels
} from '@/types/eventCenter';
import type { AlertEvent, ExportFormat } from '@/types/eventCenter';

const ec = useEventCenterStore();
const { start, stop } = useEventAggregator();
const { connect } = useWebSocket();

const sources = Object.values(AlertSource);
const levels = Object.values(AlertLevel);
const statuses = Object.values(AlertStatus);
const sourceLabels = alertSourceLabels;
const levelLabels = alertLevelLabels;
const statusLabels = alertStatusLabels;

const exportFormat = ref<ExportFormat>('csv');
const kw = ref('');
const startTime = ref('');
const endTime = ref('');

const modal = reactive<{
  open: boolean;
  mode: 'ack' | 'res';
  event: AlertEvent | null;
  remark: string;
}>({ open: false, mode: 'ack', event: null, remark: '' });

const selectedArr = computed(() => Array.from(ec.selectedIds.values()));
const allVisibleSelected = computed(() =>
  ec.paged.length > 0 && ec.paged.every((e) => ec.selectedIds.has(e.id))
);

function isSourceActive(s: AlertSource) { return ec.filter.sources.includes(s); }
function isLevelActive(l: AlertLevel) { return ec.filter.levels.includes(l); }
function isStatusActive(st: AlertStatus) { return ec.filter.statuses.includes(st); }

function toggleSource(s: AlertSource) {
  const next = isSourceActive(s)
    ? ec.filter.sources.filter((x) => x !== s)
    : [...ec.filter.sources, s];
  if (next.length) ec.setFilter({ sources: next });
}
function toggleLevel(l: AlertLevel) {
  const next = isLevelActive(l)
    ? ec.filter.levels.filter((x) => x !== l)
    : [...ec.filter.levels, l];
  if (next.length) ec.setFilter({ levels: next });
}
function toggleStatus(st: AlertStatus) {
  const next = isStatusActive(st)
    ? ec.filter.statuses.filter((x) => x !== st)
    : [...ec.filter.statuses, st];
  if (next.length) ec.setFilter({ statuses: next });
}

function onKw() { ec.setFilter({ keyword: kw.value }); }
function onTime() {
  const s = startTime.value ? new Date(startTime.value).toISOString() : '';
  const e = endTime.value ? new Date(endTime.value).toISOString() : '';
  ec.setFilter({ startTime: s, endTime: e });
}

function onToggleAll(ev: Event) {
  (ev.target as HTMLInputElement).checked ? ec.selectAllVisible() : ec.clearSelection();
}

function openModal(mode: 'ack' | 'res', e: AlertEvent) {
  modal.mode = mode;
  modal.event = e;
  modal.remark = e.remark || '';
  modal.open = true;
}
function commitModal() {
  if (!modal.event) return;
  modal.mode === 'ack'
    ? ec.acknowledge(modal.event.id, modal.remark)
    : ec.resolve(modal.event.id, modal.remark);
  modal.open = false;
}

function formatMetric(e: AlertEvent) {
  if (e.metricValue == null) return '';
  const suffix = e.metricName?.includes('率') || e.metricName?.includes('比') ? '%' : '';
  const threshold = e.threshold != null ? ` (阈值 ${e.threshold}${suffix})` : '';
  return `${e.metricValue}${suffix}${threshold}`;
}
function formatTime(t: string) {
  try {
    return new Date(t).toLocaleString('zh-CN', { hour12: false });
  } catch {
    return t;
  }
}

function doExport() {
  const data = ec.exportData({
    format: exportFormat.value,
    includeFiltered: true,
    fields: ['id', 'source', 'level', 'status', 'title', 'message', 'sourceId', 'metricName', 'metricValue', 'time', 'operator', 'remark']
  });
  ec.triggerDownload(data, exportFormat.value);
}
function doExportAll() {
  const data = ec.exportData({
    format: exportFormat.value,
    includeFiltered: false,
    fields: ['id', 'source', 'level', 'status', 'title', 'message', 'sourceId', 'metricName', 'metricValue', 'time', 'operator', 'remark']
  });
  ec.triggerDownload(data, exportFormat.value);
}

onMounted(() => {
  connect();
  start();
  return () => stop();
});
</script>

<style lang="scss">
@use '@/styles/variables' as *;

.ec {
  .stats-row { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 14px; }
  .critical { color: #f46d75 !important; }
  .warning { color: #f2c14e !important; }
  .ok { color: $green !important; }

  .filter-panel { margin-bottom: 14px; display: grid; gap: 12px; }
  .filter-row { display: flex; align-items: center; gap: 12px; }
  .filter-row > label { width: 56px; color: $muted; }
  .filter-row.inputs input { flex: 1; }
  .filter-row.inputs { flex-wrap: wrap; }
  .filter-row em { font-style: normal; color: $muted; font-size: 12px; margin-left: 4px; }
  .head-actions { display: flex; gap: 8px; }
  .head-actions select, .head-actions button, .filter-row select, .filter-row input, textarea {
    color: $text; background: rgba(64, 198, 164, .08);
    border: 1px solid $line; border-radius: 7px; padding: 9px 12px; font: inherit;
  }
  textarea { width: 100%; resize: vertical; }
  button.ghost { background: transparent; }

  .batch-panel { margin-bottom: 14px; display: flex; align-items: center; gap: 10px;
    background: rgba(242,193,78,.06); border-color: rgba(242,193,78,.28); }
  .batch-panel b { color: $gold; }

  .table-panel { padding: 0; overflow: hidden; }
  .table-head, .table-row {
    display: grid; grid-template-columns: 40px 80px 110px 1fr 180px 100px 170px 140px;
    gap: 10px; align-items: center; padding: 10px 14px;
  }
  .table-head { border-bottom: 1px solid $line; color: $muted; font-size: 13px; font-weight: 600; }
  .table-row { border-top: 1px solid rgba(64,198,164,.08); }
  .table-row:first-of-type { border-top: none; }
  .table-row.row-CRITICAL { background: rgba(244,109,117,.06); }
  .table-row.row-WARNING { background: rgba(242,193,78,.04); }

  .lv, .src, .st { display: inline-block; padding: 3px 8px; border-radius: 5px; font-size: 12px; font-style: normal; }
  .lv-INFO { background: rgba(110,155,255,.14); color: #9ab9ff; }
  .lv-WARNING { background: rgba(242,193,78,.14); color: $gold; }
  .lv-CRITICAL { background: rgba(244,109,117,.14); color: #f46d75; }
  .src-VEHICLE { background: rgba(64,198,164,.14); color: $green; }
  .src-CHARGING { background: rgba(242,193,78,.14); color: $gold; }
  .src-ROUTE { background: rgba(110,155,255,.14); color: #9ab9ff; }
  .src-ORDER { background: rgba(202,138,255,.14); color: #ca8aff; }
  .st-UNPROCESSED { background: rgba(244,109,117,.14); color: #f46d75; }
  .st-ACKNOWLEDGED { background: rgba(242,193,78,.14); color: $gold; }
  .st-RESOLVED { background: rgba(64,198,164,.14); color: $green; }

  .col-title h3 { font-size: 14px; color: $text; margin-bottom: 4px; }
  .col-title p { font-size: 13px; color: #cfe4d6; margin-bottom: 4px; }
  .col-title small { color: $muted; font-size: 12px; }
  .col-metric b { display: block; color: #cfe4d6; font-size: 13px; }
  .col-metric em { color: $gold; font-style: normal; font-size: 12px; }
  .col-time small { color: $muted; font-size: 12px; }
  .col-ops { display: flex; gap: 6px; }
  .col-ops button { padding: 6px 10px; font-size: 12px; }

  .pager { display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 14px; border-top: 1px solid $line; color: $muted; }
  .pager b { color: $text; }

  .empty { padding: 60px 20px; text-align: center; color: $muted; }

  .modal-mask {
    position: fixed; inset: 0; background: rgba(0,0,0,.56); display: flex;
    align-items: center; justify-content: center; z-index: 100;
  }
  .modal {
    background: #0d1c18; border: 1px solid $line; border-radius: 10px;
    padding: 20px; width: min(480px, 92vw);
  }
  .modal h2 { font-size: 18px; margin-bottom: 12px; }
  .modal-title { color: $text; font-weight: 600; margin-bottom: 4px; }
  .modal-msg { color: #cfe4d6; font-size: 13px; margin-bottom: 14px; }
  .modal-ops { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }

  @media (max-width: 1100px) {
    .stats-row { grid-template-columns: repeat(2, 1fr); }
    .table-head, .table-row {
      grid-template-columns: 40px 70px 90px 1fr 120px 90px 140px 120px; overflow-x: auto;
    }
  }
}
</style>
