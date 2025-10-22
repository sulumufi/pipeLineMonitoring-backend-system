import { PipelineMonitor } from './core/pipelineMonitor';
import { AuditLogger } from './utils/auditLogger';
import {
  NetworkService,
  ValidationService,
  DatabaseService
} from './services/pipelineComponents';

async function runDemo() {
  console.log('='.repeat(60));
  console.log('Publishing Pipeline Monitor - Demo & Log Generation');
  console.log('='.repeat(60));
  console.log('');

  const logger = new AuditLogger('./logs/demo-audit.log');
  const monitor = new PipelineMonitor(logger, 3000);

  const networkService = new NetworkService();
  const validationService = new ValidationService();
  const databaseService = new DatabaseService();

  monitor.registerComponent(networkService);
  monitor.registerComponent(validationService);
  monitor.registerComponent(databaseService);

  console.log('✓ Registered 3 pipeline components');
  console.log('');

  // Scenario 1: Healthy System
  console.log('--- SCENARIO 1: All systems healthy ---');
  await monitor.performHealthCheck();
  let status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Editor Message: ${status.editorMessage}`);
  console.log('');
  await sleep(2000);

  // Scenario 2: Network Failure -> Auto Recovery Success
  console.log('--- SCENARIO 2: Network failure with successful recovery ---');
  networkService.setHealthy(false);
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  console.log(`Failure Type: ${status.activeFailures[0]?.failureType}`);
  console.log('');

  await sleep(2000);

  // Simulate recovery
  networkService.setHealthy(true);
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log('After recovery attempt:');
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  console.log(`Recent Recovery Attempts: ${status.recentRecoveryAttempts.length}`);
  if (status.recentRecoveryAttempts.length > 0) {
    const lastAttempt = status.recentRecoveryAttempts[status.recentRecoveryAttempts.length - 1];
    console.log(`Last Recovery: ${lastAttempt.success ? 'SUCCESS' : 'FAILED'} (${lastAttempt.duration}ms)`);
  }
  console.log('');
  await sleep(2000);

  // Scenario 3: Validation Service Crash -> Recovery Failed
  console.log('--- SCENARIO 3: Validation service crash with failed recovery ---');
  validationService.crash();
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  console.log(`Suggested Actions:`);
  status.suggestedActions.forEach(action => console.log(`  - ${action}`));
  console.log('');
  await sleep(2000);

  // Scenario 4: Multiple Failures
  console.log('--- SCENARIO 4: Multiple component failures ---');
  networkService.setHealthy(false);
  databaseService.disconnect();
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  console.log(`Editor Message: ${status.editorMessage}`);
  console.log('');
  await sleep(2000);

  // Scenario 5: Partial Recovery
  console.log('--- SCENARIO 5: Partial recovery (network fixed, others still down) ---');
  networkService.setHealthy(true);
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  status.activeFailures.forEach(failure => {
    console.log(`  - ${failure.componentName}: ${failure.errorMessage}`);
  });
  console.log('');
  await sleep(2000);

  // Scenario 6: Full Recovery
  console.log('--- SCENARIO 6: Full system recovery ---');
  validationService.start();
  databaseService.connect();
  await monitor.performHealthCheck();
  status = monitor.getStatus();
  console.log(`Status: ${status.overallStatus}`);
  console.log(`Active Failures: ${status.activeFailures.length}`);
  console.log(`Total Recovery Attempts: ${status.recentRecoveryAttempts.length}`);
  console.log(`Editor Message: ${status.editorMessage}`);
  console.log('');

  console.log('='.repeat(60));
  console.log('Demo completed! Check ./logs/demo-audit.log for detailed logs');
  console.log('='.repeat(60));

  // Print sample log entries
  console.log('');
  console.log('--- SAMPLE AUDIT LOG ENTRIES ---');
  const recentLogs = logger.getRecentLogs(15);
  recentLogs.forEach(log => {
    console.log(`[${log.timestamp.toISOString()}] ${log.level} - ${log.eventType}`);
    console.log(`  ${log.message}`);
    if (log.metadata && Object.keys(log.metadata).length > 0) {
      console.log(`  Metadata: ${JSON.stringify(log.metadata, null, 2)}`);
    }
    console.log('');
  });

  monitor.stopMonitoring();
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

runDemo().catch(console.error);
