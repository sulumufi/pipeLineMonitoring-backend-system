import express, { Request, Response } from 'express';
import { PipelineMonitor } from '../core/pipelineMonitor';

export class MonitoringServer {
  private app: express.Application;
  private port: number;

  constructor(private monitor: PipelineMonitor, port: number = 3000) {
    this.app = express();
    this.port = port;
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.use(express.json());

    // Health status endpoint
    this.app.get('/api/pipeline/status', async (req: Request, res: Response) => {
      try {
        const detailed = req.query.detailed === 'true';
        const status = detailed
          ? await this.monitor.getDetailedStatus()
          : this.monitor.getStatus();

        res.json({
          success: true,
          data: status
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: (error as Error).message
        });
      }
    });

    // Trigger manual health check
    this.app.post('/api/pipeline/check', async (req: Request, res: Response) => {
      try {
        await this.monitor.performHealthCheck();
        const status = this.monitor.getStatus();

        res.json({
          success: true,
          message: 'Health check completed',
          data: status
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: (error as Error).message
        });
      }
    });

    // Simple health endpoint for the API itself
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({ status: 'ok', timestamp: new Date() });
    });
  }

  start(): void {
    this.app.listen(this.port, () => {
      console.log(`Monitoring API server running on port ${this.port}`);
      console.log(`Status endpoint: http://localhost:${this.port}/api/pipeline/status`);
      console.log(`Detailed status: http://localhost:${this.port}/api/pipeline/status?detailed=true`);
    });
  }

  getApp(): express.Application {
    return this.app;
  }
}
