import type { PileStatus, VehicleStatus, VehicleType } from '@/constants/enums';

export enum AlertSource {
  VEHICLE = 'VEHICLE',
  CHARGING = 'CHARGING',
  ROUTE = 'ROUTE',
  ORDER = 'ORDER'
}

export enum AlertLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL'
}

export enum AlertStatus {
  UNPROCESSED = 'UNPROCESSED',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED'
}

export const alertSourceLabels: Record<AlertSource, string> = {
  [AlertSource.VEHICLE]: '车辆异常',
  [AlertSource.CHARGING]: '充电桩告警',
  [AlertSource.ROUTE]: '线路异常',
  [AlertSource.ORDER]: '订单异常'
};

export const alertLevelLabels: Record<AlertLevel, string> = {
  [AlertLevel.INFO]: '提示',
  [AlertLevel.WARNING]: '警告',
  [AlertLevel.CRITICAL]: '严重'
};

export const alertStatusLabels: Record<AlertStatus, string> = {
  [AlertStatus.UNPROCESSED]: '未处理',
  [AlertStatus.ACKNOWLEDGED]: '已确认',
  [AlertStatus.RESOLVED]: '已解决'
};

export interface AlertEvent {
  id: string;
  source: AlertSource;
  level: AlertLevel;
  status: AlertStatus;
  title: string;
  message: string;
  sourceId: string;
  vehicleType?: VehicleType;
  vehicleStatus?: VehicleStatus;
  pileStatus?: PileStatus;
  metricName?: string;
  metricValue?: number;
  threshold?: number;
  time: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  operator?: string;
  remark?: string;
}

export interface AlertFilter {
  sources: AlertSource[];
  levels: AlertLevel[];
  statuses: AlertStatus[];
  keyword: string;
  startTime: string;
  endTime: string;
}

export interface AlertStats {
  total: number;
  unprocessed: number;
  acknowledged: number;
  resolved: number;
  critical: number;
  warning: number;
  bySource: Record<AlertSource, number>;
}

export type ExportFormat = 'csv' | 'json';

export interface ExportOptions {
  format: ExportFormat;
  includeFiltered: boolean;
  fields: (keyof AlertEvent)[];
}
