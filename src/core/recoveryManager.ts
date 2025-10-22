import { randomUUID } from 'crypto';
import {
  FailureEvent,
  FailureType,
  RecoveryAction,
  RecoveryAttempt,
  PipelineStatus
} from '../types';
import { AuditLogger } from '../utils/auditLogger';
import { IPipelineComponent } from '../services/pipelineComponents';

export class RecoveryManager {
  private recoveryAttempts: RecoveryAttempt[] = [];
  private maxRetries = 3;

  constructor(private logger: AuditLogger) {}

  async attemptRecovery(
    failure: FailureEvent,
    component: IPipelineComponent
  ): Promise<RecoveryAttempt> {
    const action = this.determineRecoveryAction(failure.failureType);
    const retryCount = this.getRetryCount(failure.id);
    const startTime = Date.now();

    // Check max retries before attempting
    if (retryCount >= this.maxRetries) {
      return this.createAttempt(failure.id, action, false,
        `Maximum retry attempts (${this.maxRetries}) exceeded`, retryCount + 1, 0);
    }

    try {
      const success = await this.executeRecovery(action, component);

      if (!success) throw new Error('Recovery action failed');

      this.logger.info('RECOVERY_SUCCEEDED', `Recovered ${failure.componentName}`,
        { failureId: failure.id, action });

      return this.createAttempt(failure.id, action, true, undefined,
        retryCount + 1, Date.now() - startTime);
    } catch (error) {
      const errorMessage = (error as Error).message;
      this.logger.error('RECOVERY_FAILED', `${failure.componentName}: ${errorMessage}`,
        { failureId: failure.id, action });

      return this.createAttempt(failure.id, action, false, errorMessage,
        retryCount + 1, Date.now() - startTime);
    }
  }

  private createAttempt(
    failureEventId: string,
    action: RecoveryAction,
    success: boolean,
    errorMessage: string | undefined,
    retryCount: number,
    duration: number
  ): RecoveryAttempt {
    const attempt: RecoveryAttempt = {
      id: randomUUID(),
      failureEventId,
      timestamp: new Date(),
      action,
      success,
      duration,
      errorMessage,
      retryCount
    };
    this.recoveryAttempts.push(attempt);
    return attempt;
  }

  private determineRecoveryAction(failureType: FailureType): RecoveryAction {
    switch (failureType) {
      case FailureType.NETWORK_ERROR:
        return RecoveryAction.RETRY_REQUEST;
      case FailureType.VALIDATION_SERVICE_CRASH:
        return RecoveryAction.RESTART_SERVICE;
      case FailureType.DATABASE_OUTAGE:
        return RecoveryAction.RECONNECT_DATABASE;
      case FailureType.TIMEOUT:
        return RecoveryAction.RETRY_REQUEST;
      default:
        return RecoveryAction.MANUAL_INTERVENTION;
    }
  }

  private async executeRecovery(
    action: RecoveryAction,
    component: IPipelineComponent
  ): Promise<boolean> {
    if (action === RecoveryAction.MANUAL_INTERVENTION) return false;

    if (action === RecoveryAction.FAILOVER_TO_BACKUP) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return Math.random() > 0.5;
    }

    return await component.recover();
  }

  private getRetryCount(failureId: string): number {
    return this.recoveryAttempts.filter(
      attempt => attempt.failureEventId === failureId
    ).length;
  }

  getRecentAttempts(count: number = 10): RecoveryAttempt[] {
    return this.recoveryAttempts.slice(-count);
  }

  getSuggestedActions(failures: FailureEvent[]): string[] {
    if (failures.length === 0) return ['System is healthy. No action required.'];

    return failures.map(failure => {
      const retryCount = this.getRetryCount(failure.id);

      if (retryCount >= this.maxRetries) {
        return `${failure.componentName}: Manual intervention required. Check /logs/audit.log`;
      }

      const action = this.determineRecoveryAction(failure.failureType);
      return `${failure.componentName}: Auto-recovery (${action}) - Retry ${retryCount + 1}/${this.maxRetries}`;
    });
  }

  getEditorMessage(failures: FailureEvent[]): string {
    if (failures.length === 0) {
      return 'Publishing pipeline is operational.';
    }

    const criticalCount = failures.filter(f =>
      this.getRetryCount(f.id) >= this.maxRetries
    ).length;

    if (criticalCount > 0) {
      return `CRITICAL: Pipeline down. ${criticalCount} component(s) need attention. Contact support if urgent.`;
    }

    return 'WARNING: Pipeline experiencing issues. Auto-recovery in progress. Temporary delays expected.';
  }
}
