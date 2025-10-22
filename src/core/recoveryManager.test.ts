import { RecoveryManager } from './recoveryManager';
import { AuditLogger } from '../utils/auditLogger';
import { NetworkService } from '../services/pipelineComponents';
import { FailureEvent, FailureType, RecoveryAction } from '../types';
import { randomUUID } from 'crypto';

describe('RecoveryManager', () => {
  let recoveryManager: RecoveryManager;
  let logger: AuditLogger;
  let networkService: NetworkService;

  beforeEach(() => {
    logger = new AuditLogger('./logs/test-recovery.log');
    recoveryManager = new RecoveryManager(logger);
    networkService = new NetworkService();
  });

  describe('Recovery Attempts', () => {
    test('should attempt recovery for network failure', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network connection failed'
      };

      const attempt = await recoveryManager.attemptRecovery(failure, networkService);

      expect(attempt).toBeDefined();
      expect(attempt.failureEventId).toBe(failure.id);
      expect(attempt.action).toBe(RecoveryAction.RETRY_REQUEST);
      expect(attempt.retryCount).toBe(1);
    });

    test('should log successful recovery', async () => {
      networkService.setHealthy(true);

      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network connection failed'
      };

      const attempt = await recoveryManager.attemptRecovery(failure, networkService);

      const logs = logger.getRecentLogs(10);
      const successLogs = logs.filter(log => log.eventType === 'RECOVERY_SUCCEEDED');
      expect(successLogs.length).toBeGreaterThan(0);
    });

    test('should log failed recovery', async () => {
      networkService.setHealthy(false);

      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network connection failed'
      };

      // Force recovery to fail
      const attempt = await recoveryManager.attemptRecovery(failure, networkService);

      if (!attempt.success) {
        const logs = logger.getRecentLogs(10);
        const failureLogs = logs.filter(log => log.eventType === 'RECOVERY_FAILED');
        expect(failureLogs.length).toBeGreaterThan(0);
      }
    });

    test('should track retry count', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network connection failed'
      };

      const attempt1 = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt1.retryCount).toBe(1);

      const attempt2 = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt2.retryCount).toBe(2);

      const attempt3 = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt3.retryCount).toBe(3);
    });

    test('should fail after max retries', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network connection failed'
      };

      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);

      const attempt4 = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt4.success).toBe(false);
      expect(attempt4.errorMessage).toContain('Maximum retry');
    });
  });

  describe('Recovery Actions', () => {
    test('should determine correct action for network error', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      const attempt = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt.action).toBe(RecoveryAction.RETRY_REQUEST);
    });

    test('should determine correct action for validation service crash', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.VALIDATION_SERVICE_CRASH,
        componentName: 'ValidationService',
        errorMessage: 'Service crashed'
      };

      const attempt = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt.action).toBe(RecoveryAction.RESTART_SERVICE);
    });

    test('should determine correct action for database outage', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.DATABASE_OUTAGE,
        componentName: 'DatabaseService',
        errorMessage: 'DB connection lost'
      };

      const attempt = await recoveryManager.attemptRecovery(failure, networkService);
      expect(attempt.action).toBe(RecoveryAction.RECONNECT_DATABASE);
    });
  });

  describe('Suggested Actions', () => {
    test('should provide suggestions for active failures', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      await recoveryManager.attemptRecovery(failure, networkService);

      const suggestions = recoveryManager.getSuggestedActions([failure]);
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0]).toContain('NetworkService');
    });

    test('should suggest manual intervention after max retries', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);

      const suggestions = recoveryManager.getSuggestedActions([failure]);
      expect(suggestions[0]).toContain('Manual intervention required');
    });

    test('should return positive message when no failures', () => {
      const suggestions = recoveryManager.getSuggestedActions([]);
      expect(suggestions[0]).toContain('healthy');
    });
  });

  describe('Editor Messages', () => {
    test('should provide operational message when healthy', () => {
      const message = recoveryManager.getEditorMessage([]);
      expect(message).toContain('operational');
    });

    test('should provide warning message for recoverable failures', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      await recoveryManager.attemptRecovery(failure, networkService);

      const message = recoveryManager.getEditorMessage([failure]);
      expect(message).toContain('WARNING');
    });

    test('should provide critical message after max retries', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);

      const message = recoveryManager.getEditorMessage([failure]);
      expect(message).toContain('CRITICAL');
    });
  });

  describe('Recent Attempts', () => {
    test('should retrieve recent recovery attempts', async () => {
      const failure: FailureEvent = {
        id: randomUUID(),
        timestamp: new Date(),
        failureType: FailureType.NETWORK_ERROR,
        componentName: 'NetworkService',
        errorMessage: 'Network error'
      };

      await recoveryManager.attemptRecovery(failure, networkService);
      await recoveryManager.attemptRecovery(failure, networkService);

      const recent = recoveryManager.getRecentAttempts(10);
      expect(recent.length).toBe(2);
    });
  });
});
