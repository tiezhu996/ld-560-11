import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  AlertLevel,
  AlertSource,
  AlertStatus,
  alertSourceLabels,
  type AlertEvent,
  type AlertFilter,
  type AlertStats,
  type ExportFormat,
  type ExportOptions
} from '@/types/eventCenter';
import { generateId } from '@/utils/format';
import { recordAuditLog } from '@/utils/audit-log';

const nowISO = () => new Date().toISOString();

const defaultFilter = (): AlertFilter => ({
  sources: Object.values(AlertSource),
  levels: Object.values(AlertLevel),
  statuses: Object.values(AlertStatus),
  keyword: '',
  startTime: '',
  endTime: ''
});

export const useEventCenterStore = defineStore('eventCenter', () => {
  const events = ref<AlertEvent[]>([]);
  const filter = ref<AlertFilter>(defaultFilter());
  const selectedIds = ref<Set<string>>(new Set());
  const page = ref(1);
  const pageSize = ref(20);

  const filtered = computed(() => {
    const f = filter.value;
    return events.value.filter((e) => {
      if (!f.sources.includes(e.source)) return false;
      if (!f.levels.includes(e.level)) return false;
      if (!f.statuses.includes(e.status)) return false;
      if (f.keyword) {
        const kw = f.keyword.toLowerCase();
        const hay = `${e.title} ${e.message} ${e.sourceId}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (f.startTime && e.time < f.startTime) return false;
      if (f.endTime && e.time > f.endTime) return false;
      return true;
    }).sort((a, b) => b.time.localeCompare(a.time));
  });

  const paged = computed(() => {
    const start = (page.value - 1) * pageSize.value;
    return filtered.value.slice(start, start + pageSize.value);
  });

  const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)));

  const stats = computed<AlertStats>(() => {
    const bySource = {} as Record<AlertSource, number>;
    Object.values(AlertSource).forEach((s) => { bySource[s] = 0; });
    let unprocessed = 0, acknowledged = 0, resolved = 0, critical = 0, warning = 0;
    events.value.forEach((e) => {
      bySource[e.source]++;
      if (e.status === AlertStatus.UNPROCESSED) unprocessed++;
      if (e.status === AlertStatus.ACKNOWLEDGED) acknowledged++;
      if (e.status === AlertStatus.RESOLVED) resolved++;
      if (e.level === AlertLevel.CRITICAL) critical++;
      if (e.level === AlertLevel.WARNING) warning++;
    });
    return {
      total: events.value.length,
      unprocessed, acknowledged, resolved, critical, warning,
      bySource
    };
  });

  function upsertEvents(incoming: AlertEvent[]) {
    const map = new Map(events.value.map((e) => [e.id, e]));
    incoming.forEach((e) => {
      const existing = map.get(e.id);
      map.set(e.id, existing ? { ...existing, ...e, id: existing.id } : e);
    });
    const arr = Array.from(map.values());
    arr.sort((a, b) => b.time.localeCompare(a.time));
    events.value = arr.slice(0, 500);
  }

  function setFilter(partial: Partial<AlertFilter>) {
    filter.value = { ...filter.value, ...partial };
    page.value = 1;
  }

  function resetFilter() {
    filter.value = defaultFilter();
    page.value = 1;
  }

  function acknowledge(id: string, remark?: string) {
    events.value = events.value.map((e) => e.id === id ? {
      ...e,
      status: AlertStatus.ACKNOWLEDGED,
      acknowledgedAt: nowISO(),
      operator: '当前用户',
      remark: remark || e.remark
    } : e);
    recordAuditLog('event', `确认告警 ${id}`);
  }

  function resolve(id: string, remark?: string) {
    events.value = events.value.map((e) => e.id === id ? {
      ...e,
      status: AlertStatus.RESOLVED,
      resolvedAt: nowISO(),
      operator: '当前用户',
      remark: remark || e.remark
    } : e);
    recordAuditLog('event', `解决告警 ${id}`);
  }

  function batchAcknowledge(ids: string[]) {
    ids.forEach((id) => acknowledge(id));
  }

  function batchResolve(ids: string[]) {
    ids.forEach((id) => resolve(id));
  }

  function toggleSelect(id: string) {
    const next = new Set(selectedIds.value);
    next.has(id) ? next.delete(id) : next.add(id);
    selectedIds.value = next;
  }

  function selectAllVisible() {
    selectedIds.value = new Set(paged.value.map((e) => e.id));
  }

  function clearSelection() {
    selectedIds.value = new Set();
  }

  function setPage(p: number) {
    page.value = Math.max(1, Math.min(p, totalPages.value));
  }

  function exportData(options: ExportOptions): string {
    const source = options.includeFiltered ? filtered.value : events.value;
    const fields = options.fields;
    if (options.format === 'json') {
      return JSON.stringify(source.map((e) => {
        const o: Record<string, unknown> = {};
        fields.forEach((k) => { o[k] = e[k]; });
        return o;
      }), null, 2);
    }
    const headers = fields.join(',');
    const rows = source.map((e) => fields.map((k) => {
      const v = e[k];
      if (typeof v === 'string' && (v.includes(',') || v.includes('"'))) {
        return `"${v.replace(/"/g, '""')}"`;
      }
      return v ?? '';
    }).join(','));
    return [headers, ...rows].join('\n');
  }

  function triggerDownload(content: string, format: ExportFormat) {
    const mime = format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    const ext = format === 'json' ? 'json' : 'csv';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alert-events-${generateId()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    recordAuditLog('export', `导出告警 ${ext} ${content.length} 字节`);
  }

  return {
    events, filter, selectedIds, page, pageSize,
    filtered, paged, totalPages, stats,
    upsertEvents, setFilter, resetFilter,
    acknowledge, resolve, batchAcknowledge, batchResolve,
    toggleSelect, selectAllVisible, clearSelection,
    setPage, exportData, triggerDownload,
    alertSourceLabels
  };
});
