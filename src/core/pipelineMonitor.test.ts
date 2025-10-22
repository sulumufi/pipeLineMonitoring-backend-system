import { PipelineMonitor } from './pipelineMonitor';
import { AuditLogger } from '../utils/auditLogger';
import { NetworkService, ValidationService, DatabaseService } from '../services/pipelineComponents';
import { PipelineStatus } from '../types';

describe('PipelineMonitor', () => {
  let monitor: PipelineMonitor;
  let logger: AuditLogger;
  let networkService: NetworkService;
  let validationService: ValidationService;
  let databaseService: DatabaseService;

  beforeEach(() => {
    logger = new AuditLogger('./logs/test-audit.log');
    monitor = new PipelineMonitor(logger, 1000);
    networkService = new NetworkService();
    validationService = new ValidationService();
    databaseService = new DatabaseService();
  });

  afterEach(() => {
    monitor.stopMonitoring();
  });

  describe('Component Registration', () => {
    test('should register pipeline components', () => {
      monitor.registerComponent(networkService);
      monitor.registerComponent(validationService);
      monitor.registerComponent(databaseService);

      const status = monitor.getStatus();
      expect(status).toBeDefined();
    });
  });

  describe('Health Monitoring', () => {
    test('should report HEALTHY status when all components are healthy', async () => {
      monitor.registerComponent(networkService);
      monitor.registerComponent(validationService);
      monitor.registerComponent(databaseService);

      await monitor.performHealthCheck();
      const status = monitor.getStatus();

      expect(status.overallStatus).toBe(PipelineStatus.HEALTHY);
      expect(status.activeFailures).toHaveLength(0);
      expect(status.editorMessage).toContain('operational');
    });

    test('should detect network failure', async () => {
      monitor.registerComponent(networkService);

      networkService.setHealthy(false);
      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.overallStatus).not.toBe(PipelineStatus.HEALTHY);
      expect(status.activeFailures.length).toBeGreaterThan(0);
      expect(status.activeFailures[0].componentName).toBe('NetworkService');
    });

    test('should detect validation service crash', async () => {
      monitor.registerComponent(validationService);

      validationService.crash();
      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.activeFailures.length).toBeGreaterThan(0);
      expect(status.activeFailures[0].componentName).toBe('ValidationService');
    });

    test('should detect database outage', async () => {
      monitor.registerComponent(databaseService);

      databaseService.disconnect();
      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.activeFailures.length).toBeGreaterThan(0);
      expect(status.activeFailures[0].componentName).toBe('DatabaseService');
    });
  });

  describe('Auto-Recovery', () => {
    test('should attempt auto-recovery on failure', async () => {
      monitor.registerComponent(networkService);

      networkService.setHealthy(false);
      await monitor.performHealthCheck();

      await new Promise(resolve => setTimeout(resolve, 1500));

      const status = monitor.getStatus();
      expect(status.recentRecoveryAttempts.length).toBeGreaterThan(0);
    });

    test('should clear failure after successful recovery', async () => {
      monitor.registerComponent(validationService);

      validationService.crash();
      await monitor.performHealthCheck();

      const statusBefore = monitor.getStatus();
      expect(statusBefore.activeFailures.length).toBeGreaterThan(0);

      validationService.start();
      await new Promise(resolve => setTimeout(resolve, 2500));
      await monitor.performHealthCheck();

      const statusAfter = monitor.getStatus();
      expect(statusAfter.activeFailures.length).toBe(0);
    });
  });

  describe('Status Reporting', () => {
    test('should provide suggested actions for failures', async () => {
      monitor.registerComponent(networkService);

      networkService.setHealthy(false);
      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.suggestedActions.length).toBeGreaterThan(0);
      expect(status.suggestedActions[0]).toContain('NetworkService');
    });

    test('should provide editor-friendly messages', async () => {
      monitor.registerComponent(networkService);

      await monitor.performHealthCheck();
      const healthyStatus = monitor.getStatus();
      expect(healthyStatus.editorMessage).toContain('operational');

      networkService.setHealthy(false);
      await monitor.performHealthCheck();
      const unhealthyStatus = monitor.getStatus();
      expect(unhealthyStatus.editorMessage).toMatch(/WARNING|CRITICAL/);
    });

    test('should return detailed status with component health', async () => {
      monitor.registerComponent(networkService);
      monitor.registerComponent(validationService);

      const status = await monitor.getDetailedStatus();
      expect(status.components).toBeDefined();
      expect(status.components.length).toBe(2);
      expect(status.components[0].componentName).toBeDefined();
      expect(status.components[0].status).toBeDefined();
    });
  });

  describe('Multiple Component Failures', () => {
    test('should handle multiple simultaneous failures', async () => {
      monitor.registerComponent(networkService);
      monitor.registerComponent(validationService);
      monitor.registerComponent(databaseService);

      networkService.setHealthy(false);
      validationService.crash();
      databaseService.disconnect();

      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.activeFailures.length).toBe(3);
      expect(status.overallStatus).toBe(PipelineStatus.DOWN);
    });

    test('should report DEGRADED status with partial failures', async () => {
      monitor.registerComponent(networkService);
      monitor.registerComponent(validationService);
      monitor.registerComponent(databaseService);

      networkService.setHealthy(false);

      await monitor.performHealthCheck();

      const status = monitor.getStatus();
      expect(status.overallStatus).toBe(PipelineStatus.DEGRADED);
    });
  });

  describe('Monitoring Lifecycle', () => {
    test('should start and stop monitoring', () => {
      monitor.registerComponent(networkService);
      monitor.startMonitoring();

      expect(() => monitor.stopMonitoring()).not.toThrow();
    });

    test('should not start monitoring twice', () => {
      monitor.startMonitoring();
      monitor.startMonitoring();

      const logs = logger.getRecentLogs(10);
      const warnings = logs.filter(log => log.eventType === 'MONITOR_ALREADY_RUNNING');
      expect(warnings.length).toBeGreaterThan(0);
    });
  });
});
