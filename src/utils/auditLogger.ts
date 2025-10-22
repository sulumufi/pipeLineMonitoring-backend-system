import winston from 'winston';
import { AuditLogEntry, LogLevel } from '../types';
import { randomUUID } from 'crypto';

export class AuditLogger {
  private logger: winston.Logger;
  private logEntries: AuditLogEntry[] = [];

  constructor(logFilePath: string = './logs/audit.log') {
    this.logger = winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json()
      ),
      transports: [
        new winston.transports.File({ filename: logFilePath }),
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
          )
        })
      ]
    });
  }

  log(level: LogLevel, eventType: string, message: string, metadata?: Record<string, any>): void {
    const entry: AuditLogEntry = {
      id: randomUUID(),
      timestamp: new Date(),
      level,
      eventType,
      message,
      metadata
    };

    this.logEntries.push(entry);

    const logMethod = this.mapLevelToWinston(level);
    this.logger[logMethod](message, { ...entry });
  }

  info(eventType: string, message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.INFO, eventType, message, metadata);
  }

  warn(eventType: string, message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.WARN, eventType, message, metadata);
  }

  error(eventType: string, message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.ERROR, eventType, message, metadata);
  }

  critical(eventType: string, message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.CRITICAL, eventType, message, metadata);
  }

  getRecentLogs(count: number = 50): AuditLogEntry[] {
    return this.logEntries.slice(-count);
  }

  private mapLevelToWinston(level: LogLevel): 'info' | 'warn' | 'error' {
    switch (level) {
      case LogLevel.INFO:
        return 'info';
      case LogLevel.WARN:
        return 'warn';
      case LogLevel.ERROR:
      case LogLevel.CRITICAL:
        return 'error';
      default:
        return 'info';
    }
  }
}
