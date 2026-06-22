import { watch, type WatchStopHandle } from 'vue';
import { PileStatus, VehicleStatus, vehicleTypeLabels, vehicleStatusLabels, pileStatusLabels } from '@/constants/enums';
import { AlertLevel, AlertSource, AlertStatus, type AlertEvent } from '@/types/eventCenter';
import type { ChargingPileLive } from '@/types/charging';
import type { OrderStats } from '@/types/order';
import type { RouteMonitor } from '@/types/route';
import type { VehicleLive } from '@/types/vehicle';
import { generateId } from '@/utils/format';
import { useEventCenterStore } from '@/stores/eventCenterStore';
import { useChargingStore } from '@/stores/chargingStore';
import { useOrderStore } from '@/stores/orderStore';
import { useRouteStore } from '@/stores/routeStore';
import { useVehicleStore } from '@/stores/vehicleStore';

const SPEED_THRESHOLD = 100;
const DELAY_THRESHOLD = 15;
const COMPLETION_THRESHOLD = 85;
const LOAD_THRESHOLD = 95;

function vehicleEvents(vehicles: VehicleLive[]): AlertEvent[] {
  const now = new Date().toISOString();
  const list: AlertEvent[] = [];
  vehicles.forEach((v) => {
    if (v.status === VehicleStatus.FAULTY) {
      list.push({
        id: `v-fault-${v.id}`,
        source: AlertSource.VEHICLE,
        level: AlertLevel.CRITICAL,
        status: AlertStatus.UNPROCESSED,
        title: `${vehicleTypeLabels[v.type]}车辆故障`,
        message: `车牌 ${v.plateNumber} 状态异常，当前为${vehicleStatusLabels[v.status]}`,
        sourceId: v.id,
        vehicleType: v.type,
        vehicleStatus: v.status,
        metricName: '车辆状态',
        metricValue: 1,
        threshold: 0,
        time: v.lastUpdate || now
      });
    }
    if (v.speed > SPEED_THRESHOLD) {
      list.push({
        id: `v-speed-${v.id}`,
        source: AlertSource.VEHICLE,
        level: AlertLevel.WARNING,
        status: AlertStatus.UNPROCESSED,
        title: `${vehicleTypeLabels[v.type]}超速预警`,
        message: `车牌 ${v.plateNumber} 当前速度 ${v.speed} km/h，超过限速阈值`,
        sourceId: v.id,
        vehicleType: v.type,
        metricName: '行驶速度',
        metricValue: v.speed,
        threshold: SPEED_THRESHOLD,
        time: v.lastUpdate || now
      });
    }
  });
  return list;
}

function chargingEvents(piles: ChargingPileLive[]): AlertEvent[] {
  const now = new Date().toISOString();
  const list: AlertEvent[] = [];
  piles.forEach((p) => {
    if (p.status === PileStatus.FAULTY) {
      list.push({
        id: `c-fault-${p.id}`,
        source: AlertSource.CHARGING,
        level: AlertLevel.CRITICAL,
        status: AlertStatus.UNPROCESSED,
        title: '充电桩硬件故障',
        message: `桩编号 ${p.code} 处于${pileStatusLabels[p.status]}状态，需立即检修`,
        sourceId: p.id,
        pileStatus: p.status,
        metricName: '充电桩状态',
        metricValue: 1,
        threshold: 0,
        time: now
      });
    }
    if (p.status === PileStatus.MAINTENANCE) {
      list.push({
        id: `c-maint-${p.id}`,
        source: AlertSource.CHARGING,
        level: AlertLevel.WARNING,
        status: AlertStatus.UNPROCESSED,
        title: '充电桩维护中',
        message: `桩编号 ${p.code} 当前处于${pileStatusLabels[p.status]}状态`,
        sourceId: p.id,
        pileStatus: p.status,
        metricName: '充电桩状态',
        metricValue: 1,
        threshold: 0,
        time: now
      });
    }
    if (p.queueCount >= 5) {
      list.push({
        id: `c-queue-${p.id}`,
        source: AlertSource.CHARGING,
        level: AlertLevel.INFO,
        status: AlertStatus.UNPROCESSED,
        title: '充电桩排队积压',
        message: `桩编号 ${p.code} 排队车辆 ${p.queueCount} 辆，建议调度`,
        sourceId: p.id,
        metricName: '排队数量',
        metricValue: p.queueCount,
        threshold: 5,
        time: now
      });
    }
  });
  return list;
}

function routeEvents(routes: RouteMonitor[]): AlertEvent[] {
  const now = new Date().toISOString();
  const list: AlertEvent[] = [];
  routes.forEach((r) => {
    if (r.delayMinutes >= DELAY_THRESHOLD) {
      list.push({
        id: `r-delay-${r.routeId}`,
        source: AlertSource.ROUTE,
        level: AlertLevel.WARNING,
        status: AlertStatus.UNPROCESSED,
        title: '线路晚点预警',
        message: `线路 ${r.name} 晚点 ${r.delayMinutes} 分钟，超过阈值`,
        sourceId: r.routeId,
        metricName: '晚点分钟数',
        metricValue: r.delayMinutes,
        threshold: DELAY_THRESHOLD,
        time: now
      });
    }
    if (r.passengerLoad >= LOAD_THRESHOLD) {
      list.push({
        id: `r-load-${r.routeId}`,
        source: AlertSource.ROUTE,
        level: AlertLevel.INFO,
        status: AlertStatus.UNPROCESSED,
        title: '线路满载预警',
        message: `线路 ${r.name} 载客率 ${r.passengerLoad}%，接近满载`,
        sourceId: r.routeId,
        metricName: '载客率',
        metricValue: r.passengerLoad,
        threshold: LOAD_THRESHOLD,
        time: now
      });
    }
    if (r.vehicles.length === 0) {
      list.push({
        id: `r-empty-${r.routeId}`,
        source: AlertSource.ROUTE,
        level: AlertLevel.CRITICAL,
        status: AlertStatus.UNPROCESSED,
        title: '线路无车运行',
        message: `线路 ${r.name} 当前无在岗车辆，请核查调度`,
        sourceId: r.routeId,
        metricName: '在岗车辆',
        metricValue: 0,
        threshold: 1,
        time: now
      });
    }
  });
  return list;
}

function orderEvents(stats: OrderStats[]): AlertEvent[] {
  const now = new Date().toISOString();
  const list: AlertEvent[] = [];
  const latest = stats[stats.length - 1];
  if (!latest) return list;
  if (latest.completedRate < COMPLETION_THRESHOLD) {
    list.push({
      id: `o-complete-${latest.date}`,
      source: AlertSource.ORDER,
      level: AlertLevel.WARNING,
      status: AlertStatus.UNPROCESSED,
      title: '订单完成率偏低',
      message: `${latest.date} 完成率 ${latest.completedRate}%，低于阈值 ${COMPLETION_THRESHOLD}%`,
      sourceId: latest.date,
      metricName: '订单完成率',
      metricValue: latest.completedRate,
      threshold: COMPLETION_THRESHOLD,
      time: now
    });
  }
  if (stats.length >= 2) {
    const prev = stats[stats.length - 2];
    const diff = latest.totalOrders - prev.totalOrders;
    if (prev.totalOrders > 0 && diff / prev.totalOrders < -0.2) {
      list.push({
        id: `o-drop-${latest.date}`,
        source: AlertSource.ORDER,
        level: AlertLevel.CRITICAL,
        status: AlertStatus.UNPROCESSED,
        title: '订单量骤降',
        message: `${latest.date} 订单量 ${latest.totalOrders}，较前日 ${prev.totalOrders} 下降超过 20%`,
        sourceId: latest.date,
        metricName: '订单环比',
        metricValue: Math.round((diff / prev.totalOrders) * 100),
        threshold: -20,
        time: now
      });
    }
  }
  return list;
}

export function useEventAggregator() {
  const ec = useEventCenterStore();
  const vehicleStore = useVehicleStore();
  const chargingStore = useChargingStore();
  const orderStore = useOrderStore();
  const routeStore = useRouteStore();
  const stops: WatchStopHandle[] = [];

  function aggregateAll(): AlertEvent[] {
    return [
      ...vehicleEvents(vehicleStore.vehicles),
      ...chargingEvents(chargingStore.piles),
      ...routeEvents(routeStore.routes),
      ...orderEvents(orderStore.stats)
    ];
  }

  function start() {
    stops.push(watch(
      () => vehicleStore.vehicles,
      () => ec.upsertEvents(vehicleEvents(vehicleStore.vehicles)),
      { deep: true, immediate: true }
    ));
    stops.push(watch(
      () => chargingStore.piles,
      () => ec.upsertEvents(chargingEvents(chargingStore.piles)),
      { deep: true, immediate: true }
    ));
    stops.push(watch(
      () => routeStore.routes,
      () => ec.upsertEvents(routeEvents(routeStore.routes)),
      { deep: true, immediate: true }
    ));
    stops.push(watch(
      () => orderStore.stats,
      () => ec.upsertEvents(orderEvents(orderStore.stats)),
      { deep: true, immediate: true }
    ));
    ec.upsertEvents(aggregateAll());
  }

  function stop() {
    stops.forEach((fn) => fn());
    stops.length = 0;
  }

  return { start, stop, aggregateAll, generateId };
}
