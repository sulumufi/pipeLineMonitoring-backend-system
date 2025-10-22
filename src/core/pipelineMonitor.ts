import { randomUUID } from 'crypto';
import {
  PipelineStatus,
  HealthCheckResult,
  FailureEvent,
  FailureType,
  PipelineStatusReport
} from '../types';
import { AuditLogger } from '../utils/auditLogger';
import { RecoveryManager } from './recoveryManager';
import { IPipelineComponent } from '../services/pipelineComponents';

export class PipelineMonitor {
  private components: Map<string, IPipelineComponent> = new Map();
  private activeFailures: Map<string, FailureEvent> = new Map();
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private recoveryManager: RecoveryManager;

  constructor(
    private logger: AuditLogger,
    private checkIntervalMs: number = 30000
  ) {
    this.recoveryManager = new RecoveryManager(logger);
  }

  registerComponent(component: IPipelineComponent): void {
    this.components.set(component.name, component);
    this.logger.info(
      'COMPONENT_REGISTERED',
      `Registered component: ${component.name}`,
      { componentName: component.name }
    );
  }

  startMonitoring(): void {
    if (this.healthCheckInterval) {
      this.logger.warn('MONITOR_ALREADY_RUNNING', 'Monitoring is already running');
      return;
    }

    this.logger.info('MONITOR_STARTED', 'Pipeline monitoring started', {
      intervalMs: this.checkIntervalMs
    });

    // Immediate check
    this.performHealthCheck();

    // Periodic checks
    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, this.checkIntervalMs);
  }

  stopMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      this.logger.info('MONITOR_STOPPED', 'Pipeline monitoring stopped');
    }
  }

  async performHealthCheck(): Promise<void> {
    this.logger.info('HEALTH_CHECK_STARTED', 'Performing health check on all components');

    const checkPromises = Array.from(this.components.values()).map(component =>
      component.checkHealth()
    );

    const results = await Promise.all(checkPromises);

    for (const result of results) {
      await this.processHealthCheckResult(result);
    }
  }

  private async processHealthCheckResult(result: HealthCheckResult): Promise<void> {
    const component = this.components.get(result.componentName);

    if (!component) {
      return;
    }

    if (result.status === PipelineStatus.HEALTHY) {
      // Component recovered
      if (this.activeFailures.has(result.componentName)) {
        this.logger.info(
          'COMPONENT_RECOVERED',
          `Component ${result.componentName} is now healthy`,
          { componentName: result.componentName }
        );
        this.activeFailures.delete(result.componentName);
      }
    } else if (result.status === PipelineStatus.DOWN) {
      // Component failed
      if (!this.activeFailures.has(result.componentName)) {
        const failure = this.createFailureEvent(result);
        this.activeFailures.set(result.componentName, failure);

        this.logger.error(
          'FAILURE_DETECTED',
          `Component ${result.componentName} is down: ${result.error?.message}`,
          {
            componentName: result.componentName,
            failureId: failure.id,
            errorMessage: failure.errorMessage
          }
        );

        // Trigger recovery
        await this.triggerRecovery(failure, component);
      }
    }
  }

  private createFailureEvent(result: HealthCheckResult): FailureEvent {
    const failureType = this.determineFailureType(result);

    return {
      id: randomUUID(),
      timestamp: new Date(),
      failureType,
      componentName: result.componentName,
      errorMessage: result.error?.message || 'Unknown error',
      stackTrace: result.error?.stack,
      metadata: result.metadata
    };
  }

  private determineFailureType(result: HealthCheckResult): FailureType {
    const errorMessage = result.error?.message?.toLowerCase() || '';

    if (errorMessage.includes('network') || errorMessage.includes('connection')) {
      return FailureType.NETWORK_ERROR;
    }
    if (errorMessage.includes('validation') || errorMessage.includes('not running')) {
      return FailureType.VALIDATION_SERVICE_CRASH;
    }
    if (errorMessage.includes('database') || errorMessage.includes('db')) {
      return FailureType.DATABASE_OUTAGE;
    }
    if (errorMessage.includes('timeout')) {
      return FailureType.TIMEOUT;
    }

    return FailureType.UNKNOWN;
  }

  private async triggerRecovery(
    failure: FailureEvent,
    component: IPipelineComponent
  ): Promise<void> {
    const attempt = await this.recoveryManager.attemptRecovery(failure, component);

    if (attempt.success) {
      // Recovery succeeded, remove from active failures
      this.activeFailures.delete(failure.componentName);
    }
  }

  getStatus(): PipelineStatusReport {
    const overallStatus = this.determineOverallStatus();
    const failures = Array.from(this.activeFailures.values());

    return {
      overallStatus,
      timestamp: new Date(),
      components: [],
      activeFailures: failures,
      recentRecoveryAttempts: this.recoveryManager.getRecentAttempts(),
      suggestedActions: this.recoveryManager.getSuggestedActions(failures),
      editorMessage: this.recoveryManager.getEditorMessage(failures)
    };
  }

  async getDetailedStatus(): Promise<PipelineStatusReport> {
    const checkPromises = Array.from(this.components.values()).map(component =>
      component.checkHealth()
    );

    const componentResults = await Promise.all(checkPromises);
    const overallStatus = this.determineOverallStatus();
    const failures = Array.from(this.activeFailures.values());

    return {
      overallStatus,
      timestamp: new Date(),
      components: componentResults,
      activeFailures: failures,
      recentRecoveryAttempts: this.recoveryManager.getRecentAttempts(),
      suggestedActions: this.recoveryManager.getSuggestedActions(failures),
      editorMessage: this.recoveryManager.getEditorMessage(failures)
    };
  }

  private determineOverallStatus(): PipelineStatus {
    if (this.activeFailures.size === 0) {
      return PipelineStatus.HEALTHY;
    }

    const recentAttempts = this.recoveryManager.getRecentAttempts(5);
    const hasRecentRecovery = recentAttempts.some(
      attempt => Date.now() - attempt.timestamp.getTime() < 60000
    );

    if (hasRecentRecovery) {
      return PipelineStatus.RECOVERING;
    }

    return this.activeFailures.size >= this.components.size / 2
      ? PipelineStatus.DOWN
      : PipelineStatus.DEGRADED;
  }
}
