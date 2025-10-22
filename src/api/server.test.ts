import request from 'supertest';
import { MonitoringServer } from './server';
import { PipelineMonitor } from '../core/pipelineMonitor';
import { AuditLogger } from '../utils/auditLogger';
import { NetworkService, ValidationService } from '../services/pipelineComponents';
import { PipelineStatus } from '../types';

describe('MonitoringServer API', () => {
  let server: MonitoringServer;
  let monitor: PipelineMonitor;
  let logger: AuditLogger;
  let networkService: NetworkService;
  let validationService: ValidationService;

  beforeEach(() => {
    logger = new AuditLogger('./logs/test-api.log');
    monitor = new PipelineMonitor(logger, 5000);
    networkService = new NetworkService();
    validationService = new ValidationService();

    monitor.registerComponent(networkService);
    monitor.registerComponent(validationService);

    server = new MonitoringServer(monitor, 3001);
  });

  afterEach(() => {
    monitor.stopMonitoring();
  });

  describe('GET /api/pipeline/status', () => {
    test('should return pipeline status', async () => {
      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.overallStatus).toBeDefined();
      expect(response.body.data.timestamp).toBeDefined();
    });

    test('should return healthy status when all components are healthy', async () => {
      await monitor.performHealthCheck();

      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.data.overallStatus).toBe(PipelineStatus.HEALTHY);
      expect(response.body.data.activeFailures).toHaveLength(0);
    });

    test('should return unhealthy status when component fails', async () => {
      networkService.setHealthy(false);
      await monitor.performHealthCheck();

      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.data.overallStatus).not.toBe(PipelineStatus.HEALTHY);
      expect(response.body.data.activeFailures.length).toBeGreaterThan(0);
    });

    test('should return detailed status when requested', async () => {
      const response = await request(server.getApp())
        .get('/api/pipeline/status?detailed=true')
        .expect(200);

      expect(response.body.data.components).toBeDefined();
      expect(response.body.data.components.length).toBeGreaterThan(0);
    });

    test('should include suggested actions in response', async () => {
      networkService.setHealthy(false);
      await monitor.performHealthCheck();

      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.data.suggestedActions).toBeDefined();
      expect(response.body.data.suggestedActions.length).toBeGreaterThan(0);
    });

    test('should include editor message in response', async () => {
      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.data.editorMessage).toBeDefined();
      expect(typeof response.body.data.editorMessage).toBe('string');
    });
  });

  describe('POST /api/pipeline/check', () => {
    test('should trigger manual health check', async () => {
      const response = await request(server.getApp())
        .post('/api/pipeline/check')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('Health check completed');
      expect(response.body.data).toBeDefined();
    });

    test('should detect failures in manual check', async () => {
      validationService.crash();

      const response = await request(server.getApp())
        .post('/api/pipeline/check')
        .expect(200);

      expect(response.body.data.activeFailures.length).toBeGreaterThan(0);
    });
  });

  describe('GET /health', () => {
    test('should return API health status', async () => {
      const response = await request(server.getApp())
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    test('should handle errors gracefully', async () => {
      // This test ensures the API doesn't crash on edge cases
      const response = await request(server.getApp())
        .get('/api/pipeline/status')
        .expect(200);

      expect(response.body.success).toBeDefined();
    });
  });
});
