// 日志级别
export type LogLevel = "debug" | "info" | "warn" | "error";

/**
 * 日志输出格式枚举
 */
export enum LogFormat {
  TEXT = "text",
  JSON = "json",
}

/**
 * 增强的日志配置接口
 */
export interface LoggerConfig {
  format: LogFormat;
  enableColors: boolean;
  includeStack: boolean;
  timestampFormat: string;
  // 新增：详细信息配置
  includeEnvironment: boolean;
  includePerformance: boolean;
  includeTrace: boolean;
  // 新增：日志级别控制
  minLevel: LogLevel;
  // 新增：输出配置
  prettyPrint: boolean;
  maxDataSize: number;
}

/**
 * 增强的JSON日志结构
 */
export interface JsonLogEntry {
  timestamp: string;
  level: LogLevel;
  context: string;
  logId: string;
  message: string;
  data?: any;
  error?: {
    message: string;
    stack?: string;
    type?: string;
  };
  metadata?: Record<string, any>;
  // 新增：运行环境信息
  environment: {
    nodeVersion?: string;
    platform?: string;
    memoryUsage?: NodeJS.MemoryUsage;
    uptime?: number;
  };
  // 新增：字段捷径上下文
  fieldContext: {
    baseID?: string;
    tableID?: string;
    packID?: string;
    tenantKey?: string;
    timeZone?: string;
    baseSignature?: string;
  };
  // 新增：请求链路信息
  trace: {
    traceId: string;
    spanId: string;
    parentSpanId?: string;
    operationName: string;
    startTime: number;
    duration?: number;
  };
  // 新增：性能指标
  performance?: {
    memoryUsed?: number;
    cpuUsage?: number;
    requestCount?: number;
    responseTime?: number;
  };
}

/**
 * 带logid的增强日志工具类
 * 支持详细的运行过程信息、上下文信息和追踪信息
 */
export class Logger {
  private logid: string;
  private context: string;
  private config: LoggerConfig;
  private metadata: Record<string, any>;
  private fieldContext: any; // FieldContext
  private traceId: string;
  private spanId: string;
  private parentSpanId?: string;
  private operationStartTime: number;

  constructor(
    logid: string,
    context: string = "FieldShortcut",
    config: Partial<LoggerConfig> = {},
    fieldContext?: any
  ) {
    this.logid = logid;
    this.context = context;
    this.fieldContext = fieldContext;
    this.config = {
      format: LogFormat.JSON,
      enableColors: true,
      includeStack: true,
      timestampFormat: "ISO",
      includeEnvironment: true,
      includePerformance: true,
      includeTrace: true,
      minLevel: "debug",
      prettyPrint: false,
      maxDataSize: 10000,
      ...config,
    };
    this.metadata = {};

    // 初始化追踪信息
    this.traceId = this.generateTraceId();
    this.spanId = this.generateSpanId();
    this.operationStartTime = Date.now();
  }

  /**
   * 设置元数据
   */
  setMetadata(key: string, value: any): void {
    this.metadata[key] = value;
  }

  /**
   * 设置字段上下文
   */
  setFieldContext(fieldContext: any): void {
    this.fieldContext = fieldContext;
  }

  /**
   * 生成追踪ID
   */
  private generateTraceId(): string {
    return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 生成范围ID
   */
  private generateSpanId(): string {
    return `span-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
  }

  /**
   * 获取运行环境信息
   */
  private getEnvironmentInfo(): any {
    if (!this.config.includeEnvironment) return undefined;

    try {
      return {
        nodeVersion: process.version,
        platform: process.platform,
        memoryUsage: process.memoryUsage(),
        uptime: process.uptime(),
      };
    } catch (error) {
      return {
        nodeVersion: "unknown",
        platform: "unknown",
        error: "Failed to get environment info",
      };
    }
  }

  /**
   * 获取字段上下文信息
   */
  private getFieldContextInfo(): any {
    if (!this.fieldContext) return {};

    return {
      baseID: this.fieldContext.baseID,
      tableID: this.fieldContext.tableID,
      packID: this.fieldContext.packID,
      tenantKey: this.fieldContext.tenantKey,
      timeZone: this.fieldContext.timeZone,
      baseSignature: this.fieldContext.baseSignature
        ? this.fieldContext.baseSignature.substring(0, 20) + "..."
        : undefined,
    };
  }

  /**
   * 获取性能信息
   */
  private getPerformanceInfo(): any {
    if (!this.config.includePerformance) return undefined;

    try {
      const memUsage = process.memoryUsage();
      return {
        memoryUsed: memUsage.heapUsed,
        memoryTotal: memUsage.heapTotal,
        externalMemory: memUsage.external,
        rss: memUsage.rss,
      };
    } catch (error) {
      return {
        error: "Failed to get performance info",
      };
    }
  }

  /**
   * 获取追踪信息
   */
  private getTraceInfo(operationName: string): any {
    if (!this.config.includeTrace) return undefined;

    return {
      traceId: this.traceId,
      spanId: this.spanId,
      parentSpanId: this.parentSpanId,
      operationName,
      startTime: this.operationStartTime,
      duration: Date.now() - this.operationStartTime,
    };
  }

  /**
   * 截断过大的数据
   */
  private truncateData(data: any): any {
    if (!data || typeof data !== "object") return data;

    const dataStr = JSON.stringify(data);
    if (dataStr.length <= this.config.maxDataSize) return data;

    return {
      ...data,
      _truncated: true,
      _originalSize: dataStr.length,
      _message: `Data truncated (original size: ${dataStr.length} chars)`,
    };
  }

  /**
   * 获取格式化的时间戳
   */
  private getTimestamp(): string {
    const now = new Date();
    switch (this.config.timestampFormat) {
      case "ISO":
        return now.toISOString();
      case "locale":
        return now.toLocaleString();
      case "unix":
        return now.getTime().toString();
      default:
        return now.toISOString();
    }
  }

  /**
   * 处理错误对象
   */
  private processError(error: any): {
    message: string;
    stack?: string;
    type?: string;
  } {
    if (error instanceof Error) {
      return {
        message: error.message,
        stack: this.config.includeStack ? error.stack : undefined,
        type: error.constructor.name,
      };
    }

    if (typeof error === "string") {
      return { message: error };
    }

    if (error && typeof error === "object") {
      return {
        message: error.message || JSON.stringify(error),
        stack: error.stack,
        type: error.type || error.constructor?.name,
      };
    }

    return { message: String(error) };
  }

  /**
   * 创建增强的JSON日志项
   */
  private createJsonLogEntry(
    level: LogLevel,
    message: string,
    data?: any,
    error?: any,
    operationName?: string
  ): JsonLogEntry {
    const entry: JsonLogEntry = {
      timestamp: this.getTimestamp(),
      level,
      context: this.context,
      logId: this.logid,
      message,

      // 运行环境信息
      environment: this.getEnvironmentInfo(),

      // 字段上下文信息
      fieldContext: this.getFieldContextInfo(),

      // 追踪信息
      trace: this.getTraceInfo(operationName || message),
    };

    // 数据信息（截断处理）
    if (data !== undefined) {
      entry.data = this.truncateData(data);
    }

    // 错误信息
    if (error !== undefined) {
      entry.error = this.processError(error);
    }

    // 元数据
    if (Object.keys(this.metadata).length > 0) {
      entry.metadata = { ...this.metadata };
    }

    // 性能信息
    const perfInfo = this.getPerformanceInfo();
    if (perfInfo) {
      entry.performance = perfInfo;
    }

    return entry;
  }

  /**
   * 格式化文本日志消息
   */
  private formatTextMessage(level: LogLevel, message: string): string {
    const timestamp = this.getTimestamp();
    const levelUpper = level.toUpperCase();

    if (this.config.enableColors) {
      const colors = {
        debug: "\x1b[36m", // 蓝绿色
        info: "\x1b[32m", // 绿色
        warn: "\x1b[33m", // 黄色
        error: "\x1b[31m", // 红色
        reset: "\x1b[0m", // 重置
      };

      return `${colors[level]}[${timestamp}] [${levelUpper}] [${this.context}] [LogID: ${this.logid}] ${message}${colors.reset}`;
    }

    return `[${timestamp}] [${levelUpper}] [${this.context}] [LogID: ${this.logid}] ${message}`;
  }

  /**
   * 检查日志级别是否允许输出
   */
  private shouldLog(level: LogLevel): boolean {
    const levelOrder = { debug: 0, info: 1, warn: 2, error: 3 };
    return levelOrder[level] >= levelOrder[this.config.minLevel];
  }

  /**
   * 输出日志
   */
  private outputLog(
    level: LogLevel,
    message: string,
    data?: any,
    error?: any,
    operationName?: string
  ): void {
    if (!this.shouldLog(level)) return;

    const consoleMethod = {
      debug: console.debug,
      info: console.log,
      warn: console.warn,
      error: console.error,
    }[level];

    if (this.config.format === LogFormat.JSON) {
      const jsonEntry = this.createJsonLogEntry(
        level,
        message,
        data,
        error,
        operationName
      );
      const jsonString = this.config.prettyPrint
        ? JSON.stringify(jsonEntry, null, 2)
        : JSON.stringify(jsonEntry);
      consoleMethod(jsonString);
    } else {
      const textMessage = this.formatTextMessage(level, message);
      if (data !== undefined || error !== undefined) {
        const additionalData = [];
        if (data !== undefined) additionalData.push(data);
        if (error !== undefined) additionalData.push(error);
        consoleMethod(textMessage, ...additionalData);
      } else {
        consoleMethod(textMessage);
      }
    }
  }

  /**
   * 输出调试信息
   */
  debug(message: string, data?: any, operationName?: string): void {
    this.outputLog("debug", message, data, undefined, operationName);
  }

  /**
   * 输出一般信息
   */
  info(message: string, data?: any, operationName?: string): void {
    this.outputLog("info", message, data, undefined, operationName);
  }

  /**
   * 输出警告信息
   */
  warn(message: string, data?: any, operationName?: string): void {
    this.outputLog("warn", message, data, undefined, operationName);
  }

  /**
   * 输出错误信息
   */
  error(message: string, error?: any, operationName?: string): void {
    this.outputLog("error", message, undefined, error, operationName);
  }

  /**
   * 统计日志方法（记录执行时间）
   */
  time(label: string, operationName?: string): void {
    this.setMetadata(`timer_${label}`, Date.now());
    this.debug(
      `Timer started: ${label}`,
      undefined,
      operationName || `timer.${label}.start`
    );
  }

  /**
   * 结束计时并记录执行时间
   */
  timeEnd(label: string, operationName?: string): void {
    const startTime = this.metadata[`timer_${label}`];
    if (startTime) {
      const duration = Date.now() - startTime;
      delete this.metadata[`timer_${label}`];
      this.info(
        `Timer ended: ${label}`,
        { duration: `${duration}ms`, label },
        operationName || `timer.${label}.end`
      );
    } else {
      this.warn(
        `Timer not found: ${label}`,
        undefined,
        operationName || `timer.${label}.notfound`
      );
    }
  }

  /**
   * 记录性能指标
   */
  metric(
    name: string,
    value: number,
    unit: string = "ms",
    operationName?: string
  ): void {
    this.info(
      `Metric: ${name}`,
      {
        metricName: name,
        value,
        unit,
        timestamp: Date.now(),
      },
      operationName || `metric.${name}`
    );
  }

  /**
   * 记录用户操作
   */
  action(actionName: string, details?: any, operationName?: string): void {
    this.info(
      `Action: ${actionName}`,
      {
        actionName,
        details,
        timestamp: Date.now(),
      },
      operationName || `action.${actionName}`
    );
  }

  /**
   * 记录API调用（增强版）
   */
  apiCall(
    method: string,
    url: string,
    statusCode?: number,
    duration?: number,
    requestId?: string,
    traceHeaders?: Record<string, string>
  ): void {
    this.info(
      `API Call: ${method} ${url}`,
      {
        method,
        url,
        statusCode,
        duration: duration ? `${duration}ms` : undefined,
        requestId,
        traceHeaders,
        timestamp: Date.now(),
      },
      `api.${method.toLowerCase()}.${url.replace(/[^a-zA-Z0-9]/g, "_")}`
    );
  }

  /**
   * 记录字段执行开始
   */
  fieldExecutionStart(fieldId: string, inputData: any): void {
    this.setMetadata("fieldExecutionStart", Date.now());
    this.info(
      `字段执行开始: ${fieldId}`,
      {
        fieldId,
        inputKeys: Object.keys(inputData || {}),
        inputDataSize: JSON.stringify(inputData || {}).length,
      },
      `field.${fieldId}.start`
    );
  }

  /**
   * 记录字段执行结束
   */
  fieldExecutionEnd(
    fieldId: string,
    success: boolean,
    resultData?: any,
    errorInfo?: any
  ): void {
    const startTime = this.metadata["fieldExecutionStart"];
    const duration = startTime ? Date.now() - startTime : undefined;

    const logData = {
      fieldId,
      success,
      duration: duration ? `${duration}ms` : undefined,
      resultDataSize: resultData ? JSON.stringify(resultData).length : 0,
      errorInfo,
    };

    if (success) {
      this.info(
        `字段执行成功: ${fieldId}`,
        logData,
        `field.${fieldId}.success`
      );
    } else {
      this.error(
        `字段执行失败: ${fieldId}`,
        errorInfo,
        `field.${fieldId}.error`
      );
    }
  }

  /**
   * 创建子上下文的Logger
   */
  createChild(childContext: string, inheritMetadata: boolean = true): Logger {
    const childLogger = new Logger(
      this.logid,
      `${this.context}:${childContext}`,
      this.config,
      this.fieldContext
    );

    // 继承追踪信息
    childLogger.traceId = this.traceId;
    childLogger.parentSpanId = this.spanId;
    childLogger.spanId = this.generateSpanId();

    if (inheritMetadata) {
      childLogger.metadata = { ...this.metadata };
    }

    return childLogger;
  }

  /**
   * 创建新的操作范围
   */
  createOperationScope(operationName: string): Logger {
    const operationLogger = this.createChild(operationName);
    operationLogger.operationStartTime = Date.now();
    operationLogger.info(
      `操作开始: ${operationName}`,
      undefined,
      operationName
    );
    return operationLogger;
  }

  /**
   * 结束操作范围
   */
  endOperationScope(
    operationName: string,
    success: boolean = true,
    data?: any
  ): void {
    const duration = Date.now() - this.operationStartTime;
    const logData = {
      operationName,
      success,
      duration: `${duration}ms`,
      data,
    };

    if (success) {
      this.info(`操作完成: ${operationName}`, logData, operationName);
    } else {
      this.error(`操作失败: ${operationName}`, data, operationName);
    }
  }

  /**
   * 获取当前logid
   */
  getLogId(): string {
    return this.logid;
  }

  /**
   * 获取当前上下文
   */
  getContext(): string {
    return this.context;
  }

  /**
   * 获取当前配置
   */
  getConfig(): LoggerConfig {
    return { ...this.config };
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 获取元数据
   */
  getMetadata(): Record<string, any> {
    return { ...this.metadata };
  }

  /**
   * 清空元数据
   */
  clearMetadata(): void {
    this.metadata = {};
  }
}

/**
 * 全局日志工厂类
 */
export class LoggerFactory {
  private static defaultConfig: LoggerConfig = {
    format: LogFormat.JSON,
    enableColors: process.env.NODE_ENV !== "production",
    includeStack: true,
    timestampFormat: "ISO",
    includeEnvironment: true,
    includePerformance: true,
    includeTrace: true,
    minLevel: "debug",
    prettyPrint: false,
    maxDataSize: 10000,
  };

  /**
   * 设置全局默认配置
   */
  static setDefaultConfig(config: Partial<LoggerConfig>): void {
    LoggerFactory.defaultConfig = { ...LoggerFactory.defaultConfig, ...config };
  }

  /**
   * 创建日志器实例（增强版）
   */
  static create(
    logid: string,
    context: string = "FieldShortcut",
    config?: Partial<LoggerConfig>,
    fieldContext?: any
  ): Logger {
    const finalConfig = { ...LoggerFactory.defaultConfig, ...config };
    return new Logger(logid, context, finalConfig, fieldContext);
  }

  /**
   * 从字段上下文创建日志器
   */
  static createFromFieldContext(
    fieldContext: any,
    context: string = "FieldShortcut",
    config?: Partial<LoggerConfig>
  ): Logger {
    const logid = fieldContext?.logID || "unknown";
    const finalConfig = { ...LoggerFactory.defaultConfig, ...config };
    return new Logger(logid, context, finalConfig, fieldContext);
  }

  /**
   * 获取当前默认配置
   */
  static getDefaultConfig(): LoggerConfig {
    return { ...LoggerFactory.defaultConfig };
  }
}

/**
 * 全局日志配置工具函数
 */
export function configureGlobalLogger(config: Partial<LoggerConfig>): void {
  LoggerFactory.setDefaultConfig(config);
}

/**
 * 便捷创建日志器的工具函数
 */
export function createLogger(
  logid: string,
  context?: string,
  config?: Partial<LoggerConfig>
): Logger {
  return LoggerFactory.create(logid, context, config);
}

/**
 * 创建文本格式日志器
 */
export function createTextLogger(logid: string, context?: string): Logger {
  return LoggerFactory.create(logid, context, { format: LogFormat.TEXT });
}

/**
 * 创建JSON格式日志器
 */
export function createJsonLogger(logid: string, context?: string): Logger {
  return LoggerFactory.create(logid, context, { format: LogFormat.JSON });
}
