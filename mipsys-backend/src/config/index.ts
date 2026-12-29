import 'dotenv/config';

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Environment variable ${key} is required`);
  }
  return value;
}

function optionalEnv(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

function parsePort(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) return defaultValue;
  return parsed;
}

function parseNonNegativeInt(key: string, defaultValue: number): number {
  const value = parsePort(key, defaultValue);
  return Math.max(0, value);
}

function parsePositiveInt(key: string, defaultValue: number): number {
  const value = parsePort(key, defaultValue);
  return Math.max(1, value);
}

export const appConfig = {
  port: parsePort('PORT', 3001),
  nodeEnv: optionalEnv('NODE_ENV', 'development'),
  corsOrigins: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
    : ['http://localhost:3000'],
};

export const inventoryConfig = {
  /** Stok aktual <= nilai ini memicu auto-PO. Default 0 = stok habis. */
  autoPoTriggerStock: parseNonNegativeInt('AUTO_PO_TRIGGER_STOCK', 0),
  /** Qty reorder default jika spare part belum mengisi reorder_qty. */
  defaultReorderQty: parsePositiveInt('DEFAULT_REORDER_QTY', 1),
  /** min_stock default untuk part baru yang tidak mengirim minStock. */
  defaultMinStock: parseNonNegativeInt('DEFAULT_MIN_STOCK', 5),
};

export const poConfig = {
  /** Timezone untuk tanggal pada nomor PO. */
  timeZone: optionalEnv('PO_TIMEZONE', 'Asia/Jakarta'),
};

export const srConfig = {
  /** Timezone untuk nomor tiket dan tanggal status Service Request. */
  timeZone: optionalEnv('SR_TIMEZONE', 'Asia/Jakarta'),
};

export const databaseConfig = (() => {
  const url = process.env.DATABASE_URL;
  if (url) {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.slice(1),
      port: parseInt(parsed.port, 10) || 5432,
      connectionLimit: parsePort('DB_CONNECTION_LIMIT', 10),
    };
  }
  return {
    host: requiredEnv('DB_HOST'),
    user: requiredEnv('DB_USER'),
    password: optionalEnv('DB_PASS', ''),
    database: requiredEnv('DB_NAME'),
    port: parsePort('DB_PORT', 5432),
    connectionLimit: parsePort('DB_CONNECTION_LIMIT', 10),
  };
})();
