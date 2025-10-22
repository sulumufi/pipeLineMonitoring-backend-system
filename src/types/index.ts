export enum PipelineStatus {
  HEALTHY = 'HEALTHY',
  DEGRADED = 'DEGRADED',
  DOWN = 'DOWN',
  RECOVERING = 'RECOVERING'
}

export enum FailureType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  VALIDATION_SERVICE_CRASH = 'VALIDATION_SERVICE_CRASH',
  DATABASE_OUTAGE = 'DATABASE_OUTAGE',
  TIMEOUT = 'TIMEOUT',
  UNKNOWN = 'UNKNOWN'
}

export enum RecoveryAction {
  RETRY_REQUEST = 'RETRY_REQUEST',
  RESTART_SERVICE = 'RESTART_SERVICE',
  RECONNECT_DATABASE = 'RECONNECT_DATABASE',
  FAILOVER_TO_BACKUP = 'FAILOVER_TO_BACKUP',
  MANUAL_INTERVENTION = 'MANUAL_INTERVENTION'
}

export enum LogLevel {
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL'
}

export interface HealthCheckResult {
  componentName: string;
  status: PipelineStatus;
  timestamp: Date;
  responseTime?: number;
  error?: Error;
  metadata?: Record<string, any>;
}

export interface FailureEvent {
  id: string;
  timestamp: Date;
  failureType: FailureType;
  componentName: string;
  errorMessage: string;
  stackTrace?: string;
  metadata?: Record<string, any>;
}

export interface RecoveryAttempt {
  id: string;
  failureEventId: string;
  timestamp: Date;
  action: RecoveryAction;
  success: boolean;
  duration: number;
  errorMessage?: string;
  retryCount: number;
}

export interface PipelineStatusReport {
  overallStatus: PipelineStatus;
  timestamp: Date;
  components: HealthCheckResult[];
  activeFailures: FailureEvent[];
  recentRecoveryAttempts: RecoveryAttempt[];
  suggestedActions: string[];
  editorMessage?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: Date;
  level: LogLevel;
  eventType: string;
  message: string;
  metadata?: Record<string, any>;
}
