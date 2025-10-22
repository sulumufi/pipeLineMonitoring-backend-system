import { PipelineStatus, HealthCheckResult } from '../types';

export interface IPipelineComponent {
  name: string;
  checkHealth(): Promise<HealthCheckResult>;
  recover(): Promise<boolean>;
}

export class NetworkService implements IPipelineComponent {
  name = 'NetworkService';
  private isHealthy = true;

  async checkHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      // Simulate network check
      await this.simulateNetworkCall();

      return {
        componentName: this.name,
        status: this.isHealthy ? PipelineStatus.HEALTHY : PipelineStatus.DOWN,
        timestamp: new Date(),
        responseTime: Date.now() - startTime
      };
    } catch (error) {
      return {
        componentName: this.name,
        status: PipelineStatus.DOWN,
        timestamp: new Date(),
        responseTime: Date.now() - startTime,
        error: error as Error
      };
    }
  }

  async recover(): Promise<boolean> {
    // Simulate recovery attempt
    await new Promise(resolve => setTimeout(resolve, 1000));
    this.isHealthy = Math.random() > 0.3; // 70% success rate
    return this.isHealthy;
  }

  // For testing: manually set health status
  setHealthy(healthy: boolean): void {
    this.isHealthy = healthy;
  }

  private async simulateNetworkCall(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 100));
    if (!this.isHealthy) {
      throw new Error('Network connection failed');
    }
  }
}

export class ValidationService implements IPipelineComponent {
  name = 'ValidationService';
  private isRunning = true;

  async checkHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      if (!this.isRunning) {
        throw new Error('Validation service is not running');
      }

      return {
        componentName: this.name,
        status: PipelineStatus.HEALTHY,
        timestamp: new Date(),
        responseTime: Date.now() - startTime
      };
    } catch (error) {
      return {
        componentName: this.name,
        status: PipelineStatus.DOWN,
        timestamp: new Date(),
        responseTime: Date.now() - startTime,
        error: error as Error
      };
    }
  }

  async recover(): Promise<boolean> {
    // Simulate service restart
    await new Promise(resolve => setTimeout(resolve, 2000));
    this.isRunning = Math.random() > 0.2; // 80% success rate
    return this.isRunning;
  }

  // For testing: manually crash the service
  crash(): void {
    this.isRunning = false;
  }

  // For testing: manually start the service
  start(): void {
    this.isRunning = true;
  }
}

export class DatabaseService implements IPipelineComponent {
  name = 'DatabaseService';
  private isConnected = true;

  async checkHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      await this.simulateDbQuery();

      return {
        componentName: this.name,
        status: this.isConnected ? PipelineStatus.HEALTHY : PipelineStatus.DOWN,
        timestamp: new Date(),
        responseTime: Date.now() - startTime,
        metadata: { connectionPool: this.isConnected ? 'active' : 'disconnected' }
      };
    } catch (error) {
      return {
        componentName: this.name,
        status: PipelineStatus.DOWN,
        timestamp: new Date(),
        responseTime: Date.now() - startTime,
        error: error as Error
      };
    }
  }

  async recover(): Promise<boolean> {
    // Simulate database reconnection
    await new Promise(resolve => setTimeout(resolve, 3000));
    this.isConnected = Math.random() > 0.25; // 75% success rate
    return this.isConnected;
  }

  // For testing: manually disconnect
  disconnect(): void {
    this.isConnected = false;
  }

  // For testing: manually connect
  connect(): void {
    this.isConnected = true;
  }

  private async simulateDbQuery(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (!this.isConnected) {
      throw new Error('Database connection lost');
    }
  }
}
