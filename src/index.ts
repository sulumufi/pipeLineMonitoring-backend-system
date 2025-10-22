import { PipelineMonitor } from './core/pipelineMonitor';
import { AuditLogger } from './utils/auditLogger';
import { MonitoringServer } from './api/server';
import {
  NetworkService,
  ValidationService,
  DatabaseService
} from './services/pipelineComponents';

// Initialize logger
const logger = new AuditLogger('./logs/audit.log');

// Initialize monitor
const monitor = new PipelineMonitor(logger, 10000); // Check every 10 seconds

// Register pipeline components
monitor.registerComponent(new NetworkService());
monitor.registerComponent(new ValidationService());
monitor.registerComponent(new DatabaseService());

// Start monitoring
monitor.startMonitoring();

// Start API server
const server = new MonitoringServer(monitor, 3000);
server.start();

logger.info('SYSTEM_STARTED', 'Publishing pipeline monitoring system started successfully');

// Graceful shutdown
process.on('SIGINT', () => {
  logger.info('SYSTEM_SHUTDOWN', 'Shutting down monitoring system');
  monitor.stopMonitoring();
  process.exit(0);
});

// Export for testing
export { monitor, logger, server };
