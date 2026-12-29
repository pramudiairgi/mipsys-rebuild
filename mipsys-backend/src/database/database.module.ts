import { Module, Global } from '@nestjs/common';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { databaseConfig } from '../config';
import * as schema from './schema';

const pool = process.env.DATABASE_URL
  ? new Pool({
      // pg mem-parse connection string, termasuk sslmode=require
      connectionString: process.env.DATABASE_URL,
      max: databaseConfig.connectionLimit,
    })
  : new Pool({
      host: databaseConfig.host,
      user: databaseConfig.user,
      password: databaseConfig.password,
      database: databaseConfig.database,
      port: databaseConfig.port,
      max: databaseConfig.connectionLimit,
    });

// Neon scale-to-zero memutus koneksi idle; jangan sampai proses crash.
pool.on('error', (err) => {
  console.error('[database] idle client error:', err.message);
});

export const db = drizzle(pool, { schema });

@Global()
@Module({
  providers: [
    {
      provide: 'DB_CONNECTION',
      useValue: db,
    },
  ],
  exports: ['DB_CONNECTION'],
})
export class DatabaseModule {}
