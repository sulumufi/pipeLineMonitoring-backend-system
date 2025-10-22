# Publishing Pipeline Monitoring System

A robust backend monitoring system for EssentiallySports' article publishing pipeline. Automatically detects failures, attempts recovery, and provides clear status reports to editors.

---

## 1. Architecture & Component Interconnections

### System Overview

The monitoring system is built with a modular architecture consisting of 6 main components:

```
┌──────────────────────────────────────────────────────────────┐
│                      MonitoringServer                         │
│                    (Express REST API)                         │
└────────────────────────┬─────────────────────────────────────┘
                         │ uses
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                    PipelineMonitor                            │
│              (Central orchestrator)                           │
│  • Manages health checks                                      │
│  • Tracks active failures                                     │
│  • Triggers recovery                                          │
└─────┬──────────────────┬───────────────────┬─────────────────┘
      │                  │                   │
      │ uses             │ uses              │ registers
      ▼                  ▼                   ▼
┌────────────┐   ┌──────────────┐   ┌──────────────────────┐
│   Audit    │   │  Recovery    │   │  Pipeline Components │
│   Logger   │   │  Manager     │   │  • NetworkService    │
│            │   │              │   │  • ValidationService │
└────────────┘   └──────────────┘   │  • DatabaseService   │
                                     └──────────────────────┘
```

### Component Details

#### 1. **PipelineMonitor** (`src/core/pipelineMonitor.ts`)

**Role:** Central orchestrator that coordinates all monitoring activities.

**Responsibilities:**
- Registers pipeline components (Network, Validation, Database)
- Performs periodic health checks on all components
- Detects failures and creates FailureEvents
- Delegates recovery to RecoveryManager
- Tracks active failures in real-time
- Generates status reports

**Key Methods:**
- `registerComponent()`: Add components to monitor
- `startMonitoring()`: Begin periodic health checks
- `performHealthCheck()`: Check all components
- `getStatus()`: Get current pipeline status
- `getDetailedStatus()`: Get comprehensive status with component details

**Data Flow:**
1. Every N seconds → triggers health checks on all components
2. Component returns `HealthCheckResult`
3. If DOWN → creates `FailureEvent` → triggers recovery
4. If recovered → removes from active failures

---

#### 2. **RecoveryManager** (`src/core/recoveryManager.ts`)

**Role:** Handles automatic recovery attempts for failed components.

**Responsibilities:**
- Determines appropriate recovery action based on failure type
- Executes recovery with retry limits (default: 3 attempts)
- Tracks recovery attempts and outcomes
- Generates user-facing messages and suggested actions

**Recovery Actions by Failure Type:**
| Failure Type | Recovery Action |
|--------------|-----------------|
| `NETWORK_ERROR` | Retry request |
| `VALIDATION_SERVICE_CRASH` | Restart service |
| `DATABASE_OUTAGE` | Reconnect database |
| `TIMEOUT` | Retry request |
| `UNKNOWN` | Manual intervention |

**Key Methods:**
- `attemptRecovery()`: Attempt to recover a failed component
- `getSuggestedActions()`: Get recovery suggestions for editors
- `getEditorMessage()`: Get human-readable status message

---

#### 3. **Pipeline Components** (`src/services/pipelineComponents.ts`)

**Role:** Individual services that make up the publishing pipeline.

**Components:**
- **NetworkService**: Handles external API calls
- **ValidationService**: Validates article content
- **DatabaseService**: Manages database connections

**Interface (IPipelineComponent):**
```typescript
interface IPipelineComponent {
  name: string;
  checkHealth(): Promise<HealthCheckResult>;
  recover(): Promise<boolean>;
}
```

Each component:
1. Implements health check logic
2. Returns status (HEALTHY/DOWN) with timing and error details
3. Implements recovery logic specific to its failure mode

---

#### 4. **AuditLogger** (`src/utils/auditLogger.ts`)

**Role:** Centralized logging for all system events.

**Features:**
- Logs to both file (`./logs/audit.log`) and console
- Structured JSON logging with timestamps
- Log levels: INFO, WARN, ERROR, CRITICAL
- Maintains in-memory log history

**Event Types Logged:**
- `COMPONENT_REGISTERED`: Component added to monitor
- `MONITOR_STARTED/STOPPED`: Monitoring lifecycle
- `HEALTH_CHECK_STARTED`: Health check initiated
- `FAILURE_DETECTED`: Component failure found
- `RECOVERY_STARTED/SUCCEEDED/FAILED`: Recovery attempts
- `COMPONENT_RECOVERED`: Component back to healthy

---

#### 5. **MonitoringServer** (`src/api/server.ts`)

**Role:** REST API for accessing monitoring data.

**Endpoints:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/pipeline/status` | Get current pipeline status |
| `GET` | `/api/pipeline/status?detailed=true` | Get detailed status with all components |
| `POST` | `/api/pipeline/check` | Trigger manual health check |
| `GET` | `/health` | API server health check |

**Response Format:**
```json
{
  "success": true,
  "data": {
    "overallStatus": "HEALTHY",
    "timestamp": "2025-10-22T10:30:00Z",
    "activeFailures": [],
    "suggestedActions": ["System is healthy. No action required."],
    "editorMessage": "Publishing pipeline is operational."
  }
}
```

---

#### 6. **Type Definitions** (`src/types/index.ts`)

**Core Types:**

**PipelineStatus**:
- `HEALTHY`: All components working
- `DEGRADED`: Some components down (< 50%)
- `DOWN`: Majority of components down (≥ 50%)
- `RECOVERING`: Active recovery in progress

**FailureType**: Network, Validation, Database, Timeout, Unknown

**RecoveryAction**: Retry, Restart, Reconnect, Failover, Manual

---

### Data Flow Example: Failure Detection & Recovery

```
1. PipelineMonitor runs periodic health check
   ↓
2. DatabaseService.checkHealth() returns DOWN
   ↓
3. PipelineMonitor creates FailureEvent
   ↓
4. AuditLogger logs "FAILURE_DETECTED"
   ↓
5. PipelineMonitor → RecoveryManager.attemptRecovery()
   ↓
6. RecoveryManager determines action: RECONNECT_DATABASE
   ↓
7. Calls DatabaseService.recover()
   ↓
8. If success:
   - Logs "RECOVERY_SUCCEEDED"
   - Removes from activeFailures
   ↓
9. If failure (and retries < 3):
   - Logs "RECOVERY_FAILED"
   - Waits for next health check
   ↓
10. Editor hits /api/pipeline/status
    ↓
11. Gets: "Auto-recovery in progress - Retry 2/3"
```

---

## 2. Run Instructions & Log Interpretation

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
npm install
```

### Running the System

**Development Mode:**
```bash
npm run dev
```

**Production Mode:**
```bash
npm run build
npm start
```

**Run Tests:**
```bash
npm test
```

**Run Demo (simulates failures):**
```bash
npm run demo
```

### System Configuration

Default settings (configurable in `src/index.ts`):

- **Health Check Interval**: 10 seconds
- **API Port**: 3000
- **Log File**: `./logs/audit.log`
- **Max Retry Attempts**: 3

---

### API Usage Examples

**Check Pipeline Status:**
```bash
curl http://localhost:3000/api/pipeline/status
```

**Get Detailed Status:**
```bash
curl http://localhost:3000/api/pipeline/status?detailed=true
```

**Trigger Manual Health Check:**
```bash
curl -X POST http://localhost:3000/api/pipeline/check
```

---

### Log Interpretation Guide

Logs are written to:
1. **File**: `./logs/audit.log` (JSON format)
2. **Console**: Color-coded output

#### Log Structure

```json
{
  "id": "uuid",
  "timestamp": "2025-10-22T10:30:00.000Z",
  "level": "INFO|WARN|ERROR|CRITICAL",
  "eventType": "EVENT_TYPE",
  "message": "Human-readable message",
  "metadata": { "additional": "context" }
}
```

#### Key Event Types & What They Mean

##### System Lifecycle

**`SYSTEM_STARTED`** (INFO)
```json
{
  "level": "INFO",
  "eventType": "SYSTEM_STARTED",
  "message": "Publishing pipeline monitoring system started successfully"
}
```
✅ System is up and running.

**`MONITOR_STARTED`** (INFO)
```json
{
  "eventType": "MONITOR_STARTED",
  "message": "Pipeline monitoring started",
  "metadata": { "intervalMs": 10000 }
}
```
✅ Periodic health checks are active (every 10 seconds).

---

##### Component Registration

**`COMPONENT_REGISTERED`** (INFO)
```json
{
  "eventType": "COMPONENT_REGISTERED",
  "message": "Registered component: NetworkService",
  "metadata": { "componentName": "NetworkService" }
}
```
✅ Component added to monitoring.

---

##### Health Checks

**`HEALTH_CHECK_STARTED`** (INFO)
```json
{
  "eventType": "HEALTH_CHECK_STARTED",
  "message": "Performing health check on all components"
}
```
✅ Routine health check in progress.

---

##### Failure Detection

**`FAILURE_DETECTED`** (ERROR)
```json
{
  "level": "ERROR",
  "eventType": "FAILURE_DETECTED",
  "message": "Component DatabaseService is down: Database connection lost",
  "metadata": {
    "componentName": "DatabaseService",
    "failureId": "abc-123",
    "errorMessage": "Database connection lost"
  }
}
```
🚨 **Action Required**: Component is failing. Recovery will be attempted automatically.

**What it means:**
- A critical component failed its health check
- System creates a FailureEvent with unique ID
- Automatic recovery will be triggered

---

##### Recovery Attempts

**`RECOVERY_SUCCEEDED`** (INFO)
```json
{
  "level": "INFO",
  "eventType": "RECOVERY_SUCCEEDED",
  "message": "Recovered DatabaseService",
  "metadata": {
    "failureId": "abc-123",
    "action": "RECONNECT_DATABASE"
  }
}
```
✅ **Good News**: Component recovered successfully. No action needed.

**`RECOVERY_FAILED`** (ERROR)
```json
{
  "level": "ERROR",
  "eventType": "RECOVERY_FAILED",
  "message": "DatabaseService: Recovery action failed",
  "metadata": {
    "failureId": "abc-123",
    "action": "RECONNECT_DATABASE",
    "retryCount": 2
  }
}
```
⚠️ **Warning**: Recovery failed. System will retry (up to 3 times).

---

##### Component Recovery

**`COMPONENT_RECOVERED`** (INFO)
```json
{
  "eventType": "COMPONENT_RECOVERED",
  "message": "Component DatabaseService is now healthy",
  "metadata": { "componentName": "DatabaseService" }
}
```
✅ Component is back online and healthy.

---

### Reading Log Patterns

#### Healthy System
```
INFO  SYSTEM_STARTED: Pipeline monitoring system started
INFO  COMPONENT_REGISTERED: NetworkService
INFO  COMPONENT_REGISTERED: ValidationService
INFO  COMPONENT_REGISTERED: DatabaseService
INFO  MONITOR_STARTED: Pipeline monitoring started
INFO  HEALTH_CHECK_STARTED: Performing health check
```

#### Component Failure → Successful Recovery
```
ERROR FAILURE_DETECTED: DatabaseService is down
INFO  RECOVERY_SUCCEEDED: Recovered DatabaseService
INFO  COMPONENT_RECOVERED: DatabaseService is now healthy
```

#### Component Failure → Failed Recovery → Max Retries
```
ERROR FAILURE_DETECTED: ValidationService is down
ERROR RECOVERY_FAILED: Recovery action failed (retry 1/3)
ERROR RECOVERY_FAILED: Recovery action failed (retry 2/3)
ERROR RECOVERY_FAILED: Recovery action failed (retry 3/3)
```
🚨 **Critical**: Manual intervention required.

---

### Status Report Interpretation

When you call `/api/pipeline/status`, you'll get a report:

#### Example: Healthy System
```json
{
  "overallStatus": "HEALTHY",
  "activeFailures": [],
  "suggestedActions": ["System is healthy. No action required."],
  "editorMessage": "Publishing pipeline is operational."
}
```
✅ **Editor Action**: None. Publish freely.

---

#### Example: Component Failing (Auto-Recovery)
```json
{
  "overallStatus": "DEGRADED",
  "activeFailures": [{
    "componentName": "DatabaseService",
    "failureType": "DATABASE_OUTAGE",
    "errorMessage": "Database connection lost"
  }],
  "suggestedActions": [
    "DatabaseService: Auto-recovery (RECONNECT_DATABASE) - Retry 1/3"
  ],
  "editorMessage": "WARNING: Pipeline experiencing issues. Auto-recovery in progress. Temporary delays expected."
}
```
⚠️ **Editor Action**: Wait. System is self-healing.

---

#### Example: Critical Failure (Max Retries Exceeded)
```json
{
  "overallStatus": "DOWN",
  "activeFailures": [{
    "componentName": "ValidationService",
    "failureType": "VALIDATION_SERVICE_CRASH"
  }],
  "suggestedActions": [
    "ValidationService: Manual intervention required. Check /logs/audit.log"
  ],
  "editorMessage": "CRITICAL: Pipeline down. 1 component(s) need attention. Contact support if urgent."
}
```
🚨 **Editor Action**: Contact engineering team immediately.

---

### Troubleshooting Common Issues

**Problem**: Logs show repeated `RECOVERY_FAILED` for same component

**Diagnosis**: Check the `retryCount` in logs. If it reaches 3, manual intervention needed.

**Solution**:
1. Check logs for error details
2. Contact engineering team
3. Review `/logs/audit.log` for full error stack

---

**Problem**: API returns 500 error

**Diagnosis**: Monitor or component threw unexpected error.

**Solution**:
1. Check console/logs for stack traces
2. Restart the system: `npm run dev`

---

**Problem**: No logs appearing

**Diagnosis**: Logger not initialized or file permissions issue.

**Solution**:
1. Check if `./logs/` directory exists
2. Verify write permissions: `mkdir -p logs`

---

### Testing Scenarios

The test suite covers:

1. ✅ **Failure detection**: Components report failures correctly
2. ✅ **Recovery success**: System recovers from failures
3. ✅ **Recovery failure**: Max retries trigger manual intervention
4. ✅ **Multiple failures**: System handles concurrent failures
5. ✅ **Status reporting**: API returns correct status

Run tests:
```bash
npm test
```

---

### Production Deployment Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure log rotation (use `winston-daily-rotate-file`)
- [ ] Set appropriate health check interval (default: 10s)
- [ ] Monitor disk space for logs
- [ ] Set up alerts for `CRITICAL` log events
- [ ] Configure max retry attempts based on SLA
- [ ] Set up monitoring for the monitor itself (meta-monitoring)

---

## Summary

This monitoring system provides:
- ✅ Automatic failure detection
- ✅ Intelligent recovery attempts
- ✅ Clear editor-facing messages
- ✅ Comprehensive audit logging
- ✅ REST API for status checks
- ✅ Minimal engineering intervention

For questions or issues, check the logs at `./logs/audit.log` first, then contact the engineering team.
